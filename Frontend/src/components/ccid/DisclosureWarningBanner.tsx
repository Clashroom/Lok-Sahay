import { ShieldCheckIcon } from '@heroicons/react/24/outline';

export default function DisclosureWarningBanner({
  text,
  tone = 'saffron',
}: {
  text: string;
  tone?: 'saffron' | 'amber' | 'rose';
}) {
  const styles =
    tone === 'rose'
      ? 'bg-rose-50 border-rose-200 text-rose-900'
      : tone === 'amber'
        ? 'bg-amber-50 border-amber-200 text-amber-950'
        : 'bg-orange-50/70 border-orange-200 text-[#0B2545]';
  const iconStyle =
    tone === 'rose'
      ? 'text-[#DC2626]'
      : tone === 'amber'
        ? 'text-amber-700'
        : 'text-[#C2410C]';

  return (
    <div
      role="status"
      className={`rounded-xl border px-4 py-3 flex items-start gap-2.5 text-xs sm:text-sm leading-relaxed ${styles}`}
    >
      <ShieldCheckIcon className={`w-5 h-5 shrink-0 mt-0.5 ${iconStyle}`} aria-hidden="true" />
      <p className="font-medium">{text}</p>
    </div>
  );
}
