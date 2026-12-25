import { verifiedBody, webhookConfig } from '@/lib/webhooks';

// A development-only sink: acknowledge a signed event without contacting any department.
export async function POST(request: Request) {
  const config = webhookConfig();
  if (config.mode !== 'mock') return new Response(null, { status: 404 });
  const body = await verifiedBody(request, config.secret);
  if (!body?.event || !body.notificationId || body.notificationId !== request.headers.get('idempotency-key')) {
    return new Response(null, { status: 401 });
  }
  return new Response(null, { status: 204 });
}
