import { z } from 'zod';
import { isFieldAnswerValid, type Answers, type Row } from './livePolicy';
import { maskSensitiveText } from './intakeSafety';

export type ChatLanguage = 'en' | 'hi' | 'mr';
export type PriorityLevel = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';

export interface PolicyQuestionItem {
  field_id: string;
  prompt: string;
  type: 'text' | 'integer' | 'boolean' | 'enum';
  constraint: string;
}

export interface CategoryOptionLite {
  id: string;
  category: string;
  subcategory: string;
  department: string;
  defaultPriority?: PriorityLevel;
}

export interface LocalityOptionLite {
  id: string;
  taluka: string;
  locality: string;
}

export function normalizePlaceKey(value: string): string {
  return value.normalize('NFKC').toLowerCase().replace(/[\s\-_.'’]+/g, '');
}

export function findNormalizedLocalityMatch<T extends LocalityOptionLite>(
  phrase: string,
  candidates: T[],
): T | undefined {
  const key = normalizePlaceKey(phrase);
  if (!key) return undefined;
  return candidates.find((option) => normalizePlaceKey(option.locality) === key);
}

export function findLocalityMentionInText<T extends LocalityOptionLite>(
  text: string,
  candidates: T[],
): T | undefined {
  const normalizedText = text.normalize('NFKC');
  const sorted = [...candidates].sort((a, b) => b.locality.length - a.locality.length);
  for (const option of sorted) {
    const parts = option.locality
      .normalize('NFKC')
      .trim()
      .split(/[\s\-]+/)
      .filter(Boolean)
      .map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    if (!parts.length) continue;
    const pattern = new RegExp(`(?<![\\p{L}\\p{N}])${parts.join('[\\s\\-]*')}(?![\\p{L}\\p{N}])`, 'iu');
    if (pattern.test(normalizedText)) {
      return option;
    }
  }
  return undefined;
}

const TOPIC_KEYWORDS: Array<{ keywords: RegExp; categoryHints: RegExp }> = [
  {
    keywords: /\b(?:power\s*cut|power\s*outage|outage|blackout|electricity|electric|no\s*power|no\s*light|voltage|transformer|meter|wire|shock|spark)\b|वीज|बिजली|लाईट|बत्ती|अंधार/iu,
    categoryHints: /electric|lighting|street\s*light/i,
  },
  {
    keywords: /\b(?:water|pipeline|pipe|tap|tanker|leak|supply|dirty\s*water)\b|पाणी|पानी|नल|पाईप/iu,
    categoryHints: /water/i,
  },
  {
    keywords: /\b(?:road|pothole|footpath|sidewalk|bridge|traffic|signal)\b|रस्ता|सड़क|खड्डा|गड्ढा|पूल|सिग्नल/iu,
    categoryHints: /road|bridge|traffic|transport/i,
  },
  {
    keywords: /\b(?:drain|sewer|sewage|gutter|flood|waterlog|storm)\b|नाला|नाली|गटार|पूर/iu,
    categoryHints: /drain|sewer|disaster|flood/i,
  },
  {
    keywords: /\b(?:garbage|waste|trash|dump|litter|sanitation|clean)\b|कचरा|स्वच्छ/iu,
    categoryHints: /waste|sanitation/i,
  },
  {
    keywords: /\b(?:school|teacher|classroom|college|education)\b|शाळा|स्कूल|शिक्षण/iu,
    categoryHints: /education|school/i,
  },
  {
    keywords: /\b(?:hospital|clinic|doctor|medicine|health|medical)\b|रुग्णालय|अस्पताल|आरोग्य|दवाखाना/iu,
    categoryHints: /health|medical/i,
  },
  {
    keywords: /\b(?:ration|grain|wheat|rice|pds)\b|राशन|रेशन/iu,
    categoryHints: /food|ration|civil\s*supplies/i,
  },
  {
    keywords: /\b(?:bus|transport|shelter|stop)\b|बस/iu,
    categoryHints: /transport|bus/i,
  },
  {
    keywords: /\b(?:pension|welfare|scheme|certificate|land|record|portal)\b|पेंशन|प्रमाणपत्र|सातबारा/iu,
    categoryHints: /welfare|revenue|land|digital|pension/i,
  },
];

export function findSuggestedCategories(
  text: string,
  categoryOptions: CategoryOptionLite[],
  limit = 4,
): CategoryOptionLite[] {
  const query = text.normalize('NFKC').toLowerCase();
  if (!query.trim() || !categoryOptions.length) return [];

  const matchedHints = TOPIC_KEYWORDS.filter((topic) => topic.keywords.test(query)).map((t) => t.categoryHints);
  const queryWords = new Set(
    (query.match(/[\p{L}\p{N}]+/gu) ?? []).filter((w) => w.length >= 3),
  );

  const scored = categoryOptions
    .map((option) => {
      const hay = `${option.category} ${option.subcategory} ${option.department}`;
      const hayLower = hay.toLowerCase();
      let score = 0;
      for (const hint of matchedHints) {
        if (hint.test(hay)) score += 5;
      }
      for (const word of queryWords) {
        if (hayLower.includes(word)) score += 1;
      }
      return { option, score };
    })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score || a.option.id.localeCompare(b.option.id));

  return scored.slice(0, limit).map((entry) => entry.option);
}

export function matchExplicitCategorySelection(
  text: string,
  categoryOptions: CategoryOptionLite[],
  allowWithoutCategoryPrompt: boolean,
): CategoryOptionLite | undefined {
  const trimmed = text.trim();
  if (!trimmed) return undefined;

  const idMatch = trimmed.match(/\b([CP]\d{3})\b/i);
  if (idMatch) {
    const byId = categoryOptions.find((opt) => opt.id.toUpperCase() === idMatch[1].toUpperCase());
    if (byId && (allowWithoutCategoryPrompt || trimmed.length <= 120)) {
      return byId;
    }
  }

  const normalized = normalizePlaceKey(trimmed);
  const byExact = categoryOptions.find((opt) => {
    const subKey = normalizePlaceKey(opt.subcategory);
    return subKey.length >= 6 && normalized === subKey;
  });
  if (byExact) return byExact;

  // Match unambiguous subcategory phrases even on Turn 1 (e.g. "report streetlight not working in Shivaji Nagar").
  const byPhrase = categoryOptions.find((opt) => {
    const phrases = [
      opt.subcategory,
      ...opt.subcategory.split('/'),
    ].map(normalizePlaceKey);
    return phrases.some((key) =>
      key.length >= (allowWithoutCategoryPrompt ? 6 : 8) && normalized.includes(key),
    );
  });
  return byPhrase;
}

export function selectClosestRoutineCategory(
  suggestedCategories: CategoryOptionLite[],
  allCategoryRows: Row[],
  categoryOptions: CategoryOptionLite[],
): Row | undefined {
  const byId = new Map(allCategoryRows.map((row) => [row.category_id, row]));
  const isRoutine = (row: Row | undefined): row is Row =>
    Boolean(row && row.sensitive !== 'True' && row.identity_hiding !== 'True');

  // 1. Prefer the highest-scoring non-sensitive, non-identity-hiding topic match (e.g. C009 for power cut).
  for (const candidate of suggestedCategories) {
    const row = byId.get(candidate.id);
    if (isRoutine(row)) return row;
  }

  // 2. Otherwise fall back to the District Grievance Coordination Cell generic triage row (C028) when available.
  if (categoryOptions.some((opt) => opt.id === 'C028')) {
    const generic = byId.get('C028');
    if (isRoutine(generic)) return generic;
  }

  return undefined;
}

const REDACTION_TAG_RE = /\[(?:EMAIL|ID|PHONE|AADHAAR|NUMBER|NAME|ADDRESS)\]/gi;

/**
 * Sanitizes assistant-facing replies without mangling Lok Sahay self-introductions,
 * canonical locality names, or guidance text such as "house number".
 */
export function sanitizeAssistantReply(
  reply: string,
  lang: ChatLanguage,
  knownLocalities: string[] = [],
): string {
  const omitted = {
    en: 'private detail omitted',
    hi: 'निजी जानकारी हटाई गई',
    mr: 'खाजगी माहिती वगळली',
  }[lang];

  let out = reply.normalize('NFKC').replace(/\p{Cf}/gu, '');

  // Unwrap accidental square brackets placed by small LLMs around known locality names.
  const localityKeys = new Set(knownLocalities.map(normalizePlaceKey).filter(Boolean));
  out = out.replace(/\[([^\]\n]{2,60})\]/g, (full, inner: string) => {
    if (/^(?:EMAIL|ID|PHONE|AADHAAR|NUMBER|NAME|ADDRESS)$/i.test(inner.trim())) return full;
    if (localityKeys.has(normalizePlaceKey(inner))) return inner.trim();
    return full;
  });

  // Mask real personal identifiers while leaving assistant intros ("I am Lok Sahay")
  // and generic advice ("do not include a house number") intact.
  out = out
    .replace(/[\p{L}\p{M}\d._%+-]+\s*@\s*[\p{L}\p{M}\d.-]+/gu, '[EMAIL]')
    .replace(/\b[A-Z]{5}\d{4}[A-Z]\b|\b[A-Z]{3}\d{7}\b|\b[A-Z]\d{7}\b/gi, '[ID]')
    .replace(/(?<!\d)(?:(?:\+91|0)[\s.-]?)?[6-9]\d{4}(?:[\s.-]?\d){5}(?!\d)/g, '[PHONE]')
    .replace(/(?<!\d)\d{4}[\s.-]?\d{4}[\s.-]?\d{4}(?!\d)/g, '[AADHAAR]')
    .replace(/(?<!\d)\d{12}(?!\d)/g, '[AADHAAR]')
    .replace(/(?<![\d-])(?:\+?\d[\s().-]*){9,18}\d(?![\d-])/g, '[NUMBER]')
    .replace(/(?:\b(?:aadhaa?r|uid|pan|mobile|phone|tel|contact|account|pin\s*code)|आधार|मोबाइल|मोबाईल|फोन|खाते|पिनकोड)\s*(?:number|no\.?|नंबर|क्रमांक)?\s*[:#=-]?\s*[\d+][\d .()-]*/giu, '[ID]')
    .replace(/(?:\b(?:my name is|name\s*:)|माझे नाव|माझं नाव|मेरा नाम|नाम\s*:|नाव\s*:)\s+[\p{L}\p{M}.'’-]+(?:\s+(?!(?:and|from|reporting|living|near|at|is|है|आहे|और|आणि|का|की|यांनी|ने)\s)[\p{L}\p{M}.'’-]+){0,2}/giu, '[NAME]')
    .replace(/(?:\b(?:my address is|residing at|i live at)\b|पत्ता\s*:|पता\s*:)\s*(?:\d|[\p{L}\p{M}])[^;\n।.!?]{0,100}/giu, '[ADDRESS]')
    .replace(/\b(?:flat|house|apartment|plot|room)\s*(?:no\.?|number)?\s*[:#=-]?\s*\d+[^;\n।.!?]{0,80}/giu, '[ADDRESS]')
    .replace(/\b\d{1,5}\s+(?:[\p{L}\p{M}]+\s+){1,4}(?:road|street|lane|avenue|rd|st)\b/giu, '[ADDRESS]');

  return out.replace(REDACTION_TAG_RE, omitted);
}

export interface TurnSignals {
  asksQuestion: boolean;
  expressesInability: boolean;
  delegatesChoice: boolean;
  isSimpleAffirmative: boolean;
  expressesUrgency: boolean;
  isGreetingOrChitchat: boolean;
}

export interface InvalidFieldAttempt {
  field: PolicyQuestionItem;
  given: string | number | boolean;
}

const QUESTION_RE =
  /[?？]|^(?:who|what|when|where|why|how|which|can|could|would|should|do|does|is|are|will|tell me|explain|help)\b|\b(?:how many|how long|what happens|why do you|do i need|can i|will my|what if)\b|(?:क्या|क्यों|कैसे|कितने|कितना|कौन|कहाँ|कब|बताइए|समझाइए|मदद|काय|का|कसे|किती|कोण|कुठे|केव्हा|सांगा|मदत)/iu;

const INABILITY_RE =
  /\b(?:i\s+don'?t\s+know|don'?t\s+know|dont\s+know|not\s+sure|no\s+idea|can'?t\s+(?:say|tell|check|remember|provide)|unable\s+to|cannot\s+(?:say|tell|provide)|skip(?:\s+this|\s+it)?|pass|leave\s+it|none\s+of\s+these|prefer\s+not)\b|(?:नहीं\s*पता|पता\s*नहीं|मालूम\s*नहीं|याद\s*नहीं|बता\s*नहीं\s*सकता|छोड़ें|छोड़ो|स्किप|माहित\s*नाही|माहीत\s*नाही|सांगता\s*येत\s*नाही|पुढे\s*जा|सोडा)/iu;

const DELEGATES_CHOICE_RE =
  /\b(?:you\s+(?:choose|pick|decide|select)|pick\s+(?:the\s+)?(?:closest|best|nearest|one|any|generic)|choose\s+(?:the\s+)?(?:closest|best|nearest|one|any|generic)|closest\s+(?:one|category|match)|best\s+fit|generic\s+(?:one|category)|auto[- ]?(?:select|pick)|whatever\s+fits|any\s+category|up\s+to\s+you)\b|(?:तुम\s*चुनो|आप\s*चुनें|निकटतम|सबसे\s*करीबी|कोई\s*भी|तुम्ही\s*निवडा|जवळचा|कोणताही)/iu;

const SIMPLE_AFFIRMATIVE_RE =
  /^(?:yes|yeah|yep|ok|okay|sure|fine|go\s+ahead|proceed|हाँ|हां|ठीक\s*है|होय|चालेल)[!.\s]*$/iu;

const URGENCY_RE =
  /\b(?:urgent(?:ly)?|emergency|immediately|critical|life[- ]?threatening|danger(?:ous)?|hazard|sparking|flooding|severe|high\s+priority|low\s+priority|minor|routine)\b|(?:तुरंत|अत्यावश्यक|आपात|खतरा|गंभीर|सामान्य|तात्काळ|तातडीचे|धोकादायक)/iu;

const GREETING_RE =
  /^(?:hi|hello|hey|namaskar|namaste|good\s+(?:morning|afternoon|evening)|thanks|thank\s+you|ok|okay|नमस्कार|नमस्ते|धन्यवाद|हाय|हॅलो)[!.\s]*$/iu;

const MAX_NON_QUESTION_ATTEMPTS = 2;
const MAX_TOTAL_ATTEMPTS = 3;

export function analyzeTurnSignals(text: string): TurnSignals {
  const trimmed = text.trim();
  return {
    asksQuestion: QUESTION_RE.test(trimmed),
    expressesInability: INABILITY_RE.test(trimmed),
    delegatesChoice: DELEGATES_CHOICE_RE.test(trimmed),
    isSimpleAffirmative: SIMPLE_AFFIRMATIVE_RE.test(trimmed),
    expressesUrgency: URGENCY_RE.test(trimmed),
    isGreetingOrChitchat: GREETING_RE.test(trimmed),
  };
}

export function extractExplicitPriority(text: string): PriorityLevel | undefined {
  const trimmed = text.trim().toLowerCase();
  if (/^(?:critical|emergency|immediate|urgent|life[- ]?threatening|safety\s+hazard|अत्यावश्यक|तातडीचे|तात्काळ|धोकादायक)$/iu.test(trimmed)) return 'CRITICAL';
  if (/^(?:high|important|severe|urgent|गंभीर|उच्च)$/iu.test(trimmed)) return 'HIGH';
  if (/^(?:medium|moderate|normal|standard|मध्यम|सामान्य)$/iu.test(trimmed)) return 'MEDIUM';
  if (/^(?:low|minor|routine|not\s+urgent|कमी|कम|साधारण)$/iu.test(trimmed)) return 'LOW';
  return undefined;
}

export function toPolicyQuestionItem(row: Row): PolicyQuestionItem {
  return {
    field_id: row.field_id,
    prompt: row.prompt,
    type: (['text', 'integer', 'boolean', 'enum'].includes(row.type) ? row.type : 'text') as PolicyQuestionItem['type'],
    constraint: row.constraint ?? '',
  };
}

export function buildPolicyExtractionSchema(
  questions: PolicyQuestionItem[],
  askableFieldIds: string[],
) {
  const shape: Record<string, z.ZodTypeAny> = {};
  for (const q of questions) {
    if (q.type === 'boolean') {
      shape[q.field_id] = z.boolean().nullable();
    } else if (q.type === 'integer') {
      shape[q.field_id] = z.number().int().nullable();
    } else if (q.type === 'enum') {
      const choices = q.constraint.split('|').map((c) => c.trim()).filter(Boolean);
      shape[q.field_id] = choices.length > 0
        ? z.enum(['__none__', ...choices] as [string, ...string[]]).nullable()
        : z.string().trim().max(120).nullable();
    } else {
      shape[q.field_id] = z.string().trim().max(300).nullable();
    }
  }
  const uniqueFieldIds = Array.from(new Set(askableFieldIds));
  shape.priorityMention = z.enum(['none', 'LOW', 'MEDIUM', 'HIGH', 'CRITICAL']);
  shape.cannotProvideFields = uniqueFieldIds.length > 0
    ? z.array(z.enum(uniqueFieldIds as [string, ...string[]])).max(16)
    : z.array(z.string().max(64)).max(0);
  shape.asksQuestion = z.boolean();
  return z.object(shape);
}

export function applyExtractedPolicyFields(params: {
  extracted: Record<string, unknown> | null;
  questionRows: Row[];
  workingAnswers: Answers;
  skippedFields: Set<string>;
  askableFieldIds: string[];
  lastAskedField?: string;
  signals: TurnSignals;
}): {
  newlyFilledFields: Set<string>;
  newlySkippedFields: Set<string>;
  invalidAttempts: InvalidFieldAttempt[];
  extractedLandmark?: string;
  priorityMention?: PriorityLevel;
  asksQuestion: boolean;
} {
  const {
    extracted,
    questionRows,
    workingAnswers,
    skippedFields,
    askableFieldIds,
    lastAskedField,
    signals,
  } = params;

  const newlyFilledFields = new Set<string>();
  const newlySkippedFields = new Set<string>();
  const invalidAttempts: InvalidFieldAttempt[] = [];
  let extractedLandmark: string | undefined;

  if (extracted) {
    for (const row of questionRows) {
      const raw = extracted[row.field_id];
      if (raw === null || raw === undefined || raw === '__none__') continue;

      const q = toPolicyQuestionItem(row);
      const value = q.type === 'text' && typeof raw === 'string'
        ? maskSensitiveText(raw).trim()
        : raw;

      if (q.type === 'text' && value === '') continue;

      if (isFieldAnswerValid(row, value)) {
        workingAnswers[row.field_id] = value as Answers[string];
        skippedFields.delete(row.field_id);
        newlyFilledFields.add(row.field_id);
        if (row.field_id === 'landmark' && typeof value === 'string') {
          extractedLandmark = value;
        }
      } else {
        invalidAttempts.push({ field: q, given: value as string | number | boolean });
        delete workingAnswers[row.field_id];
      }
    }
  }

  const rawCannotProvide = Array.isArray(extracted?.cannotProvideFields)
    ? (extracted.cannotProvideFields as unknown[]).filter((v): v is string => typeof v === 'string')
    : [];
  const cannotProvide = new Set<string>(
    rawCannotProvide.filter((id) => askableFieldIds.includes(id)),
  );

  // Deterministic fallback: if citizen expressed inability/skip right after a prompt and did not fill it.
  if (
    signals.expressesInability
    && lastAskedField
    && askableFieldIds.includes(lastAskedField)
    && !newlyFilledFields.has(lastAskedField)
    && !invalidAttempts.some((item) => item.field.field_id === lastAskedField)
  ) {
    cannotProvide.add(lastAskedField);
  }

  for (const fieldId of cannotProvide) {
    if (!newlyFilledFields.has(fieldId) && !skippedFields.has(fieldId)) {
      skippedFields.add(fieldId);
      newlySkippedFields.add(fieldId);
      delete workingAnswers[fieldId];
    }
  }

  const rawPriority = extracted?.priorityMention;
  const priorityMention = typeof rawPriority === 'string' && ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'].includes(rawPriority)
    ? (rawPriority as PriorityLevel)
    : undefined;

  return {
    newlyFilledFields,
    newlySkippedFields,
    invalidAttempts,
    extractedLandmark,
    priorityMention,
    asksQuestion: Boolean(extracted?.asksQuestion) || signals.asksQuestion,
  };
}

export function planNextFieldToAsk(params: {
  multiIssueDetected: boolean;
  hasDescription: boolean;
  hasCategory: boolean;
  hasLocality: boolean;
  hasLandmark?: boolean;
  priorityConfirmed?: boolean;
  collectOptionalDetails?: boolean;
  policyQuestions: PolicyQuestionItem[];
  missingPolicyIds: string[];
  invalidPolicyIds: string[];
  invalidAttempts: InvalidFieldAttempt[];
  skippedFields: Set<string>;
  newlySkippedFields: Set<string>;
  askedCounts: Record<string, number>;
  lastAskedField?: string;
  newlyFilledFields: Set<string>;
  asksQuestion: boolean;
}): {
  nextTargetField: string | null;
  nextQuestionItem: PolicyQuestionItem | null;
  gaveUpCoreFields: boolean;
} {
  const {
    multiIssueDetected,
    hasDescription,
    hasCategory,
    hasLocality,
    hasLandmark = false,
    priorityConfirmed = false,
    collectOptionalDetails = false,
    policyQuestions,
    missingPolicyIds,
    invalidPolicyIds,
    invalidAttempts,
    skippedFields,
    newlySkippedFields,
    askedCounts,
    lastAskedField,
    newlyFilledFields,
    asksQuestion,
  } = params;

  const isOptionalField = (field: string) =>
    (field === 'landmark' && !policyQuestions.some((q) => q.field_id === 'landmark'))
    || field === 'priority';

  // Implicit give-up if the citizen has repeatedly been unable to satisfy the previously asked field.
  // Optional fields (optional landmark, urgency) are asked politely at most once unless the user asks a clarifying question.
  if (lastAskedField && lastAskedField !== 'multi_issue' && !skippedFields.has(lastAskedField)) {
    const stillUnresolved =
      (lastAskedField === 'description' && !hasDescription)
      || (lastAskedField === 'category' && !hasCategory)
      || (lastAskedField === 'locality' && !hasLocality)
      || (lastAskedField === 'landmark' && !hasLandmark)
      || (lastAskedField === 'priority' && !priorityConfirmed)
      || missingPolicyIds.includes(lastAskedField)
      || invalidPolicyIds.includes(lastAskedField)
      || invalidAttempts.some((item) => item.field.field_id === lastAskedField);

    const priorCount = askedCounts[lastAskedField] ?? 0;
    const madeProgressOnField = newlyFilledFields.has(lastAskedField);
    const maxAttempts = isOptionalField(lastAskedField) ? 1 : MAX_NON_QUESTION_ATTEMPTS;
    const hitLimit =
      priorCount >= (isOptionalField(lastAskedField) ? 2 : MAX_TOTAL_ATTEMPTS)
      || (!asksQuestion && priorCount >= maxAttempts);

    if (stillUnresolved && !madeProgressOnField && hitLimit) {
      skippedFields.add(lastAskedField);
      newlySkippedFields.add(lastAskedField);
    }
  }

  const gaveUpCoreFields = ['description', 'category', 'locality'].some((f) => skippedFields.has(f));

  if (multiIssueDetected) {
    return { nextTargetField: 'multi_issue', nextQuestionItem: null, gaveUpCoreFields };
  }

  const coreChecks: Array<[string, boolean]> = [
    ['description', hasDescription],
    ['category', hasCategory],
    ['locality', hasLocality],
  ];
  for (const [field, ok] of coreChecks) {
    if (!ok && !skippedFields.has(field)) {
      return { nextTargetField: field, nextQuestionItem: null, gaveUpCoreFields };
    }
  }

  // Only ask category-specific policy questions once core location/category are known,
  // prioritizing invalid attempts first so the citizen gets immediate feedback on constraints.
  if (hasCategory) {
    const orderedPolicyIds = [
      ...invalidAttempts.map((item) => item.field.field_id),
      ...invalidPolicyIds,
      ...missingPolicyIds,
    ];
    for (const id of orderedPolicyIds) {
      if (skippedFields.has(id)) continue;
      const item = policyQuestions.find((q) => q.field_id === id);
      if (item) {
        return { nextTargetField: item.field_id, nextQuestionItem: item, gaveUpCoreFields };
      }
    }

    // Proactively gather helpful optional details (nearest public landmark, urgency) once each.
    if (collectOptionalDetails) {
      if (!hasLandmark && !skippedFields.has('landmark')) {
        return { nextTargetField: 'landmark', nextQuestionItem: null, gaveUpCoreFields };
      }
      if (!priorityConfirmed && !skippedFields.has('priority')) {
        return { nextTargetField: 'priority', nextQuestionItem: null, gaveUpCoreFields };
      }
    }
  }

  return { nextTargetField: null, nextQuestionItem: null, gaveUpCoreFields };
}

export function formatConstraintHint(q: PolicyQuestionItem, lang: ChatLanguage): string {
  if (q.type === 'boolean') {
    return { en: 'Yes / No', hi: 'हाँ / नहीं', mr: 'होय / नाही' }[lang];
  }
  if (q.type === 'integer') {
    const [min, max] = q.constraint.split('..');
    return `${min}–${max}`;
  }
  if (q.type === 'enum') {
    return q.constraint.split('|').filter(Boolean).join(', ');
  }
  return '';
}

export function buildDeterministicReply(params: {
  lang: ChatLanguage;
  multiIssueDetected: boolean;
  effectiveDescription: string;
  subcategory?: string;
  suggestedCategories?: CategoryOptionLite[];
  currentTaluka?: string;
  currentLocality?: string;
  nextTargetField: string | null;
  nextQuestionItem: PolicyQuestionItem | null;
  invalidAttempt?: InvalidFieldAttempt;
  skippedFields: Set<string>;
  gaveUpCoreFields: boolean;
}): string {
  const {
    lang,
    multiIssueDetected,
    effectiveDescription,
    subcategory,
    suggestedCategories = [],
    currentTaluka,
    currentLocality,
    nextTargetField,
    nextQuestionItem,
    invalidAttempt,
    skippedFields,
    gaveUpCoreFields,
  } = params;

  if (multiIssueDetected) {
    return {
      en: 'This new draft mentions more than one unrelated issue. Which issue should this draft focus on?',
      hi: 'इस नए मसौदे में एक से अधिक अलग-अलग समस्याएँ हैं। यह मसौदा किस समस्या पर केंद्रित होना चाहिए?',
      mr: 'या नवीन मसुद्यात एकापेक्षा जास्त वेगवेगळ्या समस्या आहेत. हा मसुदा कोणत्या समस्येवर केंद्रित असावा?',
    }[lang];
  }

  if (invalidAttempt && nextQuestionItem && invalidAttempt.field.field_id === nextQuestionItem.field_id) {
    const hint = formatConstraintHint(nextQuestionItem, lang);
    return {
      en: `For "${nextQuestionItem.prompt}", please provide a valid answer (${hint}), or say "skip" if you are unsure.`,
      hi: `"${nextQuestionItem.prompt}" के लिए कृपया सही उत्तर दें (${hint}), या यदि पता न हो तो "छोड़ें" कहें।`,
      mr: `"${nextQuestionItem.prompt}" साठी कृपया वैध उत्तर द्या (${hint}), किंवा माहित नसल्यास "सोडा" म्हणा.`,
    }[lang];
  }

  if (nextTargetField === 'description' || (!effectiveDescription && !skippedFields.has('description'))) {
    return {
      en: 'I can help start a new grievance draft. Please describe the civic issue and the affected area.',
      hi: 'मैं नई शिकायत का मसौदा शुरू करने में मदद कर सकता हूँ। कृपया नागरिक समस्या और प्रभावित क्षेत्र बताएँ।',
      mr: 'मी नवीन तक्रारीचा मसुदा सुरू करण्यात मदत करू शकतो. कृपया नागरी समस्या आणि प्रभावित क्षेत्र सांगा.',
    }[lang];
  }

  if (nextTargetField === 'category' || (!subcategory && !skippedFields.has('category'))) {
    if (suggestedCategories.length > 0) {
      const options = suggestedCategories.slice(0, 3).map((c) => `${c.subcategory} (${c.id})`).join(', ');
      return {
        en: `I could not find an exact category for this wording. Closest options in the active policy are: ${options}. Which one fits best, or would you like to clarify the issue?`,
        hi: `इस विवरण के लिए सटीक श्रेणी नहीं मिली। सक्रिय नीति में निकटतम विकल्प हैं: ${options}। इनमें से कौन-सा सबसे उपयुक्त है, या समस्या को थोड़ा और स्पष्ट करें।`,
        mr: `या वर्णनासाठी अचूक श्रेणी सापडली नाही. सक्रिय धोरणातील जवळचे पर्याय आहेत: ${options}. यापैकी कोणता सर्वात योग्य आहे, किंवा समस्या अधिक स्पष्ट करा.`,
      }[lang];
    }
    return {
      en: 'I have started a new draft, but could not identify the main service. Please clarify the main cause of the incident.',
      hi: 'मैंने नया मसौदा शुरू किया है, लेकिन मुख्य सेवा की पहचान नहीं हो सकी। कृपया घटना का मुख्य कारण स्पष्ट करें।',
      mr: 'मी नवीन मसुदा सुरू केला आहे, पण मुख्य सेवेची ओळख पटली नाही. कृपया घटनेचे मुख्य कारण स्पष्ट करा.',
    }[lang];
  }

  if (nextTargetField === 'locality' || (!currentLocality && !skippedFields.has('locality'))) {
    return {
      en: 'I have started a new draft. Which neighborhood or locality is affected? Please do not include a house number or full address.',
      hi: 'मैंने नया मसौदा शुरू किया है। कौन-सा मोहल्ला या क्षेत्र प्रभावित है? कृपया घर का नंबर या पूरा पता न दें।',
      mr: 'मी नवीन मसुदा सुरू केला आहे. कोणता परिसर किंवा वस्ती प्रभावित आहे? कृपया घर क्रमांक किंवा पूर्ण पत्ता देऊ नका.',
    }[lang];
  }

  if (nextTargetField === 'landmark') {
    return {
      en: 'To help the field team locate the spot, what is the nearest public landmark (such as a hospital, school, or bus stop)? You can say "skip" if you are unsure.',
      hi: 'टीम को स्थान ढूंढने में मदद के लिए सबसे पास का सार्वजनिक स्थल (जैसे अस्पताल, स्कूल या बस स्टॉप) बताएं। पता न हो तो "छोड़ें" कहें।',
      mr: 'अधिकाऱ्यांना ठिकाण शोधण्यासाठी जवळचे सार्वजनिक ठिकाण (जसे रुग्णालय, शाळा किंवा बस थांबा) सांगा. माहित नसल्यास "सोडा" म्हणा.',
    }[lang];
  }

  if (nextTargetField === 'priority') {
    return {
      en: 'How urgent is this issue — Low, Medium, High, or Critical? You can say "skip" to keep the policy default.',
      hi: 'यह समस्या कितनी अत्यावश्यक है — Low, Medium, High या Critical? नीति का डिफ़ॉल्ट रखने के लिए "छोड़ें" कहें।',
      mr: 'ही समस्या किती तातडीची आहे — Low, Medium, High की Critical? धोरणाचा डीफॉल्ट ठेवण्यासाठी "सोडा" म्हणा.',
    }[lang];
  }

  if (nextQuestionItem) {
    const hint = formatConstraintHint(nextQuestionItem, lang);
    const suffix = hint ? ` (${hint})` : '';
    return {
      en: `${nextQuestionItem.prompt}${suffix} — or let me know if you don't know so we can skip it.`,
      hi: `${nextQuestionItem.prompt}${suffix} — यदि जानकारी उपलब्ध न हो तो आप "नहीं पता" कह सकते हैं।`,
      mr: `${nextQuestionItem.prompt}${suffix} — माहिती उपलब्ध नसल्यास "माहित नाही" असे सांगू शकता.`,
    }[lang];
  }

  if (gaveUpCoreFields) {
    return {
      en: 'No problem — I have saved everything you shared in the Grievance Draft Details panel. Please complete any remaining required fields manually in the draft card before submitting.',
      hi: 'कोई बात नहीं — आपने जो जानकारी दी है वह नीचे ड्राफ्ट विवरण में सहेजी गई है। सबमिट करने से पहले कृपया शेष आवश्यक फ़ील्ड ड्राफ्ट कार्ड में स्वयं चुनें।',
      mr: 'हरकत नाही — तुम्ही दिलेली माहिती मसुदा तपशील पॅनेलमध्ये जतन केली आहे. सबमिट करण्यापूर्वी कृपया उर्वरित आवश्यक रकाने मसुदा कार्डमध्ये स्वतः निवडा.',
    }[lang];
  }

  if (skippedFields.size > 0 && subcategory && currentLocality && currentTaluka) {
    return {
      en: `Your new draft for ${subcategory} in ${currentLocality}, ${currentTaluka} is ready below. You can review, add any skipped details in the Draft Card or Tracker later, and submit when ready.`,
      hi: `${currentTaluka} के ${currentLocality} में ${subcategory} के लिए आपका नया मसौदा नीचे तैयार है। आप छोड़े गए विवरण ड्राफ्ट कार्ड या ट्रैकर में बाद में जोड़ सकते हैं और अभी सबमिट कर सकते हैं।`,
      mr: `${currentTaluka} मधील ${currentLocality} येथील ${subcategory} साठीचा तुमचा नवीन मसुदा खाली तयार आहे. तुम्ही वगळलेले तपशील नंतर मसुदा कार्ड किंवा ट्रॅकरमध्ये जोडू शकता आणि आता सबमिट करू शकता.`,
    }[lang];
  }

  return {
    en: `Your new draft for ${subcategory} in ${currentLocality}, ${currentTaluka} is ready to review below.`,
    hi: `${currentTaluka} के ${currentLocality} में ${subcategory} के लिए आपका नया मसौदा नीचे समीक्षा के लिए तैयार है।`,
    mr: `${currentTaluka} मधील ${currentLocality} येथील ${subcategory} साठीचा तुमचा नवीन मसुदा खाली तपासण्यासाठी तयार आहे.`,
  }[lang];
}
