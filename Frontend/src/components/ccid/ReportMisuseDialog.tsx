import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { XMarkIcon } from '@heroicons/react/24/outline';
import { LoaderCircle } from 'lucide-react';
import { CIVIC_EASE, CIVIC_SPRING } from '../../lib/motion';
import type { CCIDLocaleStrings } from '../../config/ccidI18n';
import { CCID_MISUSE_CATEGORIES, type CitizenCCIDHistoryEntry } from '../../types/ccid';
import { submitCitizenMisuseReport } from '../../services/ccidService';

export default function ReportMisuseDialog({
  target,
  copy,
  onClose,
  onSubmitted,
}: {
  target: CitizenCCIDHistoryEntry | null;
  copy: CCIDLocaleStrings['citizen'];
  onClose: () => void;
  onSubmitted: (reportReference: string) => void;
}) {
  const prefersReduced = useReducedMotion();
  const [category, setCategory] = useState<string>(CCID_MISUSE_CATEGORIES[0]);
  const [description, setDescription] = useState('');
  const [evidenceNote, setEvidenceNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastId, setLastId] = useState<string | null>(null);

  if ((target?.request_id ?? null) !== lastId) {
    setLastId(target?.request_id ?? null);
    if (target) {
      setCategory(CCID_MISUSE_CATEGORIES[0]);
      setDescription('');
      setEvidenceNote('');
      setError(null);
    }
  }

  useEffect(() => {
    if (!target) return;
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onClose();
    };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [target, busy, onClose]);

  const canSubmit = !busy && description.trim().length >= 15;

  const handleSubmit = async () => {
    if (!target || !canSubmit) return;
    setBusy(true);
    setError(null);
    try {
      const res = await submitCitizenMisuseReport({
        requestId: target.request_id,
        category,
        description: description.trim(),
        evidenceNote: evidenceNote.trim() || undefined,
      });
      onSubmitted(res.report_reference);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit misuse report.');
    } finally {
      setBusy(false);
    }
  };

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {target && (
        <motion.div
          initial={prefersReduced ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={prefersReduced ? undefined : { opacity: 0 }}
          transition={{ duration: 0.2, ease: CIVIC_EASE }}
          role="dialog"
          aria-modal="true"
          aria-labelledby="ccid-misuse-title"
          className="fixed inset-0 z-[90] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-[2px]"
          onClick={(e) => {
            if (e.target === e.currentTarget && !busy) onClose();
          }}
        >
          <motion.div
            initial={prefersReduced ? false : { opacity: 0, scale: 0.97, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={prefersReduced ? undefined : { opacity: 0, scale: 0.97, y: 8 }}
            transition={prefersReduced ? { duration: 0 } : CIVIC_SPRING}
            className="w-full max-w-lg rounded-2xl bg-white border border-[#E2E8F0] shadow-2xl overflow-hidden"
          >
            <div className="px-5 py-4 bg-rose-50 border-b border-rose-200 flex items-start justify-between gap-3">
              <div>
                <h2 id="ccid-misuse-title" className="font-heading text-base sm:text-lg font-bold text-[#0B2545]">
                  {copy.misuseTitle}
                </h2>
                <p className="font-mono text-xs font-semibold text-rose-800 mt-0.5">
                  {target.request_reference} · {target.grievance_id}
                </p>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={onClose}
                aria-label="Close"
                className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-full text-slate-600 hover:bg-rose-100 cursor-pointer"
              >
                <XMarkIcon className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <p className="text-xs sm:text-sm text-[#475569] leading-relaxed">{copy.misuseSubtitle}</p>

              <div className="space-y-1.5">
                <label htmlFor="misuse-category" className="block text-xs font-bold text-[#0B2545]">
                  {copy.misuseCategory}
                </label>
                <select
                  id="misuse-category"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-[#0B2545] focus:border-[#0B2545] focus:outline-none"
                >
                  {CCID_MISUSE_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="misuse-desc" className="block text-xs font-bold text-[#0B2545]">
                  {copy.misuseDesc} <span className="text-[#DC2626]">*</span>
                </label>
                <textarea
                  id="misuse-desc"
                  rows={3}
                  maxLength={1500}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-[#0B2545] focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="misuse-evidence" className="block text-xs font-bold text-[#0B2545]">
                  {copy.misuseEvidence}
                </label>
                <input
                  id="misuse-evidence"
                  type="text"
                  maxLength={500}
                  value={evidenceNote}
                  onChange={(e) => setEvidenceNote(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 focus:border-[#0B2545] focus:outline-none"
                />
              </div>

              {error && (
                <p role="alert" className="text-xs font-semibold text-[#DC2626] bg-rose-50 border border-rose-200 rounded-xl px-3.5 py-2">
                  {error}
                </p>
              )}

              <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 pt-1">
                <button
                  type="button"
                  disabled={busy}
                  onClick={onClose}
                  className="min-h-[44px] px-4 rounded-xl border border-slate-300 bg-white text-slate-800 text-sm font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={!canSubmit}
                  onClick={() => void handleSubmit()}
                  className="min-h-[44px] px-5 rounded-xl bg-[#DC2626] hover:bg-red-700 disabled:bg-slate-200 disabled:text-slate-500 text-white text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  {busy && <LoaderCircle className="w-4 h-4 animate-spin" />}
                  <span>{copy.misuseSubmit}</span>
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
