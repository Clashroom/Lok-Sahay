export type EmbeddingInputMode = 'query' | 'document';
export type EmbeddingMode =
  | 'ollama-neural'
  | 'lexical-multilingual-fallback'
  | 'disabled'
  | 'unavailable';

export interface EmbeddingMetadata {
  mode: EmbeddingMode;
  isFallback: boolean;
  modelId: string;
  modelRevision: string;
  preprocessingVersion: string;
  dimension: number;
}

export interface EmbeddingResult extends EmbeddingMetadata {
  vector: number[];
  inputMode: EmbeddingInputMode;
  latencyMs: number;
}

export interface EmbeddingsHealthResult extends EmbeddingMetadata {
  ok: boolean;
  status: 'HEALTHY' | 'DEGRADED' | 'UNAVAILABLE';
  reason: string;
  checkedAt: string;
  latencyMs: number;
}

const FALLBACK_MODEL_ID = 'lok-sahay-lexical-multilingual-fallback';
const FALLBACK_MODEL_REVISION = 'fallback-v1';
const PREPROCESSING_VERSION = 'civic-norm-v1';
const FALLBACK_DIMENSION = 256;
const CONCEPT_SLOTS = 96;
const HASH_SLOTS = FALLBACK_DIMENSION - CONCEPT_SLOTS;

const DEFAULT_OLLAMA_EMBED_TIMEOUT_MS = 6_000;
const TAGS_TIMEOUT_MS = 2_000;
const HEALTH_CACHE_TTL_MS = 15_000;
const NEGATIVE_MODEL_CACHE_TTL_MS = 120_000;
const MAX_INPUT_CHARS = 2_000;
const MAX_CONCURRENT_EMBEDS = 4;

const KNOWN_EMBED_MODEL_RE = /(?:^|\/)(?:nomic-embed|bge-m3|bge-|mxbai-embed|multilingual-e5|all-minilm|snowflake-arctic-embed)/i;

// Cross-lingual civic concept dimensions for the deterministic fallback encoder.
// Clearly labelled as lexical-multilingual-fallback (never represented as neural embeddings).
const CONCEPT_CLUSTERS: Array<{ weight: number; patterns: RegExp[] }> = [
  // Water pipeline leakage / burst (C003)
  { weight: 2.2, patterns: [/\bpipe(?:line)?s?\b/i, /\bwater\s*line\b/i, /\bwater\s*main\b/i, /\bcracked\s+main\b/i, /पाइप|पाईप|नल\s*लाइन|जलवाहिनी|पाण्याची\s*नळी|पानी\s*की\s*नली|पाण्याची\s*लाइन|पानी\s*की\s*लाइन/] },
  { weight: 2.4, patterns: [/\b(?:burst|leak(?:s|ed|ing|age)?|ruptur(?:e|ed|ing)|gush(?:ing|es)?|pour(?:ing|s)?|broken\s+pipe|cracked\s+main)\b/i, /फुटल|फुटला|फुटली|फट\s*गया|फट\s*गई|फटने|गळती|रिसाव|लीक|टूट\s*गई|तुटून|बह\s*रहा|वाहत\s*आहे|पसरले/] },
  { weight: 1.1, patterns: [/\bwater\b/i, /\bdrinking\s*water\b/i, /\btap\b/i, /पानी|पाणी|पेयजल|जल|नळ|नल/] },
  // Irregular water supply (C004)
  { weight: 2.5, patterns: [/\b(?:no\s+water|water\s+shortage|water\s+supply|intermittent|dry\s+taps?|taps?\s+(?:have\s+been|are)\s+(?:completely\s+)?dry|no\s+supply|low\s+pressure|water\s+stopped)\b/i, /पाणी\s*नाही|पाणी\s*येत\s*नाही|पानी\s*नहीं|पानी\s*आ\s*रहा\s*नहीं|पाणीपुरवठा|पाणी\s*पुरवठा|जल\s*आपूर्ति|सप्लाई/] },
  // Water quality (C005)
  { weight: 2.5, patterns: [/\b(?:dirty|brown(?:ish)?|muddy|contaminated|polluted|smell(?:s|y)?|foul|unsafe)\s+(?:tap\s+)?water\b/i, /\b(?:brownish|muddy|contaminated|polluted|foul\s+smell|smells?\s+foul)\b/i, /गंदा\s*पानी|दूषित\s*पानी|बदबूदार|गढूळ|दूषित\s*पाणी|घाण\s*पाणी|दुर्गंधी/] },
  // Roads & potholes (C001)
  { weight: 2.4, patterns: [/\b(?:potholes?|pot\s*holes?|craters?|damaged\s+roads?|broken\s+roads?|bad\s+roads?|asphalt|road\s+repair|road\s+damage)\b/i, /खड्ड|खड्डा|खड्डे|गड्ढ|गड्ढा|गड्ढे|डांबरी|सड़क\s*(?:टूटी|खराब|टूट)|रस्ता\s*खराब/] },
  { weight: 1.2, patterns: [/\broads?\b/i, /\bstreets?\b/i, /सड़क|रस्ता|रस्त्या|गली|गल्ली/] },
  // Footpath / sidewalk (C002)
  { weight: 2.6, patterns: [/\b(?:footpath|sidewalk|pavement)s?\b/i, /फुटपाथ|पदपथ/] },
  // Missed waste collection (C006)
  { weight: 2.4, patterns: [/\b(?:garbage|waste|trash|rubbish)\s*(?:collection|pickup|picked|removal|van|truck|collector)\b/i, /\b(?:collect\s+household\s+trash|skipped\s+our\s+street|uncollected\s+garbage|trash\s+van|garbage\s+bin)\b/i, /घंटागाडी|कचरा\s*उचल|कचरा\s*उठा|कचरा\s*गाड़ी|कूड़ा\s*नहीं|कचरा\s*संकलन/] },
  // Open dumping / litter (C007)
  { weight: 2.4, patterns: [/\b(?:open\s+dumping|dumping|litter(?:ing)?|garbage\s+(?:pile|heap|dumped)|trash\s+scattered|waste\s+dumped)\b/i, /कचरा\s*फेंक|कचरा\s*टाक|कचऱ्याचा\s*ढीग|कूड़ा\s*ढेर/] },
  { weight: 1.1, patterns: [/\b(?:garbage|trash|waste|rubbish|litter)\b/i, /कचरा|कूड़ा/] },
  // Blocked drainage (C008)
  { weight: 2.6, patterns: [/\b(?:drain(?:age|s)?|gutter|sewer(?:age)?|sewage|storm\s*drain|choked|blocked\s+drain|overflow(?:ing)?)\b/i, /नाली|नाला|नालियां|नाले|गटार|सीवर|सांडपाणी|तुंबल|तुंबले|जाम\s*हो\s*गया|ओसंड/] },
  // Streetlight (C009)
  { weight: 2.6, patterns: [/\b(?:street\s*lights?|street\s*lamps?|lamp\s*posts?|road\s*lights?|completely\s+dark|stopped\s+glowing)\b/i, /स्ट्रीट\s*लाइट|स्ट्रीट\s*लाईट|सड़क\s*बत्ती|पथदिवा|पथदीप|पथदिवे|रस्त्यावरचे\s*दिवे|रस्त्यावरील\s*दिवे|अंधार|अंधेरा/] },
  // Exposed wire (C010)
  { weight: 2.6, patterns: [/\b(?:exposed\s+wires?|live\s+wires?|hanging\s+wires?|electric(?:al)?\s*(?:shock|hazard|wire)|sparking\s+wire|power\s+line)\b/i, /खुले\s*तार|बिजली\s*तार|उघडी\s*तार|विजेची\s*तार|विद्युत\s*धोका/] },
  // Health centre (C011)
  { weight: 2.5, patterns: [/\b(?:health\s+cent(?:re|er)|phc|government\s+hospital|clinic)\b/i, /स्वास्थ्य\s*केंद्र|सरकारी\s*अस्पताल|आरोग्य\s*केंद्र|सरकारी\s*दवाखाना/] },
  // Public sanitation / toilet (C012)
  { weight: 2.5, patterns: [/\b(?:public\s+toilets?|open\s+defecation|unsanitary|public\s+sanitation)\b/i, /सार्वजनिक\s*शौचालय|अस्वच्छता/] },
  // Certificate delay (C013)
  { weight: 2.5, patterns: [/\b(?:certificate|delayed\s+record)\b/i, /प्रमाणपत्र|प्रमाण\s*पत्र|दाखला|दाखल्यासाठी/] },
  // Land record (C014)
  { weight: 2.5, patterns: [/\b(?:land\s+records?|property\s+records?|survey\s+number)\b/i, /जमीन\s*रिकॉर्ड|भूमि\s*अभिलेख|सातबारा|फेरफार|जमिनीची\s*नोंद/] },
  // Gram panchayat (C015)
  { weight: 2.5, patterns: [/\b(?:gram\s+panchayat|village\s+council)\b/i, /ग्राम\s*पंचायत|ग्रामपंचायत/] },
  // Public park (C016)
  { weight: 2.5, patterns: [/\b(?:public\s+park|playground|public\s+garden|broken\s+swings?|park\s+maintenance)\b/i, /पार्क|उद्यान|मैदान|बागेची/] },
  // Welfare scheme (C019)
  { weight: 2.5, patterns: [/\b(?:welfare\s+scheme|scheme\s+application|pension|benefit\s+delay)\b/i, /योजना\s*आवेदन|पेंशन|योजनेचा\s*अर्ज|निवृत्तीवेतन/] },
  // School infrastructure (C020)
  { weight: 2.5, patterns: [/\b(?:school\s+(?:building|roof|toilet|facilities|infrastructure)|government\s+school|classroom)\b/i, /सरकारी\s*स्कूल|स्कूल\s*भवन|शाळेची\s*इमारत|शाळेचे\s*छत|वर्गखोली/] },
  // Bus stop / transport (C021)
  { weight: 2.5, patterns: [/\b(?:bus\s+(?:stop|stand|shelter)|public\s+transport)\b/i, /बस\s*स्टॉप|बस\s*अड्डा|बस\s*स्थानक|बस\s*थांबा/] },
  // Agriculture extension (C022)
  { weight: 2.5, patterns: [/\b(?:agricultural\s+extension|farming\s+advice|crop\s+advice|agriculture\s+officer)\b/i, /कृषि\s*सलाह|कृषि\s*अधिकारी|कृषी\s*मार्गदर्शन|कृषी\s*अधिकारी/] },
  // Irrigation / canal (C023)
  { weight: 2.5, patterns: [/\b(?:irrigation|canal)\b/i, /सिंचाई|नहर|सिंचन|कालवा|पाटबंधारे/] },
  // Veterinary (C024)
  { weight: 2.5, patterns: [/\b(?:veterinary|vet\s+clinic|animal\s+hospital)\b/i, /पशु\s*चिकित्सा|पशुवैद्यकीय|पशुवैद्य|पशु\s*दवाखाना/] },
  // Ration shop (C025)
  { weight: 2.5, patterns: [/\b(?:ration\s+(?:shop|card)|fair\s+price\s+shop|rations)\b/i, /राशन|रेशन|स्वस्त\s*धान्य/] },
  // Flooding / storm (C027)
  { weight: 2.5, patterns: [/\b(?:flood(?:ed|ing)?|water\s*logg(?:ed|ing)|storm\s+damage)\b/i, /बाढ़|जलभराव|तूफान|पूर|पाणी\s*साचले|वादळ/] },
  // Wrong department (C028)
  { weight: 2.5, patterns: [/\b(?:wrong\s+department|misrouted|incorrect\s+department)\b/i, /गलत\s*विभाग|चुकीच्या\s*विभागात|चुकीचा\s*विभाग/] },
  // Repeated unresolved (C029)
  { weight: 2.5, patterns: [/\b(?:repeated\s+complaints?|previous\s+complaint|unresolved\s+complaint|multiple\s+(?:reports|complaints))\b/i, /बार\s*बार\s*शिकायत|शिकायत\s*लंबित|वारंवार\s*तक्रार|तक्रार\s*प्रलंबित/] },
  // Location landmark signals (lower weight so issue dominates category, landmark aids duplicates)
  { weight: 0.45, patterns: [/\b(?:water\s+)?tank\b/i, /टाकी|टंकी/] },
  { weight: 0.45, patterns: [/\brailway\s+station\b/i, /रेल्वे\s*स्टेशन|रेलवे\s*स्टेशन/] },
  // Action/severity helpers
  { weight: 0.4, patterns: [/\b(?:blocked|choked|jammed|stopped|not\s+working|out\s+of\s+order)\b/i, /बंद|तुंब|जाम|खराब/] },
  { weight: 0.4, patterns: [/\b(?:damaged|broken|cracked|collapsed)\b/i, /तुट|टूट|खराब|डॅमेज/] },
];

let activeConcurrent = 0;
const waitQueue: Array<() => void> = [];
let lastHealth: EmbeddingsHealthResult | undefined;
let lastHealthExpiresAt = 0;
let inFlightHealth: Promise<EmbeddingsHealthResult> | undefined;
let cachedOllamaModel: { name: string | null; checkedAt: number; ttlMs: number } | undefined;
let inFlightModelLookup: Promise<{ base: URL; model: string } | null> | undefined;

async function withEmbedSlot<T>(fn: () => Promise<T>): Promise<T> {
  if (activeConcurrent >= MAX_CONCURRENT_EMBEDS) {
    await new Promise<void>(resolve => waitQueue.push(resolve));
  }
  activeConcurrent++;
  try {
    return await fn();
  } finally {
    activeConcurrent--;
    waitQueue.shift()?.();
  }
}

function isLoopbackHost(hostname: string) {
  return hostname === 'localhost'
    || hostname === '127.0.0.1'
    || hostname.startsWith('127.')
    || hostname === '[::1]';
}

function getProviderSetting(): 'auto' | 'ollama' | 'fallback' | 'disabled' {
  const raw = (process.env.EMBEDDING_PROVIDER || 'auto').trim().toLowerCase();
  if (raw === 'disabled' || raw === 'off' || raw === 'none') return 'disabled';
  if (raw === 'ollama') return 'ollama';
  if (raw === 'fallback' || raw === 'lexical') return 'fallback';
  return 'auto';
}

function preprocessText(raw: string): string {
  return raw
    .normalize('NFKC')
    .replace(/\p{Cf}/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_INPUT_CHARS);
}

function fnv1a(input: string, seed = 2166136261): number {
  let hash = seed >>> 0;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  return hash;
}

export function validateEmbeddingVector(
  raw: unknown,
  expectedDimension?: number,
): number[] | null {
  if (!Array.isArray(raw) || raw.length === 0) return null;
  if (expectedDimension !== undefined && raw.length !== expectedDimension) return null;

  let normSq = 0;
  const out = new Array<number>(raw.length);
  for (let i = 0; i < raw.length; i++) {
    const val = raw[i];
    if (typeof val !== 'number' || !Number.isFinite(val)) return null;
    out[i] = val;
    normSq += val * val;
  }
  const norm = Math.sqrt(normSq);
  if (!Number.isFinite(norm) || norm < 1e-9) return null;
  for (let i = 0; i < out.length; i++) out[i] /= norm;
  return out;
}

export function cosineSimilarity(a: number[], b: number[]): number {
  if (!a.length || a.length !== b.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    const x = a[i];
    const y = b[i];
    if (!Number.isFinite(x) || !Number.isFinite(y)) return 0;
    dot += x * y;
    normA += x * x;
    normB += y * y;
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  if (denom < 1e-9) return 0;
  return dot / denom;
}

export function isCompatibleVector(
  meta: Pick<EmbeddingMetadata, 'modelId' | 'modelRevision' | 'preprocessingVersion' | 'dimension'>,
  expected: Pick<EmbeddingMetadata, 'modelId' | 'modelRevision' | 'preprocessingVersion' | 'dimension'>,
): boolean {
  return meta.modelId === expected.modelId
    && meta.modelRevision === expected.modelRevision
    && meta.preprocessingVersion === expected.preprocessingVersion
    && meta.dimension === expected.dimension;
}

function encodeFallbackVector(text: string): number[] | null {
  const clean = preprocessText(text).toLowerCase();
  if (!clean) return null;

  const raw = new Array<number>(FALLBACK_DIMENSION).fill(0);
  let activeSignals = 0;

  // 1. Cross-lingual concept activations
  for (let i = 0; i < CONCEPT_CLUSTERS.length && i < CONCEPT_SLOTS; i++) {
    const cluster = CONCEPT_CLUSTERS[i];
    if (cluster.patterns.some(re => re.test(clean))) {
      raw[i] += cluster.weight;
      activeSignals++;
    }
  }

  // 2. Token + char-trigram hashing (low weight so concepts lead across languages)
  const toks = clean.match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
  for (const tok of toks) {
    if (tok.length < 2) continue;
    const h = fnv1a(tok);
    const slot = CONCEPT_SLOTS + (h % HASH_SLOTS);
    const sign = (h & 1) === 0 ? 1 : -1;
    raw[slot] += sign * 0.35;
    activeSignals++;

    if (tok.length >= 4) {
      for (let i = 0; i <= tok.length - 3; i++) {
        const gram = tok.slice(i, i + 3);
        const gh = fnv1a(gram, 0x9e3779b1);
        const gslot = CONCEPT_SLOTS + (gh % HASH_SLOTS);
        const gsign = (gh & 1) === 0 ? 1 : -1;
        raw[gslot] += gsign * 0.08;
      }
    }
  }

  if (activeSignals === 0) return null;
  return validateEmbeddingVector(raw, FALLBACK_DIMENSION);
}

async function resolveOllamaEmbedModel(): Promise<{ base: URL; model: string } | null> {
  const now = Date.now();
  const explicitModel = process.env.EMBEDDING_MODEL?.trim() || '';
  let base: URL;
  try {
    base = new URL(process.env.OLLAMA_BASE_URL || 'http://127.0.0.1:11434');
    if (!isLoopbackHost(base.hostname)) return null;
  } catch {
    return null;
  }

  if (cachedOllamaModel !== undefined && now - cachedOllamaModel.checkedAt < cachedOllamaModel.ttlMs) {
    if (!cachedOllamaModel.name) return null;
    if (!explicitModel || cachedOllamaModel.name === explicitModel) {
      return { base, model: cachedOllamaModel.name };
    }
  }

  if (inFlightModelLookup) return inFlightModelLookup;

  inFlightModelLookup = (async () => {
    try {
      const res = await fetch(new URL('/api/tags', base), {
        cache: 'no-store',
        redirect: 'error',
        signal: AbortSignal.timeout(TAGS_TIMEOUT_MS),
      });
      if (!res.ok) {
        cachedOllamaModel = { name: null, checkedAt: Date.now(), ttlMs: HEALTH_CACHE_TTL_MS };
        return null;
      }
      const payload = await res.json().catch(() => null);
      const models = Array.isArray(payload?.models) ? payload.models : [];
      const names = models
        .map((entry: unknown) => {
          if (!entry || typeof entry !== 'object') return null;
          const name = (entry as { name?: unknown; model?: unknown }).name
            ?? (entry as { model?: unknown }).model;
          return typeof name === 'string' ? name : null;
        })
        .filter((n: string | null): n is string => Boolean(n));

      const match = explicitModel
        ? names.find((name: string) => name === explicitModel || (!explicitModel.includes(':') && name === `${explicitModel}:latest`))
        : names.find((name: string) => KNOWN_EMBED_MODEL_RE.test(name));

      if (!match) {
        // Ollama is reachable but has no embedding model pulled — cache the miss longer
        // so cold index builds do not probe /api/tags once per category document.
        cachedOllamaModel = { name: null, checkedAt: Date.now(), ttlMs: NEGATIVE_MODEL_CACHE_TTL_MS };
        return null;
      }
      cachedOllamaModel = { name: match, checkedAt: Date.now(), ttlMs: HEALTH_CACHE_TTL_MS };
      return { base, model: match };
    } catch {
      cachedOllamaModel = { name: null, checkedAt: Date.now(), ttlMs: HEALTH_CACHE_TTL_MS };
      return null;
    } finally {
      inFlightModelLookup = undefined;
    }
  })();

  return inFlightModelLookup;
}

function formatOllamaInput(text: string, inputMode: EmbeddingInputMode, model: string): string {
  const clean = preprocessText(text);
  if (/e5/i.test(model)) {
    return `${inputMode === 'query' ? 'query' : 'passage'}: ${clean}`;
  }
  if (/nomic/i.test(model)) {
    return `${inputMode === 'query' ? 'search_query' : 'search_document'}: ${clean}`;
  }
  return clean;
}

async function callOllamaEmbed(
  base: URL,
  model: string,
  text: string,
  inputMode: EmbeddingInputMode,
  timeoutMs = DEFAULT_OLLAMA_EMBED_TIMEOUT_MS,
): Promise<EmbeddingResult | null> {
  const start = Date.now();
  const formatted = formatOllamaInput(text, inputMode, model);
  if (!formatted) return null;

  try {
    const res = await fetch(new URL('/api/embed', base), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(timeoutMs),
      body: JSON.stringify({ model, input: formatted }),
    });
    if (!res.ok) return null;
    const payload = await res.json().catch(() => null);
    const rawVec = Array.isArray(payload?.embeddings) ? payload.embeddings[0] : payload?.embedding;
    const vector = validateEmbeddingVector(rawVec);
    if (!vector) return null;
    return {
      mode: 'ollama-neural',
      isFallback: false,
      modelId: model,
      modelRevision: process.env.EMBEDDING_MODEL_REVISION?.trim() || 'ollama-local',
      preprocessingVersion: PREPROCESSING_VERSION,
      dimension: vector.length,
      vector,
      inputMode,
      latencyMs: Date.now() - start,
    };
  } catch {
    return null;
  }
}

export async function getActiveEmbeddingMetadata(): Promise<EmbeddingMetadata> {
  const provider = getProviderSetting();
  if (provider === 'disabled') {
    return {
      mode: 'disabled',
      isFallback: true,
      modelId: 'disabled',
      modelRevision: 'disabled',
      preprocessingVersion: PREPROCESSING_VERSION,
      dimension: 0,
    };
  }
  if (provider === 'ollama' || provider === 'auto') {
    const target = await resolveOllamaEmbedModel();
    if (target) {
      return {
        mode: 'ollama-neural',
        isFallback: false,
        modelId: target.model,
        modelRevision: process.env.EMBEDDING_MODEL_REVISION?.trim() || 'ollama-local',
        preprocessingVersion: PREPROCESSING_VERSION,
        dimension: Number(process.env.EMBEDDING_DIMENSION) || 0,
      };
    }
    if (provider === 'ollama') {
      return {
        mode: 'unavailable',
        isFallback: true,
        modelId: process.env.EMBEDDING_MODEL?.trim() || 'unconfigured',
        modelRevision: 'unavailable',
        preprocessingVersion: PREPROCESSING_VERSION,
        dimension: 0,
      };
    }
  }
  return {
    mode: 'lexical-multilingual-fallback',
    isFallback: true,
    modelId: FALLBACK_MODEL_ID,
    modelRevision: FALLBACK_MODEL_REVISION,
    preprocessingVersion: PREPROCESSING_VERSION,
    dimension: FALLBACK_DIMENSION,
  };
}

export async function embedText(
  text: string,
  inputMode: EmbeddingInputMode = 'document',
): Promise<EmbeddingResult | null> {
  const provider = getProviderSetting();
  if (provider === 'disabled') return null;

  return withEmbedSlot(async () => {
    const start = Date.now();
    if (provider === 'ollama' || provider === 'auto') {
      const target = await resolveOllamaEmbedModel();
      if (target) {
        const neural = await callOllamaEmbed(target.base, target.model, text, inputMode);
        if (neural) return neural;
        if (provider === 'ollama') return null;
      } else if (provider === 'ollama') {
        return null;
      }
    }

    const vector = encodeFallbackVector(text);
    if (!vector) return null;
    return {
      mode: 'lexical-multilingual-fallback',
      isFallback: true,
      modelId: FALLBACK_MODEL_ID,
      modelRevision: FALLBACK_MODEL_REVISION,
      preprocessingVersion: PREPROCESSING_VERSION,
      dimension: FALLBACK_DIMENSION,
      vector,
      inputMode,
      latencyMs: Date.now() - start,
    };
  });
}

export async function embedBatch(
  texts: string[],
  inputMode: EmbeddingInputMode = 'document',
): Promise<Array<EmbeddingResult | null>> {
  return Promise.all(texts.map(text => embedText(text, inputMode)));
}

export async function checkEmbeddingsHealth(options?: {
  force?: boolean;
  timeoutMs?: number;
}): Promise<EmbeddingsHealthResult> {
  const force = Boolean(options?.force);
  if (!force && lastHealth && Date.now() < lastHealthExpiresAt) {
    return lastHealth;
  }
  if (inFlightHealth) return inFlightHealth;

  inFlightHealth = (async () => {
    const start = Date.now();
    const provider = getProviderSetting();
    if (force) cachedOllamaModel = undefined;

    if (provider === 'disabled') {
      lastHealth = {
        ok: false,
        status: 'UNAVAILABLE',
        mode: 'disabled',
        isFallback: true,
        modelId: 'disabled',
        modelRevision: 'disabled',
        preprocessingVersion: PREPROCESSING_VERSION,
        dimension: 0,
        reason: 'EMBEDDINGS_DISABLED',
        checkedAt: new Date().toISOString(),
        latencyMs: Date.now() - start,
      };
      lastHealthExpiresAt = Date.now() + HEALTH_CACHE_TTL_MS;
      return lastHealth;
    }

    if (provider === 'ollama' || provider === 'auto') {
      const target = await resolveOllamaEmbedModel();
      if (target) {
        const result = await callOllamaEmbed(
          target.base,
          target.model,
          'A water pipe burst near the tank.',
          'query',
          options?.timeoutMs ?? DEFAULT_OLLAMA_EMBED_TIMEOUT_MS,
        );
        if (result) {
          lastHealth = {
            ok: true,
            status: 'HEALTHY',
            mode: result.mode,
            isFallback: false,
            modelId: result.modelId,
            modelRevision: result.modelRevision,
            preprocessingVersion: result.preprocessingVersion,
            dimension: result.dimension,
            reason: 'OK',
            checkedAt: new Date().toISOString(),
            latencyMs: Date.now() - start,
          };
          lastHealthExpiresAt = Date.now() + HEALTH_CACHE_TTL_MS;
          return lastHealth;
        }
      }
      if (provider === 'ollama') {
        lastHealth = {
          ok: false,
          status: 'UNAVAILABLE',
          mode: 'unavailable',
          isFallback: true,
          modelId: process.env.EMBEDDING_MODEL?.trim() || 'unconfigured',
          modelRevision: 'unavailable',
          preprocessingVersion: PREPROCESSING_VERSION,
          dimension: 0,
          reason: 'OLLAMA_EMBED_MODEL_MISSING',
          checkedAt: new Date().toISOString(),
          latencyMs: Date.now() - start,
        };
        lastHealthExpiresAt = Date.now() + HEALTH_CACHE_TTL_MS;
        return lastHealth;
      }
    }

    // Honest DEGRADED status when running deterministic cross-lingual lexical fallback instead of a neural model.
    const probe = encodeFallbackVector('A water pipe burst near the tank.');
    lastHealth = {
      ok: Boolean(probe),
      status: probe ? 'DEGRADED' : 'UNAVAILABLE',
      mode: probe ? 'lexical-multilingual-fallback' : 'unavailable',
      isFallback: true,
      modelId: FALLBACK_MODEL_ID,
      modelRevision: FALLBACK_MODEL_REVISION,
      preprocessingVersion: PREPROCESSING_VERSION,
      dimension: FALLBACK_DIMENSION,
      reason: probe ? 'FALLBACK_ACTIVE_NO_NEURAL_MODEL' : 'FALLBACK_FAILED',
      checkedAt: new Date().toISOString(),
      latencyMs: Date.now() - start,
    };
    lastHealthExpiresAt = Date.now() + HEALTH_CACHE_TTL_MS;
    return lastHealth;
  })().finally(() => {
    inFlightHealth = undefined;
  });

  return inFlightHealth;
}
