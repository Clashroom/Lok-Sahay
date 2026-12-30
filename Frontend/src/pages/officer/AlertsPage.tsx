import { useWorkspaceVersion } from '../../context/WorkspaceVersion';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { CIVIC_EASE, CIVIC_SPRING } from '../../lib/motion';
import { AnimatedMeterBar } from '../../components/shared/CivicMotion';
import {
  ArrowPathIcon,
  BellAlertIcon,
  CheckCircleIcon,
  MapPinIcon,
  ShieldExclamationIcon,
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
import { ENABLE_BACKEND_API } from '../../config/siteConfig';
import { api } from '../../services/api';
import { getAlerts, getDepartmentById } from '../../services/dataRepo';
import type {
  HotspotAnalyticsRow,
  HotspotItem,
  IncidentAnalyticsResponse,
  RecurrenceItem,
  SlaAlertItem,
  StaffAlertItem,
} from '../../types/domain';

type AlertTab = 'staff' | 'sla' | 'hotspots' | 'recurrences';
type ThresholdFilter = 'ALL' | '100%' | '80%' | '50%';

const ALERT_STATE_BADGE: Record<StaffAlertItem['state'], string> = {
  OPEN: 'bg-red-50 text-red-900 border-red-300',
  ACKNOWLEDGED: 'bg-blue-50 text-[#0B2545] border-blue-300',
  CLEARED: 'bg-emerald-50 text-emerald-900 border-emerald-300',
};

const DELIVERY_STATE_BADGE: Record<StaffAlertItem['deliveryState'], string> = {
  QUEUED: 'bg-amber-50 text-amber-950 border-amber-300',
  SENT: 'bg-blue-50 text-[#0B2545] border-blue-300',
  DELIVERED: 'bg-emerald-50 text-emerald-900 border-emerald-300',
  FAILED: 'bg-red-50 text-red-900 border-red-300',
};

export default function AlertsPage() {
  const workspaceVersion = useWorkspaceVersion();
  const [activeTab, setActiveTab] = useState<AlertTab>(ENABLE_BACKEND_API ? 'staff' : 'sla');
  const [thresholdFilter, setThresholdFilter] = useState<ThresholdFilter>('ALL');
  const prefersReduced = useReducedMotion();

  const { slaAlerts, hotspots, recurrences } = useMemo(() => getAlerts(), [workspaceVersion]);

  // P3-05: Scoped Staff Alerts
  const [staffAlerts, setStaffAlerts] = useState<StaffAlertItem[]>([]);
  const [staffAlertsError, setStaffAlertsError] = useState<string | null>(null);
  const [staffAlertsLoading, setStaffAlertsLoading] = useState(ENABLE_BACKEND_API);
  const [ackBusyId, setAckBusyId] = useState<string | null>(null);
  const [alertFeedback, setAlertFeedback] = useState<string | null>(null);

  // P3-03: Scoped Incident Analytics (Hotspots)
  const [analytics, setAnalytics] = useState<IncidentAnalyticsResponse | null>(null);
  const [analyticsError, setAnalyticsError] = useState<string | null>(null);

  const loadPhase3Feeds = useCallback(async () => {
    if (!ENABLE_BACKEND_API) return;
    setStaffAlertsLoading(true);
    setStaffAlertsError(null);
    setAnalyticsError(null);
    const [alertsRes, analyticsRes] = await Promise.allSettled([
      api<{ alerts?: StaffAlertItem[]; items?: StaffAlertItem[] }>('officer/alerts?sync=1'),
      api<IncidentAnalyticsResponse>('officer/analytics'),
    ]);
    if (alertsRes.status === 'fulfilled') {
      setStaffAlerts(alertsRes.value.alerts ?? alertsRes.value.items ?? []);
    } else {
      setStaffAlertsError(
        alertsRes.reason instanceof Error
          ? alertsRes.reason.message
          : 'Staff alerts are unavailable.',
      );
    }
    if (analyticsRes.status === 'fulfilled') {
      setAnalytics(analyticsRes.value);
    } else {
      setAnalyticsError(
        analyticsRes.reason instanceof Error
          ? analyticsRes.reason.message
          : 'Incident analytics are unavailable.',
      );
    }
    setStaffAlertsLoading(false);
  }, []);

  useEffect(() => {
    if (!ENABLE_BACKEND_API) return;
    let active = true;
    Promise.allSettled([
      api<{ alerts?: StaffAlertItem[]; items?: StaffAlertItem[] }>('officer/alerts?sync=1'),
      api<IncidentAnalyticsResponse>('officer/analytics'),
    ]).then(([alertsRes, analyticsRes]) => {
      if (!active) return;
      if (alertsRes.status === 'fulfilled') {
        setStaffAlerts(alertsRes.value.alerts ?? alertsRes.value.items ?? []);
      } else {
        setStaffAlertsError(
          alertsRes.reason instanceof Error
            ? alertsRes.reason.message
            : 'Staff alerts are unavailable.',
        );
      }
      if (analyticsRes.status === 'fulfilled') {
        setAnalytics(analyticsRes.value);
      } else {
        setAnalyticsError(
          analyticsRes.reason instanceof Error
            ? analyticsRes.reason.message
            : 'Incident analytics are unavailable.',
        );
      }
      setStaffAlertsLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  const handleAcknowledge = async (alert: StaffAlertItem) => {
    setAckBusyId(alert.id);
    setAlertFeedback(null);
    try {
      const updated = await api<{ alert?: StaffAlertItem } & Partial<StaffAlertItem>>(
        'officer/alerts',
        { id: alert.id, action: 'ACKNOWLEDGE' },
        'PATCH',
      );
      const nextItem = updated.alert ?? (updated.id ? (updated as StaffAlertItem) : null);
      setStaffAlerts((prev) =>
        prev.map((row) =>
          row.id === alert.id
            ? nextItem ?? { ...row, state: 'ACKNOWLEDGED', acknowledgedAt: new Date().toISOString() }
            : row,
        ),
      );
      setAlertFeedback(
        `Alert ${alert.kind.replaceAll('_', ' ')} acknowledged. Note: acknowledging an alert does not resolve any citizen grievance.`,
      );
    } catch (error) {
      setAlertFeedback(
        error instanceof Error ? error.message : 'Could not acknowledge alert.',
      );
    } finally {
      setAckBusyId(null);
    }
  };

  const thresholdCounts = useMemo(
    () => ({
      ALL: slaAlerts.length,
      '100%': slaAlerts.filter((a) => a.threshold === '100%').length,
      '80%': slaAlerts.filter((a) => a.threshold === '80%').length,
      '50%': slaAlerts.filter((a) => a.threshold === '50%').length,
    }),
    [slaAlerts]
  );

  const filteredSlaAlerts = useMemo(() => {
    if (thresholdFilter === 'ALL') return slaAlerts;
    return slaAlerts.filter((a) => a.threshold === thresholdFilter);
  }, [slaAlerts, thresholdFilter]);

  const slaColumns: ColumnDef<SlaAlertItem>[] = [
    {
      key: 'id',
      header: 'Ticket & Escalation',
      render: (row) => (
        <div className="space-y-1">
          <Link
            to={`/officer/cases/${encodeURIComponent(row.grievance_id)}`}
            className="min-h-[44px] inline-flex items-center px-1.5 -mx-1.5 rounded-md font-mono text-sm font-bold text-[#0B2545] hover:text-[#C2410C] hover:underline"
          >
            {row.grievance_id}
          </Link>
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded font-mono text-xs font-bold border ${
                row.threshold === '100%'
                  ? 'bg-red-50 text-red-800 border-red-200'
                  : row.threshold === '80%'
                    ? 'bg-orange-50 text-[#9A3412] border-orange-200'
                    : 'bg-amber-50 text-amber-900 border-amber-200'
              }`}
            >
              {row.threshold} SLA Ladder
            </span>
            {row.sensitive && <PolicyBadge sensitive compact />}
          </div>
        </div>
      ),
    },
    {
      key: 'dept',
      header: 'Category & Department',
      render: (row) => {
        const dept = getDepartmentById(row.department_id);
        return (
          <div>
            <p className="text-sm font-semibold text-slate-900">{row.subcategory}</p>
            <p className="text-xs text-slate-600">{dept?.department_name ?? row.department_id}</p>
          </div>
        );
      },
    },
    {
      key: 'location',
      header: 'Location',
      render: (row) => (
        <div className="text-xs text-slate-700">
          <p className="font-semibold text-slate-900">{row.locality}</p>
          <p>{row.taluka} Taluka</p>
        </div>
      ),
    },
    {
      key: 'progress',
      header: 'SLA Progress',
      render: (row) => (
        <div className="min-w-[160px]">
          <SlaProgress
            slaHours={row.sla_days * 24}
            elapsedHours={row.elapsed_days * 24}
            dueIso={row.due_date}
            status={row.status}
            compact
          />
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => <StatusBadge status={row.status} size="sm" />,
    },
    {
      key: 'action',
      header: 'Action',
      align: 'right',
      render: (row) => (
        <Link
          to={`/officer/cases/${encodeURIComponent(row.grievance_id)}`}
          className="min-h-[44px] inline-flex items-center px-3.5 rounded-xl bg-[#0B2545] hover:bg-[#102E54] text-white text-xs font-semibold"
        >
          Inspect
        </Link>
      ),
    },
  ];

  const hotspotColumns: ColumnDef<HotspotItem>[] = [
    {
      key: 'locality',
      header: 'Locality & Taluka',
      render: (row) => (
        <div>
          <p className="text-sm font-bold text-[#0B2545]">{row.locality}</p>
          <p className="text-xs text-slate-600">{row.taluka} Taluka</p>
        </div>
      ),
    },
    {
      key: 'category',
      header: 'Issue Category',
      render: (row) => {
        const dept = getDepartmentById(row.department_id);
        return (
          <div>
            <p className="text-sm font-semibold text-slate-900">{row.subcategory}</p>
            <p className="text-xs text-slate-600">{dept?.department_name ?? row.department_id}</p>
          </div>
        );
      },
    },
    {
      key: 'counts',
      header: 'Volume (Window)',
      render: (row) => (
        <div className="text-xs text-slate-700 space-y-0.5">
          <p>
            <strong className="text-[#C2410C]">{row.open_count} open</strong> / {row.total_count} total
          </p>
          <p className="text-slate-600">Last {row.window_days} days</p>
        </div>
      ),
    },
    {
      key: 'critical',
      header: 'Critical / High',
      render: (row) => (
        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded font-mono text-xs font-bold bg-red-50 text-red-900 border border-red-200 tabular-nums">
          <span className="w-1.5 h-1.5 rounded-xs bg-red-600 shrink-0" aria-hidden="true" />
          <span>{row.critical_count} critical</span>
        </span>
      ),
    },
  ];

  const analyticsHotspotColumns: ColumnDef<HotspotAnalyticsRow>[] = [
    {
      key: 'locality',
      header: 'Locality & Category',
      render: (row) => {
        const dept = getDepartmentById(row.departmentId);
        return (
          <div className="space-y-0.5">
            <p className="text-sm font-bold text-[#0B2545]">
              {row.locality}, {row.taluka}
            </p>
            <p className="text-xs text-slate-600">
              <span className="font-mono font-semibold">{row.categoryId}</span> •{' '}
              {dept?.department_name ?? row.departmentId}
            </p>
          </div>
        );
      },
    },
    {
      key: 'volume',
      header: 'Reports vs Distinct Incidents',
      render: (row) => (
        <div className="text-xs space-y-0.5 tabular-nums">
          <p>
            <strong className="text-[#0B2545]">{row.incidentCount}</strong> distinct incident(s)
          </p>
          <p className="text-slate-700">
            <strong>{row.reportCount}</strong> citizen report(s)
            {row.provisionalProposalCount > 0
              ? ` · ${row.provisionalProposalCount} provisional proposal(s)`
              : ''}
          </p>
        </div>
      ),
    },
    {
      key: 'baseline',
      header: 'Baseline Median (4×7d)',
      render: (row) => (
        <div className="text-xs tabular-nums space-y-0.5">
          {row.insufficientHistory ? (
            <span className="font-semibold text-slate-600">Insufficient history (counts only)</span>
          ) : (
            <>
              <p className="font-semibold text-slate-900">
                Median: {row.baselineMedian ?? 0}
              </p>
              {row.ratioToBaseline != null && row.deltaFromBaseline != null && (
                <p className="text-slate-600">
                  +{row.deltaFromBaseline} ({row.ratioToBaseline.toFixed(1)}×)
                </p>
              )}
            </>
          )}
        </div>
      ),
    },
    {
      key: 'signal',
      header: 'Classification',
      render: (row) => (
        <div className="space-y-1">
          {row.spike || row.isSpike || row.status === 'SPIKE' ? (
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full border border-red-300 bg-red-50 text-red-900 text-xs font-bold">
              Spike Alert
            </span>
          ) : row.newActivity || row.status === 'NEW_ACTIVITY' ? (
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full border border-amber-300 bg-amber-50 text-amber-950 text-xs font-bold">
              New Activity
            </span>
          ) : row.insufficientHistory || row.status === 'INSUFFICIENT_HISTORY' ? (
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full border border-slate-300 bg-slate-100 text-slate-700 text-xs font-semibold">
              Counts Only
            </span>
          ) : (
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full border border-emerald-200 bg-emerald-50 text-emerald-900 text-xs font-semibold">
              Routine Volume
            </span>
          )}
          {row.reason && <p className="text-[11px] text-slate-600">{row.reason}</p>}
          {row.reasonCodes && row.reasonCodes.length > 0 && (
            <div className="flex flex-wrap gap-1">
              {row.reasonCodes.map((rc) => (
                <span
                  key={rc}
                  className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 font-mono text-[10px] text-slate-700"
                >
                  {rc.replaceAll('_', ' ')}
                </span>
              ))}
            </div>
          )}
        </div>
      ),
    },
  ];

  const recurrenceColumns: ColumnDef<RecurrenceItem>[] = [
    {
      key: 'locality',
      header: 'Locality & Taluka',
      render: (row) => (
        <div>
          <p className="text-sm font-bold text-[#0B2545]">{row.locality}</p>
          <p className="text-xs text-slate-600">{row.taluka} Taluka</p>
        </div>
      ),
    },
    {
      key: 'category',
      header: 'Recurring Issue',
      render: (row) => {
        const dept = getDepartmentById(row.department_id);
        return (
          <div>
            <p className="text-sm font-semibold text-slate-900">{row.subcategory}</p>
            <p className="text-xs text-slate-600">{dept?.department_name ?? row.department_id}</p>
          </div>
        );
      },
    },
    {
      key: 'rate',
      header: 'Recurrence Rate',
      render: (row) => (
        <div className="min-w-[140px] space-y-1">
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-sm font-extrabold font-mono text-[#C2410C] tabular-nums">
              {row.recurrence_rate_pct}%
            </span>
            <span className="text-xs text-slate-600 tabular-nums">
              {row.reopened_or_unsatisfied_count} / {row.total_cases} reopened
            </span>
          </div>
          <AnimatedMeterBar
            percent={row.recurrence_rate_pct}
            barClassName="bg-[#C2410C]"
            trackClassName="bg-slate-200"
            heightClassName="h-1.5"
          />
        </div>
      ),
    },
    {
      key: 'latest',
      header: 'Latest Report',
      render: (row) => <span className="font-mono text-xs text-slate-700">{row.latest_date}</span>,
    },
  ];

  const tabs = [
    ...(ENABLE_BACKEND_API
      ? ([{ id: 'staff', label: `Staff Alerts (${staffAlerts.length})`, icon: ShieldExclamationIcon }] as const)
      : []),
    { id: 'sla', label: `SLA Ladder (${slaAlerts.length})`, icon: BellAlertIcon },
    {
      id: 'hotspots',
      label: `Geographic Hotspots (${ENABLE_BACKEND_API && analytics ? analytics.hotspots.length : hotspots.length})`,
      icon: MapPinIcon,
    },
    { id: 'recurrences', label: `Recurrence Watch (${recurrences.length})`, icon: ArrowPathIcon },
  ] as const;

  return (
    <RequireRole allowedRoles={['officer', 'admin']}>
      <OfficerLayout
        title="SLA Escalations, Hotspots & Recurrence Watch"
        subtitle="Proactive early delay warnings, incident-level hotspot analytics (Asia/Kolkata), and scoped staff alerts"
        actions={
          ENABLE_BACKEND_API ? (
            <button
              type="button"
              onClick={() => void loadPhase3Feeds()}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-3 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-[#0B2545] cursor-pointer"
            >
              <ArrowPathIcon className="w-4 h-4" aria-hidden="true" />
              Refresh Feeds
            </button>
          ) : undefined
        }
      >
        <div className="space-y-5">
          {alertFeedback && (
            <div
              role="status"
              aria-live="polite"
              className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs sm:text-sm font-semibold text-emerald-900 flex items-center justify-between gap-2"
            >
              <span>{alertFeedback}</span>
              <button
                type="button"
                onClick={() => setAlertFeedback(null)}
                className="text-xs font-bold underline cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          )}

          {/* Primary Tabs */}
          <div
            role="tablist"
            aria-label="Alert categories"
            onKeyDown={(e) => {
              const ids = tabs.map((t) => t.id);
              const idx = ids.indexOf(activeTab);
              if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
                e.preventDefault();
                const nextIdx =
                  e.key === 'ArrowRight'
                    ? (idx + 1) % ids.length
                    : (idx - 1 + ids.length) % ids.length;
                setActiveTab(ids[nextIdx]);
              }
            }}
            className="flex flex-wrap gap-2"
          >
            {tabs.map((tab) => {
              const selected = activeTab === tab.id;
              const TabIcon = tab.icon;
              return (
                <button
                  key={tab.id}
                  id={`alerts-tab-${tab.id}`}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  aria-controls="alerts-tabpanel"
                  tabIndex={selected ? 0 : -1}
                  onClick={() => setActiveTab(tab.id)}
                  className={`relative min-h-[44px] inline-flex items-center gap-2 px-4 rounded-xl text-sm font-semibold border transition-colors cursor-pointer ${
                    selected
                      ? 'text-white border-[#0B2545]'
                      : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  {selected && (
                    <motion.span
                      layoutId="alerts-tab-pill"
                      transition={CIVIC_SPRING}
                      aria-hidden="true"
                      className="absolute inset-0 rounded-[11px] bg-[#0B2545]"
                    />
                  )}
                  <TabIcon className="relative z-10 w-4 h-4" aria-hidden="true" />
                  <span className="relative z-10">{tab.label}</span>
                </button>
              );
            })}
          </div>

          <AnimatePresence mode="wait">
            <motion.div
              key={activeTab}
              initial={prefersReduced ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReduced ? undefined : { opacity: 0, y: -4 }}
              transition={{ duration: 0.2, ease: CIVIC_EASE }}
            >
              {activeTab === 'staff' && (
                <div className="space-y-3">
                  <p className="text-xs text-slate-600">
                    Scoped departmental alerts. Lifecycle state (Open / Acknowledged / Cleared) is tracked separately from delivery state (Queued / Sent / Delivered / Failed). Acknowledging an alert does not resolve any citizen grievance.
                  </p>
                  {staffAlertsError && (
                    <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-900">
                      {staffAlertsError}
                    </p>
                  )}
                  {staffAlertsLoading && staffAlerts.length === 0 ? (
                    <p role="status" className="text-sm text-slate-600">
                      Loading staff alerts…
                    </p>
                  ) : staffAlerts.length === 0 ? (
                    <EmptyState
                      title="No open staff alerts"
                      description="Early high-risk, hotspot spike, and possible recurrence alerts scoped to your department will appear here."
                    />
                  ) : (
                    <div className="space-y-3">
                      {staffAlerts.map((item) => (
                        <article
                          key={item.id}
                          className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <div className="space-y-1.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-mono text-xs font-extrabold text-[#0B2545]">
                                {item.kind.replaceAll('_', ' ')}
                              </span>
                              <span
                                className={`px-2 py-0.5 rounded-full border text-[11px] font-bold ${ALERT_STATE_BADGE[item.state]}`}
                              >
                                State: {item.state}
                              </span>
                              <span
                                className={`px-2 py-0.5 rounded-full border text-[11px] font-bold ${DELIVERY_STATE_BADGE[item.deliveryState]}`}
                              >
                                Delivery: {item.deliveryState}
                              </span>
                              <span className="px-2 py-0.5 rounded bg-slate-100 border border-slate-200 font-mono text-[11px] text-slate-700">
                                {item.ruleVersion}
                              </span>
                            </div>
                            <p className="text-xs text-slate-700 font-medium">
                              Scope: <span className="font-mono">{item.scopeKey}</span> • Dept:{' '}
                              <span className="font-mono">{item.departmentId}</span> • Opened{' '}
                              {item.openedAt.slice(0, 16).replace('T', ' ')}
                            </p>
                            {item.reasonCodes.length > 0 && (
                              <div className="flex flex-wrap gap-1">
                                {item.reasonCodes.map((rc) => (
                                  <span
                                    key={rc}
                                    className="px-2 py-0.5 rounded bg-amber-50 border border-amber-200 font-mono text-[11px] text-amber-950"
                                  >
                                    {rc.replaceAll('_', ' ')}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                          {item.state === 'OPEN' && (
                            <button
                              type="button"
                              disabled={ackBusyId === item.id}
                              onClick={() => void handleAcknowledge(item)}
                              className="min-h-[40px] px-4 rounded-xl bg-[#0B2545] hover:bg-[#102E54] disabled:opacity-60 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
                            >
                              <CheckCircleIcon className="w-4 h-4" aria-hidden="true" />
                              {ackBusyId === item.id ? 'Saving…' : 'Acknowledge'}
                            </button>
                          )}
                        </article>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {activeTab === 'sla' && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-2 w-full sm:w-auto">
                      {(['ALL', '100%', '80%', '50%'] as const).map((th) => (
                        <button
                          key={th}
                          type="button"
                          onClick={() => setThresholdFilter(th)}
                          className={`min-h-[44px] w-full sm:w-[164px] px-3 rounded-xl text-xs font-semibold border inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer ${
                            thresholdFilter === th
                              ? 'bg-[#C2410C] text-white border-[#C2410C]'
                              : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                          }`}
                        >
                          <span>
                            {th === 'ALL'
                              ? 'All Thresholds'
                              : th === '100%'
                                ? '100% Breached'
                                : th === '80%'
                                  ? '80% Critical'
                                  : '50% Warning'}
                          </span>
                          <span className="font-mono font-bold tabular-nums">
                            ({thresholdCounts[th]})
                          </span>
                        </button>
                      ))}
                    </div>
                    <span className="text-xs font-medium text-slate-600">
                      Calculated from filing dates and category SLA targets
                    </span>
                  </div>

                  <AccessibleDataTable
                    columns={slaColumns}
                    data={filteredSlaAlerts}
                    rowKey={(row) => row.id}
                    caption="Active SLA Escalation Ladder Alerts"
                    mobileTitle={(row) => (
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-sm font-bold text-[#0B2545]">
                          {row.grievance_id}
                        </span>
                        <span className="text-xs font-bold text-[#C2410C]">{row.threshold}</span>
                      </div>
                    )}
                    emptyState={
                      <EmptyState
                        title="No SLA alerts at this threshold"
                        description="All open cases are currently within the selected SLA threshold."
                      />
                    }
                  />
                </div>
              )}

              {activeTab === 'hotspots' && (
                <div className="space-y-4">
                  {ENABLE_BACKEND_API && analytics && (
                    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs flex flex-wrap items-center justify-between gap-3 text-xs">
                      <div className="space-y-0.5">
                        <p className="font-bold text-[#0B2545]">
                          Distinct Incident Analytics ({analytics.timezone}) • Rule:{' '}
                          <span className="font-mono">{analytics.ruleVersion}</span>
                        </p>
                        <p className="text-slate-600">Window: {analytics.windowLabel}</p>
                      </div>
                      <div className="flex flex-wrap gap-2 tabular-nums">
                        <span className="px-2.5 py-1 rounded-lg bg-slate-100 border border-slate-200 font-semibold text-slate-800">
                          {analytics.summary.totalIncidents} distinct incidents
                        </span>
                        <span className="px-2.5 py-1 rounded-lg bg-slate-100 border border-slate-200 font-semibold text-slate-800">
                          {analytics.summary.totalReports} reports
                        </span>
                        <span className="px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-200 font-semibold text-amber-950">
                          {analytics.summary.provisionalProposals} provisional
                        </span>
                        <span className="px-2.5 py-1 rounded-lg bg-red-50 border border-red-200 font-bold text-red-900">
                          {analytics.summary.activeSpikes} spike(s)
                        </span>
                      </div>
                    </div>
                  )}
                  {ENABLE_BACKEND_API && analyticsError && (
                    <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-900">
                      {analyticsError}
                    </p>
                  )}
                  {ENABLE_BACKEND_API && analytics ? (
                    <AccessibleDataTable
                      columns={analyticsHotspotColumns}
                      data={analytics.hotspots}
                      rowKey={(row) => `${row.departmentId}-${row.categoryId}-${row.taluka}-${row.locality}`}
                      caption="Distinct Incident Hotspots (Asia/Kolkata)"
                      mobileTitle={(row) => (
                        <span className="text-sm font-bold text-[#0B2545]">
                          {row.locality} ({row.incidentCount} inc / {row.reportCount} rep)
                        </span>
                      )}
                      emptyState={
                        <EmptyState
                          title="No eligible hotspot groups yet"
                          description="Protected, ineligible, and demo-only records are excluded from ordinary hotspot analytics."
                        />
                      }
                    />
                  ) : (
                    <AccessibleDataTable
                      columns={hotspotColumns}
                      data={hotspots}
                      rowKey={(row) => row.id}
                      caption="Nanded Geographic Issue Hotspots"
                      mobileTitle={(row) => (
                        <span className="text-sm font-bold text-[#0B2545]">
                          {row.locality} ({row.taluka})
                        </span>
                      )}
                      emptyState={
                        <EmptyState
                          title="No active hotspots detected"
                          description="No localities currently exceed the hotspot concentration threshold."
                        />
                      }
                    />
                  )}
                </div>
              )}

              {activeTab === 'recurrences' && (
                <AccessibleDataTable
                  columns={recurrenceColumns}
                  data={recurrences}
                  rowKey={(row) => row.id}
                  caption="Recurring & Reopened Issue Watch"
                  mobileTitle={(row) => (
                    <span className="text-sm font-bold text-[#0B2545]">
                      {row.locality} — {row.recurrence_rate_pct}%
                    </span>
                  )}
                  emptyState={
                    <EmptyState
                      title="No recurring issues flagged"
                      description="No locality/category pairs currently show elevated reopen or dissatisfaction rates."
                    />
                  }
                />
              )}
            </motion.div>
          </AnimatePresence>
        </div>
      </OfficerLayout>
    </RequireRole>
  );
}
