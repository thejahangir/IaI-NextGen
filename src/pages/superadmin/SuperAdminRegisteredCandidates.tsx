import { useEffect, useState, useMemo } from "react";
import { motion, AnimatePresence } from "motion/react";
import { Search, RotateCcw, X, Eye, Download, Trash2, CheckCircle, XCircle, User, ChevronLeft, ChevronRight, LayoutGrid, List, Loader2, Sparkles } from "lucide-react";
import { SearchableSelect } from "../../components/SearchableSelect";
import { supabase, unwrapRel } from "../../../lib/supabase";
import { AdminBriefingCard, AdminTriagePanel } from "../../components/SuperAdminAIComponents";

type CandidateView = {
  id: string;
  shortId: string;
  name: string;
  email: string;
  mobile: string;
  primarySkill: string;
  experience: string;
  registeredDate: string;
  isoDate: string;
  verified: boolean;
  interviewDate: string;
  rating: string;
  status: string;
  registrationSource: string;
};

export default function SuperAdminRegisteredCandidates() {
  const [data, setData] = useState<CandidateView[]>([]);
  const [skills, setSkills] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState({ startDate: "", endDate: "", primarySkill: "" });
  const [appliedFilters, setAppliedFilters] = useState({ startDate: "", endDate: "", primarySkill: "" });
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 8;
  const [view, setView] = useState<'card' | 'grid'>('card');
  
  const [showModal, setShowModal] = useState(false);
  const [selectedCandidate, setSelectedCandidate] = useState<CandidateView | null>(null);
  const [triageOpen, setTriageOpen] = useState(false);
  const [triageTarget, setTriageTarget] = useState<CandidateView | null>(null);

  const loadCandidates = async () => {
    if (!supabase) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const [candRes, skillRes] = await Promise.all([
      supabase
        .from("candidates")
        .select(`
          id,
          full_name,
          email,
          phone,
          experience_years,
          registration_source,
          status,
          is_verified,
          created_at,
          skill:skills(name),
          interviews(scheduled_at, rating)
        `)
        .order("created_at", { ascending: false }),
      supabase.from("skills").select("name").order("name"),
    ]);

    if (!skillRes.error && skillRes.data) {
      setSkills(skillRes.data.map((s) => s.name));
    }

    if (!candRes.error && candRes.data) {
      const mapped: CandidateView[] = candRes.data.map((row: any, idx: number) => {
        const skl = unwrapRel<any>(row.skill);
        const intvList: any[] = Array.isArray(row.interviews) ? row.interviews : row.interviews ? [row.interviews] : [];
        const latestIntv = intvList[0];
        const isoDate = row.created_at ? row.created_at.slice(0, 10) : "";

        return {
          id: row.id,
          shortId: `CAN-${2001 + idx}`,
          name: row.full_name,
          email: row.email,
          mobile: row.phone ?? "—",
          primarySkill: skl?.name ?? "General",
          experience: `${row.experience_years} Years`,
          registeredDate: isoDate,
          isoDate,
          verified: Boolean(row.is_verified),
          interviewDate: latestIntv?.scheduled_at ? latestIntv.scheduled_at.slice(0, 10) : "Not Scheduled",
          rating: latestIntv?.rating !== null && latestIntv?.rating !== undefined ? `${latestIntv.rating}/5` : "Pending",
          status: row.status,
          registrationSource: row.registration_source,
        };
      });
      setData(mapped);
    }
    setLoading(false);
  };

  useEffect(() => {
    loadCandidates();
  }, []);

  const filteredData = useMemo(() => {
    return data.filter(item => {
      if (appliedFilters.primarySkill && item.primarySkill !== appliedFilters.primarySkill) return false;
      if (appliedFilters.startDate && item.isoDate < appliedFilters.startDate) return false;
      if (appliedFilters.endDate && item.isoDate > appliedFilters.endDate) return false;
      return true;
    });
  }, [data, appliedFilters]);

  const handleSearch = () => {
    setAppliedFilters(filters);
    setCurrentPage(1);
  };

  const handleReset = () => {
    setFilters({ startDate: "", endDate: "", primarySkill: "" });
    setAppliedFilters({ startDate: "", endDate: "", primarySkill: "" });
    setCurrentPage(1);
  };

  const handleView = (item: CandidateView) => {
    setSelectedCandidate(item);
    setShowModal(true);
  };

  const handleDelete = async (id: string) => {
    if (supabase) {
      const { error } = await supabase.from("candidates").delete().eq("id", id);
      if (!error) await loadCandidates();
      return;
    }
    setData(data.filter(item => item.id !== id));
  };

  const handleDownload = (item: CandidateView) => {
    const content = [
      `Candidate Dossier: ${item.name} (${item.shortId})`,
      `Email: ${item.email}`,
      `Mobile: ${item.mobile}`,
      `Primary Skill: ${item.primarySkill}`,
      `Experience: ${item.experience}`,
      `Status: ${item.status} (${item.verified ? "Verified" : "Unverified"})`,
      `Rating: ${item.rating}`,
      `Registration Source: ${item.registrationSource}`,
      `Registered Date: ${item.registeredDate}`,
    ].join("\n");
    const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${item.name.replace(/\s+/g, "_")}_Profile.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const totalPages = Math.ceil(filteredData.length / itemsPerPage);
  const paginatedData = filteredData.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

  return (
    <div className="space-y-6 relative">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h2 className="text-3xl font-bold font-heading text-foreground tracking-tight">Registered Candidates</h2>
          <p className="text-muted-foreground mt-1">Manage and view all registered candidates under Candidate profile.</p>
        </div>
        <div className="flex bg-secondary/50 p-1 rounded-xl border border-border/50 self-end sm:self-auto shrink-0">
          <button
            onClick={() => setView('card')}
            className={`min-h-9 py-1.5 px-4 text-sm flex items-center gap-2 rounded-lg font-bold transition-all ${
              view === 'card' 
                ? 'bg-white text-primary shadow-sm ring-1 ring-border/50' 
                : 'text-muted-foreground hover:text-foreground hover:bg-white/50'
            }`}
          >
            <LayoutGrid className="w-4 h-4" />
            <span className="hidden sm:inline">Cards</span>
          </button>
          <button
            onClick={() => setView('grid')}
            className={`min-h-9 py-1.5 px-4 text-sm flex items-center gap-2 rounded-lg font-bold transition-all ${
              view === 'grid' 
                ? 'bg-white text-primary shadow-sm ring-1 ring-border/50' 
                : 'text-muted-foreground hover:text-foreground hover:bg-white/50'
            }`}
          >
            <List className="w-4 h-4" />
            <span className="hidden sm:inline">Table</span>
          </button>
        </div>
      </div>

      {/* AI Candidate Pool Insights */}
      <AdminBriefingCard
        title="AI summary of registered candidates"
        subtitle="Find profiles not yet checked, skills that are short, and candidates who are not moving forward."
        scope="Registered Candidates Directory"
        summaryData={{
          total: filteredData.length,
          verified: filteredData.filter((c) => c.verified).length,
          rated: filteredData.filter((c) => c.rating !== "Pending").length,
          selfRegistered: filteredData.filter((c) => c.registrationSource === "self_registered").length,
          topSkills: [...new Set(filteredData.map((c) => c.primarySkill))].slice(0, 8),
        }}
        buttonLabel="Check Candidates"
      />

      {/* Filter Panel */}
      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-white rounded-2xl shadow-sm border border-border/50 hover:shadow-lg hover:border-primary/20 transition-all duration-300"
      >
        <div className="p-3 flex flex-col sm:flex-row gap-3 items-center justify-between">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 w-full sm:w-auto flex-1 max-w-3xl">
            <div className="flex flex-col">
              <label className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest mb-1 ml-1">Start Date</label>
              <input
                type="date"
                value={filters.startDate}
                onChange={(e) => setFilters({ ...filters, startDate: e.target.value })}
                className="w-full h-9 px-3 bg-secondary/40 border border-border/50 rounded-xl text-sm font-medium focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all hover:border-primary/40 text-foreground"
              />
            </div>
            <div className="flex flex-col">
              <label className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest mb-1 ml-1">End Date</label>
              <input
                type="date"
                value={filters.endDate}
                onChange={(e) => setFilters({ ...filters, endDate: e.target.value })}
                className="w-full h-9 px-3 bg-secondary/40 border border-border/50 rounded-xl text-sm font-medium focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all hover:border-primary/40 text-foreground"
              />
            </div>
            <div className="flex flex-col">
              <label className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest mb-1 ml-1">Primary Skill</label>
              <SearchableSelect
                options={skills.map((name) => ({ label: name, value: name }))}
                value={filters.primarySkill}
                onChange={(val) => setFilters({ ...filters, primarySkill: val })}
                placeholder="Select Skill"
                className="w-full h-9"
              />
            </div>
          </div>

          <div className="flex items-end gap-2 w-full sm:w-auto mt-5 sm:mt-0">
            <button 
              onClick={handleReset}
              className="flex items-center justify-center gap-2 min-h-9 py-1.5 px-4 bg-[#00A94B] text-white text-sm font-bold rounded-xl shadow-sm hover:bg-[#00A94B]/90 transition-all active:scale-95"
            >
              <RotateCcw className="w-4 h-4" />
              Reset
            </button>
            <button 
              onClick={handleSearch}
              className="min-h-9 py-1.5 px-4 text-sm flex items-center justify-center gap-2 bg-primary text-white font-bold rounded-xl shadow-sm shadow-primary/20 hover:bg-primary/90 transition-all active:scale-95"
            >
              <Search className="w-4 h-4" />
              Search
            </button>
          </div>
        </div>
      </motion.div>

      {/* Data Section */}
      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.1 }}
      >
        {loading ? (
          <div className="bg-white rounded-2xl border border-border/50 shadow-sm p-16 flex flex-col items-center justify-center text-center gap-3">
            <Loader2 className="w-7 h-7 animate-spin text-primary" />
            <p className="text-sm text-muted-foreground font-medium">Loading candidates...</p>
          </div>
        ) : filteredData.length === 0 ? (
          <div className="bg-white rounded-2xl border border-border/50 shadow-sm p-16 flex flex-col items-center justify-center text-center hover:shadow-lg hover:border-primary/20 transition-all duration-300">
            <div className="w-16 h-16 bg-secondary rounded-full flex items-center justify-center mb-4">
              <User className="w-8 h-8 text-muted-foreground" />
            </div>
            <h3 className="text-lg font-bold text-foreground mb-2">No Data Yet</h3>
            <p className="text-muted-foreground max-w-sm">No registered candidates found matching your criteria.</p>
          </div>
        ) : view === 'grid' ? (
          <div className="overflow-x-auto bg-white rounded-2xl border border-border/50 shadow-sm hover:shadow-lg hover:border-primary/20 transition-all duration-300">
            <table className="w-full text-sm text-left whitespace-nowrap">
            <thead className="text-xs text-muted-foreground uppercase bg-secondary/50 border-b border-border/50">
              <tr>
                <th className="px-6 py-4 font-bold tracking-widest">Unique ID</th>
                <th className="px-6 py-4 font-bold tracking-widest">Name</th>
                <th className="px-6 py-4 font-bold tracking-widest">Primary Skill</th>
                <th className="px-6 py-4 font-bold tracking-widest">Experience</th>
                <th className="px-6 py-4 font-bold tracking-widest">Verified</th>
                <th className="px-6 py-4 font-bold tracking-widest">Rating</th>
                <th className="px-6 py-4 font-bold tracking-widest text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/50">
              {paginatedData.map((item) => (
                <tr key={item.id} className="hover:bg-primary/5 transition-colors group">
                  <td className="px-6 py-4 font-bold text-foreground">{item.shortId}</td>
                  <td className="px-6 py-4 text-muted-foreground font-medium">{item.name}</td>
                  <td className="px-6 py-4 text-muted-foreground">{item.primarySkill}</td>
                  <td className="px-6 py-4 text-muted-foreground">{item.experience}</td>
                  <td className="px-6 py-4">
                    {item.verified ? (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-emerald-500/10 text-emerald-600 text-xs font-bold">
                        <CheckCircle className="w-3.5 h-3.5" />
                        Yes
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-amber-500/10 text-amber-600 text-xs font-bold">
                        <XCircle className="w-3.5 h-3.5" />
                        No
                      </span>
                    )}
                  </td>
                  <td className="px-6 py-4 font-bold text-foreground">{item.rating}</td>
                  <td className="px-6 py-4">
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => { setTriageTarget(item); setTriageOpen(true); }}
                        className="p-1.5 rounded-lg bg-blue-50 text-[#0085F7] hover:bg-[#0085F7] hover:text-white transition-colors"
                        title="AI ready check"
                      >
                        <Sparkles className="w-4 h-4" />
                      </button>
                      <button 
                        onClick={() => handleDownload(item)}
                        className="p-1.5 rounded-lg bg-blue-500/10 text-blue-600 hover:bg-blue-500 hover:text-white transition-colors"
                        title="Download Profile Summary"
                      >
                        <Download className="w-4 h-4" />
                      </button>
                      <button 
                        onClick={() => handleView(item)}
                        className="p-1.5 rounded-lg bg-indigo-500/10 text-indigo-600 hover:bg-indigo-500 hover:text-white transition-colors"
                        title="View Details"
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                      <button 
                        onClick={() => handleDelete(item.id)}
                        className="p-1.5 rounded-lg bg-red-500/10 text-red-600 hover:bg-red-500 hover:text-white transition-colors"
                        title="Delete"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
            </table>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {paginatedData.map((item) => (
              <div key={item.id} className="bg-white rounded-2xl border border-slate-200 shadow-md p-5 hover:shadow-lg transition-all group flex flex-col relative overflow-hidden">
                
                <div className="flex justify-between items-start mb-4">
                  <div className="flex items-center gap-3">
                    <div className="w-11 h-11 rounded-full bg-secondary/80 flex items-center justify-center text-foreground font-bold text-lg uppercase shadow-sm border border-slate-200">
                      {item.name.charAt(0)}
                    </div>
                    <div>
                      <h3 className="font-bold text-foreground truncate max-w-[150px] leading-tight mb-0.5 flex items-center gap-1.5">
                        {item.name}
                        {item.verified ? (
                          <CheckCircle className="w-4 h-4 text-blue-500 shrink-0" title="Verified Candidate" />
                        ) : (
                          <XCircle className="w-4 h-4 text-red-500 shrink-0" title="Unverified Candidate" />
                        )}
                      </h3>
                      <p className="text-xs text-muted-foreground tracking-wide font-medium">{item.shortId} • {item.status}</p>
                    </div>
                  </div>
                </div>

                <div className="space-y-3 flex-1 mb-2">
                  <div className="flex items-center justify-between p-2.5 rounded-xl bg-secondary/30 border border-slate-200">
                    <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest flex items-center gap-1.5"><span className="w-1.5 h-1.5 rounded-full bg-primary" /> Skill & Exp</span>
                    <span className="text-xs font-black text-foreground">{item.primarySkill} • {item.experience}</span>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="flex flex-col p-2.5 rounded-xl bg-secondary/30 border border-slate-200">
                      <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest mb-1 flex items-center gap-1.5">Rating</span>
                      <span className={`text-xs font-black w-fit ${item.rating === "Pending" ? "text-destructive" : "text-primary"}`}>
                        {item.rating}
                      </span>
                    </div>
                    <div className="flex flex-col p-2.5 rounded-xl bg-secondary/30 border border-slate-200">
                      <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest mb-1 flex items-center gap-1.5">Registered</span>
                      <span className="text-xs font-black text-foreground">{item.registeredDate}</span>
                    </div>
                  </div>
                </div>

                <div className="mt-auto pt-4 border-t border-slate-200 flex items-center justify-between bg-white relative z-10">
                  <button
                    type="button"
                    onClick={() => { setTriageTarget(item); setTriageOpen(true); }}
                    className="flex-1 flex items-center justify-center py-2 text-[#0085F7] hover:bg-blue-50 rounded-xl transition-all"
                    title="AI ready check"
                  >
                    <Sparkles className="w-4 h-4" />
                  </button>
                  <div className="w-px h-4 bg-border/50 mx-1" />
                  <button 
                    onClick={() => handleDownload(item)}
                    className="flex-1 flex items-center justify-center py-2 text-blue-600 hover:bg-blue-50 hover:text-blue-700 rounded-xl transition-all"
                    title="Download Profile Summary"
                  >
                    <Download className="w-4 h-4" />
                  </button>
                  <div className="w-px h-4 bg-border/50 mx-1" />
                  <button 
                    onClick={() => handleView(item)}
                    className="flex-1 flex items-center justify-center py-2 text-indigo-600 hover:bg-indigo-50 hover:text-indigo-700 rounded-xl transition-all"
                    title="View Details"
                  >
                    <Eye className="w-4 h-4" />
                  </button>
                  <div className="w-px h-4 bg-border/50 mx-1" />
                  <button 
                    onClick={() => handleDelete(item.id)}
                    className="flex-1 flex items-center justify-center py-2 text-destructive hover:bg-destructive/10 hover:text-destructive rounded-xl transition-all"
                    title="Delete"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </motion.div>

      {/* Pagination Controls */}
      {totalPages > 1 && filteredData.length > 0 && (
        <motion.div 
          layout
          className="flex items-center justify-between bg-white px-4 py-3 sm:px-6 rounded-2xl border border-border/50 shadow-sm mt-4"
        >
          <div className="hidden sm:flex sm:flex-1 sm:items-center sm:justify-between">
            <div>
              <p className="text-sm text-muted-foreground">
                Showing <span className="font-medium text-foreground">{(currentPage - 1) * itemsPerPage + 1}</span> to <span className="font-medium text-foreground">{Math.min(currentPage * itemsPerPage, filteredData.length)}</span> of{' '}
                <span className="font-medium text-foreground">{filteredData.length}</span> results
              </p>
            </div>
            <div>
              <nav className="isolate inline-flex -space-x-px rounded-xl shadow-sm" aria-label="Pagination">
                <button
                  onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                  disabled={currentPage === 1}
                  className="relative inline-flex items-center rounded-l-xl px-2 py-2 text-muted-foreground ring-1 ring-inset ring-border/50 hover:bg-secondary focus:z-20 focus:outline-offset-0 disabled:opacity-50 disabled:hover:bg-transparent transition-colors"
                >
                  <span className="sr-only">Previous</span>
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                </button>
                
                {[...Array(totalPages)].map((_, idx) => {
                  const pageNumber = idx + 1;
                  const isCurrent = pageNumber === currentPage;
                  
                  if (
                    pageNumber === 1 || 
                    pageNumber === totalPages || 
                    (pageNumber >= currentPage - 1 && pageNumber <= currentPage + 1)
                  ) {
                    return (
                      <button
                        key={pageNumber}
                        onClick={() => setCurrentPage(pageNumber)}
                        className={`relative inline-flex items-center px-4 py-2 text-sm font-semibold ring-1 ring-inset ring-border/50 focus:z-20 focus:outline-offset-0 transition-colors ${
                          isCurrent 
                            ? 'z-10 bg-primary text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary' 
                            : 'text-foreground hover:bg-secondary'
                        }`}
                      >
                        {pageNumber}
                      </button>
                    );
                  } else if (
                    pageNumber === currentPage - 2 || 
                    pageNumber === currentPage + 2
                  ) {
                    return (
                      <span key={pageNumber} className="relative inline-flex items-center px-4 py-2 text-sm font-semibold text-muted-foreground ring-1 ring-inset ring-border/50 focus:outline-offset-0">
                        ...
                      </span>
                    );
                  }
                  return null;
                })}

                <button
                  onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                  disabled={currentPage === totalPages}
                  className="relative inline-flex items-center rounded-r-xl px-2 py-2 text-muted-foreground ring-1 ring-inset ring-border/50 hover:bg-secondary focus:z-20 focus:outline-offset-0 disabled:opacity-50 disabled:hover:bg-transparent transition-colors"
                >
                  <span className="sr-only">Next</span>
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </nav>
            </div>
          </div>
          
          {/* Mobile Pagination */}
          <div className="flex flex-1 justify-between sm:hidden items-center">
            <button
              onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
              disabled={currentPage === 1}
              className="relative inline-flex items-center rounded-xl border border-border/50 bg-white px-4 py-2 text-sm font-medium text-foreground hover:bg-secondary disabled:opacity-50"
            >
              Previous
            </button>
            <span className="text-sm font-medium text-muted-foreground">
              {currentPage} / {totalPages}
            </span>
            <button
              onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
              disabled={currentPage === totalPages}
              className="relative inline-flex items-center rounded-xl border border-border/50 bg-white px-4 py-2 text-sm font-medium text-foreground hover:bg-secondary disabled:opacity-50"
            >
              Next
            </button>
          </div>
        </motion.div>
      )}

      {/* View Modal */}
      <AnimatePresence>
        {showModal && selectedCandidate && (
          <>
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[100]"
              onClick={() => setShowModal(false)}
            />
            <motion.div 
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-full max-w-3xl bg-white rounded-3xl shadow-2xl z-[101] flex flex-col max-h-[90vh] border border-border/50"
            >
              {/* Modal Header */}
              <div className="flex items-center justify-between p-6 border-b border-border/50 shrink-0">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-primary/10 rounded-lg">
                    <User className="w-5 h-5 text-primary" />
                  </div>
                  <div>
                    <h3 className="text-xl font-bold font-heading text-foreground tracking-tight">Candidate Details</h3>
                    <p className="text-sm font-bold text-foreground mt-0.5">{selectedCandidate.shortId} - {selectedCandidate.name}</p>
                  </div>
                </div>
                <button 
                  onClick={() => setShowModal(false)}
                  className="p-2 rounded-full hover:bg-secondary text-muted-foreground transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              
              <div className="p-6 overflow-y-auto flex-1 bg-white">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 p-6 bg-secondary/30 rounded-2xl border border-border/50">
                  <div className="space-y-4">
                    <div>
                      <p className="text-[11px] font-bold text-muted-foreground uppercase tracking-widest mb-1">Email ID</p>
                      <p className="text-[14px] font-semibold text-foreground">{selectedCandidate.email}</p>
                    </div>
                    <div>
                      <p className="text-[11px] font-bold text-muted-foreground uppercase tracking-widest mb-1">Mobile No</p>
                      <p className="text-[14px] font-semibold text-foreground">{selectedCandidate.mobile}</p>
                    </div>
                    <div>
                      <p className="text-[11px] font-bold text-muted-foreground uppercase tracking-widest mb-1">Primary Skill</p>
                      <p className="text-[14px] font-semibold text-foreground">{selectedCandidate.primarySkill}</p>
                    </div>
                    <div>
                      <p className="text-[11px] font-bold text-muted-foreground uppercase tracking-widest mb-1">Experience</p>
                      <p className="text-[14px] font-semibold text-foreground">{selectedCandidate.experience}</p>
                    </div>
                  </div>
                  
                  <div className="space-y-4">
                    <div>
                      <p className="text-[11px] font-bold text-muted-foreground uppercase tracking-widest mb-1">Registered Date</p>
                      <p className="text-[14px] font-semibold text-foreground">{selectedCandidate.registeredDate}</p>
                    </div>
                    <div>
                      <p className="text-[11px] font-bold text-muted-foreground uppercase tracking-widest mb-1">Verified</p>
                      <p className="text-[14px] font-semibold text-foreground">
                        {selectedCandidate.verified ? "Yes (Verified)" : "No (Pending)"}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] font-bold text-muted-foreground uppercase tracking-widest mb-1">Interview Date</p>
                      <p className="text-[14px] font-semibold text-foreground">{selectedCandidate.interviewDate}</p>
                    </div>
                    <div>
                      <p className="text-[11px] font-bold text-muted-foreground uppercase tracking-widest mb-1">Rating</p>
                      <p className="text-[14px] font-semibold text-foreground">{selectedCandidate.rating}</p>
                    </div>
                  </div>
                </div>
              </div>
              
              {/* Footer Buttons */}
              <div className="px-6 py-4 flex justify-end gap-3 border-t border-border/50 shrink-0 bg-secondary/10 rounded-b-3xl">
                <button 
                  onClick={() => setShowModal(false)}
                  className="min-h-9 py-1.5 px-4 text-sm font-bold text-secondary-foreground bg-white border border-border/50 hover:bg-secondary rounded-xl shadow-sm transition-all active:scale-95"
                >
                  Close
                </button>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
      <AdminTriagePanel
        open={triageOpen}
        onOpenChange={setTriageOpen}
        title="AI check: is this candidate ready?"
        mode="candidate_readiness_review"
        subject={
          triageTarget
            ? {
                name: triageTarget.name,
                primarySkill: triageTarget.primarySkill,
                experience: triageTarget.experience,
                verified: triageTarget.verified,
                rating: triageTarget.rating,
                status: triageTarget.status,
                source: triageTarget.registrationSource,
              }
            : null
        }
        subjectLabel={triageTarget ? `${triageTarget.name} • ${triageTarget.primarySkill}` : ""}
      />
    </div>
  );
}

