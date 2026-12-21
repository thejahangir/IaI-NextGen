import { useState } from 'react';
import { GitCompare, Sparkles, TrendingUp } from 'lucide-react';
import { cn } from '@/lib/utils';
import { callAI, useAI } from '../lib/ai';
import type { Application } from '../lib/applications';
import type { MyInterview } from '../lib/interviews';
import { experienceText, locationText, payText } from '../lib/jobs';
import type { CandidateFacts } from './CandidateJobAI';
import { focusRing, PanelError, PanelLoading, PointList, primaryButton, secondaryButton } from './panelParts';
import SidePanel from './SidePanel';

// ---- Why my rating changed ----

interface RatingChange {
  summary: string;
  reasons: string[];
  nextMove: string;
}

const RATING_FALLBACK = 'Could not explain your rating right now. Please try again.';
const isoDay = (d: Date) => d.toLocaleDateString('en-CA');

/** Rated interviews, oldest first, as the AI gets them. No interviewer names. */
export const ratedForAI = (interviews: MyInterview[]) =>
  interviews
    .filter((i) => i.rating !== null)
    .sort((a, b) => a.at.getTime() - b.at.getTime())
    .slice(-12)
    .map((i) => ({ date: isoDay(i.at), rating: i.rating as number, scores: (i.scores.length > 0 ? i.scores : i.skills.map((skill) => ({ skill, score: i.rating as number }))).slice(0, 8) }));

export function RatingChangePanel({ open, onOpenChange, interviews }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  interviews: MyInterview[];
}) {
  const [result, setResult] = useState(null as RatingChange | null);
  const { loading, error, run } = useAI(RATING_FALLBACK);
  const rated = ratedForAI(interviews);

  const explain = () =>
    run(async () => {
      const { ratingChange } = await callAI({ ratingChange: { interviews: rated } }, RATING_FALLBACK);
      setResult(ratingChange as RatingChange);
    });

  return (
    <SidePanel open={open} onOpenChange={onOpenChange} title="Why my rating changed" icon={TrendingUp}>
      <div className="flex-1 overflow-y-auto p-6" aria-busy={loading}>
        {!result && !loading && (
          <>
            <p className="text-sm text-slate-900 leading-relaxed">
              This looks at the scores of your {rated.length} rated interviews, oldest first, and explains what moved your overall rating.
            </p>
            <button type="button" onClick={explain} disabled={rated.length < 2} className={cn(primaryButton, 'mt-5 w-full disabled:opacity-50')}>
              <Sparkles className="w-4 h-4" aria-hidden="true" />
              Explain My Rating
            </button>
          </>
        )}
        <div className="mt-5 empty:hidden"><PanelError error={error} /></div>
        <PanelLoading show={loading} text="Reading your scores. This can take up to a minute." />
        {result && !loading && (
          <>
            <p className="font-bold text-slate-800 leading-relaxed">{result.summary}</p>
            <dl className="mt-6 space-y-5 text-sm">
              <PointList title="What moved it" className="text-slate-800" points={result.reasons} />
              <PointList title="What would raise it next" className="text-emerald-700" points={[result.nextMove]} />
            </dl>
            <p className="mt-6 text-xs text-slate-900">Based only on your interview scores. Suggestions can be wrong.</p>
          </>
        )}
      </div>
      {result && !loading && (
        <div className="flex gap-3 border-t border-slate-200/60 bg-slate-50 p-4 shrink-0">
          <button type="button" onClick={explain} className={cn(secondaryButton, 'flex-1')}>Explain Again</button>
        </div>
      )}
    </SidePanel>
  );
}

// ---- Compare two jobs ----

interface JobComparison {
  jobs: { label: '1' | '2'; fit: 'Strong' | 'Partial' | 'Weak'; pros: string[]; cons: string[] }[];
  better: '1' | '2' | '';
  summary: string;
}

const COMPARE_FALLBACK = 'Could not compare the jobs right now. Please try again.';
const FIT_TONE: Record<string, string> = {
  Strong: 'bg-emerald-100 text-emerald-700',
  Partial: 'bg-amber-100 text-amber-800',
  Weak: 'bg-rose-100 text-rose-700',
};

/** Side panel: the candidate picks two jobs they applied for, and AI compares them. */
export function CompareJobsPanel({ open, onOpenChange, applications, facts, currentPay }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  applications: Application[];
  facts: CandidateFacts;
  currentPay: string;
}) {
  const [picked, setPicked] = useState([] as string[]);
  const [result, setResult] = useState(null as JobComparison | null);
  const { loading, error, run } = useAI(COMPARE_FALLBACK);
  const choices = applications.filter((a) => a.status !== 'Not Selected');
  const chosen = picked.map((id) => applications.find((a) => a.id === id)).filter((a): a is Application => Boolean(a));
  const toggle = (id: string) => {
    setResult(null);
    setPicked((all) => (all.includes(id) ? all.filter((x) => x !== id) : all.length < 2 ? [...all, id] : [all[1], id]));
  };

  const compare = () =>
    run(async () => {
      const { compareJobs } = await callAI({
        compareJobs: {
          candidate: {
            experienceYears: facts.experienceYears,
            skills: facts.skills,
            rating: facts.rating,
            strengths: facts.strengths,
            ...(currentPay.trim() && { currentPay: currentPay.trim().slice(0, 40) }),
          },
          jobs: chosen.map(({ job, status }, i) => ({
            label: String(i + 1),
            title: job.jobTitle,
            company: job.company,
            status,
            skills: job.skills.slice(0, 15),
            experience: experienceText(job),
            pay: payText(job),
            place: locationText(job),
            jobType: job.jobType,
            description: job.description.slice(0, 1500),
          })),
        },
      }, COMPARE_FALLBACK);
      setResult(compareJobs as JobComparison);
    });

  const titleOf = (label: string) => chosen[Number(label) - 1]?.job.jobTitle ?? label;

  return (
    <SidePanel
      open={open}
      onOpenChange={(next) => {
        onOpenChange(next);
        if (!next) setResult(null);
      }}
      title="Compare two jobs"
      icon={GitCompare}
    >
      <div className="flex-1 overflow-y-auto p-6" aria-busy={loading}>
        {!result && !loading && (
          <fieldset>
            <legend className="text-sm text-slate-900 leading-relaxed">Choose two jobs you applied for. See how each fits your skills, experience, interview scores and current pay. Your name and contact details are not sent.</legend>
            <ul className="mt-4 space-y-2">
              {choices.map((a) => (
                <li key={a.id}>
                  <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-slate-200 p-4 transition-colors hover:bg-slate-50 has-checked:border-blue-200 has-checked:bg-blue-50/50">
                    <input
                      type="checkbox"
                      checked={picked.includes(a.id)}
                      onChange={() => toggle(a.id)}
                      className={cn('mt-0.5 w-5 h-5 shrink-0 rounded accent-[#0085F7]', focusRing)}
                    />
                    <span className="min-w-0 text-sm">
                      <span className="block font-bold">{a.job.jobTitle}</span>
                      <span className="block text-slate-900">{a.job.company} · {payText(a.job)} · {a.status}</span>
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          </fieldset>
        )}
        <div className="mt-5 empty:hidden"><PanelError error={error} /></div>
        <PanelLoading show={loading} text="Comparing the two jobs. This can take up to a minute." />
        {result && !loading && (
          <div className="space-y-6 text-sm">
            <p className="font-bold text-slate-800 leading-relaxed">{result.summary}</p>
            {result.jobs.map((j) => (
              <div key={j.label} className={cn('rounded-2xl border p-4', result.better === j.label ? 'border-blue-200 bg-blue-50/40' : 'border-slate-200')}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-bold text-slate-800">{titleOf(j.label)}</h3>
                  <span className={cn('px-2.5 py-1 rounded-full text-xs font-bold', FIT_TONE[j.fit])}>{j.fit} fit</span>
                </div>
                <p className="text-slate-900">{chosen[Number(j.label) - 1]?.job.company}{result.better === j.label ? ' · Better fit for you' : ''}</p>
                <dl className="mt-3 space-y-3">
                  <PointList title="Good for you" className="text-emerald-700" points={j.pros} empty="Nothing stands out." />
                  <PointList title="Watch out" className="text-rose-700" points={j.cons} empty="Nothing stands out." />
                </dl>
              </div>
            ))}
            <p className="text-xs text-slate-900">Based only on the job details and your profile. The choice is yours. Suggestions can be wrong.</p>
          </div>
        )}
      </div>
      {!loading && (
        <div className="flex gap-3 border-t border-slate-200/60 bg-slate-50 p-4 shrink-0">
          {result ? (
            <button type="button" onClick={() => setResult(null)} className={cn(secondaryButton, 'flex-1')}>Choose Other Jobs</button>
          ) : (
            <button type="button" onClick={compare} disabled={chosen.length !== 2} className={cn(primaryButton, 'flex-1 disabled:opacity-50')}>
              <Sparkles className="w-4 h-4" aria-hidden="true" />
              {chosen.length === 2 ? 'Compare These Jobs' : `Choose ${2 - chosen.length} More`}
            </button>
          )}
        </div>
      )}
    </SidePanel>
  );
}
