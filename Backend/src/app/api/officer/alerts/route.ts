import { NextRequest, NextResponse } from 'next/server';
import type { Prisma, StaffAlert } from '@prisma/client';
import { z } from 'zod';
import { staffCaseScope } from '@/lib/caseAccess';
import { prisma } from '@/lib/db';
import { failure, recordEvent, session } from '@/lib/portal';
import { syncStaffAlerts } from '@/lib/staffAlerts';

// Stored alerts may predate a routing hold or transfer. Check live ownership before exposing IDs.
async function visibleAlerts(rows: StaffAlert[], where: Prisma.GrievanceWhereInput) {
  const references = rows.map(row => {
    const meta = row.metadata as Prisma.JsonObject;
    return [meta?.grievanceId, meta?.priorGrievanceId, meta?.newGrievanceId]
      .filter((id): id is string => typeof id === 'string');
  });
  const ids = [...new Set(references.flat())];
  if (!ids.length) return rows;
  const cases = await prisma.grievance.findMany({ where: { ...where, id: { in: ids } }, select: { id: true } });
  const allowed = new Set(cases.map(row => row.id));
  return rows.filter((_, index) => references[index].every(id => allowed.has(id)));
}

const ackSchema = z
  .object({
    action: z.literal('ACKNOWLEDGE'),
    id: z.string().trim().min(1).max(128),
  })
  .strict();

/**
 * P3-05: Scoped staff operational alerts.
 * - Staff-only (403 for citizens).
 * - Cross-department access blocked (non-admin/non-reviewer sees own department only).
 * - Keeps alert lifecycle state (OPEN/ACKNOWLEDGED/CLEARED) separate from deliveryState (QUEUED/SENT/DELIVERED/FAILED).
 */
export async function GET(request: NextRequest) {
  const user = await session(request);
  if (!user || user.role === 'citizen') return failure('Staff session required', 403);
  try {
    const scope = await staffCaseScope(prisma, user);
    if (!scope) return failure('Staff session required', 403);
    if (request.nextUrl.searchParams.get('sync') === '1') {
      await syncStaffAlerts();
    }
    const departmentFilter = user.role === 'admin' || scope.reviewer
      ? {}
      : { departmentId: user.department_id };
    const rows = await prisma.staffAlert.findMany({
      where: departmentFilter,
      orderBy: [{ openedAt: 'desc' }, { id: 'desc' }],
      take: 200,
    });
    const alerts = await visibleAlerts(rows, scope.where);
    return NextResponse.json(
      {
        data: {
          alerts: alerts.map(a => ({
            id: a.id,
            eventKey: a.eventKey,
            kind: a.kind,
            departmentId: a.departmentId,
            scopeKey: a.scopeKey,
            episodeId: a.episodeId,
            ruleVersion: a.ruleVersion,
            state: a.state,
            deliveryState: a.deliveryState,
            reasonCodes: a.reasonCodes,
            metadata: a.metadata,
            openedAt: a.openedAt.toISOString(),
            acknowledgedBy: a.acknowledgedBy,
            acknowledgedAt: a.acknowledgedAt?.toISOString() ?? null,
            clearedAt: a.clearedAt?.toISOString() ?? null,
          })),
          counts: {
            open: alerts.filter(a => a.state === 'OPEN').length,
            acknowledged: alerts.filter(a => a.state === 'ACKNOWLEDGED').length,
            cleared: alerts.filter(a => a.state === 'CLEARED').length,
          },
        },
      },
      { headers: { 'Cache-Control': 'private, no-store' } },
    );
  } catch {
    return failure('Could not load staff alerts');
  }
}

export async function PATCH(request: NextRequest) {
  const user = await session(request);
  if (!user || user.role === 'citizen') return failure('Staff session required', 403);
  const body = await request.json().catch(() => null);
  const parsed = ackSchema.safeParse(body);
  if (!parsed.success) return failure('Invalid alert action', 400);

  try {
    const scope = await staffCaseScope(prisma, user);
    if (!scope) return failure('Staff session required', 403);
    const alert = await prisma.staffAlert.findUnique({ where: { id: parsed.data.id } });
    if (!alert) return failure('Alert not found', 404);
    if (user.role !== 'admin' && !scope.reviewer && alert.departmentId !== user.department_id) {
      return failure('Access denied', 403);
    }
    if (!(await visibleAlerts([alert], scope.where)).length) return failure('Alert not found', 404);

    const now = new Date();
    const updated = await prisma.$transaction(async tx => {
      // Acknowledge NEVER changes any grievance status or deliveryState.
      const row = await tx.staffAlert.update({
        where: { id: alert.id },
        data: {
          state: 'ACKNOWLEDGED',
          acknowledgedBy: user.id,
          acknowledgedAt: now,
        },
      });
      await recordEvent(
        tx,
        user.id,
        user.role,
        'ACKNOWLEDGE_ALERT',
        alert.id,
        `kind=${alert.kind} scope=${alert.scopeKey}`,
        'alert',
      );
      return row;
    });

    return NextResponse.json({
      data: {
        alert: {
          id: updated.id,
          eventKey: updated.eventKey,
          kind: updated.kind,
          departmentId: updated.departmentId,
          scopeKey: updated.scopeKey,
          episodeId: updated.episodeId,
          ruleVersion: updated.ruleVersion,
          state: updated.state,
          deliveryState: updated.deliveryState,
          reasonCodes: updated.reasonCodes,
          metadata: updated.metadata,
          openedAt: updated.openedAt.toISOString(),
          acknowledgedBy: updated.acknowledgedBy,
          acknowledgedAt: updated.acknowledgedAt?.toISOString() ?? null,
          clearedAt: updated.clearedAt?.toISOString() ?? null,
        },
      },
    });
  } catch {
    return failure('Could not acknowledge alert');
  }
}
