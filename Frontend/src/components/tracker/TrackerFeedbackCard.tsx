import { useState, type FormEvent } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { CIVIC_EASE } from '../../lib/motion';
import type { Language } from '../../context/AppContext';
import type { HistoryCaseRow } from '../../types/domain';
import { getLocalizedTime } from '../../services/grievanceStore';
import { AlertTriangleGovIcon, CheckCircleGovIcon, ClockGovIcon } from '../icons/GovIcons';
import type { TrackerExtendedStrings } from './trackerI18n';

export interface TrackerFeedbackCardProps {
  record: HistoryCaseRow;
  language: Language;
  extra: TrackerExtendedStrings;
  onSubmitFeedback: (score: number, comment: string) => boolean;
}

function getRatingSentiment(score: number, labels: [string, string, string, string]): {
  text: string;
  pillClass: string;
} {
  if (score <= 3) {
    return { text: labels[0], pillClass: 'bg-rose-50 text-rose-900 border-rose-300' };
  }
  if (score <= 6) {
    return { text: labels[1], pillClass: 'bg-amber-50 text-amber-900 border-amber-300' };
  }
  if (score <= 8) {
    return { text: labels[2], pillClass: 'bg-blue-50 text-[#0B2545] border-blue-300' };
  }
  return { text: labels[3], pillClass: 'bg-emerald-50 text-emerald-900 border-emerald-300' };
}

/**
 * Citizen Feedback section matching the skeleton:
 * - Unlocked strictly when the grievance reaches Resolved (or Closed)
 * - Smooth 1-10 interactive review slider with dynamic rating pill & step markers
 * - Optional feedback comment + accessible submit button + persisted feedback state
 */
export default function TrackerFeedbackCard({
  record,
  language,
  extra,
  onSubmitFeedback,
}: TrackerFeedbackCardProps) {
  const prefersReduced = useReducedMotion();
  const [score, setScore] = useState<number>(record.rating_feedback?.score ?? 8);
  const [comment, setComment] = useState<string>(record.rating_feedback?.comment ?? '');
  const [submitting, setSubmitting] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  const isEligible = record.status === 'Resolved' || record.status === 'Closed';
  const existingRating = record.rating_feedback;
  const sentiment = getRatingSentiment(score, extra.feedbackRatingLabels);
  const sliderPct = ((score - 1) / 9) * 100;

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!isEligible || submitting) return;
    setSubmitting(true);
    setStatusMsg(null);

    window.setTimeout(() => {
      const ok = onSubmitFeedback(score, comment);
      setSubmitting(false);
      if (ok) {
        setStatusMsg({ type: 'success', text: extra.feedbackSuccessMsg });
      } else {
        setStatusMsg({ type: 'error', text: extra.feedbackErrorMsg });
      }
    }, 180);
  };

  return (
    <motion.section
      aria-labelledby="tracker-feedback-heading"
      initial={prefersReduced ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, ease: CIVIC_EASE }}
      className="bg-white rounded-2xl border border-slate-300 shadow-xs p-5 sm:p-6 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2
          id="tracker-feedback-heading"
          className="text-lg sm:text-xl font-bold text-[#0B2545] tracking-tight"
        >
          {extra.feedbackHeading}
        </h2>
        {isEligible && (
          <span
            className={`px-3 py-1 rounded-full text-xs font-bold border transition-colors duration-200 ${sentiment.pillClass}`}
          >
            <span className="font-mono tabular-nums">{score}/10</span> • {sentiment.text}
          </span>
        )}
      </div>

      {!isEligible ? (
        <div className="rounded-xl border border-slate-300 bg-slate-50/80 p-4 flex items-start gap-3">
          <ClockGovIcon className="w-5 h-5 text-[#0B2545] shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            <p className="text-sm font-bold text-[#0B2545]">{extra.feedbackLockedTitle}</p>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              {extra.feedbackLockedDesc}
            </p>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          {existingRating && (
            <div
              role="status"
              className="rounded-xl border border-emerald-200 bg-emerald-50/80 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm text-emerald-950"
            >
              <span className="inline-flex items-center gap-2 font-bold">
                <CheckCircleGovIcon className="w-4 h-4 text-emerald-700 shrink-0" />
                <span>
                  {extra.feedbackRecordedTitle}:{' '}
                  <span className="font-mono tabular-nums">{existingRating.score}/10</span>
                </span>
              </span>
              <span className="text-xs font-mono tabular-nums text-emerald-900">
                {getLocalizedTime(existingRating.timestamp, language)}
              </span>
            </div>
          )}

          {/* Smooth 1-10 Interactive Slider + Submit Row */}
          <div className="flex flex-col md:flex-row md:items-center gap-4">
            <div className="flex-1 rounded-2xl border border-slate-300 bg-slate-50/70 px-4 py-3.5 space-y-2.5">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
                <label htmlFor="citizen-feedback-slider">{extra.feedbackSliderLabel}</label>
                <span className="font-mono font-bold tabular-nums text-[#0B2545]">{score} / 10</span>
              </div>

              <div className="relative flex items-center">
                <input
                  id="citizen-feedback-slider"
                  type="range"
                  min={1}
                  max={10}
                  step={1}
                  value={score}
                  onChange={(e) => {
                    setScore(Number(e.target.value));
                    if (statusMsg) setStatusMsg(null);
                  }}
                  style={{
                    background: `linear-gradient(to right, #0B2545 0%, #C2410C ${sliderPct}%, #E2E8F0 ${sliderPct}%, #E2E8F0 100%)`,
                  }}
                  className="w-full h-2.5 rounded-full appearance-none cursor-pointer accent-[#C2410C] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C2410C]"
                />
              </div>

              <div
                aria-hidden="true"
                className="flex justify-between text-[11px] font-mono tabular-nums text-slate-500 px-0.5"
              >
                {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((tick) => (
                  <span
                    key={tick}
                    className={
                      tick === score ? 'font-bold text-[#C2410C]' : 'text-slate-500'
                    }
                  >
                    {tick}
                  </span>
                ))}
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full md:w-auto min-h-[46px] px-6 py-2.5 rounded-xl bg-[#0B2545] hover:bg-[#C2410C] active:scale-[0.98] disabled:opacity-60 text-white text-sm font-bold transition-[background-color,transform] duration-[260ms] ease-in-out shadow-xs shrink-0 cursor-pointer"
            >
              {submitting ? extra.feedbackSubmittingBtn : extra.feedbackSubmitBtn}
            </button>
          </div>

          <div>
            <label htmlFor="citizen-feedback-note" className="sr-only">
              {extra.feedbackCommentLabel}
            </label>
            <input
              id="citizen-feedback-note"
              type="text"
              value={comment}
              onChange={(e) => {
                setComment(e.target.value);
                if (statusMsg) setStatusMsg(null);
              }}
              placeholder={extra.feedbackCommentPlaceholder}
              className="w-full min-h-[42px] px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs sm:text-sm text-slate-900 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[#0B2545]"
            />
          </div>

          {statusMsg && (
            <div
              role="status"
              className={`rounded-xl border px-3.5 py-2.5 flex items-center gap-2 text-xs sm:text-sm font-semibold ${
                statusMsg.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-rose-50 border-rose-200 text-rose-900'
              }`}
            >
              {statusMsg.type === 'success' ? (
                <CheckCircleGovIcon className="w-4 h-4 text-emerald-700 shrink-0" />
              ) : (
                <AlertTriangleGovIcon className="w-4 h-4 text-rose-700 shrink-0" />
              )}
              <span>{statusMsg.text}</span>
            </div>
          )}
        </form>
      )}
    </motion.section>
  );
}
