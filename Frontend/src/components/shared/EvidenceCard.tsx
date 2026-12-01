import { Link } from 'react-router-dom';
import StatusBadge from './StatusBadge';
import ConfidenceMeter from './ConfidenceMeter';

export interface EvidenceCardProps {
  caseId: string;
  title: string;
  category?: string;
  location?: string;
  status?: string;
  similarityScore?: number;
  summary?: string;
  to?: string;
  className?: string;
}

export default function EvidenceCard({
  caseId,
  title,
  category,
  location,
  status = 'Resolved',
  similarityScore,
  summary,
  to,
  className = '',
}: EvidenceCardProps) {
  return (
    <article
      className={`rounded-xl border border-slate-200 bg-white p-4 space-y-2.5 shadow-2xs ${className}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          {to ? (
            <Link
              to={to}
              className="min-h-[44px] inline-flex items-center font-mono text-xs sm:text-sm font-bold text-[#0B2545] hover:text-[#C2410C] hover:underline tabular-nums"
            >
              {caseId}
            </Link>
          ) : (
            <span className="font-mono text-xs sm:text-sm font-bold text-[#0B2545] tabular-nums">
              {caseId}
            </span>
          )}
          <span className="px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-xs font-medium text-slate-700">
            Sample Evidence
          </span>
        </div>
        <StatusBadge status={status} />
      </div>

      <p className="text-sm font-semibold text-slate-900 leading-snug">{title}</p>

      {(category || location) && (
        <p className="text-xs text-slate-600">
          {[category, location].filter(Boolean).join(' • ')}
        </p>
      )}

      {summary && <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">{summary}</p>}

      {similarityScore !== undefined && (
        <ConfidenceMeter
          confidence={similarityScore}
          label="Similarity Match (Demo)"
          compact
          className="pt-1"
        />
      )}
    </article>
  );
}
