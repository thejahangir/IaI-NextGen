import React, { useEffect, useState } from 'react';
import { 
  CalendarDays, 
  Clock, 
  Briefcase, 
  Code, 
  CalendarCheck,
  Hand,
  LayoutGrid,
  List,
  Sparkles
} from 'lucide-react';
import MeetingLinkPanel from '../../components/MeetingLinkPanel';
import { PickupScopePanel } from '../../components/InterviewerAIComponents';
import { WeekPlanCard } from '../../components/InterviewerAITools';
import { endOf, pickUpInterview, timeText, useAssignedInterviews, useInterviewRequests, type InterviewRequest } from '../../lib/interviews';
import { useAuth } from '../../lib/auth';
import { supabase } from '../../../lib/supabase';
import { cn } from '@/lib/utils';

const dateText = (d: Date) => d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
const slotText = (at: Date) => `${timeText(at)} - ${timeText(endOf(at))}`;

export default function InterviewerPickupSchedule() {
  const { user } = useAuth();
  const requests = useInterviewRequests();
  const mine = useAssignedInterviews();
  const interviews = requests.items;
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

  const bookedSlots = (interview: InterviewRequest) =>
    mine.items.filter((i) => i.status === 'scheduled' && i.at.toDateString() === interview.at.toDateString()).reverse().map((i) => slotText(i.at));

  return (
    <div className="w-full space-y-6">
      {/* Header & Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold font-heading text-foreground">Pickup Interviews</h1>
          <p className="text-muted-foreground mt-1 text-sm">
            Choose an interview and add a meeting link. It then appears on your dashboard.
          </p>
        </div>
        
        {/* View Toggle */}
        <div className="flex bg-slate-100 p-1.5 rounded-2xl border border-slate-200 shrink-0 w-fit">
          <button
            onClick={() => setViewMode('cards')}
            className={cn(
              "min-h-9 py-1.5 px-4 text-sm flex items-center gap-2 rounded-xl font-bold transition-all",
              viewMode === 'cards' 
                ? "bg-white text-slate-800 shadow-sm border border-slate-200/60" 
                : "text-slate-900 hover:text-[#0085F7]"
            )}
          >
            <LayoutGrid className="w-4 h-4" />
            Cards
          </button>
          <button
            onClick={() => setViewMode('grid')}
            className={cn(
              "min-h-9 py-1.5 px-4 text-sm flex items-center gap-2 rounded-xl font-bold transition-all",
              viewMode === 'grid' 
                ? "bg-white text-slate-800 shadow-sm border border-slate-200/60" 
                : "text-slate-900 hover:text-[#0085F7]"
            )}
          >
            <List className="w-4 h-4" />
            Grid
          </button>
        </div>
      </div>

      <p role="status" className={done ? 'rounded-2xl bg-emerald-50 border border-emerald-100 p-4 text-sm font-medium text-emerald-700' : 'sr-only'}>{done}</p>

      {!requests.error && interviews.length > 0 && <WeekPlanCard requests={interviews} mine={mine.items} mySkills={panelistSkills} onPickUp={pickUp} />}

      {(requests.error || interviews.length === 0) && (
        <div className="bg-white rounded-3xl border border-border/50 p-12 text-center shadow-sm">
          <CalendarCheck className="mx-auto w-8 h-8 text-slate-300 mb-3" aria-hidden="true" />
          <p role={requests.error ? 'alert' : 'status'} className="font-medium text-slate-900">{requests.error || (requests.loading ? 'Loading interviews...' : 'No interviews need an interviewer right now.')}</p>
          <button type="button" onClick={requests.reload} className="mt-3 text-sm font-bold text-[#0085F7] hover:underline underline-offset-4">{requests.error ? 'Try Again' : 'Check Again'}</button>
        </div>
      )}

      {interviews.length > 0 && (viewMode === 'cards' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
          {interviews.map(interview => (
            <div key={interview.id} className="bg-white rounded-3xl p-6 shadow-sm border border-border/50 hover:shadow-md hover:border-[#0085F7]/20 transition-all flex flex-col group relative overflow-hidden">
              <div className="absolute top-0 right-0 w-32 h-32 bg-gradient-to-bl from-[#0085F7]/5 to-transparent rounded-bl-full" />
              
              {/* Card Header: Date & Time */}
              <div className="flex justify-between items-start mb-6 relative z-10">
                <div className="flex flex-col gap-2">
                  <div className="flex items-center gap-2">
                    <CalendarDays className="w-4 h-4 text-[#0085F7]" />
                    <span className="font-bold text-slate-800">
                      {dateText(interview.at)}
                    </span>
                  </div>
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-slate-100 text-slate-700 rounded-lg text-sm font-semibold border border-slate-200 w-fit">
                    <Clock className="w-3.5 h-3.5 text-slate-900" />
                    {slotText(interview.at)}
                  </span>
                </div>
              </div>

              {/* Card Details */}
              <div className="space-y-4 flex-1 relative z-10">
                <div>
                  <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider mb-1">Experience</h4>
                  <p className="text-sm font-semibold text-slate-700 flex items-center gap-2">
                    <Briefcase className="w-4 h-4 text-slate-900" />
                    {interview.experience || 'Not given'}
                  </p>
                </div>
                
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider">Skills</h4>
                    {matchCount(interview) > 0 && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-bold">
                        <Sparkles className="w-3 h-3" aria-hidden="true" />
                        {matchCount(interview)} skill match
                      </span>
                    )}
                  </div>
                  <div className="flex items-start gap-2 bg-slate-50 p-3 rounded-xl border border-slate-100">
                    <Code className="w-4 h-4 text-slate-900 shrink-0 mt-0.5" />
                    <p className="text-sm text-slate-900 line-clamp-2" title={interview.skills.join(', ')}>
                      {interview.skills.join(', ')}
                    </p>
                  </div>
                </div>

                <div>
                  <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider mb-2">Your Booked Slots</h4>
                  <div className="flex flex-wrap gap-2">
                    {bookedSlots(interview).length > 0 ? (
                      bookedSlots(interview).map((slot, idx) => (
                        <span key={idx} className="inline-flex items-center px-2 py-1 bg-slate-100 text-slate-900 rounded text-[11px] font-semibold border border-slate-200 whitespace-nowrap">
                          {slot}
                        </span>
                      ))
                    ) : (
                      <span className="text-xs text-slate-900 italic">Nothing booked on this day</span>
                    )}
                  </div>
                </div>
              </div>

              {/* Action Button */}
              <div className="mt-6 pt-4 border-t border-slate-100 relative z-10 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => openScope(interview)}
                    className="min-h-9 py-1.5 px-4 text-sm inline-flex justify-center items-center gap-1.5 bg-blue-50 hover:bg-blue-100 text-[#0085F7] rounded-xl font-bold transition-colors shrink-0"
                    title="Check what this interview covers and if it fits you"
                  >
                    <Sparkles className="w-4 h-4" aria-hidden="true" />
                    Quick Check
                  </button>
                  <button 
                    onClick={() => pickUp(interview)}
                    className="min-h-9 py-1.5 px-4 text-sm flex-1 inline-flex justify-center items-center gap-2 bg-[#0085F7] hover:bg-[#0085F7]/90 text-white rounded-xl font-bold transition-all shadow-sm shadow-[#0085F7]/20"
                  >
                    <Hand className="w-4 h-4" />
                    Pick Up Interview
                  </button>
              </div>
            </div>
          ))}
        </div>
      ) : (
        /* Main Grid Card */
        <div className="bg-white rounded-3xl shadow-sm border border-border/50 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="text-xs text-slate-900 uppercase bg-slate-50/80 border-b border-border/50">
              <tr>
                <th className="px-6 py-4 font-bold tracking-wider">Interview Date</th>
                <th className="px-6 py-4 font-bold tracking-wider">Time</th>
                <th className="px-6 py-4 font-bold tracking-wider">Years of Experience</th>
                <th className="px-6 py-4 font-bold tracking-wider">Skills</th>
                <th className="px-6 py-4 font-bold tracking-wider text-center">Your booked slots for the day</th>
                <th className="px-6 py-4 font-bold tracking-wider text-right">Action</th>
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
                      <p className="text-slate-900 line-clamp-2" title={interview.skills.join(', ')}>
                        {interview.skills.join(', ')}
                      </p>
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
                          className="min-h-9 py-1.5 px-4 text-sm inline-flex items-center gap-1.5 bg-blue-50 hover:bg-blue-100 text-[#0085F7] rounded-xl font-bold transition-colors"
                        >
                          <Sparkles className="w-4 h-4" aria-hidden="true" />
                          Quick Check
                        </button>
                        <button 
                          onClick={() => pickUp(interview)}
                          className="min-h-9 py-1.5 px-4 text-sm inline-flex items-center gap-1.5 bg-[#0085F7] hover:bg-[#0085F7]/90 text-white rounded-xl font-bold transition-all shadow-sm shadow-[#0085F7]/20"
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
          action="Pick up interview"
          interview={picking}
          onSave={async (link) => {
            try {
              await pickUpInterview(picking.id, link);
              setDone(`You picked up the interview on ${dateText(picking.at)}, ${slotText(picking.at)}. It is on your dashboard now.`);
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
