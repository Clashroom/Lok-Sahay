import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { X } from 'lucide-react';
import { useApp, type Language } from '../../context/AppContext';
import { LANDING_ROUTES } from '../../config/landingConfig';
import lokSahayFullLogo from '../../assets/lok-sahay-full.png';
import monumentsSkyline from '../../assets/monuments-silhouette-navy.png';
import AuthTabSwitcher from './AuthTabSwitcher';
import CitizenAuthForm, { type CitizenAuthCopy } from './CitizenAuthForm';
import AuthorityAuthForm, { type AuthorityAuthCopy } from './AuthorityAuthForm';
import {
  AUTH_EASE,
  type AuthStatusMessageData,
  type AuthTab,
} from './authTypes';

interface AuthLocaleBundle {
  heading: string;
  closeLabel: string;
  tabGroupLabel: string;
  citizenTab: string;
  authorityTab: string;
  citizen: CitizenAuthCopy;
  authority: AuthorityAuthCopy;
}

const AUTH_COPY: Record<Language, AuthLocaleBundle> = {
  en: {
    heading: 'Sign in',
    closeLabel: 'Close sign in dialog',
    tabGroupLabel: 'Sign in account type',
    citizenTab: 'Citizen',
    authorityTab: 'Authority',
    citizen: {
      aadhaarLabel: 'Aadhaar Number',
      aadhaarPlaceholder: 'Enter your 12-digit Aadhaar number',
      noAadhaarPrompt: "Don't have an Aadhaar number?",
      enrolLinkLabel: 'Get One!',
      changeLabel: 'Change',
      backendTestNote: 'Local demo mode: use a fictional 12-digit number (not a real Aadhaar).',
      otpLabel: 'One-Time Password (OTP)',
      otpLabelBackend: 'One-Time Password (OTP)',
      otpPlaceholder: 'Enter 6-digit OTP',
      otpSentMessage: 'OTP Sent to your Registered Mobile Number.',
      otpResentMessage: 'A new demo OTP has been sent.',
      sendOtpBtn: 'Send OTP',
      sendingOtpBtn: 'Sending...',
      continueBtn: 'Continue to Citizen Dashboard',
      verifyingBtn: 'Verifying...',
      resendOtpBtn: 'Resend OTP',
      resendCooldownLabel: (s) => `Resend in ${s}s`,
      orLabel: 'OR',
      digilockerBtn: 'Sign in with DigiLocker',
      digilockerBadge: 'Demo Simulation',
      digilockerTitle: 'Simulated DigiLocker Consent',
      digilockerBody:
        'Hackathon demo only — no live government login or real Aadhaar data is accessed. Allow Lok Sahay to sign in using the synthetic profile below?',
      digilockerAllowBtn: 'Allow & Continue',
      digilockerCancelBtn: 'Cancel',
      digilockerCancelledMsg: 'DigiLocker sign-in was cancelled.',
      digilockerBackendNote:
        'DigiLocker simulation is disabled while live local backend OTP mode is active. Use a test Aadhaar number above to receive a backend OTP.',
      emptyAadhaarError: 'Enter your 12-digit Aadhaar number to continue.',
      invalidAadhaarError: 'Please enter a valid 12-digit Aadhaar number.',
      invalidOtpError: 'Please enter the 6-digit OTP.',
      demoAccountsTitle: 'Demo Accounts',
      demoHintSuffix: 'Backend OTP',
    },
    authority: {
      portalIdLabel: 'Portal ID',
      portalIdPlaceholder: 'Enter your Grievance Portal ID',
      passwordLabel: 'Password',
      passwordPlaceholder: 'Enter Portal Password',
      showPasswordLabel: 'Show password',
      hidePasswordLabel: 'Hide password',
      signInBtn: 'Sign in to Authority Dashboard',
      signingInBtn: 'Signing in...',
      emptyFieldsError: 'This field is required.',
      invalidCredentialsError: 'Invalid Portal ID or password. Please check your credentials.',
      demoAccountsTitle: 'Demo Accounts',
    },
  },
  hi: {
    heading: 'साइन इन',
    closeLabel: 'साइन इन विंडो बंद करें',
    tabGroupLabel: 'साइन इन खाता प्रकार',
    citizenTab: 'नागरिक',
    authorityTab: 'अधिकारी',
    citizen: {
      aadhaarLabel: 'आधार नंबर',
      aadhaarPlaceholder: 'अपना 12 अंकों का आधार नंबर दर्ज करें',
      noAadhaarPrompt: 'आधार नंबर नहीं है?',
      enrolLinkLabel: 'आधार नामांकन की जानकारी',
      changeLabel: 'बदलें',
      backendTestNote: 'लोकल डेमो मोड: कृपया काल्पनिक 12 अंकों की संख्या दर्ज करें।',
      otpLabel: 'वन-टाइम पासवर्ड (OTP)',
      otpLabelBackend: 'वन-टाइम पासवर्ड (OTP)',
      otpPlaceholder: '6 अंकों का OTP दर्ज करें',
      otpSentMessage: 'डेमो OTP भेजा गया। 123456 दर्ज करें (या बैकएंड टर्मिनल देखें)।',
      otpResentMessage: 'नया डेमो OTP भेजा गया है।',
      sendOtpBtn: 'OTP भेजें',
      sendingOtpBtn: 'भेजा जा रहा है...',
      continueBtn: 'नागरिक डैशबोर्ड पर आगे बढ़ें',
      verifyingBtn: 'सत्यापन हो रहा है...',
      resendOtpBtn: 'OTP फिर भेजें',
      resendCooldownLabel: (s) => `${s} सेकंड बाद भेजें`,
      orLabel: 'या',
      digilockerBtn: 'DigiLocker से साइन इन करें',
      digilockerBadge: 'डेमो सिमुलेशन',
      digilockerTitle: 'DigiLocker सहमति (सिमुलेशन)',
      digilockerBody:
        'यह केवल हैकाथॉन डेमो है — कोई वास्तविक सरकारी लॉगिन उपयोग नहीं किया जाता। क्या आप नीचे दिए गए सिंथेटिक प्रोफ़ाइल से साइन इन करना चाहते हैं?',
      digilockerAllowBtn: 'अनुमति दें व आगे बढ़ें',
      digilockerCancelBtn: 'रद्द करें',
      digilockerCancelledMsg: 'DigiLocker साइन इन रद्द किया गया।',
      digilockerBackendNote:
        'लोकल बैकएंड OTP मोड सक्रिय होने पर DigiLocker सिमुलेशन उपलब्ध नहीं है। कृपया ऊपर टेस्ट आधार नंबर से OTP मंगाएँ।',
      emptyAadhaarError: 'आगे बढ़ने के लिए 12 अंकों का आधार नंबर दर्ज करें।',
      invalidAadhaarError: 'कृपया मान्य 12 अंकों का आधार नंबर दर्ज करें।',
      invalidOtpError: 'कृपया 6 अंकों का OTP दर्ज करें।',
      demoAccountsTitle: 'डेमो खाते',
      demoHintSuffix: 'बैकएंड OTP',
    },
    authority: {
      portalIdLabel: 'पोर्टल आईडी',
      portalIdPlaceholder: 'अपना शिकायत पोर्टल आईडी दर्ज करें',
      passwordLabel: 'पासवर्ड',
      passwordPlaceholder: 'पोर्टल पासवर्ड दर्ज करें',
      showPasswordLabel: 'पासवर्ड दिखाएँ',
      hidePasswordLabel: 'पासवर्ड छिपाएँ',
      signInBtn: 'अधिकारी डैशबोर्ड में साइन इन करें',
      signingInBtn: 'साइन इन हो रहा है...',
      emptyFieldsError: 'यह फ़ील्ड आवश्यक है।',
      invalidCredentialsError: 'अमान्य पोर्टल आईडी या पासवर्ड। कृपया पुनः जांचें।',
      demoAccountsTitle: 'डेमो खाते',
    },
  },
  mr: {
    heading: 'साइन इन',
    closeLabel: 'साइन इन विंडो बंद करा',
    tabGroupLabel: 'साइन इन खाते प्रकार',
    citizenTab: 'नागरिक',
    authorityTab: 'प्राधिकरण',
    citizen: {
      aadhaarLabel: 'आधार क्रमांक',
      aadhaarPlaceholder: 'तुमचा १२ अंकी आधार क्रमांक टाका',
      noAadhaarPrompt: 'आधार क्रमांक नाही का?',
      enrolLinkLabel: 'आधार नोंदणी माहिती',
      changeLabel: 'बदला',
      backendTestNote: 'लोकल डेमो मोड: कृपया काल्पनिक १२ अंकी क्रमांक वापरा.',
      otpLabel: 'वन-टाइम पासवर्ड (OTP)',
      otpLabelBackend: 'वन-टाइम पासवर्ड (OTP)',
      otpPlaceholder: '६ अंकी OTP टाका',
      otpSentMessage: 'डेमो OTP पाठवला आहे. 123456 टाका (किंवा बॅकएंड टर्मिनल पहा).',
      otpResentMessage: 'नवीन डेमो OTP पाठवला आहे.',
      sendOtpBtn: 'OTP पाठवा',
      sendingOtpBtn: 'पाठवत आहे...',
      continueBtn: 'नागरिक डॅशबोर्डवर पुढे जा',
      verifyingBtn: 'पडताळणी होत आहे...',
      resendOtpBtn: 'OTP पुन्हा पाठवा',
      resendCooldownLabel: (s) => `${s} सेकंदांनंतर पुन्हा`,
      orLabel: 'किंवा',
      digilockerBtn: 'DigiLocker द्वारे साइन इन करा',
      digilockerBadge: 'डेमो सिम्युलेशन',
      digilockerTitle: 'DigiLocker संमती (सिम्युलेशन)',
      digilockerBody:
        'हा केवळ हॅकाथॉन डेमो आहे — प्रत्यक्ष सरकारी लॉगिन वापरले जात नाही. खालील डेमो प्रोफाईलसह साइन इन करायचे का?',
      digilockerAllowBtn: 'परवानगी द्या व पुढे जा',
      digilockerCancelBtn: 'रद्द करा',
      digilockerCancelledMsg: 'DigiLocker साइन इन रद्द करण्यात आले.',
      digilockerBackendNote:
        'लोकल बॅकएंड OTP मोड सुरू असताना DigiLocker सिम्युलेशन उपलब्ध नाही. कृपया वरील चाचणी आधार क्रमांकासह OTP मिळवा.',
      emptyAadhaarError: 'पुढे जाण्यासाठी १२ अंकी आधार क्रमांक टाका.',
      invalidAadhaarError: 'कृपया वैध १२ अंकी आधार क्रमांक टाका.',
      invalidOtpError: 'कृपया ६ अंकी OTP टाका.',
      demoAccountsTitle: 'डेमो खाती',
      demoHintSuffix: 'बॅकएंड OTP',
    },
    authority: {
      portalIdLabel: 'पोर्टल आयडी',
      portalIdPlaceholder: 'तुमचा तक्रार पोर्टल आयडी टाका',
      passwordLabel: 'पासवर्ड',
      passwordPlaceholder: 'पोर्टल पासवर्ड टाका',
      showPasswordLabel: 'पासवर्ड दाखवा',
      hidePasswordLabel: 'पासवर्ड लपवा',
      signInBtn: 'प्राधिकरण डॅशबोर्डवर साइन इन करा',
      signingInBtn: 'साइन इन होत आहे...',
      emptyFieldsError: 'हे रकाने आवश्यक आहे.',
      invalidCredentialsError: 'अवैध पोर्टल आयडी किंवा पासवर्ड. कृपया तपासा.',
      demoAccountsTitle: 'डेमो खाती',
    },
  },
};

function getFocusableElements(container: HTMLElement | null): HTMLElement[] {
  if (!container) return [];
  const selectors = [
    'a[href]',
    'button:not([disabled])',
    'input:not([disabled])',
    'select:not([disabled])',
    'textarea:not([disabled])',
    '[tabindex]:not([tabindex="-1"])',
  ].join(',');
  return Array.from(container.querySelectorAll<HTMLElement>(selectors)).filter(
    (el) => !el.hasAttribute('hidden') && el.offsetParent !== null
  );
}

export default function AuthModal() {
  const { closeModal, language } = useApp();
  const navigate = useNavigate();
  const prefersReduced = useReducedMotion();
  const copy = AUTH_COPY[language];

  const [activeTab, setActiveTab] = useState<AuthTab>('citizen');
  const [aadhaar, setAadhaar] = useState('');
  const [portalId, setPortalId] = useState('');
  const [isBusy, setIsBusy] = useState(false);
  const [statusMessage, setStatusMessage] = useState<AuthStatusMessageData | null>(null);

  const dialogRef = useRef<HTMLDivElement>(null);
  const pointerDownOnBackdropRef = useRef(false);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const citizenTabRef = useRef<HTMLButtonElement>(null);
  const authorityTabRef = useRef<HTMLButtonElement>(null);

  const hasFormInput = useCallback(() => {
    if (aadhaar.trim().length > 0 || portalId.trim().length > 0) return true;
    const fields = dialogRef.current?.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>(
      'input:not([type="checkbox"]):not([type="radio"]), textarea'
    );
    if (!fields) return false;
    return Array.from(fields).some((el) => el.value.trim().length > 0);
  }, [aadhaar, portalId]);

  const handleClose = useCallback(() => {
    if (isBusy) return;
    closeModal();
  }, [isBusy, closeModal]);

  const handleTabChange = (nextTab: AuthTab) => {
    if (isBusy || nextTab === activeTab) return;
    setActiveTab(nextTab);
    setStatusMessage(null);
  };

  // Prevent background scrolling while open
  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, []);

  // Focus trap, Escape key handling, and focus restoration
  useEffect(() => {
    previousFocusRef.current = document.activeElement as HTMLElement | null;

    const focusTimer = window.setTimeout(() => {
      const target =
        dialogRef.current?.querySelector<HTMLInputElement>('input:not([disabled])') ??
        getFocusableElements(dialogRef.current)[0];
      if (target) {
        target.focus();
      } else {
        dialogRef.current?.focus();
      }
    }, 20);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (!isBusy) {
          e.preventDefault();
          closeModal();
        }
        return;
      }

      if (e.key === 'Tab') {
        const focusables = getFocusableElements(dialogRef.current);
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];

        if (e.shiftKey) {
          if (
            document.activeElement === first ||
            !dialogRef.current?.contains(document.activeElement)
          ) {
            e.preventDefault();
            last.focus();
          }
        } else if (
          document.activeElement === last ||
          !dialogRef.current?.contains(document.activeElement)
        ) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener('keydown', handleKeyDown);
      if (previousFocusRef.current && typeof previousFocusRef.current.focus === 'function') {
        previousFocusRef.current.focus();
      }
    };
  }, [closeModal, isBusy]);

  const handleCitizenSuccess = () => {
    closeModal();
    navigate(LANDING_ROUTES.citizenDashboard);
  };

  const handleAuthoritySuccess = (role: 'officer' | 'admin' | 'postal_desk') => {
    closeModal();
    navigate(role === 'admin' ? '/admin' : role === 'postal_desk' ? '/postal' : '/officer');
  };

  return (
    <motion.div
      initial={prefersReduced ? false : { opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={prefersReduced ? undefined : { opacity: 0 }}
      transition={{ duration: 0.22, ease: AUTH_EASE }}
      className="fixed inset-0 z-[60] flex items-center justify-center p-3 sm:p-5 bg-slate-950/60 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-heading"
      onPointerDown={(e) => {
        pointerDownOnBackdropRef.current = e.target === e.currentTarget;
      }}
      onClick={(e) => {
        const startedOnBackdrop = pointerDownOnBackdropRef.current;
        pointerDownOnBackdropRef.current = false;
        if (startedOnBackdrop && e.target === e.currentTarget && !isBusy && !hasFormInput()) {
          handleClose();
        }
      }}
    >
      <motion.div
        ref={dialogRef}
        tabIndex={-1}
        initial={prefersReduced ? false : { opacity: 0, scale: 0.97, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={prefersReduced ? undefined : { opacity: 0, scale: 0.97, y: 8 }}
        transition={{ duration: 0.22, ease: AUTH_EASE }}
        className="relative w-full max-w-[500px] max-h-[92dvh] flex flex-col bg-white rounded-3xl border border-slate-200/80 shadow-[0_24px_60px_rgba(11,37,69,0.22)] overflow-hidden focus:outline-none"
      >
        {/* Subtle top-right close icon */}
        <button
          type="button"
          onClick={handleClose}
          disabled={isBusy}
          aria-label={copy.closeLabel}
          className="absolute top-3.5 right-3.5 z-20 min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-full text-slate-500 hover:text-[#0B2545] hover:bg-slate-100 transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0B2545]/30 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
        >
          <X className="w-5 h-5" aria-hidden="true" />
        </button>

        {/* Inner body — no vertical scrollbar on desktop, safe scroll only on tiny viewports */}
        <div className="relative z-10 overflow-y-auto sm:overflow-y-visible px-6 sm:px-10 pt-7 sm:pt-8 pb-16 sm:pb-20 flex flex-col">
          {/* Brand Logo */}
          <div className="flex justify-center mb-4">
            <img
              src={lokSahayFullLogo}
              alt="Lok Sahay — Aapli Samasya, Aamcha Prayas"
              className="h-14 sm:h-16 w-auto object-contain select-none"
              draggable={false}
            />
          </div>

          {/* Serif Heading */}
          <h2
            id="auth-modal-heading"
            className="font-heading text-[28px] sm:text-[32px] font-bold text-[#102E54] text-center tracking-tight leading-tight mb-4"
          >
            {copy.heading}
          </h2>

          {/* Segmented Citizen / Authority Switcher */}
          <div className="mb-5">
            <AuthTabSwitcher
              activeTab={activeTab}
              onChange={handleTabChange}
              citizenLabel={copy.citizenTab}
              authorityLabel={copy.authorityTab}
              groupLabel={copy.tabGroupLabel}
              disabled={isBusy}
              citizenTabRef={citizenTabRef}
              authorityTabRef={authorityTabRef}
            />
          </div>

          {/* Animated Tab Form Content — fixed min-height keeps card size identical across tabs */}
          <div className="min-h-[285px]">
            <AnimatePresence mode="wait" initial={false}>
              {activeTab === 'citizen' ? (
                <motion.div
                  key="auth-tab-citizen"
                  initial={prefersReduced ? false : { opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={prefersReduced ? undefined : { opacity: 0, x: -10 }}
                  transition={{ duration: 0.2, ease: AUTH_EASE }}
                >
                  <CitizenAuthForm
                    aadhaar={aadhaar}
                    onAadhaarChange={setAadhaar}
                    copy={copy.citizen}
                    onSuccess={handleCitizenSuccess}
                    onBusyChange={setIsBusy}
                    onStatusChange={setStatusMessage}
                    statusMessage={statusMessage}
                  />
                </motion.div>
              ) : (
                <motion.div
                  key="auth-tab-authority"
                  initial={prefersReduced ? false : { opacity: 0, x: 10 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={prefersReduced ? undefined : { opacity: 0, x: 10 }}
                  transition={{ duration: 0.2, ease: AUTH_EASE }}
                >
                  <AuthorityAuthForm
                    portalId={portalId}
                    onPortalIdChange={setPortalId}
                    copy={copy.authority}
                    onSuccess={handleAuthoritySuccess}
                    onBusyChange={setIsBusy}
                    onStatusChange={setStatusMessage}
                    statusMessage={statusMessage}
                  />
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>

        {/* Stationary decorative Indian architectural skyline anchored to bottom */}
        <div
          aria-hidden="true"
          className="pointer-events-none select-none absolute inset-x-0 bottom-0 z-0 hidden [@media(min-height:560px)]:block overflow-hidden"
        >
          <img
            src={monumentsSkyline}
            alt=""
            className="w-full h-auto max-h-[82px] sm:max-h-[92px] object-cover object-bottom grayscale opacity-[0.16]"
            draggable={false}
          />
        </div>
      </motion.div>
    </motion.div>
  );
}
