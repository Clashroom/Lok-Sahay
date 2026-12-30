import { activePolicy } from './livePolicy';
import { request } from 'node:https';
import { randomBytes } from 'node:crypto';
import { digest } from './citizenAuth';
import { prisma } from './db';
import { citizenInbox } from './citizenInbox';

// Keep the bot credential out of Next.js fetch traces, errors and access logs.
async function telegram<T>(method: 'getUpdates' | 'sendMessage' | 'getMe', data: object): Promise<T> {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  if (!token || process.env.NODE_ENV !== 'development') throw new Error('Telegram demo disabled');
  return new Promise((resolve, reject) => {
    const fail = () => reject(new Error('Telegram unavailable'));
    const req = request({
      hostname: 'api.telegram.org', method: 'POST', path: '/bot' + token + '/' + method,
      headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(8000),
    }, res => {
      let buffer = '';
      res.setEncoding('utf8');
      res.on('data', chunk => { buffer += chunk; });
      res.on('error', fail);
      res.on('end', () => {
        try {
          const result = JSON.parse(buffer);
          if (res.statusCode === 200 && result.ok) resolve(result.result);
          else fail();
        } catch { fail(); }
      });
    });
    req.on('error', fail);
    req.end(JSON.stringify(data));
  });
}

export async function sendTelegram(chatId: string, text: string) {
  await telegram('sendMessage', { chat_id: chatId, text, protect_content: true });
}

export async function createPairingLink(citizenId: string) {
  const { username } = await telegram<{ username: string }>('getMe', {});
  const code = randomBytes(24).toString('base64url');
  const pending = { startHash: digest('telegram:' + code), expiresAt: new Date(Date.now() + 3600000) };
  const saved = await prisma.telegramLink.upsert({
    where: { citizenId, linkedAt: null }, create: { citizenId, ...pending }, update: pending,
  });
  return { url: 'https://t.me/' + username + '?start=' + code, expiresAt: saved.expiresAt };
}

type Update = {
  update_id: number;
  message?: { text?: string; from?: { id: number }; chat: { type: string; id: number } };
};

export async function pairChat({ message }: Update) {
  const code = message?.text?.match(/^\/start ([\w-]{32})$/)?.[1];
  if (!code || !message || message.chat.type !== 'private' || message.from?.id !== message.chat.id) return false;
  const chatId = String(message.chat.id);
  const now = new Date();
  const result = await prisma.telegramLink.updateMany({
    where: { startHash: digest('telegram:' + code), expiresAt: { gt: now }, chatId: null },
    data: { chatId, linkedAt: now, startHash: null, expiresAt: null },
  });
  return result.count === 1;
}

let offset = 0;
async function pairPendingChats() {
  if (!await prisma.telegramLink.count({ where: { expiresAt: { gt: new Date() }, chatId: null } })) return;
  const updates = await telegram<Update[]>('getUpdates', { offset, timeout: 0 });
  for (const update of updates) {
    offset = update.update_id + 1;
    if (await pairChat(update)) {
      await sendTelegram(String(update.message!.chat.id),
        'Lok Sahay demo linked. New grievance updates and five-minute sign-in codes will arrive here. Never share a code.');
    }
  }
}

const messages: Record<string, string> = {
  INTAKE_SUBMIT: 'Your grievance was received.',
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
};

async function dispatchLinkedChats() {
  const links = await prisma.telegramLink.findMany({
    where: { chatId: { not: null }, linkedAt: { not: null } },
    select: { chatId: true, linkedAt: true, citizen: { select: { phoneHash: true } } },
  });
  for (const link of links) {
    if (!link.chatId || !link.linkedAt) continue;
    await dispatchTelegram({ phoneHash: link.citizen.phoneHash, chatId: link.chatId, linkedAt: link.linkedAt });
  }
}

export async function dispatchTelegram(link: { phoneHash: string; chatId: string; linkedAt: Date }, send = sendTelegram) {
  const now = new Date();
  const rows = await prisma.notification.findMany({
    where: {
      AND: [citizenInbox(link.phoneHash)], createdAt: { gte: link.linkedAt },
      OR: [{ telegramState: null }, { telegramState: 'sending', telegramNext: { lte: now } }],
    },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }], take: 10,
    select: { id: true, grievanceId: true, action: true, telegramAttempts: true, telegramState: true,
      grievance: { select: { status: true, departmentId: true } } },
  });
  for (const row of rows) {
    if (!row.grievance) continue;
    const attempts = row.telegramAttempts + 1;
    const claim = await prisma.notification.updateMany({
      where: { AND: [citizenInbox(link.phoneHash)], id: row.id, telegramAttempts: row.telegramAttempts, telegramState: row.telegramState },
      data: { telegramState: 'sending', telegramAttempts: attempts, telegramNext: new Date(Date.now() + 60000) },
    });
    if (!claim.count) continue;
    const text = [
      'Lok Sahay · ' + row.grievanceId,
      messages[row.action] ?? row.action.replaceAll('_', ' ').toLowerCase(),
      'Current status: ' + row.grievance.status.replaceAll('_', ' ') + ' · ' + row.grievance.departmentId,
    ].join('\n');
    const delivered = await send(link.chatId, text).then(() => true, () => false);
    const retry = !delivered && attempts < 5;
    await prisma.notification.updateMany({
      where: { id: row.id, telegramAttempts: attempts },
      data: { telegramState: delivered ? 'delivered' : retry ? 'sending' : 'failed',
        telegramNext: retry ? new Date(Date.now() + 5000 * 3 ** (attempts - 1)) : null },
    });
  }
}

export async function runTelegram() {
  if (process.env.NODE_ENV !== 'development' || !process.env.TELEGRAM_BOT_TOKEN) return;
  if ((await activePolicy()).version !== 'V1') return;
  await Promise.all([pairPendingChats(), dispatchLinkedChats()]);
}
