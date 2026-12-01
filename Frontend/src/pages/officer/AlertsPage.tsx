import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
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

  const { slaAlerts, hotspots, recurrences } = useMemo(() => getAlerts(), []);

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
              className={`inline-flex px-2 py-0.5 rounded-full text-xs font-bold border ${
                row.threshold === '100%'
                  ? 'bg-red-50 text-red-800 border-red-200'
                  : row.threshold === '80%'
                    ? 'bg-orange-50 text-[#C2410C] border-orange-200'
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
      header: 'Demo SLA Progress',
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
        <span className="inline-flex px-2.5 py-1 rounded-full text-xs font-bold bg-red-50 text-red-800 border border-red-200">
          {row.critical_count} critical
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
        <div>
          <p className="text-sm font-extrabold text-[#C2410C]">{row.recurrence_rate_pct}%</p>
          <p className="text-xs text-slate-600">
            {row.reopened_or_unsatisfied_count} reopened / {row.total_cases} total
          </p>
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
        subtitle="Proactive Demo SLA ladder monitoring (50% / 80% / 100%) and geographic pattern detection"
      >
        <div className="space-y-5">
          {/* Primary Tabs */}
          <div role="tablist" aria-label="Alert categories" className="flex flex-wrap gap-2">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'sla'}
              onClick={() => setActiveTab('sla')}
              className={`min-h-[44px] inline-flex items-center gap-2 px-4 rounded-xl text-sm font-semibold border transition-colors ${
                activeTab === 'sla'
                  ? 'bg-[#0B2545] text-white border-[#0B2545]'
                  : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
              }`}
            >
              <BellAlertIcon className="w-4 h-4" aria-hidden="true" />
              SLA Ladder ({slaAlerts.length})
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'hotspots'}
              onClick={() => setActiveTab('hotspots')}
              className={`min-h-[44px] inline-flex items-center gap-2 px-4 rounded-xl text-sm font-semibold border transition-colors ${
                activeTab === 'hotspots'
                  ? 'bg-[#0B2545] text-white border-[#0B2545]'
                  : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
              }`}
            >
              <MapPinIcon className="w-4 h-4" aria-hidden="true" />
              Geographic Hotspots ({hotspots.length})
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'recurrences'}
              onClick={() => setActiveTab('recurrences')}
              className={`min-h-[44px] inline-flex items-center gap-2 px-4 rounded-xl text-sm font-semibold border transition-colors ${
                activeTab === 'recurrences'
                  ? 'bg-[#0B2545] text-white border-[#0B2545]'
                  : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
              }`}
            >
              <ArrowPathIcon className="w-4 h-4" aria-hidden="true" />
              Recurrence Watch ({recurrences.length})
            </button>
          </div>

          {activeTab === 'sla' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap gap-2">
                  {(['ALL', '100%', '80%', '50%'] as const).map((th) => (
                    <button
                      key={th}
                      type="button"
                      onClick={() => setThresholdFilter(th)}
                      className={`min-h-[44px] px-3.5 rounded-xl text-xs font-semibold border ${
                        thresholdFilter === th
                          ? 'bg-[#C2410C] text-white border-[#C2410C]'
                          : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      {th === 'ALL'
                        ? 'All Thresholds'
                        : th === '100%'
                          ? '100% Breached'
                          : th === '80%'
                            ? '80% Critical'
                            : '50% Warning'}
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
                    description="All open cases are currently within the selected Demo SLA threshold."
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
        </div>
      </OfficerLayout>
    </RequireRole>
  );
}
