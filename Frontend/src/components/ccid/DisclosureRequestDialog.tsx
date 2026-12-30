import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { XMarkIcon } from '@heroicons/react/24/outline';
import { LoaderCircle } from 'lucide-react';
import { CIVIC_EASE, CIVIC_SPRING } from '../../lib/motion';
import type { Language } from '../../context/AppContext';
import { CCID_FIELD_LABELS, type CCIDLocaleStrings } from '../../config/ccidI18n';
import { CCID_REASON_CATEGORIES, type CCIDField } from '../../types/ccid';

export default function DisclosureRequestDialog({
  open,
  grievanceId,
  departmentLabel,
  availableFields,
  language,
  copy,
  submitting,
  error,
  onClose,
  onSubmit,
}: {
  open: boolean;
  grievanceId: string;
  departmentLabel: string;
  availableFields: CCIDField[];
  language: Language;
  copy: CCIDLocaleStrings['dialog'];
  submitting: boolean;
  error: string | null;
  onClose: () => void;
  onSubmit: (payload: {
    reasonCategory: string;
    requestedFields: CCIDField[];
    justification: string;
    declarationAccepted: true;
  }) => void;
}) {
  const prefersReduced = useReducedMotion();
  const [reasonCategory, setReasonCategory] = useState<string>(CCID_REASON_CATEGORIES[0]);
  const [selectedFields, setSelectedFields] = useState<CCIDField[]>([]);
  const [justification, setJustification] = useState('');
  const [declaration, setDeclaration] = useState(false);
  const [wasOpen, setWasOpen] = useState(open);

  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setReasonCategory(CCID_REASON_CATEGORIES[0]);
      setSelectedFields([]);
      setJustification('');
      setDeclaration(false);
    }
  }

  const dialogRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) onCloseRef.current();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [open, submitting]);

  const toggleField = (field: CCIDField) => {
    setSelectedFields((prev) =>
      prev.includes(field) ? prev.filter((f) => f !== field) : [...prev, field],
    );
  };

  const trimmedLen = justification.trim().length;
  const canSubmit =
    !submitting &&
    selectedFields.length > 0 &&
    trimmedLen >= 30 &&
    trimmedLen <= 1000 &&
    declaration;

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          initial={prefersReduced ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={prefersReduced ? undefined : { opacity: 0 }}
          transition={{ duration: 0.2, ease: CIVIC_EASE }}
          role="dialog"
          aria-modal="true"
          aria-labelledby="ccid-request-dialog-title"
          className="fixed inset-0 z-[90] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-[2px]"
          onClick={(e) => {
            if (e.target === e.currentTarget && !submitting) onClose();
          }}
        >
          <motion.div
            ref={dialogRef}
            initial={prefersReduced ? false : { opacity: 0, scale: 0.97, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={prefersReduced ? undefined : { opacity: 0, scale: 0.97, y: 8 }}
            transition={prefersReduced ? { duration: 0 } : CIVIC_SPRING}
            className="w-full max-w-xl max-h-[90dvh] flex flex-col rounded-2xl bg-white border border-[#E2E8F0] shadow-2xl overflow-hidden"
          >
            {/* Header */}
            <div className="px-6 py-4 bg-[#0B2545] text-white flex items-start justify-between gap-4 shrink-0">
              <div className="space-y-1 min-w-0">
                <h2 id="ccid-request-dialog-title" className="font-heading text-lg font-bold">
                  {copy.title}
                </h2>
                <p className="text-xs text-slate-200">{copy.subtitle}</p>
                <p className="text-[11px] font-mono text-orange-200 pt-0.5">
                  {grievanceId} · {departmentLabel}
                </p>
              </div>
              <button
                type="button"
                disabled={submitting}
                onClick={onClose}
                aria-label={copy.cancel}
                className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-full text-slate-200 hover:bg-white/15 cursor-pointer shrink-0"
              >
                <XMarkIcon className="w-5 h-5" />
              </button>
            </div>

            {/* Body */}
            <div className="p-6 overflow-y-auto space-y-5 flex-1">
              <div className="space-y-1.5">
                <label htmlFor="ccid-reason-category" className="block text-xs font-bold text-[#0B2545]">
                  {copy.reasonCategory} <span className="text-[#DC2626]">*</span>
                </label>
                <select
                  id="ccid-reason-category"
                  value={reasonCategory}
                  onChange={(e) => setReasonCategory(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3.5 text-sm font-medium text-[#0B2545] focus:border-[#0B2545] focus:ring-2 focus:ring-[#0B2545]/15 focus:outline-none"
                >
                  {CCID_REASON_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <fieldset className="space-y-2">
                <legend className="text-xs font-bold text-[#0B2545]">
                  {copy.requestedFields} <span className="text-[#DC2626]">*</span>
                </legend>
                <p className="text-xs text-[#475569]">{copy.requestedFieldsHint}</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                  {availableFields.map((field) => {
                    const checked = selectedFields.includes(field);
                    return (
                      <label
                        key={field}
                        className={`min-h-[44px] px-3.5 py-2.5 rounded-xl border flex items-center gap-2.5 text-xs sm:text-sm font-medium cursor-pointer transition-colors ${
                          checked
                            ? 'border-[#C2410C] bg-orange-50/50 text-[#0B2545]'
                            : 'border-[#E2E8F0] bg-white hover:bg-slate-50 text-slate-800'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleField(field)}
                          className="w-4 h-4 accent-[#C2410C] rounded shrink-0"
                        />
                        <span>{CCID_FIELD_LABELS[language][field]}</span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="ccid-justification" className="text-xs font-bold text-[#0B2545]">
                    {copy.justification} <span className="text-[#DC2626]">*</span>
                  </label>
                  <span
                    className={`text-[11px] font-mono tabular-nums ${
                      trimmedLen >= 30 ? 'text-[#047857]' : 'text-slate-500'
                    }`}
                  >
                    {trimmedLen}/1000
                  </span>
                </div>
                <textarea
                  id="ccid-justification"
                  rows={4}
                  maxLength={1000}
                  value={justification}
                  onChange={(e) => setJustification(e.target.value)}
                  placeholder={copy.justificationPlaceholder}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0B2545] focus:ring-2 focus:ring-[#0B2545]/15 focus:outline-none"
                />
                {trimmedLen > 0 && trimmedLen < 30 && (
                  <p className="text-xs font-medium text-amber-800">{copy.minCharsError}</p>
                )}
              </div>

              <label className="rounded-xl border border-[#E2E8F0] bg-[#F7F9FC] p-3.5 flex items-start gap-3 cursor-pointer text-xs text-slate-700 leading-relaxed">
                <input
                  type="checkbox"
                  checked={declaration}
                  onChange={(e) => setDeclaration(e.target.checked)}
                  className="w-4 h-4 mt-0.5 accent-[#0B2545] shrink-0"
                />
                <span>{copy.declaration}</span>
              </label>

              {error && (
                <p role="alert" className="text-xs font-semibold text-[#DC2626] bg-rose-50 border border-rose-200 rounded-xl px-3.5 py-2.5">
                  {error}
                </p>
              )}
            </div>

            {/* Footer */}
            <div className="px-6 py-4 border-t border-[#E2E8F0] bg-slate-50/70 flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 shrink-0">
              <button
                type="button"
                disabled={submitting}
                onClick={onClose}
                className="min-h-[44px] px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-sm font-semibold cursor-pointer"
              >
                {copy.cancel}
              </button>
              <button
                type="button"
                disabled={!canSubmit}
                onClick={() => {
                  if (!canSubmit) return;
                  onSubmit({
                    reasonCategory,
                    requestedFields: selectedFields,
                    justification: justification.trim(),
                    declarationAccepted: true,
                  });
                }}
                className="min-h-[44px] px-5 rounded-xl bg-[#0B2545] hover:bg-[#102E54] disabled:bg-slate-200 disabled:text-slate-500 text-white text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:cursor-not-allowed"
              >
                {submitting && <LoaderCircle className="w-4 h-4 animate-spin" aria-hidden="true" />}
                <span>{copy.submit}</span>
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
