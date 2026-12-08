export interface StatusBadgeProps {
  status: string;
  label?: string;
  size?: 'sm' | 'md';
  className?: string;
}

const STATUS_STYLE_MAP: Record<string, { box: string; dot: string }> = {
  Submitted: { box: 'bg-amber-50/70 text-amber-900 border-amber-200', dot: 'bg-amber-400' },
  Received: { box: 'bg-amber-50/70 text-amber-900 border-amber-200', dot: 'bg-amber-400' },
  Assigned: { box: 'bg-amber-50/80 text-amber-900 border-amber-200', dot: 'bg-amber-500' },
  'In Progress': { box: 'bg-amber-50/90 text-amber-900 border-amber-300', dot: 'bg-amber-500' },
  'Pending Review': { box: 'bg-amber-50/90 text-amber-950 border-amber-300', dot: 'bg-amber-500' },
  Resolved: { box: 'bg-emerald-50/80 text-emerald-800 border-emerald-200', dot: 'bg-emerald-500' },
  Closed: { box: 'bg-emerald-50 text-emerald-900 border-emerald-300', dot: 'bg-emerald-600' },
  Confirmed: { box: 'bg-emerald-50/80 text-emerald-800 border-emerald-200', dot: 'bg-emerald-500' },
  Reopened: { box: 'bg-red-50/80 text-red-800 border-red-200', dot: 'bg-red-500' },
  Escalated: { box: 'bg-red-50/80 text-red-800 border-red-200', dot: 'bg-red-500' },
  Breached: { box: 'bg-red-50 text-red-900 border-red-300', dot: 'bg-red-600' },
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
    dot: 'bg-amber-400',
  };
  const sizeClass = size === 'md' ? 'px-3 py-1 text-xs sm:text-sm' : 'px-2.5 py-0.5 text-xs';

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border font-semibold whitespace-nowrap ${palette.box} ${sizeClass} ${className}`}
    >
      <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${palette.dot}`} aria-hidden="true" />
      <span>{label ?? status}</span>
    </span>
  );
}
