import { useState } from 'react';
import { IndianRupee, Loader2, Sparkles } from 'lucide-react';
import { cn } from '@/lib/utils';
import { callAI, useAI } from '../lib/ai';
import { experienceText, rankJobs, type Job } from '../lib/jobs';
import { skillList, type Profile } from '../lib/profile';
import { PanelError, PanelLoading, PointList, field, primaryButton, textButton } from './panelParts';
import SidePanel from './SidePanel';

/** What the AI may know about the candidate. No name and no contact details. */
export interface CandidateFacts {
  designation: string;
  experienceYears: number | null;
  skills: string[];
  /** Average interview rating out of 5, or null. */
  rating: number | null;
  /** Skills the candidate scored well in, such as "React: 4 of 5". */
  strengths: string[];
}

export const NOTE_LIMIT = 1000;

/** Years of experience typed in the profile, such as "5" or "5 years". Null when unclear. */
export function experienceYears(profile: Profile | null): number | null {
  const years = parseFloat(profile?.experience ?? '');
  return Number.isFinite(years) && years >= 0 && years <= 60 ? years : null;
}

export function candidateFacts(profile: Profile | null, rating: number | null, strengths: string[]): CandidateFacts {
  return {
    designation: profile?.designation.trim() ?? '',
    experienceYears: experienceYears(profile),
    skills: profile ? skillList(`${profile.primarySkill},${profile.skills}`).slice(0, 30) : [],
    rating,
    strengths: strengths.slice(0, 6),
  };
}

const NOTE_FALLBACK = 'Could not write the note. Check your connection and try again.';

/** Optional note to the recruiter in the apply step, with an AI first draft. */
export function ApplicationNoteField({ job, facts, value, onChange, disabled }: {
  job: Job;
  facts: CandidateFacts;
  value: string;
  onChange: (note: string) => void;
  disabled?: boolean;
}) {
  const { loading, error, run } = useAI(NOTE_FALLBACK);
  const write = () =>
    run(async () => {
      const { applicationNote } = await callAI({
        applicationNote: {
          job: { title: job.jobTitle, company: job.company, skills: job.skills, experience: experienceText(job) },
          candidate: {
            ...(facts.designation && { designation: facts.designation }),
            experienceYears: facts.experienceYears,
            skills: facts.skills,
            rating: facts.rating,
            strengths: facts.strengths,
          },
          ...(value.trim() && { draft: value.trim().slice(0, NOTE_LIMIT) }),
        },
      }, NOTE_FALLBACK);
      onChange(String(applicationNote.note).slice(0, NOTE_LIMIT));
    });

  return (
    <div className="mb-6">
      <div className="mb-2 flex items-center justify-between gap-3">
        <label htmlFor="application-note" className="text-sm font-bold text-slate-700">Note to the recruiter <span className="font-normal text-slate-900">(optional)</span></label>
        <button type="button" onClick={write} aria-disabled={loading || disabled} disabled={loading || disabled} className={textButton}>
          {loading ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : <Sparkles className="w-4 h-4" aria-hidden="true" />}
          {loading ? 'Writing...' : value.trim() ? 'Improve It' : 'Write for Me'}
        </button>
      </div>
      <textarea
        id="application-note"
        rows={4}
        maxLength={NOTE_LIMIT}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Why you are a good fit for this job"
        className={cn(field, 'resize-none')}
      />
      {error ? (
        <p role="alert" className="mt-2 text-sm text-red-600">{error}</p>
      ) : (
        <p className="mt-2 text-xs text-slate-900">The note uses your skills, experience and interview rating, never your name or contact details. Check the note before you apply.</p>
      )}
    </div>
  );
}

interface PayCheckResult {
  low: number;
  high: number;
  summary: string;
  reasons: string[];
  tips: string[];
}

const PAY_FALLBACK = 'Could not check your pay range. Check your connection and try again.';
const lakhs = (n: number) => `₹${Math.round(n * 10) / 10} lakh`;

/** Side panel: a fair yearly pay range, based only on the open jobs. */
export function PayCheckPanel({ open, onOpenChange, jobs, facts, city }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  jobs: Job[];
  facts: CandidateFacts;
  city: string;
}) {
  const [result, setResult] = useState(null as PayCheckResult | null);
  const { loading, error, run } = useAI(PAY_FALLBACK);
  // The jobs that fit the candidate's skills best, at most 30.
  const basis = rankJobs(jobs, facts.skills).slice(0, 30).map((m) => m.job);
  const ready = facts.experienceYears !== null && facts.skills.length > 0 && basis.length > 0;

  const check = () =>
    run(async () => {
      const { payCheck } = await callAI({
        payCheck: {
          candidate: {
            experienceYears: facts.experienceYears,
            skills: facts.skills,
            rating: facts.rating,
            ...(city.trim() && { city: city.trim().slice(0, 80) }),
          },
          jobs: basis.map((j) => ({
            title: j.jobTitle,
            skills: j.skills.slice(0, 20),
            minExperience: j.minExp,
            maxExperience: j.maxExp,
            lowestPay: j.lowestPay,
            highestPay: j.highestPay,
            ...(j.city && { city: j.city }),
          })),
        },
      }, PAY_FALLBACK);
      setResult(payCheck as PayCheckResult);
    });

  return (
    <SidePanel open={open} onOpenChange={onOpenChange} title="Pay check" icon={IndianRupee}>
      <div className="flex-1 overflow-y-auto p-6" aria-busy={loading}>
        {!result && !loading && (
          <>
            <p className="text-sm text-slate-900 leading-relaxed">
              This compares your skills, experience and interview rating with the pay of the open jobs here, and suggests a fair yearly range.
            </p>
            {!ready && (
              <p className="mt-4 rounded-2xl bg-amber-50 border border-amber-100 p-4 text-sm text-amber-800">
                {basis.length === 0
                  ? 'There are no open jobs to compare with right now.'
                  : 'Add your experience and skills in My Profile first, so the range fits you.'}
              </p>
            )}
            <button type="button" onClick={check} disabled={!ready} className={cn(primaryButton, 'mt-5 w-full disabled:opacity-50')}>
              <Sparkles className="w-4 h-4" aria-hidden="true" />
              Check My Pay Range
            </button>
            <div className="mt-5"><PanelError error={error} /></div>
          </>
        )}
        <PanelLoading show={loading} text="Comparing the open jobs. This can take up to a minute." />

        {result && !loading && (
          <>
            <p className="text-sm text-slate-900">A fair range for you, per year</p>
            <p className="mt-1 text-3xl font-black font-heading text-slate-800">
              {lakhs(result.low)} – {lakhs(result.high)}
            </p>
            <p className="mt-3 text-sm text-slate-900 leading-relaxed">{result.summary}</p>
            <dl className="mt-6 space-y-5 text-sm">
              <PointList title="Why this range" className="text-slate-800" points={result.reasons} />
              <PointList title="How to reach the top of it" className="text-emerald-700" points={result.tips} />
            </dl>
            <p className="mt-6 text-xs text-slate-900">Based only on the {basis.length} open {basis.length === 1 ? 'job' : 'jobs'} that fit your skills best. It is a guide, not a promise of pay. Suggestions can be wrong.</p>
            <div className="mt-5"><PanelError error={error} /></div>
          </>
        )}
      </div>
      {result && !loading && (
        <div className="flex gap-3 border-t border-slate-200/60 bg-slate-50 p-4 shrink-0">
          <button type="button" onClick={check} className={cn(primaryButton, 'flex-1')}>Check Again</button>
        </div>
      )}
    </SidePanel>
  );
}
