import { useCallback, useEffect, useState } from 'react';
import {
  CheckCircleIcon,
  ClockIcon,
  ShieldCheckIcon,
  XCircleIcon,
} from '@heroicons/react/24/outline';
import AdminLayout from '../../components/layout/AdminLayout';
import { RequireRole } from '../../components/shared';
import { useApp } from '../../context/AppContext';
import { CCID_COPY, CCID_FIELD_LABELS } from '../../config/ccidI18n';
import { getDepartments } from '../../services/dataRepo';
import { fetchAdminCCIDDashboard } from '../../services/ccidService';
import type { CCIDAdminDashboardData } from '../../types/ccid';
import CCIDSummaryCards from '../../components/ccid/CCIDSummaryCards';
import DisclosureRequestTable from '../../components/ccid/DisclosureRequestTable';
import AdminDisclosureReview from '../../components/ccid/AdminDisclosureReview';

export default function AdminCCIDPage() {
  const { language } = useApp();
  const copy = CCID_COPY[language];
  const departments = getDepartments();

  const [tab, setTab] = useState<'pending' | 'history' | 'audit'>('pending');
  const [search, setSearch] = useState('');
  const [deptFilter, setDeptFilter] = useState('ALL');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [page, setPage] = useState(1);

  const [data, setData] = useState<CCIDAdminDashboardData>({
    summary: { pending: 0, approvedToday: 0, rejectedToday: 0, completed: 0 },
    pagination: { page: 1, pageSize: 10, total: 0, totalPages: 1 },
    items: [],
    audit: [],
  });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetchAdminCCIDDashboard({
        tab,
        departmentId: deptFilter,
        search,
        from: fromDate || undefined,
        to: toDate || undefined,
        page,
        pageSize: 10,
      });
      setData(res);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load CCID approvals.');
    }
  }, [tab, deptFilter, search, fromDate, toDate, page]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <RequireRole allowedRoles={['admin']}>
      <AdminLayout
        title={copy.adminTitle}
        subtitle={copy.adminSubtitle}
        actions={
          <ShieldCheckIcon className="w-7 h-7 text-[#0B2545] shrink-0 hidden sm:block" aria-hidden="true" />
        }
      >
        {selectedId ? (
          <AdminDisclosureReview
            key={selectedId}
            requestId={selectedId}
            language={language}
            copy={copy}
            onClose={() => setSelectedId(null)}
            onDecided={(msg) => {
              setToast(msg);
              window.dispatchEvent(new Event('ccid-updated'));
              void load();
            }}
          />
        ) : (
        <div className="space-y-5">
          <CCIDSummaryCards
            items={[
              { label: copy.summary.adminPending, value: data.summary.pending, icon: ClockIcon, tone: 'amber' },
              { label: copy.summary.adminApprovedToday, value: data.summary.approvedToday, icon: CheckCircleIcon, tone: 'emerald' },
              { label: copy.summary.adminRejectedToday, value: data.summary.rejectedToday, icon: XCircleIcon, tone: 'rose' },
              { label: copy.summary.adminCompleted, value: data.summary.completed, icon: ShieldCheckIcon, tone: 'navy' },
            ]}
          />

          {toast && (
            <div role="status" className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-xs sm:text-sm font-semibold text-[#047857]">
              {toast}
            </div>
          )}

          {error && (
            <div role="alert" className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs sm:text-sm font-semibold text-[#DC2626]">
              {error}
            </div>
          )}

          <div role="tablist" className="flex flex-wrap items-center gap-2 border-b border-[#E2E8F0]">
            {(
              [
                { id: 'pending', label: `${copy.tabs.pendingRequests} (${data.summary.pending})` },
                { id: 'history', label: copy.tabs.requestHistory },
                { id: 'audit', label: copy.tabs.disclosureAudit },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={tab === t.id}
                onClick={() => {
                  setTab(t.id);
                  setPage(1);
                }}
                className={`min-h-[44px] px-4 text-sm font-bold border-b-2 transition-colors cursor-pointer ${
                  tab === t.id
                    ? 'border-[#C2410C] text-[#0B2545]'
                    : 'border-transparent text-slate-500 hover:text-[#0B2545]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {tab !== 'audit' && (
            <div className="rounded-xl bg-white border border-[#E2E8F0] p-4 flex flex-wrap items-center gap-3">
              <input
                type="text"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search reference, grievance, officer…"
                className="flex-1 min-w-[200px] min-h-[40px] rounded-xl border border-slate-300 px-3 text-xs sm:text-sm focus:border-[#0B2545] focus:outline-none"
              />
              <select
                value={deptFilter}
                onChange={(e) => {
                  setDeptFilter(e.target.value);
                  setPage(1);
                }}
                className="min-h-[40px] rounded-xl border border-slate-300 bg-white px-3 text-xs sm:text-sm text-[#0B2545] flex items-center"
              >
                <option value="ALL">All Departments</option>
                {departments.map((d) => (
                  <option key={d.department_id} value={d.department_id}>
                    {d.department_name} ({d.department_id})
                  </option>
                ))}
              </select>
              <input
                type="date"
                value={fromDate}
                onChange={(e) => {
                  setFromDate(e.target.value);
                  setPage(1);
                }}
                aria-label="From date"
                className="min-h-[40px] rounded-xl border border-slate-300 px-3 text-xs text-[#0B2545]"
              />
              <input
                type="date"
                value={toDate}
                onChange={(e) => {
                  setToDate(e.target.value);
                  setPage(1);
                }}
                aria-label="To date"
                className="min-h-[40px] rounded-xl border border-slate-300 px-3 text-xs text-[#0B2545]"
              />
            </div>
          )}

          {tab === 'audit' ? (
            <div className="rounded-xl bg-white border border-[#E2E8F0] overflow-hidden shadow-2xs">
              {data.audit.length === 0 ? (
                <p className="p-10 text-center text-sm text-[#475569]">No disclosure audit events recorded yet.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#F7F9FC] border-b border-[#E2E8F0] text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      <tr>
                        <th className="px-4 py-3">Timestamp</th>
                        <th className="px-4 py-3">Request ID</th>
                        <th className="px-4 py-3">Grievance ID</th>
                        <th className="px-4 py-3">Actor</th>
                        <th className="px-4 py-3">Action</th>
                        <th className="px-4 py-3">Fields</th>
                        <th className="px-4 py-3">Outcome</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0]">
                      {data.audit.map((log) => (
                        <tr key={log.id} className="hover:bg-slate-50/70">
                          <td className="px-4 py-3 font-mono text-slate-600 whitespace-nowrap">
                            {new Date(log.timestamp).toLocaleString('en-IN')}
                          </td>
                          <td className="px-4 py-3 font-mono font-bold text-[#0B2545] whitespace-nowrap">
                            {log.request_reference}
                          </td>
                          <td className="px-4 py-3 font-mono text-slate-800 whitespace-nowrap">
                            {log.grievance_id}
                          </td>
                          <td className="px-4 py-3 text-slate-700 whitespace-nowrap">
                            {log.actor_name} ({log.actor_role})
                          </td>
                          <td className="px-4 py-3 font-mono font-semibold text-[#0B2545] whitespace-nowrap">
                            {log.action}
                          </td>
                          <td className="px-4 py-3 text-slate-700">
                            {log.field_names.map((f) => CCID_FIELD_LABELS[language][f]).join(', ')}
                          </td>
                          <td className="px-4 py-3 font-semibold text-slate-800 whitespace-nowrap">
                            {log.outcome}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          ) : (
            <>
              <DisclosureRequestTable
                items={data.items}
                language={language}
                mode={tab === 'pending' ? 'admin_pending' : 'admin_history'}
                actionLabel={tab === 'pending' ? 'Review' : 'Details'}
                onSelect={(rec) => setSelectedId(rec.id)}
                emptyTitle={tab === 'pending' ? 'No pending requests' : 'No request history yet'}
              />

              {data.pagination.totalPages > 1 && (
                <div className="flex items-center justify-end gap-2 text-xs">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="min-h-[36px] px-3 rounded-lg border border-slate-300 bg-white disabled:opacity-50 cursor-pointer"
                  >
                    Previous
                  </button>
                  <span className="font-mono text-slate-600">
                    {page} / {data.pagination.totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={page >= data.pagination.totalPages}
                    onClick={() => setPage((p) => p + 1)}
                    className="min-h-[36px] px-3 rounded-lg border border-slate-300 bg-white disabled:opacity-50 cursor-pointer"
                  >
                    Next
                  </button>
                </div>
              )}
            </>
          )}
        </div>
        )}
      </AdminLayout>
    </RequireRole>
  );
}
