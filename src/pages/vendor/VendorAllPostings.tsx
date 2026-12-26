import { useState, useEffect } from "react";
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
  ChevronRight
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useNavigate } from "react-router-dom";
import {
  Sparkles as AiSparklesIcon,
  Eye as PreviewEyeIcon,
  UserPlus as SubmitUserIcon,
  AlertCircle as ErrAlertIcon,
  CheckCircle2 as OkCheckIcon,
  Building2 as AgencyBuildingIcon,
} from "lucide-react";
import { useAuth } from "../../lib/auth";
import {
  fetchPostingsWithMetrics,
  resolveVendorContext,
  appendAuditHistory,
  type VendorContext,
} from "../../lib/portalData";
import { AdminBriefingCard, AdminTriagePanel } from "../../components/SuperAdminAIComponents";
import { OutreachPanel } from "../../components/VendorAIComponents";
import { PoolMatchPanel } from "../../components/AgencyAITools";
import { UserSearch } from "lucide-react";
import { Megaphone } from "lucide-react";
import { supabase } from "../../../lib/supabase";

const STATUS_COLORS = {
  "Open": "bg-emerald-50 text-emerald-600 border-emerald-200",
  "On-Hold": "bg-amber-50 text-amber-600 border-amber-200",
  "Closed": "bg-slate-100 text-slate-900 border-slate-200",
};

export default function VendorAllPostings() {
  const [postings, setPostings] = useState<any[]>([]);
  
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
  const itemsPerPage = 6;

  const navigate = useNavigate();
  const { user } = useAuth();
  const [vendorCtx, setVendorCtx] = useState<VendorContext | null>(null);
  const [allPostings, setAllPostings] = useState<any[]>([]);
  const [assignedJobIds, setAssignedJobIds] = useState<Set<string>>(new Set());
  const [vendorRecruiters, setVendorRecruiters] = useState<any[]>([]);
  const [scopeFilter, setScopeFilter] = useState<"all" | "assigned">("all");
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState("");
  const [actionFeedback, setActionFeedback] = useState("");
  const [jdModalPosting, setJdModalPosting] = useState<any | null>(null);
  const [aiTriagePosting, setAiTriagePosting] = useState<any | null>(null);
  const [outreachPosting, setOutreachPosting] = useState<any | null>(null);
  const [outreachOpen, setOutreachOpen] = useState(false);
  const [poolFor, setPoolFor] = useState<any | null>(null);
  const [showBriefingDrawer, setShowBriefingDrawer] = useState(false);

  const loadVendorPostings = async () => {
    if (!supabase) {
      setErrorMsg("Cannot connect to the database right now. Please try again later.");
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    setErrorMsg("");
    try {
      const ctx = await resolveVendorContext(user?.id, user?.email);
      setVendorCtx(ctx);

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
      setAssignedJobIds(assignedSet);
      setVendorRecruiters(recList);

      const mapped = rows.map((r: any) => ({
        ...r,
        id: r.jobCode,
        dbId: r.id,
        isAssignedToAgency: assignedSet.has(r.id),
        assignedRecruiter: jobRecruiterMap.get(r.id) || "",
      }));
      setAllPostings(mapped);
      setPostings(
        scopeFilter === "assigned" ? mapped.filter((p: any) => p.isAssignedToAgency) : mapped
      );
    } catch (err: any) {
      setErrorMsg(err?.message || "Failed to load postings.");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void loadVendorPostings();
  }, [user?.id, user?.email]);

  useEffect(() => {
    setPostings(
      scopeFilter === "assigned"
        ? allPostings.filter((p: any) => assignedJobIds.has(p.dbId))
        : allPostings
    );
    setCurrentPage(1);
  }, [scopeFilter, allPostings, assignedJobIds]);

  // Reset pagination on filter change
  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, filterSkill, filterJobCode, filterStatus]);
  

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
          <p className="text-slate-900 mt-1">Manage and track your organization's job requirements</p>
        </div>
      </div>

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
            type="button"
            onClick={() => setScopeFilter((prev) => (prev === "all" ? "assigned" : "all"))}
            className={`min-h-9 py-1.5 px-4 text-sm rounded-xl font-bold border flex items-center gap-1.5 transition-colors shrink-0 ${
              scopeFilter === "assigned"
                ? "bg-primary text-white border-primary"
                : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
            }`}
            title="Switch between all open jobs and jobs given to your agency"
          >
            <AgencyBuildingIcon className="w-3.5 h-3.5" />
            {scopeFilter === "assigned"
              ? `Assigned (${assignedJobIds.size})`
              : `All Open (${allPostings.length})`}
          </button>
          <button
            type="button"
            onClick={() => setShowBriefingDrawer((v) => !v)}
            className={`min-h-9 py-1.5 px-4 text-sm rounded-xl font-bold border flex items-center gap-1.5 transition-colors shrink-0 ${
              showBriefingDrawer
                ? "bg-indigo-600 text-white border-indigo-600"
                : "bg-indigo-50 text-indigo-700 border-indigo-200 hover:bg-indigo-100"
            }`}
          >
            <AiSparklesIcon className="w-3.5 h-3.5" />
            Quick Summary
          </button>
          <button
            onClick={() => {
              setSearchTerm("");
              setFilterSkill("");
              setFilterJobCode("");
              setFilterStatus("");
              setScopeFilter("all");
              void loadVendorPostings();
            }}
            className="w-[42px] shrink-0 bg-slate-100 text-slate-900 hover:bg-slate-200 hover:text-brand-strong rounded-xl flex justify-center items-center transition-colors"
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
                <div className="flex items-center text-[11px] font-medium text-slate-900">
                  <span className="bg-slate-100 px-1.5 py-0.5 rounded-md text-slate-900">{posting.id}</span>
                </div>
              </div>

              {/* Card Body */}
              <div className="p-5 flex-1 flex flex-col space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-0.5">
                    <span className="flex items-center gap-1 text-[11px] font-semibold text-slate-900 uppercase tracking-wider">
                      <User className="w-3 h-3" /> Posted By
                    </span>
                    <p className="text-sm font-medium text-slate-700">{posting.postedBy}</p>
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
                    <p className="text-sm font-medium text-slate-700">{posting.designation}</p>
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
                    {posting.skills.map(skill => (
                      <span key={skill} className="px-2 py-0.5 bg-slate-50 border border-slate-100 text-slate-900 text-[10px] font-bold rounded-md">
                        {skill}
                      </span>
                    ))}
                  </div>
                </div>

                {((posting as any).assignedRecruiter || (posting as any).isAssignedToAgency) && (
                  <div className="flex items-center justify-between gap-2 pt-2 text-[11px] text-slate-900 bg-slate-50 rounded-xl px-2.5 py-1.5 border border-slate-100">
                    <span className="font-semibold text-primary">
                      {(posting as any).isAssignedToAgency ? "Agency Assigned" : "Shared Pool"}
                    </span>
                    {(posting as any).assignedRecruiter && (
                      <span className="truncate font-medium">
                        Recruiter: <strong className="text-slate-800">{(posting as any).assignedRecruiter}</strong>
                      </span>
                    )}
                  </div>
                )}

                <div className="pt-3 mt-2 border-t border-slate-100 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setJdModalPosting(posting)}
                    className="min-h-7 py-1 px-3 text-xs flex-1 whitespace-nowrap inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-50 hover:bg-slate-100 text-slate-700 font-bold border border-slate-200 transition-colors"
                  >
                    <PreviewEyeIcon className="w-3.5 h-3.5" />
                    View Job Description
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate(`/dashboard/vendor/profiles?jobCode=${encodeURIComponent(posting.id)}`)}
                    className="min-h-7 py-1 px-3 text-xs flex-1 whitespace-nowrap inline-flex items-center justify-center gap-1.5 rounded-xl bg-primary text-white hover:bg-primary/90 font-bold shadow-sm transition-colors"
                  >
                    <SubmitUserIcon className="w-3.5 h-3.5" />
                    Submit Profile
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setOutreachPosting(posting);
                      setOutreachOpen(true);
                    }}
                    className="min-h-7 py-1 px-3 text-xs inline-flex items-center justify-center gap-1 rounded-xl bg-blue-50 hover:bg-blue-100 text-brand-strong font-bold border border-blue-100 transition-colors"
                    title="Write a message to candidates about this job"
                  >
                    <Megaphone className="w-3.5 h-3.5" aria-hidden="true" />
                    Message
                  </button>
                  <button
                    type="button"
                    onClick={() => setAiTriagePosting(posting)}
                    className="min-h-7 py-1 px-3 text-xs inline-flex items-center justify-center gap-1 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold border border-indigo-200 transition-colors"
                    title="Which jobs need candidates first"
                  >
                    <AiSparklesIcon className="w-3.5 h-3.5" />
                    Priority
                  </button>
                  <button
                    type="button"
                    onClick={() => setPoolFor(posting)}
                    className="min-h-7 py-1 px-3 text-xs inline-flex items-center justify-center gap-1 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-bold border border-emerald-200 transition-colors"
                    title="Find From My Candidates"
                  >
                    <UserSearch className="w-3.5 h-3.5" aria-hidden="true" />
                    My Candidates
                  </button>
                </div>

              </div>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      {errorMsg && (
        <div className="flex items-center gap-2 px-4 py-3 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-sm font-medium">
          <ErrAlertIcon className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {actionFeedback && (
        <div className="flex items-center justify-between gap-2 px-4 py-3 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-sm font-medium">
          <div className="flex items-center gap-2">
            <OkCheckIcon className="w-4 h-4 shrink-0" />
            <span>{actionFeedback}</span>
          </div>
          <button
            type="button"
            onClick={() => setActionFeedback("")}
            className="text-xs font-bold underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {showBriefingDrawer && (
        <AdminBriefingCard
          title="Which jobs need candidates first"
          subtitle="Open jobs ranked by how many more candidates they need and how urgent they are"
          scope="vendor_postings"
          summaryData={{
            agency: vendorCtx?.companyName || "Vendor Agency",
            scopeFilter,
            totalShown: filteredPostings.length,
            assignedCount: assignedJobIds.size,
            // Recruiters are numbered instead of named: names stay on this device.
            recruiters: vendorRecruiters.map((r, i) => ({
              recruiter: `Recruiter ${i + 1}`,
              assignedJobId: r.assigned_job_id,
            })),
            samplePostings: filteredPostings.slice(0, 8).map((p: any) => ({
              jobCode: p.id,
              title: p.title,
              company: p.company,
              status: p.status,
              skills: p.skills,
              profilesCount: p.profilesCount,
              assignedRecruiter: p.assignedRecruiter
                ? `Recruiter ${vendorRecruiters.findIndex((r) => r.full_name === p.assignedRecruiter) + 1 || "?"}`
                : "Unassigned",
            })),
          }}
        />
      )}

      {!isLoading && filteredPostings.length === 0 && (
        <div className="bg-white rounded-3xl border border-dashed border-slate-200 p-10 text-center">
          <p className="text-base font-bold text-slate-700">No postings match your current filters</p>
          <p className="text-xs text-slate-900 mt-1">
            Try switching to "All Open" or clearing your search filters.
          </p>
        </div>
      )}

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
                  {jdModalPosting.id} · {jdModalPosting.company || "Client Job"}
                </span>
                <h3 className="text-xl font-bold text-slate-800 mt-0.5">{jdModalPosting.title}</h3>
              </div>
              <button
                type="button"
                onClick={() => setJdModalPosting(null)}
                className="p-2 text-slate-900 hover:text-brand-strong hover:bg-slate-100 rounded-xl transition-colors"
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
                  <div className="font-semibold text-slate-800">{jdModalPosting.location || "Remote / Hybrid"}</div>
                </div>
                <div>
                  <div className="text-[11px] font-bold uppercase text-slate-900">Submissions</div>
                  <div className="font-semibold text-slate-800">{jdModalPosting.profilesCount ?? 0}</div>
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
                  {jdModalPosting.description || "This job has no description yet."}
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
                  navigate(`/dashboard/vendor/profiles?jobCode=${encodeURIComponent(code)}`);
                }}
                className="min-h-9 py-1.5 px-4 text-sm rounded-xl font-bold bg-primary text-white hover:bg-primary/90 shadow-sm inline-flex items-center gap-1.5"
              >
                <SubmitUserIcon className="w-4 h-4" />
                Submit Candidate
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Per-Job Quick check Drawer */}
      <PoolMatchPanel job={poolFor} vendorId={vendorCtx?.vendorId ?? null} onClose={() => setPoolFor(null)} />
      <OutreachPanel open={outreachOpen} onOpenChange={setOutreachOpen} job={outreachPosting} agency={vendorCtx?.companyName || ""} />

      <AdminTriagePanel
        open={Boolean(aiTriagePosting)}
        onOpenChange={(open) => {
          if (!open) setAiTriagePosting(null);
        }}
        title={aiTriagePosting ? `Plan to find candidates · ${aiTriagePosting.id}` : "Plan to find candidates"}
        mode="job"
        subject={aiTriagePosting || {}}
        subjectLabel={
          aiTriagePosting ? `${aiTriagePosting.title} (${aiTriagePosting.company || "Client"})` : ""
        }
        actionLabel="Submit Candidate for Role"
        onApplyAction={() => {
          const code = aiTriagePosting?.id;
          setAiTriagePosting(null);
          if (code) navigate(`/dashboard/vendor/profiles?jobCode=${encodeURIComponent(code)}`);
        }}
      />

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
                    const target = selectedStatusPosting;
                    const chosenRecruiter = vendorRecruiters.find(
                      (r) => r.id === assignee || r.full_name === assignee
                    );
                    const recruiterDisplay = chosenRecruiter?.full_name || assignee;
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
                        statusLabel: "Vendor Candidate Update",
                        notes: `Vendor stage marked "${updateStatusVal}" · Assigned to ${recruiterDisplay}`,
                        actorName: user?.email || vendorCtx?.companyName || "Vendor",
                      });
                      await supabase.from("activity_logs").insert({
                        action_type: "vendor_assignment",
                        description: `${vendorCtx?.companyName || "Vendor"} assigned ${target.id} (${target.title}) to ${recruiterDisplay} [${updateStatusVal}]`,
                        entity_id: target.dbId,
                      });
                    }
                    const newPostings = allPostings.map((p) =>
                      p.id === selectedStatusPosting.id
                        ? {
                            ...p,
                            status: updateStatusVal,
                            assignedRecruiter: recruiterDisplay,
                            isAssignedToAgency: true,
                          }
                        : p
                    );
                    setAllPostings(newPostings);
                    if (target?.dbId) {
                      setAssignedJobIds((prev) => {
                        const next = new Set(prev);
                        next.add(target.dbId);
                        return next;
                      });
                    }
                    setActionFeedback(
                      `Updated ${target.id} assignment for ${recruiterDisplay} (${updateStatusVal}).`
                    );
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
                      placeholder={
                        vendorRecruiters.length > 0
                          ? "Select Agency Recruiter..."
                          : "No recruiters set up yet..."
                      }
                      options={
                        vendorRecruiters.length > 0
                          ? vendorRecruiters.map((r) => ({
                              value: r.id,
                              label: `${r.full_name}${r.email ? ` (${r.email})` : ""}`,
                            }))
                          : [{ value: "Agency Lead", label: "Agency Lead (Default)" }]
                      }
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
    </div>
  );
}
