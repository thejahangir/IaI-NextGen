import { useState } from 'react';
import { Loader2, Scale } from 'lucide-react';
import { cn } from '@/lib/utils';
import SidePanel from './SidePanel';
import { supabase } from '../../lib/supabase';
import { skillKey } from '../lib/skills';

/** Fewer scores than this say too little about how someone marks. */
const MIN_SCORES = 3;
/** A gap this big, on a 1 to 5 scale, is worth a look. */
const GAP = 0.5;

export interface FairRow {
  id: string;
  name: string;
  scores: number;
  /** Their average score. */
  given: number;
  /** What others gave for the same skills. */
  others: number;
  /** Positive: softer than others. Negative: harder. */
  gap: number;
  hires: { checked: number; doingWell: number; notWorking: number };
}

type Interview = { interviewer_id: string | null; candidate_id: string; rating: number | null; scores: any; skills: string[] | null };

/** One score for each skill in an interview. An interview about one skill uses the rating, like the candidate pages. */
function scoresOf(i: Interview): { skill: string; score: number }[] {
  const skills = Array.isArray(i.skills) ? i.skills : [];
  if (skills.length === 1 && i.rating !== null) return [{ skill: skills[0], score: Number(i.rating) }];
  const list = Array.isArray(i.scores) ? i.scores : [];
  return list.filter((s: any) => s && typeof s.skill === 'string' && Number.isFinite(Number(s.score))).map((s: any) => ({ skill: s.skill, score: Number(s.score) }));
}

/** Compares each interviewer's scores with what everyone gives for the same skills, and adds how their hires did. */
export function fairRows(interviews: Interview[], names: Map<string, string>, checks: { candidate_id: string; outcome: string }[]): FairRow[] {
  const all = interviews.flatMap((i) => (i.interviewer_id ? scoresOf(i).map((s) => ({ ...s, who: i.interviewer_id as string, key: skillKey(s.skill) })) : []));
  const bySkill = new Map<string, number[]>();
  for (const s of all) bySkill.set(s.key, [...(bySkill.get(s.key) ?? []), s.score]);
  const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

  const rows = new Map<string, FairRow>();
  const row = (id: string) => {
    if (!rows.has(id)) rows.set(id, { id, name: names.get(id) ?? 'Interviewer', scores: 0, given: 0, others: 0, gap: 0, hires: { checked: 0, doingWell: 0, notWorking: 0 } });
    return rows.get(id) as FairRow;
  };
  // This interviewer's own total and count for each skill, so they can be left out of "others".
  const own = new Map<string, { sum: number; n: number }>();
  for (const s of all) {
    const k = `${s.who}|${s.key}`;
    const o = own.get(k) ?? { sum: 0, n: 0 };
    own.set(k, { sum: o.sum + s.score, n: o.n + 1 });
  }
  const sums = new Map<string, { given: number; others: number }>();
  for (const s of all) {
    const pool = bySkill.get(s.key) ?? [];
    const mine = own.get(`${s.who}|${s.key}`) as { sum: number; n: number };
    const rest = pool.length - mine.n;
    if (rest <= 0) continue;
    const othersMean = (mean(pool) * pool.length - mine.sum) / rest;
    const r = row(s.who);
    r.scores += 1;
    const sum = sums.get(s.who) ?? { given: 0, others: 0 };
    sum.given += s.score;
    sum.others += othersMean;
    sums.set(s.who, sum);
  }
  for (const [id, sum] of sums) {
    const r = row(id);
    r.given = Math.round((sum.given / r.scores) * 10) / 10;
    r.others = Math.round((sum.others / r.scores) * 10) / 10;
    r.gap = Math.round(((sum.given - sum.others) / r.scores) * 10) / 10;
  }

  // Hires: every interviewer who scored the person shares the result.
  for (const check of checks) {
    const who = new Set(interviews.filter((i) => i.candidate_id === check.candidate_id && i.interviewer_id).map((i) => i.interviewer_id as string));
    for (const id of who) {
      const r = row(id);
      r.hires.checked += 1;
      if (check.outcome === 'doing_well') r.hires.doingWell += 1;
      if (check.outcome === 'not_working') r.hires.notWorking += 1;
    }
  }
  return [...rows.values()].sort((a, b) => Math.abs(b.gap) - Math.abs(a.gap) || b.scores - a.scores);
}

export const fairLabel = (r: FairRow) =>
  r.scores < MIN_SCORES ? { text: 'Too few scores yet', className: 'bg-slate-100 text-slate-900' }
  : r.gap <= -GAP ? { text: `Marks ${Math.abs(r.gap)} harder`, className: 'bg-red-50 text-red-700' }
  : r.gap >= GAP ? { text: `Marks ${r.gap} softer`, className: 'bg-amber-50 text-amber-800' }
  : { text: 'In line with others', className: 'bg-emerald-50 text-emerald-700' };

/** A small card on Registered Interviewers. The check opens in a side panel. */
export default function FairRatingCard({ names }: { names: Map<string, string> }) {
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<{ loading: boolean; error: string; rows: FairRow[]; checks: number }>({ loading: false, error: '', rows: [], checks: 0 });

  const load = async () => {
    setOpen(true);
    setState((s) => ({ ...s, loading: true, error: '' }));
    try {
      if (!supabase) throw new Error('offline');
      const [iv, hc] = await Promise.all([
        supabase.from('interviews').select('interviewer_id, candidate_id, rating, scores, skills').eq('status', 'completed').not('rating', 'is', null).limit(5000),
        supabase.from('hire_checks').select('candidate_id, outcome'),
      ]);
      if (iv.error) throw iv.error;
      // Before supabase/unique_features.sql runs there are no hire checks.
      const checks = hc.error ? [] : (hc.data ?? []);
      setState({ loading: false, error: '', rows: fairRows((iv.data ?? []) as Interview[], names, checks), checks: checks.length });
    } catch {
      setState({ loading: false, error: 'The scores could not be loaded. Check your connection and try again.', rows: [], checks: 0 });
    }
  };

  const judged = state.rows.filter((r) => r.scores >= MIN_SCORES);
  const outOfLine = judged.filter((r) => Math.abs(r.gap) >= GAP);

  return (
    <>
      <section className="@container bg-white rounded-2xl border border-border/50 shadow-sm p-4">
        <div className="flex flex-col @md:flex-row @md:items-center justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <span className="w-9 h-9 shrink-0 rounded-xl bg-brand/10 text-brand-strong flex items-center justify-center" aria-hidden="true">
              <Scale className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-slate-900">Fair Rating Check</h3>
              <p className="text-xs text-slate-900 mt-0.5">See who marks much harder or softer than others for the same skills, and how their hires did.</p>
            </div>
          </div>
          <button
            type="button"
            aria-haspopup="dialog"
            onClick={load}
            className="min-h-7 py-1 px-3 text-xs inline-flex items-center justify-center gap-2 bg-blue-50 hover:bg-blue-100 text-brand-strong rounded-xl font-bold transition-colors shrink-0 self-start @md:self-center"
          >
            <Scale className="w-3.5 h-3.5" aria-hidden="true" />
            Check Ratings
          </button>
        </div>
      </section>

      <SidePanel open={open} onOpenChange={setOpen} title="Fair Rating Check" icon={Scale}>
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {state.loading ? (
            <p role="status" className="flex items-center gap-2 text-sm text-slate-900">
              <Loader2 className="w-4 h-4 animate-spin text-brand-strong" aria-hidden="true" /> Comparing scores...
            </p>
          ) : state.error ? (
            <div role="alert" className="text-sm text-red-700 bg-red-50 border border-red-100 rounded-xl p-3">
              {state.error}{' '}
              <button type="button" onClick={load} className="font-bold underline">Try Again</button>
            </div>
          ) : (
            <>
              <div className="rounded-2xl bg-slate-50 border border-slate-200/70 p-4 text-sm text-slate-900">
                <p className="font-bold text-slate-800">
                  {judged.length === 0
                    ? 'Not enough scores yet'
                    : outOfLine.length === 0
                      ? `All ${judged.length} interviewers mark in line with others`
                      : `${outOfLine.length} of ${judged.length} interviewers mark differently from others`}
                </p>
                <p className="mt-1">
                  Each score is compared with what other interviewers give for the same skill. A gap of {GAP} or more is worth a look.
                  Interviewers with fewer than {MIN_SCORES} scores are not judged yet.
                </p>
                <p className="mt-1">
                  {state.checks > 0 ? `${state.checks} hires have been rated by clients 90 days after joining.` : 'No client has said how a hire is doing yet. That shows here after 90 days.'}
                </p>
              </div>

              {state.rows.length === 0 ? (
                <p className="text-sm text-slate-900">No finished interviews with scores yet.</p>
              ) : (
                <ul className="space-y-3">
                  {state.rows.map((r) => {
                    const label = fairLabel(r);
                    return (
                      <li key={r.id} className="rounded-2xl border border-slate-200/70 p-4">
                        <div className="flex items-start justify-between gap-3">
                          <p className="font-bold text-slate-800 min-w-0 truncate">{r.name}</p>
                          <span className={cn('shrink-0 rounded-lg px-2 py-0.5 text-xs font-bold', label.className)}>{label.text}</span>
                        </div>
                        {r.scores > 0 ? (
                          <p className="mt-1 text-sm text-slate-900">
                            Gives {r.given} on average. Others give {r.others} for the same skills. {r.scores} {r.scores === 1 ? 'score' : 'scores'}.
                          </p>
                        ) : (
                          <p className="mt-1 text-sm text-slate-900">Nobody else has scored the same skills yet, so there is nothing to compare.</p>
                        )}
                        {r.hires.checked > 0 && (
                          <p className="mt-1 text-sm text-slate-900">
                            Hires: <span className="font-bold">{r.hires.doingWell} of {r.hires.checked}</span> doing well
                            {r.hires.notWorking > 0 && <>, <span className="font-bold text-red-700">{r.hires.notWorking}</span> not working out</>}
                          </p>
                        )}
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
