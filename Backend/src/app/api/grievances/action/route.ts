import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import type { Prisma } from '@prisma/client';
import { prisma } from '@/lib/db';
import { hiddenIncidentIds, staffCaseScope } from '@/lib/caseAccess';
import { receiptCookie, receiptOwns } from '@/lib/privateReceipt';
import { maskFields } from '@/lib/intakeSafety';
import { initialDelivery } from '@/lib/webhooks';
import { parseCsvBoolean, readDataset } from '@/lib/datasets';
import { caseView, categoryFor, failure, recordEvent, session, workflowOf } from '@/lib/portal';
import { encryptWorkflow } from '@/lib/protectedWorkflow';
import { enqueueIndexJob, grievanceContentRevision, removeSourceVectors } from '@/lib/vectorStore';
import {
  POLICY_VERSION,
  calculateDueDate,
  evaluatePriorityDecision,
  evaluateRoutingDecision,
  isProtectedCategoryRow,
} from '@/lib/policyAgent';

const note = z.string().trim().min(1).max(5000);
const schema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('APPROVE_ROUTING'), note }),
  z.object({ action: z.literal('PARTIAL_CLOSURE'), note }),
  // An incident ID is a stale-view check, never permission to resolve a group.
  z.object({ action: z.literal('RESOLVE_CASE'), resolutionText: note,
    id: z.string().min(1), incidentId: z.string().nullable().optional() }).strict(),
  z.object({ action: z.literal('REASSIGN_DEPT'), department_id: note, assignee: note.optional() }),
  z.object({ action: z.literal('OVERRIDE_CLASSIFICATION'), reason: note, category_id: note.optional(),
    department_id: note.optional(), priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']).optional() }),
  z.object({ action: z.literal('CITIZEN_CONFIRM_CLOSURE') }),
  z.object({ action: z.literal('CITIZEN_REOPEN_CASE'), comment: note }),
  z.object({ action: z.literal('CITIZEN_FEEDBACK'), score: z.number().int().min(1).max(10),
    comment: z.string().trim().max(2000).optional() }),
]);

export async function POST(request: NextRequest) {
  const user = await session(request);
  if (!user && !request.cookies.has(receiptCookie)) return failure('Please sign in again', 401);
  const body = await request.json().catch(() => null);
  const result = schema.safeParse(body);
  if (!result.success || typeof body.id !== 'string') return failure('Invalid action details', 400);
  const input = result.data;
  const citizen = input.action.startsWith('CITIZEN_');
  if (citizen ? user && user.role !== 'citizen' : !user || user.role === 'citizen') return failure('Access denied', 403);
  try {
    const fields = ['note', 'comment', 'reason', 'resolutionText', 'assignee'].filter(key => key in input);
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
      const access = scope?.where ?? { OR: [
        ...(user?.phone_hash ? [{ phoneHash: user.phone_hash, protectedFiling: false }] : []),
        ...(request.cookies.has(receiptCookie) ? [{ protectedFiling: true }] : []),
      ] };
      const row = await tx.grievance.findFirst({ where: { id: body.id, ...access } });
      if (!row) return failure('Ticket not found', 404);
      if (citizen && row.protectedFiling && !await receiptOwns(request, row)) return failure('Ticket not found', 404);
      const actor = citizen && row.protectedFiling ? 'PROTECTED_CITIZEN' : user!.id;
      const role = citizen ? 'citizen' : user!.role;
      const resolved = row.status === 'RESOLVED';
      const closed = row.status === 'CLOSED';
      if (citizen ? !(resolved || (closed && input.action === 'CITIZEN_FEEDBACK')) : resolved || closed) {
        return failure('Action not available for this ticket status', 409);
      }
      const now = new Date().toISOString();
      if ('department_id' in input && input.department_id &&
          !(await readDataset('departments')).some(d => d.department_id === input.department_id)) {
        return failure('Unknown department', 400);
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
      const workflow = { ...workflowOf(row) };
      const patch: Prisma.GrievanceUpdateInput = {};
      let detail: string;
      let eventDetail: string = input.action.replaceAll('_', ' ');
      let leftIncidentId: string | null = null;
      let becameProtected = false;
      const existingPriorityAudit = Array.isArray(workflow.priority_audit) ? workflow.priority_audit : [];
      switch (input.action) {
        case 'PARTIAL_CLOSURE':
          patch.status = 'IN_PROGRESS';
          workflow.partial_closure = detail = input.note;
          workflow.partial_closure_at = now;
          break;
        case 'APPROVE_ROUTING':
          patch.status = 'IN_PROGRESS';
          workflow.policy_version = POLICY_VERSION;
          detail = input.note;
          break;
        case 'REASSIGN_DEPT': {
          patch.departmentId = input.department_id;
          patch.assignee = input.assignee ?? null;
          patch.status = 'ASSIGNED';
          detail = 'Reassigned to ' + input.department_id;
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
            workflow.policy_version = POLICY_VERSION;
            eventDetail = decision.detail;
          }
          break;
        }
        case 'OVERRIDE_CLASSIFICATION': {
          if (!category) throw new Error('Missing category');
          const categoryProtected = isProtectedCategoryRow(category);
          const sensitive = row.sensitive || parseCsvBoolean(category.sensitive) || categoryProtected;
          const identityHiding = row.identityHiding || parseCsvBoolean(category.identity_hiding) || categoryProtected;
          const protectedFiling = row.protectedFiling || categoryProtected;
          becameProtected = protectedFiling && !(row.protectedFiling || row.sensitive || row.identityHiding);
          const decision = evaluateRoutingDecision({
            categoryId: category.category_id,
            departmentId: input.department_id ?? category.responsible_department_id,
            masterMinimum: category.default_priority,
            slaDays: Number(category.sla_days),
            sensitive,
            identityHiding,
            protectedFiling,
            previousPriority: row.priority,
            approvedEscalation: input.priority,
            preserveExistingEscalation: input.priority === undefined,
            priorityRule: input.priority ? 'OVERRIDE_CLASSIFICATION_APPROVED' : 'OVERRIDE_CLASSIFICATION_MINIMUM',
            actor,
            screeningReasonCodes: ['OFFICER_CLASSIFICATION_OVERRIDE'],
            categoryAutoResolutionAllowed: parseCsvBoolean(category.auto_resolution_allowed),
            timestamp: now,
          });
          patch.categoryId = decision.categoryId;
          patch.departmentId = decision.departmentId;
          patch.priority = decision.priority;
          patch.sensitive = decision.sensitive;
          patch.identityHiding = decision.identityHiding;
          patch.protectedFiling = decision.protectedFiling;
          patch.dueAt = calculateDueDate(row.submittedAt, decision.slaDays);
          patch.confidence = null;
          patch.gateOutcome = decision.gateOutcome;
          patch.gateReason = decision.reasonCodes.join(', ');
          workflow.policy_version = decision.policyVersion;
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
            workflow.resolution_date = null;
          }
          break;
        }
        case 'CITIZEN_FEEDBACK':
          workflow.rating_feedback = { score: input.score, comment: input.comment ?? '', timestamp: now };
          workflow.citizen_feedback = detail = input.score + '/10';
          break;
      }
      if (hiddenGroup && (patch.sensitive || patch.identityHiding || patch.protectedFiling)) {
        leftIncidentId = row.incidentId;
        patch.incidentId = null;
      }
      if (patch.departmentId && patch.departmentId !== row.departmentId) {
        // A transfer must not leave the new department linked to the old department's incident.
        if (row.incidentId) leftIncidentId = row.incidentId;
        patch.incidentId = null;
        if (input.action === 'OVERRIDE_CLASSIFICATION') patch.assignee = null;
      }
      const event = await recordEvent(tx, actor, role, input.action, row.id, eventDetail);
      const previous = Array.isArray(workflow.timeline_events) ? workflow.timeline_events : [];
      workflow.timeline_events = [...previous, {
        id: event.id, timestamp: now, actor: role, title: input.action.replaceAll('_', ' '),
        detail, status: 'completed',
      }];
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

      // Immediately evict stale vectors if protected; otherwise enqueue reindex job.
      if (becameProtected || saved.protectedFiling || saved.sensitive || saved.identityHiding) {
        await removeSourceVectors('grievance', saved.id, tx);
      } else if (workflow.retrievalEligible !== false) {
        await enqueueIndexJob(tx, 'grievance', saved.id, grievanceContentRevision(saved));
      }

      await tx.notification.create({ data: {
        grievanceId: saved.id, departmentId: saved.departmentId, action: input.action, delivery: initialDelivery(),
      } });
      if (scope && !await tx.grievance.count({ where: { id: saved.id, ...scope.where } })) {
        return NextResponse.json({ data: { removedId: saved.id, grievance: null, updated: [] } });
      }
      const grievance = await caseView(hiddenGroup ? { ...saved, incidentId: null } : saved);
      return NextResponse.json({ data: { grievance, updated: [grievance] } });
    });
  } catch {
    return failure('Could not update grievance');
  }
}
