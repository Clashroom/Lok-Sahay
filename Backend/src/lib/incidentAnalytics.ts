import type { Grievance } from '@prisma/client';
import { prisma } from './db';
import { restricted } from './caseAccess';
import { workflowOf } from './portal';

export const HOTSPOT_RULE_VERSION = 'hotspot-v1' as const;
export const HOTSPOT_TIMEZONE = 'Asia/Kolkata' as const;
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const DAY_MS = 86_400_000;
const WINDOW_DAYS = 7;

export interface HotspotBucket {
  scopeKey: string;
  departmentId: string;
  categoryId: string;
  taluka: string;
  locality: string;
  reportCount: number;
  incidentCount: number;
  provisionalProposalCount: number;
  baselineWindows: [number, number, number, number];
  baselineMedian: number | null;
  deltaFromBaseline: number | null;
  ratioToBaseline: number | null;
  insufficientHistory: boolean;
  newActivity: boolean;
  spike: boolean;
  status: 'SPIKE' | 'NEW_ACTIVITY' | 'INSUFFICIENT_HISTORY' | 'NORMAL';
  ruleVersion: typeof HOTSPOT_RULE_VERSION;
  windowLabel: string;
  reasonCodes: string[];
}

export interface AnalyticsSummary {
  totalReports: number;
  totalIncidents: number;
  provisionalProposals: number;
  activeSpikes: number;
  confirmedRecurrences: number;
}

export interface HotspotAnalyticsReport {
  generatedAt: string;
  ruleVersion: typeof HOTSPOT_RULE_VERSION;
  timezone: typeof HOTSPOT_TIMEZONE;
  windowLabel: string;
  hotspots: HotspotBucket[];
  summary: AnalyticsSummary;
}

/**
 * Compute start of the Asia/Kolkata calendar day (00:00:00.000+05:30) as a UTC Date.
 */
export function startOfIstDay(date: Date): Date {
  const shifted = new Date(date.getTime() + IST_OFFSET_MS);
  const y = shifted.getUTCFullYear();
  const m = shifted.getUTCMonth();
  const d = shifted.getUTCDate();
  return new Date(Date.UTC(y, m, d, 0, 0, 0, 0) - IST_OFFSET_MS);
}

export function formatIstDate(date: Date): string {
  const shifted = new Date(date.getTime() + IST_OFFSET_MS);
  return shifted.toISOString().slice(0, 10);
}

export function median4(values: [number, number, number, number]): number {
  const sorted = [...values].sort((a, b) => a - b);
  return (sorted[1] + sorted[2]) / 2;
}

function normalizeLocality(value: string): string {
  return value.normalize('NFKC').trim().toLowerCase().replace(/\s+/g, ' ');
}

function isDemoOnly(row: Pick<Grievance, 'id' | 'workflow'>): boolean {
  const wf = workflowOf(row);
  return String(wf.data_origin ?? '').toUpperCase() === 'SYNTHETIC_DEMO' && row.id.startsWith('DEMO-');
}

export interface ComputeHotspotsInput {
  rows: Array<
    Pick<
      Grievance,
      | 'id'
      | 'categoryId'
      | 'departmentId'
      | 'taluka'
      | 'locality'
      | 'submittedAt'
      | 'incidentId'
      | 'sensitive'
      | 'identityHiding'
      | 'protectedFiling'
      | 'workflow'
    >
  >;
  confirmedIncidentIds?: Set<string>;
  provisionalProposalKeys?: Array<{ incidentKey: string; departmentId: string; categoryId: string; taluka: string; locality: string }>;
  confirmedRecurrences?: number;
  now?: Date;
  minHistoryDays?: number;
}

/**
 * Pure, fixed-clock-testable hotspot detection engine (P3-03).
 * - Excludes protected/ineligible/demo-only cases BEFORE aggregation.
 * - Counts confirmed incidents ONCE by their earliest eligible filing.
 * - Pending proposals are counted separately and NEVER trigger a spike.
 * - Uses Asia/Kolkata (+05:30) complete calendar day boundaries.
 */
export function computeHotspotAnalytics(input: ComputeHotspotsInput): HotspotAnalyticsReport {
  const now = input.now ?? new Date();
  const minHistoryDays = input.minHistoryDays ?? 35; // 7 current + 4 * 7 baseline days
  const todayStart = startOfIstDay(now);
  const currentEnd = todayStart; // Latest 7 COMPLETE IST calendar days
  const currentStart = new Date(currentEnd.getTime() - WINDOW_DAYS * DAY_MS);
  const baselineStarts = [1, 2, 3, 4].map(k => new Date(currentStart.getTime() - k * WINDOW_DAYS * DAY_MS));
  const earliestBaselineStart = baselineStarts[3];

  const windowLabel = `${formatIstDate(currentStart)} to ${formatIstDate(new Date(currentEnd.getTime() - 1))} (${HOTSPOT_TIMEZONE})`;

  const eligible = input.rows.filter(row => {
    if (restricted(row)) return false;
    const wf = workflowOf(row);
    if (wf.retrievalEligible === false) return false;
    if (isDemoOnly(row)) return false;
    return true;
  });

  // Determine whether the eligible dataset spans enough history for the 4 baseline windows.
  let earliestSeenMs = Number.POSITIVE_INFINITY;
  for (const row of eligible) {
    const t = row.submittedAt.getTime();
    if (t < earliestSeenMs) earliestSeenMs = t;
  }
  const hasFullHistory = Number.isFinite(earliestSeenMs) && (currentEnd.getTime() - earliestSeenMs) >= minHistoryDays * DAY_MS;

  const confirmedIds = input.confirmedIncidentIds ?? new Set<string>();

  interface BucketState {
    departmentId: string;
    categoryId: string;
    taluka: string;
    locality: string;
    currentReports: number;
    currentUnits: Set<string>;
    baselineUnits: [Set<string>, Set<string>, Set<string>, Set<string>];
    provisionalProposalCount: number;
  }

  const buckets = new Map<string, BucketState>();
  const getBucket = (dept: string, cat: string, taluka: string, locality: string) => {
    const normTaluka = taluka.trim();
    const normLocality = normalizeLocality(locality);
    const scopeKey = [dept, cat, normTaluka.toLowerCase(), normLocality].join('::');
    let state = buckets.get(scopeKey);
    if (!state) {
      state = {
        departmentId: dept,
        categoryId: cat,
        taluka: normTaluka,
        locality: locality.trim(),
        currentReports: 0,
        currentUnits: new Set<string>(),
        baselineUnits: [new Set(), new Set(), new Set(), new Set()],
        provisionalProposalCount: 0,
      };
      buckets.set(scopeKey, state);
    }
    return { scopeKey, state };
  };

  // Deduplicate confirmed incidents by their earliest eligible filing timestamp.
  const incidentEarliest = new Map<string, { time: number; dept: string; cat: string; taluka: string; locality: string }>();
  for (const row of eligible) {
    const t = row.submittedAt.getTime();
    if (row.incidentId && confirmedIds.has(row.incidentId)) {
      const prev = incidentEarliest.get(row.incidentId);
      if (!prev || t < prev.time) {
        incidentEarliest.set(row.incidentId, {
          time: t,
          dept: row.departmentId,
          cat: row.categoryId,
          taluka: row.taluka,
          locality: row.locality,
        });
      }
    }
  }

  let totalReports = 0;
  const totalIncidentUnits = new Set<string>();

  for (const row of eligible) {
    const t = row.submittedAt.getTime();
    const isConfirmedMember = !!(row.incidentId && confirmedIds.has(row.incidentId));
    const unitKey = isConfirmedMember ? `inc:${row.incidentId}` : `tkt:${row.id}`;
    const { state } = getBucket(row.departmentId, row.categoryId, row.taluka, row.locality);

    if (t >= currentStart.getTime() && t < currentEnd.getTime()) {
      state.currentReports++;
      totalReports++;
      // Confirmed incident unit only counts in the window of its earliest filing.
      if (!isConfirmedMember) {
        state.currentUnits.add(unitKey);
        totalIncidentUnits.add(unitKey);
      }
    }
  }

  // Assign each confirmed incident unit to exactly one window (its earliest filing).
  for (const [incidentId, meta] of incidentEarliest) {
    const { state } = getBucket(meta.dept, meta.cat, meta.taluka, meta.locality);
    const unitKey = `inc:${incidentId}`;
    const t = meta.time;
    if (t >= currentStart.getTime() && t < currentEnd.getTime()) {
      state.currentUnits.add(unitKey);
      totalIncidentUnits.add(unitKey);
    } else if (t >= earliestBaselineStart.getTime() && t < currentStart.getTime()) {
      for (let i = 0; i < 4; i++) {
        const wStart = baselineStarts[i].getTime();
        const wEnd = i === 0 ? currentStart.getTime() : baselineStarts[i - 1].getTime();
        if (t >= wStart && t < wEnd) {
          state.baselineUnits[i].add(unitKey);
          break;
        }
      }
    }
  }

  // Assign unlinked tickets into prior 4 baseline windows.
  for (const row of eligible) {
    if (row.incidentId && confirmedIds.has(row.incidentId)) continue;
    const t = row.submittedAt.getTime();
    if (t >= earliestBaselineStart.getTime() && t < currentStart.getTime()) {
      const { state } = getBucket(row.departmentId, row.categoryId, row.taluka, row.locality);
      for (let i = 0; i < 4; i++) {
        const wStart = baselineStarts[i].getTime();
        const wEnd = i === 0 ? currentStart.getTime() : baselineStarts[i - 1].getTime();
        if (t >= wStart && t < wEnd) {
          state.baselineUnits[i].add(`tkt:${row.id}`);
          break;
        }
      }
    }
  }

  // Provisional pending proposals are tracked separately and never trigger spikes.
  let provisionalProposals = 0;
  for (const proposal of input.provisionalProposalKeys ?? []) {
    const { state } = getBucket(proposal.departmentId, proposal.categoryId, proposal.taluka, proposal.locality);
    state.provisionalProposalCount++;
    provisionalProposals++;
  }

  const hotspots: HotspotBucket[] = [];
  let activeSpikes = 0;

  for (const [scopeKey, state] of buckets) {
    const incidentCount = state.currentUnits.size;
    if (incidentCount === 0 && state.currentReports === 0 && state.provisionalProposalCount === 0) continue;

    const baselineWindows: [number, number, number, number] = [
      state.baselineUnits[0].size,
      state.baselineUnits[1].size,
      state.baselineUnits[2].size,
      state.baselineUnits[3].size,
    ];
    const baselineMedian = hasFullHistory ? median4(baselineWindows) : null;
    const insufficientHistory = !hasFullHistory;
    const newActivity = hasFullHistory && baselineMedian === 0 && incidentCount >= 5;
    const spike =
      hasFullHistory &&
      baselineMedian !== null &&
      baselineMedian > 0 &&
      incidentCount >= 5 &&
      incidentCount >= 2 * baselineMedian &&
      incidentCount - baselineMedian >= 3;

    if (spike) activeSpikes++;

    const reasonCodes: string[] = [];
    let status: HotspotBucket['status'] = 'NORMAL';
    if (insufficientHistory) {
      status = 'INSUFFICIENT_HISTORY';
      reasonCodes.push('INSUFFICIENT_HISTORY');
    } else if (spike) {
      status = 'SPIKE';
      reasonCodes.push('INCIDENT_SPIKE', 'BASELINE_EXCEEDED_2X');
    } else if (newActivity) {
      status = 'NEW_ACTIVITY';
      reasonCodes.push('NEW_ACTIVITY_ZERO_BASELINE');
    }
    if (state.provisionalProposalCount > 0) reasonCodes.push('HAS_PROVISIONAL_PROPOSALS');

    const deltaFromBaseline = baselineMedian !== null ? Math.round((incidentCount - baselineMedian) * 100) / 100 : null;
    const ratioToBaseline =
      baselineMedian !== null && baselineMedian > 0
        ? Math.round((incidentCount / baselineMedian) * 100) / 100
        : null;

    hotspots.push({
      scopeKey,
      departmentId: state.departmentId,
      categoryId: state.categoryId,
      taluka: state.taluka,
      locality: state.locality,
      reportCount: state.currentReports,
      incidentCount,
      provisionalProposalCount: state.provisionalProposalCount,
      baselineWindows,
      baselineMedian,
      deltaFromBaseline,
      ratioToBaseline,
      insufficientHistory,
      newActivity,
      spike,
      status,
      ruleVersion: HOTSPOT_RULE_VERSION,
      windowLabel,
      reasonCodes,
    });
  }

  hotspots.sort(
    (a, b) =>
      Number(b.spike) - Number(a.spike) ||
      Number(b.newActivity) - Number(a.newActivity) ||
      b.incidentCount - a.incidentCount ||
      b.reportCount - a.reportCount ||
      a.scopeKey.localeCompare(b.scopeKey),
  );

  return {
    generatedAt: now.toISOString(),
    ruleVersion: HOTSPOT_RULE_VERSION,
    timezone: HOTSPOT_TIMEZONE,
    windowLabel,
    hotspots,
    summary: {
      totalReports,
      totalIncidents: totalIncidentUnits.size,
      provisionalProposals,
      activeSpikes,
      confirmedRecurrences: input.confirmedRecurrences ?? 0,
    },
  };
}

export async function loadScopedHotspotAnalytics(
  scopeWhere: Record<string, unknown>,
  now = new Date(),
): Promise<HotspotAnalyticsReport> {
  const rows = await prisma.grievance.findMany({
    where: scopeWhere,
    select: {
      id: true,
      categoryId: true,
      departmentId: true,
      taluka: true,
      locality: true,
      submittedAt: true,
      incidentId: true,
      sensitive: true,
      identityHiding: true,
      protectedFiling: true,
      workflow: true,
    },
  });

  const incidentIds = [...new Set(rows.flatMap(r => (r.incidentId ? [r.incidentId] : [])))];
  const confirmedIncidents = incidentIds.length
    ? await prisma.incident.findMany({
        where: { id: { in: incidentIds }, status: { in: ['CONFIRMED', 'RESOLVED'] } },
        select: { id: true },
      })
    : [];
  const confirmedIncidentIds = new Set(confirmedIncidents.map(i => i.id));

  const rowById = new Map(rows.map(r => [r.id, r]));
  const rawProposals = await prisma.incidentProposal.findMany({
    where: { state: 'PENDING' },
    select: { incidentKey: true, candidateIds: true },
  });
  const provisionalProposalKeys: Array<{ incidentKey: string; departmentId: string; categoryId: string; taluka: string; locality: string }> = [];
  for (const prop of rawProposals) {
    const ids = Array.isArray(prop.candidateIds)
      ? prop.candidateIds.filter((v): v is string => typeof v === 'string')
      : [];
    if (ids.length < 2 || !ids.every(id => rowById.has(id))) continue;
    const sample = rowById.get(ids[0])!;
    provisionalProposalKeys.push({
      incidentKey: prop.incidentKey,
      departmentId: sample.departmentId,
      categoryId: sample.categoryId,
      taluka: sample.taluka,
      locality: sample.locality,
    });
  }

  const confirmedRecurrences = await prisma.recurrenceDecision.count({
    where: { decision: 'CONFIRMED', newGrievanceId: { in: [...rowById.keys()] } },
  });

  return computeHotspotAnalytics({
    rows,
    confirmedIncidentIds,
    provisionalProposalKeys,
    confirmedRecurrences,
    now,
  });
}
