import { useMemo, useState } from 'react';
import {
  BookOpen,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Info,
  Layers,
  RotateCcw,
  Send,
  Sparkles,
  Video,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { cn } from '@/lib/utils';
import { BookedPrepRoadmap, ScheduleAIAssistantBar, ScopeBlueprintPanel } from '../../components/ScheduleAIComponents';
import { SearchableSelect } from '../../components/SearchableSelect';
import { mySkills } from '../../lib/candidateSkills';
import { bookInterview, dayLabel, firstDay, skillFeedback, useInterviewSkills, useMyInterviews, useOpenTimes } from '../../lib/interviews';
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

const formatReadableDate = (date: string) => (date ? dayLabel(date) : 'Not selected');

export default function CandidateScheduleInterview() {
  const { profile } = useProfile();
  const skills = useInterviewSkills();
  const interviews = useMyInterviews();
  const openTimes = useOpenTimes();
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
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState('');

  const chosen = [formData.primarySkill, ...formData.secondarySkills].filter(Boolean);
  const mandatoryCount = formData.secondarySkills.slice(0, 3).filter(Boolean).length;
  // Only days and times when an interviewer is free. The first free day is open until the candidate picks one.
  const freeDays = [...new Set<string>(openTimes.items.map((t) => t.date))];
  const date = freeDays.includes(formData.date) ? formData.date : freeDays[0] ?? '';
  const slots = openTimes.items.filter((t) => t.date === date);
  const selectedSlot = slots.find((t) => t.value === formData.timeSlot);
  const selectedSlotLabel = selectedSlot?.label ?? '';
  const chooseDate = (value: string) => setFormData((prev) => ({ ...prev, date: value, timeSlot: '' }));

  const skillOptions = (current: string) =>
    skills.items
      .filter((name) => name === current || !chosen.includes(name))
      .map((name) => ({ value: name, label: name }));

  const handleSecondarySkillChange = (index: number) => (value: string) => {
    setFormData((prev) => {
      const next = [...prev.secondarySkills];
      next[index] = value;
      return { ...prev, secondarySkills: next };
    });
  };

  const canFillFromProfile = Boolean(profile && skills.items.length > 0 && mySkills(profile).length > 0);

  const handleFillFromProfile = () => {
    if (!profile || skills.items.length === 0) return;
    const matchCatalog = (raw: string) =>
      skills.items.find((item) => skillKey(item) === skillKey(raw));

    const profileAll = mySkills(profile).map(matchCatalog).filter((x): x is string => Boolean(x));
    const primary = (profile.primarySkill && matchCatalog(profile.primarySkill)) || profileAll[0] || '';
    const uniqueSecondary = [...new Set(profileAll.filter((s) => s !== primary))].slice(0, 5);
    const padded = [0, 1, 2, 3, 4].map((i) => uniqueSecondary[i] ?? '');

    setFormData((prev) => ({
      ...prev,
      primarySkill: primary || prev.primarySkill,
      secondarySkills: padded.some(Boolean) ? padded : prev.secondarySkills,
    }));
  };

  const isSlotReady = Boolean(selectedSlot);
  const isPrimaryReady = formData.primarySkill !== '';
  const isSecondaryReady = mandatoryCount === 3;
  const isFormValid = isSlotReady && isPrimaryReady && isSecondaryReady && formData.agreed;

  const handleSubmit = async () => {
    if (!isFormValid || !selectedSlot || isSubmitting) return;
    setIsSubmitting(true);
    setError('');
    try {
      await bookInterview(selectedSlot.value, chosen);
      setSubmitted(true);
    } catch (err) {
      setError((err as Error).message);
      // Someone else may have booked this time.
      void openTimes.reload();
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
              We are matching you with a specialist interviewer. Their name and your video link will appear on your dashboard as soon as confirmed.
            </p>
          </div>

          <div className="bg-slate-50 border border-slate-200/70 rounded-2xl p-4 text-left text-sm space-y-2">
            <div className="flex justify-between gap-2">
              <span className="text-slate-900">Date & Time</span>
              <span className="font-bold text-slate-800">{formatReadableDate(date)} • {selectedSlotLabel}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-900">Primary Focus</span>
              <span className="font-bold text-[#0085F7]">{formData.primarySkill}</span>
            </div>
          </div>

          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <Link to="/dashboard/candidate" className="min-h-9 py-1.5 px-4 text-sm inline-flex items-center bg-[#0085F7] hover:bg-[#0085F7]/90 text-white rounded-xl font-bold transition-colors">
              Go to Dashboard
            </Link>
            <button
              type="button"
              onClick={() => {
                setSubmitted(false);
                void openTimes.reload();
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
              Schedule Another
            </button>
          </div>
        </div>

        <BookedPrepRoadmap primarySkill={formData.primarySkill} skills={chosen} daysUntil={daysUntil} />
      </div>
    );
  }

  return (
    <div className="w-full space-y-8 pb-10">
      {/* Page Header + Step Progress Strip */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-50 text-[#0085F7] border border-blue-100 text-xs font-bold uppercase tracking-wider">
            <Video className="w-3.5 h-3.5" aria-hidden="true" />
            60-Min Live Technical Evaluation
          </span>
          <h1 className="text-3xl font-bold font-heading text-slate-800 mt-2">Schedule Interview</h1>
          <p className="text-slate-900 mt-1">Pick a convenient slot in IST and choose the skills you want evaluated.</p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
          {[
            { label: '1. Date & Slot', done: isSlotReady },
            { label: '2. Primary Skill', done: isPrimaryReady },
            { label: '3. Supporting Stack', done: isSecondaryReady },
          ].map((step) => (
            <span
              key={step.label}
              className={cn(
                'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border transition-colors',
                step.done
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-white text-slate-900 border-slate-200'
              )}
            >
              {step.done && <Check className="w-3.5 h-3.5" aria-hidden="true" />}
              {step.label}
            </span>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-start">
        {/* Left 2 Columns: Visual Scheduler & Skill Stack */}
        <div className="lg:col-span-2 space-y-8">
          {/* Card 1: Quick Date Strip + Clickable Time Slots */}
          <section className="bg-white rounded-3xl p-6 sm:p-8 shadow-sm border border-slate-200/70 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 bg-blue-50 text-[#0085F7] rounded-2xl flex items-center justify-center border border-blue-100 shrink-0">
                  <Calendar className="w-5 h-5" aria-hidden="true" />
                </div>
                <div>
                  <h2 className="text-xl font-bold text-slate-800">1. Choose Date & Time (IST)</h2>
                  <p className="text-sm text-slate-900">Only days and times when an interviewer is free are shown.</p>
                </div>
              </div>

              {freeDays.length > 6 && (
                <select
                  aria-label="All free days"
                  value={date}
                  onChange={(e) => chooseDate(e.target.value)}
                  className="w-full sm:w-auto px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#0085F7]/20 focus:border-[#0085F7]"
                >
                  {freeDays.map((d) => <option key={d} value={d}>{dayLabel(d)}</option>)}
                </select>
              )}
            </div>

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

            {/* The first free days */}
            <div className="empty:hidden grid grid-cols-3 sm:grid-cols-6 gap-2.5">
              {freeDays.slice(0, 6).map(datePill).map((d) => {
                const active = date === d.value;
                return (
                  <button
                    key={d.value}
                    type="button"
                    onClick={() => chooseDate(d.value)}
                    className={cn(
                      'flex flex-col items-center justify-center rounded-2xl p-3 border text-center transition-all',
                      active
                        ? 'bg-[#0085F7] text-white border-[#0085F7] shadow-sm shadow-[#0085F7]/25'
                        : 'bg-slate-50/70 hover:bg-blue-50/50 text-slate-700 border-slate-200/80 hover:border-blue-200'
                    )}
                  >
                    <span className={cn('text-[11px] font-bold uppercase tracking-wider', active ? 'text-blue-100' : 'text-slate-900')}>
                      {d.name}
                    </span>
                    <span className="text-xl font-bold font-heading leading-tight mt-0.5">{d.dayNum}</span>
                    <span className={cn('text-xs font-medium', active ? 'text-blue-100' : 'text-slate-900')}>{d.month}</span>
                  </button>
                );
              })}
            </div>

            {/* Clickable Time Slot Cards */}
            {slots.length > 0 && (
            <div className="space-y-3 pt-2 border-t border-slate-100">
              <div className="flex items-center justify-between">
                <p className="text-sm font-bold text-slate-700 flex items-center gap-2">
                  <Clock className="w-4 h-4 text-[#0085F7]" aria-hidden="true" />
                  Available 60-minute slots <span className="text-red-500">*</span>
                </p>
                <span className="text-xs font-medium text-slate-900">Asia/Kolkata (IST)</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {slots.map((slot) => {
                  const active = formData.timeSlot === slot.value;
                  return (
                    <button
                      key={slot.value}
                      type="button"
                      onClick={() => setFormData((prev) => ({ ...prev, timeSlot: slot.value }))}
                      className={cn(
                        'flex items-center justify-between rounded-2xl px-4 py-3.5 border text-left transition-all',
                        active
                          ? 'bg-blue-50/80 border-[#0085F7] text-[#0085F7] ring-2 ring-[#0085F7]/20'
                          : 'bg-white hover:bg-slate-50 border-slate-200 text-slate-700'
                      )}
                    >
                      <span className="flex items-center gap-2.5 text-sm font-bold">
                        <Clock className={cn('w-4 h-4', active ? 'text-[#0085F7]' : 'text-slate-900')} aria-hidden="true" />
                        {slot.label}
                      </span>
                      <span
                        className={cn(
                          'w-5 h-5 rounded-full border flex items-center justify-center transition-colors',
                          active ? 'bg-[#0085F7] border-[#0085F7] text-white' : 'border-slate-300'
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

          {/* Card 2: Evaluation Skills */}
          <section className="bg-white rounded-3xl p-6 sm:p-8 shadow-sm border border-slate-200/70 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 bg-indigo-50 text-indigo-600 rounded-2xl flex items-center justify-center border border-indigo-100 shrink-0">
                  <BookOpen className="w-5 h-5" aria-hidden="true" />
                </div>
                <div>
                  <h2 className="text-xl font-bold text-slate-800">2. Skill Assessment Stack</h2>
                  <p className="text-sm text-slate-900">Choose 1 primary deep-dive skill and 3–5 supporting skills.</p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {canFillFromProfile && (
                  <button
                    type="button"
                    onClick={handleFillFromProfile}
                    className="min-h-7 py-1 px-3 text-xs inline-flex items-center gap-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-100 font-bold transition-colors"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-[#0085F7]" aria-hidden="true" />
                    Auto-Fill from Profile
                  </button>
                )}
                {chosen.length > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      setFormData((prev) => ({ ...prev, primarySkill: '', secondarySkills: ['', '', '', '', ''] }))
                    }
                    className="min-h-7 py-1 px-3 text-xs inline-flex items-center gap-1 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-900 font-bold transition-colors"
                  >
                    <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                    Reset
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
                const padded = [0, 1, 2, 3, 4].map((i) => secondary[i] ?? '');
                setFormData((prev) => ({ ...prev, primarySkill: primary, secondarySkills: padded }));
              }}
            />

            {/* Primary Skill Spotlight */}
            <div className="rounded-2xl bg-slate-50/80 border border-slate-200/70 p-5 space-y-2.5">
              <div className="flex items-center justify-between">
                <label className="text-sm font-bold text-slate-800">
                  Primary Focus Skill <span className="text-red-500">*</span>
                </label>
                <span className="text-xs font-semibold text-blue-600">~60% of interview time</span>
              </div>
              <p className="text-xs text-slate-900">Your interviewer will be matched primarily on this specialty.</p>
              <div className="max-w-md pt-1">
                <SearchableSelect
                  options={skillOptions(formData.primarySkill)}
                  value={formData.primarySkill}
                  onChange={(val) => setFormData((prev) => ({ ...prev, primarySkill: val }))}
                  placeholder="Select Primary Skill"
                />
              </div>
            </div>

            {/* Secondary Skills */}
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-slate-800">Supporting Skills</h3>
                  <p className="text-xs text-slate-900">Pick 3 mandatory skills and up to 2 optional extras.</p>
                </div>
                <span
                  className={cn(
                    'px-2.5 py-1 rounded-full text-xs font-bold border',
                    isSecondaryReady
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : 'bg-amber-50 text-amber-700 border-amber-200'
                  )}
                >
                  {mandatoryCount} / 3 mandatory selected
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {[0, 1, 2, 3, 4].map((index) => {
                  const isMandatory = index < 3;
                  return (
                    <div key={index} className="space-y-1.5">
                      <label className="text-xs font-semibold text-slate-900 ml-1">
                        Skill {index + 1} {isMandatory && <span className="text-red-500">*</span>}
                        {!isMandatory && <span className="text-slate-900 font-normal ml-1">(Optional)</span>}
                      </label>
                      <SearchableSelect
                        options={skillOptions(formData.secondarySkills[index])}
                        value={formData.secondarySkills[index]}
                        onChange={handleSecondarySkillChange(index)}
                        placeholder={`Select Skill ${index + 1}`}
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          </section>
        </div>

        {/* Right Sticky Column: Booking Summary & Confirmation + What to Expect */}
        <div className="space-y-6 lg:sticky lg:top-6">
          <section className="bg-white rounded-3xl p-6 shadow-sm border border-slate-200/70 space-y-5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <h2 className="text-lg font-bold font-heading text-slate-800">Booking Summary</h2>
              <span className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-900 text-xs font-bold">60 mins</span>
            </div>

            <dl className="space-y-3 text-sm">
              <div className="flex items-start justify-between gap-3">
                <dt className="text-slate-900">Date</dt>
                <dd className="font-bold text-slate-800 text-right">{formatReadableDate(date)}</dd>
              </div>
              <div className="flex items-start justify-between gap-3">
                <dt className="text-slate-900">Time (IST)</dt>
                <dd className={cn('font-bold text-right', selectedSlotLabel ? 'text-slate-800' : 'text-slate-900')}>
                  {selectedSlotLabel || 'Choose a slot'}
                </dd>
              </div>
              <div className="flex items-start justify-between gap-3">
                <dt className="text-slate-900">Primary focus</dt>
                <dd className={cn('font-bold text-right', formData.primarySkill ? 'text-[#0085F7]' : 'text-slate-900')}>
                  {formData.primarySkill || 'Not chosen'}
                </dd>
              </div>
            </dl>

            {formData.secondarySkills.some(Boolean) && (
              <div className="pt-2 border-t border-slate-100">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-900 mb-2">Supporting Skills</p>
                <div className="flex flex-wrap gap-1.5">
                  {formData.secondarySkills.filter(Boolean).map((sk) => (
                    <span key={sk} className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 text-xs font-semibold">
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
                <Layers className="w-4 h-4 text-[#0085F7]" aria-hidden="true" />
                See What the 60-Minute Interview Covers
              </button>
            )}

            <label className="flex items-start gap-3 cursor-pointer group pt-3 border-t border-slate-100">
              <div className="relative flex items-center justify-center mt-0.5 shrink-0">
                <input
                  type="checkbox"
                  checked={formData.agreed}
                  onChange={(e) => setFormData((prev) => ({ ...prev, agreed: e.target.checked }))}
                  className="peer sr-only"
                />
                <div className="w-5 h-5 border-2 border-slate-300 rounded-[6px] peer-checked:bg-[#0085F7] peer-checked:border-[#0085F7] transition-all group-hover:border-[#0085F7]" />
                <CheckCircle2 className="w-3.5 h-3.5 text-white absolute pointer-events-none opacity-0 peer-checked:opacity-100 transition-opacity" />
              </div>
              <span className="text-xs text-slate-900 leading-relaxed">
                <strong className="text-slate-800 block">I confirm availability & agree to interview policy *</strong>
                You will join on time with working camera/mic.
              </span>
            </label>

            {error && (
              <p role="alert" className="rounded-xl bg-red-50 border border-red-100 p-3 text-xs font-medium text-red-600">
                {error}
              </p>
            )}

            <button
              type="button"
              onClick={handleSubmit}
              disabled={!isFormValid || isSubmitting}
              className={cn(
                'min-h-9 py-1.5 px-4 text-sm w-full rounded-xl font-bold transition-all shadow-sm flex items-center justify-center gap-2',
                isFormValid
                  ? 'bg-[#0085F7] hover:bg-[#0085F7]/90 text-white shadow-[#0085F7]/20'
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

          {/* What to Expect Card */}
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
                <span>60-minute live video round scored independently per skill.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="w-1.5 h-1.5 rounded-full bg-blue-500 mt-2 shrink-0" />
                <span>Hiring companies view your verified skill ratings and summary.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="w-1.5 h-1.5 rounded-full bg-blue-500 mt-2 shrink-0" />
                <span>Need prep first? Use Practise Questions on your dashboard right after booking.</span>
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
