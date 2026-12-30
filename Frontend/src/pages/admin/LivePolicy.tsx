import { useCallback, useEffect, useState } from 'react';
import { api } from '../../services/api';
import { applyPolicyDirectory, type PolicyDirectory } from '../../services/dataRepo';

type Lab = {
  version: string;
  badMasters: string[];
  open: { id: string; dutyDesk?: string; submittedAt: string; departmentId: string; assignee: string | null; dueAt: string; escalationLevel: number } | null;
  demos: { taluka: string; department: string; dueAt: string; review: boolean;
    questions: { prompt: string }[]; evidence: string; hours: number[] }[];
  log: { id: number; version: string; activatedAt: string; affected: number }[];
  counts: { categories: number; departments: number; rules: number; fields: number };
  directory: PolicyDirectory;
};

export default function LivePolicy({ refresh }: { refresh: (resetPage: boolean) => void }) {
  const [lab, setLab] = useState<Lab>();
  const [message, setMessage] = useState('');
  const [pending, setPending] = useState<string>();
  const [needsReload, setNeedsReload] = useState(false);
  const load = useCallback(async (resetPage: boolean) => {
    const next = await api<Lab>('admin/policy');
    applyPolicyDirectory(next.directory);
    setLab(next);
    refresh(resetPage);
    setNeedsReload(false);
  }, [refresh]);
  useEffect(() => {
    load(false).catch(() => {
      setMessage('Policy service unavailable.');
      setNeedsReload(true);
    });
  }, [load]);

  async function activate(version: string, bad?: string) {
    setPending(bad ?? version);
    setMessage(bad ? 'Validating the V3 test master…' : `Activating ${version}…`);
    try {
      const result = await api<{ repeated: boolean; affected: number }>('admin/policy', { version, bad });
      setMessage(result.repeated ? 'Already active. No changes.' : version + ' activated. Open reports checked: ' + result.affected);
      await load(!result.repeated).catch(() => {
        setMessage(`The ${version} activation was saved, but the display could not refresh.`);
        setNeedsReload(true);
      });
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not refresh policy.');
    } finally { setPending(undefined); }
  }
  return <section aria-busy={!!pending} className="mb-5 rounded-2xl border border-slate-200 bg-white p-5 space-y-4 text-sm">
    <div className="flex flex-wrap items-center gap-3">
      <h2 className="mr-auto font-bold text-lg text-slate-900">Live policy lab {lab && `· ${lab.version} active`}</h2>
      {lab && ['V2', 'V3', 'V4'].map(v => <button key={v} type="button" disabled={!!pending || needsReload}
        className={lab.version === v
          ? 'rounded-lg border border-slate-300 bg-slate-100 px-4 py-2 disabled:opacity-40'
          : 'rounded-lg bg-slate-900 text-white px-4 py-2 disabled:opacity-40'} onClick={() => activate(v)}>
        {pending === v ? `Activating ${v}…` : lab.version === v ? `Recheck ${v}` : `Activate ${v}`}
      </button>)}
    </div>
    {lab && <p className="text-slate-600">{lab.counts.categories} categories · {lab.counts.departments} departments · {lab.counts.rules} local rules · {lab.counts.fields} intake fields</p>}
    {lab?.version === 'V2' && <div className="flex flex-wrap gap-3 text-amber-900">Test invalid V3:
      {lab.badMasters.map(bad => <button type="button" className="underline" key={bad} disabled={!!pending || needsReload}
        onClick={() => activate('V3', bad)}>{bad.replaceAll('_', ' ')}</button>)}
    </div>}
    <p role="status" className="font-semibold text-blue-900">{message}</p>
    {needsReload && <button type="button" className="underline" disabled={!!pending} onClick={async () => {
      setPending('reload');
      try { await load(false); setMessage('Policy display refreshed.'); }
      catch { setMessage('Policy service unavailable.'); }
      finally { setPending(undefined); }
    }}>Reload active policy</button>}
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
      {lab?.log.map(l => <p key={l.id}>{l.version} · {new Date(l.activatedAt).toLocaleString()} · {l.affected} open cases</p>)}
      <p>V1 · Original rules</p>
    </details>
  </section>;
}
