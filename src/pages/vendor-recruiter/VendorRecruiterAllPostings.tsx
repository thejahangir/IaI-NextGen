import { useState, useEffect, useCallback, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "motion/react";
import { SearchableSelect } from "../../components/SearchableSelect";
import {
  Search,
  Briefcase,
  Calendar,
  User,
  BookOpen,
  AlertCircle,
  Clock,
  CheckCircle2,
  Plus,
  Users,
  Target,
  FileCheck,
  ChevronDown,
  X,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  Eye,
  Sparkles,
  Building2,
} from "lucide-react";
import { cn } from "@/lib/utils";
import {
  fetchPostingsWithMetrics,
  resolveVendorRecruiterContext,
  appendAuditHistory,
  type VendorRecruiterContext,
} from "../../lib/portalData";
import { AdminBriefingCard, AdminTriagePanel } from "../../components/SuperAdminAIComponents";
import { OutreachPanel } from "../../components/VendorAIComponents";
import { PoolMatchPanel } from "../../components/AgencyAITools";
import { UserSearch } from "lucide-react";
import { Megaphone } from "lucide-react";
import { useAuth } from "../../lib/auth";
import { supabase } from "../../../lib/supabase";

const STATUS_COLORS: Record<string, string> = {
  Open: "bg-emerald-50 text-emerald-600 border-emerald-200",
  "On-Hold": "bg-amber-50 text-amber-600 border-amber-200",
  Closed: "bg-slate-100 text-slate-900 border-slate-200",
};

export default function VendorRecruiterAllPostings() {
  const navigate = useNavigate();
  const { user } = useAuth();

  const [recruiterCtx, setRecruiterCtx] = useState<VendorRecruiterContext | null>(null);
  const [postings, setPostings] = useState<any[]>([]);
  const [assignedJobIds, setAssignedJobIds] = useState<Set<string>>(new Set());
  const [vendorRecruiters, setVendorRecruiters] = useState<any[]>([]);
  const [scopeFilter, setScopeFilter] = useState<"all" | "assigned">("all");
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [feedbackMsg, setFeedbackMsg] = useState("");

  // Filter state
  const [searchTerm, setSearchTerm] = useState("");
  const [filterSkill, setFilterSkill] = useState("");
  const [filterJobCode, setFilterJobCode] = useState("");
  const [filterStatus, setFilterStatus] = useState("");

  // Modals
  const [jdModalPosting, setJdModalPosting] = useState<any | null>(null);
  const [aiTriagePosting, setAiTriagePosting] = useState<any | null>(null);
  const [outreachPosting, setOutreachPosting] = useState<any | null>(null);
  const [outreachOpen, setOutreachOpen] = useState(false);
  const [poolFor, setPoolFor] = useState<any | null>(null);
  const [isStatusModalOpen, setIsStatusModalOpen] = useState(false);
  const [selectedStatusPosting, setSelectedStatusPosting] = useState<any>(null);
  const [updateStatusVal, setUpdateStatusVal] = useState("");
  const [assignee, setAssignee] = useState("");
  const [statusComments, setStatusComments] = useState("");
  const [statusErrors, setStatusErrors] = useState({ status: "", assignee: "" });

  // Pagination state
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 6;

  const loadData = useCallback(async () => {
    if (!supabase) {
      setErrorMsg("Cannot connect to the database right now. Please try again later.");
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    setErrorMsg("");
    try {
      const ctx = await resolveVendorRecruiterContext(user?.id, user?.email);
      setRecruiterCtx(ctx);

      const [rows, jvRes, vuRes] = await Promise.all([
        fetchPostingsWithMetrics(),
        ctx.vendorId
          ? supabase.from("job_vendors").select("job_id").eq("vendor_id", ctx.vendorId)
          : supabase.from("job_vendors").select("job_id"),
        ctx.vendorId
          ? supabase
              .from("vendor_users")
              .select("id, full_name, email, assigned_job_id, vendor_id")
              .eq("vendor_id", ctx.vendorId)
              .order("full_name")
          : supabase
              .from("vendor_users")
              .select("id, full_name, email, assigned_job_id, vendor_id")
              .order("full_name"),
      ]);

      if (jvRes.error) setErrorMsg(jvRes.error.message);
      if (vuRes.error) setErrorMsg((prev) => prev || vuRes.error.message);

      const recList = vuRes.data ?? [];
      const jobRecruiterMap = new Map<string, string>();
      recList.forEach((r: any) => {
        if (r.assigned_job_id) jobRecruiterMap.set(r.assigned_job_id, r.full_name);
      });

      const assignedSet = new Set<string>(
        (jvRes.data ?? []).map((r: any) => r.job_id).filter(Boolean)
      );
      if (ctx.assignedJobId) assignedSet.add(ctx.assignedJobId);

      setAssignedJobIds(assignedSet);
      setVendorRecruiters(recList);

      setPostings(
        rows.map((r: any) => ({
          ...r,
          id: r.jobCode,
          dbId: r.id,
          isAssignedToMe: r.id === ctx.assignedJobId,
          isAssignedToAgency: assignedSet.has(r.id),
          assignedRecruiter: jobRecruiterMap.get(r.id) || "",
        }))
      );
    } catch (err: any) {
      setErrorMsg(err?.message || "Failed to load postings.");
    } finally {
      setIsLoading(false);
    }
  }, [user?.id, user?.email]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, filterSkill, filterJobCode, filterStatus, scopeFilter]);

  const filteredPostings = useMemo(() => {
    return postings.filter((p) => {
      if (scopeFilter === "assigned" && !assignedJobIds.has(p.dbId)) return false;
      const matchSearch =
        p.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
        p.id.toLowerCase().includes(searchTerm.toLowerCase()) ||
        (p.companyName || "").toLowerCase().includes(searchTerm.toLowerCase());
      const matchSkill = filterSkill ? p.skills.includes(filterSkill) : true;
      const matchJobCode = filterJobCode ? p.id === filterJobCode : true;
      const matchStatus = filterStatus ? p.status === filterStatus : true;
      return matchSearch && matchSkill && matchJobCode && matchStatus;
    });
  }, [postings, scopeFilter, assignedJobIds, searchTerm, filterSkill, filterJobCode, filterStatus]);

  const uniqueSkills = Array.from(new Set<string>(postings.flatMap((p) => p.skills))).sort();
  const uniqueJobCodes = Array.from(new Set<string>(postings.map((p) => p.id))).sort();

  const totalPages = Math.ceil(filteredPostings.length / itemsPerPage) || 1;
  const paginatedPostings = filteredPostings.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  );

  const handlePipelineUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    const newErrors = { status: "", assignee: "" };
    if (!updateStatusVal) newErrors.status = "Please select a progress status";
    if (!assignee) newErrors.assignee = "Please select a recruiter";
    if (newErrors.status || newErrors.assignee) {
      setStatusErrors(newErrors);
      return;
    }

    const target = selectedStatusPosting;
    const chosenRecruiter = vendorRecruiters.find(
      (r) => r.id === assignee || r.full_name === assignee
    );
    const recruiterDisplay = chosenRecruiter?.full_name || assignee;

    setIsSaving(true);
    setErrorMsg("");
    try {
      if (supabase && target?.dbId) {
        if (chosenRecruiter?.id) {
          const { error: vuErr } = await supabase
            .from("vendor_users")
            .update({ assigned_job_id: target.dbId })
            .eq("id", chosenRecruiter.id);
          if (vuErr) return;
        }

        await appendAuditHistory({
          entityType: "job",
          entityId: target.dbId,
          statusLabel: `Recruiter Progress: ${updateStatusVal}`,
          notes: `${statusComments.trim()} (Assigned to ${recruiterDisplay})`,
          actorName: recruiterCtx?.recruiterName || user?.email || "Vendor Recruiter",
        });

        await supabase.from("activity_logs").insert({
          action_type: "vendor_assignment",
          description: `${recruiterCtx?.recruiterName || "Vendor Recruiter"} updated ${target.id} (${target.title}) for ${recruiterDisplay}: ${updateStatusVal}`,
          entity_id: target.dbId,
        });
      }

      setPostings((prev) =>
        prev.map((p) =>
          p.id === target.id
            ? {
                ...p,
                status: updateStatusVal,
                assignedRecruiter: recruiterDisplay,
                isAssignedToAgency: true,
              }
            : p
        )
      );
      if (target?.dbId) {
        setAssignedJobIds((prev) => {
          const next = new Set(prev);
          next.add(target.dbId);
          return next;
        });
      }
      setFeedbackMsg(`Logged assignment & progress for ${target.id} (${recruiterDisplay}).`);
      setIsStatusModalOpen(false);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="w-full space-y-6 pb-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold font-heading text-foreground">All Postings</h1>
          <p className="text-slate-900 mt-1 text-sm">
            See the jobs given to you, check the fit, and submit candidates
          </p>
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

      {/* Gemini AI Recruiter Sourcing Brief */}
      <AdminBriefingCard
        title="Which jobs need candidates first"
        subtitle="Advice on which open jobs need candidates first and which skills to look for"
        scope="vendor_recruiter_postings"
        summaryData={{
          agency: recruiterCtx?.vendorName || "Vendor Agency",
          assignedJobCode: recruiterCtx?.assignedJobCode || "Unassigned",
          totalOpen: postings.filter((p) => p.status === "Open").length,
          agencyAssignedCount: assignedJobIds.size,
          postingsSample: filteredPostings.slice(0, 6).map((p) => ({
            jobCode: p.id,
            title: p.title,
            company: p.companyName,
            skills: p.skills,
            applied: p.metrics?.applied ?? 0,
            shortlisted: p.metrics?.shortlisted ?? 0,
          })),
        }}
      />

      {/* Filter Panel */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm flex flex-wrap gap-3 items-center">
        <div className="relative w-full sm:w-60 shrink-0">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-900" />
          <input
            type="text"
            placeholder="Search Title, Client or ID..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="pl-9 pr-4 py-2.5 w-full bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium focus:outline-none focus:ring-2 focus:ring-primary/20"
          />
        </div>

        <div className="relative w-full sm:w-44 shrink-0">
          <SearchableSelect
            value={filterSkill}
            onChange={setFilterSkill}
            placeholder="All Primary Skills"
            options={[
              { value: "", label: "All Primary Skills" },
              ...uniqueSkills.map((skill) => ({ value: skill, label: skill })),
            ]}
            className="h-[42px]"
          />
        </div>

        <div className="relative w-full sm:w-32 shrink-0">
          <SearchableSelect
            value={filterJobCode}
            onChange={setFilterJobCode}
            placeholder="Job Code"
            options={[
              { value: "", label: "All Codes" },
              ...uniqueJobCodes.map((code) => ({ value: code, label: code })),
            ]}
            className="h-[42px]"
          />
        </div>

        <div className="relative w-full sm:w-36 shrink-0">
          <SearchableSelect
            value={filterStatus}
            onChange={setFilterStatus}
            placeholder="Status"
            options={[
              { value: "", label: "All Statuses" },
              { value: "Open", label: "Open" },
              { value: "On-Hold", label: "On-Hold" },
              { value: "Closed", label: "Closed" },
            ]}
            className="h-[42px]"
          />
        </div>

        <button
          type="button"
          onClick={() => setScopeFilter((prev) => (prev === "all" ? "assigned" : "all"))}
          className={`min-h-7 py-1 px-3 text-xs rounded-xl font-bold border inline-flex items-center gap-1.5 transition-colors shrink-0 ${
            scopeFilter === "assigned"
              ? "bg-primary text-white border-primary"
              : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
          }`}
        >
          <Building2 className="w-3.5 h-3.5" />
          {scopeFilter === "assigned" ? `Assigned (${assignedJobIds.size})` : `All Open (${postings.length})`}
        </button>

        <div className="flex gap-2 w-full sm:w-auto shrink-0 ml-auto">
          <button
            type="button"
            onClick={() => {
              setSearchTerm("");
              setFilterSkill("");
              setFilterJobCode("");
              setFilterStatus("");
              setScopeFilter("all");
              void loadData();
            }}
            className="w-9 h-9 shrink-0 bg-slate-100 text-slate-900 hover:bg-slate-200 hover:text-brand-strong rounded-xl flex justify-center items-center transition-colors"
            title="Reload Data"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? "animate-spin" : ""}`} />
          </button>
          <button
            type="button"
            onClick={() => setCurrentPage(1)}
            className="min-h-9 py-1.5 px-4 text-sm bg-primary text-white font-bold rounded-xl flex justify-center items-center shadow-sm hover:bg-primary/90 transition-colors"
          >
            Search
          </button>
        </div>
      </div>

      {/* Postings Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
        <AnimatePresence>
          {paginatedPostings.map((posting, idx) => (
            <motion.div
              key={posting.id}
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: idx * 0.04 }}
              className="bg-white rounded-3xl border border-slate-100 shadow-sm hover:shadow-md transition-shadow overflow-hidden flex flex-col"
            >
              {/* Card Header */}
              <div className="p-5 pb-3 border-b border-slate-50 relative">
                <div className="flex justify-between items-start gap-3 mb-1.5">
                  <h3 className="text-base font-bold text-slate-800 leading-tight truncate" title={posting.title}>
                    {posting.title}
                  </h3>

                  <button
                    type="button"
                    onClick={() => {
                      setSelectedStatusPosting(posting);
                      setUpdateStatusVal(posting.status);
                      setAssignee(recruiterCtx?.vendorUserId || "");
                      setStatusComments("");
                      setStatusErrors({ status: "", assignee: "" });
                      setIsStatusModalOpen(true);
                    }}
                    className={cn(
                      "flex items-center gap-1.5 pl-2.5 pr-2 py-1 rounded-lg text-[11px] font-bold border cursor-pointer hover:opacity-80 transition-opacity shrink-0",
                      STATUS_COLORS[posting.status] || STATUS_COLORS.Open
                    )}
                    title="Update Assignment / Progress"
                  >
                    {posting.status}
                    <ChevronDown className="w-3 h-3 opacity-70" />
                  </button>
                </div>
                <div className="flex items-center gap-2 text-[11px] font-medium text-slate-900 flex-wrap">
                  <span className="bg-slate-100 px-2 py-0.5 rounded-md text-slate-700 font-bold">
                    {posting.id}
                  </span>
                  {posting.companyName && <span className="truncate font-semibold">{posting.companyName}</span>}
                  {posting.isAssignedToMe && (
                    <span className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 font-bold">
                      My Assigned Role
                    </span>
                  )}
                </div>
              </div>

              {/* Card Body */}
              <div className="p-5 flex-1 flex flex-col space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-0.5">
                    <span className="flex items-center gap-1 text-[11px] font-semibold text-slate-900 uppercase tracking-wider">
                      <User className="w-3 h-3" /> Posted By
                    </span>
                    <p className="text-sm font-medium text-slate-700 truncate">{posting.postedBy}</p>
                  </div>
                  <div className="space-y-0.5">
                    <span className="flex items-center gap-1 text-[11px] font-semibold text-slate-900 uppercase tracking-wider">
                      <Calendar className="w-3 h-3" /> Posted On
                    </span>
                    <p className="text-sm font-medium text-slate-700">{posting.postedOn}</p>
                  </div>
                  <div className="space-y-0.5">
                    <span className="flex items-center gap-1 text-[11px] font-semibold text-slate-900 uppercase tracking-wider">
                      <Briefcase className="w-3 h-3" /> Designation
                    </span>
                    <p className="text-sm font-medium text-slate-700 truncate">{posting.designation}</p>
                  </div>
                  <div className="space-y-0.5">
                    <span className="flex items-center gap-1 text-[11px] font-semibold text-slate-900 uppercase tracking-wider">
                      <Clock className="w-3 h-3" /> Experience
                    </span>
                    <p className="text-sm font-medium text-slate-700">{posting.experience}</p>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <span className="flex items-center gap-1 text-[11px] font-semibold text-slate-900 uppercase tracking-wider">
                    <BookOpen className="w-3 h-3" /> Skills
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {(posting.skills || []).map((skill: string) => (
                      <span
                        key={skill}
                        className="px-2 py-0.5 bg-slate-50 border border-slate-100 text-slate-900 text-[10px] font-bold rounded-md"
                      >
                        {skill}
                      </span>
                    ))}
                  </div>
                </div>

                {posting.assignedRecruiter && (
                  <div className="text-[11px] font-medium text-slate-900 bg-slate-50 px-3 py-1.5 rounded-xl border border-slate-100">
                    Assigned Recruiter: <strong className="text-slate-800">{posting.assignedRecruiter}</strong>
                  </div>
                )}
              </div>

              {/* Card Footer */}
              <div className="bg-slate-50/80 border-t border-slate-100 flex flex-col mt-auto">
                <div className="px-4 py-3 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setJdModalPosting(posting)}
                    className="min-h-7 py-1 px-3 text-xs rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 font-bold inline-flex items-center gap-1"
                    title="View Job Description"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    Job Description
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      navigate(`/dashboard/vendor-recruiter/profiles?jobCode=${encodeURIComponent(posting.id)}`)
                    }
                    className="min-h-7 py-1 px-3 text-xs flex-1 flex items-center justify-center gap-1.5 bg-primary text-white hover:bg-primary/90 rounded-lg font-bold transition-colors"
                  >
                    <Plus className="w-4 h-4" />
                    Add Profile
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setOutreachPosting(posting);
                      setOutreachOpen(true);
                    }}
                    className="min-h-7 py-1 px-3 text-xs inline-flex items-center justify-center gap-1 rounded-lg bg-blue-50 hover:bg-blue-100 text-brand-strong font-bold border border-blue-100 transition-colors"
                    title="Write a message to candidates about this job"
                  >
                    <Megaphone className="w-3.5 h-3.5" aria-hidden="true" />
                    Message
                  </button>
                  <button
                    type="button"
                    onClick={() => setAiTriagePosting(posting)}
                    className="min-h-7 py-1 px-3 text-xs rounded-lg bg-indigo-50 text-indigo-700 border border-indigo-200 hover:bg-indigo-100 font-bold inline-flex items-center gap-1"
                    title="Plan to Find Candidates"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    Plan
                  </button>
                  <button
                    type="button"
                    onClick={() => setPoolFor(posting)}
                    className="min-h-7 py-1 px-3 text-xs rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 font-bold inline-flex items-center gap-1"
                    title="Find From My Candidates"
                  >
                    <UserSearch className="w-3.5 h-3.5" aria-hidden="true" />
                    My Candidates
                  </button>
                </div>
                <div className="px-4 pb-3 grid grid-cols-3 gap-2 divide-x divide-slate-200">
                  <div className="text-center flex flex-col justify-center">
                    <div className="flex items-center justify-center gap-1 mb-0.5">
                      <Users className="w-3 h-3 text-slate-900" />
                      <p className="text-lg font-bold text-slate-700 leading-none">{posting.metrics.related}</p>
                    </div>
                    <p className="text-[9px] font-bold text-slate-900 uppercase tracking-wider line-clamp-1">
                      Related
                    </p>
                  </div>
                  <div className="text-center flex flex-col justify-center">
                    <div className="flex items-center justify-center gap-1 mb-0.5">
                      <FileCheck className="w-3 h-3 text-blue-400" />
                      <p className="text-lg font-bold text-blue-600 leading-none">{posting.metrics.applied}</p>
                    </div>
                    <p className="text-[9px] font-bold text-slate-900 uppercase tracking-wider line-clamp-1">
                      Applied
                    </p>
                  </div>
                  <div className="text-center flex flex-col justify-center">
                    <div className="flex items-center justify-center gap-1 mb-0.5">
                      <Target className="w-3 h-3 text-emerald-400" />
                      <p className="text-lg font-bold text-emerald-600 leading-none">{posting.metrics.shortlisted}</p>
                    </div>
                    <p className="text-[9px] font-bold text-slate-900 uppercase tracking-wider line-clamp-1">
                      Shortlisted
                    </p>
                  </div>
                </div>
              </div>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      {!isLoading && filteredPostings.length === 0 && (
        <div className="bg-white rounded-3xl border border-dashed border-slate-200 p-10 text-center">
          <p className="text-base font-bold text-slate-700">No postings match your current filters</p>
          <p className="text-xs text-slate-900 mt-1">
            Switch to "All Open" or clear your search criteria to view available roles.
          </p>
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && filteredPostings.length > 0 && (
        <div className="flex items-center justify-between bg-white px-5 py-3 rounded-2xl border border-slate-200 shadow-sm">
          <p className="text-sm text-slate-900">
            Showing{" "}
            <span className="font-semibold text-slate-900">{(currentPage - 1) * itemsPerPage + 1}</span> to{" "}
            <span className="font-semibold text-slate-900">
              {Math.min(currentPage * itemsPerPage, filteredPostings.length)}
            </span>{" "}
            of <span className="font-semibold text-slate-900">{filteredPostings.length}</span> results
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

      {/* View JD Modal */}
      {jdModalPosting && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            onClick={() => setJdModalPosting(null)}
            className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm"
          />
          <div className="relative w-full max-w-2xl bg-white rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[85vh]">
            <div className="px-6 py-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-primary">
                  {jdModalPosting.id} · {jdModalPosting.companyName || "Client Job"}
                </span>
                <h3 className="text-xl font-bold text-slate-800 mt-0.5">{jdModalPosting.title}</h3>
              </div>
              <button
                type="button"
                onClick={() => setJdModalPosting(null)}
                className="p-2 text-slate-900 hover:text-brand-strong hover:bg-slate-100 rounded-xl"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 overflow-y-auto space-y-4 text-sm text-slate-700">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 p-4 rounded-2xl border border-slate-100">
                <div>
                  <div className="text-[11px] font-bold uppercase text-slate-900">Status</div>
                  <div className="font-semibold text-slate-800">{jdModalPosting.status}</div>
                </div>
                <div>
                  <div className="text-[11px] font-bold uppercase text-slate-900">Experience</div>
                  <div className="font-semibold text-slate-800">{jdModalPosting.experience || "Flexible"}</div>
                </div>
                <div>
                  <div className="text-[11px] font-bold uppercase text-slate-900">Location</div>
                  <div className="font-semibold text-slate-800">{jdModalPosting.cityName || "Remote / Hybrid"}</div>
                </div>
                <div>
                  <div className="text-[11px] font-bold uppercase text-slate-900">Work Mode</div>
                  <div className="font-semibold text-slate-800">{jdModalPosting.workMode || "Hybrid"}</div>
                </div>
              </div>
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-900 mb-2">Required Skills</h4>
                <div className="flex flex-wrap gap-1.5">
                  {(jdModalPosting.skills || []).map((skill: string) => (
                    <span
                      key={skill}
                      className="px-2.5 py-1 bg-indigo-50 text-indigo-700 text-xs font-bold rounded-lg border border-indigo-100"
                    >
                      {skill}
                    </span>
                  ))}
                </div>
              </div>
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-900 mb-2">Job Description</h4>
                <p className="whitespace-pre-line leading-relaxed text-slate-900 bg-slate-50/60 p-4 rounded-2xl border border-slate-100">
                  {jdModalPosting.description || "No detailed job description provided yet."}
                </p>
              </div>
            </div>
            <div className="px-6 py-4 border-t border-slate-100 flex items-center justify-end gap-3 bg-slate-50/50">
              <button
                type="button"
                onClick={() => setJdModalPosting(null)}
                className="min-h-9 py-1.5 px-4 text-sm rounded-xl font-semibold text-slate-900 hover:bg-slate-100"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => {
                  const code = jdModalPosting.id;
                  setJdModalPosting(null);
                  navigate(`/dashboard/vendor-recruiter/profiles?jobCode=${encodeURIComponent(code)}`);
                }}
                className="min-h-9 py-1.5 px-4 text-sm rounded-xl font-bold bg-primary text-white hover:bg-primary/90 shadow-sm inline-flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                Add Profile
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Quick check Drawer */}
      <PoolMatchPanel job={poolFor} vendorId={recruiterCtx?.vendorId ?? null} onClose={() => setPoolFor(null)} />
      <OutreachPanel open={outreachOpen} onOpenChange={setOutreachOpen} job={outreachPosting} agency={recruiterCtx?.vendorName || ""} />

      <AdminTriagePanel
        open={Boolean(aiTriagePosting)}
        onOpenChange={(open) => {
          if (!open) setAiTriagePosting(null);
        }}
        title={aiTriagePosting ? `Plan to find candidates · ${aiTriagePosting.id}` : "Plan to find candidates"}
        mode="job"
        subject={aiTriagePosting || {}}
        subjectLabel={
          aiTriagePosting
            ? `${aiTriagePosting.title} (${aiTriagePosting.companyName || "Client"})`
            : ""
        }
        actionLabel="Submit Candidate Profile"
        onApplyAction={() => {
          const code = aiTriagePosting?.id;
          setAiTriagePosting(null);
          if (code) navigate(`/dashboard/vendor-recruiter/profiles?jobCode=${encodeURIComponent(code)}`);
        }}
      />

      {/* Recruiter Progress & Assignment Modal */}
      <AnimatePresence>
        {isStatusModalOpen && selectedStatusPosting && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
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
              className="relative w-full max-w-md bg-white rounded-3xl shadow-2xl overflow-hidden flex flex-col"
            >
              <div className="px-6 py-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
                <div>
                  <h2 className="text-xl font-bold text-slate-800">Update Recruiter Progress</h2>
                  <p className="text-sm font-medium text-slate-900 mt-0.5">
                    {selectedStatusPosting.id} - {selectedStatusPosting.title}
                  </p>
                </div>
                <button
                  onClick={() => setIsStatusModalOpen(false)}
                  className="p-2 text-slate-900 hover:text-brand-strong hover:bg-slate-100 rounded-xl transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-6">
                <form onSubmit={handlePipelineUpdate} className="space-y-5">
                  <div>
                    <div className="flex justify-between items-center mb-2">
                      <label className="block text-sm font-bold text-slate-700">Stage</label>
                      {statusErrors.status && (
                        <span className="text-[11px] text-rose-500 font-medium">{statusErrors.status}</span>
                      )}
                    </div>
                    <SearchableSelect
                      value={updateStatusVal}
                      onChange={(val) => {
                        setUpdateStatusVal(val);
                        setStatusErrors((prev) => ({ ...prev, status: "" }));
                      }}
                      options={[
                        { value: "Open", label: "Open / Actively Sourcing" },
                        { value: "On-Hold", label: "On-Hold / Awaiting Feedback" },
                        { value: "Closed", label: "Closed / Fulfilled" },
                      ]}
                      className="h-[42px]"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between items-center mb-2">
                      <label className="block text-sm font-bold text-slate-700">Assign Recruiter</label>
                      {statusErrors.assignee && (
                        <span className="text-[11px] text-rose-500 font-medium">{statusErrors.assignee}</span>
                      )}
                    </div>
                    <SearchableSelect
                      value={assignee}
                      onChange={(val) => {
                        setAssignee(val);
                        setStatusErrors((prev) => ({ ...prev, assignee: "" }));
                      }}
                      placeholder="Select Agency Recruiter..."
                      options={
                        vendorRecruiters.length > 0
                          ? vendorRecruiters.map((r) => ({
                              value: r.id,
                              label: `${r.full_name}${r.email ? ` (${r.email})` : ""}`,
                            }))
                          : [{ value: recruiterCtx?.recruiterName || "Self", label: recruiterCtx?.recruiterName || "Self" }]
                      }
                      className="h-[42px]"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-bold text-slate-700 mb-2">Comments</label>
                    <textarea
                      value={statusComments}
                      onChange={(e) => setStatusComments(e.target.value)}
                      placeholder="Add notes about this candidate..."
                      rows={3}
                      className="w-full bg-white border border-slate-200 rounded-xl px-4 py-3 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-primary/20 resize-none"
                      required
                    />
                  </div>

                  <div className="flex gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => setIsStatusModalOpen(false)}
                      className="min-h-9 py-1.5 px-4 text-sm flex-1 rounded-xl border border-slate-200 font-bold text-slate-900 hover:bg-slate-50"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={isSaving}
                      className="min-h-9 py-1.5 px-4 text-sm flex-1 rounded-xl bg-primary text-white font-bold hover:bg-primary/90 disabled:opacity-60"
                    >
                      {isSaving ? "Saving..." : "Save Update"}
                    </button>
                  </div>
                </form>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
