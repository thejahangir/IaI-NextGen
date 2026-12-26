import { useState, type ReactNode } from 'react';
import { Check, Copy, GitCompare, Loader2, Mail, Search, Sparkles, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { callAI, useAI } from '../lib/ai';
import { toLocalDateString } from '../../lib/supabase';
import { PanelError, PanelLoading, PointList, focusRing, primaryButton, secondaryButton, textButton } from './panelParts';
import SidePanel from './SidePanel';

// ---- Search in plain English ----

export interface PlainFilters {
  search: string;
  skill: string;
  status: string;
  from: string;
  to: string;
  ratedOnly: boolean;
  minRating: number;
  minExperience: number;
}

const SEARCH_FALLBACK = 'Could not understand the search right now. Try again, or use the filters.';
const isDate = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));

/**
 * One search box. Typing filters the list straight away (by name, company or job).
 * With `smart`, the Smart Search button turns a whole sentence into the page's filters; only values the page knows are kept.
 * `children` sit at the end of the row, for buttons like More Filters.
 */
export function PlainSearchBox({ skills, statuses, onApply, query, onQueryChange, smart = true, children }: {
  skills: string[];
  statuses: string[];
  onApply: (filters: PlainFilters) => void;
  query: string;
  onQueryChange: (text: string) => void;
  smart?: boolean;
  children?: ReactNode;
}) {
  const [explanation, setExplanation] = useState('');
  const { loading, error, run } = useAI(SEARCH_FALLBACK);

  const search = () => {
    const text = query.trim();
    if (!text || !smart) return;
    run(async () => {
      const { profileSearch: r } = await callAI({
        profileSearch: { query: text.slice(0, 300), skills: skills.slice(0, 300), statuses: statuses.slice(0, 20), today: toLocalDateString(new Date()) },
      }, SEARCH_FALLBACK);
      const pick = (value: string, list: string[]) => list.find((v) => v.toLowerCase() === String(value).trim().toLowerCase()) ?? '';
      onApply({
        search: String(r.search ?? '').trim().slice(0, 100),
        skill: pick(r.skill, skills),
        status: pick(r.status, statuses),
        from: isDate(r.from) ? r.from : '',
        to: isDate(r.to) ? r.to : '',
        ratedOnly: r.ratedOnly === true,
        minRating: Math.min(5, Math.max(0, Number(r.minRating) || 0)),
        minExperience: Math.min(60, Math.max(0, Number(r.minExperience) || 0)),
      });
      setExplanation(String(r.explanation ?? ''));
    });
  };

  return (
    <div className="space-y-2">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          search();
        }}
        className="flex flex-wrap items-center gap-3"
      >
        <div className="relative flex-1 min-w-[220px]">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-900" aria-hidden="true" />
          <input
            type="search"
            aria-label="Search"
            value={query}
            maxLength={300}
            onChange={(e) => {
              onQueryChange(e.target.value);
              setExplanation('');
            }}
            placeholder={smart ? 'Search name, company or job, or type a sentence like: React developers rated 4 or more' : 'Search name, company or job...'}
            className="pl-11 pr-4 w-full bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all h-[42px]"
          />
        </div>
        {smart && (
          <button
            type="submit"
            disabled={loading || !query.trim()}
            title="Turn the sentence into filters"
            className="min-h-9 py-1.5 px-4 text-sm inline-flex items-center justify-center gap-2 bg-blue-50 hover:bg-blue-100 text-brand-strong border border-blue-100 rounded-xl font-bold transition-colors shrink-0 disabled:opacity-60"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : <Sparkles className="w-4 h-4" aria-hidden="true" />}
            {loading ? 'Searching...' : 'Smart Search'}
          </button>
        )}
        {children}
      </form>
      {error ? (
        <p role="alert" className="text-xs font-medium text-rose-600">{error}</p>
      ) : explanation && (
        <p role="status" className="text-xs text-slate-900">Filters set: {explanation} Check them under More Filters.</p>
      )}
    </div>
  );
}

/** Removable chips for the filters the page has no control for. */
export function ExtraFilterChips({ filters, onChange }: {
  filters: { status: string; minRating: number; minExperience: number };
  onChange: (filters: { status: string; minRating: number; minExperience: number }) => void;
}) {
  const chips = [
    filters.status && { label: `Status: ${filters.status}`, clear: { ...filters, status: '' } },
    filters.minRating > 0 && { label: `Rating ${filters.minRating} or more`, clear: { ...filters, minRating: 0 } },
    filters.minExperience > 0 && { label: `${filters.minExperience}+ years of experience`, clear: { ...filters, minExperience: 0 } },
  ].filter(Boolean) as { label: string; clear: typeof filters }[];
  if (chips.length === 0) return null;
  return (
    <ul className="flex flex-wrap gap-2" aria-label="More filters">
      {chips.map((chip) => (
        <li key={chip.label}>
          <button
            type="button"
            onClick={() => onChange(chip.clear)}
            className={cn('min-h-7 py-1 px-3 text-xs inline-flex items-center gap-1.5 rounded-lg bg-blue-50 border border-blue-100 font-bold text-blue-700 hover:bg-blue-100', focusRing)}
          >
            {chip.label}
            <X className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="sr-only">Remove This Filter</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

// ---- Candidate message drafts ----

const MESSAGE_FALLBACK = 'Could not write the message right now. Please try again.';

export function CopyButton({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={() => {
        navigator.clipboard.writeText(text).then(() => {
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        }, () => undefined);
      }}
      className={textButton}
    >
      {copied ? <Check className="w-4 h-4" aria-hidden="true" /> : <Copy className="w-4 h-4" aria-hidden="true" />}
      {copied ? 'Copied' : label}
    </button>
  );
}

/** Puts the first name where the AI wrote {name}. The name itself is never sent to the AI. */
export const withName = (text: string, fullName: string) => text.split('{name}').join(fullName.trim().split(/\s+/)[0] || 'there');

/** In the status form: a message to the candidate about the new status. */
export function CandidateMessageDraft({ status, job, company, comments, followUp, name, email }: {
  status: string;
  job: string;
  company: string;
  comments: string;
  followUp: string;
  name: string;
  email: string;
  key?: string;
}) {
  const [draft, setDraft] = useState(null as { subject: string; body: string } | null);
  const { loading, error, run } = useAI(MESSAGE_FALLBACK);
  const write = () =>
    run(async () => {
      const { candidateMessage } = await callAI({
        candidateMessage: {
          status,
          ...(job && { job: job.slice(0, 150) }),
          ...(company && { company: company.slice(0, 150) }),
          ...(comments.trim() && { comments: comments.trim().slice(0, 1000) }),
          ...(followUp && { followUp }),
        },
      }, MESSAGE_FALLBACK);
      setDraft({ subject: candidateMessage.subject, body: withName(candidateMessage.body, name) });
    });

  return (
    <div className="rounded-2xl border border-blue-100 bg-blue-50/40 p-4 space-y-3">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-bold text-slate-700">Message to the candidate</p>
        <button type="button" onClick={write} disabled={loading || !status} aria-disabled={loading || !status} className={textButton}>
          {loading ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : <Sparkles className="w-4 h-4" aria-hidden="true" />}
          {loading ? 'Writing...' : draft ? 'Write Again' : 'Draft for Me'}
        </button>
      </div>
      {!draft && !error && (
        <p className="text-xs text-slate-900">{status ? 'A message about this status is drafted from your comments. The name is added here and is not sent out.' : 'Choose a status first.'}</p>
      )}
      {error && <p role="alert" className="text-xs font-medium text-rose-600">{error}</p>}
      {draft && (
        <>
          <p className="text-sm"><span className="text-slate-900">Subject: </span><span className="font-bold text-slate-800">{draft.subject}</span></p>
          <textarea
            aria-label="Message"
            value={draft.body}
            onChange={(e) => setDraft({ ...draft, body: e.target.value })}
            rows={7}
            className="w-full bg-white border border-slate-200 rounded-xl px-4 py-3 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary resize-y"
          />
          <div className="flex flex-wrap gap-4">
            <CopyButton text={`${draft.subject}\n\n${draft.body}`} label="Copy message" />
            {email && (
              <a
                href={`mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(draft.subject)}&body=${encodeURIComponent(draft.body)}`}
                className={textButton}
              >
                <Mail className="w-4 h-4" aria-hidden="true" />
                Open in Email
              </a>
            )}
          </div>
          <p className="text-xs text-slate-900">Check the message before you send it. Suggestions can be wrong.</p>
        </>
      )}
    </div>
  );
}

// ---- Compare candidates ----

/** What the AI may know about one interviewed candidate. No name and no contact details. */
export interface InterviewFacts {
  date: string;
  skills: string[];
  rating: number | null;
  scores: { skill: string; score: number }[];
  didWell: string;
  workOn: string;
  feedback: string;
  recommendNextRound: boolean | null;
  isGenuine: boolean | null;
}

export interface CompareSubject {
  id: string;
  name: string;
  skill: string;
  experience: string;
  status: string;
  jobCode: string;
  rating: number;
  interviews: InterviewFacts[];
}

const LETTERS = ['A', 'B', 'C', 'D'];
const COMPARE_FALLBACK = 'Could not compare the candidates right now. Please try again.';

interface CompareResult {
  candidates: { label: string; strengths: string[]; concerns: string[] }[];
  ranking: string[];
  recommendation: string;
}

const short = (text: string, max: number) => (text.length > max ? `${text.slice(0, max)}...` : text);

/** Removes the given names, emails and phone numbers from feedback that interviewers typed. */
export function withoutNames(text: string, names: string[]) {
  const parts = [...new Set<string>(names.flatMap((n) => n.split(/\s+/)).filter((p) => p.length >= 2))]
    .map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  let clean = text.replace(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, '[email]')
    // Only runs of 10 or more digits, so dates and scores stay.
    .replace(/\+?\d[\d\s().-]{8,}\d/g, (m) => (m.replace(/\D/g, '').length >= 10 ? '[phone]' : m));
  if (parts.length > 0) clean = clean.replace(new RegExp(`\\b(?:${parts.join('|')})\\b`, 'gi'), 'the candidate');
  return clean;
}

/** One interview, kept short so several candidates fit in one request. Names are taken out of the feedback. */
const interviewForAI = (i: InterviewFacts, names: string[]) => ({
  date: i.date,
  skills: i.skills.slice(0, 6),
  rating: i.rating,
  scores: i.scores.slice(0, 8),
  didWell: short(withoutNames(i.didWell, names), 500),
  workOn: short(withoutNames(i.workOn, names), 500),
  ...(i.feedback && { feedback: short(withoutNames(i.feedback, names), 500) }),
  ...(i.recommendNextRound !== null && { recommendNextRound: i.recommendNextRound }),
});

/** Side panel: 2 to 4 candidates side by side. Letters go to the AI; names stay in the browser. */
export function ComparePanel({ open, onOpenChange, subjects }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  subjects: CompareSubject[];
}) {
  const [result, setResult] = useState(null as CompareResult | null);
  const { loading, error, run } = useAI(COMPARE_FALLBACK);
  const labelled = subjects.slice(0, 4).map((s, i) => ({ ...s, label: LETTERS[i] }));
  const nameOf = (label: string) => labelled.find((s) => s.label === label)?.name ?? label;
  const jobs = [...new Set<string>(labelled.map((s) => s.jobCode).filter((j) => j && j !== '—'))];

  const compare = () =>
    run(async () => {
      const { compareCandidates } = await callAI({
        compareCandidates: {
          ...(jobs.length === 1 && { job: jobs[0] }),
          candidates: labelled.map((s) => ({
            label: s.label,
            primarySkill: s.skill,
            experience: s.experience,
            status: s.status,
            averageRating: s.rating || null,
            interviews: s.interviews.slice(0, 3).map((i) => interviewForAI(i, labelled.map((x) => x.name))),
          })),
        },
      }, COMPARE_FALLBACK);
      setResult(compareCandidates as CompareResult);
    });

  return (
    <SidePanel
      open={open}
      onOpenChange={(next) => {
        onOpenChange(next);
        if (!next) setResult(null);
      }}
      title="Compare candidates"
      icon={GitCompare}
    >
      <div className="flex-1 overflow-y-auto p-6" aria-busy={loading}>
        <ul className="space-y-2">
          {labelled.map((s) => (
            <li key={s.id} className="flex items-center gap-3 rounded-xl border border-slate-200 px-4 py-3 text-sm">
              <span className="w-7 h-7 rounded-full bg-blue-50 text-brand-strong font-bold flex items-center justify-center shrink-0">{s.label}</span>
              <span className="min-w-0">
                <span className="block font-bold truncate">{s.name}</span>
                <span className="block text-slate-900 truncate">{s.skill} · {s.experience} · {s.rating > 0 ? `${s.rating.toFixed(1)} of 5` : 'Not rated'}</span>
              </span>
            </li>
          ))}
        </ul>
        {!result && !loading && (
          <>
            <p className="mt-5 text-sm text-slate-900 leading-relaxed">
              Only the interview results are compared. Each candidate is shown as a letter, never by name or contact details.
            </p>
            <button type="button" onClick={compare} disabled={labelled.length < 2} className={cn(primaryButton, 'mt-5 w-full disabled:opacity-50')}>
              <Sparkles className="w-4 h-4" aria-hidden="true" />
              Compare {labelled.length} Candidates
            </button>
          </>
        )}
        <div className="mt-5"><PanelError error={error} /></div>
        <PanelLoading show={loading} text="Comparing the interview results. This can take up to a minute." />

        {result && !loading && (
          <div className="mt-6 space-y-6 text-sm">
            <div className="rounded-2xl bg-blue-50/60 border border-blue-100 p-4">
              <p className="font-bold text-slate-800">Suggested order</p>
              <ol className="mt-2 space-y-1">
                {result.ranking.map((label, i) => (
                  <li key={label} className="text-slate-700">{i + 1}. {nameOf(label)}</li>
                ))}
              </ol>
              <p className="mt-3 text-slate-700 leading-relaxed">{withLetters(result.recommendation, nameOf)}</p>
            </div>
            {result.candidates.map((c) => (
              <div key={c.label}>
                <h3 className="font-bold text-slate-800">{nameOf(c.label)}</h3>
                <dl className="mt-2 space-y-3">
                  <PointList title="Strengths" className="text-emerald-700" points={c.strengths.map((p) => withLetters(p, nameOf))} empty="None found in the interviews." />
                  <PointList title="Concerns" className="text-rose-700" points={c.concerns.map((p) => withLetters(p, nameOf))} empty="None found in the interviews." />
                </dl>
              </div>
            ))}
            <p className="text-xs text-slate-900">The decision is yours. Suggestions can be wrong.</p>
          </div>
        )}
      </div>
      {result && !loading && (
        <div className="flex gap-3 border-t border-slate-200/60 bg-slate-50 p-4 shrink-0">
          <button type="button" onClick={compare} className={cn(secondaryButton, 'flex-1')}>Compare Again</button>
        </div>
      )}
    </SidePanel>
  );
}

/** Replaces "Candidate A" with the name. The AI is told to write it this way. */
const withLetters = (text: string, nameOf: (label: string) => string) =>
  text.replace(/\bcandidate\s+([A-D])\b/gi, (_whole, label: string) => nameOf(label));

// ---- Hiring decision summary ----

const SUMMARY_FALLBACK = 'Could not write the summary right now. Please try again.';

interface SummaryResult {
  summary: string;
  strengths: string[];
  risks: string[];
  suggestion: string;
  nextStep: string;
}

const SUGGESTION_TONE: Record<string, string> = {
  'Move forward': 'bg-emerald-100 text-emerald-700',
  'Another round': 'bg-amber-100 text-amber-800',
  'Do not move forward': 'bg-rose-100 text-rose-700',
};

/** In the profile details: one summary from all of the candidate's interviews. */
export function HiringSummary({ subject, title = 'Hiring decision summary' }: { subject: CompareSubject; title?: string; key?: string }) {
  const [result, setResult] = useState(null as SummaryResult | null);
  const { loading, error, run } = useAI(SUMMARY_FALLBACK);
  const rated = subject.interviews.filter((i) => i.rating !== null || i.didWell || i.workOn || i.feedback);

  const write = () =>
    run(async () => {
      const { hiringSummary } = await callAI({
        hiringSummary: {
          candidate: { primarySkill: subject.skill, experience: subject.experience, status: subject.status },
          interviews: rated.slice(0, 10).map((i) => interviewForAI(i, [subject.name])),
        },
      }, SUMMARY_FALLBACK);
      setResult(hiringSummary as SummaryResult);
    });

  return (
    <div className="rounded-2xl border border-blue-100 bg-white p-4 space-y-3">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-sm font-bold text-slate-800 flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-brand-strong" aria-hidden="true" />
            {title}
          </p>
          <p className="text-xs text-slate-900 mt-0.5">
            {rated.length === 0 ? 'Appears after the first interview with feedback.' : `From ${rated.length} ${rated.length === 1 ? 'interview' : 'interviews'}. No name or contact details are sent out.`}
          </p>
        </div>
        {rated.length > 0 && (
          <button
            type="button"
            onClick={write}
            disabled={loading}
            className="min-h-7 py-1 px-3 text-xs inline-flex items-center justify-center gap-2 bg-blue-50 hover:bg-blue-100 text-brand-strong rounded-xl font-bold transition-colors shrink-0 disabled:opacity-60"
          >
            {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" /> : <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />}
            {loading ? 'Writing...' : result ? 'Write Again' : 'Write Summary'}
          </button>
        )}
      </div>
      {error && <p role="alert" className="text-xs font-medium text-rose-600 bg-rose-50 border border-rose-100 rounded-xl px-4 py-2.5">{error}</p>}
      {result && !error && (
        <div className="space-y-3 pt-3 border-t border-slate-100 text-sm">
          <span className={cn('inline-flex px-2.5 py-1 rounded-full text-xs font-bold', SUGGESTION_TONE[result.suggestion] ?? 'bg-slate-100 text-slate-700')}>
            Suggestion: {result.suggestion}
          </span>
          <p className="text-slate-900 leading-relaxed">{result.summary}</p>
          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <PointList title="Strengths" className="text-emerald-700" points={result.strengths} empty="None found." />
            <PointList title="Risks" className="text-rose-700" points={result.risks} empty="None found." />
          </dl>
          <p className="text-slate-700"><span className="font-bold">Next step: </span>{result.nextStep}</p>
          <p className="text-xs text-slate-900">The decision is yours. Suggestions can be wrong.</p>
        </div>
      )}
    </div>
  );
}
