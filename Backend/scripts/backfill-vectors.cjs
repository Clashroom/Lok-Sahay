/* eslint-disable no-console */
require('./register-ts.cjs');
require('@next/env').loadEnvConfig(process.cwd(), true);

const { prisma } = require('../src/lib/db.ts');
const { readDataset } = require('../src/lib/datasets.ts');
const { isProtectedCategoryRow } = require('../src/lib/policyAgent.ts');
const {
  computeContentRevision,
  enqueueIndexJob,
  getRetrievalMode,
  grievanceContentRevision,
  historicalContentRevision,
  isGrievanceEligibleForIndex,
  isHistoricalEligibleForIndex,
  processPendingIndexJobs,
  removeSourceVectors,
} = require('../src/lib/vectorStore.ts');

function parseArgs(argv) {
  const args = { dryRun: false, source: 'all', limit: 200 };
  for (const token of argv) {
    if (token === '--dry-run') args.dryRun = true;
    else if (token.startsWith('--source=')) args.source = token.slice('--source='.length);
    else if (token.startsWith('--limit=')) args.limit = Math.max(1, Number(token.slice('--limit='.length)) || 200);
  }
  return args;
}

async function loadEmbedderAdapter() {
  const embeddings = require('../src/lib/embeddings.ts');
  if (typeof embeddings.embedText === 'function' && typeof embeddings.getActiveEmbeddingMetadata === 'function') {
    const active = await embeddings.getActiveEmbeddingMetadata();
    return {
      isAvailable: () => active.mode !== 'disabled' && active.mode !== 'unavailable',
      getMetadata: () => active,
      embed: async (text, mode) => {
        const res = await embeddings.embedText(text, mode);
        if (!res) throw new Error('INVALID_VECTOR');
        return {
          vector: res.vector,
          modelId: res.modelId,
          modelRevision: res.modelRevision,
          preprocessingVersion: res.preprocessingVersion,
          dimension: res.dimension,
        };
      },
    };
  }
  throw new Error('embeddings.ts does not export embedText/getActiveEmbeddingMetadata');
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const categories = await readDataset('categories');
  const protectedIds = new Set(categories.filter(isProtectedCategoryRow).map(r => r.category_id));
  const mode = await getRetrievalMode({ db: prisma });
  const embedder = await loadEmbedderAdapter();
  const meta = embedder.getMetadata();

  let enqueued = 0;
  let alreadyCurrent = 0;
  let excluded = 0;
  let removed = 0;

  async function consider(sourceKind, sourceId, revision, eligible) {
    if (!eligible) {
      excluded++;
      if (!args.dryRun) {
        const existing = await prisma.searchDocument.count({ where: { sourceKind, sourceId } });
        if (existing > 0) {
          await removeSourceVectors(sourceKind, sourceId, prisma);
          removed += existing;
        }
      }
      return;
    }
    const existing = await prisma.searchDocument.findUnique({
      where: {
        sourceKind_sourceId_modelId_modelRevision: {
          sourceKind,
          sourceId,
          modelId: meta.modelId,
          modelRevision: meta.modelRevision,
        },
      },
      select: { contentRevision: true },
    });
    if (existing && existing.contentRevision === revision) {
      alreadyCurrent++;
      return;
    }
    enqueued++;
    if (!args.dryRun) {
      await enqueueIndexJob(prisma, sourceKind, sourceId, revision);
    }
  }

  if (args.source === 'all' || args.source === 'category') {
    for (const row of categories) {
      const eligible = !isProtectedCategoryRow(row) && !protectedIds.has(row.category_id);
      const rev = computeContentRevision([row.category_id, row.category, row.subcategory]);
      await consider('category', row.category_id, rev, eligible);
    }
  }

  if (args.source === 'all' || args.source === 'historical') {
    const rows = await prisma.historicalCase.findMany({ take: args.limit, orderBy: { submittedAt: 'asc' } });
    for (const row of rows) {
      await consider(
        'historical',
        row.id,
        historicalContentRevision(row),
        isHistoricalEligibleForIndex(row, protectedIds),
      );
    }
  }

  if (args.source === 'all' || args.source === 'grievance') {
    const rows = await prisma.grievance.findMany({ take: args.limit, orderBy: { submittedAt: 'asc' } });
    for (const row of rows) {
      await consider(
        'grievance',
        row.id,
        grievanceContentRevision(row),
        isGrievanceEligibleForIndex(row, protectedIds),
      );
    }
  }

  const workerSummary = args.dryRun
    ? { processed: 0, completed: 0, skipped: 0, failed: 0, removed: 0 }
    : await processPendingIndexJobs({ embedder, limit: args.limit, db: prisma });

  console.log(JSON.stringify({
    retrievalMode: mode,
    modelId: meta.modelId,
    modelRevision: meta.modelRevision,
    dryRun: args.dryRun,
    enqueued,
    alreadyCurrent,
    excluded,
    removed: removed + workerSummary.removed,
    worker: workerSummary,
  }, null, 2));
}

main()
  .catch(err => {
    console.error('Backfill failed:', err instanceof Error ? err.message : String(err));
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
