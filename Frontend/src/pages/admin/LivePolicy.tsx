import { useEffect, useState } from 'react';
import { api } from '../../services/api';
import { loadDirectory } from '../../services/dataRepo';

type Lab = {
  version: string;
  badMasters: string[];
  open: { id: string; dutyDesk?: string; submittedAt: string; departmentId: string; assignee: string | null; dueAt: string; escalationLevel: number } | null;
  demos: { taluka: string; department: string; dueAt: string; review: boolean;
    questions: { prompt: string }[]; evidence: string; hours: number[] }[];
  log: { version: string; activatedAt: string; affected: number }[];
};

export default function LivePolicy({ refresh }: { refresh: () => void }) {
  const [lab, setLab] = useState<Lab>();
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    api<Lab>('admin/policy').then(setLab).catch(() => setMessage('Policy service unavailable.'));
  }, []);
  async function activate(version: string, bad?: string) {
    setBusy(true);
    setMessage('');
    try {
      const result = await api<{ repeated: boolean; affected: number }>('admin/policy', { version, bad });
      setMessage(result.repeated ? 'Already active. No changes.' : version + ' activated. Open reports checked: ' + result.affected);
      const next = await api<Lab>('admin/policy');
      setLab(next);
      await loadDirectory();
      refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not refresh policy.');
    } finally { setBusy(false); }
  }
  return <section className="mb-5 rounded-2xl border border-slate-200 bg-white p-5 space-y-4 text-sm">
    <div className="flex flex-wrap items-center gap-3">
      <h2 className="mr-auto font-bold text-lg text-slate-900">Live policy lab · {lab?.version ?? 'Loading'}</h2>
      {lab && ['V2','V3','V4'].map(v => <button key={v} disabled={busy || v < lab.version || +v[1] > +lab.version[1] + 1}
        className="rounded-lg bg-slate-900 text-white px-4 py-2 disabled:opacity-40" onClick={() => activate(v)}>
        {lab.version === v ? 'Repeat' : 'Activate'} {v}
      </button>)}
    </div>
    {lab?.version === 'V2' && <div className="flex flex-wrap gap-3 text-amber-900">Test invalid V3:
      {lab.badMasters.map(bad => <button className="underline" key={bad} disabled={busy}
        onClick={() => activate('V3', bad)}>{bad.replaceAll('_', ' ')}</button>)}
    </div>}
    <p role="status" className="font-semibold text-blue-900">{message}</p>
    {lab?.open && <div className="rounded-xl border border-blue-200 bg-blue-50 p-4 text-blue-950">
      <h3 className="font-bold">Open C001 · Nanded · {lab.open.id}</h3>
      <p>Submitted {new Date(lab.open.submittedAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} IST
        {' · '}{lab.open.departmentId} · {lab.open.assignee ?? (lab.open.dutyDesk + ' duty desk (unassigned)')} · Level {lab.open.escalationLevel}</p>
      <p>Current deadline {new Date(lab.open.dueAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} IST</p>
    </div>}
    <p className="text-slate-600">Same pothole report · C001 · submitted 29 Dec 2026 · mock routing only</p>
    <div className="grid gap-3 md:grid-cols-2">{lab?.demos.map(d => <article key={d.taluka} className="rounded-xl bg-slate-50 p-4 space-y-1">
      <h3 className="font-bold">{d.taluka} · {d.department}</h3>
      <p>Due {d.dueAt.slice(0, 10)} · {d.review ? 'Human review required' : 'Routine safeguards'}</p>
      <p>Questions: {d.questions.map(q => q.prompt).join(' · ') || 'Original intake'}</p>
      <p>Evidence: {d.evidence.replaceAll('_', ' ')} · Escalation: {d.hours.join(' / ')} hours</p>
    </article>)}</div>
    <details><summary className="cursor-pointer font-semibold">Activation log</summary>
      {lab?.log.map(l => <p key={l.version}>{l.version} · {new Date(l.activatedAt).toLocaleString()} · {l.affected} open cases</p>)}
      <p>V1 · Original rules</p>
    </details>
  </section>;
}
