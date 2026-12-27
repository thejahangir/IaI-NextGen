import React, { useEffect, useRef, useState } from 'react';
import {
  CalendarCheck,
  CalendarDays,
  CalendarSearch,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  Loader2,
  Plus,
  Repeat,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useAuth } from '../../lib/auth';
import { supabase, toLocalDateString } from '../../../lib/supabase';
import { callAI, useAI } from '../../lib/ai';
import { endOf, firstDay, timeText, useAssignedInterviews, useInterviewRequests } from '../../lib/interviews';

interface ScheduleEntry {
  id: string;
  date: string;
  timeSlot: string;
  /** Added for this interviewer by our team (SuperAdmin), not by them. */
  byTeam: boolean;
}

interface RecommendedSlot {
  date: string;
  timeSlot: string;
  waitingCount: number;
  reason: string;
}

/** The hour-long times an interviewer can mark as free, with the hour each starts. */
const SLOTS = [
  { value: '09:00 AM - 10:00 AM', label: '9 am', start: 9 },
  { value: '10:00 AM - 11:00 AM', label: '10 am', start: 10 },
  { value: '11:00 AM - 12:00 PM', label: '11 am', start: 11 },
  { value: '12:00 PM - 01:00 PM', label: '12 noon', start: 12 },
  { value: '02:00 PM - 03:00 PM', label: '2 pm', start: 14 },
  { value: '03:00 PM - 04:00 PM', label: '3 pm', start: 15 },
  { value: '04:00 PM - 05:00 PM', label: '4 pm', start: 16 },
  { value: '05:00 PM - 06:00 PM', label: '5 pm', start: 17 },
];

/** Candidates can book up to 60 days ahead. */
const DAYS_AHEAD = 60;
const WEEKS_TO_REPEAT = 4;

const addDays = (d: Date, n: number) => {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
};
const mondayOf = (d: Date) => {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return addDays(x, -((x.getDay() + 6) % 7));
};
const parseDay = (date: string) => new Date(`${date}T00:00:00`);
const longDay = (date: string) => parseDay(date).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
const isWeekday = (date: string) => ![0, 6].includes(parseDay(date).getDay());

/** The start hour of a time like "10:30 AM - 11:00 AM". The team adds half-hour times, so they go in the row of their hour. */
const hourOf = (slot: string) => {
  const m = /^(\d{1,2}):\d{2}\s*(AM|PM)/i.exec(slot.trim());
  return m ? (Number(m[1]) % 12) + (m[2].toUpperCase() === 'PM' ? 12 : 0) : null;
};

/** The standard slot a start time falls in, if any. */
const slotAt = (at: Date) => SLOTS.find((s) => at.getHours() === s.start)?.value;

const tabClass = (on: boolean) =>
  cn('min-h-9 py-1.5 px-4 text-sm flex items-center gap-2 rounded-xl font-bold transition-all', on ? 'bg-white text-slate-900 shadow-sm border border-slate-200/60' : 'text-slate-900 hover:text-brand-strong');
const smallSecondary = 'min-h-7 py-1 px-3 text-xs inline-flex items-center gap-1.5 bg-white hover:bg-slate-50 text-slate-900 border border-slate-200 rounded-xl font-bold transition-colors disabled:opacity-50 disabled:cursor-not-allowed';

export default function InterviewerSchedule() {
  const { user } = useAuth();
  const requests = useInterviewRequests();
  const mine = useAssignedInterviews();
  const [activeTab, setActiveTab] = useState<'add' | 'list'>('add');
  const [entries, setEntries] = useState<ScheduleEntry[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [message, setMessage] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [panelistSkills, setPanelistSkills] = useState<string[]>([]);
  const [demandResult, setDemandResult] = useState<{ summary: string; recommendedSlots: RecommendedSlot[] } | null>(null);
  const demandAI = useAI('Could not find the busy times right now. Please try again.');

  // The week shown, and on phones the one day shown.
  const first = firstDay();
  const last = toLocalDateString(addDays(new Date(), DAYS_AHEAD));
  const [weekStart, setWeekStart] = useState(() => mondayOf(parseDay(first)));
  const days = Array.from({ length: 7 }, (_, i) => toLocalDateString(addDays(weekStart, i)));
  const [pickedDay, setPickedDay] = useState(first);
  const phoneDay = days.includes(pickedDay) ? pickedDay : days.find((d) => d >= first) ?? days[0];

  // "See My Free Times" filter
  const [searchDate, setSearchDate] = useState('');

  const loadSchedules = async () => {
    const { data, error } = await supabase
      .from('interviewer_availability')
      .select('id, available_date, time_slot, interviewer_id')
      .order('available_date', { ascending: true });
    if (error) {
      setMessage({ kind: 'error', text: 'Your free times could not be loaded. Check your connection and try again.' });
      return;
    }
    setEntries((data ?? []).map((r: any) => ({ id: r.id, date: r.available_date, timeSlot: r.time_slot, byTeam: Boolean(r.interviewer_id) })));
    setLoaded(true);
  };

  useEffect(() => {
    void loadSchedules();
    supabase
      .from('interviewer_skill_profiles')
      .select('primary_skill, secondary_skills')
      .then(({ data }) => {
        const list = (data ?? []).flatMap((p: any) => [p.primary_skill, ...(Array.isArray(p.secondary_skills) ? p.secondary_skills : [])]);
        setPanelistSkills([...new Set(list.filter(Boolean))]);
      });
  }, [user?.id]);

  const entriesAt = (date: string, slot: string) => {
    const start = SLOTS.find((s) => s.value === slot)?.start;
    return entries.filter((e) => e.date === date && (e.timeSlot === slot || (start !== undefined && hourOf(e.timeSlot) === start)));
  };
  const entryAt = (date: string, slot: string) => entriesAt(date, slot)[0];
  const teamAt = (date: string, slot: string) => entriesAt(date, slot).some((e) => e.byTeam);
  const bookedAt = (date: string, slot: string) =>
    mine.items.find((i) => i.status === 'scheduled' && toLocalDateString(i.at) === date && slotAt(i.at) === slot);
  const waitingAt = (date: string, slot: string) =>
    requests.items.filter((r) => toLocalDateString(r.at) === date && slotAt(r.at) === slot).length;
  const suggestedAt = (date: string, slot: string) =>
    demandResult?.recommendedSlots.some((r) => r.date === date && (r.timeSlot === slot || SLOTS.find((s) => s.value === slot)?.label === r.timeSlot)) ?? false;
  const canChange = (date: string) => date >= first && date <= last;

  /** Adds the given free times, skipping ones already there or out of range. */
  const addTimes = async (times: { date: string; timeSlot: string }[]) => {
    const fresh = times.filter((t) => canChange(t.date) && !entryAt(t.date, t.timeSlot));
    if (fresh.length === 0) return 0;
    const { error } = await supabase
      .from('interviewer_availability')
      .insert(fresh.map((t) => ({ account_id: user?.id || null, available_date: t.date, time_slot: t.timeSlot })));
    if (error) throw new Error('Could not save your free times. Check your connection and try again.');
    return fresh.length;
  };

  const removeTimes = async (ids: string[]) => {
    if (ids.length === 0) return;
    const { error } = await supabase.from('interviewer_availability').delete().in('id', ids);
    if (error) throw new Error('Could not remove the free time. Check your connection and try again.');
  };

  const run = async (work: () => Promise<string | void>) => {
    if (busy) return;
    setBusy(true);
    setMessage(null);
    try {
      const text = await work();
      await loadSchedules();
      if (text) setMessage({ kind: 'ok', text });
    } catch (err) {
      setMessage({ kind: 'error', text: (err as Error).message });
      await loadSchedules();
    } finally {
      setBusy(false);
    }
  };

  // Tap a time to add or remove it. Press and drag to do the same to several.
  const drag = useRef<{ mode: 'add' | 'remove'; cells: Map<string, { date: string; slot: string }> } | null>(null);
  const [painted, setPainted] = useState<Set<string>>(new Set());
  const cellKey = (date: string, slot: string) => `${date}|${slot}`;

  const startPaint = (date: string, slot: string) => {
    if (!canChange(date) || bookedAt(date, slot) || busy) return;
    setPickedDay(date);
    drag.current = { mode: entryAt(date, slot) ? 'remove' : 'add', cells: new Map([[cellKey(date, slot), { date, slot }]]) };
    setPainted(new Set([cellKey(date, slot)]));
  };
  const overCell = (date: string, slot: string) => {
    const d = drag.current;
    if (!d || !canChange(date) || bookedAt(date, slot)) return;
    if (d.mode === 'add' ? entryAt(date, slot) : !entryAt(date, slot)) return;
    d.cells.set(cellKey(date, slot), { date, slot });
    setPainted(new Set(d.cells.keys()));
  };
  const endPaint = () => {
    const d = drag.current;
    drag.current = null;
    setPainted(new Set());
    if (!d) return;
    const cells = [...d.cells.values()];
    void run(async () => {
      if (d.mode === 'add') {
        const n = await addTimes(cells.map((c) => ({ date: c.date, timeSlot: c.slot })));
        return n === 1 ? 'Free time added.' : `${n} free times added.`;
      }
      await removeTimes(cells.flatMap((c) => entriesAt(c.date, c.slot).map((e) => e.id)));
      return cells.length === 1 ? 'Free time removed.' : `${cells.length} free times removed.`;
    });
  };
  useEffect(() => {
    const up = () => drag.current && endPaint();
    window.addEventListener('pointerup', up);
    return () => window.removeEventListener('pointerup', up);
  });

  // Copy the picked day's times to the other weekdays of this week.
  const copyDay = days.includes(pickedDay) ? pickedDay : phoneDay;
  const copyDayTimes = SLOTS.filter((s) => entryAt(copyDay, s.value)).map((s) => s.value);
  const copyToWeekdays = () =>
    run(async () => {
      const targets = days.filter((d) => d !== copyDay && isWeekday(d));
      const n = await addTimes(targets.flatMap((date) => copyDayTimes.map((timeSlot) => ({ date, timeSlot }))));
      return n ? `${n} free times added to the other weekdays.` : 'Those weekdays already have these times.';
    });

  // Repeat this week's free times for the next weeks.
  const weekTimes = entries.filter((e) => days.includes(e.date));
  const repeatWeekly = () =>
    run(async () => {
      const times = weekTimes.flatMap((e) =>
        Array.from({ length: WEEKS_TO_REPEAT }, (_, w) => ({ date: toLocalDateString(addDays(parseDay(e.date), 7 * (w + 1))), timeSlot: e.timeSlot })),
      );
      const n = await addTimes(times);
      return n ? `${n} free times added for the next ${WEEKS_TO_REPEAT} weeks.` : 'The next weeks already have these times.';
    });

  const handleRecommendSlots = () => {
    const openRequests = requests.items.slice(0, 20).map((r) => ({
      date: toLocalDateString(r.at),
      timeSlot: `${timeText(r.at)} - ${timeText(endOf(r.at))}`,
      skills: r.skills,
    }));
    if (openRequests.length === 0) {
      setDemandResult({ summary: 'No candidates are waiting for an interviewer right now.', recommendedSlots: [] });
      return;
    }
    void demandAI.run(async () => {
      const res = await callAI({ scheduleDemand: { panelistSkills, openRequests } }, 'Could not find the busy times right now. Please try again.');
      if (res.scheduleDemand) setDemandResult(res.scheduleDemand);
    });
  };

  const prevWeek = addDays(weekStart, -7);
  const canGoBack = toLocalDateString(addDays(prevWeek, 6)) >= first;
  const canGoNext = toLocalDateString(addDays(weekStart, 7)) <= last;
  const weekLabel = `${parseDay(days[0]).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })} to ${parseDay(days[6]).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}`;
  const otherTimes = weekTimes.filter((e) => !SLOTS.some((s) => s.value === e.timeSlot || s.start === hourOf(e.timeSlot)));
  const teamCount = entries.filter((e) => e.byTeam && e.date >= toLocalDateString(new Date())).length;

  const listed = (searchDate ? entries.filter((e) => e.date === searchDate) : entries).filter((e) => e.date >= toLocalDateString(new Date()));
  const listedDays = [...new Set<string>(listed.map((e) => e.date))];

  return (
    <div className="w-full space-y-6">
      <div>
        <h1 className="text-2xl font-bold font-heading text-foreground">Schedule</h1>
        <p className="text-muted-foreground mt-1 text-sm">Add the times when you are free. Candidates can only book these times.</p>
      </div>

      <div className="flex flex-wrap bg-slate-100 p-1.5 rounded-2xl border border-slate-200 w-fit gap-1" role="tablist" aria-label="Schedule">
        <button type="button" role="tab" aria-selected={activeTab === 'add'} onClick={() => setActiveTab('add')} className={tabClass(activeTab === 'add')}>
          <CalendarCheck className="w-4 h-4" aria-hidden="true" />
          Add Free Times
        </button>
        <button type="button" role="tab" aria-selected={activeTab === 'list'} onClick={() => setActiveTab('list')} className={tabClass(activeTab === 'list')}>
          <CalendarSearch className="w-4 h-4" aria-hidden="true" />
          See My Free Times
        </button>
      </div>

      {teamCount > 0 && (
        <p className="rounded-2xl border border-amber-200 bg-amber-50 p-3 text-sm text-slate-900">
        Our team added {teamCount} free {teamCount === 1 ? 'time' : 'times'} for you. {teamCount === 1 ? 'It shows' : 'They show'} as "By Team". Candidates can book {teamCount === 1 ? 'it' : 'them'}, and you can remove any you cannot make.
        </p>
      )}
      <div role="status" aria-live="polite">
        {message && (
          <p className={cn('rounded-2xl border p-3 text-sm font-medium', message.kind === 'ok' ? 'bg-emerald-50 border-emerald-100 text-emerald-800' : 'bg-red-50 border-red-100 text-red-700')}>
            {message.text}
          </p>
        )}
      </div>

      {activeTab === 'add' && (
        <div className="space-y-6">
          <section aria-labelledby="week-title" className="bg-white rounded-3xl shadow-sm border border-border/50 p-4 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => setWeekStart(prevWeek)} disabled={!canGoBack} aria-label="Previous Week" className="w-9 h-9 inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-900 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed">
                  <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                </button>
                <h2 id="week-title" className="text-base font-bold text-slate-900 min-w-[12rem] text-center">{weekLabel}</h2>
                <button type="button" onClick={() => setWeekStart(addDays(weekStart, 7))} disabled={!canGoNext} aria-label="Next Week" className="w-9 h-9 inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-900 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed">
                  <ChevronRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => void copyToWeekdays()} disabled={busy || copyDayTimes.length === 0} className={smallSecondary} title={`Copies the times of ${longDay(copyDay)} to the other weekdays of this week`}>
                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  Copy to Weekdays
                </button>
                <button type="button" onClick={() => void repeatWeekly()} disabled={busy || weekTimes.length === 0} className={smallSecondary} title={`Adds this week's free times to the next ${WEEKS_TO_REPEAT} weeks`}>
                  <Repeat className="w-3.5 h-3.5" aria-hidden="true" />
                  Repeat Every Week
                </button>
              </div>
            </div>
            <p className="text-sm text-slate-900">
              Tap a time to mark it free. Tap it again to remove it. Press and drag to mark several at once.
              {copyDayTimes.length > 0 && <> "Copy to Weekdays" copies the times of {longDay(copyDay)}.</>}
            </p>

            {/* On phones: one day at a time */}
            <div className="sm:hidden flex gap-1.5 overflow-x-auto pb-1" role="group" aria-label="Day">
              {days.map((d) => (
                <button
                  key={d}
                  type="button"
                  aria-pressed={d === phoneDay}
                  onClick={() => setPickedDay(d)}
                  className={cn('min-h-9 px-3 rounded-xl border text-xs font-bold shrink-0', d === phoneDay ? 'bg-brand border-brand text-white' : 'bg-white border-slate-200 text-slate-900', !canChange(d) && 'opacity-50')}
                >
                  {parseDay(d).toLocaleDateString('en-IN', { weekday: 'short' })} {parseDay(d).getDate()}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-[4.5rem_1fr] sm:grid-cols-[4.5rem_repeat(7,minmax(0,1fr))] gap-1.5 select-none touch-none" onPointerLeave={() => drag.current && endPaint()}>
              <div aria-hidden="true" />
              {days.map((d) => (
                <div key={d} className={cn('text-center text-xs font-bold text-slate-900 pb-1', d !== phoneDay && 'hidden sm:block', !canChange(d) && 'opacity-50')}>
                  {parseDay(d).toLocaleDateString('en-IN', { weekday: 'short' })}
                  <span className="block font-medium">{parseDay(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</span>
                </div>
              ))}
              {SLOTS.map((slot) => (
                <React.Fragment key={slot.value}>
                  <div className="text-xs font-bold text-slate-900 flex items-center">{slot.label}</div>
                  {days.map((d) => {
                    const free = entryAt(d, slot.value);
                    const team = teamAt(d, slot.value);
                    const booked = bookedAt(d, slot.value);
                    const waiting = waitingAt(d, slot.value);
                    const suggested = suggestedAt(d, slot.value);
                    const open = canChange(d);
                    const isPainted = painted.has(cellKey(d, slot.value));
                    const state = booked ? `Booked: interview at ${timeText(booked.at)}` : free ? (team ? 'Free, added by our team' : 'Free') : 'Not free';
                    return (
                      <button
                        key={d}
                        type="button"
                        disabled={!open || Boolean(booked) || busy}
                        aria-pressed={Boolean(free)}
                        aria-label={`${longDay(d)}, ${slot.value}: ${state}${waiting ? `, ${waiting} waiting` : ''}`}
                        onPointerDown={(e) => {
                          e.preventDefault();
                          // Touch captures the pointer; let it go so dragging reaches the next times.
                          if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
                          startPaint(d, slot.value);
                        }}
                        onPointerEnter={() => overCell(d, slot.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            startPaint(d, slot.value);
                            endPaint();
                          }
                        }}
                        className={cn(
                          'h-11 rounded-xl border text-[11px] font-bold transition-colors flex flex-col items-center justify-center leading-tight outline-none focus-visible:ring-3 focus-visible:ring-brand/40',
                          d !== phoneDay && 'hidden sm:flex',
                          booked ? 'bg-emerald-50 border-emerald-200 text-emerald-800 cursor-default'
                            : free ? 'bg-brand border-brand text-white hover:bg-brand/85'
                            : open ? 'bg-slate-50 border-slate-200 text-slate-900 hover:bg-blue-50 hover:border-brand/40'
                            : 'bg-slate-100/60 border-slate-100 text-slate-400 cursor-not-allowed',
                          !free && !booked && open && (waiting > 0 || suggested) && 'border-amber-400 border-2 bg-amber-50',
                          isPainted && (drag.current?.mode === 'remove' ? 'opacity-50' : 'bg-blue-100 border-brand'),
                        )}
                      >
                        {booked ? 'Booked' : free ? (team ? <><span>Free</span><span className="font-semibold">By Team</span></> : 'Free') : waiting > 0 ? `${waiting} Waiting` : suggested ? 'Busy Time' : open ? <Plus className="w-3.5 h-3.5 opacity-60" aria-hidden="true" /> : ''}
                      </button>
                    );
                  })}
                </React.Fragment>
              ))}
            </div>

            <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-900" aria-label="What the colours mean">
              <li className="flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-brand" aria-hidden="true" />Free</li>
              <li className="flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-emerald-100 border border-emerald-300" aria-hidden="true" />Booked</li>
              <li className="flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-amber-50 border-2 border-amber-400" aria-hidden="true" />Candidates waiting at this time</li>
              {teamCount > 0 && <li className="flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-brand" aria-hidden="true" />By Team: added for you by our team</li>}
            </ul>
            {otherTimes.length > 0 && (
              <p className="text-xs text-slate-900">Other free times this week: {otherTimes.map((e) => `${longDay(e.date)}, ${e.timeSlot}`).join('; ')}. See them in "See My Free Times".</p>
            )}
            {!loaded && <p className="text-sm text-slate-900">Loading your free times...</p>}
          </section>

          {/* Busy times */}
          <section className="bg-white p-6 rounded-3xl shadow-sm border border-blue-100 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-brand-strong" aria-hidden="true" />
                  Best times to add free time
                </h3>
                <p className="text-xs text-slate-900">
                  Looks at the {requests.items.length} {requests.items.length === 1 ? 'candidate' : 'candidates'} waiting for an interviewer and your skills, and marks the busy times on the week above.
                </p>
              </div>
              <button
                type="button"
                onClick={handleRecommendSlots}
                disabled={demandAI.loading || requests.loading}
                className="min-h-7 py-1 px-3 text-xs inline-flex items-center justify-center gap-2 bg-blue-50 hover:bg-blue-100 text-brand-strong rounded-xl font-bold transition-colors shrink-0 disabled:opacity-60"
              >
                {demandAI.loading ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : <Sparkles className="w-4 h-4" aria-hidden="true" />}
                {demandAI.loading ? 'Looking...' : 'Show Busy Times'}
              </button>
            </div>

            {demandAI.error && <p role="alert" className="text-xs font-medium text-rose-600 bg-rose-50 border border-rose-100 rounded-xl px-4 py-2.5">{demandAI.error}</p>}

            {demandResult && !demandAI.error && (
              <div className="space-y-3 pt-1">
                <p className="text-xs font-medium text-slate-900 bg-slate-50 border border-slate-100 rounded-xl px-4 py-2.5">{demandResult.summary}</p>
                {demandResult.recommendedSlots.length > 0 && (
                  <ul className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    {demandResult.recommendedSlots.map((slot, i) => {
                      const exists = entries.some((s) => s.date === slot.date && s.timeSlot === slot.timeSlot);
                      return (
                        <li key={`${slot.date}-${slot.timeSlot}-${i}`} className="rounded-2xl border border-amber-200 p-4 flex flex-col justify-between gap-3 bg-amber-50/40">
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-bold text-slate-900">{longDay(slot.date)}</span>
                              <span className="px-2 py-0.5 rounded-full bg-white border border-amber-200 text-amber-800 text-[11px] font-bold">{slot.waitingCount} waiting</span>
                            </div>
                            <p className="text-xs font-semibold text-slate-900">{slot.timeSlot}</p>
                            <p className="text-xs text-slate-900 leading-relaxed">{slot.reason}</p>
                          </div>
                          <button
                            type="button"
                            disabled={exists || busy || !canChange(slot.date)}
                            onClick={() => void run(async () => { await addTimes([{ date: slot.date, timeSlot: slot.timeSlot }]); return 'Free time added.'; })}
                            className={cn(
                              'min-h-7 py-1 px-3 text-xs w-full inline-flex items-center justify-center gap-1.5 rounded-xl font-bold transition-colors',
                              exists ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 cursor-default' : 'bg-brand hover:bg-brand/90 text-white disabled:opacity-50',
                            )}
                          >
                            {exists ? <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" /> : <Plus className="w-3.5 h-3.5" aria-hidden="true" />}
                            {exists ? 'Added' : 'Add'}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            )}
          </section>
        </div>
      )}

      {activeTab === 'list' && (
        <section aria-label="My free times" className="space-y-4">
          <div className="bg-white p-4 rounded-2xl shadow-sm border border-border/50 flex flex-wrap items-end gap-3">
            <div>
              <label htmlFor="free-date" className="block text-xs font-bold text-slate-900 mb-1">Show one day</label>
              <input id="free-date" type="date" value={searchDate} onChange={(e) => setSearchDate(e.target.value)} className="px-3 h-9 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand/20 focus:border-brand" />
            </div>
            {searchDate && <button type="button" onClick={() => setSearchDate('')} className="min-h-9 py-1.5 px-4 text-sm bg-white border border-slate-200 text-slate-900 hover:bg-slate-50 rounded-xl font-bold">Show All Days</button>}
            <p className="text-sm text-slate-900 ml-auto">{listed.length} free {listed.length === 1 ? 'time' : 'times'} from today</p>
          </div>

          {listedDays.length === 0 ? (
            <div className="bg-white rounded-3xl border border-dashed border-border/50 p-12 text-center">
              <CalendarDays className="mx-auto w-8 h-8 text-slate-300 mb-3" aria-hidden="true" />
              <p className="font-bold text-slate-900">{searchDate ? 'No free times on this day.' : 'You have no free times yet.'}</p>
              <p className="text-sm text-slate-900 mt-1">Candidates can only book times you mark as free.</p>
              <button type="button" onClick={() => setActiveTab('add')} className="mt-4 min-h-9 py-1.5 px-4 text-sm inline-flex items-center gap-2 bg-brand hover:bg-brand/90 text-white rounded-xl font-bold">
                <Plus className="w-4 h-4" aria-hidden="true" />
                Add Free Times
              </button>
            </div>
          ) : (
            <ul className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {listedDays.map((date) => (
                <li key={date} className="bg-white rounded-2xl border border-border/50 shadow-sm p-4">
                  <h3 className="text-sm font-bold text-slate-900">{longDay(date)}</h3>
                  <ul className="mt-2 space-y-1.5">
                    {listed.filter((e) => e.date === date).map((e) => {
                      const booked = mine.items.find((i) => i.status === 'scheduled' && toLocalDateString(i.at) === date && slotAt(i.at) === e.timeSlot);
                      return (
                        <li key={e.id} className="flex items-center justify-between gap-2 text-sm">
                          <span className="text-slate-900 flex flex-wrap items-center gap-2">
                            {e.timeSlot}
                            {e.byTeam && <span className="px-2 py-0.5 rounded-full text-xs font-bold border bg-amber-50 border-amber-200 text-amber-800">Added by Our Team</span>}
                          </span>
                          <span className="flex items-center gap-2">
                            <span className={cn('px-2 py-0.5 rounded-full text-[11px] font-bold border', booked ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-blue-50 border-blue-100 text-blue-700')}>{booked ? 'Booked' : 'Free'}</span>
                            <button
                              type="button"
                              disabled={busy || !canChange(e.date)}
                              onClick={() => void run(async () => { await removeTimes([e.id]); return 'Free time removed.'; })}
                              className="w-7 h-7 inline-flex items-center justify-center rounded-lg text-slate-900 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-40"
                              aria-label={`Remove ${longDay(e.date)}, ${e.timeSlot}`}
                              title="Remove"
                            >
                              <Trash2 className="w-4 h-4" aria-hidden="true" />
                            </button>
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
