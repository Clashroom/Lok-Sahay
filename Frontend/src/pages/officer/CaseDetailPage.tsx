import { liveRead } from '../../services/liveRead';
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
import RainOutlook from '../../components/officer/RainOutlook';
import AdminLayout from '../../components/layout/AdminLayout';
import {
  AiSuggestionLabel,
  ConfidenceMeter,
  ErrorState,
  EvidenceCard,
  PolicyBadge,
  RequireRole,
  SlaProgress,
  StatusBadge,
} from '../../components/shared';
import InfoRequests from '../../components/shared/InfoRequests';
import PolicyQuestions, { type PolicyAnswers } from '../../components/shared/PolicyQuestions';
import ParallelBranchTimeline from '../../components/shared/ParallelBranchTimeline';
import { api } from '../../services/api';
import {
  infoRequestsFor,
  addParallelBranch,
  getRoutingApprovedState,
  listParallelBranches,
  removeParallelBranch,
  setRoutingApprovedState,
  subscribeCaseExtras,
  toggleParallelBranchMerged,
  type ParallelDepartmentBranch,
} from '../../services/caseWorkflowExtras';
import {
  approveCase,
  approveEscalation,
  sendCaseInfo,
  getAuditLog,
  getCaseById,
  getCaseExplainability,
  getCategories,
  getCategoryById,
  getDepartmentById,
  getDepartmentOfficers,
  refreshOfficerCase,
  getDepartments,
  updateParallelTask,
  isReviewerDesk,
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

  const [chosenAction, setSelectedAction] = useState<OfficerActionType>('request_info');
  const [saving, setSaving] = useState(false);
  const [actionMenuOpen, setActionMenuOpen] = useState(false);
  const actionMenuRef = useRef<HTMLDivElement>(null);
  const [sendingInfo, setSendingInfo] = useState(false);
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

  const previewBranches = useMemo<ParallelDepartmentBranch[]>(() => {
    void extrasTick;
    return !ENABLE_BACKEND_API && decodedId ? listParallelBranches(decodedId) : [];
  }, [decodedId, extrasTick]);

  const isRoutingApproved = useMemo(() => {
    void refreshTick;
    void extrasTick;
    if (!decodedId) return false;
    if (ENABLE_BACKEND_API) return getCaseById(decodedId)?.status === 'In Progress';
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
    if (ENABLE_BACKEND_API) return getCaseById(decodedId)?.transfer_streak ?? 0;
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
  const [reviewNote, setReviewNote] = useState('');

  const [reassignDeptId, setReassignDeptId] = useState<string | null>(null);
  const [reassignAssignee, setReassignAssignee] = useState<string | null>(null);

  const [uploadedAttachments, setUploadedAttachments] = useState<Array<{ id: string; name: string }> | null>(null);
  const [pair, setPair] = useState({before:'', after:''});
  const [checking, setChecking] = useState(false);
  const [evidenceUploading, setEvidenceUploading] = useState(false);
  useEffect(() => {
    if (!ENABLE_BACKEND_API || saving || sendingInfo || evidenceUploading || !decodedId) return;
    const controller = new AbortController();
    const refresh = async () => {
      if (!document.hidden && await refreshOfficerCase(decodedId, controller.signal)) {
        setUploadedAttachments(null);
        setRefreshTick(t => t + 1);
      }
    };
    const stop = liveRead(refresh, 20000, false);
    return () => {
      controller.abort();
      stop();
    };
  }, [decodedId, saving, sendingInfo, evidenceUploading]);
  const resolveFileInputRef = useRef<HTMLInputElement>(null);
  const [resolutionText, setResolutionText] = useState('');
  const [resolutionAnswers, setResolutionAnswers] = useState<PolicyAnswers>({});
  const [prevDecodedId, setPrevDecodedId] = useState(decodedId);

  if (prevDecodedId !== decodedId) {
    setPrevDecodedId(decodedId);
    setSelectedAction('request_info');
    setInfoRequestText('');
    setExtraDeptId('');
    setExtraDeptNote('');
    setOverrideCatId(null);
    setOverridePriority(null);
    setOverrideDeptId(null);
    setOverrideReason('');
    setReviewNote('');
    setReassignDeptId(null);
    setReassignAssignee(null);
    setResolutionText('');
    setResolutionAnswers({});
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

  const infoRequests = infoRequestsFor(caseRow);
  const selectedAction = caseRow.routing_locked ? 'reassign' : chosenAction;
  const currentActionOption = actionOptions.find(opt => opt.value === selectedAction) ?? actionOptions[0];
  const parallelBranches = ENABLE_BACKEND_API ? caseRow.parallel_branches ?? [] : previewBranches;
  const activeTasks = parallelBranches.filter(b => b.status === 'active');
  const myTask = caseRow.parallel_only && activeTasks.find(b => b.departmentId === session?.department_id);
  const canManage = !isTerminalStatus && !caseRow.parallel_only && !caseRow.routing_locked && !caseRow.escalation_hold;
  const escalationTarget = isReviewerDesk() ? 'restricted reviewer' : caseRow.escalation_level === 2 ? 'senior officer' : 'supervisor';
  const effectiveCatId = overrideCatId ?? caseRow.category_id;
  const effectivePriority = overridePriority ?? caseRow.priority;
  const effectiveDeptId = overrideDeptId ?? caseRow.department_id;
  const effectiveReassignDeptId = reassignDeptId ?? caseRow.department_id;
  const officers = getDepartmentOfficers(effectiveReassignDeptId, caseRow.sla_cycle ? caseRow.escalation_level : 0);
  const effectiveReassignAssignee = reassignAssignee ??
    officers.find(o => o.id === caseRow.assigned_officer)?.id ?? '';

  const catRule = getCategoryById(caseRow.category_id);
  const dept = getDepartmentById(caseRow.department_id);
  const isProtected = caseRow.sensitive || caseRow.identity_hiding || Boolean(catRule?.sensitive);
  const needsReview = isProtected || caseRow.policy_review || Boolean(catRule && !catRule.auto_resolution_allowed);

  const saveAction = async (operation: () => Promise<unknown>) => {
    if (saving) return;
    setSaving(true);
    try {
      await operation();
    } finally {
      setSaving(false);
    }
  };

  const handleApprove = async () => {
    const updated = await approveCase(
      caseRow.grievance_id,
      actorId,
      'Routing, category, and priority verified by human officer.'
    );
    if (updated) {
      if (!ENABLE_BACKEND_API) setRoutingApprovedState(caseRow.grievance_id, true);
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
      if (!ENABLE_BACKEND_API) setRoutingApprovedState(caseRow.grievance_id, false);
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
  const road = caseRow.category_id === 'C001';
  const photos = activeAttachments.filter(f => /\.(jpe?g|png|webp|gif)$/i.test(f.name));
  const officerPhotos = photos.filter(f => f.name.startsWith('officer-'));
  const originals = photos.filter(f => !f.name.startsWith('officer-'));
  const beforeOptions = originals.length ? originals : officerPhotos;
  const check = caseRow.road_check;
  const before = beforeOptions.find(f => f.id === pair.before)?.id || beforeOptions.find(f => f.id === check?.before)?.id || beforeOptions[0]?.id;
  const afterOptions = officerPhotos.filter(f => f.id !== before);
  const after = afterOptions.find(f => f.id === pair.after)?.id || afterOptions.find(f => f.id === check?.after)?.id || afterOptions.at(-1)?.id;
  const currentCheck = check && check.key === JSON.stringify(activeAttachments.map(f=>f.id).sort()) &&
    check.before === before && check.after === after ? check : null;
  const hasResolutionEvidence = road ? currentCheck?.good === true : caseRow.evidence_mode === 'officer_note' ||
    (caseRow.evidence_mode === 'before_after'
      ? activeAttachments.filter(file => /^officer-.*\.(jpe?g|png|webp|gif)$/i.test(file.name)).length >= 2
      : activeAttachments.length > 0);
  const questions = caseRow.follow_up ?? [];
  const pendingAnswers = questions.filter(({ field_id, type, constraint }) => {
    const value = resolutionAnswers[field_id];
    if (type === 'boolean') return typeof value !== 'boolean';
    if (type === 'enum') return typeof value !== 'string' || !constraint.split('|').includes(value);
    if (type === 'integer') {
      const [min, max] = constraint.split('..').map(Number);
      return typeof value !== 'number' || !Number.isInteger(value) || value < min || value > max;
    }
    return typeof value !== 'string' || !value.trim();
  });
  const canResolve = canManage && !pendingAnswers.length && !!resolutionText.trim() &&
    hasResolutionEvidence && !activeTasks.length && !evidenceUploading && !saving;

  const handleResolve = async (e: FormEvent) => {
    e.preventDefault();
    if (!canResolve) return;
    const answers = questions.length ? Object.fromEntries(
      questions.map(q => [q.field_id, resolutionAnswers[q.field_id]])
    ) : undefined;
    const updated = await resolveCase(caseRow.grievance_id, resolutionText.trim(), actorId, answers);
    if (updated) {
      setResolutionText('');
      setResolutionAnswers({});
      setRefreshTick((t) => t + 1);
      setActionBanner({
        type: 'success',
        text: `Marked ${caseRow.grievance_id} as Resolved by human officer (${actorId}). Citizen can now confirm closure on /tracker.`,
      });
    }
  };

  const handleRemoveAttachment = async (file: { id: string; name: string }) => {
    if (evidenceUploading) return;
    const remaining = activeAttachments.filter(item => item.id !== file.id);
    if (!ENABLE_BACKEND_API || file.id.startsWith('local-')) {
      setUploadedAttachments(remaining);
      return;
    }

    setEvidenceUploading(true);
    try {
      await api<{ deleted: boolean }>(
        `officer/attachment?id=${encodeURIComponent(file.id)}`,
        undefined,
        'DELETE',
      );
      setUploadedAttachments(remaining);
      setActionBanner({ type: 'success', text: `Deleted ${file.name}.` });
    } catch (error) {
      setActionBanner({
        type: 'error',
        text: error instanceof Error && error.message
          ? error.message
          : `Could not delete ${file.name}. Please retry.`,
      });
    } finally {
      setEvidenceUploading(false);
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

          {caseRow.escalation_hold && (
            <div role="alert" className="rounded-xl border border-orange-300 bg-orange-50 p-4 text-sm text-orange-950">
              <strong>{caseRow.escalation_hold === 'PRIORITY_REVIEW' ? 'High-priority dispute: admin approval required'
                : caseRow.escalation_hold === 'NO_OWNER' ? 'Human intervention: no eligible officer'
                : 'Human intervention required at senior level'}</strong>
              <p>Review the grievance, evidence and <a href="#case-audit-timeline" className="underline">timeline</a> before authorizing further work. The new deadline starts on approval.</p>
            </div>
          )}
          {caseRow.routing_locked && (
            <div role="alert" className="rounded-xl border border-red-300 bg-red-50 p-4 text-sm text-red-900">
              <strong>Routing loop blocked: {caseRow.previous_department_id} ↔ {caseRow.department_id}</strong>
              <p>After two round trips, department access was suspended. Assign a responsible department below to release the case.</p>
            </div>
          )}
          {/* Sensitive Policy Guard Banner */}
          {needsReview && (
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
                  {isProtected ? 'Sensitive / Protected Policy Active' : 'Human review required'} — Grievance Resolution Required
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
                {caseRow.escalation_hold ? <p className="text-sm font-semibold text-orange-800">Awaiting review · SLA paused</p> : <SlaProgress
                  slaHours={caseRow.sla_days * 24}
                  createdIso={caseRow.sla_started_at ?? caseRow.submission_date}
                  status={caseRow.status}
                />}
                {!!caseRow.sla_cycle && !caseRow.escalation_hold && caseRow.due_at && (
                  <p className="text-xs font-semibold text-[#0B2545]">Escalation: {escalationTarget} · Due {new Date(caseRow.due_at).toLocaleString('en-IN')}</p>
                )}
                {!caseRow.escalation_hold && caseRow.sla_risk && caseRow.sla_risk.band !== 'NONE' && (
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
                    <RainOutlook risk={caseRow.sla_risk} />
                    {caseRow.sla_risk.suggestedAction && (
                      <p
                        className="text-[11px] text-slate-600 leading-snug"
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
                onClick={() => saveAction(handleApprove)}
                disabled={!canManage || isRoutingApproved || saving}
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
              {caseRow.escalation_hold ? (
                <form className="space-y-3" onSubmit={e => {
                  e.preventDefault();
                  void saveAction(async () => {
                    const updated = await approveEscalation(caseRow, reviewNote.trim());
                    if (!updated) return;
                    setReviewNote('');
                    setRefreshTick(t => t + 1);
                    setActionBanner({ type: 'success', text: 'Review approved. Assigned to ' + updated.assigned_officer + '.' });
                  });
                }}>
                  <h2 id="officer-actions-heading" className="text-base font-extrabold text-[#0B2545]">Escalation review</h2>
                  {caseRow.resolution_text && <p className="text-sm"><strong>Previous resolution:</strong> {caseRow.resolution_text}</p>}
                  {caseRow.closure_feedback?.resolved === false && <p className="rounded-xl bg-orange-50 p-3 text-sm text-orange-950"><strong>Citizen dispute:</strong> {caseRow.closure_feedback.comment}</p>}
                  <label className="block text-sm font-semibold">Review decision and instructions
                    <textarea required maxLength={5000} rows={3} value={reviewNote} onChange={e => setReviewNote(e.target.value)}
                      className="mt-2 block w-full rounded-xl border border-slate-300 p-3 font-normal" />
                  </label>
                  <button disabled={saving || !reviewNote.trim()} className="min-h-11 rounded-xl bg-[#0B2545] px-5 text-sm font-bold text-white disabled:opacity-50">
                    Approve and assign to {escalationTarget}
                  </button>
                </form>
              ) : myTask ? (
                <form className="space-y-3" onSubmit={e => {
                  e.preventDefault();
                  void saveAction(() => updateParallelTask(caseRow.grievance_id, {
                    action: 'COMPLETE_PARALLEL', branchId: myTask.id, note: extraDeptNote.trim(),
                  }));
                }}>
                  <h2 id="officer-actions-heading" className="text-base font-extrabold text-[#0B2545]">Your department’s parallel task</h2>
                  <p className="text-sm text-slate-600">Primary responsibility remains with {dept?.department_name}. Complete only your part of the work.</p>
                  <p className="rounded-xl bg-orange-50 p-3 text-sm text-orange-900 [overflow-wrap:anywhere]">{myTask.note || 'Assist the primary department.'}</p>
                  <label className="block text-xs font-bold text-slate-700">Work completed
                    <textarea required maxLength={2000} rows={3} value={extraDeptNote} onChange={e => setExtraDeptNote(e.target.value)}
                      className="mt-1 block w-full rounded-xl border border-slate-300 p-3 text-sm font-normal" />
                  </label>
                  <button disabled={saving || !extraDeptNote.trim()} className="min-h-11 rounded-xl bg-[#0B2545] px-5 text-sm font-semibold text-white disabled:opacity-50">Complete parallel task</button>
                </form>
              ) : <>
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
                    disabled={caseRow.routing_locked || saving}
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
                        {actionOptions.filter(opt => !isReviewerDesk() || !['reassign', 'assign_more'].includes(opt.value)).map((opt) => {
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
                      onSubmit={async (e) => {
                        e.preventDefault();
                        if (sendingInfo || !infoRequestText.trim() || isTerminalStatus) return;
                        setSendingInfo(true);
                        try {
                          const saved = await sendCaseInfo(caseRow, infoRequestText);
                          if (!saved) return;
                          setInfoRequestText('');
                          setRefreshTick(t => t + 1);
                          setActionBanner({ type: 'success', text: 'Information request sent to the complainant.' });
                        } catch {
                          setActionBanner({ type: 'error', text: 'Request not saved. Please try again.' });
                        } finally {
                          setSendingInfo(false);
                        }
                      }}
                      className="space-y-3"
                    >
                      <div>
                        <label htmlFor="request-info-msg" className="block text-xs font-bold text-slate-700 mb-1">
                          Message to Complainant
                        </label>
                        <textarea
                          id="request-info-msg"
                          maxLength={5000}
                          disabled={sendingInfo || isTerminalStatus}
                          rows={3}
                          value={infoRequestText}
                          onChange={(e) => setInfoRequestText(e.target.value)}
                          placeholder="Ask for a nearby landmark, date, or bill reference..."
                          className="w-full p-3 rounded-xl border border-slate-300 bg-white text-xs sm:text-sm text-slate-900 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[#0B2545]"
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={sendingInfo || isTerminalStatus || !infoRequestText.trim()}
                        className="min-h-[44px] px-5 rounded-xl bg-[#0B2545] hover:bg-[#C2410C] disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-semibold transition-colors cursor-pointer"
                      >
                        {sendingInfo ? 'Sending…' : 'Send Info Request'}
                      </button>

                      <InfoRequests row={caseRow} />
                    </motion.form>
                  )}

                  {selectedAction === 'override' && (
                    <motion.form
                      key="action-override"
                      initial={prefersReduced ? false : { opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={prefersReduced ? undefined : { opacity: 0, y: -4 }}
                      transition={{ duration: 0.18, ease: CIVIC_EASE }}
                      onSubmit={e => { e.preventDefault(); void saveAction(() => handleOverride(e)); }}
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
                          required
                          maxLength={5000}
                          rows={2}
                          value={overrideReason}
                          onChange={(e) => setOverrideReason(e.target.value)}
                          placeholder="Why are you overriding the AI suggestion?"
                          className="w-full p-2.5 rounded-xl border border-slate-300 bg-white text-xs text-slate-900 placeholder:text-slate-500"
                        />
                      </div>

                      <button
                        type="submit"
                        disabled={!canManage || saving || !overrideReason.trim()}
                        className="min-h-[44px] px-5 rounded-xl border border-[#C2410C] text-[#C2410C] hover:bg-orange-50 text-sm font-semibold transition-colors cursor-pointer disabled:opacity-50"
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
                      onSubmit={e => { e.preventDefault(); void saveAction(() => handleReassign(e)); }}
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
                            onChange={(e) => { setReassignDeptId(e.target.value); setReassignAssignee(''); }}
                            className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 bg-white text-xs text-slate-900"
                          >
                            {departments.map((d) => (
                              <option key={d.department_id} value={d.department_id} disabled={activeTasks.some(b => b.departmentId === d.department_id)}>
                                {d.department_id} — {d.department_name}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label htmlFor="reassign-officer" className="block text-xs font-bold text-slate-700 mb-1">
                            Assignee {caseRow.sla_cycle ? '(Required)' : '(Optional)'}
                          </label>
                          <select
                            id="reassign-officer"
                            value={effectiveReassignAssignee}
                            onChange={(e) => setReassignAssignee(e.target.value)}
                            className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 bg-white text-xs text-slate-900 placeholder:text-slate-500"
                          >
                            <option value="">{caseRow.sla_cycle ? 'Select an eligible officer' : 'Department duty desk'}</option>
                            {officers.map(o => <option key={o.id} value={o.id}>{o.id} — {o.displayName}</option>)}
                          </select>
                        </div>
                      </div>

                      {rerouteCount === 3 && caseRow.previous_department_id === effectiveReassignDeptId && (
                        <p role="alert" className="text-sm font-semibold text-red-800">This transfer completes a second round trip. Department access will be suspended for admin review.</p>
                      )}
                      <button
                        type="submit"
                        disabled={saving || isTerminalStatus || (!!caseRow.sla_cycle && !effectiveReassignAssignee)}
                        className="min-h-[44px] px-5 rounded-xl bg-[#0B2545] hover:bg-[#102E54] text-white text-sm font-semibold transition-colors cursor-pointer disabled:opacity-50"
                      >
                        {caseRow.routing_locked ? 'Release and assign department' : 'Reassign Department'}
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
                        void saveAction(async () => {
                          if (ENABLE_BACKEND_API) {
                            const saved = await updateParallelTask(caseRow.grievance_id, {
                              action: 'ASSIGN_PARALLEL', department_id: extraDeptId, note: extraDeptNote.trim(),
                            });
                            if (!saved) return;
                            setRefreshTick(t => t + 1);
                          } else {
                            addParallelBranch(caseRow.grievance_id, extraDeptId, targetDept.department_name, extraDeptNote, actorId);
                          }
                          setExtraDeptId('');
                          setExtraDeptNote('');
                          setActionBanner({ type: 'success', text: 'Parallel task assigned to ' + targetDept.department_name + '.' });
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
                            maxLength={2000}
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
                        disabled={!extraDeptId || !canManage || saving}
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
                      onSubmit={e => { e.preventDefault(); void saveAction(() => handleResolve(e)); }}
                      className="space-y-4"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-xs text-slate-700">
                          {road ? 'Use the original complaint photo or upload a before photo, then upload a fresh after photo. Keep camera timestamps and show the same landmarks.'
                            : caseRow.evidence_mode === 'officer_note'
                            ? 'The resolution summary is your required work note. Supporting files are optional.'
                            : caseRow.evidence_mode === 'before_after'
                              ? 'Upload two distinct officer photos (before and after) and enter a resolution summary.'
                              : 'Upload at least one proof photo or document and enter a resolution summary.'}
                        </p>
                        {isProtected && (
                          <ExclamationTriangleIcon className="w-4 h-4 text-[#C2410C] shrink-0" aria-hidden="true" />
                        )}
                      </div>

                      {!!questions.length && (
                        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 space-y-2">
                          <PolicyQuestions questions={questions} answers={resolutionAnswers} onChange={setResolutionAnswers} />
                          <p className="text-xs text-amber-900">
                            Record only verified answers. If unknown, ask the citizen to complete these details in the tracker.
                          </p>
                        </div>
                      )}
                      <div>
                        <label htmlFor="resolution-notes" className="block text-xs font-bold text-slate-700 mb-1">
                          Action Taken / Resolution Summary <span className="text-red-700" aria-hidden="true">*</span>
                        </label>
                        <textarea
                          id="resolution-notes"
                          required
                          maxLength={5000}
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
                              {!isTerminalStatus && (!road || file.name.startsWith('officer-')) && (
                                <button
                                  type="button"
                                  aria-label={`Remove ${file.name}`}
                                  title={`Remove ${file.name}`}
                                  disabled={evidenceUploading}
                                  onClick={() => void handleRemoveAttachment(file)}
                                  className="inline-flex items-center justify-center w-5 h-5 rounded-md text-slate-500 hover:text-red-700 hover:bg-red-100 transition-colors shrink-0 cursor-pointer"
                                >
                                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                                </button>
                              )}
                            </span>
                          ))}
                        </div>
                      )}

                      {road && (
                        <section className="space-y-3 rounded-xl border border-slate-200 p-4 text-sm">
                          <strong>Road repair verification</strong>
                          {(['before','after'] as const).map(role => (
                            <label key={role} className="block capitalize">{role} photo
                              <select className="ml-2 rounded border p-1" disabled={evidenceUploading || isTerminalStatus}
                                value={(role === 'before' ? before : after) || ''}
                                onChange={e => setPair({...pair,[role]:e.target.value})}>
                                {!(role === 'before' ? before : after) && <option value="">Upload photo</option>}
                                {(role === 'before' ? beforeOptions : afterOptions).map(f =>
                                  <option key={f.id} value={f.id}>{f.name}</option>)}
                              </select>
                            </label>
                          ))}
                          {!isTerminalStatus && <button type="button" className="rounded-lg bg-slate-800 px-3 py-2 text-white disabled:opacity-50"
                            disabled={!before || !after || evidenceUploading || saving}
                            onClick={async () => {
                              setChecking(true);
                              setEvidenceUploading(true);
                              try {
                                await api('officer/road-check', {id:caseRow.grievance_id,before,after});
                                if (!await refreshOfficerCase(caseRow.grievance_id, AbortSignal.timeout(15000))) throw new Error('Refresh to see the check result.');
                                setUploadedAttachments(null);
                                setRefreshTick(t=>t+1);
                                setActionBanner(null);
                              } catch (err) {
                                setActionBanner({type:'error',text:err instanceof Error ? err.message : 'Verification failed. Retry.'});
                              } finally { setChecking(false); setEvidenceUploading(false); }
                            }}>{checking ? 'Comparing photos…' : 'Check road photos'}</button>}
                          <div role="status" className="space-y-1">
                            {currentCheck ? <>
                              <strong className={currentCheck.good ? 'text-green-800' : 'text-orange-800'}>
                                {currentCheck.good ? 'Good — review before resolving' : 'Needs more evidence — sent to human review'}
                              </strong>
                              <p>Matched: {currentCheck.matched}</p><p>Changed: {currentCheck.changed}</p>
                              <p>Concerns: {currentCheck.concerns.join(' ') || 'None flagged'}</p>
                              <p>Uncertain: {currentCheck.uncertain.join(' ') || 'None flagged'}</p>
                              <p>{currentCheck.location} {currentCheck.timing}</p>
                            </> : 'Resolution requires a Good result for the selected photos.'}
                          </div>
                          <p className="text-xs">AI cannot prove a repair or misconduct. Check the evidence yourself.</p>
                        </section>
                      )}
                      {!road && !hasResolutionEvidence && !isTerminalStatus && (
                        <p
                          role="status"
                          className="text-xs font-semibold text-[#9A3412] bg-orange-50 border border-orange-200 rounded-xl px-3 py-2"
                        >
                          {caseRow.evidence_mode === 'before_after' ? 'Upload two distinct officer photos: before and after.'
                            : 'Upload at least 1 evidence photo or document to enable resolving this grievance.'}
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
                          disabled={!canResolve}
                          initial={false}
                          animate={{
                            backgroundColor:
                              canResolve ? '#047857' : '#CBD5E1',
                            color:
                              canResolve ? '#FFFFFF' : '#475569',
                          }}
                          whileHover={
                            canResolve
                              ? { backgroundColor: '#065F46' }
                              : undefined
                          }
                          transition={
                            prefersReduced
                              ? { duration: 0 }
                              : { duration: 0.35, ease: CIVIC_EASE }
                          }
                          className={`min-h-[44px] px-5 rounded-xl text-sm font-semibold inline-flex items-center gap-2 ${
                            canResolve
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
                </>}

                {parallelBranches.length > 0 && (
                  <div className="pt-2">
                    <ParallelBranchTimeline
                      primaryDepartment={dept?.department_name ?? caseRow.department_id}
                      branches={parallelBranches}
                      editable={canManage && !saving}
                      onToggleMerged={(branchId) => {
                        if (!ENABLE_BACKEND_API) return void toggleParallelBranchMerged(caseRow.grievance_id, branchId);
                        const merged = parallelBranches.find(b => b.id === branchId)?.status === 'merged';
                        void saveAction(async () => {
                          if (await updateParallelTask(caseRow.grievance_id, {
                            action: merged ? 'REOPEN_PARALLEL' : 'COMPLETE_PARALLEL', branchId,
                          })) setRefreshTick(t => t + 1);
                        });
                      }}
                      onRemove={(branchId) => {
                        if (!ENABLE_BACKEND_API) return void removeParallelBranch(caseRow.grievance_id, branchId);
                        void saveAction(async () => {
                          if (await updateParallelTask(caseRow.grievance_id, { action: 'REMOVE_PARALLEL', branchId })) setRefreshTick(t => t + 1);
                        });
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
                </section>
              )}

              {ENABLE_BACKEND_API && !caseRow.parallel_only && <CaseMemory key={caseRow.grievance_id + caseRow.category_id} id={caseRow.grievance_id} />}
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

              {/* Case Audit & Activity Timeline */}
              {caseRow.timeline_events && caseRow.timeline_events.length > 0 && (
                <section id="case-audit-timeline" className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3 scroll-mt-24">
                  <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200">
                    <div className="flex items-center gap-2">
                      <span className="size-8 rounded-lg bg-slate-100 text-[#0B2545] flex items-center justify-center shrink-0" aria-hidden="true">
                        <History className="w-4 h-4" />
                      </span>
                      <h2 className="text-base font-extrabold text-[#0B2545]">Case Audit &amp; Activity Timeline</h2>
                    </div>
                    <span className="text-xs font-mono text-slate-500">
                      {caseRow.grievance_id} · Filed {caseRow.submitted_at ? new Date(caseRow.submitted_at).toLocaleString('en-IN') : caseRow.submission_date}
                    </span>
                  </div>
                  <ol className="divide-y divide-slate-200">
                    {caseRow.timeline_events.map((ev) => (
                      <li key={ev.id} className="py-3.5 first:pt-1 last:pb-1 space-y-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-2 text-xs sm:text-sm font-bold text-[#0B2545]">
                            <span
                              aria-hidden="true"
                              className={`w-2 h-2 rounded-full shrink-0 ${ev.trigger ? 'bg-[#C2410C]' : 'bg-slate-400'}`}
                            />
                            <span>{ev.title}</span>
                          </span>
                          <span className="text-xs font-mono tabular-nums text-slate-500">
                            {ev.timestamp.includes('T') && !isNaN(Date.parse(ev.timestamp)) ? new Date(ev.timestamp).toLocaleString('en-IN') : ev.timestamp}
                          </span>
                        </div>
                        {ev.trigger && (
                          <p className="pl-4 text-xs font-semibold text-[#9A3412]">
                            {ev.previous_owner ?? (ev.trigger === 'approval' ? 'Review desk' : 'Duty desk')} → {ev.next_owner ?? 'Review desk'}
                          </p>
                        )}
                        <p className="pl-4 text-xs sm:text-sm text-slate-700 leading-relaxed [overflow-wrap:anywhere]">{ev.detail}</p>
                        <p className="pl-4 text-[11px] font-medium text-slate-500">Actor: {ev.actor}</p>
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
