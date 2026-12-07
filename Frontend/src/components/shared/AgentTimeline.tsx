import { useState } from 'react';
import { ChevronDownIcon, CpuChipIcon } from '@heroicons/react/24/outline';
import { motion, useReducedMotion } from 'motion/react';
import { CheckCircleGovIcon, ClockGovIcon } from '../icons/GovIcons';
import ConfidenceMeter from './ConfidenceMeter';
import { CollapsiblePanel } from './CivicMotion';
import { CIVIC_EASE, CIVIC_SPRING } from '../../lib/motion';

export interface AgentTimelineStep {
  id: string;
  agentName: string;
  action: string;
  status: 'completed' | 'active' | 'pending' | 'blocked';
  timestamp?: string;
  durationMs?: number;
  confidence?: number;
  rationale?: string;
  outputLabel?: string;
}

export interface AgentTimelineProps {
  steps: AgentTimelineStep[];
  title?: string;
  sampleNotice?: string;
  defaultExpanded?: boolean;
  className?: string;
}

export default function AgentTimeline({
  steps,
  title = 'AI Triage & Routing Trace',
  sampleNotice = 'Sample trace • AI outputs are advisory recommendations',
  defaultExpanded = false,
  className = '',
}: AgentTimelineProps) {
  const prefersReduced = useReducedMotion();
  const [expandedMap, setExpandedMap] = useState<Record<string, boolean>>(() => {
    if (!defaultExpanded) return {};
    return Object.fromEntries(steps.map((s) => [s.id, true]));
  });

  const toggleStep = (id: string) => {
    setExpandedMap((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <section
      aria-label={title}
      className={`rounded-2xl border border-slate-200 bg-white overflow-hidden ${className}`}
    >
      <div className="px-4 sm:px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <CpuChipIcon className="w-4 h-4 text-[#0B2545] shrink-0" aria-hidden="true" />
          <h3 className="text-sm font-bold text-[#0B2545]">{title}</h3>
        </div>
        <span className="text-xs font-medium text-slate-600">{sampleNotice}</span>
      </div>

      <ol className="divide-y divide-slate-200">
        {steps.map((step, index) => {
          const isExpanded = Boolean(expandedMap[step.id]);
          const hasDetails = Boolean(step.rationale || step.outputLabel || step.confidence !== undefined);

          const icon =
            step.status === 'completed' ? (
              <CheckCircleGovIcon className="w-4 h-4 text-emerald-700 shrink-0" />
            ) : step.status === 'blocked' ? (
              <span
                className="w-2.5 h-2.5 rounded-xs bg-[#C2410C] inline-block shrink-0"
                aria-hidden="true"
              />
            ) : step.status === 'active' ? (
              <ClockGovIcon className="w-4 h-4 text-[#1D4ED8] shrink-0" />
            ) : (
              <span
                className="w-2.5 h-2.5 rounded-xs border-2 border-slate-400 bg-white inline-block shrink-0"
                aria-hidden="true"
              />
            );

          return (
            <motion.li
              key={step.id}
              initial={prefersReduced ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, ease: CIVIC_EASE, delay: Math.min(index, 6) * 0.04 }}
              className="p-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3 min-w-0">
                  <div className="mt-0.5 w-6 h-6 rounded-md bg-slate-100 border border-slate-200 flex items-center justify-center shrink-0">
                    {icon}
                  </div>
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-mono font-bold text-slate-600 tabular-nums">
                        #{index + 1}
                      </span>
                      <span className="text-sm font-bold text-[#0B2545]">{step.agentName}</span>
                      {step.durationMs !== undefined && (
                        <span className="text-xs font-mono text-slate-600 tabular-nums">
                          {step.durationMs}ms
                        </span>
                      )}
                    </div>
                    <p className="text-xs sm:text-sm text-slate-700">{step.action}</p>
                    {step.timestamp && (
                      <p className="text-xs text-slate-600 tabular-nums">{step.timestamp}</p>
                    )}
                  </div>
                </div>

                {hasDetails && (
                  <button
                    type="button"
                    onClick={() => toggleStep(step.id)}
                    aria-expanded={isExpanded}
                    className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 hover:text-[#0B2545] transition-colors cursor-pointer shrink-0"
                    aria-label={`Toggle details for ${step.agentName}`}
                  >
                    <motion.span
                      animate={{ rotate: isExpanded ? 180 : 0 }}
                      transition={CIVIC_SPRING}
                      className="inline-flex"
                    >
                      <ChevronDownIcon
                        className={`w-4 h-4 ${isExpanded ? 'text-[#C2410C]' : ''}`}
                      />
                    </motion.span>
                  </button>
                )}
              </div>

              <CollapsiblePanel open={isExpanded && hasDetails}>
                <div className="mt-3 ml-9 p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                  {step.outputLabel && (
                    <p className="text-xs font-semibold text-[#0B2545]">{step.outputLabel}</p>
                  )}
                  {step.rationale && (
                    <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                      {step.rationale}
                    </p>
                  )}
                  {step.confidence !== undefined && (
                    <ConfidenceMeter confidence={step.confidence} compact />
                  )}
                </div>
              </CollapsiblePanel>
            </motion.li>
          );
        })}
      </ol>
    </section>
  );
}
