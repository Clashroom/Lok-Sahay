import {
  propagateAttributes,
  startActiveObservation,
  startObservation,
  type LangfuseGenerationAttributes,
  type LangfuseSpanAttributes,
} from '@langfuse/tracing';
import { AUTH_COOKIE_NAME, verifyAuthToken } from '../authJwt';
import { initLangfuseTelemetry, isLangfuseEnabled } from './init';

const SESSION_ID_RE = /^[a-zA-Z0-9_-]{8,96}$/;
const PHONE_LIKE_RE = /^(?:\+?91)?[6-9]\d{9}$/;
const AADHAAR_LIKE_RE = /^\d{12}$/;

export interface SafeObservation {
  update: (attrs: LangfuseSpanAttributes & LangfuseGenerationAttributes) => void;
  end: () => void;
}

const NOOP_OBSERVATION: SafeObservation = {
  update: () => {},
  end: () => {},
};

export function maskTelemetryText(value: string): string {
  return value
    .replace(/\b(\d{4})[\s-]?(\d{4})[\s-]?(\d{4})\b/g, 'XXXX-XXXX-$3')
    .replace(/(?:\+91[\s-]?)?\b[6-9]\d{5}(\d{4})\b/g, 'XXXXXX$1')
    .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, '[EMAIL]');
}

/**
 * Validates an anonymous opaque intakeSessionId and rejects values resembling
 * raw phone numbers, Aadhaar numbers, or email addresses.
 */
export function resolveSessionId(candidate?: string | null): string | undefined {
  if (typeof candidate !== 'string') return undefined;
  const trimmed = candidate.trim();
  if (!trimmed || trimmed.includes('@')) return undefined;
  if (PHONE_LIKE_RE.test(trimmed.replace(/[\s-]/g, ''))) return undefined;
  if (AADHAAR_LIKE_RE.test(trimmed.replace(/[\s-]/g, ''))) return undefined;
  if (!SESSION_ID_RE.test(trimmed)) return undefined;
  return trimmed;
}

export function extractSessionIdFromRequest(
  request: Request,
  bodySessionId?: string | null,
): string | undefined {
  return (
    resolveSessionId(bodySessionId) ??
    resolveSessionId(request.headers.get('x-loksahay-session-id'))
  );
}

function readCookieValue(cookieHeader: string | null, name: string): string | undefined {
  if (!cookieHeader) return undefined;
  const parts = cookieHeader.split(';');
  for (const part of parts) {
    const [k, ...rest] = part.trim().split('=');
    if (k === name) {
      return decodeURIComponent(rest.join('='));
    }
  }
  return undefined;
}

/**
 * Extracts an opaque internal user ID only for authenticated sessions.
 * Never returns raw phone numbers, Aadhaar numbers, or emails.
 */
export async function resolveAuthenticatedUserId(request: Request): Promise<string | undefined> {
  try {
    const token = readCookieValue(request.headers.get('cookie'), AUTH_COOKIE_NAME);
    if (!token) return undefined;
    const user = await verifyAuthToken(token);
    if (!user.id || user.id.includes('@') || PHONE_LIKE_RE.test(user.id) || AADHAAR_LIKE_RE.test(user.id)) {
      return undefined;
    }
    return user.id;
  } catch {
    return undefined;
  }
}

export function safeTelemetryErrorCode(err: unknown): string {
  if (err && typeof err === 'object') {
    const name = 'name' in err ? String((err as { name?: unknown }).name ?? '') : '';
    const message = 'message' in err ? String((err as { message?: unknown }).message ?? '') : '';
    if (name === 'TimeoutError' || name === 'AbortError' || /timeout|aborted/i.test(message)) {
      return 'timeout';
    }
    if (/invalid response|output safety|unsafe/i.test(message)) {
      return 'invalid_response';
    }
    if (/ollama request failed|econnrefused|fetch failed|unavailable/i.test(message)) {
      return 'upstream_unavailable';
    }
    if (/decode audio|unsupported|corrupted|empty|exceeds/i.test(message)) {
      return 'audio_decode_error';
    }
    if (/missing indic-transcribe|could not initialize/i.test(message)) {
      return 'model_init_error';
    }
  }
  return 'operation_error';
}

export function ensureTelemetryReady(): boolean {
  try {
    return isLangfuseEnabled() || initLangfuseTelemetry();
  } catch {
    return false;
  }
}

export interface TraceOptions {
  name: string;
  sessionId?: string;
  userId?: string;
  tags?: string[];
  metadata?: Record<string, unknown>;
  exclude?: boolean;
}

export async function withTrace<T>(
  options: TraceOptions,
  fn: (trace: SafeObservation) => Promise<T>,
): Promise<T> {
  if (options.exclude || !ensureTelemetryReady()) {
    return fn(NOOP_OBSERVATION);
  }

  let callbackInvoked = false;
  try {
    return await startActiveObservation(options.name, async (rootSpan) => {
      const safeTrace: SafeObservation = {
        update: (attrs) => {
          try {
            rootSpan.update(attrs);
          } catch {
            // Telemetry failures must never affect runtime execution.
          }
        },
        end: () => {
          try {
            rootSpan.end();
          } catch {
            // Telemetry failures must never affect runtime execution.
          }
        },
      };

      try {
        const stringMeta: Record<string, string> = {};
        if (options.metadata) {
          for (const [k, v] of Object.entries(options.metadata)) {
            if (v !== undefined && v !== null) {
              stringMeta[k] = typeof v === 'string' ? v : String(v);
            }
          }
        }
        return await propagateAttributes(
          {
            traceName: options.name,
            sessionId: options.sessionId,
            userId: options.userId,
            tags: options.tags,
            metadata: Object.keys(stringMeta).length > 0 ? stringMeta : undefined,
          },
          () => {
            callbackInvoked = true;
            return fn(safeTrace);
          },
        );
      } catch (err) {
        if (!callbackInvoked) {
          return fn(NOOP_OBSERVATION);
        }
        try {
          rootSpan.update({
            level: 'ERROR',
            statusMessage: safeTelemetryErrorCode(err),
          });
        } catch {
          // Ignore telemetry error
        }
        throw err;
      }
    });
  } catch (err) {
    if (!callbackInvoked) {
      return fn(NOOP_OBSERVATION);
    }
    throw err;
  }
}

export type ChildObservationType = 'span' | 'generation' | 'guardrail' | 'event';

export function startChildObservation(
  name: string,
  type: ChildObservationType = 'span',
  attributes?: LangfuseSpanAttributes & LangfuseGenerationAttributes,
): SafeObservation {
  if (!isLangfuseEnabled()) {
    return NOOP_OBSERVATION;
  }
  try {
    const obs =
      type === 'generation'
        ? startObservation(name, attributes ?? {}, { asType: 'generation' })
        : type === 'guardrail'
          ? startObservation(name, attributes ?? {}, { asType: 'guardrail' })
          : type === 'event'
            ? startObservation(name, attributes ?? {}, { asType: 'event' })
            : startObservation(name, attributes ?? {}, { asType: 'span' });

    return {
      update: (attrs) => {
        try {
          if ('update' in obs && typeof obs.update === 'function') {
            obs.update(attrs);
          }
        } catch {
          // Ignore telemetry error
        }
      },
      end: () => {
        try {
          if ('end' in obs && typeof obs.end === 'function') {
            obs.end();
          }
        } catch {
          // Ignore telemetry error
        }
      },
    };
  } catch {
    return NOOP_OBSERVATION;
  }
}

export function nsToMs(ns?: number): number | undefined {
  if (typeof ns !== 'number' || !Number.isFinite(ns) || ns < 0) return undefined;
  return Number((ns / 1_000_000).toFixed(2));
}

export interface OllamaTimingPayload {
  prompt_eval_count?: number;
  eval_count?: number;
  total_duration?: number;
  eval_duration?: number;
}

export function extractOllamaMetrics(payload: OllamaTimingPayload): {
  usageDetails?: Record<string, number>;
  timingMetadata: Record<string, number>;
} {
  const usageDetails: Record<string, number> = {};
  if (typeof payload.prompt_eval_count === 'number' && Number.isFinite(payload.prompt_eval_count)) {
    usageDetails.input = payload.prompt_eval_count;
  }
  if (typeof payload.eval_count === 'number' && Number.isFinite(payload.eval_count)) {
    usageDetails.output = payload.eval_count;
  }
  if (usageDetails.input !== undefined || usageDetails.output !== undefined) {
    usageDetails.total = (usageDetails.input ?? 0) + (usageDetails.output ?? 0);
  }

  const timingMetadata: Record<string, number> = {};
  const totalMs = nsToMs(payload.total_duration);
  const evalMs = nsToMs(payload.eval_duration);
  if (totalMs !== undefined) timingMetadata.ollamaTotalDurationMs = totalMs;
  if (evalMs !== undefined) timingMetadata.ollamaEvalDurationMs = evalMs;

  return {
    usageDetails: Object.keys(usageDetails).length > 0 ? usageDetails : undefined,
    timingMetadata,
  };
}
