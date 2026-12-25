import { getCategories, getDepartments, getTalukas } from '../../services/dataRepo';
import { useEffect, useRef, useState } from 'react';
import { animate, motion, useInView, useReducedMotion } from 'motion/react';
import { useApp } from '../../context/AppContext';
import { CIVIC_EASE, CIVIC_VIEWPORT } from '../../lib/motion';
import { cn } from '../../lib/utils';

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

/**
 * Four-column Civic Service Coverage metrics band with count-up animation and hover replay.
 */
export default function CivicMetricsBand() {
  const { t } = useApp();
  const { hero } = t;
  const counts = [getTalukas().length, getDepartments().length, getCategories().length];
  const prefersReduced = useReducedMotion();
  const [hoverReplays, setHoverReplays] = useState<Record<number, number>>({});

  return (
    <section
      aria-label="Civic Service Coverage"
      className="rounded-2xl sm:rounded-3xl border border-slate-300 bg-white px-4 py-4 sm:px-7 sm:py-6 shadow-2xs"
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
                <RollingMetricNumber target={counts[idx] ?? metric.value} replaySignal={hoverReplays[idx] ?? 0} />
              </span>
              <span className="h-1.5 w-1.5 rounded-full bg-[#C2410C]" aria-hidden="true" />
            </div>
            <p className="mt-1 text-xs sm:text-sm font-bold text-[#0B2545]">{metric.label}</p>
            <p className="text-xs text-slate-600 mt-0.5">{metric.hint}</p>
          </motion.div>
        ))}
      </div>
    </section>
  );
}
