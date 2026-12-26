import { z } from 'zod';
import { prisma } from '@/lib/db';
import { finishAttempt, verifiedBody, webhookConfig } from '@/lib/webhooks';

const receipt = z.object({
  notificationId: z.string().uuid(), attemptId: z.string().uuid(),
  status: z.enum(['delivered', 'failed']),
}).strict();

export async function POST(request: Request) {
  const config = webhookConfig();
  if (config.mode !== 'live') return new Response(null, { status: 404 });
  const body = await verifiedBody(request, config.secret);
  if (!body) return new Response(null, { status: 401 });
  const parsed = receipt.safeParse(body);
  if (!parsed.success) return new Response(null, { status: 400 });
  const { notificationId, attemptId, status } = parsed.data;
  const row = await prisma.notification.findUnique({ where: { id: notificationId } });
  if (!row || row.attemptId !== attemptId) return new Response(null, { status: 409 });
  // Replays for an already completed attempt are harmless.
  await finishAttempt(row.id, attemptId, row.attempts, status);
  return new Response(null, { status: 204 });
}
