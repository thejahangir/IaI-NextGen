import { useEffect, useState, useMemo } from "react";
import { motion } from "motion/react";
import { AdminBriefingCard } from "../../components/SuperAdminAIComponents";
import { HelperGroup, WhyNotSelectedCard } from "../../components/AccountManagerAITools";
import { Search, RotateCcw, FileText, CalendarCheck, Star, Building2, Loader2 } from "lucide-react";
import { SearchableSelect } from "../../components/SearchableSelect";
import { supabase, unwrapRel } from "../../../lib/supabase";

type RecruiterPipeline = { name: string; received: number; scheduled: number; rated: number; completed: number; waitingForRating: number };
type CompanyPipeline = { id: string; companyName: string; recruiters: RecruiterPipeline[] };

export default function AccountManagerProfilesDashboard() {
  const [data, setData] = useState<CompanyPipeline[]>([]);
  const [companyOptions, setCompanyOptions] = useState<{ label: string; value: string }[]>([]);
  const [recruiterOptions, setRecruiterOptions] = useState<{ label: string; value: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterCompany, setFilterCompany] = useState("");
  const [filterRecruiter, setFilterRecruiter] = useState("");
  const [localRecruiterFilters, setLocalRecruiterFilters] = useState<Record<string, string>>({});
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [showQuiet, setShowQuiet] = useState(false);

  const loadPipeline = async (from = dateFrom, to = dateTo) => {
    if (!supabase) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const [compRes, candRes, intvRes] = await Promise.all([
      supabase.from("companies").select("id, name, account_manager:iai_users(full_name)").order("name"),
      supabase.from("candidates").select("id, company_id, created_at"),
      supabase.from("interviews").select("id, company_id, scheduled_at, status, rating"),
    ]);

    const cands = (candRes.data ?? []).filter((c) => {
      const d = c.created_at.slice(0, 10);
      if (from && d < from) return false;
      if (to && d > to) return false;
      return true;
    });
    const intvs = (intvRes.data ?? []).filter((i) => {
      const d = i.scheduled_at.slice(0, 10);
      if (from && d < from) return false;
      if (to && d > to) return false;
      return true;
    });

    if (!compRes.error && compRes.data) {
      const mgrNames = new Set<string>();
      const pipelines: CompanyPipeline[] = compRes.data.map((comp: any) => {
        const mgr = unwrapRel<any>(comp.account_manager);
        const mgrName = mgr?.full_name ?? "Unassigned";
        mgrNames.add(mgrName);
        const received = cands.filter((c) => c.company_id === comp.id).length;
        const compIntvs = intvs.filter((i) => i.company_id === comp.id);
        return {
          id: comp.id,
          companyName: comp.name,
          recruiters: [{
            name: mgrName,
            received,
            scheduled: compIntvs.length,
            rated: compIntvs.filter((i) => i.rating !== null).length,
            completed: compIntvs.filter((i) => i.status === "completed").length,
            waitingForRating: compIntvs.filter((i) => i.status === "completed" && i.rating === null).length,
          }],
        };
      });
      setData(pipelines);
      setCompanyOptions(pipelines.map((p) => ({ label: p.companyName, value: p.companyName })));
      setRecruiterOptions(Array.from(mgrNames).sort().map((n) => ({ label: n, value: n })));
    }
    setLoading(false);
  };

  useEffect(() => {
    loadPipeline("", "");
  }, []);

  const filteredData = useMemo(() => {
    return data.map(item => {
      const matchCompany = filterCompany ? item.companyName === filterCompany : true;
      if (!matchCompany) return null;

      const hasGlobalRecruiter = filterRecruiter 
        ? item.recruiters.some(r => r.name === filterRecruiter)
        : true;
      if (!hasGlobalRecruiter) return null;

      let targetRecruiterName: string | null = null;
      if (filterRecruiter) {
        targetRecruiterName = filterRecruiter;
      } else if (localRecruiterFilters[item.id]) {
        targetRecruiterName = localRecruiterFilters[item.id];
      }

      const activeRecruiters = targetRecruiterName 
        ? item.recruiters.filter(r => r.name === targetRecruiterName)
        : item.recruiters;

      return {
        ...item,
        displayRecruiters: item.recruiters, 
        activeRecruiterValue: targetRecruiterName,
        profilesReceived: activeRecruiters.reduce((s, r) => s + r.received, 0),
        profilesScheduled: activeRecruiters.reduce((s, r) => s + r.scheduled, 0),
        profilesRated: activeRecruiters.reduce((s, r) => s + r.rated, 0),
        interviewsCompleted: activeRecruiters.reduce((s, r) => s + r.completed, 0),
        waitingForRating: activeRecruiters.reduce((s, r) => s + r.waitingForRating, 0),
      };
    })
      .filter((x): x is NonNullable<typeof x> => Boolean(x))
      // Busiest first, so the companies with work are at the top.
      .sort((a, b) => b.profilesReceived + b.profilesScheduled - (a.profilesReceived + a.profilesScheduled) || a.companyName.localeCompare(b.companyName));
  }, [data, filterCompany, filterRecruiter, localRecruiterFilters]);

  const isQuiet = (x: { profilesReceived: number; profilesScheduled: number; profilesRated: number }) => x.profilesReceived + x.profilesScheduled + x.profilesRated === 0;
  const quietCount = filteredData.filter(isQuiet).length;
  // A chosen company always shows, even with no profiles.
  const shownData = showQuiet || filterCompany ? filteredData : filteredData.filter((x) => !isQuiet(x));
  const maxReceived = Math.max(1, ...filteredData.map((x) => x.profilesReceived));

  // KPI Calculations based on filtered data
  const stats = useMemo(() => {
    return {
      received: filteredData.reduce((acc, curr) => acc + curr.profilesReceived, 0),
      scheduled: filteredData.reduce((acc, curr) => acc + curr.profilesScheduled, 0),
      rated: filteredData.reduce((acc, curr) => acc + curr.profilesRated, 0),
      completed: filteredData.reduce((acc, curr) => acc + curr.interviewsCompleted, 0),
      waitingForRating: filteredData.reduce((acc, curr) => acc + curr.waitingForRating, 0)
    };
  }, [filteredData]);

  const handleSearch = () => {
    loadPipeline(dateFrom, dateTo);
  };

  const handleReset = () => {
    setFilterCompany("");
    setFilterRecruiter("");
    setLocalRecruiterFilters({});
    setDateFrom("");
    setDateTo("");
    loadPipeline("", "");
  };

  const calculatePercentage = (value: number, total: number) => {
    if (total === 0) return 0;
    return Math.min(100, Math.round((value / total) * 100));
  };

  return (
    <div className="space-y-8 relative pb-10">
      {/* Header Section */}
      <div>
        <h2 className="text-3xl font-bold font-heading text-foreground tracking-tight">Profiles Dashboard</h2>
        <p className="text-muted-foreground mt-1">Overview of candidate profiles across companies.</p>
      </div>

      <HelperGroup>
      <AdminBriefingCard
        title="Summary of client candidates"
        subtitle="A short summary of profiles, interviews and ratings for each client company"
        scope="account_manager_profiles_dashboard"
        summaryData={{
          // Clear names, because the AI only sees these words and numbers.
          totals: {
            candidateProfilesForClients: stats.received,
            interviewsIncludingUpcomingAndCancelled: stats.scheduled,
            interviewsCompleted: stats.completed,
            interviewsRated: stats.rated,
            completedInterviewsWaitingForRating: stats.waitingForRating,
          },
          clientCompanies: filteredData.length,
          companyBreakdown: filteredData.slice(0, 30).map((c) => ({
            clientCompany: c.companyName,
            candidateProfilesForClient: c.profilesReceived,
            interviewsIncludingUpcomingAndCancelled: c.profilesScheduled,
            interviewsCompleted: c.interviewsCompleted,
            interviewsRated: c.profilesRated,
            completedInterviewsWaitingForRating: c.waitingForRating,
          })),
        }}
      />

      <WhyNotSelectedCard />
      </HelperGroup>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <motion.div 
          initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}
          className="bg-gradient-to-br from-blue-500/10 to-blue-600/5 p-4 rounded-2xl border border-blue-500/20 relative overflow-hidden group"
        >
          <div className="absolute top-0 right-0 p-3 opacity-10 group-hover:opacity-20 group-hover:scale-110 transition-all duration-500">
            <FileText className="w-16 h-16 text-blue-600" />
          </div>
          <div className="relative z-10 flex items-center gap-4">
            <div className="w-10 h-10 bg-blue-500/20 rounded-xl flex items-center justify-center border border-blue-500/30 shrink-0">
              <FileText className="w-5 h-5 text-blue-600" />
            </div>
            <div>
              <p className="text-xs font-bold text-slate-900 mb-0.5">Total Received</p>
              <h3 className="text-2xl font-black text-foreground">{stats.received}</h3>
            </div>
          </div>
        </motion.div>

        <motion.div 
          initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }}
          className="bg-gradient-to-br from-purple-500/10 to-purple-600/5 p-4 rounded-2xl border border-purple-500/20 relative overflow-hidden group"
        >
          <div className="absolute top-0 right-0 p-3 opacity-10 group-hover:opacity-20 group-hover:scale-110 transition-all duration-500">
            <CalendarCheck className="w-16 h-16 text-purple-600" />
          </div>
          <div className="relative z-10 flex items-center gap-4">
            <div className="w-10 h-10 bg-purple-500/20 rounded-xl flex items-center justify-center border border-purple-500/30 shrink-0">
              <CalendarCheck className="w-5 h-5 text-purple-600" />
            </div>
            <div>
              <p className="text-xs font-bold text-slate-900 mb-0.5">Profiles Scheduled</p>
              <h3 className="text-2xl font-black text-foreground">{stats.scheduled}</h3>
            </div>
          </div>
        </motion.div>

        <motion.div 
          initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }}
          className="bg-gradient-to-br from-emerald-500/10 to-emerald-600/5 p-4 rounded-2xl border border-emerald-500/20 relative overflow-hidden group"
        >
          <div className="absolute top-0 right-0 p-3 opacity-10 group-hover:opacity-20 group-hover:scale-110 transition-all duration-500">
            <Star className="w-16 h-16 text-emerald-600" />
          </div>
          <div className="relative z-10 flex items-center gap-4">
            <div className="w-10 h-10 bg-emerald-500/20 rounded-xl flex items-center justify-center border border-emerald-500/30 shrink-0">
              <Star className="w-5 h-5 text-emerald-600" />
            </div>
            <div>
              <p className="text-xs font-bold text-slate-900 mb-0.5">Profiles Rated</p>
              <h3 className="text-2xl font-black text-foreground">{stats.rated}</h3>
            </div>
          </div>
        </motion.div>
      </div>

      {/* Filter Bar */}
      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.4 }}
        className="bg-white/80 backdrop-blur-xl p-4 rounded-3xl shadow-sm border border-border/50 flex flex-col xl:flex-row items-center justify-between gap-4 relative z-10"
      >
        <div className="flex flex-wrap items-center gap-3 w-full xl:w-auto">
          <SearchableSelect
            options={companyOptions}
            value={filterCompany}
            onChange={(val) => setFilterCompany(val)}
            placeholder="Company"
            className="w-full sm:w-[180px] h-[48px] rounded-2xl bg-secondary/30 border-transparent focus:bg-white"
          />
          
          <SearchableSelect
            options={recruiterOptions}
            value={filterRecruiter}
            onChange={(val) => setFilterRecruiter(val)}
            placeholder="Recruiter"
            className="w-full sm:w-[180px] h-[48px] rounded-2xl bg-secondary/30 border-transparent focus:bg-white"
          />

          <div className="flex items-center h-[48px] bg-secondary/30 border border-transparent rounded-2xl overflow-hidden focus-within:ring-2 focus-within:ring-primary/20 focus-within:bg-white transition-all w-full sm:w-auto">
             <input type="date" value={dateFrom} onChange={e => setDateFrom(e.target.value)} className="px-3 h-full text-sm outline-none text-foreground bg-transparent w-full sm:w-[130px]" />
             <div className="px-2 text-[10px] font-bold text-muted-foreground uppercase h-full flex items-center border-x border-border/50">to</div>
             <input type="date" value={dateTo} onChange={e => setDateTo(e.target.value)} className="px-3 h-full text-sm outline-none text-foreground bg-transparent w-full sm:w-[130px]" />
          </div>
        </div>

        <div className="flex items-center gap-3 w-full xl:w-auto justify-end shrink-0 border-t xl:border-t-0 xl:border-l border-border/50 pt-4 xl:pt-0 xl:pl-5">
          <button 
            onClick={handleSearch}
            className="min-h-9 py-1.5 px-4 text-sm flex items-center justify-center gap-2 bg-primary text-white font-bold rounded-2xl shadow-lg shadow-primary/20 hover:bg-primary/90 transition-all active:scale-95 flex-1 sm:flex-none"
          >
            <Search className="w-4 h-4" />
            Search
          </button>
          <button 
            onClick={handleReset}
            className="flex items-center justify-center gap-2 h-[48px] px-5 bg-secondary text-muted-foreground hover:text-foreground text-sm font-bold rounded-2xl hover:bg-black/5 transition-all shrink-0 active:scale-95"
          >
            <RotateCcw className="w-4 h-4" />
            Reset
          </button>
        </div>
      </motion.div>

      {/* Enhanced List View */}
      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.5 }}
        className="space-y-4"
      >
        {loading ? (
          <div className="bg-white p-12 rounded-3xl border border-border/50 flex flex-col items-center justify-center text-center gap-3">
            <Loader2 className="w-7 h-7 animate-spin text-primary" />
            <p className="text-sm text-muted-foreground font-medium">Loading numbers...</p>
          </div>
        ) : shownData.map((item, index) => {
          const scheduledPercent = calculatePercentage(item.profilesScheduled, item.profilesReceived);
          const ratedPercent = calculatePercentage(item.profilesRated, item.profilesScheduled);

          return (
            <motion.div 
              key={item.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.5 + (index * 0.05) }}
              className="bg-white p-4 rounded-2xl border border-border/50 shadow-sm hover:shadow-md hover:border-primary/20 transition-all duration-300 group flex flex-col lg:flex-row items-center gap-6"
            >
              {/* Company Avatar & Identity */}
              <div className="flex items-center gap-4 w-full lg:w-[25%] shrink-0">
                <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-primary/10 to-primary/5 flex items-center justify-center shrink-0 border border-primary/10 group-hover:scale-105 transition-transform">
                  <span className="text-xl font-black text-primary">{item.companyName.charAt(0)}</span>
                </div>
                <div className="overflow-hidden w-full">
                  <h4 className="text-base font-bold text-foreground truncate">{item.companyName}</h4>
                  
                  {/* Recruiters List */}
                  <div className="flex flex-wrap items-center gap-1.5 mt-2 w-full">
                    {item.displayRecruiters.map((recruiterObj: any, i: number) => {
                      const recruiterValue = recruiterObj.name;
                      const isSelected = item.activeRecruiterValue === recruiterValue;
                      return (
                        <button 
                          key={i} 
                          onClick={() => {
                            // If global filter is active, don't allow local toggling to avoid confusion
                            if (filterRecruiter) return;
                            setLocalRecruiterFilters(prev => ({
                              ...prev,
                              [item.id]: isSelected ? "" : (recruiterValue || "")
                            }));
                          }}
                          className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold border truncate max-w-[120px] transition-colors ${filterRecruiter ? 'cursor-default opacity-80' : 'cursor-pointer'} ${
                            isSelected 
                              ? 'bg-primary text-white border-primary' 
                              : 'bg-secondary/50 text-muted-foreground border-border/50 hover:text-foreground hover:bg-secondary'
                          }`}
                          title={`Filter by ${recruiterObj.name}`}
                        >
                          {recruiterObj.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Pipeline Visualization */}
              <div className="w-full flex-1 grid grid-cols-1 md:grid-cols-3 gap-6 lg:border-l border-border/50 lg:px-6">
                
                {/* Received */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-blue-600">
                      <FileText className="w-3.5 h-3.5" />
                      Received
                    </div>
                    <span className="text-sm font-black text-foreground">{item.profilesReceived}</span>
                  </div>
                  <div className="h-2 w-full bg-blue-100 rounded-full overflow-hidden" title="Compared with the busiest company">
                    <div className="h-full bg-blue-500 rounded-full transition-all duration-1000 ease-out" style={{ width: `${calculatePercentage(item.profilesReceived, maxReceived)}%` }} />
                  </div>
                </div>

                {/* Scheduled */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-purple-600">
                      <CalendarCheck className="w-3.5 h-3.5" />
                      Scheduled
                    </div>
                    <div className="flex items-baseline gap-1.5">
                      <span className="text-sm font-black text-foreground">{item.profilesScheduled}</span>
                      <span className="text-[10px] font-bold text-muted-foreground">({scheduledPercent}%)</span>
                    </div>
                  </div>
                  <div className="h-2 w-full bg-purple-100 rounded-full overflow-hidden">
                    <div 
                      className="h-full bg-purple-500 rounded-full transition-all duration-1000 ease-out" 
                      style={{ width: `${scheduledPercent}%` }}
                    />
                  </div>
                </div>

                {/* Rated */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-600">
                      <Star className="w-3.5 h-3.5" />
                      Rated
                    </div>
                    <div className="flex items-baseline gap-1.5">
                      <span className="text-sm font-black text-foreground">{item.profilesRated}</span>
                      <span className="text-[10px] font-bold text-muted-foreground">({ratedPercent}%)</span>
                    </div>
                  </div>
                  <div className="h-2 w-full bg-emerald-100 rounded-full overflow-hidden">
                    <div 
                      className="h-full bg-emerald-500 rounded-full transition-all duration-1000 ease-out" 
                      style={{ width: `${ratedPercent}%` }}
                    />
                  </div>
                </div>

              </div>
            </motion.div>
          );
        })}

        {!loading && shownData.length === 0 && (
          <div className="bg-white p-10 rounded-2xl border border-dashed border-border flex flex-col items-center justify-center text-center">
            <div className="w-14 h-14 bg-secondary rounded-2xl flex items-center justify-center mb-3">
              <Building2 className="w-7 h-7 text-slate-900" />
            </div>
            <h3 className="text-lg font-bold text-foreground">{!filteredData.length ? "No companies match" : dateFrom || dateTo ? "No profiles in these dates" : "No profiles yet"}</h3>
            <p className="text-slate-900 mt-1 max-w-sm">{!filteredData.length ? "Try another company or recruiter, or press Reset." : dateFrom || dateTo ? "None of the companies got profiles, interviews or ratings in this time. Try wider dates." : "No company has profiles, interviews or ratings yet. They show here as soon as candidates are added."}</p>
          </div>
        )}

        {!loading && !filterCompany && quietCount > 0 && (
          <div className="flex justify-center">
            <button
              type="button"
              aria-expanded={showQuiet}
              onClick={() => setShowQuiet((v) => !v)}
              className="min-h-9 py-1.5 px-4 text-sm font-bold rounded-xl border border-slate-200 bg-white text-slate-900 hover:bg-slate-50 transition-colors"
            >
              {showQuiet ? "Hide Companies With No Profiles" : `Show All ${filteredData.length} Companies`}
            </button>
          </div>
        )}
      </motion.div>

    </div>
  );
}

