import { useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ChevronDown } from 'lucide-react';
import { AUTH_EASE } from './authTypes';

export interface DemoAccountOption {
  id: string;
  label: string;
  meta: string;
  onSelect: () => void;
}

interface DemoAccountsProps {
  title: string;
  options: DemoAccountOption[];
  disabled?: boolean;
}

/**
 * Secondary, collapsed-by-default demo account helper.
 * Strictly guarded to development builds so preview credentials cannot ship to production.
 */
export default function DemoAccounts({ title, options, disabled = false }: DemoAccountsProps) {
  const prefersReduced = useReducedMotion();
  const [expanded, setExpanded] = useState(false);

  if (!import.meta.env.DEV || options.length === 0) {
    return null;
  }

  return (
    <div className="rounded-xl border border-slate-200/80 bg-slate-50/70">
      <button
        type="button"
        disabled={disabled}
        aria-expanded={expanded}
        onClick={() => setExpanded((prev) => !prev)}
        className="w-full min-h-[38px] px-3 py-2 flex items-center justify-between gap-2 text-xs font-semibold text-slate-600 hover:text-[#0B2545] transition-colors duration-150 disabled:opacity-60 cursor-pointer"
      >
        <span>{title}</span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-slate-500 transition-transform duration-200 ${
            expanded ? 'rotate-180 text-[#C2410C]' : ''
          }`}
          aria-hidden="true"
        />
      </button>

      <AnimatePresence initial={false}>
        {expanded && (
          <motion.div
            key="demo-accounts-panel"
            initial={prefersReduced ? false : { opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={prefersReduced ? undefined : { opacity: 0, height: 0 }}
            transition={{ duration: 0.2, ease: AUTH_EASE }}
            className="overflow-hidden border-t border-slate-200/70"
          >
            <div className="p-2.5 flex flex-col gap-1.5">
              {options.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  disabled={disabled}
                  onClick={opt.onSelect}
                  className="w-full min-h-[36px] px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:border-[#C2410C]/50 hover:bg-orange-50/40 text-left flex items-center justify-between gap-2 transition-colors duration-150 disabled:opacity-60 cursor-pointer"
                >
                  <span className="font-mono text-xs font-semibold text-[#0B2545] truncate">
                    {opt.label}
                  </span>
                  <span className="text-[11px] font-medium text-slate-500 shrink-0">
                    {opt.meta}
                  </span>
                </button>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
