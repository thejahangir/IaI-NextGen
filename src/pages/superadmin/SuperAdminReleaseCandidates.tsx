import { useEffect, useMemo, useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import { Search, RotateCcw, Copy, CheckCircle2, Eye, UserMinus, AlertTriangle, X, Star, Loader2, Sparkles, Building2 } from "lucide-react";
import { SearchableSelect } from "../../components/SearchableSelect";
import { supabase, unwrapRel } from "../../../lib/supabase";
import { appendAuditHistory } from "../../lib/portalData";
import { AdminTriagePanel } from "../../components/SuperAdminAIComponents";

type ReleaseCandidateItem = {
  id: string;
  uniqueId: string;
  name: string;
  email: string;
  mobile: string;
  skills: string;
  jobCode: string;
  interviewDate: string;
  rating: number;
  company: string;
  companyName: string;
};

export default function SuperAdminReleaseCandidates() {
  const [data, setData] = useState<ReleaseCandidateItem[]>([]);
  const [companies, setCompanies] = useState<{ label: string; value: string }[]>([]);
  const [skills, setSkills] = useState<{ label: string; value: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterCompany, setFilterCompany] = useState("");
  const [filterSkill, setFilterSkill] = useState("");
  const [search, setSearch] = useState("");

  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [viewCandidate, setViewCandidate] = useState<ReleaseCandidateItem | null>(null);
  // The candidate whose "are you sure?" is showing in place.
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [releasing, setReleasing] = useState(false);
  const [releaseError, setReleaseError] = useState("");
  const [released, setReleased] = useState("");
  const [triageCandidate, setTriageCandidate] = useState<ReleaseCandidateItem | null>(null);
  const [triageOpen, setTriageOpen] = useState(false);

  const loadAssignedCandidates = async () => {
    if (!supabase) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const [candRes, compRes, skillRes] = await Promise.all([
      supabase
        .from("candidates")
        .select(`
          id,
          full_name,
          email,
          phone,
          job_code,
          company_id,
          company:companies(id, name),
          skill:skills(id, name),
          interviews(scheduled_at, rating)
        `)
        .not("company_id", "is", null)
        .order("created_at", { ascending: false }),
      supabase.from("companies").select("id, name").order("name"),
      supabase.from("skills").select("id, name").order("name"),
    ]);

    if (!compRes.error && compRes.data) {
      setCompanies(compRes.data.map((c) => ({ label: c.name, value: c.id })));
    }
    if (!skillRes.error && skillRes.data) {
      setSkills(skillRes.data.map((s) => ({ label: s.name, value: s.name })));
    }
    if (!candRes.error && candRes.data) {
      const mapped: ReleaseCandidateItem[] = candRes.data.map((row: any, idx: number) => {
        const comp = unwrapRel<any>(row.company);
        const skl = unwrapRel<any>(row.skill);
        const intvList: any[] = Array.isArray(row.interviews) ? row.interviews : row.interviews ? [row.interviews] : [];
        const latestIntv = intvList[0];
        return {
          id: row.id,
          uniqueId: `UID-${String(row.id).slice(0, 6).toUpperCase()}`,
          name: row.full_name,
          email: row.email,
          mobile: row.phone ?? "—",
          skills: skl?.name ?? "Unassigned",
          jobCode: row.job_code || `JC-${1001 + (idx % 8)}`,
          interviewDate: latestIntv?.scheduled_at ? latestIntv.scheduled_at.slice(0, 10) : "Pending",
          rating: latestIntv?.rating ?? 0,
          company: comp?.id ?? "",
          companyName: comp?.name ?? "Assigned",
        };
      });
      setData(mapped);
    }
    setLoading(false);
  };

  useEffect(() => {
    loadAssignedCandidates();
  }, []);

  const handleCopy = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const filteredData = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.filter((item) => {
      const matchCompany = filterCompany ? item.company === filterCompany : true;
      const matchSkill = filterSkill ? item.skills.toLowerCase().includes(filterSkill.toLowerCase()) : true;
      const matchSearch = !q || item.name.toLowerCase().includes(q) || item.email.toLowerCase().includes(q) || item.jobCode.toLowerCase().includes(q);
      return matchCompany && matchSkill && matchSearch;
    });
  }, [data, filterCompany, filterSkill, search]);

  const hasFilters = !!(filterCompany || filterSkill || search);
  const handleReset = () => {
    setFilterCompany("");
    setFilterSkill("");
    setSearch("");
  };

  const askRelease = (item: ReleaseCandidateItem) => {
    setConfirmingId(item.id);
    setReleaseError("");
    setReleased("");
  };

  const confirmRelease = async (item: ReleaseCandidateItem) => {
    if (!supabase) return;
    setReleasing(true);
    setReleaseError("");
    const { error } = await supabase.from("candidates").update({ company_id: null, status: "active" }).eq("id", item.id);
    if (error) {
      setReleasing(false);
      setReleaseError(`${item.name} was not released. Please try again.`);
      return;
    }
    await appendAuditHistory({
      entityType: "candidate",
      entityId: item.id,
      statusLabel: "Released from Company",
      notes: `Released from ${item.companyName} (${item.jobCode}). Back in the open pool.`,
      actorName: "SuperAdmin",
    });
    setReleasing(false);
    setConfirmingId(null);
    if (viewCandidate?.id === item.id) setViewCandidate(null);
    setReleased(`${item.name} is released from ${item.companyName} and can be offered to other companies.`);
    await loadAssignedCandidates();
  };

  const smallBtn = "min-h-7 py-1 px-3 text-xs inline-flex items-center gap-1.5 rounded-xl font-bold transition-colors whitespace-nowrap disabled:opacity-60";

  const confirmBox = (item: ReleaseCandidateItem) => (
    <div className="rounded-xl border border-rose-200 bg-rose-50/60 p-3 space-y-2 text-left" role="group" aria-label={`Confirm release of ${item.name}`}>
      <p className="text-xs text-foreground">
        Release <span className="font-bold">{item.name}</span> from {item.companyName}? They go back to the open pool.
      </p>
      <div className="flex justify-end gap-2">
        <button type="button" onClick={() => setConfirmingId(null)} className={`${smallBtn} bg-white border border-border text-foreground hover:bg-secondary`}>
          Cancel
        </button>
        <button type="button" disabled={releasing} onClick={() => confirmRelease(item)} className={`${smallBtn} bg-rose-600 hover:bg-rose-700 text-white`}>
          {releasing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
          Confirm Release
        </button>
      </div>
    </div>
  );

  const rowButtons = (item: ReleaseCandidateItem) =>
    confirmingId === item.id ? (
      confirmBox(item)
    ) : (
      <div className="flex flex-wrap items-center justify-end gap-2">
        <button type="button" onClick={() => setViewCandidate(item)} className={`${smallBtn} bg-primary text-white hover:bg-primary/90`}>
          <Eye className="w-3.5 h-3.5" />
          Details
        </button>
        <button
          type="button"
          onClick={() => {
            setTriageCandidate(item);
            setTriageOpen(true);
          }}
          className={`${smallBtn} bg-blue-50 hover:bg-blue-100 text-brand-strong`}
        >
          <Sparkles className="w-3.5 h-3.5" />
          Quick Check
        </button>
        <button type="button" onClick={() => askRelease(item)} className={`${smallBtn} bg-rose-50 hover:bg-rose-100 text-rose-700`}>
          <UserMinus className="w-3.5 h-3.5" />
          Release
        </button>
      </div>
    );

  const ratingText = (item: ReleaseCandidateItem) =>
    item.rating > 0 ? (
      <span className="inline-flex items-center gap-1 text-sm font-bold text-foreground whitespace-nowrap">
        <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
        {item.rating} / 5
      </span>
    ) : (
      <span className="text-xs text-muted-foreground whitespace-nowrap">Not rated yet</span>
    );

  const copyButton = (text: string, id: string, label: string) => (
    <button
      type="button"
      onClick={() => handleCopy(text, id)}
      className={`w-7 h-7 inline-flex items-center justify-center rounded-lg transition-colors ${
        copiedId === id ? "bg-emerald-100 text-emerald-600" : "bg-primary/10 text-primary hover:bg-primary hover:text-white"
      }`}
      title={label}
      aria-label={label}
    >
      {copiedId === id ? <CheckCircle2 className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
    </button>
  );

  return (
    <div className="space-y-6 relative w-full">
      <div>
        <h1 className="text-2xl font-bold font-heading text-foreground">Release Candidates</h1>
        <p className="text-muted-foreground mt-1">Take a candidate off a company so they can be offered to other companies.</p>
      </div>

      {/* Filters */}
      <div className="bg-white p-4 rounded-2xl shadow-sm border border-border/50 flex flex-col md:flex-row md:items-center gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-muted-foreground absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, email or job code"
            aria-label="Search"
            className="w-full h-11 pl-10 pr-4 bg-secondary/30 border border-border/60 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
          />
        </div>
        <SearchableSelect
          options={[{ label: "All Companies", value: "" }, ...companies]}
          value={filterCompany}
          onChange={setFilterCompany}
          placeholder="All Companies"
          className="w-full md:w-[220px] h-11"
        />
        <SearchableSelect
          options={[{ label: "All Skills", value: "" }, ...skills]}
          value={filterSkill}
          onChange={setFilterSkill}
          placeholder="All Skills"
          className="w-full md:w-[200px] h-11"
        />
        {hasFilters && (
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

      {releaseError && (
        <div role="alert" className="flex items-center gap-2 p-3 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          {releaseError}
        </div>
      )}
      {released && (
        <div role="status" className="flex items-center gap-2 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-sm text-emerald-800">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          {released}
        </div>
      )}

      <div className="bg-white rounded-2xl border border-border/50 shadow-sm">
        {loading ? (
          <div className="p-12 flex flex-col items-center justify-center text-center gap-3">
            <Loader2 className="w-7 h-7 animate-spin text-primary" />
            <p className="text-sm text-muted-foreground font-medium">Loading candidates with companies...</p>
          </div>
        ) : filteredData.length === 0 ? (
          <div className="p-12 flex flex-col items-center justify-center text-center">
            <div className="w-16 h-16 bg-secondary rounded-2xl flex items-center justify-center mb-4">
              <Search className="w-8 h-8 text-muted-foreground" />
            </div>
            <h3 className="text-lg font-bold text-foreground">No candidates here</h3>
            <p className="text-muted-foreground mt-1">{hasFilters ? "Try clearing the filters." : "No candidate is linked to a company right now."}</p>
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
          <>
            <ul aria-label="Candidates" className="lg:hidden divide-y divide-border/50">
              {filteredData.map((item) => (
                <li key={item.id} className="p-4 space-y-2">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-bold text-foreground truncate">{item.name}</p>
                      <p className="text-xs text-muted-foreground">{item.skills} • {item.jobCode}</p>
                    </div>
                    {ratingText(item)}
                  </div>
                  <p className="text-xs text-foreground flex items-center gap-1.5">
                    <Building2 className="w-3.5 h-3.5 text-muted-foreground" />
                    {item.companyName}
                  </p>
                  <div className="pt-1">{rowButtons(item)}</div>
                </li>
              ))}
            </ul>
            <table className="hidden lg:table w-full text-sm text-left">
              <thead className="text-[11px] font-bold text-muted-foreground bg-secondary/50 border-b border-border/50">
                <tr>
                  <th className="px-5 py-4">Candidate</th>
                  <th className="px-5 py-4">Company and Job</th>
                  <th className="px-5 py-4">Primary Skill</th>
                  <th className="px-5 py-4">Rating</th>
                  <th className="px-5 py-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {filteredData.map((item) => (
                  <tr key={item.id} className="hover:bg-primary/5 transition-colors align-top">
                    <td className="px-5 py-4">
                      <p className="font-bold text-foreground">{item.name}</p>
                      <p className="text-xs text-muted-foreground">{item.email}</p>
                    </td>
                    <td className="px-5 py-4">
                      <p className="text-foreground">{item.companyName}</p>
                      <p className="text-xs text-muted-foreground">{item.jobCode}</p>
                    </td>
                    <td className="px-5 py-4 text-foreground">{item.skills}</td>
                    <td className="px-5 py-4">{ratingText(item)}</td>
                    <td className="px-5 py-4 text-right w-[22rem]">{rowButtons(item)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
      </div>

      {/* Details panel */}
      <AnimatePresence>
        {viewCandidate && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[100]"
              onClick={() => setViewCandidate(null)}
            />
            <motion.div
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "tween", duration: 0.25 }}
              role="dialog"
              aria-modal="true"
              aria-label="Candidate Details"
              className="side-panel fixed right-0 top-0 bottom-0 w-full sm:w-[480px] bg-white shadow-2xl z-[101] border-l border-border/50 flex flex-col overflow-y-auto"
            >
              <div className="px-6 py-5 border-b border-border/50 flex justify-between items-center">
                <h3 className="text-xl font-bold font-heading text-foreground">Candidate Details</h3>
                <button
                  type="button"
                  onClick={() => setViewCandidate(null)}
                  className="w-9 h-9 inline-flex items-center justify-center rounded-xl hover:bg-secondary text-muted-foreground transition-colors"
                  aria-label="Close"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div>
                <div className="p-6 space-y-6">
                  <div className="border-b border-border/50 pb-5">
                    <h4 className="text-2xl font-bold text-foreground">{viewCandidate.name}</h4>
                    <p className="text-muted-foreground font-medium flex items-center gap-2 mt-1">
                      ID: <span className="text-foreground">{viewCandidate.uniqueId}</span>
                      {copyButton(viewCandidate.uniqueId, `id-${viewCandidate.id}`, "Copy ID")}
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-y-6 gap-x-4">
                    <div>
                      <p className="text-xs font-bold text-muted-foreground mb-1">Email ID</p>
                      <p className="text-sm font-medium text-foreground break-all">{viewCandidate.email}</p>
                    </div>
                    <div>
                      <p className="text-xs font-bold text-muted-foreground mb-1">Mobile Number</p>
                      <p className="text-sm font-medium text-foreground flex items-center gap-2">
                        {viewCandidate.mobile}
                        {copyButton(viewCandidate.mobile, `mobile-${viewCandidate.id}`, "Copy Mobile")}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs font-bold text-muted-foreground mb-1">Company</p>
                      <p className="text-sm font-medium text-foreground">{viewCandidate.companyName}</p>
                    </div>
                    <div>
                      <p className="text-xs font-bold text-muted-foreground mb-1">Job Code</p>
                      <p className="text-sm font-medium text-foreground">{viewCandidate.jobCode}</p>
                    </div>
                    <div>
                      <p className="text-xs font-bold text-muted-foreground mb-1">Primary Skill</p>
                      <p className="text-sm font-medium text-foreground">{viewCandidate.skills}</p>
                    </div>
                    <div>
                      <p className="text-xs font-bold text-muted-foreground mb-1">Interview Date</p>
                      <p className="text-sm font-medium text-foreground">{viewCandidate.interviewDate}</p>
                    </div>
                    <div>
                      <p className="text-xs font-bold text-muted-foreground mb-1">Rating</p>
                      {ratingText(viewCandidate)}
                    </div>
                  </div>
                </div>
                <div className="px-6 py-4 border-t border-border/50 bg-white">
                  {confirmingId === viewCandidate.id ? (
                    confirmBox(viewCandidate)
                  ) : (
                    <div className="flex justify-end gap-3">
                      <button
                        type="button"
                        onClick={() => setViewCandidate(null)}
                        className="min-h-9 py-1.5 px-4 text-sm font-bold text-foreground bg-white border border-border hover:bg-secondary rounded-xl transition-colors"
                      >
                        Close
                      </button>
                      <button
                        type="button"
                        onClick={() => askRelease(viewCandidate)}
                        className="min-h-9 py-1.5 px-4 text-sm font-bold text-rose-700 bg-rose-50 hover:bg-rose-100 rounded-xl transition-colors flex items-center gap-2"
                      >
                        <UserMinus className="w-4 h-4" />
                        Release
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      <AdminTriagePanel
        open={triageOpen}
        onOpenChange={setTriageOpen}
        title="Check before release"
        mode="candidate_release_redeployment"
        subject={
          triageCandidate
            ? {
                name: triageCandidate.name,
                company: triageCandidate.companyName,
                primarySkill: triageCandidate.skills,
                jobCode: triageCandidate.jobCode,
                rating: triageCandidate.rating,
              }
            : null
        }
        subjectLabel={triageCandidate ? `${triageCandidate.name} (${triageCandidate.companyName})` : ""}
        actionLabel="Release This Candidate"
        onApplyAction={() => {
          if (triageCandidate) {
            setTriageOpen(false);
            askRelease(triageCandidate);
          }
        }}
      />
    </div>
  );
}
