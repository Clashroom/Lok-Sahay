import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { motion } from 'motion/react';
import { CIVIC_SPRING } from '../../lib/motion';
import {
  ArrowsPointingOutIcon,
  CheckBadgeIcon,
  RectangleGroupIcon,
} from '@heroicons/react/24/outline';
import OfficerLayout from '../../components/layout/OfficerLayout';
import {
  AiSuggestionLabel,
  EmptyState,
  PolicyBadge,
  RequireRole,
  StatusBadge,
} from '../../components/shared';
import {
  confirmIncidentGroup,
  getCaseById,
  getDepartmentById,
  getDuplicateWindowDays,
  getIncidentById,
  getIncidentGroups,
  mergeIncidentGroups,
  splitIncidentMember,
} from '../../services/dataRepo';
import { getSession } from '../../services/authSession';
import type { IncidentGroup } from '../../types/domain';

type IncidentFilter = 'ALL' | IncidentGroup['status'];

export default function IncidentsPage() {
  const { id } = useParams<{ id?: string }>();
  const navigate = useNavigate();
  const decodedId = id ? decodeURIComponent(id) : '';

  const [statusFilter, setStatusFilter] = useState<IncidentFilter>('ALL');
  const [refreshTick, setRefreshTick] = useState(0);
  const [mergeTargetId, setMergeTargetId] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);

  const session = getSession();
  const windowDays = getDuplicateWindowDays();
  const actorId = session?.user_id ?? 'OFF-NANDED-01';

  const incidents = useMemo(() => {
    void refreshTick;
    return getIncidentGroups();
  }, [refreshTick]);

  const filteredIncidents = useMemo(() => {
    if (statusFilter === 'ALL') return incidents;
    return incidents.filter((inc) => inc.status === statusFilter);
  }, [incidents, statusFilter]);

  const selectedIncident = useMemo(() => {
    void refreshTick;
    if (decodedId) {
      return getIncidentById(decodedId);
    }
    return filteredIncidents[0] ?? null;
  }, [decodedId, filteredIncidents, refreshTick]);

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
        inc.status !== 'Resolved'
    );
  }, [incidents, selectedIncident]);

  const handleConfirmCluster = async (incidentId: string) => {
    const updated = await confirmIncidentGroup(incidentId, actorId);
    if (updated) {
      setRefreshTick((t) => t + 1);
      setFeedback(`Confirmed incident cluster ${updated.incident_id} (${updated.member_ids.length} linked grievances).`);
    }
  };

  const handleSplitMember = async (incidentId: string, grievanceId: string) => {
    const updated = await splitIncidentMember(incidentId, grievanceId, actorId);
    if (updated) {
      setRefreshTick((t) => t + 1);
      setFeedback(`Split ${grievanceId} out of cluster ${incidentId} into standalone triage.`);
    }
  };

  const handleMerge = async (sourceId: string) => {
    const target = mergeTargetId || mergeCandidates[0]?.incident_id;
    if (!target) return;
    const updated = await mergeIncidentGroups(sourceId, target, actorId);
    if (updated) {
      setRefreshTick((t) => t + 1);
      setMergeTargetId('');
      setFeedback(`Merged ${sourceId} into ${updated.incident_id}.`);
      navigate(`/officer/incidents/${encodeURIComponent(updated.incident_id)}`);
    }
  };

  return (
    <RequireRole allowedRoles={['officer', 'admin']}>
      <OfficerLayout
        title="Duplicate & Incident Clusters"
        subtitle={windowDays
          ? `Duplicate Agent groups similar reports in the same category and locality within ${windowDays} days of the first filing.`
          : 'AI-suggested grievance clusters grouped by locality, category, and issue similarity'}
        actions={
          <AiSuggestionLabel
            text="AI Suggestion"
            detail="Confirm, split, or merge clusters"
            tone="info"
          />
        }
      >
        <div className="space-y-5">
          {feedback && (
            <div
              role="status"
              aria-live="polite"
              className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-900 flex items-center justify-between gap-3"
            >
              <span>{feedback}</span>
              <button
                type="button"
                onClick={() => setFeedback(null)}
                className="min-h-[44px] px-2 text-xs font-bold hover:underline"
              >
                Dismiss
              </button>
            </div>
          )}

          {/* Status Filter Strip */}
          <div
            className="flex flex-wrap gap-2"
            role="tablist"
            aria-label="Incident status filter"
            onKeyDown={(e) => {
              const statuses = ['ALL', 'Unconfirmed Cluster', 'Confirmed Incident', 'Split', 'Resolved'] as const;
              const idx = statuses.indexOf(statusFilter);
              if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
                e.preventDefault();
                const nextIdx =
                  e.key === 'ArrowRight'
                    ? (idx + 1) % statuses.length
                    : (idx - 1 + statuses.length) % statuses.length;
                setStatusFilter(statuses[nextIdx]);
              }
            }}
          >
            {(['ALL', 'Unconfirmed Cluster', 'Confirmed Incident', 'Split', 'Resolved'] as const).map(
              (status) => {
                const active = statusFilter === status;
                return (
                  <button
                    key={status}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    tabIndex={active ? 0 : -1}
                    onClick={() => setStatusFilter(status)}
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
                    <span className="relative z-10">
                      {status === 'ALL' ? `All Clusters (${incidents.length})` : status}
                    </span>
                  </button>
                );
              }
            )}
          </div>

          {incidents.length === 0 ? (
            <EmptyState
              title="No incident clusters available"
              description="Duplicate clusters will appear here when multiple citizens report the same civic issue in a locality."
              actionLabel="Back to Dashboard"
              actionTo="/officer"
            />
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Left List */}
              <section
                aria-label="Incident clusters list"
                className="lg:col-span-5 space-y-3"
              >
                {filteredIncidents.map((inc) => {
                  const isSelected = selectedIncident?.incident_id === inc.incident_id;
                  const dept = getDepartmentById(inc.department_id);
                  return (
                    <button
                      key={inc.incident_id}
                      type="button"
                      onClick={() =>
                        navigate(`/officer/incidents/${encodeURIComponent(inc.incident_id)}`)
                      }
                      className={`w-full text-left rounded-2xl border p-4 transition-colors space-y-2 ${
                        isSelected
                          ? 'border-[#C2410C] bg-orange-50/40 shadow-xs'
                          : 'border-slate-200 bg-white hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono text-xs font-extrabold text-[#0B2545]">
                          {inc.incident_id}
                        </span>
                        <StatusBadge status={inc.status} size="sm" />
                      </div>
                      <h2 className="text-sm font-bold text-slate-900">{inc.title}</h2>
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
              </section>

              {/* Right Detail Panel */}
              <section aria-label="Selected incident cluster detail" className="lg:col-span-7">
                {selectedIncident ? (
                  <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs space-y-5">
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <RectangleGroupIcon className="w-5 h-5 text-[#C2410C]" aria-hidden="true" />
                          <span className="font-mono text-sm font-extrabold text-[#0B2545]">
                            {selectedIncident.incident_id}
                          </span>
                          <StatusBadge status={selectedIncident.status} size="sm" />
                        </div>
                        <h2 className="text-lg font-extrabold text-[#0B2545]">
                          {selectedIncident.title}
                        </h2>
                        <p className="text-xs text-slate-600">
                          {selectedIncident.category} • {selectedIncident.subcategory} •{' '}
                          {selectedIncident.locality}, {selectedIncident.taluka}
                        </p>
                      </div>

                      {selectedIncident.status === 'Unconfirmed Cluster' && (
                        <button
                          type="button"
                          onClick={() => handleConfirmCluster(selectedIncident.incident_id)}
                          className="min-h-[44px] inline-flex items-center gap-1.5 px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold shrink-0"
                        >
                          <CheckBadgeIcon className="w-4 h-4" aria-hidden="true" />
                          Confirm Incident Group
                        </button>
                      )}
                    </div>

                    <p className="text-sm text-slate-700 bg-slate-50 border border-slate-200 rounded-xl p-3.5">
                      {selectedIncident.summary}
                    </p>

                    {selectedIncident.primary_id && (
                      <Link to={'/officer/cases/' + encodeURIComponent(selectedIncident.primary_id)}
                        className="inline-flex rounded-xl bg-[#0B2545] px-4 py-3 text-sm font-bold text-white">
                        {selectedIncident.status === 'Resolved' ? 'View resolved ticket' : 'Manage all active reports'} · {selectedIncident.primary_id}
                      </Link>
                    )}

                    {/* Merge Control */}
                    {mergeCandidates.length > 0 && selectedIncident.status !== 'Split' && (
                      <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 flex flex-col sm:flex-row items-stretch sm:items-end gap-3">
                        <div className="flex-1">
                          <label
                            htmlFor="merge-target-select"
                            className="block text-xs font-bold text-slate-700 mb-1"
                          >
                            Merge this cluster into another Incident Group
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
                          onClick={() => handleMerge(selectedIncident.incident_id)}
                          className="min-h-[44px] px-4 rounded-xl border border-[#0B2545] text-[#0B2545] hover:bg-slate-100 text-xs font-semibold shrink-0"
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
                                  {memberCase && <span className="text-xs text-slate-600">Filed {memberCase.submission_date}</span>}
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
                                      handleSplitMember(selectedIncident.incident_id, memberId)
                                    }
                                    className="min-h-[44px] inline-flex items-center gap-1 px-3 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700"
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
                    title="Select an incident cluster"
                    description="Choose a cluster from the left list to inspect linked reports, confirm, split, or merge."
                  />
                )}
              </section>
            </div>
          )}
        </div>
      </OfficerLayout>
    </RequireRole>
  );
}
