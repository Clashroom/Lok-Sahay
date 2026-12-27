import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/db';
import { initialDelivery } from '@/lib/webhooks';
import { verifyAudit } from '@/lib/audit';
import { duplicateWindowDays } from '@/lib/caseAgents';
import { hiddenIncidentIds, routineCases, staffCaseScope } from '@/lib/caseAccess';
import { workflowOf, caseView, failure, recordEvent, session } from '@/lib/portal';
import { encryptWorkflow } from '@/lib/protectedWorkflow';

export async function GET(request: NextRequest) {
  const user = await session(request);
  if (!user || user.role === 'citizen') return failure('Staff session required', 403);
  try {
    const scope = await staffCaseScope(prisma, user);
    if (!scope) return failure('Staff session required', 403);
    const { rows, events } = await prisma.$transaction(async tx => {
      const rows = await tx.grievance.findMany({
        where: scope.where, orderBy: [{ submittedAt: 'desc' }, { id: 'desc' }],
        include: { attachments: { select: { id: true, name: true } } },
      });
      // Never present a partial or protected legacy cluster as a reviewable incident.
      const ids = [...new Set(rows.flatMap(row => row.incidentId ? [row.incidentId] : []))];
      const blocked = await hiddenIncidentIds(tx, scope.where, ids);
      for (const row of rows) if (blocked.has(row.incidentId)) row.incidentId = null;
      const incidentEvents = { kind: 'incident', target: { in: ids.filter(id => !blocked.has(id)) } };
      const events = await tx.portalEvent.findMany({
        where: user.role === 'admin'
          ? { OR: [{ kind: 'case', target: { in: rows.map(row => row.id) } }, incidentEvents, { kind: 'auth' }] }
          : { ...incidentEvents, action: 'CONFIRM_INCIDENT' },
        orderBy: { timestamp: 'desc' },
      });
      return { rows, events };
    }, { isolationLevel: 'RepeatableRead' });
    const grievances = await Promise.all(rows.map(async row => ({ ...await caseView(row), attachments: row.attachments })));
    const byId = new Map(grievances.map(row => [row.grievance_id, row]));
    const groups = new Map<string, typeof grievances>();
    for (const row of grievances) {
      if (!row.incident_id) continue;
      const members = groups.get(row.incident_id) ?? [];
      members.push(row);
      groups.set(row.incident_id, members);
    }
    const incidents = Array.from(groups, ([id, members]) => {
      const first = [...members].reverse().find(m => !['Resolved', 'Closed'].includes(m.status)) ?? members[members.length - 1];
      const confirmation = events.find(e => e.target === id && e.action === 'CONFIRM_INCIDENT');
      return {
        primary_id: first.grievance_id,
        incident_id: id, title: first.subcategory + ' - ' + first.broad_location_locality,
        category_id: first.category_id, category: first.category, subcategory: first.subcategory,
        department_id: first.department_id, taluka: first.broad_location_taluka,
        locality: first.broad_location_locality, priority: first.priority, sla_days: first.sla_days,
        member_ids: members.map(m => m.grievance_id), created_at: members[members.length - 1].submission_date,
        summary: members.length + ' linked reports. Each ticket is updated separately.',
        confirmed_by: confirmation?.actor,
        status: members.every(m => ['Resolved', 'Closed'].includes(m.status)) ? 'Resolved'
          : confirmation ? 'Confirmed Incident' : 'Unconfirmed Cluster',
      };
    });
    const audit = user.role === 'admin' ? verifyAudit(events).map(event => {
      const row = byId.get(event.target);
      return {
        audit_id: event.id, timestamp: event.timestamp, actor_id: event.actor, actor_role: event.role,
        action: event.action, target_id: event.target, target_type: event.kind,
        category_id: row?.category_id, department_id: row?.department_id,
        sensitive_flag: !!(row?.sensitive || row?.identity_hiding),
        integrity: event.integrity, details_summary: event.kind === 'incident' ? event.action : event.detail,
      };
    }) : [];
    return NextResponse.json({ data: { grievances, incidents, audit, reviewer: scope.reviewer,
      duplicateWindowDays: duplicateWindowDays() } }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch {
    return failure('Could not load staff workspace');
  }
}

const schema = z.object({
  action: z.enum(['CONFIRM_INCIDENT', 'SPLIT_INCIDENT', 'MERGE_INCIDENT']),
  id: z.string().min(1), target: z.string().optional(),
});

export async function PATCH(request: NextRequest) {
  const user = await session(request);
  if (!user || user.role === 'citizen') return failure('Staff session required', 403);
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return failure('Invalid incident action', 400);
  const { id, target, action } = parsed.data;
  try {
    return await prisma.$transaction(async tx => {
      await tx.$executeRaw`LOCK TABLE "grievances" IN SHARE ROW EXCLUSIVE MODE`;
      const scope = await staffCaseScope(tx, user);
      if (!scope) return failure('Staff session required', 403);
      const visibleMembers = async (incidentId: string) => {
        const members = await tx.grievance.findMany({
          where: { incidentId, AND: [scope.where, routineCases] },
          select: { id: true, departmentId: true, workflow: true },
        });
        const total = await tx.grievance.count({ where: { incidentId } });
        return members.length === total ? members : [];
      };
      const members = await visibleMembers(id);
      if (!members.length) return failure('Incident not found', 404);
      if (action === 'SPLIT_INCIDENT') {
        if (!target || !members.some(m => m.id === target)) return failure('Invalid member', 400);
        const split = members.find(m => m.id === target)!;
        await tx.grievance.update({ where: { id: target }, data: {
          incidentId: null, workflow: encryptWorkflow({ ...workflowOf(split), split_from_incident: true }, split.id),
        } });
      } else if (action === 'MERGE_INCIDENT') {
        if (!target || target === id) {
          return failure('Invalid merge target', 400);
        }
        const destination = await visibleMembers(target);
        if (!destination.length) return failure('Incident not found', 404);
        if ([...members, ...destination].some(row => row.departmentId !== destination[0].departmentId)) {
          return failure('Only incidents in the same department can be merged.', 409);
        }
        await tx.grievance.updateMany({ where: { incidentId: id }, data: { incidentId: target } });
      }
      await recordEvent(tx, user.id, user.role, action, id, action + ' ' + (target ?? id), 'incident');
      const affected = action === 'SPLIT_INCIDENT' ? members.filter(row => row.id === target) : members;
      await tx.notification.createMany({ data: affected.map(row => ({
        grievanceId: row.id, departmentId: row.departmentId, action, delivery: initialDelivery(),
      })) });
      return NextResponse.json({ data: { saved: true } });
    });
  } catch {
    return failure('Incident update failed');
  }
}
