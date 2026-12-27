import { useState, useEffect, useMemo, useCallback } from "react";
import { useSearchParams } from "react-router-dom";
import { CANDIDATE_VIEWS, candidateMatches, QuickViewBar, useQuickView, type CandidateFact } from "./QuickView";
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
  RotateCcw,
  Users,
  Send,
  CalendarCheck,
  ThumbsUp,
  ThumbsDown,
} from "lucide-react";
import { MoreMenu } from "./MoreMenu";
import { HelperGroup } from "./AccountManagerAITools";
import { SearchableSelect } from "./SearchableSelect";
import {
  fetchCandidateProfilesPool,
  fetchLookupOptions,
  updateCandidateStatusInDb,
  fetchAuditHistory,
  openStoredResume,
  recordProfileView,
  appendAuditHistory,
  resolveVendorContext,
  resolveVendorRecruiterContext,
  storeResume,
} from "../lib/portalData";
import { AdminBriefingCard, AdminTriagePanel } from "./SuperAdminAIComponents";
import { ResumeFill } from "./VendorAIComponents";
import { FitCheckPanel, NotSelectedCard, PrepNotePanel, ResumeTips } from "./AgencyAITools";
import { ClipboardCheck, Target } from "lucide-react";
import { useAuth } from "../lib/auth";
import { supabase, type AuditHistoryRow } from "../../lib/supabase";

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

/** Stages of the bar at the top of the list. */
const STAGES = [
  { key: "all", label: "All", icon: Users, test: (_s: string) => true },
  { key: "sent", label: "Sent", icon: Send, test: (st: string) => st === "Pending Review" || st === "Shortlisted" || st === "Applied" },
  { key: "booked", label: "Interview Booked", icon: CalendarCheck, test: (st: string) => st === "Interview Scheduled" || st === "In Progress" || st === "Scheduled" },
  { key: "selected", label: "Selected", icon: ThumbsUp, test: (st: string) => st === "Selected" || st === "Hired" },
  { key: "rejected", label: "Rejected", icon: ThumbsDown, test: (st: string) => st === "Rejected" || st === "Client Rejected" },
] as const;
type StageKey = (typeof STAGES)[number]["key"];

const STATUS_CHIP: Record<string, string> = {
  Selected: "bg-emerald-50 text-emerald-700 border-emerald-200",
  Hired: "bg-emerald-50 text-emerald-700 border-emerald-200",
  Rejected: "bg-rose-50 text-rose-700 border-rose-200",
  "Interview Scheduled": "bg-blue-50 text-brand-strong border-blue-200",
  "In Progress": "bg-indigo-50 text-indigo-700 border-indigo-200",
  Shortlisted: "bg-amber-50 text-amber-700 border-amber-200",
};
const chipFor = (status: string) => STATUS_CHIP[status] || "bg-slate-50 text-slate-900 border-slate-200";

const EMPTY_FORM = { fullName: "", email: "", phone: "", experienceYears: "3", skillId: "", cityId: "", jobId: "", notes: "" };
const MAX_RESUME_MB = 5;

/** What changes between the agency owner and one of its recruiters. */
const ROLE = {
  vendor: {
    actor: "Vendor",
    mineLabel: "Agency",
    subtitle: "Send candidates, book interviews and follow every candidate you sent.",
    scope: "vendor_profiles",
    csv: "vendor-profiles",
    statusAction: "vendor_status_update",
  },
  recruiter: {
    actor: "Vendor Recruiter",
    mineLabel: "Mine",
    subtitle: "Send candidates, book interviews and check if your candidates are ready.",
    scope: "vendor_recruiter_profiles",
    csv: "vendor-recruiter-profiles",
    statusAction: "self_registered",
  },
} as const;

type AgencyCtx = { vendorId: string | null; agencyName: string; recruiterName: string; assignedJobCode: string };

export default function AgencyProfilesPage({ role }: { role: "vendor" | "recruiter" }) {
  const R = ROLE[role];
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const urlJobCode = searchParams.get("jobCode") || "";
  const quick = useQuickView(CANDIDATE_VIEWS);

  const [vendorCtx, setVendorCtx] = useState<AgencyCtx | null>(null);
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

  // Filters. The list changes as soon as one is picked.
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [primarySkill, setPrimarySkill] = useState("");
  const [jobCodeFilter, setJobCodeFilter] = useState(urlJobCode);
  const [isRatedOnly, setIsRatedOnly] = useState(false);
  const [scopeFilter, setScopeFilter] = useState<"all" | "agency">("all");
  const [stage, setStage] = useState<StageKey>("all");
  const [query, setQuery] = useState("");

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
  const [submitForm, setSubmitForm] = useState({ ...EMPTY_FORM });
  const [submitTouched, setSubmitTouched] = useState<Record<string, boolean>>({});
  const [sendAnother, setSendAnother] = useState(false);
  const [resumeFile, setResumeFile] = useState<File | null>(null);
  const [submitError, setSubmitError] = useState("");

  const loadProfiles = useCallback(async () => {
    setIsLoading(true);
    setErrorMsg("");
    try {
      let ctx: AgencyCtx;
      if (role === "vendor") {
        const v = await resolveVendorContext(user?.id, user?.email);
        ctx = { vendorId: v.vendorId, agencyName: v.companyName, recruiterName: "", assignedJobCode: "" };
      } else {
        const r = await resolveVendorRecruiterContext(user?.id, user?.email);
        ctx = { vendorId: r.vendorId, agencyName: r.vendorName, recruiterName: r.recruiterName, assignedJobCode: r.assignedJobCode };
      }
      setVendorCtx(ctx);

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
          facts: {
            rawStatus: p.rawStatus || "",
            createdDate: p.createdDate || "",
            interviews: (groupedInts[p.id] ?? []).map((i: any) => ({ at: i.scheduledAt, status: i.status, rating: i.rating === "-" ? null : Number(i.rating) })),
          } as CandidateFact,
          // Who the dashboard counts as this agency's or this recruiter's, for a list opened with ?mine=1.
          countedAsMine:
            Boolean(ctx.vendorId && p.vendorId === ctx.vendorId) ||
            (role === "vendor"
              ? Boolean(ctx.agencyName && (p.vendorSource || "").toLowerCase().includes(ctx.agencyName.toLowerCase()))
              : Boolean(ctx.recruiterName && (p.recruiter || "").toLowerCase() === ctx.recruiterName.toLowerCase()) ||
                Boolean(ctx.assignedJobCode && p.jobCode === ctx.assignedJobCode)),
          isAgencyProfile:
            role === "vendor"
              ? Boolean(ctx.vendorId && p.vendorId === ctx.vendorId) ||
                Boolean(ctx.agencyName && (p.vendorSource || "").toLowerCase().includes(ctx.agencyName.toLowerCase()))
              : Boolean(ctx.recruiterName && (p.recruiter || "").toLowerCase().includes(ctx.recruiterName.toLowerCase())) ||
                Boolean(ctx.assignedJobCode && p.jobCode === ctx.assignedJobCode),
        }))
      );
    } catch (err: any) {
      setErrorMsg(err?.message || "Failed to load profiles.");
    } finally {
      setIsLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, user?.email, urlJobCode, role]);

  useEffect(() => {
    void loadProfiles();
  }, [loadProfiles]);

  useEffect(() => {
    setCurrentPage(1);
  }, [fromDate, toDate, primarySkill, jobCodeFilter, isRatedOnly, scopeFilter, stage, query, quick.show]);

  const agencyCount = useMemo(
    () => profiles.filter((p) => p.isAgencyProfile).length,
    [profiles]
  );

  /** The next booked interview of a candidate, if any. */
  const nextInterviewOf = (profile: any) =>
    (interviewsByCandidate[profile.dbId] ?? [])
      .filter((i: any) => i.status === "scheduled" && i.scheduledAt && Date.parse(i.scheduledAt) > Date.now())
      .sort((a: any, b: any) => Date.parse(a.scheduledAt) - Date.parse(b.scheduledAt))[0];

  /** Everything but the stage, so the stage counts follow the other filters. */
  const baseProfiles = useMemo(() => {
    const q = query.trim().toLowerCase();
    return profiles.filter((p) => {
      if (scopeFilter === "agency" && !p.isAgencyProfile) return false;
      const matchSkill = primarySkill ? p.primarySkill === primarySkill : true;
      const matchJobCode = jobCodeFilter ? (p.jobCode || "").toLowerCase().includes(jobCodeFilter.toLowerCase()) : true;
      const matchRated = isRatedOnly ? p.numericRating >= 4.0 : true;
      const matchDate =
        (!fromDate || (p.interviewDate && p.interviewDate >= fromDate)) &&
        (!toDate || (p.interviewDate && p.interviewDate <= toDate));
      const matchQuery = !q || [p.name, p.id, p.primarySkill, p.jobCode, p.designation].some((v) => String(v ?? "").toLowerCase().includes(q));
      const matchQuick =
        (!quick.show || candidateMatches(quick.show, p.facts, quick.from, quick.to)) && (!quick.mine || p.countedAsMine);
      return matchSkill && matchJobCode && matchRated && matchDate && matchQuery && matchQuick;
    });
  }, [profiles, scopeFilter, primarySkill, jobCodeFilter, isRatedOnly, fromDate, toDate, query, quick.show, quick.from, quick.to, quick.mine]);

  const stageCounts = useMemo(
    () => Object.fromEntries(STAGES.map((st) => [st.key, baseProfiles.filter((p) => st.test(p.status)).length])) as Record<StageKey, number>,
    [baseProfiles]
  );

  const filteredProfiles = useMemo(() => {
    const st = STAGES.find((x) => x.key === stage) ?? STAGES[0];
    return baseProfiles.filter((p) => st.test(p.status));
  }, [baseProfiles, stage]);

  const isFiltered = Boolean(fromDate || toDate || primarySkill || jobCodeFilter || isRatedOnly || scopeFilter !== "all" || stage !== "all" || query.trim() || quick.show);

  const totalPages = Math.ceil(filteredProfiles.length / itemsPerPage) || 1;
  const paginatedProfiles = filteredProfiles.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  );

  const clearFilters = () => {
    setFromDate("");
    setToDate("");
    setPrimarySkill("");
    setJobCodeFilter("");
    setIsRatedOnly(false);
    setScopeFilter("all");
    setStage("all");
    setQuery("");
    if (urlJobCode || quick.show) setSearchParams({});
  };

  const handleReload = () => void loadProfiles();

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
    a.download = `${R.csv}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    setFeedbackMsg(`Exported ${filteredProfiles.length} candidate profiles to CSV.`);
  };

  const actorName = () => (role === "vendor" ? user?.email || vendorCtx?.agencyName || "Vendor" : vendorCtx?.recruiterName || user?.email || "Vendor Recruiter");
  const whoDid = () => (role === "vendor" ? vendorCtx?.agencyName || "Vendor" : vendorCtx?.recruiterName || "Vendor Recruiter");

  // Checks for the send candidate form, shown as the person types.
  const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(submitForm.email.trim());
  const phoneDigits = submitForm.phone.replace(/\D/g, "");
  const formErrors: Record<string, string> = {
    fullName: submitForm.fullName.trim() ? "" : "Fill in the candidate's full name.",
    email: !submitForm.email.trim() ? "Fill in the candidate's email." : emailOk ? "" : "This email does not look right.",
    phone: submitForm.phone.trim() && (phoneDigits.length < 10 || phoneDigits.length > 13) ? "Use 10 to 13 digits." : "",
    resume: resumeFile && resumeFile.size > MAX_RESUME_MB * 1024 * 1024 ? `The resume must be under ${MAX_RESUME_MB} MB.` : resumeFile && !/\.(pdf|docx?)$/i.test(resumeFile.name) ? "Use a PDF or Word file." : "",
  };
  const duplicate = submitForm.email.trim() && emailOk ? profiles.find((p) => (p.email || "").toLowerCase() === submitForm.email.trim().toLowerCase()) : null;
  const showErr = (k: string) => (submitTouched[k] || submitTouched._all) && formErrors[k];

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
          notes: statusComments.trim() || `${R.actor} follow-up after marking ${newStatus}`,
          due_date: followUpDate,
          status: "pending",
        });
      }
      await appendAuditHistory({
        entityType: "candidate",
        entityId: selectedProfile.dbId,
        statusLabel: newStatus,
        followUpDate: followUpDate || null,
        notes: statusComments.trim() || `${R.actor} updated status to ${newStatus}`,
        actorName: actorName(),
      });
      await supabase.from("activity_logs").insert({
        action_type: newStatus === "Rejected" ? "candidate_rejected" : R.statusAction,
        description: `${whoDid()} updated ${selectedProfile.name} to ${newStatus}`,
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
        actorName: actorName(),
      });
      await supabase.from("activity_logs").insert({
        action_type: "interview_completed",
        description: `${whoDid()} scheduled ${scheduleConfirmData.round} for ${selectedProfile.name}`,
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
    if (Object.values(formErrors).some(Boolean)) {
      setSubmitTouched({ _all: true });
      setSubmitError("Please fix the marked fields.");
      return;
    }
    setIsSaving(true);
    try {
      let uploadedResumeUrl = "";
      if (resumeFile) {
        const cleanName = resumeFile.name.replace(/[^a-zA-Z0-9._-]/g, "_");
        const storagePath = `vendor/${vendorCtx?.vendorId || (role === "vendor" ? "shared" : "recruiter")}/${Date.now()}_${cleanName}`;
        const stored = await storeResume(storagePath, resumeFile);
        if (!stored) return;
        uploadedResumeUrl = stored;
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
          vendor_id: vendorCtx?.vendorId || null,
          vendor_source: vendorCtx?.agencyName || (role === "vendor" ? "Vendor Portal" : "Vendor Agency"),
          ...(role === "recruiter" ? { recruiter_name: vendorCtx?.recruiterName || user?.name || "Vendor Recruiter", resume_name: resumeFile?.name || null } : {}),
          job_code: chosenJob?.job_code || null,
          company_id: chosenJob?.company_id || null,
          status: "active",
          resume_url: uploadedResumeUrl || null,
        })
        .select("id")
        .single();

      if (candErr) {
        setSubmitError("Could not send this candidate. Please try again.");
        return;
      }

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
          statusLabel: role === "vendor" ? "Submitted by Vendor" : "Submitted by Recruiter",
          notes:
            submitForm.notes.trim() ||
            `Submitted by ${whoDid()}${chosenJob ? ` for ${chosenJob.job_code}` : ""}`,
          actorName: actorName(),
        });
        await supabase.from("activity_logs").insert({
          action_type: "self_registered",
          description: `${whoDid()} submitted ${submitForm.fullName.trim()}${chosenJob ? ` for ${chosenJob.job_code}` : ""}`,
          entity_id: insertedCand.id,
        });
      }

      setFeedbackMsg(`Sent ${submitForm.fullName.trim()}.`);
      // "Save and Send Another" keeps the form open, with the same job picked.
      if (!sendAnother) setIsSubmitOpen(false);
      setSubmitForm((f) => ({ ...EMPTY_FORM, jobId: sendAnother ? f.jobId : "" }));
      setSubmitTouched({});
      setResumeFile(null);
      await loadProfiles();
    } finally {
      setIsSaving(false);
    }
  };

  const selectedProfileInterviews = selectedProfile
    ? interviewsByCandidate[selectedProfile.dbId] ?? []
    : [];

  const openSend = () => {
    setSubmitError("");
    setSubmitTouched({});
    setIsSubmitOpen(true);
  };

  const rowMenu = (profile: any) => (
    <MoreMenu
      small
      up={false}
      items={[
        { label: "Book Interview", icon: CalendarPlus, onClick: () => void handleAction("Schedule Interview", profile) },
        { label: "Update Status", icon: RefreshCw, onClick: () => void handleAction("Update Status", profile) },
        { label: "Status History", icon: History, onClick: () => void handleAction("View History", profile) },
        { label: "Candidate Check", icon: Sparkles, onClick: () => setAiTriageProfile(profile) },
        { label: "Check Fit", icon: Target, onClick: () => setFitFor(profile) },
        { label: "Help Prepare", icon: ClipboardCheck, onClick: () => setPrepFor(profile), hidden: !nextInterviewOf(profile) },
      ]}
    />
  );

  const detailsButton = (profile: any) => (
    <button
      type="button"
      onClick={() => void handleAction("View Details", profile)}
      aria-label={`Details for ${profile.name}`}
      className="min-h-7 py-1 px-3 text-xs inline-flex items-center gap-1 rounded-xl font-bold bg-blue-50 text-brand-strong hover:bg-blue-100 transition-colors"
    >
      <Eye className="w-3.5 h-3.5" aria-hidden="true" /> Details
    </button>
  );

  const card = (profile: any) => (
    <li key={profile.dbId} className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 flex flex-col gap-3">
      <div className="flex justify-between items-start gap-3">
        <div className="min-w-0">
          <p className="font-bold text-slate-900 truncate">{profile.name}</p>
          <p className="text-xs text-slate-900 truncate mt-0.5">
            {[profile.id, profile.designation].filter(Boolean).join(" • ")}
          </p>
        </div>
        <span className={`shrink-0 inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-bold border ${chipFor(profile.status)}`}>{profile.status}</span>
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-900">
        {profile.jobCode && <span className="font-bold text-brand-strong">{profile.jobCode}</span>}
        <span>{profile.primarySkill}</span>
        <span className="inline-flex items-center gap-1">
          <Calendar className="w-3.5 h-3.5" aria-hidden="true" />
          {profile.interviewDate && profile.interviewDate !== "Pending" ? profile.interviewDate : "No interview yet"}
        </span>
        {profile.numericRating > 0 && (
          <span className="inline-flex items-center gap-1 font-bold">
            <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" aria-hidden="true" />
            {profile.rating}
          </span>
        )}
      </div>
      <div className="flex items-center gap-2 mt-auto">
        {detailsButton(profile)}
        {rowMenu(profile)}
      </div>
    </li>
  );

  const emptyState = (
    <div className="py-12 text-center bg-white rounded-2xl border border-dashed border-slate-200 px-4">
      <Users className="w-8 h-8 mx-auto text-slate-400" aria-hidden="true" />
      <p className="font-bold text-slate-900 mt-2">
        {isLoading ? "Loading candidates..." : profiles.length ? "No candidates match" : "No candidates yet"}
      </p>
      {!isLoading && (
        <>
          <p className="text-sm text-slate-900 mt-1">
            {profiles.length ? "Try another stage or search, or clear the filters." : "Send your first candidate for one of your jobs."}
          </p>
          {profiles.length ? (
            <button type="button" onClick={clearFilters} className="mt-3 min-h-9 py-1.5 px-4 text-sm inline-flex items-center gap-2 rounded-xl font-bold bg-white border border-slate-200 text-slate-900 hover:bg-slate-50">
              <RotateCcw className="w-4 h-4" aria-hidden="true" /> Clear Filters
            </button>
          ) : (
            <button type="button" onClick={openSend} className="mt-3 min-h-9 py-1.5 px-4 text-sm inline-flex items-center gap-2 rounded-xl font-bold bg-primary text-white hover:bg-primary/90">
              <UserPlus className="w-4 h-4" aria-hidden="true" /> Send Candidate
            </button>
          )}
        </>
      )}
    </div>
  );

  return (
    <div className="w-full space-y-6 pb-8">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold font-heading text-foreground">All Profiles</h1>
          <p className="text-slate-900 mt-1 text-sm">{R.subtitle}</p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={handleReload}
            title="Reload"
            aria-label="Reload"
            className="w-9 h-9 flex items-center justify-center bg-white border border-slate-200 text-slate-900 rounded-xl hover:bg-slate-50 transition-colors"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? "animate-spin" : ""}`} aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="min-h-9 py-1.5 px-4 text-sm inline-flex items-center gap-2 bg-white text-slate-900 border border-slate-200 hover:bg-slate-50 font-bold rounded-xl transition-colors"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-600" aria-hidden="true" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={openSend}
            className="min-h-9 py-1.5 px-4 text-sm inline-flex items-center gap-2 bg-primary text-white font-bold rounded-xl shadow-sm hover:bg-primary/90 transition-colors"
          >
            <UserPlus className="w-4 h-4" aria-hidden="true" />
            Send Candidate
          </button>
        </div>
      </div>

      {errorMsg && (
        <div role="alert" className="flex items-center gap-2 px-4 py-3 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-sm font-medium">
          <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{errorMsg}</span>
        </div>
      )}

      {feedbackMsg && (
        <div role="status" className="flex items-center justify-between gap-2 px-4 py-3 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-sm font-medium">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{feedbackMsg}</span>
          </div>
          <button type="button" onClick={() => setFeedbackMsg("")} className="text-xs font-bold underline">
            Dismiss
          </button>
        </div>
      )}

      <HelperGroup>
        <AdminBriefingCard
          title="Summary of your candidates"
          subtitle="A short summary of the candidates you sent, feedback still due and what to follow up"
          scope={R.scope}
          summaryData={{
            agency: vendorCtx?.agencyName || "Vendor Agency",
            ...(role === "recruiter" ? { assignedJobCode: vendorCtx?.assignedJobCode || "None" } : {}),
            totalVisible: filteredProfiles.length,
            ownCount: agencyCount,
            statusBreakdown: filteredProfiles.reduce((acc: Record<string, number>, p) => {
              acc[p.status] = (acc[p.status] || 0) + 1;
              return acc;
            }, {}),
            topRatedCount: filteredProfiles.filter((p) => p.numericRating >= 4.0).length,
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
        <NotSelectedCard vendorId={vendorCtx?.vendorId ?? null} recruiterName={role === "recruiter" ? vendorCtx?.recruiterName || undefined : undefined} />
      </HelperGroup>

      {/* Stage bar: picking a stage filters the list */}
      <div className="flex flex-wrap gap-2 bg-white p-3 rounded-2xl border border-slate-200 shadow-sm" role="group" aria-label="Show candidates by stage">
        {STAGES.map((st) => (
          <button
            key={st.key}
            type="button"
            aria-pressed={stage === st.key}
            onClick={() => setStage(st.key)}
            className={`flex items-center gap-2.5 px-3.5 py-2 rounded-xl border text-left transition-colors ${
              stage === st.key ? "bg-blue-50 border-primary/40 text-brand-strong" : "bg-white border-slate-200 text-slate-900 hover:bg-slate-50"
            }`}
          >
            <st.icon className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span className="text-lg font-bold font-heading leading-none">{stageCounts[st.key]}</span>
            <span className="text-xs font-bold">{st.label}</span>
          </button>
        ))}
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
        <div className="flex flex-wrap items-center gap-3">
          <label className="relative flex-1 min-w-[220px]">
            <span className="sr-only">Search candidates</span>
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by name, ID, skill or job code"
              className="w-full h-9 pl-9 pr-3 rounded-xl border border-slate-200 bg-white text-sm text-slate-900 outline-none focus:ring-2 focus:ring-primary/20"
            />
          </label>
          <div className="w-full sm:w-44 shrink-0 relative z-40">
            <SearchableSelect
              value={primarySkill}
              onChange={setPrimarySkill}
              options={[{ value: "", label: "All Skills" }, ...skillsList.map((sk) => ({ value: sk.name, label: sk.name }))]}
              placeholder="Primary Skill"
              className="h-9"
            />
          </div>
          <input
            type="text"
            aria-label="Job code"
            placeholder="Job Code"
            value={jobCodeFilter}
            onChange={(e) => setJobCodeFilter(e.target.value)}
            className="w-32 bg-white border border-slate-200 rounded-xl px-3 h-9 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20"
          />
          <div className="flex bg-slate-100 p-1 rounded-xl shrink-0 ml-auto" role="group" aria-label="View">
            <button
              type="button"
              onClick={() => setViewMode("card")}
              aria-pressed={viewMode === "card"}
              className={`p-1.5 rounded-lg flex items-center justify-center transition-all ${viewMode === "card" ? "bg-white text-primary shadow-sm" : "text-slate-900"}`}
              title="Card View"
              aria-label="Card View"
            >
              <LayoutGrid className="w-4 h-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode("grid")}
              aria-pressed={viewMode === "grid"}
              className={`p-1.5 rounded-lg flex items-center justify-center transition-all ${viewMode === "grid" ? "bg-white text-primary shadow-sm" : "text-slate-900"}`}
              title="List View"
              aria-label="List View"
            >
              <List className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 shrink-0">
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              aria-label="Interview from"
              className="w-[140px] bg-white border border-slate-200 rounded-xl px-3 h-9 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20"
            />
            <span className="text-slate-900 text-sm">to</span>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              aria-label="Interview to"
              className="w-[140px] bg-white border border-slate-200 rounded-xl px-3 h-9 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20"
            />
          </div>
          <label className="flex items-center gap-2 cursor-pointer h-9 px-1 text-sm font-bold text-slate-900 select-none shrink-0">
            <input type="checkbox" checked={isRatedOnly} onChange={(e) => setIsRatedOnly(e.target.checked)} className="w-4 h-4 rounded accent-brand" />
            Rated 4 or More
          </label>
          <button
            type="button"
            aria-pressed={scopeFilter === "agency"}
            onClick={() => setScopeFilter((prev) => (prev === "all" ? "agency" : "all"))}
            className={`min-h-7 py-1 px-3 text-xs rounded-xl font-bold border inline-flex items-center gap-1.5 transition-colors shrink-0 ${
              scopeFilter === "agency" ? "bg-primary text-white border-primary" : "bg-white text-slate-900 border-slate-200 hover:bg-slate-50"
            }`}
          >
            <Building2 className="w-3.5 h-3.5" aria-hidden="true" />
            {scopeFilter === "agency" ? `${R.mineLabel} (${agencyCount})` : `Everyone (${profiles.length})`}
          </button>
          {isFiltered && (
            <button type="button" onClick={clearFilters} className="min-h-7 py-1 px-3 text-xs inline-flex items-center gap-1.5 rounded-xl font-bold bg-white border border-slate-200 text-slate-900 hover:bg-slate-50">
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" /> Clear Filters
            </button>
          )}
          <p className="text-sm text-slate-900 sm:ml-auto">{filteredProfiles.length} of {profiles.length} candidates</p>
        </div>
      </div>

      {!isLoading && <QuickViewBar kind="candidate" show={quick.show} from={quick.from} to={quick.to} count={filteredProfiles.length} onClear={quick.clear} />}

      {/* List: a table on wide screens if picked, cards otherwise */}
      {filteredProfiles.length === 0 ? (
        emptyState
      ) : (
        <>
          {viewMode === "grid" && (
            <div className="hidden md:block bg-white rounded-2xl border border-slate-200 shadow-sm">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 text-slate-900 text-xs font-bold border-b border-slate-200">
                  <tr>
                    <th className="px-5 py-3 rounded-tl-2xl">Candidate</th>
                    <th className="px-5 py-3">Skill</th>
                    <th className="px-5 py-3">Job Code</th>
                    <th className="px-5 py-3">Status</th>
                    <th className="px-5 py-3 text-right rounded-tr-2xl">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {paginatedProfiles.map((profile) => (
                    <tr key={profile.dbId} className="hover:bg-slate-50/50 transition-colors">
                      <td className="px-5 py-3">
                        <div className="font-bold text-slate-900">{profile.name}</div>
                        <div className="text-xs text-slate-900">{profile.id}{profile.designation ? ` • ${profile.designation}` : ""}</div>
                      </td>
                      <td className="px-5 py-3 text-slate-900">{profile.primarySkill}</td>
                      <td className="px-5 py-3 font-bold text-brand-strong text-xs">{profile.jobCode || "None"}</td>
                      <td className="px-5 py-3">
                        <span className={`inline-flex items-center px-2 py-0.5 rounded-md text-xs font-bold border ${chipFor(profile.status)}`}>{profile.status}</span>
                      </td>
                      <td className="px-5 py-3">
                        <div className="flex items-center justify-end gap-2">
                          {detailsButton(profile)}
                          {rowMenu(profile)}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <ul className={`grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 ${viewMode === "grid" ? "md:hidden" : ""}`} aria-label="Candidates">
            {paginatedProfiles.map(card)}
          </ul>
        </>
      )}

      {/* Pagination */}
      {totalPages > 1 && filteredProfiles.length > 0 && (
        <div className="flex items-center justify-center sm:justify-between gap-3 bg-white px-5 py-3 rounded-2xl border border-slate-200 shadow-sm">
          <p className="hidden sm:block text-sm text-slate-900">
            Showing <span className="font-semibold">{(currentPage - 1) * itemsPerPage + 1}</span> to{" "}
            <span className="font-semibold">{Math.min(currentPage * itemsPerPage, filteredProfiles.length)}</span> of{" "}
            <span className="font-semibold">{filteredProfiles.length}</span>
          </p>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              disabled={currentPage === 1}
              aria-label="Previous Page"
              className="p-2 rounded-xl border border-slate-200 text-slate-900 disabled:opacity-40"
            >
              <ChevronLeft className="w-4 h-4" aria-hidden="true" />
            </button>
            <span className="text-xs font-bold text-slate-900 px-2 whitespace-nowrap">
              {currentPage} / {totalPages}
            </span>
            <button
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              disabled={currentPage === totalPages}
              aria-label="Next Page"
              className="p-2 rounded-xl border border-slate-200 text-slate-900 disabled:opacity-40"
            >
              <ChevronRight className="w-4 h-4" aria-hidden="true" />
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
                    {activeModal === "schedule" && "Book an Interview"}
                    {activeModal === "status" && "Update Candidate Status"}
                    {activeModal === "history" && "Status History"}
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
                  aria-label="Close"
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
                      <div className="text-xs font-bold text-slate-900 mb-1">Email & Phone</div>
                      <div className="text-sm font-medium text-slate-700">{selectedProfile.email || "—"}</div>
                      <div className="text-xs text-slate-900 mt-0.5">{selectedProfile.mobile || "—"}</div>
                    </div>
                    <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100">
                      <div className="text-xs font-bold text-slate-900 mb-1">Status & Rating</div>
                      <div className="text-sm font-bold text-slate-800 flex items-center gap-3">
                        <span>{selectedProfile.status}</span>
                        <span className="inline-flex items-center gap-1 text-rose-500">
                          <Star className="w-3.5 h-3.5 fill-rose-400" />
                          {selectedProfile.rating}
                        </span>
                      </div>
                    </div>
                    <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100">
                      <div className="text-xs font-bold text-slate-900 mb-1">Skill & Experience</div>
                      <div className="text-sm font-medium text-slate-700">
                        {selectedProfile.primarySkill} ({selectedProfile.experience || "N/A"})
                      </div>
                    </div>
                    <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100">
                      <div className="text-xs font-bold text-slate-900 mb-1">City & Job Code</div>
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
                              <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-900 text-[11px] font-bold capitalize">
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
                      placeholder="Add vendor notes or follow-up details..."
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
                              <span className="px-2.5 py-0.5 rounded-lg text-xs font-bold bg-white text-slate-900 border border-slate-200">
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
                  <h2 className="text-xl font-bold text-slate-800">Send Candidate</h2>
                  <p className="text-xs text-slate-900 mt-0.5">
                    {role === "vendor"
                      ? `Sent from ${vendorCtx?.agencyName || "your agency"} for the job you pick.`
                      : `Sent by ${vendorCtx?.recruiterName || "you"} (${vendorCtx?.agencyName || "Agency"}) for the job you pick.`}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsSubmitOpen(false)}
                  aria-label="Close"
                  className="p-2 text-slate-900 hover:text-brand-strong rounded-xl"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleSubmitCandidate} noValidate className="p-6 overflow-y-auto space-y-4">
                {submitError && (
                  <div className="px-3 py-2 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
                    {submitError}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="sc-name" className="block text-xs font-bold text-slate-700 mb-1">Full Name *</label>
                    <input
                      id="sc-name"
                      type="text"
                      value={submitForm.fullName}
                      onChange={(e) => setSubmitForm({ ...submitForm, fullName: e.target.value })}
                      onBlur={() => setSubmitTouched((t) => ({ ...t, fullName: true }))}
                      aria-invalid={Boolean(showErr("fullName"))}
                      placeholder="e.g. Priya Sharma"
                      className={`w-full px-3.5 h-[42px] bg-slate-50 border rounded-xl text-sm ${showErr("fullName") ? "border-rose-400" : "border-slate-200"}`}
                    />
                    {showErr("fullName") && <p className="text-xs text-rose-700 mt-1">{formErrors.fullName}</p>}
                  </div>
                  <div>
                    <label htmlFor="sc-email" className="block text-xs font-bold text-slate-700 mb-1">Email *</label>
                    <input
                      id="sc-email"
                      type="email"
                      value={submitForm.email}
                      onChange={(e) => setSubmitForm({ ...submitForm, email: e.target.value })}
                      onBlur={() => setSubmitTouched((t) => ({ ...t, email: true }))}
                      aria-invalid={Boolean(showErr("email"))}
                      placeholder="candidate@example.com"
                      className={`w-full px-3.5 h-[42px] bg-slate-50 border rounded-xl text-sm ${showErr("email") ? "border-rose-400" : "border-slate-200"}`}
                    />
                    {showErr("email") && <p className="text-xs text-rose-700 mt-1">{formErrors.email}</p>}
                    {!showErr("email") && duplicate && (
                      <p className="text-xs text-amber-700 mt-1">This candidate was already sent ({duplicate.id}{duplicate.jobCode ? `, ${duplicate.jobCode}` : ""}).</p>
                    )}
                  </div>
                  <div>
                    <label htmlFor="sc-phone" className="block text-xs font-bold text-slate-700 mb-1">Mobile Phone</label>
                    <input
                      id="sc-phone"
                      type="tel"
                      value={submitForm.phone}
                      onChange={(e) => setSubmitForm({ ...submitForm, phone: e.target.value })}
                      onBlur={() => setSubmitTouched((t) => ({ ...t, phone: true }))}
                      aria-invalid={Boolean(showErr("phone"))}
                      placeholder="+91 98765 43210"
                      className={`w-full px-3.5 h-[42px] bg-slate-50 border rounded-xl text-sm ${showErr("phone") ? "border-rose-400" : "border-slate-200"}`}
                    />
                    {showErr("phone") && <p className="text-xs text-rose-700 mt-1">{formErrors.phone}</p>}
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
                  <label className="block text-xs font-bold text-slate-700 mb-1">Resume (optional, PDF or Word file, up to {MAX_RESUME_MB} MB)</label>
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
                  {formErrors.resume && <p className="text-xs text-rose-700 mt-1">{formErrors.resume}</p>}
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

                <div className="pt-2 flex flex-wrap gap-2 justify-end">
                  <button
                    type="button"
                    onClick={() => setIsSubmitOpen(false)}
                    className="min-h-9 py-1.5 px-4 text-sm rounded-xl border border-slate-200 font-bold text-slate-900 hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSaving}
                    onClick={() => setSendAnother(true)}
                    className="min-h-9 py-1.5 px-4 text-sm rounded-xl border border-primary/30 text-brand-strong font-bold hover:bg-blue-50 disabled:opacity-60"
                  >
                    Save and Send Another
                  </button>
                  <button
                    type="submit"
                    disabled={isSaving}
                    onClick={() => setSendAnother(false)}
                    className="min-h-9 py-1.5 px-4 text-sm rounded-xl bg-primary text-white font-bold hover:bg-primary/90 disabled:opacity-60"
                  >
                    {isSaving ? "Sending..." : "Send Candidate"}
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
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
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
