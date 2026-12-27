import { createHmac, randomUUID } from 'node:crypto';
import type { PortalEvent, Prisma } from '@prisma/client';
import { purposeKey } from './dataProtection';

// Each target has its own chain so audits can be checked without reading protected queues.
function sign(event: PortalEvent, previous: string) {
  return createHmac('sha256', purposeKey('AUDIT')).update(JSON.stringify([
    'audit-v1', previous, event.id, event.timestamp.toISOString(), event.actor, event.role,
    event.action, event.kind, event.target, event.detail,
  ])).digest('hex');
}

function unpack(event: PortalEvent) {
  if (!event.id.startsWith('ls1_')) return null;
  try {
    const { previous, tag, detail } = JSON.parse(event.detail);
    if (typeof previous !== 'string' || typeof tag !== 'string' || typeof detail !== 'string') return null;
    if (event.detail !== JSON.stringify({ previous, tag, detail })) return null;
    return { previous, tag, detail };
  } catch { return null; }
}

export function verifyAudit(events: PortalEvent[]) {
  const heads = new Map<string, string>();
  return [...events].sort((a, b) => +a.timestamp - +b.timestamp).map(event => {
    const key = JSON.stringify([event.kind, event.target]);
    const entry = unpack(event);
    const ok = entry && entry.previous === (heads.get(key) ?? '') && entry.tag === sign({ ...event, detail: entry.detail }, entry.previous);
    if (event.id.startsWith('ls1_')) heads.set(key, ok ? entry.tag : 'invalid');
    const integrity = ok ? 'verified' : event.id.startsWith('ls1_') ? 'invalid' : 'legacy';
    return { ...event, integrity, detail: ok ? entry.detail : 'Unverified event; details withheld' };
  }).reverse();
}

export async function recordEvent(tx: Prisma.TransactionClient, actor: string, role: string,
  action: string, target: string, detail: string, kind = 'case') {
  await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${JSON.stringify([kind, target])}, 0))::text`;
  const last = await tx.portalEvent.findFirst({
    where: { kind, target, id: { startsWith: 'ls1_' } }, orderBy: { timestamp: 'desc' },
  });
  const prior = last && unpack(last);
  if (last && (!prior || prior.tag !== sign({ ...last, detail: prior.detail }, prior.previous))) {
    throw new Error('Invalid audit head');
  }
  const previous = prior?.tag ?? '';
  const timestamp = new Date(Math.max(Date.now(), last ? +last.timestamp + 1 : 0));
  const event = { id: 'ls1_' + randomUUID(), actor, role, action, target, detail, kind, timestamp };
  const tag = sign(event, previous);
  return tx.portalEvent.create({ data: { ...event, detail: JSON.stringify({ previous, tag, detail }) } });
}
