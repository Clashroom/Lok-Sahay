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
      if (safe.unavailable) return failure('Privacy check unavailable. Please retry.');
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
      const category = input.action === 'OVERRIDE_CLASSIFICATION'
        ? await categoryFor(input.category_id ?? row.categoryId) : undefined;
      if (input.action === 'OVERRIDE_CLASSIFICATION' && !category) return failure('Unknown category', 400);
      const hiddenGroup = scope && row.incidentId &&
        (await hiddenIncidentIds(tx, scope.where, [row.incidentId])).has(row.incidentId);
      if (!citizen && 'incidentId' in body && body.incidentId !== (hiddenGroup ? null : row.incidentId)) {
        return failure('Incident membership changed. Refresh before applying this update.', 409);
      }
      if (row.incidentId && !hiddenGroup && category &&
          (parseCsvBoolean(category.sensitive) || parseCsvBoolean(category.identity_hiding))) {
        return failure('Split this ticket before assigning a protected category.', 409);
      }
      const workflow = { ...workflowOf(row) };
      const patch: Prisma.GrievanceUpdateInput = {};
      let detail: string;
      switch (input.action) {
        case 'PARTIAL_CLOSURE':
          patch.status = 'IN_PROGRESS';
          workflow.partial_closure = detail = input.note;
          workflow.partial_closure_at = now;
          break;
        case 'APPROVE_ROUTING':
          patch.status = 'IN_PROGRESS';
          detail = input.note;
          break;
        case 'REASSIGN_DEPT':
          patch.departmentId = input.department_id;
          patch.assignee = input.assignee ?? null;
          patch.status = 'ASSIGNED';
          detail = 'Reassigned to ' + input.department_id;
          break;
        case 'OVERRIDE_CLASSIFICATION': {
          if (!category) throw new Error('Missing category');
          patch.categoryId = category.category_id;
          patch.departmentId = input.department_id ?? category.responsible_department_id;
          patch.priority = input.priority ?? row.priority;
          patch.sensitive = row.sensitive || parseCsvBoolean(category.sensitive);
          patch.identityHiding = row.identityHiding || parseCsvBoolean(category.identity_hiding);
          patch.dueAt = new Date(+row.submittedAt + Number(category.sla_days) * 86400000);
          detail = input.reason;
          break;
        }
        case 'RESOLVE_CASE':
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
      if (hiddenGroup && (patch.sensitive || patch.identityHiding)) patch.incidentId = null;
      if (patch.departmentId && patch.departmentId !== row.departmentId) {
        // A transfer must not leave the new department linked to the old department's incident.
        patch.incidentId = null;
        if (input.action === 'OVERRIDE_CLASSIFICATION') patch.assignee = null;
      }
      const event = await recordEvent(tx, actor, role, input.action, row.id,
        input.action.replaceAll('_', ' '));
      const previous = Array.isArray(workflow.timeline_events) ? workflow.timeline_events : [];
      workflow.timeline_events = [...previous, {
        id: event.id, timestamp: now, actor: role, title: input.action.replaceAll('_', ' '),
        detail, status: 'completed',
      }];
      const saved = await tx.grievance.update({ where: { id: row.id },
        data: { ...patch, workflow: encryptWorkflow(workflow, row.id) } });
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
