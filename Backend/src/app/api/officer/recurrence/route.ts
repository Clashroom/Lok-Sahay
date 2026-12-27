import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { restricted, staffCaseScope } from '@/lib/caseAccess';
import { deriveMemoryOutcome } from '@/lib/caseAgents';
import { readLandmark } from '@/lib/dataProtection';
import { prisma } from '@/lib/db';
import { failure, recordEvent, session, workflowOf } from '@/lib/portal';
import {
  buildRecurrencePairKey,
  detectPossibleRecurrence,
  type RecurrencePriorCandidate,
} from '@/lib/recurrence';

const decisionSchema = z
  .object({
    priorGrievanceId: z.string().trim().min(1).max(64),
    newGrievanceId: z.string().trim().min(1).max(64),
    decision: z.enum(['CONFIRMED', 'DISMISSED', 'INSPECTION_REQUESTED']),
    reason: z.string().trim().max(500).optional(),
  })
  .strict();

/**
 * P3-04: Possible recurrence detection & officer decision persistence.
 * - Requires citizen-confirmed closure on an authorized, non-protected prior case.
 * - Dismissed pairs remain suppressed in future queries.
 */
export async function GET(request: NextRequest) {
  const user = await session(request);
  if (!user || user.role === 'citizen') return failure('Staff session required', 403);
  const id = request.nextUrl.searchParams.get('id')?.trim();
  if (!id) return failure('Ticket ID required', 400);

  try {
    const scope = await staffCaseScope(prisma, user);
    if (!scope) return failure('Staff session required', 403);
    const current = await prisma.grievance.findFirst({ where: { id, ...scope.where } });
    if (!current) return failure('Ticket not found', 404);
    if (restricted(current)) {
      return NextResponse.json({
        data: { matches: [], decisions: [], restricted: true },
      });
    }

    const closedPriors = await prisma.grievance.findMany({
      where: {
        ...scope.where,
        id: { not: current.id },
        status: 'CLOSED',
        categoryId: current.categoryId,
        departmentId: current.departmentId,
        protectedFiling: false,
        sensitive: false,
        identityHiding: false,
      },
      orderBy: [{ submittedAt: 'desc' }, { id: 'desc' }],
      take: 200,
    });

    const candidates: RecurrencePriorCandidate[] = [];
    for (const row of closedPriors) {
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
      candidates.push({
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

    const savedDecisions = await prisma.recurrenceDecision.findMany({
      where: { newGrievanceId: current.id },
    });
    const suppressedKeys = new Set(
      savedDecisions.filter(d => d.decision === 'DISMISSED').map(d => d.pairKey),
    );
    const decisionByPair = new Map(savedDecisions.map(d => [d.pairKey, d]));

    const rawMatches = detectPossibleRecurrence(
      {
        id: current.id,
        incidentId: current.incidentId,
        categoryId: current.categoryId,
        departmentId: current.departmentId,
        taluka: current.taluka,
        locality: current.locality,
        landmark: readLandmark(current) ?? null,
        description: current.descriptionMasked,
        submittedAt: current.submittedAt,
        protectedFiling: current.protectedFiling,
        sensitive: current.sensitive,
        identityHiding: current.identityHiding,
        status: current.status,
      },
      candidates,
      suppressedKeys,
    );

    const matches = rawMatches.map(match => {
      const existing = decisionByPair.get(match.pairKey);
      return {
        ...match,
        decision: existing?.decision ?? null,
        decisionReason: existing?.reason ?? null,
        decidedBy: existing?.decidedBy ?? null,
        decidedAt: existing?.decidedAt?.toISOString() ?? null,
      };
    });

    return NextResponse.json(
      {
        data: {
          matches,
          decisions: savedDecisions.map(d => ({
            pairKey: d.pairKey,
            priorGrievanceId: d.priorGrievanceId,
            newGrievanceId: d.newGrievanceId,
            decision: d.decision,
            reason: d.reason,
            decidedBy: d.decidedBy,
            decidedAt: d.decidedAt.toISOString(),
          })),
        },
      },
      { headers: { 'Cache-Control': 'private, no-store' } },
    );
  } catch {
    return failure('Could not load recurrence analysis');
  }
}

export async function PATCH(request: NextRequest) {
  const user = await session(request);
  if (!user || user.role === 'citizen') return failure('Staff session required', 403);
  const body = await request.json().catch(() => null);
  const parsed = decisionSchema.safeParse(body);
  if (!parsed.success) return failure('Invalid recurrence decision', 400);

  const { priorGrievanceId, newGrievanceId, decision, reason } = parsed.data;
  if (priorGrievanceId === newGrievanceId) return failure('Tickets must be distinct', 400);

  try {
    const scope = await staffCaseScope(prisma, user);
    if (!scope) return failure('Staff session required', 403);
    const [priorRow, newRow] = await Promise.all([
      prisma.grievance.findFirst({ where: { id: priorGrievanceId, ...scope.where }, select: { id: true } }),
      prisma.grievance.findFirst({ where: { id: newGrievanceId, ...scope.where }, select: { id: true } }),
    ]);
    if (!priorRow || !newRow) return failure('Ticket not found', 404);

    const pairKey = buildRecurrencePairKey(priorGrievanceId, newGrievanceId);
    const now = new Date();
    const saved = await prisma.$transaction(async tx => {
      const row = await tx.recurrenceDecision.upsert({
        where: { pairKey },
        create: {
          pairKey,
          priorGrievanceId,
          newGrievanceId,
          decision,
          reason: reason ?? null,
          decidedBy: user.id,
          decidedAt: now,
        },
        update: {
          decision,
          reason: reason ?? null,
          decidedBy: user.id,
          decidedAt: now,
        },
      });
      await recordEvent(
        tx,
        user.id,
        user.role,
        `RECURRENCE_${decision}`,
        newGrievanceId,
        `pair=${pairKey} decision=${decision}`,
        'case',
      );
      if (decision === 'DISMISSED') {
        await tx.staffAlert.updateMany({
          where: { eventKey: `POSSIBLE_RECURRENCE::${pairKey}`, state: { not: 'CLEARED' } },
          data: { state: 'CLEARED', clearedAt: now },
        });
      }
      return row;
    });

    return NextResponse.json({
      data: {
        decision: {
          pairKey: saved.pairKey,
          priorGrievanceId: saved.priorGrievanceId,
          newGrievanceId: saved.newGrievanceId,
          decision: saved.decision,
          reason: saved.reason,
          decidedBy: saved.decidedBy,
          decidedAt: saved.decidedAt.toISOString(),
        },
      },
    });
  } catch {
    return failure('Could not save recurrence decision');
  }
}
