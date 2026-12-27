import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ENABLE_BACKEND_API } from '../../config/siteConfig';
import { transcribeRecording } from '../../services/asr';
import { Keyboard, Mic, LoaderCircle } from 'lucide-react';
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
  onSubmitFeedback: (score: number, comment: string) => Promise<boolean>;
}

function getRatingSentiment(score: number, labels: [string, string, string, string]): {
  text: string;
  textClass: string;
} {
  if (score <= 3) {
    return { text: labels[0], textClass: 'text-rose-700' };
  }
  if (score <= 6) {
    return { text: labels[1], textClass: 'text-amber-700' };
  }
  if (score <= 8) {
    return { text: labels[2], textClass: 'text-[#0B2545]' };
  }
  return { text: labels[3], textClass: 'text-emerald-700' };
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
  const [isListening, setIsListening] = useState(false);
  const noteInputRef = useRef<HTMLInputElement | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const requestRef = useRef<AbortController | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => () => {
    requestRef.current?.abort();
    const recorder = recorderRef.current;
    if (recorder) {
      recorder.onstop = null;
      recorder.stream.getTracks().forEach(track => track.stop());
    }
  }, []);

  const stopVoiceInput = () => {
    const recorder = recorderRef.current;
    if (recorder && recorder.state !== 'inactive') recorder.stop();
  };

  const handleToggleMic = async () => {
    if (isListening) {
      stopVoiceInput();
      return;
    }
    const controller = new AbortController();
    requestRef.current = controller;
    setStatusMsg(null);
    setBusy(true);
    let stream: MediaStream | undefined;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (controller.signal.aborted) {
        stream.getTracks().forEach(track => track.stop());
        return;
      }
      const recorder = new MediaRecorder(stream);
      recorderRef.current = recorder;
      const chunks: Blob[] = [];
      recorder.ondataavailable = ({ data }) => { if (data.size) chunks.push(data); };
      recorder.onstop = async () => {
        recorder.stream.getTracks().forEach(track => track.stop());
        recorderRef.current = null;
        setIsListening(false);
        setBusy(true);
        try {
          const blob = new Blob(chunks, { type: recorder.mimeType });
          const result = await transcribeRecording(blob, language, {
            privateAudio: true, signal: controller.signal,
          });
          setComment(prev => [prev.trim(), result.text.trim()].filter(Boolean).join(' '));
        } catch (error) {
          if (!controller.signal.aborted) {
            setStatusMsg({ type: 'error', text: error instanceof Error ? error.message : 'Dictation failed.' });
          }
        } finally {
          setBusy(false);
        }
      };
      recorder.start();
      setIsListening(true);
    } catch {
      stream?.getTracks().forEach(track => track.stop());
      setStatusMsg({ type: 'error', text: 'Microphone unavailable. Please type your feedback.' });
      noteInputRef.current?.focus();
    } finally {
      setBusy(false);
    }
  };

  const handleFocusKeyboard = () => {
    if (isListening) {
      stopVoiceInput();
    }
    const input = noteInputRef.current;
    if (input) {
      input.focus();
      const len = input.value.length;
      input.setSelectionRange(len, len);
    }
  };

  const isEligible = record.status === 'Resolved' || record.status === 'Closed';
  const existingRating = record.rating_feedback;
  const sentiment = getRatingSentiment(score, extra.feedbackRatingLabels);
  const sliderPct = ((score - 1) / 9) * 100;

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!isEligible || submitting || isListening || busy) return;
    setSubmitting(true);
    setStatusMsg(null);

    window.setTimeout(async () => {
      const ok = await onSubmitFeedback(score, comment);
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
            className={`text-xs font-bold transition-colors duration-200 ${sentiment.textClass}`}
          >
            <span className="font-mono tabular-nums">{score}/10</span> • {sentiment.text}
          </span>
        )}
      </div>

      {!isEligible ? (
        <div className="pt-1 flex items-start gap-3">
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
              className="border-l-2 border-emerald-600 pl-3 py-1 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm text-emerald-900"
            >
              <span className="inline-flex items-center gap-2 font-bold">
                <CheckCircleGovIcon className="w-4 h-4 text-emerald-700 shrink-0" />
                <span>
                  {extra.feedbackRecordedTitle}:{' '}
                  <span className="font-mono tabular-nums">{existingRating.score}/10</span>
                </span>
              </span>
              <span className="text-xs font-mono tabular-nums text-emerald-800">
                {getLocalizedTime(existingRating.timestamp, language)}
              </span>
            </div>
          )}

          {/* Smooth 1-10 Interactive Slider + Submit Row */}
          <div className="flex flex-col md:flex-row md:items-center gap-4">
            <div className="flex-1 py-1 space-y-2.5">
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
              disabled={submitting || isListening || busy}
              className="w-full md:w-auto min-h-[46px] px-6 py-2.5 rounded-xl bg-[#0B2545] hover:bg-[#C2410C] active:scale-[0.98] disabled:opacity-60 text-white text-sm font-bold transition-[background-color,transform] duration-[260ms] ease-in-out shadow-xs shrink-0 cursor-pointer"
            >
              {submitting ? extra.feedbackSubmittingBtn : extra.feedbackSubmitBtn}
            </button>
          </div>

          <div>
            <label htmlFor="citizen-feedback-note" className="sr-only">
              {extra.feedbackCommentLabel}
            </label>
            <div className="relative flex items-center">
              <input
                ref={noteInputRef}
                id="citizen-feedback-note"
                type="text"
                value={comment}
                onChange={(e) => {
                  setComment(e.target.value);
                  if (statusMsg) setStatusMsg(null);
                }}
                placeholder={extra.feedbackCommentPlaceholder}
                className="w-full min-h-[44px] pl-3.5 pr-24 py-2 bg-slate-50 border border-slate-300 hover:border-[#C2410C] rounded-xl text-xs sm:text-sm text-slate-900 placeholder:text-slate-400/75 focus:outline-none focus:border-[#C2410C] focus:ring-2 focus:ring-[#C2410C]/25 transition-colors"
              />
              <div className="absolute right-1.5 flex items-center gap-1">
                <button
                  type="button"
                  onClick={handleToggleMic}
                  hidden={!ENABLE_BACKEND_API}
                  disabled={busy || submitting}
                  aria-pressed={isListening}
                  aria-label={isListening ? 'Stop voice dictation' : 'Dictate feedback note with microphone'}
                  title={isListening ? 'Listening… click to stop' : 'Dictate with microphone'}
                  className={`w-9 h-9 inline-flex items-center justify-center rounded-lg transition-colors cursor-pointer ${
                    isListening
                      ? 'bg-[#C2410C]/15 text-[#C2410C] animate-pulse'
                      : 'text-slate-400 hover:text-[#C2410C] hover:bg-orange-50'
                  }`}
                >
                  {busy ? <LoaderCircle className="w-4 h-4 animate-spin" /> : <Mic className="w-4 h-4" />}
                </button>
                <button
                  type="button"
                  onClick={handleFocusKeyboard}
                  aria-label="Type feedback note with keyboard"
                  title="Type with keyboard"
                  className="w-9 h-9 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-[#C2410C] hover:bg-orange-50 transition-colors cursor-pointer"
                >
                  <Keyboard className="w-4 h-4" />
                </button>
              </div>
            </div>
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
