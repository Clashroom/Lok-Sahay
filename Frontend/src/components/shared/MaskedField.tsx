import { useState } from 'react';
import { EyeIcon, EyeSlashIcon, LockClosedIcon } from '@heroicons/react/24/outline';

export interface MaskedFieldProps {
  label: string;
  value?: string | null;
  masked?: boolean;
  maskedText?: string;
  allowReveal?: boolean;
  onReveal?: () => void;
  monospace?: boolean;
  className?: string;
}

export default function MaskedField({
  label,
  value,
  masked = false,
  maskedText = 'Protected (Identity Hidden)',
  allowReveal = false,
  onReveal,
  monospace = false,
  className = '',
}: MaskedFieldProps) {
  const [revealed, setRevealed] = useState(false);

  const isHidden = masked && (!allowReveal || !revealed);
  const displayValue = isHidden ? maskedText : value || 'Not provided';

  const handleToggle = () => {
    const next = !revealed;
    setRevealed(next);
    if (next && onReveal) {
      onReveal();
    }
  };

  return (
    <div className={`space-y-1 ${className}`}>
      <p className="text-xs font-semibold text-slate-600">{label}</p>
      <div className="flex flex-wrap items-center gap-2">
        <span
          className={`inline-flex items-center gap-1.5 text-sm font-medium ${
            isHidden ? 'text-[#0B2545] bg-slate-100 px-2.5 py-1 rounded-lg border border-slate-200' : 'text-slate-900'
          } ${monospace ? 'font-mono tabular-nums' : ''}`}
        >
          {isHidden && <LockClosedIcon className="w-3.5 h-3.5 text-[#C2410C] shrink-0" aria-hidden="true" />}
          <span>{displayValue}</span>
        </span>

        {masked && allowReveal && value && (
          <button
            type="button"
            onClick={handleToggle}
            className="min-h-[44px] inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-[#0B2545] transition-colors cursor-pointer"
          >
            {revealed ? (
              <>
                <EyeSlashIcon className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Hide</span>
              </>
            ) : (
              <>
                <EyeIcon className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Reveal</span>
              </>
            )}
          </button>
        )}
      </div>
    </div>
  );
}
