import { useEffect, useRef, useState } from 'react';
import {
  XMarkIcon,
  ChevronDownIcon,
  PhoneIcon,
  EnvelopeIcon,
  ExclamationTriangleIcon,
} from '@heroicons/react/24/outline';
import { useApp, type ModalType } from '../../context/AppContext';
import { CONTACT_CHANNELS } from '../../config/siteConfig';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { HelpCircleGovIcon } from '../icons/GovIcons';
import { CIVIC_EASE, CIVIC_SPRING } from '../../lib/motion';
import AuthModal from '../auth/AuthModal';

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

function InfoModalContent({ modal }: { modal: Exclude<ModalType, 'none' | 'login'> }) {
  const { closeModal, t } = useApp();
  const prefersReduced = useReducedMotion();
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);

  const dialogRef = useRef<HTMLDivElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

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
  }, [closeModal]);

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
        if (e.target === e.currentTarget) {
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
      </motion.div>
    </motion.div>
  );
}

export default function GlobalModals() {
  const { activeModal } = useApp();
  return (
    <AnimatePresence>
      {activeModal === 'login' && <AuthModal key="login" />}
      {(activeModal === 'faqs' || activeModal === 'contact') && (
        <InfoModalContent key={activeModal} modal={activeModal} />
      )}
    </AnimatePresence>
  );
}
