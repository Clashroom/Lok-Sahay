import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Language } from '../context/AppContext';
import { INTAKE_FEATURE_FLAGS, type QuickDemoScenario } from '../config/intakeConfig';
import { ENABLE_BACKEND_API } from '../config/siteConfig';
import { api } from '../services/api';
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

export interface SavedIntakeDraft {
  id: string;
  title: string;
  updatedAt: string;
  mode: IntakeMode;
  categoryId: string;
  priority: PriorityLevel;
  detectedLanguage: Language;
  taluka: string;
  locality: string;
  landmark: string;
  description: string;
}

const V2_DRAFT_STORAGE_KEY = 'loksahay_intake_draft_v2';
const USER_DRAFT_LIST_PREFIX = 'loksahay_intake_draft_list_v1:';
const MAX_USER_DRAFTS = 12;

function getUserDraftListKey(userId: string): string {
  return `${USER_DRAFT_LIST_PREFIX}${userId.trim().toUpperCase()}`;
}

export function listSavedUserDrafts(userId?: string | null): SavedIntakeDraft[] {
  if (!userId?.trim()) return [];
  try {
    const raw = localStorage.getItem(getUserDraftListKey(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is SavedIntakeDraft => {
        if (!item || typeof item !== 'object') return false;
        const candidate = item as Partial<SavedIntakeDraft>;
        if (!candidate.id || typeof candidate.description !== 'string') return false;
        if (isPrivate(false, candidate.categoryId)) return false;
        return true;
      })
      .sort((a, b) => String(b.updatedAt ?? '').localeCompare(String(a.updatedAt ?? '')));
  } catch {
    return [];
  }
}

export function saveUserDraftEntry(
  userId: string,
  entry: Omit<SavedIntakeDraft, 'id' | 'updatedAt' | 'title'> & { id?: string; title?: string }
): SavedIntakeDraft[] {
  if (!userId.trim() || isPrivate(false, entry.categoryId)) {
    return listSavedUserDrafts(userId);
  }
  const existing = listSavedUserDrafts(userId);
  const category = entry.categoryId ? getCategoryById(entry.categoryId) : undefined;
  const fallbackSnippet = entry.description.trim().slice(0, 48);
  const title =
    entry.title?.trim() ||
    category?.subcategory ||
    (fallbackSnippet ? `${fallbackSnippet}${entry.description.trim().length > 48 ? '…' : ''}` : 'Untitled draft');

  const id = entry.id || `draft-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const saved: SavedIntakeDraft = {
    id,
    title,
    updatedAt: new Date().toISOString(),
    mode: entry.mode === 'form' ? 'form' : 'chat',
    categoryId: entry.categoryId,
    priority: entry.priority,
    detectedLanguage: entry.detectedLanguage,
    taluka: entry.taluka,
    locality: entry.locality,
    landmark: entry.landmark,
    description: entry.description,
  };

  // Deduplicate exact same id or identical (categoryId + description + locality) so repeated clicks update in place.
  const next = [
    saved,
    ...existing.filter(
      (item) =>
        item.id !== id &&
        !(
          item.categoryId === saved.categoryId &&
          item.description.trim() === saved.description.trim() &&
          item.locality.trim().toLowerCase() === saved.locality.trim().toLowerCase()
        )
    ),
  ].slice(0, MAX_USER_DRAFTS);

  try {
    localStorage.setItem(getUserDraftListKey(userId), JSON.stringify(next));
  } catch {
    // Ignore storage quota failures
  }
  return next;
}

export function deleteUserDraftEntry(userId: string, draftId: string): SavedIntakeDraft[] {
  if (!userId.trim()) return [];
  const next = listSavedUserDrafts(userId).filter((item) => item.id !== draftId);
  try {
    localStorage.setItem(getUserDraftListKey(userId), JSON.stringify(next));
  } catch {
    // Ignore storage failures
  }
  return next;
}

export function activateSavedUserDraft(draft: SavedIntakeDraft): boolean {
  if (isPrivate(false, draft.categoryId)) return false;
  try {
    const payload = {
      mode: draft.mode,
      categoryId: draft.categoryId,
      priority: draft.priority,
      detectedLanguage: draft.detectedLanguage,
      taluka: draft.taluka,
      locality: draft.locality,
      landmark: draft.landmark,
      description: draft.description,
    };
    localStorage.setItem(V2_DRAFT_STORAGE_KEY, JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}

type DraftText = Pick<IntakeDraftState, 'description' | 'taluka' | 'locality' | 'landmark'>;
export function prepareDraft({ description, taluka, locality, landmark, categoryId }: IntakeDraftState) {
  return api<DraftText & { protectedFiling: boolean; unavailable: boolean; changed: boolean }>(
    'grievances/prepare', { description, taluka, locality, landmark, categoryId });
}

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
  // Immediate display only. The server independently screens every field.
  const maskedText = raw.normalize('NFKC').replace(/\p{Cf}/gu, '')
    .replace(/[०-९]/g, digit => String(digit.charCodeAt(0) - 0x966))
    .replace(/[\p{L}\p{M}\d._%+-]+\s*@\s*[\p{L}\p{M}\d.-]+/gu, '[EMAIL]')
    .replace(/\b[A-Z]{5}\d{4}[A-Z]\b/gi, '[ID]')
    .replace(/(?<!\d)(?:\+?\d[\s().-]*){9,18}\d(?!\d)/g, '[NUMBER]');
  return { maskedText, hadPii: maskedText !== raw };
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
  const draftVersion = useRef(0);
  const invalidateDraft = useCallback(() => { draftVersion.current++; }, []);
  useEffect(() => invalidateDraft, [state, invalidateDraft]);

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
    draftVersion.current++;
    clearStoredDraft();
    setDraftRestored(false);
    setShowDraftSavedToast(false);
    setDraftSaveFailed(false);
  }, []);

  useEffect(() => {
    if (privateDraft) clearStoredDraft();
  }, [privateDraft]);

  const persistDraftNow = useCallback(
    async (showToast = true, userId?: string | null) => {
      if (privateDraft) return;
      const request = ++draftVersion.current;
      try {
        const safe = ENABLE_BACKEND_API ? await prepareDraft(state) : null;
        if (request !== draftVersion.current) return;
        if (safe?.protectedFiling) {
          setAnonymous(true);
          return;
        }
        if (safe?.unavailable) throw new Error('Privacy screening unavailable');
        // No identities, file names, raw conversation history or verification state on disk.
        const sanitized = {
          mode: state.mode, categoryId: state.categoryId, priority: state.priority,
          detectedLanguage: state.detectedLanguage, taluka: safe?.taluka ?? state.taluka,
          locality: safe?.locality ?? state.locality, landmark: safe?.landmark ?? '',
          description: safe?.description ?? maskPiiInText(state.description).maskedText,
        };
        localStorage.setItem(V2_DRAFT_STORAGE_KEY, JSON.stringify(sanitized));
        if (userId?.trim()) {
          saveUserDraftEntry(userId, sanitized);
        }
      } catch {
        if (request !== draftVersion.current) return;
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
    [state, privateDraft, setAnonymous]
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
