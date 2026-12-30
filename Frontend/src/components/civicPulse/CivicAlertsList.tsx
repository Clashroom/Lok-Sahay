import { useEffect, useRef } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { ChevronRightIcon } from '@heroicons/react/24/outline';
import { CIVIC_EASE } from '../../lib/motion';
import type { PublicCivicAlert } from '../../types/civicPulse';
import type { CivicPulseStrings } from '../../config/civicPulseI18n';

export interface CivicAlertsListProps {
  alerts: PublicCivicAlert[];
  loading: boolean;
  error: boolean;
  copy: CivicPulseStrings;
  onSelect: (alert: PublicCivicAlert) => void;
  onRetry: () => void;
  scrollTopRef: React.MutableRefObject<number>;
}

export default function CivicAlertsList({
  alerts,
  loading,
  error,
  copy,
  onSelect,
  onRetry,
  scrollTopRef,
}: CivicAlertsListProps) {
  const listRef = useRef<HTMLUListElement>(null);
  const prefersReduced = useReducedMotion();

  // Restore scroll offset when returning from alert details.
  useEffect(() => {
    const el = listRef.current;
    if (el && scrollTopRef.current > 0) {
      el.scrollTop = scrollTopRef.current;
    }
  }, [scrollTopRef, alerts.length]);

  const handleScroll = () => {
    if (listRef.current) {
      scrollTopRef.current = listRef.current.scrollTop;
    }
  };

  return (
    <div className="flex flex-col min-h-0">
      <h2 className="font-heading text-[22px] sm:text-[26px] lg:text-[28px] font-bold text-[#0B2545] leading-tight tracking-tight text-center mb-3">
        {copy.alertsHeading}
      </h2>

      {loading && alerts.length === 0 ? (
        <div className="space-y-2.5 py-1" aria-busy="true" aria-label="Loading alerts">
          {[0, 1, 2, 3].map((idx) => (
            <div key={idx} className="flex items-center gap-2.5 h-[34px]">
              <span className="w-2 h-2 rounded-full bg-slate-200 animate-pulse shrink-0" />
              <span className="h-3.5 rounded bg-slate-200/80 animate-pulse flex-1" />
            </div>
          ))}
        </div>
      ) : error && alerts.length === 0 ? (
        <div className="py-4 space-y-2 text-sm text-[#475569]">
          <p>{copy.loadError}</p>
          <button
            type="button"
            onClick={onRetry}
            className="text-xs font-semibold text-[#C2410C] hover:text-[#9A3412] underline underline-offset-2 cursor-pointer"
          >
            {copy.retryBtn}
          </button>
        </div>
      ) : alerts.length === 0 ? (
        <p className="py-4 text-sm text-[#475569] text-center">{copy.noAlerts}</p>
      ) : (
        <ul
          ref={listRef}
          onScroll={handleScroll}
          className="civic-pulse-scroll overflow-y-auto pr-2 -mr-1 max-h-[160px] space-y-0.5"
        >
          {alerts.map((alert, idx) => (
            <motion.li
              key={alert.id}
              initial={prefersReduced ? false : { opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{
                duration: prefersReduced ? 0 : 0.15,
                delay: prefersReduced ? 0 : Math.min(idx, 4) * 0.025,
                ease: CIVIC_EASE,
              }}
            >
              <button
                type="button"
                onClick={() => onSelect(alert)}
                className="group w-full min-h-[38px] px-1.5 -mx-1.5 py-1.5 rounded-md flex items-center gap-2.5 text-left hover:bg-[#F7F9FC] transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0B2545]/30 cursor-pointer"
              >
                <span
                  aria-hidden="true"
                  className="w-2 h-2 rounded-full bg-[#EA580C] shrink-0"
                />
                <span className="flex-1 min-w-0 text-[14px] sm:text-[15px] font-medium text-[#0B2545] leading-snug line-clamp-2 sm:truncate">
                  {alert.title}
                </span>
                <ChevronRightIcon
                  aria-hidden="true"
                  className="w-4 h-4 text-[#0B2545] shrink-0 transition-transform duration-150 group-hover:translate-x-0.5"
                  strokeWidth={2.2}
                />
              </button>
            </motion.li>
          ))}
        </ul>
      )}
    </div>
  );
}
