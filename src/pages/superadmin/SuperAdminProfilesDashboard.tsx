import { useEffect, useState, useMemo } from "react";
import { Search, RotateCcw, RotateCw, FileText, CalendarCheck, Star, Building2, Loader2 } from "lucide-react";
import { SearchableSelect } from "../../components/SearchableSelect";
import { supabase, unwrapRel } from "../../../lib/supabase";
import { AdminBriefingCard } from "../../components/SuperAdminAIComponents";
import { DateBar } from "../../components/AgencyDashboardBits";

import { HelperGroup } from "../../components/AccountManagerAITools";
type Stage = "received" | "scheduled" | "rated";

type RawCompany = { id: string; name: string; manager: string };
type RawCandidate = { company_id: string | null; created_at: string };
type RawInterview = { company_id: string | null; scheduled_at: string; rating: number | null };

const STAGES: { id: Stage; label: string; icon: typeof FileText; tone: string; bar: string; track: string }[] = [
  { id: "received", label: "Profiles Received", icon: FileText, tone: "text-blue-700", bar: "bg-blue-500", track: "bg-blue-100" },
  { id: "scheduled", label: "Interviews Booked", icon: CalendarCheck, tone: "text-purple-700", bar: "bg-purple-500", track: "bg-purple-100" },
  { id: "rated", label: "Interviews Rated", icon: Star, tone: "text-emerald-700", bar: "bg-emerald-500", track: "bg-emerald-100" },
];

const percent = (value: number, total: number) => (total === 0 ? 0 : Math.min(100, Math.round((value / total) * 100)));

export default function SuperAdminProfilesDashboard() {
  const [companies, setCompanies] = useState<RawCompany[]>([]);
  const [candidates, setCandidates] = useState<RawCandidate[]>([]);
  const [interviews, setInterviews] = useState<RawInterview[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [search, setSearch] = useState("");
  const [filterManager, setFilterManager] = useState("");
  const [stage, setStage] = useState<Stage | "">("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  const loadPipeline = async () => {
    if (!supabase) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setLoadError("");
    const [compRes, candRes, intvRes] = await Promise.all([
      supabase.from("companies").select("id, name, account_manager:iai_users(full_name)").order("name"),
      supabase.from("candidates").select("id, company_id, created_at"),
      supabase.from("interviews").select("id, company_id, scheduled_at, rating"),
    ]);
    if (compRes.error) setLoadError("Could not load the numbers. Please try again.");
    setCompanies(
      (compRes.data ?? []).map((c: any) => ({ id: c.id, name: c.name, manager: unwrapRel<any>(c.account_manager)?.full_name ?? "No Account Manager" }))
    );
    setCandidates((candRes.data ?? []) as RawCandidate[]);
    setInterviews((intvRes.data ?? []) as RawInterview[]);
    setLoading(false);
  };

  useEffect(() => {
    void loadPipeline();
  }, []);

  const inDates = (iso: string | null | undefined) => {
    const d = (iso ?? "").slice(0, 10);
    if (!d) return !dateFrom && !dateTo;
    return (!dateFrom || d >= dateFrom) && (!dateTo || d <= dateTo);
  };

  // Each company's numbers for the chosen dates.
  const rows = useMemo(() => {
    const cands = candidates.filter((c) => inDates(c.created_at));
    const intvs = interviews.filter((i) => inDates(i.scheduled_at));
    return companies.map((comp) => {
      const compIntvs = intvs.filter((i) => i.company_id === comp.id);
      return {
        ...comp,
        received: cands.filter((c) => c.company_id === comp.id).length,
        scheduled: compIntvs.length,
        rated: compIntvs.filter((i) => i.rating !== null).length,
      };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [companies, candidates, interviews, dateFrom, dateTo]);

  const managerOptions = useMemo(() => [...new Set(companies.map((c) => c.manager))].sort().map((n) => ({ label: n, value: n })), [companies]);

  const shown = rows.filter((r) => {
    if (filterManager && r.manager !== filterManager) return false;
    if (search.trim() && !r.name.toLowerCase().includes(search.trim().toLowerCase())) return false;
    return true;
  });
  const visible = stage ? [...shown].filter((r) => r[stage] > 0).sort((a, b) => b[stage] - a[stage]) : shown;

  const stats = {
    received: shown.reduce((s, r) => s + r.received, 0),
    scheduled: shown.reduce((s, r) => s + r.scheduled, 0),
    rated: shown.reduce((s, r) => s + r.rated, 0),
  };

  const hasFilters = !!(search || filterManager || stage || dateFrom || dateTo);
  const handleReset = () => {
    setSearch("");
    setFilterManager("");
    setStage("");
    setDateFrom("");
    setDateTo("");
  };

  return (
    <div className="space-y-6 relative w-full">
      <div>
        <h1 className="text-2xl font-bold font-heading text-foreground">Profiles Dashboard</h1>
        <p className="text-muted-foreground mt-1">How candidates move from received to booked to rated, for each company.</p>
      </div>

      <HelperGroup>
        <AdminBriefingCard
          title="Summary of candidate progress"
          subtitle="See how many candidates move from received to booked to rated, by client and recruiter."
          scope="Company Profiles Funnel"
          summaryData={{
            received: stats.received,
            scheduled: stats.scheduled,
            rated: stats.rated,
            companyBreakdown: shown.slice(0, 10).map((c) => ({
              company: c.name,
              received: c.received,
              scheduled: c.scheduled,
              rated: c.rated,
            })),
          }}
          buttonLabel="Check Progress"
        />
      </HelperGroup>

      <DateBar
        from={dateFrom}
        to={dateTo}
        onChange={(f, t) => {
          setDateFrom(f);
          setDateTo(t);
        }}
      />

      {/* Stage cards: press one to see only the companies with something at that stage */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3" role="group" aria-label="Stages">
        {STAGES.map((s) => {
          const on = stage === s.id;
          return (
            <button
              key={s.id}
              type="button"
              aria-pressed={on}
              onClick={() => setStage(on ? "" : s.id)}
              className={`text-left bg-white p-4 rounded-2xl border shadow-sm transition-colors flex items-center gap-4 ${on ? "border-primary ring-2 ring-primary/20" : "border-border/50 hover:border-primary/40"}`}
            >
              <span className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${s.track}`}>
                <s.icon className={`w-5 h-5 ${s.tone}`} />
              </span>
              <span className="min-w-0">
                <span className="block text-2xl font-bold font-heading text-foreground leading-none">{stats[s.id]}</span>
                <span className="block text-xs font-semibold text-muted-foreground mt-1">{s.label}</span>
              </span>
              <span className={`ml-auto text-xs font-bold ${on ? "text-primary" : "text-muted-foreground"}`}>{on ? "Showing" : "Show"}</span>
            </button>
          );
        })}
      </div>

      {/* Filters */}
      <div className="bg-white p-4 rounded-2xl shadow-sm border border-border/50 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-[1fr_1fr_auto] gap-3 items-end">
        <div className="space-y-1">
          <label htmlFor="pd-search" className="text-[11px] font-bold text-muted-foreground ml-1">Search</label>
          <div className="relative">
            <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              id="pd-search"
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Company name"
              className="w-full h-[42px] pl-9 pr-3 bg-secondary/30 border border-border/60 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
            />
          </div>
        </div>
        <div className="space-y-1">
          <span className="text-[11px] font-bold text-muted-foreground ml-1">Account Manager</span>
          <SearchableSelect options={[{ label: "All Account Managers", value: "" }, ...managerOptions]} value={filterManager} onChange={setFilterManager} placeholder="All Account Managers" className="w-full h-[42px]" />
        </div>
        <div className="flex items-center gap-2 justify-end">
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
            onClick={() => void loadPipeline()}
            title="Reload"
            aria-label="Reload"
            className="w-9 h-9 flex items-center justify-center bg-secondary text-secondary-foreground rounded-xl hover:bg-black/5 transition-colors"
          >
            <RotateCw className={loading ? "w-4 h-4 animate-spin" : "w-4 h-4"} />
          </button>
        </div>
      </div>

      {loadError && <p role="alert" className="text-sm font-semibold text-rose-600">{loadError}</p>}

      <div className="space-y-3">
        {loading && companies.length === 0 ? (
          <div className="bg-white p-12 rounded-2xl border border-border/50 flex items-center justify-center gap-2 text-muted-foreground">
            <Loader2 className="w-5 h-5 animate-spin text-primary" />
            <span>Loading numbers...</span>
          </div>
        ) : visible.length === 0 ? (
          <div className="bg-white p-12 rounded-2xl border border-dashed border-border flex flex-col items-center justify-center text-center">
            <Building2 className="w-8 h-8 text-muted-foreground mb-3" />
            <p className="font-semibold text-foreground">No companies here</p>
            <p className="text-sm text-muted-foreground mt-1">{hasFilters ? "Try other dates or clear the filters." : "Companies appear here once they are added."}</p>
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
          <ul aria-label="Companies" className="space-y-3">
            {visible.map((item) => {
              const bookedPct = percent(item.scheduled, item.received);
              const ratedPct = percent(item.rated, item.scheduled);
              return (
                <li key={item.id} className="bg-white p-4 rounded-2xl border border-border/50 shadow-sm flex flex-col lg:flex-row lg:items-center gap-4">
                  <div className="flex items-center gap-3 lg:w-[28%] shrink-0 min-w-0">
                    <span className="w-10 h-10 rounded-xl bg-primary/10 text-primary font-bold flex items-center justify-center shrink-0">{item.name.charAt(0)}</span>
                    <div className="min-w-0">
                      <p className="font-bold text-foreground truncate">{item.name}</p>
                      <p className="text-xs text-muted-foreground truncate">{item.manager}</p>
                    </div>
                  </div>
                  <div className="flex-1 grid grid-cols-3 gap-3 lg:border-l border-border/50 lg:pl-5">
                    {[
                      { s: STAGES[0], value: item.received, pct: item.received > 0 ? 100 : 0, note: "" },
                      { s: STAGES[1], value: item.scheduled, pct: bookedPct, note: item.received ? `${bookedPct}% of received` : "" },
                      { s: STAGES[2], value: item.rated, pct: ratedPct, note: item.scheduled ? `${ratedPct}% of booked` : "" },
                    ].map(({ s, value, pct, note }) => (
                      <div key={s.id} className="space-y-1.5 min-w-0">
                        <div className="flex items-baseline justify-between gap-2">
                          <span className={`text-xs font-bold truncate ${s.tone}`}>{s.label.split(" ")[1]}</span>
                          <span className="text-sm font-bold text-foreground">{value}</span>
                        </div>
                        <div className={`h-2 w-full rounded-full overflow-hidden ${s.track}`}>
                          <div className={`h-full rounded-full ${s.bar}`} style={{ width: `${pct}%` }} />
                        </div>
                        <p className="text-[11px] text-muted-foreground truncate min-h-[1em]">{note}</p>
                      </div>
                    ))}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
