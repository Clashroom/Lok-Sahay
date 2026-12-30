import type { FormEvent } from 'react';
import { MagnifyingGlassIcon } from '@heroicons/react/24/outline';
import { LoaderCircle } from 'lucide-react';
import type { CCIDLocaleStrings } from '../../config/ccidI18n';

export default function GrievanceLookup({
  value,
  onChange,
  onSubmit,
  loading,
  error,
  copy,
}: {
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  loading: boolean;
  error: string | null;
  copy: CCIDLocaleStrings['lookup'];
}) {
  const handleFormSubmit = (e: FormEvent) => {
    e.preventDefault();
    onSubmit();
  };

  return (
    <section className="rounded-xl bg-white border border-[#E2E8F0] p-5 sm:p-6 shadow-2xs space-y-4">
      <div className="space-y-1">
        <h2 className="font-heading text-lg font-bold text-[#0B2545]">{copy.title}</h2>
        <p className="text-xs sm:text-sm text-[#475569]">{copy.description}</p>
      </div>

      <form onSubmit={handleFormSubmit} noValidate className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1 min-w-0">
          <label htmlFor="ccid-grievance-id" className="sr-only">
            {copy.title}
          </label>
          <MagnifyingGlassIcon
            className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            id="ccid-grievance-id"
            type="text"
            value={value}
            onChange={(e) => onChange(e.target.value.toUpperCase())}
            placeholder={copy.placeholder}
            aria-invalid={Boolean(error)}
            className="w-full min-h-[44px] pl-10 pr-4 rounded-xl border border-slate-300 bg-slate-50 font-mono text-sm font-semibold text-[#0B2545] placeholder:font-mono placeholder:font-normal placeholder:text-slate-400 focus:bg-white focus:border-[#0B2545] focus:ring-2 focus:ring-[#0B2545]/15 focus:outline-none transition-colors"
          />
        </div>
        <button
          type="submit"
          disabled={loading}
          className="w-full sm:w-auto min-h-[44px] px-5 rounded-xl bg-[#0B2545] hover:bg-[#102E54] disabled:opacity-60 text-white text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          {loading && <LoaderCircle className="w-4 h-4 animate-spin" aria-hidden="true" />}
          <span>{copy.button}</span>
        </button>
      </form>

      {error && (
        <p role="alert" className="text-xs sm:text-sm font-semibold text-[#DC2626]">
          {error}
        </p>
      )}
    </section>
  );
}
