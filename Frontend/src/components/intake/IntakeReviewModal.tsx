import { useEffect, useRef } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ExclamationTriangleIcon, ArrowPathIcon, XMarkIcon } from '@heroicons/react/24/outline';
import { ArrowRightGovIcon } from '../icons/GovIcons';
import { CIVIC_EASE, CIVIC_SPRING } from '../../lib/motion';
import { filingCopy } from '../../config/filingCopy';
import { ENABLE_BACKEND_API } from '../../config/siteConfig';

export interface IntakeReviewModalProps {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  saving: boolean;
  error: string | null;
  privacyError?: string | null;
  retryingPrivacy?: boolean;
  onRetryPrivacy?: () => void;
  language: 'en' | 'hi' | 'mr';
  labels: {
    title: string;
    descLabel: string;
    categoryLabel: string;
    locationLabel: string;
    identityLabel: string;
    identityAnon: string;
    identityStandard: string;
    attachmentsLabel: string;
    urgencyLabel: string;
    notSpecified: string;
    noneProvided: string;
  };
  description: string;
  categoryDisplay: string;
  locationDisplay: string;
  anonymous: boolean;
  attachmentNames: string[];
  urgencyLabel: string;
  contactPhone: string;
  otpVerified: boolean;
  policySummaryItems?: Array<{ id: string; prompt: string; answer: string }>;
}

export default function IntakeReviewModal({
  open,
  onClose,
  onConfirm,
  saving,
  error,
  privacyError = null,
  retryingPrivacy = false,
  onRetryPrivacy,
  language,
  labels,
  description,
  categoryDisplay,
  locationDisplay,
  anonymous,
  attachmentNames,
  urgencyLabel,
  contactPhone,
  otpVerified,
  policySummaryItems = [],
}: IntakeReviewModalProps) {
  const prefersReduced = useReducedMotion();
  const copy = filingCopy[language];
  const errorRef = useRef<HTMLDivElement>(null);
  const privacyBlocked = Boolean(privacyError);
  const retryLabel =
    language === 'hi'
      ? retryingPrivacy
        ? 'जाँच हो रही है…'
        : 'पुनः प्रयास करें'
      : language === 'mr'
        ? retryingPrivacy
          ? 'तपासणी सुरू आहे…'
          : 'पुन्हा प्रयत्न करा'
        : retryingPrivacy
          ? 'Retrying…'
          : 'Retry';
  const draftMemoryNote =
    language === 'hi'
      ? 'आपका अस्थायी मसौदा केवल इस खुले टैब में सुरक्षित है और ब्राउज़र स्टोरेज में सहेजा नहीं गया है।'
      : language === 'mr'
        ? 'तुमचा मसुदा फक्त या उघड्या टॅबमध्ये सुरक्षित आहे आणि ब्राउझर स्टोरेजमध्ये जतन केलेला नाही.'
        : 'Your unsent draft is kept only in memory in this open tab and has not been filed or saved to browser storage.';
  useEffect(() => {
    if (error || privacyError) errorRef.current?.scrollIntoView({ block: 'nearest' });
  }, [error, privacyError]);
  const dialogRef = useRef<HTMLDivElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (open) {
      previousFocusRef.current = document.activeElement as HTMLElement | null;
      const timer = window.setTimeout(() => dialogRef.current?.focus(), 20);
      return () => window.clearTimeout(timer);
    } else if (previousFocusRef.current) {
      previousFocusRef.current.focus();
      previousFocusRef.current = null;
    }
  }, [open]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={prefersReduced ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={prefersReduced ? undefined : { opacity: 0 }}
          transition={{ duration: 0.2, ease: CIVIC_EASE }}
          className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50"
          onClick={(e) => {
            if (e.target === e.currentTarget && !saving && !retryingPrivacy) {
              onClose();
            }
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape' && !saving && !retryingPrivacy) {
              onClose();
            }
          }}
        >
          <motion.div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="review-summary-title"
            tabIndex={-1}
            initial={prefersReduced ? false : { opacity: 0, y: 16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={prefersReduced ? undefined : { opacity: 0, y: 10, scale: 0.97 }}
            transition={CIVIC_SPRING}
            className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-300 space-y-5 max-h-[90vh] overflow-y-auto focus:outline-none"
          >
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-3.5">
          <div>
            <h3 id="review-summary-title" className="text-lg font-extrabold text-[#0B2545]">
              {labels.title}
            </h3>
            <p className="text-xs text-slate-600 mt-0.5">
              {!ENABLE_BACKEND_API ? copy.preview : language === 'hi'
                ? 'अपनी शिकायत की पुष्टि करने से पहले विवरण की जांच करें।'
                : language === 'mr'
                  ? 'तक्रार निश्चित करण्यापूर्वी कृपया तपशील तपासा.'
                  : 'Please verify your grievance summary before generating a tracking ID.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving || retryingPrivacy}
            aria-label="Close summary dialog"
            className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800 disabled:opacity-50 cursor-pointer"
          >
            <XMarkIcon className="w-5 h-5" />
          </button>
        </div>

        <dl className="space-y-3 text-xs sm:text-sm">
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-1">
            <dt className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              {labels.descLabel}
            </dt>
            <dd className="text-slate-900 whitespace-pre-wrap leading-relaxed">
              {privacyBlocked
                ? language === 'hi'
                  ? 'गोपनीयता जाँच लंबित है। जाँच पूरी होने तक असत्यापित विवरण यहाँ नहीं दिखाया जा रहा है।'
                  : language === 'mr'
                    ? 'गोपनीयता तपासणी प्रलंबित आहे. तपासणी पूर्ण होईपर्यंत मजकूर येथे दाखवला जात नाही.'
                    : 'Privacy screening is pending. Unchecked complaint text is held safely in memory and is hidden here until screening succeeds.'
                : description.trim() || labels.notSpecified}
            </dd>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-1">
              <dt className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                {labels.categoryLabel}
              </dt>
              <dd className="font-semibold text-[#0B2545]">
                {categoryDisplay || labels.notSpecified}
              </dd>
            </div>

            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-1">
              <dt className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                {labels.locationLabel}
              </dt>
              <dd className="font-semibold text-[#0B2545]">
                {privacyBlocked
                  ? language === 'hi'
                    ? 'जाँच लंबित'
                    : language === 'mr'
                      ? 'तपासणी प्रलंबित'
                      : 'Pending privacy check'
                  : locationDisplay || labels.notSpecified}
              </dd>
            </div>

            <div className="min-w-0 rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-1">
              <dt className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                {labels.identityLabel}
              </dt>
              <dd className="font-semibold text-[#0B2545] break-words">
                {anonymous ? labels.identityAnon : labels.identityStandard}
              </dd>
            </div>

            <div className="min-w-0 rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-1">
              <dt className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                {labels.attachmentsLabel}
              </dt>
              <dd
                title={attachmentNames.length > 0 ? attachmentNames.join(', ') : undefined}
                className="font-semibold text-[#0B2545] truncate"
              >
                {attachmentNames.length > 0 ? attachmentNames.join(', ') : labels.noneProvided}
              </dd>
            </div>
          </div>

          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 flex items-center justify-between gap-2">
            <dt className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              {labels.urgencyLabel}
            </dt>
            <dd className="font-bold text-[#0B2545]">
              {urgencyLabel}
              {contactPhone.trim()
                ? ` · ${otpVerified ? 'Aadhaar Verified' : `XXXX-XXXX-${contactPhone.replace(/\D/g, '').slice(-4)}`}`
                : ''}
            </dd>
          </div>

          {!privacyBlocked && policySummaryItems.length > 0 && (
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-2">
              <dt className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                {language === 'hi'
                  ? 'अतिरिक्त नीति विवरण'
                  : language === 'mr'
                    ? 'अतिरिक्त धोरण तपशील'
                    : 'Additional Policy Details'}
              </dt>
              <dd className="space-y-1.5">
                {policySummaryItems.map((item) => (
                  <div key={item.id} className="flex items-baseline justify-between gap-3 text-xs">
                    <span className="text-slate-600">{item.prompt}</span>
                    <span className="font-semibold text-[#0B2545] text-right">{item.answer}</span>
                  </div>
                ))}
              </dd>
            </div>
          )}
        </dl>

        {privacyError && (
          <div
            ref={errorRef}
            role="alert"
            aria-live="assertive"
            className="rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-xs sm:text-sm text-amber-950 space-y-2.5"
          >
            <div className="flex items-start gap-2.5">
              <ExclamationTriangleIcon className="w-5 h-5 text-[#C2410C] shrink-0 mt-0.5" aria-hidden="true" />
              <div className="space-y-1">
                <p className="font-bold text-[#0B2545]">{privacyError}</p>
                <p className="text-xs text-amber-900 leading-relaxed">{draftMemoryNote}</p>
              </div>
            </div>
            {onRetryPrivacy && (
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={onRetryPrivacy}
                  disabled={retryingPrivacy || saving}
                  aria-busy={retryingPrivacy}
                  className="min-h-[40px] px-4 py-1.5 rounded-lg bg-[#0B2545] hover:bg-[#102E54] disabled:opacity-60 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <ArrowPathIcon
                    className={`w-4 h-4 shrink-0 ${retryingPrivacy ? 'animate-spin' : ''}`}
                    aria-hidden="true"
                  />
                  <span>{retryLabel}</span>
                </button>
              </div>
            )}
          </div>
        )}

        {!privacyError && error && (
          <div
            ref={errorRef}
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-900"
          >
            <p>{error}</p>
          </div>
        )}
        <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-end gap-2.5 pt-2 border-t border-slate-200">
          <button
            type="button"
            onClick={onClose}
            disabled={saving || retryingPrivacy}
            className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-60 text-slate-800 font-bold text-xs sm:text-sm transition-colors cursor-pointer"
          >
            {language === 'hi'
              ? 'संपादन पर वापस जाएं'
              : language === 'mr'
                ? 'संपादनासाठी परत जा'
                : 'Back to Edit'}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={saving || retryingPrivacy || privacyBlocked}
            aria-busy={saving}
            aria-disabled={saving || retryingPrivacy || privacyBlocked}
            className="min-h-[44px] px-5 py-2 rounded-xl bg-[#C2410C] hover:bg-[#9A3412] disabled:bg-slate-300 disabled:text-slate-600 disabled:cursor-not-allowed text-white font-bold text-xs sm:text-sm shadow-xs transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <span aria-live="polite">
              {saving ? copy.saving : error && !privacyBlocked ? copy.retry : !ENABLE_BACKEND_API ? copy.previewAction : language === 'hi'
                ? 'शिकायत की पुष्टि करें'
                : language === 'mr'
                  ? 'तक्रार निश्चित करा'
                  : 'Confirm Grievance'}
            </span>
            <ArrowRightGovIcon className="w-4 h-4 shrink-0" />
          </button>
        </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
