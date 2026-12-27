import { useEffect, useMemo, useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import { Search, Calendar as CalendarIcon, History, Edit, X, User, Star, Briefcase, Eye, Link as LinkIcon, FileSpreadsheet, Copy, Loader2, Sparkles, RotateCcw, AlertTriangle } from "lucide-react";
import { MoreMenu } from "../../components/MoreMenu";
import { SearchableSelect } from "../../components/SearchableSelect";
import { getStatusBadgeClasses } from "../../../lib/utils";
import { supabase, unwrapRel, type AuditHistoryRow } from "../../../lib/supabase";
import { appendAuditHistory, fetchAuditHistory, updateCandidateStatusInDb } from "../../lib/portalData";
import { AdminTriagePanel } from "../../components/SuperAdminAIComponents";

type ProfileInterviewRow = {
  id: string;
  scheduledAt: string;
  status: string;
  meetingLink: string;
  rating: number | null;
};

type ProfileItem = {
  id: string;
  name: string;
  designation: string;
  recruiter: string;
  companyId: string;
  companyName: string;
  skillId: string;
  interviewDate: string;
  rating: string;
  status: string;
  email: string;
  mobileNo: string;
  jobCode: string;
  createdDate: string;
  meetingUrl: string;
  recordingUrl: string;
  iaiRecruiter: string;
  interviews: ProfileInterviewRow[];
};

const STATUS_MAP: Record<string, string> = {
  active: "Active",
  in_process: "In Progress",
  hired: "Selected",
  rejected: "Rejected",
};

export default function SuperAdminAllProfiles() {
  const [data, setData] = useState<ProfileItem[]>([]);
  const [companies, setCompanies] = useState<{ label: string; value: string }[]>([]);
  const [skills, setSkills] = useState<{ label: string; value: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterCompany, setFilterCompany] = useState("");
  const [filterPrimary, setFilterPrimary] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [applied, setApplied] = useState({ company: "", skill: "", from: "", to: "" });
  const [search, setSearch] = useState("");
  const [actionError, setActionError] = useState("");
  const [booking, setBooking] = useState(false);

  // Modals state
  const [showUpdateStatusModal, setShowUpdateStatusModal] = useState(false);
  const [showScheduleModal, setShowScheduleModal] = useState(false);
  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [showViewModal, setShowViewModal] = useState(false);
  
  const [selectedProfile, setSelectedProfile] = useState<ProfileItem | null>(null);
  const [statusForm, setStatusForm] = useState({ status: "", followUpDate: "", comments: "" });
  const [scheduleDate, setScheduleDate] = useState(() => new Date(Date.now() + 86400000).toISOString().slice(0, 10));
  const [historyRows, setHistoryRows] = useState<AuditHistoryRow[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [triageOpen, setTriageOpen] = useState(false);
  const [triageProfile, setTriageProfile] = useState<ProfileItem | null>(null);

  const loadProfiles = async () => {
    if (!supabase) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const [candRes, compRes, skillRes] = await Promise.all([
      supabase
        .from("candidates")
        .select(`
          id,
          full_name,
          email,
          phone,
          status,
          job_code,
          recruiter_name,
          created_at,
          company:companies(id, name, account_manager:iai_users(full_name)),
          skill:skills(id, name),
          interviews(id, scheduled_at, status, rating, meeting_link, recording_url)
        `)
        .order("created_at", { ascending: false }),
      supabase.from("companies").select("id, name").order("name"),
      supabase.from("skills").select("id, name").order("name"),
    ]);

    if (!compRes.error && compRes.data) {
      setCompanies(compRes.data.map((c) => ({ label: c.name, value: c.id })));
    }
    if (!skillRes.error && skillRes.data) {
      setSkills(skillRes.data.map((s) => ({ label: s.name, value: s.id })));
    }
    if (!candRes.error && candRes.data) {
      const mapped: ProfileItem[] = candRes.data.map((row: any, idx: number) => {
        const comp = unwrapRel<any>(row.company);
        const mgr = unwrapRel<any>(comp?.account_manager);
        const skl = unwrapRel<any>(row.skill);
        const intvList: any[] = Array.isArray(row.interviews) ? row.interviews : row.interviews ? [row.interviews] : [];
        const latestIntv = intvList[0];
        return {
          id: row.id,
          name: row.full_name,
          designation: skl?.name ? `${skl.name} Engineer` : "Engineer",
          recruiter: row.recruiter_name || comp?.name || "Direct",
          companyId: comp?.id ?? "",
          companyName: comp?.name ?? "Direct",
          skillId: skl?.id ?? "",
          interviewDate: latestIntv?.scheduled_at ? latestIntv.scheduled_at.slice(0, 10) : "Pending",
          rating: latestIntv?.rating ? String(latestIntv.rating) : "—",
          status: STATUS_MAP[row.status] ?? row.status,
          email: row.email,
          mobileNo: row.phone ?? "—",
          jobCode: row.job_code || `JC-${1001 + (idx % 8)}`,
          createdDate: row.created_at ? row.created_at.slice(0, 10) : "",
          meetingUrl: latestIntv?.meeting_link ?? "",
          recordingUrl: latestIntv?.recording_url ?? "",
          iaiRecruiter: mgr?.full_name || "Unassigned",
          interviews: intvList.map((iv) => ({
            id: iv.id,
            scheduledAt: iv.scheduled_at ? iv.scheduled_at.slice(0, 10) : "Pending",
            status: iv.status || "scheduled",
            meetingLink: iv.meeting_link || "",
            rating: iv.rating ?? null,
          })),
        };
      });
      setData(mapped);
    }
    setLoading(false);
  };

  const openHistoryModal = async (item: ProfileItem) => {
    setSelectedProfile(item);
    setShowHistoryModal(true);
    setHistoryLoading(true);
    const rows = await fetchAuditHistory("candidate", item.id);
    setHistoryRows(rows);
    setHistoryLoading(false);
  };

  const handleSaveStatusUpdate = async () => {
    if (!selectedProfile || !statusForm.status) return;
    setActionError("");
    if (!(await updateCandidateStatusInDb(selectedProfile.id, statusForm.status))) {
      setActionError("The status was not saved. Please try again.");
      return;
    }
    await appendAuditHistory({
      entityType: "candidate",
      entityId: selectedProfile.id,
      statusLabel: statusForm.status,
      followUpDate: statusForm.followUpDate || null,
      notes: statusForm.comments.trim() || `Status changed to ${statusForm.status}.`,
      actorName: "SuperAdmin",
    });
    setShowUpdateStatusModal(false);
    await loadProfiles();
  };

  const handleCreateSchedule = async () => {
    if (!supabase || !selectedProfile || !scheduleDate) return;
    setActionError("");
    setBooking(true);
    const iso = new Date(`${scheduleDate}T10:00:00`).toISOString();
    const { data: inserted, error } = await supabase
      .from("interviews")
      .insert({
        candidate_id: selectedProfile.id,
        company_id: selectedProfile.companyId || null,
        skill_id: selectedProfile.skillId || null,
        scheduled_at: iso,
        status: "scheduled",
      })
      .select("id")
      .single();
    setBooking(false);
    if (error) {
      setActionError("The interview was not booked. Please try again.");
      return;
    }
    if (inserted) {
      await appendAuditHistory({
        entityType: "candidate",
        entityId: selectedProfile.id,
        statusLabel: "Interview Scheduled",
        followUpDate: scheduleDate,
        notes: `New interview scheduled for ${scheduleDate}.`,
        actorName: "SuperAdmin",
      });
      setShowScheduleModal(false);
      await loadProfiles();
    }
  };

  useEffect(() => {
    loadProfiles();
  }, []);

  const filteredData = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.filter((item) => {
      if (q && !item.name.toLowerCase().includes(q) && !item.email.toLowerCase().includes(q) && !item.jobCode.toLowerCase().includes(q)) return false;
      if (applied.company && item.companyId !== applied.company) return false;
      if (applied.skill && item.skillId !== applied.skill) return false;
      if (applied.from && item.createdDate < applied.from) return false;
      if (applied.to && item.createdDate > applied.to) return false;
      return true;
    });
  }, [data, applied, search]);

  const handleSearch = () => {
    setApplied({ company: filterCompany, skill: filterPrimary, from: dateFrom, to: dateTo });
  };
  // The list updates as soon as a filter changes.
  useEffect(() => {
    handleSearch();
  }, [filterCompany, filterPrimary, dateFrom, dateTo]); // eslint-disable-line react-hooks/exhaustive-deps


  const handleReset = () => {
    setFilterCompany("");
    setFilterPrimary("");
    setDateFrom("");
    setDateTo("");
    setSearch("");
    setApplied({ company: "", skill: "", from: "", to: "" });
  };

  const hasFilters = !!(filterCompany || filterPrimary || dateFrom || dateTo || search);

  const openDetails = (item: ProfileItem) => {
    setSelectedProfile(item);
    setShowViewModal(true);
  };
  const moreItems = (item: ProfileItem) => [
    { label: "Quick Summary", icon: Sparkles, onClick: () => { setTriageProfile(item); setTriageOpen(true); } },
    { label: "Schedule Interview", icon: CalendarIcon, onClick: () => { setSelectedProfile(item); setActionError(""); setShowScheduleModal(true); } },
    {
      label: "Update Status",
      icon: Edit,
      onClick: () => {
        setSelectedProfile(item);
        setStatusForm({ status: item.status, followUpDate: "", comments: "" });
        setActionError("");
        setShowUpdateStatusModal(true);
      },
    },
    { label: "Status History", icon: History, onClick: () => void openHistoryModal(item) },
  ];
  const rowButtons = (item: ProfileItem) => (
    <div className="flex items-center justify-end gap-2">
      <button
        type="button"
        onClick={() => openDetails(item)}
        className="min-h-7 py-1 px-3 text-xs inline-flex items-center gap-1.5 rounded-xl bg-primary text-white font-bold hover:bg-primary/90 transition-colors"
      >
        <Eye className="w-3.5 h-3.5" />
        Details
      </button>
      <MoreMenu small up={false} items={moreItems(item)} />
    </div>
  );
  const ratingText = (item: ProfileItem) =>
    item.rating !== "—" ? (
      <span className="inline-flex items-center gap-1 text-sm font-bold text-foreground whitespace-nowrap">
        <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
        {item.rating}
      </span>
    ) : (
      <span className="text-xs text-muted-foreground whitespace-nowrap">Not rated yet</span>
    );
  const statusChip = (item: ProfileItem) => (
    <span className={`inline-flex items-center px-2.5 py-1 rounded-md text-xs font-bold border whitespace-nowrap ${getStatusBadgeClasses(item.status)}`}>{item.status}</span>
  );

  const handleExportToExcel = () => {
    const csvHeader = "Name,Designation,Company,Interview Date,Rating,Status,Email\n";
    const csvRows = filteredData
      .map((r) => `"${r.name}","${r.designation}","${r.companyName}","${r.interviewDate}","${r.rating}","${r.status}","${r.email}"`)
      .join("\n");
    const blob = new Blob([csvHeader + csvRows], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "all-profiles.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6 relative w-full">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold font-heading text-foreground">All Profiles</h1>
          <p className="text-muted-foreground mt-1">Every candidate profile shared with client companies.</p>
        </div>
        <button
          type="button"
          onClick={handleExportToExcel}
          className="min-h-9 py-1.5 px-4 text-sm flex items-center justify-center gap-2 bg-brand text-white font-bold rounded-xl shadow-sm hover:bg-brand/90 transition-colors shrink-0"
        >
          <FileSpreadsheet className="w-4 h-4 shrink-0" />
          Export to Excel
        </button>
      </div>

      {/* Filters */}
      <div className="bg-white p-4 rounded-2xl shadow-sm border border-border/50 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-3 items-end">
        <div className="space-y-1 xl:col-span-1">
          <label htmlFor="ap-search" className="text-[11px] font-bold text-muted-foreground ml-1">Search</label>
          <div className="relative">
            <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              id="ap-search"
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Name or email"
              className="w-full h-[42px] pl-9 pr-3 bg-secondary/30 border border-border/60 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
            />
          </div>
        </div>
        <div className="space-y-1">
          <span className="text-[11px] font-bold text-muted-foreground ml-1">Company</span>
          <SearchableSelect options={[{ label: "All Companies", value: "" }, ...companies]} value={filterCompany} onChange={setFilterCompany} placeholder="All Companies" className="w-full h-[42px]" />
        </div>
        <div className="space-y-1">
          <span className="text-[11px] font-bold text-muted-foreground ml-1">Primary Skill</span>
          <SearchableSelect options={[{ label: "All Skills", value: "" }, ...skills]} value={filterPrimary} onChange={setFilterPrimary} placeholder="All Skills" className="w-full h-[42px]" />
        </div>
        <div className="space-y-1">
          <label htmlFor="ap-from" className="text-[11px] font-bold text-muted-foreground ml-1">Added From</label>
          <input id="ap-from" type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className="w-full h-[42px] px-3 bg-secondary/30 border border-border/60 rounded-xl text-sm" />
        </div>
        <div className="space-y-1">
          <label htmlFor="ap-to" className="text-[11px] font-bold text-muted-foreground ml-1">Added To</label>
          <input id="ap-to" type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className="w-full h-[42px] px-3 bg-secondary/30 border border-border/60 rounded-xl text-sm" />
        </div>
        {hasFilters && (
          <div className="sm:col-span-2 xl:col-span-5 flex justify-end">
            <button
              type="button"
              onClick={handleReset}
              className="min-h-9 py-1.5 px-4 text-sm inline-flex items-center justify-center gap-2 bg-white border border-slate-200 text-slate-900 font-bold rounded-xl hover:bg-slate-50 transition-colors shrink-0"
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
              Clear Filters
            </button>
          </div>
        )}
      </div>

      <div className="bg-white rounded-2xl border border-border/50 shadow-sm">
        {loading ? (
          <div className="px-6 py-12 flex items-center justify-center gap-2 text-muted-foreground">
            <Loader2 className="w-5 h-5 animate-spin text-primary" />
            <span>Loading profiles...</span>
          </div>
        ) : filteredData.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="font-semibold text-foreground">No profiles here</p>
            <p className="text-sm text-muted-foreground mt-1">{hasFilters ? "Try clearing the filters." : "Profiles appear here once they are added."}</p>
            {hasFilters && (
              <button
                type="button"
                onClick={handleReset}
                className="mt-4 min-h-9 py-1.5 px-4 text-sm inline-flex items-center gap-2 rounded-xl bg-white border border-border text-foreground font-semibold hover:bg-secondary/60"
              >
                <RotateCcw className="w-4 h-4" />
                Clear Filters
              </button>
            )}
          </div>
        ) : (
          <>
            <ul aria-label="Profiles" className="lg:hidden divide-y divide-border/50">
              {filteredData.map((item) => (
                <li key={item.id} className="p-4 space-y-2">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-bold text-foreground truncate">{item.name}</p>
                      <p className="text-xs text-muted-foreground">{item.designation} • {item.companyName}</p>
                    </div>
                    {statusChip(item)}
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-xs text-muted-foreground">Interview: {item.interviewDate === "Pending" ? "Not booked" : item.interviewDate}</span>
                    {ratingText(item)}
                  </div>
                  <div className="pt-1">{rowButtons(item)}</div>
                </li>
              ))}
            </ul>
            <table className="hidden lg:table w-full text-sm text-left">
              <thead className="text-xs text-muted-foreground bg-secondary/50 border-b border-border/50">
                <tr>
                  <th className="px-5 py-4 font-bold">Name</th>
                  <th className="px-5 py-4 font-bold">Company and Job</th>
                  <th className="px-5 py-4 font-bold">Recruiter</th>
                  <th className="px-5 py-4 font-bold">Interview</th>
                  <th className="px-5 py-4 font-bold">Rating</th>
                  <th className="px-5 py-4 font-bold">Status</th>
                  <th className="px-5 py-4 font-bold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {filteredData.map((item) => (
                  <tr key={item.id} className="hover:bg-primary/5 transition-colors">
                    <td className="px-5 py-4">
                      <p className="font-bold text-foreground">{item.name}</p>
                      <p className="text-xs text-muted-foreground">{item.designation}</p>
                    </td>
                    <td className="px-5 py-4">
                      <p className="text-foreground">{item.companyName}</p>
                      <p className="text-xs text-muted-foreground">{item.jobCode}</p>
                    </td>
                    <td className="px-5 py-4 text-foreground">{item.recruiter}</td>
                    <td className="px-5 py-4 text-foreground whitespace-nowrap">{item.interviewDate === "Pending" ? <span className="text-xs text-muted-foreground">Not booked</span> : item.interviewDate}</td>
                    <td className="px-5 py-4">{ratingText(item)}</td>
                    <td className="px-5 py-4">{statusChip(item)}</td>
                    <td className="px-5 py-4">{rowButtons(item)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
      </div>

      {/* Update Status Modal */}
      <AnimatePresence>
        {showUpdateStatusModal && selectedProfile && (
          <>
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[100]" onClick={() => setShowUpdateStatusModal(false)} />
            <motion.div initial={{ x: "100%" }} animate={{ x: 0 }} exit={{ x: "100%" }} transition={{ type: "tween", duration: 0.25 }} className="side-panel fixed right-0 top-0 bottom-0 w-full sm:w-[480px] bg-white shadow-2xl z-[101] border-l border-border/50 flex flex-col overflow-y-auto">
              <div className="flex items-center justify-between p-6 border-b border-border/50 shrink-0">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-blue-500/10 rounded-lg">
                    <Edit className="w-5 h-5 text-blue-600" />
                  </div>
                  <div>
                    <h3 className="text-xl font-bold font-heading text-foreground">Update Status</h3>
                    <p className="text-sm font-bold text-foreground mt-0.5">{selectedProfile.name} • {selectedProfile.designation}</p>
                  </div>
                </div>
                <button onClick={() => setShowUpdateStatusModal(false)} className="w-9 h-9 inline-flex items-center justify-center rounded-xl hover:bg-secondary text-muted-foreground transition-colors" aria-label="Close"><X className="w-5 h-5" /></button>
              </div>
              <div className="p-6 space-y-4">
                <div className="space-y-2">
                  <span className="text-sm font-semibold text-foreground">Status</span>
                  <SearchableSelect
                    options={[
                      { label: "Active", value: "Active" },
                      { label: "In Progress", value: "In Progress" },
                      { label: "Selected", value: "Selected" },
                      { label: "Rejected", value: "Rejected" },
                    ]}
                    value={statusForm.status}
                    onChange={(val) => setStatusForm((prev) => ({ ...prev, status: val }))}
                    placeholder="Select Status"
                    className="w-full h-[42px]"
                  />
                </div>
                <div className="space-y-2">
                  <label htmlFor="ap-fu" className="text-sm font-semibold text-foreground">Next Follow-Up Date</label>
                  <input
                    id="ap-fu"
                    type="date"
                    value={statusForm.followUpDate}
                    onChange={(e) => setStatusForm((prev) => ({ ...prev, followUpDate: e.target.value }))}
                    className="w-full px-4 py-3 bg-secondary/30 border border-border/50 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all h-[42px]"
                  />
                </div>
                <div className="space-y-2">
                  <label htmlFor="ap-notes" className="text-sm font-semibold text-foreground">Comments</label>
                  <textarea
                    id="ap-notes"
                    rows={3}
                    value={statusForm.comments}
                    onChange={(e) => setStatusForm((prev) => ({ ...prev, comments: e.target.value }))}
                    className="w-full px-4 py-3 bg-secondary/30 border border-border/50 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all resize-none"
                    placeholder="Add comments..."
                  />
                </div>
                {actionError && (
                  <div role="alert" className="flex items-center gap-2 p-3 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    {actionError}
                  </div>
                )}
              </div>
              <div className="bg-white px-6 py-4 flex justify-end gap-3 border-t border-border/50 shrink-0">
                <button type="button" onClick={() => setShowUpdateStatusModal(false)} className="min-h-9 py-1.5 px-4 text-sm font-bold text-foreground bg-white border border-border hover:bg-secondary rounded-xl transition-colors">Cancel</button>
                <button type="button" onClick={() => void handleSaveStatusUpdate()} className="min-h-9 py-1.5 px-4 text-sm font-bold text-white bg-primary hover:bg-primary/90 rounded-xl shadow-sm transition-colors">Save Status</button>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Schedule Interview Modal */}
      <AnimatePresence>
        {showScheduleModal && selectedProfile && (
          <>
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[100]" onClick={() => setShowScheduleModal(false)} />
            <motion.div initial={{ x: "100%" }} animate={{ x: 0 }} exit={{ x: "100%" }} transition={{ type: "tween", duration: 0.25 }} className="side-panel fixed right-0 top-0 bottom-0 w-full sm:w-[720px] bg-white shadow-2xl z-[101] border-l border-border/50 flex flex-col overflow-y-auto">
              <div className="flex items-center justify-between p-6 border-b border-border/50 shrink-0">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-green-500/10 rounded-lg"><CalendarIcon className="w-5 h-5 text-green-600" /></div>
                  <div>
                    <h3 className="text-xl font-bold font-heading text-foreground">Schedule Interview</h3>
                    <p className="text-sm font-bold text-foreground mt-0.5">{selectedProfile.name} • {selectedProfile.designation}</p>
                  </div>
                </div>
                <button onClick={() => setShowScheduleModal(false)} className="w-9 h-9 inline-flex items-center justify-center rounded-xl hover:bg-secondary text-muted-foreground transition-colors" aria-label="Close"><X className="w-5 h-5" /></button>
              </div>
              <div className="p-6 overflow-y-auto space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-end gap-3 bg-secondary/20 p-4 rounded-xl border border-border/50">
                  <div className="flex-1 space-y-1">
                    <label htmlFor="ap-book" className="text-xs font-bold text-muted-foreground">New Interview Date</label>
                    <input
                      id="ap-book"
                      type="date"
                      value={scheduleDate}
                      onChange={(e) => setScheduleDate(e.target.value)}
                      className="w-full px-3 h-10 bg-white border border-border/50 rounded-xl text-sm"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleCreateSchedule()}
                    disabled={booking}
                    className="min-h-9 py-1.5 px-4 text-sm rounded-xl bg-green-600 hover:bg-green-700 text-white font-bold shrink-0 inline-flex items-center gap-2 disabled:opacity-60"
                  >
                    {booking && <Loader2 className="w-4 h-4 animate-spin" />}
                    Book Interview
                  </button>
                </div>
                {actionError && (
                  <div role="alert" className="flex items-center gap-2 p-3 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    {actionError}
                  </div>
                )}


                <table className="w-full text-sm text-left whitespace-nowrap border border-border/50 rounded-xl overflow-hidden">
                  <thead className="text-xs text-muted-foreground bg-secondary/50 border-b border-border/50">
                    <tr>
                      <th className="px-4 py-3 font-bold">Round</th>
                      <th className="px-4 py-3 font-bold">Interview Date</th>
                      <th className="px-4 py-3 font-bold">Meeting Link</th>
                      <th className="px-4 py-3 font-bold">Rating</th>
                      <th className="px-4 py-3 font-bold text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/50">
                    {selectedProfile.interviews.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="px-4 py-6 text-center text-muted-foreground">
                          No interviews booked yet for this candidate. Use the form above to schedule one.
                        </td>
                      </tr>
                    ) : (
                      selectedProfile.interviews.map((iv, idx) => (
                        <tr key={iv.id}>
                          <td className="px-4 py-3 font-medium text-foreground">Round {idx + 1}</td>
                          <td className="px-4 py-3 text-muted-foreground">{iv.scheduledAt}</td>
                          <td className="px-4 py-3">
                            {iv.meetingLink ? (
                              <a href={iv.meetingLink} target="_blank" rel="noreferrer" className="text-blue-600 hover:underline inline-flex items-center gap-1">
                                <LinkIcon className="w-3 h-3" /> Join Meet
                              </a>
                            ) : (
                              <span className="text-xs text-muted-foreground">Pending link</span>
                            )}
                          </td>
                          <td className="px-4 py-3 font-bold">{iv.rating ?? "—"}</td>
                          <td className="px-4 py-3 text-right capitalize font-semibold text-foreground">{iv.status}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* View History Modal */}
      <AnimatePresence>
        {showHistoryModal && selectedProfile && (
          <>
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[100]" onClick={() => setShowHistoryModal(false)} />
            <motion.div initial={{ x: "100%" }} animate={{ x: 0 }} exit={{ x: "100%" }} transition={{ type: "tween", duration: 0.25 }} className="side-panel fixed right-0 top-0 bottom-0 w-full sm:w-[720px] bg-white shadow-2xl z-[101] border-l border-border/50 flex flex-col overflow-y-auto">
              <div className="flex items-center justify-between p-6 border-b border-border/50 shrink-0">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-purple-500/10 rounded-lg"><History className="w-5 h-5 text-purple-600" /></div>
                  <div>
                    <h3 className="text-xl font-bold font-heading text-foreground">History</h3>
                    <p className="text-sm font-bold text-foreground mt-0.5">{selectedProfile.name} • {selectedProfile.designation}</p>
                  </div>
                </div>
                <button onClick={() => setShowHistoryModal(false)} className="w-9 h-9 inline-flex items-center justify-center rounded-xl hover:bg-secondary text-muted-foreground transition-colors" aria-label="Close"><X className="w-5 h-5" /></button>
              </div>
              <div className="p-6 overflow-y-auto">
                {historyLoading ? (
                  <div className="py-10 flex items-center justify-center gap-2 text-muted-foreground">
                    <Loader2 className="w-5 h-5 animate-spin text-primary" /> Loading history...
                  </div>
                ) : historyRows.length === 0 ? (
                  <div className="py-10 text-center text-sm text-muted-foreground">
                    No changes recorded yet for this candidate.
                  </div>
                ) : (
                  <table className="w-full text-sm text-left whitespace-nowrap border border-border/50 rounded-xl overflow-hidden">
                    <thead className="text-xs text-muted-foreground bg-secondary/50 border-b border-border/50">
                      <tr>
                        <th className="px-4 py-3 font-bold">Changed By</th>
                        <th className="px-4 py-3 font-bold">Status</th>
                        <th className="px-4 py-3 font-bold">Follow-Up Date</th>
                        <th className="px-4 py-3 font-bold">Comments</th>
                        <th className="px-4 py-3 font-bold">Date</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/50">
                      {historyRows.map((h) => (
                        <tr key={h.id}>
                          <td className="px-4 py-3 font-medium text-foreground">{h.actor_name}</td>
                          <td className="px-4 py-3">
                            <span className={`inline-flex items-center px-2 py-1 rounded-md text-[10px] font-bold border ${getStatusBadgeClasses(h.status_label)}`}>
                              {h.status_label}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-muted-foreground">{h.follow_up_date || "—"}</td>
                          <td className="px-4 py-3 text-muted-foreground whitespace-normal">{h.notes}</td>
                          <td className="px-4 py-3 text-muted-foreground">{h.created_at.slice(0, 10)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* View Profile Details Modal */}
      <AnimatePresence>
        {showViewModal && selectedProfile && (
          <>
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[100]" onClick={() => setShowViewModal(false)} />
            <motion.div initial={{ x: "100%" }} animate={{ x: 0 }} exit={{ x: "100%" }} transition={{ type: "tween", duration: 0.25 }} className="side-panel fixed right-0 top-0 bottom-0 w-full sm:w-[720px] bg-white shadow-2xl z-[101] border-l border-border/50 flex flex-col overflow-y-auto">
              <div className="flex items-center justify-between p-6 border-b border-border/50 shrink-0">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-orange-500/10 rounded-lg"><Eye className="w-5 h-5 text-orange-600" /></div>
                  <div>
                    <h3 className="text-xl font-bold font-heading text-foreground">Profile Details</h3>
                    <p className="text-sm font-bold text-foreground mt-0.5">{selectedProfile.name}</p>
                  </div>
                </div>
                <button onClick={() => setShowViewModal(false)} className="w-9 h-9 inline-flex items-center justify-center rounded-xl hover:bg-secondary text-muted-foreground transition-colors" aria-label="Close"><X className="w-5 h-5" /></button>
              </div>
              <div className="p-6 overflow-y-auto space-y-8">
                
                <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-6">
                  
                  {/* Basic Info */}
                  <div className="space-y-4">
                    <h4 className="text-xs font-bold text-muted-foreground border-b border-border/50 pb-2">Basic Info</h4>
                    <div className="grid grid-cols-2 gap-4 text-sm">
                      <div>
                        <p className="text-muted-foreground text-xs font-bold mb-1">Name</p>
                        <p className="font-semibold text-foreground">{selectedProfile.name}</p>
                      </div>
                      <div>
                        <p className="text-muted-foreground text-xs font-bold mb-1">Email ID</p>
                        <p className="font-semibold text-foreground truncate" title={selectedProfile.email}>{selectedProfile.email}</p>
                      </div>
                      <div>
                        <p className="text-muted-foreground text-xs font-bold mb-1">Mobile No</p>
                        <div 
                          className="font-semibold text-foreground flex items-center gap-2 group/copy cursor-pointer w-fit"
                          onClick={() => navigator.clipboard.writeText(selectedProfile.mobileNo)}
                          title="Copy to clipboard"
                        >
                          <span className="group-hover/copy:text-primary transition-colors">{selectedProfile.mobileNo}</span>
                          <Copy className="w-3.5 h-3.5 opacity-0 group-hover/copy:opacity-100 transition-opacity text-muted-foreground group-hover/copy:text-primary" />
                        </div>
                      </div>
                      <div>
                        <p className="text-muted-foreground text-xs font-bold mb-1">Created Date</p>
                        <p className="font-semibold text-foreground">{selectedProfile.createdDate}</p>
                      </div>
                    </div>
                  </div>

                  {/* Job Details */}
                  <div className="space-y-4">
                    <h4 className="text-xs font-bold text-muted-foreground border-b border-border/50 pb-2">Job Details</h4>
                    <div className="grid grid-cols-2 gap-4 text-sm">
                      <div>
                        <p className="text-muted-foreground text-xs font-bold mb-1">Designation</p>
                        <p className="font-semibold text-foreground">{selectedProfile.designation}</p>
                      </div>
                      <div>
                        <p className="text-muted-foreground text-xs font-bold mb-1">Job Code</p>
                        <p className="font-semibold text-foreground">{selectedProfile.jobCode}</p>
                      </div>
                      <div>
                        <p className="text-muted-foreground text-xs font-bold mb-1">Recruiter</p>
                        <p className="font-semibold text-foreground">{selectedProfile.recruiter}</p>
                      </div>
                      <div>
                        <p className="text-muted-foreground text-xs font-bold mb-1">IaI Account Manager</p>
                        <p className="font-semibold text-foreground">{selectedProfile.iaiRecruiter}</p>
                      </div>
                    </div>
                  </div>

                  {/* Interview Info */}
                  <div className="space-y-4 md:col-span-2">
                    <h4 className="text-xs font-bold text-muted-foreground border-b border-border/50 pb-2">Interview Details</h4>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
                      <div>
                        <p className="text-muted-foreground text-xs font-bold mb-1">Interview Date</p>
                        <p className="font-semibold text-foreground">{selectedProfile.interviewDate}</p>
                      </div>
                      <div>
                        <p className="text-muted-foreground text-xs font-bold mb-1">Rating</p>
                        <div className="flex items-center text-orange-500">
                           <Star className="w-3.5 h-3.5 fill-current" />
                           <span className="font-bold ml-1">{selectedProfile.rating}</span>
                        </div>
                      </div>
                      <div>
                        <p className="text-muted-foreground text-xs font-bold mb-1">Status</p>
                        <span className={`inline-flex items-center px-2 py-0.5 rounded-md text-xs font-bold border ${getStatusBadgeClasses(selectedProfile.status)}`}>
                          {selectedProfile.status}
                        </span>
                      </div>
                    </div>
                    
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4 text-sm">
                      <div>
                        <p className="text-muted-foreground text-xs font-bold mb-1">Meeting URL</p>
                        {selectedProfile.meetingUrl ? (
                          <a href={selectedProfile.meetingUrl} target="_blank" rel="noreferrer" className="font-semibold text-blue-600 hover:underline flex items-center gap-1 truncate" title={selectedProfile.meetingUrl}>
                            <LinkIcon className="w-3 h-3" />
                            {selectedProfile.meetingUrl}
                          </a>
                        ) : (
                          <span className="text-xs text-muted-foreground">Not linked</span>
                        )}
                      </div>
                      <div>
                        <p className="text-muted-foreground text-xs font-bold mb-1">Recording URL</p>
                        {selectedProfile.recordingUrl ? (
                          <a href={selectedProfile.recordingUrl} target="_blank" rel="noreferrer" className="font-semibold text-blue-600 hover:underline flex items-center gap-1 truncate" title={selectedProfile.recordingUrl}>
                            <LinkIcon className="w-3 h-3" />
                            {selectedProfile.recordingUrl}
                          </a>
                        ) : (
                          <span className="text-xs text-muted-foreground">Not recorded</span>
                        )}
                      </div>
                    </div>
                  </div>

                </div>

              </div>
              <div className="bg-white px-6 py-4 flex justify-end gap-3 border-t border-border/50 shrink-0">
                <button type="button" onClick={() => setShowViewModal(false)} className="min-h-9 py-1.5 px-4 text-sm font-bold text-foreground bg-white border border-border hover:bg-secondary rounded-xl transition-colors">Close</button>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      <AdminTriagePanel
        open={triageOpen}
        onOpenChange={setTriageOpen}
        title="Candidate summary"
        mode="candidate_pipeline_brief"
        subject={
          triageProfile
            ? {
                name: triageProfile.name,
                designation: triageProfile.designation,
                company: triageProfile.companyName,
                rating: triageProfile.rating,
                status: triageProfile.status,
                interviewsCount: triageProfile.interviews.length,
              }
            : null
        }
        subjectLabel={triageProfile ? `${triageProfile.name} (${triageProfile.companyName})` : ""}
      />
    </div>
  );
}

