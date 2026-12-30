import { existsSync } from 'node:fs';
import path from 'node:path';
import { prisma } from './db';
import { checkPresidioHealth } from './presidio';
import { checkSafetyModelHealth } from './intakeSafety';
import { checkEmbeddingsHealth } from './embeddings';
import { getVectorStoreStatus, type RankingMethodLabel, type RetrievalMode, type VectorStorageMode } from './vectorStore';
import { settings as telemetrySettings } from './telemetry/config';
import { webhookConfig } from './webhooks';

export type ServiceStatus = 'HEALTHY' | 'DEGRADED' | 'UNAVAILABLE';

export interface ServiceStatuses {
  database: ServiceStatus;
  presidio: ServiceStatus;
  chatModel: ServiceStatus;
  safetyModel: ServiceStatus;
  embeddings: ServiceStatus;
  vectorStore: ServiceStatus;
  asr: ServiceStatus;
  phoenix: ServiceStatus;
  n8n: ServiceStatus;
}

export interface Capabilities {
  manualFiling: boolean;
  aiIntake: boolean;
  voiceIntake: boolean;
  officerActions: boolean;
}

export type ServiceGuidance = Record<keyof ServiceStatuses, string>;

export interface HealthReport {
  status: ServiceStatus;
  checkedAt: string;
  services: ServiceStatuses;
  capabilities: Capabilities;
  guidance: ServiceGuidance;
  retrievalMode: RetrievalMode;
  embeddingProvider: string;
  vectorStorage: VectorStorageMode;
  rankingMethod: RankingMethodLabel;
  embedding: {
    mode: string;
    isFallback: boolean;
    modelId: string;
    modelRevision: string;
    preprocessingVersion: string;
    dimension: number;
  };
  vectorStore: {
    pgvectorAvailable: boolean;
    vectorStorage: VectorStorageMode;
    rankingMethod: RankingMethodLabel;
    documentCount: number;
    pendingJobs: number;
    failedJobs: number;
  };
}

const CACHE_TTL_MS = 20_000;
const MIN_REFRESH_GAP_MS = 5_000;

const REQUIRED_ASR_FILES = [
  'encoder.fp16.onnx',
  'encoder.fp16.onnx.data',
  'decoder.fp16.onnx',
  'decoder.fp16.onnx.data',
  'tokenizer.json',
] as const;

let cachedReport: { expiresAt: number; createdAt: number; report: HealthReport } | null = null;
let inFlightCheck: Promise<HealthReport> | null = null;

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${label} timed out`)), ms);
    promise.then(
      value => {
        clearTimeout(timer);
        resolve(value);
      },
      err => {
        clearTimeout(timer);
        reject(err);
      },
    );
  });
}

function getOllamaBase(): URL | null {
  try {
    const base = new URL(process.env.OLLAMA_BASE_URL || 'http://127.0.0.1:11434');
    if (base.username || base.password || base.hash) return null;
    if (base.protocol !== 'http:' && base.protocol !== 'https:') return null;
    if (!['localhost', '127.0.0.1', '[::1]'].includes(base.hostname)) return null;
    return base;
  } catch {
    return null;
  }
}

function modelMatches(installed: string, configured: string): boolean {
  const norm = (name: string) => name.trim().toLowerCase();
  const a = norm(installed);
  const b = norm(configured);
  if (a === b) return true;
  if (!b.includes(':') && a === `${b}:latest`) return true;
  if (!a.includes(':') && `${a}:latest` === b) return true;
  return false;
}

async function probeDatabase(): Promise<{ status: ServiceStatus; guidance: string }> {
  try {
    await withTimeout(
      (async () => {
        await prisma.$queryRaw`SELECT 1`;
        await prisma.$queryRaw`SELECT "phoneEnc" FROM "callbacks" LIMIT 0`;
        await prisma.$queryRaw`SELECT "protectedFiling" FROM "grievances" LIMIT 0`;
        await prisma.$queryRaw`SELECT "id" FROM "search_documents" LIMIT 0`;
        await prisma.$queryRaw`SELECT "id" FROM "incidents" LIMIT 0`;
      })(),
      3_000,
      'database',
    );
    return { status: 'HEALTHY', guidance: 'Database connected and required schema columns verified.' };
  } catch {
    return {
      status: 'UNAVAILABLE',
      guidance: 'Database is unreachable or schema migrations are out of sync. Verify PostgreSQL is running and migrations are applied.',
    };
  }
}

async function probePresidio(force: boolean): Promise<{ status: ServiceStatus; guidance: string }> {
  try {
    const result = await checkPresidioHealth({ force, timeoutMs: 30_000 });
    if (result.ok) {
      return { status: 'HEALTHY', guidance: 'Privacy screening worker responded normally.' };
    }
    const reasonHint = result.reason ? ` (${result.reason})` : '';
    return {
      status: 'UNAVAILABLE',
      guidance: `Privacy screening worker is unavailable${reasonHint}. Unscreened filing is blocked until it recovers.`,
    };
  } catch {
    return {
      status: 'UNAVAILABLE',
      guidance: 'Privacy screening worker is unavailable or timed out. Unscreened filing is blocked until it recovers.',
    };
  }
}

async function probeChatModel(): Promise<{ status: ServiceStatus; guidance: string }> {
  const base = getOllamaBase();
  if (!base) {
    return {
      status: 'UNAVAILABLE',
      guidance: 'Local model endpoint configuration is invalid. Verify loopback host settings.',
    };
  }
  const configured = process.env.CHAT_MODEL?.trim() || 'qwen3.5:2b';
  try {
    const response = await fetch(new URL('/api/tags', base), {
      method: 'GET',
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(3_000),
    });
    if (!response.ok) {
      return {
        status: 'UNAVAILABLE',
        guidance: 'Local model server returned an error. Ensure Ollama is running; manual screened filing remains available.',
      };
    }
    const body = (await response.json()) as { models?: Array<{ name?: string; model?: string }> };
    const installed = (body.models ?? []).some(
      entry =>
        (typeof entry.name === 'string' && modelMatches(entry.name, configured)) ||
        (typeof entry.model === 'string' && modelMatches(entry.model, configured)),
    );
    if (!installed) {
      return {
        status: 'UNAVAILABLE',
        guidance: 'Configured chat model is not installed on the local model server. Pull the model or use manual screened filing.',
      };
    }
    return { status: 'HEALTHY', guidance: 'Configured chat model is available.' };
  } catch {
    return {
      status: 'UNAVAILABLE',
      guidance: 'Local chat model server is unreachable. AI-assisted intake is disabled; manual screened filing remains available.',
    };
  }
}

async function probeSafetyModel(force: boolean): Promise<{ status: ServiceStatus; guidance: string }> {
  try {
    const result = await checkSafetyModelHealth({ force, timeoutMs: 20_000 });
    if (result.ok) {
      return { status: 'HEALTHY', guidance: 'Safety guard model returned a recognized verdict.' };
    }
    const reasonMap: Record<string, string> = {
      OLLAMA_UNREACHABLE: 'Local model server is unreachable.',
      MODEL_MISSING: 'Configured safety guard model is not installed.',
      TIMEOUT: 'Safety guard model timed out.',
      MALFORMED_RESPONSE: 'Safety guard model returned an unrecognized response.',
      REMOTE_HOST_BLOCKED: 'Safety guard model host configuration is blocked.',
    };
    const detail = reasonMap[result.reason] ?? 'Safety guard model could not be verified.';
    return {
      status: 'UNAVAILABLE',
      guidance: `${detail} Automated AI intake is disabled; manual screened filing remains available.`,
    };
  } catch {
    return {
      status: 'UNAVAILABLE',
      guidance: 'Safety guard model is unreachable or timed out. Automated AI intake is disabled; manual screened filing remains available.',
    };
  }
}

function probeAsrFiles(): { status: ServiceStatus; guidance: string } {
  const modelDir =
    process.env.INDIC_TRANSCRIBE_DIR?.trim() ||
    path.join(process.cwd(), 'models', 'indic-transcribe-core-fp16');
  try {
    const allPresent = REQUIRED_ASR_FILES.every(file => existsSync(path.join(modelDir, file)));
    if (allPresent) {
      return { status: 'HEALTHY', guidance: 'Speech recognition model files are present.' };
    }
    return {
      status: 'UNAVAILABLE',
      guidance: 'Speech recognition model files are missing. Citizens can still submit typed complaints.',
    };
  } catch {
    return {
      status: 'UNAVAILABLE',
      guidance: 'Could not verify speech recognition model files. Typed complaint filing remains available.',
    };
  }
}

async function probePhoenix(): Promise<{ status: ServiceStatus; guidance: string; enabled: boolean }> {
  let config: ReturnType<typeof telemetrySettings>;
  try {
    config = telemetrySettings();
  } catch {
    return {
      status: 'UNAVAILABLE',
      enabled: true,
      guidance: 'Remote tracing configuration is invalid. Core requests continue normally without remote tracing.',
    };
  }
  if (!config || config.provider !== 'phoenix' || !config.endpoint) {
    return {
      status: 'DEGRADED',
      enabled: false,
      guidance: 'Optional remote tracing is disabled. Requests continue normally.',
    };
  }
  try {
    const origin = new URL('/', config.endpoint);
    const response = await fetch(origin, {
      method: 'GET',
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(2_000),
    });
    await response.body?.cancel();
    if (response.status < 500) {
      return { status: 'HEALTHY', enabled: true, guidance: 'Remote tracing collector is reachable.' };
    }
    return {
      status: 'UNAVAILABLE',
      enabled: true,
      guidance: 'Remote tracing collector returned a server error. Requests continue normally without remote tracing.',
    };
  } catch {
    return {
      status: 'UNAVAILABLE',
      enabled: true,
      guidance: 'Remote tracing collector is unreachable. Requests continue normally without remote tracing.',
    };
  }
}

async function probeN8n(): Promise<{ status: ServiceStatus; guidance: string; configured: boolean }> {
  const config = webhookConfig();
  if (config.mode === 'off') {
    return {
      status: 'DEGRADED',
      configured: false,
      guidance: 'Optional webhook automation is disabled. Notifications remain in the local queue.',
    };
  }
  if (config.mode === 'mock') {
    return {
      status: 'DEGRADED',
      configured: false,
      guidance: 'Webhook automation is running in local mock mode.',
    };
  }
  if (config.mode === 'invalid') {
    return {
      status: 'UNAVAILABLE',
      configured: true,
      guidance: 'Webhook automation configuration is invalid. Notifications are queued for retry.',
    };
  }
  try {
    const response = await fetch(config.url, {
      method: 'HEAD',
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(2_000),
    });
    await response.body?.cancel();
    if (response.status < 500) {
      return { status: 'HEALTHY', configured: true, guidance: 'Webhook endpoint is reachable.' };
    }
    return {
      status: 'UNAVAILABLE',
      configured: true,
      guidance: 'Webhook endpoint returned a server error. Notifications remain queued for retry.',
    };
  } catch {
    return {
      status: 'UNAVAILABLE',
      configured: true,
      guidance: 'Webhook endpoint is unreachable. Notifications remain queued for retry.',
    };
  }
}

function computeStatus(
  services: ServiceStatuses,
  phoenixEnabled: boolean,
  n8nConfigured: boolean,
): ServiceStatus {
  if (services.database === 'UNAVAILABLE' || services.presidio === 'UNAVAILABLE') {
    return 'UNAVAILABLE';
  }
  if (
    services.chatModel !== 'HEALTHY' ||
    services.safetyModel !== 'HEALTHY' ||
    services.embeddings !== 'HEALTHY' ||
    services.vectorStore !== 'HEALTHY' ||
    services.asr !== 'HEALTHY' ||
    (phoenixEnabled && services.phoenix !== 'HEALTHY') ||
    (n8nConfigured && services.n8n !== 'HEALTHY')
  ) {
    return 'DEGRADED';
  }
  return 'HEALTHY';
}

async function runChecks(force: boolean): Promise<HealthReport> {
  const [database, presidio, chatModel, safetyModel, embeddingsHealth, phoenix, n8n] = await Promise.all([
    probeDatabase(),
    probePresidio(force),
    probeChatModel(),
    probeSafetyModel(force),
    checkEmbeddingsHealth({ force, timeoutMs: 6_000 }).catch(() => ({
      ok: false,
      status: 'UNAVAILABLE' as const,
      mode: 'unavailable' as const,
      isFallback: true,
      modelId: 'unavailable',
      modelRevision: 'unavailable',
      preprocessingVersion: 'unknown',
      dimension: 0,
      reason: 'EMBEDDINGS_CHECK_FAILED',
      checkedAt: new Date().toISOString(),
      latencyMs: 0,
    })),
    probePhoenix(),
    probeN8n(),
  ]);
  const vectorStatus = await getVectorStoreStatus({
    embeddingsAvailable: embeddingsHealth.ok,
    force,
  });
  const asr = probeAsrFiles();

  const embeddingsGuidance =
    embeddingsHealth.status === 'HEALTHY'
      ? `Neural embedding model active (${embeddingsHealth.modelId}, dim ${embeddingsHealth.dimension}).`
      : embeddingsHealth.mode === 'lexical-multilingual-fallback'
        ? 'Deterministic cross-lingual fallback encoder active (no neural embedding model loaded).'
        : 'Embeddings are unavailable or disabled; phrase-only retrieval fallback is active.';

  const services: ServiceStatuses = {
    database: database.status,
    presidio: presidio.status,
    chatModel: chatModel.status,
    safetyModel: safetyModel.status,
    embeddings: embeddingsHealth.status,
    vectorStore: vectorStatus.status,
    asr: asr.status,
    phoenix: phoenix.status,
    n8n: n8n.status,
  };

  const dbOk = services.database === 'HEALTHY';
  const presidioOk = services.presidio === 'HEALTHY';

  const capabilities: Capabilities = {
    manualFiling: dbOk && presidioOk,
    aiIntake: dbOk && presidioOk && services.chatModel === 'HEALTHY' && services.safetyModel === 'HEALTHY',
    voiceIntake: dbOk && presidioOk && services.asr === 'HEALTHY',
    officerActions: dbOk && presidioOk,
  };

  const guidance: ServiceGuidance = {
    database: database.guidance,
    presidio: presidio.guidance,
    chatModel: chatModel.guidance,
    safetyModel: safetyModel.guidance,
    embeddings: embeddingsGuidance,
    vectorStore: vectorStatus.guidance,
    asr: asr.guidance,
    phoenix: phoenix.guidance,
    n8n: n8n.guidance,
  };

  return {
    status: computeStatus(services, phoenix.enabled, n8n.configured),
    checkedAt: new Date().toISOString(),
    services,
    capabilities,
    guidance,
    retrievalMode: vectorStatus.mode,
    embeddingProvider: embeddingsHealth.mode,
    vectorStorage: vectorStatus.vectorStorage,
    rankingMethod: vectorStatus.rankingMethod,
    embedding: {
      mode: embeddingsHealth.mode,
      isFallback: embeddingsHealth.isFallback,
      modelId: embeddingsHealth.modelId,
      modelRevision: embeddingsHealth.modelRevision,
      preprocessingVersion: embeddingsHealth.preprocessingVersion,
      dimension: embeddingsHealth.dimension,
    },
    vectorStore: {
      pgvectorAvailable: vectorStatus.pgvectorAvailable,
      vectorStorage: vectorStatus.vectorStorage,
      rankingMethod: vectorStatus.rankingMethod,
      documentCount: vectorStatus.documentCount,
      pendingJobs: vectorStatus.pendingJobs,
      failedJobs: vectorStatus.failedJobs,
    },
  };
}

export async function getHealthReport(force = false): Promise<HealthReport> {
  const now = Date.now();
  if (cachedReport && (!force || now - cachedReport.createdAt < MIN_REFRESH_GAP_MS) && now < cachedReport.expiresAt) {
    return cachedReport.report;
  }
  if (!inFlightCheck) {
    inFlightCheck = runChecks(force)
      .then(report => {
        const finishedAt = Date.now();
        cachedReport = {
          createdAt: finishedAt,
          expiresAt: finishedAt + CACHE_TTL_MS,
          report,
        };
        return report;
      })
      .finally(() => {
        inFlightCheck = null;
      });
  }
  return inFlightCheck;
}

export function clearHealthCacheForTest(): void {
  cachedReport = null;
  inFlightCheck = null;
}
