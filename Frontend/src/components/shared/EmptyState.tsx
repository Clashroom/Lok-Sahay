import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { motion, useReducedMotion } from 'motion/react';
import { DocumentGovIcon } from '../icons/GovIcons';
import { CIVIC_SPRING } from '../../lib/motion';

export interface EmptyStateProps {
  title: string;
  description?: string;
  icon?: ReactNode;
  actionLabel?: string;
  onAction?: () => void;
  actionTo?: string;
  className?: string;
}

export default function EmptyState({
  title,
  description,
  icon,
  actionLabel,
  onAction,
  actionTo,
  className = '',
}: EmptyStateProps) {
  const prefersReduced = useReducedMotion();

  return (
    <motion.div
      initial={prefersReduced ? false : { opacity: 0, y: 8, scale: 0.985 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={CIVIC_SPRING}
      className={`rounded-2xl border border-slate-200 bg-white p-8 text-center space-y-3 ${className}`}
    >
      <div className="mx-auto w-12 h-12 rounded-2xl bg-slate-100 text-[#0B2545] flex items-center justify-center">
        {icon ?? <DocumentGovIcon className="w-6 h-6" />}
      </div>
      <div className="space-y-1 max-w-md mx-auto">
        <h3 className="text-base font-bold text-[#0B2545]">{title}</h3>
        {description && <p className="text-sm text-slate-600 leading-relaxed">{description}</p>}
      </div>
      {actionLabel && actionTo && (
        <div className="pt-1">
          <Link
            to={actionTo}
            className="min-h-[44px] inline-flex items-center justify-center px-5 py-2.5 rounded-xl bg-[#0B2545] hover:bg-[#16355C] text-white text-sm font-semibold transition-colors"
          >
            {actionLabel}
          </Link>
        </div>
      )}
      {actionLabel && !actionTo && onAction && (
        <div className="pt-1">
          <button
            type="button"
            onClick={onAction}
            className="min-h-[44px] inline-flex items-center justify-center px-5 py-2.5 rounded-xl bg-[#0B2545] hover:bg-[#16355C] text-white text-sm font-semibold transition-colors cursor-pointer"
          >
            {actionLabel}
          </button>
        </div>
      )}
    </motion.div>
  );
}
