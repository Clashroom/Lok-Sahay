import { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { CIVIC_EASE } from '../../lib/motion';
import lokSahayIcon from '../../assets/lok-sahay-icon.png';
import lokSahayWordmark from '../../assets/lok-sahay-wordmark.png';

export interface LandingPreloaderProps {
  onComplete?: () => void;
}

/**
 * Smooth single-motion civic curtain preloader shown on landing page mount/refresh.
 * Tricolor progress bar expands smoothly from center toward both ends, then
 * the navy curtain glides upward in one continuous GPU-composited sweep.
 */
const PRELOADER_SESSION_KEY = 'lok_sahay_preloader_seen';

export default function LandingPreloader({ onComplete }: LandingPreloaderProps) {
  const prefersReduced = useReducedMotion();
  const [visible, setVisible] = useState<boolean>(() => {
    try {
      return window.sessionStorage.getItem(PRELOADER_SESSION_KEY) !== '1';
    } catch {
      return true;
    }
  });

  useEffect(() => {
    if (prefersReduced || !visible) {
      onComplete?.();
      return;
    }

    const timer = window.setTimeout(() => {
      try {
        window.sessionStorage.setItem(PRELOADER_SESSION_KEY, '1');
      } catch {
        // Ignore storage errors
      }
      setVisible(false);
      onComplete?.();
    }, 550);

    return () => window.clearTimeout(timer);
  }, [prefersReduced, visible, onComplete]);

  const shouldRender = visible && !prefersReduced;

  return (
    <AnimatePresence>
      {shouldRender && (
        <motion.div
          aria-hidden="true"
          initial={{ y: 0 }}
          exit={{ y: '-100%' }}
          transition={{ duration: 0.35, ease: CIVIC_EASE }}
          className="fixed inset-0 z-[80] flex flex-col items-center justify-center bg-[#0B2545] text-white px-6 select-none pointer-events-none will-change-transform"
        >
          <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, ease: CIVIC_EASE }}
            className="flex flex-col items-center gap-4 text-center"
          >
            <div className="flex items-center gap-3.5 bg-white px-5 py-3 rounded-2xl shadow-xl">
              <img src={lokSahayIcon} alt="" className="h-10 w-auto object-contain" />
              <div className="h-7 w-px bg-slate-300" />
              <img src={lokSahayWordmark} alt="" className="h-7 w-auto object-contain" />
            </div>

            <div className="space-y-2.5 w-64 sm:w-80">
              <p className="text-xs font-sans font-semibold uppercase tracking-[0.18em] text-orange-200">
                Lok Sahay • Civic Redressal Desk
              </p>
              {/* Smooth center-out bidirectional tricolor progress bar */}
              <div className="h-1.5 w-full rounded-full bg-white/15 overflow-hidden">
                <motion.div
                  initial={{ scaleX: 0 }}
                  animate={{ scaleX: 1 }}
                  transition={{ duration: 1.05, ease: [0.25, 0.1, 0.25, 1] }}
                  className="h-full w-full origin-center bg-gradient-to-r from-[#EA580C] via-white to-[#10B981] will-change-transform"
                />
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
