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
import { MoreMenu } from "../../components/MoreMenu";

import { HelperGroup } from "../../components/AccountManagerAITools";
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
  const [search, setSearch] = useState("");
  const [actionError, setActionError] = useState("");
  const [booking, setBooking] = useState(false);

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
      if (error) {
        setEscalationError("Could not save the escalation. Please try again.");
        return;
      }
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
    if (emailOwner) {
      setCandError(`This email is already used by ${emailOwner}.`);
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
    if (error) {
      setCandError("Could not save the candidate. Please try again.");
      return;
    }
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
    setActionError("");
    if (!(await updateCandidateStatusInDb(selectedProfile.id, statusForm.status))) {
      setActionError("Could not save the status. Please try again.");
      return;
    }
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
    setActionError("");
    setBooking(true);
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
    setBooking(false);
    if (error) {
      setActionError("Could not book the interview. Please try again.");
      return;
    }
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
    const q = search.trim().toLowerCase();
    const matchSearch = q ? item.name.toLowerCase().includes(q) || item.email.toLowerCase().includes(q) : true;
    return matchCompany && matchRecruiter && matchJobCode && matchRating && matchSkill && matchSearch;
  });
  const hasFilters = !!(search || filterCompany || filterRecruiter || filterJobCode || filterRating || filterSkill);
  const emailOwner = (() => {
    const e = candForm.email.trim().toLowerCase();
    if (!e) return "";
    return data.find((d) => d.email.toLowerCase() === e)?.name ?? "";
  })();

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
    setSearch("");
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

  const openStatus = (item: AddProfileItem) => {
    setSelectedProfile(item);
    setStatusForm({ status: item.status, followUpDate: "", comments: "" });
    setActionError("");
    setShowUpdateStatusModal(true);
  };
  const moreItems = (item: AddProfileItem) => [
    { label: "Quick Summary", icon: Sparkles, onClick: () => { setTriageProfile(item); setTriageOpen(true); } },
    { label: "Schedule Interview", icon: CalendarIcon, onClick: () => { setSelectedProfile(item); setActionError(""); setShowScheduleModal(true); } },
    { label: "Status History", icon: History, onClick: () => void openHistoryModal(item) },
    { label: "Download Summary", icon: Download, onClick: () => handleDownloadResume(item) },
  ];
  const rowButtons = (item: AddProfileItem) => (
    <div className="flex items-center justify-end gap-2">
      <button
        type="button"
        onClick={() => openStatus(item)}
        className="min-h-7 py-1 px-3 text-xs inline-flex items-center gap-1.5 rounded-xl bg-primary text-white font-bold hover:bg-primary/90 transition-colors whitespace-nowrap"
      >
        <Edit className="w-3.5 h-3.5" />
        Update Status
      </button>
      <MoreMenu small up={false} items={moreItems(item)} />
    </div>
  );
  const ratingText = (item: AddProfileItem) =>
    item.rating !== "0" ? (
      <span className="inline-flex items-center gap-1 text-sm font-bold text-foreground whitespace-nowrap">
        <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
        {item.rating}
      </span>
    ) : (
      <span className="text-xs text-muted-foreground whitespace-nowrap">Not rated yet</span>
    );
  const statusChip = (item: AddProfileItem) => (
    <span className={`inline-flex items-center px-2.5 py-1 rounded-md text-xs font-bold border whitespace-nowrap ${getStatusBadgeClasses(item.status)}`}>{item.status}</span>
  );
  const interviewText = (item: AddProfileItem) =>
    item.interviewDate === "Pending" ? (
      <span className="text-xs text-muted-foreground whitespace-nowrap">Not booked</span>
    ) : (
      <span className="whitespace-nowrap">{item.interviewDate} <span className="text-xs text-muted-foreground">{item.interviewTime}</span></span>
    );

  return (
    <div className="space-y-6 relative w-full">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold font-heading text-foreground">Add Profiles</h1>
          <p className="text-muted-foreground mt-1">Add candidates, update their status and book interviews.</p>
        </div>
        <button
          type="button"
          onClick={() => {
            setCandError("");
            setShowAddCandidateModal(true);
          }}
          className="min-h-9 py-1.5 px-4 text-sm flex items-center justify-center gap-2 bg-brand text-white font-bold rounded-xl shadow-sm hover:bg-brand/90 transition-colors shrink-0 whitespace-nowrap"
        >
          <Plus className="w-4 h-4 shrink-0" />
          Add Candidate
        </button>
      </div>

      <HelperGroup>
        <AdminBriefingCard
          title="Summary of company candidates"
          subtitle="See interviews waiting to be booked, how ratings are spread and escalations at risk."
          scope="Company Profiles Pipeline"
          summaryData={{
            profilesCount: filteredData.length,
            summaryStats,
            openEscalations: escalationHistory.filter((e) => e.status !== "Resolved").length,
          }}
          buttonLabel="Check Candidates"
        />
      </HelperGroup>

      {/* Candidate Pipeline Flow */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-border/50 shadow-sm">
        <div className="grid grid-cols-3 gap-2 w-full md:w-auto">
          {[
            { label: "Related", icon: Users, value: data.length, path: "related" },
            { label: "Applied", icon: FileCheck, value: data.filter((d) => d.status === "In Progress" || d.status === "Active").length, path: "applied" },
            { label: "Shortlisted", icon: Target, value: data.filter((d) => d.status === "Selected").length, path: "shortlisted" },
          ].map((item) => (
            <button
              key={item.path}
              type="button"
              onClick={() => navigate(`/dashboard/superadmin/candidates/${item.path}`)}
              className="flex items-center gap-3 px-3 py-2 rounded-xl border border-border/50 hover:border-primary/40 hover:bg-primary/5 transition-colors text-left"
            >
              <span className="hidden sm:flex w-9 h-9 rounded-xl bg-primary/10 text-primary items-center justify-center shrink-0">
                <item.icon className="w-4 h-4" />
              </span>
              <span className="min-w-0">
                <span className="block text-lg font-bold font-heading text-foreground leading-none">{item.value}</span>
                <span className="block text-xs font-semibold text-muted-foreground mt-1">{item.label}</span>
              </span>
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => { setEscalationError(""); setShowEscalationModal(true); }}
          className="min-h-9 py-1.5 px-4 text-sm inline-flex items-center justify-center gap-2 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-bold hover:bg-rose-100 transition-colors shrink-0"
        >
          <AlertCircle className="w-4 h-4" />
          Escalations
          {escalationHistory.filter((e) => e.status !== "Resolved").length > 0 && (
            <span className="text-[11px] font-bold bg-rose-600 text-white rounded-full px-2 py-0.5">{escalationHistory.filter((e) => e.status !== "Resolved").length} Open</span>
          )}
        </button>
      </div>

      {/* Filters */}
      <div className="bg-white p-4 rounded-2xl shadow-sm border border-border/50 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-6 gap-3 items-end">
          <div className="space-y-1">
            <label htmlFor="adp-search" className="text-[11px] font-bold text-muted-foreground ml-1">Search</label>
            <div className="relative">
              <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                id="adp-search"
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
            <span className="text-[11px] font-bold text-muted-foreground ml-1">Account Manager</span>
            <SearchableSelect options={[{ label: "All Account Managers", value: "" }, ...recruiters]} value={filterRecruiter} onChange={setFilterRecruiter} placeholder="All Account Managers" className="w-full h-[42px]" />
          </div>
          <div className="space-y-1">
            <span className="text-[11px] font-bold text-muted-foreground ml-1">Job Code</span>
            <SearchableSelect options={[{ label: "All Job Codes", value: "" }, ...jobCodes]} value={filterJobCode} onChange={setFilterJobCode} placeholder="All Job Codes" className="w-full h-[42px]" />
          </div>
          <div className="space-y-1">
            <span className="text-[11px] font-bold text-muted-foreground ml-1">Rating</span>
            <SearchableSelect options={[{ label: "Any Rating", value: "" }, ...RATING_FILTERS]} value={filterRating} onChange={setFilterRating} placeholder="Any Rating" className="w-full h-[42px]" />
          </div>
          <div className="space-y-1">
            <span className="text-[11px] font-bold text-muted-foreground ml-1">Skill</span>
            <SearchableSelect options={[{ label: "All Skills", value: "" }, ...skills]} value={filterSkill} onChange={setFilterSkill} placeholder="All Skills" className="w-full h-[42px]" />
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-2">
          {hasFilters && (
            <button
              type="button"
              onClick={handleReset}
              className="min-h-9 py-1.5 px-4 text-sm inline-flex items-center justify-center gap-2 bg-white border border-slate-200 text-slate-900 font-bold rounded-xl hover:bg-slate-50 transition-colors"
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
              Clear Filters
            </button>
          )}
          <button
            type="button"
            onClick={handleReload}
            className="w-9 h-9 flex items-center justify-center bg-secondary text-secondary-foreground rounded-xl hover:bg-black/5 transition-colors"
            title="Reload"
            aria-label="Reload"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleDownloadGrid}
            className="min-h-9 py-1.5 px-4 text-sm inline-flex items-center justify-center gap-2 bg-secondary text-secondary-foreground font-bold rounded-xl hover:bg-black/5 transition-colors"
          >
            <Download className="w-4 h-4" />
            Download List
          </button>
          <button
            type="button"
            onClick={() => setShowSummaryModal(true)}
            className="min-h-9 py-1.5 px-4 text-sm inline-flex items-center justify-center gap-2 bg-brand/10 text-brand-strong font-bold rounded-xl hover:bg-brand/20 transition-colors"
          >
            <FileText className="w-4 h-4" />
            See Numbers
          </button>
        </div>
      </div>

      {/* Main Grid */}
      <div className="bg-white rounded-2xl border border-border/50 shadow-sm">
        {loading ? (
          <div className="px-6 py-12 flex items-center justify-center gap-2 text-muted-foreground">
            <Loader2 className="w-5 h-5 animate-spin text-primary" />
            <span>Loading candidate profiles...</span>
          </div>
        ) : filteredData.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="font-semibold text-foreground">No profiles here</p>
            <p className="text-sm text-muted-foreground mt-1">{hasFilters ? "Try clearing the filters." : "Use Add Candidate to add the first one."}</p>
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
                      <p className="text-xs text-muted-foreground">{item.jobCode} • {item.skillName} • {item.companyName}</p>
                    </div>
                    {statusChip(item)}
                  </div>
                  <div className="flex items-center justify-between gap-3 text-sm">
                    <span className="text-xs text-muted-foreground">Interview: {interviewText(item)}</span>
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
                      <p className="text-xs text-muted-foreground">{item.email}</p>
                    </td>
                    <td className="px-5 py-4">
                      <p className="text-foreground">{item.companyName}</p>
                      <p className="text-xs text-muted-foreground">{item.jobCode} • {item.skillName}</p>
                    </td>
                    <td className="px-5 py-4 text-foreground">{interviewText(item)}</td>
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
              initial={{ x: "100%" }} animate={{ x: 0 }} exit={{ x: "100%" }} transition={{ type: "tween", duration: 0.25 }}
              className="side-panel fixed right-0 top-0 bottom-0 w-full sm:w-[480px] bg-white shadow-2xl z-[101] border-l border-border/50 flex flex-col overflow-y-auto"
            >
              <div className="flex items-center justify-between p-6 border-b border-border/50">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-brand/10 rounded-lg">
                    <User className="w-5 h-5 text-brand-strong" />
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
                      <label htmlFor="adp-name" className="text-xs font-semibold text-foreground">Name *</label>
                      <input id="adp-name" type="text" required value={candForm.name} onChange={(e) => setCandForm({ ...candForm, name: e.target.value })} className="w-full px-3 py-2.5 bg-secondary/30 border border-border/50 rounded-xl text-sm h-[42px]" placeholder="Full Name" />
                    </div>
                    <div className="space-y-1.5">
                      <label htmlFor="adp-email" className="text-xs font-semibold text-foreground">Email *</label>
                      <input id="adp-email" type="email" required value={candForm.email} onChange={(e) => setCandForm({ ...candForm, email: e.target.value })} className={`w-full px-3 py-2.5 bg-secondary/30 border rounded-xl text-sm h-[42px] ${emailOwner ? "border-rose-400" : "border-border/50"}`} placeholder="Email Address" aria-describedby={emailOwner ? "adp-email-note" : undefined} />
                      {emailOwner && <p id="adp-email-note" className="text-xs font-semibold text-rose-600">This email is already used by {emailOwner}.</p>}
                    </div>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <label htmlFor="adp-phone" className="text-xs font-semibold text-foreground">Mobile Number</label>
                      <input id="adp-phone" type="tel" value={candForm.phone} onChange={(e) => setCandForm({ ...candForm, phone: e.target.value })} className="w-full px-3 py-2.5 bg-secondary/30 border border-border/50 rounded-xl text-sm h-[42px]" placeholder="Mobile Number" />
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
                  <button type="button" onClick={() => setShowAddCandidateModal(false)} className="min-h-9 py-1.5 px-4 text-sm font-bold text-muted-foreground hover:text-foreground hover:bg-black/5 rounded-xl transition-colors">Cancel</button>
                  <button type="submit" disabled={savingCandidate || !!emailOwner} className="min-h-9 py-1.5 px-4 text-sm font-bold text-white bg-primary hover:bg-primary/90 rounded-xl shadow-sm transition-colors disabled:opacity-60">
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
            <motion.div initial={{ x: "100%" }} animate={{ x: 0 }} exit={{ x: "100%" }} transition={{ type: "tween", duration: 0.25 }} className="side-panel fixed right-0 top-0 bottom-0 w-full sm:w-[480px] bg-white shadow-2xl z-[101] border-l border-border/50 flex flex-col overflow-y-auto">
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
                  <label htmlFor="adp-follow" className="text-sm font-semibold text-foreground">Next Follow-Up Date</label>
                  <input id="adp-follow" type="date" value={statusForm.followUpDate} onChange={(e) => setStatusForm((prev) => ({ ...prev, followUpDate: e.target.value }))} className="w-full px-4 py-3 bg-secondary/30 border border-border/50 rounded-xl text-sm h-[42px]" />
                </div>
                <div className="space-y-2">
                  <label htmlFor="adp-comments" className="text-sm font-semibold text-foreground">Comments</label>
                  <textarea id="adp-comments" rows={3} value={statusForm.comments} onChange={(e) => setStatusForm((prev) => ({ ...prev, comments: e.target.value }))} className="w-full px-4 py-3 bg-secondary/30 border border-border/50 rounded-xl text-sm resize-none" placeholder="Add comments..." />
                </div>
                {actionError && <p role="alert" className="text-xs font-semibold text-rose-600 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2">{actionError}</p>}
              </div>
              <div className="bg-secondary/50 px-6 py-4 flex justify-end gap-3 border-t border-border/50 shrink-0 rounded-b-2xl">
                <button type="button" onClick={() => setShowUpdateStatusModal(false)} className="min-h-9 py-1.5 px-4 text-sm font-bold text-muted-foreground hover:text-foreground hover:bg-black/5 rounded-xl transition-colors">Cancel</button>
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
                    <p className="text-sm font-bold text-foreground mt-0.5">{selectedProfile.name} • {selectedProfile.jobCode}</p>
                  </div>
                </div>
                <button onClick={() => setShowScheduleModal(false)} className="p-2 rounded-xl hover:bg-secondary text-muted-foreground transition-colors"><X className="w-5 h-5" /></button>
              </div>
              <div className="p-6 overflow-y-auto space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-end gap-3 bg-secondary/20 p-4 rounded-xl border border-border/50">
                  <div className="flex-1 space-y-1">
                    <label htmlFor="adp-date" className="text-xs font-bold text-muted-foreground">Interview Date</label>
                    <input id="adp-date" type="date" value={newScheduleDate} onChange={(e) => setNewScheduleDate(e.target.value)} className="w-full px-3 h-10 bg-white border border-border/50 rounded-xl text-sm" />
                  </div>
                  <button type="button" disabled={booking} onClick={() => void handleScheduleNewRound()} className="min-h-9 py-1.5 px-4 text-sm rounded-xl bg-primary hover:bg-primary/90 text-white font-bold shrink-0 disabled:opacity-60">
                    {booking ? "Booking..." : "Book Interview"}
                  </button>
                </div>
                {actionError && <p role="alert" className="text-xs font-semibold text-rose-600 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2">{actionError}</p>}
                <div className="overflow-x-auto">

                <table className="w-full text-sm text-left whitespace-nowrap border border-border/50 rounded-xl overflow-hidden">
                  <thead className="text-xs text-muted-foreground bg-secondary/50 border-b border-border/50">
                    <tr>
                      <th className="px-4 py-3 font-bold">Round</th>
                      <th className="px-4 py-3 font-bold">Date</th>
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
                                <LinkIcon className="w-3 h-3" /> Open Meeting
                              </a>
                            ) : (
                              <span className="text-xs text-muted-foreground">No link yet</span>
                            )}
                          </td>
                          <td className="px-4 py-3 font-bold">{iv.rating ?? "—"}</td>
                          <td className="px-4 py-3 text-right capitalize font-semibold">{iv.status.replace(/_/g, " ")}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
                </div>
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
                    <h3 className="text-xl font-bold font-heading text-foreground">Status History</h3>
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
                  <div className="overflow-x-auto">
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
                          <td className="px-4 py-3">{h.status_label}</td>
                          <td className="px-4 py-3 text-muted-foreground">{h.follow_up_date || "—"}</td>
                          <td className="px-4 py-3 text-muted-foreground whitespace-normal">{h.notes}</td>
                          <td className="px-4 py-3 text-muted-foreground">{h.created_at.slice(0, 10)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  </div>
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
            <motion.div initial={{ x: "100%" }} animate={{ x: 0 }} exit={{ x: "100%" }} transition={{ type: "tween", duration: 0.25 }} className="side-panel fixed right-0 top-0 bottom-0 w-full sm:w-[720px] bg-white shadow-2xl z-[101] border-l border-border/50 flex flex-col overflow-y-auto">
              <div className="flex items-center justify-between p-6 border-b border-border/50 shrink-0">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-brand/10 rounded-lg"><FileText className="w-5 h-5 text-brand-strong" /></div>
                  <div>
                    <h3 className="text-xl font-bold font-heading text-foreground">Candidate Numbers</h3>
                    <p className="text-sm text-muted-foreground mt-0.5">Counts for the profiles that match your filters.</p>
                  </div>
                </div>
                <button onClick={() => setShowSummaryModal(false)} className="p-2 rounded-xl hover:bg-secondary text-muted-foreground transition-colors"><X className="w-5 h-5" /></button>
              </div>
              <div className="p-6 overflow-y-auto space-y-6">
                <div className="flex flex-col items-start gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <button onClick={() => setSelectedDateRange("last_7_days")} className={`min-h-9 py-1.5 px-4 text-sm rounded-xl transition-all ${selectedDateRange === 'last_7_days' ? 'font-bold bg-secondary border border-border/50 text-foreground shadow-sm' : 'font-medium bg-white border border-border/50 hover:bg-secondary text-muted-foreground'}`}>Last 7 Days</button>
                    <button onClick={() => setSelectedDateRange("this_month")} className={`min-h-9 py-1.5 px-4 text-sm rounded-xl transition-all ${selectedDateRange === 'this_month' ? 'font-bold bg-secondary border border-border/50 text-foreground shadow-sm' : 'font-medium bg-white border border-border/50 hover:bg-secondary text-muted-foreground'}`}>This Month</button>
                    <button onClick={() => setSelectedDateRange("all")} className={`min-h-9 py-1.5 px-4 text-sm rounded-xl transition-all ${selectedDateRange === 'all' ? 'font-bold bg-secondary border border-border/50 text-foreground shadow-sm' : 'font-medium bg-white border border-border/50 hover:bg-secondary text-muted-foreground'}`}>All Time</button>
                    <button onClick={() => setSelectedDateRange("custom")} className={`min-h-9 py-1.5 px-4 text-sm rounded-xl transition-all ${selectedDateRange === 'custom' ? 'font-bold bg-secondary border border-border/50 text-foreground shadow-sm' : 'font-medium bg-white border border-border/50 hover:bg-secondary text-muted-foreground'}`}>Custom Range</button>
                  </div>

                  <div className={`flex items-center h-[42px] bg-white border border-border/50 rounded-xl overflow-hidden shadow-sm ${selectedDateRange !== 'custom' ? 'opacity-60' : ''}`}>
                    <input aria-label="From date" type="date" disabled={selectedDateRange !== 'custom'} value={customFrom} onChange={(e) => setCustomFrom(e.target.value)} className="px-3 h-full text-sm outline-none text-foreground bg-transparent w-[135px]" />
                    <div className="px-3 text-xs font-bold text-muted-foreground bg-secondary/30 h-full flex items-center border-x border-border/50">to</div>
                    <input aria-label="To date" type="date" disabled={selectedDateRange !== 'custom'} value={customTo} onChange={(e) => setCustomTo(e.target.value)} className="px-3 h-full text-sm outline-none text-foreground bg-transparent w-[135px]" />
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {[
                    { label: "Profiles Received", value: summaryStats.received, tone: "text-foreground" },
                    { label: "Interviews Done", value: summaryStats.completed, tone: "text-foreground" },
                    { label: "Interviews Booked", value: summaryStats.scheduled, tone: "text-foreground" },
                    { label: "Rated 3 or More", value: summaryStats.rating3Plus, tone: "text-emerald-700" },
                    { label: "Rated 2.5 to 2.9", value: summaryStats.rating25To29, tone: "text-amber-700" },
                    { label: "Did Not Join", value: summaryStats.noResponse, tone: "text-rose-700" },
                  ].map((c) => (
                    <div key={c.label} className="rounded-xl border border-border/50 bg-white p-4">
                      <p className={`text-2xl font-bold font-heading ${c.tone}`}>{c.value}</p>
                      <p className="text-xs font-semibold text-muted-foreground mt-1">{c.label}</p>
                    </div>
                  ))}
                </div>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Escalations Modal */}
      <AnimatePresence>
        {showEscalationModal && (
          <>
            <motion.div
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              onClick={() => setShowEscalationModal(false)}
              className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[100]"
            />
            <motion.div
              initial={{ x: "100%" }} animate={{ x: 0 }} exit={{ x: "100%" }} transition={{ type: "tween", duration: 0.25 }}
              className="side-panel fixed right-0 top-0 bottom-0 w-full sm:w-[480px] bg-white shadow-2xl z-[101] border-l border-border/50 flex flex-col overflow-y-auto"
            >
              <div className="flex items-center justify-between p-6 border-b border-border/50 shrink-0">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-rose-50 rounded-lg"><AlertCircle className="w-5 h-5 text-rose-600" /></div>
                  <div>
                    <h3 className="text-xl font-bold font-heading text-foreground">Escalations</h3>
                    <p className="text-sm text-muted-foreground mt-0.5">See past escalations or raise a new one.</p>
                  </div>
                </div>
                <button type="button" aria-label="Close" onClick={() => setShowEscalationModal(false)} className="p-2 rounded-xl hover:bg-secondary text-muted-foreground transition-colors">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div role="tablist" className="px-6 flex gap-6 border-b border-slate-100 shrink-0">
                <button
                  type="button"
                  role="tab"
                  aria-selected={escalationTab === "history"}
                  onClick={() => setEscalationTab("history")}
                  className={cn("py-4 text-sm font-bold border-b-2 transition-colors", escalationTab === "history" ? "border-primary text-primary" : "border-transparent text-slate-900 hover:text-brand-strong")}
                >
                  History
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={escalationTab === "add"}
                  onClick={() => { setEscalationError(""); setEscalationTab("add"); }}
                  className={cn("py-4 text-sm font-bold border-b-2 transition-colors flex items-center gap-1.5", escalationTab === "add" ? "border-primary text-primary" : "border-transparent text-slate-900 hover:text-brand-strong")}
                >
                  <Plus className="w-4 h-4" /> Raise Escalation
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
                            <span className={cn("px-2.5 py-1 text-[10px] font-bold rounded-lg", item.status === "Resolved" ? "bg-emerald-100 text-emerald-700" : item.status === "High" ? "bg-rose-100 text-rose-700" : "bg-amber-100 text-amber-700")}>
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
                        <span className="block text-sm font-bold text-slate-900 mb-2">Priority</span>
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
                        
                      </div>

                      <div>
                        <label htmlFor="adp-esc-date" className="block text-sm font-bold text-slate-900 mb-2">Next Follow-Up Date</label>
                        <input
                          id="adp-esc-date"
                          type="date"
                          value={escalationFollowUpDate}
                          onChange={(e) => setEscalationFollowUpDate(e.target.value)}
                          className="w-full bg-white border border-slate-200 rounded-xl px-4 h-[42px] text-sm font-medium"
                          required
                        />
                      </div>
                    </div>

                    <div>
                      <label htmlFor="adp-esc-comments" className="block text-sm font-bold text-slate-900 mb-2">Comments</label>
                      <textarea
                        id="adp-esc-comments"
                        value={escalationComments}
                        onChange={(e) => setEscalationComments(e.target.value)}
                        placeholder="Describe the escalation details..."
                        rows={4}
                        className="w-full bg-white border border-slate-200 rounded-xl px-4 py-3 text-sm font-medium resize-none"
                        required
                      />
                    </div>

                    {escalationError && <p role="alert" className="text-xs font-semibold text-rose-600 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2">{escalationError}</p>}
                    <div className="pt-2 flex gap-3">
                      <button type="button" onClick={() => setEscalationTab("history")} className="min-h-9 py-1.5 px-4 text-sm flex-1 font-bold text-slate-900 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl transition-colors">Cancel</button>
                      <button type="submit" className="min-h-9 py-1.5 px-4 text-sm flex-1 font-bold text-white bg-primary hover:bg-primary/90 rounded-xl transition-colors shadow-sm shadow-primary/20">Save Escalation</button>
                    </div>
                  </form>
                )}
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      <AdminTriagePanel
        open={triageOpen}
        onOpenChange={setTriageOpen}
        title="Quick Summary"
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
