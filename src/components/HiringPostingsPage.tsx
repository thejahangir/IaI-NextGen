import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "motion/react";
import { SearchableSelect } from "./SearchableSelect";
import { 
  Search, 
  Filter, 
  Briefcase, 
  Calendar, 
  User, 
  BookOpen, 
  AlertCircle, 
  Clock, 
  CheckCircle2, 
  MessageSquare, 
  Plus,
  Users,
  Target,
  FileCheck,
  ChevronDown,
  X,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  Sparkles,
  Loader2,
  Inbox,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import { closesWithinWeek, JOB_VIEWS, QuickViewBar, useQuickView } from "./QuickView";
import SidePanel from "./SidePanel";
import { MoreMenu } from "./MoreMenu";
import { cn } from "@/lib/utils";
import {
  fetchPostingsWithMetrics,
  fetchEscalationsList,
  fetchLookupOptions,
  appendAuditHistory,
  resolveClientCompany,
} from "../lib/portalData";
import { useAuth } from "../lib/auth";
import { supabase } from "../../lib/supabase";
import { callAI, useAI } from "../lib/ai";
import { AdminBriefingCard, AdminTriagePanel } from "./SuperAdminAIComponents";

import { HelperGroup } from "./AccountManagerAITools";
const STATUS_COLORS = {
  "Open": "bg-emerald-50 text-emerald-600 border-emerald-200",
  "On-Hold": "bg-amber-50 text-amber-600 border-amber-200",
  "Closed": "bg-slate-100 text-slate-900 border-slate-200",
};

const PRIORITY_LABEL: Record<string, string> = { critical: "Urgent", high: "High", medium: "Medium", low: "Low" };

/** Whole calendar days, in local time, since the complaint was raised. */
function daysOpen(at?: string) {
  if (!at) return 0;
  const d = new Date(at);
  if (Number.isNaN(d.getTime())) return 0;
  const now = new Date();
  const a = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const b = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  return Math.max(0, Math.round((b - a) / 86400000));
}

export type PostingsRole = "client" | "recruiter";

const ROLE = {
  client: {
    actor: "Antern Client",
    scope: "antern_client_postings",
    subtitle: "A short summary of open jobs, jobs with few applicants and what is running late",
    candidates: (code: string) => `/dashboard/antern-client/all-profiles?q=${encodeURIComponent(code)}`,
  },
  recruiter: {
    actor: "Antern Recruiter",
    scope: "antern_recruiter_postings",
    subtitle: "A short summary of jobs with few applicants, interviews done and open escalations",
    candidates: (code: string) => `/dashboard/antern-recruiter/postings/${encodeURIComponent(code)}/profiles`,
  },
} as const;

/** All Postings for the client and the Antern recruiter: the same jobs, with a different candidates page. */
export default function HiringPostingsPage({ role }: { role: PostingsRole }) {
  const R = ROLE[role];
  const { user } = useAuth();
  const navigate = useNavigate();
  const [postings, setPostings] = useState<any[]>([]);
  const [escalationHistory, setEscalationHistory] = useState<any[]>([]);
  const [assigneeOptions, setAssigneeOptions] = useState<Array<{ value: string; label: string; userId?: string }>>([]);
  const [clientCompanyId, setClientCompanyId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [banner, setBanner] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const aiDraft = useAI("Unable to draft escalation note right now.");
  const [triageOpen, setTriageOpen] = useState(false);
  const [triagePosting, setTriagePosting] = useState<any>(null);

  // Filter state
  const [searchTerm, setSearchTerm] = useState("");
  const [filterSkill, setFilterSkill] = useState("");
  const [filterJobCode, setFilterJobCode] = useState("");
  const [filterStatus, setFilterStatus] = useState("");
  const quick = useQuickView(JOB_VIEWS);
  
  // Status Update Modal state
  const [isStatusModalOpen, setIsStatusModalOpen] = useState(false);
  const [selectedStatusPosting, setSelectedStatusPosting] = useState<any>(null);
  const [updateStatusVal, setUpdateStatusVal] = useState("");
  const [assignee, setAssignee] = useState("");
  const [statusComments, setStatusComments] = useState("");
  const [statusErrors, setStatusErrors] = useState({ status: "", assignee: "" });
  
  // Pagination state
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 6;

  const loadPostings = async () => {
    setIsLoading(true);
    try {
      const [ctx, rows, escs, lookups, subRes] = await Promise.all([
        resolveClientCompany(user?.id),
        fetchPostingsWithMetrics(),
        fetchEscalationsList(),
        fetchLookupOptions(),
        supabase.from("company_sub_users").select("id, full_name, role").order("full_name"),
      ]);
      setClientCompanyId(ctx.companyId);
      setPostings(rows.map((r) => ({ ...r, id: r.jobCode, dbId: r.id })));
      setEscalationHistory(
        escs.map((e) => ({
          id: e.id,
          jobId: e.jobId,
          jobCode: e.jobCode,
          title: e.title,
          date: e.escalatedDate,
          status: e.status,
          comments: e.comments,
          severity: e.severity,
          at: e.escalatedAt,
        }))
      );
      const staffOpts = (lookups.iaiUsers || []).map((u) => ({
        value: u.id,
        label: `${u.full_name} (${u.role})`,
        userId: u.id,
      }));
      const subOpts = (subRes.data || []).map((su: any) => ({
        value: `sub:${su.full_name}`,
        label: `${su.full_name} (${su.role})`,
      }));
      setAssigneeOptions([...staffOpts, ...subOpts]);
    } catch (err: any) {
      setBanner({ type: "error", text: err?.message || "Failed to load postings." });
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void loadPostings();
  }, [user?.id]);

  // Reset pagination on filter change
  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, filterSkill, filterJobCode, filterStatus, quick.show]);
  
  // Modal state
  const [selectedPosting, setSelectedPosting] = useState<any>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<"history" | "add">("history");

  // New Escalation Form State
  const [newStatus, setNewStatus] = useState("High");
  const [followUpDate, setFollowUpDate] = useState("");
  const [comments, setComments] = useState("");
  const [escalationError, setEscalationError] = useState("");

  const handleStatusChange = async (id: string, nextStatus: string, selectedAssigneeVal?: string, notes?: string) => {
    const target = postings.find((p) => p.id === id);
    if (target?.dbId) {
      const dbStatus = nextStatus === "Open" ? "Active" : nextStatus === "On-Hold" ? "Pending" : "Inactive";
      const matchedOpt = assigneeOptions.find((a) => a.value === selectedAssigneeVal);
      const { error } = await supabase
        .from("jobs")
        .update({
          status: dbStatus,
          ...(matchedOpt?.userId ? { assigned_to: matchedOpt.userId } : {}),
        })
        .eq("id", target.dbId);
      if (error) return false;
      await appendAuditHistory({
        entityType: "job",
        entityId: target.dbId,
        statusLabel: nextStatus,
        notes: [
          matchedOpt ? `Assigned to ${matchedOpt.label}` : null,
          notes?.trim() || `Posting status set to ${nextStatus}.`,
        ]
          .filter(Boolean)
          .join(" • "),
        actorName: user?.name || R.actor,
      });
      setBanner({ type: "success", text: `Updated ${target.id} status to ${nextStatus}.` });
    }
    setPostings(prev => prev.map(p => p.id === id ? { ...p, status: nextStatus } : p));
    return true;
  };

  const openModal = (posting: any) => {
    setSelectedPosting(posting);
    setActiveTab("history");
    setEscalationError("");
    setIsModalOpen(true);
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setIsStatusModalOpen(false);
    setSelectedPosting(null);
    setSelectedStatusPosting(null);
  };

  const handleAiDraftEscalation = () => {
    if (!selectedPosting) return;
    aiDraft.run(async () => {
      const res = await callAI(
        {
          escalationTriage: {
            company: selectedPosting.companyName || "Client",
            severity: newStatus,
            status: "open",
            title: `${selectedPosting.id} - ${selectedPosting.title}`,
            description: `Applied: ${selectedPosting.metrics?.applied ?? 0}, Shortlisted: ${selectedPosting.metrics?.shortlisted ?? 0}, Current Status: ${selectedPosting.status}. ${comments}`,
          },
        },
        "Unable to generate escalation draft."
      );
      const draft = res?.escalationTriage?.clientReplyDraft || res?.escalationTriage?.rootCause;
      if (draft) {
        setComments(draft);
      }
    });
  };

  const handleSubmitEscalation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!comments.trim()) {
      setEscalationError("Write what went wrong.");
      return;
    }
    const targetCompanyId = selectedPosting?.companyId || clientCompanyId;
    if (!targetCompanyId) {
      setEscalationError("We could not find your company. Please reload the page and try again.");
      return;
    }
    setIsSaving(true);
    try {
      const titleText = selectedPosting ? `${selectedPosting.id} - ${selectedPosting.title}` : "Client Escalation";
      const descText = comments.trim() || (role === "client" ? "Escalated by client" : "Escalated by recruiter");
      const { data: inserted, error } = await supabase
        .from("client_escalations")
        .insert({
          company_id: targetCompanyId,
          job_id: selectedPosting?.dbId || null,
          job_code: selectedPosting?.id || null,
          title: titleText,
          description: descText,
          severity: newStatus === "High" ? "high" : newStatus === "Medium" ? "medium" : "low",
          status: newStatus === "Resolved" ? "resolved" : "open",
          follow_up_date: followUpDate || null,
        })
        .select("id")
        .single();
      if (error) {
        setEscalationError("Could not send the complaint. Please try again.");
        return;
      }
      if (inserted?.id) {
        await appendAuditHistory({
          entityType: "escalation",
          entityId: inserted.id,
          statusLabel: newStatus === "Resolved" ? "Resolved" : "Open",
          followUpDate: followUpDate || null,
          notes: descText,
          actorName: user?.name || R.actor,
        });
      }
      const escs = await fetchEscalationsList();
      setEscalationHistory(
        escs.map((esc) => ({
          id: esc.id,
          jobId: esc.jobId,
          jobCode: esc.jobCode,
          title: esc.title,
          date: esc.escalatedDate,
          status: esc.status,
          comments: esc.comments,
          severity: esc.severity,
          at: esc.escalatedAt,
        }))
      );
      setComments("");
      setFollowUpDate("");
      setBanner({ type: "success", text: `Complaint sent for ${selectedPosting?.id || "this job"}.` });
      setActiveTab("history");
    } finally {
      setIsSaving(false);
    }
  };

  const complaintsOf = (posting: any) =>
    escalationHistory.filter(
      (item) =>
        (item.jobId && item.jobId === posting.dbId) ||
        (item.jobCode && item.jobCode === posting.id) ||
        (item.title && item.title.includes(posting.id))
    );
  const filteredPostings = postings.filter(p => {
    const matchSearch = p.title.toLowerCase().includes(searchTerm.toLowerCase()) || p.id.toLowerCase().includes(searchTerm.toLowerCase());
    const matchSkill = filterSkill ? p.skills.includes(filterSkill) : true;
    const matchJobCode = filterJobCode ? p.id === filterJobCode : true;
    const matchStatus = filterStatus ? p.status === filterStatus : true;
    const matchQuick =
      !quick.show ||
      (quick.show === "no-candidates" && p.status === "Open" && !p.metrics?.applied && !p.metrics?.sent) ||
      (quick.show === "complaints" && complaintsOf(p).some((c) => c.status !== "Resolved")) ||
      (quick.show === "closing-soon" && p.status === "Open" && closesWithinWeek(p.endsOn)) ||
      (quick.show === "open" && p.status === "Open");
    return matchSearch && matchSkill && matchJobCode && matchStatus && matchQuick;
  });

  // Extract unique skills and job codes for dropdowns
  const uniqueSkills = Array.from(new Set<string>(postings.flatMap(p => p.skills))).sort();
  const uniqueJobCodes = Array.from(new Set<string>(postings.map(p => p.id))).sort();

  // Pagination logic
  const totalPages = Math.ceil(filteredPostings.length / itemsPerPage);
  const paginatedPostings = filteredPostings.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

  const counts = {
    all: postings.length,
    Open: postings.filter((p) => p.status === "Open").length,
    "On-Hold": postings.filter((p) => p.status === "On-Hold").length,
    Closed: postings.filter((p) => p.status === "Closed").length,
  };
  const hasFilters = Boolean(searchTerm || filterSkill || filterJobCode || filterStatus || quick.show);
  const clearFilters = () => {
    if (quick.show) quick.clear();
    setSearchTerm("");
    setFilterSkill("");
    setFilterJobCode("");
    setFilterStatus("");
  };
  const openStatus = (posting: any) => {
    setSelectedStatusPosting(posting);
    setUpdateStatusVal(posting.status);
    setAssignee("");
    setStatusComments("");
    setStatusErrors({ status: "", assignee: "" });
    setIsStatusModalOpen(true);
  };
  const openRaise = (posting: any) => {
    openModal(posting);
    setActiveTab("add");
  };
  const scopedHistory = selectedPosting ? complaintsOf(selectedPosting) : [];

  return (
    <div className="w-full space-y-6">
      <div>
        <h1 className="text-2xl font-bold font-heading text-foreground">All Postings</h1>
        <p className="text-slate-900 mt-1 text-sm">
          {isLoading ? "Loading your jobs..." : `${counts.Open} open, ${counts["On-Hold"]} on hold and ${counts.Closed} closed jobs.`}
        </p>
      </div>

      {banner && (
        <div
          role={banner.type === "error" ? "alert" : "status"}
          className={cn(
            "px-4 py-3 rounded-2xl border text-sm font-semibold flex items-center justify-between gap-3",
            banner.type === "success" ? "bg-emerald-50 border-emerald-200 text-emerald-700" : "bg-rose-50 border-rose-200 text-rose-700"
          )}
        >
          <span className="flex items-center gap-2">
            {banner.type === "success" ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
            {banner.text}
          </span>
          <button onClick={() => setBanner(null)} className="p-1 hover:opacity-70" aria-label="Close Message">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <HelperGroup>
        <AdminBriefingCard
          title="Summary of your job postings"
          subtitle={R.subtitle}
          scope={R.scope}
          summaryData={{
            totalPostings: postings.length,
            openPostings: counts.Open,
            onHoldPostings: counts["On-Hold"],
            lowApplicantOpenings: postings
              .filter((p) => p.status === "Open" && (p.metrics?.applied ?? 0) === 0)
              .map((p) => `${p.id} ${p.title}`),
            openEscalations: escalationHistory.filter((e) => e.status !== "Resolved").length,
          }}
        />
      </HelperGroup>

      {/* Toolbar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm space-y-3">
        <div role="tablist" aria-label="Job Status" className="flex flex-wrap gap-2">
          {([
            ["", "All", counts.all],
            ["Open", "Open", counts.Open],
            ["On-Hold", "On Hold", counts["On-Hold"]],
            ["Closed", "Closed", counts.Closed],
          ] as const).map(([value, label, n]) => (
            <button
              key={label}
              role="tab"
              aria-selected={filterStatus === value}
              onClick={() => setFilterStatus(value)}
              className={cn(
                "min-h-9 py-1.5 px-4 text-sm rounded-xl font-bold transition-colors",
                filterStatus === value ? "bg-primary text-white shadow-sm" : "bg-slate-100 text-slate-900 hover:bg-slate-200"
              )}
            >
              {label} ({n})
            </button>
          ))}
        </div>
        <div className="flex flex-wrap gap-3 items-center">
          <div className="relative w-full sm:w-72">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-900" aria-hidden="true" />
            <input
              type="search"
              aria-label="Search Jobs"
              placeholder="Search by job title or code"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-9 pr-4 h-9 w-full bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all"
            />
          </div>
          <div className="w-full sm:w-52">
            <SearchableSelect
              value={filterSkill}
              onChange={setFilterSkill}
              placeholder="All Skills"
              options={[{ value: "", label: "All Skills" }, ...uniqueSkills.map((skill) => ({ value: skill, label: skill }))]}
              className="h-9"
            />
          </div>
          <div className="flex gap-2 ml-auto">
            {hasFilters && (
              <button onClick={clearFilters} className="min-h-9 py-1.5 px-4 text-sm rounded-xl font-bold bg-white border border-slate-200 text-slate-900 hover:bg-slate-50 transition-colors">
                Clear Filters
              </button>
            )}
            <button
              onClick={() => void loadPostings()}
              className="w-9 h-9 shrink-0 bg-slate-100 text-slate-900 hover:bg-slate-200 rounded-xl flex justify-center items-center transition-colors"
              title="Reload"
              aria-label="Reload"
            >
              <RefreshCw className={cn("w-4 h-4", isLoading && "animate-spin")} />
            </button>
          </div>
        </div>
      </div>

      <QuickViewBar kind="job" show={quick.show} count={filteredPostings.length} onClear={quick.clear} />

      {/* Jobs */}
      {filteredPostings.length === 0 ? (
        <div className="py-10 px-6 text-center bg-white rounded-2xl border border-slate-200">
          <Inbox className="w-9 h-9 mx-auto text-slate-400" aria-hidden="true" />
          <p className="mt-3 font-bold text-slate-900">
            {isLoading ? "Loading jobs..." : postings.length === 0 ? "No jobs yet" : "No jobs match these filters"}
          </p>
          {!isLoading && (
            <p className="text-sm text-slate-900 mt-1">
              {postings.length === 0 ? "Your account manager adds jobs for you. They will show here." : "Try another word or clear the filters."}
            </p>
          )}
          {!isLoading && hasFilters && (
            <button onClick={clearFilters} className="mt-4 min-h-9 py-1.5 px-4 text-sm rounded-xl font-bold bg-primary text-white hover:bg-primary/90 transition-colors">
              Clear Filters
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {paginatedPostings.map((posting) => {
            const applied = posting.metrics?.applied ?? 0;
            const shortlisted = posting.metrics?.shortlisted ?? 0;
            const selected = posting.metrics?.selected ?? 0;
            const top = Math.max(applied, shortlisted, selected, 1);
            const openComplaints = complaintsOf(posting).filter((c) => c.status !== "Resolved");
            const oldest = openComplaints.map((c) => daysOpen(c.at)).sort((a, b) => b - a)[0];
            return (
              <article key={posting.id} className="bg-white rounded-2xl border border-slate-200 shadow-sm hover:shadow-md transition-shadow flex flex-col">
                <div className="p-5 flex-1 flex flex-col gap-4">
                  <div className="flex justify-between items-start gap-3">
                    <div className="min-w-0">
                      <h3 className="text-base font-bold text-slate-900 leading-tight truncate" title={posting.title}>
                        {posting.title}
                      </h3>
                      <p className="text-xs text-slate-900 mt-1">
                        <span className="bg-slate-100 px-1.5 py-0.5 rounded-md font-semibold">{posting.id}</span>
                        {posting.designation && posting.designation !== posting.title ? <span className="ml-2">{posting.designation}</span> : null}
                      </p>
                    </div>
                    <span className={cn("shrink-0 px-2.5 py-1 rounded-lg text-xs font-bold border", STATUS_COLORS[posting.status as keyof typeof STATUS_COLORS])}>
                      {posting.status === "On-Hold" ? "On Hold" : posting.status}
                    </span>
                  </div>

                  <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-900">
                    <li className="flex items-center gap-1"><User className="w-3.5 h-3.5" aria-hidden="true" /> {posting.postedBy}</li>
                    <li className="flex items-center gap-1"><Calendar className="w-3.5 h-3.5" aria-hidden="true" /> {posting.postedOn}</li>
                    <li className="flex items-center gap-1"><Clock className="w-3.5 h-3.5" aria-hidden="true" /> {posting.experience}</li>
                  </ul>

                  {posting.skills.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {posting.skills.slice(0, 6).map((skill: string) => (
                        <span key={skill} className="px-2 py-0.5 bg-slate-50 border border-slate-100 text-slate-900 text-xs font-semibold rounded-md">
                          {skill}
                        </span>
                      ))}
                      {posting.skills.length > 6 && <span className="text-xs text-slate-900 px-1">+{posting.skills.length - 6} more</span>}
                    </div>
                  )}

                  <dl className="space-y-2" aria-label="Progress">
                    {[
                      { label: "Applied", n: applied, bar: "bg-blue-500" },
                      { label: "Shortlisted", n: shortlisted, bar: "bg-amber-500" },
                      { label: "Selected", n: selected, bar: "bg-emerald-500" },
                    ].map((r) => (
                      <div key={r.label} className="flex items-center gap-3">
                        <dt className="w-20 text-xs font-semibold text-slate-900">{r.label}</dt>
                        <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden" role="presentation">
                          <div className={cn("h-full rounded-full", r.bar)} style={{ width: `${(r.n / top) * 100}%` }} />
                        </div>
                        <dd className="w-6 text-right text-xs font-bold text-slate-900">{r.n}</dd>
                      </div>
                    ))}
                  </dl>

                  {openComplaints.length > 0 && (
                    <button
                      type="button"
                      onClick={() => openModal(posting)}
                      className={cn(
                        "self-start min-h-7 py-1 px-3 text-xs rounded-xl font-bold border inline-flex items-center gap-1.5",
                        oldest >= 7 ? "bg-rose-50 text-rose-700 border-rose-200" : "bg-amber-50 text-amber-800 border-amber-200"
                      )}
                    >
                      <AlertCircle className="w-3.5 h-3.5" aria-hidden="true" />
                      {openComplaints.length === 1 ? "1 Open Complaint" : `${openComplaints.length} Open Complaints`}
                      {" "}({oldest === 0 ? "Opened Today" : `${oldest} ${oldest === 1 ? "Day" : "Days"}`})
                    </button>
                  )}
                </div>

                <div className="px-5 py-3 border-t border-slate-100 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => navigate(R.candidates(posting.id))}
                    className="min-h-9 py-1.5 px-4 text-sm flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl font-bold bg-primary text-white hover:bg-primary/90 transition-colors"
                  >
                    <Users className="w-4 h-4" aria-hidden="true" /> See Candidates
                  </button>
                  <MoreMenu
                    items={[
                      { label: "Job Check", icon: Sparkles, onClick: () => { setTriagePosting(posting); setTriageOpen(true); } },
                      { label: "Raise a Complaint", icon: AlertCircle, onClick: () => openRaise(posting) },
                      { label: "Complaint History", icon: MessageSquare, onClick: () => openModal(posting) },
                      { label: "Change Status", icon: RefreshCw, onClick: () => openStatus(posting) },
                    ]}
                  />
                </div>
              </article>
            );
          })}
        </div>
      )}

      {totalPages > 1 && filteredPostings.length > 0 && (
        <nav aria-label="Pages" className="flex items-center justify-center sm:justify-between gap-3 bg-white px-4 py-3 rounded-2xl border border-slate-200 shadow-sm">
          <p className="hidden sm:block text-sm text-slate-900">
            Showing <span className="font-bold">{(currentPage - 1) * itemsPerPage + 1}</span> to{" "}
            <span className="font-bold">{Math.min(currentPage * itemsPerPage, filteredPostings.length)}</span> of{" "}
            <span className="font-bold">{filteredPostings.length}</span> jobs
          </p>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              disabled={currentPage === 1}
              className="min-h-9 py-1.5 px-3 text-sm inline-flex items-center gap-1 rounded-xl font-bold border border-slate-200 text-slate-900 hover:bg-slate-50 disabled:opacity-50"
            >
              <ChevronLeft className="w-4 h-4" aria-hidden="true" /> Previous
            </button>
            <span className="text-sm font-bold text-slate-900 whitespace-nowrap">
              {currentPage} / {totalPages}
            </span>
            <button
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              disabled={currentPage === totalPages}
              className="min-h-9 py-1.5 px-3 text-sm inline-flex items-center gap-1 rounded-xl font-bold border border-slate-200 text-slate-900 hover:bg-slate-50 disabled:opacity-50"
            >
              Next <ChevronRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </nav>
      )}

      {/* Complaints side panel */}
      <SidePanel open={isModalOpen} onOpenChange={(o) => (o ? setIsModalOpen(true) : closeModal())} title="Complaints" icon={AlertCircle}>
        <div className="px-6 pt-4">
          <p className="text-sm font-bold text-slate-900 truncate">
            {selectedPosting?.id} · {selectedPosting?.title}
          </p>
          <div role="tablist" aria-label="Complaints" className="mt-3 flex gap-2">
            {([
              ["history", `History (${scopedHistory.length})`],
              ["add", "Raise a Complaint"],
            ] as const).map(([key, label]) => (
              <button
                key={key}
                role="tab"
                aria-selected={activeTab === key}
                onClick={() => setActiveTab(key)}
                className={cn(
                  "min-h-9 py-1.5 px-4 text-sm rounded-xl font-bold transition-colors",
                  activeTab === key ? "bg-primary text-white" : "bg-slate-100 text-slate-900 hover:bg-slate-200"
                )}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        <div className="flex-1 overflow-y-auto p-6">
          {activeTab === "history" ? (
            scopedHistory.length === 0 ? (
              <div className="py-10 text-center text-sm text-slate-900 bg-slate-50 rounded-2xl border border-slate-100">
                <p className="font-bold">No complaints for this job.</p>
                <button onClick={() => setActiveTab("add")} className="mt-3 min-h-9 py-1.5 px-4 text-sm rounded-xl font-bold bg-primary text-white hover:bg-primary/90">
                  Raise a Complaint
                </button>
              </div>
            ) : (
              <ol className="space-y-3">
                {scopedHistory.map((item) => {
                  const d = daysOpen(item.at);
                  const open = item.status !== "Resolved";
                  return (
                    <li key={item.id} className="bg-slate-50 border border-slate-100 rounded-2xl p-4">
                      <div className="flex flex-wrap items-center gap-2 mb-2">
                        <span className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                          <Calendar className="w-3.5 h-3.5" aria-hidden="true" /> {item.date}
                        </span>
                        <span className={cn("px-2 py-0.5 text-xs font-bold rounded-lg", open ? "bg-amber-100 text-amber-800" : "bg-emerald-100 text-emerald-700")}>
                          {item.status}
                        </span>
                        {item.severity && (
                          <span className="px-2 py-0.5 text-xs font-bold rounded-lg bg-white border border-slate-200 text-slate-900">
                            {PRIORITY_LABEL[item.severity] || item.severity} Priority
                          </span>
                        )}
                        {open && (
                          <span className={cn("px-2 py-0.5 text-xs font-bold rounded-lg", d >= 7 ? "bg-rose-100 text-rose-700" : d >= 3 ? "bg-amber-100 text-amber-800" : "bg-slate-100 text-slate-900")}>
                            {d === 0 ? "Opened Today" : `Open for ${d} ${d === 1 ? "day" : "days"}`}
                          </span>
                        )}
                      </div>
                      <p className="text-sm text-slate-900 leading-relaxed">{item.comments}</p>
                    </li>
                  );
                })}
              </ol>
            )
          ) : (
            <form onSubmit={handleSubmitEscalation} className="space-y-5" noValidate>
              <div>
                <label className="block text-sm font-bold text-slate-900 mb-2">How Urgent Is It?</label>
                <div className="flex gap-2" role="radiogroup" aria-label="How Urgent Is It?">
                  {[
                    ["High", "High"],
                    ["Medium", "Medium"],
                    ["Low", "Low"],
                  ].map(([v, l]) => (
                    <button
                      key={v}
                      type="button"
                      role="radio"
                      aria-checked={newStatus === v}
                      onClick={() => {
                        setNewStatus(v);
                        setEscalationError("");
                      }}
                      className={cn(
                        "min-h-9 py-1.5 px-4 text-sm flex-1 rounded-xl font-bold border transition-colors",
                        newStatus === v ? "bg-primary text-white border-primary" : "bg-white text-slate-900 border-slate-200 hover:bg-slate-50"
                      )}
                    >
                      {l}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label htmlFor="esc-follow" className="block text-sm font-bold text-slate-900 mb-2">
                  Follow Up By (Optional)
                </label>
                <input
                  id="esc-follow"
                  type="date"
                  value={followUpDate}
                  onChange={(e) => setFollowUpDate(e.target.value)}
                  className="w-full bg-white border border-slate-200 rounded-xl px-4 h-9 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
                />
              </div>
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label htmlFor="esc-text" className="block text-sm font-bold text-slate-900">
                    What Went Wrong?
                  </label>
                  <button
                    type="button"
                    onClick={handleAiDraftEscalation}
                    disabled={aiDraft.loading}
                    className="min-h-7 py-1 px-3 text-xs inline-flex items-center gap-1.5 rounded-xl bg-purple-50 text-purple-700 hover:bg-purple-100 font-bold border border-purple-200 transition-colors disabled:opacity-60"
                  >
                    {aiDraft.loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                    Draft a Note
                  </button>
                </div>
                <textarea
                  id="esc-text"
                  value={comments}
                  onChange={(e) => {
                    setComments(e.target.value);
                    setEscalationError("");
                  }}
                  placeholder="For example: no candidates in 2 weeks, or the interviewer did not join."
                  rows={5}
                  aria-invalid={Boolean(escalationError)}
                  aria-describedby={escalationError ? "esc-error" : undefined}
                  className="w-full bg-white border border-slate-200 rounded-xl px-4 py-3 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary resize-none"
                />
                {escalationError && (
                  <p id="esc-error" className="text-xs text-rose-600 font-semibold mt-1">
                    {escalationError}
                  </p>
                )}
              </div>
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => setActiveTab("history")}
                  className="min-h-9 py-1.5 px-4 text-sm flex-1 font-bold text-slate-900 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="min-h-9 py-1.5 px-4 text-sm flex-1 inline-flex items-center justify-center gap-2 font-bold text-white bg-primary hover:bg-primary/90 rounded-xl transition-colors disabled:opacity-60"
                >
                  {isSaving && <Loader2 className="w-4 h-4 animate-spin" />}
                  Send Complaint
                </button>
              </div>
            </form>
          )}
        </div>
      </SidePanel>

      {/* Change status side panel */}
      <SidePanel open={isStatusModalOpen} onOpenChange={setIsStatusModalOpen} title="Change Status" icon={RefreshCw}>
        <form
          noValidate
          onSubmit={async (e) => {
            e.preventDefault();
            const newErrors = {
              status: updateStatusVal ? "" : "Choose the new status.",
              assignee: assignee ? "" : "Choose who should look after it.",
            };
            if (newErrors.status || newErrors.assignee) {
              setStatusErrors(newErrors);
              return;
            }
            if (selectedStatusPosting?.id) {
              setIsSaving(true);
              const ok = await handleStatusChange(selectedStatusPosting.id, updateStatusVal, assignee, statusComments);
              setIsSaving(false);
              if (!ok) {
                setBanner({ type: "error", text: "Could not change the status. Please try again." });
                return;
              }
            }
            setIsStatusModalOpen(false);
          }}
          className="flex-1 overflow-y-auto p-6 space-y-5"
        >
          <p className="text-sm font-bold text-slate-900 truncate">
            {selectedStatusPosting?.id} · {selectedStatusPosting?.title}
          </p>
          <div>
            <span className="block text-sm font-bold text-slate-900 mb-2">New Status</span>
            <div className="flex gap-2" role="radiogroup" aria-label="New Status">
              {[
                ["Open", "Open"],
                ["On-Hold", "On Hold"],
                ["Closed", "Closed"],
              ].map(([v, l]) => (
                <button
                  key={v}
                  type="button"
                  role="radio"
                  aria-checked={updateStatusVal === v}
                  onClick={() => {
                    setUpdateStatusVal(v);
                    setStatusErrors((prev) => ({ ...prev, status: "" }));
                  }}
                  className={cn(
                    "min-h-9 py-1.5 px-4 text-sm flex-1 rounded-xl font-bold border transition-colors",
                    updateStatusVal === v ? "bg-primary text-white border-primary" : "bg-white text-slate-900 border-slate-200 hover:bg-slate-50"
                  )}
                >
                  {l}
                </button>
              ))}
            </div>
            {statusErrors.status && <p className="text-xs text-rose-600 font-semibold mt-1">{statusErrors.status}</p>}
          </div>
          <div>
            <span className="block text-sm font-bold text-slate-900 mb-2">Assign To</span>
            <SearchableSelect
              value={assignee}
              onChange={(val) => {
                setAssignee(val);
                setStatusErrors((prev) => ({ ...prev, assignee: "" }));
              }}
              placeholder="Choose a person"
              options={assigneeOptions}
              className="h-9"
            />
            {statusErrors.assignee && <p className="text-xs text-rose-600 font-semibold mt-1">{statusErrors.assignee}</p>}
          </div>
          <div>
            <label htmlFor="status-note" className="block text-sm font-bold text-slate-900 mb-2">
              Note (Optional)
            </label>
            <textarea
              id="status-note"
              value={statusComments}
              onChange={(e) => setStatusComments(e.target.value)}
              placeholder="Why are you changing it?"
              rows={3}
              className="w-full bg-white border border-slate-200 rounded-xl px-4 py-3 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary resize-none"
            />
          </div>
          <div className="flex gap-3">
            <button
              type="button"
              onClick={() => setIsStatusModalOpen(false)}
              className="min-h-9 py-1.5 px-4 text-sm flex-1 font-bold text-slate-900 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="min-h-9 py-1.5 px-4 text-sm flex-1 inline-flex items-center justify-center gap-2 font-bold text-white bg-primary hover:bg-primary/90 rounded-xl transition-colors disabled:opacity-60"
            >
              {isSaving && <Loader2 className="w-4 h-4 animate-spin" />}
              Save Status
            </button>
          </div>
        </form>
      </SidePanel>

      <AdminTriagePanel
        open={triageOpen}
        onOpenChange={setTriageOpen}
        title={triagePosting ? `Job Check: ${triagePosting.id}` : "Job Check"}
        mode="job"
        subjectLabel={triagePosting ? triagePosting.title : "Posting"}
        subject={
          triagePosting
            ? {
                jobCode: triagePosting.id,
                title: triagePosting.title,
                skills: triagePosting.skills,
                experience: triagePosting.experience,
                status: triagePosting.status,
                applied: triagePosting.metrics?.applied,
                shortlisted: triagePosting.metrics?.shortlisted,
                description: triagePosting.description,
              }
            : null
        }
      />
    </div>
  );
}
