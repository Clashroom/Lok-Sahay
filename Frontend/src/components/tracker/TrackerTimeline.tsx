import { useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { CIVIC_EASE } from '../../lib/motion';
import type { Language } from '../../context/AppContext';
import type { CaseTimelineEvent } from '../../types/domain';
import { getLocalizedTime } from '../../services/grievanceStore';
import { ENABLE_BACKEND_API } from '../../config/siteConfig';
import {
  listParallelBranches,
  subscribeCaseExtras,
  type ParallelDepartmentBranch,
} from '../../services/caseWorkflowExtras';
import ParallelBranchTimeline from '../shared/ParallelBranchTimeline';
import { CheckCircleGovIcon, ClockGovIcon } from '../icons/GovIcons';
import {
  getLocalizedStepText,
  type TrackerCaseMetrics,
  type TrackerExtendedStrings,
} from './trackerI18n';

export interface TrackerTimelineProps {
  events: CaseTimelineEvent[];
  metrics: TrackerCaseMetrics;
  language: Language;
  extra: TrackerExtendedStrings;
  grievanceId?: string;
  primaryDepartment?: string;
  parallelBranches?: ParallelDepartmentBranch[];
}

/**
 * Vertically centered-node Tracking History timeline matching the skeleton:
 * - Date & Time (and actor) on the left on sm+ (clean stacked alignment on mobile)
 * - Animated node indicator in center (emerald check for completed, saffron pulse for active, muted slate for pending)
 * - Status heading and supporting detail on the right
 */
export default function TrackerTimeline({
  events,
  metrics,
  language,
  extra,
  grievanceId,
  primaryDepartment,
  parallelBranches: propBranches,
}: TrackerTimelineProps) {
  const prefersReduced = useReducedMotion();
  const [extrasTick, setExtrasTick] = useState(0);

  useEffect(() => subscribeCaseExtras(() => setExtrasTick((t) => t + 1)), []);

  const parallelBranches: ParallelDepartmentBranch[] = (() => {
    void extrasTick;
    if (ENABLE_BACKEND_API) return propBranches ?? [];
    return grievanceId ? listParallelBranches(grievanceId) : [];
  })();

  return (
    <section
      aria-labelledby="tracker-timeline-heading"
      className="bg-white rounded-2xl border border-slate-300 shadow-xs p-5 sm:p-6 space-y-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-300">
        <h2
          id="tracker-timeline-heading"
          className="text-lg sm:text-xl font-bold text-[#0B2545] tracking-tight"
        >
          {extra.timelineHeading}
        </h2>
        {metrics.progressPercent !== null && (
          <span className="text-emerald-700 text-xs font-mono font-bold tabular-nums">
            {metrics.progressPercent}% {extra.statsProgressLabel}
          </span>
        )}
      </div>

      {events.length === 0 ? (
        <p className="text-sm text-slate-600 py-4 text-center">{extra.timelineEmptyMsg}</p>
      ) : (
        <div className="space-y-0">
          {/* Desktop Column Labels */}
          <div className="hidden sm:grid sm:grid-cols-12 gap-4 pb-3 text-[11px] font-bold uppercase tracking-wider text-slate-500">
            <div className="sm:col-span-3 text-right pr-2">{extra.timelineDateColLabel}</div>
            <div className="sm:col-span-1" aria-hidden="true" />
            <div className="sm:col-span-8 pl-1">{extra.timelineDetailColLabel}</div>
          </div>

          <ol className="space-y-0">
            {events.map((step, index) => {
              const isCompleted = step.status === 'completed';
              const isActive = step.status === 'active';
              const isLast = index === events.length - 1;

              const connectorColor = isCompleted
                ? 'bg-emerald-500/70'
                : 'bg-slate-200';

              return (
                <motion.li
                  key={step.id}
                  initial={prefersReduced ? false : { opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.25, ease: CIVIC_EASE, delay: Math.min(index * 0.05, 0.25) }}
                  className="relative grid grid-cols-[28px_1fr] sm:grid-cols-12 gap-x-3 sm:gap-x-4 pb-6 last:pb-0"
                >
                  {/* Date & Time (Left on sm+, above detail on mobile) */}
                  <div className="col-start-2 sm:col-start-auto sm:col-span-3 sm:text-right sm:pr-2 pt-0.5 mb-1 sm:mb-0">
                    <span className="text-xs font-mono font-semibold tabular-nums text-slate-700 block">
                      {getLocalizedTime(step.timestamp, language)}
                    </span>
                    {step.actor && (
                      <span className="text-[11px] text-slate-500 font-medium block mt-0.5">
                        {step.actor}
                      </span>
                    )}
                  </div>

                  {/* Center Node + Continuous Vertical Line */}
                  <div className="row-start-1 row-span-2 col-start-1 sm:row-span-1 sm:col-start-auto sm:col-span-1 flex flex-col items-center relative">
                    {isCompleted ? (
                      <motion.span
                        initial={prefersReduced ? false : { scale: 0.7 }}
                        animate={{ scale: 1 }}
                        transition={{ duration: 0.25, ease: CIVIC_EASE }}
                        className="relative z-10 w-7 h-7 rounded-full bg-emerald-600 text-white flex items-center justify-center shadow-xs ring-4 ring-white"
                      >
                        <CheckCircleGovIcon className="w-4 h-4 text-white" />
                      </motion.span>
                    ) : isActive ? (
                      <span className="relative z-10 flex items-center justify-center w-7 h-7">
                        {!prefersReduced && (
                          <span className="absolute inset-0 rounded-full bg-[#EA580C]/25 animate-ping" />
                        )}
                        <span className="relative w-7 h-7 rounded-full bg-[#C2410C] text-white flex items-center justify-center shadow-xs ring-4 ring-white">
                          <ClockGovIcon className="w-4 h-4 text-white" />
                        </span>
                      </span>
                    ) : (
                      <span
                        aria-hidden="true"
                        className="relative z-10 w-6 h-6 mt-0.5 rounded-full bg-slate-100 border-2 border-slate-300 flex items-center justify-center ring-4 ring-white"
                      >
                        <span className="w-2 h-2 rounded-full bg-slate-400" />
                      </span>
                    )}

                    {!isLast && (
                      <span
                        aria-hidden="true"
                        className={`w-0.5 flex-1 mt-1 -mb-6 rounded-full ${connectorColor}`}
                      />
                    )}
                  </div>

                  {/* Right Status Heading + Supporting Description */}
                  <div className="col-start-2 sm:col-start-auto sm:col-span-8 sm:pl-1 space-y-1">
                    <h3
                      className={`text-sm font-bold leading-snug ${
                        isActive
                          ? 'text-[#C2410C]'
                          : isCompleted
                          ? 'text-[#0B2545]'
                          : 'text-slate-600'
                      }`}
                    >
                      {getLocalizedStepText(step, language, 'title')}
                    </h3>
                    {getLocalizedStepText(step, language, 'detail') && (
                      <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                        {getLocalizedStepText(step, language, 'detail')}
                      </p>
                    )}
                    {step.channelNote && (
                      <p className="text-[11px] font-medium text-slate-500 mt-1">
                        {step.channelNote}
                      </p>
                    )}
                  </div>
                </motion.li>
              );
            })}
          </ol>

          {parallelBranches.length > 0 && (
            <div className="pt-5">
              <ParallelBranchTimeline
                primaryDepartment={primaryDepartment || 'Primary Department'}
                branches={parallelBranches}
              />
            </div>
          )}
        </div>
      )}
    </section>
  );
}
