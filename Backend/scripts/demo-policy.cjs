// Exercises the real update transaction on a V1 development database, then rolls it back.
require('@next/env').loadEnvConfig(process.cwd(), true);
require('./register-ts.cjs');
const assert = require('node:assert/strict');
const { prisma } = require('../src/lib/db.ts');
const { applySnapshot } = require('../src/lib/activatePolicy.ts');
const { loadSnapshot, badMasters, InvalidPolicy } = require('../src/lib/livePolicy.ts');
const { escalate } = require('../src/lib/escalation.ts');
const { workflowOf } = require('../src/lib/portal.ts');
const { designatedOfficer } = require('../src/lib/assignment.ts');
const { encryptField } = require('../src/lib/dataProtection.ts');
const { NextRequest } = require('next/server');
const { AUTH_COOKIE_NAME, createAuthToken } = require('../src/lib/authJwt.ts');
const { retrieveCategoriesHybrid } = require('../src/lib/grievanceRag.ts');
const { resolutionProblem } = require('../src/lib/policyEvidence.ts');
const rollback = Error('Demo complete');
const submittedAt = new Date('2026-12-29');
const id = 'DEMO-' + require('node:crypto').randomUUID();

async function demo(tx) {
  assert.equal(await tx.policyLog.count(), 0, 'Use a V1 development database for the rollback demo.');
  // Bind the route modules to this one disposable transaction, including reads
  // of the current snapshot. No application process or other database is changed.
  require('../src/lib/db.ts').prisma = new Proxy(tx, {
    get(target, key) {
      return key === '$transaction' ? fn => fn(tx) : target[key];
    },
  });
  const officer = await designatedOfficer(tx, 'D001');
  await tx.grievance.create({ data: {
    id, categoryId: 'C001', departmentId: 'D001', assignee: officer.id, status: 'ASSIGNED',
    language: 'en', priority: 'HIGH', descriptionMasked: 'Pothole near square',
    descriptionEnc: encryptField('Pothole near square', id + ':description'),
    taluka: 'Nanded', locality: 'Square', submittedAt, dueAt: new Date('2027-01-03'),
    sensitive: false, identityHiding: false, protectedFiling: false,
  } });
  const count = await tx.grievance.count();
  const notifications = await tx.notification.count();
  const get = () => tx.grievance.findUniqueOrThrow({ where: { id } });
  for (const [version, days] of [['V1',5],['V2',4],['V3',2],['V4',3]]) {
    if (version === 'V3') for (const bad of badMasters) {
      await assert.rejects(loadSnapshot(version, bad), e => { console.log(bad, e.message); return e instanceof InvalidPolicy; });
      assert.equal((await get()).workflow.policy_version, 'V2');
    }
    const snapshot = await loadSnapshot(version);
    await applySnapshot(tx, snapshot);
    const rag = await retrieveCategoriesHybrid('pothole', { disableEmbeddings: true });
    const row = await get();
    assert.equal(rag.candidates[0].row.responsible_department_id, row.departmentId);
    assert.equal(row.departmentId, version === 'V1' ? 'D001' : 'D021');
    assert.ok(row.assignee);
    assert.equal(+row.submittedAt, +submittedAt);
    assert.equal(+row.dueAt, +submittedAt + days * 86400000);
    console.log(version, id, submittedAt.toISOString(), row.departmentId, row.assignee, row.dueAt.toISOString(), row.workflow.missing_fields);
    assert.equal((await applySnapshot(tx, snapshot)).repeated, true);
    assert.equal(await tx.grievance.count(), count);
    assert.equal(await tx.notification.count(), notifications);
  }
  // Submit an incomplete NEW case and finish it through the owner's tracker.
  // Stub only external screening and inference; the policy, SQL and auth are real.
  const safety = require('../src/lib/intakeSafety.ts');
  safety.screenIntake = async fields => ({ fields, reasonCodes: [], protectedFiling: false,
    guardVerdict: 'safe', manualOnly: false, safetyFlagged: false });
  require('../src/lib/embeddings.ts').embedText = async () => null;
  const citizen = await tx.citizen.create({ data: { phoneHash: id, phoneMasked: 'demo' } });
  const token = await createAuthToken({ role: 'citizen', id: citizen.id, display_name: 'Demo',
    department_id: '', phone_hash: id });
  const request = body => new NextRequest('http://localhost/api/grievances', {
    method: 'POST', headers: { cookie: AUTH_COOKIE_NAME + '=' + token, 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  const filing = await require('../src/app/api/grievances/route.ts').POST(request({
    categoryId: 'C001', description: 'Pothole by the park', taluka: 'Mudkhed', locality: 'Park',
    landmark: 'Park', answers: { access_blocked: false, days_seen: 0 },
  }));
  assert.equal(filing.status, 201);
  const fresh = (await filing.json()).data.grievance;
  assert.equal(fresh.departmentId, 'D001');
  assert.equal(fresh.requiresHumanReview, true);
  assert.deepEqual(fresh.invalid_fields, ['days_seen']);
  const reply = await require('../src/app/api/grievances/action/route.ts').POST(request({
    id: fresh.id, action: 'CITIZEN_POLICY_REPLY', answers: { days_seen: 3 },
  }));
  assert.equal(reply.status, 200);
  const updated = (await reply.json()).data.grievance;
  assert.deepEqual(updated.follow_up, []);
  assert.equal(updated.due_at, fresh.dueAt);
  assert.match(await resolutionProblem(tx, fresh.id, updated, 'Repaired'), /before and after/);
  assert.equal(await resolutionProblem(tx, fresh.id, { evidence_mode: 'officer_note' }, 'Repaired'), undefined);
  // V4 work-note case: the officer can record verified answers with the note,
  // but incomplete or stale replies must not resolve the ticket.
  safety.maskFields = async fields => ({ fields, unavailable: false, changed: false });
  const flood = await require('../src/app/api/grievances/route.ts').POST(request({
    categoryId: 'C027', description: 'Storm damage near park', taluka: 'Nanded', locality: 'Park',
  }));
  assert.equal(flood.status, 201);
  const ticket = (await flood.json()).data.grievance;
  const staff = await designatedOfficer(tx, ticket.departmentId);
  const staffToken = await createAuthToken({ role: 'officer', id: staff.id, display_name: 'Test officer',
    department_id: ticket.departmentId });
  const resolve = async answers => {
    const req = request({ id: ticket.id, action: 'RESOLVE_CASE', resolutionText: 'Site inspected and cleared.', answers });
    req.cookies.set(AUTH_COOKIE_NAME, staffToken);
    return require('../src/app/api/grievances/action/route.ts').POST(req);
  };
  assert.equal((await resolve()).status, 409);
  assert.equal((await resolve({ recurring: false })).status, 400);
  assert.equal((await resolve({ recurring: false, channel: 'unknown' })).status, 400);
  assert.equal((await resolve({ recurring: false, channel: 'portal', impact: 'street' })).status, 409);
  const result = await resolve({ recurring: false, channel: 'portal' });
  assert.equal(result.status, 200);
  const resolved = await tx.grievance.findUniqueOrThrow({ where: { id: ticket.id } });
  assert.equal(resolved.status, 'RESOLVED');
  assert.deepEqual(workflowOf(resolved).follow_up, []);
  assert.equal(workflowOf(resolved).policy_answers.recurring, false);
  assert.equal(workflowOf(resolved).policy_answers.channel, 'portal');
  console.log('Verified V4 new intake, local review, tracker follow-up and evidence checks.');
  let row = await get();
  const workflow = workflowOf(row);
  assert.equal(workflow.policy_history.length, 3);
  for (const hours of [12,6,0]) {
    const now = row.dueAt;
    const patch = await escalate(tx, row, workflow, 'deadline', now);
    assert.equal(+patch.dueAt - +now, hours * 3600000);
    row = { ...row, ...patch };
  }
  assert.equal(row.escalationHold, 'SENIOR_REVIEW');
  throw rollback;
}

prisma.$transaction(demo, { timeout: 60000 }).catch(e => {
  if (e !== rollback) throw e;
  console.log('Verified. Demo changes rolled back.');
}).finally(() => prisma.$disconnect());
