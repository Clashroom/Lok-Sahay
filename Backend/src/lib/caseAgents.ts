import type { Grievance, Prisma } from '@prisma/client';
import { parseCsvBoolean, readDataset } from './datasets';
import { prisma } from './db';
import { workflowOf } from './portal';

export function restricted(row: Grievance) {
  return row.protectedFiling || row.sensitive || row.identityHiding;
}

function normalize(text: string) {
  return text.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim();
}

function terms(text: string) {
  return new Set(normalize(text).replace(/\bpotholes\b/g, 'pothole').replace(/\bleak(?:age|ing|s)\b/g, 'leak')
    .split(' ').filter(t => t && !/^(a|an|and|is|the|in|on|of|at|to|near|please|there|has|for|this|are|our|my)$/.test(t)));
}

function similarity(a: Set<string>, b: Set<string>) {
  let shared = 0;
  for (const word of a) if (b.has(word)) shared++;
  return shared ? 2 * shared / (a.size + b.size) : 0;
}

function numbers(tokens: Set<string>) {
  return [...tokens].filter(t => /\p{N}/u.test(t)).sort().join(' ');
}

function landmark(row: Grievance) {
  return row.landmarkEnc ? normalize(Buffer.from(row.landmarkEnc).toString()) : '';
}

export function latestPartial(rows: Grievance[]) {
  return rows.filter(item => item.status !== 'CLOSED' && item.status !== 'RESOLVED' && workflowOf(item).partial_closure)
    .sort((a, b) => String(workflowOf(b).partial_closure_at).localeCompare(String(workflowOf(a).partial_closure_at)))[0];
}

// Only share officer progress. Never copy another citizen's feedback, identity or full timeline.
export function inheritProgress(source: Grievance, target: Grievance): Prisma.GrievanceUpdateInput {
  const from = workflowOf(source);
  const workflow = { ...workflowOf(target) };
  if (typeof from.partial_closure === 'string') {
    workflow.partial_closure = from.partial_closure;
    workflow.partial_closure_at = from.partial_closure_at;
    const events = Array.isArray(workflow.timeline_events) ? workflow.timeline_events : [];
    workflow.timeline_events = [...events, {
      id: 'partial-' + target.id + '-' + from.partial_closure_at, timestamp: new Date().toISOString(),
      actor: 'officer', title: 'Incident partial closure', detail: from.partial_closure, status: 'completed',
    }];
  }
  return {
    workflow, assignee: source.assignee, departmentId: source.departmentId,
    status: source.status === 'REOPENED' ? 'IN_PROGRESS' : source.status,
  };
}

export function duplicateWindowDays() {
  const days = Number(process.env.DUPLICATE_WINDOW_DAYS);
  return Number.isInteger(days) && days > 0 && Number.isFinite(+new Date(Date.now() - days * 86400000))
    ? days : 14;
}

// Caller holds the same transaction lock as officer actions, splits and merges.
// Join one best existing ticket; never re-cluster existing cases on a read.
export async function duplicateAgent(tx: Prisma.TransactionClient, row: Grievance) {
  if (restricted(row)) return row;
  const cutoff = new Date(+row.submittedAt - duplicateWindowDays() * 86400000);
  const peers = await tx.grievance.findMany({
    where: {
      id: { not: row.id }, categoryId: row.categoryId,
      submittedAt: { gte: cutoff, lte: row.submittedAt },
      taluka: { equals: row.taluka, mode: 'insensitive' },
      locality: { equals: row.locality, mode: 'insensitive' },
      protectedFiling: false, sensitive: false, identityHiding: false,
      status: { notIn: ['CLOSED', 'RESOLVED'] },
    },
    orderBy: [{ submittedAt: 'asc' }, { id: 'asc' }],
  });
  const words = terms(row.descriptionMasked);
  const place = landmark(row);
  const identifiers = numbers(words);
  // A report without a landmark must not bridge two different named sites.
  const conflictingGroups = new Set(peers.filter(peer => peer.incidentId && place &&
    landmark(peer) && landmark(peer) !== place).map(peer => peer.incidentId));
  // Anchor the window to the oldest member so a chain of recent reports cannot
  // extend the same incident indefinitely. Existing links are never removed.
  const groups = [...new Set(peers.flatMap(peer => peer.incidentId ? [peer.incidentId] : []))];
  if (groups.length) {
    const expired = await tx.grievance.findMany({
      where: { incidentId: { in: groups }, submittedAt: { lt: cutoff } },
      select: { incidentId: true }, distinct: ['incidentId'],
    });
    for (const group of expired) conflictingGroups.add(group.incidentId);
  }
  let best: Grievance | undefined;
  let bestScore = 0;
  for (const peer of peers) {
    if (workflowOf(peer).split_from_incident || conflictingGroups.has(peer.incidentId)) continue;
    const other = landmark(peer);
    if (place && other && place !== other) continue;
    const candidate = terms(peer.descriptionMasked);
    if (identifiers !== numbers(candidate)) continue;
    const score = similarity(words, candidate);
    const sharedLandmark = place && place === other && place !== normalize(row.locality);
    const exact = normalize(row.descriptionMasked) === normalize(peer.descriptionMasked);
    if (!exact && (sharedLandmark ? score < 0.25 : score < 0.7 || Math.min(words.size, candidate.size) < 3)) continue;
    const rank = (sharedLandmark ? 1 : 0) + score;
    if (rank > bestScore) {
      bestScore = rank;
      best = peer;
    }
  }
  if (!best) return row;
  const incidentId = best.incidentId ?? 'INC-' + best.id;
  if (!best.incidentId) await tx.grievance.update({ where: { id: best.id }, data: { incidentId } });
  return tx.grievance.update({ where: { id: row.id }, data: { incidentId, ...inheritProgress(best, row) } });
}

export async function memoryAgent(row: Grievance) {
  if (restricted(row)) return [];
  const earlier = { categoryId: row.categoryId, sensitive: false, identityHiding: false,
    submittedAt: { lt: row.submittedAt } };
  const [portal, archive, examples] = await Promise.all([
    prisma.grievance.findMany({ where: {
      ...earlier, protectedFiling: false,
    }, select: { id: true, incidentId: true, descriptionMasked: true, taluka: true, locality: true,
      workflow: true, status: true, submittedAt: true } }),
    prisma.historicalCase.findMany({ where: earlier }),
    readDataset('history'),
  ]);
  const words = terms(row.descriptionMasked);
  function match(id: string, source: 'Portal' | 'Archive' | 'Demo', complaint: string, taluka: string,
    locality: string, status: string, resolution: string, date: string) {
    const sameTaluka = normalize(row.taluka) === normalize(taluka);
    const samePlace = sameTaluka && normalize(row.locality) === normalize(locality);
    const score = 0.35 + 0.45 * similarity(words, terms(complaint)) + (samePlace ? 0.2 : sameTaluka ? 0.08 : 0);
    const solved = !!resolution.trim() && /^(resolved|closed)$/i.test(status);
    return { grievance_id: id, source, complaint, taluka, locality, status, resolution, date, solved,
      similarity_score: Math.round(score * 100) / 100 };
  }
  const records = new Map<string, ReturnType<typeof match>>();
  const filingDate = row.submittedAt.toISOString().slice(0, 10);
  for (const item of examples) {
    if (!item.submission_date || item.submission_date >= filingDate) continue;
    if (item.category_id !== row.categoryId || parseCsvBoolean(item.sensitive) || parseCsvBoolean(item.identity_hiding)) continue;
    records.set(item.grievance_id, match(item.grievance_id, 'Demo', item.complaint_text,
      item.broad_location_taluka, item.broad_location_locality, item.status, item.resolution_text, item.submission_date));
  }
  for (const item of archive) {
    records.set(item.id, match(item.id, 'Archive', item.complaintText, item.taluka, item.locality,
      item.status, item.resolutionText ?? '', item.submittedAt.toISOString().slice(0, 10)));
  }
  for (const item of portal) {
    if (row.incidentId && item.incidentId === row.incidentId) continue;
    const workflow = item.workflow as Prisma.JsonObject;
    const status = item.status.toLowerCase().replaceAll('_', ' ').replace(/\b\w/g, c => c.toUpperCase());
    const action = item.status === 'RESOLVED' || item.status === 'CLOSED'
      ? workflow.resolution_text : workflow.partial_closure;
    records.set(item.id, match(item.id, 'Portal', item.descriptionMasked, item.taluka, item.locality,
      status, String(action || ''), item.submittedAt.toISOString().slice(0, 10)));
  }
  records.delete(row.id);
  return [...records.values()].sort((a, b) =>
    Number(b.solved) - Number(a.solved) || Number(a.source === 'Demo') - Number(b.source === 'Demo') ||
    b.similarity_score - a.similarity_score || b.date.localeCompare(a.date) || a.grievance_id.localeCompare(b.grievance_id));
}
