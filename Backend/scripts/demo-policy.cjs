// Exercises real policy routes on a development database, then rolls all changes back.
require('@next/env').loadEnvConfig(process.cwd(), true);
require('./register-ts.cjs');
const assert = require('node:assert/strict');
const { prisma } = require('../src/lib/db.ts');
const { applySnapshot } = require('../src/lib/activatePolicy.ts');
const { activePolicy, evaluatePolicy, policyDetails, loadSnapshot, badMasters } = require('../src/lib/livePolicy.ts');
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
  // Bind the route modules to this one disposable transaction, including reads
  // of the current snapshot. No application process or other database is changed.
  require('../src/lib/db.ts').prisma = new Proxy(tx, {
    get(target, key) {
      return key === '$transaction' ? fn => fn(tx).catch(error => {
        if (error.name !== 'InvalidPolicy') console.error(error);
        throw error;
      }) : target[key];
    },
  });
  const start = await activePolicy();
  const baseline = evaluatePolicy(start, start.categories.find(c => c.category_id === 'C001'), 'Nanded', submittedAt);
  const officer = await designatedOfficer(tx, baseline.departmentId);
  await tx.grievance.create({ data: {
    id, categoryId: 'C001', departmentId: baseline.departmentId, assignee: officer.id, status: 'ASSIGNED',
    language: 'en', priority: 'HIGH', descriptionMasked: 'Pothole near square',
    descriptionEnc: encryptField('Pothole near square', id + ':description'),
    taluka: 'Nanded', locality: 'Square', submittedAt, dueAt: baseline.dueAt, workflow: policyDetails(baseline),
    sensitive: false, identityHiding: false, protectedFiling: false,
  } });
  const count = await tx.grievance.count();
  const caseNotifications = () => tx.notification.count({ where: { grievanceId: id } });
  const notifications = await caseNotifications();
  const get = () => tx.grievance.findUniqueOrThrow({ where: { id } });
  const admin = await createAuthToken({ role: 'admin', id: 'ADM-NANDED-01', display_name: 'Demo', department_id: 'D020' });
  const policyRoute = require('../src/app/api/admin/policy/route.ts');
  const adminRequest = body => new NextRequest('http://localhost/api/admin/policy', {
    method: body ? 'POST' : 'GET', headers: { cookie: AUTH_COOKIE_NAME + '=' + admin, 'content-type': 'application/json' },
    body: body && JSON.stringify(body),
  });
  const activate = body => policyRoute.POST(adminRequest(body));
  let changes = 0;
  const sequence = [['V2',4], ['V3',2], ['V4',3]];
  if (start.version === 'V1') sequence.unshift(['V1',5]);
  for (const [version, days] of sequence) {
    if (version === 'V3') for (const bad of badMasters) {
      const before = await tx.policyLog.count();
      const rejected = await activate({ version, bad });
      assert.equal(rejected.status, 400);
      console.log(bad, (await rejected.json()).error.message);
      assert.equal(await tx.policyLog.count(), before);
      assert.equal((await get()).workflow.policy_version, 'V2');
    }
    const activation = await activate({ version });
    assert.equal(activation.status, 200);
    if (!(await activation.json()).data.repeated) changes++;
    const lab = (await (await policyRoute.GET(adminRequest())).json()).data;
    assert.equal(lab.version, version);
    assert.equal(lab.directory.categories.filter(row => !row.category_id.startsWith('P')).length, new Map([
      ['V1', 33], ['V2', 40], ['V3', 50], ['V4', 60],
    ]).get(version));
    assert.ok(lab.directory.categories.every(row => row.policy_version === version));
    const rag = await retrieveCategoriesHybrid('pothole', { disableEmbeddings: true });
    const row = await get();
    assert.equal(rag.candidates[0].row.responsible_department_id, row.departmentId);
    assert.equal(row.departmentId, version === 'V1' ? 'D001' : 'D021');
    assert.ok(row.assignee);
    assert.equal(+row.submittedAt, +submittedAt);
    assert.equal(+row.dueAt, +submittedAt + days * 86400000);
    console.log(version, id, submittedAt.toISOString(), row.departmentId, row.assignee, row.dueAt.toISOString(), row.workflow.missing_fields);
    assert.equal((await (await activate({ version })).json()).data.repeated, true);
    assert.equal(await tx.grievance.count(), count);
    assert.equal(await caseNotifications(), notifications);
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
  assert.equal(workflow.policy_history.length, changes);
  for (const hours of [12,6,0]) {
    const now = row.dueAt;
    const patch = await escalate(tx, row, workflow, 'deadline', now);
    assert.equal(+patch.dueAt - +now, hours * 3600000);
    row = { ...row, ...patch };
  }
  assert.equal(row.escalationHold, 'SENIOR_REVIEW');
  const lockedCase = await tx.grievance.create({ data: {
    id: id + '-locked', categoryId: 'C001', departmentId: 'D001', status: 'PENDING_REVIEW', routingLocked: true,
    language: 'en', priority: 'HIGH', descriptionMasked: 'Synthetic locked report',
    descriptionEnc: encryptField('Synthetic locked report', id + '-locked:description'),
    taluka: 'Nanded', locality: 'Square', submittedAt, dueAt: new Date('2027-01-03'),
    sensitive: false, identityHiding: false, protectedFiling: false,
  } });
  const lateCategory = await tx.grievance.create({ data: {
    id: id + '-later', categoryId: 'C060', departmentId: 'D020', status: 'PENDING_REVIEW',
    language: 'en', priority: 'CRITICAL', descriptionMasked: 'Restricted',
    descriptionEnc: encryptField('Synthetic protected report', id + '-later:description'),
    taluka: 'Nanded', locality: 'Restricted', submittedAt, dueAt: new Date('2026-12-30'),
    sensitive: true, identityHiding: true, protectedFiling: true,
  } });
  const switchBack = await activate({ version: 'V2' });
  assert.equal(switchBack.status, 200);
  const unavailable = await tx.grievance.findUniqueOrThrow({ where: { id: lateCategory.id } });
  const unavailableWorkflow = workflowOf(unavailable);
  assert.equal(unavailable.categoryId, 'C060');
  assert.deepEqual(unavailable.dueAt, lateCategory.dueAt);
  assert.equal(unavailable.identityHiding, true);
  assert.equal(unavailable.assignee, null);
  assert.equal(unavailableWorkflow.policy_category_unavailable, true);
  assert.match(await resolutionProblem(tx, unavailable.id, unavailableWorkflow, 'Demo note'), /Classify this case/);
  const locked = await tx.grievance.findUniqueOrThrow({ where: { id: lockedCase.id } });
  assert.equal(locked.departmentId, lockedCase.departmentId);
  assert.equal(locked.routingLocked, true);
  assert.equal(locked.gateOutcome, 'HUMAN_REVIEW');
  assert.deepEqual(await tx.grievance.findUniqueOrThrow({ where: { id: resolved.id } }), resolved);
  await applySnapshot(tx, await loadSnapshot('V4'));
  const restored = await tx.grievance.findUniqueOrThrow({ where: { id: lateCategory.id } });
  assert.equal(workflowOf(restored).policy_category_unavailable, false);
  assert.equal(restored.identityHiding, true);
  console.log('Verified V4 → V2 → V4, including retired category review and unchanged resolved history.');
  throw rollback;
}

prisma.$transaction(demo, { timeout: 60000 }).catch(e => {
  if (e !== rollback) throw e;
  console.log('Verified. Demo changes rolled back.');
}).finally(() => prisma.$disconnect());
