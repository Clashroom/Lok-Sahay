import { useWorkspaceVersion } from '../../context/WorkspaceVersion';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeftRight,
  ArrowRight,
  // MessageSquareText,
  PhoneCall,
  RefreshCw,
  Search,
  ShieldAlert,
} from 'lucide-react';
import AdminLayout from '../../components/layout/AdminLayout';
import {
  EmptyState,
  PolicyBadge,
  RequireRole,
  StatusBadge,
} from '../../components/shared';
import { ENABLE_BACKEND_API } from '../../config/siteConfig';
import { api } from '../../services/api';
import { getSession } from '../../services/authSession';
import {
  getAlerts,
  getAuditLog,
  getCategoryById,
  getDepartmentById,
  getHistoryCases,
} from '../../services/dataRepo';

type ActionTab = 'all' | 'review' | 'reopened' | 'sla' | 'conflicts' | 'callbacks';

interface CallbackRow {
  id: string;
  name: string;
  phone: string;
  topic: string;
}

interface ActionItem {
  id: string;
  kind: 'review' | 'reopened' | 'sla' | 'conflict' | 'callback';
  title: string;
  subtitle: string;
  meta: string;
  badgeLabel: string;
  badgeTone: 'red' | 'orange' | 'amber' | 'navy';
  href: string;
  status?: 'Submitted' | 'Received' | 'Assigned' | 'In Progress' | 'Resolved' | 'Closed' | 'Reopened';
  sensitive?: boolean;
  protected?: boolean;
}

const BADGE_CLASS: Record<ActionItem['badgeTone'], string> = {
  red: 'bg-red-50 text-red-800 border-red-200',
  orange: 'bg-orange-50 text-[#9A3412] border-orange-200',
  amber: 'bg-amber-50 text-amber-900 border-amber-200',
  navy: 'bg-slate-100 text-[#0B2545] border-slate-200',
};

export default function AdminActionNeededPage() {
  const workspaceVersion = useWorkspaceVersion();
  const [tab, setTab] = useState<ActionTab>('all');
  const [search, setSearch] = useState('');
  const [callbacks, setCallbacks] = useState<CallbackRow[]>([]);
  const [callbackError, setCallbackError] = useState(false);

  useEffect(() => {
    if (!ENABLE_BACKEND_API || getSession()?.role !== 'admin') return;
    let cancelled = false;
    api<CallbackRow[]>('admin/callbacks')
      .then((rows) => {
        if (!cancelled) setCallbacks(Array.isArray(rows) ? rows : []);
      })
      .catch(() => {
        if (!cancelled) setCallbackError(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const { items, counts } = useMemo(() => {
    const cases = getHistoryCases();
    const { slaAlerts } = getAlerts();
    const auditEntries = getAuditLog();
    const list: ActionItem[] = [];

    const conflictAuditIds = new Set(
      auditEntries
        .filter(
          (entry) =>
            entry.target_type === 'case' &&
            (entry.action === 'REASSIGN_DEPT' || entry.action === 'OVERRIDE_CLASSIFICATION'),
        )
        .map((entry) => entry.target_id.toUpperCase()),
    );

    let reviewCount = 0;
    let reopenedCount = 0;
    let conflictCount = 0;
    for (const row of cases) {
      const deptName =
        getDepartmentById(row.department_id)?.department_name ?? row.department_id;
      const isClosed = row.status === 'Closed' || row.status === 'Resolved';
      const isLowConf = typeof row.ai_confidence === 'number' && row.ai_confidence < 0.75;
      if (!isClosed && (row.sensitive || row.identity_hiding || isLowConf)) {
        reviewCount += 1;
        list.push({
          id: `review-${row.grievance_id}`,
          kind: 'review',
          title: row.grievance_id,
          subtitle: `${row.category} — ${row.subcategory}`,
          meta: `${deptName} • ${row.sensitive || row.identity_hiding ? 'Protected Location' : `${row.broad_location_locality}, ${row.broad_location_taluka}`}`,
          badgeLabel: row.sensitive ? 'Sensitive Review' : 'Human Review',
          badgeTone: row.sensitive ? 'red' : 'orange',
          href: `/officer/cases/${encodeURIComponent(row.grievance_id)}`,
          status: row.status,
          sensitive: Boolean(row.sensitive),
          protected: Boolean(row.identity_hiding),
        });
      }
      if (row.status === 'Reopened' || row.escalation_hold) {
        reopenedCount += 1;
        list.push({
          id: `reopen-${row.grievance_id}`,
          kind: 'reopened',
          title: row.grievance_id,
          subtitle: `${row.category} — ${row.subcategory}`,
          meta: row.escalation_hold ? deptName + ' · ' + (row.escalation_hold === 'ADMIN_REPORT_REVIEW'
            ? 'Reported by citizen after reopen · Admin review'
            : row.escalation_hold === 'PRIORITY_REVIEW'
            ? 'Review dispute before assignment' : 'Human intervention required') : deptName + ' · Citizen requested follow-up',
          badgeLabel: row.escalation_hold ? 'Admin approval required' : 'Reopened Escalation',
          badgeTone: row.escalation_hold ? 'red' : 'amber',
          href: `/officer/cases/${encodeURIComponent(row.grievance_id)}`,
          status: row.status,
          sensitive: Boolean(row.sensitive),
          protected: Boolean(row.identity_hiding),
        });
      }

      const categoryRule = row.category_id ? getCategoryById(row.category_id) : undefined;
      const deptMismatch = Boolean(
        categoryRule?.responsible_department_id &&
          row.department_id &&
          row.department_id !== categoryRule.responsible_department_id,
      );
      if (
        !isClosed &&
        (row.routing_locked || deptMismatch || conflictAuditIds.has(row.grievance_id.toUpperCase()))
      ) {
        conflictCount += 1;
        const expectedDept = categoryRule?.responsible_department_id
          ? getDepartmentById(categoryRule.responsible_department_id)?.department_name ??
            categoryRule.responsible_department_id
          : 'Policy default';
        list.push({
          id: `conflict-${row.grievance_id}`,
          kind: 'conflict',
          title: row.grievance_id,
          subtitle: `${row.category} — ${row.subcategory}`,
          meta: row.routing_locked ? `Routing suspended: ${row.previous_department_id} ↔ ${row.department_id}. Assign a responsible desk.` : deptMismatch
            ? `Assigned to ${deptName} (policy: ${expectedDept})`
            : `${deptName} • Reassigned / classification override`,
          badgeLabel: row.routing_locked ? 'Routing loop · Admin required' : 'Dept Conflict',
          badgeTone: row.routing_locked ? 'red' : 'navy',
          href: `/officer/cases/${encodeURIComponent(row.grievance_id)}`,
          status: row.status,
          sensitive: Boolean(row.sensitive),
          protected: Boolean(row.identity_hiding),
        });
      }
    }

    const slaItems = slaAlerts.filter((a) => a.threshold === '100%' || a.threshold === '80%');
    for (const alert of slaItems) {
      const deptName =
        getDepartmentById(alert.department_id)?.department_name ?? alert.department_id;
      list.push({
        id: `sla-${alert.grievance_id}`,
        kind: 'sla',
        title: alert.grievance_id,
        subtitle: alert.subcategory || alert.category,
        meta: `${deptName} • ${alert.pct_elapsed}% SLA elapsed`,
        badgeLabel: alert.threshold === '100%' ? 'SLA Breached' : 'SLA Critical',
        badgeTone: alert.threshold === '100%' ? 'red' : 'orange',
        href: `/officer/cases/${encodeURIComponent(alert.grievance_id)}`,
        status: alert.status,
      });
    }

    for (const cb of callbacks) {
      list.push({
        id: `cb-${cb.id}`,
        kind: 'callback',
        title: cb.name || 'Helpdesk Callback',
        subtitle: cb.topic || 'Callback request',
        meta: cb.phone,
        badgeLabel: 'Callback Request',
        badgeTone: 'navy',
        href: `/admin/audit?callback=${encodeURIComponent(cb.id)}`,
      });
    }

    return {
      items: list,
      counts: {
        total: list.length,
        review: reviewCount,
        reopened: reopenedCount,
        conflicts: conflictCount,
        sla: slaItems.length,
        callbacks: callbacks.length,
      },
    };
  }, [callbacks, workspaceVersion]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (tab !== 'all') {
        const expected =
          tab === 'review'
            ? 'review'
            : tab === 'reopened'
              ? 'reopened'
              : tab === 'conflicts'
                ? 'conflict'
                : tab === 'sla'
                  ? 'sla'
                  : 'callback';
        if (item.kind !== expected) return false;
      }
      if (!q) return true;
      return `${item.title} ${item.subtitle} ${item.meta} ${item.badgeLabel}`
        .toLowerCase()
        .includes(q);
    });
  }, [items, tab, search]);

  const tabs: Array<{ id: ActionTab; label: string; count: number }> = [
    { id: 'all', label: 'All', count: counts.total },
    { id: 'review', label: 'Human Review', count: counts.review },
    { id: 'reopened', label: 'Reopened', count: counts.reopened },
    { id: 'conflicts', label: 'Conflicts', count: counts.conflicts },
    { id: 'sla', label: 'SLA At-Risk', count: counts.sla },
    { id: 'callbacks', label: 'Callbacks', count: counts.callbacks },
  ];

  const kpiCards: Array<{
    key: ActionTab;
    label: string;
    detail: string;
    value: number;
    icon: typeof AlertTriangle;
    iconClass: string;
    iconHoverClass: string;
    activeBgClass: string;
    valueClass: string;
  }> = [
    {
      key: 'sla',
      label: 'SLA At-Risk',
      detail: 'critical & breached',
      value: counts.sla,
      icon: AlertTriangle,
      iconClass: 'bg-red-50 text-red-700',
      iconHoverClass: 'group-hover:bg-red-700 group-hover:text-white',
      activeBgClass: 'bg-red-50/70',
      valueClass: 'text-red-700',
    },
    {
      key: 'review',
      label: 'Human Review',
      detail: 'sensitive & gated',
      value: counts.review,
      icon: ShieldAlert,
      iconClass: 'bg-amber-50 text-[#C2410C]',
      iconHoverClass: 'group-hover:bg-[#C2410C] group-hover:text-white',
      activeBgClass: 'bg-amber-50/70',
      valueClass: 'text-[#C2410C]',
    },
    {
      key: 'reopened',
      label: 'Reopened Escalation',
      detail: 'follow-up requested',
      value: counts.reopened,
      icon: RefreshCw,
      iconClass: 'bg-slate-100 text-[#0B2545]',
      iconHoverClass: 'group-hover:bg-[#0B2545] group-hover:text-white',
      activeBgClass: 'bg-slate-100/70',
      valueClass: 'text-[#0B2545]',
    },
    {
      key: 'conflicts',
      label: 'Department Conflicts',
      detail: 'routing disputes',
      value: counts.conflicts,
      icon: ArrowLeftRight,
      iconClass: 'bg-emerald-50 text-emerald-800',
      iconHoverClass: 'group-hover:bg-emerald-800 group-hover:text-white',
      activeBgClass: 'bg-emerald-50/70',
      valueClass: 'text-[#0B2545]',
    },
  ];

  return (
    <RequireRole allowedRoles={['admin']}>
      <AdminLayout
        title="Action Needed"
        subtitle="Cases requiring administrative oversight, conflict resolution, or citizen callback follow-up"
        /* actions={ENABLE_BACKEND_API && <Link to="/admin/agent"
          className="inline-flex items-center gap-2 rounded-xl bg-[#0B2545] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#16355C]">
          <MessageSquareText size={17}/> Action agent
        </Link>} */
      >
        {/* KPI Summary Strip — matches Officer Dashboard */}
        <section
          aria-label="Admin action metrics"
          className="rounded-2xl border border-slate-200 bg-white shadow-2xs grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 overflow-hidden"
        >
          {kpiCards.map((card) => {
            const Icon = card.icon;
            const isActive = tab === card.key;
            return (
              <button
                key={card.key}
                type="button"
                aria-pressed={isActive}
                onClick={() => setTab(isActive ? 'all' : card.key)}
                className={`group flex items-center justify-between gap-3 text-left px-4 py-3.5 transition-colors cursor-pointer ${
                  isActive ? card.activeBgClass : 'hover:bg-slate-50/80'
                }`}
              >
                <div className="min-w-0">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block truncate">
                    {card.label}
                  </span>
                  <div className="mt-1 flex items-baseline gap-2">
                    <span className={`text-2xl font-extrabold tabular-nums ${card.valueClass}`}>
                      {card.value}
                    </span>
                    <span className="text-xs text-slate-500 truncate">
                      {isActive ? 'Filtered • Clear' : card.detail}
                    </span>
                  </div>
                </div>
                <span
                  className={`size-10 rounded-xl flex items-center justify-center shrink-0 transition-colors ${card.iconClass} ${card.iconHoverClass}`}
                  aria-hidden="true"
                >
                  <Icon className="w-5 h-5" />
                </span>
              </button>
            );
          })}
        </section>

        {callbackError && (
          <div
            role="alert"
            className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs font-medium text-amber-950"
          >
            Could not load pending citizen callback requests from the backend.
          </div>
        )}

        {/* Filter Toolbar & List */}
        <section className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="p-4 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div role="tablist" aria-label="Filter admin action items" className="flex flex-wrap gap-1.5">
              {tabs.map((item) => {
                const active = tab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setTab(item.id)}
                    className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors inline-flex items-center gap-1.5 cursor-pointer ${
                      active
                        ? 'bg-[#0B2545] text-white'
                        : 'bg-slate-50 text-slate-700 hover:bg-slate-100 border border-slate-200'
                    }`}
                  >
                    <span>{item.label}</span>
                    <span
                      className={`font-mono text-[11px] ${
                        active ? 'text-slate-300' : 'text-slate-500'
                      }`}
                    >
                      {item.count}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="relative w-full lg:w-72">
              <Search
                className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search ticket ID, department, or topic..."
                aria-label="Search action needed items"
                className="w-full min-h-[40px] pl-9 pr-3 py-1.5 rounded-xl border border-slate-300 bg-slate-50 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0B2545]"
              />
            </div>
          </div>

          {filteredItems.length === 0 ? (
            <div className="p-6">
              <EmptyState
                title="No pending action items"
                description="All items in this view have been handled or do not match your current search filter."
                actionLabel={tab !== 'all' || search ? 'Clear Filters' : undefined}
                onAction={
                  tab !== 'all' || search
                    ? () => {
                        setTab('all');
                        setSearch('');
                      }
                    : undefined
                }
              />
            </div>
          ) : (
            <ul className="divide-y divide-slate-200">
              {filteredItems.map((item) => (
                <li
                  key={item.id}
                  className="px-4 sm:px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/70 transition-colors"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      {item.kind === 'callback' && (
                        <PhoneCall className="w-3.5 h-3.5 text-[#0B2545] shrink-0" aria-hidden="true" />
                      )}
                      <span className="font-mono text-xs sm:text-sm font-bold text-[#0B2545]">
                        {item.title}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-md border text-[11px] font-semibold ${BADGE_CLASS[item.badgeTone]}`}
                      >
                        {item.badgeLabel}
                      </span>
                      {item.status && <StatusBadge status={item.status} size="sm" />}
                      {(item.sensitive || item.protected) && (
                        <PolicyBadge sensitive={item.sensitive} identityHiding={item.protected} compact />
                      )}
                    </div>
                    <p className="text-sm font-semibold text-slate-900 truncate">{item.subtitle}</p>
                    <p className="text-xs text-slate-600 truncate">{item.meta}</p>
                  </div>

                  <Link
                    to={item.href}
                    className="min-h-[40px] px-4 py-2 rounded-xl bg-[#0B2545] hover:bg-[#C2410C] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors shrink-0"
                  >
                    <span>{item.kind === 'callback' ? 'View' : 'Inspect'}</span>
                    <ArrowRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </AdminLayout>
    </RequireRole>
  );
}
