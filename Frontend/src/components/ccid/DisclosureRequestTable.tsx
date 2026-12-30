import type { Language } from '../../context/AppContext';
import { CCID_FIELD_LABELS } from '../../config/ccidI18n';
import type { CCIDRequestRecord } from '../../types/ccid';
import DisclosureStatusBadge from './DisclosureStatusBadge';

function formatDate(iso: string): string {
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

function waitingDuration(iso: string): string {
  const mins = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60000));
  if (mins < 60) return `${mins}m`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ${mins % 60}m`;
  return `${Math.floor(hours / 24)}d ${hours % 24}h`;
}

export default function DisclosureRequestTable({
  items,
  language,
  mode,
  actionLabel,
  onSelect,
  emptyTitle = 'No requests found',
  emptyDesc = 'Requests matching your current filters will appear here.',
}: {
  items: CCIDRequestRecord[];
  language: Language;
  mode: 'officer' | 'admin_pending' | 'admin_history';
  actionLabel: string;
  onSelect: (record: CCIDRequestRecord) => void;
  emptyTitle?: string;
  emptyDesc?: string;
}) {
  if (!items.length) {
    return (
      <div className="rounded-xl bg-white border border-[#E2E8F0] p-10 text-center space-y-1.5">
        <p className="text-sm font-bold text-[#0B2545]">{emptyTitle}</p>
        <p className="text-xs text-[#475569]">{emptyDesc}</p>
      </div>
    );
  }

  return (
    <div className="rounded-xl bg-white border border-[#E2E8F0] overflow-hidden shadow-2xs">
      {/* Desktop Table */}
      <div className="hidden lg:block overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-[#F7F9FC] border-b border-[#E2E8F0] text-[11px] font-bold uppercase tracking-wider text-slate-500">
            <tr>
              <th className="px-4 py-3">Request ID</th>
              <th className="px-4 py-3">Grievance ID</th>
              {mode !== 'officer' && <th className="px-4 py-3">Senior Officer</th>}
              {mode !== 'officer' && <th className="px-4 py-3">Department</th>}
              <th className="px-4 py-3">Reason Category</th>
              <th className="px-4 py-3">Requested Fields</th>
              <th className="px-4 py-3">{mode === 'admin_pending' ? 'Requested On' : 'Submitted On'}</th>
              <th className="px-4 py-3">{mode === 'admin_pending' ? 'Waiting' : 'Status'}</th>
              <th className="px-4 py-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E2E8F0]">
            {items.map((item) => (
              <tr key={item.id} className="hover:bg-slate-50/70 transition-colors">
                <td className="px-4 py-3.5 font-mono font-bold text-[#0B2545] whitespace-nowrap">
                  {item.request_reference}
                </td>
                <td className="px-4 py-3.5 font-mono font-semibold text-slate-800 whitespace-nowrap">
                  {item.grievance_id}
                </td>
                {mode !== 'officer' && (
                  <td className="px-4 py-3.5 text-slate-700 max-w-[160px] truncate">
                    {item.requested_by_name}
                  </td>
                )}
                {mode !== 'officer' && (
                  <td className="px-4 py-3.5 text-slate-700 max-w-[160px] truncate">
                    {item.department_name}
                  </td>
                )}
                <td className="px-4 py-3.5 text-slate-700 max-w-[200px] truncate">
                  {item.reason_category}
                </td>
                <td className="px-4 py-3.5 text-slate-700">
                  {item.requested_fields.map((f) => CCID_FIELD_LABELS[language][f]).join(', ')}
                </td>
                <td className="px-4 py-3.5 font-mono text-slate-600 whitespace-nowrap">
                  {formatDate(item.created_at)}
                </td>
                <td className="px-4 py-3.5 whitespace-nowrap">
                  {mode === 'admin_pending' ? (
                    <span className="px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 font-mono text-[11px] font-semibold text-amber-900">
                      {waitingDuration(item.created_at)}
                    </span>
                  ) : (
                    <DisclosureStatusBadge status={item.status} language={language} compact />
                  )}
                </td>
                <td className="px-4 py-3.5 text-right whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => onSelect(item)}
                    className="min-h-[36px] px-3 rounded-lg border border-slate-300 bg-white hover:border-[#0B2545] hover:bg-slate-50 text-[#0B2545] font-bold text-xs transition-colors cursor-pointer"
                  >
                    {actionLabel}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Mobile / Tablet Responsive Cards */}
      <ul className="lg:hidden divide-y divide-[#E2E8F0]">
        {items.map((item) => (
          <li key={item.id} className="p-4 space-y-2.5">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="font-mono text-xs font-bold text-[#0B2545]">{item.request_reference}</p>
                <p className="font-mono text-xs text-[#475569]">{item.grievance_id}</p>
              </div>
              <DisclosureStatusBadge status={item.status} language={language} compact />
            </div>
            <p className="text-xs font-semibold text-slate-800">{item.reason_category}</p>
            <p className="text-xs text-[#475569]">
              {item.requested_fields.map((f) => CCID_FIELD_LABELS[language][f]).join(', ')}
            </p>
            <div className="flex items-center justify-between gap-2 pt-1">
              <span className="font-mono text-[11px] text-slate-500">
                {mode === 'admin_pending' ? `Waiting ${waitingDuration(item.created_at)}` : formatDate(item.created_at)}
              </span>
              <button
                type="button"
                onClick={() => onSelect(item)}
                className="min-h-[40px] px-3.5 rounded-lg border border-slate-300 bg-white text-[#0B2545] text-xs font-bold cursor-pointer"
              >
                {actionLabel}
              </button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
