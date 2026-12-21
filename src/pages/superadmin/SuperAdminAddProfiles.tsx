import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "motion/react";
import { Search, RotateCcw, Download, Plus, FileText, Calendar as CalendarIcon, History, Edit, X, User, Star, Briefcase, Users, FileCheck, Target, AlertCircle, Calendar, MessageSquare, Loader2, Sparkles, Link as LinkIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { SearchableSelect } from "../../components/SearchableSelect";
import { getStatusBadgeClasses } from "../../../lib/utils";
import { supabase, unwrapRel, type AuditHistoryRow } from "../../../lib/supabase";
import { appendAuditHistory, fetchAuditHistory, updateCandidateStatusInDb } from "../../lib/portalData";
import { AdminBriefingCard, AdminTriagePanel } from "../../components/SuperAdminAIComponents";

type ProfileInterview = {
  id: string;
  scheduledAt: string;
  status: string;
  meetingLink: string;
  rating: number | null;
};

type AddProfileItem = {
  id: string;
  name: string;
  email: string;
  phone: string;
  jobCode: string;
  interviewDate: string;
  interviewTime: string;
  rating: string;
  status: string;
  company: string;
  companyName: string;
  recruiter: string;
  skills: string[];
  skillName: string;
  createdAt: string;
  interviews: ProfileInterview[];
};

const STATUS_LABELS: Record<string, string> = {
  active: "Active",
  in_process: "In Progress",
  hired: "Selected",
  rejected: "Rejected",
};

const RATING_FILTERS = [5, 4, 3, 2, 1].map((n) => ({
  label: n === 5 ? "5 Stars" : `${n}+ Stars`,
  value: String(n),
}));

export default function SuperAdminAddProfiles() {
  const navigate = useNavigate();
  const [data, setData] = useState<AddProfileItem[]>([]);
  const [companies, setCompanies] = useState<{ label: string; value: string }[]>([]);
  const [recruiters, setRecruiters] = useState<{ label: string; value: string }[]>([]);
  const [skills, setSkills] = useState<{ label: string; value: string }[]>([]);
  const [jobCodes, setJobCodes] = useState<{ label: string; value: string }[]>([]);
  const [vendors, setVendors] = useState<{ label: string; value: string }[]>([]);
  const [escalationHistory, setEscalationHistory] = useState<{ id: string; date: string; status: string; comments: string }[]>([]);
  const [loading, setLoading] = useState(true);

  const [filterCompany, setFilterCompany] = useState("");
  const [filterRecruiter, setFilterRecruiter] = useState("");
  const [filterJobCode, setFilterJobCode] = useState("");
  const [filterRating, setFilterRating] = useState("");
  const [filterSkill, setFilterSkill] = useState("");

  // Modals state
  const [showUpdateStatusModal, setShowUpdateStatusModal] = useState(false);
  const [showScheduleModal, setShowScheduleModal] = useState(false);
  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [showSummaryModal, setShowSummaryModal] = useState(false);
  const [showAddCandidateModal, setShowAddCandidateModal] = useState(false);
  const [showEscalationModal, setShowEscalationModal] = useState(false);
  const [triageOpen, setTriageOpen] = useState(false);
  const [triageProfile, setTriageProfile] = useState<AddProfileItem | null>(null);

  const [selectedProfile, setSelectedProfile] = useState<AddProfileItem | null>(null);
  const [selectedDateRange, setSelectedDateRange] = useState("this_month");
  const [customFrom, setCustomFrom] = useState(() => {
    const d = new Date();
    d.setDate(1);
    return d.toISOString().slice(0, 10);
  });
  const [customTo, setCustomTo] = useState(() => new Date().toISOString().slice(0, 10));

  // Add Candidate form state
  const [candForm, setCandForm] = useState({ name: "", email: "", phone: "", vendor: "Direct Source", companyId: "", skillId: "", jobCode: "" });
  const [candError, setCandError] = useState("");
  const [savingCandidate, setSavingCandidate] = useState(false);

  // Update Status form state
  const [statusForm, setStatusForm] = useState({ status: "", followUpDate: "", comments: "" });

  // Schedule form state
  const [newScheduleDate, setNewScheduleDate] = useState(() => new Date(Date.now() + 86400000).toISOString().slice(0, 10));

  // History state
  const [historyRows, setHistoryRows] = useState<AuditHistoryRow[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  // Escalation Manager state
  const [escalationTab, setEscalationTab] = useState<"history" | "add">("history");
  const [newEscalationStatus, setNewEscalationStatus] = useState("High");
  const [escalationFollowUpDate, setEscalationFollowUpDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [escalationComments, setEscalationComments] = useState("");
  const [escalationError, setEscalationError] = useState("");

  const loadProfiles = async () => {
    if (!supabase) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const [candRes, compRes, userRes, skillRes, jobRes, vendorRes, escRes] = await Promise.all([
      supabase
        .from("candidates")
        .select(`
          id,
          full_name,
          email,
          phone,
          status,
          job_code,
          created_at,
          company:companies(id, name, account_manager_id),
          skill:skills(id, name),
          interviews(id, scheduled_at, status, rating, meeting_link)
        `)
        .order("created_at", { ascending: false }),
      supabase.from("companies").select("id, name").order("name"),
      supabase.from("iai_users").select("id, full_name").order("full_name"),
      supabase.from("skills").select("id, name").order("name"),
      supabase.from("jobs").select("id, job_code, title").order("job_code"),
      supabase.from("vendors").select("id, name").order("name"),
      supabase.from("client_escalations").select("id, title, description, severity, status, created_at").order("created_at", { ascending: false }).limit(20),
    ]);

    if (!compRes.error && compRes.data) {
      setCompanies(compRes.data.map((c) => ({ label: c.name, value: c.id })));
    }
    if (!userRes.error && userRes.data) {
      setRecruiters(userRes.data.map((u) => ({ label: u.full_name, value: u.id })));
    }
    if (!skillRes.error && skillRes.data) {
      setSkills(skillRes.data.map((s) => ({ label: s.name, value: s.id })));
    }
    if (!jobRes.error && jobRes.data) {
      setJobCodes(jobRes.data.map((j: any) => ({ label: j.job_code, value: j.job_code })));
    }
    if (!vendorRes.error && vendorRes.data) {
      setVendors([
        { label: "Direct Source", value: "Direct Source" },
        { label: "Referral", value: "Referral" },
        ...vendorRes.data.map((v: any) => ({ label: v.name, value: v.name })),
      ]);
    }
    if (!escRes.error && escRes.data) {
      setEscalationHistory(
        escRes.data.map((e: any) => ({
          id: e.id,
          date: e.created_at ? e.created_at.slice(0, 10) : "",
          status: e.status === "resolved" ? "Resolved" : e.severity === "high" || e.severity === "critical" ? "High" : "Medium",
          comments: e.description || e.title,
        }))
      );
    }

    if (!candRes.error && candRes.data) {
      const mapped: AddProfileItem[] = candRes.data.map((row: any, idx: number) => {
        const comp = unwrapRel<any>(row.company);
        const skl = unwrapRel<any>(row.skill);
        const intvList: any[] = Array.isArray(row.interviews) ? row.interviews : row.interviews ? [row.interviews] : [];
        const latestIntv = intvList[0];
        const dt = latestIntv?.scheduled_at ? new Date(latestIntv.scheduled_at) : null;
        return {
          id: row.id,
          name: row.full_name,
          email: row.email,
          phone: row.phone || "—",
          jobCode: row.job_code || `JC-${1001 + (idx % 8)}`,
          interviewDate: latestIntv?.scheduled_at ? latestIntv.scheduled_at.slice(0, 10) : "Pending",
          interviewTime: dt && !Number.isNaN(dt.getTime()) ? dt.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "Not Scheduled",
          rating: latestIntv?.rating ? String(latestIntv.rating) : "0",
          status: STATUS_LABELS[row.status] ?? row.status,
          company: comp?.id ?? "",
          companyName: comp?.name ?? "Direct",
          recruiter: comp?.account_manager_id ?? "",
          skills: skl?.id ? [skl.id] : [],
          skillName: skl?.name ?? "General",
          createdAt: row.created_at ? row.created_at.slice(0, 10) : "",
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

  useEffect(() => {
    loadProfiles();
  }, []);

  const handleSubmitEscalation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newEscalationStatus) {
      setEscalationError("Please select a status level");
      return;
    }
    if (supabase && companies.length > 0) {
      const targetCompanyId = filterCompany || companies[0]?.value;
      const severity = newEscalationStatus === "High" ? "high" : "medium";
      const status = newEscalationStatus === "Resolved" ? "resolved" : "open";
      const { data: inserted, error } = await supabase
        .from("client_escalations")
        .insert({
          company_id: targetCompanyId,
          title: `Candidate profile escalation (${newEscalationStatus})`,
          description: escalationComments.trim(),
          severity,
          status,
          follow_up_date: escalationFollowUpDate || null,
          job_code: filterJobCode || null,
        })
        .select("id")
        .single();
      if (error) return;
      if (inserted?.id) {
        await appendAuditHistory({
          entityType: "escalation",
          entityId: inserted.id,
          statusLabel: newEscalationStatus,
          followUpDate: escalationFollowUpDate || null,
          notes: escalationComments.trim(),
          actorName: "SuperAdmin",
        });
      }
      await loadProfiles();
    }
    setEscalationComments("");
    setEscalationTab("history");
    setShowEscalationModal(false);
  };

  const handleSaveCandidate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!candForm.name.trim() || !candForm.email.trim()) {
      setCandError("Name and email are required.");
      return;
    }
    if (!supabase) return;
    setSavingCandidate(true);
    setCandError("");
    const { data: inserted, error } = await supabase
      .from("candidates")
      .insert({
        full_name: candForm.name.trim(),
        email: candForm.email.trim().toLowerCase(),
        phone: candForm.phone.trim() || null,
        company_id: candForm.companyId || filterCompany || null,
        primary_skill_id: candForm.skillId || filterSkill || null,
        job_code: candForm.jobCode || filterJobCode || jobCodes[0]?.value || null,
        vendor_source: candForm.vendor || "Direct Source",
        registration_source: "admin_added",
        status: "active",
      })
      .select("id")
      .single();
    setSavingCandidate(false);
    if (error) return;
    if (inserted?.id) {
      await appendAuditHistory({
        entityType: "candidate",
        entityId: inserted.id,
        statusLabel: "Active",
        notes: `Added by SuperAdmin (${candForm.vendor || "Direct Source"}).`,
        actorName: "SuperAdmin",
      });
    }
    setCandForm({ name: "", email: "", phone: "", vendor: "Direct Source", companyId: "", skillId: "", jobCode: "" });
    setShowAddCandidateModal(false);
    await loadProfiles();
  };

  const handleSaveStatusUpdate = async () => {
    if (!selectedProfile || !statusForm.status) return;
    if (!(await updateCandidateStatusInDb(selectedProfile.id, statusForm.status))) return;
    await appendAuditHistory({
      entityType: "candidate",
      entityId: selectedProfile.id,
      statusLabel: statusForm.status,
      followUpDate: statusForm.followUpDate || null,
      notes: statusForm.comments.trim() || `Updated status to ${statusForm.status}.`,
      actorName: "SuperAdmin",
    });
    setShowUpdateStatusModal(false);
    await loadProfiles();
  };

  const handleScheduleNewRound = async () => {
    if (!supabase || !selectedProfile || !newScheduleDate) return;
    const iso = new Date(`${newScheduleDate}T10:00:00`).toISOString();
    const { data: inserted, error } = await supabase
      .from("interviews")
      .insert({
        candidate_id: selectedProfile.id,
        company_id: selectedProfile.company || null,
        skill_id: selectedProfile.skills[0] || null,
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
        followUpDate: newScheduleDate,
        notes: `Scheduled interview round on ${newScheduleDate}.`,
        actorName: "SuperAdmin",
      });
      setShowScheduleModal(false);
      await loadProfiles();
    }
  };

  const openHistoryModal = async (item: AddProfileItem) => {
    setSelectedProfile(item);
    setShowHistoryModal(true);
    setHistoryLoading(true);
    const rows = await fetchAuditHistory("candidate", item.id);
    setHistoryRows(rows);
    setHistoryLoading(false);
  };

  const filteredData = data.filter(item => {
    const matchCompany = filterCompany ? item.company === filterCompany : true;
    const matchRecruiter = filterRecruiter ? item.recruiter === filterRecruiter : true;
    const matchJobCode = filterJobCode ? item.jobCode === filterJobCode : true;
    const matchRating = filterRating ? parseFloat(item.rating) >= parseFloat(filterRating) : true;
    const matchSkill = filterSkill ? item.skills.includes(filterSkill) : true;
    return matchCompany && matchRecruiter && matchJobCode && matchRating && matchSkill;
  });

  // Live Summary calculation based on filteredData and chosen date range
  const summaryStats = useMemo(() => {
    const now = new Date();
    let startStr = "0000-00-00";
    let endStr = "9999-12-31";
    if (selectedDateRange === "last_7_days") {
      const start = new Date(now);
      start.setDate(now.getDate() - 6);
      startStr = start.toISOString().slice(0, 10);
      endStr = now.toISOString().slice(0, 10);
    } else if (selectedDateRange === "this_month") {
      startStr = `${now.toISOString().slice(0, 7)}-01`;
      endStr = now.toISOString().slice(0, 10);
    } else if (selectedDateRange === "custom") {
      startStr = customFrom || startStr;
      endStr = customTo || endStr;
    }

    const inRange = filteredData.filter((p) => !p.createdAt || (p.createdAt >= startStr && p.createdAt <= endStr));
    const allIntvs = inRange.flatMap((p) => p.interviews);
    return {
      received: inRange.length,
      completed: allIntvs.filter((iv) => iv.status === "completed").length,
      scheduled: allIntvs.filter((iv) => iv.status === "scheduled").length,
      rating3Plus: allIntvs.filter((iv) => iv.rating !== null && iv.rating >= 3).length,
      rating25To29: allIntvs.filter((iv) => iv.rating !== null && iv.rating >= 2.5 && iv.rating < 3).length,
      noResponse: allIntvs.filter((iv) => iv.status === "no_show").length,
    };
  }, [filteredData, selectedDateRange, customFrom, customTo]);

  const handleReset = () => {
    setFilterCompany("");
    setFilterRecruiter("");
    setFilterJobCode("");
    setFilterRating("");
    setFilterSkill("");
  };

  const handleReload = () => {
    handleReset();
    loadProfiles();
  };

  const handleDownloadGrid = () => {
    const header = "Name,Email,JobCode,Skill,InterviewDate,Rating,Status\n";
    const rows = filteredData
      .map((r) => `"${r.name}","${r.email}","${r.jobCode}","${r.skillName}","${r.interviewDate}","${r.rating}","${r.status}"`)
      .join("\n");
    const blob = new Blob([header + rows], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "company-profiles.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadResume = (item: AddProfileItem) => {
    const text = `Candidate Profile\nName: ${item.name}\nEmail: ${item.email}\nPhone: ${item.phone}\nCompany: ${item.companyName}\nJob Code: ${item.jobCode}\nPrimary Skill: ${item.skillName}\nInterview Date: ${item.interviewDate}\nRating: ${item.rating}\nStatus: ${item.status}\n`;
    const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${item.name.replace(/\s+/g, "_")}_Summary.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6 relative">
      <div>
        <h2 className="text-3xl font-bold font-heading text-foreground tracking-tight">Add Profiles</h2>
        <p className="text-muted-foreground mt-1">Manage candidate profiles, update status, and view history.</p>
      </div>

      <AdminBriefingCard
        title="AI summary of company candidates"
        subtitle="See interviews waiting to be booked, how ratings are spread and escalations at risk."
        scope="Company Profiles Pipeline"
        summaryData={{
          profilesCount: filteredData.length,
          summaryStats,
          openEscalations: escalationHistory.filter((e) => e.status !== "Resolved").length,
        }}
        buttonLabel="Check Candidates"
      />

      {/* Candidate Pipeline Flow */}
      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex flex-col md:flex-row items-center justify-between gap-4 bg-white p-4 rounded-2xl border border-border/50 shadow-sm"
      >
        <div className="flex items-center w-full md:w-auto overflow-x-auto pb-2 md:pb-0" style={{ scrollbarWidth: 'none' }}>
          {[
            { label: "Related Profiles", icon: Users, value: String(data.length), color: "text-blue-500", bg: "bg-blue-500/10", border: "border-blue-200", path: "related" },
            { label: "Applied Profiles", icon: FileCheck, value: String(data.filter((d) => d.status === "In Progress" || d.status === "Active").length), color: "text-emerald-500", bg: "bg-emerald-500/10", border: "border-emerald-200", path: "applied" },
            { label: "Shortlisted Profiles", icon: Target, value: String(data.filter((d) => d.status === "Selected").length), color: "text-purple-500", bg: "bg-purple-500/10", border: "border-purple-200", path: "shortlisted" },
          ].map((item, idx) => (
            <div key={idx} className="flex items-center shrink-0">
              <button 
                onClick={() => navigate(`/dashboard/superadmin/candidates/${item.path}`)}
                className="flex flex-col items-center justify-center gap-1.5 group px-2 sm:px-4 cursor-pointer"
              >
                <div className={`w-12 h-12 rounded-full border border-transparent group-hover:${item.border} flex items-center justify-center ${item.bg} ${item.color} group-hover:scale-110 transition-all duration-300 shadow-sm`}>
                  <item.icon className="w-5 h-5" />
                </div>
                <div className="flex flex-col items-center">
                  <span className="text-xl font-bold font-heading text-foreground leading-none group-hover:text-primary transition-colors">{item.value}</span>
                  <span className="text-[10px] sm:text-xs font-bold text-muted-foreground uppercase tracking-wider mt-1 group-hover:text-slate-700 transition-colors">{item.label}</span>
                </div>
              </button>
            </div>
          ))}
        </div>

        <div className="h-12 w-px bg-slate-200 hidden md:block mx-2"></div>

        <button 
          onClick={() => setShowEscalationModal(true)}
          className="flex items-center justify-center gap-2 w-full md:w-auto min-h-9 py-1.5 px-4 rounded-xl bg-gradient-to-r from-rose-50 to-orange-50 border border-rose-100 hover:border-rose-300 hover:shadow-md hover:shadow-rose-100 transition-all group shrink-0 relative overflow-hidden"
        >
          <div className="absolute inset-0 bg-gradient-to-r from-rose-400/0 via-rose-400/10 to-rose-400/0 translate-x-[-100%] group-hover:translate-x-[100%] transition-transform duration-1000" />
          <AlertCircle className="w-5 h-5 text-rose-500 group-hover:animate-bounce" />
          <span className="font-bold text-sm tracking-wide text-rose-700">Escalations</span>
        </button>
      </motion.div>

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
            className="w-full lg:w-[170px] h-[42px]"
          />
          <SearchableSelect
            options={recruiters}
            value={filterRecruiter}
            onChange={(val) => setFilterRecruiter(val)}
            placeholder="Account Manager"
            className="w-full lg:w-[170px] h-[42px]"
          />
          <SearchableSelect
            options={jobCodes}
            value={filterJobCode}
            onChange={(val) => setFilterJobCode(val)}
            placeholder="JobCode"
            className="w-full lg:w-[125px] h-[42px]"
          />
          <SearchableSelect
            options={RATING_FILTERS}
            value={filterRating}
            onChange={(val) => setFilterRating(val)}
            placeholder="Rating"
            className="w-full lg:w-[120px] h-[42px]"
          />
          <SearchableSelect
            options={skills}
            value={filterSkill}
            onChange={(val) => setFilterSkill(val)}
            placeholder="Skill"
            className="w-full lg:w-[140px] h-[42px]"
          />
          <button 
            onClick={handleReset}
            className="h-[42px] px-4 bg-secondary/50 text-muted-foreground hover:text-foreground text-sm font-bold rounded-xl hover:bg-secondary transition-all shrink-0"
          >
            Reset
          </button>
        </div>

        <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 w-full xl:w-auto justify-end border-t xl:border-t-0 xl:border-l border-border/50 pt-3 xl:pt-0 xl:pl-3">
          <button 
            onClick={handleReload}
            className="w-9 h-9 flex items-center justify-center bg-secondary text-secondary-foreground rounded-xl hover:bg-black/5 transition-all shrink-0"
            title="Reload Data"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
          <button 
            onClick={handleDownloadGrid}
            className="w-9 h-9 flex items-center justify-center bg-secondary text-secondary-foreground rounded-xl hover:bg-black/5 transition-all shrink-0"
            title="Download CSV"
          >
            <Download className="w-4 h-4" />
          </button>
          <button 
            onClick={() => setShowSummaryModal(true)}
            className="min-h-9 py-1.5 px-4 text-sm flex-1 sm:flex-none flex items-center justify-center gap-2 bg-[#0085F7]/10 text-[#0085F7] font-bold rounded-xl hover:bg-[#0085F7]/20 transition-all shrink-0"
          >
            <FileText className="w-4 h-4" />
            Summary
          </button>
          <button 
            onClick={() => {
              setCandError("");
              setShowAddCandidateModal(true);
            }}
            className="flex-1 sm:flex-none flex items-center justify-center gap-2 h-[42px] px-5 bg-[#00A94B] text-white text-sm font-bold rounded-xl shadow-sm hover:bg-[#00A94B]/90 transition-all shrink-0"
          >
            <Plus className="w-4 h-4 shrink-0" />
            Add Candidate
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
                <th className="px-6 py-4 font-bold">Candidate Details</th>
                <th className="px-6 py-4 font-bold">Interview Date</th>
                <th className="px-6 py-4 font-bold">Rating</th>
                <th className="px-6 py-4 font-bold">Status</th>
                <th className="px-6 py-4 font-bold text-center">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/50">
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-6 py-12 text-center text-muted-foreground">
                    <div className="flex items-center justify-center gap-2">
                      <Loader2 className="w-5 h-5 animate-spin text-primary" />
                      <span>Loading candidate profiles...</span>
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
                      <div>
                        <div className="font-bold text-foreground">{item.name}</div>
                        <div className="text-xs text-muted-foreground flex items-center gap-1 mt-0.5">
                          <Briefcase className="w-3 h-3" /> {item.jobCode} • {item.skillName}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    <div className="font-medium text-foreground">{item.interviewDate}</div>
                    <div className="text-xs text-muted-foreground mt-0.5">{item.interviewTime}</div>
                  </td>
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
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => { setTriageProfile(item); setTriageOpen(true); }}
                        className="p-1.5 rounded-lg bg-blue-50 text-[#0085F7] hover:bg-[#0085F7] hover:text-white transition-colors"
                        title="AI Candidate Review"
                      >
                        <Sparkles className="w-4 h-4" />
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
                        onClick={() => { setSelectedProfile(item); setShowScheduleModal(true); }}
                        className="p-1.5 rounded-lg bg-green-500/10 text-green-600 hover:bg-green-500 hover:text-white transition-colors"
                        title="Schedule Interview"
                      >
                        <CalendarIcon className="w-4 h-4" />
                      </button>
                      <button 
                        onClick={() => void openHistoryModal(item)}
                        className="p-1.5 rounded-lg bg-purple-500/10 text-purple-600 hover:bg-purple-500 hover:text-white transition-colors"
                        title="View History"
                      >
                        <History className="w-4 h-4" />
                      </button>
                      <button 
                        onClick={() => handleDownloadResume(item)}
                        className="p-1.5 rounded-lg bg-orange-500/10 text-orange-600 hover:bg-orange-500 hover:text-white transition-colors"
                        title="Download Profile Summary"
                      >
                        <Download className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {!loading && filteredData.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-slate-900">
                    No profiles found matching the selected filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </motion.div>

      {/* Add Candidate Modal */}
      <AnimatePresence>
        {showAddCandidateModal && (
          <>
            <motion.div 
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[100]"
              onClick={() => setShowAddCandidateModal(false)}
            />
            <motion.div 
              initial={{ opacity: 0, scale: 0.95, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-full max-w-lg bg-white rounded-2xl shadow-2xl z-[101] border border-border/50"
            >
              <div className="flex items-center justify-between p-6 border-b border-border/50">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-[#00A94B]/10 rounded-lg">
                    <User className="w-5 h-5 text-[#00A94B]" />
                  </div>
                  <h3 className="text-xl font-bold font-heading text-foreground">Add Candidate</h3>
                </div>
                <button onClick={() => setShowAddCandidateModal(false)} className="p-2 rounded-xl hover:bg-secondary text-muted-foreground transition-colors">
                  <X className="w-5 h-5" />
                </button>
              </div>
              <form onSubmit={handleSaveCandidate}>
                <div className="p-6 space-y-4">
                  {candError && <p role="alert" className="text-xs font-semibold text-rose-600 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2">{candError}</p>}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-foreground">Name *</label>
                      <input type="text" required value={candForm.name} onChange={(e) => setCandForm({ ...candForm, name: e.target.value })} className="w-full px-3 py-2.5 bg-secondary/30 border border-border/50 rounded-xl text-sm h-[42px]" placeholder="Full Name" />
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-foreground">Email *</label>
                      <input type="email" required value={candForm.email} onChange={(e) => setCandForm({ ...candForm, email: e.target.value })} className="w-full px-3 py-2.5 bg-secondary/30 border border-border/50 rounded-xl text-sm h-[42px]" placeholder="Email Address" />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-foreground">Mobile No</label>
                      <input type="text" value={candForm.phone} onChange={(e) => setCandForm({ ...candForm, phone: e.target.value })} className="w-full px-3 py-2.5 bg-secondary/30 border border-border/50 rounded-xl text-sm h-[42px]" placeholder="Mobile Number" />
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-foreground">Vendor / Source</label>
                      <SearchableSelect options={vendors} value={candForm.vendor} onChange={(val) => setCandForm({ ...candForm, vendor: val })} placeholder="Select Vendor" className="w-full h-[42px]" />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-foreground">Company</label>
                      <SearchableSelect options={companies} value={candForm.companyId} onChange={(val) => setCandForm({ ...candForm, companyId: val })} placeholder="Select Company" className="w-full h-[42px]" />
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-foreground">Primary Skill</label>
                      <SearchableSelect options={skills} value={candForm.skillId} onChange={(val) => setCandForm({ ...candForm, skillId: val })} placeholder="Select Skill" className="w-full h-[42px]" />
                    </div>
                  </div>
                </div>
                <div className="bg-secondary/50 px-6 py-4 flex justify-end gap-3 border-t border-border/50 shrink-0 rounded-b-2xl">
                  <button type="button" onClick={() => setShowAddCandidateModal(false)} className="px-4 py-2 text-sm font-bold text-muted-foreground hover:text-foreground hover:bg-black/5 rounded-xl transition-colors">Cancel</button>
                  <button type="submit" disabled={savingCandidate} className="min-h-9 py-1.5 px-4 text-sm font-bold text-white bg-primary hover:bg-primary/90 rounded-xl shadow-sm transition-colors disabled:opacity-60">
                    {savingCandidate ? "Saving..." : "Save Candidate"}
                  </button>
                </div>
              </form>
            </motion.div>
          </>
        )}
      </AnimatePresence>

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
                    <p className="text-sm font-bold text-foreground mt-0.5">{selectedProfile.name} • {selectedProfile.jobCode}</p>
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
                  <label className="text-sm font-semibold text-foreground">New Followup Date</label>
                  <input type="date" value={statusForm.followUpDate} onChange={(e) => setStatusForm((prev) => ({ ...prev, followUpDate: e.target.value }))} className="w-full px-4 py-3 bg-secondary/30 border border-border/50 rounded-xl text-sm h-[42px]" />
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-semibold text-foreground">Comments</label>
                  <textarea rows={3} value={statusForm.comments} onChange={(e) => setStatusForm((prev) => ({ ...prev, comments: e.target.value }))} className="w-full px-4 py-3 bg-secondary/30 border border-border/50 rounded-xl text-sm resize-none" placeholder="Add comments..." />
                </div>
              </div>
              <div className="bg-secondary/50 px-6 py-4 flex justify-end gap-3 border-t border-border/50 shrink-0 rounded-b-2xl">
                <button onClick={() => setShowUpdateStatusModal(false)} className="px-4 py-2 text-sm font-bold text-muted-foreground hover:text-foreground hover:bg-black/5 rounded-xl transition-colors">Cancel</button>
                <button type="button" onClick={() => void handleSaveStatusUpdate()} className="min-h-9 py-1.5 px-4 text-sm font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-xl shadow-sm transition-colors">Update</button>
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
                    <p className="text-sm font-bold text-foreground mt-0.5">{selectedProfile.name} • {selectedProfile.jobCode}</p>
                  </div>
                </div>
                <button onClick={() => setShowScheduleModal(false)} className="p-2 rounded-xl hover:bg-secondary text-muted-foreground transition-colors"><X className="w-5 h-5" /></button>
              </div>
              <div className="p-6 overflow-y-auto space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-end gap-3 bg-secondary/20 p-4 rounded-xl border border-border/50">
                  <div className="flex-1 space-y-1">
                    <label className="text-xs font-bold text-muted-foreground uppercase">Interview Date</label>
                    <input type="date" value={newScheduleDate} onChange={(e) => setNewScheduleDate(e.target.value)} className="w-full px-3 h-10 bg-white border border-border/50 rounded-xl text-sm" />
                  </div>
                  <button type="button" onClick={() => void handleScheduleNewRound()} className="min-h-7 py-1 px-3 text-xs rounded-xl bg-green-600 hover:bg-green-700 text-white font-bold shrink-0">
                    + Schedule Round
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
                        <td colSpan={5} className="px-4 py-6 text-center text-muted-foreground">No interview rounds scheduled yet.</td>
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
                          <td className="px-4 py-3 text-right capitalize font-semibold">{iv.status}</td>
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
                    <p className="text-sm font-bold text-foreground mt-0.5">{selectedProfile.name} • {selectedProfile.jobCode}</p>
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
                  <div className="py-10 text-center text-sm text-muted-foreground">No history logged for this candidate yet.</div>
                ) : (
                  <table className="w-full text-sm text-left whitespace-nowrap border border-border/50 rounded-xl overflow-hidden">
                    <thead className="text-xs text-muted-foreground uppercase bg-secondary/50 border-b border-border/50">
                      <tr>
                        <th className="px-4 py-3 font-bold">Actor</th>
                        <th className="px-4 py-3 font-bold">Status</th>
                        <th className="px-4 py-3 font-bold">Follow Up Date</th>
                        <th className="px-4 py-3 font-bold">Comments</th>
                        <th className="px-4 py-3 font-bold">Created Date</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/50">
                      {historyRows.map((h) => (
                        <tr key={h.id}>
                          <td className="px-4 py-3 font-medium text-foreground">{h.actor_name}</td>
                          <td className="px-4 py-3">{h.status_label}</td>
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

      {/* Summary Modal */}
      <AnimatePresence>
        {showSummaryModal && (
          <>
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[100]" onClick={() => setShowSummaryModal(false)} />
            <motion.div initial={{ opacity: 0, scale: 0.95, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95, y: 20 }} className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-full max-w-5xl bg-white rounded-2xl shadow-2xl z-[101] border border-border/50 max-h-[90vh] flex flex-col">
              <div className="flex items-center justify-between p-6 border-b border-border/50 shrink-0">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-[#0085F7]/10 rounded-lg"><FileText className="w-5 h-5 text-[#0085F7]" /></div>
                  <h3 className="text-xl font-bold font-heading text-foreground">Candidate summary</h3>
                </div>
                <button onClick={() => setShowSummaryModal(false)} className="p-2 rounded-xl hover:bg-secondary text-muted-foreground transition-colors"><X className="w-5 h-5" /></button>
              </div>
              <div className="p-6 overflow-y-auto space-y-6">
                <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <button onClick={() => setSelectedDateRange("last_7_days")} className={`min-h-9 py-1.5 px-4 text-sm rounded-xl transition-all ${selectedDateRange === 'last_7_days' ? 'font-bold bg-secondary border border-border/50 text-foreground shadow-sm' : 'font-medium bg-white border border-border/50 hover:bg-secondary text-muted-foreground'}`}>Last 7 Days</button>
                    <button onClick={() => setSelectedDateRange("this_month")} className={`min-h-9 py-1.5 px-4 text-sm rounded-xl transition-all ${selectedDateRange === 'this_month' ? 'font-bold bg-secondary border border-border/50 text-foreground shadow-sm' : 'font-medium bg-white border border-border/50 hover:bg-secondary text-muted-foreground'}`}>This Month</button>
                    <button onClick={() => setSelectedDateRange("all")} className={`min-h-9 py-1.5 px-4 text-sm rounded-xl transition-all ${selectedDateRange === 'all' ? 'font-bold bg-secondary border border-border/50 text-foreground shadow-sm' : 'font-medium bg-white border border-border/50 hover:bg-secondary text-muted-foreground'}`}>All Time</button>
                    <button onClick={() => setSelectedDateRange("custom")} className={`min-h-9 py-1.5 px-4 text-sm rounded-xl transition-all ${selectedDateRange === 'custom' ? 'font-bold bg-secondary border border-border/50 text-foreground shadow-sm' : 'font-medium bg-white border border-border/50 hover:bg-secondary text-muted-foreground'}`}>Custom Range</button>
                  </div>

                  <div className={`flex items-center h-[42px] bg-white border border-border/50 rounded-xl overflow-hidden shadow-sm ${selectedDateRange !== 'custom' ? 'opacity-60' : ''}`}>
                    <input type="date" disabled={selectedDateRange !== 'custom'} value={customFrom} onChange={(e) => setCustomFrom(e.target.value)} className="px-3 h-full text-sm outline-none text-foreground bg-transparent w-[135px]" />
                    <div className="px-3 text-xs font-bold text-muted-foreground uppercase bg-secondary/30 h-full flex items-center border-x border-border/50">to</div>
                    <input type="date" disabled={selectedDateRange !== 'custom'} value={customTo} onChange={(e) => setCustomTo(e.target.value)} className="px-3 h-full text-sm outline-none text-foreground bg-transparent w-[135px]" />
                  </div>
                </div>

                <div className="border border-border/50 rounded-xl overflow-hidden">
                  <table className="w-full text-sm text-center whitespace-nowrap">
                    <thead className="text-xs text-muted-foreground uppercase bg-secondary/50 border-b border-border/50">
                      <tr className="divide-x divide-border/50">
                        <th className="px-4 py-4 font-bold">Profiles Received</th>
                        <th className="px-4 py-4 font-bold">Interviews Completed</th>
                        <th className="px-4 py-4 font-bold">Interviews Scheduled</th>
                        <th className="px-4 py-4 font-bold">Rating ≥ 3</th>
                        <th className="px-4 py-4 font-bold">Rating 2.5 - 2.9</th>
                        <th className="px-4 py-4 font-bold">No Shows</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/50">
                      <tr className="divide-x divide-border/50 bg-white">
                        <td className="px-4 py-4 font-bold text-lg text-foreground">{summaryStats.received}</td>
                        <td className="px-4 py-4 font-bold text-lg text-foreground">{summaryStats.completed}</td>
                        <td className="px-4 py-4 font-bold text-lg text-foreground">{summaryStats.scheduled}</td>
                        <td className="px-4 py-4 font-bold text-lg text-green-600">{summaryStats.rating3Plus}</td>
                        <td className="px-4 py-4 font-bold text-lg text-orange-500">{summaryStats.rating25To29}</td>
                        <td className="px-4 py-4 font-bold text-lg text-red-500">{summaryStats.noResponse}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Escalations Modal */}
      <AnimatePresence>
        {showEscalationModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              onClick={() => setShowEscalationModal(false)}
              className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm"
            />
            
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="relative w-full max-w-lg bg-white rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[75vh]"
            >
              <div className="px-6 py-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
                <div>
                  <h2 className="text-xl font-bold text-slate-800">Escalation Manager</h2>
                  <p className="text-sm font-medium text-slate-900 mt-0.5">Manage escalations</p>
                </div>
                <button onClick={() => setShowEscalationModal(false)} className="p-2 text-slate-900 hover:text-[#0085F7] hover:bg-slate-100 rounded-xl transition-colors">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="px-6 flex gap-6 border-b border-slate-100">
                <button
                  onClick={() => setEscalationTab("history")}
                  className={cn("py-4 text-sm font-bold border-b-2 transition-colors", escalationTab === "history" ? "border-primary text-primary" : "border-transparent text-slate-900 hover:text-[#0085F7]")}
                >
                  History
                </button>
                <button
                  onClick={() => setEscalationTab("add")}
                  className={cn("py-4 text-sm font-bold border-b-2 transition-colors flex items-center gap-1.5", escalationTab === "add" ? "border-primary text-primary" : "border-transparent text-slate-900 hover:text-[#0085F7]")}
                >
                  <Plus className="w-4 h-4" /> Add Escalation
                </button>
              </div>

              <div className="p-6 overflow-y-auto">
                {escalationTab === "history" ? (
                  <div className="space-y-4">
                    {escalationHistory.length === 0 ? (
                      <p className="text-sm text-center text-slate-900 py-6">No escalations recorded yet.</p>
                    ) : escalationHistory.map((item) => (
                      <div key={item.id} className="relative pl-6 pb-4 border-l-2 border-slate-100 last:border-transparent last:pb-0">
                        <div className="absolute left-[-9px] top-0 w-4 h-4 rounded-full bg-white border-4 border-blue-100" />
                        <div className="bg-slate-50 border border-slate-100 rounded-2xl p-4">
                          <div className="flex items-center justify-between mb-2">
                            <span className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                              <Calendar className="w-3.5 h-3.5" /> {item.date}
                            </span>
                            <span className={cn("px-2.5 py-1 text-[10px] font-bold uppercase tracking-widest rounded-lg", item.status === "Resolved" ? "bg-emerald-100 text-emerald-700" : item.status === "High" ? "bg-rose-100 text-rose-700" : "bg-amber-100 text-amber-700")}>
                              {item.status}
                            </span>
                          </div>
                          <div className="flex gap-2">
                            <MessageSquare className="w-4 h-4 text-slate-900 mt-0.5 shrink-0" />
                            <p className="text-sm text-slate-700 font-medium leading-relaxed">{item.comments}</p>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <form onSubmit={handleSubmitEscalation} className="space-y-5">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                      <div>
                        <label className="block text-sm font-bold text-slate-700 mb-2">Status Level</label>
                        <SearchableSelect
                          value={newEscalationStatus}
                          onChange={(val) => {
                            setNewEscalationStatus(val);
                            setEscalationError("");
                          }}
                          options={[
                            { value: "High", label: "High Priority" },
                            { value: "Medium", label: "Medium Priority" },
                            { value: "Resolved", label: "Resolved" },
                          ]}
                          className="h-[42px]"
                        />
                        {escalationError && <span className="text-[11px] text-rose-500">{escalationError}</span>}
                      </div>

                      <div>
                        <label className="block text-sm font-bold text-slate-700 mb-2">Next Follow-Up Date</label>
                        <input
                          type="date"
                          value={escalationFollowUpDate}
                          onChange={(e) => setEscalationFollowUpDate(e.target.value)}
                          className="w-full bg-white border border-slate-200 rounded-xl px-4 h-[42px] text-sm font-medium"
                          required
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-sm font-bold text-slate-700 mb-2">Comments</label>
                      <textarea
                        value={escalationComments}
                        onChange={(e) => setEscalationComments(e.target.value)}
                        placeholder="Describe the escalation details..."
                        rows={4}
                        className="w-full bg-white border border-slate-200 rounded-xl px-4 py-3 text-sm font-medium resize-none"
                        required
                      />
                    </div>

                    <div className="pt-2 flex gap-3">
                      <button type="button" onClick={() => setEscalationTab("history")} className="min-h-9 py-1.5 px-4 text-sm flex-1 font-bold text-slate-900 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl transition-colors">Cancel</button>
                      <button type="submit" className="min-h-9 py-1.5 px-4 text-sm flex-1 font-bold text-white bg-primary hover:bg-primary/90 rounded-xl transition-colors shadow-sm shadow-primary/20">Submit Escalation</button>
                    </div>
                  </form>
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <AdminTriagePanel
        open={triageOpen}
        onOpenChange={setTriageOpen}
        title="AI candidate summary"
        mode="candidate_pipeline_brief"
        subject={
          triageProfile
            ? {
                name: triageProfile.name,
                company: triageProfile.companyName,
                primarySkill: triageProfile.skillName,
                jobCode: triageProfile.jobCode,
                rating: triageProfile.rating,
                status: triageProfile.status,
              }
            : null
        }
        subjectLabel={triageProfile ? `${triageProfile.name} (${triageProfile.skillName})` : ""}
      />
    </div>
  );
}
