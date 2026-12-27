import { useEffect, useRef } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { XMarkIcon } from '@heroicons/react/24/outline';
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
}

export default function IntakeReviewModal({
  open,
  onClose,
  onConfirm,
  saving,
  error,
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
}: IntakeReviewModalProps) {
  const prefersReduced = useReducedMotion();
  const copy = filingCopy[language];
  const errorRef = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (error) errorRef.current?.scrollIntoView({ block: 'nearest' });
  }, [error]);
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
            if (e.target === e.currentTarget) {
              onClose();
            }
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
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
            disabled={saving}
            aria-label="Close summary dialog"
            className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800 cursor-pointer"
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
              {description.trim() || labels.notSpecified}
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
                {locationDisplay || labels.notSpecified}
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
        </dl>

        {error && (
          <p ref={errorRef} role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-900">
            {error}
          </p>
        )}
        <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-end gap-2.5 pt-2 border-t border-slate-200">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 font-bold text-xs sm:text-sm transition-colors cursor-pointer"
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
            disabled={saving}
            aria-busy={saving}
            className="min-h-[44px] px-5 py-2 rounded-xl bg-[#C2410C] hover:bg-[#9A3412] text-white font-bold text-xs sm:text-sm shadow-xs transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <span aria-live="polite">
              {saving ? copy.saving : error ? copy.retry : !ENABLE_BACKEND_API ? copy.previewAction : language === 'hi'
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
