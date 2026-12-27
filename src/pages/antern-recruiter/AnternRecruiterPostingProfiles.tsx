import { useState, useEffect, useMemo } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "motion/react";
import {
  Download,
  RefreshCw,
  PieChart,
  UserPlus,
  Eye,
  Calendar,
  History,
  FileText,
  Star,
  CalendarClock,
  FileEdit,
  ChevronDown,
  X,
  Clock,
  Video,
  ChevronLeft,
  ChevronRight,
  User,
  Mail,
  Phone,
  Link as LinkIcon,
  UploadCloud,
  Users,
  FileCheck,
  Target,
  AlertCircle,
  MessageSquare,
  Plus,
  Sparkles,
  Loader2,
  CheckCircle2,
  Search,
  RotateCcw,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { MoreMenu } from "../../components/MoreMenu";
import { SearchableSelect } from "../../components/SearchableSelect";
import {
  appendAuditHistory,
  fetchAuditHistory,
  recordProfileView,
  fetchCandidateProfilesPool,
  fetchEscalationsList,
  fetchLookupOptions,
  resolveClientCompany,
  updateCandidateStatusInDb,
  storeResume,
} from "../../lib/portalData";
import { useAuth } from "../../lib/auth";
import { supabase, toLocalDateString, unwrapRel } from "../../../lib/supabase";
import { callAI, useAI } from "../../lib/ai";
import { AdminBriefingCard, AdminTriagePanel } from "../../components/SuperAdminAIComponents";
import { AllRoundsNote, CandidateQuestionsPanel, PanelMemberSelect, ScheduleSuggest, type CandidateForQuestions } from "../../components/HiringTeamAITools";

import { HelperGroup } from "../../components/AccountManagerAITools";
const STATUS_COLORS: Record<string, string> = {
  Scheduled: "bg-blue-50 text-blue-600 border-blue-200",
  Pending: "bg-amber-50 text-amber-600 border-amber-200",
  "In Progress": "bg-indigo-50 text-indigo-600 border-indigo-200",
  Completed: "bg-emerald-50 text-emerald-600 border-emerald-200",
  Selected: "bg-purple-50 text-purple-600 border-purple-200",
  Rejected: "bg-rose-50 text-rose-600 border-rose-200",
};

const UPDATE_STATUS_OPTIONS = [
  "Active",
  "Confirmed",
  "In Progress",
  "Pending Review",
  "Offered",
  "Selected",
  "Interviewer Rescheduled",
  "Candidate Rescheduled",
  "JD Mismatch",
  "No Response",
  "Client Rejected",
  "Candidate Rejected",
].map((s) => ({ value: s, label: s }));

const ROUND_OPTIONS = [
  "Technical Round 1",
  "Technical Round 2",
  "System Design",
  "Managerial Round",
  "HR Round",
].map((r) => ({ value: r, label: r }));

const TIME_SLOTS = [
  { label: "10:00 AM", hour: 10, min: 0 },
  { label: "11:30 AM", hour: 11, min: 30 },
  { label: "02:00 PM", hour: 14, min: 0 },
  { label: "04:00 PM", hour: 16, min: 0 },
];

export default function AnternRecruiterPostingProfiles() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [profiles, setProfiles] = useState<any[]>([]);
  const [escalationHistory, setEscalationHistory] = useState<any[]>([]);
  const [vendorOptions, setVendorOptions] = useState<{ value: string; label: string }[]>([]);
  const [interviewers, setInterviewers] = useState<Array<{ id: string; full_name: string }>>([]);
  const [postingMeta, setPostingMeta] = useState<{ id: string; companyId: string | null; title: string } | null>(null);
  const [clientCompanyId, setClientCompanyId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [banner, setBanner] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const aiDraft = useAI("Unable to generate escalation draft right now.");

  // Modals state
  const [viewProfileModal, setViewProfileModal] = useState<any>(null);
  const [questionsFor, setQuestionsFor] = useState<CandidateForQuestions | null>(null);
  const [summaryModalOpen, setSummaryModalOpen] = useState(false);
  const [addCandidateModalOpen, setAddCandidateModalOpen] = useState(false);

  // Quick check state
  const [triageOpen, setTriageOpen] = useState(false);
  const [triageProfile, setTriageProfile] = useState<any>(null);

  // Status Modal form state
  const [statusModalOpen, setStatusModalOpen] = useState(false);
  const [selectedStatusProfile, setSelectedStatusProfile] = useState<any>(null);
  const [statusUpdateData, setStatusUpdateData] = useState({ status: "", nextFollowUp: "", comments: "" });
  const [isConfirmingStatusUpdate, setIsConfirmingStatusUpdate] = useState(false);

  // Schedule Modal form state
  const [scheduleModalOpen, setScheduleModalOpen] = useState(false);
  const [selectedScheduleProfile, setSelectedScheduleProfile] = useState<any>(null);
  const [isRescheduling, setIsRescheduling] = useState(false);
  const [isConfirmingReschedule, setIsConfirmingReschedule] = useState(false);
  const [rescheduleData, setRescheduleData] = useState({
    date: "",
    time: "10:00 AM",
    interviewerId: "",
    roundName: "Technical Round 1",
    meetingLink: "",
    panelId: "",
  });
  const [panelReady, setPanelReady] = useState(false);

  // History Modal form state
  const [historyModalOpen, setHistoryModalOpen] = useState(false);
  const [selectedHistoryProfile, setSelectedHistoryProfile] = useState<any>(null);
  const [historyRows, setHistoryRows] = useState<any[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyPage, setHistoryPage] = useState(1);
  const historyItemsPerPage = 5;

  // Add Candidate form state
  const [addName, setAddName] = useState("");
  const [addEmail, setAddEmail] = useState("");
  const [addMobile, setAddMobile] = useState("");
  const [addDesignation, setAddDesignation] = useState("");
  const [addVendor, setAddVendor] = useState("");
  const [addResume, setAddResume] = useState<File | null>(null);

  // Escalation form state
  const [showEscalationModal, setShowEscalationModal] = useState(false);
  const [escalationTab, setEscalationTab] = useState<"history" | "add">("history");
  const [newEscalationStatus, setNewEscalationStatus] = useState("High");
  const [escalationFollowUpDate, setEscalationFollowUpDate] = useState(() => toLocalDateString(new Date()));
  const [escalationComments, setEscalationComments] = useState("");
  const [escalationError, setEscalationError] = useState("");

  // Pagination
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 10;
  // Which stage of the bar is picked, and the search words.
  const [stage, setStage] = useState<"all" | "applied" | "shortlisted">("all");
  const [query, setQuery] = useState("");

  const loadData = async () => {
    setIsLoading(true);
    try {
      const [ctx, pool, escs, lookups, intRes, panelRes] = await Promise.all([
        resolveClientCompany(user?.id),
        fetchCandidateProfilesPool(),
        fetchEscalationsList(),
        fetchLookupOptions(),
        supabase
          .from("interviews")
          .select("id, candidate_id, interviewer_id, round_name, scheduled_at, status, rating, meeting_link, interviewer:interviewers(full_name)")
          .order("scheduled_at", { ascending: false }),
        supabase.from("interviewers").select("id, full_name").eq("is_available", true).order("full_name"),
      ]);

      setClientCompanyId(ctx.companyId);
      setVendorOptions((lookups.vendors ?? []).map((v) => ({ value: v.name, label: v.name })));
      setInterviewers((panelRes.data ?? []) as Array<{ id: string; full_name: string }>);

      const jobRec = id ? (lookups.jobs || []).find((j) => j.job_code === id) : null;
      setPostingMeta(jobRec ? { id: jobRec.id, companyId: jobRec.company_id, title: jobRec.title } : null);

      const interviewByCandidate = new Map<string, any>();
      (intRes.data ?? []).forEach((iv: any) => {
        if (iv.candidate_id && !interviewByCandidate.has(iv.candidate_id)) {
          interviewByCandidate.set(iv.candidate_id, iv);
        }
      });

      const scopedPool = id ? pool.filter((p) => p.jobCode === id) : pool;
      const rows = scopedPool.map((p) => {
        const iv = interviewByCandidate.get(p.id);
        const panel = unwrapRel<{ full_name: string }>(iv?.interviewer);
        const schedIso = iv?.scheduled_at || "";
        return {
          id: p.shortId,
          dbId: p.id,
          companyId: p.companyId || jobRec?.company_id || ctx.companyId,
          skillId: p.skillId,
          interviewId: iv?.id || null,
          interviewerId: iv?.interviewer_id || "",
          interviewerName: panel?.full_name || p.interviewerName || "No interviewer yet",
          roundName: iv?.round_name || "Technical Round 1",
          name: p.name,
          email: p.email,
          mobile: p.mobile,
          designation: p.designation,
          primarySkill: p.primarySkill,
          experience: p.experience,
          experienceYears: p.experienceYears,
          jobCode: p.jobCode || id || "",
          createdDate: p.createdDate,
          interviewDate: schedIso ? toLocalDateString(new Date(schedIso)) : p.interviewDate,
          interviewTime: schedIso
            ? new Date(schedIso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
            : "Unscheduled",
          vendor: p.vendorSource || p.companyName || "Direct Source",
          rating: Number(iv?.rating ?? p.numericRating ?? 0),
          status: p.status === "Applied" ? "Pending" : p.status,
          meetingUrl: iv?.meeting_link || p.meetingUrl || "",
          feedback: p.feedback || "",
          resumeUrl: p.resumeUrl || "",
          resumeName: p.resumeName || "",
        };
      });
      setProfiles(rows);

      const scopedEscs = id
        ? escs.filter((e) => e.jobCode === id || (e.title && e.title.includes(id)))
        : escs;
      setEscalationHistory(
        scopedEscs.map((e) => ({
          id: e.id,
          date: e.escalatedDate,
          status: e.status,
          comments: e.comments,
        }))
      );
    } catch (err: any) {
      setBanner({ type: "error", text: err?.message || "Failed to load posting profiles." });
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, [id, user?.id]);

  const pipelineCounts = useMemo(() => {
    const related = profiles.length;
    const applied = profiles.filter((p) => p.status === "Pending" || p.status === "In Progress" || p.status === "Scheduled").length;
    const shortlisted = profiles.filter((p) => p.status === "Selected" || p.status === "Completed" || p.rating >= 4).length;
    return { related, applied, shortlisted };
  }, [profiles]);

  const isApplied = (p: any) => p.status === "Pending" || p.status === "In Progress" || p.status === "Scheduled";
  const isShortlisted = (p: any) => p.status === "Selected" || p.status === "Completed" || p.rating >= 4;
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return profiles.filter(
      (p) =>
        (stage === "all" || (stage === "applied" ? isApplied(p) : isShortlisted(p))) &&
        (!q || [p.name, p.id, p.primarySkill, p.vendor, p.email].some((v) => String(v ?? "").toLowerCase().includes(q)))
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profiles, stage, query]);
  const isFiltered = stage !== "all" || query.trim() !== "";
  const clearFilters = () => {
    setStage("all");
    setQuery("");
    setCurrentPage(1);
  };
  const totalPages = Math.max(1, Math.ceil(shown.length / itemsPerPage));
  const paginatedProfiles = shown.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

  const openStatus = (p: any) => {
    setSelectedStatusProfile(p);
    setIsConfirmingStatusUpdate(false);
    setStatusUpdateData({ status: p.status, nextFollowUp: "", comments: "" });
    setStatusModalOpen(true);
  };
  const openSchedule = (p: any) => {
    setSelectedScheduleProfile(p);
    setIsRescheduling(false);
    setIsConfirmingReschedule(false);
    setRescheduleData({
      date: p.interviewDate && p.interviewDate !== "Pending" ? p.interviewDate : toLocalDateString(new Date()),
      time: TIME_SLOTS[0].label,
      interviewerId: p.interviewerId || interviewers[0]?.id || "",
      roundName: p.roundName || "Technical Round 1",
      meetingLink: p.meetingUrl || "",
      panelId: "",
    });
    setScheduleModalOpen(true);
  };
  const openQuestions = (p: any) =>
    setQuestionsFor({
      dbId: p.dbId,
      name: p.name,
      jobCode: p.jobCode,
      primarySkill: p.primarySkill,
      experience: `${p.experienceYears ?? p.experience} years`,
      designation: p.designation || "",
      roundName: p.roundName,
      resumeUrl: p.resumeUrl,
    });
  const openDetails = (p: any) => {
    setViewProfileModal(p);
    recordProfileView({ candidate: p.dbId });
  };
  const rowMenu = (p: any) => (
    <MoreMenu
      small
      up={false}
      items={[
        { label: "Schedule Interview", icon: Clock, onClick: () => openSchedule(p) },
        { label: "Update Status", icon: RefreshCw, onClick: () => openStatus(p) },
        { label: "Candidate Check", icon: Sparkles, onClick: () => { setTriageProfile(p); setTriageOpen(true); } },
        { label: "Questions for This Candidate", icon: MessageSquare, onClick: () => openQuestions(p) },
        { label: "Status History", icon: History, onClick: () => void handleOpenHistory(p) },
        { label: "Download Resume", icon: FileText, onClick: () => void handleDownloadResume(null, p) },
      ]}
    />
  );
  const stars = (rating: number) => (
    <span className="inline-flex items-center gap-0.5" aria-label={rating ? `Rated ${Math.round(rating)} of 5` : "Not rated yet"}>
      {[1, 2, 3, 4, 5].map((star) => (
        <Star key={star} aria-hidden="true" className={cn("w-4 h-4", star <= Math.round(rating) ? "text-amber-400 fill-amber-400" : "text-slate-200")} />
      ))}
    </span>
  );

  const handleExport = () => {
    const headers = ["Candidate ID", "Name", "Email", "Mobile", "Vendor", "Interview Date", "Rating", "Status"];
    const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const rows = profiles.map((p) =>
      [p.id, p.name, p.email, p.mobile, p.vendor, p.interviewDate, p.rating, p.status].map(esc).join(",")
    );
    const csv = [headers.map(esc).join(","), ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `posting-${id || "all"}-profiles-${toLocalDateString(new Date())}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    setBanner({ type: "success", text: `Exported ${profiles.length} profiles to CSV.` });
  };

  const handleSaveNewCandidate = async () => {
    if (!addName.trim() || !addEmail.trim() || !addMobile.trim()) {
      setBanner({ type: "error", text: "Candidate Name, Email, and Mobile Number are required." });
      return;
    }
    setIsSaving(true);
    setBanner(null);
    try {
      let storedPath = "";
      let storedName = addResume?.name || "";
      if (addResume && supabase) {
        const cleanName = addResume.name.replace(/[^a-zA-Z0-9._-]/g, "_");
        const path = `candidates/${Date.now()}-${cleanName}`;
        const stored = await storeResume(path, addResume);
        if (!stored) return;
        storedPath = stored;
      }

      const { data: inserted, error } = await supabase
        .from("candidates")
        .insert({
          full_name: addName.trim(),
          email: addEmail.trim().toLowerCase(),
          phone: addMobile.trim(),
          company_id: postingMeta?.companyId || clientCompanyId,
          job_code: id || null,
          designation: addDesignation.trim() || null,
          vendor_source: addVendor || "Direct Source",
          recruiter_name: user?.name || "Antern Recruiter",
          resume_url: storedPath || null,
          resume_name: storedName || null,
          registration_source: "admin_added",
          status: "active",
        })
        .select("id")
        .single();
      if (error) return;

      if (inserted?.id) {
        await appendAuditHistory({
          entityType: "candidate",
          entityId: inserted.id,
          statusLabel: "Profile Added",
          notes: `Added to ${id || "this job"} • Vendor: ${addVendor || "Direct Source"}${storedName ? ` • Resume: ${storedName}` : ""}`,
          actorName: user?.name || "Antern Recruiter",
        });
      }

      const savedName = addName.trim();
      setAddName("");
      setAddEmail("");
      setAddMobile("");
      setAddDesignation("");
      setAddVendor("");
      setAddResume(null);
      setAddCandidateModalOpen(false);
      setBanner({ type: "success", text: `Added ${savedName} to ${id || "this job"}.` });
      await loadData();
    } catch (err: any) {
      setBanner({ type: "error", text: err?.message || "Failed to add candidate." });
    } finally {
      setIsSaving(false);
    }
  };

  const handleDownloadResume = async (e: React.MouseEvent | null, profile: any) => {
    e?.preventDefault();
    if (profile.resumeUrl && supabase) {
      const { data } = await supabase.storage.from("resumes").createSignedUrl(profile.resumeUrl, 300);
      if (data?.signedUrl) {
        window.open(data.signedUrl, "_blank", "noopener,noreferrer");
        return;
      }
    }
    const content = [
      `CANDIDATE PROFILE — ${profile.name} (${profile.id})`,
      `==================================================`,
      `Email: ${profile.email}`,
      `Mobile: ${profile.mobile}`,
      `Designation: ${profile.designation}`,
      `Primary Skill: ${profile.primarySkill} (${profile.experience})`,
      `Vendor: ${profile.vendor}`,
      `Status: ${profile.status}`,
      `Rating: ${profile.rating > 0 ? `${profile.rating} / 5` : "Unrated"}`,
      `Interview: ${profile.interviewDate} (${profile.interviewTime})`,
      `Feedback: ${profile.feedback || "No feedback submitted yet."}`,
    ].join("\n");
    const file = new Blob([content], { type: "text/plain;charset=utf-8;" });
    const url = URL.createObjectURL(file);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${profile.name.replace(/\s+/g, "_")}_Dossier.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleOpenHistory = async (profile: any) => {
    setSelectedHistoryProfile(profile);
    setHistoryPage(1);
    setHistoryModalOpen(true);
    setHistoryLoading(true);
    try {
      const rows = await fetchAuditHistory("candidate", profile.dbId);
      if (rows.length > 0) {
        setHistoryRows(
          rows.map((r) => ({
            id: r.id,
            statusName: r.status_label,
            followUpDate: r.follow_up_date || "—",
            createdDate: toLocalDateString(new Date(r.created_at)),
            comments: r.notes || "Status logged.",
          }))
        );
      } else {
        setHistoryRows([
          {
            id: "initial",
            statusName: profile.status,
            followUpDate: profile.interviewDate || "—",
            createdDate: profile.createdDate,
            comments: profile.feedback || "Candidate added to this job.",
          },
        ]);
      }
    } finally {
      setHistoryLoading(false);
    }
  };

  const handleConfirmReschedule = async () => {
    if (!selectedScheduleProfile || !rescheduleData.date) return;
    setIsSaving(true);
    try {
      const slotMeta = TIME_SLOTS.find((t) => t.label === rescheduleData.time) || TIME_SLOTS[0];
      const scheduledAt = new Date(
        `${rescheduleData.date}T${String(slotMeta.hour).padStart(2, "0")}:${String(slotMeta.min).padStart(2, "0")}:00`
      ).toISOString();

      if (selectedScheduleProfile.interviewId) {
        const { error } = await supabase
          .from("interviews")
          .update({
            scheduled_at: scheduledAt,
            interviewer_id: rescheduleData.interviewerId || null,
            round_name: rescheduleData.roundName || "Technical Round 1",
            meeting_link: rescheduleData.meetingLink || null,
            status: "scheduled",
            ...(panelReady && { panel_id: rescheduleData.panelId || null }),
          })
          .eq("id", selectedScheduleProfile.interviewId);
        if (error) return;
      } else {
        const { error } = await supabase.from("interviews").insert({
          candidate_id: selectedScheduleProfile.dbId,
          interviewer_id: rescheduleData.interviewerId || null,
          company_id: selectedScheduleProfile.companyId || clientCompanyId,
          skill_id: selectedScheduleProfile.skillId || null,
          round_name: rescheduleData.roundName || "Technical Round 1",
          scheduled_at: scheduledAt,
          meeting_link: rescheduleData.meetingLink || null,
          status: "scheduled",
          ...(panelReady && { panel_id: rescheduleData.panelId || null }),
        });
        if (error) return;
      }

      await appendAuditHistory({
        entityType: "candidate",
        entityId: selectedScheduleProfile.dbId,
        statusLabel: "Scheduled",
        followUpDate: rescheduleData.date,
        notes: `${rescheduleData.roundName} scheduled for ${rescheduleData.date} at ${rescheduleData.time}.`,
        actorName: user?.name || "Antern Recruiter",
      });

      setIsConfirmingReschedule(false);
      setScheduleModalOpen(false);
      setBanner({ type: "success", text: `Updated interview schedule for ${selectedScheduleProfile.name}.` });
      await loadData();
    } catch (err: any) {
      setBanner({ type: "error", text: err?.message || "Failed to save schedule." });
    } finally {
      setIsSaving(false);
    }
  };

  const handleConfirmStatusUpdate = async () => {
    if (!selectedStatusProfile?.dbId || !statusUpdateData.status) return;
    setIsSaving(true);
    try {
      if (!(await updateCandidateStatusInDb(selectedStatusProfile.dbId, statusUpdateData.status))) return;
      await appendAuditHistory({
        entityType: "candidate",
        entityId: selectedStatusProfile.dbId,
        statusLabel: statusUpdateData.status,
        followUpDate: statusUpdateData.nextFollowUp || null,
        notes: statusUpdateData.comments || `Status updated to ${statusUpdateData.status}.`,
        actorName: user?.name || "Antern Recruiter",
      });
      if (statusUpdateData.nextFollowUp) {
        await supabase.from("follow_ups").insert({
          entity_type: "candidate",
          entity_id: selectedStatusProfile.dbId,
          title: `${selectedStatusProfile.name} — ${statusUpdateData.status}`,
          notes: statusUpdateData.comments || null,
          due_date: statusUpdateData.nextFollowUp,
          status: "pending",
        });
      }
      setIsConfirmingStatusUpdate(false);
      setStatusModalOpen(false);
      setBanner({ type: "success", text: `Updated ${selectedStatusProfile.name} to ${statusUpdateData.status}.` });
      await loadData();
    } catch (err: any) {
      setBanner({ type: "error", text: err?.message || "Failed to update candidate status." });
    } finally {
      setIsSaving(false);
    }
  };

  const handleAiDraftEscalation = () => {
    aiDraft.run(async () => {
      const res = await callAI(
        {
          escalationTriage: {
            company: postingMeta?.title || id || "Requisition",
            severity: newEscalationStatus,
            status: "open",
            title: id ? `Posting ${id} Escalation` : "Posting Escalation",
            description: `Total candidates: ${profiles.length}, Shortlisted: ${pipelineCounts.shortlisted}. ${escalationComments}`,
          },
        },
        "Unable to draft escalation note."
      );
      const draft = res?.escalationTriage?.clientReplyDraft || res?.escalationTriage?.rootCause;
      if (draft) setEscalationComments(draft);
    });
  };

  const handleSubmitEscalation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newEscalationStatus) {
      setEscalationError("Please select a status level");
      return;
    }
    const targetCompanyId = postingMeta?.companyId || clientCompanyId;
    if (!targetCompanyId) {
      setEscalationError("Unable to resolve company for escalation.");
      return;
    }
    setIsSaving(true);
    try {
      const titleText = id ? `Posting ${id} Escalation` : "Posting Escalation";
      const descText = escalationComments.trim() || "Posting escalation";
      const { data: ins, error } = await supabase
        .from("client_escalations")
        .insert({
          company_id: targetCompanyId,
          job_id: postingMeta?.id || null,
          job_code: id || null,
          title: titleText,
          description: descText,
          severity: newEscalationStatus === "High" ? "high" : newEscalationStatus === "Medium" ? "medium" : "low",
          status: newEscalationStatus === "Resolved" ? "resolved" : "open",
          follow_up_date: escalationFollowUpDate || null,
        })
        .select("id")
        .single();
      if (error) return;
      if (ins?.id) {
        await appendAuditHistory({
          entityType: "escalation",
          entityId: ins.id,
          statusLabel: newEscalationStatus === "Resolved" ? "Resolved" : "Open",
          followUpDate: escalationFollowUpDate || null,
          notes: descText,
          actorName: user?.name || "Antern Recruiter",
        });
      }
      setEscalationComments("");
      setShowEscalationModal(false);
      setBanner({ type: "success", text: `Escalation submitted for ${id || "posting"}.` });
      await loadData();
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="w-full space-y-6">
      {/* Header & CTAs */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <button
            onClick={() => navigate("/dashboard/antern-recruiter/postings")}
            className="flex items-center text-sm font-medium text-slate-900 hover:text-primary mb-2 transition-colors"
          >
            <ChevronLeft className="w-4 h-4 mr-1" />
            Back to All Postings
          </button>
          <motion.h1
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            className="text-2xl font-bold font-heading text-foreground flex items-center gap-2"
          >
            Posting Profiles <span className="text-slate-900 font-normal text-lg">({id || "All"})</span>
          </motion.h1>
          <p className="text-slate-900 mt-1 text-sm">
            {postingMeta?.title ? `${postingMeta.title}: candidates, interviews and complaints.` : "Candidates, interviews and complaints for this job."}
          </p>
        </div>

        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="flex flex-wrap items-center gap-2">
          <button
            onClick={handleExport}
            aria-label="Export CSV"
            className="min-h-9 py-1.5 px-4 text-sm flex items-center gap-2 bg-white border border-slate-200 text-slate-700 font-bold rounded-xl hover:bg-slate-50 transition-colors shadow-sm"
          >
            <Download className="w-4 h-4 text-emerald-500" />
            <span className="hidden sm:inline">Export CSV</span>
          </button>
          <button
            onClick={() => void loadData()}
            aria-label="Reload"
            className="min-h-9 py-1.5 px-4 text-sm flex items-center gap-2 bg-white border border-slate-200 text-slate-700 font-bold rounded-xl hover:bg-slate-50 transition-colors shadow-sm"
          >
            <RefreshCw className={cn("w-4 h-4 text-blue-500", isLoading && "animate-spin")} />
            <span className="hidden sm:inline">Reload</span>
          </button>
          <button
            onClick={() => setSummaryModalOpen(true)}
            aria-label="Summary"
            className="min-h-9 py-1.5 px-4 text-sm flex items-center gap-2 bg-white border border-slate-200 text-slate-700 font-bold rounded-xl hover:bg-slate-50 transition-colors shadow-sm"
          >
            <PieChart className="w-4 h-4 text-purple-500" />
            <span className="hidden sm:inline">Summary</span>
          </button>
          <button
            onClick={() => setAddCandidateModalOpen(true)}
            aria-label="Add Candidate"
            className="min-h-9 py-1.5 px-4 text-sm flex items-center gap-2 bg-primary text-white font-bold rounded-xl hover:bg-primary/90 transition-colors shadow-sm shadow-primary/20"
          >
            <UserPlus className="w-4 h-4" />
            <span className="hidden sm:inline">Add Candidate</span>
          </button>
        </motion.div>
      </div>

      {banner && (
        <div
          className={cn(
            "px-4 py-3 rounded-2xl border text-sm font-semibold flex items-center justify-between gap-3",
            banner.type === "success"
              ? "bg-emerald-50 border-emerald-200 text-emerald-700"
              : "bg-rose-50 border-rose-200 text-rose-700"
          )}
        >
          <span className="flex items-center gap-2">
            {banner.type === "success" ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
            {banner.text}
          </span>
          <button onClick={() => setBanner(null)} className="p-1 hover:opacity-70"><X className="w-4 h-4" /></button>
        </div>
      )}

      <HelperGroup>
        <AdminBriefingCard
          title={`Candidate summary — ${id || "Job"}`}
          subtitle="A short summary of candidate quality, interviews done and how many get shortlisted"
          scope="antern_recruiter_posting_profiles"
          summaryData={{
            jobCode: id || "All",
            title: postingMeta?.title || "Requisition",
            counts: pipelineCounts,
            sampleCandidates: profiles.slice(0, 15).map((p) => ({
              skill: p.primarySkill,
              status: p.status,
              rating: p.rating,
              vendor: p.vendor,
            })),
          }}
        />
      </HelperGroup>

      {/* Stage bar: picking a stage filters the list below */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-4 rounded-2xl border border-border/50 shadow-sm"
      >
        <div className="flex flex-wrap items-stretch gap-2" role="group" aria-label="Show candidates by stage">
          {([
            { key: "all", label: "All Candidates", icon: Users, value: pipelineCounts.related },
            { key: "applied", label: "Applied", icon: FileCheck, value: pipelineCounts.applied },
            { key: "shortlisted", label: "Shortlisted", icon: Target, value: pipelineCounts.shortlisted },
          ] as const).map((item, idx) => (
            <div key={item.key} className="flex items-center shrink-0 gap-2">
              {idx > 0 && <ChevronRight className="hidden sm:block w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />}
              <button
                type="button"
                aria-pressed={stage === item.key}
                onClick={() => {
                  setStage(item.key);
                  setCurrentPage(1);
                }}
                className={cn(
                  "flex items-center gap-3 px-4 py-2 rounded-xl border transition-colors text-left",
                  stage === item.key ? "bg-blue-50 border-primary/40 text-brand-strong" : "bg-white border-slate-200 text-slate-900 hover:bg-slate-50"
                )}
              >
                <item.icon className="w-5 h-5 shrink-0" aria-hidden="true" />
                <span>
                  <span className="block text-xl font-bold font-heading leading-none">{item.value}</span>
                  <span className="block text-xs font-bold mt-1">{item.label}</span>
                </span>
              </button>
            </div>
          ))}
        </div>

        <button
          type="button"
          onClick={() => setShowEscalationModal(true)}
          className="flex items-center justify-center gap-2 w-full md:w-auto min-h-9 py-1.5 px-4 text-sm rounded-xl bg-rose-50 border border-rose-200 hover:bg-rose-100 transition-colors shrink-0 font-bold text-rose-700"
        >
          <AlertCircle className="w-4 h-4" aria-hidden="true" />
          Escalations ({escalationHistory.length})
        </button>
      </motion.div>

      {/* Search */}
      {profiles.length > 0 && (
        <div className="flex flex-wrap items-center gap-3">
          <label className="relative flex-1 min-w-[220px] max-w-md">
            <span className="sr-only">Search candidates</span>
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setCurrentPage(1);
              }}
              placeholder="Search by name, ID, skill or vendor"
              className="w-full h-9 pl-9 pr-3 rounded-xl border border-slate-200 bg-white text-sm text-slate-900 outline-none focus:ring-2 focus:ring-primary/20"
            />
          </label>
          {isFiltered && (
            <button type="button" onClick={clearFilters} className="min-h-9 py-1.5 px-4 text-sm inline-flex items-center gap-2 rounded-xl font-bold bg-white border border-slate-200 text-slate-900 hover:bg-slate-50 transition-colors">
              <RotateCcw className="w-4 h-4" aria-hidden="true" /> Clear Filters
            </button>
          )}
          <p className="text-sm text-slate-900">{shown.length} of {profiles.length} candidates</p>
        </div>
      )}

      {/* Candidate list: a table on wide screens, cards on smaller ones */}
      {shown.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm py-14 text-center px-4">
          <Users className="w-8 h-8 mx-auto text-slate-400" aria-hidden="true" />
          <h3 className="text-lg font-bold text-slate-900 mt-2">
            {isLoading ? "Loading Candidates..." : profiles.length ? "No candidates match" : "No candidates yet"}
          </h3>
          <p className="text-sm text-slate-900 mt-1">
            {isLoading ? "" : profiles.length ? "Try another stage or search, or clear the filters." : `No candidates are linked to ${id || "this job"} yet. Add the first one.`}
          </p>
          {!isLoading && (
            profiles.length ? (
              <button type="button" onClick={clearFilters} className="mt-3 min-h-9 py-1.5 px-4 text-sm inline-flex items-center gap-2 rounded-xl font-bold bg-white border border-slate-200 text-slate-900 hover:bg-slate-50 transition-colors">
                <RotateCcw className="w-4 h-4" aria-hidden="true" /> Clear Filters
              </button>
            ) : (
              <button type="button" onClick={() => setAddCandidateModalOpen(true)} className="mt-3 min-h-9 py-1.5 px-4 text-sm inline-flex items-center gap-2 rounded-xl font-bold bg-primary text-white hover:bg-primary/90 transition-colors">
                <UserPlus className="w-4 h-4" aria-hidden="true" /> Add Candidate
              </button>
            )
          )}
        </div>
      ) : (
        <>
          <div className="hidden lg:block bg-white rounded-2xl border border-slate-200 shadow-sm">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/50 text-xs text-slate-900">
                  <th className="px-6 py-4 font-bold rounded-tl-2xl">Candidate</th>
                  <th className="px-6 py-4 font-bold">Interview</th>
                  <th className="px-6 py-4 font-bold">Vendor</th>
                  <th className="px-6 py-4 font-bold">Rating</th>
                  <th className="px-6 py-4 font-bold">Status</th>
                  <th className="px-6 py-4 font-bold text-right rounded-tr-2xl">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {paginatedProfiles.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/50 transition-colors">
                    <td className="px-6 py-4">
                      <div className="font-bold text-slate-900">{p.name}</div>
                      <div className="text-xs text-slate-900 mt-0.5">{p.id} • {p.primarySkill}</div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-1.5 text-slate-900 font-medium">
                        <Calendar className="w-3.5 h-3.5" aria-hidden="true" />
                        {p.interviewDate}
                      </div>
                      <div className="text-xs text-slate-900 pl-5">{p.interviewTime}</div>
                    </td>
                    <td className="px-6 py-4">
                      <span className="px-2.5 py-1 bg-slate-100 text-slate-900 font-medium rounded-md text-xs">{p.vendor}</span>
                    </td>
                    <td className="px-6 py-4">{stars(p.rating)}</td>
                    <td className="px-6 py-4">
                      <span className={cn("px-2.5 py-1 rounded-md text-xs font-bold border", STATUS_COLORS[p.status] || "bg-slate-50 text-slate-900 border-slate-200")}>{p.status}</span>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center justify-end gap-2">
                        <button type="button" onClick={() => openDetails(p)} aria-label={`Details for ${p.name}`} className="min-h-7 py-1 px-3 text-xs inline-flex items-center gap-1 rounded-xl font-bold bg-blue-50 text-brand-strong hover:bg-blue-100 transition-colors">
                          <Eye className="w-3.5 h-3.5" aria-hidden="true" /> Details
                        </button>
                        {rowMenu(p)}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <ul className="lg:hidden space-y-3" aria-label="Candidates">
            {paginatedProfiles.map((p) => (
              <li key={p.id} className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-bold text-slate-900 leading-tight">{p.name}</p>
                    <p className="text-xs text-slate-900 mt-0.5">{p.id} • {p.primarySkill}</p>
                  </div>
                  <span className={cn("shrink-0 px-2 py-0.5 rounded-md text-[11px] font-bold border", STATUS_COLORS[p.status] || "bg-slate-50 text-slate-900 border-slate-200")}>{p.status}</span>
                </div>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-900">
                  <span className="inline-flex items-center gap-1"><Calendar className="w-3.5 h-3.5" aria-hidden="true" />{p.interviewDate} {p.interviewTime}</span>
                  <span>{p.vendor}</span>
                  {stars(p.rating)}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button type="button" onClick={() => openDetails(p)} aria-label={`Details for ${p.name}`} className="min-h-7 py-1 px-3 text-xs inline-flex items-center gap-1 rounded-xl font-bold bg-blue-50 text-brand-strong hover:bg-blue-100 transition-colors">
                    <Eye className="w-3.5 h-3.5" aria-hidden="true" /> Details
                  </button>
                  {rowMenu(p)}
                </div>
              </li>
            ))}
          </ul>
        </>
      )}

      {totalPages > 1 && shown.length > 0 && (
        <div className="flex items-center justify-center sm:justify-between gap-3 bg-white px-4 py-3 sm:px-6 rounded-2xl border border-slate-200 shadow-sm">
          <p className="hidden sm:block text-sm text-slate-900">
            Showing <span className="font-medium text-slate-900">{(currentPage - 1) * itemsPerPage + 1}</span> to{" "}
            <span className="font-medium text-slate-900">{Math.min(currentPage * itemsPerPage, shown.length)}</span> of{" "}
            <span className="font-medium text-slate-900">{shown.length}</span> candidates
          </p>
          <div className="flex gap-1">
            <button onClick={() => setCurrentPage((p) => Math.max(1, p - 1))} disabled={currentPage === 1} aria-label="Previous Page" className="p-1.5 rounded-lg border border-slate-200 text-slate-900 hover:bg-slate-50 disabled:opacity-50">
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="text-sm text-slate-900 whitespace-nowrap self-center px-2">{currentPage} / {totalPages}</span>
            <button onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))} disabled={currentPage === totalPages} aria-label="Next Page" className="p-1.5 rounded-lg border border-slate-200 text-slate-900 hover:bg-slate-50 disabled:opacity-50">
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Modals */}
      <AnimatePresence>
        {viewProfileModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm">
            <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }} className="bg-white rounded-2xl shadow-xl w-full max-w-2xl overflow-hidden flex flex-col max-h-[90vh]">
              <div className="flex items-center justify-between p-6 border-b border-slate-100">
                <h2 className="text-xl font-bold text-slate-800 font-heading">Candidate Details</h2>
                <button onClick={() => setViewProfileModal(null)} className="p-2 text-slate-900 hover:bg-slate-100 rounded-full"><X className="w-5 h-5" /></button>
              </div>
              <div className="p-6 overflow-y-auto space-y-6">
                <div className="flex items-center gap-4 border-b border-slate-100 pb-6">
                  <div className="w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center text-primary text-xl font-bold">
                    {viewProfileModal.name.charAt(0)}
                  </div>
                  <div>
                    <h3 className="text-xl font-bold text-slate-800">{viewProfileModal.name}</h3>
                    <p className="text-sm font-medium text-slate-900">{viewProfileModal.id} • {viewProfileModal.designation}</p>
                  </div>
                  <div className="ml-auto">
                    <span className={cn("px-3 py-1.5 rounded-lg text-xs font-bold border", STATUS_COLORS[viewProfileModal.status] || "bg-slate-50 text-slate-900 border-slate-200")}>
                      {viewProfileModal.status}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-900">Email ID</label>
                    <p className="flex items-center gap-2 text-sm font-medium text-slate-700"><Mail className="w-4 h-4 text-slate-900" /> {viewProfileModal.email}</p>
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-900">Mobile Number</label>
                    <p className="flex items-center gap-2 text-sm font-medium text-slate-700"><Phone className="w-4 h-4 text-slate-900" /> {viewProfileModal.mobile}</p>
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-900">Created Date</label>
                    <p className="flex items-center gap-2 text-sm font-medium text-slate-700"><Calendar className="w-4 h-4 text-slate-900" /> {viewProfileModal.createdDate}</p>
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-900">Interview Date</label>
                    <p className="flex items-center gap-2 text-sm font-medium text-slate-700"><Clock className="w-4 h-4 text-slate-900" /> {viewProfileModal.interviewDate} ({viewProfileModal.interviewTime})</p>
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-900">Vendor</label>
                    <p className="flex items-center gap-2 text-sm font-medium text-slate-700"><User className="w-4 h-4 text-slate-900" /> {viewProfileModal.vendor}</p>
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-900">Rating</label>
                    <div className="flex items-center gap-1">
                      {[1, 2, 3, 4, 5].map((star) => (
                        <Star key={star} className={cn("w-4 h-4", star <= Math.round(viewProfileModal.rating) ? "text-amber-400 fill-amber-400" : "text-slate-200")} />
                      ))}
                    </div>
                  </div>
                  <div className="space-y-1 sm:col-span-2">
                    <label className="text-xs font-bold text-slate-900">Meeting URL</label>
                    {viewProfileModal.meetingUrl ? (
                      <a href={viewProfileModal.meetingUrl} target="_blank" rel="noreferrer" className="flex items-center gap-2 text-sm font-bold text-primary hover:underline w-fit">
                        <LinkIcon className="w-4 h-4" /> {viewProfileModal.meetingUrl}
                      </a>
                    ) : (
                      <p className="text-sm text-slate-900">Not scheduled yet</p>
                    )}
                  </div>
                </div>
                <AllRoundsNote
                  key={viewProfileModal.dbId}
                  candidate={{
                    dbId: viewProfileModal.dbId,
                    name: viewProfileModal.name,
                    primarySkill: viewProfileModal.primarySkill,
                    experience: viewProfileModal.experience,
                    status: viewProfileModal.status,
                    jobCode: viewProfileModal.jobCode,
                    rating: viewProfileModal.rating,
                  }}
                />
              </div>
            </motion.div>
          </div>
        )}

        {/* Schedule / Reschedule Modal */}
        {scheduleModalOpen && selectedScheduleProfile && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setScheduleModalOpen(false)} className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm" />
            <motion.div initial={{ opacity: 0, scale: 0.95, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95, y: 20 }} className="relative w-full max-w-lg bg-white rounded-3xl shadow-2xl overflow-hidden flex flex-col">
              <div className="px-6 py-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
                <div>
                  <h2 className="text-xl font-bold text-slate-800">{isRescheduling ? "Schedule / Reschedule Interview" : "Interview Details"}</h2>
                  <p className="text-sm font-bold text-slate-900 mt-0.5">{selectedScheduleProfile.name}</p>
                </div>
                <button onClick={() => setScheduleModalOpen(false)} className="p-2 text-slate-900 hover:text-brand-strong hover:bg-slate-100 rounded-xl"><X className="w-5 h-5" /></button>
              </div>

              <div className="p-6">
                {!isRescheduling ? (
                  <div className="space-y-6">
                    <div className="grid grid-cols-2 gap-6">
                      <div>
                        <label className="text-xs font-bold text-slate-900">Interview Round</label>
                        <div className="mt-1.5 font-bold text-slate-700">{selectedScheduleProfile.roundName}</div>
                      </div>
                      <div>
                        <label className="text-xs font-bold text-slate-900">Interviewer</label>
                        <div className="mt-1.5 font-bold text-slate-700">{selectedScheduleProfile.interviewerName}</div>
                      </div>
                      <div>
                        <label className="text-xs font-bold text-slate-900">Date & Time</label>
                        <div className="mt-1.5 font-bold text-slate-700">{selectedScheduleProfile.interviewDate}</div>
                        <div className="text-sm text-slate-900">{selectedScheduleProfile.interviewTime}</div>
                      </div>
                      <div>
                        <label className="text-xs font-bold text-slate-900">Candidate Rating</label>
                        <div className="mt-1.5 flex items-center">
                          {[1, 2, 3, 4, 5].map((star) => (
                            <Star key={star} className={cn("w-3.5 h-3.5", star <= Math.round(selectedScheduleProfile.rating) ? "text-amber-400 fill-amber-400" : "text-slate-200")} />
                          ))}
                        </div>
                      </div>
                    </div>
                    <div>
                      <label className="text-xs font-bold text-slate-900">Meeting Link</label>
                      <div className="mt-1.5">
                        {selectedScheduleProfile.meetingUrl ? (
                          <a href={selectedScheduleProfile.meetingUrl} target="_blank" rel="noreferrer" className="text-blue-600 hover:underline font-medium break-all">
                            {selectedScheduleProfile.meetingUrl}
                          </a>
                        ) : (
                          <span className="text-sm text-slate-900">No meeting link added yet.</span>
                        )}
                      </div>
                    </div>
                    <div className="pt-4 border-t border-slate-100 flex gap-3">
                      <button onClick={() => setScheduleModalOpen(false)} className="min-h-9 py-1.5 px-4 text-sm flex-1 font-bold text-slate-900 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl">Close</button>
                      <button onClick={() => setIsRescheduling(true)} className="min-h-9 py-1.5 px-4 text-sm flex-1 font-bold text-white bg-primary hover:bg-primary/90 rounded-xl">Schedule / Reschedule</button>
                    </div>
                  </div>
                ) : isConfirmingReschedule ? (
                  <div className="space-y-6 text-center py-4">
                    <div className="w-16 h-16 bg-amber-100 text-amber-500 rounded-full flex items-center justify-center mx-auto mb-4">
                      <CalendarClock className="w-8 h-8" />
                    </div>
                    <h3 className="text-xl font-bold text-slate-800">Confirm Schedule</h3>
                    <p className="text-slate-900 font-medium">
                      Schedule <span className="font-bold text-slate-800">{rescheduleData.roundName}</span> on{" "}
                      <span className="font-bold text-slate-800">{rescheduleData.date}</span> at <span className="font-bold text-slate-800">{rescheduleData.time}</span>?
                    </p>
                    <div className="pt-6 flex gap-3 mt-4">
                      <button onClick={() => setIsConfirmingReschedule(false)} className="min-h-9 py-1.5 px-4 text-sm flex-1 font-bold text-slate-900 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl">Cancel</button>
                      <button
                        disabled={isSaving}
                        onClick={handleConfirmReschedule}
                        className="min-h-9 py-1.5 px-4 text-sm flex-1 font-bold text-white bg-primary hover:bg-primary/90 rounded-xl disabled:opacity-60 flex items-center justify-center gap-2"
                      >
                        {isSaving && <Loader2 className="w-4 h-4 animate-spin" />}
                        Yes, Save Schedule
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="block text-sm font-bold text-slate-700 mb-1.5">Round</label>
                        <SearchableSelect
                          value={rescheduleData.roundName}
                          onChange={(val) => setRescheduleData({ ...rescheduleData, roundName: val })}
                          options={ROUND_OPTIONS}
                          className="h-[42px]"
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-bold text-slate-700 mb-1.5">Interviewer</label>
                        <SearchableSelect
                          value={rescheduleData.interviewerId}
                          onChange={(val) => setRescheduleData({ ...rescheduleData, interviewerId: val })}
                          options={[
                            { value: "", label: "Unassigned" },
                            ...interviewers.map((iv) => ({ value: iv.id, label: iv.full_name })),
                          ]}
                          className="h-[42px]"
                        />
                      </div>
                    </div>
                    <PanelMemberSelect
                      companyId={selectedScheduleProfile.companyId}
                      interviewId={selectedScheduleProfile.interviewId}
                      value={rescheduleData.panelId}
                      onChange={(panelId) => setRescheduleData((d) => ({ ...d, panelId }))}
                      onReady={setPanelReady}
                    />
                    <ScheduleSuggest
                      skill={selectedScheduleProfile.primarySkill}
                      round={rescheduleData.roundName}
                      slots={TIME_SLOTS}
                      onPick={(pick) => setRescheduleData((d) => ({ ...d, interviewerId: pick.interviewerId, date: pick.date, time: pick.time }))}
                    />
                    <div>
                      <label className="block text-sm font-bold text-slate-700 mb-1.5">Date</label>
                      <input type="date" value={rescheduleData.date} onChange={(e) => setRescheduleData({ ...rescheduleData, date: e.target.value })} className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 h-[42px] text-sm font-medium" />
                    </div>
                    <div>
                      <label className="block text-sm font-bold text-slate-700 mb-1.5">Time Slot</label>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        {TIME_SLOTS.map((slot) => (
                          <button
                            key={slot.label}
                            type="button"
                            onClick={() => setRescheduleData({ ...rescheduleData, time: slot.label })}
                            className={`min-h-7 py-1 px-3 text-xs font-semibold rounded-xl border ${rescheduleData.time === slot.label ? "bg-primary/10 border-primary text-primary font-bold" : "bg-transparent text-slate-900 border-slate-200"}`}
                          >
                            {slot.label}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div>
                      <label className="block text-sm font-bold text-slate-700 mb-1.5">Meeting URL</label>
                      <input type="url" value={rescheduleData.meetingLink} onChange={(e) => setRescheduleData({ ...rescheduleData, meetingLink: e.target.value })} placeholder="https://meet.google.com/..." className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 h-[42px] text-sm font-medium" />
                    </div>
                    <div className="pt-4 flex gap-3 border-t border-slate-100">
                      <button onClick={() => setIsRescheduling(false)} className="min-h-9 py-1.5 px-4 text-sm flex-1 font-bold text-slate-900 bg-white border border-slate-200 rounded-xl">Back</button>
                      <button onClick={() => setIsConfirmingReschedule(true)} disabled={!rescheduleData.date} className="min-h-9 py-1.5 px-4 text-sm flex-1 font-bold text-white bg-primary rounded-xl disabled:opacity-50">Confirm Schedule</button>
                    </div>
                  </div>
                )}
              </div>
            </motion.div>
          </div>
        )}

        {/* Update Status Modal */}
        {statusModalOpen && selectedStatusProfile && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setStatusModalOpen(false)} className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm" />
            <motion.div initial={{ opacity: 0, scale: 0.95, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95, y: 20 }} className="relative w-full max-w-lg bg-white rounded-3xl shadow-2xl overflow-hidden flex flex-col">
              <div className="px-6 py-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
                <div>
                  <h2 className="text-xl font-bold text-slate-800">Update Status</h2>
                  <p className="text-sm font-bold text-slate-900 mt-0.5">{selectedStatusProfile.name}</p>
                </div>
                <button onClick={() => setStatusModalOpen(false)} className="p-2 text-slate-900 hover:bg-slate-100 rounded-xl"><X className="w-5 h-5" /></button>
              </div>
              <div className="p-6 space-y-6">
                {isConfirmingStatusUpdate ? (
                  <div className="space-y-6 text-center py-4">
                    <div className="w-16 h-16 bg-indigo-100 text-indigo-500 rounded-full flex items-center justify-center mx-auto mb-4">
                      <FileEdit className="w-8 h-8" />
                    </div>
                    <h3 className="text-xl font-bold text-slate-800">Confirm Status Update</h3>
                    <p className="text-slate-900 font-medium">
                      Update <span className="font-bold text-slate-800">{selectedStatusProfile.name}</span> to{" "}
                      <span className="font-bold text-slate-800">{statusUpdateData.status}</span>?
                    </p>
                    <div className="pt-6 flex gap-3 mt-4">
                      <button onClick={() => setIsConfirmingStatusUpdate(false)} className="min-h-9 py-1.5 px-4 text-sm flex-1 font-bold text-slate-900 bg-white border border-slate-200 rounded-xl">Cancel</button>
                      <button disabled={isSaving} onClick={handleConfirmStatusUpdate} className="min-h-9 py-1.5 px-4 text-sm flex-1 font-bold text-white bg-primary rounded-xl flex items-center justify-center gap-2 disabled:opacity-60">
                        {isSaving && <Loader2 className="w-4 h-4 animate-spin" />}
                        Yes, Update Status
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <div>
                      <label className="block text-sm font-bold text-slate-700 mb-2">Status</label>
                      <SearchableSelect value={statusUpdateData.status} onChange={(val) => setStatusUpdateData({ ...statusUpdateData, status: val })} options={UPDATE_STATUS_OPTIONS} placeholder="Search status..." className="h-[42px]" />
                    </div>
                    <div>
                      <label className="block text-sm font-bold text-slate-700 mb-2">Next Follow-Up Date</label>
                      <input type="date" value={statusUpdateData.nextFollowUp} onChange={(e) => setStatusUpdateData({ ...statusUpdateData, nextFollowUp: e.target.value })} className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 h-[42px] text-sm font-medium" />
                    </div>
                    <div>
                      <label className="block text-sm font-bold text-slate-700 mb-2">Comments</label>
                      <textarea value={statusUpdateData.comments} onChange={(e) => setStatusUpdateData({ ...statusUpdateData, comments: e.target.value })} placeholder="Enter follow-up notes..." className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-sm font-medium min-h-[100px]" />
                    </div>
                    <div className="pt-4 border-t border-slate-100 flex gap-3">
                      <button onClick={() => setStatusModalOpen(false)} className="min-h-9 py-1.5 px-4 text-sm flex-1 font-bold text-slate-900 bg-white border border-slate-200 rounded-xl">Cancel</button>
                      <button onClick={() => statusUpdateData.status && setIsConfirmingStatusUpdate(true)} disabled={!statusUpdateData.status} className="min-h-9 py-1.5 px-4 text-sm flex-1 font-bold text-white bg-primary rounded-xl disabled:opacity-50">Save Changes</button>
                    </div>
                  </>
                )}
              </div>
            </motion.div>
          </div>
        )}

        {/* View History Modal */}
        {historyModalOpen && selectedHistoryProfile && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setHistoryModalOpen(false)} className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm" />
            <motion.div initial={{ opacity: 0, scale: 0.95, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95, y: 20 }} className="relative w-full max-w-4xl bg-white rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
              <div className="px-6 py-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/50 shrink-0">
                <div>
                  <h2 className="text-xl font-bold text-slate-800">Status History</h2>
                  <p className="text-sm font-bold text-slate-900 mt-0.5">{selectedHistoryProfile.name}</p>
                </div>
                <button onClick={() => setHistoryModalOpen(false)} className="p-2 text-slate-900 hover:bg-slate-100 rounded-xl"><X className="w-5 h-5" /></button>
              </div>
              <div className="p-6 overflow-y-auto min-h-[300px]">
                {historyLoading ? (
                  <div className="py-12 flex items-center justify-center gap-2 text-slate-900 text-sm font-medium">
                    <Loader2 className="w-4 h-4 animate-spin" /> Loading change history...
                  </div>
                ) : (
                  <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm text-left">
                        <thead className="bg-slate-50 text-slate-900 font-bold border-b border-slate-200">
                          <tr>
                            <th className="px-4 py-3">Status Name</th>
                            <th className="px-4 py-3">Follow Up Date</th>
                            <th className="px-4 py-3">Comments</th>
                            <th className="px-4 py-3 whitespace-nowrap">Created Date</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {historyRows
                            .slice((historyPage - 1) * historyItemsPerPage, historyPage * historyItemsPerPage)
                            .map((hist) => (
                              <tr key={hist.id} className="hover:bg-slate-50/50 transition-colors">
                                <td className="px-4 py-3"><span className="px-2 py-1 rounded-lg text-xs font-bold bg-slate-100 text-slate-700">{hist.statusName}</span></td>
                                <td className="px-4 py-3 font-medium text-slate-900">{hist.followUpDate}</td>
                                <td className="px-4 py-3 text-slate-900">{hist.comments}</td>
                                <td className="px-4 py-3 font-medium text-slate-900">{hist.createdDate}</td>
                              </tr>
                            ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            </motion.div>
          </div>
        )}

        {/* Summary Modal */}
        {summaryModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm">
            <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }} className="bg-white rounded-2xl shadow-xl w-full max-w-sm overflow-hidden flex flex-col">
              <div className="flex items-center justify-between p-6 border-b border-slate-100">
                <h2 className="text-xl font-bold text-slate-800 font-heading flex items-center gap-2">
                  <PieChart className="w-5 h-5 text-purple-500" /> Candidate summary
                </h2>
                <button onClick={() => setSummaryModalOpen(false)} className="p-2 text-slate-900 hover:bg-slate-100 rounded-full"><X className="w-5 h-5" /></button>
              </div>
              <div className="p-6 space-y-4">
                <div className="flex justify-between items-center p-3 bg-blue-50/50 border border-blue-100 rounded-xl">
                  <span className="font-bold text-blue-800 text-sm">Total Candidates</span>
                  <span className="text-lg font-black text-blue-600">{profiles.length}</span>
                </div>
                <div className="flex justify-between items-center p-3 bg-emerald-50/50 border border-emerald-100 rounded-xl">
                  <span className="font-bold text-emerald-800 text-sm">Selected</span>
                  <span className="text-lg font-black text-emerald-600">{profiles.filter((p) => p.status === "Selected" || p.status === "Completed").length}</span>
                </div>
                <div className="flex justify-between items-center p-3 bg-amber-50/50 border border-amber-100 rounded-xl">
                  <span className="font-bold text-amber-800 text-sm">Pending / In Progress</span>
                  <span className="text-lg font-black text-amber-600">{profiles.filter((p) => p.status === "Pending" || p.status === "In Progress" || p.status === "Scheduled").length}</span>
                </div>
                <div className="flex justify-between items-center p-3 bg-rose-50/50 border border-rose-100 rounded-xl">
                  <span className="font-bold text-rose-800 text-sm">Rejected</span>
                  <span className="text-lg font-black text-rose-600">{profiles.filter((p) => p.status === "Rejected").length}</span>
                </div>
              </div>
            </motion.div>
          </div>
        )}

        {/* Add Candidate Modal */}
        {addCandidateModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm">
            <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }} className="bg-white rounded-2xl shadow-xl w-full max-w-lg overflow-hidden flex flex-col max-h-[90vh]">
              <div className="flex items-center justify-between p-6 border-b border-slate-100 shrink-0">
                <h2 className="text-xl font-bold text-slate-800 font-heading flex items-center gap-2">
                  <UserPlus className="w-5 h-5 text-indigo-500" /> Add Candidate
                </h2>
                <button onClick={() => setAddCandidateModalOpen(false)} className="p-2 text-slate-900 hover:bg-slate-100 rounded-full"><X className="w-5 h-5" /></button>
              </div>
              <div className="p-6 space-y-4 overflow-y-auto">
                <div className="space-y-1.5">
                  <label className="text-sm font-bold text-slate-700">Candidate Name <span className="text-rose-500">*</span></label>
                  <input type="text" value={addName} onChange={(e) => setAddName(e.target.value)} placeholder="e.g. John Doe" className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm font-medium" />
                </div>
                <div className="space-y-1.5">
                  <label className="text-sm font-bold text-slate-700">Email ID <span className="text-rose-500">*</span></label>
                  <input type="email" value={addEmail} onChange={(e) => setAddEmail(e.target.value)} placeholder="e.g. john@example.com" className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm font-medium" />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="text-sm font-bold text-slate-700">Mobile Number <span className="text-rose-500">*</span></label>
                    <input type="tel" value={addMobile} onChange={(e) => setAddMobile(e.target.value)} placeholder="+91 9876543210" className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm font-medium" />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-sm font-bold text-slate-700">Designation</label>
                    <input type="text" value={addDesignation} onChange={(e) => setAddDesignation(e.target.value)} placeholder="e.g. Senior React Engineer" className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm font-medium" />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <label className="text-sm font-bold text-slate-700">Vendor</label>
                  <SearchableSelect options={vendorOptions.length ? vendorOptions : [{ value: "Direct Source", label: "Direct Source" }]} value={addVendor} onChange={setAddVendor} placeholder="Search Vendor..." className="h-[44px]" />
                </div>
                <div className="space-y-1.5">
                  <label className="text-sm font-bold text-slate-700">Upload Resume</label>
                  <input type="file" id="resume-upload" className="hidden" accept=".pdf,.doc,.docx" onChange={(e) => setAddResume(e.target.files?.[0] || null)} />
                  <label htmlFor="resume-upload" className="border-2 border-dashed border-slate-200 rounded-xl p-6 flex flex-col items-center justify-center text-center bg-slate-50 hover:bg-slate-100 cursor-pointer relative">
                    {addResume ? (
                      <div className="flex flex-col items-center">
                        <FileText className="w-6 h-6 text-emerald-600 mb-2" />
                        <p className="text-sm font-bold text-slate-700">{addResume.name}</p>
                        <p className="text-xs font-medium text-emerald-600 mt-0.5">Ready to upload</p>
                      </div>
                    ) : (
                      <>
                        <UploadCloud className="w-6 h-6 text-indigo-500 mb-2" />
                        <p className="text-sm font-bold text-slate-700">Click to attach resume (PDF or Word file)</p>
                      </>
                    )}
                  </label>
                </div>
              </div>
              <div className="p-6 bg-slate-50 border-t border-slate-100 flex justify-end gap-3 shrink-0">
                <button onClick={() => setAddCandidateModalOpen(false)} className="min-h-9 py-1.5 px-4 text-sm font-bold text-slate-900 hover:bg-slate-200 rounded-xl">Cancel</button>
                <button disabled={isSaving} onClick={() => void handleSaveNewCandidate()} className="min-h-9 py-1.5 px-4 text-sm font-bold bg-primary text-white hover:bg-primary/90 rounded-xl flex items-center gap-2 disabled:opacity-60">
                  {isSaving && <Loader2 className="w-4 h-4 animate-spin" />}
                  Add Candidate
                </button>
              </div>
            </motion.div>
          </div>
        )}

        {/* Escalations Modal */}
        {showEscalationModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setShowEscalationModal(false)} className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm" />
            <motion.div initial={{ opacity: 0, scale: 0.95, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95, y: 20 }} className="relative w-full max-w-lg bg-white rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[75vh]">
              <div className="px-6 py-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
                <div>
                  <h2 className="text-xl font-bold text-slate-800">Escalation Manager</h2>
                  <p className="text-sm font-medium text-slate-900 mt-0.5">Manage escalations for {id || "this posting"}</p>
                </div>
                <button onClick={() => setShowEscalationModal(false)} className="p-2 text-slate-900 hover:bg-slate-100 rounded-xl"><X className="w-5 h-5" /></button>
              </div>
              <div className="px-6 flex gap-6 border-b border-slate-100">
                <button onClick={() => setEscalationTab("history")} className={cn("py-4 text-sm font-bold border-b-2", escalationTab === "history" ? "border-primary text-primary" : "border-transparent text-slate-900")}>History ({escalationHistory.length})</button>
                <button onClick={() => setEscalationTab("add")} className={cn("py-4 text-sm font-bold border-b-2 flex items-center gap-1.5", escalationTab === "add" ? "border-primary text-primary" : "border-transparent text-slate-900")}><Plus className="w-4 h-4" /> Add Escalation</button>
              </div>
              <div className="p-6 overflow-y-auto">
                {escalationTab === "history" ? (
                  <div className="space-y-4">
                    {escalationHistory.length === 0 ? (
                      <div className="py-8 text-center text-sm text-slate-900 bg-slate-50 rounded-2xl border border-slate-100">No escalations logged for {id || "this posting"} yet.</div>
                    ) : (
                      escalationHistory.map((item) => (
                        <div key={item.id} className="bg-slate-50 border border-slate-100 rounded-2xl p-4">
                          <div className="flex items-center justify-between mb-2">
                            <span className="text-xs font-bold text-slate-900 flex items-center gap-1.5"><Calendar className="w-3.5 h-3.5" /> {item.date}</span>
                            <span className="px-2.5 py-0.5 text-xs font-bold rounded-lg bg-amber-100 text-amber-700">{item.status}</span>
                          </div>
                          <p className="text-sm text-slate-700 font-medium">{item.comments}</p>
                        </div>
                      ))
                    )}
                  </div>
                ) : (
                  <form onSubmit={handleSubmitEscalation} className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-sm font-bold text-slate-700 mb-1.5">Priority / Status</label>
                        <SearchableSelect value={newEscalationStatus} onChange={(val) => { setNewEscalationStatus(val); setEscalationError(""); }} options={[{ value: "High", label: "High Priority" }, { value: "Medium", label: "Medium Priority" }, { value: "Resolved", label: "Resolved" }]} className="h-[42px]" />
                      </div>
                      <div>
                        <label className="block text-sm font-bold text-slate-700 mb-1.5">Follow-Up Date</label>
                        <input type="date" value={escalationFollowUpDate} onChange={(e) => setEscalationFollowUpDate(e.target.value)} className="w-full bg-white border border-slate-200 rounded-xl px-4 h-[42px] text-sm font-medium" required />
                      </div>
                    </div>
                    {escalationError && <p className="text-xs font-semibold text-rose-600">{escalationError}</p>}
                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <label className="block text-sm font-bold text-slate-700">Comments</label>
                        <button type="button" onClick={handleAiDraftEscalation} disabled={aiDraft.loading} className="min-h-7 py-1 px-3 text-xs inline-flex items-center gap-1.5 rounded-lg bg-purple-50 text-purple-700 hover:bg-purple-100 font-bold border border-purple-200">
                          {aiDraft.loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />} Draft a Note
                        </button>
                      </div>
                      <textarea value={escalationComments} onChange={(e) => setEscalationComments(e.target.value)} rows={4} placeholder="Describe the escalation..." className="w-full bg-white border border-slate-200 rounded-xl px-4 py-3 text-sm font-medium" required />
                    </div>
                    <div className="flex gap-3 pt-2">
                      <button type="button" onClick={() => setEscalationTab("history")} className="min-h-9 py-1.5 px-4 text-sm flex-1 font-bold text-slate-900 bg-white border border-slate-200 rounded-xl">Cancel</button>
                      <button disabled={isSaving} type="submit" className="min-h-9 py-1.5 px-4 text-sm flex-1 font-bold text-white bg-primary rounded-xl disabled:opacity-60">Submit Escalation</button>
                    </div>
                  </form>
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <CandidateQuestionsPanel candidate={questionsFor} onClose={() => setQuestionsFor(null)} />

      <AdminTriagePanel
        open={triageOpen}
        onOpenChange={setTriageOpen}
        title={triageProfile ? `Quick check — ${triageProfile.name}` : "Candidate check"}
        mode="candidate"
        subjectLabel={triageProfile ? `${triageProfile.primarySkill} • ${triageProfile.vendor}` : "Candidate"}
        subject={
          triageProfile
            ? {
                name: triageProfile.name,
                designation: triageProfile.designation,
                primarySkill: triageProfile.primarySkill,
                experience: triageProfile.experience,
                status: triageProfile.status,
                rating: triageProfile.rating,
                feedback: triageProfile.feedback,
              }
            : null
        }
        actionLabel={triageProfile ? "Mark as Selected" : undefined}
        onApplyAction={
          triageProfile
            ? async () => {
                if (!(await updateCandidateStatusInDb(triageProfile.dbId, "Selected"))) return;
                await appendAuditHistory({
                  entityType: "candidate",
                  entityId: triageProfile.dbId,
                  statusLabel: "Selected",
                  notes: "Shortlisted after a quick check.",
                  actorName: user?.name || "Antern Recruiter",
                });
                await loadData();
              }
            : undefined
        }
      />
    </div>
  );
}
