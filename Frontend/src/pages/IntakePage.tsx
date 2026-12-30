import PolicyQuestions from '../components/shared/PolicyQuestions';
import { api, ApiError } from '../services/api';
import { filingCopy } from '../config/filingCopy';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { CIVIC_EASE, CIVIC_SPRING } from '../lib/motion';
import {
  ArrowPathIcon,
  ChatBubbleLeftRightIcon,
  CheckIcon,
  ClipboardDocumentCheckIcon,
  ClipboardDocumentIcon,
  DocumentTextIcon,
  ExclamationCircleIcon,
  ExclamationTriangleIcon,
  FolderOpenIcon,
  ListBulletIcon,
  MagnifyingGlassIcon,
  MapPinIcon,
  PaperClipIcon,
  TrashIcon,
  XMarkIcon,
} from '@heroicons/react/24/outline';
import TopGovBar from '../components/common/TopGovBar';
import MainNavbar from '../components/common/MainNavbar';
import BottomFooterStrip from '../components/common/BottomFooterStrip';
import LanguageChoiceModal from '../components/common/LanguageChoiceModal';
import AnonymousFilingButton from '../components/intake/AnonymousFilingButton';
import IntakeReviewModal from '../components/intake/IntakeReviewModal';
import SavedDraftsModal from '../components/intake/SavedDraftsModal';
import {
  ArrowLeftGovIcon,
  ArrowRightGovIcon,
  CheckCircleGovIcon,
  DocumentGovIcon,
  MicrophoneGovIcon,
  PaperAirplaneGovIcon,
  PencilEditGovIcon,
  ShieldGovIcon,
  MapPinGovIcon,
} from '../components/icons/GovIcons';
import { useApp, type Language } from '../context/AppContext';
import { API_BASE_URL, ENABLE_BACKEND_API } from '../config/siteConfig';
import { transcribeRecording, type Transcript, type SpeechLanguage } from '../services/asr';
import {
  INTAKE_FEATURE_FLAGS,
  INTAKE_LIMITS,
  QUICK_DEMO_SCENARIOS,
  SAMPLE_VOICE_TRANSCRIPTS,
  intakePhase2Copy,
} from '../config/intakeConfig';
import {
  deleteUserDraftEntry,
  listSavedUserDrafts,
  maskPiiInText,
  priorityToUrgency,
  useIntakeDraft,
  prepareDraft,
  type IntakeChatMessage,
  type SavedIntakeDraft,
} from '../hooks/useIntakeDraft';
import { appendAuditLog, getLocalitiesByTaluka } from '../services/dataRepo';
import {
  submitGrievance,
  type GrievanceRecord,
  type UrgencyLevel,
} from '../services/grievanceStore';
import type { CategoryMasterRow, PolicyQuestion, PriorityLevel } from '../types/domain';

import { getSession, subscribeSession, loginAsCitizen, requestOtp, verifyOtp } from '../services/authSession';

interface StepErrors {
  description?: string;
  taluka?: string;
  locality?: string;
  category?: string;
  confirm?: string;
  otp?: string;
}

function createSimulatedWavBlob(durationSeconds = 1.2): Blob {
  const sampleRate = 8000;
  const numSamples = Math.max(800, Math.floor(sampleRate * durationSeconds));
  const buffer = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buffer);

  const writeString = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i += 1) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeString(0, 'RIFF');
  view.setUint32(4, 36 + numSamples * 2, true);
  writeString(8, 'WAVE');
  writeString(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeString(36, 'data');
  view.setUint32(40, numSamples * 2, true);

  for (let i = 0; i < numSamples; i += 1) {
    const t = i / sampleRate;
    const envelope = Math.min(1, i / 400) * Math.min(1, (numSamples - i) / 400);
    const sample = Math.sin(2 * Math.PI * 440 * t) * 0.08 * envelope;
    view.setInt16(44 + i * 2, Math.floor(sample * 32767), true);
  }

  return new Blob([buffer], { type: 'audio/wav' });
}

function formatSeconds(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
}

function formatTimeStamp(): string {
  try {
    return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return 'Now';
  }
}

const MY_DRAFTS_BUTTON_LABEL: Record<Language, string> = {
  en: 'My Drafts',
  hi: 'मेरे ड्राफ्ट',
  mr: 'माझे मसुदे',
};

const ANON_COPY_LABELS: Record<Language, { copy: string; copied: string }> = {
  en: { copy: 'Copy Tracking Key', copied: 'Tracking Key Copied' },
  hi: { copy: 'ट्रैकिंग कुंजी कॉपी करें', copied: 'ट्रैकिंग कुंजी कॉपी हुई' },
  mr: { copy: 'ट्रॅकिंग की कॉपी करा', copied: 'ट्रॅकिंग की कॉपी झाली' },
};

async function copyToClipboard(text: string): Promise<boolean> {
  if (!text) return false;
  try {
    if (navigator.clipboard?.writeText && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to execCommand fallback below.
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.left = '-9999px';
    textarea.style.top = '-9999px';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    textarea.setSelectionRange(0, text.length);
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

const ENABLE_THREE_STEP_FORM = false;
const PRIVACY_UNAVAILABLE_MESSAGE =
  'We could not check your complaint for personal details. Your complaint has not been filed. Please retry.';

function isPrivacyUnavailableError(error: unknown): boolean {
  return error instanceof ApiError && error.code === 'PRIVACY_SERVICE_UNAVAILABLE';
}

export default function IntakePage() {
  const { language, t } = useApp();
  const prefersReduced = useReducedMotion();
  const p2 = intakePhase2Copy[language];
  const filing = filingCopy[language];
  const [searchParams] = useSearchParams();
  const demoUnlockedByUrl = searchParams.get('demo') === '1';
  const [session, setSession] = useState(getSession);

  const {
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
  } = useIntakeDraft(language, session?.user_id);
  const [chatNextQuestion, setChatNextQuestion] = useState<PolicyQuestion | null>(null);
  const [chatActiveSlot, setChatActiveSlot] = useState<{
    id: string;
    importance: 'required' | 'policy_required' | 'optional';
    prompt: string;
    type: 'text' | 'integer' | 'boolean' | 'enum';
    constraint: string;
    status: 'empty' | 'filled' | 'invalid' | 'deferred' | 'skipped';
    answerAttempts: number;
  } | null>(null);
  const [chatFieldSlots, setChatFieldSlots] = useState<
    Array<{
      id: string;
      importance: 'required' | 'policy_required' | 'optional';
      prompt: string;
      type: 'text' | 'integer' | 'boolean' | 'enum';
      constraint: string;
      status: 'empty' | 'filled' | 'invalid' | 'deferred' | 'skipped';
      answerAttempts: number;
    }>
  >([]);
  const [chatDraftReadiness, setChatDraftReadiness] = useState<
    'collecting' | 'needs_manual_completion' | 'ready_to_submit'
  >('collecting');
  const [chatDeferredFields, setChatDeferredFields] = useState<string[]>([]);
  const [chatIntInput, setChatIntInput] = useState('');
  const [chatIntError, setChatIntError] = useState<string | null>(null);
  const [chatSuggestedCategories, setChatSuggestedCategories] = useState<
    Array<{ id: string; category: string; subcategory: string; department: string }>
  >([]);
  useEffect(() => {
    setChatNextQuestion(null);
    if (state.categoryId) setChatSuggestedCategories([]);
  }, [state.categoryId]);
  const chatLocalityOptions = useMemo(() => {
    return talukas
      .flatMap((taluka) =>
        getLocalitiesByTaluka(taluka).map((locality) => ({
          taluka,
          locality,
        })),
      )
      .map((locality, index) => ({ ...locality, id: String(index) }));
  }, [talukas]);

  // Wizard step for Form Mode (hidden when ENABLE_THREE_STEP_FORM is false; preserved for recovery)
  const [currentStep, setCurrentStep] = useState<1 | 2 | 3>(1);
  const [formInputMode, setFormInputMode] = useState<'type' | 'voice'>('type');
  const [reviewDialogOpen, setReviewDialogOpen] = useState(false);
  const [reviewText, setReviewText] = useState<Awaited<ReturnType<typeof prepareDraft>> | null>(null);
  const [preparing, setPreparing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [privacyError, setPrivacyError] = useState<string | null>(null);
  const [retryingPrivacy, setRetryingPrivacy] = useState(false);

  useEffect(() => {
    if (!ENABLE_THREE_STEP_FORM && state.mode !== 'chat') {
      setMode('chat');
    }
  }, [state.mode, setMode]);

  // Chat Mode transient states
  const [chatInput, setChatInput] = useState('');
  const [chatThinking, setChatThinking] = useState(false);
  const [chatFallbackVisible, setChatFallbackVisible] = useState(false);
  const [chatSafetyFlagged, setChatSafetyFlagged] = useState(false);
  const [chatVoiceOpen, setChatVoiceOpen] = useState(false);

  // Category search state (shared across Chat Draft Card & Form Step 2)
  const [categorySearch, setCategorySearch] = useState('');

  // Voice recording states (honest MediaRecorder + explicit preview confirmation)
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [hasVoiceRecording, setHasVoiceRecording] = useState(false);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [isSimulatedAudio, setIsSimulatedAudio] = useState(false);
  const [micUnavailable, setMicUnavailable] = useState(false);
  const [voicePreviewText, setVoicePreviewText] = useState('');
  const [isEditingVoicePreview, setIsEditingVoicePreview] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [asrError, setAsrError] = useState<string | null>(null);
  const [copiedTranscript, setCopiedTranscript] = useState(false);
  const [asrMeta, setAsrMeta] = useState<Transcript | null>(null);
  const [autoSpeech, setAutoSpeech] = useState(true);
  const speechLanguage: SpeechLanguage = autoSpeech ? 'auto' : state.detectedLanguage || language;
  const [openingMic, setOpeningMic] = useState(false);
  const submittingGrievanceRef = useRef(false);

  // Mock OTP preview states
  const [otpSent, setOtpSent] = useState(false);
  const [otpDelivery, setOtpDelivery] = useState('');
  const [otpInput, setOtpInput] = useState('');
  const [otpError, setOtpError] = useState<string | null>(null);
  const [demoOtp, setDemoOtp] = useState<string | null>(null);

  // Validation, attachments & demo panel
  const attachedFiles = useRef(new Map<string, File>());
  const [attachmentError, setAttachmentError] = useState<string | null>(null);
  const [stepErrors, setStepErrors] = useState<StepErrors>({});
  const [showDemoPanel, setShowDemoPanel] = useState(false);
  const [geoDetecting, setGeoDetecting] = useState(false);
  const [geoMessage, setGeoMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  const handleDetectLocation = () => {
    if (!navigator.geolocation) {
      setGeoMessage({
        type: 'error',
        text: 'Geolocation is not supported by your browser. Please select Taluka and Locality manually.',
      });
      return;
    }

    setGeoDetecting(true);
    setGeoMessage(null);

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude.toFixed(4);
        const lng = pos.coords.longitude.toFixed(4);
        setLandmark(`GPS Detected (${lat}, ${lng})`);
        setStepErrors((errs) => ({ ...errs, taluka: undefined, locality: undefined }));
        setGeoDetecting(false);
        setGeoMessage({
          type: 'success',
          text: `Location detected (${lat}, ${lng}). You can adjust Taluka or Locality below if needed.`,
        });
      },
      () => {
        setGeoDetecting(false);
        setGeoMessage({
          type: 'error',
          text: 'Unable to access device location. Please allow location permission or select manually.',
        });
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  // Submission Success Modal
  const [submissionSuccess, setSubmissionSuccess] = useState(false);
  const [privateReceipt, setPrivateReceipt] = useState('');
  const [copiedReceipt, setCopiedReceipt] = useState(false);
  const [submittedRecord, setSubmittedRecord] = useState<Pick<GrievanceRecord, 'id' | 'district' | 'urgency'> | null>(null);
  const [submittedCategoryRow, setSubmittedCategoryRow] = useState<CategoryMasterRow | undefined>(
    undefined
  );
  const [copiedTicket, setCopiedTicket] = useState(false);
  const receiptCopyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Refs
  const [intakeSession, setIntakeSession] = useState(() => globalThis.crypto?.randomUUID?.());
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const descRef = useRef<HTMLTextAreaElement | null>(null);
  const talukaRef = useRef<HTMLSelectElement | null>(null);
  const localityRef = useRef<HTMLSelectElement | null>(null);
  const categorySelectRef = useRef<HTMLSelectElement | null>(null);
  const confirmRef = useRef<HTMLInputElement | null>(null);
  const chatTabRef = useRef<HTMLButtonElement | null>(null);
  const formTabRef = useRef<HTMLButtonElement | null>(null);
  const typeTabRef = useRef<HTMLButtonElement | null>(null);
  const voiceTabRef = useRef<HTMLButtonElement | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const draftCardRef = useRef<HTMLElement | null>(null);
  const hasAutoScrolledDraftRef = useRef(false);
  const sawThinkingRef = useRef(false);
  const successModalRef = useRef<HTMLDivElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const voiceRequestRef = useRef<AbortController | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const audioUrlRef = useRef<string | null>(null);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const chatThinkTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const chatTimeoutGuardRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    document.title = `${t.intake.title} | ${t.common.portalName}`;
  }, [t.intake.title, t.common.portalName]);

  // Seed initial localized assistant greeting when entering Chat Mode with empty log
  const effectiveChatMessages: IntakeChatMessage[] = useMemo(() => {
    const greeting: IntakeChatMessage = {
      id: 'msg-greeting',
      sender: 'assistant',
      text: p2.chatGreeting,
      timestamp: '',
      detectedLang: language,
    };
    return [greeting, ...state.chatMessages];
  }, [p2.chatGreeting, language, state.chatMessages]);

  useEffect(() => {
    if (state.mode === 'chat' && state.chatMessages.length > 0) {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [state.mode, state.chatMessages.length, chatThinking]);

  // Smoothly scroll the AI-Suggested Draft Card into view once when all intake slots are resolved
  useEffect(() => {
    if (chatThinking) {
      sawThinkingRef.current = true;
      return;
    }
    if (
      sawThinkingRef.current &&
      state.mode === 'chat' &&
      !hasAutoScrolledDraftRef.current &&
      chatDraftReadiness !== 'collecting' &&
      state.chatMessages.some((m) => m.sender === 'assistant')
    ) {
      hasAutoScrolledDraftRef.current = true;
      draftCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [chatThinking, state.mode, state.chatMessages, chatDraftReadiness]);

  // Live recording timer (only runs when MediaRecorder is genuinely active)
  useEffect(() => {
    if (!isRecording) {
      return undefined;
    }
    const interval = setInterval(() => {
      setRecordingSeconds((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(interval);
  }, [isRecording]);

  useEffect(() => {
    audioUrlRef.current = audioUrl;
  }, [audioUrl]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      if (receiptCopyTimerRef.current) clearTimeout(receiptCopyTimerRef.current);
      if (chatThinkTimerRef.current) clearTimeout(chatThinkTimerRef.current);
      if (chatTimeoutGuardRef.current) clearTimeout(chatTimeoutGuardRef.current);
      voiceRequestRef.current?.abort();
      if (mediaRecorderRef.current) {
        mediaRecorderRef.current.onstop = null;
        try {
          mediaRecorderRef.current.stop();
        } catch {
          // Ignore cleanup errors
        }
      }
      if (mediaStreamRef.current) {
        mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      }
      if (audioUrlRef.current) {
        URL.revokeObjectURL(audioUrlRef.current);
      }
    };
  }, []);

  const clearAudioRecording = useCallback(() => {
    if (audioUrlRef.current) {
      URL.revokeObjectURL(audioUrlRef.current);
      audioUrlRef.current = null;
    }
    setAudioUrl(null);
    setHasVoiceRecording(false);
    setIsSimulatedAudio(false);
    setRecordingSeconds(0);
    setVoicePreviewText('');
    setIsEditingVoicePreview(false);
  }, []);

  const handleFullReset = useCallback(() => {
    setIntakeSession(globalThis.crypto?.randomUUID?.());
    resetAll(true);
    setCurrentStep(1);
    setFormInputMode('type');
    setChatNextQuestion(null);
    setChatActiveSlot(null);
    setChatFieldSlots([]);
    setChatDraftReadiness('collecting');
    setChatDeferredFields([]);
    setChatIntInput('');
    setChatIntError(null);
    setChatSuggestedCategories([]);
    setChatInput('');
    setChatThinking(false);
    setChatFallbackVisible(false);
    setChatVoiceOpen(false);
    setCategorySearch('');
    setStepErrors({});
    attachedFiles.current.clear();
    setAttachmentError(null);
    setIsRecording(false);
    setMicUnavailable(false);
    setOtpSent(false);
    setOtpInput('');
    setOtpError(null);
    setCopiedTicket(false);
    hasAutoScrolledDraftRef.current = false;
    sawThinkingRef.current = false;
    clearAudioRecording();
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }, [resetAll, clearAudioRecording]);

  const handleDiscardDraft = () => {
    discardDraft();
    handleFullReset();
  };

  const handleFileAnother = useCallback(() => {
    setPrivateReceipt('');
    setCopiedReceipt(false);
    setSubmissionSuccess(false);
    setSubmittedRecord(null);
    setSubmittedCategoryRow(undefined);
    handleFullReset();
  }, [handleFullReset]);

  // Focus trap, Escape dismiss, and focus restoration for Submission Success Modal
  useEffect(() => {
    if (!submissionSuccess) {
      if (previousFocusRef.current) {
        previousFocusRef.current.focus();
        previousFocusRef.current = null;
      }
      return undefined;
    }

    previousFocusRef.current = document.activeElement as HTMLElement | null;
    const modalEl = successModalRef.current;

    const focusTimer = setTimeout(() => {
      const focusables = modalEl?.querySelectorAll<HTMLElement>(
        'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
      );
      if (focusables && focusables.length > 0) {
        focusables[0].focus();
      } else {
        modalEl?.focus();
      }
    }, 10);

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        handleFileAnother();
        return;
      }
      if (event.key !== 'Tab' || !modalEl) {
        return;
      }
      const focusables = Array.from(
        modalEl.querySelectorAll<HTMLElement>(
          'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
        )
      ).filter((el) => !el.hasAttribute('disabled'));

      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      clearTimeout(focusTimer);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [submissionSuccess, handleFileAnother]);

  // Category grouping & search filter for 30-row Category Master
  const categoryGroups = useMemo(() => {
    const unique = new Set<string>();
    for (const row of categories) {
      unique.add(row.category);
    }
    return Array.from(unique);
  }, [categories]);

  const filteredCategoryRows = useMemo(() => {
    const q = categorySearch.trim().toLowerCase();
    if (!q) return categories;
    return categories.filter(
      (row) =>
        row.category.toLowerCase().includes(q) ||
        row.subcategory.toLowerCase().includes(q) ||
        row.responsible_department.toLowerCase().includes(q) ||
        row.category_id.toLowerCase().includes(q)
    );
  }, [categories, categorySearch]);

  const activeCategoryGroup = selectedCategory?.category ?? '';

  const subcategoriesForGroup = useMemo(() => {
    if (!activeCategoryGroup) return filteredCategoryRows;
    return filteredCategoryRows.filter((row) => row.category === activeCategoryGroup);
  }, [filteredCategoryRows, activeCategoryGroup]);

  const groupedSubcategories = useMemo(() => {
    const groups = new Map<string, CategoryMasterRow[]>();
    for (const row of subcategoriesForGroup) {
      const list = groups.get(row.category) ?? [];
      list.push(row);
      groups.set(row.category, list);
    }
    return Array.from(groups.entries());
  }, [subcategoriesForGroup]);

  // Honest Voice Recording Flow
  const stopRecordingFlow = () => {
    setIsRecording(false);
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
        return;
      } catch {
        // Ignore stop error and clean up stream
      }
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
  };

  const transcribeAudioBlob = async (blob: Blob, signal: AbortSignal) => {
    setIsTranscribing(true);
    setCopiedTranscript(false);
    try {
      const data = await transcribeRecording(blob, speechLanguage, {
        privateAudio: privateDraft,
        session: intakeSession,
        signal,
      });
      if (data.protectedFiling) setAnonymous(true);
      if (data.requiresHumanReview) setChatSafetyFlagged(true);
      setDetectedLanguage(data.language);
      setVoicePreviewText(maskPiiInText(data.text).maskedText);
      setAsrMeta(data);
    } catch (error) {
      setAsrError(
        error instanceof Error
          ? error.message
          : 'Could not reach the Indic-Transcribe ASR endpoint.'
      );
    } finally {
      setIsTranscribing(false);
    }
  };

  const handleCopyTranscript = async () => {
    if (!voicePreviewText.trim()) return;
    const copied = await copyToClipboard(voicePreviewText);
    if (copied) {
      setCopiedTranscript(true);
      window.setTimeout(() => setCopiedTranscript(false), 2000);
    }
  };

  const startRecordingFlow = async () => {
    clearAudioRecording();
    setMicUnavailable(false);
    setAsrError(null);
    setAsrMeta(null);
    audioChunksRef.current = [];

    const canUseMediaRecorder =
      typeof navigator !== 'undefined' &&
      Boolean(navigator.mediaDevices?.getUserMedia) &&
      typeof MediaRecorder !== 'undefined';

    if (!canUseMediaRecorder) {
      setMicUnavailable(true);
      return;
    }

    try {
      setOpeningMic(true);
      const controller = new AbortController();
      voiceRequestRef.current = controller;
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (controller.signal.aborted) {
        stream.getTracks().forEach(track => track.stop());
        return;
      }
      mediaStreamRef.current = stream;

      const recorder = new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (event: BlobEvent) => {
        if (event.data && event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      recorder.onstop = () => {
        setIsRecording(false);
        stream.getTracks().forEach((track) => track.stop());
        mediaStreamRef.current = null;

        const hasRealAudio = audioChunksRef.current.length > 0;
        if (!hasRealAudio && ENABLE_BACKEND_API) {
          setAsrError('No audio captured. Please try recording again.');
          return;
        }
        const blob = hasRealAudio
          ? new Blob(audioChunksRef.current, { type: recorder.mimeType || 'audio/webm' })
          : createSimulatedWavBlob(1.2);
        const nextUrl = URL.createObjectURL(blob);
        if (audioUrlRef.current) {
          URL.revokeObjectURL(audioUrlRef.current);
        }
        setAudioUrl(nextUrl);
        setIsSimulatedAudio(!hasRealAudio);
        setHasVoiceRecording(true);
        setIsEditingVoicePreview(false);
        if (hasRealAudio) {
          void transcribeAudioBlob(blob, controller.signal);
        } else {
          setVoicePreviewText(SAMPLE_VOICE_TRANSCRIPTS[state.detectedLanguage || language]);
        }
      };

      recorder.start();
      setIsSimulatedAudio(false);
      setIsRecording(true);
    } catch {
      mediaStreamRef.current?.getTracks().forEach(track => track.stop());
      setIsRecording(false);
      setMicUnavailable(true);
    } finally {
      setOpeningMic(false);
    }
  };

  const handleToggleVoiceRecording = () => {
    if (isRecording) {
      stopRecordingFlow();
    } else {
      void startRecordingFlow();
    }
  };

  const handleInsertDemoVoice = () => {
    clearAudioRecording();
    const wavBlob = createSimulatedWavBlob(1.4);
    const nextUrl = URL.createObjectURL(wavBlob);
    setAudioUrl(nextUrl);
    setIsSimulatedAudio(true);
    setHasVoiceRecording(true);
    setVoicePreviewText(SAMPLE_VOICE_TRANSCRIPTS[state.detectedLanguage || language]);
    setIsEditingVoicePreview(false);
  };

  // Chat Message Submission + Assistant Triage Turn
  const sendChatTurn = (rawText: string) => {
    const trimmed = rawText.trim();
    if (!trimmed) return;

    const { maskedText, hadPii } = maskPiiInText(trimmed);
    const detectedLang = state.detectedLanguage || language;

    const citizenMsg: IntakeChatMessage = {
      id: `msg-u-${Date.now()}`,
      sender: 'citizen',
      text: maskedText,
      hadPiiMasked: hadPii,
      timestamp: formatTimeStamp(),
      detectedLang,
    };

    const nextTaluka = state.taluka || INTAKE_FEATURE_FLAGS.DEFAULT_TALUKA;

    patchDraft({
      detectedLanguage: detectedLang,
      chatMessages: [...state.chatMessages, citizenMsg],
    });
    setStepErrors((errs) => ({ ...errs, description: undefined }));
    setChatInput('');
    setChatThinking(true);
    setChatFallbackVisible(false);

    if (chatThinkTimerRef.current) clearTimeout(chatThinkTimerRef.current);
    if (chatTimeoutGuardRef.current) clearTimeout(chatTimeoutGuardRef.current);

    chatTimeoutGuardRef.current = setTimeout(() => {
      setChatFallbackVisible(true);
    }, INTAKE_FEATURE_FLAGS.CHAT_TIMEOUT_MS);

    chatThinkTimerRef.current = setTimeout(async () => {
      let replyText = '';
      try {
        if (!ENABLE_BACKEND_API) throw new Error('Chat requires the local backend.');
        const response = await fetch(`${API_BASE_URL}/chat`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...(intakeSession && { 'X-Session-Id': intakeSession }) },
          signal: AbortSignal.timeout(180_000),
          body: JSON.stringify({
            text: maskedText,
            excludeTelemetry: privateDraft,
            language: detectedLang,
            context: maskPiiInText(state.description).maskedText,
            collectOptionalDetails: true,
            categoryOptions: categories.map((category) => ({
              id: category.category_id,
              category: category.category,
              subcategory: category.subcategory,
              department: category.responsible_department,
              defaultPriority: category.default_priority,
            })),
            talukaOptions: talukas,
            localityOptions: chatLocalityOptions,
            knownDetails: {
              categoryId: state.categoryId || undefined,
              taluka: nextTaluka,
              locality: state.locality || undefined,
              landmark: state.landmark || undefined,
              description: maskPiiInText(state.description).maskedText,
              priority: state.priority,
              priorityConfirmed: state.priorityConfirmed,
              answers: state.answers,
              skippedFields: state.skippedFields,
              askedCounts: state.askedCounts,
              lastAskedField: state.lastAskedField ?? undefined,
            },
            history: state.chatMessages.slice(-32).map((message) => ({
              role: message.sender,
              text: message.text.slice(0, 800),
            })),
          }),
        });
        const payload = await response.json().catch(() => null) as {
          data?: {
            reply?: string;
            multiIssueDetected?: boolean;
            manualOnly?: boolean;
            safetyFlagged?: boolean;
            protectedFiling?: boolean;
            requiresHumanReview?: boolean;
            description?: string;
            categoryId?: string | null;
            taluka?: string;
            locality?: string | null;
            landmark?: string | null;
            priority?: PriorityLevel;
            priorityConfirmed?: boolean;
            categoryAutoSelected?: boolean;
            answers?: Record<string, string | number | boolean>;
            skippedFields?: string[];
            deferredFields?: string[];
            askedCounts?: Record<string, number>;
            lastAskedField?: string | null;
            activeSlot?: {
              id: string;
              importance: 'required' | 'policy_required' | 'optional';
              prompt: string;
              type: 'text' | 'integer' | 'boolean' | 'enum';
              constraint: string;
              status: 'empty' | 'filled' | 'invalid' | 'deferred' | 'skipped';
              answerAttempts: number;
            } | null;
            fieldSlots?: Array<{
              id: string;
              importance: 'required' | 'policy_required' | 'optional';
              prompt: string;
              type: 'text' | 'integer' | 'boolean' | 'enum';
              constraint: string;
              status: 'empty' | 'filled' | 'invalid' | 'deferred' | 'skipped';
              answerAttempts: number;
            }>;
            draftReadiness?: 'collecting' | 'needs_manual_completion' | 'ready_to_submit';
            nextQuestion?: PolicyQuestion | null;
            suggestedCategories?: Array<{ id: string; category: string; subcategory: string; department: string }>;
            policyVersion?: string;
          };
          error?: {
            code?: string;
            message?: string;
            retryable?: boolean;
          };
        } | null;
        if (response.status === 503 && payload?.error?.code === 'PRIVACY_SERVICE_UNAVAILABLE') {
          const msg = payload.error.message || PRIVACY_UNAVAILABLE_MESSAGE;
          setPrivacyError(msg);
          throw new Error(msg);
        }
        if (!response.ok || !payload?.data?.reply) {
          throw new Error('Chat model response was unavailable.');
        }

        const categoryId = payload.data.categoryId ?? '';
        const aiCategory = categoryId
          ? categories.find((category) => category.category_id === categoryId)
          : undefined;
        if (categoryId && !aiCategory) {
          await refreshCategories();
          throw new Error('Chat model selected an unknown category.');
        }

        if (payload.data.policyVersion && payload.data.policyVersion !== categories[0]?.policy_version) {
          void refreshCategories();
        }

        patchDraft({
          description: payload.data.description ?? state.description,
          categoryId,
          priority: payload.data.priority ?? (
            categoryId !== state.categoryId && aiCategory
              ? aiCategory.default_priority
              : state.priority
          ),
          priorityConfirmed: payload.data.priorityConfirmed ?? state.priorityConfirmed,
          taluka: payload.data.taluka ?? nextTaluka,
          locality: payload.data.locality ?? '',
          landmark: payload.data.landmark ?? '',
          answers: payload.data.answers ?? state.answers,
          skippedFields: payload.data.skippedFields ?? state.skippedFields,
          askedCounts: payload.data.askedCounts ?? state.askedCounts,
          lastAskedField: payload.data.lastAskedField ?? null,
        });
        setChatNextQuestion(payload.data.nextQuestion ?? null);
        setChatActiveSlot(payload.data.activeSlot ?? null);
        setChatFieldSlots(payload.data.fieldSlots ?? []);
        setChatDraftReadiness(payload.data.draftReadiness ?? 'collecting');
        setChatDeferredFields(payload.data.deferredFields ?? []);
        setChatIntInput('');
        setChatIntError(null);
        setChatSuggestedCategories(
          categoryId ? [] : (payload.data.suggestedCategories ?? []),
        );

        const assistantReply = payload.data.reply.trim();
        replyText = assistantReply.startsWith('{') || assistantReply.startsWith('[')
          || /(?:^|\s)\{\s*"(?:type|message|error)"\s*:/i.test(assistantReply)
          ? {
              en: 'Your new draft is being prepared. Please review the details below.',
              hi: 'आपका नया मसौदा तैयार किया जा रहा है। कृपया नीचे दिए गए विवरण देखें।',
              mr: 'तुमचा नवीन मसुदा तयार होत आहे. कृपया खालील तपशील तपासा.',
            }[detectedLang]
          : assistantReply;
        if (payload.data.protectedFiling) setAnonymous(true);
        setChatSafetyFlagged(Boolean(payload.data.safetyFlagged || payload.data.manualOnly));
      } catch {
        replyText = {
          en: 'The chat assistant is temporarily unavailable. Please retry in a moment or continue with the complaint form.',
          hi: 'चैट सहायक अभी उपलब्ध नहीं है। कृपया थोड़ी देर बाद फिर कोशिश करें या शिकायत फ़ॉर्म से आगे बढ़ें।',
          mr: 'चॅट सहाय्यक सध्या उपलब्ध नाही. कृपया थोड्या वेळाने पुन्हा प्रयत्न करा किंवा तक्रार फॉर्ममधून पुढे जा.',
        }[detectedLang];
      }

      if (chatTimeoutGuardRef.current) clearTimeout(chatTimeoutGuardRef.current);
      setChatThinking(false);
      setChatFallbackVisible(false);

      const assistantMsg: IntakeChatMessage = {
        id: `msg-a-${Date.now()}`,
        sender: 'assistant',
        text: replyText,
        timestamp: formatTimeStamp(),
        detectedLang,
      };

      setChatMessages((prev) => [...prev, assistantMsg]);
    }, INTAKE_FEATURE_FLAGS.CHAT_THINKING_MS);
  };

  const handleConfirmVoicePreview = () => {
    const finalVoiceText = voicePreviewText.trim();
    if (!finalVoiceText) return;

    if (state.mode === 'chat') {
      setChatVoiceOpen(false);
      sendChatTurn(finalVoiceText);
    } else {
      const { maskedText } = maskPiiInText(finalVoiceText);
      const nextDesc = state.description.trim()
        ? `${state.description.trim()}\n${maskedText}`
        : maskedText;
      setDescription(nextDesc);
      if (nextDesc.trim().length >= 10) {
        setStepErrors((errs) => ({ ...errs, description: undefined }));
      }
    }
    setVoicePreviewText('');
    setIsEditingVoicePreview(false);
  };

  // Attachments (5 MB cap)
  const handleFilesSelected = (e: ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    const validNames: string[] = [];
    let hasOversized = false;

    Array.from(files).forEach((file) => {
      if (file.size > INTAKE_LIMITS.maxAttachmentBytes) {
        hasOversized = true;
      } else {
        attachedFiles.current.set(file.name, file);
        validNames.push(file.name);
      }
    });

    setAttachmentError(hasOversized ? t.intake.attachments.fileTooLargeError : null);
    if (validNames.length > 0) {
      setAttachmentNames((prev) => Array.from(new Set([...prev, ...validNames])));
    }
    e.target.value = '';
  };

  const handleRemoveAttachment = (nameToRemove: string) => {
    attachedFiles.current.delete(nameToRemove);
    setAttachmentNames((prev) => prev.filter((name) => name !== nameToRemove));
  };

  const [isOnline, setIsOnline] = useState(() => navigator.onLine);
  const [otpPending, setOtpPending] = useState(false);
  const [draftsModalOpen, setDraftsModalOpen] = useState(false);
  const [savedUserDrafts, setSavedUserDrafts] = useState<SavedIntakeDraft[]>(() => {
    const initial = getSession();
    return initial?.user_id ? listSavedUserDrafts(initial.user_id) : [];
  });
  useEffect(
    () =>
      subscribeSession((next) => {
        setSession(next);
        setSavedUserDrafts(next?.user_id ? listSavedUserDrafts(next.user_id) : []);
      }),
    []
  );
  const isLoggedIn = session?.role === 'citizen' && Boolean(session.user_id);
  const refreshUserDrafts = (userId?: string | null) => {
    setSavedUserDrafts(userId ? listSavedUserDrafts(userId) : []);
  };
  useEffect(() => {
    const updateOnline = () => setIsOnline(navigator.onLine);
    window.addEventListener('online', updateOnline);
    window.addEventListener('offline', updateOnline);
    return () => {
      window.removeEventListener('online', updateOnline);
      window.removeEventListener('offline', updateOnline);
    };
  }, []);
  const lastAutosavedSnapshotRef = useRef<string | null>(null);
  useEffect(() => {
    const userId = session?.role === 'citizen' ? session.user_id : undefined;
    const hasDraftContent = Boolean(
      state.description.trim() ||
      state.categoryId ||
      state.locality.trim() ||
      state.landmark.trim() ||
      Object.keys(state.answers).length > 0
    );
    if (privateDraft || !hasDraftContent) {
      lastAutosavedSnapshotRef.current = null;
      return;
    }

    const snapshot = JSON.stringify({
      userId: userId ?? '',
      mode: state.mode,
      categoryId: state.categoryId,
      priority: state.priority,
      detectedLanguage: state.detectedLanguage,
      taluka: state.taluka,
      locality: state.locality,
      landmark: state.landmark,
      description: state.description,
      answers: state.answers,
    });
    // Do not auto-dismiss a freshly restored draft banner before the user makes an edit.
    if (lastAutosavedSnapshotRef.current === null && draftRestored) {
      lastAutosavedSnapshotRef.current = snapshot;
      return;
    }
    if (snapshot === lastAutosavedSnapshotRef.current) return;

    const timer = window.setTimeout(() => {
      lastAutosavedSnapshotRef.current = snapshot;
      void persistDraftNow(false, userId).then(() => {
        if (userId && getSession()?.user_id === userId) {
          setSavedUserDrafts(listSavedUserDrafts(userId));
        }
      });
    }, isOnline ? 1000 : 500);
    return () => window.clearTimeout(timer);
  }, [
    draftRestored,
    isOnline,
    privateDraft,
    persistDraftNow,
    session?.role,
    session?.user_id,
    state.answers,
    state.categoryId,
    state.description,
    state.detectedLanguage,
    state.landmark,
    state.locality,
    state.mode,
    state.priority,
    state.taluka,
  ]);
  const verified = ENABLE_BACKEND_API ? session?.role === 'citizen' : state.otpVerified;
  const identifier = ENABLE_BACKEND_API && verified ? session?.display_name ?? '' : state.contactPhone;

  const handleSendOtp = async () => {
    const clean = state.contactPhone.replace(/\D/g, '');
    if (clean.length !== 12) {
      setOtpError(p2.otpInvalidPhoneError);
      return;
    }
    setOtpError(null);
    setOtpPending(true);
    try {
      if (ENABLE_BACKEND_API) setOtpDelivery(await requestOtp(clean));
      else setDemoOtp('123456');
      setOtpInput('');
      setOtpSent(true);
    } catch (error) {
      setOtpError(error instanceof Error ? error.message : 'OTP request failed');
    } finally {
      setOtpPending(false);
    }
  };

  const handleVerifyOtp = async () => {
    const cleanOtp = otpInput.trim();
    if (!/^\d{6}$/.test(cleanOtp)) { setOtpError('Enter a six-digit OTP'); return; }
    setOtpPending(true);
    setOtpError(null);
    try {
      const digits = state.contactPhone.replace(/\D/g, '');
      if (ENABLE_BACKEND_API) await verifyOtp(digits, cleanOtp);
      else {
        if (cleanOtp !== demoOtp) throw new Error('Invalid preview OTP');
        loginAsCitizen(undefined, 'XXXX-XXXX-' + digits.slice(-4));
        setOtpVerified(true);
      }
      setDemoOtp(null);
      setOtpInput('');
    } catch (error) {
      setOtpError(error instanceof Error ? error.message : 'Verification failed');
    } finally {
      setOtpPending(false);
    }
  };

  // Form Step Validation
  const validateStep1 = (): boolean => {
    if (state.description.trim().length < 10) {
      setStepErrors({ description: t.intake.validation.descRequiredError });
      descRef.current?.focus();
      return false;
    }
    setStepErrors({});
    return true;
  };

  const validateStep2 = (): boolean => {
    const errs: StepErrors = {};
    if (!state.taluka) {
      errs.taluka = t.intake.validation.wardRequiredError;
    }
    if (!state.locality.trim()) {
      errs.locality = t.intake.validation.wardRequiredError;
    }
    if (!state.categoryId) {
      errs.category = t.intake.validation.categoryRequiredError;
    }
    if (errs.taluka || errs.locality || errs.category) {
      setStepErrors(errs);
      if (errs.taluka) talukaRef.current?.focus();
      else if (errs.locality) localityRef.current?.focus();
      else categorySelectRef.current?.focus();
      return false;
    }
    setStepErrors({});
    return true;
  };

  const handleNextStep = () => {
    if (currentStep === 1 && validateStep1()) {
      setCurrentStep(2);
    } else if (currentStep === 2 && validateStep2()) {
      setCurrentStep(3);
    }
  };

  const handleStepClick = (targetStep: 1 | 2 | 3) => {
    if (targetStep === currentStep) return;
    if (targetStep < currentStep) {
      setStepErrors({});
      setCurrentStep(targetStep);
      return;
    }
    if (targetStep === 2 && validateStep1()) {
      setCurrentStep(2);
      return;
    }
    if (targetStep === 3 && validateStep1() && validateStep2()) {
      setCurrentStep(3);
    }
  };

  // Final Submit (shared by Chat Draft Card & Form Step 3)
  const handleFinalSubmit = async () => {
    if (preparing) return;
    const errs: StepErrors = {};
    if (state.description.trim().length < 10) {
      errs.description = t.intake.validation.descRequiredError;
    }
    if (!state.locality.trim()) {
      errs.locality = t.intake.validation.wardRequiredError;
    }
    if (!state.categoryId) {
      errs.category = t.intake.validation.categoryRequiredError;
    }
    if (!state.isConfirmed) {
      errs.confirm = t.intake.validation.confirmRequiredError;
    }
    if (ENABLE_BACKEND_API && !Object.keys(errs).length) {
      setPreparing(true);
      try {
        const safe = await prepareDraft(state);
        if (!safe || safe.unavailable) {
          setReviewText(null);
          setSaveError(null);
          setPrivacyError(PRIVACY_UNAVAILABLE_MESSAGE);
          setReviewDialogOpen(true);
          return;
        }
        setPrivacyError(null);
        setReviewText(safe);
      } catch (error) {
        setReviewText(null);
        setSaveError(null);
        setPrivacyError(
          isPrivacyUnavailableError(error)
            ? (error as ApiError).message || PRIVACY_UNAVAILABLE_MESSAGE
            : PRIVACY_UNAVAILABLE_MESSAGE,
        );
        setReviewDialogOpen(true);
        return;
      } finally {
        setPreparing(false);
      }
    }
    if (
      (ENABLE_BACKEND_API || INTAKE_FEATURE_FLAGS.REQUIRE_OTP) &&
      !state.anonymous &&
      !verified
    ) {
      errs.otp = p2.otpRequiredError;
    }

    if (Object.keys(errs).length > 0) {
      setStepErrors(errs);
      if (errs.confirm) confirmRef.current?.focus();
      return;
    }

    setStepErrors({});
    setSaveError(null);
    setReviewDialogOpen(true);
  };

  // Retry privacy screening while keeping the unsent draft strictly in React memory.
  const handleRetryPrivacyCheck = async () => {
    if (!ENABLE_BACKEND_API || retryingPrivacy || preparing) return;
    setRetryingPrivacy(true);
    try {
      const safe = await prepareDraft(state);
      if (!safe || safe.unavailable) {
        setReviewText(null);
        setPrivacyError(PRIVACY_UNAVAILABLE_MESSAGE);
        return;
      }
      setReviewText(safe);
      setPrivacyError(null);
      setSaveError(null);
      if (!state.anonymous && !verified) {
        setReviewDialogOpen(false);
        setStepErrors((errs) => ({ ...errs, otp: p2.otpRequiredError }));
      }
    } catch (error) {
      setReviewText(null);
      setPrivacyError(
        isPrivacyUnavailableError(error)
          ? (error as ApiError).message || PRIVACY_UNAVAILABLE_MESSAGE
          : PRIVACY_UNAVAILABLE_MESSAGE,
      );
    } finally {
      setRetryingPrivacy(false);
    }
  };

  // Final Confirmation inside Summary Dialog -> creates Grievance & shows Tracking ID
  const handleConfirmGrievance = async () => {
    if (submittingGrievanceRef.current || (ENABLE_BACKEND_API && privacyError)) return;
    submittingGrievanceRef.current = true;
    setSaving(true);
    setSaveError(null);
    const isProtected = Boolean(state.anonymous || selectedCategory?.identity_hiding);
    const slaDays = selectedCategory?.sla_days ?? 3;
    const urgencyLevel: UrgencyLevel = priorityToUrgency(state.priority);

    try {
      const district = state.taluka || INTAKE_FEATURE_FLAGS.DEFAULT_TALUKA;
      let created: Pick<GrievanceRecord, 'id' | 'district' | 'urgency'>;
      if (ENABLE_BACKEND_API) {
        const form = new FormData();
        for (const name of state.attachmentNames) {
          const file = attachedFiles.current.get(name);
          if (!file) {
            setSaveError(filing.attachment);
            return;
          }
          form.append('files', file);
        }
        form.append('details', JSON.stringify({
          description: state.description, categoryId: state.categoryId, taluka: district,
          answers: state.answers, policyVersion: selectedCategory?.policy_version,
          locality: state.locality, landmark: state.landmark, priority: state.priority,
          language: state.detectedLanguage || language, protectedFiling: isProtected,
        }));
        const { grievance, privateReceipt: secret } = await api<{
          grievance: { id: string }; privateReceipt?: string;
        }>('grievances', form);
        if (typeof grievance?.id !== 'string' || !grievance.id.trim()) {
          setSaveError(filing.unknown);
          return;
        }
        created = { id: grievance.id.trim(), district, urgency: urgencyLevel };
        setPrivateReceipt(secret ?? '');
      } else {
        created = submitGrievance({
          description: privateDraft ? '[Protected demo]' : state.description,
          district,
          ward: privateDraft ? '' : state.locality,
          landmark: privateDraft ? '' : state.landmark,
          category: state.categoryId,
          urgency: urgencyLevel,
          slaHours: slaDays * 24,
          slaText: `${slaDays} ${p2.slaUnitDays}`,
          language: state.detectedLanguage || language,
          anonymous: privateDraft,
          attachmentNames: privateDraft ? [] : state.attachmentNames,
        });

        appendAuditLog({
          actor_id: privateDraft ? 'PROTECTED_CITIZEN' : 'CITIZEN_PORTAL',
          actor_role: 'citizen',
          action: 'INTAKE_SUBMIT',
          target_id: created.id,
          target_type: 'case',
          category_id: selectedCategory?.category_id,
          department_id: selectedCategory?.responsible_department_id,
          sensitive_flag: privateDraft,
          details_summary: privateDraft ? 'Protected demo ticket created.'
            : `Submitted ${state.categoryId} (${state.taluka} / ${state.locality}) via ${state.mode} mode.`,
        });
      }

      clearPersistedDraft();
      setPrivacyError(null);
      setReviewDialogOpen(false);
      setSubmittedCategoryRow(selectedCategory);
      setSubmittedRecord(created);
      setSubmissionSuccess(true);
    } catch (error) {
      if (!ENABLE_BACKEND_API) setSaveError(filing.storage);
      else if (isPrivacyUnavailableError(error)) {
        setSaveError(null);
        setPrivacyError((error as ApiError).message || PRIVACY_UNAVAILABLE_MESSAGE);
      } else if (error instanceof ApiError && error.status === 401) setSaveError(filing.expired);
      else if (error instanceof ApiError && error.status >= 400 && error.status < 500) setSaveError(error.message);
      else if (error instanceof ApiError && error.status >= 500) setSaveError(filing.failed);
      else setSaveError(filing.unknown);
    } finally {
      setSaving(false);
      submittingGrievanceRef.current = false;
    }
  };

  const handleCopyTicket = async () => {
    if (!submittedRecord?.id) return;
    const ok = await copyToClipboard(submittedRecord.id);
    if (!ok) return;
    setCopiedTicket(true);
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    copyTimerRef.current = setTimeout(() => setCopiedTicket(false), 2500);
  };

  const handleCopyReceipt = async () => {
    if (!privateReceipt) return;
    const ok = await copyToClipboard(privateReceipt);
    if (!ok) return;
    setCopiedReceipt(true);
    if (receiptCopyTimerRef.current) clearTimeout(receiptCopyTimerRef.current);
    receiptCopyTimerRef.current = setTimeout(() => setCopiedReceipt(false), 2500);
  };

  // Keyboard tablist navigation
  const handleModeTabKeyDown = (e: ReactKeyboardEvent<HTMLButtonElement>) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      const next = state.mode === 'chat' ? 'form' : 'chat';
      setMode(next);
      if (next === 'chat') chatTabRef.current?.focus();
      else formTabRef.current?.focus();
    }
  };

  const handleFormInputTabKeyDown = (e: ReactKeyboardEvent<HTMLButtonElement>) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      const next = formInputMode === 'type' ? 'voice' : 'type';
      setFormInputMode(next);
      if (next === 'type') typeTabRef.current?.focus();
      else voiceTabRef.current?.focus();
    }
  };

  // Derived UI helpers
  const step1Valid = state.description.trim().length >= 10;
  const step2Valid = state.locality.trim().length > 0 && state.categoryId !== '';
  const hasValidationErrors = Boolean(
    stepErrors.description ||
      stepErrors.taluka ||
      stepErrors.locality ||
      stepErrors.category ||
      stepErrors.confirm ||
      stepErrors.otp
  );

  const stepperItems: Array<{
    step: 1 | 2 | 3;
    n: string;
    label: string;
    shortLabel: string;
    active: boolean;
    done: boolean;
  }> = [
    {
      step: 1,
      n: '01',
      label: t.intake.stepper.step1,
      shortLabel: t.intake.stepper.step1Short,
      active: currentStep === 1,
      done: step1Valid && currentStep > 1,
    },
    {
      step: 2,
      n: '02',
      label: t.intake.stepper.step2,
      shortLabel: t.intake.stepper.step2Short,
      active: currentStep === 2,
      done: step2Valid && currentStep > 2,
    },
    {
      step: 3,
      n: '03',
      label: t.intake.stepper.step3,
      shortLabel: t.intake.stepper.step3Short,
      active: currentStep === 3,
      done: submissionSuccess,
    },
  ];

  const urgencyInfo = t.intake.urgencyOptions[priorityToUrgency(state.priority)];
  const draftControl = privateDraft ? (
    <p className="max-w-xs text-xs leading-relaxed text-slate-700">{filing.privateDraft}</p>
  ) : (
    <div>
      <button
        type="button"
        onClick={() => {
          const citizenId = isLoggedIn ? session?.user_id : undefined;
          void persistDraftNow(true, citizenId).then(() => {
            if (citizenId && getSession()?.user_id === citizenId) {
              refreshUserDrafts(citizenId);
            }
          });
        }}
        className="min-h-[44px] w-full whitespace-nowrap py-2 px-4 rounded-xl bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 font-bold text-xs flex items-center justify-center gap-2 cursor-pointer"
      >
        <DocumentGovIcon className="w-4 h-4 text-slate-600 shrink-0" />
        {t.intake.declaration.saveDraftBtn}
      </button>
      {!isLoggedIn && (
        <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
          {filing.loginToSaveDraft}
        </p>
      )}
      {draftSaveFailed && <p role="alert" className="mt-1 text-xs text-red-800">{filing.draftFailed}</p>}
    </div>
  );
  const submittedUrgencyInfo =
    t.intake.urgencyOptions[submittedRecord?.urgency ?? priorityToUrgency(state.priority)] ??
    urgencyInfo;

  // Quick locality chips for Chat Mode (top 5 localities in selected taluka)
  const quickChatLocalities = useMemo(() => {
    const locs = localities.length > 0 ? localities : getLocalitiesByTaluka('Nanded');
    return locs.slice(0, 5);
  }, [localities]);

  const langDisplayMap: Record<SpeechLanguage, string> = {
    auto: { en: 'Auto-detect', hi: 'स्वतः पहचानें', mr: 'आपोआप ओळखा' }[language],
    en: 'English',
    hi: 'हिन्दी',
    mr: 'मराठी',
  };

  // Shared Honest Voice Recorder UI block
  const renderVoiceRecorderPanel = () => (
    <div className="p-4 sm:p-5 rounded-xl bg-orange-50/70 border border-orange-200 space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={handleToggleVoiceRecording}
            disabled={openingMic || isTranscribing}
            aria-label={isRecording ? t.intake.voice.stopBtn : t.intake.voice.startBtn}
            className={`min-w-[44px] min-h-[44px] w-11 h-11 rounded-full flex items-center justify-center text-white shrink-0 transition-colors ${
              isRecording
                ? 'bg-red-700 hover:bg-red-800 animate-pulse'
                : 'bg-[#C2410C] hover:bg-[#9A3412]'
            }`}
          >
            {isRecording ? (
              <span className="w-3.5 h-3.5 rounded-xs bg-white" aria-hidden="true" />
            ) : (
              <MicrophoneGovIcon className="w-5 h-5" />
            )}
          </button>
          <div>
            <p className="text-sm font-bold text-[#0B2545]">
              {isRecording ? t.intake.voice.recordingTitle : t.intake.voice.title}
            </p>
            <p className="text-xs text-slate-700 mt-0.5">
              {isRecording
                ? `${t.intake.voice.recordingActivePrefix} • ${formatSeconds(recordingSeconds)}`
                : autoSpeech
                  ? t.intake.voice.speakHint
                  : `${t.intake.voice.speakPromptPrefix} ${langDisplayMap[speechLanguage]}. ${t.intake.voice.speakHint}`}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label={{ en: 'Spoken language', hi: 'बोली जाने वाली भाषा', mr: 'बोलण्याची भाषा' }[language]}
            className="h-11 rounded-lg border border-orange-300 bg-white px-2 text-sm font-semibold text-[#0B2545]"
            value={speechLanguage}
            disabled={openingMic || isRecording || isTranscribing}
            onChange={event => {
              const code = event.target.value as SpeechLanguage;
              setAutoSpeech(code === 'auto');
              if (code !== 'auto') setDetectedLanguage(code);
            }}
          >
            {(['auto', 'en', 'hi', 'mr'] as const).map(code => (
              <option key={code} value={code}>{langDisplayMap[code]}</option>
            ))}
          </select>
          <button
            type="button"
            onClick={handleToggleVoiceRecording}
            disabled={openingMic || isTranscribing}
            className={`min-h-[44px] px-4 py-2.5 rounded-lg text-xs font-bold whitespace-nowrap transition-colors cursor-pointer ${
              isRecording
                ? 'bg-red-700 hover:bg-red-800 text-white'
                : 'bg-white border border-orange-300 hover:border-[#C2410C] text-[#0B2545]'
            }`}
          >
            {isRecording
              ? t.intake.voice.stopBtn
              : hasVoiceRecording
                ? t.intake.voice.recordAgainBtn
                : t.intake.voice.startBtn}
          </button>
        </div>
      </div>

      {micUnavailable && !hasVoiceRecording && (
        <div role="status" className="p-3.5 rounded-xl bg-white border border-amber-300 space-y-2.5">
          <div className="flex items-start gap-2.5">
            <ExclamationTriangleIcon className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
            <div>
              <p className="text-xs font-bold text-[#0B2545]">
                {t.intake.voice.micUnavailableTitle}
              </p>
              <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                {t.intake.voice.micUnavailableDesc}
              </p>
            </div>
          </div>
          {!ENABLE_BACKEND_API && <button
            type="button"
            onClick={handleInsertDemoVoice}
            className="min-h-[44px] px-4 py-2 rounded-lg bg-[#0B2545] hover:bg-[#102E54] text-white text-xs font-bold transition-colors"
          >
            {t.intake.voice.insertDemoVoiceBtn}
          </button>}
        </div>
      )}

      {asrError && !isTranscribing && (
        <div role="alert" className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-900">
          {asrError}
        </div>
      )}

      {hasVoiceRecording && audioUrl && (
        <div className="pt-3 border-t border-orange-200 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-[#0B2545]">
              {t.intake.voice.playbackLabel}
            </span>
            {isSimulatedAudio && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-amber-100 text-amber-950 border border-amber-300 text-xs font-semibold">
                <ExclamationTriangleIcon className="w-3.5 h-3.5 shrink-0" />
                <span>{t.intake.voice.simulatedBadge}</span>
              </span>
            )}
            {asrMeta && !isTranscribing && (
              <span
                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md border text-xs font-semibold ${
                  asrMeta.lidUncertain
                    ? 'bg-amber-50 text-amber-900 border-amber-300'
                    : 'bg-emerald-50 text-emerald-900 border-emerald-200'
                }`}
              >
                <span>
                  Indic-Transcribe • {asrMeta.language.toUpperCase()}
                  {asrMeta.autoDetected
                    ? ` (Auto${typeof asrMeta.confidence === 'number' ? ` ${Math.round(asrMeta.confidence * 100)}%` : ''})`
                    : ' (Manual)'}
                  {asrMeta.executionProvider ? ` • ${asrMeta.executionProvider.toUpperCase()}` : ''}
                  {asrMeta.latencyMs ? ` • ${(asrMeta.latencyMs / 1000).toFixed(1)}s` : ''}
                </span>
              </span>
            )}
          </div>
          {asrMeta?.lidUncertain && !isTranscribing && (
            <p role="status" className="text-xs font-medium text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
              Language detection was uncertain
              {asrMeta.lidCandidates && asrMeta.lidCandidates.length > 0
                ? ` (${asrMeta.lidCandidates
                    .slice(0, 3)
                    .map((c) => `${c.lang.toUpperCase()} ${Math.round(c.probability * 100)}%`)
                    .join(', ')})`
                : ''}
              . For best script accuracy, select English, हिन्दी, or मराठी manually and record again.
            </p>
          )}
          <audio
            controls
            src={audioUrl}
            aria-label={t.intake.voice.playbackLabel}
            className="w-full h-11"
          />

          {isTranscribing && (
            <div role="status" className="p-3 rounded-xl bg-white border border-orange-200 flex items-center gap-2.5 text-xs font-semibold text-[#0B2545]">
              <span className="w-3.5 h-3.5 rounded-full border-2 border-[#C2410C] border-t-transparent animate-spin shrink-0" />
              <span>Transcribing audio locally with Indic-Transcribe…</span>
            </div>
          )}

          {/* Voice Transcript Confirmation Bubble (Edit / Looks right) */}
          {voicePreviewText && (
            <div className="p-3.5 rounded-xl bg-white border border-slate-300 space-y-2.5">
              <p className="text-xs font-bold text-[#0B2545]">{p2.voiceConfirmTitle}</p>
              {isEditingVoicePreview ? (
                <textarea
                  rows={3}
                  value={voicePreviewText}
                  onChange={(e) => setVoicePreviewText(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:border-[#0B2545]"
                />
              ) : (
                <p className="text-sm text-slate-800 bg-slate-50 p-2.5 rounded-lg border border-slate-300">
                  {voicePreviewText}
                </p>
              )}
              <div className="flex flex-wrap items-center gap-2">
                {!isEditingVoicePreview ? (
                  <button
                    type="button"
                    onClick={() => setIsEditingVoicePreview(true)}
                    className="min-h-[44px] px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-800"
                  >
                    {p2.voiceEditBtn}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setIsEditingVoicePreview(false)}
                    className="min-h-[44px] px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-800"
                  >
                    {p2.voiceSaveEditBtn}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void handleCopyTranscript()}
                  className="min-h-[44px] px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-800 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {copiedTranscript ? (
                    <>
                      <ClipboardDocumentCheckIcon className="w-4 h-4 text-emerald-700 shrink-0" />
                      <span className="text-emerald-800">Copied</span>
                    </>
                  ) : (
                    <>
                      <ClipboardDocumentIcon className="w-4 h-4 text-slate-600 shrink-0" />
                      <span>Copy</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={handleConfirmVoicePreview}
                  className="min-h-[44px] px-4 py-2 rounded-lg bg-[#0B2545] hover:bg-[#102E54] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <CheckIcon className="w-4 h-4 shrink-0" />
                  <span>{p2.voiceLooksRightBtn}</span>
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );

  // Shared Nanded Location Selector Block
  const renderNandedLocationFields = (idPrefix: string) => (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
      <div className="space-y-2">
        <label
          htmlFor={`${idPrefix}-district`}
          className="block text-xs sm:text-sm font-bold text-slate-800"
        >
          {t.intake.section2.districtLabel}
        </label>
        <select
          id={`${idPrefix}-district`}
          value="Nanded"
          onChange={() => {
            // Nanded is the only supported district jurisdiction
          }}
          className="w-full min-h-[44px] bg-white border border-slate-300 rounded-xl px-3.5 text-sm font-semibold text-[#0B2545] focus:outline-none focus:border-[#0B2545] focus:ring-4 focus:ring-[#0B2545]/10"
        >
          <option value="Nanded">{p2.districtFixedValue}</option>
        </select>
      </div>

      {/* Automatic Location Detection Button */}
      <div className="flex items-end">
        <button
          type="button"
          onClick={handleDetectLocation}
          disabled={geoDetecting}
          className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-[#0B2545] hover:bg-[#C2410C] disabled:opacity-60 text-white text-xs font-semibold transition-colors duration-[260ms] ease-in-out cursor-pointer"
        >
          <MapPinGovIcon className="w-4 h-4 shrink-0" />
          <span>{geoDetecting ? 'Detecting Location...' : 'Detect Location Automatically'}</span>
        </button>
      </div>

      {geoMessage && (
        <div
          role="status"
          className={`rounded-xl border px-3.5 py-2 text-xs font-medium flex items-center gap-2 ${
            geoMessage.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-300 text-rose-900'
          }`}
        >
          <span>{geoMessage.text}</span>
        </div>
      )}

      <div className="space-y-2">
        <label
          htmlFor={`${idPrefix}-taluka`}
          className="block text-xs sm:text-sm font-bold text-slate-800"
        >
          {p2.talukaLabel}{' '}
          <span className="text-[#C2410C]" aria-hidden="true">
            *
          </span>
        </label>
        <select
          ref={idPrefix === 'form' ? talukaRef : undefined}
          id={`${idPrefix}-taluka`}
          required
          aria-invalid={Boolean(stepErrors.taluka)}
          value={state.taluka}
          onChange={(e) => {
            setTaluka(e.target.value);
            if (stepErrors.taluka) setStepErrors((errs) => ({ ...errs, taluka: undefined }));
          }}
          className={`w-full min-h-[44px] bg-white border rounded-xl px-3.5 text-sm text-slate-900 focus:outline-none focus:ring-4 ${
            stepErrors.taluka
              ? 'border-red-600 focus:border-red-700 focus:ring-red-100'
              : 'border-slate-300 focus:border-[#0B2545] focus:ring-[#0B2545]/10'
          }`}
        >
          <option value="">{p2.talukaDefault}</option>
          {talukas.map((tal) => (
            <option key={tal} value={tal}>
              {tal}
            </option>
          ))}
        </select>
        {stepErrors.taluka && (
          <p
            role="alert"
            className="text-xs font-semibold text-red-700 flex items-center gap-1.5"
          >
            <ExclamationCircleIcon className="w-4 h-4 shrink-0" />
            <span>{stepErrors.taluka}</span>
          </p>
        )}
      </div>

      <div className="space-y-2">
        <label
          htmlFor={`${idPrefix}-locality`}
          className="block text-xs sm:text-sm font-bold text-slate-800"
        >
          {p2.localityLabel}{' '}
          <span className="text-[#C2410C]" aria-hidden="true">
            *
          </span>
        </label>
        <select
          ref={idPrefix === 'form' ? localityRef : undefined}
          id={`${idPrefix}-locality`}
          required
          aria-invalid={Boolean(stepErrors.locality)}
          aria-describedby={stepErrors.locality ? `${idPrefix}-locality-error` : undefined}
          value={state.locality}
          onChange={(e) => {
            const nextLoc = e.target.value;
            setLocality(nextLoc);
            if (stepErrors.locality && nextLoc) {
              setStepErrors((errs) => ({ ...errs, locality: undefined }));
            }
          }}
          className={`w-full min-h-[44px] bg-white border rounded-xl px-3.5 text-sm text-slate-900 focus:outline-none focus:ring-4 ${
            stepErrors.locality
              ? 'border-red-600 focus:border-red-700 focus:ring-red-100'
              : 'border-slate-300 focus:border-[#0B2545] focus:ring-[#0B2545]/10'
          }`}
        >
          <option value="">{p2.localityDefault}</option>
          {localities.map((loc) => (
            <option key={loc} value={loc}>
              {loc}
            </option>
          ))}
        </select>
        {stepErrors.locality && (
          <p
            id={`${idPrefix}-locality-error`}
            role="alert"
            className="text-xs font-semibold text-red-700 flex items-center gap-1.5"
          >
            <ExclamationCircleIcon className="w-4 h-4 shrink-0" />
            <span>{stepErrors.locality}</span>
          </p>
        )}
      </div>

      <div className="sm:col-span-2 space-y-2">
        <label
          htmlFor={`${idPrefix}-landmark`}
          className="block text-xs sm:text-sm font-bold text-slate-800"
        >
          {selectedCategory?.questions?.some(q => q.field_id === 'landmark')
            ? (
              <>
                Nearest public landmark <span className="text-red-700" aria-hidden="true">*</span>
              </>
            )
            : t.intake.section2.landmarkLabel}
        </label>
        <input
          id={`${idPrefix}-landmark`}
          type="text"
          value={state.landmark}
          onChange={(e) => setLandmark(e.target.value)}
          placeholder={t.intake.section2.landmarkPlaceholder}
          className="w-full min-h-[44px] bg-white border border-slate-300 rounded-xl px-3.5 text-sm text-slate-900 placeholder:text-slate-500 focus:outline-none focus:border-[#0B2545] focus:ring-4 focus:ring-[#0B2545]/10"
        />
      </div>
    </div>
  );

  // Shared 2-level Searchable Category Master Selector (30 rows)
  const renderCategoryMasterFields = (idPrefix: string) => {
    return (
      <div className="space-y-4">
        {/* Search across 30 categories */}
        <div className="space-y-2">
          <label
            htmlFor={`${idPrefix}-cat-search`}
            className="block text-xs sm:text-sm font-bold text-slate-800"
          >
            {p2.categorySearchLabel.replace(/30|[\u0969][\u0966]/, String(categories.length))}
          </label>
          <div className="relative">
            <MagnifyingGlassIcon
              className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              id={`${idPrefix}-cat-search`}
              type="search"
              value={categorySearch}
              onChange={(e) => setCategorySearch(e.target.value)}
              placeholder={p2.categorySearchPlaceholder}
              className="w-full min-h-[44px] bg-white border border-slate-300 rounded-xl pl-10 pr-3.5 text-sm text-slate-900 placeholder:text-slate-500 focus:outline-none focus:border-[#0B2545] focus:ring-4 focus:ring-[#0B2545]/10"
            />
          </div>
          {categorySearch.trim().length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {filteredCategoryRows.length === 0 ? (
                <p className="text-xs text-slate-600">{p2.noMatchesFound}</p>
              ) : (
                filteredCategoryRows.slice(0, 6).map((row) => (
                  <button
                    key={row.category_id}
                    type="button"
                    onClick={() => {
                      selectCategory(row.category_id);
                      setCategorySearch('');
                      setStepErrors((errs) => ({ ...errs, category: undefined }));
                    }}
                    className={`min-h-[44px] px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors ${
                      state.categoryId === row.category_id
                        ? 'bg-[#0B2545] text-white border-[#0B2545]'
                        : 'bg-white text-slate-800 border-slate-300 hover:border-[#C2410C]'
                    }`}
                  >
                    {row.category} · {row.subcategory}
                  </button>
                ))
              )}
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {/* Level 1: Category Group */}
          <div className="space-y-2">
            <label
              htmlFor={`${idPrefix}-cat-group`}
              className="block text-xs sm:text-sm font-bold text-slate-800"
            >
              {p2.categoryGroupLabel}
            </label>
            <select
              id={`${idPrefix}-cat-group`}
              value={activeCategoryGroup}
              onChange={(e) => {
                const groupName = e.target.value;
                if (!groupName) {
                  selectCategory('');
                  return;
                }
                const firstInGroup = categories.find((c) => c.category === groupName);
                if (firstInGroup) {
                  selectCategory(firstInGroup.category_id);
                  setStepErrors((errs) => ({ ...errs, category: undefined }));
                }
              }}
              className="w-full min-h-[44px] bg-white border border-slate-300 rounded-xl px-3.5 text-sm text-slate-900 focus:outline-none focus:border-[#0B2545] focus:ring-4 focus:ring-[#0B2545]/10"
            >
              <option value="">{p2.categoryGroupDefault}</option>
              {categoryGroups.map((grp) => (
                <option key={grp} value={grp}>
                  {grp}
                </option>
              ))}
            </select>
          </div>

          {/* Level 2: Subcategory (category_id) */}
          <div className="space-y-2">
            <label
              htmlFor={`${idPrefix}-subcategory`}
              className="block text-xs sm:text-sm font-bold text-slate-800"
            >
              {p2.subcategoryLabel}{' '}
              <span className="text-[#C2410C]" aria-hidden="true">
                *
              </span>
            </label>
            <select
              ref={idPrefix === 'form' ? categorySelectRef : undefined}
              id={`${idPrefix}-subcategory`}
              required
              aria-invalid={Boolean(stepErrors.category)}
              aria-describedby={stepErrors.category ? `${idPrefix}-category-error` : undefined}
              value={state.categoryId}
              onChange={(e) => {
                const nextId = e.target.value;
                selectCategory(nextId);
                if (stepErrors.category && nextId) {
                  setStepErrors((errs) => ({ ...errs, category: undefined }));
                }
              }}
              className={`w-full min-h-[44px] bg-white border rounded-xl px-3.5 text-sm text-slate-900 focus:outline-none focus:ring-4 ${
                stepErrors.category
                  ? 'border-red-600 focus:border-red-700 focus:ring-red-100'
                  : 'border-slate-300 focus:border-[#0B2545] focus:ring-[#0B2545]/10'
              }`}
            >
              <option value="">{p2.subcategoryDefault}</option>
              {groupedSubcategories.map(([groupName, rows]) => (
                <optgroup key={groupName} label={groupName}>
                  {rows.map((row) => (
                    <option key={row.category_id} value={row.category_id}>
                      {row.subcategory} ({row.category_id})
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
            {stepErrors.category && (
              <p
                id={`${idPrefix}-category-error`}
                role="alert"
                className="text-xs font-semibold text-red-700 flex items-center gap-1.5"
              >
                <ExclamationCircleIcon className="w-4 h-4 shrink-0" />
                <span>{stepErrors.category}</span>
              </p>
            )}
          </div>

        </div>

        {/* Additional Information (Category Policy Fields) */}
        {selectedCategory && (() => {
          const additionalQuestions =
            selectedCategory.questions?.filter((q) => q.field_id !== 'landmark') ?? [];
          if (!additionalQuestions.length) return null;
          return (
            <div className="p-4 rounded-xl bg-slate-50/70 border border-slate-200">
              <PolicyQuestions
                heading="Additional Information"
                questions={additionalQuestions}
                answers={state.answers}
                onChange={setAnswers}
              />
            </div>
          );
        })()}

        {/* Protected Filing prompt driven strictly by Category Master identity_hiding flag */}
        {selectedCategory?.identity_hiding && !state.anonymous && (
          <div
            role="status"
            className="p-4 rounded-xl bg-slate-50 border border-[#0B2545]/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          >
            <div className="flex items-start gap-2.5">
              <ShieldGovIcon className="w-5 h-5 text-[#C2410C] shrink-0 mt-0.5" />
              <p className="text-xs sm:text-sm font-medium text-[#0B2545] leading-relaxed">
                {p2.chatProtectedPrompt}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setAnonymous(true)}
              className="min-h-[44px] shrink-0 whitespace-nowrap px-4 py-2 rounded-lg bg-[#0B2545] hover:bg-[#102E54] text-white text-xs font-bold transition-colors"
            >
              {p2.chatProtectedEnableBtn}
            </button>
          </div>
        )}
      </div>
    );
  };

  // Standard filings use the verified session. Skip OTP only when anonymous filing is selected.
  const renderOtpSection = (idPrefix: string) => {
    const isProtected = Boolean(state.anonymous);

    if (isProtected) {
      return (
        <div className="p-4 rounded-xl bg-[#0B2545]/5 border border-[#0B2545]/20 flex items-start gap-2.5 text-xs text-[#0B2545]">
          <ShieldGovIcon className="w-4 h-4 text-[#C2410C] shrink-0 mt-0.5" />
          <span className="font-medium leading-relaxed">{p2.otpSkippedProtected}</span>
        </div>
      );
    }

    return (
      <div className="p-4 rounded-xl bg-slate-50 border border-slate-300 space-y-3">
        <div>
          <span className="text-xs sm:text-sm font-bold text-[#0B2545]">{ENABLE_BACKEND_API ? 'Aadhaar OTP (local test)' : p2.otpSectionTitle}</span>
        </div>

        {verified ? (
          <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-emerald-800">
            <CheckCircleGovIcon className="w-4 h-4 text-emerald-700 shrink-0" />
            <span>
              {p2.otpVerifiedBadge} • XXXX-XXXX-{identifier.slice(-4)}
            </span>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex flex-col sm:flex-row gap-2.5">
              <div className="flex-1">
                <label htmlFor={`${idPrefix}-otp-aadhaar`} className="sr-only">
                  {p2.otpPhoneLabel}
                </label>
                <input
                  id={`${idPrefix}-otp-aadhaar`}
                  type="text"
                  inputMode="numeric"
                  maxLength={14}
                  value={state.contactPhone}
                  onChange={(e) => {
                    const digits = e.target.value.replace(/\D/g, '').slice(0, 12);
                    const formatted = digits.replace(/(\d{4})(?=\d)/g, '$1 ');
                    setContactPhone(formatted);
                    setOtpSent(false);
                    setOtpInput('');
                    setOtpError(null);
                  }}
                  placeholder={p2.otpPhonePlaceholder}
                  className="w-full min-h-[44px] bg-white border border-slate-300 rounded-xl px-3.5 font-mono text-sm text-slate-900 placeholder:font-sans placeholder:text-slate-500 focus:outline-none focus:border-[#0B2545]"
                />
              </div>
              <button
                type="button"
                disabled={otpPending} onClick={handleSendOtp}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-[#0B2545] bg-white hover:bg-slate-100 text-xs font-bold text-[#0B2545] whitespace-nowrap"
              >
                {p2.otpSendBtn}
              </button>
            </div>

            <AnimatePresence initial={false}>
              {otpSent && (
                <motion.div
                  key={`${idPrefix}-otp-row`}
                  initial={prefersReduced ? false : { opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={prefersReduced ? undefined : { opacity: 0, height: 0 }}
                  transition={{ duration: 0.22, ease: CIVIC_EASE }}
                  className="overflow-hidden"
                >
                  <div className="flex flex-col sm:flex-row gap-2.5">
                    <div className="flex-1">
                      <label htmlFor={`${idPrefix}-otp-code`} className="sr-only">
                        {ENABLE_BACKEND_API ? '6-digit OTP' : p2.otpCodeLabel}
                      </label>
                      <input
                        id={`${idPrefix}-otp-code`}
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        value={otpInput}
                        onChange={(e) => {
                          setOtpInput(e.target.value);
                          setOtpError(null);
                        }}
                        placeholder={ENABLE_BACKEND_API ? '6-digit OTP' : p2.otpCodeLabel}
                        className="w-full min-h-[44px] bg-white border border-slate-300 rounded-xl px-3.5 text-sm text-slate-900 placeholder:text-slate-500 focus:outline-none focus:border-[#0B2545]"
                      />
                    </div>
                    <button
                      type="button"
                      disabled={otpPending} onClick={handleVerifyOtp}
                      className="min-h-[44px] px-4 py-2 rounded-xl bg-[#0B2545] hover:bg-[#102E54] text-white text-xs font-bold whitespace-nowrap cursor-pointer"
                    >
                      {p2.otpVerifyBtn}
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            <AnimatePresence initial={false}>
              {(otpError || stepErrors.otp) && (
                <motion.p
                  key="otp-error-msg"
                  role="alert"
                  initial={prefersReduced ? false : { opacity: 0, y: -4, height: 0 }}
                  animate={{ opacity: 1, y: 0, height: 'auto' }}
                  exit={prefersReduced ? undefined : { opacity: 0, y: -4, height: 0 }}
                  transition={{ duration: 0.18, ease: CIVIC_EASE }}
                  className="overflow-hidden text-xs font-semibold text-red-700 flex items-center gap-1.5"
                >
                  <ExclamationCircleIcon className="w-4 h-4 shrink-0" />
                  <span>{otpError || stepErrors.otp}</span>
                </motion.p>
              )}
            </AnimatePresence>
            {demoOtp && (
              <p className="text-xs font-bold text-[#0B2545]">OTP: {demoOtp}</p>
            )}
            <p className="text-xs text-slate-600">{ENABLE_BACKEND_API ? (otpSent ? otpDelivery : 'Use a fictional Aadhaar.') : p2.otpDemoHint}</p>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-[#F7F9FC] flex flex-col font-sans text-slate-800 selection:bg-orange-100 selection:text-orange-900">
      <TopGovBar />
      <MainNavbar />

      <AnimatePresence>
        {showDraftSavedToast && (
          <motion.div
            key="draft-saved-toast"
            role="status"
            aria-live="polite"
            initial={prefersReduced ? false : { opacity: 0, y: -12, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={prefersReduced ? undefined : { opacity: 0, y: -10, scale: 0.96 }}
            transition={CIVIC_SPRING}
            className="fixed top-24 right-6 z-50 bg-[#0B2545] text-white px-4 py-3 rounded-xl shadow-xl flex items-center gap-2.5 text-sm"
          >
            <CheckCircleGovIcon className="w-5 h-5 text-emerald-300 shrink-0" />
            <span>{t.intake.draft.savedToast}</span>
          </motion.div>
        )}
      </AnimatePresence>

      <main
        id="main-content"
        className="w-full max-w-7xl mx-auto px-3.5 sm:px-6 lg:px-8 py-5 sm:py-9 flex-1"
      >
        {/* Page Heading + Dual Mode Switcher */}
        <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4 sm:gap-5 mb-5 sm:mb-6">
          <div className="max-w-2xl">
            <h1 className="text-2xl sm:text-4xl font-extrabold text-[#0B2545] tracking-tight leading-tight">
              {t.intake.title}
            </h1>
            <p className="mt-2 text-sm sm:text-base text-slate-600">{t.intake.subtitle}</p>
          </div>

          <div className="w-full lg:w-auto flex flex-col sm:flex-row sm:items-end gap-3">
            {ENABLE_THREE_STEP_FORM && (
              <div className="space-y-1.5">
                <span className="block text-xs font-semibold text-slate-600">{p2.modeLabel}</span>
                <div
                  role="tablist"
                  aria-label={p2.modeLabel}
                  className="flex flex-wrap sm:inline-flex items-center gap-1.5 w-full sm:w-auto sm:h-[52px] bg-white p-1.5 rounded-xl border border-slate-300 shadow-xs"
                >
                  <button
                    ref={chatTabRef}
                    id="mode-tab-chat"
                    type="button"
                    role="tab"
                    aria-selected={state.mode === 'chat'}
                    aria-controls="mode-panel-chat"
                    tabIndex={state.mode === 'chat' ? 0 : -1}
                    onClick={() => setMode('chat')}
                    onKeyDown={handleModeTabKeyDown}
                    className={`h-full min-h-[38px] flex-1 sm:flex-initial px-3 sm:px-4 py-1.5 rounded-lg text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 sm:gap-2 transition-colors sm:whitespace-nowrap cursor-pointer ${
                      state.mode === 'chat'
                        ? 'bg-[#0B2545] text-white shadow-xs'
                        : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <ChatBubbleLeftRightIcon className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{p2.chatTabLabel}</span>
                  </button>

                  <button
                    ref={formTabRef}
                    id="mode-tab-form"
                    type="button"
                    role="tab"
                    aria-selected={state.mode === 'form'}
                    aria-controls="mode-panel-form"
                    tabIndex={state.mode === 'form' ? 0 : -1}
                    onClick={() => setMode('form')}
                    onKeyDown={handleModeTabKeyDown}
                    className={`h-full min-h-[38px] flex-1 sm:flex-initial px-3 sm:px-4 py-1.5 rounded-lg text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 sm:gap-2 transition-colors sm:whitespace-nowrap cursor-pointer ${
                      state.mode === 'form'
                        ? 'bg-[#0B2545] text-white shadow-xs'
                        : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <DocumentTextIcon className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{p2.formTabLabel}</span>
                  </button>
                </div>
              </div>
            )}

            {/* Conditional My Drafts button — rendered only when a user is logged in */}
            {isLoggedIn && (
              <button
                type="button"
                onClick={() => {
                  refreshUserDrafts(session?.user_id);
                  setDraftsModalOpen(true);
                }}
                className="h-[48px] min-h-[44px] w-full sm:w-auto px-4 rounded-xl border border-[#0B2545]/25 bg-white hover:bg-slate-50 text-[#0B2545] text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer shadow-xs"
              >
                <FolderOpenIcon className="w-4 h-4 text-[#0B2545] shrink-0" aria-hidden="true" />
                <span>{MY_DRAFTS_BUTTON_LABEL[language]}</span>
                {savedUserDrafts.length > 0 && (
                  <span className="inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full bg-[#0B2545] text-white text-[11px] font-bold leading-none">
                    {savedUserDrafts.length}
                  </span>
                )}
              </button>
            )}

            <AnonymousFilingButton
              active={state.anonymous}
              label={t.intake.sidebar.anonymousBtn}
              activeLabel={t.intake.sidebar.anonymousActiveBtn}
              onToggle={() => setAnonymous(prev => !prev)}
            />
          </div>
        </div>

        {/* Restored Draft Banner */}
        <AnimatePresence initial={false}>
          {draftRestored && (
            <motion.div
              key="draft-restored-banner"
              initial={prefersReduced ? false : { opacity: 0, height: 0, y: -6 }}
              animate={{ opacity: 1, height: 'auto', y: 0 }}
              exit={prefersReduced ? undefined : { opacity: 0, height: 0, y: -4 }}
              transition={{ duration: 0.22, ease: CIVIC_EASE }}
              className="overflow-hidden mb-6"
            >
              <div
                role="status"
                className="px-4 sm:px-6 py-3 rounded-xl bg-amber-50 border border-amber-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs text-amber-950"
              >
                <span className="flex items-center gap-2 font-semibold">
                  <DocumentGovIcon className="w-4 h-4 text-amber-800 shrink-0" />
                  <span>{t.intake.draft.restoredBanner}</span>
                </span>
                <button
                  type="button"
                  onClick={handleDiscardDraft}
                  className="min-h-[44px] inline-flex items-center gap-1.5 text-amber-900 hover:text-red-700 font-bold underline underline-offset-2 self-start sm:self-auto whitespace-nowrap cursor-pointer"
                >
                  <TrashIcon className="w-4 h-4" />
                  <span>{t.intake.draft.discardBtn}</span>
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* 3:2 Horizontal Split */}
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-6 items-start">
          {/* =========================================================
              LEFT 3 COLUMNS: CHAT ASSISTANT -> DESCRIBE (TYPE + VOICE) -> IMAGES + SUPPORTING FILES
             ========================================================= */}
          <div className="lg:col-span-3 space-y-5">
            {/* =======================================================
                CHAT / VOICE MODE
               ======================================================= */}
            {(!ENABLE_THREE_STEP_FORM || state.mode === 'chat') && (
              <div
                role="tabpanel"
                id="mode-panel-chat"
                aria-labelledby="mode-tab-chat"
                className="space-y-5"
              >
                {/* 1. Chat Assistant Card */}
                <section className="flex flex-col bg-white rounded-2xl border border-slate-300 shadow-xs overflow-hidden">
                  {/* Top Anonymous Banner */}
                  {state.anonymous && (
                    <div className="px-5 sm:px-7 py-3 bg-[#0B2545] text-white border-b border-[#16284F] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs">
                      <span className="flex items-center gap-2 font-semibold">
                        <ShieldGovIcon className="w-4 h-4 text-orange-300 shrink-0" />
                        <span>{t.intake.anonymousBanner.text}</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => setAnonymous(false)}
                        className="min-h-[44px] sm:min-h-0 inline-flex items-center text-orange-200 hover:text-white font-bold underline underline-offset-2 self-start sm:self-auto whitespace-nowrap"
                      >
                        {t.intake.anonymousBanner.disableBtn}
                      </button>
                    </div>
                  )}

                  {/* Chat Header with Detected Language inline */}
                  <div className="px-4 sm:px-6 py-3 sm:py-3.5 border-b border-slate-300 bg-slate-50 flex flex-wrap items-center justify-between gap-2 sm:gap-3">
                    <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
                      <span className="w-2.5 h-2.5 rounded-full bg-emerald-600 shrink-0" aria-hidden="true" />
                      <span className="text-sm sm:text-lg font-extrabold text-[#0B2545] truncate">
                        {p2.chatTabLabel}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                      <label htmlFor="chat-detected-lang" className="sr-only sm:not-sr-only text-xs font-semibold text-slate-600 whitespace-nowrap">
                        {p2.chatDetectedLangLabel}:
                      </label>
                      <select
                        id="chat-detected-lang"
                        value={state.detectedLanguage}
                        disabled={openingMic || isRecording || isTranscribing}
                        onChange={(e) => {
                          setAutoSpeech(false);
                          setDetectedLanguage(e.target.value as Language);
                        }}
                        aria-label={p2.chatDetectedLangLabel}
                        className="h-9 min-w-[92px] sm:min-w-[104px] rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-bold text-[#0B2545] focus:outline-none focus:border-[#0B2545]"
                      >
                        <option value="en">English</option>
                        <option value="hi">हिन्दी</option>
                        <option value="mr">मराठी</option>
                      </select>
                    </div>
                  </div>

                  {/* Accessible Live Message Log */}
                  <div
                    role="log"
                    aria-live="polite"
                    aria-label={p2.chatTabLabel}
                    className="min-h-[300px] sm:min-h-[330px] max-h-[450px] p-3.5 sm:p-6 space-y-3.5 sm:space-y-4 overflow-y-auto bg-[#F8FAFC]"
                  >
                    <AnimatePresence initial={false}>
                      {effectiveChatMessages.map((msg) => (
                        <motion.div
                          key={msg.id}
                          initial={prefersReduced ? false : { opacity: 0, y: 8, scale: 0.985 }}
                          animate={{ opacity: 1, y: 0, scale: 1 }}
                          transition={CIVIC_SPRING}
                          className={`flex ${
                            msg.sender === 'citizen' ? 'justify-end' : 'justify-start'
                          }`}
                        >
                          <div
                            className={`max-w-[88%] sm:max-w-[78%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                              msg.sender === 'citizen'
                                ? 'bg-[#0B2545] text-white rounded-br-xs'
                                : 'bg-white border border-slate-300 text-slate-800 rounded-bl-xs shadow-2xs'
                            }`}
                          >
                            <p className="whitespace-pre-line">{msg.text}</p>
                            <div
                              className={`mt-1.5 flex items-center gap-2 text-xs ${
                                msg.sender === 'citizen' ? 'text-slate-300' : 'text-slate-500'
                              }`}
                            >
                              {msg.timestamp && <span>{msg.timestamp}</span>}
                              {msg.hadPiiMasked && (
                                <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-950 font-semibold">
                                  PII masked
                                </span>
                              )}
                            </div>
                          </div>
                        </motion.div>
                      ))}

                      {chatSafetyFlagged && (
                        <motion.p
                          key="chat-safety-flagged"
                          role="status"
                          initial={prefersReduced ? false : { opacity: 0, y: 4 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={prefersReduced ? undefined : { opacity: 0, y: -4 }}
                          transition={{ duration: 0.18, ease: CIVIC_EASE }}
                          className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-950"
                        >
                          This message needs staff review. The chat cannot change routing or close a case.
                        </motion.p>
                      )}

                      {chatThinking && (
                        <motion.div
                          key="chat-thinking-indicator"
                          initial={prefersReduced ? false : { opacity: 0, y: 6 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={prefersReduced ? undefined : { opacity: 0, y: -4 }}
                          transition={{ duration: 0.18, ease: CIVIC_EASE }}
                          className="flex justify-start"
                        >
                          <div className="bg-white border border-slate-300 rounded-2xl rounded-bl-xs px-4 py-3 text-xs sm:text-sm text-slate-700 space-y-2 shadow-2xs">
                            <div className="flex items-center gap-2">
                              <span className="inline-flex gap-1" aria-hidden="true">
                                <span className="w-2 h-2 rounded-full bg-[#C2410C] animate-pulse" />
                                <span className="w-2 h-2 rounded-full bg-[#C2410C] animate-pulse [animation-delay:120ms]" />
                                <span className="w-2 h-2 rounded-full bg-[#C2410C] animate-pulse [animation-delay:240ms]" />
                              </span>
                              <span className="font-medium">{p2.chatThinking}</span>
                            </div>
                            {chatFallbackVisible && (
                              <button
                                type="button"
                                onClick={() => setMode('form')}
                                className="text-xs font-bold text-[#C2410C] underline underline-offset-2"
                              >
                                {p2.chatFallbackLink}
                              </button>
                            )}
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>

                    {/* Schema-driven slot progress indicator + Light C inline micro-controls */}
                    {!chatThinking && chatFieldSlots.length > 0 && (() => {
                      const reqLeft = chatFieldSlots.filter(
                        (s) => s.importance !== 'optional' && (s.status === 'empty' || s.status === 'invalid'),
                      ).length;
                      const optLeft = chatFieldSlots.filter(
                        (s) => s.importance === 'optional' && (s.status === 'empty' || s.status === 'invalid'),
                      ).length;
                      if (reqLeft === 0 && optLeft === 0 && chatDraftReadiness === 'ready_to_submit') {
                        return (
                          <p className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1 text-[11px] font-semibold text-emerald-900 w-fit">
                            <CheckIcon className="w-3.5 h-3.5" aria-hidden="true" />
                            All details ready to review
                          </p>
                        );
                      }
                      if (reqLeft === 0 && optLeft === 0 && chatDraftReadiness === 'needs_manual_completion') {
                        return (
                          <div className="flex flex-wrap items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-950">
                            <span className="font-semibold">
                              Still required in Draft Details: {chatDeferredFields.map((id) => id.replace(/_/g, ' ')).join(', ')}
                            </span>
                            <button
                              type="button"
                              onClick={() => draftCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
                              className="underline font-bold cursor-pointer"
                            >
                              Open Draft Card
                            </button>
                          </div>
                        );
                      }
                      return (
                        <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
                          {reqLeft > 0 && (
                            <span className="rounded-full bg-[#0B2545]/10 text-[#0B2545] px-2.5 py-0.5">
                              {reqLeft} required left
                            </span>
                          )}
                          {optLeft > 0 && (
                            <span className="rounded-full bg-slate-100 text-slate-700 px-2.5 py-0.5">
                              {optLeft} optional left
                            </span>
                          )}
                          {chatActiveSlot && (
                            <span
                              className={
                                chatActiveSlot.importance === 'optional'
                                  ? 'rounded-full bg-slate-100 text-slate-600 px-2.5 py-0.5'
                                  : 'rounded-full bg-amber-100 text-amber-900 px-2.5 py-0.5'
                              }
                            >
                              Next: {chatActiveSlot.importance === 'optional' ? 'Optional' : 'Required'}
                            </span>
                          )}
                        </div>
                      );
                    })()}

                    {!chatThinking && (
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        {chatNextQuestion && chatNextQuestion.type === 'integer' && (() => {
                          const [minStr, maxStr] = (chatNextQuestion.constraint || '').split('..');
                          const minVal = minStr !== '' && !Number.isNaN(Number(minStr)) ? Number(minStr) : undefined;
                          const maxVal = maxStr !== '' && !Number.isNaN(Number(maxStr)) ? Number(maxStr) : undefined;
                          const submitInt = () => {
                            const parsed = Number.parseInt(chatIntInput.trim(), 10);
                            if (Number.isNaN(parsed) || !/^-?\d+$/.test(chatIntInput.trim())) {
                              setChatIntError('Enter a whole number.');
                              return;
                            }
                            if ((minVal !== undefined && parsed < minVal) || (maxVal !== undefined && parsed > maxVal)) {
                              setChatIntError(`Enter a value between ${minVal ?? 0} and ${maxVal ?? 'max'}.`);
                              return;
                            }
                            setChatIntError(null);
                            sendChatTurn(String(parsed));
                          };
                          return (
                            <div className="flex flex-wrap items-center gap-2">
                              <input
                                type="number"
                                inputMode="numeric"
                                min={minVal}
                                max={maxVal}
                                value={chatIntInput}
                                onChange={(e) => {
                                  setChatIntInput(e.target.value);
                                  if (chatIntError) setChatIntError(null);
                                }}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault();
                                    submitInt();
                                  }
                                }}
                                placeholder={minVal !== undefined && maxVal !== undefined ? `${minVal}–${maxVal}` : 'Number'}
                                className="min-h-[44px] w-28 rounded-full border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-[#0B2545] focus:border-[#0B2545] focus:outline-none"
                              />
                              <button
                                type="button"
                                onClick={submitInt}
                                className="min-h-[44px] px-4 py-2 rounded-full bg-[#0B2545] hover:bg-[#133A68] text-white text-xs font-semibold transition-colors cursor-pointer"
                              >
                                Send
                              </button>
                              {chatIntError && (
                                <span className="text-[11px] font-semibold text-red-700">{chatIntError}</span>
                              )}
                            </div>
                          );
                        })()}

                        {chatNextQuestion && (chatNextQuestion.type === 'boolean' || chatNextQuestion.type === 'enum') && (
                          (chatNextQuestion.type === 'boolean'
                            ? [
                                { label: language === 'hi' ? 'हाँ' : language === 'mr' ? 'होय' : 'Yes', value: language === 'hi' ? 'हाँ' : language === 'mr' ? 'होय' : 'Yes' },
                                { label: language === 'hi' ? 'नहीं' : language === 'mr' ? 'नाही' : 'No', value: language === 'hi' ? 'नहीं' : language === 'mr' ? 'नाही' : 'No' },
                              ]
                            : chatNextQuestion.constraint.split('|').filter(Boolean).map((choice) => ({
                                label: choice,
                                value: choice,
                              }))
                          ).map((opt) => (
                            <button
                              key={opt.value}
                              type="button"
                              onClick={() => sendChatTurn(opt.value)}
                              className="min-h-[44px] px-3.5 py-2 rounded-full bg-white border border-slate-300 hover:border-[#0B2545] text-xs font-semibold text-[#0B2545] transition-colors cursor-pointer"
                            >
                              {opt.label}
                            </button>
                          ))
                        )}

                        {!chatNextQuestion && !state.categoryId && chatSuggestedCategories.length > 0 && (
                          <>
                            {chatSuggestedCategories.map((cat) => (
                              <button
                                key={cat.id}
                                type="button"
                                onClick={() => {
                                  selectCategory(cat.id);
                                  setStepErrors((errs) => ({ ...errs, category: undefined }));
                                  sendChatTurn(`${cat.subcategory} (${cat.id})`);
                                }}
                                className="min-h-[44px] px-3.5 py-2 rounded-full bg-white border border-slate-300 hover:border-[#0B2545] text-xs font-semibold text-[#0B2545] transition-colors cursor-pointer"
                              >
                                {cat.subcategory} ({cat.id})
                              </button>
                            ))}
                            <button
                              type="button"
                              onClick={() =>
                                sendChatTurn(
                                  language === 'hi'
                                    ? 'निकटतम श्रेणी चुनें'
                                    : language === 'mr'
                                      ? 'जवळची श्रेणी निवडा'
                                      : 'Pick the closest category',
                                )
                              }
                              className="min-h-[44px] px-3.5 py-2 rounded-full bg-amber-50 border border-amber-300 hover:border-amber-500 text-xs font-semibold text-amber-950 transition-colors cursor-pointer"
                            >
                              {language === 'hi'
                                ? 'निकटतम श्रेणी चुनें'
                                : language === 'mr'
                                  ? 'जवळची श्रेणी निवडा'
                                  : 'Use closest category'}
                            </button>
                          </>
                        )}

                        {(chatActiveSlot?.id === 'priority' || state.lastAskedField === 'priority') && (
                          (['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'] as const).map((lvl) => (
                            <button
                              key={lvl}
                              type="button"
                              onClick={() => sendChatTurn(lvl[0] + lvl.slice(1).toLowerCase())}
                              className="min-h-[44px] px-3.5 py-2 rounded-full bg-white border border-slate-300 hover:border-[#C2410C] text-xs font-semibold text-slate-800 transition-colors cursor-pointer"
                            >
                              {lvl[0] + lvl.slice(1).toLowerCase()}
                            </button>
                          ))
                        )}

                        {!chatNextQuestion && !state.locality && !state.skippedFields.includes('locality') && state.lastAskedField !== 'category' && (
                          <>
                            {quickChatLocalities.map((loc) => (
                              <button
                                key={loc}
                                type="button"
                                onClick={() => {
                                  setLocality(loc);
                                  setStepErrors((errs) => ({ ...errs, locality: undefined }));
                                  sendChatTurn(`${state.taluka} — ${loc}`);
                                }}
                                className="min-h-[44px] px-3.5 py-2 rounded-full bg-white border border-slate-300 hover:border-[#0B2545] text-xs font-semibold text-[#0B2545] transition-colors cursor-pointer"
                              >
                                {loc}
                              </button>
                            ))}
                            <button
                              type="button"
                              onClick={handleDetectLocation}
                              disabled={geoDetecting}
                              className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-sky-50 border border-sky-300 hover:border-sky-500 text-xs font-semibold text-sky-900 transition-colors cursor-pointer disabled:opacity-60"
                            >
                              <MapPinIcon className="w-3.5 h-3.5" aria-hidden="true" />
                              {geoDetecting ? 'Detecting…' : 'Detect Location'}
                            </button>
                          </>
                        )}

                        {(chatActiveSlot || state.lastAskedField) && (() => {
                          const isOptional = chatActiveSlot
                            ? chatActiveSlot.importance === 'optional'
                            : !['description', 'category', 'locality'].includes(state.lastAskedField ?? '');
                          return (
                            <button
                              type="button"
                              onClick={() =>
                                sendChatTurn(
                                  isOptional
                                    ? language === 'hi'
                                      ? 'मुझे नहीं पता, कृपया छोड़ें'
                                      : language === 'mr'
                                        ? 'मला माहित नाही, कृपया सोडा'
                                        : "I don't know, skip this"
                                    : language === 'hi'
                                      ? 'मुझे नहीं पता, बाद में भरूँगा'
                                      : language === 'mr'
                                        ? 'मला माहित नाही, नंतर भरेन'
                                        : "I don't know, I will fill this later",
                                )
                              }
                              className="min-h-[44px] px-3.5 py-2 rounded-full bg-slate-100 border border-slate-300 hover:border-slate-500 text-xs font-semibold text-slate-700 transition-colors cursor-pointer"
                            >
                              {isOptional
                                ? language === 'hi'
                                  ? 'छोड़ें (वैकल्पिक)'
                                  : language === 'mr'
                                    ? 'सोडा (ऐच्छिक)'
                                    : 'Skip (optional)'
                                : language === 'hi'
                                  ? 'बाद में ड्राफ्ट में भरें'
                                  : language === 'mr'
                                    ? 'नंतर मसुद्यात भरा'
                                    : 'Fill later in Draft Card'}
                            </button>
                          );
                        })()}

                        {!chatNextQuestion &&
                          !state.lastAskedField &&
                          state.locality &&
                          state.chatMessages.length > 0 &&
                          state.chatMessages.length < 4 &&
                          p2.chatQuickUrgencyChips.map((chip) => (
                            <button
                              key={chip.id}
                              type="button"
                              onClick={() => {
                                setPriority(chip.priority);
                                sendChatTurn(chip.text);
                              }}
                              className="min-h-[44px] px-3.5 py-2 rounded-full bg-white border border-slate-300 hover:border-[#C2410C] text-xs font-semibold text-slate-800 transition-colors cursor-pointer"
                            >
                              {chip.label}
                            </button>
                          ))}

                        {chatDraftReadiness !== 'collecting' &&
                          !chatActiveSlot &&
                          !chatNextQuestion &&
                          state.description.trim().length >= 10 &&
                          Boolean(state.categoryId) && (
                          <button
                            type="button"
                            onClick={() => {
                              draftCardRef.current?.scrollIntoView({
                                behavior: 'smooth',
                                block: 'start',
                              });
                            }}
                            className="min-h-[44px] px-4 py-2 rounded-full bg-[#C2410C] hover:bg-[#9A3412] text-white text-xs font-bold shadow-2xs transition-colors cursor-pointer"
                          >
                            {p2.viewSuggestedDraftBtn}
                          </button>
                        )}
                      </div>
                    )}
                    <div ref={chatEndRef} />
                  </div>

                  {/* Chat Composer + Voice Drawer */}
                  <div className="p-3 sm:p-5 border-t border-slate-300 bg-white">
                    <AnimatePresence initial={false}>
                      {chatVoiceOpen && (
                        <motion.div
                          key="chat-voice-drawer"
                          initial={prefersReduced ? false : { opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: 'auto' }}
                          exit={prefersReduced ? undefined : { opacity: 0, height: 0 }}
                          transition={{ duration: 0.22, ease: CIVIC_EASE }}
                          className="overflow-hidden"
                        >
                          <div className="mb-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5 sm:p-4">
                            {renderVoiceRecorderPanel()}
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        sendChatTurn(chatInput);
                      }}
                      className="flex items-center gap-2 min-w-0"
                    >
                      <label htmlFor="chat-composer-input" className="sr-only">
                        {p2.chatPlaceholder}
                      </label>
                      <input
                        id="chat-composer-input"
                        type="text"
                        value={chatInput}
                        onChange={(e) => setChatInput(e.target.value)}
                        placeholder={chatNextQuestion?.prompt ?? p2.chatPlaceholder}
                        className="flex-1 min-w-0 min-h-[44px] bg-white border border-slate-300 rounded-xl px-3 sm:px-3.5 text-sm text-slate-900 placeholder:text-slate-500 focus:outline-none focus:border-[#0B2545] focus:ring-4 focus:ring-[#0B2545]/10"
                      />
                      <button
                        type="button"
                        onClick={() => setChatVoiceOpen((v) => !v)}
                        aria-label={t.intake.section1.voiceTab}
                        aria-expanded={chatVoiceOpen}
                        title={t.intake.voice.title}
                        className={`min-h-[44px] min-w-[44px] px-2.5 sm:px-3.5 rounded-xl border inline-flex items-center justify-center gap-1.5 text-xs font-bold shrink-0 transition-colors cursor-pointer ${
                          chatVoiceOpen
                            ? 'bg-[#C2410C] text-white border-[#C2410C]'
                            : 'bg-slate-50 text-[#0B2545] border-slate-300 hover:bg-slate-100'
                        }`}
                      >
                        <MicrophoneGovIcon className="w-4 h-4 shrink-0" />
                        <span className="hidden sm:inline">{t.intake.voice.title}</span>
                      </button>
                      <button
                        type="submit"
                        disabled={!chatInput.trim() || chatThinking}
                        className="min-h-[44px] px-3.5 sm:px-5 py-2.5 rounded-xl bg-[#0B2545] hover:bg-[#102E54] disabled:bg-slate-200 disabled:text-slate-600 disabled:cursor-not-allowed text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 sm:gap-2 whitespace-nowrap shrink-0 transition-colors"
                      >
                        <span>{p2.chatSendBtn}</span>
                        <PaperAirplaneGovIcon className="w-4 h-4 shrink-0" />
                      </button>
                    </form>
                  </div>
                </section>

                {/* 2. Describe {Type} Card */}
                <section className="bg-white rounded-2xl border border-slate-300 shadow-xs p-4 sm:p-6 space-y-3">
                  <label
                    htmlFor="chat-draft-desc"
                    className="block text-sm font-bold text-[#0B2545]"
                  >
                    {t.intake.section1.descLabel}{' '}
                    <span className="text-[#C2410C]" aria-hidden="true">
                      *
                    </span>
                  </label>

                  <textarea
                    id="chat-draft-desc"
                    rows={4}
                    maxLength={INTAKE_LIMITS.maxDescriptionChars}
                    value={state.description}
                    onChange={(e) => {
                      setDescription(e.target.value);
                      if (stepErrors.description && e.target.value.trim().length >= 10) {
                        setStepErrors((errs) => ({ ...errs, description: undefined }));
                      }
                    }}
                    placeholder={t.intake.section1.descPlaceholder}
                    className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#0B2545] focus:ring-4 focus:ring-[#0B2545]/10"
                  />
                  {stepErrors.description && (
                    <p role="alert" className="text-xs font-semibold text-red-700">
                      {stepErrors.description}
                    </p>
                  )}
                </section>

                {/* 3. Images + Supporting Files Card */}
                <section className="bg-white rounded-2xl border border-slate-300 shadow-xs p-5 sm:p-6 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-bold text-[#0B2545]">
                        {t.intake.attachments.title}
                      </h3>
                      <p className="text-xs text-slate-600 mt-0.5">
                        {t.intake.attachments.subtitle}
                      </p>
                    </div>
                    <label
                      htmlFor="chat-attachments-input"
                      className="min-h-[42px] px-4 rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 text-[#0B2545] inline-flex items-center justify-center gap-2 text-xs font-bold shrink-0 cursor-pointer transition-colors"
                      title={t.intake.attachments.chooseBtn}
                    >
                      <PaperClipIcon className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>{t.intake.attachments.chooseBtn}</span>
                      <input
                        id="chat-attachments-input"
                        ref={fileInputRef}
                        type="file"
                        multiple
                        accept="image/*,.pdf,.doc,.docx"
                        onChange={handleFilesSelected}
                        className="sr-only"
                      />
                    </label>
                  </div>

                  <AnimatePresence initial={false}>
                    {attachmentError && (
                      <motion.p
                        key="attachment-error-msg"
                        role="alert"
                        initial={prefersReduced ? false : { opacity: 0, y: -4, height: 0 }}
                        animate={{ opacity: 1, y: 0, height: 'auto' }}
                        exit={prefersReduced ? undefined : { opacity: 0, y: -4, height: 0 }}
                        transition={{ duration: 0.18, ease: CIVIC_EASE }}
                        className="overflow-hidden text-xs font-semibold text-red-700 flex items-center gap-1.5"
                      >
                        <ExclamationCircleIcon className="w-4 h-4 shrink-0" />
                        <span>{attachmentError}</span>
                      </motion.p>
                    )}
                  </AnimatePresence>

                  <AnimatePresence initial={false}>
                    {state.attachmentNames.length > 0 && (
                      <motion.div
                        key="attachments-list"
                        initial={prefersReduced ? false : { opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={prefersReduced ? undefined : { opacity: 0, height: 0 }}
                        transition={{ duration: 0.2, ease: CIVIC_EASE }}
                        className="overflow-hidden"
                      >
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <span className="text-xs font-semibold text-slate-600">
                            {state.attachmentNames.length} {t.intake.attachments.selectedCountLabel}:
                          </span>
                          <AnimatePresence initial={false}>
                            {state.attachmentNames.map((fileName) => (
                              <motion.span
                                key={fileName}
                                initial={prefersReduced ? false : { opacity: 0, scale: 0.9 }}
                                animate={{ opacity: 1, scale: 1 }}
                                exit={prefersReduced ? undefined : { opacity: 0, scale: 0.85 }}
                                transition={CIVIC_SPRING}
                                className="inline-flex items-center gap-1.5 pl-2.5 pr-1.5 py-1 rounded-lg bg-slate-100 border border-slate-300 text-xs font-medium text-slate-800"
                              >
                                <span className="max-w-[180px] truncate">{fileName}</span>
                                <button
                                  type="button"
                                  onClick={() => handleRemoveAttachment(fileName)}
                                  aria-label={`${t.intake.attachments.removeBtn} ${fileName}`}
                                  className="min-w-[28px] min-h-[28px] inline-flex items-center justify-center rounded hover:bg-slate-200 text-slate-600 hover:text-red-700 cursor-pointer"
                                >
                                  <XMarkIcon className="w-3.5 h-3.5" />
                                </button>
                              </motion.span>
                            ))}
                          </AnimatePresence>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </section>
              </div>
            )}

            {/* =======================================================
                FORM MODE (3-STEP GUIDED WIZARD — HIDDEN VIA ENABLE_THREE_STEP_FORM)
               ======================================================= */}
            {ENABLE_THREE_STEP_FORM && state.mode === 'form' && (
              <div
                role="tabpanel"
                id="mode-panel-form"
                aria-labelledby="mode-tab-form"
                className="space-y-6"
              >
                {/* Stepper */}
                <nav
                  aria-label={t.intake.stepper.title}
                  className="bg-white border border-slate-300 rounded-2xl p-4 sm:px-7 sm:py-5 shadow-xs"
                >
                  <div className="flex items-center justify-between gap-3 mb-4">
                    <span className="text-sm font-bold text-[#0B2545]">{t.intake.stepper.title}</span>
                    <span className="text-xs font-semibold text-slate-600 uppercase tracking-wider">
                      {t.intake.stepper.stepPrefix} {currentStep} {t.intake.stepper.ofLabel} 3
                    </span>
                  </div>
                  <ol className="grid grid-cols-3 gap-2.5 sm:gap-4">
                    {stepperItems.map((item) => (
                      <li key={item.n} className="min-w-0">
                        <div
                          className={`h-1.5 rounded-full mb-2.5 transition-colors ${
                            item.done ? 'bg-emerald-600' : item.active ? 'bg-[#C2410C]' : 'bg-slate-200'
                          }`}
                        />
                        <button
                          type="button"
                          onClick={() => handleStepClick(item.step)}
                          aria-current={item.active ? 'step' : undefined}
                          className="w-full min-h-[44px] flex items-center gap-2 text-left rounded-lg px-1 py-1 hover:bg-slate-50 transition-colors"
                        >
                          <span
                            className={`w-7 h-7 shrink-0 rounded-full flex items-center justify-center text-xs font-extrabold transition-colors ${
                              item.done
                                ? 'bg-emerald-600 text-white'
                                : item.active
                                  ? 'bg-[#0B2545] text-white'
                                  : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {item.done ? (
                              <CheckIcon className="w-4 h-4 stroke-[2.5]" aria-hidden="true" />
                            ) : (
                              item.n
                            )}
                          </span>
                          <span
                            className={`text-xs sm:text-sm font-semibold truncate ${
                              item.done
                                ? 'text-emerald-800'
                                : item.active
                                  ? 'text-[#0B2545]'
                                  : 'text-slate-600'
                            }`}
                          >
                            <span className="sm:hidden">{item.shortLabel}</span>
                            <span className="hidden sm:inline">{item.label}</span>
                          </span>
                          {item.done && <span className="sr-only">({t.intake.stepper.done})</span>}
                        </button>
                      </li>
                    ))}
                  </ol>
                </nav>

                {/* Form Sheet */}
                <section className="bg-white rounded-2xl border border-slate-300 shadow-xs overflow-hidden">
                  {state.anonymous && (
                    <div className="px-5 sm:px-7 py-3 bg-[#0B2545] text-white border-b border-[#16284F] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs">
                      <span className="flex items-center gap-2 font-semibold">
                        <ShieldGovIcon className="w-4 h-4 text-orange-300 shrink-0" />
                        <span>{t.intake.anonymousBanner.text}</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => setAnonymous(false)}
                        className="min-h-[44px] sm:min-h-0 inline-flex items-center text-orange-200 hover:text-white font-bold underline underline-offset-2 self-start sm:self-auto whitespace-nowrap"
                      >
                        {t.intake.anonymousBanner.disableBtn}
                      </button>
                    </div>
                  )}

                  <div className="p-5 sm:p-7 lg:p-8">
                    {hasValidationErrors && (
                      <div
                        role="alert"
                        className="mb-6 p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-900 text-xs sm:text-sm font-semibold flex items-center gap-2.5"
                      >
                        <ExclamationCircleIcon className="w-5 h-5 text-red-700 shrink-0" />
                        <span>{t.intake.validation.validationBanner}</span>
                      </div>
                    )}

                    {/* STEP 1: IDENTITY & DETAILS */}
                    {currentStep === 1 && (
                      <div className="space-y-6">
                        <div className="p-4 sm:p-5 rounded-xl bg-slate-50 border border-slate-300">
                          <div className="flex items-center gap-2 mb-3">
                            <ShieldGovIcon className="w-4 h-4 text-[#C2410C] shrink-0" />
                            <h2 className="text-sm font-extrabold text-[#0B2545]">
                              {t.intake.identity.identityToggleTitle}
                            </h2>
                          </div>
                          <div
                            className="grid grid-cols-1 sm:grid-cols-2 gap-3"
                            role="radiogroup"
                            aria-label={t.intake.identity.identityToggleTitle}
                          >
                            <button
                              type="button"
                              role="radio"
                              aria-checked={!state.anonymous}
                              onClick={() => setAnonymous(false)}
                              className={`min-h-[44px] text-left p-3.5 rounded-xl border-2 transition-colors ${
                                !state.anonymous
                                  ? 'border-[#0B2545] bg-white shadow-xs'
                                  : 'border-slate-300 bg-white/70 hover:border-slate-300'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs sm:text-sm font-bold text-[#0B2545]">
                                  {t.intake.identity.identityStandardTitle}
                                </span>
                                {!state.anonymous && (
                                  <CheckCircleGovIcon className="w-4 h-4 text-[#0B2545] shrink-0" />
                                )}
                              </div>
                              <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                                {t.intake.identity.identityStandardDesc}
                              </p>
                            </button>

                            <button
                              type="button"
                              role="radio"
                              aria-checked={state.anonymous}
                              onClick={() => setAnonymous(true)}
                              className={`min-h-[44px] text-left p-3.5 rounded-xl border-2 transition-colors ${
                                state.anonymous
                                  ? 'border-[#0B2545] bg-[#0B2545] text-white shadow-xs'
                                  : 'border-slate-300 bg-white/70 hover:border-slate-300'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span
                                  className={`text-xs sm:text-sm font-bold ${
                                    state.anonymous ? 'text-white' : 'text-[#0B2545]'
                                  }`}
                                >
                                  {t.intake.identity.identityAnonTitle}
                                </span>
                                <ShieldGovIcon
                                  className={`w-4 h-4 shrink-0 ${
                                    state.anonymous ? 'text-orange-300' : 'text-[#C2410C]'
                                  }`}
                                />
                              </div>
                              <p
                                className={`text-xs mt-1 leading-relaxed ${
                                  state.anonymous ? 'text-slate-200' : 'text-slate-600'
                                }`}
                              >
                                {t.intake.identity.identityAnonDesc}
                              </p>
                            </button>
                          </div>
                        </div>

                        <div className="flex items-start gap-3">
                          <div className="w-10 h-10 rounded-xl bg-orange-50 text-[#C2410C] flex items-center justify-center shrink-0">
                            <PencilEditGovIcon className="w-5 h-5" />
                          </div>
                          <div>
                            <h2 className="text-lg font-extrabold text-[#0B2545]">
                              {t.intake.section1.title}
                            </h2>
                            <p className="text-xs sm:text-sm text-slate-600 mt-1">
                              {t.intake.section1.subtitle}
                            </p>
                          </div>
                        </div>

                        <div
                          className="grid grid-cols-2 gap-2 p-1.5 rounded-xl bg-slate-100 border border-slate-300"
                          role="tablist"
                          aria-label={t.intake.section1.title}
                        >
                          <button
                            ref={typeTabRef}
                            id="tab-type"
                            type="button"
                            role="tab"
                            aria-selected={formInputMode === 'type'}
                            aria-controls="panel-type"
                            tabIndex={formInputMode === 'type' ? 0 : -1}
                            onClick={() => setFormInputMode('type')}
                            onKeyDown={handleFormInputTabKeyDown}
                            className={`min-h-[44px] flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg text-xs sm:text-sm font-bold transition-all ${
                              formInputMode === 'type'
                                ? 'bg-[#0B2545] text-white shadow-xs'
                                : 'text-slate-700 hover:bg-white'
                            }`}
                          >
                            <PencilEditGovIcon className="w-4 h-4 shrink-0" />
                            <span>{t.intake.section1.typeTab}</span>
                          </button>
                          <button
                            ref={voiceTabRef}
                            id="tab-voice"
                            type="button"
                            role="tab"
                            aria-selected={formInputMode === 'voice'}
                            aria-controls="panel-voice"
                            tabIndex={formInputMode === 'voice' ? 0 : -1}
                            onClick={() => setFormInputMode('voice')}
                            onKeyDown={handleFormInputTabKeyDown}
                            className={`min-h-[44px] flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg text-xs sm:text-sm font-bold transition-all ${
                              formInputMode === 'voice'
                                ? 'bg-[#0B2545] text-white shadow-xs'
                                : 'text-slate-700 hover:bg-white'
                            }`}
                          >
                            <MicrophoneGovIcon className="w-4 h-4 shrink-0" />
                            <span>{t.intake.section1.voiceTab}</span>
                          </button>
                        </div>

                        <div
                          role="tabpanel"
                          id={formInputMode === 'type' ? 'panel-type' : 'panel-voice'}
                          aria-labelledby={formInputMode === 'type' ? 'tab-type' : 'tab-voice'}
                          className="space-y-4"
                        >
                          {formInputMode === 'voice' && renderVoiceRecorderPanel()}

                          <div className="space-y-2">
                            <div className="flex items-center justify-between gap-3">
                              <label
                                htmlFor="grievance-desc"
                                className="text-sm font-bold text-slate-800"
                              >
                                {t.intake.section1.descLabel}{' '}
                                <span className="text-[#C2410C]" aria-hidden="true">
                                  *
                                </span>
                              </label>
                              <span
                                className={`text-xs font-medium tabular-nums ${
                                  state.description.length >
                                  INTAKE_LIMITS.maxDescriptionChars * 0.9
                                    ? 'text-[#C2410C]'
                                    : 'text-slate-600'
                                }`}
                              >
                                {state.description.length}
                                {t.intake.section1.charSuffix}
                              </span>
                            </div>
                            <textarea
                              ref={descRef}
                              id="grievance-desc"
                              rows={5}
                              maxLength={INTAKE_LIMITS.maxDescriptionChars}
                              required
                              aria-invalid={Boolean(stepErrors.description)}
                              aria-describedby={
                                stepErrors.description
                                  ? 'grievance-desc-hint grievance-desc-error'
                                  : 'grievance-desc-hint'
                              }
                              value={state.description}
                              onChange={(e) => {
                                const nextVal = e.target.value;
                                setDescription(nextVal);
                                if (stepErrors.description && nextVal.trim().length >= 10) {
                                  setStepErrors((errs) => ({ ...errs, description: undefined }));
                                }
                              }}
                              placeholder={t.intake.section1.descPlaceholder}
                              className={`w-full min-h-[140px] bg-white border rounded-xl px-4 py-3.5 text-sm text-slate-900 placeholder:text-slate-500 focus:outline-none focus:ring-4 transition-all resize-y leading-relaxed ${
                                stepErrors.description
                                  ? 'border-red-600 focus:border-red-700 focus:ring-red-100'
                                  : 'border-slate-300 focus:border-[#0B2545] focus:ring-[#0B2545]/10'
                              }`}
                            />
                            {stepErrors.description && (
                              <p
                                id="grievance-desc-error"
                                role="alert"
                                className="text-xs font-semibold text-red-700 flex items-center gap-1.5"
                              >
                                <ExclamationCircleIcon className="w-4 h-4 shrink-0" />
                                <span>{stepErrors.description}</span>
                              </p>
                            )}
                            <p id="grievance-desc-hint" className="text-xs text-slate-600">
                              {t.intake.section1.descHint}
                            </p>
                          </div>

                          <div className="space-y-2.5 pt-1">
                            <label
                              htmlFor="attachments-input"
                              className="min-h-[44px] flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3 p-4 rounded-xl border border-dashed border-slate-300 bg-slate-50 hover:bg-slate-100/70 cursor-pointer transition-colors"
                            >
                              <span className="w-9 h-9 rounded-lg bg-white border border-slate-300 flex items-center justify-center text-slate-700 shrink-0">
                                <DocumentGovIcon className="w-4 h-4" />
                              </span>
                              <span className="flex-1">
                                <span className="block text-xs sm:text-sm font-bold text-[#0B2545]">
                                  {t.intake.attachments.title}{' '}
                                  <span className="font-normal text-slate-600">
                                    {t.intake.attachments.optional}
                                  </span>
                                </span>
                                <span className="block text-xs text-slate-600 mt-1">
                                  {t.intake.attachments.subtitle}
                                </span>
                              </span>
                              <span className="min-h-[44px] inline-flex items-center text-xs font-bold text-[#0B2545] border border-slate-300 bg-white rounded-lg px-3.5 py-2 self-start sm:self-auto whitespace-nowrap">
                                {t.intake.attachments.chooseBtn}
                              </span>
                              <input
                                id="attachments-input"
                                ref={fileInputRef}
                                type="file"
                                multiple
                                accept="image/*,.pdf,.doc,.docx"
                                onChange={handleFilesSelected}
                                className="sr-only"
                              />
                            </label>

                            {attachmentError && (
                              <p
                                role="alert"
                                className="text-xs font-semibold text-red-700 flex items-center gap-1.5"
                              >
                                <ExclamationCircleIcon className="w-4 h-4 shrink-0" />
                                <span>{attachmentError}</span>
                              </p>
                            )}

                            {state.attachmentNames.length > 0 && (
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-xs font-semibold text-slate-700">
                                  {state.attachmentNames.length}{' '}
                                  {t.intake.attachments.selectedCountLabel}:
                                </span>
                                {state.attachmentNames.map((fileName) => (
                                  <span
                                    key={fileName}
                                    className="inline-flex items-center gap-1.5 pl-2.5 pr-1.5 py-1 rounded-lg bg-slate-100 border border-slate-300 text-xs font-medium text-slate-800"
                                  >
                                    <span className="max-w-[200px] truncate">{fileName}</span>
                                    <button
                                      type="button"
                                      onClick={() => handleRemoveAttachment(fileName)}
                                      aria-label={`${t.intake.attachments.removeBtn} ${fileName}`}
                                      className="min-w-[28px] min-h-[28px] inline-flex items-center justify-center rounded hover:bg-slate-200 text-slate-600 hover:text-red-700"
                                    >
                                      <XMarkIcon className="w-3.5 h-3.5" />
                                    </button>
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    )}

                    {/* STEP 2: NANDED LOCATION & 30-ROW CATEGORY MASTER */}
                    {currentStep === 2 && (
                      <div className="space-y-7">
                        <div>
                          <div className="flex items-start gap-3 mb-5">
                            <div className="w-10 h-10 rounded-xl bg-blue-50 text-[#0B2545] flex items-center justify-center shrink-0">
                              <MapPinIcon className="w-5 h-5" />
                            </div>
                            <div>
                              <h2 className="text-lg font-extrabold text-[#0B2545]">
                                {t.intake.section2.title}
                              </h2>
                              <p className="text-xs sm:text-sm text-slate-600 mt-1">
                                {t.intake.section2.subtitle}
                              </p>
                            </div>
                          </div>
                          {renderNandedLocationFields('form')}
                        </div>

                        <div className="border-t border-slate-300 pt-7">
                          <div className="flex items-start gap-3 mb-5">
                            <div className="w-10 h-10 rounded-xl bg-orange-50 text-[#C2410C] flex items-center justify-center shrink-0">
                              <ListBulletIcon className="w-5 h-5" />
                            </div>
                            <div>
                              <h2 className="text-lg font-extrabold text-[#0B2545]">
                                {t.intake.section3.title}
                              </h2>
                              <p className="text-xs sm:text-sm text-slate-600 mt-1">
                                {t.intake.section3.subtitle}
                              </p>
                            </div>
                          </div>
                          {renderCategoryMasterFields('form')}
                        </div>
                      </div>
                    )}

                    {/* STEP 3: REVIEW, OPTIONAL OTP, DECLARATION & SUBMIT */}
                    {currentStep === 3 && (
                      <div className="space-y-6">
                        <div className="flex items-start gap-3">
                          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
                            <CheckCircleGovIcon className="w-5 h-5" />
                          </div>
                          <div>
                            <h2 className="text-lg font-extrabold text-[#0B2545]">
                              {t.intake.reviewModal.title}
                            </h2>
                            <p className="text-xs sm:text-sm text-slate-600 mt-1">
                              {t.intake.stepper.step3}
                            </p>
                          </div>
                        </div>

                        <div className="bg-slate-50 rounded-xl border border-slate-300 divide-y divide-slate-200">
                          <div className="p-4 sm:p-5 space-y-2">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-bold text-slate-600 uppercase tracking-wider">
                                {t.intake.reviewModal.descLabel}
                              </span>
                              <button
                                type="button"
                                onClick={() => setCurrentStep(1)}
                                className="min-h-[44px] px-2 text-xs font-bold text-[#0B2545] hover:text-[#C2410C] underline underline-offset-2"
                              >
                                {t.intake.reviewModal.editBtn}
                              </button>
                            </div>
                            <p className="text-sm text-slate-900 font-medium whitespace-pre-line leading-relaxed">
                              {state.description}
                            </p>
                            {state.attachmentNames.length > 0 && (
                              <p className="text-xs text-slate-600 pt-1">
                                <span className="font-semibold">
                                  {t.intake.reviewModal.attachmentsLabel}:
                                </span>{' '}
                                {state.attachmentNames.join(', ')}
                              </p>
                            )}
                          </div>

                          <div className="p-4 sm:p-5 space-y-3">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-bold text-slate-600 uppercase tracking-wider">
                                {t.intake.stepper.step2}
                              </span>
                              <button
                                type="button"
                                onClick={() => setCurrentStep(2)}
                                className="min-h-[44px] px-2 text-xs font-bold text-[#0B2545] hover:text-[#C2410C] underline underline-offset-2"
                              >
                                {t.intake.reviewModal.editBtn}
                              </button>
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                              <div>
                                <span className="text-xs text-slate-600 font-semibold block">
                                  {t.intake.reviewModal.locationLabel}
                                </span>
                                <span className="font-medium text-slate-900">
                                  {p2.districtFixedValue} • {state.taluka} •{' '}
                                  {state.locality || t.intake.reviewModal.notSpecified}
                                </span>
                              </div>
                              <div>
                                <span className="text-xs text-slate-600 font-semibold block">
                                  {t.intake.reviewModal.landmarkLabel}
                                </span>
                                <span className="font-medium text-slate-900">
                                  {state.landmark || t.intake.reviewModal.noneProvided}
                                </span>
                              </div>
                              <div>
                                <span className="text-xs text-slate-600 font-semibold block">
                                  {t.intake.reviewModal.categoryLabel}
                                </span>
                                <span className="font-bold text-[#0B2545]">
                                  {selectedCategory
                                    ? `${selectedCategory.category} — ${selectedCategory.subcategory}`
                                    : t.intake.reviewModal.notSpecified}
                                </span>
                              </div>
                              <div>
                                <span className="text-xs text-slate-600 font-semibold block">
                                  {p2.handledByLabel}
                                </span>
                                <span className="font-semibold text-slate-900">
                                  {selectedCategory
                                    ? selectedCategory.responsible_department
                                    : t.intake.reviewModal.notSpecified}
                                </span>
                              </div>
                              <div>
                                <span className="text-xs text-slate-600 font-semibold block">
                                  {t.intake.reviewModal.urgencyLabel}
                                </span>
                                <span className="font-bold text-[#C2410C]">
                                  {urgencyInfo.label} {t.intake.reviewModal.prioritySuffix} (
                                  {p2.demoSlaLabel}: {selectedCategory?.sla_days ?? 3}{' '}
                                  {p2.slaUnitDays})
                                </span>
                              </div>
                            </div>
                          </div>

                          <div className="p-4 sm:px-5 flex flex-wrap items-center justify-between gap-2 text-xs">
                            <span className="text-slate-600 font-semibold">
                              {t.intake.reviewModal.identityLabel}:
                            </span>
                            <span
                              className={`font-bold px-3 py-1 rounded-md ${
                                state.anonymous || selectedCategory?.identity_hiding
                                  ? 'bg-[#0B2545] text-white'
                                  : 'bg-slate-200 text-[#0B2545]'
                              }`}
                            >
                              {state.anonymous || selectedCategory?.identity_hiding
                                ? t.intake.reviewModal.identityAnon
                                : t.intake.reviewModal.identityStandard}
                            </span>
                          </div>
                        </div>

                        {renderOtpSection('form')}

                        <div className="space-y-2">
                          <label
                            htmlFor="declaration-confirm"
                            className="min-h-[44px] flex items-center gap-2 p-2.5 sm:p-3 rounded-xl border border-slate-300 bg-white hover:border-slate-300 cursor-pointer select-none"
                          >
                            <span className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center shrink-0">
                              <input
                                ref={confirmRef}
                                id="declaration-confirm"
                                type="checkbox"
                                checked={state.isConfirmed}
                                aria-invalid={Boolean(stepErrors.confirm)}
                                aria-describedby={stepErrors.confirm ? 'confirm-error' : undefined}
                                onChange={(e) => {
                                  const checked = e.target.checked;
                                  setIsConfirmed(checked);
                                  if (checked && stepErrors.confirm) {
                                    setStepErrors((errs) => ({ ...errs, confirm: undefined }));
                                  }
                                }}
                                className="w-6 h-6 rounded accent-[#0B2545] border-slate-400 cursor-pointer"
                              />
                            </span>
                            <span className="text-xs sm:text-sm text-slate-700 leading-relaxed font-medium pr-2">
                              {t.intake.declaration.confirmText}
                            </span>
                          </label>
                          {stepErrors.confirm && (
                            <p
                              id="confirm-error"
                              role="alert"
                              className="text-xs font-semibold text-red-700 flex items-center gap-1.5"
                            >
                              <ExclamationCircleIcon className="w-4 h-4 shrink-0" />
                              <span>{stepErrors.confirm}</span>
                            </p>
                          )}
                        </div>
                      </div>
                    )}

                    {/* Wizard Footer Controls */}
                    <div className="border-t border-slate-300 mt-7 pt-6 flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                        {currentStep > 1 && (
                          <button
                            type="button"
                            onClick={() => {
                              setStepErrors({});
                              setCurrentStep((prev) => (prev === 3 ? 2 : 1));
                            }}
                            className="min-h-[44px] px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-sm transition-colors flex items-center justify-center gap-2 whitespace-nowrap"
                          >
                            <ArrowLeftGovIcon className="w-4 h-4 shrink-0" />
                            <span>{t.intake.backBtn}</span>
                          </button>
                        )}
                        {draftControl}
                      </div>

                      {currentStep < 3 ? (
                        <button
                          type="button"
                          onClick={handleNextStep}
                          className="min-h-[44px] w-full sm:w-auto sm:min-w-[200px] py-3 px-6 rounded-xl bg-[#0B2545] hover:bg-[#102E54] text-white font-bold text-sm shadow-xs transition-all flex items-center justify-center gap-2 whitespace-nowrap"
                        >
                          <span>{t.intake.nextBtn}</span>
                          <ArrowRightGovIcon className="w-4 h-4 shrink-0" />
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={handleFinalSubmit}
                          disabled={preparing}
                          className="min-h-[44px] w-full sm:w-auto sm:min-w-[240px] py-3 px-6 rounded-xl bg-[#C2410C] hover:bg-[#9A3412] text-white font-bold text-sm shadow-xs transition-all flex items-center justify-center gap-2 whitespace-nowrap"
                        >
                          <span>
                        {language === 'hi'
                          ? 'समीक्षा करें और सबमिट करें'
                          : language === 'mr'
                            ? 'तपासा आणि सबमिट करा'
                            : 'Submit and Review'}
                      </span>
                          <ArrowRightGovIcon className="w-4 h-4 shrink-0" />
                        </button>
                      )}
                    </div>
                  </div>
                </section>
              </div>
            )}
          </div>

          {/* =========================================================
              RIGHT 2 COLUMNS: GRIEVANCE DETAILS
             ========================================================= */}
          <aside className="lg:col-span-2">
            {!ENABLE_THREE_STEP_FORM || state.mode === 'chat' ? (
              <section
                ref={draftCardRef}
                aria-labelledby="chat-draft-card-title"
                className="bg-white rounded-2xl border border-slate-300 shadow-xs p-4 sm:p-6 space-y-5"
              >
                <div className="space-y-5">
                  <div className="border-b border-slate-200 pb-4 space-y-1">
                    <h2 id="chat-draft-card-title" className="text-lg font-extrabold text-[#0B2545]">
                      {language === 'hi'
                        ? 'शिकायत ड्राफ्ट विवरण'
                        : language === 'mr'
                          ? 'तक्रार मसुदा तपशील'
                          : 'Grievance Draft Details'}
                    </h2>
                    <p className="text-xs text-slate-600">{p2.draftCardSubtitle}</p>
                  </div>

                  <AnimatePresence initial={false}>
                    {hasValidationErrors && (
                      <motion.div
                        key="chat-validation-banner"
                        role="alert"
                        initial={prefersReduced ? false : { opacity: 0, height: 0, y: -4 }}
                        animate={{ opacity: 1, height: 'auto', y: 0 }}
                        exit={prefersReduced ? undefined : { opacity: 0, height: 0, y: -4 }}
                        transition={{ duration: 0.2, ease: CIVIC_EASE }}
                        className="overflow-hidden"
                      >
                        <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-900 text-xs font-semibold flex items-center gap-2">
                          <ExclamationCircleIcon className="w-4 h-4 text-red-700 shrink-0" />
                          <span>{t.intake.validation.validationBanner}</span>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>

                  {/* Category Master (30 rows) + Nanded Location */}
                  {renderCategoryMasterFields('chat')}
                  <div className="border-t border-slate-200 pt-4">
                    {renderNandedLocationFields('chat')}
                  </div>

                  {/* Optional Contact Verification */}
                  {renderOtpSection('chat')}
                </div>

                {/* Declaration + Save Draft / Submit Actions (Right Column) */}
                <div className="border-t border-slate-200 pt-4 space-y-3.5 mt-auto">
                  <label
                    htmlFor="chat-declaration-confirm"
                    className="min-h-[44px] flex items-center gap-2.5 p-2.5 rounded-xl border border-slate-200 bg-slate-50 hover:border-slate-300 cursor-pointer select-none"
                  >
                    <input
                      id="chat-declaration-confirm"
                      type="checkbox"
                      checked={state.isConfirmed}
                      onChange={(e) => {
                        setIsConfirmed(e.target.checked);
                        if (e.target.checked && stepErrors.confirm) {
                          setStepErrors((errs) => ({ ...errs, confirm: undefined }));
                        }
                      }}
                      className="w-5 h-5 rounded accent-[#0B2545] border-slate-400 cursor-pointer shrink-0"
                    />
                    <span className="text-xs text-slate-800 font-medium leading-relaxed">
                      {t.intake.declaration.confirmText}
                    </span>
                  </label>
                  {stepErrors.confirm && (
                    <p role="alert" className="text-xs font-semibold text-red-700">
                      {stepErrors.confirm}
                    </p>
                  )}

                  {privacyError && (
                    <div
                      role="alert"
                      className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                    >
                      <div className="flex items-start gap-2">
                        <ExclamationTriangleIcon className="w-4 h-4 text-[#C2410C] shrink-0 mt-0.5" aria-hidden="true" />
                        <p className="font-semibold leading-relaxed">{privacyError}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleRetryPrivacyCheck()}
                        disabled={retryingPrivacy}
                        className="min-h-[38px] px-3 py-1.5 rounded-lg bg-[#0B2545] hover:bg-[#102E54] disabled:opacity-60 text-white font-bold inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
                      >
                        <ArrowPathIcon
                          className={`w-3.5 h-3.5 shrink-0 ${retryingPrivacy ? 'animate-spin' : ''}`}
                          aria-hidden="true"
                        />
                        <span>{retryingPrivacy ? 'Retrying…' : 'Retry'}</span>
                      </button>
                    </div>
                  )}

                  <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-2.5">
                    {draftControl}

                    <button
                      type="button"
                      onClick={handleFinalSubmit}
                      disabled={preparing || retryingPrivacy}
                      className="min-h-[42px] flex-1 py-2.5 px-5 rounded-xl bg-[#C2410C] hover:bg-[#9A3412] disabled:opacity-60 text-white font-bold text-xs sm:text-sm shadow-xs transition-all flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
                    >
                      <span>
                        {language === 'hi'
                          ? 'समीक्षा करें और सबमिट करें'
                          : language === 'mr'
                            ? 'तपासा आणि सबमिट करा'
                            : 'Submit and Review'}
                      </span>
                      <ArrowRightGovIcon className="w-4 h-4 shrink-0" />
                    </button>
                  </div>
                </div>
              </section>
            ) : (
              /* Form Mode: Equal-Height Live Grievance Details Summary */
              <section
                aria-labelledby="form-details-summary-title"
                className="flex-1 h-full flex flex-col justify-between bg-white rounded-2xl border border-slate-300 shadow-xs p-5 sm:p-6 space-y-5"
              >
                <div className="space-y-4">
                  <div className="border-b border-slate-200 pb-4 space-y-1">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border border-slate-200 bg-slate-50 text-xs font-semibold text-[#0B2545]">
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          state.anonymous || selectedCategory?.identity_hiding
                            ? 'bg-emerald-500'
                            : 'bg-amber-500'
                        }`}
                        aria-hidden="true"
                      />
                      <span>
                        {state.anonymous || selectedCategory?.identity_hiding
                          ? t.intake.sidebar.anonymousActiveBtn
                          : 'Standard Filing'}
                      </span>
                    </span>
                    <h2 id="form-details-summary-title" className="text-lg font-extrabold text-[#0B2545] pt-1">
                      {p2.draftCardTitle}
                    </h2>
                    <p className="text-xs text-slate-600">{p2.draftCardSubtitle}</p>
                  </div>

                  <dl className="space-y-3 text-xs">
                    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-1">
                      <dt className="font-bold uppercase tracking-wider text-slate-500">
                        Category &amp; Department
                      </dt>
                      <dd className="text-sm font-semibold text-[#0B2545]">
                        {selectedCategory
                          ? `${selectedCategory.category_id} • ${selectedCategory.subcategory}`
                          : 'Not selected yet'}
                      </dd>
                    </div>

                    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-1">
                      <dt className="font-bold uppercase tracking-wider text-slate-500">
                        Location
                      </dt>
                      <dd className="text-sm font-semibold text-[#0B2545]">
                        {state.taluka || state.locality
                          ? `${state.locality || '—'}, ${state.taluka || '—'}`
                          : 'Not selected yet'}
                      </dd>
                    </div>

                    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-1">
                      <dt className="font-bold uppercase tracking-wider text-slate-500">
                        Description Preview
                      </dt>
                      <dd className="text-slate-700 leading-relaxed line-clamp-4">
                        {state.description.trim() || 'Your grievance summary will appear here as you complete Step 1.'}
                      </dd>
                    </div>

                    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 flex items-center justify-between">
                      <dt className="font-bold uppercase tracking-wider text-slate-500">
                        Attachments
                      </dt>
                      <dd className="font-mono font-bold text-[#0B2545]">
                        {state.attachmentNames.length} file(s)
                      </dd>
                    </div>
                  </dl>
                </div>

                <div className="border-t border-slate-200 pt-4 flex items-start gap-2 text-xs text-slate-600 leading-relaxed">
                  <ShieldGovIcon className="w-4 h-4 shrink-0 text-slate-500 mt-0.5" />
                  <p>{t.intake.sidebar.privacyNote}</p>
                </div>
              </section>
            )}
          </aside>
        </div>

        {/* Clean Bottom Strip: Sample Grievance Loader & Privacy Note */}
        <div className="mt-6 pt-4 border-t border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-slate-600">
          <div className="flex items-start gap-2">
            <ShieldGovIcon className="w-4 h-4 shrink-0 text-slate-500 mt-0.5" />
            <p>{t.intake.sidebar.privacyNote}</p>
          </div>

          {!ENABLE_BACKEND_API && !(demoUnlockedByUrl || showDemoPanel) && (
            <button
              type="button"
              onClick={() => setShowDemoPanel(true)}
              className="inline-flex items-center text-xs font-semibold text-slate-600 hover:text-[#0B2545] underline underline-offset-2 shrink-0 cursor-pointer"
            >
              {t.intake.sidebar.loadSampleLink}
            </button>
          )}
        </div>

        <AnimatePresence initial={false}>
          {!ENABLE_BACKEND_API && (demoUnlockedByUrl || showDemoPanel) && (
            <motion.div
              key="intake-sample-scenarios"
              initial={prefersReduced ? false : { opacity: 0, height: 0, y: 8 }}
              animate={{ opacity: 1, height: 'auto', y: 0 }}
              exit={prefersReduced ? undefined : { opacity: 0, height: 0, y: 6 }}
              transition={{ duration: 0.24, ease: CIVIC_EASE }}
              className="overflow-hidden"
            >
              <div className="mt-4 rounded-2xl border border-slate-300 bg-white p-4 shadow-xs">
                <div className="flex items-center justify-between gap-2 mb-3">
                  <h3 className="text-xs font-extrabold text-slate-700 uppercase tracking-wider">
                    {t.intake.sidebar.demoTitle}
                  </h3>
                  <span className="text-xs font-semibold text-slate-600">
                    {t.intake.sidebar.demoBadge}
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                  {QUICK_DEMO_SCENARIOS.map((scenario) => (
                    <button
                      key={scenario.id}
                      type="button"
                      onClick={() => {
                        applySampleScenario(scenario);
                        setStepErrors({});
                      }}
                      className="min-h-[44px] w-full text-left rounded-xl border border-slate-300 p-3 hover:border-[#C2410C] hover:bg-orange-50/40 transition-colors group cursor-pointer"
                    >
                      <span className="block text-xs font-bold text-slate-800 group-hover:text-[#0B2545]">
                        {t.intake.sidebar[scenario.titleKey]}
                      </span>
                      <span className="block text-xs text-slate-600 mt-1">
                        {scenario.taluka} · {scenario.locality}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      <BottomFooterStrip />
      <LanguageChoiceModal />

      {/* ========================================================
          SUMMARY REVIEW DIALOG (Before Confirming Grievance)
         ======================================================== */}
      <IntakeReviewModal
        open={reviewDialogOpen}
        onClose={() => { if (!submittingGrievanceRef.current && !retryingPrivacy) setReviewDialogOpen(false); }}
        onConfirm={handleConfirmGrievance}
        saving={saving}
        error={saveError}
        privacyError={privacyError}
        retryingPrivacy={retryingPrivacy}
        onRetryPrivacy={() => void handleRetryPrivacyCheck()}
        language={language}
        labels={t.intake.reviewModal}
        description={reviewText?.description ?? state.description}
        categoryDisplay={
          selectedCategory ? `${selectedCategory.category} · ${selectedCategory.subcategory}` : ''
        }
        locationDisplay={[reviewText?.locality ?? state.locality, reviewText?.taluka ?? state.taluka,
          reviewText?.landmark ?? state.landmark].filter(Boolean).join(', ')}
        anonymous={state.anonymous || Boolean(selectedCategory?.identity_hiding)}
        attachmentNames={state.attachmentNames}
        urgencyLabel={urgencyInfo.label}
        contactPhone={identifier}
        otpVerified={verified}
        policySummaryItems={(selectedCategory?.questions ?? [])
          .filter((q) => q.field_id !== 'landmark' && Object.hasOwn(state.answers, q.field_id))
          .map((q) => {
            const raw = state.answers[q.field_id];
            const formatted = typeof raw === 'boolean'
              ? (raw ? (language === 'hi' ? 'हाँ' : language === 'mr' ? 'होय' : 'Yes') : (language === 'hi' ? 'नहीं' : language === 'mr' ? 'नाही' : 'No'))
              : String(raw);
            return { id: q.field_id, prompt: q.prompt, answer: formatted };
          })}
      />

      {/* ========================================================
          SUBMISSION SUCCESS MODAL (Focus-trapped & Escape-dismissible)
         ======================================================== */}
      <AnimatePresence>
        {submissionSuccess && submittedRecord && (
          <motion.div
            key="intake-success-backdrop"
            initial={prefersReduced ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={prefersReduced ? undefined : { opacity: 0 }}
            transition={{ duration: 0.2, ease: CIVIC_EASE }}
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50"
            onClick={(e) => {
              if (e.target === e.currentTarget) {
                handleFileAnother();
              }
            }}
          >
            <motion.div
              ref={successModalRef}
              role="dialog"
              aria-modal="true"
              aria-labelledby="success-modal-title"
              tabIndex={-1}
              initial={prefersReduced ? false : { opacity: 0, scale: 0.94, y: 14 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={prefersReduced ? undefined : { opacity: 0, scale: 0.96, y: 10 }}
              transition={CIVIC_SPRING}
              className="bg-white rounded-3xl max-w-md w-full max-h-[92dvh] overflow-y-auto p-6 sm:p-7 shadow-2xl border border-slate-200/90 text-center space-y-5 focus:outline-none"
            >
              <motion.div
                initial={prefersReduced ? false : { scale: 0.7, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ type: 'spring', stiffness: 360, damping: 22, delay: 0.05 }}
                className="w-14 h-14 rounded-full bg-emerald-600 text-white mx-auto flex items-center justify-center ring-8 ring-emerald-50 shadow-sm"
              >
                <CheckIcon className="w-7 h-7 stroke-[2.75]" aria-hidden="true" />
              </motion.div>

              <div className="space-y-1.5">
                <h3 id="success-modal-title" className="text-xl sm:text-2xl font-extrabold text-[#0B2545] tracking-tight">
                  {ENABLE_BACKEND_API ? t.intake.successModal.title : filing.previewTitle}
                </h3>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed max-w-sm mx-auto">
                  {!ENABLE_BACKEND_API ? filing.preview : privateReceipt ? filing.privateReview : (
                    <>
                      {t.intake.successModal.subtitlePrefix}{' '}
                      {submittedCategoryRow
                        ? submittedCategoryRow.responsible_department
                        : submittedRecord.district}
                      {t.intake.successModal.subtitleSuffix}
                    </>
                  )}
                </p>
              </div>

              <div className="p-5 rounded-2xl bg-gradient-to-b from-slate-50/90 to-emerald-50/45 border border-slate-200/90 space-y-3">
                <span className="text-[11px] font-bold text-slate-500 uppercase tracking-[0.14em] block">
                  {ENABLE_BACKEND_API ? t.intake.successModal.ticketLabel : filing.previewId}
                </span>
                <span className="inline-block px-5 py-2 rounded-xl bg-emerald-50 border border-emerald-200/80 text-2xl font-mono font-black text-[#0B2545] tracking-wider tabular-nums select-all">
                  {submittedRecord.id}
                </span>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <motion.button
                    type="button"
                    whileTap={prefersReduced ? undefined : { scale: 0.96 }}
                    onClick={() => void handleCopyTicket()}
                    className={`min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border text-xs font-bold transition-colors duration-200 cursor-pointer ${
                      copiedTicket
                        ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                        : 'border-slate-300 bg-white hover:border-[#0B2545] hover:bg-slate-50 text-[#0B2545]'
                    }`}
                  >
                    <AnimatePresence mode="wait" initial={false}>
                      {copiedTicket ? (
                        <motion.span
                          key="ticket-copied"
                          initial={prefersReduced ? false : { opacity: 0, scale: 0.85 }}
                          animate={{ opacity: 1, scale: 1 }}
                          exit={prefersReduced ? undefined : { opacity: 0, scale: 0.85 }}
                          transition={{ duration: 0.14, ease: CIVIC_EASE }}
                          className="inline-flex items-center gap-1.5"
                        >
                          <ClipboardDocumentCheckIcon className="w-4 h-4 text-emerald-700 shrink-0" />
                          <span>{t.intake.successModal.copiedTicketBtn}</span>
                        </motion.span>
                      ) : (
                        <motion.span
                          key="ticket-copy"
                          initial={prefersReduced ? false : { opacity: 0, scale: 0.85 }}
                          animate={{ opacity: 1, scale: 1 }}
                          exit={prefersReduced ? undefined : { opacity: 0, scale: 0.85 }}
                          transition={{ duration: 0.14, ease: CIVIC_EASE }}
                          className="inline-flex items-center gap-1.5"
                        >
                          <ClipboardDocumentIcon className="w-4 h-4 text-slate-600 shrink-0" />
                          <span>{t.intake.successModal.copyTicketBtn}</span>
                        </motion.span>
                      )}
                    </AnimatePresence>
                  </motion.button>

                  {privateReceipt && (
                    <motion.button
                      type="button"
                      whileTap={prefersReduced ? undefined : { scale: 0.96 }}
                      onClick={() => void handleCopyReceipt()}
                      className={`min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border text-xs font-bold transition-colors duration-200 cursor-pointer ${
                        copiedReceipt
                          ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                          : 'border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-950'
                      }`}
                    >
                      <AnimatePresence mode="wait" initial={false}>
                        {copiedReceipt ? (
                          <motion.span
                            key="receipt-copied"
                            initial={prefersReduced ? false : { opacity: 0, scale: 0.85 }}
                            animate={{ opacity: 1, scale: 1 }}
                            exit={prefersReduced ? undefined : { opacity: 0, scale: 0.85 }}
                            transition={{ duration: 0.14, ease: CIVIC_EASE }}
                            className="inline-flex items-center gap-1.5"
                          >
                            <ClipboardDocumentCheckIcon className="w-4 h-4 text-emerald-700 shrink-0" />
                            <span>{ANON_COPY_LABELS[language].copied}</span>
                          </motion.span>
                        ) : (
                          <motion.span
                            key="receipt-copy"
                            initial={prefersReduced ? false : { opacity: 0, scale: 0.85 }}
                            animate={{ opacity: 1, scale: 1 }}
                            exit={prefersReduced ? undefined : { opacity: 0, scale: 0.85 }}
                            transition={{ duration: 0.14, ease: CIVIC_EASE }}
                            className="inline-flex items-center gap-1.5"
                          >
                            <ClipboardDocumentIcon className="w-4 h-4 text-amber-800 shrink-0" />
                            <span>{ANON_COPY_LABELS[language].copy}</span>
                          </motion.span>
                        )}
                      </AnimatePresence>
                    </motion.button>
                  )}
                </div>
                <p className="text-xs text-emerald-800 font-semibold pt-0.5">
                  {t.intake.successModal.targetLabel}:{' '}
                  {submittedCategoryRow
                    ? `${submittedCategoryRow.sla_days} ${p2.slaUnitDays}`
                    : submittedUrgencyInfo.sla}
                </p>
              </div>

              <div className="pt-1 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                <Link
                  to={`/tracker?id=${submittedRecord.id}`}
                  className="min-h-[44px] w-full sm:flex-1 py-2.5 px-4 rounded-xl bg-[#0B2545] hover:bg-[#102E54] text-white font-semibold text-sm shadow-xs transition-colors flex items-center justify-center gap-2"
                >
                  <MagnifyingGlassIcon className="w-4 h-4 shrink-0" />
                  <span>{t.intake.successModal.trackBtn}</span>
                  <ArrowRightGovIcon className="w-4 h-4 shrink-0" />
                </Link>

                <button
                  type="button"
                  onClick={handleFileAnother}
                  className="min-h-[44px] w-full sm:w-auto px-4 py-2.5 rounded-xl bg-white border border-slate-300 hover:bg-slate-50 text-[#0B2545] font-semibold text-sm transition-colors whitespace-nowrap cursor-pointer"
                >
                  {t.intake.successModal.fileAnotherBtn}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {isLoggedIn && (
        <SavedDraftsModal
          open={draftsModalOpen}
          drafts={savedUserDrafts}
          language={language}
          onClose={() => setDraftsModalOpen(false)}
          onLoad={(draft: SavedIntakeDraft) => {
            patchDraft({
              mode: ENABLE_THREE_STEP_FORM ? draft.mode : 'chat',
              categoryId: draft.categoryId,
              priority: draft.priority,
              detectedLanguage: draft.detectedLanguage,
              taluka: draft.taluka,
              locality: draft.locality,
              landmark: draft.landmark,
              description: draft.description,
              answers: draft.answers ?? {},
              isConfirmed: false,
            });
            setStepErrors({});
            setDraftsModalOpen(false);
          }}
          onDelete={(draftId: string) => {
            if (!session?.user_id) return;
            setSavedUserDrafts(deleteUserDraftEntry(session.user_id, draftId));
          }}
        />
      )}
    </div>
  );
}
