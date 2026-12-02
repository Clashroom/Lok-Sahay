import { useState } from 'react';
import {
  BuildingOffice2Icon,
  CalendarDaysIcon,
  ChevronDownIcon,
  EnvelopeIcon,
  InformationCircleIcon,
} from '@heroicons/react/24/outline';
import { motion, useReducedMotion } from 'motion/react';
import { CIVIC_EASE } from '../../lib/motion';
import type { Language } from '../../context/AppContext';
import type {
  CategoryMasterRow,
  DepartmentDirectoryRow,
  HistoryCaseRow,
} from '../../types/domain';
import { getLocalizedTime } from '../../services/grievanceStore';
import StatusBadge from '../shared/StatusBadge';
import {
  AlertTriangleGovIcon,
  ClockGovIcon,
  MapPinGovIcon,
  ShieldGovIcon,
  TagGovIcon,
  UserGovIcon,
} from '../icons/GovIcons';
import {
  getUrgencyBadgeClasses,
  type TrackerCaseMetrics,
  type TrackerExtendedStrings,
} from './trackerI18n';

export interface TrackerSidebarProps {
  record: HistoryCaseRow;
  categoryRow?: CategoryMasterRow;
  deptRow?: DepartmentDirectoryRow;
  localizedDepartment: string;
  assignedUnitRole: string;
  localizedStatus: string;
  localizedUrgency: string;
  isProtected: boolean;
  hideIdentityDetails: boolean;
  otherClusterCount: number;
  metrics: TrackerCaseMetrics;
  language: Language;
  extra: TrackerExtendedStrings;
  labels: {
    referenceLabel: string;
    departmentLabel: string;
    officerLabel: string;
    filedOnLabel: string;
    locationLabel: string;
  };
}

/**
 * Vertically structured left sidebar matching the Lok Sahay skeleton:
 * 1. Grievance Summary (category, description, metrics, sensitivity/status/priority/expected date pills)
 * 2. Assigned Unit (authority, assigned officer/unit, portal contact channel)
 * 3. Grievant Info (citizen identity, tracking reference, submission date & locality)
 */
export default function TrackerSidebar({
  record,
  deptRow,
  localizedDepartment,
  assignedUnitRole,
  localizedStatus,
  localizedUrgency,
  isProtected,
  hideIdentityDetails,
  otherClusterCount,
  metrics,
  language,
  extra,
  labels,
}: TrackerSidebarProps) {
  const prefersReduced = useReducedMotion();
  const [mobileExpanded, setMobileExpanded] = useState(false);

  const citizenName = hideIdentityDetails
    ? extra.grievantProtectedName
    : record.citizen_name_masked || extra.grievantDefaultName;

  const isOverdue =
    metrics.daysRemaining < 0 && record.status !== 'Resolved' && record.status !== 'Closed';

  return (
    <motion.aside
      aria-label={extra.summaryHeading}
      initial={prefersReduced ? false : { opacity: 0, x: -8 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.3, ease: CIVIC_EASE }}
      className="bg-white rounded-2xl border border-slate-300 shadow-xs overflow-hidden"
    >
      {/* Mobile-only collapsible header */}
      <button
        type="button"
        onClick={() => setMobileExpanded((prev) => !prev)}
        aria-expanded={mobileExpanded}
        className="lg:hidden w-full min-h-[48px] px-5 py-3.5 flex items-center justify-between gap-3 bg-slate-50/70 border-b border-slate-300 text-left cursor-pointer"
      >
        <div className="min-w-0">
          <p className="text-sm font-bold text-[#0B2545] truncate">{extra.summaryHeading}</p>
          <p className="text-xs font-mono text-slate-600 truncate">
            {record.grievance_id} • {localizedStatus}
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#C2410C] shrink-0">
          <span>{mobileExpanded ? extra.toggleSidebarHide : extra.toggleSidebarShow}</span>
          <ChevronDownIcon
            className={`w-4 h-4 transition-transform duration-200 ${
              mobileExpanded ? 'rotate-180' : ''
            }`}
          />
        </span>
      </button>

      {/* Sidebar body (always visible on lg+, collapsible on < lg) */}
      <div className={`${mobileExpanded ? 'block' : 'hidden'} lg:block divide-y divide-slate-200`}>
        {/* Section 1: Grievance Summary */}
        <section className="p-5 space-y-4">
          <div className="space-y-1.5">
            <h2 className="text-lg font-bold text-[#0B2545] tracking-tight">
              {extra.summaryHeading}
            </h2>
            <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#C2410C]">
              <TagGovIcon className="w-3.5 h-3.5 shrink-0" />
              <span>
                {record.category} — {record.subcategory}
              </span>
            </p>
          </div>

          <p className="text-xs sm:text-sm text-slate-700 leading-relaxed bg-slate-50/80 border border-slate-300 rounded-xl p-3.5">
            {record.complaint_text}
          </p>

          {/* Quantitative Summary Micro-Metrics */}
          <div className="grid grid-cols-2 gap-2.5 text-xs">
            <div className="rounded-xl bg-slate-50 border border-slate-300 px-3 py-2">
              <span className="text-slate-600 block">{extra.statsElapsedLabel}</span>
              <strong className="font-mono tabular-nums text-sm text-[#0B2545]">
                {metrics.daysElapsed}
                {extra.daysUnit}
              </strong>
            </div>
            <div className="rounded-xl bg-slate-50 border border-slate-300 px-3 py-2">
              <span className="text-slate-600 block">{extra.statsProgressLabel}</span>
              <strong className="font-mono tabular-nums text-sm text-[#0B2545]">
                {metrics.progressPercent !== null ? `${metrics.progressPercent}%` : '—'}
              </strong>
            </div>
          </div>

          {/* 4 Stacked Indicator Pills matching Skeleton layout */}
          <div className="space-y-2 pt-1">
            <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl border border-slate-300 bg-slate-50/60">
              <span className="text-xs font-semibold text-slate-600 inline-flex items-center gap-1.5">
                <ShieldGovIcon className="w-3.5 h-3.5 text-[#0B2545]" />
                <span>{extra.sensitivityLabel}</span>
              </span>
              <span
                className={`px-2 py-0.5 rounded-md text-xs font-bold border ${
                  isProtected
                    ? 'bg-[#0B2545] text-white border-[#0B2545]'
                    : 'bg-white text-slate-700 border-slate-300'
                }`}
              >
                {isProtected ? extra.sensitivityProtected : extra.sensitivityStandard}
              </span>
            </div>

            <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl border border-slate-300 bg-slate-50/60">
              <span className="text-xs font-semibold text-slate-600">{extra.statusLabel}</span>
              <StatusBadge status={record.status} label={localizedStatus} size="sm" />
            </div>

            <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl border border-slate-300 bg-slate-50/60">
              <span className="text-xs font-semibold text-slate-600 inline-flex items-center gap-1.5">
                <AlertTriangleGovIcon className="w-3.5 h-3.5 text-[#C2410C]" />
                <span>{extra.priorityLabel}</span>
              </span>
              <span
                className={`px-2 py-0.5 rounded-md text-xs font-bold border ${getUrgencyBadgeClasses(
                  record.priority
                )}`}
              >
                {localizedUrgency}
              </span>
            </div>

            <div
              title={extra.demoSlaHint}
              className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl border border-slate-300 bg-slate-50/60"
            >
              <span className="text-xs font-semibold text-slate-600 inline-flex items-center gap-1.5">
                <ClockGovIcon className="w-3.5 h-3.5 text-slate-600" />
                <span>{extra.expectedDateLabel}</span>
              </span>
              <span
                className={`px-2 py-0.5 rounded-md text-xs font-mono font-bold tabular-nums border ${
                  isOverdue
                    ? 'bg-rose-50 text-rose-900 border-rose-300'
                    : 'bg-emerald-50 text-emerald-900 border-emerald-300'
                }`}
              >
                {metrics.dueDateIso}
              </span>
            </div>
          </div>

          {otherClusterCount > 0 && (
            <div
              role="status"
              className="rounded-xl border border-blue-200 bg-blue-50/70 px-3 py-2.5 flex items-start gap-2 text-xs font-semibold text-[#0B2545]"
            >
              <InformationCircleIcon className="w-4 h-4 shrink-0 mt-0.5" />
              <span className="tabular-nums">{extra.clusterNotice(otherClusterCount)}</span>
            </div>
          )}
        </section>

        {/* Section 2: Assigned Unit */}
        <section className="p-5 space-y-3">
          <div className="flex items-center gap-2">
            <BuildingOffice2Icon className="w-4 h-4 text-[#0B2545] shrink-0" />
            <h2 className="text-base font-bold text-[#0B2545]">{extra.assignedUnitHeading}</h2>
          </div>

          <dl className="space-y-2.5 text-xs">
            <div>
              <dt className="text-slate-600 font-medium">{labels.departmentLabel}</dt>
              <dd className="text-sm font-bold text-slate-900 mt-0.5">
                {localizedDepartment}{' '}
                <span className="font-mono text-xs font-semibold text-slate-600">
                  ({record.department_id})
                </span>
              </dd>
            </div>

            <div>
              <dt className="text-slate-600 font-medium">{extra.unitOfficerLabel}</dt>
              <dd className="text-xs sm:text-sm font-semibold text-slate-800 mt-0.5">
                {record.assigned_officer || assignedUnitRole}
              </dd>
              {record.assigned_officer && record.assigned_officer !== assignedUnitRole && (
                <dd className="text-xs text-slate-600 mt-0.5">
                  {labels.officerLabel}: {assignedUnitRole}
                </dd>
              )}
            </div>

            {deptRow && (
              <div className="pt-1 border-t border-slate-100 space-y-1">
                <dt className="text-slate-600 font-medium">{extra.unitContactLabel}</dt>
                <dd className="text-xs font-semibold text-slate-800">{deptRow.contact_channel}</dd>
                <dd className="inline-flex items-center gap-1.5 text-xs font-mono text-[#0B2545] break-all">
                  <EnvelopeIcon className="w-3.5 h-3.5 text-[#C2410C] shrink-0" />
                  <span>{deptRow.contact_email_demo}</span>
                </dd>
                {!deptRow.is_real_contact && (
                  <dd className="text-[11px] text-slate-500">{extra.unitDemoChannelNote}</dd>
                )}
              </div>
            )}
          </dl>
        </section>

        {/* Section 3: Grievant Info */}
        <section className="p-5 space-y-3 bg-slate-50/40">
          <div className="flex items-center gap-2">
            <UserGovIcon className="w-4 h-4 text-[#C2410C] shrink-0" />
            <h2 className="text-base font-bold text-[#0B2545]">{extra.grievantInfoHeading}</h2>
          </div>

          <dl className="space-y-2.5 text-xs">
            <div>
              <dt className="text-slate-600 font-medium">{extra.grievantNameLabel}</dt>
              <dd className="text-sm font-bold text-slate-900 mt-0.5">{citizenName}</dd>
              {!hideIdentityDetails && record.contact_masked && (
                <dd className="text-xs font-mono text-slate-600 mt-0.5">{record.contact_masked}</dd>
              )}
            </div>

            <div>
              <dt className="text-slate-600 font-medium">{labels.referenceLabel}</dt>
              <dd className="font-mono font-bold tabular-nums text-xs sm:text-sm text-[#0B2545] mt-0.5">
                {record.grievance_id}
              </dd>
              <dd className="text-[11px] text-slate-600 mt-0.5">
                {record.data_origin === 'CITIZEN_SESSION_SUBMISSION'
                  ? extra.grievantOriginSession
                  : extra.grievantOriginSeed}
              </dd>
            </div>

            <div>
              <dt className="text-slate-600 font-medium flex items-center gap-1">
                <CalendarDaysIcon className="w-3.5 h-3.5 text-slate-500" />
                <span>{labels.filedOnLabel}</span>
              </dt>
              <dd className="font-mono font-semibold tabular-nums text-xs sm:text-sm text-slate-900 mt-0.5">
                {getLocalizedTime(record.submission_date, language)}
              </dd>
            </div>

            <div>
              <dt className="text-slate-600 font-medium flex items-center gap-1">
                <MapPinGovIcon className="w-3.5 h-3.5 text-[#C2410C]" />
                <span>{extra.grievantLocationLabel}</span>
              </dt>
              <dd className="text-xs sm:text-sm font-semibold text-slate-800 mt-0.5">
                {record.broad_location_taluka} • {record.broad_location_locality}
              </dd>
              {hideIdentityDetails ? (
                <dd className="text-xs text-slate-600 mt-0.5">{extra.protectedLocationHidden}</dd>
              ) : (
                record.landmark && (
                  <dd className="text-xs text-slate-600 mt-0.5">{record.landmark}</dd>
                )
              )}
            </div>
          </dl>
        </section>
      </div>
    </motion.aside>
  );
}
