import type { PolicyQuestion } from '../../types/domain';

export type PolicyAnswers = Record<string, string | boolean | number>;

export default function PolicyQuestions({
  questions,
  answers,
  onChange,
  heading = 'Additional Information',
}: {
  questions: PolicyQuestion[];
  answers: PolicyAnswers;
  onChange: (answers: PolicyAnswers) => void;
  heading?: string;
}) {
  if (!questions.length) return null;
  const fieldStyle =
    'mt-1.5 w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3.5 text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:border-[#0B2545] focus:ring-4 focus:ring-[#0B2545]/10 focus:outline-none transition-colors';
  return (
    <fieldset className="space-y-3 text-sm text-slate-900">
      <legend className="text-sm font-bold text-[#0B2545] mb-2">{heading}</legend>
      {questions.map(({ field_id: id, prompt, type, constraint }) => {
        const [min, max] = constraint.split('..');
        const choices = type === 'boolean' ? ['true', 'false'] : constraint.split('|');
        const update = (raw: string) => {
          const next = { ...answers };
          if (!raw) delete next[id];
          else next[id] = type === 'integer' ? Number(raw) : type === 'boolean' ? raw === 'true' : raw;
          onChange(next);
        };
        return (
          <label key={id} className="block text-xs sm:text-sm font-semibold text-[#0B2545]">
            {prompt}
            {type === 'integer' && (
              <span className="font-normal text-slate-500">{' (' + min + '–' + max + ')'}</span>
            )}
            {type === 'enum' || type === 'boolean' ? (
              <select
                className={fieldStyle}
                value={String(answers[id] ?? '')}
                onChange={(e) => update(e.target.value)}
              >
                <option value="">Choose an answer</option>
                {choices.map((c) => (
                  <option key={c} value={c}>
                    {c === 'true' ? 'Yes' : c === 'false' ? 'No' : c}
                  </option>
                ))}
              </select>
            ) : (
              <input
                className={fieldStyle}
                type={type === 'integer' ? 'number' : 'text'}
                maxLength={300}
                min={min}
                max={max}
                value={String(answers[id] ?? '')}
                onChange={(e) => update(e.target.value)}
              />
            )}
          </label>
        );
      })}
    </fieldset>
  );
}
