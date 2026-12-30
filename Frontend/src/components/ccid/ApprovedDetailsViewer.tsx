import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { EyeSlashIcon, LockClosedIcon, XMarkIcon } from '@heroicons/react/24/outline';
import { LoaderCircle } from 'lucide-react';
import { CIVIC_EASE, CIVIC_SPRING } from '../../lib/motion';
import type { Language } from '../../context/AppContext';
import { CCID_FIELD_LABELS, type CCIDLocaleStrings } from '../../config/ccidI18n';
import type { CCIDRevealedPayload } from '../../types/ccid';
import { revealCCIDDetails } from '../../services/ccidService';
import DisclosureWarningBanner from './DisclosureWarningBanner';

/**
 * Single-use approved details viewer:
 * - Requires password reauthentication before reveal.
 * - Keeps disclosed PII strictly in React memory (never localStorage/sessionStorage/URL).
 * - Auto re-masks after 60 seconds or on unmount/navigation.
 * - Displays subtle officer ID + timestamp watermark.
 * - No built-in copy, download, export, or print controls.
 */
export default function ApprovedDetailsViewer({
  open,
  requestId,
  requestReference,
  language,
  copy,
  onClose,
  onConsumed,
}: {
  open: boolean;
  requestId: string;
  requestReference: string;
  language: Language;
  copy: CCIDLocaleStrings['reveal'];
  onClose: () => void;
  onConsumed: () => void;
}) {
  const prefersReduced = useReducedMotion();
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [revealed, setRevealed] = useState<CCIDRevealedPayload | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(60);

  const clearAndClose = () => {
    setRevealed(null);
    setPassword('');
    setError(null);
    onClose();
  };

  // Clear disclosed PII automatically on unmount / navigation.
  useEffect(() => {
    return () => {
      setRevealed(null);
    };
  }, []);

  // Auto re-mask after 60 seconds.
  useEffect(() => {
    if (!revealed) return;
    setSecondsLeft(revealed.auto_hide_seconds || 60);
    const interval = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(interval);
          setRevealed(null);
          setPassword('');
          onClose();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [revealed, onClose]);

  const handleReveal = async () => {
    if (!password || busy) return;
    setBusy(true);
    setError(null);
    try {
      const payload = await revealCCIDDetails(requestId, password);
      setPassword('');
      setRevealed(payload);
      onConsumed();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reveal approved details.');
    } finally {
      setBusy(false);
    }
  };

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
          aria-labelledby="ccid-reveal-title"
          className="fixed inset-0 z-[95] flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-[2px]"
        >
          <motion.div
            initial={prefersReduced ? false : { opacity: 0, scale: 0.97, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={prefersReduced ? undefined : { opacity: 0, scale: 0.97, y: 8 }}
            transition={prefersReduced ? { duration: 0 } : CIVIC_SPRING}
            className="w-full max-w-lg rounded-2xl bg-white border border-[#E2E8F0] shadow-2xl overflow-hidden"
          >
            <div className="px-5 py-4 bg-[#0B2545] text-white flex items-start justify-between gap-3">
              <div>
                <h2 id="ccid-reveal-title" className="font-heading text-lg font-bold">
                  {revealed ? 'Approved Complainant Details' : 'Reauthenticate to Disclose'}
                </h2>
                <p className="text-xs font-mono text-orange-200 mt-0.5">{requestReference}</p>
              </div>
              <button
                type="button"
                onClick={clearAndClose}
                aria-label={copy.hideBtn}
                className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-full text-slate-200 hover:bg-white/15 cursor-pointer"
              >
                <XMarkIcon className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              {!revealed ? (
                <>
                  <DisclosureWarningBanner text={copy.passwordPrompt} tone="amber" />
                  <div className="space-y-1.5">
                    <label htmlFor="ccid-reauth-password" className="block text-xs font-bold text-[#0B2545]">
                      {copy.passwordLabel} <span className="text-[#DC2626]">*</span>
                    </label>
                    <input
                      id="ccid-reauth-password"
                      type="password"
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') void handleReveal();
                      }}
                      className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 focus:border-[#0B2545] focus:ring-2 focus:ring-[#0B2545]/15 focus:outline-none"
                    />
                  </div>
                  {error && (
                    <p role="alert" className="text-xs font-semibold text-[#DC2626] bg-rose-50 border border-rose-200 rounded-xl px-3.5 py-2.5">
                      {error}
                    </p>
                  )}
                  <div className="flex justify-end gap-2.5 pt-1">
                    <button
                      type="button"
                      onClick={clearAndClose}
                      className="min-h-[44px] px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-sm font-semibold cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={!password || busy}
                      onClick={() => void handleReveal()}
                      className="min-h-[44px] px-5 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] disabled:bg-slate-200 disabled:text-slate-500 text-white text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
                    >
                      {busy ? <LoaderCircle className="w-4 h-4 animate-spin" /> : <LockClosedIcon className="w-4 h-4" />}
                      <span>{copy.revealBtn}</span>
                    </button>
                  </div>
                </>
              ) : (
                <div className="space-y-4">
                  <DisclosureWarningBanner text={copy.warning} tone="rose" />

                  <div className="relative rounded-xl border border-[#E2E8F0] bg-[#F7F9FC] p-4 space-y-3 overflow-hidden select-none">
                    {/* Subtle watermark */}
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-[0.06] -rotate-12 text-xs font-mono font-bold text-[#0B2545] whitespace-nowrap"
                    >
                      {revealed.authorized_officer_id} · {new Date(revealed.accessed_at).toLocaleString('en-IN')}
                    </div>

                    <div className="relative z-10 space-y-3">
                      {revealed.approved_fields.map((field) => {
                        const val = revealed.fields[field];
                        if (!val) return null;
                        return (
                          <div key={field} className="border-b last:border-b-0 border-slate-200 pb-2.5 last:pb-0">
                            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                              {CCID_FIELD_LABELS[language][field]}
                            </p>
                            {field === 'passport_photo' ? (
                              <img
                                src={val}
                                alt="Authorized synthetic complainant portrait"
                                draggable={false}
                                className="mt-1.5 w-28 h-auto rounded-lg border border-slate-300"
                              />
                            ) : (
                              <p className="text-sm font-semibold text-[#0B2545] mt-0.5">{val}</p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#475569]">
                    <span className="font-mono font-semibold text-[#C2410C]">
                      {copy.autoHidePrefix} {secondsLeft}s
                    </span>
                    <button
                      type="button"
                      onClick={clearAndClose}
                      className="min-h-[44px] px-4 rounded-xl bg-[#0B2545] hover:bg-[#102E54] text-white text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
                    >
                      <EyeSlashIcon className="w-4 h-4" />
                      <span>{copy.hideBtn}</span>
                    </button>
                  </div>

                  <p className="text-[11px] text-slate-500">{copy.watermarkNote}</p>
                </div>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
