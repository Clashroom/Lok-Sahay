import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  XMarkIcon,
  ChevronDownIcon,
  PhoneIcon,
  EnvelopeIcon,
  ExclamationTriangleIcon,
  ShieldCheckIcon,
  UserCircleIcon,
  BuildingOffice2Icon,
} from '@heroicons/react/24/outline';
import { useApp, type ModalType } from '../../context/AppContext';
import { CONTACT_CHANNELS, ENABLE_BACKEND_API } from '../../config/siteConfig';
import { LANDING_ROUTES } from '../../config/landingConfig';
import {
  CITIZEN_PREVIEW_ACCOUNTS,
  LOCAL_PREVIEW_ACCOUNTS,
  loginAsCitizen,
  loginAsOfficer,
} from '../../services/authSession';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { HelpCircleGovIcon } from '../icons/GovIcons';
import { CIVIC_EASE, CIVIC_SPRING } from '../../lib/motion';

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
    (el) => !el.hasAttribute('hidden') && el.offsetParent !== null,
  );
}

function formatAadhaarInput(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 12);
  return digits.replace(/(\d{4})(?=\d)/g, '$1 ');
}

function normalizeAadhaarDigits(value: string): string {
  return value.replace(/\D/g, '');
}

function isValidAadhaarInput(value: string): boolean {
  return /^\d{12}$/.test(normalizeAadhaarDigits(value));
}

function GlobalModalContent({ modal }: { modal: Exclude<ModalType, 'none'> }) {
  const { closeModal, t } = useApp();
  const navigate = useNavigate();
  const prefersReduced = useReducedMotion();
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);
  const [loginTab, setLoginTab] = useState<'citizen' | 'officer'>('citizen');
  const [aadhaar, setAadhaar] = useState('');
  const [otp, setOtp] = useState('');
  const [otpRequested, setOtpRequested] = useState(false);
  const [officerId, setOfficerId] = useState('');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loginPending, setLoginPending] = useState(false);

  const dialogRef = useRef<HTMLDivElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const citizenTabRef = useRef<HTMLButtonElement>(null);
  const officerTabRef = useRef<HTMLButtonElement>(null);

  // Focus first element on mount, trap Tab/Shift+Tab, handle Escape, and restore focus on unmount
  useEffect(() => {
    previousFocusRef.current = document.activeElement as HTMLElement | null;

    const focusTimer = window.setTimeout(() => {
      const focusables = getFocusableElements(dialogRef.current);
      if (focusables.length > 0) {
        focusables[0].focus();
      } else {
        dialogRef.current?.focus();
      }
    }, 0);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeModal();
        return;
      }

      if (e.key === 'Tab') {
        const focusables = getFocusableElements(dialogRef.current);
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];

        if (e.shiftKey) {
          if (document.activeElement === first || !dialogRef.current?.contains(document.activeElement)) {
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
  }, [closeModal]);

  const handleRequestOtp = async () => {
    const aadhaarDigits = normalizeAadhaarDigits(aadhaar);
    if (!aadhaarDigits || !isValidAadhaarInput(aadhaarDigits)) {
      setLoginError(t.modals.login.invalidAadhaarError);
      return;
    }
    const matchedCitizen = CITIZEN_PREVIEW_ACCOUNTS.find(
      (acct) => acct.aadhaar === aadhaarDigits
    );
    setLoginPending(true);
    setLoginError(null);
    if (!ENABLE_BACKEND_API) {
      setLoginPending(false);
      setOtpRequested(true);
      return;
    }
    try {
      const response = await fetch('/api/citizen/otp/request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: matchedCitizen?.mobile ?? aadhaarDigits }),
      });
      const payload = await response.json() as { data?: { sent?: boolean }; error?: { message?: string } };
      if (!response.ok || !payload.data?.sent) throw new Error(payload.error?.message ?? 'Could not send OTP');
      setOtpRequested(true);
    } catch (error) {
      setLoginError(error instanceof Error ? error.message : 'Could not send OTP');
    } finally {
      setLoginPending(false);
    }
  };

  const handleCitizenSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const aadhaarDigits = normalizeAadhaarDigits(aadhaar);

    if (!aadhaarDigits) {
      setLoginError(t.modals.login.emptyCitizenError);
      return;
    }

    if (!isValidAadhaarInput(aadhaarDigits)) {
      setLoginError(t.modals.login.invalidAadhaarError);
      return;
    }

    if (!/^\d{6}$/.test(otp)) {
      setLoginError(t.modals.login.otpPlaceholder);
      return;
    }

    const matchedCitizen = CITIZEN_PREVIEW_ACCOUNTS.find(
      (acct) => acct.aadhaar === aadhaarDigits
    );
    const maskedAadhaar =
      matchedCitizen?.aadhaarMasked ?? `XXXX-XXXX-${aadhaarDigits.slice(-4)}`;

    setLoginPending(true);
    setLoginError(null);
    if (!ENABLE_BACKEND_API) {
      setLoginPending(false);
      if (matchedCitizen && otp !== matchedCitizen.otpHint) {
        setLoginError('Invalid OTP. Use preview OTP 123456.');
        return;
      }
      loginAsCitizen(
        matchedCitizen?.ticketRef,
        matchedCitizen?.display_name ?? maskedAadhaar,
        {
          mobile_masked: matchedCitizen?.mobileMasked ?? 'XXXXXX0000',
          aadhaar_masked: maskedAadhaar,
          address_line: matchedCitizen
            ? `${matchedCitizen.area}, ${matchedCitizen.taluka}, ${matchedCitizen.district}`
            : undefined,
        }
      );
      closeModal();
      navigate(LANDING_ROUTES.citizenDashboard);
      return;
    }
    try {
      const response = await fetch('/api/citizen/otp/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: matchedCitizen?.mobile ?? aadhaarDigits, otp }),
      });
      const payload = await response.json() as {
        data?: { user?: { id: string; role: 'citizen'; display_name: string } };
        error?: { message?: string };
      };
      if (!response.ok || !payload.data?.user) throw new Error(payload.error?.message ?? 'Invalid OTP');

      loginAsCitizen(
        matchedCitizen?.ticketRef,
        payload.data.user.display_name || matchedCitizen?.display_name || maskedAadhaar,
        {
          mobile_masked: matchedCitizen?.mobileMasked ?? 'XXXXXX0000',
          aadhaar_masked: maskedAadhaar,
          address_line: matchedCitizen
            ? `${matchedCitizen.area}, ${matchedCitizen.taluka}, ${matchedCitizen.district}`
            : undefined,
        }
      );
      closeModal();
      navigate(LANDING_ROUTES.citizenDashboard);
    } catch (error) {
      setLoginError(error instanceof Error ? error.message : 'Sign-in is unavailable');
    } finally {
      setLoginPending(false);
    }
  };

  const handleOfficerSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!officerId.trim() || !password.trim()) {
      setLoginError(t.modals.login.emptyOfficerError);
      return;
    }
    setLoginError(null);
    if (!ENABLE_BACKEND_API) {
      const matched = LOCAL_PREVIEW_ACCOUNTS.find(
        (acc) =>
          acc.id.toUpperCase() === officerId.trim().toUpperCase() &&
          acc.passwordHint === password.trim()
      );
      if (!matched) {
        setLoginError('Sign-in failed. Check the provided credentials.');
        return;
      }
      const session = loginAsOfficer(matched.id, matched.role, matched.department_id);
      closeModal();
      navigate(session.role === 'admin' ? '/admin/policy' : '/officer');
      return;
    }
    setLoginPending(true);
    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ officerId, password }),
      });
      const rawText = await response.text();
      let payload: {
        data?: { user?: { id: string; role: 'officer' | 'admin'; department_id: string } };
      } = {};
      if (rawText) {
        try {
          payload = JSON.parse(rawText);
        } catch {
          payload = {};
        }
      }
      const user = payload.data?.user;
      if (response.ok && user) {
        const session = loginAsOfficer(user.id, user.role, user.department_id);
        closeModal();
        navigate(session.role === 'admin' ? '/admin/policy' : '/officer');
        return;
      }

      // If backend responded with an explicit 4xx rejection (e.g. wrong password), fail directly.
      if (response.status >= 400 && response.status < 500) {
        throw new Error('Sign-in failed. Check the provided credentials.');
      }

      // Otherwise (5xx / empty proxy response when backend is offline), try local demo accounts.
      const matched = LOCAL_PREVIEW_ACCOUNTS.find(
        (acc) =>
          acc.id.toUpperCase() === officerId.trim().toUpperCase() &&
          acc.passwordHint === password.trim()
      );
      if (!matched) {
        throw new Error('Sign-in failed. Check the provided credentials.');
      }
      const session = loginAsOfficer(matched.id, matched.role, matched.department_id);
      closeModal();
      navigate(session.role === 'admin' ? '/admin/policy' : '/officer');
    } catch (error) {
      // Network failure: fallback to local preview accounts if credentials match.
      if (!(error instanceof Error && error.message.startsWith('Sign-in failed'))) {
        const matched = LOCAL_PREVIEW_ACCOUNTS.find(
          (acc) =>
            acc.id.toUpperCase() === officerId.trim().toUpperCase() &&
            acc.passwordHint === password.trim()
        );
        if (matched) {
          const session = loginAsOfficer(matched.id, matched.role, matched.department_id);
          closeModal();
          navigate(session.role === 'admin' ? '/admin/policy' : '/officer');
          return;
        }
      }
      setLoginError(error instanceof Error ? error.message : 'Sign-in is unavailable.');
    } finally {
      setLoginPending(false);
    }
  };

  const handleTabKeyDown = (e: ReactKeyboardEvent<HTMLButtonElement>) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      const next = loginTab === 'citizen' ? 'officer' : 'citizen';
      setLoginTab(next);
      setLoginError(null);
      if (next === 'citizen') {
        citizenTabRef.current?.focus();
      } else {
        officerTabRef.current?.focus();
      }
    }
  };

  const hasLoginProgress =
    modal === 'login' &&
    Boolean(
      aadhaar.trim() ||
        otp.trim() ||
        otpRequested ||
        officerId.trim() ||
        password.trim()
    );

  return (
    <motion.div
      initial={prefersReduced ? false : { opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={prefersReduced ? undefined : { opacity: 0 }}
      transition={{ duration: 0.2, ease: CIVIC_EASE }}
      className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="global-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !hasLoginProgress) {
          closeModal();
        }
      }}
    >
      <motion.div
        ref={dialogRef}
        tabIndex={-1}
        initial={prefersReduced ? false : { opacity: 0, scale: 0.96, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={prefersReduced ? undefined : { opacity: 0, scale: 0.97, y: 8 }}
        transition={CIVIC_SPRING}
        className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-xl max-h-[90vh] flex flex-col overflow-hidden focus:outline-none"
      >
        {/* FAQs Modal */}
        {modal === 'faqs' && (
          <>
            <div className="px-6 py-4 bg-[#102E54] text-white flex items-start justify-between gap-4 shrink-0">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center shrink-0">
                  <HelpCircleGovIcon className="w-5 h-5 text-orange-300" />
                </div>
                <div>
                  <h2 id="global-modal-title" className="text-lg font-bold leading-snug">
                    {t.modals.faqs.title}
                  </h2>
                  <p className="text-xs text-slate-200 mt-0.5">{t.modals.faqs.subtitle}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={closeModal}
                aria-label={t.common.close}
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg text-slate-200 hover:text-white hover:bg-white/15 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60 cursor-pointer"
              >
                <XMarkIcon className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-3">
              {t.modals.faqs.items.map((item, idx) => {
                const isOpen = openFaqIdx === idx;
                return (
                  <div
                    key={idx}
                    className={`rounded-xl border overflow-hidden transition-colors ${
                      isOpen ? 'border-[#C2410C]/60 bg-white' : 'border-slate-200 bg-slate-50/60'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setOpenFaqIdx(isOpen ? null : idx)}
                      aria-expanded={isOpen}
                      aria-controls={`faq-modal-panel-${idx}`}
                      className="w-full min-h-[44px] px-4 py-3.5 text-left flex items-center justify-between gap-3 hover:bg-slate-100/80 transition-colors cursor-pointer"
                    >
                      <span
                        className={`text-sm font-bold leading-snug ${
                          isOpen ? 'text-[#C2410C]' : 'text-[#0B2545]'
                        }`}
                      >
                        {item.q}
                      </span>
                      <ChevronDownIcon
                        className={`w-4 h-4 shrink-0 transition-transform duration-200 ${
                          isOpen ? 'rotate-180 text-[#C2410C]' : 'text-slate-600'
                        }`}
                      />
                    </button>
                    <AnimatePresence initial={false}>
                      {isOpen && (
                        <motion.div
                          key={`faq-modal-panel-${idx}`}
                          id={`faq-modal-panel-${idx}`}
                          initial={prefersReduced ? false : { height: 0, opacity: 0 }}
                          animate={{ height: 'auto', opacity: 1 }}
                          exit={prefersReduced ? undefined : { height: 0, opacity: 0 }}
                          transition={{ duration: 0.24, ease: CIVIC_EASE }}
                          onClick={() => setOpenFaqIdx(null)}
                          className="overflow-hidden border-t border-slate-200/70 bg-white cursor-pointer"
                        >
                          <div className="px-4 pb-3.5 pt-2 text-xs sm:text-sm text-slate-700 leading-relaxed">
                            {item.a}
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                );
              })}
            </div>

            <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex justify-end shrink-0">
              <button
                type="button"
                onClick={closeModal}
                className="min-h-[44px] px-5 py-2 rounded-lg bg-[#0B2545] hover:bg-[#163B6B] text-white text-sm font-semibold transition-colors cursor-pointer"
              >
                {t.modals.faqs.closeBtn}
              </button>
            </div>
          </>
        )}

        {/* Contact Us / Helpdesk Modal */}
        {modal === 'contact' && (
          <>
            <div className="px-6 py-4 bg-[#102E54] text-white flex items-start justify-between gap-4 shrink-0">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center shrink-0">
                  <PhoneIcon className="w-5 h-5 text-orange-300" />
                </div>
                <div>
                  <h2 id="global-modal-title" className="text-lg font-bold leading-snug">
                    {t.modals.contact.title}
                  </h2>
                  <p className="text-xs text-slate-200 mt-0.5">{t.modals.contact.subtitle}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={closeModal}
                aria-label={t.common.close}
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg text-slate-200 hover:text-white hover:bg-white/15 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60 cursor-pointer"
              >
                <XMarkIcon className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-3.5">
              {/* Toll-Free Helpline */}
              <div className="p-4 rounded-xl border border-blue-200 bg-blue-50/70 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-xl bg-white border border-blue-200 text-[#0B2545] flex items-center justify-center shrink-0">
                    <PhoneIcon className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="text-sm font-bold text-[#0B2545]">
                      {t.modals.contact.tollFreeLabel}
                    </p>
                    <p className="text-xs text-slate-600">{t.modals.contact.tollFreeHours}</p>
                  </div>
                </div>
                <a
                  href={CONTACT_CHANNELS.tollFreeHref}
                  className="min-h-[44px] inline-flex items-center px-3 py-2 rounded-lg text-sm sm:text-base font-extrabold text-[#0B2545] hover:text-[#C2410C] hover:bg-white/80 whitespace-nowrap transition-colors"
                >
                  {t.modals.contact.tollFreeNumber}
                </a>
              </div>

              {/* Email Support */}
              <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-xl bg-white border border-slate-200 text-slate-700 flex items-center justify-center shrink-0">
                    <EnvelopeIcon className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="text-sm font-bold text-slate-900">
                      {t.modals.contact.emailLabel}
                    </p>
                    <p className="text-xs text-slate-600">{t.modals.contact.emailHint}</p>
                  </div>
                </div>
                <a
                  href={CONTACT_CHANNELS.emailHref}
                  className="min-h-[44px] inline-flex items-center px-2 py-1 text-xs sm:text-sm font-bold text-[#1D4ED8] hover:underline break-all"
                >
                  {t.modals.contact.emailAddress}
                </a>
              </div>

              {/* Emergency Escalation */}
              <div className="p-4 rounded-xl border border-orange-200 bg-orange-50/80 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-start gap-3 flex-1 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-white border border-orange-200 text-[#C2410C] flex items-center justify-center shrink-0">
                    <ExclamationTriangleIcon className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="text-sm font-bold text-orange-950">
                      {t.modals.contact.emergencyLabel}
                    </p>
                    <p className="text-xs text-orange-900 mt-0.5">
                      {t.modals.contact.emergencyDesc}
                    </p>
                  </div>
                </div>
                <a
                  href={CONTACT_CHANNELS.emergencyHref}
                  className="min-h-[44px] inline-flex items-center px-3.5 py-2 rounded-lg bg-[#C2410C] hover:bg-[#9A3412] text-white text-xs sm:text-sm font-extrabold whitespace-nowrap transition-colors"
                >
                  {t.modals.contact.emergencyNumber}
                </a>
              </div>
            </div>

            <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex justify-end shrink-0">
              <button
                type="button"
                onClick={closeModal}
                className="min-h-[44px] px-5 py-2 rounded-lg bg-[#0B2545] hover:bg-[#163B6B] text-white text-sm font-semibold transition-colors cursor-pointer"
              >
                {t.modals.contact.closeBtn}
              </button>
            </div>
          </>
        )}

        {/* Citizen / Municipal Officer Login Modal */}
        {modal === 'login' && (
          <>
            <div className="px-6 py-4 bg-[#102E54] text-white flex items-start justify-between gap-4 shrink-0">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center shrink-0">
                  <ShieldCheckIcon className="w-5 h-5 text-orange-300" />
                </div>
                <div>
                  <h2 id="global-modal-title" className="text-lg font-bold leading-snug">
                    {t.modals.login.title}
                  </h2>
                  <p className="text-xs text-slate-200 mt-0.5">{t.modals.login.subtitle}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={closeModal}
                aria-label={t.common.close}
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg text-slate-200 hover:text-white hover:bg-white/15 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60 cursor-pointer"
              >
                <XMarkIcon className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-4">
              {/* Accessible Tabs */}
              <div
                role="tablist"
                aria-label={t.modals.login.title}
                className="grid grid-cols-2 p-1 rounded-xl bg-slate-100 border border-slate-200 gap-1"
              >
                <button
                  ref={citizenTabRef}
                  id="login-tab-citizen"
                  type="button"
                  role="tab"
                  aria-selected={loginTab === 'citizen'}
                  aria-controls="login-panel-citizen"
                  onKeyDown={handleTabKeyDown}
                  onClick={() => {
                    setLoginTab('citizen');
                    setLoginError(null);
                  }}
                  className={`relative min-h-[44px] flex items-center justify-center gap-2 py-2 px-3 rounded-lg text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                    loginTab === 'citizen'
                      ? 'text-white'
                      : 'text-slate-700 hover:text-slate-900 hover:bg-white/60'
                  }`}
                >
                  {loginTab === 'citizen' && (
                    <motion.span
                      layoutId="login-modal-tab-pill"
                      transition={CIVIC_SPRING}
                      className="absolute inset-0 rounded-lg bg-[#0B2545] shadow-sm"
                      aria-hidden="true"
                    />
                  )}
                  <UserCircleIcon className="relative z-10 w-4 h-4 shrink-0" />
                  <span className="relative z-10">{t.modals.login.citizenTab}</span>
                </button>
                <button
                  ref={officerTabRef}
                  id="login-tab-officer"
                  type="button"
                  role="tab"
                  aria-selected={loginTab === 'officer'}
                  aria-controls="login-panel-officer"
                  onKeyDown={handleTabKeyDown}
                  onClick={() => {
                    setLoginTab('officer');
                    setLoginError(null);
                  }}
                  className={`relative min-h-[44px] flex items-center justify-center gap-2 py-2 px-3 rounded-lg text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                    loginTab === 'officer'
                      ? 'text-white'
                      : 'text-slate-700 hover:text-slate-900 hover:bg-white/60'
                  }`}
                >
                  {loginTab === 'officer' && (
                    <motion.span
                      layoutId="login-modal-tab-pill"
                      transition={CIVIC_SPRING}
                      className="absolute inset-0 rounded-lg bg-[#0B2545] shadow-sm"
                      aria-hidden="true"
                    />
                  )}
                  <BuildingOffice2Icon className="relative z-10 w-4 h-4 shrink-0" />
                  <span className="relative z-10">{t.modals.login.officerTab}</span>
                </button>
              </div>

              <AnimatePresence initial={false}>
                {loginError && (
                  <motion.div
                    key="login-error-alert"
                    initial={prefersReduced ? false : { opacity: 0, height: 0, y: -4 }}
                    animate={{ opacity: 1, height: 'auto', y: 0 }}
                    exit={prefersReduced ? undefined : { opacity: 0, height: 0, y: -4 }}
                    transition={{ duration: 0.2, ease: CIVIC_EASE }}
                    className="overflow-hidden"
                  >
                    <div
                      role="alert"
                      aria-live="assertive"
                      className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs sm:text-sm font-semibold flex items-start gap-2"
                    >
                      <ExclamationTriangleIcon className="w-5 h-5 text-red-700 shrink-0 mt-0.5" />
                      <span>{loginError}</span>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              <AnimatePresence mode="wait" initial={false}>
                {loginTab === 'citizen' ? (
                  <motion.form
                    key="citizen"
                    initial={prefersReduced ? false : { opacity: 0, x: -8 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={prefersReduced ? undefined : { opacity: 0, x: -8 }}
                    transition={{ duration: 0.18, ease: CIVIC_EASE }}
                    id="login-panel-citizen"
                    role="tabpanel"
                    aria-labelledby="login-tab-citizen"
                    onSubmit={handleCitizenSubmit}
                    className="space-y-3.5"
                    noValidate
                  >
                  {/* Quick-fill Citizen Credential */}
                  <div className="space-y-1.5">
                    <p className="text-xs font-semibold text-slate-600">
                      Citizen Credential (Aadhaar: 4281 9034 4812 • OTP: 123456)
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {CITIZEN_PREVIEW_ACCOUNTS.map((acct) => (
                        <button
                          key={acct.id}
                          type="button"
                          onClick={() => {
                            setAadhaar(formatAadhaarInput(acct.aadhaar));
                            setOtpRequested(true);
                            setOtp(acct.otpHint);
                            setLoginError(null);
                          }}
                          className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-slate-50 hover:bg-blue-50 hover:border-blue-300 text-xs font-semibold text-[#0B2545] transition-colors cursor-pointer"
                        >
                          <span className="font-mono">{formatAadhaarInput(acct.aadhaar)}</span>
                          <span className="text-slate-600">(CITIZEN • OTP {acct.otpHint})</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="login-citizen-aadhaar"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      {t.modals.login.aadhaarLabel}
                    </label>
                    <input
                      id="login-citizen-aadhaar"
                      type="text"
                      inputMode="numeric"
                      maxLength={14}
                      value={aadhaar}
                      onChange={(e) => {
                        setAadhaar(formatAadhaarInput(e.target.value));
                        if (loginError) setLoginError(null);
                      }}
                      placeholder={t.modals.login.aadhaarPlaceholder}
                      className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-mono tracking-wider placeholder:font-sans placeholder:tracking-normal placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[#0B2545]/25 focus:border-[#0B2545]"
                    />
                    <p className="mt-1.5 text-xs text-slate-600">
                      {t.modals.login.noAadhaarPrompt}{' '}
                      <a
                        href="https://uidai.gov.in/"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-semibold text-[#0B2545] hover:text-[#C2410C] underline underline-offset-2 transition-colors"
                      >
                        {t.modals.login.createAadhaarLink}
                      </a>
                    </p>
                  </div>

                  <AnimatePresence initial={false}>
                    {otpRequested && (
                      <motion.div
                        key="citizen-otp-input"
                        initial={prefersReduced ? false : { opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={prefersReduced ? undefined : { opacity: 0, height: 0 }}
                        transition={{ duration: 0.22, ease: CIVIC_EASE }}
                        className="overflow-hidden"
                      >
                        <label
                          htmlFor="login-citizen-otp"
                          className="block text-xs font-semibold text-slate-700 mb-1"
                        >
                          {t.modals.login.otpLabel}
                        </label>
                        <input
                          id="login-citizen-otp"
                          type="text"
                          inputMode="numeric"
                          maxLength={6}
                          value={otp}
                          onChange={(e) => setOtp(e.target.value)}
                          placeholder={t.modals.login.otpPlaceholder}
                          className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm tracking-widest placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[#0B2545]/25 focus:border-[#0B2545]"
                        />
                      </motion.div>
                    )}
                  </AnimatePresence>

                  <div className="flex flex-wrap items-center gap-2.5 pt-1">
                    {!otpRequested && (
                      <button
                        type="button"
                        onClick={handleRequestOtp}
                        className="min-h-[44px] px-4 py-2.5 rounded-xl border border-[#0B2545] text-[#0B2545] hover:bg-slate-50 text-xs sm:text-sm font-semibold transition-colors cursor-pointer"
                      >
                        {t.modals.login.sendOtpBtn}
                      </button>
                    )}
                    <button
                      type="submit"
                      className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl bg-[#C2410C] hover:bg-[#9A3412] text-white text-xs sm:text-sm font-bold shadow-sm transition-colors cursor-pointer"
                    >
                      {t.modals.login.verifyBtn}
                    </button>
                  </div>
                </motion.form>
              ) : (
                <motion.form
                  key="officer"
                  initial={prefersReduced ? false : { opacity: 0, x: 8 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={prefersReduced ? undefined : { opacity: 0, x: 8 }}
                  transition={{ duration: 0.18, ease: CIVIC_EASE }}
                  id="login-panel-officer"
                  role="tabpanel"
                  aria-labelledby="login-tab-officer"
                  onSubmit={handleOfficerSubmit}
                  className="space-y-3.5"
                  noValidate
                >
                  {/* Quick-fill Local Preview Accounts */}
                  <div className="space-y-1.5">
                    <p className="text-xs font-semibold text-slate-600">
                      Preview Accounts (passkey: demo)
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {LOCAL_PREVIEW_ACCOUNTS.map((acct) => (
                        <button
                          key={acct.id}
                          type="button"
                          onClick={() => {
                            setOfficerId(acct.id);
                            setPassword(acct.passwordHint);
                            setLoginError(null);
                          }}
                          className="min-h-[44px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-slate-50 hover:bg-blue-50 hover:border-blue-300 text-xs font-semibold text-[#0B2545] transition-colors cursor-pointer"
                        >
                          <span className="font-mono">{acct.id}</span>
                          <span className="text-slate-600 uppercase">({acct.role})</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="login-officer-id"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      {t.modals.login.officerIdLabel}
                    </label>
                    <input
                      id="login-officer-id"
                      type="text"
                      value={officerId}
                      onChange={(e) => {
                        setOfficerId(e.target.value);
                        if (loginError) setLoginError(null);
                      }}
                      placeholder={t.modals.login.officerIdPlaceholder}
                      className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[#0B2545]/25 focus:border-[#0B2545]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="login-officer-password"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      {t.modals.login.passwordLabel}
                    </label>
                    <input
                      id="login-officer-password"
                      type="password"
                      value={password}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        if (loginError) setLoginError(null);
                      }}
                      placeholder={t.modals.login.passwordPlaceholder}
                      className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[#0B2545]/25 focus:border-[#0B2545]"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={loginPending}
                    className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[#0B2545] hover:bg-[#163B6B] text-white text-xs sm:text-sm font-bold shadow-sm transition-colors cursor-pointer"
                  >
                    {loginPending ? 'Signing in...' : t.modals.login.officerLoginBtn}
                  </button>
                </motion.form>
              )}
              </AnimatePresence>
            </div>

            <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex justify-end shrink-0">
              <button
                type="button"
                onClick={closeModal}
                className="min-h-[44px] px-5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-sm font-semibold transition-colors cursor-pointer"
              >
                {t.modals.login.closeBtn}
              </button>
            </div>
          </>
        )}
      </motion.div>
    </motion.div>
  );
}

export default function GlobalModals() {
  const { activeModal } = useApp();
  return (
    <AnimatePresence>
      {activeModal !== 'none' && <GlobalModalContent key={activeModal} modal={activeModal} />}
    </AnimatePresence>
  );
}
