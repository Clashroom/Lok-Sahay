import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { AUTH_COOKIE_NAME, verifyAuthToken } from '../authJwt';
import { parseCsvBoolean, readDataset } from '../datasets';

const ephemeral = randomBytes(32);
function pseudonym(domain: string, value: string) {
  const key = process.env.OBSERVABILITY_HASH_KEY;
  return createHmac('sha256', key && key.length >= 32 ? key : ephemeral)
    .update(domain).update('\0').update(value).digest('hex');
}

export async function resolveAuthenticatedUserId(request: Request) {
  const cookie = request.headers.get('cookie')?.split(';').map(s => s.trim())
    .find(s => s.startsWith(AUTH_COOKIE_NAME + '='));
  if (!cookie) return;
  try {
    const user = await verifyAuthToken(cookie.slice(AUTH_COOKIE_NAME.length + 1));
    return pseudonym('user', user.id);
  } catch { return; }
}

export function extractSessionIdFromRequest(request: Request) {
  const id = request.headers.get('x-session-id');
  if (id && id.length <= 256) return pseudonym('session', id);
}

const flags = ['protectedFiling', 'sensitive', 'excludeTelemetry', 'anonymous',
  'identityHiding', 'identity_hiding', 'sensitive_flag'];

function marked(value: unknown): boolean {
  return value != null && value !== false && value !== 'false' && value !== 0 && value !== '0';
}

export async function restrictedCategory(id: unknown) {
  if (!id) return false;
  const rows = await readDataset('categories');
  const row = rows.find(r => r.category_id === id);
  return !row || parseCsvBoolean(row.sensitive) || parseCsvBoolean(row.identity_hiding);
}

export async function excluded(request: Request, body: unknown) {
  if (['x-exclude-telemetry', 'x-sensitive', 'x-protected-filing'].some(k => marked(request.headers.get(k)))) return true;
  if (body instanceof FormData) return flags.some(k => body.getAll(k).some(marked));
  const data = body as { knownDetails?: { categoryId?: unknown }; history?: unknown[] } | null;
  const records = [data, data?.knownDetails, ...(Array.isArray(data?.history) ? data.history.slice(0, 8) : [])];
  if (records.some(record => record && flags.some(k => marked((record as Record<string, unknown>)[k])))) return true;
  return restrictedCategory(data?.knownDetails?.categoryId);
}

// Phoenix renders root input/output as chat bubbles. Use only operational
// facts, never text from the citizen, the generated answer or the candidate lists.
export function sessionInput(request: Request, body: unknown, audio: boolean) {
  if (audio) return 'Voice request · audio private';
  const sample = demoInput(request, body);
  if (sample) return sample;
  const data = body as { history?: unknown; hasHistory?: boolean; language?: unknown } | null;
  const followUp = data?.hasHistory === true || (Array.isArray(data?.history) && data.history.length > 0);
  const turn = followUp ? 'Follow-up' : 'Chat request';
  const language = data?.language === 'hi' ? 'Hindi' : data?.language === 'mr' ? 'Marathi'
    : data?.language === 'en' ? 'English' : undefined;
  return [turn, language, 'message private'].filter(Boolean).join(' · ');
}

export function draftSummary(hasCategory: boolean, hasLocality: boolean) {
  if (hasCategory && hasLocality) return 'Draft ready for review';
  if (hasCategory) return 'Draft needs a locality';
  if (hasLocality) return 'Draft needs an issue category';
  return 'Draft needs an issue category and locality';
}

// Only pre-approved synthetic literals. Never try to infer names/addresses with a regex.
function demoInput(request: Request, body: unknown) {
  const key = process.env.OBSERVABILITY_TEST_TOKEN;
  if (process.env.OBSERVABILITY_CAPTURE_CONTENT !== 'true' || !key || key.length < 32) return;
  const provided = Buffer.from(request.headers.get('x-observability-test-token') ?? '');
  if (provided.length !== Buffer.byteLength(key) || !timingSafeEqual(provided, Buffer.from(key))) return;
  const text = (body as { text?: unknown } | null)?.text;
  if (text === 'A synthetic pothole needs repair.') return text;
}
