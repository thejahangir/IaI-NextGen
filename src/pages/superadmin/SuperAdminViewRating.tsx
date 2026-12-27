import { useEffect, useMemo, useState } from "react";
import { Search, RotateCcw, Star, Sparkles, Building2, Loader2, ExternalLink } from "lucide-react";
import { fetchCandidateProfilesPool, fetchLookupOptions, type CandidateProfileRecord } from "../../lib/portalData";
import { SearchableSelect } from "../../components/SearchableSelect";
import { AdminTriagePanel } from "../../components/SuperAdminAIComponents";
import { getStatusBadgeClasses } from "../../../lib/utils";

export default function SuperAdminViewRating() {
  const [profiles, setProfiles] = useState<CandidateProfileRecord[]>([]);
  const [companies, setCompanies] = useState<{ label: string; value: string }[]>([]);
  const [skills, setSkills] = useState<{ label: string; value: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [companyFilter, setCompanyFilter] = useState("");
  const [skillFilter, setSkillFilter] = useState("");
  const [selectedProfile, setSelectedProfile] = useState<CandidateProfileRecord | null>(null);
  const [triageOpen, setTriageOpen] = useState(false);
  const [tab, setTab] = useState<"all" | "rated" | "notRated">("all");

  const loadData = async () => {
    setLoading(true);
    const [pool, lookups] = await Promise.all([fetchCandidateProfilesPool(), fetchLookupOptions()]);
    setProfiles(pool);
    setCompanies(lookups.companies.map((c: any) => ({ label: c.name, value: c.name })));
    setSkills(lookups.skills.map((s: any) => ({ label: s.name, value: s.name })));
    setLoading(false);
  };

  useEffect(() => {
    loadData();
  }, []);

  const filtered = useMemo(() => {
    return profiles.filter((p) => {
      const q = searchTerm.trim().toLowerCase();
      const matchQ = !q || p.name.toLowerCase().includes(q) || p.email.toLowerCase().includes(q) || p.jobCode.toLowerCase().includes(q);
      const matchComp = !companyFilter || p.companyName === companyFilter;
      const matchSkill = !skillFilter || p.primarySkill === skillFilter;
      return matchQ && matchComp && matchSkill;
    });
  }, [profiles, searchTerm, companyFilter, skillFilter]);

  const ratedProfiles = filtered.filter((p) => p.numericRating > 0);
  const shown = tab === "rated" ? ratedProfiles : tab === "notRated" ? filtered.filter((p) => !(p.numericRating > 0)) : filtered;
  const hasFilters = !!(searchTerm || companyFilter || skillFilter);
  const clearFilters = () => {
    setSearchTerm("");
    setCompanyFilter("");
    setSkillFilter("");
    setTab("all");
  };
  const tabs = [
    { key: "all" as const, label: "All", count: filtered.length },
    { key: "rated" as const, label: "Rated", count: ratedProfiles.length },
    { key: "notRated" as const, label: "Not Rated", count: filtered.length - ratedProfiles.length },
  ];
  const stars = (item: CandidateProfileRecord) =>
    item.numericRating > 0 ? (
      <span className="inline-flex items-center gap-1.5" aria-label={`Rated ${item.rating} of 5`}>
        <span className="inline-flex" aria-hidden="true">
          {[1, 2, 3, 4, 5].map((n) => (
            <Star key={n} className={`w-3.5 h-3.5 ${n <= Math.round(item.numericRating) ? "fill-amber-500 text-amber-500" : "text-slate-300"}`} />
          ))}
        </span>
        <span className="text-xs font-bold text-foreground">{item.rating} / 5</span>
      </span>
    ) : (
      <span className="text-xs text-muted-foreground">Not rated yet</span>
    );
  const rowButtons = (item: CandidateProfileRecord) => (
    <>
      {item.meetingUrl && (
        <a
          href={item.meetingUrl}
          target="_blank"
          rel="noreferrer"
          className="min-h-7 py-1 px-3 text-xs inline-flex items-center gap-1 rounded-xl bg-white border border-border text-foreground font-semibold hover:bg-secondary/60"
        >
          <ExternalLink className="w-3.5 h-3.5" />
          Open Meeting
        </a>
      )}
      <button
        type="button"
        onClick={() => {
          setSelectedProfile(item);
          setTriageOpen(true);
        }}
        className="min-h-7 py-1 px-3 text-xs inline-flex items-center gap-1 rounded-xl bg-blue-50 hover:bg-blue-100 text-brand-strong font-bold"
      >
        <Sparkles className="w-3.5 h-3.5" />
        Quick Summary
      </button>
    </>
  );
  const avgRating = ratedProfiles.length
    ? (ratedProfiles.reduce((acc, p) => acc + p.numericRating, 0) / ratedProfiles.length).toFixed(2)
    : "0.00";

  return (
    <div className="space-y-6 w-full">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold font-heading text-foreground">Company Ratings</h1>
          <p className="text-muted-foreground mt-1">Check rated interviews for all client companies.</p>
        </div>
        <div className="flex items-center gap-3">
          <div className="px-4 py-2 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-bold flex items-center gap-1.5">
            <Star className="w-4 h-4 fill-amber-500 text-amber-500" />
            Average {avgRating} of 5 ({ratedProfiles.length} rated)
          </div>
          <button
            type="button"
            onClick={loadData}
            className="w-9 h-9 inline-flex items-center justify-center bg-white border border-border rounded-xl text-muted-foreground hover:text-foreground"
            title="Reload"
            aria-label="Reload"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-border/50 shadow-sm p-5 grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="relative">
          <Search className="w-4 h-4 text-muted-foreground absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search candidate, email, or job code..."
            aria-label="Search"
            className="w-full pl-10 pr-4 py-2.5 bg-secondary/30 border border-border/60 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/20"
          />
        </div>
        <SearchableSelect
          value={companyFilter}
          onChange={setCompanyFilter}
          options={[{ label: "All Companies", value: "" }, ...companies]}
          placeholder="Filter by Company..."
        />
        <SearchableSelect
          value={skillFilter}
          onChange={setSkillFilter}
          options={[{ label: "All Primary Skills", value: "" }, ...skills]}
          placeholder="Filter by Primary Skill..."
        />
        {hasFilters && (
          <div className="md:col-span-3 flex justify-end">
            <button
              type="button"
              onClick={clearFilters}
              className="min-h-9 py-1.5 px-4 text-sm inline-flex items-center gap-2 rounded-xl bg-white border border-border text-foreground font-semibold hover:bg-secondary/60"
            >
              <RotateCcw className="w-4 h-4" />
              Clear Filters
            </button>
          </div>
        )}
      </div>

      <div role="tablist" aria-label="Rating status" className="flex flex-wrap gap-2">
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
            <span className={`text-xs px-1.5 rounded-md ${tab === t.key ? "bg-white/20" : "bg-secondary"}`}>{t.count}</span>
          </button>
        ))}
      </div>

      <div className="bg-white rounded-2xl border border-border/50 shadow-sm">
        {loading ? (
          <div className="p-16 flex flex-col items-center justify-center gap-3 text-muted-foreground">
            <Loader2 className="w-6 h-6 animate-spin text-primary" />
            <p className="text-sm font-medium">Loading interview ratings...</p>
          </div>
        ) : shown.length === 0 ? (
          <div className="p-16 text-center text-muted-foreground">
            <Star className="w-10 h-10 mx-auto mb-3 opacity-30" />
            <p className="font-semibold text-foreground">Nothing to show here</p>
            <p className="text-sm mt-1">Try another tab or clear the filters.</p>
            {(hasFilters || tab !== "all") && (
              <button
                type="button"
                onClick={clearFilters}
                className="mt-4 min-h-9 py-1.5 px-4 text-sm inline-flex items-center gap-2 rounded-xl bg-white border border-border text-foreground font-semibold hover:bg-secondary/60"
              >
                <RotateCcw className="w-4 h-4" />
                Clear Filters
              </button>
            )}
          </div>
        ) : (
          <>
          <ul aria-label="Ratings" className="lg:hidden divide-y divide-border/50">
            {shown.map((item) => (
              <li key={item.id} className="p-4 space-y-2">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-bold text-foreground">{item.name}</p>
                    <p className="text-xs text-muted-foreground">{item.companyName} • {item.jobCode}</p>
                  </div>
                  <span className={`shrink-0 px-2.5 py-1 rounded-full text-xs font-bold ${getStatusBadgeClasses(item.status)}`}>{item.status}</span>
                </div>
                <p className="text-xs text-muted-foreground">{item.interviewerName} • {item.interviewDate}</p>
                {stars(item)}
                <div className="flex flex-wrap gap-2 pt-1">{rowButtons(item)}</div>
              </li>
            ))}
          </ul>
          <div className="hidden lg:block">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-border/50 bg-slate-50/80 text-[11px] font-bold text-muted-foreground">
                  <th className="py-3.5 px-5">Candidate</th>
                  <th className="py-3.5 px-5">Company &amp; Job</th>
                  <th className="py-3.5 px-5">Interviewer &amp; Date</th>
                  <th className="py-3.5 px-5">Rating</th>
                  <th className="py-3.5 px-5">Status</th>
                  <th className="py-3.5 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50 text-sm">
                {shown.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/60">
                    <td className="py-4 px-5">
                      <p className="font-bold text-foreground">{item.name}</p>
                      <p className="text-xs text-muted-foreground">{item.primarySkill} • {item.experience}</p>
                    </td>
                    <td className="py-4 px-5">
                      <p className="font-semibold text-slate-800 flex items-center gap-1.5">
                        <Building2 className="w-3.5 h-3.5 text-muted-foreground" />
                        {item.companyName}
                      </p>
                      <p className="text-xs text-muted-foreground">{item.jobCode}</p>
                    </td>
                    <td className="py-4 px-5">
                      <p className="text-slate-700 font-medium">{item.interviewerName}</p>
                      <p className="text-xs text-muted-foreground">{item.interviewDate}</p>
                    </td>
                    <td className="py-4 px-5">{stars(item)}</td>
                    <td className="py-4 px-5">
                      <span className={`px-2.5 py-1 rounded-full text-xs font-bold ${getStatusBadgeClasses(item.status)}`}>
                        {item.status}
                      </span>
                    </td>
                    <td className="py-4 px-5 text-right">
                      <div className="inline-flex gap-2 whitespace-nowrap">{rowButtons(item)}</div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          </>
        )}
      </div>

      <AdminTriagePanel
        open={triageOpen}
        onOpenChange={setTriageOpen}
        title="Summary of company ratings"
        mode="company_rating_review"
        subject={
          selectedProfile
            ? {
                name: selectedProfile.name,
                company: selectedProfile.companyName,
                primarySkill: selectedProfile.primarySkill,
                rating: selectedProfile.numericRating,
                feedback: selectedProfile.feedback,
                status: selectedProfile.status,
              }
            : null
        }
        subjectLabel={selectedProfile ? `${selectedProfile.name} • ${selectedProfile.companyName}` : ""}
      />
    </div>
  );
}
