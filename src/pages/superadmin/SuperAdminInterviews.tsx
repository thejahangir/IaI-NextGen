import { dayOf, inRange, QuickViewBar, useQuickView } from "../../components/QuickView";
import { useEffect, useState, useMemo } from "react";
import { motion, AnimatePresence } from "motion/react";
import { Search, RotateCcw, Download, Eye, CalendarClock, Pencil, History, X, Video, CheckCircle2, Copy, ChevronLeft, ChevronRight, FileText, Loader2, UserPlus } from "lucide-react";
import { SearchableSelect } from "../../components/SearchableSelect";
import { getStatusBadgeClasses } from "../../../lib/utils";
import { supabase, unwrapRel, toLocalDateString, type AuditHistoryRow, type InterviewStatus } from "../../../lib/supabase";
import { appendAuditHistory, fetchAuditHistory } from "../../lib/portalData";
import { AdminBriefingCard } from "../../components/SuperAdminAIComponents";
import { MoreMenu } from "../../components/MoreMenu";

import { MatchInterviewerPanel, type InterviewToMatch } from "../../components/SuperAdminAITools";

import { HelperGroup } from "../../components/AccountManagerAITools";
type InterviewView = {
  id: string;
  shortId: string;
  date: string;
  scheduledAt: string;
  name: string;
  email: string;
  mobile: string;
  interviewer: string;
  interviewerId: string;
  primarySkill: string;
  skillId: string;
  location: string;
  rating: string;
  company: string;
  recruiter: string;
  designation: string;
  status: string;
  rawStatus: InterviewStatus;
  isScheduled: boolean;
  isSelfRegistered: boolean;
  adminName: string;
  meetingLink: string;
  feedback: string;
};

type Tab = "all" | "upcoming" | "today" | "noInterviewer" | "done" | "cancelled";
const TABS: { id: Tab; label: string }[] = [
  { id: "all", label: "All" },
  { id: "upcoming", label: "Upcoming" },
  { id: "today", label: "Today" },
  { id: "noInterviewer", label: "No Interviewer" },
  { id: "done", label: "Done" },
  { id: "cancelled", label: "Cancelled" },
];
const inTab = (i: InterviewView, t: Tab, today: string) =>
  t === "all" ||
  (t === "upcoming" && i.rawStatus === "scheduled" && i.date >= today) ||
  (t === "today" && i.date === today) ||
  (t === "noInterviewer" && i.rawStatus === "scheduled" && !i.interviewerId) ||
  (t === "done" && i.rawStatus === "completed") ||
  (t === "cancelled" && (i.rawStatus === "cancelled" || i.rawStatus === "no_show"));

const STATUS_LABELS: Record<InterviewStatus, string> = {
  scheduled: "Scheduled",
  completed: "Completed",
  cancelled: "Cancelled",
  no_show: "No Show",
};

const RESCHEDULE_SLOTS = Array.from({ length: 10 }, (_, idx) => {
  const mins = 9 * 60 + idx * 30;
  const fmt = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
  return `${fmt(mins)} - ${fmt(mins + 30)}`;
});

export default function SuperAdminInterviews() {
  const [data, setData] = useState<InterviewView[]>([]);
  const [skills, setSkills] = useState<{ id: string; name: string }[]>([]);
  const [interviewers, setInterviewers] = useState<{ id: string; name: string }[]>([]);
  const [locations, setLocations] = useState<{ id: string; name: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [historyRows, setHistoryRows] = useState<AuditHistoryRow[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [matching, setMatching] = useState<InterviewToMatch | null>(null);

  const [filters, setFilters] = useState({
    startDate: "",
    endDate: "",
    primarySkill: "",
    interviewer: "",
    location: "",
    registeredOnly: false,
    ratedOnly: false
  });
  const [appliedFilters, setAppliedFilters] = useState({
    startDate: "",
    endDate: "",
    primarySkill: "",
    interviewer: "",
    location: "",
    registeredOnly: false,
    ratedOnly: false
  });
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 8;
  const [tab, setTab] = useState<Tab>("all");
  const quick = useQuickView(["today", "no-interviewer", "booked"] as const);
  
  // Modals state
  const [showViewModal, setShowViewModal] = useState(false);
  const [showRescheduleModal, setShowRescheduleModal] = useState(false);
  const [showUpdateModal, setShowUpdateModal] = useState(false);
  const [showHistoryModal, setShowHistoryModal] = useState(false);
  
  const [selectedInterview, setSelectedInterview] = useState<InterviewView | null>(null);

  // Forms
  const [rescheduleForm, setRescheduleForm] = useState({ date: "", timeSlot: "" });
  const [updateForm, setUpdateForm] = useState({ status: "", followUpDate: "", comments: "" });

  const loadInterviews = async () => {
    if (!supabase) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const [intRes, skillRes, intvRes, cityRes] = await Promise.all([
      supabase
        .from("interviews")
        .select(`
          id,
          scheduled_at,
          status,
          rating,
          feedback,
          meeting_link,
          rated_at,
          candidate:candidates(id, full_name, email, phone, recruiter_name, registration_source, city:cities(id, name)),
          interviewer:interviewers(id, full_name),
          company:companies(id, name, account_manager:iai_users(full_name)),
          skill:skills(id, name)
        `)
        .order("scheduled_at", { ascending: false }),
      supabase.from("skills").select("id, name").order("name"),
      supabase.from("interviewers").select("id, full_name").order("full_name"),
      supabase.from("cities").select("id, name").order("name"),
    ]);

    if (!skillRes.error && skillRes.data) setSkills(skillRes.data);
    if (!intvRes.error && intvRes.data) {
      setInterviewers(intvRes.data.map((i) => ({ id: i.id, name: i.full_name })));
    }
    if (!cityRes.error && cityRes.data) setLocations(cityRes.data);

    if (!intRes.error && intRes.data) {
      const mapped: InterviewView[] = intRes.data.map((row: any) => {
        const cand = unwrapRel<any>(row.candidate);
        const candCity = unwrapRel<any>(cand?.city);
        const intv = unwrapRel<any>(row.interviewer);
        const comp = unwrapRel<any>(row.company);
        const mgr = unwrapRel<any>(comp?.account_manager);
        const skl = unwrapRel<any>(row.skill);
        const rawStatus = row.status as InterviewStatus;

        return {
          id: row.id,
          shortId: `INT-${String(row.id).slice(0, 6).toUpperCase()}`,
          date: row.scheduled_at ? row.scheduled_at.slice(0, 10) : "",
          scheduledAt: row.scheduled_at,
          name: cand?.full_name ?? "Unknown Candidate",
          email: cand?.email ?? "—",
          mobile: cand?.phone ?? "—",
          interviewer: intv?.full_name ?? "Unassigned",
          interviewerId: intv?.id ?? "",
          primarySkill: skl?.name ?? "General",
          skillId: skl?.id ?? "",
          location: candCity?.name ?? "Remote",
          rating: row.rating !== null && row.rating !== undefined ? `${row.rating}/5` : "Pending",
          company: comp?.name ?? "—",
          recruiter: cand?.recruiter_name || mgr?.full_name || "Unassigned",
          designation: skl?.name ? `${skl.name} Engineer` : "Engineer",
          status: STATUS_LABELS[rawStatus] ?? rawStatus,
          rawStatus,
          isScheduled: rawStatus === "scheduled" || rawStatus === "completed",
          isSelfRegistered: cand?.registration_source === "self_registered",
          adminName: mgr?.full_name || "SuperAdmin",
          meetingLink: row.meeting_link ?? "",
          feedback: row.feedback ?? "",
        };
      });
      setData(mapped);
    }
    setLoading(false);
  };

  useEffect(() => {
    loadInterviews();
  }, []);

  const filteredData = useMemo(() => {
    return data.filter(item => {
      if (appliedFilters.startDate && item.date < appliedFilters.startDate) return false;
      if (appliedFilters.endDate && item.date > appliedFilters.endDate) return false;
      
      if (appliedFilters.primarySkill && item.skillId !== appliedFilters.primarySkill) return false;
      if (appliedFilters.interviewer && item.interviewerId !== appliedFilters.interviewer) return false;
      if (appliedFilters.location) {
        const locName = locations.find(l => l.id === appliedFilters.location)?.name;
        if (locName && item.location !== locName) return false;
      }
      
      if (appliedFilters.registeredOnly && !item.isSelfRegistered) return false;
      if (appliedFilters.ratedOnly && item.rating === "Pending") return false;
      
      return true;
    });
  }, [data, appliedFilters, locations]);

  const handleSearch = () => {
    setAppliedFilters(filters);
    setCurrentPage(1);
  };
  // The list updates as soon as a filter changes.
  useEffect(() => {
    handleSearch();
  }, [filters]); // eslint-disable-line react-hooks/exhaustive-deps


  const handleReset = () => {
    const defaultFilters = { startDate: "", endDate: "", primarySkill: "", interviewer: "", location: "", registeredOnly: false, ratedOnly: false };
    setFilters(defaultFilters);
    setAppliedFilters(defaultFilters);
    setCurrentPage(1);
  };

  const handleExport = () => {
    const csvHeader = "ID,Date,Candidate,Email,Skill,Interviewer,Company,Status,Rating\n";
    const csvRows = filteredData
      .map((r) => `"${r.shortId}","${r.date}","${r.name}","${r.email}","${r.primarySkill}","${r.interviewer}","${r.company}","${r.status}","${r.rating}"`)
      .join("\n");
    const blob = new Blob([csvHeader + csvRows], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "interviews.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleRescheduleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (supabase && selectedInterview && rescheduleForm.date) {
      const startHour = rescheduleForm.timeSlot ? rescheduleForm.timeSlot.split(" ")[0].padStart(5, "0") : "10:00";
      const newIso = new Date(`${rescheduleForm.date}T${startHour}:00`).toISOString();
      const { error } = await supabase
        .from("interviews")
        .update({ scheduled_at: newIso, status: "scheduled" })
        .eq("id", selectedInterview.id);
      if (error) return;
      await appendAuditHistory({
        entityType: "interview",
        entityId: selectedInterview.id,
        statusLabel: "Scheduled",
        followUpDate: rescheduleForm.date,
        notes: `Rescheduled to ${rescheduleForm.date} (${rescheduleForm.timeSlot || "10:00"}).`,
        actorName: "SuperAdmin",
      });
      await loadInterviews();
    }
    setShowRescheduleModal(false);
  };

  const handleUpdateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (supabase && selectedInterview && updateForm.status) {
      const statusMap: Record<string, InterviewStatus> = {
        Scheduled: "scheduled",
        Completed: "completed",
        Cancelled: "cancelled",
        "No Show": "no_show",
        Pending: "scheduled",
      };
      const nextStatus = statusMap[updateForm.status] ?? "scheduled";
      const { error } = await supabase
        .from("interviews")
        .update({
          status: nextStatus,
          follow_up_date: updateForm.followUpDate || null,
          feedback: updateForm.comments.trim() || selectedInterview.feedback || null,
        })
        .eq("id", selectedInterview.id);
      if (error) return;
      await appendAuditHistory({
        entityType: "interview",
        entityId: selectedInterview.id,
        statusLabel: updateForm.status,
        followUpDate: updateForm.followUpDate || null,
        notes: updateForm.comments.trim() || `Interview status updated to ${updateForm.status}.`,
        actorName: "SuperAdmin",
      });
      await loadInterviews();
    }
    setShowUpdateModal(false);
  };

  const openInterviewHistory = async (item: InterviewView) => {
    setSelectedInterview(item);
    setShowHistoryModal(true);
    setHistoryLoading(true);
    const rows = await fetchAuditHistory("interview", item.id);
    setHistoryRows(rows);
    setHistoryLoading(false);
  };

  const today = toLocalDateString(new Date());
  const now = Date.now();
  const matchQuick = (i: InterviewView) =>
    !quick.show ||
    (quick.show === "today" && dayOf(i.scheduledAt) === today) ||
    (quick.show === "no-interviewer" && i.rawStatus === "scheduled" && !i.interviewerId && !!i.scheduledAt && Date.parse(i.scheduledAt) > now) ||
    (quick.show === "booked" && inRange(dayOf(i.scheduledAt), quick.from, quick.to));
  const shown = filteredData.filter((i) => inTab(i, tab, today) && matchQuick(i));
  const isFiltered = tab !== "all" || !!quick.show || JSON.stringify(filters) !== JSON.stringify({ startDate: "", endDate: "", primarySkill: "", interviewer: "", location: "", registeredOnly: false, ratedOnly: false });
  const clearAll = () => {
    if (quick.show) quick.clear();
    setTab("all");
    handleReset();
  };
  const totalPages = Math.ceil(shown.length / itemsPerPage);
  const paginatedData = shown.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

  const openDetails = (item: InterviewView) => {
    setSelectedInterview(item);
    setShowViewModal(true);
  };
  const actions = (item: InterviewView) => [
    {
      label: "Reschedule",
      icon: CalendarClock,
      onClick: () => {
        setSelectedInterview(item);
        setRescheduleForm({ date: item.date, timeSlot: "" });
        setShowRescheduleModal(true);
      },
    },
    {
      label: "Update Status",
      icon: Pencil,
      onClick: () => {
        setSelectedInterview(item);
        setUpdateForm({ status: item.status, followUpDate: item.date, comments: item.feedback || "" });
        setShowUpdateModal(true);
      },
    },
    { label: "Status History", icon: History, onClick: () => void openInterviewHistory(item) },
  ];
  const giveButton = (item: InterviewView) =>
    item.rawStatus === "scheduled" && !item.interviewerId ? (
      <button
        type="button"
        onClick={() => setMatching({ id: item.id, scheduledAt: item.scheduledAt, primarySkill: item.primarySkill })}
        title="Find a Matching Interviewer"
        aria-label={`Find a matching interviewer for ${item.shortId}`}
        className="min-h-7 py-1 px-3 text-xs whitespace-nowrap inline-flex items-center gap-1.5 rounded-xl bg-primary text-white hover:bg-primary/90 font-bold transition-colors"
      >
        <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
        Give to Interviewer
      </button>
    ) : null;
  const detailsButton = (item: InterviewView) => (
    <button
      type="button"
      onClick={() => openDetails(item)}
      aria-label={`Details for ${item.shortId}`}
      className="min-h-7 py-1 px-3 text-xs whitespace-nowrap inline-flex items-center gap-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-brand-strong font-bold transition-colors"
    >
      <Eye className="w-3.5 h-3.5" aria-hidden="true" />
      Details
    </button>
  );

  return (
    <div className="w-full space-y-6 pb-8 relative">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold font-heading text-foreground">Interviews</h1>
          <p className="text-slate-900 mt-1 text-sm">Give interviews to interviewers, move them and update how they went.</p>
        </div>
      </div>

      <HelperGroup>
        <AdminBriefingCard
          title="Summary of interviews to assign or fix"
          subtitle="Find interviews with no interviewer, candidates who did not join, and ratings still due."
          scope="Interviews Dispatch Queue"
          summaryData={{
            total: filteredData.length,
            unassignedCount: filteredData.filter((i) => i.interviewer === "Unassigned").length,
            unratedCompleted: filteredData.filter((i) => i.rawStatus === "completed" && i.rating === "Pending").length,
            noShowsOrCancelled: filteredData.filter((i) => i.rawStatus === "no_show" || i.rawStatus === "cancelled").length,
            topSkills: [...new Set(filteredData.map((i) => i.primarySkill))].slice(0, 6),
          }}
          buttonLabel="Check Waiting Interviews"
        />
      </HelperGroup>

      <div role="tablist" aria-label="Show interviews" className="flex flex-wrap gap-2">
        {TABS.map((t) => {
          const n = filteredData.filter((i) => inTab(i, t.id, today)).length;
          const on = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={on}
              onClick={() => {
                setTab(t.id);
                setCurrentPage(1);
              }}
              className={`min-h-9 py-1.5 px-4 text-sm rounded-xl font-bold border transition-colors ${on ? "bg-primary text-white border-primary" : "bg-white text-slate-900 border-slate-200 hover:bg-slate-50"}`}
            >
              {t.label} ({n})
            </button>
          );
        })}
      </div>

      {/* Filter Panel */}
      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="relative bg-white rounded-2xl shadow-sm border border-border/50 hover:shadow-lg hover:border-primary/20 transition-all duration-300"
      >
        <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-primary/10 via-primary/40 to-primary/10 opacity-0 group-hover:opacity-100 transition-opacity duration-500 rounded-t-2xl" />
        
        <div className="p-3 flex flex-col gap-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-3">
            <input
              type="date"
              aria-label="From date"
              value={filters.startDate}
              onChange={(e) => setFilters({ ...filters, startDate: e.target.value })}
              className="w-full h-9 px-3 bg-secondary/40 border border-border/50 rounded-xl text-sm font-medium focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all placeholder:text-slate-400/60 hover:border-primary/40 text-foreground"
            />
            <input
              type="date"
              aria-label="To date"
              value={filters.endDate}
              onChange={(e) => setFilters({ ...filters, endDate: e.target.value })}
              className="w-full h-9 px-3 bg-secondary/40 border border-border/50 rounded-xl text-sm font-medium focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all placeholder:text-slate-400/60 hover:border-primary/40 text-foreground"
            />
            <SearchableSelect
              options={skills.map(s => ({ label: s.name, value: s.id }))}
              value={filters.primarySkill}
              onChange={(val) => setFilters({ ...filters, primarySkill: val })}
              placeholder="Primary Skill"
              className="w-full h-9"
            />
            <SearchableSelect
              options={interviewers.map(i => ({ label: i.name, value: i.id }))}
              value={filters.interviewer}
              onChange={(val) => setFilters({ ...filters, interviewer: val })}
              placeholder="Interviewer"
              className="w-full h-9"
            />
            <SearchableSelect
              options={locations.map(l => ({ label: l.name, value: l.id }))}
              value={filters.location}
              onChange={(val) => setFilters({ ...filters, location: val })}
              placeholder="Location"
              className="w-full h-9"
            />
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-6">
              <label className="flex items-center gap-2 cursor-pointer group">
                <div className="relative flex items-center justify-center">
                  <input
                    type="checkbox"
                    checked={filters.registeredOnly}
                    onChange={(e) => setFilters({...filters, registeredOnly: e.target.checked})}
                    className="peer sr-only"
                  />
                  <div className="w-5 h-5 border-2 border-border rounded text-primary flex items-center justify-center transition-colors peer-checked:bg-primary peer-checked:border-primary">
                    {filters.registeredOnly && <CheckCircle2 className="w-3.5 h-3.5 text-white" />}
                  </div>
                </div>
                <span className="text-sm font-semibold text-foreground group-hover:text-primary transition-colors">Signed Up Themselves</span>
              </label>

              <label className="flex items-center gap-2 cursor-pointer group">
                <div className="relative flex items-center justify-center">
                  <input
                    type="checkbox"
                    checked={filters.ratedOnly}
                    onChange={(e) => setFilters({...filters, ratedOnly: e.target.checked})}
                    className="peer sr-only"
                  />
                  <div className="w-5 h-5 border-2 border-border rounded text-primary flex items-center justify-center transition-colors peer-checked:bg-primary peer-checked:border-primary">
                    {filters.ratedOnly && <CheckCircle2 className="w-3.5 h-3.5 text-white" />}
                  </div>
                </div>
                <span className="text-sm font-semibold text-foreground group-hover:text-primary transition-colors">Rated Only</span>
              </label>
            </div>

            <div className="flex items-center gap-2 w-full sm:w-auto">
              <button
            type="button"
            onClick={handleReset}
            className="min-h-9 py-1.5 px-4 text-sm inline-flex items-center justify-center gap-2 bg-white border border-slate-200 text-slate-900 font-bold rounded-xl hover:bg-slate-50 transition-colors shrink-0"
          >
            <RotateCcw className="w-4 h-4" aria-hidden="true" />
            Clear Filters
          </button>
              <button 
                onClick={handleExport}
                className="flex items-center justify-center gap-2 min-h-9 py-1.5 px-4 bg-secondary text-secondary-foreground text-sm font-bold rounded-xl hover:bg-black/5 transition-all"
              >
                <Download className="w-4 h-4" />
                Export
              </button>
            </div>
          </div>
        </div>
      </motion.div>

      <QuickViewBar kind="list" show={quick.show} from={quick.from} to={quick.to} count={shown.length} onClear={quick.clear} />

      {/* Data Grid */}
      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.1 }}
        className="bg-white rounded-2xl border border-border/50 shadow-sm"
      >
        {loading ? (
          <div className="p-16 flex flex-col items-center justify-center text-center gap-3">
            <Loader2 className="w-7 h-7 animate-spin text-primary" />
            <p className="text-sm text-muted-foreground font-medium">Loading interviews...</p>
          </div>
        ) : shown.length === 0 ? (
          <div className="p-16 flex flex-col items-center justify-center text-center">
            <div className="w-16 h-16 bg-secondary rounded-full flex items-center justify-center mb-4">
              <Video className="w-8 h-8 text-slate-400" aria-hidden="true" />
            </div>
            <h2 className="text-lg font-bold text-slate-900 mb-2">{data.length ? "No interviews match" : "No interviews yet"}</h2>
            <p className="text-sm text-slate-900 max-w-sm">{data.length ? "Try another tab or clear the filters." : "Booked interviews will show here."}</p>
            {isFiltered && (
              <button type="button" onClick={clearAll} className="mt-4 min-h-9 py-1.5 px-4 text-sm inline-flex items-center gap-2 rounded-xl font-bold bg-white border border-slate-200 text-slate-900 hover:bg-slate-50">
                <RotateCcw className="w-4 h-4" aria-hidden="true" /> Clear Filters
              </button>
            )}
          </div>
        ) : (
          <>
            <ul className="lg:hidden divide-y divide-slate-100" aria-label="Interviews">
              {paginatedData.map((item) => (
                <li key={item.id} className="p-4 space-y-2">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-bold text-slate-900 truncate">{item.name}</p>
                      <p className="text-xs text-slate-900">
                        {item.shortId} • {item.date} • {item.primarySkill}
                      </p>
                    </div>
                    <span className={`shrink-0 inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold border ${getStatusBadgeClasses(item.status)}`}>{item.status}</span>
                  </div>
                  <p className="text-xs text-slate-900">Interviewer: {item.interviewer}</p>
                  <div className="flex flex-wrap items-center gap-2">
                    {giveButton(item)}
                    {detailsButton(item)}
                    <MoreMenu small up={false} items={actions(item)} />
                  </div>
                </li>
              ))}
            </ul>
            <table className="hidden lg:table w-full text-sm text-left">
              <thead className="text-xs text-slate-900 bg-secondary/50 border-b border-border/50">
                <tr>
                  <th className="px-5 py-3 font-bold">Interview ID</th>
                  <th className="px-5 py-3 font-bold">Date</th>
                  <th className="px-5 py-3 font-bold">Candidate</th>
                  <th className="px-5 py-3 font-bold">Primary Skill</th>
                  <th className="px-5 py-3 font-bold">Interviewer</th>
                  <th className="px-5 py-3 font-bold">Status</th>
                  <th className="px-5 py-3 font-bold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {paginatedData.map((item) => (
                  <tr key={item.id} className="hover:bg-primary/5 transition-colors">
                    <td className="px-5 py-3 font-bold text-slate-900 whitespace-nowrap">{item.shortId}</td>
                    <td className="px-5 py-3 text-slate-900 whitespace-nowrap">{item.date}</td>
                    <td className="px-5 py-3 text-slate-900">
                      <span className="font-medium block">{item.name}</span>
                      <button
                        type="button"
                        onClick={() => navigator.clipboard.writeText(item.mobile)}
                        title="Copy Phone Number"
                        className="inline-flex items-center gap-1 text-xs text-slate-900 hover:text-brand-strong"
                      >
                        {item.mobile} <Copy className="w-3 h-3" aria-hidden="true" />
                      </button>
                    </td>
                    <td className="px-5 py-3 text-slate-900">{item.primarySkill}</td>
                    <td className="px-5 py-3 text-slate-900">{item.interviewer}</td>
                    <td className="px-5 py-3">
                      <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold border whitespace-nowrap ${getStatusBadgeClasses(item.status)}`}>{item.status}</span>
                    </td>
                    <td className="px-5 py-3">
                      <div className="flex items-center justify-end gap-2">
                        {giveButton(item)}
                        {detailsButton(item)}
                        <MoreMenu small up={false} items={actions(item)} />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
      </motion.div>

      {/* Pagination Controls */}
      {totalPages > 1 && shown.length > 0 && (
        <motion.div 
          layout
          className="flex items-center justify-between bg-white px-4 py-3 sm:px-6 rounded-2xl border border-border/50 shadow-sm mt-4"
        >
          <div className="hidden sm:flex sm:flex-1 sm:items-center sm:justify-between">
            <div>
              <p className="text-sm text-muted-foreground">
                Showing <span className="font-medium text-foreground">{(currentPage - 1) * itemsPerPage + 1}</span> to <span className="font-medium text-foreground">{Math.min(currentPage * itemsPerPage, shown.length)}</span> of{' '}
                <span className="font-medium text-foreground">{shown.length}</span> results
              </p>
            </div>
            <div>
              <nav className="isolate inline-flex -space-x-px rounded-xl shadow-sm" aria-label="Pagination">
                <button
                  onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                  disabled={currentPage === 1}
                  className="relative inline-flex items-center rounded-l-xl px-2 py-2 text-muted-foreground ring-1 ring-inset ring-border/50 hover:bg-secondary focus:z-20 focus:outline-offset-0 disabled:opacity-50 disabled:hover:bg-transparent transition-colors"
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
                        className={`relative inline-flex items-center px-4 py-2 text-sm font-semibold ring-1 ring-inset ring-border/50 focus:z-20 focus:outline-offset-0 transition-colors ${
                          isCurrent 
                            ? 'z-10 bg-primary text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary' 
                            : 'text-foreground hover:bg-secondary'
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
                      <span key={pageNumber} className="relative inline-flex items-center px-4 py-2 text-sm font-semibold text-muted-foreground ring-1 ring-inset ring-border/50 focus:outline-offset-0">
                        ...
                      </span>
                    );
                  }
                  return null;
                })}

                <button
                  onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                  disabled={currentPage === totalPages}
                  className="relative inline-flex items-center rounded-r-xl px-2 py-2 text-muted-foreground ring-1 ring-inset ring-border/50 hover:bg-secondary focus:z-20 focus:outline-offset-0 disabled:opacity-50 disabled:hover:bg-transparent transition-colors"
                >
                  <span className="sr-only">Next</span>
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </nav>
            </div>
          </div>
          
          {/* Mobile Pagination */}
          <div className="flex flex-1 justify-between sm:hidden items-center">
            <button
              onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
              disabled={currentPage === 1}
              className="relative inline-flex items-center rounded-xl border border-border/50 bg-white px-4 py-2 text-sm font-medium text-foreground hover:bg-secondary disabled:opacity-50"
            >
              Previous
            </button>
            <span className="text-sm font-medium text-muted-foreground">
              {currentPage} / {totalPages}
            </span>
            <button
              onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
              disabled={currentPage === totalPages}
              className="relative inline-flex items-center rounded-xl border border-border/50 bg-white px-4 py-2 text-sm font-medium text-foreground hover:bg-secondary disabled:opacity-50"
            >
              Next
            </button>
          </div>
        </motion.div>
      )}

      {/* View Modal */}
      <AnimatePresence>
        {showViewModal && selectedInterview && (
          <>
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[100]"
              onClick={() => setShowViewModal(false)}
            />
            <motion.div 
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "tween", duration: 0.25 }}
              className="side-panel fixed right-0 top-0 bottom-0 w-full sm:w-[720px] bg-white shadow-2xl z-[101] border-l border-border/50 flex flex-col overflow-y-auto"
            >
              <div className="flex items-center justify-between p-6 border-b border-border/50 shrink-0">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-emerald-500/10 rounded-lg">
                    <Eye className="w-5 h-5 text-emerald-600" />
                  </div>
                  <div>
                    <h3 className="text-xl font-bold font-heading text-foreground">Interview Details</h3>
                    <p className="text-sm font-bold text-foreground mt-0.5">{selectedInterview.shortId} - {selectedInterview.name}</p>
                  </div>
                </div>
                <button 
                  onClick={() => setShowViewModal(false)}
                  className="p-2 rounded-xl hover:bg-secondary text-muted-foreground transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              
              <div className="p-6 overflow-y-auto flex-1">
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-6">
                  <div>
                    <p className="text-xs font-bold text-muted-foreground mb-1">Interview ID</p>
                    <p className="text-sm font-medium text-foreground">{selectedInterview.shortId}</p>
                  </div>
                  <div>
                    <p className="text-xs font-bold text-muted-foreground mb-1">Interview Date</p>
                    <p className="text-sm font-medium text-foreground">{selectedInterview.date}</p>
                  </div>
                  <div>
                    <p className="text-xs font-bold text-muted-foreground mb-1">Name</p>
                    <p className="text-sm font-medium text-foreground">{selectedInterview.name}</p>
                  </div>
                  <div>
                    <p className="text-xs font-bold text-muted-foreground mb-1">Email Id</p>
                    <p className="text-sm font-medium text-foreground">{selectedInterview.email}</p>
                  </div>
                  <div>
                    <p className="text-xs font-bold text-muted-foreground mb-1">Mobile No</p>
                    <p className="text-sm font-medium text-foreground">{selectedInterview.mobile}</p>
                  </div>
                  <div>
                    <p className="text-xs font-bold text-muted-foreground mb-1">Interviewer</p>
                    <p className="text-sm font-medium text-foreground">{selectedInterview.interviewer}</p>
                  </div>
                  <div>
                    <p className="text-xs font-bold text-muted-foreground mb-1">Primary Skill</p>
                    <p className="text-sm font-medium text-foreground">{selectedInterview.primarySkill}</p>
                  </div>
                  <div>
                    <p className="text-xs font-bold text-muted-foreground mb-1">Rating</p>
                    <p className="text-sm font-medium text-foreground">{selectedInterview.rating}</p>
                  </div>
                  <div>
                    <p className="text-xs font-bold text-muted-foreground mb-1">Company</p>
                    <p className="text-sm font-medium text-foreground">{selectedInterview.company}</p>
                  </div>
                  <div>
                    <p className="text-xs font-bold text-muted-foreground mb-1">Recruiter</p>
                    <p className="text-sm font-medium text-foreground">{selectedInterview.recruiter}</p>
                  </div>
                  <div>
                    <p className="text-xs font-bold text-muted-foreground mb-1">Designation</p>
                    <p className="text-sm font-medium text-foreground">{selectedInterview.designation}</p>
                  </div>
                  <div>
                    <p className="text-xs font-bold text-muted-foreground mb-1">Status</p>
                    <p className="text-sm font-medium text-foreground">{selectedInterview.status}</p>
                  </div>
                  <div>
                    <p className="text-xs font-bold text-muted-foreground mb-1">Is Scheduled</p>
                    <p className="text-sm font-medium text-foreground">{selectedInterview.isScheduled ? "Yes" : "No"}</p>
                  </div>
                  <div>
                    <p className="text-xs font-bold text-muted-foreground mb-1">Admin Name</p>
                    <p className="text-sm font-medium text-foreground">{selectedInterview.adminName}</p>
                  </div>
                  <div className="col-span-1 sm:col-span-2 md:col-span-3 pt-4 border-t border-border/50">
                    <p className="text-xs font-bold text-muted-foreground mb-2">Meeting Link</p>
                    {selectedInterview.meetingLink ? (
                      <a href={selectedInterview.meetingLink} target="_blank" rel="noreferrer" className="text-sm font-medium text-brand-strong hover:underline flex items-center gap-2">
                        <Video className="w-4 h-4" />
                        {selectedInterview.meetingLink}
                      </a>
                    ) : (
                      <p className="text-sm font-medium text-muted-foreground">Not provided</p>
                    )}
                  </div>
                </div>
              </div>
              <div className="bg-secondary/50 px-6 py-4 flex justify-end gap-3 border-t border-border/50 shrink-0 rounded-b-2xl">
                <button 
                  onClick={() => setShowViewModal(false)}
                  className="min-h-9 py-1.5 px-4 text-sm font-bold text-white bg-slate-900 hover:bg-slate-800 rounded-xl shadow-sm transition-colors"
                >
                  Close
                </button>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Reschedule Modal */}
      <AnimatePresence>
        {showRescheduleModal && selectedInterview && (
          <>
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[100]"
              onClick={() => setShowRescheduleModal(false)}
            />
            <motion.div 
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "tween", duration: 0.25 }}
              className="side-panel fixed right-0 top-0 bottom-0 w-full sm:w-[480px] bg-white shadow-2xl z-[101] border-l border-border/50 flex flex-col overflow-y-auto"
            >
              <div className="flex items-center justify-between p-6 border-b border-border/50">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-amber-500/10 rounded-lg">
                    <CalendarClock className="w-5 h-5 text-amber-600" />
                  </div>
                  <div>
                    <h3 className="text-xl font-bold font-heading text-foreground">Reschedule</h3>
                    <p className="text-sm font-bold text-foreground mt-0.5">{selectedInterview.id} - {selectedInterview.name}</p>
                  </div>
                </div>
                <button 
                  onClick={() => setShowRescheduleModal(false)}
                  className="p-2 rounded-xl hover:bg-secondary text-muted-foreground transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              
              <form onSubmit={handleRescheduleSubmit}>
                <div className="p-6 space-y-4">
                  <div className="space-y-2">
                    <label className="text-xs font-bold text-muted-foreground">New Date</label>
                    <input 
                      type="date" 
                      required
                      value={rescheduleForm.date}
                      onChange={e => setRescheduleForm({...rescheduleForm, date: e.target.value})}
                      className="w-full px-4 py-2 bg-secondary/30 border border-border/50 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all h-[42px]"
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="text-xs font-bold text-muted-foreground">Time Slot</label>
                    <div className="grid grid-cols-4 gap-2 mt-2">
                      {RESCHEDULE_SLOTS.map(slot => (
                        <button
                          key={slot}
                          type="button"
                          onClick={() => setRescheduleForm({...rescheduleForm, timeSlot: slot})}
                          className={`min-h-7 py-1 px-3 text-xs font-medium rounded-xl border transition-all ${
                            rescheduleForm.timeSlot === slot
                              ? 'bg-secondary border-border/80 text-foreground shadow-sm font-bold'
                              : 'bg-transparent text-muted-foreground border-border/40 hover:bg-secondary/50 hover:text-foreground'
                          }`}
                        >
                          {slot}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
                
                <div className="bg-secondary/50 px-6 py-4 flex justify-end gap-3 border-t border-border/50 rounded-b-2xl">
                  <button 
                    type="button"
                    onClick={() => setShowRescheduleModal(false)}
                    className="px-4 py-2 text-sm font-bold text-muted-foreground hover:text-foreground hover:bg-black/5 rounded-xl transition-colors"
                  >
                    Cancel
                  </button>
                  <button 
                    type="submit"
                    className="min-h-9 py-1.5 px-4 text-sm font-bold text-white bg-primary hover:bg-primary/90 rounded-xl shadow-sm transition-colors"
                  >
                    Reschedule
                  </button>
                </div>
              </form>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Update Modal */}
      <AnimatePresence>
        {showUpdateModal && selectedInterview && (
          <>
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[100]"
              onClick={() => setShowUpdateModal(false)}
            />
            <motion.div 
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "tween", duration: 0.25 }}
              className="side-panel fixed right-0 top-0 bottom-0 w-full sm:w-[480px] bg-white shadow-2xl z-[101] border-l border-border/50 flex flex-col overflow-y-auto"
            >
              <div className="flex items-center justify-between p-6 border-b border-border/50">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-primary/10 rounded-lg">
                    <Pencil className="w-5 h-5 text-primary" />
                  </div>
                  <div>
                    <h3 className="text-xl font-bold font-heading text-foreground">Update Interview</h3>
                    <p className="text-sm font-bold text-foreground mt-0.5">{selectedInterview.id} - {selectedInterview.name}</p>
                  </div>
                </div>
                <button 
                  onClick={() => setShowUpdateModal(false)}
                  className="p-2 rounded-xl hover:bg-secondary text-muted-foreground transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              
              <form onSubmit={handleUpdateSubmit}>
                <div className="p-6 space-y-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <label className="text-xs font-bold text-muted-foreground">Status</label>
                      <SearchableSelect
                        options={[
                          { label: "Pending", value: "Pending" },
                          { label: "Scheduled", value: "Scheduled" },
                          { label: "Completed", value: "Completed" },
                          { label: "Cancelled", value: "Cancelled" }
                        ]}
                        value={updateForm.status}
                        onChange={val => setUpdateForm({...updateForm, status: val})}
                        placeholder="Select Status"
                        className="w-full h-[42px]"
                      />
                    </div>
                    <div className="space-y-2">
                      <label className="text-xs font-bold text-muted-foreground">Follow Up Date</label>
                      <input 
                        type="date" 
                        required
                        value={updateForm.followUpDate}
                        onChange={e => setUpdateForm({...updateForm, followUpDate: e.target.value})}
                        className="w-full px-4 py-2 bg-secondary/30 border border-border/50 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all h-[42px]"
                      />
                    </div>
                  </div>
                  
                  <div className="space-y-2">
                    <label className="text-xs font-bold text-muted-foreground">Comments</label>
                    <textarea 
                      required
                      rows={4}
                      value={updateForm.comments}
                      onChange={e => setUpdateForm({...updateForm, comments: e.target.value})}
                      className="w-full px-4 py-3 bg-secondary/30 border border-border/50 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all resize-none"
                      placeholder="Add an update comment..."
                    />
                  </div>
                </div>
                
                <div className="bg-secondary/50 px-6 py-4 flex justify-end gap-3 border-t border-border/50 rounded-b-2xl">
                  <button 
                    type="button"
                    onClick={() => setShowUpdateModal(false)}
                    className="px-4 py-2 text-sm font-bold text-muted-foreground hover:text-foreground hover:bg-black/5 rounded-xl transition-colors"
                  >
                    Cancel
                  </button>
                  <button 
                    type="submit"
                    className="min-h-9 py-1.5 px-4 text-sm font-bold text-white bg-primary hover:bg-primary/90 rounded-xl shadow-sm transition-colors"
                  >
                    Save Update
                  </button>
                </div>
              </form>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* History Modal */}
      <AnimatePresence>
        {showHistoryModal && selectedInterview && (
          <>
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[100]"
              onClick={() => setShowHistoryModal(false)}
            />
            <motion.div 
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-full max-w-5xl bg-white rounded-2xl shadow-2xl z-[101] border border-border/50 flex flex-col max-h-[80vh]"
            >
              <div className="flex items-center justify-between p-6 border-b border-border/50 shrink-0">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-secondary rounded-lg">
                    <FileText className="w-5 h-5 text-foreground" />
                  </div>
                  <div>
                    <h3 className="text-xl font-bold font-heading text-foreground">Interview History</h3>
                    <p className="text-sm font-bold text-foreground mt-0.5">{selectedInterview.id} - {selectedInterview.name}</p>
                  </div>
                </div>
                <button 
                  onClick={() => setShowHistoryModal(false)}
                  className="p-2 rounded-xl hover:bg-secondary text-muted-foreground transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              
              <div className="p-6 overflow-y-auto flex-1 bg-secondary/10">
                <div className="bg-white rounded-xl border border-border/50 shadow-sm overflow-hidden">
                  {historyLoading ? (
                    <div className="p-10 flex items-center justify-center gap-2 text-muted-foreground">
                      <Loader2 className="w-5 h-5 animate-spin text-primary" />
                      <span className="text-sm font-medium">Loading interview history...</span>
                    </div>
                  ) : historyRows.length === 0 ? (
                    <div className="p-10 text-center text-sm text-muted-foreground">
                      No status updates logged yet for this interview.
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm text-left">
                        <thead className="text-xs text-muted-foreground bg-secondary/50 border-b border-border/50">
                          <tr>
                            <th className="px-6 py-4 font-bold tracking-widest whitespace-nowrap">Actor</th>
                            <th className="px-4 py-4 font-bold tracking-widest whitespace-nowrap w-24">Status</th>
                            <th className="px-4 py-4 font-bold tracking-widest whitespace-nowrap w-24">Follow up Dt</th>
                            <th className="px-6 py-4 font-bold tracking-widest">Comments</th>
                            <th className="px-4 py-4 font-bold tracking-widest whitespace-nowrap w-24">Created Date</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border/50">
                          {historyRows.map((item) => (
                            <tr key={item.id} className="hover:bg-primary/5 transition-colors">
                              <td className="px-6 py-4 font-medium text-foreground whitespace-nowrap">{item.actor_name}</td>
                              <td className="px-4 py-4 whitespace-nowrap">
                                <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold border ${getStatusBadgeClasses(item.status_label)}`}>
                                  {item.status_label}
                                </span>
                              </td>
                              <td className="px-4 py-4 text-muted-foreground whitespace-nowrap">{item.follow_up_date || "—"}</td>
                              <td className="px-6 py-4 text-muted-foreground whitespace-normal">
                                {item.notes}
                              </td>
                              <td className="px-4 py-4 text-muted-foreground whitespace-nowrap">{item.created_at.slice(0, 10)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      <MatchInterviewerPanel interview={matching} onClose={() => setMatching(null)} onAssigned={() => void loadInterviews()} />
    </div>
  );
}

