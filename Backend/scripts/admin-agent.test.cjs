const assert = require('node:assert/strict');
const { test } = require('node:test');
const { randomUUID, randomBytes } = require('node:crypto');
require('./register-ts.cjs');
process.env.NODE_ENV = 'development';
require('@next/env').loadEnvConfig(process.cwd(), true);
const { prisma } = require('../src/lib/db.ts');
const { verifyAudit } = require('../src/lib/audit.ts');
const { createAuthToken, AUTH_COOKIE_NAME } = require('../src/lib/authJwt.ts');
const { digest } = require('../src/lib/citizenAuth.ts');
const tg = require('../src/lib/telegram.ts');
const { POST: requestOtp } = require('../src/app/api/citizen/otp/request/route.ts');
const { POST: verifyOtp } = require('../src/app/api/citizen/otp/verify/route.ts');
const { parseCommand } = require('../src/lib/adminAgent.ts');
const origin = 'http://localhost:' + (process.env.PORTAL_TEST_PORT || '5173');

async function post(path, body, cookie, status = 200) {
  const response = await fetch(origin + '/api/' + path, {
    method: 'POST', headers: { 'content-type': 'application/json', cookie, origin }, body: JSON.stringify(body),
  });
  const json = await response.json();
  assert.equal(response.status, status, path + ': ' + (json.error?.message ?? response.status));
  return json.data;
}

test('only explicit, valid commands can mutate cases directly', async () => {
  for (const message of ['do not assign', 'assign to D999', 'start and resolve', 'resolve:', 'who should I assign to?']) {
    assert.equal(await parseCommand(message), null);
  }
  assert.deepEqual(await parseCommand('Assign to Water Supply'), { kind: 'assign', departmentId: 'D002', officer: undefined });
  assert.deepEqual(await parseCommand('Assign D003 @OFF-D003-01'), { kind: 'assign', departmentId: 'D003', officer: 'OFF-D003-01' });
});

test('real portal: automatic owner, admin writes, audit chain, mock delivery and access boundaries', async t => {
  assert.equal(process.env.N8N_WEBHOOK_URL, 'mock', 'Run against the development mock webhook only');
  const phoneHash = digest(randomUUID());
  const citizen = await prisma.citizen.create({ data: { phoneHash, phoneMasked: 'TEST' } });
  const ids = [];
  t.after(async () => {
    await prisma.indexJob.deleteMany({ where: { sourceId: { in: ids } } });
    await prisma.portalEvent.deleteMany({ where: { target: { in: ids } } });
    await prisma.grievance.deleteMany({ where: { id: { in: ids } } });
    await prisma.citizen.delete({ where: { id: citizen.id } });
  });
  const cookie = async user => AUTH_COOKIE_NAME + '=' + await createAuthToken({ display_name: 'Test', ...user });
  const admin = await cookie({ role: 'admin', id: 'ADM-NANDED-01', department_id: 'D020' });
  const officer = await cookie({ role: 'officer', id: 'OFF-NANDED-01', department_id: 'D002' });
  const owner = await cookie({ role: 'citizen', id: 'CITIZEN-' + phoneHash.slice(0, 16), phone_hash: phoneHash, department_id: '' });
  const form = { description: 'A water pipe is leaking at the road junction.', categoryId: 'C003',
    taluka: 'Nanded', locality: 'Agent test ' + randomUUID() };
  const { grievance } = await post('grievances', form, owner, 201);
  const ticket = grievance.id;
  ids.push(ticket);
  const read = () => prisma.grievance.findUniqueOrThrow({ where: { id: ticket } });
  const act = (message, status = 200, requestId = randomUUID(), auth = admin) =>
    post('admin/agent', { ticket, message, requestId }, auth, status);
  const filed = await read();
  assert.equal(filed.status, 'ASSIGNED', 'Enable local auto-routing and make sure the guard model is available: ' + filed.gateReason);
  assert.equal(filed.assignee, 'OFF-NANDED-01');
  assert.equal(filed.departmentId, 'D002');
  const restricted = (await post('grievances', { ...form, protectedFiling: true }, owner, 201)).grievance;
  ids.push(restricted.id);
  assert.equal(restricted.status, 'PENDING_REVIEW');
  await post('admin/agent', { ticket: restricted.id, message: 'assign', requestId: randomUUID() }, admin, 404);
  await act('assign to D003', 403, randomUUID(), officer);
  await act('assign to D003 @OFF-NANDED-01', 400);
  await act('assign GRV26AAAAA to D003', 400);
  assert.equal((await read()).departmentId, 'D002');
  const transfer = await act('assign to Sanitation');
  assert.equal(transfer.record.assignee, 'OFF-D003-01');
  assert.equal((await read()).departmentId, 'D003');
  assert.equal((await act('auto-assign')).record.assignee, 'OFF-NANDED-01');
  await act('Start work');
  assert.equal((await read()).status, 'IN_PROGRESS');
  const notifyId = randomUUID();
  await act('notify citizen', 200, notifyId);
  await act('notify citizen', 409, notifyId);
  const event = await prisma.notification.findUniqueOrThrow({ where: { id: notifyId } });
  assert.equal(event.recipientId, '@citizen');
  assert.equal(event.action, 'STATUS_UPDATE');
  const webhookId = randomUUID();
  await act('Trigger webhook', 200, webhookId);
  await t.waitFor(async () => {
    const hook = await prisma.notification.findUniqueOrThrow({ where: { id: webhookId } });
    assert.equal(hook.delivery, 'mock');
    assert.equal(hook.recipientId, '@admin');
  }, { interval: 100, timeout: 10000 });
  await act('Ask: Which lane is affected?');
  await act('Resolve: The broken pipe was replaced and tested.');
  assert.equal((await read()).status, 'RESOLVED');
  await act('assign', 409);
  const audit = verifyAudit(await prisma.portalEvent.findMany({ where: { target: ticket } }));
  assert.ok(audit.some(e => e.action === 'AUTO_ASSIGN'));
  assert.ok(audit.some(e => e.action === 'TRIGGER_WEBHOOK'));
  assert.ok(audit.every(e => e.integrity === 'verified'));
});

test('private one-use pairing, linked OTP and notification audience with simulated Telegram transport', async t => {
  const aadhaar = '00' + String(Date.now()).slice(-10);
  const phoneHash = digest('aadhaar:' + aadhaar);
  const code = randomBytes(24).toString('base64url');
  const citizen = await prisma.citizen.create({ data: { phoneHash, phoneMasked: 'TEST',
    telegram: { create: { startHash: digest('telegram:' + code), expiresAt: new Date(Date.now() + 60000) } } } });
  const ticket = 'TEST-' + randomUUID();
  t.after(async () => {
    await prisma.grievance.deleteMany({ where: { id: ticket } });
    await prisma.citizen.delete({ where: { id: citizen.id } });
    await prisma.$disconnect();
  });
  // Non-routable fake chat ID. No real Telegram transport is used by this test.
  const update = { message: { text: '/start ' + code, chat: { id: 0, type: 'group' }, from: { id: 0 } } };
  assert.equal(await tg.pairChat(update), false);
  update.message.chat.type = 'private';
  assert.equal(await tg.pairChat(update), true);
  assert.equal(await tg.pairChat(update), false);
  const send = t.mock.method(tg, 'sendTelegram', async () => {});
  const request = body => new Request(origin, { method: 'POST', body: JSON.stringify(body) });
  const response = await requestOtp(request({ aadhaar }));
  assert.equal((await response.json()).data.channel, 'telegram');
  assert.equal(send.mock.callCount(), 1);
  const [chatId, message] = send.mock.calls[0].arguments;
  assert.equal(chatId, '0');
  assert.ok(!message.includes(aadhaar));
  const otp = message.match(/\d{6}/)[0];
  assert.equal((await verifyOtp(request({ aadhaar, otp }))).status, 200);
  assert.equal((await verifyOtp(request({ aadhaar, otp }))).status, 401);
  assert.equal((await requestOtp(request({ aadhaar }))).status, 429);
  // Remove the fake DB link before creating any events, isolating the running worker.
  await prisma.telegramLink.delete({ where: { citizenId: citizen.id } });
  const linkedAt = new Date(Date.now() - 1000);
  const link = { chatId, linkedAt, phoneHash };
  await prisma.grievance.create({ data: {
    id: ticket, categoryId: 'C003', departmentId: 'D002', priority: 'HIGH', phoneHash,
    descriptionMasked: 'Private text', descriptionEnc: Buffer.from('test'), language: 'en', taluka: 'Test',
    locality: 'Test', dueAt: new Date(Date.now() + 86400000), sensitive: false, identityHiding: false, protectedFiling: false,
    notifications: { create: [
      { action: 'STATUS_UPDATE', recipientId: '@citizen', delivery: 'disabled' }, { action: 'ROUTING_LOOP', delivery: 'disabled' },
      { action: 'TRIGGER_WEBHOOK', recipientId: '@admin', delivery: 'disabled' },
    ] },
  } });
  const sent = [];
  const transport = async (id, text) => { sent.push({ id, text }); };
  await Promise.all([tg.dispatchTelegram(link, transport), tg.dispatchTelegram(link, transport)]);
  assert.equal(sent.length, 1);
  assert.ok(sent[0].text.includes(ticket) && !sent[0].text.includes('Private text'));
});
