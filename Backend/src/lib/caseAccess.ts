import type { Grievance, Prisma } from '@prisma/client';
import type { AuthUser } from './authJwt';
import { readDataset } from './datasets';
import { isProtectedCategoryRow } from './policyAgent';

export const routineCases = { protectedFiling: false, sensitive: false, identityHiding: false } as const;

export function restricted(row: Pick<Grievance, keyof typeof routineCases> & { categoryId?: string }) {
  return row.protectedFiling || row.sensitive || row.identityHiding || isProtectedCategoryRow({ category_id: row.categoryId });
}

// The reviewer desk is separate from both the ordinary department queue and admin audit.
export function reviewerIds() {
  const demo = process.env.NODE_ENV !== 'production' && process.env.DEMO_AUTH_ENABLED !== 'false';
  const ids = process.env.SENSITIVE_REVIEWER_IDS ?? (demo ? 'REV-NANDED-01' : '');
  return ids.split(',').map(id => id.trim()).filter(Boolean);
}

async function protectedCategoryIds(): Promise<string[]> {
  try {
    const rows = await readDataset('categories');
    return rows.filter(isProtectedCategoryRow).map(row => row.category_id);
  } catch {
    return ['C031', 'C032', 'C033'];
  }
}

// Never authorize a case from a client-supplied department, assignee or a stale staff JWT.
// Call inside the transaction for writes, after obtaining the grievance lock.
export async function staffCaseScope(db: Prisma.TransactionClient, user: AuthUser) {
  if (user.role === 'citizen' || user.role === 'postal_desk') return null;
  const staff = await db.user.findUnique({
    where: { id: user.id }, select: { role: true, departmentId: true },
  });
  if (!staff || staff.role.toLowerCase() !== user.role || staff.departmentId !== user.department_id) return null;

  const reviewer = reviewerIds().includes(user.id);
  const protectedIds = await protectedCategoryIds();
  const routineOnly: Prisma.GrievanceWhereInput = {
    ...routineCases,
    categoryId: { notIn: protectedIds },
  };
  const primary = {
    ...routineOnly, routingLocked: false, escalationHold: null, departmentId: staff.departmentId,
    OR: [{ slaCycle: 0 }, { assignee: user.id }],
  };
  const where: Prisma.GrievanceWhereInput = reviewer
    ? { OR: [{ NOT: routineCases }, { categoryId: { in: protectedIds } }] }
    : user.role === 'admin'
      ? routineOnly
      : primary;
  // Collaborators may inspect the case, attach evidence and finish their own task.
  // Ownership, incident operations and resolution still use the narrower primary scope.
  const readWhere: Prisma.GrievanceWhereInput = reviewer || user.role === 'admin' ? where : {
    ...routineOnly, routingLocked: false, escalationHold: null,
    OR: [primary, { parallelDepartmentIds: { has: staff.departmentId } }],
  };
  return { where, readWhere, reviewer };
}

// Legacy groups can straddle queues. Use the same visible incident ID for display and stale-view checks.
export async function hiddenIncidentIds(db: Prisma.TransactionClient, scope: Prisma.GrievanceWhereInput, ids: string[]) {
  const protectedIds = await protectedCategoryIds();
  const routineOnly: Prisma.GrievanceWhereInput = { ...routineCases, categoryId: { notIn: protectedIds } };
  const hidden = await db.grievance.findMany({
    where: { incidentId: { in: ids }, NOT: { AND: [scope, routineOnly] } },
    select: { incidentId: true }, distinct: ['incidentId'],
  });
  return new Set(hidden.map(row => row.incidentId));
}
