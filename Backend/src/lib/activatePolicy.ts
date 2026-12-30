import type { Prisma } from '@prisma/client';
import { prisma } from './db';
import { categoryRows, evaluatePolicy, InvalidPolicy, loadSnapshot, policyDetails, type Answers, type Snapshot } from './livePolicy';
import { designatedOfficer } from './assignment';
import { recordEvent, workflowOf } from './portal';
import { readLandmark } from './dataProtection';
import { encryptWorkflow } from './protectedWorkflow';
import { isAutoRoutingEnabled, isManualApprovalEnabled, priorityRank, type Priority } from './policyAgent';
import { computeContentRevision, enqueueIndexJob, grievanceContentRevision, removeSourceVectors } from './vectorStore';

export async function applySnapshot(tx: Prisma.TransactionClient, snapshot: Snapshot) {
  // Same lock as intake and case actions. The log and all case changes commit together.
  await tx.$executeRaw`LOCK TABLE "grievances" IN SHARE ROW EXCLUSIVE MODE`;
  const last = await tx.policyLog.findFirst({ orderBy: { id: 'desc' }, select: { version: true, snapshot: true } });
  const previous = last?.version ?? 'V1';
  const { version } = snapshot;
  if (previous === version) return { version, affected: 0, repeated: true };
  if (version === 'V1') throw new InvalidPolicy('V1 is the starting policy, not a replacement snapshot');
  const rows = await categoryRows(snapshot);
  const byId = new Map(rows.map(row => [row.category_id, row]));
  if (last) {
    for (const c of (last.snapshot as unknown as Snapshot).categories) {
      if (!byId.has(c.category_id)) await removeSourceVectors('category', c.category_id, tx);
    }
  }
  for (const c of snapshot.categories) {
    if (c.sensitive === 'True' || c.identity_hiding === 'True') {
      await removeSourceVectors('category', c.category_id, tx);
    } else {
      await enqueueIndexJob(tx, 'category', c.category_id,
        computeContentRevision([c.category_id, c.category, c.subcategory]));
    }
  }
  const open = await tx.grievance.findMany({ where: { status: { notIn: ['CLOSED', 'RESOLVED'] } } });
  for (const row of open) {
    const id = previous === 'V1' && /^C03[123]$/.test(row.categoryId) ? 'P' + row.categoryId.slice(1) : row.categoryId;
    const category = byId.get(id);
    const wf = workflowOf(row);
    const answers = { ...(wf.policy_answers as Answers) };
    const landmark = readLandmark(row);
    if (landmark) answers.landmark = landmark;
    const p = category && evaluatePolicy(snapshot, category, row.taluka, row.submittedAt, answers);
    // The active policy may recommend a different route, but it cannot release an admin routing hold.
    const departmentId = row.routingLocked ? row.departmentId : p?.departmentId ?? row.departmentId;
    const deadline = p?.dueAt ?? row.dueAt;
    const hidden = !!p?.protect || row.protectedFiling || row.identityHiding || row.sensitive;
    const owner = !p || hidden || row.escalationHold || row.routingLocked ? null :
      await designatedOfficer(tx, p.departmentId, row.escalationLevel);
    const review = !p || p.review || hidden || !owner || !!wf.manualOnly || !!wf.safetyFlagged ||
      isManualApprovalEnabled() || !isAutoRoutingEnabled();
    const reason = !p ? 'Category not in active policy; classification review required' :
      hidden ? 'Protected review' : row.routingLocked ? 'Administrative routing review required' :
      p.review ? 'Policy review' : review ? 'Manual routing review' : 'Policy routing';
    const detach = row.incidentId && (!p || hidden || row.departmentId !== departmentId);
    if (detach) await tx.incident.updateMany({ where: { id: row.incidentId! }, data: {
      membershipRevision: { increment: 1 }, confirmedRevision: null, confirmedAt: null, confirmedBy: null, status: 'UNCONFIRMED',
    } });
    wf.policy_history = [...(Array.isArray(wf.policy_history) ? wf.policy_history : []), {
      version: previous, category: row.categoryId, department: row.departmentId, owner: row.assignee,
      deadline: row.dueAt.toISOString(), original_deadline: wf.policy_deadline ?? row.dueAt.toISOString(),
      review: row.gateOutcome, reasons: wf.reasonCodes ?? [], priority: row.priority,
      evidence: wf.evidence_mode ?? 'original', hours: wf.escalation_hours ?? [24, 12],
      missing: wf.missing_fields ?? [], invalid: wf.invalid_fields ?? [],
    }];
    // Keep the case and its last deadline, but don't ask questions from an inactive snapshot.
    const currentDetails = p ? policyDetails(p) : {
      policy_version: version, policy_review: true, policy_owner: 'Classification review',
      policy_deadline: wf.policy_deadline ?? row.dueAt.toISOString(),
      follow_up: [], missing_fields: [], invalid_fields: [],
    };
    Object.assign(wf, currentDetails, { requiresHumanReview: review, review_reason: reason,
      policy_category_unavailable: !p,
      reasonCodes: [review ? 'POLICY_REVIEW' : 'POLICY_ROUTING'] });
    if (hidden) wf.retrievalEligible = false;
    const event = await recordEvent(tx, 'SYSTEM', 'system', 'POLICY_UPDATE', row.id,
      previous + ' → ' + version + ' · ' + reason + ' · ' + departmentId + ' · ' + deadline.toISOString());
    wf.timeline_events = [...(Array.isArray(wf.timeline_events) ? wf.timeline_events : []), {
      id: event.id, timestamp: event.timestamp.toISOString(), actor: 'system', status: 'completed',
      title: 'Policy updated: ' + version, detail: reason + ' · ' + departmentId,
      previous_deadline: row.dueAt.toISOString(),
    }];
    // Escalation service timers already running are distinct from the original SLA.
    const saved = await tx.grievance.update({ where: { id: row.id }, data: {
      categoryId: id, departmentId, dueAt: row.escalationLevel ? row.dueAt : deadline,
      assignee: owner?.id ?? null, ...(detach && { incidentId: null }),
      priority: category && priorityRank[category.default_priority as Priority] > priorityRank[row.priority as Priority] ? category.default_priority : row.priority,
      status: review && !row.escalationLevel ? 'PENDING_REVIEW' : ['RECEIVED','PENDING_REVIEW'].includes(row.status) && owner ? 'ASSIGNED' : row.status,
      gateOutcome: review ? 'HUMAN_REVIEW' : 'AUTO_ROUTED', gateReason: reason,
      sensitive: row.sensitive || category?.sensitive === 'True', identityHiding: hidden,
      ...(hidden && { parallelDepartmentIds: [], aiSummary: null }),
      workflow: encryptWorkflow(wf, row.id),
    } });
    if (!p || hidden || saved.routingLocked || saved.escalationHold) await removeSourceVectors('grievance', row.id, tx);
    else if (wf.retrievalEligible !== false) await enqueueIndexJob(tx, 'grievance', row.id, grievanceContentRevision(saved));
  }
  await tx.policyLog.create({ data: { version, snapshot, affected: open.length } });
  return { version, affected: open.length, repeated: false };
}

export async function activatePolicy(version: string, bad?: string) {
  const snapshot = await loadSnapshot(version, bad);
  if (bad) throw new InvalidPolicy('Test masters cannot be activated');
  return prisma.$transaction(tx => applySnapshot(tx, snapshot), { timeout: 60000 });
}
