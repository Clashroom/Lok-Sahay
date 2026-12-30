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

export type FieldImportance = 'required' | 'policy_required' | 'optional';
export type FieldStatus = 'empty' | 'filled' | 'invalid' | 'deferred' | 'skipped';
export type TurnIntent =
  | 'answer'
  | 'new_info'
  | 'question'
  | 'decline_current'
  | 'delegate_choice'
  | 'meta_chitchat'
  | 'off_topic';
export type DraftReadiness = 'collecting' | 'needs_manual_completion' | 'ready_to_submit';

export interface FieldSlot {
  id: string;
  importance: FieldImportance;
  prompt: string;
  type: 'text' | 'integer' | 'boolean' | 'enum';
  constraint: string;
  status: FieldStatus;
  answerAttempts: number;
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

const SUGGESTION_STOPWORDS = new Set([
  'the', 'and', 'for', 'are', 'but', 'not', 'you', 'all', 'can', 'had', 'her', 'was',
  'one', 'our', 'out', 'get', 'has', 'him', 'his', 'how', 'its', 'may', 'too', 'use',
  'who', 'why', 'did', 'own', 'put', 'say', 'she', 'way', 'two', 'what', 'when',
  'where', 'which', 'will', 'with', 'from', 'have', 'been', 'were', 'they', 'them',
  'then', 'than', 'that', 'this', 'there', 'their', 'these', 'those', 'into', 'more',
  'some', 'very', 'also', 'just', 'like', 'know', 'make', 'want', 'need', 'here',
  'does', 'done', 'could', 'would', 'should', 'about', 'other', 'such', 'only',
  'over', 'after', 'under', 'again', 'being', 'both', 'each', 'most', 'please',
  'help', 'tell', 'give', 'take',
]);

export function findSuggestedCategories(
  text: string,
  categoryOptions: CategoryOptionLite[],
  limit = 4,
): CategoryOptionLite[] {
  const query = text.normalize('NFKC').toLowerCase();
  if (!query.trim() || !categoryOptions.length) return [];

  const matchedHints = TOPIC_KEYWORDS.filter((topic) => topic.keywords.test(query)).map((t) => t.categoryHints);
  const queryWords = new Set(
    (query.match(/[\p{L}\p{N}]+/gu) ?? []).filter(
      (w) => w.length >= 3 && !SUGGESTION_STOPWORDS.has(w),
    ),
  );

  const scored = categoryOptions
    .map((option) => {
      const hay = `${option.category} ${option.subcategory} ${option.department}`;
      const hayLower = hay.toLowerCase();
      const hayTokens = hayLower.match(/[\p{L}\p{N}]+/gu) ?? [];
      let score = 0;
      for (const hint of matchedHints) {
        if (hint.test(hay)) score += 5;
      }
      for (const word of queryWords) {
        const matchedToken = hayTokens.some((token) =>
          token === word
          || (word.length >= 4 && token.length >= 4 && (token.startsWith(word) || word.startsWith(token))),
        );
        if (matchedToken) score += 1;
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
  isCompletionQuery: boolean;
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
  /[?？]|^(?:who|what|when|where|why|how|which|can|could|would|should|do|does|is|are|will|tell me|explain|help)\b|\b(?:how many|how long|what happens|why do you|do i need|can i|will my|what if|what is|what are|is there)\b|(?:क्या|क्यों|कैसे|कितने|कितना|कौन|कहाँ|कब|बताइए|समझाइए|मदद|काय|का|कसे|किती|कोण|कुठे|केव्हा|सांगा|मदत)/iu;

const PURE_INABILITY_RE =
  /^(?:(?:i\s+)?don'?t\s+know|dont\s+know|not\s+sure|no\s+idea|skip(?:\s+this|\s+it)?|pass|leave\s+it|none\s+of\s+these|prefer\s+not|i\s+don'?t\s+know\s+(?:the\s+)?(?:locality|area|landmark|answer|category)|मुझे\s*नहीं\s*पता|नहीं\s*पता|पता\s*नहीं|मालूम\s*नहीं|छोड़ें|छोड़ो|स्किप|मला\s*माहित\s*नाही|माहित\s*नाही|माहीत\s*नाही|सोडा)(?:[,.\s]+(?:please|pls|skip(?:\s+this|\s+it)?|i\s+will\s+fill\s+(?:this\s+)?later|fill\s+(?:this\s+)?later|बाद\s*में\s*भरूँगा|नंतर\s*भरेन|कृपया|छोड़ें|सोडा))*[!.\s]*$/iu;

const REQUIRED_CORE_FIELDS = new Set(['description', 'category', 'locality']);

export function isRequiredCoreField(fieldId: string | null | undefined): boolean {
  return Boolean(fieldId && REQUIRED_CORE_FIELDS.has(fieldId));
}

export function isPureInabilityMessage(text: string): boolean {
  return PURE_INABILITY_RE.test(text.trim());
}

export function matchExactLocalityReply<T extends LocalityOptionLite>(
  text: string,
  candidates: T[],
): T | undefined {
  const trimmed = text.trim();
  if (!trimmed || trimmed.length > 100) return undefined;
  const exact = findNormalizedLocalityMatch(trimmed, candidates);
  if (exact) return exact;
  // Support quick-reply chips shaped like "Nanded — Itwara" or "Itwara, Nanded".
  const parts = trimmed.split(/\s*(?:—|–|,|-)\s*/).filter(Boolean);
  if (parts.length === 2) {
    const [first, second] = parts;
    const bySecond = candidates.find(
      (opt) => normalizePlaceKey(opt.taluka) === normalizePlaceKey(first)
        && normalizePlaceKey(opt.locality) === normalizePlaceKey(second),
    );
    if (bySecond) return bySecond;
    const byFirst = candidates.find(
      (opt) => normalizePlaceKey(opt.locality) === normalizePlaceKey(first)
        && normalizePlaceKey(opt.taluka) === normalizePlaceKey(second),
    );
    if (byFirst) return byFirst;
  }
  return undefined;
}

export function matchDirectPolicyFieldAnswer(
  text: string,
  question: Row | undefined,
): { valid: boolean; value: Answers[string] } | undefined {
  if (!question) return undefined;
  const trimmed = text.trim();
  if (!trimmed || trimmed.length > 80) return undefined;

  if (question.type === 'boolean') {
    if (/^(?:yes|yeah|yep|true|हाँ|हां|होय)[!.\s]*$/iu.test(trimmed)) {
      return { valid: true, value: true };
    }
    if (/^(?:no|nope|false|नहीं|नाही)[!.\s]*$/iu.test(trimmed)) {
      return { valid: true, value: false };
    }
    return undefined;
  }

  if (question.type === 'integer') {
    if (/^-?\d+$/.test(trimmed)) {
      const parsed = Number.parseInt(trimmed, 10);
      return { valid: isFieldAnswerValid(question, parsed), value: parsed };
    }
    return undefined;
  }

  if (question.type === 'enum') {
    const choices = (question.constraint ?? '').split('|').map((c) => c.trim()).filter(Boolean);
    const match = choices.find((c) => normalizePlaceKey(c) === normalizePlaceKey(trimmed));
    if (match) return { valid: true, value: match };
  }

  return undefined;
}

const INABILITY_RE =
  /\b(?:i\s+don'?t\s+know|don'?t\s+know|dont\s+know|not\s+sure|no\s+idea|can'?t\s+(?:say|tell|check|remember|provide)|unable\s+to|cannot\s+(?:say|tell|provide)|skip(?:\s+this|\s+it)?|pass|leave\s+it|none\s+of\s+these|prefer\s+not)\b|(?:नहीं\s*पता|पता\s*नहीं|मालूम\s*नहीं|याद\s*नहीं|बता\s*नहीं\s*सकता|छोड़ें|छोड़ो|स्किप|माहित\s*नाही|माहीत\s*नाही|सांगता\s*येत\s*नाही|पुढे\s*जा|सोडा)/iu;

const COMPLETION_QUERY_RE =
  /\b(?:all\s+done|are\s+we\s+done|anything\s+else|any\s+(?:more|other)\s+q(?:u)?e?stions?|more\s+q(?:u)?e?stions?|q(?:u)?e?stions?\s+left|is\s+that\s+all|that\s+all|ready\s+to\s+submit|done\s+asking)\b|(?:और\s*कोई\s*सवाल|सब\s*हो\s*गया|अजून\s*काही\s*प्रश्न|सर्व\s*झाले\s*का)/iu;

const DELEGATES_CHOICE_RE =
  /\b(?:you\s+(?:choose|pick|decide|select)|pick\s+(?:the\s+)?(?:closest|best|nearest|one|any|generic|it)|choose\s+(?:the\s+)?(?:closest|best|nearest|one|any|generic|automatically)|select\s+(?:it|one|automatically)|by\s+yourself|on\s+your\s+own|closest\s+(?:one|category|match)|best\s+fit|generic\s+(?:one|category)|auto[- ]?(?:select|pick)|whatever\s+fits|any\s+category|up\s+to\s+you)\b|(?:तुम\s*चुनो|आप\s*चुनें|निकटतम|सबसे\s*करीबी|कोई\s*भी|तुम्ही\s*निवडा|जवळचा|कोणताही)/iu;

const SIMPLE_AFFIRMATIVE_RE =
  /^(?:yes|yeah|yep|ok|okay|sure|fine|go\s+ahead|proceed|हाँ|हां|ठीक\s*है|होय|चालेल)[!.\s]*$/iu;

const URGENCY_RE =
  /\b(?:urgent(?:ly)?|emergency|immediately|critical|life[- ]?threatening|danger(?:ous)?|hazard|sparking|flooding|severe|high\s+priority|low\s+priority|minor|routine)\b|(?:तुरंत|अत्यावश्यक|आपात|खतरा|गंभीर|सामान्य|तात्काळ|तातडीचे|धोकादायक)/iu;

const GREETING_RE =
  /^(?:hi|hello|hey|namaskar|namah?a?ste|good\s+(?:morning|afternoon|evening)|thanks|thank\s+you|ok|okay|नमस्कार|नमस्ते|धन्यवाद|हाय|हॅलो)[!.\s]*$/iu;

const MAX_NON_QUESTION_ATTEMPTS = 2;
const MAX_TOTAL_ATTEMPTS = 3;

export function analyzeTurnSignals(text: string): TurnSignals {
  const trimmed = text.trim();
  return {
    asksQuestion: QUESTION_RE.test(trimmed),
    isCompletionQuery: COMPLETION_QUERY_RE.test(trimmed),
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
  strictScopeToLastAsked?: boolean;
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
    strictScopeToLastAsked = false,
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
    rawCannotProvide.filter((id) =>
      askableFieldIds.includes(id) && (!strictScopeToLastAsked || id === lastAskedField),
    ),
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

export function classifyTurnIntent(params: {
  signals: TurnSignals;
  lastAskedField?: string;
  activeSlotFilled: boolean;
  activeSlotInvalid: boolean;
  otherSlotsFilled: boolean;
}): TurnIntent {
  const { signals, lastAskedField, activeSlotFilled, activeSlotInvalid, otherSlotsFilled } = params;
  if (signals.isGreetingOrChitchat || signals.isCompletionQuery) return 'meta_chitchat';
  if (signals.asksQuestion && !activeSlotFilled && !activeSlotInvalid) return 'question';
  if (signals.delegatesChoice && (!lastAskedField || lastAskedField === 'category')) return 'delegate_choice';
  if (signals.expressesInability && lastAskedField && !activeSlotFilled && !activeSlotInvalid) {
    return 'decline_current';
  }
  if (activeSlotFilled || activeSlotInvalid) return 'answer';
  if (otherSlotsFilled) return 'new_info';
  return lastAskedField ? 'answer' : 'new_info';
}

export function buildFieldSlots(params: {
  hasDescription: boolean;
  hasCategory: boolean;
  hasLocality: boolean;
  hasLandmark: boolean;
  priorityConfirmed: boolean;
  collectOptionalDetails: boolean;
  policyQuestions: PolicyQuestionItem[];
  missingPolicyIds: string[];
  invalidPolicyIds: string[];
  invalidAttempts: InvalidFieldAttempt[];
  priorSkippedOrDeferred: Set<string>;
  priorAttempts: Record<string, number>;
}): FieldSlot[] {
  const {
    hasDescription,
    hasCategory,
    hasLocality,
    hasLandmark,
    priorityConfirmed,
    collectOptionalDetails,
    policyQuestions,
    missingPolicyIds,
    invalidPolicyIds,
    invalidAttempts,
    priorSkippedOrDeferred,
    priorAttempts,
  } = params;

  const invalidSet = new Set([
    ...invalidPolicyIds,
    ...invalidAttempts.map((item) => item.field.field_id),
  ]);
  const missingSet = new Set(missingPolicyIds);

  const statusFor = (id: string, importance: FieldImportance, filled: boolean): FieldStatus => {
    if (filled) return 'filled';
    if (invalidSet.has(id)) return 'invalid';
    if (priorSkippedOrDeferred.has(id)) {
      return importance === 'optional' ? 'skipped' : 'deferred';
    }
    return 'empty';
  };

  const slots: FieldSlot[] = [
    {
      id: 'description',
      importance: 'required',
      prompt: 'Describe the civic issue',
      type: 'text',
      constraint: '',
      status: statusFor('description', 'required', hasDescription),
      answerAttempts: priorAttempts.description ?? 0,
    },
    {
      id: 'category',
      importance: 'required',
      prompt: 'Select the issue category',
      type: 'text',
      constraint: '',
      status: statusFor('category', 'required', hasCategory),
      answerAttempts: priorAttempts.category ?? 0,
    },
    {
      id: 'locality',
      importance: 'required',
      prompt: 'Which neighborhood or locality is affected?',
      type: 'text',
      constraint: '',
      status: statusFor('locality', 'required', hasLocality),
      answerAttempts: priorAttempts.locality ?? 0,
    },
  ];

  const seen = new Set(slots.map((s) => s.id));
  if (hasCategory) {
    for (const q of policyQuestions) {
      if (seen.has(q.field_id)) continue;
      seen.add(q.field_id);
      const isFilled = !missingSet.has(q.field_id) && !invalidSet.has(q.field_id);
      slots.push({
        id: q.field_id,
        importance: 'policy_required',
        prompt: q.prompt,
        type: q.type,
        constraint: q.constraint,
        status: statusFor(q.field_id, 'policy_required', isFilled),
        answerAttempts: priorAttempts[q.field_id] ?? 0,
      });
    }

    if (collectOptionalDetails) {
      if (!seen.has('landmark')) {
        slots.push({
          id: 'landmark',
          importance: 'optional',
          prompt: 'Nearest public landmark',
          type: 'text',
          constraint: '',
          status: statusFor('landmark', 'optional', hasLandmark),
          answerAttempts: priorAttempts.landmark ?? 0,
        });
      }
      if (!seen.has('priority')) {
        slots.push({
          id: 'priority',
          importance: 'optional',
          prompt: 'How urgent is this issue?',
          type: 'enum',
          constraint: 'LOW|MEDIUM|HIGH|CRITICAL',
          status: statusFor('priority', 'optional', priorityConfirmed),
          answerAttempts: priorAttempts.priority ?? 0,
        });
      }
    }
  }

  return slots;
}

export function applySlotTransition(params: {
  slots: FieldSlot[];
  lastAskedField?: string;
  turnIntent: TurnIntent;
  newlyFilledFields: Set<string>;
  explicitlyDeclinedFields: Set<string>;
}): {
  slots: FieldSlot[];
  newlyDeferredOrSkipped: Set<string>;
} {
  const { slots, lastAskedField, turnIntent, newlyFilledFields, explicitlyDeclinedFields } = params;
  const newlyDeferredOrSkipped = new Set<string>();

  const nextSlots = slots.map((slot) => {
    const updated: FieldSlot = { ...slot };
    if (newlyFilledFields.has(slot.id)) {
      updated.status = 'filled';
      return updated;
    }

    // Only decline/defer the active slot (never unasked required fields from LLM output).
    const isDeclinedActive =
      slot.id === lastAskedField
      && (turnIntent === 'decline_current' || explicitlyDeclinedFields.has(slot.id))
      && updated.status !== 'filled'
      && updated.status !== 'invalid';

    if (isDeclinedActive) {
      const targetStatus: FieldStatus = slot.importance === 'optional' ? 'skipped' : 'deferred';
      if (updated.status !== targetStatus) {
        updated.status = targetStatus;
        newlyDeferredOrSkipped.add(slot.id);
      }
      return updated;
    }

    // Count an attempt ONLY when the citizen actually tried to answer the active slot
    // (never on greetings, completion checks, clarifying questions, or unrelated new info).
    if (
      slot.id === lastAskedField
      && (turnIntent === 'answer' || updated.status === 'invalid')
      && updated.status !== 'filled'
      && updated.status !== 'skipped'
      && updated.status !== 'deferred'
    ) {
      updated.answerAttempts += 1;
      // Allow an extra attempt when the citizen submitted a value that failed a constraint
      // so we always surface the allowed range/choices before deferring.
      const baseLimit = slot.importance === 'optional' ? 1 : MAX_NON_QUESTION_ATTEMPTS;
      const limit = updated.status === 'invalid' ? baseLimit + 1 : baseLimit;
      if (updated.answerAttempts >= limit) {
        updated.status = slot.importance === 'optional' ? 'skipped' : 'deferred';
        newlyDeferredOrSkipped.add(slot.id);
      }
    }

    return updated;
  });

  return { slots: nextSlots, newlyDeferredOrSkipped };
}

export function selectNextSlot(
  slots: FieldSlot[],
  multiIssueDetected: boolean,
): FieldSlot | null {
  if (multiIssueDetected) return null;
  const invalid = slots.find((s) => s.status === 'invalid');
  if (invalid) return invalid;
  const emptyRequired = slots.find((s) => s.importance === 'required' && s.status === 'empty');
  if (emptyRequired) return emptyRequired;
  const emptyPolicy = slots.find((s) => s.importance === 'policy_required' && s.status === 'empty');
  if (emptyPolicy) return emptyPolicy;
  const emptyOptional = slots.find((s) => s.importance === 'optional' && s.status === 'empty');
  if (emptyOptional) return emptyOptional;
  return null;
}

export function computeDraftReadiness(slots: FieldSlot[]): DraftReadiness {
  if (slots.some((s) => s.status === 'invalid' || s.status === 'empty')) {
    return 'collecting';
  }
  if (slots.some((s) => s.importance !== 'optional' && s.status === 'deferred')) {
    return 'needs_manual_completion';
  }
  return 'ready_to_submit';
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

export function describeFieldLabel(
  fieldId: string,
  policyQuestions: PolicyQuestionItem[],
  lang: ChatLanguage,
): string {
  const q = policyQuestions.find((item) => item.field_id === fieldId);
  if (q) return q.prompt.toLowerCase();
  const labels: Record<string, Record<ChatLanguage, string>> = {
    description: { en: 'issue description', hi: 'समस्या का विवरण', mr: 'समस्येचे वर्णन' },
    category: { en: 'category', hi: 'श्रेणी', mr: 'श्रेणी' },
    taluka: { en: 'taluka', hi: 'तालुका', mr: 'तालुका' },
    locality: { en: 'locality', hi: 'क्षेत्र / मोहल्ला', mr: 'परिसर / वस्ती' },
    landmark: { en: 'nearest public landmark', hi: 'निकटतम सार्वजनिक स्थल', mr: 'जवळचे सार्वजनिक ठिकाण' },
    priority: { en: 'urgency level', hi: 'प्राथमिकता स्तर', mr: 'तातडीचा स्तर' },
  };
  return labels[fieldId]?.[lang] ?? fieldId.replace(/_/g, ' ');
}

export function countRemainingFields(params: {
  hasDescription: boolean;
  hasCategory: boolean;
  hasLocality: boolean;
  hasLandmark: boolean;
  priorityConfirmed: boolean;
  collectOptionalDetails: boolean;
  policyQuestions: PolicyQuestionItem[];
  missingPolicyIds: string[];
  invalidPolicyIds: string[];
  skippedFields: Set<string>;
}): number {
  const {
    hasDescription,
    hasCategory,
    hasLocality,
    hasLandmark,
    priorityConfirmed,
    collectOptionalDetails,
    policyQuestions,
    missingPolicyIds,
    invalidPolicyIds,
    skippedFields,
  } = params;
  const remaining = new Set<string>();
  if (!hasDescription && !skippedFields.has('description')) remaining.add('description');
  if (!hasCategory && !skippedFields.has('category')) remaining.add('category');
  if (!hasLocality && !skippedFields.has('locality')) remaining.add('locality');
  if (hasCategory) {
    for (const id of [...missingPolicyIds, ...invalidPolicyIds]) {
      if (!skippedFields.has(id)) remaining.add(id);
    }
    if (collectOptionalDetails) {
      if (!hasLandmark && !skippedFields.has('landmark')) remaining.add('landmark');
      if (!priorityConfirmed && !skippedFields.has('priority')) remaining.add('priority');
    }
  }
  return remaining.size;
}

export function buildDeterministicReply(params: {
  lang: ChatLanguage;
  multiIssueDetected: boolean;
  effectiveDescription: string;
  subcategory?: string;
  department?: string;
  defaultPriority?: PriorityLevel;
  suggestedCategories?: CategoryOptionLite[];
  sampleLocalities?: string[];
  currentTaluka?: string;
  currentLocality?: string;
  currentLandmark?: string;
  policyQuestions?: PolicyQuestionItem[];
  categoryAutoSelected?: boolean;
  isFirstTurn?: boolean;
  isGreeting?: boolean;
  isCompletionQuery?: boolean;
  remainingCount?: number;
  newlySkippedFields?: Set<string>;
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
    department,
    defaultPriority,
    suggestedCategories = [],
    sampleLocalities = [],
    currentTaluka,
    currentLocality,
    currentLandmark,
    policyQuestions = [],
    categoryAutoSelected = false,
    isFirstTurn = false,
    isGreeting = false,
    isCompletionQuery = false,
    remainingCount = 0,
    newlySkippedFields = new Set<string>(),
    nextTargetField,
    nextQuestionItem,
    invalidAttempt,
    skippedFields,
    gaveUpCoreFields,
  } = params;

  const prefixes: string[] = [];

  if (isFirstTurn && isGreeting && !effectiveDescription) {
    prefixes.push({
      en: 'Namaste! I am Lok Sahay, your Nanded district grievance intake assistant.',
      hi: 'नमस्ते! मैं लोक सहाय हूँ, नांदेड़ जिले की शिकायत दर्ज करने में आपकी सहायता करता हूँ।',
      mr: 'नमस्कार! मी लोक सहाय आहे, नांदेड जिल्ह्यातील तक्रार नोंदवण्यासाठी तुमचा सहाय्यक.',
    }[lang]);
  }

  if (isCompletionQuery) {
    if (remainingCount > 0 || nextTargetField) {
      const count = Math.max(1, remainingCount);
      const nextIsRequired = isRequiredCoreField(nextTargetField);
      prefixes.push(
        nextIsRequired
          ? {
              en: `Yes — I still have ${count} question${count === 1 ? '' : 's'} left (the next one is required to submit).`,
              hi: `हाँ — अभी ${count} प्रश्न शेष ${count === 1 ? 'है' : 'हैं'} (अगला विवरण सबमिट करने के लिए आवश्यक है)।`,
              mr: `होय — अजून ${count} प्रश्न बाकी ${count === 1 ? 'आहे' : 'आहेत'} (पुढील तपशील सबमिट करण्यासाठी आवश्यक आहे).`,
            }[lang]
          : {
              en: `Yes — I still have ${count} question${count === 1 ? '' : 's'} left (you can answer or say "skip").`,
              hi: `हाँ — अभी ${count} प्रश्न शेष ${count === 1 ? 'है' : 'हैं'} (आप उत्तर दे सकते हैं या "छोड़ें" कह सकते हैं)।`,
              mr: `होय — अजून ${count} प्रश्न बाकी ${count === 1 ? 'आहे' : 'आहेत'} (तुम्ही उत्तर देऊ शकता किंवा "सोडा" म्हणू शकता).`,
            }[lang],
      );
    } else if (gaveUpCoreFields) {
      const missingCore = ['description', 'category', 'locality']
        .filter((f) => skippedFields.has(f))
        .map((f) => describeFieldLabel(f, policyQuestions, lang))
        .join(', ');
      prefixes.push({
        en: `No more questions in chat — please still complete ${missingCore} in the Grievance Draft Details panel before submitting.`,
        hi: `चैट में अब कोई प्रश्न शेष नहीं है — कृपया सबमिट करने से पहले ड्राफ्ट विवरण में ${missingCore} चुनें।`,
        mr: `चॅटमध्ये आता कोणतेही प्रश्न बाकी नाहीत — कृपया सबमिट करण्यापूर्वी मसुदा तपशीलात ${missingCore} निवडा.`,
      }[lang]);
    } else {
      prefixes.push({
        en: 'No — all details are collected and ready to review below.',
        hi: 'नहीं — सभी विवरण पूरे हो चुके हैं और नीचे समीक्षा के लिए तैयार हैं।',
        mr: 'नाही — सर्व तपशील पूर्ण झाले आहेत आणि खाली तपासण्यासाठी तयार आहेत.',
      }[lang]);
    }
  }

  if (newlySkippedFields.size > 0) {
    const skippedList = Array.from(newlySkippedFields);
    const skippedRequired = skippedList.filter((id) => isRequiredCoreField(id));
    const skippedOptional = skippedList.filter((id) => !isRequiredCoreField(id));
    if (skippedRequired.length > 0) {
      const labels = skippedRequired.map((id) => describeFieldLabel(id, policyQuestions, lang)).join(', ');
      prefixes.push({
        en: `Okay, I skipped ${labels} for now — I won't keep asking here, but please complete it in the Draft Details panel before submitting since it is required.`,
        hi: `ठीक है, मैंने अभी के लिए ${labels} छोड़ दिया है — मैं दोबारा नहीं पूछूँगा, लेकिन यह आवश्यक है इसलिए सबमिट करने से पहले कृपया ड्राफ्ट विवरण में इसे चुनें।`,
        mr: `ठीक आहे, मी सध्या ${labels} वगळले आहे — मी पुन्हा विचारणार नाही, पण हे आवश्यक असल्यामुळे सबमिट करण्यापूर्वी कृपया मसुदा तपशीलात ते निवडा.`,
      }[lang]);
    }
    if (skippedOptional.length > 0) {
      const labels = skippedOptional.map((id) => describeFieldLabel(id, policyQuestions, lang)).join(', ');
      prefixes.push({
        en: `Okay, I skipped ${labels} and won't ask for it again.`,
        hi: `ठीक है, मैंने ${labels} छोड़ दिया है और दोबारा नहीं पूछूँगा।`,
        mr: `ठीक आहे, मी ${labels} वगळले आहे आणि पुन्हा विचारणार नाही.`,
      }[lang]);
    }
  }

  if (categoryAutoSelected && subcategory) {
    const deptNote = department ? ` (${department})` : '';
    prefixes.push({
      en: `I selected the closest available category: ${subcategory}${deptNote}, and flagged it for staff review — you can change it anytime in the Draft Details card.`,
      hi: `मैंने निकटतम उपलब्ध श्रेणी चुन ली है: ${subcategory}${deptNote}, और इसे अधिकारी समीक्षा के लिए चिह्नित किया है — आप इसे ड्राफ्ट कार्ड में कभी भी बदल सकते हैं।`,
      mr: `मी जवळची उपलब्ध श्रेणी निवडली आहे: ${subcategory}${deptNote}, आणि अधिकारी तपासणीसाठी चिन्हांकित केले आहे — तुम्ही मसुदा कार्डमध्ये ती कधीही बदलू शकता.`,
    }[lang]);
  }

  let body: string;

  if (multiIssueDetected) {
    body = {
      en: 'This new draft mentions more than one unrelated issue. Which issue should this draft focus on?',
      hi: 'इस नए मसौदे में एक से अधिक अलग-अलग समस्याएँ हैं। यह मसौदा किस समस्या पर केंद्रित होना चाहिए?',
      mr: 'या नवीन मसुद्यात एकापेक्षा जास्त वेगवेगळ्या समस्या आहेत. हा मसुदा कोणत्या समस्येवर केंद्रित असावा?',
    }[lang];
  } else if (invalidAttempt && nextQuestionItem && invalidAttempt.field.field_id === nextQuestionItem.field_id) {
    const hint = formatConstraintHint(nextQuestionItem, lang);
    body = {
      en: `For "${nextQuestionItem.prompt}", please provide a valid answer (${hint}), or say "skip" if you are unsure.`,
      hi: `"${nextQuestionItem.prompt}" के लिए कृपया सही उत्तर दें (${hint}), या यदि पता न हो तो "छोड़ें" कहें।`,
      mr: `"${nextQuestionItem.prompt}" साठी कृपया वैध उत्तर द्या (${hint}), किंवा माहित नसल्यास "सोडा" म्हणा.`,
    }[lang];
  } else if (nextTargetField === 'description' || (!effectiveDescription && !skippedFields.has('description'))) {
    body = isGreeting
      ? {
          en: 'Please describe the civic issue you are facing and where it is located so I can start your draft.',
          hi: 'कृपया अपनी नागरिक समस्या और उसका स्थान बताएँ ताकि मैं आपका मसौदा शुरू कर सकूँ।',
          mr: 'कृपया तुमची नागरी समस्या आणि ठिकाण सांगा जेणेकरून मी तुमचा मसुदा सुरू करू शकेन.',
        }[lang]
      : {
          en: 'I can help start a new grievance draft. Please describe the civic issue and the affected area.',
          hi: 'मैं नई शिकायत का मसौदा शुरू करने में मदद कर सकता हूँ। कृपया नागरिक समस्या और प्रभावित क्षेत्र बताएँ।',
          mr: 'मी नवीन तक्रारीचा मसुदा सुरू करण्यात मदत करू शकतो. कृपया नागरी समस्या आणि प्रभावित क्षेत्र सांगा.',
        }[lang];
  } else if (nextTargetField === 'category' || (!subcategory && !skippedFields.has('category'))) {
    if (suggestedCategories.length > 0) {
      const options = suggestedCategories.slice(0, 3).map((c) => `${c.subcategory} (${c.id})`).join(', ');
      body = {
        en: `I could not find an exact category for this wording. Closest options in the active policy are: ${options}. Reply with one of them, or say "skip" and I'll pick the closest routine category.`,
        hi: `इस विवरण के लिए सटीक श्रेणी नहीं मिली। सक्रिय नीति में निकटतम विकल्प हैं: ${options}। इनमें से कोई एक चुनें, या "छोड़ें" कहें तो मैं निकटतम सामान्य श्रेणी चुन लूँगा।`,
        mr: `या वर्णनासाठी अचूक श्रेणी सापडली नाही. सक्रिय धोरणातील जवळचे पर्याय आहेत: ${options}. यापैकी एक निवडा, किंवा "सोडा" म्हणा म्हणजे मी जवळची सामान्य श्रेणी निवडीन.`,
      }[lang];
    } else {
      body = {
        en: 'I have started a new draft, but could not identify the main service. Please clarify the main cause of the incident.',
        hi: 'मैंने नया मसौदा शुरू किया है, लेकिन मुख्य सेवा की पहचान नहीं हो सकी। कृपया घटना का मुख्य कारण स्पष्ट करें।',
        mr: 'मी नवीन मसुदा सुरू केला आहे, पण मुख्य सेवेची ओळख पटली नाही. कृपया घटनेचे मुख्य कारण स्पष्ट करा.',
      }[lang];
    }
  } else if (nextTargetField === 'locality' || (!currentLocality && !skippedFields.has('locality'))) {
    if (sampleLocalities.length > 0) {
      const examples = sampleLocalities.slice(0, 5).join(', ');
      const area = currentTaluka || 'Nanded';
      body = {
        en: `Which neighborhood or locality in ${area} is affected (for example: ${examples})? This is required to route your complaint — please share only the area name.`,
        hi: `${area} में कौन-सा मोहल्ला या क्षेत्र प्रभावित है (उदाहरण: ${examples})? शिकायत भेजने के लिए यह आवश्यक है — कृपया केवल क्षेत्र का नाम बताएँ।`,
        mr: `${area} मधील कोणता परिसर किंवा वस्ती प्रभावित आहे (उदाहरण: ${examples})? तक्रार पाठवण्यासाठी हे आवश्यक आहे — कृपया फक्त परिसराचे नाव सांगा.`,
      }[lang];
    } else {
      body = {
        en: 'I have started a new draft. Which neighborhood or locality is affected? This is required to route your complaint — please share only the area name.',
        hi: 'मैंने नया मसौदा शुरू किया है। कौन-सा मोहल्ला या क्षेत्र प्रभावित है? शिकायत भेजने के लिए यह आवश्यक है — कृपया केवल क्षेत्र का नाम बताएँ।',
        mr: 'मी नवीन मसुदा सुरू केला आहे. कोणता परिसर किंवा वस्ती प्रभावित आहे? तक्रार पाठवण्यासाठी हे आवश्यक आहे — कृपया फक्त परिसराचे नाव सांगा.',
      }[lang];
    }
  } else if (nextTargetField === 'landmark') {
    body = {
      en: 'To help the field team locate the spot, what is the nearest public landmark (such as a hospital, school, or bus stop)? You can say "skip" if you are unsure.',
      hi: 'टीम को स्थान ढूंढने में मदद के लिए सबसे पास का सार्वजनिक स्थल (जैसे अस्पताल, स्कूल या बस स्टॉप) बताएं। पता न हो तो "छोड़ें" कहें।',
      mr: 'अधिकाऱ्यांना ठिकाण शोधण्यासाठी जवळचे सार्वजनिक ठिकाण (जसे रुग्णालय, शाळा किंवा बस थांबा) सांगा. माहित नसल्यास "सोडा" म्हणा.',
    }[lang];
  } else if (nextTargetField === 'priority') {
    const minNote = defaultPriority
      ? {
          en: ` (policy minimum is ${defaultPriority})`,
          hi: ` (नीति की न्यूनतम प्राथमिकता ${defaultPriority} है)`,
          mr: ` (धोरणानुसार किमान प्राथमिकता ${defaultPriority} आहे)`,
        }[lang]
      : '';
    body = {
      en: `How urgent is this issue — Low, Medium, High, or Critical${minNote}? You can say "skip" to keep the default.`,
      hi: `यह समस्या कितनी अत्यावश्यक है — Low, Medium, High या Critical${minNote}? डिफ़ॉल्ट रखने के लिए "छोड़ें" कहें।`,
      mr: `ही समस्या किती तातडीची आहे — Low, Medium, High की Critical${minNote}? डीफॉल्ट ठेवण्यासाठी "सोडा" म्हणा.`,
    }[lang];
  } else if (nextQuestionItem) {
    const hint = formatConstraintHint(nextQuestionItem, lang);
    const suffix = hint ? ` (${hint})` : '';
    body = {
      en: `${nextQuestionItem.prompt}${suffix} — or let me know if you don't know so we can skip it.`,
      hi: `${nextQuestionItem.prompt}${suffix} — यदि जानकारी उपलब्ध न हो तो आप "नहीं पता" कह सकते हैं।`,
      mr: `${nextQuestionItem.prompt}${suffix} — माहिती उपलब्ध नसल्यास "माहित नाही" असे सांगू शकता.`,
    }[lang];
  } else if (gaveUpCoreFields) {
    const missingCore = ['description', 'category', 'locality']
      .filter((f) => skippedFields.has(f))
      .map((f) => describeFieldLabel(f, policyQuestions, lang))
      .join(', ');
    body = {
      en: `No problem — I have saved everything you shared in the Grievance Draft Details panel. Please complete ${missingCore} manually in the draft card (or use "Detect Location Automatically") before submitting.`,
      hi: `कोई बात नहीं — आपने जो जानकारी दी है वह नीचे ड्राफ्ट विवरण में सहेजी गई है। सबमिट करने से पहले कृपया ड्राफ्ट कार्ड में ${missingCore} स्वयं चुनें।`,
      mr: `हरकत नाही — तुम्ही दिलेली माहिती मसुदा तपशील पॅनेलमध्ये जतन केली आहे. सबमिट करण्यापूर्वी कृपया मसुदा कार्डमध्ये ${missingCore} स्वतः निवडा.`,
    }[lang];
  } else if (skippedFields.size > 0 && subcategory && currentLocality && currentTaluka) {
    body = {
      en: `Your new draft for ${subcategory} in ${currentLocality}, ${currentTaluka}${currentLandmark ? ` (near ${currentLandmark})` : ''} is ready to review below. You can still add any skipped details in the Draft Card or Tracker later and submit when ready.`,
      hi: `${currentTaluka} के ${currentLocality}${currentLandmark ? ` (${currentLandmark} के पास)` : ''} में ${subcategory} के लिए आपका नया मसौदा नीचे समीक्षा के लिए तैयार है। आप छोड़े गए विवरण ड्राफ्ट कार्ड या ट्रैकर में बाद में जोड़ सकते हैं और अभी सबमिट कर सकते हैं।`,
      mr: `${currentTaluka} मधील ${currentLocality}${currentLandmark ? ` (${currentLandmark} जवळ)` : ''} येथील ${subcategory} साठीचा तुमचा नवीन मसुदा खाली तपासण्यासाठी तयार आहे. तुम्ही वगळलेले तपशील नंतर मसुदा कार्ड किंवा ट्रॅकरमध्ये जोडू शकता आणि आता सबमिट करू शकता.`,
    }[lang];
  } else {
    body = {
      en: `Your new draft for ${subcategory} in ${currentLocality}, ${currentTaluka}${currentLandmark ? ` (near ${currentLandmark})` : ''} is ready to review below.`,
      hi: `${currentTaluka} के ${currentLocality}${currentLandmark ? ` (${currentLandmark} के पास)` : ''} में ${subcategory} के लिए आपका नया मसौदा नीचे समीक्षा के लिए तैयार है।`,
      mr: `${currentTaluka} मधील ${currentLocality}${currentLandmark ? ` (${currentLandmark} जवळ)` : ''} येथील ${subcategory} साठीचा तुमचा नवीन मसुदा खाली तपासण्यासाठी तयार आहे.`,
    }[lang];
  }

  return isCompletionQuery && !nextTargetField && prefixes.length > 0
    ? prefixes.join(' ')
    : [...prefixes, body].join(' ');
}
