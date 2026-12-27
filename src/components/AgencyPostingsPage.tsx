import { useState, useEffect, useCallback, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { closesWithinWeek, JOB_VIEWS, QuickViewBar, useQuickView } from "./QuickView";
import {
  Search,
  Briefcase,
  Calendar,
  Clock,
  MapPin,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  Eye,
  Sparkles,
  UserPlus,
  UserSearch,
  Megaphone,
  UserCheck,
  RotateCcw,
  AlertCircle,
  CheckCircle2,
  Inbox,
  Loader2,
} from "lucide-react";
import { SearchableSelect } from "./SearchableSelect";
import SidePanel from "./SidePanel";
import { MoreMenu } from "./MoreMenu";
import { HelperGroup } from "./AccountManagerAITools";
import {
  fetchPostingsWithMetrics,
  resolveVendorContext,
  resolveVendorRecruiterContext,
  appendAuditHistory,
} from "../lib/portalData";
import { AdminBriefingCard, AdminTriagePanel } from "./SuperAdminAIComponents";
import { OutreachPanel } from "./VendorAIComponents";
import { PoolMatchPanel } from "./AgencyAITools";
import { useAuth } from "../lib/auth";
import { supabase } from "../../lib/supabase";

const STATUS_CHIP: Record<string, string> = {
  Open: "bg-emerald-50 text-emerald-700 border-emerald-200",
  "On-Hold": "bg-amber-50 text-amber-700 border-amber-200",
  Closed: "bg-slate-100 text-slate-900 border-slate-200",
};
const statusWord = (s: string) => (s === "On-Hold" ? "On Hold" : s);

const ROLE = {
  vendor: {
    base: "/dashboard/vendor",
    actor: "Vendor",
    subtitle: "Jobs from clients. Send candidates and give jobs to your recruiters.",
    scope: "vendor_postings",
    briefSubtitle: "Open jobs ranked by how many more candidates they need and how urgent they are",
    assignLabel: "Give to a Recruiter",
  },
  recruiter: {
    base: "/dashboard/vendor-recruiter",
    actor: "Vendor Recruiter",
    subtitle: "See the jobs given to you, check the fit and send candidates.",
    scope: "vendor_recruiter_postings",
    briefSubtitle: "Advice on which open jobs need candidates first and which skills to look for",
    assignLabel: "Log Progress",
  },
} as const;

type Ctx = { vendorId: string | null; vendorUserId: string | null; agencyName: string; recruiterName: string; assignedJobId: string | null; assignedJobCode: string };
type Tab = "all" | "given" | "Open" | "On-Hold" | "Closed";

/** All Postings for an agency (Vendor) and for one of its recruiters. */
export default function AgencyPostingsPage({ role }: { role: keyof typeof ROLE }) {
  const R = ROLE[role];
  const navigate = useNavigate();
  const { user } = useAuth();
  const [ctx, setCtx] = useState<Ctx | null>(null);
  const [postings, setPostings] = useState<any[]>([]);
  const [assignedJobIds, setAssignedJobIds] = useState<Set<string>>(new Set());
  const [recruiters, setRecruiters] = useState<any[]>([]);
  const [sentByJob, setSentByJob] = useState<Record<string, number>>({});
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [feedbackMsg, setFeedbackMsg] = useState("");

  // Filters. The list changes as soon as one is picked.
  const [tab, setTab] = useState<Tab>("all");
  const quick = useQuickView(JOB_VIEWS);
  const [searchTerm, setSearchTerm] = useState("");
  const [filterSkill, setFilterSkill] = useState("");

  // Panels
  const [jdPosting, setJdPosting] = useState<any | null>(null);
  const [triagePosting, setTriagePosting] = useState<any | null>(null);
  const [outreachPosting, setOutreachPosting] = useState<any | null>(null);
  const [outreachOpen, setOutreachOpen] = useState(false);
  const [poolFor, setPoolFor] = useState<any | null>(null);
  const [assignFor, setAssignFor] = useState<any | null>(null);
  const [assignee, setAssignee] = useState("");
  const [assignNote, setAssignNote] = useState("");
  const [assignError, setAssignError] = useState("");

  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 9;

  const loadData = useCallback(async () => {
    if (!supabase) {
      setErrorMsg("Cannot connect to the database right now. Please try again later.");
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    setErrorMsg("");
    try {
      let c: Ctx;
      if (role === "vendor") {
        const v = await resolveVendorContext(user?.id, user?.email);
        c = { vendorId: v.vendorId, vendorUserId: null, agencyName: v.companyName, recruiterName: "", assignedJobId: null, assignedJobCode: "" };
      } else {
        const r = await resolveVendorRecruiterContext(user?.id, user?.email);
        c = { vendorId: r.vendorId, vendorUserId: r.vendorUserId, agencyName: r.vendorName, recruiterName: r.recruiterName, assignedJobId: r.assignedJobId, assignedJobCode: r.assignedJobCode };
      }
      setCtx(c);

      const [rows, jvRes, vuRes, candRes] = await Promise.all([
        fetchPostingsWithMetrics(),
        c.vendorId ? supabase.from("job_vendors").select("job_id").eq("vendor_id", c.vendorId) : supabase.from("job_vendors").select("job_id"),
        c.vendorId
          ? supabase.from("vendor_users").select("id, full_name, email, assigned_job_id, vendor_id").eq("vendor_id", c.vendorId).order("full_name")
          : supabase.from("vendor_users").select("id, full_name, email, assigned_job_id, vendor_id").order("full_name"),
        supabase.from("candidates").select("id, job_code, vendor_id, vendor_source, recruiter_name"),
      ]);
      if (jvRes.error) setErrorMsg("Could not load the jobs given to you.");
      if (vuRes.error) setErrorMsg((prev) => prev || "Could not load your recruiters.");

      const recList = vuRes.data ?? [];
      const jobRecruiter = new Map<string, string>();
      recList.forEach((r: any) => r.assigned_job_id && jobRecruiter.set(r.assigned_job_id, r.full_name));
      const assigned = new Set<string>((jvRes.data ?? []).map((r: any) => r.job_id).filter(Boolean));
      if (c.assignedJobId) assigned.add(c.assignedJobId);

      // How many candidates this agency (or this recruiter) sent for each job.
      const mine = (cand: any) =>
        role === "vendor"
          ? (c.vendorId && cand.vendor_id === c.vendorId) || (c.agencyName && (cand.vendor_source || "").toLowerCase().includes(c.agencyName.toLowerCase()))
          : c.recruiterName && (cand.recruiter_name || "").toLowerCase() === c.recruiterName.toLowerCase();
      const sent: Record<string, number> = {};
      (candRes.data ?? []).filter(mine).forEach((cand: any) => {
        if (cand.job_code) sent[cand.job_code] = (sent[cand.job_code] || 0) + 1;
      });

      setAssignedJobIds(assigned);
      setRecruiters(recList);
      setSentByJob(sent);
      setPostings(
        rows.map((r: any) => ({
          ...r,
          id: r.jobCode,
          dbId: r.id,
          isMine: r.id === c.assignedJobId,
          assignedRecruiter: jobRecruiter.get(r.id) || "",
        }))
      );
    } catch {
      setErrorMsg("Could not load the jobs. Please try again.");
    } finally {
      setIsLoading(false);
    }
  }, [user?.id, user?.email, role]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    setCurrentPage(1);
  }, [tab, searchTerm, filterSkill, quick.show]);

  const matchesSearch = (p: any) => {
    const q = searchTerm.trim().toLowerCase();
    return (
      (!q || [p.title, p.id, p.companyName].some((v) => String(v ?? "").toLowerCase().includes(q))) &&
      (!filterSkill || (p.skills || []).includes(filterSkill))
    );
  };
  const inTab = (p: any, t: Tab) => (t === "all" ? true : t === "given" ? assignedJobIds.has(p.dbId) : p.status === t);
  const searched = useMemo(() => postings.filter(matchesSearch), [postings, searchTerm, filterSkill]); // eslint-disable-line react-hooks/exhaustive-deps
  // The jobs the dashboard counts: a recruiter's own job when they have one, else the jobs given to the agency.
  const isMyJob = (p: any) => (role !== "vendor" && ctx?.assignedJobId ? p.dbId === ctx.assignedJobId : assignedJobIds.has(p.dbId));
  const matchQuick = (p: any) =>
    !quick.show ||
    (quick.show === "no-candidates" && isMyJob(p) && p.status === "Open" && !sentByJob[p.id]) ||
    (quick.show === "closing-soon" && p.status === "Open" && (role === "vendor" || ctx?.assignedJobId ? isMyJob(p) : true) && closesWithinWeek(p.endsOn)) ||
    (quick.show === "open" && p.status === "Open");
  const filtered = searched.filter((p) => inTab(p, tab) && matchQuick(p));
  const isFiltered = tab !== "all" || Boolean(searchTerm.trim() || filterSkill || quick.show);
  const clearFilters = () => {
    if (quick.show) quick.clear();
    setTab("all");
    setSearchTerm("");
    setFilterSkill("");
  };

  const uniqueSkills = Array.from(new Set<string>(postings.flatMap((p) => p.skills || []))).sort();
  const totalPages = Math.ceil(filtered.length / itemsPerPage) || 1;
  const paginated = filtered.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

  const sendFor = (code: string) => navigate(`${R.base}/profiles?jobCode=${encodeURIComponent(code)}`);

  const openAssign = (posting: any) => {
    setAssignFor(posting);
    setAssignee(role === "recruiter" ? ctx?.vendorUserId || "" : recruiters.find((r) => r.full_name === posting.assignedRecruiter)?.id || "");
    setAssignNote("");
    setAssignError("");
  };

  const saveAssign = async () => {
    const target = assignFor;
    if (!target) return;
    if (!assignee) {
      setAssignError(role === "vendor" ? "Pick a recruiter." : "Pick who is working on it.");
      return;
    }
    const chosen = recruiters.find((r) => r.id === assignee || r.full_name === assignee);
    const who = chosen?.full_name || assignee;
    const actor = role === "vendor" ? user?.email || ctx?.agencyName || "Vendor" : ctx?.recruiterName || user?.email || "Vendor Recruiter";
    setIsSaving(true);
    setAssignError("");
    try {
      if (supabase && target.dbId) {
        if (chosen?.id) {
          const { error } = await supabase.from("vendor_users").update({ assigned_job_id: target.dbId }).eq("id", chosen.id);
          if (error) {
            setAssignError("Could not save this. Please try again.");
            return;
          }
        }
        await appendAuditHistory({
          entityType: "job",
          entityId: target.dbId,
          statusLabel: role === "vendor" ? "Given to Recruiter" : "Recruiter Progress",
          notes: `${assignNote.trim() ? `${assignNote.trim()} ` : ""}(Working on it: ${who})`,
          actorName: actor,
        });
        await supabase.from("activity_logs").insert({
          action_type: "vendor_assignment",
          description: `${role === "vendor" ? ctx?.agencyName || "Vendor" : ctx?.recruiterName || "Vendor Recruiter"} gave ${target.id} (${target.title}) to ${who}`,
          entity_id: target.dbId,
        });
      }
      setPostings((prev) => prev.map((p) => (p.id === target.id ? { ...p, assignedRecruiter: who } : p)));
      setAssignedJobIds((prev) => new Set(prev).add(target.dbId));
      setFeedbackMsg(`${target.id} is now with ${who}.`);
      setAssignFor(null);
    } finally {
      setIsSaving(false);
    }
  };

  const TABS: { id: Tab; label: string }[] = [
    { id: "all", label: "All" },
    { id: "given", label: role === "vendor" ? "Given to Us" : "Given to Me" },
    { id: "Open", label: "Open" },
    { id: "On-Hold", label: "On Hold" },
    { id: "Closed", label: "Closed" },
  ];

  const closesText = (p: any) => {
    if (!p.endsOn) return "";
    const days = Math.ceil((Date.parse(p.endsOn) - Date.now()) / 86400000);
    if (days < 0) return "Closed for new candidates";
    if (days === 0) return "Closes today";
    return days <= 14 ? `Closes in ${days} ${days === 1 ? "day" : "days"}` : `Closes ${p.endsOn}`;
  };

  return (
    <div className="w-full space-y-6 pb-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold font-heading text-foreground">All Postings</h1>
          <p className="text-slate-900 mt-1 text-sm">{R.subtitle}</p>
        </div>
        <button
          type="button"
          onClick={() => void loadData()}
          title="Reload"
          aria-label="Reload"
          className="self-start sm:self-auto w-9 h-9 flex items-center justify-center bg-white border border-slate-200 text-slate-900 rounded-xl hover:bg-slate-50 transition-colors"
        >
          <RefreshCw className={`w-4 h-4 ${isLoading ? "animate-spin" : ""}`} aria-hidden="true" />
        </button>
      </div>

      {errorMsg && (
        <div role="alert" className="flex items-center gap-2 px-4 py-3 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-sm font-medium">
          <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{errorMsg}</span>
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
          title="Which jobs need candidates first"
          subtitle={R.briefSubtitle}
          scope={R.scope}
          summaryData={{
            agency: ctx?.agencyName || "Vendor Agency",
            ...(role === "recruiter" ? { assignedJobCode: ctx?.assignedJobCode || "Unassigned" } : {}),
            totalShown: filtered.length,
            givenToAgency: assignedJobIds.size,
            recruiterCount: recruiters.length,
            // No recruiter names: only whether someone is working on each job.
            samplePostings: filtered.slice(0, 8).map((p: any) => ({
              jobCode: p.id,
              title: p.title,
              company: p.companyName,
              status: p.status,
              skills: p.skills,
              applied: p.metrics?.applied ?? 0,
              sentByUs: sentByJob[p.id] || 0,
              hasRecruiter: Boolean(p.assignedRecruiter),
            })),
          }}
        />
      </HelperGroup>

      {/* Status tabs */}
      <div role="tablist" aria-label="Show jobs" className="flex flex-wrap gap-2">
        {TABS.map((t) => {
          const n = searched.filter((p) => inTab(p, t.id)).length;
          const on = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={on}
              onClick={() => setTab(t.id)}
              className={`min-h-9 py-1.5 px-4 text-sm rounded-xl font-bold border transition-colors ${on ? "bg-primary text-white border-primary" : "bg-white text-slate-900 border-slate-200 hover:bg-slate-50"}`}
            >
              {t.label} ({n})
            </button>
          );
        })}
      </div>

      {/* Filters */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm flex flex-wrap gap-3 items-center">
        <label className="relative flex-1 min-w-[220px]">
          <span className="sr-only">Search jobs</span>
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" aria-hidden="true" />
          <input
            type="search"
            placeholder="Search by job title, code or company"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="pl-9 pr-3 h-9 w-full bg-white border border-slate-200 rounded-xl text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-primary/20"
          />
        </label>
        <div className="w-full sm:w-52 shrink-0">
          <SearchableSelect
            value={filterSkill}
            onChange={setFilterSkill}
            placeholder="All Skills"
            options={[{ value: "", label: "All Skills" }, ...uniqueSkills.map((sk) => ({ value: sk, label: sk }))]}
            className="h-9"
          />
        </div>
        {isFiltered && (
          <button type="button" onClick={clearFilters} className="min-h-9 py-1.5 px-4 text-sm inline-flex items-center gap-2 rounded-xl font-bold bg-white border border-slate-200 text-slate-900 hover:bg-slate-50">
            <RotateCcw className="w-4 h-4" aria-hidden="true" /> Clear Filters
          </button>
        )}
        <p className="text-sm text-slate-900">{isLoading ? "Loading..." : `${filtered.length} of ${postings.length} jobs`}</p>
      </div>

      <QuickViewBar kind="job" show={quick.show} count={filtered.length} onClear={quick.clear} />

      {/* Job cards */}
      {filtered.length === 0 ? (
        <div className="bg-white rounded-2xl border border-dashed border-slate-200 p-10 text-center">
          <Inbox className="w-8 h-8 mx-auto text-slate-400" aria-hidden="true" />
          <p className="font-bold text-slate-900 mt-2">{isLoading ? "Loading jobs..." : postings.length ? "No jobs match" : "No jobs yet"}</p>
          {!isLoading && (
            <>
              <p className="text-sm text-slate-900 mt-1">
                {postings.length ? "Try another tab or search, or clear the filters." : "Jobs from clients will show here once they are shared with you."}
              </p>
              {postings.length > 0 && (
                <button type="button" onClick={clearFilters} className="mt-3 min-h-9 py-1.5 px-4 text-sm inline-flex items-center gap-2 rounded-xl font-bold bg-white border border-slate-200 text-slate-900 hover:bg-slate-50">
                  <RotateCcw className="w-4 h-4" aria-hidden="true" /> Clear Filters
                </button>
              )}
            </>
          )}
        </div>
      ) : (
        <ul className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4" aria-label="Jobs">
          {paginated.map((posting) => {
            const sent = sentByJob[posting.id] || 0;
            const total = Math.max(posting.metrics?.applied ?? 0, sent);
            const pct = total > 0 ? Math.min(100, Math.round((sent / total) * 100)) : 0;
            const closes = closesText(posting);
            return (
              <li key={posting.dbId} className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 flex flex-col gap-3">
                <div className="flex justify-between items-start gap-3">
                  <div className="min-w-0">
                    <h2 className="text-base font-bold text-slate-900 leading-tight">{posting.title}</h2>
                    <p className="text-xs text-slate-900 mt-0.5">
                      {posting.id} • {posting.companyName}
                    </p>
                  </div>
                  <span className={`shrink-0 px-2 py-0.5 rounded-md text-[11px] font-bold border ${STATUS_CHIP[posting.status] || STATUS_CHIP.Closed}`}>{statusWord(posting.status)}</span>
                </div>

                <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-900">
                  <span className="inline-flex items-center gap-1"><Clock className="w-3.5 h-3.5" aria-hidden="true" />{posting.experience}</span>
                  <span className="inline-flex items-center gap-1"><MapPin className="w-3.5 h-3.5" aria-hidden="true" />{posting.cityName}</span>
                  {closes && <span className="inline-flex items-center gap-1"><Calendar className="w-3.5 h-3.5" aria-hidden="true" />{closes}</span>}
                </div>

                {(posting.skills || []).length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {posting.skills.slice(0, 5).map((skill: string) => (
                      <span key={skill} className="px-2 py-0.5 bg-slate-50 border border-slate-200 text-slate-900 text-[11px] font-bold rounded-md">
                        {skill}
                      </span>
                    ))}
                  </div>
                )}

                <div>
                  <div className="flex items-center justify-between text-xs text-slate-900">
                    <span>
                      <span className="font-bold">{sent}</span> sent by {role === "vendor" ? "your agency" : "you"}
                    </span>
                    <span>{total} in total</span>
                  </div>
                  <div className="mt-1 h-1.5 rounded-full bg-slate-100 overflow-hidden" aria-hidden="true">
                    <div className="h-full bg-primary rounded-full" style={{ width: `${pct}%` }} />
                  </div>
                </div>

                {(assignedJobIds.has(posting.dbId) || posting.assignedRecruiter) && (
                  <p className="text-xs text-slate-900 flex items-center gap-1.5">
                    <UserCheck className="w-3.5 h-3.5 text-brand-strong" aria-hidden="true" />
                    {posting.isMine
                      ? "Given to you"
                      : posting.assignedRecruiter
                        ? `With ${posting.assignedRecruiter}`
                        : role === "vendor"
                          ? "Given to your agency, no recruiter yet"
                          : "Given to your agency"}
                  </p>
                )}

                <div className="pt-3 mt-auto border-t border-slate-100 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => sendFor(posting.id)}
                    className="min-h-7 py-1 px-3 text-xs whitespace-nowrap inline-flex items-center gap-1.5 rounded-xl bg-primary text-white hover:bg-primary/90 font-bold transition-colors"
                  >
                    <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
                    Send Candidate
                  </button>
                  <button
                    type="button"
                    onClick={() => setJdPosting(posting)}
                    className="min-h-7 py-1 px-3 text-xs whitespace-nowrap inline-flex items-center gap-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-brand-strong font-bold transition-colors"
                  >
                    <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                    Details
                  </button>
                  <div className="ml-auto">
                    <MoreMenu
                      small
                      items={[
                        { label: "Find From My Candidates", icon: UserSearch, onClick: () => setPoolFor(posting) },
                        { label: "Plan to Find Candidates", icon: Sparkles, onClick: () => setTriagePosting(posting) },
                        { label: "Message Candidates", icon: Megaphone, onClick: () => { setOutreachPosting(posting); setOutreachOpen(true); } },
                        { label: R.assignLabel, icon: UserCheck, onClick: () => openAssign(posting) },
                      ]}
                    />
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {totalPages > 1 && filtered.length > 0 && (
        <div className="flex items-center justify-center sm:justify-between gap-3 bg-white px-5 py-3 rounded-2xl border border-slate-200 shadow-sm">
          <p className="hidden sm:block text-sm text-slate-900">
            Showing <span className="font-semibold">{(currentPage - 1) * itemsPerPage + 1}</span> to{" "}
            <span className="font-semibold">{Math.min(currentPage * itemsPerPage, filtered.length)}</span> of <span className="font-semibold">{filtered.length}</span>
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

      {/* Job details */}
      <SidePanel open={Boolean(jdPosting)} onOpenChange={(o) => !o && setJdPosting(null)} title="Job Details" icon={Briefcase}>
        {jdPosting && (
          <>
            <div className="flex-1 overflow-y-auto p-6 space-y-5 text-sm text-slate-900">
              <div>
                <p className="text-xs font-bold text-brand-strong">
                  {jdPosting.id} • {jdPosting.companyName || "Client Job"}
                </p>
                <h3 className="text-lg font-bold text-slate-900 mt-0.5">{jdPosting.title}</h3>
              </div>
              <dl className="grid grid-cols-2 gap-3 bg-slate-50 p-4 rounded-xl border border-slate-200">
                {[
                  ["Status", statusWord(jdPosting.status)],
                  ["Experience", jdPosting.experience || "Flexible"],
                  ["Location", jdPosting.cityName || "Remote"],
                  ["Candidates So Far", String(jdPosting.metrics?.applied ?? 0)],
                  ["Work Mode", jdPosting.workMode || "Not given"],
                  ["Closes On", jdPosting.endsOn || "Not given"],
                ].map(([k, v]) => (
                  <div key={k}>
                    <dt className="text-xs font-bold">{k}</dt>
                    <dd className="font-semibold">{v}</dd>
                  </div>
                ))}
              </dl>
              <div>
                <h4 className="text-xs font-bold mb-2">Skills Needed</h4>
                <div className="flex flex-wrap gap-1.5">
                  {(jdPosting.skills || []).map((skill: string) => (
                    <span key={skill} className="px-2.5 py-1 bg-blue-50 text-brand-strong text-xs font-bold rounded-lg">
                      {skill}
                    </span>
                  ))}
                </div>
              </div>
              <div>
                <h4 className="text-xs font-bold mb-2">Job Description</h4>
                <p className="whitespace-pre-line leading-relaxed bg-slate-50/60 p-4 rounded-xl border border-slate-200">{jdPosting.description || "This job has no description yet."}</p>
              </div>
            </div>
            <div className="p-4 border-t border-slate-200 flex justify-end gap-2 shrink-0">
              <button type="button" onClick={() => setJdPosting(null)} className="min-h-9 py-1.5 px-4 text-sm rounded-xl font-bold bg-white border border-slate-200 text-slate-900 hover:bg-slate-50">
                Close
              </button>
              <button
                type="button"
                onClick={() => {
                  const code = jdPosting.id;
                  setJdPosting(null);
                  sendFor(code);
                }}
                className="min-h-9 py-1.5 px-4 text-sm rounded-xl font-bold bg-primary text-white hover:bg-primary/90 inline-flex items-center gap-1.5"
              >
                <UserPlus className="w-4 h-4" aria-hidden="true" />
                Send Candidate
              </button>
            </div>
          </>
        )}
      </SidePanel>

      {/* Give the job to a recruiter (or log who is working on it) */}
      <SidePanel open={Boolean(assignFor)} onOpenChange={(o) => !o && setAssignFor(null)} title={R.assignLabel} icon={UserCheck}>
        {assignFor && (
          <>
            <div className="flex-1 overflow-y-auto p-6 space-y-5">
              <p className="text-sm text-slate-900">
                <span className="font-bold">{assignFor.id}</span> - {assignFor.title}
              </p>
              <div>
                <p className="text-sm font-bold text-slate-900 mb-1.5">{role === "vendor" ? "Recruiter" : "Who Is Working on It"} *</p>
                <SearchableSelect
                  value={assignee}
                  onChange={(val) => {
                    setAssignee(val);
                    setAssignError("");
                  }}
                  placeholder={recruiters.length > 0 ? "Select Recruiter..." : "No recruiters set up yet"}
                  options={
                    recruiters.length > 0
                      ? recruiters.map((r) => ({ value: r.id, label: r.full_name }))
                      : [{ value: role === "vendor" ? "Agency Lead" : ctx?.recruiterName || "Me", label: role === "vendor" ? "Agency Lead" : ctx?.recruiterName || "Me" }]
                  }
                  className="h-11"
                />
                {assignError && <p className="text-xs text-rose-700 mt-1">{assignError}</p>}
              </div>
              <label className="block">
                <span className="block text-sm font-bold text-slate-900 mb-1.5">Note (Optional)</span>
                <textarea
                  value={assignNote}
                  onChange={(e) => setAssignNote(e.target.value)}
                  rows={3}
                  placeholder="Anything they should know about this job"
                  className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-primary/20 resize-none"
                />
              </label>
            </div>
            <div className="p-4 border-t border-slate-200 flex justify-end gap-2 shrink-0">
              <button type="button" onClick={() => setAssignFor(null)} className="min-h-9 py-1.5 px-4 text-sm rounded-xl font-bold bg-white border border-slate-200 text-slate-900 hover:bg-slate-50">
                Cancel
              </button>
              <button type="button" disabled={isSaving} onClick={() => void saveAssign()} className="min-h-9 py-1.5 px-4 text-sm rounded-xl font-bold bg-primary text-white hover:bg-primary/90 disabled:opacity-60 inline-flex items-center gap-2">
                {isSaving && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                Save
              </button>
            </div>
          </>
        )}
      </SidePanel>

      <PoolMatchPanel job={poolFor} vendorId={ctx?.vendorId ?? null} onClose={() => setPoolFor(null)} />
      <OutreachPanel open={outreachOpen} onOpenChange={setOutreachOpen} job={outreachPosting} agency={ctx?.agencyName || ""} />
      <AdminTriagePanel
        open={Boolean(triagePosting)}
        onOpenChange={(open) => {
          if (!open) setTriagePosting(null);
        }}
        title={triagePosting ? `Plan to find candidates · ${triagePosting.id}` : "Plan to find candidates"}
        mode="job"
        subject={triagePosting || {}}
        subjectLabel={triagePosting ? `${triagePosting.title} (${triagePosting.companyName || "Client"})` : ""}
        actionLabel="Send Candidate for This Job"
        onApplyAction={() => {
          const code = triagePosting?.id;
          setTriagePosting(null);
          if (code) sendFor(code);
        }}
      />
    </div>
  );
}
