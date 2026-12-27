import { useState } from 'react';
import { Check, Loader2, Star, Users } from 'lucide-react';
import SidePanel from './SidePanel';
import { ScoreBars } from './SkillProofParts';
import { SearchableSelect } from './SearchableSelect';
import { supabase, toLocalDateString } from '../../lib/supabase';
import { fetchSecondChancePool, fetchSentInvites, inviteFromPool, type PoolCandidate } from '../lib/talent';

type Job = { id: string; code: string; title: string };

/** A small card on All Profiles. The pool opens in a side panel, where employers invite people to apply. */
export default function SecondChancePoolCard() {
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<{ loading: boolean; error: string; people: PoolCandidate[]; jobs: Job[] }>({ loading: false, error: '', people: [], jobs: [] });
  const [sent, setSent] = useState<{ poolId: string; jobId: string }[]>([]);
  const [jobId, setJobId] = useState('');
  const [busy, setBusy] = useState('');
  const [message, setMessage] = useState<{ error: boolean; text: string } | null>(null);

  const load = async () => {
    setOpen(true);
    setMessage(null);
    setState((s) => ({ ...s, loading: true, error: '' }));
    try {
      const [people, jobs, invites] = await Promise.all([
        fetchSecondChancePool(),
        // Open jobs this person may invite to: a client sees only their own.
        supabase
          ? supabase.from('jobs').select('id, job_code, title').eq('status', 'Active').gte('ends_on', toLocalDateString(new Date())).order('created_at', { ascending: false }).limit(200)
          : Promise.resolve({ data: [], error: null }),
        fetchSentInvites(),
      ]);
      const list = ((jobs as any).data ?? []).map((j: any) => ({ id: j.id, code: j.job_code, title: j.title }));
      setState({ loading: false, error: '', people, jobs: list });
      setSent(invites);
      if (!list.some((j: Job) => j.id === jobId)) setJobId(list[0]?.id ?? '');
    } catch (err) {
      setState({ loading: false, error: (err as Error).message, people: [], jobs: [] });
    }
  };

  const invite = async (person: PoolCandidate) => {
    setBusy(person.poolId);
    setMessage(null);
    try {
      await inviteFromPool(person.poolId, jobId);
      setSent((all) => [...all, { poolId: person.poolId, jobId }]);
      const job = state.jobs.find((j) => j.id === jobId);
      setMessage({ error: false, text: `Invite sent. The candidate sees it on their dashboard and can apply for ${job?.title ?? 'the job'}.` });
    } catch (err) {
      setMessage({ error: true, text: (err as Error).message });
    } finally {
      setBusy('');
    }
  };

  return (
    <>
      <section className="@container bg-white rounded-2xl border border-border/50 shadow-sm p-4">
        <div className="flex flex-col @md:flex-row @md:items-center justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <span className="w-9 h-9 shrink-0 rounded-xl bg-brand/10 text-brand-strong flex items-center justify-center" aria-hidden="true">
              <Users className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-slate-900">Second Chance Pool</h3>
              <p className="text-xs text-slate-900 mt-0.5">Candidates who scored well elsewhere and want a new chance. Invite them to apply for your jobs.</p>
            </div>
          </div>
          <button
            type="button"
            aria-haspopup="dialog"
            onClick={load}
            className="min-h-7 py-1 px-3 text-xs inline-flex items-center justify-center gap-2 bg-blue-50 hover:bg-blue-100 text-brand-strong rounded-xl font-bold transition-colors shrink-0 self-start @md:self-center"
          >
            <Users className="w-3.5 h-3.5" aria-hidden="true" />
            See Pool
          </button>
        </div>
      </section>

      <SidePanel open={open} onOpenChange={setOpen} title="Second Chance Pool" icon={Users}>
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {state.loading ? (
            <p role="status" className="flex items-center gap-2 text-sm text-slate-900">
              <Loader2 className="w-4 h-4 animate-spin text-brand-strong" aria-hidden="true" /> Loading...
            </p>
          ) : state.error ? (
            <div role="alert" className="text-sm text-red-700 bg-red-50 border border-red-100 rounded-xl p-3">
              {state.error}{' '}
              <button type="button" onClick={load} className="font-bold underline">Try Again</button>
            </div>
          ) : (
            <>
              <p className="text-sm text-slate-900">
                Everyone here scored 3.5 of 5 or more in our interviews and chose to be shown. Names and contact details stay hidden until they apply.
              </p>
              {state.jobs.length > 0 ? (
                <div className="space-y-1">
                  <p className="text-xs font-bold text-slate-900">Invite to this job</p>
                  <SearchableSelect
                    value={jobId}
                    onChange={setJobId}
                    options={state.jobs.map((j) => ({ value: j.id, label: `${j.title} (${j.code})` }))}
                    placeholder="Choose a job"
                  />
                </div>
              ) : (
                <p className="text-sm text-slate-900 rounded-xl bg-slate-50 border border-slate-200/70 p-3">You have no open jobs. Post a job to invite people from the pool.</p>
              )}
              {message && (
                <p role={message.error ? 'alert' : 'status'} className={message.error ? 'text-sm text-red-700' : 'text-sm font-bold text-emerald-700'}>{message.text}</p>
              )}
              {state.people.length === 0 ? (
                <p className="text-sm text-slate-900 rounded-xl bg-slate-50 border border-slate-200/70 p-4">Nobody is in the pool yet. Candidates join from their dashboard.</p>
              ) : (
                <ul className="space-y-3">
                  {state.people.map((p) => {
                    const done = sent.some((x) => x.poolId === p.poolId && x.jobId === jobId);
                    return (
                      <li key={p.poolId} className="rounded-2xl border border-slate-200/70 p-4 space-y-3">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="font-bold text-slate-800 truncate">{p.designation}</p>
                            <p className="text-sm text-slate-900">{[p.experience && `${p.experience} experience`, p.primarySkill].filter(Boolean).join(', ')}</p>
                          </div>
                          <span className="shrink-0 inline-flex items-center gap-1 text-sm font-bold text-slate-800">
                            <Star className="w-4 h-4 fill-amber-400 text-amber-400" aria-hidden="true" />
                            {p.rating}
                            <span className="font-normal text-slate-900">/ 5, {p.interviews} {p.interviews === 1 ? 'interview' : 'interviews'}</span>
                          </span>
                        </div>
                        <ScoreBars skills={p.skills} limit={4} />
                        <button
                          type="button"
                          disabled={!jobId || done || busy === p.poolId}
                          onClick={() => invite(p)}
                          className="min-h-7 py-1 px-3 text-xs inline-flex items-center justify-center gap-1.5 rounded-xl font-bold bg-brand text-white hover:bg-brand/90 transition-colors disabled:opacity-60"
                        >
                          {done ? <Check className="w-3.5 h-3.5" aria-hidden="true" /> : busy === p.poolId ? <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" /> : null}
                          {done ? 'Invited' : 'Invite to Apply'}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </>
          )}
        </div>
      </SidePanel>
    </>
  );
}
