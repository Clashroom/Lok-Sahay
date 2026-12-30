import { prisma } from './db';
import { computeHotspotAnalytics } from './incidentAnalytics';

export type PublicAlertSeverity = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
export type PublicAlertStatus = 'ACTIVE' | 'RESOLVED';

export interface PublicCivicAlertDTO {
  id: string;
  title: string;
  description: string;
  locality: string;
  department: string;
  severity: PublicAlertSeverity;
  status: PublicAlertStatus;
  publishedAt: string;
  updatedAt: string;
  expiresAt: string | null;
  expectedRestorationAt: string | null;
}

export interface PublicCivicHotspotDTO {
  rank: number;
  locality: string;
  incidentCount: number;
}

export interface PublicCivicPulsePayload {
  alerts: PublicCivicAlertDTO[];
  hotspots: PublicCivicHotspotDTO[];
  reportingWindowDays: 7;
  updatedAt: string;
}

const SEVERITY_ORDER: Record<string, number> = {
  CRITICAL: 0,
  HIGH: 1,
  MEDIUM: 2,
  LOW: 3,
};

const CACHE_TTL_MS = 30_000;
const REPORTING_WINDOW_DAYS = 7;

let cachedPayload: { value: PublicCivicPulsePayload; expiresAt: number } | null = null;

function sanitizeLocalityLabel(raw: string): string | null {
  const cleaned = raw.normalize('NFKC').trim().replace(/\s+/g, ' ');
  if (!cleaned || cleaned.length < 2) return null;
  // Never emit placeholder/masked tokens or bare punctuation as public geographic labels.
  if (cleaned.includes('[') || cleaned.includes(']') || /^[*\-_#]+$/.test(cleaned)) return null;
  return cleaned;
}

function isDemoRecordId(id: string): boolean {
  return /^(DEMO|GRV-DEMO|GRV-SEWER-CCID)/i.test(id);
}

function normalizeSeverity(raw: string): PublicAlertSeverity {
  const upper = raw.toUpperCase();
  if (upper === 'CRITICAL' || upper === 'HIGH' || upper === 'MEDIUM' || upper === 'LOW') {
    return upper;
  }
  return 'MEDIUM';
}

function getHotspotThreshold(): number {
  const parsed = Number(process.env.CIVIC_PULSE_MIN_HOTSPOT ?? '3');
  return Number.isFinite(parsed) && parsed >= 1 ? Math.floor(parsed) : 3;
}

export function clearCivicPulseCache(): void {
  cachedPayload = null;
}

/**
 * Pure aggregation helper: rolls eligible incidentAnalytics buckets into
 * privacy-safe public locality rankings (top 3, distinct confirmed incidents,
 * no grievance IDs, no personal addresses, no provisional proposals).
 */
export function buildPublicHotspots(
  buckets: Array<{ locality: string; incidentCount: number }>,
  minThreshold = 3,
): PublicCivicHotspotDTO[] {
  const byLocality = new Map<string, { label: string; count: number }>();

  for (const bucket of buckets) {
    if (bucket.incidentCount <= 0) continue;
    const label = sanitizeLocalityLabel(bucket.locality);
    if (!label) continue;
    const key = label.toLowerCase();
    const prev = byLocality.get(key);
    if (prev) {
      prev.count += bucket.incidentCount;
    } else {
      byLocality.set(key, { label, count: bucket.incidentCount });
    }
  }

  return [...byLocality.values()]
    .filter((entry) => entry.count >= minThreshold)
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
    .slice(0, 3)
    .map((entry, idx) => ({
      rank: idx + 1,
      locality: entry.label,
      incidentCount: entry.count,
    }));
}

/**
 * Loads approved, non-expired public advisories and privacy-safe 7-day hotspot
 * aggregates for the homepage Civic Alerts & Hotspots panel.
 */
export async function getPublicCivicPulse(options?: {
  now?: Date;
  bypassCache?: boolean;
}): Promise<PublicCivicPulsePayload> {
  const now = options?.now ?? new Date();
  if (!options?.bypassCache && cachedPayload && cachedPayload.expiresAt > now.getTime()) {
    return cachedPayload.value;
  }

  // 1. Approved, active, non-expired public advisories only (never unapproved/AI-only drafts).
  const rawAlerts = await prisma.publicAdvisory.findMany({
    where: {
      status: 'ACTIVE',
      approvedBy: { not: null },
      publishedAt: { not: null, lte: now },
      OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
    },
    select: {
      id: true,
      title: true,
      description: true,
      locality: true,
      department: true,
      severity: true,
      status: true,
      publishedAt: true,
      updatedAt: true,
      expiresAt: true,
      expectedRestorationAt: true,
    },
  });

  const alerts: PublicCivicAlertDTO[] = rawAlerts
    .sort((a, b) => {
      const sevDiff = (SEVERITY_ORDER[a.severity.toUpperCase()] ?? 9) - (SEVERITY_ORDER[b.severity.toUpperCase()] ?? 9);
      if (sevDiff !== 0) return sevDiff;
      const pubDiff = (b.publishedAt?.getTime() ?? 0) - (a.publishedAt?.getTime() ?? 0);
      if (pubDiff !== 0) return pubDiff;
      return b.updatedAt.getTime() - a.updatedAt.getTime();
    })
    .map((a) => ({
      id: a.id,
      title: a.title,
      description: a.description,
      locality: a.locality,
      department: a.department,
      severity: normalizeSeverity(a.severity),
      status: 'ACTIVE',
      publishedAt: (a.publishedAt ?? a.updatedAt).toISOString(),
      updatedAt: a.updatedAt.toISOString(),
      expiresAt: a.expiresAt?.toISOString() ?? null,
      expectedRestorationAt: a.expectedRestorationAt?.toISOString() ?? null,
    }));

  // 2. Public hotspot aggregates reusing computeHotspotAnalytics (7 completed IST days).
  const rows = await prisma.grievance.findMany({
    where: {
      protectedFiling: false,
      sensitive: false,
      identityHiding: false,
    },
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

  const nonDemoRows = rows.filter((row) => !isDemoRecordId(row.id));

  const incidentIds = [...new Set(nonDemoRows.flatMap((r) => (r.incidentId ? [r.incidentId] : [])))];
  const confirmedIncidents = incidentIds.length
    ? await prisma.incident.findMany({
        where: { id: { in: incidentIds }, status: { in: ['CONFIRMED', 'RESOLVED'] } },
        select: { id: true },
      })
    : [];
  const confirmedIncidentIds = new Set(confirmedIncidents.map((i) => i.id));

  // Pending proposals are explicitly excluded so unconfirmed duplicates never inflate counts.
  const analytics = computeHotspotAnalytics({
    rows: nonDemoRows,
    confirmedIncidentIds,
    provisionalProposalKeys: [],
    now,
  });

  const hotspots = buildPublicHotspots(analytics.hotspots, getHotspotThreshold());

  const value: PublicCivicPulsePayload = {
    alerts,
    hotspots,
    reportingWindowDays: REPORTING_WINDOW_DAYS,
    updatedAt: now.toISOString(),
  };

  if (!options?.bypassCache) {
    cachedPayload = { value, expiresAt: now.getTime() + CACHE_TTL_MS };
  }
  return value;
}
