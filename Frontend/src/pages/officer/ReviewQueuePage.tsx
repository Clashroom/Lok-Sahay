import { useWorkspaceVersion } from '../../context/WorkspaceVersion';
import { ENABLE_BACKEND_API } from '../../config/siteConfig';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { CIVIC_EASE, CIVIC_SPRING } from '../../lib/motion';
import {
  CheckCircleIcon,
  ShieldExclamationIcon,
  ArrowPathIcon,
} from '@heroicons/react/24/outline';
import OfficerLayout from '../../components/layout/OfficerLayout';
import { prioritizeRain } from '../../lib/rainTriage';
import {
  AiSuggestionLabel,
  ConfidenceMeter,
  EmptyState,
  PolicyBadge,
  RequireRole,
  SlaProgress,
  StatusBadge,
} from '../../components/shared';
import {
  approveCase,
  getCategoryById,
  getDepartmentById,
  getDepartmentOfficers,
  isReviewerDesk,
  getDepartments,
  getHistoryCases,
  reassignCase,
} from '../../services/dataRepo';
import { getSession } from '../../services/authSession';
import type { HistoryCaseRow } from '../../types/domain';

type ReviewTab = 'all' | 'sensitive' | 'low_confidence' | 'reopened';

export default function ReviewQueuePage() {
  const workspaceVersion = useWorkspaceVersion();
  const [activeTab, setActiveTab] = useState<ReviewTab>('all');
  const [refreshTick, setRefreshTick] = useState(0);
  const [statusMessage, setStatusMessage] = useState<{ text: string; viewId?: string } | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [reassignTargetId, setReassignTargetId] = useState<string | null>(null);
  const [reassignDeptId, setReassignDeptId] = useState<string>('D001');
  const [assignee, setAssignee] = useState('');
  const [visibleLimit, setVisibleLimit] = useState(30);
  const prefersReduced = useReducedMotion();

  const departments = useMemo(() => getDepartments(), []);
  const session = getSession();
  const actorId = session?.user_id ?? 'OFF-NANDED-01';

  const allCases = useMemo(() => {
    void refreshTick;
    return getHistoryCases().filter(row => !row.parallel_only && !row.routing_locked && !row.escalation_hold);
  }, [refreshTick, workspaceVersion]);

  const queueItems = useMemo(() => {
    const openOrReview = allCases.filter(
      (row) => row.status !== 'Closed' && row.status !== 'Resolved'
    );

    const isSensitive = (row: HistoryCaseRow) => row.sensitive || row.identity_hiding;
    const isLowConf = (row: HistoryCaseRow) =>
      typeof row.ai_confidence === 'number' && row.ai_confidence < 0.75;
    const isReopened = (row: HistoryCaseRow) => row.status === 'Reopened';

    const needsReview = prioritizeRain(openOrReview.filter(
      (row) => row.road_check?.good === false || isSensitive(row) || isLowConf(row) || isReopened(row) || row.status === 'Submitted' || row.status === 'Received'
    ));

    if (activeTab === 'sensitive') return needsReview.filter(isSensitive);
    if (activeTab === 'low_confidence') return needsReview.filter(isLowConf);
    if (activeTab === 'reopened') return needsReview.filter(isReopened);
    return needsReview;
  }, [allCases, activeTab]);

  const counts = useMemo(() => {
    const openOrReview = allCases.filter(
      (row) => row.status !== 'Closed' && row.status !== 'Resolved'
    );
    const needsReview = openOrReview.filter(
      (row) =>
        row.road_check?.good === false ||
        row.sensitive ||
        row.identity_hiding ||
        (typeof row.ai_confidence === 'number' && row.ai_confidence < 0.75) ||
        row.status === 'Reopened' ||
        row.status === 'Submitted' ||
        row.status === 'Received'
    );
    return {
      all: needsReview.length,
      sensitive: needsReview.filter((r) => r.sensitive || r.identity_hiding).length,
      low_confidence: needsReview.filter(
        (r) => typeof r.ai_confidence === 'number' && r.ai_confidence < 0.75
      ).length,
      reopened: needsReview.filter((r) => r.status === 'Reopened').length,
    };
  }, [allCases]);

  const handleApprove = async (row: HistoryCaseRow) => {
    const updated = await approveCase(
      row.grievance_id,
      actorId,
      'Routing suggestion verified and approved by officer from Review Queue.'
    );
    if (updated) {
      setSelectedIds((prev) => {
        if (!prev.has(row.grievance_id)) return prev;
        const next = new Set(prev);
        next.delete(row.grievance_id);
        return next;
      });
      setRefreshTick((t) => t + 1);
      setStatusMessage({
        text: `Approved routing for ${row.grievance_id} (${row.subcategory}). Status updated to ${updated.status}.`,
        viewId: row.grievance_id,
      });
    }
  };

  const toggleSelectRow = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const handleBatchApprove = async () => {
    if (selectedIds.size === 0) return;
    let approvedCount = 0;
    let lastId: string | undefined;
    for (const id of selectedIds) {
      const updated = await approveCase(
        id,
        actorId,
        'Batch-approved routing from Officer Review Queue.'
      );
      if (updated) {
        approvedCount += 1;
        lastId = id;
      }
    }
    setSelectedIds(new Set());
    setRefreshTick((t) => t + 1);
    if (approvedCount > 0) {
      setStatusMessage({
        text: `Batch approved ${approvedCount} ${approvedCount === 1 ? 'case' : 'cases'} in Review Queue.`,
        viewId: approvedCount === 1 ? lastId : undefined,
      });
    }
  };

  const handleReassignSubmit = async (row: HistoryCaseRow) => {
    const updated = await reassignCase(row.grievance_id, reassignDeptId, assignee || undefined, actorId);
    if (updated) {
      setReassignTargetId(null);
      setRefreshTick((t) => t + 1);
      const dept = getDepartmentById(reassignDeptId);
      setStatusMessage({
        text: `Reassigned ${row.grievance_id} to ${dept?.department_name ?? reassignDeptId}.`,
        viewId: row.grievance_id,
      });
    }
  };

  const tabs: Array<{ id: ReviewTab; label: string; count: number }> = [
    { id: 'all', label: 'All Needs Review', count: counts.all },
    { id: 'sensitive', label: 'Sensitive', count: counts.sensitive },
    { id: 'low_confidence', label: 'Low-Confidence', count: counts.low_confidence },
    { id: 'reopened', label: 'Escalated', count: counts.reopened },
  ];

  return (
    <RequireRole allowedRoles={['officer', 'admin']}>
      <OfficerLayout
        title="Human-in-the-Loop Review Queue"
        subtitle="Verify routing suggestions, handle sensitive/protected grievances, and triage reopened cases"
      >
        <div className="space-y-5">
          {/* Live feedback banner */}
          <AnimatePresence initial={false}>
            {statusMessage && (
              <motion.div
                key={statusMessage.text}
                initial={prefersReduced ? false : { opacity: 0, y: -6, height: 0 }}
                animate={{ opacity: 1, y: 0, height: 'auto' }}
                exit={prefersReduced ? undefined : { opacity: 0, y: -4, height: 0 }}
                transition={{ duration: 0.22, ease: CIVIC_EASE }}
                className="overflow-hidden"
              >
                <div
                  role="status"
                  aria-live="polite"
                  className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-900 flex flex-wrap items-center justify-between gap-3"
                >
                  <span>{statusMessage.text}</span>
                  <div className="flex items-center gap-2">
                    {statusMessage.viewId && (
                      <Link
                        to={`/officer/cases/${encodeURIComponent(statusMessage.viewId)}`}
                        className="min-h-[44px] inline-flex items-center px-3 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold"
                      >
                        View Case
                      </Link>
                    )}
                    <button
                      type="button"
                      onClick={() => setStatusMessage(null)}
                      className="min-h-[44px] px-2 text-xs font-bold text-emerald-800 hover:underline cursor-pointer"
                    >
                      Dismiss
                    </button>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Batch Approve Bar */}
          <AnimatePresence>
            {selectedIds.size > 0 && (
              <motion.div
                role="region"
                aria-label="Batch triage actions"
                initial={prefersReduced ? false : { opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={prefersReduced ? undefined : { opacity: 0, y: -6 }}
                transition={{ duration: 0.2, ease: CIVIC_EASE }}
                className="rounded-xl border border-[#0B2545]/20 bg-[#0B2545] text-white px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 shadow-sm"
              >
                <span className="text-sm font-semibold">
                  {selectedIds.size} non-sensitive {selectedIds.size === 1 ? 'case' : 'cases'} selected
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleBatchApprove}
                    className="min-h-[44px] inline-flex items-center gap-1.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 active:scale-[0.98] text-white text-xs font-bold transition-[background-color,transform] duration-150 cursor-pointer"
                  >
                    <CheckCircleIcon className="w-4 h-4" aria-hidden="true" />
                    Approve Selected ({selectedIds.size})
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedIds(new Set())}
                    className="min-h-[44px] px-3 rounded-xl border border-white/30 hover:bg-white/10 text-xs font-semibold text-white cursor-pointer"
                  >
                    Clear
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Filter Tabs */}
          <div
            role="tablist"
            aria-label="Review queue categories"
            onKeyDown={(e) => {
              const ids = tabs.map((t) => t.id);
              const idx = ids.indexOf(activeTab);
              if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
                e.preventDefault();
                const nextIdx =
                  e.key === 'ArrowRight'
                    ? (idx + 1) % ids.length
                    : (idx - 1 + ids.length) % ids.length;
                setActiveTab(ids[nextIdx]);
                setSelectedIds(new Set());
                setVisibleLimit(30);
              }
            }}
            className="flex flex-wrap gap-2"
          >
            {tabs.map((tab) => {
              const selected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  id={`review-tab-${tab.id}`}
                  role="tab"
                  type="button"
                  aria-selected={selected}
                  aria-controls="review-queue-panel"
                  tabIndex={selected ? 0 : -1}
                  onClick={() => {
                    setActiveTab(tab.id);
                    setSelectedIds(new Set());
                    setVisibleLimit(30);
                  }}
                  className={`relative min-h-[44px] px-4 py-2 rounded-xl text-sm font-semibold border transition-colors cursor-pointer ${
                    selected
                      ? 'text-white border-[#0B2545]'
                      : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  {selected && (
                    <motion.span
                      layoutId="review-tab-pill"
                      transition={CIVIC_SPRING}
                      aria-hidden="true"
                      className="absolute inset-0 rounded-[11px] bg-[#0B2545]"
                    />
                  )}
                  <span className="relative z-10">
                    {tab.label} ({tab.count})
                  </span>
                </button>
              );
            })}
          </div>

          {/* Queue Cards */}
          {queueItems.length === 0 ? (
            <EmptyState
              title="No cases in this review queue"
              description="All cases matching this filter have already been verified or resolved."
              actionLabel="View All Cases"
              actionTo="/officer"
            />
          ) : (
            <div className="space-y-4">
              {queueItems.slice(0, visibleLimit).map((row) => {
                const dept = getDepartmentById(row.department_id);
                const catRule = getCategoryById(row.category_id);
                const isProtected = row.sensitive || row.identity_hiding;
                const hasCalibratedConfidence =
                  !ENABLE_BACKEND_API && typeof row.ai_confidence === 'number';
                const isReassigning = reassignTargetId === row.grievance_id;
                const priorityFloor = row.priority_floor ?? catRule?.default_priority ?? row.priority;
                const agreementLabel =
                  row.agreement_label ??
                  (row.reason_codes?.includes('PROTECTED_POLICY_RULE') || isProtected
                    ? 'Protected policy rule'
                    : row.reason_codes?.includes('ROUTINE_CATEGORY_MATCH')
                      ? 'Needs review'
                      : undefined);
                const formattedReasons = (row.reason_codes ?? []).map((code) =>
                  code.toLowerCase().replaceAll('_', ' '),
                );

                return (
                  <article
                    key={row.grievance_id}
                    className={`rounded-2xl border bg-white p-5 shadow-xs space-y-4 ${
                      isProtected ? 'border-orange-300' : 'border-slate-200'
                    }`}
                  >
                    <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                      <div className="space-y-2 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          {!isProtected && (
                            <label
                              className="min-h-[44px] inline-flex items-center gap-1.5 px-2 -ml-2 rounded-lg hover:bg-slate-50 cursor-pointer"
                              title={`Select ${row.grievance_id} for batch approval`}
                            >
                              <input
                                type="checkbox"
                                checked={selectedIds.has(row.grievance_id)}
                                onChange={() => toggleSelectRow(row.grievance_id)}
                                aria-label={`Select ${row.grievance_id} for batch approval`}
                                className="w-4 h-4 rounded border-slate-300 text-[#0B2545] focus:ring-[#C2410C]"
                              />
                              <span className="sr-only">Select {row.grievance_id}</span>
                            </label>
                          )}
                          <Link
                            to={`/officer/cases/${encodeURIComponent(row.grievance_id)}`}
                            className="min-h-[44px] inline-flex items-center px-1.5 -mx-1.5 rounded-md font-mono text-base font-extrabold text-[#0B2545] hover:text-[#C2410C] hover:underline"
                          >
                            {row.grievance_id}
                          </Link>
                          {row.incident_id && (
                            <Link className="text-xs font-bold underline text-blue-800" to={'/officer/incidents/' + encodeURIComponent(row.incident_id)}>
                              {row.incident_id} · Actions apply to this ticket only
                            </Link>
                          )}
                          <StatusBadge status={row.status} size="sm" />
                          <PolicyBadge
                            sensitive={row.sensitive}
                            identityHiding={row.identity_hiding}
                            needsReview={!isProtected}
                            duplicate={Boolean(row.incident_id)}
                            compact
                          />
                        </div>

                        <p className="text-sm text-slate-800 leading-relaxed line-clamp-2">
                          {row.complaint_text}
                        </p>

                        {/* Phase 2 Policy, Agreement & Review Reason Strip */}
                        <div className="flex flex-wrap items-center gap-1.5 text-xs">
                          {row.policy_version && (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-slate-100 border border-slate-300 font-mono font-semibold text-slate-800">
                              Rule: {row.policy_version}
                            </span>
                          )}
                          <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-blue-50 border border-blue-200 font-semibold text-[#0B2545]">
                            Priority floor: {priorityFloor}
                          </span>
                          <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-slate-50 border border-slate-200 font-semibold text-slate-700 tabular-nums">
                            {row.sla_days}d SLA
                          </span>
                          {agreementLabel && (
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded-md border font-semibold ${
                                agreementLabel === 'Both methods agree'
                                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                                  : isProtected
                                    ? 'bg-orange-50 border-orange-300 text-[#9A3412]'
                                    : 'bg-amber-50 border-amber-200 text-amber-950'
                              }`}
                            >
                              {agreementLabel}
                            </span>
                          )}
                          {row.gate_outcome && (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-slate-50 border border-slate-200 font-mono text-[11px] font-semibold text-slate-700">
                              {row.gate_outcome.replaceAll('_', ' ')}
                            </span>
                          )}
                          {formattedReasons.map((reason, idx) => (
                            <span
                              key={`${row.grievance_id}-rc-${idx}`}
                              className="inline-flex items-center px-2 py-0.5 rounded-md bg-amber-50/70 border border-amber-200 text-[11px] font-medium text-amber-950 capitalize"
                            >
                              {reason}
                            </span>
                          ))}
                        </div>

                        {row.road_check?.good === false && <p className="text-sm text-orange-900">Road evidence needs human review: {[...row.road_check.concerns, ...row.road_check.uncertain].join(' ')}</p>}
                        {(row.review_reason || row.ai_rationale) && (
                          <p className="text-xs font-medium text-amber-900">
                            Review reason:{' '}
                            {(row.review_reason || row.ai_rationale || '').replaceAll('_', ' ')}
                          </p>
                        )}

                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                          <span>
                            <strong className="text-slate-800">Category:</strong>{' '}
                            {row.category} — {row.subcategory}
                          </span>
                          <span>
                            <strong className="text-slate-800">Department:</strong>{' '}
                            {dept?.department_name ?? row.department_id}
                          </span>
                          <span>
                            <strong className="text-slate-800">Location:</strong>{' '}
                            {row.broad_location_locality}, {row.broad_location_taluka}
                          </span>
                        </div>
                      </div>

                      <div className="w-full lg:w-64 shrink-0 space-y-3">
                        {hasCalibratedConfidence ? (
                          <ConfidenceMeter
                            confidence={row.ai_confidence as number}
                            label="Category Confidence (Demo)"
                            threshold={75}
                            compact
                          />
                        ) : (
                          <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs space-y-0.5">
                            <p className="font-bold text-[#0B2545]">Category Confidence</p>
                            <p className="text-slate-600">
                              {row.ai_confidence == null
                                ? 'Confidence unavailable'
                                : row.agreement_label ?? 'Human review'}
                            </p>
                            {row.agreement_label && row.ai_confidence == null && (
                              <p className="text-[11px] font-semibold text-amber-900">
                                {row.agreement_label}
                              </p>
                            )}
                          </div>
                        )}
                        {row.sla_risk && row.sla_risk.band !== 'NONE' && (
                          <div
                            className={`rounded-xl border px-3 py-2 text-xs space-y-1 ${
                              row.sla_risk.band === 'BREACHED'
                                ? 'border-red-300 bg-red-50 text-red-950'
                                : row.sla_risk.band === 'HIGH'
                                  ? 'border-orange-300 bg-orange-50 text-orange-950'
                                  : row.sla_risk.band === 'WATCH'
                                    ? 'border-amber-300 bg-amber-50 text-amber-950'
                                    : 'border-emerald-200 bg-emerald-50 text-emerald-950'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-extrabold">
                                SLA Risk: {row.sla_risk.band}
                              </span>
                              <span className="font-mono text-[11px] font-bold tabular-nums">
                                {row.sla_risk.score} pts · {row.sla_risk.ruleVersion}
                              </span>
                            </div>
                            <p className="text-[11px] font-semibold">
                              Official priority: {row.priority} (separate)
                            </p>
                            {row.sla_risk.explanation && (
                              <p className="text-[11px] leading-snug">{row.sla_risk.explanation}</p>
                            )}
                            {row.sla_risk.suggestedAction && (
                              <p className="text-[11px] font-bold">
                                Next: {row.sla_risk.suggestedAction}
                              </p>
                            )}
                          </div>
                        )}
                        <SlaProgress
                          slaHours={row.sla_days * 24}
                          createdIso={row.sla_started_at ?? row.submission_date}
                          status={row.status}
                          compact
                        />
                      </div>
                    </div>

                    {/* Inline Reassign Panel */}
                    <AnimatePresence initial={false}>
                      {isReassigning && (
                        <motion.div
                          key={`reassign-panel-${row.grievance_id}`}
                          initial={prefersReduced ? false : { opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: 'auto' }}
                          exit={prefersReduced ? undefined : { opacity: 0, height: 0 }}
                          transition={{ duration: 0.22, ease: CIVIC_EASE }}
                          className="overflow-hidden"
                        >
                          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 flex flex-col lg:flex-row items-stretch lg:items-end gap-3">
                            <div className="min-w-0 flex-1">
                              <label
                                htmlFor={`reassign-${row.grievance_id}`}
                                className="block text-xs font-bold text-slate-700 mb-1"
                              >
                                Select Target Department
                              </label>
                              <select
                                id={`reassign-${row.grievance_id}`}
                                value={reassignDeptId}
                                onChange={(e) => { setReassignDeptId(e.target.value); setAssignee(''); }}
                                className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 bg-white text-sm text-slate-900"
                              >
                                {departments.map((d) => (
                                  <option key={d.department_id} value={d.department_id}
                                    disabled={row.parallel_branches?.some(b => b.departmentId === d.department_id && b.status === 'active')}>
                                    {d.department_id} — {d.department_name}
                                  </option>
                                ))}
                              </select>
                            </div>
                            <label className="min-w-0 flex-1 text-xs font-bold text-slate-700">Assignee {row.sla_cycle ? '(Required)' : '(Optional)'}
                              <select value={assignee} onChange={e => setAssignee(e.target.value)}
                                className="mt-1 block w-full min-h-11 rounded-xl border border-slate-300 bg-white px-3 text-sm font-normal">
                                <option value="">{row.sla_cycle ? 'Select an eligible officer' : 'Department duty desk'}</option>
                                {getDepartmentOfficers(reassignDeptId, row.sla_cycle ? row.escalation_level : 0).map(o => <option key={o.id} value={o.id}>{o.id} — {o.displayName}</option>)}
                              </select>
                            </label>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => handleReassignSubmit(row)}
                                disabled={!!row.sla_cycle && !assignee}
                                className="min-h-[44px] px-4 rounded-xl bg-[#0B2545] hover:bg-[#102E54] text-white text-xs font-semibold cursor-pointer transition-colors"
                              >
                                Confirm Reassign
                              </button>
                              <button
                                type="button"
                                onClick={() => setReassignTargetId(null)}
                                className="min-h-[44px] px-3 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>

                    {/* Action Footer */}
                    <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs text-slate-600">
                        {isProtected
                          ? 'Protected case: requires human officer inspection & manual resolution'
                          : 'Routing recommendation ready for officer sign-off'}
                      </span>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleApprove(row)}
                          className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold transition-colors"
                        >
                          <CheckCircleIcon className="w-4 h-4" aria-hidden="true" />
                          Approve Routing
                        </button>
                        {!isReviewerDesk() && <button
                          type="button"
                          onClick={() => {
                            setReassignTargetId(isReassigning ? null : row.grievance_id);
                            setAssignee('');
                            setReassignDeptId(row.department_id);
                          }}
                          className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-[#0B2545] text-xs font-semibold transition-colors"
                        >
                          <ArrowPathIcon className="w-4 h-4" aria-hidden="true" />
                          Reassign Dept
                        </button>}
                        <Link
                          to={`/officer/cases/${encodeURIComponent(row.grievance_id)}`}
                          className="min-h-[44px] inline-flex items-center px-3.5 rounded-xl bg-[#0B2545] hover:bg-[#102E54] text-white text-xs font-semibold transition-colors"
                        >
                          Inspect & Override
                        </Link>
                      </div>
                    </div>
                  </article>
                );
              })}

              {queueItems.length > visibleLimit && (
                <div className="flex items-center justify-center pt-2">
                  <button
                    type="button"
                    onClick={() => setVisibleLimit((prev) => prev + 30)}
                    className="min-h-[44px] px-5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs sm:text-sm font-bold text-[#0B2545] transition-colors cursor-pointer"
                  >
                    Show More ({queueItems.length - visibleLimit} remaining)
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Policy Safeguard Disclaimer (Bottom of Page) */}
          <div
            role="note"
            className="rounded-2xl border border-orange-200 bg-orange-50/70 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          >
            <div className="flex items-start gap-3">
              <ShieldExclamationIcon className="w-5 h-5 text-[#C2410C] shrink-0 mt-0.5" aria-hidden="true" />
              <div className="space-y-1">
                <p className="text-sm font-bold text-[#9A3412]">
                  Mandatory Human Officer Gate on Sensitive & Low-Confidence Cases
                </p>
                <p className="text-xs text-slate-700 leading-relaxed">
                  All AI classifications and priority tags are advisory recommendations only. AI auto-closure is permanently disabled on sensitive or identity-protected grievances.
                </p>
              </div>
            </div>
            <AiSuggestionLabel
              text="AI Suggestion"
              detail="Advisory routing"
              tone="warning"
              className="shrink-0"
            />
          </div>
        </div>
      </OfficerLayout>
    </RequireRole>
  );
}
