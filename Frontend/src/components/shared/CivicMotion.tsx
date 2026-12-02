import type { ReactNode } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { CIVIC_EASE, CIVIC_SPRING } from '../../lib/motion';
import { cn } from '../../lib/utils';

interface AnimatedMeterBarProps {
  percent: number;
  barClassName?: string;
  trackClassName?: string;
  heightClassName?: string;
}

/** Smooth scaleX meter fill honoring prefers-reduced-motion. */
export function AnimatedMeterBar({
  percent,
  barClassName = 'bg-[#0B2545]',
  trackClassName = 'bg-slate-200',
  heightClassName = 'h-2',
}: AnimatedMeterBarProps) {
  const prefersReduced = useReducedMotion();
  const safePercent = Math.max(0, Math.min(100, percent));

  return (
    <div className={cn('w-full rounded-sm overflow-hidden', heightClassName, trackClassName)}>
      <motion.div
        className={cn('h-full rounded-sm origin-left', barClassName)}
        initial={prefersReduced ? false : { scaleX: 0 }}
        animate={{ scaleX: safePercent / 100 }}
        transition={{ duration: 0.55, ease: CIVIC_EASE }}
      />
    </div>
  );
}

interface PageHeaderRevealProps {
  children: ReactNode;
  className?: string;
}

/** Crisp first-frame header reveal for interior pages (fast 350ms, never blocks readability). */
export function PageHeaderReveal({ children, className }: PageHeaderRevealProps) {
  const prefersReduced = useReducedMotion();

  return (
    <motion.div
      initial={prefersReduced ? false : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: CIVIC_EASE }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

interface CollapsiblePanelProps {
  open: boolean;
  children: ReactNode;
  className?: string;
}

/** Smooth accordion / disclosure container for interactive drawers and forms. */
export function CollapsiblePanel({ open, children, className }: CollapsiblePanelProps) {
  const prefersReduced = useReducedMotion();

  return (
    <AnimatePresence initial={false}>
      {open && (
        <motion.div
          initial={prefersReduced ? false : { height: 0, opacity: 0 }}
          animate={{ height: 'auto', opacity: 1 }}
          exit={prefersReduced ? undefined : { height: 0, opacity: 0 }}
          transition={{ duration: 0.24, ease: CIVIC_EASE }}
          className={cn('overflow-hidden', className)}
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

interface ActiveTabPillProps {
  layoutId: string;
  className?: string;
}

/** Shared layout indicator bar / surface for segmented controls & navigation tabs. */
export function ActiveTabIndicator({ layoutId, className }: ActiveTabPillProps) {
  return (
    <motion.span
      layoutId={layoutId}
      transition={CIVIC_SPRING}
      aria-hidden="true"
      className={className}
    />
  );
}
