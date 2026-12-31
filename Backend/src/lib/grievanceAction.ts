import { activePolicy, evaluatePolicy, policyDetails, type Answers } from './livePolicy';
import { readLandmark, encryptField } from './dataProtection';
import { resolutionProblem } from './policyEvidence';
import { escalate } from '@/lib/escalation';
import { invalidateGrantsForGrievance } from '@/lib/disclosureAuthorization';
import { randomUUID } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import type { Prisma } from '@prisma/client';
import { prisma } from '@/lib/db';
import { hiddenIncidentIds, restricted, reviewerIds, staffCaseScope } from '@/lib/caseAccess';
import { receiptCookie, receiptOwns } from '@/lib/privateReceipt';
import { maskFields } from '@/lib/intakeSafety';
import { initialDelivery, webhookConfig } from '@/lib/webhooks';
import { parseCsvBoolean, readDataset } from '@/lib/datasets';
import { caseView, categoryFor, failure, recordEvent, session, workflowOf } from '@/lib/portal';
import { encryptWorkflow } from '@/lib/protectedWorkflow';
import { enqueueIndexJob, grievanceContentRevision, removeSourceVectors } from '@/lib/vectorStore';
import {
  calculateDueDate,
  evaluatePriorityDecision,
  evaluateRoutingDecision,
  isProtectedCategoryRow,
} from '@/lib/policyAgent';

const note = z.string().trim().min(1).max(5000);
const policyAnswers = z.record(z.string(), z.union([z.boolean(), z.number(), z.string().max(80)]));
const policyLandmark = z.string().trim().max(300).optional();
const schema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('CITIZEN_POLICY_REPLY'), landmark: policyLandmark, answers: policyAnswers }),
  z.object({ action: z.literal('TRIGGER_WEBHOOK') }),
  z.object({ action: z.literal('STATUS_UPDATE') }),
  z.object({ action: z.literal('ASSIGN_PARALLEL'), department_id: note, note: z.string().trim().max(2000).default('') }),
  z.object({ action: z.literal('COMPLETE_PARALLEL'), branchId: z.string().uuid(), note: note.optional() }),
  z.object({ action: z.literal('REOPEN_PARALLEL'), branchId: z.string().uuid() }),
  z.object({ action: z.literal('REMOVE_PARALLEL'), branchId: z.string().uuid() }),
  z.object({ action: z.literal('REQUEST_INFO'), note }),
  z.object({ action: z.literal('CITIZEN_REPLY_INFO'), requestId: z.string().uuid(), comment: note }),
  z.object({ action: z.literal('APPROVE_ROUTING'), note }),
  z.object({ action: z.literal('PARTIAL_CLOSURE'), note }),
  // An incident ID is a stale-view check, never permission to resolve a group.
  z.object({ action: z.literal('RESOLVE_CASE'), resolutionText: note,
    answers: policyAnswers.optional(), landmark: policyLandmark,
    id: z.string().min(1), incidentId: z.string().nullable().optional() }).strict(),
  z.object({ action: z.literal('REASSIGN_DEPT'), department_id: note, assignee: note.optional() }),
  z.object({ action: z.literal('OVERRIDE_CLASSIFICATION'), reason: note, category_id: note.optional(),
    department_id: note.optional(), priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']).optional() }),
  z.object({ action: z.literal('CITIZEN_CONFIRM_CLOSURE') }),
  z.object({ action: z.literal('CITIZEN_REOPEN_CASE'), comment: note, cycle: z.number().int().nonnegative().optional(), reportToAdmin: z.boolean().optional() }),
  z.object({ action: z.literal('APPROVE_ESCALATION'), note, cycle: z.number().int().nonnegative() }),
  z.object({ action: z.literal('CITIZEN_FEEDBACK'), score: z.number().int().min(1).max(10),
    comment: z.string().trim().max(2000).optional() }),
]);

type AgentContext = {
  requestId: string;
  expected: { status: string; departmentId: string; assignee: string | null; categoryId: string; slaCycle: number };
};

export async function executeGrievanceAction(request: NextRequest, body: Record<string, unknown> | null, agent?: AgentContext) {
  const user = await session(request);
  if (!user && !request.cookies.has(receiptCookie)) return failure('Please sign in again', 401);
  const result = schema.safeParse(body);
  if (!result.success || !body || typeof body.id !== 'string') return failure('Invalid action details', 400);
  const ticketId = body.id;
  const input = result.data;
  const dispatchOnly = input.action === 'TRIGGER_WEBHOOK' || input.action === 'STATUS_UPDATE';
  if ((agent || dispatchOnly) && (!agent || user?.role !== 'admin')) return failure('Admin agent required', 403);
  const citizen = input.action.startsWith('CITIZEN_');
  if (citizen ? user && user.role !== 'citizen' : !user || user.role === 'citizen') return failure('Access denied', 403);
  try {
    const fields = ['note', 'comment', 'reason', 'resolutionText', 'landmark'].filter(key => key in input);
    if (fields.length) {
      const values = input as Record<string, string>;
      const safe = await maskFields(fields.map(key => values[key] ?? ''));
      if (safe.unavailable) {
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
      fields.forEach((key, i) => { values[key] = safe.fields[i]; });
    }
    return await prisma.$transaction(async tx => {
      // Check ticket status and incident membership under the same lock as filings and splits.
      await tx.$executeRaw`LOCK TABLE "grievances" IN SHARE ROW EXCLUSIVE MODE`;
      const scope = citizen || !user ? null : await staffCaseScope(tx, user);
      if (!citizen && !scope) return failure('Staff session required', 403);
      const access = (input.action === 'COMPLETE_PARALLEL' ? scope?.readWhere : scope?.where) ?? { OR: [
        ...(user?.phone_hash ? [{ phoneHash: user.phone_hash, protectedFiling: false }] : []),
        ...(request.cookies.has(receiptCookie) ? [{ protectedFiling: true }] : []),
      ] };
      const row = await tx.grievance.findFirst({ where: { id: ticketId, ...access } });
      if (!row) return failure('Ticket not found', 404);
      if (agent) {
        const expected = agent.expected;
        if (restricted(row) || scope?.reviewer) return failure('Ticket not found', 404);
        if (row.status !== expected.status || row.departmentId !== expected.departmentId ||
            row.assignee !== expected.assignee || row.categoryId !== expected.categoryId || row.slaCycle !== expected.slaCycle) {
          return failure('Case changed. Check its current status before retrying.', 409);
        }
        if (await tx.notification.findUnique({ where: { id: agent.requestId } })) return failure('Command already processed.', 409);
        if (dispatchOnly) {
          const webhookOnly = input.action === 'TRIGGER_WEBHOOK';
          if (webhookOnly && !webhookConfig().url) return failure('Configure a webhook first.', 409);
          if (!webhookOnly && !row.phoneHash) return failure('No citizen account for this case.', 409);
          await recordEvent(tx, user!.id, 'admin', input.action, row.id, 'Admin agent · ' + row.status);
          await tx.notification.create({ data: {
            id: agent.requestId, grievanceId: row.id, departmentId: row.departmentId,
            action: input.action, delivery: initialDelivery(), recipientId: webhookOnly ? '@admin' : '@citizen',
          } });
          return NextResponse.json({ data: { saved: true } });
        }
        if (row.routingLocked) return failure('Use the routing review desk to release this hold.', 409);
      }
      if (input.action === 'APPROVE_ESCALATION') {
        if (user?.role !== 'admin' && !scope?.reviewer) return failure('Administrator review required', 403);
        if (!row.escalationHold || input.cycle !== row.slaCycle) return failure('Review already processed or changed', 409);
      } else if (row.escalationHold && !citizen) {
        return failure('Review the escalation before continuing.', 409);
      }
      if (input.action === 'CITIZEN_REOPEN_CASE' && input.cycle !== undefined && input.cycle !== row.slaCycle) {
        return failure('This resolution has already been disputed. Refresh the case.', 409);
      }
      if (row.routingLocked && !citizen && (user?.role !== 'admin' || input.action !== 'REASSIGN_DEPT')) {
        return failure('A routing loop requires administrative reassignment.', 409);
      }
      if (citizen && row.protectedFiling && !await receiptOwns(request, row)) return failure('Ticket not found', 404);
      const actor = citizen && restricted(row) ? 'PROTECTED_CITIZEN' : user!.id;
      const role = citizen ? 'citizen' : user!.role;
      const currentWorkflow = workflowOf(row);
      const reportToAdmin = input.action === 'CITIZEN_REOPEN_CASE' && Boolean(input.reportToAdmin);
      const timelineEvents = Array.isArray(currentWorkflow.timeline_events) ? currentWorkflow.timeline_events : [];
      const lastCitizenClosureActionTitle = [...timelineEvents].reverse().map(event => {
        if (!event || typeof event !== 'object' || Array.isArray(event) || typeof event.title !== 'string') return undefined;
        return /^(CITIZEN REOPEN CASE|CITIZEN REPORTED TO ADMIN|CITIZEN CONFIRM CLOSURE)$/i.test(event.title.trim())
          ? event.title : undefined;
      }).find(Boolean);
      const canReportAfterReopen = reportToAdmin && (row.status === 'RESOLVED' || row.status === 'CLOSED') &&
        row.escalationHold !== 'ADMIN_REPORT_REVIEW' &&
        lastCitizenClosureActionTitle === 'CITIZEN REOPEN CASE';
      if (reportToAdmin && !canReportAfterReopen) {
        return failure('Report to Admin is available after the reopened case has been reviewed.', 409);
      }
      const resolved = row.status === 'RESOLVED';
      const closed = row.status === 'CLOSED';
      const requiresOpenCase = !citizen || input.action === 'CITIZEN_REPLY_INFO' || input.action === 'CITIZEN_POLICY_REPLY';
      if (requiresOpenCase ? resolved || closed : !(resolved ||
          (closed && (input.action === 'CITIZEN_FEEDBACK' || input.action === 'CITIZEN_REOPEN_CASE')) ||
          canReportAfterReopen)) {
        return failure('Action not available for this ticket status', 409);
      }
      const now = new Date().toISOString();
      const destination = 'department_id' in input && input.department_id
        ? (await readDataset('departments')).find(d => d.department_id === input.department_id) : undefined;
      if ('department_id' in input && input.department_id && !destination) {
        return failure('Unknown department', 400);
      }
      if (restricted(row) && (input.action === 'REASSIGN_DEPT' || input.action.endsWith('_PARALLEL'))) {
        return failure('Protected cases stay with the restricted reviewer desk.', 409);
      }
      let assignedLevel = 0;
      if (input.action === 'REASSIGN_DEPT' && input.assignee) {
        const assigned = await tx.user.findFirst({ where: {
          id: input.assignee, departmentId: input.department_id, role: 'OFFICER',
        }, select: { id: true, staffLevel: true } });
        assignedLevel = assigned?.staffLevel ?? 0;
        if (!assigned || reviewerIds().includes(assigned.id)) return failure('Select an officer in the target department.', 400);
      }
      const category = input.action === 'OVERRIDE_CLASSIFICATION' || input.action === 'REASSIGN_DEPT'
        ? await categoryFor(input.action === 'OVERRIDE_CLASSIFICATION' ? (input.category_id ?? row.categoryId) : row.categoryId)
        : undefined;
      if (input.action === 'OVERRIDE_CLASSIFICATION' && !category) return failure('Unknown category', 400);
      const hiddenGroup = scope && row.incidentId &&
        (await hiddenIncidentIds(tx, scope.where, [row.incidentId])).has(row.incidentId);
      if (!citizen && 'incidentId' in body && body.incidentId !== (hiddenGroup ? null : row.incidentId)) {
        return failure('Incident membership changed. Refresh before applying this update.', 409);
      }
      if (row.incidentId && !hiddenGroup && category && input.action === 'OVERRIDE_CLASSIFICATION' &&
          isProtectedCategoryRow(category)) {
        return failure('Split this ticket before assigning a protected category.', 409);
      }
      const workflow = { ...currentWorkflow };
      const patch: Prisma.GrievanceUpdateInput = {};
      let detail: string;
      let eventDetail: string = input.action.replaceAll('_', ' ');
      let leftIncidentId: string | null = null;
      let becameProtected = false;
      const existingPriorityAudit = Array.isArray(workflow.priority_audit) ? workflow.priority_audit : [];
      // Each notification links to its exact question or reply, even after later exchanges.
      const notificationId = agent?.requestId ?? randomUUID();
      const requests = Array.isArray(workflow.info_requests) ? workflow.info_requests : [];
      const branches = Array.isArray(workflow.parallel_branches)
        ? workflow.parallel_branches.filter((b): b is Prisma.JsonObject => !!b && typeof b === 'object' && !Array.isArray(b))
        : [];
      let notifyDepartment: string | undefined;
      // Apply verified follow-ups and resolution under the same ticket lock. Never
      // replace answers that the citizen supplied while the officer was editing.
      if (input.action === 'CITIZEN_POLICY_REPLY' ||
          (input.action === 'RESOLVE_CASE' && (input.answers || input.landmark !== undefined))) {
        if (agent) return failure('Follow-up answers require human review.', 403);
        const category = await categoryFor(row.categoryId);
        if (!category || !Array.isArray(workflow.follow_up) || !workflow.follow_up.length)
          return failure('The outstanding questions changed. Refresh the ticket.', 409);
        const pending = (workflow.follow_up as Prisma.JsonObject[]).map(q => String(q.field_id));
        const supplied = input.answers ?? {};
        if (input.action === 'RESOLVE_CASE' && (
          Object.keys(supplied).some(id => id === 'landmark' || !pending.includes(id)) ||
          (input.landmark !== undefined && !pending.includes('landmark'))
        )) return failure('The outstanding questions changed. Refresh the ticket.', 409);
        const answers = { ...(workflow.policy_answers as Answers) };
        for (const id of pending) {
          if (id !== 'landmark' && Object.hasOwn(supplied, id)) answers[id] = supplied[id];
        }
        const landmark = input.landmark || readLandmark(row);
        const p = evaluatePolicy(await activePolicy(), category, row.taluka, row.submittedAt,
          landmark ? { ...answers, landmark } : answers);
        if (p.missing.length || p.invalid.length) return failure('Complete all required fields using the listed options and ranges.', 400);
        if (input.landmark) patch.landmarkEnc = encryptField(input.landmark, row.id + ':landmark');
        Object.assign(workflow, policyDetails(p), { policy_answers: answers });
        if (!citizen) eventDetail += ' - Officer recorded verified intake answers';
      }
      switch (input.action) {
        case 'STATUS_UPDATE':
        case 'TRIGGER_WEBHOOK':
          return failure('Admin agent required', 403);
        case 'ASSIGN_PARALLEL': {
          if (input.department_id === row.departmentId || row.parallelDepartmentIds.includes(input.department_id)) {
            return failure('This department is already working on the case.', 409);
          }
          notifyDepartment = input.department_id;
          branches.push({ id: randomUUID(), grievanceId: row.id, departmentId: input.department_id,
            departmentName: destination!.department_name, note: input.note, assignedBy: actor, assignedAt: now, status: 'active' });
          detail = 'Parallel task assigned to ' + destination!.department_name;
          eventDetail = detail;
          break;
        }
        case 'COMPLETE_PARALLEL':
        case 'REMOVE_PARALLEL':
        case 'REOPEN_PARALLEL': {
          const branch = branches.find(b => b.id === input.branchId);
          if (!branch || typeof branch.departmentId !== 'string') return failure('Task not found', 404);
          if (user?.role !== 'admin' && user?.department_id !== row.departmentId && user?.department_id !== branch.departmentId) {
            return failure('Only the assigned department can complete this task.', 403);
          }
          if (input.action === 'REOPEN_PARALLEL') {
            if (branch.status !== 'merged' || branch.departmentId === row.departmentId ||
                row.parallelDepartmentIds.includes(branch.departmentId)) return failure('Task cannot be reopened.', 409);
            notifyDepartment = branch.departmentId;
            branch.status = 'active';
            delete branch.completedAt;
            delete branch.completedBy;
            delete branch.completionNote;
            detail = 'Parallel task reopened for ' + branch.departmentName;
          } else if (input.action === 'COMPLETE_PARALLEL') {
            if (branch.status !== 'active') return failure('Task already completed.', 409);
            branch.status = 'merged';
            branch.completedAt = now;
            branch.completedBy = actor;
            branch.completionNote = input.note ?? '';
            detail = 'Parallel task completed for ' + branch.departmentName;
          } else {
            branches.splice(branches.indexOf(branch), 1);
            detail = 'Parallel task removed for ' + branch.departmentName;
          }
          eventDetail = detail + ' · ' + input.branchId;
          break;
        }
        case 'REQUEST_INFO':
          workflow.info_requests = [{
            id: notificationId, message: input.note, requestedAt: now,
          }, ...requests];
          detail = 'The officer requested additional information.';
          break;
        case 'CITIZEN_POLICY_REPLY':
          detail = 'Required intake information provided.';
          break;
        case 'CITIZEN_REPLY_INFO': {
          const question = requests.find((item): item is Prisma.JsonObject =>
            !!item && typeof item === 'object' && !Array.isArray(item) && item.id === input.requestId);
          if (!question) return failure('Information request not found', 404);
          if (question.replyId) return failure('This request has already been answered.', 409);
          workflow.info_requests = requests.map(item => item === question
            ? { ...question, replyId: notificationId, reply: input.comment, repliedAt: now }
            : item);
          detail = 'The complainant provided the requested information.';
          break;
        }
        case 'PARTIAL_CLOSURE':
          patch.status = 'IN_PROGRESS';
          workflow.partial_closure = detail = input.note;
          workflow.partial_closure_at = now;
          break;
        case 'APPROVE_ESCALATION':
          detail = input.note;
          break;
        case 'APPROVE_ROUTING':
          patch.status = 'IN_PROGRESS';
          workflow.policy_version ??= (await activePolicy()).version;
          detail = input.note;
          break;
        case 'REASSIGN_DEPT': {
          if (row.slaCycle && assignedLevel < row.escalationLevel) {
            return failure('Select an officer at the current escalation level or higher.', 409);
          }
          patch.escalationLevel = assignedLevel;
          if (row.routingLocked) patch.routingLocked = false;
          patch.departmentId = input.department_id;
          patch.assignee = input.assignee ?? null;
          patch.status = 'ASSIGNED';
          detail = (row.routingLocked ? 'Admin released routing hold. ' : '') + 'Reassigned to ' + input.department_id;
          if (category) {
            const decision = evaluatePriorityDecision({
              categoryId: row.categoryId,
              masterMinimum: category.default_priority,
              previousPriority: row.priority,
              approvedEscalation: undefined,
              preserveExistingEscalation: true,
              rule: 'REASSIGN_DEPT_MINIMUM',
              actor,
              timestamp: now,
            });
            patch.priority = decision.priority;
            workflow.priority_audit = [...existingPriorityAudit, decision.audit];
            workflow.policy_version ??= (await activePolicy()).version;
            eventDetail = detail + (input.assignee ? ' · ' + input.assignee : '') + ' · ' + decision.detail;
          }
          break;
        }
        case 'OVERRIDE_CLASSIFICATION': {
          if (!category) throw new Error('Missing category');
          const policy = evaluatePolicy(await activePolicy(), category, row.taluka, row.submittedAt,
            { ...(workflow.policy_answers as Answers), landmark: readLandmark(row) ?? '' });
          const categoryProtected = isProtectedCategoryRow(category);
          const sensitive = row.sensitive || parseCsvBoolean(category.sensitive) || categoryProtected;
          const identityHiding = row.identityHiding || parseCsvBoolean(category.identity_hiding) || categoryProtected;
          const protectedFiling = row.protectedFiling || categoryProtected;
          becameProtected = protectedFiling && !(row.protectedFiling || row.sensitive || row.identityHiding);
          const decision = evaluateRoutingDecision({
            categoryId: category.category_id,
            departmentId: input.department_id ?? policy.departmentId,
            masterMinimum: category.default_priority,
            slaDays: policy.slaDays,
            sensitive,
            identityHiding,
            protectedFiling,
            previousPriority: row.priority,
            approvedEscalation: input.priority,
            preserveExistingEscalation: input.priority === undefined,
            priorityRule: input.priority ? 'OVERRIDE_CLASSIFICATION_APPROVED' : 'OVERRIDE_CLASSIFICATION_MINIMUM',
            actor,
            screeningReasonCodes: ['OFFICER_CLASSIFICATION_OVERRIDE'],
            categoryAutoResolutionAllowed: !policy.review,
            timestamp: now,
          });
          patch.categoryId = decision.categoryId;
          if (decision.categoryId !== row.categoryId) delete workflow.road_check;
          patch.departmentId = decision.departmentId;
          patch.priority = decision.priority;
          patch.sensitive = decision.sensitive;
          patch.identityHiding = decision.identityHiding;
          patch.protectedFiling = decision.protectedFiling;
          if (!row.slaCycle) patch.dueAt = calculateDueDate(row.submittedAt, decision.slaDays);
          patch.confidence = null;
          patch.gateOutcome = decision.gateOutcome;
          patch.gateReason = decision.reasonCodes.join(', ');
          Object.assign(workflow, policyDetails(policy));
          decision.policyVersion = policy.version;
          workflow.reasonCodes = decision.reasonCodes;
          workflow.review_reason = decision.reviewReason;
          workflow.requiresHumanReview = decision.requiresHumanReview;
          if (decision.protectedFiling) {
            workflow.retrievalEligible = false;
            workflow.requiresHumanReview = true;
          }
          workflow.priority_audit = [...existingPriorityAudit, decision.priorityAudit];
          eventDetail = `${decision.priorityDetail} policy=${decision.policyVersion}`;
          detail = input.reason;
          break;
        }
        case 'RESOLVE_CASE':
          if (row.parallelDepartmentIds.length) return failure('Complete all parallel tasks before resolution.', 409);
          const problem = await resolutionProblem(tx, row.id, workflow, input.resolutionText, row);
          if (problem) return failure(problem, 409);
          // Strictly single-ticket resolution.
          patch.status = 'RESOLVED';
          workflow.resolution_date = now.slice(0, 10);
          workflow.resolution_actor = 'HUMAN_OFFICER';
          workflow.resolution_text = detail = input.resolutionText;
          break;
        case 'CITIZEN_CONFIRM_CLOSURE':
        case 'CITIZEN_REOPEN_CASE': {
          const confirmed = input.action === 'CITIZEN_CONFIRM_CLOSURE';
          patch.status = confirmed ? 'CLOSED' : 'REOPENED';
          workflow.resolution_actor = confirmed ? 'CITIZEN_CONFIRMED' : 'NOT_RESOLVED';
          detail = confirmed ? 'Citizen confirmed resolution' : input.comment;
          workflow.closure_feedback = { resolved: confirmed, timestamp: now, comment: detail };
          workflow.citizen_feedback = confirmed ? 'Satisfied' : 'Not satisfied';
          if (!confirmed) {
            delete workflow.road_check;
            workflow.resolution_date = null;
          }
          break;
        }
        case 'CITIZEN_FEEDBACK':
          workflow.rating_feedback = { score: input.score, comment: input.comment ?? '', timestamp: now };
          workflow.citizen_feedback = detail = input.score + '/10';
          break;
      }
      if (input.action.endsWith('_PARALLEL')) {
        workflow.parallel_branches = branches;
        patch.parallelDepartmentIds = branches.flatMap(b =>
          b.status === 'active' && typeof b.departmentId === 'string' ? [b.departmentId] : []);
      }
      if (patch.protectedFiling || patch.sensitive || patch.identityHiding) {
        patch.parallelDepartmentIds = [];
        delete workflow.parallel_branches;
      }
      if (hiddenGroup && (patch.sensitive || patch.identityHiding || patch.protectedFiling)) {
        leftIncidentId = row.incidentId;
        patch.incidentId = null;
      }
      if (patch.departmentId && patch.departmentId !== row.departmentId) {
        if (typeof patch.departmentId === 'string' && row.parallelDepartmentIds.includes(patch.departmentId)) {
          return failure('Complete or remove the destination’s parallel task before transferring ownership.', 409);
        }
        // Routing history can reset after administrative release; retain the exemption.
        workflow.department_transferred = true;
        delete workflow.road_check;
        // A transfer must not leave the new department linked to the old department's incident.
        if (row.incidentId) leftIncidentId = row.incidentId;
        patch.incidentId = null;
        if (input.action === 'OVERRIDE_CLASSIFICATION') {
          if (row.slaCycle && !becameProtected) return failure('Use Department Reassign to select an escalated owner first.', 409);
          patch.assignee = null;
          if (!row.slaCycle) patch.escalationLevel = 0;
        }
      }
      const eventTitle = reportToAdmin ? 'CITIZEN REPORTED TO ADMIN' : input.action.replaceAll('_', ' ');
      const event = await recordEvent(tx, actor, role, reportToAdmin ? 'CITIZEN_REPORT_REOPEN' : input.action, row.id, agent ? 'Admin agent · ' + eventDetail : eventDetail);
      const previous = Array.isArray(workflow.timeline_events) ? workflow.timeline_events : [];
      workflow.timeline_events = [...previous, {
        id: event.id, timestamp: now, actor: role, title: eventTitle,
        detail, status: 'completed',
      }];
      const escalation = input.action === 'CITIZEN_REOPEN_CASE' || input.action === 'APPROVE_ESCALATION';
      if (escalation) {
        const next = await escalate(tx, row, workflow,
          input.action === 'CITIZEN_REOPEN_CASE' ? 'dispute' : 'approval', new Date(now), reportToAdmin);
        if (input.action === 'APPROVE_ESCALATION' && next.escalationHold) {
          throw new Error('NO_ELIGIBLE_OWNER');
        }
        Object.assign(patch, next);
      }
      const saved = await tx.grievance.update({
        where: { id: row.id },
        data: { ...patch, workflow: encryptWorkflow(workflow, row.id) },
      });

      // Membership changed -> invalidate any prior Incident confirmation immediately.
      if (leftIncidentId) {
        await tx.incident.updateMany({
          where: { id: leftIncidentId },
          data: {
            membershipRevision: { increment: 1 },
            confirmedRevision: null,
            confirmedBy: null,
            confirmedAt: null,
            status: 'UNCONFIRMED',
          },
        });
      }

      // Revoke pending or unused CCID grants if transferred, closed, or reclassified as protected.
      if (saved.departmentId !== row.departmentId || saved.status === 'CLOSED' || becameProtected || saved.protectedFiling || saved.sensitive || saved.identityHiding) {
        const reason = saved.departmentId !== row.departmentId
          ? 'Grievance transferred to another department.'
          : saved.status === 'CLOSED'
            ? 'Grievance was closed.'
            : 'Grievance was reclassified as protected.';
        await invalidateGrantsForGrievance(tx, saved.id, reason);
      }

      // Immediately evict stale vectors if protected; otherwise enqueue reindex job.
      if (saved.escalationHold || saved.routingLocked || becameProtected || saved.protectedFiling || saved.sensitive || saved.identityHiding) {
        await removeSourceVectors('grievance', saved.id, tx);
      } else if (workflow.retrievalEligible !== false) {
        await enqueueIndexJob(tx, 'grievance', saved.id, grievanceContentRevision(saved));
      }

      if (saved.routingLocked && !row.routingLocked) {
        await recordEvent(tx, 'SYSTEM', 'system', 'ROUTING_LOOP', row.id,
          'Two round trips between ' + saved.previousDepartmentId + ' and ' + saved.departmentId);
      } else if (!escalation && input.action !== 'REMOVE_PARALLEL') await tx.notification.create({ data: {
        id: notificationId,
        grievanceId: saved.id, departmentId: notifyDepartment ?? saved.departmentId, action: input.action, delivery: initialDelivery(),
      } });
      if (scope && !await tx.grievance.count({ where: { id: saved.id, ...scope.where } })) {
        return NextResponse.json({ data: { removedId: saved.id, routingLocked: saved.routingLocked, grievance: null, updated: [] } });
      }
      const grievance = await caseView(hiddenGroup ? { ...saved, incidentId: null } : saved, true, !citizen);
      return NextResponse.json({ data: { grievance, updated: [grievance] } });
    });
  } catch (error) {
    if (error instanceof Error && error.message === 'NO_ELIGIBLE_OWNER') {
      return failure('No eligible officer at this level. Staff the department before approving.', 409);
    }
    return failure('Could not update grievance');
  }
}
