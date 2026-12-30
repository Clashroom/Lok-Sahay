import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { AlertTriangle, RotateCcw, X } from 'lucide-react';
import lokSahayFullLogo from '../../assets/lok-sahay-full.png';
import monumentsSkyline from '../../assets/monuments-silhouette-navy.png';
import { CIVIC_EASE, CIVIC_SPRING } from '../../lib/motion';
import type { HistoryCaseRow } from '../../types/domain';
import type { TrackerExtendedStrings } from './trackerI18n';

export interface ReportGrievanceModalProps {
  open: boolean;
  mode: 'reopen' | 'report';
  grievanceId: string;
  extra: TrackerExtendedStrings;
  onCancel: () => void;
  onConfirm: (reason: string) => void;
}

const REPORT_COUNTDOWN_SECONDS = 5;

/**
 * Returns true only after an actual citizen reopen (never officer-only REOPEN PARALLEL).
 */
export function hasCitizenReopened(record: HistoryCaseRow | null | undefined): boolean {
  return Boolean(
    record?.timeline_events?.some(
      (ev) =>
        (ev.id.startsWith('evt-closure') && /\breopen/i.test(ev.title)) ||
        /^CITIZEN\s+(REOPEN\s+CASE|REPORTED\s+TO\s+ADMIN)$/i.test(ev.title.trim())
    )
  );
}

export default function ReportGrievanceModal({
  open,
  mode,
  grievanceId,
  extra,
  onCancel,
  onConfirm,
}: ReportGrievanceModalProps) {
  const prefersReduced = useReducedMotion();
  const isReport = mode === 'report';
  const [secondsLeft, setSecondsLeft] = useState(isReport ? REPORT_COUNTDOWN_SECONDS : 0);
  const [reason, setReason] = useState('');
  const [openKey, setOpenKey] = useState(`${open}-${mode}`);
  const currentKey = `${open}-${mode}`;
  if (currentKey !== openKey) {
    setOpenKey(currentKey);
    if (open) {
      setSecondsLeft(isReport ? REPORT_COUNTDOWN_SECONDS : 0);
      setReason('');
    }
  }
  const dialogRef = useRef<HTMLDivElement>(null);
  const pointerDownOnBackdropRef = useRef(false);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const onCancelRef = useRef(onCancel);
  useEffect(() => {
    onCancelRef.current = onCancel;
  }, [onCancel]);

  useEffect(() => {
    if (!open) return;
    previousFocusRef.current = document.activeElement as HTMLElement | null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const focusTimer = window.setTimeout(() => {
      const textarea = dialogRef.current?.querySelector<HTMLTextAreaElement>('textarea');
      if (textarea) textarea.focus();
      else dialogRef.current?.focus();
    }, 20);

    let intervalId: number | undefined;
    if (isReport) {
      intervalId = window.setInterval(() => {
        setSecondsLeft((prev) => {
          if (prev <= 1) {
            if (intervalId !== undefined) window.clearInterval(intervalId);
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onCancelRef.current();
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.clearTimeout(focusTimer);
      if (intervalId !== undefined) window.clearInterval(intervalId);
      window.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = prevOverflow;
      if (previousFocusRef.current && typeof previousFocusRef.current.focus === 'function') {
        previousFocusRef.current.focus();
      }
    };
  }, [open, isReport]);

  const canSubmit = (!isReport || secondsLeft === 0) && reason.trim().length > 0;
  const confirmLabel = isReport
    ? (secondsLeft > 0 ? `${extra.reportConfirmBtn} (${secondsLeft}s)` : extra.reportConfirmBtn)
    : extra.reopenConfirmBtn;

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          initial={prefersReduced ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={prefersReduced ? undefined : { opacity: 0 }}
          transition={{ duration: 0.22, ease: CIVIC_EASE }}
          role="dialog"
          aria-modal="true"
          aria-labelledby="tracker-action-modal-title"
          aria-describedby="tracker-action-modal-body"
          className="fixed inset-0 z-[90] flex items-center justify-center p-3 sm:p-5 bg-slate-950/60 backdrop-blur-[2px]"
          onPointerDown={(e) => {
            pointerDownOnBackdropRef.current = e.target === e.currentTarget;
          }}
          onClick={(e) => {
            const startedOnBackdrop = pointerDownOnBackdropRef.current;
            pointerDownOnBackdropRef.current = false;
            if (startedOnBackdrop && e.target === e.currentTarget && reason.trim().length === 0) {
              onCancel();
            }
          }}
        >
          <motion.div
            ref={dialogRef}
            tabIndex={-1}
            initial={prefersReduced ? false : { opacity: 0, scale: 0.97, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={prefersReduced ? undefined : { opacity: 0, scale: 0.97, y: 8 }}
            transition={prefersReduced ? { duration: 0 } : CIVIC_SPRING}
            className="relative w-full max-w-[480px] max-h-[92dvh] flex flex-col bg-white rounded-3xl border border-slate-200/80 shadow-[0_24px_60px_rgba(11,37,69,0.22)] overflow-hidden focus:outline-none"
          >
            {/* Top-right close icon matching Sign In card */}
            <button
              type="button"
              onClick={onCancel}
              aria-label={extra.reportCancelBtn}
              className="absolute top-3.5 right-3.5 z-20 min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-full text-slate-500 hover:text-[#0B2545] hover:bg-slate-100 transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0B2545]/30 cursor-pointer"
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>

            {/* Inner body */}
            <div className="relative z-10 overflow-y-auto px-6 sm:px-9 pt-7 sm:pt-8 pb-16 sm:pb-20 space-y-4">
              {/* Brand Logo */}
              <div className="flex justify-center">
                <img
                  src={lokSahayFullLogo}
                  alt="Lok Sahay — Aapli Samasya, Aamcha Prayas"
                  className="h-12 sm:h-14 w-auto object-contain select-none"
                  draggable={false}
                />
              </div>

              {/* Centered Serif Heading + Ticket Reference */}
              <div className="text-center space-y-1.5">
                <h2
                  id="tracker-action-modal-title"
                  className="font-heading text-[24px] sm:text-[28px] font-bold text-[#102E54] tracking-tight leading-tight"
                >
                  {isReport ? extra.reportModalTitle : extra.reopenModalTitle}
                </h2>
                <p
                  className={`font-mono text-xs font-bold tracking-wide ${
                    isReport ? 'text-rose-700' : 'text-[#C2410C]'
                  }`}
                >
                  {grievanceId}
                </p>
              </div>

              <p
                id="tracker-action-modal-body"
                className="text-sm text-slate-600 text-center leading-relaxed"
              >
                {isReport ? extra.reportModalBody : extra.reopenModalBody}
              </p>

              <div className="space-y-1.5 pt-1">
                <label
                  htmlFor="tracker-action-reason"
                  className="block text-sm font-semibold text-[#0B2545]"
                >
                  {isReport ? extra.reportReasonLabel : extra.reopenReasonLabel}{' '}
                  <span className="text-red-700" aria-hidden="true">*</span>
                </label>
                <textarea
                  id="tracker-action-reason"
                  rows={3}
                  aria-required="true"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder={isReport ? extra.reportReasonPlaceholder : extra.reopenReasonPlaceholder}
                  className="w-full rounded-xl border border-[#0B2545]/45 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0B2545] focus:ring-2 focus:ring-[#0B2545]/15 focus:outline-none transition-colors"
                />
              </div>

              <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={onCancel}
                  className="min-h-[46px] sm:flex-1 px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-[#0B2545] text-sm font-semibold transition-colors cursor-pointer"
                >
                  {extra.reportCancelBtn}
                </button>
                <button
                  type="button"
                  disabled={!canSubmit}
                  onClick={() => {
                    if (!canSubmit) return;
                    onConfirm(reason.trim());
                  }}
                  className={`min-h-[46px] sm:flex-[1.35] px-5 py-2.5 rounded-xl text-sm font-bold transition-[background-color,color,opacity] duration-200 inline-flex items-center justify-center gap-2 ${
                    canSubmit
                      ? isReport
                        ? 'bg-rose-700 hover:bg-rose-800 text-white cursor-pointer'
                        : 'bg-[#C2410C] hover:bg-[#9A3412] text-white cursor-pointer'
                      : isReport
                        ? 'bg-rose-700/45 text-white cursor-not-allowed'
                        : 'bg-[#C2410C]/45 text-white cursor-not-allowed'
                  }`}
                >
                  {isReport ? (
                    <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
                  ) : (
                    <RotateCcw className="w-4 h-4 shrink-0" aria-hidden="true" />
                  )}
                  <span className={isReport && secondsLeft > 0 ? 'font-mono tabular-nums' : ''}>
                    {confirmLabel}
                  </span>
                </button>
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
                className="w-full h-auto max-h-[78px] sm:max-h-[88px] object-cover object-bottom grayscale opacity-[0.16]"
                draggable={false}
              />
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}
