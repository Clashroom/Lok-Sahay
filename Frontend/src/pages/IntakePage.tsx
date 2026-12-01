import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  CheckIcon,
  ClipboardDocumentCheckIcon,
  ClipboardDocumentIcon,
  ExclamationCircleIcon,
  ExclamationTriangleIcon,
  ListBulletIcon,
  MapPinIcon,
  TrashIcon,
  XMarkIcon,
} from '@heroicons/react/24/outline';
import TopGovBar from '../components/common/TopGovBar';
import MainNavbar from '../components/common/MainNavbar';
import BottomFooterStrip from '../components/common/BottomFooterStrip';
import {
  ArrowLeftGovIcon,
  ArrowRightGovIcon,
  CheckCircleGovIcon,
  DocumentGovIcon,
  MicrophoneGovIcon,
  PencilEditGovIcon,
  PhoneCallGovIcon,
  ShieldGovIcon,
} from '../components/icons/GovIcons';
import { useApp } from '../context/AppContext';
import {
  CATEGORY_KEYS,
  DISTRICTS,
  INTAKE_LIMITS,
  QUICK_DEMO_SCENARIOS,
  SAMPLE_VOICE_TRANSCRIPTS,
  URGENCY_KEYS,
} from '../config/intakeConfig';
import {
  clearDraft,
  loadDraft,
  saveDraft,
  submitGrievance,
  type GrievanceDraft,
  type GrievanceRecord,
  type UrgencyLevel,
} from '../services/grievanceStore';

interface StepErrors {
  description?: string;
  ward?: string;
  category?: string;
  confirm?: string;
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

function readRestorableDraft(): GrievanceDraft | null {
  const saved = loadDraft();
  if (!saved) {
    return null;
  }
  const hasContent =
    Boolean(saved.description?.trim()) ||
    Boolean(saved.ward?.trim()) ||
    Boolean(saved.landmark?.trim()) ||
    Boolean(saved.category) ||
    Boolean(saved.anonymous) ||
    Boolean(saved.attachmentNames && saved.attachmentNames.length > 0);
  return hasContent ? saved : null;
}

export default function IntakePage() {
  const { language, openModal, t } = useApp();
  const [searchParams] = useSearchParams();
  const demoUnlockedByUrl = searchParams.get('demo') === '1';

  const [initialDraft] = useState<GrievanceDraft | null>(() => readRestorableDraft());

  // Wizard step (1: Identity & Details, 2: Location & Classification, 3: Review & Submit)
  const [currentStep, setCurrentStep] = useState<1 | 2 | 3>(1);

  // Input Mode: 'type' | 'voice'
  const [inputMode, setInputMode] = useState<'type' | 'voice'>('type');

  // Form Fields
  const [description, setDescription] = useState(() => initialDraft?.description ?? '');
  const [district, setDistrict] = useState(() => initialDraft?.district || 'Pune');
  const [ward, setWard] = useState(() => initialDraft?.ward ?? '');
  const [landmark, setLandmark] = useState(() => initialDraft?.landmark ?? '');
  const [category, setCategory] = useState(() => initialDraft?.category ?? '');
  const [urgency, setUrgency] = useState<UrgencyLevel>(() => initialDraft?.urgency || 'Medium');
  const [attachmentNames, setAttachmentNames] = useState<string[]>(() =>
    Array.isArray(initialDraft?.attachmentNames) ? initialDraft.attachmentNames : []
  );
  const [attachmentError, setAttachmentError] = useState<string | null>(null);
  const [isConfirmed, setIsConfirmed] = useState(false);

  // Validation & feedback
  const [stepErrors, setStepErrors] = useState<StepErrors>({});
  const [showDemoPanel, setShowDemoPanel] = useState(false);

  // Voice recording states (honest MediaRecorder check + explicit demo fallback)
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [hasVoiceRecording, setHasVoiceRecording] = useState(false);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [isSimulatedAudio, setIsSimulatedAudio] = useState(false);
  const [micUnavailable, setMicUnavailable] = useState(false);

  // Anonymous mode, draft & success modal
  const [isAnonymousMode, setIsAnonymousMode] = useState(() => Boolean(initialDraft?.anonymous));
  const [showDraftSavedToast, setShowDraftSavedToast] = useState(false);
  const [draftRestored, setDraftRestored] = useState(() => Boolean(initialDraft));
  const [submissionSuccess, setSubmissionSuccess] = useState(false);
  const [submittedRecord, setSubmittedRecord] = useState<GrievanceRecord | null>(null);
  const [copiedTicket, setCopiedTicket] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const descRef = useRef<HTMLTextAreaElement | null>(null);
  const wardRef = useRef<HTMLInputElement | null>(null);
  const categoryRef = useRef<HTMLSelectElement | null>(null);
  const confirmRef = useRef<HTMLInputElement | null>(null);
  const typeTabRef = useRef<HTMLButtonElement | null>(null);
  const voiceTabRef = useRef<HTMLButtonElement | null>(null);
  const successModalRef = useRef<HTMLDivElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const audioUrlRef = useRef<string | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    document.title = `${t.intake.title} | ${t.common.portalName}`;
  }, [t.intake.title, t.common.portalName]);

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
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current);
      }
      if (copyTimerRef.current) {
        clearTimeout(copyTimerRef.current);
      }
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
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
  }, []);

  const resetAllFields = useCallback(() => {
    setCurrentStep(1);
    setDescription('');
    setDistrict('Pune');
    setWard('');
    setLandmark('');
    setCategory('');
    setUrgency('Medium');
    setAttachmentNames([]);
    setAttachmentError(null);
    setIsAnonymousMode(false);
    setIsConfirmed(false);
    setStepErrors({});
    setInputMode('type');
    setIsRecording(false);
    setMicUnavailable(false);
    setCopiedTicket(false);
    clearAudioRecording();
    setDraftRestored(false);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }, [clearAudioRecording]);

  const handleFileAnother = useCallback(() => {
    setSubmissionSuccess(false);
    setSubmittedRecord(null);
    resetAllFields();
  }, [resetAllFields]);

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

      if (focusables.length === 0) {
        return;
      }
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

  const applySampleTranscriptIfEmpty = () => {
    setDescription((prev) => {
      const next = prev.trim().length > 0 ? prev : SAMPLE_VOICE_TRANSCRIPTS[language];
      if (next.trim().length >= 10) {
        setStepErrors((errs) => ({ ...errs, description: undefined }));
      }
      return next;
    });
  };

  const stopRecordingFlow = () => {
    setIsRecording(false);
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
        return;
      } catch {
        // Ignore stop errors and release stream below
      }
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
  };

  const startRecordingFlow = async () => {
    clearAudioRecording();
    setMicUnavailable(false);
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
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;

      const recorder = new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (event: BlobEvent) => {
        if (event.data && event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      recorder.onstop = () => {
        stream.getTracks().forEach((track) => track.stop());
        mediaStreamRef.current = null;

        const blob =
          audioChunksRef.current.length > 0
            ? new Blob(audioChunksRef.current, { type: recorder.mimeType || 'audio/webm' })
            : createSimulatedWavBlob(1.2);
        const nextUrl = URL.createObjectURL(blob);
        if (audioUrlRef.current) {
          URL.revokeObjectURL(audioUrlRef.current);
        }
        setAudioUrl(nextUrl);
        setIsSimulatedAudio(audioChunksRef.current.length === 0);
        setHasVoiceRecording(true);
        applySampleTranscriptIfEmpty();
      };

      recorder.start();
      setIsSimulatedAudio(false);
      setIsRecording(true);
    } catch {
      // Honest handling: do NOT fake a live countdown if microphone is unavailable/denied
      setIsRecording(false);
      setMicUnavailable(true);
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
    applySampleTranscriptIfEmpty();
  };

  const handleFilesSelected = (e: ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) {
      return;
    }

    const validNames: string[] = [];
    let hasOversized = false;

    Array.from(files).forEach((file) => {
      if (file.size > INTAKE_LIMITS.maxAttachmentBytes) {
        hasOversized = true;
      } else {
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
    setAttachmentNames((prev) => prev.filter((name) => name !== nameToRemove));
  };

  const handleSaveDraft = () => {
    saveDraft({
      description,
      district,
      ward,
      landmark,
      category,
      urgency,
      language,
      anonymous: isAnonymousMode,
      attachmentNames,
    });
    setDraftRestored(false);
    setShowDraftSavedToast(true);
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = setTimeout(() => setShowDraftSavedToast(false), 3000);
  };

  const handleDiscardDraft = () => {
    clearDraft();
    resetAllFields();
  };

  const validateStep1 = (): boolean => {
    if (description.trim().length < 10) {
      setStepErrors({ description: t.intake.validation.descRequiredError });
      descRef.current?.focus();
      return false;
    }
    setStepErrors({});
    return true;
  };

  const validateStep2 = (): boolean => {
    const errs: StepErrors = {};
    if (ward.trim().length === 0) {
      errs.ward = t.intake.validation.wardRequiredError;
    }
    if (!category) {
      errs.category = t.intake.validation.categoryRequiredError;
    }
    if (errs.ward || errs.category) {
      setStepErrors(errs);
      if (errs.ward) {
        wardRef.current?.focus();
      } else {
        categoryRef.current?.focus();
      }
      return false;
    }
    setStepErrors({});
    return true;
  };

  const handleNextStep = () => {
    if (currentStep === 1) {
      if (validateStep1()) {
        setCurrentStep(2);
      }
    } else if (currentStep === 2) {
      if (validateStep2()) {
        setCurrentStep(3);
      }
    }
  };

  const handleStepClick = (targetStep: 1 | 2 | 3) => {
    if (targetStep === currentStep) {
      return;
    }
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

  const handleFinalSubmit = () => {
    if (!isConfirmed) {
      setStepErrors({ confirm: t.intake.validation.confirmRequiredError });
      confirmRef.current?.focus();
      return;
    }
    setStepErrors({});
    const created = submitGrievance({
      description,
      district,
      ward,
      landmark,
      category,
      urgency,
      language,
      anonymous: isAnonymousMode,
      attachmentNames,
    });
    clearDraft();
    setDraftRestored(false);
    setSubmittedRecord(created);
    setSubmissionSuccess(true);
  };

  const handleCopyTicket = async () => {
    if (!submittedRecord) {
      return;
    }
    try {
      await navigator.clipboard?.writeText(submittedRecord.id);
    } catch {
      // Clipboard API may be blocked in insecure contexts
    }
    setCopiedTicket(true);
    if (copyTimerRef.current) {
      clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = setTimeout(() => setCopiedTicket(false), 2500);
  };

  const handleInputTabKeyDown = (e: ReactKeyboardEvent<HTMLButtonElement>) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      const nextMode = inputMode === 'type' ? 'voice' : 'type';
      setInputMode(nextMode);
      if (nextMode === 'type') {
        typeTabRef.current?.focus();
      } else {
        voiceTabRef.current?.focus();
      }
    }
  };

  const step1Valid = description.trim().length >= 10;
  const step2Valid = ward.trim().length > 0 && category !== '';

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

  const districtDisplay =
    DISTRICTS.find((d) => d.value === district)?.labels[language] ?? district;
  const categoryDisplay = category ? t.intake.categories[category] ?? category : '';
  const urgencyInfo = t.intake.urgencyOptions[urgency];
  const submittedUrgencyInfo =
    t.intake.urgencyOptions[submittedRecord?.urgency ?? urgency] ?? urgencyInfo;
  const hasValidationErrors = Boolean(
    stepErrors.description || stepErrors.ward || stepErrors.category || stepErrors.confirm
  );

  return (
    <div className="min-h-screen bg-[#F7F9FC] flex flex-col font-sans text-slate-800 selection:bg-orange-100 selection:text-orange-900">
      <TopGovBar />
      <MainNavbar />

      {showDraftSavedToast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-24 right-6 z-50 bg-[#0B2545] text-white px-4 py-3 rounded-xl shadow-xl flex items-center gap-2.5 text-sm"
        >
          <CheckCircleGovIcon className="w-5 h-5 text-emerald-300 shrink-0" />
          <span>{t.intake.draft.savedToast}</span>
        </div>
      )}

      <main
        id="main-content"
        className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-7 sm:py-9 flex-1"
      >
        {/* Page heading (single canonical language switcher in TopGovBar) */}
        <div className="max-w-3xl mb-6">
          <h1 className="text-3xl sm:text-4xl font-extrabold text-[#0B2545] tracking-tight leading-tight">
            {t.intake.title}
          </h1>
          <p className="mt-2 text-sm sm:text-base text-slate-600">{t.intake.subtitle}</p>
        </div>

        {/* 3-Step Guided Wizard Stepper */}
        <nav
          aria-label={t.intake.stepper.title}
          className="bg-white border border-slate-200 rounded-2xl p-4 sm:px-7 sm:py-5 mb-6 shadow-xs"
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

        {/* Restored Draft Banner */}
        {draftRestored && (
          <div
            role="status"
            className="mb-6 px-4 sm:px-6 py-3 rounded-xl bg-amber-50 border border-amber-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs text-amber-950"
          >
            <span className="flex items-center gap-2 font-semibold">
              <DocumentGovIcon className="w-4 h-4 text-amber-800 shrink-0" />
              <span>{t.intake.draft.restoredBanner}</span>
            </span>
            <button
              type="button"
              onClick={handleDiscardDraft}
              className="min-h-[44px] inline-flex items-center gap-1.5 text-amber-900 hover:text-red-700 font-bold underline underline-offset-2 self-start sm:self-auto whitespace-nowrap"
            >
              <TrashIcon className="w-4 h-4" />
              <span>{t.intake.draft.discardBtn}</span>
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 xl:gap-7 items-start">
          {/* Main Wizard Form */}
          <section className="lg:col-span-8 bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            {isAnonymousMode && (
              <div className="px-5 sm:px-7 py-3 bg-[#0B2545] text-white border-b border-[#16284F] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs">
                <span className="flex items-center gap-2 font-semibold">
                  <ShieldGovIcon className="w-4 h-4 text-orange-300 shrink-0" />
                  <span>{t.intake.anonymousBanner.text}</span>
                </span>
                <button
                  type="button"
                  onClick={() => setIsAnonymousMode(false)}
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

              {/* =========================================================
                  STEP 1: IDENTITY & COMPLAINT DETAILS
                 ========================================================= */}
              {currentStep === 1 && (
                <div className="space-y-6">
                  {/* Top Identity & Privacy Selector */}
                  <div className="p-4 sm:p-5 rounded-xl bg-slate-50 border border-slate-200">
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
                        aria-checked={!isAnonymousMode}
                        onClick={() => setIsAnonymousMode(false)}
                        className={`min-h-[44px] text-left p-3.5 rounded-xl border-2 transition-colors ${
                          !isAnonymousMode
                            ? 'border-[#0B2545] bg-white shadow-xs'
                            : 'border-slate-200 bg-white/70 hover:border-slate-300'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs sm:text-sm font-bold text-[#0B2545]">
                            {t.intake.identity.identityStandardTitle}
                          </span>
                          {!isAnonymousMode && (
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
                        aria-checked={isAnonymousMode}
                        onClick={() => setIsAnonymousMode(true)}
                        className={`min-h-[44px] text-left p-3.5 rounded-xl border-2 transition-colors ${
                          isAnonymousMode
                            ? 'border-[#0B2545] bg-[#0B2545] text-white shadow-xs'
                            : 'border-slate-200 bg-white/70 hover:border-slate-300'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`text-xs sm:text-sm font-bold ${
                              isAnonymousMode ? 'text-white' : 'text-[#0B2545]'
                            }`}
                          >
                            {t.intake.identity.identityAnonTitle}
                          </span>
                          <ShieldGovIcon
                            className={`w-4 h-4 shrink-0 ${
                              isAnonymousMode ? 'text-orange-300' : 'text-[#C2410C]'
                            }`}
                          />
                        </div>
                        <p
                          className={`text-xs mt-1 leading-relaxed ${
                            isAnonymousMode ? 'text-slate-200' : 'text-slate-600'
                          }`}
                        >
                          {t.intake.identity.identityAnonDesc}
                        </p>
                      </button>
                    </div>
                  </div>

                  {/* Section 1 heading */}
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

                  {/* Input mode tabs (consistent #0B2545 active styling + full tablist a11y) */}
                  <div
                    className="grid grid-cols-2 gap-2 p-1.5 rounded-xl bg-slate-100 border border-slate-200"
                    role="tablist"
                    aria-label={t.intake.section1.title}
                  >
                    <button
                      ref={typeTabRef}
                      id="tab-type"
                      type="button"
                      role="tab"
                      aria-selected={inputMode === 'type'}
                      aria-controls="panel-type"
                      tabIndex={inputMode === 'type' ? 0 : -1}
                      onClick={() => setInputMode('type')}
                      onKeyDown={handleInputTabKeyDown}
                      className={`min-h-[44px] flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg text-xs sm:text-sm font-bold transition-all ${
                        inputMode === 'type'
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
                      aria-selected={inputMode === 'voice'}
                      aria-controls="panel-voice"
                      tabIndex={inputMode === 'voice' ? 0 : -1}
                      onClick={() => setInputMode('voice')}
                      onKeyDown={handleInputTabKeyDown}
                      className={`min-h-[44px] flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg text-xs sm:text-sm font-bold transition-all ${
                        inputMode === 'voice'
                          ? 'bg-[#0B2545] text-white shadow-xs'
                          : 'text-slate-700 hover:bg-white'
                      }`}
                    >
                      <MicrophoneGovIcon className="w-4 h-4 shrink-0" />
                      <span>{t.intake.section1.voiceTab}</span>
                    </button>
                  </div>

                  {/* Tabpanel content */}
                  <div
                    role="tabpanel"
                    id={inputMode === 'type' ? 'panel-type' : 'panel-voice'}
                    aria-labelledby={inputMode === 'type' ? 'tab-type' : 'tab-voice'}
                    className="space-y-4"
                  >
                    {inputMode === 'voice' && (
                      <div className="p-4 sm:p-5 rounded-xl bg-orange-50/70 border border-orange-200 space-y-3">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                          <div className="flex items-center gap-3">
                            <button
                              type="button"
                              onClick={handleToggleVoiceRecording}
                              aria-label={
                                isRecording ? t.intake.voice.stopBtn : t.intake.voice.startBtn
                              }
                              className={`min-w-[44px] min-h-[44px] w-11 h-11 rounded-full flex items-center justify-center text-white shrink-0 transition-colors ${
                                isRecording
                                  ? 'bg-red-700 hover:bg-red-800 animate-pulse'
                                  : 'bg-[#C2410C] hover:bg-[#9A3412]'
                              }`}
                            >
                              {isRecording ? (
                                <span
                                  className="w-3.5 h-3.5 rounded-xs bg-white"
                                  aria-hidden="true"
                                />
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
                                  : hasVoiceRecording
                                    ? t.intake.voice.transcribedNotice
                                    : `${t.intake.voice.speakPromptPrefix} ${t.common.languageName}. ${t.intake.voice.speakHint}`}
                              </p>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={handleToggleVoiceRecording}
                            className={`min-h-[44px] px-4 py-2.5 rounded-lg text-xs font-bold whitespace-nowrap transition-colors ${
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

                        {/* Honest fallback when browser/device microphone is unavailable */}
                        {micUnavailable && !hasVoiceRecording && (
                          <div
                            role="status"
                            className="p-3.5 rounded-xl bg-white border border-amber-300 space-y-2.5"
                          >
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
                            <button
                              type="button"
                              onClick={handleInsertDemoVoice}
                              className="min-h-[44px] px-4 py-2 rounded-lg bg-[#0B2545] hover:bg-[#102E54] text-white text-xs font-bold transition-colors"
                            >
                              {t.intake.voice.insertDemoVoiceBtn}
                            </button>
                          </div>
                        )}

                        {hasVoiceRecording && audioUrl && (
                          <div className="pt-3 border-t border-orange-200 space-y-2">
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
                            </div>
                            <audio
                              controls
                              src={audioUrl}
                              aria-label={t.intake.voice.playbackLabel}
                              className="w-full h-11"
                            />
                          </div>
                        )}
                      </div>
                    )}

                    {/* Description */}
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-3">
                        <label htmlFor="grievance-desc" className="text-sm font-bold text-slate-800">
                          {t.intake.section1.descLabel}{' '}
                          <span className="text-[#C2410C]" aria-hidden="true">
                            *
                          </span>
                        </label>
                        <span
                          className={`text-xs font-medium tabular-nums ${
                            description.length > INTAKE_LIMITS.maxDescriptionChars * 0.9
                              ? 'text-[#C2410C]'
                              : 'text-slate-600'
                          }`}
                        >
                          {description.length}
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
                        value={description}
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

                    {/* Attachments */}
                    <div className="space-y-2.5 pt-1">
                      <label
                        htmlFor="attachments-input"
                        className="min-h-[44px] flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3 p-4 rounded-xl border border-dashed border-slate-300 bg-slate-50 hover:bg-slate-100/70 cursor-pointer transition-colors"
                      >
                        <span className="w-9 h-9 rounded-lg bg-white border border-slate-200 flex items-center justify-center text-slate-700 shrink-0">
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

                      {attachmentNames.length > 0 && (
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-semibold text-slate-700">
                            {attachmentNames.length} {t.intake.attachments.selectedCountLabel}:
                          </span>
                          {attachmentNames.map((fileName) => (
                            <span
                              key={fileName}
                              className="inline-flex items-center gap-1.5 pl-2.5 pr-1.5 py-1 rounded-lg bg-slate-100 border border-slate-200 text-xs font-medium text-slate-800"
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

              {/* =========================================================
                  STEP 2: LOCATION & CLASSIFICATION
                 ========================================================= */}
              {currentStep === 2 && (
                <div className="space-y-7">
                  {/* Location */}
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

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <label
                          htmlFor="district-select"
                          className="block text-xs sm:text-sm font-bold text-slate-800"
                        >
                          {t.intake.section2.districtLabel}
                        </label>
                        <select
                          id="district-select"
                          value={district}
                          onChange={(e) => setDistrict(e.target.value)}
                          className="w-full min-h-[44px] bg-white border border-slate-300 rounded-xl px-3.5 text-sm text-slate-900 focus:outline-none focus:border-[#0B2545] focus:ring-4 focus:ring-[#0B2545]/10"
                        >
                          {DISTRICTS.map((item) => (
                            <option key={item.value} value={item.value}>
                              {item.labels[language]}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="space-y-2">
                        <label
                          htmlFor="ward-input"
                          className="block text-xs sm:text-sm font-bold text-slate-800"
                        >
                          {t.intake.section2.wardLabel}{' '}
                          <span className="text-[#C2410C]" aria-hidden="true">
                            *
                          </span>
                        </label>
                        <input
                          ref={wardRef}
                          id="ward-input"
                          type="text"
                          required
                          aria-invalid={Boolean(stepErrors.ward)}
                          aria-describedby={stepErrors.ward ? 'ward-error' : undefined}
                          value={ward}
                          onChange={(e) => {
                            const nextWard = e.target.value;
                            setWard(nextWard);
                            if (stepErrors.ward && nextWard.trim().length > 0) {
                              setStepErrors((errs) => ({ ...errs, ward: undefined }));
                            }
                          }}
                          placeholder={t.intake.section2.wardPlaceholder}
                          className={`w-full min-h-[44px] bg-white border rounded-xl px-3.5 text-sm text-slate-900 placeholder:text-slate-500 focus:outline-none focus:ring-4 ${
                            stepErrors.ward
                              ? 'border-red-600 focus:border-red-700 focus:ring-red-100'
                              : 'border-slate-300 focus:border-[#0B2545] focus:ring-[#0B2545]/10'
                          }`}
                        />
                        {stepErrors.ward && (
                          <p
                            id="ward-error"
                            role="alert"
                            className="text-xs font-semibold text-red-700 flex items-center gap-1.5"
                          >
                            <ExclamationCircleIcon className="w-4 h-4 shrink-0" />
                            <span>{stepErrors.ward}</span>
                          </p>
                        )}
                      </div>

                      <div className="space-y-2 sm:col-span-2">
                        <label
                          htmlFor="landmark-input"
                          className="block text-xs sm:text-sm font-bold text-slate-800"
                        >
                          {t.intake.section2.landmarkLabel}
                        </label>
                        <input
                          id="landmark-input"
                          type="text"
                          value={landmark}
                          onChange={(e) => setLandmark(e.target.value)}
                          placeholder={t.intake.section2.landmarkPlaceholder}
                          className="w-full min-h-[44px] bg-white border border-slate-300 rounded-xl px-3.5 text-sm text-slate-900 placeholder:text-slate-500 focus:outline-none focus:border-[#0B2545] focus:ring-4 focus:ring-[#0B2545]/10"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Category and urgency */}
                  <div className="border-t border-slate-200 pt-7">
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

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <label
                          htmlFor="category-select"
                          className="block text-xs sm:text-sm font-bold text-slate-800"
                        >
                          {t.intake.section3.categoryLabel}{' '}
                          <span className="text-[#C2410C]" aria-hidden="true">
                            *
                          </span>
                        </label>
                        <select
                          ref={categoryRef}
                          id="category-select"
                          required
                          aria-invalid={Boolean(stepErrors.category)}
                          aria-describedby={stepErrors.category ? 'category-error' : undefined}
                          value={category}
                          onChange={(e) => {
                            const nextCat = e.target.value;
                            setCategory(nextCat);
                            if (stepErrors.category && nextCat) {
                              setStepErrors((errs) => ({ ...errs, category: undefined }));
                            }
                          }}
                          className={`w-full min-h-[44px] bg-white border rounded-xl px-3.5 text-sm text-slate-900 focus:outline-none focus:ring-4 ${
                            stepErrors.category
                              ? 'border-red-600 focus:border-red-700 focus:ring-red-100'
                              : 'border-slate-300 focus:border-[#0B2545] focus:ring-[#0B2545]/10'
                          }`}
                        >
                          <option value="">{t.intake.section3.categoryDefault}</option>
                          {CATEGORY_KEYS.map((catKey) => (
                            <option key={catKey} value={catKey}>
                              {t.intake.categories[catKey] ?? catKey}
                            </option>
                          ))}
                        </select>
                        {stepErrors.category && (
                          <p
                            id="category-error"
                            role="alert"
                            className="text-xs font-semibold text-red-700 flex items-center gap-1.5"
                          >
                            <ExclamationCircleIcon className="w-4 h-4 shrink-0" />
                            <span>{stepErrors.category}</span>
                          </p>
                        )}
                      </div>

                      <div className="space-y-2">
                        <label
                          htmlFor="urgency-select"
                          className="block text-xs sm:text-sm font-bold text-slate-800"
                        >
                          {t.intake.section3.urgencyLabel}
                        </label>
                        <select
                          id="urgency-select"
                          value={urgency}
                          onChange={(e) => setUrgency(e.target.value as UrgencyLevel)}
                          className="w-full min-h-[44px] bg-white border border-slate-300 rounded-xl px-3.5 text-sm text-slate-900 focus:outline-none focus:border-[#0B2545] focus:ring-4 focus:ring-[#0B2545]/10"
                        >
                          {URGENCY_KEYS.map((level) => {
                            const opt = t.intake.urgencyOptions[level];
                            return (
                              <option key={level} value={level}>
                                {opt.label} — {opt.sla}
                              </option>
                            );
                          })}
                        </select>
                        <p className="text-xs text-slate-600">{t.intake.section3.urgencyHint}</p>
                      </div>
                    </div>

                    {category === 'Vigilance & Harassment' && !isAnonymousMode && (
                      <div
                        role="status"
                        className="mt-4 p-4 rounded-xl bg-slate-50 border border-[#0B2545]/25 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="flex items-start gap-2.5">
                          <ShieldGovIcon className="w-5 h-5 text-[#C2410C] shrink-0 mt-0.5" />
                          <p className="text-xs sm:text-sm font-medium text-[#0B2545] leading-relaxed">
                            {t.intake.identity.vigilanceAnonHint}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setIsAnonymousMode(true)}
                          className="min-h-[44px] shrink-0 whitespace-nowrap px-4 py-2 rounded-lg bg-[#0B2545] hover:bg-[#102E54] text-white text-xs font-bold transition-colors"
                        >
                          {t.intake.sidebar.anonymousBtn}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* =========================================================
                  STEP 3: INLINE REVIEW, DECLARATION & SUBMIT
                 ========================================================= */}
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

                  {/* Inline Review Summary */}
                  <div className="bg-slate-50 rounded-xl border border-slate-200 divide-y divide-slate-200">
                    <div className="p-4 sm:p-5 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-600 uppercase tracking-wider">
                          {t.intake.reviewModal.descLabel}
                        </span>
                        <button
                          type="button"
                          onClick={() => setCurrentStep(1)}
                          className="min-h-[36px] text-xs font-bold text-[#0B2545] hover:text-[#C2410C] underline underline-offset-2"
                        >
                          {t.intake.reviewModal.editBtn}
                        </button>
                      </div>
                      <p className="text-sm text-slate-900 font-medium whitespace-pre-line leading-relaxed">
                        {description}
                      </p>
                      {attachmentNames.length > 0 && (
                        <p className="text-xs text-slate-600 pt-1">
                          <span className="font-semibold">
                            {t.intake.reviewModal.attachmentsLabel}:
                          </span>{' '}
                          {attachmentNames.join(', ')}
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
                          className="min-h-[36px] text-xs font-bold text-[#0B2545] hover:text-[#C2410C] underline underline-offset-2"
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
                            {districtDisplay} • {ward || t.intake.reviewModal.notSpecified}
                          </span>
                        </div>
                        <div>
                          <span className="text-xs text-slate-600 font-semibold block">
                            {t.intake.reviewModal.landmarkLabel}
                          </span>
                          <span className="font-medium text-slate-900">
                            {landmark || t.intake.reviewModal.noneProvided}
                          </span>
                        </div>
                        <div>
                          <span className="text-xs text-slate-600 font-semibold block">
                            {t.intake.reviewModal.categoryLabel}
                          </span>
                          <span className="font-bold text-[#0B2545]">
                            {categoryDisplay || t.intake.reviewModal.notSpecified}
                          </span>
                        </div>
                        <div>
                          <span className="text-xs text-slate-600 font-semibold block">
                            {t.intake.reviewModal.urgencyLabel}
                          </span>
                          <span className="font-bold text-[#C2410C]">
                            {urgencyInfo.label} {t.intake.reviewModal.prioritySuffix} (
                            {urgencyInfo.sla})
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
                          isAnonymousMode
                            ? 'bg-[#0B2545] text-white'
                            : 'bg-slate-200 text-[#0B2545]'
                        }`}
                      >
                        {isAnonymousMode
                          ? t.intake.reviewModal.identityAnon
                          : t.intake.reviewModal.identityStandard}
                      </span>
                    </div>
                  </div>

                  {/* Declaration */}
                  <div className="space-y-2">
                    <label
                      htmlFor="declaration-confirm"
                      className="min-h-[44px] flex items-center gap-3 p-3.5 rounded-xl border border-slate-200 bg-white hover:border-slate-300 cursor-pointer select-none"
                    >
                      <input
                        ref={confirmRef}
                        id="declaration-confirm"
                        type="checkbox"
                        checked={isConfirmed}
                        aria-invalid={Boolean(stepErrors.confirm)}
                        aria-describedby={stepErrors.confirm ? 'confirm-error' : undefined}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          setIsConfirmed(checked);
                          if (checked && stepErrors.confirm) {
                            setStepErrors((errs) => ({ ...errs, confirm: undefined }));
                          }
                        }}
                        className="w-5 h-5 rounded accent-[#0B2545] border-slate-400 cursor-pointer shrink-0"
                      />
                      <span className="text-xs sm:text-sm text-slate-700 leading-relaxed font-medium">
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

              {/* Wizard Footer Actions */}
              <div className="border-t border-slate-200 mt-7 pt-6 flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-3">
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
                  <button
                    type="button"
                    onClick={handleSaveDraft}
                    className="min-h-[44px] shrink-0 whitespace-nowrap py-2.5 px-5 rounded-xl bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 font-bold text-sm transition-colors flex items-center justify-center gap-2"
                  >
                    <DocumentGovIcon className="w-4 h-4 text-slate-600 shrink-0" />
                    <span>{t.intake.declaration.saveDraftBtn}</span>
                  </button>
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
                    className="min-h-[44px] w-full sm:w-auto sm:min-w-[240px] py-3 px-6 rounded-xl bg-[#C2410C] hover:bg-[#9A3412] text-white font-bold text-sm shadow-xs transition-all flex items-center justify-center gap-2 whitespace-nowrap"
                  >
                    <span>{t.intake.reviewModal.submitBtn}</span>
                    <ArrowRightGovIcon className="w-4 h-4 shrink-0" />
                  </button>
                )}
              </div>
            </div>
          </section>

          {/* Assistance sidebar (Zero purple hues; navy + saffron shield) */}
          <aside className="lg:col-span-4 space-y-4 lg:sticky lg:top-24">
            {/* Sensitive / Anonymous card */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs">
              <div className="flex items-center gap-3 mb-3">
                <div className="w-10 h-10 rounded-xl bg-orange-50 text-[#C2410C] flex items-center justify-center shrink-0">
                  <ShieldGovIcon className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-extrabold text-[#0B2545]">
                    {t.intake.sidebar.sensitiveTitle}
                  </h3>
                  <span className="text-xs font-semibold text-[#C2410C]">
                    {t.intake.sidebar.privacyBadge}
                  </span>
                </div>
              </div>
              <p className="text-xs leading-relaxed text-slate-600 mb-4">
                {t.intake.sidebar.sensitiveText}
              </p>
              <button
                type="button"
                onClick={() => setIsAnonymousMode((prev) => !prev)}
                aria-pressed={isAnonymousMode}
                className={`min-h-[44px] w-full rounded-xl py-2.5 px-4 text-xs font-bold transition-colors flex items-center justify-center gap-1.5 ${
                  isAnonymousMode
                    ? 'bg-[#0B2545] text-white'
                    : 'bg-slate-50 border border-slate-300 text-[#0B2545] hover:bg-slate-100'
                }`}
              >
                <span>
                  {isAnonymousMode
                    ? t.intake.sidebar.anonymousActiveBtn
                    : t.intake.sidebar.anonymousBtn}
                </span>
                <span aria-hidden="true">→</span>
              </button>
            </div>

            {/* Helpdesk card */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs">
              <div className="flex items-center gap-3 mb-3">
                <div className="w-10 h-10 rounded-xl bg-blue-50 text-[#0B2545] flex items-center justify-center shrink-0">
                  <PhoneCallGovIcon className="w-5 h-5" />
                </div>
                <h3 className="text-sm font-extrabold text-[#0B2545]">
                  {t.intake.sidebar.helpTitle}
                </h3>
              </div>
              <p className="text-xs leading-relaxed text-slate-600 mb-4">
                {t.intake.sidebar.helpText}
              </p>
              <button
                type="button"
                onClick={() => openModal('contact')}
                className="min-h-[44px] w-full rounded-xl py-2.5 px-4 text-xs font-bold border border-slate-300 bg-slate-50 hover:bg-slate-100 text-[#0B2545] transition-colors flex items-center justify-center gap-1.5"
              >
                <span>{t.intake.sidebar.contactBtn}</span>
                <span aria-hidden="true">→</span>
              </button>
            </div>

            {/* Unobtrusive Demo Scenarios Toggle (or ?demo=1) */}
            {!(demoUnlockedByUrl || showDemoPanel) ? (
              <div className="px-1">
                <button
                  type="button"
                  onClick={() => setShowDemoPanel(true)}
                  className="min-h-[44px] inline-flex items-center text-xs font-semibold text-slate-600 hover:text-[#0B2545] underline underline-offset-2"
                >
                  {t.intake.sidebar.loadSampleLink}
                </button>
              </div>
            ) : (
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <div className="flex items-center justify-between gap-2 mb-3">
                  <h3 className="text-xs font-extrabold text-slate-700 uppercase tracking-wider">
                    {t.intake.sidebar.demoTitle}
                  </h3>
                  <span className="text-xs font-semibold text-slate-600">
                    {t.intake.sidebar.demoBadge}
                  </span>
                </div>
                <div className="space-y-2">
                  {QUICK_DEMO_SCENARIOS.map((scenario) => (
                    <button
                      key={scenario.id}
                      type="button"
                      onClick={() => {
                        setDescription(scenario.description);
                        setDistrict(scenario.district);
                        setWard(scenario.ward);
                        setLandmark(scenario.landmark);
                        setCategory(scenario.category);
                        setUrgency(scenario.urgency);
                        setAttachmentNames([...scenario.attachmentNames]);
                        setIsConfirmed(true);
                        setStepErrors({});
                        setDraftRestored(false);
                      }}
                      className="min-h-[44px] w-full text-left rounded-xl border border-slate-200 p-3 hover:border-[#C2410C] hover:bg-orange-50/40 transition-colors group"
                    >
                      <span className="block text-xs font-bold text-slate-800 group-hover:text-[#0B2545]">
                        {t.intake.sidebar[scenario.titleKey]}
                      </span>
                      <span className="block text-xs text-slate-600 mt-1">
                        {t.intake.sidebar[scenario.subKey]}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="px-1 flex items-start gap-2 text-xs text-slate-600 leading-relaxed">
              <ShieldGovIcon className="w-4 h-4 shrink-0 text-slate-500 mt-0.5" />
              <p>{t.intake.sidebar.privacyNote}</p>
            </div>
          </aside>
        </div>
      </main>

      <BottomFooterStrip />

      {/* ========================================================
          SUBMISSION SUCCESS MODAL (Focus-trapped & Escape-dismissible)
         ======================================================== */}
      {submissionSuccess && submittedRecord && (
        <div
          className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              handleFileAnother();
            }
          }}
        >
          <div
            ref={successModalRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="success-modal-title"
            tabIndex={-1}
            className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 text-center space-y-4 focus:outline-none"
          >
            <div className="w-12 h-12 rounded-full bg-emerald-100 text-emerald-700 mx-auto flex items-center justify-center">
              <CheckCircleGovIcon className="w-7 h-7" />
            </div>

            <div>
              <span className="px-2.5 py-1 rounded-md text-xs font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200">
                {t.intake.successModal.badge}
              </span>
              <h3 id="success-modal-title" className="text-xl font-extrabold text-[#0B2545] mt-2.5">
                {t.intake.successModal.title}
              </h3>
              <p className="text-xs sm:text-sm text-slate-600 mt-1.5">
                {t.intake.successModal.subtitlePrefix} {districtDisplay}{' '}
                {t.intake.successModal.subtitleSuffix}
              </p>
            </div>

            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
              <span className="text-xs font-semibold text-slate-600 uppercase tracking-wider block">
                {t.intake.successModal.ticketLabel}
              </span>
              <span className="text-2xl font-mono font-black text-[#0B2545] tracking-wider tabular-nums block select-all">
                {submittedRecord.id}
              </span>
              <div className="flex items-center justify-center pt-1">
                <button
                  type="button"
                  onClick={() => void handleCopyTicket()}
                  className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-bold text-[#0B2545] transition-colors"
                >
                  {copiedTicket ? (
                    <>
                      <ClipboardDocumentCheckIcon className="w-4 h-4 text-emerald-700 shrink-0" />
                      <span className="text-emerald-800">{t.intake.successModal.copiedTicketBtn}</span>
                    </>
                  ) : (
                    <>
                      <ClipboardDocumentIcon className="w-4 h-4 text-slate-600 shrink-0" />
                      <span>{t.intake.successModal.copyTicketBtn}</span>
                    </>
                  )}
                </button>
              </div>
              <span className="text-xs text-emerald-800 font-semibold block">
                {t.intake.successModal.targetLabel}: {submittedUrgencyInfo.sla}
              </span>
            </div>

            <div className="pt-2 flex flex-col sm:flex-row items-center gap-2.5">
              <Link
                to={`/tracker?id=${submittedRecord.id}`}
                className="min-h-[44px] w-full sm:flex-1 py-2.5 px-4 rounded-lg bg-[#0B2545] hover:bg-[#102E54] text-white font-semibold text-sm shadow-xs transition-all flex items-center justify-center gap-2"
              >
                <span>{t.intake.successModal.trackBtn}</span>
                <ArrowRightGovIcon className="w-4 h-4 shrink-0" />
              </Link>

              <button
                type="button"
                onClick={handleFileAnother}
                className="min-h-[44px] w-full sm:w-auto px-4 py-2.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold text-sm transition-colors whitespace-nowrap"
              >
                {t.intake.successModal.fileAnotherBtn}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
