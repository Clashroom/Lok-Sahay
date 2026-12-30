import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { CIVIC_SPRING } from '../../lib/motion';
import {
  ArrowPathIcon,
  ArrowsPointingOutIcon,
  CheckBadgeIcon,
  CheckCircleIcon,
  ExclamationTriangleIcon,
  RectangleGroupIcon,
  XCircleIcon,
  XMarkIcon,
} from '@heroicons/react/24/outline';
import { FileText } from 'lucide-react';
import OfficerLayout from '../../components/layout/OfficerLayout';
import IncidentClusterActions from '../../components/officer/IncidentClusterActions';
import {
  AiSuggestionLabel,
  EmptyState,
  PolicyBadge,
  RequireRole,
  StatusBadge,
} from '../../components/shared';
import {
  confirmIncidentGroup,
  confirmProposal,
  declineProposal,
  getCaseById,
  getDepartmentById,
  getDuplicateWindowDays,
  getIncidentById,
  getIncidentGroups,
  getIncidentProposals,
  loadWorkspace,
  mergeIncidentGroups,
  resolveConfirmedIncident,
  splitIncidentMember,
} from '../../services/dataRepo';
import { ENABLE_BACKEND_API } from '../../config/siteConfig';
import { getSession } from '../../services/authSession';
import type { IncidentGroup, IncidentProposal } from '../../types/domain';

type IncidentFilter = 'ALL' | 'PENDING_PROPOSALS' | IncidentGroup['status'];

function makeRequestId(incidentId: string): string {
  const rand = globalThis.crypto?.randomUUID?.().slice(0, 8) ?? String(Date.now());
  return `resolve-${incidentId}-${rand}`;
}

export default function IncidentsPage() {
  const { id } = useParams<{ id?: string }>();
  const navigate = useNavigate();
  const decodedId = id ? decodeURIComponent(id) : '';

  const [statusFilter, setStatusFilter] = useState<IncidentFilter>('ALL');
  const [refreshTick, setRefreshTick] = useState(0);
  const [mergeTargetId, setMergeTargetId] = useState('');
  const [declineReason, setDeclineReason] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [selectedProposalId, setSelectedProposalId] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState(false);

  // Deliberate "Resolve Confirmed Incident" dialog state
  const [resolveDialogOpen, setResolveDialogOpen] = useState(false);
  const [resolveNote, setResolveNote] = useState('');
  const [resolveRequestId, setResolveRequestId] = useState('');
  const [resolveError, setResolveError] = useState<{ conflict: boolean; message: string } | null>(null);
  const [resolvingIncident, setResolvingIncident] = useState(false);

  const session = getSession();
  const windowDays = getDuplicateWindowDays();
  const actorId = session?.user_id ?? 'OFF-NANDED-01';

  const incidents = useMemo(() => {
    void refreshTick;
    return getIncidentGroups();
  }, [refreshTick]);

  const proposals = useMemo(() => {
    void refreshTick;
    return getIncidentProposals();
  }, [refreshTick]);

  const pendingProposals = useMemo(
    () => proposals.filter((p) => p.state === 'PENDING'),
    [proposals],
  );

  const filteredIncidents = useMemo(() => {
    if (statusFilter === 'PENDING_PROPOSALS') return [];
    if (statusFilter === 'ALL') return incidents;
    return incidents.filter((inc) => inc.status === statusFilter);
  }, [incidents, statusFilter]);

  const selectedProposal: IncidentProposal | null = useMemo(() => {
    if (selectedProposalId) {
      return proposals.find((p) => p.proposal_id === selectedProposalId) ?? null;
    }
    if (statusFilter === 'PENDING_PROPOSALS') {
      return pendingProposals[0] ?? null;
    }
    return null;
  }, [selectedProposalId, proposals, pendingProposals, statusFilter]);

  const selectedIncident = useMemo(() => {
    void refreshTick;
    if (selectedProposal) return null;
    if (decodedId) {
      return getIncidentById(decodedId);
    }
    return filteredIncidents[0] ?? null;
  }, [decodedId, filteredIncidents, refreshTick, selectedProposal]);

  const [prevIncidentId, setPrevIncidentId] = useState(selectedIncident?.incident_id);
  if (prevIncidentId !== selectedIncident?.incident_id) {
    setPrevIncidentId(selectedIncident?.incident_id);
    setMergeTargetId('');
  }

  const mergeCandidates = useMemo(() => {
    if (!selectedIncident) return [];
    return incidents.filter(
      (inc) =>
        inc.incident_id !== selectedIncident.incident_id &&
        inc.status !== 'Split' &&
        inc.status !== 'Resolved',
    );
  }, [incidents, selectedIncident]);

  const memberBreakdown = useMemo(() => {
    if (!selectedIncident) return { resolved: 0, closed: 0, reopened: 0, open: 0 };
    let resolved = 0;
    let closed = 0;
    let reopened = 0;
    let open = 0;
    for (const memberId of selectedIncident.member_ids) {
      const c = getCaseById(memberId);
      if (c?.status === 'Resolved') resolved += 1;
      else if (c?.status === 'Closed') closed += 1;
      else if (c?.status === 'Reopened') reopened += 1;
      else open += 1;
    }
    return {
      resolved: selectedIncident.resolved_count ?? resolved,
      closed: selectedIncident.closed_count ?? closed,
      reopened: selectedIncident.reopened_count ?? reopened,
      open,
    };
  }, [selectedIncident]);

  const canResolveIncident = Boolean(
    selectedIncident &&
      selectedIncident.status === 'Confirmed Incident' &&
      selectedIncident.confirmed_revision != null &&
      selectedIncident.confirmed_revision === (selectedIncident.membership_revision ?? 1),
  );

  const handleRefreshWorkspace = async () => {
    if (ENABLE_BACKEND_API) {
      try {
        await loadWorkspace('officer/workspace');
      } catch {
        setFeedback({ type: 'error', text: 'Could not refresh incident list from backend.' });
        return;
      }
    }
    setResolveError(null);
    setRefreshTick((t) => t + 1);
    setFeedback({ type: 'success', text: 'Refreshed latest incident membership and revisions.' });
  };

  const handleConfirmProposal = async (proposalId: string) => {
    setBusyAction(true);
    const result = await confirmProposal(proposalId, actorId);
    setBusyAction(false);
    if (result.ok) {
      setSelectedProposalId(null);
      setRefreshTick((t) => t + 1);
      setFeedback({ type: 'success', text: result.message });
      if (result.incident) {
        setStatusFilter('Confirmed Incident');
        navigate(`/officer/incidents/${encodeURIComponent(result.incident.incident_id)}`);
      }
    } else {
      setFeedback({ type: 'error', text: result.message });
    }
  };

  const handleDeclineProposal = async (proposalId: string) => {
    setBusyAction(true);
    const result = await declineProposal(proposalId, declineReason, actorId);
    setBusyAction(false);
    if (result.ok) {
      setDeclineReason('');
      setSelectedProposalId(null);
      setRefreshTick((t) => t + 1);
      setFeedback({ type: 'success', text: result.message });
    } else {
      setFeedback({ type: 'error', text: result.message });
    }
  };

  const handleConfirmCluster = async (incidentId: string) => {
    const updated = await confirmIncidentGroup(incidentId, actorId);
    if (updated) {
      setRefreshTick((t) => t + 1);
      setFeedback({
        type: 'success',
        text: `Confirmed incident cluster ${updated.incident_id} (${updated.member_ids.length} linked grievances).`,
      });
    }
  };

  const handleSplitMember = async (incidentId: string, grievanceId: string) => {
    const updated = await splitIncidentMember(incidentId, grievanceId, actorId);
    if (updated) {
      setRefreshTick((t) => t + 1);
      setFeedback({
        type: 'success',
        text: `Split ${grievanceId} out of cluster ${incidentId} into standalone triage. Previous confirmation invalidated — reconfirm before group resolution.`,
      });
    }
  };

  const handleMerge = async (sourceId: string) => {
    const target = mergeTargetId || mergeCandidates[0]?.incident_id;
    if (!target) return;
    const updated = await mergeIncidentGroups(sourceId, target, actorId);
    if (updated) {
      setRefreshTick((t) => t + 1);
      setMergeTargetId('');
      setFeedback({
        type: 'success',
        text: `Merged ${sourceId} into ${updated.incident_id}. Confirm updated membership before resolving.`,
      });
      navigate(`/officer/incidents/${encodeURIComponent(updated.incident_id)}`);
    }
  };

  const openResolveDialog = () => {
    if (!selectedIncident) return;
    setResolveError(null);
    setResolveNote('');
    setResolveRequestId(makeRequestId(selectedIncident.incident_id));
    setResolveDialogOpen(true);
  };

  const handleSubmitIncidentResolve = async () => {
    if (!selectedIncident || resolvingIncident) return;
    if (!resolveNote.trim()) {
      setResolveError({
        conflict: false,
        message: 'Enter a verified repair summary before resolving this confirmed incident.',
      });
      return;
    }
    const expectedRevision =
      selectedIncident.confirmed_revision ?? selectedIncident.membership_revision ?? 1;
    setResolvingIncident(true);
    setResolveError(null);
    const result = await resolveConfirmedIncident(
      {
        incidentId: selectedIncident.incident_id,
        expectedRevision,
        requestId: resolveRequestId,
        resolutionText: resolveNote.trim(),
      },
      actorId,
    );
    setResolvingIncident(false);

    if (result.ok) {
      setResolveDialogOpen(false);
      setResolveNote('');
      setRefreshTick((t) => t + 1);
      setFeedback({
        type: 'success',
        text: result.replayed
          ? `Idempotent retry returned existing result for ${result.incidentId} (${result.resolvedCount} tickets resolved, zero duplicate notifications).`
          : `Resolved confirmed incident ${result.incidentId}: ${result.resolvedCount} ticket(s) marked RESOLVED. Citizens can individually confirm closure or reopen.`,
      });
    } else {
      setResolveError({
        conflict: result.conflict,
        message: result.message,
      });
    }
  };

  const filterTabs: Array<{ id: IncidentFilter; label: string }> = [
    { id: 'ALL', label: `All (${pendingProposals.length + incidents.length})` },
    { id: 'PENDING_PROPOSALS', label: `Pending Proposals (${pendingProposals.length})` },
    { id: 'Confirmed Incident', label: 'Confirmed Incidents' },
    { id: 'Unconfirmed Cluster', label: 'Unconfirmed Cluster' },
    { id: 'Split', label: 'Split' },
    { id: 'Resolved', label: 'Resolved' },
  ];

  return (
    <RequireRole allowedRoles={['officer', 'admin']}>
      <OfficerLayout
        title="Duplicate Proposals & Confirmed Incidents"
        subtitle={
          windowDays
            ? `Suggested groups link eligible reports within ${windowDays} days of the earliest member. Proposals never change tickets before confirmation.`
            : 'Separate suggested duplicate proposals from officer-confirmed incidents'
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleRefreshWorkspace()}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-3 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-[#0B2545] cursor-pointer"
            >
              <ArrowPathIcon className="w-4 h-4" aria-hidden="true" />
              Refresh
            </button>
            <AiSuggestionLabel
              text="Officer Gate"
              detail="Confirm before group resolve"
              tone="info"
            />
          </div>
        }
      >
        <div className="space-y-5">
          {feedback && (
            <div
              role={feedback.type === 'error' ? 'alert' : 'status'}
              aria-live="polite"
              className={`rounded-xl border px-4 py-3 text-sm font-semibold flex items-center justify-between gap-3 ${
                feedback.type === 'error'
                  ? 'border-red-200 bg-red-50 text-red-900'
                  : 'border-emerald-200 bg-emerald-50 text-emerald-900'
              }`}
            >
              <span>{feedback.text}</span>
              <button
                type="button"
                onClick={() => setFeedback(null)}
                className="min-h-[44px] px-2 text-xs font-bold hover:underline cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          )}

          {/* Status Filter Strip */}
          <div
            className="flex flex-wrap gap-2"
            role="tablist"
            aria-label="Incident and proposal filter"
            onKeyDown={(e) => {
              const ids = filterTabs.map((t) => t.id);
              const idx = ids.indexOf(statusFilter);
              if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
                e.preventDefault();
                const nextIdx =
                  e.key === 'ArrowRight'
                    ? (idx + 1) % ids.length
                    : (idx - 1 + ids.length) % ids.length;
                setStatusFilter(ids[nextIdx]);
                setSelectedProposalId(null);
              }
            }}
          >
            {filterTabs.map(({ id: tabId, label }) => {
              const active = statusFilter === tabId;
              return (
                <button
                  key={tabId}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  tabIndex={active ? 0 : -1}
                  onClick={() => {
                    setStatusFilter(tabId);
                    setSelectedProposalId(
                      tabId === 'PENDING_PROPOSALS' ? (pendingProposals[0]?.proposal_id ?? null) : null,
                    );
                  }}
                  className={`relative min-h-[44px] px-4 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                    active
                      ? 'text-white border-[#0B2545]'
                      : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="incidents-tab-pill"
                      transition={CIVIC_SPRING}
                      aria-hidden="true"
                      className="absolute inset-0 rounded-[11px] bg-[#0B2545]"
                    />
                  )}
                  <span className="relative z-10">{label}</span>
                </button>
              );
            })}
          </div>

          {incidents.length === 0 && pendingProposals.length === 0 ? (
            <EmptyState
              title="No incident proposals or confirmed clusters"
              description="Duplicate proposals will appear here when multiple citizens report the same civic issue in a locality."
              actionLabel="Back to Dashboard"
              actionTo="/officer"
            />
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Left List: Clearly separated Pending Proposals vs Confirmed/Tracked Incidents */}
              <section
                aria-label="Proposals and incidents list"
                className="lg:col-span-5 space-y-5"
              >
                {(statusFilter === 'ALL' || statusFilter === 'PENDING_PROPOSALS') &&
                  pendingProposals.length > 0 && (
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between px-1">
                        <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#9A3412]">
                          Pending Proposals (Suggested · {pendingProposals.length})
                        </h2>
                        <span className="text-[11px] font-semibold text-slate-600">
                          Read-only until confirmed
                        </span>
                      </div>
                      {pendingProposals.map((prop) => {
                        const isSelected = selectedProposal?.proposal_id === prop.proposal_id;
                        return (
                          <button
                            key={prop.proposal_id}
                            type="button"
                            onClick={() => setSelectedProposalId(prop.proposal_id)}
                            className={`w-full text-left rounded-2xl border p-4 transition-colors space-y-2 cursor-pointer ${
                              isSelected
                                ? 'border-[#C2410C] bg-orange-50/70 shadow-xs'
                                : 'border-amber-300 bg-amber-50/40 hover:bg-amber-50/80'
                            }`}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-mono text-xs font-extrabold text-[#9A3412]">
                                {prop.proposal_id} · rev {prop.candidate_revision}
                              </span>
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-amber-100 border border-amber-300 text-[11px] font-bold text-amber-950">
                                Pending Proposal
                              </span>
                            </div>
                            <p className="text-sm font-bold text-slate-900">
                              {prop.common_issue ||
                                prop.title ||
                                `${prop.category_id ?? 'Issue'} · ${prop.site?.locality ?? prop.locality ?? ''}`}
                            </p>
                            {prop.conflicts.length > 0 && (
                              <p className="inline-flex items-center gap-1 text-[11px] font-bold text-red-800 bg-red-50 border border-red-200 px-2 py-0.5 rounded">
                                <ExclamationTriangleIcon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                                {prop.conflicts.length} conflict(s) detected
                              </p>
                            )}
                            <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
                              <span>
                                {prop.candidate_count ?? prop.candidate_ids.length} candidate tickets
                              </span>
                              <span className="text-[#9A3412]">
                                Duplicate similarity: {Math.round(prop.score * 100)}%
                              </span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}

                {filteredIncidents.length > 0 && (
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between px-1">
                      <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#0B2545]">
                        Confirmed &amp; Tracked Incidents ({filteredIncidents.length})
                      </h2>
                    </div>
                    {filteredIncidents.map((inc) => {
                      const isSelected =
                        !selectedProposal && selectedIncident?.incident_id === inc.incident_id;
                      const dept = getDepartmentById(inc.department_id);
                      const rev = inc.membership_revision ?? 1;
                      return (
                        <button
                          key={inc.incident_id}
                          type="button"
                          onClick={() => {
                            setSelectedProposalId(null);
                            navigate(`/officer/incidents/${encodeURIComponent(inc.incident_id)}`);
                          }}
                          className={`w-full text-left rounded-2xl border p-4 transition-colors space-y-2 cursor-pointer ${
                            isSelected
                              ? 'border-[#0B2545] bg-blue-50/50 shadow-xs'
                              : 'border-slate-200 bg-white hover:bg-slate-50'
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-mono text-xs font-extrabold text-[#0B2545]">
                              {inc.incident_id} · rev {rev}
                            </span>
                            <StatusBadge status={inc.status} size="sm" />
                          </div>
                          <h3 className="text-sm font-bold text-slate-900">{inc.title}</h3>
                          <p className="text-xs text-slate-600">
                            {inc.locality}, {inc.taluka} • {dept?.department_name ?? inc.department_id}
                          </p>
                          <div className="flex items-center justify-between text-xs font-semibold text-[#C2410C]">
                            <span>
                              {inc.member_ids.length === 1
                                ? '1 linked report'
                                : `${inc.member_ids.length} linked reports`}
                            </span>
                            <span>Priority: {inc.priority}</span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </section>

              {/* Right Detail Panel: Proposal Review OR Confirmed Incident Detail */}
              <section aria-label="Selected item detail" className="lg:col-span-7">
                {selectedProposal ? (
                  <div className="rounded-2xl border border-amber-300 bg-white p-5 sm:p-6 shadow-xs space-y-5">
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 border-b border-slate-200 pb-4">
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-sm font-extrabold text-[#9A3412]">
                            {selectedProposal.proposal_id}
                          </span>
                          <span className="px-2.5 py-0.5 rounded-full bg-amber-100 border border-amber-300 text-xs font-bold text-amber-950">
                            Pending Proposal · Suggested
                          </span>
                          <span className="px-2 py-0.5 rounded-md bg-slate-100 border border-slate-300 font-mono text-xs font-semibold text-slate-800">
                            rev {selectedProposal.candidate_revision}
                          </span>
                        </div>
                        <h2 className="text-lg font-extrabold text-[#0B2545]">
                          {selectedProposal.common_issue ||
                            selectedProposal.title ||
                            'Proposed Duplicate Group'}
                        </h2>
                        <p className="text-xs text-slate-600">
                          {selectedProposal.category || selectedProposal.category_id || 'Issue'} •{' '}
                          {selectedProposal.site?.locality ?? selectedProposal.locality},{' '}
                          {selectedProposal.site?.taluka ?? selectedProposal.taluka}
                          {(selectedProposal.site?.landmark ?? selectedProposal.landmark)
                            ? ` (${selectedProposal.site?.landmark ?? selectedProposal.landmark})`
                            : ''}
                          {selectedProposal.time_span?.earliest
                            ? ` • ${selectedProposal.time_span.earliest} → ${selectedProposal.time_span.latest ?? selectedProposal.time_span.earliest}`
                            : ''}
                        </p>
                      </div>
                      <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-right shrink-0">
                        <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                          Duplicate Similarity
                        </p>
                        <p className="text-lg font-extrabold text-[#0B2545] tabular-nums">
                          {Math.round(selectedProposal.score * 100)}%
                        </p>
                        <p className="text-[11px] text-slate-600">Not repair probability</p>
                      </div>
                    </div>

                    {selectedProposal.summary && (
                      <p className="text-sm text-slate-700 bg-slate-50 border border-slate-200 rounded-xl p-3.5">
                        {selectedProposal.summary}
                      </p>
                    )}

                    {/* Conflicts Warning */}
                    {selectedProposal.conflicts.length > 0 && (
                      <div
                        role="alert"
                        className="rounded-xl border border-red-300 bg-red-50 p-4 space-y-1.5"
                      >
                        <p className="text-xs font-extrabold text-red-900 flex items-center gap-1.5">
                          <ExclamationTriangleIcon className="w-4 h-4 shrink-0" aria-hidden="true" />
                          Conflicting Facts Detected — Verify Before Confirming
                        </p>
                        <ul className="list-disc pl-5 text-xs text-red-900 space-y-0.5">
                          {selectedProposal.conflicts.map((conflict, idx) => (
                            <li key={`${selectedProposal.proposal_id}-cf-${idx}`}>{conflict}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {/* Reason Codes */}
                    {selectedProposal.reason_codes.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs font-bold text-slate-600 mr-1">Signals:</span>
                        {selectedProposal.reason_codes.map((rc) => (
                          <span
                            key={rc}
                            className="px-2 py-0.5 rounded bg-slate-100 border border-slate-300 font-mono text-[11px] font-semibold text-slate-800"
                          >
                            {rc.replaceAll('_', ' ')}
                          </span>
                        ))}
                      </div>
                    )}

                    {/* Candidate Members */}
                    <div className="space-y-2.5">
                      <h3 className="text-sm font-extrabold text-[#0B2545]">
                        Candidate Member Tickets ({selectedProposal.candidate_ids.length})
                      </h3>
                      <p className="text-xs text-slate-600">
                        These tickets remain completely independent until you confirm this proposal.
                      </p>
                      <div className="space-y-2">
                        {selectedProposal.candidate_ids.map((cid) => {
                          const c = getCaseById(cid);
                          return (
                            <div
                              key={cid}
                              className="rounded-xl border border-slate-200 p-3 flex flex-wrap items-center justify-between gap-2"
                            >
                              <div className="space-y-0.5">
                                <div className="flex items-center gap-2">
                                  <Link
                                    to={`/officer/cases/${encodeURIComponent(cid)}`}
                                    className="font-mono text-sm font-bold text-[#0B2545] hover:text-[#C2410C] hover:underline"
                                  >
                                    {cid}
                                  </Link>
                                  {c && <StatusBadge status={c.status} size="sm" />}
                                </div>
                                {c && (
                                  <p className="text-xs text-slate-600 line-clamp-1">
                                    {c.complaint_text}
                                  </p>
                                )}
                              </div>
                              <Link
                                to={`/officer/cases/${encodeURIComponent(cid)}`}
                                className="min-h-[38px] inline-flex items-center px-3 rounded-lg bg-[#0B2545] text-white text-xs font-semibold"
                              >
                                Inspect
                              </Link>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* Confirm / Decline Controls */}
                    <div className="border-t border-slate-200 pt-4 space-y-3">
                      <div>
                        <label
                          htmlFor="decline-proposal-reason"
                          className="block text-xs font-bold text-slate-700 mb-1"
                        >
                          Optional Decline Reason (Recorded to suppress repeated suggestion)
                        </label>
                        <input
                          id="decline-proposal-reason"
                          type="text"
                          value={declineReason}
                          onChange={(e) => setDeclineReason(e.target.value)}
                          placeholder="e.g. Different water tanks / Pipe 12 vs Pipe 21"
                          className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 bg-white text-xs text-slate-900"
                        />
                      </div>
                      <div className="flex flex-wrap items-center justify-end gap-2.5">
                        <button
                          type="button"
                          disabled={busyAction}
                          onClick={() => void handleDeclineProposal(selectedProposal.proposal_id)}
                          className="min-h-[44px] inline-flex items-center gap-1.5 px-4 rounded-xl border border-red-300 bg-white hover:bg-red-50 text-red-800 text-xs font-bold cursor-pointer"
                        >
                          <XCircleIcon className="w-4 h-4" aria-hidden="true" />
                          Decline Proposal
                        </button>
                        <button
                          type="button"
                          disabled={busyAction}
                          onClick={() => void handleConfirmProposal(selectedProposal.proposal_id)}
                          className="min-h-[44px] inline-flex items-center gap-1.5 px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer"
                        >
                          <CheckBadgeIcon className="w-4 h-4" aria-hidden="true" />
                          Confirm Incident Proposal
                        </button>
                      </div>
                    </div>
                  </div>
                ) : selectedIncident ? (
                  <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs space-y-5">
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <RectangleGroupIcon className="w-5 h-5 text-[#C2410C]" aria-hidden="true" />
                          <span className="font-mono text-sm font-extrabold text-[#0B2545]">
                            {selectedIncident.incident_id}
                          </span>
                          <StatusBadge status={selectedIncident.status} size="sm" />
                          <span className="px-2 py-0.5 rounded-md bg-slate-100 border border-slate-300 font-mono text-xs font-semibold text-slate-800">
                            rev {selectedIncident.membership_revision ?? 1}
                          </span>
                          {selectedIncident.confirmed_revision != null && (
                            <span className="px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-300 font-mono text-xs font-semibold text-emerald-900">
                              Confirmed rev {selectedIncident.confirmed_revision}
                            </span>
                          )}
                          {selectedIncident.highest_risk_band &&
                            selectedIncident.highest_risk_band !== 'NONE' && (
                              <span
                                className={`px-2 py-0.5 rounded-md border text-xs font-bold ${
                                  selectedIncident.highest_risk_band === 'BREACHED'
                                    ? 'bg-red-50 border-red-300 text-red-900'
                                    : selectedIncident.highest_risk_band === 'HIGH'
                                      ? 'bg-orange-50 border-orange-300 text-orange-950'
                                      : 'bg-amber-50 border-amber-300 text-amber-950'
                                }`}
                              >
                                Risk: {selectedIncident.highest_risk_band}
                                {selectedIncident.highest_risk_score != null
                                  ? ` (${selectedIncident.highest_risk_score} pts)`
                                  : ''}
                              </span>
                            )}
                          {selectedIncident.earliest_due_date && (
                            <span className="px-2 py-0.5 rounded-md bg-slate-50 border border-slate-200 font-mono text-[11px] text-slate-700">
                              Earliest due: {selectedIncident.earliest_due_date.slice(0, 10)}
                            </span>
                          )}
                        </div>
                        <h2 className="text-lg font-extrabold text-[#0B2545]">
                          {selectedIncident.title}
                        </h2>
                        <p className="text-xs text-slate-600">
                          {selectedIncident.category} • {selectedIncident.subcategory} •{' '}
                          {selectedIncident.locality}, {selectedIncident.taluka}
                          {selectedIncident.landmark ? ` (${selectedIncident.landmark})` : ''}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {selectedIncident.status === 'Unconfirmed Cluster' && (
                          <button
                            type="button"
                            onClick={() => void handleConfirmCluster(selectedIncident.incident_id)}
                            className="min-h-[44px] inline-flex items-center gap-1.5 px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer"
                          >
                            <CheckBadgeIcon className="w-4 h-4" aria-hidden="true" />
                            Confirm Incident Group
                          </button>
                        )}
                        {canResolveIncident && (
                          <button
                            type="button"
                            onClick={openResolveDialog}
                            className="min-h-[44px] inline-flex items-center gap-1.5 px-4 rounded-xl bg-[#C2410C] hover:bg-[#9A3412] text-white text-xs font-bold shadow-xs cursor-pointer"
                          >
                            <CheckCircleIcon className="w-4 h-4" aria-hidden="true" />
                            Resolve Confirmed Incident
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Incident Overview Section */}
                    <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-3.5">
                      <div className="flex items-center gap-2 pb-2 border-b border-slate-200">
                        <span
                          className="size-7 rounded-lg bg-white border border-slate-200 text-[#0B2545] flex items-center justify-center shrink-0"
                          aria-hidden="true"
                        >
                          <FileText className="w-3.5 h-3.5" />
                        </span>
                        <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#0B2545]">
                          Incident Overview
                        </h3>
                      </div>

                      <dl className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-3 text-xs">
                        <div>
                          <dt className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                            Primary Ticket
                          </dt>
                          <dd className="mt-0.5 font-mono font-bold text-[#0B2545]">
                            {(selectedIncident.primary_id ?? selectedIncident.member_ids[0]) ? (
                              <Link
                                to={`/officer/cases/${encodeURIComponent(
                                  selectedIncident.primary_id ?? selectedIncident.member_ids[0],
                                )}`}
                                className="hover:text-[#C2410C] hover:underline"
                              >
                                {selectedIncident.primary_id ?? selectedIncident.member_ids[0]}
                              </Link>
                            ) : (
                              '—'
                            )}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                            Department
                          </dt>
                          <dd className="mt-0.5 font-semibold text-slate-900 truncate">
                            {getDepartmentById(selectedIncident.department_id)?.department_name ??
                              selectedIncident.department_id}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                            Priority
                          </dt>
                          <dd className="mt-0.5 font-bold text-[#C2410C]">
                            {selectedIncident.priority}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                            Location
                          </dt>
                          <dd className="mt-0.5 font-semibold text-slate-900 truncate">
                            {selectedIncident.locality}, {selectedIncident.taluka}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                            Earliest Due
                          </dt>
                          <dd className="mt-0.5 font-mono font-semibold text-slate-900">
                            {selectedIncident.earliest_due_date
                              ? selectedIncident.earliest_due_date.slice(0, 10)
                              : '—'}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                            Revision Status
                          </dt>
                          <dd className="mt-0.5 font-mono font-semibold text-slate-900">
                            rev {selectedIncident.membership_revision ?? 1}
                            {selectedIncident.confirmed_revision != null
                              ? ` (confirmed ${selectedIncident.confirmed_revision})`
                              : ' (unconfirmed)'}
                          </dd>
                        </div>
                      </dl>

                      <p className="text-xs sm:text-sm text-slate-700 leading-relaxed pt-2 border-t border-slate-200/80">
                        {selectedIncident.summary}
                      </p>
                    </div>

                    {/* Member Status Breakdown */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-center">
                      <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5">
                        <p className="text-lg font-extrabold text-[#0B2545] tabular-nums">
                          {selectedIncident.affected_count ?? selectedIncident.member_ids.length}
                        </p>
                        <p className="text-[11px] font-semibold text-slate-600">Affected</p>
                      </div>
                      <div className="rounded-xl border border-blue-200 bg-blue-50 p-2.5">
                        <p className="text-lg font-extrabold text-[#0B2545] tabular-nums">
                          {memberBreakdown.resolved}
                        </p>
                        <p className="text-[11px] font-semibold text-blue-900">Resolved</p>
                      </div>
                      <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-2.5">
                        <p className="text-lg font-extrabold text-emerald-900 tabular-nums">
                          {memberBreakdown.closed}
                        </p>
                        <p className="text-[11px] font-semibold text-emerald-900">Closed</p>
                      </div>
                      <div className="rounded-xl border border-red-200 bg-red-50 p-2.5">
                        <p className="text-lg font-extrabold text-red-900 tabular-nums">
                          {memberBreakdown.reopened}
                        </p>
                        <p className="text-[11px] font-semibold text-red-900">Reopened</p>
                      </div>
                    </div>

                    {selectedIncident.conflicts && selectedIncident.conflicts.length > 0 && (
                      <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-900 space-y-1">
                        <p className="font-bold">Recorded Conflicts:</p>
                        <ul className="list-disc pl-5">
                          {selectedIncident.conflicts.map((c, i) => (
                            <li key={i}>{c}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {selectedIncident.primary_id && (
                      <Link
                        to={'/officer/cases/' + encodeURIComponent(selectedIncident.primary_id)}
                        className="inline-flex rounded-xl bg-[#0B2545] px-4 py-3 text-sm font-bold text-white"
                      >
                        {selectedIncident.status === 'Resolved' ? 'View primary ticket' : 'Manage primary ticket'} ·{' '}
                        {selectedIncident.primary_id}
                      </Link>
                    )}

                    {/* Cluster Officer Actions (for Approved / Confirmed Incidents only) */}
                    {selectedIncident.status === 'Confirmed Incident' && (
                      <IncidentClusterActions
                        incident={selectedIncident}
                        actorId={actorId}
                        onUpdated={(message, type = 'success') => {
                          setRefreshTick((t) => t + 1);
                          setFeedback({ type, text: message });
                        }}
                      />
                    )}

                    {/* Merge Control */}
                    {mergeCandidates.length > 0 && selectedIncident.status !== 'Split' && (
                      <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 flex flex-col sm:flex-row items-stretch sm:items-end gap-3">
                        <div className="flex-1">
                          <label
                            htmlFor="merge-target-select"
                            className="block text-xs font-bold text-slate-700 mb-1"
                          >
                            Merge this cluster into another Incident Group (invalidates confirmation)
                          </label>
                          <select
                            id="merge-target-select"
                            value={mergeTargetId || mergeCandidates[0]?.incident_id || ''}
                            onChange={(e) => setMergeTargetId(e.target.value)}
                            className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 bg-white text-xs text-slate-900"
                          >
                            {mergeCandidates.map((cand) => (
                              <option key={cand.incident_id} value={cand.incident_id}>
                                {cand.incident_id} — {cand.title} ({cand.member_ids.length} reports)
                              </option>
                            ))}
                          </select>
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleMerge(selectedIncident.incident_id)}
                          className="min-h-[44px] px-4 rounded-xl border border-[#0B2545] text-[#0B2545] hover:bg-slate-100 text-xs font-semibold shrink-0 cursor-pointer"
                        >
                          Merge Clusters
                        </button>
                      </div>
                    )}

                    {/* Member Cases */}
                    <div className="space-y-3">
                      <h3 className="text-sm font-extrabold text-[#0B2545]">
                        Linked Member Reports ({selectedIncident.member_ids.length})
                      </h3>
                      <div className="space-y-2.5">
                        {selectedIncident.member_ids.map((memberId) => {
                          const memberCase = getCaseById(memberId);
                          return (
                            <div
                              key={memberId}
                              className="rounded-xl border border-slate-200 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                            >
                              <div className="space-y-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <Link
                                    to={`/officer/cases/${encodeURIComponent(memberId)}`}
                                    className="min-h-[44px] inline-flex items-center px-1.5 -mx-1.5 rounded-md font-mono text-sm font-bold text-[#0B2545] hover:text-[#C2410C] hover:underline"
                                  >
                                    {memberId}
                                  </Link>
                                  {memberCase && <StatusBadge status={memberCase.status} size="sm" />}
                                  {memberCase && (
                                    <span className="text-xs text-slate-600">
                                      Filed {memberCase.submission_date}
                                    </span>
                                  )}
                                  {memberCase && (
                                    <PolicyBadge
                                      sensitive={memberCase.sensitive}
                                      identityHiding={memberCase.identity_hiding}
                                      compact
                                    />
                                  )}
                                </div>
                                {memberCase && (
                                  <p className="text-xs text-slate-600 line-clamp-1">
                                    {memberCase.complaint_text}
                                  </p>
                                )}
                              </div>

                              <div className="flex items-center gap-2 shrink-0">
                                <Link
                                  to={`/officer/cases/${encodeURIComponent(memberId)}`}
                                  className="min-h-[44px] inline-flex items-center px-3 rounded-xl bg-[#0B2545] text-white text-xs font-semibold hover:bg-[#102E54]"
                                >
                                  Inspect
                                </Link>
                                {selectedIncident.member_ids.length > 1 && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void handleSplitMember(selectedIncident.incident_id, memberId)
                                    }
                                    className="min-h-[44px] inline-flex items-center gap-1 px-3 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
                                  >
                                    <ArrowsPointingOutIcon className="w-3.5 h-3.5" aria-hidden="true" />
                                    Split
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                ) : (
                  <EmptyState
                    title="Select a proposal or incident"
                    description="Choose a pending proposal or confirmed incident from the left list to review exact members, conflicts, and actions."
                  />
                )}
              </section>
            </div>
          )}
        </div>

        {/* Deliberate "Resolve Confirmed Incident" Review Dialog */}
        <AnimatePresence>
          {resolveDialogOpen && selectedIncident && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50"
              onClick={(e) => {
                if (e.target === e.currentTarget && !resolvingIncident) {
                  setResolveDialogOpen(false);
                }
              }}
            >
              <motion.div
                role="dialog"
                aria-modal="true"
                aria-labelledby="resolve-incident-dialog-title"
                initial={{ opacity: 0, y: 12, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 8, scale: 0.97 }}
                className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-300 space-y-4 max-h-[90vh] overflow-y-auto"
              >
                <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-3">
                  <div>
                    <h2
                      id="resolve-incident-dialog-title"
                      className="text-lg font-extrabold text-[#0B2545]"
                    >
                      Resolve Confirmed Incident
                    </h2>
                    <p className="text-xs text-slate-600 mt-0.5">
                      {selectedIncident.incident_id} • Confirmed rev{' '}
                      {selectedIncident.confirmed_revision ?? selectedIncident.membership_revision ?? 1}{' '}
                      • {selectedIncident.member_ids.length} ticket(s) affected
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={resolvingIncident}
                    onClick={() => setResolveDialogOpen(false)}
                    aria-label="Close resolve incident dialog"
                    className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
                  >
                    <XMarkIcon className="w-5 h-5" />
                  </button>
                </div>

                <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950 space-y-1">
                  <p className="font-bold">
                    This marks all {selectedIncident.member_ids.length} reviewed member tickets as{' '}
                    <span className="font-mono">RESOLVED</span> (never CLOSED).
                  </p>
                  <p>
                    Each resident keeps their independent right to confirm closure or reopen their
                    own ticket. Reopening does not affect other residents.
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-1.5">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                    Exact Members Reviewed ({selectedIncident.member_ids.length})
                  </p>
                  <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
                    {selectedIncident.member_ids.map((mid) => (
                      <span
                        key={mid}
                        className="px-2 py-0.5 rounded bg-white border border-slate-300 font-mono text-[11px] font-semibold text-[#0B2545]"
                      >
                        {mid}
                      </span>
                    ))}
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="incident-resolution-note"
                    className="block text-xs font-bold text-slate-700 mb-1"
                  >
                    Verified Repair Summary (Screened before write)
                  </label>
                  <textarea
                    id="incident-resolution-note"
                    rows={3}
                    value={resolveNote}
                    onChange={(e) => setResolveNote(e.target.value)}
                    placeholder="e.g. The crew replaced the leaking pipe joint and restored normal flow."
                    className="w-full p-3 rounded-xl border border-slate-300 bg-white text-sm text-slate-900"
                  />
                  <p className="mt-1 font-mono text-[11px] text-slate-500">
                    Request ID: {resolveRequestId}
                  </p>
                </div>

                {resolveError && (
                  <div
                    role="alert"
                    className={`rounded-xl border p-3.5 text-xs space-y-2 ${
                      resolveError.conflict
                        ? 'border-amber-400 bg-amber-50 text-amber-950'
                        : 'border-red-300 bg-red-50 text-red-900'
                    }`}
                  >
                    <p className="font-bold">{resolveError.message}</p>
                    {resolveError.conflict && (
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <span>Stale revision detected. Zero tickets were updated.</span>
                        <button
                          type="button"
                          onClick={() => {
                            setResolveDialogOpen(false);
                            void handleRefreshWorkspace();
                          }}
                          className="min-h-[36px] px-3 rounded-lg bg-[#0B2545] text-white font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <ArrowPathIcon className="w-3.5 h-3.5" aria-hidden="true" />
                          Refresh &amp; Reconfirm
                        </button>
                      </div>
                    )}
                  </div>
                )}

                <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2 border-t border-slate-200">
                  <button
                    type="button"
                    disabled={resolvingIncident}
                    onClick={() => setResolveDialogOpen(false)}
                    className="min-h-[44px] px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-bold cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={resolvingIncident || Boolean(resolveError?.conflict)}
                    onClick={() => void handleSubmitIncidentResolve()}
                    className="min-h-[44px] px-5 rounded-xl bg-[#C2410C] hover:bg-[#9A3412] disabled:bg-slate-300 disabled:text-slate-600 disabled:cursor-not-allowed text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <CheckCircleIcon className="w-4 h-4" aria-hidden="true" />
                    <span>
                      {resolvingIncident
                        ? 'Resolving…'
                        : `Confirm Resolve (${selectedIncident.member_ids.length} tickets)`}
                    </span>
                  </button>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </OfficerLayout>
    </RequireRole>
  );
}
