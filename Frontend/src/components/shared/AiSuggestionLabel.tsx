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

  const dotColor =
    tone === 'warning'
      ? 'bg-amber-500'
      : tone === 'neutral'
        ? 'bg-slate-500'
        : 'bg-[#1D4ED8]';

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-xs font-semibold ${toneStyles} ${className}`}
    >
      <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${dotColor}`} aria-hidden="true" />
      <span>{text}</span>
      {detail && <span className="font-normal text-slate-600">• {detail}</span>}
    </span>
  );
}
