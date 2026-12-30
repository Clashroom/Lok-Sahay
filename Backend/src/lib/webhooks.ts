import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import type { Notification } from '@prisma/client';
import { activePolicy } from './livePolicy';
import { prisma } from './db';

export function webhookConfig() {
  const value = process.env.N8N_WEBHOOK_URL?.trim();
  if (!value) return { mode: 'off' } as const;
  const secret = process.env.N8N_HMAC_SECRET;
  if (!secret || secret.length < 32) return { mode: 'invalid' } as const;
  if (value === 'mock' && process.env.NODE_ENV === 'development') {
    return { mode: 'mock', secret, url: 'http://127.0.0.1:' + (process.env.PORT || '3001') + '/api/internal/webhooks/mock' } as const;
  }
  try {
    const url = new URL(value);
    const local = ['127.0.0.1', '[::1]', 'localhost'].includes(url.hostname);
    if (!url.username && !url.password && !url.hash &&
        (url.protocol === 'https:' || (local && url.protocol === 'http:'))) {
      return { mode: 'live', secret, url: url.href } as const;
    }
  } catch { /* never log the URL or credentials */ }
  return { mode: 'invalid' } as const;
}

export function initialDelivery() {
  const { mode } = webhookConfig();
  return { off: 'disabled', invalid: 'failed', live: 'pending', mock: 'mock_pending' }[mode];
}

export function signature(secret: string, timestamp: string, body: string) {
  return createHmac('sha256', secret).update(timestamp + '.' + body).digest('hex');
}

export async function verifiedBody(request: Request, secret: string) {
  const timestamp = request.headers.get('x-loksahay-timestamp') ?? '';
  const mac = request.headers.get('x-loksahay-signature') ?? '';
  if (!/^\d{10}$/.test(timestamp) || Math.abs(Date.now() / 1000 - Number(timestamp)) > 300 ||
      !/^[a-f0-9]{64}$/.test(mac) || Number(request.headers.get('content-length')) > 4096) return null;
  const reader = request.body?.getReader();
  if (!reader) return null;
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > 4096) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const raw = Buffer.concat(chunks).toString('utf8');
  if (!timingSafeEqual(Buffer.from(mac), Buffer.from(signature(secret, timestamp, raw)))) return null;
  try { return JSON.parse(raw); } catch { return null; }
}

const delays = [5000, 30000, 120000];

export async function finishAttempt(id: string, attemptId: string, attempts: number, result: 'delivered' | 'mock' | 'failed', mock = false) {
  const retry = result === 'failed' && attempts <= delays.length;
  return prisma.notification.updateMany({
    where: { id, attemptId, delivery: mock ? 'mock_sending' : 'sending' },
    data: { delivery: retry ? (mock ? 'mock_pending' : 'pending') : result,
      nextAttempt: new Date(Date.now() + (retry ? delays[attempts - 1] : 0)) },
  });
}

export async function deliver(row: Notification, config: ReturnType<typeof webhookConfig>) {
  if (!config.url) return;
  const attemptId = randomUUID();
  const attempts = row.attempts + 1;
  const mock = config.mode === 'mock';
  // Never forward queued demo data to a newly configured external endpoint.
  const policy = await activePolicy();
  const stop = (policy.version !== 'V1' && !mock) || attempts > delays.length + 1 || row.delivery.startsWith('mock_') !== mock;
  // A bounded lease recovers interrupted requests and missing asynchronous callbacks.
  const claim = await prisma.notification.updateMany({
    where: { id: row.id, delivery: row.delivery, attempts: row.attempts, nextAttempt: { lte: new Date() } },
    data: stop ? { delivery: 'failed' } : {
      delivery: mock ? 'mock_sending' : 'sending', attempts, attemptId, nextAttempt: new Date(Date.now() + 60000),
    },
  });
  if (!claim.count || stop) return;
  const body = JSON.stringify({
    notificationId: row.id, attemptId, event: row.action, occurredAt: row.createdAt,
    departmentId: row.departmentId,
    ...(mock && { mockWebhookId: policy.departments.find(d => d.department_id === row.departmentId)?.mock_webhook_id }),
  });
  const timestamp = String(Math.floor(Date.now() / 1000));
  let success = false;
  try {
    const response = await fetch(config.url, {
      method: 'POST', body, redirect: 'error', signal: AbortSignal.timeout(8000), cache: 'no-store',
      headers: {
        'content-type': 'application/json', 'idempotency-key': row.id,
        'x-loksahay-timestamp': timestamp, 'x-loksahay-signature': signature(config.secret, timestamp, body),
      },
    });
    await response.body?.cancel();
    if (response.status === 202) return; // Receiver will sign a callback.
    success = response.ok;
  } catch { /* network errors are retried without logging private endpoints */ }
  await finishAttempt(row.id, attemptId, attempts, success ? (mock ? 'mock' : 'delivered') : 'failed', mock);
}

export async function dispatchBatch() {
  const config = webhookConfig();
  if (!config.url) return;
  const rows = await prisma.notification.findMany({
    where: { delivery: { in: ['pending', 'sending', 'mock_pending', 'mock_sending'] }, nextAttempt: { lte: new Date() } },
    orderBy: { nextAttempt: 'asc' }, take: 10,
  });
  await Promise.all(rows.map(row => deliver(row, config)));
}
