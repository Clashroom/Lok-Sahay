// Action agent is paused. Keep the route valid without loading or running any commands.
export async function POST() {
  return Response.json({ error: { message: 'Action agent is disabled.' } }, { status: 404 });
}

/*
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { parseCommand, suggestCommand } from '@/lib/adminAgent';
import { designatedOfficer } from '@/lib/assignment';
import { staffCaseScope } from '@/lib/caseAccess';
import { prisma } from '@/lib/db';
import { executeGrievanceAction } from '@/lib/grievanceAction';
import { categoryFor, failure, session } from '@/lib/portal';
import { deliver, webhookConfig } from '@/lib/webhooks';

const schema = z.object({
  ticket: z.string().trim().toUpperCase().regex(/^GRV\d{2}[A-Z0-9]{5,32}$/),
  message: z.string().trim().min(1).max(500),
  requestId: z.string().uuid(),
}).strict();
const select = {
  id: true, status: true, categoryId: true, departmentId: true, assignee: true, slaCycle: true,
  escalationLevel: true, routingLocked: true, escalationHold: true,
} as const;

export async function POST(request: NextRequest) {
  const user = await session(request);
  if (user?.role !== 'admin') return failure('Administrator required', 403);
  const input = schema.safeParse(await request.json().catch(() => null));
  if (!input.success) return failure('Select one valid ticket and enter a command.', 400);
  const { ticket, message, requestId } = input.data;
  const ids = message.match(/\bGRV\w+\b/gi) ?? [];
  if (ids.length > 1 || ids.some(id => id.toUpperCase() !== ticket)) {
    return failure('The command must refer only to the selected ticket.', 400);
  }
  const text = message.replace(/\bGRV\w+\b/i, '').replace(/\s+/g, ' ').trim();
  try {
    const scope = await staffCaseScope(prisma, user);
    if (!scope || scope.reviewer) return failure('Administrator required', 403);
    const where = { ...scope.where, id: ticket };
    const found = await prisma.grievance.findFirst({ where, select: { ...select, incidentId: true } });
    if (!found) return failure('Ticket not found', 404);
    const { incidentId, ...row } = found;
    const command = await parseCommand(text);
    if (!command) {
      const suggestion = await suggestCommand(text).catch(() => null);
      return NextResponse.json({ data: {
        message: suggestion ? 'Qwen suggests this command. Nothing has changed yet.'
          : 'No action taken. Try “assign”, “assign to D002”, “start work”, “notify citizen” or “trigger webhook”.',
        suggestion,
      } });
    }
    if (command.kind === 'status') return NextResponse.json({ data: { message: 'Current case record', record: row } });
    const body: Record<string, unknown> = { id: ticket, incidentId };
    switch (command.kind) {
      case 'assign': {
        const department = command.departmentId ?? (await categoryFor(row.categoryId))?.responsible_department_id;
        if (!department) return failure('No department mapped to this category.', 409);
        const owner = command.officer ?? (await designatedOfficer(prisma, department, row.escalationLevel))?.id;
        if (!owner) return failure('No eligible officer on this desk.', 409);
        if (row.assignee === owner && row.departmentId === department) return failure('Already assigned to this officer.', 409);
        Object.assign(body, { action: 'REASSIGN_DEPT', department_id: department, assignee: owner });
        break;
      }
      case 'start':
        if (row.status === 'IN_PROGRESS') return failure('Work is already in progress.', 409);
        Object.assign(body, { action: 'APPROVE_ROUTING', note: 'Work started by administrator.' });
        break;
      case 'ask': Object.assign(body, { action: 'REQUEST_INFO', note: command.note }); break;
      case 'resolve': Object.assign(body, { action: 'RESOLVE_CASE', resolutionText: command.note }); break;
      case 'webhook': body.action = 'TRIGGER_WEBHOOK'; break;
      case 'notify': body.action = 'STATUS_UPDATE'; break;
    }
    const result = await executeGrievanceAction(request, body, { requestId, expected: row });
    if (!result.ok) return result;
    // The write and notification committed together. Never infer success from model output.
    const event = await prisma.notification.findUnique({ where: { id: requestId } });
    if (event && ['pending', 'mock_pending'].includes(event.delivery)) {
      await deliver(event, webhookConfig()).catch(() => undefined); // worker owns retries
    }
    const [record, receipt] = await Promise.all([
      prisma.grievance.findFirst({ where, select }),
      prisma.notification.findUnique({ where: { id: requestId }, select: { action: true, delivery: true } }),
    ]);
    if (!record) return failure('Case no longer available. Check the audit log.', 409);
    if (record.routingLocked && !receipt) return NextResponse.json({ data: {
      message: 'Transfer loop detected. Assignment held for review.', record, refresh: true,
    } });
    if (!receipt) return failure('Could not verify the action. Check the audit log before retrying.', 503);
    return NextResponse.json({ data: {
      message: command.kind === 'webhook' ? 'Webhook event recorded.' : command.kind === 'notify'
        ? 'Citizen inbox updated.' : 'Case update saved.',
      record, receipt, refresh: true,
    } });
  } catch {
    return failure('Could not verify the result. Check case status and audit before retrying.');
  }
}
*/
