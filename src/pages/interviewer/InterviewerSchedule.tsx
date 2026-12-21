import React, { useState, useEffect } from 'react';
import { 
  CalendarDays, 
  Clock, 
  Search, 
  Plus, 
  Copy, 
  Trash2,
  CalendarCheck,
  CalendarSearch,
  X,
  Save,
  CheckCircle2,
  RefreshCw,
  Sparkles,
  Loader2
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { motion, AnimatePresence } from 'framer-motion';
import { SearchableSelect } from '../../components/SearchableSelect';
import { useAuth } from '../../lib/auth';
import { supabase, toLocalDateString } from '../../../lib/supabase';
import { callAI, useAI } from '../../lib/ai';
import { endOf, firstDay, timeText, useInterviewRequests } from '../../lib/interviews';

// Types
interface ScheduleEntry {
  id: string;
  date: string;
  timeSlot: string;
}

interface RecommendedSlot {
  date: string;
  timeSlot: string;
  waitingCount: number;
  reason: string;
}

const TIME_SLOT_OPTIONS = [
  { value: '09:00 AM - 10:00 AM', label: '09:00 AM - 10:00 AM' },
  { value: '10:00 AM - 11:00 AM', label: '10:00 AM - 11:00 AM' },
  { value: '11:00 AM - 12:00 PM', label: '11:00 AM - 12:00 PM' },
  { value: '12:00 PM - 01:00 PM', label: '12:00 PM - 01:00 PM' },
  { value: '02:00 PM - 03:00 PM', label: '02:00 PM - 03:00 PM' },
  { value: '03:00 PM - 04:00 PM', label: '03:00 PM - 04:00 PM' },
  { value: '04:00 PM - 05:00 PM', label: '04:00 PM - 05:00 PM' },
  { value: '05:00 PM - 06:00 PM', label: '05:00 PM - 06:00 PM' },
];

export default function InterviewerSchedule() {
  const { user } = useAuth();
  const requests = useInterviewRequests();
  const [activeTab, setActiveTab] = useState<'set' | 'search'>('set');
  
  // Set Schedule State
  const [setSchedules, setSetSchedules] = useState<ScheduleEntry[]>([]);
  const [setDate, setSetDate] = useState('');
  const [setTimeSlot, setSetTimeSlot] = useState('');
  const [panelistSkills, setPanelistSkills] = useState<string[]>([]);
  const [demandResult, setDemandResult] = useState<{ summary: string; recommendedSlots: RecommendedSlot[] } | null>(null);
  const demandAI = useAI('Could not analyze candidate request demand right now. Please try again.');
  
  // Search Schedule State
  const [searchedSchedules, setSearchedSchedules] = useState<ScheduleEntry[]>([]);
  const [searchDate, setSearchDate] = useState('');
  const [isSearching, setIsSearching] = useState(false);

  // Clone Modal State
  const [isCloneModalOpen, setIsCloneModalOpen] = useState(false);
  const [cloneSourceSlot, setCloneSourceSlot] = useState('');
  const [cloneFromDate, setCloneFromDate] = useState('');
  const [cloneToDate, setCloneToDate] = useState('');

  const loadSchedules = async () => {
    const { data } = await supabase
      .from('interviewer_availability')
      .select('id, available_date, time_slot')
      .order('available_date', { ascending: true });
    const entries: ScheduleEntry[] = (data ?? []).map((r: any) => ({
      id: r.id,
      date: r.available_date,
      timeSlot: r.time_slot,
    }));
    setSetSchedules(entries);
    setSearchedSchedules(entries);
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

  const handleRecommendSlots = () => {
    const openRequests = requests.items.slice(0, 20).map((r) => ({
      date: toLocalDateString(r.at),
      timeSlot: `${timeText(r.at)} - ${timeText(endOf(r.at))}`,
      skills: r.skills,
    }));
    if (openRequests.length === 0) {
      setDemandResult({
        summary: 'No unpicked candidate interview requests are waiting right now.',
        recommendedSlots: [],
      });
      return;
    }
    void demandAI.run(async () => {
      const res = await callAI(
        {
          scheduleDemand: {
            panelistSkills,
            openRequests,
          },
        },
        'Could not analyze candidate request demand right now. Please try again.'
      );
      if (res.scheduleDemand) {
        setDemandResult(res.scheduleDemand);
      }
    });
  };

  const handleAddRecommendedSlot = async (slot: RecommendedSlot) => {
    const alreadyExists = setSchedules.some((s) => s.date === slot.date && s.timeSlot === slot.timeSlot);
    if (alreadyExists) return;
    const { error } = await supabase.from('interviewer_availability').insert({
      account_id: user?.id || null,
      available_date: slot.date,
      time_slot: slot.timeSlot,
    });
    if (error) return;
    await loadSchedules();
  };

  // Handlers for Tab 1 (Set)
  const handleSetClear = () => {
    setSetDate('');
    setSetTimeSlot('');
  };

  const handleSetSave = async () => {
    if (!setDate || !setTimeSlot) return;
    const { error } = await supabase.from('interviewer_availability').insert({
      account_id: user?.id || null,
      available_date: setDate,
      time_slot: setTimeSlot,
    });
    if (error) return;
    await loadSchedules();
    handleSetClear();
  };

  const handleClone = (id: string) => {
    const found = setSchedules.find((s) => s.id === id);
    setCloneSourceSlot(found?.timeSlot || '10:00 AM - 11:00 AM');
    setIsCloneModalOpen(true);
  };

  const handleDeleteSet = async (id: string) => {
    if (confirm("Are you sure you want to delete this schedule?")) {
      const { error } = await supabase.from('interviewer_availability').delete().eq('id', id);
      if (error) return;
      setSetSchedules(prev => prev.filter(s => s.id !== id));
      setSearchedSchedules(prev => prev.filter(s => s.id !== id));
    }
  };

  const handleCloneSubmit = async () => {
    if (cloneFromDate && cloneToDate && cloneSourceSlot) {
      const start = new Date(`${cloneFromDate}T00:00:00`);
      const end = new Date(`${cloneToDate}T00:00:00`);
      const inserts: { account_id: string | null; available_date: string; time_slot: string }[] = [];
      for (let cur = new Date(start); cur <= end && inserts.length < 31; cur.setDate(cur.getDate() + 1)) {
        const day = cur.getDay();
        if (day !== 0 && day !== 6) {
          inserts.push({
            account_id: user?.id || null,
            available_date: toLocalDateString(cur),
            time_slot: cloneSourceSlot,
          });
        }
      }
      if (inserts.length > 0) {
        const { error } = await supabase.from('interviewer_availability').insert(inserts);
        if (error) return;
        await loadSchedules();
      }
    }
    setIsCloneModalOpen(false);
  };

  // Handlers for Tab 2 (Search)
  const handleSearchClear = () => {
    setSearchDate('');
  };

  const handleSearch = () => {
    setIsSearching(true);
    setTimeout(() => {
      setIsSearching(false);
    }, 600);
  };

  const filteredSearchSchedules = searchDate 
    ? searchedSchedules.filter(s => s.date === searchDate)
    : searchedSchedules;

  return (
    <div className="w-full space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold font-heading text-foreground">Schedule</h1>
        <p className="text-muted-foreground mt-1 text-sm">
          Add the times when you are free. Candidates can only book these times.
        </p>
      </div>

      {/* Custom Tabs */}
      <div className="flex bg-slate-100 p-1.5 rounded-2xl border border-slate-200 w-fit relative z-0">
        <button
          onClick={() => setActiveTab('set')}
          className={cn(
            "relative flex items-center gap-2 px-6 py-2.5 rounded-xl text-sm font-bold transition-all z-10",
            activeTab === 'set' 
              ? "text-slate-800" 
              : "text-slate-900 hover:text-[#0085F7]"
          )}
        >
          {activeTab === 'set' && (
            <motion.div
              layoutId="activeTab"
              className="absolute inset-0 bg-white rounded-xl shadow-sm border border-slate-200/60"
              transition={{ type: "spring", duration: 0.5 }}
            />
          )}
          <span className="relative z-10 flex items-center gap-2">
            <CalendarCheck className="w-4 h-4" />
            Interview Set Schedule
          </span>
        </button>
        <button
          onClick={() => setActiveTab('search')}
          className={cn(
            "relative flex items-center gap-2 px-6 py-2.5 rounded-xl text-sm font-bold transition-all z-10",
            activeTab === 'search' 
              ? "text-slate-800" 
              : "text-slate-900 hover:text-[#0085F7]"
          )}
        >
          {activeTab === 'search' && (
            <motion.div
              layoutId="activeTab"
              className="absolute inset-0 bg-white rounded-xl shadow-sm border border-slate-200/60"
              transition={{ type: "spring", duration: 0.5 }}
            />
          )}
          <span className="relative z-10 flex items-center gap-2">
            <CalendarSearch className="w-4 h-4" />
            Interview Schedule Search
          </span>
        </button>
      </div>

      {/* Main Content Area */}
      <AnimatePresence mode="wait">
        <motion.div
          key={activeTab}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -10 }}
          transition={{ duration: 0.2 }}
        >
          {activeTab === 'set' && (
            <div className="space-y-6">
              {/* Set Schedule Panel */}
              <div className="bg-white p-6 rounded-3xl shadow-sm border border-border/50">
                <div className="flex flex-col lg:flex-row gap-6 items-end justify-between">
                  
                  {/* Left Side: Inputs & Save */}
                  <div className="flex flex-col md:flex-row gap-6 items-end w-full lg:w-auto">
                    <div className="w-full md:w-56 space-y-2">
                      <label className="text-sm font-bold text-slate-700 flex items-center gap-2">
                        <CalendarDays className="w-4 h-4 text-slate-900" />
                        Select Date
                      </label>
                      <input 
                        type="date" 
                        min={firstDay()}
                        value={setDate}
                        onChange={(e) => setSetDate(e.target.value)}
                        className="w-full px-4 h-[46px] bg-white border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#0085F7]/20 focus:border-[#0085F7] transition-all shadow-sm text-slate-700"
                      />
                    </div>

                    <div className="w-full md:w-64 space-y-2">
                      <label className="text-sm font-bold text-slate-700 flex items-center gap-2">
                        <Clock className="w-4 h-4 text-slate-900" />
                        Time Slot
                      </label>
                      <SearchableSelect
                        options={TIME_SLOT_OPTIONS}
                        value={setTimeSlot}
                        onChange={setSetTimeSlot}
                        placeholder="Select time slot..."
                        className="h-[46px]"
                      />
                    </div>

                    <button 
                      onClick={handleSetSave}
                      className="min-h-9 py-1.5 px-4 text-sm w-full md:w-auto flex items-center justify-center gap-2 bg-[#0085F7] hover:bg-[#0085F7]/90 text-white rounded-xl font-bold transition-all shadow-sm shadow-[#0085F7]/20 shrink-0"
                    >
                      <Save className="w-4 h-4" />
                      Save
                    </button>
                  </div>

                  {/* Right Side: Clear */}
                  <div className="w-full lg:w-auto flex justify-end shrink-0 border-t lg:border-t-0 pt-4 lg:pt-0 border-slate-100">
                    <button 
                      onClick={handleSetClear}
                      className="min-h-9 py-1.5 px-4 text-sm w-full lg:w-auto bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-900 rounded-xl font-bold transition-colors shadow-sm"
                    >
                      Clear
                    </button>
                  </div>
                </div>
              </div>

              {/* AI Peak-Demand Slot Recommender */}
              <div className="bg-white p-6 rounded-3xl shadow-sm border border-blue-100 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-[#0085F7]" aria-hidden="true" />
                      AI Peak-Demand Slot Recommender
                    </h3>
                    <p className="text-xs text-slate-900">
                      Matches your skill profiles against {requests.items.length} waiting candidate requests to spotlight high-pickup windows.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleRecommendSlots}
                    disabled={demandAI.loading || requests.loading}
                    className="min-h-7 py-1 px-3 text-xs inline-flex items-center justify-center gap-2 bg-blue-50 hover:bg-blue-100 text-[#0085F7] rounded-xl font-bold transition-colors shrink-0 disabled:opacity-60"
                  >
                    {demandAI.loading ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : <Sparkles className="w-4 h-4" aria-hidden="true" />}
                    {demandAI.loading ? 'Scanning Queue...' : 'Suggest High-Demand Slots'}
                  </button>
                </div>

                {demandAI.error && (
                  <p role="alert" className="text-xs font-medium text-rose-600 bg-rose-50 border border-rose-100 rounded-xl px-4 py-2.5">
                    {demandAI.error}
                  </p>
                )}

                {demandResult && !demandAI.error && (
                  <div className="space-y-3 pt-1">
                    <p className="text-xs font-medium text-slate-900 bg-slate-50 border border-slate-100 rounded-xl px-4 py-2.5">
                      {demandResult.summary}
                    </p>
                    {demandResult.recommendedSlots.length > 0 && (
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        {demandResult.recommendedSlots.map((slot, i) => {
                          const exists = setSchedules.some((s) => s.date === slot.date && s.timeSlot === slot.timeSlot);
                          return (
                            <div key={`${slot.date}-${slot.timeSlot}-${i}`} className="rounded-2xl border border-slate-200 p-4 flex flex-col justify-between gap-3 bg-slate-50/40">
                              <div className="space-y-1.5">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-xs font-bold text-slate-800">{slot.date}</span>
                                  <span className="px-2 py-0.5 rounded-full bg-blue-50 text-[#0085F7] text-[11px] font-bold">
                                    {slot.waitingCount} waiting
                                  </span>
                                </div>
                                <p className="text-xs font-semibold text-slate-900">{slot.timeSlot}</p>
                                <p className="text-xs text-slate-900 leading-relaxed">{slot.reason}</p>
                              </div>
                              <button
                                type="button"
                                disabled={exists}
                                onClick={() => void handleAddRecommendedSlot(slot)}
                                className={cn(
                                  "min-h-7 py-1 px-3 text-xs w-full inline-flex items-center justify-center gap-1.5 rounded-xl font-bold transition-colors",
                                  exists
                                    ? "bg-emerald-50 text-emerald-700 border border-emerald-200 cursor-default"
                                    : "bg-[#0085F7] hover:bg-[#0085F7]/90 text-white"
                                )}
                              >
                                {exists ? <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" /> : <Plus className="w-3.5 h-3.5" aria-hidden="true" />}
                                {exists ? 'Added to Schedule' : 'Add Slot'}
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Set Schedule Grid */}
              <div className="bg-white rounded-3xl shadow-sm border border-border/50 overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-sm text-left">
                    <thead className="text-xs text-slate-900 uppercase bg-slate-50/80 border-b border-border/50">
                      <tr>
                        <th className="px-6 py-4 font-bold tracking-wider">Date</th>
                        <th className="px-6 py-4 font-bold tracking-wider">Time Slot</th>
                        <th className="px-6 py-4 font-bold tracking-wider text-right">Clone for All Days</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/50">
                      {setSchedules.map((schedule) => (
                        <tr key={schedule.id} className="hover:bg-slate-50/50 transition-colors group">
                          <td className="px-6 py-4 whitespace-nowrap">
                            <div className="flex items-center gap-3">
                              <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-500 flex items-center justify-center border border-blue-100">
                                <CalendarDays className="w-4 h-4" />
                              </div>
                              <span className="font-bold text-slate-800">{new Date(schedule.date).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })}</span>
                            </div>
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap">
                            <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-slate-100 text-slate-700 rounded-lg text-sm font-semibold border border-slate-200">
                              <Clock className="w-3.5 h-3.5 text-slate-900" />
                              {schedule.timeSlot}
                            </span>
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap text-right">
                            <div className="flex items-center justify-end gap-2">
                              <button 
                                onClick={() => handleClone(schedule.id)}
                                className="min-h-7 py-1 px-3 text-xs inline-flex items-center gap-1.5 bg-blue-50 text-blue-600 hover:bg-blue-600 hover:text-white rounded-lg font-bold transition-colors"
                              >
                                <Copy className="w-3.5 h-3.5" />
                                Clone
                              </button>
                              <button 
                                onClick={() => handleDeleteSet(schedule.id)}
                                className="inline-flex items-center justify-center p-1.5 bg-white text-slate-900 hover:bg-rose-50 hover:text-rose-500 rounded-lg transition-colors border border-transparent hover:border-rose-100"
                                title="Remove slot"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                      {setSchedules.length === 0 && (
                        <tr>
                          <td colSpan={3} className="px-6 py-12 text-center">
                            <div className="flex flex-col items-center justify-center text-slate-900">
                              <CalendarCheck className="w-8 h-8 text-slate-300 mb-3" />
                              <p className="font-medium text-slate-900">No schedules set yet.</p>
                              <p className="text-xs mt-1">Use the panel above to add availability.</p>
                            </div>
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'search' && (
            <div className="space-y-6">
              {/* Search Panel */}
              <div className="bg-white p-6 rounded-3xl shadow-sm border border-border/50">
                <div className="flex flex-col lg:flex-row gap-6 items-end justify-between">
                  
                  {/* Left Side: Inputs & Search */}
                  <div className="flex flex-col md:flex-row gap-6 items-end w-full lg:w-auto">
                    <div className="w-full md:w-56 space-y-2">
                      <label className="text-sm font-bold text-slate-700 flex items-center gap-2">
                        <CalendarDays className="w-4 h-4 text-slate-900" />
                        Filter by Date
                      </label>
                      <input 
                        type="date" 
                        value={searchDate}
                        onChange={(e) => setSearchDate(e.target.value)}
                        className="w-full px-4 h-[46px] bg-white border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#0085F7]/20 focus:border-[#0085F7] transition-all shadow-sm text-slate-700"
                      />
                    </div>

                    <button 
                      onClick={handleSearch}
                      className="min-h-9 py-1.5 px-4 text-sm w-full md:w-auto flex items-center justify-center gap-2 bg-[#0085F7] hover:bg-[#0085F7]/90 text-white rounded-xl font-bold transition-all shadow-sm shadow-[#0085F7]/20 shrink-0"
                    >
                      {isSearching ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
                      Search
                    </button>
                  </div>

                  {/* Right Side: Clear */}
                  <div className="w-full lg:w-auto flex justify-end shrink-0 border-t lg:border-t-0 pt-4 lg:pt-0 border-slate-100">
                    <button 
                      onClick={handleSearchClear}
                      className="min-h-9 py-1.5 px-4 text-sm w-full lg:w-auto bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-900 rounded-xl font-bold transition-colors shadow-sm"
                    >
                      Clear
                    </button>
                  </div>
                </div>
              </div>

              {/* Search Grid */}
              <div className="bg-white rounded-3xl shadow-sm border border-border/50 overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-sm text-left">
                    <thead className="text-xs text-slate-900 uppercase bg-slate-50/80 border-b border-border/50">
                      <tr>
                        <th className="px-6 py-4 font-bold tracking-wider">Date</th>
                        <th className="px-6 py-4 font-bold tracking-wider">Time Slot</th>
                        <th className="px-6 py-4 font-bold tracking-wider text-right">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/50">
                      {filteredSearchSchedules.map((schedule) => (
                        <tr key={schedule.id} className="hover:bg-slate-50/50 transition-colors group">
                          <td className="px-6 py-4 whitespace-nowrap">
                            <div className="flex items-center gap-3">
                              <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-500 flex items-center justify-center border border-emerald-100">
                                <CalendarDays className="w-4 h-4" />
                              </div>
                              <span className="font-bold text-slate-800">{new Date(schedule.date).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })}</span>
                            </div>
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap">
                            <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-slate-100 text-slate-700 rounded-lg text-sm font-semibold border border-slate-200">
                              <Clock className="w-3.5 h-3.5 text-slate-900" />
                              {schedule.timeSlot}
                            </span>
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap text-right">
                            <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-emerald-50 text-emerald-600 rounded-lg text-xs font-bold border border-emerald-100">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Active Slot
                            </span>
                          </td>
                        </tr>
                      ))}
                      {filteredSearchSchedules.length === 0 && (
                        <tr>
                          <td colSpan={3} className="px-6 py-12 text-center">
                            <div className="flex flex-col items-center justify-center text-slate-900">
                              <Search className="w-8 h-8 text-slate-300 mb-3" />
                              <p className="font-medium text-slate-900">No schedules found.</p>
                              <p className="text-xs mt-1">Try adjusting your date filter.</p>
                            </div>
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </motion.div>
      </AnimatePresence>

      {/* Clone Schedule Modal */}
      <AnimatePresence>
        {isCloneModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsCloneModalOpen(false)}
              className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm"
            />
            
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              className="relative w-full max-w-2xl bg-white rounded-3xl shadow-2xl border border-border/50 flex flex-col overflow-hidden"
            >
              {/* Header */}
              <div className="flex items-center justify-between p-6 border-b border-border/50 bg-slate-50/50 rounded-t-3xl">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center border border-blue-100">
                    <Copy className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-lg font-bold text-slate-800">Clone Schedules</h2>
                    <p className="text-sm text-slate-900">Duplicate this slot across multiple days</p>
                  </div>
                </div>
                <button 
                  onClick={() => setIsCloneModalOpen(false)}
                  className="p-2 rounded-xl hover:bg-white text-slate-900 hover:text-[#0085F7] transition-colors shadow-sm border border-transparent hover:border-slate-200"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Body */}
              <div className="p-6 md:p-8 bg-white">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  
                  {/* From Date */}
                  <div className="space-y-2">
                    <label className="text-sm font-bold text-slate-700 flex items-center gap-2">
                      <CalendarDays className="w-4 h-4 text-slate-900" />
                      From Date
                    </label>
                    <input 
                      type="date"
                      value={cloneFromDate}
                      onChange={(e) => setCloneFromDate(e.target.value)}
                      className="w-full px-4 h-[46px] bg-white border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#0085F7]/20 focus:border-[#0085F7] transition-all shadow-sm text-slate-700"
                    />
                  </div>

                  {/* To Date */}
                  <div className="space-y-2">
                    <label className="text-sm font-bold text-slate-700 flex items-center gap-2">
                      <CalendarDays className="w-4 h-4 text-slate-900" />
                      To Date
                    </label>
                    <input 
                      type="date"
                      value={cloneToDate}
                      onChange={(e) => setCloneToDate(e.target.value)}
                      className="w-full px-4 h-[46px] bg-white border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#0085F7]/20 focus:border-[#0085F7] transition-all shadow-sm text-slate-700"
                    />
                  </div>
                </div>
              </div>

              {/* Footer Actions */}
              <div className="p-6 bg-slate-50 border-t border-border/50 flex flex-col sm:flex-row justify-end gap-3 rounded-b-3xl">
                <button 
                  onClick={() => {
                    setCloneFromDate('');
                    setCloneToDate('');
                  }}
                  className="min-h-9 py-1.5 px-4 text-sm bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 rounded-xl font-bold transition-colors shadow-sm w-full sm:w-auto"
                >
                  Clear
                </button>
                <button 
                  onClick={() => void handleCloneSubmit()}
                  className="min-h-9 py-1.5 px-4 text-sm flex items-center justify-center gap-2 bg-[#0085F7] hover:bg-[#0085F7]/90 text-white rounded-xl font-bold transition-all shadow-sm shadow-[#0085F7]/20 w-full sm:w-auto"
                >
                  <Copy className="w-4 h-4" />
                  Copy to All Weekdays
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
