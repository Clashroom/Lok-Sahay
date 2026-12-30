import { mkdir } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import type { WASocket, WAMessage } from 'baileys';

type Pair = (number: string, message: string) => Promise<boolean>;
type Confirm = (number: string, updates: boolean) => Promise<void>;
type LocalSender = { starting?: boolean; socket?: WASocket };
// Instrumentation and route bundles must share one linked device across hot reloads.
const host = globalThis as typeof globalThis & { lokWhatsApp?: LocalSender };
const sender = host.lokWhatsApp ??= {};

export function localMode() {
  return process.env.NODE_ENV === 'development' && process.env.WHATSAPP_PROVIDER === 'baileys';
}

function phone(jid?: string | null) {
  return jid?.match(/^([1-9]\d{6,14})(?::\d+)?@s\.whatsapp\.net$/)?.[1];
}

export function localNumber() {
  return localMode() && sender.socket?.status === 'open' ? phone(sender.socket.user?.id) : undefined;
}

export async function handlePairing(
  message: WAMessage,
  pair: Pair,
  confirm: Confirm,
  resolveLid: (jid: string) => Promise<string | null>,
) {
  const { key, message: content } = message;
  const body = content?.conversation ?? content?.extendedTextMessage?.text;
  const jid = key.remoteJid;
  if (!jid || key.fromMe || key.participant || !body?.startsWith('Link Lok Sahay for OTPs')) return;
  // Never interpret a group participant or a privacy-preserving LID as a phone number.
  const from = phone(jid) ?? (/^\d+@lid$/.test(jid) ? phone(key.remoteJidAlt) ?? phone(await resolveLid(jid)) : undefined);
  if (from && await pair(from, body)) {
    try {
      await confirm(from, body.includes(' and grievance updates:'));
    } catch {
      console.warn('[WhatsApp] Pairing succeeded, but its confirmation could not be sent.');
    }
  }
}

export async function startBaileys(pair: Pair, confirm: Confirm) {
  if (!localMode() || sender.starting || sender.socket) return;
  sender.starting = true;
  try {
    const { makeWASocket, useMultiFileAuthState, DEFAULT_CONNECTION_CONFIG } = await import('baileys');
    const qr = await import('qrcode-terminal');
    const directory = join(homedir(), '.lok-sahay', 'whatsapp');
    await mkdir(directory, { recursive: true, mode: 0o700 });
    const { state, saveCreds } = await useMultiFileAuthState(directory);
    const logger = DEFAULT_CONNECTION_CONFIG.logger.child({});
    logger.level = 'silent';
    // Managed connection: Baileys handles the post-QR restart and network backoff.
    const socket = makeWASocket({
      auth: state, autoConnect: false, logger, markOnlineOnConnect: false,
      syncFullHistory: false, shouldSyncHistoryMessage: () => false, enableRecentMessageCache: false,
    });
    sender.socket = socket;
    socket.ev.on('creds.update', () => {
      void saveCreds().catch(() => console.warn('[WhatsApp] Could not save linked device credentials.'));
    });
    socket.ev.on('connection.update', update => {
      if (update.qr) {
        console.info('[WhatsApp] On the sender phone, open Linked devices > Link a device. Keep this QR private.');
        qr.default.generate(update.qr, { small: true }, image => process.stdout.write(image + '\n'));
      }
      if (update.connection === 'open') console.info('[WhatsApp] Local sender connected.');
      if (update.connection === 'close') console.info('[WhatsApp] Local sender disconnected.');
    });
    socket.ev.on('messages.upsert', ({ type, messages }) => {
      if (type !== 'notify') return;
      for (const message of messages) {
        void handlePairing(message, pair, confirm, jid => socket.signalRepository.lidMapping.getPNForLID(jid))
          .catch(() => console.warn('[WhatsApp] Pairing failed. Send the link again.'));
      }
    });
    void socket.connect().catch(() => console.warn('[WhatsApp] Could not connect. Restart dev:whatsapp to retry.'));
  } finally {
    sender.starting = false;
  }
}

export function sendLocalOtp(to: string, code: string) {
  if (!/^\d{6}$/.test(code)) throw new Error('Invalid sign-in code');
  return sendLocalText(to, 'Lok Sahay demo sign-in code: ' + code + '. Valid for 5 minutes. Never share this code.');
}

export function sendLocalUpdate(to: string, [ticket, update, status, department]: string[]) {
  return sendLocalText(to, [
    'Lok Sahay | Grievance ' + ticket, update, 'Status: ' + status, 'Department: ' + department,
  ].join('\n'));
}

export async function sendLocalText(to: string, text: string) {
  const socket = sender.socket;
  if (!socket || !localNumber() || !/^[1-9]\d{6,14}$/.test(to)) {
    throw new Error('Local WhatsApp sender unavailable');
  }
  let timer: NodeJS.Timeout | undefined;
  try {
    const result = await Promise.race([
      socket.sendMessage(to + '@s.whatsapp.net', { text }),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('WhatsApp timeout')), 12000);
      }),
    ]);
    if (!result?.key.id) throw new Error('WhatsApp did not accept message');
  } finally {
    clearTimeout(timer);
  }
}
