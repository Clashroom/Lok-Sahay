import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { AlertTriangle, X } from 'lucide-react';
import { CIVIC_EASE, CIVIC_SPRING } from '../../lib/motion';
import type { TrackerExtendedStrings } from './trackerI18n';

export interface ReportGrievanceModalProps {
  open: boolean;
  grievanceId: string;
  extra: TrackerExtendedStrings;
  onCancel: () => void;
  onConfirmReport: (reason: string) => void;
}

const REPORT_COUNTDOWN_SECONDS = 5;

export default function ReportGrievanceModal({
  open,
  grievanceId,
  extra,
  onCancel,
  onConfirmReport,
}: ReportGrievanceModalProps) {
  const prefersReduced = useReducedMotion();
  const [secondsLeft, setSecondsLeft] = useState(REPORT_COUNTDOWN_SECONDS);
  const [reason, setReason] = useState('');
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setSecondsLeft(REPORT_COUNTDOWN_SECONDS);
      setReason('');
    }
  }
  const dialogRef = useRef<HTMLDivElement>(null);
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
      dialogRef.current?.focus();
    }, 20);

    const intervalId = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(intervalId);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onCancelRef.current();
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.clearTimeout(focusTimer);
      window.clearInterval(intervalId);
      window.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = prevOverflow;
      if (previousFocusRef.current && typeof previousFocusRef.current.focus === 'function') {
        previousFocusRef.current.focus();
      }
    };
  }, [open]);

  const canSubmit = secondsLeft === 0 && reason.trim().length > 0;

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={prefersReduced ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={prefersReduced ? undefined : { opacity: 0 }}
          transition={{ duration: 0.2, ease: CIVIC_EASE }}
          role="dialog"
          aria-modal="true"
          aria-labelledby="report-grievance-modal-title"
          aria-describedby="report-grievance-modal-body"
          className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-[2px]"
          onClick={(e) => {
            if (e.target === e.currentTarget) onCancel();
          }}
        >
          <motion.div
            ref={dialogRef}
            tabIndex={-1}
            initial={prefersReduced ? false : { opacity: 0, scale: 0.97, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={prefersReduced ? undefined : { opacity: 0, scale: 0.97, y: 8 }}
            transition={prefersReduced ? { duration: 0 } : CIVIC_SPRING}
            className="w-full max-w-md rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden focus:outline-none"
          >
            <div className="px-5 py-4 bg-rose-50 border-b border-rose-200 flex items-start justify-between gap-3">
              <div className="flex items-start gap-3 min-w-0">
                <span
                  aria-hidden="true"
                  className="w-10 h-10 rounded-xl bg-rose-100 text-rose-700 flex items-center justify-center shrink-0"
                >
                  <AlertTriangle className="w-5 h-5" />
                </span>
                <div className="min-w-0">
                  <h2
                    id="report-grievance-modal-title"
                    className="text-base font-extrabold text-[#0B2545] leading-snug"
                  >
                    {extra.reportModalTitle}
                  </h2>
                  <p className="text-xs font-mono font-semibold text-rose-800 mt-0.5">
                    {grievanceId}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onCancel}
                aria-label={extra.reportCancelBtn}
                className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-full text-slate-500 hover:text-slate-900 hover:bg-rose-100/70 transition-colors cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <p
                id="report-grievance-modal-body"
                className="text-sm text-slate-700 leading-relaxed"
              >
                {extra.reportModalBody}
              </p>

              <div className="space-y-1.5">
                <label
                  htmlFor="report-grievance-reason"
                  className="block text-xs font-bold text-[#0B2545]"
                >
                  {extra.reportReasonLabel}{' '}
                  <span className="text-red-700" aria-hidden="true">*</span>
                </label>
                <textarea
                  id="report-grievance-reason"
                  rows={3}
                  required
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder={extra.reportReasonPlaceholder}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0B2545] focus:ring-2 focus:ring-[#0B2545]/15 focus:outline-none"
                />
              </div>

              {secondsLeft > 0 && (
                <p
                  role="status"
                  aria-live="polite"
                  className="text-xs font-semibold text-amber-900 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2"
                >
                  {extra.reportTimerHint(secondsLeft)}
                </p>
              )}

              <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={onCancel}
                  className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-sm font-semibold transition-colors cursor-pointer"
                >
                  {extra.reportCancelBtn}
                </button>
                <button
                  type="button"
                  disabled={!canSubmit}
                  onClick={() => {
                    if (!canSubmit) return;
                    onConfirmReport(reason.trim());
                  }}
                  className={`min-h-[44px] px-5 py-2 rounded-xl text-sm font-bold transition-[background-color,color,opacity] duration-200 inline-flex items-center justify-center gap-1.5 ${
                    canSubmit
                      ? 'bg-rose-700 hover:bg-rose-800 text-white cursor-pointer'
                      : 'bg-slate-200 text-slate-500 cursor-not-allowed'
                  }`}
                >
                  <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span className="font-mono tabular-nums">
                    {secondsLeft > 0 ? `${extra.reportConfirmBtn} (${secondsLeft}s)` : extra.reportConfirmBtn}
                  </span>
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
