import type { Prisma } from '@prisma/client';

// The bell and every external citizen channel must use the same audience.
export function citizenInbox(phoneHash?: string): Prisma.NotificationWhereInput {
  if (!phoneHash) return { OR: [] };
  return {
    grievance: { phoneHash, protectedFiling: false, sensitive: false, identityHiding: false },
    OR: [{ recipientId: null }, { recipientId: '@citizen' }],
    action: { notIn: [
      'ROUTING_LOOP', 'ASSIGN_PARALLEL', 'REOPEN_PARALLEL', 'COMPLETE_PARALLEL', 'REMOVE_PARALLEL',
      'CITIZEN_REPLY_INFO', 'PRIORITY_REVIEW', 'HUMAN_INTERVENTION', 'ESCALATION_ASSIGNED', 'SLA_BREACH',
      'CCID_REQUESTED', 'CCID_REJECTED', 'CCID_MISUSE_REPORT',
    ] },
  };
}
