import { prisma } from './db';
import { dispatchBatch, initialDelivery } from './webhooks';

export async function checkDeadlines(grievanceId: string | null = null) {
  // Emit only the most urgent applicable stage after downtime, once per case.
  await prisma.$executeRaw`
    INSERT INTO notifications (id, action, "grievanceId", "departmentId", "dedupeKey", delivery, "createdAt", "nextAttempt")
    SELECT gen_random_uuid()::text, stage, id, "departmentId", id || ':' || stage, ${initialDelivery()},
      timezone('UTC', now()), timezone('UTC', now())
    FROM (
      SELECT id, "departmentId",
        CASE WHEN timezone('UTC', now()) >= "dueAt" THEN 'SLA_BREACH'
             WHEN timezone('UTC', now()) >= "submittedAt" + ("dueAt" - "submittedAt") * 0.8 THEN 'SLA_ESCALATION'
             ELSE 'SLA_WARNING' END AS stage
      FROM grievances
      WHERE status NOT IN ('CLOSED', 'RESOLVED')
        AND (${grievanceId}::text IS NULL OR id = ${grievanceId})
        AND timezone('UTC', now()) >= "submittedAt" + ("dueAt" - "submittedAt") * 0.5
      FOR UPDATE SKIP LOCKED
    ) AS due
    ON CONFLICT ("dedupeKey") DO NOTHING`;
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
      await dispatchBatch();
    } catch {
      console.error('Notification worker unavailable. Check PostgreSQL and migrations.');
    } finally {
      running = false;
    }
  }, 3000);
  worker.notificationTimer.unref();
}
