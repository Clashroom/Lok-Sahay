import type { Prisma } from '@prisma/client';
import { prisma } from './db';
import { readLandmark } from './dataProtection';
import { workflowOf } from './portal';
import { restricted } from './caseAccess';
import { deriveMemoryOutcome } from './caseAgents';
import { loadScopedHotspotAnalytics } from './incidentAnalytics';
import { SLA_RISK_RULE_VERSION, scoreSlaRisk } from './slaRisk';
import {
  RECURRENCE_RULE_VERSION,
  detectPossibleRecurrence,
  type RecurrencePriorCandidate,
} from './recurrence';

export type StaffAlertKind = 'EARLY_HIGH_RISK' | 'SLA_STAGE' | 'HOTSPOT' | 'POSSIBLE_RECURRENCE';
export type StaffAlertState = 'OPEN' | 'ACKNOWLEDGED' | 'CLEARED';
export type StaffAlertDeliveryState = 'QUEUED' | 'SENT' | 'DELIVERED' | 'FAILED';

export interface StaffAlertSyncSummary {
  opened: number;
  updated: number;
  cleared: number;
  unchanged: number;
  totalActive: number;
}

interface DesiredAlert {
  eventKey: string;
  kind: StaffAlertKind;
  departmentId: string;
  scopeKey: string;
  episodeId: string;
  ruleVersion: string;
  reasonCodes: string[];
  metadata: Prisma.InputJsonObject;
}

function episodeDate(now: Date): string {
  // Asia/Kolkata calendar date
  const shifted = new Date(now.getTime() + 5.5 * 60 * 60 * 1000);
  return shifted.toISOString().slice(0, 10);
}

/**
 * Compute narrative-free, PII-free desired StaffAlerts for all eligible open cases,
 * confirmed hotspot spikes, and confirmed-repair recurrences.
 */
async function collectDesiredAlerts(now: Date): Promise<DesiredAlert[]> {
  const desired: DesiredAlert[] = [];
  const todayKey = episodeDate(now);

  const openRows = await prisma.grievance.findMany({
    where: {
      status: { notIn: ['RESOLVED', 'CLOSED'] },
      routingLocked: false, escalationHold: null,
      protectedFiling: false,
      sensitive: false,
      identityHiding: false,
    },
    orderBy: [{ submittedAt: 'asc' }, { id: 'asc' }],
  });

  const eligibleOpen = openRows.filter(row => !restricted(row) && workflowOf(row).retrievalEligible !== false);
  const openIds = eligibleOpen.map(r => r.id);

  // Load meaningful work events for SLA risk scoring
  const eventRows = openIds.length
    ? await prisma.portalEvent.findMany({
        where: { kind: 'case', target: { in: openIds } },
        select: { target: true, action: true, timestamp: true },
        orderBy: { timestamp: 'asc' },
      })
    : [];
  const eventsByTicket = new Map<string, Array<{ action: string; createdAt: Date }>>();
  for (const ev of eventRows) {
    const list = eventsByTicket.get(ev.target) ?? [];
    list.push({ action: ev.action, createdAt: ev.timestamp });
    eventsByTicket.set(ev.target, list);
  }

  // 1. EARLY_HIGH_RISK alerts (strictly scoped by ticket ID + department, zero narrative/PII)
  for (const row of eligibleOpen) {
    const risk = scoreSlaRisk(
      {
        id: row.id,
        status: row.status,
        priority: row.priority,
        submittedAt: row.slaStartedAt ?? row.submittedAt,
        dueAt: row.dueAt,
        assignedTo: row.assignee,
      },
      eventsByTicket.get(row.id) ?? [],
      now,
    );
    if (risk.band === 'HIGH' && !risk.breached) {
      desired.push({
        eventKey: `EARLY_HIGH_RISK::${row.id}::${SLA_RISK_RULE_VERSION}`,
        kind: 'EARLY_HIGH_RISK',
        departmentId: row.departmentId,
        scopeKey: row.id,
        episodeId: `risk:${row.id}:${SLA_RISK_RULE_VERSION}`,
        ruleVersion: SLA_RISK_RULE_VERSION,
        reasonCodes: risk.reasonCodes,
        metadata: {
          grievanceId: row.id,
          categoryId: row.categoryId,
          score: risk.score,
          band: risk.band,
          officialPriority: risk.officialPriority,
          elapsedPct: risk.elapsedPct,
          remainingHours: risk.remainingHours,
          idleHours: risk.idleHours,
          suggestedAction: risk.suggestedAction,
          lastWorkAt: risk.lastWorkAt,
          dueAt: row.dueAt.toISOString(),
        },
      });
    }
  }

  // 2. HOTSPOT alerts (confirmed spikes only — never provisional proposals!)
  const departments = [...new Set(eligibleOpen.map(r => r.departmentId))];
  for (const deptId of departments) {
    const analytics = await loadScopedHotspotAnalytics(
      { departmentId: deptId, protectedFiling: false, sensitive: false, identityHiding: false, routingLocked: false, escalationHold: null },
      now,
    );
    for (const bucket of analytics.hotspots) {
      if (!bucket.spike) continue;
      desired.push({
        eventKey: `HOTSPOT::${bucket.scopeKey}::${todayKey}`,
        kind: 'HOTSPOT',
        departmentId: bucket.departmentId,
        scopeKey: bucket.scopeKey,
        episodeId: `hotspot:${bucket.scopeKey}:${todayKey}`,
        ruleVersion: bucket.ruleVersion,
        reasonCodes: bucket.reasonCodes,
        metadata: {
          categoryId: bucket.categoryId,
          taluka: bucket.taluka,
          locality: bucket.locality,
          reportCount: bucket.reportCount,
          incidentCount: bucket.incidentCount,
          provisionalProposalCount: bucket.provisionalProposalCount,
          baselineMedian: bucket.baselineMedian ?? 0,
          deltaFromBaseline: bucket.deltaFromBaseline ?? 0,
          ratioToBaseline: bucket.ratioToBaseline ?? 0,
          windowLabel: bucket.windowLabel,
        },
      });
    }
  }

  // 3. POSSIBLE_RECURRENCE alerts (eligible non-protected citizen-confirmed repairs only)
  const closedRows = await prisma.grievance.findMany({
    where: {
      status: 'CLOSED',
      protectedFiling: false,
      sensitive: false,
      identityHiding: false,
    },
    orderBy: [{ submittedAt: 'desc' }, { id: 'desc' }],
    take: 500,
  });

  const priorCandidates: RecurrencePriorCandidate[] = [];
  for (const row of closedRows) {
    if (restricted(row)) continue;
    const wf = workflowOf(row);
    if (wf.retrievalEligible === false) continue;
    const closure = wf.closure_feedback && typeof wf.closure_feedback === 'object'
      ? (wf.closure_feedback as { resolved?: boolean; timestamp?: string })
      : null;
    const outcome = deriveMemoryOutcome({
      status: row.status,
      resolutionText: String(wf.resolution_text ?? ''),
      resolutionActor: typeof wf.resolution_actor === 'string' ? wf.resolution_actor : null,
      closureResolved: typeof closure?.resolved === 'boolean' ? closure.resolved : null,
    });
    if (outcome.label !== 'Citizen-confirmed repair') continue;
    priorCandidates.push({
      grievanceId: row.id,
      incidentId: row.incidentId,
      categoryId: row.categoryId,
      departmentId: row.departmentId,
      taluka: row.taluka,
      locality: row.locality,
      landmark: readLandmark(row) ?? null,
      description: row.descriptionMasked,
      closedAt: closure?.timestamp ?? (typeof wf.resolution_date === 'string' ? wf.resolution_date : null),
      outcomeLabel: outcome.label,
      status: row.status,
      sourceKind: 'Operational',
      protectedFiling: row.protectedFiling,
      sensitive: row.sensitive,
      identityHiding: row.identityHiding,
      reopened: false,
    });
  }

  const dismissedDecisions = await prisma.recurrenceDecision.findMany({
    where: { decision: 'DISMISSED' },
    select: { pairKey: true },
  });
  const suppressedKeys = new Set(dismissedDecisions.map(d => d.pairKey));

  for (const row of eligibleOpen) {
    const matches = detectPossibleRecurrence(
      {
        id: row.id,
        incidentId: row.incidentId,
        categoryId: row.categoryId,
        departmentId: row.departmentId,
        taluka: row.taluka,
        locality: row.locality,
        landmark: readLandmark(row) ?? null,
        description: row.descriptionMasked,
        submittedAt: row.submittedAt,
        protectedFiling: row.protectedFiling,
        sensitive: row.sensitive,
        identityHiding: row.identityHiding,
        status: row.status,
      },
      priorCandidates,
      suppressedKeys,
      now,
    );
    for (const match of matches) {
      desired.push({
        eventKey: `POSSIBLE_RECURRENCE::${match.pairKey}`,
        kind: 'POSSIBLE_RECURRENCE',
        departmentId: row.departmentId,
        scopeKey: match.pairKey,
        episodeId: `recurrence:${match.pairKey}`,
        ruleVersion: RECURRENCE_RULE_VERSION,
        reasonCodes: ['POSSIBLE_RECURRENCE', match.matchType === 'ASSET_ID' ? 'EXACT_ASSET_MATCH' : 'VERIFIED_SITE_MATCH'],
        metadata: {
          priorGrievanceId: match.priorGrievanceId,
          newGrievanceId: match.newGrievanceId,
          categoryId: row.categoryId,
          daysSinceClosure: match.daysSinceClosure,
          matchType: match.matchType,
          matchedAssetOrSite: match.matchedAssetOrSite,
          outcomeLabel: match.outcomeLabel,
          closedAt: match.closedAt,
        },
      });
    }
  }

  return desired;
}

/**
 * Idempotently open/update/clear StaffAlerts by unique eventKey.
 * - Repeated runs produce ZERO duplicates.
 * - Preserves ACKNOWLEDGED state while condition stays active.
 * - Automatically clears alerts when the underlying condition recovers.
 * - Never alters any grievance status or deliveryState on ack/refresh.
 */
export async function syncStaffAlerts(now: Date = new Date()): Promise<StaffAlertSyncSummary> {
  const desired = await collectDesiredAlerts(now);
  const desiredByKey = new Map(desired.map(item => [item.eventKey, item]));
  const existing = await prisma.staffAlert.findMany({
    where: { kind: { in: ['EARLY_HIGH_RISK', 'HOTSPOT', 'POSSIBLE_RECURRENCE'] } },
  });
  const existingByKey = new Map(existing.map(row => [row.eventKey, row]));

  let opened = 0;
  let updated = 0;
  let cleared = 0;
  let unchanged = 0;

  for (const item of desired) {
    const current = existingByKey.get(item.eventKey);
    if (!current) {
      await prisma.staffAlert.create({
        data: {
          eventKey: item.eventKey,
          kind: item.kind,
          departmentId: item.departmentId,
          scopeKey: item.scopeKey,
          episodeId: item.episodeId,
          ruleVersion: item.ruleVersion,
          state: 'OPEN',
          deliveryState: 'QUEUED',
          reasonCodes: item.reasonCodes,
          metadata: item.metadata,
          openedAt: now,
        },
      });
      opened++;
    } else if (current.state === 'CLEARED') {
      await prisma.staffAlert.update({
        where: { id: current.id },
        data: {
          state: 'OPEN',
          clearedAt: null,
          reasonCodes: item.reasonCodes,
          metadata: item.metadata,
        },
      });
      updated++;
    } else {
      const reasonsChanged = JSON.stringify(current.reasonCodes) !== JSON.stringify(item.reasonCodes);
      const metaChanged = JSON.stringify(current.metadata) !== JSON.stringify(item.metadata);
      if (reasonsChanged || metaChanged) {
        await prisma.staffAlert.update({
          where: { id: current.id },
          data: {
            reasonCodes: item.reasonCodes,
            metadata: item.metadata,
          },
        });
        updated++;
      } else {
        unchanged++;
      }
    }
  }

  // Clear previously active alerts whose condition has recovered.
  for (const row of existing) {
    if (row.state !== 'CLEARED' && !desiredByKey.has(row.eventKey)) {
      await prisma.staffAlert.update({
        where: { id: row.id },
        data: { state: 'CLEARED', clearedAt: now },
      });
      cleared++;
    }
  }

  return {
    opened,
    updated,
    cleared,
    unchanged,
    totalActive: desired.length,
  };
}
