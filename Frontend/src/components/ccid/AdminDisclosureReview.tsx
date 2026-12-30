import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { XMarkIcon } from '@heroicons/react/24/outline';
import { LoaderCircle } from 'lucide-react';
import { CIVIC_EASE, CIVIC_SPRING } from '../../lib/motion';
import type { Language } from '../../context/AppContext';
import { CCID_FIELD_LABELS, type CCIDLocaleStrings } from '../../config/ccidI18n';
import type { CCIDAdminRequestDetail, CCIDField } from '../../types/ccid';
import { fetchAdminCCIDDetail, reviewAdminCCIDRequest } from '../../services/ccidService';
import MaskedComplainantProfile from './MaskedComplainantProfile';
import MutualApprovalTimeline from './MutualApprovalTimeline';

export default function AdminDisclosureReview({
  requestId,
  language,
  copy,
  onClose,
  onDecided,
}: {
  requestId: string | null;
  language: Language;
  copy: CCIDLocaleStrings;
  onClose: () => void;
  onDecided: (message: string) => void;
}) {
  const prefersReduced = useReducedMotion();
  const [detail, setDetail] = useState<CCIDAdminRequestDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [approvedFields, setApprovedFields] = useState<CCIDField[]>([]);
  const [confirmApproveOpen, setConfirmApproveOpen] = useState(false);
  const [rejectMode, setRejectMode] = useState(false);
  const [rejectionReason, setRejectionReason] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!requestId) return;
    let active = true;
    setLoading(true);
    setError(null);
    setConfirmApproveOpen(false);
    setRejectMode(false);
    setRejectionReason('');
    fetchAdminCCIDDetail(requestId)
      .then((res) => {
        if (!active) return;
        setDetail(res);
        setApprovedFields(res.request.requested_fields);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to load request details.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [requestId]);

  useEffect(() => {
    if (!requestId) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) onClose();
    };
    window.addEventListener('keydown', onEsc);
    return () => {
      window.removeEventListener('keydown', onEsc);
      document.body.style.overflow = prevOverflow;
    };
  }, [requestId, submitting, onClose]);

  const toggleField = (field: CCIDField) => {
    setApprovedFields((prev) =>
      prev.includes(field) ? prev.filter((f) => f !== field) : [...prev, field],
    );
  };

  const handleApprove = async () => {
    if (!detail || !approvedFields.length || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await reviewAdminCCIDRequest(detail.request.id, {
        decision: 'approve',
        approvedFields,
        confirmed: true,
      });
      onDecided(
        `Approved ${detail.request.request_reference}. Citizen notification: ${res.citizen_notification_delivery ?? 'recorded'}.`,
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Approval failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReject = async () => {
    if (!detail || rejectionReason.trim().length < 5 || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      await reviewAdminCCIDRequest(detail.request.id, {
        decision: 'reject',
        rejectionReason: rejectionReason.trim(),
      });
      onDecided(`Rejected ${detail.request.request_reference}. Information remains masked.`);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Rejection failed.');
    } finally {
      setSubmitting(false);
    }
  };

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {requestId && (
        <motion.div
          initial={prefersReduced ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={prefersReduced ? undefined : { opacity: 0 }}
          transition={{ duration: 0.2, ease: CIVIC_EASE }}
          role="dialog"
          aria-modal="true"
          aria-label="Review Identity Disclosure Request"
          className="fixed inset-0 z-[85] flex justify-end bg-slate-950/50 backdrop-blur-[2px]"
          onClick={(e) => {
            if (e.target === e.currentTarget && !submitting) onClose();
          }}
        >
          <motion.div
            initial={prefersReduced ? false : { x: '100%' }}
            animate={{ x: 0 }}
            exit={prefersReduced ? undefined : { x: '100%' }}
            transition={prefersReduced ? { duration: 0 } : CIVIC_SPRING}
            className="w-full max-w-3xl h-full bg-[#F7F9FC] border-l border-[#E2E8F0] shadow-2xl flex flex-col"
          >
            {/* Header */}
            <div className="px-6 py-4 bg-white border-b border-[#E2E8F0] flex items-center justify-between gap-4 shrink-0">
              <div>
                <h2 className="font-heading text-lg font-bold text-[#0B2545]">
                  Request Review
                </h2>
                {detail && (
                  <p className="font-mono text-xs text-[#475569]">
                    {detail.request.request_reference} · {detail.request.grievance_id}
                  </p>
                )}
              </div>
              <button
                type="button"
                disabled={submitting}
                onClick={onClose}
                aria-label="Close review drawer"
                className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-full text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                <XMarkIcon className="w-5 h-5" />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
              {loading && (
                <div className="py-12 flex items-center justify-center gap-2 text-sm text-[#475569]">
                  <LoaderCircle className="w-5 h-5 animate-spin" />
                  <span>Loading request details…</span>
                </div>
              )}

              {error && (
                <p role="alert" className="text-xs sm:text-sm font-semibold text-[#DC2626] bg-rose-50 border border-rose-200 rounded-xl px-4 py-3">
                  {error}
                </p>
              )}

              {!loading && detail && (
                <>
                  {/* Request Info */}
                  <section className="rounded-xl bg-white border border-[#E2E8F0] p-5 space-y-4">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-[#475569]">
                      Request Information
                    </h3>
                    <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      <div>
                        <dt className="text-slate-500">Requesting Senior Officer</dt>
                        <dd className="font-bold text-[#0B2545] mt-0.5">
                          {detail.request.requested_by_name} ({detail.request.requested_by})
                        </dd>
                      </div>
                      <div>
                        <dt className="text-slate-500">Department</dt>
                        <dd className="font-bold text-[#0B2545] mt-0.5">
                          {detail.request.department_name} ({detail.request.department_id})
                        </dd>
                      </div>
                      <div>
                        <dt className="text-slate-500">Reason Category</dt>
                        <dd className="font-semibold text-slate-800 mt-0.5">
                          {detail.request.reason_category}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-slate-500">Submitted On</dt>
                        <dd className="font-mono font-semibold text-slate-800 mt-0.5">
                          {new Date(detail.request.created_at).toLocaleString('en-IN')}
                        </dd>
                      </div>
                    </dl>
                    <div className="space-y-1 pt-2 border-t border-[#E2E8F0]">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        Detailed Justification
                      </p>
                      <p className="text-sm text-slate-800 leading-relaxed whitespace-pre-wrap">
                        {detail.request.justification || 'Unavailable'}
                      </p>
                    </div>
                  </section>

                  {/* Masked Grievance & Profile */}
                  {detail.profile && (
                    <MaskedComplainantProfile
                      profile={detail.profile}
                      copy={copy.profile}
                      showAction={false}
                    />
                  )}

                  {/* Authorization Timeline */}
                  <MutualApprovalTimeline
                    request={detail.request}
                    language={language}
                    copy={copy.timeline}
                    showActions={false}
                  />

                  {/* Decision Controls (only when PENDING_ADMIN) */}
                  {detail.request.status === 'PENDING_ADMIN' && (
                    <section className="rounded-xl bg-white border border-[#E2E8F0] p-5 space-y-4">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-[#475569]">
                        Administrator Decision
                      </h3>
                      <p className="text-xs text-[#475569]">
                        You may approve fewer fields than requested, but cannot expand the request.
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {detail.request.requested_fields.map((field) => {
                          const checked = approvedFields.includes(field);
                          return (
                            <label
                              key={field}
                              className={`min-h-[44px] px-3.5 py-2.5 rounded-xl border flex items-center gap-2.5 text-xs font-semibold cursor-pointer ${
                                checked
                                  ? 'border-[#047857] bg-emerald-50/60 text-[#0B2545]'
                                  : 'border-[#E2E8F0] bg-white text-slate-700'
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => toggleField(field)}
                                className="w-4 h-4 accent-[#047857]"
                              />
                              <span>{CCID_FIELD_LABELS[language][field]}</span>
                            </label>
                          );
                        })}
                      </div>

                      {confirmApproveOpen && (
                        <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 space-y-3">
                          <p className="text-xs sm:text-sm text-amber-950 font-medium leading-relaxed">
                            Approving this request will authorize limited access to the selected complainant information. The complainant will be notified, and all disclosure activity will be recorded.
                          </p>
                          <div className="flex flex-wrap justify-end gap-2">
                            <button
                              type="button"
                              disabled={submitting}
                              onClick={() => setConfirmApproveOpen(false)}
                              className="min-h-[40px] px-3.5 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-semibold cursor-pointer"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              disabled={submitting || !approvedFields.length}
                              onClick={() => void handleApprove()}
                              className="min-h-[40px] px-4 rounded-lg bg-[#047857] hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              {submitting && <LoaderCircle className="w-3.5 h-3.5 animate-spin" />}
                              <span>Confirm Approval</span>
                            </button>
                          </div>
                        </div>
                      )}

                      {rejectMode && (
                        <div className="space-y-2.5">
                          <label htmlFor="ccid-reject-reason" className="block text-xs font-bold text-[#0B2545]">
                            Rejection Reason <span className="text-[#DC2626]">*</span>
                          </label>
                          <textarea
                            id="ccid-reject-reason"
                            rows={3}
                            maxLength={500}
                            value={rejectionReason}
                            onChange={(e) => setRejectionReason(e.target.value)}
                            placeholder="Explain why disclosure cannot be authorized…"
                            className="w-full rounded-xl border border-rose-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-rose-200"
                          />
                          <div className="flex justify-end gap-2">
                            <button
                              type="button"
                              disabled={submitting}
                              onClick={() => setRejectMode(false)}
                              className="min-h-[40px] px-3.5 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-semibold cursor-pointer"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              disabled={submitting || rejectionReason.trim().length < 5}
                              onClick={() => void handleReject()}
                              className="min-h-[40px] px-4 rounded-lg bg-[#DC2626] hover:bg-red-700 disabled:bg-slate-200 disabled:text-slate-500 text-white text-xs font-bold cursor-pointer"
                            >
                              Confirm Rejection
                            </button>
                          </div>
                        </div>
                      )}

                      {!confirmApproveOpen && !rejectMode && (
                        <div className="flex flex-wrap justify-end gap-2.5 pt-2 border-t border-[#E2E8F0]">
                          <button
                            type="button"
                            onClick={() => setRejectMode(true)}
                            className="min-h-[44px] px-4 rounded-xl border border-rose-300 bg-white hover:bg-rose-50 text-[#DC2626] text-sm font-bold cursor-pointer"
                          >
                            Reject Request
                          </button>
                          <button
                            type="button"
                            disabled={!approvedFields.length}
                            onClick={() => setConfirmApproveOpen(true)}
                            className="min-h-[44px] px-5 rounded-xl bg-[#047857] hover:bg-emerald-800 disabled:bg-slate-200 disabled:text-slate-500 text-white text-sm font-bold cursor-pointer"
                          >
                            Approve Disclosure
                          </button>
                        </div>
                      )}
                    </section>
                  )}
                </>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
