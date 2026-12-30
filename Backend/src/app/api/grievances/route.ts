import { randomInt } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '../../../lib/db';
import { initialDelivery } from '@/lib/webhooks';
import { designatedOfficer } from '@/lib/assignment';
import { activePolicy, allegationId, categoryRows, evaluatePolicy, policyDetails } from '@/lib/livePolicy';
import { failure, recordEvent, session } from '@/lib/portal';
import { parseCsvBoolean, screenedLocation } from '@/lib/datasets';
import { canonicalPairKey, duplicateWindowDays, findDuplicateProposal } from '@/lib/caseAgents';
import { cosineSimilarity, embedText } from '@/lib/embeddings';
import { screenIntake } from '@/lib/intakeSafety';
import { encryptField } from '@/lib/dataProtection';
import { issueReceipt } from '@/lib/privateReceipt';
import { recordAgentResult, withTrace } from '@/lib/telemetry/tracing';
import { summarizeCaseEvidence } from '@/lib/telemetry/caseEvidence';
import { validateEvidenceContent } from '@/lib/evidenceValidation';
import { enqueueIndexJob, grievanceContentRevision } from '@/lib/vectorStore';
import { attachmentStorageKey, deleteAttachmentBlob, writeAttachmentBlob } from '@/lib/attachmentStorage';
import {
  calculateDueDate,
  classifyProtectedAllegation,
  evaluateRoutingDecision,
  isProtectedCategoryRow,
} from '@/lib/policyAgent';

const TICKET_ID_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';

const schema = z.object({
  description: z.string().trim().min(10).max(5000),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']).optional(),
  policyVersion: z.string().optional(),
  answers: z.record(z.string(), z.union([z.boolean(), z.number(), z.string().max(300)])).optional(),
  categoryId: z.string().trim().min(1).max(64),
  taluka: z.string().trim().min(1).max(100),
  locality: z.string().trim().min(1).max(100),
  landmark: z.string().trim().max(300).optional(),
  language: z.enum(['en', 'hi', 'mr']).default('en'),
  protectedFiling: z.boolean().default(false),
});

export async function POST(request: NextRequest) {
  const multipart = request.headers.get('content-type')?.startsWith('multipart/form-data');
  if (Number(request.headers.get('content-length')) > 26 * 1024 * 1024) return failure('Upload too large', 413);
  const form = multipart ? await request.formData().catch(() => null) : null;
  const files = form?.getAll('files') ?? [];
  const attachments: { name: string; content: Buffer<ArrayBuffer> }[] = [];
  let bytes = 0;
  for (const file of files) {
    if (typeof file === 'string' || file.name.length > 255 || !file.size ||
        file.size > 5 * 1024 * 1024 || (bytes += file.size) > 25 * 1024 * 1024 || files.length > 20) {
      return failure('Invalid attachment. Maximum 5 MB per file, 25 MB total, 20 files.', 400);
    }
    const content = Buffer.from(await file.arrayBuffer());
    const validated = validateEvidenceContent(file.name, content);
    if (!validated.ok) return failure(validated.message, 400);
    attachments.push({ name: file.name, content });
  }
  let body: unknown;
  try {
    body = multipart ? JSON.parse(String(form?.get('details'))) : await request.json();
  } catch {
    return failure('Invalid grievance details', 400);
  }
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: { code: 'VALIDATION_ERROR', message: 'Grievance details are incomplete' } }, { status: 400 });
  }

  const storedAttachmentKeys: string[] = [];
  try {
    const snapshot = await activePolicy();
    if (parsed.data.policyVersion && parsed.data.policyVersion !== snapshot.version)
      return failure('Policy changed. Refresh the intake questions and retry.', 409);
    const rows = await categoryRows(snapshot);
    const requestedCategory = rows.find(c => c.category_id === parsed.data.categoryId);
    if (!requestedCategory) return failure('Unknown category', 400);
    const { description, taluka, locality } = parsed.data;
    const landmark = parsed.data.landmark || (typeof parsed.data.answers?.landmark === 'string' ? parsed.data.answers.landmark : '');
    const allegationCategoryId = classifyProtectedAllegation([description, taluka, locality, landmark].join('\n'));
    const category = allegationCategoryId
      ? rows.find(c => c.category_id === allegationId(snapshot, allegationCategoryId)) ?? requestedCategory
      : requestedCategory;
    const categoryProtected = isProtectedCategoryRow(requestedCategory) || isProtectedCategoryRow(category);
    const reroutedFromRoutine = !!allegationCategoryId && requestedCategory.category_id !== category.category_id;
    const screening = await screenIntake(
      [description, taluka, locality, landmark],
      parsed.data.protectedFiling || categoryProtected || !!allegationCategoryId,
    );
    // Stop before issuing any receipt, tracking ID, or opening a database transaction.
    if (screening.unavailable) {
      return NextResponse.json(
        {
          error: {
            code: 'PRIVACY_SERVICE_UNAVAILABLE',
            message: 'We could not check your complaint for personal details. Your complaint has not been filed. Please retry.',
            retryable: true,
          },
        },
        { status: 503, headers: { 'Cache-Control': 'no-store' } },
      );
    }

    const { protectedFiling: screenedProtected, reasonCodes: baseReasons, safetyFlagged } = screening;
    const protectedFiling = screenedProtected || categoryProtected || !!allegationCategoryId;
    const [summary, , , safeLandmark] = screening.fields;
    const [safeTaluka, safeLocality] = await screenedLocation(taluka, locality, screening.fields);
    const user = await session(request);
    if (!protectedFiling && (user?.role !== 'citizen' || !user.phone_hash)) {
      return failure('Verify your Aadhaar OTP before filing', 401);
    }
    const receipt = protectedFiling ? issueReceipt() : null;
    const phoneHash = protectedFiling ? null : user!.phone_hash;
    const actor = protectedFiling ? 'PROTECTED_CITIZEN' : user!.id;
    const citizenUrgency = parsed.data.priority ?? null;
    const sensitive = parseCsvBoolean(category.sensitive) || parseCsvBoolean(requestedCategory.sensitive) || !!allegationCategoryId;
    const identityHiding = protectedFiling || parseCsvBoolean(category.identity_hiding) || parseCsvBoolean(requestedCategory.identity_hiding);

    const answers = { ...parsed.data.answers };
    // Never persist unscreened free text in the public workflow.
    delete answers.landmark;
    if (safeLandmark) answers.landmark = safeLandmark;
    const policy = evaluatePolicy(snapshot, category, safeTaluka, new Date(), answers);
    const structured = Object.fromEntries(policy.questions.flatMap(q => {
      const value = answers[q.field_id];
      return typeof value === 'boolean' || typeof value === 'number' ||
        (q.type === 'enum' && q.constraint.split('|').includes(value)) ? [[q.field_id, value]] : [];
    }));

    // P2-01 authoritative policy decision (browser priority/confidence/review flags are untrusted).
    const decision = evaluateRoutingDecision({
      categoryId: category.category_id,
      departmentId: policy.departmentId,
      masterMinimum: category.default_priority,
      slaDays: policy.slaDays,
      sensitive,
      identityHiding,
      protectedFiling,
      citizenUrgency,
      approvedEscalation: undefined,
      priorityRule: 'CATEGORY_MASTER_MINIMUM',
      actor,
      privacyUnavailable: screening.unavailable,
      reroutedFromRoutine,
      instructionDetected: screening.instructionDetected,
      guardVerdict: screening.guardVerdict,
      screeningReasonCodes: baseReasons,
      missingDetails: !safeTaluka.trim() || !safeLocality.trim(),
      categoryAutoResolutionAllowed: !policy.review,
    });

    decision.policyVersion = snapshot.version;
    if (policy.review && !protectedFiling) {
      decision.reasonCodes.push('POLICY_REVIEW');
      decision.reviewReason = 'Human review required by ' + snapshot.version;
    } else if (!decision.requiresHumanReview) decision.reviewReason = 'Approved by ' + snapshot.version;
    const suppressAutomation = screening.manualOnly || decision.protectedFiling;

    // P2-03: run embedding inference OUTSIDE the grievance transaction and table lock.
    const semanticScores = new Map<string, number>();
    if (!suppressAutomation) {
      try {
        const queryVec = await embedText(summary, 'query');
        if (queryVec) {
          const cutoff = new Date(Date.now() - duplicateWindowDays() * 86400000);
          const prePeers = await prisma.grievance.findMany({
            where: {
              categoryId: decision.categoryId,
              departmentId: decision.departmentId,
              taluka: { equals: safeTaluka, mode: 'insensitive' },
              locality: { equals: safeLocality, mode: 'insensitive' },
              protectedFiling: false,
              sensitive: false,
              identityHiding: false,
              status: { notIn: ['CLOSED', 'RESOLVED'] },
              submittedAt: { gte: cutoff },
              workflow: { path: ['retrievalEligible'], equals: true },
            },
            select: { id: true, descriptionMasked: true },
            take: 50,
          });
          for (const peer of prePeers) {
            const peerVec = await embedText(peer.descriptionMasked, 'document');
            if (peerVec && peerVec.modelId === queryVec.modelId && peerVec.dimension === queryVec.dimension) {
              semanticScores.set(peer.id, cosineSimilarity(queryVec.vector, peerVec.vector));
            }
          }
        }
      } catch {
        // Optional semantic matching failure must never block a screened filing (T04).
      }
    }

    const save = () => prisma.$transaction(async tx => {
      // Serialize ticket allocation while checking that the generated ID is unused.
      await tx.$executeRaw`LOCK TABLE "grievances" IN SHARE ROW EXCLUSIVE MODE`;
      const head = await tx.policyLog.findFirst({ orderBy: { id: 'desc' }, select: { version: true } });
      if ((head?.version ?? 'V1') !== snapshot.version) throw new Error('POLICY_CHANGED');
      const submittedAt = new Date();
      const dueAt = calculateDueDate(submittedAt, decision.slaDays);

      const idPrefix = `GRV${String(submittedAt.getFullYear()).slice(-2)}`;
      let ticketId: string;
      do {
        const suffix = Array.from({ length: 5 }, () => TICKET_ID_ALPHABET[randomInt(TICKET_ID_ALPHABET.length)]).join('');
        ticketId = `${idPrefix}${suffix}`;
      } while (await tx.grievance.findUnique({ where: { id: ticketId }, select: { id: true } }));
      const citizen = phoneHash
        ? await tx.citizen.findUnique({ where: { phoneHash }, select: { id: true } })
        : null;
      if (!protectedFiling && !citizen) throw new Error('Verified citizen record not found');
      const owner = decision.gateOutcome === 'AUTO_ROUTED' && !suppressAutomation
        ? await designatedOfficer(tx, decision.departmentId) : null;
      if (decision.gateOutcome === 'AUTO_ROUTED' && !owner) {
        decision.gateOutcome = 'HUMAN_REVIEW';
        decision.requiresHumanReview = true;
        decision.reasonCodes = ['NO_DUTY_OFFICER'];
        decision.reviewReason = 'No eligible duty officer. Manual assignment required.';
      }
      const workflow = {
        screeningVersion: 1,
        ...policyDetails({ ...policy, dueAt }),
        policy_answers: structured,
        safetyFlagged,
        manualOnly: screening.manualOnly,
        requiresHumanReview: decision.requiresHumanReview,
        reasonCodes: decision.reasonCodes,
        review_reason: decision.reviewReason,
        retrievalEligible: !suppressAutomation,
        citizen_urgency: citizenUrgency,
        priority_audit: [decision.priorityAudit],
        ...(reroutedFromRoutine && {
          classification_status: 'PENDING_PROTECTED_REVIEW',
          original_category_id: requestedCategory.category_id,
          original_department_id: requestedCategory.responsible_department_id,
        }),
      };
      const grievance = await tx.grievance.create({
        data: {
          id: ticketId,
          categoryId: decision.categoryId,
          departmentId: decision.departmentId,
          priority: decision.priority,
          descriptionMasked: summary,
          descriptionEnc: encryptField(summary, ticketId + ':description'),
          language: parsed.data.language,
          taluka: safeTaluka,
          locality: safeLocality,
          landmarkEnc: safeLandmark ? encryptField(safeLandmark, ticketId + ':landmark') : null,
          dueAt,
          sensitive: decision.sensitive,
          identityHiding: decision.identityHiding,
          protectedFiling: decision.protectedFiling,
          submittedAt,
          citizenId: citizen?.id ?? null,
          phoneHash,
          trackingCodeHash: receipt?.verifier,
          assignee: owner?.id,
          status: owner ? 'ASSIGNED' : 'PENDING_REVIEW',
          confidence: null,
          gateOutcome: decision.gateOutcome,
          gateReason: decision.reasonCodes.join(', ') || decision.reviewReason,
          workflow,
        },
      });
      for (const [index, file] of attachments.entries()) {
        const id = crypto.randomUUID();
        const storageKey = attachmentStorageKey(id);
        await writeAttachmentBlob(
          storageKey,
          encryptField(file.content, ticketId + ':file:' + id),
        );
        storedAttachmentKeys.push(storageKey);
        await tx.attachment.create({
          data: {
            id,
            grievanceId: ticketId,
            name: 'evidence-' + (index + 1) + (file.name.match(/\.[a-z0-9]{1,6}$/i)?.[0] ?? ''),
            content: null,
            storageKey,
          },
        });
      }

      // P2-05: create pending IncidentProposal suggestions WITHOUT mutating any ticket's incidentId/status.
      let proposalId: string | null = null;
      let proposalEvidence: { reportCount: number; score: number; reasonCodes: string[] } | null = null;
      if (!suppressAutomation) {
        const declinedRows = await tx.incidentProposal.findMany({
          where: { state: 'DECLINED', incidentKey: { startsWith: `${grievance.departmentId}::${grievance.categoryId}::` } },
          select: { candidateIds: true },
        });
        const declinedPairs = new Set<string>();
        for (const item of declinedRows) {
          const ids = Array.isArray(item.candidateIds)
            ? item.candidateIds.filter((v): v is string => typeof v === 'string')
            : [];
          for (let i = 0; i < ids.length; i++) {
            for (let j = i + 1; j < ids.length; j++) {
              declinedPairs.add(canonicalPairKey(ids[i], ids[j]));
            }
          }
        }
        const suggestion = await findDuplicateProposal(tx, grievance, { declinedPairs, semanticScores });
        if (suggestion) {
          // Supersede any older PENDING proposals for the same site/key whose candidates are a subset.
          const existingPending = await tx.incidentProposal.findMany({
            where: { state: 'PENDING', incidentKey: suggestion.incidentKey },
            select: { id: true, candidateIds: true },
          });
          const nextSet = new Set(suggestion.candidateIds);
          const supersededIds = existingPending
            .filter(item => {
              const ids = Array.isArray(item.candidateIds)
                ? item.candidateIds.filter((v): v is string => typeof v === 'string')
                : [];
              return ids.length > 0 && ids.length <= nextSet.size && ids.every(cid => nextSet.has(cid));
            })
            .map(item => item.id);
          if (supersededIds.length) {
            await tx.incidentProposal.updateMany({
              where: { id: { in: supersededIds } },
              data: { state: 'SUPERSEDED' },
            });
          }
          const proposal = await tx.incidentProposal.create({
            data: {
              incidentKey: suggestion.incidentKey,
              candidateIds: suggestion.candidateIds,
              reasonCodes: suggestion.reasonCodes,
              conflicts: suggestion.conflicts,
              score: suggestion.score,
              state: 'PENDING',
              candidateRevision: 1,
            },
          });
          proposalId = proposal.id;
          proposalEvidence = {
            reportCount: suggestion.candidateIds.length,
            score: suggestion.score,
            reasonCodes: suggestion.reasonCodes,
          };
        }
        // Enqueue narrative-free index job for eligible cases only (inference runs outside the tx).
        await enqueueIndexJob(tx, 'grievance', ticketId, grievanceContentRevision(grievance));
      }

      await recordEvent(
        tx,
        actor,
        'citizen',
        'INTAKE_SUBMIT',
        ticketId,
        `${decision.reviewReason} (${decision.priorityDetail}) policy=${decision.policyVersion}`,
      );
      await tx.notification.create({ data: {
        grievanceId: ticketId, departmentId: grievance.departmentId, action: 'INTAKE_SUBMIT', delivery: initialDelivery(),
      } });
      if (owner) {
        await recordEvent(tx, 'SYSTEM', 'system', 'AUTO_ASSIGN', ticketId, decision.departmentId + ' · ' + owner.id);
        await tx.notification.create({ data: {
          grievanceId: ticketId, departmentId: grievance.departmentId, action: 'AUTO_ASSIGN',
          recipientId: owner.id, delivery: initialDelivery(),
        } });
      }
      return {
        id: ticketId,
        status: grievance.status,
        priority: grievance.priority,
        categoryId: grievance.categoryId,
        departmentId: grievance.departmentId,
        gateOutcome: decision.gateOutcome,
        requiresHumanReview: decision.requiresHumanReview,
        confidence: null,
        reasonCodes: decision.reasonCodes,
        reviewReason: decision.reviewReason,
        policyVersion: decision.policyVersion,
        dueAt,
        ...policyDetails({ ...policy, dueAt }),
        proposalId,
        proposalEvidence,
      };
    });
    return await withTrace('duplicate-agent', request, {
      protectedFiling: decision.protectedFiling,
      sensitive: decision.sensitive,
      knownDetails: { categoryId: decision.categoryId },
    }, async () => {
      const { proposalEvidence, ...saved } = await save();
      if (!suppressAutomation) {
        recordAgentResult(Number(Boolean(saved.proposalId)), 'proposals');
        await summarizeCaseEvidence({ kind: 'duplicate', proposal: proposalEvidence }, request.signal);
      }
      return NextResponse.json({ data: {
        grievance: saved,
        privateReceipt: receipt?.receipt,
        safetyFlagged,
        requiresHumanReview: decision.requiresHumanReview,
        confidence: null,
        policyVersion: decision.policyVersion,
        reasonCodes: decision.reasonCodes,
      } }, { status: 201, headers: { 'Cache-Control': 'no-store' } });
    }, Date.now());
  } catch (error) {
    await Promise.all(storedAttachmentKeys.map(key => deleteAttachmentBlob(key).catch(cleanupError => {
      console.error('Failed to clean up an uncommitted attachment blob.', cleanupError);
    })));
    if (error instanceof Error && error.message === 'POLICY_CHANGED') return failure('Policy changed. Review and retry.', 409);
    return NextResponse.json({ error: { code: 'DATABASE_UNAVAILABLE', message: 'Could not save the grievance' } }, { status: 503 });
  }
}
