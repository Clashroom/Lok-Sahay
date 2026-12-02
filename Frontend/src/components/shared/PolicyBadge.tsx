import {
  ShieldExclamationIcon,
  EyeSlashIcon,
  ClipboardDocumentCheckIcon,
  DocumentDuplicateIcon,
} from '@heroicons/react/24/outline';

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

  const baseSize = compact ? 'px-2 py-0.5 text-xs' : 'px-2.5 py-1 text-xs';

  return (
    <div className={`inline-flex flex-wrap items-center gap-1.5 ${className}`}>
      {sensitive && (
        <span
          className={`inline-flex items-center gap-1 rounded border border-red-200 bg-red-50/80 text-red-900 font-semibold ${baseSize}`}
        >
          <ShieldExclamationIcon className="w-3.5 h-3.5 shrink-0 text-red-700" aria-hidden="true" />
          <span>Sensitive Case</span>
        </span>
      )}

      {identityHiding && (
        <span
          className={`inline-flex items-center gap-1 rounded border border-[#0B2545] bg-[#0B2545] text-white font-semibold ${baseSize}`}
        >
          <EyeSlashIcon className="w-3.5 h-3.5 text-orange-300 shrink-0" aria-hidden="true" />
          <span>Identity Protected</span>
        </span>
      )}

      {needsReview && (
        <span
          className={`inline-flex items-center gap-1 rounded border border-amber-200 bg-amber-50/80 text-amber-950 font-semibold ${baseSize}`}
        >
          <ClipboardDocumentCheckIcon className="w-3.5 h-3.5 shrink-0 text-amber-800" aria-hidden="true" />
          <span>Human Review Required</span>
        </span>
      )}

      {duplicate && (
        <span
          className={`inline-flex items-center gap-1 rounded border border-blue-200 bg-blue-50/70 text-[#0B2545] font-semibold ${baseSize}`}
        >
          <DocumentDuplicateIcon className="w-3.5 h-3.5 shrink-0 text-[#1D4ED8]" aria-hidden="true" />
          <span>Duplicate Cluster</span>
        </span>
      )}
    </div>
  );
}
