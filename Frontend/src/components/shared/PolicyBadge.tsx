export interface PolicyBadgeProps {
  sensitive?: boolean;
  identityHiding?: boolean;
  needsReview?: boolean;
  duplicate?: boolean;
  compact?: boolean;
  className?: string;
}

export default function PolicyBadge({
  sensitive = false,
  identityHiding = false,
  needsReview = false,
  duplicate = false,
  compact = false,
  className = '',
}: PolicyBadgeProps) {
  if (!sensitive && !identityHiding && !needsReview && !duplicate) {
    return null;
  }

  const baseSize = compact ? 'px-2.5 py-0.5 text-xs' : 'px-3 py-1 text-xs';

  return (
    <div className={`inline-flex flex-wrap items-center gap-1.5 ${className}`}>
      {sensitive && (
        <span
          className={`inline-flex items-center gap-1.5 rounded-full border border-red-200 bg-red-50/80 text-red-900 font-semibold ${baseSize}`}
        >
          <span className="w-1.5 h-1.5 rounded-full bg-red-500 shrink-0" aria-hidden="true" />
          <span>Sensitive Case</span>
        </span>
      )}

      {identityHiding && (
        <span
          className={`inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50/80 text-emerald-900 font-semibold ${baseSize}`}
        >
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" aria-hidden="true" />
          <span>Identity Protected</span>
        </span>
      )}

      {needsReview && (
        <span
          className={`inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50/80 text-amber-950 font-semibold ${baseSize}`}
        >
          <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" aria-hidden="true" />
          <span>Human Review Required</span>
        </span>
      )}

      {duplicate && (
        <span
          className={`inline-flex items-center gap-1.5 rounded-full border border-amber-200/80 bg-amber-50/50 text-[#0B2545] font-semibold ${baseSize}`}
        >
          <span className="w-1.5 h-1.5 rounded-full bg-amber-400 shrink-0" aria-hidden="true" />
          <span>Duplicate Cluster</span>
        </span>
      )}
    </div>
  );
}
