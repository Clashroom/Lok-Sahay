import { motion, useReducedMotion } from 'motion/react';
import { CIVIC_EASE } from '../../lib/motion';

export interface ConfidenceMeterProps {
  /** Value in 0..1 or 0..100 */
  confidence: number;
  label?: string;
  threshold?: number;
  showBar?: boolean;
  compact?: boolean;
  className?: string;
}

export default function ConfidenceMeter({
  confidence,
  label = 'AI Confidence',
  threshold,
  showBar = true,
  compact = false,
  className = '',
}: ConfidenceMeterProps) {
  const prefersReduced = useReducedMotion();
  const safeConfidence = Number.isFinite(confidence) ? confidence : 0;
  const rawPct = safeConfidence <= 1 ? safeConfidence * 100 : safeConfidence;
  const pct = Math.max(0, Math.min(100, Math.round(rawPct)));
  const thresholdPct =
    threshold === undefined || !Number.isFinite(threshold)
      ? 75
      : Math.max(0, Math.min(100, Math.round(threshold <= 1 ? threshold * 100 : threshold)));

  const hintText = `Confidence <${thresholdPct}% routes to Human Review`;

  const tone =
    pct >= 80
      ? { text: 'text-emerald-800', bar: 'bg-emerald-600' }
      : pct >= 60
        ? { text: 'text-amber-900', bar: 'bg-amber-600' }
        : { text: 'text-red-800', bar: 'bg-red-600' };

  return (
    <div className={`space-y-1 ${className}`}>
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="font-medium text-slate-600">{label}</span>
        <span
          title={hintText}
          className={`font-mono font-bold tabular-nums ${tone.text}`}
        >
          {pct}%
        </span>
      </div>

      {showBar && (
        <div
          role="progressbar"
          aria-label={`${label}. ${hintText}`}
          aria-valuenow={pct}
          aria-valuemin={0}
          aria-valuemax={100}
          title={hintText}
          className={`relative w-full rounded-sm bg-slate-200 overflow-hidden ${
            compact ? 'h-1.5' : 'h-2'
          }`}
        >
          <motion.div
            className={`h-full rounded-sm origin-left ${tone.bar}`}
            initial={prefersReduced ? false : { scaleX: 0 }}
            animate={{ scaleX: pct / 100 }}
            transition={{ duration: 0.55, ease: CIVIC_EASE }}
          />
          <div
            className="absolute top-0 bottom-0 w-0.5 bg-[#0B2545]/75"
            style={{ left: `${thresholdPct}%` }}
            title={hintText}
          />
        </div>
      )}

      {!compact && <p className="text-xs text-slate-600">{hintText}</p>}
    </div>
  );
}
