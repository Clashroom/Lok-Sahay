import { randomUUID } from 'node:crypto';
import { ROOT_CONTEXT, SpanStatusCode, trace, type Span } from '@opentelemetry/api';
import { current, initialize, type RagOutcome } from './provider';
import { draftSummary, excluded, extractSessionIdFromRequest, resolveAuthenticatedUserId, restrictedCategory, sessionInput } from './privacy';

type Stage = 'request-validation' | 'queue-wait' | 'response-serialization' | 'speech-transcription' | 'whatsapp-otp-send'
  | 'scope-classification' | 'location-extraction' | 'taluka-resolution' | 'locality-resolution' | 'locality-match-validation'
  | 'intake-agent' | 'description-generation' | 'policy-field-extraction' | 'conversational-reply'
  | 'grievance-rag-agent' | 'category-retrieval' | 'grounded-selection'
  | 'qwen-generation' | 'case-evidence-summary'
  | 'embedding-generation' | 'vector-search' | 'incident-proposal' | 'incident-resolve' | 'memory-ranking';
type Failure = 'validation' | 'busy' | 'timeout' | 'cancelled' | 'model' | 'processing' | 'structured-output' | 'delivery';

export function category(error: unknown): Failure {
  if (error instanceof Error) {
    if (error.name === 'TimeoutError') return 'timeout';
    if (error.name === 'AbortError') return 'cancelled';
    if (error.name === 'OutputParserException' || error.name === 'ZodError') return 'structured-output';
  }
  return 'model';
}

export function finish(span?: Span, failure?: Failure, endTime?: number) {
  if (!span) return;
  try {
    if (failure) span.setAttribute('error.type', failure);
    span.setStatus({ code: failure ? SpanStatusCode.ERROR : SpanStatusCode.OK });
    span.end(endTime ?? performance.timeOrigin + performance.now());
  } catch { /* Never replace an application error. */ }
}

// Queue work has no HTTP request or citizen session. Record only the attempt
// and provider outcome, never the ticket, destination, message or exception.
export async function observeWhatsAppUpdate(attempt: number, send: () => Promise<void>) {
  const provider = initialize();
  if (!provider || Math.random() >= provider.rate) return send();
  let root: Span;
  try {
    root = provider.tracer.startSpan('whatsapp-notification-send', {
      attributes: { 'openinference.span.kind': 'TOOL', 'delivery.attempt': attempt },
    }, ROOT_CONTEXT);
  } catch { return send(); }
  return provider.storage.run({ root, pending: [], excluded: false, calls: 0 }, async () => {
    const state = current()!;
    let accepted = false;
    try {
      await send();
      accepted = true;
    } finally {
      finish(root, accepted ? undefined : 'delivery');
      try {
        if (!state.excluded) for (const span of state.pending) provider.batch.onEnd(span);
      } catch { /* Never retry an accepted message because tracing failed. */ }
    }
  });
}

export function startChildObservation(name: Stage, parent?: Span) {
  const state = current();
  if (!state || state.excluded) return;
  try {
    const kind = name === 'qwen-generation' ? 'LLM'
      : name === 'embedding-generation' ? 'EMBEDDING'
      : name === 'speech-transcription' || name === 'whatsapp-otp-send' ? 'TOOL'
      : (name === 'category-retrieval' || name === 'vector-search' || name === 'memory-ranking') ? 'RETRIEVER'
      : name.endsWith('-agent') ? 'AGENT' : 'CHAIN';
    return initialize()?.tracer.startSpan(name, {
      startTime: performance.timeOrigin + performance.now(),
      attributes: { 'openinference.span.kind': kind },
    }, trace.setSpan(ROOT_CONTEXT, parent ?? state.root));
  } catch { return; }
}

export async function observe<T>(name: Stage, run: (span?: Span) => T | Promise<T>, parent?: Span): Promise<T> {
  const span = startChildObservation(name, parent);
  const start = performance.now();
  try {
    const result = await run(span);
    finish(span, name === 'request-validation' && result && typeof result === 'object'
      && 'success' in result && !result.success ? 'validation' : undefined);
    return result;
  } catch (error) {
    finish(span, name === 'queue-wait' ? 'busy' : name === 'speech-transcription' ? 'processing'
      : name === 'whatsapp-otp-send' ? 'delivery' : category(error));
    throw error;
  } finally {
    if (span && name === 'queue-wait') {
      try { current()?.root.setAttribute('queue.wait_ms', performance.now() - start); }
      catch { /* The caller still owns the acquired slot. */ }
    }
  }
}

export function language(value: string) {
  try {
    if (['en', 'mr', 'hi', 'auto'].includes(value)) current()?.root.setAttribute('language', value);
  } catch { /* Metadata is optional. */ }
}

export function failed(reason: Failure) {
  const state = current();
  if (state) state.failure ??= reason;
}

export function recordRagOutcome(agent: Span | undefined, outcome: RagOutcome) {
  const state = current();
  if (!state || state.excluded) return;
  state.ragOutcome = outcome;
  state.root.setAttribute('rag.outcome', outcome);
  agent?.setAttribute('rag.outcome', outcome);
}

export function recordAgentResult(count: number, kind: 'matches' | 'proposals') {
  const state = current();
  if (!state || state.excluded) return;
  state.draftStatus = kind === 'matches' ? count + ' similar cases' : count ? 'Duplicate proposal pending review' : 'No duplicate proposal';
  state.root.setAttribute('agent.' + kind, count);
}

export interface RetrievalTelemetryMeta {
  mode?: string;
  modelId?: string;
  modelRevision?: string;
  policyVersion?: string;
  reasonCodes?: string[];
  durationMs?: number;
  candidateCount?: number;
  restrictedExcluded?: number;
  agreementLabel?: string;
}

// Eligible-only aggregate metadata: zero raw text, PII, receipts, or protected case details.
export function recordRetrievalMetadata(meta: RetrievalTelemetryMeta, span?: Span) {
  const state = current();
  if (!state || state.excluded) return;
  const target = span ?? state.root;
  try {
    if (meta.mode) target.setAttribute('retrieval.mode', meta.mode.slice(0, 64));
    if (meta.modelId) target.setAttribute('embedding.model_id', meta.modelId.slice(0, 96));
    if (meta.modelRevision) target.setAttribute('embedding.model_revision', meta.modelRevision.slice(0, 64));
    if (meta.policyVersion) target.setAttribute('policy.version', meta.policyVersion.slice(0, 64));
    if (Array.isArray(meta.reasonCodes) && meta.reasonCodes.length > 0) {
      target.setAttribute(
        'policy.reason_codes',
        meta.reasonCodes.filter(c => /^[A-Z0-9_:-]{1,64}$/.test(c)).slice(0, 12).join(','),
      );
    }
    if (typeof meta.durationMs === 'number' && Number.isFinite(meta.durationMs)) {
      target.setAttribute('retrieval.duration_ms', Math.max(0, Math.round(meta.durationMs)));
    }
    if (typeof meta.candidateCount === 'number' && Number.isFinite(meta.candidateCount)) {
      target.setAttribute('retrieval.candidate_count', Math.max(0, Math.floor(meta.candidateCount)));
    }
    if (typeof meta.restrictedExcluded === 'number' && Number.isFinite(meta.restrictedExcluded)) {
      target.setAttribute('retrieval.restricted_excluded', Math.max(0, Math.floor(meta.restrictedExcluded)));
    }
    if (meta.agreementLabel) {
      const safeLabels = new Set(['Both methods agree', 'Phrase guide only', 'Semantic match only', 'Needs review']);
      if (safeLabels.has(meta.agreementLabel)) {
        target.setAttribute('rag.agreement_label', meta.agreementLabel);
      }
    }
  } catch { /* Telemetry metadata is optional. */ }
}

export function recordDraftStatus(hasCategory: boolean, hasLocality: boolean) {
  const state = current();
  if (state && !state.excluded) state.draftStatus = draftSummary(hasCategory, hasLocality);
}

export function suppressTrace() {
  const state = current();
  if (state) {
    state.excluded = true;
    state.pending.length = 0;
  }
}

export async function checkCategory(id?: string) {
  const state = current();
  if (!state || state.excluded || !id) return;
  try { state.excluded = await restrictedCategory(id); }
  catch { state.excluded = true; }
  if (state.excluded) state.pending.length = 0;
}

export async function withTrace(name: 'civic-intake-chat' | 'civic-intake-asr' | 'memory-agent' | 'duplicate-agent' | 'otp-request' | 'otp-verify', request: Request,
  body: unknown, run: () => Promise<Response>, startTime: number) {
  const provider = initialize();
  if (!provider || Math.random() >= provider.rate) return run();
  const agent = name.endsWith('-agent');
  const otp = name === 'otp-request' || name === 'otp-verify';
  let root: Span;
  try {
    if (await excluded(request, body)) return run();
    const displayName = name === 'civic-intake-chat' ? 'Intake + RAG' : name;
    root = provider.tracer.startSpan(displayName, { startTime, attributes: {
      'openinference.span.kind': agent ? 'AGENT' : 'CHAIN', 'request.id': randomUUID(),
      'http.route': otp ? '/api/citizen/otp/' + name.slice(4)
        : name === 'memory-agent' ? '/api/officer/memory'
        : name === 'duplicate-agent' ? '/api/grievances'
        : name === 'civic-intake-chat' ? '/api/chat' : '/api/asr',
      'session.id': otp ? undefined : extractSessionIdFromRequest(request),
      'user.id': otp ? undefined : await resolveAuthenticatedUserId(request),
      'input.value': otp ? 'Private sign-in' : agent ? (name === 'memory-agent' ? 'Retrieve similar cases' : 'Check for duplicate reports') : sessionInput(request, body, name === 'civic-intake-asr'),
      'input.mime_type': 'text/plain',
    } }, ROOT_CONTEXT);
  } catch { return run(); }

  return provider.storage.run({ root, pending: [], excluded: false, calls: 0 }, async () => {
    const state = current()!;
    let status = 500;
    try {
      const response = await run();
      status = response.status;
      return response;
    } finally {
      try {
        const outcome = status >= 400
          ? `Request failed · ${state.failure ?? 'processing'} (HTTP ${status})`
          : otp ? (name === 'otp-request' ? 'Code issued' : 'Code verified')
          : agent ? state.draftStatus ?? 'Case processed'
          : name === 'civic-intake-asr' ? 'Speech processed · transcript private'
          : `${state.ragOutcome ? 'RAG: ' + state.ragOutcome + ' · ' : ''}${state.draftStatus ?? 'Reply generated'} · reply private`;
        root.setAttributes({
          'http.response.status_code': status, 'llm.invocation_count': state.calls,
          'output.value': outcome, 'output.mime_type': 'text/plain',
        });
        root.setStatus({ code: status >= 400 ? SpanStatusCode.ERROR : SpanStatusCode.OK });
        if (state.failure) root.setAttribute('error.type', state.failure);
        root.end(performance.timeOrigin + performance.now());
        if (!state.excluded) for (const span of state.pending) provider.batch.onEnd(span);
        state.pending.length = 0;
      } catch { /* Drop a failed trace, never retry the request. */ }
    }
  });
}
