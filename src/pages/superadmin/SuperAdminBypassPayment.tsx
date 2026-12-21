import { useEffect, useMemo, useState } from "react";
import { motion } from "motion/react";
import {
  Search,
  RotateCcw,
  CreditCard,
  CheckCircle2,
  ShieldCheck,
  Sparkles,
  Loader2,
  XCircle,
} from "lucide-react";
import { supabase, unwrapRel } from "../../../lib/supabase";
import { SearchableSelect } from "../../components/SearchableSelect";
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

export default function SuperAdminBypassPayment() {
  const [rows, setRows] = useState<BypassCandidate[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [filterMode, setFilterMode] = useState<"all" | "bypassed" | "standard">("all");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [reasonDraft, setReasonDraft] = useState<Record<string, string>>({});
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

  const filtered = useMemo(() => {
    return rows.filter((r) => {
      const q = searchTerm.trim().toLowerCase();
      const matchQuery = !q || r.name.toLowerCase().includes(q) || r.email.toLowerCase().includes(q) || r.skill.toLowerCase().includes(q);
      const matchMode =
        filterMode === "all" ? true : filterMode === "bypassed" ? r.bypassed : !r.bypassed;
      return matchQuery && matchMode;
    });
  }, [rows, searchTerm, filterMode]);

  const toggleBypass = async (candidate: BypassCandidate, enable: boolean, customReason?: string) => {
    if (!supabase) return;
    setBusyId(candidate.id);
    const finalReason = customReason || reasonDraft[candidate.id] || (enable ? "Approved for SuperAdmin fee waiver" : "");
    const nowIso = new Date().toISOString();
    const { error } = await supabase
      .from("candidates")
      .update({
        payment_bypassed: enable,
        bypass_reason: enable ? finalReason : null,
        bypassed_at: enable ? nowIso : null,
      })
      .eq("id", candidate.id);

    if (!error) {
      await supabase.from("audit_history").insert({
        entity_type: "candidate",
        entity_id: candidate.id,
        status_label: enable ? "Payment Bypassed" : "Standard Fee",
        notes: enable ? `Payment gateway bypassed: ${finalReason}` : "Payment bypass revoked by SuperAdmin.",
        actor_name: "SuperAdmin",
      });
      await loadCandidates();
    }
    setBusyId(null);
  };

  const bypassedCount = rows.filter((r) => r.bypassed).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-3xl font-bold font-heading text-foreground tracking-tight">Bypass Payment</h2>
          <p className="text-muted-foreground mt-1">Let candidates skip the interview fee, or take that back.</p>
        </div>
        <div className="flex items-center gap-3">
          <div className="px-4 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-bold flex items-center gap-2">
            <ShieldCheck className="w-4 h-4" />
            {bypassedCount} Active Exemptions
          </div>
          <button
            type="button"
            onClick={loadCandidates}
            className="p-2.5 bg-white border border-border rounded-xl text-muted-foreground hover:text-foreground hover:bg-secondary/50 transition-colors"
            title="Reload"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-2xl border border-border/50 shadow-sm p-5 flex flex-col md:flex-row gap-4 items-center">
        <div className="relative flex-1 w-full">
          <Search className="w-4 h-4 text-muted-foreground absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search candidate name, email, or primary skill..."
            className="w-full pl-10 pr-4 py-2.5 bg-secondary/30 border border-border/60 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
          />
        </div>
        <div className="w-full md:w-56">
          <SearchableSelect
            value={filterMode}
            onChange={(val) => setFilterMode((val as "all" | "bypassed" | "standard") || "all")}
            options={[
              { label: "All Candidates", value: "all" },
              { label: "Bypassed Only", value: "bypassed" },
              { label: "Standard Payment", value: "standard" },
            ]}
            placeholder="Filter status..."
          />
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-2xl border border-border/50 shadow-sm overflow-hidden">
        {loading ? (
          <div className="p-16 flex flex-col items-center justify-center gap-3 text-muted-foreground">
            <Loader2 className="w-6 h-6 animate-spin text-primary" />
            <p className="text-sm font-medium">Loading candidate payment statuses...</p>
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-16 text-center text-muted-foreground">
            <CreditCard className="w-10 h-10 mx-auto mb-3 opacity-30" />
            <p className="font-semibold text-foreground">No matching candidates</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-border/50 bg-slate-50/80 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  <th className="py-3.5 px-5">Candidate</th>
                  <th className="py-3.5 px-5">Skill &amp; Exp</th>
                  <th className="py-3.5 px-5">Gateway Status</th>
                  <th className="py-3.5 px-5">Exemption Reason</th>
                  <th className="py-3.5 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50 text-sm">
                {filtered.map((item) => (
                  <motion.tr key={item.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="hover:bg-slate-50/60">
                    <td className="py-4 px-5">
                      <p className="font-bold text-foreground">{item.name}</p>
                      <p className="text-xs text-muted-foreground">{item.email}</p>
                    </td>
                    <td className="py-4 px-5">
                      <span className="font-semibold text-slate-700">{item.skill}</span>
                      <p className="text-xs text-muted-foreground">{item.experienceYears} yrs • {item.city}</p>
                    </td>
                    <td className="py-4 px-5">
                      {item.bypassed ? (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-bold">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Bypassed {item.bypassedAt ? `(${item.bypassedAt})` : ""}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-100 text-slate-900 text-xs font-semibold">
                          Standard Checkout
                        </span>
                      )}
                    </td>
                    <td className="py-4 px-5 min-w-[220px]">
                      <input
                        type="text"
                        value={reasonDraft[item.id] ?? item.reason}
                        onChange={(e) => setReasonDraft((prev) => ({ ...prev, [item.id]: e.target.value }))}
                        placeholder="Referral, campus drive, client sponsored..."
                        className="w-full px-3 py-1.5 text-xs bg-white border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/20"
                      />
                    </td>
                    <td className="py-4 px-5 text-right whitespace-nowrap space-x-2">
                      <button
                        type="button"
                        onClick={() => {
                          setTriageTarget(item);
                          setTriageOpen(true);
                        }}
                        className="min-h-7 py-1 px-3 text-xs inline-flex items-center gap-1 rounded-lg bg-blue-50 hover:bg-blue-100 text-[#0085F7] font-bold transition-colors"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        Quick Check
                      </button>
                      {item.bypassed ? (
                        <button
                          type="button"
                          disabled={busyId === item.id}
                          onClick={() => toggleBypass(item, false)}
                          className="min-h-7 py-1 px-3 text-xs inline-flex items-center gap-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold transition-colors disabled:opacity-50"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          Revoke
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={busyId === item.id}
                          onClick={() => toggleBypass(item, true)}
                          className="min-h-7 py-1 px-3 text-xs inline-flex items-center gap-1 rounded-lg bg-[#0085F7] hover:bg-[#0085F7]/90 text-white font-bold transition-colors disabled:opacity-50"
                        >
                          <ShieldCheck className="w-3.5 h-3.5" />
                          Grant Bypass
                        </button>
                      )}
                    </td>
                  </motion.tr>
                ))}
              </tbody>
            </table>
          </div>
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
        actionLabel={triageTarget && !triageTarget.bypassed ? "Approve & Grant Bypass" : undefined}
        onApplyAction={(rec) => {
          if (triageTarget) {
            void toggleBypass(triageTarget, true, rec.slice(0, 120));
          }
        }}
      />
    </div>
  );
}
