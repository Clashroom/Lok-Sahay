export interface StatusBadgeProps {
  status: string;
  label?: string;
  size?: 'sm' | 'md';
  className?: string;
}

const STATUS_STYLE_MAP: Record<string, { box: string; dot: string }> = {
  Received: { box: 'bg-slate-50 text-slate-800 border-slate-300', dot: 'bg-slate-500' },
  Assigned: { box: 'bg-blue-50/70 text-[#0B2545] border-blue-200', dot: 'bg-[#1D4ED8]' },
  'In Progress': { box: 'bg-amber-50/80 text-amber-900 border-amber-300', dot: 'bg-amber-600' },
  'Pending Review': { box: 'bg-orange-50/80 text-[#9A3412] border-orange-200', dot: 'bg-[#C2410C]' },
  Resolved: { box: 'bg-emerald-50/80 text-emerald-800 border-emerald-200', dot: 'bg-emerald-600' },
  Closed: { box: 'bg-emerald-50 text-emerald-900 border-emerald-300', dot: 'bg-emerald-700' },
  Reopened: { box: 'bg-red-50/80 text-red-800 border-red-200', dot: 'bg-red-600' },
  Escalated: { box: 'bg-red-50/80 text-red-800 border-red-200', dot: 'bg-red-600' },
  Breached: { box: 'bg-red-50 text-red-900 border-red-300', dot: 'bg-red-700' },
  Confirmed: { box: 'bg-emerald-50/80 text-emerald-800 border-emerald-200', dot: 'bg-emerald-600' },
  Draft: { box: 'bg-slate-50 text-slate-700 border-slate-200', dot: 'bg-slate-400' },
};

export default function StatusBadge({
  status,
  label,
  size = 'sm',
  className = '',
}: StatusBadgeProps) {
  const palette = STATUS_STYLE_MAP[status] ?? {
    box: 'bg-slate-50 text-slate-800 border-slate-200',
    dot: 'bg-slate-500',
  };
  const sizeClass = size === 'md' ? 'px-2.5 py-1 text-xs sm:text-sm' : 'px-2 py-0.5 text-xs';

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded border font-semibold whitespace-nowrap ${palette.box} ${sizeClass} ${className}`}
    >
      <span className={`w-1.5 h-1.5 rounded-xs shrink-0 ${palette.dot}`} aria-hidden="true" />
      <span>{label ?? status}</span>
    </span>
  );
}
