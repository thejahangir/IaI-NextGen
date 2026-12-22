import { useState, useRef, useEffect } from "react";
import { createPortal } from "react-dom";
import { motion, AnimatePresence } from "motion/react";
import { Search, RotateCcw, Plus, RotateCw, Edit, ListChecks, Users, AlertCircle, Briefcase, User, Eye, X, Calendar, MoreVertical, Trash2, Copy, Check, Sparkles, Loader2, Send } from "lucide-react";
import { useNavigate } from "react-router-dom";
import ApplicantsPanel from "../../components/ApplicantsPanel";
import JobFormModal from "../../components/JobFormModal";
import { SearchableSelect } from "../../components/SearchableSelect";
import { AdminBriefingCard, AdminTaxonomyPanel } from "../../components/SuperAdminAIComponents";
import { AgencyBriefPanel, RoundPlanPanel } from "../../components/HiringTeamAITools";
import { useApplicantCounts } from "../../lib/applications";
import { experienceText, locationText, payText, statusText, usePostedJobs, type PostedJob } from "../../lib/jobs";
import { appendAuditHistory, fetchEscalationsList, fetchLookupOptions, shareJob, updateEscalationInDb } from "../../lib/portalData";
import { useAuth } from "../../lib/auth";
import { supabase, toLocalDateString } from "../../../lib/supabase";
import { getStatusBadgeClasses } from "../../../lib/utils";

/** The code after the highest one in use, such as JC-1009. */
const nextJobCode = (jobs: PostedJob[]) =>
  `JC-${Math.max(1000, ...jobs.map((j) => Number(/^JC-(\d{1,9})$/.exec(j.jobCode)?.[1] ?? 0))) + 1}`;

/** Dropdown choices from the jobs themselves, without repeats. */
const choicesFrom = (names: string[]) => [...new Set(names.filter(Boolean))].sort().map((name) => ({ label: name, value: name }));

function JobActionMenu({ item, onView, onEdit, onAddVendor, onEscalation, onInterviewProcess, onSuggestRounds, onBrief }: { item: any, onView: (item: any) => void, onEdit: (item: any) => void, onAddVendor: (item: any) => void, onEscalation: (item: any) => void, onInterviewProcess: (item: any) => void, onSuggestRounds: (item: any) => void, onBrief: (item: any) => void }) {
  const [isOpen, setIsOpen] = useState(false);
  const [dropdownStyle, setDropdownStyle] = useState<React.CSSProperties>({});
  const buttonRef = useRef<HTMLButtonElement>(null);

  const toggleMenu = () => {
    if (!isOpen && buttonRef.current) {
      const rect = buttonRef.current.getBoundingClientRect();
      setDropdownStyle({
        top: rect.bottom + window.scrollY + 4,
        right: window.innerWidth - rect.right - window.scrollX,
      });
    }
    setIsOpen(!isOpen);
  };

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      const dropdownMenu = document.getElementById(`action-menu-${item.id}`);
      if (dropdownMenu && dropdownMenu.contains(e.target as Node)) return;
      if (buttonRef.current && !buttonRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    
    const handleScroll = (e: Event) => {
      const dropdownMenu = document.getElementById(`action-menu-${item.id}`);
      if (dropdownMenu && dropdownMenu.contains(e.target as Node)) return;
      setIsOpen(false);
    };

    if (isOpen) {
      document.addEventListener("mousedown", handleClickOutside);
      window.addEventListener("scroll", handleScroll, true);
      window.addEventListener("resize", handleScroll);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      window.removeEventListener("scroll", handleScroll, true);
      window.removeEventListener("resize", handleScroll);
    };
  }, [isOpen, item.id]);

  return (
    <>
      <button 
        ref={buttonRef}
        onClick={toggleMenu}
        className="p-2 text-muted-foreground hover:bg-secondary hover:text-foreground rounded-lg transition-colors"
      >
        <MoreVertical className="w-5 h-5" />
      </button>
      
      {isOpen && typeof document !== 'undefined' && createPortal(
        <AnimatePresence>
          <motion.div
            id={`action-menu-${item.id}`}
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            transition={{ duration: 0.1 }}
            style={{ ...dropdownStyle, position: 'absolute', zIndex: 1000, transformOrigin: 'top right' }}
            className="w-56 bg-white border border-border/50 rounded-xl shadow-2xl py-1 flex flex-col"
          >
            <button onClick={() => { setIsOpen(false); onView(item); }} className="w-full flex items-center gap-3 px-4 py-2.5 text-sm font-medium text-foreground hover:bg-secondary/80 transition-colors">
              <Eye className="w-4 h-4 text-primary" /> View Job
            </button>
            <button onClick={() => { setIsOpen(false); onEdit(item); }} className="w-full flex items-center gap-3 px-4 py-2.5 text-sm font-medium text-foreground hover:bg-secondary/80 transition-colors">
              <Edit className="w-4 h-4 text-primary" /> Edit Job
            </button>
            <button onClick={() => { setIsOpen(false); onInterviewProcess(item); }} className="w-full flex items-center gap-3 px-4 py-2.5 text-sm font-medium text-foreground hover:bg-secondary/80 transition-colors">
              <ListChecks className="w-4 h-4 text-primary" /> Interview Process
            </button>
            <button onClick={() => { setIsOpen(false); onSuggestRounds(item); }} className="w-full flex items-center gap-3 px-4 py-2.5 text-sm font-medium text-foreground hover:bg-secondary/80 transition-colors">
              <Sparkles className="w-4 h-4 text-primary" /> Suggest Interview Rounds
            </button>
            <button onClick={() => { setIsOpen(false); onAddVendor(item); }} className="w-full flex items-center gap-3 px-4 py-2.5 text-sm font-medium text-foreground hover:bg-secondary/80 transition-colors">
              <Users className="w-4 h-4 text-primary" /> Add Vendors
            </button>
            <button onClick={() => { setIsOpen(false); onBrief(item); }} className="w-full flex items-center gap-3 px-4 py-2.5 text-sm font-medium text-foreground hover:bg-secondary/80 transition-colors">
              <Send className="w-4 h-4 text-primary" /> Brief for Agencies
            </button>
            <div className="h-px bg-border/50 my-1 mx-2" />
            <button onClick={() => { setIsOpen(false); onEscalation(item); }} className="w-full flex items-center gap-3 px-4 py-2.5 text-sm font-medium text-red-600 hover:bg-red-50 transition-colors">
              <AlertCircle className="w-4 h-4" /> Escalations
            </button>
          </motion.div>
        </AnimatePresence>,
        document.body
      )}
    </>
  );
}

export default function AnternRecruiterPostJob() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { jobs, loading, error, reload } = usePostedJobs();
  const counts = useApplicantCounts();
  const [filterCompany, setFilterCompany] = useState("");
  const [filterRecruiter, setFilterRecruiter] = useState("");
  // The filters in use. They change when Search is pressed.
  const [applied, setApplied] = useState({ company: "", recruiter: "" });
  const [savedMessage, setSavedMessage] = useState("");
  const data = jobs.filter((j) => (!applied.company || j.company === applied.company) && (!applied.recruiter || j.postedBy === applied.recruiter));
  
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

  // Add Vendors Modal states (live Supabase vendors + job_vendors)
  const [showVendorModal, setShowVendorModal] = useState(false);
  const [roundsFor, setRoundsFor] = useState<PostedJob | null>(null);
  const [briefFor, setBriefFor] = useState<PostedJob | null>(null);
  const [vendorJob, setVendorJob] = useState<any>(null);
  const [allVendors, setAllVendors] = useState<any[]>([]);
  const [addedVendors, setAddedVendors] = useState<any[]>([]);
  const [savingVendors, setSavingVendors] = useState(false);
  const [copiedPhoneId, setCopiedPhoneId] = useState<string | null>(null);
  const [aiVendorOpen, setAiVendorOpen] = useState(false);

  // Escalations Modal states (live Supabase client_escalations)
  const [showEscalationModal, setShowEscalationModal] = useState(false);
  const [escalationJob, setEscalationJob] = useState<any>(null);
  const [showAddEscalationForm, setShowAddEscalationForm] = useState(false);
  const [escalations, setEscalations] = useState<any[]>([]);
  const [newEscalationStatus, setNewEscalationStatus] = useState("Open");
  const [newEscalationFollowUp, setNewEscalationFollowUp] = useState(() => toLocalDateString(new Date()));
  const [newEscalationComments, setNewEscalationComments] = useState("");
  const [editingEscalationId, setEditingEscalationId] = useState<string | null>(null);
  const [savingEscalation, setSavingEscalation] = useState(false);

  useEffect(() => {
    fetchLookupOptions().then((lk) => setAllVendors(lk.vendors || []));
  }, []);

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

  const handleReset = () => {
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
    setAddedVendors([]);
    setShowVendorModal(true);
    if (supabase && job?.id) {
      const { data: jvRows } = await supabase
        .from("job_vendors")
        .select("vendor_id, vendors(id, name, email, phone)")
        .eq("job_id", job.id);
      setAddedVendors((jvRows || []).map((r: any) => r.vendors).filter(Boolean));
    }
  };

  const handleSaveVendors = async () => {
    if (!supabase || !vendorJob?.id) {
      setShowVendorModal(false);
      return;
    }
    setSavingVendors(true);
    try {
      if (!(await shareJob(vendorJob.id, addedVendors.map((v) => v.id)))) return;
      setSavedMessage(`Updated ${addedVendors.length} vendor(s) for ${vendorJob.jobCode}.`);
      setShowVendorModal(false);
    } finally {
      setSavingVendors(false);
    }
  };

  const loadJobEscalations = async (job: any) => {
    const list = await fetchEscalationsList();
    const filtered = list.filter(
      (e) =>
        (e.jobId && e.jobId === job?.id) ||
        (e.jobCode && e.jobCode === job?.jobCode) ||
        (e.title && job?.jobCode && e.title.includes(job.jobCode))
    );
    setEscalations(
      filtered.map((e) => ({
        id: e.id,
        jobCode: e.jobCode || job?.jobCode || "—",
        company: e.company || job?.company || "Client",
        followUpDt: e.followUpDate || "—",
        status: e.status === "Resolved" ? "Closed" : "Open",
        comments: e.comments,
        escalatedBy: e.escalatedBy || "Recruiter",
        escalatedDt: e.escalatedDate,
      }))
    );
  };

  const handleEscalation = async (job: any) => {
    setEscalationJob(job);
    setShowAddEscalationForm(false);
    setEditingEscalationId(null);
    setNewEscalationComments("");
    setNewEscalationStatus("Open");
    setNewEscalationFollowUp(toLocalDateString(new Date()));
    setShowEscalationModal(true);
    await loadJobEscalations(job);
  };

  const handleSaveJobEscalation = async () => {
    if (!newEscalationComments.trim() || !escalationJob) return;
    setSavingEscalation(true);
    try {
      if (editingEscalationId) {
        const label = newEscalationStatus === "Closed" ? "Resolved" : "Open";
        if (!(await updateEscalationInDb(editingEscalationId, label, newEscalationFollowUp || undefined, newEscalationComments.trim()))) return;
        await appendAuditHistory({
          entityType: "escalation",
          entityId: editingEscalationId,
          statusLabel: label,
          followUpDate: newEscalationFollowUp || null,
          notes: newEscalationComments.trim(),
          actorName: user?.name || "Antern Recruiter",
        });
      } else if (supabase) {
        const { data: ins, error } = await supabase
          .from("client_escalations")
          .insert({
            company_id: escalationJob.companyId,
            job_id: escalationJob.id,
            job_code: escalationJob.jobCode,
            title: `${escalationJob.jobCode} - ${escalationJob.jobTitle}`,
            description: newEscalationComments.trim(),
            severity: "high",
            status: newEscalationStatus === "Closed" ? "resolved" : "open",
            follow_up_date: newEscalationFollowUp || null,
          })
          .select("id")
          .single();
        if (error) return;
        if (ins?.id) {
          await appendAuditHistory({
            entityType: "escalation",
            entityId: ins.id,
            statusLabel: newEscalationStatus === "Closed" ? "Resolved" : "Open",
            followUpDate: newEscalationFollowUp || null,
            notes: newEscalationComments.trim(),
            actorName: user?.name || "Antern Recruiter",
          });
        }
      }
      setShowAddEscalationForm(false);
      setEditingEscalationId(null);
      setNewEscalationComments("");
      setNewEscalationStatus("Open");
      await loadJobEscalations(escalationJob);
    } finally {
      setSavingEscalation(false);
    }
  };

  const handleDeleteJobEscalation = async (escId: string) => {
    if (!supabase || !escalationJob) return;
    const { error } = await supabase.from("client_escalations").delete().eq("id", escId);
    if (error) return;
    await loadJobEscalations(escalationJob);
  };

  return (
    <div className="space-y-6 relative">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-3xl font-bold font-heading text-foreground tracking-tight">Post Job</h2>
          <p className="text-muted-foreground mt-1">Manage and post new job requirements for your companies.</p>
        </div>
        <button
          onClick={() => setAiVendorOpen(true)}
          className="min-h-9 py-1.5 px-4 text-sm inline-flex items-center gap-2 rounded-xl bg-purple-50 text-purple-700 hover:bg-purple-100 border border-purple-200 font-bold transition-colors shrink-0"
        >
          <Sparkles className="w-4 h-4" />
          Vendor Suggestions
        </button>
      </div>

      <AdminBriefingCard
        title="Summary of job demand"
        subtitle="A short summary of open jobs, applicants and what clients need"
        scope="antern_recruiter_post_job"
        summaryData={{
          totalJobs: jobs.length,
          openJobs: jobs.filter((j) => statusText(j) === "Active" || statusText(j) === "Open").length,
          companiesCount: Array.from(new Set(jobs.map((j) => j.company))).length,
          registeredVendors: allVendors.length,
          sampleJobs: jobs.slice(0, 15).map((j) => ({
            code: j.jobCode,
            title: j.jobTitle,
            company: j.company,
            skill: j.primarySkill,
            status: statusText(j),
          })),
        }}
      />

      {/* Filter Panel */}
      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="relative bg-white rounded-2xl shadow-sm border border-border/50 hover:shadow-lg hover:border-primary/20 transition-all duration-300"
      >
        <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-primary/10 via-primary/40 to-primary/10 opacity-0 group-hover:opacity-100 transition-opacity duration-500 rounded-t-2xl" />
        
        <div className="p-4 flex flex-col md:flex-row items-center gap-4">
          <div className="flex flex-wrap items-center gap-4 flex-1 w-full">
            <SearchableSelect
              options={choicesFrom(jobs.map((j) => j.company))}
              value={filterCompany}
              onChange={setFilterCompany}
              placeholder="Select Company"
              icon={<Briefcase className="w-4 h-4 text-muted-foreground" />}
              className="w-full sm:w-[220px] h-[42px]"
            />
            <SearchableSelect
              options={choicesFrom(jobs.map((j) => j.postedBy))}
              value={filterRecruiter}
              onChange={setFilterRecruiter}
              placeholder="Select Recruiter"
              icon={<User className="w-4 h-4 text-muted-foreground" />}
              className="w-full sm:w-[220px] h-[42px]"
            />

            <div className="flex items-center gap-2 w-full sm:w-auto">
              <button 
                onClick={handleSearch}
                className="min-h-9 py-1.5 px-4 text-sm flex items-center justify-center gap-2 bg-primary text-white font-bold rounded-xl shadow-sm hover:bg-primary/90 transition-all active:scale-95 flex-1 sm:flex-none"
              >
                <Search className="w-4 h-4" />
                Search
              </button>
              <button 
                onClick={handleReset}
                className="flex items-center justify-center gap-2 h-[42px] px-4 bg-secondary text-secondary-foreground text-sm font-bold rounded-xl shadow-sm hover:bg-secondary/80 transition-all active:scale-95 shrink-0"
              >
                <RotateCcw className="w-4 h-4" />
                Reset
              </button>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0 w-full md:w-auto justify-end border-t md:border-t-0 md:border-l border-border/50 pt-4 md:pt-0 md:pl-4">
            <button 
              onClick={handleReload}
              title="Reload Data"
              className="w-9 h-9 flex items-center justify-center bg-secondary text-secondary-foreground rounded-xl hover:bg-black/5 transition-all"
            >
              <RotateCw className={loading ? "w-5 h-5 animate-spin" : "w-5 h-5"} />
            </button>
            <button 
              onClick={handleAddJob}
              className="min-h-9 py-1.5 px-4 text-sm flex items-center justify-center gap-2 bg-primary text-white font-bold rounded-xl shadow-sm hover:bg-primary/90 transition-all active:scale-95"
            >
              <Plus className="w-4 h-4" />
              Add Job
            </button>
          </div>
        </div>
      </motion.div>

      <p role="status" className={savedMessage ? "text-sm font-medium text-emerald-700" : "sr-only"}>{savedMessage}</p>

      {/* Main Grid */}
      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.1 }}
        className="bg-white rounded-2xl border border-border/50 shadow-sm overflow-hidden"
      >
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left whitespace-nowrap">
            <thead className="text-xs text-muted-foreground uppercase bg-secondary/50 border-b border-border/50">
              <tr>
                <th className="px-6 py-4 font-bold">Job Code</th>
                <th className="px-6 py-4 font-bold">Job Title</th>
                <th className="px-6 py-4 font-bold">Company</th>
                <th className="px-6 py-4 font-bold">Job Type</th>
                <th className="px-6 py-4 font-bold">Primary Skill</th>
                <th className="px-6 py-4 font-bold">Applicants</th>
                <th className="px-6 py-4 font-bold">Status</th>
                <th className="px-6 py-4 font-bold text-center">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/50">
              {data.map((item) => (
                <tr key={item.id} className="hover:bg-primary/5 transition-colors group">
                  <td className="px-6 py-4 font-bold text-foreground">{item.jobCode}</td>
                  <td className="px-6 py-4 font-medium text-foreground">{item.jobTitle}</td>
                  <td className="px-6 py-4 text-foreground">{item.company}</td>
                  <td className="px-6 py-4 text-muted-foreground">{item.jobType}</td>
                  <td className="px-6 py-4 text-foreground font-medium">{item.primarySkill}</td>
                  <td className="px-6 py-4">
                    <button
                      type="button"
                      aria-haspopup="dialog"
                      aria-label={`View applicants for ${item.jobTitle}, ${item.jobCode}`}
                      onClick={() => {
                        setApplicantsJob(item);
                        setOpenings((n) => n + 1);
                        setApplicantsOpen(true);
                      }}
                      className="min-h-7 py-1 px-3 text-xs inline-flex items-center gap-1.5 font-bold text-primary bg-primary/5 hover:bg-primary/10 rounded-lg transition-colors outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                    >
                      <Users className="w-4 h-4" aria-hidden="true" />
                      {counts.error ? "View" : counts.items.find((c) => c.jobId === item.id)?.count ?? (counts.loading ? "..." : 0)}
                    </button>
                  </td>
                  <td className="px-6 py-4">
                    <span className={`inline-flex items-center px-2.5 py-1 rounded-md text-xs font-bold border ${getStatusBadgeClasses(statusText(item))}`}>
                      {statusText(item)}
                    </span>
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex items-center justify-center gap-2">
                      <JobActionMenu 
                        item={item} 
                        onView={(job) => { setSelectedJob(job); setShowViewModal(true); }} 
                        onEdit={(job) => handleEditJob(job)}
                        onAddVendor={(job) => handleAddVendor(job)}
                        onEscalation={(job) => handleEscalation(job)}
                        onInterviewProcess={() => { navigate("/dashboard/antern-recruiter/interview-process"); }}
                        onSuggestRounds={(job) => setRoundsFor(job)}
                        onBrief={(job) => setBriefFor(job)}
                      />
                    </div>
                  </td>
                </tr>
              ))}
              {(data.length === 0 || error) && (
                <tr>
                  <td colSpan={8} className="px-6 py-8 text-center text-muted-foreground whitespace-normal">
                    {loading ? "Loading jobs..." : error ? <span role="alert" className="text-red-600">{error}</span> : "No jobs found."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </motion.div>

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
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-full max-w-3xl bg-white rounded-2xl shadow-2xl z-[101] border border-border/50 flex flex-col max-h-[90vh]"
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
                      <p className="text-muted-foreground text-xs font-bold mb-1 uppercase tracking-wider">Job Code</p>
                      <p className="font-bold text-foreground">{selectedJob.jobCode}</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground text-xs font-bold mb-1 uppercase tracking-wider">Job Title</p>
                      <p className="font-semibold text-foreground">{selectedJob.jobTitle}</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground text-xs font-bold mb-1 uppercase tracking-wider">Job Type</p>
                      <p className="font-semibold text-foreground">{selectedJob.jobType}</p>
                    </div>
                    
                    <div>
                      <p className="text-muted-foreground text-xs font-bold mb-1 uppercase tracking-wider">Primary Skill</p>
                      <p className="font-semibold text-foreground">{selectedJob.primarySkill}</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground text-xs font-bold mb-1 uppercase tracking-wider">Experience Required</p>
                      <p className="font-semibold text-foreground">{experienceText(selectedJob)}</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground text-xs font-bold mb-1 uppercase tracking-wider">Pay</p>
                      <p className="font-semibold text-foreground">{payText(selectedJob)}</p>
                    </div>

                    <div>
                      <p className="text-muted-foreground text-xs font-bold mb-1 uppercase tracking-wider">Posting Start Date</p>
                      <p className="font-semibold text-foreground">{selectedJob.postingStDate}</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground text-xs font-bold mb-1 uppercase tracking-wider">Posting End Date</p>
                      <p className="font-semibold text-foreground">{selectedJob.postingEndDate}</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground text-xs font-bold mb-1 uppercase tracking-wider">Status</p>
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
                        <p className="text-muted-foreground text-xs font-bold mb-1 uppercase tracking-wider">{label}</p>
                        <p className="font-semibold text-foreground">{value}</p>
                      </div>
                    ))}
                    {[
                      ["Skills", selectedJob.skills.join(", ")],
                      ["Job Description", selectedJob.description],
                      ["Client Inputs", selectedJob.internal.clientInputs],
                    ].filter(([, value]) => value).map(([label, value]) => (
                      <div key={label} className="sm:col-span-2 md:col-span-3">
                        <p className="text-muted-foreground text-xs font-bold mb-1 uppercase tracking-wider">{label}</p>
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
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-full max-w-3xl bg-white rounded-2xl shadow-2xl z-[101] border border-border/50 flex flex-col max-h-[90vh]"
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
                <div className="relative mt-2">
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

                <div className="border border-border/50 rounded-xl overflow-hidden bg-white">
                  <table className="w-full text-sm text-left">
                    <thead className="text-xs text-muted-foreground uppercase bg-secondary/50 border-b border-border/50">
                      <tr>
                        <th className="px-6 py-4 font-bold">Vendor Name</th>
                        <th className="px-6 py-4 font-bold">Email ID</th>
                        <th className="px-6 py-4 font-bold">Mobile No</th>
                        <th className="px-6 py-4 font-bold text-center">Action</th>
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
                              title="Delete Vendor"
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
                              <p className="text-sm mt-1 max-w-[250px] mx-auto">Select a vendor from the dropdown above to assign them to this job.</p>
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
                  onClick={() => setShowVendorModal(false)}
                  className="px-6 py-2.5 rounded-xl text-sm font-bold text-muted-foreground hover:bg-secondary hover:text-foreground transition-colors"
                >
                  Cancel
                </button>
                <button 
                  disabled={savingVendors}
                  onClick={handleSaveVendors}
                  className="min-h-9 py-1.5 px-4 text-sm rounded-xl font-bold bg-primary text-white hover:bg-primary/90 transition-colors shadow-sm shadow-primary/20 active:scale-95 disabled:opacity-60 flex items-center gap-2"
                >
                  {savingVendors && <Loader2 className="w-4 h-4 animate-spin" />}
                  Save Vendors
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
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-full max-w-6xl bg-white rounded-2xl shadow-2xl z-[101] border border-border/50 flex flex-col max-h-[90vh]"
            >
              <div className="flex items-center justify-between p-6 border-b border-border/50 shrink-0">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-red-100 rounded-lg">
                    <AlertCircle className="w-5 h-5 text-red-600" />
                  </div>
                  <div>
                    <h3 className="text-xl font-bold font-heading text-foreground">Escalations</h3>
                    <div className="flex flex-wrap items-center gap-2 mt-1.5">
                      <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold bg-secondary text-muted-foreground uppercase tracking-wider border border-border/50">
                        {escalationJob.jobCode}
                      </span>
                      <span className="text-sm font-bold text-foreground">{escalationJob.jobTitle}</span>
                      <span className="text-xs font-bold text-muted-foreground bg-primary/5 px-2 py-0.5 rounded border border-primary/10 text-primary">{escalationJob.company || "Client"}</span>
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <button
                    onClick={() => void loadJobEscalations(escalationJob)}
                    title="Reload Escalations"
                    className="flex items-center gap-2 px-3 py-1.5 text-sm font-bold text-primary hover:bg-primary/10 rounded-lg transition-colors"
                  >
                    <RotateCw className="w-4 h-4" />
                  </button>
                  <button 
                    onClick={() => {
                      setEditingEscalationId(null);
                      setNewEscalationComments("");
                      setNewEscalationStatus("Open");
                      setShowAddEscalationForm(true);
                    }}
                    className="min-h-9 py-1.5 px-4 text-sm flex items-center gap-2 font-bold text-primary bg-white border border-primary/20 hover:bg-primary/5 rounded-xl transition-colors shadow-sm"
                  >
                    <Plus className="w-4 h-4" /> Add Escalation
                  </button>
                  <div className="h-8 w-px bg-border/50 mx-1"></div>
                  <button 
                    onClick={() => setShowEscalationModal(false)}
                    className="p-2 rounded-xl hover:bg-secondary text-muted-foreground transition-colors"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>
              
              <div className="p-6 overflow-y-auto flex-1 space-y-6 bg-secondary/10">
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
                        <SearchableSelect options={[{label: "Open", value: "Open"}, {label: "Closed", value: "Closed"}]} value={newEscalationStatus} onChange={(val) => setNewEscalationStatus(val)} placeholder="Status *" className="w-full h-11" />
                      </div>
                      
                      <div className="relative mt-2">
                        <div className="absolute -top-2 left-3 bg-white px-1 text-[10px] font-bold text-muted-foreground z-10">Next Follow-up Date</div>
                        <div className="flex items-center h-11 border border-border/50 rounded-xl px-4 focus-within:border-primary/50 focus-within:ring-1 focus-within:ring-primary/50 bg-white">
                          <input
                            type="date"
                            value={newEscalationFollowUp}
                            onChange={(e) => setNewEscalationFollowUp(e.target.value)}
                            className="w-full bg-transparent outline-none text-sm font-medium text-foreground"
                          />
                        </div>
                      </div>
                    </div>

                    <div className="relative mt-6">
                      <div className="absolute -top-2 left-3 bg-white px-1 text-[10px] font-bold text-muted-foreground z-10">Comments</div>
                      <textarea value={newEscalationComments} onChange={(e) => setNewEscalationComments(e.target.value)} placeholder="Comments" rows={3} className="w-full px-4 py-3 border border-border/50 rounded-xl resize-none focus:outline-none focus:ring-2 focus:ring-primary/20 transition-all text-sm font-medium placeholder:font-normal bg-white"></textarea>
                    </div>

                    <div className="flex justify-end gap-3 mt-6">
                      <button 
                        onClick={() => setShowAddEscalationForm(false)}
                        className="min-h-9 py-1.5 px-4 text-sm rounded-xl font-bold bg-white text-muted-foreground border border-border/50 hover:bg-secondary hover:text-foreground transition-colors"
                      >
                        CLOSE
                      </button>
                      <button 
                        onClick={handleSaveJobEscalation}
                        className="min-h-9 py-1.5 px-4 text-sm rounded-xl font-bold bg-primary text-white hover:bg-primary/90 transition-colors shadow-sm shadow-primary/20 disabled:opacity-50 flex items-center gap-2"
                        disabled={!newEscalationComments.trim() || savingEscalation}
                      >
                        {savingEscalation && <Loader2 className="w-4 h-4 animate-spin" />}
                        {editingEscalationId ? "UPDATE" : "SAVE"}
                      </button>
                    </div>
                  </motion.div>
                )}

                <div className="bg-white border border-border/50 rounded-xl overflow-hidden shadow-sm">
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm text-left whitespace-nowrap">
                      <thead className="text-xs text-muted-foreground uppercase bg-secondary/50 border-b border-border/50">
                        <tr>
                          <th className="px-6 py-4 font-bold">Follow Up Dt</th>
                          <th className="px-6 py-4 font-bold">Status</th>
                          <th className="px-6 py-4 font-bold w-1/3">Comments</th>
                          <th className="px-6 py-4 font-bold">Escalated By</th>
                          <th className="px-6 py-4 font-bold">Escalated Dt</th>
                          <th className="px-6 py-4 font-bold text-center">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border/50">
                        {escalations.map((esc) => (
                          <tr key={esc.id} className="hover:bg-primary/5 transition-colors group/row">
                            <td className="px-6 py-4 text-muted-foreground">{esc.followUpDt}</td>
                            <td className="px-6 py-4">
                              <span className={esc.status === 'Open' ? "inline-flex items-center px-2 py-1 rounded-md text-xs font-bold border bg-red-50 text-red-600 border-red-200" : "inline-flex items-center px-2 py-1 rounded-md text-xs font-bold border bg-emerald-50 text-emerald-600 border-emerald-200"}>
                                {esc.status}
                              </span>
                            </td>
                            <td className="px-6 py-4 text-muted-foreground max-w-xs whitespace-normal break-words" title={esc.comments}>
                              <div className="line-clamp-2">{esc.comments}</div>
                            </td>
                            <td className="px-6 py-4 font-bold text-foreground">{esc.escalatedBy}</td>
                            <td className="px-6 py-4 text-muted-foreground">{esc.escalatedDt}</td>
                            <td className="px-6 py-4 text-center">
                              <div className="flex items-center justify-center gap-2">
                                <button
                                  onClick={() => {
                                    setEditingEscalationId(esc.id);
                                    setNewEscalationStatus(esc.status === "Closed" ? "Closed" : "Open");
                                    setNewEscalationFollowUp(esc.followUpDt && esc.followUpDt !== "—" ? esc.followUpDt : toLocalDateString(new Date()));
                                    setNewEscalationComments(esc.comments);
                                    setShowAddEscalationForm(true);
                                  }}
                                  className="p-1.5 rounded-lg text-primary hover:bg-primary/10 transition-colors"
                                  title="Edit Escalation"
                                >
                                  <Edit className="w-4 h-4" />
                                </button>
                                <button
                                  onClick={() => void handleDeleteJobEscalation(esc.id)}
                                  className="p-1.5 rounded-lg text-red-500 hover:bg-red-50 transition-colors"
                                  title="Delete Escalation"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                        {escalations.length === 0 && (
                          <tr>
                            <td colSpan={6} className="px-6 py-12 text-center">
                              <div className="w-12 h-12 bg-secondary rounded-full flex items-center justify-center mx-auto mb-3">
                                <AlertCircle className="w-6 h-6 text-muted-foreground/50" />
                              </div>
                              <h4 className="text-base font-bold text-foreground">No Escalations Found</h4>
                              <p className="text-sm text-muted-foreground mt-1">There are currently no escalations recorded.</p>
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      <RoundPlanPanel job={roundsFor} onClose={() => setRoundsFor(null)} />
      <AgencyBriefPanel job={briefFor} onClose={() => setBriefFor(null)} />

      <AdminTaxonomyPanel
        open={aiVendorOpen}
        onOpenChange={setAiVendorOpen}
        title="Vendor suggestions"
        mode="vendor_match"
        contextLabel={`${jobs[0]?.primarySkill || "Engineering"} Hiring (${allVendors.length} registered vendors)`}
        existingItems={allVendors.map((v) => v.name)}
        acceptLabel="View Vendors"
        onAcceptItem={() => {
          setAiVendorOpen(false);
          if (jobs[0]) void handleAddVendor(jobs[0]);
        }}
      />
    </div>
  );
}

