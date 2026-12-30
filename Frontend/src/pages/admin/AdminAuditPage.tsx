import { api } from '../../services/api';
import { ENABLE_BACKEND_API } from '../../config/siteConfig';
import { getSession } from '../../services/authSession';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  MagnifyingGlassIcon,
  ShieldCheckIcon,
  FunnelIcon,
} from '@heroicons/react/24/outline';
import AdminLayout from '../../components/layout/AdminLayout';
import {
  AccessibleDataTable,
  EmptyState,
  PolicyBadge,
  RequireRole,
  type ColumnDef,
} from '../../components/shared';
import { getAuditLog } from '../../services/dataRepo';
import type { AuditLogEntry } from '../../types/domain';

const ACTION_OPTIONS: Array<{ value: string; label: string }> = [
  { value: 'ALL', label: 'All Actions' },
  { value: 'REQUEST_INFO', label: 'Request Information' },
  { value: 'CITIZEN_REPLY_INFO', label: 'Citizen Reply' },
  { value: 'APPROVE_ROUTING', label: 'Approve Routing' },
  { value: 'OVERRIDE_CLASSIFICATION', label: 'Override Classification' },
  { value: 'RESOLVE_CASE', label: 'Resolve Case' },
  { value: 'REASSIGN_DEPT', label: 'Reassign Department' },
  { value: 'PRIORITY_REVIEW', label: 'Priority Dispute Review' },
  { value: 'APPROVE_ESCALATION', label: 'Escalation Approved' },
  { value: 'ESCALATION_ASSIGNED', label: 'Escalation Assigned' },
  { value: 'SLA_BREACH', label: 'Deadline Missed' },
  { value: 'HUMAN_INTERVENTION', label: 'Human Intervention' },
  { value: 'ROUTING_LOOP', label: 'Routing Loop Blocked' },
  { value: 'ASSIGN_PARALLEL', label: 'Assign Parallel Task' },
  { value: 'COMPLETE_PARALLEL', label: 'Complete Parallel Task' },
  { value: 'REOPEN_PARALLEL', label: 'Reopen Parallel Task' },
  { value: 'REMOVE_PARALLEL', label: 'Remove Parallel Task' },
  { value: 'CONFIRM_INCIDENT', label: 'Confirm Incident' },
  { value: 'SPLIT_INCIDENT', label: 'Split Incident' },
  { value: 'MERGE_INCIDENT', label: 'Merge Incident' },
  { value: 'CITIZEN_CONFIRM_CLOSURE', label: 'Citizen Confirm Closure' },
  { value: 'CITIZEN_REOPEN_CASE', label: 'Citizen Reopen Case' },
  { value: 'INTAKE_SUBMIT', label: 'Intake Submit' },
  { value: 'CITIZEN_FEEDBACK', label: 'Citizen Feedback' },
];

const AUDIT_PAGE_SIZE = 25;

export default function AdminAuditPage() {
  const [search, setSearch] = useState('');
  const [actionFilter, setActionFilter] = useState('ALL');
  const [sensitiveOnly, setSensitiveOnly] = useState(false);
  const [page, setPage] = useState(1);

  type Callback = { id: string; name: string; phone: string; topic: string };
  const [callbacks, setCallbacks] = useState<Callback[]>([]);
  const [callbackError, setCallbackError] = useState(false);
  const selectedCallback = new URLSearchParams(window.location.search).get('callback');
  useEffect(() => {
    if (selectedCallback && callbacks.length) {
      document.getElementById('callback-' + selectedCallback)?.scrollIntoView({ block: 'center' });
    }
  }, [callbacks, selectedCallback]);
  useEffect(() => {
    if (!ENABLE_BACKEND_API || getSession()?.role !== 'admin') return;
    api<Callback[]>('admin/callbacks').then(setCallbacks).catch(() => setCallbackError(true));
  }, []);

  const entries = useMemo(() => getAuditLog(), []);

  const filteredEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    return entries.filter((entry) => {
      if (actionFilter !== 'ALL' && entry.action !== actionFilter) return false;
      if (sensitiveOnly && !entry.sensitive_flag) return false;
      if (!q) return true;
      return (
        entry.audit_id.toLowerCase().includes(q) ||
        entry.actor_id.toLowerCase().includes(q) ||
        entry.target_id.toLowerCase().includes(q) ||
        (entry.department_id ?? '').toLowerCase().includes(q) ||
        (entry.category_id ?? '').toLowerCase().includes(q) ||
        entry.details_summary.toLowerCase().includes(q)
      );
    });
  }, [entries, search, actionFilter, sensitiveOnly]);

  const formatTimestamp = (iso: string) => {
    const parsed = new Date(iso);
    if (Number.isNaN(parsed.getTime())) return iso;
    return parsed.toLocaleString('en-IN', {
      dateStyle: 'medium',
      timeStyle: 'short',
    });
  };

  const renderTargetLink = (entry: AuditLogEntry) => {
    if (entry.target_type === 'case') {
      return (
        <Link
          to={`/officer/cases/${encodeURIComponent(entry.target_id)}`}
          className="min-h-[44px] inline-flex items-center px-1.5 -mx-1.5 rounded-md font-mono text-xs font-bold text-[#0B2545] hover:text-[#C2410C] hover:underline"
        >
          {entry.target_id}
        </Link>
      );
    }
    if (entry.target_type === 'incident') {
      return (
        <Link
          to={`/officer/incidents/${encodeURIComponent(entry.target_id)}`}
          className="min-h-[44px] inline-flex items-center px-1.5 -mx-1.5 rounded-md font-mono text-xs font-bold text-[#0B2545] hover:text-[#C2410C] hover:underline"
        >
          {entry.target_id}
        </Link>
      );
    }
    return <span className="font-mono text-xs font-semibold text-slate-700">{entry.target_id}</span>;
  };

  // CRITICAL: Never show complaint text in the Audit Log table — strictly metadata columns.
  const columns: ColumnDef<AuditLogEntry>[] = useMemo(
    () => [
    {
      key: 'timestamp',
      header: 'Timestamp & Audit ID',
      render: (entry) => (
        <div className="space-y-0.5">
          <p className="text-xs font-semibold text-slate-900 tabular-nums">
            {formatTimestamp(entry.timestamp)}
          </p>
          <p className="font-mono text-xs text-slate-600">{entry.audit_id}</p>
        </div>
      ),
    },
    {
      key: 'actor',
      header: 'Actor',
      render: (entry) => (
        <div className="space-y-0.5">
          <p className="font-mono text-xs font-bold text-slate-900">{entry.actor_id}</p>
          <span className="inline-flex items-center px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-xs font-semibold uppercase">
            {entry.actor_role}
          </span>
        </div>
      ),
    },
    {
      key: 'action',
      header: 'Action',
      render: (entry) => (
        <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-blue-50 text-[#0B2545] border border-blue-200 font-mono text-xs font-bold">
          {entry.action}
        </span>
      ),
    },
    {
      key: 'target',
      header: 'Target',
      render: (entry) => (
        <div className="space-y-0.5">
          {renderTargetLink(entry)}
          <p className="text-xs text-slate-600 uppercase font-semibold">{entry.target_type}</p>
        </div>
      ),
    },
    {
      key: 'routing',
      header: 'Dept / Category',
      render: (entry) => (
        <div className="space-y-0.5 font-mono text-xs text-slate-700">
          <p>{entry.department_id ?? '—'}</p>
          <p className="text-slate-600">{entry.category_id ?? '—'}</p>
        </div>
      ),
    },
    {
      key: 'policy',
      header: 'Policy',
      render: (entry) =>
        entry.sensitive_flag ? (
          <PolicyBadge sensitive compact />
        ) : (
          <span className="text-xs text-slate-600">Standard</span>
        ),
    },
    {
      key: 'summary',
      header: 'Metadata Summary',
      render: (entry) => <div className="text-xs text-slate-700 max-w-xs">
        {entry.integrity && <strong className={entry.integrity === 'verified' ? 'text-emerald-800' : 'text-red-800'}>
          {entry.integrity === 'verified' ? 'Signature verified' : entry.integrity === 'invalid' ? 'Integrity check failed' : 'Legacy · unsigned'}
        </strong>}
        <p>{entry.details_summary}</p>
      </div>,
    },
  ],
  [],
  );

  return (
    <RequireRole allowedRoles={['admin']}>
      <AdminLayout
        title="Metadata Audit Log"
        subtitle="Routing, override and closure events · Signatures checked on load"
      >
        {/* Filter Bar */}
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 flex-1">
            <div className="relative flex-1 max-w-md">
              <MagnifyingGlassIcon
                className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by Audit ID, Target ID, Actor, Dept..."
                aria-label="Search audit entries"
                className="w-full min-h-[44px] pl-9 pr-3 py-2 rounded-xl border border-slate-300 text-sm text-slate-900 placeholder:text-slate-500 focus:border-[#0B2545]"
              />
            </div>

            <div className="flex items-center gap-2">
              <FunnelIcon className="w-4 h-4 text-slate-600 shrink-0" aria-hidden="true" />
              <label htmlFor="audit-action-filter" className="sr-only">
                Filter by action type
              </label>
              <select
                id="audit-action-filter"
                value={actionFilter}
                onChange={(e) => setActionFilter(e.target.value)}
                className="min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 text-sm font-semibold text-slate-800 bg-white focus:border-[#0B2545]"
              >
                {ACTION_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex items-center justify-between sm:justify-end gap-4">
            <label className="min-h-[44px] inline-flex items-center gap-2 px-2 py-2 rounded-xl hover:bg-slate-50 text-sm font-semibold text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={sensitiveOnly}
                onChange={(e) => setSensitiveOnly(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300 text-[#C2410C] focus:ring-[#C2410C]"
              />
              <span>Sensitive Only</span>
            </label>

            <span className="text-xs font-bold text-slate-600 tabular-nums">
              Showing {filteredEntries.length} of {entries.length}
            </span>
          </div>
        </div>

        {/* Audit Table */}
        <AccessibleDataTable<AuditLogEntry>
          columns={columns}
          data={filteredEntries.slice((page - 1) * AUDIT_PAGE_SIZE, page * AUDIT_PAGE_SIZE)}
          rowKey={(row) => row.audit_id}
          caption="Metadata-Only Audit Log"
          mobileTitle={(row) => `${row.action} • ${row.target_id}`}
          emptyState={
            <EmptyState
              title="No matching audit entries"
              description="Adjust your search query, action filter, or sensitive toggle."
              actionLabel="Reset Filters"
              onAction={() => {
                setSearch('');
                setActionFilter('ALL');
                setSensitiveOnly(false);
                setPage(1);
              }}
            />
          }
        />

        {filteredEntries.length > AUDIT_PAGE_SIZE && (
          <div className="flex items-center justify-between gap-3 pt-1">
            <span className="text-xs font-semibold text-slate-600 tabular-nums">
              Page {page} of {Math.max(1, Math.ceil(filteredEntries.length / AUDIT_PAGE_SIZE))}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="min-h-[44px] px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-45 disabled:cursor-not-allowed text-xs font-semibold text-[#0B2545] cursor-pointer"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={page * AUDIT_PAGE_SIZE >= filteredEntries.length}
                onClick={() => setPage((p) => p + 1)}
                className="min-h-[44px] px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-45 disabled:cursor-not-allowed text-xs font-semibold text-[#0B2545] cursor-pointer"
              >
                Next
              </button>
            </div>
          </div>
        )}

        {/* Metadata-Only Privacy Notice (Bottom of Page) */}
        <section
          aria-label="Audit Privacy Guardrail"
          className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 flex items-start gap-3"
        >
          <ShieldCheckIcon className="w-5 h-5 text-emerald-800 shrink-0 mt-0.5" aria-hidden="true" />
          <div className="text-xs sm:text-sm text-emerald-950 space-y-0.5">
            <p className="font-bold">Metadata-Only Audit Trail (Privacy-Preserving)</p>
            <p className="text-emerald-900">
              Complaint text, citizen names, and personal contact details are never stored or
              displayed in the Audit Log table.
            </p>
          </div>
        </section>
        {callbackError && <p role="alert">Callback requests unavailable.</p>}
        {callbacks.length > 0 && <details open={!!selectedCallback} className="bg-white rounded-xl p-4 text-sm">
          <summary>Helpdesk callback requests ({callbacks.length})</summary>
          {callbacks.map(item => <p id={'callback-' + item.id} key={item.id}
            className={'mt-2 break-words rounded-lg p-2 ' + (selectedCallback === item.id ? 'bg-orange-50' : '')}>
            #{item.id} - {item.name} ({item.phone}): {item.topic}
          </p>)}
        </details>}
      </AdminLayout>
    </RequireRole>
  );
}
