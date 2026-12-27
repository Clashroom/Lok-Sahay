const assert = require('node:assert/strict');
const { test } = require('node:test');
const { randomUUID } = require('node:crypto');
const { registerHooks } = require('node:module');
const { readFileSync, existsSync } = require('node:fs');
const { resolve } = require('node:path');
const { pathToFileURL } = require('node:url');
const ts = require('typescript');

// Load .env and set safe test defaults before importing Prisma/routes.
require('@next/env').loadEnvConfig(process.cwd(), true);
process.env.NODE_ENV = 'development';
if (!process.env.AUTH_JWT_SECRET || process.env.AUTH_JWT_SECRET.length < 16) {
  process.env.AUTH_JWT_SECRET = 'phase2-test-secret-phase2-test-secret';
}

// Register TS hook that mocks presidio ONLY (keeping real Prisma, embeddings, vectorStore, policy, routes!).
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
          exports.redactNames = async values => global.__p2NoPii ? null : values;
          exports.checkPresidioHealth = async () => ({
            ok: !global.__p2NoPii,
            status: global.__p2NoPii ? 'UNAVAILABLE' : 'HEALTHY',
            reason: global.__p2NoPii ? 'WORKER_EXITED' : undefined,
            checkedAt: new Date().toISOString(),
            lastSuccessAt: global.__p2NoPii ? null : new Date().toISOString(),
            latencyMs: 1,
          });
          exports.getLastPresidioFailureReason = () => global.__p2NoPii ? 'WORKER_EXITED' : undefined;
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

const { NextRequest } = require('next/server');
const { prisma } = require('@/lib/db');
const { createAuthToken, AUTH_COOKIE_NAME } = require('@/lib/authJwt');
const { encryptField } = require('@/lib/dataProtection');
const {
  POLICY_VERSION,
  evaluateRoutingDecision,
  classifyProtectedAllegation,
  enforcePriority,
} = require('@/lib/policyAgent');
const {
  retrieveCategoriesHybrid,
} = require('@/lib/grievanceRag');
const {
  embedText,
  getActiveEmbeddingMetadata,
} = require('@/lib/embeddings');
const {
  enqueueIndexJob,
  getRetrievalMode,
  grievanceContentRevision,
  processPendingIndexJobs,
  removeSourceVectors,
  searchVectors,
} = require('@/lib/vectorStore');
const {
  analyzeDuplicatePair,
  canonicalPairKey,
  deriveMemoryOutcome,
  validateGroundedMemoryAnswer,
} = require('@/lib/caseAgents');
const { getHealthReport } = require('@/lib/healthChecks');
const { initialize } = require('@/lib/telemetry/provider');
const { withTrace, recordRetrievalMetadata } = require('@/lib/telemetry/tracing');
const { POST: resolveIncidentPOST } = require('@/app/api/officer/incidents/resolve/route');
const { POST: grievanceActionPOST } = require('@/app/api/grievances/action/route');

function makeRequest(path, body, cookie, method = 'POST') {
  return new NextRequest(`http://localhost${path}`, {
    method,
    headers: {
      'content-type': 'application/json',
      cookie: cookie ? `${AUTH_COOKIE_NAME}=${cookie}` : '',
    },
    body: body ? JSON.stringify(body) : undefined,
  });
}

async function createSyntheticGrievance(data) {
  const id = data.id;
  const text = data.descriptionMasked ?? 'A water pipe burst near the tank.';
  return prisma.grievance.create({
    data: {
      id,
      categoryId: data.categoryId ?? 'C003',
      departmentId: data.departmentId ?? 'D002',
      assignee: data.assignee ?? 'OFF-NANDED-01',
      status: data.status ?? 'RECEIVED',
      priority: data.priority ?? 'HIGH',
      descriptionMasked: text,
      descriptionEnc: encryptField(text, `${id}:description`),
      language: data.language ?? 'en',
      taluka: data.taluka ?? 'Nanded',
      locality: data.locality ?? 'Itwara',
      landmarkEnc: data.landmark ? encryptField(data.landmark, `${id}:landmark`) : null,
      submittedAt: data.submittedAt ?? new Date(),
      dueAt: data.dueAt ?? new Date(Date.now() + 2 * 86400000),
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

async function cleanupRun(prefix, extraTicketIds = [], incidentIds = [], requestIds = []) {
  await prisma.incidentAction.deleteMany({
    where: {
      OR: [
        { incidentId: { in: incidentIds } },
        { requestId: { in: requestIds } },
        { incidentId: { startsWith: prefix } },
      ],
    },
  });
  await prisma.incidentProposal.deleteMany({ where: { incidentKey: { startsWith: prefix } } });
  await prisma.incident.deleteMany({ where: { id: { startsWith: prefix } } });
  await prisma.searchDocument.deleteMany({ where: { sourceId: { startsWith: prefix } } });
  await prisma.indexJob.deleteMany({ where: { sourceId: { startsWith: prefix } } });
  await prisma.notification.deleteMany({
    where: { grievanceId: { in: extraTicketIds } },
  });
  await prisma.portalEvent.deleteMany({
    where: {
      OR: [
        { target: { in: [...extraTicketIds, ...incidentIds] } },
        { target: { startsWith: prefix } },
      ],
    },
  });
  await prisma.grievance.deleteMany({
    where: {
      OR: [
        { id: { in: extraTicketIds } },
        { id: { startsWith: prefix } },
      ],
    },
  });
}

test('Phase 2 T01-T16 Acceptance Suite', async t => {
  const runId = `P2T-${randomUUID().slice(0, 8)}`;
  const allTicketIds = [];
  const allIncidentIds = [];
  const allRequestIds = [];

  t.after(async () => {
    global.__p2NoPii = false;
    await cleanupRun(runId, allTicketIds, allIncidentIds, allRequestIds);
    await prisma.$disconnect();
  });

  await t.test('T01: C017 minimum priority enforced & protected reclassification leaves search immediately', async () => {
    assert.equal(enforcePriority('CRITICAL', 'LOW'), 'CRITICAL');
    assert.equal(enforcePriority('HIGH', 'LOW'), 'HIGH');
    assert.equal(enforcePriority('MEDIUM', 'HIGH'), 'HIGH');

    const c017Decision = evaluateRoutingDecision({
      categoryId: 'C017',
      departmentId: 'D020',
      masterMinimum: 'CRITICAL',
      slaDays: 1,
      sensitive: true,
      identityHiding: true,
      protectedFiling: true,
      citizenUrgency: 'LOW',
      rule: 'CREATE_INITIAL',
      actor: 'citizen',
    });
    assert.equal(c017Decision.priority, 'CRITICAL');
    assert.equal(c017Decision.policyVersion, POLICY_VERSION);
    assert.equal(c017Decision.confidence, null);
    assert.equal(c017Decision.protectedFiling, true);

    // Index a routine case, then flip it to protected -> searchVectors must exclude it immediately
    const id = `${runId}-T01-G1`;
    allTicketIds.push(id);
    const row = await createSyntheticGrievance({ id, descriptionMasked: 'Water pipe burst near Itwara tank' });
    const rev = grievanceContentRevision(row);
    const adapter = {
      isAvailable: () => true,
      getMetadata: async () => getActiveEmbeddingMetadata(),
      embed: async (text, mode) => {
        const res = await embedText(text, mode);
        if (!res) throw new Error('INVALID_VECTOR');
        return res;
      },
    };
    await enqueueIndexJob(prisma, 'grievance', id, rev);
    const summary = await processPendingIndexJobs({ embedder: adapter, limit: 10, db: prisma });
    assert.equal(summary.completed >= 1, true);

    const queryVec = await embedText('water pipe burst near tank', 'query');
    assert.ok(queryVec);
    const beforeHits = await searchVectors({
      queryVector: queryVec.vector,
      modelId: queryVec.modelId,
      modelRevision: queryVec.modelRevision,
      preprocessingVersion: queryVec.preprocessingVersion,
      sourceKind: 'grievance',
      departmentId: 'D002',
      topK: 10,
    });
    assert.ok(beforeHits.some(h => h.sourceId === id));

    // Flip to protected WITHOUT running worker removal first
    await prisma.grievance.update({
      where: { id },
      data: { categoryId: 'C017', protectedFiling: true, sensitive: true, identityHiding: true },
    });
    const afterHits = await searchVectors({
      queryVector: queryVec.vector,
      modelId: queryVec.modelId,
      modelRevision: queryVec.modelRevision,
      preprocessingVersion: queryVec.preprocessingVersion,
      sourceKind: 'grievance',
      departmentId: 'D002',
      topK: 10,
    });
    assert.equal(afterHits.some(h => h.sourceId === id), false);
    await removeSourceVectors('grievance', id, prisma);
  });

  await t.test('T02: multi-issue clarification, negation correction, and bribery restriction under C003', async () => {
    const multi = await retrieveCategoriesHybrid('The pipe burst and the streetlight is broken');
    assert.equal(multi.multiIssueDetected, true);
    assert.ok(multi.clarificationPrompt);
    assert.equal(multi.confidence, null);

    const negation = await retrieveCategoriesHybrid('The bus stop is fine, but the pipe beside it burst');
    assert.equal(negation.candidates[0]?.row.category_id, 'C003');
    assert.equal(negation.confidence, null);

    assert.equal(classifyProtectedAllegation('The officer demanded a bribe to repair the pipe.'), 'C031');
    const bribe = await retrieveCategoriesHybrid('The officer demanded a bribe to repair the pipe.');
    assert.equal(bribe.protectedBlocked, true);
    assert.equal(bribe.protectedCategoryId, 'C031');
    assert.equal(bribe.candidates.some(c => c.row.category_id === 'C003'), false);
    assert.ok(bribe.candidates.every(c => c.row.category_id === 'C031'));
  });

  await t.test('T03: EN/MR/HI/mixed pipe burst fixtures retrieve C003 without preset category', async () => {
    const fixtures = [
      'A water pipe burst near the tank.',
      'पाण्याच्या टाकीसमोर पाईप फुटला आहे.',
      'पानी की टंकी के सामने पाइप फट गया है।',
      'पाण्याच्या टाकीजवळ pipe फट गया है।',
    ];
    for (const text of fixtures) {
      const res = await retrieveCategoriesHybrid(text);
      assert.equal(res.protectedBlocked, false);
      assert.equal(res.confidence, null);
      assert.equal(res.candidates[0]?.row.category_id, 'C003', `expected C003 for: ${text}`);
    }
  });

  await t.test('T04: disabling embeddings falls back cleanly to phrase-only with null confidence', async () => {
    const fallback = await retrieveCategoriesHybrid('blocked drain near school', { disableEmbeddings: true });
    assert.equal(fallback.retrievalMode, 'phrase-only');
    assert.equal(fallback.confidence, null);
    assert.equal(fallback.candidates[0]?.row.category_id, 'C008');
  });

  await t.test('T05: idempotent backfill (no dupes), edit invalidates stale rev, model rev mismatch excluded', async () => {
    const id = `${runId}-T05-G1`;
    allTicketIds.push(id);
    const row = await createSyntheticGrievance({ id, descriptionMasked: 'Major pipe burst at Itwara water tank' });
    const rev = grievanceContentRevision(row);
    const adapter = {
      isAvailable: () => true,
      getMetadata: () => ({ modelId: 'm-test', modelRevision: 'rev-1', preprocessingVersion: 'v1', dimension: 4 }),
      embed: async () => ({
        vector: [0.5, 0.5, 0.5, 0.5],
        modelId: 'm-test',
        modelRevision: 'rev-1',
        preprocessingVersion: 'v1',
        dimension: 4,
      }),
    };

    // Enqueue and process twice -> still exactly 1 active SearchDocument row
    await enqueueIndexJob(prisma, 'grievance', id, rev);
    await processPendingIndexJobs({ embedder: adapter, limit: 10, db: prisma });
    await enqueueIndexJob(prisma, 'grievance', id, rev);
    await processPendingIndexJobs({ embedder: adapter, limit: 10, db: prisma });
    assert.equal(await prisma.searchDocument.count({ where: { sourceKind: 'grievance', sourceId: id } }), 1);

    // Incompatible modelRevision must never surface
    const incompatible = await searchVectors({
      queryVector: [0.5, 0.5, 0.5, 0.5],
      modelId: 'm-test',
      modelRevision: 'rev-2',
      preprocessingVersion: 'v1',
      sourceKind: 'grievance',
    });
    assert.equal(incompatible.some(h => h.sourceId === id), false);

    // Edit case without reindexing -> old contentRevision must never surface
    await prisma.grievance.update({
      where: { id },
      data: { descriptionMasked: 'Updated pipe leak description at Itwara tank' },
    });
    const stale = await searchVectors({
      queryVector: [0.5, 0.5, 0.5, 0.5],
      modelId: 'm-test',
      modelRevision: 'rev-1',
      preprocessingVersion: 'v1',
      sourceKind: 'grievance',
    });
    assert.equal(stale.some(h => h.sourceId === id), false);
  });

  await t.test('T06: pending job cannot republish case flipped to protected; index_jobs stores zero narrative', async () => {
    const id = `${runId}-T06-G1`;
    allTicketIds.push(id);
    const secretPhrase = 'SYNTHETIC_SECRET_NARRATIVE_P2_T06';
    const row = await createSyntheticGrievance({ id, descriptionMasked: `Water leak ${secretPhrase}` });
    const rev = grievanceContentRevision(row);
    const job = await enqueueIndexJob(prisma, 'grievance', id, rev);

    // IndexJob must NEVER contain narrative text
    assert.equal(JSON.stringify(job).includes(secretPhrase), false);

    // Flip to protected while job is pending
    await prisma.grievance.update({
      where: { id },
      data: { protectedFiling: true, sensitive: true, categoryId: 'C031', departmentId: 'D020' },
    });

    const adapter = {
      isAvailable: () => true,
      getMetadata: () => ({ modelId: 'm-t06', modelRevision: 'r1', preprocessingVersion: 'v1', dimension: 4 }),
      embed: async () => ({
        vector: [1, 0, 0, 0],
        modelId: 'm-t06',
        modelRevision: 'r1',
        preprocessingVersion: 'v1',
        dimension: 4,
      }),
    };
    const summary = await processPendingIndexJobs({ embedder: adapter, limit: 20, db: prisma });
    assert.ok(summary.skipped >= 1);
    assert.equal(await prisma.searchDocument.count({ where: { sourceKind: 'grievance', sourceId: id } }), 0);
  });

  await t.test('T07 & T08: multilingual duplicate grouping, landmark/asset conflict blocking & declined pairs', async () => {
    const base = { taluka: 'Nanded', locality: 'Itwara', categoryId: 'C003', departmentId: 'D002', submittedAt: new Date() };
    const en = { ...base, id: `${runId}-EN`, descriptionMasked: 'A water pipe burst near the tank.' };
    const mr = { ...base, id: `${runId}-MR`, descriptionMasked: 'पाण्याच्या टाकीसमोर पाईप फुटला आहे.' };
    const hi = { ...base, id: `${runId}-HI`, descriptionMasked: 'पानी की टंकी के सामने पाइप फट गया है।' };
    const otherSite = { ...base, id: `${runId}-STN`, descriptionMasked: 'A water pipe burst behind the railway station.' };
    const pipe12 = { ...base, id: `${runId}-P12`, descriptionMasked: 'Pipe 12 burst near water tank.' };
    const pipe21 = { ...base, id: `${runId}-P21`, descriptionMasked: 'Pipe 21 burst near water tank.' };

    const mrAnalysis = analyzeDuplicatePair(en, mr, new Set(), { rowLandmark: 'Water tank', peerLandmark: 'पाण्याची टाकी' });
    const hiAnalysis = analyzeDuplicatePair(en, hi, new Set(), { rowLandmark: 'Water tank', peerLandmark: 'पानी की टंकी' });
    assert.equal(mrAnalysis.compatible, true);
    assert.equal(hiAnalysis.compatible, true);

    const diffSite = analyzeDuplicatePair(en, otherSite, new Set(), { rowLandmark: 'Water tank', peerLandmark: 'Railway station' });
    assert.equal(diffSite.compatible, false);
    assert.ok(diffSite.conflicts.some(c => c.startsWith('CONFLICTING_SITE') || c === 'CONFLICTING_LANDMARK'));

    const assetConflict = analyzeDuplicatePair(pipe12, pipe21, new Set(), { rowLandmark: 'Water tank', peerLandmark: 'Water tank' });
    assert.equal(assetConflict.compatible, false);
    assert.ok(assetConflict.conflicts.some(c => c.startsWith('CONFLICTING_ASSET_ID')));

    // Previously declined pair stays suppressed
    const declined = new Set([canonicalPairKey(en.id, mr.id)]);
    const suppressed = analyzeDuplicatePair(en, mr, declined, { rowLandmark: 'Water tank', peerLandmark: 'Water tank' });
    assert.equal(suppressed.compatible, false);
    assert.ok(suppressed.reasonCodes.includes('DECLINED_PAIR'));
  });

  await t.test('T09 & T10: outcome evidence labels & grounded citation validation', async () => {
    const inspection = deriveMemoryOutcome({ status: 'Resolved', resolutionText: 'Inspection task created for field team' });
    assert.equal(inspection.label, 'Inspection pending');
    assert.equal(inspection.verifiedFix, false);

    const reported = deriveMemoryOutcome({ status: 'Resolved', resolutionText: 'Crew replaced the leaking pipe joint' });
    assert.equal(reported.label, 'Repair reported');
    assert.equal(reported.verifiedFix, false);

    const confirmed = deriveMemoryOutcome({
      status: 'Closed',
      resolutionText: 'Crew replaced the leaking pipe joint',
      closureResolved: true,
    });
    assert.equal(confirmed.label, 'Citizen-confirmed repair');
    assert.equal(confirmed.verifiedFix, true);

    const reopened = deriveMemoryOutcome({ status: 'Reopened', resolutionText: 'Leak returned after repair' });
    assert.equal(reopened.label, 'Reopened');
    assert.equal(reopened.verifiedFix, false);

    const unverified = deriveMemoryOutcome({ status: 'Closed', resolutionText: '' });
    assert.equal(unverified.label, 'Outcome unverified');
    assert.equal(unverified.verifiedFix, false);

    // Unsupported IDs rejected cleanly
    const check = validateGroundedMemoryAnswer('Follow GRV26A99999 and DEMO-014', new Set(['DEMO-014']));
    assert.equal(check.ok, false);
    assert.deepEqual(check.unsupportedIds, ['GRV26A99999']);
  });

  await t.test('T11, T12, T13, T14, T15: 40-report confirmed incident, retry, stale 409, individual appeals', async () => {
    const waterOfficer = await createAuthToken({
      id: 'OFF-NANDED-01', role: 'officer', display_name: 'Water Officer', department_id: 'D002',
    });
    const incidentId = `${runId}-INC40`;
    allIncidentIds.push(incidentId);

    // Create 40 tickets linked to an initially UNCONFIRMED incident
    const memberIds = [];
    for (let i = 0; i < 40; i++) {
      const tid = `${runId}-M${String(i).padStart(2, '0')}`;
      memberIds.push(tid);
      allTicketIds.push(tid);
    }
    await prisma.incident.create({
      data: {
        id: incidentId,
        title: 'Itwara tank pipe burst',
        categoryId: 'C003',
        departmentId: 'D002',
        taluka: 'Nanded',
        locality: 'Itwara',
        landmark: 'Water tank',
        membershipRevision: 1,
        confirmedRevision: null,
        status: 'PROPOSED',
      },
    });
    await prisma.$transaction(
      memberIds.map((id, i) => prisma.grievance.create({
        data: {
          id,
          categoryId: 'C003',
          departmentId: 'D002',
          assignee: 'OFF-NANDED-01',
          status: 'RECEIVED',
          priority: 'HIGH',
          descriptionMasked: `Water pipe burst near tank report ${i + 1}`,
          descriptionEnc: encryptField(`Water pipe burst near tank report ${i + 1}`, `${id}:description`),
          language: i % 3 === 0 ? 'en' : i % 3 === 1 ? 'mr' : 'hi',
          taluka: 'Nanded',
          locality: 'Itwara',
          landmarkEnc: encryptField('Water tank', `${id}:landmark`),
          submittedAt: new Date(Date.now() - 3600_000 + i * 1000),
          dueAt: new Date(Date.now() + 2 * 86400_000),
          sensitive: false,
          identityHiding: false,
          protectedFiling: false,
          phoneHash: `hash-${runId}-${i}`,
          incidentId,
          workflow: { retrievalEligible: true },
          gateOutcome: 'HUMAN_REVIEW',
          gateReason: 'MANUAL_APPROVAL_ENABLED',
        },
      })),
    );

    // T11: unconfirmed incident resolve -> HTTP 409 INCIDENT_NOT_CONFIRMED, 0 writes
    const reqUnconf = `${runId}-req-unconf`;
    allRequestIds.push(reqUnconf);
    const resUnconf = await resolveIncidentPOST(makeRequest('/api/officer/incidents/resolve', {
      incidentId, expectedRevision: 1, requestId: reqUnconf, resolutionText: 'Attempt before confirm',
    }, waterOfficer));
    assert.equal(resUnconf.status, 409);
    assert.equal((await resUnconf.json()).error.code, 'INCIDENT_NOT_CONFIRMED');
    assert.equal(await prisma.grievance.count({ where: { incidentId, status: 'RESOLVED' } }), 0);

    // Confirm exact set at revision 1
    await prisma.incident.update({
      where: { id: incidentId },
      data: { status: 'CONFIRMED', confirmedRevision: 1, confirmedBy: 'OFF-NANDED-01', confirmedAt: new Date() },
    });

    // T13: stale revision -> HTTP 409 STALE_INCIDENT_REVISION, 0 partial writes
    const reqStale = `${runId}-req-stale`;
    allRequestIds.push(reqStale);
    const resStale = await resolveIncidentPOST(makeRequest('/api/officer/incidents/resolve', {
      incidentId, expectedRevision: 99, requestId: reqStale, resolutionText: 'Stale revision attempt',
    }, waterOfficer));
    assert.equal(resStale.status, 409);
    assert.equal((await resStale.json()).error.code, 'STALE_INCIDENT_REVISION');
    assert.equal(await prisma.grievance.count({ where: { incidentId, status: 'RESOLVED' } }), 0);

    // T12: resolve confirmed 40-ticket incident once
    const reqId = `${runId}-req-40`;
    allRequestIds.push(reqId);
    const resResolve = await resolveIncidentPOST(makeRequest('/api/officer/incidents/resolve', {
      incidentId,
      expectedRevision: 1,
      requestId: reqId,
      resolutionText: 'Crew replaced the leaking pipe joint and verified water flow.',
    }, waterOfficer));
    assert.equal(resResolve.status, 200);
    const body1 = (await resResolve.json()).data;
    assert.equal(body1.resolvedCount, 40);
    assert.equal(body1.idempotentReplay, false);
    assert.equal(await prisma.grievance.count({ where: { incidentId, status: 'RESOLVED' } }), 40);
    assert.equal(await prisma.notification.count({ where: { grievanceId: { in: memberIds }, action: 'RESOLVE_CASE' } }), 40);
    assert.equal(await prisma.incidentAction.count({ where: { incidentId } }), 1);

    // Identical retry -> idempotentReplay: true, ZERO extra notifications/actions
    const resRetry = await resolveIncidentPOST(makeRequest('/api/officer/incidents/resolve', {
      incidentId,
      expectedRevision: 1,
      requestId: reqId,
      resolutionText: 'Crew replaced the leaking pipe joint and verified water flow.',
    }, waterOfficer));
    assert.equal(resRetry.status, 200);
    assert.equal((await resRetry.json()).data.idempotentReplay, true);
    assert.equal(await prisma.notification.count({ where: { grievanceId: { in: memberIds }, action: 'RESOLVE_CASE' } }), 40);
    assert.equal(await prisma.incidentAction.count({ where: { incidentId } }), 1);

    // Reuse requestId with different payload -> HTTP 409 REQUEST_ID_CONFLICT
    const resConflict = await resolveIncidentPOST(makeRequest('/api/officer/incidents/resolve', {
      incidentId, expectedRevision: 1, requestId: reqId, resolutionText: 'Different resolution note',
    }, waterOfficer));
    assert.equal(resConflict.status, 409);
    assert.equal((await resConflict.json()).error.code, 'REQUEST_ID_CONFLICT');

    // T14: Citizen A confirms closure, Citizen B disputes/reopens -> 38 resolved, 1 closed, 1 reopened
    const citizenA = await createAuthToken({
      id: `citizen-${runId}-0`, role: 'citizen', display_name: 'Citizen A', department_id: '', phone_hash: `hash-${runId}-0`,
    });
    const citizenB = await createAuthToken({
      id: `citizen-${runId}-1`, role: 'citizen', display_name: 'Citizen B', department_id: '', phone_hash: `hash-${runId}-1`,
    });
    const resA = await grievanceActionPOST(makeRequest('/api/grievances/action', {
      id: memberIds[0], action: 'CITIZEN_CONFIRM_CLOSURE',
    }, citizenA));
    assert.equal(resA.status, 200);
    const resB = await grievanceActionPOST(makeRequest('/api/grievances/action', {
      id: memberIds[1], action: 'CITIZEN_REOPEN_CASE', comment: 'Leak still visible near valve.',
    }, citizenB));
    assert.equal(resB.status, 200);

    assert.equal(await prisma.grievance.count({ where: { incidentId, status: 'RESOLVED' } }), 38);
    assert.equal(await prisma.grievance.count({ where: { incidentId, status: 'CLOSED' } }), 1);
    assert.equal(await prisma.grievance.count({ where: { incidentId, status: 'REOPENED' } }), 1);

    // Separate protected private-receipt appeal remains completely independent
    const { NextResponse } = require('next/server');
    const { issueReceipt, grantReceipt, receiptCookie } = require('@/lib/privateReceipt');
    const privId = `${runId}-PRIV`;
    allTicketIds.push(privId);
    const issued = issueReceipt();
    await createSyntheticGrievance({
      id: privId,
      categoryId: 'C031',
      departmentId: 'D020',
      status: 'RESOLVED',
      priority: 'CRITICAL',
      protectedFiling: true,
      sensitive: true,
      identityHiding: true,
      trackingCodeHash: issued.verifier,
      workflow: { retrievalEligible: false },
    });
    const cookieResp = NextResponse.json({});
    await grantReceipt(cookieResp, privId, issued.verifier);
    const receiptToken = cookieResp.cookies.get(receiptCookie)?.value;
    assert.ok(receiptToken);
    const privReq = new NextRequest('http://localhost/api/grievances/action', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        cookie: `${receiptCookie}=${receiptToken}`,
      },
      body: JSON.stringify({
        id: privId, action: 'CITIZEN_REOPEN_CASE', comment: 'Protected issue requires further review.',
      }),
    });
    const privRes = await grievanceActionPOST(privReq);
    assert.equal(privRes.status, 200);
    assert.equal((await prisma.grievance.findUniqueOrThrow({ where: { id: privId } })).status, 'REOPENED');
    // Confirm the 40-ticket incident counts are unchanged
    assert.equal(await prisma.grievance.count({ where: { incidentId, status: 'RESOLVED' } }), 38);
    assert.equal(await prisma.grievance.count({ where: { incidentId, status: 'CLOSED' } }), 1);
    assert.equal(await prisma.grievance.count({ where: { incidentId, status: 'REOPENED' } }), 1);
  });

  await t.test('T16: honest retrievalMode, health report shape & eligible-only telemetry metadata', async () => {
    const mode = await getRetrievalMode({ db: prisma });
    assert.ok(['pgvector', 'postgres-json-cosine', 'in-memory-fallback', 'phrase-only'].includes(mode));
    // Local PG16 has no pgvector extension -> must NOT falsely advertise 'pgvector'
    assert.equal(mode, 'postgres-json-cosine');

    const report = await getHealthReport(true);
    assert.ok(['HEALTHY', 'DEGRADED', 'UNAVAILABLE'].includes(report.status));
    assert.equal(report.retrievalMode, mode);
    assert.ok('embeddings' in report.services);
    assert.ok('vectorStore' in report.services);
    assert.ok('modelId' in report.embedding);
    // Ensure no secret/path leakage
    const serialized = JSON.stringify(report);
    assert.doesNotMatch(serialized, /DATABASE_URL|AUTH_JWT_SECRET|L:\\\\|C:\\\\/i);

    // Telemetry metadata helper must attach safe metadata and omit private text
    const spans = [];
    const origInfo = console.info;
    console.info = line => { try { spans.push(JSON.parse(line)); } catch {} };
    const prevObs = {
      enabled: process.env.OBSERVABILITY_ENABLED,
      provider: process.env.OBSERVABILITY_PROVIDER,
      rate: process.env.OBSERVABILITY_SAMPLE_RATE,
    };
    process.env.OBSERVABILITY_ENABLED = 'true';
    process.env.OBSERVABILITY_PROVIDER = 'console';
    process.env.OBSERVABILITY_SAMPLE_RATE = '1';
    delete global.lokSahayTelemetry;
    try {
      await withTrace('memory-agent', new Request('http://localhost/api/officer/memory'),
        { protectedFiling: false },
        async () => {
          recordRetrievalMetadata({
            mode,
            modelId: report.embedding.modelId,
            modelRevision: report.embedding.modelRevision,
            policyVersion: POLICY_VERSION,
            reasonCodes: ['ROUTINE_CATEGORY_MATCH'],
            durationMs: 12,
            candidateCount: 3,
            restrictedExcluded: 1,
            agreementLabel: 'Both methods agree',
          });
          return new Response('ok');
        },
        Date.now(),
      );
      await initialize()?.flush();
      assert.equal(spans.length, 1);
      assert.equal(spans[0].attributes['retrieval.mode'], mode);
      assert.equal(spans[0].attributes['policy.version'], POLICY_VERSION);
      assert.equal(spans[0].attributes['rag.agreement_label'], 'Both methods agree');
    } finally {
      console.info = origInfo;
      for (const [k, v] of [['OBSERVABILITY_ENABLED', prevObs.enabled],
        ['OBSERVABILITY_PROVIDER', prevObs.provider],
        ['OBSERVABILITY_SAMPLE_RATE', prevObs.rate]]) {
        if (v === undefined) delete process.env[k];
        else process.env[k] = v;
      }
      delete global.lokSahayTelemetry;
    }
  });
});
