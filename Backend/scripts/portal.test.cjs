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
const origin = 'http://127.0.0.1:5173';
async function call(path, body, cookie = '', status = 200, method = body ? 'POST' : 'GET') {
  const response = await fetch(origin + '/api/' + path, {
    method, headers: { origin, cookie, 'content-type': 'application/json' },
    body: body && JSON.stringify(body),
  });
  const json = await response.json();
  assert.equal(response.status, status, path + ' ' + (json.error?.message ?? response.status));
  return { ...json.data, cookie: response.headers.get('set-cookie')?.split(';')[0] };
}

test('local OTP, JWT, intake, tracking, staff resolution, closure and audit', async t => {
  const aadhaar = '00' + String(Date.now()).slice(-10);
  const marker = 'Portal test ' + crypto.randomUUID();
  const tickets = [];
  const incidents = [];
  t.after(async () => {
    await prisma.callback.deleteMany({ where: { topic: marker } });
    await prisma.portalEvent.deleteMany({ where: { target: { in: [...tickets, ...incidents] } } });
    await prisma.grievance.deleteMany({ where: { id: { in: tickets }, descriptionMasked: marker } });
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
  const { id } = (await call('grievances', form, citizen, 201)).grievance;
  tickets.push(id);
  const protectedId = (await call('grievances', { ...form, protectedFiling: true }, citizen, 201)).grievance.id;
  tickets.push(protectedId);
  const mine = async () => (await call('citizen/grievances', null, citizen)).grievances;
  assert.deepEqual((await mine()).map(g => g.grievance_id), [id]);
  assert.equal((await call('track?id=' + id)).grievance.complaint_text, '');
  assert.equal((await call('track?id=' + protectedId)).grievance.broad_location_locality, '');
  assert.equal((await call('track?id=' + id, null, citizen)).grievance.complaint_text, marker);
  const staff = (await call('auth/login', { officerId: 'ADM-NANDED-01', password: 'demo' })).cookie;
  const desk = async () => call('officer/workspace', null, staff);
  assert.ok((await desk()).grievances.some(g => g.grievance_id === id));
  const { id: callbackId } = await call('callbacks', { name: 'Portal Test', phone: '9000000000', topic: marker }, '', 201);
  await call('admin/callbacks', null, citizen, 403);
  const inbox = await fetch(origin + '/api/admin/callbacks', { headers: { cookie: staff } });
  assert.ok((await inbox.json()).data.some(row => row.id === callbackId));
  for (const locality of [marker, marker + ' B', marker + ' B']) {
    tickets.push((await call('grievances', { ...form, locality }, citizen, 201)).grievance.id);
  }
  const groups = (await desk()).incidents.filter(group => group.member_ids.some(id => tickets.includes(id)));
  incidents.push(...groups.map(group => group.incident_id));
  assert.equal(incidents.length, 2);
  const change = (action, target) => call('officer/workspace', { id: incidents[0], action, target }, staff, 200, 'PATCH');
  await change('CONFIRM_INCIDENT');
  await change('SPLIT_INCIDENT', groups[0].member_ids[0]);
  await change('MERGE_INCIDENT', incidents[1]);
  assert.equal((await desk()).incidents.find(i => i.incident_id === incidents[1]).member_ids.length, 3);
  const act = (cookie, action, fields = {}, status) => call('grievances/action', { id, action, ...fields }, cookie, status);
  await act(citizen, 'RESOLVE_CASE', { resolutionText: 'done' }, 403);
  await act(staff, 'OVERRIDE_CLASSIFICATION', { category_id: 'C003', reason: 'Test reclassification' });
  await act(staff, 'REASSIGN_DEPT', { department_id: 'D001', assignee: 'Test desk' });
  assert.equal((await mine()).find(row => row.grievance_id === id).assigned_officer, 'Test desk');
  await act(staff, 'APPROVE_ROUTING', { note: 'reviewed' });
  await act(staff, 'RESOLVE_CASE', { resolutionText: 'completed repairs' });
  assert.equal((await mine()).find(row => row.grievance_id === id).status, 'Resolved');
  await act(citizen, 'CITIZEN_REOPEN_CASE', { comment: 'Needs further repairs' });
  await act(staff, 'RESOLVE_CASE', { resolutionText: 'Fixed' });
  await act(citizen, 'CITIZEN_CONFIRM_CLOSURE');
  await act(citizen, 'CITIZEN_FEEDBACK', { score: 8 });
  assert.equal((await mine()).find(row => row.grievance_id === id).rating_feedback.score, 8);
  assert.ok((await desk()).audit.some(e => e.target_id === id && e.action === 'CITIZEN_FEEDBACK'));
  assert.equal((await call('auth/logout', {}, citizen)).cookie, 'loksahay_session=');
  await call('citizen/grievances', null, '', 401);
});
