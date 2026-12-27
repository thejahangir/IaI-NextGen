import { dayOf, inRange, QuickViewBar, useQuickView } from "../../components/QuickView";
import { useEffect, useState, useMemo } from "react";
import { motion, AnimatePresence } from "motion/react";
import { Search, RotateCcw, X, Lock, Unlock, FileEdit, ChevronDown, ChevronUp, Eye, CheckCircle2, Star, ChevronLeft, ChevronRight, Copy, Loader2, Sparkles } from "lucide-react";
import { supabase, unwrapRel } from "../../../lib/supabase";
import { callAI, useAI } from "../../lib/ai";
import { RatingScanCard } from "../../components/SuperAdminAITools";
import { appendAuditHistory } from "../../lib/portalData";
import { useAuth } from "../../lib/auth";

import { HelperGroup } from "../../components/AccountManagerAITools";
type RatingInterviewItem = {
  rawStatus: string;
  /** Local day it was rated (or held), for the dashboard's date range. */
  ratedDay: string;
  id: string;
  shortId: string;
  date: string;
  name: string;
  email: string;
  mobile: string;
  interviewer: string;
  primarySkill: string;
  rating: string;
  numericRating: number;
  editMode: boolean;
  ratedAt: string;
  technicalSkills: { id: string; name: string; rating: string; comment: string }[];
  overallComment: string;
  isGenuine: boolean;
  recommendNextRound: boolean;
  softSkills: { id: string; name: string; rating: string; comment: string }[];
};

export default function SuperAdminEditRating() {
  const { user } = useAuth();
  const [tab, setTab] = useState<"all" | "pending" | "rated">("all");
  const quick = useQuickView(["due", "rated"] as const);
  const [data, setData] = useState<RatingInterviewItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [filters, setFilters] = useState({ candidateName: "", interviewId: "" });
  const [appliedFilters, setAppliedFilters] = useState({ candidateName: "", interviewId: "" });
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 8;
  
  const [showModal, setShowModal] = useState(false);
  const [selectedInterview, setSelectedInterview] = useState<RatingInterviewItem | null>(null);
  const [overallRatingInput, setOverallRatingInput] = useState<number>(4);
  const [softRatingInput, setSoftRatingInput] = useState<number>(4);
  const [techCommentInput, setTechCommentInput] = useState<string>("");
  const [softCommentInput, setSoftCommentInput] = useState<string>("");
  const [overallFeedbackInput, setOverallFeedbackInput] = useState<string>("");
  const [showSuccessDialog, setShowSuccessDialog] = useState(false);
  const auditAI = useAI("Could not audit score consistency right now. Please try again.");
  const [auditResult, setAuditResult] = useState<{
    alignmentSummary: string;
    flags: string[];
    calibrationTip: string;
  } | null>(null);

  const [techExpanded, setTechExpanded] = useState(true);
  const [softExpanded, setSoftExpanded] = useState(false);

  const loadRatings = async () => {
    if (!supabase) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const { data: rows, error } = await supabase
      .from("interviews")
      .select(`
        id,
        scheduled_at,
        status,
        rating,
        feedback,
        scores,
        edit_locked,
        rated_at,
        is_genuine,
        recommend_next_round,
        candidate:candidates(full_name, email, phone),
        interviewer:interviewers(full_name),
        skill:skills(name)
      `)
      .order("scheduled_at", { ascending: false });

    if (!error && rows) {
      const mapped: RatingInterviewItem[] = rows.map((row: any) => {
        const cand = unwrapRel<any>(row.candidate);
        const intv = unwrapRel<any>(row.interviewer);
        const skl = unwrapRel<any>(row.skill);
        const skillName = skl?.name ?? "General";
        const numRating = Number(row.rating ?? 4);
        const storedScores: any[] = Array.isArray(row.scores) ? row.scores : [];
        const techStored = storedScores.find((s) => s.category === "technical") ?? storedScores[0];
        const softStored = storedScores.find((s) => s.category === "soft" || s.skill === "Communication");
        return {
          id: row.id,
          rawStatus: row.status ?? "",
          ratedDay: dayOf(row.rated_at ?? row.scheduled_at ?? ""),
          shortId: `INT-${String(row.id).slice(0, 6).toUpperCase()}`,
          date: row.scheduled_at ? new Date(row.scheduled_at).toLocaleString() : "",
          name: cand?.full_name ?? "Unknown",
          email: cand?.email ?? "—",
          mobile: cand?.phone ?? "—",
          interviewer: intv?.full_name ?? "Unassigned",
          primarySkill: skillName,
          rating: row.rating !== null && row.rating !== undefined ? `${row.rating}/5` : "Pending",
          numericRating: techStored?.score ?? numRating,
          editMode: row.edit_locked !== undefined ? !row.edit_locked : row.rating === null,
          ratedAt: row.rated_at ? new Date(row.rated_at).toLocaleDateString() : "",
          technicalSkills: [
            { id: "ts1", name: skillName, rating: String(techStored?.score ?? numRating), comment: techStored?.comment ?? row.feedback ?? "" },
          ],
          overallComment: row.feedback ?? "",
          isGenuine: row.is_genuine ?? true,
          recommendNextRound: row.recommend_next_round ?? numRating >= 4,
          softSkills: [
            { id: "ss1", name: "Communication", rating: String(softStored?.score ?? numRating), comment: softStored?.comment ?? "" },
          ],
        };
      });
      setData(mapped);
    }
    setLoading(false);
  };

  useEffect(() => {
    loadRatings();
  }, []);

  const filteredData = useMemo(() => {
    return data.filter(item => {
      if (appliedFilters.candidateName && !item.name.toLowerCase().includes(appliedFilters.candidateName.toLowerCase())) return false;
      if (
        appliedFilters.interviewId &&
        !item.shortId.toLowerCase().includes(appliedFilters.interviewId.toLowerCase()) &&
        !item.id.toLowerCase().includes(appliedFilters.interviewId.toLowerCase())
      ) return false;
      return true;
    });
  }, [data, appliedFilters]);

  const handleSearch = () => {
    setAppliedFilters(filters);
    setCurrentPage(1);
  };
  // The list updates as soon as a filter changes.
  useEffect(() => {
    handleSearch();
  }, [filters]); // eslint-disable-line react-hooks/exhaustive-deps


  const handleReset = () => {
    setFilters({ candidateName: "", interviewId: "" });
    setAppliedFilters({ candidateName: "", interviewId: "" });
    setCurrentPage(1);
  };

  const toggleEditMode = async (id: string) => {
    const target = data.find((item) => item.id === id);
    if (!target) return;
    const nextEditMode = !target.editMode;
    if (supabase) {
      const { error } = await supabase.from("interviews").update({ edit_locked: !nextEditMode }).eq("id", id);
      if (error) return;
    }
    setData((prev) => prev.map((item) => (item.id === id ? { ...item, editMode: nextEditMode } : item)));
  };

  const openRatingModal = (item: RatingInterviewItem) => {
    setSelectedInterview(item);
    setOverallRatingInput(Number(item.technicalSkills[0]?.rating || item.numericRating || 4));
    setSoftRatingInput(Number(item.softSkills[0]?.rating || item.numericRating || 4));
    setTechCommentInput(item.technicalSkills[0]?.comment || "");
    setSoftCommentInput(item.softSkills[0]?.comment || "");
    setOverallFeedbackInput(item.overallComment || "");
    setAuditResult(null);
    setShowModal(true);
  };

  const handleAuditRating = () => {
    if (!selectedInterview) return;
    setAuditResult(null);
    void auditAI.run(async () => {
      const res = await callAI(
        {
          ratingAudit: {
            skill: selectedInterview.primarySkill,
            rating: overallRatingInput,
            softRating: softRatingInput,
            feedback: overallFeedbackInput || techCommentInput,
            isGenuine: selectedInterview.isGenuine,
            recommend: selectedInterview.recommendNextRound,
          },
        },
        "Could not audit score consistency right now. Please try again."
      );
      if (res.ratingAudit) setAuditResult(res.ratingAudit);
    });
  };

  const handleSaveRating = async () => {
    if (!supabase || !selectedInterview) return;
    setSaving(true);
    const avgScore = Number(((overallRatingInput + softRatingInput) / 2).toFixed(1));
    const scoresPayload = [
      { skill: selectedInterview.primarySkill, score: overallRatingInput, comment: techCommentInput.trim(), category: "technical" },
      { skill: "Communication", score: softRatingInput, comment: softCommentInput.trim(), category: "soft" },
    ];
    const { error } = await supabase
      .from("interviews")
      .update({
        rating: avgScore,
        feedback: overallFeedbackInput.trim() || techCommentInput.trim() || null,
        scores: scoresPayload,
        is_genuine: selectedInterview.isGenuine,
        recommend_next_round: selectedInterview.recommendNextRound,
        edit_locked: true,
        rated_at: new Date().toISOString(),
        status: "completed",
      })
      .eq("id", selectedInterview.id);
    setSaving(false);
    if (!error) {
      await appendAuditHistory({
        entityType: "interview",
        entityId: selectedInterview.id,
        statusLabel: "Rating Changed",
        notes: `Rating set to ${avgScore}/5`,
        actorName: user?.email || "SuperAdmin",
      });
      await loadRatings();
      setShowSuccessDialog(true);
    }
  };

  const inTab = (i: RatingInterviewItem, t: typeof tab) => t === "all" || (t === "pending" ? i.rating === "Pending" : i.rating !== "Pending");
  const matchQuick = (i: RatingInterviewItem) =>
    !quick.show ||
    (quick.show === "due" && i.rawStatus === "completed" && i.rating === "Pending") ||
    (quick.show === "rated" && i.rating !== "Pending" && inRange(i.ratedDay, quick.from, quick.to));
  const shown = filteredData.filter((i) => inTab(i, tab) && matchQuick(i));
  const totalPages = Math.ceil(shown.length / itemsPerPage);
  const paginatedData = shown.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);
  const stars = (item: RatingInterviewItem) =>
    item.rating === "Pending" ? (
      <span className="inline-flex items-center px-2.5 py-1 rounded-md text-[11px] font-bold bg-amber-50 text-amber-700 border border-amber-200">Not Rated</span>
    ) : (
      <span className="inline-flex items-center gap-1 font-bold text-slate-900 text-sm" aria-label={`Rated ${item.rating}`}>
        <Star className="w-4 h-4 text-amber-500 fill-amber-400" aria-hidden="true" />
        {item.rating}
        {item.ratedAt && <span className="text-xs font-medium text-slate-900 ml-1">on {item.ratedAt}</span>}
      </span>
    );
  const buttons = (item: RatingInterviewItem) => (
    <>
      <button
        type="button"
        onClick={() => openRatingModal(item)}
        title={item.editMode ? "Update Rating" : "View Rating"}
        className="min-h-7 py-1 px-3 text-xs whitespace-nowrap inline-flex items-center gap-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-brand-strong font-bold transition-colors"
      >
        {item.editMode ? <FileEdit className="w-3.5 h-3.5" aria-hidden="true" /> : <Eye className="w-3.5 h-3.5" aria-hidden="true" />}
        {item.editMode ? "Edit Rating" : "View Rating"}
      </button>
      <button
        type="button"
        onClick={() => toggleEditMode(item.id)}
        aria-pressed={item.editMode}
        title={item.editMode ? "Disable Edit Mode" : "Enable Edit Mode"}
        className="min-h-7 py-1 px-3 text-xs whitespace-nowrap inline-flex items-center gap-1.5 rounded-xl bg-white border border-slate-200 text-slate-900 hover:bg-slate-50 font-bold transition-colors"
      >
        {item.editMode ? <Lock className="w-3.5 h-3.5" aria-hidden="true" /> : <Unlock className="w-3.5 h-3.5" aria-hidden="true" />}
        {item.editMode ? "Lock" : "Allow Changes"}
      </button>
    </>
  );

  return (
    <div className="w-full space-y-6 pb-8 relative">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold font-heading text-foreground">Edit Rating</h1>
          <p className="text-slate-900 mt-1 text-sm">Check and change interview ratings. Every change is saved in the history with who made it.</p>
        </div>
      </div>

      <HelperGroup>
        <RatingScanCard
          onOpen={(id) => {
            const item = data.find((row) => row.id === id);
            if (item) openRatingModal(item);
          }}
        />
      </HelperGroup>

      <div role="tablist" aria-label="Show ratings" className="flex flex-wrap gap-2">
        {([["all", "All"], ["pending", "Not Rated"], ["rated", "Rated"]] as const).map(([id, label]) => {
          const on = tab === id;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={on}
              onClick={() => {
                setTab(id);
                setCurrentPage(1);
              }}
              className={`min-h-9 py-1.5 px-4 text-sm rounded-xl font-bold border transition-colors ${on ? "bg-primary text-white border-primary" : "bg-white text-slate-900 border-slate-200 hover:bg-slate-50"}`}
            >
              {label} ({filteredData.filter((i) => inTab(i, id)).length})
            </button>
          );
        })}
      </div>

      {/* Filter Panel */}
      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-white rounded-2xl shadow-sm border border-border/50 hover:shadow-lg hover:border-primary/20 transition-all duration-300"
      >
        <div className="p-3 flex flex-col sm:flex-row gap-3 items-center justify-between">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 w-full sm:w-auto flex-1 max-w-2xl">
            <input
              type="text"
              placeholder="Candidate Name"
              aria-label="Candidate name"
              value={filters.candidateName}
              onChange={(e) => setFilters({ ...filters, candidateName: e.target.value })}
              className="w-full h-9 px-3 bg-secondary/40 border border-border/50 rounded-xl text-sm font-medium focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all hover:border-primary/40 text-foreground"
            />
            <input
              type="text"
              placeholder="Interview ID"
              aria-label="Interview ID"
              value={filters.interviewId}
              onChange={(e) => setFilters({ ...filters, interviewId: e.target.value })}
              className="w-full h-9 px-3 bg-secondary/40 border border-border/50 rounded-xl text-sm font-medium focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all hover:border-primary/40 text-foreground"
            />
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

      <QuickViewBar kind="list" show={quick.show} from={quick.from} to={quick.to} count={shown.length} onClear={quick.clear} />

      {/* Data Grid */}
      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.1 }}
        className="bg-white rounded-2xl border border-border/50 shadow-sm overflow-hidden hover:shadow-lg hover:border-primary/20 transition-all duration-300"
      >
        {loading ? (
          <div className="p-16 flex flex-col items-center justify-center text-center gap-3">
            <Loader2 className="w-7 h-7 animate-spin text-primary" />
            <p className="text-sm text-muted-foreground font-medium">Loading interview ratings...</p>
          </div>
        ) : shown.length === 0 ? (
          <div className="p-16 flex flex-col items-center justify-center text-center">
            <div className="w-16 h-16 bg-secondary rounded-full flex items-center justify-center mb-4">
              <Star className="w-8 h-8 text-slate-400" aria-hidden="true" />
            </div>
            <h2 className="text-lg font-bold text-slate-900 mb-2">{data.length ? "No ratings match" : "No interviews yet"}</h2>
            <p className="text-sm text-slate-900 max-w-sm">{data.length ? "Try another tab or clear the filters." : "Finished interviews will show here."}</p>
            {(tab !== "all" || filters.candidateName || filters.interviewId) && (
              <button
                type="button"
                onClick={() => {
                  setTab("all");
                  handleReset();
                }}
                className="mt-4 min-h-9 py-1.5 px-4 text-sm inline-flex items-center gap-2 rounded-xl font-bold bg-white border border-slate-200 text-slate-900 hover:bg-slate-50"
              >
                <RotateCcw className="w-4 h-4" aria-hidden="true" /> Clear Filters
              </button>
            )}
          </div>
        ) : (
          <>
            <ul className="lg:hidden divide-y divide-slate-100" aria-label="Ratings">
              {paginatedData.map((item) => (
                <li key={item.id} className="p-4 space-y-2">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-bold text-slate-900 truncate">{item.name}</p>
                      <p className="text-xs text-slate-900">
                        {item.shortId} • {item.primarySkill} • {item.interviewer}
                      </p>
                    </div>
                    {stars(item)}
                  </div>
                  <div className="flex flex-wrap gap-2">{buttons(item)}</div>
                </li>
              ))}
            </ul>
            <table className="hidden lg:table w-full text-sm text-left">
              <thead className="text-xs text-slate-900 bg-secondary/50 border-b border-border/50">
                <tr>
                  <th className="px-5 py-3 font-bold">Interview ID</th>
                  <th className="px-5 py-3 font-bold">Date</th>
                  <th className="px-5 py-3 font-bold">Candidate</th>
                  <th className="px-5 py-3 font-bold">Interviewer</th>
                  <th className="px-5 py-3 font-bold">Primary Skill</th>
                  <th className="px-5 py-3 font-bold">Rating</th>
                  <th className="px-5 py-3 font-bold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {paginatedData.map((item) => (
                  <tr key={item.id} className="hover:bg-primary/5 transition-colors">
                    <td className="px-5 py-3 font-bold text-slate-900 whitespace-nowrap">{item.shortId}</td>
                    <td className="px-5 py-3 text-slate-900">{item.date}</td>
                    <td className="px-5 py-3 text-slate-900">
                      <span className="font-medium block">{item.name}</span>
                      <button
                        type="button"
                        onClick={() => navigator.clipboard.writeText(item.mobile)}
                        title="Copy Phone Number"
                        className="inline-flex items-center gap-1 text-xs text-slate-900 hover:text-brand-strong"
                      >
                        {item.mobile} <Copy className="w-3 h-3" aria-hidden="true" />
                      </button>
                    </td>
                    <td className="px-5 py-3 text-slate-900">{item.interviewer}</td>
                    <td className="px-5 py-3 text-slate-900">{item.primarySkill}</td>
                    <td className="px-5 py-3">{stars(item)}</td>
                    <td className="px-5 py-3">
                      <div className="flex items-center justify-end gap-2">{buttons(item)}</div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
      </motion.div>

      {/* Pagination Controls */}
      {totalPages > 1 && shown.length > 0 && (
        <motion.div 
          layout
          className="flex items-center justify-between bg-white px-4 py-3 sm:px-6 rounded-2xl border border-border/50 shadow-sm mt-4"
        >
          <div className="hidden sm:flex sm:flex-1 sm:items-center sm:justify-between">
            <div>
              <p className="text-sm text-muted-foreground">
                Showing <span className="font-medium text-foreground">{(currentPage - 1) * itemsPerPage + 1}</span> to <span className="font-medium text-foreground">{Math.min(currentPage * itemsPerPage, shown.length)}</span> of{' '}
                <span className="font-medium text-foreground">{shown.length}</span> results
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

      {/* Add Rating Modal */}
      <AnimatePresence>
        {showModal && selectedInterview && (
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
              className="fixed right-0 top-0 bottom-0 w-full sm:w-[720px] bg-white shadow-2xl z-[101] flex flex-col border-l border-border/50"
            >
              {/* Modal Header */}
              <div className="flex items-center justify-between p-6 border-b border-border/50 shrink-0">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-primary/10 rounded-lg">
                    <Star className="w-5 h-5 text-primary" />
                  </div>
                  <div>
                    <h3 className="text-xl font-bold font-heading text-foreground tracking-tight">
                      {selectedInterview.editMode ? "Edit Rating" : "View Rating"}
                    </h3>
                    <p className="text-sm font-bold text-foreground mt-0.5">{selectedInterview.shortId} - {selectedInterview.name}</p>
                  </div>
                </div>
                <button 
                  onClick={() => setShowModal(false)}
                  className="p-2 rounded-full hover:bg-secondary text-muted-foreground transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              
              <div className="p-6 overflow-y-auto flex-1 space-y-6 bg-secondary/10">
                
                {/* Info Header - Premium Style */}
                <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                  <div className="p-4 bg-white rounded-2xl border border-border/50 shadow-sm hover:shadow-md transition-shadow flex flex-col justify-center group relative overflow-hidden">
                    <div className="absolute top-0 right-0 w-16 h-16 bg-primary/5 rounded-bl-full -mr-8 -mt-8 transition-transform group-hover:scale-150" />
                    <p className="text-[10px] font-bold text-primary mb-1 flex items-center gap-1.5"><span className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" /> Primary Skill</p>
                    <p className="text-[15px] font-black text-foreground relative z-10">{selectedInterview.primarySkill}</p>
                  </div>
                  <div className="p-4 bg-white rounded-2xl border border-border/50 shadow-sm hover:shadow-md transition-shadow flex flex-col justify-center group relative overflow-hidden">
                    <div className="absolute top-0 right-0 w-16 h-16 bg-indigo-500/5 rounded-bl-full -mr-8 -mt-8 transition-transform group-hover:scale-150" />
                    <p className="text-[10px] font-bold text-indigo-500 mb-1 flex items-center gap-1.5"><span className="w-1.5 h-1.5 rounded-full bg-indigo-500" /> Email</p>
                    <p className="text-sm font-bold text-foreground relative z-10 truncate" title={selectedInterview.email}>{selectedInterview.email}</p>
                  </div>
                  <div className="p-4 bg-white rounded-2xl border border-border/50 shadow-sm hover:shadow-md transition-shadow flex flex-col justify-center group relative overflow-hidden">
                    <div className="absolute top-0 right-0 w-16 h-16 bg-emerald-500/5 rounded-bl-full -mr-8 -mt-8 transition-transform group-hover:scale-150" />
                    <p className="text-[10px] font-bold text-emerald-500 mb-1 flex items-center gap-1.5"><span className="w-1.5 h-1.5 rounded-full bg-emerald-500" /> Mobile</p>
                    <p className="text-[15px] font-black text-foreground relative z-10">{selectedInterview.mobile}</p>
                  </div>
                  <div className="p-4 bg-white rounded-2xl border border-border/50 shadow-sm hover:shadow-md transition-shadow flex flex-col justify-center group relative overflow-hidden">
                    <div className="absolute top-0 right-0 w-16 h-16 bg-amber-500/5 rounded-bl-full -mr-8 -mt-8 transition-transform group-hover:scale-150" />
                    <p className="text-[10px] font-bold text-amber-500 mb-1 flex items-center gap-1.5"><span className="w-1.5 h-1.5 rounded-full bg-amber-500" /> Interview Date & Time</p>
                    <p className="text-sm font-bold text-foreground relative z-10">{selectedInterview.date}</p>
                  </div>
                </div>

                {/* References */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="bg-white p-5 rounded-2xl border border-border/50 shadow-sm">
                    <h3 className="text-xs font-bold text-primary mb-3 flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-primary" />
                      Rating Interpretation
                    </h3>
                    <ul className="text-[12px] text-muted-foreground space-y-2">
                      <li className="flex gap-2.5 items-start"><span className="font-bold text-foreground bg-secondary px-1.5 py-0.5 rounded text-[10px]">1</span> <span className="pt-0.5 leading-tight">Know the subject but no good knowledge, need to learn.</span></li>
                      <li className="flex gap-2.5 items-start"><span className="font-bold text-foreground bg-secondary px-1.5 py-0.5 rounded text-[10px]">2</span> <span className="pt-0.5 leading-tight">Know the subject, have knowledge but no good working exp.</span></li>
                      <li className="flex gap-2.5 items-start"><span className="font-bold text-foreground bg-secondary px-1.5 py-0.5 rounded text-[10px]">3</span> <span className="pt-0.5 leading-tight">Have the knowledge and can work independently.</span></li>
                      <li className="flex gap-2.5 items-start"><span className="font-bold text-foreground bg-secondary px-1.5 py-0.5 rounded text-[10px]">4</span> <span className="pt-0.5 leading-tight">Can work and Guide the team also to work.</span></li>
                      <li className="flex gap-2.5 items-start"><span className="font-bold text-foreground bg-secondary px-1.5 py-0.5 rounded text-[10px]">5</span> <span className="pt-0.5 leading-tight">Exceptionally talented in this and is an asset to the team.</span></li>
                    </ul>
                  </div>
                  <div className="bg-white p-5 rounded-2xl border border-border/50 shadow-sm flex flex-col">
                    <h3 className="text-xs font-bold text-primary mb-3 flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-primary" />
                      Key Responsibilities
                    </h3>
                    <div className="flex-1 bg-secondary/30 rounded-xl p-4 border border-border/50 flex items-center justify-center text-muted-foreground text-[13px] italic">
                      No responsibilities documented for this role.
                    </div>
                  </div>
                </div>

                {/* Technical Rating Accordion */}
                <div className="bg-white rounded-xl border border-border/50 shadow-sm">
                  <button 
                    onClick={() => {
                      setTechExpanded(!techExpanded);
                      if (!techExpanded) setSoftExpanded(false);
                    }}
                    className={techExpanded ? "w-full flex items-center justify-between p-4 bg-secondary/30 hover:bg-secondary/50 transition-colors rounded-t-xl" : "w-full flex items-center justify-between p-4 bg-secondary/30 hover:bg-secondary/50 transition-colors rounded-xl"}
                  >
                    <span className="font-bold text-foreground">Technical Rating</span>
                    {techExpanded ? <ChevronUp className="w-5 h-5 text-muted-foreground" /> : <ChevronDown className="w-5 h-5 text-muted-foreground" />}
                  </button>
                  <AnimatePresence>
                    {techExpanded && (
                      <motion.div 
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        className="overflow-hidden border-t border-border/50"
                      >
                        <div className="p-6 space-y-6">
                          {selectedInterview.technicalSkills?.map((skill: any, idx: number) => (
                            <div key={idx} className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start bg-white p-4 rounded-xl border border-border/50 shadow-sm hover:border-primary/30 transition-colors">
                              <div className="lg:col-span-3 text-[14px] font-bold text-foreground lg:pt-2">{skill.name}</div>
                              <div className="lg:col-span-2">
                                <div className="relative mt-2">
                                  <div className="absolute -top-2 left-3 bg-white px-1 text-[10px] font-bold text-muted-foreground z-10">Rating (1-5)</div>
                                  <select 
                                    value={overallRatingInput}
                                    onChange={(e) => setOverallRatingInput(Number(e.target.value))}
                                    className="w-full h-11 px-3 bg-white border border-border/50 rounded-xl text-sm font-bold focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all appearance-none cursor-pointer"
                                  >
                                    <option value="1">1</option>
                                    <option value="2">2</option>
                                    <option value="3">3</option>
                                    <option value="4">4</option>
                                    <option value="5">5</option>
                                  </select>
                                  <ChevronDown className="w-4 h-4 absolute right-3 top-3.5 text-muted-foreground pointer-events-none" />
                                </div>
                              </div>
                              <div className="lg:col-span-7">
                                <div className="relative mt-2">
                                  <div className="absolute -top-2 left-3 bg-white px-1 text-[10px] font-bold text-muted-foreground z-10">Comments</div>
                                  <textarea 
                                    value={techCommentInput}
                                    onChange={(e) => setTechCommentInput(e.target.value)}
                                    rows={2} 
                                    placeholder="Add comments on this skill..."
                                    className="w-full p-3 bg-white border border-border/50 rounded-xl text-[13px] focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all resize-none placeholder:text-slate-400/50"
                                  />
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>

                {/* Soft Skill Rating Accordion */}
                <div className="bg-white rounded-xl border border-border/50 shadow-sm">
                  <button 
                    onClick={() => {
                      setSoftExpanded(!softExpanded);
                      if (!softExpanded) setTechExpanded(false);
                    }}
                    className={softExpanded ? "w-full flex items-center justify-between p-4 bg-secondary/30 hover:bg-secondary/50 transition-colors rounded-t-xl" : "w-full flex items-center justify-between p-4 bg-secondary/30 hover:bg-secondary/50 transition-colors rounded-xl"}
                  >
                    <span className="font-bold text-foreground">Soft Skill Rating</span>
                    {softExpanded ? <ChevronUp className="w-5 h-5 text-muted-foreground" /> : <ChevronDown className="w-5 h-5 text-muted-foreground" />}
                  </button>
                  <AnimatePresence>
                    {softExpanded && (
                      <motion.div 
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        className="overflow-hidden border-t border-border/50"
                      >
                        <div className="p-6 space-y-6">
                          {selectedInterview.softSkills?.map((skill: any, idx: number) => (
                            <div key={idx} className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start bg-white p-4 rounded-xl border border-border/50 shadow-sm hover:border-primary/30 transition-colors">
                              <div className="lg:col-span-3 text-[14px] font-bold text-foreground lg:pt-2">{skill.name}</div>
                              <div className="lg:col-span-2">
                                <div className="relative mt-2">
                                  <div className="absolute -top-2 left-3 bg-white px-1 text-[10px] font-bold text-muted-foreground z-10">Rating (1-5)</div>
                                  <select 
                                    value={softRatingInput}
                                    onChange={(e) => setSoftRatingInput(Number(e.target.value))}
                                    className="w-full h-11 px-3 bg-white border border-border/50 rounded-xl text-sm font-bold focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all appearance-none cursor-pointer"
                                  >
                                    <option value="1">1</option>
                                    <option value="2">2</option>
                                    <option value="3">3</option>
                                    <option value="4">4</option>
                                    <option value="5">5</option>
                                  </select>
                                  <ChevronDown className="w-4 h-4 absolute right-3 top-3.5 text-muted-foreground pointer-events-none" />
                                </div>
                              </div>
                              <div className="lg:col-span-7">
                                <div className="relative mt-2">
                                  <div className="absolute -top-2 left-3 bg-white px-1 text-[10px] font-bold text-muted-foreground z-10">Comments</div>
                                  <textarea 
                                    value={softCommentInput}
                                    onChange={(e) => setSoftCommentInput(e.target.value)}
                                    rows={2} 
                                    placeholder="Add comments on this skill..."
                                    className="w-full p-3 bg-white border border-border/50 rounded-xl text-[13px] focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all resize-none placeholder:text-slate-400/50"
                                  />
                                </div>
                              </div>
                            </div>
                          ))}
                          {(!selectedInterview.softSkills || selectedInterview.softSkills.length === 0) && (
                            <div className="p-4 text-center text-muted-foreground text-[13px] bg-secondary/30 rounded-xl border border-border/50">
                              No soft skills evaluated for this role.
                            </div>
                          )}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>

                {/* Global Comments */}
                <div className="bg-white p-5 rounded-2xl border border-border/50 shadow-sm space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-[11px] font-bold text-foreground flex items-center gap-2">
                      <div className="w-1.5 h-1.5 rounded-full bg-primary" /> Overall Summary & Feedback
                    </label>
                    <button
                      type="button"
                      onClick={handleAuditRating}
                      disabled={auditAI.loading}
                      className="min-h-7 py-1 px-3 text-xs inline-flex items-center gap-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-brand-strong font-bold transition-colors disabled:opacity-60"
                    >
                      {auditAI.loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                      {auditAI.loading ? "Auditing..." : "Check Consistency"}
                    </button>
                  </div>
                  {auditAI.error && <p role="alert" className="text-xs text-rose-600 font-medium">{auditAI.error}</p>}
                  {auditResult && !auditAI.error && (
                    <div className="rounded-xl bg-blue-50/70 border border-blue-100 p-3 space-y-1.5 text-xs">
                      <p className="font-bold text-slate-800">{auditResult.alignmentSummary}</p>
                      {auditResult.flags.length > 0 && (
                        <ul className="list-disc pl-4 text-amber-800 space-y-0.5">
                          {auditResult.flags.map((f, i) => <li key={i}>{f}</li>)}
                        </ul>
                      )}
                      <p className="text-slate-900">Tip: {auditResult.calibrationTip}</p>
                    </div>
                  )}
                  <textarea 
                    value={overallFeedbackInput}
                    onChange={(e) => setOverallFeedbackInput(e.target.value)}
                    rows={3}
                    placeholder="Provide a final summary or overall feedback..."
                    className="w-full p-4 bg-secondary/20 border border-border/50 rounded-xl text-[14px] focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all resize-none placeholder:text-slate-400/50 leading-relaxed"
                  />
                </div>

                {/* Checkboxes */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <label className="flex items-center justify-between p-3 border border-border/50 rounded-xl bg-white cursor-pointer hover:border-primary/50 hover:shadow-sm transition-all group">
                    <span className="text-sm font-medium text-foreground group-hover:text-primary transition-colors">Genuine Interview</span>
                    <div className="relative flex items-center justify-center shrink-0">
                      <input 
                        type="checkbox" 
                        checked={selectedInterview.isGenuine}
                        onChange={(e) => setSelectedInterview({...selectedInterview, isGenuine: e.target.checked})}
                        className="peer sr-only"
                      />
                      <div className="w-5 h-5 border-2 border-border rounded text-primary flex items-center justify-center transition-colors peer-checked:bg-primary peer-checked:border-primary group-hover:border-primary/50">
                        {selectedInterview.isGenuine && <CheckCircle2 className="w-3.5 h-3.5 text-white" />}
                      </div>
                    </div>
                  </label>
                  
                  <label className="flex items-center justify-between p-3 border border-border/50 rounded-xl bg-white cursor-pointer hover:border-primary/50 hover:shadow-sm transition-all group">
                    <span className="text-sm font-medium text-foreground group-hover:text-primary transition-colors">Recommend Candidate</span>
                    <div className="relative flex items-center justify-center shrink-0">
                      <input 
                        type="checkbox" 
                        checked={selectedInterview.recommendNextRound}
                        onChange={(e) => setSelectedInterview({...selectedInterview, recommendNextRound: e.target.checked})}
                        className="peer sr-only"
                      />
                      <div className="w-5 h-5 border-2 border-border rounded text-primary flex items-center justify-center transition-colors peer-checked:bg-primary peer-checked:border-primary group-hover:border-primary/50">
                        {selectedInterview.recommendNextRound && <CheckCircle2 className="w-3.5 h-3.5 text-white" />}
                      </div>
                    </div>
                  </label>
                </div>
              </div>
              
              {/* Footer Buttons */}
              <div className="px-6 py-4 flex justify-end gap-3 border-t border-border/50 shrink-0 bg-secondary/10 rounded-b-3xl">
                {selectedInterview.editMode ? (
                  <>
                    <button 
                      onClick={() => setShowModal(false)}
                      className="min-h-9 py-1.5 px-4 text-sm font-bold text-secondary-foreground bg-white border border-border/50 hover:bg-secondary rounded-xl shadow-sm transition-all active:scale-95"
                    >
                      Cancel
                    </button>
                    <button 
                      onClick={handleSaveRating}
                      disabled={saving}
                      className="min-h-9 py-1.5 px-4 text-sm font-bold text-white bg-primary hover:bg-primary/90 rounded-xl shadow-sm shadow-primary/20 transition-all active:scale-95 disabled:opacity-60"
                    >
                      {saving ? "Saving..." : "Save Changes"}
                    </button>
                  </>
                ) : (
                  <button 
                    onClick={() => setShowModal(false)}
                    className="min-h-9 py-1.5 px-4 text-sm font-bold text-secondary-foreground bg-white border border-border/50 hover:bg-secondary rounded-xl shadow-sm transition-all active:scale-95"
                  >
                    Close
                  </button>
                )}
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Success Dialog */}
      <AnimatePresence>
        {showSuccessDialog && (
          <>
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-black/40 backdrop-blur-sm z-[110]"
            />
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-full max-w-sm bg-white rounded-3xl shadow-2xl border border-border/50 p-8 z-[111] text-center"
            >
              <div className="w-14 h-14 rounded-full bg-emerald-500/10 text-emerald-500 flex items-center justify-center mx-auto mb-5">
                <CheckCircle2 className="w-7 h-7" />
              </div>
              <h3 className="text-xl font-bold text-foreground mb-3 font-heading tracking-tight">Rating Saved!</h3>
              <p className="text-sm text-muted-foreground mb-8 leading-relaxed">
                The candidate's rating has been successfully updated and saved to the system. Would you like to close this window and proceed?
              </p>
              <div className="flex gap-3 justify-center">
                <button 
                  onClick={() => setShowSuccessDialog(false)}
                  className="px-5 py-2 text-sm font-bold text-secondary-foreground bg-secondary hover:bg-secondary/80 rounded-xl transition-all active:scale-95"
                >
                  Keep Editing
                </button>
                <button 
                  onClick={() => {
                    setShowSuccessDialog(false);
                    setShowModal(false);
                  }}
                  className="min-h-9 py-1.5 px-4 text-sm font-bold text-white bg-primary hover:bg-primary/90 rounded-xl shadow-sm shadow-primary/20 transition-all active:scale-95"
                >
                  Close & Proceed
                </button>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}

