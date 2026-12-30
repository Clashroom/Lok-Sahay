import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CheckCircle2, MessageSquare, Send } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { infoRequestsFor } from '../../services/caseWorkflowExtras';
import { sendCaseInfo } from '../../services/dataRepo';
import type { HistoryCaseRow, InfoRequestNote } from '../../types/domain';

const labels = {
  en: {
    title: 'Information requests', officer: 'Officer desk', citizen: 'Complainant',
    pending: 'Reply required', answered: 'Answered', closed: 'No reply required',
    reply: 'Your reply', hint: 'Provide the requested details. Do not include Aadhaar numbers or OTPs.',
    send: 'Send reply', sending: 'Sending…', error: 'Reply not saved. Check the latest status and try again.',
  },
  hi: {
    title: 'अतिरिक्त जानकारी के अनुरोध', officer: 'अधिकारी डेस्क', citizen: 'शिकायतकर्ता',
    pending: 'उत्तर आवश्यक', answered: 'उत्तर दिया गया', closed: 'उत्तर आवश्यक नहीं',
    reply: 'आपका उत्तर', hint: 'मांगी गई जानकारी दें। आधार नंबर या ओटीपी न लिखें।',
    send: 'उत्तर भेजें', sending: 'भेज रहे हैं…', error: 'उत्तर सहेजा नहीं गया। स्थिति जाँचकर फिर प्रयास करें।',
  },
  mr: {
    title: 'अतिरिक्त माहितीच्या विनंत्या', officer: 'अधिकारी कक्ष', citizen: 'तक्रारदार',
    pending: 'उत्तर आवश्यक', answered: 'उत्तर दिले', closed: 'उत्तर आवश्यक नाही',
    reply: 'तुमचे उत्तर', hint: 'मागितलेली माहिती द्या. आधार क्रमांक किंवा ओटीपी लिहू नका.',
    send: 'उत्तर पाठवा', sending: 'पाठवत आहे…', error: 'उत्तर जतन झाले नाही. स्थिती तपासून पुन्हा प्रयत्न करा.',
  },
};

type Props = {
  row: HistoryCaseRow;
  onReply?: (updated: HistoryCaseRow) => void;
};

export default function InfoRequests({ row, onReply }: Props) {
  const { language } = useApp();
  const [params] = useSearchParams();
  const target = params.get('info');
  const requests = infoRequestsFor(row);
  if (!requests.length) return null;
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
      <h3 className="flex items-center gap-2 text-base font-extrabold text-[#0B2545]">
        <span className="rounded-lg bg-orange-50 p-2 text-[#C2410C]"><MessageSquare size={16} aria-hidden /></span>
        {labels[language].title} ({requests.length})
      </h3>
      {requests.map(note => (
        <Request key={note.id} note={note} row={row} onReply={onReply}
          targeted={target === note.id || target === note.replyId} />
      ))}
    </section>
  );
}

function Request({ row, note, onReply, targeted }: Props & { note: InfoRequestNote; targeted: boolean }) {
  const { language } = useApp();
  const t = labels[language];
  const card = useRef<HTMLElement>(null);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const open = row.status !== 'Resolved' && row.status !== 'Closed';
  const date = (iso: string) => new Date(iso).toLocaleString(language + '-IN', { dateStyle: 'medium', timeStyle: 'short' });

  useEffect(() => {
    if (!targeted) return;
    const frame = requestAnimationFrame(() => {
      card.current?.focus({ preventScroll: true });
      card.current?.scrollIntoView({ block: 'center' });
    });
    return () => cancelAnimationFrame(frame);
  }, [targeted]);

  return (
    <article id={'info-' + note.id} ref={card} tabIndex={-1} className={'scroll-mt-24 rounded-xl border p-3 text-sm text-slate-800 space-y-2 focus:outline-none target:border-[#C2410C] ' +
      (targeted ? 'border-[#C2410C] ring-2 ring-orange-100' : 'border-slate-200 bg-slate-50/60')}>
      <div className="flex flex-wrap items-center justify-between gap-1 text-xs">
        <strong className="text-[#0B2545]">{t.officer}</strong>
        <span role="status" className={'inline-flex items-center gap-1 rounded-md px-2 py-1 font-bold ' +
          (note.replyId ? 'bg-emerald-50 text-emerald-800' : 'bg-orange-50 text-orange-800')}>
          {note.replyId && <CheckCircle2 size={13} aria-hidden />}
          {note.replyId ? t.answered : open ? t.pending : t.closed}
        </span>
      </div>
      <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{note.message}</p>
      <time dateTime={note.requestedAt} className="block text-xs text-slate-500">{date(note.requestedAt)}</time>
      {note.replyId && note.repliedAt ? (
        <div className="border-l-2 border-emerald-700 pl-3 space-y-1">
          <strong className="text-xs text-emerald-800">{onReply ? t.reply : t.citizen}</strong>
          <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{note.reply}</p>
          <time className="text-xs text-slate-500" dateTime={note.repliedAt}>{date(note.repliedAt)}</time>
        </div>
      ) : open && onReply && (
        <form className="space-y-2 border-t border-slate-200 pt-3" onSubmit={async e => {
          e.preventDefault();
          if (busy || !draft.trim()) return;
          setBusy(true);
          setError(false);
          try {
            const updated = await sendCaseInfo(row, draft, note.id);
            if (updated) onReply(updated);
            else setError(true);
          } catch {
            setError(true);
          } finally {
            setBusy(false);
          }
        }}>
          <label className="block text-xs font-bold text-slate-700">
            {t.reply}
            <textarea required disabled={busy} maxLength={5000} rows={3} value={draft}
              onChange={e => setDraft(e.target.value)} placeholder={t.hint}
              className="mt-1 block w-full rounded-xl border border-slate-300 bg-white p-3 text-sm font-normal placeholder:text-slate-500 focus:ring-2 focus:ring-[#0B2545]" />
          </label>
          {error && <p role="alert" className="text-xs text-red-800">{t.error}</p>}
          <button disabled={busy || !draft.trim()} className="inline-flex items-center gap-2 min-h-11 rounded-xl bg-[#0B2545] px-5 font-semibold text-white hover:bg-[#C2410C] disabled:opacity-50 cursor-pointer">
            <Send size={15} aria-hidden />{busy ? t.sending : t.send}
          </button>
        </form>
      )}
    </article>
  );
}
