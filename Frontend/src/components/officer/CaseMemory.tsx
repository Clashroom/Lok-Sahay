import { useEffect, useState } from 'react';
import { api } from '../../services/api';
import { EvidenceCard } from '../shared';

interface Match {
  grievance_id: string;
  source: 'Portal' | 'Archive' | 'Demo';
  complaint: string;
  taluka: string;
  locality: string;
  status: string;
  resolution: string;
  solved: boolean;
  date: string;
  similarity_score: number;
}

export default function CaseMemory({ id }: { id: string }) {
  const [matches, setMatches] = useState<Match[]>([]);
  const [message, setMessage] = useState('Finding similar cases…');
  const [limit, setLimit] = useState(4);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    api<{ matches: Match[]; restricted?: boolean }>('officer/memory?id=' + encodeURIComponent(id))
      .then(data => {
        if (!active) return;
        setMatches(data.matches);
        setMessage(data.restricted ? 'Lookup disabled for protected cases.'
          : data.matches.length ? '' : 'No similar cases found.');
      })
      .catch(() => { if (active) setMessage('Similar cases unavailable.'); });
    return () => { active = false; };
  }, [id, retry]);

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
      <h2 className="text-base font-extrabold text-[#0B2545]">
        Memory Agent · Similar cases {matches.length > 0 && '(' + matches.length + ')'}
      </h2>
      <p role="status" className="text-sm text-slate-600">
        {message || 'Earlier reports in this category, with recorded solutions first. Demo examples are synthetic.'}
      </p>
      {message === 'Similar cases unavailable.' && (
        <button className="text-sm font-semibold underline" onClick={() => {
          setMessage('Finding similar cases…');
          setRetry(value => value + 1);
        }}>Retry</button>
      )}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {matches.slice(0, limit).map(match => (
          <EvidenceCard key={match.grievance_id} caseId={match.grievance_id}
            title={match.complaint} category={match.source + ' · ' + match.date}
            location={match.locality + ', ' + match.taluka} status={match.status}
            similarityScore={match.similarity_score} className="break-words min-w-0"
            summary={match.solved ? 'Previous solution: ' + match.resolution
              : match.resolution ? 'Work recorded: ' + match.resolution : 'No solution recorded.'}
            to={match.source === 'Portal' ? '/officer/cases/' + encodeURIComponent(match.grievance_id) : undefined} />
        ))}
      </div>
      {limit < matches.length && (
        <button className="text-sm font-bold text-[#0B2545] underline" onClick={() => setLimit(n => n + 8)}>
          Show more ({matches.length - limit} remaining)
        </button>
      )}
    </section>
  );
}
