import { useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  CheckCircleIcon,
  ClockIcon,
  LockClosedIcon,
  LockOpenIcon,
  XCircleIcon,
} from '@heroicons/react/24/outline';
import { RefreshCw } from 'lucide-react';
import { CIVIC_EASE } from '../../lib/motion';
import type { Language } from '../../context/AppContext';
import type { CCIDLocaleStrings } from '../../config/ccidI18n';
import type { CCIDRequestRecord } from '../../types/ccid';
import DisclosureStatusBadge from './DisclosureStatusBadge';

function formatTs(iso: string | null): string {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });
  } catch {
    return iso;
  }
}

function formatRemaining(expiresAt: string | null, nowMs: number): string {
  if (!expiresAt) return '';
  const diff = Math.max(0, Math.floor((new Date(expiresAt).getTime() - nowMs) / 1000));
  const m = Math.floor(diff / 60);
  const s = diff % 60;
  return `${m}:${String(s).padStart(2, '0')} remaining`;
}

export default function MutualApprovalTimeline({
  request,
  language,
  copy,
  showActions = false,
  onRefresh,
  onWithdraw,
  onViewApproved,
  busy = false,
}: {
  request: CCIDRequestRecord;
  language: Language;
  copy: CCIDLocaleStrings['timeline'];
  showActions?: boolean;
  onRefresh?: () => void;
  onWithdraw?: () => void;
  onViewApproved?: () => void;
  busy?: boolean;
}) {
  const prefersReduced = useReducedMotion();
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (request.status !== 'APPROVED' || !request.expires_at) return;
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [request.status, request.expires_at]);

  const isPending = request.status === 'PENDING_ADMIN';
  const isApproved = request.status === 'APPROVED';
  const isAccessed = request.status === 'ACCESSED';
  const isRejected = request.status === 'REJECTED';
  const isWithdrawn = request.status === 'WITHDRAWN';
  const isExpired = request.status === 'EXPIRED';
  const isRevoked = request.status === 'REVOKED';

  const stage2Done = isApproved || isAccessed || isExpired || isRevoked;
  const stage3Done = isApproved || isAccessed;

  const line1Color = isWithdrawn ? 'bg-slate-300' : stage2Done ? 'bg-[#047857]' : isRejected ? 'bg-[#DC2626]' : 'bg-amber-300';
  const line2Color = stage3Done ? 'bg-[#047857]' : 'bg-slate-200';

  const remaining = isApproved ? formatRemaining(request.expires_at, nowMs) : '';

  return (
    <motion.section
      initial={prefersReduced ? false : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, ease: CIVIC_EASE }}
      className="rounded-xl bg-white border border-[#E2E8F0] p-5 sm:p-6 shadow-2xs space-y-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] pb-3.5">
        <div className="space-y-0.5">
          <h2 className="font-heading text-base sm:text-lg font-bold text-[#0B2545]">
            {copy.title}
          </h2>
          <p className="font-mono text-xs font-semibold text-[#475569]">
            {request.request_reference}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {remaining && (
            <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 font-mono text-xs font-semibold text-[#047857]">
              {remaining}
            </span>
          )}
          <DisclosureStatusBadge status={request.status} language={language} />
        </div>
      </div>

      {/* Horizontal 3-stage progress on md+, vertical timeline on mobile */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5 md:gap-0 relative">
        {/* Desktop connecting lines */}
        <div
          aria-hidden="true"
          className={`hidden md:block absolute top-5 left-[16.66%] w-[33.33%] h-0.5 ${line1Color}`}
        />
        <div
          aria-hidden="true"
          className={`hidden md:block absolute top-5 left-[50%] w-[33.33%] h-0.5 ${line2Color}`}
        />

        {/* Stage 1: Senior Officer Authorization */}
        <div className="relative flex md:flex-col items-start md:items-center gap-3 md:gap-2.5 md:text-center md:px-3">
          <span
            className={`relative z-10 w-10 h-10 rounded-full flex items-center justify-center shrink-0 border-2 ${
              isWithdrawn
                ? 'bg-slate-100 border-slate-300 text-slate-500'
                : 'bg-emerald-50 border-[#047857] text-[#047857]'
            }`}
          >
            <CheckCircleIcon className="w-5 h-5" aria-hidden="true" />
          </span>
          <div className="space-y-0.5 min-w-0">
            <p className="text-xs sm:text-sm font-bold text-[#0B2545]">{copy.stage1}</p>
            <p className={`text-xs font-semibold ${isWithdrawn ? 'text-slate-500' : 'text-[#047857]'}`}>
              {isWithdrawn ? 'Withdrawn' : copy.authorized}
            </p>
            <p className="text-[11px] text-[#475569]">{request.requested_by_name}</p>
            <p className="text-[11px] font-mono text-slate-500">{formatTs(request.created_at)}</p>
          </div>
        </div>

        {/* Stage 2: Administrator Approval */}
        <div className="relative flex md:flex-col items-start md:items-center gap-3 md:gap-2.5 md:text-center md:px-3">
          <span
            className={`relative z-10 w-10 h-10 rounded-full flex items-center justify-center shrink-0 border-2 ${
              isPending
                ? 'bg-amber-50 border-amber-500 text-amber-700'
                : stage2Done
                  ? 'bg-emerald-50 border-[#047857] text-[#047857]'
                  : isRejected
                    ? 'bg-rose-50 border-[#DC2626] text-[#DC2626]'
                    : 'bg-slate-100 border-slate-300 text-slate-500'
            }`}
          >
            {isPending && !prefersReduced && (
              <span className="absolute inset-0 rounded-full bg-amber-400/30 animate-ping" aria-hidden="true" />
            )}
            {isPending ? (
              <ClockIcon className="w-5 h-5 relative" aria-hidden="true" />
            ) : stage2Done ? (
              <CheckCircleIcon className="w-5 h-5" aria-hidden="true" />
            ) : isRejected ? (
              <XCircleIcon className="w-5 h-5" aria-hidden="true" />
            ) : (
              <LockClosedIcon className="w-5 h-5" aria-hidden="true" />
            )}
          </span>
          <div className="space-y-0.5 min-w-0">
            <p className="text-xs sm:text-sm font-bold text-[#0B2545]">{copy.stage2}</p>
            <p
              className={`text-xs font-semibold ${
                isPending
                  ? 'text-amber-800'
                  : stage2Done
                    ? 'text-[#047857]'
                    : isRejected
                      ? 'text-[#DC2626]'
                      : 'text-slate-500'
              }`}
            >
              {isPending ? copy.awaitingApproval : stage2Done ? copy.authorized : isRejected ? copy.rejected : copy.locked}
            </p>
            <p className="text-[11px] text-[#475569]">
              {request.reviewed_by_name ?? 'Portal Administrator'}
            </p>
            <p className="text-[11px] font-mono text-slate-500">{formatTs(request.reviewed_at)}</p>
          </div>
        </div>

        {/* Stage 3: Identity Disclosure */}
        <div className="relative flex md:flex-col items-start md:items-center gap-3 md:gap-2.5 md:text-center md:px-3">
          <span
            className={`relative z-10 w-10 h-10 rounded-full flex items-center justify-center shrink-0 border-2 ${
              isApproved
                ? 'bg-emerald-50 border-[#047857] text-[#047857]'
                : isAccessed
                  ? 'bg-blue-50 border-[#0B2545] text-[#0B2545]'
                  : 'bg-slate-100 border-slate-300 text-slate-500'
            }`}
          >
            {isApproved ? (
              <LockOpenIcon className="w-5 h-5" aria-hidden="true" />
            ) : isAccessed ? (
              <CheckCircleIcon className="w-5 h-5" aria-hidden="true" />
            ) : (
              <LockClosedIcon className="w-5 h-5" aria-hidden="true" />
            )}
          </span>
          <div className="space-y-0.5 min-w-0">
            <p className="text-xs sm:text-sm font-bold text-[#0B2545]">{copy.stage3}</p>
            <p
              className={`text-xs font-semibold ${
                isApproved ? 'text-[#047857]' : isAccessed ? 'text-[#0B2545]' : 'text-slate-500'
              }`}
            >
              {isApproved ? copy.accessGranted : isAccessed ? 'Accessed (Consumed)' : copy.locked}
            </p>
            <p className="text-[11px] text-[#475569]">
              {isApproved
                ? 'Single-use 10-min window'
                : isAccessed
                  ? 'Re-masked after reveal'
                  : 'Information remains protected'}
            </p>
            <p className="text-[11px] font-mono text-slate-500">
              {formatTs(request.grant?.consumed_at ?? null)}
            </p>
          </div>
        </div>
      </div>

      {/* Contextual Status Callout */}
      {isPending && (
        <div className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 text-xs sm:text-sm text-amber-950 font-medium">
          {copy.pendingNote}
        </div>
      )}
      {isRejected && request.rejection_reason && (
        <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs sm:text-sm text-rose-900 space-y-0.5">
          <p className="font-bold">Rejection Reason</p>
          <p>{request.rejection_reason}</p>
        </div>
      )}
      {isExpired && (
        <div className="rounded-xl bg-slate-100 border border-slate-300 px-4 py-3 text-xs sm:text-sm text-slate-700 font-medium">
          {copy.expiredNote}
        </div>
      )}
      {isRevoked && (
        <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs sm:text-sm text-rose-900 font-medium">
          {request.grant?.revocation_reason || copy.revokedNote}
        </div>
      )}
      {isAccessed && (
        <div className="rounded-xl bg-slate-50 border border-slate-200 px-4 py-3 text-xs sm:text-sm text-slate-700 font-medium">
          {copy.consumedNote}
        </div>
      )}

      {/* Actions */}
      {showActions && (isPending || isApproved) && (
        <div className="flex flex-wrap items-center justify-end gap-2.5 pt-1 border-t border-[#E2E8F0]">
          {onRefresh && (
            <button
              type="button"
              disabled={busy}
              onClick={onRefresh}
              className="min-h-[44px] px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-[#0B2545] text-xs sm:text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${busy ? 'animate-spin' : ''}`} aria-hidden="true" />
              <span>{copy.refreshBtn}</span>
            </button>
          )}
          {isPending && onWithdraw && (
            <button
              type="button"
              disabled={busy}
              onClick={onWithdraw}
              className="min-h-[44px] px-4 rounded-xl border border-rose-300 bg-white hover:bg-rose-50 text-[#DC2626] text-xs sm:text-sm font-bold cursor-pointer"
            >
              {copy.withdrawBtn}
            </button>
          )}
          {isApproved && onViewApproved && (
            <button
              type="button"
              disabled={busy}
              onClick={onViewApproved}
              className="min-h-[44px] px-5 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
            >
              <LockOpenIcon className="w-4 h-4" aria-hidden="true" />
              <span>{copy.viewApprovedBtn}</span>
            </button>
          )}
        </div>
      )}
    </motion.section>
  );
}
