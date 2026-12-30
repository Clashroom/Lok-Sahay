import { createHmac, timingSafeEqual } from 'node:crypto';
import { pairChat, metaEnabled, sendWhatsAppPairingConfirmation } from '@/lib/whatsapp';

const denied = () => new Response(null, { status: 403 });

export function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  if (!metaEnabled() || params.get('hub.mode') !== 'subscribe' ||
      params.get('hub.verify_token') !== process.env.WHATSAPP_VERIFY_TOKEN) return denied();
  return new Response(params.get('hub.challenge'), { headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(request: Request) {
  const signature = request.headers.get('x-hub-signature-256');
  if (!metaEnabled() || !signature || !/^sha256=[a-f0-9]{64}$/.test(signature)) return denied();
  const raw = Buffer.from(await request.arrayBuffer());
  const expected = createHmac('sha256', process.env.WHATSAPP_APP_SECRET!).update(raw).digest();
  if (!timingSafeEqual(expected, Buffer.from(signature.slice(7), 'hex'))) return denied();

  try {
    const payload = JSON.parse(raw.toString());
    if (payload.object !== 'whatsapp_business_account') return denied();
    for (const entry of payload.entry ?? []) {
      for (const { field, value } of entry.changes ?? []) {
        if (field !== 'messages' || value.metadata?.phone_number_id !== process.env.WHATSAPP_PHONE_NUMBER_ID) continue;
        for (const message of value.messages ?? []) {
          if (message.type === 'text' && typeof message.text?.body === 'string' && typeof message.from === 'string') {
            if (await pairChat(message.from, message.text.body)) {
              await sendWhatsAppPairingConfirmation(message.from, message.text.body.includes(' and grievance updates:'));
            }
          }
        }
      }
    }
    return new Response('OK');
  } catch {
    return new Response(null, { status: 503 });
  }
}
