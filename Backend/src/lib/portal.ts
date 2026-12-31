import type { Grievance, Prisma } from '@prisma/client';
import { NextRequest, NextResponse } from 'next/server';
import { AUTH_COOKIE_NAME, verifyAuthToken } from './authJwt';
import { readDataset } from './datasets';
import { readLandmark } from './dataProtection';
import { decryptWorkflow } from './protectedWorkflow';
import { originalPolicy } from './livePolicy';
import { isProtectedCategoryRow } from './policyAgent';
import { requiresRoadVerification } from './roadPolicy';
export { recordEvent } from './audit';

export function failure(message: string, status = 503) {
  return NextResponse.json({ error: { message } }, { status });
}

export async function session(request: NextRequest) {
  const token = request.cookies.get(AUTH_COOKIE_NAME)?.value;
  return token ? verifyAuthToken(token).catch(() => null) : null;
}

export async function categoryFor(id: string) {
  return (await readDataset('categories')).find(c => c.category_id === id);
}

export function workflowOf(row: Pick<Grievance, 'id' | 'workflow'>) {
  return decryptWorkflow((row.workflow ?? {}) as Prisma.JsonObject, row.id);
}

export function protectedWorkflowOf(row: Pick<Grievance, 'id' | 'workflow'>) {
  return workflowOf(row);
}

const statuses = {
  RECEIVED: 'Received', PENDING_REVIEW: 'Received', ASSIGNED: 'Assigned',
  IN_PROGRESS: 'In Progress', RESOLVED: 'Resolved', CLOSED: 'Closed', REOPENED: 'Reopened',
};

export async function caseView(row: Grievance, full = true, staff = false, parallelOnly = false) {
  const legacy = (row.workflow as Prisma.JsonObject)?.policy_version;
  const category = /^C03[123]$/.test(row.categoryId) && (!legacy || legacy === 'phase2-v1' || legacy === 'V1')
    ? (await originalPolicy()).categories.find(c => c.category_id === row.categoryId)
    : await categoryFor(row.categoryId);
  const publicAnonymous = !full && row.protectedFiling;
  const hideLocation = !full && (row.identityHiding || row.sensitive || row.protectedFiling);
  // Anonymous routing sets row.sensitive even for ordinary civic categories.
  const hideCategory = publicAnonymous && (!category || isProtectedCategoryRow(category));
  const workflow = full ? protectedWorkflowOf(row) : {};
  const roadVerification = !parallelOnly && requiresRoadVerification(row, workflow);
  delete workflow.department_transferred;
  if (!staff || !roadVerification) delete workflow.road_check;
  if (staff && row.categoryId === 'C001' && !roadVerification) workflow.evidence_mode = 'officer_note';
  if (row.sensitive || row.identityHiding || row.protectedFiling) {
    if (Array.isArray(workflow.priority_audit)) workflow.priority_audit = workflow.priority_audit.map(entry =>
      entry && typeof entry === 'object' && !Array.isArray(entry) ? { ...entry, actor: 'Restricted' } : entry);
  }
  if (!staff) {
    delete workflow.policy_history;
    delete workflow.mock_webhook;
    delete workflow.policy_answers;
  }
  const reasonCodes = Array.isArray(workflow.reasonCodes)
    ? workflow.reasonCodes.filter((code): code is string => typeof code === 'string')
    : [];
  const isRoutine = !row.sensitive && !row.identityHiding && !row.protectedFiling;
  const rawWorkflow = (row.workflow ?? {}) as Prisma.JsonObject;
  const publicTimelineEvents = !full && (isRoutine || publicAnonymous) && Array.isArray(rawWorkflow.timeline_events)
    ? rawWorkflow.timeline_events.map((event, idx) => {
        if (!event || typeof event !== 'object' || Array.isArray(event)) return null;
        const ev = event as Prisma.JsonObject;
        if (publicAnonymous) {
          // Publish milestones, never staff notes, names, or arbitrary event text.
          const title = String(ev.title);
          if (!['ASSIGN CASE', 'START WORK', 'RESOLVE CASE', 'CITIZEN REOPEN CASE',
            'CITIZEN CONFIRM CLOSURE', 'REQUEST INFO', 'CITIZEN REPLY INFO', 'TRANSFER CASE'].includes(title)) return null;
          return { id: 'milestone-' + idx, timestamp: typeof ev.timestamp === 'string' ? ev.timestamp : '',
            actor: 'Portal', title, detail: '', status: 'completed' };
        }
        return {
          id: typeof ev.id === 'string' ? ev.id : `evt-${idx + 1}`,
          timestamp: typeof ev.timestamp === 'string' ? ev.timestamp : '',
          actor: typeof ev.actor === 'string' ? ev.actor : 'Portal',
          title: typeof ev.title === 'string' ? ev.title : 'Status update',
          detail: '',
          status: ev.status === 'active' || ev.status === 'pending' ? ev.status : 'completed',
        };
      }).filter((item): item is NonNullable<typeof item> => item !== null)
    : undefined;
  const publicParallelBranches = !full && isRoutine && Array.isArray(rawWorkflow.parallel_branches)
    ? rawWorkflow.parallel_branches.map((branch, idx) => {
        if (!branch || typeof branch !== 'object' || Array.isArray(branch)) return null;
        const br = branch as Prisma.JsonObject;
        return {
          id: typeof br.id === 'string' ? br.id : `branch-${idx + 1}`,
          grievanceId: row.id,
          departmentId: typeof br.departmentId === 'string' ? br.departmentId : '',
          departmentName: typeof br.departmentName === 'string' ? br.departmentName : 'Partner Department',
          assignedAt: typeof br.assignedAt === 'string' ? br.assignedAt : '',
          completedAt: typeof br.completedAt === 'string' ? br.completedAt : undefined,
          status: br.status === 'merged' ? 'merged' : 'active',
        };
      }).filter((item): item is NonNullable<typeof item> => item !== null)
    : undefined;
  return {
    ...workflow,
    road_verification_required: staff ? roadVerification : undefined,
    timeline_events: full
      ? (!staff && Array.isArray(workflow.timeline_events)
          ? workflow.timeline_events.map(event => {
              if (!event || typeof event !== 'object' || Array.isArray(event)) return event;
              const { previous_owner, next_owner, ...visible } = event;
              return visible;
            })
          : workflow.timeline_events)
      : publicTimelineEvents,
    parallel_branches: full && Array.isArray(workflow.parallel_branches)
      ? workflow.parallel_branches.map(branch => {
          if (staff || !branch || typeof branch !== 'object' || Array.isArray(branch)) return branch;
          const { assignedBy, completedBy, ...visible } = branch;
          return visible;
        })
      : full ? (staff ? [] : undefined) : publicParallelBranches,
    escalation_level: full ? row.escalationLevel : undefined,
    escalation_hold: full ? row.escalationHold : undefined,
    sla_cycle: full ? row.slaCycle : undefined,
    sla_started_at: (row.slaStartedAt ?? row.submittedAt).toISOString(),
    due_at: row.dueAt.toISOString(),
    routing_locked: staff ? row.routingLocked : undefined,
    previous_department_id: staff ? row.previousDepartmentId : undefined,
    transfer_streak: staff ? row.transferStreak : undefined,
    partial_closure: full ? workflow.partial_closure : undefined,
    grievance_id: row.id, category_id: hideCategory ? '' : row.categoryId, department_id: hideCategory ? '' : row.departmentId,
    category: hideCategory ? 'Anonymous grievance' : category?.category ?? row.categoryId,
    subcategory: hideCategory ? 'Restricted review' : category?.subcategory ?? '',
    complaint_text: full ? row.descriptionMasked : '',
    broad_location_taluka: hideLocation ? '' : row.taluka,
    broad_location_locality: hideLocation ? '' : row.locality,
    landmark: full ? readLandmark(row) : undefined,
    submitted_at: row.submittedAt.toISOString(),
    submission_date: row.submittedAt.toISOString().slice(0, 10),
    status: statuses[row.status], priority: row.priority, language: row.language,
    sla_days: Math.round((+row.dueAt - +(row.slaStartedAt ?? row.submittedAt)) / 86400000),
    sensitive: row.sensitive, identity_hiding: row.identityHiding || row.protectedFiling,
    assigned_officer: publicAnonymous ? 'Restricted review' : full && row.escalationHold ? (row.protectedFiling ? "Restricted review" : "Admin review") : row.assignee ?? (category?.responsible_department_id === row.departmentId
      ? category.default_assignee.replace(/\s*\(Demo\)/gi, '') : 'Department duty desk'),
    assigned_officer_portal_id: full && !row.escalationHold ? row.assignee : undefined,
    incident_id: full ? row.incidentId : undefined,
    ai_confidence: !publicAnonymous && typeof row.confidence === 'number' ? row.confidence : null,
    ai_rationale: publicAnonymous ? '' : row.gateReason,
    gate_outcome: full ? (row.gateOutcome ?? 'HUMAN_REVIEW') : undefined,
    requires_human_review: full
      ? (typeof workflow.requiresHumanReview === 'boolean' ? workflow.requiresHumanReview : row.gateOutcome !== 'AUTO_ROUTED')
      : undefined,
    policy_version: full ? (typeof workflow.policy_version === 'string' ? workflow.policy_version : 'V1') : undefined,
    reason_codes: full ? reasonCodes : undefined,
    review_reason: full ? (typeof workflow.review_reason === 'string' ? workflow.review_reason : row.gateReason ?? '') : undefined,
    agreement_label: full && typeof workflow.agreement_label === 'string' ? workflow.agreement_label : undefined,
    data_origin: 'PORTAL', ai_auto_closed: false,
    resolution_text: full ? workflow.resolution_text ?? '' : '',
    resolution_date: full ? workflow.resolution_date ?? null : null,
    resolution_actor: full ? workflow.resolution_actor ?? 'NOT_RESOLVED' : '',
    citizen_feedback: full ? workflow.citizen_feedback ?? '' : '',
  };
}
