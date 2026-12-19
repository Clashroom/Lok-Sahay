import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { CIVIC_EASE, CIVIC_SPRING } from '../../lib/motion';
import { AnimatedMeterBar } from '../../components/shared/CivicMotion';
import {
  ArrowPathIcon,
  BellAlertIcon,
  MapPinIcon,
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
import { getAlerts, getDepartmentById } from '../../services/dataRepo';
import type { HotspotItem, RecurrenceItem, SlaAlertItem } from '../../types/domain';

type AlertTab = 'sla' | 'hotspots' | 'recurrences';
type ThresholdFilter = 'ALL' | '100%' | '80%' | '50%';

export default function AlertsPage() {
  const [activeTab, setActiveTab] = useState<AlertTab>('sla');
  const [thresholdFilter, setThresholdFilter] = useState<ThresholdFilter>('ALL');
  const prefersReduced = useReducedMotion();

  const { slaAlerts, hotspots, recurrences } = useMemo(() => getAlerts(), []);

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

  return (
    <RequireRole allowedRoles={['officer', 'admin']}>
      <OfficerLayout
        title="SLA Escalations, Hotspots & Recurrence Watch"
        subtitle="Proactive SLA ladder monitoring (50% / 80% / 100%) and geographic pattern detection"
      >
        <div className="space-y-5">
          {/* Primary Tabs */}
          <div
            role="tablist"
            aria-label="Alert categories"
            onKeyDown={(e) => {
              const ids = ['sla', 'hotspots', 'recurrences'] as const;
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
            {(
              [
                { id: 'sla', label: `SLA Ladder (${slaAlerts.length})`, icon: BellAlertIcon },
                { id: 'hotspots', label: `Geographic Hotspots (${hotspots.length})`, icon: MapPinIcon },
                { id: 'recurrences', label: `Recurrence Watch (${recurrences.length})`, icon: ArrowPathIcon },
              ] as const
            ).map((tab) => {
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
                  Demo SLA values • Shifted relative to today&apos;s Demo Clock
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
