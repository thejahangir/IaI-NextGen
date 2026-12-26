import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { 
  Briefcase, 
  MapPin, 
  IndianRupee, 
  Clock, 
  Building2, 
  Search,
  Filter,
  CheckCircle2,
  AlertCircle,
  Check,
  Sparkles,
  X,
  ArrowUpDown
} from 'lucide-react';
import ResumeCheck from '../../components/ResumeCheck';
import JobMatchCoach from '../../components/JobMatchCoach';
import SidePanel from '../../components/SidePanel';
import { ApplicationNoteField, candidateFacts, PayCheckPanel } from '../../components/CandidateJobAI';
import {
  APPLICATION_BADGE, APPLICATION_NEWS, applyForJob, canWithdraw, dateText, setApplicationNote, useMyApplications, withdrawApplication, type Application
} from '../../lib/applications';
import { skillFeedback, useMyInterviews } from '../../lib/interviews';
import { useAuth } from '../../lib/auth';
import { mySkills } from '../../lib/candidateSkills';
import { useProfile } from '../../lib/profile';
import {
  experienceText, filterJobs, JOB_TYPES, locationText, NO_FILTERS, payText, postedText, rankJobs, useOpenJobs, WORK_MODES,
  type Job, type JobFilters, type JobMatch
} from '../../lib/jobs';
import { cn } from '@/lib/utils';

const EXPERIENCE_CHOICES = ['0-2', '3-5', '6-8', '9-12', '12-50'];

/** Skills of a job. A tick marks the ones the candidate has. */
function JobSkills({ match }: { match: JobMatch }) {
  return (
    <ul className="flex flex-wrap gap-2">
      {match.job.skills.map(skill => {
        const mine = match.shared.includes(skill);
        return (
          <li key={skill} className={cn("inline-flex items-center gap-1 px-3 py-1 text-xs font-bold rounded-lg border", mine ? "bg-blue-50 text-blue-700 border-blue-100" : "bg-slate-50 text-slate-900 border-slate-200")}>
            {mine && <Check className="w-3.5 h-3.5" aria-hidden="true" />}
            {skill}
            <span className="sr-only">{mine ? ", you have this" : ", not in your profile"}</span>
          </li>
        );
      })}
    </ul>
  );
}

const matchText = ({ shared, job }: JobMatch) =>
  shared.length === 0 ? 'None of these skills are in your profile yet' : `You match ${shared.length} of ${job.skills.length} skills`;

/** How well the candidate's skills cover the job's skills, in three plain levels. */
function matchLevel({ shared, job }: JobMatch) {
  const share = job.skills.length ? shared.length / job.skills.length : 0;
  if (share >= 0.75) return { text: 'Strong match', bars: 3, className: 'text-emerald-700 bg-emerald-50 border-emerald-200', bar: 'bg-emerald-600' };
  if (share >= 0.4) return { text: 'Good match', bars: 2, className: 'text-blue-700 bg-blue-50 border-blue-200', bar: 'bg-[#0085F7]' };
  return { text: 'Low match', bars: 1, className: 'text-slate-900 bg-slate-50 border-slate-200', bar: 'bg-slate-500' };
}

function MatchMeter({ match }: { match: JobMatch }) {
  const level = matchLevel(match);
  return (
    <span className={cn('inline-flex items-center gap-2 rounded-full border px-2.5 py-0.5 text-xs font-bold', level.className)}>
      <span className="flex items-end gap-0.5" aria-hidden="true">
        {[1, 2, 3].map((n) => (
          <span key={n} className={cn('w-1 rounded-sm', n === 1 ? 'h-1.5' : n === 2 ? 'h-2.5' : 'h-3.5', n <= level.bars ? level.bar : 'bg-slate-200')} />
        ))}
      </span>
      {level.text}
    </span>
  );
}

type SortBy = 'match' | 'newest' | 'pay';
const SORTS: { value: SortBy; label: string }[] = [
  { value: 'match', label: 'Best Match' },
  { value: 'newest', label: 'Newest' },
  { value: 'pay', label: 'Highest Pay' },
];

/** "6-8 Years" from the profile, as the experience filter writes it. */
const experienceFilter = (experience: string) => (experience.startsWith('12+') ? '12-50' : experience.replace(/\s*Years?$/i, ''));

const linkButton = 'inline-flex items-center gap-1.5 rounded text-sm font-bold text-blue-600 hover:underline underline-offset-4 outline-none focus-visible:ring-3 focus-visible:ring-[#0085F7]/40';

export default function CandidateApplyJobs() {
  const { user } = useAuth();
  // The dashboard links straight to the Applied Jobs tab.
  const [params, setParams] = useSearchParams();
  const activeTab = params.get('tab') === 'applied' ? 'applied' : 'available';
  const setActiveTab = (tab: 'available' | 'applied') => setParams(tab === 'applied' ? { tab } : {}, { replace: true });
  const applications = useMyApplications(user?.id ?? '');
  const { jobs, loading, error, reload } = useOpenJobs();
  const { profile } = useProfile();
  const skills = mySkills(profile);
  // For the AI note and pay check: the average rating and the skills scored 4 or 5.
  const interviews = useMyInterviews();
  const rated = interviews.items.filter((i) => i.rating !== null);
  const myRating = rated.length > 0 ? Math.round((rated.reduce((sum, i) => sum + (i.rating as number), 0) / rated.length) * 10) / 10 : null;
  const facts = candidateFacts(
    profile,
    myRating,
    skillFeedback(interviews.items, profile?.primarySkill ?? '').filter((s) => s.score >= 4).map((s) => `${s.name}: ${s.score} of 5`),
  );
  const [note, setNote] = useState('');
  const [payOpen, setPayOpen] = useState(false);
  const [filters, setFilters] = useState<JobFilters>(NO_FILTERS);
  const [showFilters, setShowFilters] = useState(false);
  const [sortBy, setSortBy] = useState<SortBy>('match');
  const ranked = rankJobs(filterJobs(jobs, filters), skills);
  const matches =
    sortBy === 'newest' ? [...ranked].sort((a, b) => b.job.postingStDate.localeCompare(a.job.postingStDate))
    : sortBy === 'pay' ? [...ranked].sort((a, b) => b.job.highestPay - a.job.highestPay)
    : ranked;
  // One-tap filters: remote work, the cities with the most jobs, and the candidate's own experience.
  const topCities = [...jobs.reduce((m, j) => (j.city && j.workMode !== 'Remote' ? m.set(j.city, (m.get(j.city) ?? 0) + 1) : m), new Map<string, number>())]
    .sort((a, b) => b[1] - a[1]).slice(0, 3).map(([city]) => city);
  const myExperience = profile?.experience ? experienceFilter(profile.experience) : '';
  const quickFilters: { label: string; field: keyof JobFilters; value: string }[] = [
    { label: 'Remote', field: 'workMode', value: 'Remote' },
    ...topCities.map((city) => ({ label: city, field: 'city' as const, value: city })),
    ...(EXPERIENCE_CHOICES.includes(myExperience) ? [{ label: 'Fits My Experience', field: 'experience' as const, value: myExperience }] : []),
  ];
  const filterCount = [filters.city, filters.experience, filters.jobType, filters.workMode].filter(Boolean).length;
  const filterFields: { field: keyof JobFilters; label: string; options: { value: string; label: string }[] }[] = [
    { field: 'city', label: 'Location', options: [...new Set<string>(jobs.map(j => j.city).filter(Boolean))].sort().map(value => ({ value, label: value })) },
    { field: 'experience', label: 'Your experience', options: EXPERIENCE_CHOICES.map(value => ({ value, label: value === '12-50' ? 'More than 12 years' : `${value} years` })) },
    { field: 'jobType', label: 'Job type', options: JOB_TYPES.map(value => ({ value, label: value })) },
    { field: 'workMode', label: 'Work mode', options: WORK_MODES.map(value => ({ value, label: value })) },
  ];

  // UX States
  const [selectedApplication, setSelectedApplication] = useState<Application | null>(null);
  const [confirmApplyJob, setConfirmApplyJob] = useState<Job | null>(null);
  const [confirmWithdraw, setConfirmWithdraw] = useState<Application | null>(null);
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState('');
  const [sentMessage, setSentMessage] = useState('');

  // Resume check panel. The job stays set while the panel closes.
  const [checkJob, setCheckJob] = useState<Job | null>(null);
  const [checkOpen, setCheckOpen] = useState(false);

  // Job match coach panel
  const [matchJob, setMatchJob] = useState<Job | null>(null);
  const [matchOpen, setMatchOpen] = useState(false);

  // Job details panel
  const [detailsMatch, setDetailsMatch] = useState<JobMatch | null>(null);
  const [detailsOpen, setDetailsOpen] = useState(false);

  const closeConfirm = () => {
    if (sending) return;
    setConfirmApplyJob(null);
    setConfirmWithdraw(null);
    setSendError('');
  };

  /** `save` can return a message that replaces the usual one. */
  const send = async (save: () => Promise<string | void>, message: string) => {
    if (sending) return;
    setSending(true);
    setSendError('');
    try {
      const other = await save();
      await applications.reload();
      setSentMessage(other || message);
      setConfirmApplyJob(null);
      setConfirmWithdraw(null);
      setSelectedApplication(null);
    } catch (err) {
      setSendError((err as Error).message);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="w-full space-y-8 pb-12">
      
      {/* Header & Tabs */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
        <div>
          <h1 className="text-3xl font-bold font-heading text-slate-800">Job Board</h1>
          <p className="text-slate-900 mt-1">Discover new opportunities or track your applications.</p>
        </div>

        {/* Tab Navigation */}
        <div className="flex p-1 bg-slate-100/80 backdrop-blur-sm rounded-xl border border-slate-200/60 self-start">
          <button
            onClick={() => setActiveTab('available')}
            className={cn(
              "min-h-9 py-1.5 px-4 text-sm rounded-lg font-bold transition-all",
              activeTab === 'available' 
                ? "bg-white text-[#0085F7] shadow-sm" 
                : "text-slate-900 hover:text-[#0085F7]"
            )}
          >
            New Jobs
          </button>
          <button
            onClick={() => setActiveTab('applied')}
            className={cn(
              "min-h-9 py-1.5 px-4 text-sm rounded-lg font-bold transition-all",
              activeTab === 'applied' 
                ? "bg-white text-[#0085F7] shadow-sm" 
                : "text-slate-900 hover:text-[#0085F7]"
            )}
          >
            Applied Jobs{applications.items.length > 0 && ` (${applications.items.length})`}
          </button>
        </div>
      </div>

      <p role="status" className={sentMessage ? "rounded-2xl bg-emerald-50 border border-emerald-100 px-5 py-3 text-sm font-medium text-emerald-700" : "sr-only"}>{sentMessage}</p>
      {applications.error && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-red-50 border border-red-100 px-5 py-3 text-sm text-red-600">
          {applications.error}
          <button type="button" onClick={applications.reload} className="min-h-9 py-1.5 px-4 text-sm bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 rounded-xl font-bold transition-colors">Try Again</button>
        </div>
      )}

      {/* Main Content Area */}
      {activeTab === 'available' ? (
        <div className="space-y-6 animate-in fade-in slide-in-from-bottom-2 duration-300">
          
          {/* Search & Filter Bar */}
          <div className="flex flex-col md:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-900" />
              <input
                type="search"
                aria-label="Search jobs"
                placeholder="Search by job title, skill, or company..."
                value={filters.search}
                onChange={(e) => setFilters(f => ({ ...f, search: e.target.value }))}
                className="w-full pl-11 pr-4 py-3 bg-white border border-slate-200 rounded-2xl text-sm focus:outline-none focus:ring-2 focus:ring-[#0085F7]/20 focus:border-[#0085F7] transition-all shadow-sm"
              />
            </div>
            <div className="flex flex-wrap items-center gap-2">
            <label className="relative inline-flex items-center">
              <span className="sr-only">Sort By</span>
              <ArrowUpDown className="absolute left-3 w-4 h-4 text-slate-900 pointer-events-none" aria-hidden="true" />
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortBy)}
                className="min-h-9 py-1.5 pl-9 pr-3 text-sm bg-white border border-slate-200 rounded-xl text-slate-900 font-bold hover:bg-slate-50 shadow-sm outline-none focus-visible:ring-3 focus-visible:ring-[#0085F7]/40"
              >
                {SORTS.map((s) => <option key={s.value} value={s.value}>Sort: {s.label}</option>)}
              </select>
            </label>
            <button
              type="button"
              aria-expanded={showFilters}
              onClick={() => setShowFilters(!showFilters)}
              className="min-h-9 py-1.5 px-4 text-sm shrink-0 bg-white border border-slate-200 rounded-xl text-slate-700 font-bold hover:bg-slate-50 transition-colors flex items-center justify-center gap-2 shadow-sm">
              <Filter className="w-4 h-4" />
              Filters{filterCount > 0 && ` (${filterCount})`}
            </button>
            <button
              type="button"
              onClick={() => setPayOpen(true)}
              className="min-h-9 py-1.5 px-4 text-sm shrink-0 bg-blue-50 border border-blue-100 rounded-xl text-[#0085F7] font-bold hover:bg-blue-100 transition-colors flex items-center justify-center gap-2 shadow-sm outline-none focus-visible:ring-3 focus-visible:ring-[#0085F7]/40">
              <IndianRupee className="w-4 h-4" aria-hidden="true" />
              Pay Check
            </button>
            </div>
          </div>

          {quickFilters.length > 0 && (
            <div role="group" aria-label="Quick filters" className="flex flex-wrap gap-2">
              {quickFilters.map((q) => {
                const on = filters[q.field] === q.value;
                return (
                  <button
                    key={`${q.field}-${q.value}`}
                    type="button"
                    aria-pressed={on}
                    onClick={() => setFilters((f) => ({ ...f, [q.field]: on ? '' : q.value }))}
                    className={cn(
                      'min-h-7 py-1 px-3 text-xs rounded-xl font-bold border inline-flex items-center gap-1 transition-colors outline-none focus-visible:ring-3 focus-visible:ring-[#0085F7]/40',
                      on ? 'bg-[#0085F7] text-white border-[#0085F7]' : 'bg-white text-slate-900 border-slate-200 hover:bg-slate-50'
                    )}
                  >
                    {on && <Check className="w-3.5 h-3.5" aria-hidden="true" />}
                    {q.label}
                  </button>
                );
              })}
            </div>
          )}

          {showFilters && (
            <div className="bg-white rounded-3xl p-6 shadow-sm border border-slate-200/60 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {filterFields.map(({ field, label, options }) => (
                <div key={field} className="space-y-2">
                  <label htmlFor={`filter-${field}`} className="text-sm font-bold text-slate-700 ml-1">{label}</label>
                  <select
                    id={`filter-${field}`}
                    value={filters[field]}
                    onChange={(e) => setFilters(f => ({ ...f, [field]: e.target.value }))}
                    className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#0085F7]/20 focus:border-[#0085F7] transition-all text-slate-700 font-medium"
                  >
                    <option value="">Any</option>
                    {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                  </select>
                </div>
              ))}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-sm">
            <p role="status" className="text-slate-900">
              {loading ? 'Loading jobs...' : error ? '' : `${matches.length} ${matches.length === 1 ? 'job' : 'jobs'}${profile && skills.length === 0 ? '. Add your skills in My Profile to see the best matches first' : sortBy === 'match' ? ', best match for your skills first' : sortBy === 'newest' ? ', newest first' : ', highest pay first'}`}
            </p>
            {(filterCount > 0 || filters.search) && (
              <button type="button" onClick={() => setFilters(NO_FILTERS)} className="inline-flex items-center gap-1 rounded font-bold text-blue-600 hover:underline underline-offset-4 outline-none focus-visible:ring-3 focus-visible:ring-[#0085F7]/40">
                <X className="w-4 h-4" aria-hidden="true" />
                Clear Search and Filters
              </button>
            )}
          </div>

          {error ? (
            <div role="alert" className="bg-white rounded-3xl p-8 text-center shadow-sm border border-slate-200/60">
              <p className="text-slate-900">{error}</p>
              <button type="button" onClick={reload} className="min-h-9 py-1.5 px-4 text-sm mt-4 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 rounded-xl font-bold transition-colors">Try Again</button>
            </div>
          ) : !loading && matches.length === 0 && (
            <div className="bg-white rounded-3xl p-8 text-center shadow-sm border border-slate-200/60">
              <p className="font-bold text-slate-800">{jobs.length === 0 ? 'No open jobs right now' : 'No jobs match your search'}</p>
              <p className="mt-1 text-sm text-slate-900">{jobs.length === 0 ? 'New jobs appear here as soon as they are posted.' : 'Try fewer words or clear a filter.'}</p>
            </div>
          )}

          {/* Job List */}
          <div className="grid grid-cols-1 gap-4">
            {!error && matches.map(({ job, ...match }) => {
              const application = applications.items.find(a => a.job.id === job.id);
              return (
              <div key={job.id} className="bg-white rounded-3xl p-6 shadow-sm border border-slate-200/60 hover:shadow-md transition-all group">
                <div className="flex flex-col lg:flex-row justify-between gap-6">
                  
                  {/* Job Details */}
                  <div className="space-y-4 flex-1">
                    <div>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                        <h3 className="text-xl font-bold text-slate-800 group-hover:text-[#0085F7] transition-colors">{job.jobTitle}</h3>
                        {application && (
                          <span className={cn("px-2.5 py-0.5 rounded-full text-xs font-bold border", APPLICATION_BADGE[application.status])}>{application.status}</span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 mt-1 text-slate-900">
                        <Building2 className="w-4 h-4" />
                        <span className="font-medium">{job.company}</span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-4 text-sm text-slate-900">
                      <div className="flex items-center gap-1.5">
                        <MapPin className="w-4 h-4" />
                        <span>{locationText(job)}</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Briefcase className="w-4 h-4" />
                        <span>{experienceText(job)}</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <IndianRupee className="w-4 h-4" />
                        <span>{payText(job).replaceAll('₹', '')}</span>
                      </div>
                      <div className="flex items-center gap-1.5 bg-slate-100 px-2.5 py-1 rounded-md text-slate-900 font-medium text-xs">
                        {job.jobType}
                      </div>
                    </div>

                    <div className="pt-2">
                      <div className="mb-2 flex flex-wrap items-center gap-2">
                        <MatchMeter match={{ job, ...match }} />
                        <p className={cn("text-sm font-bold", match.shared.length > 0 ? "text-slate-800" : "text-slate-900")}>{matchText({ job, ...match })}</p>
                      </div>
                      <JobSkills match={{ job, ...match }} />
                    </div>
                    <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
                      <button
                        type="button"
                        aria-haspopup="dialog"
                        aria-label={`View details of ${job.jobTitle} at ${job.company}`}
                        onClick={() => {
                          setDetailsMatch({ job, ...match });
                          setDetailsOpen(true);
                        }}
                        className={linkButton}
                      >
                        View Details
                      </button>
                      <button
                        type="button"
                        aria-haspopup="dialog"
                        onClick={() => {
                          setCheckJob(job);
                          setCheckOpen(true);
                        }}
                        className={linkButton}
                      >
                        <Sparkles className="w-4 h-4" aria-hidden="true" />
                        Check My Resume
                      </button>
                      <button
                        type="button"
                        aria-haspopup="dialog"
                        onClick={() => {
                          setMatchJob(job);
                          setMatchOpen(true);
                        }}
                        className={linkButton}
                      >
                        <Sparkles className="w-4 h-4" aria-hidden="true" />
                        Explain Job Match
                      </button>
                    </div>
                  </div>

                  {/* Job Actions */}
                  <div className="flex flex-col justify-between items-start lg:items-end gap-3 border-t lg:border-t-0 lg:border-l border-slate-100 pt-4 lg:pt-0 lg:pl-6 shrink-0 min-w-[160px]">
                    <div className="flex items-center gap-1.5 text-xs font-medium text-slate-900">
                      <Clock className="w-3.5 h-3.5" />
                      {postedText(job)}
                    </div>
                    <div className="w-full lg:w-48 space-y-2">
                    {application ? (
                      <>
                        <p className="text-sm text-slate-900 lg:text-right">Applied on {dateText(application.appliedAt)}</p>
                        {canWithdraw(application.status) && (
                          <button
                            type="button"
                            disabled={applications.loading}
                            onClick={() => {
                              setSentMessage('');
                              setConfirmWithdraw(application);
                            }}
                            className="block lg:ml-auto rounded text-sm font-bold text-red-600 hover:underline underline-offset-4 disabled:opacity-60 outline-none focus-visible:ring-3 focus-visible:ring-red-300"
                          >
                            Withdraw Application
                          </button>
                        )}
                      </>
                    ) : (
                      <button
                        type="button"
                        disabled={applications.loading}
                        onClick={() => {
                          setSentMessage('');
                          setNote('');
                          setConfirmApplyJob(job);
                        }}
                        className="min-h-9 py-1.5 px-4 text-sm w-full rounded-xl font-bold transition-all shadow-sm disabled:opacity-60 bg-[#0085F7] hover:bg-[#0085F7]/90 text-white shadow-[#0085F7]/20"
                      >
                        Apply Now
                      </button>
                    )}
                    </div>
                  </div>

                </div>
              </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="space-y-6 animate-in fade-in slide-in-from-bottom-2 duration-300">
          
          {applications.items.length === 0 && !applications.error && (
            <div role="status" className="bg-white rounded-3xl p-8 text-center shadow-sm border border-slate-200/60">
              <p className="font-bold text-slate-800">{applications.loading ? 'Loading your applications...' : 'You have not applied for a job yet'}</p>
              {!applications.loading && <p className="mt-1 text-sm text-slate-900">Choose a job in New Jobs and press Apply Now.</p>}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {applications.items.map(({ job, ...application }) => (
              <div key={application.id} className="bg-white rounded-3xl p-6 shadow-sm border border-slate-200/60 hover:shadow-md transition-all flex flex-col h-full">
                <div className="flex justify-between items-start mb-4">
                  <div className="w-12 h-12 bg-slate-50 text-slate-900 rounded-xl flex items-center justify-center border border-slate-100 shrink-0">
                    <Building2 className="w-6 h-6" />
                  </div>
                  <span className={cn("px-3 py-1 rounded-full text-xs font-bold border", APPLICATION_BADGE[application.status])}>
                    {application.status}
                  </span>
                </div>
                
                <h3 className="text-lg font-bold text-slate-800 line-clamp-1">{job.jobTitle}</h3>
                <p className="text-slate-900 font-medium text-sm mt-1 mb-4">{job.company}</p>
                
                <div className="space-y-2 mt-auto pt-4 border-t border-slate-100">
                  <div className="flex items-center gap-2 text-sm text-slate-900">
                    <MapPin className="w-4 h-4 shrink-0" />
                    <span className="truncate">{locationText(job)}</span>
                  </div>
                  <div className="flex items-center gap-2 text-sm text-slate-900">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>Applied on {dateText(application.appliedAt)}</span>
                  </div>
                </div>

                <button 
                  onClick={() => {
                    setSentMessage('');
                    setSelectedApplication({ job, ...application });
                  }}
                  className="min-h-9 py-1.5 px-4 text-sm w-full mt-6 bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-xl font-bold transition-colors"
                >
                  View Details
                </button>
              </div>
            ))}
          </div>

        </div>
      )}

      {checkJob && (
        <ResumeCheck
          key={checkJob.id}
          open={checkOpen}
          onOpenChange={setCheckOpen}
          job={{ title: checkJob.jobTitle, company: checkJob.company, experience: experienceText(checkJob), skills: checkJob.skills }}
        />
      )}

      {matchJob && (
        <JobMatchCoach
          open={matchOpen}
          onOpenChange={setMatchOpen}
          job={{
            id: matchJob.id,
            title: matchJob.jobTitle,
            company: matchJob.company,
            experience: experienceText(matchJob),
            skills: matchJob.skills,
            description: matchJob.description,
          }}
        />
      )}

      <SidePanel open={detailsOpen} onOpenChange={setDetailsOpen} title="Job details" icon={Briefcase}>
        {detailsMatch && (
          <div className="flex-1 overflow-y-auto p-6">
            <h3 className="text-xl font-bold">{detailsMatch.job.jobTitle}</h3>
            <p className="text-slate-900">{detailsMatch.job.company}</p>
            <dl className="mt-5 grid grid-cols-2 gap-4 rounded-2xl bg-slate-50 border border-slate-100 p-5 text-sm">
              {[
                ['Location', locationText(detailsMatch.job)],
                ['Job type', detailsMatch.job.jobType],
                ['Experience', experienceText(detailsMatch.job)],
                ['Pay', payText(detailsMatch.job)],
              ].map(([label, value]) => (
                <div key={label}>
                  <dt className="text-slate-900">{label}</dt>
                  <dd className="font-bold">{value}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-6 mb-2 text-sm font-bold">{matchText(detailsMatch)}</p>
            <JobSkills match={detailsMatch} />
            <h4 className="mt-6 text-sm font-bold">About the job</h4>
            <p className="mt-2 text-sm text-slate-900 leading-relaxed whitespace-pre-line break-words">{detailsMatch.job.description}</p>
          </div>
        )}
      </SidePanel>

      {/* UX Modals */}
      
      <PayCheckPanel open={payOpen} onOpenChange={setPayOpen} jobs={jobs} facts={facts} city={profile?.city ?? ''} />

      {/* Apply Confirmation Modal */}
      {confirmApplyJob && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl p-6 md:p-8 w-full max-w-md max-h-[90vh] overflow-y-auto shadow-xl border border-slate-200 animate-in zoom-in-95 duration-200">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 bg-blue-50 text-[#0085F7] rounded-full flex items-center justify-center shrink-0">
                <Briefcase className="w-5 h-5" />
              </div>
              <h3 className="text-xl font-bold text-slate-800">Confirm Application</h3>
            </div>
            <p className="text-sm text-slate-900 mb-6">
              Apply for <b className="text-slate-800">{confirmApplyJob.jobTitle}</b> at {confirmApplyJob.company}? The recruiter will see your name, email, profile, resume and interview rating.
            </p>
            <ApplicationNoteField job={confirmApplyJob} facts={facts} value={note} onChange={setNote} disabled={sending} />
            {sendError && <p role="alert" className="-mt-2 mb-6 text-sm font-medium text-red-600">{sendError}</p>}
            <div className="flex gap-3">
              <button 
                onClick={closeConfirm}
                className="min-h-9 py-1.5 px-4 text-sm flex-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-bold transition-colors"
              >
                Cancel
              </button>
              <button 
                disabled={sending}
                onClick={() => {
                  const job = confirmApplyJob;
                  const applied = `You applied for ${job.jobTitle} at ${job.company}.`;
                  send(async () => {
                    await applyForJob(job.id);
                    if (!note.trim()) return;
                    // The application is sent even when the note cannot be saved.
                    try {
                      await setApplicationNote(job.id, note);
                      return `${applied} Your note was sent with it.`;
                    } catch (err) {
                      return `${applied} Your note was not saved: ${(err as Error).message}`;
                    }
                  }, applied);
                }}
                className="min-h-9 py-1.5 px-4 text-sm flex-1 disabled:opacity-60 bg-[#0085F7] hover:bg-[#0085F7]/90 text-white rounded-xl font-bold transition-all shadow-sm shadow-[#0085F7]/20"
              >
                {sending ? 'Sending...' : 'Confirm'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Withdraw Confirmation Modal */}
      {confirmWithdraw && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl p-6 md:p-8 w-full max-w-md shadow-xl border border-slate-200 animate-in zoom-in-95 duration-200">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 bg-red-50 text-red-500 rounded-full flex items-center justify-center shrink-0">
                <AlertCircle className="w-5 h-5" />
              </div>
              <h3 className="text-xl font-bold text-slate-800">Withdraw Application</h3>
            </div>
            <p className="text-sm text-slate-900 mb-8">
              Withdraw your application for <b className="text-slate-800">{confirmWithdraw.job.jobTitle}</b> at {confirmWithdraw.job.company}? You can apply again while the job is open.
            </p>
            {sendError && <p role="alert" className="-mt-4 mb-6 text-sm font-medium text-red-600">{sendError}</p>}
            <div className="flex gap-3">
              <button 
                onClick={closeConfirm}
                className="min-h-9 py-1.5 px-4 text-sm flex-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-bold transition-colors"
              >
                Cancel
              </button>
              <button 
                disabled={sending}
                onClick={() => send(() => withdrawApplication(confirmWithdraw), `You withdrew your application for ${confirmWithdraw.job.jobTitle} at ${confirmWithdraw.job.company}.`)}
                className="min-h-9 py-1.5 px-4 text-sm flex-1 disabled:opacity-60 bg-red-50 hover:bg-red-100 text-red-600 rounded-xl font-bold transition-all shadow-sm border border-red-100"
              >
                {sending ? 'Withdrawing...' : 'Withdraw'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* View Details Modal */}
      {selectedApplication && !confirmWithdraw && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl p-6 md:p-8 w-full max-w-lg shadow-xl border border-slate-200 animate-in zoom-in-95 duration-200">
            <div className="flex justify-between items-start mb-6 gap-4">
              <div>
                <h3 className="text-2xl font-bold text-slate-800 leading-tight">{selectedApplication.job.jobTitle}</h3>
                <p className="text-slate-900 font-medium mt-1">{selectedApplication.job.company}</p>
              </div>
              <span className={cn("px-3 py-1 rounded-full text-xs font-bold border whitespace-nowrap shrink-0", APPLICATION_BADGE[selectedApplication.status])}>
                {selectedApplication.status}
              </span>
            </div>
            
            <div className="space-y-4 mb-6">
              
              {/* Application Details Grid */}
              <div className="grid grid-cols-2 gap-4 bg-slate-50 p-5 rounded-2xl border border-slate-100">
                <div className="space-y-1 text-sm">
                  <span className="text-slate-900 font-medium">Applied On</span>
                  <p className="font-bold text-slate-700">{dateText(selectedApplication.appliedAt)}</p>
                </div>
                <div className="space-y-1 text-sm">
                  <span className="text-slate-900 font-medium">Location</span>
                  <p className="font-bold text-slate-700">{locationText(selectedApplication.job)}</p>
                </div>
                <div className="space-y-1 text-sm">
                  <span className="text-slate-900 font-medium">Experience</span>
                  <p className="font-bold text-slate-700">{experienceText(selectedApplication.job)}</p>
                </div>
                <div className="space-y-1 text-sm">
                  <span className="text-slate-900 font-medium">Job Type</span>
                  <p className="font-bold text-slate-700">{selectedApplication.job.jobType}</p>
                </div>
                <div className="space-y-1 text-sm col-span-2">
                  <span className="text-slate-900 font-medium">Salary / Pay</span>
                  <p className="font-bold text-slate-700">{payText(selectedApplication.job)}</p>
                </div>
              </div>

              {/* Skills Area */}
              <div>
                <h4 className="text-sm font-bold text-slate-800 mb-2">Required Core Skills</h4>
                <div className="flex flex-wrap gap-2">
                  {selectedApplication.job.skills.map((skill) => (
                    <span key={skill} className="px-3 py-1 bg-blue-50 text-blue-700 text-xs font-bold rounded-lg border border-blue-100">
                      {skill}
                    </span>
                  ))}
                </div>
              </div>

              {/* Next Steps Area */}
              <div className="bg-indigo-50/50 p-4 rounded-xl border border-indigo-100 mt-2">
                <h4 className="text-sm font-bold text-indigo-900 mb-1">Status Update</h4>
                <p className="text-sm text-indigo-700 leading-relaxed">{APPLICATION_NEWS[selectedApplication.status]}</p>
              </div>

            </div>

            <div className="flex flex-wrap gap-3">
              {canWithdraw(selectedApplication.status) && (
                <button
                  onClick={() => setConfirmWithdraw(selectedApplication)}
                  className="min-h-9 py-1.5 px-4 text-sm flex-1 bg-red-50 hover:bg-red-100 text-red-600 rounded-xl font-bold transition-colors border border-red-100"
                >
                  Withdraw
                </button>
              )}
              <button
                onClick={() => setSelectedApplication(null)}
                className="min-h-9 py-1.5 px-4 text-sm flex-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-bold transition-colors"
              >
                Close Details
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
