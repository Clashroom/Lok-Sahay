import { SparklesGovIcon } from '../icons/GovIcons';

export interface AiSuggestionLabelProps {
  text?: string;
  detail?: string;
  tone?: 'info' | 'warning' | 'neutral';
  className?: string;
}

export default function AiSuggestionLabel({
  text = 'AI Suggestion',
  detail,
  tone = 'info',
  className = '',
}: AiSuggestionLabelProps) {
  const toneStyles =
    tone === 'warning'
      ? 'bg-amber-50 border-amber-300 text-amber-950'
      : tone === 'neutral'
        ? 'bg-slate-100 border-slate-300 text-slate-800'
        : 'bg-blue-50 border-blue-200 text-[#0B2545]';

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-semibold ${toneStyles} ${className}`}
    >
      <SparklesGovIcon className="w-3.5 h-3.5 text-[#1D4ED8] shrink-0" />
      <span>{text}</span>
      {detail && <span className="font-normal text-slate-600">• {detail}</span>}
    </span>
  );
}
