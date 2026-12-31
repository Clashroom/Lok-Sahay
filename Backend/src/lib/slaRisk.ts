import type { RainForecast } from './rainForecast';

export const SLA_RISK_RULE_VERSION = 'sla-risk-v2';

export type SlaRiskBand = 'NONE' | 'LOW' | 'WATCH' | 'HIGH' | 'BREACHED';

export type SlaRiskReasonCode =
  | 'RESOLVED_OR_CLOSED'
  | 'INVALID_SLA_INTERVAL'
  | 'SLA_BREACHED'
  | 'RAIN_FLOOD_RISK'
  | 'ELAPSED_50_TO_80_PCT'
  | 'ELAPSED_80_TO_100_PCT'
  | 'UNASSIGNED_AFTER_25PCT'
  | 'NO_PROGRESS_25PCT'
  | 'REOPENED';

export interface SlaRiskTicketInput {
  id: string;
  status: string;
  priority: string;
  submittedAt: Date | string;
  dueAt: Date | string | null | undefined;
  assignedTo?: string | null;
  rain?: RainForecast | null;
}

export interface SlaRiskEventInput {
  action: string;
  createdAt: Date | string;
}

export interface SlaRiskResult {
  rain?: RainForecast | null;
  ruleVersion: typeof SLA_RISK_RULE_VERSION;
  score: number;
  band: SlaRiskBand;
  breached: boolean;
  invalidInterval: boolean;
  officialPriority: string;
  elapsedPct: number | null;
  remainingHours: number | null;
  idleHours: number | null;
  lastWorkAt: string | null;
  reasonCodes: SlaRiskReasonCode[];
  reasons: string[];
  suggestedAction: string;
  explanation: string;
}

export interface IncidentSlaRiskSummary {
  earliestDueDate: string | null;
  highestRiskBand: SlaRiskBand;
  highestRiskScore: number;
  breachedCount: number;
  highRiskCount: number;
  openCount: number;
  ruleVersion: typeof SLA_RISK_RULE_VERSION;
}

const MEANINGFUL_WORK_EVENTS = new Set([
  'ASSIGNED',
  'INSPECTED',
  'PROGRESS_UPDATE',
  'REOPENED',
  'APPROVE_ROUTING',
  'REASSIGN_DEPT',
  'OVERRIDE_CLASSIFICATION',
  'NOTE_ADDED',
  'EVIDENCE_UPLOADED',
]);

const BAND_RANK: Record<SlaRiskBand, number> = {
  NONE: 0,
  LOW: 1,
  WATCH: 2,
  HIGH: 3,
  BREACHED: 4,
};

function toMs(value: Date | string | null | undefined): number | null {
  if (value === null || value === undefined) return null;
  const ms = value instanceof Date ? value.getTime() : Date.parse(value);
  return Number.isFinite(ms) ? ms : null;
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function isMeaningfulWorkEvent(action: string): boolean {
  const normalized = action.trim().toUpperCase();
  if (!normalized || normalized.startsWith('SLA_')) return false;
  return MEANINGFUL_WORK_EVENTS.has(normalized);
}

/**
 * Pure, fixed-clock-testable rule-based SLA risk scorer (P3-02).
 * Does NOT estimate statistical probability and NEVER downgrades officialPriority.
 */
export function scoreSlaRisk(
  ticket: SlaRiskTicketInput,
  events: SlaRiskEventInput[],
  now: Date | string = new Date(),
): SlaRiskResult {
  const status = ticket.status.trim().toUpperCase();
  const officialPriority = ticket.priority.trim().toUpperCase();

  if (status === 'RESOLVED' || status === 'CLOSED') {
    return {
      ruleVersion: SLA_RISK_RULE_VERSION,
      score: 0,
      band: 'NONE',
      breached: false,
      invalidInterval: false,
      officialPriority,
      elapsedPct: null,
      remainingHours: null,
      idleHours: null,
      lastWorkAt: null,
      reasonCodes: ['RESOLVED_OR_CLOSED'],
      reasons: ['Ticket is already resolved or closed.'],
      suggestedAction: 'No further SLA action required.',
      explanation: `${officialPriority} priority · Resolved or closed; active delay risk scoring skipped.`,
    };
  }

  const submittedMs = toMs(ticket.submittedAt);
  const dueMs = toMs(ticket.dueAt);
  const nowMs = toMs(now) ?? Date.now();

  if (submittedMs === null || dueMs === null || dueMs <= submittedMs) {
    return {
      ruleVersion: SLA_RISK_RULE_VERSION,
      score: 0,
      band: 'HIGH',
      breached: false,
      invalidInterval: true,
      officialPriority,
      elapsedPct: null,
      remainingHours: null,
      idleHours: null,
      lastWorkAt: null,
      reasonCodes: ['INVALID_SLA_INTERVAL'],
      reasons: ['SLA interval is missing or invalid (due date must be after submission date).'],
      suggestedAction: 'Verify category SLA deadline and record a corrected due date.',
      explanation: `${officialPriority} priority · Invalid or missing SLA interval; flagged for manual review.`,
    };
  }

  const totalDurationMs = dueMs - submittedMs;
  const elapsedMs = Math.max(0, nowMs - submittedMs);
  const remainingMs = dueMs - nowMs;
  const elapsedPct = round1((elapsedMs / totalDurationMs) * 100);
  const remainingHours = round1(remainingMs / 3_600_000);
  const elapsedHours = round1(elapsedMs / 3_600_000);
  const totalHours = round1(totalDurationMs / 3_600_000);

  let latestWorkMs = submittedMs;
  for (const event of events) {
    if (!isMeaningfulWorkEvent(event.action)) continue;
    const evMs = toMs(event.createdAt);
    if (evMs === null || evMs > nowMs) continue;
    if (evMs > latestWorkMs) latestWorkMs = evMs;
  }

  const idleMs = Math.max(0, nowMs - latestWorkMs);
  const idleHours = round1(idleMs / 3_600_000);
  const elapsedFraction = elapsedMs / totalDurationMs;
  const idleFraction = idleMs / totalDurationMs;
  const unassigned = !ticket.assignedTo || !ticket.assignedTo.trim();

  let score = 0;
  const reasonCodes: SlaRiskReasonCode[] = [];
  const reasons: string[] = [];

  // Choose exactly ONE elapsed-time band.
  if (elapsedFraction >= 0.8 && elapsedFraction < 1) {
    score += 45;
    reasonCodes.push('ELAPSED_80_TO_100_PCT');
    reasons.push(`${elapsedPct}% of SLA consumed (${elapsedHours}h of ${totalHours}h)`);
  } else if (elapsedFraction >= 0.5 && elapsedFraction < 0.8) {
    score += 25;
    reasonCodes.push('ELAPSED_50_TO_80_PCT');
    reasons.push(`${elapsedPct}% of SLA consumed (${elapsedHours}h of ${totalHours}h)`);
  }

  // Applicable stall modifiers.
  if (unassigned && elapsedFraction >= 0.25) {
    score += 25;
    reasonCodes.push('UNASSIGNED_AFTER_25PCT');
    reasons.push(`No officer assigned after ${elapsedHours}h`);
  }

  if (idleFraction >= 0.25) {
    score += 20;
    reasonCodes.push('NO_PROGRESS_25PCT');
    reasons.push(`No meaningful progress for ${idleHours}h`);
  }

  if (status === 'REOPENED') {
    score += 10;
    reasonCodes.push('REOPENED');
    reasons.push('Case was reopened by citizen');
  }

  if (ticket.rain?.urgent) {
    score = Math.min(100, score + 45);
    reasonCodes.push('RAIN_FLOOD_RISK');
    reasons.push(`Flood risk: Open-Meteo forecasts ${ticket.rain.totalMm} mm over six hours (peak ${ticket.rain.peakMm} mm/h)`);
  }

  const breached = nowMs >= dueMs;
  if (breached) {
    reasonCodes.unshift('SLA_BREACHED');
    reasons.unshift(`SLA breached (${Math.abs(remainingHours)}h overdue)`);
  }

  const band: SlaRiskBand = breached
    ? 'BREACHED'
    : score >= 45
      ? 'HIGH'
      : score >= 25
        ? 'WATCH'
        : 'LOW';

  const suggestedAction = breached
    ? 'Escalate immediately, assign a duty officer, and log a concrete repair update.'
    : ticket.rain?.urgent
      ? 'Dispatch a crew now to inspect the site, reduce flood risk and report progress.'
      : unassigned && elapsedFraction >= 0.25
        ? 'Assign a duty officer immediately.'
        : status === 'REOPENED'
          ? 'Inspect the reopened issue and record corrective repair action.'
          : idleFraction >= 0.25
            ? 'Record a field inspection or progress update.'
            : band === 'HIGH' || band === 'WATCH'
              ? 'Prioritize repair completion before the SLA deadline.'
              : 'Continue tracking against the scheduled SLA deadline.';

  const reasonSummary = reasons.length > 0 ? reasons.join('. ') + '.' : 'On track within SLA.';
  const timingSummary = breached
    ? `The ${totalHours}-hour deadline passed ${Math.abs(remainingHours)} hours ago.`
    : `The ${totalHours}-hour deadline is ${remainingHours} hours away.`;
  const explanation = `${officialPriority} priority · ${band} risk (score ${score}). ${reasonSummary} ${timingSummary} ${suggestedAction}`;

  return {
    rain: ticket.rain,
    ruleVersion: SLA_RISK_RULE_VERSION,
    score,
    band,
    breached,
    invalidInterval: false,
    officialPriority,
    elapsedPct,
    remainingHours,
    idleHours,
    lastWorkAt: new Date(latestWorkMs).toISOString(),
    reasonCodes,
    reasons,
    suggestedAction,
    explanation,
  };
}

export function summarizeIncidentSlaRisk(
  members: Array<{ dueAt: Date | string | null | undefined; risk: SlaRiskResult }>,
): IncidentSlaRiskSummary {
  let earliestDueMs: number | null = null;
  let highestRiskBand: SlaRiskBand = 'NONE';
  let highestRiskScore = 0;
  let breachedCount = 0;
  let highRiskCount = 0;
  let openCount = 0;

  for (const member of members) {
    if (member.risk.band === 'NONE') continue;
    openCount++;

    const dueMs = toMs(member.dueAt);
    if (dueMs !== null && (earliestDueMs === null || dueMs < earliestDueMs)) {
      earliestDueMs = dueMs;
    }
    if (BAND_RANK[member.risk.band] > BAND_RANK[highestRiskBand]) {
      highestRiskBand = member.risk.band;
    }
    if (member.risk.score > highestRiskScore) {
      highestRiskScore = member.risk.score;
    }
    if (member.risk.breached) breachedCount++;
    if (member.risk.band === 'HIGH' || member.risk.band === 'BREACHED') highRiskCount++;
  }

  return {
    earliestDueDate: earliestDueMs !== null ? new Date(earliestDueMs).toISOString() : null,
    highestRiskBand,
    highestRiskScore,
    breachedCount,
    highRiskCount,
    openCount,
    ruleVersion: SLA_RISK_RULE_VERSION,
  };
}
