import { useMemo, useState } from 'react';
import {
  BookOpen,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Info,
  Layers,
  RotateCcw,
  Send,
  Sparkles,
  Star,
  Video,
  Zap,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { cn } from '@/lib/utils';
import { BookedPrepRoadmap, ScheduleAIAssistantBar, ScopeBlueprintPanel } from '../../components/ScheduleAIComponents';
import { SearchableSelect } from '../../components/SearchableSelect';
import { mySkills } from '../../lib/candidateSkills';
import { bookFastInterview, bookInterview, dayLabel, firstDay, skillFeedback, useFastTimes, useInterviewSkills, useMyInterviews, useOpenTimes } from '../../lib/interviews';
import { useOpenJobs } from '../../lib/jobs';
import { useProfile } from '../../lib/profile';
import { skillKey } from '../../lib/skills';

const datePill = (value: string) => {
  const part = (options: Intl.DateTimeFormatOptions) => new Date(`${value}T00:00:00+05:30`).toLocaleDateString('en-IN', { ...options, timeZone: 'Asia/Kolkata' });
  return {
    value,
    name: value === firstDay() ? 'Tomorrow' : part({ weekday: 'short' }),
    dayNum: part({ day: '2-digit' }),
    month: part({ month: 'short' }),
  };
};

const formatReadableDate = (date: string) => (date ? dayLabel(date) : 'Not chosen');

/** Days shown in the date row at a time; the arrows move through the rest. */
const DAYS_PER_ROW = 6;
const MAX_OTHER_SKILLS = 5;
const MIN_OTHER_SKILLS = 3;

/** The interview rules the candidate agrees to. */
const RULES = [
  'Join on time. The interview lasts 60 minutes.',
  'Your camera and microphone must work, and you need a quiet place with stable internet.',
  'Answer on your own, without help from other people.',
  'If you cannot make it, change or cancel the interview from your dashboard before it starts.',
];

/** The skills as one list: the main skill first, then the others. */
const padOthers = (list: string[]) => [0, 1, 2, 3, 4].map((i) => list[i] ?? '');

export default function CandidateScheduleInterview() {
  const { profile } = useProfile();
  const skills = useInterviewSkills();
  const interviews = useMyInterviews();
  const openTimes = useOpenTimes();
  const fastTimes = useFastTimes();
  const openJobs = useOpenJobs();
  const pastScores = useMemo(
    () => skillFeedback(interviews.items, profile?.primarySkill ?? '').map((s) => ({ name: s.name, score: s.score })),
    [interviews.items, profile?.primarySkill]
  );

  const [formData, setFormData] = useState({
    date: '',
    timeSlot: '',
    primarySkill: '',
    secondarySkills: ['', '', '', '', ''],
    agreed: false,
  });
  const [scopeOpen, setScopeOpen] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [bookedFast, setBookedFast] = useState(false);
  const [error, setError] = useState('');
  const [dayPage, setDayPage] = useState(0);
  // Skills found with the search box, shown as tags next to the profile skills.
  const [extraSkills, setExtraSkills] = useState<string[]>([]);
  const [skillNote, setSkillNote] = useState('');

  const others = formData.secondarySkills.filter(Boolean);
  const chosen = [formData.primarySkill, ...others].filter(Boolean);
  // Only days and times when an interviewer is free. The first free day is open until the candidate picks one.
  const freeDays = [...new Set<string>(openTimes.items.map((t) => t.date))];
  const date = freeDays.includes(formData.date) ? formData.date : freeDays[0] ?? '';
  const slots = openTimes.items.filter((t) => t.date === date);
  // A time within the next 4 hours comes from its own list, with an interviewer already set.
  const fastSlot = fastTimes.items.find((t) => t.value === formData.timeSlot);
  const selectedSlot = fastSlot ?? slots.find((t) => t.value === formData.timeSlot);
  const selectedSlotLabel = selectedSlot?.label ?? '';
  const slotDate = fastSlot ? fastSlot.date : date;
  const chooseDate = (value: string) => setFormData((prev) => ({ ...prev, date: value, timeSlot: '' }));
  const dayPages = Math.max(1, Math.ceil(freeDays.length / DAYS_PER_ROW));
  const page = Math.min(dayPage, dayPages - 1);
  const shownDays = freeDays.slice(page * DAYS_PER_ROW, (page + 1) * DAYS_PER_ROW);

  const matchCatalog = (raw: string) => skills.items.find((item) => skillKey(item) === skillKey(raw));
  const profileSkills = profile ? mySkills(profile).map(matchCatalog).filter((x): x is string => Boolean(x)) : [];
  // The tags: the candidate's own skills, any found with search, and any already chosen.
  const tags = [...new Set([...profileSkills, ...extraSkills, ...chosen])];
  const searchOptions = skills.items.filter((name) => !tags.includes(name)).map((name) => ({ value: name, label: name }));

  const setSkills = (primary: string, list: string[]) =>
    setFormData((prev) => ({ ...prev, primarySkill: primary, secondarySkills: padOthers(list) }));

  /** Tap once to choose: the first becomes the main skill, the next ones the other skills. Tap again to remove. */
  const toggleSkill = (name: string) => {
    setSkillNote('');
    if (formData.primarySkill === name) return setSkills('', others);
    if (others.includes(name)) return setSkills(formData.primarySkill, others.filter((s) => s !== name));
    if (!formData.primarySkill) return setSkills(name, others);
    if (others.length >= MAX_OTHER_SKILLS) return setSkillNote(`You can choose up to ${MAX_OTHER_SKILLS} other skills. Tap one to remove it first.`);
    setSkills(formData.primarySkill, [...others, name]);
  };

  /** Swaps an other skill into the main place. */
  const makeMain = (name: string) =>
    setSkills(name, [...others.filter((s) => s !== name), ...(formData.primarySkill ? [formData.primarySkill] : [])].slice(0, MAX_OTHER_SKILLS));

  const canFillFromProfile = Boolean(profile && skills.items.length > 0 && mySkills(profile).length > 0);

  const handleFillFromProfile = () => {
    if (!profile || skills.items.length === 0) return;
    const primary = (profile.primarySkill && matchCatalog(profile.primarySkill)) || profileSkills[0] || '';
    const uniqueSecondary = [...new Set(profileSkills.filter((s) => s !== primary))].slice(0, MAX_OTHER_SKILLS);
    setSkillNote('');
    setFormData((prev) => ({
      ...prev,
      primarySkill: primary || prev.primarySkill,
      secondarySkills: uniqueSecondary.length > 0 ? padOthers(uniqueSecondary) : prev.secondarySkills,
    }));
  };

  const isSlotReady = Boolean(selectedSlot);
  const isPrimaryReady = formData.primarySkill !== '';
  const isSecondaryReady = others.length >= MIN_OTHER_SKILLS;
  const isFormValid = isSlotReady && isPrimaryReady && isSecondaryReady && formData.agreed;
  const stillNeeded = [
    !isSlotReady && 'Choose a time',
    !isPrimaryReady && 'Choose your main skill',
    !isSecondaryReady && `Choose ${MIN_OTHER_SKILLS - others.length} more ${MIN_OTHER_SKILLS - others.length === 1 ? 'skill' : 'skills'}`,
    !formData.agreed && 'Tick the box to agree to the interview rules',
  ].filter((x): x is string => Boolean(x));

  const steps = [
    { label: 'Choose a Time', done: isSlotReady },
    { label: 'Main Skill', done: isPrimaryReady },
    { label: 'Other Skills', done: isSecondaryReady },
    { label: 'Confirm', done: formData.agreed },
  ];

  const handleSubmit = async () => {
    if (!isFormValid || !selectedSlot || isSubmitting) return;
    setIsSubmitting(true);
    setError('');
    try {
      await (fastSlot ? bookFastInterview : bookInterview)(selectedSlot.value, chosen);
      setBookedFast(Boolean(fastSlot));
      setSubmitted(true);
    } catch (err) {
      setError((err as Error).message);
      // Someone else may have booked this time.
      void openTimes.reload();
      void fastTimes.reload();
    } finally {
      setIsSubmitting(false);
    }
  };

  if (submitted) {
    const bookedAt = new Date(selectedSlot?.value ?? Date.now() + 86_400_000);
    const daysUntil = Math.max(1, Math.ceil((bookedAt.getTime() - Date.now()) / 86_400_000));
    return (
      <div className="w-full flex flex-col items-center justify-center py-12 space-y-8">
        <div className="bg-white rounded-3xl border border-slate-200/70 shadow-sm p-8 sm:p-10 max-w-lg w-full text-center space-y-6">
          <div className="w-20 h-20 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-10 h-10" />
          </div>
          <div>
            <h2 className="text-3xl font-bold font-heading text-slate-800">Interview booked</h2>
            <p className="text-slate-900 mt-2 text-sm leading-relaxed">
              {bookedFast
                ? 'Your interviewer is already confirmed. Their name is on your dashboard, and the video link appears there as soon as they add it.'
                : 'We are finding an expert interviewer for you. Their name and your video link will appear on your dashboard as soon as they confirm.'}
            </p>
          </div>

          <div className="bg-slate-50 border border-slate-200/70 rounded-2xl p-4 text-left text-sm space-y-2">
            <div className="flex justify-between gap-2">
              <span className="text-slate-900">Date and time</span>
              <span className="font-bold text-slate-800 text-right">{formatReadableDate(slotDate)}, {selectedSlotLabel}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-900">Main skill</span>
              <span className="font-bold text-brand-strong">{formData.primarySkill}</span>
            </div>
          </div>

          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <Link to="/dashboard/candidate" className="min-h-9 py-1.5 px-4 text-sm inline-flex items-center bg-brand hover:bg-brand/90 text-white rounded-xl font-bold transition-colors">
              Go to Dashboard
            </Link>
            <button
              type="button"
              onClick={() => {
                setSubmitted(false);
                void openTimes.reload();
                void fastTimes.reload();
                setFormData({
                  date: '',
                  timeSlot: '',
                  primarySkill: '',
                  secondarySkills: ['', '', '', '', ''],
                  agreed: false,
                });
              }}
              className="min-h-9 py-1.5 px-4 text-sm bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-bold transition-colors"
            >
              Book Another
            </button>
          </div>
        </div>

        <BookedPrepRoadmap primarySkill={formData.primarySkill} skills={chosen} daysUntil={daysUntil} />
      </div>
    );
  }

  return (
    <div className="w-full space-y-8 pb-10">
      {/* Page header */}
      <div>
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-50 text-brand-strong border border-blue-100 text-sm font-bold">
          <Video className="w-4 h-4" aria-hidden="true" />
          60-minute live video interview
        </span>
        <h1 className="text-3xl font-bold font-heading text-slate-800 mt-2">Schedule Interview</h1>
        <p className="text-slate-900 mt-1">Pick a time and choose the skills you want to be tested on.</p>
      </div>

      {/* Step bar: each step is ticked once it is done */}
      <ol aria-label="Steps to book" className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {steps.map((step, n) => {
          const current = !step.done && steps.slice(0, n).every((s) => s.done);
          return (
            <li
              key={step.label}
              aria-current={current ? 'step' : undefined}
              className={cn(
                'flex items-center gap-3 rounded-2xl border px-4 py-3 bg-white transition-colors',
                step.done ? 'border-emerald-200 bg-emerald-50/60' : current ? 'border-brand ring-2 ring-brand/15' : 'border-slate-200/70'
              )}
            >
              <span
                className={cn(
                  'w-7 h-7 shrink-0 rounded-full flex items-center justify-center text-sm font-bold',
                  step.done ? 'bg-emerald-600 text-white' : current ? 'bg-brand text-white' : 'bg-slate-100 text-slate-900'
                )}
                aria-hidden="true"
              >
                {step.done ? <Check className="w-4 h-4" /> : n + 1}
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-bold text-slate-900">{step.label}</span>
                <span className={cn('block text-xs', step.done ? 'text-emerald-700 font-bold' : 'text-slate-900')}>
                  {step.done ? 'Done' : current ? 'Now' : 'Next'}
                </span>
              </span>
            </li>
          );
        })}
      </ol>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-start">
        <div className="lg:col-span-2 space-y-8">
          {/* Card 1: day row and free times */}
          <section className="bg-white rounded-3xl p-6 sm:p-8 shadow-sm border border-slate-200/70 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 bg-blue-50 text-brand-strong rounded-2xl flex items-center justify-center border border-blue-100 shrink-0">
                  <Calendar className="w-5 h-5" aria-hidden="true" />
                </div>
                <div>
                  <h2 className="text-xl font-bold text-slate-800">1. Choose a Day and Time</h2>
                  <p className="text-sm text-slate-900">Times are in India time (IST). Only times when an interviewer is free are shown.</p>
                </div>
              </div>

              {dayPages > 1 && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setDayPage(page - 1)}
                    disabled={page === 0}
                    aria-label="Earlier days"
                    title="Earlier days"
                    className="w-9 h-9 inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-900 disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDayPage(page + 1)}
                    disabled={page >= dayPages - 1}
                    aria-label="Later days"
                    title="Later days"
                    className="w-9 h-9 inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-900 disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    <ChevronRight className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              )}
            </div>

            {fastTimes.items.length > 0 && (
              <div className="rounded-2xl bg-amber-50 border border-amber-100 p-4 space-y-3">
                <div>
                  <p className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <Zap className="w-4 h-4 text-amber-600" aria-hidden="true" />
                    Need it sooner? Interview within 4 hours
                  </p>
                  <p className="text-sm text-slate-900 mt-0.5">An interviewer is free today and takes your interview straight away.</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {fastTimes.items.slice(0, 6).map((slot) => {
                    const active = formData.timeSlot === slot.value;
                    return (
                      <button
                        key={slot.value}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setFormData((prev) => ({ ...prev, timeSlot: slot.value }))}
                        className={cn(
                          'min-h-9 py-1.5 px-4 text-sm inline-flex items-center gap-2 rounded-xl border font-bold transition-colors',
                          active ? 'bg-brand text-white border-brand' : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                        )}
                      >
                        <Clock className="w-4 h-4" aria-hidden="true" />
                        {slot.date === firstDay() ? 'Tomorrow' : 'Today'}, {slot.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {openTimes.error ? (
              <p role="alert" className="text-sm text-red-600 bg-red-50 border border-red-100 rounded-xl p-3">
                {openTimes.error}{' '}
                <button type="button" onClick={openTimes.reload} className="font-bold underline">
                  Try Again
                </button>
              </p>
            ) : freeDays.length === 0 && (
              <div role="status" className="rounded-2xl bg-slate-50 border border-slate-200/70 p-5 text-sm text-slate-900">
                {openTimes.loading ? 'Loading free times...' : (
                  <>
                    <p className="font-bold text-slate-800">No interviewer is free at the moment</p>
                    <p className="mt-1">New times appear here as soon as an interviewer adds them. Please check again later.</p>
                  </>
                )}
              </div>
            )}

            <div className="empty:hidden grid grid-cols-3 sm:grid-cols-6 gap-2.5">
              {shownDays.map(datePill).map((d) => {
                const active = date === d.value;
                return (
                  <button
                    key={d.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => chooseDate(d.value)}
                    className={cn(
                      'flex flex-col items-center justify-center rounded-2xl p-3 border text-center transition-all',
                      active
                        ? 'bg-brand text-white border-brand shadow-sm shadow-brand/25'
                        : 'bg-slate-50/70 hover:bg-blue-50/50 text-slate-700 border-slate-200/80 hover:border-blue-200'
                    )}
                  >
                    <span className={cn('text-xs font-bold', active ? 'text-blue-100' : 'text-slate-900')}>
                      {d.name}
                    </span>
                    <span className="text-xl font-bold font-heading leading-tight mt-0.5">{d.dayNum}</span>
                    <span className={cn('text-xs font-medium', active ? 'text-blue-100' : 'text-slate-900')}>{d.month}</span>
                  </button>
                );
              })}
            </div>

            {slots.length > 0 && (
            <div className="space-y-3 pt-2 border-t border-slate-100">
              <p className="text-sm font-bold text-slate-700 flex items-center gap-2">
                <Clock className="w-4 h-4 text-brand-strong" aria-hidden="true" />
                Free times on {formatReadableDate(date)} <span className="text-red-500">*</span>
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {slots.map((slot) => {
                  const active = formData.timeSlot === slot.value;
                  return (
                    <button
                      key={slot.value}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setFormData((prev) => ({ ...prev, timeSlot: slot.value }))}
                      className={cn(
                        'flex items-center justify-between rounded-2xl px-4 py-3.5 border text-left transition-all',
                        active
                          ? 'bg-blue-50/80 border-brand text-brand-strong ring-2 ring-brand/20'
                          : 'bg-white hover:bg-slate-50 border-slate-200 text-slate-700'
                      )}
                    >
                      <span className="flex items-center gap-2.5 text-sm font-bold">
                        <Clock className={cn('w-4 h-4', active ? 'text-brand-strong' : 'text-slate-900')} aria-hidden="true" />
                        {slot.label}
                      </span>
                      <span
                        className={cn(
                          'w-5 h-5 rounded-full border flex items-center justify-center transition-colors',
                          active ? 'bg-brand border-brand text-white' : 'border-slate-300'
                        )}
                      >
                        {active && <Check className="w-3 h-3" aria-hidden="true" />}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
            )}
          </section>

          {/* Card 2: skills, chosen by tapping tags */}
          <section className="bg-white rounded-3xl p-6 sm:p-8 shadow-sm border border-slate-200/70 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 bg-indigo-50 text-indigo-600 rounded-2xl flex items-center justify-center border border-indigo-100 shrink-0">
                  <BookOpen className="w-5 h-5" aria-hidden="true" />
                </div>
                <div>
                  <h2 className="text-xl font-bold text-slate-800">2. Skills to Be Tested</h2>
                  <p className="text-sm text-slate-900">Tap your main skill first, then {MIN_OTHER_SKILLS} to {MAX_OTHER_SKILLS} other skills.</p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {canFillFromProfile && (
                  <button
                    type="button"
                    onClick={handleFillFromProfile}
                    className="min-h-7 py-1 px-3 text-xs inline-flex items-center gap-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-100 font-bold transition-colors"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-brand-strong" aria-hidden="true" />
                    Fill From My Profile
                  </button>
                )}
                {chosen.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setSkillNote('');
                      setSkills('', []);
                    }}
                    className="min-h-7 py-1 px-3 text-xs inline-flex items-center gap-1 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-900 font-bold transition-colors"
                  >
                    <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                    Clear
                  </button>
                )}
              </div>
            </div>

            {skills.error && (
              <p role="alert" className="text-sm text-red-600 bg-red-50 border border-red-100 rounded-xl p-3">
                {skills.error}{' '}
                <button type="button" onClick={skills.reload} className="font-bold underline">
                  Try Again
                </button>
              </p>
            )}

            <ScheduleAIAssistantBar
              designation={profile?.designation ?? ''}
              candidateSkills={mySkills(profile)}
              availableSkills={skills.items}
              pastScores={pastScores}
              openJobs={openJobs.jobs}
              onApplyStack={(primary, secondary) => {
                setSkillNote('');
                setSkills(primary, secondary.filter(Boolean).slice(0, MAX_OTHER_SKILLS));
              }}
            />

            {/* What is chosen so far */}
            <div className="grid gap-3 sm:grid-cols-2">
              <div className={cn('rounded-2xl border p-4', isPrimaryReady ? 'border-brand/40 bg-blue-50/60' : 'border-slate-200/70 bg-slate-50/80')}>
                <p className="text-sm font-bold text-slate-900">Main skill <span className="text-red-500">*</span></p>
                <p className="mt-0.5 text-xs text-slate-900">Gets most of the interview time. We match your interviewer to it.</p>
                <p className={cn('mt-2 font-bold', isPrimaryReady ? 'text-brand-strong' : 'text-slate-900')}>{formData.primarySkill || 'Not chosen yet'}</p>
              </div>
              <div className={cn('rounded-2xl border p-4', isSecondaryReady ? 'border-emerald-200 bg-emerald-50/60' : 'border-slate-200/70 bg-slate-50/80')}>
                <p className="text-sm font-bold text-slate-900">Other skills <span className="text-red-500">*</span></p>
                <p className="mt-0.5 text-xs text-slate-900">Choose at least {MIN_OTHER_SKILLS}, up to {MAX_OTHER_SKILLS}.</p>
                <p className={cn('mt-2 font-bold', isSecondaryReady ? 'text-emerald-700' : 'text-slate-900')}>
                  {Math.min(others.length, MIN_OTHER_SKILLS)} of {MIN_OTHER_SKILLS} chosen{others.length > MIN_OTHER_SKILLS ? `, plus ${others.length - MIN_OTHER_SKILLS} extra` : ''}
                </p>
              </div>
            </div>

            {/* The tags */}
            <div className="space-y-3">
              {tags.length > 0 ? (
                <ul aria-label="Skills you can choose" className="flex flex-wrap gap-2">
                  {tags.map((name) => {
                    const isMain = formData.primarySkill === name;
                    const isOther = others.includes(name);
                    return (
                      <li key={name} className="flex items-center">
                        <button
                          type="button"
                          aria-pressed={isMain || isOther}
                          onClick={() => toggleSkill(name)}
                          className={cn(
                            'min-h-9 py-1.5 px-3.5 text-sm inline-flex items-center gap-1.5 font-bold border transition-colors',
                            isOther ? 'rounded-l-xl' : 'rounded-xl',
                            isMain
                              ? 'bg-brand text-white border-brand'
                              : isOther
                                ? 'bg-blue-50 text-blue-700 border-blue-200'
                                : 'bg-white hover:bg-slate-50 text-slate-900 border-slate-200'
                          )}
                        >
                          {isMain ? <Star className="w-3.5 h-3.5 fill-white" aria-hidden="true" /> : isOther ? <Check className="w-3.5 h-3.5" aria-hidden="true" /> : null}
                          {name}
                          {isMain && <span className="text-xs font-bold text-blue-100">Main</span>}
                        </button>
                        {isOther && (
                          <button
                            type="button"
                            onClick={() => makeMain(name)}
                            title={`Make ${name} the main skill`}
                            aria-label={`Make ${name} the main skill`}
                            className="min-h-9 py-1.5 px-2 inline-flex items-center rounded-r-xl border border-l-0 border-blue-200 bg-white hover:bg-blue-50 text-blue-700"
                          >
                            <Star className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        )}
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="text-sm text-slate-900">{skills.loading ? 'Loading skills...' : 'Search for your skills below, or add them in My Profile.'}</p>
              )}
              {others.length > 0 && <p className="text-xs text-slate-900">Tap the star next to a skill to make it your main skill.</p>}
              {skillNote && <p role="status" className="text-sm font-bold text-amber-700">{skillNote}</p>}
              <div className="max-w-md">
                <SearchableSelect
                  options={searchOptions}
                  value=""
                  onChange={(val) => {
                    if (!val) return;
                    setExtraSkills((prev) => (prev.includes(val) ? prev : [...prev, val]));
                    toggleSkill(val);
                  }}
                  placeholder="Find Another Skill"
                />
              </div>
            </div>
          </section>
        </div>

        {/* Right column: summary, rules and booking */}
        <div className="space-y-6 lg:sticky lg:top-6">
          <section className="bg-white rounded-3xl p-6 shadow-sm border border-slate-200/70 space-y-5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <h2 className="text-lg font-bold font-heading text-slate-800">Booking Summary</h2>
              <span className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-900 text-xs font-bold">60 minutes</span>
            </div>

            <dl className="space-y-3 text-sm">
              <div className="flex items-start justify-between gap-3">
                <dt className="text-slate-900">Date</dt>
                <dd className="font-bold text-slate-800 text-right">{formatReadableDate(slotDate)}</dd>
              </div>
              <div className="flex items-start justify-between gap-3">
                <dt className="text-slate-900">Time (India)</dt>
                <dd className="font-bold text-right text-slate-900">
                  {selectedSlotLabel || 'Not chosen'}
                </dd>
              </div>
              <div className="flex items-start justify-between gap-3">
                <dt className="text-slate-900">Main skill</dt>
                <dd className={cn('font-bold text-right', formData.primarySkill ? 'text-brand-strong' : 'text-slate-900')}>
                  {formData.primarySkill || 'Not chosen'}
                </dd>
              </div>
            </dl>

            {others.length > 0 && (
              <div className="pt-2 border-t border-slate-100">
                <p className="text-sm font-bold text-slate-900 mb-2">Other skills</p>
                <div className="flex flex-wrap gap-1.5">
                  {others.map((sk) => (
                    <span key={sk} className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-900 text-xs font-semibold">
                      {sk}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {isPrimaryReady && (
              <button
                type="button"
                aria-haspopup="dialog"
                onClick={() => setScopeOpen(true)}
                className="min-h-9 py-1.5 px-4 text-sm w-full rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-100 font-bold transition-colors flex items-center justify-center gap-2"
              >
                <Layers className="w-4 h-4 text-brand-strong" aria-hidden="true" />
                See What the 60-Minute Interview Covers
              </button>
            )}

            <div className="pt-3 border-t border-slate-100 space-y-2">
              <label className="flex items-start gap-3 cursor-pointer group">
                <div className="relative flex items-center justify-center mt-0.5 shrink-0">
                  <input
                    type="checkbox"
                    checked={formData.agreed}
                    onChange={(e) => setFormData((prev) => ({ ...prev, agreed: e.target.checked }))}
                    className="peer sr-only"
                  />
                  <div className="w-5 h-5 border-2 border-slate-300 rounded-[6px] peer-checked:bg-brand peer-checked:border-brand peer-focus-visible:ring-2 peer-focus-visible:ring-brand/40 transition-all group-hover:border-brand" />
                  <CheckCircle2 className="w-3.5 h-3.5 text-white absolute pointer-events-none opacity-0 peer-checked:opacity-100 transition-opacity" />
                </div>
                <span className="text-sm text-slate-900 leading-relaxed">
                  <strong className="text-slate-800">I can join at this time and I agree to the interview rules <span className="text-red-500">*</span></strong>
                </span>
              </label>
              <button
                type="button"
                aria-expanded={rulesOpen}
                aria-controls="interview-rules"
                onClick={() => setRulesOpen((o) => !o)}
                className="ml-8 inline-flex items-center gap-1 rounded text-sm font-bold text-blue-600 hover:underline underline-offset-4"
              >
                {rulesOpen ? 'Hide the Rules' : 'Read the Rules'}
                <ChevronDown className={cn('w-4 h-4 transition-transform', rulesOpen && 'rotate-180')} aria-hidden="true" />
              </button>
              {rulesOpen && (
                <ul id="interview-rules" className="ml-8 space-y-1.5 rounded-xl bg-slate-50 border border-slate-200/70 p-3 text-sm text-slate-900">
                  {RULES.map((rule) => (
                    <li key={rule} className="flex gap-2">
                      <span className="w-1.5 h-1.5 rounded-full bg-brand mt-2 shrink-0" aria-hidden="true" />
                      {rule}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {error && (
              <p role="alert" className="rounded-xl bg-red-50 border border-red-100 p-3 text-sm font-medium text-red-600">
                {error}
              </p>
            )}

            {stillNeeded.length > 0 && (
              <div id="still-needed" className="rounded-xl bg-amber-50 border border-amber-200 p-3">
                <p className="text-sm font-bold text-amber-800">Before you can book:</p>
                <ul className="mt-1 space-y-0.5 text-sm text-slate-900">
                  {stillNeeded.map((item) => (
                    <li key={item} className="flex gap-2">
                      <span className="w-1.5 h-1.5 rounded-full bg-amber-500 mt-2 shrink-0" aria-hidden="true" />
                      {item}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <button
              type="button"
              onClick={handleSubmit}
              disabled={!isFormValid || isSubmitting}
              aria-describedby={stillNeeded.length > 0 ? 'still-needed' : undefined}
              className={cn(
                'min-h-9 py-1.5 px-4 text-sm w-full rounded-xl font-bold transition-all shadow-sm flex items-center justify-center gap-2',
                isFormValid
                  ? 'bg-brand hover:bg-brand/90 text-white shadow-brand/20'
                  : 'bg-slate-100 text-slate-900 cursor-not-allowed'
              )}
            >
              {isSubmitting ? (
                <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              ) : (
                <>
                  <Send className="w-4 h-4" aria-hidden="true" />
                  Schedule Interview
                </>
              )}
            </button>
          </section>

          <section className="bg-gradient-to-br from-blue-50 to-indigo-50 rounded-3xl p-6 shadow-sm border border-blue-100">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-9 h-9 bg-blue-100 text-blue-600 rounded-xl flex items-center justify-center shrink-0">
                <Info className="w-5 h-5" aria-hidden="true" />
              </div>
              <h3 className="text-base font-bold text-slate-800">What to Expect</h3>
            </div>
            <ul className="space-y-2.5 text-sm text-slate-900">
              <li className="flex items-start gap-2.5">
                <span className="w-1.5 h-1.5 rounded-full bg-blue-500 mt-2 shrink-0" />
                <span>A 1-hour live video interview. Each skill gets its own score.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="w-1.5 h-1.5 rounded-full bg-blue-500 mt-2 shrink-0" />
                <span>Companies that are hiring can see your skill scores and summary.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="w-1.5 h-1.5 rounded-full bg-blue-500 mt-2 shrink-0" />
                <span>Want to prepare? Use Practise Questions on your dashboard after booking.</span>
              </li>
            </ul>
          </section>
        </div>
      </div>

      <ScopeBlueprintPanel
        open={scopeOpen}
        onOpenChange={setScopeOpen}
        primarySkill={formData.primarySkill}
        secondarySkills={formData.secondarySkills}
        designation={profile?.designation ?? ''}
      />
    </div>
  );
}
