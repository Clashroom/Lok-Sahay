import { useEffect, useState } from 'react';
import { ClockGovIcon } from '../icons/GovIcons';

export interface SlaProgressProps {
  slaHours: number;
  elapsedHours?: number;
  createdIso?: string;
  dueIso?: string;
  status?: string;
  compact?: boolean;
  className?: string;
}

function formatDurationHours(hours: number): string {
  const absH = Math.abs(hours);
  if (absH > 48) {
    return `${Math.round(absH / 24)}d`;
  }
  return `${Math.round(absH * 10) / 10}h`;
}

export default function SlaProgress({
  slaHours,
  elapsedHours,
  createdIso,
  dueIso,
  status,
  compact = false,
  className = '',
}: SlaProgressProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (elapsedHours !== undefined || (!createdIso && !dueIso)) return;
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 60_000);
    return () => window.clearInterval(timer);
  }, [elapsedHours, createdIso, dueIso]);

  const safeSla = Math.max(1, slaHours || 24);
  const isFinalized = status === 'Closed' || status === 'Resolved';

  let computedElapsed = elapsedHours;
  if (computedElapsed === undefined) {
    if (createdIso) {
      const start = new Date(createdIso).getTime();
      if (!Number.isNaN(start)) {
        computedElapsed = Math.max(0, (nowMs - start) / 3_600_000);
      }
    } else if (dueIso) {
      const due = new Date(dueIso).getTime();
      if (!Number.isNaN(due)) {
        const remaining = (due - nowMs) / 3_600_000;
        computedElapsed = Math.max(0, safeSla - remaining);
      }
    }
  }

  const finalElapsed = Math.max(0, computedElapsed ?? 0);
  const pct = Math.round((finalElapsed / safeSla) * 100);
  const clampedBar = Math.min(100, Math.max(0, pct));
  const remainingHours = Math.round((safeSla - finalElapsed) * 10) / 10;

  let tier = {
    label: 'On Track',
    text: 'text-emerald-800',
    bar: 'bg-emerald-600',
    pill: 'bg-emerald-50 border-emerald-200',
  };

  if (isFinalized) {
    tier = {
      label: status === 'Closed' ? 'Closed in SLA' : 'Resolved (Awaiting Citizen Confirmation)',
      text: 'text-emerald-800',
      bar: 'bg-emerald-600',
      pill: 'bg-emerald-50 border-emerald-200',
    };
  } else if (pct >= 100) {
    tier = {
      label: '100% Breached',
      text: 'text-red-800',
      bar: 'bg-red-600',
      pill: 'bg-red-50 border-red-200',
    };
  } else if (pct >= 80) {
    tier = {
      label: '80% Critical',
      text: 'text-[#C2410C]',
      bar: 'bg-[#C2410C]',
      pill: 'bg-orange-50 border-orange-200',
    };
  } else if (pct >= 50) {
    tier = {
      label: '50% Warning',
      text: 'text-amber-900',
      bar: 'bg-amber-600',
      pill: 'bg-amber-50 border-amber-200',
    };
  }

  const slaLabel = safeSla > 48 && safeSla % 24 === 0 ? `${safeSla / 24}d` : `${safeSla}h`;
  const remainingText = isFinalized
    ? `${slaLabel} SLA`
    : remainingHours >= 0
      ? `${formatDurationHours(remainingHours)} left / ${slaLabel}`
      : `${formatDurationHours(remainingHours)} overdue`;

  return (
    <div className={`space-y-1.5 ${className}`}>
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span
          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border font-semibold ${tier.text} ${tier.pill}`}
        >
          <ClockGovIcon className="w-3.5 h-3.5 shrink-0" />
          <span>{tier.label}</span>
        </span>
        <span className="font-semibold text-slate-700 tabular-nums">{remainingText}</span>
      </div>

      {!compact && (
        <div
          role="progressbar"
          aria-label={`SLA progress: ${tier.label}`}
          aria-valuenow={clampedBar}
          aria-valuemin={0}
          aria-valuemax={100}
          className="w-full h-2 rounded-full bg-slate-200 overflow-hidden"
        >
          <div
            className={`h-full rounded-full transition-all duration-300 ${tier.bar}`}
            style={{ width: `${clampedBar}%` }}
          />
        </div>
      )}
    </div>
  );
}
