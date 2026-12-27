import { useState, useEffect, useMemo } from "react";
import {
  Search,
  Plus,
  Link as LinkIcon,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  AlertCircle,
  Mail,
  Phone,
  Briefcase,
  Pencil,
  Sparkles,
  CheckCircle2,
  UserPlus,
  Users,
  RotateCcw,
  Loader2,
} from "lucide-react";
import { SearchableSelect } from "../../components/SearchableSelect";
import SidePanel from "../../components/SidePanel";
import { ConfirmDeleteButton, useUndoDelete } from "../../components/UndoDelete";
import { HelperGroup } from "../../components/AccountManagerAITools";
import { useAuth } from "../../lib/auth";
import { resolveVendorContext, appendAuditHistory, type VendorContext } from "../../lib/portalData";
import { AdminBriefingCard, AdminTaxonomyPanel } from "../../components/SuperAdminAIComponents";
import { RecruiterPick } from "../../components/AgencyAITools";
import { supabase } from "../../../lib/supabase";

type Recruiter = {
  id: string;
  name: string;
  email: string;
  mobile: string;
  assignedJobId: string;
  assignedJobCode: string;
  assignedJobTitle: string;
  sent: number;
};

const EMPTY = { name: "", email: "", mobile: "" };

/** Workload in plain words, from how many candidates the recruiter has sent. */
function workload(r: Recruiter) {
  if (!r.assignedJobId) return { text: "Free for a Job", tone: "bg-emerald-50 text-emerald-700 border-emerald-200" };
  if (r.sent >= 10) return { text: "Busy", tone: "bg-amber-50 text-amber-700 border-amber-200" };
  return { text: "Working on a Job", tone: "bg-blue-50 text-brand-strong border-blue-200" };
}

export default function VendorUsers() {
  const { user } = useAuth();
  const [vendorCtx, setVendorCtx] = useState<VendorContext | null>(null);
  const [users, setUsers] = useState<Recruiter[]>([]);
  const [requirements, setRequirements] = useState<{ id: string; title: string; jobCode: string; company: string }[]>([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [showFree, setShowFree] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [feedbackMsg, setFeedbackMsg] = useState("");
  const [advisorOpen, setAdvisorOpen] = useState(false);
  const { remove, isHidden, toast } = useUndoDelete(setErrorMsg);

  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 9;

  // Add or edit panel
  const [formOpen, setFormOpen] = useState(false);
  const [editingUserId, setEditingUserId] = useState<string | null>(null);
  const [formData, setFormData] = useState(EMPTY);
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [triedSave, setTriedSave] = useState(false);
  const [formError, setFormError] = useState("");

  // Give a job panel
  const [mapOpen, setMapOpen] = useState(false);
  const [selectedMapUser, setSelectedMapUser] = useState<string | null>(null);
  const [selectedRequirementId, setSelectedRequirementId] = useState("");
  const [mapError, setMapError] = useState("");
  const selectedRequirement = requirements.find((r) => r.id === selectedRequirementId);

  const loadData = async () => {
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

      const cols = "id, full_name, email, phone, assigned_job_id, vendor_id";
      const vuQuery = ctx.vendorId
        ? supabase.from("vendor_users").select(cols).eq("vendor_id", ctx.vendorId).order("created_at", { ascending: false })
        : supabase.from("vendor_users").select(cols).order("created_at", { ascending: false });

      const [vuRes, jobsRes, candRes] = await Promise.all([
        vuQuery,
        supabase.from("jobs").select("id, job_code, title, companies(name)").order("created_at", { ascending: false }),
        supabase.from("candidates").select("id, recruiter_name"),
      ]);

      if (vuRes.error) setErrorMsg("Could not load your recruiters. Please try again.");
      if (jobsRes.error) setErrorMsg((prev) => prev || "Could not load the jobs. Please try again.");

      const reqList = (jobsRes.data ?? []).map((j: any) => ({
        id: j.id,
        jobCode: j.job_code || "REQ",
        title: j.title,
        company: (Array.isArray(j.companies) ? j.companies[0]?.name : j.companies?.name) || "IaI Client",
      }));
      setRequirements(reqList);

      const sentBy = new Map<string, number>();
      (candRes.data ?? []).forEach((c: any) => {
        const k = String(c.recruiter_name || "").trim().toLowerCase();
        if (k) sentBy.set(k, (sentBy.get(k) || 0) + 1);
      });

      const reqMap = new Map(reqList.map((r) => [r.id, r]));
      setUsers(
        (vuRes.data ?? []).map((u: any) => {
          const req = u.assigned_job_id ? reqMap.get(u.assigned_job_id) : undefined;
          return {
            id: u.id,
            name: u.full_name,
            email: u.email,
            mobile: u.phone || "",
            assignedJobId: u.assigned_job_id || "",
            assignedJobCode: req?.jobCode || "",
            assignedJobTitle: req?.title || "",
            sent: sentBy.get(String(u.full_name || "").trim().toLowerCase()) || 0,
          };
        })
      );
    } catch {
      setErrorMsg("Could not load your recruiters. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, [user?.id, user?.email]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, showFree]);

  const visible = users.filter((u) => !isHidden(u.id));
  const filteredUsers = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return visible.filter(
      (u) =>
        (!q || [u.name, u.email, u.assignedJobCode, u.assignedJobTitle].some((v) => String(v || "").toLowerCase().includes(q))) &&
        (!showFree || !u.assignedJobId)
    );
  }, [visible, searchTerm, showFree]);
  const freeCount = visible.filter((u) => !u.assignedJobId).length;
  const isFiltered = Boolean(searchTerm.trim()) || showFree;
  const clearFilters = () => {
    setSearchTerm("");
    setShowFree(false);
  };

  const totalPages = Math.ceil(filteredUsers.length / itemsPerPage) || 1;
  const paginatedUsers = filteredUsers.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

  const deleteRecruiter = (r: Recruiter) => {
    remove(r.id, r.name, async () => {
      if (!supabase) return false;
      const { error } = await supabase.from("vendor_users").delete().eq("id", r.id);
      if (error) return false;
      setUsers((prev) => prev.filter((u) => u.id !== r.id));
      return true;
    });
  };

  const openGiveJob = (id: string) => {
    const existing = users.find((u) => u.id === id);
    setSelectedMapUser(id);
    setSelectedRequirementId(existing?.assignedJobId || "");
    setMapError("");
    setMapOpen(true);
  };

  const saveGiveJob = async () => {
    if (!selectedRequirementId) {
      setMapError("Pick a job first.");
      return;
    }
    if (!selectedMapUser) {
      setMapError("Pick a recruiter first.");
      return;
    }
    if (!supabase) return;
    setIsSubmitting(true);
    setMapError("");
    try {
      const { error } = await supabase.from("vendor_users").update({ assigned_job_id: selectedRequirementId }).eq("id", selectedMapUser);
      if (error) {
        setMapError("Could not give the job. Please try again.");
        return;
      }
      const targetUser = users.find((u) => u.id === selectedMapUser);
      if (selectedRequirement) {
        await appendAuditHistory({
          entityType: "job",
          entityId: selectedRequirement.id,
          statusLabel: "Given to Recruiter",
          notes: `Gave ${selectedRequirement.jobCode} (${selectedRequirement.title}) to ${targetUser?.name || "a recruiter"}`,
          actorName: user?.email || vendorCtx?.companyName || "Vendor",
        });
      }
      await loadData();
      setFeedbackMsg(`${selectedRequirement?.jobCode || "The job"} is now with ${targetUser?.name || "the recruiter"}.`);
      setMapOpen(false);
    } finally {
      setIsSubmitting(false);
    }
  };

  const openAdd = (prefill = EMPTY) => {
    setEditingUserId(null);
    setFormData(prefill);
    setTouched({});
    setTriedSave(false);
    setFormError("");
    setFormOpen(true);
  };

  const openEdit = (u: Recruiter) => {
    setEditingUserId(u.id);
    setFormData({ name: u.name || "", email: u.email || "", mobile: u.mobile || "" });
    setTouched({});
    setTriedSave(false);
    setFormError("");
    setFormOpen(true);
  };

  const errors = useMemo(() => {
    const e: Record<string, string> = {};
    if (!formData.name.trim()) e.name = "Enter the recruiter's name.";
    if (!formData.email.trim()) e.email = "Enter an email address.";
    else if (!/^\S+@\S+\.\S+$/.test(formData.email.trim())) e.email = "This email does not look right.";
    else if (users.some((u) => u.id !== editingUserId && u.email?.toLowerCase() === formData.email.trim().toLowerCase()))
      e.email = "A recruiter with this email is already added.";
    const digits = formData.mobile.replace(/\D/g, "");
    if (!digits) e.mobile = "Enter a phone number.";
    else if (digits.length < 10 || digits.length > 13) e.mobile = "Use 10 to 13 digits.";
    return e;
  }, [formData, users, editingUserId]);
  const showErr = (k: string) => (triedSave || touched[k]) && errors[k];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setTriedSave(true);
    if (Object.keys(errors).length > 0 || !supabase) return;
    setIsSubmitting(true);
    setFormError("");
    const row = { full_name: formData.name.trim(), email: formData.email.trim(), phone: formData.mobile.trim() };
    try {
      if (editingUserId) {
        const { error } = await supabase.from("vendor_users").update(row).eq("id", editingUserId);
        if (error) {
          setFormError("Could not save the changes. Please try again.");
          return;
        }
        setFeedbackMsg(`Saved the changes for ${row.full_name}.`);
      } else {
        const payload: Record<string, any> = { ...row };
        if (vendorCtx?.vendorId) payload.vendor_id = vendorCtx.vendorId;
        const { error } = await supabase.from("vendor_users").insert(payload);
        if (error) {
          setFormError("Could not add the recruiter. Please try again.");
          return;
        }
        await supabase.from("activity_logs").insert({
          action_type: "vendor_recruiter_added",
          description: `${vendorCtx?.companyName || "Vendor"} added recruiter ${row.full_name} (${row.email})`,
        });
        setFeedbackMsg(`Added ${row.full_name}.`);
      }
      await loadData();
      setFormOpen(false);
      setEditingUserId(null);
    } finally {
      setIsSubmitting(false);
    }
  };

  const field = (k: "name" | "email" | "mobile", label: string, type: string, placeholder: string) => (
    <div>
      <label htmlFor={`vu-${k}`} className="block text-sm font-bold text-slate-900 mb-1.5">
        {label}
      </label>
      <input
        id={`vu-${k}`}
        type={type}
        value={formData[k]}
        onChange={(e) => setFormData({ ...formData, [k]: e.target.value })}
        onBlur={() => setTouched((t) => ({ ...t, [k]: true }))}
        placeholder={placeholder}
        aria-invalid={Boolean(showErr(k))}
        aria-describedby={showErr(k) ? `vu-${k}-err` : undefined}
        className={`w-full bg-white border rounded-xl px-3 h-10 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-primary/20 ${showErr(k) ? "border-rose-300" : "border-slate-200"}`}
      />
      {showErr(k) && (
        <p id={`vu-${k}-err`} className="text-xs text-rose-700 mt-1">
          {errors[k]}
        </p>
      )}
    </div>
  );

  return (
    <div className="w-full space-y-6 pb-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold font-heading text-foreground">My Recruiters</h1>
          <p className="text-slate-900 mt-1 text-sm">
            Add the recruiters at {vendorCtx?.companyName || "your agency"} and give each one a job to work on.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadData()}
            title="Reload"
            aria-label="Reload"
            className="w-9 h-9 flex items-center justify-center bg-white border border-slate-200 text-slate-900 rounded-xl hover:bg-slate-50 transition-colors"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? "animate-spin" : ""}`} aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => openAdd()}
            className="min-h-9 py-1.5 px-4 text-sm inline-flex items-center gap-2 bg-primary text-white font-bold rounded-xl hover:bg-primary/90 transition-colors"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            Add Recruiter
          </button>
        </div>
      </div>

      {errorMsg && (
        <div role="alert" className="flex items-center justify-between gap-2 px-4 py-3 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-sm font-medium">
          <span className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
            {errorMsg}
          </span>
          <button type="button" onClick={() => setErrorMsg("")} className="text-xs font-bold underline">
            Dismiss
          </button>
        </div>
      )}
      {feedbackMsg && (
        <div role="status" className="flex items-center justify-between gap-2 px-4 py-3 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-sm font-medium">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            {feedbackMsg}
          </span>
          <button type="button" onClick={() => setFeedbackMsg("")} className="text-xs font-bold underline">
            Dismiss
          </button>
        </div>
      )}

      <HelperGroup>
        <AdminBriefingCard
          title="Summary of your recruiters' workload"
          subtitle="Who is free, which jobs have no recruiter and who has too much work"
          scope="vendor_users"
          summaryData={{
            agency: vendorCtx?.companyName || "Vendor Agency",
            recruiterCount: visible.length,
            assignedRecruiters: visible.filter((u) => Boolean(u.assignedJobId)).length,
            openRequirementsCount: requirements.length,
            // Recruiters are numbered instead of named: names stay on this device.
            recruiters: visible.map((u, i) => ({
              recruiter: `Recruiter ${i + 1}`,
              assignedJob: u.assignedJobCode ? `${u.assignedJobCode} - ${u.assignedJobTitle}` : "Unassigned",
              candidatesSent: u.sent,
            })),
          }}
        />
        <div className="px-5 py-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-slate-900">Get ideas for the kind of recruiters to add for your open jobs.</p>
          <button
            type="button"
            onClick={() => setAdvisorOpen(true)}
            className="min-h-9 py-1.5 px-4 text-sm inline-flex items-center gap-2 bg-white text-brand-strong border border-slate-200 font-bold rounded-xl hover:bg-slate-50 transition-colors"
          >
            <Sparkles className="w-4 h-4" aria-hidden="true" />
            Which Recruiters to Add
          </button>
        </div>
      </HelperGroup>

      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm flex flex-wrap gap-3 items-center">
        <label className="relative flex-1 min-w-[220px]">
          <span className="sr-only">Search recruiters</span>
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" aria-hidden="true" />
          <input
            type="search"
            placeholder="Search by name, email or job"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="pl-9 pr-3 h-9 w-full bg-white border border-slate-200 rounded-xl text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-primary/20"
          />
        </label>
        <button
          type="button"
          aria-pressed={showFree}
          onClick={() => setShowFree((v) => !v)}
          className={`min-h-9 py-1.5 px-4 text-sm rounded-xl font-bold border transition-colors ${showFree ? "bg-primary text-white border-primary" : "bg-white text-slate-900 border-slate-200 hover:bg-slate-50"}`}
        >
          Free for a Job ({freeCount})
        </button>
        {isFiltered && (
          <button type="button" onClick={clearFilters} className="min-h-9 py-1.5 px-4 text-sm inline-flex items-center gap-2 rounded-xl font-bold bg-white border border-slate-200 text-slate-900 hover:bg-slate-50">
            <RotateCcw className="w-4 h-4" aria-hidden="true" /> Clear Filters
          </button>
        )}
        <p className="text-sm text-slate-900">{isLoading ? "Loading..." : `${filteredUsers.length} of ${visible.length} recruiters`}</p>
      </div>

      {filteredUsers.length === 0 ? (
        <div className="bg-white rounded-2xl border border-dashed border-slate-200 p-10 text-center">
          <Users className="w-8 h-8 mx-auto text-slate-400" aria-hidden="true" />
          <p className="font-bold text-slate-900 mt-2">{isLoading ? "Loading recruiters..." : visible.length ? "No recruiters match" : "No recruiters yet"}</p>
          {!isLoading && (
            <div className="mt-3 flex justify-center gap-2">
              {visible.length > 0 ? (
                <button type="button" onClick={clearFilters} className="min-h-9 py-1.5 px-4 text-sm inline-flex items-center gap-2 rounded-xl font-bold bg-white border border-slate-200 text-slate-900 hover:bg-slate-50">
                  <RotateCcw className="w-4 h-4" aria-hidden="true" /> Clear Filters
                </button>
              ) : (
                <button type="button" onClick={() => openAdd()} className="min-h-9 py-1.5 px-4 text-sm inline-flex items-center gap-2 rounded-xl font-bold bg-primary text-white hover:bg-primary/90">
                  <UserPlus className="w-4 h-4" aria-hidden="true" /> Add Recruiter
                </button>
              )}
            </div>
          )}
        </div>
      ) : (
        <ul className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4" aria-label="Recruiters">
          {paginatedUsers.map((r) => {
            const w = workload(r);
            return (
              <li key={r.id} className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 flex flex-col gap-3">
                <div className="flex justify-between items-start gap-3">
                  <div className="min-w-0">
                    <h2 className="text-base font-bold text-slate-900 truncate" title={r.name}>
                      {r.name}
                    </h2>
                    <span className={`inline-block mt-1 px-2 py-0.5 rounded-md text-[11px] font-bold border ${w.tone}`}>{w.text}</span>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEdit(r)}
                      aria-label={`Edit ${r.name}`}
                      title="Edit"
                      className="w-9 h-9 inline-flex items-center justify-center rounded-xl text-slate-900 hover:bg-slate-100 transition-colors"
                    >
                      <Pencil className="w-4 h-4" aria-hidden="true" />
                    </button>
                    <ConfirmDeleteButton label={r.name} onConfirm={() => deleteRecruiter(r)} />
                  </div>
                </div>

                <div className="space-y-1.5 text-sm text-slate-900">
                  <p className="flex items-center gap-2 min-w-0">
                    <Mail className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span className="truncate">{r.email}</span>
                  </p>
                  <p className="flex items-center gap-2">
                    <Phone className="w-4 h-4 shrink-0" aria-hidden="true" />
                    {r.mobile || "No phone number"}
                  </p>
                  <p className="flex items-center gap-2 min-w-0">
                    <Briefcase className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span className="truncate">{r.assignedJobCode ? `${r.assignedJobCode} - ${r.assignedJobTitle}` : "No job given yet"}</span>
                  </p>
                </div>

                <div className="pt-3 mt-auto border-t border-slate-100 flex items-center justify-between gap-2">
                  <span className="text-xs text-slate-900">
                    <span className="font-bold">{r.sent}</span> {r.sent === 1 ? "candidate" : "candidates"} sent
                  </span>
                  <button
                    type="button"
                    onClick={() => openGiveJob(r.id)}
                    className="min-h-7 py-1 px-3 text-xs inline-flex items-center gap-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-brand-strong font-bold transition-colors"
                  >
                    <LinkIcon className="w-3.5 h-3.5" aria-hidden="true" />
                    {r.assignedJobId ? "Change Job" : "Give a Job"}
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {totalPages > 1 && filteredUsers.length > 0 && (
        <div className="flex items-center justify-center sm:justify-between gap-3 bg-white px-5 py-3 rounded-2xl border border-slate-200 shadow-sm">
          <p className="hidden sm:block text-sm text-slate-900">
            Showing <span className="font-semibold">{(currentPage - 1) * itemsPerPage + 1}</span> to{" "}
            <span className="font-semibold">{Math.min(currentPage * itemsPerPage, filteredUsers.length)}</span> of <span className="font-semibold">{filteredUsers.length}</span>
          </p>
          <div className="flex items-center gap-2">
            <button onClick={() => setCurrentPage((p) => Math.max(1, p - 1))} disabled={currentPage === 1} aria-label="Previous Page" className="p-2 rounded-xl border border-slate-200 text-slate-900 disabled:opacity-40">
              <ChevronLeft className="w-4 h-4" aria-hidden="true" />
            </button>
            <span className="text-xs font-bold text-slate-900 px-2 whitespace-nowrap">
              {currentPage} / {totalPages}
            </span>
            <button onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))} disabled={currentPage === totalPages} aria-label="Next Page" className="p-2 rounded-xl border border-slate-200 text-slate-900 disabled:opacity-40">
              <ChevronRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {/* Add or edit a recruiter */}
      <SidePanel open={formOpen} onOpenChange={setFormOpen} title={editingUserId ? "Edit Recruiter" : "Add Recruiter"} icon={UserPlus}>
        <form onSubmit={handleSubmit} noValidate className="flex-1 flex flex-col min-h-0">
          <div className="flex-1 overflow-y-auto p-6 space-y-5">
            {field("name", "Name", "text", "Full name")}
            {field("email", "Email", "email", "name@agency.com")}
            {field("mobile", "Phone Number", "tel", "10 to 13 digits")}
            {formError && (
              <p role="alert" className="text-sm font-semibold text-rose-700 bg-rose-50 border border-rose-200 px-3 py-2 rounded-xl">
                {formError}
              </p>
            )}
          </div>
          <div className="p-4 border-t border-slate-200 flex justify-end gap-2 shrink-0">
            <button type="button" onClick={() => setFormOpen(false)} className="min-h-9 py-1.5 px-4 text-sm rounded-xl font-bold bg-white border border-slate-200 text-slate-900 hover:bg-slate-50">
              Cancel
            </button>
            <button type="submit" disabled={isSubmitting} className="min-h-9 py-1.5 px-4 text-sm rounded-xl font-bold bg-primary text-white hover:bg-primary/90 disabled:opacity-60 inline-flex items-center gap-2">
              {isSubmitting && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
              {editingUserId ? "Save Changes" : "Add Recruiter"}
            </button>
          </div>
        </form>
      </SidePanel>

      {/* Give a job to a recruiter */}
      <SidePanel open={mapOpen} onOpenChange={setMapOpen} title="Give a Job" icon={Briefcase}>
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          <div>
            <p className="text-sm font-bold text-slate-900 mb-1.5">Job</p>
            <SearchableSelect
              value={selectedRequirementId}
              onChange={(v) => {
                setSelectedRequirementId(v);
                setMapError("");
              }}
              options={requirements.map((r) => ({ value: r.id, label: `${r.jobCode} - ${r.title}` }))}
              placeholder="Search and pick a job..."
              className="h-10"
            />
            {selectedRequirement && <p className="text-xs text-slate-900 mt-1.5">Client: {selectedRequirement.company}</p>}
          </div>

          <RecruiterPick
            vendorId={vendorCtx?.vendorId ?? null}
            jobId={selectedRequirementId}
            recruiters={visible.map((u) => ({ id: u.id, name: u.name, assignedJobId: u.assignedJobId }))}
            currentId={selectedMapUser}
            onPick={setSelectedMapUser}
          />

          <p className="text-sm text-slate-900">
            Giving to: <span className="font-bold">{users.find((u) => u.id === selectedMapUser)?.name || "Pick a recruiter"}</span>
          </p>

          {mapError && (
            <p role="alert" className="text-sm font-semibold text-rose-700 bg-rose-50 border border-rose-200 px-3 py-2 rounded-xl">
              {mapError}
            </p>
          )}
        </div>
        <div className="p-4 border-t border-slate-200 flex justify-end gap-2 shrink-0">
          <button type="button" onClick={() => setMapOpen(false)} className="min-h-9 py-1.5 px-4 text-sm rounded-xl font-bold bg-white border border-slate-200 text-slate-900 hover:bg-slate-50">
            Cancel
          </button>
          <button type="button" disabled={isSubmitting} onClick={() => void saveGiveJob()} className="min-h-9 py-1.5 px-4 text-sm rounded-xl font-bold bg-primary text-white hover:bg-primary/90 disabled:opacity-60 inline-flex items-center gap-2">
            {isSubmitting && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
            Give Job
          </button>
        </div>
      </SidePanel>

      <AdminTaxonomyPanel
        open={advisorOpen}
        onOpenChange={setAdvisorOpen}
        title="Which recruiters to add"
        mode="vendor_match"
        contextLabel={`${vendorCtx?.companyName || "Vendor Agency"} · ${requirements.slice(0, 5).map((r) => `${r.jobCode} ${r.title}`).join(", ")}`}
        // No names: only the job each recruiter is on.
        existingItems={visible.map((u, i) => `Recruiter ${i + 1}${u.assignedJobCode ? ` (${u.assignedJobCode})` : ""}`)}
        acceptLabel="Fill in the Form"
        onAcceptItem={(item) => {
          setAdvisorOpen(false);
          openAdd({ name: item.title, email: "", mobile: "" });
        }}
      />

      {toast}
    </div>
  );
}
