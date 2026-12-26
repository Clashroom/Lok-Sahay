import { useEffect, useRef } from 'react';
import { Loader2, RefreshCw } from 'lucide-react';
import { normalizeOtpDigits } from './authTypes';

interface OTPVerificationFormProps {
  otp: string;
  onChange: (digits: string) => void;
  cooldownSeconds: number;
  isResending: boolean;
  disabled?: boolean;
  error?: string | null;
  onResend: () => void;
  label: string;
  placeholder: string;
  deliveryMessage: string;
  resendLabel: string;
  resendCooldownLabel: (seconds: number) => string;
}

export default function OTPVerificationForm({
  otp,
  onChange,
  cooldownSeconds,
  isResending,
  disabled = false,
  error = null,
  onResend,
  label,
  placeholder,
  deliveryMessage,
  resendLabel,
  resendCooldownLabel,
}: OTPVerificationFormProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 80);
    return () => window.clearTimeout(timer);
  }, []);

  const inputId = 'auth-citizen-otp';
  const errorId = `${inputId}-error`;
  const hintId = `${inputId}-hint`;
  const canResend = cooldownSeconds === 0 && !isResending && !disabled;

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={inputId} className="block text-sm font-semibold text-[#0B2545]">
          {label}
        </label>
        <button
          type="button"
          onClick={onResend}
          disabled={!canResend}
          className="inline-flex items-center gap-1 text-xs font-semibold text-[#0B2545] hover:text-[#C2410C] disabled:text-slate-400 disabled:cursor-not-allowed transition-colors duration-150 cursor-pointer"
        >
          {isResending ? (
            <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" />
          ) : (
            <RefreshCw className="w-3 h-3" aria-hidden="true" />
          )}
          <span>
            {cooldownSeconds > 0 ? resendCooldownLabel(cooldownSeconds) : resendLabel}
          </span>
        </button>
      </div>

      <input
        ref={inputRef}
        id={inputId}
        type="text"
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={6}
        disabled={disabled}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? errorId : hintId}
        value={otp}
        onChange={(e) => onChange(normalizeOtpDigits(e.target.value))}
        onPaste={(e) => {
          e.preventDefault();
          onChange(normalizeOtpDigits(e.clipboardData.getData('text')));
        }}
        placeholder={placeholder}
        className={`w-full min-h-[46px] px-3.5 py-2.5 rounded-lg border text-sm sm:text-[15px] tracking-[0.28em] font-mono text-[#0B2545] placeholder:font-sans placeholder:tracking-normal placeholder:text-slate-500 transition-[border-color,box-shadow] duration-150 focus:outline-none ${
          error
            ? 'bg-white border-red-400 focus:border-red-500 focus:ring-2 focus:ring-red-200'
            : 'bg-white border-slate-300 shadow-[0_1px_2px_rgba(11,37,69,0.04)] focus:border-[#0B2545] focus:ring-2 focus:ring-[#0B2545]/15'
        } disabled:opacity-60 disabled:cursor-not-allowed`}
      />

      {error ? (
        <p id={errorId} role="alert" className="text-xs font-medium text-red-700">
          {error}
        </p>
      ) : (
        <p id={hintId} className="text-xs text-emerald-700 font-medium">
          {deliveryMessage}
        </p>
      )}
    </div>
  );
}
