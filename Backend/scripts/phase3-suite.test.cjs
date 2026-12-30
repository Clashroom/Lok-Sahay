const assert = require('node:assert/strict');
const { test } = require('node:test');
const { randomUUID } = require('node:crypto');
const { registerHooks } = require('node:module');
const { readFileSync, existsSync } = require('node:fs');
const { resolve } = require('node:path');
const { pathToFileURL } = require('node:url');
const ts = require('typescript');

require('@next/env').loadEnvConfig(process.cwd(), true);
process.env.NODE_ENV = 'development';
if (!process.env.AUTH_JWT_SECRET || process.env.AUTH_JWT_SECRET.length < 16) {
  process.env.AUTH_JWT_SECRET = 'phase3-test-secret-phase3-test-secret';
}

// Register TS loader mocking ONLY presidio.ts for deterministic offline execution.
// Real PostgreSQL `loksahay`, real Phase 3 modules & route handlers are exercised.
registerHooks({
  resolve(id, ctx, next) {
    if (id.startsWith('@/')) {
      const candidate = resolve('src', id.slice(2) + '.ts');
      if (existsSync(candidate)) id = pathToFileURL(candidate).href;
    }
    if (id.startsWith('.') && ctx.parentURL?.endsWith('.ts')) {
      const url = new URL(id + '.ts', ctx.parentURL);
      if (existsSync(url)) id = url.href;
    }
    if (id.startsWith('file:')) return { url: id, shortCircuit: true, format: 'commonjs' };
    return next(id, ctx);
  },
  load(url, ctx, next) {
    if (!url.endsWith('.ts')) return next(url, ctx);
    if (url.endsWith('/presidio.ts')) {
      return {
        shortCircuit: true,
        format: 'commonjs',
        source: `
          exports.redactNames = async values => global.__p3NoPii ? null : values;
          exports.checkPresidioHealth = async () => ({
            ok: !global.__p3NoPii,
            status: global.__p3NoPii ? 'UNAVAILABLE' : 'HEALTHY',
            reason: global.__p3NoPii ? 'WORKER_EXITED' : undefined,
            checkedAt: new Date().toISOString(),
            lastSuccessAt: global.__p3NoPii ? null : new Date().toISOString(),
            latencyMs: 1,
          });
          exports.getLastPresidioFailureReason = () => global.__p3NoPii ? 'WORKER_EXITED' : undefined;
        `,
      };
    }
    return {
      shortCircuit: true,
      format: 'commonjs',
      source: ts.transpileModule(
        readFileSync(new URL(url), 'utf8'),
        { compilerOptions: { esModuleInterop: true, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } },
      ).outputText,
    };
  },
});

const { NextRequest, NextResponse } = require('next/server');
const { prisma } = require('@/lib/db');
const { createAuthToken, AUTH_COOKIE_NAME } = require('@/lib/authJwt');
const { encryptField } = require('@/lib/dataProtection');
const { getHealthReport } = require('@/lib/healthChecks');
const { getRetrievalMode, getVectorStoreStatus } = require('@/lib/vectorStore');
const { scoreSlaRisk, summarizeIncidentSlaRisk, SLA_RISK_RULE_VERSION } = require('@/lib/slaRisk');
const { detectPossibleRecurrence, buildRecurrencePairKey } = require('@/lib/recurrence');
const { computeHotspotAnalytics, startOfIstDay, HOTSPOT_RULE_VERSION } = require('@/lib/incidentAnalytics');
const { syncStaffAlerts } = require('@/lib/staffAlerts');
const { checkDeadlines } = require('@/lib/notificationWorker');
const { issueReceipt, grantReceipt, receiptCookie } = require('@/lib/privateReceipt');
const { GET: alertsGET, PATCH: alertsPATCH } = require('@/app/api/officer/alerts/route');
const { GET: analyticsGET } = require('@/app/api/officer/analytics/route');
const { GET: recurrenceGET, PATCH: recurrencePATCH } = require('@/app/api/officer/recurrence/route');
const { GET: memoryGET } = require('@/app/api/officer/memory/route');
const { POST: ttsPOST } = require('@/app/api/tts/route');
const { POST: resolveIncidentPOST } = require('@/app/api/officer/incidents/resolve/route');
const { POST: grievanceActionPOST } = require('@/app/api/grievances/action/route');
const { POST: grievanceCreatePOST } = require('@/app/api/grievances/route');

function makeReq(path, body, cookie, method = 'POST') {
  return new NextRequest(`http://localhost${path}`, {
    method,
    headers: {
      'content-type': 'application/json',
      ...(cookie ? { cookie } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}

async function createTicket(data) {
  const id = data.id;
  const text = data.descriptionMasked ?? 'Water pipe leaking near water tank';
  return prisma.grievance.create({
    data: {
      id,
      categoryId: data.categoryId ?? 'C003',
      departmentId: data.departmentId ?? 'D002',
      assignee: data.assignee === undefined ? null : data.assignee,
      status: data.status ?? 'RECEIVED',
      priority: data.priority ?? 'HIGH',
      descriptionMasked: text,
      descriptionEnc: encryptField(text, `${id}:description`),
      language: data.language ?? 'en',
      taluka: data.taluka ?? 'Nanded',
      locality: data.locality ?? 'Itwara',
      landmarkEnc: data.landmark ? encryptField(data.landmark, `${id}:landmark`) : null,
      submittedAt: data.submittedAt ?? new Date(),
      dueAt: data.dueAt ?? new Date(Date.now() + 72 * 3600_000),
      sensitive: data.sensitive ?? false,
      identityHiding: data.identityHiding ?? false,
      protectedFiling: data.protectedFiling ?? false,
      phoneHash: data.phoneHash ?? null,
      incidentId: data.incidentId ?? null,
      trackingCodeHash: data.trackingCodeHash ?? null,
      workflow: data.workflow ?? { retrievalEligible: true },
      gateOutcome: data.gateOutcome ?? 'HUMAN_REVIEW',
      gateReason: data.gateReason ?? 'MANUAL_APPROVAL_ENABLED',
      confidence: null,
    },
  });
}

test('Phase 3 T01-T18 Release Suite', async t => {
  const RUN = `P3T-${randomUUID().slice(0, 8)}`;
  const tickets = [];
  const incidents = [];
  const proposals = [];
  const requestIds = [];
  const tempUsers = [];
  const pairKeys = [];
  const alertEventKeys = [];

  const waterToken = await createAuthToken({
    id: 'OFF-NANDED-01', role: 'officer', display_name: 'Water Officer', department_id: 'D002',
  });
  const waterCookie = `${AUTH_COOKIE_NAME}=${waterToken}`;

  const citizenToken = await createAuthToken({
    id: `${RUN}-CIT`, role: 'citizen', display_name: 'Citizen', department_id: '', phone_hash: `${RUN}-CH`,
  });
  const citizenCookie = `${AUTH_COOKIE_NAME}=${citizenToken}`;

  // Temporary cross-department officer for T11 access control verification
  const offRow = await prisma.user.findUniqueOrThrow({ where: { id: 'OFF-NANDED-01' } });
  const roadsId = `${RUN}-OFF-ROADS`;
  await prisma.user.create({
    data: { id: roadsId, displayName: 'Temp Roads Officer', departmentId: 'D001', role: 'OFFICER', passwordHash: offRow.passwordHash },
  });
  tempUsers.push(roadsId);
  const roadsToken = await createAuthToken({
    id: roadsId, role: 'officer', display_name: 'Temp Roads Officer', department_id: 'D001',
  });
  const roadsCookie = `${AUTH_COOKIE_NAME}=${roadsToken}`;

  t.after(async () => {
    global.__p3NoPii = false;
    await prisma.staffAlert.deleteMany({
      where: {
        OR: [
          { scopeKey: { contains: RUN } },
          { eventKey: { contains: RUN } },
          { eventKey: { in: alertEventKeys } },
        ],
      },
    });
    await prisma.recurrenceDecision.deleteMany({
      where: {
        OR: [
          { pairKey: { in: pairKeys } },
          { priorGrievanceId: { in: tickets } },
          { newGrievanceId: { in: tickets } },
        ],
      },
    });
    await prisma.incidentAction.deleteMany({
      where: {
        OR: [
          { incidentId: { in: incidents } },
          { requestId: { in: requestIds } },
        ],
      },
    });
    await prisma.incidentProposal.deleteMany({
      where: {
        OR: [
          { id: { in: proposals } },
          { incidentKey: { contains: RUN.toLowerCase() } },
        ],
      },
    });
    await prisma.incident.deleteMany({ where: { id: { in: incidents } } });
    await prisma.searchDocument.deleteMany({ where: { sourceId: { in: tickets } } });
    await prisma.indexJob.deleteMany({ where: { sourceId: { in: tickets } } });
    await prisma.notification.deleteMany({ where: { grievanceId: { in: tickets } } });
    await prisma.portalEvent.deleteMany({
      where: {
        OR: [
          { target: { in: [...tickets, ...incidents, ...proposals] } },
          { target: { startsWith: RUN } },
        ],
      },
    });
    await prisma.grievance.deleteMany({
      where: {
        OR: [
          { id: { in: tickets } },
          { id: { startsWith: RUN } },
        ],
      },
    });
    if (tempUsers.length) await prisma.user.deleteMany({ where: { id: { in: tempUsers } } });
    await prisma.$disconnect();
  });

  await t.test('T02/T03: 3 distinct honest retrieval health fields & pgvector separation', async () => {
    const mode = await getRetrievalMode({ db: prisma });
    assert.equal(mode, 'postgres-json-cosine');

    const vs = await getVectorStoreStatus({ db: prisma });
    assert.equal(vs.vectorStorage, 'postgres-json');
    assert.equal(vs.rankingMethod, 'Application cosine ranking');
    assert.equal(vs.pgvectorAvailable, false);

    const report = await getHealthReport(true);
    assert.ok(['ollama-neural', 'lexical-multilingual-fallback', 'disabled', 'unavailable'].includes(report.embeddingProvider));
    assert.equal(report.vectorStorage, 'postgres-json');
    assert.ok(['Application cosine ranking', 'Phrase-only fallback'].includes(report.rankingMethod));
    assert.equal(report.vectorStore.pgvectorAvailable, false);
    assert.doesNotMatch(JSON.stringify(report), /DATABASE_URL|AUTH_JWT_SECRET/i);
  });

  await t.test('T04/T05: fixed-clock slaRisk (72h/24h = 45 HIGH; after assign+progress drops LOW; CRITICAL preserved)', async () => {
    const submittedAt = new Date('2026-12-20T00:00:00.000Z');
    const dueAt = new Date(submittedAt.getTime() + 72 * 3600_000);
    const now24 = new Date(submittedAt.getTime() + 24 * 3600_000);

    // T04: unassigned, no meaningful work (ignored SLA_WARNING & PAGE_VIEW) -> score 45, HIGH
    const high = scoreSlaRisk(
      { id: `${RUN}-R1`, status: 'RECEIVED', priority: 'CRITICAL', submittedAt, dueAt, assignedTo: null },
      [
        { action: 'PAGE_VIEW', createdAt: new Date(submittedAt.getTime() + 20 * 3600_000) },
        { action: 'SLA_WARNING', createdAt: new Date(submittedAt.getTime() + 22 * 3600_000) },
      ],
      now24,
    );
    assert.equal(high.ruleVersion, SLA_RISK_RULE_VERSION);
    assert.equal(high.score, 45);
    assert.equal(high.band, 'HIGH');
    assert.equal(high.officialPriority, 'CRITICAL');
    assert.equal(high.breached, false);
    assert.ok(high.reasonCodes.includes('UNASSIGNED_AFTER_25PCT'));
    assert.ok(high.reasonCodes.includes('NO_PROGRESS_25PCT'));
    assert.equal(high.reasons.length, 2);

    // T05: assign + progress event at hour 20 -> score drops to 0 (LOW), deadline & CRITICAL unchanged
    const low = scoreSlaRisk(
      { id: `${RUN}-R1`, status: 'IN_PROGRESS', priority: 'CRITICAL', submittedAt, dueAt, assignedTo: 'OFF-NANDED-01' },
      [
        { action: 'ASSIGNED', createdAt: new Date(submittedAt.getTime() + 18 * 3600_000) },
        { action: 'PROGRESS_UPDATE', createdAt: new Date(submittedAt.getTime() + 20 * 3600_000) },
      ],
      now24,
    );
    assert.equal(low.score, 0);
    assert.equal(low.band, 'LOW');
    assert.equal(low.officialPriority, 'CRITICAL');

    // Breached independent of score; invalid interval flagged; closed skipped
    const breached = scoreSlaRisk(
      { id: `${RUN}-R2`, status: 'IN_PROGRESS', priority: 'MEDIUM', submittedAt, dueAt, assignedTo: 'OFF-NANDED-01' },
      [{ action: 'PROGRESS_UPDATE', createdAt: new Date(dueAt.getTime() - 3600_000) }],
      new Date(dueAt.getTime() + 3600_000),
    );
    assert.equal(breached.breached, true);
    assert.equal(breached.band, 'BREACHED');

    const invalid = scoreSlaRisk(
      { id: `${RUN}-R3`, status: 'RECEIVED', priority: 'HIGH', submittedAt, dueAt: submittedAt, assignedTo: null },
      [],
      now24,
    );
    assert.equal(invalid.invalidInterval, true);
    assert.ok(invalid.reasonCodes.includes('INVALID_SLA_INTERVAL'));

    const closed = scoreSlaRisk(
      { id: `${RUN}-R4`, status: 'CLOSED', priority: 'HIGH', submittedAt, dueAt, assignedTo: 'OFF-NANDED-01' },
      [],
      new Date(dueAt.getTime() + 48 * 3600_000),
    );
    assert.equal(closed.band, 'NONE');
    assert.equal(closed.score, 0);

    const summary = summarizeIncidentSlaRisk([{ dueAt, risk: high }, { dueAt, risk: low }]);
    assert.equal(summary.highestRiskBand, 'HIGH');
    assert.equal(summary.highestRiskScore, 45);
    assert.equal(summary.highRiskCount, 1);
  });

  await t.test('T06: SLA mandatory stages checked at 49%, 50%, 80%, 100% twice each; 0 on closed', async () => {
    const id = `${RUN}-SLA`;
    const closedId = `${RUN}-SLA-CLOSED`;
    tickets.push(id, closedId);
    await createTicket({ id, departmentId: 'D002', categoryId: 'C003' });
    await createTicket({ id: closedId, departmentId: 'D002', categoryId: 'C003', status: 'CLOSED' });

    for (const [pct, expected] of [[49, []], [50, ['SLA_WARNING']], [80, ['SLA_WARNING', 'SLA_ESCALATION']], [100, ['SLA_WARNING', 'SLA_ESCALATION', 'SLA_BREACH']]]) {
      const submittedAt = new Date(Date.now() - pct * 60_000);
      const dueAt = new Date(submittedAt.getTime() + 100 * 60_000);
      await prisma.grievance.update({ where: { id }, data: { submittedAt, dueAt } });
      await checkDeadlines(id);
      await checkDeadlines(id);
      const actions = (await prisma.notification.findMany({
        where: { grievanceId: id, action: { startsWith: 'SLA_' } },
        select: { action: true },
      })).map(n => n.action).sort();
      assert.deepEqual(actions, [...expected].sort(), `at ${pct}%`);
    }

    // Closed case emits 0 reminders even at 120% elapsed
    const oldSub = new Date(Date.now() - 120 * 60_000);
    await prisma.grievance.update({ where: { id: closedId }, data: { submittedAt: oldSub, dueAt: new Date(oldSub.getTime() + 100 * 60_000) } });
    await checkDeadlines(closedId);
    assert.equal(await prisma.notification.count({ where: { grievanceId: closedId, action: { startsWith: 'SLA_' } } }), 0);
  });

  await t.test('T07/T08/T09: Hotspot detection (Asia/Kolkata), 40-report=1 incident, spike vs routine vs incomplete, protected exclusion', async () => {
    const now = new Date('2026-12-27T10:00:00.000Z'); // IST day 2026-12-27
    const todayStart = startOfIstDay(now);
    const dayMs = 86400_000;
    const mk = (id, daysAgo, opts = {}) => ({
      id,
      departmentId: opts.departmentId ?? 'D002',
      categoryId: opts.categoryId ?? 'C003',
      taluka: 'Nanded',
      locality: opts.locality ?? `Loc-${RUN}`,
      submittedAt: new Date(todayStart.getTime() - daysAgo * dayMs + 3600_000),
      incidentId: opts.incidentId ?? null,
      protectedFiling: opts.protectedFiling ?? false,
      sensitive: opts.sensitive ?? false,
      identityHiding: opts.identityHiding ?? false,
      workflow: { retrievalEligible: true },
    });

    // T07: 40 reports in ONE confirmed incident = 1 incident, 40 reports, NO spike (with full history anchor at 35d ago)
    const grp = [mk('HIST-ANCHOR', 36, { locality: 'OtherAnchor' })];
    for (let i = 0; i < 40; i++) grp.push(mk(`G-${i}`, 2, { locality: 'SinglePipe40', incidentId: 'INC-40' }));
    // Baseline [1,2,1,2]
    grp.push(mk('B1', 8, { locality: 'SinglePipe40' }));
    grp.push(mk('B2', 15, { locality: 'SinglePipe40' }), mk('B3', 16, { locality: 'SinglePipe40' }));
    grp.push(mk('B4', 22, { locality: 'SinglePipe40' }));
    grp.push(mk('B5', 29, { locality: 'SinglePipe40' }), mk('B6', 30, { locality: 'SinglePipe40' }));

    const r40 = computeHotspotAnalytics({ rows: grp, now, confirmedIncidentIds: new Set(['INC-40']) });
    const h40 = r40.hotspots.find(h => h.locality.toLowerCase() === 'singlepipe40');
    assert.ok(h40);
    assert.equal(h40.ruleVersion, HOTSPOT_RULE_VERSION);
    assert.equal(h40.reportCount, 40);
    assert.equal(h40.incidentCount, 1);
    assert.equal(h40.spike, false);

    // T08: [2,2,3,2] -> 7 distinct incidents triggers SPIKE (median=2, +5, 3.5x)
    const spikeRows = [mk('HIST-ANCHOR-S', 36, { locality: 'OtherAnchor' })];
    for (let i = 0; i < 7; i++) spikeRows.push(mk(`S-${i}`, 1 + (i % 5), { locality: 'SpikeWard' }));
    for (const [w, count] of [[1, 2], [2, 2], [3, 3], [4, 2]]) {
      for (let i = 0; i < count; i++) spikeRows.push(mk(`SB-${w}-${i}`, w * 7 + 1 + i, { locality: 'SpikeWard' }));
    }
    const rSpike = computeHotspotAnalytics({ rows: spikeRows, now });
    const hSpike = rSpike.hotspots.find(h => h.locality.toLowerCase() === 'spikeward');
    assert.ok(hSpike);
    assert.equal(hSpike.incidentCount, 7);
    assert.equal(hSpike.baselineMedian, 2);
    assert.equal(hSpike.deltaFromBaseline, 5);
    assert.equal(hSpike.ratioToBaseline, 3.5);
    assert.equal(hSpike.spike, true);
    assert.equal(hSpike.status, 'SPIKE');

    // T08: [12,13,12,11] -> 13 stays NORMAL (high routine volume, NO spike)
    const stableRows = [mk('HIST-ANCHOR-R', 36, { locality: 'OtherAnchor' })];
    for (let i = 0; i < 13; i++) stableRows.push(mk(`ST-${i}`, 1 + (i % 6), { locality: 'RoutineWard' }));
    for (const [w, count] of [[1, 12], [2, 13], [3, 12], [4, 11]]) {
      for (let i = 0; i < count; i++) stableRows.push(mk(`STB-${w}-${i}`, w * 7 + 1 + (i % 5), { locality: 'RoutineWard' }));
    }
    const rStable = computeHotspotAnalytics({ rows: stableRows, now });
    const hStable = rStable.hotspots.find(h => h.locality.toLowerCase() === 'routineward');
    assert.ok(hStable);
    assert.equal(hStable.spike, false);
    assert.equal(hStable.status, 'NORMAL');

    // T09: incomplete history -> counts only; protected case excluded from aggregates
    const incRows = [];
    for (let i = 0; i < 8; i++) incRows.push(mk(`I-${i}`, 2, { locality: 'NewWard' }));
    incRows.push(mk('PROT-1', 2, { locality: 'NewWard', protectedFiling: true, sensitive: true, categoryId: 'C031' }));
    const rInc = computeHotspotAnalytics({ rows: incRows, now });
    const hInc = rInc.hotspots.find(h => h.locality.toLowerCase() === 'newward');
    assert.ok(hInc);
    assert.equal(hInc.incidentCount, 8);
    assert.equal(hInc.insufficientHistory, true);
    assert.equal(hInc.spike, false);
    assert.equal(hInc.status, 'INSUFFICIENT_HISTORY');

    // Live API authorization: citizen denied 403, officer gets 200
    assert.equal((await analyticsGET(makeReq('/api/officer/analytics', undefined, citizenCookie, 'GET'))).status, 403);
    assert.equal((await analyticsGET(makeReq('/api/officer/analytics', undefined, waterCookie, 'GET'))).status, 200);
  });

  await t.test('Case Memory: three reports of one leak vs a new leak six months after repair', async () => {
    const site = { locality: `Leak-${RUN}`, descriptionMasked: 'Pipe 12 leaking near school' };
    const first = new Date(Date.now() - 185 * 86400_000);
    const closed = new Date(first.getTime() + 2 * 86400_000);
    const later = new Date(closed.getTime() + 181 * 86400_000);
    const cluster = [1, 2, 3].map(n => `${RUN}-LEAK-${n}`);
    const newId = `${RUN}-LATER`;
    tickets.push(...cluster, newId);
    for (const [i, id] of cluster.entries()) {
      await createTicket({
        ...site, id, incidentId: `${RUN}-ONE`, status: 'CLOSED',
        submittedAt: new Date(first.getTime() + i * 60000),
        workflow: {
          retrievalEligible: true, resolution_text: 'Replaced pipe joint',
          closure_feedback: { resolved: true, timestamp: closed.toISOString() },
        },
      });
    }
    const memory = async id => {
      const res = await memoryGET(makeReq(`/api/officer/memory?id=${id}`, undefined, waterCookie, 'GET'));
      assert.equal(res.status, 200);
      return (await res.json()).data;
    };
    const single = await memory(cluster[0]);
    assert.match(single.analysis, /3 reports.*one incident/);
    for (const id of cluster) assert.ok(single.analysis.includes(id));
    assert.doesNotMatch(single.analysis, /possible recurrence|pressure test/);
    assert.ok(!single.matches.some(card => cluster.includes(card.grievance_id)));

    await createTicket({ ...site, id: newId, submittedAt: later });
    const repeated = await memory(newId);
    for (const value of [newId, site.locality, 'Nanded', later.toISOString().slice(0, 10),
      closed.toISOString().slice(0, 10), '181 days', 'pipe 12', 'possible recurrence',
      'cause is uncertain', 'officer review', 'pressure test']) {
      assert.ok(repeated.analysis.includes(value), repeated.analysis);
    }
    assert.equal(cluster.filter(id => repeated.analysis.includes(id)).length, 1);
    assert.equal(repeated.matches.filter(card => cluster.includes(card.grievance_id)).length, 1);

    // An unconfirmed repair is context, not evidence of a new failure.
    await prisma.grievance.updateMany({
      where: { id: { in: cluster } },
      data: { workflow: { retrievalEligible: true, resolution_text: 'Replaced pipe joint',
        resolution_date: closed.toISOString(), resolution_actor: 'OFFICER' } },
    });
    const reported = await memory(newId);
    assert.match(reported.analysis, /citizen has not confirmed/);
    assert.doesNotMatch(reported.analysis, /possible recurrence|pressure test/);
  });

  await t.test('T10: Recurrence detection & dismissed suppression via API', async () => {
    const loc = `RecLoc-${RUN}`;
    const closedAt = new Date(Date.now() - 18 * 86400_000);
    const submittedPrior = new Date(closedAt.getTime() - 2 * 86400_000);
    const priorId = `${RUN}-REC-PRIOR`;
    const inspId = `${RUN}-REC-INSP`;
    const reopenedId = `${RUN}-REC-REOP`;
    const newId = `${RUN}-REC-NEW`;
    const otherValveId = `${RUN}-REC-V99`;
    tickets.push(priorId, inspId, reopenedId, newId, otherValveId);

    // Valid citizen-confirmed repair on Valve 12
    await createTicket({
      id: priorId, status: 'CLOSED', locality: loc, submittedAt: submittedPrior, dueAt: closedAt,
      descriptionMasked: 'Leak at Valve 12 near water tank', landmark: 'Water tank',
      workflow: {
        retrievalEligible: true,
        resolution_text: 'Replaced gasket on Valve 12',
        resolution_actor: 'CITIZEN_CONFIRMED',
        resolution_date: closedAt.toISOString(),
        closure_feedback: { resolved: true, comment: 'Fixed completely' },
      },
    });
    // Inspection-only (must NOT match)
    await createTicket({
      id: inspId, status: 'CLOSED', locality: loc, submittedAt: submittedPrior, dueAt: closedAt,
      descriptionMasked: 'Inspection at Valve 12 near water tank', landmark: 'Water tank',
      workflow: { retrievalEligible: true, resolution_text: 'Inspection task created', resolution_actor: 'CITIZEN_CONFIRMED', closure_feedback: { resolved: true } },
    });
    // Reopened (must NOT match)
    await createTicket({
      id: reopenedId, status: 'REOPENED', locality: loc, submittedAt: submittedPrior, dueAt: closedAt,
      descriptionMasked: 'Leak at Valve 12 near water tank', landmark: 'Water tank',
      workflow: { retrievalEligible: true, resolution_text: 'Replaced seal on Valve 12', resolution_actor: 'OFFICER' },
    });
    // Different valve (must NOT match)
    await createTicket({
      id: otherValveId, status: 'CLOSED', locality: loc, submittedAt: submittedPrior, dueAt: closedAt,
      descriptionMasked: 'Leak at Valve 99 near water tank', landmark: 'Water tank',
      workflow: { retrievalEligible: true, resolution_text: 'Replaced Valve 99', resolution_actor: 'CITIZEN_CONFIRMED', resolution_date: closedAt.toISOString(), closure_feedback: { resolved: true } },
    });
    // New ticket on Valve 12, 18 days after closure
    await createTicket({
      id: newId, status: 'RECEIVED', locality: loc, submittedAt: new Date(),
      descriptionMasked: 'Water leaking again from Valve 12', landmark: 'Water tank',
      workflow: { retrievalEligible: true },
    });

    const getRes1 = await recurrenceGET(makeReq(`/api/officer/recurrence?id=${newId}`, undefined, waterCookie, 'GET'));
    assert.equal(getRes1.status, 200);
    const m1 = (await getRes1.json()).data.matches;
    assert.equal(m1.length, 1);
    assert.equal(m1[0].priorGrievanceId, priorId);
    assert.equal(m1[0].matchType, 'ASSET_ID');
    assert.equal(m1[0].outcomeLabel, 'Citizen-confirmed repair');

    // Dismiss via PATCH -> persists & suppresses on repeat GET
    const pk = buildRecurrencePairKey(priorId, newId);
    pairKeys.push(pk);
    const patchRes = await recurrencePATCH(makeReq('/api/officer/recurrence', {
      priorGrievanceId: priorId, newGrievanceId: newId, decision: 'DISMISSED', reason: 'Unrelated temporary flush',
    }, waterCookie, 'PATCH'));
    assert.equal(patchRes.status, 200);

    const getRes2 = await recurrenceGET(makeReq(`/api/officer/recurrence?id=${newId}`, undefined, waterCookie, 'GET'));
    assert.equal((await getRes2.json()).data.matches.length, 0);
    const memoryRes = await memoryGET(makeReq(`/api/officer/memory?id=${newId}`, undefined, waterCookie, 'GET'));
    assert.doesNotMatch((await memoryRes.json()).data.analysis, /possible recurrence/);

    // Pure check: detectPossibleRecurrence rejects suppressed key
    const suppressed = detectPossibleRecurrence(
      { id: newId, categoryId: 'C003', departmentId: 'D002', taluka: 'Nanded', locality: loc, description: 'Valve 12 leak', submittedAt: new Date() },
      [{
        grievanceId: priorId, categoryId: 'C003', departmentId: 'D002', taluka: 'Nanded', locality: loc,
        description: 'Valve 12 leak', status: 'Closed', outcomeLabel: 'Citizen-confirmed repair',
        closedAt, sourceKind: 'Operational',
      }],
      new Set([pk]),
    );
    assert.equal(suppressed.length, 0);
  });

  await t.test('T11/T12: Staff alerts idempotent sync, acknowledge leaves case unchanged, RBAC 403, delivery honesty', async () => {
    const id = `${RUN}-ALERT-T1`;
    tickets.push(id);
    const subAt = new Date(Date.now() - 24 * 3600_000);
    const dueAt = new Date(subAt.getTime() + 72 * 3600_000);
    await createTicket({
      id, departmentId: 'D002', categoryId: 'C003', assignee: null, status: 'RECEIVED', submittedAt: subAt, dueAt,
      locality: `AlertLoc-${RUN}`,
    });

    // Repeated sync calls must produce EXACTLY 1 logical alert for this ticket
    await syncStaffAlerts(new Date());
    await syncStaffAlerts(new Date());
    const found = await prisma.staffAlert.findMany({ where: { scopeKey: id, kind: 'EARLY_HIGH_RISK' } });
    assert.equal(found.length, 1);
    alertEventKeys.push(found[0].eventKey);
    assert.equal(found[0].state, 'OPEN');
    assert.equal(found[0].deliveryState, 'QUEUED'); // Honest: NOT falsely DELIVERED

    // Citizens and cross-department officers denied 403
    assert.equal((await alertsGET(makeReq('/api/officer/alerts', undefined, citizenCookie, 'GET'))).status, 403);
    assert.equal((await alertsPATCH(makeReq('/api/officer/alerts', { action: 'ACKNOWLEDGE', id: found[0].id }, roadsCookie, 'PATCH'))).status, 403);

    // Cross-department officer cannot see D002 alerts
    const roadsAlerts = await (await alertsGET(makeReq('/api/officer/alerts', undefined, roadsCookie, 'GET'))).json();
    assert.equal(roadsAlerts.data.alerts.some(a => a.id === found[0].id), false);

    // Authorized officer acknowledges -> state=ACKNOWLEDGED, grievance status unchanged (RECEIVED), deliveryState still QUEUED
    const ackRes = await alertsPATCH(makeReq('/api/officer/alerts', { action: 'ACKNOWLEDGE', id: found[0].id }, waterCookie, 'PATCH'));
    assert.equal(ackRes.status, 200);
    const acked = (await ackRes.json()).data.alert;
    assert.equal(acked.state, 'ACKNOWLEDGED');
    assert.equal(acked.deliveryState, 'QUEUED');
    assert.equal((await prisma.grievance.findUniqueOrThrow({ where: { id } })).status, 'RECEIVED');

    // Recovery simulation: ticket assigned + progress -> next sync clears alert without duplicate
    await prisma.grievance.update({ where: { id }, data: { assignee: 'OFF-NANDED-01', status: 'IN_PROGRESS' } });
    await prisma.portalEvent.create({ data: { actor: 'OFF-NANDED-01', role: 'officer', action: 'PROGRESS_UPDATE', target: id, kind: 'STATUS', detail: 'Work started' } });
    await syncStaffAlerts(new Date());
    const afterRecovery = await prisma.staffAlert.findMany({ where: { scopeKey: id, kind: 'EARLY_HIGH_RISK' } });
    assert.equal(afterRecovery.length, 1);
    assert.equal(afterRecovery[0].state, 'CLEARED');
  });

  await t.test('T14: POST /api/tts strict allowlist EN/HI/MR & rejects arbitrary/private payloads', async () => {
    for (const lang of ['en', 'hi', 'mr']) {
      const res = await ttsPOST(makeReq('/api/tts', { templateId: 'STATUS_RESOLVED', language: lang }));
      assert.equal(res.status, 200);
      const data = (await res.json()).data;
      assert.equal(data.templateId, 'STATUS_RESOLVED');
      assert.equal(data.language, lang);
      assert.ok(typeof data.text === 'string' && data.text.length > 5);
      assert.equal(data.mode, 'text-only');
      assert.equal(data.audioAvailable, false);
    }
    // Reject arbitrary complaint text / receipt / unknown template
    assert.equal((await ttsPOST(makeReq('/api/tts', { templateId: 'STATUS_RESOLVED', language: 'en', text: 'secret complaint' }))).status, 400);
    assert.equal((await ttsPOST(makeReq('/api/tts', { templateId: 'STATUS_RESOLVED', language: 'en', receipt: 'abc123' }))).status, 400);
    assert.equal((await ttsPOST(makeReq('/api/tts', { templateId: 'ARBITRARY', language: 'en' }))).status, 400);
  });

  await t.test('T15/T16/T17: 40-ticket resolve + stale 409 + 38/1/1 + private receipt + privacy outage 503', async () => {
    const incId = `${RUN}-INC40`;
    incidents.push(incId);
    const memberIds = [];
    for (let i = 0; i < 40; i++) {
      const id = `${RUN}-M${String(i).padStart(2, '0')}`;
      memberIds.push(id);
      tickets.push(id);
    }
    await prisma.incident.create({
      data: {
        id: incId, title: `P3 burst ${RUN}`, categoryId: 'C003', departmentId: 'D002',
        taluka: 'Nanded', locality: `P3Loc-${RUN}`, landmark: 'Water tank',
        membershipRevision: 1, confirmedRevision: 1, confirmedBy: 'OFF-NANDED-01', confirmedAt: new Date(), status: 'CONFIRMED',
      },
    });
    await prisma.$transaction(memberIds.map((id, i) => prisma.grievance.create({
      data: {
        id, categoryId: 'C003', departmentId: 'D002', assignee: 'OFF-NANDED-01', status: 'RECEIVED', priority: 'HIGH',
        descriptionMasked: `Pipe burst ${RUN} #${i}`,
        descriptionEnc: encryptField(`Pipe burst ${RUN} #${i}`, `${id}:description`),
        language: ['en', 'mr', 'hi'][i % 3], taluka: 'Nanded', locality: `P3Loc-${RUN}`,
        landmarkEnc: encryptField('Water tank', `${id}:landmark`),
        dueAt: new Date(Date.now() + 48 * 3600_000), sensitive: false, identityHiding: false, protectedFiling: false,
        phoneHash: `${RUN}-P${i}`, incidentId: incId, workflow: { retrievalEligible: true },
        gateOutcome: 'HUMAN_REVIEW', gateReason: 'MANUAL_APPROVAL_ENABLED',
      },
    })));

    // Stale revision rejected 409
    const rStale = `${RUN}-STALE`; requestIds.push(rStale);
    const staleRes = await resolveIncidentPOST(makeReq('/api/officer/incidents/resolve', {
      incidentId: incId, expectedRevision: 5, requestId: rStale, resolutionText: 'Stale attempt',
    }, waterCookie));
    assert.equal(staleRes.status, 409);

    // Resolve all 40 + idempotent retry
    const rOk = `${RUN}-OK40`; requestIds.push(rOk);
    const okRes = await resolveIncidentPOST(makeReq('/api/officer/incidents/resolve', {
      incidentId: incId, expectedRevision: 1, requestId: rOk, resolutionText: 'Replaced damaged pipe joint.',
    }, waterCookie));
    assert.equal(okRes.status, 200);
    assert.equal((await okRes.json()).data.resolvedCount, 40);
    assert.equal(await prisma.notification.count({ where: { grievanceId: { in: memberIds }, action: 'RESOLVE_CASE' } }), 40);

    const retryRes = await resolveIncidentPOST(makeReq('/api/officer/incidents/resolve', {
      incidentId: incId, expectedRevision: 1, requestId: rOk, resolutionText: 'Replaced damaged pipe joint.',
    }, waterCookie));
    assert.equal((await retryRes.json()).data.idempotentReplay, true);
    assert.equal(await prisma.notification.count({ where: { grievanceId: { in: memberIds }, action: 'RESOLVE_CASE' } }), 40);

    // Citizen A confirms, Citizen B reopens -> 38/1/1
    const citA = `${AUTH_COOKIE_NAME}=${await createAuthToken({ id: `${RUN}-CA`, role: 'citizen', display_name: 'A', department_id: '', phone_hash: `${RUN}-P0` })}`;
    const citB = `${AUTH_COOKIE_NAME}=${await createAuthToken({ id: `${RUN}-CB`, role: 'citizen', display_name: 'B', department_id: '', phone_hash: `${RUN}-P1` })}`;
    assert.equal((await grievanceActionPOST(makeReq('/api/grievances/action', { id: memberIds[0], action: 'CITIZEN_CONFIRM_CLOSURE' }, citA))).status, 200);
    assert.equal((await grievanceActionPOST(makeReq('/api/grievances/action', { id: memberIds[1], action: 'CITIZEN_REOPEN_CASE', comment: 'Still leaking' }, citB))).status, 200);
    assert.equal(await prisma.grievance.count({ where: { incidentId: incId, status: 'RESOLVED' } }), 38);
    assert.equal(await prisma.grievance.count({ where: { incidentId: incId, status: 'CLOSED' } }), 1);
    assert.equal(await prisma.grievance.count({ where: { incidentId: incId, status: 'REOPENED' } }), 1);

    // Private-receipt appeal stays independent
    const privId = `${RUN}-PRIV`; tickets.push(privId);
    const issued = issueReceipt();
    await createTicket({
      id: privId, categoryId: 'C031', departmentId: 'D020', status: 'RESOLVED', priority: 'CRITICAL',
      protectedFiling: true, sensitive: true, identityHiding: true, trackingCodeHash: issued.verifier,
      workflow: { retrievalEligible: false },
    });
    const cookieResp = NextResponse.json({});
    await grantReceipt(cookieResp, privId, issued.verifier);
    const privCookie = `${receiptCookie}=${cookieResp.cookies.get(receiptCookie)?.value}`;
    assert.equal((await grievanceActionPOST(makeReq('/api/grievances/action', { id: privId, action: 'CITIZEN_REOPEN_CASE', comment: 'Need review' }, privCookie))).status, 200);
    assert.equal((await prisma.grievance.findUniqueOrThrow({ where: { id: privId } })).status, 'REOPENED');

    // T17: Privacy outage -> HTTP 503 PRIVACY_SERVICE_UNAVAILABLE, 0 rows written
    const countBefore = await prisma.grievance.count();
    global.__p3NoPii = true;
    try {
      const outRes = await grievanceCreatePOST(makeReq('/api/grievances', {
        description: 'Pipe burst during outage', taluka: 'Nanded', locality: 'Itwara', categoryId: 'C003',
      }, citizenCookie));
      assert.equal(outRes.status, 503);
      assert.equal((await outRes.json()).error.code, 'PRIVACY_SERVICE_UNAVAILABLE');
      assert.equal(await prisma.grievance.count(), countBefore);
    } finally {
      global.__p3NoPii = false;
    }
  });
});
