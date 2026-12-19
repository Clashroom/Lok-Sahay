import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  FONT_SCALE_PX,
  siteTranslations,
  type FaqConfigItem,
  type SiteFontSize,
  type SiteLanguage,
  type SiteTranslationSlice,
} from '../config/siteConfig';
import { landingTranslations, type LandingHeroTranslation } from '../config/landingConfig';
import { intakeTranslations } from '../config/intakeConfig';
import { trackerTranslations } from '../config/trackerConfig';
import { notFoundTranslations } from '../config/notFoundConfig';
import type { GrievanceStatus, UrgencyLevel } from '../services/grievanceStore';

export type Language = SiteLanguage;
export type FontSize = SiteFontSize;
export type ModalType = 'none' | 'faqs' | 'contact' | 'login';
export type FaqItem = FaqConfigItem;

const LANGUAGE_STORAGE_KEY = 'loksahay_language';
const FONT_SIZE_STORAGE_KEY = 'loksahay_font_size';

export interface Translations {
  common: {
    portalName: string;
    portalTagline: string;
    home: string;
    backToHome: string;
    close: string;
    cancel: string;
    languageName: string;
  };
  topBar: {
    brandTitle: string;
    skipToContent: string;
    fontDecreaseLabel: string;
    fontResetLabel: string;
    fontIncreaseLabel: string;
    languageLabel: string;
  };
  nav: {
    home: string;
    citizenDashboard: string;
    fileGrievance: string;
    trackStatus: string;
    faqs: string;
    contactUs: string;
    login: string;
    openMenu: string;
    closeMenu: string;
  };
  footer: SiteTranslationSlice['footer'];
  modals: {
    faqs: {
      title: string;
      subtitle: string;
      items: FaqItem[];
      closeBtn: string;
    };
    contact: {
      title: string;
      subtitle: string;
      tollFreeLabel: string;
      tollFreeHours: string;
      tollFreeNumber: string;
      whatsappLabel: string;
      whatsappHint: string;
      whatsappNumber: string;
      emailLabel: string;
      emailHint: string;
      emailAddress: string;
      emergencyLabel: string;
      emergencyDesc: string;
      emergencyNumber: string;
      closeBtn: string;
    };
    login: {
      title: string;
      subtitle: string;
      citizenTab: string;
      officerTab: string;
      aadhaarLabel: string;
      aadhaarPlaceholder: string;
      noAadhaarPrompt: string;
      createAadhaarLink: string;
      otpLabel: string;
      otpPlaceholder: string;
      sendOtpBtn: string;
      verifyBtn: string;
      officerIdLabel: string;
      officerIdPlaceholder: string;
      passwordLabel: string;
      passwordPlaceholder: string;
      officerLoginBtn: string;
      offlineNoticeTitle: string;
      offlineNoticeBody: string;
      demoSuccessMessage: string;
      emptyCitizenError: string;
      invalidAadhaarError: string;
      emptyOfficerError: string;
      closeBtn: string;
    };
  };
  hero: LandingHeroTranslation;
  notFound: {
    badge: string;
    code: string;
    title: string;
    subtitle: string;
    description: string;
    homeBtn: string;
    intakeBtn: string;
    trackerBtn: string;
  };
  intake: {
    title: string;
    subtitle: string;
    langLabel: string;
    nextBtn: string;
    backBtn: string;
    stepper: {
      title: string;
      stepPrefix: string;
      ofLabel: string;
      step1: string;
      step2: string;
      step3: string;
      step1Short: string;
      step2Short: string;
      step3Short: string;
      done: string;
    };
    identity: {
      identityToggleTitle: string;
      identityStandardTitle: string;
      identityStandardDesc: string;
      identityAnonTitle: string;
      identityAnonDesc: string;
      vigilanceAnonHint: string;
    };
    anonymousBanner: {
      text: string;
      disableBtn: string;
    };
    section1: {
      title: string;
      subtitle: string;
      typeTab: string;
      voiceTab: string;
      descLabel: string;
      descPlaceholder: string;
      descHint: string;
      charSuffix: string;
    };
    voice: {
      title: string;
      recordingTitle: string;
      speakHint: string;
      startBtn: string;
      stopBtn: string;
      recordAgainBtn: string;
      recordingActivePrefix: string;
      transcribedNotice: string;
      simulatedBadge: string;
      micUnavailableTitle: string;
      micUnavailableDesc: string;
      insertDemoVoiceBtn: string;
      playbackLabel: string;
      speakPromptPrefix: string;
    };
    attachments: {
      title: string;
      optional: string;
      subtitle: string;
      chooseBtn: string;
      selectedCountLabel: string;
      removeBtn: string;
      fileTooLargeError: string;
    };
    section2: {
      title: string;
      subtitle: string;
      districtLabel: string;
      wardLabel: string;
      wardPlaceholder: string;
      landmarkLabel: string;
      landmarkPlaceholder: string;
    };
    section3: {
      title: string;
      subtitle: string;
      categoryLabel: string;
      categoryDefault: string;
      urgencyLabel: string;
      urgencyHint: string;
    };
    urgencyOptions: Record<UrgencyLevel, { label: string; sla: string }>;
    categories: Record<string, string>;
    declaration: {
      confirmText: string;
      saveDraftBtn: string;
      continueBtn: string;
      incompleteHint: string;
    };
    validation: {
      descRequiredError: string;
      wardRequiredError: string;
      categoryRequiredError: string;
      confirmRequiredError: string;
      validationBanner: string;
    };
    sidebar: {
      sensitiveTitle: string;
      privacyBadge: string;
      sensitiveText: string;
      anonymousBtn: string;
      anonymousActiveBtn: string;
      helpTitle: string;
      helpText: string;
      contactBtn: string;
      demoTitle: string;
      demoBadge: string;
      loadSampleLink: string;
      demoWaterTitle: string;
      demoWaterSub: string;
      demoRoadTitle: string;
      demoRoadSub: string;
      privacyNote: string;
    };
    draft: {
      savedToast: string;
      restoredBanner: string;
      discardBtn: string;
    };
    reviewModal: {
      title: string;
      descLabel: string;
      locationLabel: string;
      landmarkLabel: string;
      noneProvided: string;
      notSpecified: string;
      categoryLabel: string;
      urgencyLabel: string;
      prioritySuffix: string;
      identityLabel: string;
      identityAnon: string;
      identityStandard: string;
      attachmentsLabel: string;
      editBtn: string;
      submitBtn: string;
    };
    successModal: {
      badge: string;
      title: string;
      subtitlePrefix: string;
      subtitleSuffix: string;
      ticketLabel: string;
      targetLabel: string;
      copyTicketBtn: string;
      copiedTicketBtn: string;
      trackBtn: string;
      fileAnotherBtn: string;
    };
  };
  tracker: {
    badge: string;
    title: string;
    subtitle: string;
    fileNewBtn: string;
    searchPlaceholder: string;
    searchBtn: string;
    emptySearchError: string;
    notFoundTitle: string;
    notFoundDesc: string;
    resetSearchBtn: string;
    showSampleBtn: string;
    recentTicketsLabel: string;
    recentLimitNotice: string;
    referenceLabel: string;
    categoryLabel: string;
    urgencyLabel: string;
    slaLabel: string;
    slaRemainingSuffix: string;
    locationLabel: string;
    departmentLabel: string;
    officerLabel: string;
    descriptionLabel: string;
    filedOnLabel: string;
    filedToday: string;
    anonymousBadge: string;
    attachmentsLabel: string;
    statuses: Record<GrievanceStatus, string>;
    departments: Record<string, string>;
    timelineTitle: string;
    closureGate: {
      title: string;
      promptQuestion: string;
      promptHint: string;
      closurePendingTitle: string;
      closurePendingDesc: string;
      closureStepPendingNote: string;
      commentLabel: string;
      commentPlaceholder: string;
      yesBtn: string;
      noBtn: string;
      closedBannerTitle: string;
      closedBannerDesc: string;
      reopenedBannerTitle: string;
      reopenedBannerDesc: string;
      citizenCommentLabel: string;
    };
  };
}

const TRANSLATIONS: Record<Language, Translations> = {
  en: {
    ...siteTranslations.en,
    hero: landingTranslations.en,
    notFound: notFoundTranslations.en,
    intake: intakeTranslations.en,
    tracker: trackerTranslations.en,
  },
  hi: {
    ...siteTranslations.hi,
    hero: landingTranslations.hi,
    notFound: notFoundTranslations.hi,
    intake: intakeTranslations.hi,
    tracker: trackerTranslations.hi,
  },
  mr: {
    ...siteTranslations.mr,
    hero: landingTranslations.mr,
    notFound: notFoundTranslations.mr,
    intake: intakeTranslations.mr,
    tracker: trackerTranslations.mr,
  },
};

export interface AppContextValue {
  language: Language;
  setLanguage: (lang: Language) => void;
  isLanguageSwitching: boolean;
  fontSize: FontSize;
  setFontSize: (size: FontSize) => void;
  activeModal: ModalType;
  openModal: (modal: ModalType) => void;
  closeModal: () => void;
  t: Translations;
}

const AppContext = createContext<AppContextValue | undefined>(undefined);

function getInitialLanguage(): Language {
  try {
    const saved = localStorage.getItem(LANGUAGE_STORAGE_KEY);
    if (saved === 'en' || saved === 'hi' || saved === 'mr') {
      return saved;
    }
  } catch {
    // Ignore storage read errors
  }
  return 'en';
}

function getInitialFontSize(): FontSize {
  try {
    const saved = localStorage.getItem(FONT_SIZE_STORAGE_KEY);
    if (saved === 'sm' || saved === 'md' || saved === 'lg') {
      return saved;
    }
  } catch {
    // Ignore storage read errors
  }
  return 'md';
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [language, setLanguageState] = useState<Language>(getInitialLanguage);
  const [fontSize, setFontSizeState] = useState<FontSize>(getInitialFontSize);
  const [activeModal, setActiveModal] = useState<ModalType>('none');
  const [isLanguageSwitching, setIsLanguageSwitching] = useState(false);
  const langTimerRef = useRef<number | null>(null);
  const prefersReduced = useReducedMotion();

  const setLanguage = (lang: Language) => {
    if (lang === language) return;
    if (langTimerRef.current !== null) {
      window.clearTimeout(langTimerRef.current);
    }
    setIsLanguageSwitching(true);
    setLanguageState(lang);
    try {
      localStorage.setItem(LANGUAGE_STORAGE_KEY, lang);
    } catch {
      // Ignore storage write errors
    }
    langTimerRef.current = window.setTimeout(
      () => {
        setIsLanguageSwitching(false);
        langTimerRef.current = null;
      },
      prefersReduced ? 120 : 420
    );
  };

  useEffect(() => {
    return () => {
      if (langTimerRef.current !== null) {
        window.clearTimeout(langTimerRef.current);
      }
    };
  }, []);

  const setFontSize = (size: FontSize) => {
    setFontSizeState(size);
    try {
      localStorage.setItem(FONT_SIZE_STORAGE_KEY, size);
    } catch {
      // Ignore storage write errors
    }
  };

  const openModal = (modal: ModalType) => {
    setActiveModal(modal);
  };

  const closeModal = () => {
    setActiveModal('none');
  };

  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  useEffect(() => {
    document.documentElement.style.fontSize = FONT_SCALE_PX[fontSize];
  }, [fontSize]);

  const value = useMemo<AppContextValue>(
    () => ({
      language,
      setLanguage,
      isLanguageSwitching,
      fontSize,
      setFontSize,
      activeModal,
      openModal,
      closeModal,
      t: TRANSLATIONS[language],
    }),
    [language, isLanguageSwitching, fontSize, activeModal]
  );

  const switchLabel =
    language === 'hi'
      ? 'भाषा बदली जा रही है…'
      : language === 'mr'
        ? 'भाषा बदलत आहे…'
        : 'Updating language…';

  return (
    <AppContext.Provider value={value}>
      {children}
      <AnimatePresence>
        {isLanguageSwitching && (
          <motion.div
            role="status"
            aria-live="polite"
            initial={prefersReduced ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={prefersReduced ? undefined : { opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="fixed inset-0 z-[90] bg-slate-900/40 backdrop-blur-md flex items-center justify-center p-4 pointer-events-none"
          >
            <motion.div
              initial={prefersReduced ? false : { scale: 0.96, y: 6 }}
              animate={{ scale: 1, y: 0 }}
              exit={prefersReduced ? undefined : { scale: 0.98, y: 4 }}
              transition={{ duration: 0.2 }}
              className="rounded-2xl bg-white border border-slate-200 shadow-xl px-6 py-4 flex flex-col items-center gap-2.5 min-w-[210px]"
            >
              <div className="w-6 h-6 rounded-full border-2 border-slate-200 border-t-[#C2410C] animate-spin" />
              <p className="text-xs sm:text-sm font-bold text-[#0B2545]">{switchLabel}</p>
              <div className="w-36 h-1 rounded-full bg-slate-100 overflow-hidden">
                <motion.div
                  initial={{ scaleX: 0 }}
                  animate={{ scaleX: 1 }}
                  transition={{ duration: prefersReduced ? 0.1 : 0.38 }}
                  className="h-full w-full origin-left bg-gradient-to-r from-[#EA580C] via-[#0B2545] to-[#047857]"
                />
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </AppContext.Provider>
  );
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return ctx;
}
