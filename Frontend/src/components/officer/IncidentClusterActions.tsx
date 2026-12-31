import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  ArrowLeftRight,
  Check,
  CheckCircle2,
  ChevronDown,
  FileText,
  GitBranch,
  MessageSquare,
  SlidersHorizontal,
  Upload,
  X,
} from 'lucide-react';
import { ENABLE_BACKEND_API } from '../../config/siteConfig';
import { CIVIC_EASE } from '../../lib/motion';
import { api } from '../../services/api';
import {
  addParallelBranch,
  infoRequestsFor,
  listParallelBranches,
  removeParallelBranch,
  setRoutingApprovedState,
  subscribeCaseExtras,
  toggleParallelBranchMerged,
} from '../../services/caseWorkflowExtras';
import {
  getCaseById,
  getCategories,
  getDepartmentById,
  getDepartments,
  overrideCase,
  reassignCase,
  resolveConfirmedIncident,
  sendCaseInfo,
} from '../../services/dataRepo';
import ParallelBranchTimeline from '../shared/ParallelBranchTimeline';
import type { IncidentGroup, PriorityLevel } from '../../types/domain';

type ClusterActionType =
  | 'request_info'
  | 'override'
  | 'reassign'
  | 'assign_more'
  | 'resolve';

interface AttachedEvidence {
  id: string;
  name: string;
}

export interface IncidentClusterActionsProps {
  incident: IncidentGroup;
  actorId: string;
  onUpdated: (message: string, type?: 'success' | 'error') => void;
}

function makeRequestId(incidentId: string): string {
  const rand = globalThis.crypto?.randomUUID?.().slice(0, 8) ?? String(Date.now());
  return `cluster-resolve-${incidentId}-${rand}`;
}

function isImageEvidence(file: AttachedEvidence): boolean {
  return /\.(jpe?g|png|webp|gif)$/i.test(file.name);
}

export default function IncidentClusterActions({
  incident,
  actorId,
  onUpdated,
}: IncidentClusterActionsProps) {
  const prefersReduced = useReducedMotion();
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

  const primaryId = incident.primary_id ?? incident.member_ids[0] ?? '';
  const primaryCase = primaryId ? getCaseById(primaryId) : null;
  const memberCount = incident.member_ids.length;
  const primaryDeptName =
    getDepartmentById(incident.department_id)?.department_name ?? incident.department_id;

  const [selectedAction, setSelectedAction] = useState<ClusterActionType>('request_info');
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const [busy, setBusy] = useState(false);
  const [extrasTick, setExtrasTick] = useState(0);

  // Action states
  const [infoText, setInfoText] = useState('');
  const [overrideCatId, setOverrideCatId] = useState(incident.category_id);
  const [overridePriority, setOverridePriority] = useState<PriorityLevel>(incident.priority);
  const [overrideDeptId, setOverrideDeptId] = useState(incident.department_id);
  const [overrideReason, setOverrideReason] = useState('');

  const [reassignDeptId, setReassignDeptId] = useState(incident.department_id);
  const [reassignAssignee, setReassignAssignee] = useState('');

  const [extraDeptId, setExtraDeptId] = useState('');
  const [extraDeptNote, setExtraDeptNote] = useState('');

  const [resolutionText, setResolutionText] = useState('');
  const [attachments, setAttachments] = useState<AttachedEvidence[]>([]);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [prevIncidentId, setPrevIncidentId] = useState(incident.incident_id);
  if (prevIncidentId !== incident.incident_id) {
    setPrevIncidentId(incident.incident_id);
    setOverrideCatId(incident.category_id);
    setOverridePriority(incident.priority);
    setOverrideDeptId(incident.department_id);
    setOverrideReason('');
    setReassignDeptId(incident.department_id);
    setReassignAssignee('');
    setExtraDeptId('');
    setExtraDeptNote('');
    setInfoText('');
    setResolutionText('');
    setAttachments([]);
  }

  useEffect(() => subscribeCaseExtras(() => setExtrasTick((t) => t + 1)), []);

  useEffect(() => {
    if (!menuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setMenuOpen(false);
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [menuOpen]);

  const primaryBranches = useMemo(() => {
    void extrasTick;
    return primaryId ? listParallelBranches(primaryId) : [];
  }, [primaryId, extrasTick]);

  const primaryInfoRequests = useMemo(() => {
    void extrasTick;
    return primaryCase ? infoRequestsFor(primaryCase) : [];
  }, [primaryCase, extrasTick]);

  const requiresBeforeAfter = incident.member_ids.some(
    id => getCaseById(id)?.category_id !== 'C001' && getCaseById(id)?.evidence_mode === 'before_after',
  );
  const pendingRoad = incident.member_ids.some(id => {
    const item = getCaseById(id);
    return item?.category_id === 'C001' && (!item.road_check?.good ||
      item.road_check.key !== JSON.stringify((item.attachments ?? []).map(f => f.id).sort()));
  });
  const allRoad = incident.member_ids.length > 0 && incident.member_ids.every(id => getCaseById(id)?.category_id === 'C001');
  const hasEvidence = pendingRoad ? false : allRoad ? true : requiresBeforeAfter
    ? attachments.filter(isImageEvidence).length >= 2
    : attachments.length > 0;
  const isAlreadyResolved = incident.status === 'Resolved';

  const actionOptions: Array<{
    value: ClusterActionType;
    label: string;
    hint: string;
    icon: typeof MessageSquare;
  }> = [
    {
      value: 'request_info',
      label: 'Request Info',
      hint: primaryId ? `Primary ticket only (${primaryId})` : 'Primary ticket only',
      icon: MessageSquare,
    },
    {
      value: 'override',
      label: 'Category Override',
      hint: `Applies to all ${memberCount} ticket(s)`,
      icon: SlidersHorizontal,
    },
    {
      value: 'reassign',
      label: 'Department Reassign',
      hint: `Applies to all ${memberCount} ticket(s)`,
      icon: ArrowLeftRight,
    },
    {
      value: 'assign_more',
      label: 'Assign More Department',
      hint: `Parallel branch on all ${memberCount} ticket(s)`,
      icon: GitBranch,
    },
    {
      value: 'resolve',
      label: 'Grievance Resolution',
      hint: `Evidence required · resolves ${memberCount}`,
      icon: CheckCircle2,
    },
  ];
  const currentOption =
    actionOptions.find((opt) => opt.value === selectedAction) ?? actionOptions[0];

  const handleRequestInfo = async (e: FormEvent) => {
    e.preventDefault();
    if (!primaryCase || !infoText.trim() || busy) return;
    setBusy(true);
    try {
      const saved = await sendCaseInfo(primaryCase, infoText.trim());
      if (saved) {
        setInfoText('');
        onUpdated(`Info request sent to primary ticket ${primaryId} only.`);
      } else {
        onUpdated('Could not send info request. Verify the primary ticket is still open.', 'error');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleOverrideAll = async (e: FormEvent) => {
    e.preventDefault();
    if (!overrideReason.trim()) {
      onUpdated('Please provide an override reason for the audit log.', 'error');
      return;
    }
    setBusy(true);
    try {
      let updatedCount = 0;
      for (const mid of incident.member_ids) {
        const res = await overrideCase(
          mid,
          {
            category_id: overrideCatId,
            priority: overridePriority,
            department_id: overrideDeptId,
            reason: overrideReason.trim(),
          },
          actorId,
        );
        if (res) updatedCount += 1;
      }
      if (updatedCount > 0) {
        setOverrideReason('');
        onUpdated(
          `Applied category override (${overridePriority}) across ${updatedCount} of ${memberCount} ticket(s) in ${incident.incident_id}.`,
        );
      } else {
        onUpdated('No tickets in this cluster could be overridden.', 'error');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleReassignAll = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      let updatedCount = 0;
      for (const mid of incident.member_ids) {
        const res = await reassignCase(
          mid,
          reassignDeptId,
          reassignAssignee.trim() || undefined,
          actorId,
        );
        if (res) {
          setRoutingApprovedState(mid, false);
          updatedCount += 1;
        }
      }
      const nextDept = getDepartmentById(reassignDeptId)?.department_name ?? reassignDeptId;
      if (updatedCount > 0) {
        setReassignAssignee('');
        onUpdated(
          `Reassigned ${updatedCount} of ${memberCount} ticket(s) in ${incident.incident_id} to ${nextDept}.`,
        );
      } else {
        onUpdated('Could not reassign tickets in this cluster.', 'error');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleAssignMoreAll = (e: FormEvent) => {
    e.preventDefault();
    const targetDept = departments.find((d) => d.department_id === extraDeptId);
    if (!targetDept) {
      onUpdated('Select an additional department to assign in parallel.', 'error');
      return;
    }
    const sharedBranchId = `br-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    for (const mid of incident.member_ids) {
      addParallelBranch(
        mid,
        targetDept.department_id,
        targetDept.department_name,
        extraDeptNote,
        actorId,
        sharedBranchId,
      );
    }
    setExtraDeptId('');
    setExtraDeptNote('');
    onUpdated(
      `Assigned parallel branch (${targetDept.department_name}) to all ${memberCount} ticket(s) in ${incident.incident_id}.`,
    );
  };

  const handleFilePick = async (picked: File[]) => {
    if (picked.length === 0) return;
    const allowed = new Set(['jpg', 'jpeg', 'png', 'webp', 'gif', 'pdf', 'doc', 'docx', 'txt']);
    const valid = picked.filter((f) => {
      const ext = f.name.toLowerCase().split('.').pop() ?? '';
      return allowed.has(ext) && f.size > 0 && f.size <= 5 * 1024 * 1024;
    });
    if (valid.length === 0) {
      onUpdated('Please choose valid image or document files (max 5 MB each).', 'error');
      return;
    }

    if (!ENABLE_BACKEND_API) {
      const added = valid.map((f, idx) => ({
        id: `cluster-local-${Date.now()}-${idx}`,
        name: f.name,
      }));
      setAttachments((prev) => [...prev, ...added]);
      onUpdated(`Attached ${added.length} evidence file(s) for cluster resolution.`);
      return;
    }

    setUploading(true);
    try {
      let uploadedFirst: AttachedEvidence[] = [];
      for (const mid of incident.member_ids) {
        if (getCaseById(mid)?.category_id === 'C001') continue;
        const formData = new FormData();
        formData.append('grievanceId', mid);
        for (const file of valid) formData.append('files', file);
        const result = await api<{ attachments: AttachedEvidence[] }>(
          'officer/attachment',
          formData,
        );
        if (uploadedFirst.length === 0 && result.attachments?.length) {
          uploadedFirst = result.attachments;
        }
      }
      if (uploadedFirst.length > 0) {
        setAttachments((prev) => [...prev, ...uploadedFirst]);
        onUpdated(
          `Uploaded ${uploadedFirst.length} evidence file(s) across all ${memberCount} ticket(s).`,
        );
      }
    } catch (error) {
      onUpdated(
        error instanceof Error && error.message
          ? error.message
          : 'Could not upload evidence files. Please retry.',
        'error',
      );
    } finally {
      setUploading(false);
    }
  };

  const handleResolveCluster = async (e: FormEvent) => {
    e.preventDefault();
    if (!hasEvidence) {
      onUpdated(
        requiresBeforeAfter
          ? 'Upload two distinct before-and-after photos before resolving this incident cluster.'
          : 'Upload at least one evidence photo or document before resolving this incident cluster.',
        'error',
      );
      return;
    }
    if (!resolutionText.trim()) {
      onUpdated('Enter a verified resolution summary before resolving this cluster.', 'error');
      return;
    }
    setBusy(true);
    try {
      const expectedRevision = incident.confirmed_revision ?? incident.membership_revision ?? 1;
      const result = await resolveConfirmedIncident(
        {
          incidentId: incident.incident_id,
          expectedRevision,
          requestId: makeRequestId(incident.incident_id),
          resolutionText: resolutionText.trim(),
        },
        actorId,
      );
      if (result.ok) {
        setResolutionText('');
        onUpdated(
          `Resolved confirmed incident ${result.incidentId}: ${result.resolvedCount} ticket(s) marked RESOLVED.`,
        );
      } else {
        onUpdated(result.message, 'error');
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <section
      aria-labelledby="cluster-actions-heading"
      className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
        <div className="flex items-start gap-2.5 min-w-0">
          <span
            className="size-8 rounded-lg bg-orange-50 text-[#C2410C] flex items-center justify-center shrink-0 mt-0.5"
            aria-hidden="true"
          >
            <SlidersHorizontal className="w-4 h-4" />
          </span>
          <div className="min-w-0">
            <h3
              id="cluster-actions-heading"
              className="text-base font-extrabold text-[#0B2545]"
            >
              Cluster Actions
            </h3>
            <p className="text-xs text-slate-600 mt-0.5">
              Actions apply to all {memberCount} tickets in this cluster, except Request Info (primary ticket only).
            </p>
          </div>
        </div>

        {/* Themed slide-down dropdown (exact match to CaseDetailPage) */}
        <div className="relative sm:w-64 shrink-0" ref={menuRef}>
          <button
            type="button"
            aria-haspopup="listbox"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((prev) => !prev)}
            className={`w-full min-h-[44px] px-3.5 rounded-xl border text-left text-sm font-bold flex items-center justify-between gap-2 transition-colors cursor-pointer ${
              menuOpen
                ? 'border-[#C2410C] bg-orange-50/50 text-[#0B2545] ring-2 ring-[#C2410C]/20'
                : 'border-[#0B2545]/25 bg-white hover:border-[#0B2545]/50 hover:bg-slate-50 text-[#0B2545]'
            }`}
          >
            <span className="flex items-center gap-2 min-w-0">
              <currentOption.icon
                className="w-4 h-4 text-[#C2410C] shrink-0"
                aria-hidden="true"
              />
              <span className="truncate">{currentOption.label}</span>
            </span>
            <ChevronDown
              className={`w-4 h-4 text-slate-500 shrink-0 transition-transform duration-150 ${
                menuOpen ? 'rotate-180 text-[#C2410C]' : ''
              }`}
              aria-hidden="true"
            />
          </button>

          <AnimatePresence>
            {menuOpen && (
              <motion.ul
                role="listbox"
                aria-label="Cluster actions"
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
                          setMenuOpen(false);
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

      {/* Scope indicator pill */}
      <div
        className={`rounded-lg border px-3 py-2 text-xs font-semibold flex flex-wrap items-center gap-2 ${
          selectedAction === 'request_info'
            ? 'bg-blue-50/70 border-blue-200 text-[#0B2545]'
            : 'bg-amber-50/70 border-amber-200 text-amber-950'
        }`}
      >
        {selectedAction === 'request_info' ? (
          <>
            <span>Scope: Primary ticket only</span>
            {primaryId && (
              <span className="font-mono px-1.5 py-0.5 rounded bg-white border border-blue-200 text-[11px]">
                {primaryId}
              </span>
            )}
          </>
        ) : (
          <span>
            Scope: Applies to all {memberCount} linked ticket{memberCount === 1 ? '' : 's'} in{' '}
            <span className="font-mono">{incident.incident_id}</span>
          </span>
        )}
      </div>

      <AnimatePresence mode="wait">
        {selectedAction === 'request_info' && (
          <motion.form
            key="cluster-request-info"
            initial={prefersReduced ? false : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={prefersReduced ? undefined : { opacity: 0, y: -4 }}
            transition={{ duration: 0.18, ease: CIVIC_EASE }}
            onSubmit={(e) => void handleRequestInfo(e)}
            className="space-y-3"
          >
            <div>
              <label
                htmlFor="cluster-request-info-msg"
                className="block text-xs font-bold text-slate-700 mb-1"
              >
                Message to Primary Complainant ({primaryId})
              </label>
              <textarea
                id="cluster-request-info-msg"
                rows={3}
                value={infoText}
                onChange={(e) => setInfoText(e.target.value)}
                placeholder="Ask for a clearer photo, landmark, or access timing..."
                className="w-full p-3 rounded-xl border border-slate-300 bg-white text-xs sm:text-sm text-slate-900 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[#0B2545]"
              />
            </div>
            <button
              type="submit"
              disabled={busy || !infoText.trim() || !primaryCase}
              className="min-h-[44px] px-5 rounded-xl bg-[#0B2545] hover:bg-[#C2410C] disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              {busy ? 'Sending…' : 'Send Info Request'}
            </button>

            {primaryInfoRequests.length > 0 && (
              <div className="pt-3 border-t border-slate-100 space-y-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Sent to {primaryId} ({primaryInfoRequests.length})
                </p>
                <ul className="space-y-2">
                  {primaryInfoRequests.map((req) => (
                    <li
                      key={req.id}
                      className="rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs"
                    >
                      <p className="text-slate-800">{req.message}</p>
                      <p className="text-[11px] text-slate-500 font-mono mt-1">
                        {req.requestedBy ?? actorId} •{' '}
                        {req.requestedAt.slice(0, 16).replace('T', ' ')}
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
            key="cluster-override"
            initial={prefersReduced ? false : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={prefersReduced ? undefined : { opacity: 0, y: -4 }}
            transition={{ duration: 0.18, ease: CIVIC_EASE }}
            onSubmit={(e) => void handleOverrideAll(e)}
            className="space-y-3"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="cluster-override-category"
                  className="block text-xs font-bold text-slate-700 mb-1"
                >
                  Category
                </label>
                <select
                  id="cluster-override-category"
                  value={overrideCatId}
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
                <label
                  htmlFor="cluster-override-priority"
                  className="block text-xs font-bold text-slate-700 mb-1"
                >
                  Priority
                </label>
                <select
                  id="cluster-override-priority"
                  value={overridePriority}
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
              <label
                htmlFor="cluster-override-reason"
                className="block text-xs font-bold text-slate-700 mb-1"
              >
                Override Reason (Required for Audit)
              </label>
              <textarea
                id="cluster-override-reason"
                rows={2}
                value={overrideReason}
                onChange={(e) => setOverrideReason(e.target.value)}
                placeholder="Explain why the cluster classification is updated..."
                className="w-full p-2.5 rounded-xl border border-slate-300 bg-white text-xs text-slate-900 placeholder:text-slate-500"
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="min-h-[44px] px-5 rounded-xl border border-[#C2410C] text-[#C2410C] hover:bg-orange-50 text-sm font-semibold transition-colors disabled:opacity-50 cursor-pointer"
            >
              {busy ? 'Applying…' : `Apply Override (${memberCount} tickets)`}
            </button>
          </motion.form>
        )}

        {selectedAction === 'reassign' && (
          <motion.form
            key="cluster-reassign"
            initial={prefersReduced ? false : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={prefersReduced ? undefined : { opacity: 0, y: -4 }}
            transition={{ duration: 0.18, ease: CIVIC_EASE }}
            onSubmit={(e) => void handleReassignAll(e)}
            className="space-y-3"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="cluster-reassign-dept"
                  className="block text-xs font-bold text-slate-700 mb-1"
                >
                  Target Department
                </label>
                <select
                  id="cluster-reassign-dept"
                  value={reassignDeptId}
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
                <label
                  htmlFor="cluster-reassign-assignee"
                  className="block text-xs font-bold text-slate-700 mb-1"
                >
                  Assignee Role / Officer (Optional)
                </label>
                <input
                  id="cluster-reassign-assignee"
                  type="text"
                  value={reassignAssignee}
                  onChange={(e) => setReassignAssignee(e.target.value)}
                  placeholder="Junior Engineer (Water Supply)"
                  className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 bg-white text-xs text-slate-900 placeholder:text-slate-500"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={busy}
              className="min-h-[44px] px-5 rounded-xl bg-[#0B2545] hover:bg-[#102E54] text-white text-sm font-semibold transition-colors disabled:opacity-50 cursor-pointer"
            >
              {busy ? 'Reassigning…' : `Reassign Cluster (${memberCount} tickets)`}
            </button>
          </motion.form>
        )}

        {selectedAction === 'assign_more' && (
          <motion.form
            key="cluster-assign-more"
            initial={prefersReduced ? false : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={prefersReduced ? undefined : { opacity: 0, y: -4 }}
            transition={{ duration: 0.18, ease: CIVIC_EASE }}
            onSubmit={handleAssignMoreAll}
            className="space-y-4"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="cluster-parallel-dept"
                  className="block text-xs font-bold text-slate-700 mb-1"
                >
                  Additional Department
                </label>
                <select
                  id="cluster-parallel-dept"
                  value={extraDeptId}
                  onChange={(e) => setExtraDeptId(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 bg-white text-xs text-slate-900"
                >
                  <option value="">Select department...</option>
                  {departments
                    .filter(
                      (d) =>
                        d.department_id !== incident.department_id &&
                        !primaryBranches.some(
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
                <label
                  htmlFor="cluster-parallel-note"
                  className="block text-xs font-bold text-slate-700 mb-1"
                >
                  Parallel Task / Scope (Optional)
                </label>
                <input
                  id="cluster-parallel-note"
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
              Create Parallel Branch ({memberCount} tickets)
            </button>
          </motion.form>
        )}

        {selectedAction === 'resolve' && (
          <motion.form
            key="cluster-resolve"
            initial={prefersReduced ? false : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={prefersReduced ? undefined : { opacity: 0, y: -4 }}
            transition={{ duration: 0.18, ease: CIVIC_EASE }}
            onSubmit={(e) => void handleResolveCluster(e)}
            className="space-y-4"
          >
            <p className="text-xs text-slate-700">
              {allRoad ? 'Verify photos on each road ticket and enter a repair summary to resolve' : requiresBeforeAfter
                ? 'Upload two distinct before-and-after photos and enter a verified repair summary to resolve'
                : 'Upload at least one proof photo/document and enter a verified repair summary to resolve'}{' '}
              all {memberCount} member ticket(s).
            </p>
            <div>
              <label
                htmlFor="cluster-resolution-notes"
                className="block text-xs font-bold text-slate-700 mb-1"
              >
                Action Taken / Resolution Summary
              </label>
              <textarea
                id="cluster-resolution-notes"
                rows={3}
                value={resolutionText}
                onChange={(e) => setResolutionText(e.target.value)}
                placeholder="Describe the field inspection or corrective action completed..."
                className="w-full p-2.5 rounded-xl border border-slate-300 bg-white text-xs text-slate-900 placeholder:text-slate-500"
              />
            </div>

            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept="image/jpeg,image/png,image/webp,image/gif,.pdf,.doc,.docx,.txt"
              disabled={allRoad || isAlreadyResolved || uploading}
              onChange={(e) => {
                const picked = Array.from(e.target.files ?? []);
                e.target.value = '';
                void handleFilePick(picked);
              }}
              className="sr-only"
            />

            {attachments.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {attachments.map((file) => (
                  <span
                    key={file.id}
                    title={file.name}
                    className="inline-flex items-center gap-1.5 max-w-[260px] pl-2.5 pr-1 py-1 rounded-lg bg-slate-100 border border-slate-200 text-xs font-medium text-slate-800"
                  >
                    <FileText className="w-3.5 h-3.5 text-[#0B2545] shrink-0" aria-hidden="true" />
                    <span className="truncate">{file.name}</span>
                    {!isAlreadyResolved && (
                      <button
                        type="button"
                        aria-label={`Remove ${file.name}`}
                        onClick={() =>
                          setAttachments((prev) => prev.filter((item) => item.id !== file.id))
                        }
                        className="inline-flex items-center justify-center w-5 h-5 rounded-md text-slate-500 hover:text-red-700 hover:bg-red-100 transition-colors shrink-0 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    )}
                  </span>
                ))}
              </div>
            )}

            {!hasEvidence && !isAlreadyResolved && (
              <p
                role="status"
                className="text-xs font-semibold text-[#9A3412] bg-orange-50 border border-orange-200 rounded-xl px-3 py-2"
              >
                {pendingRoad ? 'Open each road ticket and verify its repair photos before resolving this incident.' : requiresBeforeAfter
                  ? 'Upload two distinct before-and-after photos to enable resolving this cluster.'
                  : 'Upload at least 1 evidence photo or document to enable resolving this cluster.'}
              </p>
            )}

            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                disabled={allRoad || isAlreadyResolved || uploading}
                onClick={() => fileInputRef.current?.click()}
                className="min-h-[44px] px-4 rounded-xl border border-[#0B2545] bg-white hover:bg-slate-50 text-[#0B2545] text-sm font-semibold inline-flex items-center gap-2 transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
              >
                <Upload className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{uploading ? 'Uploading…' : 'Upload Files'}</span>
              </button>
              <motion.button
                type="submit"
                disabled={busy || isAlreadyResolved || !hasEvidence}
                initial={false}
                animate={{
                  backgroundColor:
                    hasEvidence && !isAlreadyResolved ? '#047857' : '#CBD5E1',
                  color: hasEvidence && !isAlreadyResolved ? '#FFFFFF' : '#475569',
                }}
                whileHover={
                  hasEvidence && !isAlreadyResolved ? { backgroundColor: '#065F46' } : undefined
                }
                transition={
                  prefersReduced ? { duration: 0 } : { duration: 0.35, ease: CIVIC_EASE }
                }
                className={`min-h-[44px] px-5 rounded-xl text-sm font-semibold inline-flex items-center gap-2 ${
                  hasEvidence && !isAlreadyResolved ? 'cursor-pointer shadow-xs' : 'cursor-not-allowed'
                }`}
              >
                <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>
                  {busy ? 'Resolving…' : `Resolve Cluster (${memberCount} tickets)`}
                </span>
              </motion.button>
            </div>
          </motion.form>
        )}
      </AnimatePresence>

      {primaryBranches.length > 0 && (
        <div className="pt-2">
          <ParallelBranchTimeline
            primaryDepartment={primaryDeptName}
            branches={primaryBranches}
            editable
            onToggleMerged={(branchId) => {
              for (const mid of incident.member_ids) {
                toggleParallelBranchMerged(mid, branchId);
              }
            }}
            onRemove={(branchId) => {
              for (const mid of incident.member_ids) {
                removeParallelBranch(mid, branchId);
              }
            }}
          />
        </div>
      )}
    </section>
  );
}
