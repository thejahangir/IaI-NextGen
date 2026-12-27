import { useEffect, useState } from 'react';
import { CheckCircle2, HeartHandshake, Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { supabase } from '../../lib/supabase';

/** Days after joining when the client is asked how a hire is doing. */
export const HIRE_CHECK_DAYS = 90;

const OUTCOMES = [
  { value: 'doing_well', label: 'Doing Well', className: 'bg-emerald-50 text-emerald-700 border-emerald-100 hover:bg-emerald-100' },
  { value: 'okay', label: 'Okay', className: 'bg-slate-50 text-slate-900 border-slate-200 hover:bg-slate-100' },
  { value: 'not_working', label: 'Not Working Out', className: 'bg-rose-50 text-rose-700 border-rose-100 hover:bg-rose-100' },
] as const;

type Hire = { id: string; name: string; jobCode: string; hiredAt: string };

/**
 * "Did the hire work out?" on the client dashboard: hires from 90 days ago or more that nobody has rated yet.
 * Shows nothing when there are none, or before supabase/unique_features.sql runs.
 */
export default function HireCheckCard() {
  const [hires, setHires] = useState<Hire[]>([]);
  const [saving, setSaving] = useState('');
  const [error, setError] = useState('');
  const [thanks, setThanks] = useState(0);

  useEffect(() => {
    if (!supabase) return;
    const cutoff = new Date(Date.now() - HIRE_CHECK_DAYS * 86_400_000).toISOString();
    Promise.all([
      supabase.from('candidates').select('id, full_name, job_code, hired_at').eq('status', 'hired').lte('hired_at', cutoff).order('hired_at').limit(50),
      supabase.from('hire_checks').select('candidate_id'),
    ]).then(([c, h]) => {
      if (c.error || h.error) return;
      const done = new Set((h.data ?? []).map((r: any) => r.candidate_id));
      setHires((c.data ?? []).filter((r: any) => !done.has(r.id)).map((r: any) => ({ id: r.id, name: r.full_name, jobCode: r.job_code ?? '', hiredAt: r.hired_at })));
    });
  }, []);

  const answer = async (hire: Hire, outcome: string) => {
    if (!supabase) return;
    setSaving(hire.id);
    setError('');
    const { error: failed } = await supabase.from('hire_checks').upsert({ candidate_id: hire.id, outcome }, { onConflict: 'candidate_id' });
    setSaving('');
    if (failed) {
      setError('Your answer could not be saved. Check your connection and try again.');
      return;
    }
    setHires((all) => all.filter((h) => h.id !== hire.id));
    setThanks((n) => n + 1);
  };

  if (hires.length === 0 && thanks === 0) return null;

  return (
    <section aria-labelledby="hire-check" className="bg-white rounded-2xl border border-border/50 shadow-sm p-5">
      <h2 id="hire-check" className="text-base font-bold text-slate-900 flex items-center gap-2">
        <HeartHandshake className="w-5 h-5 text-brand-strong" aria-hidden="true" />
        How are your hires doing?
      </h2>
      <p className="mt-1 text-sm text-slate-900">
        One tap for each person who joined {HIRE_CHECK_DAYS} or more days ago. It helps us check that our interview scores pick the right people.
      </p>
      {hires.length > 0 ? (
        <ul className="mt-4 divide-y divide-slate-100">
          {hires.slice(0, 5).map((h) => (
            <li key={h.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <span className="min-w-0 text-sm">
                <span className="block font-bold text-slate-800 truncate">{h.name}</span>
                <span className="block text-slate-900">
                  {h.jobCode ? `${h.jobCode}, ` : ''}hired {new Date(h.hiredAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                </span>
              </span>
              <span className="flex flex-wrap gap-2" role="group" aria-label={`How is ${h.name} doing?`}>
                {saving === h.id ? (
                  <Loader2 className="w-4 h-4 animate-spin text-brand-strong" aria-label="Saving" />
                ) : (
                  OUTCOMES.map((o) => (
                    <button
                      key={o.value}
                      type="button"
                      onClick={() => answer(h, o.value)}
                      className={cn('min-h-7 py-1 px-3 text-xs rounded-xl font-bold border transition-colors', o.className)}
                    >
                      {o.label}
                    </button>
                  ))
                )}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p role="status" className="mt-3 text-sm font-bold text-emerald-700 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" aria-hidden="true" /> Thank you. All your hires are rated.
        </p>
      )}
      {error && <p role="alert" className="mt-2 text-sm text-red-700">{error}</p>}
    </section>
  );
}
