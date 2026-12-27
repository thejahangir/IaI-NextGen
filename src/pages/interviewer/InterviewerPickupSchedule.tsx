import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { 
  CalendarDays, 
  Clock, 
  Briefcase, 
  Code, 
  CalendarCheck,
  Hand,
  LayoutGrid,
  List,
  Sparkles,
  AlertTriangle,
  CheckCircle2
} from 'lucide-react';
import MeetingLinkPanel from '../../components/MeetingLinkPanel';
import { PickupScopePanel } from '../../components/InterviewerAIComponents';
import { WeekPlanCard } from '../../components/InterviewerAITools';
import { endOf, pickUpInterview, timeText, useAssignedInterviews, useInterviewRequests, type InterviewRequest } from '../../lib/interviews';
import { useAuth } from '../../lib/auth';
import { supabase } from '../../../lib/supabase';
import { cn } from '@/lib/utils';

import { HelperGroup } from "../../components/AccountManagerAITools";
const dateText = (d: Date) => d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
const slotText = (at: Date) => `${timeText(at)} - ${timeText(endOf(at))}`;

/** Which day group an interview is shown under. */
const dayGroup = (at: Date) => {
  const days = Math.round((new Date(at).setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / 86_400_000);
  return days <= 0 ? 'Today' : days === 1 ? 'Tomorrow' : days < 7 ? 'This week' : 'Later';
};

export default function InterviewerPickupSchedule() {
  const { user } = useAuth();
  const requests = useInterviewRequests();
  const mine = useAssignedInterviews();
  // Soonest first.
  const interviews = [...requests.items].sort((a, b) => a.at.getTime() - b.at.getTime());
  // The interview stays set while the panel closes.
  const [picking, setPicking] = useState<InterviewRequest | null>(null);
  const [panelOpen, setPanelOpen] = useState(false);
  const [scopeRequest, setScopeRequest] = useState<InterviewRequest | null>(null);
  const [scopeOpen, setScopeOpen] = useState(false);
  const [panelistSkills, setPanelistSkills] = useState<string[]>([]);
  const [done, setDone] = useState('');
  const [viewMode, setViewMode] = useState<'cards' | 'grid'>('cards');

  useEffect(() => {
    supabase
      .from('interviewer_skill_profiles')
      .select('primary_skill, secondary_skills')
      .then(({ data }) => {
        const list = (data ?? []).flatMap((p: any) => [p.primary_skill, ...(Array.isArray(p.secondary_skills) ? p.secondary_skills : [])]);
        setPanelistSkills([...new Set(list.filter(Boolean))]);
      });
  }, [user?.id]);

  const matchCount = (interview: InterviewRequest) => {
    if (panelistSkills.length === 0) return 0;
    const set = new Set(panelistSkills.map((s) => s.toLowerCase()));
    return interview.skills.filter((s) => set.has(s.toLowerCase())).length;
  };

  const openScope = (interview: InterviewRequest) => {
    setScopeRequest(interview);
    setScopeOpen(true);
  };

  const pickUp = (interview: InterviewRequest) => {
    setDone('');
    setPicking(interview);
    setPanelOpen(true);
  };

  /** An interview of yours that overlaps this one, if any. */
  const clashWith = (interview: InterviewRequest) =>
    mine.items.find((i) => i.status === 'scheduled' && i.at < endOf(interview.at) && endOf(i.at) > interview.at);

  /** Says whether the interview fits the interviewer's skills and time. */
  const FitBadge = ({ interview }: { interview: InterviewRequest }) => {
    const clash = clashWith(interview);
    if (clash) return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200 text-[11px] font-bold">
        <AlertTriangle className="w-3 h-3" aria-hidden="true" />
        Clashes with your interview at {timeText(clash.at)}
      </span>
    );
    if (panelistSkills.length === 0) return null;
    const n = matchCount(interview);
    return n > 0 ? (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-bold">
        <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
        {n === interview.skills.length ? 'Matches your skills' : `Matches ${n} of ${interview.skills.length} skills`}
      </span>
    ) : (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 text-[11px] font-bold">
        Skill not in your profiles
      </span>
    );
  };

  const bookedSlots = (interview: InterviewRequest) =>
    mine.items.filter((i) => i.status === 'scheduled' && i.at.toDateString() === interview.at.toDateString()).reverse().map((i) => slotText(i.at));

  return (
    <div className="w-full space-y-6">
      {/* Header & Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold font-heading text-foreground">Pickup Schedule</h1>
          <p className="text-muted-foreground mt-1 text-sm">
            Choose an interview and add a meeting link. It then appears on your dashboard.
          </p>
        </div>
        
        {/* View Toggle */}
        <div className="flex bg-slate-100 p-1.5 rounded-2xl border border-slate-200 shrink-0 w-fit">
          <button
            type="button"
            aria-pressed={viewMode === 'cards'}
            onClick={() => setViewMode('cards')}
            className={cn(
              "min-h-9 py-1.5 px-4 text-sm flex items-center gap-2 rounded-xl font-bold transition-all",
              viewMode === 'cards' 
                ? "bg-white text-slate-800 shadow-sm border border-slate-200/60" 
                : "text-slate-900 hover:text-brand-strong"
            )}
          >
            <LayoutGrid className="w-4 h-4" />
            Cards
          </button>
          <button
            type="button"
            aria-pressed={viewMode === 'grid'}
            onClick={() => setViewMode('grid')}
            className={cn(
              "min-h-9 py-1.5 px-4 text-sm flex items-center gap-2 rounded-xl font-bold transition-all",
              viewMode === 'grid' 
                ? "bg-white text-slate-800 shadow-sm border border-slate-200/60" 
                : "text-slate-900 hover:text-brand-strong"
            )}
          >
            <List className="w-4 h-4" />
            Grid
          </button>
        </div>
      </div>

      <div role="status" className={done ? 'rounded-2xl bg-emerald-50 border border-emerald-100 p-4 text-sm font-medium text-emerald-800 flex flex-wrap items-center justify-between gap-3' : 'sr-only'}>
        {done && (
          <>
            <span className="flex items-center gap-2"><CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />{done}</span>
            <Link to="/dashboard/interviewer" className="min-h-7 py-1 px-3 text-xs inline-flex items-center bg-white border border-emerald-200 text-emerald-800 hover:bg-emerald-100 rounded-xl font-bold transition-colors">View on Dashboard</Link>
          </>
        )}
      </div>

      {!requests.error && interviews.length > 0 && (
        <HelperGroup>
          <WeekPlanCard requests={interviews} mine={mine.items} mySkills={panelistSkills} onPickUp={pickUp} />
        </HelperGroup>
      )}

      {(requests.error || interviews.length === 0) && (
        <div className="bg-white rounded-3xl border border-border/50 p-12 text-center shadow-sm">
          <CalendarCheck className="mx-auto w-8 h-8 text-slate-300 mb-3" aria-hidden="true" />
          <p role={requests.error ? 'alert' : 'status'} className="font-medium text-slate-900">{requests.error || (requests.loading ? 'Loading interviews...' : 'No interviews need an interviewer right now.')}</p>
          <button type="button" onClick={requests.reload} className="mt-3 text-sm font-bold text-brand-strong hover:underline underline-offset-4">{requests.error ? 'Try Again' : 'Check Again'}</button>
        </div>
      )}

      {interviews.length > 0 && (viewMode === 'cards' ? (
        <div className="space-y-6">
          {['Today', 'Tomorrow', 'This week', 'Later'].map((group) => {
            const inGroup = interviews.filter((i) => dayGroup(i.at) === group);
            if (inGroup.length === 0) return null;
            return (
              <section key={group} aria-labelledby={`group-${group}`}>
                <h2 id={`group-${group}`} className="text-sm font-bold text-slate-900 mb-3">{group} <span className="font-medium">({inGroup.length})</span></h2>
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-6">
                  {inGroup.map(interview => (
                    <div key={interview.id} className={cn("bg-white rounded-3xl p-5 shadow-sm border border-border/50 hover:shadow-md hover:border-brand/20 transition-all flex flex-col")}>
                      <div className="space-y-2">
                        <p className="flex items-center gap-2 font-bold text-slate-900">
                          <CalendarDays className="w-4 h-4 text-brand-strong" aria-hidden="true" />
                          {dateText(interview.at)}
                        </p>
                        <p className="flex items-center gap-2 text-sm text-slate-900">
                          <Clock className="w-4 h-4" aria-hidden="true" />
                          {slotText(interview.at)}
                        </p>
                        <FitBadge interview={interview} />
                      </div>

                      <div className="mt-4 space-y-3 flex-1 text-sm text-slate-900">
                        <p className="flex items-center gap-2">
                          <Briefcase className="w-4 h-4 shrink-0" aria-hidden="true" />
                          {interview.experience ? `${interview.experience} of work` : 'Experience not given'}
                        </p>
                        <ul className="flex flex-wrap gap-1.5" aria-label="Skills">
                          {interview.skills.map((s) => <li key={s} className="px-2 py-0.5 rounded-full bg-slate-50 border border-slate-200 text-xs font-bold text-slate-900">{s}</li>)}
                        </ul>
                        <p className="text-xs">
                          {bookedSlots(interview).length > 0 ? <>You have {bookedSlots(interview).length} booked that day: {bookedSlots(interview).join(', ')}</> : 'Nothing else booked that day'}
                        </p>
                      </div>

                      <div className="mt-4 pt-4 border-t border-slate-100 flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => pickUp(interview)}
                          className="min-h-9 py-1.5 px-4 text-sm flex-1 min-w-[10rem] inline-flex justify-center items-center gap-2 bg-brand hover:bg-brand/90 text-white rounded-xl font-bold transition-colors shadow-sm shadow-brand/20"
                        >
                          <Hand className="w-4 h-4" aria-hidden="true" />
                          Pick Up Interview
                        </button>
                        <button
                          type="button"
                          onClick={() => openScope(interview)}
                          className="min-h-9 py-1.5 px-4 text-sm inline-flex justify-center items-center gap-1.5 bg-blue-50 hover:bg-blue-100 text-brand-strong rounded-xl font-bold transition-colors"
                          title="Check what this interview covers and if it fits you"
                        >
                          <Sparkles className="w-4 h-4" aria-hidden="true" />
                          Quick Check
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      ) : (
        /* Main Grid Card */
        <div className="bg-white rounded-3xl shadow-sm border border-border/50 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="text-xs text-slate-900 bg-slate-50/80 border-b border-border/50">
              <tr>
                <th scope="col" className="px-6 py-4 font-bold">Interview Date</th>
                <th scope="col" className="px-6 py-4 font-bold">Time</th>
                <th scope="col" className="px-6 py-4 font-bold">Years of Experience</th>
                <th scope="col" className="px-6 py-4 font-bold">Skills</th>
                <th scope="col" className="px-6 py-4 font-bold">You have booked that day</th>
                <th scope="col" className="px-6 py-4 font-bold text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/50">
              {interviews.map((interview) => (
                <tr key={interview.id} className="hover:bg-slate-50/50 transition-colors group">
                  
                  {/* Interview Date */}
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-500 flex items-center justify-center border border-blue-100">
                        <CalendarDays className="w-4 h-4" />
                      </div>
                      <span className="font-bold text-slate-800">
                        {dateText(interview.at)}
                      </span>
                    </div>
                  </td>
                  
                  {/* Time Slot */}
                  <td className="px-6 py-4 whitespace-nowrap">
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-slate-100 text-slate-700 rounded-lg text-sm font-semibold border border-slate-200">
                      <Clock className="w-3.5 h-3.5 text-slate-900" />
                      {slotText(interview.at)}
                    </span>
                  </td>

                  {/* Years of Experience */}
                  <td className="px-6 py-4 whitespace-nowrap">
                    <span className="inline-flex items-center gap-1.5 text-slate-900 font-medium">
                      <Briefcase className="w-4 h-4 text-slate-900" />
                      {interview.experience || 'Not given'}
                    </span>
                  </td>

                  {/* Special Notes */}
                  <td className="px-6 py-4">
                    <div className="flex items-start gap-2 max-w-xs">
                      <Code className="w-4 h-4 text-slate-900 shrink-0 mt-0.5" />
                      <div>
                        <p className="text-slate-900 line-clamp-2" title={interview.skills.join(', ')}>
                          {interview.skills.join(', ')}
                        </p>
                        <div className="mt-1"><FitBadge interview={interview} /></div>
                      </div>
                    </div>
                  </td>

                  {/* Booked Slots */}
                  <td className="px-6 py-4">
                    <div className="flex flex-wrap gap-2 max-w-[200px]">
                      {bookedSlots(interview).length > 0 ? (
                        bookedSlots(interview).map((slot, idx) => (
                          <span key={idx} className="inline-flex items-center px-2 py-1 bg-slate-100 text-slate-900 rounded text-[11px] font-semibold border border-slate-200 whitespace-nowrap">
                            {slot}
                          </span>
                        ))
                      ) : (
                        <span className="text-xs text-slate-900 italic">Nothing booked</span>
                      )}
                    </div>
                  </td>

                  {/* Action */}
                  <td className="px-6 py-4 whitespace-nowrap text-right">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => openScope(interview)}
                          className="min-h-9 py-1.5 px-4 text-sm inline-flex items-center gap-1.5 bg-blue-50 hover:bg-blue-100 text-brand-strong rounded-xl font-bold transition-colors"
                        >
                          <Sparkles className="w-4 h-4" aria-hidden="true" />
                          Quick Check
                        </button>
                        <button 
                          onClick={() => pickUp(interview)}
                          className="min-h-9 py-1.5 px-4 text-sm inline-flex items-center gap-1.5 bg-brand hover:bg-brand/90 text-white rounded-xl font-bold transition-all shadow-sm shadow-brand/20"
                        >
                          <Hand className="w-4 h-4" />
                          Pick Up
                        </button>
                      </div>
                  </td>
                </tr>
              ))}
              
            </tbody>
          </table>
        </div>
        </div>
      ))}

      <PickupScopePanel
        open={scopeOpen}
        onOpenChange={setScopeOpen}
        request={scopeRequest}
        panelistSkills={panelistSkills}
        bookedCountOnDay={scopeRequest ? bookedSlots(scopeRequest).length : 0}
        onConfirmPickup={pickUp}
      />

      {picking && (
        <MeetingLinkPanel
          key={picking.id}
          open={panelOpen}
          onOpenChange={setPanelOpen}
          title="Pick up interview"
          action="Pick Up Interview"
          interview={picking}
          onSave={async (link) => {
            try {
              await pickUpInterview(picking.id, link);
              setDone(`Added to your dashboard: ${dateText(picking.at)}, ${slotText(picking.at)}.`);
              mine.reload();
            } finally {
              requests.reload();
            }
          }}
        />
      )}
    </div>
  );
}
