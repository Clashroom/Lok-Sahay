const assert = require('node:assert/strict');
const { test } = require('node:test');
const { randomUUID, createHmac } = require('node:crypto');
require('./register-ts.cjs');
process.env.NODE_ENV = 'development';
require('@next/env').loadEnvConfig(process.cwd(), true);
const { prisma } = require('../src/lib/db.ts');
const { verifyAudit } = require('../src/lib/audit.ts');
const { createAuthToken, AUTH_COOKIE_NAME } = require('../src/lib/authJwt.ts');
const { digest } = require('../src/lib/citizenAuth.ts');
const wa = require('../src/lib/whatsapp.ts');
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

test('paused action agent rejects commands before reading the request', async () => {
  const { POST } = require('../src/app/api/admin/agent/route.ts');
  const response = await POST({ json: () => assert.fail('Disabled agent read the command') });
  assert.equal(response.status, 404);
});

test('real portal: automatic owner and paused admin agent', async t => {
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
  await act('assign to D003', 404, randomUUID(), officer);
  await act('assign to D003', 404);
  assert.deepEqual(await read(), filed);
  // Restore these mutation checks when the action agent is enabled again.
  /*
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
  */
});

test('private one-use pairing, linked OTP and notification audience with simulated WhatsApp transport', async t => {
  const aadhaar = '00' + String(Date.now()).slice(-10);
  const phoneHash = digest('aadhaar:' + aadhaar);
  const citizen = await prisma.citizen.create({ data: { phoneHash, phoneMasked: 'TEST' } });
  const ticket = 'TEST-' + randomUUID();
  t.after(async () => {
    await prisma.grievance.deleteMany({ where: { id: ticket } });
    await prisma.citizen.delete({ where: { id: citizen.id } });
    await prisma.$disconnect();
  });
  const config = {
    WHATSAPP_PROVIDER: 'meta',
    WHATSAPP_APP_SECRET: 'test-secret', WHATSAPP_PHONE_NUMBER_ID: '123', WHATSAPP_NUMBER: '12025550100',
    WHATSAPP_VERIFY_TOKEN: 'test-verify', WHATSAPP_ACCESS_TOKEN: 'mock', WHATSAPP_OTP_TEMPLATE: 'otp',
    WHATSAPP_UPDATE_TEMPLATE: '',
  };
  const previous = { ...process.env };
  Object.assign(process.env, config);
  t.after(() => {
    for (const key of Object.keys(config)) {
      if (previous[key] === undefined) delete process.env[key];
      else process.env[key] = previous[key];
    }
  });
  const webhook = require('../src/app/api/whatsapp/webhook/route.ts');
  const challenge = webhook.GET(new Request(origin + '?hub.mode=subscribe&hub.verify_token=test-verify&hub.challenge=42'));
  assert.equal(await challenge.text(), '42');
  const pairing = await wa.createPairingLink(citizen.id);
  const body = new URL(pairing.url).searchParams.get('text');
  assert.match(body, /^Link Lok Sahay for OTPs: /);
  assert.equal(wa.updatesEnabled(), false);
  assert.equal(await wa.pairChat('12025550199', body.replace('OTPs:', 'OTPs and grievance updates:')), false);
  const from = '12025550199';
  const event = JSON.stringify({ object: 'whatsapp_business_account', entry: [{ changes: [{
    field: 'messages', value: { metadata: { phone_number_id: '123' }, messages: [{ type: 'text', from, text: { body } }] },
  }] }] });
  const receive = secret => webhook.POST(new Request(origin, { method: 'POST', body: event,
    headers: { 'x-hub-signature-256': 'sha256=' + createHmac('sha256', secret).update(event).digest('hex') } }));
  assert.equal((await receive('wrong')).status, 403);
  assert.equal((await receive(config.WHATSAPP_APP_SECRET)).status, 200);
  assert.equal(await wa.pairChat(from, body), false);
  const send = t.mock.method(global, 'fetch', async () => Response.json({ messages: [{ id: 'mock' }] }));
  const request = body => new Request(origin, { method: 'POST', body: JSON.stringify(body) });
  const response = await requestOtp(request({ aadhaar }));
  assert.equal((await response.json()).data.channel, 'whatsapp');
  assert.equal(send.mock.callCount(), 1);
  const message = JSON.parse(send.mock.calls[0].arguments[1].body);
  assert.equal(message.to, from);
  assert.equal(message.template.name, 'otp');
  assert.ok(!JSON.stringify(message).includes(aadhaar));
  const otp = message.template.components[0].parameters[0].text;
  assert.equal(message.template.components[1].parameters[0].text, otp);
  assert.equal((await verifyOtp(request({ aadhaar, otp }))).status, 200);
  assert.equal((await verifyOtp(request({ aadhaar, otp }))).status, 401);
  assert.equal((await requestOtp(request({ aadhaar }))).status, 429);
  await prisma.citizenOtp.deleteMany({ where: { citizenId: citizen.id } });
  send.mock.mockImplementationOnce(async () => new Response(null, { status: 503 }));
  assert.equal((await requestOtp(request({ aadhaar }))).status, 503);
  assert.equal(await prisma.citizenOtp.count({ where: { citizenId: citizen.id } }), 0);
  // Remove the fake DB link before creating any events, isolating the running worker.
  await prisma.whatsAppLink.delete({ where: { citizenId: citizen.id } });
  const linkedAt = new Date(Date.now() - 1000);
  const link = { citizenId: citizen.id, numberEnc: null, linkedAt, phoneHash };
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
  const transport = async (id, text) => { sent.push({ id, text: text.join(' ') }); };
  await Promise.all([wa.dispatchWhatsApp(link, transport), wa.dispatchWhatsApp(link, transport)]);
  assert.equal(sent.length, 1);
  assert.ok(sent[0].text.includes(ticket) && !sent[0].text.includes('Private text'));
});

test('WhatsApp worker waits for connection, starts once and never overlaps batches', async t => {
  const { startWhatsAppWorker, whatsappWorkerStatus } = require('../src/lib/whatsappWorker.ts');
  let connected = false;
  let tick;
  let release;
  const pending = new Promise(resolve => { release = resolve; });
  t.mock.method(wa, 'updatesEnabled', () => true);
  t.mock.method(wa, 'whatsappEnabled', () => connected);
  const batch = t.mock.method(wa, 'runWhatsApp', () => pending);
  const timer = t.mock.method(global, 'setInterval', fn => {
    tick = fn;
    return { unref() {} };
  });
  t.after(() => { delete global.lokWhatsAppWorker; });
  startWhatsAppWorker();
  startWhatsAppWorker();
  assert.equal(timer.mock.callCount(), 1);
  assert.equal(whatsappWorkerStatus(), 'waiting-for-sender');
  assert.equal(batch.mock.callCount(), 0);
  connected = true;
  const processing = tick();
  await tick();
  assert.equal(batch.mock.callCount(), 1);
  assert.equal(whatsappWorkerStatus(), 'processing');
  release();
  await processing;
  assert.equal(whatsappWorkerStatus(), 'ready');
});

test('Baileys: private pairing, OTP delivery, offline failure and opt-in updates', async t => {
  const { handlePairing } = require('../src/lib/baileysSender.ts');
  const previous = process.env.WHATSAPP_PROVIDER;
  const previousUpdates = process.env.WHATSAPP_LOCAL_UPDATES;
  const ticket = 'TEST-' + randomUUID();
  const aadhaar = '00' + String(Date.now()).slice(-10);
  const phoneHash = digest('aadhaar:' + aadhaar);
  const citizen = await prisma.citizen.create({ data: { phoneHash, phoneMasked: 'TEST' } });
  const sender = global.lokWhatsApp;
  const priorSocket = sender.socket;
  const sendMessage = t.mock.fn(async () => ({ key: { id: 'test' } }));
  t.after(async () => {
    sender.socket = priorSocket;
    if (previous === undefined) delete process.env.WHATSAPP_PROVIDER;
    else process.env.WHATSAPP_PROVIDER = previous;
    if (previousUpdates === undefined) delete process.env.WHATSAPP_LOCAL_UPDATES;
    else process.env.WHATSAPP_LOCAL_UPDATES = previousUpdates;
    await prisma.grievance.deleteMany({ where: { id: ticket } });
    await prisma.citizen.delete({ where: { id: citizen.id } });
    await prisma.$disconnect();
  });
  process.env.WHATSAPP_PROVIDER = 'baileys';
  process.env.WHATSAPP_LOCAL_UPDATES = 'false';
  sender.socket = { status: 'open', user: { id: '12025550101:7@s.whatsapp.net' }, sendMessage };
  assert.equal(wa.metaEnabled(), false);
  assert.equal(wa.updatesEnabled(), false);
  const url = new URL((await wa.createPairingLink(citizen.id)).url);
  assert.equal(url.pathname, '/12025550101');
  const body = url.searchParams.get('text');
  const recipient = '12025550198@s.whatsapp.net';
  const pair = t.mock.fn(wa.pairChat);
  const confirm = t.mock.fn(async () => {});
  const receive = key => handlePairing(
    { key, message: { extendedTextMessage: { text: body } } }, pair, confirm, async () => null,
  );
  await receive({ remoteJid: '123@g.us', remoteJidAlt: recipient });
  await receive({ remoteJid: recipient, fromMe: true });
  await receive({ remoteJid: '12345678901@lid' });
  assert.equal(pair.mock.callCount(), 0);
  await receive({ remoteJid: '12345678901@lid', remoteJidAlt: recipient });
  assert.equal(pair.mock.callCount(), 1);
  assert.equal(confirm.mock.callCount(), 1);
  assert.deepEqual(confirm.mock.calls[0].arguments, [recipient.slice(0, -'@s.whatsapp.net'.length), false]);
  const request = data => new Request(origin, { method: 'POST', body: JSON.stringify(data) });
  const response = await requestOtp(request({ aadhaar }));
  assert.equal((await response.json()).data.channel, 'whatsapp');
  const [jid, { text }] = sendMessage.mock.calls[0].arguments;
  assert.equal(jid, recipient);
  assert.ok(!text.includes(aadhaar));
  const otp = text.match(/\d{6}/)[0];
  assert.equal((await verifyOtp(request({ aadhaar, otp }))).status, 200);
  await prisma.citizenOtp.deleteMany({ where: { citizenId: citizen.id } });
  sender.socket.status = 'closed';
  assert.equal((await requestOtp(request({ aadhaar }))).status, 503);
  assert.equal(await prisma.citizenOtp.count({ where: { citizenId: citizen.id } }), 0);
  assert.equal(sendMessage.mock.callCount(), 1);
  sender.socket.status = 'open';
  process.env.WHATSAPP_LOCAL_UPDATES = 'true';
  const where = { citizenId: citizen.id };
  assert.equal((await prisma.whatsAppLink.findUniqueOrThrow({ where })).updatesEnabled, false);
  await prisma.whatsAppLink.delete({ where });
  const pairing = await wa.createPairingLink(citizen.id);
  const textWithUpdates = new URL(pairing.url).searchParams.get('text');
  await handlePairing({ key: { remoteJid: recipient }, message: { conversation: textWithUpdates } },
    wa.pairChat, wa.sendWhatsAppPairingConfirmation, async () => null);
  const link = await prisma.whatsAppLink.findUniqueOrThrow({ where });
  assert.ok(link.updatesEnabled && link.linkedAt);
  assert.equal(sendMessage.mock.callCount(), 2);
  const [confirmationTarget, confirmation] = sendMessage.mock.calls[1].arguments;
  assert.equal(confirmationTarget, recipient);
  assert.match(confirmation.text, /notifications are now enabled.*sign-in OTPs.*grievance updates/i);
  // Keep the fixture out of any independently running worker's time window.
  const eventTime = new Date(link.linkedAt.getTime() - 60000);
  await prisma.grievance.create({ data: {
    id: ticket, categoryId: 'C003', departmentId: 'D002', priority: 'HIGH', phoneHash,
    descriptionMasked: 'Private text', descriptionEnc: Buffer.from('test'), language: 'en', taluka: 'Test',
    locality: 'Test', dueAt: new Date(Date.now() + 86400000), sensitive: false, identityHiding: false, protectedFiling: false,
    notifications: { create: [
      { action: 'STATUS_UPDATE', recipientId: '@citizen', delivery: 'disabled', createdAt: eventTime },
      { action: 'STATUS_UPDATE', recipientId: '@admin', delivery: 'disabled', createdAt: eventTime },
    ] },
  } });
  await wa.dispatchWhatsApp({ ...link, phoneHash });
  assert.equal(sendMessage.mock.callCount(), 2);
  await wa.dispatchWhatsApp({ ...link, phoneHash, linkedAt: eventTime });
  assert.equal(sendMessage.mock.callCount(), 3);
  const [target, update] = sendMessage.mock.calls[2].arguments;
  assert.equal(target, recipient);
  assert.ok(update.text.includes(ticket) && !update.text.includes('Private text') && !update.text.includes(aadhaar));
});
