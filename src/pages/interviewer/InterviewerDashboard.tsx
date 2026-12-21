import React, { useState, useEffect } from 'react';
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
  Sparkles
} from 'lucide-react';
import FeedbackWriter from '../../components/FeedbackWriter';
import { InterviewerGuidePanel } from '../../components/InterviewerAIComponents';
import { CandidateNoteField, InterviewNotesPanel, MonthReviewCard, type NoteSituation } from '../../components/InterviewerAITools';
import MeetingLinkPanel from '../../components/MeetingLinkPanel';
import RatingBalanceCard from '../../components/RatingBalanceCard';
import { answerNewTime, endOf, giveBackInterview, isUpcoming, markNoShow, saveFeedback, setMeetingLink, timeText, useAssignedInterviews, type AssignedInterview } from '../../lib/interviews';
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

  // AI Interview Guide panel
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

  const feedbackButton = (interview: AssignedInterview, iconClass: string) => ['Needs feedback', 'Completed'].includes(statusOf(interview)) && (
    <button
      onClick={() => openFeedback(interview)}
      className="inline-flex items-center justify-center p-2 bg-blue-50 text-blue-600 hover:bg-blue-100 rounded-lg transition-colors"
      title={interview.didWell ? 'Edit Feedback' : 'Write Feedback'}
    >
      <FileEdit className={iconClass} />
    </button>
  );

  const guideButton = (interview: AssignedInterview, iconClass: string) => statusOf(interview) === 'Scheduled' && (
    <button
      type="button"
      onClick={() => {
        setGuideFor(interview);
        setGuideOpen(true);
      }}
      className="inline-flex items-center justify-center p-2 bg-blue-50 text-[#0085F7] hover:bg-blue-100 rounded-lg transition-colors"
      title="AI Interview Guide"
    >
      <Sparkles className={iconClass} />
    </button>
  );

  const notesButton = (interview: AssignedInterview, iconClass: string) => ['Scheduled', 'Needs feedback'].includes(statusOf(interview)) && (
    <button
      type="button"
      onClick={() => {
        setNotesFor(interview);
        setNotesOpen(true);
      }}
      className="inline-flex items-center justify-center p-2 bg-blue-50 text-[#0085F7] hover:bg-blue-100 rounded-lg transition-colors"
      title="Interview Notes"
    >
      <NotebookPen className={iconClass} />
    </button>
  );

  // Filter Data
  const filteredInterviews = interviews.filter(interview => {
    const matchesSearch = interview.candidateName.toLowerCase().includes(searchQuery.toLowerCase()) || 
                          interview.skills.some(skill => skill.toLowerCase().includes(searchQuery.toLowerCase()));
    
    let matchesDate = true;
    if (dateFrom && dayOf(interview.at) < dateFrom) matchesDate = false;
    if (dateTo && dayOf(interview.at) > dateTo) matchesDate = false;

    return matchesSearch && matchesDate;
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
  }, [searchQuery, dateFrom, dateTo]);

  return (
    <div className="w-full space-y-6">
      {/* Header section with Title */}
      <div>
        <h1 className="text-2xl font-bold font-heading text-foreground">Interviewer Dashboard</h1>
        <p className="text-muted-foreground mt-1 text-sm">
          Manage and review your upcoming and past interviews.
        </p>
      </div>

      <MonthReviewCard interviews={items} loading={loading} />

      <RatingBalanceCard />

      {/* Search & Filter Panel */}
      <div className="bg-white p-4 rounded-2xl shadow-sm border border-border/50 flex flex-col xl:flex-row gap-4 items-end xl:items-center justify-between">
        <div className="flex flex-col md:flex-row gap-4 w-full xl:w-auto flex-1">
          {/* Search */}
          <div className="relative w-full md:w-64 shrink-0">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <input 
              type="text" 
              placeholder="Search candidate or skill..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#0085F7]/20 focus:border-[#0085F7] transition-all"
            />
          </div>

          {/* Date Range */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <input 
                type="date" 
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                className="pl-3 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0085F7]/20 focus:border-[#0085F7] transition-all min-w-[140px]"
              />
            </div>
            <span className="text-muted-foreground text-sm font-medium">to</span>
            <div className="relative">
              <input 
                type="date" 
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                className="pl-3 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0085F7]/20 focus:border-[#0085F7] transition-all min-w-[140px]"
              />
            </div>
            
            <button className="min-h-9 py-1.5 px-4 text-sm bg-[#0085F7] hover:bg-[#0085F7]/90 text-white rounded-xl font-bold shadow-sm transition-all ml-1">
              Search
            </button>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-3 w-full xl:w-auto justify-between xl:justify-end">
          {/* View Toggle */}
          <div className="flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200">
            <button
              onClick={() => setViewMode('cards')}
              className={cn(
                "min-h-9 py-1.5 px-4 text-sm flex items-center gap-2 rounded-lg font-bold transition-all",
                viewMode === 'cards' 
                  ? "bg-white text-foreground shadow-sm" 
                  : "text-muted-foreground hover:text-foreground hover:bg-black/5"
              )}
            >
              <LayoutGrid className="w-4 h-4" />
              Cards
            </button>
            <button
              onClick={() => setViewMode('grid')}
              className={cn(
                "min-h-9 py-1.5 px-4 text-sm flex items-center gap-2 rounded-lg font-bold transition-all",
                viewMode === 'grid' 
                  ? "bg-white text-foreground shadow-sm" 
                  : "text-muted-foreground hover:text-foreground hover:bg-black/5"
              )}
            >
              <List className="w-4 h-4" />
              Grid
            </button>
          </div>

          <button 
            onClick={reload}
            className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-slate-900 hover:text-[#0085F7] hover:bg-[#0085F7]/5 transition-colors group"
            title="Reload Data"
          >
            <RefreshCw className={cn("w-5 h-5", loading && "animate-spin text-[#0085F7]")} />
          </button>
        </div>
      </div>

      {loadError && (
        <div role="alert" className="bg-white rounded-2xl border border-border/50 p-6 text-sm text-slate-900 shadow-sm">
          {loadError} <button type="button" onClick={reload} className="font-bold text-[#0085F7] hover:underline">Try Again</button>
        </div>
      )}

      {/* Content Area */}
      {viewMode === 'cards' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
          {paginatedInterviews.map(interview => (
            <div key={interview.id} className="bg-white rounded-3xl p-6 shadow-sm border border-border/50 hover:shadow-md hover:border-[#0085F7]/20 transition-all flex flex-col group relative overflow-hidden">
              {/* Top Row: Avatar & Status */}
              <div className="flex flex-wrap justify-between items-start gap-x-2 gap-y-3 mb-5 relative z-10">
                <div className="flex items-center gap-3 min-w-0">
                  <div aria-hidden="true" className="w-12 h-12 rounded-full bg-slate-500 text-white font-bold flex items-center justify-center shrink-0">{initials(interview.candidateName)}</div>
                  <div className="min-w-0">
                    <h3 className="font-bold text-foreground leading-tight group-hover:text-[#0085F7] transition-colors line-clamp-1">{interview.candidateName}</h3>
                    {interview.experience && <p className="text-xs text-muted-foreground mt-0.5 font-medium">{interview.experience}</p>}
                  </div>
                </div>
                <div className={cn("px-2.5 py-1 rounded-full text-[11px] font-bold border flex items-center shadow-sm whitespace-nowrap shrink-0", getStatusColor(statusOf(interview)))}>
                  {getStatusIcon(statusOf(interview))}
                  {statusOf(interview)}
                </div>
              </div>

              {/* Details Grid */}
              <div className="space-y-4 flex-1 relative z-10">
                <div className="flex items-start gap-3">
                  <div className="p-2 bg-blue-50 text-blue-600 rounded-xl shrink-0">
                    <Briefcase className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground font-semibold uppercase tracking-wider mb-0.5">Skills</p>
                    <p className="text-sm font-bold text-slate-800">{interview.skills[0]}</p>
                    <p className="text-xs text-slate-900 mt-0.5">{interview.skills.slice(1).join(', ')}</p>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <div className="p-2 bg-amber-50 text-amber-600 rounded-xl shrink-0">
                    <Calendar className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground font-semibold uppercase tracking-wider mb-0.5">Schedule</p>
                    <p className="text-sm font-bold text-slate-800">{dateText(interview.at)}</p>
                    <div className="flex items-center gap-1.5 text-xs text-slate-900 mt-0.5">
                      <Clock className="w-3.5 h-3.5" />
                      {slotText(interview.at)}
                    </div>
                    {interview.newTime && <button type="button" onClick={() => openDetails(interview)} className="mt-2 text-xs font-bold text-amber-700 underline underline-offset-4">New Time Requested</button>}
                  </div>
                </div>
              </div>

              {/* Bottom Row / Actions */}
              <div className="mt-6 pt-5 border-t border-slate-100 flex items-center justify-between relative z-10">
                {/* Rating */}
                <div className="flex flex-col">
                   <span className="text-[10px] text-muted-foreground font-bold uppercase tracking-wider mb-1">Rating</span>
                   {interview.rating ? (
                     <div className="flex items-center gap-1">
                       <Star className="w-4 h-4 text-amber-400 fill-amber-400" />
                       <span className="text-sm font-bold text-slate-800">{interview.rating}/5</span>
                     </div>
                   ) : (
                     <span className="text-sm font-semibold text-slate-900 italic">Not rated</span>
                   )}
                </div>

                {/* Card Actions */}
                <div className="flex items-center gap-2">
                  {guideButton(interview, 'w-5 h-5')}
                  {notesButton(interview, 'w-5 h-5')}
                  {feedbackButton(interview, 'w-5 h-5')}
                  <button 
                    onClick={() => openDetails(interview)}
                    className="inline-flex items-center justify-center p-2 bg-slate-100 text-slate-900 hover:bg-slate-200 hover:text-[#0085F7] rounded-lg transition-colors"
                    title="View Details"
                  >
                    <Eye className="w-5 h-5" />
                  </button>
                  {interview.status === 'scheduled' && interview.at.getTime() > Date.now() && (
                    <button 
                      onClick={() => { setActionError(''); setGiveBackNote(''); setGiveBack(interview); }}
                      className="inline-flex items-center justify-center p-2 bg-rose-50 text-rose-500 hover:bg-rose-500 hover:text-white rounded-lg transition-colors"
                      title="Give Back Interview"
                    >
                      <Undo2 className="w-5 h-5" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
          {filteredInterviews.length === 0 && !loadError && (
            <div className="col-span-full py-20 flex flex-col items-center justify-center text-center bg-white rounded-3xl border border-border/50 border-dashed">
              <div className="w-16 h-16 bg-slate-50 rounded-2xl flex items-center justify-center mb-4">
                <Search className="w-8 h-8 text-slate-300" />
              </div>
              <h3 className="text-lg font-bold text-slate-700">{loading ? 'Loading your interviews...' : items.length === 0 ? 'No interviews yet' : 'No interviews found'}</h3>
              {!loading && (
                <p className="text-slate-900 max-w-sm mt-1">{items.length === 0 ? 'Pick up an interview in Pickup Schedule. It then appears here.' : 'Try adjusting your search query or date range filters.'}</p>
              )}
            </div>
          )}
        </div>
      ) : (
        /* Streamlined Grid (Table) View */
        <div className="bg-white rounded-3xl shadow-sm border border-border/50 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="text-xs text-slate-900 uppercase bg-slate-50/80 border-b border-border/50">
                <tr>
                  <th className="px-6 py-4 font-bold tracking-wider">Candidate</th>
                  <th className="px-6 py-4 font-bold tracking-wider">Date & Time</th>
                  <th className="px-6 py-4 font-bold tracking-wider">Skills</th>
                  <th className="px-6 py-4 font-bold tracking-wider">Status</th>
                  <th className="px-6 py-4 font-bold tracking-wider text-center">Meeting</th>
                  <th className="px-6 py-4 font-bold tracking-wider text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {paginatedInterviews.map(interview => (
                  <tr key={interview.id} className="hover:bg-slate-50/50 transition-colors group">
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="flex items-center gap-3">
                        <div aria-hidden="true" className="w-9 h-9 rounded-full bg-slate-500 text-white text-xs font-bold flex items-center justify-center shrink-0">{initials(interview.candidateName)}</div>
                        <div>
                          <p className="font-bold text-slate-800 group-hover:text-[#0085F7] transition-colors">{interview.candidateName}</p>
                          {interview.experience && <p className="text-xs text-slate-900">{interview.experience}</p>}
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="flex flex-col">
                        <span className="font-bold text-slate-700">
                          {dateText(interview.at)}
                        </span>
                        <div className="flex items-center gap-1 text-xs text-slate-900 mt-0.5">
                          <Clock className="w-3.5 h-3.5" />
                          {slotText(interview.at)}
                        </div>
                        {interview.newTime && <button type="button" onClick={() => openDetails(interview)} className="mt-1 text-left text-xs font-bold text-amber-700 underline underline-offset-4">New Time Requested</button>}
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="flex flex-col">
                        <span className="font-bold text-slate-700">{interview.skills[0]}</span>
                        <span className="text-slate-900 text-xs mt-0.5">{interview.skills.slice(1).join(', ')}</span>
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className={cn("inline-flex px-2.5 py-1 rounded-full text-[11px] font-bold border items-center shadow-sm", getStatusColor(statusOf(interview)))}>
                        {getStatusIcon(statusOf(interview))}
                        {statusOf(interview)}
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-center">
                      {statusOf(interview) === 'Scheduled' && interview.meetingLink ? (
                        <a 
                          href={interview.meetingLink}
                          target="_blank"
                          rel="noopener noreferrer" 
                          className="min-h-7 py-1 px-3 text-xs inline-flex items-center gap-1.5 bg-[#0085F7]/10 text-[#0085F7] hover:bg-[#0085F7] hover:text-white rounded-lg transition-colors font-bold shadow-sm"
                          title="Join Meeting"
                        >
                          <Video className="w-3.5 h-3.5" />
                          Join
                        </a>
                      ) : (
                        <span className="text-slate-900 text-xs italic">--</span>
                      )}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-right">
                      <div className="flex items-center justify-end gap-2">
                        {guideButton(interview, 'w-4 h-4')}
                        {notesButton(interview, 'w-4 h-4')}
                        {feedbackButton(interview, 'w-4 h-4')}
                        <button 
                          onClick={() => openDetails(interview)}
                          className="inline-flex items-center justify-center p-2 bg-slate-100 text-slate-900 hover:bg-slate-200 hover:text-[#0085F7] rounded-lg transition-colors"
                          title="View Details"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        {interview.status === 'scheduled' && interview.at.getTime() > Date.now() && (
                          <button 
                            onClick={() => { setActionError(''); setGiveBackNote(''); setGiveBack(interview); }}
                            className="inline-flex items-center justify-center p-2 bg-rose-50 text-rose-500 hover:bg-rose-500 hover:text-white rounded-lg transition-colors"
                            title="Give Back Interview"
                          >
                            <Undo2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
                {filteredInterviews.length === 0 && (
                  <tr>
                    <td colSpan={8} className="px-6 py-12 text-center text-slate-900">
                      {loading ? 'Loading your interviews...' : items.length === 0 ? 'No interviews yet. Pick one up in Pickup Schedule.' : 'No interviews found matching your criteria.'}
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
                            ? 'z-10 bg-[#0085F7] text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0085F7]' 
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
                statusOf(viewInterview) === 'Scheduled' ? "bg-[#0085F7]/5 border-[#0085F7]/10 text-[#0085F7]" : "bg-amber-50 border-amber-100/50 text-amber-700"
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
                    <p className="text-xs text-muted-foreground font-bold uppercase tracking-wider mb-1">Date & Time</p>
                    <p className="text-sm font-bold text-slate-800">{dateText(viewInterview.at)}</p>
                    <p className="text-sm text-slate-900">{slotText(viewInterview.at)}</p>
                  </div>
                  <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100">
                    <p className="text-xs text-muted-foreground font-bold uppercase tracking-wider mb-1">Skills</p>
                    <p className="text-sm font-bold text-slate-800">{viewInterview.skills[0]}</p>
                    <p className="text-sm text-slate-900">{viewInterview.skills.slice(1).join(', ')}</p>
                  </div>
                  <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100">
                    <p className="text-xs text-muted-foreground font-bold uppercase tracking-wider mb-1">Rating</p>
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
                        className="min-h-9 py-1.5 px-4 text-sm flex items-center gap-2 bg-[#0085F7] hover:bg-[#0085F7]/90 text-white rounded-xl font-bold transition-all shadow-sm"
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
                        <label key={kind} className={cn('min-h-7 py-1 px-3 text-xs inline-flex items-center rounded-xl border font-bold cursor-pointer has-focus-visible:ring-3 has-focus-visible:ring-[#0085F7]/40', replyFor === kind ? 'bg-[#0085F7] border-[#0085F7] text-white' : 'bg-white border-slate-200 text-slate-900')}>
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
                    <button type="button" disabled={working} onClick={() => act(() => answerNewTime(viewInterview.id, true, replyFor === 'acceptNewTime' ? replyNote : ''))} className="min-h-9 py-1.5 px-4 text-sm bg-[#0085F7] hover:bg-[#0085F7]/90 text-white rounded-xl font-bold transition-colors disabled:opacity-60">Accept New Time</button>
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
                    className="min-h-9 py-1.5 px-4 text-sm inline-flex items-center gap-2 bg-blue-50 border border-blue-100 text-[#0085F7] hover:bg-blue-100 rounded-xl font-bold transition-colors mr-auto"
                  >
                    <Sparkles className="w-4 h-4" aria-hidden="true" />
                    Get Ready with AI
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
                    className="min-h-9 py-1.5 px-4 text-sm bg-[#0085F7] hover:bg-[#0085F7]/90 text-white rounded-xl font-bold transition-colors shadow-sm"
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
          title="Change meeting link"
          action="Save link"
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
