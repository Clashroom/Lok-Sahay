import { forwardRef, useRef } from 'react';
import { Pencil } from 'lucide-react';
import {
  AADHAAR_ENROLMENT_URL,
  formatAadhaarInput,
  maskAadhaarForDisplay,
} from './authTypes';

interface AadhaarInputProps {
  value: string;
  onChange: (formatted: string) => void;
  locked?: boolean;
  onEdit?: () => void;
  disabled?: boolean;
  error?: string | null;
  label: string;
  placeholder: string;
  noAadhaarPrompt: string;
  enrolLinkLabel: string;
  changeLabel: string;
  helperNote?: string;
}

const AadhaarInput = forwardRef<HTMLInputElement, AadhaarInputProps>(
  function AadhaarInput(
    {
      value,
      onChange,
      locked = false,
      onEdit,
      disabled = false,
      error = null,
      label,
      placeholder,
      noAadhaarPrompt,
      enrolLinkLabel,
      changeLabel,
      helperNote,
    },
    ref
  ) {
    const internalId = useRef('auth-citizen-aadhaar');
    const errorId = `${internalId.current}-error`;
    const noteId = `${internalId.current}-note`;

    return (
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <label
            htmlFor={internalId.current}
            className="block text-sm font-semibold text-[#0B2545]"
          >
            {label}
          </label>
          {locked && onEdit && (
            <button
              type="button"
              onClick={onEdit}
              disabled={disabled}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#C2410C] hover:text-[#9A3412] underline underline-offset-2 transition-colors duration-150 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            >
              <Pencil className="w-3 h-3" aria-hidden="true" />
              <span>{changeLabel}</span>
            </button>
          )}
        </div>

        <input
          ref={ref}
          id={internalId.current}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          maxLength={14}
          readOnly={locked}
          disabled={disabled}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? errorId : helperNote ? noteId : undefined}
          value={locked ? maskAadhaarForDisplay(value) : value}
          onChange={(e) => {
            if (locked) return;
            onChange(formatAadhaarInput(e.target.value));
          }}
          onPaste={(e) => {
            if (locked) return;
            e.preventDefault();
            const pasted = e.clipboardData.getData('text');
            onChange(formatAadhaarInput(pasted));
          }}
          placeholder={placeholder}
          className={`w-full min-h-[46px] px-3.5 py-2.5 rounded-lg border text-sm sm:text-[15px] tracking-wider font-mono text-[#0B2545] placeholder:font-sans placeholder:tracking-normal placeholder:text-slate-500 transition-[border-color,box-shadow,background-color] duration-150 focus:outline-none ${
            locked
              ? 'bg-slate-50 border-slate-200 text-slate-700 cursor-default'
              : error
                ? 'bg-white border-red-400 focus:border-red-500 focus:ring-2 focus:ring-red-200'
                : 'bg-white border-slate-300 shadow-[0_1px_2px_rgba(11,37,69,0.04)] focus:border-[#0B2545] focus:ring-2 focus:ring-[#0B2545]/15'
          } disabled:opacity-60 disabled:cursor-not-allowed`}
        />

        {error && (
          <p id={errorId} role="alert" className="text-xs font-medium text-red-700">
            {error}
          </p>
        )}

        {!locked && (
          <p className="text-xs text-slate-600 pt-0.5 leading-relaxed">
            {noAadhaarPrompt}{' '}
            <a
              href={AADHAAR_ENROLMENT_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-[#0B2545] hover:text-[#C2410C] underline underline-offset-2 transition-colors duration-150"
            >
              {enrolLinkLabel}
            </a>
          </p>
        )}

        {!locked && helperNote && (
          <p id={noteId} className="text-[11px] text-slate-500 leading-snug">
            {helperNote}
          </p>
        )}
      </div>
    );
  }
);

export default AadhaarInput;
