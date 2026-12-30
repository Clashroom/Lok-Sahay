import { grievanceRevision } from '@/lib/grievanceRevision';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/db';
import { initialDelivery } from '@/lib/webhooks';
import { verifyAudit } from '@/lib/audit';
import { duplicateWindowDays } from '@/lib/caseAgents';
import { hiddenIncidentIds, reviewerIds, routineCases, staffCaseScope } from '@/lib/caseAccess';
import { workflowOf, caseView, failure, recordEvent, session } from '@/lib/portal';
import { encryptWorkflow } from '@/lib/protectedWorkflow';
import { scoreSlaRisk, summarizeIncidentSlaRisk, type SlaRiskResult } from '@/lib/slaRisk';

export async function GET(request: NextRequest) {
  const user = await session(request);
  if (!user || user.role === 'citizen') return failure('Staff session required', 403);
  try {
    const scope = await staffCaseScope(prisma, user);
    if (!scope) return failure('Staff session required', 403);
    if (request.nextUrl.searchParams.has('revision')) return await grievanceRevision(scope.readWhere);
    const ticketId = request.nextUrl.searchParams.get('ticketId');
    if (ticketId) {
      // A case tab can outlive a handoff or a collaborator's access. Do not reload the whole desk.
      const row = await prisma.grievance.findFirst({
        where: { ...scope.readWhere, id: ticketId },
        include: { attachments: { select: { id: true, name: true } } },
      });
      if (!row) return failure('Case no longer available on this desk', 404);
      if (row.incidentId && (await hiddenIncidentIds(prisma, scope.where, [row.incidentId])).has(row.incidentId)) {
        row.incidentId = null;
      }
      return NextResponse.json({ data: {
        ...await caseView(row, true, true), attachments: row.attachments,
        parallel_only: !scope.reviewer && user.role !== 'admin' && row.departmentId !== user.department_id,
      } }, { headers: { 'Cache-Control': 'private, no-store' } });
    }
    const { rows, events, incidentRecords, rawProposals } = await prisma.$transaction(async tx => {
      const rows = await tx.grievance.findMany({
        where: scope.readWhere,
        orderBy: [{ submittedAt: 'desc' }, { id: 'desc' }],
        include: { attachments: { select: { id: true, name: true } } },
      });
      // Never present a partial or protected legacy cluster as a reviewable incident.
      const ids = [...new Set(rows.flatMap(row => row.incidentId ? [row.incidentId] : []))];
      const blocked = await hiddenIncidentIds(tx, scope.where, ids);
      for (const row of rows) if (blocked.has(row.incidentId)) row.incidentId = null;
      const visibleIncidentIds = ids.filter(id => !blocked.has(id));
      const incidentRecords = visibleIncidentIds.length
        ? await tx.incident.findMany({ where: { id: { in: visibleIncidentIds } } })
        : [];
      const incidentEvents = { kind: 'incident', target: { in: visibleIncidentIds } };
      const events = await tx.portalEvent.findMany({
        where: user.role === 'admin'
          ? { OR: [{ kind: 'case', target: { in: rows.map(row => row.id) } }, incidentEvents, { kind: 'auth' }] }
          : { OR: [{ ...incidentEvents, action: 'CONFIRM_INCIDENT' }, { kind: 'case', target: { in: rows.map(row => row.id) } }] },
        orderBy: { timestamp: 'desc' },
      });
      const rawProposals = await tx.incidentProposal.findMany({
        where: { state: 'PENDING' },
        orderBy: { createdAt: 'desc' },
        take: 100,
      });
      return { rows, events, incidentRecords, rawProposals };
    }, { isolationLevel: 'RepeatableRead' });

    const eventsByTicket = new Map<string, Array<{ action: string; createdAt: Date }>>();
    for (const ev of events) {
      if (ev.kind !== 'case') continue;
      const list = eventsByTicket.get(ev.target) ?? [];
      list.push({ action: ev.action, createdAt: ev.timestamp });
      eventsByTicket.set(ev.target, list);
    }
    const riskNow = new Date();
    const riskById = new Map<string, SlaRiskResult>();
    const dueById = new Map<string, Date>();
    for (const row of rows) {
      dueById.set(row.id, row.dueAt);
      riskById.set(
        row.id,
        scoreSlaRisk(
          {
            id: row.id,
            status: row.status,
            priority: row.priority,
            submittedAt: row.slaStartedAt ?? row.submittedAt,
            dueAt: row.dueAt,
            assignedTo: row.assignee,
          },
          eventsByTicket.get(row.id) ?? [],
          riskNow,
        ),
      );
    }

    const grievances = await Promise.all(
      rows.map(async row => ({
        ...await caseView(row, true, true),
        parallel_only: !scope.reviewer && user.role !== 'admin' && row.departmentId !== user.department_id,
        sla_risk: riskById.get(row.id),
        attachments: row.attachments,
      })),
    );
    const byId = new Map(grievances.map(row => [row.grievance_id, row]));
    const incidentMetaById = new Map(incidentRecords.map(inc => [inc.id, inc]));
    const groups = new Map<string, typeof grievances>();
    for (const row of grievances) {
      if (!row.incident_id) continue;
      const members = groups.get(row.incident_id) ?? [];
      members.push(row);
      groups.set(row.incident_id, members);
    }

    const incidents = Array.from(groups, ([id, members]) => {
      const first = [...members].reverse().find(m => !['Resolved', 'Closed'].includes(m.status)) ?? members[members.length - 1];
      const meta = incidentMetaById.get(id);
      const confirmation = events.find(e => e.target === id && e.action === 'CONFIRM_INCIDENT');
      const confirmedBy = meta?.confirmedBy ?? confirmation?.actor;
      const isConfirmed = meta
        ? meta.status === 'CONFIRMED' && meta.confirmedRevision === meta.membershipRevision
        : !!confirmation;
      const resolvedCount = members.filter(m => m.status === 'Resolved').length;
      const closedCount = members.filter(m => m.status === 'Closed').length;
      const reopenedCount = members.filter(m => m.status === 'Reopened').length;
      const allDone = members.every(m => ['Resolved', 'Closed'].includes(m.status));
      const riskSummary = summarizeIncidentSlaRisk(
        members
          .map(m => {
            const dueAt = dueById.get(m.grievance_id);
            const risk = riskById.get(m.grievance_id);
            return dueAt && risk ? { dueAt, risk } : null;
          })
          .filter((item): item is { dueAt: Date; risk: SlaRiskResult } => item !== null),
      );
      return {
        primary_id: first.grievance_id,
        incident_id: id,
        title: meta?.title ?? `${first.subcategory} - ${first.broad_location_locality}`,
        category_id: first.category_id,
        category: first.category,
        subcategory: first.subcategory,
        department_id: first.department_id,
        taluka: first.broad_location_taluka,
        locality: first.broad_location_locality,
        landmark: meta?.landmark ?? first.landmark ?? null,
        priority: first.priority,
        sla_days: first.sla_days,
        member_ids: members.map(m => m.grievance_id),
        affected_count: members.length,
        resolved_count: resolvedCount,
        closed_count: closedCount,
        reopened_count: reopenedCount,
        membership_revision: meta?.membershipRevision ?? 1,
        confirmed_revision: meta?.confirmedRevision ?? (confirmation ? 1 : null),
        confirmed_at: meta?.confirmedAt?.toISOString() ?? null,
        earliest_due_date: riskSummary.earliestDueDate,
        highest_risk_band: riskSummary.highestRiskBand,
        highest_risk_score: riskSummary.highestRiskScore,
        sla_risk_summary: riskSummary,
        created_at: members[members.length - 1].submission_date,
        summary: `${members.length} linked reports. ${reopenedCount ? `${reopenedCount} reopened exception(s). ` : ''}Use Resolve Confirmed Incident for group updates.`,
        confirmed_by: confirmedBy,
        status: allDone ? 'Resolved' : isConfirmed ? 'Confirmed Incident' : 'Unconfirmed Cluster',
      };
    });

    // Only surface proposals where EVERY candidate ticket is visible in the caller's authorized scope.
    const proposals = rawProposals
      .map(proposal => {
        const candidateIds = Array.isArray(proposal.candidateIds)
          ? proposal.candidateIds.filter((v): v is string => typeof v === 'string')
          : [];
        if (candidateIds.length < 2) return null;
        const members = candidateIds.map(cid => byId.get(cid)).filter((m): m is NonNullable<typeof m> => !!m);
        if (members.length !== candidateIds.length || members.some(m => m.parallel_only || m.routing_locked || m.escalation_hold)) return null;
        const dates = members.map(m => m.submission_date).sort();
        const sample = members[0];
        return {
          proposal_id: proposal.id,
          incident_key: proposal.incidentKey,
          candidate_ids: candidateIds,
          candidate_count: candidateIds.length,
          reason_codes: Array.isArray(proposal.reasonCodes) ? proposal.reasonCodes : [],
          conflicts: Array.isArray(proposal.conflicts) ? proposal.conflicts : [],
          score: proposal.score,
          state: proposal.state,
          candidate_revision: proposal.candidateRevision,
          common_issue: `${sample.category} - ${sample.subcategory}`,
          department_id: sample.department_id,
          site: `${sample.broad_location_taluka} / ${sample.broad_location_locality}${sample.landmark ? ` / ${sample.landmark}` : ''}`,
          time_span: dates.length > 1 ? `${dates[0]} to ${dates[dates.length - 1]}` : dates[0],
          created_at: proposal.createdAt.toISOString(),
        };
      })
      .filter((p): p is NonNullable<typeof p> => p !== null);

    const audit = user.role === 'admin' ? verifyAudit(events).map(event => {
      const row = byId.get(event.target);
      return {
        audit_id: event.id, timestamp: event.timestamp, actor_id: event.actor, actor_role: event.role,
        action: event.action, target_id: event.target, target_type: event.kind,
        category_id: row?.category_id, department_id: row?.department_id,
        sensitive_flag: !!(row?.sensitive || row?.identity_hiding),
        integrity: event.integrity, details_summary: event.kind === 'incident' ? event.action : event.detail,
      };
    }) : [];

    const officers = await prisma.user.findMany({
      where: { role: 'OFFICER', id: { notIn: reviewerIds() } },
      select: { id: true, departmentId: true, displayName: true, staffLevel: true },
      orderBy: { id: 'asc' },
    });
    return NextResponse.json({
      data: {
        officers,
        grievances,
        incidents,
        proposals,
        audit,
        reviewer: scope.reviewer,
        duplicateWindowDays: duplicateWindowDays(),
      },
    }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch {
    return failure('Could not load staff workspace');
  }
}

const schema = z.object({
  action: z.enum([
    'CONFIRM_INCIDENT',
    'SPLIT_INCIDENT',
    'MERGE_INCIDENT',
    'CONFIRM_PROPOSAL',
    'DECLINE_PROPOSAL',
  ]),
  id: z.string().min(1),
  target: z.string().optional(),
  reason: z.string().trim().max(500).optional(),
});

export async function PATCH(request: NextRequest) {
  const user = await session(request);
  if (!user || user.role === 'citizen') return failure('Staff session required', 403);
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return failure('Invalid incident action', 400);
  const { id, target, action, reason } = parsed.data;
  try {
    return await prisma.$transaction(async tx => {
      await tx.$executeRaw`LOCK TABLE "grievances" IN SHARE ROW EXCLUSIVE MODE`;
      const scope = await staffCaseScope(tx, user);
      if (!scope) return failure('Staff session required', 403);

      // P2-05: Proposal confirm / decline.
      if (action === 'CONFIRM_PROPOSAL' || action === 'DECLINE_PROPOSAL') {
        const proposal = await tx.incidentProposal.findUnique({ where: { id } });
        if (!proposal || proposal.state !== 'PENDING') return failure('Proposal not found', 404);
        const candidateIds = Array.isArray(proposal.candidateIds)
          ? proposal.candidateIds.filter((v): v is string => typeof v === 'string')
          : [];
        if (candidateIds.length < 2) return failure('Proposal has insufficient members', 409);

        const members = await tx.grievance.findMany({
          where: { id: { in: candidateIds }, AND: [scope.where, routineCases], routingLocked: false, escalationHold: null },
          orderBy: [{ submittedAt: 'asc' }, { id: 'asc' }],
        });
        if (members.length !== candidateIds.length) return failure('Proposal not found', 404);

        const now = new Date();
        if (action === 'DECLINE_PROPOSAL') {
          await tx.incidentProposal.update({
            where: { id: proposal.id },
            data: { state: 'DECLINED', reviewedBy: user.id, reviewedAt: now },
          });
          await recordEvent(
            tx,
            user.id,
            user.role,
            'DECLINE_PROPOSAL',
            proposal.id,
            reason ? `Declined proposal (${proposal.candidateIds ? candidateIds.length : 0} candidates)` : 'Declined proposal',
            'incident',
          );
          return NextResponse.json({ data: { saved: true, proposalId: proposal.id, state: 'DECLINED' } });
        }

        const primary = members[0];
        if (members.some(m => m.departmentId !== primary.departmentId)) {
          return failure('Only tickets in the same department can form an incident.', 409);
        }
        const existingIncidentId = members.find(m => m.incidentId)?.incidentId;
        const incidentId = existingIncidentId ?? 'INC-' + crypto.randomUUID().toUpperCase();
        const existingIncident = await tx.incident.findUnique({ where: { id: incidentId } });
        const nextRevision = existingIncident ? existingIncident.membershipRevision + 1 : 1;

        await tx.incident.upsert({
          where: { id: incidentId },
          create: {
            id: incidentId,
            title: `${primary.categoryId} - ${primary.locality}`,
            categoryId: primary.categoryId,
            departmentId: primary.departmentId,
            taluka: primary.taluka,
            locality: primary.locality,
            membershipRevision: 1,
            confirmedRevision: 1,
            confirmedBy: user.id,
            confirmedAt: now,
            status: 'CONFIRMED',
          },
          update: {
            membershipRevision: nextRevision,
            confirmedRevision: nextRevision,
            confirmedBy: user.id,
            confirmedAt: now,
            status: 'CONFIRMED',
          },
        });

        await tx.grievance.updateMany({
          where: { id: { in: candidateIds } },
          data: { incidentId },
        });
        await tx.incidentProposal.update({
          where: { id: proposal.id },
          data: { state: 'CONFIRMED', reviewedBy: user.id, reviewedAt: now },
        });
        await recordEvent(
          tx,
          user.id,
          user.role,
          'CONFIRM_INCIDENT',
          incidentId,
          `Confirmed ${candidateIds.length} tickets at revision ${nextRevision}`,
          'incident',
        );
        await tx.notification.createMany({
          data: members.map(row => ({
            grievanceId: row.id,
            departmentId: row.departmentId,
            action: 'CONFIRM_INCIDENT',
            delivery: initialDelivery(),
          })),
        });
        return NextResponse.json({
          data: {
            saved: true,
            incidentId,
            membershipRevision: nextRevision,
            confirmedRevision: nextRevision,
            memberIds: candidateIds,
          },
        });
      }

      const visibleMembers = async (incidentId: string) => {
        const members = await tx.grievance.findMany({
          where: { incidentId, AND: [scope.where, routineCases], routingLocked: false, escalationHold: null },
          select: { id: true, departmentId: true, categoryId: true, taluka: true, locality: true, workflow: true },
        });
        const total = await tx.grievance.count({ where: { incidentId } });
        return members.length === total ? members : [];
      };
      const members = await visibleMembers(id);
      if (!members.length) return failure('Incident not found', 404);
      const now = new Date();
      let responseRevision: number | undefined;

      if (action === 'CONFIRM_INCIDENT') {
        const sample = members[0];
        const existing = await tx.incident.findUnique({ where: { id } });
        const revision = existing ? existing.membershipRevision : 1;
        await tx.incident.upsert({
          where: { id },
          create: {
            id,
            title: `${sample.categoryId} - ${sample.locality}`,
            categoryId: sample.categoryId,
            departmentId: sample.departmentId,
            taluka: sample.taluka,
            locality: sample.locality,
            membershipRevision: revision,
            confirmedRevision: revision,
            confirmedBy: user.id,
            confirmedAt: now,
            status: 'CONFIRMED',
          },
          update: {
            confirmedRevision: revision,
            confirmedBy: user.id,
            confirmedAt: now,
            status: 'CONFIRMED',
          },
        });
        responseRevision = revision;
      } else if (action === 'SPLIT_INCIDENT') {
        if (!target || !members.some(m => m.id === target)) return failure('Invalid member', 400);
        const split = members.find(m => m.id === target)!;
        await tx.grievance.update({
          where: { id: target },
          data: {
            incidentId: null,
            workflow: encryptWorkflow({ ...workflowOf(split), split_from_incident: true }, split.id),
          },
        });
        const existing = await tx.incident.findUnique({ where: { id } });
        const nextRevision = (existing?.membershipRevision ?? 1) + 1;
        if (existing) {
          await tx.incident.update({
            where: { id },
            data: {
              membershipRevision: nextRevision,
              confirmedRevision: null,
              confirmedBy: null,
              confirmedAt: null,
              status: 'UNCONFIRMED',
            },
          });
        }
        responseRevision = nextRevision;
      } else if (action === 'MERGE_INCIDENT') {
        if (!target || target === id) {
          return failure('Invalid merge target', 400);
        }
        const destination = await visibleMembers(target);
        if (!destination.length) return failure('Incident not found', 404);
        if ([...members, ...destination].some(row => row.departmentId !== destination[0].departmentId)) {
          return failure('Only incidents in the same department can be merged.', 409);
        }
        await tx.grievance.updateMany({ where: { incidentId: id }, data: { incidentId: target } });
        const existingDest = await tx.incident.findUnique({ where: { id: target } });
        const nextRevision = (existingDest?.membershipRevision ?? 1) + 1;
        if (existingDest) {
          await tx.incident.update({
            where: { id: target },
            data: {
              membershipRevision: nextRevision,
              confirmedRevision: null,
              confirmedBy: null,
              confirmedAt: null,
              status: 'UNCONFIRMED',
            },
          });
        }
        responseRevision = nextRevision;
      }

      await recordEvent(tx, user.id, user.role, action, id, action + ' ' + (target ?? id), 'incident');
      const affected = action === 'SPLIT_INCIDENT' ? members.filter(row => row.id === target) : members;
      await tx.notification.createMany({
        data: affected.map(row => ({
          grievanceId: row.id,
          departmentId: row.departmentId,
          action,
          delivery: initialDelivery(),
        })),
      });
      return NextResponse.json({ data: { saved: true, revision: responseRevision } });
    });
  } catch {
    return failure('Incident update failed');
  }
}
