import { prisma } from './db';
import { escalate } from './escalation';
import { workflowOf } from './portal';
import { encryptWorkflow } from './protectedWorkflow';
import { dispatchBatch, initialDelivery } from './webhooks';
import { runTelegram } from './telegram';

export async function checkDeadlines(grievanceId: string | null = null, now = new Date()) {
  // Raw Prisma dates are timestamptz, but the service window and outbox store UTC
  // timestamps without a zone. Normalize once, independent of PostgreSQL's local zone.
  await prisma.$executeRaw`
    WITH clock AS (SELECT ${now} AT TIME ZONE 'UTC' AS checked_at)
    INSERT INTO notifications (id, action, "grievanceId", "departmentId", "dedupeKey", delivery, "createdAt", "nextAttempt")
    SELECT gen_random_uuid()::text, stage, id, "departmentId", id || ':' || CASE WHEN "slaCycle" = 0 THEN '' ELSE "slaCycle" || ':' END || stage,
      ${initialDelivery()}, checked_at, checked_at
    FROM (
      SELECT id, "departmentId", "slaCycle", checked_at,
        CASE WHEN checked_at >= start_at + ("dueAt" - start_at) * 0.8 THEN 'SLA_ESCALATION'
             ELSE 'SLA_WARNING' END AS stage
      FROM grievances, clock, LATERAL (SELECT COALESCE("slaStartedAt", "submittedAt") AS start_at) window_start
      WHERE status NOT IN ('CLOSED', 'RESOLVED') AND NOT "routingLocked" AND "escalationHold" IS NULL
        AND (${grievanceId}::text IS NULL OR id = ${grievanceId})
        AND checked_at < "dueAt" AND checked_at >= start_at + ("dueAt" - start_at) * 0.5
      FOR UPDATE OF grievances SKIP LOCKED
    ) AS due
    ON CONFLICT ("dedupeKey") DO NOTHING`;

  const overdue = await prisma.grievance.findMany({
    where: { ...(grievanceId && { id: grievanceId }), dueAt: { lte: now }, routingLocked: false,
      escalationHold: null, status: { notIn: ['CLOSED', 'RESOLVED'] } },
    select: { id: true, slaCycle: true }, orderBy: { dueAt: 'asc' }, take: 100,
  });
  for (const item of overdue) {
    await prisma.$transaction(async tx => {
      // Re-read after locking: a simultaneous dispute, resolution or another worker may have won.
      const locked = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT id FROM grievances WHERE id = ${item.id} FOR UPDATE SKIP LOCKED`;
      if (!locked.length) return;
      const row = await tx.grievance.findUniqueOrThrow({ where: { id: item.id } });
      if (row.slaCycle !== item.slaCycle || row.dueAt > now || row.routingLocked || row.escalationHold ||
          row.status === 'RESOLVED' || row.status === 'CLOSED') return;
      const workflow = workflowOf(row);
      const change = await escalate(tx, row, workflow, 'deadline', now);
      await tx.grievance.update({ where: { id: row.id },
        data: { ...change, workflow: encryptWorkflow(workflow, row.id) } });
    });
  }
}

export function startNotificationWorker() {
  const worker = globalThis as typeof globalThis & { notificationTimer?: NodeJS.Timeout };
  if (worker.notificationTimer) return;
  let running = false;
  let nextCheck = 0;
  worker.notificationTimer = setInterval(async () => {
    if (running) return;
    running = true;
    try {
      if (Date.now() >= nextCheck) {
        nextCheck = Date.now() + 60000;
        await checkDeadlines();
      }
      await Promise.all([dispatchBatch(), runTelegram().catch(() => {
        console.warn('Telegram worker unavailable. Check bot configuration and network.');
      })]);
    } catch {
      console.error('Notification worker unavailable. Check PostgreSQL and migrations.');
    } finally {
      running = false;
    }
  }, 3000);
  worker.notificationTimer.unref();
}
