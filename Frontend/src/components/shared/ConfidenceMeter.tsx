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
  const rawPct = confidence <= 1 ? confidence * 100 : confidence;
  const pct = Math.max(0, Math.min(100, Math.round(rawPct)));
  const thresholdPct =
    threshold === undefined
      ? 75
      : Math.max(0, Math.min(100, Math.round(threshold <= 1 ? threshold * 100 : threshold)));

  const hintText = `Confidence <${thresholdPct}% routes to Human Review`;

  const tone =
    pct >= 80
      ? { text: 'text-emerald-800', bar: 'bg-emerald-600', badge: 'bg-emerald-50 border-emerald-200' }
      : pct >= 60
        ? { text: 'text-amber-900', bar: 'bg-amber-600', badge: 'bg-amber-50 border-amber-200' }
        : { text: 'text-red-800', bar: 'bg-red-600', badge: 'bg-red-50 border-red-200' };

  return (
    <div className={`space-y-1 ${className}`}>
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="font-medium text-slate-600">{label}</span>
        <span
          title={hintText}
          className={`inline-flex items-center px-2 py-0.5 rounded-md border font-bold tabular-nums ${tone.text} ${tone.badge}`}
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
          className={`relative w-full rounded-full bg-slate-200 overflow-hidden ${
            compact ? 'h-1.5' : 'h-2'
          }`}
        >
          <div
            className={`h-full rounded-full transition-all duration-300 ${tone.bar}`}
            style={{ width: `${pct}%` }}
          />
          <div
            className="absolute top-0 bottom-0 w-0.5 bg-[#0B2545]/70"
            style={{ left: `${thresholdPct}%` }}
            title={hintText}
          />
        </div>
      )}

      {!compact && <p className="text-xs text-slate-600">{hintText}</p>}
    </div>
  );
}
