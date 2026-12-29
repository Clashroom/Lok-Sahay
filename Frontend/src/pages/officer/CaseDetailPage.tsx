import { ENABLE_BACKEND_API } from '../../config/siteConfig';
import { useMemo, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  ArrowLeftIcon,
  CheckCircleIcon,
  ChevronDownIcon,
  ExclamationTriangleIcon,
  RectangleGroupIcon,
  ShieldExclamationIcon,
} from '@heroicons/react/24/outline';
import { CIVIC_EASE, CIVIC_SPRING } from '../../lib/motion';
import CaseMemory from '../../components/officer/CaseMemory';
import OfficerLayout from '../../components/layout/OfficerLayout';
import AdminLayout from '../../components/layout/AdminLayout';
import {
  AgentTimeline,
  AiSuggestionLabel,
  ConfidenceMeter,
  ErrorState,
  EvidenceCard,
  MaskedField,
  PolicyBadge,
  RequireRole,
  SlaProgress,
  StatusBadge,
  type AgentTimelineStep,
} from '../../components/shared';
import CaseEvidencePanel from '../../components/officer/CaseEvidencePanel';
import {
  approveCase,
  getCaseById,
  getCaseExplainability,
  getCategories,
  getCategoryById,
  getDepartmentById,
  getDepartments,
  overrideCase,
  reassignCase,
  resolveCase,
  savePartialClosure,
} from '../../services/dataRepo';
import { getSession } from '../../services/authSession';
import type { PriorityLevel } from '../../types/domain';

export default function CaseDetailPage() {
  const { id } = useParams<{ id: string }>();
  const decodedId = id ? decodeURIComponent(id) : '';

  const [refreshTick, setRefreshTick] = useState(0);
  const [actionBanner, setActionBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );
  const [overrideOpen, setOverrideOpen] = useState(false);
  const [reassignOpen, setReassignOpen] = useState(false);
  const prefersReduced = useReducedMotion();

  const session = getSession();
  const actorId = session?.user_id ?? 'OFF-NANDED-01';

  const caseRow = useMemo(() => {
    void refreshTick;
    return decodedId ? getCaseById(decodedId) : null;
  }, [decodedId, refreshTick]);

  const explainability = useMemo(() => {
    void refreshTick;
    return decodedId ? getCaseExplainability(decodedId) : null;
  }, [decodedId, refreshTick]);

  const categories = useMemo(() => getCategories(), []);
  const groupedCategories = useMemo(() => {
    const groups = new Map<string, typeof categories>();
    for (const c of categories) {
      const list = groups.get(c.category) ?? [];
      list.push(c);
      groups.set(c.category, list);
    }
    return Array.from(groups.entries());
  }, [categories]);
  const departments = useMemo(() => getDepartments(), []);

  // Form states (null = inherit current caseRow value)
  const [overrideCatId, setOverrideCatId] = useState<string | null>(null);
  const [overridePriority, setOverridePriority] = useState<PriorityLevel | null>(null);
  const [overrideDeptId, setOverrideDeptId] = useState<string | null>(null);
  const [overrideReason, setOverrideReason] = useState('');

  const [reassignDeptId, setReassignDeptId] = useState<string | null>(null);
  const [reassignAssignee, setReassignAssignee] = useState<string | null>(null);

  const [resolutionText, setResolutionText] = useState('');
  const [prevDecodedId, setPrevDecodedId] = useState(decodedId);

  if (prevDecodedId !== decodedId) {
    setPrevDecodedId(decodedId);
    setOverrideCatId(null);
    setOverridePriority(null);
    setOverrideDeptId(null);
    setOverrideReason('');
    setReassignDeptId(null);
    setReassignAssignee(null);
    setResolutionText('');
    setActionBanner(null);
  }

  const isTerminalStatus = caseRow?.status === 'Closed' || caseRow?.status === 'Resolved';

  const isAdmin = getSession()?.role === 'admin';
  const Layout = isAdmin ? AdminLayout : OfficerLayout;

  if (!caseRow) {
    return (
      <RequireRole allowedRoles={['officer', 'admin']}>
        <Layout title="Case Not Found" subtitle="Unable to locate requested grievance">
          <ErrorState
            title={`Grievance "${decodedId || 'Unknown'}" not found`}
            description="Check the ticket ID or return to your dashboard to browse active grievances."
            backTo={isAdmin ? '/admin' : '/officer'}
            backLabel="Back to Dashboard"
          />
        </Layout>
      </RequireRole>
    );
  }

  const effectiveCatId = overrideCatId ?? caseRow.category_id;
  const effectivePriority = overridePriority ?? caseRow.priority;
  const effectiveDeptId = overrideDeptId ?? caseRow.department_id;
  const effectiveReassignDeptId = reassignDeptId ?? caseRow.department_id;
  const effectiveReassignAssignee = reassignAssignee ?? caseRow.assigned_officer ?? '';

  const catRule = getCategoryById(caseRow.category_id);
  const dept = getDepartmentById(caseRow.department_id);
  const isProtected =
    caseRow.sensitive ||
    caseRow.identity_hiding ||
    Boolean(catRule?.sensitive) ||
    Boolean(catRule && !catRule.auto_resolution_allowed);

  const agentSteps: AgentTimelineStep[] = (explainability?.agent_steps ?? []).map((s, idx) => ({
    id: `step-${idx}`,
    agentName: s.step,
    action: s.summary,
    status: s.status === 'gated' ? 'blocked' : 'completed',
    durationMs: ENABLE_BACKEND_API ? undefined : s.latency_ms,
    outputLabel: s.actor,
  }));

  const handleApprove = async () => {
    const updated = await approveCase(
      caseRow.grievance_id,
      actorId,
      'Routing, category, and priority verified by human officer.'
    );
    if (updated) {
      setRefreshTick((t) => t + 1);
      setActionBanner({
        type: 'success',
        text: `Approved routing for ${caseRow.grievance_id}. Current status: ${updated.status}.`,
      });
    }
  };

  const handleOverride = async (e: FormEvent) => {
    e.preventDefault();
    if (!overrideReason.trim()) {
      setActionBanner({
        type: 'error',
        text: 'Please provide an officer override reason for the audit log.',
      });
      return;
    }
    const updated = await overrideCase(
      caseRow.grievance_id,
      {
        category_id: effectiveCatId,
        priority: effectivePriority,
        department_id: effectiveDeptId,
        reason: overrideReason.trim(),
      },
      actorId
    );
    if (updated) {
      setOverrideReason('');
      setOverrideCatId(null);
      setOverridePriority(null);
      setOverrideDeptId(null);
      setRefreshTick((t) => t + 1);
      setActionBanner({
        type: 'success',
        text: `Override saved for ${caseRow.grievance_id}: ${updated.subcategory} (${updated.priority}).`,
      });
    }
  };

  const handleReassign = async (e: FormEvent) => {
    e.preventDefault();
    const updated = await reassignCase(
      caseRow.grievance_id,
      effectiveReassignDeptId,
      effectiveReassignAssignee.trim() || undefined,
      actorId
    );
    if (updated) {
      setReassignDeptId(null);
      setReassignAssignee(null);
      setRefreshTick((t) => t + 1);
      const nextDept = getDepartmentById(effectiveReassignDeptId);
      setActionBanner({
        type: 'success',
        text: `Reassigned ${caseRow.grievance_id} to ${nextDept?.department_name ?? effectiveReassignDeptId}.`,
      });
    }
  };

  const handlePartial = async () => {
    const updated = await savePartialClosure(caseRow.grievance_id, resolutionText.trim());
    if (updated) {
      setResolutionText('');
      setRefreshTick(t => t + 1);
      setActionBanner({ type: 'success', text: 'Partial closure saved. Work remains in progress.' });
    }
  };

  const handleResolve = async (e: FormEvent) => {
    e.preventDefault();
    if (!resolutionText.trim()) {
      setActionBanner({
        type: 'error',
        text: 'Please enter a human-verified resolution summary before marking this case resolved.',
      });
      return;
    }
    const updated = await resolveCase(caseRow.grievance_id, resolutionText.trim(), actorId);
    if (updated) {
      setResolutionText('');
      setRefreshTick((t) => t + 1);
      setActionBanner({
        type: 'success',
        text: `Marked ${caseRow.grievance_id} as Resolved by human officer (${actorId}). Citizen can now confirm closure on /tracker.`,
      });
    }
  };

  return (
    <RequireRole allowedRoles={['officer', 'admin']}>
      <Layout
        title={`Case ${caseRow.grievance_id}`}
        subtitle={`${caseRow.category} • ${caseRow.subcategory}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Link
              to={isAdmin ? '/admin' : '/officer'}
              className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-[#0B2545] text-xs font-semibold"
            >
              <ArrowLeftIcon className="w-4 h-4" aria-hidden="true" />
              All Cases
            </Link>
            <Link
              to={`/tracker?id=${encodeURIComponent(caseRow.grievance_id)}`}
              className="min-h-[44px] inline-flex items-center px-3.5 rounded-xl bg-[#0B2545] hover:bg-[#102E54] text-white text-xs font-semibold"
            >
              Open Citizen Tracker View
            </Link>
          </div>
        }
      >
        <div className="space-y-6">
          {/* Action Feedback Banner */}
          <AnimatePresence initial={false}>
            {actionBanner && (
              <motion.div
                key={actionBanner.text}
                initial={prefersReduced ? false : { opacity: 0, y: -6, height: 0 }}
                animate={{ opacity: 1, y: 0, height: 'auto' }}
                exit={prefersReduced ? undefined : { opacity: 0, y: -4, height: 0 }}
                transition={{ duration: 0.22, ease: CIVIC_EASE }}
                className="overflow-hidden"
              >
                <div
                  role={actionBanner.type === 'error' ? 'alert' : 'status'}
                  aria-live="polite"
                  className={`rounded-xl border px-4 py-3 text-sm font-semibold flex items-center justify-between gap-3 ${
                    actionBanner.type === 'error'
                      ? 'border-red-200 bg-red-50 text-red-900'
                      : 'border-emerald-200 bg-emerald-50 text-emerald-900'
                  }`}
                >
                  <span>{actionBanner.text}</span>
                  <button
                    type="button"
                    onClick={() => setActionBanner(null)}
                    className="min-h-[44px] px-2 text-xs font-bold hover:underline cursor-pointer"
                  >
                    Dismiss
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Sensitive Policy Guard Banner */}
          {isProtected && (
            <div
              role="note"
              className="rounded-2xl border border-orange-300 bg-orange-50 p-4 flex items-start gap-3"
            >
              <ShieldExclamationIcon
                className="w-6 h-6 text-[#C2410C] shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <div className="space-y-1">
                <p className="text-sm font-extrabold text-[#9A3412]">
                  Sensitive / Protected Policy Active — Human Officer Resolution Required
                </p>
                <p className="text-xs text-slate-800 leading-relaxed">
                  {catRule?.policy_note ||
                    'AI auto-closure is strictly disabled on this grievance. Only a verified human officer may resolve or close this case.'}
                </p>
              </div>
            </div>
          )}

          {/* Top Summary & SLA */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-lg font-extrabold text-[#0B2545]">
                    {caseRow.grievance_id}
                  </span>
                  <StatusBadge status={caseRow.status} />
                  <PolicyBadge
                    sensitive={caseRow.sensitive}
                    identityHiding={caseRow.identity_hiding}
                    duplicate={Boolean(caseRow.incident_id)}
                  />
                </div>
                <p className="text-xs text-slate-600">
                  Submitted: <strong className="text-slate-800">{caseRow.submission_date}</strong> •
                  Department: <strong className="text-slate-800">{dept?.department_name ?? caseRow.department_id}</strong> •
                  Priority: <strong className="text-[#C2410C]">{caseRow.priority}</strong>
                </p>
              </div>

              <div className="w-full md:w-72 shrink-0 space-y-2">
                <SlaProgress
                  slaHours={caseRow.sla_days * 24}
                  createdIso={caseRow.submission_date}
                  status={caseRow.status}
                />
                {caseRow.sla_risk && caseRow.sla_risk.band !== 'NONE' && (
                  <div
                    className={`rounded-xl border px-3 py-2 text-xs space-y-1 ${
                      caseRow.sla_risk.band === 'BREACHED'
                        ? 'border-red-300 bg-red-50 text-red-950'
                        : caseRow.sla_risk.band === 'HIGH'
                          ? 'border-orange-300 bg-orange-50 text-orange-950'
                          : caseRow.sla_risk.band === 'WATCH'
                            ? 'border-amber-300 bg-amber-50 text-amber-950'
                            : 'border-emerald-200 bg-emerald-50 text-emerald-950'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-extrabold">SLA Risk: {caseRow.sla_risk.band}</span>
                      <span className="font-mono text-[11px] font-bold tabular-nums">
                        {caseRow.sla_risk.score} pts · {caseRow.sla_risk.ruleVersion}
                      </span>
                    </div>
                    {caseRow.sla_risk.explanation && (
                      <p className="text-[11px] leading-snug">{caseRow.sla_risk.explanation}</p>
                    )}
                    {caseRow.sla_risk.lastWorkAt && (
                      <p className="text-[11px] text-slate-700 font-mono">
                        Last work: {caseRow.sla_risk.lastWorkAt.slice(0, 16).replace('T', ' ')}
                      </p>
                    )}
                    {caseRow.sla_risk.suggestedAction && (
                      <p className="text-[11px] font-bold">
                        Next: {caseRow.sla_risk.suggestedAction}
                      </p>
                    )}
                  </div>
                )}
              </div>
            </div>

            {caseRow.incident_id && (
              <div className="rounded-xl border border-blue-200 bg-blue-50/70 px-4 py-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#0B2545]">
                  <RectangleGroupIcon className="w-4 h-4 text-[#C2410C]" aria-hidden="true" />
                  <span>
                    {ENABLE_BACKEND_API ? 'Duplicate Agent · ' : 'Linked to Incident Cluster '}<strong className="font-mono">{caseRow.incident_id}</strong>
                    {ENABLE_BACKEND_API && !isTerminalStatus && (
                      <span className="block mt-1">Actions here affect only ticket {caseRow.grievance_id}. Other linked reports stay unchanged.</span>
                    )}
                  </span>
                </div>
                <Link
                  to={`/officer/incidents/${encodeURIComponent(caseRow.incident_id)}`}
                  className="min-h-[44px] inline-flex items-center px-2 -mx-2 rounded-lg text-xs font-bold text-[#C2410C] hover:underline"
                >
                  Inspect Incident Cluster →
                </Link>
              </div>
            )}
          </section>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Left 2 Columns: Narrative, Identity, Explainability, Evidence */}
            <div className="lg:col-span-2 space-y-6">
              {/* Complaint Narrative */}
              <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
                <h2 className="text-base font-extrabold text-[#0B2545]">Grievance Narrative & Location</h2>
                <p className="text-sm text-slate-800 leading-relaxed whitespace-pre-line">
                  {caseRow.complaint_text}
                </p>
                {caseRow.attachments?.map(file => (
                  <a className="block text-sm underline" key={file.id}
                    href={'/api/officer/attachment?id=' + encodeURIComponent(file.id)} download>
                    Download: {file.name}
                  </a>
                ))}

                <dl className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-100 text-xs">
                  <div>
                    <dt className="font-bold uppercase tracking-wider text-slate-600">Taluka</dt>
                    <dd className="mt-0.5 font-semibold text-slate-900">
                      {caseRow.broad_location_taluka}
                    </dd>
                  </div>
                  <div>
                    <dt className="font-bold uppercase tracking-wider text-slate-600">Locality</dt>
                    <dd className="mt-0.5 font-semibold text-slate-900">
                      {caseRow.broad_location_locality}
                    </dd>
                  </div>
                  <div>
                    <dt className="font-bold uppercase tracking-wider text-slate-600">Assigned Officer</dt>
                    <dd className="mt-0.5 font-semibold text-slate-900">
                      {caseRow.assigned_officer || catRule?.default_assignee || 'Nodal Officer'}
                    </dd>
                  </div>
                </dl>
              </section>

              {/* Identity & Privacy Panel */}
              <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-base font-extrabold text-[#0B2545]">Complainant Identity & Privacy</h2>
                  {caseRow.identity_hiding && (
                    <span className="text-xs font-bold text-[#9A3412] bg-orange-50 border border-orange-200 px-2.5 py-1 rounded">
                      Protected Filing (Identity Hidden)
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <MaskedField
                    label="Complainant"
                    value={caseRow.citizen_name_masked || 'Citizen'}
                    masked={caseRow.identity_hiding}
                    allowReveal={!caseRow.identity_hiding}
                  />
                  <MaskedField
                    label="Contact"
                    value={caseRow.contact_masked || 'Not provided'}
                    masked={caseRow.identity_hiding}
                    allowReveal={!caseRow.identity_hiding}
                    monospace
                  />
                  <MaskedField
                    label="Aadhaar Ref"
                    value={caseRow.aadhaar_masked || 'Not shared'}
                    masked
                    allowReveal={false}
                    monospace
                  />
                </div>
              </section>

              {/* AI Explainability & Trace */}
              {explainability && (
                <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-base font-extrabold text-[#0B2545]">
                      Routing & Review
                    </h2>
                    {!ENABLE_BACKEND_API && <AiSuggestionLabel
                      text="AI Suggestion (Advisory Only)"
                      detail="Human officer decides"
                      tone="info"
                    />}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-stretch">
                    {/* 1. Category Confidence / Method Agreement */}
                    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                        Category Confidence &amp; Agreement
                      </p>
                      {!ENABLE_BACKEND_API && typeof explainability.calibrated_confidence === 'number' ? (
                        <ConfidenceMeter
                          confidence={explainability.calibrated_confidence}
                          label="Category Confidence (Demo)"
                          threshold={75}
                          compact
                        />
                      ) : (
                        <div className="space-y-0.5">
                          <p className="text-xs font-bold text-[#0B2545]">
                            Confidence unavailable
                          </p>
                          <p className="text-[11px] font-semibold text-amber-900">
                            {explainability.agreement_label ?? 'Human review'}
                          </p>
                        </div>
                      )}
                      <div className="flex flex-wrap gap-1.5 text-[11px]">
                        {explainability.policy_version && (
                          <span className="px-2 py-0.5 rounded bg-white border border-slate-300 font-mono font-semibold text-slate-800">
                            {explainability.policy_version}
                          </span>
                        )}
                        <span className="px-2 py-0.5 rounded bg-blue-50 border border-blue-200 font-semibold text-[#0B2545]">
                          Floor: {explainability.priority_floor ?? explainability.recommended_priority}
                        </span>
                        {explainability.sla_days != null && (
                          <span className="px-2 py-0.5 rounded bg-white border border-slate-200 font-semibold text-slate-700">
                            {explainability.sla_days}d SLA
                          </span>
                        )}
                      </div>
                    </div>

                    {/* 2. Duplicate Similarity (kept distinct from category confidence & repair evidence) */}
                    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                        Duplicate Link Status
                      </p>
                      <p className="text-xs font-semibold text-slate-800">
                        {caseRow.incident_id
                          ? `Linked to incident ${caseRow.incident_id} — actions here apply to this ticket only.`
                          : 'Standalone ticket — no confirmed incident link.'}
                      </p>
                      <p className="text-[11px] text-slate-600">
                        Duplicate similarity is reviewed separately under{' '}
                        <Link
                          to={
                            caseRow.incident_id
                              ? `/officer/incidents/${encodeURIComponent(caseRow.incident_id)}`
                              : '/officer/incidents'
                          }
                          className="font-bold text-[#0B2545] underline"
                        >
                          Incidents
                        </Link>
                        . Historical repair evidence appears in Case Memory below.
                      </p>
                    </div>
                  </div>

                  {explainability.reason_codes && explainability.reason_codes.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs font-bold text-slate-600 mr-1">Policy Reasons:</span>
                      {explainability.reason_codes.map((code) => (
                        <span
                          key={code}
                          className="px-2 py-0.5 rounded bg-amber-50 border border-amber-200 font-mono text-[11px] font-semibold text-amber-950"
                        >
                          {code.replaceAll('_', ' ')}
                        </span>
                      ))}
                    </div>
                  )}

                  <p className="text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-xl p-3">
                    {explainability.rationale}
                  </p>

                  {explainability.matched_keywords.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs font-bold text-slate-600 mr-1">Matched Keywords:</span>
                      {explainability.matched_keywords.map((kw) => (
                        <span
                          key={kw}
                          className="px-2 py-0.5 rounded bg-slate-100 border border-slate-300 font-mono text-xs font-medium text-slate-800"
                        >
                          {kw}
                        </span>
                      ))}
                    </div>
                  )}

                  <AgentTimeline
                    steps={agentSteps}
                    title="Case history"
                    sampleNotice="Recorded actions"
                  />
                </section>
              )}

              {ENABLE_BACKEND_API && <CaseMemory key={caseRow.grievance_id + caseRow.category_id} id={caseRow.grievance_id} />}
              {/* Similar Historical Cases */}
              {explainability && explainability.similar_cases.length > 0 && (
                <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
                  <h2 className="text-base font-extrabold text-[#0B2545]">
                    Similar Cases
                  </h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {explainability.similar_cases.map((sim) => (
                      <EvidenceCard
                        key={sim.grievance_id}
                        caseId={sim.grievance_id}
                        title={sim.subcategory}
                        category={sim.category_id}
                        location={sim.broad_location_taluka}
                        status={sim.status}
                        similarityScore={sim.similarity_score}
                        summary={sim.resolution_text}
                        to={`/officer/cases/${encodeURIComponent(sim.grievance_id)}`}
                      />
                    ))}
                  </div>
                </section>
              )}

              {/* Evidence & Attachments (Citizen + Officer Uploads) */}
              <CaseEvidencePanel
                caseId={caseRow.grievance_id}
                initialAttachments={caseRow.attachments ?? []}
                onUploaded={(added) => {
                  setActionBanner({
                    type: 'success',
                    text: `Added ${added.length} evidence file(s) to ${caseRow.grievance_id}.`,
                  });
                }}
              />

              {/* Timeline Events */}
              {caseRow.timeline_events && caseRow.timeline_events.length > 0 && (
                <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
                  <h2 className="text-base font-extrabold text-[#0B2545]">Case Audit & Activity Timeline</h2>
                  <ol className="space-y-3">
                    {caseRow.timeline_events.map((ev) => (
                      <li
                        key={ev.id}
                        className="rounded-xl border border-slate-200 bg-slate-50/60 p-3 space-y-1"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-bold text-[#0B2545]">{ev.title}</span>
                          <span className="text-xs font-mono text-slate-600">{ev.timestamp}</span>
                        </div>
                        <p className="text-xs text-slate-700">{ev.detail}</p>
                        <p className="text-xs font-medium text-slate-600">Actor: {ev.actor}</p>
                      </li>
                    ))}
                  </ol>
                </section>
              )}
            </div>

            {/* Right Column: Human Officer Action Workbench */}
            <aside aria-label="Officer action workbench" className="space-y-5">
              {/* 1. Quick Approve */}
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
                <h2 className="text-sm font-extrabold text-[#0B2545]">1. Verify Routing</h2>
                <p className="text-xs text-slate-600">
                  Confirm the proposed category, department, and priority to advance this case.
                </p>
                <button
                  type="button"
                  onClick={handleApprove}
                  disabled={isTerminalStatus}
                  className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 rounded-xl bg-[#0B2545] hover:bg-[#102E54] disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-semibold transition-colors"
                >
                  <CheckCircleIcon className="w-4 h-4" aria-hidden="true" />
                  Approve Routing & Priority
                </button>
              </div>

              {/* 2. Override Classification / Priority (Animated Disclosure Accordion) */}
              <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
                <button
                  type="button"
                  onClick={() => setOverrideOpen((prev) => !prev)}
                  aria-expanded={overrideOpen}
                  aria-controls="case-override-panel"
                  className="w-full min-h-[44px] px-5 py-3.5 cursor-pointer flex items-center justify-between gap-2 text-sm font-extrabold text-[#0B2545] hover:bg-slate-50 transition-colors"
                >
                  <span>2. Officer Override (Category / Priority)</span>
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#C2410C]">
                    <span>{overrideOpen ? 'Collapse' : 'Expand'}</span>
                    <motion.span
                      animate={{ rotate: overrideOpen ? 180 : 0 }}
                      transition={prefersReduced ? { duration: 0 } : CIVIC_SPRING}
                      className="inline-flex"
                    >
                      <ChevronDownIcon className="w-4 h-4" aria-hidden="true" />
                    </motion.span>
                  </span>
                </button>
                <AnimatePresence initial={false}>
                  {overrideOpen && (
                    <motion.div
                      id="case-override-panel"
                      key="case-override-panel"
                      initial={prefersReduced ? false : { height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={prefersReduced ? undefined : { height: 0, opacity: 0 }}
                      transition={{ duration: 0.24, ease: CIVIC_EASE }}
                      className="overflow-hidden border-t border-slate-100"
                    >
                      <form
                        onSubmit={handleOverride}
                        className="px-5 pb-5 pt-3 space-y-3"
                      >
                  <div>
                    <label htmlFor="override-category" className="block text-xs font-bold text-slate-700 mb-1">
                      Category
                    </label>
                    <select
                      id="override-category"
                      value={effectiveCatId}
                      onChange={(e) => {
                        const nextId = e.target.value;
                        setOverrideCatId(nextId);
                        const matched = categories.find((c) => c.category_id === nextId);
                        if (matched) {
                          setOverrideDeptId(matched.responsible_department_id);
                          setOverridePriority(matched.default_priority);
                        }
                      }}
                      className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 bg-white text-xs text-slate-900"
                    >
                      {groupedCategories.map(([parentCategory, items]) => (
                        <optgroup key={parentCategory} label={parentCategory}>
                          {items.map((c) => (
                            <option key={c.category_id} value={c.category_id}>
                              {c.subcategory}
                            </option>
                          ))}
                        </optgroup>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="override-priority" className="block text-xs font-bold text-slate-700 mb-1">
                      Priority
                    </label>
                    <select
                      id="override-priority"
                      value={effectivePriority}
                      onChange={(e) => setOverridePriority(e.target.value as PriorityLevel)}
                      className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 bg-white text-xs text-slate-900"
                    >
                      <option value="CRITICAL">CRITICAL</option>
                      <option value="HIGH">HIGH</option>
                      <option value="MEDIUM">MEDIUM</option>
                      <option value="LOW">LOW</option>
                    </select>
                  </div>

                  <div>
                    <label htmlFor="override-reason" className="block text-xs font-bold text-slate-700 mb-1">
                      Override Reason (Required for Audit)
                    </label>
                    <textarea
                      id="override-reason"
                      rows={2}
                      value={overrideReason}
                      onChange={(e) => setOverrideReason(e.target.value)}
                      placeholder="Why are you overriding the AI suggestion?"
                      className="w-full p-2.5 rounded-xl border border-slate-300 bg-white text-xs text-slate-900 placeholder:text-slate-600"
                    />
                  </div>

                  <button
                    type="submit"
                    className="w-full min-h-[44px] px-4 rounded-xl border border-[#C2410C] text-[#C2410C] hover:bg-orange-50 text-sm font-semibold transition-colors cursor-pointer"
                  >
                    Save Officer Override
                  </button>
                      </form>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* 3. Reassign Department (Animated Disclosure Accordion) */}
              <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
                <button
                  type="button"
                  onClick={() => setReassignOpen((prev) => !prev)}
                  aria-expanded={reassignOpen}
                  aria-controls="case-reassign-panel"
                  className="w-full min-h-[44px] px-5 py-3.5 cursor-pointer flex items-center justify-between gap-2 text-sm font-extrabold text-[#0B2545] hover:bg-slate-50 transition-colors"
                >
                  <span>3. Reassign Department</span>
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#C2410C]">
                    <span>{reassignOpen ? 'Collapse' : 'Expand'}</span>
                    <motion.span
                      animate={{ rotate: reassignOpen ? 180 : 0 }}
                      transition={prefersReduced ? { duration: 0 } : CIVIC_SPRING}
                      className="inline-flex"
                    >
                      <ChevronDownIcon className="w-4 h-4" aria-hidden="true" />
                    </motion.span>
                  </span>
                </button>
                <AnimatePresence initial={false}>
                  {reassignOpen && (
                    <motion.div
                      id="case-reassign-panel"
                      key="case-reassign-panel"
                      initial={prefersReduced ? false : { height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={prefersReduced ? undefined : { height: 0, opacity: 0 }}
                      transition={{ duration: 0.24, ease: CIVIC_EASE }}
                      className="overflow-hidden border-t border-slate-100"
                    >
                      <form
                        onSubmit={handleReassign}
                        className="px-5 pb-5 pt-3 space-y-3"
                      >
                  <div>
                    <label htmlFor="reassign-dept" className="block text-xs font-bold text-slate-700 mb-1">
                      Target Department
                    </label>
                    <select
                      id="reassign-dept"
                      value={effectiveReassignDeptId}
                      onChange={(e) => setReassignDeptId(e.target.value)}
                      className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 bg-white text-xs text-slate-900"
                    >
                      {departments.map((d) => (
                        <option key={d.department_id} value={d.department_id}>
                          {d.department_id} — {d.department_name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="reassign-officer" className="block text-xs font-bold text-slate-700 mb-1">
                      Assignee Role / Officer (Optional)
                    </label>
                    <input
                      id="reassign-officer"
                      type="text"
                      value={effectiveReassignAssignee}
                      onChange={(e) => setReassignAssignee(e.target.value)}
                      placeholder="e.g. Junior Engineer (Water Supply)"
                      className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 bg-white text-xs text-slate-900 placeholder:text-slate-600"
                    />
                  </div>

                  <button
                    type="submit"
                    className="w-full min-h-[44px] px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-[#0B2545] text-sm font-semibold transition-colors cursor-pointer"
                  >
                    Reassign Case
                  </button>
                      </form>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {caseRow.partial_closure && (
                <section className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm break-words">
                  <h2 className="font-bold text-[#0B2545]">Last partial closure</h2>
                  <p className="mt-1 whitespace-pre-wrap">{caseRow.partial_closure}</p>
                </section>
              )}
              {/* 4. Human Officer Resolution (Never AI Auto-Close) */}
              <form
                onSubmit={handleResolve}
                className="rounded-2xl border border-emerald-200 bg-emerald-50/40 p-5 shadow-xs space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-extrabold text-[#0B2545]">
                    4. Human Officer Resolution
                  </h2>
                  {isProtected && (
                    <ExclamationTriangleIcon className="w-4 h-4 text-[#C2410C]" aria-hidden="true" />
                  )}
                </div>
                <p className="text-xs text-slate-700">
                  {isProtected
                    ? 'Protected case: only a human officer may mark this case Resolved. AI auto-close is disabled.'
                    : 'Enter field verification / action taken notes. Citizen will be asked to confirm closure on /tracker.'}
                </p>

                <div>
                  <label htmlFor="resolution-notes" className="block text-xs font-bold text-slate-700 mb-1">
                    Action Taken / Resolution Summary
                  </label>
                  <textarea
                    id="resolution-notes"
                    rows={3}
                    value={resolutionText}
                    onChange={(e) => setResolutionText(e.target.value)}
                    placeholder="Describe the field inspection or corrective action completed..."
                    className="w-full p-2.5 rounded-xl border border-slate-300 bg-white text-xs text-slate-900 placeholder:text-slate-600"
                  />
                </div>

                {ENABLE_BACKEND_API && (
                  <button type="button" disabled={isTerminalStatus || !resolutionText.trim()} onClick={handlePartial}
                    className="w-full min-h-[44px] px-4 rounded-xl border border-[#0B2545] text-[#0B2545] text-sm font-semibold disabled:opacity-50">
                    Save partial closure · Keep in progress
                  </button>
                )}
                <button
                  type="submit"
                  disabled={isTerminalStatus}
                  className="w-full min-h-[44px] px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-semibold transition-colors"
                >
                  Mark this ticket resolved
                </button>
              </form>
            </aside>
          </div>
        </div>
      </Layout>
    </RequireRole>
  );
}
