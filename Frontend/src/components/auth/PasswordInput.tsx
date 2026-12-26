import { forwardRef, useEffect, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';

interface PasswordInputProps {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  disabled?: boolean;
  error?: string | null;
  showLabel: string;
  hideLabel: string;
}

const PasswordInput = forwardRef<HTMLInputElement, PasswordInputProps>(
  function PasswordInput(
    {
      id,
      label,
      value,
      onChange,
      placeholder,
      disabled = false,
      error = null,
      showLabel,
      hideLabel,
    },
    ref
  ) {
    const [visible, setVisible] = useState(false);
    const [pendingSelection, setPendingSelection] = useState<[number, number] | null>(null);

    const handleToggle = () => {
      const el = document.getElementById(id) as HTMLInputElement | null;
      if (el && typeof el.selectionStart === 'number' && typeof el.selectionEnd === 'number') {
        setPendingSelection([el.selectionStart, el.selectionEnd]);
      }
      setVisible((v) => !v);
    };

    useEffect(() => {
      if (!pendingSelection) return;
      const el = document.getElementById(id) as HTMLInputElement | null;
      if (el) {
        el.focus();
        try {
          el.setSelectionRange(pendingSelection[0], pendingSelection[1]);
        } catch {
          // Ignore selection errors on unsupported types
        }
      }
      setPendingSelection(null);
    }, [visible, pendingSelection, id]);

    const errorId = `${id}-error`;

    return (
      <div className="space-y-1.5">
        <label htmlFor={id} className="block text-sm font-semibold text-[#0B2545]">
          {label}
        </label>
        <div className="relative">
          <input
            ref={ref}
            id={id}
            type={visible ? 'text' : 'password'}
            autoComplete="current-password"
            disabled={disabled}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? errorId : undefined}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder={placeholder}
            className={`w-full min-h-[46px] pl-3.5 pr-12 py-2.5 rounded-lg border text-sm sm:text-[15px] text-[#0B2545] placeholder:text-slate-500 transition-[border-color,box-shadow] duration-150 focus:outline-none ${
              error
                ? 'bg-white border-red-400 focus:border-red-500 focus:ring-2 focus:ring-red-200'
                : 'bg-white border-slate-300 shadow-[0_1px_2px_rgba(11,37,69,0.04)] focus:border-[#0B2545] focus:ring-2 focus:ring-[#0B2545]/15'
            } disabled:opacity-60 disabled:cursor-not-allowed`}
          />
          <button
            type="button"
            onClick={handleToggle}
            disabled={disabled}
            aria-label={visible ? hideLabel : showLabel}
            aria-pressed={visible}
            className="absolute right-1 top-1/2 -translate-y-1/2 min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-md text-[#0B2545]/70 hover:text-[#0B2545] hover:bg-slate-100 transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0B2545]/30 disabled:opacity-50 cursor-pointer"
          >
            {visible ? (
              <Eye className="w-[18px] h-[18px]" aria-hidden="true" />
            ) : (
              <EyeOff className="w-[18px] h-[18px]" aria-hidden="true" />
            )}
          </button>
        </div>
        {error && (
          <p id={errorId} role="alert" className="text-xs font-medium text-red-700">
            {error}
          </p>
        )}
      </div>
    );
  }
);

export default PasswordInput;
