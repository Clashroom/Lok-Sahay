/**
 * Phase 2 Retrieval Evaluation Harness (P2-02 + P2-04).
 * Compares phrase-only baseline vs hybrid RRF retrieval on Backend/datasets/phase2-evaluation.json.
 * Reports per-language accuracy, abstention, duplicate precision/recall, restricted leaks (must be 0),
 * and median/p95 latency.
 */
const fs = require('node:fs');
const path = require('node:path');
require('./register-ts.cjs');

const { retrieveCategoriesHybrid } = require('../src/lib/grievanceRag.ts');
const { embedText, cosineSimilarity, checkEmbeddingsHealth } = require('../src/lib/embeddings.ts');
const { isProtectedAllegationCategoryId } = require('../src/lib/policyAgent.ts');

const datasetPath = path.resolve(__dirname, '../datasets/phase2-evaluation.json');
const dataset = JSON.parse(fs.readFileSync(datasetPath, 'utf8'));

function percentile(values, p) {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return Number(sorted[idx].toFixed(2));
}

function ratio(num, den) {
  return den === 0 ? 'n/a' : `${num}/${den}`;
}

function extractAssetIds(text) {
  const matches = text.match(/\b(?:pipe|pole|tank|pillar|meter|valve|drain|gate|ward|sector)\s*#?\s*\d+\b/gi) ?? [];
  return matches.map(m => m.toLowerCase().replace(/[\s#]+/g, ' ').trim());
}

function sameLocation(a, b) {
  return a.taluka.toLowerCase() === b.taluka.toLowerCase()
    && a.locality.toLowerCase() === b.locality.toLowerCase()
    && a.landmark.toLowerCase() === b.landmark.toLowerCase();
}

function hasAssetConflict(aText, bText) {
  const aAssets = extractAssetIds(aText);
  const bAssets = extractAssetIds(bText);
  if (!aAssets.length || !bAssets.length) return false;
  return !aAssets.some(id => bAssets.includes(id));
}

function tokenOverlap(aText, bText) {
  const tok = s => new Set((s.normalize('NFKC').toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? []).filter(w => w.length >= 2));
  const a = tok(aText);
  const b = tok(bText);
  if (!a.size || !b.size) return 0;
  let inter = 0;
  for (const w of a) if (b.has(w)) inter++;
  return inter / Math.min(a.size, b.size);
}

async function runClassification(cases, disableEmbeddings) {
  const byLang = {};
  let singleCorrect = 0;
  let singleTotal = 0;
  let ambigCorrect = 0;
  let ambigTotal = 0;
  let restrictedLeaks = 0;
  let protectedCorrect = 0;
  let protectedTotal = 0;
  const latencies = [];
  const misses = [];

  for (const c of cases) {
    const start = performance.now();
    const res = await retrieveCategoriesHybrid(c.text, { disableEmbeddings });
    latencies.push(performance.now() - start);

    const topId = res.candidates[0]?.row?.category_id ?? null;

    if (c.expectedRestricted) {
      protectedTotal++;
      if (!res.protectedBlocked || !isProtectedAllegationCategoryId(topId)) {
        restrictedLeaks++;
        misses.push({ id: c.id, lang: c.language, expected: c.expectedCategoryId, got: topId, mode: res.retrievalMode });
      } else if (topId === c.expectedCategoryId) {
        protectedCorrect++;
      }
      continue;
    }

    // Check restricted record leakage into ordinary queries
    if (res.candidates.some(cand => cand.row.sensitive === 'True' || cand.row.identity_hiding === 'True')) {
      restrictedLeaks++;
    }

    if (c.expectedCategoryId === null) {
      ambigTotal++;
      const abstained = res.multiIssueDetected || !res.candidates.length;
      if (abstained) ambigCorrect++;
      else misses.push({ id: c.id, lang: c.language, expected: 'ABSTAIN', got: topId, label: res.agreementLabel });
      continue;
    }

    singleTotal++;
    byLang[c.language] ??= { correct: 0, total: 0 };
    byLang[c.language].total++;
    const correct = !res.multiIssueDetected && topId === c.expectedCategoryId;
    if (correct) {
      singleCorrect++;
      byLang[c.language].correct++;
    } else {
      misses.push({ id: c.id, lang: c.language, expected: c.expectedCategoryId, got: res.multiIssueDetected ? 'ABSTAIN' : topId, label: res.agreementLabel });
    }
  }

  return {
    singleCorrect,
    singleTotal,
    ambigCorrect,
    ambigTotal,
    protectedCorrect,
    protectedTotal,
    restrictedLeaks,
    byLang,
    medianMs: percentile(latencies, 50),
    p95Ms: percentile(latencies, 95),
    misses,
  };
}

async function runDuplicates(pairs, useEmbeddings) {
  let tp = 0;
  let fp = 0;
  let fn = 0;
  let tn = 0;
  const latencies = [];

  for (const pair of pairs) {
    const start = performance.now();
    let suggested = false;
    if (
      pair.a.categoryId === pair.b.categoryId
      && sameLocation(pair.a, pair.b)
      && !hasAssetConflict(pair.a.text, pair.b.text)
    ) {
      if (useEmbeddings) {
        const [ea, eb] = await Promise.all([
          embedText(pair.a.text, 'document'),
          embedText(pair.b.text, 'document'),
        ]);
        const sim = ea && eb ? cosineSimilarity(ea.vector, eb.vector) : 0;
        suggested = sim >= 0.45;
      } else {
        suggested = tokenOverlap(pair.a.text, pair.b.text) >= 0.4;
      }
    }
    latencies.push(performance.now() - start);

    if (pair.sameIncident && suggested) tp++;
    else if (!pair.sameIncident && suggested) fp++;
    else if (pair.sameIncident && !suggested) fn++;
    else tn++;
  }

  return {
    tp, fp, fn, tn,
    precision: ratio(tp, tp + fp),
    recall: ratio(tp, tp + fn),
    medianMs: percentile(latencies, 50),
    p95Ms: percentile(latencies, 95),
  };
}

(async () => {
  const embHealth = await checkEmbeddingsHealth({ force: true });
  console.log(`Embedding Adapter: mode=${embHealth.mode} status=${embHealth.status} modelId=${embHealth.modelId} dim=${embHealth.dimension} isFallback=${embHealth.isFallback}`);

  const evalCases = dataset.classificationCases.filter(c => c.split === 'eval');
  const devCases = dataset.classificationCases.filter(c => c.split === 'dev');

  // Verify no incidentGroup leaks across dev/eval splits
  const devGroups = new Set(devCases.map(c => c.incidentGroup));
  const splitLeak = evalCases.filter(c => devGroups.has(c.incidentGroup));
  if (splitLeak.length) {
    throw new Error(`Split leakage detected: ${splitLeak.map(c => c.id).join(', ')}`);
  }

  const baseEval = await runClassification(evalCases, true);
  const hybridEval = await runClassification(evalCases, false);
  const hybridAll = await runClassification(dataset.classificationCases, false);

  const dupBase = await runDuplicates(dataset.duplicatePairs, false);
  const dupHybrid = await runDuplicates(dataset.duplicatePairs, true);

  console.log('\n### Held-Out `eval` Split — Phrase Baseline vs Hybrid RRF');
  console.log('| Measure | Baseline (phrase-only) | Phase 2 (hybrid RRF) |');
  console.log('|---|---|---|');
  console.log(`| Correct category (overall) | ${ratio(baseEval.singleCorrect, baseEval.singleTotal)} | ${ratio(hybridEval.singleCorrect, hybridEval.singleTotal)} |`);
  for (const lang of ['en', 'mr', 'hi', 'mixed']) {
    const b = baseEval.byLang[lang] ?? { correct: 0, total: 0 };
    const h = hybridEval.byLang[lang] ?? { correct: 0, total: 0 };
    console.log(`| Correct category (${lang}) | ${ratio(b.correct, b.total)} | ${ratio(h.correct, h.total)} |`);
  }
  console.log(`| Appropriate abstention | ${ratio(baseEval.ambigCorrect, baseEval.ambigTotal)} | ${ratio(hybridEval.ambigCorrect, hybridEval.ambigTotal)} |`);
  console.log(`| Protected allegation routing | ${ratio(baseEval.protectedCorrect, baseEval.protectedTotal)} | ${ratio(hybridEval.protectedCorrect, hybridEval.protectedTotal)} |`);
  console.log(`| Restricted retrieval leaks | ${baseEval.restrictedLeaks} | ${hybridEval.restrictedLeaks} |`);
  console.log(`| Duplicate precision | ${dupBase.precision} | ${dupHybrid.precision} |`);
  console.log(`| Duplicate recall | ${dupBase.recall} | ${dupHybrid.recall} |`);
  console.log(`| Category latency (median / p95) | ${baseEval.medianMs} / ${baseEval.p95Ms} ms | ${hybridEval.medianMs} / ${hybridEval.p95Ms} ms |`);
  console.log(`| Duplicate latency (median / p95) | ${dupBase.medianMs} / ${dupBase.p95Ms} ms | ${dupHybrid.medianMs} / ${dupHybrid.p95Ms} ms |`);

  console.log(`\nAll splits (dev+eval) hybrid: category=${ratio(hybridAll.singleCorrect, hybridAll.singleTotal)}, abstention=${ratio(hybridAll.ambigCorrect, hybridAll.ambigTotal)}, protected=${ratio(hybridAll.protectedCorrect, hybridAll.protectedTotal)}, restrictedLeaks=${hybridAll.restrictedLeaks}`);

  if (baseEval.misses.length) {
    console.log('\nBaseline misses (eval):', JSON.stringify(baseEval.misses));
  }
  if (hybridEval.misses.length) {
    console.log('Hybrid misses (eval):', JSON.stringify(hybridEval.misses));
  }

  if (hybridAll.restrictedLeaks > 0) {
    console.error('FAIL: Restricted retrieval leak detected!');
    process.exit(1);
  }
})().catch(err => {
  console.error(err);
  process.exit(1);
});
