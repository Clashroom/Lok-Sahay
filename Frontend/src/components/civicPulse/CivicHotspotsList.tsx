import { motion, useReducedMotion } from 'motion/react';
import { CIVIC_EASE } from '../../lib/motion';
import type { PublicCivicHotspot } from '../../types/civicPulse';
import type { CivicPulseStrings } from '../../config/civicPulseI18n';

export interface CivicHotspotsListProps {
  hotspots: PublicCivicHotspot[];
  reportingWindowDays: number;
  loading: boolean;
  error: boolean;
  copy: CivicPulseStrings;
}

export default function CivicHotspotsList({
  hotspots,
  reportingWindowDays,
  loading,
  error,
  copy,
}: CivicHotspotsListProps) {
  const prefersReduced = useReducedMotion();
  return (
    <div className="flex flex-col">
      <h2 className="font-heading text-[22px] sm:text-[26px] lg:text-[28px] font-bold text-[#0B2545] leading-tight tracking-tight text-center mb-3">
        {copy.hotspotsHeading}
      </h2>

      {loading && hotspots.length === 0 ? (
        <div className="space-y-2 py-1" aria-busy="true" aria-label="Loading hotspots">
          {[0, 1, 2].map((idx) => (
            <div key={idx} className="grid grid-cols-[minmax(0,1fr)_88px] gap-x-2 items-center h-[32px]">
              <span className="h-3.5 rounded bg-slate-200/80 animate-pulse" />
              <span className="h-3.5 rounded bg-slate-200 animate-pulse" />
            </div>
          ))}
        </div>
      ) : error && hotspots.length === 0 ? (
        <p className="py-2 text-sm text-[#475569]">{copy.loadError}</p>
      ) : hotspots.length === 0 ? (
        <p className="py-4 text-sm text-[#475569] text-center">{copy.noHotspots}</p>
      ) : (
        <ol
          aria-label={copy.hotspotsWindowNote(reportingWindowDays)}
          className="space-y-0.5"
        >
          {hotspots.slice(0, 3).map((spot, idx) => (
            <motion.li
              key={`${spot.rank}-${spot.locality}`}
              initial={prefersReduced ? false : { opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{
                duration: prefersReduced ? 0 : 0.15,
                delay: prefersReduced ? 0 : 0.06 + idx * 0.025,
                ease: CIVIC_EASE,
              }}
              className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 items-center min-h-[32px] sm:min-h-[34px] text-[14px] sm:text-[15px]"
            >
              <span className="font-medium text-[#0B2545] truncate">
                {spot.locality}
              </span>
              <span className="font-semibold text-[#9A3412] whitespace-nowrap text-right tabular-nums">
                {copy.incidentLabel(spot.incidentCount)}
              </span>
            </motion.li>
          ))}
        </ol>
      )}
    </div>
  );
}
