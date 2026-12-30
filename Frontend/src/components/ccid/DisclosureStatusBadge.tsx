import type { Language } from '../../context/AppContext';
import { CCID_STATUS_LABELS } from '../../config/ccidI18n';
import type { DisclosureStatus } from '../../types/ccid';

const STATUS_STYLE: Record<DisclosureStatus, string> = {
  PENDING_ADMIN: 'bg-amber-50 text-amber-900 border-amber-200',
  APPROVED: 'bg-emerald-50 text-[#047857] border-emerald-200',
  REJECTED: 'bg-rose-50 text-[#DC2626] border-rose-200',
  WITHDRAWN: 'bg-slate-100 text-slate-700 border-slate-200',
  ACCESSED: 'bg-blue-50 text-[#0B2545] border-blue-200',
  EXPIRED: 'bg-slate-100 text-slate-600 border-slate-200',
  REVOKED: 'bg-rose-50 text-rose-800 border-rose-200',
};

const DOT_STYLE: Record<DisclosureStatus, string> = {
  PENDING_ADMIN: 'bg-amber-500',
  APPROVED: 'bg-[#047857]',
  REJECTED: 'bg-[#DC2626]',
  WITHDRAWN: 'bg-slate-400',
  ACCESSED: 'bg-[#0B2545]',
  EXPIRED: 'bg-slate-400',
  REVOKED: 'bg-[#DC2626]',
};

export default function DisclosureStatusBadge({
  status,
  language,
  compact = false,
}: {
  status: DisclosureStatus;
  language: Language;
  compact?: boolean;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border font-semibold whitespace-nowrap ${
        compact ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-0.5 text-xs'
      } ${STATUS_STYLE[status]}`}
    >
      <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${DOT_STYLE[status]}`} aria-hidden="true" />
      <span>{CCID_STATUS_LABELS[language][status]}</span>
    </span>
  );
}
