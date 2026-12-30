import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowPathIcon, HandThumbDownIcon, HandThumbUpIcon } from '@heroicons/react/24/outline';
import { api } from '../../services/api';
import type {
  CaseMemoryMatch,
  CaseMemoryOutcomeLabel,
  PossibleRecurrenceMatch,
} from '../../types/domain';

const MAX_EVIDENCE_CARDS = 4;

const OUTCOME_STYLE: Record<CaseMemoryOutcomeLabel, { cls: string; note: string }> = {
  'Citizen-confirmed repair': {
    cls: 'bg-emerald-50 text-emerald-900 border-emerald-300',
    note: 'Verified fix',
  },
  'Repair reported': {
    cls: 'bg-blue-50 text-[#0B2545] border-blue-300',
    note: 'Not yet confirmed',
  },
  'Inspection pending': {
    cls: 'bg-amber-50 text-amber-950 border-amber-300',
    note: 'Not a repair',
  },
  Reopened: {
    cls: 'bg-red-50 text-red-900 border-red-300',
    note: 'Issue recurred',
  },
  'Outcome unverified': {
    cls: 'bg-slate-100 text-slate-800 border-slate-300',
    note: 'No proof recorded',
  },
};

function deriveOutcomeLabel(match: CaseMemoryMatch): CaseMemoryOutcomeLabel {
  if (match.outcome_label && match.outcome_label in OUTCOME_STYLE) {
    return match.outcome_label;
  }
  if (match.status === 'Reopened') return 'Reopened';
  if (match.verified_fix || match.solved) return 'Citizen-confirmed repair';
  if (/inspect/i.test(match.resolution || '')) return 'Inspection pending';
  if (match.resolution?.trim()) return 'Repair reported';
  return 'Outcome unverified';
}

export default function CaseMemory({ id }: { id: string }) {
  const [matches, setMatches] = useState<CaseMemoryMatch[]>([]);
  const [analysis, setAnalysis] = useState('');
  const [message, setMessage] = useState('Finding reliable prior incidents…');
  const [retrievalMode, setRetrievalMode] = useState<string | null>(null);
  const [modelVersion, setModelVersion] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  const [helpfulVotes, setHelpfulVotes] = useState<Record<string, 'yes' | 'no'>>({});

  // P3-04: Possible recurrence state
  const [recurrences, setRecurrences] = useState<PossibleRecurrenceMatch[]>([]);
  const [recurrenceBusy, setRecurrenceBusy] = useState<string | null>(null);
  const [recurrenceNote, setRecurrenceNote] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    api<{
      matches: CaseMemoryMatch[];
      analysis?: string;
      restricted?: boolean;
      retrieval_mode?: string;
      retrievalMode?: string;
      modelVersion?: string;
      empty_message?: string;
    }>('officer/memory?id=' + encodeURIComponent(id))
      .then((data) => {
        if (!active) return;
        const distinct = (data.matches ?? []).slice(0, MAX_EVIDENCE_CARDS);
        setMatches(distinct);
        setAnalysis(data.restricted ? '' : data.analysis ?? '');
        setRetrievalMode(
          data.retrieval_mode ?? data.retrievalMode ?? distinct[0]?.retrieval_mode ?? null,
        );
        setModelVersion(data.modelVersion ?? distinct[0]?.model_version ?? null);
        setMessage(
          data.restricted
            ? 'Lookup disabled for protected cases.'
            : distinct.length || data.analysis
              ? ''
              : data.empty_message || 'No reliable previous repair found.',
        );
      })
      .catch(() => {
        if (active) setMessage('Similar cases unavailable.');
      });
    return () => {
      active = false;
    };
  }, [id, retry]);

  useEffect(() => {
    let active = true;
    api<{ matches?: PossibleRecurrenceMatch[]; recurrences?: PossibleRecurrenceMatch[] }>(
      'officer/recurrence?id=' + encodeURIComponent(id),
    )
      .then((data) => {
        if (!active) return;
        setRecurrences(data.matches ?? data.recurrences ?? []);
      })
      .catch(() => {
        // Optional extension — keep case memory available if recurrence endpoint is offline
        if (active) setRecurrences([]);
      });
    return () => {
      active = false;
    };
  }, [id, retry]);

  const handleRecurrenceDecision = async (
    item: PossibleRecurrenceMatch,
    decision: 'CONFIRMED' | 'DISMISSED' | 'INSPECTION_REQUESTED',
  ) => {
    setRecurrenceBusy(item.pairKey);
    setRecurrenceNote(null);
    try {
      await api(
        'officer/recurrence',
        {
          priorGrievanceId: item.priorGrievanceId,
          newGrievanceId: id,
          decision,
        },
        'PATCH',
      );
      if (decision === 'DISMISSED') {
        setAnalysis('');
        setRetry(value => value + 1);
        setRecurrences((prev) => prev.filter((r) => r.pairKey !== item.pairKey));
        setRecurrenceNote(`Dismissed link to ${item.priorGrievanceId}. Pair will stay suppressed.`);
      } else {
        setRecurrences((prev) =>
          prev.map((r) => (r.pairKey === item.pairKey ? { ...r, decision } : r)),
        );
        setRecurrenceNote(
          decision === 'CONFIRMED'
            ? `Confirmed possible recurrence referencing ${item.priorGrievanceId}. Current ticket ID and deadline remain unchanged.`
            : `Inspection requested for possible recurrence referencing ${item.priorGrievanceId}.`,
        );
      }
    } catch (error) {
      setRecurrenceNote(
        error instanceof Error ? error.message : 'Could not record recurrence decision.',
      );
    } finally {
      setRecurrenceBusy(null);
    }
  };

  return (
    <section
      aria-labelledby="case-memory-heading"
      className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 id="case-memory-heading" className="text-base font-extrabold text-[#0B2545]">
            Strength of Repair Evidence · Case Memory{' '}
            {matches.length > 0 && `(${matches.length})`}
          </h2>
          <p className="text-xs text-slate-600 mt-0.5">
            Up to 4 distinct prior incidents with recorded evidence. Similarity indicates topic overlap only — not the probability a repair will work.
          </p>
        </div>
        {(retrievalMode || modelVersion) && (
          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            {retrievalMode && (
              <span className="px-2 py-0.5 rounded bg-slate-100 border border-slate-300 font-mono font-semibold text-slate-800">
                Mode: {retrievalMode}
              </span>
            )}
            {modelVersion && (
              <span className="px-2 py-0.5 rounded bg-slate-50 border border-slate-200 font-mono text-slate-700">
                {modelVersion}
              </span>
            )}
          </div>
        )}
      </div>

      {analysis && (
        <p className="rounded-xl border border-blue-200 bg-blue-50/60 px-3.5 py-3 text-sm leading-relaxed text-slate-800 break-words">
          <strong className="text-[#0B2545]">Repair history: </strong>
          {analysis}
        </p>
      )}

      {/* P3-04: Possible Recurrence after Citizen-Confirmed Repair */}
      {(recurrences.length > 0 || recurrenceNote) && (
        <div
          role="region"
          aria-label="Possible recurrence after confirmed repair"
          className="rounded-xl border border-amber-300 bg-amber-50/70 p-3.5 space-y-2.5"
        >
          <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#9A3412]">
            <ArrowPathIcon className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Possible Recurrence ({recurrences.length})</span>
          </div>
          {recurrenceNote && (
            <p role="status" className="text-xs font-semibold text-[#0B2545]">
              {recurrenceNote}
            </p>
          )}
          {recurrences.map((rec) => {
            const busy = recurrenceBusy === rec.pairKey;
            return (
              <div
                key={rec.pairKey}
                className="rounded-lg border border-amber-200 bg-white p-3 space-y-2 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Link
                      to={'/officer/cases/' + encodeURIComponent(rec.priorGrievanceId)}
                      className="font-mono font-extrabold text-[#0B2545] hover:text-[#C2410C] hover:underline"
                    >
                      {rec.priorGrievanceId}
                    </Link>
                    <span className="px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-300 text-[11px] font-bold text-emerald-900">
                      {rec.outcomeLabel}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-slate-100 border border-slate-300 font-mono text-[11px] text-slate-800">
                      {rec.matchType}: {rec.matchedAssetOrSite}
                    </span>
                  </div>
                  <span className="font-mono text-[11px] text-slate-600">
                    Closed {rec.closedAt.slice(0, 10)} ({rec.daysSinceClosure}d ago)
                  </span>
                </div>
                <p className="text-slate-700 leading-snug">{rec.explanation || rec.reason}</p>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleRecurrenceDecision(rec, 'CONFIRMED')}
                    className={`min-h-[34px] px-3 rounded-lg border text-[11px] font-bold cursor-pointer ${
                      rec.decision === 'CONFIRMED'
                        ? 'bg-[#0B2545] border-[#0B2545] text-white'
                        : 'bg-white border-[#0B2545] text-[#0B2545] hover:bg-slate-50'
                    }`}
                  >
                    Confirm Recurrence
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleRecurrenceDecision(rec, 'INSPECTION_REQUESTED')}
                    className={`min-h-[34px] px-3 rounded-lg border text-[11px] font-bold cursor-pointer ${
                      rec.decision === 'INSPECTION_REQUESTED'
                        ? 'bg-[#C2410C] border-[#C2410C] text-white'
                        : 'bg-white border-amber-400 text-[#9A3412] hover:bg-amber-50'
                    }`}
                  >
                    Request Inspection
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleRecurrenceDecision(rec, 'DISMISSED')}
                    className="min-h-[34px] px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-[11px] font-bold cursor-pointer"
                  >
                    Dismiss
                  </button>
                  <Link
                    to={'/officer/cases/' + encodeURIComponent(rec.priorGrievanceId)}
                    className="text-[11px] font-bold text-[#0B2545] underline ml-auto"
                  >
                    Open Evidence →
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {message && (
        <div
          role="status"
          className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3 text-sm font-medium text-slate-700 flex flex-wrap items-center justify-between gap-2"
        >
          <span>{message}</span>
          {message === 'Similar cases unavailable.' && (
            <button
              type="button"
              className="text-xs font-bold text-[#0B2545] underline cursor-pointer"
              onClick={() => {
                setMessage('Finding reliable prior incidents…');
                setRetry((value) => value + 1);
              }}
            >
              Retry
            </button>
          )}
        </div>
      )}

      {matches.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {matches.map((match) => {
            const outcome = deriveOutcomeLabel(match);
            const outcomeStyle = OUTCOME_STYLE[outcome];
            const tier =
              match.source_kind ??
              match.evidence_tier ??
              (match.source === 'Demo' ? 'Demo' : 'Operational');
            const isPortalLink = match.source === 'Portal' || match.source === 'Operational';
            const vote = helpfulVotes[match.grievance_id];
            const recordedAction = match.recorded_action || match.resolution;

            return (
              <article
                key={match.grievance_id}
                className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 flex flex-col justify-between gap-3 min-w-0 break-words"
              >
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {isPortalLink ? (
                        <Link
                          to={'/officer/cases/' + encodeURIComponent(match.grievance_id)}
                          className="font-mono text-xs font-extrabold text-[#0B2545] hover:text-[#C2410C] hover:underline"
                        >
                          {match.grievance_id}
                        </Link>
                      ) : (
                        <span className="font-mono text-xs font-extrabold text-slate-800">
                          {match.grievance_id}
                        </span>
                      )}
                      <span
                        className={`px-2 py-0.5 rounded-md border text-[11px] font-bold ${
                          tier === 'Demo'
                            ? 'bg-amber-50 border-amber-300 text-amber-950'
                            : 'bg-white border-slate-300 text-[#0B2545]'
                        }`}
                      >
                        {tier}
                      </span>
                    </div>
                    <span
                      className={`px-2.5 py-0.5 rounded-full border text-[11px] font-bold ${outcomeStyle.cls}`}
                    >
                      {outcome}
                    </span>
                  </div>

                  <p className="text-xs font-bold text-slate-900 leading-snug line-clamp-2">
                    {match.complaint}
                  </p>

                  <p className="text-[11px] text-slate-600">
                    {match.locality}, {match.taluka} • {match.date} •{' '}
                    <span className="font-semibold text-slate-800">{outcomeStyle.note}</span>
                  </p>

                  <div className="rounded-lg bg-white border border-slate-200 p-2.5 space-y-1 text-xs">
                    <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                      Recorded Action
                    </p>
                    <p className="text-slate-800 leading-relaxed">
                      {recordedAction || 'No repair action recorded.'}
                    </p>
                    {match.evidence_event && (
                      <p className="text-[11px] text-slate-600 border-t border-slate-100 pt-1">
                        Evidence: {match.evidence_event}
                      </p>
                    )}
                  </div>

                  {match.match_reasons && match.match_reasons.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {match.match_reasons.map((reason, idx) => (
                        <span
                          key={`${match.grievance_id}-mr-${idx}`}
                          className="px-2 py-0.5 rounded bg-white border border-slate-200 text-[11px] text-slate-700"
                        >
                          {reason.replaceAll('_', ' ')}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="border-t border-slate-200 pt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <span className="text-slate-600">
                    Topic similarity:{' '}
                    <strong className="font-mono text-slate-800">
                      {Math.round(match.similarity_score * 100)}%
                    </strong>
                  </span>
                  <div className="flex items-center gap-1.5" role="group" aria-label={`Was ${match.grievance_id} helpful?`}>
                    <span className="text-slate-600">Helpful?</span>
                    <button
                      type="button"
                      aria-pressed={vote === 'yes'}
                      onClick={() =>
                        setHelpfulVotes((prev) => ({
                          ...prev,
                          [match.grievance_id]: prev[match.grievance_id] === 'yes' ? undefined! : 'yes',
                        }))
                      }
                      className={`min-h-[30px] px-2 rounded-lg border inline-flex items-center gap-1 font-semibold cursor-pointer ${
                        vote === 'yes'
                          ? 'bg-emerald-700 border-emerald-700 text-white'
                          : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <HandThumbUpIcon className="w-3.5 h-3.5" aria-hidden="true" />
                      Yes
                    </button>
                    <button
                      type="button"
                      aria-pressed={vote === 'no'}
                      onClick={() =>
                        setHelpfulVotes((prev) => ({
                          ...prev,
                          [match.grievance_id]: prev[match.grievance_id] === 'no' ? undefined! : 'no',
                        }))
                      }
                      className={`min-h-[30px] px-2 rounded-lg border inline-flex items-center gap-1 font-semibold cursor-pointer ${
                        vote === 'no'
                          ? 'bg-red-700 border-red-700 text-white'
                          : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <HandThumbDownIcon className="w-3.5 h-3.5" aria-hidden="true" />
                      No
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
