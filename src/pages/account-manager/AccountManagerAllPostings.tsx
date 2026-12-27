import { useState, useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import { closesWithinWeek, JOB_VIEWS, QuickViewBar, useQuickView } from "../../components/QuickView";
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
  Sparkles,
  Loader2,
  UserPlus,
  Mail,
  ArrowRight,
  Inbox,
} from "lucide-react";
import { MoreMenu } from "../../components/MoreMenu";
import { cn } from "@/lib/utils";
import { fetchPostingsWithMetrics, fetchEscalationsList, fetchLookupOptions, appendAuditHistory } from "../../lib/portalData";
import { supabase } from "../../../lib/supabase";
import { AdminBriefingCard } from "../../components/SuperAdminAIComponents";
import { ClientUpdatePanel, FindCandidatesPanel, HelperGroup, JobsAtRiskCard, useMyCompanyIds, type PostingRef } from "../../components/AccountManagerAITools";

const STATUS_COLORS = {
  "Open": "bg-emerald-50 text-emerald-600 border-emerald-200",
  "On-Hold": "bg-amber-50 text-amber-600 border-amber-200",
  "Closed": "bg-slate-100 text-slate-900 border-slate-200",
};

/** A small three-step line: candidates sent, interviewed and selected for one job. */
function JobProgress({ sent, interviewed, selected }: { sent: number; interviewed: number; selected: number }) {
  const steps = [
    { label: "Sent", n: sent },
    { label: "Interviewed", n: interviewed },
    { label: "Selected", n: selected },
  ];
  const top = Math.max(sent, 1);
  return (
    <div className="grid grid-cols-3 gap-2" aria-label={`${sent} sent, ${interviewed} interviewed, ${selected} selected`}>
      {steps.map((st, i) => (
        <div key={st.label}>
          <div className="flex items-baseline justify-between gap-1">
            <span className="text-[11px] font-semibold text-slate-900">{st.label}</span>
            <span className="text-sm font-bold text-slate-900">{st.n}</span>
          </div>
          <div className="mt-1 h-1.5 rounded-full bg-slate-100 overflow-hidden">
            <div
              className={cn("h-full rounded-full", i === 0 ? "bg-primary" : i === 1 ? "bg-brand-yellow" : "bg-emerald-500")}
              style={{ width: `${Math.min(100, Math.round((st.n / top) * 100))}%` }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}

export default function AccountManagerAllPostings() {
  const [postings, setPostings] = useState<any[]>([]);
  const [escalationHistory, setEscalationHistory] = useState<any[]>([]);
  const [assigneeOptions, setAssigneeOptions] = useState<{ value: string; label: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [summaryFrom, setSummaryFrom] = useState(() => new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10));
  const [summaryTo, setSummaryTo] = useState(() => new Date().toISOString().slice(0, 10));
  const [summaryStats, setSummaryStats] = useState({ received: 0, completed: 0, scheduled: 0, rating3Plus: 0, rating25To29: 0, noResponse: 0 });
  const [summaryLoading, setSummaryLoading] = useState(false);
  
  // Filter state
  const [searchTerm, setSearchTerm] = useState("");
  const [filterSkill, setFilterSkill] = useState("");
  const [filterJobCode, setFilterJobCode] = useState("");
  const [filterStatus, setFilterStatus] = useState("");
  // Set by the company links on My Profile.
  const [params, setParams] = useSearchParams();
  const filterCompany = params.get("company") ?? "";
  const quick = useQuickView(JOB_VIEWS);
  const myCompanies = useMyCompanyIds(quick.mine);
  const clearCompany = () => {
    const next = new URLSearchParams(params);
    next.delete("company");
    setParams(next, { replace: true });
  };
  
  // Status Update Modal state
  const [isStatusModalOpen, setIsStatusModalOpen] = useState(false);
  const [findFor, setFindFor] = useState<PostingRef | null>(null);
  const [updateFor, setUpdateFor] = useState<PostingRef | null>(null);
  const refOf = (p: any): PostingRef => ({ id: p.dbId, code: p.jobCode, title: p.title, companyId: p.companyId });
  const [selectedStatusPosting, setSelectedStatusPosting] = useState<any>(null);
  
  // Summary Modal state
  const [isSummaryModalOpen, setIsSummaryModalOpen] = useState(false);
  const [selectedSummaryPosting, setSelectedSummaryPosting] = useState<any>(null);
  const [updateStatusVal, setUpdateStatusVal] = useState("");
  const [assignee, setAssignee] = useState("");
  const [statusComments, setStatusComments] = useState("");
  const [statusErrors, setStatusErrors] = useState({ status: "", assignee: "" });
  
  // Pagination state
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 6;

  const loadPostings = async () => {
    setLoading(true);
    const [rows, escs, lookups] = await Promise.all([
      fetchPostingsWithMetrics(),
      fetchEscalationsList(),
      fetchLookupOptions(),
    ]);
    setPostings(rows.map((r) => ({ ...r, id: r.jobCode, dbId: r.id })));
    setEscalationHistory(escs.map((e) => ({ id: e.id, date: e.escalatedDate, status: e.status, comments: e.comments })));
    setAssigneeOptions(
      (lookups.iaiUsers ?? []).map((u: any) => ({ value: u.full_name, label: u.full_name }))
    );
    setLoading(false);
  };

  const loadSummaryForPosting = async (posting: any, fromDate = summaryFrom, toDate = summaryTo) => {
    if (!supabase || !posting) return;
    setSummaryLoading(true);
    const [appsRes, intvsRes] = await Promise.all([
      supabase.from("applications").select("id, applied_at").eq("job_id", posting.dbId),
      supabase.from("interviews").select("id, status, rating, scheduled_at").eq("company_id", posting.companyId),
    ]);
    const apps = (appsRes.data ?? []).filter((a: any) => {
      const d = (a.applied_at || "").slice(0, 10);
      return (!fromDate || d >= fromDate) && (!toDate || d <= toDate);
    });
    const intvs = (intvsRes.data ?? []).filter((iv: any) => {
      const d = (iv.scheduled_at || "").slice(0, 10);
      return (!fromDate || d >= fromDate) && (!toDate || d <= toDate);
    });
    setSummaryStats({
      received: apps.length || posting.metrics?.applied || 0,
      completed: intvs.filter((iv: any) => iv.status === "completed").length,
      scheduled: intvs.filter((iv: any) => iv.status === "scheduled").length,
      rating3Plus: intvs.filter((iv: any) => iv.rating !== null && iv.rating >= 3).length,
      rating25To29: intvs.filter((iv: any) => iv.rating !== null && iv.rating >= 2.5 && iv.rating < 3).length,
      noResponse: intvs.filter((iv: any) => iv.status === "no_show").length,
    });
    setSummaryLoading(false);
  };

  useEffect(() => {
    loadPostings();
  }, []);

  // Reset pagination on filter change
  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, filterSkill, filterJobCode, filterStatus, filterCompany, quick.show]);
  
  // Modal state
  const [selectedPosting, setSelectedPosting] = useState<any>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<"history" | "add">("history");

  // New Escalation Form State
  const [newStatus, setNewStatus] = useState("High");
  const [followUpDate, setFollowUpDate] = useState("");
  const [comments, setComments] = useState("");
  const [escalationError, setEscalationError] = useState("");

  /** False when it was not saved. */
  const handleStatusChange = async (id: string, newStatus: string) => {
    const target = postings.find((p) => p.id === id);
    if (supabase && target?.dbId) {
      const dbStatus = newStatus === "Open" ? "Active" : newStatus === "On-Hold" ? "Pending" : "Inactive";
      const { error } = await supabase.from("jobs").update({ status: dbStatus }).eq("id", target.dbId);
      if (error) return false;
    }
    setPostings(prev => prev.map(p => p.id === id ? { ...p, status: newStatus } : p));
    return true;
  };

  const openModal = (posting: any) => {
    setSelectedPosting(posting);
    setActiveTab("history");
    setIsModalOpen(true);
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setIsStatusModalOpen(false);
    setSelectedPosting(null);
    setSelectedStatusPosting(null);
  };

  const handleSubmitEscalation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newStatus) {
      setEscalationError("Please select a status level");
      return;
    }
    if (supabase && selectedPosting?.companyId) {
      const severity = newStatus === "High" ? "high" : "medium";
      const dbStatus = newStatus === "Resolved" ? "resolved" : "open";
      const { data: inserted, error } = await supabase
        .from("client_escalations")
        .insert({
          company_id: selectedPosting.companyId,
          job_id: selectedPosting.dbId || null,
          job_code: selectedPosting.id,
          title: `${selectedPosting.id}: ${selectedPosting.title}`,
          description: comments.trim(),
          severity,
          status: dbStatus,
          follow_up_date: followUpDate || null,
        })
        .select("id")
        .single();
      if (error) return;
      if (inserted?.id) {
        await appendAuditHistory({
          entityType: "escalation",
          entityId: inserted.id,
          statusLabel: newStatus,
          followUpDate: followUpDate || null,
          notes: comments.trim(),
          actorName: "Account Manager",
        });
      }
      await loadPostings();
    }
    setComments("");
    closeModal();
  };

  const filteredPostings = postings.filter(p => {
    const matchSearch = p.title.toLowerCase().includes(searchTerm.toLowerCase()) || p.id.toLowerCase().includes(searchTerm.toLowerCase());
    const matchSkill = filterSkill ? p.skills.includes(filterSkill) : true;
    const matchJobCode = filterJobCode ? p.id === filterJobCode : true;
    const matchStatus = filterStatus ? p.status === filterStatus : true;
    const matchCompany = filterCompany ? p.companyName === filterCompany : true;
    const matchQuick =
      !quick.show ||
      (quick.show === "no-candidates" && p.status === "Open" && !p.metrics?.applied && !p.metrics?.sent) ||
      (quick.show === "closing-soon" && p.status === "Open" && closesWithinWeek(p.endsOn)) ||
      (quick.show === "open" && p.status === "Open");
    const matchMine = !quick.mine || !myCompanies || myCompanies.has(p.companyId);
    return matchSearch && matchSkill && matchJobCode && matchStatus && matchCompany && matchQuick && matchMine;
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
          <p className="text-slate-900 mt-1">Manage open jobs and candidate progress for client companies</p>
        </div>
      </div>

      <HelperGroup>
      <AdminBriefingCard
        title="Summary of job postings"
        subtitle="Find stuck job openings, skills that are hard to fill, and jobs that need action."
        scope="Account Manager All Postings"
        summaryData={{
          totalPostings: filteredPostings.length,
          openPostings: filteredPostings.filter((p) => p.status === "Open").length,
          onHoldPostings: filteredPostings.filter((p) => p.status === "On-Hold").length,
          lowApplicantOpenings: filteredPostings.filter((p) => p.status === "Open" && (p.metrics?.applied ?? 0) === 0).map((p) => `${p.id} ${p.title}`),
          openEscalations: escalationHistory.filter((e) => e.status !== "Resolved").length,
        }}
        buttonLabel="Check Job Postings"
      />

      <JobsAtRiskCard />
      </HelperGroup>

      {/* Filter Panel */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm flex flex-wrap gap-4 items-center">
        <div className="relative w-full sm:w-64 shrink-0">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-900" />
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

        <div className="relative w-full sm:w-32 shrink-0">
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

        <div className="flex gap-2 w-full sm:w-auto shrink-0 ml-auto">
          {(searchTerm || filterSkill || filterJobCode || filterStatus || filterCompany || quick.show) && (
            <button
              type="button"
              onClick={() => {
                setSearchTerm("");
                setFilterSkill("");
                setFilterJobCode("");
                setFilterStatus("");
                // One change to the address, so the company and the dashboard view both go.
                setParams(new URLSearchParams(), { replace: true });
              }}
              className="min-h-9 py-1.5 px-4 text-sm font-bold rounded-xl border border-slate-200 bg-white text-slate-900 hover:bg-slate-50 transition-colors"
            >
              Clear Filters
            </button>
          )}
          <button
            type="button"
            onClick={() => void loadPostings()}
            className="w-9 h-9 shrink-0 bg-slate-100 text-slate-900 hover:bg-slate-200 hover:text-brand-strong rounded-xl flex justify-center items-center transition-colors"
            title="Reload"
            aria-label="Reload"
          >
            <RefreshCw className={cn("w-4 h-4", loading && "animate-spin")} />
          </button>
        </div>
      </div>

      {/* Status tabs with counts */}
      <div className="flex flex-wrap items-center gap-2">
        {filterCompany && (
          <button
            type="button"
            onClick={clearCompany}
            className="min-h-9 py-1.5 px-4 text-sm inline-flex items-center gap-2 rounded-xl font-bold bg-blue-50 border border-blue-100 text-brand-strong hover:bg-blue-100 transition-colors"
          >
            Company: {filterCompany}
            <X className="w-4 h-4" aria-hidden="true" />
            <span className="sr-only">Remove This Filter</span>
          </button>
        )}
        <div role="tablist" aria-label="Job Status" className="flex flex-wrap items-center gap-2">
        {(["", "Open", "On-Hold", "Closed"] as const).map((st) => {
          const n = postings.filter((p) => (!st || p.status === st) && (!filterCompany || p.companyName === filterCompany)).length;
          const on = filterStatus === st;
          return (
            <button
              key={st || "all"}
              type="button"
              role="tab"
              aria-selected={on}
              onClick={() => setFilterStatus(st)}
              className={cn(
                "min-h-9 py-1.5 px-4 text-sm rounded-xl font-bold border transition-colors inline-flex items-center gap-2",
                on ? "bg-primary text-primary-foreground border-primary" : "bg-white text-slate-900 border-slate-200 hover:border-primary/50"
              )}
            >
              {st === "" ? "All" : st === "On-Hold" ? "On Hold" : st}
              <span className={cn("text-xs px-1.5 rounded-md", on ? "bg-white/20" : "bg-slate-100")}>{n}</span>
            </button>
          );
        })}
        </div>
      </div>

      <QuickViewBar kind="job" show={quick.show} count={filteredPostings.length} onClear={quick.clear} />

      {!loading && filteredPostings.length === 0 && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-10 text-center">
          <Inbox className="w-9 h-9 mx-auto text-slate-400" aria-hidden="true" />
          <p className="mt-3 font-bold text-slate-900">{postings.length === 0 ? "No jobs yet" : "No jobs match these filters"}</p>
          <p className="text-sm text-slate-900 mt-1">{postings.length === 0 ? "Jobs posted for your clients will show here." : "Try another status or clear the filters."}</p>
        </div>
      )}

      {/* Postings Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
        <AnimatePresence>
          {paginatedPostings.map((posting, idx) => (
            <motion.div
              key={posting.id}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: idx * 0.05 }}
              className="bg-white rounded-2xl border border-slate-200 shadow-sm hover:shadow-md transition-shadow flex flex-col"
            >
              {/* Card header: title, status, code and company */}
              <div className="p-5 pb-3 border-b border-slate-100">
                <div className="flex justify-between items-start gap-3">
                  <h3 className="text-base font-bold text-slate-900 leading-tight line-clamp-2" title={posting.title}>
                    {posting.title}
                  </h3>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedStatusPosting(posting);
                      setUpdateStatusVal(posting.status);
                      setAssignee("");
                      setStatusComments("");
                      setIsStatusModalOpen(true);
                    }}
                    title="Change Status"
                    className={cn(
                      "shrink-0 flex items-center gap-1 pl-2.5 pr-2 py-1 rounded-lg text-[11px] font-bold border cursor-pointer hover:opacity-80 transition-opacity",
                      STATUS_COLORS[posting.status as keyof typeof STATUS_COLORS]
                    )}
                  >
                    {posting.status === "On-Hold" ? "On Hold" : posting.status}
                    <ChevronDown className="w-3 h-3 opacity-70" />
                  </button>
                </div>
                <p className="mt-1.5 text-xs text-slate-900 flex flex-wrap items-center gap-2">
                  <span className="bg-slate-100 px-1.5 py-0.5 rounded-md font-medium">{posting.id}</span>
                  {posting.companyName && <span className="font-semibold">{posting.companyName}</span>}
                </p>
              </div>

              {/* Card body */}
              <div className="p-5 flex-1 flex flex-col gap-4">
                <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-slate-900">
                  <span className="inline-flex items-center gap-1"><User className="w-3.5 h-3.5" aria-hidden="true" /> {posting.postedBy}</span>
                  <span className="inline-flex items-center gap-1"><Calendar className="w-3.5 h-3.5" aria-hidden="true" /> {posting.postedOn}</span>
                  <span className="inline-flex items-center gap-1"><Clock className="w-3.5 h-3.5" aria-hidden="true" /> {posting.experience}</span>
                </div>

                <div className="flex flex-wrap gap-1.5" aria-label="Skills">
                  {posting.skills.map((skill: string) => (
                    <span key={skill} className="px-2 py-0.5 bg-slate-50 border border-slate-200 text-slate-900 text-[11px] font-bold rounded-md">
                      {skill}
                    </span>
                  ))}
                </div>

                {/* Progress: sent, interviewed, selected */}
                <JobProgress sent={posting.metrics?.applied ?? 0} interviewed={posting.metrics?.shortlisted ?? 0} selected={posting.metrics?.selected ?? 0} />

                <div className="pt-1 mt-auto flex items-center gap-2">
                  {posting.status !== "Closed" ? (
                    <button
                      type="button"
                      onClick={() => setFindFor(refOf(posting))}
                      className="min-h-9 py-1.5 px-4 text-sm flex-1 inline-flex items-center justify-center gap-2 bg-primary text-primary-foreground hover:bg-primary/90 rounded-xl font-bold transition-colors"
                    >
                      <UserPlus className="w-4 h-4" aria-hidden="true" />
                      Find Candidates
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedSummaryPosting(posting);
                        setIsSummaryModalOpen(true);
                        void loadSummaryForPosting(posting);
                      }}
                      className="min-h-9 py-1.5 px-4 text-sm flex-1 inline-flex items-center justify-center gap-2 bg-blue-50 text-brand-strong hover:bg-blue-100 rounded-xl font-bold transition-colors"
                    >
                      <FileCheck className="w-4 h-4" aria-hidden="true" />
                      Summary
                    </button>
                  )}
                  <MoreMenu
                    items={[
                      {
                        label: "Summary",
                        icon: FileCheck,
                        hidden: posting.status === "Closed",
                        onClick: () => {
                          setSelectedSummaryPosting(posting);
                          setIsSummaryModalOpen(true);
                          void loadSummaryForPosting(posting);
                        },
                      },
                      { label: "Client Update", icon: Mail, onClick: () => setUpdateFor(refOf(posting)) },
                      {
                        label: "Change Status",
                        icon: Target,
                        onClick: () => {
                          setSelectedStatusPosting(posting);
                          setUpdateStatusVal(posting.status);
                          setAssignee("");
                          setStatusComments("");
                          setIsStatusModalOpen(true);
                        },
                      },
                      { label: "Escalate", icon: AlertCircle, danger: true, onClick: () => openModal(posting) },
                    ]}
                  />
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
              <p className="text-sm text-slate-900">
                Showing <span className="font-medium text-slate-900">{(currentPage - 1) * itemsPerPage + 1}</span> to <span className="font-medium text-slate-900">{Math.min(currentPage * itemsPerPage, filteredPostings.length)}</span> of{' '}
                <span className="font-medium text-slate-900">{filteredPostings.length}</span> results
              </p>
            </div>
            <div>
              <nav className="isolate inline-flex -space-x-px rounded-xl shadow-sm" aria-label="Pagination">
                <button
                  onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                  disabled={currentPage === 1}
                  className="relative inline-flex items-center rounded-l-xl px-2 py-2 text-slate-900 ring-1 ring-inset ring-slate-200 hover:bg-slate-50 focus:z-20 focus:outline-offset-0 disabled:opacity-50 disabled:hover:bg-transparent transition-colors"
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
                      <span key={pageNumber} className="relative inline-flex items-center px-4 py-2 text-sm font-semibold text-slate-900 ring-1 ring-inset ring-slate-200 focus:outline-offset-0">
                        ...
                      </span>
                    );
                  }
                  return null;
                })}

                <button
                  onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                  disabled={currentPage === totalPages}
                  className="relative inline-flex items-center rounded-r-xl px-2 py-2 text-slate-900 ring-1 ring-inset ring-slate-200 hover:bg-slate-50 focus:z-20 focus:outline-offset-0 disabled:opacity-50 disabled:hover:bg-transparent transition-colors"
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
            <span className="text-sm font-medium text-slate-900">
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

      <FindCandidatesPanel posting={findFor} onClose={() => setFindFor(null)} />
      <ClientUpdatePanel posting={updateFor} onClose={() => setUpdateFor(null)} />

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
                  <p className="text-sm font-medium text-slate-900 mt-0.5">{selectedPosting?.id} - {selectedPosting?.title}</p>
                </div>
                <button 
                  onClick={closeModal}
                  className="p-2 text-slate-900 hover:text-brand-strong hover:bg-slate-100 rounded-xl transition-colors"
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
                      : "border-transparent text-slate-900 hover:text-brand-strong"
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
                      : "border-transparent text-slate-900 hover:text-brand-strong"
                  )}
                >
                  <Plus className="w-4 h-4" /> Add Escalation
                </button>
              </div>

              {/* Modal Content */}
              <div className="p-6 overflow-y-auto">
                {activeTab === "history" ? (
                  <div className="space-y-6">
                    {escalationHistory.map((item) => (
                      <div key={item.id} className="relative pl-6 pb-6 border-l-2 border-slate-100 last:border-transparent last:pb-0">
                        <div className="absolute left-[-9px] top-0 w-4 h-4 rounded-full bg-white border-4 border-blue-100" />
                        <div className="bg-slate-50 border border-slate-100 rounded-2xl p-4">
                          <div className="flex items-center justify-between mb-3">
                            <span className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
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
                            <MessageSquare className="w-4 h-4 text-slate-900 mt-0.5 shrink-0" />
                            <p className="text-sm text-slate-700 font-medium leading-relaxed">
                              {item.comments}
                            </p>
                          </div>
                        </div>
                      </div>
                    ))}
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
                      <label className="block text-sm font-bold text-slate-700 mb-2">Comments</label>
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
                        className="min-h-9 py-1.5 px-4 text-sm flex-1 font-bold text-slate-900 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl transition-colors"
                      >
                        Cancel
                      </button>
                      <button 
                        type="submit"
                        className="min-h-9 py-1.5 px-4 text-sm flex-1 font-bold text-white bg-primary hover:bg-primary/90 rounded-xl transition-colors shadow-sm shadow-primary/20"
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
                  <p className="text-sm font-medium text-slate-900 mt-0.5">{selectedStatusPosting.id} - {selectedStatusPosting.title}</p>
                </div>
                <button 
                  onClick={() => setIsStatusModalOpen(false)}
                  className="p-2 text-slate-900 hover:text-brand-strong hover:bg-slate-100 rounded-xl transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-6">
                <form 
                  onSubmit={async (e) => {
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
                    if (!(await handleStatusChange(selectedStatusPosting.id, updateStatusVal))) return;
                    if (supabase && selectedStatusPosting.dbId) {
                      const { error } = await supabase
                        .from("jobs")
                        .update({ posted_by: assignee })
                        .eq("id", selectedStatusPosting.dbId);
                      if (error) return;
                      await appendAuditHistory({
                        entityType: "job",
                        entityId: selectedStatusPosting.dbId,
                        statusLabel: updateStatusVal,
                        notes: `Assigned to ${assignee}: ${statusComments.trim()}`,
                        actorName: "Account Manager",
                      });
                    }
                    await loadPostings();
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
                      className="min-h-9 py-1.5 px-4 text-sm flex-1 font-bold text-slate-900 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl transition-colors"
                    >
                      Cancel
                    </button>
                    <button 
                      type="submit"
                      className="min-h-9 py-1.5 px-4 text-sm flex-1 font-bold text-white bg-primary hover:bg-primary/90 rounded-xl transition-colors shadow-sm shadow-primary/20"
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

      {/* Summary Modal */}
      <AnimatePresence>
        {isSummaryModalOpen && selectedSummaryPosting && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsSummaryModalOpen(false)}
              className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm"
            />
            
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="relative w-full max-w-5xl bg-white rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
            >
              <div className="px-6 pt-5 pb-3 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
                <div>
                  <h2 className="text-xl font-bold text-slate-800">Summary Report</h2>
                  <p className="text-sm font-medium text-slate-900 mt-0.5">{selectedSummaryPosting.id} - {selectedSummaryPosting.title}</p>
                </div>
                <button 
                  onClick={() => setIsSummaryModalOpen(false)}
                  className="p-2 text-slate-900 hover:text-brand-strong hover:bg-slate-100 rounded-xl transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="px-6 pt-4 pb-6 overflow-y-auto space-y-3">
                {/* Date Range Selector */}
                <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4 bg-slate-50 px-4 py-2.5 rounded-xl border border-slate-100">
                  <div className="flex items-center gap-2 font-bold text-slate-700">
                    <Calendar className="w-4 h-4 text-primary" />
                    Date Range
                  </div>
                  <div className="flex items-center gap-2">
                    <input 
                      type="date" 
                      value={summaryFrom}
                      onChange={(e) => setSummaryFrom(e.target.value)}
                      className="text-sm bg-white border border-slate-200 rounded-lg px-3 py-1.5 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary/20"
                    />
                    <span className="text-sm font-medium text-slate-900">to</span>
                    <input 
                      type="date" 
                      value={summaryTo}
                      onChange={(e) => setSummaryTo(e.target.value)}
                      className="text-sm bg-white border border-slate-200 rounded-lg px-3 py-1.5 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary/20"
                    />
                    <button
                      type="button"
                      onClick={() => void loadSummaryForPosting(selectedSummaryPosting, summaryFrom, summaryTo)}
                      className="min-h-7 py-1 px-3 text-xs ml-2 bg-primary text-white font-bold rounded-lg shadow-sm hover:bg-primary/90 transition-all"
                    >
                      Search
                    </button>
                  </div>
                </div>

                {/* Grid Data */}
                <div className="overflow-x-auto border border-slate-100 rounded-xl">
                  <table className="w-full text-left text-sm whitespace-nowrap">
                    <thead className="bg-slate-50 text-slate-900 font-bold border-b border-slate-100">
                      <tr>
                        <th className="px-4 py-3 leading-tight">No of Profiles<br />Received</th>
                        <th className="px-4 py-3 leading-tight">No of Interviews<br />Completed</th>
                        <th className="px-4 py-3 leading-tight">No of Interviews<br />Scheduled</th>
                        <th className="px-4 py-3 leading-tight">Candidates<br />(3+ Rating)</th>
                        <th className="px-4 py-3 leading-tight">Candidates<br />(2.5-2.9 Rating)</th>
                        <th className="px-4 py-3 leading-tight">No of<br />No Shows</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {summaryLoading ? (
                        <tr>
                          <td colSpan={6} className="px-4 py-6 text-center text-slate-900">
                            <Loader2 className="w-4 h-4 animate-spin inline mr-2 text-primary" /> Loading numbers...
                          </td>
                        </tr>
                      ) : (
                        <tr className="hover:bg-slate-50/50 transition-colors font-semibold text-slate-700">
                          <td className="px-4 py-4">{summaryStats.received}</td>
                          <td className="px-4 py-4">{summaryStats.completed}</td>
                          <td className="px-4 py-4">{summaryStats.scheduled}</td>
                          <td className="px-4 py-4 text-emerald-600">{summaryStats.rating3Plus}</td>
                          <td className="px-4 py-4 text-amber-600">{summaryStats.rating25To29}</td>
                          <td className="px-4 py-4 text-rose-600">{summaryStats.noResponse}</td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}

