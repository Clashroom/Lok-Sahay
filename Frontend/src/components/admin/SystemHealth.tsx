import { useCallback, useEffect, useState } from 'react';
import {
  ArrowPathIcon,
  CheckCircleIcon,
  ExclamationTriangleIcon,
  ServerStackIcon,
  XCircleIcon,
} from '@heroicons/react/24/outline';
import { API_BASE_URL, ENABLE_BACKEND_API } from '../../config/siteConfig';

export type HealthStatus = 'HEALTHY' | 'DEGRADED' | 'UNAVAILABLE';

export type HealthServiceKey =
  | 'database'
  | 'presidio'
  | 'chatModel'
  | 'safetyModel'
  | 'embeddings'
  | 'vectorStore'
  | 'asr'
  | 'phoenix'
  | 'n8n';

export interface AdminHealthResponse {
  status: HealthStatus;
  checkedAt: string;
  services: Partial<Record<HealthServiceKey, HealthStatus>> &
    Record<'database' | 'presidio' | 'chatModel' | 'safetyModel' | 'asr' | 'phoenix' | 'n8n', HealthStatus>;
  capabilities: {
    manualFiling: boolean;
    aiIntake: boolean;
    voiceIntake?: boolean;
    officerActions: boolean;
  };
  retrievalMode?: string;
  embeddingProvider?: string;
  vectorStorage?: string;
  rankingMethod?: string;
  embedding?: {
    mode?: string;
    isFallback?: boolean;
    modelId?: string;
    modelRevision?: string;
    preprocessingVersion?: string;
    dimension?: number;
  };
  vectorStore?: {
    pgvectorAvailable?: boolean;
    vectorStorage?: string;
    rankingMethod?: string;
    documentCount?: number;
    pendingJobs?: number;
    failedJobs?: number;
  };
  guidance?: Partial<Record<HealthServiceKey, string>>;
}

const SERVICE_LIST: Array<{ key: HealthServiceKey; label: string; role: string; optional?: boolean }> = [
  { key: 'database', label: 'PostgreSQL Database', role: 'Case storage & audit' },
  { key: 'presidio', label: 'Presidio Privacy Worker', role: 'PII masking & screening' },
  { key: 'chatModel', label: 'Chat Model (Qwen)', role: 'Guided intake triage' },
  { key: 'safetyModel', label: 'Safety Model (Llama Guard)', role: 'Independent safety check' },
  { key: 'embeddings', label: 'Embeddings Adapter', role: 'Multilingual retrieval', optional: true },
  { key: 'vectorStore', label: 'Vector Store', role: 'Hybrid search index', optional: true },
  { key: 'asr', label: 'Speech Recognition (ASR)', role: 'Voice complaint intake' },
  { key: 'phoenix', label: 'Phoenix Telemetry', role: 'Optional trace viewer' },
  { key: 'n8n', label: 'n8n Notifications', role: 'Optional dispatch queue' },
];

const CAPABILITY_LIST: Array<{
  key: 'manualFiling' | 'aiIntake' | 'voiceIntake' | 'officerActions';
  label: string;
  optional?: boolean;
}> = [
  { key: 'manualFiling', label: 'Manual Filing' },
  { key: 'aiIntake', label: 'AI-Assisted Intake' },
  { key: 'voiceIntake', label: 'Voice Intake', optional: true },
  { key: 'officerActions', label: 'Officer Actions' },
];

const STATUS_BADGE: Record<
  HealthStatus,
  { bg: string; text: string; border: string; label: string }
> = {
  HEALTHY: {
    bg: 'bg-emerald-50',
    text: 'text-emerald-900',
    border: 'border-emerald-300',
    label: 'HEALTHY',
  },
  DEGRADED: {
    bg: 'bg-amber-50',
    text: 'text-amber-950',
    border: 'border-amber-300',
    label: 'DEGRADED',
  },
  UNAVAILABLE: {
    bg: 'bg-red-50',
    text: 'text-red-900',
    border: 'border-red-300',
    label: 'UNAVAILABLE',
  },
};

function StatusIcon({ status }: { status: HealthStatus }) {
  if (status === 'HEALTHY') {
    return <CheckCircleIcon className="w-4 h-4 text-emerald-700 shrink-0" aria-hidden="true" />;
  }
  if (status === 'DEGRADED') {
    return <ExclamationTriangleIcon className="w-4 h-4 text-amber-700 shrink-0" aria-hidden="true" />;
  }
  return <XCircleIcon className="w-4 h-4 text-red-700 shrink-0" aria-hidden="true" />;
}

function formatCheckedAt(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function isHealthStatus(value: unknown): value is HealthStatus {
  return value === 'HEALTHY' || value === 'DEGRADED' || value === 'UNAVAILABLE';
}

async function fetchAdminHealth(manualRefresh: boolean): Promise<{
  health: AdminHealthResponse | null;
  error: string | null;
}> {
  const url = `${API_BASE_URL}/admin/health${manualRefresh ? '?refresh=1' : ''}`;
  const response = await fetch(url, {
    method: 'GET',
    credentials: 'same-origin',
    cache: 'no-store',
    signal: AbortSignal.timeout(15000),
  });
  if (response.status === 401 || response.status === 403) {
    return {
      health: null,
      error: 'Administrator session required to view live service readiness.',
    };
  }
  const payload = (await response.json().catch(() => null)) as
    | AdminHealthResponse
    | { data?: AdminHealthResponse; error?: { message?: string } }
    | null;
  const body =
    payload && 'data' in payload && payload.data
      ? payload.data
      : (payload as AdminHealthResponse | null);

  if (!response.ok || !body || !isHealthStatus(body.status) || !body.services || !body.capabilities) {
    const message =
      payload && 'error' in payload && payload.error?.message
        ? payload.error.message
        : 'Service readiness report is currently unavailable.';
    return { health: null, error: message };
  }
  return { health: body, error: null };
}

export default function SystemHealth() {
  const [health, setHealth] = useState<AdminHealthResponse | null>(null);
  const [loading, setLoading] = useState(ENABLE_BACKEND_API);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleRefresh = useCallback(async () => {
    if (!ENABLE_BACKEND_API) return;
    setRefreshing(true);
    setError(null);
    try {
      const result = await fetchAdminHealth(true);
      if (result.health) setHealth(result.health);
      if (result.error) {
        if (!result.health && result.error.includes('Administrator session')) {
          setHealth(null);
        }
        setError(result.error);
      }
    } catch {
      setError('Could not reach the backend health endpoint. Please retry.');
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    if (!ENABLE_BACKEND_API) return;
    let cancelled = false;
    fetchAdminHealth(false)
      .then((result) => {
        if (cancelled) return;
        setHealth(result.health);
        setError(result.error);
      })
      .catch(() => {
        if (cancelled) return;
        setError('Could not reach the backend health endpoint. Please retry.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const overallStyle = health ? STATUS_BADGE[health.status] : STATUS_BADGE.UNAVAILABLE;

  return (
    <section
      aria-labelledby="system-health-heading"
      className="rounded-2xl border border-slate-300 bg-white p-4 sm:p-5 shadow-2xs space-y-4"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 pb-3.5">
        <div className="flex items-start gap-2.5">
          <span className="w-9 h-9 rounded-xl bg-[#0B2545] text-white flex items-center justify-center shrink-0">
            <ServerStackIcon className="w-5 h-5" aria-hidden="true" />
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 id="system-health-heading" className="text-base sm:text-lg font-extrabold text-[#0B2545]">
                System Health &amp; Readiness
              </h2>
              {health && (
                <span
                  aria-label={`Overall system status: ${overallStyle.label}`}
                  className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border text-xs font-bold ${overallStyle.bg} ${overallStyle.text} ${overallStyle.border}`}
                >
                  <StatusIcon status={health.status} />
                  <span>{overallStyle.label}</span>
                </span>
              )}
            </div>
            <p className="text-xs text-slate-600 mt-0.5">
              {health?.checkedAt
                ? `Last checked at ${formatCheckedAt(health.checkedAt)}`
                : ENABLE_BACKEND_API
                  ? 'Dependency status across filing, privacy, AI, and optional services.'
                  : 'Live backend health monitoring is disabled in preview mode.'}
            </p>
          </div>
        </div>

        {ENABLE_BACKEND_API && (
          <button
            type="button"
            onClick={() => void handleRefresh()}
            disabled={loading || refreshing}
            aria-busy={refreshing}
            className="min-h-[40px] px-3.5 py-2 rounded-xl border border-[#0B2545] bg-white hover:bg-slate-50 disabled:opacity-60 text-[#0B2545] text-xs font-bold inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
          >
            <ArrowPathIcon
              className={`w-4 h-4 shrink-0 ${refreshing ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>{refreshing ? 'Refreshing…' : 'Refresh'}</span>
          </button>
        )}
      </div>

      {!ENABLE_BACKEND_API && (
        <p role="status" className="rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs font-semibold text-amber-950">
          Preview mode active. Connect to a local or connected backend to inspect live service health.
        </p>
      )}

      {ENABLE_BACKEND_API && loading && !health && (
        <div role="status" aria-live="polite" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {SERVICE_LIST.map((svc) => (
            <div
              key={svc.key}
              className="h-18 rounded-xl border border-slate-200 bg-slate-50 animate-pulse p-3"
              aria-label={`Loading ${svc.label} status`}
            />
          ))}
        </div>
      )}

      {ENABLE_BACKEND_API && error && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-3 text-xs sm:text-sm text-red-900 flex items-start gap-2.5"
        >
          <XCircleIcon className="w-5 h-5 text-red-700 shrink-0 mt-0.5" aria-hidden="true" />
          <div className="space-y-1">
            <p className="font-bold">{error}</p>
            {health && (
              <p className="text-xs text-red-800">Showing the last recorded readiness snapshot below.</p>
            )}
          </div>
        </div>
      )}

      {health && (
        <div className="space-y-4">
          {/* Capabilities strip */}
          <div
            role="region"
            aria-label="Portal capabilities"
            className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5"
          >
            <span className="text-xs font-bold uppercase tracking-wide text-slate-600 mr-1">
              Capabilities:
            </span>
            {CAPABILITY_LIST.filter(
              ({ key, optional }) => !optional || typeof health.capabilities[key] === 'boolean',
            ).map(({ key, label }) => {
              const enabled = Boolean(health.capabilities[key]);
              return (
                <span
                  key={key}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-xs font-bold ${
                    enabled
                      ? 'bg-emerald-50 text-emerald-900 border-emerald-300'
                      : 'bg-red-50 text-red-900 border-red-300'
                  }`}
                >
                  <span
                    className={`w-2 h-2 rounded-full ${enabled ? 'bg-emerald-600' : 'bg-red-600'}`}
                    aria-hidden="true"
                  />
                  <span>
                    {label}: {enabled ? 'Available' : 'Unavailable'}
                  </span>
                </span>
              );
            })}
          </div>

          {/* P3-01: 3 Distinct Honest Retrieval Diagnostics Fields */}
          {(health.embeddingProvider ||
            health.vectorStorage ||
            health.rankingMethod ||
            health.retrievalMode ||
            health.embedding ||
            health.vectorStore) && (
            <div
              role="region"
              aria-label="Retrieval provider, storage, and ranking method"
              className="rounded-xl border border-blue-200 bg-blue-50/60 p-3.5 space-y-2.5 text-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold uppercase tracking-wide text-[#0B2545]">
                  Retrieval Execution Path
                </span>
                {health.vectorStore && (
                  <span className="font-mono text-[11px] text-slate-700 tabular-nums">
                    pgvector extension: {health.vectorStore.pgvectorAvailable ? 'installed' : 'not installed'} ·
                    docs: {health.vectorStore.documentCount ?? 0} · pending: {health.vectorStore.pendingJobs ?? 0}
                    {(health.vectorStore.failedJobs ?? 0) > 0
                      ? ` · failed: ${health.vectorStore.failedJobs}`
                      : ''}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 space-y-0.5">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    Embedding Provider
                  </p>
                  <p
                    className={`font-mono text-xs font-bold break-all ${
                      health.embedding?.isFallback ? 'text-amber-900' : 'text-[#0B2545]'
                    }`}
                  >
                    {health.embeddingProvider ?? health.embedding?.mode ?? 'unavailable'}
                  </p>
                  {health.embedding?.modelId && (
                    <p className="font-mono text-[10px] text-slate-600 break-all">
                      {health.embedding.modelId}
                      {health.embedding.modelRevision ? `@${health.embedding.modelRevision}` : ''}
                      {health.embedding.dimension ? ` (${health.embedding.dimension}d)` : ''}
                    </p>
                  )}
                </div>

                <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 space-y-0.5">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    Vector Storage
                  </p>
                  <p className="font-mono text-xs font-bold text-[#0B2545]">
                    {health.vectorStorage ?? health.vectorStore?.vectorStorage ?? 'postgres-json'}
                  </p>
                  <p className="text-[10px] text-slate-600">
                    {health.vectorStore?.pgvectorAvailable
                      ? 'Native extension available as capability'
                      : 'No native pgvector extension'}
                  </p>
                </div>

                <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 space-y-0.5">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    Ranking Method
                  </p>
                  <p className="font-mono text-xs font-bold text-[#0B2545]">
                    {health.rankingMethod ??
                      health.vectorStore?.rankingMethod ??
                      'Application cosine ranking'}
                  </p>
                  {health.retrievalMode && (
                    <p className="font-mono text-[10px] text-slate-600">
                      mode: {health.retrievalMode}
                    </p>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Service status grid */}
          <div
            role="list"
            aria-label="Service dependency status"
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3"
          >
            {SERVICE_LIST.filter(
              ({ key, optional }) => !optional || isHealthStatus(health.services[key]),
            ).map(({ key, label, role }) => {
              const rawStatus = health.services[key];
              const status: HealthStatus = isHealthStatus(rawStatus) ? rawStatus : 'UNAVAILABLE';
              const style = STATUS_BADGE[status];
              const tip = health.guidance?.[key];

              return (
                <div
                  key={key}
                  role="listitem"
                  className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 flex flex-col justify-between gap-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-extrabold text-[#0B2545] leading-snug">{label}</p>
                      <p className="text-[11px] text-slate-600">{role}</p>
                    </div>
                    <span
                      aria-label={`${label}: ${style.label}`}
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[11px] font-bold shrink-0 ${style.bg} ${style.text} ${style.border}`}
                    >
                      <StatusIcon status={status} />
                      <span>{style.label}</span>
                    </span>
                  </div>
                  {tip && status !== 'HEALTHY' && (
                    <p className="text-[11px] text-[#9A3412] font-medium leading-snug border-t border-slate-200 pt-1.5">
                      {tip}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
