import { motion, useReducedMotion } from 'motion/react';
import { LockClosedIcon, LockOpenIcon, UserIcon } from '@heroicons/react/24/outline';
import { CIVIC_EASE } from '../../lib/motion';
import type { CCIDLocaleStrings } from '../../config/ccidI18n';
import type { MaskedComplainantProfileData } from '../../types/ccid';

export default function MaskedComplainantProfile({
  profile,
  copy,
  onRequestUnmask,
  showAction = true,
  actionDisabled = false,
  actionLabel,
}: {
  profile: MaskedComplainantProfileData;
  copy: CCIDLocaleStrings['profile'];
  onRequestUnmask?: () => void;
  showAction?: boolean;
  actionDisabled?: boolean;
  actionLabel?: string;
}) {
  const prefersReduced = useReducedMotion();

  const personalRows = [
    { label: 'Full Name', value: profile.fields.full_name, locked: true },
    { label: 'Mobile Number', value: profile.fields.mobile, locked: true },
    { label: 'Email Address', value: profile.fields.email, locked: true },
    { label: 'Residential Address', value: profile.fields.address, locked: true },
    { label: 'Identity Verification', value: profile.fields.identity_verification, locked: false },
    { label: 'Citizen Reference', value: profile.fields.citizen_reference, locked: true, mono: true },
  ];

  return (
    <motion.section
      initial={prefersReduced ? false : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, ease: CIVIC_EASE }}
      className="rounded-xl bg-white border border-[#E2E8F0] shadow-2xs overflow-hidden"
    >
      {/* Header */}
      <div className="px-5 py-4 border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3 bg-slate-50/70">
        <div className="flex items-center gap-3 min-w-0">
          <div
            aria-hidden="true"
            className="w-11 h-11 rounded-full bg-slate-200 border border-slate-300 text-slate-600 flex items-center justify-center shrink-0"
          >
            <UserIcon className="w-6 h-6" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-heading text-base sm:text-lg font-bold text-[#0B2545]">
                {copy.title}
              </h2>
              <LockClosedIcon className="w-4 h-4 text-slate-500 shrink-0" aria-hidden="true" />
            </div>
            <div className="flex flex-wrap items-center gap-2 mt-0.5">
              <span className="font-mono text-xs font-semibold text-[#475569]">
                {profile.grievance_id}
              </span>
              {profile.is_synthetic_demo && (
                <span className="px-2 py-0.5 rounded-full bg-slate-100 border border-slate-300 text-[10px] font-bold uppercase tracking-wider text-slate-600">
                  {copy.syntheticTag}
                </span>
              )}
            </div>
          </div>
        </div>

        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-[#047857] text-xs font-semibold shrink-0">
          <LockClosedIcon className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{copy.identityProtected}</span>
        </span>
      </div>

      {/* Body */}
      <div className="p-5 space-y-5">
        {/* Grievance Info */}
        <div className="space-y-2.5">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[#475569]">
            {copy.grievanceInfo}
          </h3>
          <dl className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-3 rounded-xl bg-[#F7F9FC] border border-[#E2E8F0] p-4 text-xs">
            <div>
              <dt className="text-slate-500 font-medium">Grievance ID</dt>
              <dd className="font-mono font-bold text-[#0B2545] mt-0.5">{profile.grievance_id}</dd>
            </div>
            <div>
              <dt className="text-slate-500 font-medium">Category</dt>
              <dd className="font-semibold text-[#0B2545] mt-0.5">{profile.category}</dd>
            </div>
            <div>
              <dt className="text-slate-500 font-medium">Assigned Department</dt>
              <dd className="font-semibold text-[#0B2545] mt-0.5">
                {profile.department_name} ({profile.department_id})
              </dd>
            </div>
            <div>
              <dt className="text-slate-500 font-medium">Submission Date</dt>
              <dd className="font-mono font-semibold text-slate-800 mt-0.5">
                {new Date(profile.submitted_at).toLocaleDateString('en-IN', {
                  day: '2-digit',
                  month: 'short',
                  year: 'numeric',
                })}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500 font-medium">Current Status</dt>
              <dd className="font-semibold text-slate-800 mt-0.5">
                {profile.status.replaceAll('_', ' ')}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500 font-medium">Priority</dt>
              <dd className="font-semibold text-[#0B2545] mt-0.5">{profile.priority}</dd>
            </div>
          </dl>
        </div>

        {/* Masked Personal Information */}
        <div className="space-y-2.5">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[#475569]">
            {copy.personalInfo}
          </h3>
          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {personalRows.map((row) => (
              <div
                key={row.label}
                className="rounded-xl border border-[#E2E8F0] bg-white px-4 py-3 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <dt className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    {row.label}
                  </dt>
                  <dd
                    className={`text-sm font-semibold text-[#0B2545] mt-0.5 truncate ${
                      row.mono ? 'font-mono' : ''
                    }`}
                  >
                    {row.value}
                  </dd>
                </div>
                {row.locked && (
                  <LockClosedIcon
                    className="w-4 h-4 text-slate-400 shrink-0"
                    aria-hidden="true"
                  />
                )}
              </div>
            ))}
          </dl>
        </div>
      </div>

      {/* Footer */}
      {showAction && (
        <div className="px-5 py-4 border-t border-[#E2E8F0] bg-slate-50/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-xs text-[#475569] leading-relaxed max-w-xl">
            {copy.footerNote}
          </p>
          <button
            type="button"
            disabled={actionDisabled || !profile.has_profile}
            onClick={onRequestUnmask}
            className="min-h-[44px] px-5 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] disabled:bg-slate-200 disabled:text-slate-500 text-white text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed"
          >
            <LockOpenIcon className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{actionLabel ?? copy.unmaskBtn}</span>
          </button>
        </div>
      )}
    </motion.section>
  );
}
