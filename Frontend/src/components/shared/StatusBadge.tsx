export interface StatusBadgeProps {
  status: string;
  label?: string;
  size?: 'sm' | 'md';
  className?: string;
}

const STATUS_STYLE_MAP: Record<string, string> = {
  Received: 'bg-slate-100 text-slate-800 border-slate-300',
  Assigned: 'bg-blue-50 text-[#0B2545] border-blue-200',
  'In Progress': 'bg-amber-50 text-amber-900 border-amber-300',
  'Pending Review': 'bg-orange-50 text-[#C2410C] border-orange-200',
  Resolved: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  Closed: 'bg-emerald-100 text-emerald-900 border-emerald-300',
  Reopened: 'bg-red-50 text-red-800 border-red-200',
  Escalated: 'bg-red-50 text-red-800 border-red-300',
  Breached: 'bg-red-100 text-red-900 border-red-300',
  Confirmed: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  Draft: 'bg-slate-100 text-slate-700 border-slate-200',
};

export default function StatusBadge({
  status,
  label,
  size = 'sm',
  className = '',
}: StatusBadgeProps) {
  const colorClass = STATUS_STYLE_MAP[status] ?? 'bg-slate-100 text-slate-800 border-slate-200';
  const sizeClass = size === 'md' ? 'px-3 py-1 text-xs sm:text-sm' : 'px-2.5 py-0.5 text-xs';

  return (
    <span
      className={`inline-flex items-center rounded-full border font-semibold whitespace-nowrap ${colorClass} ${sizeClass} ${className}`}
    >
      {label ?? status}
    </span>
  );
}
