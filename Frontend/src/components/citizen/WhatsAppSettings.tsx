import { useEffect, useState } from 'react';
import { Send } from 'lucide-react';
import { api } from '../../services/api';

type Connection = { enabled: boolean; linked: boolean; updates: boolean; url?: string; expiresAt?: string };
const path = 'citizen/whatsapp';

export default function WhatsAppSettings() {
  const [connection, setConnection] = useState<Connection>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    const refresh = () => api<Connection>(path).then(data => {
      const now = Date.now();
      if (active) setConnection(current => data.linked || !current?.url || Date.parse(current.expiresAt ?? '') <= now ? data : current);
    }).catch(() => { if (active) setError('Could not check WhatsApp.'); });
    void refresh();
    const timer = connection?.url ? window.setInterval(refresh, 5000) : undefined;
    window.addEventListener('focus', refresh);
    return () => { active = false; window.clearInterval(timer); window.removeEventListener('focus', refresh); };
  }, [connection?.url]);
  async function change(method: 'POST' | 'DELETE') {
    setBusy(true);
    setError('');
    try { setConnection(await api<Connection>(path, undefined, method)); }
    catch (e) { setError(e instanceof Error ? e.message : 'Connection failed.'); }
    finally { setBusy(false); }
  }
  if (!connection?.enabled) return error ? <p role="alert">{error}</p> : null;
  const ready = !!connection.url;
  const messages = connection.updates ? 'sign-in codes and grievance updates' : 'sign-in codes';
  return <section className="bg-white rounded-2xl border border-slate-200 p-6 space-y-3 text-sm">
    <h3 className="font-bold text-[#0B2545] flex items-center gap-2"><Send size={17}/> WhatsApp notifications</h3>
    <p className="text-slate-600" role={connection.linked ? 'status' : undefined}>{connection.linked
      ? 'WhatsApp connected successfully. You have opted in to receive ' + messages + ' in your private chat.'
      : 'Receive ' + messages + ' in your private chat. Never share the link or your codes.'}</p>
    {ready && <p><a className="text-blue-800 font-semibold underline" href={connection.url} rel="noreferrer" target="_blank">
      Open WhatsApp and send the prefilled message</a> · Link expires in one hour.</p>}
    <button disabled={busy} onClick={() => void change(connection.linked || ready ? 'DELETE' : 'POST')}
      className="rounded-lg border border-slate-300 px-4 py-2 text-[#0B2545] font-semibold hover:bg-slate-50">
      {busy ? 'Updating…' : connection.linked ? 'Disconnect WhatsApp' : ready ? 'Cancel link' : 'Connect WhatsApp'}
    </button>
    {error && <p role="alert" className="text-red-700">{error}</p>}
  </section>;
}
