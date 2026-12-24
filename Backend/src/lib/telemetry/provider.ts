import { AsyncLocalStorage } from 'node:async_hooks';
import { request } from 'node:http';
import { AlwaysOnSampler, BasicTracerProvider, BatchSpanProcessor,
  type ReadableSpan, type SpanExporter } from '@opentelemetry/sdk-trace-base';
import { resourceFromAttributes } from '@opentelemetry/resources';
import { ProtobufTraceSerializer } from '@opentelemetry/otlp-transformer';
import type { Span } from '@opentelemetry/api';
import { debug, settings } from './config';

export type RagOutcome = 'empty' | 'ambiguous' | 'no-match' | 'matched' | 'unavailable' | 'abstained';

interface RequestState {
  root: Span;
  pending: ReadableSpan[];
  excluded: boolean;
  calls: number;
  ragOutcome?: RagOutcome;
  draftStatus?: string;
  failure?: string;
}

// Use the SDK serializer with a direct socket: no inherited OTLP headers,
// proxy environment, redirects, retries, or unrelated resource detectors.
function exporter(endpoint?: URL): SpanExporter {
  return {
    shutdown: async () => {},
    export(spans, done) {
      let finished = false;
      function complete(ok: boolean) {
        if (finished) return;
        finished = true;
        if (!ok) debug('Local export failed; batch dropped.');
        done({ code: ok ? 0 : 1 });
      }
      try {
        if (!endpoint) {
          for (const span of spans) console.info(JSON.stringify({
            name: span.name, ...span.spanContext(), parent: span.parentSpanContext?.spanId,
            start: span.startTime, duration: span.duration, status: span.status.code,
            attributes: span.attributes,
          }));
          return complete(true);
        }
        const bytes = ProtobufTraceSerializer.serializeRequest(spans);
        if (!bytes) return complete(false);
        const req = request(endpoint, {
          method: 'POST', agent: false, signal: AbortSignal.timeout(2000),
          headers: { 'Content-Type': 'application/x-protobuf', 'Content-Length': bytes.length },
        }, res => {
          res.on('error', () => complete(false));
          res.on('end', () => complete(res.statusCode === 200));
          res.resume();
        });
        req.on('error', () => complete(false));
        req.end(bytes);
      } catch { complete(false); }
    },
  };
}

function createProvider() {
  const config = settings();
  if (!config) return;
  const storage = new AsyncLocalStorage<RequestState>();
  const batch = new BatchSpanProcessor(exporter(config.endpoint), {
    maxQueueSize: 2048, maxExportBatchSize: 128, scheduledDelayMillis: 1000, exportTimeoutMillis: 3000,
  });
  // Private provider: never subscribe to Next HTTP spans or ambient baggage.
  const sdk = new BasicTracerProvider({
    resource: resourceFromAttributes({
      'service.name': config.service, 'openinference.project.name': config.project,
    }),
    sampler: new AlwaysOnSampler(),
    spanProcessors: [{
      onStart() {},
      onEnd(span) {
        const state = storage.getStore();
        if (!state || state.excluded) return;
        if (state.pending.length >= 64) state.excluded = true;
        else state.pending.push(span);
      },
      forceFlush: () => batch.forceFlush(),
      shutdown: () => batch.shutdown(),
    }],
  });
  const flush = () => sdk.forceFlush().catch(() => debug('Flush failed.'));
  process.once('beforeExit', () => void sdk.shutdown().catch(() => debug('Shutdown failed.')));
  // Next owns process termination; do not replace its signal handlers.
  for (const signal of ['SIGINT', 'SIGTERM'] as const) {
    if (process.listenerCount(signal)) process.prependOnceListener(signal, () => void flush());
  }
  return { storage, batch, flush, rate: config.rate, tracer: sdk.getTracer('lok-sahay.ai') };
}

const host = globalThis as typeof globalThis & {
  lokSahayTelemetry?: ReturnType<typeof createProvider> | null;
};

export function initialize() {
  if (host.lokSahayTelemetry === undefined) {
    try { host.lokSahayTelemetry = createProvider() ?? null; }
    catch {
      host.lokSahayTelemetry = null;
      debug('Initialization failed; telemetry disabled.');
    }
  }
  return host.lokSahayTelemetry;
}

export function current() {
  return host.lokSahayTelemetry?.storage.getStore();
}
