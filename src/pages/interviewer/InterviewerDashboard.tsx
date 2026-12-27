import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { 
  Search, 
  Calendar, 
  RefreshCw, 
  LayoutGrid, 
  List, 
  Video, 
  Clock, 
  Star,
  Briefcase,
  CheckCircle2,
  CalendarClock,
  MoreVertical,
  Eye,
  Undo2,
  X,
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  FileEdit,
  NotebookPen,
  Sparkles,
  Link2,
  ListTodo,
  SlidersHorizontal,
  CalendarPlus,
  Hand
} from 'lucide-react';
import { supabase, toLocalDateString } from '../../../lib/supabase';
import FeedbackWriter from '../../components/FeedbackWriter';
import { InterviewerGuidePanel } from '../../components/InterviewerAIComponents';
import { CandidateNoteField, InterviewNotesPanel, MonthReviewCard, type NoteSituation } from '../../components/InterviewerAITools';
import MeetingLinkPanel from '../../components/MeetingLinkPanel';
import RatingBalanceCard from '../../components/RatingBalanceCard';
import { answerNewTime, endOf, giveBackInterview, isUpcoming, markNoShow, saveFeedback, setMeetingLink, timeText, useAssignedInterviews, useInterviewRequests, type AssignedInterview } from '../../lib/interviews';
import { cn } from '@/lib/utils';
import { motion, AnimatePresence } from 'framer-motion';

type Status = 'Scheduled' | 'Needs feedback' | 'Completed' | 'Cancelled' | 'Missed';

const statusOf = (i: AssignedInterview): Status =>
  i.status === 'completed' ? 'Completed'
  : i.status === 'cancelled' ? 'Cancelled'
  : i.status === 'no_show' ? 'Missed'
  : isUpcoming(i) ? 'Scheduled'
  : 'Needs feedback';

const dateText = (d: Date) => d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
const slotText = (at: Date) => `${timeText(at)} - ${timeText(endOf(at))}`;
/** The date as YYYY-MM-DD, as the date filters use it. */
const dayOf = (d: Date) => d.toLocaleDateString('en-CA');
const initials = (name: string) => name.split(/\s+/).map((part) => part[0]).slice(0, 2).join('').toUpperCase();

// Interviews that wait for feedback first, then the next ones, then the past ones.
const ORDER: Record<Status, number> = { 'Needs feedback': 0, 'Scheduled': 1, 'Completed': 2, 'Missed': 2, 'Cancelled': 2 };
const inOrder = (a: AssignedInterview, b: AssignedInterview) => {
  const group = ORDER[statusOf(a)] - ORDER[statusOf(b)];
  return group || (statusOf(a) === 'Scheduled' ? a.at.getTime() - b.at.getTime() : b.at.getTime() - a.at.getTime());
};

type ListName = 'all' | 'needs' | 'coming' | 'today' | 'week' | 'done';
/** The section each interview is shown under when every interview is listed. */
const GROUP: Record<Status, string> = { 'Needs feedback': 'Needs your feedback', 'Scheduled': 'Coming up', 'Completed': 'Done', 'Missed': 'Done', 'Cancelled': 'Done' };

const smallPrimary = 'min-h-7 py-1 px-3 text-xs inline-flex items-center gap-1.5 bg-brand hover:bg-brand/90 text-white rounded-xl font-bold transition-colors';
const smallSecondary = 'min-h-7 py-1 px-3 text-xs inline-flex items-center gap-1.5 bg-white hover:bg-slate-50 text-slate-900 border border-slate-200 rounded-xl font-bold transition-colors';
const bigPrimary = 'min-h-9 py-1.5 px-4 text-sm inline-flex items-center gap-2 bg-brand hover:bg-brand/90 text-white rounded-xl font-bold shadow-sm shadow-brand/20 transition-colors';
const bigSecondary = 'min-h-9 py-1.5 px-4 text-sm inline-flex items-center gap-2 bg-white hover:bg-slate-50 text-slate-900 border border-slate-200 rounded-xl font-bold transition-colors';

/** The time now, updated every half minute, for the countdown. */
function useNow() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(t);
  }, []);
  return now;
}

/** "Today, 2:00 pm" / "Tomorrow, 11:30 am" / "Wed, 31 Dec, 11:30 am". */
const whenText = (at: Date, now: Date) => {
  const days = Math.round((new Date(at).setHours(0, 0, 0, 0) - new Date(now).setHours(0, 0, 0, 0)) / 86_400_000);
  const day = days === 0 ? 'Today' : days === 1 ? 'Tomorrow' : at.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
  return `${day}, ${timeText(at)}`;
};

/** "In 2 hours", "In 25 minutes", "Now". */
const countdown = (at: Date, now: Date) => {
  const min = Math.round((at.getTime() - now.getTime()) / 60_000);
  if (min <= 0) return 'Now';
  if (min < 60) return `In ${min} ${min === 1 ? 'minute' : 'minutes'}`;
  const h = Math.round(min / 60);
  if (h < 36) return `In ${h} ${h === 1 ? 'hour' : 'hours'}`;
  const d = Math.round(h / 24);
  return `In ${d} days`;
};

/** A score out of 5 as stars, with the number for screen readers and at a glance. */
function Stars({ rating }: { rating: number }) {
  return (
    <span className="inline-flex items-center gap-1.5" aria-label={`Score ${rating} of 5`}>
      <span className="inline-flex" aria-hidden="true">
        {[1, 2, 3, 4, 5].map((n) => <Star key={n} className={cn('w-4 h-4', n <= Math.round(rating) ? 'text-amber-400 fill-amber-400' : 'text-slate-300')} />)}
      </span>
      <span className="text-sm font-bold text-slate-900" aria-hidden="true">{rating}/5</span>
    </span>
  );
}

const getStatusColor = (status: Status) => {
  switch (status) {
    case 'Scheduled': return 'bg-blue-50 text-blue-600 border-blue-200';
    case 'Completed': return 'bg-emerald-50 text-emerald-600 border-emerald-200';
    case 'Needs feedback': return 'bg-amber-50 text-amber-700 border-amber-200';
    case 'Cancelled':
    case 'Missed': return 'bg-rose-50 text-rose-600 border-rose-200';
    default: return 'bg-slate-50 text-slate-900 border-slate-200';
  }
};

const getStatusIcon = (status: Status) => {
  switch (status) {
    case 'Scheduled': return <CalendarClock className="w-4 h-4 mr-1.5" />;
    case 'Completed': return <CheckCircle2 className="w-4 h-4 mr-1.5" />;
    default: return null;
  }
};

export default function InterviewerDashboard() {
  const { items, loading, error: loadError, reload } = useAssignedInterviews();
  const requests = useInterviewRequests();
  const [list, setList] = useState<ListName>('all');
  const [moreFilters, setMoreFilters] = useState(false);
  const interviews = [...items].sort(inOrder);
  const [viewMode, setViewMode] = useState<'cards' | 'grid'>('cards');
  const [searchQuery, setSearchQuery] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  
  // Modals state
  const [viewId, setViewId] = useState<string | null>(null);
  const viewInterview = items.find(i => i.id === viewId) ?? null;
  const [giveBack, setGiveBack] = useState<AssignedInterview | null>(null);
  const [linkFor, setLinkFor] = useState<AssignedInterview | null>(null);
  const [linkOpen, setLinkOpen] = useState(false);
  const [actionError, setActionError] = useState('');
  const [working, setWorking] = useState(false);

  // Feedback panel. The interview stays set while the panel closes.
  const [feedbackFor, setFeedbackFor] = useState<AssignedInterview | null>(null);
  const [feedbackOpen, setFeedbackOpen] = useState(false);

  // Interview Guide panel
  const [guideFor, setGuideFor] = useState<AssignedInterview | null>(null);
  const [guideOpen, setGuideOpen] = useState(false);

  // Notes during the interview
  const [notesFor, setNotesFor] = useState<AssignedInterview | null>(null);
  const [notesOpen, setNotesOpen] = useState(false);

  // A message for the candidate, sent with Give Back or with the answer to a new time
  const [giveBackNote, setGiveBackNote] = useState('');
  const [replyFor, setReplyFor] = useState<NoteSituation>('keepOldTime');
  const [replyNote, setReplyNote] = useState('');
  useEffect(() => {
    setReplyNote('');
    setReplyFor('keepOldTime');
  }, [viewId]);

  const openDetails = (interview: AssignedInterview) => {
    setActionError('');
    setViewId(interview.id);
  };

  /** Saves a change and shows the interviews again. */
  const act = async (action: () => Promise<void>, done?: () => void) => {
    if (working) return;
    setWorking(true);
    setActionError('');
    try {
      await action();
      done?.();
      await reload();
    } catch (err) {
      setActionError((err as Error).message);
    } finally {
      setWorking(false);
    }
  };

  const openFeedback = (interview: AssignedInterview) => {
    setViewId(null);
    setNotesOpen(false);
    setFeedbackFor(interview);
    setFeedbackOpen(true);
  };

  // How many free times are set for the next 7 days, for the to-do list.
  const [freeSoon, setFreeSoon] = useState<number | null>(null);
  useEffect(() => {
    const from = toLocalDateString(new Date());
    const to = toLocalDateString(new Date(Date.now() + 7 * 86_400_000));
    supabase
      .from('interviewer_availability')
      .select('id', { count: 'exact', head: true })
      .gte('available_date', from)
      .lte('available_date', to)
      .then(({ count, error }) => setFreeSoon(error ? null : count ?? 0));
  }, []);

  const now = useNow();
  const upcoming = interviews.filter((i) => statusOf(i) === 'Scheduled').sort((a, b) => a.at.getTime() - b.at.getTime());
  const next = upcoming[0];
  const needsFeedback = interviews.filter((i) => statusOf(i) === 'Needs feedback');
  const noLink = upcoming.filter((i) => !i.meetingLink);
  const newTimeAsked = interviews.filter((i) => i.newTime && statusOf(i) === 'Scheduled');

  // Quick filters
  const today = dayOf(now);
  const weekStart = new Date(now);
  weekStart.setHours(0, 0, 0, 0);
  weekStart.setDate(weekStart.getDate() - ((weekStart.getDay() + 6) % 7));
  const weekEnd = new Date(weekStart.getTime() + 7 * 86_400_000);
  const inList = (i: AssignedInterview, which: ListName) => {
    const st = statusOf(i);
    switch (which) {
      case 'needs': return st === 'Needs feedback';
      case 'coming': return st === 'Scheduled';
      case 'today': return dayOf(i.at) === today;
      case 'week': return i.at >= weekStart && i.at < weekEnd;
      case 'done': return ['Completed', 'Missed', 'Cancelled'].includes(st);
      default: return true;
    }
  };
  const pickList = (which: ListName) => {
    setList(which);
    document.getElementById('my-interviews')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const filteredInterviews = interviews.filter(interview => {
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch = !q || interview.candidateName.toLowerCase().includes(q) ||
                          interview.skills.some(skill => skill.toLowerCase().includes(q));
    let matchesDate = true;
    if (dateFrom && dayOf(interview.at) < dateFrom) matchesDate = false;
    if (dateTo && dayOf(interview.at) > dateTo) matchesDate = false;
    return matchesSearch && matchesDate && inList(interview, list);
  });

  // Pagination Logic
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 8;
  const totalPages = Math.max(1, Math.ceil(filteredInterviews.length / itemsPerPage));
  const paginatedInterviews = filteredInterviews.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  );

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, dateFrom, dateTo, list]);

  const openLink = (interview: AssignedInterview) => {
    setLinkFor(interview);
    setLinkOpen(true);
  };
  const openGuide = (interview: AssignedInterview) => {
    setGuideFor(interview);
    setGuideOpen(true);
  };
  const openNotes = (interview: AssignedInterview) => {
    setNotesFor(interview);
    setNotesOpen(true);
  };
  const askGiveBack = (interview: AssignedInterview) => {
    setActionError('');
    setGiveBackNote('');
    setGiveBack(interview);
  };

  /** The buttons for one interview, with words, in order of what to do first. */
  const actions = (interview: AssignedInterview) => {
    const st = statusOf(interview);
    return (
      <div className="flex flex-wrap items-center gap-2">
        {st === 'Needs feedback' && (
          <button type="button" onClick={() => openFeedback(interview)} className={smallPrimary}>
            <FileEdit className="w-3.5 h-3.5" aria-hidden="true" />
            Give Feedback
          </button>
        )}
        {st === 'Scheduled' && (interview.meetingLink ? (
          <a href={interview.meetingLink} target="_blank" rel="noopener noreferrer" className={smallPrimary}>
            <Video className="w-3.5 h-3.5" aria-hidden="true" />
            Join Meeting
          </a>
        ) : (
          <button type="button" onClick={() => openLink(interview)} className={smallPrimary}>
            <Link2 className="w-3.5 h-3.5" aria-hidden="true" />
            Add Meeting Link
          </button>
        ))}
        {st === 'Scheduled' && (
          <button type="button" onClick={() => openGuide(interview)} className={smallSecondary}>
            <Sparkles className="w-3.5 h-3.5 text-brand-strong" aria-hidden="true" />
            Get Ready
          </button>
        )}
        {['Scheduled', 'Needs feedback'].includes(st) && (
          <button type="button" onClick={() => openNotes(interview)} className={smallSecondary}>
            <NotebookPen className="w-3.5 h-3.5" aria-hidden="true" />
            Notes
          </button>
        )}
        {st === 'Completed' && (
          <button type="button" onClick={() => openFeedback(interview)} className={smallSecondary}>
            <FileEdit className="w-3.5 h-3.5" aria-hidden="true" />
            Edit Feedback
          </button>
        )}
        <button type="button" onClick={() => openDetails(interview)} className={smallSecondary}>
          <Eye className="w-3.5 h-3.5" aria-hidden="true" />
          Details
        </button>
      </div>
    );
  };

  const giveBackLink = (interview: AssignedInterview) => interview.status === 'scheduled' && interview.at.getTime() > Date.now() && (
    <button type="button" onClick={() => askGiveBack(interview)} className="inline-flex items-center gap-1 text-xs font-bold text-rose-600 hover:underline underline-offset-4">
      <Undo2 className="w-3.5 h-3.5" aria-hidden="true" />
      Give Back
    </button>
  );

  // The to-do list: what needs the interviewer, most urgent first.
  const todos: { key: string; text: string; action: React.ReactNode }[] = [];
  if (needsFeedback.length) todos.push({
    key: 'feedback',
    text: `${needsFeedback.length} ${needsFeedback.length === 1 ? 'interview needs' : 'interviews need'} your feedback`,
    action: <button type="button" onClick={() => needsFeedback.length === 1 ? openFeedback(needsFeedback[0]) : pickList('needs')} className={smallPrimary}>Give Feedback</button>,
  });
  if (newTimeAsked.length) todos.push({
    key: 'newtime',
    text: `${newTimeAsked.length === 1 ? 'A candidate asks' : `${newTimeAsked.length} candidates ask`} for a new time`,
    action: <button type="button" onClick={() => openDetails(newTimeAsked[0])} className={smallPrimary}>Answer</button>,
  });
  if (noLink.length) todos.push({
    key: 'link',
    text: `${noLink.length} ${noLink.length === 1 ? 'interview has' : 'interviews have'} no meeting link`,
    action: <button type="button" onClick={() => openLink(noLink[0])} className={smallPrimary}>Add Link</button>,
  });
  if (freeSoon === 0) todos.push({
    key: 'free',
    text: 'You have no free times in the next 7 days, so candidates cannot book you',
    action: <Link to="/dashboard/interviewer/schedule" className={smallPrimary}>Add Free Times</Link>,
  });
  if (requests.items.length) todos.push({
    key: 'pickup',
    text: `${requests.items.length} ${requests.items.length === 1 ? 'interview is' : 'interviews are'} waiting for an interviewer`,
    action: <Link to="/dashboard/interviewer/pickup-schedule" className={smallSecondary}>Pick Up Interviews</Link>,
  });

  const LISTS: { id: ListName; label: string }[] = [
    { id: 'all', label: 'All' },
    { id: 'needs', label: 'Needs Feedback' },
    { id: 'coming', label: 'Coming Up' },
    { id: 'today', label: 'Today' },
    { id: 'week', label: 'This Week' },
    { id: 'done', label: 'Done' },
  ];

  return (
    <div className="w-full space-y-6">
      {/* Header section with Title */}
      <div>
        <h1 className="text-2xl font-bold font-heading text-foreground">Interviewer Dashboard</h1>
        <p className="text-muted-foreground mt-1 text-sm">
          Your next interview, what needs you, and all your interviews.
        </p>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-5 gap-6">
        {/* Next interview */}
        <section aria-labelledby="next-title" className="xl:col-span-3 bg-white rounded-2xl border border-border/50 shadow-sm p-5">
          <h2 id="next-title" className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <CalendarClock className="w-4 h-4 text-brand-strong" aria-hidden="true" />
            Next interview
          </h2>
          {loading ? (
            <p role="status" className="mt-3 text-sm text-slate-900">Loading your interviews...</p>
          ) : next ? (
            <div className="mt-3 space-y-3">
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <p className="text-xl font-bold text-slate-900">{whenText(next.at, now)}</p>
                <span className="px-2.5 py-0.5 rounded-full bg-blue-50 border border-blue-100 text-xs font-bold text-blue-700">{countdown(next.at, now)}</span>
              </div>
              <p className="text-sm text-slate-900">
                <span className="font-bold">{next.candidateName}</span>
                {next.experience && <>, {next.experience}</>}
              </p>
              <ul className="flex flex-wrap gap-2" aria-label="Skills">
                {next.skills.map((s) => <li key={s} className="px-2.5 py-0.5 rounded-full bg-slate-50 border border-slate-200 text-xs font-bold text-slate-900">{s}</li>)}
              </ul>
              {next.newTime && <button type="button" onClick={() => openDetails(next)} className="text-xs font-bold text-amber-700 underline underline-offset-4">The candidate asks for a new time</button>}
              <div className="flex flex-wrap gap-2 pt-1">
                {next.meetingLink ? (
                  <a href={next.meetingLink} target="_blank" rel="noopener noreferrer" className={bigPrimary}>
                    <Video className="w-4 h-4" aria-hidden="true" />
                    Join Meeting
                  </a>
                ) : (
                  <button type="button" onClick={() => openLink(next)} className={bigPrimary}>
                    <Link2 className="w-4 h-4" aria-hidden="true" />
                    Add Meeting Link
                  </button>
                )}
                <button type="button" onClick={() => openGuide(next)} className={bigSecondary}>
                  <Sparkles className="w-4 h-4 text-brand-strong" aria-hidden="true" />
                  Interview Guide
                </button>
                <button type="button" onClick={() => openNotes(next)} className={bigSecondary}>
                  <NotebookPen className="w-4 h-4" aria-hidden="true" />
                  Notes
                </button>
              </div>
              {upcoming.length > 1 && <p className="text-xs text-slate-900">Then {upcoming.length - 1} more coming up. <button type="button" onClick={() => pickList('coming')} className="font-bold text-blue-600 hover:underline underline-offset-4">Show All</button></p>}
            </div>
          ) : (
            <div className="mt-3 space-y-3">
              <p className="text-sm text-slate-900">You have no interviews coming up.</p>
              <div className="flex flex-wrap gap-2">
                <Link to="/dashboard/interviewer/pickup-schedule" className={bigPrimary}>
                  <Hand className="w-4 h-4" aria-hidden="true" />
                  Pick Up Interviews
                </Link>
                <Link to="/dashboard/interviewer/schedule" className={bigSecondary}>
                  <CalendarPlus className="w-4 h-4" aria-hidden="true" />
                  Add Free Times
                </Link>
              </div>
            </div>
          )}
        </section>

        {/* To-do list */}
        <section aria-labelledby="todo-title" className="xl:col-span-2 bg-white rounded-2xl border border-border/50 shadow-sm p-5">
          <h2 id="todo-title" className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <ListTodo className="w-4 h-4 text-brand-strong" aria-hidden="true" />
            To do
          </h2>
          {loading ? (
            <p className="mt-3 text-sm text-slate-900">Checking...</p>
          ) : todos.length === 0 ? (
            <p className="mt-3 text-sm text-slate-900 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" aria-hidden="true" />
              All done. Nothing needs you right now.
            </p>
          ) : (
            <ul className="mt-3 divide-y divide-slate-100">
              {todos.map((t) => (
                <li key={t.key} className="py-2.5 first:pt-0 last:pb-0 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm text-slate-900">{t.text}</span>
                  {t.action}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Two cards with numbers: side by side on wide screens, half the width each. */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 items-start">
        <MonthReviewCard interviews={items} loading={loading} onPick={pickList} />
        <RatingBalanceCard />
      </div>

      {/* Search & Filter Panel */}
      <div id="my-interviews" className="scroll-mt-4 bg-white p-4 rounded-2xl shadow-sm border border-border/50 space-y-3">
        <div className="flex flex-col lg:flex-row gap-3 lg:items-center justify-between">
          <h2 className="text-base font-bold text-slate-900">My interviews</h2>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-full sm:w-64">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" aria-hidden="true" />
              <label htmlFor="interview-search" className="sr-only">Search candidate or skill</label>
              <input
                id="interview-search"
                type="search"
                placeholder="Search candidate or skill..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-4 h-9 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-brand/20 focus:border-brand transition-all"
              />
            </div>
            <button
              type="button"
              aria-expanded={moreFilters}
              onClick={() => setMoreFilters((o) => !o)}
              className={cn(bigSecondary, (dateFrom || dateTo) && 'border-brand text-brand-strong')}
            >
              <SlidersHorizontal className="w-4 h-4" aria-hidden="true" />
              More Filters
            </button>
            <div className="flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200">
              <button
                type="button"
                aria-pressed={viewMode === 'cards'}
                onClick={() => setViewMode('cards')}
                className={cn(
                  "min-h-7 py-1 px-3 text-xs flex items-center gap-1.5 rounded-lg font-bold transition-all",
                  viewMode === 'cards' ? "bg-white text-foreground shadow-sm" : "text-slate-900 hover:bg-black/5"
                )}
              >
                <LayoutGrid className="w-4 h-4" aria-hidden="true" />
                Cards
              </button>
              <button
                type="button"
                aria-pressed={viewMode === 'grid'}
                onClick={() => setViewMode('grid')}
                className={cn(
                  "min-h-7 py-1 px-3 text-xs flex items-center gap-1.5 rounded-lg font-bold transition-all",
                  viewMode === 'grid' ? "bg-white text-foreground shadow-sm" : "text-slate-900 hover:bg-black/5"
                )}
              >
                <List className="w-4 h-4" aria-hidden="true" />
                Grid
              </button>
            </div>
            <button
              type="button"
              onClick={reload}
              className="w-9 h-9 inline-flex items-center justify-center rounded-xl bg-slate-50 border border-slate-200 text-slate-900 hover:text-brand-strong hover:bg-brand/5 transition-colors"
              title="Reload Data"
              aria-label="Reload Data"
            >
              <RefreshCw className={cn("w-4 h-4", loading && "animate-spin text-brand-strong")} aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Quick filters */}
        <div className="flex flex-wrap gap-2" role="group" aria-label="Show">
          {LISTS.map((l) => {
            const count = interviews.filter((i) => inList(i, l.id)).length;
            return (
              <button
                key={l.id}
                type="button"
                aria-pressed={list === l.id}
                onClick={() => setList(l.id)}
                className={cn(
                  'min-h-7 py-1 px-3 text-xs inline-flex items-center gap-1.5 rounded-xl border font-bold transition-colors',
                  list === l.id ? 'bg-brand border-brand text-white' : 'bg-white border-slate-200 text-slate-900 hover:bg-slate-50',
                )}
              >
                {l.label}
                <span className={cn('tabular-nums', list === l.id ? 'text-white' : 'text-slate-900')}>{count}</span>
              </button>
            );
          })}
        </div>

        {moreFilters && (
          <div className="flex flex-wrap items-end gap-3 pt-1">
            <div>
              <label htmlFor="date-from" className="block text-xs font-bold text-slate-900 mb-1">From</label>
              <input id="date-from" type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className="px-3 h-9 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand/20 focus:border-brand" />
            </div>
            <div>
              <label htmlFor="date-to" className="block text-xs font-bold text-slate-900 mb-1">To</label>
              <input id="date-to" type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className="px-3 h-9 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand/20 focus:border-brand" />
            </div>
            {(dateFrom || dateTo) && (
              <button type="button" onClick={() => { setDateFrom(''); setDateTo(''); }} className={bigSecondary}>Clear Dates</button>
            )}
          </div>
        )}
      </div>

      {loadError && (
        <div role="alert" className="bg-white rounded-2xl border border-border/50 p-6 text-sm text-slate-900 shadow-sm">
          {loadError} <button type="button" onClick={reload} className="font-bold text-brand-strong hover:underline">Try Again</button>
        </div>
      )}

      {/* Content Area */}
      {viewMode === 'cards' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-6">
          {paginatedInterviews.map((interview, idx) => {
            const st = statusOf(interview);
            const group = GROUP[st];
            const showHeading = list === 'all' && (idx === 0 || GROUP[statusOf(paginatedInterviews[idx - 1])] !== group);
            return (
              <React.Fragment key={interview.id}>
                {showHeading && <h3 className="col-span-full text-sm font-bold text-slate-900 -mb-2">{group}</h3>}
                <div className={cn("bg-white rounded-3xl p-5 shadow-sm border border-border/50 hover:shadow-md hover:border-brand/20 transition-all flex flex-col group relative overflow-hidden")}>
                  <div className="flex flex-wrap justify-between items-start gap-x-2 gap-y-3 mb-4">
                    <div className="flex items-center gap-3 min-w-0">
                      <div aria-hidden="true" className="w-11 h-11 rounded-full bg-slate-500 text-white font-bold flex items-center justify-center shrink-0">{initials(interview.candidateName)}</div>
                      <div className="min-w-0">
                        <h4 className="font-bold text-slate-900 leading-tight line-clamp-1">{interview.candidateName}</h4>
                        {interview.experience && <p className="text-xs text-slate-900 mt-0.5">{interview.experience}</p>}
                      </div>
                    </div>
                    <div className={cn("px-2.5 py-1 rounded-full text-[11px] font-bold border flex items-center whitespace-nowrap shrink-0", getStatusColor(st))}>
                      {getStatusIcon(st)}
                      {st}
                    </div>
                  </div>

                  <div className="space-y-3 flex-1">
                    <p className="flex items-start gap-2 text-sm text-slate-900">
                      <Calendar className="w-4 h-4 mt-0.5 shrink-0 text-amber-600" aria-hidden="true" />
                      <span>
                        <span className="font-bold">{dateText(interview.at)}</span>
                        <span className="block text-xs">{slotText(interview.at)}</span>
                      </span>
                    </p>
                    <ul className="flex flex-wrap gap-1.5" aria-label="Skills">
                      {interview.skills.map((s) => <li key={s} className="px-2 py-0.5 rounded-full bg-slate-50 border border-slate-200 text-xs font-bold text-slate-900">{s}</li>)}
                    </ul>
                    {interview.newTime && <button type="button" onClick={() => openDetails(interview)} className="text-xs font-bold text-amber-700 underline underline-offset-4">New Time Requested</button>}
                    {interview.rating ? <Stars rating={interview.rating} /> : null}
                  </div>

                  <div className="mt-4 pt-4 border-t border-slate-100 space-y-3">
                    {actions(interview)}
                    {giveBackLink(interview)}
                  </div>
                </div>
              </React.Fragment>
            );
          })}
          {filteredInterviews.length === 0 && !loadError && (
            <div className="col-span-full py-16 flex flex-col items-center justify-center text-center bg-white rounded-3xl border border-border/50 border-dashed">
              <div className="w-14 h-14 bg-slate-50 rounded-2xl flex items-center justify-center mb-4">
                <Search className="w-7 h-7 text-slate-300" aria-hidden="true" />
              </div>
              <h3 className="text-lg font-bold text-slate-900">{loading ? 'Loading your interviews...' : items.length === 0 ? 'No interviews yet' : 'No interviews here'}</h3>
              {!loading && (
                <p className="text-slate-900 max-w-sm mt-1">{items.length === 0 ? 'Pick up an interview in Pickup Schedule. It then appears here.' : 'Try another filter or clear the search.'}</p>
              )}
              {!loading && items.length === 0 && <Link to="/dashboard/interviewer/pickup-schedule" className={cn(bigPrimary, 'mt-4')}>Pick Up Interviews</Link>}
            </div>
          )}
        </div>
      ) : (
        <div className="bg-white rounded-3xl shadow-sm border border-border/50 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="text-xs text-slate-900 bg-slate-50/80 border-b border-border/50">
                <tr>
                  <th scope="col" className="px-5 py-3 font-bold">Candidate</th>
                  <th scope="col" className="px-5 py-3 font-bold">Date and time</th>
                  <th scope="col" className="px-5 py-3 font-bold">Skills</th>
                  <th scope="col" className="px-5 py-3 font-bold">Status</th>
                  <th scope="col" className="px-5 py-3 font-bold">Score</th>
                  <th scope="col" className="px-5 py-3 font-bold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {paginatedInterviews.map(interview => (
                  <tr key={interview.id} className="hover:bg-slate-50/50 transition-colors align-top">
                    <td className="px-5 py-3 whitespace-nowrap">
                      <p className="font-bold text-slate-900">{interview.candidateName}</p>
                      {interview.experience && <p className="text-xs text-slate-900">{interview.experience}</p>}
                    </td>
                    <td className="px-5 py-3 whitespace-nowrap">
                      <p className="font-bold text-slate-900">{dateText(interview.at)}</p>
                      <p className="text-xs text-slate-900">{slotText(interview.at)}</p>
                      {interview.newTime && <button type="button" onClick={() => openDetails(interview)} className="mt-1 text-left text-xs font-bold text-amber-700 underline underline-offset-4">New Time Requested</button>}
                    </td>
                    <td className="px-5 py-3 text-slate-900">{interview.skills.join(', ')}</td>
                    <td className="px-5 py-3 whitespace-nowrap">
                      <span className={cn("inline-flex px-2.5 py-1 rounded-full text-[11px] font-bold border items-center", getStatusColor(statusOf(interview)))}>
                        {getStatusIcon(statusOf(interview))}
                        {statusOf(interview)}
                      </span>
                    </td>
                    <td className="px-5 py-3 whitespace-nowrap">{interview.rating ? <Stars rating={interview.rating} /> : <span className="text-slate-900">–</span>}</td>
                    <td className="px-5 py-3 min-w-[16rem]">
                      {actions(interview)}
                      <div className="mt-2">{giveBackLink(interview)}</div>
                    </td>
                  </tr>
                ))}
                {filteredInterviews.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-6 py-12 text-center text-slate-900">
                      {loading ? 'Loading your interviews...' : items.length === 0 ? 'No interviews yet. Pick one up in Pickup Schedule.' : 'No interviews here. Try another filter.'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Pagination Controls */}
      {totalPages > 1 && filteredInterviews.length > 0 && (
        <motion.div 
          layout
          className="flex items-center justify-between bg-white px-4 py-3 sm:px-6 rounded-2xl border border-border/50 shadow-sm mt-4 relative z-0"
        >
          <div className="hidden sm:flex sm:flex-1 sm:items-center sm:justify-between">
            <div>
              <p className="text-sm text-slate-900">
                Showing <span className="font-medium text-slate-900">{(currentPage - 1) * itemsPerPage + 1}</span> to <span className="font-medium text-slate-900">{Math.min(currentPage * itemsPerPage, filteredInterviews.length)}</span> of{' '}
                <span className="font-medium text-slate-900">{filteredInterviews.length}</span> results
              </p>
            </div>
            <div>
              <nav className="isolate inline-flex -space-x-px rounded-xl shadow-sm" aria-label="Pagination">
                <button
                  onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                  disabled={currentPage === 1}
                  className="relative inline-flex items-center rounded-l-xl px-2 py-2 text-slate-900 ring-1 ring-inset ring-slate-200 hover:bg-slate-50 focus:z-20 focus:outline-offset-0 disabled:opacity-50 disabled:hover:bg-transparent transition-colors"
                >
                  <span className="sr-only">Previous</span>
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                </button>
                
                {[...Array(totalPages)].map((_, idx) => {
                  const pageNumber = idx + 1;
                  const isCurrent = pageNumber === currentPage;
                  
                  if (
                    pageNumber === 1 || 
                    pageNumber === totalPages || 
                    (pageNumber >= currentPage - 1 && pageNumber <= currentPage + 1)
                  ) {
                    return (
                      <button
                        key={pageNumber}
                        onClick={() => setCurrentPage(pageNumber)}
                        className={`relative inline-flex items-center px-4 py-2 text-sm font-semibold ring-1 ring-inset ring-slate-200 focus:z-20 focus:outline-offset-0 transition-colors ${
                          isCurrent 
                            ? 'z-10 bg-brand text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand' 
                            : 'text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        {pageNumber}
                      </button>
                    );
                  } else if (
                    pageNumber === currentPage - 2 || 
                    pageNumber === currentPage + 2
                  ) {
                    return (
                      <span key={pageNumber} className="relative inline-flex items-center px-4 py-2 text-sm font-semibold text-slate-900 ring-1 ring-inset ring-slate-200 focus:outline-offset-0">
                        ...
                      </span>
                    );
                  }
                  return null;
                })}

                <button
                  onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                  disabled={currentPage === totalPages}
                  className="relative inline-flex items-center rounded-r-xl px-2 py-2 text-slate-900 ring-1 ring-inset ring-slate-200 hover:bg-slate-50 focus:z-20 focus:outline-offset-0 disabled:opacity-50 disabled:hover:bg-transparent transition-colors"
                >
                  <span className="sr-only">Next</span>
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </nav>
            </div>
          </div>
          
          <div className="flex flex-1 justify-between sm:hidden items-center">
            <button
              onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
              disabled={currentPage === 1}
              className="relative inline-flex items-center rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              Previous
            </button>
            <span className="text-sm font-medium text-slate-900">
              {currentPage} / {totalPages}
            </span>
            <button
              onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
              disabled={currentPage === totalPages}
              className="relative inline-flex items-center rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              Next
            </button>
          </div>
        </motion.div>
      )}

      {/* View Interview Modal */}
      <AnimatePresence>
        {viewInterview && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }} 
              animate={{ opacity: 1 }} 
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-black/40 backdrop-blur-sm"
              onClick={() => setViewId(null)}
            />
            <motion.div 
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              className="relative w-full max-w-lg bg-white rounded-3xl shadow-2xl overflow-hidden border border-border/50"
            >
              {/* Dynamic Status Banner */}
              <div className={cn(
                "px-6 py-4 flex items-center justify-between border-b",
                statusOf(viewInterview) === 'Completed' ? "bg-emerald-50 border-emerald-100/50 text-emerald-700" :
                ['Cancelled', 'Missed'].includes(statusOf(viewInterview)) ? "bg-rose-50 border-rose-100/50 text-rose-700" :
                statusOf(viewInterview) === 'Scheduled' ? "bg-brand/5 border-brand/10 text-brand-strong" : "bg-amber-50 border-amber-100/50 text-amber-700"
              )}>
                <div className="flex items-center gap-2">
                  {statusOf(viewInterview) === 'Completed' ? (
                    <><CheckCircle2 className="w-5 h-5" /><span className="font-bold">Interview Completed</span></>
                  ) : statusOf(viewInterview) === 'Scheduled' ? (
                    <><CalendarClock className="w-5 h-5" /><span className="font-bold">Interview Scheduled</span></>
                  ) : statusOf(viewInterview) === 'Needs feedback' ? (
                    <><AlertTriangle className="w-5 h-5" /><span className="font-bold">Needs Your Feedback</span></>
                  ) : (
                    <><X className="w-5 h-5" /><span className="font-bold">{viewInterview.status === 'cancelled' ? 'Cancelled by the Candidate' : 'Candidate Did Not Join'}</span></>
                  )}
                </div>
                <button 
                  onClick={() => setViewId(null)}
                  className="p-1.5 hover:bg-black/5 rounded-full transition-colors opacity-70 hover:opacity-100"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="px-6 pb-6 pt-6 space-y-6">
                {/* Profile Block */}
                <div className="flex items-center gap-5">
                  <div aria-hidden="true" className="w-16 h-16 rounded-2xl bg-slate-500 text-white text-xl font-bold flex items-center justify-center shrink-0">{initials(viewInterview.candidateName)}</div>
                  <div>
                    <h3 className="text-2xl font-bold text-foreground leading-tight">{viewInterview.candidateName}</h3>
                    {viewInterview.experience && <p className="text-slate-900 text-sm font-semibold mt-1">{viewInterview.experience}</p>}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100">
                    <p className="text-xs text-slate-900 font-bold mb-1">Date & Time</p>
                    <p className="text-sm font-bold text-slate-800">{dateText(viewInterview.at)}</p>
                    <p className="text-sm text-slate-900">{slotText(viewInterview.at)}</p>
                  </div>
                  <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100">
                    <p className="text-xs text-slate-900 font-bold mb-1">Skills</p>
                    <p className="text-sm font-bold text-slate-800">{viewInterview.skills[0]}</p>
                    <p className="text-sm text-slate-900">{viewInterview.skills.slice(1).join(', ')}</p>
                  </div>
                  <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100">
                    <p className="text-xs text-slate-900 font-bold mb-1">Rating</p>
                    {viewInterview.rating ? (
                      <div className="flex items-center gap-1">
                        <Star className="w-4 h-4 text-amber-400 fill-amber-400" />
                        <span className="font-bold text-slate-800">{viewInterview.rating}/5</span>
                      </div>
                    ) : (
                      <span className="text-sm font-medium text-slate-900 italic">Not rated yet</span>
                    )}
                  </div>
                  <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100 flex flex-col items-center justify-center gap-2">
                    {viewInterview.meetingLink && statusOf(viewInterview) === 'Scheduled' ? (
                      <>
                      <a 
                        href={viewInterview.meetingLink}
                        target="_blank"
                        rel="noopener noreferrer" 
                        className="min-h-9 py-1.5 px-4 text-sm flex items-center gap-2 bg-brand hover:bg-brand/90 text-white rounded-xl font-bold transition-all shadow-sm"
                      >
                        <Video className="w-4 h-4" />
                        Join Call
                      </a>
                      <button type="button" onClick={() => { setLinkFor(viewInterview); setViewId(null); setLinkOpen(true); }} className="text-sm font-bold text-blue-600 hover:underline underline-offset-4">Change Link</button>
                      </>
                    ) : (
                      <span className="text-sm text-slate-900 italic">No link available</span>
                    )}
                  </div>
                </div>
              </div>
              {viewInterview.newTime && (
                <div className="mx-6 mb-6 rounded-2xl border border-amber-200 bg-amber-50 p-4">
                  <p className="text-sm font-bold text-slate-800">The candidate asks for a new time: {dateText(viewInterview.newTime)}, {slotText(viewInterview.newTime)}</p>
                  <fieldset className="mt-3">
                    <legend className="text-xs font-bold text-slate-900">Write a message for:</legend>
                    <div className="mt-1.5 flex flex-wrap gap-2">
                      {([['keepOldTime', 'Keep the Old Time'], ['acceptNewTime', 'Accept New Time']] as const).map(([kind, label]) => (
                        <label key={kind} className={cn('min-h-7 py-1 px-3 text-xs inline-flex items-center rounded-xl border font-bold cursor-pointer has-focus-visible:ring-3 has-focus-visible:ring-brand/40', replyFor === kind ? 'bg-brand border-brand text-white' : 'bg-white border-slate-200 text-slate-900')}>
                          <input type="radio" name="reply-for" value={kind} checked={replyFor === kind} onChange={() => setReplyFor(kind)} className="sr-only" />
                          {label}
                        </label>
                      ))}
                    </div>
                  </fieldset>
                  <div className="mt-3">
                    <CandidateNoteField key={`${viewInterview.id}-${replyFor}`} id="reply-note" interview={viewInterview} situation={replyFor} value={replyNote} onChange={setReplyNote} />
                    {replyNote.trim() && <p className="mt-1 text-xs text-slate-900">Sent when you click "{replyFor === 'keepOldTime' ? 'Keep the Old Time' : 'Accept New Time'}".</p>}
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button type="button" disabled={working} onClick={() => act(() => answerNewTime(viewInterview.id, true, replyFor === 'acceptNewTime' ? replyNote : ''))} className="min-h-9 py-1.5 px-4 text-sm bg-brand hover:bg-brand/90 text-white rounded-xl font-bold transition-colors disabled:opacity-60">Accept New Time</button>
                    <button type="button" disabled={working} onClick={() => act(() => answerNewTime(viewInterview.id, false, replyFor === 'keepOldTime' ? replyNote : ''))} className="min-h-9 py-1.5 px-4 text-sm bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 rounded-xl font-bold transition-colors disabled:opacity-60">Keep the Old Time</button>
                  </div>
                </div>
              )}
              {viewInterview.didWell && (
                <div className="px-6 pb-6 -mt-2 max-h-60 overflow-y-auto text-sm leading-relaxed">
                  <ul className="mb-3 space-y-1">
                    {viewInterview.scores.map(({ skill, score }) => <li key={skill} className="flex justify-between gap-4"><span className="text-slate-900">{skill}</span><span className="font-bold">{score} / 5</span></li>)}
                  </ul>
                  <p className="font-bold text-emerald-600">What went well</p>
                  <p className="text-slate-900 whitespace-pre-line">{viewInterview.didWell}</p>
                  <p className="mt-3 font-bold text-red-600">What to work on</p>
                  <p className="text-slate-900 whitespace-pre-line">{viewInterview.workOn}</p>
                </div>
              )}
              {actionError && <p role="alert" className="px-6 pb-4 text-sm font-medium text-red-600">{actionError}</p>}
              <div className="p-4 bg-slate-50 border-t border-border/50 flex flex-wrap justify-end gap-3">
                {statusOf(viewInterview) === 'Scheduled' && (
                  <button
                    type="button"
                    onClick={() => { setGuideFor(viewInterview); setViewId(null); setGuideOpen(true); }}
                    className="min-h-9 py-1.5 px-4 text-sm inline-flex items-center gap-2 bg-blue-50 border border-blue-100 text-brand-strong hover:bg-blue-100 rounded-xl font-bold transition-colors mr-auto"
                  >
                    <Sparkles className="w-4 h-4" aria-hidden="true" />
                    Get Ready
                  </button>
                )}
                {['Scheduled', 'Needs feedback'].includes(statusOf(viewInterview)) && (
                  <button
                    type="button"
                    onClick={() => { setNotesFor(viewInterview); setViewId(null); setNotesOpen(true); }}
                    className="min-h-9 py-1.5 px-4 text-sm inline-flex items-center gap-2 bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 rounded-xl font-bold transition-colors"
                  >
                    <NotebookPen className="w-4 h-4" aria-hidden="true" />
                    Notes
                  </button>
                )}
                {statusOf(viewInterview) === 'Needs feedback' && (
                  <button 
                    disabled={working}
                    onClick={() => act(() => markNoShow(viewInterview.id))}
                    className="min-h-9 py-1.5 px-4 text-sm bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 rounded-xl font-bold transition-colors disabled:opacity-60"
                  >
                    Candidate Did Not Join
                  </button>
                )}
                {['Needs feedback', 'Completed'].includes(statusOf(viewInterview)) && (
                  <button 
                    onClick={() => openFeedback(viewInterview)}
                    className="min-h-9 py-1.5 px-4 text-sm bg-brand hover:bg-brand/90 text-white rounded-xl font-bold transition-colors shadow-sm"
                  >
                    {viewInterview.didWell ? 'Edit Feedback' : 'Write Feedback'}
                  </button>
                )}
                <button 
                  onClick={() => setViewId(null)}
                  className="min-h-9 py-1.5 px-4 text-sm bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 rounded-xl font-bold transition-colors"
                >
                  Close
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {feedbackFor && (
        <FeedbackWriter
          key={feedbackFor.id}
          open={feedbackOpen}
          onOpenChange={setFeedbackOpen}
          interview={feedbackFor}
          onSave={async (scores, didWell, workOn) => {
            await saveFeedback(feedbackFor.id, scores, didWell, workOn);
            reload();
          }}
        />
      )}

      <InterviewerGuidePanel open={guideOpen} onOpenChange={setGuideOpen} interview={guideFor} />

      <InterviewNotesPanel open={notesOpen} onOpenChange={setNotesOpen} interview={notesFor} onWriteFeedback={openFeedback} />

      {linkFor && (
        <MeetingLinkPanel
          key={linkFor.id}
          open={linkOpen}
          onOpenChange={setLinkOpen}
          title={linkFor.meetingLink ? "Change meeting link" : "Add meeting link"}
          action="Save Link"
          interview={linkFor}
          onSave={async (link) => {
            await setMeetingLink(linkFor.id, link);
            reload();
          }}
        />
      )}

      {/* Give Back Confirmation Modal */}
      <AnimatePresence>
        {giveBack && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }} 
              animate={{ opacity: 1 }} 
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-black/40 backdrop-blur-sm"
              onClick={() => setGiveBack(null)}
            />
            <motion.div 
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              className="relative w-full max-w-md max-h-[90vh] overflow-y-auto bg-white rounded-3xl shadow-2xl border border-border/50 text-center p-6"
            >
              <div className="w-16 h-16 bg-rose-100 text-rose-500 rounded-full flex items-center justify-center mx-auto mb-4">
                <AlertTriangle className="w-8 h-8" />
              </div>
              <h3 className="text-xl font-bold text-foreground mb-2">Give back this interview?</h3>
              <p className="text-muted-foreground text-sm mb-6">
                Use this when you cannot come. Other interviewers can then pick it up.
              </p>
              <div className="mb-6">
                <CandidateNoteField id="give-back-note" interview={giveBack} situation="giveBack" value={giveBackNote} onChange={setGiveBackNote} />
              </div>
              {actionError && <p role="alert" className="mb-4 text-sm font-medium text-red-600">{actionError}</p>}
              <div className="flex gap-3">
                <button 
                  onClick={() => setGiveBack(null)}
                  className="min-h-9 py-1.5 px-4 text-sm flex-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-bold transition-colors"
                >
                  Cancel
                </button>
                <button 
                  disabled={working}
                  onClick={() => act(() => giveBackInterview(giveBack.id, giveBackNote), () => setGiveBack(null))}
                  className="min-h-9 py-1.5 px-4 text-sm flex-1 bg-rose-500 hover:bg-rose-600 text-white rounded-xl font-bold transition-colors shadow-sm"
                >
                  Give Back
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
