import { useEffect, useState, useMemo } from "react";
import { motion, AnimatePresence } from "motion/react";
import { RotateCcw, X, Building2, Calendar, Settings2, Mail, Hash, Loader2, AlertTriangle, Clock } from "lucide-react";
import { SearchableSelect } from "../../components/SearchableSelect";
import { supabase, toLocalDateString, type CompanyRow } from "../../../lib/supabase";
import { AdminBriefingCard } from "../../components/SuperAdminAIComponents";
import ClientLogins from "../../components/ClientLogins";

import { HelperGroup } from "../../components/AccountManagerAITools";
type CompanyOnboardView = {
  id: string;
  companyName: string;
  industry: string;
  email: string;
  interviewsAllowed: number;
  used: number;
  startDate: string;
  endDate: string;
  authorized: boolean;
  status: string;
};

type Tab = "all" | "active" | "inactive" | "ending";

/** Whole days from today to the given date (negative once it has passed). */
const daysUntil = (iso: string, today: string) =>
  iso ? Math.round((new Date(`${iso}T00:00:00`).getTime() - new Date(`${today}T00:00:00`).getTime()) / 864e5) : NaN;

const niceDate = (iso: string) =>
  iso ? new Date(`${iso}T00:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "—";

export default function SuperAdminCompanyOnBoard() {
  const [data, setData] = useState<CompanyOnboardView[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterCompany, setFilterCompany] = useState("");
  const [tab, setTab] = useState<Tab>("all");

  const [showConfigModal, setShowConfigModal] = useState(false);
  const [selectedCompany, setSelectedCompany] = useState<CompanyOnboardView | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");

  const [configForm, setConfigForm] = useState({
    interviewsAllowed: 0,
    authorized: false,
    startDate: "",
    endDate: "",
  });

  const today = toLocalDateString(new Date());

  const loadCompanies = async () => {
    if (!supabase) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const [compRes, intvRes] = await Promise.all([
      supabase
        .from("companies")
        .select("id, name, industry, email, interviews_allowed, status, contract_start, contract_end, created_at")
        .order("created_at", { ascending: false }),
      supabase.from("interviews").select("company_id"),
    ]);

    const usedMap = new Map<string, number>();
    for (const row of (intvRes.data ?? []) as any[]) {
      if (row.company_id) usedMap.set(row.company_id, (usedMap.get(row.company_id) ?? 0) + 1);
    }

    if (!compRes.error && compRes.data) {
      const mapped: CompanyOnboardView[] = (compRes.data as CompanyRow[]).map((c) => {
        const start = c.contract_start || c.created_at.slice(0, 10);
        const endYear = Number(start.slice(0, 4)) + 1;
        return {
          id: c.id,
          companyName: c.name,
          industry: c.industry,
          email: c.email || `contact@${c.name.toLowerCase().replace(/[^a-z0-9]/g, "")}.com`,
          interviewsAllowed: c.interviews_allowed ?? 50,
          used: usedMap.get(c.id) ?? 0,
          startDate: start,
          endDate: c.contract_end || `${endYear}${start.slice(4)}`,
          authorized: c.status === "active",
          status: c.status,
        };
      });
      setData(mapped);
    }
    setLoading(false);
  };

  useEffect(() => {
    loadCompanies();
  }, []);

  const isEnding = (c: CompanyOnboardView) => {
    const d = daysUntil(c.endDate, today);
    return d >= 0 && d <= 30;
  };

  const picked = useMemo(() => (filterCompany ? data.filter((item) => item.id === filterCompany) : data), [data, filterCompany]);
  const counts = {
    all: picked.length,
    active: picked.filter((d) => d.authorized).length,
    inactive: picked.filter((d) => !d.authorized).length,
    ending: picked.filter(isEnding).length,
  };
  const filteredData =
    tab === "active" ? picked.filter((d) => d.authorized) : tab === "inactive" ? picked.filter((d) => !d.authorized) : tab === "ending" ? picked.filter(isEnding) : picked;

  const handleReset = () => {
    setFilterCompany("");
    setTab("all");
  };

  const handleEditConfig = (company: CompanyOnboardView) => {
    setSelectedCompany(company);
    setConfigForm({
      interviewsAllowed: company.interviewsAllowed,
      authorized: company.authorized,
      startDate: company.startDate,
      endDate: company.endDate,
    });
    setSaveError("");
    setShowConfigModal(true);
  };

  // Checked as the person types, so mistakes show before saving.
  const dateProblem =
    configForm.startDate && configForm.endDate && configForm.endDate <= configForm.startDate ? "The end date must be after the start date." : "";
  const limitProblem =
    selectedCompany && configForm.interviewsAllowed < selectedCompany.used
      ? `This company has already used ${selectedCompany.used} interviews. The limit can't be lower than that.`
      : configForm.interviewsAllowed < 0
      ? "The limit can't be below zero."
      : "";

  const handleSaveConfig = async () => {
    if (dateProblem || limitProblem) return;
    if (supabase && selectedCompany) {
      setSaving(true);
      setSaveError("");
      const { error } = await supabase
        .from("companies")
        .update({
          interviews_allowed: configForm.interviewsAllowed,
          status: configForm.authorized ? "active" : "onboarding",
          contract_start: configForm.startDate || null,
          contract_end: configForm.endDate || null,
        })
        .eq("id", selectedCompany.id);
      setSaving(false);
      if (error) {
        setSaveError("The settings were not saved. Please try again.");
        return;
      }
      await loadCompanies();
    }
    setShowConfigModal(false);
  };

  const contractChip = (c: CompanyOnboardView) => {
    const d = daysUntil(c.endDate, today);
    if (Number.isNaN(d)) return null;
    if (d < 0)
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-bold bg-rose-50 text-rose-700 border border-rose-200 whitespace-nowrap">
          <Clock className="w-3 h-3" />
          Contract ended {Math.abs(d)} {Math.abs(d) === 1 ? "day" : "days"} ago
        </span>
      );
    if (d <= 30)
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-bold bg-amber-50 text-amber-800 border border-amber-200 whitespace-nowrap">
          <Clock className="w-3 h-3" />
          {d === 0 ? "Contract ends today" : `Contract ends in ${d} ${d === 1 ? "day" : "days"}`}
        </span>
      );
    return <span className="text-xs text-muted-foreground whitespace-nowrap">Contract until {niceDate(c.endDate)}</span>;
  };

  const usage = (c: CompanyOnboardView) => {
    const pct = c.interviewsAllowed > 0 ? Math.min(100, Math.round((c.used / c.interviewsAllowed) * 100)) : 0;
    return (
      <div className="min-w-[9rem]">
        <p className="text-xs text-foreground">
          <span className="font-bold">{c.used}</span> of {c.interviewsAllowed} interviews used
        </p>
        <div className="h-1.5 rounded-full bg-secondary mt-1 overflow-hidden" aria-hidden="true">
          <div className={`h-full rounded-full ${pct >= 90 ? "bg-rose-500" : pct >= 70 ? "bg-amber-500" : "bg-primary"}`} style={{ width: `${pct}%` }} />
        </div>
      </div>
    );
  };

  const tabs: { key: Tab; label: string }[] = [
    { key: "all", label: "All" },
    { key: "active", label: "Active" },
    { key: "inactive", label: "Not Active" },
    { key: "ending", label: "Ending Soon" },
  ];

  const fieldClass = (bad: boolean) =>
    `w-full h-11 px-4 bg-white border rounded-xl text-sm font-medium focus:outline-none focus:ring-2 ${
      bad ? "border-destructive/50 focus:ring-destructive/20" : "border-border/60 focus:ring-primary/20 focus:border-primary"
    }`;

  return (
    <div className="space-y-6 relative w-full">
      <div>
        <h1 className="text-2xl font-bold font-heading text-foreground">Company Settings</h1>
        <p className="text-muted-foreground mt-1">Interview limits, contract dates and access for each client company.</p>
      </div>

      <HelperGroup>
        <AdminBriefingCard
          title="Company limits and contracts check"
          subtitle="Check interview limits, contracts ending soon and inactive accounts."
          scope="Company Onboarding & Quota Governance"
          summaryData={{
            totalCompanies: data.length,
            activeCompanies: data.filter((d) => d.authorized).length,
            totalQuota: data.reduce((acc, curr) => acc + curr.interviewsAllowed, 0),
            companies: data.slice(0, 12).map((c) => ({
              name: c.companyName,
              quota: c.interviewsAllowed,
              used: c.used,
              status: c.status,
              contractEnd: c.endDate,
            })),
          }}
          buttonLabel="Check Limits"
        />
      </HelperGroup>

      <ClientLogins companies={data.map((c) => ({ id: c.id, name: c.companyName }))} />

      {/* Filters */}
      <div className="bg-white p-4 rounded-2xl shadow-sm border border-border/50 flex flex-col lg:flex-row lg:items-center gap-3">
        <SearchableSelect
          options={[{ label: "All Companies", value: "" }, ...data.map((c) => ({ label: c.companyName, value: c.id }))]}
          value={filterCompany}
          onChange={setFilterCompany}
          placeholder="All Companies"
          className="w-full lg:w-[280px] h-11"
        />
        <div role="tablist" aria-label="Company status" className="flex flex-wrap gap-2 lg:flex-1">
          {tabs.map((t) => (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={tab === t.key}
              onClick={() => setTab(t.key)}
              className={`min-h-9 py-1.5 px-4 text-sm rounded-xl font-semibold border inline-flex items-center gap-2 ${
                tab === t.key ? "bg-primary text-white border-primary" : "bg-white text-foreground border-border hover:bg-secondary/60"
              }`}
            >
              {t.label}
              <span
                className={`text-xs px-1.5 rounded-md ${
                  tab === t.key ? "bg-white/20" : t.key === "ending" && counts.ending > 0 ? "bg-amber-100 text-amber-800" : "bg-secondary"
                }`}
              >
                {counts[t.key]}
              </span>
            </button>
          ))}
        </div>
        {(filterCompany || tab !== "all") && (
          <button
            type="button"
            onClick={handleReset}
            className="min-h-9 py-1.5 px-4 text-sm inline-flex items-center justify-center gap-2 bg-white border border-slate-200 text-slate-900 font-bold rounded-xl hover:bg-slate-50 transition-colors shrink-0"
          >
            <RotateCcw className="w-4 h-4" aria-hidden="true" />
            Clear Filters
          </button>
        )}
      </div>

      {/* List */}
      <div className="space-y-3">
        {loading ? (
          <div className="bg-white p-12 rounded-2xl border border-border/50 flex flex-col items-center justify-center text-center gap-3">
            <Loader2 className="w-7 h-7 animate-spin text-primary" />
            <p className="text-sm text-muted-foreground font-medium">Loading companies...</p>
          </div>
        ) : filteredData.length === 0 ? (
          <div className="bg-white p-12 rounded-2xl border border-border/50 flex flex-col items-center justify-center text-center">
            <div className="w-16 h-16 bg-secondary rounded-2xl flex items-center justify-center mb-4">
              <Building2 className="w-8 h-8 text-muted-foreground" />
            </div>
            <h3 className="text-lg font-bold text-foreground">No companies here</h3>
            <p className="text-muted-foreground mt-1 max-w-sm">{tab === "ending" ? "No contract ends in the next 30 days." : "Try another tab or clear the filters."}</p>
          </div>
        ) : (
          filteredData.map((item) => (
            <div
              key={item.id}
              className="bg-white p-4 rounded-2xl border border-border/50 shadow-sm hover:border-primary/20 transition-colors flex flex-col lg:flex-row lg:items-center gap-4"
            >
              <div className="flex items-center gap-4 lg:w-[26%] min-w-0">
                <div className="w-11 h-11 rounded-xl bg-primary/10 flex items-center justify-center shrink-0">
                  <span className="text-lg font-black text-primary">{item.companyName.charAt(0)}</span>
                </div>
                <div className="min-w-0">
                  <h4 className="text-base font-bold text-foreground truncate">{item.companyName}</h4>
                  <div className="flex items-center gap-1.5 text-xs text-muted-foreground mt-0.5">
                    <Mail className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{item.email}</span>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4 lg:flex-1 sm:items-center">
                {usage(item)}
                <div className="space-y-1">
                  <p className="text-xs text-foreground flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-muted-foreground" />
                    {niceDate(item.startDate)} – {niceDate(item.endDate)}
                  </p>
                  {contractChip(item)}
                </div>
                <div>
                  <span
                    className={`inline-flex items-center px-2 py-0.5 rounded-md text-xs font-bold border ${
                      item.authorized ? "bg-emerald-50 text-emerald-700 border-emerald-200" : "bg-slate-100 text-slate-900 border-slate-200"
                    }`}
                  >
                    {item.authorized ? "Active" : "Not Active"}
                  </span>
                </div>
              </div>

              <div className="flex justify-end shrink-0">
                <button
                  type="button"
                  onClick={() => handleEditConfig(item)}
                  className="min-h-7 py-1 px-3 text-xs flex items-center gap-1.5 rounded-xl bg-blue-50 text-brand-strong hover:bg-blue-100 font-bold transition-colors"
                >
                  <Settings2 className="w-3.5 h-3.5" />
                  Settings
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Settings side panel */}
      <AnimatePresence>
        {showConfigModal && selectedCompany && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[100]"
              onClick={() => setShowConfigModal(false)}
            />
            <motion.div
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "tween", duration: 0.25 }}
              role="dialog"
              aria-modal="true"
              aria-label={`Settings for ${selectedCompany.companyName}`}
              className="side-panel fixed right-0 top-0 bottom-0 w-full sm:w-[480px] bg-white shadow-2xl z-[101] border-l border-border/50 flex flex-col overflow-y-auto"
            >
              <div className="flex items-center justify-between p-6 border-b border-border/50">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="p-2 bg-brand/10 rounded-lg">
                    <Settings2 className="w-5 h-5 text-brand-strong" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-xl font-bold font-heading text-foreground">Settings</h3>
                    <p className="text-sm text-muted-foreground truncate">{selectedCompany.companyName}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowConfigModal(false)}
                  className="w-9 h-9 inline-flex items-center justify-center rounded-xl hover:bg-secondary text-muted-foreground transition-colors"
                  aria-label="Close"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div>
                <div className="p-6 space-y-5">
                  <div className="space-y-2">
                    <label htmlFor="co-limit" className="flex items-center gap-2 text-xs font-bold text-muted-foreground">
                      <Hash className="w-4 h-4" /> Interviews Allowed
                    </label>
                    <input
                      id="co-limit"
                      type="number"
                      min={0}
                      value={configForm.interviewsAllowed}
                      onChange={(e) => setConfigForm({ ...configForm, interviewsAllowed: parseInt(e.target.value) || 0 })}
                      aria-invalid={!!limitProblem}
                      aria-describedby="co-limit-note"
                      className={fieldClass(!!limitProblem)}
                    />
                    <p id="co-limit-note" className={`text-xs ${limitProblem ? "text-destructive font-medium" : "text-muted-foreground"}`}>
                      {limitProblem || `${selectedCompany.used} used so far, ${Math.max(0, configForm.interviewsAllowed - selectedCompany.used)} left.`}
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <label htmlFor="co-start" className="flex items-center gap-2 text-xs font-bold text-muted-foreground">
                        <Calendar className="w-4 h-4" /> Contract Start
                      </label>
                      <input
                        id="co-start"
                        type="date"
                        value={configForm.startDate}
                        onChange={(e) => setConfigForm({ ...configForm, startDate: e.target.value })}
                        className={fieldClass(false)}
                      />
                    </div>
                    <div className="space-y-2">
                      <label htmlFor="co-end" className="flex items-center gap-2 text-xs font-bold text-muted-foreground">
                        <Calendar className="w-4 h-4" /> Contract End
                      </label>
                      <input
                        id="co-end"
                        type="date"
                        value={configForm.endDate}
                        onChange={(e) => setConfigForm({ ...configForm, endDate: e.target.value })}
                        aria-invalid={!!dateProblem}
                        aria-describedby="co-end-note"
                        className={fieldClass(!!dateProblem)}
                      />
                    </div>
                  </div>
                  <p id="co-end-note" className={`text-xs -mt-2 ${dateProblem ? "text-destructive font-medium" : "text-muted-foreground"}`}>
                    {dateProblem ||
                      (configForm.endDate
                        ? daysUntil(configForm.endDate, today) < 0
                          ? "This contract has already ended."
                          : `The contract ends in ${daysUntil(configForm.endDate, today)} days.`
                        : "")}
                  </p>

                  <div className="flex items-center justify-between gap-4 p-4 rounded-xl bg-secondary/40 border border-border/50">
                    <div>
                      <p className="text-sm font-bold text-foreground">Company Can Sign In</p>
                      <p className="text-xs text-muted-foreground mt-0.5">Turn off to stop this company using the platform.</p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={configForm.authorized}
                      aria-label="Company Can Sign In"
                      onClick={() => setConfigForm({ ...configForm, authorized: !configForm.authorized })}
                      className={`relative w-11 h-6 rounded-full transition-colors shrink-0 ${configForm.authorized ? "bg-emerald-500" : "bg-slate-300"}`}
                    >
                      <span className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow transition-transform ${configForm.authorized ? "translate-x-5" : ""}`} />
                    </button>
                  </div>

                  {saveError && (
                    <div role="alert" className="flex items-center gap-2 p-3 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                      {saveError}
                    </div>
                  )}
                </div>

                <div className="p-6 bg-white border-t border-border/50 flex justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => setShowConfigModal(false)}
                    className="min-h-9 py-1.5 px-4 text-sm font-bold text-foreground bg-white border border-border hover:bg-secondary rounded-xl transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveConfig}
                    disabled={saving || !!dateProblem || !!limitProblem}
                    className="min-h-9 py-1.5 px-4 text-sm font-bold text-white bg-primary hover:bg-primary/90 rounded-xl transition-colors disabled:opacity-50 inline-flex items-center gap-2"
                  >
                    {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                    Save Changes
                  </button>
                </div>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}
