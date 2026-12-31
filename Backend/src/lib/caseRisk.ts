import type { Grievance } from '@prisma/client';
import { rainForCase } from './rainForecast';
import { scoreSlaRisk, type SlaRiskEventInput } from './slaRisk';

// Keep the desk, single-ticket refresh and alert worker on the same scoring path.
export async function scoreCases(
  rows: Grievance[],
  events: { kind?: string; target: string; action: string; timestamp: Date }[],
  now = new Date(),
) {
  const byTicket = new Map<string, SlaRiskEventInput[]>();
  for (const event of events) {
    if (event.kind && event.kind !== 'case') continue;
    const list = byTicket.get(event.target) ?? [];
    list.push({ action: event.action, createdAt: event.timestamp });
    byTicket.set(event.target, list);
  }
  return new Map(await Promise.all(rows.map(async row => {
    const risk = scoreSlaRisk({
      id: row.id, status: row.status, priority: row.priority,
      submittedAt: row.slaStartedAt ?? row.submittedAt, dueAt: row.dueAt,
      assignedTo: row.assignee, rain: await rainForCase(row),
    }, byTicket.get(row.id) ?? [], now);
    return [row.id, risk] as const;
  })));
}
