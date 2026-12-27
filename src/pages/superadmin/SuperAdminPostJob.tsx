import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "motion/react";
import { Search, RotateCcw, Plus, RotateCw, Edit, ListChecks, Users, AlertCircle, Briefcase, Eye, X, Calendar, Trash2, Copy, Check, Sparkles, Loader2 } from "lucide-react";
import { MoreMenu } from "../../components/MoreMenu";
import { ConfirmDeleteButton } from "../../components/UndoDelete";
import { useNavigate } from "react-router-dom";
import ApplicantsPanel from "../../components/ApplicantsPanel";
import JobFormModal from "../../components/JobFormModal";
import { SearchableSelect } from "../../components/SearchableSelect";
import { AdminBriefingCard, AdminTaxonomyPanel } from "../../components/SuperAdminAIComponents";
import { useApplicantCounts } from "../../lib/applications";
import { shareJob } from "../../lib/portalData";
import { experienceText, locationText, payText, statusText, usePostedJobs, type PostedJob } from "../../lib/jobs";
import { getStatusBadgeClasses } from "../../../lib/utils";
import { supabase, unwrapRel } from "../../../lib/supabase";

import { HelperGroup } from "../../components/AccountManagerAITools";
type VendorItem = {
  id: string;
  companyId: string | null;
  name: string;
  email: string;
  phone: string;
};

type JobEscalationItem = {
  id: string;
  jobCode: string;
  company: string;
  companyId: string;
  followUpDt: string;
  status: string;
  comments: string;
  escalatedBy: string;
  escalatedDt: string;
};

/** The code after the highest one in use, such as JC-1009. */
const nextJobCode = (jobs: PostedJob[]) =>
  `JC-${Math.max(1000, ...jobs.map((j) => Number(/^JC-(\d{1,9})$/.exec(j.jobCode)?.[1] ?? 0))) + 1}`;

/** Dropdown choices from the jobs themselves, without repeats. */
const choicesFrom = (names: string[]) => [...new Set(names.filter(Boolean))].sort().map((name) => ({ label: name, value: name }));

export default function SuperAdminPostJob() {
  const navigate = useNavigate();
  const { jobs, loading, error, reload } = usePostedJobs();
  const counts = useApplicantCounts();
  const [filterCompany, setFilterCompany] = useState("");
  const [filterRecruiter, setFilterRecruiter] = useState("");
  // The filters in use. They change when Search is pressed.
  const [applied, setApplied] = useState({ company: "", recruiter: "" });
  const [savedMessage, setSavedMessage] = useState("");
  const [search, setSearch] = useState("");
  const [tab, setTab] = useState("All");
  const filtered = jobs.filter((j) => {
    if (applied.company && j.company !== applied.company) return false;
    if (applied.recruiter && j.postedBy !== applied.recruiter) return false;
    const q = search.trim().toLowerCase();
    return !q || j.jobCode.toLowerCase().includes(q) || j.jobTitle.toLowerCase().includes(q) || j.primarySkill.toLowerCase().includes(q);
  });
  const statusTabs = ["All", ...[...new Set<string>(jobs.map((j) => statusText(j)))].sort((a, b) => (a === "Active" ? -1 : b === "Active" ? 1 : a.localeCompare(b)))];
  const data = tab === "All" ? filtered : filtered.filter((j) => statusText(j) === tab);
  const hasFilters = !!(search || filterCompany || filterRecruiter);
  const applicantCount = (job: PostedJob) => counts.items.find((c) => c.jobId === job.id)?.count ?? 0;
  
  // Modal states
  const [showViewModal, setShowViewModal] = useState(false);
  const [selectedJob, setSelectedJob] = useState<any>(null);

  // Applicants panel. The number is new for each opening, so the list loads again.
  const [applicantsJob, setApplicantsJob] = useState<PostedJob | null>(null);
  const [applicantsOpen, setApplicantsOpen] = useState(false);
  const [openings, setOpenings] = useState(0);

  // Add/Edit Job Modal states
  const [showJobModal, setShowJobModal] = useState(false);
  const [editingJob, setEditingJob] = useState<any>(null);

  // Add Vendors Modal states
  const [showVendorModal, setShowVendorModal] = useState(false);
  const [vendorJob, setVendorJob] = useState<any>(null);
  const [allVendors, setAllVendors] = useState<VendorItem[]>([]);
  const [addedVendors, setAddedVendors] = useState<VendorItem[]>([]);
  const [savingVendors, setSavingVendors] = useState(false);
  const [vendorError, setVendorError] = useState("");
  const [aiVendorOpen, setAiVendorOpen] = useState(false);
  const [copiedPhoneId, setCopiedPhoneId] = useState<string | null>(null);

  // Escalations Modal states
  const [showEscalationModal, setShowEscalationModal] = useState(false);
  const [escalationJob, setEscalationJob] = useState<any>(null);
  const [showAddEscalationForm, setShowAddEscalationForm] = useState(false);
  const [escalations, setEscalations] = useState<JobEscalationItem[]>([]);
  const [escalationsLoading, setEscalationsLoading] = useState(false);
  const [newEscalationStatus, setNewEscalationStatus] = useState("Open");
  const [newEscalationDate, setNewEscalationDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [newEscalationComments, setNewEscalationComments] = useState("");
  const [editingEscId, setEditingEscId] = useState<string | null>(null);
  const [escError, setEscError] = useState("");
  const [savingEsc, setSavingEsc] = useState(false);

  useEffect(() => {
    if (!supabase) return;
    supabase
      .from("vendors")
      .select("id, company_id, name, email, phone")
      .order("name")
      .then(({ data: rows }) => {
        if (rows) {
          setAllVendors(
            rows.map((v: any) => ({
              id: v.id,
              companyId: v.company_id,
              name: v.name,
              email: v.email,
              phone: v.phone || "—",
            }))
          );
        }
      });
  }, []);

  const loadJobEscalations = async (job: any) => {
    if (!supabase || !job) return;
    setEscalationsLoading(true);
    const { data: rows } = await supabase
      .from("client_escalations")
      .select("id, title, description, status, follow_up_date, created_at, job_id, job_code, company:companies(id, name), assignee:iai_users(full_name)")
      .or(`job_id.eq.${job.id},company_id.eq.${job.companyId}`)
      .order("created_at", { ascending: false });

    if (rows) {
      setEscalations(
        rows.map((r: any) => {
          const comp = unwrapRel<any>(r.company);
          const assignee = unwrapRel<any>(r.assignee);
          return {
            id: r.id,
            jobCode: r.job_code || job.jobCode,
            company: comp?.name || job.company,
            companyId: comp?.id || job.companyId,
            followUpDt: r.follow_up_date || r.created_at.slice(0, 10),
            status: r.status === "resolved" ? "Resolved" : r.status === "in_progress" ? "In Progress" : "Open",
            comments: r.description || r.title,
            escalatedBy: assignee?.full_name || "SuperAdmin",
            escalatedDt: r.created_at.slice(0, 10),
          };
        })
      );
    }
    setEscalationsLoading(false);
  };

  const handleCopyPhone = (vendorId: string, phone: string) => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(phone);
      setCopiedPhoneId(vendorId);
      setTimeout(() => setCopiedPhoneId(null), 2000);
    }
  };
  
  const handleSearch = () => {
    setApplied({ company: filterCompany, recruiter: filterRecruiter });
  };
  // The list updates as soon as a filter changes.
  useEffect(() => {
    handleSearch();
  }, [filterCompany, filterRecruiter]); // eslint-disable-line react-hooks/exhaustive-deps


  const handleReset = () => {
    setSearch("");
    setTab("All");
    setFilterCompany("");
    setFilterRecruiter("");
    setApplied({ company: "", recruiter: "" });
  };

  const handleReload = () => {
    setSavedMessage("");
    reload();
    counts.reload();
  };

  const handleAddJob = () => {
    setEditingJob(null);
    setShowJobModal(true);
  };

  const handleEditJob = (job: any) => {
    setEditingJob(job);
    setShowJobModal(true);
  };

  const handleAddVendor = async (job: any) => {
    setVendorJob(job);
    setVendorError("");
    setAddedVendors([]);
    setShowVendorModal(true);
    if (!supabase) return;
    const { data: assigned } = await supabase
      .from("job_vendors")
      .select("vendor_id, vendor:vendors(id, company_id, name, email, phone)")
      .eq("job_id", job.id);
    if (assigned) {
      setAddedVendors(
        assigned
          .map((row: any) => unwrapRel<any>(row.vendor))
          .filter(Boolean)
          .map((v: any) => ({
            id: v.id,
            companyId: v.company_id,
            name: v.name,
            email: v.email,
            phone: v.phone || "—",
          }))
      );
    }
  };

  const handleSaveVendors = async () => {
    if (supabase && vendorJob) {
      setSavingVendors(true);
      const saved = await shareJob(vendorJob.id, addedVendors.map((v) => v.id));
      setSavingVendors(false);
      if (!saved) {
        setVendorError("Could not save the vendors. Please try again.");
        return;
      }
      setSavedMessage(`Assigned ${addedVendors.length} vendor(s) to ${vendorJob.jobCode}.`);
    }
    setShowVendorModal(false);
  };

  const handleEscalation = (job: any) => {
    setEscalationJob(job);
    setEditingEscId(null);
    setNewEscalationComments("");
    setNewEscalationStatus("Open");
    setNewEscalationDate(new Date().toISOString().slice(0, 10));
    setShowAddEscalationForm(false);
    setEscError("");
    setShowEscalationModal(true);
    void loadJobEscalations(job);
  };

  const saveEscalation = async () => {
    if (!newEscalationComments.trim() || !supabase || !escalationJob) return;
    setEscError("");
    setSavingEsc(true);
    const dbStatus = newEscalationStatus === "Resolved" ? "resolved" : newEscalationStatus === "In Progress" ? "in_progress" : "open";
    const { error } = editingEscId
      ? await supabase
          .from("client_escalations")
          .update({ status: dbStatus, follow_up_date: newEscalationDate || null, description: newEscalationComments.trim() })
          .eq("id", editingEscId)
      : await supabase.from("client_escalations").insert({
          company_id: escalationJob.companyId,
          job_id: escalationJob.id,
          job_code: escalationJob.jobCode,
          title: `${escalationJob.jobCode}: ${escalationJob.jobTitle}`,
          description: newEscalationComments.trim(),
          severity: "high",
          status: dbStatus,
          follow_up_date: newEscalationDate || null,
        });
    setSavingEsc(false);
    if (error) {
      setEscError("Could not save the escalation. Please try again.");
      return;
    }
    setShowAddEscalationForm(false);
    setEditingEscId(null);
    setNewEscalationComments("");
    setNewEscalationStatus("Open");
    await loadJobEscalations(escalationJob);
  };
  const deleteEscalation = async (id: string) => {
    if (!supabase) return;
    setEscError("");
    const { error } = await supabase.from("client_escalations").delete().eq("id", id);
    if (error) {
      setEscError("Could not delete the escalation. Please try again.");
      return;
    }
    await loadJobEscalations(escalationJob);
  };

  const openApplicants = (item: PostedJob) => {
    setApplicantsJob(item);
    setOpenings((n) => n + 1);
    setApplicantsOpen(true);
  };
  const moreItems = (item: PostedJob) => [
    { label: "View Job", icon: Eye, onClick: () => { setSelectedJob(item); setShowViewModal(true); } },
    { label: "Edit Job", icon: Edit, onClick: () => handleEditJob(item) },
    { label: "Add Vendors", icon: Users, onClick: () => void handleAddVendor(item) },
    { label: "Interview Process", icon: ListChecks, onClick: () => navigate("/dashboard/superadmin/company/interview-process") },
    { label: "Escalations", icon: AlertCircle, onClick: () => handleEscalation(item) },
  ];
  const candidatesButton = (item: PostedJob) => {
    const n = applicantCount(item);
    return (
      <button
        type="button"
        aria-haspopup="dialog"
        aria-label={`See candidates for ${item.jobTitle}, ${item.jobCode}`}
        onClick={() => openApplicants(item)}
        className="min-h-7 py-1 px-3 text-xs inline-flex items-center gap-1.5 font-bold text-white bg-primary hover:bg-primary/90 rounded-xl transition-colors whitespace-nowrap"
      >
        <Users className="w-3.5 h-3.5" aria-hidden="true" />
        {counts.error ? "See Candidates" : counts.loading ? "Loading..." : `${n} ${n === 1 ? "Candidate" : "Candidates"}`}
      </button>
    );
  };
  const statusChip = (item: PostedJob) => (
    <span className={`inline-flex items-center px-2.5 py-1 rounded-md text-xs font-bold border whitespace-nowrap ${getStatusBadgeClasses(statusText(item))}`}>{statusText(item)}</span>
  );

  return (
    <div className="space-y-6 relative w-full">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold font-heading text-foreground">Post Job</h1>
          <p className="text-muted-foreground mt-1">Post jobs for your companies and see who applied.</p>
        </div>
        <button
          type="button"
          onClick={handleAddJob}
          className="min-h-9 py-1.5 px-4 text-sm flex items-center justify-center gap-2 bg-primary text-white font-bold rounded-xl shadow-sm hover:bg-primary/90 transition-colors shrink-0 whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          Add Job
        </button>
      </div>

      <HelperGroup>
        <AdminBriefingCard
          title="Summary of job postings"
          subtitle="Check open jobs, skills in demand and jobs with no applicants."
          scope="SuperAdmin Job Postings"
          summaryData={{
            totalJobs: data.length,
            openJobs: data.filter((j) => statusText(j) === "Active").length,
            companiesHiring: [...new Set(data.map((j) => j.company))],
            topSkills: [...new Set(data.map((j) => j.primarySkill))].slice(0, 8),
          }}
          buttonLabel="Get Summary"
        />
      </HelperGroup>

      {/* Filters */}
      <div className="bg-white p-4 rounded-2xl shadow-sm border border-border/50 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
          <div className="space-y-1">
            <label htmlFor="pj-search" className="text-[11px] font-bold text-muted-foreground ml-1">Search</label>
            <div className="relative">
              <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                id="pj-search"
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Job code, title or skill"
                className="w-full h-[42px] pl-9 pr-3 bg-secondary/30 border border-border/60 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
              />
            </div>
          </div>
          <div className="space-y-1">
            <span className="text-[11px] font-bold text-muted-foreground ml-1">Company</span>
            <SearchableSelect options={[{ label: "All Companies", value: "" }, ...choicesFrom(jobs.map((j) => j.company))]} value={filterCompany} onChange={setFilterCompany} placeholder="All Companies" className="w-full h-[42px]" />
          </div>
          <div className="space-y-1">
            <span className="text-[11px] font-bold text-muted-foreground ml-1">Posted By</span>
            <SearchableSelect options={[{ label: "Anyone", value: "" }, ...choicesFrom(jobs.map((j) => j.postedBy))]} value={filterRecruiter} onChange={setFilterRecruiter} placeholder="Anyone" className="w-full h-[42px]" />
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div role="tablist" aria-label="Job status" className="flex flex-wrap gap-2">
            {statusTabs.map((t) => (
              <button
                key={t}
                type="button"
                role="tab"
                aria-selected={tab === t}
                onClick={() => setTab(t)}
                className={`min-h-9 py-1.5 px-4 text-sm rounded-xl font-semibold border transition-colors ${tab === t ? "bg-primary text-white border-primary" : "bg-white text-foreground border-border hover:bg-secondary/60"}`}
              >
                {t}
                <span className={`ml-1.5 text-xs ${tab === t ? "text-white/80" : "text-muted-foreground"}`}>{t === "All" ? filtered.length : filtered.filter((j) => statusText(j) === t).length}</span>
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2">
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
              title="Reload"
              aria-label="Reload"
              className="w-9 h-9 flex items-center justify-center bg-secondary text-secondary-foreground rounded-xl hover:bg-black/5 transition-colors"
            >
              <RotateCw className={loading ? "w-4 h-4 animate-spin" : "w-4 h-4"} />
            </button>
          </div>
        </div>
      </div>

      <p role="status" className={savedMessage ? "text-sm font-medium text-emerald-700" : "sr-only"}>{savedMessage}</p>

      {/* Main Grid */}
      <div className="bg-white rounded-2xl border border-border/50 shadow-sm">
        {loading && jobs.length === 0 ? (
          <div className="px-6 py-12 flex items-center justify-center gap-2 text-muted-foreground">
            <Loader2 className="w-5 h-5 animate-spin text-primary" />
            <span>Loading jobs...</span>
          </div>
        ) : error ? (
          <p role="alert" className="px-6 py-8 text-center text-red-600">{error}</p>
        ) : data.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="font-semibold text-foreground">No jobs here</p>
            <p className="text-sm text-muted-foreground mt-1">{hasFilters || tab !== "All" ? "Try another tab or clear the filters." : "Use Add Job to post the first one."}</p>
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
            <ul aria-label="Jobs" className="lg:hidden divide-y divide-border/50">
              {data.map((item) => (
                <li key={item.id} className="p-4 space-y-2">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-bold text-foreground">{item.jobTitle}</p>
                      <p className="text-xs text-muted-foreground">{item.jobCode} • {item.company}</p>
                    </div>
                    {statusChip(item)}
                  </div>
                  <p className="text-xs text-muted-foreground">{item.primarySkill} • {item.jobType}</p>
                  <div className="flex items-center justify-end gap-2 pt-1">
                    {candidatesButton(item)}
                    <MoreMenu small up={false} items={moreItems(item)} />
                  </div>
                </li>
              ))}
            </ul>
            <table className="hidden lg:table w-full text-sm text-left">
              <thead className="text-xs text-muted-foreground bg-secondary/50 border-b border-border/50">
                <tr>
                  <th className="px-5 py-4 font-bold">Job</th>
                  <th className="px-5 py-4 font-bold">Company</th>
                  <th className="px-5 py-4 font-bold">Primary Skill</th>
                  <th className="px-5 py-4 font-bold">Status</th>
                  <th className="px-5 py-4 font-bold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {data.map((item) => (
                  <tr key={item.id} className="hover:bg-primary/5 transition-colors">
                    <td className="px-5 py-4">
                      <p className="font-bold text-foreground">{item.jobTitle}</p>
                      <p className="text-xs text-muted-foreground">{item.jobCode} • {item.jobType}</p>
                    </td>
                    <td className="px-5 py-4 text-foreground">{item.company}</td>
                    <td className="px-5 py-4 text-foreground">{item.primarySkill}</td>
                    <td className="px-5 py-4">{statusChip(item)}</td>
                    <td className="px-5 py-4">
                      <div className="flex items-center justify-end gap-2">
                        {candidatesButton(item)}
                        <MoreMenu small up={false} items={moreItems(item)} />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
      </div>

      {/* View Details Modal */}
      <AnimatePresence>
        {showViewModal && selectedJob && (
          <>
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 m-0! bg-black/60 backdrop-blur-sm z-[100]"
              onClick={() => setShowViewModal(false)}
            />
            <motion.div 
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "tween", duration: 0.25 }}
              className="side-panel fixed right-0 top-0 bottom-0 w-full sm:w-[720px] bg-white shadow-2xl z-[101] border-l border-border/50 flex flex-col overflow-y-auto"
            >
              <div className="flex items-center justify-between p-6 border-b border-border/50 shrink-0">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-primary/10 rounded-lg">
                    <Briefcase className="w-5 h-5 text-primary" />
                  </div>
                  <div>
                    <h3 className="text-xl font-bold font-heading text-foreground">Job Details</h3>
                    <p className="text-sm font-bold text-foreground mt-0.5">{selectedJob.jobCode} - {selectedJob.jobTitle}</p>
                  </div>
                </div>
                <button 
                  onClick={() => setShowViewModal(false)}
                  className="p-2 rounded-xl hover:bg-secondary text-muted-foreground transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              
              <div className="p-6 overflow-y-auto flex-1 bg-secondary/10">
                <div className="bg-white rounded-xl border border-border/50 shadow-sm overflow-hidden p-6">
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-6">
                    <div>
                      <p className="text-muted-foreground text-xs font-bold mb-1">Job Code</p>
                      <p className="font-bold text-foreground">{selectedJob.jobCode}</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground text-xs font-bold mb-1">Job Title</p>
                      <p className="font-semibold text-foreground">{selectedJob.jobTitle}</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground text-xs font-bold mb-1">Job Type</p>
                      <p className="font-semibold text-foreground">{selectedJob.jobType}</p>
                    </div>
                    
                    <div>
                      <p className="text-muted-foreground text-xs font-bold mb-1">Primary Skill</p>
                      <p className="font-semibold text-foreground">{selectedJob.primarySkill}</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground text-xs font-bold mb-1">Experience Required</p>
                      <p className="font-semibold text-foreground">{experienceText(selectedJob)}</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground text-xs font-bold mb-1">Pay</p>
                      <p className="font-semibold text-foreground">{payText(selectedJob)}</p>
                    </div>

                    <div>
                      <p className="text-muted-foreground text-xs font-bold mb-1">Posting Start Date</p>
                      <p className="font-semibold text-foreground">{selectedJob.postingStDate}</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground text-xs font-bold mb-1">Posting End Date</p>
                      <p className="font-semibold text-foreground">{selectedJob.postingEndDate}</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground text-xs font-bold mb-1">Status</p>
                      <span className={`inline-flex items-center px-2.5 py-1 rounded-md text-xs font-bold border ${getStatusBadgeClasses(statusText(selectedJob))}`}>
                        {statusText(selectedJob)}
                      </span>
                    </div>

                    {[
                      ["Company", selectedJob.company],
                      ["Location", locationText(selectedJob)],
                      ["Posted By", selectedJob.postedBy || "-"],
                    ].map(([label, value]) => (
                      <div key={label}>
                        <p className="text-muted-foreground text-xs font-bold mb-1">{label}</p>
                        <p className="font-semibold text-foreground">{value}</p>
                      </div>
                    ))}
                    {[
                      ["Skills", selectedJob.skills.join(", ")],
                      ["Job Description", selectedJob.description],
                      ["Client Inputs", selectedJob.internal.clientInputs],
                    ].filter(([, value]) => value).map(([label, value]) => (
                      <div key={label} className="sm:col-span-2 md:col-span-3">
                        <p className="text-muted-foreground text-xs font-bold mb-1">{label}</p>
                        <p className="text-sm text-foreground leading-relaxed whitespace-pre-line break-words">{value}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {applicantsJob && (
        <ApplicantsPanel key={`${applicantsJob.id}-${openings}`} job={applicantsJob} open={applicantsOpen} onOpenChange={setApplicantsOpen} />
      )}

      {/* Add/Edit Job Modal */}
      <AnimatePresence>
        {showJobModal && (
          <JobFormModal
            job={editingJob}
            suggestedCode={nextJobCode(jobs)}
            onClose={() => setShowJobModal(false)}
            onSaved={(message) => {
              setShowJobModal(false);
              setSavedMessage(message);
              reload();
              counts.reload();
            }}
          />
        )}
      </AnimatePresence>

      {/* Add Vendors Modal */}
      <AnimatePresence>
        {showVendorModal && vendorJob && (
          <>
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 m-0! bg-black/60 backdrop-blur-sm z-[100]"
              onClick={() => setShowVendorModal(false)}
            />
            <motion.div 
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "tween", duration: 0.25 }}
              className="side-panel fixed right-0 top-0 bottom-0 w-full sm:w-[720px] bg-white shadow-2xl z-[101] border-l border-border/50 flex flex-col overflow-y-auto"
            >
              <div className="flex items-center justify-between p-6 border-b border-border/50 shrink-0">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-primary/10 rounded-lg">
                    <Users className="w-5 h-5 text-primary" />
                  </div>
                  <div>
                    <h3 className="text-xl font-bold font-heading text-foreground">Add Vendors</h3>
                    <p className="text-sm text-muted-foreground mt-0.5">
                      <span className="font-bold text-foreground">{vendorJob.jobCode}</span> - {vendorJob.jobTitle}
                    </p>
                  </div>
                </div>
                <button 
                  onClick={() => setShowVendorModal(false)}
                  className="p-2 rounded-xl hover:bg-secondary text-muted-foreground transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              
              <div className="p-6 overflow-y-auto flex-1 space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-end gap-3">
                  <div className="relative mt-2 flex-1">
                    <div className="absolute -top-2 left-3 bg-white px-1 text-[10px] font-bold text-muted-foreground z-10">Select Vendor</div>
                    <SearchableSelect 
                      options={allVendors.filter(v => !addedVendors.find(a => a.id === v.id)).map(v => ({ label: v.name, value: v.id }))} 
                      value="" 
                      onChange={(val) => {
                        const vendor = allVendors.find(v => v.id === val);
                        if (vendor) setAddedVendors(prev => [...prev, vendor]);
                      }} 
                      placeholder="Select Vendor..." 
                      className="w-full h-11" 
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => setAiVendorOpen(true)}
                    className="min-h-7 py-1 px-3 text-xs inline-flex items-center justify-center gap-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-brand-strong font-bold shrink-0"
                  >
                    <Sparkles className="w-4 h-4" />
                    Match Vendors
                  </button>
                </div>

                {vendorError && <p role="alert" className="text-xs font-semibold text-rose-600 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2">{vendorError}</p>}
                <div className="border border-border/50 rounded-xl overflow-x-auto bg-white">
                  <table className="w-full text-sm text-left">
                    <thead className="text-xs text-muted-foreground bg-secondary/50 border-b border-border/50">
                      <tr>
                        <th className="px-6 py-4 font-bold">Vendor Name</th>
                        <th className="px-6 py-4 font-bold">Email ID</th>
                        <th className="px-6 py-4 font-bold">Mobile Number</th>
                        <th className="px-6 py-4 font-bold text-center"><span className="sr-only">Remove</span></th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/50">
                      {addedVendors.map((vendor) => (
                        <tr key={vendor.id} className="hover:bg-primary/5 transition-colors">
                          <td className="px-6 py-4 font-bold text-foreground">{vendor.name}</td>
                          <td className="px-6 py-4 text-muted-foreground">{vendor.email}</td>
                          <td className="px-6 py-4 text-muted-foreground group/phone whitespace-nowrap cursor-pointer" onClick={() => handleCopyPhone(vendor.id, vendor.phone)}>
                            <div className="flex items-center gap-2">
                              <span className="group-hover/phone:text-primary transition-colors">{vendor.phone}</span>
                              <button 
                                onClick={(e) => { e.stopPropagation(); handleCopyPhone(vendor.id, vendor.phone); }}
                                className="p-1.5 rounded-lg text-muted-foreground opacity-0 group-hover/phone:opacity-100 hover:bg-secondary hover:text-foreground transition-all focus:opacity-100"
                                title="Copy Mobile Number"
                              >
                                {copiedPhoneId === vendor.id ? <Check className="w-3.5 h-3.5 text-green-500" /> : <Copy className="w-3.5 h-3.5" />}
                              </button>
                            </div>
                          </td>
                          <td className="px-6 py-4 text-center">
                            <button 
                              onClick={() => setAddedVendors(prev => prev.filter(v => v.id !== vendor.id))}
                              className="p-1.5 rounded-lg text-red-500 hover:bg-red-50 transition-colors mx-auto block"
                              title="Remove Vendor"
                              aria-label={`Remove ${vendor.name}`}
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </td>
                        </tr>
                      ))}
                      {addedVendors.length === 0 && (
                        <tr>
                          <td colSpan={4} className="px-6 py-12 text-center">
                            <div className="flex flex-col items-center justify-center text-muted-foreground">
                              <div className="p-3 bg-secondary rounded-full mb-3">
                                <Users className="w-6 h-6 text-muted-foreground" />
                              </div>
                              <p className="font-bold text-foreground">No vendors added</p>
                              <p className="text-sm mt-1 max-w-[250px] mx-auto">Pick a vendor above to share this job with them.</p>
                            </div>
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="p-6 border-t border-border/50 flex justify-end gap-3 bg-white shrink-0 rounded-b-2xl shadow-[0_-4px_10px_rgba(0,0,0,0.02)]">
                <button
                  type="button"
                  onClick={() => setShowVendorModal(false)}
                  className="min-h-9 py-1.5 px-4 rounded-xl text-sm font-bold text-muted-foreground hover:bg-secondary hover:text-foreground transition-colors"
                >
                  Cancel
                </button>
                <button 
                  type="button"
                  disabled={savingVendors}
                  onClick={() => void handleSaveVendors()}
                  className="min-h-9 py-1.5 px-4 text-sm rounded-xl font-bold bg-primary text-white hover:bg-primary/90 transition-colors shadow-sm shadow-primary/20 active:scale-95 disabled:opacity-60"
                >
                  {savingVendors ? "Saving..." : "Save Vendors"}
                </button>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Escalations Modal */}
      <AnimatePresence>
        {showEscalationModal && escalationJob && (
          <>
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 m-0! bg-black/60 backdrop-blur-sm z-[100]"
              onClick={() => setShowEscalationModal(false)}
            />
            <motion.div
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "tween", duration: 0.25 }}
              className="side-panel fixed right-0 top-0 bottom-0 w-full sm:w-[720px] bg-white shadow-2xl z-[101] border-l border-border/50 flex flex-col overflow-y-auto"
            >
              <div className="flex items-center justify-between p-6 border-b border-border/50 shrink-0">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="p-2 bg-red-100 rounded-lg">
                    <AlertCircle className="w-5 h-5 text-red-600" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-xl font-bold font-heading text-foreground">Escalations</h3>
                    <p className="text-sm text-muted-foreground mt-0.5 truncate">
                      <span className="font-bold text-foreground">{escalationJob.jobCode}</span> - {escalationJob.jobTitle} • {escalationJob.company}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  aria-label="Close"
                  onClick={() => setShowEscalationModal(false)}
                  className="w-9 h-9 inline-flex items-center justify-center rounded-xl hover:bg-secondary text-muted-foreground transition-colors shrink-0"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-6 overflow-y-auto space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-foreground">{escalations.length} {escalations.length === 1 ? "escalation" : "escalations"}</p>
                  <div className="flex items-center gap-2">
                    <button type="button" onClick={() => void loadJobEscalations(escalationJob)} className="w-9 h-9 inline-flex items-center justify-center text-primary hover:bg-primary/10 rounded-xl transition-colors" title="Reload" aria-label="Reload escalations">
                      <RotateCw className={escalationsLoading ? "w-4 h-4 animate-spin" : "w-4 h-4"} />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingEscId(null);
                        setNewEscalationStatus("Open");
                        setNewEscalationComments("");
                        setEscError("");
                        setShowAddEscalationForm(true);
                      }}
                      className="min-h-9 py-1.5 px-4 text-sm inline-flex items-center gap-2 font-bold text-primary bg-white border border-primary/20 hover:bg-primary/5 rounded-xl transition-colors"
                    >
                      <Plus className="w-4 h-4" /> Add Escalation
                    </button>
                  </div>
                </div>
                {escError && <p role="alert" className="text-xs font-semibold text-rose-600 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2">{escError}</p>}
                {showAddEscalationForm && (
                  <motion.div 
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    exit={{ opacity: 0, height: 0 }}
                    className="bg-white border border-border/50 rounded-xl p-6 shadow-sm overflow-hidden"
                  >
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      <div className="relative mt-2">
                        <div className="absolute -top-2 left-3 bg-white px-1 text-[10px] font-bold text-muted-foreground z-10">Status *</div>
                        <SearchableSelect options={[{label: "Open", value: "Open"}, {label: "In Progress", value: "In Progress"}, {label: "Resolved", value: "Resolved"}]} value={newEscalationStatus} onChange={(val) => setNewEscalationStatus(val)} placeholder="Status *" className="w-full h-11" />
                      </div>
                      
                      <div className="relative mt-2">
                        <label htmlFor="pj-esc-date" className="absolute -top-2 left-3 bg-white px-1 text-[10px] font-bold text-muted-foreground z-10">Next Follow-Up Date</label>
                        <div className="flex items-center h-11 border border-border/50 rounded-xl px-4 focus-within:border-primary/50 focus-within:ring-1 focus-within:ring-primary/50 bg-white">
                          <input id="pj-esc-date" type="date" value={newEscalationDate} onChange={(e) => setNewEscalationDate(e.target.value)} className="w-full bg-transparent outline-none text-sm font-medium text-foreground" />
                          <Calendar className="w-4 h-4 text-muted-foreground shrink-0" />
                        </div>
                      </div>
                    </div>

                    <div className="relative mt-6">
                      <label htmlFor="pj-esc-comments" className="absolute -top-2 left-3 bg-white px-1 text-[10px] font-bold text-muted-foreground z-10">Comments</label>
                      <textarea id="pj-esc-comments" value={newEscalationComments} onChange={(e) => setNewEscalationComments(e.target.value)} placeholder="Comments" rows={3} className="w-full px-4 py-3 border border-border/50 rounded-xl resize-none focus:outline-none focus:ring-2 focus:ring-primary/20 transition-all text-sm font-medium placeholder:font-normal bg-white"></textarea>
                    </div>

                    <div className="flex justify-end gap-3 mt-6">
                      <button
                        type="button"
                        onClick={() => { setShowAddEscalationForm(false); setEditingEscId(null); }}
                        className="min-h-9 py-1.5 px-4 text-sm rounded-xl font-bold bg-white text-muted-foreground border border-border/50 hover:bg-secondary hover:text-foreground transition-colors"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => void saveEscalation()}
                        className="min-h-9 py-1.5 px-4 text-sm rounded-xl font-bold bg-primary text-white hover:bg-primary/90 transition-colors shadow-sm shadow-primary/20 disabled:opacity-50"
                        disabled={!newEscalationComments.trim() || savingEsc}
                      >
                        {savingEsc ? "Saving..." : editingEscId ? "Save Changes" : "Save Escalation"}
                      </button>
                    </div>
                  </motion.div>
                )}

                {escalationsLoading && escalations.length === 0 ? (
                  <p className="py-8 text-center text-muted-foreground">
                    <Loader2 className="w-5 h-5 animate-spin inline mr-2 text-primary" /> Loading escalations...
                  </p>
                ) : escalations.length === 0 ? (
                  <div className="py-10 text-center">
                    <AlertCircle className="w-6 h-6 text-muted-foreground/50 mx-auto mb-2" />
                    <p className="font-bold text-foreground">No escalations yet</p>
                    <p className="text-sm text-muted-foreground mt-1">Use Add Escalation if something about this job needs attention.</p>
                  </div>
                ) : (
                  <ul aria-label="Escalations" className="space-y-3">
                    {escalations.map((esc) => (
                      <li key={esc.id} className="bg-white border border-border/50 rounded-xl p-4 space-y-2">
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className={esc.status === "Resolved" ? "inline-flex items-center px-2 py-1 rounded-md text-xs font-bold border bg-emerald-50 text-emerald-700 border-emerald-200" : esc.status === "In Progress" ? "inline-flex items-center px-2 py-1 rounded-md text-xs font-bold border bg-amber-50 text-amber-700 border-amber-200" : "inline-flex items-center px-2 py-1 rounded-md text-xs font-bold border bg-red-50 text-red-700 border-red-200"}>
                              {esc.status}
                            </span>
                            <span className="text-xs text-muted-foreground inline-flex items-center gap-1"><Calendar className="w-3.5 h-3.5" /> Follow up on {esc.followUpDt}</span>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingEscId(esc.id);
                                setNewEscalationStatus(esc.status);
                                setNewEscalationDate(esc.followUpDt);
                                setNewEscalationComments(esc.comments);
                                setEscError("");
                                setShowAddEscalationForm(true);
                              }}
                              className="w-7 h-7 inline-flex items-center justify-center rounded-lg text-primary hover:bg-primary/10 transition-colors"
                              title="Edit Escalation"
                              aria-label="Edit escalation"
                            >
                              <Edit className="w-4 h-4" />
                            </button>
                            <ConfirmDeleteButton small label="this escalation" onConfirm={() => void deleteEscalation(esc.id)} />
                          </div>
                        </div>
                        <p className="text-sm text-foreground whitespace-pre-line break-words">{esc.comments}</p>
                        <p className="text-xs text-muted-foreground">Raised by {esc.escalatedBy} on {esc.escalatedDt}</p>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      <AdminTaxonomyPanel
        open={aiVendorOpen}
        onOpenChange={setAiVendorOpen}
        title="Vendor suggestions"
        mode="vendor_match"
        contextLabel={vendorJob ? `${vendorJob.jobTitle} (${vendorJob.primarySkill}) — ${vendorJob.company}` : ""}
        existingItems={addedVendors.map((v) => v.name)}
        acceptLabel="Assign Available"
        onAcceptItem={(item) => {
          const match = allVendors.find((v) =>
            !addedVendors.some((a) => a.id === v.id) &&
            (v.name.toLowerCase().includes(item.title.toLowerCase()) || v.companyId === vendorJob?.companyId)
          ) ?? allVendors.find((v) => !addedVendors.some((a) => a.id === v.id));
          if (match) setAddedVendors((prev) => [...prev, match]);
        }}
      />
    </div>
  );
}

