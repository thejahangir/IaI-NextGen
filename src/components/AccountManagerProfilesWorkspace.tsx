import { CANDIDATE_VIEWS, candidateMatches, QuickViewBar, useQuickView, type CandidateFact, type InterviewFact } from "./QuickView";
import React, { useEffect, useMemo, useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  Search,
  Eye,
  EyeOff,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  LayoutGrid,
  List,
  Phone,
  Copy,
  CheckCircle2,
  CalendarClock,
  FileEdit,
  History,
  Star,
  Briefcase,
  Calendar,
  X,
  Video,
  MapPin,
  ThumbsUp,
  ThumbsDown,
  ShieldCheck,
  Mail,
  PlayCircle,
  Download,
  Code,
  MessageSquare,
  Camera,
  Sparkles,
  Loader2,
  AlertCircle,
  Building2,
  SlidersHorizontal,
  UserPlus,
  Inbox,
} from "lucide-react";
import { supabase, toLocalDateString, unwrapRel } from "@/lib/supabase";
import {
  fetchCandidateProfilesPool,
  fetchLookupOptions,
  fetchAuditHistory,
  recordProfileView,
  appendAuditHistory,
  updateCandidateStatusInDb,
} from "../lib/portalData";
import { SearchableSelect } from "./SearchableSelect";
import { MoreMenu } from "./MoreMenu";
import { HelperGroup, useMyCompanyIds } from "./AccountManagerAITools";
import { Link, useSearchParams } from "react-router-dom";
import { AdminBriefingCard, AdminTriagePanel } from "./SuperAdminAIComponents";
import { PanelMemberSelect } from "./HiringTeamAITools";
import SecondChancePoolCard from "./SecondChancePool";
import {
  CandidateMessageDraft,
  ComparePanel,
  ExtraFilterChips,
  HiringSummary,
  PlainSearchBox,
  type InterviewFacts,
} from "./HiringAIComponents";

const NO_EXTRA_FILTERS = { status: "", minRating: 0, minExperience: 0 };

const HIDE_NAMES_KEY = "iai_hide_names";
/** Shortlisted or hired: the employer needs the name and contact details now. */
const isShortlisted = (p: any) => ["in_process", "hired"].includes(p.facts?.rawStatus);
/** The same candidate without a name, contact details or the agency that sent them. */
const withHiddenName = (p: any) =>
  isShortlisted(p)
    ? p
    : { ...p, name: `Candidate ${p.id}`, email: "Shown after shortlisting", mobile: "Hidden", vendorSource: "Hidden", recruiter: "Hidden", nameHidden: true };

/** One interview as the AI features use it. */
const toInterviewFacts = (iv: any): InterviewFacts => ({
  date: iv.scheduled_at ? toLocalDateString(new Date(iv.scheduled_at)) : "",
  skills: Array.isArray(iv.skills) ? iv.skills : [],
  rating: iv.rating === null || iv.rating === undefined ? null : Number(iv.rating),
  scores: Array.isArray(iv.scores)
    ? iv.scores.filter((s: any) => s && typeof s.skill === "string" && typeof s.score === "number").map((s: any) => ({ skill: s.skill, score: s.score }))
    : [],
  didWell: iv.did_well || "",
  workOn: iv.work_on || "",
  feedback: iv.feedback || "",
  recommendNextRound: typeof iv.recommend_next_round === "boolean" ? iv.recommend_next_round : null,
  isGenuine: typeof iv.is_genuine === "boolean" ? iv.is_genuine : null,
});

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

const TIME_SLOTS = [
  { label: "10:00 AM", hour: 10, min: 0 },
  { label: "11:30 AM", hour: 11, min: 30 },
  { label: "02:00 PM", hour: 14, min: 0 },
  { label: "04:00 PM", hour: 16, min: 0 },
];

const mapLabelToCandidateDbStatus = (label: string): string => {
  const lower = label.toLowerCase();
  if (lower.includes("selected") || lower.includes("offered") || lower.includes("hired")) {
    return "Selected";
  }
  if (lower.includes("reject") || lower.includes("mismatch")) {
    return "Rejected";
  }
  if (lower === "active") return "Active";
  return "In Progress";
};

/** Shown when the list is empty: a next step, not just "nothing found". */
function EmptyProfiles({ loading, hasAny, onClear, addHref }: { loading: boolean; hasAny: boolean; onClear: () => void; addHref: string }) {
  if (loading) {
    return (
      <div className="py-12 flex items-center justify-center gap-2 text-sm text-slate-900 bg-white rounded-2xl border border-slate-200">
        <Loader2 className="w-4 h-4 animate-spin text-primary" /> Loading candidates...
      </div>
    );
  }
  return (
    <div className="py-10 px-6 text-center bg-white rounded-2xl border border-slate-200">
      <Inbox className="w-9 h-9 mx-auto text-slate-400" aria-hidden="true" />
      <p className="mt-3 font-bold text-slate-900">{hasAny ? "No candidates match these filters" : "No candidates yet"}</p>
      <p className="text-sm text-slate-900 mt-1">
        {hasAny ? "Try fewer filters, or clear them to see everyone." : addHref ? "Add a candidate, or bring one in from a resume, and they will show here." : "Candidates will show here once they are added."}
      </p>
      <div className="mt-4 flex flex-wrap justify-center gap-2">
        {hasAny && (
          <button type="button" onClick={onClear} className="min-h-9 py-1.5 px-4 text-sm font-bold rounded-xl border border-slate-200 bg-white text-slate-900 hover:bg-slate-50 transition-colors">
            Clear Filters
          </button>
        )}
        {addHref && (
          <Link to={addHref} className="min-h-9 py-1.5 px-4 text-sm inline-flex items-center gap-2 font-bold rounded-xl bg-primary text-primary-foreground hover:bg-primary/90 transition-colors">
            <UserPlus className="w-4 h-4" aria-hidden="true" /> Add Candidate
          </Link>
        )}
      </div>
    </div>
  );
}

export interface AccountManagerProfilesWorkspaceProps {
  mode: "all" | "rating";
  actorName?: string;
  scopePrefix?: string;
  /** Shown under the summary card, for example a helper only one portal has. */
  extra?: React.ReactNode;
}

export default function AccountManagerProfilesWorkspace({
  mode,
  actorName = "Account Manager",
  scopePrefix = "account_manager",
  extra,
}: AccountManagerProfilesWorkspaceProps) {
  // Clients compare candidates and get a hiring summary; staff search in plain English and draft messages.
  const isClient = scopePrefix === "antern_client";
  const [loadedProfiles, setProfiles] = useState<any[]>([]);
  // Hidden Names: employers judge skills and scores first. Shortlisted candidates show in full.
  const canHideNames = isClient || scopePrefix === "antern_recruiter";
  const [hideNames, setHideNames] = useState(() => {
    try {
      return canHideNames && localStorage.getItem(HIDE_NAMES_KEY) === "1";
    } catch {
      return false;
    }
  });
  const toggleHideNames = () =>
    setHideNames((on) => {
      try {
        localStorage.setItem(HIDE_NAMES_KEY, on ? "0" : "1");
      } catch {
        /* not saved: it still works on this page */
      }
      return !on;
    });
  const profiles = useMemo(() => (hideNames ? loadedProfiles.map(withHiddenName) : loadedProfiles), [hideNames, loadedProfiles]);
  const [skillsList, setSkillsList] = useState<string[]>([]);
  const [interviewers, setInterviewers] = useState<Array<{ id: string; full_name: string }>>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [bannerMessage, setBannerMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const [searchParams] = useSearchParams();
  const quick = useQuickView(CANDIDATE_VIEWS);
  // Only an Account Manager link adds ?mine=1: then just the companies they look after, like the dashboard.
  const myCompanies = useMyCompanyIds(quick.mine);
  // A link such as ?q=JC-1001 opens the list already searched, for example "See Candidates" on a job.
  const [searchTerm, setSearchTerm] = useState(() => searchParams.get("q") || "");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [filterSkill, setFilterSkill] = useState("");
  const [isRated, setIsRated] = useState(mode === "rating");
  const [extraFilters, setExtraFilters] = useState(NO_EXTRA_FILTERS);
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [compareOpen, setCompareOpen] = useState(false);

  const [viewMode, setViewMode] = useState<"card" | "grid">("card");
  const [showMoreFilters, setShowMoreFilters] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Pagination
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 12;

  // Modals
  const [isFeedbackModalOpen, setIsFeedbackModalOpen] = useState(false);
  const [selectedFeedbackProfile, setSelectedFeedbackProfile] = useState<any>(null);

  const [isScheduleModalOpen, setIsScheduleModalOpen] = useState(false);
  const [selectedScheduleProfile, setSelectedScheduleProfile] = useState<any>(null);
  const [isRescheduling, setIsRescheduling] = useState(false);
  const [isConfirmingReschedule, setIsConfirmingReschedule] = useState(false);
  const [rescheduleData, setRescheduleData] = useState({
    date: "",
    time: "10:00 AM",
    interviewerId: "",
    meetingLink: "",
    panelId: "",
  });
  const [panelReady, setPanelReady] = useState(false);

  const [isStatusModalOpen, setIsStatusModalOpen] = useState(false);
  const [selectedStatusProfile, setSelectedStatusProfile] = useState<any>(null);
  const [statusUpdateData, setStatusUpdateData] = useState({ status: "", nextFollowUp: "", comments: "" });
  const [isConfirmingStatusUpdate, setIsConfirmingStatusUpdate] = useState(false);

  const [isHistoryModalOpen, setIsHistoryModalOpen] = useState(false);
  const [selectedHistoryProfile, setSelectedHistoryProfile] = useState<any>(null);
  const [historyRows, setHistoryRows] = useState<any[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyPage, setHistoryPage] = useState(1);
  const historyItemsPerPage = 5;

  const [isViewModalOpen, setIsViewModalOpen] = useState(false);
  const [selectedViewProfile, setSelectedViewProfile] = useState<any>(null);

  // Quick check Slide-over
  const [triageOpen, setTriageOpen] = useState(false);
  const [triageProfile, setTriageProfile] = useState<any>(null);

  // Persisted vendor/client badge logo (localStorage)
  const [vendorLogoUrl, setVendorLogoUrl] = useState<string>(() => {
    try {
      return localStorage.getItem("iai_am_vendor_logo") || "";
    } catch {
      return "";
    }
  });

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === "string" ? reader.result : "";
      if (dataUrl) {
        setVendorLogoUrl(dataUrl);
        try {
          localStorage.setItem("iai_am_vendor_logo", dataUrl);
        } catch {
          // ignore quota error
        }
      }
    };
    reader.readAsDataURL(file);
  };

  const loadData = async () => {
    setIsLoading(true);
    try {
      const [pool, lookups, intRes, panelRes] = await Promise.all([
        fetchCandidateProfilesPool(),
        fetchLookupOptions(),
        supabase
          .from("interviews")
          .select(
            "id, candidate_id, interviewer_id, company_id, skill_id, skills, scheduled_at, status, rating, feedback, meeting_link, recording_url, scores, did_well, work_on, is_genuine, recommend_next_round, interviewer:interviewers(full_name)"
          )
          .order("scheduled_at", { ascending: false }),
        supabase
          .from("interviewer_directory")
          .select("id, full_name")
          .order("full_name"),
      ]);

      setSkillsList(lookups.skills.map((s) => s.name));
      setInterviewers((panelRes.data || []) as Array<{ id: string; full_name: string }>);

      const interviewByCandidate = new Map<string, any>();
      // Every interview of a candidate, for the lists a dashboard opens (?show=today and so on).
      const factsByCandidate = new Map<string, InterviewFact[]>();
      // Every interview, newest first, for the hiring summary and the comparison.
      const allByCandidate = new Map<string, InterviewFacts[]>();
      (intRes.data || []).forEach((iv: any) => {
        if (iv.candidate_id && !interviewByCandidate.has(iv.candidate_id)) {
          interviewByCandidate.set(iv.candidate_id, iv);
        }
        if (iv.candidate_id) {
          factsByCandidate.set(iv.candidate_id, [
            ...(factsByCandidate.get(iv.candidate_id) || []),
            { at: iv.scheduled_at || "", status: iv.status || "", interviewerId: iv.interviewer_id || null, rating: iv.rating === null || iv.rating === undefined ? null : Number(iv.rating) },
          ]);
        }
        if (iv.candidate_id && iv.status === "completed") {
          allByCandidate.set(iv.candidate_id, [...(allByCandidate.get(iv.candidate_id) || []), toInterviewFacts(iv)]);
        }
      });

      setProfiles(
        pool.map((p) => {
          const iv = interviewByCandidate.get(p.id);
          const panel = unwrapRel<{ full_name: string }>(iv?.interviewer);
          const scheduledIso = iv?.scheduled_at || "";
          const formattedTime = scheduledIso
            ? new Date(scheduledIso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
            : "Unscheduled";
          const numericRating = Number(iv?.rating ?? p.numericRating ?? 0);
          const parsedScores = Array.isArray(iv?.scores)
            ? iv.scores.filter((s: any) => s && typeof s.skill === "string")
            : [];

          return {
            id: p.shortId,
            dbId: p.id,
            interviewId: iv?.id || null,
            interviewerId: iv?.interviewer_id || "",
            interviewerName: panel?.full_name || p.interviewerName || "No interviewer yet",
            companyId: p.companyId,
            companyName: p.companyName,
            skillId: iv?.skill_id || p.skillId,
            city: p.city || "Bengaluru",
            name: p.name,
            email: p.email,
            mobile: p.mobile,
            designation: p.designation,
            experience: p.experience,
            jobCode: p.jobCode,
            recruiter: p.recruiter,
            vendorSource: p.vendorSource || "Direct Source",
            interviewDate: scheduledIso ? toLocalDateString(new Date(scheduledIso)) : p.interviewDate,
            interviewTime: formattedTime,
            createdDate: p.createdDate,
            rating: numericRating,
            status: p.status,
            primarySkill: p.primarySkill,
            meetingUrl: iv?.meeting_link || p.meetingUrl || "",
            recordingUrl: iv?.recording_url || p.recordingUrl || "",
            feedback: iv?.feedback || p.feedback || "",
            didWell: iv?.did_well || "",
            workOn: iv?.work_on || "",
            scores: parsedScores,
            isGenuine: iv?.is_genuine ?? true,
            recommendNextRound: iv?.recommend_next_round ?? numericRating >= 3.5,
            interviews: allByCandidate.get(p.id) || [],
            facts: { rawStatus: p.rawStatus || "", createdDate: p.createdDate || "", interviews: factsByCandidate.get(p.id) || [] } as CandidateFact,
          };
        })
      );
    } catch (err: any) {
      setBannerMessage({ type: "error", text: err?.message || "Could not load profiles. Please try again." });
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    setIsRated(mode === "rating");
  }, [mode]);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, startDate, endDate, filterSkill, isRated, extraFilters, quick.show, quick.from, quick.to]);

  const filteredProfiles = useMemo(() => {
    return profiles.filter((p) => {
      const q = searchTerm.toLowerCase();
      const matchSearch =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.companyName.toLowerCase().includes(q) ||
        p.jobCode.toLowerCase().includes(q);
      const matchSkill = filterSkill ? p.primarySkill === filterSkill : true;
      const matchRated = isRated ? p.rating > 0 : true;
      const matchExtra =
        (!extraFilters.status || p.status === extraFilters.status) &&
        (!extraFilters.minRating || p.rating >= extraFilters.minRating) &&
        (!extraFilters.minExperience || (parseFloat(p.experience) || 0) >= extraFilters.minExperience);

      let matchDate = true;
      if (startDate && endDate) {
        matchDate = p.interviewDate >= startDate && p.interviewDate <= endDate;
      } else if (startDate) {
        matchDate = p.interviewDate >= startDate;
      } else if (endDate) {
        matchDate = p.interviewDate <= endDate;
      }

      const matchQuick =
        (!quick.show || candidateMatches(quick.show, p.facts, quick.from, quick.to)) && (!quick.mine || !myCompanies || myCompanies.has(p.companyId));
      return matchSearch && matchSkill && matchRated && matchDate && matchExtra && matchQuick;
    });
  }, [profiles, searchTerm, filterSkill, isRated, startDate, endDate, extraFilters, quick.show, quick.from, quick.to, quick.mine, myCompanies]);

  const statusOptions = useMemo(() => [...new Set<string>(profiles.map((p) => p.status).filter(Boolean))].sort(), [profiles]);
  const compareProfiles = compareIds.map((id) => profiles.find((p) => p.id === id)).filter(Boolean);
  const toggleCompare = (id: string) =>
    setCompareIds((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : ids.length < 4 ? [...ids, id] : ids));
  const toCompareSubject = (p: any) => ({
    id: p.id,
    name: p.name,
    skill: p.primarySkill,
    experience: p.experience,
    status: p.status,
    jobCode: p.jobCode,
    rating: p.rating,
    interviews: p.interviews || [],
  });

  const totalPages = Math.max(1, Math.ceil(filteredProfiles.length / itemsPerPage));
  const paginatedProfiles = filteredProfiles.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  );

  const handleReload = () => {
    setSearchTerm("");
    setStartDate("");
    setEndDate("");
    setFilterSkill("");
    setIsRated(mode === "rating");
    setExtraFilters(NO_EXTRA_FILTERS);
    loadData();
  };

  const openFeedbackModal = (prof: any) => {
    setSelectedFeedbackProfile(prof);
    setIsFeedbackModalOpen(true);
  };

  const openScheduleModal = (prof: any) => {
    setSelectedScheduleProfile(prof);
    setIsRescheduling(false);
    setIsConfirmingReschedule(false);
    setRescheduleData({
      date: prof.interviewDate && prof.interviewDate !== "—" ? prof.interviewDate : toLocalDateString(new Date()),
      time: TIME_SLOTS[0].label,
      interviewerId: prof.interviewerId || interviewers[0]?.id || "",
      meetingLink: prof.meetingUrl || "",
      panelId: "",
    });
    setIsScheduleModalOpen(true);
  };

  const openStatusModal = (prof: any) => {
    setSelectedStatusProfile(prof);
    setIsConfirmingStatusUpdate(false);
    setStatusUpdateData({ status: prof.status || "", nextFollowUp: "", comments: "" });
    setIsStatusModalOpen(true);
  };

  /** Client's quick decision: opens the status form already filled, so they can add a reason and save. */
  const openDecision = (prof: any, label: "Selected" | "Client Rejected") => {
    setSelectedStatusProfile(prof);
    setIsConfirmingStatusUpdate(false);
    setStatusUpdateData({ status: label, nextFollowUp: "", comments: "" });
    setIsStatusModalOpen(true);
  };
  const isDecided = (status: string) => /select|offer|hired|reject/i.test(status || "");

  const openHistoryModal = async (prof: any) => {
    setSelectedHistoryProfile(prof);
    setHistoryPage(1);
    setIsHistoryModalOpen(true);
    setHistoryLoading(true);
    try {
      const [candHist, intHist] = await Promise.all([
        fetchAuditHistory("candidate", prof.dbId),
        prof.interviewId ? fetchAuditHistory("interview", prof.interviewId) : Promise.resolve([]),
      ]);
      const combined = [...candHist, ...intHist].sort(
        (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      );
      if (combined.length > 0) {
        setHistoryRows(
          combined.map((h) => ({
            id: h.id,
            statusName: h.status_label,
            followUpDate: h.follow_up_date || "—",
            createdDate: toLocalDateString(new Date(h.created_at)),
            comments: h.notes || "Status logged.",
          }))
        );
      } else {
        setHistoryRows([
          {
            id: "seed-initial",
            statusName: prof.status,
            followUpDate: prof.interviewDate || "—",
            createdDate: prof.createdDate,
            comments: prof.feedback || "Candidate added.",
          },
        ]);
      }
    } finally {
      setHistoryLoading(false);
    }
  };

  const openViewModal = (prof: any) => {
    setSelectedViewProfile(prof);
    setIsViewModalOpen(true);
    recordProfileView({ candidate: prof.dbId });
  };

  const handleCopyMobile = (profId: string, mobile: string, e: React.MouseEvent) => {
    e.stopPropagation();
    navigator.clipboard.writeText(mobile);
    setCopiedId(profId);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleOpenRecording = (prof: any) => {
    if (prof.recordingUrl) {
      window.open(prof.recordingUrl, "_blank", "noopener,noreferrer");
    } else {
      setBannerMessage({
        type: "error",
        text: `No recording URL has been uploaded yet for ${prof.name}.`,
      });
    }
  };

  const handleDownloadScorecard = (prof: any) => {
    const scoreLines =
      prof.scores && prof.scores.length > 0
        ? prof.scores.map((s: any) => `  - ${s.skill}: ${s.score} / 5`).join("\n")
        : "  - Overall Score: " + (prof.rating > 0 ? `${prof.rating} / 5` : "Unrated");

    const report = [
      `IAMINTERVIEWED — INTERVIEW SCORES`,
      `========================================`,
      `Candidate: ${prof.name} (${prof.id})`,
      `Designation: ${prof.designation} • Skill: ${prof.primarySkill}`,
      `Company / Job Code: ${prof.companyName} (${prof.jobCode})`,
      `Interviewer: ${prof.interviewerName}`,
      `Interview Date: ${prof.interviewDate} (${prof.interviewTime})`,
      `Overall Rating: ${prof.rating > 0 ? `${prof.rating.toFixed(1)} / 5.0` : "Unrated"}`,
      `Genuine Assessment: ${prof.isGenuine ? "Yes" : "Flagged"}`,
      `Recommend Next Round: ${prof.recommendNextRound ? "Yes" : "No"}`,
      ``,
      `SKILL BREAKDOWN`,
      scoreLines,
      ``,
      `WHAT WENT WELL`,
      prof.didWell || "Not specified.",
      ``,
      `AREAS TO IMPROVE`,
      prof.workOn || "Not specified.",
      ``,
      `INTERVIEWER COMMENTS`,
      prof.feedback || "No additional notes recorded.",
    ].join("\n");

    const blob = new Blob([report], { type: "text/plain;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${prof.name.replace(/\s+/g, "_")}_Feedback_${prof.id}.txt`;
    a.click();
    URL.revokeObjectURL(url);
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
            meeting_link: rescheduleData.meetingLink || selectedScheduleProfile.meetingUrl || null,
            status: "scheduled",
            ...(panelReady && { panel_id: rescheduleData.panelId || null }),
          })
          .eq("id", selectedScheduleProfile.interviewId);
        if (error) return;
      } else {
        const { error } = await supabase.from("interviews").insert({
          candidate_id: selectedScheduleProfile.dbId,
          interviewer_id: rescheduleData.interviewerId || null,
          company_id: selectedScheduleProfile.companyId || null,
          skill_id: selectedScheduleProfile.skillId || null,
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
        statusLabel: "Rescheduled",
        followUpDate: rescheduleData.date,
        notes: `Interview scheduled for ${rescheduleData.date} at ${rescheduleData.time}.`,
        actorName,
      });

      setIsConfirmingReschedule(false);
      setIsScheduleModalOpen(false);
      setBannerMessage({
        type: "success",
        text: `Interview updated for ${selectedScheduleProfile.name} on ${rescheduleData.date} (${rescheduleData.time}).`,
      });
      await loadData();
    } catch (err: any) {
      setBannerMessage({ type: "error", text: err?.message || "Failed to save schedule change." });
    } finally {
      setIsSaving(false);
    }
  };

  const handleConfirmStatusUpdate = async () => {
    if (!selectedStatusProfile || !statusUpdateData.status) return;
    setIsSaving(true);
    try {
      const mappedDbStatus = mapLabelToCandidateDbStatus(statusUpdateData.status);
      if (!(await updateCandidateStatusInDb(selectedStatusProfile.dbId, mappedDbStatus))) return;
      await appendAuditHistory({
        entityType: "candidate",
        entityId: selectedStatusProfile.dbId,
        statusLabel: statusUpdateData.status,
        followUpDate: statusUpdateData.nextFollowUp || undefined,
        notes: statusUpdateData.comments || `Status updated to ${statusUpdateData.status}.`,
        actorName,
      });

      setIsConfirmingStatusUpdate(false);
      setIsStatusModalOpen(false);
      setBannerMessage({
        type: "success",
        text: `Updated ${selectedStatusProfile.name} to ${statusUpdateData.status}.`,
      });
      await loadData();
    } catch (err: any) {
      setBannerMessage({ type: "error", text: err?.message || "Failed to update candidate status." });
    } finally {
      setIsSaving(false);
    }
  };

  const renderStars = (rating: number) => {
    if (!rating || rating <= 0) return <span className="text-slate-900 text-xs font-bold">Unrated</span>;
    return (
      <div className="flex items-center">
        {[1, 2, 3, 4, 5].map((star) => (
          <Star
            key={star}
            className={`w-3.5 h-3.5 ${star <= Math.round(rating) ? "text-amber-400 fill-amber-400" : "text-slate-200"}`}
          />
        ))}
      </div>
    );
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case "Selected":
        return "bg-green-100 text-green-700";
      case "Rejected":
        return "bg-rose-100 text-rose-700";
      case "Completed":
        return "bg-blue-100 text-blue-700";
      case "Scheduled":
        return "bg-amber-100 text-amber-700";
      default:
        return "bg-slate-100 text-slate-700";
    }
  };

  const avgRating = useMemo(() => {
    const rated = filteredProfiles.filter((p) => p.rating > 0);
    if (rated.length === 0) return 0;
    return Number((rated.reduce((s, p) => s + p.rating, 0) / rated.length).toFixed(2));
  }, [filteredProfiles]);

  const moreFilterCount = [startDate, endDate, filterSkill].filter(Boolean).length + (isRated && mode !== "rating" ? 1 : 0);

  const pageTitle = mode === "rating" ? "View Ratings & Feedback" : "All Profiles";
  const pageSubtitle =
    mode === "rating"
      ? "See finished interview scores, interviewer feedback and hiring suggestions"
      : "Browse and manage all candidate profiles and interview statuses";

  return (
    <div className="w-full space-y-8">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 relative z-10">
        <div>
          <motion.h1
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            className="text-2xl font-bold font-heading text-foreground"
          >
            {pageTitle}
          </motion.h1>
          <motion.p
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            className="text-slate-900 mt-2 font-medium"
          >
            {pageSubtitle}
          </motion.p>
        </div>
      </div>

      {bannerMessage && (
        <div
          className={`px-4 py-3 rounded-2xl border text-sm font-semibold flex items-center justify-between gap-3 ${
            bannerMessage.type === "success"
              ? "bg-emerald-50 border-emerald-200 text-emerald-700"
              : "bg-rose-50 border-rose-200 text-rose-700"
          }`}
        >
          <span className="flex items-center gap-2">
            {bannerMessage.type === "success" ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
            {bannerMessage.text}
          </span>
          <button onClick={() => setBannerMessage(null)} className="p-1 hover:opacity-70">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <HelperGroup>
      <AdminBriefingCard
        title={mode === "rating" ? "Summary of interview results" : "Summary of candidates and their status"}
        subtitle="A short summary of interview scores, shortlisted candidates and what to follow up first"
        scope={mode === "rating" ? `${scopePrefix}_view_rating` : `${scopePrefix}_all_profiles`}
        summaryData={{
          totalProfiles: profiles.length,
          filteredProfiles: filteredProfiles.length,
          ratedCount: filteredProfiles.filter((p) => p.rating > 0).length,
          averageRating: avgRating,
          recommendNextRoundCount: filteredProfiles.filter((p) => p.recommendNextRound).length,
          sampleProfiles: filteredProfiles.slice(0, 20).map((p) => ({
            name: p.name,
            company: p.companyName,
            skill: p.primarySkill,
            status: p.status,
            rating: p.rating,
            recommendNextRound: p.recommendNextRound,
          })),
        }}
      />

      {mode === "all" && <SecondChancePoolCard />}

      {extra}
      </HelperGroup>

      {/* Toolbar: one search box, the rest under More Filters */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex flex-col gap-3 bg-white p-4 rounded-2xl border border-slate-200 shadow-sm relative z-20"
      >
        <PlainSearchBox
          smart={!isClient}
          query={searchTerm}
          onQueryChange={setSearchTerm}
          skills={skillsList}
          statuses={statusOptions}
          onApply={(f) => {
            setSearchTerm(f.search);
            setFilterSkill(f.skill);
            setStartDate(f.from);
            setEndDate(f.to);
            setIsRated(f.ratedOnly || mode === "rating");
            setExtraFilters({ status: f.status, minRating: f.minRating, minExperience: f.minExperience });
            if (f.skill || f.from || f.to) setShowMoreFilters(true);
          }}
        >
          <button
            type="button"
            aria-expanded={showMoreFilters}
            onClick={() => setShowMoreFilters((v) => !v)}
            className={`min-h-9 py-1.5 px-4 text-sm inline-flex items-center gap-2 rounded-xl font-bold border transition-colors shrink-0 ${showMoreFilters ? "bg-blue-50 border-blue-100 text-brand-strong" : "bg-white border-slate-200 text-slate-900 hover:bg-slate-50"}`}
          >
            <SlidersHorizontal className="w-4 h-4" aria-hidden="true" />
            More Filters
            {moreFilterCount > 0 && <span className="text-xs px-1.5 rounded-md bg-primary text-primary-foreground">{moreFilterCount}</span>}
          </button>
          <div className="flex bg-slate-100 p-1 rounded-xl shrink-0" role="group" aria-label="View">
            <button
              type="button"
              onClick={() => setViewMode("card")}
              aria-pressed={viewMode === "card"}
              className={`w-7 h-7 rounded-lg flex items-center justify-center transition-all ${viewMode === "card" ? "bg-white text-primary shadow-sm" : "text-slate-900 hover:text-brand-strong"}`}
              title="Card View"
            >
              <LayoutGrid className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode("grid")}
              aria-pressed={viewMode === "grid"}
              className={`w-7 h-7 rounded-lg flex items-center justify-center transition-all ${viewMode === "grid" ? "bg-white text-primary shadow-sm" : "text-slate-900 hover:text-brand-strong"}`}
              title="List View"
            >
              <List className="w-4 h-4" />
            </button>
          </div>
          <button
            type="button"
            onClick={handleReload}
            className="min-h-9 py-1.5 px-4 text-sm inline-flex items-center justify-center gap-2 bg-slate-100 text-slate-900 font-bold rounded-xl hover:bg-slate-200 transition-all shrink-0"
            title="Clear filters and reload"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? "animate-spin" : ""}`} />
            Reset
          </button>
          {canHideNames && (
            <button
              type="button"
              aria-pressed={hideNames}
              onClick={toggleHideNames}
              title="Hide names and contact details until you shortlist a candidate"
              className={`min-h-9 py-1.5 px-4 text-sm inline-flex items-center justify-center gap-2 rounded-xl font-bold border transition-colors shrink-0 ${hideNames ? "bg-blue-50 border-blue-100 text-brand-strong" : "bg-white border-slate-200 text-slate-900 hover:bg-slate-50"}`}
            >
              {hideNames ? <EyeOff className="w-4 h-4" aria-hidden="true" /> : <Eye className="w-4 h-4" aria-hidden="true" />}
              {hideNames ? "Names Hidden" : "Hide Names"}
            </button>
          )}
        </PlainSearchBox>

        {showMoreFilters && (
          <div className="flex flex-wrap items-end gap-3 pt-3 border-t border-slate-100">
            <label className="flex flex-col gap-1 text-xs font-bold text-slate-900">
              From
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-40 bg-slate-50 border border-slate-200 rounded-xl px-3 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary h-[42px]"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs font-bold text-slate-900">
              To
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-40 bg-slate-50 border border-slate-200 rounded-xl px-3 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary h-[42px]"
              />
            </label>
            <div className="flex flex-col gap-1 text-xs font-bold text-slate-900 w-full sm:w-52">
              Primary Skill
              <SearchableSelect
                value={filterSkill}
                onChange={setFilterSkill}
                options={[{ value: "", label: "All Primary Skills" }, ...skillsList.map((sk) => ({ value: sk, label: sk }))]}
                placeholder="Primary Skill"
                className="h-[42px]"
              />
            </div>
            <label className="flex items-center gap-2 cursor-pointer h-[42px] px-2">
              <input type="checkbox" checked={isRated} onChange={(e) => setIsRated(e.target.checked)} className="w-4 h-4 accent-[var(--color-brand)]" />
              <span className="text-sm font-semibold text-slate-900">Rated Only</span>
            </label>
          </div>
        )}
      </motion.div>

      <ExtraFilterChips filters={extraFilters} onChange={setExtraFilters} />

      {hideNames && (
        <p role="status" className="text-sm text-slate-900 bg-blue-50 border border-blue-100 rounded-xl px-4 py-2.5">
          Names, contact details and agencies are hidden, so you judge skills and scores first. They show as soon as you shortlist a candidate.
        </p>
      )}

      {!isLoading && <QuickViewBar kind="candidate" show={quick.show} from={quick.from} to={quick.to} count={filteredProfiles.length} onClear={quick.clear} />}

      {/* Grid / Table View Content */}
      {isClient && compareIds.length === 0 && profiles.length > 1 && (
        <p className="text-sm text-slate-900 -mb-2">Tick <span className="font-bold">Compare</span> on 2 to 4 candidates to see them side by side.</p>
      )}
      {viewMode === "grid" ? (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden relative z-0">
          <div className="overflow-x-auto min-h-[360px]">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 text-slate-900 font-bold border-b border-slate-200">
                <tr>
                  <th className="px-6 py-4">Name</th>
                  <th className="px-6 py-4">Company / Recruiter</th>
                  <th className="px-6 py-4">Interview Date</th>
                  <th className="px-6 py-4">Rating</th>
                  <th className="px-6 py-4">Status</th>
                  <th className="px-6 py-4 text-center">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                <AnimatePresence>
                  {paginatedProfiles.map((prof, index) => (
                    <motion.tr
                      key={prof.id}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, scale: 0.95 }}
                      transition={{ delay: index * 0.02 }}
                      className="hover:bg-slate-50/50 transition-colors group"
                    >
                      <td className="px-6 py-4">
                        <div className="font-bold text-slate-800 truncate" title={prof.name}>{prof.name}</div>
                        <div
                          className="flex items-center gap-2 mt-1 group/copy cursor-pointer w-fit"
                          onClick={(e) => handleCopyMobile(prof.id, prof.mobile, e)}
                          title="Copy Mobile Number"
                        >
                          <span className="text-xs text-slate-900 group-hover/copy:text-primary transition-colors">{prof.mobile}</span>
                          {copiedId === prof.id ? (
                            <CheckCircle2 className="w-3 h-3 text-green-500" />
                          ) : (
                            <Copy className="w-3 h-3 opacity-0 group-hover/copy:opacity-100 transition-opacity text-slate-900 group-hover/copy:text-primary" />
                          )}
                        </div>
                      </td>
                      <td className="px-6 py-4 font-medium text-slate-900">
                        <div className="font-semibold text-slate-700">{prof.companyName}</div>
                        <div className="text-xs text-slate-900">{prof.recruiter}</div>
                      </td>
                      <td className="px-6 py-4">
                        <div className="font-medium text-slate-800">{prof.interviewDate}</div>
                        <div className="text-xs text-slate-900 mt-0.5">{prof.interviewTime}</div>
                      </td>
                      <td className="px-6 py-4">{renderStars(prof.rating)}</td>
                      <td className="px-6 py-4 font-medium">
                        <span className={`inline-flex items-center px-2 py-1 rounded-lg text-xs font-bold ${getStatusColor(prof.status)}`}>
                          {prof.status}
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex items-center justify-center gap-1.5">
                          {isClient && (
                            <label className="inline-flex items-center gap-1 px-1.5 text-xs font-bold text-slate-900 cursor-pointer" title="Choose up to 4 candidates to compare">
                              <input
                                type="checkbox"
                                checked={compareIds.includes(prof.id)}
                                disabled={!compareIds.includes(prof.id) && compareIds.length >= 4}
                                onChange={() => toggleCompare(prof.id)}
                                className="w-4 h-4 rounded accent-brand"
                              />
                              Compare
                            </label>
                          )}
                          {isClient && !isDecided(prof.status) && (
                            <>
                              <button onClick={() => openDecision(prof, "Selected")} className="p-1.5 rounded-lg text-emerald-600 hover:bg-emerald-50 transition-all" title="Select" aria-label={`Select ${prof.name}`}>
                                <ThumbsUp className="w-4 h-4" />
                              </button>
                              <button onClick={() => openDecision(prof, "Client Rejected")} className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 transition-all" title="Reject" aria-label={`Reject ${prof.name}`}>
                                <ThumbsDown className="w-4 h-4" />
                              </button>
                            </>
                          )}
                          <button
                            onClick={() => { setTriageProfile(prof); setTriageOpen(true); }}
                            className="p-1.5 rounded-lg text-purple-600 hover:bg-purple-50 transition-all"
                            title="Candidate check"
                          >
                            <Sparkles className="w-4 h-4" />
                          </button>
                          <button onClick={() => openViewModal(prof)} className="p-1.5 rounded-lg text-blue-500 hover:bg-blue-50 transition-all" title="View All Data">
                            <Eye className="w-4 h-4" />
                          </button>
                          <button onClick={() => openFeedbackModal(prof)} className="p-1.5 rounded-lg text-amber-500 hover:bg-amber-50 transition-all" title="Feedback Report">
                            <Star className="w-4 h-4" />
                          </button>
                          <button onClick={() => openScheduleModal(prof)} className="p-1.5 rounded-lg text-teal-600 hover:bg-teal-50 transition-all" title="Schedule / Reschedule">
                            <CalendarClock className="w-4 h-4" />
                          </button>
                          <button onClick={() => handleOpenRecording(prof)} className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 transition-all" title="Open Recording">
                            <Video className="w-4 h-4" />
                          </button>
                          <button onClick={() => openStatusModal(prof)} className="p-1.5 rounded-lg text-indigo-500 hover:bg-indigo-50 transition-all" title="Update Status">
                            <FileEdit className="w-4 h-4" />
                          </button>
                          <button onClick={() => openHistoryModal(prof)} className="p-1.5 rounded-lg text-slate-900 hover:bg-slate-100 transition-all" title="View History">
                            <History className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </motion.tr>
                  ))}
                  {filteredProfiles.length === 0 && (
                    <tr>
                      <td colSpan={6} className="p-4">
                        <EmptyProfiles
                  loading={isLoading}
                  hasAny={profiles.length > 0}
                  onClear={handleReload}
                  addHref={scopePrefix === "account_manager" ? "/dashboard/account-manager/company/add-profiles" : ""}
                  
                />
                      </td>
                    </tr>
                  )}
                </AnimatePresence>
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6 relative z-0">
          <AnimatePresence>
            {paginatedProfiles.map((prof, index) => (
              <motion.div
                key={prof.id}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95 }}
                transition={{ delay: index * 0.03 }}
                className="bg-white rounded-xl border border-slate-200 shadow-sm hover:shadow-md transition-shadow p-4 flex flex-col h-full"
              >
                <div className="flex justify-between items-start mb-2">
                  <div className="min-w-0 pr-3 flex-1">
                    <h3 className="text-base font-bold text-slate-800 truncate" title={prof.name}>
                      {prof.name}
                    </h3>
                    <div
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-900 mt-0.5 cursor-pointer group/copy hover:text-primary transition-colors w-fit"
                      onClick={(e) => handleCopyMobile(prof.id, prof.mobile, e)}
                      title="Copy Mobile"
                    >
                      <Phone className="w-3 h-3 text-slate-900 group-hover/copy:text-primary" />
                      {prof.mobile}
                      {copiedId === prof.id ? (
                        <CheckCircle2 className="w-3 h-3 text-green-500 ml-0.5" />
                      ) : (
                        <Copy className="w-3 h-3 opacity-0 group-hover/copy:opacity-100 transition-opacity ml-0.5" />
                      )}
                    </div>
                  </div>
                  <div className="flex flex-col items-end gap-1 shrink-0">
                    <span className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-bold shrink-0 ${getStatusColor(prof.status)}`}>
                      {prof.status}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 mb-3">
                  <div className="bg-slate-50 p-2 rounded-lg border border-slate-100">
                    <div className="text-[10px] font-bold text-slate-900 mb-0.5 flex items-center gap-1"><Briefcase className="w-3 h-3" /> Role • Client</div>
                    <div className="text-xs font-semibold text-slate-700 truncate">{prof.primarySkill} • {prof.companyName}</div>
                  </div>
                  <div className="bg-primary/5 p-2 rounded-lg border border-primary/10">
                    <div className="text-[10px] font-bold text-primary/70 mb-0.5 flex items-center gap-1"><Calendar className="w-3 h-3" /> Interview</div>
                    <div className="text-xs font-semibold text-primary truncate">
                      {prof.interviewDate} <span className="text-[10px] font-medium opacity-80 ml-0.5">{prof.interviewTime}</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 mb-3">
                  {prof.meetingUrl ? (
                    <a
                      href={prof.meetingUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-7 py-1 px-3 text-xs font-semibold flex justify-center items-center gap-1.5 text-blue-600 hover:bg-blue-100 bg-blue-50 rounded-lg border border-blue-100 flex-1 transition-colors"
                    >
                      <Video className="w-3 h-3" /> Join Meeting
                    </a>
                  ) : (
                    <button
                      onClick={() => openScheduleModal(prof)}
                      className="min-h-7 py-1 px-3 text-xs font-semibold flex justify-center items-center gap-1.5 text-slate-900 hover:bg-slate-100 bg-slate-50 rounded-lg border border-slate-200 flex-1 transition-colors"
                    >
                      <CalendarClock className="w-3 h-3" /> Schedule Slot
                    </button>
                  )}

                  {prof.recordingUrl ? (
                    <a
                      href={prof.recordingUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-center gap-1.5 text-[11px] font-semibold text-purple-600 bg-purple-50 hover:bg-purple-100 px-2 py-1.5 rounded-lg border border-purple-100 flex-1 transition-colors truncate"
                    >
                      <PlayCircle className="w-3 h-3 shrink-0" /> Recording
                    </a>
                  ) : (
                    <button
                      onClick={() => openFeedbackModal(prof)}
                      className="flex items-center justify-center gap-1.5 text-[11px] font-semibold text-amber-700 bg-amber-50 hover:bg-amber-100 px-2 py-1.5 rounded-lg border border-amber-100 flex-1 transition-colors truncate"
                    >
                      <Star className="w-3 h-3 shrink-0" /> Scores
                    </button>
                  )}
                </div>

                {isClient && !isDecided(prof.status) && (
                  <div className="mt-auto pt-3 flex gap-2">
                    <button type="button" onClick={() => openDecision(prof, "Selected")} aria-label={`Select ${prof.name}`} className="min-h-7 py-1 px-3 text-xs flex-1 inline-flex items-center justify-center gap-1 rounded-xl font-bold bg-emerald-50 text-emerald-700 border border-emerald-100 hover:bg-emerald-100 transition-colors">
                      <ThumbsUp className="w-3.5 h-3.5" aria-hidden="true" /> Select
                    </button>
                    <button type="button" onClick={() => openDecision(prof, "Client Rejected")} aria-label={`Reject ${prof.name}`} className="min-h-7 py-1 px-3 text-xs flex-1 inline-flex items-center justify-center gap-1 rounded-xl font-bold bg-rose-50 text-rose-700 border border-rose-100 hover:bg-rose-100 transition-colors">
                      <ThumbsDown className="w-3.5 h-3.5" aria-hidden="true" /> Reject
                    </button>
                  </div>
                )}
                <div className={`${isClient && !isDecided(prof.status) ? "mt-3" : "mt-auto"} pt-3 border-t border-slate-100 flex items-center justify-between gap-2`}>
                  <div className="flex items-center gap-1.5" aria-label={prof.rating > 0 ? `Rated ${prof.rating.toFixed(1)} out of 5` : "Not rated yet"}>
                    {renderStars(prof.rating)}
                    {prof.rating > 0 && <span className="text-xs font-bold text-slate-900">{prof.rating.toFixed(1)}</span>}
                  </div>
                  <div className="flex items-center gap-1.5">
                    {isClient && (
                      <label className="inline-flex items-center gap-1 px-1.5 text-[11px] font-bold text-slate-900 cursor-pointer" title="Choose up to 4 candidates to compare">
                        <input
                          type="checkbox"
                          checked={compareIds.includes(prof.id)}
                          disabled={!compareIds.includes(prof.id) && compareIds.length >= 4}
                          onChange={() => toggleCompare(prof.id)}
                          className="w-3.5 h-3.5 rounded accent-brand"
                        />
                        Compare
                      </label>
                    )}
                    <button type="button" onClick={() => openViewModal(prof)} className="min-h-7 py-1 px-3 text-xs inline-flex items-center gap-1 rounded-xl font-bold bg-blue-50 text-brand-strong hover:bg-blue-100 transition-colors">
                      <Eye className="w-3.5 h-3.5" aria-hidden="true" /> Details
                    </button>
                    <MoreMenu
                      small
                      items={[
                        { label: "Candidate Check", icon: Sparkles, onClick: () => { setTriageProfile(prof); setTriageOpen(true); } },
                        { label: "Feedback Report", icon: Star, onClick: () => openFeedbackModal(prof) },
                        { label: "Schedule or Move", icon: CalendarClock, onClick: () => openScheduleModal(prof) },
                        { label: "Update Status", icon: FileEdit, onClick: () => openStatusModal(prof) },
                        { label: "History", icon: History, onClick: () => openHistoryModal(prof) },
                      ]}
                    />
                  </div>
                </div>
              </motion.div>
            ))}
            {filteredProfiles.length === 0 && (
              <div className="col-span-full">
                <EmptyProfiles
                  loading={isLoading}
                  hasAny={profiles.length > 0}
                  onClear={handleReload}
                  addHref={scopePrefix === "account_manager" ? "/dashboard/account-manager/company/add-profiles" : ""}
                  
                />
              </div>
            )}
          </AnimatePresence>
        </div>
      )}

      {isClient && compareIds.length > 0 && (
        <div className="sticky bottom-4 z-40 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white px-4 py-3 rounded-2xl border border-blue-100 shadow-lg">
          <p className="text-sm text-slate-700">
            <span className="font-bold">{compareProfiles.length} chosen:</span> {compareProfiles.map((p: any) => p.name).join(", ")}
            {compareProfiles.length < 2 && <span className="text-slate-900"> Tick one more candidate to compare.</span>}
          </p>
          <div className="flex gap-2 shrink-0">
            <button type="button" onClick={() => setCompareIds([])} className="min-h-9 py-1.5 px-4 text-sm bg-slate-100 text-slate-900 font-bold rounded-xl hover:bg-slate-200 transition-all">
              Clear
            </button>
            <button
              type="button"
              disabled={compareProfiles.length < 2}
              onClick={() => setCompareOpen(true)}
              className="min-h-9 py-1.5 px-4 text-sm inline-flex items-center gap-2 bg-primary text-white font-bold rounded-xl hover:bg-primary/90 transition-all disabled:opacity-50"
            >
              <Sparkles className="w-4 h-4" aria-hidden="true" />
              Compare Side by Side
            </button>
          </div>
        </div>
      )}
      {isClient && (
        <ComparePanel open={compareOpen} onOpenChange={setCompareOpen} subjects={compareProfiles.map(toCompareSubject)} />
      )}

      {/* Pagination Controls */}
      {totalPages > 1 && filteredProfiles.length > 0 && (
        <motion.div
          layout
          className="flex items-center justify-between bg-white px-4 py-3 sm:px-6 rounded-2xl border border-slate-200 shadow-sm mt-4 relative z-0"
        >
          <div className="hidden sm:flex sm:flex-1 sm:items-center sm:justify-between">
            <div>
              <p className="text-sm text-slate-900">
                Showing <span className="font-medium text-slate-900">{(currentPage - 1) * itemsPerPage + 1}</span> to{" "}
                <span className="font-medium text-slate-900">{Math.min(currentPage * itemsPerPage, filteredProfiles.length)}</span> of{" "}
                <span className="font-medium text-slate-900">{filteredProfiles.length}</span> results
              </p>
            </div>
            <div>
              <nav className="isolate inline-flex -space-x-px rounded-xl shadow-sm" aria-label="Pagination">
                <button
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  disabled={currentPage === 1}
                  className="relative inline-flex items-center rounded-l-xl px-2 py-2 text-slate-900 ring-1 ring-inset ring-slate-200 hover:bg-slate-50 disabled:opacity-50"
                >
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                </button>
                {[...Array(totalPages)].map((_, idx) => {
                  const pageNumber = idx + 1;
                  if (pageNumber === 1 || pageNumber === totalPages || (pageNumber >= currentPage - 1 && pageNumber <= currentPage + 1)) {
                    return (
                      <button
                        key={pageNumber}
                        onClick={() => setCurrentPage(pageNumber)}
                        className={`relative inline-flex items-center px-4 py-2 text-sm font-semibold ring-1 ring-inset ring-slate-200 transition-colors ${
                          pageNumber === currentPage ? "z-10 bg-primary text-white" : "text-slate-700 hover:bg-slate-50"
                        }`}
                      >
                        {pageNumber}
                      </button>
                    );
                  } else if (pageNumber === currentPage - 2 || pageNumber === currentPage + 2) {
                    return (
                      <span key={pageNumber} className="relative inline-flex items-center px-4 py-2 text-sm font-semibold text-slate-900 ring-1 ring-inset ring-slate-200">
                        ...
                      </span>
                    );
                  }
                  return null;
                })}
                <button
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  disabled={currentPage === totalPages}
                  className="relative inline-flex items-center rounded-r-xl px-2 py-2 text-slate-900 ring-1 ring-inset ring-slate-200 hover:bg-slate-50 disabled:opacity-50"
                >
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </nav>
            </div>
          </div>
          <div className="flex flex-1 justify-between sm:hidden items-center">
            <button
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              disabled={currentPage === 1}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 disabled:opacity-50"
            >
              Previous
            </button>
            <span className="text-sm font-medium text-slate-900">{currentPage} / {totalPages}</span>
            <button
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              disabled={currentPage === totalPages}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 disabled:opacity-50"
            >
              Next
            </button>
          </div>
        </motion.div>
      )}

      {/* Schedule / Reschedule Modal */}
      <AnimatePresence>
        {isScheduleModalOpen && selectedScheduleProfile && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsScheduleModalOpen(false)}
              className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm"
            />

            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="relative w-full max-w-lg bg-white rounded-3xl shadow-2xl overflow-hidden flex flex-col"
            >
              <div className="px-6 py-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
                <div>
                  <h2 className="text-xl font-bold text-slate-800">
                    {isRescheduling ? "Schedule / Reschedule Interview" : "Interview Details"}
                  </h2>
                  <p className="text-sm font-bold text-slate-900 mt-0.5">
                    {selectedScheduleProfile.name} • {selectedScheduleProfile.primarySkill}
                  </p>
                </div>
                <button onClick={() => setIsScheduleModalOpen(false)} className="p-2 text-slate-900 hover:text-brand-strong hover:bg-slate-100 rounded-xl transition-colors">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-6">
                {!isRescheduling ? (
                  <div className="space-y-6">
                    <div className="grid grid-cols-2 gap-6">
                      <div>
                        <label className="text-xs font-bold text-slate-900 uppercase tracking-widest">Client & Job</label>
                        <div className="mt-1.5 font-bold text-slate-700">{selectedScheduleProfile.companyName} ({selectedScheduleProfile.jobCode})</div>
                      </div>
                      <div>
                        <label className="text-xs font-bold text-slate-900 uppercase tracking-widest">Interviewer</label>
                        <div className="mt-1.5 font-bold text-slate-700">{selectedScheduleProfile.interviewerName}</div>
                      </div>
                      <div>
                        <label className="text-xs font-bold text-slate-900 uppercase tracking-widest">Date & Time</label>
                        <div className="mt-1.5 font-bold text-slate-700">{selectedScheduleProfile.interviewDate}</div>
                        <div className="text-sm text-slate-900">{selectedScheduleProfile.interviewTime}</div>
                      </div>
                      <div>
                        <label className="text-xs font-bold text-slate-900 uppercase tracking-widest">Candidate Rating</label>
                        <div className="mt-1.5">{renderStars(selectedScheduleProfile.rating)}</div>
                      </div>
                    </div>

                    <div>
                      <label className="text-xs font-bold text-slate-900 uppercase tracking-widest">Meeting Link</label>
                      <div className="mt-1.5">
                        {selectedScheduleProfile.meetingUrl ? (
                          <a href={selectedScheduleProfile.meetingUrl} target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:underline font-medium break-all">
                            {selectedScheduleProfile.meetingUrl}
                          </a>
                        ) : (
                          <span className="text-sm text-slate-900">No meeting link added yet.</span>
                        )}
                      </div>
                    </div>

                    <div className="pt-4 border-t border-slate-100 flex gap-3">
                      <button
                        onClick={() => setIsScheduleModalOpen(false)}
                        className="min-h-9 py-1.5 px-4 text-sm flex-1 font-bold text-slate-900 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl transition-colors"
                      >
                        Close
                      </button>
                      <button
                        onClick={() => setIsRescheduling(true)}
                        className="min-h-9 py-1.5 px-4 text-sm flex-1 font-bold text-white bg-primary hover:bg-primary/90 rounded-xl transition-colors shadow-sm shadow-primary/20"
                      >
                        Reschedule
                      </button>
                    </div>
                  </div>
                ) : isConfirmingReschedule ? (
                  <div className="space-y-6 text-center py-4">
                    <div className="w-16 h-16 bg-amber-100 text-amber-500 rounded-full flex items-center justify-center mx-auto mb-4">
                      <CalendarClock className="w-8 h-8" />
                    </div>
                    <h3 className="text-xl font-bold text-slate-800">Confirm Schedule</h3>
                    <p className="text-slate-900 font-medium">
                      Save interview schedule for <span className="font-bold text-slate-800">{selectedScheduleProfile.name}</span> on{" "}
                      <span className="font-bold text-slate-800">{rescheduleData.date}</span> at{" "}
                      <span className="font-bold text-slate-800">{rescheduleData.time}</span>?
                    </p>
                    <div className="pt-6 flex gap-3 mt-4">
                      <button
                        onClick={() => setIsConfirmingReschedule(false)}
                        className="min-h-9 py-1.5 px-4 text-sm flex-1 font-bold text-slate-900 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl transition-colors"
                      >
                        Cancel
                      </button>
                      <button
                        disabled={isSaving}
                        onClick={handleConfirmReschedule}
                        className="min-h-9 py-1.5 px-4 text-sm flex-1 font-bold text-white bg-primary hover:bg-primary/90 rounded-xl transition-colors shadow-sm shadow-primary/20 disabled:opacity-60 flex items-center justify-center gap-2"
                      >
                        {isSaving && <Loader2 className="w-4 h-4 animate-spin" />}
                        Yes, Save Schedule
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-5">
                    <div>
                      <label className="block text-sm font-bold text-slate-700 mb-1.5">Assign Interviewer</label>
                      <SearchableSelect
                        value={rescheduleData.interviewerId}
                        onChange={(val) => setRescheduleData({ ...rescheduleData, interviewerId: val })}
                        options={[
                          { value: "", label: "Auto-assign later" },
                          ...interviewers.map((iv) => ({ value: iv.id, label: iv.full_name })),
                        ]}
                        placeholder="Select Interviewer..."
                        className="h-[42px]"
                      />
                    </div>
                    <PanelMemberSelect
                      companyId={selectedScheduleProfile?.companyId}
                      interviewId={selectedScheduleProfile?.interviewId}
                      value={rescheduleData.panelId}
                      onChange={(panelId) => setRescheduleData((d) => ({ ...d, panelId }))}
                      onReady={setPanelReady}
                    />

                    <div>
                      <label className="block text-sm font-bold text-slate-700 mb-1.5">New Date</label>
                      <input
                        type="date"
                        value={rescheduleData.date}
                        onChange={(e) => setRescheduleData({ ...rescheduleData, date: e.target.value })}
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 h-[42px] text-sm font-medium focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-bold text-slate-700 mb-1.5">New Time Slot</label>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        {TIME_SLOTS.map((slot) => (
                          <button
                            key={slot.label}
                            type="button"
                            onClick={() => setRescheduleData({ ...rescheduleData, time: slot.label })}
                            className={`min-h-7 py-1 px-3 text-xs font-semibold rounded-xl border transition-all ${
                              rescheduleData.time === slot.label
                                ? "bg-primary/10 border-primary text-primary font-bold"
                                : "bg-transparent text-slate-900 border-slate-200 hover:bg-slate-50"
                            }`}
                          >
                            {slot.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <label className="block text-sm font-bold text-slate-700 mb-1.5">Meeting URL (Optional)</label>
                      <input
                        type="url"
                        value={rescheduleData.meetingLink}
                        onChange={(e) => setRescheduleData({ ...rescheduleData, meetingLink: e.target.value })}
                        placeholder="https://meet.google.com/..."
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 h-[42px] text-sm font-medium focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
                      />
                    </div>

                    <div className="pt-4 flex gap-3 border-t border-slate-100">
                      <button
                        onClick={() => setIsRescheduling(false)}
                        className="min-h-9 py-1.5 px-4 text-sm flex-1 font-bold text-slate-900 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl transition-colors"
                      >
                        Back
                      </button>
                      <button
                        onClick={() => setIsConfirmingReschedule(true)}
                        disabled={!rescheduleData.date || !rescheduleData.time}
                        className="min-h-9 py-1.5 px-4 text-sm flex-1 font-bold text-white bg-primary hover:bg-primary/90 rounded-xl transition-colors shadow-sm shadow-primary/20 disabled:opacity-50"
                      >
                        Confirm Reschedule
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Update Status Modal */}
      <AnimatePresence>
        {isStatusModalOpen && selectedStatusProfile && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsStatusModalOpen(false)}
              className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm"
            />

            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="relative w-full max-w-lg bg-white rounded-3xl shadow-2xl overflow-hidden flex flex-col"
            >
              <div className="px-6 py-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
                <div>
                  <h2 className="text-xl font-bold text-slate-800">{isClient && statusUpdateData.status === "Selected" ? "Select Candidate" : isClient && statusUpdateData.status === "Client Rejected" ? "Reject Candidate" : "Update Status"}</h2>
                  <p className="text-sm font-bold text-slate-900 mt-0.5">
                    {selectedStatusProfile.name} • {selectedStatusProfile.primarySkill}
                  </p>
                </div>
                <button onClick={() => setIsStatusModalOpen(false)} className="p-2 text-slate-900 hover:text-brand-strong hover:bg-slate-100 rounded-xl transition-colors">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-6 space-y-6 overflow-y-auto max-h-[75vh]">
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
                      <button
                        onClick={() => setIsConfirmingStatusUpdate(false)}
                        className="min-h-9 py-1.5 px-4 text-sm flex-1 font-bold text-slate-900 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl transition-colors"
                      >
                        Cancel
                      </button>
                      <button
                        disabled={isSaving}
                        onClick={handleConfirmStatusUpdate}
                        className="min-h-9 py-1.5 px-4 text-sm flex-1 font-bold text-white bg-primary hover:bg-primary/90 rounded-xl transition-colors shadow-sm shadow-primary/20 disabled:opacity-60 flex items-center justify-center gap-2"
                      >
                        {isSaving && <Loader2 className="w-4 h-4 animate-spin" />}
                        Yes, Update Status
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="relative z-[60]">
                      <label className="block text-sm font-bold text-slate-700 mb-2">Status</label>
                      <SearchableSelect
                        value={statusUpdateData.status}
                        onChange={(val) => setStatusUpdateData({ ...statusUpdateData, status: val })}
                        options={UPDATE_STATUS_OPTIONS}
                        placeholder="Search status..."
                        className="h-[42px]"
                      />
                    </div>

                    <div className="relative z-[50]">
                      <label className="block text-sm font-bold text-slate-700 mb-2">Next Follow-Up Date</label>
                      <input
                        type="date"
                        value={statusUpdateData.nextFollowUp}
                        onChange={(e) => setStatusUpdateData({ ...statusUpdateData, nextFollowUp: e.target.value })}
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 h-[42px] text-sm font-medium focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
                      />
                    </div>

                    <div className="relative z-[40]">
                      <label className="block text-sm font-bold text-slate-700 mb-2">Comments</label>
                      <textarea
                        value={statusUpdateData.comments}
                        onChange={(e) => setStatusUpdateData({ ...statusUpdateData, comments: e.target.value })}
                        placeholder="Enter client update or follow-up notes..."
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary min-h-[100px] resize-y"
                      />
                    </div>

                    {!isClient && (
                      <CandidateMessageDraft
                        key={selectedStatusProfile.id}
                        status={statusUpdateData.status}
                        job={selectedStatusProfile.designation || ""}
                        company={selectedStatusProfile.companyName || ""}
                        comments={statusUpdateData.comments}
                        followUp={statusUpdateData.nextFollowUp}
                        name={selectedStatusProfile.name}
                        email={selectedStatusProfile.email}
                      />
                    )}

                    <div className="pt-4 border-t border-slate-100 flex gap-3 relative z-[30]">
                      <button
                        onClick={() => setIsStatusModalOpen(false)}
                        className="min-h-9 py-1.5 px-4 text-sm flex-1 font-bold text-slate-900 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl transition-colors"
                      >
                        Cancel
                      </button>
                      <button
                        onClick={() => setIsConfirmingStatusUpdate(true)}
                        disabled={!statusUpdateData.status}
                        className="min-h-9 py-1.5 px-4 text-sm flex-1 font-bold text-white bg-primary hover:bg-primary/90 rounded-xl transition-colors shadow-sm shadow-primary/20 disabled:opacity-50"
                      >
                        Save Changes
                      </button>
                    </div>
                  </>
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* View Modal */}
      <AnimatePresence>
        {isViewModalOpen && selectedViewProfile && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsViewModalOpen(false)}
              className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm"
            />

            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="relative w-full max-w-2xl bg-white rounded-3xl shadow-2xl overflow-hidden flex flex-col"
            >
              <div className="px-6 py-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
                <h2 className="text-xl font-bold text-slate-800">Profile Details</h2>
                <button onClick={() => setIsViewModalOpen(false)} className="p-2 text-slate-900 hover:text-brand-strong hover:bg-slate-100 rounded-xl transition-colors">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-6 overflow-y-auto max-h-[70vh]">
                <div className="grid grid-cols-2 gap-y-6 gap-x-8">
                  <div><label className="text-xs font-bold text-slate-900 uppercase">Name</label><div className="font-semibold text-slate-800">{selectedViewProfile.name}</div></div>
                  <div><label className="text-xs font-bold text-slate-900 uppercase">Primary Skill / Exp</label><div className="font-semibold text-slate-800">{selectedViewProfile.primarySkill} • {selectedViewProfile.experience}</div></div>
                  <div><label className="text-xs font-bold text-slate-900 uppercase">Email ID</label><div className="font-semibold text-slate-800">{selectedViewProfile.email}</div></div>
                  <div><label className="text-xs font-bold text-slate-900 uppercase">Mobile No</label><div className="font-semibold text-slate-800">{selectedViewProfile.mobile}</div></div>
                  <div><label className="text-xs font-bold text-slate-900 uppercase">Company / Recruiter</label><div className="font-semibold text-slate-800">{selectedViewProfile.companyName} • {selectedViewProfile.recruiter}</div></div>
                  <div><label className="text-xs font-bold text-slate-900 uppercase">Job Code / Vendor</label><div className="font-semibold text-slate-800">{selectedViewProfile.jobCode} • {selectedViewProfile.vendorSource}</div></div>
                  <div><label className="text-xs font-bold text-slate-900 uppercase">Interview Date</label><div className="font-semibold text-slate-800">{selectedViewProfile.interviewDate} ({selectedViewProfile.interviewTime})</div></div>
                  <div><label className="text-xs font-bold text-slate-900 uppercase">Rating</label><div className="mt-1">{renderStars(selectedViewProfile.rating)}</div></div>
                  <div><label className="text-xs font-bold text-slate-900 uppercase">Status</label><div className="mt-1"><span className={`inline-flex items-center px-2 py-1 rounded-lg text-xs font-bold shrink-0 ${getStatusColor(selectedViewProfile.status)}`}>{selectedViewProfile.status}</span></div></div>
                  <div><label className="text-xs font-bold text-slate-900 uppercase">Created Date</label><div className="font-semibold text-slate-800">{selectedViewProfile.createdDate}</div></div>
                  <div className="col-span-2">
                    <label className="text-xs font-bold text-slate-900 uppercase">Meeting URL</label>
                    <div className="font-semibold break-all">
                      {selectedViewProfile.meetingUrl ? (
                        <a href={selectedViewProfile.meetingUrl} target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:underline">{selectedViewProfile.meetingUrl}</a>
                      ) : (
                        <span className="text-slate-900">Not scheduled yet</span>
                      )}
                    </div>
                  </div>
                  <div className="col-span-2">
                    <label className="text-xs font-bold text-slate-900 uppercase">Recording URL</label>
                    <div className="font-semibold break-all">
                      {selectedViewProfile.recordingUrl ? (
                        <a href={selectedViewProfile.recordingUrl} target="_blank" rel="noopener noreferrer" className="text-purple-600 hover:underline">{selectedViewProfile.recordingUrl}</a>
                      ) : (
                        <span className="text-slate-900">No recording uploaded</span>
                      )}
                    </div>
                  </div>
                </div>
                {isClient && (
                  <div className="mt-6">
                    <HiringSummary key={selectedViewProfile.id} subject={toCompareSubject(selectedViewProfile)} />
                  </div>
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* View History Modal */}
      <AnimatePresence>
        {isHistoryModalOpen && selectedHistoryProfile && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsHistoryModalOpen(false)}
              className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm"
            />

            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="relative w-full max-w-4xl bg-white rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
            >
              <div className="px-6 py-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/50 shrink-0">
                <div>
                  <h2 className="text-xl font-bold text-slate-800">Status and change history</h2>
                  <p className="text-sm font-bold text-slate-900 mt-0.5">
                    {selectedHistoryProfile.name} • {selectedHistoryProfile.companyName}
                  </p>
                </div>
                <button onClick={() => setIsHistoryModalOpen(false)} className="p-2 text-slate-900 hover:text-brand-strong hover:bg-slate-100 rounded-xl transition-colors">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-6 overflow-y-auto min-h-[320px]">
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
                            <th className="px-4 py-3 whitespace-nowrap">Logged Date</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {historyRows
                            .slice((historyPage - 1) * historyItemsPerPage, historyPage * historyItemsPerPage)
                            .map((hist) => (
                              <tr key={hist.id} className="hover:bg-slate-50/50 transition-colors">
                                <td className="px-4 py-3">
                                  <span className="inline-flex items-center px-2 py-1 rounded-lg text-xs font-bold bg-slate-100 text-slate-700 whitespace-nowrap">
                                    {hist.statusName}
                                  </span>
                                </td>
                                <td className="px-4 py-3 font-medium text-slate-900 whitespace-nowrap">{hist.followUpDate}</td>
                                <td className="px-4 py-3 text-slate-900 min-w-[200px]">{hist.comments}</td>
                                <td className="px-4 py-3 font-medium text-slate-900 whitespace-nowrap">{hist.createdDate}</td>
                              </tr>
                            ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {Math.ceil(historyRows.length / historyItemsPerPage) > 1 && (
                  <div className="flex items-center justify-between mt-4">
                    <p className="text-sm text-slate-900">
                      Showing <span className="font-medium text-slate-900">{(historyPage - 1) * historyItemsPerPage + 1}</span> to{" "}
                      <span className="font-medium text-slate-900">{Math.min(historyPage * historyItemsPerPage, historyRows.length)}</span> of{" "}
                      <span className="font-medium text-slate-900">{historyRows.length}</span> results
                    </p>
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => setHistoryPage((p) => Math.max(1, p - 1))}
                        disabled={historyPage === 1}
                        className="p-1.5 rounded-lg text-slate-900 hover:bg-slate-100 disabled:opacity-50"
                      >
                        <ChevronLeft className="w-5 h-5" />
                      </button>
                      <span className="px-2 text-sm font-bold text-slate-700">
                        {historyPage} / {Math.ceil(historyRows.length / historyItemsPerPage)}
                      </span>
                      <button
                        onClick={() => setHistoryPage((p) => Math.min(Math.ceil(historyRows.length / historyItemsPerPage), p + 1))}
                        disabled={historyPage >= Math.ceil(historyRows.length / historyItemsPerPage)}
                        className="p-1.5 rounded-lg text-slate-900 hover:bg-slate-100 disabled:opacity-50"
                      >
                        <ChevronRight className="w-5 h-5" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Live Feedback Scorecard Modal */}
      <AnimatePresence>
        {isFeedbackModalOpen && selectedFeedbackProfile && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsFeedbackModalOpen(false)}
              className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm"
            />

            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="relative w-full max-w-[960px] bg-white rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
            >
              {/* Header */}
              <div className="bg-slate-50 border-b border-slate-200 shrink-0">
                <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200/60">
                  <div>
                    <h2 className="text-xl font-bold text-slate-800 tracking-tight">Interview Feedback Report</h2>
                    <p className="text-xs font-medium text-slate-900 mt-0.5">
                      {selectedFeedbackProfile.companyName} ({selectedFeedbackProfile.jobCode}) • Interviewer: {selectedFeedbackProfile.interviewerName}
                    </p>
                  </div>

                  <div className="flex items-center gap-3">
                    <label
                      className="relative group cursor-pointer flex items-center justify-center h-10 min-w-[44px] max-w-[120px] px-2 rounded-xl border border-slate-200 bg-white overflow-hidden"
                      title="Upload Client Logo"
                    >
                      {vendorLogoUrl ? (
                        <img src={vendorLogoUrl} alt="Client Logo" className="h-7 w-auto object-contain" />
                      ) : (
                        <span className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                          <Building2 className="w-3.5 h-3.5 text-primary" />
                          {selectedFeedbackProfile.companyName.slice(0, 12)}
                        </span>
                      )}
                      <div className="absolute inset-0 bg-black/40 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                        <Camera className="w-4 h-4 text-white" />
                      </div>
                      <input type="file" accept="image/*" className="hidden" onChange={handleLogoUpload} />
                    </label>

                    <button
                      onClick={() => handleDownloadScorecard(selectedFeedbackProfile)}
                      className="p-2 rounded-xl text-slate-900 hover:text-brand-strong hover:bg-slate-100 transition-colors"
                      title="Download score summary"
                    >
                      <Download className="w-5 h-5" />
                    </button>
                    <button
                      onClick={() => {
                        setIsFeedbackModalOpen(false);
                        setTriageProfile(selectedFeedbackProfile);
                        setTriageOpen(true);
                      }}
                      className="min-h-7 py-1 px-3 text-xs flex items-center gap-1.5 rounded-xl bg-purple-50 text-purple-700 hover:bg-purple-100 font-bold transition-colors border border-purple-200"
                      title="Get a hiring summary"
                    >
                      <Sparkles className="w-3.5 h-3.5" /> Quick Summary
                    </button>
                    <button
                      onClick={() => setIsFeedbackModalOpen(false)}
                      className="p-2 rounded-xl text-slate-900 hover:text-brand-strong hover:bg-slate-100 transition-colors"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>
                </div>

                {/* Candidate Hero Bar */}
                {(() => {
                  const pct = Math.min(100, Math.round(((selectedFeedbackProfile.rating || 0) / 5) * 100));
                  const circumference = 2 * Math.PI * 42;
                  const dashOffset = circumference - (pct / 100) * circumference;
                  return (
                    <div className="p-6 flex flex-col md:flex-row items-center gap-6 md:gap-10">
                      <div className="flex items-center gap-5 w-full md:w-auto">
                        <div className="w-16 h-16 rounded-full bg-white shadow-sm border-4 border-blue-500/20 flex items-center justify-center shrink-0 text-2xl font-black text-blue-600">
                          {selectedFeedbackProfile.name.charAt(0)}
                        </div>
                        <div className="flex flex-col gap-1 min-w-0">
                          <h3 className="text-lg font-bold text-slate-800 truncate">{selectedFeedbackProfile.name}</h3>
                          <div className="flex items-center gap-2 text-xs text-slate-900"><Phone className="w-3.5 h-3.5 text-slate-900" /> {selectedFeedbackProfile.mobile}</div>
                          <div className="flex items-center gap-2 text-xs text-slate-900"><Mail className="w-3.5 h-3.5 text-slate-900" /> {selectedFeedbackProfile.email}</div>
                          <div className="flex items-center gap-2 text-xs text-slate-900"><MapPin className="w-3.5 h-3.5 text-slate-900" /> {selectedFeedbackProfile.city}</div>
                        </div>
                      </div>

                      <div className="h-16 w-px bg-slate-200 hidden md:block" />

                      <div className="flex items-center justify-center">
                        <div className="relative w-24 h-24 flex items-center justify-center rounded-full">
                          <svg className="w-full h-full transform -rotate-90" viewBox="0 0 100 100">
                            <circle cx="50" cy="50" r="42" fill="none" stroke="#e2e8f0" strokeWidth="8" />
                            <circle
                              cx="50"
                              cy="50"
                              r="42"
                              fill="none"
                              stroke={pct >= 70 ? "#10b981" : pct >= 50 ? "#F8C448" : "#ef4444"}
                              strokeWidth="8"
                              strokeDasharray={circumference}
                              strokeDashoffset={dashOffset}
                              strokeLinecap="round"
                            />
                          </svg>
                          <div className="absolute text-center">
                            <span className="text-lg font-black text-slate-800">{pct}%</span>
                            <div className="text-[10px] font-bold text-slate-900">{selectedFeedbackProfile.rating > 0 ? `${selectedFeedbackProfile.rating.toFixed(1)}/5` : "Unrated"}</div>
                          </div>
                        </div>
                      </div>

                      <div className="h-16 w-px bg-slate-200 hidden md:block" />

                      <div className="flex flex-col gap-2.5 text-sm">
                        <div className="flex items-center gap-2">
                          <div className="p-1 rounded bg-blue-100 text-blue-600"><Video className="w-4 h-4" /></div>
                          {selectedFeedbackProfile.recordingUrl ? (
                            <a href={selectedFeedbackProfile.recordingUrl} target="_blank" rel="noopener noreferrer" className="font-semibold text-blue-600 hover:underline">
                              Watch Session Recording
                            </a>
                          ) : (
                            <span className="text-slate-900 font-medium">Recording unavailable</span>
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          <div className={`p-1 rounded ${selectedFeedbackProfile.isGenuine ? "bg-emerald-100 text-emerald-600" : "bg-rose-100 text-rose-600"}`}>
                            <ShieldCheck className="w-4 h-4" />
                          </div>
                          <span className="text-slate-900">
                            Is Genuine: <span className="font-bold text-slate-900">{selectedFeedbackProfile.isGenuine ? "Yes" : "Flagged"}</span>
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <div className={`p-1 rounded ${selectedFeedbackProfile.recommendNextRound ? "bg-emerald-100 text-emerald-600" : "bg-slate-200 text-slate-900"}`}>
                            {selectedFeedbackProfile.recommendNextRound ? <ThumbsUp className="w-4 h-4" /> : <ThumbsDown className="w-4 h-4" />}
                          </div>
                          <span className="text-slate-900">
                            Recommend Next Round: <span className="font-bold text-slate-900">{selectedFeedbackProfile.recommendNextRound ? "Yes" : "No"}</span>
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })()}
              </div>

              {/* Body */}
              <div className="p-6 overflow-y-auto bg-slate-50 flex-1 min-h-0 space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {/* Skill Scores */}
                  <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm">
                    <div className="px-5 py-4 border-b border-slate-100 flex justify-between items-center">
                      <div className="flex items-center gap-2.5">
                        <div className="w-9 h-9 rounded-xl bg-indigo-50 flex items-center justify-center text-indigo-600">
                          <Code className="w-4 h-4" />
                        </div>
                        <span className="font-bold text-slate-800">Technical & Skill Scores</span>
                      </div>
                      <span className="text-lg font-bold text-slate-700">
                        {selectedFeedbackProfile.rating > 0 ? `${selectedFeedbackProfile.rating.toFixed(1)} / 5` : "Unrated"}
                      </span>
                    </div>
                    <div className="p-4 space-y-3 bg-slate-50/40">
                      {selectedFeedbackProfile.scores && selectedFeedbackProfile.scores.length > 0 ? (
                        selectedFeedbackProfile.scores.map((item: any, idx: number) => (
                          <div key={idx} className="bg-white rounded-xl p-3.5 border border-slate-200/70 flex items-center justify-between gap-4">
                            <span className="text-sm font-bold text-slate-800">{item.skill}</span>
                            <div className="flex items-center gap-2">
                              {renderStars(Number(item.score || 0))}
                              <span className="text-xs font-bold text-slate-900">{item.score}/5</span>
                            </div>
                          </div>
                        ))
                      ) : (
                        <div className="bg-white rounded-xl p-4 border border-slate-200/70 text-sm text-slate-900">
                          No individual skill breakdown was submitted for this session.
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Strengths & Improvement Areas */}
                  <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm flex flex-col">
                    <div className="px-5 py-4 border-b border-slate-100 flex items-center gap-2.5">
                      <div className="w-9 h-9 rounded-xl bg-emerald-50 flex items-center justify-center text-emerald-600">
                        <MessageSquare className="w-4 h-4" />
                      </div>
                      <span className="font-bold text-slate-800">Interviewer's assessment</span>
                    </div>
                    <div className="p-4 space-y-4 bg-slate-50/40 flex-1">
                      <div className="bg-white rounded-xl p-3.5 border border-slate-200/70">
                        <h4 className="text-xs font-bold uppercase tracking-wider text-emerald-700 mb-1">What Went Well</h4>
                        <p className="text-sm text-slate-900 leading-relaxed">
                          {selectedFeedbackProfile.didWell || "No specific strengths noted yet."}
                        </p>
                      </div>
                      <div className="bg-white rounded-xl p-3.5 border border-slate-200/70">
                        <h4 className="text-xs font-bold uppercase tracking-wider text-amber-700 mb-1">Areas to Improve</h4>
                        <p className="text-sm text-slate-900 leading-relaxed">
                          {selectedFeedbackProfile.workOn || "No improvement areas noted yet."}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Overall Feedback */}
                <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm">
                  <div className="bg-slate-100/50 px-5 py-3 border-b border-slate-100 font-bold text-slate-800">
                    Interviewer Comments & Recommendation
                  </div>
                  <div className="p-5 text-sm text-slate-900 leading-relaxed">
                    {selectedFeedbackProfile.feedback || "No detailed interviewer comments submitted for this candidate yet."}
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Candidate check Panel */}
      <AdminTriagePanel
        open={triageOpen}
        onOpenChange={setTriageOpen}
        title={triageProfile ? `Quick check — ${triageProfile.name}` : "Candidate check"}
        mode="candidate"
        subjectLabel={triageProfile ? `${triageProfile.companyName} • ${triageProfile.primarySkill}` : "Candidate"}
        subject={
          triageProfile
            ? {
                name: triageProfile.name,
                company: triageProfile.companyName,
                jobCode: triageProfile.jobCode,
                primarySkill: triageProfile.primarySkill,
                experience: triageProfile.experience,
                status: triageProfile.status,
                rating: triageProfile.rating,
                feedback: triageProfile.feedback,
                didWell: triageProfile.didWell,
                workOn: triageProfile.workOn,
                recommendNextRound: triageProfile.recommendNextRound,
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
                  notes: "Shortlisted after checking the interview scores.",
                  actorName,
                });
                await loadData();
              }
            : undefined
        }
      />
    </div>
  );
}
