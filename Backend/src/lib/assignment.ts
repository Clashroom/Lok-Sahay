import type { Prisma } from '@prisma/client';
import { reviewerIds } from './caseAccess';

// The seeded roster uses level 0 for the department duty desk.
export function designatedOfficer(tx: Prisma.TransactionClient, departmentId: string, level = 0) {
  return tx.user.findFirst({
    where: { departmentId, role: 'OFFICER', staffLevel: level, id: { notIn: reviewerIds() } },
    orderBy: { id: 'asc' }, select: { id: true },
  });
}
