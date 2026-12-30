import { Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { designatedOfficer } from './assignment';
import { digest } from './citizenAuth';
import { decryptField, encryptField } from './dataProtection';
import { parseCsvBoolean } from './datasets';
import { prisma } from './db';
import { screenIntake } from './intakeSafety';
import {
  activePolicy,
  allegationId as mapAllegation,
  categoryRows,
  evaluatePolicy,
  isFieldAnswerValid,
  type Answers,
} from './livePolicy';
import {
  calculateDueDate,
  classifyProtectedAllegation,
  evaluateRoutingDecision,
  isProtectedCategoryRow,
} from './policyAgent';
import { recordEvent } from './portal';
import { enqueueIndexJob, grievanceContentRevision } from './vectorStore';
import { initialDelivery } from './webhooks';

export interface FilePostalComplaintInput {
  mailItemId: string;
  actorId: string;
  actorRole: 'postal_desk' | 'admin' | 'system';
  description: string;
  categoryId: string;
  taluka: string;
  locality: string;
  landmark?: string;
  language: 'en' | 'hi' | 'mr';
  priority?: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL' | null;
  policyAnswers?: Answers;
  categoryAutoSelected?: boolean;
  callerPhone10?: string | null;
  ocrConfidence?: number | null;
}

export type FilePostalComplaintResult =
  | {
      ok: true;
      grievanceId: string;
      departmentId: string;
      departmentName: string;
      categoryId: string;
      protectedFiling: boolean;
      status: string;
      citizenLinked: boolean;
    }
  | {
      ok: false;
      code: 'PRIVACY_UNAVAILABLE' | 'INVALID_CATEGORY' | 'ALREADY_FILED' | 'NOT_FOUND';
      message: string;
    };

function extFromMime(mimeType: string): string {
  if (mimeType.includes('pdf')) return '.pdf';
  if (mimeType.includes('png')) return '.png';
  if (mimeType.includes('webp')) return '.webp';
  return '.jpg';
}

/**
 * Extract the last 10 digits of an Indian mobile number from raw OCR text
 * BEFORE Presidio masks the letter body.
 */
export function extractIndianMobile10(rawText: string): string | null {
  if (!rawText) return null;
  // Prefer numbers adjacent to phone/mobile keywords first.
  const labeled = rawText.match(
    /(?:mob(?:ile)?|phone|ph|tel|contact|whatsapp|मोबा[इई]ल|फोन|संपर्क|दूरध्वनी)\s*(?:no\.?|number|नं\.?|क्रमांक)?\s*[:#=\-.]?\s*(?:\+?91[\s.-]?|0)?([6-9]\d{4}[\s.-]?\d{5})/iu,
  );
  if (labeled?.[1]) {
    const digits = labeled[1].replace(/\D/g, '');
    if (/^[6-9]\d{9}$/.test(digits)) return digits;
  }
  const anyMatch = rawText.match(/(?<!\d)(?:\+?91[\s.-]?|0)?([6-9]\d{4}[\s.-]?\d{5})(?!\d)/);
  if (anyMatch?.[1]) {
    const digits = anyMatch[1].replace(/\D/g, '');
    if (/^[6-9]\d{9}$/.test(digits)) return digits;
  }
  return null;
}

async function resolveCitizenLink(phone10: string | null | undefined): Promise<{
  phoneHash: string | null;
  phoneMasked: string | null;
  citizenId: string | null;
}> {
  if (!phone10 || !/^[6-9]\d{9}$/.test(phone10)) {
    return { phoneHash: null, phoneMasked: null, citizenId: null };
  }
  const mobileHash = digest('mobile:' + phone10);
  const waNumberHash = digest('wa-number:91' + phone10);
  const masked = 'XXXXXX' + phone10.slice(-4);

  const byMobile = await prisma.citizen.findUnique({
    where: { phoneHash: mobileHash },
    select: { id: true, phoneHash: true },
  });
  if (byMobile) {
    return { phoneHash: byMobile.phoneHash, phoneMasked: masked, citizenId: byMobile.id };
  }

  const byWa = await prisma.whatsAppLink.findUnique({
    where: { numberHash: waNumberHash },
    select: { citizenId: true, citizen: { select: { phoneHash: true } } },
  });
  if (byWa?.citizen) {
    return { phoneHash: byWa.citizen.phoneHash, phoneMasked: masked, citizenId: byWa.citizenId };
  }

  // Store mobileHash so future OTP/WhatsApp sign-in with this number immediately links the complaint.
  return { phoneHash: mobileHash, phoneMasked: masked, citizenId: null };
}

export async function filePostalComplaint(
  input: FilePostalComplaintInput,
): Promise<FilePostalComplaintResult> {
  const existingItem = await prisma.postalMailItem.findUnique({
    where: { id: input.mailItemId },
    include: { pages: { orderBy: { pageNumber: 'asc' } } },
  });
  if (!existingItem) {
    return { ok: false, code: 'NOT_FOUND', message: 'Mail item not found.' };
  }
  if (existingItem.grievanceId || existingItem.status === 'FILED') {
    return { ok: false, code: 'ALREADY_FILED', message: 'This mail item has already been filed.' };
  }

  const snapshot = await activePolicy();
  const rows = await categoryRows(snapshot);
  const requestedCategory = rows.find(c => c.category_id === input.categoryId);
  if (!requestedCategory) {
    return { ok: false, code: 'INVALID_CATEGORY', message: 'Unknown grievance category.' };
  }

  const combined = [input.description, input.taluka, input.locality, input.landmark ?? ''].join('\n');
  const allegationCategoryId = classifyProtectedAllegation(combined);
  const category = allegationCategoryId
    ? rows.find(c => c.category_id === mapAllegation(snapshot, allegationCategoryId)) ?? requestedCategory
    : requestedCategory;
  const categoryProtected = isProtectedCategoryRow(requestedCategory) || isProtectedCategoryRow(category);
  const reroutedFromRoutine = Boolean(allegationCategoryId && requestedCategory.category_id !== category.category_id);

  // Strictly mask name, address, Aadhaar, email, and any phone digits in text fields.
  const screening = await screenIntake(
    [input.description, input.taluka, input.locality, input.landmark ?? ''],
    categoryProtected || Boolean(allegationCategoryId),
  );
  if (screening.unavailable) {
    return {
      ok: false,
      code: 'PRIVACY_UNAVAILABLE',
      message: 'Privacy screening service is unavailable. Please retry once it recovers.',
    };
  }

  const [safeDesc, safeTalukaRaw, safeLocalityRaw, safeLandmark] = screening.fields;
  const protectedFiling = screening.protectedFiling || categoryProtected || Boolean(allegationCategoryId);
  const sensitive = parseCsvBoolean(category.sensitive) || parseCsvBoolean(requestedCategory.sensitive) || Boolean(allegationCategoryId);
  const identityHiding = protectedFiling || parseCsvBoolean(category.identity_hiding) || parseCsvBoolean(requestedCategory.identity_hiding);

  // Preserve verified canonical catalog taluka/locality names if Presidio over-redacted them.
  const safeTaluka = (safeTalukaRaw.includes('[') ? input.taluka : safeTalukaRaw).trim() || 'Nanded';
  const safeLocality =
    (safeLocalityRaw.includes('[') ? input.locality : safeLocalityRaw).trim() ||
    (protectedFiling ? 'Unspecified (Protected Mail)' : 'Nanded');
  const finalDesc = safeDesc.trim() || 'Postal complaint attached for officer review.';

  // Link citizen phone ONLY on routine (non-protected, non-sensitive) filings.
  const citizenLink =
    protectedFiling || sensitive || identityHiding
      ? { phoneHash: null, phoneMasked: null, citizenId: null }
      : await resolveCitizenLink(input.callerPhone10);

  // Validate extracted policy answers against the active policy snapshot.
  const sanitizedAnswers: Answers = {};
  if (safeLandmark) sanitizedAnswers.landmark = safeLandmark;
  const preliminaryPolicy = evaluatePolicy(snapshot, category, safeTaluka, new Date(), sanitizedAnswers);
  const structuredPolicyAnswers: Answers = {};
  for (const q of preliminaryPolicy.questions) {
    const val = input.policyAnswers?.[q.field_id];
    const rowSpec = { field_id: q.field_id, prompt: q.prompt, type: q.type, constraint: q.constraint };
    if (val !== undefined && isFieldAnswerValid(rowSpec, val)) {
      sanitizedAnswers[q.field_id] = val;
      structuredPolicyAnswers[q.field_id] = val;
    }
  }
  const policy = evaluatePolicy(snapshot, category, safeTaluka, new Date(), sanitizedAnswers);

  const decision = evaluateRoutingDecision({
    categoryId: category.category_id,
    departmentId: policy.departmentId,
    masterMinimum: category.default_priority,
    slaDays: policy.slaDays,
    sensitive,
    identityHiding,
    protectedFiling,
    citizenUrgency: input.priority ?? null,
    approvedEscalation: undefined,
    priorityRule: 'CATEGORY_MASTER_MINIMUM',
    actor: input.actorId,
    privacyUnavailable: false,
    reroutedFromRoutine,
    instructionDetected: screening.instructionDetected,
    guardVerdict: screening.guardVerdict,
    screeningReasonCodes: [
      ...screening.reasonCodes,
      'POSTAL_MAIL_SOURCE',
      ...(input.categoryAutoSelected ? ['AUTO_NEAREST_CATEGORY'] : []),
    ],
    missingDetails: !safeTaluka.trim() || !safeLocality.trim() || safeLocality === 'Nanded',
    categoryAutoResolutionAllowed: !policy.review,
  });

  decision.policyVersion = snapshot.version;
  if (policy.review && !protectedFiling) {
    decision.reasonCodes.push('POLICY_REVIEW');
    decision.reviewReason = 'Human review required by ' + snapshot.version;
  } else if (input.categoryAutoSelected && !protectedFiling) {
    decision.requiresHumanReview = true;
    decision.reviewReason = 'Nearest category auto-assigned from postal letter — confirm or transfer routing.';
  } else if (!decision.requiresHumanReview) {
    decision.reviewReason = 'Approved by ' + snapshot.version;
  }

  const suppressAutomation = screening.manualOnly || decision.protectedFiling;

  const saved = await prisma.$transaction(async tx => {
    await tx.$executeRaw`LOCK TABLE "grievances" IN SHARE ROW EXCLUSIVE MODE`;
    const head = await tx.policyLog.findFirst({ orderBy: { id: 'desc' }, select: { version: true } });
    if ((head?.version ?? 'V1') !== snapshot.version) throw new Error('POLICY_CHANGED');

    const submittedAt = new Date();
    const dueAt = calculateDueDate(submittedAt, decision.slaDays);

    const yy = String(submittedAt.getFullYear()).slice(-2);
    const quarter = (['A', 'B', 'C', 'D'] as const)[Math.floor(submittedAt.getMonth() / 3)];
    const idPrefix = `GRV${yy}${quarter}`;
    const latest = await tx.grievance.findFirst({
      where: { id: { startsWith: idPrefix } },
      orderBy: { id: 'desc' },
      select: { id: true },
    });
    const lastSeq = latest && /^\d{5}$/.test(latest.id.slice(idPrefix.length))
      ? Number.parseInt(latest.id.slice(idPrefix.length), 10)
      : 0;
    const ticketId = `${idPrefix}${String(lastSeq + 1).padStart(5, '0')}`;

    const attachments = existingItem.pages.map(page => {
      const plainBytes = decryptField(page.contentEnc, `${existingItem.id}:page:${page.id}`);
      const attachmentId = randomUUID();
      return {
        id: attachmentId,
        name: `postal-scan-${page.pageNumber}${extFromMime(page.mimeType)}`,
        content: encryptField(plainBytes, `${ticketId}:file:${attachmentId}`),
        isPostalScan: true,
      };
    });

    const assignee = !decision.protectedFiling
      ? (await designatedOfficer(tx, decision.departmentId))?.id ?? null
      : null;

    const workflow = {
      screeningVersion: 1,
      policy_version: decision.policyVersion,
      safetyFlagged: screening.safetyFlagged,
      manualOnly: screening.manualOnly,
      requiresHumanReview: decision.requiresHumanReview,
      reasonCodes: decision.reasonCodes,
      review_reason: decision.reviewReason,
      retrievalEligible: !suppressAutomation,
      citizen_urgency: input.priority ?? null,
      priority_audit: [decision.priorityAudit],
      postal_slip_code: existingItem.slipCode,
      postal_auto_filed: true,
      category_auto_selected: Boolean(input.categoryAutoSelected),
      ...(citizenLink.phoneMasked ? { contact_masked: citizenLink.phoneMasked } : {}),
      ...(typeof input.ocrConfidence === 'number' ? { ocr_confidence: input.ocrConfidence } : {}),
      ...(Object.keys(structuredPolicyAnswers).length ? { policy_answers: structuredPolicyAnswers } : {}),
      ...(policy.missing.length ? { follow_up: policy.missing } : {}),
      ...(reroutedFromRoutine && {
        classification_status: 'PENDING_PROTECTED_REVIEW',
        original_category_id: requestedCategory.category_id,
        original_department_id: requestedCategory.responsible_department_id,
      }),
    };

    const grievance = await tx.grievance.create({
      data: {
        id: ticketId,
        source: 'POSTAL_MAIL',
        categoryId: decision.categoryId,
        departmentId: decision.departmentId,
        assignee,
        priority: decision.priority,
        descriptionMasked: finalDesc,
        descriptionEnc: encryptField(finalDesc, `${ticketId}:description`),
        language: input.language,
        taluka: safeTaluka,
        locality: safeLocality,
        landmarkEnc: safeLandmark ? encryptField(safeLandmark, `${ticketId}:landmark`) : null,
        dueAt,
        slaStartedAt: submittedAt,
        sensitive: decision.sensitive,
        identityHiding: decision.identityHiding,
        protectedFiling: decision.protectedFiling,
        submittedAt,
        attachments: attachments.length ? { create: attachments } : undefined,
        phoneHash: citizenLink.phoneHash,
        citizenId: citizenLink.citizenId,
        trackingCodeHash: null,
        status: decision.requiresHumanReview ? 'PENDING_REVIEW' : 'RECEIVED',
        confidence: null,
        gateOutcome: decision.gateOutcome,
        gateReason: decision.reasonCodes.join(', ') || decision.reviewReason,
        workflow,
      },
    });

    if (!suppressAutomation) {
      await enqueueIndexJob(tx, 'grievance', ticketId, grievanceContentRevision(grievance));
    }

    await tx.postalMailItem.update({
      where: { id: existingItem.id },
      data: {
        status: 'FILED',
        isComplaint: true,
        grievanceId: ticketId,
        classificationReason: decision.protectedFiling
          ? 'Filed for confidential officer review'
          : `Auto-filed to ${category.responsible_department} (${category.subcategory})`,
        errorCode: null,
        errorMessage: null,
        ...(decision.protectedFiling
          ? { extractedDraft: Prisma.DbNull, ocrTextEnc: null }
          : {
              extractedDraft: {
                categoryId: decision.categoryId,
                departmentId: decision.departmentId,
                departmentName: category.responsible_department,
                subcategory: category.subcategory,
                taluka: safeTaluka,
                locality: safeLocality,
                citizenLinked: Boolean(citizenLink.phoneHash),
                contactMasked: citizenLink.phoneMasked,
              },
            }),
      },
    });

    await recordEvent(
      tx,
      input.actorId,
      input.actorRole,
      'POSTAL_INTAKE_SUBMIT',
      ticketId,
      `Postal mail ${existingItem.slipCode} auto-filed (${decision.priorityDetail}) policy=${decision.policyVersion}${citizenLink.phoneMasked ? ` contact=${citizenLink.phoneMasked}` : ''}`,
    );

    // Emit immediate notification: WhatsApp worker + citizen inbox convey
    // "Your postal mail letter was received and filed as a grievance."
    await tx.notification.create({
      data: {
        grievanceId: ticketId,
        departmentId: grievance.departmentId,
        action: decision.protectedFiling ? 'INTAKE_SUBMIT' : 'POSTAL_INTAKE_SUBMIT',
        delivery: initialDelivery(),
      },
    });

    return {
      grievanceId: ticketId,
      departmentId: decision.departmentId,
      departmentName: category.responsible_department,
      categoryId: decision.categoryId,
      protectedFiling: decision.protectedFiling,
      status: grievance.status,
      citizenLinked: Boolean(citizenLink.phoneHash),
    };
  });

  return { ok: true, ...saved };
}

export async function purgeHandledNonComplaint(mailItemId: string): Promise<void> {
  await prisma.$transaction(async tx => {
    await tx.postalMailPage.deleteMany({ where: { mailItemId } });
    await tx.postalMailItem.update({
      where: { id: mailItemId },
      data: { ocrTextEnc: null, imagesPurgedAt: new Date() },
    });
  });
}

export async function purgeRetainedPostalImages(): Promise<{
  closedComplaintsPurged: number;
  handledMailPurged: number;
}> {
  const closedItems = await prisma.postalMailItem.findMany({
    where: {
      imagesPurgedAt: null,
      grievanceId: { not: null },
      grievance: { status: 'CLOSED' },
    },
    select: { id: true, grievanceId: true },
    take: 50,
  });

  let closedComplaintsPurged = 0;
  for (const item of closedItems) {
    await prisma.$transaction(async tx => {
      if (item.grievanceId) {
        await tx.attachment.deleteMany({
          where: { grievanceId: item.grievanceId, isPostalScan: true },
        });
      }
      await tx.postalMailPage.deleteMany({ where: { mailItemId: item.id } });
      await tx.postalMailItem.update({
        where: { id: item.id },
        data: { ocrTextEnc: null, imagesPurgedAt: new Date() },
      });
    });
    closedComplaintsPurged += 1;
  }

  const handledItems = await prisma.postalMailItem.findMany({
    where: { status: 'HANDLED_MANUALLY', imagesPurgedAt: null },
    select: { id: true },
    take: 50,
  });

  let handledMailPurged = 0;
  for (const item of handledItems) {
    await purgeHandledNonComplaint(item.id);
    handledMailPurged += 1;
  }

  return { closedComplaintsPurged, handledMailPurged };
}
