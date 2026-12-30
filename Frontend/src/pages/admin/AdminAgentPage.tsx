import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUp, Bot, CheckCircle2, ChevronRight, LoaderCircle, Search, Webhook } from 'lucide-react';
import AdminLayout from '../../components/layout/AdminLayout';
import { RequireRole } from '../../components/shared';
import { api } from '../../services/api';
import { getDepartmentById, getHistoryCases, loadWorkspace } from '../../services/dataRepo';

type Reply = {
  message: string;
  record?: { id: string; status: string; departmentId: string; assignee: string | null; routingLocked: boolean; escalationHold: string | null };
  receipt?: { action: string; delivery: string };
  refresh?: boolean;
  suggestion?: string;
};
type Turn = Reply & { id: string; prompt: string; ticket: string; error?: boolean };

const examples = ['Status', 'Auto-assign', 'Start work', 'Notify citizen', 'Trigger webhook'];
const deliveryLabels: Record<string, string> = {
  mock: 'Mock webhook acknowledged', delivered: 'Webhook delivered', disabled: 'Webhook off',
  failed: 'Webhook failed', mock_pending: 'Mock webhook queued', pending: 'Webhook queued',
  mock_sending: 'Mock webhook sending', sending: 'Webhook sending',
};

export default function AdminAgentPage() {
  const [ticket, setTicket] = useState('');
  const [search, setSearch] = useState('');
  const [draft, setDraft] = useState('');
  const [turns, setTurns] = useState<Turn[]>([]);
  const [busy, setBusy] = useState(false);
  const [warning, setWarning] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const log = useRef<HTMLDivElement>(null);
  const controller = useRef(new AbortController());
  useEffect(() => {
    const current = new AbortController();
    controller.current = current;
    return () => current.abort();
  }, []);
  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [turns, busy]);

  const cases = getHistoryCases();
  const current = cases.find(row => row.grievance_id === ticket);
  const filtered = cases.filter(row => [row.grievance_id, row.subcategory, row.department_id, row.broad_location_locality]
    .join(' ').toLowerCase().includes(search.trim().toLowerCase()));

  async function run(prompt: string) {
    if (!prompt.trim() || busy) return;
    const target = ticket || prompt.match(/\bGRV\d{2}[A-Z0-9]{5,32}\b/i)?.[0].toUpperCase();
    if (!target) { setWarning('Select a case or include its ticket ID in the command.'); return; }
    const id = crypto.randomUUID();
    const signal = controller.current.signal;
    setBusy(true);
    setWarning('');
    setTicket(target);
    setDraft('');
    setTurns(previous => [...previous, { id, prompt, ticket: target, message: '' }]);
    try {
      const reply = await api<Reply>('admin/agent', { ticket: target, requestId: id, message: prompt });
      if (signal.aborted) return;
      setTurns(previous => previous.map(turn => turn.id === id ? { ...turn, ...reply } : turn));
      if (reply.refresh) {
        await loadWorkspace('officer/workspace', signal).catch(() => setWarning('Could not refresh the case list. Reload before continuing.'));
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Check case status before retrying.';
      setTurns(previous => previous.map(turn => turn.id === id ? { ...turn, message, error: true } : turn));
    } finally {
      setBusy(false);
    }
  }

  return <RequireRole allowedRoles={['admin']}>
    <AdminLayout title="Action agent" subtitle="Assign cases, update progress and trigger workflows from the admin desk."
      actions={<Link to="/admin/audit" className="text-sm font-bold text-[#0B4678] hover:underline">View audit log →</Link>}>
      <div className="grid gap-4 xl:grid-cols-[290px_minmax(0,1fr)]">
        <section className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
          <div className="p-4 border-b border-slate-100">
            <div className="flex justify-between text-sm font-bold text-[#0B2545] mb-3">Cases <span className="text-slate-500">{filtered.length}</span></div>
            <label className="flex items-center gap-2 rounded-lg border border-slate-300 px-3 focus-within:ring-2 focus-within:ring-blue-600">
              <Search size={16} className="text-slate-500 shrink-0"/>
              <input type="search" aria-label="Find a case" placeholder="Ticket, subject or locality" value={search}
                onChange={e => setSearch(e.target.value)} className="min-w-0 w-full text-sm py-2.5 outline-none"/>
            </label>
          </div>
          <div className="overflow-y-auto max-h-36 xl:max-h-[55vh] divide-y divide-slate-100">
            {filtered.map(row => <button key={row.grievance_id} disabled={busy} aria-pressed={ticket === row.grievance_id}
              onClick={() => { setTicket(row.grievance_id); setDraft(''); setWarning(''); input.current?.focus(); }}
              className="block w-full text-left p-4 border-l-[3px] border-transparent hover:bg-slate-50 aria-pressed:bg-blue-50 aria-pressed:border-blue-700 cursor-pointer">
              <span className="flex items-center justify-between text-xs font-bold text-[#0B4678]">{row.grievance_id}<ChevronRight size={14}/></span>
              <span className="block truncate font-semibold text-sm mt-1">{row.subcategory || row.category}</span>
              <span className="block text-xs text-slate-600 mt-1">{row.department_id} · {row.status}</span>
            </button>)}
            {!filtered.length && <p className="p-4 text-sm text-slate-500">No matching cases.</p>}
          </div>
        </section>
        <section className="min-w-0 flex flex-col rounded-2xl border border-slate-200 bg-white overflow-hidden">
          <div className="flex gap-3 items-center bg-[#0B2545] text-white p-4">
            <Bot size={23} className="shrink-0 text-orange-300"/>
            <div className="flex-1 min-w-0">
              <h2 className="font-bold text-sm">{ticket || 'Case assistant'}</h2>
              <p className="text-xs text-blue-100 truncate mt-0.5">{current ? current.subcategory + ' · ' + current.status : 'Local Qwen 3.5 · 2B'}</p>
            </div>
            {ticket && <button disabled={busy} onClick={() => { setTicket(''); setDraft(''); }} className="text-xs font-semibold underline">Clear selection</button>}
          </div>
          <div ref={log} role="log" aria-label="Agent conversation" className="flex-1 min-h-64 h-[40vh] basis-[40vh] overflow-y-auto p-4 sm:p-6 space-y-5 bg-slate-50/70">
            {!turns.length && <div className="max-w-lg text-sm leading-6 text-slate-600">
              <h3 className="font-bold text-lg text-[#0B2545] mb-2">What needs attention?</h3>
              <p>Select a case or type its ticket ID. Use <b>Auto-assign</b> for the responsible department, or type <b>Assign to Water Supply</b> to transfer it.</p>
              <p className="mt-3">To ask for details, type <b>Ask: Which street is affected?</b> To record a resolution, type <b>Resolve:</b> followed by the work completed.</p>
            </div>}
            {turns.map(turn => <div key={turn.id} className="space-y-3 text-sm">
              <div className="ml-auto w-fit max-w-[90%] bg-[#123D69] text-white rounded-2xl rounded-br-sm px-4 py-3 break-words">
                <p className="text-[11px] font-bold text-blue-200 mb-1">{turn.ticket}</p>{turn.prompt}
              </div>
              <div className="w-fit max-w-[95%] bg-white border border-slate-200 rounded-2xl rounded-bl-sm p-4 shadow-sm">
                {!turn.message ? <LoaderCircle className="animate-spin" aria-label="Checking case" size={18}/> :
                  <p className={turn.error ? 'text-red-800' : 'text-[#0B2545] font-semibold'}>{turn.message}</p>}
                {turn.record && <div className="mt-2 text-slate-700 space-y-1">
                  <p>{turn.record.status.replaceAll('_', ' ')} · {getDepartmentById(turn.record.departmentId)?.department_name ?? turn.record.departmentId}</p>
                  <p>Owner: {turn.record.assignee ?? 'Not assigned'}</p>
                  {(turn.record.routingLocked || turn.record.escalationHold) && <p className="text-amber-800">Administrative review required</p>}
                </div>}
                {turn.receipt && <div className="flex flex-wrap gap-3 mt-3 border-t border-slate-100 pt-2 text-xs">
                  <span className="flex items-center gap-1 text-emerald-800"><CheckCircle2 size={14}/>{turn.receipt.action.replaceAll('_', ' ')}</span>
                  <span className="flex items-center gap-1"><Webhook size={14}/>{deliveryLabels[turn.receipt.delivery] ?? turn.receipt.delivery}</span>
                </div>}
                {turn.suggestion && <button disabled={busy || ticket !== turn.ticket} onClick={() => void run(turn.suggestion!)}
                  className="mt-3 rounded-lg bg-[#0B2545] text-white px-3 py-2 disabled:opacity-50">Run: {turn.suggestion}</button>}
              </div>
            </div>)}
          </div>
          <div className="p-4 border-t border-slate-200 space-y-3">
            <div className="flex flex-wrap gap-1.5">
              {examples.map(example => <button key={example} disabled={busy} onClick={() => { setDraft(example); input.current?.focus(); }}
                className="rounded-full px-3 py-1.5 border border-blue-200 text-xs font-semibold text-[#124574] hover:bg-blue-50 cursor-pointer">{example}</button>)}
            </div>
            <form onSubmit={event => { event.preventDefault(); void run(draft); }}
              className="flex items-center gap-2 rounded-xl border border-slate-300 pl-3 pr-1.5 py-1.5 focus-within:ring-2 focus-within:ring-blue-600">
              <input ref={input} aria-label="Command" className="min-w-0 flex-1 outline-none text-sm" value={draft} maxLength={500}
                onChange={e => setDraft(e.target.value)} placeholder={ticket ? 'Enter a command for ' + ticket : 'Select a case or enter a ticket ID and command'}/>
              <button aria-label="Send command" disabled={busy || !draft.trim()} className="rounded-lg bg-[#0B2545] text-white p-2.5 disabled:opacity-40 cursor-pointer"><ArrowUp size={18}/></button>
            </form>
            {warning && <p role="alert" className="text-sm text-red-800">{warning}</p>}
            <p className="text-xs text-slate-600">Exact commands run immediately. Review AI suggestions before running them.</p>
          </div>
        </section>
      </div>
    </AdminLayout>
  </RequireRole>;
}
