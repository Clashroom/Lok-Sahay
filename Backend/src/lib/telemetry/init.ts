import { LangfuseSpanProcessor } from '@langfuse/otel';
import { NodeSDK } from '@opentelemetry/sdk-node';

const AADHAAR_RE = /\b(\d{4})[\s-]?(\d{4})[\s-]?(\d{4})\b/g;
const PHONE_RE = /(?:\+91[\s-]?)?\b[6-9]\d{4}[\s-]?\d(\d{4})\b/g;
const EMAIL_RE = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi;

function scrubPii(value: unknown): unknown {
  if (typeof value === 'string') {
    return value
      .replace(AADHAAR_RE, 'XXXX-XXXX-$3')
      .replace(PHONE_RE, 'XXXXXX$1')
      .replace(EMAIL_RE, '[EMAIL]');
  }
  if (Array.isArray(value)) {
    return value.map((item) => scrubPii(item));
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      out[key] = scrubPii(val);
    }
    return out;
  }
  return value;
}

type GlobalWithTelemetry = typeof globalThis & {
  __lokSahayOtelSdk?: NodeSDK;
  __lokSahayLangfuseProcessor?: LangfuseSpanProcessor;
  __lokSahayTelemetryInitialized?: boolean;
  __lokSahayTelemetryEnabled?: boolean;
  __lokSahayShutdownRegistered?: boolean;
};

const g = globalThis as GlobalWithTelemetry;

function getValidatedBaseUrl(): string | null {
  const raw = process.env.LANGFUSE_BASE_URL?.trim();
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    const hostname = parsed.hostname.toLowerCase();
    // Enforce self-hosted only: explicitly refuse Langfuse Cloud hosts.
    if (hostname === 'cloud.langfuse.com' || hostname.endsWith('.cloud.langfuse.com')) {
      return null;
    }
    return raw.replace(/\/$/, '');
  } catch {
    return null;
  }
}

export function isLangfuseConfigured(): boolean {
  const flag = (process.env.LANGFUSE_ENABLED ?? '').trim().toLowerCase();
  if (flag === 'false' || flag === '0' || flag === 'off') {
    return false;
  }
  const publicKey = process.env.LANGFUSE_PUBLIC_KEY?.trim();
  const secretKey = process.env.LANGFUSE_SECRET_KEY?.trim();
  const baseUrl = getValidatedBaseUrl();
  // Never default to Langfuse Cloud — require an explicit self-hosted LANGFUSE_BASE_URL.
  if (!publicKey || !secretKey || !baseUrl) {
    return false;
  }
  if (flag === '' || flag === 'true' || flag === '1' || flag === 'on') {
    return true;
  }
  return false;
}

export function isLangfuseEnabled(): boolean {
  return Boolean(g.__lokSahayTelemetryEnabled && g.__lokSahayLangfuseProcessor);
}

function registerGracefulShutdown(sdk: NodeSDK): void {
  if (g.__lokSahayShutdownRegistered) return;
  g.__lokSahayShutdownRegistered = true;

  const shutdown = () => {
    void sdk.shutdown().catch(() => {
      // Never block process exit on telemetry flush failure.
    });
  };
  process.once('SIGTERM', shutdown);
  process.once('SIGINT', shutdown);
}

export function initLangfuseTelemetry(): boolean {
  if (g.__lokSahayTelemetryInitialized) {
    return Boolean(g.__lokSahayTelemetryEnabled);
  }
  g.__lokSahayTelemetryInitialized = true;

  if (!isLangfuseConfigured()) {
    g.__lokSahayTelemetryEnabled = false;
    return false;
  }

  try {
    const publicKey = process.env.LANGFUSE_PUBLIC_KEY!.trim();
    const secretKey = process.env.LANGFUSE_SECRET_KEY!.trim();
    const baseUrl = getValidatedBaseUrl()!;

    const processor = new LangfuseSpanProcessor({
      publicKey,
      secretKey,
      baseUrl,
      mediaUploadEnabled: false,
      environment:
        process.env.LANGFUSE_TRACING_ENVIRONMENT?.trim() || process.env.NODE_ENV || 'development',
      mask: ({ data }) => scrubPii(data),
    });

    const sdk = new NodeSDK({
      spanProcessors: [processor],
    });
    sdk.start();
    registerGracefulShutdown(sdk);

    g.__lokSahayLangfuseProcessor = processor;
    g.__lokSahayOtelSdk = sdk;
    g.__lokSahayTelemetryEnabled = true;

    console.info(`[Telemetry] Self-hosted Langfuse OpenTelemetry initialized (baseUrl=${baseUrl}).`);
    return true;
  } catch (err) {
    g.__lokSahayTelemetryEnabled = false;
    const errName = err instanceof Error ? err.name : 'UnknownError';
    console.warn(`[Telemetry] Langfuse initialization failed (${errName}); continuing without tracing.`);
    return false;
  }
}

export async function forceFlushLangfuse(): Promise<void> {
  if (!g.__lokSahayLangfuseProcessor) return;
  try {
    await g.__lokSahayLangfuseProcessor.forceFlush();
  } catch {
    // Telemetry errors must never break application flows.
  }
}

export function getLangfuseSpanProcessor(): LangfuseSpanProcessor | undefined {
  return g.__lokSahayLangfuseProcessor;
}
