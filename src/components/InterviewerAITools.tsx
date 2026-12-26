import { useEffect, useState } from 'react';
import { CalendarRange, CheckCircle2, Hand, Loader2, NotebookPen, Sparkles, TrendingUp, UserSearch, Plus } from 'lucide-react';
import { cn } from '@/lib/utils';
import { callAI, useAI } from '../lib/ai';
import { endOf, isUpcoming, timeText, type AssignedInterview, type InterviewRequest } from '../lib/interviews';
import { aiButton, field, PanelError, PointList, primaryButton, secondaryButton } from './panelParts';
import SidePanel from './SidePanel';

const dayText = (d: Date) => d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
const slotText = (at: Date) => `${timeText(at)} - ${timeText(endOf(at))}`;
const smallAIButton =
  'min-h-7 py-1 px-3 text-xs inline-flex items-center justify-center gap-2 bg-blue-50 hover:bg-blue-100 text-[#0085F7] rounded-xl font-bold transition-colors shrink-0 disabled:opacity-60 outline-none focus-visible:ring-3 focus-visible:ring-[#0085F7]/40';

/** The candidate's name is not needed by the AI, so it is taken out of free text first. */
export const withoutName = (notes: string, name: string) => {
  const parts = name.split(/\s+/).filter((part) => part.length > 1).map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
  if (!parts) return notes;
  return notes.replace(new RegExp(`(?<!\\p{L})(?:${parts})(?:\\s+(?:${parts}))*(?!\\p{L})`, 'giu'), 'the candidate');
};

// ---- 1. Candidate in 30 seconds (inside the Interview Guide) ----

interface Brief {
  summary: string;
  strengths: string[];
  gaps: string[];
  testClosely: string[];
}

const BRIEF_FALLBACK = 'Could not sum up this candidate right now. Please try again.';

/** A short summary of the candidate's profile next to the skills to test. */
export function CandidateBrief({ interview }: { interview: AssignedInterview }) {
  const storageKey = `iai-brief-${interview.id}`;
  const [brief, setBrief] = useState<Brief | null>(null);
  const ai = useAI(BRIEF_FALLBACK);
  const hasProfile = Boolean(interview.designation || interview.primarySkill || interview.profileSkills.length || interview.education);

  useEffect(() => {
    try {
      setBrief(JSON.parse(sessionStorage.getItem(storageKey) ?? 'null'));
    } catch {
      setBrief(null);
    }
  }, [storageKey]);

  const sumUp = () =>
    ai.run(async () => {
      const { candidateBrief } = await callAI(
        {
          candidateBrief: {
            interviewSkills: interview.skills.slice(0, 8),
            experience: interview.experience.slice(0, 30),
            designation: interview.designation.slice(0, 150),
            primarySkill: interview.primarySkill.slice(0, 60),
            profileSkills: interview.profileSkills.slice(0, 40),
            education: interview.education.slice(0, 500),
          },
        },
        BRIEF_FALLBACK
      );
      setBrief(candidateBrief as Brief);
      try {
        sessionStorage.setItem(storageKey, JSON.stringify(candidateBrief));
      } catch {
        // Ignore storage errors.
      }
    });

  return (
    <section aria-labelledby="brief-title" className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
      <div className="flex items-center justify-between gap-3">
        <h4 id="brief-title" className="text-sm font-bold text-slate-900 flex items-center gap-2">
          <UserSearch className="w-4 h-4 text-[#0085F7]" aria-hidden="true" />
          Candidate in 30 seconds
        </h4>
        {hasProfile && (
          <button type="button" onClick={sumUp} disabled={ai.loading} className={smallAIButton}>
            {ai.loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" /> : <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />}
            {ai.loading ? 'Reading...' : brief ? 'Sum Up Again' : 'Sum Up Candidate'}
          </button>
        )}
      </div>
      <p className="text-xs text-slate-900">
        {[interview.designation, interview.experience, interview.education].filter(Boolean).join(' • ') || 'The candidate has not filled in their profile yet.'}
      </p>
      {interview.profileSkills.length > 0 && <p className="text-xs text-slate-900">Skills on profile: {interview.profileSkills.join(', ')}</p>}
      {ai.error && <p role="alert" className="text-xs font-medium text-rose-600">{ai.error}</p>}
      {brief && !ai.loading && (
        <div className="space-y-3 pt-3 border-t border-slate-100 text-sm">
          <p className="text-slate-900">{brief.summary}</p>
          <dl className="space-y-3">
            <PointList title="Looks strong" className="text-emerald-700" points={brief.strengths} empty="Nothing stands out from the profile." />
            <PointList title="Not shown on the profile" className="text-rose-700" points={brief.gaps} empty="The profile covers every skill to test." />
            <PointList title="Test closely" className="text-slate-900" points={brief.testClosely} />
          </dl>
          <p className="text-xs text-slate-900">Based only on the candidate's profile. Suggestions can be wrong.</p>
        </div>
      )}
    </section>
  );
}

// ---- 3. Interview notes, with a check of what is not covered yet ----

/** Notes for each skill, kept on this device only. */
export const loadNotes = (id: string): Record<string, string> => {
  try {
    const saved = JSON.parse(localStorage.getItem(`iai-notes-${id}`) ?? '{}');
    return saved && typeof saved === 'object' ? saved : {};
  } catch {
    return {};
  }
};
const storeNotes = (id: string, notes: Record<string, string>) => {
  try {
    localStorage.setItem(`iai-notes-${id}`, JSON.stringify(notes));
  } catch {
    // Ignore storage errors.
  }
};
/** The notes as one text, one line per skill, for the feedback writer. */
export const notesText = (interview: AssignedInterview) => {
  const notes = loadNotes(interview.id);
  return interview.skills.filter((skill) => notes[skill]?.trim()).map((skill) => `${skill}: ${notes[skill].trim()}`).join('\n');
};

interface Coverage {
  summary: string;
  topics: { skill: string; status: 'covered' | 'thin' | 'missing'; note: string; question: string }[];
}

const COVERAGE_FALLBACK = 'Could not check your notes right now. Please try again.';
const STATUS_TEXT = {
  covered: { label: 'Enough to score', tone: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  thin: { label: 'A little', tone: 'bg-amber-50 text-amber-700 border-amber-200' },
  missing: { label: 'Not covered', tone: 'bg-rose-50 text-rose-700 border-rose-200' },
};

/** Side panel: rough notes for each skill during the interview, and an Quick check of which skills still need questions. */
export function InterviewNotesPanel({
  open,
  onOpenChange,
  interview,
  onWriteFeedback,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  interview: AssignedInterview | null;
  /** Shown when the interview is over. */
  onWriteFeedback?: (interview: AssignedInterview) => void;
}) {
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [coverage, setCoverage] = useState<Coverage | null>(null);
  const [short, setShort] = useState(false);
  const ai = useAI(COVERAGE_FALLBACK);

  useEffect(() => {
    setNotes(interview ? loadNotes(interview.id) : {});
    setCoverage(null);
    setShort(false);
  }, [interview?.id]);

  const update = (skill: string, value: string) => {
    if (!interview) return;
    const next = { ...notes, [skill]: value };
    setNotes(next);
    storeNotes(interview.id, next);
  };

  const check = () => {
    if (!interview) return;
    const written = interview.skills.some((skill) => (notes[skill] ?? '').trim().length > 0);
    setShort(!written);
    if (!written) return;
    void ai.run(async () => {
      const { coverageCheck } = await callAI(
        {
          coverageCheck: {
            topics: interview.skills.slice(0, 8).map((skill) => ({ skill, notes: withoutName((notes[skill] ?? '').trim(), interview.candidateName).slice(0, 1500) })),
          },
        },
        COVERAGE_FALLBACK
      );
      setCoverage(coverageCheck as Coverage);
    });
  };

  // Feedback can be written once the interview has started.
  const over = interview ? interview.status !== 'cancelled' && interview.status !== 'no_show' && interview.at.getTime() <= Date.now() : false;

  return (
    <SidePanel open={open} onOpenChange={onOpenChange} title="Interview Notes" icon={NotebookPen}>
      <div className="flex-1 overflow-y-auto p-6 space-y-5" aria-busy={ai.loading}>
        {interview && (
          <>
            <div>
              <h3 className="text-base font-bold text-slate-900">{interview.candidateName}</h3>
              <p className="text-xs text-slate-900 mt-0.5">{dayText(interview.at)}, {slotText(interview.at)}</p>
              <p className="text-xs text-slate-900 mt-2">Write short points for each skill as you go. They stay on this device and fill in the feedback later.</p>
            </div>
            {interview.skills.map((skill) => {
              const found = coverage?.topics.find((t) => t.skill === skill);
              return (
                <div key={skill}>
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor={`note-${skill}`} className="text-sm font-bold text-slate-900">{skill}</label>
                    {found && !ai.loading && (
                      <span className={cn('px-2 py-0.5 rounded-full border text-[11px] font-bold', STATUS_TEXT[found.status].tone)}>{STATUS_TEXT[found.status].label}</span>
                    )}
                  </div>
                  <textarea
                    id={`note-${skill}`}
                    rows={3}
                    maxLength={1500}
                    value={notes[skill] ?? ''}
                    onChange={(e) => update(skill, e.target.value)}
                    placeholder="explained hooks well, missed cleanup in useEffect"
                    className={cn(field, 'mt-1.5')}
                  />
                  {found && !ai.loading && (
                    <div className="mt-1.5 text-xs text-slate-900 space-y-1">
                      <p>{found.note}</p>
                      {found.status !== 'covered' && found.question && <p><strong>Ask next:</strong> {found.question}</p>}
                    </div>
                  )}
                </div>
              );
            })}
            <p className="text-xs text-slate-900">Your notes are sent without the candidate's name. Leave out other personal details.</p>
            <button type="button" aria-disabled={ai.loading} onClick={check} className={cn(aiButton, 'w-full')}>
              <Sparkles className="w-4 h-4" aria-hidden="true" />
              {ai.loading ? 'Checking...' : 'Check What I Missed'}
            </button>
            <p role="alert" className={short ? 'text-sm text-red-600' : 'sr-only'}>{short && 'Write a few notes first.'}</p>
            <PanelError error={ai.error} />
            {coverage && !ai.loading && <p role="status" className="text-sm text-slate-900">{coverage.summary}</p>}
            {over && onWriteFeedback && (
              <button type="button" onClick={() => onWriteFeedback(interview)} className={cn(primaryButton, 'w-full')}>
                Write Feedback from Notes
              </button>
            )}
          </>
        )}
      </div>
    </SidePanel>
  );
}

// ---- 5. Hire suggestion (inside Write Feedback) ----

interface HireResult {
  verdict: 'strong_yes' | 'yes' | 'maybe' | 'no';
  reason: string;
  checkFirst: string;
}

const HIRE_FALLBACK = 'Could not suggest a result right now. Please try again.';
const VERDICT = {
  strong_yes: { label: 'Strong yes', tone: 'bg-emerald-50 border-emerald-200 text-emerald-800' },
  yes: { label: 'Yes', tone: 'bg-emerald-50 border-emerald-200 text-emerald-800' },
  maybe: { label: 'Maybe', tone: 'bg-amber-50 border-amber-200 text-amber-800' },
  no: { label: 'No', tone: 'bg-rose-50 border-rose-200 text-rose-800' },
};

/** Suggests a final result from the scores and feedback. The interviewer decides. */
export function HireSuggestion({
  interview,
  scores,
  didWell,
  workOn,
  onMissing,
}: {
  interview: AssignedInterview;
  scores: Record<string, number>;
  didWell: string;
  workOn: string;
  onMissing: () => void;
}) {
  const [result, setResult] = useState<HireResult | null>(null);
  const ai = useAI(HIRE_FALLBACK);

  const suggest = () => {
    if (interview.skills.some((skill) => !scores[skill]) || !didWell.trim() || !workOn.trim()) {
      onMissing();
      return;
    }
    void ai.run(async () => {
      const { hireSuggestion } = await callAI(
        {
          hireSuggestion: {
            scores: Object.fromEntries(interview.skills.slice(0, 8).map((skill) => [skill, scores[skill]])),
            didWell: withoutName(didWell.trim(), interview.candidateName).slice(0, 2500),
            workOn: withoutName(workOn.trim(), interview.candidateName).slice(0, 2500),
            experience: interview.experience.slice(0, 30),
          },
        },
        HIRE_FALLBACK
      );
      setResult(hireSuggestion as HireResult);
    });
  };

  return (
    <div className="space-y-3">
      <button type="button" aria-disabled={ai.loading} onClick={suggest} className={cn(secondaryButton, 'w-full')}>
        <Sparkles className="w-4 h-4 text-[#0085F7]" aria-hidden="true" />
        {ai.loading ? 'Thinking...' : 'Suggest Final Result'}
      </button>
      <PanelError error={ai.error} />
      {result && !ai.loading && (
        <div role="status" className={cn('rounded-2xl border p-4 text-sm space-y-1.5', VERDICT[result.verdict].tone)}>
          <p className="font-bold">Suggested result: {VERDICT[result.verdict].label}</p>
          <p className="text-slate-900">{result.reason}</p>
          <p className="text-xs text-slate-900"><strong>Think about first:</strong> {result.checkFirst}</p>
          <p className="text-xs text-slate-900">Only a suggestion. You make the final call. It is not saved.</p>
        </div>
      )}
    </div>
  );
}

// ---- 6. Plan my week (Pickup Schedule) ----

interface WeekPlan {
  summary: string;
  picks: { id: string; reason: string }[];
  tip: string;
}

const WEEK_FALLBACK = 'Could not plan your week right now. Please try again.';
const WEEK_MS = 7 * 86_400_000;

/** Suggests which waiting interviews to pick up in the next 7 days. */
export function WeekPlanCard({
  requests,
  mine,
  mySkills,
  onPickUp,
}: {
  requests: InterviewRequest[];
  mine: AssignedInterview[];
  mySkills: string[];
  onPickUp: (request: InterviewRequest) => void;
}) {
  const [plan, setPlan] = useState<WeekPlan | null>(null);
  const ai = useAI(WEEK_FALLBACK);
  const now = Date.now();
  const soon = requests.filter((r) => r.at.getTime() > now && r.at.getTime() < now + WEEK_MS).slice(0, 30);
  const booked = mine.filter((i) => isUpcoming(i) && i.at.getTime() < now + WEEK_MS);

  const makePlan = () =>
    ai.run(async () => {
      const { weekPlan } = await callAI(
        {
          weekPlan: {
            mySkills: mySkills.slice(0, 25),
            booked: booked.slice(0, 40).map((i) => ({ day: dayText(i.at), time: slotText(i.at) })),
            requests: soon.map((r) => ({ id: r.id, day: dayText(r.at), time: slotText(r.at), skills: r.skills.slice(0, 8), experience: r.experience.slice(0, 30) })),
          },
        },
        WEEK_FALLBACK
      );
      setPlan(weekPlan as WeekPlan);
    });

  // Interviews that were picked up since the plan was made drop out.
  const picks = (plan?.picks ?? []).map((p) => ({ ...p, request: requests.find((r) => r.id === p.id) })).filter((p) => p.request);

  return (
    <section aria-labelledby="week-plan-title" className="bg-white rounded-2xl border border-border/50 shadow-sm p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 id="week-plan-title" className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <CalendarRange className="w-4 h-4 text-[#0085F7]" aria-hidden="true" />
            Plan my week
          </h2>
          <p className="text-xs text-slate-900 mt-0.5">
            {soon.length === 0
              ? 'No interviews need an interviewer in the next 7 days.'
              : `${soon.length} ${soon.length === 1 ? 'interview needs' : 'interviews need'} an interviewer in the next 7 days. You have ${booked.length} booked.`}
          </p>
        </div>
        {soon.length > 0 && (
          <button type="button" onClick={makePlan} disabled={ai.loading} className={smallAIButton}>
            {ai.loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" /> : <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />}
            {ai.loading ? 'Planning...' : plan ? 'Plan Again' : 'Plan My Week'}
          </button>
        )}
      </div>
      {ai.error && <p role="alert" className="text-xs font-medium text-rose-600 bg-rose-50 border border-rose-100 rounded-xl px-4 py-2.5">{ai.error}</p>}
      {plan && !ai.loading && !ai.error && (
        <div className="space-y-3 pt-3 border-t border-slate-100 text-sm">
          <p className="text-slate-900">{plan.summary}</p>
          {picks.length > 0 ? (
            <ul className="grid gap-3 md:grid-cols-2">
              {picks.map(({ id, reason, request }) => (
                <li key={id} className="rounded-xl border border-slate-200 p-3 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-bold text-slate-900">{dayText(request!.at)}, {slotText(request!.at)}</p>
                    <p className="text-xs text-slate-900 mt-0.5">{request!.skills.join(', ')}{request!.experience ? ` • ${request!.experience}` : ''}</p>
                    <p className="text-xs text-slate-900 mt-1">{reason}</p>
                  </div>
                  <button type="button" onClick={() => onPickUp(request!)} className="min-h-7 py-1 px-3 text-xs inline-flex items-center gap-1.5 bg-[#0085F7] hover:bg-[#0085F7]/90 text-white rounded-xl font-bold transition-colors shrink-0">
                    <Hand className="w-3.5 h-3.5" aria-hidden="true" />
                    Pick Up
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-slate-900">No interview is a good fit this week.</p>
          )}
          <p className="text-xs text-slate-900"><strong>Tip:</strong> {plan.tip}</p>
        </div>
      )}
    </section>
  );
}

// ---- 7. A message for the candidate ----

export type NoteSituation = 'giveBack' | 'acceptNewTime' | 'keepOldTime';

const NOTE_FALLBACK = 'Could not write the message right now. Please try again.';

/** A short message the candidate sees with their interview, which AI can write. */
export function CandidateNoteField({
  id,
  interview,
  situation,
  value,
  onChange,
}: {
  key?: string;
  id: string;
  interview: AssignedInterview;
  situation: NoteSituation;
  value: string;
  onChange: (value: string) => void;
}) {
  const [reason, setReason] = useState('');
  const ai = useAI(NOTE_FALLBACK);

  const write = () =>
    ai.run(async () => {
      const { candidateNote } = await callAI(
        {
          candidateNote: {
            situation,
            time: `${dayText(interview.at)}, ${slotText(interview.at)}`,
            newTime: interview.newTime ? `${dayText(interview.newTime)}, ${slotText(interview.newTime)}` : undefined,
            skills: interview.skills.slice(0, 8),
            reason: withoutName(reason.trim(), interview.candidateName).slice(0, 300) || undefined,
          },
        },
        NOTE_FALLBACK
      );
      onChange(String(candidateNote.message).slice(0, 600));
    });

  return (
    <div className="text-left space-y-2">
      <label htmlFor={id} className="block text-sm font-bold text-slate-900">Message for the candidate (optional)</label>
      <input
        type="text"
        aria-label="Reason (optional)"
        value={reason}
        maxLength={300}
        onChange={(e) => setReason(e.target.value)}
        placeholder="Reason (optional), such as a work trip"
        className="block w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 outline-none focus:ring-2 focus:ring-[#0085F7]/20 focus:border-[#0085F7]"
      />
      <textarea
        id={id}
        rows={4}
        maxLength={600}
        value={value}
        readOnly={ai.loading}
        onChange={(e) => onChange(e.target.value)}
        placeholder="The candidate sees this with their interview."
        className="block w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 outline-none focus:ring-2 focus:ring-[#0085F7]/20 focus:border-[#0085F7]"
      />
      <div className="flex items-center justify-between gap-2">
        <button type="button" onClick={write} disabled={ai.loading} className={smallAIButton}>
          {ai.loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" /> : <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />}
          {ai.loading ? 'Writing...' : value ? 'Write Again' : 'Write for Me'}
        </button>
        <span className="text-xs text-slate-900">{value.length} / 600</span>
      </div>
      {ai.error && <p role="alert" className="text-xs font-medium text-rose-600">{ai.error}</p>}
    </div>
  );
}

// ---- 8. How I'm doing (Dashboard) ----

interface MonthReview {
  summary: string;
  points: string[];
  tip: string;
}

const MONTH_FALLBACK = 'Could not review your month right now. Please try again.';
const monthKey = (d: Date) => `${d.getFullYear()}-${d.getMonth()}`;

/** This month's numbers from the interviewer's own interviews. */
export function monthStats(interviews: AssignedInterview[], today = new Date()) {
  const last = new Date(today.getFullYear(), today.getMonth() - 1, 1);
  const inMonth = (i: AssignedInterview, d: Date) => monthKey(i.at) === monthKey(d);
  const done = interviews.filter((i) => i.status === 'completed' && inMonth(i, today));
  const scores = done.flatMap((i) => i.scores.map((s) => s.score));
  const hours = done.filter((i) => i.ratedAt).map((i) => Math.max(0, (i.ratedAt!.getTime() - endOf(i.at).getTime()) / 3_600_000));
  const counts = new Map<string, number>();
  for (const i of done) for (const skill of i.skills) counts.set(skill, (counts.get(skill) ?? 0) + 1);
  return {
    month: today.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' }),
    done: done.length,
    lastMonthDone: interviews.filter((i) => i.status === 'completed' && inMonth(i, last)).length,
    missed: interviews.filter((i) => i.status === 'no_show' && inMonth(i, today)).length,
    waitingFeedback: interviews.filter((i) => i.status === 'scheduled' && endOf(i.at).getTime() <= today.getTime()).length,
    averageScore: scores.length ? Math.round((scores.reduce((a, b) => a + b, 0) / scores.length) * 10) / 10 : null,
    feedbackHours: hours.length ? Math.round((hours.reduce((a, b) => a + b, 0) / hours.length) * 10) / 10 : null,
    skills: [...counts].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([skill, count]) => ({ skill, count })),
  };
}

const hoursText = (h: number | null) => (h === null ? '–' : h < 1 ? 'Under 1 hour' : h < 48 ? `${Math.round(h)} hours` : `${Math.round(h / 24)} days`);

/** Dashboard card: this month's numbers, with an AI review. */
export function MonthReviewCard({ interviews, loading, onPick }: { interviews: AssignedInterview[]; loading: boolean; onPick?: (list: 'done' | 'needs') => void }) {
  const [review, setReview] = useState<MonthReview | null>(null);
  const ai = useAI(MONTH_FALLBACK);
  const stats = monthStats(interviews);
  const tiles = [
    { label: 'Interviews done', value: String(stats.done), hint: `${stats.lastMonthDone} last month`, pick: 'done' as const },
    { label: 'Average score you gave', value: stats.averageScore === null ? '–' : `${stats.averageScore.toFixed(1)} / 5`, hint: 'All skills' },
    { label: 'Time to send feedback', value: hoursText(stats.feedbackHours), hint: 'After the interview ends' },
    { label: 'Waiting for feedback', value: String(stats.waitingFeedback), hint: `${stats.missed} did not join`, pick: 'needs' as const },
  ];

  const reviewMonth = () =>
    ai.run(async () => {
      const { monthReview } = await callAI({ monthReview: stats }, MONTH_FALLBACK);
      setReview(monthReview as MonthReview);
    });

  return (
    <section aria-labelledby="month-review-title" className="bg-white rounded-2xl border border-border/50 shadow-sm p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 id="month-review-title" className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-[#0085F7]" aria-hidden="true" />
            How I'm doing in {stats.month}
          </h2>
          <p className="text-xs text-slate-900 mt-0.5">Your numbers for this month, from your own interviews.</p>
        </div>
        {!loading && (stats.done > 0 || stats.lastMonthDone > 0) && (
          <button type="button" onClick={reviewMonth} disabled={ai.loading} className={smallAIButton}>
            {ai.loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" /> : <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />}
            {ai.loading ? 'Reviewing...' : review ? 'Review Again' : 'Review My Month'}
          </button>
        )}
      </div>
      <dl className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {tiles.map((t) => {
          const pick = 'pick' in t ? t.pick : undefined;
          return (
            <div key={t.label} className="relative rounded-xl bg-slate-50 border border-slate-100 p-3 has-[button:hover]:border-[#0085F7]/40 has-[button:hover]:bg-blue-50/40 transition-colors">
              <dt className="text-xs text-slate-900">
                {onPick && pick ? (
                  // The whole tile is the button's click area.
                  <button type="button" onClick={() => onPick(pick)} className="text-left after:absolute after:inset-0 after:rounded-xl outline-none focus-visible:after:ring-3 focus-visible:after:ring-[#0085F7]/40">
                    {t.label}
                    <span className="sr-only">: show these interviews</span>
                  </button>
                ) : t.label}
              </dt>
              <dd className="text-lg font-bold text-slate-900 mt-0.5">{loading ? '…' : t.value}</dd>
              <dd className="text-xs text-slate-900">{t.hint}{onPick && pick && <span className="ml-1 font-bold text-blue-600">Show</span>}</dd>
            </div>
          );
        })}
      </dl>
      {ai.error && <p role="alert" className="text-xs font-medium text-rose-600 bg-rose-50 border border-rose-100 rounded-xl px-4 py-2.5">{ai.error}</p>}
      {review && !ai.error && !ai.loading && (
        <div className="space-y-3 pt-3 border-t border-slate-100 text-sm">
          <p className="font-semibold text-slate-900">{review.summary}</p>
          <dl className="space-y-3">
            <PointList title="What stands out" className="text-slate-900" points={review.points} />
            <PointList title="Tip for next month" className="text-emerald-700" points={[review.tip]} />
          </dl>
        </div>
      )}
    </section>
  );
}

// ---- 9. Skills in demand (My Profile) ----

interface DemandResult {
  summary: string;
  picks: { skill: string; reason: string }[];
}

const DEMAND_FALLBACK = 'Could not suggest skills right now. Please try again.';

/** Skills that waiting candidates booked and that this interviewer does not cover yet. */
export function skillDemand(requests: InterviewRequest[], mySkills: string[]) {
  const mine = new Set(mySkills.map((s) => s.toLowerCase()));
  const counts = new Map<string, number>();
  for (const r of requests) for (const skill of r.skills) if (!mine.has(skill.toLowerCase())) counts.set(skill, (counts.get(skill) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 20).map(([skill, waiting]) => ({ skill, waiting }));
}

/** Profile card: skills candidates are waiting for that the interviewer could add. */
export function SkillDemandCard({ requests, loading, mySkills, onAdd }: { requests: InterviewRequest[]; loading: boolean; mySkills: string[]; onAdd?: (skill: string) => void }) {
  const [result, setResult] = useState<DemandResult | null>(null);
  const ai = useAI(DEMAND_FALLBACK);
  const demand = skillDemand(requests, mySkills);

  const suggest = () =>
    ai.run(async () => {
      const { skillDemand: out } = await callAI({ skillDemand: { mySkills: mySkills.slice(0, 25), demand } }, DEMAND_FALLBACK);
      setResult(out as DemandResult);
    });

  return (
    <section aria-labelledby="skill-demand-title" className="bg-white rounded-2xl border border-border/50 shadow-sm p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 id="skill-demand-title" className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-[#0085F7]" aria-hidden="true" />
            Skills in demand
          </h2>
          <p className="text-xs text-slate-900 mt-0.5">Skills that waiting candidates booked and that your profiles do not cover yet.</p>
        </div>
        {demand.length > 0 && (
          <button type="button" onClick={suggest} disabled={ai.loading} className={smallAIButton}>
            {ai.loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" /> : <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />}
            {ai.loading ? 'Thinking...' : result ? 'Suggest Again' : 'Which Skill Should I Add?'}
          </button>
        )}
      </div>
      {loading ? (
        <p role="status" className="text-xs text-slate-900">Loading waiting interviews...</p>
      ) : demand.length === 0 ? (
        <p className="text-xs text-slate-900">{requests.length === 0 ? 'No candidates are waiting for an interviewer right now.' : 'Your profiles already cover every skill that waiting candidates booked.'}</p>
      ) : (
        <ul className="flex flex-wrap gap-2">
          {demand.slice(0, 10).map((d) => (
            <li key={d.skill} className="inline-flex items-center gap-2 pl-3 pr-1 py-0.5 rounded-full bg-slate-50 border border-slate-200 text-xs font-bold text-slate-900">
              <span>{d.skill} <span className="font-medium">({d.waiting} waiting)</span></span>
              {onAdd ? (
                <button type="button" onClick={() => onAdd(d.skill)} aria-label={`Add ${d.skill} as a new profile`} className="min-h-7 py-1 px-3 text-xs inline-flex items-center gap-1 rounded-full bg-[#0085F7] hover:bg-[#0085F7]/90 text-white font-bold transition-colors">
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  Add
                </button>
              ) : <span className="pr-2" />}
            </li>
          ))}
        </ul>
      )}
      {ai.error && <p role="alert" className="text-xs font-medium text-rose-600 bg-rose-50 border border-rose-100 rounded-xl px-4 py-2.5">{ai.error}</p>}
      {result && !ai.error && !ai.loading && (
        <div className="space-y-3 pt-3 border-t border-slate-100 text-sm">
          <p className="text-slate-900">{result.summary}</p>
          <ul className="space-y-2">
            {result.picks.map((p) => (
              <li key={p.skill} className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 mt-0.5 shrink-0" aria-hidden="true" />
                <span className="text-slate-900"><strong>{p.skill}:</strong> {p.reason}</span>
              </li>
            ))}
          </ul>
          <p className="text-xs text-slate-900">Use "Add" next to a skill above, or add it as a second skill in a profile you have.</p>
        </div>
      )}
    </section>
  );
}

