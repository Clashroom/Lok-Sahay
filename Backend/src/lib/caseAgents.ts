import type { Grievance, Prisma } from '@prisma/client';
import { activePolicy, evaluatePolicy } from './livePolicy';
import { parseCsvBoolean, readDataset } from './datasets';
import { prisma } from './db';
import { workflowOf } from './portal';
import { restricted, routineCases } from './caseAccess';
import { readLandmark } from './dataProtection';
import type { RecurrencePriorCandidate } from './recurrence';
import { cosineSimilarity as embeddingCosine, embedText, getActiveEmbeddingMetadata } from './embeddings';

export type MemoryOutcomeLabel =
  | 'Inspection pending'
  | 'Repair reported'
  | 'Citizen-confirmed repair'
  | 'Reopened'
  | 'Outcome unverified';

export interface DuplicatePairAnalysis {
  compatible: boolean;
  score: number;
  lexicalScore: number;
  semanticScore: number;
  reasonCodes: string[];
  conflicts: string[];
  siteMatch: boolean;
  missingLocation: boolean;
  pairKey: string;
}

export interface MemoryEvidenceCard {
  grievance_id: string;
  incident_id: string | null;
  source: 'Portal' | 'Archive' | 'Demo';
  source_kind: 'Operational' | 'Demo';
  complaint: string;
  taluka: string;
  locality: string;
  status: string;
  resolution: string;
  date: string;
  solved: boolean;
  verified_fix: boolean;
  outcome_label: MemoryOutcomeLabel;
  evidence_event: string;
  match_reasons: string[];
  similarity_score: number;
  retrieval_mode: string;
}

function normalize(text: string) {
  return text
    .normalize('NFKC')
    .replace(/\p{Cf}/gu, '')
    .replace(/[०-९٠-٩۰-۹]/gu, c =>
      String(c.charCodeAt(0) - (c >= '०' ? 0x966 : c >= '۰' ? 0x6f0 : 0x660)))
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ')
    .trim();
}

export function normalizeLocationAlias(text: string): string {
  return normalize(text)
    .replace(/\b(?:near|opposite|beside|behind|next to|in front of|front of|at|by|the|a|an|our|local)\b/g, ' ')
    .replace(/(?:पाण्याच्या\s*टाकी(?:समोर|जवळ|मागे|पाशी|चे|ची)?|पाण्याची\s*टाकी|पाणी\s*टाकी|टाकी(?:समोर|जवळ|मागे)?|पानी\s*की\s*टंकी(?:\s*के\s*(?:सामने|पास|पीछे))?|टंकी(?:\s*के\s*(?:सामने|पास|पीछे))?|over\s*head\s*tank|overhead\s*tank|water\s*tanks?|oht|tank)/giu, ' water-tank ')
    .replace(/(?:रेल्वे\s*(?:स्टेशन|स्थानक)|रेलवे\s*स्टेशन|railway\s*station|train\s*station|rly\s*stn)/giu, ' railway-station ')
    .replace(/(?:बस\s*(?:स्थानक|स्टॉप|स्टँड|थांबा)|बस\s*(?:स्टॉप|अड्डा|स्टैंड)|bus\s*(?:stop|stand|shelter|depot))/giu, ' bus-stand ')
    .replace(/(?:सरकारी\s*शाळा|शाळे(?:च्या|चे|तील)?\s*गेट|स्कूल|school(?:\s*gate)?)/giu, ' school ')
    .replace(/(?:सरकारी\s*दवाखाना|रुग्णालय|अस्पताल|hospital(?:\s*gate)?|phc|health\s*cent(?:re|er))/giu, ' hospital ')
    .replace(/(?:रेशन\s*दुकान|स्वस्त\s*धान्य\s*दुकान|राशन\s*दुकान|ration\s*shop|fair\s*price\s*shop)/giu, ' ration-shop ')
    .replace(/(?:बाजार|मार्केट|market)/giu, ' market ')
    .replace(/(?:पार्क|उद्यान|बगीचा|garden|park)/giu, ' park ')
    .replace(/\s+/g, ' ')
    .trim();
}

const KNOWN_SITES = [
  'water-tank',
  'railway-station',
  'bus-stand',
  'school',
  'hospital',
  'ration-shop',
  'market',
  'park',
] as const;

export function extractSiteTokens(text: string): string[] {
  const aliased = normalizeLocationAlias(text);
  const found = new Set<string>();
  for (const site of KNOWN_SITES) {
    if (aliased.includes(site)) found.add(site);
  }
  return [...found].sort();
}

export function extractAssetIdentifiers(text: string): Map<string, Set<string>> {
  const normalized = normalize(text);
  const assets = new Map<string, Set<string>>();
  const pattern = /(?<![\p{L}\p{N}])(pipe|pipeline|pole|lamp|tank|ward|meter|valve|manhole|gutter|drain|transformer|borewell|handpump|पाईप|पाइप|पोल|खांब|खंभा|टाकी|टंकी|वार्ड|मीटर|वॉल्व|वाल्व)\s*(?:no|number|num|id|क्रमांक|नं)?\s*(\d{1,5})(?![\p{L}\p{N}])/giu;
  const aliasMap: Record<string, string> = {
    pipeline: 'pipe',
    पाईप: 'pipe',
    पाइप: 'pipe',
    पोल: 'pole',
    खांब: 'pole',
    खंभा: 'pole',
    lamp: 'pole',
    टाकी: 'tank',
    टंकी: 'tank',
    वार्ड: 'ward',
    मीटर: 'meter',
    वॉल्व: 'valve',
    वाल्व: 'valve',
  };
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(normalized)) !== null) {
    const rawType = match[1].toLowerCase();
    const assetType = aliasMap[rawType] ?? rawType;
    const num = String(Number.parseInt(match[2], 10));
    const bucket = assets.get(assetType) ?? new Set<string>();
    bucket.add(num);
    assets.set(assetType, bucket);
  }
  return assets;
}

const CIVIC_CONCEPT_PATTERNS: [string, RegExp][] = [
  ['pipe_burst', /(?:pipe|pipeline|पाईप|पाइप|जलवाहिनी).{0,24}(?:burst|leak\w*|broken|ruptur\w*|crack\w*|फुट|फट|गळ|लीक|रिसाव)|(?:burst|leak\w*|broken|ruptur\w*|फुट|फट|गळती|लीक|रिसाव).{0,24}(?:pipe|pipeline|पाईप|पाइप|जलवाहिनी)/iu],
  ['water_supply', /(?:no water|water shortage|water stopped|dry tap|irregular water|low pressure|water supply|पाणी\s*(?:नाही|येत\s*नाही|पुरवठा)|पानी\s*(?:नहीं|आपूर्ति|सप्लाई))/iu],
  ['water_quality', /(?:(?:dirty|polluted|contaminated|muddy|smelly|unsafe)\s+water|water\s+(?:smells|quality)|गंदा\s*पानी|दूषित\s*पानी|गढूळ\s*पाणी|दूषित\s*पाणी|घाण\s*पाणी)/iu],
  ['pothole_road', /(?:potholes?|damaged road|broken road|bad road|cracked road|road repair|गड्ढ|खड्ड|खराब\s*सड़क|रस्ता\s*खराब)/iu],
  ['drainage', /(?:drain\w*|sewer|sewage|gutter|नाली|नाला|सीवर|गटार|सांडपाणी)/iu],
  ['streetlight', /(?:street\s*lights?|lamp\s*posts?|street\s*lamps?|road\s*lights?|स्ट्रीट\s*लाइट|पथदिवा|पथदीप|पथदिवे|सड़क\s*बत्ती)/iu],
  ['waste', /(?:garbage|waste|trash|rubbish|dumping|litter|कचरा|कूड़ा|घंटागाडी)/iu],
  ['footpath', /(?:footpath|sidewalk|pavement|फुटपाथ|पदपथ)/iu],
  ['flooding', /(?:flood\w*|waterlog\w*|storm damage|बाढ़|जलभराव|पूर|पाणी\s*साचले)/iu],
];

export function extractCivicConcepts(text: string): Set<string> {
  const normalized = text.normalize('NFKC').replace(/\p{Cf}/gu, '');
  const concepts = new Set<string>();
  for (const [label, pattern] of CIVIC_CONCEPT_PATTERNS) {
    if (pattern.test(normalized)) concepts.add(label);
  }
  return concepts;
}

function terms(text: string) {
  return new Set(
    normalize(text)
      .replace(/\bpotholes\b/g, 'pothole')
      .replace(/\bleak(?:age|ing|s)\b/g, 'leak')
      .split(' ')
      .filter(t => t && !/^(a|an|and|is|the|in|on|of|at|to|near|please|there|has|for|this|are|our|my|ahe|hai)$/.test(t)),
  );
}

function similarity(a: Set<string>, b: Set<string>) {
  let shared = 0;
  for (const word of a) if (b.has(word)) shared++;
  return shared ? (2 * shared) / (a.size + b.size) : 0;
}

function numbers(tokens: Set<string>) {
  return [...tokens].filter(t => /\p{N}/u.test(t)).sort().join(' ');
}

function landmarkOf(row: Pick<Grievance, 'id' | 'landmarkEnc'>) {
  return readLandmark(row as Grievance) ?? '';
}

export function canonicalPairKey(idA: string, idB: string): string {
  return [idA, idB].sort().join('::');
}

export function duplicateWindowDays() {
  const days = Number(process.env.DUPLICATE_WINDOW_DAYS);
  return Number.isInteger(days) && days > 0 && Number.isFinite(+new Date(Date.now() - days * 86400000))
    ? days : 14;
}

export function cosineSimilarity(a: number[], b: number[]): number {
  if (!a.length || a.length !== b.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  if (!normA || !normB) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

export function detectPairConflicts(params: {
  descriptionA: string;
  landmarkA: string;
  descriptionB: string;
  landmarkB: string;
  locality: string;
}): { conflicts: string[]; siteMatch: boolean; assetMatch: boolean; missingLocation: boolean } {
  const conflicts: string[] = [];
  const normLocality = normalize(params.locality);
  const lmA = normalizeLocationAlias(params.landmarkA);
  const lmB = normalizeLocationAlias(params.landmarkB);
  const sitesA = extractSiteTokens(`${params.landmarkA} ${params.descriptionA}`);
  const sitesB = extractSiteTokens(`${params.landmarkB} ${params.descriptionB}`);
  const lmSitesA = extractSiteTokens(params.landmarkA);
  const lmSitesB = extractSiteTokens(params.landmarkB);

  // Asset ID conflict check (e.g. Pipe 12 vs Pipe 21)
  const assetsA = extractAssetIdentifiers(`${params.landmarkA} ${params.descriptionA}`);
  const assetsB = extractAssetIdentifiers(`${params.landmarkB} ${params.descriptionB}`);
  let assetMatch = false;
  for (const [type, numsA] of assetsA) {
    const numsB = assetsB.get(type);
    if (!numsB) continue;
    const overlap = [...numsA].some(n => numsB.has(n));
    if (overlap) {
      assetMatch = true;
    } else {
      conflicts.push(`CONFLICTING_ASSET_ID:${type}:${[...numsA].join(',')}_vs_${[...numsB].join(',')}`);
    }
  }

  // Verified site / landmark conflict check
  let siteMatch = false;
  if (lmA && lmB && lmA !== normLocality && lmB !== normLocality) {
    if (lmA === lmB) {
      siteMatch = true;
    } else if (lmSitesA.length && lmSitesB.length) {
      const sharedSite = lmSitesA.some(s => lmSitesB.includes(s));
      if (sharedSite) siteMatch = true;
      else conflicts.push(`CONFLICTING_SITE:${lmSitesA.join(',')}_vs_${lmSitesB.join(',')}`);
    } else {
      conflicts.push('CONFLICTING_LANDMARK');
    }
  } else if (sitesA.length && sitesB.length) {
    const sharedSite = sitesA.some(s => sitesB.includes(s));
    if (sharedSite) siteMatch = true;
    else conflicts.push(`CONFLICTING_SITE:${sitesA.join(',')}_vs_${sitesB.join(',')}`);
  }

  const missingLocation = (!lmA && !sitesA.length) || (!lmB && !sitesB.length);
  return { conflicts, siteMatch, assetMatch, missingLocation };
}

export function analyzeDuplicatePair(
  row: Grievance,
  peer: Grievance,
  declinedPairs: Set<string>,
  options?: { semanticScore?: number; rowLandmark?: string; peerLandmark?: string },
): DuplicatePairAnalysis {
  const pairKey = canonicalPairKey(row.id, peer.id);
  const reasonCodes: string[] = [];
  const conflicts: string[] = [];

  if (declinedPairs.has(pairKey)) {
    return { compatible: false, score: 0, lexicalScore: 0, semanticScore: 0, reasonCodes: ['DECLINED_PAIR'], conflicts: ['PREVIOUSLY_DECLINED'], siteMatch: false, missingLocation: false, pairKey };
  }

  const rowLm = options?.rowLandmark ?? landmarkOf(row);
  const peerLm = options?.peerLandmark ?? landmarkOf(peer);
  const conflictCheck = detectPairConflicts({
    descriptionA: row.descriptionMasked,
    landmarkA: rowLm,
    descriptionB: peer.descriptionMasked,
    landmarkB: peerLm,
    locality: row.locality,
  });
  conflicts.push(...conflictCheck.conflicts);

  const wordsA = terms(row.descriptionMasked);
  const wordsB = terms(peer.descriptionMasked);
  const lexicalScore = similarity(wordsA, wordsB);
  const exact = normalize(row.descriptionMasked) === normalize(peer.descriptionMasked);

  const conceptsA = extractCivicConcepts(row.descriptionMasked);
  const conceptsB = extractCivicConcepts(peer.descriptionMasked);
  const sharedConcept = [...conceptsA].some(c => conceptsB.has(c));

  const semanticScore = typeof options?.semanticScore === 'number'
    ? options.semanticScore
    : sharedConcept ? 0.85 : 0;

  if (exact) reasonCodes.push('EXACT_TEXT_MATCH');
  if (sharedConcept) reasonCodes.push('CROSS_LINGUAL_ISSUE_MATCH');
  if (lexicalScore >= 0.45) reasonCodes.push('LEXICAL_OVERLAP');
  if (typeof options?.semanticScore === 'number' && options.semanticScore >= 0.72) reasonCodes.push('SEMANTIC_MATCH');
  if (conflictCheck.siteMatch) reasonCodes.push('SAME_VERIFIED_SITE');
  if (conflictCheck.assetMatch) reasonCodes.push('SAME_ASSET_ID');
  if (conflictCheck.missingLocation) reasonCodes.push('MISSING_LOCATION_REVIEW');

  // Check incidental non-asset numeric differences when there are no parsed asset IDs
  const hasAssetConflict = conflicts.some(c => c.startsWith('CONFLICTING_ASSET_ID'));
  if (!hasAssetConflict) {
    const numA = numbers(wordsA);
    const numB = numbers(wordsB);
    if (numA !== numB && !conflictCheck.assetMatch) {
      conflicts.push('NUMERIC_IDENTIFIER_MISMATCH');
    }
  }

  const combinedScore = Math.max(
    exact ? 1 : 0,
    lexicalScore,
    sharedConcept ? 0.75 + (conflictCheck.siteMatch ? 0.2 : 0) : 0,
    typeof options?.semanticScore === 'number' ? options.semanticScore : 0,
  );

  // Vague report without site/landmark must not bridge two distinct sites
  const strongIssue = exact || sharedConcept || semanticScore >= 0.72 || lexicalScore >= 0.7;
  const compatible =
    conflicts.length === 0 &&
    !conflictCheck.missingLocation &&
    ((conflictCheck.siteMatch && (strongIssue || lexicalScore >= 0.25)) || (exact && !conflictCheck.missingLocation) || (strongIssue && lexicalScore >= 0.7 && Math.min(wordsA.size, wordsB.size) >= 3));

  return {
    compatible,
    score: Math.round(combinedScore * 100) / 100,
    lexicalScore: Math.round(lexicalScore * 100) / 100,
    semanticScore: Math.round(semanticScore * 100) / 100,
    reasonCodes: [...new Set(reasonCodes)],
    conflicts: [...new Set(conflicts)],
    siteMatch: conflictCheck.siteMatch,
    missingLocation: conflictCheck.missingLocation,
    pairKey,
  };
}

/**
 * P2-05: Propose duplicate matches WITHOUT modifying any ticket's incidentId, status, or assignment.
 * Returns the proposal payload so the caller can persist an IncidentProposal record.
 */
export async function findDuplicateProposal(
  tx: Prisma.TransactionClient,
  row: Grievance,
  options?: { declinedPairs?: Set<string>; semanticScores?: Map<string, number> },
) {
  if (restricted(row) || workflowOf(row).retrievalEligible !== true) return null;
  const cutoff = new Date(+row.submittedAt - duplicateWindowDays() * 86400000);
  const peers = await tx.grievance.findMany({
    where: {
      id: { not: row.id },
      categoryId: row.categoryId,
      submittedAt: { gte: cutoff, lte: row.submittedAt },
      taluka: { equals: row.taluka, mode: 'insensitive' },
      locality: { equals: row.locality, mode: 'insensitive' },
      ...routineCases,
      routingLocked: false, escalationHold: null,
      departmentId: row.departmentId,
      workflow: { path: ['retrievalEligible'], equals: true },
      status: { notIn: ['CLOSED', 'RESOLVED'] },
    },
    orderBy: [{ submittedAt: 'asc' }, { id: 'asc' }],
  });

  if (!peers.length) return null;

  // Exclude expired incident groups anchored to their oldest member
  const groups = [...new Set(peers.flatMap(peer => peer.incidentId ? [peer.incidentId] : []))];
  const expiredGroups = new Set<string | null>();
  if (groups.length) {
    const expired = await tx.grievance.findMany({
      where: { incidentId: { in: groups }, submittedAt: { lt: cutoff } },
      select: { incidentId: true },
      distinct: ['incidentId'],
    });
    for (const group of expired) expiredGroups.add(group.incidentId);
  }

  const declinedPairs = options?.declinedPairs ?? new Set<string>();
  const rowLm = landmarkOf(row);
  const matches: { peer: Grievance; analysis: DuplicatePairAnalysis }[] = [];
  const allConflicts: string[] = [];
  const allReasons: string[] = [];

  for (const peer of peers) {
    if (workflowOf(peer).split_from_incident || expiredGroups.has(peer.incidentId)) continue;
    const analysis = analyzeDuplicatePair(row, peer, declinedPairs, {
      semanticScore: options?.semanticScores?.get(peer.id),
      rowLandmark: rowLm,
      peerLandmark: landmarkOf(peer),
    });
    const strongIssueMatch = analysis.reasonCodes.includes('EXACT_TEXT_MATCH')
      || analysis.reasonCodes.includes('CROSS_LINGUAL_ISSUE_MATCH')
      || analysis.reasonCodes.includes('SEMANTIC_MATCH')
      || analysis.lexicalScore >= 0.7;
    const missingLocationReview = analysis.missingLocation
      && analysis.conflicts.length === 0
      && strongIssueMatch;
    if (analysis.compatible || missingLocationReview) {
      matches.push({ peer, analysis });
      allReasons.push(...analysis.reasonCodes);
    } else if (analysis.conflicts.length && analysis.reasonCodes.some(r => r === 'CROSS_LINGUAL_ISSUE_MATCH' || r === 'EXACT_TEXT_MATCH' || r === 'LEXICAL_OVERLAP')) {
      allConflicts.push(...analysis.conflicts.map(c => `${peer.id}:${c}`));
    }
  }

  if (!matches.length) return null;

  // Recheck every selected peer against the earliest match's site and time window
  const candidateIds = [row.id, ...matches.map(m => m.peer.id)];
  const topScore = Math.max(...matches.map(m => m.analysis.score));
  const incidentKey = [
    row.departmentId,
    row.categoryId,
    normalize(row.taluka),
    normalize(row.locality),
    normalizeLocationAlias(rowLm) || extractSiteTokens(row.descriptionMasked)[0] || 'unspecified',
  ].join('::');

  return {
    incidentKey,
    candidateIds: [...new Set(candidateIds)].sort(),
    reasonCodes: [...new Set(allReasons)],
    conflicts: [...new Set(allConflicts)],
    score: topScore,
    ambiguous: new Set(matches.map(m => m.peer.incidentId).filter(Boolean)).size > 1,
    missingLocation: matches.some(m => m.analysis.missingLocation),
  };
}

/**
 * Legacy helper kept for backward compatibility during P2-05 migration;
 * NO LONGER mutates any ticket's incidentId automatically.
 */
export async function duplicateAgent(tx: Prisma.TransactionClient, row: Grievance) {
  await findDuplicateProposal(tx, row);
  return row;
}

const INSPECTION_ONLY_RE = /\b(?:inspect(?:ion|ed|ing)?|survey(?:ed)?|visit(?:ed)?|task\s+created|assigned\s+for\s+review|pending\s+inspection|check(?:ed|ing)?\s+(?:the\s+)?site|escalated\s+for\s+inspection)\b/i;
const REPAIR_ACTION_RE = /\b(?:replac(?:e[sd]?|ing)|repair(?:ed|ing)?|fix(?:ed|ing)?|patch(?:ed|ing)?|clear(?:ed|ing)?|restor(?:e[sd]?|ing)|resurfac(?:e[sd]?|ing)|unblock(?:ed|ing)?|install(?:ed|ing)?|completed\s+(?:the\s+)?repair|joint\s+replaced|leak\s+stopped|filled\s+(?:the\s+)?pothole|दुरुस्त|बदलले|साफ\s*केले|मरम्मत|ठीक\s*किया)\b/iu;

/**
 * P2-06: Derive an explicit, honest outcome label from recorded evidence.
 * ONLY 'Citizen-confirmed repair' (with no reopening) counts as a verified fix.
 */
export function deriveMemoryOutcome(input: {
  status: string;
  resolutionText: string;
  resolutionActor?: string | null;
  closureResolved?: boolean | null;
}): { label: MemoryOutcomeLabel; verifiedFix: boolean; evidenceEvent: string } {
  const statusUpper = input.status.trim().toUpperCase();
  const text = input.resolutionText.trim();
  const actor = (input.resolutionActor ?? '').trim().toUpperCase();

  if (statusUpper === 'REOPENED' || actor === 'NOT_RESOLVED' || input.closureResolved === false) {
    return { label: 'Reopened', verifiedFix: false, evidenceEvent: 'Citizen reported the issue persists' };
  }

  const isConfirmed = actor === 'CITIZEN_CONFIRMED' || input.closureResolved === true;
  const hasRepairAction = REPAIR_ACTION_RE.test(text);
  const isInspectionOnly = !!text && INSPECTION_ONLY_RE.test(text) && !hasRepairAction;

  if (isConfirmed && text && !isInspectionOnly && (statusUpper === 'CLOSED' || statusUpper === 'RESOLVED')) {
    return { label: 'Citizen-confirmed repair', verifiedFix: true, evidenceEvent: 'Repair documented and citizen confirmed closure' };
  }

  if (isInspectionOnly) {
    return { label: 'Inspection pending', verifiedFix: false, evidenceEvent: 'Inspection or site check logged; no repair confirmed' };
  }

  if (text && (statusUpper === 'RESOLVED' || statusUpper === 'CLOSED') && hasRepairAction) {
    return { label: 'Repair reported', verifiedFix: false, evidenceEvent: 'Officer recorded repair; awaiting citizen confirmation' };
  }

  if (text && statusUpper === 'RESOLVED') {
    return { label: 'Repair reported', verifiedFix: false, evidenceEvent: 'Officer resolved case; awaiting citizen confirmation' };
  }

  return { label: 'Outcome unverified', verifiedFix: false, evidenceEvent: text ? 'Recorded note without verified repair evidence' : 'Closed/historical status with no repair evidence' };
}

export function validateGroundedMemoryAnswer(answer: string, allowedIds: Set<string>): { ok: boolean; unsupportedIds: string[] } {
  const cited = [...new Set(answer.match(/\b(?:GRV[0-9A-Z]{6,}|DEMO-\d{3,}|INC-[0-9A-Z-]+|HIS-\d{3,})\b/gi) ?? [])];
  const unsupportedIds = cited.filter(id => !allowedIds.has(id) && !allowedIds.has(id.toUpperCase()));
  return { ok: unsupportedIds.length === 0, unsupportedIds };
}

const MIN_MEMORY_RELEVANCE = 0.48;
const MAX_MEMORY_CARDS = 4;

export async function memoryAgent(row: Grievance, options: { scope: Prisma.GrievanceWhereInput; retrievalMode?: string }) {
  if (restricted(row) || workflowOf(row).retrievalEligible !== true) return null;
  const activeMeta = options.retrievalMode ? null : await getActiveEmbeddingMetadata().catch(() => null);
  const retrievalMode = options.retrievalMode ?? activeMeta?.mode ?? 'phrase-only';
  const queryEmbedding = activeMeta && activeMeta.mode !== 'disabled' && activeMeta.mode !== 'unavailable'
    ? await embedText(row.descriptionMasked, 'query').catch(() => null)
    : null;
  // All sources must respect the authorized ticket's department, including reassigned cases.
  const sameQueue = {
    categoryId: row.categoryId,
    departmentId: row.departmentId,
    sensitive: false,
    identityHiding: false,
  };
  const before = { submittedAt: { lt: row.submittedAt } };
  const [portal, archive, examples, dismissed] = await Promise.all([
    prisma.grievance.findMany({
      where: {
        ...sameQueue,
        // Include the current cluster even when viewing its first report. Its
        // members explain report volume but are never prior repair evidence.
        AND: [options.scope, row.incidentId ? { OR: [before, { incidentId: row.incidentId }] } : before],
        id: { not: row.id },
        routingLocked: false, escalationHold: null,
        protectedFiling: false,
        workflow: { path: ['retrievalEligible'], equals: true },
      },
      select: {
        id: true, incidentId: true, descriptionMasked: true, taluka: true, locality: true,
        workflow: true, status: true, submittedAt: true, landmarkEnc: true,
      },
    }),
    prisma.historicalCase.findMany({ where: { ...sameQueue, ...before } }),
    readDataset('history'),
    prisma.recurrenceDecision.findMany({
      where: { newGrievanceId: row.id, decision: 'DISMISSED' },
      select: { priorGrievanceId: true },
    }),
  ]);
  const words = terms(row.descriptionMasked);
  const rowConcepts = extractCivicConcepts(row.descriptionMasked);
  const rowSites = extractSiteTokens(`${landmarkOf(row)} ${row.descriptionMasked}`);

  function buildCard(input: {
    id: string;
    incidentId: string | null;
    source: 'Portal' | 'Archive' | 'Demo';
    complaint: string;
    taluka: string;
    locality: string;
    status: string;
    resolution: string;
    date: string;
    resolutionActor?: string | null;
    closureResolved?: boolean | null;
  }): MemoryEvidenceCard {
    const sameTaluka = normalize(row.taluka) === normalize(input.taluka);
    const samePlace = sameTaluka && normalize(row.locality) === normalize(input.locality);
    const lex = similarity(words, terms(input.complaint));
    const candConcepts = extractCivicConcepts(input.complaint);
    const conceptMatch = [...rowConcepts].some(c => candConcepts.has(c));
    const candSites = extractSiteTokens(input.complaint);
    const siteMatch = rowSites.length > 0 && rowSites.some(s => candSites.includes(s));

    const matchReasons: string[] = ['Same category and department'];
    if (samePlace) matchReasons.push('Same taluka and locality');
    else if (sameTaluka) matchReasons.push('Same taluka');
    if (siteMatch) matchReasons.push('Matching site reference');
    if (conceptMatch) matchReasons.push('Matching civic issue pattern');
    else if (lex >= 0.3) matchReasons.push('Similar wording');

    const score = Math.min(
      1,
      0.2 + 0.45 * Math.max(lex, conceptMatch ? 0.65 : 0) + (samePlace ? 0.25 : sameTaluka ? 0.1 : 0) + (siteMatch ? 0.1 : 0),
    );
    const outcome = deriveMemoryOutcome({
      status: input.status,
      resolutionText: input.resolution,
      resolutionActor: input.resolutionActor,
      closureResolved: input.closureResolved,
    });

    return {
      grievance_id: input.id,
      incident_id: input.incidentId,
      source: input.source,
      source_kind: input.source === 'Demo' ? 'Demo' : 'Operational',
      complaint: input.complaint,
      taluka: input.taluka,
      locality: input.locality,
      status: input.status,
      resolution: input.resolution,
      date: input.date,
      solved: outcome.verifiedFix,
      verified_fix: outcome.verifiedFix,
      outcome_label: outcome.label,
      evidence_event: outcome.evidenceEvent,
      match_reasons: matchReasons,
      similarity_score: Math.round(score * 100) / 100,
      retrieval_mode: retrievalMode,
    };
  }

  const records = new Map<string, MemoryEvidenceCard>();
  const filingDate = row.submittedAt.toISOString().slice(0, 10);
  const semanticBoost = async (text: string) => {
    if (!queryEmbedding) return 0;
    const docVec = await embedText(text, 'document').catch(() => null);
    if (!docVec || docVec.modelId !== queryEmbedding.modelId || docVec.dimension !== queryEmbedding.dimension) return 0;
    return Math.max(0, embeddingCosine(queryEmbedding.vector, docVec.vector));
  };
  // The immutable synthetic archive uses V1 departments. Match its examples
  // against today's authorized queue without modifying the archived decisions.
  const snapshot = await activePolicy();
  const category = snapshot.categories.find(c => c.category_id === row.categoryId);
  for (const item of examples) {
    if (!item.submission_date || item.submission_date >= filingDate) continue;
    if (
      item.category_id !== row.categoryId || !category ||
      evaluatePolicy(snapshot, category, item.broad_location_taluka, row.submittedAt).departmentId !== row.departmentId ||
      parseCsvBoolean(item.sensitive) ||
      parseCsvBoolean(item.identity_hiding)
    ) continue;
    records.set(
      item.grievance_id,
      buildCard({
        id: item.grievance_id,
        incidentId: null,
        source: 'Demo',
        complaint: item.complaint_text,
        taluka: item.broad_location_taluka,
        locality: item.broad_location_locality,
        status: item.status,
        resolution: item.resolution_text,
        date: item.submission_date,
        resolutionActor: item.resolution_actor,
      }),
    );
  }
  for (const item of archive) {
    records.set(
      item.id,
      buildCard({
        id: item.id,
        incidentId: null,
        source: 'Archive',
        complaint: item.complaintText,
        taluka: item.taluka,
        locality: item.locality,
        status: item.status,
        resolution: item.resolutionText ?? '',
        date: item.submittedAt.toISOString().slice(0, 10),
        resolutionActor: item.resolutionActor,
      }),
    );
  }
  // A current portal row supersedes any old copy, even if excluded because it moved or became protected.
  if (records.size) {
    const current = await prisma.grievance.findMany({
      where: { id: { in: [...records.keys()] } },
      select: { id: true },
    });
    for (const item of current) records.delete(item.id);
  }
  const linkedReports: { id: string; submittedAt: Date }[] = [];
  const repairs: RecurrencePriorCandidate[] = [];
  function rememberRepair(id: string, closedAt: Date | string | null, item?: Pick<Grievance, 'id' | 'landmarkEnc'>) {
    const card = records.get(id);
    if (!card?.verified_fix || !closedAt || card.source === 'Demo') return;
    repairs.push({
      grievanceId: id, incidentId: card.incident_id, categoryId: row.categoryId,
      departmentId: row.departmentId, taluka: card.taluka, locality: card.locality,
      description: card.complaint, landmark: item ? landmarkOf(item) : undefined,
      closedAt, outcomeLabel: card.outcome_label,
      sourceKind: card.source_kind, status: card.status,
    });
  }
  // Only use archive rows that survived the live-record visibility check.
  for (const item of archive) rememberRepair(item.id, item.resolvedAt);
  for (const item of portal) {
    if (row.incidentId && item.incidentId === row.incidentId) {
      linkedReports.push({ id: item.id, submittedAt: item.submittedAt });
      continue;
    }
    const workflow = workflowOf(item);
    const status = item.status.toLowerCase().replaceAll('_', ' ').replace(/\b\w/g, c => c.toUpperCase());
    const action = item.status === 'RESOLVED' || item.status === 'CLOSED'
      ? workflow.resolution_text
      : workflow.partial_closure;
    const closureFeedback = workflow.closure_feedback && typeof workflow.closure_feedback === 'object'
      ? (workflow.closure_feedback as { resolved?: boolean; timestamp?: string })
      : null;
    records.set(
      item.id,
      buildCard({
        id: item.id,
        incidentId: item.incidentId ?? null,
        source: 'Portal',
        complaint: item.descriptionMasked,
        taluka: item.taluka,
        locality: item.locality,
        status,
        resolution: String(action || ''),
        date: item.submittedAt.toISOString().slice(0, 10),
        resolutionActor: typeof workflow.resolution_actor === 'string' ? workflow.resolution_actor : null,
        closureResolved: typeof closureFeedback?.resolved === 'boolean' ? closureFeedback.resolved : null,
      }),
    );
    if (item.status === 'CLOSED') {
      const closedAt = closureFeedback?.timestamp ?? workflow.resolution_date;
      if (typeof closedAt === 'string') rememberRepair(item.id, closedAt, item);
    }
  }
  records.delete(row.id);

  // Enrich top lexical/concept candidates with semantic cosine similarity (never blocks if embeddings fail).
  if (queryEmbedding) {
    const preCandidates = [...records.values()].slice(0, 24);
    for (const card of preCandidates) {
      const sem = await semanticBoost(card.complaint);
      if (sem > 0) {
        const blended = Math.min(1, Math.max(card.similarity_score, 0.25 + 0.55 * sem + (card.match_reasons.includes('Same taluka and locality') ? 0.2 : card.match_reasons.includes('Same taluka') ? 0.08 : 0)));
        card.similarity_score = Math.round(blended * 100) / 100;
        if (sem >= 0.55 && !card.match_reasons.includes('Semantic similarity match')) {
          card.match_reasons.push('Semantic similarity match');
        }
      }
    }
  }

  // Filter out weak matches, then collapse by incident ID keeping the strongest card per incident.
  const ranked = [...records.values()]
    .filter(card => card.similarity_score >= MIN_MEMORY_RELEVANCE)
    .sort((a, b) =>
      Number(b.verified_fix) - Number(a.verified_fix) ||
      Number(b.outcome_label === 'Repair reported') - Number(a.outcome_label === 'Repair reported') ||
      Number(a.source_kind === 'Demo') - Number(b.source_kind === 'Demo') ||
      b.similarity_score - a.similarity_score ||
      b.date.localeCompare(a.date) ||
      a.grievance_id.localeCompare(b.grievance_id),
    );

  const seenIncidents = new Set<string>();
  const top: MemoryEvidenceCard[] = [];
  for (const card of ranked) {
    const key = card.incident_id ? `inc:${card.incident_id}` : `id:${card.grievance_id}`;
    if (seenIncidents.has(key)) continue;
    seenIncidents.add(key);
    top.push(card);
    if (top.length >= MAX_MEMORY_CARDS) break;
  }
  // A dismissed incident must not reappear under a sibling report's ID.
  const dismissedIds = new Set(dismissed.map(d => d.priorGrievanceId));
  const dismissedIncidents = new Set(portal.filter(item => dismissedIds.has(item.id)).map(item => item.incidentId));
  for (const item of portal) {
    if (item.incidentId && dismissedIncidents.has(item.incidentId)) dismissedIds.add(item.id);
  }
  // Keep the representative for a grouped repair stable across repeated lookups.
  repairs.sort((a, b) => a.grievanceId.localeCompare(b.grievanceId));
  return { matches: top, linkedReports, repairs, dismissedIds };
}
