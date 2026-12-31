import { CloudRain } from 'lucide-react';
import type { SlaRiskAssessment } from '../../types/domain';

export default function RainOutlook({ risk, compact = false }: {
  risk?: SlaRiskAssessment | null; compact?: boolean;
}) {
  if (!risk || risk.rain === undefined) return null;
  const rain = risk.rain;
  if (!rain) return <p className="mt-1 text-xs text-slate-600">Forecast unavailable · Standard SLA scoring</p>;
  return (
    <div className={`mt-2 rounded-lg border px-2 py-1.5 text-xs leading-relaxed ${rain.urgent
      ? 'border-orange-300 bg-orange-50 text-orange-950'
      : 'border-sky-100 bg-sky-50 text-sky-950'}`}>
      <div className="flex items-center gap-1 font-bold">
        <CloudRain size={15} aria-hidden="true" />
        {rain.urgent ? 'Flood risk' : 'Rain outlook'}
      </div>
      {rain.urgent && compact && <p className="font-bold">SLA {risk.band} · {risk.score} pts</p>}
      <p>{rain.totalMm} mm / 6 h{!compact && ` · Peak ${rain.peakMm} mm/h`}</p>
      <a className="underline" href="https://open-meteo.com/" target="_blank" rel="noreferrer"
        onClick={event => event.stopPropagation()}>Open-Meteo</a> · Taluka forecast
    </div>
  );
}
