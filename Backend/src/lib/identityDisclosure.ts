import { createHash } from 'node:crypto';
import bcrypt from 'bcryptjs';
import type { DisclosureStatus, Grievance, Prisma, SyntheticComplainantRecord } from '@prisma/client';
import { prisma } from './db';
import { recordEvent } from './audit';
import { decryptField, encryptField } from './dataProtection';
import { categoryFor } from './portal';
import { readDataset } from './datasets';
import {
  CCID_FIELD_LABELS,
  CCID_FIELDS,
  CCID_GENERIC_UNAVAILABLE,
  CCID_GRANT_TTL_MS,
  ccidDemoMode,
  expireStaleGrants,
  findEligibleGrievance,
  isGrievanceProtectedForCCID,
  makeCCIDReference,
  makeMisuseReference,
  type CCIDField,
  type VerifiedStaff,
} from './disclosureAuthorization';
import {
  notifyCCIDDecision,
  notifyCCIDDisclosed,
  notifyCCIDMisuseReport,
  notifyCCIDRequested,
} from './disclosureNotifications';

const SYNTHETIC_FIRST_NAMES = ['Aarav', 'Meera', 'Suresh', 'Pratiksha', 'Rohan', 'Kavita', 'Nilesh', 'Sunita'];
const SYNTHETIC_LAST_NAMES = ['Deshmukh', 'Patil', 'Jadhav', 'Kulkarni', 'Chavan', 'Shinde', 'Gaikwad', 'More'];
const SYNTHETIC_STREETS = ['Station Road', 'Vazirabad Main Lane', 'CIDCO Sector N-2', 'Taroda Naka', 'Itwara Market Lane', 'Shivaji Nagar'];

function maskName(fullName: string): string {
  return fullName
    .split(/\s+/)
    .map(part => (part.length <= 1 ? '*' : part[0] + '*'.repeat(Math.min(4, part.length - 1))))
    .join(' ');
}

function makeSyntheticPassportSvg(initials: string, citizenRef: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="180" height="220" viewBox="0 0 180 220">
    <rect width="180" height="220" rx="8" fill="#E2E8F0"/>
    <circle cx="90" cy="82" r="34" fill="#94A3B8"/>
    <path d="M32 192c4-38 28-56 58-56s54 18 58 56" fill="#64748B"/>
    <rect x="0" y="188" width="180" height="32" fill="#0B2545"/>
    <text x="90" y="203" text-anchor="middle" fill="#FFFFFF" font-family="sans-serif" font-size="10" font-weight="700">SYNTHETIC DEMO</text>
    <text x="90" y="214" text-anchor="middle" fill="#FDBA74" font-family="monospace" font-size="8">${initials} · ${citizenRef}</text>
  </svg>`;
  return `data:image/svg+xml;base64,${Buffer.from(svg, 'utf8').toString('base64')}`;
}

/**
 * Retrieves or creates an isolated, AES-256-GCM encrypted SYNTHETIC demo complainant record.
 * Never derives or reverses phoneHash, OTPs, WhatsApp links, attachments, or protected filings.
 */
export async function getOrCreateSyntheticProfile(
  tx: Prisma.TransactionClient | typeof prisma,
  grievance: Grievance,
): Promise<SyntheticComplainantRecord | null> {
  if (isGrievanceProtectedForCCID(grievance)) return null;
  const existing = await tx.syntheticComplainantRecord.findUnique({
    where: { grievanceId: grievance.id },
  });
  if (existing) return existing;
  if (!ccidDemoMode()) return null;

  const seed = createHash('sha256').update(`ccid-synthetic:${grievance.id}`).digest();
  const first = SYNTHETIC_FIRST_NAMES[seed[0] % SYNTHETIC_FIRST_NAMES.length];
  const last = SYNTHETIC_LAST_NAMES[seed[1] % SYNTHETIC_LAST_NAMES.length];
  const fullName = `${first} ${last}`;
  const tail = String(1000 + (seed.readUInt16BE(2) % 9000));
  const mobile = `98${String(1000 + (seed.readUInt16BE(4) % 9000))}${tail}`;
  const email = `${first.toLowerCase()}.${last.toLowerCase()}.${tail}@demo.invalid`;
  const street = SYNTHETIC_STREETS[seed[6] % SYNTHETIC_STREETS.length];
  const houseNo = 10 + (seed[7] % 89);
  const address = `House ${houseNo}, ${street}, ${grievance.locality || 'Nanded Town'}, ${grievance.taluka || 'Nanded'} (Fictional Demo Address)`;
  const citizenRef = `CIT-DEMO-${seed.subarray(8, 11).toString('hex').toUpperCase()}`;
  const initials = `${first[0]}${last[0]}`.toUpperCase();
  const passportSvg = makeSyntheticPassportSvg(initials, citizenRef);

  const ctx = `ccid-syn:${grievance.id}`;
  return tx.syntheticComplainantRecord.upsert({
    where: { grievanceId: grievance.id },
    create: {
      grievanceId: grievance.id,
      citizenRef,
      fullNameMasked: maskName(fullName),
      fullNameEnc: encryptField(fullName, `${ctx}:name`),
      mobileMasked: `XXXXXX${tail}`,
      mobileEnc: encryptField(mobile, `${ctx}:mobile`),
      emailMasked: `${first[0].toLowerCase()}****@demo.invalid`,
      emailEnc: encryptField(email, `${ctx}:email`),
      addressEnc: encryptField(address, `${ctx}:address`),
      passportPhotoDataEnc: encryptField(passportSvg, `${ctx}:photo`),
      verified: Boolean(grievance.phoneHash || grievance.citizenId || ccidDemoMode()),
      isSyntheticDemo: true,
    },
    update: {},
  });
}

function asFieldArray(raw: Prisma.JsonValue): CCIDField[] {
  if (!Array.isArray(raw)) return [];
  const allowed = new Set<string>(CCID_FIELDS);
  return raw.filter((v): v is CCIDField => typeof v === 'string' && allowed.has(v));
}

function formatMaskedPlaceholderAddress(locality: string | null | undefined, taluka: string | null | undefined): string {
  const cleanLocality = locality && locality.trim() && !locality.includes('[') ? locality.trim() : 'Nanded Town';
  const cleanTaluka = taluka && taluka.trim() && !taluka.includes('[') ? taluka.trim() : 'Nanded';
  return `H.No. **, ********, ${cleanLocality}, ${cleanTaluka}`;
}

export function serializeMaskedProfile(
  grievance: Grievance,
  categoryLabel: string,
  departmentName: string,
  syn: SyntheticComplainantRecord | null,
) {
  const availableFields: CCIDField[] = [];
  if (syn) {
    availableFields.push('full_name', 'mobile', 'passport_photo', 'address');
  }
  const maskedAddress = formatMaskedPlaceholderAddress(grievance.locality, grievance.taluka);
  return {
    grievance_id: grievance.id,
    category: categoryLabel,
    department_id: grievance.departmentId,
    department_name: departmentName,
    submitted_at: grievance.submittedAt.toISOString(),
    status: grievance.status,
    priority: grievance.priority,
    masked_description: grievance.descriptionMasked,
    is_synthetic_demo: syn?.isSyntheticDemo ?? false,
    has_profile: Boolean(syn),
    available_fields: availableFields,
    fields: syn
      ? {
          full_name: syn.fullNameMasked,
          mobile: syn.mobileMasked,
          email: syn.emailMasked ?? 'Unavailable',
          address: maskedAddress,
          identity_verification: syn.verified ? 'Verified' : 'Unverified',
          citizen_reference: syn.citizenRef,
        }
      : {
          full_name: 'Unavailable',
          mobile: 'Unavailable',
          email: 'Unavailable',
          address: 'Not collected',
          identity_verification: 'Unavailable',
          citizen_reference: 'Unavailable',
        },
  };
}

function decryptJustification(req: { id: string; encryptedJustification: Uint8Array }): string {
  try {
    return decryptField(req.encryptedJustification, `ccid-req:${req.id}:justification`).toString('utf8');
  } catch {
    return '[Withheld: integrity verification failed]';
  }
}

async function getDeptMap() {
  const map = new Map<string, string>();
  try {
    const csvRows = await readDataset('departments');
    for (const r of csvRows) {
      map.set(r.department_id, r.department_name);
    }
  } catch {
    // Fall back to DB table if CSV unavailable
  }
  const dbRows = await prisma.department.findMany({ select: { id: true, name: true } }).catch(() => []);
  for (const r of dbRows) {
    if (!map.has(r.id)) map.set(r.id, r.name);
  }
  return map;
}

export async function lookupGrievanceForCCID(staff: VerifiedStaff, grievanceId: string) {
  await expireStaleGrants(prisma);
  const { grievance, reason } = await findEligibleGrievance(prisma, grievanceId, staff.departmentId);
  if (!grievance) {
    if (reason === 'protected') {
      return { ok: false as const, status: 403, code: 'PROTECTED_GRIEVANCE', message: 'Protected or anonymous grievances cannot be disclosed through CCID.' };
    }
    return { ok: false as const, status: 404, code: 'UNAVAILABLE', message: CCID_GENERIC_UNAVAILABLE };
  }

  const syn = await getOrCreateSyntheticProfile(prisma, grievance);
  const category = await categoryFor(grievance.categoryId);
  const deptMap = await getDeptMap();
  const categoryLabel = category ? `${category.category} — ${category.subcategory}` : grievance.categoryId;
  const deptName = deptMap.get(grievance.departmentId) ?? grievance.departmentId;

  const existing = await prisma.identityDisclosureRequest.findFirst({
    where: {
      grievanceId: grievance.id,
      status: { in: ['PENDING_ADMIN', 'APPROVED'] },
    },
    orderBy: { createdAt: 'desc' },
    include: { grant: true, accessLogs: { orderBy: { timestamp: 'desc' } } },
  });

  const officerMap = await prisma.user.findMany({
    where: { id: { in: [staff.id, existing?.requestedBy, existing?.reviewedBy].filter((v): v is string => Boolean(v)) } },
    select: { id: true, displayName: true, role: true },
  });
  const names = new Map(officerMap.map(u => [u.id, u.displayName]));

  return {
    ok: true as const,
    data: {
      profile: serializeMaskedProfile(grievance, categoryLabel, deptName, syn),
      activeRequest: existing ? serializeRequestSummary(existing, names, deptMap, true) : null,
      demoMode: ccidDemoMode(),
    },
  };
}

function serializeRequestSummary(
  req: {
    id: string;
    requestReference: string;
    grievanceId: string;
    departmentId: string;
    requestedBy: string;
    reasonCategory: string;
    encryptedJustification: Uint8Array;
    requestedFields: Prisma.JsonValue;
    approvedFields: Prisma.JsonValue;
    status: DisclosureStatus;
    reviewedBy: string | null;
    reviewedAt: Date | null;
    rejectionReason: string | null;
    expiresAt: Date | null;
    createdAt: Date;
    updatedAt: Date;
    isSyntheticDemo: boolean;
    grant?: {
      id: string;
      expiresAt: Date;
      consumedAt: Date | null;
      revokedAt: Date | null;
      revocationReason: string | null;
    } | null;
    accessLogs?: Array<{
      id: string;
      actorId: string;
      actorRole: string;
      action: string;
      fieldNames: Prisma.JsonValue;
      timestamp: Date;
      outcome: string;
    }>;
  },
  names: Map<string, string>,
  deptMap: Map<string, string>,
  includeJustification = false,
) {
  return {
    id: req.id,
    request_reference: req.requestReference,
    grievance_id: req.grievanceId,
    department_id: req.departmentId,
    department_name: deptMap.get(req.departmentId) ?? req.departmentId,
    requested_by: req.requestedBy,
    requested_by_name: names.get(req.requestedBy) ?? req.requestedBy,
    reason_category: req.reasonCategory,
    ...(includeJustification ? { justification: decryptJustification(req) } : {}),
    requested_fields: asFieldArray(req.requestedFields),
    approved_fields: asFieldArray(req.approvedFields),
    status: req.status,
    reviewed_by: req.reviewedBy,
    reviewed_by_name: req.reviewedBy ? (names.get(req.reviewedBy) ?? req.reviewedBy) : null,
    reviewed_at: req.reviewedAt?.toISOString() ?? null,
    rejection_reason: req.rejectionReason,
    expires_at: req.expiresAt?.toISOString() ?? null,
    created_at: req.createdAt.toISOString(),
    updated_at: req.updatedAt.toISOString(),
    is_synthetic_demo: req.isSyntheticDemo,
    grant: req.grant
      ? {
          id: req.grant.id,
          expires_at: req.grant.expiresAt.toISOString(),
          consumed_at: req.grant.consumedAt?.toISOString() ?? null,
          revoked_at: req.grant.revokedAt?.toISOString() ?? null,
          revocation_reason: req.grant.revocationReason,
        }
      : null,
    access_logs: (req.accessLogs ?? []).map(log => ({
      id: log.id,
      actor_id: log.actorId,
      actor_role: log.actorRole,
      action: log.action,
      field_names: asFieldArray(log.fieldNames),
      timestamp: log.timestamp.toISOString(),
      outcome: log.outcome,
    })),
  };
}

export async function createDisclosureRequest(
  staff: VerifiedStaff,
  input: {
    grievanceId: string;
    reasonCategory: string;
    requestedFields: CCIDField[];
    justification: string;
  },
) {
  return prisma.$transaction(async tx => {
    await tx.$executeRaw`LOCK TABLE "identity_disclosure_requests" IN SHARE ROW EXCLUSIVE MODE`;
    await expireStaleGrants(tx);

    const { grievance, reason } = await findEligibleGrievance(tx, input.grievanceId, staff.departmentId);
    if (!grievance) {
      return {
        ok: false as const,
        status: reason === 'protected' ? 403 : 404,
        message: reason === 'protected'
          ? 'Protected or anonymous grievances cannot be disclosed through CCID.'
          : CCID_GENERIC_UNAVAILABLE,
      };
    }

    const syn = await getOrCreateSyntheticProfile(tx, grievance);
    if (!syn) {
      return { ok: false as const, status: 404, message: 'No eligible complainant profile available for disclosure.' };
    }

    const duplicate = await tx.identityDisclosureRequest.findFirst({
      where: {
        grievanceId: grievance.id,
        status: { in: ['PENDING_ADMIN', 'APPROVED'] },
      },
      select: { id: true, requestReference: true, status: true },
    });
    if (duplicate) {
      return {
        ok: false as const,
        status: 409,
        code: 'DUPLICATE_ACTIVE_REQUEST',
        message: `An active disclosure request (${duplicate.requestReference}) already exists for this grievance.`,
        existingRequestId: duplicate.id,
      };
    }

    const id = `ccid_${makeCCIDReference().toLowerCase().replaceAll('-', '_')}_${Date.now().toString(36)}`;
    const requestReference = makeCCIDReference();
    const encryptedJustification = encryptField(input.justification.trim(), `ccid-req:${id}:justification`);

    const created = await tx.identityDisclosureRequest.create({
      data: {
        id,
        requestReference,
        grievanceId: grievance.id,
        departmentId: staff.departmentId,
        requestedBy: staff.id,
        reasonCategory: input.reasonCategory,
        encryptedJustification,
        requestedFields: input.requestedFields,
        approvedFields: [],
        status: 'PENDING_ADMIN',
        isSyntheticDemo: syn.isSyntheticDemo,
      },
      include: { grant: true, accessLogs: true },
    });

    await tx.identityDisclosureAccessLog.create({
      data: {
        requestId: created.id,
        grievanceId: grievance.id,
        actorId: staff.id,
        actorRole: 'SENIOR_OFFICER',
        action: 'REQUEST_CREATED',
        fieldNames: input.requestedFields,
        outcome: 'PENDING_ADMIN',
      },
    });

    // Fail closed if mandatory signed audit fails.
    await recordEvent(
      tx,
      staff.id,
      'officer',
      'CCID_REQUESTED',
      created.requestReference,
      `Grievance ${grievance.id} · Dept ${staff.departmentId} · Fields: ${input.requestedFields.join(', ')}`,
      'ccid',
    );

    await notifyCCIDRequested(tx, {
      grievanceId: grievance.id,
      departmentId: staff.departmentId,
      requestReference: created.requestReference,
    });

    const deptMap = await getDeptMap();
    const names = new Map([[staff.id, staff.displayName]]);
    return {
      ok: true as const,
      data: serializeRequestSummary(created, names, deptMap, true),
    };
  });
}

export async function withdrawDisclosureRequest(staff: VerifiedStaff, requestId: string) {
  return prisma.$transaction(async tx => {
    const req = await tx.identityDisclosureRequest.findUnique({ where: { id: requestId } });
    if (!req || req.requestedBy !== staff.id || req.departmentId !== staff.departmentId) {
      return { ok: false as const, status: 404, message: 'Disclosure request not found.' };
    }
    if (req.status !== 'PENDING_ADMIN') {
      return { ok: false as const, status: 409, message: 'Only pending requests can be withdrawn.' };
    }
    const updated = await tx.identityDisclosureRequest.updateMany({
      where: { id: req.id, status: 'PENDING_ADMIN', revision: req.revision },
      data: { status: 'WITHDRAWN', revision: { increment: 1 } },
    });
    if (!updated.count) {
      return { ok: false as const, status: 409, message: 'Request state changed. Refresh and retry.' };
    }
    await tx.identityDisclosureAccessLog.create({
      data: {
        requestId: req.id,
        grievanceId: req.grievanceId,
        actorId: staff.id,
        actorRole: 'SENIOR_OFFICER',
        action: 'REQUEST_WITHDRAWN',
        fieldNames: asFieldArray(req.requestedFields),
        outcome: 'WITHDRAWN',
      },
    });
    await recordEvent(
      tx,
      staff.id,
      'officer',
      'CCID_WITHDRAWN',
      req.requestReference,
      `Grievance ${req.grievanceId} withdrawn by requester`,
      'ccid',
    );
    return { ok: true as const, data: { id: req.id, status: 'WITHDRAWN' as const } };
  });
}

export async function reviewDisclosureRequest(
  admin: VerifiedStaff,
  requestId: string,
  decision:
    | { decision: 'approve'; approvedFields: CCIDField[] }
    | { decision: 'reject'; rejectionReason: string },
) {
  return prisma.$transaction(async tx => {
    await expireStaleGrants(tx);
    const req = await tx.identityDisclosureRequest.findUnique({ where: { id: requestId } });
    if (!req) return { ok: false as const, status: 404, message: 'Disclosure request not found.' };
    if (req.requestedBy === admin.id) {
      return { ok: false as const, status: 403, message: 'Self-approval is prohibited.' };
    }
    if (req.status !== 'PENDING_ADMIN') {
      return { ok: false as const, status: 409, message: 'This request has already been decided or closed.' };
    }

    const grievance = await tx.grievance.findUnique({ where: { id: req.grievanceId } });
    if (!grievance || isGrievanceProtectedForCCID(grievance) || grievance.departmentId !== req.departmentId || grievance.status === 'CLOSED') {
      await tx.identityDisclosureRequest.updateMany({
        where: { id: req.id, status: 'PENDING_ADMIN', revision: req.revision },
        data: { status: 'REVOKED', revision: { increment: 1 } },
      });
      return { ok: false as const, status: 409, message: 'Associated grievance is no longer eligible for identity disclosure.' };
    }

    const now = new Date();
    if (decision.decision === 'reject') {
      const claim = await tx.identityDisclosureRequest.updateMany({
        where: { id: req.id, status: 'PENDING_ADMIN', revision: req.revision },
        data: {
          status: 'REJECTED',
          reviewedBy: admin.id,
          reviewedAt: now,
          rejectionReason: decision.rejectionReason.trim(),
          revision: { increment: 1 },
        },
      });
      if (!claim.count) {
        return { ok: false as const, status: 409, message: 'Concurrent decision detected. Refresh the queue.' };
      }
      await tx.identityDisclosureAccessLog.create({
        data: {
          requestId: req.id,
          grievanceId: req.grievanceId,
          actorId: admin.id,
          actorRole: 'ADMIN',
          action: 'REQUEST_REJECTED',
          fieldNames: asFieldArray(req.requestedFields),
          outcome: 'REJECTED',
        },
      });
      await recordEvent(
        tx,
        admin.id,
        'admin',
        'CCID_REJECTED',
        req.requestReference,
        `Grievance ${req.grievanceId} rejected by admin`,
        'ccid',
      );
      await notifyCCIDDecision(tx, {
        grievanceId: req.grievanceId,
        departmentId: req.departmentId,
        requestReference: req.requestReference,
        officerId: req.requestedBy,
        approved: false,
        notifyCitizen: false,
      });
      return { ok: true as const, data: { id: req.id, status: 'REJECTED' as const } };
    }

    // Approve path: subset of requested fields only — never expand scope.
    const requestedSet = new Set(asFieldArray(req.requestedFields));
    const filteredApproved = [...new Set(decision.approvedFields)].filter(f => requestedSet.has(f));
    if (!filteredApproved.length) {
      return { ok: false as const, status: 400, message: 'Select at least one requested field to approve.' };
    }
    const expiresAt = new Date(now.getTime() + CCID_GRANT_TTL_MS);

    const claim = await tx.identityDisclosureRequest.updateMany({
      where: { id: req.id, status: 'PENDING_ADMIN', revision: req.revision },
      data: {
        status: 'APPROVED',
        approvedFields: filteredApproved,
        reviewedBy: admin.id,
        reviewedAt: now,
        expiresAt,
        revision: { increment: 1 },
      },
    });
    if (!claim.count) {
      return { ok: false as const, status: 409, message: 'Concurrent decision detected. Refresh the queue.' };
    }

    await tx.identityDisclosureGrant.create({
      data: {
        requestId: req.id,
        authorizedUserId: req.requestedBy,
        approvedFields: filteredApproved,
        issuedAt: now,
        expiresAt,
      },
    });

    await tx.identityDisclosureAccessLog.create({
      data: {
        requestId: req.id,
        grievanceId: req.grievanceId,
        actorId: admin.id,
        actorRole: 'ADMIN',
        action: 'REQUEST_APPROVED',
        fieldNames: filteredApproved,
        outcome: 'APPROVED',
      },
    });

    await recordEvent(
      tx,
      admin.id,
      'admin',
      'CCID_APPROVED',
      req.requestReference,
      `Grievance ${req.grievanceId} · Approved fields: ${filteredApproved.join(', ')} · Expires: ${expiresAt.toISOString()}`,
      'ccid',
    );

    const notification = await notifyCCIDDecision(tx, {
      grievanceId: req.grievanceId,
      departmentId: req.departmentId,
      requestReference: req.requestReference,
      officerId: req.requestedBy,
      approved: true,
      notifyCitizen: Boolean(grievance.phoneHash),
    });

    return {
      ok: true as const,
      data: {
        id: req.id,
        status: 'APPROVED' as const,
        approved_fields: filteredApproved,
        expires_at: expiresAt.toISOString(),
        citizen_notification_delivery: notification.citizenDelivery,
      },
    };
  });
}

/**
 * Single-use authenticated reveal of approved fields.
 * Requires Senior Officer password reauthentication, checks grant validity &
 * grievance eligibility, records signed audit trail + citizen access notification
 * atomically, and fails closed on any error.
 */
export async function revealApprovedDetails(
  staff: VerifiedStaff,
  requestId: string,
  password: string,
) {
  // Reauthenticate requester password against DB hash.
  const dbUser = await prisma.user.findUnique({
    where: { id: staff.id },
    select: { passwordHash: true, staffLevel: true, role: true, departmentId: true },
  });
  if (!dbUser || dbUser.role !== 'OFFICER' || dbUser.staffLevel !== 2 || dbUser.departmentId !== staff.departmentId) {
    return { ok: false as const, status: 403, message: 'Senior Officer authorization is no longer valid.' };
  }
  const passwordOk = await bcrypt.compare(password, dbUser.passwordHash);
  if (!passwordOk) {
    return { ok: false as const, status: 401, code: 'REAUTH_FAILED', message: 'Password verification failed. Please enter your current password.' };
  }

  return prisma.$transaction(async tx => {
    await expireStaleGrants(tx);
    const req = await tx.identityDisclosureRequest.findUnique({
      where: { id: requestId },
      include: { grant: true },
    });
    if (!req || req.requestedBy !== staff.id || req.departmentId !== staff.departmentId) {
      return { ok: false as const, status: 404, message: 'Disclosure authorization not found.' };
    }
    if (req.status === 'ACCESSED' || req.grant?.consumedAt) {
      return { ok: false as const, status: 409, code: 'ALREADY_CONSUMED', message: 'This single-use authorization has already been consumed.' };
    }
    if (req.status === 'EXPIRED' || !req.grant || req.grant.expiresAt <= new Date()) {
      return { ok: false as const, status: 409, code: 'GRANT_EXPIRED', message: 'This authorization window has expired.' };
    }
    if (req.status !== 'APPROVED' || req.grant.revokedAt) {
      return { ok: false as const, status: 409, code: 'GRANT_REVOKED', message: 'This authorization is no longer valid.' };
    }
    if (req.grant.authorizedUserId !== staff.id) {
      return { ok: false as const, status: 403, message: 'Only the named authorized recipient can access these details.' };
    }

    const grievance = await tx.grievance.findUnique({ where: { id: req.grievanceId } });
    if (!grievance || grievance.departmentId !== staff.departmentId || isGrievanceProtectedForCCID(grievance) || grievance.status === 'CLOSED') {
      await tx.identityDisclosureGrant.update({
        where: { id: req.grant.id },
        data: { revokedAt: new Date(), revocationReason: 'Grievance transferred, closed, or reclassified.' },
      });
      await tx.identityDisclosureRequest.update({
        where: { id: req.id },
        data: { status: 'REVOKED', revision: { increment: 1 } },
      });
      return { ok: false as const, status: 409, code: 'GRANT_REVOKED', message: 'Grievance is no longer eligible; grant has been revoked.' };
    }

    const syn = await tx.syntheticComplainantRecord.findUnique({ where: { grievanceId: req.grievanceId } });
    if (!syn) {
      return { ok: false as const, status: 404, message: 'Authorized complainant record is unavailable.' };
    }

    const now = new Date();
    const fields = asFieldArray(req.grant.approvedFields);

    // Atomic single-use claim on both grant & request.
    const grantClaim = await tx.identityDisclosureGrant.updateMany({
      where: { id: req.grant.id, consumedAt: null, revokedAt: null, expiresAt: { gt: now } },
      data: { consumedAt: now },
    });
    if (!grantClaim.count) {
      return { ok: false as const, status: 409, code: 'ALREADY_CONSUMED', message: 'This single-use authorization has already been consumed.' };
    }
    await tx.identityDisclosureRequest.update({
      where: { id: req.id },
      data: { status: 'ACCESSED', revision: { increment: 1 } },
    });

    // Mandatory audit writes — fail closed on error.
    await tx.identityDisclosureAccessLog.create({
      data: {
        requestId: req.id,
        grievanceId: req.grievanceId,
        actorId: staff.id,
        actorRole: 'SENIOR_OFFICER',
        action: 'DETAILS_DISCLOSED',
        fieldNames: fields,
        outcome: 'ACCESSED',
      },
    });
    await recordEvent(
      tx,
      staff.id,
      'officer',
      'CCID_DISCLOSED',
      req.requestReference,
      `Grievance ${req.grievanceId} · Accessed fields: ${fields.join(', ')}`,
      'ccid',
    );

    const citizenNotification = await notifyCCIDDisclosed(tx, {
      grievanceId: req.grievanceId,
      departmentId: req.departmentId,
      requestReference: req.requestReference,
      notifyCitizen: Boolean(grievance.phoneHash),
    });

    // Decrypt ONLY explicitly approved fields.
    const ctx = `ccid-syn:${req.grievanceId}`;
    const revealed: Partial<Record<CCIDField, string>> = {};
    if (fields.includes('full_name')) {
      revealed.full_name = decryptField(syn.fullNameEnc, `${ctx}:name`).toString('utf8');
    }
    if (fields.includes('mobile')) {
      revealed.mobile = decryptField(syn.mobileEnc, `${ctx}:mobile`).toString('utf8');
    }
    if (fields.includes('address')) {
      revealed.address = decryptField(syn.addressEnc, `${ctx}:address`).toString('utf8');
    }
    if (fields.includes('passport_photo') && syn.passportPhotoDataEnc) {
      revealed.passport_photo = decryptField(syn.passportPhotoDataEnc, `${ctx}:photo`).toString('utf8');
    }

    return {
      ok: true as const,
      data: {
        request_reference: req.requestReference,
        grievance_id: req.grievanceId,
        authorized_officer_id: staff.id,
        accessed_at: now.toISOString(),
        approved_fields: fields,
        is_synthetic_demo: syn.isSyntheticDemo,
        auto_hide_seconds: 60,
        citizen_notification_delivery: citizenNotification.citizenDelivery,
        fields: revealed,
      },
    };
  });
}

export async function listOfficerCCIDRequests(
  staff: VerifiedStaff,
  opts: { status?: string; search?: string; from?: string; to?: string; page?: number; pageSize?: number },
) {
  await expireStaleGrants(prisma);
  const page = Math.max(1, opts.page ?? 1);
  const pageSize = Math.min(50, Math.max(1, opts.pageSize ?? 10));

  const baseWhere: Prisma.IdentityDisclosureRequestWhereInput = {
    requestedBy: staff.id,
    departmentId: staff.departmentId,
  };
  const where: Prisma.IdentityDisclosureRequestWhereInput = {
    ...baseWhere,
    ...(opts.status && opts.status !== 'ALL' ? { status: opts.status as DisclosureStatus } : {}),
    ...(opts.search?.trim()
      ? {
          OR: [
            { requestReference: { contains: opts.search.trim(), mode: 'insensitive' } },
            { grievanceId: { contains: opts.search.trim(), mode: 'insensitive' } },
            { reasonCategory: { contains: opts.search.trim(), mode: 'insensitive' } },
          ],
        }
      : {}),
    ...((opts.from || opts.to)
      ? {
          createdAt: {
            ...(opts.from ? { gte: new Date(opts.from) } : {}),
            ...(opts.to ? { lte: new Date(`${opts.to}T23:59:59.999Z`) } : {}),
          },
        }
      : {}),
  };

  const [totalCount, pendingCount, approvedCount, rejectedCount, filteredTotal, items] = await prisma.$transaction([
    prisma.identityDisclosureRequest.count({ where: baseWhere }),
    prisma.identityDisclosureRequest.count({ where: { ...baseWhere, status: 'PENDING_ADMIN' } }),
    prisma.identityDisclosureRequest.count({ where: { ...baseWhere, status: { in: ['APPROVED', 'ACCESSED'] } } }),
    prisma.identityDisclosureRequest.count({ where: { ...baseWhere, status: 'REJECTED' } }),
    prisma.identityDisclosureRequest.count({ where }),
    prisma.identityDisclosureRequest.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * pageSize,
      take: pageSize,
      include: { grant: true, accessLogs: { orderBy: { timestamp: 'desc' }, take: 20 } },
    }),
  ]);

  const userIds = [...new Set(items.flatMap(r => [r.requestedBy, r.reviewedBy]).filter((v): v is string => Boolean(v)))];
  const users = await prisma.user.findMany({ where: { id: { in: userIds } }, select: { id: true, displayName: true } });
  const names = new Map(users.map(u => [u.id, u.displayName]));
  const deptMap = await getDeptMap();

  return {
    summary: {
      total: totalCount,
      pending: pendingCount,
      approved: approvedCount,
      rejected: rejectedCount,
    },
    pagination: { page, pageSize, total: filteredTotal, totalPages: Math.max(1, Math.ceil(filteredTotal / pageSize)) },
    items: items.map(item => serializeRequestSummary(item, names, deptMap, true)),
  };
}

export async function listAdminCCIDDashboard(
  opts: { tab?: string; status?: string; departmentId?: string; search?: string; from?: string; to?: string; page?: number; pageSize?: number },
) {
  await expireStaleGrants(prisma);
  const page = Math.max(1, opts.page ?? 1);
  const pageSize = Math.min(50, Math.max(1, opts.pageSize ?? 10));
  const todayStart = new Date();
  todayStart.setUTCHours(0, 0, 0, 0);

  const tab = opts.tab ?? 'pending';
  const where: Prisma.IdentityDisclosureRequestWhereInput = {
    ...(tab === 'pending'
      ? { status: 'PENDING_ADMIN' }
      : opts.status && opts.status !== 'ALL'
        ? { status: opts.status as DisclosureStatus }
        : {}),
    ...(opts.departmentId && opts.departmentId !== 'ALL' ? { departmentId: opts.departmentId } : {}),
    ...(opts.search?.trim()
      ? {
          OR: [
            { requestReference: { contains: opts.search.trim(), mode: 'insensitive' } },
            { grievanceId: { contains: opts.search.trim(), mode: 'insensitive' } },
            { requestedBy: { contains: opts.search.trim(), mode: 'insensitive' } },
            { reasonCategory: { contains: opts.search.trim(), mode: 'insensitive' } },
          ],
        }
      : {}),
    ...((opts.from || opts.to)
      ? {
          createdAt: {
            ...(opts.from ? { gte: new Date(opts.from) } : {}),
            ...(opts.to ? { lte: new Date(`${opts.to}T23:59:59.999Z`) } : {}),
          },
        }
      : {}),
  };

  const [pendingCount, approvedToday, rejectedToday, completedCount, filteredTotal, items, auditLogs] = await prisma.$transaction([
    prisma.identityDisclosureRequest.count({ where: { status: 'PENDING_ADMIN' } }),
    prisma.identityDisclosureRequest.count({ where: { status: { in: ['APPROVED', 'ACCESSED'] }, reviewedAt: { gte: todayStart } } }),
    prisma.identityDisclosureRequest.count({ where: { status: 'REJECTED', reviewedAt: { gte: todayStart } } }),
    prisma.identityDisclosureRequest.count({ where: { status: 'ACCESSED' } }),
    prisma.identityDisclosureRequest.count({ where }),
    prisma.identityDisclosureRequest.findMany({
      where,
      orderBy: { createdAt: tab === 'pending' ? 'asc' : 'desc' },
      skip: (page - 1) * pageSize,
      take: pageSize,
      include: { grant: true, accessLogs: { orderBy: { timestamp: 'desc' }, take: 20 } },
    }),
    prisma.identityDisclosureAccessLog.findMany({
      orderBy: { timestamp: 'desc' },
      take: 100,
      include: { request: { select: { requestReference: true, departmentId: true } } },
    }),
  ]);

  const userIds = [...new Set([
    ...items.flatMap(r => [r.requestedBy, r.reviewedBy]),
    ...auditLogs.map(l => l.actorId),
  ].filter((v): v is string => Boolean(v)))];
  const users = await prisma.user.findMany({ where: { id: { in: userIds } }, select: { id: true, displayName: true } });
  const names = new Map(users.map(u => [u.id, u.displayName]));
  const deptMap = await getDeptMap();

  return {
    summary: {
      pending: pendingCount,
      approvedToday,
      rejectedToday,
      completed: completedCount,
    },
    pagination: { page, pageSize, total: filteredTotal, totalPages: Math.max(1, Math.ceil(filteredTotal / pageSize)) },
    items: items.map(item => serializeRequestSummary(item, names, deptMap, true)),
    audit: auditLogs.map(log => ({
      id: log.id,
      request_id: log.requestId,
      request_reference: log.request.requestReference,
      grievance_id: log.grievanceId,
      department_id: log.request.departmentId,
      department_name: deptMap.get(log.request.departmentId) ?? log.request.departmentId,
      actor_id: log.actorId,
      actor_name: names.get(log.actorId) ?? log.actorId,
      actor_role: log.actorRole,
      action: log.action,
      field_names: asFieldArray(log.fieldNames),
      timestamp: log.timestamp.toISOString(),
      outcome: log.outcome,
    })),
  };
}

export async function getAdminCCIDRequestDetail(requestId: string) {
  await expireStaleGrants(prisma);
  const req = await prisma.identityDisclosureRequest.findUnique({
    where: { id: requestId },
    include: { grant: true, accessLogs: { orderBy: { timestamp: 'desc' } } },
  });
  if (!req) return null;

  const grievance = await prisma.grievance.findUnique({ where: { id: req.grievanceId } });
  const syn = grievance ? await getOrCreateSyntheticProfile(prisma, grievance) : null;
  const category = grievance ? await categoryFor(grievance.categoryId) : undefined;
  const deptMap = await getDeptMap();
  const users = await prisma.user.findMany({
    where: { id: { in: [req.requestedBy, req.reviewedBy, ...(req.accessLogs ?? []).map(l => l.actorId)].filter((v): v is string => Boolean(v)) } },
    select: { id: true, displayName: true },
  });
  const names = new Map(users.map(u => [u.id, u.displayName]));

  return {
    request: serializeRequestSummary(req, names, deptMap, true),
    profile: grievance
      ? serializeMaskedProfile(
          grievance,
          category ? `${category.category} — ${category.subcategory}` : grievance.categoryId,
          deptMap.get(grievance.departmentId) ?? grievance.departmentId,
          syn,
        )
      : null,
  };
}

export async function getCitizenCCIDHistory(phoneHash: string, citizenId: string) {
  await expireStaleGrants(prisma);
  const grievances = await prisma.grievance.findMany({
    where: { phoneHash, protectedFiling: false, sensitive: false, identityHiding: false },
    select: { id: true },
  });
  const grievanceIds = grievances.map(g => g.id);
  if (!grievanceIds.length) {
    return { entries: [], misuseReports: [] };
  }

  const requests = await prisma.identityDisclosureRequest.findMany({
    where: {
      grievanceId: { in: grievanceIds },
      status: { in: ['APPROVED', 'ACCESSED', 'EXPIRED', 'REVOKED'] },
    },
    orderBy: { reviewedAt: 'desc' },
    include: { grant: true },
  });

  const notices = await prisma.notification.findMany({
    where: {
      grievanceId: { in: grievanceIds },
      action: { in: ['CCID_APPROVED', 'CCID_DISCLOSED'] },
      recipientId: '@citizen',
    },
    select: { grievanceId: true, action: true, whatsappState: true, dedupeKey: true },
  });
  const deliveryMap = new Map(notices.map(n => [n.dedupeKey ?? '', n.whatsappState ?? 'unavailable']));

  const deptMap = await getDeptMap();
  const misuseReports = await prisma.disclosureMisuseReport.findMany({
    where: { citizenId },
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      reportReference: true,
      requestId: true,
      grievanceId: true,
      category: true,
      status: true,
      createdAt: true,
    },
  });

  // Never expose confidential justification or raw investigation notes to citizens.
  return {
    entries: requests.map(r => {
      const approved = asFieldArray(r.approvedFields);
      const approvalState = deliveryMap.get(`ccid:${r.requestReference}:citizen:approved`) ?? 'unavailable';
      const accessState = deliveryMap.get(`ccid:${r.requestReference}:citizen:disclosed`) ?? null;
      return {
        request_id: r.id,
        request_reference: r.requestReference,
        grievance_id: r.grievanceId,
        department_name: deptMap.get(r.departmentId) ?? r.departmentId,
        authorized_officer_designation: 'Senior Officer',
        approved_categories: approved.map(f => CCID_FIELD_LABELS[f]),
        citizen_purpose: r.reasonCategory,
        authorized_at: r.reviewedAt?.toISOString() ?? null,
        accessed_at: r.grant?.consumedAt?.toISOString() ?? null,
        status: r.status,
        approval_whatsapp_state: approvalState,
        access_whatsapp_state: accessState,
      };
    }),
    misuseReports: misuseReports.map(m => ({
      id: m.id,
      report_reference: m.reportReference,
      request_id: m.requestId,
      grievance_id: m.grievanceId,
      category: m.category,
      status: m.status,
      created_at: m.createdAt.toISOString(),
    })),
  };
}

export async function submitCCIDMisuseReport(
  citizen: { id: string; phoneHash: string },
  input: {
    requestId: string;
    category: string;
    description: string;
    evidenceNote?: string;
  },
) {
  return prisma.$transaction(async tx => {
    const req = await tx.identityDisclosureRequest.findUnique({
      where: { id: input.requestId },
      include: { grant: true },
    });
    if (!req) return { ok: false as const, status: 404, message: 'Disclosure record not found.' };

    const grievance = await tx.grievance.findUnique({
      where: { id: req.grievanceId },
      select: { id: true, phoneHash: true, departmentId: true, protectedFiling: true },
    });
    if (!grievance || grievance.protectedFiling || grievance.phoneHash !== citizen.phoneHash) {
      return { ok: false as const, status: 403, message: 'You are not authorized to report misuse for this grievance.' };
    }

    const reportReference = makeMisuseReference();
    const excludedActors = [req.requestedBy, req.reviewedBy, req.grant?.authorizedUserId]
      .filter((v): v is string => Boolean(v));

    const report = await tx.disclosureMisuseReport.create({
      data: {
        reportReference,
        requestId: req.id,
        grievanceId: req.grievanceId,
        citizenId: citizen.id,
        category: input.category,
        descriptionEnc: encryptField(input.description.trim(), `ccid-misuse:${reportReference}:desc`),
        evidenceNote: input.evidenceNote?.trim() || null,
        excludedActors: [...new Set(excludedActors)],
        status: 'OPEN_OVERSIGHT',
      },
    });

    await recordEvent(
      tx,
      citizen.id,
      'citizen',
      'CCID_MISUSE_REPORTED',
      reportReference,
      `Grievance ${req.grievanceId} · Request ${req.requestReference} · Category: ${input.category}`,
      'ccid',
    );

    await notifyCCIDMisuseReport(tx, {
      grievanceId: req.grievanceId,
      departmentId: grievance.departmentId,
      reportReference,
    });

    return {
      ok: true as const,
      data: {
        id: report.id,
        report_reference: report.reportReference,
        status: report.status,
        created_at: report.createdAt.toISOString(),
      },
    };
  });
}
