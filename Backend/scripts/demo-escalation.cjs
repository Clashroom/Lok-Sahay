const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
require('./register-ts.cjs');
require('@next/env').loadEnvConfig(process.cwd(), true);
if (process.env.NODE_ENV === 'production' || process.env.DEMO_AUTH_ENABLED === 'false') {
  throw new Error('Local demo database only');
}
const { prisma } = require('../src/lib/db.ts');
const { createAuthToken, AUTH_COOKIE_NAME } = require('../src/lib/authJwt.ts');
const { encryptField } = require('../src/lib/dataProtection.ts');
const { checkDeadlines } = require('../src/lib/notificationWorker.ts');
const origin = 'http://localhost:' + (process.env.PORTAL_TEST_PORT || '5173');
const admin = 'ADM-NANDED-01', duty = 'OFF-NANDED-01', sup = 'SUP-D002-01', senior = 'SR-D002-01';
const cookies = new Map();
const phoneHash = randomUUID();
const ids = [];

async function call(path, user, body, expected = 200) {
  const res = await fetch(origin + '/api/' + path, {
    method: body ? 'POST' : 'GET', headers: { origin, cookie: cookies.get(user) || '', 'content-type': 'application/json' },
    body: body && JSON.stringify(body),
  });
  const json = await res.json();
  assert.equal(res.status, expected, path + ': ' + (json.error?.message ?? res.status));
  if (path === 'auth/login') cookies.set(user, res.headers.get('set-cookie').split(';')[0]);
  return json.data;
}

async function fixture(priority, assignee) {
  const id = 'DEMO-' + randomUUID().toUpperCase(), fileId = randomUUID();
  const submittedAt = new Date(Date.now() - 86400000);
  const dueAt = new Date(Date.now() + 86400000);
  await prisma.grievance.create({ data: {
    id, priority, assignee, departmentId: 'D002', categoryId: 'C003', phoneHash, submittedAt, dueAt,
    descriptionMasked: 'Leaking water line', descriptionEnc: encryptField('Leaking water line', id + ':description'),
    sensitive: false, protectedFiling: false, identityHiding: false, language: 'en', taluka: 'Nanded', locality: 'Depot',
    workflow: { retrievalEligible: false },
    attachments: { create: { id: fileId, name: 'inspection.txt', content: encryptField('Inspection', id + ':file:' + fileId) } },
  } });
  ids.push(id);
  const act = (user, action, fields, status) => call('grievances/action', user, { id, action, ...fields }, status);
  const notices = async user => (await call('notifications', user)).items.filter(n => n.grievanceId === id);
  const desk = (user, status) => call('officer/workspace?ticketId=' + id, user, null, status);
  const read = () => prisma.grievance.findUniqueOrThrow({ where: { id } });
  const resolve = user => act(user, 'RESOLVE_CASE', { resolutionText: 'Valve replaced' });
  const dispute = (cycle, status) => act('citizen', 'CITIZEN_REOPEN_CASE', { comment: 'Leak remains at the valve', cycle }, status);
  return { id, act, desk, notices, read, resolve, dispute, fileId, submittedAt, dueAt };
}

async function main() {
  for (const user of [admin, duty, sup, senior]) await call('auth/login', user, { officerId: user, password: 'demo' });
  cookies.set('citizen', AUTH_COOKIE_NAME + '=' + await createAuthToken({
    id: randomUUID(), role: 'citizen', phone_hash: phoneHash, display_name: 'Test citizen', department_id: '',
  }));
  const a = await fixture('MEDIUM', duty);
  await a.resolve(duty);
  await a.act('citizen', 'CITIZEN_CONFIRM_CLOSURE');
  await a.dispute(0);
  await a.dispute(0, 409);
  const first = await a.read();
  assert.equal(first.status, 'REOPENED');
  assert.equal(first.assignee, sup);
  assert.equal(first.slaCycle, 1);
  assert.equal((await a.notices(sup)).filter(n => n.action === 'ESCALATION_ASSIGNED').length, 1);
  await a.desk(duty, 404);
  await a.desk(senior, 404);
  await checkDeadlines(a.id, new Date(+first.dueAt - 1));
  assert.equal((await a.read()).assignee, sup);
  const clock = new Date(+first.dueAt + 1000);
  await Promise.all([checkDeadlines(a.id, clock), checkDeadlines(a.id, clock)]);
  await checkDeadlines(a.id, clock);
  const second = await a.read();
  assert.equal(second.slaCycle, 2);
  assert.equal(second.assignee, senior);
  assert.deepEqual(second.submittedAt, a.submittedAt);
  assert.ok(second.dueAt > clock);
  await a.desk(sup, 404);
  const record = await a.desk(senior);
  assert.equal(record.attachments[0].id, a.fileId);
  assert.equal((await a.notices(senior)).filter(n => n.action === 'SLA_BREACH').length, 1);
  assert.equal((await a.notices('citizen')).filter(n => n.action === 'SLA_BREACH').length, 0);
  const timeline = (await call('track?id=' + a.id, 'citizen')).grievance.timeline_events;
  assert.deepEqual(timeline.map(e => e.id), record.timeline_events.map(e => e.id));
  assert.deepEqual(record.timeline_events.filter(e => e.trigger).map(e => e.next_owner), [sup, senior]);
  assert.deepEqual(timeline.filter(e => e.trigger).map(e => e.previous_deadline),
    [a.dueAt.toISOString(), first.dueAt.toISOString()]);
  assert.ok(timeline.some(e => e.detail.includes('Leak remains')));
  console.log(a.id, '· Original evidence retained');
  console.log(a.submittedAt.toISOString(), 'Filed with', duty, '· Due', a.dueAt.toISOString());
  for (const e of timeline) console.log(e.timestamp, e.title, '-', e.detail);
  await checkDeadlines(a.id, second.dueAt);
  await checkDeadlines(a.id, second.dueAt);
  assert.equal((await a.read()).escalationHold, 'SENIOR_REVIEW');
  await a.desk(senior, 404);
  assert.equal((await a.notices(admin)).filter(n => n.action === 'HUMAN_INTERVENTION').length, 1);
  console.log(second.dueAt.toISOString(), 'Senior deadline missed: admin intervention required');

  const b = await fixture('HIGH', sup);
  await b.resolve(sup);
  await b.dispute(0);
  assert.equal((await b.read()).escalationHold, 'PRIORITY_REVIEW');
  await b.desk(sup, 404);
  await b.desk(senior, 404);
  assert.equal((await b.notices(admin)).filter(n => n.action === 'PRIORITY_REVIEW').length, 1);
  await b.act(admin, 'RESOLVE_CASE', { resolutionText: 'Not allowed' }, 409);
  const approve = { cycle: 1, note: 'Inspected the evidence. Check the valve again.' };
  await b.act(admin, 'APPROVE_ESCALATION', approve);
  await b.act(admin, 'APPROVE_ESCALATION', approve, 409);
  assert.equal((await b.read()).assignee, senior);
  assert.equal((await b.notices(senior)).filter(n => n.action === 'ESCALATION_ASSIGNED').length, 1);
  await b.resolve(senior);
  await b.dispute(0, 409);
  console.log('PASS: high-priority dispute held for admin, released to senior exactly once.');

  const c = await fixture('MEDIUM', duty);
  await checkDeadlines(c.id, c.dueAt);
  assert.equal((await c.read()).assignee, sup);
  await c.resolve(sup);
  await c.dispute(1);
  assert.equal((await c.read()).assignee, senior);
  console.log('PASS: duty officer timeout and supervisor dispute.');
}

main().catch(error => { console.error(error); process.exitCode = 1; }).finally(async () => {
  await prisma.portalEvent.deleteMany({ where: { target: { in: ids } } });
  await prisma.grievance.deleteMany({ where: { id: { in: ids } } });
  await prisma.$disconnect();
});
