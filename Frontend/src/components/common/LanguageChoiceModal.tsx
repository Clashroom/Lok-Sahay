import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { GlobeAltIcon, XMarkIcon } from '@heroicons/react/24/outline';
import { useApp, type Language } from '../../context/AppContext';
import { CIVIC_EASE, CIVIC_SPRING } from '../../lib/motion';

const SESSION_LANG_KEY = 'lok_sahay_lang_prompt_done';

const OPTIONS: Array<{ code: Language; native: string; sub: string }> = [
  { code: 'en', native: 'English', sub: 'Continue in English' },
  { code: 'hi', native: 'हिन्दी', sub: 'हिन्दी में जारी रखें' },
  { code: 'mr', native: 'मराठी', sub: 'मराठीत पुढे जा' },
];

export default function LanguageChoiceModal() {
  const { language, setLanguage } = useApp();
  const prefersReduced = useReducedMotion();
  const [open, setOpen] = useState<boolean>(() => {
    try {
      return window.sessionStorage.getItem(SESSION_LANG_KEY) !== '1';
    } catch {
      return false;
    }
  });
  const dialogRef = useRef<HTMLDivElement>(null);

  const markDone = () => {
    try {
      window.sessionStorage.setItem(SESSION_LANG_KEY, '1');
    } catch {
      // Ignore storage failures
    }
    setOpen(false);
  };

  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => dialogRef.current?.focus(), 20);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        try {
          window.sessionStorage.setItem(SESSION_LANG_KEY, '1');
        } catch {
          // Ignore storage failures
        }
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const handleSelect = (code: Language) => {
    setLanguage(code);
    markDone();
  };

  const handleDismiss = () => {
    markDone();
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={prefersReduced ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={prefersReduced ? undefined : { opacity: 0 }}
          transition={{ duration: 0.2, ease: CIVIC_EASE }}
          className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) handleDismiss();
          }}
        >
          <motion.div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="lang-choice-title"
            tabIndex={-1}
            initial={prefersReduced ? false : { opacity: 0, y: 16, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={prefersReduced ? undefined : { opacity: 0, y: 10, scale: 0.96 }}
            transition={CIVIC_SPRING}
            className="w-full max-w-md rounded-2xl bg-white border border-slate-300 shadow-2xl p-6 space-y-5 focus:outline-none"
          >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="w-10 h-10 rounded-xl bg-orange-50 border border-orange-200 text-[#C2410C] flex items-center justify-center shrink-0">
              <GlobeAltIcon className="w-5 h-5" aria-hidden="true" />
            </span>
            <div>
              <h2 id="lang-choice-title" className="text-lg font-extrabold text-[#0B2545]">
                Choose Your Language
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">
                अपनी भाषा चुनें • तुमची भाषा निवडा
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleDismiss}
            aria-label="Close language selector"
            className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800 cursor-pointer"
          >
            <XMarkIcon className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-2.5">
          {OPTIONS.map((opt) => {
            const active = language === opt.code;
            return (
              <button
                key={opt.code}
                type="button"
                onClick={() => handleSelect(opt.code)}
                className={`w-full min-h-[52px] px-4 py-3 rounded-xl border text-left flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                  active
                    ? 'border-[#0B2545] bg-[#0B2545] text-white'
                    : 'border-slate-300 bg-white hover:border-[#C2410C] hover:bg-orange-50/40 text-[#0B2545]'
                }`}
              >
                <div>
                  <span className="block text-sm font-extrabold">{opt.native}</span>
                  <span
                    className={`block text-xs mt-0.5 ${
                      active ? 'text-slate-200' : 'text-slate-600'
                    }`}
                  >
                    {opt.sub}
                  </span>
                </div>
                <span
                  className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                    active ? 'bg-emerald-300' : 'bg-slate-300'
                  }`}
                  aria-hidden="true"
                />
              </button>
            );
          })}
        </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
