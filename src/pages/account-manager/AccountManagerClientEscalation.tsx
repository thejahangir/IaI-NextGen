import { HelperGroup, useMyCompanyIds } from "../../components/AccountManagerAITools";
import { QuickViewBar, useQuickView } from "../../components/QuickView";
import { useEffect, useState, useMemo, type FormEvent } from "react";
import { motion } from "motion/react";
import { SearchableSelect } from "../../components/SearchableSelect";
import {
  Search,
  Eye,
  Edit2,
  History,
  Calendar,
  MessageSquare,
  Building,
  User,
  RefreshCw,
  AlertCircle,
  Briefcase,
  LayoutGrid,
  List,
  Loader2,
  Sparkles,
  Plus,
  CheckCircle2,
  Clock,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { appendAuditHistory, fetchAuditHistory, fetchEscalationsList, fetchLookupOptions, updateEscalationInDb, type EscalationRecord } from "../../lib/portalData";
import { supabase, type AuditHistoryRow } from "../../../lib/supabase";
import { AdminBriefingCard } from "../../components/SuperAdminAIComponents";
import { useAI } from "../../lib/ai";
import { draftComplaintReply, FIX_LABEL, type ComplaintReply } from "../../components/SuperAdminAITools";
import SidePanel from "../../components/SidePanel";

type AmEscalation = EscalationRecord;
type PanelMode = "view" | "edit" | "history";

const DAY_MS = 86_400_000;

/** Calendar days since the complaint was raised, in local time. */
function daysOpen(esc: AmEscalation) {
  if (!esc.escalatedAt) return 0;
  const raised = new Date(esc.escalatedAt);
  raised.setHours(0, 0, 0, 0);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.max(0, Math.round((today.getTime() - raised.getTime()) / DAY_MS));
}

/** "Open for 3 days", red after a week, amber after 3 days. Solved complaints show nothing. */
function AgeChip({ esc }: { esc: AmEscalation }) {
  if (esc.status === "Resolved") return null;
  const d = daysOpen(esc);
  const tone = d >= 7 ? "bg-rose-50 text-rose-700 border-rose-200" : d >= 3 ? "bg-amber-50 text-amber-800 border-amber-200" : "bg-slate-50 text-slate-900 border-slate-200";
  return (
    <span className={cn("inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-bold rounded-lg border", tone)}>
      <Clock className="w-3 h-3" aria-hidden="true" />
      {d === 0 ? "Opened today" : `Open for ${d} ${d === 1 ? "day" : "days"}`}
    </span>
  );
}

const PRIORITY: Record<string, { label: string; tone: string }> = {
  critical: { label: "Urgent", tone: "bg-rose-600 text-white border-rose-600" },
  high: { label: "High", tone: "bg-rose-50 text-rose-700 border-rose-200" },
  medium: { label: "Medium", tone: "bg-amber-50 text-amber-800 border-amber-200" },
  low: { label: "Low", tone: "bg-slate-50 text-slate-900 border-slate-200" },
};
const PRIORITY_RANK: Record<string, number> = { critical: 0, high: 1, medium: 2, low: 3 };

function PriorityChip({ severity }: { severity: string }) {
  const p = PRIORITY[severity] ?? PRIORITY.medium;
  return <span className={cn("px-2 py-0.5 text-[11px] font-bold rounded-lg border", p.tone)}>{p.label} Priority</span>;
}

const STATUS_COLORS: Record<string, string> = {
  Resolved: "bg-emerald-50 text-emerald-700 border-emerald-200",
  "In Progress": "bg-amber-50 text-amber-800 border-amber-200",
  Open: "bg-rose-50 text-rose-700 border-rose-200",
};

const fieldCls = "w-full bg-white border border-slate-200 rounded-xl px-4 h-[42px] text-sm font-medium focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary";
const today = () => new Date().toISOString().slice(0, 10);

export default function AccountManagerClientEscalation() {
  const [escalations, setEscalations] = useState<AmEscalation[]>([]);
  const [loading, setLoading] = useState(true);
  const [historyRows, setHistoryRows] = useState<AuditHistoryRow[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const triageAI = useAI("Could not draft a reply right now. Please try again.");
  const [triageResult, setTriageResult] = useState<ComplaintReply | null>(null);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);

  // Filter state
  const [searchTerm, setSearchTerm] = useState("");
  const [filterStatus, setFilterStatus] = useState("");
  const [viewMode, setViewMode] = useState<"grid" | "card">("card");

  // Side panel
  const [panelMode, setPanelMode] = useState<PanelMode | null>(null);
  const [selectedEscalation, setSelectedEscalation] = useState<AmEscalation | null>(null);

  // Edit form state
  const [editStatus, setEditStatus] = useState("");
  const [editDate, setEditDate] = useState("");
  const [editComments, setEditComments] = useState("");
  const [saving, setSaving] = useState(false);

  // Raise Escalation form
  const [raiseOpen, setRaiseOpen] = useState(false);
  const [companies, setCompanies] = useState<{ id: string; name: string }[]>([]);
  const [jobs, setJobs] = useState<{ id: string; job_code: string; title: string; company_id: string }[]>([]);
  const [raise, setRaise] = useState({ companyId: "", jobId: "", priority: "medium", followUp: "", comments: "" });
  const [raiseError, setRaiseError] = useState("");

  const loadEscalations = async () => {
    setLoading(true);
    const list = await fetchEscalationsList();
    setEscalations(list);
    setLoading(false);
  };

  useEffect(() => {
    loadEscalations();
  }, []);

  const quick = useQuickView(["open"] as const);
  const myCompanies = useMyCompanyIds(quick.mine);
  const filteredEscalations = useMemo(() => {
    const q = searchTerm.toLowerCase();
    return escalations
      .filter((esc) => {
        const matchSearch = esc.jobCode.toLowerCase().includes(q) || esc.company.toLowerCase().includes(q) || esc.title.toLowerCase().includes(q);
        const matchStatus = filterStatus ? esc.status === filterStatus : true;
        const matchQuick = (quick.show !== "open" || esc.status !== "Resolved") && (!quick.mine || !myCompanies || myCompanies.has(esc.companyId));
        return matchSearch && matchStatus && matchQuick;
      })
      .sort((a, b) => {
        // Not solved first, then the most urgent, then the oldest.
        const solved = Number(a.status === "Resolved") - Number(b.status === "Resolved");
        if (solved) return solved;
        const pr = (PRIORITY_RANK[a.severity] ?? 2) - (PRIORITY_RANK[b.severity] ?? 2);
        if (pr && a.status !== "Resolved") return pr;
        return a.status === "Resolved" ? b.escalatedDate.localeCompare(a.escalatedDate) : a.escalatedDate.localeCompare(b.escalatedDate);
      });
  }, [escalations, searchTerm, filterStatus, quick.show, quick.mine, myCompanies]);

  const openCount = escalations.filter((e) => e.status !== "Resolved").length;
  const oldCount = escalations.filter((e) => e.status !== "Resolved" && daysOpen(e) >= 7).length;

  const showPanel = async (mode: PanelMode, escalation: AmEscalation) => {
    setSelectedEscalation(escalation);
    setPanelMode(mode);
    setTriageResult(null);
    if (mode === "edit") {
      setEditStatus(escalation.status);
      setEditDate(escalation.followUpDate || "");
      setEditComments("");
    }
    if (mode === "history") {
      setHistoryLoading(true);
      setHistoryRows(await fetchAuditHistory("escalation", escalation.id));
      setHistoryLoading(false);
    }
  };

  const closePanel = () => {
    setPanelMode(null);
    setSelectedEscalation(null);
    setTriageResult(null);
  };

  const handleUpdate = async (e: FormEvent) => {
    e.preventDefault();
    if (!editStatus || !selectedEscalation) return;
    setSaving(true);
    const ok = await updateEscalationInDb(selectedEscalation.id, editStatus, editDate, editComments);
    if (ok) {
      await appendAuditHistory({
        entityType: "escalation",
        entityId: selectedEscalation.id,
        statusLabel: editStatus,
        followUpDate: editDate || null,
        notes: editComments.trim() || `Status updated to ${editStatus}.`,
        actorName: "Account Manager",
      });
      await loadEscalations();
      closePanel();
    }
    setSaving(false);
    setNotice(ok ? { ok: true, text: "Escalation updated." } : { ok: false, text: "The update was not saved. Please try again." });
  };

  const openRaise = async () => {
    setRaise({ companyId: "", jobId: "", priority: "medium", followUp: "", comments: "" });
    setRaiseError("");
    setRaiseOpen(true);
    if (companies.length === 0) {
      const l = await fetchLookupOptions();
      setCompanies(l.companies as any[]);
      setJobs(l.jobs as any[]);
    }
  };

  const submitRaise = async (e: FormEvent) => {
    e.preventDefault();
    if (!raise.companyId) return setRaiseError("Choose the client company.");
    if (!raise.comments.trim()) return setRaiseError("Write what went wrong.");
    if (!supabase) return setRaiseError("Not connected. Please try again.");
    setSaving(true);
    const job = jobs.find((j) => j.id === raise.jobId);
    const company = companies.find((c) => c.id === raise.companyId);
    const { data: inserted, error } = await supabase
      .from("client_escalations")
      .insert({
        company_id: raise.companyId,
        job_id: job?.id ?? null,
        job_code: job?.job_code ?? null,
        title: job ? `${job.job_code}: ${job.title}` : `${company?.name ?? "Client"} complaint`,
        description: raise.comments.trim(),
        severity: raise.priority,
        status: "open",
        follow_up_date: raise.followUp || null,
      })
      .select("id")
      .single();
    if (error) {
      setSaving(false);
      return setRaiseError("The escalation was not saved. Please try again.");
    }
    if (inserted?.id) {
      await appendAuditHistory({
        entityType: "escalation",
        entityId: inserted.id,
        statusLabel: "Open",
        followUpDate: raise.followUp || null,
        notes: raise.comments.trim(),
        actorName: "Account Manager",
      });
    }
    await loadEscalations();
    setSaving(false);
    setRaiseOpen(false);
    setNotice({ ok: true, text: "Escalation raised." });
  };

  const runTriageAI = () => {
    if (!selectedEscalation) return;
    setTriageResult(null);
    void triageAI.run(async () => {
      setTriageResult(
        await draftComplaintReply(
          {
            id: selectedEscalation.id,
            title: selectedEscalation.title,
            description: selectedEscalation.description,
            severity: selectedEscalation.severity,
            status: selectedEscalation.status,
            companyId: selectedEscalation.companyId,
            interviewId: selectedEscalation.interviewId || undefined,
          },
          "Could not draft a reply right now. Please try again."
        )
      );
    });
  };

  const actions = (esc: AmEscalation, compact = false) => (
    <div className="flex items-center gap-2">
      <button
        type="button"
        onClick={() => void showPanel("edit", esc)}
        className={cn("py-1 px-3 text-xs min-h-7 inline-flex items-center gap-1.5 rounded-xl font-bold transition-colors", esc.status === "Resolved" ? "bg-slate-100 text-slate-900 hover:bg-slate-200" : "bg-primary text-primary-foreground hover:bg-primary/90")}
      >
        <Edit2 className="w-3.5 h-3.5" aria-hidden="true" /> Update
      </button>
      <button type="button" onClick={() => void showPanel("view", esc)} className="py-1 px-3 text-xs min-h-7 inline-flex items-center gap-1.5 rounded-xl font-bold bg-blue-50 text-brand-strong hover:bg-blue-100 transition-colors">
        <Eye className="w-3.5 h-3.5" aria-hidden="true" /> {compact ? "View" : "Details"}
      </button>
      <button type="button" onClick={() => void showPanel("history", esc)} className="py-1 px-3 text-xs min-h-7 inline-flex items-center gap-1.5 rounded-xl font-bold bg-slate-100 text-slate-900 hover:bg-slate-200 transition-colors">
        <History className="w-3.5 h-3.5" aria-hidden="true" /> History
      </button>
    </div>
  );

  const emptyState = (
    <div className="col-span-full bg-white rounded-2xl border border-slate-200 shadow-sm p-10 text-center">
      <CheckCircle2 className="w-10 h-10 mx-auto text-emerald-500" aria-hidden="true" />
      <p className="mt-3 font-bold text-slate-900">{escalations.length === 0 || openCount === 0 ? "No open complaints. Nice." : "No escalations match these filters."}</p>
      <p className="text-sm text-slate-900 mt-1">
        {escalations.length === 0 || openCount === 0 ? "When a client raises a problem, add it here so it gets followed up." : "Try another status or clear the search."}
      </p>
      <button type="button" onClick={() => void openRaise()} className="mt-4 min-h-9 py-1.5 px-4 text-sm inline-flex items-center gap-2 bg-primary text-primary-foreground font-bold rounded-xl hover:bg-primary/90 transition-colors">
        <Plus className="w-4 h-4" aria-hidden="true" /> Raise Escalation
      </button>
    </div>
  );

  return (
    <div className="w-full space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold font-heading text-foreground">Client Escalations</h1>
          <p className="text-slate-900 mt-1">
            {loading ? "Loading..." : openCount === 0 ? "No open complaints right now." : `${openCount} open${oldCount ? `, ${oldCount} older than a week` : ""}. The oldest are at the top.`}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => void openRaise()} className="min-h-9 py-1.5 px-4 text-sm inline-flex items-center gap-2 bg-primary text-primary-foreground font-bold rounded-xl hover:bg-primary/90 transition-colors">
            <Plus className="w-4 h-4" aria-hidden="true" /> Raise Escalation
          </button>
          <div className="flex items-center gap-1 bg-white p-1 rounded-xl border border-slate-200 shadow-sm" role="group" aria-label="View">
            <button
              type="button"
              onClick={() => setViewMode("card")}
              aria-pressed={viewMode === "card"}
              className={cn("w-7 h-7 rounded-lg transition-colors flex items-center justify-center", viewMode === "card" ? "bg-slate-100 text-slate-900" : "text-slate-900 hover:text-brand-strong hover:bg-slate-50")}
              title="Card View"
            >
              <LayoutGrid className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode("grid")}
              aria-pressed={viewMode === "grid"}
              className={cn("w-7 h-7 rounded-lg transition-colors flex items-center justify-center", viewMode === "grid" ? "bg-slate-100 text-slate-900" : "text-slate-900 hover:text-brand-strong hover:bg-slate-50")}
              title="List View"
            >
              <List className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {notice && (
        <p role="status" className={cn("flex items-center justify-between gap-3 rounded-xl border px-4 py-2.5 text-sm font-medium", notice.ok ? "bg-emerald-50 border-emerald-200 text-emerald-800" : "bg-rose-50 border-rose-200 text-rose-700")}>
          {notice.text}
          <button type="button" onClick={() => setNotice(null)} className="min-h-7 py-1 px-3 text-xs font-bold rounded-xl hover:bg-white/60">Dismiss</button>
        </p>
      )}

      <HelperGroup>
        <AdminBriefingCard
          title="Summary of client escalations"
          subtitle="See open client problems, companies with repeat issues, and what to fix first."
          scope="Account Manager Client Escalations"
          summaryData={{
            total: escalations.length,
            open: escalations.filter((e) => e.status === "Open").length,
            inProgress: escalations.filter((e) => e.status === "In Progress").length,
            resolved: escalations.filter((e) => e.status === "Resolved").length,
            olderThanAWeek: oldCount,
            openTitles: escalations.filter((e) => e.status !== "Resolved").slice(0, 6).map((e) => `${e.company}: ${e.title}`),
          }}
          buttonLabel="Check Open Issues"
        />
      </HelperGroup>

      {/* Filter Panel */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm flex flex-wrap gap-3 items-center">
        <div className="relative w-full sm:w-64 shrink-0">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-900" />
          <input
            type="text"
            placeholder="Search job code or company..."
            aria-label="Search job code or company"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="pl-9 pr-4 py-2.5 w-full bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all"
          />
        </div>

        <div className="relative w-full sm:w-48 shrink-0">
          <SearchableSelect
            value={filterStatus}
            onChange={setFilterStatus}
            placeholder="Status"
            options={[
              { value: "", label: "All Statuses" },
              { value: "Open", label: "Open" },
              { value: "In Progress", label: "In Progress" },
              { value: "Resolved", label: "Resolved" },
            ]}
            className="h-[42px]"
          />
        </div>

        <div className="flex gap-2 w-full sm:w-auto shrink-0 ml-auto">
          {(searchTerm || filterStatus) && (
            <button
              type="button"
              onClick={() => {
                setSearchTerm("");
                setFilterStatus("");
              }}
              className="min-h-9 py-1.5 px-4 text-sm font-bold rounded-xl border border-slate-200 bg-white text-slate-900 hover:bg-slate-50 transition-colors"
            >
              Clear Filters
            </button>
          )}
          <button
            type="button"
            onClick={() => void loadEscalations()}
            className="w-9 h-9 shrink-0 bg-slate-100 text-slate-900 hover:bg-slate-200 hover:text-brand-strong rounded-xl flex justify-center items-center transition-colors"
            title="Reload"
            aria-label="Reload"
          >
            <RefreshCw className={cn("w-4 h-4", loading && "animate-spin")} />
          </button>
        </div>
      </div>

      <QuickViewBar kind="list" show={quick.show} count={filteredEscalations.length} onClear={quick.clear} />

      {/* Main Content Area */}
      {loading && escalations.length === 0 ? (
        <div className="py-12 flex items-center justify-center gap-2 text-sm text-slate-900">
          <Loader2 className="w-4 h-4 animate-spin text-primary" /> Loading escalations...
        </div>
      ) : filteredEscalations.length === 0 ? (
        emptyState
      ) : viewMode === "grid" ? (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm whitespace-nowrap">
              <thead className="bg-slate-50 text-slate-900 font-bold border-b border-slate-200">
                <tr>
                  <th className="px-6 py-4">Job Code</th>
                  <th className="px-6 py-4">Company</th>
                  <th className="px-6 py-4">Priority</th>
                  <th className="px-6 py-4">Status</th>
                  <th className="px-6 py-4">Age</th>
                  <th className="px-6 py-4">Follow Up</th>
                  <th className="px-6 py-4">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredEscalations.map((esc) => (
                  <tr key={esc.id} className="hover:bg-slate-50/50 transition-colors">
                    <td className="px-6 py-4 font-semibold text-slate-900">{esc.jobCode}</td>
                    <td className="px-6 py-4 font-medium text-slate-900">
                      <div className="flex items-center gap-2">
                        <Building className="w-4 h-4 text-slate-900" />
                        {esc.company}
                      </div>
                    </td>
                    <td className="px-6 py-4"><PriorityChip severity={esc.severity} /></td>
                    <td className="px-6 py-4">
                      <span className={cn("px-2.5 py-1 text-xs font-bold rounded-lg border", STATUS_COLORS[esc.status])}>{esc.status}</span>
                    </td>
                    <td className="px-6 py-4">{esc.status === "Resolved" ? <span className="text-xs text-slate-900">Solved</span> : <AgeChip esc={esc} />}</td>
                    <td className="px-6 py-4 font-medium text-slate-900">{esc.followedUpDate || "Not set"}</td>
                    <td className="px-6 py-4">{actions(esc, true)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
          {filteredEscalations.map((esc) => (
            <motion.div
              key={esc.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className={cn(
                "bg-white rounded-2xl border shadow-sm hover:shadow-md transition-shadow overflow-hidden flex flex-col",
                esc.status !== "Resolved" && daysOpen(esc) >= 7 ? "border-rose-200" : "border-slate-200"
              )}
            >
              <div className="p-5 flex-1 space-y-3">
                <div className="flex justify-between items-start gap-3">
                  <div className="min-w-0">
                    <h3 className="font-bold text-slate-900 text-base">{esc.jobCode}</h3>
                    <p className="flex items-center gap-1.5 text-sm font-medium text-slate-900 mt-0.5">
                      <Building className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{esc.company}</span>
                    </p>
                  </div>
                  <span className={cn("px-2.5 py-1 text-[11px] font-bold rounded-lg border shrink-0", STATUS_COLORS[esc.status])}>{esc.status}</span>
                </div>

                <div className="flex flex-wrap gap-2">
                  <PriorityChip severity={esc.severity} />
                  <AgeChip esc={esc} />
                </div>

                <div className="bg-slate-50 rounded-xl p-3 border border-slate-100">
                  <p className="text-sm font-medium text-slate-900 line-clamp-2">{esc.comments || "No details written."}</p>
                </div>

                <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-900">
                  <span className="inline-flex items-center gap-1"><User className="w-3.5 h-3.5" aria-hidden="true" /> {esc.escalatedBy}</span>
                  <span className="inline-flex items-center gap-1"><Calendar className="w-3.5 h-3.5" aria-hidden="true" /> Follow up {esc.followedUpDate || "not set"}</span>
                </div>
              </div>

              <div className="px-5 py-3 border-t border-slate-100">{actions(esc)}</div>
            </motion.div>
          ))}
        </div>
      )}

      {/* Details, Update and History in one side panel */}
      <SidePanel
        open={!!panelMode && !!selectedEscalation}
        onOpenChange={(o) => !o && closePanel()}
        title={panelMode === "edit" ? "Update Escalation" : panelMode === "history" ? "Escalation History" : "Escalation Details"}
        icon={panelMode === "edit" ? Edit2 : panelMode === "history" ? History : Eye}
      >
        {selectedEscalation && panelMode && (
          <div className="flex-1 flex flex-col min-h-0">
            <div className="px-6 pt-4 pb-3 border-b border-slate-100 space-y-3">
              <div>
                <p className="font-bold text-slate-900">{selectedEscalation.jobCode} • {selectedEscalation.company}</p>
                <div className="flex flex-wrap gap-2 mt-1.5">
                  <span className={cn("px-2 py-0.5 text-[11px] font-bold rounded-lg border", STATUS_COLORS[selectedEscalation.status])}>{selectedEscalation.status}</span>
                  <PriorityChip severity={selectedEscalation.severity} />
                  <AgeChip esc={selectedEscalation} />
                </div>
              </div>
              <div role="tablist" aria-label="Escalation" className="flex gap-1 bg-slate-100 p-1 rounded-xl">
                {(["view", "edit", "history"] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    role="tab"
                    aria-selected={panelMode === m}
                    onClick={() => void showPanel(m, selectedEscalation)}
                    className={cn("flex-1 min-h-7 py-1 px-3 text-xs font-bold rounded-lg transition-colors", panelMode === m ? "bg-white text-slate-900 shadow-sm" : "text-slate-900 hover:bg-white/60")}
                  >
                    {m === "view" ? "Details" : m === "edit" ? "Update" : "History"}
                  </button>
                ))}
              </div>
            </div>

            {panelMode === "view" && (
              <div className="p-6 overflow-y-auto space-y-5">
                <dl className="grid grid-cols-2 gap-5 text-sm">
                  {[
                    { icon: Briefcase, k: "Job Code", v: selectedEscalation.jobCode },
                    { icon: Building, k: "Company", v: selectedEscalation.company },
                    { icon: User, k: "Raised By", v: selectedEscalation.escalatedBy },
                    { icon: Calendar, k: "Raised On", v: selectedEscalation.escalatedDate },
                    { icon: Calendar, k: "Follow Up", v: selectedEscalation.followedUpDate || "Not set" },
                    { icon: AlertCircle, k: "Priority", v: (PRIORITY[selectedEscalation.severity] ?? PRIORITY.medium).label },
                  ].map((r) => (
                    <div key={r.k}>
                      <dt className="text-xs font-bold text-slate-900 flex items-center gap-1.5"><r.icon className="w-3.5 h-3.5" aria-hidden="true" /> {r.k}</dt>
                      <dd className="font-semibold text-slate-900 mt-0.5">{r.v}</dd>
                    </div>
                  ))}
                </dl>
                <div className="pt-4 border-t border-slate-100">
                  <p className="text-xs font-bold text-slate-900 flex items-center gap-1.5 mb-2"><MessageSquare className="w-3.5 h-3.5" /> What Happened</p>
                  <div className="bg-slate-50 border border-slate-100 p-4 rounded-xl text-sm font-medium text-slate-900 leading-relaxed">{selectedEscalation.comments || "No details written."}</div>
                </div>
                {selectedEscalation.status !== "Resolved" && (
                  <button type="button" onClick={() => void showPanel("edit", selectedEscalation)} className="w-full min-h-9 py-1.5 px-4 text-sm font-bold rounded-xl bg-primary text-primary-foreground hover:bg-primary/90 transition-colors">
                    Update This Escalation
                  </button>
                )}
              </div>
            )}

            {panelMode === "edit" && (
              <form onSubmit={handleUpdate} className="flex-1 flex flex-col min-h-0">
                <div className="p-6 overflow-y-auto space-y-5 flex-1">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <label className="text-sm font-bold text-slate-900">Status</label>
                      <SearchableSelect
                        value={editStatus}
                        onChange={setEditStatus}
                        placeholder="Select Status"
                        options={[
                          { value: "Open", label: "Open" },
                          { value: "In Progress", label: "In Progress" },
                          { value: "Resolved", label: "Resolved" },
                        ]}
                        className="h-[42px]"
                      />
                    </div>
                    <div className="space-y-2">
                      <label htmlFor="esc-follow" className="text-sm font-bold text-slate-900">Next Follow Up</label>
                      <input id="esc-follow" type="date" value={editDate} onChange={(e) => setEditDate(e.target.value)} className={fieldCls} required={editStatus !== "Resolved"} />
                    </div>
                  </div>
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <label htmlFor="esc-notes" className="text-sm font-bold text-slate-900">Notes</label>
                      <button
                        type="button"
                        onClick={runTriageAI}
                        disabled={triageAI.loading}
                        className="min-h-7 py-1 px-3 text-xs inline-flex items-center gap-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-brand-strong font-bold transition-colors disabled:opacity-60"
                      >
                        {triageAI.loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                        {triageAI.loading ? "Drafting..." : "Check and Reply to Client"}
                      </button>
                    </div>
                    {triageAI.error && <p role="alert" className="text-xs font-medium text-rose-600">{triageAI.error}</p>}
                    {triageResult && !triageAI.error && (
                      <div className="rounded-xl bg-blue-50/70 border border-blue-100 p-3.5 space-y-2 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-brand-strong">Suggested Priority: {triageResult.severitySuggestion}</span>
                          <button type="button" onClick={() => setEditComments(triageResult.clientReplyDraft)} className="min-h-7 py-1 px-3 text-xs rounded-xl bg-brand text-white font-bold hover:bg-brand/90">
                            Use Draft
                          </button>
                        </div>
                        <p className="text-slate-900"><span className="font-bold">Likely cause:</span> {triageResult.rootCause}</p>
                        <p className="text-slate-900"><span className="font-bold">Suggested fix:</span> {FIX_LABEL[triageResult.fix]}</p>
                        <p className="text-slate-900 italic">"{triageResult.clientReplyDraft}"</p>
                        {triageResult.nextSteps.length > 0 && (
                          <ul className="list-disc pl-4 text-slate-900 space-y-0.5">
                            {triageResult.nextSteps.map((step, i) => <li key={i}>{step}</li>)}
                          </ul>
                        )}
                        <p className="text-slate-900">Looks at the interview, earlier complaints from this company and the latest updates. Names and contact details are taken out.</p>
                      </div>
                    )}
                    <textarea
                      id="esc-notes"
                      value={editComments}
                      onChange={(e) => setEditComments(e.target.value)}
                      placeholder="What did you find, or how was it solved?"
                      rows={5}
                      className="w-full bg-white border border-slate-200 rounded-xl px-4 py-3 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary resize-none"
                      required
                    />
                  </div>
                </div>
                <div className="px-6 py-4 border-t border-slate-100 flex gap-3 justify-end">
                  <button type="button" onClick={closePanel} className="min-h-9 py-1.5 px-4 text-sm font-bold text-slate-900 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl transition-colors">
                    Cancel
                  </button>
                  <button type="submit" disabled={saving} className="min-h-9 py-1.5 px-4 text-sm font-bold text-white bg-primary hover:bg-primary/90 rounded-xl transition-colors disabled:opacity-60 inline-flex items-center gap-2">
                    {saving && <Loader2 className="w-4 h-4 animate-spin" />} Save Update
                  </button>
                </div>
              </form>
            )}

            {panelMode === "history" && (
              <div className="p-6 overflow-y-auto">
                {historyLoading ? (
                  <div className="py-10 flex items-center justify-center gap-2 text-slate-900 text-sm">
                    <Loader2 className="w-4 h-4 animate-spin text-primary" /> Loading history...
                  </div>
                ) : historyRows.length === 0 ? (
                  <div className="py-10 text-center text-sm text-slate-900">No updates on this escalation yet.</div>
                ) : (
                  <ol className="space-y-5">
                    {historyRows.map((item) => (
                      <li key={item.id} className="relative pl-6 pb-5 border-l-2 border-slate-100 last:border-transparent last:pb-0">
                        <div className="absolute left-[-9px] top-0 w-4 h-4 rounded-full bg-white border-4 border-blue-100" />
                        <div className="bg-slate-50 border border-slate-100 rounded-2xl p-4">
                          <div className="flex items-center justify-between gap-2 mb-2">
                            <span className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                              <Calendar className="w-3.5 h-3.5" /> {new Date(item.created_at).toLocaleString()}
                            </span>
                            <span className={cn("px-2 py-0.5 text-[11px] font-bold rounded-lg border", STATUS_COLORS[item.status_label] ?? "bg-amber-50 text-amber-800 border-amber-200")}>
                              {item.status_label}
                            </span>
                          </div>
                          <p className="text-sm text-slate-900 font-medium leading-relaxed">{item.notes}</p>
                          {item.actor_name && <p className="text-xs text-slate-900 mt-1">By {item.actor_name}</p>}
                        </div>
                      </li>
                    ))}
                  </ol>
                )}
              </div>
            )}
          </div>
        )}
      </SidePanel>

      {/* Raise Escalation */}
      <SidePanel open={raiseOpen} onOpenChange={setRaiseOpen} title="Raise Escalation" icon={AlertCircle}>
        <form onSubmit={submitRaise} className="flex-1 flex flex-col min-h-0">
          <div className="p-6 overflow-y-auto space-y-4 flex-1">
            <p className="text-sm text-slate-900">Add a problem a client told you about, so it is tracked until it is solved.</p>
            <div className="space-y-2">
              <label className="text-sm font-bold text-slate-900">Client Company</label>
              <SearchableSelect
                value={raise.companyId}
                onChange={(v) => setRaise((r) => ({ ...r, companyId: v, jobId: "" }))}
                placeholder={companies.length ? "Choose a company" : "Loading..."}
                options={companies.map((c) => ({ value: c.id, label: c.name }))}
                className="h-[42px]"
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-bold text-slate-900">Job (Optional)</label>
              <SearchableSelect
                value={raise.jobId}
                onChange={(v) => setRaise((r) => ({ ...r, jobId: v }))}
                placeholder={raise.companyId ? "Choose a job" : "Choose a company first"}
                options={[{ value: "", label: "No particular job" }, ...jobs.filter((j) => j.company_id === raise.companyId).map((j) => ({ value: j.id, label: `${j.job_code} • ${j.title}` }))]}
                className="h-[42px]"
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="text-sm font-bold text-slate-900">Priority</label>
                <SearchableSelect
                  value={raise.priority}
                  onChange={(v) => setRaise((r) => ({ ...r, priority: v }))}
                  options={[
                    { value: "critical", label: "Urgent" },
                    { value: "high", label: "High" },
                    { value: "medium", label: "Medium" },
                    { value: "low", label: "Low" },
                  ]}
                  className="h-[42px]"
                />
              </div>
              <div className="space-y-2">
                <label htmlFor="raise-follow" className="text-sm font-bold text-slate-900">Follow Up On</label>
                <input id="raise-follow" type="date" min={today()} value={raise.followUp} onChange={(e) => setRaise((r) => ({ ...r, followUp: e.target.value }))} className={fieldCls} />
              </div>
            </div>
            <div className="space-y-2">
              <label htmlFor="raise-notes" className="text-sm font-bold text-slate-900">What Went Wrong</label>
              <textarea
                id="raise-notes"
                value={raise.comments}
                onChange={(e) => setRaise((r) => ({ ...r, comments: e.target.value }))}
                rows={5}
                placeholder="For example: the interviewer joined 20 minutes late."
                className="w-full bg-white border border-slate-200 rounded-xl px-4 py-3 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary resize-none"
              />
            </div>
            {raiseError && <p role="alert" className="text-sm font-medium text-rose-600">{raiseError}</p>}
          </div>
          <div className="px-6 py-4 border-t border-slate-100 flex gap-3 justify-end">
            <button type="button" onClick={() => setRaiseOpen(false)} className="min-h-9 py-1.5 px-4 text-sm font-bold text-slate-900 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl transition-colors">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="min-h-9 py-1.5 px-4 text-sm font-bold text-white bg-primary hover:bg-primary/90 rounded-xl transition-colors disabled:opacity-60 inline-flex items-center gap-2">
              {saving && <Loader2 className="w-4 h-4 animate-spin" />} Raise Escalation
            </button>
          </div>
        </form>
      </SidePanel>
    </div>
  );
}
