import type { ComponentType } from 'react';

export interface CCIDSummaryCardItem {
  label: string;
  value: number;
  icon: ComponentType<{ className?: string }>;
  tone: 'navy' | 'amber' | 'emerald' | 'rose';
}

const ACCENT_STYLE: Record<CCIDSummaryCardItem['tone'], { iconWrap: string; value: string; border: string }> = {
  navy: {
    iconWrap: 'bg-slate-100 text-[#0B2545]',
    value: 'text-[#0B2545]',
    border: 'border-slate-200',
  },
  amber: {
    iconWrap: 'bg-amber-50 text-amber-700',
    value: 'text-amber-800',
    border: 'border-amber-200/80',
  },
  emerald: {
    iconWrap: 'bg-emerald-50 text-[#047857]',
    value: 'text-[#047857]',
    border: 'border-emerald-200/80',
  },
  rose: {
    iconWrap: 'bg-rose-50 text-[#DC2626]',
    value: 'text-[#DC2626]',
    border: 'border-rose-200/80',
  },
};

export default function CCIDSummaryCards({ items }: { items: CCIDSummaryCardItem[] }) {
  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
      {items.map((item) => {
        const Icon = item.icon;
        const tone = ACCENT_STYLE[item.tone];
        return (
          <div
            key={item.label}
            className={`rounded-xl bg-white border ${tone.border} px-4 py-3.5 shadow-2xs flex items-center justify-between gap-3`}
          >
            <div className="min-w-0 space-y-0.5">
              <p className="text-[10.5px] font-bold uppercase tracking-wide text-slate-500 leading-snug">
                {item.label}
              </p>
              <p className={`text-2xl font-extrabold font-mono tabular-nums leading-tight ${tone.value}`}>
                {item.value}
              </p>
            </div>
            <span
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${tone.iconWrap}`}
              aria-hidden="true"
            >
              <Icon className="w-5 h-5" />
            </span>
          </div>
        );
      })}
    </div>
  );
}
