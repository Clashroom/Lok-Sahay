import { useWorkspaceVersion } from '../../context/WorkspaceVersion';
import { ENABLE_BACKEND_API } from '../../config/siteConfig';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  AlertTriangle,
  ChevronDown,
  FlaskConical,
  Inbox,
  Layers,
  Search,
  ShieldAlert,
  SlidersHorizontal,
} from 'lucide-react';
import OfficerLayout from '../../components/layout/OfficerLayout';
import RainOutlook from '../../components/officer/RainOutlook';
import { prioritizeRain } from '../../lib/rainTriage';
import OfficerDemoDialog from '../../components/officer/OfficerDemoDialog';
import { useApp } from '../../context/AppContext';
import { officerTranslations } from '../../config/officerI18n';
import {
  AccessibleDataTable,
  EmptyState,
  PolicyBadge,
  RequireRole,
  SlaProgress,
  StatusBadge,
  type ColumnDef,
} from '../../components/shared';
import { CIVIC_EASE } from '../../lib/motion';
import {
  getAlerts,
  getDemoScenarioIds,
  getDepartmentById,
  getDepartments,
  getEvalMetrics,
  getHistoryCases,
  getIncidentGroups,
  isReviewerDesk,
} from '../../services/dataRepo';
import {
  isIncidentApprovedForDashboard,
  subscribeCaseExtras,
} from '../../services/caseWorkflowExtras';
import { getSession } from '../../services/authSession';
import type { CaseStatus, HistoryCaseRow, PriorityLevel } from '../../types/domain';

const PAGE_SIZE = 20;

const PRIORITY_STYLE_MAP: Record<
  PriorityLevel,
  { pill: string; dot: string }
> = {
  CRITICAL: {
    pill: 'bg-red-50 text-red-900 border-red-200',
    dot: 'bg-red-500',
  },
  HIGH: {
    pill: 'bg-amber-50 text-amber-950 border-amber-300',
    dot: 'bg-amber-500',
  },
  MEDIUM: {
    pill: 'bg-amber-50/60 text-amber-900 border-amber-200',
    dot: 'bg-amber-400',
  },
  LOW: {
    pill: 'bg-emerald-50/70 text-emerald-900 border-emerald-200',
    dot: 'bg-emerald-500',
  },
};

export default function OfficerDashboardPage() {
  const workspaceVersion = useWorkspaceVersion();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const prefersReduced = useReducedMotion();
  const { language } = useApp();
  const od = officerTranslations[language].dashboard;

  const [demoDialogOpen, setDemoDialogOpen] = useState(
    () => !ENABLE_BACKEND_API && searchParams.get('demo') === '1'
  );
  const [filtersOpen, setFiltersOpen] = useState(false);
  const filtersRef = useRef<HTMLDivElement>(null);

  const [searchQuery, setSearchQuery] = useState(() => searchParams.get('q') ?? '');
  const [selectedDept, setSelectedDept] = useState(() => searchParams.get('dept') ?? 'ALL');
  const [selectedPriority, setSelectedPriority] = useState<'ALL' | PriorityLevel>(
    () => (searchParams.get('priority') as 'ALL' | PriorityLevel) || 'ALL'
  );
  const [selectedStatus, setSelectedStatus] = useState<'ALL' | CaseStatus>(
    () => (searchParams.get('status') as 'ALL' | CaseStatus) || 'ALL'
  );
  const [sensitiveOnly, setSensitiveOnly] = useState(
    () => searchParams.get('sensitive') === '1'
  );
  const [page, setPage] = useState(() => {
    const raw = Number(searchParams.get('page'));
    return Number.isFinite(raw) && raw >= 1 ? raw : 1;
  });

  useEffect(() => {
    const next = new URLSearchParams(searchParams);
    if (searchQuery) next.set('q', searchQuery);
    else next.delete('q');
    if (selectedDept !== 'ALL') next.set('dept', selectedDept);
    else next.delete('dept');
    if (selectedPriority !== 'ALL') next.set('priority', selectedPriority);
    else next.delete('priority');
    if (selectedStatus !== 'ALL') next.set('status', selectedStatus);
    else next.delete('status');
    if (sensitiveOnly) next.set('sensitive', '1');
    else next.delete('sensitive');
    if (page > 1) next.set('page', String(page));
    else next.delete('page');
    if (next.toString() !== searchParams.toString()) {
      setSearchParams(next, { replace: true });
    }
  }, [
    searchQuery,
    selectedDept,
    selectedPriority,
    selectedStatus,
    sensitiveOnly,
    page,
    searchParams,
  ]);

  const session = getSession();
  const reviewer = isReviewerDesk();
  const department = ENABLE_BACKEND_API && !reviewer && session?.role === 'officer'
    ? session.department_id : undefined;
  const departments = useMemo(() => getDepartments().filter(d => !department || d.department_id === department), [department]);
  const deskLabel = reviewer
    ? { en: 'Protected cases only', hi: 'केवल गोपनीय शिकायतें', mr: 'फक्त गोपनीय तक्रारी' }[language]
    : department ? getDepartmentById(department)?.department_name : undefined;
  const metrics = useMemo(() => getEvalMetrics(), [workspaceVersion]);
  const alerts = useMemo(() => getAlerts(), [workspaceVersion]);
  const incidents = useMemo(() => getIncidentGroups(), [workspaceVersion]);
  const scenarioIds = useMemo(() => getDemoScenarioIds(), [workspaceVersion]);
  const allCases = useMemo(() => getHistoryCases(), [workspaceVersion]);

  useEffect(() => {
    if (!filtersOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (filtersRef.current && !filtersRef.current.contains(e.target as Node)) {
        setFiltersOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setFiltersOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [filtersOpen]);

  useEffect(() => {
    if (!demoDialogOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDemoDialogOpen(false);
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [demoDialogOpen]);

  const [extrasTick, setExtrasTick] = useState(0);
  useEffect(() => subscribeCaseExtras(() => setExtrasTick((t) => t + 1)), []);

  const approvedIncidents = useMemo(() => {
    void extrasTick;
    return incidents.filter(
      (inc) =>
        inc.status === 'Confirmed Incident' &&
        isIncidentApprovedForDashboard(inc.incident_id),
    );
  }, [incidents, extrasTick]);

  const hiddenMemberIds = useMemo(() => {
    const ids = new Set<string>();
    for (const inc of approvedIncidents) {
      for (const mid of inc.member_ids) {
        ids.add(mid.toUpperCase());
      }
    }
    return ids;
  }, [approvedIncidents]);

  const approvedClusterRows = useMemo<HistoryCaseRow[]>(() => {
    return approvedIncidents.map((inc) => {
      const primaryCase = allCases.find(
        (c) => c.grievance_id === (inc.primary_id ?? inc.member_ids[0]),
      );
      const rainCase = allCases.find(c => c.sla_risk?.rain?.urgent && inc.member_ids.includes(c.grievance_id));
      return {
        grievance_id: inc.incident_id,
        sla_risk: (rainCase ?? primaryCase)?.sla_risk,
        submission_date: primaryCase?.submission_date ?? new Date().toISOString().slice(0, 10),
        sla_started_at: primaryCase?.sla_started_at,
        category_id: inc.category_id,
        category: inc.category,
        subcategory: inc.subcategory,
        department_id: inc.department_id,
        priority: inc.priority,
        status: 'In Progress',
        sla_days: primaryCase?.sla_days ?? 5,
        broad_location_taluka: inc.taluka,
        broad_location_locality: inc.locality,
        complaint_text: `${inc.title} — ${inc.member_ids.length} grouped report(s)`,
        sensitive: false,
        identity_hiding: false,
        incident_id: inc.incident_id,
        data_origin: 'SYNTHETIC_DEMO',
        citizen_feedback: 'Not yet provided',
        resolution_text: '',
        resolution_date: '',
        resolution_actor: '',
        ai_auto_closed: false,
        ai_confidence: 1,
        language_detected: 'en',
      };
    });
  }, [approvedIncidents, allCases]);

  const clusterIncidentMap = useMemo(() => {
    const map = new Map<string, (typeof approvedIncidents)[number]>();
    for (const inc of approvedIncidents) {
      map.set(inc.incident_id, inc);
    }
    return map;
  }, [approvedIncidents]);

  const filteredCases = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const standalone = allCases.filter(
      (row) => !hiddenMemberIds.has(row.grievance_id.toUpperCase()),
    );
    const combined = [...approvedClusterRows, ...standalone];
    return prioritizeRain(combined.filter((row) => {
      if (selectedDept !== 'ALL' && row.department_id !== selectedDept && !row.parallel_only) return false;
      if (selectedPriority !== 'ALL' && row.priority !== selectedPriority) return false;
      if (selectedStatus !== 'ALL' && row.status !== selectedStatus) return false;
      if (sensitiveOnly && !row.sensitive && !row.identity_hiding) return false;
      if (!q) return true;
      return (
        row.grievance_id.toLowerCase().includes(q) ||
        row.assigned_officer?.toLowerCase().includes(q) ||
        row.incident_id?.toLowerCase().includes(q) ||
        row.category.toLowerCase().includes(q) ||
        row.subcategory.toLowerCase().includes(q) ||
        row.broad_location_taluka.toLowerCase().includes(q) ||
        row.broad_location_locality.toLowerCase().includes(q) ||
        row.complaint_text.toLowerCase().includes(q)
      );
    }));
  }, [allCases, approvedClusterRows, hiddenMemberIds, searchQuery, selectedDept, selectedPriority, selectedStatus, sensitiveOnly]);

  const activeFilterCount =
    (selectedDept !== 'ALL' ? 1 : 0) +
    (selectedPriority !== 'ALL' ? 1 : 0) +
    (selectedStatus !== 'ALL' ? 1 : 0) +
    (sensitiveOnly ? 1 : 0);

  const hasAnyFilter = activeFilterCount > 0 || searchQuery.trim().length > 0;

  const totalPages = Math.max(1, Math.ceil(filteredCases.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedCases = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredCases.slice(start, start + PAGE_SIZE);
  }, [filteredCases, safePage]);

  const reviewCount = allCases.filter(c => c.status !== 'Closed' && c.status !== 'Resolved' &&
    (c.sensitive || c.identity_hiding || (c.ai_confidence ?? 1) < 0.75 ||
      ['Received', 'Submitted', 'Reopened'].includes(c.status))).length;
  const sensitiveOpenCount = useMemo(
    () =>
      allCases.filter(
        (c) =>
          (c.sensitive || c.identity_hiding) &&
          c.status !== 'Closed' &&
          c.status !== 'Resolved'
      ).length,
    [allCases]
  );

  const atRiskSlaCount = useMemo(
    () =>
      alerts.slaAlerts.filter(
        (a) => a.threshold === '80%' || a.threshold === '100%'
      ).length,
    [alerts.slaAlerts]
  );

  const activeIncidentCount = useMemo(
    () =>
      incidents.filter((inc) => inc.status !== 'Resolved' && inc.status !== 'Split')
        .length,
    [incidents]
  );

  const resetFilters = () => {
    setSearchQuery('');
    setSelectedDept('ALL');
    setSelectedPriority('ALL');
    setSelectedStatus('ALL');
    setSensitiveOnly(false);
    setPage(1);
  };

  const columns: ColumnDef<HistoryCaseRow>[] = useMemo(
    () => [
    {
      key: 'id',
      header: od.columns.ticketPolicy,
      render: (row) => {
        const cluster = clusterIncidentMap.get(row.grievance_id);
        const href = cluster
          ? `/officer/incidents/${encodeURIComponent(cluster.incident_id)}`
          : `/officer/cases/${encodeURIComponent(row.grievance_id)}`;
        return (
        <div className="space-y-1.5">
          <Link
            to={href}
            onClick={(e) => e.stopPropagation()}
            title={row.grievance_id}
            className="inline-flex items-center px-1.5 -mx-1.5 py-0.5 rounded-md font-mono text-sm font-bold text-[#0B2545] hover:text-[#C2410C] underline-offset-2 hover:underline max-w-[200px] truncate"
          >
            {row.grievance_id}
          </Link>
          {cluster ? (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-orange-50 border border-orange-200 text-[11px] font-bold text-[#9A3412]">
              <Layers className="w-3 h-3 shrink-0" aria-hidden="true" />
              Cluster • {cluster.member_ids.length} reports
            </span>
          ) : (
            row.incident_id && (
              <Link to={'/officer/incidents/' + encodeURIComponent(row.incident_id)} onClick={e => e.stopPropagation()}
                className="block text-xs font-semibold text-blue-800 underline">{row.incident_id}</Link>
            )
          )}
          {row.parallel_only && <span className="block text-xs font-bold text-teal-800">Parallel task</span>}
          {!!row.sla_cycle && !row.parallel_only && <span className="block text-xs font-bold text-orange-800">
            {row.escalation_hold ? 'Review required' : row.escalation_level === 2 ? 'Senior escalation' : 'Supervisor escalation'}
          </span>}
          {!row.parallel_only && row.assigned_officer === session?.user_id && session &&
            <span className="block text-xs font-bold text-blue-800">Assigned to you</span>}
          {row.partial_closure && !['Resolved', 'Closed'].includes(row.status) && (
            <span className="block text-xs text-amber-800">Partial closure</span>
          )}
          <PolicyBadge
            sensitive={row.sensitive}
            identityHiding={row.identity_hiding}
            duplicate={!cluster && Boolean(row.incident_id)}
            compact
          />
          <RainOutlook risk={row.sla_risk} compact />
        </div>
        );
      },
    },
    {
      key: 'category',
      header: od.columns.categoryDept,
      render: (row) => {
        const dept = getDepartmentById(row.department_id);
        return (
          <div className="space-y-0.5 max-w-xs">
            <p className="text-sm font-semibold text-slate-900">{row.subcategory}</p>
            <p className="text-xs text-slate-600">
              {row.category} • {dept?.department_name ?? row.department_id}
            </p>
          </div>
        );
      },
    },
    {
      key: 'location',
      header: od.columns.location,
      render: (row) => (
        <div className="text-sm text-slate-700">
          <p className="font-medium text-slate-900">{row.broad_location_locality}</p>
          <p className="text-xs text-slate-600">{row.broad_location_taluka} {od.talukaSuffix}</p>
        </div>
      ),
    },
    {
      key: 'priority',
      header: od.columns.priorityStatus,
      render: (row) => {
        const pStyle = PRIORITY_STYLE_MAP[row.priority];
        return (
          <div className="flex flex-col items-start gap-1.5">
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full font-mono text-xs font-bold border ${pStyle.pill}`}
            >
              <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${pStyle.dot}`} aria-hidden="true" />
              <span>{row.priority}</span>
            </span>
            <StatusBadge status={row.status} size="sm" />
          </div>
        );
      },
    },
    {
      key: 'sla',
      header: od.columns.sla,
      hideOnMobile: false,
      render: (row) => (
        <div className="min-w-[140px]">
          <SlaProgress
            slaHours={row.sla_days * 24}
            createdIso={row.sla_started_at ?? row.submission_date}
            status={row.status}
            compact
          />
        </div>
      ),
    },
    {
      key: 'action',
      header: od.columns.action,
      align: 'right',
      render: (row) => {
        const cluster = clusterIncidentMap.get(row.grievance_id);
        const href = cluster
          ? `/officer/incidents/${encodeURIComponent(cluster.incident_id)}`
          : `/officer/cases/${encodeURIComponent(row.grievance_id)}`;
        return (
          <Link
            to={href}
            onClick={(e) => e.stopPropagation()}
            className="inline-flex items-center justify-center min-h-[38px] px-3.5 rounded-xl bg-[#0B2545] hover:bg-[#C2410C] text-white text-xs font-semibold transition-colors"
          >
            {od.inspectBtn}
          </Link>
        );
      },
    },
  ],
  [od, session, clusterIncidentMap],
  );

  return (
    <RequireRole allowedRoles={['officer', 'admin']}>
      <OfficerLayout
        title={od.title}
        subtitle={deskLabel ?? od.subtitle}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Link
              to="/officer/review"
              className="min-h-[40px] inline-flex items-center gap-2 px-4 rounded-xl bg-[#C2410C] hover:bg-[#9A3412] text-white text-xs sm:text-sm font-semibold transition-colors"
            >
              <span>{od.reviewQueueBtn} ({reviewCount})</span>
            </Link>
            <Link
              to="/officer/alerts"
              className="min-h-[40px] inline-flex items-center gap-2 px-3.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-[#0B2545] text-xs sm:text-sm font-semibold transition-colors"
            >
              <span className="w-2 h-2 rounded-full bg-red-500 shrink-0" aria-hidden="true" />
              <span>{od.slaAlertsBtn} ({atRiskSlaCount})</span>
            </Link>
          </div>
        }
      >
        <div className="space-y-4">
          {searchParams.has('handoff') && (
            <p role="status" className="rounded-xl border border-orange-200 bg-orange-50 p-4 text-sm font-semibold text-orange-900">
              {searchParams.get('handoff') === 'loop' ? 'Routing loop blocked. Department access suspended and the administrator notified.'
                : searchParams.get('handoff') === 'completed' ? 'Task completed. Your update was sent to the primary department.'
                : 'Case transferred. The receiving desk now has responsibility.'}
            </p>
          )}
          {/* Compact 4-Column Hairline KPI Bar with Right-Side Icons */}
          <section
            aria-label="Operational KPIs"
            className="rounded-2xl border border-slate-200 bg-white shadow-2xs grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 overflow-hidden"
          >
            <button
              type="button"
              onClick={resetFilters}
              className="group flex items-center justify-between gap-3 text-left px-4 py-3.5 hover:bg-slate-50/80 transition-colors cursor-pointer"
            >
              <div className="min-w-0">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
                  {od.kpiOpenCases}
                </span>
                <div className="mt-1 flex items-baseline gap-2">
                  <span className="text-2xl font-extrabold text-[#0B2545] tabular-nums">
                    {metrics.open_cases}
                  </span>
                  <span className="text-xs text-slate-500 truncate">
                    {od.ofWord} {metrics.total_cases} {od.kpiOfTotalSuffix}
                  </span>
                </div>
              </div>
              <span className="size-10 rounded-xl bg-slate-100 text-[#0B2545] group-hover:bg-[#0B2545] group-hover:text-white flex items-center justify-center shrink-0 transition-colors">
                <Inbox className="w-5 h-5" aria-hidden="true" />
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setSensitiveOnly((prev) => !prev);
                setPage(1);
              }}
              aria-pressed={sensitiveOnly}
              className={`group flex items-center justify-between gap-3 text-left px-4 py-3.5 transition-colors cursor-pointer ${
                sensitiveOnly
                  ? 'bg-amber-50/70'
                  : 'hover:bg-slate-50/80'
              }`}
            >
              <div className="min-w-0">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
                  {od.kpiHumanReview}
                </span>
                <div className="mt-1 flex items-baseline gap-2">
                  <span className="text-2xl font-extrabold text-[#C2410C] tabular-nums">
                    {sensitiveOpenCount}
                  </span>
                  <span className="text-xs text-slate-500 truncate">
                    {sensitiveOnly ? od.kpiFilteredClear : `${metrics.human_review_compliance_pct}% ${od.kpiCompliantSuffix}`}
                  </span>
                </div>
              </div>
              <span
                className={`size-10 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                  sensitiveOnly
                    ? 'bg-[#C2410C] text-white'
                    : 'bg-amber-50 text-[#C2410C] group-hover:bg-[#C2410C] group-hover:text-white'
                }`}
              >
                <ShieldAlert className="w-5 h-5" aria-hidden="true" />
              </span>
            </button>

            <Link
              to="/officer/alerts"
              className="group flex items-center justify-between gap-3 text-left px-4 py-3.5 hover:bg-slate-50/80 transition-colors"
            >
              <div className="min-w-0">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
                  {od.kpiSlaAtRisk}
                </span>
                <div className="mt-1 flex items-baseline gap-2">
                  <span className="text-2xl font-extrabold text-red-700 tabular-nums">
                    {atRiskSlaCount}
                  </span>
                  <span className="text-xs text-slate-500 truncate">
                    {metrics.resolved_or_closed ? metrics.sla_within_target_pct + '%' : '-'} {od.kpiOnTargetSuffix}
                  </span>
                </div>
              </div>
              <span className="size-10 rounded-xl bg-red-50 text-red-700 group-hover:bg-red-600 group-hover:text-white flex items-center justify-center shrink-0 transition-colors">
                <AlertTriangle className="w-5 h-5" aria-hidden="true" />
              </span>
            </Link>

            <Link
              to="/officer/incidents"
              className="group flex items-center justify-between gap-3 text-left px-4 py-3.5 hover:bg-slate-50/80 transition-colors"
            >
              <div className="min-w-0">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
                  {od.kpiIncidentClusters}
                </span>
                <div className="mt-1 flex items-baseline gap-2">
                  <span className="text-2xl font-extrabold text-[#0B2545] tabular-nums">
                    {activeIncidentCount}
                  </span>
                  <span className="text-xs font-semibold text-[#C2410C] truncate">
                    {od.kpiManageClusters}
                  </span>
                </div>
              </div>
              <span className="size-10 rounded-xl bg-emerald-50 text-[#047857] group-hover:bg-[#047857] group-hover:text-white flex items-center justify-center shrink-0 transition-colors">
                <Layers className="w-5 h-5" aria-hidden="true" />
              </span>
            </Link>
          </section>

          {/* Compact Toolbar: Search + Filters Dropdown + Demo Scenarios Dialog Trigger */}
          <section aria-label="Case triage controls" className="space-y-2.5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              {/* Left: Search + Filters Dropdown */}
              <div className="flex flex-wrap items-center gap-2 flex-1">
                <div className="relative basis-full sm:basis-auto sm:flex-1 min-w-0 sm:min-w-[220px] w-full sm:w-auto max-w-md">
                  <Search
                    className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    id="officer-search"
                    type="search"
                    aria-label={od.searchAria}
                    value={searchQuery}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      setPage(1);
                    }}
                    placeholder={od.searchPlaceholder}
                    className="w-full h-10 pl-9 pr-3 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#0B2545]"
                  />
                </div>

                {/* Filters Popover Dropdown */}
                <div className="relative" ref={filtersRef}>
                  <button
                    type="button"
                    onClick={() => setFiltersOpen((prev) => !prev)}
                    aria-expanded={filtersOpen}
                    aria-haspopup="true"
                    className={`h-10 inline-flex items-center gap-2 px-3.5 rounded-xl border text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                      activeFilterCount > 0 || filtersOpen
                        ? 'border-[#0B2545] bg-slate-50 text-[#0B2545]'
                        : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <SlidersHorizontal className="w-4 h-4 text-[#0B2545]" aria-hidden="true" />
                    <span>{od.filtersBtn}</span>
                    {activeFilterCount > 0 && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-950 text-[11px] font-bold">
                        <span className="w-1.5 h-1.5 rounded-full bg-amber-500" aria-hidden="true" />
                        <span>{activeFilterCount}</span>
                      </span>
                    )}
                    <ChevronDown
                      className={`w-3.5 h-3.5 text-slate-500 transition-transform ${
                        filtersOpen ? 'rotate-180' : ''
                      }`}
                      aria-hidden="true"
                    />
                  </button>

                  <AnimatePresence>
                    {filtersOpen && (
                      <motion.div
                        initial={prefersReduced ? false : { opacity: 0, y: -6, scale: 0.98 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={prefersReduced ? undefined : { opacity: 0, y: -4, scale: 0.98 }}
                        transition={{ duration: 0.16, ease: CIVIC_EASE }}
                        className="absolute right-0 sm:left-0 sm:right-auto mt-2 w-[min(22rem,calc(100vw-2rem))] sm:w-96 rounded-2xl border border-slate-200 bg-white shadow-xl p-4 space-y-3.5 z-30"
                      >
                        <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                          <p className="text-xs font-bold uppercase tracking-wider text-[#0B2545]">
                            {od.triageFiltersTitle}
                          </p>
                          <button
                            type="button"
                            onClick={resetFilters}
                            className="text-xs font-semibold text-[#C2410C] hover:underline cursor-pointer"
                          >
                            {od.resetAll}
                          </button>
                        </div>

                        <div>
                          <label
                            htmlFor="officer-dept-filter"
                            className="block text-xs font-semibold text-slate-700 mb-1"
                          >
                            {od.departmentLabel}
                          </label>
                          <select
                            id="officer-dept-filter"
                            value={selectedDept}
                            onChange={(e) => {
                              setSelectedDept(e.target.value);
                              setPage(1);
                            }}
                            className="w-full h-10 px-3 rounded-xl border border-slate-300 bg-white text-xs sm:text-sm text-slate-900"
                          >
                            <option value="ALL">{department ? deskLabel : od.allDepartments}</option>
                            {!department && departments.map((d) => (
                              <option key={d.department_id} value={d.department_id}>
                                {d.department_id} — {d.department_name}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="grid grid-cols-2 gap-3">
                          <div>
                            <label
                              htmlFor="officer-priority-filter"
                              className="block text-xs font-semibold text-slate-700 mb-1"
                            >
                              {od.priorityLabel}
                            </label>
                            <select
                              id="officer-priority-filter"
                              value={selectedPriority}
                              onChange={(e) => {
                                setSelectedPriority(e.target.value as 'ALL' | PriorityLevel);
                                setPage(1);
                              }}
                              className="w-full h-10 px-3 rounded-xl border border-slate-300 bg-white text-xs sm:text-sm text-slate-900"
                            >
                              <option value="ALL">{od.allOption}</option>
                              <option value="CRITICAL">CRITICAL</option>
                              <option value="HIGH">HIGH</option>
                              <option value="MEDIUM">MEDIUM</option>
                              <option value="LOW">LOW</option>
                            </select>
                          </div>

                          <div>
                            <label
                              htmlFor="officer-status-filter"
                              className="block text-xs font-semibold text-slate-700 mb-1"
                            >
                              {od.statusLabel}
                            </label>
                            <select
                              id="officer-status-filter"
                              value={selectedStatus}
                              onChange={(e) => {
                                setSelectedStatus(e.target.value as 'ALL' | CaseStatus);
                                setPage(1);
                              }}
                              className="w-full h-10 px-3 rounded-xl border border-slate-300 bg-white text-xs sm:text-sm text-slate-900"
                            >
                              <option value="ALL">{od.allOption}</option>
                              <option value="Submitted">Submitted</option>
                              <option value="Received">Received</option>
                              <option value="Assigned">Assigned</option>
                              <option value="In Progress">In Progress</option>
                              <option value="Resolved">Resolved</option>
                              <option value="Closed">Closed</option>
                              <option value="Reopened">Reopened</option>
                            </select>
                          </div>
                        </div>

                        <label className="flex items-center gap-2.5 pt-1 cursor-pointer text-xs sm:text-sm font-semibold text-slate-800">
                          <input
                            type="checkbox"
                            checked={sensitiveOnly}
                            onChange={(e) => {
                              setSensitiveOnly(e.target.checked);
                              setPage(1);
                            }}
                            className="w-4 h-4 rounded border-slate-300 text-[#C2410C] focus:ring-[#C2410C]"
                          />
                          <span>{od.sensitiveOnlyLabel}</span>
                        </label>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>

                {/* Demo Scenarios Dialog Button */}
                {!ENABLE_BACKEND_API && <button
                  type="button"
                  onClick={() => setDemoDialogOpen(true)}
                  className="h-10 inline-flex items-center gap-2 px-3.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs sm:text-sm font-semibold text-[#0B2545] transition-colors cursor-pointer"
                >
                  <FlaskConical className="w-4 h-4 text-[#C2410C]" aria-hidden="true" />
                  <span>{od.demoScenariosBtn}</span>
                </button>}
              </div>

              {/* Right: Count summary */}
              <p className="text-xs font-medium text-slate-600 shrink-0 tabular-nums">
                {od.showingPrefix} {pagedCases.length} {od.ofWord} {filteredCases.length} {od.grievancesWord}
              </p>
            </div>

            {/* Active Filter Pills (Icon-free, dot indicators) — only shown when filters applied */}
            {hasAnyFilter && (
              <div className="flex flex-wrap items-center gap-2">
                {selectedDept !== 'ALL' && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedDept('ALL');
                      setPage(1);
                    }}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white border border-slate-300 text-xs font-semibold text-[#0B2545] hover:bg-slate-50 cursor-pointer"
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-500" aria-hidden="true" />
                    <span>{od.deptChipPrefix}: {selectedDept} ×</span>
                  </button>
                )}
                {selectedPriority !== 'ALL' && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedPriority('ALL');
                      setPage(1);
                    }}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white border border-slate-300 text-xs font-semibold text-[#0B2545] hover:bg-slate-50 cursor-pointer"
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${PRIORITY_STYLE_MAP[selectedPriority].dot}`}
                      aria-hidden="true"
                    />
                    <span>{od.priorityChipPrefix}: {selectedPriority} ×</span>
                  </button>
                )}
                {selectedStatus !== 'ALL' && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedStatus('ALL');
                      setPage(1);
                    }}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white border border-slate-300 text-xs font-semibold text-[#0B2545] hover:bg-slate-50 cursor-pointer"
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-500" aria-hidden="true" />
                    <span>{od.statusChipPrefix}: {selectedStatus} ×</span>
                  </button>
                )}
                {sensitiveOnly && (
                  <button
                    type="button"
                    onClick={() => {
                      setSensitiveOnly(false);
                      setPage(1);
                    }}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-red-50 border border-red-200 text-xs font-semibold text-red-900 hover:bg-red-100 cursor-pointer"
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-red-500" aria-hidden="true" />
                    <span>{od.sensitiveChip} ×</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={resetFilters}
                  className="text-xs font-semibold text-[#C2410C] hover:underline px-1.5 cursor-pointer"
                >
                  {od.clearAll}
                </button>
              </div>
            )}
          </section>

          {/* Main Triage Table */}
          <AccessibleDataTable
            columns={columns}
            data={pagedCases}
            rowKey={(row) => row.grievance_id}
            caption={od.title}
            onRowClick={(row) =>
              navigate(`/officer/cases/${encodeURIComponent(row.grievance_id)}`)
            }
            mobileTitle={(row) => (
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-sm font-bold text-[#0B2545]">
                  {row.grievance_id}
                </span>
                <StatusBadge status={row.status} size="sm" />
              </div>
            )}
            emptyState={
              <EmptyState
                title={od.emptyTitle}
                description={od.emptyDesc}
                actionLabel={od.emptyResetBtn}
                onAction={resetFilters}
              />
            }
          />

          {/* Pagination */}
          {totalPages > 1 && (
            <nav
              aria-label="Case table pagination"
              className="flex items-center justify-between gap-3"
            >
              <p className="text-xs font-medium text-slate-600 tabular-nums">
                {od.pagePrefix} {safePage} {od.ofWord} {totalPages}
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="min-h-[40px] px-4 rounded-xl border border-slate-300 bg-white text-sm font-semibold text-[#0B2545] disabled:opacity-50 hover:bg-slate-50 cursor-pointer"
                >
                  {od.prevBtn}
                </button>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="min-h-[40px] px-4 rounded-xl border border-slate-300 bg-white text-sm font-semibold text-[#0B2545] disabled:opacity-50 hover:bg-slate-50 cursor-pointer"
                >
                  {od.nextBtn}
                </button>
              </div>
            </nav>
          )}
        </div>

        <OfficerDemoDialog
          open={demoDialogOpen}
          onClose={() => setDemoDialogOpen(false)}
          scenarioIds={scenarioIds}
        />
      </OfficerLayout>
    </RequireRole>
  );
}
