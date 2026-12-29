import { useEffect, useState } from 'react';
import { Calendar, Clock } from 'lucide-react';

function formatLiveDate(date: Date): string {
  return date.toLocaleDateString('en-IN', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function formatLiveTime(date: Date): string {
  return date.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  });
}

export default function LiveDateTimeControls({ compact = false }: { compact?: boolean }) {
  const [now, setNow] = useState<Date>(() => new Date());

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(new Date());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  if (compact) {
    return (
      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-700 tabular-nums">
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 font-semibold">
          <Calendar className="w-3.5 h-3.5 text-[#C2410C]" aria-hidden="true" />
          <time dateTime={now.toISOString()}>{formatLiveDate(now)}</time>
        </span>
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 font-mono font-bold text-[#0B2545] uppercase">
          <Clock className="w-3.5 h-3.5 text-[#C2410C]" aria-hidden="true" />
          <time dateTime={now.toISOString()}>{formatLiveTime(now)}</time>
        </span>
      </div>
    );
  }

  return (
    <div className="hidden sm:flex items-center gap-2 shrink-0">
      <button
        type="button"
        aria-label={`Current date: ${formatLiveDate(now)}`}
        title="System Date"
        className="min-h-[40px] inline-flex items-center gap-2 px-3 rounded-xl border border-slate-200 bg-slate-50/80 text-xs font-semibold text-slate-700 whitespace-nowrap tabular-nums cursor-default"
      >
        <Calendar className="w-4 h-4 text-[#C2410C] shrink-0" aria-hidden="true" />
        <time dateTime={now.toISOString()}>{formatLiveDate(now)}</time>
      </button>

      <button
        type="button"
        aria-label={`Current time: ${formatLiveTime(now)}`}
        title="System Time"
        className="min-h-[40px] inline-flex items-center gap-2 px-3 rounded-xl border border-slate-200 bg-slate-50/80 font-mono text-xs font-bold text-[#0B2545] uppercase whitespace-nowrap tabular-nums cursor-default"
      >
        <Clock className="w-4 h-4 text-[#C2410C] shrink-0" aria-hidden="true" />
        <time dateTime={now.toISOString()}>{formatLiveTime(now)}</time>
      </button>
    </div>
  );
}
