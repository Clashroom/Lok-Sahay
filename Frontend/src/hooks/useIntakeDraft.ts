import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Language } from '../context/AppContext';
import { INTAKE_FEATURE_FLAGS, type QuickDemoScenario } from '../config/intakeConfig';
import {
  getCategories,
  getCategoryById,
  getLocalitiesByTaluka,
  getTalukas,
} from '../services/dataRepo';
import {
  clearDraft,
  loadDraft,
  saveDraft,
  type UrgencyLevel,
} from '../services/grievanceStore';
import type { CategoryMasterRow, PriorityLevel } from '../types/domain';

export type IntakeMode = 'chat' | 'form';

export interface IntakeChatMessage {
  id: string;
  sender: 'assistant' | 'citizen';
  text: string;
  hadPiiMasked?: boolean;
  timestamp: string;
  detectedLang?: Language;
}

export interface IntakeDraftState {
  mode: IntakeMode;
  description: string;
  taluka: string;
  locality: string;
  landmark: string;
  categoryId: string;
  priority: PriorityLevel;
  anonymous: boolean;
  attachmentNames: string[];
  contactPhone: string;
  otpVerified: boolean;
  isConfirmed: boolean;
  detectedLanguage: Language;
  chatMessages: IntakeChatMessage[];
}

const V2_DRAFT_STORAGE_KEY = 'loksahay_intake_draft_v2';

const CATEGORY_KEYWORDS: Array<{ categoryId: string; keywords: string[] }> = [
  { categoryId: 'C003', keywords: ['pipe', 'pipeline', 'leak', 'leakage', 'burst', 'पाईप', 'पाईपलाईन', 'गळती', 'पाइपलाइन'] },
  { categoryId: 'C005', keywords: ['dirty water', 'contaminated', 'muddy water', 'smell', 'water quality', 'गंदा पानी', 'दूषित'] },
  { categoryId: 'C004', keywords: ['no water', 'water supply', 'low pressure', 'tap', 'पानी', 'पाणी', 'नळ'] },
  { categoryId: 'C001', keywords: ['pothole', 'potholes', 'road', 'asphalt', 'highway', 'सड़क', 'गड्ढे', 'रस्ते', 'खड्डे'] },
  { categoryId: 'C002', keywords: ['footpath', 'sidewalk', 'pavement', 'पदपथ'] },
  { categoryId: 'C008', keywords: ['drain', 'drainage', 'sewage', 'sewer', 'overflow', 'culvert', 'नाली', 'गटार', 'सांडपाणी'] },
  { categoryId: 'C006', keywords: ['garbage', 'waste', 'trash', 'bin', 'collection', 'कचरा'] },
  { categoryId: 'C007', keywords: ['dump', 'dumping', 'litter', 'open dumping'] },
  { categoryId: 'C010', keywords: ['exposed wire', 'live wire', 'electric shock', 'sparking', 'cable', 'तार', 'करंट', 'शॉक'] },
  { categoryId: 'C009', keywords: ['streetlight', 'street light', 'lamp', 'pole', 'dark', 'पथदिवे', 'लाइट'] },
  { categoryId: 'C017', keywords: ['women', 'harassment', 'eve teasing', 'stalk', 'safety', 'छळ', 'महिला', 'उत्पीड़न'] },
  { categoryId: 'C018', keywords: ['child', 'minor', 'school safety', 'बाल', 'मुल'] },
  { categoryId: 'C026', keywords: ['threat', 'violence', 'assault', 'police', 'danger', 'धमकी', 'सुरक्षा'] },
  { categoryId: 'C030', keywords: ['confidential', 'hiv', 'reproductive', 'medical privacy', 'गोपनीय'] },
  { categoryId: 'C012', keywords: ['dengue', 'mosquito', 'fogging', 'stagnant', 'sanitation', 'मच्छर', 'फॉगिंग', 'डेंग्यू'] },
  { categoryId: 'C011', keywords: ['hospital', 'clinic', 'phc', 'medicine', 'doctor', 'अस्पताल', 'दवाखाना'] },
  { categoryId: 'C027', keywords: ['flood', 'flooding', 'storm', 'fallen tree', 'पूर', 'बाढ़'] },
  { categoryId: 'C025', keywords: ['ration', 'pds', 'fair price', 'रेशन', 'राशन'] },
  { categoryId: 'C020', keywords: ['school', 'classroom', 'teacher', 'शाळा', 'स्कूल'] },
  { categoryId: 'C021', keywords: ['bus', 'transport', 'bus stop', 'बस'] },
  { categoryId: 'C013', keywords: ['certificate', 'caste', 'income', 'domicile', 'दाखला', 'प्रमाणपत्र'] },
  { categoryId: 'C014', keywords: ['land', '7/12', 'satbara', 'record', 'जमीन', 'सातबारा'] },
  { categoryId: 'C016', keywords: ['park', 'garden', 'encroach', 'अतिक्रमण', 'उद्यान'] },
];

export function priorityToUrgency(priority: PriorityLevel): UrgencyLevel {
  switch (priority) {
    case 'LOW':
      return 'Low';
    case 'HIGH':
      return 'High';
    case 'CRITICAL':
      return 'Critical';
    default:
      return 'Medium';
  }
}

export function urgencyToPriority(urgency: UrgencyLevel): PriorityLevel {
  switch (urgency) {
    case 'Low':
      return 'LOW';
    case 'High':
      return 'HIGH';
    case 'Critical':
      return 'CRITICAL';
    default:
      return 'MEDIUM';
  }
}

export function maskPiiInText(raw: string): { maskedText: string; hadPii: boolean } {
  let hadPii = false;
  let result = raw;

  // Mask 12-digit Aadhaar patterns (keep ending 4 digits only)
  result = result.replace(/\b(\d{4})[\s-]?(\d{4})[\s-]?(\d{4})\b/g, (_m, _a, _b, last4) => {
    hadPii = true;
    return `XXXX-XXXX-${last4}`;
  });

  // Mask 10-digit Indian mobile numbers (keep ending 4 digits only)
  result = result.replace(/(?:\+91[\s-]?)?\b[6-9]\d{5}(\d{4})\b/g, (_m, last4) => {
    hadPii = true;
    return `XXXXXX${last4}`;
  });

  // Mask email addresses
  result = result.replace(
    /\b([a-zA-Z0-9._%+-]{1,3})[a-zA-Z0-9._%+-]*@([a-zA-Z0-9.-]+\.[a-zA-Z]{2,})\b/g,
    (_m, prefix, domain) => {
      hadPii = true;
      return `${prefix}***@${domain}`;
    }
  );

  return { maskedText: result, hadPii };
}

export function extractLandmarkFromText(text: string, locality = ''): string | undefined {
  const explicitMatch = text.match(
    /(?:\b(?:nearby landmark(?: is)?|landmark(?: is)?|it['’]?s|it is|near|nearby|opposite|beside|next to|behind|outside|in front of|at)\s+(?:(?:at|near)\s+)?(?:the\s+)?|(?:जवळची खूण|जवळ|समोर|शेजारी|पास में|के पास|सामने)\s*)([^,.;!?]{2,100})/i,
  );
  const structuredMatch = text.match(
    /\b(?:sector|sec\.?|lane|galli|street|road|ward)\s*(?:no\.?\s*)?[A-Za-z0-9-]+(?:\s+(?:sector|sec\.?|lane|galli|street|road|ward)\s*(?:no\.?\s*)?[A-Za-z0-9-]+){0,3}/i,
  );
  let landmark = explicitMatch?.[1] ?? structuredMatch?.[0];
  if (!landmark) return undefined;

  landmark = landmark
    .split(/\b(?:because|there is|there are|the issue|water is|is leaking|has burst|started)\b/i)[0]
    .replace(/\b(?:which is|that is|where)\b.*$/i, '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[.!?]+$/, '');

  if (locality) {
    landmark = landmark.replace(new RegExp(locality.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'ig'), '').trim();
  }
  landmark = landmark.replace(/^(?:the|a|an)\s+/i, '').trim();
  return landmark.length >= 2 && landmark.length <= 100 ? landmark : undefined;
}

export function detectLanguageFromText(text: string, fallback: Language): Language {
  const hasDevanagari = /[\u0900-\u097F]/.test(text);
  if (!hasDevanagari) {
    return /[a-zA-Z]{3,}/.test(text) ? 'en' : fallback;
  }
  const marathiMarkers = ['आहे', 'आहेत', 'तक्रार', 'पाणी', 'प्रभाग', 'नाही', 'रस्ते', 'खड्डे', 'कृपया', 'माझी', 'मध्ये'];
  if (marathiMarkers.some((word) => text.includes(word))) {
    return 'mr';
  }
  const hindiMarkers = ['है', 'हैं', 'शिकायत', 'कृपया', 'सड़क', 'गड्ढे', 'मेरा', 'मेरी', 'में', 'नहीं'];
  if (hindiMarkers.some((word) => text.includes(word))) {
    return 'hi';
  }
  return fallback === 'en' ? 'mr' : fallback;
}

export function analyzeComplaintInput(
  text: string,
  categories: CategoryMasterRow[],
  talukas: string[],
  currentTaluka: string
): {
  categoryId?: string;
  taluka?: string;
  locality?: string;
  priority?: PriorityLevel;
  hasUrgencyCue: boolean;
} {
  const lower = text.toLowerCase();

  let matchedCatId: string | undefined;
  for (const rule of CATEGORY_KEYWORDS) {
    if (rule.keywords.some((kw) => lower.includes(kw.toLowerCase()) || text.includes(kw))) {
      matchedCatId = rule.categoryId;
      break;
    }
  }

  if (!matchedCatId) {
    const fallbackMatch = categories.find(
      (c) =>
        lower.includes(c.category.toLowerCase()) ||
        lower.includes(c.subcategory.toLowerCase())
    );
    if (fallbackMatch) {
      matchedCatId = fallbackMatch.category_id;
    }
  }

  let matchedTaluka: string | undefined;
  for (const t of talukas) {
    if (lower.includes(t.toLowerCase())) {
      matchedTaluka = t;
      break;
    }
  }

  let matchedLocality: string | undefined;
  const searchTalukas = matchedTaluka ? [matchedTaluka] : [currentTaluka, ...talukas];
  for (const tal of searchTalukas) {
    const locs = getLocalitiesByTaluka(tal);
    const found = locs.find((loc) => lower.includes(loc.toLowerCase()));
    if (found) {
      matchedLocality = found;
      matchedTaluka = tal;
      break;
    }
  }

  let detectedPriority: PriorityLevel | undefined;
  let hasUrgencyCue = false;
  if (/(urgent|emergency|critical|danger|hazard|immediate|तुरंत|तात्काळ|अत्यावश्यक|धोका)/.test(lower)) {
    detectedPriority = 'CRITICAL';
    hasUrgencyCue = true;
  } else if (/(days|week|ongoing|morning|today|since|दिवस|दिन|सकाळ|आज)/.test(lower)) {
    hasUrgencyCue = true;
  }

  if (!detectedPriority && matchedCatId) {
    const cat = getCategoryById(matchedCatId);
    if (cat) {
      detectedPriority = cat.default_priority;
    }
  }

  return {
    categoryId: matchedCatId,
    taluka: matchedTaluka,
    locality: matchedLocality,
    priority: detectedPriority,
    hasUrgencyCue,
  };
}

function buildDefaultState(initialLang: Language): IntakeDraftState {
  return {
    mode: 'chat',
    description: '',
    taluka: INTAKE_FEATURE_FLAGS.DEFAULT_TALUKA,
    locality: '',
    landmark: '',
    categoryId: '',
    priority: 'MEDIUM',
    anonymous: false,
    attachmentNames: [],
    contactPhone: '',
    otpVerified: false,
    isConfirmed: false,
    detectedLanguage: initialLang,
    chatMessages: [],
  };
}

function readInitialDraft(initialLang: Language): { state: IntakeDraftState; restored: boolean } {
  try {
    const rawV2 = localStorage.getItem(V2_DRAFT_STORAGE_KEY);
    if (rawV2) {
      const parsed = JSON.parse(rawV2) as Partial<IntakeDraftState>;
      const hasContent =
        Boolean(parsed.description?.trim()) ||
        Boolean(parsed.locality?.trim()) ||
        Boolean(parsed.landmark?.trim()) ||
        Boolean(parsed.categoryId) ||
        Boolean(parsed.anonymous) ||
        Boolean(parsed.attachmentNames && parsed.attachmentNames.length > 0) ||
        Boolean(parsed.chatMessages && parsed.chatMessages.length > 0);

      if (hasContent) {
        const base = buildDefaultState(initialLang);
        return {
          restored: true,
          state: {
            ...base,
            ...parsed,
            mode: parsed.mode === 'form' ? 'form' : 'chat',
            taluka: parsed.taluka || INTAKE_FEATURE_FLAGS.DEFAULT_TALUKA,
            attachmentNames: Array.isArray(parsed.attachmentNames) ? parsed.attachmentNames : [],
            chatMessages: Array.isArray(parsed.chatMessages) ? parsed.chatMessages : [],
            isConfirmed: false,
          },
        };
      }
    }
  } catch {
    // Ignore parse error and fall back to legacy draft
  }

  const legacy = loadDraft();
  if (legacy) {
    const hasLegacyContent =
      Boolean(legacy.description?.trim()) ||
      Boolean(legacy.ward?.trim()) ||
      Boolean(legacy.landmark?.trim()) ||
      Boolean(legacy.category) ||
      Boolean(legacy.anonymous) ||
      Boolean(legacy.attachmentNames && legacy.attachmentNames.length > 0);

    if (hasLegacyContent) {
      const base = buildDefaultState(initialLang);
      const validCat = legacy.category && getCategoryById(legacy.category) ? legacy.category : '';
      return {
        restored: true,
        state: {
          ...base,
          description: legacy.description ?? '',
          taluka: getTalukas().includes(legacy.district)
            ? legacy.district
            : INTAKE_FEATURE_FLAGS.DEFAULT_TALUKA,
          locality: legacy.ward ?? '',
          landmark: legacy.landmark ?? '',
          categoryId: validCat,
          priority: urgencyToPriority(legacy.urgency || 'Medium'),
          anonymous: Boolean(legacy.anonymous),
          attachmentNames: Array.isArray(legacy.attachmentNames) ? legacy.attachmentNames : [],
          detectedLanguage: legacy.language || initialLang,
        },
      };
    }
  }

  return { state: buildDefaultState(initialLang), restored: false };
}

export function useIntakeDraft(appLanguage: Language) {
  const categories = useMemo(() => getCategories(), []);
  const talukas = useMemo(() => getTalukas(), []);

  const [{ state: initialState, restored: initialRestored }] = useState(() =>
    readInitialDraft(appLanguage)
  );

  const [state, setState] = useState<IntakeDraftState>(initialState);
  const [draftRestored, setDraftRestored] = useState(initialRestored);
  const [showDraftSavedToast, setShowDraftSavedToast] = useState(false);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const localities = useMemo(
    () => getLocalitiesByTaluka(state.taluka || INTAKE_FEATURE_FLAGS.DEFAULT_TALUKA),
    [state.taluka]
  );

  const selectedCategory: CategoryMasterRow | undefined = useMemo(
    () => (state.categoryId ? getCategoryById(state.categoryId) : undefined),
    [state.categoryId]
  );

  const setMode = useCallback((mode: IntakeMode) => {
    setState((prev) => ({ ...prev, mode }));
  }, []);

  const setDescription = useCallback((description: string) => {
    setState((prev) => ({ ...prev, description }));
  }, []);

  const setTaluka = useCallback((taluka: string) => {
    const nextLocs = getLocalitiesByTaluka(taluka);
    setState((prev) => ({
      ...prev,
      taluka,
      locality: nextLocs.includes(prev.locality) ? prev.locality : '',
    }));
  }, []);

  const setLocality = useCallback((locality: string) => {
    setState((prev) => ({ ...prev, locality }));
  }, []);

  const setLandmark = useCallback((landmark: string) => {
    setState((prev) => ({ ...prev, landmark }));
  }, []);

  const selectCategory = useCallback((categoryId: string) => {
    const cat = categoryId ? getCategoryById(categoryId) : undefined;
    setState((prev) => ({
      ...prev,
      categoryId,
      priority: cat ? cat.default_priority : prev.priority,
    }));
  }, []);

  const setPriority = useCallback((priority: PriorityLevel) => {
    setState((prev) => ({ ...prev, priority }));
  }, []);

  const setAnonymous = useCallback((anonymous: boolean | ((prev: boolean) => boolean)) => {
    setState((prev) => ({
      ...prev,
      anonymous: typeof anonymous === 'function' ? anonymous(prev.anonymous) : anonymous,
    }));
  }, []);

  const setAttachmentNames = useCallback((next: string[] | ((prev: string[]) => string[])) => {
    setState((prev) => ({
      ...prev,
      attachmentNames: typeof next === 'function' ? next(prev.attachmentNames) : next,
    }));
  }, []);

  const setContactPhone = useCallback((contactPhone: string) => {
    setState((prev) => ({ ...prev, contactPhone, otpVerified: false }));
  }, []);

  const setOtpVerified = useCallback((otpVerified: boolean) => {
    setState((prev) => ({ ...prev, otpVerified }));
  }, []);

  const setIsConfirmed = useCallback((isConfirmed: boolean) => {
    setState((prev) => ({ ...prev, isConfirmed }));
  }, []);

  const setDetectedLanguage = useCallback((detectedLanguage: Language) => {
    setState((prev) => ({ ...prev, detectedLanguage }));
  }, []);

  const setChatMessages = useCallback(
    (next: IntakeChatMessage[] | ((prev: IntakeChatMessage[]) => IntakeChatMessage[])) => {
      setState((prev) => ({
        ...prev,
        chatMessages: typeof next === 'function' ? next(prev.chatMessages) : next,
      }));
    },
    []
  );

  const patchDraft = useCallback((patch: Partial<IntakeDraftState>) => {
    setState((prev) => ({ ...prev, ...patch }));
  }, []);

  const persistDraftNow = useCallback(
    (showToast = true) => {
      try {
        localStorage.setItem(V2_DRAFT_STORAGE_KEY, JSON.stringify(state));
      } catch {
        // Ignore storage quota errors
      }
      saveDraft({
        description: state.description,
        district: state.taluka,
        ward: state.locality,
        landmark: state.landmark,
        category: state.categoryId,
        urgency: priorityToUrgency(state.priority),
        language: appLanguage,
        anonymous: state.anonymous,
        attachmentNames: state.attachmentNames,
      });
      setDraftRestored(false);
      if (showToast) {
        setShowDraftSavedToast(true);
        if (toastTimerRef.current) {
          clearTimeout(toastTimerRef.current);
        }
        toastTimerRef.current = setTimeout(() => setShowDraftSavedToast(false), 3000);
      }
    },
    [state, appLanguage]
  );

  const clearPersistedDraft = useCallback(() => {
    try {
      localStorage.removeItem(V2_DRAFT_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
    clearDraft();
    setDraftRestored(false);
  }, []);

  const resetAll = useCallback(
    (preserveMode = true) => {
      const fresh = buildDefaultState(appLanguage);
      setState((prev) => ({
        ...fresh,
        mode: preserveMode ? prev.mode : 'chat',
      }));
      setDraftRestored(false);
    },
    [appLanguage]
  );

  const discardDraft = useCallback(() => {
    clearPersistedDraft();
    resetAll(true);
  }, [clearPersistedDraft, resetAll]);

  const applySampleScenario = useCallback((scenario: QuickDemoScenario) => {
    const cat = getCategoryById(scenario.categoryId);
    setState((prev) => ({
      ...prev,
      description: scenario.description,
      taluka: scenario.taluka,
      locality: scenario.locality,
      landmark: scenario.landmark,
      categoryId: scenario.categoryId,
      priority: cat?.default_priority ?? urgencyToPriority(scenario.urgency),
      attachmentNames: [...scenario.attachmentNames],
      isConfirmed: true,
    }));
    setDraftRestored(false);
  }, []);

  return {
    state,
    categories,
    talukas,
    localities,
    selectedCategory,
    draftRestored,
    showDraftSavedToast,
    setMode,
    setDescription,
    setTaluka,
    setLocality,
    setLandmark,
    selectCategory,
    setPriority,
    setAnonymous,
    setAttachmentNames,
    setContactPhone,
    setOtpVerified,
    setIsConfirmed,
    setDetectedLanguage,
    setChatMessages,
    patchDraft,
    persistDraftNow,
    clearPersistedDraft,
    discardDraft,
    resetAll,
    applySampleScenario,
  };
}
