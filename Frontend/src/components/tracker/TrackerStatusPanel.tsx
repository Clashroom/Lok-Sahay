import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { XCircleIcon } from '@heroicons/react/24/outline';
import { motion, useReducedMotion } from 'motion/react';
import { CIVIC_EASE } from '../../lib/motion';
import type { Language } from '../../context/AppContext';
import type { HistoryCaseRow } from '../../types/domain';
import { getLocalizedTime } from '../../services/grievanceStore';
import StatusBadge from '../shared/StatusBadge';
import {
  AlertTriangleGovIcon,
  CheckCircleGovIcon,
  ClockGovIcon,
  PencilEditGovIcon,
  PhoneCallGovIcon,
  RefreshGovIcon,
  SearchGovIcon,
} from '../icons/GovIcons';
import {
  formatRemainingText,
  type TrackerCaseMetrics,
  type TrackerExtendedStrings,
} from './trackerI18n';

export interface TrackerStatusPanelProps {
  searchInput: string;
  onSearchInputChange: (value: string) => void;
  onSearchSubmit: (e: FormEvent<HTMLFormElement>) => void;
  onSelectChip: (ticketId: string) => void;
  onResetToSample: () => void;
  quickChips: HistoryCaseRow[];
  activeRecord: HistoryCaseRow | null;
  emptySubmitted: boolean;
  notFoundQuery: string | null;
  isLoading: boolean;
  localizedStatus: string;
  metrics: TrackerCaseMetrics | null;
  language: Language;
  extra: TrackerExtendedStrings;
  getLocalizedStatus: (status: HistoryCaseRow['status']) => string;
  onConfirmClosure: () => void;
  onReopenTicket: (reason: string) => void;
  labels: {
    searchBtn: string;
    searchPlaceholder: string;
    emptySearchError: string;
    notFoundTitle: string;
    notFoundDesc: string;
    resetSearchBtn: string;
    fileNewBtn: string;
    recentTicketsLabel: string;
  };
}

/**
 * Right-column primary card matching the skeleton:
 * - Grievance Tracker search form & recent ticket pills
 * - Grievance Status card (left) + Compact Action Panel (right) with resolution status,
 *   rule-gated Confirm Resolved / Reopen Ticket actions, and Contact Us link.
 */
export default function TrackerStatusPanel({
  searchInput,
  onSearchInputChange,
  onSearchSubmit,
  onSelectChip,
  onResetToSample,
  quickChips,
  activeRecord,
  emptySubmitted,
  notFoundQuery,
  isLoading,
  localizedStatus,
  metrics,
  language,
  extra,
  getLocalizedStatus,
  onConfirmClosure,
  onReopenTicket,
  labels,
}: TrackerStatusPanelProps) {
  const prefersReduced = useReducedMotion();
  const [reopenMode, setReopenMode] = useState(false);
  const [reopenReason, setReopenReason] = useState('');

  const canModifyClosure = activeRecord?.status === 'Resolved';

  const handleConfirmReopen = () => {
    onReopenTicket(reopenReason);
    setReopenReason('');
    setReopenMode(false);
  };

  return (
    <section
      aria-labelledby="grievance-tracker-heading"
      className="bg-white rounded-2xl border border-slate-300 shadow-xs p-5 sm:p-6 space-y-5"
    >
      {/* Search Bar Section */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2
            id="grievance-tracker-heading"
            className="text-xl sm:text-2xl font-bold text-[#0B2545] tracking-tight"
          >
            {extra.trackerHeading}
          </h2>
          {isLoading && (
            <span
              role="status"
              aria-live="polite"
              className="inline-flex items-center gap-2 text-xs font-semibold text-[#C2410C]"
            >
              <span className="w-3.5 h-3.5 rounded-full border-2 border-[#C2410C] border-t-transparent animate-spin" />
              <span>{extra.loadingText}</span>
            </span>
          )}
        </div>

        <form
          onSubmit={onSearchSubmit}
          noValidate
          className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3"
        >
          <div className="relative flex-1 min-w-0">
            <label htmlFor="ticket-search-input" className="sr-only">
              {extra.searchInputLabel}
            </label>
            <SearchGovIcon className="w-4 h-4 text-slate-600 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id="ticket-search-input"
              type="text"
              value={searchInput}
              onChange={(e) => onSearchInputChange(e.target.value)}
              placeholder={labels.searchPlaceholder}
              aria-invalid={Boolean(emptySubmitted || notFoundQuery)}
              className={`w-full min-h-[44px] pl-10 pr-4 py-2.5 bg-slate-50 border rounded-xl text-sm font-mono font-bold tabular-nums text-slate-900 placeholder:text-slate-500 focus:outline-none focus:ring-2 transition-colors ${
                emptySubmitted
                  ? 'border-rose-500 focus:ring-rose-500/30 bg-rose-50/30'
                  : 'border-slate-300 focus:ring-[#0B2545]'
              }`}
            />
          </div>

          <button
            type="submit"
            disabled={isLoading}
            className="w-full sm:w-auto min-h-[44px] px-6 py-2.5 rounded-xl bg-[#0B2545] hover:bg-[#C2410C] active:scale-[0.98] disabled:opacity-60 text-white text-sm font-bold transition-[background-color,transform] duration-[260ms] ease-in-out shadow-xs shrink-0 cursor-pointer"
          >
            {labels.searchBtn}
          </button>
        </form>

        {emptySubmitted && (
          <div
            role="alert"
            className="flex items-start gap-2.5 p-3.5 rounded-xl bg-rose-50 border border-rose-300 text-rose-900 text-xs sm:text-sm font-medium"
          >
            <AlertTriangleGovIcon className="w-4 h-4 text-rose-700 shrink-0 mt-0.5" />
            <span>{labels.emptySearchError}</span>
          </div>
        )}

        {quickChips.length > 0 && (
          <div className="flex items-center gap-1.5 pt-0.5 overflow-x-auto pb-0.5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 whitespace-nowrap shrink-0">
              Demo Cases:
            </span>
            {quickChips.map((item) => {
              const isSelected = activeRecord?.grievance_id === item.grievance_id;
              return (
                <button
                  key={item.grievance_id}
                  type="button"
                  onClick={() => onSelectChip(item.grievance_id)}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] font-mono font-semibold tabular-nums border whitespace-nowrap shrink-0 transition-colors duration-200 cursor-pointer ${
                    isSelected
                      ? 'bg-[#0B2545] text-white border-[#0B2545]'
                      : 'bg-slate-50 text-slate-700 border-slate-300 hover:border-[#C2410C] hover:text-[#0B2545]'
                  }`}
                >
                  <span>{item.grievance_id}</span>
                  <span
                    className={`text-[10px] font-sans font-semibold px-1 py-0 rounded ${
                      isSelected ? 'bg-white/20 text-white' : 'bg-slate-200/80 text-slate-600'
                    }`}
                  >
                    {getLocalizedStatus(item.status)}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Empty / Not-Found Error State */}
      {!activeRecord && !isLoading && (
        <div
          role="alert"
          className="border-t border-slate-300 pt-6 text-center space-y-4"
        >
          <div className="mx-auto w-12 h-12 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 flex items-center justify-center">
            <XCircleIcon className="w-6 h-6" />
          </div>

          <div className="space-y-1.5 max-w-md mx-auto">
            <h3 className="text-lg sm:text-xl font-extrabold text-[#0B2545]">
              {labels.notFoundTitle}
            </h3>
            {notFoundQuery && (
              <p className="inline-block px-3 py-1 rounded-lg bg-slate-100 border border-slate-300 font-mono text-xs font-bold tabular-nums text-slate-800">
                {notFoundQuery}
              </p>
            )}
            <p className="text-sm text-slate-600 leading-relaxed">
              {emptySubmitted ? labels.emptySearchError : labels.notFoundDesc}
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-1">
            <button
              type="button"
              onClick={onResetToSample}
              className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#0B2545] hover:bg-[#16355C] text-white text-sm font-bold transition-colors cursor-pointer"
            >
              <RefreshGovIcon className="w-4 h-4 shrink-0" />
              <span>{labels.resetSearchBtn}</span>
            </button>
            <Link
              to="/intake"
              className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#C2410C] hover:bg-[#9A3412] text-white text-sm font-bold transition-colors"
            >
              <PencilEditGovIcon className="w-4 h-4 shrink-0" />
              <span>{labels.fileNewBtn.replace(/^\+\s*/, '')}</span>
            </Link>
          </div>
        </div>
      )}

      {/* Status Summary + Right Action Panel (matches Skeleton B) */}
      {activeRecord && metrics && (
        <motion.div
          key={`${activeRecord.grievance_id}-${activeRecord.status}`}
          initial={prefersReduced ? false : { opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25, ease: CIVIC_EASE }}
          className="border-t border-slate-300 pt-5 grid grid-cols-1 md:grid-cols-12 gap-5 items-stretch"
        >
          {/* Left Status Readout */}
          <div className="md:col-span-8 flex flex-col justify-between gap-4">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-600">
                  {extra.yourGrievanceIsLabel}
                </span>
                <StatusBadge status={activeRecord.status} label={localizedStatus} size="md" />
              </div>

              <h3 className="text-lg sm:text-xl font-bold text-[#0B2545] leading-snug">
                {activeRecord.category} — {activeRecord.subcategory}
              </h3>

              {activeRecord.resolution_text && (
                <p className="text-xs sm:text-sm text-slate-700 leading-relaxed bg-slate-50 border border-slate-300 rounded-xl px-3.5 py-2.5">
                  {activeRecord.resolution_text}
                </p>
              )}
            </div>

            {/* Verified Factual Stats Row */}
            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <div className="rounded-xl bg-slate-50/90 border border-slate-300 px-3 py-2">
                <span className="text-[11px] font-semibold text-slate-600 block">
                  {extra.statsIdLabel}
                </span>
                <span className="text-xs sm:text-[13px] font-mono font-bold tabular-nums text-[#0B2545] break-all">
                  {activeRecord.grievance_id}
                </span>
              </div>

              <div className="rounded-xl bg-slate-50/90 border border-slate-300 px-3 py-2">
                <span className="text-[11px] font-semibold text-slate-600 block">
                  {extra.statsRemainingLabel}
                </span>
                <span className="text-xs sm:text-[13px] font-mono font-bold tabular-nums text-slate-900">
                  {formatRemainingText(activeRecord.status, metrics.daysRemaining, extra)}
                </span>
              </div>

              <div className="rounded-xl bg-slate-50/90 border border-slate-300 px-3 py-2">
                <span className="text-[11px] font-semibold text-slate-600 block">
                  {extra.statsUpdatesLabel}
                </span>
                <span className="text-xs sm:text-[13px] font-mono font-bold tabular-nums text-slate-900">
                  {metrics.completedUpdates}/{metrics.totalUpdates}
                </span>
              </div>

              <div className="rounded-xl bg-slate-50/90 border border-slate-300 px-3 py-2">
                <span className="text-[11px] font-semibold text-slate-600 block">
                  {extra.lastUpdatedLabel}
                </span>
                <span className="text-xs sm:text-[13px] font-mono font-bold tabular-nums text-slate-900">
                  {getLocalizedTime(metrics.lastUpdatedRaw, language)}
                </span>
              </div>
            </div>
          </div>

          {/* Right Compact Action Panel */}
          <div className="md:col-span-4 rounded-2xl border border-slate-300 bg-slate-50/80 p-4 flex flex-col justify-between gap-3">
            <div className="space-y-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600 block">
                {extra.resolutionStatusTitle}
              </span>
              <div className="flex items-center gap-2 text-sm font-bold text-[#0B2545]">
                <ClockGovIcon className="w-4 h-4 text-[#C2410C] shrink-0" />
                <span>{localizedStatus}</span>
              </div>
            </div>

            <div className="space-y-2">
              {canModifyClosure && !reopenMode && (
                <>
                  <button
                    type="button"
                    onClick={onConfirmClosure}
                    className="w-full min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 active:scale-[0.98] text-white text-xs font-bold transition-[background-color,transform] duration-200 cursor-pointer"
                  >
                    <CheckCircleGovIcon className="w-4 h-4 shrink-0" />
                    <span>{extra.confirmResolvedBtn}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setReopenMode(true)}
                    className="w-full min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-rose-50 border border-rose-300 text-rose-800 text-xs font-bold transition-colors duration-200 cursor-pointer"
                  >
                    <RefreshGovIcon className="w-4 h-4 shrink-0" />
                    <span>{extra.reopenTicketBtn}</span>
                  </button>
                </>
              )}

              {canModifyClosure && reopenMode && (
                <div className="space-y-2 pt-1">
                  <label htmlFor="tracker-reopen-reason" className="sr-only">
                    {extra.reopenReasonPlaceholder}
                  </label>
                  <textarea
                    id="tracker-reopen-reason"
                    rows={2}
                    value={reopenReason}
                    onChange={(e) => setReopenReason(e.target.value)}
                    placeholder={extra.reopenReasonPlaceholder}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-rose-300 bg-white text-xs text-slate-900 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-rose-500/30"
                  />
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleConfirmReopen}
                      className="flex-1 min-h-[44px] px-2.5 py-1.5 rounded-lg bg-rose-700 hover:bg-rose-800 text-white text-xs font-bold transition-colors cursor-pointer"
                    >
                      {extra.submitReopenBtn}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setReopenMode(false);
                        setReopenReason('');
                      }}
                      className="min-h-[44px] px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 text-slate-700 text-xs font-semibold hover:bg-slate-100 cursor-pointer"
                    >
                      {extra.cancelReopenBtn}
                    </button>
                  </div>
                </div>
              )}

              {!canModifyClosure && (
                <p className="text-[11px] text-slate-600 leading-relaxed bg-white/80 border border-slate-300 rounded-xl px-2.5 py-2">
                  {extra.reopenEligibilityHint}
                </p>
              )}

              <Link
                to="/#contact"
                className="w-full min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#0B2545]/20 bg-white hover:border-[#C2410C] hover:text-[#C2410C] text-[#0B2545] text-xs font-bold underline-offset-2 transition-[border-color,color] duration-[260ms] ease-in-out"
              >
                <PhoneCallGovIcon className="w-3.5 h-3.5 shrink-0" />
                <span>{extra.contactUsLink}</span>
              </Link>
            </div>
          </div>
        </motion.div>
      )}
    </section>
  );
}
