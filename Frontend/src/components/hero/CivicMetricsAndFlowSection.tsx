import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AnimatePresence,
  animate,
  motion,
  useInView,
  useReducedMotion,
} from 'motion/react';
import { useApp } from '../../context/AppContext';
import { CIVIC_BOUNCY_SPRING, CIVIC_EASE, CIVIC_VIEWPORT } from '../../lib/motion';
import { cn } from '../../lib/utils';
import {
  ChevronRightGovIcon,
  ShieldGovIcon,
} from '../icons/GovIcons';

function RollingMetricNumber({ target, replaySignal }: { target: number; replaySignal: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, amount: 0.5 });
  const prefersReduced = useReducedMotion();

  useEffect(() => {
    const el = ref.current;
    if (!el || prefersReduced || (!inView && replaySignal === 0)) return;

    const controls = animate(0, target, {
      duration: 0.85,
      ease: CIVIC_EASE,
      onUpdate: (latest) => {
        el.textContent = String(Math.round(latest));
      },
    });
    return () => controls.stop();
  }, [inView, target, prefersReduced, replaySignal]);

  return (
    <span ref={ref} className="tabular-nums">
      {target}
    </span>
  );
}

export default function CivicMetricsAndFlowSection() {
  const { t } = useApp();
  const { hero } = t;
  const prefersReduced = useReducedMotion();
  const [activeIndex, setActiveIndex] = useState(0);
  const [hoverReplays, setHoverReplays] = useState<Record<number, number>>({});

  const steps = hero.pipelineSteps;
  const currentStep = steps[activeIndex] ?? steps[0];
  const progressFraction = (activeIndex + 1) / steps.length;

  return (
    <section
      aria-labelledby="civic-flow-heading"
      className="w-full px-4 sm:px-6 lg:px-10 xl:px-12 py-6 sm:py-8 lg:py-10 bg-white border-t border-slate-200/80"
    >
      <div className="max-w-6xl mx-auto space-y-8 sm:space-y-10">
        {/* 1. Civic Scope Band with Rolling Seed Metrics */}
        <div
          aria-label="Civic Service Coverage"
          className="rounded-3xl border border-slate-200/90 bg-slate-50/70 px-5 py-5 sm:px-7 sm:py-6"
        >
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
            {hero.metrics.map((metric, idx) => (
              <motion.div
                key={metric.label}
                onMouseEnter={() =>
                  setHoverReplays((prev) => ({ ...prev, [idx]: (prev[idx] ?? 0) + 1 }))
                }
                initial={prefersReduced ? false : { y: 10 }}
                whileInView={{ y: 0 }}
                viewport={CIVIC_VIEWPORT}
                transition={{
                  duration: 0.5,
                  ease: CIVIC_EASE,
                  delay: idx * 0.06,
                }}
                className={cn(
                  'flex flex-col items-center text-center justify-between cursor-default',
                  idx > 0 && 'lg:border-l lg:border-slate-200/90 lg:pl-6'
                )}
              >
                <div className="flex items-baseline justify-center gap-2">
                  <span className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0B2545]">
                    <RollingMetricNumber target={metric.value} replaySignal={hoverReplays[idx] ?? 0} />
                  </span>
                  <span className="h-1.5 w-1.5 rounded-full bg-[#C2410C]" aria-hidden="true" />
                </div>
                <p className="mt-1 text-xs sm:text-sm font-bold text-[#0B2545]">
                  {metric.label}
                </p>
                <p className="text-xs text-slate-600 mt-0.5">{metric.hint}</p>
              </motion.div>
            ))}
          </div>
        </div>

        {/* 2. Interactive 4-Step Civic Accountability Pipeline */}
        <div>
          <motion.div
            initial={prefersReduced ? false : { y: 10 }}
            whileInView={{ y: 0 }}
            viewport={CIVIC_VIEWPORT}
            transition={{ duration: 0.5, ease: CIVIC_EASE }}
            className="text-center mx-auto"
          >
            <div className="flex items-center justify-center">
              <motion.div
                initial={prefersReduced ? false : { scaleX: 0 }}
                whileInView={{ scaleX: 1 }}
                viewport={CIVIC_VIEWPORT}
                transition={{ duration: 0.6, ease: CIVIC_EASE }}
                className="h-[1px] bg-slate-300 w-8 sm:w-20 rounded-full origin-right shrink-0"
              />
              <h2
                id="civic-flow-heading"
                className="mx-3 sm:mx-5 text-2xl sm:text-3xl font-bold tracking-tight text-[#0B2545] md:whitespace-nowrap"
              >
                {hero.pipelineHeading}
              </h2>
              <motion.div
                initial={prefersReduced ? false : { scaleX: 0 }}
                whileInView={{ scaleX: 1 }}
                viewport={CIVIC_VIEWPORT}
                transition={{ duration: 0.6, ease: CIVIC_EASE }}
                className="h-[1px] bg-slate-300 w-8 sm:w-20 rounded-full origin-left shrink-0"
              />
            </div>
            <p className="mt-2 max-w-2xl mx-auto text-xs sm:text-sm text-slate-600 leading-relaxed">
              {hero.pipelineSubheading}
            </p>
          </motion.div>

          {/* Animated Stepper Track + Interactive Pills */}
          <div className="mt-6 sm:mt-7">
            <div className="relative">
              {/* Desktop horizontal track & animated spring beam */}
              <div
                aria-hidden="true"
                className="hidden md:block absolute top-1/2 -translate-y-1/2 left-6 right-6 h-[2px] bg-slate-200 rounded-full"
              >
                <motion.div
                  className="h-full bg-gradient-to-r from-[#0B2545] to-[#C2410C] rounded-full origin-left"
                  initial={false}
                  animate={{ scaleX: progressFraction }}
                  transition={CIVIC_BOUNCY_SPRING}
                />
              </div>

              <div
                role="tablist"
                aria-label={hero.pipelineHeading}
                className="relative grid grid-cols-2 md:grid-cols-4 gap-2.5 sm:gap-3"
              >
                {steps.map((step, idx) => {
                  const isActive = idx === activeIndex;
                  const isReached = idx <= activeIndex;

                  return (
                    <button
                      key={step.id}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      aria-controls={`pipeline-panel-${step.id}`}
                      onClick={() => setActiveIndex(idx)}
                      className={cn(
                        'relative min-h-[52px] px-4 py-3 rounded-[20px] text-left transition-colors duration-150 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C2410C]',
                        isActive
                          ? 'text-white shadow-sm'
                          : isReached
                            ? 'bg-white ring-1 ring-inset ring-slate-300 text-[#0B2545] hover:bg-slate-50'
                            : 'bg-white ring-1 ring-inset ring-slate-200 text-slate-700 hover:ring-slate-300 hover:bg-slate-50'
                      )}
                    >
                      {isActive && (
                        <motion.span
                          layoutId="civic-pipeline-pill"
                          transition={CIVIC_BOUNCY_SPRING}
                          aria-hidden="true"
                          className="absolute inset-0 rounded-[20px] bg-[#0B2545]"
                        />
                      )}
                      <span className="relative z-10 flex items-center gap-2.5">
                        <span
                          className={cn(
                            'inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-xl text-xs font-bold font-mono',
                            isActive
                              ? 'bg-[#EA580C] text-white'
                              : isReached
                                ? 'bg-orange-100 text-[#9A3412]'
                                : 'bg-slate-100 text-slate-700'
                          )}
                        >
                          {step.stepNo}
                        </span>
                        <span className="text-xs sm:text-sm font-bold leading-snug">
                          {step.shortTitle}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Active Step Stage Detail Card with Fast Snappy Transition */}
            <div className="mt-4">
              <AnimatePresence mode="wait">
                <motion.div
                  key={currentStep.id}
                  id={`pipeline-panel-${currentStep.id}`}
                  role="tabpanel"
                  initial={prefersReduced ? false : { opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0, transition: { duration: 0.18, ease: CIVIC_EASE } }}
                  exit={prefersReduced ? undefined : { opacity: 0, y: -4, transition: { duration: 0.1 } }}
                  className="rounded-3xl border border-slate-200/90 bg-slate-50/60 p-5 sm:p-7 flex flex-col md:flex-row md:items-center md:justify-between gap-4 sm:gap-6"
                >
                  <div className="space-y-2 max-w-2xl">
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="font-mono text-xs font-bold tracking-wider text-[#0B2545] bg-white border border-slate-300 px-2 py-0.5 rounded">
                        STEP {currentStep.stepNo} / 04
                      </span>
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#9A3412] border-l-2 border-[#C2410C] pl-2.5">
                        <ShieldGovIcon className="w-3.5 h-3.5 shrink-0" />
                        <span>{currentStep.guarantee}</span>
                      </span>
                    </div>

                    <h3 className="text-base sm:text-lg font-extrabold text-[#0B2545] leading-snug">
                      {currentStep.title}
                    </h3>
                    <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                      {currentStep.description}
                    </p>
                  </div>

                  <div className="shrink-0">
                    <Link
                      to={currentStep.actionTo}
                      className="group min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-white border-[1.5px] border-[#0B2545] text-[#0B2545] font-semibold text-sm hover:bg-[#0B2545] hover:text-white active:scale-[0.98] transition-[background-color,color,transform] duration-[260ms] ease-in-out"
                    >
                      <span>{currentStep.actionLabel}</span>
                      <ChevronRightGovIcon className="w-4 h-4 shrink-0 transition-transform duration-[260ms] ease-in-out group-hover:translate-x-1" />
                    </Link>
                  </div>
                </motion.div>
              </AnimatePresence>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
