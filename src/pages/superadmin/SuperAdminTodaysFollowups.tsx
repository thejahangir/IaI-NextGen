import { QuickViewBar, useQuickView } from "../../components/QuickView";
import { useEffect, useMemo, useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import { ConfirmDeleteButton, useUndoDelete } from "../../components/UndoDelete";
import { Search, RotateCcw, Pencil, History, Trash2, CalendarCheck, CalendarIcon, X, Loader2, Sparkles, Check } from "lucide-react";
import { MoreMenu } from "../../components/MoreMenu";
import { SearchableSelect } from "../../components/SearchableSelect";
import { getStatusBadgeClasses } from "../../../lib/utils";
import { supabase, unwrapRel, toLocalDateString, type AuditHistoryRow, type FollowUpStatus } from "../../../lib/supabase";
import { appendAuditHistory, fetchAuditHistory } from "../../lib/portalData";
import { AdminBriefingCard } from "../../components/SuperAdminAIComponents";
import { callAI, useAI } from "../../lib/ai";
import { FollowupPlanCard } from "../../components/SuperAdminAITools";

import { HelperGroup } from "../../components/AccountManagerAITools";
type FollowUpView = {
  id: string;
  entityType: string;
  candidateName: string;
  email: string;
  mobile: string;
  status: string;
  rawStatus: FollowUpStatus;
  followUpDate: string;
  company: string;
  jobCode: string;
  updatedOn: string;
  notes: string;
  title: string;
  personName: string;
};

const STATUS_OPTIONS = ["Pending", "Completed"];

export default function SuperAdminTodaysFollowups() {
  const quick = useQuickView(["late"] as const);
  const [tab, setTab] = useState<"overdue" | "today" | "upcoming" | "done" | "all">(quick.show ? "all" : "today");
  const [doneError, setDoneError] = useState("");
  const [undoError, setUndoError] = useState("");
  const { remove, isHidden, toast } = useUndoDelete(setUndoError);
  const [data, setData] = useState<FollowUpView[]>([]);
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState({
    fromDate: "",
    toDate: ""
  });
  const [appliedFilters, setAppliedFilters] = useState({
    fromDate: "",
    toDate: ""
  });

  // Modal states
  const [showEditModal, setShowEditModal] = useState(false);
  const [showHistoryModal, setShowHistoryModal] = useState(false);
  
  const [selectedItem, setSelectedItem] = useState<FollowUpView | null>(null);
  const [historyRows, setHistoryRows] = useState<AuditHistoryRow[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const coachAI = useAI("Could not generate an outreach script right now. Please try again.");
  const [coachResult, setCoachResult] = useState<{
    urgencyLevel: string;
    reason: string;
    outreachScript: string;
    nextStep: string;
  } | null>(null);
  
  const [editForm, setEditForm] = useState({
    status: "",
    nextFollowUpDate: "",
    comments: ""
  });

  const loadFollowUps = async () => {
    if (!supabase) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const [fuRes, candRes, compRes, escRes] = await Promise.all([
      supabase
        .from("follow_ups")
        .select("id, entity_type, entity_id, title, notes, due_date, status, created_at, assignee:iai_users(full_name)")
        .order("due_date", { ascending: true }),
      supabase.from("candidates").select("id, full_name, email, phone, company:companies(name)"),
      supabase.from("companies").select("id, name, email"),
      supabase.from("client_escalations").select("id, title, company:companies(name)"),
    ]);

    const candMap = new Map<string, any>();
    for (const c of candRes.data ?? []) candMap.set(c.id, c);

    const compMap = new Map<string, any>();
    for (const c of compRes.data ?? []) compMap.set(c.id, c);

    const escMap = new Map<string, any>();
    for (const e of escRes.data ?? []) escMap.set(e.id, e);

    if (!fuRes.error && fuRes.data) {
      const mapped: FollowUpView[] = fuRes.data.map((row: any) => {
        let subjectName = row.title;
        let email = "—";
        let mobile = "—";
        let companyName = "Direct";
        let personName = "";

        if (row.entity_type === "candidate") {
          const c = candMap.get(row.entity_id);
          if (c) {
            subjectName = `${c.full_name} (${row.title})`;
            personName = c.full_name ?? "";
            email = c.email ?? "—";
            mobile = c.phone ?? "—";
            const comp = unwrapRel<any>(c.company);
            companyName = comp?.name ?? "Direct";
          }
        } else if (row.entity_type === "company") {
          const comp = compMap.get(row.entity_id);
          if (comp) {
            subjectName = row.title;
            email = comp.email ?? "—";
            companyName = comp.name;
          }
        } else if (row.entity_type === "escalation") {
          const esc = escMap.get(row.entity_id);
          if (esc) {
            const comp = unwrapRel<any>(esc.company);
            subjectName = row.title;
            companyName = comp?.name ?? "Escalation";
          }
        }

        const rawStatus = row.status as FollowUpStatus;
        return {
          id: row.id,
          entityType: row.entity_type,
          candidateName: subjectName,
          email,
          mobile,
          status: rawStatus === "completed" ? "Completed" : "Pending",
          rawStatus,
          followUpDate: row.due_date,
          company: companyName,
          jobCode: row.entity_type.toUpperCase(),
          updatedOn: row.created_at ? row.created_at.slice(0, 10) : row.due_date,
          notes: row.notes ?? "",
          title: row.title ?? "",
          personName,
        };
      });
      setData(mapped);
    }
    setLoading(false);
  };

  useEffect(() => {
    loadFollowUps();
  }, []);

  const filteredData = useMemo(() => {
    return data.filter((item) => {
      if (appliedFilters.fromDate && item.followUpDate < appliedFilters.fromDate) return false;
      if (appliedFilters.toDate && item.followUpDate > appliedFilters.toDate) return false;
      return true;
    });
  }, [data, appliedFilters]);

  const handleSearch = () => {
    setAppliedFilters({ ...filters });
  };
  // The list updates as soon as a filter changes.
  useEffect(() => {
    handleSearch();
  }, [filters]); // eslint-disable-line react-hooks/exhaustive-deps


  const handleReset = () => {
    setFilters({ fromDate: "", toDate: "" });
    setAppliedFilters({ fromDate: "", toDate: "" });
  };

  const handleEditSave = async () => {
    if (!editForm.status || !selectedItem) return;

    const nextStatus: FollowUpStatus = editForm.status === "Completed" ? "completed" : "pending";
    const nextDate = editForm.nextFollowUpDate || selectedItem.followUpDate;
    if (supabase) {
      const { error } = await supabase
        .from("follow_ups")
        .update({
          status: nextStatus,
          due_date: nextDate,
          notes: editForm.comments.trim() || selectedItem.notes || null,
        })
        .eq("id", selectedItem.id);
      if (error) return;
      await appendAuditHistory({
        entityType: "follow_up",
        entityId: selectedItem.id,
        statusLabel: editForm.status,
        followUpDate: nextDate,
        notes: editForm.comments.trim() || `Follow-up marked ${editForm.status}.`,
        actorName: "SuperAdmin",
      });
      await loadFollowUps();
    }
    
    setShowEditModal(false);
    setSelectedItem(null);
    setCoachResult(null);
  };

  const openFollowUpHistory = async (item: FollowUpView) => {
    setSelectedItem(item);
    setShowHistoryModal(true);
    setHistoryLoading(true);
    const rows = await fetchAuditHistory("follow_up", item.id);
    setHistoryRows(rows);
    setHistoryLoading(false);
  };

  const runFollowUpCoach = () => {
    if (!selectedItem) return;
    setCoachResult(null);
    void coachAI.run(async () => {
      const res = await callAI(
        {
          followupCoach: {
            entityType: selectedItem.entityType,
            title: selectedItem.candidateName,
            notes: selectedItem.notes,
            dueDate: selectedItem.followUpDate,
            status: selectedItem.status,
          },
        },
        "Could not generate an outreach script right now. Please try again."
      );
      if (res.followupCoach) setCoachResult(res.followupCoach);
    });
  };

  // Delete at once, with a few seconds to undo.
  const deleteRow = (row: any) =>
    remove(row.id, row.candidateName || "this item", async () => {
      if (!supabase) return false;
      const { error } = await supabase.from("follow_ups").delete().eq("id", row.id);
      if (error) return false;
      await loadFollowUps();
      return true;
    });

  const today = toLocalDateString(new Date());
  const tabOf = (i: (typeof data)[number]) =>
    i.status === "Completed" ? "done" : i.followUpDate < today ? "overdue" : i.followUpDate === today ? "today" : "upcoming";
  const visible = filteredData.filter((x) => !isHidden(x.id));
  const shown = visible.filter(
    (i) => (tab === "all" || tabOf(i) === tab) && (quick.show !== "late" || tabOf(i) === "overdue" || tabOf(i) === "today")
  );
  const TABS = [
    { id: "overdue" as const, label: "Late" },
    { id: "today" as const, label: "Today" },
    { id: "upcoming" as const, label: "Coming Up" },
    { id: "done" as const, label: "Done" },
    { id: "all" as const, label: "All" },
  ];

  // One click to close a follow-up.
  const markDone = async (item: (typeof data)[number]) => {
    if (!supabase) return;
    setDoneError("");
    const { error } = await supabase.from("follow_ups").update({ status: "completed" }).eq("id", item.id);
    if (error) {
      setDoneError("Could not mark this follow-up as done. Please try again.");
      return;
    }
    await appendAuditHistory({ entityType: "follow_up", entityId: item.id, statusLabel: "Completed", notes: "Marked as done" });
    await loadFollowUps();
  };
  const editItem = (item: (typeof data)[number]) => {
    setSelectedItem(item);
    setEditForm({ status: item.status, nextFollowUpDate: item.followUpDate, comments: "" });
    setShowEditModal(true);
  };
  const rowButtons = (item: (typeof data)[number]) => (
    <>
      {item.status !== "Completed" && (
        <button
          type="button"
          onClick={() => void markDone(item)}
          aria-label={`Mark done: ${item.candidateName}`}
          className="min-h-7 py-1 px-3 text-xs whitespace-nowrap inline-flex items-center gap-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-bold transition-colors"
        >
          <Check className="w-3.5 h-3.5" aria-hidden="true" />
          Mark Done
        </button>
      )}
      <MoreMenu
        small
        up={false}
        items={[
          { label: "Change Status or Date", icon: Pencil, onClick: () => editItem(item) },
          { label: "Status History", icon: History, onClick: () => void openFollowUpHistory(item) },
        ]}
      />
      <ConfirmDeleteButton small label={item.candidateName || "this item"} onConfirm={() => deleteRow(item)} />
    </>
  );
  const lateClass = (item: (typeof data)[number]) => (tabOf(item) === "overdue" ? "text-rose-700 font-bold" : "text-slate-900 font-medium");

  return (
    <div className="w-full space-y-6 pb-8 relative">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold font-heading text-foreground">Today's Follow-Ups</h1>
          <p className="text-slate-900 mt-1 text-sm">Calls and checks the team promised to make. Late ones come first.</p>
        </div>
      </div>

      <HelperGroup>
        <AdminBriefingCard
          title="Which follow-ups first"
          subtitle="Puts follow-ups in order of how urgent they are and shows the overdue ones."
          scope="Today's Follow-ups Queue"
          summaryData={{
            total: filteredData.length,
            pending: filteredData.filter((d) => d.status === "Pending").length,
            completed: filteredData.filter((d) => d.status === "Completed").length,
            // No candidate names: only the date, status and job.
            items: filteredData.slice(0, 12).map((d, n) => ({ title: `Follow-up ${n + 1}`, due: d.followUpDate, status: d.status, type: d.jobCode })),
          }}
          buttonLabel="Sort by Urgency"
        />

        <FollowupPlanCard
          items={data
            .filter((f) => f.rawStatus === "pending")
            .map((f) => ({ id: f.id, kind: f.entityType, label: f.candidateName, title: f.title, notes: f.notes, personName: f.personName, dueDate: f.followUpDate }))}
        />
      </HelperGroup>

      <div role="tablist" aria-label="Show follow-ups" className="flex flex-wrap gap-2">
        {TABS.map((t) => {
          const n = visible.filter((i) => t.id === "all" || tabOf(i) === t.id).length;
          const on = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={on}
              onClick={() => setTab(t.id)}
              className={`min-h-9 py-1.5 px-4 text-sm rounded-xl font-bold border transition-colors ${on ? "bg-primary text-white border-primary" : t.id === "overdue" && n > 0 ? "bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100" : "bg-white text-slate-900 border-slate-200 hover:bg-slate-50"}`}
            >
              {t.label} ({n})
            </button>
          );
        })}
      </div>

      {doneError && (
        <div role="alert" className="px-4 py-3 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-sm font-medium">
          {doneError}
        </div>
      )}

      {/* Date Range Selection Panel */}
      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="relative bg-white rounded-2xl shadow-sm border border-border/50 hover:shadow-lg hover:border-primary/20 transition-all duration-300"
      >
        <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-primary/10 via-primary/40 to-primary/10 opacity-0 group-hover:opacity-100 transition-opacity duration-500 rounded-t-2xl" />
        
        <div className="p-4 flex flex-col sm:flex-row items-end justify-between gap-4">
          <div className="flex flex-col sm:flex-row gap-4 w-full sm:w-auto">
            <div className="space-y-2 w-full sm:w-48">
              <label htmlFor="fu-from" className="text-sm font-bold text-slate-900 ml-1">From Date</label>
              <input 
                id="fu-from"
                type="date" 
                value={filters.fromDate}
                onChange={(e) => setFilters({ ...filters, fromDate: e.target.value })}
                className="w-full h-10 px-4 bg-secondary/40 border border-border/50 rounded-xl text-sm font-medium focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all text-foreground"
              />
            </div>
            <div className="space-y-2 w-full sm:w-48">
              <label htmlFor="fu-to" className="text-sm font-bold text-slate-900 ml-1">To Date</label>
              <input 
                id="fu-to"
                type="date" 
                value={filters.toDate}
                onChange={(e) => setFilters({ ...filters, toDate: e.target.value })}
                className="w-full h-10 px-4 bg-secondary/40 border border-border/50 rounded-xl text-sm font-medium focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all text-foreground"
              />
            </div>
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            <button
            type="button"
            onClick={handleReset}
            className="min-h-9 py-1.5 px-4 text-sm inline-flex items-center justify-center gap-2 bg-white border border-slate-200 text-slate-900 font-bold rounded-xl hover:bg-slate-50 transition-colors shrink-0"
          >
            <RotateCcw className="w-4 h-4" aria-hidden="true" />
            Clear Filters
          </button>
          </div>
        </div>
      </motion.div>

      <QuickViewBar kind="list" show={quick.show} count={shown.length} onClear={quick.clear} />

      {/* Data Grid */}
      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.1 }}
        className="bg-white rounded-2xl border border-border/50 shadow-sm"
      >
        {loading ? (
          <div className="p-16 flex flex-col items-center justify-center text-center gap-3">
            <Loader2 className="w-7 h-7 animate-spin text-primary" />
            <p className="text-sm text-muted-foreground font-medium">Loading follow-ups...</p>
          </div>
        ) : shown.length === 0 ? (
          <div className="p-16 flex flex-col items-center justify-center text-center">
            <div className="w-16 h-16 bg-secondary rounded-full flex items-center justify-center mb-4">
              <CalendarCheck className="w-8 h-8 text-slate-400" aria-hidden="true" />
            </div>
            <h2 className="text-lg font-bold text-slate-900 mb-2">{tab === "overdue" ? "Nothing is late" : tab === "today" ? "Nothing due today" : "No follow-ups here"}</h2>
            <p className="text-sm text-slate-900 max-w-sm">{visible.length ? "Try another tab or clear the dates." : "Follow-ups the team adds will show here."}</p>
          </div>
        ) : (
          <>
            <ul className="lg:hidden divide-y divide-slate-100" aria-label="Follow-ups">
              {shown.map((item) => (
                <li key={item.id} className="p-4 space-y-2">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-bold text-slate-900 truncate">{item.candidateName}</p>
                      <p className="text-xs text-slate-900">
                        {item.company} • {item.jobCode} • {item.mobile}
                      </p>
                    </div>
                    <span className={`shrink-0 inline-flex items-center px-2.5 py-1 rounded-md text-xs font-bold border ${getStatusBadgeClasses(item.status)}`}>{item.status}</span>
                  </div>
                  <p className={`text-xs ${lateClass(item)}`}>Due {item.followUpDate}</p>
                  <div className="flex flex-wrap items-center gap-2">{rowButtons(item)}</div>
                </li>
              ))}
            </ul>
            <table className="hidden lg:table w-full text-sm text-left">
              <thead className="text-xs text-slate-900 bg-secondary/50 border-b border-border/50">
                <tr>
                  <th className="px-5 py-3 font-bold">Candidate</th>
                  <th className="px-5 py-3 font-bold">Due</th>
                  <th className="px-5 py-3 font-bold">Status</th>
                  <th className="px-5 py-3 font-bold">Company and Job</th>
                  <th className="px-5 py-3 font-bold">Updated On</th>
                  <th className="px-5 py-3 font-bold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {shown.map((item) => (
                  <tr key={item.id} className="hover:bg-primary/5 transition-colors">
                    <td className="px-5 py-3">
                      <span className="font-bold text-slate-900 block">{item.candidateName}</span>
                      <span className="text-xs text-slate-900">{item.mobile}</span>
                    </td>
                    <td className={`px-5 py-3 whitespace-nowrap ${lateClass(item)}`}>{item.followUpDate}</td>
                    <td className="px-5 py-3">
                      <span className={`inline-flex items-center px-2.5 py-1 rounded-md text-xs font-bold border ${getStatusBadgeClasses(item.status)}`}>{item.status}</span>
                    </td>
                    <td className="px-5 py-3 text-slate-900">
                      {item.company} <span className="text-xs">({item.jobCode})</span>
                    </td>
                    <td className="px-5 py-3 text-slate-900 whitespace-nowrap">{item.updatedOn}</td>
                    <td className="px-5 py-3">
                      <div className="flex items-center justify-end gap-2">{rowButtons(item)}</div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
      </motion.div>

      {/* Edit Modal */}
      <AnimatePresence>
        {showEditModal && selectedItem && (
          <>
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[100]"
              onClick={() => setShowEditModal(false)}
            />
            <motion.div 
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "tween", duration: 0.25 }}
              className="side-panel fixed right-0 top-0 bottom-0 w-full sm:w-[480px] bg-white shadow-2xl z-[101] border-l border-border/50 flex flex-col overflow-y-auto"
            >
              <div className="flex items-center justify-between p-6 border-b border-border/50 bg-secondary/20">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center shrink-0">
                    <Pencil className="w-5 h-5 text-primary" />
                  </div>
                  <div>
                    <h3 className="text-xl font-bold font-heading text-foreground">Update status</h3>
                    <p className="text-sm font-semibold text-muted-foreground mt-0.5">{selectedItem.candidateName} - {selectedItem.jobCode}</p>
                  </div>
                </div>
                <button 
                  onClick={() => setShowEditModal(false)}
                  className="p-2 rounded-full hover:bg-black/5 text-muted-foreground transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-6 space-y-6">
                <div className="space-y-2 relative">
                  <label className="text-xs font-bold text-muted-foreground ml-1">Status</label>
                  <SearchableSelect
                    options={STATUS_OPTIONS.map(opt => ({ label: opt, value: opt }))}
                    value={editForm.status}
                    onChange={(val) => setEditForm({ ...editForm, status: val })}
                    placeholder="Select Status"
                    className="w-full h-11"
                  />
                </div>

                <div className="space-y-2">
                  <label className="text-xs font-bold text-muted-foreground ml-1">Next Follow up date</label>
                  <input 
                    type="date"
                    value={editForm.nextFollowUpDate}
                    onChange={(e) => setEditForm({ ...editForm, nextFollowUpDate: e.target.value })}
                    className="w-full h-11 px-4 bg-secondary/30 border border-border/50 rounded-xl text-sm font-medium focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all"
                  />
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-xs font-bold text-muted-foreground ml-1">Comments</label>
                    <button
                      type="button"
                      onClick={runFollowUpCoach}
                      disabled={coachAI.loading}
                      className="min-h-7 py-1 px-3 text-xs inline-flex items-center gap-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-brand-strong font-bold transition-colors disabled:opacity-60"
                    >
                      {coachAI.loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                      {coachAI.loading ? "Drafting..." : "Write Outreach Script"}
                    </button>
                  </div>
                  {coachAI.error && <p role="alert" className="text-xs text-rose-600 font-medium">{coachAI.error}</p>}
                  {coachResult && !coachAI.error && (
                    <div className="rounded-xl bg-blue-50/70 border border-blue-100 p-3 space-y-1.5 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-brand-strong">Urgency: {coachResult.urgencyLevel}</span>
                        <button
                          type="button"
                          onClick={() => setEditForm((prev) => ({ ...prev, comments: coachResult.outreachScript }))}
                          className="min-h-7 py-1 px-3 text-xs rounded-lg bg-brand text-white font-bold"
                        >
                          Use Script
                        </button>
                      </div>
                      <p className="text-slate-700">{coachResult.reason}</p>
                      <p className="text-slate-900 italic">"{coachResult.outreachScript}"</p>
                    </div>
                  )}
                  <textarea 
                    value={editForm.comments}
                    onChange={(e) => setEditForm({ ...editForm, comments: e.target.value })}
                    rows={3}
                    className="w-full p-4 bg-secondary/30 border border-border/50 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all resize-none"
                    placeholder="Add your comments here..."
                  />
                </div>
              </div>

              <div className="bg-secondary/50 px-6 py-4 flex justify-end gap-3 border-t border-border/50">
                <button 
                  onClick={() => setShowEditModal(false)}
                  className="px-6 py-2.5 text-sm font-bold text-muted-foreground hover:text-foreground hover:bg-black/5 rounded-xl transition-colors"
                >
                  Cancel
                </button>
                <button 
                  onClick={handleEditSave}
                  className="min-h-9 py-1.5 px-4 text-sm font-bold text-white bg-primary hover:bg-primary/90 rounded-xl shadow-sm hover:shadow-md hover:shadow-primary/20 transition-all active:scale-95"
                >
                  Update
                </button>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* History Modal */}
      <AnimatePresence>
        {showHistoryModal && selectedItem && (
          <>
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[100]"
              onClick={() => setShowHistoryModal(false)}
            />
            <motion.div 
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-full max-w-4xl bg-white rounded-2xl shadow-2xl z-[101] overflow-hidden border border-border/50 flex flex-col max-h-[85vh]"
            >
              <div className="flex items-center justify-between p-6 border-b border-border/50 bg-secondary/20 shrink-0">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-indigo-500/10 flex items-center justify-center shrink-0">
                    <History className="w-5 h-5 text-indigo-500" />
                  </div>
                  <div>
                    <h3 className="text-xl font-bold font-heading text-foreground">Follow-up History</h3>
                    <p className="text-sm font-semibold text-muted-foreground mt-0.5">{selectedItem.candidateName}</p>
                  </div>
                </div>
                <button 
                  onClick={() => setShowHistoryModal(false)}
                  className="p-2 rounded-full hover:bg-black/5 text-muted-foreground transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-6 overflow-y-auto flex-1">
                {historyLoading ? (
                  <div className="p-12 flex flex-col items-center justify-center gap-2 text-muted-foreground">
                    <Loader2 className="w-6 h-6 animate-spin text-primary" />
                    <p className="text-sm font-medium">Loading follow-up history...</p>
                  </div>
                ) : historyRows.length === 0 ? (
                  <div className="p-12 flex flex-col items-center justify-center text-center">
                    <div className="w-16 h-16 bg-secondary rounded-full flex items-center justify-center mb-4">
                      <History className="w-8 h-8 text-muted-foreground" />
                    </div>
                    <h3 className="text-lg font-bold text-foreground mb-2">No History Yet</h3>
                    <p className="text-muted-foreground max-w-sm">No follow-up history is available for this item yet.</p>
                  </div>
                ) : (
                  <div className="overflow-x-auto rounded-xl border border-border/50">
                    <table className="w-full text-sm text-left whitespace-nowrap">
                      <thead className="text-xs text-muted-foreground bg-secondary/50 border-b border-border/50">
                        <tr>
                          <th className="px-6 py-4 font-bold tracking-widest">Actor</th>
                          <th className="px-6 py-4 font-bold tracking-widest">Status</th>
                          <th className="px-6 py-4 font-bold tracking-widest">Follow Up Date</th>
                          <th className="px-6 py-4 font-bold tracking-widest">Comments</th>
                          <th className="px-6 py-4 font-bold tracking-widest">Created Date</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border/50">
                        {historyRows.map((hist) => (
                          <tr key={hist.id} className="hover:bg-primary/5 transition-colors group">
                            <td className="px-6 py-4 font-bold text-foreground">{hist.actor_name}</td>
                            <td className="px-6 py-4">
                              <span className={`inline-flex items-center px-2.5 py-1 rounded-md text-xs font-bold border ${getStatusBadgeClasses(hist.status_label)}`}>
                                {hist.status_label}
                              </span>
                            </td>
                            <td className="px-6 py-4 text-muted-foreground">{hist.follow_up_date || "—"}</td>
                            <td className="px-6 py-4 text-muted-foreground max-w-[260px] truncate" title={hist.notes}>{hist.notes}</td>
                            <td className="px-6 py-4 text-muted-foreground">{hist.created_at.slice(0, 10)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>


      {undoError && (
        <div role="alert" className="fixed bottom-20 left-1/2 -translate-x-1/2 z-[130] bg-rose-50 border border-rose-200 text-rose-700 text-sm font-medium px-4 py-2 rounded-xl shadow">
          {undoError}
        </div>
      )}
      {toast}
    </div>
  );
}

