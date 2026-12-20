import { useEffect, useMemo, useState } from "react";
import { motion } from "motion/react";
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
  const avgRating = ratedProfiles.length
    ? (ratedProfiles.reduce((acc, p) => acc + p.numericRating, 0) / ratedProfiles.length).toFixed(2)
    : "0.00";

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-3xl font-bold font-heading text-foreground tracking-tight">View Company Ratings</h2>
          <p className="text-muted-foreground mt-1">Audit rated candidate interviews across client companies directly from Supabase.</p>
        </div>
        <div className="flex items-center gap-3">
          <div className="px-4 py-2 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-bold flex items-center gap-1.5">
            <Star className="w-4 h-4 fill-amber-500 text-amber-500" />
            Avg Score: {avgRating} / 5 ({ratedProfiles.length} rated)
          </div>
          <button
            type="button"
            onClick={loadData}
            className="p-2.5 bg-white border border-border rounded-xl text-muted-foreground hover:text-foreground"
            title="Reload"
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
      </div>

      <div className="bg-white rounded-2xl border border-border/50 shadow-sm overflow-hidden">
        {loading ? (
          <div className="p-16 flex flex-col items-center justify-center gap-3 text-muted-foreground">
            <Loader2 className="w-6 h-6 animate-spin text-primary" />
            <p className="text-sm font-medium">Loading interview ratings...</p>
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-16 text-center text-muted-foreground">
            <Star className="w-10 h-10 mx-auto mb-3 opacity-30" />
            <p className="font-semibold text-foreground">No rated profiles match your filters</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-border/50 bg-slate-50/80 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  <th className="py-3.5 px-5">Candidate</th>
                  <th className="py-3.5 px-5">Company &amp; Job</th>
                  <th className="py-3.5 px-5">Interviewer &amp; Date</th>
                  <th className="py-3.5 px-5">Rating</th>
                  <th className="py-3.5 px-5">Status</th>
                  <th className="py-3.5 px-5 text-right">AI &amp; Links</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50 text-sm">
                {filtered.map((item) => (
                  <motion.tr key={item.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="hover:bg-slate-50/60">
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
                    <td className="py-4 px-5">
                      {item.numericRating > 0 ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-50 text-amber-700 border border-amber-200 font-bold text-xs">
                          <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
                          {item.rating} / 5
                        </span>
                      ) : (
                        <span className="text-xs text-muted-foreground italic">Pending</span>
                      )}
                    </td>
                    <td className="py-4 px-5">
                      <span className={`px-2.5 py-1 rounded-full text-xs font-bold ${getStatusBadgeClasses(item.status)}`}>
                        {item.status}
                      </span>
                    </td>
                    <td className="py-4 px-5 text-right space-x-2 whitespace-nowrap">
                      {item.meetingUrl && (
                        <a
                          href={item.meetingUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-secondary hover:bg-secondary/80 text-foreground text-xs font-semibold"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          Meet
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedProfile(item);
                          setTriageOpen(true);
                        }}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-[#0085F7] text-xs font-bold"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        AI Summary
                      </button>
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
        title="AI Company Rating Insight"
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
