import { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { CollapsiblePanel } from '../../components/shared/CivicMotion';
import {
  ChevronDownIcon,
  ExclamationTriangleIcon,
  FunnelIcon,
  MagnifyingGlassIcon,
  RectangleGroupIcon,
  ShieldExclamationIcon,
  SparklesIcon,
} from '@heroicons/react/24/outline';
import OfficerLayout from '../../components/layout/OfficerLayout';
import {
  AccessibleDataTable,
  EmptyState,
  PolicyBadge,
  RequireRole,
  SlaProgress,
  StatusBadge,
  type ColumnDef,
} from '../../components/shared';
import {
  getAlerts,
  getDemoScenarioIds,
  getDepartmentById,
  getDepartments,
  getEvalMetrics,
  getHistoryCases,
  getIncidentGroups,
} from '../../services/dataRepo';
import type { CaseStatus, HistoryCaseRow, PriorityLevel } from '../../types/domain';

const PAGE_SIZE = 20;

const PRIORITY_BADGE_MAP: Record<PriorityLevel, string> = {
  CRITICAL: 'bg-red-50 text-red-800 border-red-200',
  HIGH: 'bg-orange-50 text-[#C2410C] border-orange-200',
  MEDIUM: 'bg-amber-50 text-amber-900 border-amber-200',
  LOW: 'bg-slate-100 text-slate-700 border-slate-300',
};

export default function OfficerDashboardPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [demoOpen, setDemoOpen] = useState(() => searchParams.get('demo') === '1');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDept, setSelectedDept] = useState('ALL');
  const [selectedPriority, setSelectedPriority] = useState<'ALL' | PriorityLevel>('ALL');
  const [selectedStatus, setSelectedStatus] = useState<'ALL' | CaseStatus>('ALL');
  const [sensitiveOnly, setSensitiveOnly] = useState(false);
  const [page, setPage] = useState(1);

  const departments = useMemo(() => getDepartments(), []);
  const metrics = useMemo(() => getEvalMetrics(), []);
  const alerts = useMemo(() => getAlerts(), []);
  const incidents = useMemo(() => getIncidentGroups(), []);
  const scenarioIds = useMemo(() => getDemoScenarioIds(), []);

  const allCases = useMemo(() => getHistoryCases(), []);

  const filteredCases = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allCases.filter((row) => {
      if (selectedDept !== 'ALL' && row.department_id !== selectedDept) return false;
      if (selectedPriority !== 'ALL' && row.priority !== selectedPriority) return false;
      if (selectedStatus !== 'ALL' && row.status !== selectedStatus) return false;
      if (sensitiveOnly && !row.sensitive && !row.identity_hiding) return false;
      if (!q) return true;
      return (
        row.grievance_id.toLowerCase().includes(q) ||
        row.category.toLowerCase().includes(q) ||
        row.subcategory.toLowerCase().includes(q) ||
        row.broad_location_taluka.toLowerCase().includes(q) ||
        row.broad_location_locality.toLowerCase().includes(q) ||
        row.complaint_text.toLowerCase().includes(q)
      );
    });
  }, [allCases, searchQuery, selectedDept, selectedPriority, selectedStatus, sensitiveOnly]);

  const totalPages = Math.max(1, Math.ceil(filteredCases.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedCases = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredCases.slice(start, start + PAGE_SIZE);
  }, [filteredCases, safePage]);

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
    () => alerts.slaAlerts.filter((a) => a.threshold === '80%' || a.threshold === '100%').length,
    [alerts.slaAlerts]
  );

  const activeIncidentCount = useMemo(
    () => incidents.filter((inc) => inc.status !== 'Resolved' && inc.status !== 'Split').length,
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

  const columns: ColumnDef<HistoryCaseRow>[] = [
    {
      key: 'id',
      header: 'Ticket & Policy',
      render: (row) => (
        <div className="space-y-1">
          <Link
            to={`/officer/cases/${encodeURIComponent(row.grievance_id)}`}
            onClick={(e) => e.stopPropagation()}
            className="min-h-[44px] inline-flex items-center px-1.5 -mx-1.5 rounded-md font-mono text-sm font-bold text-[#0B2545] hover:text-[#C2410C] underline-offset-2 hover:underline"
          >
            {row.grievance_id}
          </Link>
          <PolicyBadge
            sensitive={row.sensitive}
            identityHiding={row.identity_hiding}
            duplicate={Boolean(row.incident_id)}
            compact
          />
        </div>
      ),
    },
    {
      key: 'category',
      header: 'Category & Department',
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
      header: 'Location',
      render: (row) => (
        <div className="text-sm text-slate-700">
          <p className="font-medium text-slate-900">{row.broad_location_locality}</p>
          <p className="text-xs text-slate-600">{row.broad_location_taluka} Taluka</p>
        </div>
      ),
    },
    {
      key: 'priority',
      header: 'Priority & Status',
      render: (row) => (
        <div className="flex flex-col items-start gap-1.5">
          <span
            className={`inline-flex items-center px-2 py-0.5 rounded font-mono text-xs font-bold border ${PRIORITY_BADGE_MAP[row.priority]}`}
          >
            {row.priority}
          </span>
          <StatusBadge status={row.status} size="sm" />
        </div>
      ),
    },
    {
      key: 'sla',
      header: 'Demo SLA',
      hideOnMobile: false,
      render: (row) => (
        <div className="min-w-[140px]">
          <SlaProgress
            slaHours={row.sla_days * 24}
            createdIso={row.submission_date}
            status={row.status}
            compact
          />
        </div>
      ),
    },
    {
      key: 'action',
      header: 'Action',
      align: 'right',
      render: (row) => (
        <Link
          to={`/officer/cases/${encodeURIComponent(row.grievance_id)}`}
          onClick={(e) => e.stopPropagation()}
          className="inline-flex items-center justify-center min-h-[44px] px-3.5 rounded-xl bg-[#0B2545] hover:bg-[#102E54] text-white text-xs font-semibold transition-colors"
        >
          Inspect
        </Link>
      ),
    },
  ];

  return (
    <RequireRole allowedRoles={['officer', 'admin']}>
      <OfficerLayout
        title="Officer Operations Dashboard"
        subtitle="Municipal & District Grievance Triage • Nanded Synthetic Demo Dataset"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Link
              to="/officer/review"
              className="min-h-[44px] inline-flex items-center gap-2 px-4 rounded-xl bg-[#C2410C] hover:bg-[#9A3412] text-white text-sm font-semibold transition-colors"
            >
              <ShieldExclamationIcon className="w-4 h-4" aria-hidden="true" />
              Review Queue ({sensitiveOpenCount})
            </Link>
            <Link
              to="/officer/alerts"
              className="min-h-[44px] inline-flex items-center gap-2 px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-[#0B2545] text-sm font-semibold transition-colors"
            >
              <ExclamationTriangleIcon className="w-4 h-4 text-[#C2410C]" aria-hidden="true" />
              SLA Alerts ({atRiskSlaCount})
            </Link>
          </div>
        }
      >
        <div className="space-y-6">
          {/* KPI Summary Strip */}
          <section aria-label="Operational KPIs" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-600">Open Cases</p>
              <p className="mt-2 text-3xl font-extrabold text-[#0B2545]">{metrics.open_cases}</p>
              <p className="mt-1 text-xs text-slate-600">
                Out of {metrics.total_cases} total records
              </p>
            </div>

            <div className="rounded-2xl border border-orange-200 bg-orange-50/40 p-5 shadow-xs">
              <p className="text-xs font-bold uppercase tracking-wider text-[#9A3412]">
                Sensitive / Human Review
              </p>
              <p className="mt-2 text-3xl font-extrabold text-[#C2410C]">{sensitiveOpenCount}</p>
              <p className="mt-1 text-xs text-slate-700">
                AI auto-close disabled ({metrics.human_review_compliance_pct}% compliant)
              </p>
            </div>

            <div className="rounded-2xl border border-red-200 bg-red-50/30 p-5 shadow-xs">
              <p className="text-xs font-bold uppercase tracking-wider text-red-900">
                SLA At-Risk (80%+ / Breached)
              </p>
              <p className="mt-2 text-3xl font-extrabold text-red-800">{atRiskSlaCount}</p>
              <p className="mt-1 text-xs text-slate-700">
                {metrics.sla_within_target_pct}% within Demo SLA target
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-600">
                Active Incident Clusters
              </p>
              <p className="mt-2 text-3xl font-extrabold text-[#0B2545]">{activeIncidentCount}</p>
              <Link
                to="/officer/incidents"
                className="mt-1 min-h-[44px] inline-flex items-center gap-1.5 px-1.5 -mx-1.5 rounded-md text-xs font-semibold text-[#C2410C] hover:underline"
              >
                <RectangleGroupIcon className="w-3.5 h-3.5" aria-hidden="true" />
                Manage duplicate clusters
              </Link>
            </div>
          </section>

          {/* Demo Scenario Quick-Jump Strip (Collapsible) */}
          <section
            aria-label="Demo scenario shortcuts"
            className="rounded-2xl border border-slate-200 bg-white px-4 py-2.5 shadow-xs"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                aria-expanded={demoOpen}
                onClick={() => setDemoOpen((prev) => !prev)}
                className="min-h-[44px] inline-flex items-center gap-2 px-2 -mx-2 rounded-xl text-sm font-bold text-[#0B2545] hover:bg-slate-50 transition-colors"
              >
                <SparklesIcon className="w-4 h-4 text-[#C2410C]" aria-hidden="true" />
                <span>Demo Scenarios</span>
                <ChevronDownIcon
                  className={`w-4 h-4 text-slate-600 transition-transform ${demoOpen ? 'rotate-180' : ''}`}
                  aria-hidden="true"
                />
              </button>
              <span className="text-xs font-medium text-slate-600">
                Synthetic demo records • Toggle to inspect 5 workflow presets
              </span>
            </div>
            <CollapsiblePanel open={demoOpen}>
              <div className="flex flex-wrap gap-2 pt-2 pb-1.5 border-t border-slate-100 mt-1">
                <Link
                  to={`/officer/cases/${scenarioIds.routine}`}
                  className="min-h-[44px] inline-flex items-center px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-[#0B2545]"
                >
                  Routine: {scenarioIds.routine}
                </Link>
                <Link
                  to={`/officer/cases/${scenarioIds.sensitive}`}
                  className="min-h-[44px] inline-flex items-center px-3.5 py-2 rounded-xl border border-orange-300 bg-orange-50 hover:bg-orange-100 text-xs font-semibold text-[#9A3412]"
                >
                  Sensitive + Protected: {scenarioIds.sensitive}
                </Link>
                <Link
                  to={`/officer/cases/${scenarioIds.duplicateCluster}`}
                  className="min-h-[44px] inline-flex items-center px-3.5 py-2 rounded-xl border border-blue-200 bg-blue-50 hover:bg-blue-100 text-xs font-semibold text-[#0B2545]"
                >
                  Clustered Duplicate: {scenarioIds.duplicateCluster}
                </Link>
                <Link
                  to={`/officer/cases/${scenarioIds.slaBreach}`}
                  className="min-h-[44px] inline-flex items-center px-3.5 py-2 rounded-xl border border-red-200 bg-red-50 hover:bg-red-100 text-xs font-semibold text-red-900"
                >
                  SLA Breach: {scenarioIds.slaBreach}
                </Link>
                <Link
                  to={`/officer/cases/${scenarioIds.resolved}`}
                  className="min-h-[44px] inline-flex items-center px-3.5 py-2 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-xs font-semibold text-emerald-900"
                >
                  Citizen-Confirmable Resolved: {scenarioIds.resolved}
                </Link>
              </div>
            </CollapsiblePanel>
          </section>

          {/* Filter Bar */}
          <section
            aria-label="Filter cases"
            className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-xs space-y-4"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <FunnelIcon className="w-4 h-4 text-[#0B2545]" aria-hidden="true" />
                <h2 className="text-sm font-bold text-[#0B2545]">Case Triage Filters</h2>
              </div>
              <button
                type="button"
                onClick={resetFilters}
                className="min-h-[44px] px-3 rounded-lg text-xs font-semibold text-[#C2410C] hover:bg-orange-50 transition-colors"
              >
                Reset Filters
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              <div className="lg:col-span-2">
                <label htmlFor="officer-search" className="block text-xs font-semibold text-slate-700 mb-1">
                  Search Ticket, Locality, or Keywords
                </label>
                <div className="relative">
                  <MagnifyingGlassIcon
                    className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2"
                    aria-hidden="true"
                  />
                  <input
                    id="officer-search"
                    type="search"
                    value={searchQuery}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      setPage(1);
                    }}
                    placeholder="e.g. LOK-2026, Degloor, pipeline..."
                    className="w-full min-h-[44px] pl-9 pr-3 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 placeholder:text-slate-500"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="officer-dept-filter" className="block text-xs font-semibold text-slate-700 mb-1">
                  Department
                </label>
                <select
                  id="officer-dept-filter"
                  value={selectedDept}
                  onChange={(e) => {
                    setSelectedDept(e.target.value);
                    setPage(1);
                  }}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 bg-white text-sm text-slate-900"
                >
                  <option value="ALL">All Depts (20)</option>
                  {departments.map((d) => (
                    <option key={d.department_id} value={d.department_id}>
                      {d.department_id} — {d.department_name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="officer-priority-filter" className="block text-xs font-semibold text-slate-700 mb-1">
                  Priority
                </label>
                <select
                  id="officer-priority-filter"
                  value={selectedPriority}
                  onChange={(e) => {
                    setSelectedPriority(e.target.value as 'ALL' | PriorityLevel);
                    setPage(1);
                  }}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 bg-white text-sm text-slate-900"
                >
                  <option value="ALL">All Priorities</option>
                  <option value="CRITICAL">CRITICAL</option>
                  <option value="HIGH">HIGH</option>
                  <option value="MEDIUM">MEDIUM</option>
                  <option value="LOW">LOW</option>
                </select>
              </div>

              <div>
                <label htmlFor="officer-status-filter" className="block text-xs font-semibold text-slate-700 mb-1">
                  Status
                </label>
                <select
                  id="officer-status-filter"
                  value={selectedStatus}
                  onChange={(e) => {
                    setSelectedStatus(e.target.value as 'ALL' | CaseStatus);
                    setPage(1);
                  }}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 bg-white text-sm text-slate-900"
                >
                  <option value="ALL">All Statuses</option>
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

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <label className="inline-flex items-center gap-2.5 min-h-[44px] px-2 py-2 -mx-2 rounded-xl hover:bg-slate-50 cursor-pointer text-sm font-semibold text-slate-800">
                <input
                  type="checkbox"
                  checked={sensitiveOnly}
                  onChange={(e) => {
                    setSensitiveOnly(e.target.checked);
                    setPage(1);
                  }}
                  className="w-4 h-4 rounded border-slate-300 text-[#C2410C] focus:ring-[#C2410C]"
                />
                Show only Sensitive / Protected cases
              </label>

              <p className="text-xs font-medium text-slate-600">
                Showing {pagedCases.length} of {filteredCases.length} matching grievances
              </p>
            </div>
          </section>

          {/* Main Triage Table */}
          <AccessibleDataTable
            columns={columns}
            data={pagedCases}
            rowKey={(row) => row.grievance_id}
            caption="Municipal Grievance Triage Queue"
            onRowClick={(row) => navigate(`/officer/cases/${encodeURIComponent(row.grievance_id)}`)}
            mobileTitle={(row) => (
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-sm font-bold text-[#0B2545]">{row.grievance_id}</span>
                <StatusBadge status={row.status} size="sm" />
              </div>
            )}
            emptyState={
              <EmptyState
                title="No matching grievances"
                description="Try clearing your search query or adjusting the department, priority, or status filters."
                actionLabel="Reset Filters"
                onAction={resetFilters}
              />
            }
          />

          {/* Pagination */}
          {totalPages > 1 && (
            <nav aria-label="Case table pagination" className="flex items-center justify-between gap-3">
              <p className="text-xs font-medium text-slate-600">
                Page {safePage} of {totalPages}
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="min-h-[44px] px-4 rounded-xl border border-slate-300 bg-white text-sm font-semibold text-[#0B2545] disabled:opacity-50 hover:bg-slate-50"
                >
                  Previous
                </button>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="min-h-[44px] px-4 rounded-xl border border-slate-300 bg-white text-sm font-semibold text-[#0B2545] disabled:opacity-50 hover:bg-slate-50"
                >
                  Next
                </button>
              </div>
            </nav>
          )}
        </div>
      </OfficerLayout>
    </RequireRole>
  );
}
