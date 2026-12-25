import { useEffect, useState } from 'react';
import { AnimatedMeterBar } from './CivicMotion';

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

const minuteSubscribers = new Set<(now: number) => void>();
let minuteTimerId: number | null = null;

function subscribeMinuteTick(listener: (now: number) => void): () => void {
  minuteSubscribers.add(listener);
  if (minuteTimerId === null && typeof window !== 'undefined') {
    minuteTimerId = window.setInterval(() => {
      const now = Date.now();
      minuteSubscribers.forEach((cb) => cb(now));
    }, 60_000);
  }
  return () => {
    minuteSubscribers.delete(listener);
    if (minuteSubscribers.size === 0 && minuteTimerId !== null && typeof window !== 'undefined') {
      window.clearInterval(minuteTimerId);
      minuteTimerId = null;
    }
  };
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
    return subscribeMinuteTick(setNowMs);
  }, [elapsedHours, createdIso, dueIso]);

  const safeSla = Number.isFinite(slaHours) && slaHours > 0 ? slaHours : 24;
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

  const finalElapsed =
    computedElapsed !== undefined && Number.isFinite(computedElapsed)
      ? Math.max(0, computedElapsed)
      : 0;
  const pct = Math.round((finalElapsed / safeSla) * 100);
  const clampedBar = Math.min(100, Math.max(0, pct));
  const remainingHours = Math.round((safeSla - finalElapsed) * 10) / 10;

  let tier = {
    label: 'On Track',
    text: 'text-emerald-800',
    bar: 'bg-emerald-600',
    dot: 'bg-emerald-600',
  };

  if (isFinalized) {
    tier = {
      label: status === 'Closed' ? 'Closed in SLA' : 'Resolved (Awaiting Citizen Confirmation)',
      text: 'text-emerald-800',
      bar: 'bg-emerald-600',
      dot: 'bg-emerald-600',
    };
  } else if (pct >= 100) {
    tier = {
      label: '100% Breached',
      text: 'text-red-800',
      bar: 'bg-red-600',
      dot: 'bg-red-600',
    };
  } else if (pct >= 80) {
    tier = {
      label: '80% Critical',
      text: 'text-[#9A3412]',
      bar: 'bg-[#C2410C]',
      dot: 'bg-[#C2410C]',
    };
  } else if (pct >= 50) {
    tier = {
      label: '50% Warning',
      text: 'text-amber-900',
      bar: 'bg-amber-600',
      dot: 'bg-amber-600',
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
        <span className={`inline-flex items-center gap-1.5 font-semibold ${tier.text}`}>
          <span className={`w-2 h-2 rounded-full shrink-0 ${tier.dot}`} aria-hidden="true" />
          <span>{tier.label}</span>
        </span>
        <span className="font-mono font-semibold text-slate-700 tabular-nums">{remainingText}</span>
      </div>

      {!compact && (
        <div
          role="progressbar"
          aria-label={`SLA progress: ${tier.label}`}
          aria-valuenow={clampedBar}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <AnimatedMeterBar
            percent={clampedBar}
            barClassName={tier.bar}
            trackClassName="bg-slate-200"
            heightClassName="h-2"
          />
        </div>
      )}
    </div>
  );
}
