const assert = require('node:assert/strict');
const { test } = require('node:test');
const { registerHooks } = require('node:module');
const { readFileSync, existsSync } = require('node:fs');
const { resolve } = require('node:path');
const { pathToFileURL } = require('node:url');
const ts = require('typescript');

// Invoke the actual request handler locally to capture the terminal-only OTP.
registerHooks({
  resolve(id, ctx, next) {
    if (id.startsWith('@/')) id = pathToFileURL(resolve('src', id.slice(2) + '.ts')).href;
    if (id.startsWith('.') && ctx.parentURL?.endsWith('.ts')) {
      const url = new URL(id + '.ts', ctx.parentURL);
      if (existsSync(url)) id = url.href;
    }
    if (id.startsWith('file:')) return { url: id, shortCircuit: true, format: 'commonjs' };
    return next(id, ctx);
  },
  load(url, ctx, next) {
    if (!url.endsWith('.ts')) return next(url, ctx);
    return { shortCircuit: true, format: 'commonjs', source: ts.transpileModule(
      readFileSync(new URL(url), 'utf8'),
      { compilerOptions: { esModuleInterop: true, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } },
    ).outputText };
  },
});

process.env.NODE_ENV = 'development';
require('@next/env').loadEnvConfig(process.cwd(), true);
const { prisma } = require('../src/lib/db.ts');
const { POST } = require('../src/app/api/citizen/otp/request/route.ts');
// Vite may listen on ::1 (npm run dev) or 127.0.0.1 (PowerShell launcher).
const origin = 'http://localhost:' + (process.env.PORTAL_TEST_PORT || '5173');
async function call(path, body, cookie = '', status = 200, method = body ? 'POST' : 'GET') {
  const response = await fetch(origin + '/api/' + path, {
    method, headers: { origin, cookie, ...(!(body instanceof FormData) && { 'content-type': 'application/json' }) },
    body: body instanceof FormData ? body : body && JSON.stringify(body),
  });
  const json = await response.json();
  assert.equal(response.status, status, path + ' ' + (json.error?.message ?? response.status));
  if (Array.isArray(json.data)) return json.data;
  return { ...json.data, cookie: response.headers.get('set-cookie')?.split(';')[0] };
}

test('frontend proxy serves health and linked intake directories', async () => {
  const [health, categories, departments, locations] = await Promise.all(
    ['health', 'categories', 'departments', 'locations'].map(path => call(path)),
  );
  assert.equal(health.status, 'ok');
  const roads = categories.find(row => row.category_id === 'C001');
  assert.ok(departments.some(row => row.department_id === roads.responsible_department_id));
  assert.ok(locations.localitiesByTaluka.Nanded.length > 0);
});

test('local OTP, JWT, intake, tracking, staff resolution, closure and audit', async t => {
  const aadhaar = '00' + String(Date.now()).slice(-10);
  const marker = 'Portal test ' + crypto.randomUUID();
  const roadsId = 'TEST-ROADS-' + crypto.randomUUID().toUpperCase();
  const tickets = [];
  const incidents = [];
  t.after(async () => {
    await prisma.user.deleteMany({ where: { id: roadsId } });
    await prisma.callback.deleteMany({ where: { topic: marker } });
    await prisma.portalEvent.deleteMany({ where: { target: { in: [...tickets, ...incidents] } } });
    await prisma.grievance.deleteMany({ where: { id: { in: tickets } } });
    const { hash } = require('../src/lib/citizenAuth.ts').identitySchema.parse({ aadhaar });
    await prisma.citizen.deleteMany({ where: { phoneHash: hash } });
    await prisma.$disconnect();
  });
  const request = await call('citizen/otp/request', { aadhaar });
  assert.equal(request.sent, true);
  assert.equal(request.demoOtp, undefined);
  const logger = t.mock.method(console, 'info', () => {});
  const result = await POST(new Request(origin, { method: 'POST', body: JSON.stringify({ aadhaar }) }));
  logger.mock.restore();
  assert.equal(result.status, 200);
  const line = logger.mock.calls.at(-1).arguments[0];
  assert.ok(!line.includes(aadhaar));
  const otp = line.match(/: (\d{6}) /)[1];
  await call('citizen/otp/verify', { aadhaar, otp: '000000' }, '', 401);
  const citizen = (await call('citizen/otp/verify', { aadhaar, otp })).cookie;
  await call('citizen/otp/verify', { aadhaar, otp }, '', 401);
  assert.equal((await call('auth/me', null, citizen)).user.role, 'citizen');
  await call('officer/workspace', null, citizen, 403);
  const form = { description: marker, taluka: 'Nanded', locality: marker, categoryId: 'C001' };
  await call('grievances', form, '', 401);
  const upload = new FormData();
  upload.set('details', JSON.stringify(form));
  upload.append('files', new Blob([marker]), 'evidence.txt');
  const { id } = (await call('grievances', upload, citizen, 201)).grievance;
  tickets.push(id);
  const protectedId = (await call('grievances', { ...form, protectedFiling: true }, citizen, 201)).grievance.id;
  tickets.push(protectedId);
  const mine = async () => (await call('citizen/grievances', null, citizen)).grievances;
  assert.deepEqual((await mine()).map(g => g.grievance_id), [id]);
  assert.equal((await call('track?id=' + id)).grievance.complaint_text, '');
  assert.equal((await call('track?id=' + protectedId)).grievance.broad_location_locality, '');
  assert.equal((await call('track?id=' + id, null, citizen)).grievance.complaint_text, marker);
  // The seed has only a water officer. Add a roads officer for this test's C001 filings.
  const waterId = 'OFF-NANDED-01';
  const seeded = await prisma.user.findUniqueOrThrow({ where: { id: waterId } });
  await prisma.user.create({ data: { id: roadsId, displayName: 'Test roads officer',
    role: 'OFFICER', departmentId: 'D001', passwordHash: seeded.passwordHash } });
  const staff = (await call('auth/login', { officerId: roadsId, password: 'demo' })).cookie;
  assert.equal((await call('auth/me', null, staff)).user.role, 'officer');
  await call('admin/callbacks', null, staff, 403);
  const admin = (await call('auth/login', { officerId: 'ADM-NANDED-01', password: 'demo' })).cookie;
  const notices = cookie => call('notifications', null, cookie);
  const mark = (cookie, action, id, status = 200) => call('notifications', { action, id }, cookie, status, 'PATCH');
  await call('notifications', null, '', 401);
  const first = await notices(citizen);
  assert.equal(first.unread, 1);
  assert.equal(first.items[0].grievanceId, id);
  assert.equal(first.items[0].delivery, undefined);
  assert.equal(first.items[0].action, 'INTAKE_SUBMIT');
  const water = (await call('auth/login', { officerId: waterId, password: 'demo' })).cookie;
  assert.ok(!(await notices(water)).items.some(item => item.grievanceId === id));
  await mark(water, 'read', first.items[0].id, 404);
  await mark(staff, 'retry', first.items[0].id, 403);
  await mark(citizen, 'read', first.items[0].id);
  assert.equal((await notices(citizen)).unread, 0);
  const departmental = await notices(staff);
  assert.equal(departmental.items.find(item => item.grievanceId === id).read, false);
  await mark(citizen, 'read', departmental.items.find(item => item.grievanceId === protectedId).id, 404);
  const desk = async () => call('officer/workspace', null, staff);
  const workspace = await desk();
  assert.deepEqual(workspace.audit, []);
  const [file] = workspace.grievances.find(g => g.grievance_id === id).attachments;
  const download = 'officer/attachment?id=' + file.id;
  await call(download, null, citizen, 403);
  const evidence = await fetch(origin + '/api/' + download, { headers: { cookie: staff } });
  assert.equal(evidence.status, 200);
  assert.equal(await evidence.text(), marker);
  const { id: callbackId } = await call('callbacks', { name: 'Portal Test', phone: '9000000000', topic: marker }, '', 201);
  await call('admin/callbacks', null, citizen, 403);
  const inbox = await call('admin/callbacks', null, admin);
  assert.ok(inbox.some(row => row.id === callbackId));
  const adminInbox = await notices(admin);
  const callbackNotice = adminInbox.items.find(item => item.callbackId === callbackId);
  assert.equal(callbackNotice.action, 'CALLBACK_REQUEST');
  assert.ok(!JSON.stringify(callbackNotice).includes(marker));
  if (adminInbox.mode === 'mock') {
    await t.waitFor(async () => {
      const row = await prisma.notification.findUniqueOrThrow({ where: { id: callbackNotice.id } });
      assert.equal(row.delivery, 'mock');
    }, { interval: 300, timeout: 20000 });
  }
  await mark(staff, 'read', callbackNotice.id, 404);
  for (const locality of [marker, marker + ' B', marker + ' B']) {
    tickets.push((await call('grievances', { ...form, locality }, citizen, 201)).grievance.id);
  }
  const groups = (await desk()).incidents.filter(group => group.member_ids.some(id => tickets.includes(id)));
  incidents.push(...groups.map(group => group.incident_id));
  assert.equal(incidents.length, 2);
  const memory = 'officer/memory?id=' + id;
  await call(memory, null, citizen, 403);
  assert.deepEqual((await call('officer/memory?id=' + protectedId, null, staff)).matches, []);
  const matches = (await call(memory, null, staff)).matches;
  assert.ok(matches.some(m => m.source === 'Demo' && m.resolution));
  assert.ok(!matches.some(m => tickets.includes(m.grievance_id)), 'exclude current and later reports');
  const laterMemory = await call('officer/memory?id=' + tickets[4], null, staff);
  assert.ok(laterMemory.matches.some(m => m.source === 'Portal' && m.grievance_id === id));
  assert.ok(!laterMemory.matches.some(m => [protectedId, tickets[3], tickets[4]].includes(m.grievance_id)));
  assert.deepEqual(matches, (await call(memory, null, staff)).matches);
  const partial = { id, action: 'PARTIAL_CLOSURE', note: 'One lane repaired' };
  await call('grievances/action', partial, citizen, 403);
  await call('grievances/action', { ...partial, incidentId: null }, staff, 409);
  const saved = await call('grievances/action', partial, staff);
  assert.deepEqual(saved.updated.map(row => row.grievance_id), [id]);
  const latest = (await call('grievances', form, citizen, 201)).grievance;
  tickets.push(latest.id);
  assert.equal(latest.status, 'RECEIVED');
  const refreshed = await desk();
  const linked = refreshed.incidents.find(g => g.member_ids.includes(id));
  assert.equal(linked.primary_id, id);
  assert.equal(linked.member_ids.length, 3);
  for (const report of refreshed.grievances.filter(g => linked.member_ids.includes(g.grievance_id))) {
    if (report.grievance_id === id) {
      assert.equal(report.status, 'In Progress');
      assert.equal(report.partial_closure, partial.note);
      assert.equal(report.timeline_events.at(-1).detail, partial.note);
    } else {
      assert.equal(report.status, 'Received');
      assert.equal(report.partial_closure, undefined);
      assert.equal(report.timeline_events, undefined);
    }
  }
  const unrelated = (await call('grievances', { ...form, description: 'Broken pavement at a distant school' }, citizen, 201)).grievance;
  tickets.push(unrelated.id);
  assert.equal((await desk()).grievances.find(r => r.grievance_id === unrelated.id).incident_id, null);
  // Similar wording at the same landmark groups, but an identical complaint at another site does not.
  const road = { ...form, locality: marker + ' C', landmark: 'School gate', description: 'Large pothole on station road' };
  const fileRoad = async fields => {
    const filed = (await call('grievances', { ...road, ...fields }, citizen, 201)).grievance;
    tickets.push(filed.id);
    return filed.id;
  };
  const original = await fileRoad({});
  const paraphrase = await fileRoad({ description: 'Please repair the potholes on Station Road' });
  const separate = await fileRoad({ landmark: 'Hospital gate' });
  const roadDesk = await desk();
  const roadGroup = roadDesk.incidents.find(g => g.member_ids.includes(original));
  incidents.push(roadGroup.incident_id);
  assert.deepEqual(roadGroup.member_ids.sort(), [original, paraphrase].sort());
  assert.equal(roadDesk.grievances.find(g => g.grievance_id === separate).incident_id, null);
  // A recent member cannot extend an old incident. A stale standalone report is not a match either.
  const days = roadDesk.duplicateWindowDays;
  assert.ok(Number.isInteger(days) && days > 0);
  await prisma.grievance.updateMany({ where: { id: { in: [original, separate] } },
    data: { submittedAt: new Date(Date.now() - (days + 1) * 86400000), dueAt: new Date(Date.now() + (days + 3) * 86400000) } });
  const nextSchool = await fileRoad({});
  const nextHospital = await fileRoad({ landmark: 'Hospital gate' });
  const afterWindow = await desk();
  assert.deepEqual(afterWindow.incidents.find(g => g.incident_id === roadGroup.incident_id).member_ids.sort(),
    [original, paraphrase].sort());
  for (const ticket of [nextSchool, nextHospital]) {
    assert.equal(afterWindow.grievances.find(g => g.grievance_id === ticket).incident_id, null);
  }
  const solution = 'Filled the pothole and resurfaced the school entrance.';
  // T06: neither a client-supplied member list nor a matching incident ID authorizes bulk writes.
  const resolveRoad = { id: original, incidentId: roadGroup.incident_id, action: 'RESOLVE_CASE', resolutionText: solution };
  await call('grievances/action', { ...resolveRoad, memberIds: [original, paraphrase], confirmed: true }, staff, 400);
  const resolution = await call('grievances/action', resolveRoad, staff);
  assert.deepEqual(resolution.updated.map(row => row.grievance_id), [original]);
  await call('grievances/action', resolveRoad, staff, 409);
  assert.equal((await mine()).find(row => row.grievance_id === paraphrase).status, 'Received');
  const targets = { in: [original, paraphrase] };
  assert.deepEqual(await prisma.notification.findMany({ where: { grievanceId: targets, action: 'RESOLVE_CASE' },
    select: { grievanceId: true } }), [{ grievanceId: original }]);
  assert.deepEqual(await prisma.portalEvent.findMany({ where: { target: targets, action: 'RESOLVE_CASE' },
    select: { target: true } }), [{ target: original }]);
  const fresh = await fileRoad({ locality: marker + ' D' });
  const past = (await call('officer/memory?id=' + fresh, null, staff)).matches;
  assert.equal(past[0].source, 'Portal');
  assert.equal(past[0].solved, true);
  assert.equal(past[0].resolution, solution);
  assert.ok(past.some(m => m.grievance_id === original), 'memory is not limited to the duplicate window');
  // Confirming a cluster alone does not authorize updates to a future member list.
  await call('officer/workspace', { id: linked.incident_id, action: 'CONFIRM_INCIDENT' }, staff, 200, 'PATCH');
  const source = groups.find(g => g.member_ids.includes(tickets[3]));
  const change = (action, target) => call('officer/workspace', { id: source.incident_id, action, target }, staff, 200, 'PATCH');
  await change('CONFIRM_INCIDENT');
  assert.ok((await notices(citizen)).items.some(item => item.action === 'CONFIRM_INCIDENT'));
  const splitId = tickets[3];
  await change('SPLIT_INCIDENT', splitId);
  await change('MERGE_INCIDENT', linked.incident_id);
  await call('grievances/action', { id: tickets[4], incidentId: source.incident_id,
    action: 'RESOLVE_CASE', resolutionText: 'Stale update' }, staff, 409);
  const lateId = (await call('grievances', { ...form, locality: marker + ' B' }, citizen, 201)).grievance.id;
  tickets.push(lateId);
  const afterMerge = await desk();
  assert.equal(afterMerge.grievances.find(g => g.grievance_id === splitId).incident_id, null);
  for (const ticket of [tickets[4], lateId]) {
    const report = afterMerge.grievances.find(g => g.grievance_id === ticket);
    assert.equal(report.partial_closure, undefined);
    assert.equal(report.status, 'Received');
  }
  assert.equal((await desk()).incidents.find(i => i.incident_id === linked.incident_id).member_ids.length, 5);
  const act = (cookie, action, fields = {}, status) => call('grievances/action', { id, action, ...fields }, cookie, status);
  await act(citizen, 'RESOLVE_CASE', { resolutionText: 'done' }, 403);
  await act(staff, 'OVERRIDE_CLASSIFICATION', { category_id: 'C003', reason: 'Test reclassification' });
  await act(staff, 'REASSIGN_DEPT', { department_id: 'D001', assignee: 'Test desk' });
  assert.equal((await mine()).find(row => row.grievance_id === id).assigned_officer, 'Test desk');
  await act(staff, 'APPROVE_ROUTING', { note: 'reviewed' });
  const resultAfterMerge = await act(staff, 'RESOLVE_CASE', { incidentId: linked.incident_id, resolutionText: 'completed repairs' });
  assert.deepEqual(resultAfterMerge.updated.map(row => row.grievance_id), [id]);
  assert.equal((await mine()).find(row => row.grievance_id === id).status, 'Resolved');
  const peer = (await mine()).find(g => g.grievance_id === latest.id);
  assert.equal(peer.status, 'Received');
  assert.equal(peer.category_id, 'C001');
  assert.notEqual(peer.assigned_officer, 'Test desk');
  await act(staff, 'RESOLVE_CASE', { id: latest.id, resolutionText: 'Separate repair' });
  await act(citizen, 'CITIZEN_REOPEN_CASE', { comment: 'Needs further repairs' });
  assert.equal((await mine()).find(g => g.grievance_id === latest.id).status, 'Resolved');
  assert.equal((await mine()).find(g => g.grievance_id === id).partial_closure, partial.note);
  await act(staff, 'PARTIAL_CLOSURE', { note: 'Second lane in progress' });
  await act(citizen, 'CITIZEN_REOPEN_CASE', { id: latest.id, comment: 'Also needs repair' });
  assert.equal((await mine()).find(g => g.grievance_id === latest.id).partial_closure, undefined);
  await act(staff, 'RESOLVE_CASE', { resolutionText: 'Fixed' });
  await act(citizen, 'CITIZEN_CONFIRM_CLOSURE');
  assert.equal((await call('track?id=' + id, null, citizen)).grievance.status, 'Closed');
  assert.equal((await mine()).find(g => g.grievance_id === latest.id).status, 'Reopened');
  await act(citizen, 'CITIZEN_FEEDBACK', { score: 8 });
  const updates = (await notices(citizen)).items;
  assert.equal(updates.filter(item => item.grievanceId === id && item.action === 'RESOLVE_CASE').length, 2);
  assert.ok(!updates.some(item => item.grievanceId === protectedId));
  await mark(citizen, 'readAll');
  assert.equal((await notices(citizen)).unread, 0);
  assert.equal((await mine()).find(row => row.grievance_id === id).rating_feedback.score, 8);
  const audit = (await call('officer/workspace', null, admin)).audit;
  assert.ok(audit.some(e => e.target_id === id && e.action === 'CITIZEN_FEEDBACK'));
  const { checkDeadlines } = require('../src/lib/notificationWorker.ts');
  for (const [percent, action] of [[55, 'SLA_WARNING'], [85, 'SLA_ESCALATION'], [101, 'SLA_BREACH']]) {
    const submittedAt = new Date(Date.now() - percent * 60000);
    await prisma.grievance.update({ where: { id: protectedId },
      data: { submittedAt, dueAt: new Date(+submittedAt + 100 * 60000) } });
    await checkDeadlines(protectedId);
    await checkDeadlines(protectedId);
    assert.equal(await prisma.notification.count({ where: { grievanceId: protectedId, action } }), 1);
  }
  assert.equal((await notices(citizen)).unread, 0);
  assert.equal((await call('auth/logout', {}, citizen)).cookie, 'loksahay_session=');
  await call('citizen/grievances', null, '', 401);
});

test('signed webhook, one concurrent claim, retries and idempotent asynchronous receipts', async t => {
  const { createServer } = require('node:http');
  const { createHmac, randomBytes } = require('node:crypto');
  const { deliver, webhookConfig } = require('../src/lib/webhooks.ts');
  const { POST: callback } = require('../src/app/api/internal/n8n/events/route.ts');
  const secret = randomBytes(32).toString('hex');
  const sign = (ts, body) => createHmac('sha256', secret).update(ts + '.' + body).digest('hex');
  const requests = [];
  let status = 503;
  const receiver = createServer(async (req, res) => {
    let body = '';
    for await (const chunk of req) body += chunk;
    requests.push({ headers: req.headers, body });
    res.writeHead(status).end();
  });
  await new Promise(resolve => receiver.listen(0, '127.0.0.1', resolve));
  const previous = { ...process.env };
  let fixture;
  t.after(async () => {
    receiver.close();
    for (const key of ['N8N_HMAC_SECRET', 'N8N_WEBHOOK_URL']) {
      if (previous[key] === undefined) delete process.env[key];
      else process.env[key] = previous[key];
    }
    if (fixture) await prisma.callback.delete({ where: { id: fixture.id } });
    await prisma.$disconnect();
  });
  process.env.N8N_WEBHOOK_URL = 'http://127.0.0.1:' + receiver.address().port;
  process.env.N8N_HMAC_SECRET = secret;
  fixture = await prisma.callback.create({
    data: { name: 'Synthetic Test', phone: '9000000000', topic: 'Private topic',
      notifications: { create: { action: 'CALLBACK_REQUEST', delivery: 'test' } } },
    include: { notifications: true },
  });
  const { id } = fixture.notifications[0];
  const get = () => prisma.notification.findUniqueOrThrow({ where: { id } });
  async function send(attempts) {
    const row = await prisma.notification.update({ where: { id },
      data: { delivery: 'test', attempts, nextAttempt: new Date(0) } });
    await Promise.all([deliver(row, webhookConfig()), deliver(row, webhookConfig())]);
  }
  await send(0);
  assert.equal(requests.length, 1);
  const { headers, body } = requests[0];
  assert.equal(headers['idempotency-key'], id);
  assert.equal(headers['x-loksahay-signature'], sign(headers['x-loksahay-timestamp'], body));
  assert.deepEqual(Object.keys(JSON.parse(body)).sort(), ['attemptId', 'departmentId', 'event', 'notificationId', 'occurredAt']);
  assert.equal((await get()).delivery, 'pending');
  await send(3);
  assert.equal((await get()).delivery, 'failed');
  status = 202;
  await send(0);
  const { attemptId } = await get();
  const receipt = JSON.stringify({ notificationId: id, attemptId, status: 'delivered' });
  async function post(payload, ts = String(Math.floor(Date.now() / 1000)), mac = sign(ts, payload)) {
    return (await callback(new Request(origin, { method: 'POST', body: payload,
      headers: { 'x-loksahay-timestamp': ts, 'x-loksahay-signature': mac } }))).status;
  }
  assert.equal(await post(receipt, '1000000000'), 401);
  assert.equal(await post(receipt, undefined, '0'.repeat(64)), 401);
  assert.equal(await post(receipt.replace(attemptId, crypto.randomUUID())), 409);
  assert.equal((await get()).delivery, 'sending');
  assert.equal(await post(receipt), 204);
  assert.equal(await post(receipt), 204);
  assert.equal((await get()).delivery, 'delivered');
});
