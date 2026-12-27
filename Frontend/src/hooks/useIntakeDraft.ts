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

function isPrivate(anonymous?: boolean, categoryId?: string) {
  const category = categoryId ? getCategoryById(categoryId) : undefined;
  return Boolean(anonymous || category?.identity_hiding || category?.sensitive);
}

function clearStoredDraft() {
  try {
    localStorage.removeItem(V2_DRAFT_STORAGE_KEY);
  } catch {
    // Browser storage may be disabled.
  }
  clearDraft();
}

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
      if (isPrivate(parsed.anonymous, parsed.categoryId)) {
        clearStoredDraft();
        return { state: buildDefaultState(initialLang), restored: false };
      }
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
            otpVerified: false, contactPhone: '',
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
    if (isPrivate(legacy.anonymous, legacy.category)) {
      clearStoredDraft();
      return { state: buildDefaultState(initialLang), restored: false };
    }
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
  const [draftSaveFailed, setDraftSaveFailed] = useState(false);
  // Switching categories or turning protection off must not persist earlier private messages.
  const [privateDraft, setPrivateDraft] = useState(false);
  if (!privateDraft && isPrivate(state.anonymous, state.categoryId)) {
    setPrivateDraft(true);
    setDraftRestored(false);
    setShowDraftSavedToast(false);
    setDraftSaveFailed(false);
  }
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

  const clearPersistedDraft = useCallback(() => {
    clearStoredDraft();
    setDraftRestored(false);
    setShowDraftSavedToast(false);
    setDraftSaveFailed(false);
  }, []);

  useEffect(() => {
    if (privateDraft) clearStoredDraft();
  }, [privateDraft]);

  const persistDraftNow = useCallback(
    (showToast = true) => {
      if (privateDraft) return;
      try {
        localStorage.setItem(V2_DRAFT_STORAGE_KEY, JSON.stringify({ ...state, otpVerified: false, contactPhone: '' }));
      } catch {
        setShowDraftSavedToast(false);
        setDraftSaveFailed(true);
        return;
      }
      clearDraft(); // Read legacy drafts for migration, but don't keep a second copy.
      setDraftSaveFailed(false);
      setDraftRestored(false);
      if (showToast) {
        setShowDraftSavedToast(true);
        if (toastTimerRef.current) {
          clearTimeout(toastTimerRef.current);
        }
        toastTimerRef.current = setTimeout(() => setShowDraftSavedToast(false), 3000);
      }
    },
    [state, privateDraft]
  );

  const resetAll = useCallback(
    (preserveMode = true) => {
      const fresh = buildDefaultState(appLanguage);
      setPrivateDraft(false);
      setDraftSaveFailed(false);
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
    privateDraft,
    draftSaveFailed,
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
