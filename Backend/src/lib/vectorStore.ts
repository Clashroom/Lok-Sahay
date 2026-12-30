import { createHash } from 'node:crypto';
import type { Grievance, HistoricalCase, Prisma, PrismaClient } from '@prisma/client';
import { prisma } from './db';
import { readDataset } from './datasets';
import { isProtectedCategoryRow } from './policyAgent';

export type RetrievalMode =
  | 'pgvector'
  | 'postgres-json-cosine'
  | 'in-memory-fallback'
  | 'phrase-only';

export type VectorStorageMode = 'postgres-json' | 'in-memory';
export type RankingMethodLabel = 'Application cosine ranking' | 'Phrase-only fallback';

export type SearchSourceKind = 'grievance' | 'historical' | 'category';

export interface EmbeddingMetadata {
  modelId: string;
  modelRevision: string;
  preprocessingVersion: string;
  dimension: number;
}

export interface VectorRecord extends EmbeddingMetadata {
  vector: number[];
}

export interface EmbeddingAdapter {
  embed(text: string, mode: 'query' | 'document'): Promise<VectorRecord>;
  getMetadata(): EmbeddingMetadata;
  isAvailable(): boolean;
}

export interface VectorSearchParams {
  queryVector: number[];
  modelId: string;
  modelRevision: string;
  preprocessingVersion: string;
  sourceKind: SearchSourceKind;
  departmentId?: string;
  excludeIds?: string[];
  excludeIncidentIds?: string[];
  topK?: number;
  minScore?: number;
  db?: PrismaClient;
  inMemoryDocs?: InMemoryVectorDoc[];
}

export interface InMemoryVectorDoc {
  sourceKind: SearchSourceKind;
  sourceId: string;
  contentRevision: number;
  modelId: string;
  modelRevision: string;
  preprocessingVersion: string;
  dimension: number;
  embedding: number[];
}

export interface VectorSearchHit {
  sourceKind: SearchSourceKind;
  sourceId: string;
  score: number;
  contentRevision: number;
  modelId: string;
  modelRevision: string;
  preprocessingVersion: string;
  retrievalMode: RetrievalMode;
}

export interface IndexJobSummary {
  processed: number;
  completed: number;
  skipped: number;
  failed: number;
  removed: number;
}

export interface VectorStoreStatus {
  status: 'HEALTHY' | 'DEGRADED' | 'UNAVAILABLE';
  mode: RetrievalMode;
  vectorStorage: VectorStorageMode;
  rankingMethod: RankingMethodLabel;
  pgvectorAvailable: boolean;
  documentCount: number;
  pendingJobs: number;
  failedJobs: number;
  guidance: string;
}

const FALLBACK_PROTECTED_IDS = ['C031', 'C032', 'C033'];
let cachedPgvector: { checkedAt: number; available: boolean } | null = null;
const PGVECTOR_CACHE_TTL_MS = 60_000;

async function getProtectedCategoryIds(): Promise<Set<string>> {
  try {
    const rows = await readDataset('categories');
    return new Set(rows.filter(isProtectedCategoryRow).map(row => row.category_id));
  } catch {
    return new Set(FALLBACK_PROTECTED_IDS);
  }
}

export function isValidVector(value: unknown, expectedDim?: number): value is number[] {
  if (!Array.isArray(value) || value.length === 0) return false;
  if (expectedDim !== undefined && value.length !== expectedDim) return false;
  let normSq = 0;
  for (let i = 0; i < value.length; i++) {
    const v = value[i];
    if (typeof v !== 'number' || !Number.isFinite(v)) return false;
    normSq += v * v;
  }
  return normSq > 1e-12;
}

export function cosineSimilarity(a: number[], b: number[]): number | null {
  if (a.length === 0 || a.length !== b.length) return null;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    const x = a[i];
    const y = b[i];
    if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
    dot += x * y;
    normA += x * x;
    normB += y * y;
  }
  if (normA <= 1e-12 || normB <= 1e-12) return null;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

// Deterministic positive 31-bit integer revision from screened fields + routing/protection flags.
// Any edit, protection flip, reassignment, or status change changes this revision.
export function computeContentRevision(parts: Array<string | number | boolean | null | undefined>): number {
  const digest = createHash('sha256').update(JSON.stringify(parts)).digest();
  const value = digest.readUInt32BE(0) & 0x7fffffff;
  return value === 0 ? 1 : value;
}

export function grievanceContentRevision(
  row: Pick<
    Grievance,
    | 'id'
    | 'categoryId'
    | 'departmentId'
    | 'taluka'
    | 'locality'
    | 'descriptionMasked'
    | 'status'
    | 'sensitive'
    | 'identityHiding'
    | 'protectedFiling'
    | 'workflow'
  >,
): number {
  const wf = (row.workflow ?? {}) as Record<string, unknown>;
  return computeContentRevision([
    row.id,
    row.categoryId,
    row.departmentId,
    row.taluka,
    row.locality,
    row.descriptionMasked,
    row.status,
    row.sensitive,
    row.identityHiding,
    row.protectedFiling,
    Boolean(wf.manualOnly),
    Boolean(wf.safetyFlagged),
    wf.retrievalEligible === false ? false : true,
  ]);
}

export function historicalContentRevision(
  row: Pick<
    HistoricalCase,
    | 'id'
    | 'complaintText'
    | 'categoryId'
    | 'departmentId'
    | 'taluka'
    | 'locality'
    | 'status'
    | 'resolutionText'
    | 'sensitive'
    | 'identityHiding'
  >,
): number {
  return computeContentRevision([
    row.id,
    row.categoryId,
    row.departmentId,
    row.taluka,
    row.locality,
    row.complaintText,
    row.status,
    row.resolutionText ?? '',
    row.sensitive,
    row.identityHiding,
  ]);
}

export function isGrievanceEligibleForIndex(
  row: Pick<
    Grievance,
    'categoryId' | 'descriptionMasked' | 'sensitive' | 'identityHiding' | 'protectedFiling' | 'workflow' | 'routingLocked' | 'escalationHold'
  >,
  protectedIds: Set<string>,
): boolean {
  if (row.escalationHold || row.routingLocked || row.protectedFiling || row.sensitive || row.identityHiding) return false;
  if (protectedIds.has(row.categoryId)) return false;
  const wf = (row.workflow ?? {}) as Record<string, unknown>;
  if (wf.manualOnly === true || wf.safetyFlagged === true || wf.retrievalEligible === false) return false;
  const text = (row.descriptionMasked ?? '').trim();
  if (!text || text === '[Withheld for privacy]') return false;
  return true;
}

export function isHistoricalEligibleForIndex(
  row: Pick<HistoricalCase, 'categoryId' | 'complaintText' | 'sensitive' | 'identityHiding'>,
  protectedIds: Set<string>,
): boolean {
  if (row.sensitive || row.identityHiding) return false;
  if (protectedIds.has(row.categoryId)) return false;
  const text = (row.complaintText ?? '').trim();
  if (!text || text === '[Withheld for privacy]') return false;
  return true;
}

export async function isPgvectorInstalled(db: PrismaClient = prisma, force = false): Promise<boolean> {
  const now = Date.now();
  if (!force && cachedPgvector && now - cachedPgvector.checkedAt < PGVECTOR_CACHE_TTL_MS) {
    return cachedPgvector.available;
  }
  try {
    const rows = await db.$queryRaw<Array<{ installed_version: string | null }>>`
      SELECT installed_version FROM pg_available_extensions WHERE name = 'vector'
    `;
    const available = Boolean(rows[0]?.installed_version);
    cachedPgvector = { checkedAt: now, available };
    return available;
  } catch {
    cachedPgvector = { checkedAt: now, available: false };
    return false;
  }
}

export async function getRetrievalMode(options?: {
  db?: PrismaClient;
  embeddingsAvailable?: boolean;
  force?: boolean;
}): Promise<RetrievalMode> {
  const db = options?.db ?? prisma;
  if (options?.embeddingsAvailable === false) return 'phrase-only';
  try {
    await db.$queryRaw`SELECT 1 FROM "search_documents" LIMIT 0`;
    // Always report the ranking path that actually executes (application-code cosine over PostgreSQL JSON).
    return 'postgres-json-cosine';
  } catch {
    return 'in-memory-fallback';
  }
}

export async function getVectorStoreStatus(options?: {
  db?: PrismaClient;
  embeddingsAvailable?: boolean;
  force?: boolean;
}): Promise<VectorStoreStatus> {
  const db = options?.db ?? prisma;
  try {
    const pgvectorAvailable = await isPgvectorInstalled(db, options?.force);
    const [documentCount, pendingJobs, failedJobs] = await Promise.all([
      db.searchDocument.count(),
      db.indexJob.count({ where: { state: 'pending' } }),
      db.indexJob.count({ where: { state: 'failed' } }),
    ]);
    const mode: RetrievalMode =
      options?.embeddingsAvailable === false
        ? 'phrase-only'
        : 'postgres-json-cosine';
    const vectorStorage: VectorStorageMode = 'postgres-json';
    const rankingMethod: RankingMethodLabel =
      options?.embeddingsAvailable === false
        ? 'Phrase-only fallback'
        : 'Application cosine ranking';
    const status =
      mode === 'phrase-only' || failedJobs > 0 ? 'DEGRADED' : 'HEALTHY';
    const guidance =
      mode === 'phrase-only'
        ? 'Phrase-only fallback active because embeddings are unavailable.'
        : `${rankingMethod} active over ${vectorStorage} storage (${documentCount} indexed, ${pendingJobs} pending; pgvector extension ${pgvectorAvailable ? 'installed' : 'not installed'}).`;
    return {
      status,
      mode,
      vectorStorage,
      rankingMethod,
      pgvectorAvailable,
      documentCount,
      pendingJobs,
      failedJobs,
      guidance,
    };
  } catch {
    const fallbackMode: RetrievalMode =
      options?.embeddingsAvailable === false ? 'phrase-only' : 'in-memory-fallback';
    const vectorStorage: VectorStorageMode = 'in-memory';
    const rankingMethod: RankingMethodLabel =
      options?.embeddingsAvailable === false
        ? 'Phrase-only fallback'
        : 'Application cosine ranking';
    return {
      status: 'DEGRADED',
      mode: fallbackMode,
      vectorStorage,
      rankingMethod,
      pgvectorAvailable: false,
      documentCount: 0,
      pendingJobs: 0,
      failedJobs: 0,
      guidance: `Vector store database tables unavailable; running ${rankingMethod} over ${vectorStorage} storage.`,
    };
  }
}

// Narrative-free job enqueue. Never stores raw complaint text in index_jobs.
export async function enqueueIndexJob(
  db: Prisma.TransactionClient | PrismaClient,
  sourceKind: SearchSourceKind,
  sourceId: string,
  contentRevision: number,
) {
  return db.indexJob.upsert({
    where: {
      sourceKind_sourceId_contentRevision: { sourceKind, sourceId, contentRevision },
    },
    create: {
      sourceKind,
      sourceId,
      contentRevision,
      state: 'pending',
      retryCount: 0,
      lastErrorCode: null,
    },
    update: {
      state: 'pending',
      lastErrorCode: null,
    },
  });
}

// Immediately evict stale vectors when a case is protected, transferred, or deleted.
export async function removeSourceVectors(
  sourceKind: SearchSourceKind,
  sourceId: string,
  db: Prisma.TransactionClient | PrismaClient = prisma,
) {
  await db.searchDocument.deleteMany({ where: { sourceKind, sourceId } });
}

export async function processPendingIndexJobs(options: {
  embedder: EmbeddingAdapter;
  limit?: number;
  maxRetries?: number;
  db?: PrismaClient;
}): Promise<IndexJobSummary> {
  const db = options.db ?? prisma;
  const limit = Math.max(1, Math.min(options.limit ?? 25, 200));
  const maxRetries = options.maxRetries ?? 3;
  const protectedIds = await getProtectedCategoryIds();
  const summary: IndexJobSummary = { processed: 0, completed: 0, skipped: 0, failed: 0, removed: 0 };

  if (!options.embedder.isAvailable()) {
    return summary;
  }

  const jobs = await db.indexJob.findMany({
    where: { state: 'pending', retryCount: { lt: maxRetries } },
    orderBy: { updatedAt: 'asc' },
    take: limit,
  });

  for (const job of jobs) {
    summary.processed++;
    const sourceKind = job.sourceKind as SearchSourceKind;
    try {
      const claim = await db.indexJob.updateMany({
        where: { id: job.id, state: 'pending' },
        data: { state: 'processing' },
      });
      if (!claim.count) continue;

      const snapshot = await loadLiveSourceSnapshot(db, sourceKind, job.sourceId, protectedIds);
      if (!snapshot.eligible) {
        await removeSourceVectors(sourceKind, job.sourceId, db);
        summary.removed++;
        await db.indexJob.update({
          where: { id: job.id },
          data: { state: 'skipped', lastErrorCode: snapshot.reason },
        });
        summary.skipped++;
        continue;
      }

      if (snapshot.revision !== job.contentRevision) {
        await db.indexJob.update({
          where: { id: job.id },
          data: { state: 'skipped', lastErrorCode: 'STALE_REVISION' },
        });
        summary.skipped++;
        continue;
      }

      // Compute embedding outside any DB transaction/lock.
      const embedded = await options.embedder.embed(snapshot.text, 'document');
      if (!isValidVector(embedded.vector, embedded.dimension)) {
        throw new Error('INVALID_VECTOR');
      }

      // Re-verify live eligibility and revision before writing so a concurrent
      // protection/transfer/edit can never be republished by a stale worker.
      const after = await loadLiveSourceSnapshot(db, sourceKind, job.sourceId, protectedIds);
      if (!after.eligible) {
        await removeSourceVectors(sourceKind, job.sourceId, db);
        summary.removed++;
        await db.indexJob.update({
          where: { id: job.id },
          data: { state: 'skipped', lastErrorCode: 'CHANGED_TO_INELIGIBLE' },
        });
        summary.skipped++;
        continue;
      }
      if (after.revision !== job.contentRevision) {
        await db.indexJob.update({
          where: { id: job.id },
          data: { state: 'skipped', lastErrorCode: 'CHANGED_DURING_INDEX' },
        });
        summary.skipped++;
        continue;
      }

      await db.searchDocument.upsert({
        where: {
          sourceKind_sourceId_modelId_modelRevision: {
            sourceKind,
            sourceId: job.sourceId,
            modelId: embedded.modelId,
            modelRevision: embedded.modelRevision,
          },
        },
        create: {
          sourceKind,
          sourceId: job.sourceId,
          contentRevision: after.revision,
          modelId: embedded.modelId,
          modelRevision: embedded.modelRevision,
          preprocessingVersion: embedded.preprocessingVersion,
          dimension: embedded.dimension,
          embedding: embedded.vector as Prisma.InputJsonValue,
        },
        update: {
          contentRevision: after.revision,
          preprocessingVersion: embedded.preprocessingVersion,
          dimension: embedded.dimension,
          embedding: embedded.vector as Prisma.InputJsonValue,
          indexedAt: new Date(),
        },
      });

      await db.indexJob.update({
        where: { id: job.id },
        data: { state: 'completed', lastErrorCode: null },
      });
      summary.completed++;
    } catch (err) {
      const safeCode = classifySafeErrorCode(err);
      const nextRetries = job.retryCount + 1;
      await db.indexJob.update({
        where: { id: job.id },
        data: {
          state: nextRetries >= maxRetries ? 'failed' : 'pending',
          retryCount: nextRetries,
          lastErrorCode: safeCode,
        },
      });
      summary.failed++;
    }
  }

  return summary;
}

function classifySafeErrorCode(err: unknown): string {
  const msg = err instanceof Error ? err.message : '';
  if (msg === 'INVALID_VECTOR') return 'INVALID_VECTOR';
  if (err instanceof Error && err.name === 'TimeoutError') return 'EMBED_TIMEOUT';
  return 'INDEX_ERROR';
}

type SourceSnapshot =
  | { eligible: true; revision: number; text: string }
  | { eligible: false; reason: string };

async function loadLiveSourceSnapshot(
  db: PrismaClient,
  sourceKind: SearchSourceKind,
  sourceId: string,
  protectedIds: Set<string>,
): Promise<SourceSnapshot> {
  if (sourceKind === 'grievance') {
    const row = await db.grievance.findUnique({ where: { id: sourceId } });
    if (!row) return { eligible: false, reason: 'SOURCE_NOT_FOUND' };
    if (!isGrievanceEligibleForIndex(row, protectedIds)) {
      return { eligible: false, reason: 'INELIGIBLE_PROTECTED' };
    }
    return {
      eligible: true,
      revision: grievanceContentRevision(row),
      text: `${row.descriptionMasked} ${row.locality}`.trim(),
    };
  }
  if (sourceKind === 'historical') {
    const row = await db.historicalCase.findUnique({ where: { id: sourceId } });
    if (!row) return { eligible: false, reason: 'SOURCE_NOT_FOUND' };
    if (!isHistoricalEligibleForIndex(row, protectedIds)) {
      return { eligible: false, reason: 'INELIGIBLE_PROTECTED' };
    }
    return {
      eligible: true,
      revision: historicalContentRevision(row),
      text: `${row.complaintText} ${row.locality}`.trim(),
    };
  }
  if (sourceKind === 'category') {
    const rows = await readDataset('categories');
    const row = rows.find(c => c.category_id === sourceId);
    if (!row) return { eligible: false, reason: 'SOURCE_NOT_FOUND' };
    if (isProtectedCategoryRow(row) || protectedIds.has(row.category_id)) {
      return { eligible: false, reason: 'INELIGIBLE_PROTECTED' };
    }
    return {
      eligible: true,
      revision: computeContentRevision([row.category_id, row.category, row.subcategory]),
      text: `${row.category} ${row.subcategory}`.trim(),
    };
  }
  return { eligible: false, reason: 'UNSUPPORTED_KIND' };
}

export async function searchVectors(params: VectorSearchParams): Promise<VectorSearchHit[]> {
  const {
    queryVector,
    modelId,
    modelRevision,
    preprocessingVersion,
    sourceKind,
    departmentId,
    topK = 10,
    minScore = 0,
    db = prisma,
  } = params;

  if (!isValidVector(queryVector)) return [];
  const excluded = new Set(params.excludeIds ?? []);
  const excludedIncidents = new Set(params.excludeIncidentIds ?? []);
  const protectedIds = await getProtectedCategoryIds();

  let docs: InMemoryVectorDoc[];
  let retrievalMode: RetrievalMode;

  if (params.inMemoryDocs) {
    docs = params.inMemoryDocs.filter(
      doc =>
        doc.sourceKind === sourceKind &&
        doc.modelId === modelId &&
        doc.modelRevision === modelRevision &&
        doc.preprocessingVersion === preprocessingVersion &&
        doc.dimension === queryVector.length,
    );
    retrievalMode = 'in-memory-fallback';
  } else {
    // Current search path loads screened rows via Prisma and computes cosine similarity in application code.
    // Never report native 'pgvector' until database-native SQL vector search executes.
    retrievalMode = 'postgres-json-cosine';
    const rawDocs = await db.searchDocument.findMany({
      where: {
        sourceKind,
        modelId,
        modelRevision,
        preprocessingVersion,
        dimension: queryVector.length,
      },
    });
    docs = rawDocs
      .filter(doc => isValidVector(doc.embedding, queryVector.length))
      .map(doc => ({
        sourceKind: doc.sourceKind as SearchSourceKind,
        sourceId: doc.sourceId,
        contentRevision: doc.contentRevision,
        modelId: doc.modelId,
        modelRevision: doc.modelRevision,
        preprocessingVersion: doc.preprocessingVersion,
        dimension: doc.dimension,
        embedding: doc.embedding as number[],
      }));
  }

  // Apply live eligibility, access, protection, and content revision checks BEFORE top-K.
  const eligibleDocs: InMemoryVectorDoc[] = [];
  const docIds = docs.map(d => d.sourceId).filter(id => !excluded.has(id));
  if (!docIds.length) return [];

  if (sourceKind === 'grievance') {
    const liveRows = await db.grievance.findMany({
      where: {
        id: { in: docIds },
        protectedFiling: false,
        sensitive: false,
        identityHiding: false,
        categoryId: { notIn: [...protectedIds] },
        ...(departmentId ? { departmentId } : {}),
      },
    });
    const byId = new Map(liveRows.map(r => [r.id, r]));
    for (const doc of docs) {
      if (excluded.has(doc.sourceId)) continue;
      const row = byId.get(doc.sourceId);
      if (!row) continue;
      if (row.incidentId && excludedIncidents.has(row.incidentId)) continue;
      if (!isGrievanceEligibleForIndex(row, protectedIds)) continue;
      if (grievanceContentRevision(row) !== doc.contentRevision) continue;
      eligibleDocs.push(doc);
    }
  } else if (sourceKind === 'historical') {
    const liveRows = await db.historicalCase.findMany({
      where: {
        id: { in: docIds },
        sensitive: false,
        identityHiding: false,
        categoryId: { notIn: [...protectedIds] },
        ...(departmentId ? { departmentId } : {}),
      },
    });
    const byId = new Map(liveRows.map(r => [r.id, r]));
    for (const doc of docs) {
      if (excluded.has(doc.sourceId)) continue;
      const row = byId.get(doc.sourceId);
      if (!row) continue;
      if (!isHistoricalEligibleForIndex(row, protectedIds)) continue;
      if (historicalContentRevision(row) !== doc.contentRevision) continue;
      eligibleDocs.push(doc);
    }
  } else if (sourceKind === 'category') {
    const rows = await readDataset('categories');
    const byId = new Map(rows.filter(r => !isProtectedCategoryRow(r)).map(r => [r.category_id, r]));
    for (const doc of docs) {
      if (excluded.has(doc.sourceId) || protectedIds.has(doc.sourceId)) continue;
      const row = byId.get(doc.sourceId);
      if (!row) continue;
      const rev = computeContentRevision([row.category_id, row.category, row.subcategory]);
      if (rev !== doc.contentRevision) continue;
      eligibleDocs.push(doc);
    }
  }

  const scored: VectorSearchHit[] = [];
  for (const doc of eligibleDocs) {
    const score = cosineSimilarity(queryVector, doc.embedding);
    if (score === null || score < minScore) continue;
    scored.push({
      sourceKind: doc.sourceKind,
      sourceId: doc.sourceId,
      score,
      contentRevision: doc.contentRevision,
      modelId: doc.modelId,
      modelRevision: doc.modelRevision,
      preprocessingVersion: doc.preprocessingVersion,
      retrievalMode,
    });
  }

  scored.sort((a, b) => b.score - a.score || a.sourceId.localeCompare(b.sourceId));
  return scored.slice(0, topK);
}

export function resetVectorStoreCacheForTest(): void {
  cachedPgvector = null;
}
