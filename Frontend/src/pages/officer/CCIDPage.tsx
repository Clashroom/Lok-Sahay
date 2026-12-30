import { useCallback, useEffect, useState } from 'react';
import {
  CheckCircleIcon,
  ClockIcon,
  DocumentDuplicateIcon,
  LockClosedIcon,
  ShieldCheckIcon,
  XCircleIcon,
} from '@heroicons/react/24/outline';
import OfficerLayout from '../../components/layout/OfficerLayout';
import { RequireRole } from '../../components/shared';
import { useApp } from '../../context/AppContext';
import { CCID_COPY } from '../../config/ccidI18n';
import { getSession, subscribeSession } from '../../services/authSession';
import {
  fetchOfficerCCIDRequests,
  lookupGrievanceCCID,
  submitCCIDRequest,
  withdrawCCIDRequest,
} from '../../services/ccidService';
import type {
  CCIDField,
  CCIDLookupResponse,
  CCIDOfficerDashboardData,
  CCIDRequestRecord,
} from '../../types/ccid';
import type { UserSession } from '../../types/domain';
import DisclosureWarningBanner from '../../components/ccid/DisclosureWarningBanner';
import CCIDSummaryCards from '../../components/ccid/CCIDSummaryCards';
import GrievanceLookup from '../../components/ccid/GrievanceLookup';
import MaskedComplainantProfile from '../../components/ccid/MaskedComplainantProfile';
import DisclosureRequestDialog from '../../components/ccid/DisclosureRequestDialog';
import MutualApprovalTimeline from '../../components/ccid/MutualApprovalTimeline';
import DisclosureRequestTable from '../../components/ccid/DisclosureRequestTable';
import ApprovedDetailsViewer from '../../components/ccid/ApprovedDetailsViewer';

const STATUS_FILTERS = [
  'ALL',
  'PENDING_ADMIN',
  'APPROVED',
  'REJECTED',
  'ACCESSED',
  'EXPIRED',
  'WITHDRAWN',
  'REVOKED',
] as const;

export default function CCIDPage() {
  const { language } = useApp();
  const copy = CCID_COPY[language];
  const [session, setSession] = useState<UserSession | null>(() => getSession());

  useEffect(() => subscribeSession(setSession), []);

  const isSeniorOfficer = session?.role === 'officer' && session?.staff_level === 2;

  const [activeTab, setActiveTab] = useState<'new' | 'requests'>('new');
  const [lookupInput, setLookupInput] = useState('');
  const [lookupBusy, setLookupBusy] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [lookupResult, setLookupResult] = useState<CCIDLookupResponse | null>(null);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [submitBusy, setSubmitBusy] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [activeRequest, setActiveRequest] = useState<CCIDRequestRecord | null>(null);
  const [timelineBusy, setTimelineBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [revealOpen, setRevealOpen] = useState(false);
  const [revealTarget, setRevealTarget] = useState<{ id: string; ref: string } | null>(null);

  const [historyData, setHistoryData] = useState<CCIDOfficerDashboardData>({
    summary: { total: 0, pending: 0, approved: 0, rejected: 0 },
    pagination: { page: 1, pageSize: 10, total: 0, totalPages: 1 },
    items: [],
  });
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [page, setPage] = useState(1);

  const loadRequests = useCallback(async () => {
    if (!isSeniorOfficer) return;
    try {
      const data = await fetchOfficerCCIDRequests({
        status: statusFilter,
        search: searchQuery,
        from: fromDate || undefined,
        to: toDate || undefined,
        page,
        pageSize: 10,
      });
      setHistoryData(data);
      if (activeRequest) {
        const refreshed = data.items.find((i) => i.id === activeRequest.id);
        if (refreshed) setActiveRequest(refreshed);
      }
    } catch {
      // Keep previous summary visible; inline error shown on explicit actions
    }
  }, [isSeniorOfficer, statusFilter, searchQuery, fromDate, toDate, page, activeRequest?.id]);

  useEffect(() => {
    void loadRequests();
  }, [loadRequests]);

  const handleLookup = async (idOverride?: string) => {
    const query = (idOverride ?? lookupInput).trim().toUpperCase();
    if (!query) {
      setLookupError(copy.lookup.emptyError);
      return;
    }
    setLookupBusy(true);
    setLookupError(null);
    setFeedback(null);
    try {
      const res = await lookupGrievanceCCID(query);
      setLookupResult(res);
      setActiveRequest(res.activeRequest);
    } catch (err) {
      setLookupResult(null);
      setActiveRequest(null);
      setLookupError(
        err instanceof Error ? err.message : 'Grievance is unavailable or ineligible for identity disclosure.',
      );
    } finally {
      setLookupBusy(false);
    }
  };

  const handleSubmitRequest = async (payload: {
    reasonCategory: string;
    requestedFields: CCIDField[];
    justification: string;
    declarationAccepted: true;
  }) => {
    if (!lookupResult || submitBusy) return;
    setSubmitBusy(true);
    setSubmitError(null);
    try {
      const created = await submitCCIDRequest({
        grievanceId: lookupResult.profile.grievance_id,
        ...payload,
      });
      setDialogOpen(false);
      setActiveRequest(created);
      setLookupResult((prev) => (prev ? { ...prev, activeRequest: created } : prev));
      setFeedback({
        type: 'success',
        text: `Disclosure request ${created.request_reference} submitted for Administrator approval.`,
      });
      void loadRequests();
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Could not submit disclosure request.');
    } finally {
      setSubmitBusy(false);
    }
  };

  const handleWithdraw = async () => {
    if (!activeRequest || timelineBusy) return;
    setTimelineBusy(true);
    setFeedback(null);
    try {
      await withdrawCCIDRequest(activeRequest.id);
      setActiveRequest((prev) => (prev ? { ...prev, status: 'WITHDRAWN' } : prev));
      setFeedback({ type: 'success', text: `Request ${activeRequest.request_reference} withdrawn.` });
      void loadRequests();
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Withdraw failed.' });
    } finally {
      setTimelineBusy(false);
    }
  };

  const handleRefreshStatus = async () => {
    if (!activeRequest || timelineBusy) return;
    setTimelineBusy(true);
    try {
      await loadRequests();
      if (lookupResult) {
        const res = await lookupGrievanceCCID(lookupResult.profile.grievance_id);
        setLookupResult(res);
        setActiveRequest(res.activeRequest ?? activeRequest);
      }
    } finally {
      setTimelineBusy(false);
    }
  };

  return (
    <RequireRole allowedRoles={['officer']}>
      <OfficerLayout
        title={copy.officerTitle}
        subtitle={copy.officerSubtitle}
        actions={
          <ShieldCheckIcon className="w-7 h-7 text-[#0B2545] shrink-0 hidden sm:block" aria-hidden="true" />
        }
      >
        {!isSeniorOfficer ? (
          <section className="rounded-xl bg-white border border-rose-200 p-8 text-center space-y-3 max-w-xl mx-auto mt-6">
            <div className="mx-auto w-12 h-12 rounded-xl bg-rose-50 text-[#DC2626] flex items-center justify-center">
              <LockClosedIcon className="w-6 h-6" />
            </div>
            <h2 className="font-heading text-lg font-bold text-[#0B2545]">Access Denied</h2>
            <p className="text-sm text-[#475569] leading-relaxed">
              Controlled Complainant Identity Disclosure (CCID) is restricted strictly to authenticated Senior Officers (staff level 2). Duty Officers and Supervisors cannot access this module.
            </p>
          </section>
        ) : (
          <div className="space-y-5">
            <DisclosureWarningBanner text={copy.bannerText} tone="saffron" />

            <CCIDSummaryCards
              items={[
                { label: copy.summary.total, value: historyData.summary.total, icon: DocumentDuplicateIcon, tone: 'navy' },
                { label: copy.summary.pending, value: historyData.summary.pending, icon: ClockIcon, tone: 'amber' },
                { label: copy.summary.approved, value: historyData.summary.approved, icon: CheckCircleIcon, tone: 'emerald' },
                { label: copy.summary.rejected, value: historyData.summary.rejected, icon: XCircleIcon, tone: 'rose' },
              ]}
            />

            {feedback && (
              <div
                role="status"
                className={`rounded-xl border px-4 py-3 text-xs sm:text-sm font-semibold ${
                  feedback.type === 'success'
                    ? 'bg-emerald-50 border-emerald-200 text-[#047857]'
                    : 'bg-rose-50 border-rose-200 text-[#DC2626]'
                }`}
              >
                {feedback.text}
              </div>
            )}

            {/* Main Navigation Tabs */}
            <div role="tablist" className="flex items-center gap-2 border-b border-[#E2E8F0]">
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'new'}
                onClick={() => setActiveTab('new')}
                className={`min-h-[44px] px-4 text-sm font-bold border-b-2 transition-colors cursor-pointer ${
                  activeTab === 'new'
                    ? 'border-[#C2410C] text-[#0B2545]'
                    : 'border-transparent text-slate-500 hover:text-[#0B2545]'
                }`}
              >
                {copy.tabs.newRequest}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'requests'}
                onClick={() => {
                  setActiveTab('requests');
                  void loadRequests();
                }}
                className={`min-h-[44px] px-4 text-sm font-bold border-b-2 transition-colors cursor-pointer ${
                  activeTab === 'requests'
                    ? 'border-[#C2410C] text-[#0B2545]'
                    : 'border-transparent text-slate-500 hover:text-[#0B2545]'
                }`}
              >
                {copy.tabs.myRequests} ({historyData.summary.total})
              </button>
            </div>

            {activeTab === 'new' ? (
              <div className="space-y-5">
                <GrievanceLookup
                  value={lookupInput}
                  onChange={setLookupInput}
                  onSubmit={() => void handleLookup()}
                  loading={lookupBusy}
                  error={lookupError}
                  copy={copy.lookup}
                />

                {lookupResult && (
                  <MaskedComplainantProfile
                    profile={lookupResult.profile}
                    copy={copy.profile}
                    actionDisabled={Boolean(
                      activeRequest && ['PENDING_ADMIN', 'APPROVED'].includes(activeRequest.status),
                    )}
                    actionLabel={
                      activeRequest?.status === 'PENDING_ADMIN'
                        ? 'Request Pending Approval'
                        : activeRequest?.status === 'APPROVED'
                          ? 'Authorization Active'
                          : copy.profile.unmaskBtn
                    }
                    onRequestUnmask={() => {
                      setSubmitError(null);
                      setDialogOpen(true);
                    }}
                  />
                )}

                {activeRequest && (
                  <MutualApprovalTimeline
                    request={activeRequest}
                    language={language}
                    copy={copy.timeline}
                    showActions
                    busy={timelineBusy}
                    onRefresh={() => void handleRefreshStatus()}
                    onWithdraw={() => void handleWithdraw()}
                    onViewApproved={() => {
                      setRevealTarget({
                        id: activeRequest.id,
                        ref: activeRequest.request_reference,
                      });
                      setRevealOpen(true);
                    }}
                  />
                )}
              </div>
            ) : (
              <div className="space-y-4">
                <div className="rounded-xl bg-white border border-[#E2E8F0] p-4 flex flex-wrap items-center gap-3">
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      setPage(1);
                    }}
                    placeholder="Search reference, grievance ID, reason…"
                    className="flex-1 min-w-[200px] min-h-[40px] rounded-xl border border-slate-300 px-3 text-xs sm:text-sm focus:border-[#0B2545] focus:outline-none"
                  />
                  <select
                    value={statusFilter}
                    onChange={(e) => {
                      setStatusFilter(e.target.value);
                      setPage(1);
                    }}
                    className="min-h-[40px] rounded-xl border border-slate-300 bg-white px-3 text-xs sm:text-sm text-[#0B2545]"
                  >
                    {STATUS_FILTERS.map((s) => (
                      <option key={s} value={s}>
                        {s === 'ALL' ? 'All Statuses' : s.replaceAll('_', ' ')}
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

                <DisclosureRequestTable
                  items={historyData.items}
                  language={language}
                  mode="officer"
                  actionLabel="View Timeline"
                  onSelect={(rec) => {
                    setActiveRequest(rec);
                    setActiveTab('new');
                    setLookupInput(rec.grievance_id);
                    void lookupGrievanceCCID(rec.grievance_id)
                      .then((res) => setLookupResult(res))
                      .catch(() => undefined);
                  }}
                />

                {historyData.pagination.totalPages > 1 && (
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
                      {page} / {historyData.pagination.totalPages}
                    </span>
                    <button
                      type="button"
                      disabled={page >= historyData.pagination.totalPages}
                      onClick={() => setPage((p) => p + 1)}
                      className="min-h-[36px] px-3 rounded-lg border border-slate-300 bg-white disabled:opacity-50 cursor-pointer"
                    >
                      Next
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {lookupResult && (
          <DisclosureRequestDialog
            open={dialogOpen}
            grievanceId={lookupResult.profile.grievance_id}
            departmentLabel={`${lookupResult.profile.department_name} (${lookupResult.profile.department_id})`}
            availableFields={lookupResult.profile.available_fields}
            language={language}
            copy={copy.dialog}
            submitting={submitBusy}
            error={submitError}
            onClose={() => setDialogOpen(false)}
            onSubmit={(payload) => void handleSubmitRequest(payload)}
          />
        )}

        {revealTarget && (
          <ApprovedDetailsViewer
            open={revealOpen}
            requestId={revealTarget.id}
            requestReference={revealTarget.ref}
            language={language}
            copy={copy.reveal}
            onClose={() => {
              setRevealOpen(false);
              setRevealTarget(null);
            }}
            onConsumed={() => {
              void loadRequests();
              if (lookupResult) {
                void lookupGrievanceCCID(lookupResult.profile.grievance_id)
                  .then((res) => {
                    setLookupResult(res);
                    setActiveRequest(res.activeRequest ?? ((prev) => prev ? { ...prev, status: 'ACCESSED' } : null));
                  })
                  .catch(() => {
                    setActiveRequest((prev) => (prev ? { ...prev, status: 'ACCESSED' } : null));
                  });
              }
            }}
          />
        )}
      </OfficerLayout>
    </RequireRole>
  );
}
