import { useEffect, useMemo, useState } from "react";
import { Search, RotateCcw, CreditCard, CheckCircle2, ShieldCheck, Sparkles, Loader2, Undo2, AlertTriangle } from "lucide-react";
import { supabase, unwrapRel } from "../../../lib/supabase";
import { AdminTriagePanel } from "../../components/SuperAdminAIComponents";

type BypassCandidate = {
  id: string;
  name: string;
  email: string;
  phone: string;
  skill: string;
  city: string;
  experienceYears: number;
  status: string;
  bypassed: boolean;
  reason: string;
  bypassedAt: string;
};

type Mode = "all" | "bypassed" | "standard";

const niceDate = (iso: string) =>
  iso ? new Date(`${iso}T00:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "";

export default function SuperAdminBypassPayment() {
  const [rows, setRows] = useState<BypassCandidate[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [filterMode, setFilterMode] = useState<Mode>("all");
  const [busyId, setBusyId] = useState<string | null>(null);
  // The row asking "are you sure?" in place, and what it is asking about.
  const [confirming, setConfirming] = useState<{ id: string; enable: boolean } | null>(null);
  const [reasonDraft, setReasonDraft] = useState("");
  const [saveError, setSaveError] = useState("");
  const [triageTarget, setTriageTarget] = useState<BypassCandidate | null>(null);
  const [triageOpen, setTriageOpen] = useState(false);

  const loadCandidates = async () => {
    if (!supabase) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const { data, error } = await supabase
      .from("candidates")
      .select("id, full_name, email, phone, experience_years, status, payment_bypassed, bypass_reason, bypassed_at, skill:skills(name), city:cities(name)")
      .order("created_at", { ascending: false });

    if (!error && data) {
      const mapped = data.map((c: any) => {
        const skl = unwrapRel<{ name: string }>(c.skill);
        const cty = unwrapRel<{ name: string }>(c.city);
        return {
          id: c.id,
          name: c.full_name,
          email: c.email,
          phone: c.phone || "—",
          skill: skl?.name || "Unassigned",
          city: cty?.name || "—",
          experienceYears: Number(c.experience_years ?? 0),
          status: c.status,
          bypassed: Boolean(c.payment_bypassed),
          reason: c.bypass_reason || "",
          bypassedAt: c.bypassed_at ? c.bypassed_at.slice(0, 10) : "",
        };
      });
      setRows(mapped);
    }
    setLoading(false);
  };

  useEffect(() => {
    loadCandidates();
  }, []);

  const searched = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return rows.filter((r) => !q || r.name.toLowerCase().includes(q) || r.email.toLowerCase().includes(q) || r.skill.toLowerCase().includes(q));
  }, [rows, searchTerm]);

  const bypassedCount = searched.filter((r) => r.bypassed).length;
  const filtered = filterMode === "all" ? searched : searched.filter((r) => (filterMode === "bypassed" ? r.bypassed : !r.bypassed));

  const toggleBypass = async (candidate: BypassCandidate, enable: boolean, customReason?: string) => {
    if (!supabase) return;
    setBusyId(candidate.id);
    setSaveError("");
    const finalReason = (customReason ?? reasonDraft).trim() || (enable ? "Fee skipped by SuperAdmin" : "");
    const nowIso = new Date().toISOString();
    const { error } = await supabase
      .from("candidates")
      .update({
        payment_bypassed: enable,
        bypass_reason: enable ? finalReason : null,
        bypassed_at: enable ? nowIso : null,
      })
      .eq("id", candidate.id);

    if (error) {
      setSaveError(`The change for ${candidate.name} was not saved. Please try again.`);
    } else {
      await supabase.from("audit_history").insert({
        entity_type: "candidate",
        entity_id: candidate.id,
        status_label: enable ? "Fee Skipped" : "Pays Fee Again",
        notes: enable ? `Interview fee skipped: ${finalReason}` : "Fee skip taken back by SuperAdmin.",
        actor_name: "SuperAdmin",
      });
      setConfirming(null);
      setReasonDraft("");
      await loadCandidates();
    }
    setBusyId(null);
  };

  const startConfirm = (item: BypassCandidate, enable: boolean) => {
    setConfirming({ id: item.id, enable });
    setReasonDraft("");
    setSaveError("");
  };

  const feeChip = (item: BypassCandidate) =>
    item.bypassed ? (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-bold whitespace-nowrap">
        <CheckCircle2 className="w-3.5 h-3.5" />
        Fee Skipped{item.bypassedAt ? ` on ${niceDate(item.bypassedAt)}` : ""}
      </span>
    ) : (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-100 text-slate-900 text-xs font-semibold whitespace-nowrap">
        <CreditCard className="w-3.5 h-3.5" />
        Pays Fee
      </span>
    );

  const smallBtn = "min-h-7 py-1 px-3 text-xs inline-flex items-center gap-1 rounded-xl font-bold transition-colors disabled:opacity-50 whitespace-nowrap";

  const rowButtons = (item: BypassCandidate) => (
    <div className="flex flex-wrap items-center justify-end gap-2">
      <button
        type="button"
        onClick={() => {
          setTriageTarget(item);
          setTriageOpen(true);
        }}
        className={`${smallBtn} bg-blue-50 hover:bg-blue-100 text-brand-strong`}
      >
        <Sparkles className="w-3.5 h-3.5" />
        Quick Check
      </button>
      {item.bypassed ? (
        <button type="button" onClick={() => startConfirm(item, false)} className={`${smallBtn} bg-rose-50 hover:bg-rose-100 text-rose-700`}>
          <Undo2 className="w-3.5 h-3.5" />
          Undo Skip
        </button>
      ) : (
        <button type="button" onClick={() => startConfirm(item, true)} className={`${smallBtn} bg-brand hover:bg-brand/90 text-white`}>
          <ShieldCheck className="w-3.5 h-3.5" />
          Skip Fee
        </button>
      )}
    </div>
  );

  // Shown in place of the row's buttons until the change is confirmed or cancelled.
  const confirmBox = (item: BypassCandidate) => {
    const enable = confirming?.enable ?? true;
    return (
      <div className="rounded-xl border border-border bg-secondary/30 p-3 space-y-2 text-left" role="group" aria-label={`Confirm change for ${item.name}`}>
        {enable ? (
          <>
            <label htmlFor={`reason-${item.id}`} className="text-xs font-bold text-foreground">
              Why can {item.name} skip the fee?
            </label>
            <input
              id={`reason-${item.id}`}
              type="text"
              autoFocus
              value={reasonDraft}
              onChange={(e) => setReasonDraft(e.target.value)}
              placeholder="e.g. Referral, campus drive, client pays"
              className="w-full px-3 py-1.5 text-sm bg-white border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/20"
            />
          </>
        ) : (
          <p className="text-xs text-foreground">
            {item.name} will have to pay the interview fee again. Continue?
          </p>
        )}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={() => setConfirming(null)} className={`${smallBtn} bg-white border border-border text-foreground hover:bg-secondary`}>
            Cancel
          </button>
          <button
            type="button"
            disabled={busyId === item.id}
            onClick={() => toggleBypass(item, enable)}
            className={`${smallBtn} ${enable ? "bg-brand hover:bg-brand/90" : "bg-rose-600 hover:bg-rose-700"} text-white`}
          >
            {busyId === item.id && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            {enable ? "Confirm Skip Fee" : "Confirm Undo"}
          </button>
        </div>
      </div>
    );
  };

  const actionsFor = (item: BypassCandidate) => (confirming?.id === item.id ? confirmBox(item) : rowButtons(item));

  const tabs: { key: Mode; label: string; count: number }[] = [
    { key: "all", label: "All", count: searched.length },
    { key: "bypassed", label: "Fee Skipped", count: bypassedCount },
    { key: "standard", label: "Pays Fee", count: searched.length - bypassedCount },
  ];

  return (
    <div className="space-y-6 w-full">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold font-heading text-foreground">Skip Payment</h1>
          <p className="text-muted-foreground mt-1">Let candidates skip the interview fee, or take that back.</p>
        </div>
        <button
          type="button"
          onClick={loadCandidates}
          className="w-9 h-9 inline-flex items-center justify-center bg-white border border-border rounded-xl text-muted-foreground hover:text-foreground hover:bg-secondary/50 transition-colors self-end sm:self-auto"
          title="Reload"
          aria-label="Reload"
        >
          <RotateCcw className="w-4 h-4" />
        </button>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-2xl border border-border/50 shadow-sm p-4 flex flex-col md:flex-row gap-3 md:items-center">
        <div className="relative flex-1 w-full">
          <Search className="w-4 h-4 text-muted-foreground absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search name, email or skill"
            aria-label="Search"
            className="w-full pl-10 pr-4 py-2.5 bg-secondary/30 border border-border/60 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
          />
        </div>
        <div role="tablist" aria-label="Fee" className="flex flex-wrap gap-2">
          {tabs.map((t) => (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={filterMode === t.key}
              onClick={() => setFilterMode(t.key)}
              className={`min-h-9 py-1.5 px-4 text-sm rounded-xl font-semibold border inline-flex items-center gap-2 ${
                filterMode === t.key ? "bg-primary text-white border-primary" : "bg-white text-foreground border-border hover:bg-secondary/60"
              }`}
            >
              {t.label}
              <span className={`text-xs px-1.5 rounded-md ${filterMode === t.key ? "bg-white/20" : "bg-secondary"}`}>{t.count}</span>
            </button>
          ))}
        </div>
      </div>

      {saveError && (
        <div role="alert" className="flex items-center gap-2 p-3 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          {saveError}
        </div>
      )}

      <div className="bg-white rounded-2xl border border-border/50 shadow-sm">
        {loading ? (
          <div className="p-16 flex flex-col items-center justify-center gap-3 text-muted-foreground">
            <Loader2 className="w-6 h-6 animate-spin text-primary" />
            <p className="text-sm font-medium">Loading candidates...</p>
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-16 text-center text-muted-foreground">
            <CreditCard className="w-10 h-10 mx-auto mb-3 opacity-30" />
            <p className="font-semibold text-foreground">No candidates here</p>
            {(searchTerm || filterMode !== "all") && (
              <button
                type="button"
                onClick={() => {
                  setSearchTerm("");
                  setFilterMode("all");
                }}
                className="mt-4 min-h-9 py-1.5 px-4 text-sm inline-flex items-center gap-2 rounded-xl bg-white border border-border text-foreground font-semibold hover:bg-secondary/60"
              >
                <RotateCcw className="w-4 h-4" />
                Clear Filters
              </button>
            )}
          </div>
        ) : (
          <>
            <ul aria-label="Candidates" className="lg:hidden divide-y divide-border/50">
              {filtered.map((item) => (
                <li key={item.id} className="p-4 space-y-2">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-bold text-foreground truncate">{item.name}</p>
                      <p className="text-xs text-muted-foreground">{item.skill} • {item.experienceYears} yrs • {item.city}</p>
                    </div>
                    {feeChip(item)}
                  </div>
                  {item.bypassed && item.reason && <p className="text-xs text-foreground">Reason: {item.reason}</p>}
                  <div className="pt-1">{actionsFor(item)}</div>
                </li>
              ))}
            </ul>
            <table className="hidden lg:table w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-border/50 bg-slate-50/80 text-[11px] font-bold text-muted-foreground">
                  <th className="py-3.5 px-5">Candidate</th>
                  <th className="py-3.5 px-5">Skill</th>
                  <th className="py-3.5 px-5">Fee</th>
                  <th className="py-3.5 px-5">Reason</th>
                  <th className="py-3.5 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50 text-sm">
                {filtered.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/60 align-top">
                    <td className="py-4 px-5">
                      <p className="font-bold text-foreground">{item.name}</p>
                      <p className="text-xs text-muted-foreground">{item.email}</p>
                    </td>
                    <td className="py-4 px-5">
                      <span className="font-semibold text-foreground">{item.skill}</span>
                      <p className="text-xs text-muted-foreground">{item.experienceYears} yrs • {item.city}</p>
                    </td>
                    <td className="py-4 px-5">{feeChip(item)}</td>
                    <td className="py-4 px-5 text-foreground">{item.bypassed ? item.reason || "—" : <span className="text-muted-foreground">—</span>}</td>
                    <td className="py-4 px-5 text-right w-[22rem]">{actionsFor(item)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
      </div>

      <AdminTriagePanel
        open={triageOpen}
        onOpenChange={setTriageOpen}
        title="Check: can this candidate skip the fee?"
        mode="payment_bypass_eligibility"
        subject={
          triageTarget
            ? {
                name: triageTarget.name,
                primarySkill: triageTarget.skill,
                experienceYears: triageTarget.experienceYears,
                city: triageTarget.city,
                status: triageTarget.status,
                currentlyBypassed: triageTarget.bypassed,
              }
            : null
        }
        subjectLabel={triageTarget ? `${triageTarget.name} (${triageTarget.skill})` : ""}
        actionLabel={triageTarget && !triageTarget.bypassed ? "Approve and Skip Fee" : undefined}
        onApplyAction={(rec) => {
          if (triageTarget) {
            void toggleBypass(triageTarget, true, rec.slice(0, 120));
          }
        }}
      />
    </div>
  );
}
