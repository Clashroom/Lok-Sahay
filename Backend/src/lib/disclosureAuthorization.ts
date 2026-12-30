import type { Grievance, Prisma } from '@prisma/client';
import type { AuthUser } from './authJwt';
import { prisma } from './db';
import { restricted } from './caseAccess';
import { randomBytes } from 'node:crypto';

export const CCID_FIELDS = ['full_name', 'mobile', 'passport_photo', 'address'] as const;
export type CCIDField = (typeof CCID_FIELDS)[number];

export const CCID_FIELD_LABELS: Record<CCIDField, string> = {
  full_name: 'Full name',
  mobile: 'Contact number',
  passport_photo: 'Passport Size Image (from aadhar)',
  address: 'Residential address',
};

export const CCID_REASON_CATEGORIES = [
  'Verification of material inconsistencies',
  'Investigation of documented grievance misuse',
  'Field investigation requirements',
  'Direct communication required for resolution',
  'Administrative investigation',
  'Other authorized purpose',
] as const;
export type CCIDReasonCategory = (typeof CCID_REASON_CATEGORIES)[number];

export const CCID_MISUSE_CATEGORIES = [
  'Unauthorized contact or harassment',
  'Disclosure outside official department scope',
  'Incorrect or excessive information requested',
  'Suspected data sharing or leakage',
  'Unjustified identity access',
  'Other misuse concern',
] as const;

export const CCID_GRANT_TTL_MS = 10 * 60 * 1000; // 10 minutes
export const CCID_GENERIC_UNAVAILABLE = 'Grievance is unavailable or ineligible for identity disclosure.';

export function ccidDemoMode(): boolean {
  return process.env.NODE_ENV !== 'production' || process.env.CCID_DEMO_ENABLED === 'true';
}

export function ccidOperationalEnabled(): boolean {
  return process.env.CCID_OPERATIONAL_ENABLED === 'true';
}

export function makeCCIDReference(): string {
  const year = new Date().getUTCFullYear();
  const suffix = randomBytes(3).toString('hex').toUpperCase();
  return `CCID-${year}-${suffix}`;
}

export function makeMisuseReference(): string {
  const year = new Date().getUTCFullYear();
  const suffix = randomBytes(3).toString('hex').toUpperCase();
  return `CCID-MIS-${year}-${suffix}`;
}

export type VerifiedStaff = {
  id: string;
  displayName: string;
  role: 'OFFICER' | 'ADMIN';
  departmentId: string;
  staffLevel: number;
};

/**
 * Strictly verifies Senior Officer status (role === OFFICER && staffLevel === 2)
 * against PostgreSQL — NEVER from officer ID prefixes or stale JWT claims.
 */
export async function requireSeniorOfficer(
  db: Prisma.TransactionClient | typeof prisma,
  user: AuthUser | null,
): Promise<VerifiedStaff | null> {
  if (!user || user.role !== 'officer') return null;
  const staff = await db.user.findUnique({
    where: { id: user.id },
    select: { id: true, displayName: true, role: true, departmentId: true, staffLevel: true },
  });
  if (!staff || staff.role !== 'OFFICER' || staff.staffLevel !== 2) return null;
  if (staff.departmentId !== user.department_id) return null;
  return { ...staff, role: 'OFFICER' };
}

export async function requireAdminStaff(
  db: Prisma.TransactionClient | typeof prisma,
  user: AuthUser | null,
): Promise<VerifiedStaff | null> {
  if (!user || user.role !== 'admin') return null;
  const staff = await db.user.findUnique({
    where: { id: user.id },
    select: { id: true, displayName: true, role: true, departmentId: true, staffLevel: true },
  });
  if (!staff || staff.role !== 'ADMIN') return null;
  return { ...staff, role: 'ADMIN' };
}

export function isGrievanceProtectedForCCID(row: Pick<Grievance, 'sensitive' | 'identityHiding' | 'protectedFiling' | 'categoryId'>): boolean {
  return restricted(row);
}

/**
 * Looks up a grievance strictly within the Senior Officer's assigned department.
 * Returns null for missing, out-of-scope, or protected grievances so callers
 * can emit a consistent generic response without leaking existence.
 */
export async function findEligibleGrievance(
  db: Prisma.TransactionClient | typeof prisma,
  grievanceId: string,
  departmentId: string,
): Promise<{ grievance: Grievance | null; reason: 'ok' | 'unavailable' | 'protected' }> {
  const row = await db.grievance.findUnique({ where: { id: grievanceId.trim().toUpperCase() } });
  if (!row || row.departmentId !== departmentId) {
    return { grievance: null, reason: 'unavailable' };
  }
  if (isGrievanceProtectedForCCID(row)) {
    return { grievance: null, reason: 'protected' };
  }
  if (row.status === 'CLOSED' || row.routingLocked) {
    return { grievance: null, reason: 'unavailable' };
  }
  return { grievance: row, reason: 'ok' };
}

/**
 * Automatically revokes any active/unconsumed CCID grants and cancels pending
 * requests when a grievance is transferred, closed, or reclassified as protected.
 */
export async function invalidateGrantsForGrievance(
  tx: Prisma.TransactionClient,
  grievanceId: string,
  reason: string,
): Promise<number> {
  const now = new Date();
  const requests = await tx.identityDisclosureRequest.findMany({
    where: {
      grievanceId,
      status: { in: ['PENDING_ADMIN', 'APPROVED'] },
    },
    select: { id: true, status: true },
  });
  if (!requests.length) return 0;

  const ids = requests.map(r => r.id);
  await tx.identityDisclosureGrant.updateMany({
    where: { requestId: { in: ids }, consumedAt: null, revokedAt: null },
    data: { revokedAt: now, revocationReason: reason },
  });
  await tx.identityDisclosureRequest.updateMany({
    where: { id: { in: ids }, status: { in: ['PENDING_ADMIN', 'APPROVED'] } },
    data: { status: 'REVOKED', revision: { increment: 1 } },
  });
  return ids.length;
}

/**
 * Expires any approved grants whose 10-minute window has elapsed.
 */
export async function expireStaleGrants(db: Prisma.TransactionClient | typeof prisma): Promise<void> {
  const now = new Date();
  const expired = await db.identityDisclosureRequest.findMany({
    where: {
      status: 'APPROVED',
      expiresAt: { lte: now },
    },
    select: { id: true },
  });
  if (!expired.length) return;
  const ids = expired.map(r => r.id);
  await db.identityDisclosureGrant.updateMany({
    where: { requestId: { in: ids }, consumedAt: null, revokedAt: null },
    data: { revokedAt: now, revocationReason: 'Authorization window expired (10 minutes).' },
  });
  await db.identityDisclosureRequest.updateMany({
    where: { id: { in: ids }, status: 'APPROVED' },
    data: { status: 'EXPIRED', revision: { increment: 1 } },
  });
}
