import { Link } from 'react-router-dom';
import { motion, useReducedMotion } from 'motion/react';
import { AlertTriangleGovIcon, RefreshGovIcon } from '../icons/GovIcons';
import { CIVIC_SPRING } from '../../lib/motion';

export interface ErrorStateProps {
  title: string;
  description?: string;
  onRetry?: () => void;
  retryLabel?: string;
  backTo?: string;
  backLabel?: string;
  className?: string;
}

export default function ErrorState({
  title,
  description,
  onRetry,
  retryLabel = 'Try Again',
  backTo,
  backLabel = 'Go Back',
  className = '',
}: ErrorStateProps) {
  const prefersReduced = useReducedMotion();

  return (
    <motion.div
      role="alert"
      initial={prefersReduced ? false : { opacity: 0, y: 8, scale: 0.985 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={CIVIC_SPRING}
      className={`rounded-2xl border border-red-200 bg-red-50/70 p-6 sm:p-8 text-center space-y-4 ${className}`}
    >
      <div className="mx-auto w-12 h-12 rounded-2xl bg-white border border-red-200 text-red-700 flex items-center justify-center">
        <AlertTriangleGovIcon className="w-6 h-6" />
      </div>
      <div className="space-y-1 max-w-md mx-auto">
        <h3 className="text-base font-bold text-red-900">{title}</h3>
        {description && <p className="text-sm text-red-800 leading-relaxed">{description}</p>}
      </div>
      {(onRetry || backTo) && (
        <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#C2410C] hover:bg-[#9A3412] text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              <RefreshGovIcon className="w-4 h-4" />
              <span>{retryLabel}</span>
            </button>
          )}
          {backTo && (
            <Link
              to={backTo}
              className="min-h-[44px] inline-flex items-center px-5 py-2.5 rounded-xl bg-white border border-slate-300 hover:bg-slate-50 text-[#0B2545] text-sm font-semibold transition-colors"
            >
              {backLabel}
            </Link>
          )}
        </div>
      )}
    </motion.div>
  );
}
