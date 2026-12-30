import { useCallback, useEffect, useState } from 'react';
import { ExclamationTriangleIcon, ShieldCheckIcon } from '@heroicons/react/24/outline';
import { ENABLE_BACKEND_API } from '../../config/siteConfig';
import type { Language } from '../../context/AppContext';
import { CCID_COPY } from '../../config/ccidI18n';
import type { CitizenCCIDData, CitizenCCIDHistoryEntry } from '../../types/ccid';
import { fetchCitizenCCIDHistory } from '../../services/ccidService';
import DisclosureStatusBadge from './DisclosureStatusBadge';
import ReportMisuseDialog from './ReportMisuseDialog';

function formatTs(iso: string | null): string {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });
  } catch {
    return iso;
  }
}

export default function DisclosureAccessHistory({ language }: { language: Language }) {
  const copy = CCID_COPY[language].citizen;
  const [data, setData] = useState<CitizenCCIDData>({ entries: [], misuseReports: [] });
  const [loading, setLoading] = useState(ENABLE_BACKEND_API);
  const [error, setError] = useState<string | null>(null);
  const [reportTarget, setReportTarget] = useState<CitizenCCIDHistoryEntry | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!ENABLE_BACKEND_API) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetchCitizenCCIDHistory();
      setData(res);
    } catch {
      setError('Unable to load privacy & access history right now.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <section className="rounded-xl bg-white border border-[#E2E8F0] p-5 sm:p-6 shadow-2xs space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[#E2E8F0] pb-3.5">
        <div className="flex items-start gap-2.5">
          <ShieldCheckIcon className="w-5 h-5 text-[#0B2545] shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <h2 className="font-heading text-base sm:text-lg font-bold text-[#0B2545]">
              {copy.heading}
            </h2>
            <p className="text-xs text-[#475569]">{copy.subtitle}</p>
          </div>
        </div>
      </div>

      {toast && (
        <div role="status" className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-xs font-semibold text-[#047857]">
          {toast}
        </div>
      )}

      {error && (
        <p role="alert" className="text-xs font-semibold text-[#DC2626]">
          {error}
        </p>
      )}

      {loading ? (
        <p className="text-xs text-[#475569] py-4">Loading privacy records…</p>
      ) : data.entries.length === 0 ? (
        <p className="text-xs sm:text-sm text-[#475569] py-4 text-center rounded-xl bg-[#F7F9FC] border border-dashed border-slate-300">
          {copy.empty}
        </p>
      ) : (
        <ul className="divide-y divide-[#E2E8F0]">
          {data.entries.map((entry) => (
            <li key={entry.request_id} className="py-4 first:pt-1 last:pb-1 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs font-bold text-[#0B2545]">
                    {entry.request_reference}
                  </span>
                  <span className="font-mono text-xs text-slate-500">
                    {entry.grievance_id}
                  </span>
                </div>
                <DisclosureStatusBadge status={entry.status} language={language} compact />
              </div>

              <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
                <div>
                  <dt className="text-slate-500">Requesting Department</dt>
                  <dd className="font-semibold text-[#0B2545]">{entry.department_name}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Authorized Designation</dt>
                  <dd className="font-semibold text-slate-800">{entry.authorized_officer_designation}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Purpose</dt>
                  <dd className="font-semibold text-slate-800">{entry.citizen_purpose}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Approved Information</dt>
                  <dd className="font-semibold text-slate-800">{entry.approved_categories.join(', ')}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Authorization Timestamp</dt>
                  <dd className="font-mono text-slate-700">{formatTs(entry.authorized_at)}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Actual Access Timestamp</dt>
                  <dd className="font-mono text-slate-700">{formatTs(entry.accessed_at)}</dd>
                </div>
              </dl>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <span className="text-[11px] text-slate-500">
                  WhatsApp notice: {entry.approval_whatsapp_state === 'accepted' ? 'Sent' : entry.approval_whatsapp_state}
                  {entry.access_whatsapp_state ? ` · Access: ${entry.access_whatsapp_state === 'accepted' ? 'Sent' : entry.access_whatsapp_state}` : ''}
                </span>
                <button
                  type="button"
                  onClick={() => setReportTarget(entry)}
                  className="min-h-[36px] px-3 rounded-lg border border-rose-300 bg-white hover:bg-rose-50 text-[#DC2626] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <ExclamationTriangleIcon className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{copy.reportMisuseBtn}</span>
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {data.misuseReports.length > 0 && (
        <div className="pt-3 border-t border-[#E2E8F0] space-y-2">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Submitted Oversight Reports
          </h3>
          <ul className="space-y-1.5 text-xs">
            {data.misuseReports.map((m) => (
              <li key={m.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[#F7F9FC] border border-[#E2E8F0] px-3 py-2">
                <span className="font-mono font-bold text-[#0B2545]">{m.report_reference}</span>
                <span className="text-slate-700">{m.category}</span>
                <span className="font-semibold text-amber-800">{m.status.replaceAll('_', ' ')}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <p className="text-[11px] text-slate-500">{copy.oversightNotice}</p>

      <ReportMisuseDialog
        target={reportTarget}
        copy={copy}
        onClose={() => setReportTarget(null)}
        onSubmitted={(ref) => {
          setReportTarget(null);
          setToast(`${copy.misuseSuccess} Reference: ${ref}`);
          void load();
        }}
      />
    </section>
  );
}
