import { useEffect, useMemo, useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import { Search, Calendar as CalendarIcon, History, Edit, X, User, Star, Briefcase, Eye, Link as LinkIcon, FileSpreadsheet, Copy, Loader2, Sparkles } from "lucide-react";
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
    if (!(await updateCandidateStatusInDb(selectedProfile.id, statusForm.status))) return;
    await appendAuditHistory({
      entityType: "candidate",
      entityId: selectedProfile.id,
      statusLabel: statusForm.status,
      followUpDate: statusForm.followUpDate || null,
      notes: statusForm.comments.trim() || `Pipeline status changed to ${statusForm.status}.`,
      actorName: "SuperAdmin",
    });
    setShowUpdateStatusModal(false);
    await loadProfiles();
  };

  const handleCreateSchedule = async () => {
    if (!supabase || !selectedProfile || !scheduleDate) return;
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
    if (error) return;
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
    return data.filter((item) => {
      if (applied.company && item.companyId !== applied.company) return false;
      if (applied.skill && item.skillId !== applied.skill) return false;
      if (applied.from && item.createdDate < applied.from) return false;
      if (applied.to && item.createdDate > applied.to) return false;
      return true;
    });
  }, [data, applied]);

  const handleSearch = () => {
    setApplied({ company: filterCompany, skill: filterPrimary, from: dateFrom, to: dateTo });
  };

  const handleReset = () => {
    setFilterCompany("");
    setFilterPrimary("");
    setDateFrom("");
    setDateTo("");
    setApplied({ company: "", skill: "", from: "", to: "" });
  };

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
    <div className="space-y-6 relative">
      <div>
        <h2 className="text-3xl font-bold font-heading text-foreground tracking-tight">All Profiles</h2>
        <p className="text-muted-foreground mt-1">View and manage all company candidate profiles.</p>
      </div>

      {/* Unified Action Toolbar */}
      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-white p-3 px-4 rounded-2xl shadow-sm border border-border/50 flex flex-col xl:flex-row items-center justify-between gap-3 relative z-10"
      >
        <div className="flex flex-wrap lg:flex-nowrap items-center gap-2 w-full xl:w-auto">
          <SearchableSelect
            options={companies}
            value={filterCompany}
            onChange={(val) => setFilterCompany(val)}
            placeholder="Company"
            className="w-full lg:w-[220px] h-[42px]"
          />
          
          <div className="flex items-center h-[42px] bg-white border border-border/50 rounded-xl overflow-hidden focus-within:ring-2 focus-within:ring-primary/20 transition-all shadow-sm">
             <input type="date" value={dateFrom} onChange={e => setDateFrom(e.target.value)} className="px-3 h-full text-sm outline-none text-foreground bg-transparent w-[120px]" />
             <div className="px-2 text-xs font-bold text-muted-foreground uppercase bg-secondary/30 h-full flex items-center border-x border-border/50">to</div>
             <input type="date" value={dateTo} onChange={e => setDateTo(e.target.value)} className="px-3 h-full text-sm outline-none text-foreground bg-transparent w-[120px]" />
          </div>

          <SearchableSelect
            options={skills}
            value={filterPrimary}
            onChange={(val) => setFilterPrimary(val)}
            placeholder="Primary Skills"
            className="w-full lg:w-[180px] h-[42px]"
          />

          <div className="flex items-center gap-2 w-full lg:w-auto">
            <button 
              onClick={handleSearch}
              className="flex-1 lg:flex-none flex items-center justify-center gap-2 h-[42px] px-5 bg-primary text-white text-sm font-bold rounded-xl shadow-sm hover:bg-primary/90 transition-all"
            >
              <Search className="w-4 h-4" />
              Search
            </button>
            <button 
              onClick={handleReset}
              className="h-[42px] px-4 bg-secondary/50 text-muted-foreground hover:text-foreground text-sm font-bold rounded-xl hover:bg-secondary transition-all shrink-0"
            >
              Reset
            </button>
          </div>
        </div>

        <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 w-full xl:w-auto justify-end border-t xl:border-t-0 xl:border-l border-border/50 pt-3 xl:pt-0 xl:pl-3">
          <button 
            onClick={handleExportToExcel}
            className="flex-1 sm:flex-none flex items-center justify-center gap-2 h-[42px] px-5 bg-[#00A94B] text-white text-sm font-bold rounded-xl shadow-sm hover:bg-[#00A94B]/90 transition-all shrink-0"
          >
            <FileSpreadsheet className="w-4 h-4 shrink-0" />
            Export to Excel
          </button>
        </div>
      </motion.div>

      {/* Main Grid */}
      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.1 }}
        className="bg-white rounded-2xl border border-border/50 shadow-sm overflow-hidden"
      >
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left whitespace-nowrap">
            <thead className="text-xs text-muted-foreground uppercase bg-secondary/50 border-b border-border/50">
              <tr>
                <th className="px-6 py-4 font-bold">Name</th>
                <th className="px-6 py-4 font-bold">Designation</th>
                <th className="px-6 py-4 font-bold">Recruiter</th>
                <th className="px-6 py-4 font-bold">Interview Date</th>
                <th className="px-6 py-4 font-bold">Rating</th>
                <th className="px-6 py-4 font-bold">Status</th>
                <th className="px-6 py-4 font-bold text-center">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/50">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-6 py-12 text-center text-muted-foreground">
                    <div className="flex items-center justify-center gap-2">
                      <Loader2 className="w-5 h-5 animate-spin text-primary" />
                      <span>Loading profiles from Supabase...</span>
                    </div>
                  </td>
                </tr>
              ) : filteredData.map((item) => (
                <tr key={item.id} className="hover:bg-primary/5 transition-colors group">
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center text-primary font-bold">
                        {item.name.charAt(0)}
                      </div>
                      <div className="font-bold text-foreground">{item.name}</div>
                    </div>
                  </td>
                  <td className="px-6 py-4 text-muted-foreground">{item.designation}</td>
                  <td className="px-6 py-4 text-muted-foreground">{item.recruiter}</td>
                  <td className="px-6 py-4 text-foreground font-medium">{item.interviewDate}</td>
                  <td className="px-6 py-4">
                    <div className="flex items-center text-orange-500">
                      <Star className="w-4 h-4 fill-current" />
                      <span className="font-bold ml-1 text-sm">{item.rating}</span>
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    <span className={`inline-flex items-center px-2.5 py-1 rounded-md text-xs font-bold border ${getStatusBadgeClasses(item.status)}`}>
                      {item.status}
                    </span>
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex items-center justify-center gap-2">
                      <button
                        type="button"
                        onClick={() => { setTriageProfile(item); setTriageOpen(true); }}
                        className="p-1.5 rounded-lg bg-blue-50 text-[#0085F7] hover:bg-[#0085F7] hover:text-white transition-colors"
                        title="AI Candidate Summary"
                      >
                        <Sparkles className="w-4 h-4" />
                      </button>
                      <button 
                        onClick={() => { setSelectedProfile(item); setShowViewModal(true); }}
                        className="p-1.5 rounded-lg bg-orange-500/10 text-orange-600 hover:bg-orange-500 hover:text-white transition-colors"
                        title="View Profile"
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                      <button 
                        onClick={() => { setSelectedProfile(item); setShowScheduleModal(true); }}
                        className="p-1.5 rounded-lg bg-green-500/10 text-green-600 hover:bg-green-500 hover:text-white transition-colors"
                        title="Schedule Interview"
                      >
                        <CalendarIcon className="w-4 h-4" />
                      </button>
                      <button 
                        onClick={() => {
                          setSelectedProfile(item);
                          setStatusForm({ status: item.status, followUpDate: "", comments: "" });
                          setShowUpdateStatusModal(true);
                        }}
                        className="p-1.5 rounded-lg bg-blue-500/10 text-blue-600 hover:bg-blue-500 hover:text-white transition-colors"
                        title="Update Status"
                      >
                        <Edit className="w-4 h-4" />
                      </button>
                      <button 
                        onClick={() => void openHistoryModal(item)}
                        className="p-1.5 rounded-lg bg-purple-500/10 text-purple-600 hover:bg-purple-500 hover:text-white transition-colors"
                        title="View History"
                      >
                        <History className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {!loading && filteredData.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-6 py-8 text-center text-muted-foreground">
                    No profiles found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </motion.div>

      {/* Update Status Modal */}
      <AnimatePresence>
        {showUpdateStatusModal && selectedProfile && (
          <>
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[100]" onClick={() => setShowUpdateStatusModal(false)} />
            <motion.div initial={{ opacity: 0, scale: 0.95, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95, y: 20 }} className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-full max-w-md bg-white rounded-2xl shadow-2xl z-[101] border border-border/50 flex flex-col">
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
                <button onClick={() => setShowUpdateStatusModal(false)} className="p-2 rounded-xl hover:bg-secondary text-muted-foreground transition-colors"><X className="w-5 h-5" /></button>
              </div>
              <div className="p-6 space-y-4">
                <div className="space-y-2">
                  <label className="text-sm font-semibold text-foreground">Status</label>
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
                  <label className="text-sm font-semibold text-foreground">Next Followup Date</label>
                  <input
                    type="date"
                    value={statusForm.followUpDate}
                    onChange={(e) => setStatusForm((prev) => ({ ...prev, followUpDate: e.target.value }))}
                    className="w-full px-4 py-3 bg-secondary/30 border border-border/50 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all h-[42px]"
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-semibold text-foreground">Comments</label>
                  <textarea
                    rows={3}
                    value={statusForm.comments}
                    onChange={(e) => setStatusForm((prev) => ({ ...prev, comments: e.target.value }))}
                    className="w-full px-4 py-3 bg-secondary/30 border border-border/50 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all resize-none"
                    placeholder="Add comments..."
                  />
                </div>
              </div>
              <div className="bg-secondary/50 px-6 py-4 flex justify-end gap-3 border-t border-border/50 shrink-0 rounded-b-2xl">
                <button onClick={() => setShowUpdateStatusModal(false)} className="px-4 py-2 text-sm font-bold text-muted-foreground hover:text-foreground hover:bg-black/5 rounded-xl transition-colors">Cancel</button>
                <button type="button" onClick={() => void handleSaveStatusUpdate()} className="px-6 py-2 text-sm font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-xl shadow-sm transition-colors">Update</button>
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
            <motion.div initial={{ opacity: 0, scale: 0.95, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95, y: 20 }} className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-full max-w-4xl bg-white rounded-2xl shadow-2xl z-[101] border border-border/50 max-h-[90vh] flex flex-col">
              <div className="flex items-center justify-between p-6 border-b border-border/50 shrink-0">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-green-500/10 rounded-lg"><CalendarIcon className="w-5 h-5 text-green-600" /></div>
                  <div>
                    <h3 className="text-xl font-bold font-heading text-foreground">Schedule Interview</h3>
                    <p className="text-sm font-bold text-foreground mt-0.5">{selectedProfile.name} • {selectedProfile.designation}</p>
                  </div>
                </div>
                <button onClick={() => setShowScheduleModal(false)} className="p-2 rounded-xl hover:bg-secondary text-muted-foreground transition-colors"><X className="w-5 h-5" /></button>
              </div>
              <div className="p-6 overflow-y-auto space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-end gap-3 bg-secondary/20 p-4 rounded-xl border border-border/50">
                  <div className="flex-1 space-y-1">
                    <label className="text-xs font-bold text-muted-foreground uppercase">New Interview Date</label>
                    <input
                      type="date"
                      value={scheduleDate}
                      onChange={(e) => setScheduleDate(e.target.value)}
                      className="w-full px-3 h-10 bg-white border border-border/50 rounded-xl text-sm"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleCreateSchedule()}
                    className="h-10 px-5 rounded-xl bg-green-600 hover:bg-green-700 text-white text-xs font-bold shrink-0"
                  >
                    + Book Interview Round
                  </button>
                </div>

                <table className="w-full text-sm text-left whitespace-nowrap border border-border/50 rounded-xl overflow-hidden">
                  <thead className="text-xs text-muted-foreground uppercase bg-secondary/50 border-b border-border/50">
                    <tr>
                      <th className="px-4 py-3 font-bold">Interview Round</th>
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
            <motion.div initial={{ opacity: 0, scale: 0.95, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95, y: 20 }} className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-full max-w-3xl bg-white rounded-2xl shadow-2xl z-[101] border border-border/50 max-h-[90vh] flex flex-col">
              <div className="flex items-center justify-between p-6 border-b border-border/50 shrink-0">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-purple-500/10 rounded-lg"><History className="w-5 h-5 text-purple-600" /></div>
                  <div>
                    <h3 className="text-xl font-bold font-heading text-foreground">History</h3>
                    <p className="text-sm font-bold text-foreground mt-0.5">{selectedProfile.name} • {selectedProfile.designation}</p>
                  </div>
                </div>
                <button onClick={() => setShowHistoryModal(false)} className="p-2 rounded-xl hover:bg-secondary text-muted-foreground transition-colors"><X className="w-5 h-5" /></button>
              </div>
              <div className="p-6 overflow-y-auto">
                {historyLoading ? (
                  <div className="py-10 flex items-center justify-center gap-2 text-muted-foreground">
                    <Loader2 className="w-5 h-5 animate-spin text-primary" /> Loading history...
                  </div>
                ) : historyRows.length === 0 ? (
                  <div className="py-10 text-center text-sm text-muted-foreground">
                    No timeline updates logged yet for this candidate.
                  </div>
                ) : (
                  <table className="w-full text-sm text-left whitespace-nowrap border border-border/50 rounded-xl overflow-hidden">
                    <thead className="text-xs text-muted-foreground uppercase bg-secondary/50 border-b border-border/50">
                      <tr>
                        <th className="px-4 py-3 font-bold">Actor</th>
                        <th className="px-4 py-3 font-bold">Status</th>
                        <th className="px-4 py-3 font-bold">Follow Up Dt</th>
                        <th className="px-4 py-3 font-bold">Comments</th>
                        <th className="px-4 py-3 font-bold">Created Date</th>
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
            <motion.div initial={{ opacity: 0, scale: 0.95, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95, y: 20 }} className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-full max-w-3xl bg-white rounded-2xl shadow-2xl z-[101] border border-border/50 max-h-[90vh] flex flex-col">
              <div className="flex items-center justify-between p-6 border-b border-border/50 shrink-0">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-orange-500/10 rounded-lg"><Eye className="w-5 h-5 text-orange-600" /></div>
                  <div>
                    <h3 className="text-xl font-bold font-heading text-foreground">Profile Details</h3>
                    <p className="text-sm font-bold text-foreground mt-0.5">{selectedProfile.name}</p>
                  </div>
                </div>
                <button onClick={() => setShowViewModal(false)} className="p-2 rounded-xl hover:bg-secondary text-muted-foreground transition-colors"><X className="w-5 h-5" /></button>
              </div>
              <div className="p-6 overflow-y-auto space-y-8">
                
                <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-6">
                  
                  {/* Basic Info */}
                  <div className="space-y-4">
                    <h4 className="text-xs font-bold text-muted-foreground uppercase tracking-wider border-b border-border/50 pb-2">Basic Info</h4>
                    <div className="grid grid-cols-2 gap-4 text-sm">
                      <div>
                        <p className="text-muted-foreground text-xs font-bold mb-1">Name</p>
                        <p className="font-semibold text-foreground">{selectedProfile.name}</p>
                      </div>
                      <div>
                        <p className="text-muted-foreground text-xs font-bold mb-1">Email Id</p>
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
                    <h4 className="text-xs font-bold text-muted-foreground uppercase tracking-wider border-b border-border/50 pb-2">Job Details</h4>
                    <div className="grid grid-cols-2 gap-4 text-sm">
                      <div>
                        <p className="text-muted-foreground text-xs font-bold mb-1">Designation</p>
                        <p className="font-semibold text-foreground">{selectedProfile.designation}</p>
                      </div>
                      <div>
                        <p className="text-muted-foreground text-xs font-bold mb-1">Jobcode</p>
                        <p className="font-semibold text-foreground">{selectedProfile.jobCode}</p>
                      </div>
                      <div>
                        <p className="text-muted-foreground text-xs font-bold mb-1">Recruiter</p>
                        <p className="font-semibold text-foreground">{selectedProfile.recruiter}</p>
                      </div>
                      <div>
                        <p className="text-muted-foreground text-xs font-bold mb-1">IAI Recruiter</p>
                        <p className="font-semibold text-foreground">{selectedProfile.iaiRecruiter}</p>
                      </div>
                    </div>
                  </div>

                  {/* Interview Info */}
                  <div className="space-y-4 md:col-span-2">
                    <h4 className="text-xs font-bold text-muted-foreground uppercase tracking-wider border-b border-border/50 pb-2">Interview Details</h4>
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
              <div className="bg-secondary/50 px-6 py-4 flex justify-end gap-3 border-t border-border/50 shrink-0 rounded-b-2xl">
                <button onClick={() => setShowViewModal(false)} className="px-6 py-2 text-sm font-bold text-muted-foreground hover:text-foreground hover:bg-black/5 rounded-xl transition-colors">Close</button>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      <AdminTriagePanel
        open={triageOpen}
        onOpenChange={setTriageOpen}
        title="AI Candidate Profile Brief"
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

