import type { PolicyQuestion } from '../../types/domain';

export type PolicyAnswers = Record<string, string | boolean | number>;

export default function PolicyQuestions({ questions, answers, onChange }: {
  questions: PolicyQuestion[];
  answers: PolicyAnswers;
  onChange: (answers: PolicyAnswers) => void;
}) {
  if (!questions.length) return null;
  const style = 'mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal';
  return <fieldset className="grid gap-3 text-sm text-slate-900">
    <legend className="mb-2 font-semibold">Required information</legend>
    {questions.map(({ field_id: id, prompt, type, constraint }) => {
      const [min, max] = constraint.split('..');
      const choices = type === 'boolean' ? ['true', 'false'] : constraint.split('|');
      const update = (raw: string) => {
        const next = { ...answers };
        if (!raw) delete next[id];
        else next[id] = type === 'integer' ? Number(raw) : type === 'boolean' ? raw === 'true' : raw;
        onChange(next);
      };
      return <label key={id} className="font-medium">{prompt}
        {type === 'integer' && ' (' + min + '–' + max + ')'}
        {type === 'enum' || type === 'boolean'
          ? <select className={style} value={String(answers[id] ?? '')} onChange={e => update(e.target.value)}>
              <option value="">Choose an answer</option>
              {choices.map(c => <option key={c} value={c}>{c === 'true' ? 'Yes' : c === 'false' ? 'No' : c}</option>)}
            </select>
          : <input className={style} type={type === 'integer' ? 'number' : 'text'} maxLength={300}
              min={min} max={max} value={String(answers[id] ?? '')} onChange={e => update(e.target.value)} />}
      </label>;
    })}
  </fieldset>;
}
