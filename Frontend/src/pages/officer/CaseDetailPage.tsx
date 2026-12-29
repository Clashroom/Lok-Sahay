import { ENABLE_BACKEND_API } from '../../config/siteConfig';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  ArrowLeftIcon,
  CheckCircleIcon,
  ExclamationTriangleIcon,
  RectangleGroupIcon,
  ShieldExclamationIcon,
} from '@heroicons/react/24/outline';
import {
  Activity,
  ArrowLeftRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ClipboardCheck,
  FileText,
  GitBranch,
  History,
  Layers,
  MessageSquare,
  Route as RouteIcon,
  SlidersHorizontal,
  Upload,
  X,
} from 'lucide-react';
import { CIVIC_EASE } from '../../lib/motion';
import CaseMemory from '../../components/officer/CaseMemory';
import OfficerLayout from '../../components/layout/OfficerLayout';
import AdminLayout from '../../components/layout/AdminLayout';
import {
  AgentTimeline,
  AiSuggestionLabel,
  ConfidenceMeter,
  ErrorState,
  EvidenceCard,
  PolicyBadge,
  RequireRole,
  SlaProgress,
  StatusBadge,
  type AgentTimelineStep,
} from '../../components/shared';
import ParallelBranchTimeline from '../../components/shared/ParallelBranchTimeline';
import { api } from '../../services/api';
import {
  addInfoRequest,
  addParallelBranch,
  getRoutingApprovedState,
  listInfoRequests,
  listParallelBranches,
  removeParallelBranch,
  setRoutingApprovedState,
  subscribeCaseExtras,
  toggleParallelBranchMerged,
  type InfoRequestNote,
  type ParallelDepartmentBranch,
} from '../../services/caseWorkflowExtras';
import {
  approveCase,
  getAuditLog,
  getCaseById,
  getCaseExplainability,
  getCategories,
  getCategoryById,
  getDepartmentById,
  getDepartments,
  overrideCase,
  reassignCase,
  resolveCase,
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
  type OfficerActionType =
    | 'request_info'
    | 'override'
    | 'reassign'
    | 'assign_more'
    | 'resolve';

  const [selectedAction, setSelectedAction] = useState<OfficerActionType>('request_info');
  const [actionMenuOpen, setActionMenuOpen] = useState(false);
  const actionMenuRef = useRef<HTMLDivElement>(null);
  const [infoRequestText, setInfoRequestText] = useState('');
  const [extraDeptId, setExtraDeptId] = useState('');
  const [extraDeptNote, setExtraDeptNote] = useState('');
  const [extrasTick, setExtrasTick] = useState(0);
  const prefersReduced = useReducedMotion();

  useEffect(() => subscribeCaseExtras(() => setExtrasTick((t) => t + 1)), []);

  useEffect(() => {
    if (!actionMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (!actionMenuRef.current?.contains(e.target as Node)) {
        setActionMenuOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActionMenuOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [actionMenuOpen]);

  const parallelBranches = useMemo<ParallelDepartmentBranch[]>(() => {
    void extrasTick;
    return decodedId ? listParallelBranches(decodedId) : [];
  }, [decodedId, extrasTick]);

  const infoRequests = useMemo<InfoRequestNote[]>(() => {
    void extrasTick;
    return decodedId ? listInfoRequests(decodedId) : [];
  }, [decodedId, extrasTick]);

  const isRoutingApproved = useMemo(() => {
    void refreshTick;
    void extrasTick;
    if (!decodedId) return false;
    const target = decodedId.trim().toUpperCase();
    const explicitState = getRoutingApprovedState(target);
    if (explicitState !== null) return explicitState;
    const latestRoutingEvent = getAuditLog().find(
      (entry) =>
        entry.target_type === 'case' &&
        entry.target_id.toUpperCase() === target &&
        (entry.action === 'APPROVE_ROUTING' || entry.action === 'REASSIGN_DEPT'),
    );
    return latestRoutingEvent?.action === 'APPROVE_ROUTING';
  }, [decodedId, refreshTick, extrasTick]);

  const rerouteCount = useMemo(() => {
    void refreshTick;
    if (!decodedId) return 0;
    const target = decodedId.trim().toUpperCase();
    return getAuditLog().filter(
      (entry) =>
        entry.target_type === 'case' &&
        entry.target_id.toUpperCase() === target &&
        (entry.action === 'REASSIGN_DEPT' || entry.action === 'OVERRIDE_CLASSIFICATION'),
    ).length;
  }, [decodedId, refreshTick]);

  const actionOptions: Array<{
    value: OfficerActionType;
    label: string;
    hint: string;
    icon: typeof MessageSquare;
  }> = [
    {
      value: 'request_info',
      label: 'Request Info',
      hint: 'Ask complainant for more details',
      icon: MessageSquare,
    },
    {
      value: 'override',
      label: 'Category Override',
      hint: 'Adjust category or priority',
      icon: SlidersHorizontal,
    },
    {
      value: 'reassign',
      label: 'Department Reassign',
      hint: 'Transfer primary ownership',
      icon: ArrowLeftRight,
    },
    {
      value: 'assign_more',
      label: 'Assign More Department',
      hint: 'Run parallel department branch',
      icon: GitBranch,
    },
    {
      value: 'resolve',
      label: 'Grievance Resolution',
      hint: 'Upload evidence & resolve',
      icon: CheckCircle2,
    },
  ];
  const currentActionOption =
    actionOptions.find((opt) => opt.value === selectedAction) ?? actionOptions[0];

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

  const [uploadedAttachments, setUploadedAttachments] = useState<Array<{ id: string; name: string }> | null>(null);
  const [evidenceUploading, setEvidenceUploading] = useState(false);
  const resolveFileInputRef = useRef<HTMLInputElement>(null);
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
    setUploadedAttachments(null);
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
      setRoutingApprovedState(caseRow.grievance_id, true);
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
      setRoutingApprovedState(caseRow.grievance_id, false);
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

  const activeAttachments = uploadedAttachments ?? caseRow.attachments ?? [];
  const hasResolutionEvidence = activeAttachments.length > 0;

  const handleResolve = async (e: FormEvent) => {
    e.preventDefault();
    if (!hasResolutionEvidence) {
      setActionBanner({
        type: 'error',
        text: 'Please upload at least one evidence photo or document before marking this grievance resolved.',
      });
      return;
    }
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
                  Sensitive / Protected Policy Active — Grievance Resolution Required
                </p>
                <p className="text-xs text-slate-800 leading-relaxed">
                  {catRule?.policy_note ||
                    'AI auto-closure is strictly disabled on this grievance. Only a verified human officer may resolve or close this case.'}
                </p>
              </div>
            </div>
          )}

          {/* Top Summary & SLA — balanced metadata grid + decluttered SLA readout */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-5">
              {/* Left side: Ticket header + compact structured metadata grid */}
              <div className="flex-1 min-w-0 space-y-3.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xl font-extrabold text-[#0B2545] tracking-tight">
                    {caseRow.grievance_id}
                  </span>
                  <StatusBadge status={caseRow.status} />
                  <PolicyBadge
                    sensitive={caseRow.sensitive}
                    identityHiding={caseRow.identity_hiding}
                    duplicate={Boolean(caseRow.incident_id)}
                  />
                </div>

                <dl className="grid grid-cols-2 sm:grid-cols-3 gap-x-5 gap-y-2.5 pt-3 border-t border-slate-100 text-xs">
                  <div>
                    <dt className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      Submitted
                    </dt>
                    <dd className="mt-0.5 font-mono font-semibold text-slate-900">
                      {caseRow.submission_date}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      Department
                    </dt>
                    <dd className="mt-0.5 font-semibold text-slate-900 truncate">
                      {dept?.department_name ?? caseRow.department_id}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      Priority
                    </dt>
                    <dd className="mt-0.5 font-bold text-[#C2410C]">{caseRow.priority}</dd>
                  </div>
                  <div>
                    <dt className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      Location
                    </dt>
                    <dd className="mt-0.5 font-semibold text-slate-900 truncate">
                      {caseRow.broad_location_locality}, {caseRow.broad_location_taluka}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      Assigned Officer
                    </dt>
                    <dd className="mt-0.5 font-semibold text-slate-900 truncate">
                      {caseRow.assigned_officer || catRule?.default_assignee || 'Nodal Officer'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      SLA Target
                    </dt>
                    <dd className="mt-0.5 font-mono font-semibold text-slate-900">
                      {caseRow.sla_days}d ({caseRow.sla_days * 24}h)
                    </dd>
                  </div>
                </dl>
              </div>

              {/* Right side: Decluttered SLA progress + concise risk pill */}
              <div className="w-full lg:w-72 shrink-0 lg:border-l lg:border-slate-100 lg:pl-5 space-y-2.5">
                <SlaProgress
                  slaHours={caseRow.sla_days * 24}
                  createdIso={caseRow.submission_date}
                  status={caseRow.status}
                />
                {caseRow.sla_risk && caseRow.sla_risk.band !== 'NONE' && (
                  <div className="space-y-1.5">
                    <div
                      className={`inline-flex items-center gap-2 rounded-lg border px-2.5 py-1 text-[11px] font-bold ${
                        caseRow.sla_risk.band === 'BREACHED'
                          ? 'border-red-200 bg-red-50 text-red-900'
                          : caseRow.sla_risk.band === 'HIGH'
                            ? 'border-orange-200 bg-orange-50 text-orange-900'
                            : caseRow.sla_risk.band === 'WATCH'
                              ? 'border-amber-200 bg-amber-50 text-amber-900'
                              : 'border-emerald-200 bg-emerald-50 text-emerald-900'
                      }`}
                    >
                      <span>{caseRow.sla_risk.band}</span>
                      <span aria-hidden="true" className="opacity-40">•</span>
                      <span className="font-mono tabular-nums">{caseRow.sla_risk.score} pts</span>
                    </div>
                    {caseRow.sla_risk.suggestedAction && (
                      <p
                        className="text-[11px] text-slate-600 leading-snug line-clamp-2"
                        title={caseRow.sla_risk.suggestedAction}
                      >
                        <strong className="text-slate-800">Next:</strong>{' '}
                        {caseRow.sla_risk.suggestedAction}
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

          {/* Row 1: Grievance Narrative & Location | 1. Verify Routing (equal height) */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch">
            <section className="lg:col-span-2 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs flex flex-col justify-between gap-4">
              <div className="space-y-3">
                <div className="flex items-center gap-2">
                  <span className="size-8 rounded-lg bg-slate-100 text-[#0B2545] flex items-center justify-center shrink-0" aria-hidden="true">
                    <FileText className="w-4 h-4" />
                  </span>
                  <h2 className="text-base font-extrabold text-[#0B2545]">
                    Grievance Narrative &amp; Location
                  </h2>
                </div>
                <p className="text-sm text-slate-800 leading-relaxed whitespace-pre-line">
                  {caseRow.complaint_text}
                </p>
                {caseRow.attachments?.map(file => (
                  <a className="block text-sm underline" key={file.id}
                    href={'/api/officer/attachment?id=' + encodeURIComponent(file.id)} download>
                    Download: {file.name}
                  </a>
                ))}
              </div>

              <dl className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-3 border-t border-slate-100 text-xs">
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

            {/* 1. Verify Routing aligned flush with Narrative */}
            <aside className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs flex flex-col justify-between gap-4">
              <div className="space-y-2.5">
                <div className="flex items-center gap-2">
                  <span
                    className={`size-8 rounded-lg flex items-center justify-center shrink-0 ${
                      isRoutingApproved
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'bg-blue-50 text-[#0B2545]'
                    }`}
                    aria-hidden="true"
                  >
                    <ClipboardCheck className="w-4 h-4" />
                  </span>
                  <h2 className="text-base font-extrabold text-[#0B2545]">1. Verify Routing</h2>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  {isRoutingApproved
                    ? 'Routing has been verified and locked. Reassigning to another department will re-enable verification.'
                    : 'Confirm the proposed category, department, and priority to advance this case.'}
                </p>
              </div>
              <button
                type="button"
                onClick={handleApprove}
                disabled={isTerminalStatus || isRoutingApproved}
                className={`w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 rounded-xl text-sm font-semibold transition-colors ${
                  isRoutingApproved
                    ? 'bg-emerald-50 border border-emerald-200 text-emerald-800 cursor-not-allowed'
                    : 'bg-[#0B2545] hover:bg-[#102E54] disabled:opacity-50 disabled:cursor-not-allowed text-white cursor-pointer'
                }`}
              >
                <CheckCircleIcon className="w-4 h-4" aria-hidden="true" />
                {isRoutingApproved ? 'Routing Approved' : 'Approve Routing & Priority'}
              </button>
            </aside>
          </div>

          {/* Row 2: Officer Actions | Follow-Up Status (equal height) */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch">
            {/* Officer Actions (Themed custom dropdown workbench) */}
            <section
              aria-labelledby="officer-actions-heading"
              className="lg:col-span-2 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs flex flex-col gap-4"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
                <div className="flex items-start gap-2.5 min-w-0">
                  <span className="size-8 rounded-lg bg-orange-50 text-[#C2410C] flex items-center justify-center shrink-0 mt-0.5" aria-hidden="true">
                    <SlidersHorizontal className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <h2 id="officer-actions-heading" className="text-base font-extrabold text-[#0B2545]">
                      Officer Actions
                    </h2>
                    <p className="text-xs text-slate-600 mt-0.5">
                      Choose an action to request details, override routing, collaborate in parallel, or resolve.
                    </p>
                  </div>
                </div>

                {/* Custom Lok Sahay Themed Actions Dropdown */}
                <div className="relative sm:w-64 shrink-0" ref={actionMenuRef}>
                  <button
                    type="button"
                    aria-haspopup="listbox"
                    aria-expanded={actionMenuOpen}
                    onClick={() => setActionMenuOpen((prev) => !prev)}
                    className={`w-full min-h-[44px] px-3.5 rounded-xl border text-left text-sm font-bold flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                      actionMenuOpen
                        ? 'border-[#C2410C] bg-orange-50/50 text-[#0B2545] ring-2 ring-[#C2410C]/20'
                        : 'border-[#0B2545]/25 bg-white hover:border-[#0B2545]/50 hover:bg-slate-50 text-[#0B2545]'
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <currentActionOption.icon
                        className="w-4 h-4 text-[#C2410C] shrink-0"
                        aria-hidden="true"
                      />
                      <span className="truncate">{currentActionOption.label}</span>
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 text-slate-500 shrink-0 transition-transform duration-150 ${
                        actionMenuOpen ? 'rotate-180 text-[#C2410C]' : ''
                      }`}
                      aria-hidden="true"
                    />
                  </button>

                  <AnimatePresence>
                    {actionMenuOpen && (
                      <motion.ul
                        role="listbox"
                        aria-label="Officer actions"
                        initial={prefersReduced ? false : { opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={prefersReduced ? undefined : { opacity: 0, height: 0 }}
                        transition={{ duration: 0.22, ease: CIVIC_EASE }}
                        style={{ transformOrigin: 'top' }}
                        className="absolute left-0 right-0 mt-1.5 w-full z-30 rounded-2xl border border-slate-200 bg-white shadow-xl overflow-hidden p-1.5 space-y-0.5"
                      >
                        {actionOptions.map((opt) => {
                          const OptIcon = opt.icon;
                          const isSelected = opt.value === selectedAction;
                          return (
                            <li key={opt.value} role="option" aria-selected={isSelected}>
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedAction(opt.value);
                                  setActionMenuOpen(false);
                                }}
                                className={`w-full min-h-[44px] px-3 py-2 rounded-xl text-left flex items-center justify-between gap-2.5 transition-colors cursor-pointer ${
                                  isSelected
                                    ? 'bg-[#0B2545] text-white'
                                    : 'text-slate-800 hover:bg-orange-50/70'
                                }`}
                              >
                                <span className="flex items-start gap-2.5 min-w-0">
                                  <OptIcon
                                    className={`w-4 h-4 mt-0.5 shrink-0 ${
                                      isSelected ? 'text-orange-300' : 'text-[#C2410C]'
                                    }`}
                                    aria-hidden="true"
                                  />
                                  <span className="min-w-0">
                                    <span className="block text-xs font-bold leading-snug">
                                      {opt.label}
                                    </span>
                                    <span
                                      className={`block text-[11px] leading-snug ${
                                        isSelected ? 'text-slate-300' : 'text-slate-500'
                                      }`}
                                    >
                                      {opt.hint}
                                    </span>
                                  </span>
                                </span>
                                {isSelected && (
                                  <Check className="w-4 h-4 text-orange-300 shrink-0" aria-hidden="true" />
                                )}
                              </button>
                            </li>
                          );
                        })}
                      </motion.ul>
                    )}
                  </AnimatePresence>
                </div>
              </div>

                <AnimatePresence mode="wait">
                  {selectedAction === 'request_info' && (
                    <motion.form
                      key="action-request-info"
                      initial={prefersReduced ? false : { opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={prefersReduced ? undefined : { opacity: 0, y: -4 }}
                      transition={{ duration: 0.18, ease: CIVIC_EASE }}
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (!infoRequestText.trim()) {
                          setActionBanner({
                            type: 'error',
                            text: 'Please describe the details needed from the complainant.',
                          });
                          return;
                        }
                        addInfoRequest(caseRow.grievance_id, infoRequestText, actorId);
                        setInfoRequestText('');
                        setActionBanner({
                          type: 'success',
                          text: `Info request recorded on ${caseRow.grievance_id}.`,
                        });
                      }}
                      className="space-y-3"
                    >
                      <div>
                        <label htmlFor="request-info-msg" className="block text-xs font-bold text-slate-700 mb-1">
                          Message to Complainant
                        </label>
                        <textarea
                          id="request-info-msg"
                          rows={3}
                          value={infoRequestText}
                          onChange={(e) => setInfoRequestText(e.target.value)}
                          placeholder="Ask for a clearer photo, landmark, or bill reference..."
                          className="w-full p-3 rounded-xl border border-slate-300 bg-white text-xs sm:text-sm text-slate-900 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[#0B2545]"
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={!infoRequestText.trim()}
                        className="min-h-[44px] px-5 rounded-xl bg-[#0B2545] hover:bg-[#C2410C] disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-semibold transition-colors cursor-pointer"
                      >
                        Send Info Request
                      </button>

                      {infoRequests.length > 0 && (
                        <div className="pt-3 border-t border-slate-100 space-y-2">
                          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                            Previous Info Requests ({infoRequests.length})
                          </p>
                          <ul className="space-y-2">
                            {infoRequests.map((req) => (
                              <li
                                key={req.id}
                                className="rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs"
                              >
                                <p className="text-slate-800">{req.message}</p>
                                <p className="text-[11px] text-slate-500 font-mono mt-1">
                                  {req.requestedBy} • {req.requestedAt.slice(0, 16).replace('T', ' ')}
                                </p>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </motion.form>
                  )}

                  {selectedAction === 'override' && (
                    <motion.form
                      key="action-override"
                      initial={prefersReduced ? false : { opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={prefersReduced ? undefined : { opacity: 0, y: -4 }}
                      transition={{ duration: 0.18, ease: CIVIC_EASE }}
                      onSubmit={handleOverride}
                      className="space-y-3"
                    >
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
                          className="w-full p-2.5 rounded-xl border border-slate-300 bg-white text-xs text-slate-900 placeholder:text-slate-500"
                        />
                      </div>

                      <button
                        type="submit"
                        className="min-h-[44px] px-5 rounded-xl border border-[#C2410C] text-[#C2410C] hover:bg-orange-50 text-sm font-semibold transition-colors cursor-pointer"
                      >
                        Save Category Override
                      </button>
                    </motion.form>
                  )}

                  {selectedAction === 'reassign' && (
                    <motion.form
                      key="action-reassign"
                      initial={prefersReduced ? false : { opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={prefersReduced ? undefined : { opacity: 0, y: -4 }}
                      transition={{ duration: 0.18, ease: CIVIC_EASE }}
                      onSubmit={handleReassign}
                      className="space-y-3"
                    >
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
                            placeholder="Junior Engineer (Water Supply)"
                            className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 bg-white text-xs text-slate-900 placeholder:text-slate-500"
                          />
                        </div>
                      </div>

                      <button
                        type="submit"
                        className="min-h-[44px] px-5 rounded-xl bg-[#0B2545] hover:bg-[#102E54] text-white text-sm font-semibold transition-colors cursor-pointer"
                      >
                        Reassign Department
                      </button>
                    </motion.form>
                  )}

                  {selectedAction === 'assign_more' && (
                    <motion.form
                      key="action-assign-more"
                      initial={prefersReduced ? false : { opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={prefersReduced ? undefined : { opacity: 0, y: -4 }}
                      transition={{ duration: 0.18, ease: CIVIC_EASE }}
                      onSubmit={(e) => {
                        e.preventDefault();
                        const targetDept = departments.find((d) => d.department_id === extraDeptId);
                        if (!targetDept) {
                          setActionBanner({
                            type: 'error',
                            text: 'Select an additional department to assign in parallel.',
                          });
                          return;
                        }
                        addParallelBranch(
                          caseRow.grievance_id,
                          targetDept.department_id,
                          targetDept.department_name,
                          extraDeptNote,
                          actorId,
                        );
                        setExtraDeptId('');
                        setExtraDeptNote('');
                        setActionBanner({
                          type: 'success',
                          text: `Assigned parallel branch to ${targetDept.department_name}. Branch timeline updated.`,
                        });
                      }}
                      className="space-y-4"
                    >
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label htmlFor="parallel-dept-select" className="block text-xs font-bold text-slate-700 mb-1">
                            Additional Department
                          </label>
                          <select
                            id="parallel-dept-select"
                            value={extraDeptId}
                            onChange={(e) => setExtraDeptId(e.target.value)}
                            className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 bg-white text-xs text-slate-900"
                          >
                            <option value="">Select department...</option>
                            {departments
                              .filter(
                                (d) =>
                                  d.department_id !== caseRow.department_id &&
                                  !parallelBranches.some(
                                    (b) => b.departmentId === d.department_id && b.status === 'active',
                                  ),
                              )
                              .map((d) => (
                                <option key={d.department_id} value={d.department_id}>
                                  {d.department_id} — {d.department_name}
                                </option>
                              ))}
                          </select>
                        </div>

                        <div>
                          <label htmlFor="parallel-dept-note" className="block text-xs font-bold text-slate-700 mb-1">
                            Parallel Task / Scope (Optional)
                          </label>
                          <input
                            id="parallel-dept-note"
                            type="text"
                            value={extraDeptNote}
                            onChange={(e) => setExtraDeptNote(e.target.value)}
                            placeholder="Road resurfacing after pipe repair"
                            className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 bg-white text-xs text-slate-900 placeholder:text-slate-500"
                          />
                        </div>
                      </div>

                      <button
                        type="submit"
                        disabled={!extraDeptId}
                        className="min-h-[44px] px-5 rounded-xl bg-[#C2410C] hover:bg-[#9A3412] disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-semibold transition-colors cursor-pointer"
                      >
                        Create Parallel Branch
                      </button>
                    </motion.form>
                  )}

                  {selectedAction === 'resolve' && (
                    <motion.form
                      key="action-resolve"
                      initial={prefersReduced ? false : { opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={prefersReduced ? undefined : { opacity: 0, y: -4 }}
                      transition={{ duration: 0.18, ease: CIVIC_EASE }}
                      onSubmit={handleResolve}
                      className="space-y-4"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-xs text-slate-700">
                          {isProtected
                            ? 'Protected case: upload supporting evidence and enter verified notes. AI auto-close is disabled.'
                            : 'Upload at least one proof photo/document and enter field action notes.'}
                        </p>
                        {isProtected && (
                          <ExclamationTriangleIcon className="w-4 h-4 text-[#C2410C] shrink-0" aria-hidden="true" />
                        )}
                      </div>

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
                          className="w-full p-2.5 rounded-xl border border-slate-300 bg-white text-xs text-slate-900 placeholder:text-slate-500"
                        />
                      </div>

                      <input
                        ref={resolveFileInputRef}
                        type="file"
                        multiple
                        accept="image/jpeg,image/png,image/webp,image/gif,.pdf,.doc,.docx,.txt"
                        disabled={isTerminalStatus || evidenceUploading}
                        onChange={async (e) => {
                          const picked = Array.from(e.target.files ?? []);
                          e.target.value = '';
                          if (picked.length === 0) return;

                          const allowed = new Set(['jpg', 'jpeg', 'png', 'webp', 'gif', 'pdf', 'doc', 'docx', 'txt']);
                          const valid = picked.filter((f) => {
                            const ext = f.name.toLowerCase().split('.').pop() ?? '';
                            return allowed.has(ext) && f.size > 0 && f.size <= 5 * 1024 * 1024;
                          });
                          if (valid.length === 0) {
                            setActionBanner({
                              type: 'error',
                              text: 'Please choose valid image or document files (max 5 MB each).',
                            });
                            return;
                          }

                          if (!ENABLE_BACKEND_API) {
                            const added = valid.map((f, idx) => ({
                              id: `local-${Date.now()}-${idx}`,
                              name: f.name,
                            }));
                            setUploadedAttachments([...activeAttachments, ...added]);
                            setActionBanner({
                              type: 'success',
                              text: `Attached ${added.length} evidence file(s).`,
                            });
                            return;
                          }

                          setEvidenceUploading(true);
                          try {
                            const formData = new FormData();
                            formData.append('grievanceId', caseRow.grievance_id);
                            for (const file of valid) formData.append('files', file);
                            const result = await api<{ attachments: Array<{ id: string; name: string }> }>(
                              'officer/attachment',
                              formData,
                            );
                            const added = result.attachments ?? [];
                            setUploadedAttachments([...activeAttachments, ...added]);
                            setActionBanner({
                              type: 'success',
                              text: `Uploaded ${added.length} evidence file(s) to ${caseRow.grievance_id}.`,
                            });
                          } catch (error) {
                            setActionBanner({
                              type: 'error',
                              text:
                                error instanceof Error && error.message
                                  ? error.message
                                  : 'Could not upload evidence files. Please retry.',
                            });
                          } finally {
                            setEvidenceUploading(false);
                          }
                        }}
                        className="sr-only"
                      />

                      {activeAttachments.length > 0 && (
                        <div className="flex flex-wrap gap-2">
                          {activeAttachments.map((file) => (
                            <span
                              key={file.id}
                              title={file.name}
                              className="inline-flex items-center gap-1.5 max-w-[260px] pl-2.5 pr-1 py-1 rounded-lg bg-slate-100 border border-slate-200 text-xs font-medium text-slate-800"
                            >
                              <FileText className="w-3.5 h-3.5 text-[#0B2545] shrink-0" aria-hidden="true" />
                              <span className="truncate">{file.name}</span>
                              {!isTerminalStatus && (
                                <button
                                  type="button"
                                  aria-label={`Remove ${file.name}`}
                                  title={`Remove ${file.name}`}
                                  onClick={() => {
                                    setUploadedAttachments(
                                      activeAttachments.filter((item) => item.id !== file.id),
                                    );
                                  }}
                                  className="inline-flex items-center justify-center w-5 h-5 rounded-md text-slate-500 hover:text-red-700 hover:bg-red-100 transition-colors shrink-0 cursor-pointer"
                                >
                                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                                </button>
                              )}
                            </span>
                          ))}
                        </div>
                      )}

                      {!hasResolutionEvidence && !isTerminalStatus && (
                        <p
                          role="status"
                          className="text-xs font-semibold text-[#9A3412] bg-orange-50 border border-orange-200 rounded-xl px-3 py-2"
                        >
                          Upload at least 1 evidence photo or document to enable resolving this grievance.
                        </p>
                      )}

                      <div className="flex flex-wrap gap-2.5">
                        <button
                          type="button"
                          disabled={isTerminalStatus || evidenceUploading}
                          onClick={() => resolveFileInputRef.current?.click()}
                          className="min-h-[44px] px-4 rounded-xl border border-[#0B2545] bg-white hover:bg-slate-50 text-[#0B2545] text-sm font-semibold inline-flex items-center gap-2 transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                        >
                          <Upload className="w-4 h-4 shrink-0" aria-hidden="true" />
                          <span>{evidenceUploading ? 'Uploading…' : 'Upload Files'}</span>
                        </button>
                        <motion.button
                          type="submit"
                          disabled={isTerminalStatus || !hasResolutionEvidence}
                          initial={false}
                          animate={{
                            backgroundColor:
                              hasResolutionEvidence && !isTerminalStatus ? '#047857' : '#CBD5E1',
                            color:
                              hasResolutionEvidence && !isTerminalStatus ? '#FFFFFF' : '#475569',
                          }}
                          whileHover={
                            hasResolutionEvidence && !isTerminalStatus
                              ? { backgroundColor: '#065F46' }
                              : undefined
                          }
                          transition={
                            prefersReduced
                              ? { duration: 0 }
                              : { duration: 0.35, ease: CIVIC_EASE }
                          }
                          className={`min-h-[44px] px-5 rounded-xl text-sm font-semibold inline-flex items-center gap-2 ${
                            hasResolutionEvidence && !isTerminalStatus
                              ? 'cursor-pointer shadow-xs'
                              : 'cursor-not-allowed'
                          }`}
                        >
                          <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                          <span>Mark this ticket resolved</span>
                        </motion.button>
                      </div>
                    </motion.form>
                  )}
                </AnimatePresence>

                {parallelBranches.length > 0 && (
                  <div className="pt-2">
                    <ParallelBranchTimeline
                      primaryDepartment={dept?.department_name ?? caseRow.department_id}
                      branches={parallelBranches}
                      editable
                      onToggleMerged={(branchId) => {
                        toggleParallelBranchMerged(caseRow.grievance_id, branchId);
                      }}
                      onRemove={(branchId) => {
                        removeParallelBranch(caseRow.grievance_id, branchId);
                      }}
                    />
                  </div>
                )}
              </section>

            {/* Follow-Up Status — same height as Officer Actions */}
            <aside className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs flex flex-col justify-between gap-4">
              <div className="space-y-4">
                <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100">
                  <span className="size-8 rounded-lg bg-slate-100 text-[#0B2545] flex items-center justify-center shrink-0" aria-hidden="true">
                    <Activity className="w-4 h-4" />
                  </span>
                  <h2 className="text-base font-extrabold text-[#0B2545]">Follow-Up Status</h2>
                </div>

                <dl className="divide-y divide-slate-200/80 text-xs">
                  <div className="py-3 flex items-center justify-between gap-2">
                    <dt className="flex items-center gap-2 font-semibold text-slate-700">
                      <GitBranch className="w-4 h-4 text-[#0F766E] shrink-0" aria-hidden="true" />
                      <span>Parallel Dept. Branches</span>
                    </dt>
                    <dd className="font-mono text-base font-extrabold text-[#0B2545] tabular-nums">
                      {parallelBranches.length}
                    </dd>
                  </div>

                  <div className="py-3 flex items-center justify-between gap-2">
                    <dt className="flex items-center gap-2 font-semibold text-slate-700">
                      <MessageSquare className="w-4 h-4 text-[#0B2545] shrink-0" aria-hidden="true" />
                      <span>Info Requests Sent</span>
                    </dt>
                    <dd className="font-mono text-base font-extrabold text-[#0B2545] tabular-nums">
                      {infoRequests.length}
                    </dd>
                  </div>

                  <div className="py-3 flex items-center justify-between gap-2">
                    <dt className="flex items-center gap-2 font-semibold text-slate-700 min-w-0">
                      <ArrowLeftRight
                        className={`w-4 h-4 shrink-0 ${
                          rerouteCount >= 2 ? 'text-[#C2410C]' : 'text-slate-600'
                        }`}
                        aria-hidden="true"
                      />
                      <span className="truncate">Reroute Count</span>
                      {rerouteCount >= 2 && (
                        <span className="px-1.5 py-0.5 rounded bg-amber-100 border border-amber-300 text-[10px] font-bold text-amber-900 shrink-0">
                          Loop Risk
                        </span>
                      )}
                    </dt>
                    <dd
                      className={`font-mono text-base font-extrabold tabular-nums ${
                        rerouteCount >= 2 ? 'text-[#C2410C]' : 'text-[#0B2545]'
                      }`}
                    >
                      {rerouteCount}
                    </dd>
                  </div>
                </dl>
              </div>

              <button
                type="button"
                onClick={() => {
                  const target =
                    document.getElementById('case-audit-timeline') ??
                    document.getElementById('routing-review-section');
                  target?.scrollIntoView({
                    behavior: prefersReduced ? 'auto' : 'smooth',
                    block: 'start',
                  });
                }}
                className="w-full min-h-[44px] px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-[#0B2545] text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <History className="w-3.5 h-3.5 text-[#C2410C]" aria-hidden="true" />
                <span>View Audit Timeline</span>
              </button>
            </aside>
          </div>

          {caseRow.partial_closure && (
            <section className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm break-words">
              <h2 className="font-bold text-[#0B2545]">Last partial closure</h2>
              <p className="mt-1 whitespace-pre-wrap">{caseRow.partial_closure}</p>
            </section>
          )}

          {/* Full-width Details, Evidence & Audit Sections */}
          <div className="space-y-6">
              {/* AI Explainability & Trace */}
              {explainability && (
                <section id="routing-review-section" className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4 scroll-mt-24">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="size-8 rounded-lg bg-slate-100 text-[#0B2545] flex items-center justify-center shrink-0" aria-hidden="true">
                        <RouteIcon className="w-4 h-4" />
                      </span>
                      <h2 className="text-base font-extrabold text-[#0B2545]">
                        Routing &amp; Review
                      </h2>
                    </div>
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
                  <div className="flex items-center gap-2">
                    <span className="size-8 rounded-lg bg-slate-100 text-[#0B2545] flex items-center justify-center shrink-0" aria-hidden="true">
                      <Layers className="w-4 h-4" />
                    </span>
                    <h2 className="text-base font-extrabold text-[#0B2545]">
                      Similar Cases
                    </h2>
                  </div>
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

              {/* Timeline Events */}
              {caseRow.timeline_events && caseRow.timeline_events.length > 0 && (
                <section id="case-audit-timeline" className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3 scroll-mt-24">
                  <div className="flex items-center gap-2">
                    <span className="size-8 rounded-lg bg-slate-100 text-[#0B2545] flex items-center justify-center shrink-0" aria-hidden="true">
                      <History className="w-4 h-4" />
                    </span>
                    <h2 className="text-base font-extrabold text-[#0B2545]">Case Audit &amp; Activity Timeline</h2>
                  </div>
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
        </div>
      </Layout>
    </RequireRole>
  );
}
