import { randomBytes } from 'node:crypto';
import { digest } from './citizenAuth';
import { prisma } from './db';
import { citizenInbox } from './citizenInbox';
import { activePolicy } from './livePolicy';
import { encryptField, decryptField } from './dataProtection';
import { localMode, localNumber, sendLocalOtp, sendLocalText, sendLocalUpdate } from './baileysSender';
import { observeWhatsAppUpdate } from './telemetry/tracing';

const validNumber = /^[1-9]\d{6,14}$/;

export function metaEnabled() {
  const env = process.env;
  return env.NODE_ENV === 'development' && !localMode() && validNumber.test(env.WHATSAPP_NUMBER ?? '') &&
    /^\d+$/.test(env.WHATSAPP_PHONE_NUMBER_ID ?? '') &&
    !!(env.WHATSAPP_ACCESS_TOKEN && env.WHATSAPP_APP_SECRET && env.WHATSAPP_VERIFY_TOKEN &&
      env.WHATSAPP_OTP_TEMPLATE);
}

export function whatsappEnabled() {
  return localMode() ? !!localNumber() : metaEnabled();
}

export function updatesEnabled() {
  if (localMode()) return process.env.WHATSAPP_LOCAL_UPDATES === 'true';
  return metaEnabled() && !!process.env.WHATSAPP_UPDATE_TEMPLATE?.trim();
}

type Recipient = { citizenId: string; numberEnc: Uint8Array | null };

async function sendTemplate(link: Recipient, values: string[], otp = false) {
  if (!whatsappEnabled() || !link.numberEnc) throw new Error('WhatsApp unavailable');
  // A citizen may have disconnected while earlier messages were being sent.
  const current = await prisma.whatsAppLink.findUnique({
    where: { citizenId: link.citizenId }, select: { numberEnc: true, updatesEnabled: true },
  });
  if (!current?.numberEnc || !Buffer.from(current.numberEnc).equals(link.numberEnc)) {
    throw new Error('WhatsApp link changed');
  }
  if (!otp && (!updatesEnabled() || !current.updatesEnabled)) throw new Error('Updates disabled');
  const to = decryptField(link.numberEnc, 'whatsapp:' + link.citizenId).toString();
  if (localMode()) return otp ? sendLocalOtp(to, values[0]) : sendLocalUpdate(to, values);
  const env = process.env;
  const parameters = values.map(text => ({ type: 'text', text }));
  const components = [
    { type: 'body', parameters },
    ...(otp ? [{ type: 'button', sub_type: 'url', index: '0', parameters }] : []),
  ];
  const url = 'https://graph.facebook.com/v23.0/' + env.WHATSAPP_PHONE_NUMBER_ID + '/messages';
  const response = await fetch(url, {
    method: 'POST', signal: AbortSignal.timeout(8000), redirect: 'error', cache: 'no-store',
    headers: { Authorization: 'Bearer ' + env.WHATSAPP_ACCESS_TOKEN, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      messaging_product: 'whatsapp', to, type: 'template',
      template: { name: otp ? env.WHATSAPP_OTP_TEMPLATE : env.WHATSAPP_UPDATE_TEMPLATE,
        language: { code: env.WHATSAPP_LANGUAGE || 'en_US' }, components },
    }),
  });
  if (!response.ok || !(await response.json()).messages?.[0]?.id) throw new Error('WhatsApp rejected message');
}

export function sendWhatsAppOtp(link: Recipient, code: string) {
  return sendTemplate(link, [code], true);
}

export async function sendWhatsAppPairingConfirmation(to: string, updates: boolean) {
  if (!whatsappEnabled() || !validNumber.test(to)) throw new Error('WhatsApp sender unavailable');
  const text = 'Lok Sahay: WhatsApp notifications are now enabled. You will receive sign-in OTPs here' +
    (updates ? ' and grievance updates' : '') + '. Never share an OTP.';
  if (localMode()) return sendLocalText(to, text);

  const env = process.env;
  const response = await fetch('https://graph.facebook.com/v23.0/' + env.WHATSAPP_PHONE_NUMBER_ID + '/messages', {
    method: 'POST', signal: AbortSignal.timeout(8000), redirect: 'error', cache: 'no-store',
    headers: { Authorization: 'Bearer ' + env.WHATSAPP_ACCESS_TOKEN, 'Content-Type': 'application/json' },
    body: JSON.stringify({ messaging_product: 'whatsapp', to, type: 'text', text: { body: text } }),
  });
  if (!response.ok || !(await response.json()).messages?.[0]?.id) throw new Error('WhatsApp rejected confirmation');
}

export async function createPairingLink(citizenId: string) {
  const number = localMode() ? localNumber() : process.env.WHATSAPP_NUMBER;
  if (!number || !whatsappEnabled()) throw new Error('WhatsApp sender unavailable');
  const code = randomBytes(24).toString('base64url');
  const pending = { startHash: digest('whatsapp:' + code), expiresAt: new Date(Date.now() + 3600000),
    updatesEnabled: updatesEnabled() };
  await prisma.whatsAppLink.upsert({
    where: { citizenId, linkedAt: null }, create: { citizenId, ...pending }, update: pending,
  });
  const text = 'Link Lok Sahay for OTPs' + (pending.updatesEnabled ? ' and grievance updates' : '') + ': ' + code;
  return { url: 'https://wa.me/' + number + '?text=' + encodeURIComponent(text),
    expiresAt: pending.expiresAt };
}

export async function pairChat(from: string, body: string) {
  const [, updates, code] = body.match(/^Link Lok Sahay for OTPs( and grievance updates)?: ([\w-]{32})$/) ?? [];
  if (!code || !validNumber.test(from)) return false;
  const startHash = digest('whatsapp:' + code);
  const pending = await prisma.whatsAppLink.findUnique({ where: { startHash }, select: { citizenId: true } });
  if (!pending) return false;
  const now = new Date();
  try {
    const result = await prisma.whatsAppLink.updateMany({
      where: { startHash, updatesEnabled: !!updates, expiresAt: { gt: now }, linkedAt: null },
      data: { numberHash: digest('wa-number:' + from), numberEnc: encryptField(from, 'whatsapp:' + pending.citizenId),
        linkedAt: now, startHash: null, expiresAt: null },
    });
    return result.count === 1;
  } catch (error) {
    if ((error as { code?: string }).code === 'P2002') return false;
    throw error;
  }
}

const messages: Record<string, string> = {
  INTAKE_SUBMIT: 'Your grievance was received.',
  POSTAL_INTAKE_SUBMIT: 'Your postal mail letter was received and filed as a grievance.',
  CASE_REOPENED: 'Your grievance has been reopened for review.',
  CASE_OVERDUE: 'The service deadline was missed. Your case has been escalated.',
  ESCALATION_APPROVED: 'Escalation approved. A new service window has started.',
  APPROVE_ROUTING: 'Work is in progress.',
  REASSIGN_DEPT: 'Assignment updated.',
  REQUEST_INFO: 'Your officer needs more information. Please check your dashboard.',
  OVERRIDE_CLASSIFICATION: 'Your case classification has changed.',
  PARTIAL_CLOSURE: 'Part of the work is complete. Work continues.',
  RESOLVE_CASE: 'Please review the resolution in your dashboard.',
  CITIZEN_CONFIRM_CLOSURE: 'Your grievance was closed.',
  CITIZEN_FEEDBACK: 'Your feedback was recorded.',
  SLA_WARNING: 'The service window is halfway through.',
  SLA_ESCALATION: 'The service deadline is approaching.',
  STATUS_UPDATE: 'Your officer shared a status update.',
  CCID_APPROVED: 'An important privacy update is available for your grievance. Please sign in to your Lok-Sahay dashboard to review the details.',
  CCID_DISCLOSED: 'An important privacy update is available for your grievance. Please sign in to your Lok-Sahay dashboard to review the details.',
};

async function dispatchLinkedChats() {
  const links = await prisma.whatsAppLink.findMany({
    where: { updatesEnabled: true, numberEnc: { not: null }, linkedAt: { not: null } },
    select: { citizenId: true, numberEnc: true, linkedAt: true, citizen: { select: { phoneHash: true } } },
  });
  for (const link of links) {
    if (!link.linkedAt) continue;
    await dispatchWhatsApp({ phoneHash: link.citizen.phoneHash, ...link, linkedAt: link.linkedAt });
  }
}

export async function dispatchWhatsApp(link: Recipient & { phoneHash: string; linkedAt: Date }, send = sendTemplate) {
  const now = new Date();
  const rows = await prisma.notification.findMany({
    where: {
      AND: [citizenInbox(link.phoneHash)], createdAt: { gte: link.linkedAt },
      OR: [{ whatsappState: null }, { whatsappState: 'sending', whatsappNext: { lte: now } }],
    },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }], take: 10,
    select: { id: true, grievanceId: true, action: true, whatsappAttempts: true, whatsappState: true,
      grievance: { select: { status: true, departmentId: true } } },
  });
  for (const row of rows) {
    if (!row.grievance || !row.grievanceId) continue;
    const attempts = row.whatsappAttempts + 1;
    const claim = await prisma.notification.updateMany({
      where: { AND: [citizenInbox(link.phoneHash)], id: row.id, whatsappAttempts: row.whatsappAttempts, whatsappState: row.whatsappState },
      data: { whatsappState: 'sending', whatsappAttempts: attempts, whatsappNext: new Date(Date.now() + 60000) },
    });
    if (!claim.count) continue;
    const values = [
      row.grievanceId,
      messages[row.action] ?? 'Check your dashboard for an update.',
      row.grievance.status.replaceAll('_', ' '),
      row.grievance.departmentId,
    ];
    const accepted = await observeWhatsAppUpdate(attempts, () => send(link, values)).then(() => true, () => false);
    const retry = !accepted && attempts < 5;
    await prisma.notification.updateMany({
      where: { id: row.id, whatsappAttempts: attempts },
      data: { whatsappState: accepted ? 'accepted' : retry ? 'sending' : 'failed',
        whatsappNext: retry ? new Date(Date.now() + 5000 * 3 ** (attempts - 1)) : null },
    });
    if (accepted) console.info('[WhatsApp] Grievance notification accepted by sender.');
    else console.warn(retry ? '[WhatsApp] Notification send failed; retry scheduled.' : '[WhatsApp] Notification failed after five attempts.');
  }
}

export async function runWhatsApp() {
  if (!whatsappEnabled() || !updatesEnabled()) return;
  if (!localMode() && (await activePolicy()).version !== 'V1') return;
  await dispatchLinkedChats();
}
