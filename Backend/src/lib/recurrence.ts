import {
  extractAssetIdentifiers, extractCivicConcepts, extractSiteTokens, normalizeLocationAlias,
  type MemoryEvidenceCard,
} from './caseAgents';
import { isProtectedAllegationCategoryId } from './policyAgent';

export const DEFAULT_RECURRENCE_WINDOW_DAYS = 90;
export const RECURRENCE_RULE_VERSION = 'recurrence-v1';

export type RecurrenceMatchType = 'ASSET_ID' | 'VERIFIED_SITE';

export interface RecurrenceTicketInput {
  id: string;
  incidentId?: string | null;
  categoryId: string;
  departmentId: string;
  taluka: string;
  locality: string;
  landmark?: string | null;
  description: string;
  submittedAt: Date | string;
  protectedFiling?: boolean;
  sensitive?: boolean;
  identityHiding?: boolean;
  status?: string;
}

export interface RecurrencePriorCandidate {
  grievanceId: string;
  incidentId?: string | null;
  categoryId: string;
  departmentId: string;
  taluka: string;
  locality: string;
  landmark?: string | null;
  description: string;
  closedAt: Date | string | null | undefined;
  outcomeLabel: string;
  status?: string;
  sourceKind?: 'Operational' | 'Demo' | string;
  protectedFiling?: boolean;
  sensitive?: boolean;
  identityHiding?: boolean;
  reopened?: boolean;
}

export interface RecurrenceMatch {
  pairKey: string;
  priorGrievanceId: string;
  priorIncidentId: string | null;
  newGrievanceId: string;
  closedAt: string;
  daysSinceClosure: number;
  matchType: RecurrenceMatchType;
  matchedAssetOrSite: string;
  reason: string;
  explanation: string;
  outcomeLabel: 'Citizen-confirmed repair';
  ruleVersion: typeof RECURRENCE_RULE_VERSION;
}

export function buildRecurrencePairKey(priorId: string, newId: string): string {
  return `recur::${priorId.trim()}::${newId.trim()}`;
}

export function getRecurrenceWindowDays(): number {
  const raw = Number(process.env.RECURRENCE_WINDOW_DAYS);
  if (Number.isInteger(raw) && raw > 0 && raw <= 365) return raw;
  return DEFAULT_RECURRENCE_WINDOW_DAYS;
}

function toMs(value: Date | string | null | undefined): number | null {
  if (value === null || value === undefined) return null;
  const ms = value instanceof Date ? value.getTime() : Date.parse(value);
  return Number.isFinite(ms) ? ms : null;
}

function normalizePlace(value: string): string {
  return value.normalize('NFKC').trim().toLowerCase().replace(/\s+/g, ' ');
}

function isProtectedTicket(item: {
  categoryId: string;
  protectedFiling?: boolean;
  sensitive?: boolean;
  identityHiding?: boolean;
}): boolean {
  return Boolean(
    item.protectedFiling
    || item.sensitive
    || item.identityHiding
    || isProtectedAllegationCategoryId(item.categoryId),
  );
}

function matchExactAsset(
  currentText: string,
  priorText: string,
): { matched: string | null; conflicting: boolean } {
  const currentAssets = extractAssetIdentifiers(currentText);
  const priorAssets = extractAssetIdentifiers(priorText);

  if (currentAssets.size === 0 || priorAssets.size === 0) {
    return { matched: null, conflicting: false };
  }

  let matched: string | null = null;
  let conflicting = false;

  for (const [assetType, curNums] of currentAssets) {
    const priorNums = priorAssets.get(assetType);
    if (!priorNums) continue;
    for (const num of curNums) {
      if (priorNums.has(num)) {
        matched = `${assetType} ${num}`;
      } else {
        conflicting = true;
      }
    }
  }

  return { matched, conflicting: !matched && conflicting };
}

function matchVerifiedSite(
  currentTicket: RecurrenceTicketInput,
  priorCandidate: RecurrencePriorCandidate,
): string | null {
  const curLandmark = (currentTicket.landmark ?? '').trim();
  const priorLandmark = (priorCandidate.landmark ?? '').trim();

  // Shared locality alone is NEVER sufficient; require a verified landmark/site token.
  const curSiteTokens = new Set([
    ...extractSiteTokens(`${curLandmark} ${currentTicket.description}`),
  ]);
  const priorSiteTokens = new Set([
    ...extractSiteTokens(`${priorLandmark} ${priorCandidate.description}`),
  ]);

  for (const site of curSiteTokens) {
    if (priorSiteTokens.has(site)) {
      return site;
    }
  }

  if (curLandmark && priorLandmark) {
    const curAlias = normalizeLocationAlias(curLandmark);
    const priorAlias = normalizeLocationAlias(priorLandmark);
    const localityNorm = normalizePlace(currentTicket.locality);
    if (
      curAlias
      && priorAlias
      && curAlias === priorAlias
      && curAlias !== localityNorm
      && curAlias.length >= 3
    ) {
      return curAlias;
    }
  }

  return null;
}

/**
 * P3-04: Detect possible recurring faults after a citizen-confirmed repair.
 * Pure, deterministic, read-only — NEVER auto-merges tickets or alters deadlines.
 */
export function detectPossibleRecurrence(
  currentTicket: RecurrenceTicketInput,
  priorCandidates: RecurrencePriorCandidate[],
  suppressedKeys: Set<string> = new Set(),
  now: Date | string = new Date(),
  windowDays: number = getRecurrenceWindowDays(),
): RecurrenceMatch[] {
  if (isProtectedTicket(currentTicket)) return [];

  const submittedMs = toMs(currentTicket.submittedAt);
  const nowMs = toMs(now) ?? Date.now();
  if (submittedMs === null || submittedMs > nowMs + 60_000) return [];

  const currentTaluka = normalizePlace(currentTicket.taluka);
  const currentLocality = normalizePlace(currentTicket.locality);
  const currentCombined = `${currentTicket.landmark ?? ''} ${currentTicket.description}`.trim();

  const matches: RecurrenceMatch[] = [];
  const seenPriorIncidents = new Set<string>();

  for (const prior of priorCandidates) {
    if (prior.grievanceId === currentTicket.id) continue;
    if (
      currentTicket.incidentId
      && prior.incidentId
      && currentTicket.incidentId === prior.incidentId
    ) {
      continue;
    }

    if (isProtectedTicket(prior)) continue;

    // Exclude unverified demo records and non-confirmed outcomes.
    if (prior.sourceKind === 'Demo') continue;
    if (prior.outcomeLabel !== 'Citizen-confirmed repair') continue;
    if (prior.reopened) continue;
    if (prior.status && prior.status.trim().toUpperCase() === 'REOPENED') continue;

    // Require compatible category and same department + taluka + locality.
    if (prior.categoryId !== currentTicket.categoryId) continue;
    if (prior.departmentId !== currentTicket.departmentId) continue;
    if (normalizePlace(prior.taluka) !== currentTaluka) continue;
    if (normalizePlace(prior.locality) !== currentLocality) continue;

    const closedMs = toMs(prior.closedAt);
    if (closedMs === null) continue;

    // Must be submitted AFTER the prior case was closed, within the recurrence window.
    if (submittedMs <= closedMs) continue;
    const daysSinceClosure = Math.floor((submittedMs - closedMs) / 86_400_000);
    if (daysSinceClosure > windowDays) continue;

    const pairKey = buildRecurrencePairKey(prior.grievanceId, currentTicket.id);
    if (suppressedKeys.has(pairKey)) continue;

    const priorCombined = `${prior.landmark ?? ''} ${prior.description}`.trim();
    const assetResult = matchExactAsset(currentCombined, priorCombined);

    // If both mention explicit asset IDs that conflict (e.g. Valve 1 vs Valve 2), do NOT link.
    if (assetResult.conflicting) continue;

    let matchType: RecurrenceMatchType | null = null;
    let matchedAssetOrSite: string | null = null;

    if (assetResult.matched) {
      matchType = 'ASSET_ID';
      matchedAssetOrSite = assetResult.matched;
    } else {
      const site = matchVerifiedSite(currentTicket, prior);
      if (site) {
        matchType = 'VERIFIED_SITE';
        matchedAssetOrSite = site;
      }
    }

    // Shared locality or semantic similarity alone is insufficient.
    if (!matchType || !matchedAssetOrSite) continue;

    const dedupeKey = prior.incidentId ? `inc:${prior.incidentId}` : `id:${prior.grievanceId}`;
    if (seenPriorIncidents.has(dedupeKey)) continue;
    seenPriorIncidents.add(dedupeKey);

    const closedDate = new Date(closedMs).toISOString().slice(0, 10);
    const reason = matchType === 'ASSET_ID'
      ? `Same asset identifier (${matchedAssetOrSite}) failed ${daysSinceClosure} day${daysSinceClosure === 1 ? '' : 's'} after citizen-confirmed repair.`
      : `Same verified site (${matchedAssetOrSite}) reported ${daysSinceClosure} day${daysSinceClosure === 1 ? '' : 's'} after citizen-confirmed repair.`;
    const explanation = `Possible recurrence of ${prior.grievanceId} (closed ${closedDate}, ${daysSinceClosure}d earlier) matching ${matchType === 'ASSET_ID' ? 'asset' : 'site'} "${matchedAssetOrSite}". Ticket keeps its own ID and SLA deadline.`;

    matches.push({
      pairKey,
      priorGrievanceId: prior.grievanceId,
      priorIncidentId: prior.incidentId ?? null,
      newGrievanceId: currentTicket.id,
      closedAt: new Date(closedMs).toISOString(),
      daysSinceClosure,
      matchType,
      matchedAssetOrSite,
      reason,
      explanation,
      outcomeLabel: 'Citizen-confirmed repair',
      ruleVersion: RECURRENCE_RULE_VERSION,
    });
  }

  matches.sort((a, b) =>
    Number(b.matchType === 'ASSET_ID') - Number(a.matchType === 'ASSET_ID')
    || a.daysSinceClosure - b.daysSinceClosure
    || a.priorGrievanceId.localeCompare(b.priorGrievanceId),
  );

  return matches;
}

/** Informational only: the longer memory lookback does not widen the alert window. */
export function describeRepairHistory(
  current: RecurrenceTicketInput,
  memory: {
    matches: MemoryEvidenceCard[];
    repairs: RecurrencePriorCandidate[];
    linkedReports: { id: string; submittedAt: Date }[];
    dismissedIds: Set<string>;
  },
): string {
  const place = [current.locality, current.taluka].filter(Boolean).join(', ');
  const ticket = { id: current.id, submittedAt: new Date(current.submittedAt) };
  const linked = [...memory.linkedReports].sort((a, b) =>
    a.submittedAt.getTime() - b.submittedAt.getTime() || a.id.localeCompare(b.id));
  const cite = (report: typeof ticket) =>
    `${report.id} (${report.submittedAt.toISOString().slice(0, 10)})`;
  const first = linked.length && linked[0].submittedAt < ticket.submittedAt ? linked[0] : ticket;
  const citations = [ticket, ...linked.slice(0, 2)].map(cite).join(', ');
  const cluster = linked.length
    ? `In ${place}, ${linked.length + 1} reports describe one incident: ${citations}${linked.length > 2 ? ', …' : ''}. They do not count as separate failures.`
    : '';

  // A late duplicate must not move the start of the incident past a repair.
  const [prior] = detectPossibleRecurrence(
    { ...current, submittedAt: first.submittedAt },
    memory.repairs.filter(r => !memory.dismissedIds.has(r.grievanceId)), new Set(), new Date(), 365,
  );
  if (!prior) {
    if (cluster) return cluster;
    const nearby = memory.matches.find(card =>
      card.source_kind === 'Operational'
      && normalizePlace(card.taluka) === normalizePlace(current.taluka)
      && normalizePlace(card.locality) === normalizePlace(current.locality)
      && !memory.dismissedIds.has(card.grievance_id),
    );
    if (nearby) {
      const reason = nearby.verified_fix
        ? 'The records do not establish a separate failure at the same site after that repair.'
        : nearby.outcome_label === 'Repair reported'
          ? 'An officer reported a repair, but the citizen has not confirmed it.'
          : 'The earlier case has no confirmed repair.';
      return `${cite(ticket)} and ${nearby.grievance_id} (${nearby.date}) both concern ${place}. ${reason} Similar reports alone do not establish recurrence.`;
    }
    return `For ${cite(first)} in ${place}, the records checked show no matching citizen-confirmed repair in the preceding year. Similar reports alone do not establish recurrence.`;
  }

  const concepts = extractCivicConcepts(current.description);
  const advice = concepts.has('pipe_burst') || /\bwater leak\w*\b/i.test(current.description)
    ? 'A damaged pipe or joint could explain the leak. Consider a preventive pressure test and inspection of nearby joints.'
    : concepts.has('pothole_road')
      ? 'Poor drainage could be weakening the road. Consider inspecting the drains and road base before resurfacing.'
      : 'An underlying fault may remain. Consider a preventive site inspection and review the earlier repair record.';
  const days = prior.daysSinceClosure;
  const gap = days === 0 ? 'less than a day' : `${days} day${days === 1 ? '' : 's'}`;
  const subject = cluster ? 'The first report came' : `${cite(first)} in ${place} came`;
  return [
    cluster,
    `${subject} ${gap} after a citizen-confirmed repair at ${prior.matchedAssetOrSite} (${prior.priorGrievanceId}, closed ${prior.closedAt.slice(0, 10)}).`,
    'This suggests a possible recurrence, but the cause is uncertain.',
    `For officer review: ${advice}`,
  ].filter(Boolean).join(' ');
}
