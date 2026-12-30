import { useState } from 'react';
import {
  BuildingOffice2Icon,
  CalendarDaysIcon,
  ChevronDownIcon,
  EnvelopeIcon,
  InformationCircleIcon,
} from '@heroicons/react/24/outline';
import { CircleDot, Copy, Lock } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { CIVIC_EASE } from '../../lib/motion';
import type { Language } from '../../context/AppContext';
import type {
  CategoryMasterRow,
  DepartmentDirectoryRow,
  HistoryCaseRow,
} from '../../types/domain';
import { getLocalizedTime } from '../../services/grievanceStore';
import {
  AlertTriangleGovIcon,
  ClockGovIcon,
  MapPinGovIcon,
  UserGovIcon,
} from '../icons/GovIcons';
import {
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
 * 1. Grievance Summary (category, description, metrics, sensitivity/status/priority/expected date as clean text rows)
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
  const [copyStatus, setCopyStatus] = useState('');
  const portalCopy = language === 'hi'
    ? { label: 'अधिकारी पोर्टल आईडी', copy: 'कॉपी करें', copied: 'कॉपी किया गया', failed: 'कॉपी नहीं हो सका' }
    : language === 'mr'
      ? { label: 'अधिकारी पोर्टल आयडी', copy: 'कॉपी करा', copied: 'कॉपी केले', failed: 'कॉपी करता आले नाही' }
      : { label: 'Officer Portal ID', copy: 'Copy', copied: 'Copied', failed: 'Could not copy' };

  const citizenName = hideIdentityDetails
    ? extra.grievantProtectedName
    : record.citizen_name_masked || extra.grievantDefaultName;

  const isOverdue =
    metrics.daysRemaining < 0 && record.status !== 'Resolved' && record.status !== 'Closed';

  const statusTextColor =
    record.status === 'Resolved' || record.status === 'Closed'
      ? 'text-emerald-700'
      : record.status === 'Reopened'
      ? 'text-rose-700'
      : record.status === 'In Progress'
      ? 'text-amber-700'
      : 'text-[#0B2545]';

  const urgencyTextColor =
    record.priority === 'CRITICAL' || record.priority === 'HIGH'
      ? 'text-rose-700'
      : record.priority === 'MEDIUM'
      ? 'text-amber-700'
      : 'text-slate-700';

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
            <p className="text-xs font-semibold text-[#C2410C]">
              {record.category} — {record.subcategory}
            </p>
          </div>

          <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
            {record.complaint_text}
          </p>

          {/* Quantitative Summary Micro-Metrics (hairline-divided, no nested boxes) */}
          <div className="grid grid-cols-2 gap-4 py-3.5 border-y border-slate-200">
            <div>
              <span className="text-xs font-medium text-slate-500 block">{extra.statsElapsedLabel}</span>
              <strong className="font-mono tabular-nums text-lg font-bold text-[#0B2545] mt-0.5 block">
                {metrics.daysElapsed}
                {extra.daysUnit}
              </strong>
            </div>
            <div>
              <span className="text-xs font-medium text-slate-500 block">{extra.statsProgressLabel}</span>
              <strong className="font-mono tabular-nums text-lg font-bold text-[#0B2545] mt-0.5 block">
                {metrics.progressPercent !== null ? `${metrics.progressPercent}%` : '—'}
              </strong>
            </div>
          </div>

          {/* 4 Clean Key-Value Text Rows (no nested boxes, no pills) */}
          <dl className="divide-y divide-slate-100 text-sm">
            <div className="flex items-center justify-between gap-2 py-2.5 first:pt-0">
              <dt className="font-medium text-slate-600 inline-flex items-center gap-2">
                <Lock className="w-4 h-4 text-[#C2410C]" />
                <span>{extra.sensitivityLabel}</span>
              </dt>
              <dd className={`font-bold ${isProtected ? 'text-[#0B2545]' : 'text-slate-800'}`}>
                {isProtected ? extra.sensitivityProtected : extra.sensitivityStandard}
              </dd>
            </div>

            <div className="flex items-center justify-between gap-2 py-2.5">
              <dt className="font-medium text-slate-600 inline-flex items-center gap-2">
                <CircleDot className="w-4 h-4 text-[#C2410C]" />
                <span>{extra.statusLabel}</span>
              </dt>
              <dd className={`font-bold ${statusTextColor}`}>{localizedStatus}</dd>
            </div>

            <div className="flex items-center justify-between gap-2 py-2.5">
              <dt className="font-medium text-slate-600 inline-flex items-center gap-2">
                <AlertTriangleGovIcon className="w-4 h-4 text-[#C2410C]" />
                <span>{extra.priorityLabel}</span>
              </dt>
              <dd className={`font-bold ${urgencyTextColor}`}>{localizedUrgency}</dd>
            </div>

            <div
              title={extra.demoSlaHint}
              className="flex items-center justify-between gap-2 py-2.5 last:pb-0"
            >
              <dt className="font-medium text-slate-600 inline-flex items-center gap-2">
                <ClockGovIcon className="w-4 h-4 text-[#C2410C]" />
                <span>{extra.expectedDateLabel}</span>
              </dt>
              <dd
                className={`font-mono font-bold tabular-nums ${
                  isOverdue ? 'text-rose-700' : 'text-emerald-700'
                }`}
              >
                {record.escalation_hold ? '—' : metrics.dueDateIso}
              </dd>
            </div>
          </dl>

          {otherClusterCount > 0 && (
            <p
              role="status"
              className="flex items-start gap-2 text-xs font-medium text-[#0B2545] pt-2 border-t border-slate-100"
            >
              <InformationCircleIcon className="w-4 h-4 shrink-0 mt-0.5 text-[#C2410C]" />
              <span className="tabular-nums">{extra.clusterNotice(otherClusterCount)}</span>
            </p>
          )}
        </section>

        {/* Section 2: Assigned Unit */}
        <section className="p-5 space-y-3">
          <div className="flex items-center gap-2">
            <BuildingOffice2Icon className="w-4 h-4 text-[#C2410C] shrink-0" />
            <h2 className="text-base font-bold text-[#0B2545]">{extra.assignedUnitHeading}</h2>
          </div>

          <dl className="space-y-2.5 text-xs">
            <div>
              <dt className="text-slate-600 font-medium">{labels.departmentLabel}</dt>
              <dd className="text-sm font-bold text-slate-900 mt-0.5">
                {localizedDepartment}{' '}
                {record.department_id && <span className="font-mono text-xs font-semibold text-slate-600">
                  ({record.department_id})
                </span>}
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

            {record.assigned_officer_portal_id && (
              <div>
                <dt className="text-slate-600 font-medium">{portalCopy.label}</dt>
                <dd className="flex flex-wrap items-center gap-2 mt-0.5">
                  <span className="font-mono text-sm text-slate-900 break-all">{record.assigned_officer_portal_id}</span>
                  <button type="button" className="inline-flex items-center gap-1 text-[#C2410C] font-semibold hover:underline"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(record.assigned_officer_portal_id!);
                        setCopyStatus(portalCopy.copied);
                      } catch {
                        setCopyStatus(portalCopy.failed);
                      }
                    }}>
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" /> {portalCopy.copy}
                  </button>
                  <span role="status" className="text-slate-600">{copyStatus}</span>
                </dd>
              </div>
            )}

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
                <CalendarDaysIcon className="w-3.5 h-3.5 text-[#C2410C]" />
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
              {(record.broad_location_taluka || record.broad_location_locality) && (
                <dd className="text-xs sm:text-sm font-semibold text-slate-800 mt-0.5">
                  {[record.broad_location_taluka, record.broad_location_locality].filter(Boolean).join(' • ')}
                </dd>
              )}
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
