import { useCallback, useEffect, useRef, useState } from 'react';
import { Bell, CheckCheck, ChevronRight, X } from 'lucide-react';
import { api } from '../../services/api';
import type { UserSession } from '../../types/domain';
import { ENABLE_BACKEND_API } from '../../config/siteConfig';
import { useApp } from '../../context/AppContext';
import { notificationText } from './notificationText';

type Notice = {
  id: string;
  action: string;
  grievanceId: string | null;
  callbackId?: string | null;
  createdAt: string;
  read: boolean;
  delivery?: string;
  attempts?: number;
};
type Inbox = {
  items: Notice[];
  unread: number;
  next: string | null;
  mode?: string;
  failed?: number;
};

export default function NotificationBell({ session }: { session: UserSession | null }) {
  if (!ENABLE_BACKEND_API || !session) return null;
  return <InboxButton key={session.user_id} session={session} />;
}

function InboxButton({ session }: { session: UserSession }) {
  const { language } = useApp();
  const t = (key: string) => notificationText(language, key);
  const dialog = useRef<HTMLDialogElement>(null);
  const generation = useRef(0);
  const [data, setData] = useState<Inbox>();
  const [cursor, setCursor] = useState('');
  const [failedOnly, setFailedOnly] = useState(false);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    const request = ++generation.current;
    try {
      const params = new URLSearchParams();
      if (cursor) params.set('before', cursor);
      if (failedOnly) params.set('failed', '1');
      const result = await api<Inbox>('notifications?' + params);
      if (request === generation.current) {
        setData(result);
        setError(false);
      }
    } catch {
      if (request === generation.current) setError(true);
    }
  }, [cursor, failedOnly]);

  useEffect(() => {
    const initial = window.setTimeout(refresh, 0);
    const poll = () => { if (!document.hidden) void refresh(); };
    const timer = window.setInterval(poll, 20000);
    document.addEventListener('visibilitychange', poll);
    return () => {
      window.clearTimeout(initial);
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', poll);
    };
  }, [refresh]);

  async function change(action: 'read' | 'readAll' | 'retry', item?: Notice) {
    setBusy(true);
    try {
      if (action !== 'read' || !item?.read) {
        await api('notifications', { action, id: item?.id }, 'PATCH');
      }
      if (action === 'read' && item) {
        // Reload even when already on the target case so the workspace is fresh.
        const href = !item.grievanceId ? '/admin/audit?callback=' + encodeURIComponent(item.callbackId ?? '')
          : session.role === 'citizen' ? '/tracker?id=' + encodeURIComponent(item.grievanceId)
          : '/officer/cases/' + encodeURIComponent(item.grievanceId);
        window.location.assign(href);
      } else {
        await refresh();
      }
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  const unread = data?.unread ?? 0;
  const button = 'cursor-pointer rounded-lg px-2 py-1.5 text-xs font-semibold text-blue-800 hover:bg-blue-50 disabled:opacity-50';
  return (
    <>
      <button type="button" aria-haspopup="dialog" aria-label={t('title') + ': ' + unread + ' ' + t('unread')}
        onClick={() => { dialog.current?.showModal(); void refresh(); }}
        className="relative grid h-10 w-10 shrink-0 place-items-center rounded-full border border-slate-200 bg-white text-[#0B2545] hover:bg-slate-100 cursor-pointer">
        <Bell size={19} aria-hidden />
        {(unread > 0 || error || !!data?.failed) && (
          <span aria-live="polite" className="absolute -right-1 -top-1 min-w-5 rounded-full bg-[#C2410C] px-1 text-center text-[11px] font-bold leading-5 text-white">
            {error || data?.failed ? '!' : unread > 99 ? '99+' : unread}
          </span>
        )}
      </button>
      <dialog ref={dialog} aria-label={t('title')} onClick={e => { if (e.target === e.currentTarget) dialog.current?.close(); }}
        onKeyDown={e => { if (e.key === 'Escape') dialog.current?.close(); }}
        onClose={() => { setCursor(''); setFailedOnly(false); }}
        className="fixed inset-auto top-16 right-3 sm:right-6 m-0 w-[min(24rem,calc(100vw-1.5rem))] max-h-[80dvh] overflow-hidden rounded-2xl border border-slate-200 bg-white text-[#0B2545] shadow-2xl backdrop:bg-slate-950/25">
        <div className="flex max-h-[79dvh] flex-col text-sm">
          <div className="flex items-center gap-2 px-4 pt-3">
            <Bell size={18} aria-hidden />
            <h2 className="flex-1 text-base font-bold">{t('title')}</h2>
            <button type="button" aria-label={t('close')} className={button} onClick={() => dialog.current?.close()}><X size={19} /></button>
          </div>
          <div className="flex items-center justify-between px-4 py-2">
            <span className="text-xs font-medium text-slate-600">{unread} {t('unread')}</span>
            <button type="button" className={button} disabled={!unread || busy} onClick={() => change('readAll')}>
              <CheckCheck className="mr-1 inline" size={15} />{t('readAll')}
            </button>
          </div>
          {data?.mode && <div className="flex items-center justify-between bg-slate-100 px-4 py-2 text-xs">
            <span>Webhook · {t(data.mode === 'off' ? 'disabled' : data.mode)}</span>
            {(!!data.failed || failedOnly) && <button type="button" className={button}
              onClick={() => { setFailedOnly(!failedOnly); setCursor(''); }}>
              {failedOnly ? t('all') : t('failed') + ' (' + data.failed + ')'}
            </button>}
          </div>}
          {error && <div role="alert" className="p-3 text-red-800">{t('error')} <button type="button" className={button} onClick={refresh}>{t('retry')}</button></div>}
          <div key={cursor + failedOnly} className="overflow-y-auto overscroll-contain">
            {!error && !data?.items.length && <p className="p-8 text-center text-slate-500">{t(data ? 'empty' : 'loading')}</p>}
            {data?.items.map(item => (
              <div key={item.id} className={'flex items-center border-t border-slate-100 ' + (item.read ? '' : 'bg-blue-50/60')}>
                <button type="button" disabled={busy} onClick={() => change('read', item)}
                  className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 px-4 py-3 text-left hover:bg-slate-100">
                  <span className={'h-2 w-2 shrink-0 rounded-full ' + (item.read ? 'bg-slate-200' : 'bg-[#C2410C]')} />
                  <span className="flex-1">
                    <span className={'block ' + (item.read ? 'font-medium' : 'font-bold')}>{t(item.action)}</span>
                    <span className="mt-1 block text-xs text-slate-600">
                      {item.grievanceId && <span className="font-mono">{item.grievanceId} · </span>}
                      {new Date(item.createdAt).toLocaleString(language + '-IN', { dateStyle: 'medium', timeStyle: 'short' })}
                    </span>
                    {item.delivery && <span className="block text-xs text-slate-600">Webhook · {t(item.delivery)} ({item.attempts})</span>}
                  </span>
                  <ChevronRight size={16} aria-hidden />
                </button>
                {item.delivery === 'failed' && <button type="button" className={button} disabled={busy || !['live','mock'].includes(data.mode ?? '')}
                  onClick={() => change('retry', item)}>{t('retry')}</button>}
              </div>
            ))}
          </div>
          {(cursor || data?.next) && <div className="flex justify-between border-t border-slate-200 px-4 py-2">
            {cursor && <button type="button" className={button} onClick={() => setCursor('')}>{t('latest')}</button>}
            {data?.next && <button type="button" className={button} onClick={() => setCursor(data.next!)}>{t('older')}</button>}
          </div>}
        </div>
      </dialog>
    </>
  );
}
