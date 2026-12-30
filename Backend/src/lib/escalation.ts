import type { Grievance, Prisma } from '@prisma/client';
import { restricted, reviewerIds } from './caseAccess';
import { recordEvent } from './portal';

import { initialDelivery } from './webhooks';

type Trigger = 'dispute' | 'deadline' | 'approval';
const titles = ['Duty officer', 'Supervisor', 'Senior officer'];

// Called with the grievance locked. Approval must not reset a running service window.
export async function escalate(tx: Prisma.TransactionClient, row: Grievance,
  workflow: Prisma.JsonObject, trigger: Trigger, now: Date, forceAdminReview = false) {
  const privateCase = restricted(row);
  const current = row.assignee ? await tx.user.findUnique({
    where: { id: row.assignee }, select: { staffLevel: true },
  }) : null;
  const from = Math.max(row.escalationLevel, current?.staffLevel ?? 0);
  const approval = trigger === 'approval';
  const level = approval ? row.escalationLevel : Math.min(2, from + 1);
  const reviewers = reviewerIds();
  const adminReview = trigger === 'dispute' && !privateCase && (forceAdminReview || ['HIGH', 'CRITICAL'].includes(row.priority));
  const owner = await tx.user.findFirst({
    where: privateCase ? { id: { in: reviewers }, role: 'OFFICER' } : {
      departmentId: row.departmentId, role: 'OFFICER', staffLevel: level, id: { notIn: reviewers },
    },
    orderBy: { id: 'asc' }, select: { id: true },
  });
  const hold = !approval && from === 2 ? 'SENIOR_REVIEW'
    : forceAdminReview && !privateCase ? 'ADMIN_REPORT_REVIEW'
    : adminReview ? 'PRIORITY_REVIEW' : !owner ? 'NO_OWNER' : null;
  const hours = Array.isArray(workflow.escalation_hours) ? workflow.escalation_hours : [24, 12];
  const dueAt = hold === 'SENIOR_REVIEW' ? row.dueAt
    : approval && row.slaStartedAt ? row.dueAt : new Date(+now + Number(hours[level - 1]) * 3600000);
  const cycle = row.slaCycle + 1;
  const reason = approval ? 'Review approved'
    : trigger === 'deadline' ? 'Service deadline missed'
    : forceAdminReview ? 'Citizen reported unresolved grievance to Admin'
    : 'Citizen disputed resolution';
  const target = privateCase ? 'Restricted reviewer' : titles[level];
  const review = privateCase ? 'Restricted reviewer' : 'Admin';
  const displayDate = (date: Date) => date.toLocaleString('en-IN', {
    dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata',
  }) + ' IST';
  const result = hold === 'SENIOR_REVIEW' ? review + ' intervention required at the senior level'
    : hold === 'ADMIN_REPORT_REVIEW' ? 'Reported by citizen after reopen: admin review required before assignment to ' + target
    : hold === 'PRIORITY_REVIEW' ? row.priority + ' priority: admin approval required before assignment to ' + target
    : hold ? review + ' intervention required: no eligible ' + target
    : target + ' assigned. Next deadline: ' + displayDate(dueAt);
  const detail = reason + '. Previous deadline: ' + displayDate(row.dueAt) + '. ' + result + '.';
  const action = hold === 'ADMIN_REPORT_REVIEW' ? 'ADMIN_REPORT_REVIEW'
    : hold === 'PRIORITY_REVIEW' ? 'PRIORITY_REVIEW'
    : hold ? 'HUMAN_INTERVENTION' : trigger === 'deadline' ? 'SLA_BREACH' : 'ESCALATION_ASSIGNED';
  const assignee = hold ? null : owner!.id;
  const event = await recordEvent(tx, 'SYSTEM', 'system', action, row.id,
    detail + ' From: ' + (row.assignee ?? titles[from]) + ' To: ' + (assignee ?? review));
  workflow.timeline_events = [...(Array.isArray(workflow.timeline_events) ? workflow.timeline_events : []), {
    id: event.id, timestamp: now.toISOString(), actor: 'system', status: 'completed',
    title: hold ? 'Escalation awaiting review' : 'Escalated to ' + target,
    detail, previous_deadline: row.dueAt.toISOString(), next_deadline: hold === 'SENIOR_REVIEW' ? null : dueAt.toISOString(),
    previous_level: from, level, trigger, previous_owner: row.assignee, next_owner: assignee,
  }];
  await tx.notification.create({ data: {
    grievanceId: row.id, departmentId: row.departmentId, action, delivery: initialDelivery(),
    recipientId: privateCase ? null : assignee ?? '@admin',
    dedupeKey: row.id + ':escalation:' + cycle, createdAt: now,
  } });
  // Give the citizen a separate public update, never the private staff escalation.
  if (!privateCase && row.phoneHash) {
    await tx.notification.create({ data: {
      grievanceId: row.id, departmentId: row.departmentId, recipientId: '@citizen',
      action: trigger === 'deadline' ? 'CASE_OVERDUE' : approval ? 'ESCALATION_APPROVED' : 'CASE_REOPENED',
      dedupeKey: row.id + ':citizen-escalation:' + cycle, createdAt: now, delivery: initialDelivery(),
    } });
  }
  return { escalationLevel: level, escalationHold: hold, assignee, slaCycle: cycle,
    slaStartedAt: approval || hold === 'SENIOR_REVIEW' ? row.slaStartedAt : now, dueAt };
}
