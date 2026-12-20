import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "motion/react";
import { SearchableSelect } from "../../components/SearchableSelect";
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
  UserPlus,
  Sparkles,
  Loader2
} from "lucide-react";
import { cn } from "@/lib/utils";
import {
  fetchPostingsWithMetrics,
  fetchEscalationsList,
  fetchLookupOptions,
  appendAuditHistory,
  resolveClientCompany,
} from "../../lib/portalData";
import { useAuth } from "../../lib/auth";
import { supabase } from "../../../lib/supabase";
import { callAI, useAI } from "../../lib/ai";
import { AdminBriefingCard, AdminTriagePanel } from "../../components/SuperAdminAIComponents";

const STATUS_COLORS = {
  "Open": "bg-emerald-50 text-emerald-600 border-emerald-200",
  "On-Hold": "bg-amber-50 text-amber-600 border-amber-200",
  "Closed": "bg-slate-100 text-slate-600 border-slate-200",
};

export default function AnternRecruiterAllPostings() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [postings, setPostings] = useState<any[]>([]);
  const [escalationHistory, setEscalationHistory] = useState<any[]>([]);
  const [assigneeOptions, setAssigneeOptions] = useState<Array<{ value: string; label: string; userId?: string }>>([]);
  const [clientCompanyId, setClientCompanyId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [banner, setBanner] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const aiDraft = useAI("Unable to generate escalation draft right now.");
  const [triageOpen, setTriageOpen] = useState(false);
  const [triagePosting, setTriagePosting] = useState<any>(null);
  
  // Filter state
  const [searchTerm, setSearchTerm] = useState("");
  const [filterSkill, setFilterSkill] = useState("");
  const [filterJobCode, setFilterJobCode] = useState("");
  const [filterStatus, setFilterStatus] = useState("");
  
  // Status Update Modal state
  const [isStatusModalOpen, setIsStatusModalOpen] = useState(false);
  const [selectedStatusPosting, setSelectedStatusPosting] = useState<any>(null);
  const [updateStatusVal, setUpdateStatusVal] = useState("");
  const [assignee, setAssignee] = useState("");
  const [statusComments, setStatusComments] = useState("");
  const [statusErrors, setStatusErrors] = useState({ status: "", assignee: "" });
  
  // Pagination state
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 8;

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
  }, [searchTerm, filterSkill, filterJobCode, filterStatus]);
  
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
    setPostings(prev => prev.map(p => p.id === id ? { ...p, status: nextStatus } : p));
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
      if (error) {
        setBanner({ type: "error", text: error.message });
        return;
      }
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
        actorName: user?.name || "Antern Recruiter",
      });
      setBanner({ type: "success", text: `Updated ${target.id} status to ${nextStatus}.` });
    }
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
            description: `Applied: ${selectedPosting.metrics?.applied ?? 0}, Shortlisted: ${selectedPosting.metrics?.shortlisted ?? 0}, Status: ${selectedPosting.status}. ${comments}`,
          },
        },
        "Unable to generate escalation draft."
      );
      const draft = res?.escalationTriage?.clientReplyDraft || res?.escalationTriage?.rootCause;
      if (draft) setComments(draft);
    });
  };

  const handleSubmitEscalation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newStatus) {
      setEscalationError("Please select a status level");
      return;
    }
    const targetCompanyId = selectedPosting?.companyId || clientCompanyId;
    if (!targetCompanyId) {
      setEscalationError("Unable to resolve company record for escalation.");
      return;
    }
    setIsSaving(true);
    try {
      const titleText = selectedPosting ? `${selectedPosting.id} - ${selectedPosting.title}` : "Posting Escalation";
      const descText = comments.trim() || "Escalated by recruiter";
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
        setEscalationError(error.message);
        return;
      }
      if (inserted?.id) {
        await appendAuditHistory({
          entityType: "escalation",
          entityId: inserted.id,
          statusLabel: newStatus === "Resolved" ? "Resolved" : "Open",
          followUpDate: followUpDate || null,
          notes: descText,
          actorName: user?.name || "Antern Recruiter",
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
        }))
      );
      setComments("");
      setFollowUpDate("");
      setBanner({ type: "success", text: `Escalation submitted for ${selectedPosting?.id || "posting"}.` });
      closeModal();
    } finally {
      setIsSaving(false);
    }
  };

  const filteredPostings = postings.filter(p => {
    const matchSearch = p.title.toLowerCase().includes(searchTerm.toLowerCase()) || p.id.toLowerCase().includes(searchTerm.toLowerCase());
    const matchSkill = filterSkill ? p.skills.includes(filterSkill) : true;
    const matchJobCode = filterJobCode ? p.id === filterJobCode : true;
    const matchStatus = filterStatus ? p.status === filterStatus : true;
    return matchSearch && matchSkill && matchJobCode && matchStatus;
  });

  // Extract unique skills and job codes for dropdowns
  const uniqueSkills = Array.from(new Set<string>(postings.flatMap(p => p.skills))).sort();
  const uniqueJobCodes = Array.from(new Set<string>(postings.map(p => p.id))).sort();

  // Pagination logic
  const totalPages = Math.ceil(filteredPostings.length / itemsPerPage);
  const paginatedPostings = filteredPostings.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

  return (
    <div className="w-full space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold font-heading text-foreground">All Postings</h1>
          <p className="text-slate-500 mt-1">Manage and track your organization's job requirements</p>
        </div>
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

      <AdminBriefingCard
        title="AI Recruiting Postings & Pipeline Coach"
        subtitle="Gemini insights on low-applicant requisitions, interview throughput, and open escalations"
        scope="antern_recruiter_postings"
        summaryData={{
          totalPostings: postings.length,
          openPostings: postings.filter((p) => p.status === "Open").length,
          onHoldPostings: postings.filter((p) => p.status === "On-Hold").length,
          lowApplicantOpenings: postings
            .filter((p) => p.status === "Open" && (p.metrics?.applied ?? 0) === 0)
            .map((p) => `${p.id} ${p.title}`),
          openEscalations: escalationHistory.filter((e) => e.status !== "Resolved").length,
        }}
      />

      {/* Filter Panel */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm flex flex-wrap gap-4 items-center">
        <div className="relative w-full sm:w-64 shrink-0">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input
            type="text"
            placeholder="Search Title or ID..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="pl-9 pr-4 py-2.5 w-full bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all"
          />
        </div>
        
        <div className="relative w-full sm:w-48 shrink-0">
          <SearchableSelect
            value={filterSkill}
            onChange={setFilterSkill}
            placeholder="All Primary Skills"
            options={[
              { value: "", label: "All Primary Skills" },
              ...uniqueSkills.map(skill => ({ value: skill, label: skill }))
            ]}
            className="h-[42px]"
          />
        </div>

        <div className="relative w-full sm:w-40 shrink-0">
          <SearchableSelect
            value={filterJobCode}
            onChange={setFilterJobCode}
            placeholder="Job Code"
            options={[
              { value: "", label: "All Job Codes" },
              ...uniqueJobCodes.map(code => ({ value: code, label: code }))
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
              { value: "Closed", label: "Closed" }
            ]}
            className="h-[42px]"
          />
        </div>

        <div className="flex gap-2 w-full sm:w-auto shrink-0 ml-auto">
          <button 
            onClick={() => {
              setSearchTerm("");
              setFilterSkill("");
              setFilterJobCode("");
              setFilterStatus("");
              void loadPostings();
            }}
            className="w-[42px] shrink-0 bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-800 rounded-xl flex justify-center items-center transition-colors" 
            title="Reload Data"
          >
            <RefreshCw className={cn("w-4 h-4", isLoading && "animate-spin")} />
          </button>
          <button
            onClick={() => setCurrentPage(1)}
            className="px-6 py-2.5 bg-primary text-white font-bold rounded-xl flex justify-center items-center text-sm shadow-sm hover:bg-primary/90 transition-colors"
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
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: idx * 0.05 }}
              className="bg-white rounded-3xl border border-slate-100 shadow-sm hover:shadow-md transition-shadow overflow-hidden flex flex-col"
            >
              {/* Card Header */}
              <div className="p-5 pb-3 border-b border-slate-50 relative">
                <div className="absolute top-0 right-0 w-24 h-24 bg-blue-50/50 rounded-bl-full -z-10"></div>
                <div className="flex justify-between items-start gap-3 mb-1.5">
                  <h3 
                    className="text-base font-bold text-slate-800 leading-tight truncate"
                    title={posting.title}
                  >
                    {posting.title}
                  </h3>
                  
                  {/* Status Button */}
                  <div className="relative group shrink-0">
                    <button
                      onClick={() => {
                        setSelectedStatusPosting(posting);
                        setUpdateStatusVal(posting.status);
                        setAssignee("");
                        setStatusComments("");
                        setIsStatusModalOpen(true);
                      }}
                      className={cn(
                        "flex items-center gap-1.5 pl-2.5 pr-2 py-1 rounded-lg text-[11px] font-bold border cursor-pointer hover:opacity-80 transition-opacity",
                        STATUS_COLORS[posting.status as keyof typeof STATUS_COLORS]
                      )}
                    >
                      {posting.status}
                      <ChevronDown className="w-3 h-3 opacity-70" />
                    </button>
                  </div>
                </div>
                <div className="flex items-center text-[11px] font-medium text-slate-400">
                  <span className="bg-slate-100 px-1.5 py-0.5 rounded-md text-slate-600">{posting.id}</span>
                </div>
              </div>

              {/* Card Body */}
              <div className="p-5 flex-1 flex flex-col space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-0.5">
                    <span className="flex items-center gap-1 text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                      <User className="w-3 h-3" /> Posted By
                    </span>
                    <p className="text-sm font-medium text-slate-700">{posting.postedBy}</p>
                  </div>
                  <div className="space-y-0.5">
                    <span className="flex items-center gap-1 text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                      <Calendar className="w-3 h-3" /> Posted On
                    </span>
                    <p className="text-sm font-medium text-slate-700">{posting.postedOn}</p>
                  </div>
                  <div className="space-y-0.5">
                    <span className="flex items-center gap-1 text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                      <Briefcase className="w-3 h-3" /> Designation
                    </span>
                    <p className="text-sm font-medium text-slate-700">{posting.designation}</p>
                  </div>
                  <div className="space-y-0.5">
                    <span className="flex items-center gap-1 text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                      <Clock className="w-3 h-3" /> Experience
                    </span>
                    <p className="text-sm font-medium text-slate-700">{posting.experience}</p>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <span className="flex items-center gap-1 text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                    <BookOpen className="w-3 h-3" /> Skills
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {posting.skills.map(skill => (
                      <span key={skill} className="px-2 py-0.5 bg-slate-50 border border-slate-100 text-slate-600 text-[10px] font-bold rounded-md">
                        {skill}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="pt-2 mt-auto grid grid-cols-3 gap-2">
                  <button 
                    onClick={() => navigate(`/dashboard/antern-recruiter/postings/${posting.id}/profiles`)}
                    className="w-full flex items-center justify-center gap-1.5 py-2 bg-primary/10 text-primary hover:bg-primary/20 border border-primary/20 rounded-lg text-[11px] sm:text-xs font-bold transition-colors"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    Profiles
                  </button>
                  <button 
                    onClick={() => openModal(posting)}
                    className="w-full flex items-center justify-center gap-1.5 py-2 bg-rose-50 text-rose-600 hover:bg-rose-100 border border-rose-100 rounded-lg text-[11px] sm:text-xs font-bold transition-colors"
                  >
                    <AlertCircle className="w-3.5 h-3.5" />
                    Escalate
                  </button>
                  <button 
                    onClick={() => { setTriagePosting(posting); setTriageOpen(true); }}
                    className="w-full flex items-center justify-center gap-1.5 py-2 bg-purple-50 text-purple-700 hover:bg-purple-100 border border-purple-200 rounded-lg text-[11px] sm:text-xs font-bold transition-colors"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    AI Triage
                  </button>
                </div>
              </div>

              {/* Card Footer (Metrics & Actions) */}
              <div className="bg-slate-50/80 border-t border-slate-100 flex flex-col">
                <div className="px-4 py-3 grid grid-cols-3 gap-2 divide-x divide-slate-200">
                  <div className="text-center flex flex-col justify-center">
                    <div className="flex items-center justify-center gap-1 mb-0.5">
                      <Users className="w-3 h-3 text-slate-400" />
                      <p className="text-lg font-bold text-slate-700 leading-none">{posting.metrics.related}</p>
                    </div>
                    <p className="text-[9px] font-bold text-slate-500 uppercase tracking-wider line-clamp-1">Related Profiles</p>
                  </div>
                  <div className="text-center flex flex-col justify-center">
                    <div className="flex items-center justify-center gap-1 mb-0.5">
                      <FileCheck className="w-3 h-3 text-blue-400" />
                      <p className="text-lg font-bold text-blue-600 leading-none">{posting.metrics.applied}</p>
                    </div>
                    <p className="text-[9px] font-bold text-slate-500 uppercase tracking-wider line-clamp-1">Applied Candidate</p>
                  </div>
                  <div className="text-center flex flex-col justify-center">
                    <div className="flex items-center justify-center gap-1 mb-0.5">
                      <Target className="w-3 h-3 text-emerald-400" />
                      <p className="text-lg font-bold text-emerald-600 leading-none">{posting.metrics.shortlisted}</p>
                    </div>
                    <p className="text-[9px] font-bold text-slate-500 uppercase tracking-wider line-clamp-1">Shortlisted Profiles</p>
                  </div>
                </div>
              </div>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      {/* Pagination Controls */}
      {totalPages > 1 && filteredPostings.length > 0 && (
        <motion.div 
          layout
          className="flex items-center justify-between bg-white px-4 py-3 sm:px-6 rounded-2xl border border-slate-200 shadow-sm mt-4"
        >
          <div className="hidden sm:flex sm:flex-1 sm:items-center sm:justify-between">
            <div>
              <p className="text-sm text-slate-500">
                Showing <span className="font-medium text-slate-900">{(currentPage - 1) * itemsPerPage + 1}</span> to <span className="font-medium text-slate-900">{Math.min(currentPage * itemsPerPage, filteredPostings.length)}</span> of{' '}
                <span className="font-medium text-slate-900">{filteredPostings.length}</span> results
              </p>
            </div>
            <div>
              <nav className="isolate inline-flex -space-x-px rounded-xl shadow-sm" aria-label="Pagination">
                <button
                  onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                  disabled={currentPage === 1}
                  className="relative inline-flex items-center rounded-l-xl px-2 py-2 text-slate-500 ring-1 ring-inset ring-slate-200 hover:bg-slate-50 focus:z-20 focus:outline-offset-0 disabled:opacity-50 disabled:hover:bg-transparent transition-colors"
                >
                  <span className="sr-only">Previous</span>
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                </button>
                
                {[...Array(totalPages)].map((_, idx) => {
                  const pageNumber = idx + 1;
                  const isCurrent = pageNumber === currentPage;
                  
                  if (
                    pageNumber === 1 || 
                    pageNumber === totalPages || 
                    (pageNumber >= currentPage - 1 && pageNumber <= currentPage + 1)
                  ) {
                    return (
                      <button
                        key={pageNumber}
                        onClick={() => setCurrentPage(pageNumber)}
                        className={`relative inline-flex items-center px-4 py-2 text-sm font-semibold ring-1 ring-inset ring-slate-200 focus:z-20 focus:outline-offset-0 transition-colors ${
                          isCurrent 
                            ? 'z-10 bg-primary text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary' 
                            : 'text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        {pageNumber}
                      </button>
                    );
                  } else if (
                    pageNumber === currentPage - 2 || 
                    pageNumber === currentPage + 2
                  ) {
                    return (
                      <span key={pageNumber} className="relative inline-flex items-center px-4 py-2 text-sm font-semibold text-slate-500 ring-1 ring-inset ring-slate-200 focus:outline-offset-0">
                        ...
                      </span>
                    );
                  }
                  return null;
                })}

                <button
                  onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                  disabled={currentPage === totalPages}
                  className="relative inline-flex items-center rounded-r-xl px-2 py-2 text-slate-500 ring-1 ring-inset ring-slate-200 hover:bg-slate-50 focus:z-20 focus:outline-offset-0 disabled:opacity-50 disabled:hover:bg-transparent transition-colors"
                >
                  <span className="sr-only">Next</span>
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </nav>
            </div>
          </div>
          
          {/* Mobile Pagination */}
          <div className="flex flex-1 justify-between sm:hidden items-center">
            <button
              onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
              disabled={currentPage === 1}
              className="relative inline-flex items-center rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              Previous
            </button>
            <span className="text-sm font-medium text-slate-500">
              {currentPage} / {totalPages}
            </span>
            <button
              onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
              disabled={currentPage === totalPages}
              className="relative inline-flex items-center rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              Next
            </button>
          </div>
        </motion.div>
      )}

      {/* Escalation Modal */}
      <AnimatePresence>
        {isModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={closeModal}
              className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm"
            />
            
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="relative w-full max-w-lg bg-white rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[70vh]"
            >
              {/* Modal Header */}
              <div className="px-6 py-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
                <div>
                  <h2 className="text-xl font-bold text-slate-800">Escalation Manager</h2>
                  <p className="text-sm font-medium text-slate-500 mt-0.5">{selectedPosting?.id} - {selectedPosting?.title}</p>
                </div>
                <button 
                  onClick={closeModal}
                  className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-xl transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Modal Tabs */}
              <div className="px-6 flex gap-6 border-b border-slate-100">
                <button
                  onClick={() => setActiveTab("history")}
                  className={cn(
                    "py-4 text-sm font-bold border-b-2 transition-colors",
                    activeTab === "history" 
                      ? "border-primary text-primary" 
                      : "border-transparent text-slate-500 hover:text-slate-700"
                  )}
                >
                  History
                </button>
                <button
                  onClick={() => setActiveTab("add")}
                  className={cn(
                    "py-4 text-sm font-bold border-b-2 transition-colors flex items-center gap-1.5",
                    activeTab === "add" 
                      ? "border-primary text-primary" 
                      : "border-transparent text-slate-500 hover:text-slate-700"
                  )}
                >
                  <Plus className="w-4 h-4" /> Add Escalation
                </button>
              </div>

              {/* Modal Content */}
              <div className="p-6 overflow-y-auto">
                {activeTab === "history" ? (
                  <div className="space-y-6">
                    {(() => {
                      const scopedHistory = escalationHistory.filter((item) => {
                        if (!selectedPosting) return true;
                        return (
                          (item.jobId && item.jobId === selectedPosting.dbId) ||
                          (item.jobCode && item.jobCode === selectedPosting.id) ||
                          (item.title && item.title.includes(selectedPosting.id))
                        );
                      });
                      if (scopedHistory.length === 0) {
                        return (
                          <div className="py-10 text-center text-slate-500 text-sm font-medium bg-slate-50 rounded-2xl border border-slate-100">
                            No escalations recorded for {selectedPosting?.id} yet.
                          </div>
                        );
                      }
                      return scopedHistory.map((item) => (
                        <div key={item.id} className="relative pl-6 pb-6 border-l-2 border-slate-100 last:border-transparent last:pb-0">
                          <div className="absolute left-[-9px] top-0 w-4 h-4 rounded-full bg-white border-4 border-blue-100" />
                          <div className="bg-slate-50 border border-slate-100 rounded-2xl p-4">
                            <div className="flex items-center justify-between mb-3">
                              <span className="text-xs font-bold text-slate-500 flex items-center gap-1.5">
                                <Calendar className="w-3.5 h-3.5" /> {item.date}
                              </span>
                              <span className={cn(
                                "px-2.5 py-1 text-[10px] font-bold uppercase tracking-widest rounded-lg",
                                item.status === "Resolved" ? "bg-emerald-100 text-emerald-700" :
                                item.status === "High" ? "bg-rose-100 text-rose-700" : "bg-amber-100 text-amber-700"
                              )}>
                                {item.status}
                              </span>
                            </div>
                            <div className="flex gap-2">
                              <MessageSquare className="w-4 h-4 text-slate-400 mt-0.5 shrink-0" />
                              <p className="text-sm text-slate-700 font-medium leading-relaxed">
                                {item.comments}
                              </p>
                            </div>
                          </div>
                        </div>
                      ));
                    })()}
                  </div>
                ) : (
                  <form onSubmit={handleSubmitEscalation} className="space-y-5">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                      <div>
                        <div className="flex justify-between items-center mb-2">
                          <label className="block text-sm font-bold text-slate-700">Status Level</label>
                          <AnimatePresence>
                            {escalationError && (
                              <motion.span 
                                initial={{ opacity: 0, x: 10 }}
                                animate={{ opacity: 1, x: 0 }}
                                exit={{ opacity: 0, x: 10 }}
                                className="text-[11px] text-rose-500 font-medium"
                              >
                                {escalationError}
                              </motion.span>
                            )}
                          </AnimatePresence>
                        </div>
                        <SearchableSelect
                          value={newStatus}
                          onChange={(val) => {
                            setNewStatus(val);
                            setEscalationError("");
                          }}
                          options={[
                            { value: "High", label: "High Priority" },
                            { value: "Medium", label: "Medium Priority" },
                            { value: "Resolved", label: "Resolved" }
                          ]}
                          className="h-[42px]"
                        />
                      </div>

                      <div>
                        <label className="block text-sm font-bold text-slate-700 mb-2">Next Follow-Up Date</label>
                        <input 
                          type="date"
                          value={followUpDate}
                          onChange={(e) => setFollowUpDate(e.target.value)}
                          className="w-full bg-white border border-slate-200 rounded-xl px-4 h-[42px] text-sm font-medium focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
                          required
                        />
                      </div>
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <label className="block text-sm font-bold text-slate-700">Comments</label>
                        <button
                          type="button"
                          onClick={handleAiDraftEscalation}
                          disabled={aiDraft.loading}
                          className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-purple-50 text-purple-700 hover:bg-purple-100 text-xs font-bold border border-purple-200 transition-colors disabled:opacity-60"
                        >
                          {aiDraft.loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                          AI Draft Note
                        </button>
                      </div>
                      <textarea 
                        value={comments}
                        onChange={(e) => setComments(e.target.value)}
                        placeholder="Describe the escalation details..."
                        rows={4}
                        className="w-full bg-white border border-slate-200 rounded-xl px-4 py-3 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 resize-none"
                        required
                      />
                    </div>

                    <div className="pt-2 flex gap-3">
                      <button 
                        type="button"
                        onClick={() => setActiveTab("history")}
                        className="flex-1 py-3 text-sm font-bold text-slate-600 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl transition-colors"
                      >
                        Cancel
                      </button>
                      <button 
                        type="submit"
                        className="flex-1 py-3 text-sm font-bold text-white bg-primary hover:bg-primary/90 rounded-xl transition-colors shadow-sm shadow-primary/20"
                      >
                        Submit Escalation
                      </button>
                    </div>
                  </form>
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Status Update Modal */}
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
                  <h2 className="text-xl font-bold text-slate-800">Update Status</h2>
                  <p className="text-sm font-medium text-slate-500 mt-0.5">{selectedStatusPosting.id} - {selectedStatusPosting.title}</p>
                </div>
                <button 
                  onClick={() => setIsStatusModalOpen(false)}
                  className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-xl transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-6">
                <form 
                  onSubmit={(e) => {
                    e.preventDefault();
                    let hasError = false;
                    const newErrors = { status: "", assignee: "" };
                    if (!updateStatusVal) {
                      newErrors.status = "Please select a new status";
                      hasError = true;
                    }
                    if (!assignee) {
                      newErrors.assignee = "Please select an assignee";
                      hasError = true;
                    }
                    if (hasError) {
                      setStatusErrors(newErrors);
                      return;
                    }
                    if (selectedStatusPosting?.id) {
                      void handleStatusChange(selectedStatusPosting.id, updateStatusVal, assignee, statusComments);
                    }
                    setIsStatusModalOpen(false);
                  }} 
                  className="space-y-5"
                >
                  <div>
                    <div className="flex justify-between items-center mb-2">
                      <label className="block text-sm font-bold text-slate-700">New Status</label>
                      <AnimatePresence>
                        {statusErrors.status && (
                          <motion.span 
                            initial={{ opacity: 0, x: 10 }}
                            animate={{ opacity: 1, x: 0 }}
                            exit={{ opacity: 0, x: 10 }}
                            className="text-[11px] text-rose-500 font-medium"
                          >
                            {statusErrors.status}
                          </motion.span>
                        )}
                      </AnimatePresence>
                    </div>
                    <SearchableSelect
                      value={updateStatusVal}
                      onChange={(val) => {
                        setUpdateStatusVal(val);
                        setStatusErrors(prev => ({ ...prev, status: "" }));
                      }}
                      options={[
                        { value: "Open", label: "Open" },
                        { value: "On-Hold", label: "On-Hold" },
                        { value: "Closed", label: "Closed" }
                      ]}
                      className="h-[42px]"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between items-center mb-2">
                      <label className="block text-sm font-bold text-slate-700">Assign To</label>
                      <AnimatePresence>
                        {statusErrors.assignee && (
                          <motion.span 
                            initial={{ opacity: 0, x: 10 }}
                            animate={{ opacity: 1, x: 0 }}
                            exit={{ opacity: 0, x: 10 }}
                            className="text-[11px] text-rose-500 font-medium"
                          >
                            {statusErrors.assignee}
                          </motion.span>
                        )}
                      </AnimatePresence>
                    </div>
                    <SearchableSelect
                      value={assignee}
                      onChange={(val) => {
                        setAssignee(val);
                        setStatusErrors(prev => ({ ...prev, assignee: "" }));
                      }}
                      placeholder="Select Assignee..."
                      options={assigneeOptions}
                      className="h-[42px]"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-bold text-slate-700 mb-2">Comments</label>
                    <textarea 
                      value={statusComments}
                      onChange={(e) => setStatusComments(e.target.value)}
                      placeholder="Add reasoning or context for this assignment..."
                      rows={3}
                      className="w-full bg-white border border-slate-200 rounded-xl px-4 py-3 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary resize-none"
                      required
                    />
                  </div>

                  <div className="pt-2 flex gap-3">
                    <button 
                      type="button"
                      onClick={() => setIsStatusModalOpen(false)}
                      className="flex-1 py-3 text-sm font-bold text-slate-600 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl transition-colors"
                    >
                      Cancel
                    </button>
                    <button 
                      type="submit"
                      className="flex-1 py-3 text-sm font-bold text-white bg-primary hover:bg-primary/90 rounded-xl transition-colors shadow-sm shadow-primary/20"
                    >
                      Update Status
                    </button>
                  </div>
                </form>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <AdminTriagePanel
        open={triageOpen}
        onOpenChange={setTriageOpen}
        title={triagePosting ? `AI Requisition Triage — ${triagePosting.id}` : "AI Requisition Triage"}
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

