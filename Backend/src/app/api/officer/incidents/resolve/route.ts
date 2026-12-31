import { resolutionProblem } from '@/lib/policyEvidence';
import { createHash } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/db';
import { restricted, staffCaseScope } from '@/lib/caseAccess';
import { maskFields } from '@/lib/intakeSafety';
import { failure, recordEvent, session, workflowOf } from '@/lib/portal';
import { encryptWorkflow } from '@/lib/protectedWorkflow';
import { initialDelivery } from '@/lib/webhooks';
import { enqueueIndexJob, grievanceContentRevision } from '@/lib/vectorStore';

const resolveSchema = z.object({
  incidentId: z.string().trim().min(1).max(128),
  expectedRevision: z.number().int().min(1),
  requestId: z.string().trim().min(1).max(128),
  resolutionText: z.string().trim().min(1).max(5000),
}).strict();

function sha256(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

/**
 * P2-07: Explicit confirmed-incident resolution.
 * - Never trusts a browser-supplied list of member ticket IDs.
 * - Screens resolutionText BEFORE opening the DB transaction (503 PRIVACY_SERVICE_UNAVAILABLE on outage).
 * - Guarantees idempotent replay for identical requestId+payloadHash, and 409 conflict on reuse with different payload.
 * - Rejects stale/unconfirmed revisions or ineligible/changed members with HTTP 409 and ZERO partial writes.
 * - Transitions members strictly to RESOLVED (never CLOSED); citizen confirm/reopen stays individual.
 */
export async function POST(request: NextRequest) {
  const user = await session(request);
  if (!user || user.role === 'citizen') return failure('Staff session required', 403);

  const rawBody = await request.json().catch(() => null);
  const parsed = resolveSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: { code: 'VALIDATION_ERROR', message: 'incidentId, expectedRevision, requestId and resolutionText are required.' } },
      { status: 400 },
    );
  }

  const input = parsed.data;
  const screened = await maskFields([input.resolutionText]);
  if (screened.unavailable) {
    return NextResponse.json(
      {
        error: {
          code: 'PRIVACY_SERVICE_UNAVAILABLE',
          message: 'We could not check your complaint for personal details. Your complaint has not been filed. Please retry.',
          retryable: true,
        },
      },
      { status: 503, headers: { 'Cache-Control': 'no-store' } },
    );
  }

  const maskedResolution = screened.fields[0].trim();
  if (!maskedResolution) return failure('Resolution note cannot be empty after privacy screening.', 400);

  const payloadHash = sha256(JSON.stringify({
    incidentId: input.incidentId,
    expectedRevision: input.expectedRevision,
    resolutionText: maskedResolution,
  }));

  try {
    return await prisma.$transaction(async tx => {
      await tx.$executeRaw`LOCK TABLE "grievances" IN SHARE ROW EXCLUSIVE MODE`;
      const scope = await staffCaseScope(tx, user);
      if (!scope) return failure('Staff session required', 403);

      // Idempotency check BEFORE revision check so a retry of an already-committed request
      // returns the stored result with zero extra updates/events/notifications.
      const priorAction = await tx.incidentAction.findUnique({ where: { requestId: input.requestId } });
      if (priorAction) {
        if (
          priorAction.incidentId === input.incidentId &&
          priorAction.payloadHash === payloadHash &&
          priorAction.actor === user.id
        ) {
          const stored = (priorAction.result ?? {}) as Record<string, unknown>;
          return NextResponse.json(
            { data: { ...stored, idempotentReplay: true } },
            { status: 200, headers: { 'Cache-Control': 'no-store' } },
          );
        }
        return NextResponse.json(
          { error: { code: 'REQUEST_ID_CONFLICT', message: 'This request ID was already used with different details.' } },
          { status: 409 },
        );
      }

      const incident = await tx.incident.findUnique({ where: { id: input.incidentId } });
      if (!incident) return failure('Incident not found', 404);

      if (!scope.reviewer && user.role !== 'admin' && incident.departmentId !== user.department_id) {
        return failure('Incident not found', 404);
      }

      if (incident.status !== 'CONFIRMED' || incident.confirmedRevision === null) {
        return NextResponse.json(
          { error: { code: 'INCIDENT_NOT_CONFIRMED', message: 'Confirm exact incident membership before resolving.' } },
          { status: 409 },
        );
      }

      if (
        incident.membershipRevision !== input.expectedRevision ||
        incident.confirmedRevision !== input.expectedRevision
      ) {
        return NextResponse.json(
          { error: { code: 'STALE_INCIDENT_REVISION', message: 'Incident membership changed. Refresh and reconfirm before resolving.' } },
          { status: 409 },
        );
      }

      const members = await tx.grievance.findMany({
        where: { incidentId: input.incidentId },
        orderBy: [{ submittedAt: 'asc' }, { id: 'asc' }],
      });
      if (!members.length) {
        return NextResponse.json(
          { error: { code: 'INCIDENT_EMPTY', message: 'Incident has no linked tickets.' } },
          { status: 409 },
        );
      }

      const visibleCount = await tx.grievance.count({
        where: { incidentId: input.incidentId, ...scope.where },
      });
      if (visibleCount !== members.length) {
        return NextResponse.json(
          { error: { code: 'INCIDENT_MEMBERSHIP_CHANGED', message: 'Incident membership contains inaccessible or protected tickets. Refresh and reconfirm.' } },
          { status: 409 },
        );
      }

      const ineligible = members.find(member =>
        restricted(member) ||
        member.routingLocked || member.escalationHold || member.parallelDepartmentIds.length > 0 ||
        member.departmentId !== incident.departmentId ||
        member.status === 'CLOSED' ||
        member.status === 'RESOLVED',
      );
      if (ineligible) {
        return NextResponse.json(
          { error: { code: 'INCIDENT_MEMBERSHIP_CHANGED', message: 'One or more tickets changed eligibility or status. Refresh and reconfirm.' } },
          { status: 409 },
        );
      }

      const now = new Date().toISOString();
      for (const member of members) {
        const problem = await resolutionProblem(tx, member.id, workflowOf(member), maskedResolution, member.categoryId);
        if (problem) return failure(problem, 409);
      }
      const resolvedIds: string[] = [];
      const delivery = initialDelivery();

      for (const member of members) {
        const wf = { ...workflowOf(member) };
        wf.resolution_date = now.slice(0, 10);
        wf.resolution_actor = 'HUMAN_OFFICER';
        wf.resolution_text = maskedResolution;
        wf.resolved_by_incident_id = incident.id;
        wf.resolved_by_incident_action = input.requestId;

        const event = await recordEvent(
          tx,
          user.id,
          user.role,
          'RESOLVE_CASE',
          member.id,
          `Incident ${incident.id} rev ${input.expectedRevision} resolved`,
        );
        const previous = Array.isArray(wf.timeline_events) ? wf.timeline_events : [];
        wf.timeline_events = [
          ...previous,
          {
            id: event.id,
            timestamp: now,
            actor: user.role,
            title: 'RESOLVE CASE',
            detail: maskedResolution,
            status: 'completed',
          },
        ];

        const updated = await tx.grievance.update({
          where: { id: member.id },
          data: { status: 'RESOLVED', workflow: encryptWorkflow(wf, member.id) },
        });

        await tx.notification.create({
          data: {
            grievanceId: member.id,
            departmentId: member.departmentId,
            action: 'RESOLVE_CASE',
            dedupeKey: `incident-resolve:${input.requestId}:${member.id}`,
            delivery,
          },
        });

        if (wf.retrievalEligible !== false) {
          await enqueueIndexJob(tx, 'grievance', updated.id, grievanceContentRevision(updated));
        }

        resolvedIds.push(member.id);
      }

      await recordEvent(
        tx,
        user.id,
        user.role,
        'RESOLVE_INCIDENT',
        incident.id,
        `Resolved ${resolvedIds.length} tickets at revision ${input.expectedRevision}`,
        'incident',
      );

      await tx.incident.update({
        where: { id: incident.id },
        data: { status: 'RESOLVED' },
      });

      const result = {
        incidentId: incident.id,
        requestId: input.requestId,
        revision: input.expectedRevision,
        resolvedCount: resolvedIds.length,
        resolvedIds,
        status: 'RESOLVED',
      };

      await tx.incidentAction.create({
        data: {
          incidentId: incident.id,
          revision: input.expectedRevision,
          requestId: input.requestId,
          payloadHash,
          actor: user.id,
          result,
        },
      });

      return NextResponse.json(
        { data: { ...result, idempotentReplay: false } },
        { status: 200, headers: { 'Cache-Control': 'no-store' } },
      );
    });
  } catch {
    return failure('Could not resolve incident');
  }
}
