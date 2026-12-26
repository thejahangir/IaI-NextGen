import { useState, useEffect, useMemo, useCallback } from "react";
import { useSearchParams } from "react-router-dom";
import { motion, AnimatePresence } from "motion/react";
import {
  Search,
  Calendar,
  RefreshCw,
  FileSpreadsheet,
  CalendarPlus,
  History,
  Eye,
  X,
  Star,
  ChevronLeft,
  ChevronRight,
  LayoutGrid,
  List,
  User,
  Code,
  Video,
  Sparkles,
  UserPlus,
  Upload,
  ExternalLink,
  AlertCircle,
  CheckCircle2,
  Building2,
} from "lucide-react";
import { SearchableSelect } from "../../components/SearchableSelect";
import {
  fetchCandidateProfilesPool,
  fetchLookupOptions,
  updateCandidateStatusInDb,
  fetchAuditHistory,
  openStoredResume,
  recordProfileView,
  appendAuditHistory,
  resolveVendorRecruiterContext,
  type VendorRecruiterContext,
  storeResume,
} from "../../lib/portalData";
import { AdminBriefingCard, AdminTriagePanel } from "../../components/SuperAdminAIComponents";
import { ResumeFill } from "../../components/VendorAIComponents";
import { FitCheckPanel, NotSelectedCard, PrepNotePanel, ResumeTips } from "../../components/AgencyAITools";
import { ClipboardCheck, Target } from "lucide-react";
import { useAuth } from "../../lib/auth";
import { supabase, type AuditHistoryRow } from "../../../lib/supabase";

const STATUS_OPTIONS = [
  "Pending Review",
  "Shortlisted",
  "Interview Scheduled",
  "In Progress",
  "Selected",
  "Hired",
  "Rejected",
];

const ROUND_OPTIONS = ["L1 Technical", "L2 Technical", "System Design", "Managerial / HR"];

export default function VendorRecruiterAllProfiles() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const urlJobCode = searchParams.get("jobCode") || "";

  const [recruiterCtx, setRecruiterCtx] = useState<VendorRecruiterContext | null>(null);
  const [profiles, setProfiles] = useState<any[]>([]);
  const [interviewsByCandidate, setInterviewsByCandidate] = useState<Record<string, any[]>>({});
  const [skillsList, setSkillsList] = useState<{ id: string; name: string }[]>([]);
  const [citiesList, setCitiesList] = useState<{ id: string; name: string }[]>([]);
  const [jobsList, setJobsList] = useState<{ id: string; job_code: string; title: string; company_id: string | null }[]>([]);
  const [interviewersList, setInterviewersList] = useState<{ id: string; full_name: string }[]>([]);

  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [feedbackMsg, setFeedbackMsg] = useState("");

  // Filters
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [primarySkill, setPrimarySkill] = useState("");
  const [jobCodeFilter, setJobCodeFilter] = useState(urlJobCode);
  const [isRatedOnly, setIsRatedOnly] = useState(false);
  const [scopeFilter, setScopeFilter] = useState<"all" | "mine">("all");

  // Active Filters
  const [activeFromDate, setActiveFromDate] = useState("");
  const [activeToDate, setActiveToDate] = useState("");
  const [activePrimarySkill, setActivePrimarySkill] = useState("");
  const [activeJobCodeFilter, setActiveJobCodeFilter] = useState(urlJobCode);
  const [activeIsRatedOnly, setActiveIsRatedOnly] = useState(false);

  // View & Pagination
  const [viewMode, setViewMode] = useState<"card" | "grid">("card");
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 9;

  // Modals
  const [selectedProfile, setSelectedProfile] = useState<any | null>(null);
  const [activeModal, setActiveModal] = useState<"details" | "schedule" | "status" | "history" | null>(null);
  const [aiTriageProfile, setAiTriageProfile] = useState<any | null>(null);
  const [fitFor, setFitFor] = useState<any | null>(null);
  const [prepFor, setPrepFor] = useState<any | null>(null);

  // Status Modal State
  const [newStatus, setNewStatus] = useState("");
  const [followUpDate, setFollowUpDate] = useState("");
  const [statusComments, setStatusComments] = useState("");

  // History Modal State
  const [historyRows, setHistoryRows] = useState<AuditHistoryRow[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  // Schedule Modal State
  const [scheduleRound, setScheduleRound] = useState("L1 Technical");
  const [scheduleDate, setScheduleDate] = useState("");
  const [scheduleTime, setScheduleTime] = useState("11:00");
  const [scheduleInterviewerId, setScheduleInterviewerId] = useState("");
  const [scheduleMeetingLink, setScheduleMeetingLink] = useState("");
  const [scheduleConfirmData, setScheduleConfirmData] = useState<{ round: string } | null>(null);

  // Submit Candidate Modal State
  const [isSubmitOpen, setIsSubmitOpen] = useState(Boolean(urlJobCode));
  const [submitForm, setSubmitForm] = useState({
    fullName: "",
    email: "",
    phone: "",
    experienceYears: "3",
    skillId: "",
    cityId: "",
    jobId: "",
    notes: "",
  });
  const [resumeFile, setResumeFile] = useState<File | null>(null);
  const [submitError, setSubmitError] = useState("");

  const loadProfiles = useCallback(async () => {
    setIsLoading(true);
    setErrorMsg("");
    try {
      const ctx = await resolveVendorRecruiterContext(user?.id, user?.email);
      setRecruiterCtx(ctx);

      const [pool, lookups, intRes, intvwrRes] = await Promise.all([
        fetchCandidateProfilesPool(),
        fetchLookupOptions(),
        supabase
          ? supabase
              .from("interviews")
              .select(
                "id, candidate_id, round_name, scheduled_at, status, rating, meeting_link, recording_url, scores, did_well, work_on, feedback, interviewer:interviewers(full_name)"
              )
              .order("scheduled_at", { ascending: false })
          : Promise.resolve({ data: [], error: null } as any),
        supabase
          ? supabase.from("interviewer_directory").select("id, full_name").order("full_name")
          : Promise.resolve({ data: [], error: null } as any),
      ]);

      if (intRes.error) setErrorMsg(intRes.error.message);
      if (intvwrRes.error) setErrorMsg((prev) => prev || intvwrRes.error.message);

      setSkillsList((lookups.skills ?? []).map((s: any) => ({ id: s.id, name: s.name })));
      setCitiesList((lookups.cities ?? []).map((c: any) => ({ id: c.id, name: c.name })));
      setJobsList(
        (lookups.jobs ?? []).map((j: any) => ({
          id: j.id,
          job_code: j.job_code || "REQ",
          title: j.title,
          company_id: j.company_id ?? null,
        }))
      );
      setInterviewersList(intvwrRes.data ?? []);

      if (urlJobCode) {
        const matchedJob = (lookups.jobs ?? []).find(
          (j: any) => (j.job_code || "").toLowerCase() === urlJobCode.toLowerCase()
        );
        if (matchedJob) {
          setSubmitForm((prev) => ({ ...prev, jobId: prev.jobId || matchedJob.id }));
        }
      }

      const groupedInts: Record<string, any[]> = {};
      (intRes.data ?? []).forEach((row: any) => {
        if (!row.candidate_id) return;
        if (!groupedInts[row.candidate_id]) groupedInts[row.candidate_id] = [];
        const interviewerObj = Array.isArray(row.interviewer) ? row.interviewer[0] : row.interviewer;
        groupedInts[row.candidate_id].push({
          id: row.id,
          round: row.round_name || "Technical Round",
          scheduledAt: row.scheduled_at || "",
          date: row.scheduled_at ? new Date(row.scheduled_at).toLocaleString() : "Pending",
          status: row.status || "scheduled",
          rating: row.rating != null ? String(row.rating) : "-",
          link: row.meeting_link || "",
          recordingUrl: row.recording_url || "",
          interviewer: interviewerObj?.full_name || "Assigned Panel",
          feedback: row.feedback || "",
          didWell: row.did_well || "",
          workOn: row.work_on || "",
        });
      });
      setInterviewsByCandidate(groupedInts);

      setProfiles(
        pool.map((p: any) => ({
          id: p.shortId,
          dbId: p.id,
          name: p.name,
          email: p.email,
          mobile: p.mobile,
          designation: p.designation,
          experience: p.experience,
          experienceYears: p.experienceYears,
          city: p.city,
          recruiter: p.recruiter,
          interviewDate: p.interviewDate,
          rating: p.numericRating ? p.numericRating.toFixed(1) : "0.0",
          numericRating: p.numericRating || 0,
          status: p.status === "Applied" ? "Pending Review" : p.status,
          primarySkill: p.primarySkill,
          skillId: p.skillId,
          skills: p.skills,
          companyId: p.companyId,
          companyName: p.companyName,
          jobCode: p.jobCode,
          vendorId: p.vendorId || null,
          vendorSource: p.vendorSource || "",
          meetingUrl: p.meetingUrl,
          recordingUrl: p.recordingUrl,
          resumeUrl: p.resumeUrl || "",
          isMyScope:
            Boolean(ctx.vendorId && p.vendorId === ctx.vendorId) ||
            Boolean(
              ctx.recruiterName &&
                (p.recruiter || "").toLowerCase().includes(ctx.recruiterName.toLowerCase())
            ) ||
            Boolean(ctx.assignedJobCode && p.jobCode === ctx.assignedJobCode),
        }))
      );
    } catch (err: any) {
      setErrorMsg(err?.message || "Failed to load profiles.");
    } finally {
      setIsLoading(false);
    }
  }, [user?.id, user?.email, urlJobCode]);

  useEffect(() => {
    void loadProfiles();
  }, [loadProfiles]);

  useEffect(() => {
    setCurrentPage(1);
  }, [activeFromDate, activeToDate, activePrimarySkill, activeJobCodeFilter, activeIsRatedOnly, scopeFilter]);

  const myScopeCount = useMemo(
    () => profiles.filter((p) => p.isMyScope).length,
    [profiles]
  );

  /** The next booked interview of a candidate, if any. */
  const nextInterviewOf = (profile: any) =>
    (interviewsByCandidate[profile.dbId] ?? [])
      .filter((i: any) => i.status === "scheduled" && i.scheduledAt && Date.parse(i.scheduledAt) > Date.now())
      .sort((a: any, b: any) => Date.parse(a.scheduledAt) - Date.parse(b.scheduledAt))[0];

  const filteredProfiles = useMemo(() => {
    return profiles.filter((p) => {
      if (scopeFilter === "mine" && !p.isMyScope) return false;
      const matchSkill = activePrimarySkill ? p.primarySkill === activePrimarySkill : true;
      const matchJobCode = activeJobCodeFilter
        ? (p.jobCode || "").toLowerCase().includes(activeJobCodeFilter.toLowerCase())
        : true;
      const matchRated = activeIsRatedOnly ? p.numericRating >= 4.0 : true;
      const matchDate =
        (!activeFromDate || (p.interviewDate && p.interviewDate >= activeFromDate)) &&
        (!activeToDate || (p.interviewDate && p.interviewDate <= activeToDate));
      return matchSkill && matchJobCode && matchRated && matchDate;
    });
  }, [
    profiles,
    scopeFilter,
    activePrimarySkill,
    activeJobCodeFilter,
    activeIsRatedOnly,
    activeFromDate,
    activeToDate,
  ]);

  const totalPages = Math.ceil(filteredProfiles.length / itemsPerPage) || 1;
  const paginatedProfiles = filteredProfiles.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  );

  const handleSearch = () => {
    setActiveFromDate(fromDate);
    setActiveToDate(toDate);
    setActivePrimarySkill(primarySkill);
    setActiveJobCodeFilter(jobCodeFilter);
    setActiveIsRatedOnly(isRatedOnly);
  };

  const handleReload = () => {
    setFromDate("");
    setToDate("");
    setPrimarySkill("");
    setJobCodeFilter("");
    setIsRatedOnly(false);
    setActiveFromDate("");
    setActiveToDate("");
    setActivePrimarySkill("");
    setActiveJobCodeFilter("");
    setActiveIsRatedOnly(false);
    setScopeFilter("all");
    if (urlJobCode) setSearchParams({});
    void loadProfiles();
  };

  const handleExportCsv = () => {
    const headers = [
      "Candidate ID",
      "Name",
      "Email",
      "Mobile",
      "Designation",
      "Primary Skill",
      "Job Code",
      "Status",
      "Rating",
      "Interview Date",
      "Recruiter",
    ];
    const escapeCsv = (val: any) => `"${String(val ?? "").replace(/"/g, '""')}"`;
    const rows = filteredProfiles.map((p) =>
      [
        p.id,
        p.name,
        p.email,
        p.mobile,
        p.designation,
        p.primarySkill,
        p.jobCode,
        p.status,
        p.rating,
        p.interviewDate,
        p.recruiter,
      ]
        .map(escapeCsv)
        .join(",")
    );
    const csv = [headers.join(","), ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `vendor-recruiter-profiles-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    setFeedbackMsg(`Exported ${filteredProfiles.length} candidate profiles to CSV.`);
  };

  const handleAction = async (action: string, profile: any) => {
    setSelectedProfile(profile);
    if (action === "View Details") {
      setActiveModal("details");
      recordProfileView({ candidate: profile.dbId });
    } else if (action === "Schedule Interview") {
      setScheduleRound("L1 Technical");
      setScheduleDate(new Date().toISOString().slice(0, 10));
      setScheduleTime("11:00");
      setScheduleInterviewerId(interviewersList[0]?.id || "");
      setScheduleMeetingLink("");
      setActiveModal("schedule");
    } else if (action === "Update Status") {
      setNewStatus(profile.status || "Pending Review");
      setFollowUpDate("");
      setStatusComments("");
      setActiveModal("status");
    } else if (action === "View History") {
      setActiveModal("history");
      setHistoryLoading(true);
      try {
        const rows = await fetchAuditHistory("candidate", profile.dbId);
        setHistoryRows(rows);
      } finally {
        setHistoryLoading(false);
      }
    }
  };

  const handleStatusSave = async () => {
    if (!selectedProfile?.dbId || !newStatus || !supabase) return;
    setIsSaving(true);
    setErrorMsg("");
    try {
      if (!(await updateCandidateStatusInDb(selectedProfile.dbId, newStatus))) return;
      if (followUpDate) {
        await supabase.from("follow_ups").insert({
          entity_type: "candidate",
          entity_id: selectedProfile.dbId,
          title: `Follow up: ${selectedProfile.name} (${newStatus})`,
          notes: statusComments.trim() || `Recruiter follow-up after marking ${newStatus}`,
          due_date: followUpDate,
          status: "pending",
        });
      }
      await appendAuditHistory({
        entityType: "candidate",
        entityId: selectedProfile.dbId,
        statusLabel: newStatus,
        followUpDate: followUpDate || null,
        notes: statusComments.trim() || `Vendor Recruiter updated status to ${newStatus}`,
        actorName: recruiterCtx?.recruiterName || user?.email || "Vendor Recruiter",
      });
      await supabase.from("activity_logs").insert({
        action_type: newStatus === "Rejected" ? "candidate_rejected" : "self_registered",
        description: `${recruiterCtx?.recruiterName || "Vendor Recruiter"} updated ${selectedProfile.name} status to ${newStatus}`,
        entity_id: selectedProfile.dbId,
      });
      setFeedbackMsg(`Updated ${selectedProfile.name} to ${newStatus}.`);
      await loadProfiles();
      setSelectedProfile(null);
      setActiveModal(null);
    } finally {
      setIsSaving(false);
    }
  };

  const executeScheduleRound = async () => {
    if (!supabase || !selectedProfile?.dbId || !scheduleConfirmData) return;
    setIsSaving(true);
    setErrorMsg("");
    try {
      const isoDt = scheduleDate
        ? new Date(`${scheduleDate}T${scheduleTime || "11:00"}:00`).toISOString()
        : new Date().toISOString();

      const matchedJob = jobsList.find((j) => j.job_code === selectedProfile.jobCode);
      const { error: intErr } = await supabase.from("interviews").insert({
        candidate_id: selectedProfile.dbId,
        interviewer_id: scheduleInterviewerId || interviewersList[0]?.id || null,
        company_id: selectedProfile.companyId || matchedJob?.company_id || null,
        skill_id: selectedProfile.skillId || skillsList[0]?.id || null,
        round_name: scheduleConfirmData.round,
        scheduled_at: isoDt,
        meeting_link: scheduleMeetingLink.trim() || null,
        status: "scheduled",
      });

      if (intErr) return;

      // Already saved above: stopping here would add it twice on the next try.
      await updateCandidateStatusInDb(selectedProfile.dbId, "Interview Scheduled");
      await appendAuditHistory({
        entityType: "candidate",
        entityId: selectedProfile.dbId,
        statusLabel: "Interview Scheduled",
        notes: `Scheduled ${scheduleConfirmData.round} on ${scheduleDate} ${scheduleTime}`,
        actorName: recruiterCtx?.recruiterName || user?.email || "Vendor Recruiter",
      });
      await supabase.from("activity_logs").insert({
        action_type: "interview_completed",
        description: `${recruiterCtx?.recruiterName || "Vendor Recruiter"} scheduled ${scheduleConfirmData.round} for ${selectedProfile.name}`,
        entity_id: selectedProfile.dbId,
      });

      setScheduleConfirmData(null);
      setFeedbackMsg(`Scheduled ${scheduleConfirmData.round} for ${selectedProfile.name}.`);
      await loadProfiles();
    } finally {
      setIsSaving(false);
    }
  };

  const handleSubmitCandidate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError("");
    if (!supabase) return;
    if (!submitForm.fullName.trim() || !submitForm.email.trim()) {
      setSubmitError("Candidate full name and email are required.");
      return;
    }
    setIsSaving(true);
    try {
      let uploadedResumeUrl = "";
      let uploadedResumeName = "";
      if (resumeFile) {
        const cleanName = resumeFile.name.replace(/[^a-zA-Z0-9._-]/g, "_");
        const storagePath = `vendor/${recruiterCtx?.vendorId || "recruiter"}/${Date.now()}_${cleanName}`;
        const stored = await storeResume(storagePath, resumeFile);
        if (!stored) return;
        uploadedResumeUrl = stored;
        uploadedResumeName = resumeFile.name;
      }

      const chosenJob = jobsList.find((j) => j.id === submitForm.jobId);
      const chosenSkill = skillsList.find((s) => s.id === submitForm.skillId) || skillsList[0];

      const { data: insertedCand, error: candErr } = await supabase
        .from("candidates")
        .insert({
          full_name: submitForm.fullName.trim(),
          email: submitForm.email.trim(),
          phone: submitForm.phone.trim() || null,
          primary_skill_id: chosenSkill?.id || null,
          city_id: submitForm.cityId || citiesList[0]?.id || null,
          experience_years: Number(submitForm.experienceYears) || 0,
          registration_source: "referral",
          vendor_id: recruiterCtx?.vendorId || null,
          vendor_source: recruiterCtx?.vendorName || "Vendor Agency",
          recruiter_name: recruiterCtx?.recruiterName || user?.name || "Vendor Recruiter",
          job_code: chosenJob?.job_code || null,
          company_id: chosenJob?.company_id || null,
          status: "active",
          resume_url: uploadedResumeUrl || null,
          resume_name: uploadedResumeName || null,
        })
        .select("id")
        .single();

      if (candErr) return;

      if (chosenJob?.id) {
        // Already saved above: stopping here would add it twice on the next try.
        await supabase.from("applications").insert({
          job_id: chosenJob.id,
          candidate_email: submitForm.email.trim(),
          candidate_name: submitForm.fullName.trim(),
          skills: chosenSkill?.name ? [chosenSkill.name] : [],
          status: "Applied",
        });
      }

      if (insertedCand?.id) {
        await appendAuditHistory({
          entityType: "candidate",
          entityId: insertedCand.id,
          statusLabel: "Submitted by Recruiter",
          notes:
            submitForm.notes.trim() ||
            `Submitted by ${recruiterCtx?.recruiterName || "Vendor Recruiter"}${chosenJob ? ` for ${chosenJob.job_code}` : ""}`,
          actorName: recruiterCtx?.recruiterName || user?.email || "Vendor Recruiter",
        });
        await supabase.from("activity_logs").insert({
          action_type: "self_registered",
          description: `${recruiterCtx?.recruiterName || "Vendor Recruiter"} submitted ${submitForm.fullName.trim()}${chosenJob ? ` for ${chosenJob.job_code}` : ""}`,
          entity_id: insertedCand.id,
        });
      }

      setFeedbackMsg(`Submitted ${submitForm.fullName.trim()}.`);
      setIsSubmitOpen(false);
      setSubmitForm({
        fullName: "",
        email: "",
        phone: "",
        experienceYears: "3",
        skillId: "",
        cityId: "",
        jobId: "",
        notes: "",
      });
      setResumeFile(null);
      await loadProfiles();
    } finally {
      setIsSaving(false);
    }
  };

  const selectedProfileInterviews = selectedProfile
    ? interviewsByCandidate[selectedProfile.dbId] ?? []
    : [];

  return (
    <div className="w-full space-y-6 pb-8">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold font-heading text-foreground">All Profiles</h1>
          <p className="text-slate-900 mt-1 text-sm font-medium">
            Submit candidates, arrange interviews and check if candidates are ready
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <button
            type="button"
            onClick={() => setIsSubmitOpen(true)}
            className="min-h-9 py-1.5 px-4 text-sm inline-flex items-center gap-2 bg-primary text-white font-bold rounded-xl shadow-sm hover:bg-primary/90 transition-colors"
          >
            <UserPlus className="w-4 h-4" />
            Add / Submit Profile
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="min-h-9 py-1.5 px-4 text-sm inline-flex items-center gap-2 bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 font-bold rounded-xl transition-colors"
          >
            <FileSpreadsheet className="w-4 h-4" />
            Export CSV
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="flex items-center gap-2 px-4 py-3 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-sm font-medium">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {feedbackMsg && (
        <div className="flex items-center justify-between gap-2 px-4 py-3 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-sm font-medium">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{feedbackMsg}</span>
          </div>
          <button type="button" onClick={() => setFeedbackMsg("")} className="text-xs font-bold underline">
            Dismiss
          </button>
        </div>
      )}

      {/* Gemini AI Recruiter Pipeline Briefing */}
      <AdminBriefingCard
        title="Summary of your candidates and follow-ups"
        subtitle="A short summary of your submitted candidates, interview results and urgent follow-ups"
        scope="vendor_recruiter_profiles"
        summaryData={{
          agency: recruiterCtx?.vendorName || "Vendor Agency",
          assignedJobCode: recruiterCtx?.assignedJobCode || "None",
          totalVisible: filteredProfiles.length,
          myScopeCount,
          statusBreakdown: filteredProfiles.reduce((acc: Record<string, number>, p) => {
            acc[p.status] = (acc[p.status] || 0) + 1;
            return acc;
          }, {}),
          // Names stay on this device: the summary only needs a label for each person.
          sampleCandidates: filteredProfiles.slice(0, 6).map((p, i) => ({
            candidate: `Candidate ${i + 1}`,
            skill: p.primarySkill,
            status: p.status,
            rating: p.rating,
            jobCode: p.jobCode,
          })),
        }}
      />

      <NotSelectedCard vendorId={recruiterCtx?.vendorId ?? null} recruiterName={recruiterCtx?.recruiterName || undefined} />

      {/* Toolbar / Filter Panel */}
      <div className="flex flex-col xl:flex-row gap-4 items-center justify-between bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
        <div className="flex flex-wrap items-center gap-3 w-full xl:w-auto flex-1">
          <div className="flex items-center gap-2 shrink-0">
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="w-[135px] bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-primary/20 h-[42px]"
              title="From Date"
            />
            <span className="text-slate-900 font-medium text-sm">to</span>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="w-[135px] bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-primary/20 h-[42px]"
              title="To Date"
            />
          </div>

          <div className="w-full sm:w-44 shrink-0 relative z-40">
            <SearchableSelect
              value={primarySkill}
              onChange={setPrimarySkill}
              options={[
                { value: "", label: "All Skills" },
                ...skillsList.map((s) => ({ value: s.name, label: s.name })),
              ]}
              placeholder="Primary Skill"
              className="h-[42px]"
            />
          </div>

          <input
            type="text"
            placeholder="Job Code..."
            value={jobCodeFilter}
            onChange={(e) => setJobCodeFilter(e.target.value)}
            className="w-32 bg-slate-50 border border-slate-200 rounded-xl px-3 h-[42px] text-sm font-medium focus:outline-none focus:ring-2 focus:ring-primary/20"
          />

          <label className="flex items-center gap-2 cursor-pointer h-[42px] px-2 text-sm font-bold text-slate-700 select-none shrink-0">
            <input
              type="checkbox"
              checked={isRatedOnly}
              onChange={(e) => setIsRatedOnly(e.target.checked)}
              className="w-4 h-4 text-primary bg-slate-100 border-slate-300 rounded"
            />
            Rated (4.0+)
          </label>

          <button
            type="button"
            onClick={() => setScopeFilter((prev) => (prev === "all" ? "mine" : "all"))}
            className={`min-h-7 py-1 px-3 text-xs rounded-xl font-bold border inline-flex items-center gap-1.5 transition-colors shrink-0 ${
              scopeFilter === "mine"
                ? "bg-primary text-white border-primary"
                : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
            }`}
          >
            <Building2 className="w-3.5 h-3.5" />
            {scopeFilter === "mine" ? `Mine (${myScopeCount})` : `All Pool (${profiles.length})`}
          </button>

          <div className="flex items-center gap-2">
            <button
              onClick={handleReload}
              className="w-9 h-9 flex items-center justify-center bg-slate-100 text-slate-900 hover:text-brand-strong rounded-xl transition-all hover:bg-slate-200 shrink-0"
              title="Reload Data"
            >
              <RefreshCw className={`w-4 h-4 ${isLoading ? "animate-spin" : ""}`} />
            </button>
            <button
              onClick={handleSearch}
              className="min-h-9 py-1.5 px-4 text-sm bg-primary text-white font-bold rounded-xl flex justify-center items-center gap-2 shadow-sm hover:bg-primary/90 transition-colors shrink-0"
            >
              <Search className="w-4 h-4" />
              Search
            </button>
          </div>
        </div>

        <div className="flex bg-slate-100 p-1 rounded-xl shrink-0">
          <button
            onClick={() => setViewMode("card")}
            className={`p-2 rounded-lg flex items-center justify-center transition-all ${
              viewMode === "card" ? "bg-white text-primary shadow-sm" : "text-slate-900 hover:text-brand-strong"
            }`}
            title="Card View"
          >
            <LayoutGrid className="w-5 h-5" />
          </button>
          <button
            onClick={() => setViewMode("grid")}
            className={`p-2 rounded-lg flex items-center justify-center transition-all ${
              viewMode === "grid" ? "bg-white text-primary shadow-sm" : "text-slate-900 hover:text-brand-strong"
            }`}
            title="Grid View"
          >
            <List className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Grid / Table View */}
      {viewMode === "grid" ? (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 text-slate-900 font-bold border-b border-slate-200">
                <tr>
                  <th className="px-6 py-4">Name</th>
                  <th className="px-6 py-4">Designation / Skill</th>
                  <th className="px-6 py-4">Job Code</th>
                  <th className="px-6 py-4">Status</th>
                  <th className="px-6 py-4 text-center">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {paginatedProfiles.map((profile) => (
                  <tr key={profile.dbId} className="hover:bg-slate-50/50 transition-colors">
                    <td className="px-6 py-4 font-bold text-slate-800">{profile.name}</td>
                    <td className="px-6 py-4 font-medium text-slate-900">
                      {profile.designation} · {profile.primarySkill}
                    </td>
                    <td className="px-6 py-4 font-semibold text-primary text-xs">
                      {profile.jobCode || "—"}
                    </td>
                    <td className="px-6 py-4">
                      <span className="inline-flex items-center px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider bg-slate-100 text-slate-700">
                        {profile.status}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center justify-center gap-1.5">
                        <button
                          onClick={() => void handleAction("View Details", profile)}
                          className="p-1.5 rounded-lg text-emerald-600 bg-emerald-50 hover:bg-emerald-100"
                          title="View Details"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => void handleAction("Schedule Interview", profile)}
                          className="p-1.5 rounded-lg text-blue-600 bg-blue-50 hover:bg-blue-100"
                          title="Schedule Interview"
                        >
                          <CalendarPlus className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => void handleAction("Update Status", profile)}
                          className="p-1.5 rounded-lg text-amber-600 bg-amber-50 hover:bg-amber-100"
                          title="Update Status"
                        >
                          <RefreshCw className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => void handleAction("View History", profile)}
                          className="p-1.5 rounded-lg text-slate-900 bg-slate-100 hover:bg-slate-200"
                          title="View History"
                        >
                          <History className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => setAiTriageProfile(profile)}
                          className="p-1.5 rounded-lg text-indigo-600 bg-indigo-50 hover:bg-indigo-100"
                          title="Quick check"
                        >
                          <Sparkles className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => setFitFor(profile)}
                          className="p-1.5 rounded-lg text-emerald-700 bg-emerald-50 hover:bg-emerald-100"
                          title="Is This Candidate a Good Fit"
                        >
                          <Target className="w-4 h-4" />
                        </button>
                        {nextInterviewOf(profile) && (
                          <button
                            onClick={() => setPrepFor(profile)}
                            className="p-1.5 rounded-lg text-amber-700 bg-amber-50 hover:bg-amber-100"
                            title="Help My Candidate Prepare"
                          >
                            <ClipboardCheck className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
                {!isLoading && filteredProfiles.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-6 py-8 text-center text-slate-900">
                      No profiles found matching your filters.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
          {paginatedProfiles.map((profile, index) => (
            <motion.div
              key={profile.dbId}
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: index * 0.03 }}
              className="bg-white rounded-2xl border border-slate-100 shadow-sm hover:shadow-md transition-shadow p-5 flex flex-col relative overflow-hidden"
            >
              <div className="flex justify-between items-start mb-3">
                <div className="min-w-0 pr-3 flex-1">
                  <div className="flex items-center gap-2">
                    <h3 className="text-lg font-bold text-slate-800 truncate">{profile.name}</h3>
                    {profile.jobCode && (
                      <span className="px-2 py-0.5 rounded-md bg-primary/10 text-primary text-[10px] font-bold">
                        {profile.jobCode}
                      </span>
                    )}
                  </div>
                  <p className="text-sm font-medium text-slate-900 truncate mt-0.5">
                    {profile.designation}
                  </p>
                </div>
                <div className="flex flex-col items-end gap-1.5 shrink-0">
                  <span className="inline-flex items-center px-2.5 py-1 rounded-xl text-[10px] font-bold uppercase tracking-wider bg-slate-100 text-slate-700">
                    {profile.status}
                  </span>
                  <div className="flex items-center gap-1">
                    <Star className="w-3.5 h-3.5 fill-rose-400 text-rose-400" />
                    <span className="text-xs font-bold text-rose-500">{profile.rating}</span>
                  </div>
                </div>
              </div>

              <div className="space-y-2 mt-auto pt-3 border-t border-slate-100 text-xs text-slate-900 font-medium">
                <div className="flex items-center gap-2">
                  <Calendar className="w-3.5 h-3.5 text-slate-900 shrink-0" />
                  <span>Interview Date: {profile.interviewDate || "Not scheduled"}</span>
                </div>
                <div className="flex items-center gap-2">
                  <User className="w-3.5 h-3.5 text-slate-900 shrink-0" />
                  <span className="truncate">Recruiter: {profile.recruiter || "Agency"}</span>
                </div>
                <div className="flex items-center gap-2">
                  <Code className="w-3.5 h-3.5 text-slate-900 shrink-0" />
                  <span className="truncate">Primary Skill: {profile.primarySkill}</span>
                </div>
              </div>

              <div className="flex items-center gap-1.5 mt-4 pt-3 border-t border-slate-100">
                <button
                  onClick={() => void handleAction("View Details", profile)}
                  className="p-2 rounded-xl text-slate-900 bg-slate-100 hover:bg-slate-200 transition-all"
                  title="View Details"
                >
                  <Eye className="w-4 h-4" />
                </button>
                <button
                  onClick={() => void handleAction("Schedule Interview", profile)}
                  className="min-h-7 py-1 px-3 text-xs flex-1 flex items-center justify-center gap-1 rounded-xl text-blue-600 bg-blue-50 hover:bg-blue-100 font-bold"
                >
                  <CalendarPlus className="w-3.5 h-3.5" />
                  Schedule
                </button>
                <button
                  onClick={() => void handleAction("Update Status", profile)}
                  className="min-h-7 py-1 px-3 text-xs flex-1 flex items-center justify-center gap-1 rounded-xl text-emerald-600 bg-emerald-50 hover:bg-emerald-100 font-bold"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Status
                </button>
                <button
                  onClick={() => void handleAction("View History", profile)}
                  className="p-2 rounded-xl text-slate-900 bg-slate-100 hover:bg-slate-200 transition-all"
                  title="View History"
                >
                  <History className="w-4 h-4" />
                </button>
                <button
                  onClick={() => setAiTriageProfile(profile)}
                  className="p-2 rounded-xl text-indigo-600 bg-indigo-50 hover:bg-indigo-100 transition-all"
                  title="Candidate check"
                >
                  <Sparkles className="w-4 h-4" />
                </button>
              </div>
              <div className="flex items-center gap-1.5 mt-2">
                <button
                  onClick={() => setFitFor(profile)}
                  className="min-h-7 py-1 px-3 text-xs flex-1 flex items-center justify-center gap-1 rounded-xl text-emerald-700 bg-emerald-50 hover:bg-emerald-100 font-bold"
                  title="Is This Candidate a Good Fit"
                >
                  <Target className="w-3.5 h-3.5" />
                  Check Fit
                </button>
                {nextInterviewOf(profile) && (
                  <button
                    onClick={() => setPrepFor(profile)}
                    className="min-h-7 py-1 px-3 text-xs flex-1 flex items-center justify-center gap-1 rounded-xl text-amber-700 bg-amber-50 hover:bg-amber-100 font-bold"
                    title="Help My Candidate Prepare"
                  >
                    <ClipboardCheck className="w-3.5 h-3.5" />
                    Help Prepare
                  </button>
                )}
              </div>
            </motion.div>
          ))}
          {!isLoading && filteredProfiles.length === 0 && (
            <div className="col-span-full py-12 text-center text-slate-900 bg-white rounded-3xl border border-dashed border-slate-200">
              <p className="font-semibold text-slate-700">No profiles found matching your filters.</p>
              <button
                type="button"
                onClick={() => setIsSubmitOpen(true)}
                className="min-h-7 py-1 px-3 text-xs mt-3 inline-flex items-center gap-1.5 rounded-xl bg-primary text-white font-bold"
              >
                <UserPlus className="w-3.5 h-3.5" />
                Submit First Candidate
              </button>
            </div>
          )}
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && filteredProfiles.length > 0 && (
        <div className="flex items-center justify-between bg-white px-5 py-3 rounded-2xl border border-slate-200 shadow-sm">
          <p className="text-sm text-slate-900">
            Showing{" "}
            <span className="font-semibold text-slate-800">{(currentPage - 1) * itemsPerPage + 1}</span> to{" "}
            <span className="font-semibold text-slate-800">
              {Math.min(currentPage * itemsPerPage, filteredProfiles.length)}
            </span>{" "}
            of <span className="font-semibold text-slate-800">{filteredProfiles.length}</span>
          </p>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              disabled={currentPage === 1}
              className="p-2 rounded-xl border border-slate-200 text-slate-900 disabled:opacity-40"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="text-xs font-bold text-slate-900 px-2">
              {currentPage} / {totalPages}
            </span>
            <button
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              disabled={currentPage === totalPages}
              className="p-2 rounded-xl border border-slate-200 text-slate-900 disabled:opacity-40"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Profile Action Modals */}
      <AnimatePresence>
        {activeModal && selectedProfile && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => {
                setSelectedProfile(null);
                setActiveModal(null);
              }}
              className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm"
            />

            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 12 }}
              className={`relative w-full bg-white rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh] ${
                activeModal === "history" || activeModal === "schedule"
                  ? "max-w-4xl"
                  : activeModal === "status"
                  ? "max-w-lg"
                  : "max-w-2xl"
              }`}
            >
              <div className="px-6 py-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/70 shrink-0">
                <div>
                  <h2 className="text-xl font-bold text-slate-800">
                    {activeModal === "details" && "Profile Details"}
                    {activeModal === "schedule" && "Interview Rounds & Scheduling"}
                    {activeModal === "status" && "Update Candidate Status"}
                    {activeModal === "history" && "Candidate Audit Timeline"}
                  </h2>
                  <p className="text-sm font-medium text-slate-900 mt-0.5">
                    {selectedProfile.name} • {selectedProfile.designation}
                  </p>
                </div>
                <button
                  onClick={() => {
                    setSelectedProfile(null);
                    setActiveModal(null);
                  }}
                  className="p-2 text-slate-900 hover:text-brand-strong hover:bg-slate-100 rounded-xl"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Details Modal Body */}
              {activeModal === "details" && (
                <div className="p-6 space-y-4 overflow-y-auto">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100">
                      <div className="text-xs font-bold text-slate-900 uppercase mb-1">Email & Phone</div>
                      <div className="text-sm font-medium text-slate-700">{selectedProfile.email || "—"}</div>
                      <div className="text-xs text-slate-900 mt-0.5">{selectedProfile.mobile || "—"}</div>
                    </div>
                    <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100">
                      <div className="text-xs font-bold text-slate-900 uppercase mb-1">Status & Rating</div>
                      <div className="text-sm font-bold text-slate-800 flex items-center gap-3">
                        <span>{selectedProfile.status}</span>
                        <span className="inline-flex items-center gap-1 text-rose-500">
                          <Star className="w-3.5 h-3.5 fill-rose-400" />
                          {selectedProfile.rating}
                        </span>
                      </div>
                    </div>
                    <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100">
                      <div className="text-xs font-bold text-slate-900 uppercase mb-1">Skill & Experience</div>
                      <div className="text-sm font-medium text-slate-700">
                        {selectedProfile.primarySkill} ({selectedProfile.experience || "N/A"})
                      </div>
                    </div>
                    <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100">
                      <div className="text-xs font-bold text-slate-900 uppercase mb-1">City & Job Code</div>
                      <div className="text-sm font-medium text-slate-700">
                        {selectedProfile.city || "Remote"} · {selectedProfile.jobCode || "General Pool"}
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-3 pt-2">
                    {selectedProfile.resumeUrl && (
                      <button
                        type="button"
                        onClick={() => openStoredResume(selectedProfile.resumeUrl).catch((err: Error) => setErrorMsg(err.message))}
                        className="min-h-7 py-1 px-3 text-xs inline-flex items-center gap-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        Open Resume
                      </button>
                    )}
                    {selectedProfile.recordingUrl && (
                      <a
                        href={selectedProfile.recordingUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="min-h-7 py-1 px-3 text-xs inline-flex items-center gap-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold"
                      >
                        <Video className="w-3.5 h-3.5" />
                        Watch Interview Recording
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setAiTriageProfile(selectedProfile);
                        setActiveModal(null);
                      }}
                      className="min-h-7 py-1 px-3 text-xs inline-flex items-center gap-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      Run a Quick Check
                    </button>
                  </div>
                </div>
              )}

              {/* Schedule Modal Body */}
              {activeModal === "schedule" && (
                <div className="p-6 overflow-y-auto space-y-6">
                  <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 space-y-4">
                    <h3 className="text-sm font-bold text-slate-800">Schedule New Interview Round</h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                      <SearchableSelect
                        value={scheduleRound}
                        onChange={setScheduleRound}
                        options={ROUND_OPTIONS.map((r) => ({ value: r, label: r }))}
                        placeholder="Round"
                        className="h-[40px]"
                      />
                      <input
                        type="date"
                        value={scheduleDate}
                        onChange={(e) => setScheduleDate(e.target.value)}
                        className="bg-white border border-slate-200 rounded-xl px-3 h-[40px] text-sm font-medium"
                      />
                      <input
                        type="time"
                        value={scheduleTime}
                        onChange={(e) => setScheduleTime(e.target.value)}
                        className="bg-white border border-slate-200 rounded-xl px-3 h-[40px] text-sm font-medium"
                      />
                      <SearchableSelect
                        value={scheduleInterviewerId}
                        onChange={setScheduleInterviewerId}
                        options={interviewersList.map((iv) => ({
                          value: iv.id,
                          label: iv.full_name,
                        }))}
                        placeholder="Select Interviewer"
                        className="h-[40px]"
                      />
                    </div>
                    <div className="flex flex-col sm:flex-row gap-3">
                      <input
                        type="url"
                        placeholder="Optional video meeting URL (https://...)"
                        value={scheduleMeetingLink}
                        onChange={(e) => setScheduleMeetingLink(e.target.value)}
                        className="flex-1 bg-white border border-slate-200 rounded-xl px-3 h-[40px] text-sm"
                      />
                      <button
                        type="button"
                        onClick={() => setScheduleConfirmData({ round: scheduleRound })}
                        className="min-h-9 py-1.5 px-4 text-sm rounded-xl bg-primary text-white font-bold hover:bg-primary/90 inline-flex items-center justify-center gap-1.5"
                      >
                        <CalendarPlus className="w-4 h-4" />
                        Schedule Round
                      </button>
                    </div>
                  </div>

                  <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
                    <table className="w-full text-sm text-left">
                      <thead className="bg-slate-50 text-slate-900 font-bold border-b border-slate-200">
                        <tr>
                          <th className="px-5 py-3">Round</th>
                          <th className="px-5 py-3">Scheduled</th>
                          <th className="px-5 py-3">Interviewer</th>
                          <th className="px-5 py-3">Status</th>
                          <th className="px-5 py-3">Meeting / Rating</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {selectedProfileInterviews.map((round) => (
                          <tr key={round.id} className="hover:bg-slate-50/50">
                            <td className="px-5 py-3.5 font-bold text-slate-800">{round.round}</td>
                            <td className="px-5 py-3.5 text-slate-900 text-xs">{round.date}</td>
                            <td className="px-5 py-3.5 text-slate-900">{round.interviewer}</td>
                            <td className="px-5 py-3.5">
                              <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[11px] font-bold uppercase">
                                {round.status}
                              </span>
                            </td>
                            <td className="px-5 py-3.5 flex items-center gap-2">
                              {round.link ? (
                                <a
                                  href={round.link}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="p-1.5 bg-blue-50 text-blue-600 rounded-lg"
                                  title="Join Meeting"
                                >
                                  <Video className="w-4 h-4" />
                                </a>
                              ) : (
                                <span className="text-slate-900 text-xs">No link</span>
                              )}
                              {round.rating !== "-" && (
                                <span className="inline-flex items-center gap-1 text-xs font-bold text-rose-500">
                                  <Star className="w-3.5 h-3.5 fill-rose-400" />
                                  {round.rating}
                                </span>
                              )}
                            </td>
                          </tr>
                        ))}
                        {selectedProfileInterviews.length === 0 && (
                          <tr>
                            <td colSpan={5} className="px-5 py-6 text-center text-slate-900 text-xs">
                              No interview rounds recorded yet for this candidate.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Status Modal Body */}
              {activeModal === "status" && (
                <div className="p-6 space-y-5 overflow-y-auto">
                  <div className="space-y-1.5">
                    <label className="text-sm font-bold text-slate-700">
                      Status <span className="text-rose-500">*</span>
                    </label>
                    <SearchableSelect
                      options={STATUS_OPTIONS.map((s) => ({ value: s, label: s }))}
                      value={newStatus}
                      onChange={setNewStatus}
                      placeholder="Select new status..."
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-sm font-bold text-slate-700">Next Follow-Up Date</label>
                    <input
                      type="date"
                      value={followUpDate}
                      onChange={(e) => setFollowUpDate(e.target.value)}
                      className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-sm font-bold text-slate-700">Comments</label>
                    <textarea
                      value={statusComments}
                      onChange={(e) => setStatusComments(e.target.value)}
                      placeholder="Add recruiter notes or follow-up details..."
                      className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm min-h-[100px] resize-none"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={handleStatusSave}
                    className="min-h-9 py-1.5 px-4 text-sm w-full bg-primary text-white font-bold rounded-xl hover:bg-primary/90 disabled:opacity-60 flex items-center justify-center gap-2"
                  >
                    <RefreshCw className={`w-4 h-4 ${isSaving ? "animate-spin" : ""}`} />
                    {isSaving ? "Saving..." : "Update Status"}
                  </button>
                </div>
              )}

              {/* History Modal Body */}
              {activeModal === "history" && (
                <div className="p-6 overflow-y-auto min-h-[260px]">
                  {historyLoading ? (
                    <p className="text-sm text-slate-900 text-center py-8">Loading change history...</p>
                  ) : historyRows.length === 0 ? (
                    <p className="text-sm text-slate-900 text-center py-8">
                      No status updates logged yet for {selectedProfile.name}.
                    </p>
                  ) : (
                    <div className="relative pl-6 ml-3 border-l-2 border-slate-100 space-y-5">
                      {historyRows.map((hist) => (
                        <div key={hist.id} className="relative">
                          <div className="absolute -left-[33px] top-1.5 w-3.5 h-3.5 bg-primary rounded-full ring-4 ring-white" />
                          <div className="bg-slate-50 border border-slate-100 p-4 rounded-xl">
                            <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                              <span className="px-2.5 py-0.5 rounded-lg text-xs font-bold uppercase bg-white text-slate-700 border border-slate-200">
                                {hist.status_label}
                              </span>
                              <span className="text-xs font-semibold text-slate-900">
                                {new Date(hist.created_at).toLocaleString()} · {hist.actor_name || "Portal"}
                              </span>
                            </div>
                            <p className="text-sm text-slate-900">{hist.notes}</p>
                            {hist.follow_up_date && (
                              <p className="text-xs font-semibold text-primary mt-1">
                                Follow-up scheduled: {hist.follow_up_date}
                              </p>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Submit Candidate Modal */}
      <AnimatePresence>
        {isSubmitOpen && (
          <div className="fixed inset-0 z-[105] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsSubmitOpen(false)}
              className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 12 }}
              className="relative w-full max-w-xl bg-white rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
            >
              <div className="px-6 py-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
                <div>
                  <h2 className="text-xl font-bold text-slate-800">Submit Candidate Profile</h2>
                  <p className="text-xs text-slate-900 mt-0.5">
                    Tag candidate to {recruiterCtx?.recruiterName || "your profile"} ({recruiterCtx?.vendorName || "Agency"})
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsSubmitOpen(false)}
                  className="p-2 text-slate-900 hover:text-brand-strong rounded-xl"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleSubmitCandidate} className="p-6 overflow-y-auto space-y-4">
                {submitError && (
                  <div className="px-3 py-2 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
                    {submitError}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Full Name *</label>
                    <input
                      type="text"
                      value={submitForm.fullName}
                      onChange={(e) => setSubmitForm({ ...submitForm, fullName: e.target.value })}
                      placeholder="e.g. Rohan Verma"
                      className="w-full px-3.5 h-[42px] bg-slate-50 border border-slate-200 rounded-xl text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Email *</label>
                    <input
                      type="email"
                      value={submitForm.email}
                      onChange={(e) => setSubmitForm({ ...submitForm, email: e.target.value })}
                      placeholder="candidate@example.com"
                      className="w-full px-3.5 h-[42px] bg-slate-50 border border-slate-200 rounded-xl text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Mobile Phone</label>
                    <input
                      type="tel"
                      value={submitForm.phone}
                      onChange={(e) => setSubmitForm({ ...submitForm, phone: e.target.value })}
                      placeholder="+91 98765 43210"
                      className="w-full px-3.5 h-[42px] bg-slate-50 border border-slate-200 rounded-xl text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Experience (Years)</label>
                    <input
                      type="number"
                      min={0}
                      max={40}
                      value={submitForm.experienceYears}
                      onChange={(e) => setSubmitForm({ ...submitForm, experienceYears: e.target.value })}
                      className="w-full px-3.5 h-[42px] bg-slate-50 border border-slate-200 rounded-xl text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Primary Skill</label>
                    <SearchableSelect
                      value={submitForm.skillId}
                      onChange={(val) => setSubmitForm({ ...submitForm, skillId: val })}
                      options={skillsList.map((s) => ({ value: s.id, label: s.name }))}
                      placeholder="Select skill..."
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">City</label>
                    <SearchableSelect
                      value={submitForm.cityId}
                      onChange={(val) => setSubmitForm({ ...submitForm, cityId: val })}
                      options={citiesList.map((c) => ({ value: c.id, label: c.name }))}
                      placeholder="Select city..."
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Job</label>
                  <SearchableSelect
                    value={submitForm.jobId}
                    onChange={(val) => setSubmitForm({ ...submitForm, jobId: val })}
                    options={jobsList.map((j) => ({
                      value: j.id,
                      label: `${j.job_code} - ${j.title}`,
                    }))}
                    placeholder="Select job posting..."
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Resume (optional, PDF or Word file)</label>
                  <label className="flex items-center justify-center gap-2 px-4 py-3 rounded-xl border border-dashed border-slate-300 bg-slate-50 hover:bg-slate-100 cursor-pointer text-xs font-semibold text-slate-900">
                    <Upload className="w-4 h-4 text-primary" />
                    <span>{resumeFile ? resumeFile.name : "Upload the candidate's resume"}</span>
                    <input
                      type="file"
                      accept=".pdf,.doc,.docx"
                      className="hidden"
                      onChange={(e) => setResumeFile(e.target.files?.[0] || null)}
                    />
                  </label>
                </div>

                <ResumeFill
                  file={resumeFile}
                  jobId={submitForm.jobId}
                  form={submitForm}
                  skills={skillsList}
                  cities={citiesList}
                  onFill={(changes) => setSubmitForm((f) => ({ ...f, ...changes }))}
                />

                <ResumeTips file={resumeFile} jobId={submitForm.jobId} name={submitForm.fullName} />

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Submission Notes</label>
                  <textarea
                    rows={2}
                    value={submitForm.notes}
                    onChange={(e) => setSubmitForm({ ...submitForm, notes: e.target.value })}
                    placeholder="Notice period, current CTC, or highlight notes..."
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm resize-none"
                  />
                </div>

                <div className="pt-2 flex gap-3">
                  <button
                    type="button"
                    onClick={() => setIsSubmitOpen(false)}
                    className="min-h-9 py-1.5 px-4 text-sm flex-1 rounded-xl border border-slate-200 font-bold text-slate-900 hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSaving}
                    className="min-h-9 py-1.5 px-4 text-sm flex-1 rounded-xl bg-primary text-white font-bold hover:bg-primary/90 disabled:opacity-60"
                  >
                    {isSaving ? "Submitting..." : "Submit Profile"}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Schedule Confirmation Modal */}
      <AnimatePresence>
        {scheduleConfirmData && (
          <div className="fixed inset-0 z-[120] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setScheduleConfirmData(null)}
              className="absolute inset-0 bg-slate-900/50 backdrop-blur-sm"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="relative w-full max-w-sm bg-white rounded-3xl shadow-2xl p-6 text-center"
            >
              <div className="w-14 h-14 bg-blue-50 text-blue-600 rounded-full flex items-center justify-center mx-auto mb-4">
                <CalendarPlus className="w-7 h-7" />
              </div>
              <h3 className="text-xl font-bold text-slate-800 mb-2">Confirm Schedule</h3>
              <p className="text-sm text-slate-900 mb-6">
                Schedule <span className="font-bold text-slate-800">{scheduleConfirmData.round}</span> for{" "}
                <span className="font-bold text-slate-800">{selectedProfile?.name}</span> on {scheduleDate} at{" "}
                {scheduleTime}?
              </p>
              <div className="flex gap-3">
                <button
                  onClick={() => setScheduleConfirmData(null)}
                  className="min-h-9 py-1.5 px-4 text-sm flex-1 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl"
                >
                  Cancel
                </button>
                <button
                  disabled={isSaving}
                  onClick={executeScheduleRound}
                  className="min-h-9 py-1.5 px-4 text-sm flex-1 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl disabled:opacity-60"
                >
                  {isSaving ? "Scheduling..." : "Confirm"}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <FitCheckPanel
        candidate={fitFor && { dbId: fitFor.dbId, name: fitFor.name, primarySkill: fitFor.primarySkill, experienceYears: fitFor.experienceYears, designation: fitFor.designation, resumeUrl: fitFor.resumeUrl, jobCode: fitFor.jobCode }}
        jobs={jobsList}
        onClose={() => setFitFor(null)}
      />
      <PrepNotePanel
        candidate={prepFor && (() => {
          const next = nextInterviewOf(prepFor);
          return { dbId: prepFor.dbId, name: prepFor.name, primarySkill: prepFor.primarySkill, experienceYears: prepFor.experienceYears, jobCode: prepFor.jobCode, round: next?.round || "", when: next?.date || "" };
        })()}
        onClose={() => setPrepFor(null)}
      />

      {/* Per-Candidate Quick check Panel */}
      <AdminTriagePanel
        open={Boolean(aiTriageProfile)}
        onOpenChange={(open) => {
          if (!open) setAiTriageProfile(null);
        }}
        title={aiTriageProfile ? `Candidate check · ${aiTriageProfile.name}` : "Candidate check"}
        mode="candidate"
        subject={aiTriageProfile || {}}
        subjectLabel={
          aiTriageProfile ? `${aiTriageProfile.name} (${aiTriageProfile.primarySkill})` : ""
        }
        actionLabel="Update Candidate Status"
        onApplyAction={() => {
          if (aiTriageProfile) {
            const target = aiTriageProfile;
            setAiTriageProfile(null);
            void handleAction("Update Status", target);
          }
        }}
      />
    </div>
  );
}
