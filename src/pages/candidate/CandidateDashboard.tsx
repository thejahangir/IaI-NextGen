import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Tabs } from '@base-ui/react/tabs';
import { Award, Briefcase, Calendar, CheckCircle, ChevronRight, Clock, Eye, Lightbulb, ListTodo, Sparkles, Star, Target, TrendingUp, Video, XCircle, Zap, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import SkillScores from '../../components/SkillScores';
import InterviewPrep, { type PrepSkill } from '../../components/InterviewPrep';
import ImprovementPlan from '../../components/ImprovementPlan';
import InterviewActions from '../../components/InterviewActions';
import JobMatchCoach, { type JobMatchCoachInput } from '../../components/JobMatchCoach';
import { CramSheetPanel, ScorecardDebriefPanel, SkillRoiPanel, SkillRoiTriggerCard } from '../../components/CandidateAICoaches';
import { useMyApplications } from '../../lib/applications';
import { useAuth } from '../../lib/auth';
import { mySkills } from '../../lib/candidateSkills';
import { isUpcoming, ratingHistory, skillFeedback, timeText, useMyInterviews, type MyInterview, type SkillFeedback } from '../../lib/interviews';
import { skillKey } from '../../lib/skills';
import { profileStrength, useProfile, type Profile } from '../../lib/profile';
import { experienceText, locationText, rankJobs, useOpenJobs, type Job } from '../../lib/jobs';
import ResumeSpotlightCard from '../../components/ResumeSpotlightCard';
import CandidateTalentCard from '../../components/CandidateTalentCard';
import { CompareJobsPanel, RatingChangePanel } from '../../components/CandidateDashboardAI';
import { candidateFacts } from '../../components/CandidateJobAI';
import { callAI, useAI } from '../../lib/ai';
import type { Application } from '../../lib/applications';
import { supabase, formatRelativeTime } from '../../../lib/supabase';

const CHECKLIST = ['Camera and microphone work', 'Quiet place, stable internet', 'Resume open and up to date'];

/** What the AI needs to write practice questions: the booked skills and past feedback on them. */
const prepSkills = (interview: MyInterview, skills: SkillFeedback[]): PrepSkill[] =>
  interview.skills.map((name) => {
    const past = skills.find((s) => skillKey(s.name) === skillKey(name));
    return past ? { name, score: past.score, workOn: past.workOn.slice(0, 300) } : { name };
  });

/** Feedback on every skill that is not at the top score yet, weakest first. */
const planSkills = (skills: SkillFeedback[]): PrepSkill[] =>
  skills
    .filter((s) => s.score < 5)
    .sort((a, b) => a.score - b.score)
    .slice(0, 6)
    .map(({ name, score, workOn }) => ({ name, score, workOn: workOn.slice(0, 300) }));

const APPLICATION_STAGE: Record<string, number> = { 'Applied': 1, 'In Review': 2, 'Interview Scheduled': 3, 'Selected': 4, 'Not Selected': 4 };
const STAGE_NAMES = ['Applied', 'In review', 'Interview', 'Decision'];

// Same card, button and heading styles as the other candidate pages.
const focusRing = 'outline-none focus-visible:ring-3 focus-visible:ring-brand/40';
const card = 'bg-white rounded-3xl shadow-sm border border-slate-200/60';
const heading = 'text-xl font-bold text-slate-800 flex items-center gap-2';
const primaryButton = `inline-flex w-full sm:w-auto items-center justify-center gap-2 min-h-9 py-1.5 px-4 text-sm bg-brand hover:bg-brand/90 text-white rounded-xl font-bold transition-all shadow-sm shadow-brand/20 ${focusRing}`;
const secondaryButton = `inline-flex items-center justify-center gap-2 min-h-9 py-1.5 px-4 text-sm bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 rounded-xl font-bold transition-colors ${focusRing}`;
const textLink = `inline-flex items-center gap-1 rounded text-sm font-bold text-blue-600 hover:underline underline-offset-4 ${focusRing}`;

const dayText = (d: Date) => {
  const days = Math.round((new Date(d).setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / 86_400_000);
  if (days === 0) return 'Today';
  if (days === 1) return 'Tomorrow';
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
};

const countdownText = (at: Date, now: number) => {
  const minutes = Math.ceil((at.getTime() - now) / 60_000);
  if (minutes <= 0) return 'Your interview has started';
  if (minutes < 60) return `Starts in ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `Starts in ${hours} h${minutes % 60 ? ` ${minutes % 60} min` : ''}`;
  return `Starts ${dayText(at).replace('Tomorrow', 'tomorrow')}`;
};

/** Midnight belongs to the night before, so 00:00 on the 28th reads "Tonight" on the 27th, not "Tomorrow, 12:00 am". */
const slotText = (at: Date) => {
  if (at.getHours() !== 0 || at.getMinutes() !== 0) return `${dayText(at)}, ${timeText(at)}`;
  const night = dayText(new Date(at.getTime() - 60_000));
  return `${night === 'Today' ? 'Tonight' : night === 'Tomorrow' ? 'Tomorrow night' : `${night} night`}, 12:00 midnight`;
};

const whenText = (i: MyInterview) => `${slotText(i.at)}${i.interviewer ? ` with ${i.interviewer}` : ''}`;

/** An interview this close goes to the top of the page. */
const isSoon = (i: MyInterview) => i.at.getTime() - Date.now() < 36 * 3_600_000;

const listText = (items: string[]) =>
  items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;

type ProfileViewItem = { id: string; company: string; designation: string; jobCode: string; hasAccess: boolean; viewedAt: string };

export default function CandidateDashboard() {
  const { user } = useAuth();
  const [views, setViews] = useState<ProfileViewItem[]>([]);

  useEffect(() => {
    let query = supabase
      .from('candidate_profile_views')
      .select('id, company_name, designation, job_code, has_access, viewed_at')
      .order('viewed_at', { ascending: false });
    if (user?.id) {
      query = query.or(`candidate_account_id.eq.${user.id},candidate_account_id.is.null`);
    }
    query.then(({ data }) => {
      setViews(
        (data ?? []).map((v: any) => ({
          id: v.id,
          company: v.company_name,
          designation: v.designation,
          jobCode: v.job_code || 'REQ',
          hasAccess: Boolean(v.has_access),
          viewedAt: formatRelativeTime(v.viewed_at),
        }))
      );
    });
  }, [user?.id]);
  const interviews = useMyInterviews();
  const upcoming = interviews.items.filter(isUpcoming).reverse();
  const past = interviews.items.filter((i) => !isUpcoming(i));
  const { profile, setProfile, error: profileError, reload: reloadProfile } = useProfile();
  const applications = useMyApplications(user?.id ?? '');
  const openJobs = useOpenJobs();
  // Jobs the candidate applied for are in My applications already.
  const newJobs = openJobs.jobs.filter((job) => !applications.items.some((a) => a.job.id === job.id));
  const firstName = user?.name.split(' ')[0];
  const skills = skillFeedback(interviews.items, profile?.primarySkill ?? '');
  const history = ratingHistory(interviews.items);
  const weakest = skills.reduce((low, s) => (!low || s.score < low.score ? s : low), null as SkillFeedback | null);
  const [roiOpen, setRoiOpen] = useState(false);
  const [ratingOpen, setRatingOpen] = useState(false);
  const [compareOpen, setCompareOpen] = useState(false);
  const rating = history.length > 0 ? history[history.length - 1] : null;
  const facts = candidateFacts(profile, rating, skills.filter((s) => s.score >= 4).map((s) => `${s.name}: ${s.score} of 5`));
  const [matchCoachJob, setMatchCoachJob] = useState<JobMatchCoachInput | null>(null);
  const [matchCoachOpen, setMatchCoachOpen] = useState(false);
  const topMatchJob = rankJobs(newJobs.length > 0 ? newJobs : openJobs.jobs, mySkills(profile))[0]?.job;
  // Nothing is said about interviews until they are loaded, so nobody is asked to book a first one by mistake.
  const loaded = interviews.items.length > 0 || (!interviews.loading && !interviews.error);
  const resumeCard = (
    <ResumeSpotlightCard
      profile={profile}
      profileError={profileError}
      onReloadProfile={reloadProfile}
      onChange={(resume) => profile && setProfile({ ...profile, ...resume })}
    />
  );
  // On the day of an interview it comes first, above the resume.
  const interviewFirst = upcoming.length > 0 && isSoon(upcoming[0]);

  return (
    <div className="w-full space-y-8 text-slate-800">
      <div>
        <h1 className="text-3xl font-bold font-heading text-slate-800">Hello, {firstName}</h1>
        <p className="text-slate-900 mt-2">Your next interview, skills and applications in one place.</p>
      </div>

      {!interviewFirst && resumeCard}

      {!loaded ? (
        <section className={cn(card, 'p-6 md:p-8')}>
          <p role={interviews.error ? 'alert' : 'status'} className="text-slate-900">{interviews.error || 'Loading your interviews...'}</p>
          {interviews.error && <button type="button" onClick={interviews.reload} className={cn(textLink, 'mt-2 min-h-10')}>Try Again</button>}
        </section>
      ) : upcoming.length > 0 ? (
        <NextInterview key={upcoming[0].id} interview={upcoming[0]} skills={skills} designation={profile?.designation ?? ''} onChanged={interviews.reload} />
      ) : (
        <BookInterview first={past.length === 0} />
      )}
      {interviewFirst && resumeCard}
      <ToDo
        profile={profile}
        weakest={weakest && weakest.score < 5 ? weakest : null}
        viewer={views.find((v) => newJobs.some((job) => job.company === v.company))}
        topJob={topMatchJob}
        upcoming={upcoming[0]}
        pastCount={past.length}
        interviewsLoaded={loaded}
        rating={rating}
        applications={applications.items}
        openJobs={openJobs.jobs}
        skills={mySkills(profile)}
        onCheckTopJob={(job) => {
          setMatchCoachJob({
            id: job.id,
            title: job.jobTitle,
            company: job.company,
            experience: experienceText(job),
            skills: job.skills,
            description: job.description,
          });
          setMatchCoachOpen(true);
        }}
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-start">
        <div className="lg:col-span-2 space-y-8 min-w-0">
          {loaded && (skills.length > 0 ? <MySkills skills={skills} history={history} onExplainRating={() => setRatingOpen(true)} /> : <NoRating />)}
          {loaded && <MyInterviews upcoming={upcoming} past={past} onChanged={interviews.reload} />}
        </div>
        <div className="space-y-8 min-w-0">
          <Applications {...applications} onCompare={() => setCompareOpen(true)} />
          {user?.id && loaded && <CandidateTalentCard accountId={user.id} rating={rating} />}
          <MatchingJobs
            {...openJobs}
            jobs={newJobs}
            mySkills={mySkills(profile)}
            onExplain={(job) => {
              setMatchCoachJob(job);
              setMatchCoachOpen(true);
            }}
          />
          <SkillRoiTriggerCard jobsCount={openJobs.jobs.length} onOpen={() => setRoiOpen(true)} />
          <ProfileViews views={views} />
        </div>
      </div>

      <SkillRoiPanel open={roiOpen} onOpenChange={setRoiOpen} candidateSkills={mySkills(profile)} openJobs={openJobs.jobs} />
      <JobMatchCoach open={matchCoachOpen} onOpenChange={setMatchCoachOpen} job={matchCoachJob} />
      <RatingChangePanel open={ratingOpen} onOpenChange={setRatingOpen} interviews={interviews.items} />
      <CompareJobsPanel open={compareOpen} onOpenChange={setCompareOpen} applications={applications.items} facts={facts} currentPay={profile?.currentPay ?? ''} />
    </div>
  );
}

function NextInterview({ interview, skills, designation, onChanged }: { key?: string; interview: MyInterview; skills: SkillFeedback[]; designation: string; onChanged: () => void }) {
  const [now, setNow] = useState(Date.now);
  const [checked, setChecked] = useState([] as string[]);
  const [prepOpen, setPrepOpen] = useState(false);
  const [cramOpen, setCramOpen] = useState(false);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 15_000);
    return () => clearInterval(timer);
  }, []);

  // An interviewer can pick up the interview or change the link at any time.
  useEffect(() => {
    window.addEventListener('focus', onChanged);
    return () => window.removeEventListener('focus', onChanged);
  }, []);

  return (
    <>
      <section aria-labelledby="next-interview" className="bg-gradient-to-br from-blue-50 to-indigo-50 rounded-3xl p-6 md:p-8 shadow-sm border border-blue-100 grid gap-6 md:grid-cols-[minmax(0,1fr)_minmax(240px,340px)] md:items-center">
        <div>
          <h2 id="next-interview" className="text-sm font-bold text-blue-600">Next interview</h2>
          <p className="mt-1 text-3xl sm:text-4xl font-bold font-heading">{countdownText(interview.at, now)}</p>
          <p className="mt-3 text-lg font-semibold">
            {whenText(interview)}
          </p>
          <p className="mt-1 text-slate-900">{listText(interview.skills)}</p>
          {!interview.interviewer && <p className="mt-3 text-sm text-slate-900">We are finding an interviewer for you. The meeting link appears here as soon as one is confirmed.</p>}
          {interview.note && (
            <div className="mt-4 rounded-2xl bg-white border border-blue-100 p-4">
              <p className="text-sm font-bold text-slate-900">Message from your interviewer{interview.noteAt ? `, ${interview.noteAt.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}` : ''}</p>
              <p className="mt-1 text-sm text-slate-900 whitespace-pre-line">{interview.note}</p>
            </div>
          )}
          <div className="mt-6 flex flex-wrap gap-3">
            {interview.meetingLink && (
              <a href={interview.meetingLink} target="_blank" rel="noreferrer" className={primaryButton}>
                <Video className="w-5 h-5" aria-hidden="true" />
                Join Meeting
              </a>
            )}
            <button
              type="button"
              aria-haspopup="dialog"
              onClick={() => setPrepOpen(true)}
              className={cn(secondaryButton, 'w-full sm:w-auto')}
            >
              <Lightbulb className="w-5 h-5 text-brand-strong" aria-hidden="true" />
              Practise Questions
            </button>
            <button
              type="button"
              aria-haspopup="dialog"
              onClick={() => setCramOpen(true)}
              className={cn(secondaryButton, 'w-full sm:w-auto')}
            >
              <Zap className="w-5 h-5 text-amber-500" aria-hidden="true" />
              Quick Revision Notes
            </button>
          </div>
          <InterviewActions interview={interview} canChange={interview.at.getTime() > now} onChanged={onChanged} />
        </div>
        <fieldset className="bg-white rounded-2xl border border-blue-100 p-5">
          <legend className="sr-only">Before you join</legend>
          <p className="font-bold" aria-hidden="true">Before you join</p>
          <div className="mt-2">
            {CHECKLIST.map((item) => (
              <label key={item} className="flex min-h-11 cursor-pointer items-center gap-3 text-sm text-slate-900">
                <input
                  type="checkbox"
                  checked={checked.includes(item)}
                  onChange={() => setChecked((all) => (all.includes(item) ? all.filter((i) => i !== item) : [...all, item]))}
                  className={cn('w-5 h-5 shrink-0 rounded accent-brand', focusRing)}
                />
                {item}
              </label>
            ))}
          </div>
          <Link to="/dashboard/candidate/interview-tips" className={cn(textLink, 'mt-2')}>
            <Lightbulb className="w-4 h-4" aria-hidden="true" />
            Read Interview Tips
          </Link>
        </fieldset>
      </section>
      <InterviewPrep open={prepOpen} onOpenChange={setPrepOpen} interviewId={interview.id} skills={prepSkills(interview, skills)} />
      <CramSheetPanel open={cramOpen} onOpenChange={setCramOpen} interviewId={interview.id} skills={prepSkills(interview, skills)} designation={designation} />
    </>
  );
}

function BookInterview({ first }: { first: boolean }) {
  return (
    <section className="bg-gradient-to-br from-blue-50 to-indigo-50 rounded-3xl p-6 md:p-8 shadow-sm border border-blue-100">
      <h2 className="text-3xl font-bold font-heading">{first ? 'Book your first interview' : 'Book your next interview'}</h2>
      <p className="mt-2 max-w-xl text-slate-900">Choose a time and your skills. An expert interviewer scores each skill and tells you what to work on.</p>
      <Link to="/dashboard/candidate/schedule" className={cn(primaryButton, 'mt-6')}>
        <Calendar className="w-5 h-5" aria-hidden="true" />
        Book Interview
      </Link>
    </section>
  );
}

interface ToDoItem {
  /** Lets the AI choose steps without inventing new ones. */
  id: string;
  title: string;
  detail: string;
  to?: string;
  onClick?: () => void;
  isAI?: boolean;
  /** How soon it should be done: sets the colour and the small label. */
  level: Urgency;
}

type Urgency = 'now' | 'week' | 'later';
const URGENCY: Record<Urgency, { text: string; bar: string; label: string }> = {
  now: { text: 'Do Today', bar: 'bg-red-500', label: 'text-red-700' },
  week: { text: 'This Week', bar: 'bg-amber-400', label: 'text-amber-700' },
  later: { text: 'When You Can', bar: 'bg-brand', label: 'text-blue-700' },
};

interface StepPlan {
  /** The ids of the options, so a plan is not shown for options that changed. */
  key: string;
  summary: string;
  steps: { id: string; why: string }[];
}

const STEPS_FALLBACK = 'Could not plan your steps right now. Please try again.';
const PLAN_STORE = 'iai_next_steps';
const daysSince = (iso: string) => Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);

function savedPlan(key: string): StepPlan | null {
  try {
    const plan = JSON.parse(sessionStorage.getItem(PLAN_STORE) ?? 'null') as StepPlan | null;
    return plan?.key === key ? plan : null;
  } catch {
    return null;
  }
}

function ToDo({
  profile,
  weakest,
  viewer,
  topJob,
  onCheckTopJob,
  upcoming,
  pastCount,
  interviewsLoaded,
  rating,
  applications,
  openJobs,
  skills,
}: {
  profile: Profile | null;
  weakest: SkillFeedback | null;
  viewer?: ProfileViewItem;
  topJob?: Job;
  onCheckTopJob?: (job: Job) => void;
  upcoming?: MyInterview;
  pastCount: number;
  /** False while interviews load or when they failed to load. */
  interviewsLoaded: boolean;
  rating: number | null;
  applications: Application[];
  openJobs: Job[];
  skills: string[];
}) {
  const strength = profile ? profileStrength(profile) : 100;
  const daysToInterview = upcoming ? Math.max(0, Math.round((upcoming.at.getTime() - Date.now()) / 86_400_000)) : null;
  const waiting = applications
    .filter((a) => ['Applied', 'In Review'].includes(a.status) && daysSince(a.appliedAt) >= 7)
    .sort((a, b) => a.appliedAt.localeCompare(b.appliedAt))[0];
  // The skill most open jobs ask for that is not in the profile yet.
  const mine = new Set(skills.map(skillKey));
  const demand = new Map<string, number>();
  for (const job of openJobs) for (const s of job.skills) if (!mine.has(skillKey(s))) demand.set(s, (demand.get(s) ?? 0) + 1);
  const gap = [...demand.entries()].sort((a, b) => b[1] - a[1])[0];

  // In the usual order. Without AI the first 3 are shown.
  const rawItems: Array<ToDoItem | false | undefined | null> = [
    upcoming && daysToInterview !== null && daysToInterview <= 7 && {
      id: 'prepare',
      title: `Prepare for ${listText(upcoming.skills.slice(0, 2))}`,
      detail: `Your interview is ${slotText(upcoming.at).split(',')[0].replace(/^T/, 't')}. Practise or read your quick revision notes.`,
      level: daysToInterview <= 1 ? 'now' : 'week',
      onClick: () => document.getElementById('next-interview')?.scrollIntoView({ behavior: 'smooth', block: 'center' }),
    },
    strength < 100 && {
      id: 'profile',
      title: 'Finish your profile',
      detail: `${strength}% done`,
      level: 'week',
      to: '/dashboard/candidate/profile',
    },
    weakest && {
      id: 'improve',
      title: `Improve ${weakest.name}`,
      detail: `Your lowest score, ${weakest.score} of 5. Book another interview.`,
      level: 'later',
      to: '/dashboard/candidate/schedule',
    },
    interviewsLoaded && !upcoming && !weakest && {
      id: 'book',
      title: pastCount === 0 ? 'Book your first interview' : 'Book your next interview',
      detail: 'A rating helps recruiters trust your skills.',
      level: 'week',
      to: '/dashboard/candidate/schedule',
    },
    waiting && {
      id: 'follow-up',
      title: `Check on ${waiting.job.jobTitle}`,
      detail: `${waiting.status} for ${daysSince(waiting.appliedAt)} days at ${waiting.job.company}.`,
      level: 'week',
      to: '/dashboard/candidate/apply?tab=applied',
    },
    viewer && {
      id: 'viewer',
      title: `Apply to ${viewer.company}`,
      detail: `They viewed your profile ${viewer.viewedAt} and are hiring.`,
      level: 'week',
      to: '/dashboard/candidate/apply',
    },
    gap && gap[1] >= 2 && {
      id: 'skill-gap',
      title: `Add ${gap[0]} if you know it`,
      detail: `${gap[1]} open jobs ask for it.`,
      level: 'later',
      to: '/dashboard/candidate/profile',
    },
    topJob && onCheckTopJob && {
      id: 'tailor',
      title: `Get ready for ${topJob.jobTitle}`,
      detail: `See how well you match the job at ${topJob.company} before you apply.`,
      onClick: () => onCheckTopJob(topJob),
      isAI: true,
      level: 'later',
    },
  ];
  const options = rawItems.filter((item): item is ToDoItem => Boolean(item));
  const key = options.map((o) => o.id).join(',');
  const [plan, setPlan] = useState(null as StepPlan | null);
  const ai = useAI(STEPS_FALLBACK);
  // The saved plan is read again once the data has loaded, so it is kept after a reload.
  const current = plan?.key === key ? plan : savedPlan(key);
  const items = current
    ? current.steps.flatMap(({ id, why }) => {
      const item = options.find((o) => o.id === id);
      return item ? [{ ...item, detail: why, isAI: true }] : [];
    })
    : options.slice(0, 3);
  if (options.length === 0) return null;

  const planSteps = () =>
    ai.run(async () => {
      const { nextSteps } = await callAI({
        nextSteps: {
          options: options.map(({ id, title, detail }) => ({ id, title, detail })),
          facts: {
            profileComplete: `${strength}%`,
            ...(interviewsLoaded && { interviewsDone: pastCount }),
            ...(rating !== null && { overallRating: rating }),
            ...(daysToInterview !== null && { daysToNextInterview: daysToInterview }),
            applications: applications.length,
            openJobs: openJobs.length,
          },
        },
      }, STEPS_FALLBACK);
      const next = { key, summary: nextSteps.summary, steps: nextSteps.steps };
      setPlan(next);
      try {
        sessionStorage.setItem(PLAN_STORE, JSON.stringify(next));
      } catch {
        // The plan still shows; it is only not kept.
      }
    });

  return (
    <section aria-labelledby="todo">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h2 id="todo" className={heading}>
          <ListTodo className="w-5 h-5 text-brand-strong" aria-hidden="true" />
          My next steps
        </h2>
        {current ? (
          <button
            type="button"
            onClick={() => {
              try {
                sessionStorage.removeItem(PLAN_STORE);
              } catch {
                // Nothing was kept.
              }
              setPlan({ key: '', summary: '', steps: [] });
            }}
            className={textLink}
          >
            Show the Usual List
          </button>
        ) : options.length > 1 && (
          <button type="button" onClick={planSteps} disabled={ai.loading} aria-disabled={ai.loading} className={textLink}>
            <Sparkles className={cn('w-4 h-4', ai.loading && 'animate-pulse')} aria-hidden="true" />
            {ai.loading ? 'Planning...' : 'Plan My Week'}
          </button>
        )}
      </div>
      {ai.error && <p role="alert" className="mt-2 text-sm text-red-600">{ai.error}</p>}
      {current && <p role="status" className="mt-2 text-sm text-slate-900">{current.summary}</p>}
      <ul className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-3">
        {items.map((item) => {
          const content = (
            <>
              <span className={cn('w-1.5 self-stretch shrink-0 rounded-full', URGENCY[item.level].bar)} aria-hidden="true" />
              <span className="min-w-0 flex-1">
                <span className={cn('block text-xs font-bold', URGENCY[item.level].label)}>{URGENCY[item.level].text}</span>
                <span className="flex items-center gap-1.5 font-bold">
                  {item.isAI && <Sparkles className="w-4 h-4 shrink-0 text-brand-strong" aria-hidden="true" />}
                  <span className="min-w-0 sm:truncate">{item.title}</span>
                </span>
                <span className="block text-sm text-slate-900">{item.detail}</span>
              </span>
              <ChevronRight className="w-5 h-5 shrink-0 text-slate-900" aria-hidden="true" />
            </>
          );
          const itemClass = cn(card, focusRing, 'flex h-full w-full items-center gap-3.5 rounded-2xl p-5 text-left transition-all hover:shadow-md');
          return (
            <li key={item.id}>
              {item.to ? (
                <Link to={item.to} className={itemClass}>
                  {content}
                </Link>
              ) : (
                <button type="button" onClick={item.onClick} className={itemClass}>
                  {content}
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function OverallRating({ history, onExplain }: { history: number[]; onExplain: () => void }) {
  const rating = history[history.length - 1].toFixed(1);
  const stars = (className: string) => [1, 2, 3, 4, 5].map((n) => <Star key={n} className={cn('w-6 h-6 shrink-0', className)} />);

  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-amber-100 bg-amber-50 p-6 text-center">
      <p className="text-sm font-bold">Overall rating</p>
      <p className="mt-3 flex items-baseline gap-1.5">
        <span className="text-6xl font-bold font-heading leading-none">{rating}</span>
        <span className="text-lg font-bold text-slate-900">/ 5</span>
      </p>
      {/* The filled stars are cut to the exact score, so 4.2 does not look like 4. */}
      <div className="relative mt-4 w-max" aria-hidden="true">
        <div className="flex gap-1">{stars('fill-amber-100 text-amber-200')}</div>
        <div className="absolute inset-y-0 left-0 flex gap-1 overflow-hidden" style={{ width: `${Number(rating) * 20}%` }}>
          {stars('fill-amber-400 text-amber-400')}
        </div>
      </div>
      <p className="mt-3 text-sm text-slate-900">From {history.length} {history.length === 1 ? 'interview' : 'interviews'}</p>
      {history.length > 1 && <RatingProgress history={history} onExplain={onExplain} />}
    </div>
  );
}

function RatingProgress({ history, onExplain }: { history: number[]; onExplain: () => void }) {
  const change = Number((history[history.length - 1] - history[0]).toFixed(1));
  const text =
    change > 0 ? `Up ${change} since your first interview`
    : change < 0 ? `Down ${-change} since your first interview`
    : 'Same as your first interview';

  // The chart covers at least one full point, so a small change does not look like a big one.
  const low = Math.min(...history);
  const span = Math.max(1, Math.max(...history) - low);
  const points = history.map((r, i) => [4 + (i * 152) / (history.length - 1), 36 - ((r - low) / span) * 32]);
  const [endX, endY] = points[points.length - 1];

  return (
    <div className="mt-4 w-full max-w-48 border-t border-amber-200/70 pt-4">
      <svg viewBox="0 0 160 40" className="w-full" aria-hidden="true">
        <polyline points={points.map((p) => p.join(',')).join(' ')} fill="none" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="stroke-amber-600" />
        <circle cx={endX} cy={endY} r="4" className="fill-amber-600" />
      </svg>
      <p className={cn('mt-2 text-sm font-bold', change > 0 ? 'text-emerald-700' : 'text-slate-900')}>
        {change > 0 && <TrendingUp className="mr-1.5 inline w-4 h-4 align-text-bottom" aria-hidden="true" />}
        {text}
      </p>
      <button type="button" aria-haspopup="dialog" onClick={onExplain} className={cn(textLink, 'mt-2 min-h-10')}>
        <Sparkles className="w-4 h-4" aria-hidden="true" />
        Why It Changed
      </button>
    </div>
  );
}

function NoRating() {
  return (
    <section aria-labelledby="my-skills" className={cn(card, 'p-6 md:p-8')}>
      <h2 id="my-skills" className={heading}>
        <Award className="w-5 h-5 text-brand-strong" aria-hidden="true" />
        My skills and Rating
      </h2>
      <p className="mt-3 text-slate-900">Your rating and feedback for each skill appear here after your first interview.</p>
    </section>
  );
}

function MySkills({ skills, history, onExplainRating }: { skills: SkillFeedback[]; history: number[]; onExplainRating: () => void }) {
  const [selected, setSelected] = useState(skills[0].name);
  const [planOpen, setPlanOpen] = useState(false);
  const [debriefOpen, setDebriefOpen] = useState(false);
  const index = Math.max(0, skills.findIndex((s) => s.name === selected));
  const plan = planSkills(skills);
  const skill = skills[index];

  return (
    <section aria-labelledby="my-skills" className={cn(card, 'p-6 md:p-8')}>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h2 id="my-skills" className={heading}>
          <Award className="w-5 h-5 text-brand-strong" aria-hidden="true" />
          My skills and Rating
        </h2>
        <div className="flex flex-wrap items-center gap-4">
          <button type="button" aria-haspopup="dialog" onClick={() => setDebriefOpen(true)} className={textLink}>
            <Sparkles className="w-4 h-4" aria-hidden="true" />
            Why this score?
          </button>
          {plan.length > 0 && (
            <button type="button" aria-haspopup="dialog" onClick={() => setPlanOpen(true)} className={textLink}>
              <Sparkles className="w-4 h-4" aria-hidden="true" />
              Improvement Plan
            </button>
          )}
        </div>
      </div>
      <ImprovementPlan open={planOpen} onOpenChange={setPlanOpen} skills={plan} />
      <ScorecardDebriefPanel open={debriefOpen} onOpenChange={setDebriefOpen} skills={skills.slice(0, 6).map(({ name, score, workOn }) => ({ name, score, workOn: workOn.slice(0, 300) }))} />
      <div className="@container mt-5">
        <div className="grid gap-5 @lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
          <OverallRating history={history} onExplain={onExplainRating} />
          <SkillScores skills={skills} selected={skill.name} onSelect={setSelected} panelId="skill-feedback" />
          <div
            id="skill-feedback"
            role="tabpanel"
            tabIndex={0}
            aria-labelledby={`skill-feedback-tab-${index}`}
            className={cn('@lg:col-span-2 rounded-2xl bg-slate-50 border border-slate-100 p-5', focusRing)}
          >
            <h3 className="font-bold">{skill.name} feedback</h3>
            <p className="mt-0.5 text-sm text-slate-900">Latest, from {skill.from}</p>
            <dl className="mt-4 grid gap-4 @lg:grid-cols-2 @lg:gap-8">
              <div>
                <dt className="text-sm font-bold text-emerald-600">What went well</dt>
                <dd className="mt-0.5 text-sm text-slate-900 leading-relaxed whitespace-pre-line">{skill.didWell || 'No written feedback.'}</dd>
              </div>
              <div>
                <dt className="text-sm font-bold text-red-600">What to work on</dt>
                <dd className="mt-0.5 text-sm text-slate-900 leading-relaxed whitespace-pre-line">{skill.workOn || 'No written feedback.'}</dd>
              </div>
            </dl>
          </div>
        </div>
      </div>
    </section>
  );
}

/** What to show for an interview that is over. */
function result(i: MyInterview): { text: string; icon: LucideIcon; className: string } {
  if (i.status === 'cancelled') return { text: 'Cancelled', icon: XCircle, className: 'text-slate-900' };
  if (i.status === 'no_show') return { text: 'Missed', icon: XCircle, className: 'text-red-600' };
  if (i.rating !== null) return { text: `${i.rating} / 5`, icon: Star, className: 'text-slate-800 [&>svg]:fill-amber-400 [&>svg]:text-amber-400' };
  if (!i.interviewer) return { text: 'Not held', icon: XCircle, className: 'text-slate-900' };
  return { text: 'In review', icon: Clock, className: 'text-slate-900' };
}

function MyInterviews({ upcoming, past, onChanged }: { upcoming: MyInterview[]; past: MyInterview[]; onChanged: () => void }) {
  const tab = cn('px-6 py-2 rounded-lg text-sm font-bold text-slate-900 transition-all hover:text-brand-strong data-[active]:bg-white data-[active]:text-brand-strong data-[active]:shadow-sm', focusRing);

  return (
    <section aria-labelledby="my-interviews" className={cn(card, 'p-6 md:p-8')}>
      <Tabs.Root defaultValue={upcoming.length === 0 && past.length > 0 ? 'completed' : 'upcoming'}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="my-interviews" className={heading}>
            <Calendar className="w-5 h-5 text-brand-strong" aria-hidden="true" />
            My interviews
          </h2>
          <Link to="/dashboard/candidate/schedule" className={cn(secondaryButton, 'min-h-7 py-1 px-3 text-xs')}>
            <Calendar className="w-4 h-4 text-brand-strong" aria-hidden="true" />
            {upcoming.length + past.length > 0 ? 'Book Another Interview' : 'Book an Interview'}
          </Link>
        </div>
        <div className="mt-4">
          <Tabs.List aria-labelledby="my-interviews" className="flex p-1 bg-slate-100/80 rounded-xl border border-slate-200/60">
            <Tabs.Tab value="upcoming" className={tab}>Upcoming</Tabs.Tab>
            <Tabs.Tab value="completed" className={tab}>Completed</Tabs.Tab>
          </Tabs.List>
        </div>

        <Tabs.Panel value="upcoming" className="mt-3 outline-none">
          {upcoming.length > 0 ? (
            <ul className="divide-y divide-slate-100">
              {upcoming.map((i, n) => (
                // The next interview has these actions at the top of the page.
                <InterviewRow key={i.id} interview={i} actions={n > 0 && <InterviewActions interview={i} canChange={i.at.getTime() > Date.now()} onChanged={onChanged} />}>
                  {n === 0 ? (
                    <span className="rounded-full bg-blue-50 border border-blue-100 px-2.5 py-0.5 text-xs font-bold text-brand-strong">Next</span>
                  ) : i.meetingLink ? (
                    <a href={i.meetingLink} target="_blank" rel="noreferrer" className={cn(textLink, 'min-h-10')} aria-label={`Meeting link for ${dayText(i.at)}, ${timeText(i.at)}`}>
                      Join Meeting
                    </a>
                  ) : (
                    <span className="text-sm text-slate-900">Finding an interviewer</span>
                  )}
                </InterviewRow>
              ))}
            </ul>
          ) : (
            <p className="py-4 text-slate-900">No interviews booked.</p>
          )}
        </Tabs.Panel>

        <Tabs.Panel value="completed" className="mt-3 outline-none">
          {past.length > 0 ? (
            <ul className="divide-y divide-slate-100">
              {past.map((i) => {
                const { text, icon: Icon, className } = result(i);
                return (
                  <InterviewRow key={i.id} interview={i}>
                    <span className={cn('inline-flex items-center gap-1.5 text-sm font-bold', className)}>
                      <Icon className="w-4 h-4" aria-hidden="true" />
                      {text}
                    </span>
                  </InterviewRow>
                );
              })}
            </ul>
          ) : (
            <p className="py-4 text-slate-900">Your results appear here after your first interview.</p>
          )}
        </Tabs.Panel>
      </Tabs.Root>
    </section>
  );
}

function InterviewRow({ interview, actions, children }: { key?: string; interview: MyInterview; actions?: ReactNode; children: ReactNode }) {
  return (
    <li className="py-4">
      <div className="flex items-center justify-between gap-4">
      <div className="min-w-0">
        <p className="font-bold">{listText(interview.skills)}</p>
        <p className="text-sm text-slate-900">{whenText(interview)}</p>
      </div>
      <div className="shrink-0">{children}</div>
      </div>
      {actions}
    </li>
  );
}

function SideSection({ title, icon: Icon, to, linkText, children }: { title: string; icon: LucideIcon; to?: string; linkText?: string; children: ReactNode }) {
  return (
    <section className={cn(card, 'p-6')}>
      <div className="flex items-center justify-between gap-4">
        <h2 className="text-lg font-bold text-slate-800 flex items-center gap-2">
          <Icon className="w-5 h-5 text-brand-strong" aria-hidden="true" />
          {title}
        </h2>
        {to && <Link to={to} className={textLink}>{linkText}</Link>}
      </div>
      {children}
    </section>
  );
}

function Applications({ items, loading, error, reload, onCompare }: ReturnType<typeof useMyApplications> & { onCompare: () => void }) {
  const comparable = items.filter((a) => a.status !== 'Not Selected').length >= 2;
  return (
    <SideSection title="My applications" icon={Briefcase} to="/dashboard/candidate/apply?tab=applied" linkText="View All">
      {comparable && (
        <button type="button" aria-haspopup="dialog" onClick={onCompare} className={cn(textLink, 'mt-2 min-h-10')}>
          <Sparkles className="w-4 h-4" aria-hidden="true" />
          Compare Two Jobs
        </button>
      )}
      {items.length > 0 ? (
        <ul className="mt-4 space-y-4">
          {items.slice(0, 3).map(({ id, status, job }) => {
            const stage = APPLICATION_STAGE[status] ?? 1;
            const closed = status === 'Not Selected';
            return (
              <li key={id}>
                <p className="font-bold">{job.jobTitle}</p>
                <p className="text-sm text-slate-900">{job.company}</p>
                <p className={cn('mt-1 text-sm', closed ? 'text-slate-900' : 'font-bold text-brand-strong')}>{status[0] + status.slice(1).toLowerCase()}</p>
                <ol className="mt-2 grid grid-cols-4 gap-1" aria-label={`Step ${stage} of 4`}>
                  {STAGE_NAMES.map((name, n) => (
                    <li key={name} className="min-w-0">
                      <span className={cn('block h-1.5 rounded-full', n + 1 > stage ? 'bg-slate-100' : closed ? 'bg-slate-300' : 'bg-brand')} aria-hidden="true" />
                      <span className={cn('mt-1 block truncate text-xs text-slate-900', n + 1 === stage && 'font-bold')}>{name}</span>
                    </li>
                  ))}
                </ol>
              </li>
            );
          })}
        </ul>
      ) : (
        <>
          <p role={error ? 'alert' : 'status'} className="mt-3 text-sm text-slate-900">
            {loading ? 'Loading your applications...' : error || 'You have not applied for a job yet.'}
          </p>
          {error && <button type="button" onClick={reload} className={cn(textLink, 'mt-2 min-h-10')}>Try Again</button>}
        </>
      )}
    </SideSection>
  );
}

function MatchingJobs({ jobs, loading, error, reload, mySkills, onExplain }: ReturnType<typeof useOpenJobs> & { mySkills: string[]; onExplain: (job: JobMatchCoachInput) => void }) {
  const matches = rankJobs(jobs, mySkills).filter(({ shared }) => shared.length > 0).slice(0, 2);

  return (
    <SideSection title="Jobs for you" icon={Target} to="/dashboard/candidate/apply" linkText="View All">
      {matches.length > 0 ? (
        <ul className="mt-4 space-y-4">
          {matches.map(({ job, shared, missing }) => (
            <li key={job.id}>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-bold">{job.jobTitle}</p>
                  <p className="text-sm text-slate-900">{job.company}, {locationText(job)}</p>
                </div>
                <button
                  type="button"
                  onClick={() => onExplain({ id: job.id, title: job.jobTitle, company: job.company, experience: experienceText(job), skills: job.skills, description: job.description })}
                  className={cn(textLink, 'shrink-0 text-xs')}
                >
                  <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                  How Well I Fit
                </button>
              </div>
              <div className="mt-2 rounded-xl bg-slate-50 border border-slate-100 px-3.5 py-3 text-sm">
                <p className="font-bold">You match {shared.length} of {job.skills.length} skills</p>
                <p className="mt-1.5 flex gap-2 text-slate-900">
                  <CheckCircle className="mt-0.5 w-4 h-4 shrink-0 text-emerald-600" aria-hidden="true" />
                  <span>Matches {listText(shared)}</span>
                </p>
                {missing.length > 0 && (
                  <p className="mt-1 flex gap-2 text-slate-900">
                    <XCircle className="mt-0.5 w-4 h-4 shrink-0 text-slate-900" aria-hidden="true" />
                    <span>Missing {listText(missing)}</span>
                  </p>
                )}
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <>
          <p role={error ? 'alert' : 'status'} className="mt-3 text-sm text-slate-900">
            {loading ? 'Loading jobs...' : error || (mySkills.length === 0 ? 'Add your skills in My Profile to see matching jobs.' : 'No jobs match your skills right now.')}
          </p>
          {error && <button type="button" onClick={reload} className={cn(textLink, 'mt-2 min-h-10')}>Try Again</button>}
        </>
      )}
    </SideSection>
  );
}

function ProfileViews({ views }: { views: ProfileViewItem[] }) {
  return (
    <SideSection title="Who viewed you" icon={Eye} to="/dashboard/candidate/viewed" linkText="View All">
      {views.length === 0 && <p className="mt-3 text-sm text-slate-900">Nobody has viewed your profile yet.</p>}
      <ul className="mt-4 space-y-3 empty:hidden">
        {views.slice(0, 3).map((v) => (
          <li key={v.id} className="flex items-baseline justify-between gap-4">
            <span className="font-medium">{v.company}</span>
            <span className="shrink-0 text-sm text-slate-900">{v.viewedAt}</span>
          </li>
        ))}
      </ul>
    </SideSection>
  );
}
