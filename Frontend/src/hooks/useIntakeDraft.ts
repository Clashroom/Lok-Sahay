import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Language } from '../context/AppContext';
import { INTAKE_FEATURE_FLAGS, type QuickDemoScenario } from '../config/intakeConfig';
import { ENABLE_BACKEND_API } from '../config/siteConfig';
import { api, isTransientNetworkError } from '../services/api';
import {
  getCategories,
  getCategoryById,
  getLocalitiesByTaluka,
  getTalukas,
} from '../services/dataRepo';
import {
  clearDraft,
  type UrgencyLevel,
} from '../services/grievanceStore';
import { getSession } from '../services/authSession';
import type { PolicyAnswers } from '../components/shared/PolicyQuestions';
import type { CategoryMasterRow, PolicyQuestion, PriorityLevel } from '../types/domain';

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
  priorityConfirmed: boolean;
  answers: PolicyAnswers;
  skippedFields: string[];
  askedCounts: Record<string, number>;
  lastAskedField: string | null;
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
  answers?: PolicyAnswers;
}

const V2_DRAFT_STORAGE_KEY = 'loksahay_intake_draft_v2';
const USER_DRAFT_LIST_PREFIX = 'loksahay_intake_draft_list_v1:';
const USER_ACTIVE_DRAFT_PREFIX = 'loksahay_intake_active_draft_v1:';
const MAX_USER_DRAFTS = 12;

function getUserDraftListKey(userId: string): string {
  return `${USER_DRAFT_LIST_PREFIX}${userId.trim().toUpperCase()}`;
}

function getUserActiveDraftKey(userId: string): string {
  return `${USER_ACTIVE_DRAFT_PREFIX}${userId.trim().toUpperCase()}`;
}

function getActiveDraftKey(userId?: string | null): string {
  return userId?.trim() ? getUserActiveDraftKey(userId) : V2_DRAFT_STORAGE_KEY;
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
    ...(entry.answers && Object.keys(entry.answers).length > 0 ? { answers: entry.answers } : {}),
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

export function activateSavedUserDraft(draft: SavedIntakeDraft, userId: string): boolean {
  if (!userId.trim() || isPrivate(false, draft.categoryId)) return false;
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
      answers: draft.answers ?? {},
    };
    localStorage.setItem(getUserActiveDraftKey(userId), JSON.stringify(payload));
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

function clearStoredDraft(userId?: string | null) {
  try {
    localStorage.removeItem(V2_DRAFT_STORAGE_KEY);
    if (userId?.trim()) localStorage.removeItem(getUserActiveDraftKey(userId));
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

function isAnswerValidForQuestion(question: PolicyQuestion, value: unknown): boolean {
  switch (question.type) {
    case 'boolean':
      return typeof value === 'boolean';
    case 'text':
      return typeof value === 'string' && value.trim().length > 0;
    case 'enum':
      return typeof value === 'string' && question.constraint.split('|').includes(value);
    case 'integer': {
      const [min, max] = question.constraint.split('..').map(Number);
      return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max;
    }
    default:
      return false;
  }
}

export function pruneAnswersForQuestions(
  answers: PolicyAnswers,
  questions?: PolicyQuestion[],
): PolicyAnswers {
  if (!questions?.length) return {};
  const next: PolicyAnswers = {};
  for (const q of questions) {
    if (q.field_id === 'landmark') continue;
    if (Object.hasOwn(answers, q.field_id) && isAnswerValidForQuestion(q, answers[q.field_id])) {
      next[q.field_id] = answers[q.field_id];
    }
  }
  return next;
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
    priorityConfirmed: false,
    answers: {},
    skippedFields: [],
    askedCounts: {},
    lastAskedField: null,
    anonymous: false,
    attachmentNames: [],
    contactPhone: '',
    otpVerified: false,
    isConfirmed: false,
    detectedLanguage: initialLang,
    chatMessages: [],
  };
}

function readInitialDraft(initialLang: Language, userId?: string | null): { state: IntakeDraftState; restored: boolean } {
  try {
    const rawV2 =
      (userId?.trim() ? localStorage.getItem(getUserActiveDraftKey(userId)) : null) ??
      localStorage.getItem(V2_DRAFT_STORAGE_KEY);
    if (rawV2) {
      const parsed = JSON.parse(rawV2) as Partial<IntakeDraftState>;
      if (isPrivate(parsed.anonymous, parsed.categoryId)) {
        clearStoredDraft(userId);
        return { state: buildDefaultState(initialLang), restored: false };
      }
      const hasContent =
        Boolean(parsed.description?.trim()) ||
        Boolean(parsed.locality?.trim()) ||
        Boolean(parsed.landmark?.trim()) ||
        Boolean(parsed.categoryId) ||
        Boolean(parsed.anonymous) ||
        Boolean(parsed.answers && Object.keys(parsed.answers).length > 0) ||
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
            priorityConfirmed: Boolean(parsed.priorityConfirmed),
            answers: parsed.answers && typeof parsed.answers === 'object' && !Array.isArray(parsed.answers) ? parsed.answers : {},
            skippedFields: Array.isArray(parsed.skippedFields) ? parsed.skippedFields : [],
            askedCounts: parsed.askedCounts && typeof parsed.askedCounts === 'object' ? parsed.askedCounts : {},
            lastAskedField: typeof parsed.lastAskedField === 'string' ? parsed.lastAskedField : null,
            attachmentNames: Array.isArray(parsed.attachmentNames) ? parsed.attachmentNames : [],
            chatMessages: Array.isArray(parsed.chatMessages) ? parsed.chatMessages : [],
            isConfirmed: false,
          },
        };
      }
    }
  } catch {
    // Ignore malformed stored data and start with a clean draft.
  }

  return { state: buildDefaultState(initialLang), restored: false };
}

export function useIntakeDraft(appLanguage: Language, userId?: string | null) {
  const [categories, setCategories] = useState(() => [...getCategories()]);
  const talukas = useMemo(() => getTalukas(), []);

  const [{ state: initialState, restored: initialRestored }] = useState(() =>
    readInitialDraft(appLanguage, userId)
  );

  const [state, setState] = useState<IntakeDraftState>(initialState);
  const policyVersionRef = useRef(categories[0]?.policy_version);
  useEffect(() => {
    policyVersionRef.current = categories[0]?.policy_version;
  }, [categories]);

  const refreshCategories = useCallback(async () => {
    if (!ENABLE_BACKEND_API) return;
    try {
      const rows = await api<CategoryMasterRow[]>('categories?taluka=' +
        encodeURIComponent(state.taluka || INTAKE_FEATURE_FLAGS.DEFAULT_TALUKA));
      const wasV1 = policyVersionRef.current === 'V1';
      setState(prev => {
        const nextCategoryId = wasV1 && rows[0]?.policy_version !== 'V1' && /^C03[123]$/.test(prev.categoryId)
          ? 'P' + prev.categoryId.slice(1)
          : prev.categoryId;
        const matchedRow = rows.find(r => r.category_id === nextCategoryId);
        const pruned = matchedRow ? pruneAnswersForQuestions(prev.answers, matchedRow.questions) : prev.answers;
        if (nextCategoryId === prev.categoryId && JSON.stringify(pruned) === JSON.stringify(prev.answers)) {
          return prev;
        }
        return { ...prev, categoryId: nextCategoryId, answers: pruned };
      });
      setCategories(current => current[0]?.policy_version === rows[0]?.policy_version &&
        JSON.stringify(current) === JSON.stringify(rows) ? current : rows);
    } catch {
      /* Stale submissions are rejected on the server. */
    }
  }, [state.taluka]);

  useEffect(() => {
    if (!ENABLE_BACKEND_API) return;
    let active = true;
    const refresh = () => {
      if (active) void refreshCategories();
    };
    refresh();
    const timer = window.setInterval(refresh, 10000);
    window.addEventListener('focus', refresh);
    return () => { active = false; window.clearInterval(timer); window.removeEventListener('focus', refresh); };
  }, [refreshCategories]);
  const [draftRestored, setDraftRestored] = useState(initialRestored);
  const [showDraftSavedToast, setShowDraftSavedToast] = useState(false);
  const [draftSaveFailed, setDraftSaveFailed] = useState(false);
  const [hydratedUser, setHydratedUser] = useState<string | null>(userId?.trim() || null);
  const currentUserKey = userId?.trim() || null;
  if (currentUserKey !== hydratedUser) {
    setHydratedUser(currentUserKey);
    if (currentUserKey) {
      const hasCurrentContent =
        Boolean(state.description.trim()) ||
        Boolean(state.locality.trim()) ||
        Boolean(state.landmark.trim()) ||
        Boolean(state.categoryId) ||
        Object.keys(state.answers).length > 0;
      if (!hasCurrentContent) {
        const loaded = readInitialDraft(appLanguage, currentUserKey);
        if (loaded.restored) {
          setState(loaded.state);
          setDraftRestored(true);
        }
      }
    }
  }
  // Switching categories or turning protection off must not persist earlier private messages.
  const [privateDraft, setPrivateDraft] = useState(false);
  if (!privateDraft && (state.anonymous || categories.some(c => c.category_id === state.categoryId && (c.sensitive || c.identity_hiding)))) {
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
    () => categories.find(c => c.category_id === state.categoryId),
    [categories, state.categoryId]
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
    const cat = categories.find(c => c.category_id === categoryId);
    setState((prev) => {
      const categoryChanged = categoryId !== prev.categoryId;
      const validIds = new Set((cat?.questions ?? []).map(q => q.field_id));
      return {
        ...prev,
        categoryId,
        priority: cat ? cat.default_priority : prev.priority,
        answers: cat ? pruneAnswersForQuestions(prev.answers, cat.questions) : {},
        ...(categoryChanged ? {
          lastAskedField: null,
          skippedFields: prev.skippedFields.filter(id =>
            ['description', 'category', 'taluka', 'locality', 'landmark'].includes(id) || !validIds.has(id),
          ),
        } : {}),
      };
    });
  }, [categories]);

  const setAnswers = useCallback((answers: PolicyAnswers | ((prev: PolicyAnswers) => PolicyAnswers)) => {
    setState((prev) => ({
      ...prev,
      answers: typeof answers === 'function' ? answers(prev.answers) : answers,
    }));
  }, []);

  const setPriority = useCallback((priority: PriorityLevel) => {
    setState((prev) => ({ ...prev, priority, priorityConfirmed: true }));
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
    clearStoredDraft(userId);
    setDraftRestored(false);
    setShowDraftSavedToast(false);
    setDraftSaveFailed(false);
  }, [userId]);

  useEffect(() => {
    if (privateDraft) clearStoredDraft(userId);
  }, [privateDraft, userId]);

  const persistDraftNow = useCallback(
    async (showToast = true, explicitUserId?: string | null) => {
      if (privateDraft) return;
      const ownerId = explicitUserId?.trim() || userId?.trim() || null;
      const request = ++draftVersion.current;
      const safeAnswers: PolicyAnswers = {};
      for (const [k, v] of Object.entries(state.answers)) {
        safeAnswers[k] = typeof v === 'string' ? maskPiiInText(v).maskedText : v;
      }
      // Save masked draft locally immediately so poor/offline connections never lose work.
      // No identities, file names, raw conversation history or verification state on disk.
      const localSanitized = {
        mode: state.mode,
        categoryId: state.categoryId,
        priority: state.priority,
        detectedLanguage: state.detectedLanguage,
        taluka: maskPiiInText(state.taluka).maskedText,
        locality: maskPiiInText(state.locality).maskedText,
        landmark: maskPiiInText(state.landmark).maskedText,
        description: maskPiiInText(state.description).maskedText,
        answers: safeAnswers,
      };
      try {
        localStorage.setItem(getActiveDraftKey(ownerId), JSON.stringify(localSanitized));
        if (ownerId) {
          saveUserDraftEntry(ownerId, localSanitized);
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

      const isOffline = typeof navigator !== 'undefined' && !navigator.onLine;
      if (!ENABLE_BACKEND_API || isOffline) return;

      // Best-effort server-side PII screening upgrade; transient network errors keep the local draft intact.
      try {
        const safe = await prepareDraft(state);
        if (request !== draftVersion.current) return;
        const activeSessionId = getSession()?.user_id?.trim() || null;
        if (ownerId && activeSessionId && activeSessionId !== ownerId) return;
        if (safe.protectedFiling) {
          clearStoredDraft(ownerId);
          return;
        }
        if (safe.unavailable) return;
        const serverSanitized = {
          ...localSanitized,
          taluka: safe.taluka,
          locality: safe.locality,
          landmark: safe.landmark,
          description: safe.description,
        };
        localStorage.setItem(getActiveDraftKey(ownerId), JSON.stringify(serverSanitized));
        if (ownerId) {
          saveUserDraftEntry(ownerId, serverSanitized);
        }
      } catch (error) {
        if (isTransientNetworkError(error)) return;
        // Keep the masked local draft; do not break offline/flaky draft persistence.
      }
    },
    [state, privateDraft, userId]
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
    setAnswers,
    setPriority,
    setAnonymous,
    setAttachmentNames,
    setContactPhone,
    setOtpVerified,
    setIsConfirmed,
    setDetectedLanguage,
    setChatMessages,
    refreshCategories,
    patchDraft,
    persistDraftNow,
    clearPersistedDraft,
    discardDraft,
    resetAll,
    applySampleScenario,
  };
}
