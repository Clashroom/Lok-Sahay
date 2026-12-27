import type { Grievance, Prisma } from '@prisma/client';
import type { AuthUser } from './authJwt';

export const routineCases = { protectedFiling: false, sensitive: false, identityHiding: false } as const;

export function restricted(row: Pick<Grievance, keyof typeof routineCases>) {
  return row.protectedFiling || row.sensitive || row.identityHiding;
}

// The reviewer desk is separate from both the ordinary department queue and admin audit.
function reviewerIds() {
  const demo = process.env.NODE_ENV !== 'production' && process.env.DEMO_AUTH_ENABLED !== 'false';
  const ids = process.env.SENSITIVE_REVIEWER_IDS ?? (demo ? 'REV-NANDED-01' : '');
  return ids.split(',').map(id => id.trim()).filter(Boolean);
}

// Never authorize a case from a client-supplied department, assignee or a stale staff JWT.
// Call inside the transaction for writes, after obtaining the grievance lock.
export async function staffCaseScope(db: Prisma.TransactionClient, user: AuthUser) {
  if (user.role === 'citizen') return null;
  const staff = await db.user.findUnique({
    where: { id: user.id }, select: { role: true, departmentId: true },
  });
  if (!staff || staff.role.toLowerCase() !== user.role || staff.departmentId !== user.department_id) return null;

  const reviewer = reviewerIds().includes(user.id);
  const where: Prisma.GrievanceWhereInput = reviewer
    ? { NOT: routineCases }
    : user.role === 'admin' ? routineCases : { ...routineCases, departmentId: staff.departmentId };
  return { where, reviewer };
}

// Legacy groups can straddle queues. Use the same visible incident ID for display and stale-view checks.
export async function hiddenIncidentIds(db: Prisma.TransactionClient, scope: Prisma.GrievanceWhereInput, ids: string[]) {
  const hidden = await db.grievance.findMany({
    where: { incidentId: { in: ids }, NOT: { AND: [scope, routineCases] } },
    select: { incidentId: true }, distinct: ['incidentId'],
  });
  return new Set(hidden.map(row => row.incidentId));
}
