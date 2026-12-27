import { inRange, QuickViewBar, useQuickView } from "../../components/QuickView";
import { useEffect, useState, useMemo } from "react";
import { motion, AnimatePresence } from "motion/react";
import { Search, RotateCcw, X, Eye, Download, Trash2, CheckCircle, XCircle, User, ChevronLeft, ChevronRight, Loader2, Sparkles, Star, AlertTriangle } from "lucide-react";
import { MoreMenu } from "../../components/MoreMenu";
import { useUndoDelete } from "../../components/UndoDelete";
import { SearchableSelect } from "../../components/SearchableSelect";
import { supabase, unwrapRel } from "../../../lib/supabase";
import { AdminBriefingCard, AdminTriagePanel } from "../../components/SuperAdminAIComponents";

import { HelperGroup } from "../../components/AccountManagerAITools";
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

type Stage = "all" | "new" | "noInterview" | "booked" | "rated";

const STATUS_WORDS: Record<string, string> = { active: "Active", in_process: "In Progress", hired: "Selected", rejected: "Not Selected" };
const statusWord = (s: string) => STATUS_WORDS[s] ?? (s ? s.charAt(0).toUpperCase() + s.slice(1).replace(/_/g, " ") : "—");

const stageOf = (c: CandidateView): Exclude<Stage, "all" | "new"> =>
  c.rating !== "Pending" ? "rated" : c.interviewDate !== "Not Scheduled" ? "booked" : "noInterview";

export default function SuperAdminRegisteredCandidates() {
  const [data, setData] = useState<CandidateView[]>([]);
  const [skills, setSkills] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState({ startDate: "", endDate: "", primarySkill: "" });
  const [appliedFilters, setAppliedFilters] = useState({ startDate: "", endDate: "", primarySkill: "" });
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 10;
  const [stage, setStage] = useState<Stage>("all");
  const quick = useQuickView(["added", "rejected", "self"] as const);
  const [search, setSearch] = useState("");
  const [undoError, setUndoError] = useState("");
  const { remove, isHidden, toast } = useUndoDelete(setUndoError);
  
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

  const baseData = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.filter(item => {
      if (isHidden(item.id)) return false;
      if (q && !item.name.toLowerCase().includes(q) && !item.email.toLowerCase().includes(q)) return false;
      if (appliedFilters.primarySkill && item.primarySkill !== appliedFilters.primarySkill) return false;
      if (appliedFilters.startDate && item.isoDate < appliedFilters.startDate) return false;
      if (appliedFilters.endDate && item.isoDate > appliedFilters.endDate) return false;
      if (quick.show && !inRange(item.isoDate, quick.from, quick.to)) return false;
      if (quick.show === "rejected" && item.status !== "rejected") return false;
      if (quick.show === "self" && item.registrationSource !== "self_registered") return false;
      return true;
    });
  }, [data, appliedFilters, search, isHidden, quick.show, quick.from, quick.to]);

  const stageCounts = useMemo(() => {
    const c = { all: baseData.length, new: 0, noInterview: 0, booked: 0, rated: 0 };
    for (const item of baseData) {
      if (!item.verified) c.new++;
      c[stageOf(item)]++;
    }
    return c;
  }, [baseData]);

  const filteredData = useMemo(
    () => (stage === "all" ? baseData : stage === "new" ? baseData.filter((c) => !c.verified) : baseData.filter((c) => stageOf(c) === stage)),
    [baseData, stage],
  );

  useEffect(() => {
    setCurrentPage(1);
  }, [stage, search]);

  const handleSearch = () => {
    setAppliedFilters(filters);
    setCurrentPage(1);
  };
  // The list updates as soon as a filter changes.
  useEffect(() => {
    handleSearch();
  }, [filters]); // eslint-disable-line react-hooks/exhaustive-deps


  const handleReset = () => {
    setFilters({ startDate: "", endDate: "", primarySkill: "" });
    setAppliedFilters({ startDate: "", endDate: "", primarySkill: "" });
    setSearch("");
    setStage("all");
    setCurrentPage(1);
  };

  const handleView = (item: CandidateView) => {
    setSelectedCandidate(item);
    setShowModal(true);
  };

  // Delete at once, with a few seconds to undo.
  const deleteRow = (item: CandidateView) => {
    if (selectedCandidate?.id === item.id) setShowModal(false);
    remove(item.id, item.name || "this candidate", async () => {
      if (!supabase) return false;
      const { error } = await supabase.from("candidates").delete().eq("id", item.id);
      if (error) return false;
      await loadCandidates();
      return true;
    });
  };

  const openCheck = (item: CandidateView) => {
    setTriageTarget(item);
    setTriageOpen(true);
  };

  const moreItems = (item: CandidateView) => [
    { label: "Quick Check", icon: Sparkles, onClick: () => openCheck(item) },
    { label: "Download Summary", icon: Download, onClick: () => handleDownload(item) },
    { label: "Delete", icon: Trash2, danger: true, onClick: () => deleteRow(item) },
  ];

  const hasFilters = !!(filters.startDate || filters.endDate || filters.primarySkill || search);

  const stageTabs: { key: Stage; label: string }[] = [
    { key: "all", label: "All" },
    { key: "new", label: "Not Checked" },
    { key: "noInterview", label: "No Interview Yet" },
    { key: "booked", label: "Interview Booked" },
    { key: "rated", label: "Rated" },
  ];

  const checkedChip = (item: CandidateView) =>
    item.verified ? (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-700 text-xs font-bold">
        <CheckCircle className="w-3.5 h-3.5" />
        Checked
      </span>
    ) : (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-500/10 text-amber-700 text-xs font-bold">
        <XCircle className="w-3.5 h-3.5" />
        Not Checked
      </span>
    );

  const ratingText = (item: CandidateView) =>
    item.rating !== "Pending" ? (
      <span className="inline-flex items-center gap-1 text-sm font-bold text-foreground">
        <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
        {item.rating}
      </span>
    ) : (
      <span className="text-xs text-muted-foreground">{item.interviewDate !== "Not Scheduled" ? `Interview on ${item.interviewDate}` : "No interview yet"}</span>
    );

  const rowButtons = (item: CandidateView) => (
    <div className="flex items-center justify-end gap-2">
      <button
        type="button"
        onClick={() => handleView(item)}
        className="min-h-7 py-1 px-3 text-xs inline-flex items-center gap-1.5 rounded-xl bg-primary text-white font-bold hover:bg-primary/90 transition-colors"
      >
        <Eye className="w-3.5 h-3.5" />
        Details
      </button>
      <MoreMenu small up={false} items={moreItems(item)} />
    </div>
  );

  const handleDownload = (item: CandidateView) => {
    const content = [
      `Candidate Summary: ${item.name} (${item.shortId})`,
      `Email: ${item.email}`,
      `Mobile: ${item.mobile}`,
      `Primary Skill: ${item.primarySkill}`,
      `Experience: ${item.experience}`,
      `Status: ${statusWord(item.status)} (${item.verified ? "Checked" : "Not checked yet"})`,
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
    <div className="space-y-6 relative w-full">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold font-heading text-foreground">Registered Candidates</h1>
          <p className="text-muted-foreground mt-1">Everyone who signed up as a candidate, and where they are now.</p>
        </div>
      </div>

      {/* AI Candidate Pool Insights */}
      <HelperGroup>
        <AdminBriefingCard
          title="Summary of registered candidates"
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
      </HelperGroup>

      {/* Filter Panel */}
      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-white rounded-2xl shadow-sm border border-border/50 hover:shadow-lg hover:border-primary/20 transition-all duration-300"
      >
        <div className="p-3 flex flex-col sm:flex-row gap-3 items-center justify-between">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 w-full flex-1">
            <div className="flex flex-col">
              <label htmlFor="rc-search" className="text-[10px] font-bold text-muted-foreground mb-1 ml-1">Search</label>
              <div className="relative">
                <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  id="rc-search"
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Name or email"
                  className="w-full h-9 pl-9 pr-3 bg-secondary/40 border border-border/50 rounded-xl text-sm font-medium focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary text-foreground"
                />
              </div>
            </div>
            <div className="flex flex-col">
              <label htmlFor="rc-from" className="text-[10px] font-bold text-muted-foreground mb-1 ml-1">Signed Up From</label>
              <input
                id="rc-from"
                type="date"
                value={filters.startDate}
                onChange={(e) => setFilters({ ...filters, startDate: e.target.value })}
                className="w-full h-9 px-3 bg-secondary/40 border border-border/50 rounded-xl text-sm font-medium focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all hover:border-primary/40 text-foreground"
              />
            </div>
            <div className="flex flex-col">
              <label htmlFor="rc-to" className="text-[10px] font-bold text-muted-foreground mb-1 ml-1">Signed Up To</label>
              <input
                id="rc-to"
                type="date"
                value={filters.endDate}
                onChange={(e) => setFilters({ ...filters, endDate: e.target.value })}
                className="w-full h-9 px-3 bg-secondary/40 border border-border/50 rounded-xl text-sm font-medium focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all hover:border-primary/40 text-foreground"
              />
            </div>
            <div className="flex flex-col">
              <span className="text-[10px] font-bold text-muted-foreground mb-1 ml-1">Primary Skill</span>
              <SearchableSelect
                options={[{ label: "All Skills", value: "" }, ...skills.map((name) => ({ label: name, value: name }))]}
                value={filters.primarySkill}
                onChange={(val) => setFilters({ ...filters, primarySkill: val })}
                placeholder="Select Skill"
                className="w-full h-9"
              />
            </div>
          </div>

          {hasFilters && (
          <div className="flex items-end gap-2 w-full sm:w-auto sm:self-end">
            <button
            type="button"
            onClick={handleReset}
            className="min-h-9 py-1.5 px-4 text-sm inline-flex items-center justify-center gap-2 bg-white border border-slate-200 text-slate-900 font-bold rounded-xl hover:bg-slate-50 transition-colors shrink-0"
          >
            <RotateCcw className="w-4 h-4" aria-hidden="true" />
            Clear Filters
          </button>
          </div>
          )}
        </div>
      </motion.div>

      <div role="tablist" aria-label="Candidate stage" className="flex flex-wrap gap-2">
        {stageTabs.map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            aria-selected={stage === t.key}
            onClick={() => setStage(t.key)}
            className={`min-h-9 py-1.5 px-4 text-sm rounded-xl font-semibold border inline-flex items-center gap-2 ${
              stage === t.key ? "bg-primary text-white border-primary" : "bg-white text-foreground border-border hover:bg-secondary/60"
            }`}
          >
            {t.label}
            <span className={`text-xs px-1.5 rounded-md ${stage === t.key ? "bg-white/20" : "bg-secondary"}`}>{stageCounts[t.key]}</span>
          </button>
        ))}
      </div>

      {undoError && (
        <div role="alert" className="flex items-center gap-2 p-3 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          {undoError}
        </div>
      )}

      <QuickViewBar kind="list" show={quick.show} from={quick.from} to={quick.to} count={baseData.length} onClear={quick.clear} />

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
          <div className="bg-white rounded-2xl border border-border/50 shadow-sm p-16 flex flex-col items-center justify-center text-center">
            <div className="w-16 h-16 bg-secondary rounded-full flex items-center justify-center mb-4">
              <User className="w-8 h-8 text-muted-foreground" />
            </div>
            <h3 className="text-lg font-bold text-foreground mb-2">No candidates here</h3>
            <p className="text-muted-foreground max-w-sm">Try another tab or clear the filters.</p>
            {(hasFilters || stage !== "all") && (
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
          <div className="bg-white rounded-2xl border border-border/50 shadow-sm">
            <ul aria-label="Candidates" className="lg:hidden divide-y divide-border/50">
              {paginatedData.map((item) => (
                <li key={item.id} className="p-4 space-y-2">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-bold text-foreground truncate">{item.name}</p>
                      <p className="text-xs text-muted-foreground">{item.primarySkill} • {item.experience}</p>
                    </div>
                    {checkedChip(item)}
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    {ratingText(item)}
                    <span className="text-xs text-muted-foreground">{statusWord(item.status)}</span>
                  </div>
                  <div className="pt-1">{rowButtons(item)}</div>
                </li>
              ))}
            </ul>
            <table className="hidden lg:table w-full text-sm text-left">
              <thead className="text-xs text-muted-foreground bg-secondary/50 border-b border-border/50">
                <tr>
                  <th className="px-6 py-4 font-bold">Name</th>
                  <th className="px-6 py-4 font-bold">Primary Skill</th>
                  <th className="px-6 py-4 font-bold">Signed Up</th>
                  <th className="px-6 py-4 font-bold">Checked</th>
                  <th className="px-6 py-4 font-bold">Interview</th>
                  <th className="px-6 py-4 font-bold">Status</th>
                  <th className="px-6 py-4 font-bold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {paginatedData.map((item) => (
                  <tr key={item.id} className="hover:bg-primary/5 transition-colors">
                    <td className="px-6 py-4">
                      <p className="font-bold text-foreground">{item.name}</p>
                      <p className="text-xs text-muted-foreground">{item.email}</p>
                    </td>
                    <td className="px-6 py-4 text-foreground">
                      {item.primarySkill}
                      <p className="text-xs text-muted-foreground">{item.experience}</p>
                    </td>
                    <td className="px-6 py-4 text-foreground whitespace-nowrap">{item.registeredDate}</td>
                    <td className="px-6 py-4">{checkedChip(item)}</td>
                    <td className="px-6 py-4">{ratingText(item)}</td>
                    <td className="px-6 py-4 text-foreground">{statusWord(item.status)}</td>
                    <td className="px-6 py-4">{rowButtons(item)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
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
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "tween", duration: 0.25 }}
              className="side-panel fixed right-0 top-0 bottom-0 w-full sm:w-[720px] bg-white shadow-2xl z-[101] border-l border-border/50 flex flex-col overflow-y-auto"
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
                  className="w-9 h-9 inline-flex items-center justify-center rounded-xl hover:bg-secondary text-muted-foreground transition-colors"
                  aria-label="Close"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              
              <div className="p-6 overflow-y-auto flex-1 bg-white">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 p-6 bg-secondary/30 rounded-2xl border border-border/50">
                  <div className="space-y-4">
                    <div>
                      <p className="text-[11px] font-bold text-muted-foreground mb-1">Email ID</p>
                      <p className="text-[14px] font-semibold text-foreground">{selectedCandidate.email}</p>
                    </div>
                    <div>
                      <p className="text-[11px] font-bold text-muted-foreground mb-1">Mobile No</p>
                      <p className="text-[14px] font-semibold text-foreground">{selectedCandidate.mobile}</p>
                    </div>
                    <div>
                      <p className="text-[11px] font-bold text-muted-foreground mb-1">Primary Skill</p>
                      <p className="text-[14px] font-semibold text-foreground">{selectedCandidate.primarySkill}</p>
                    </div>
                    <div>
                      <p className="text-[11px] font-bold text-muted-foreground mb-1">Experience</p>
                      <p className="text-[14px] font-semibold text-foreground">{selectedCandidate.experience}</p>
                    </div>
                  </div>
                  
                  <div className="space-y-4">
                    <div>
                      <p className="text-[11px] font-bold text-muted-foreground mb-1">Signed Up</p>
                      <p className="text-[14px] font-semibold text-foreground">{selectedCandidate.registeredDate}</p>
                    </div>
                    <div>
                      <p className="text-[11px] font-bold text-muted-foreground mb-1">Checked</p>
                      <p className="text-[14px] font-semibold text-foreground">
                        {selectedCandidate.verified ? "Yes" : "Not yet"}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] font-bold text-muted-foreground mb-1">Interview Date</p>
                      <p className="text-[14px] font-semibold text-foreground">{selectedCandidate.interviewDate}</p>
                    </div>
                    <div>
                      <p className="text-[11px] font-bold text-muted-foreground mb-1">Rating</p>
                      <p className="text-[14px] font-semibold text-foreground">{selectedCandidate.rating}</p>
                    </div>
                    <div>
                      <p className="text-[11px] font-bold text-muted-foreground mb-1">Status</p>
                      <p className="text-[14px] font-semibold text-foreground">{statusWord(selectedCandidate.status)}</p>
                    </div>
                  </div>
                </div>
              </div>
              
              {/* Footer Buttons */}
              <div className="px-6 py-4 flex flex-wrap justify-end gap-3 border-t border-border/50 shrink-0 bg-white">
                <button
                  type="button"
                  onClick={() => openCheck(selectedCandidate)}
                  className="min-h-9 py-1.5 px-4 text-sm inline-flex items-center gap-2 font-bold rounded-xl bg-blue-50 text-brand-strong hover:bg-blue-100 transition-colors"
                >
                  <Sparkles className="w-4 h-4" />
                  Quick Check
                </button>
                <button
                  type="button"
                  onClick={() => handleDownload(selectedCandidate)}
                  className="min-h-9 py-1.5 px-4 text-sm inline-flex items-center gap-2 font-bold rounded-xl bg-white border border-border text-foreground hover:bg-secondary transition-colors"
                >
                  <Download className="w-4 h-4" />
                  Download Summary
                </button>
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
      {toast}
      <AdminTriagePanel
        open={triageOpen}
        onOpenChange={setTriageOpen}
        title="Quick check: is this candidate ready?"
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

