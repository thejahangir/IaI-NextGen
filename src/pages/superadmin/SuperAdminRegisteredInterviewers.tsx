import { useEffect, useMemo, useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import { ConfirmDeleteButton, useUndoDelete } from "../../components/UndoDelete";
import { Search, Users, AlertTriangle, Plus, X, Pencil, MapPin, Briefcase, CheckCircle, XCircle, Code2, User, Save, Loader2, ShieldCheck, Star, RotateCcw, Check } from "lucide-react";
import { SearchableSelect } from "../../components/SearchableSelect";
import { supabase, unwrapRel } from "../../../lib/supabase";
import { AdminBriefingCard } from "../../components/SuperAdminAIComponents";
import { InterviewerCheckPanel, type InterviewerToCheck } from "../../components/SuperAdminAITools";
import FairRatingCard from "../../components/FairRatingCheck";

import { HelperGroup } from "../../components/AccountManagerAITools";
type InterviewerView = {
  id: string;
  shortId: string;
  name: string;
  email: string;
  primarySkill: string;
  skillId: string;
  experience: string;
  experienceYears: number;
  verified: "Yes" | "No";
  location: string;
  cityId: string;
  companyName: string;
  ratingAvg: number;
  totalInterviews: number;
};

type Tab = "all" | "waiting" | "approved";

const EMPTY_FORM = { name: "", primarySkill: "", experience: "", verified: "No", location: "" };
const EMPTY_ERRORS = { name: "", primarySkill: "", experience: "", location: "" };

export default function SuperAdminRegisteredInterviewers() {
  const [undoError, setUndoError] = useState("");
  const { remove, isHidden, toast } = useUndoDelete(setUndoError);
  const [allData, setAllData] = useState<InterviewerView[]>([]);
  const [skills, setSkills] = useState<{ id: string; name: string }[]>([]);
  const [cities, setCities] = useState<{ id: string; name: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchSkill, setSearchSkill] = useState("");
  const [search, setSearch] = useState("");
  const [tab, setTab] = useState<Tab>("all");
  const [checking, setChecking] = useState<InterviewerToCheck | null>(null);
  const [approvingId, setApprovingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState("");

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formErrors, setFormErrors] = useState(EMPTY_ERRORS);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");

  const loadInterviewers = async () => {
    if (!supabase) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const [intvRes, skillRes, cityRes] = await Promise.all([
      supabase
        .from("interviewers")
        .select(`
          id,
          full_name,
          email,
          company_name,
          experience_years,
          rating_avg,
          total_interviews,
          is_verified,
          skill:skills(id, name),
          city:cities(id, name)
        `)
        .order("created_at", { ascending: false }),
      supabase.from("skills").select("id, name").order("name"),
      supabase.from("cities").select("id, name").order("name"),
    ]);

    if (!skillRes.error && skillRes.data) setSkills(skillRes.data);
    if (!cityRes.error && cityRes.data) setCities(cityRes.data);

    if (!intvRes.error && intvRes.data) {
      const mapped: InterviewerView[] = intvRes.data.map((row: any, idx: number) => {
        const skl = unwrapRel<any>(row.skill);
        const cty = unwrapRel<any>(row.city);
        return {
          id: row.id,
          shortId: `PNL-${1001 + idx}`,
          name: row.full_name,
          email: row.email,
          primarySkill: skl?.name ?? "General",
          skillId: skl?.id ?? "",
          experience: `${row.experience_years ?? 5} Years`,
          experienceYears: row.experience_years ?? 5,
          verified: row.is_verified ? "Yes" : "No",
          location: cty?.name ?? "Remote",
          cityId: cty?.id ?? "",
          companyName: row.company_name ?? "",
          ratingAvg: Number(row.rating_avg ?? 0),
          totalInterviews: row.total_interviews ?? 0,
        };
      });
      setAllData(mapped);
    }
    setLoading(false);
  };

  useEffect(() => {
    loadInterviewers();
  }, []);

  // Filters apply as soon as they change.
  const baseData = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allData.filter(
      (i) =>
        !isHidden(i.id) &&
        (!searchSkill || i.primarySkill === searchSkill) &&
        (!q || i.name.toLowerCase().includes(q) || i.email.toLowerCase().includes(q)),
    );
  }, [allData, searchSkill, search, isHidden]);

  const waitingCount = baseData.filter((i) => i.verified === "No").length;
  const data = tab === "waiting" ? baseData.filter((i) => i.verified === "No") : tab === "approved" ? baseData.filter((i) => i.verified === "Yes") : baseData;
  const hasFilters = !!(searchSkill || search);
  const clearFilters = () => {
    setSearchSkill("");
    setSearch("");
    setTab("all");
  };

  // Delete at once, with a few seconds to undo.
  const deleteRow = (row: InterviewerView) =>
    remove(row.id, row.name || "this interviewer", async () => {
      if (!supabase) return false;
      const { error } = await supabase.from("interviewers").delete().eq("id", row.id);
      if (error) return false;
      await loadInterviewers();
      return true;
    });

  const approve = async (item: InterviewerView) => {
    if (!supabase) return;
    setApprovingId(item.id);
    setActionError("");
    const { error } = await supabase.from("interviewers").update({ is_verified: true }).eq("id", item.id);
    setApprovingId(null);
    if (error) {
      setActionError(`${item.name} was not approved. Check your connection and try again.`);
      return;
    }
    setAllData((rows) => rows.map((r) => (r.id === item.id ? { ...r, verified: "Yes" } : r)));
  };

  const handleSave = async () => {
    let isValid = true;
    const errors = { ...EMPTY_ERRORS };

    if (!form.name.trim()) { errors.name = "Required"; isValid = false; }
    if (!form.primarySkill) { errors.primarySkill = "Required"; isValid = false; }
    if (!form.experience.trim()) { errors.experience = "Required"; isValid = false; }
    if (!form.location.trim()) { errors.location = "Required"; isValid = false; }

    setFormErrors(errors);
    if (!isValid) return;

    const skillMatch = skills.find((s) => s.name === form.primarySkill);
    const cityMatch = cities.find((c) => c.name.toLowerCase() === form.location.trim().toLowerCase()) ?? cities[0];
    const parsedExp = parseInt(form.experience, 10) || 5;

    if (supabase) {
      setSaving(true);
      setSaveError("");
      let error: unknown = null;
      if (editingId) {
        ({ error } = await supabase
          .from("interviewers")
          .update({
            full_name: form.name.trim(),
            primary_skill_id: skillMatch?.id ?? null,
            city_id: cityMatch?.id ?? null,
            experience_years: parsedExp,
            is_verified: form.verified === "Yes",
          })
          .eq("id", editingId));
      } else {
        const slug = form.name.trim().toLowerCase().replace(/[^a-z0-9]+/g, ".");
        ({ error } = await supabase.from("interviewers").insert({
          full_name: form.name.trim(),
          email: `${slug}.${Date.now()}@panel.iai.io`,
          primary_skill_id: skillMatch?.id ?? null,
          city_id: cityMatch?.id ?? null,
          experience_years: parsedExp,
          is_verified: form.verified === "Yes",
          is_available: true,
        }));
      }
      setSaving(false);
      if (error) {
        setSaveError("The interviewer could not be saved. Please try again.");
        return;
      }
      await loadInterviewers();
    }

    setIsModalOpen(false);
    handleResetForm();
  };

  const handleResetForm = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setFormErrors(EMPTY_ERRORS);
    setSaveError("");
  };

  const openAdd = () => {
    handleResetForm();
    setIsModalOpen(true);
  };

  const handleEdit = (item: InterviewerView) => {
    setEditingId(item.id);
    setForm({
      name: item.name,
      primarySkill: item.primarySkill,
      experience: item.experience,
      verified: item.verified,
      location: item.location,
    });
    setFormErrors(EMPTY_ERRORS);
    setSaveError("");
    setIsModalOpen(true);
  };

  const handleCloseModal = () => {
    setIsModalOpen(false);
    handleResetForm();
  };

  const statusChip = (item: InterviewerView) =>
    item.verified === "Yes" ? (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-700 text-xs font-bold whitespace-nowrap">
        <CheckCircle className="w-3.5 h-3.5" />
        Approved
      </span>
    ) : (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-500/10 text-amber-700 text-xs font-bold whitespace-nowrap">
        <XCircle className="w-3.5 h-3.5" />
        Waiting for Approval
      </span>
    );

  const ratingText = (item: InterviewerView) => (
    <span className="text-xs text-foreground inline-flex items-center gap-1 whitespace-nowrap">
      {item.ratingAvg > 0 ? (
        <>
          <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
          <span className="font-bold">{item.ratingAvg.toFixed(1)}</span>
        </>
      ) : (
        <span className="text-muted-foreground">No rating yet</span>
      )}
      <span className="text-muted-foreground">• {item.totalInterviews} {item.totalInterviews === 1 ? "interview" : "interviews"}</span>
    </span>
  );

  const rowButtons = (item: InterviewerView) => (
    <div className="flex flex-wrap lg:flex-nowrap items-center justify-end gap-2 whitespace-nowrap">
      {item.verified === "No" && (
        <>
          <button
            type="button"
            onClick={() => setChecking(item)}
            className="min-h-7 py-1 px-3 text-xs inline-flex items-center gap-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-brand-strong font-bold transition-colors"
          >
            <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
            Check Before Approving
          </button>
          <button
            type="button"
            onClick={() => approve(item)}
            disabled={approvingId === item.id}
            className="min-h-7 py-1 px-3 text-xs inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold transition-colors disabled:opacity-60"
            aria-label={`Approve ${item.name}`}
          >
            {approvingId === item.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
            Approve
          </button>
        </>
      )}
      <button
        type="button"
        onClick={() => handleEdit(item)}
        className="w-7 h-7 inline-flex items-center justify-center rounded-lg bg-primary/10 text-primary hover:bg-primary hover:text-white transition-colors"
        title="Edit Interviewer"
        aria-label={`Edit ${item.name}`}
      >
        <Pencil className="w-3.5 h-3.5" />
      </button>
      <ConfirmDeleteButton small label={item.name || "this interviewer"} onConfirm={() => deleteRow(item)} />
    </div>
  );

  const fieldError = (msg: string) => (msg ? <span className="text-[11px] text-destructive font-medium">{msg}</span> : null);
  const inputClass = (err: string) =>
    `w-full h-11 px-4 bg-secondary/30 border rounded-xl text-sm font-medium focus:outline-none focus:ring-2 ${
      err ? "border-destructive/50 focus:ring-destructive/20" : "border-border/60 focus:ring-primary/20 focus:border-primary"
    }`;

  const tabs: { key: Tab; label: string; count: number }[] = [
    { key: "all", label: "All", count: baseData.length },
    { key: "waiting", label: "Waiting for Approval", count: waitingCount },
    { key: "approved", label: "Approved", count: baseData.length - waitingCount },
  ];

  return (
    <div className="space-y-6 relative w-full">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold font-heading text-foreground">Registered Interviewers</h1>
          <p className="text-muted-foreground mt-1">Everyone who signed up to interview. Approve new interviewers here.</p>
        </div>
        <button
          type="button"
          onClick={openAdd}
          className="min-h-9 py-1.5 px-4 text-sm flex items-center justify-center gap-2 bg-primary text-white font-bold rounded-xl shadow-sm hover:bg-primary/90 transition-colors shrink-0 w-full sm:w-auto"
        >
          <Plus className="w-4 h-4" />
          Add Interviewer
        </button>
      </div>

      <HelperGroup>
        <AdminBriefingCard
          title="Summary of interviewers"
          subtitle="See the skills covered, interviewers not yet checked, and which cities they are in."
          scope="Registered Interviewers Directory"
          summaryData={{
            totalPanelists: baseData.length,
            verifiedCount: baseData.filter((p) => p.verified === "Yes").length,
            bySkill: baseData.reduce<Record<string, number>>((acc, p) => {
              acc[p.primarySkill] = (acc[p.primarySkill] ?? 0) + 1;
              return acc;
            }, {}),
          }}
          buttonLabel="Check Interviewers"
        />
        <FairRatingCard names={new Map(allData.map((p) => [p.id, p.name]))} />
      </HelperGroup>

      {/* Filters */}
      <div className="bg-white rounded-2xl shadow-sm border border-border/50 p-4 flex flex-col sm:flex-row sm:items-end gap-3">
        <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1">
            <label htmlFor="ri-search" className="text-xs font-bold text-muted-foreground ml-1">Search</label>
            <div className="relative">
              <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                id="ri-search"
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Name or email"
                className="w-full h-11 pl-9 pr-3 bg-secondary/30 border border-border/60 rounded-xl text-sm font-medium focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
              />
            </div>
          </div>
          <div className="space-y-1">
            <span className="text-xs font-bold text-muted-foreground ml-1">Primary Skill</span>
            <SearchableSelect
              options={[{ label: "All Skills", value: "" }, ...skills.map((skill) => ({ label: skill.name, value: skill.name }))]}
              value={searchSkill}
              onChange={setSearchSkill}
              placeholder="All Skills"
              className="w-full h-11"
            />
          </div>
        </div>
        {hasFilters && (
          <button
            type="button"
            onClick={clearFilters}
            className="min-h-9 py-1.5 px-4 text-sm inline-flex items-center justify-center gap-2 rounded-xl bg-white border border-border text-foreground font-semibold hover:bg-secondary/60"
          >
            <RotateCcw className="w-4 h-4" />
            Clear Filters
          </button>
        )}
      </div>

      <div role="tablist" aria-label="Approval" className="flex flex-wrap gap-2">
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
            <span className={`text-xs px-1.5 rounded-md ${tab === t.key ? "bg-white/20" : t.key === "waiting" && t.count > 0 ? "bg-amber-100 text-amber-800" : "bg-secondary"}`}>{t.count}</span>
          </button>
        ))}
      </div>

      {(actionError || undoError) && (
        <div role="alert" className="flex items-center gap-2 p-3 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          {actionError || undoError}
        </div>
      )}

      {loading ? (
        <div className="p-20 flex flex-col items-center justify-center text-center bg-white rounded-2xl border border-border/50 gap-3">
          <Loader2 className="w-7 h-7 animate-spin text-primary" />
          <p className="text-sm text-muted-foreground font-medium">Loading interviewers...</p>
        </div>
      ) : data.length === 0 ? (
        <div className="p-16 flex flex-col items-center justify-center text-center bg-white rounded-2xl border border-border/50">
          <div className="w-16 h-16 bg-secondary rounded-full flex items-center justify-center mb-4">
            <Users className="w-8 h-8 text-muted-foreground" />
          </div>
          <h3 className="text-lg font-bold text-foreground mb-2">{tab === "waiting" && !hasFilters ? "Nobody is waiting for approval" : "No interviewers here"}</h3>
          <p className="text-muted-foreground max-w-sm">{hasFilters || tab !== "all" ? "Try another tab or clear the filters." : "Add an interviewer to get started."}</p>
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
        <div className="bg-white rounded-2xl border border-border/50 shadow-sm">
          <ul aria-label="Interviewers" className="lg:hidden divide-y divide-border/50">
            {data.map((item) => (
              <li key={item.id} className="p-4 space-y-2">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-bold text-foreground truncate">{item.name}</p>
                    <p className="text-xs text-muted-foreground">{item.primarySkill} • {item.experience} • {item.location}</p>
                  </div>
                  {statusChip(item)}
                </div>
                {ratingText(item)}
                <div className="pt-1">{rowButtons(item)}</div>
              </li>
            ))}
          </ul>
          <table className="hidden lg:table w-full text-sm text-left">
            <thead className="text-xs text-muted-foreground bg-secondary/50 border-b border-border/50">
              <tr>
                <th className="px-4 py-4 font-bold">Name</th>
                <th className="px-4 py-4 font-bold">Primary Skill</th>
                <th className="px-4 py-4 font-bold">Rating</th>
                <th className="px-4 py-4 font-bold">Status</th>
                <th className="px-4 py-4 font-bold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/50">
              {data.map((item) => (
                <tr key={item.id} className="hover:bg-secondary/20 transition-colors">
                  <td className="px-4 py-4">
                    <p className="font-bold text-foreground whitespace-nowrap">{item.name}</p>
                    <p className="text-xs text-muted-foreground">{item.email}</p>
                  </td>
                  <td className="px-4 py-4 text-foreground">
                    {item.primarySkill}
                    <p className="text-xs text-muted-foreground whitespace-nowrap">{item.experience} • {item.location}</p>
                  </td>
                  <td className="px-4 py-4">{ratingText(item)}</td>
                  <td className="px-4 py-4">{statusChip(item)}</td>
                  <td className="px-4 py-4">{rowButtons(item)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <InterviewerCheckPanel person={checking} onClose={() => setChecking(null)} onApproved={() => void loadInterviewers()} />

      {/* Add / Edit side panel */}
      <AnimatePresence>
        {isModalOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[100]"
              onClick={handleCloseModal}
            />
            <motion.div
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "tween", duration: 0.25 }}
              role="dialog"
              aria-modal="true"
              aria-label={editingId ? "Edit Interviewer" : "Add Interviewer"}
              className="side-panel fixed right-0 top-0 bottom-0 w-full sm:w-[480px] bg-white shadow-2xl z-[101] border-l border-border/50 flex flex-col overflow-y-auto"
            >
              <div className="flex items-center justify-between p-6 border-b border-border/50">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-brand/10 rounded-lg">
                    {editingId ? <Pencil className="w-5 h-5 text-brand-strong" /> : <Users className="w-5 h-5 text-brand-strong" />}
                  </div>
                  <h3 className="text-xl font-bold font-heading text-foreground">{editingId ? "Edit Interviewer" : "Add Interviewer"}</h3>
                </div>
                <button
                  type="button"
                  onClick={handleCloseModal}
                  className="w-9 h-9 inline-flex items-center justify-center rounded-xl hover:bg-secondary text-muted-foreground transition-colors"
                  aria-label="Close"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div>
                <div className="p-6 space-y-5">
                  <div className="space-y-2">
                    <div className="flex justify-between items-center">
                      <label htmlFor="ri-name" className="flex items-center gap-2 text-xs font-bold text-muted-foreground">
                        <User className="w-4 h-4" /> Name
                      </label>
                      {fieldError(formErrors.name)}
                    </div>
                    <input
                      id="ri-name"
                      type="text"
                      value={form.name}
                      onChange={(e) => {
                        setForm({ ...form, name: e.target.value });
                        if (formErrors.name) setFormErrors({ ...formErrors, name: "" });
                      }}
                      placeholder="e.g. John Doe"
                      className={inputClass(formErrors.name)}
                    />
                  </div>

                  <div className="space-y-2">
                    <div className="flex justify-between items-center">
                      <span className="flex items-center gap-2 text-xs font-bold text-muted-foreground">
                        <Code2 className="w-4 h-4" /> Primary Skill
                      </span>
                      {fieldError(formErrors.primarySkill)}
                    </div>
                    <div className={`rounded-xl ${formErrors.primarySkill ? "ring-2 ring-destructive/20 border border-destructive/50" : ""}`}>
                      <SearchableSelect
                        options={skills.map((skill) => ({ label: skill.name, value: skill.name }))}
                        value={form.primarySkill}
                        onChange={(val) => {
                          setForm({ ...form, primarySkill: val });
                          if (formErrors.primarySkill) setFormErrors({ ...formErrors, primarySkill: "" });
                        }}
                        placeholder="Select Skill"
                        className="w-full"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                    <div className="space-y-2">
                      <div className="flex justify-between items-center">
                        <label htmlFor="ri-exp" className="flex items-center gap-2 text-xs font-bold text-muted-foreground">
                          <Briefcase className="w-4 h-4" /> Experience
                        </label>
                        {fieldError(formErrors.experience)}
                      </div>
                      <input
                        id="ri-exp"
                        type="text"
                        value={form.experience}
                        onChange={(e) => {
                          setForm({ ...form, experience: e.target.value });
                          if (formErrors.experience) setFormErrors({ ...formErrors, experience: "" });
                        }}
                        placeholder="e.g. 5 Years"
                        className={inputClass(formErrors.experience)}
                      />
                    </div>

                    <div className="space-y-2">
                      <div className="flex justify-between items-center">
                        <label htmlFor="ri-city" className="flex items-center gap-2 text-xs font-bold text-muted-foreground">
                          <MapPin className="w-4 h-4" /> City
                        </label>
                        {fieldError(formErrors.location)}
                      </div>
                      <input
                        id="ri-city"
                        type="text"
                        list="ri-city-list"
                        value={form.location}
                        onChange={(e) => {
                          setForm({ ...form, location: e.target.value });
                          if (formErrors.location) setFormErrors({ ...formErrors, location: "" });
                        }}
                        placeholder="e.g. Pune"
                        className={inputClass(formErrors.location)}
                      />
                      <datalist id="ri-city-list">
                        {cities.map((c) => (
                          <option key={c.id} value={c.name} />
                        ))}
                      </datalist>
                    </div>
                  </div>

                  <fieldset className="space-y-2">
                    <legend className="flex items-center gap-2 text-xs font-bold text-muted-foreground mb-2">
                      <CheckCircle className="w-4 h-4" /> Approved
                    </legend>
                    <div className="flex gap-2">
                      {["Yes", "No"].map((v) => (
                        <button
                          key={v}
                          type="button"
                          aria-pressed={form.verified === v}
                          onClick={() => setForm({ ...form, verified: v })}
                          className={`min-h-9 py-1.5 px-4 text-sm rounded-xl font-semibold border ${
                            form.verified === v ? "bg-primary text-white border-primary" : "bg-white text-foreground border-border hover:bg-secondary/60"
                          }`}
                        >
                          {v}
                        </button>
                      ))}
                    </div>
                  </fieldset>

                  {saveError && (
                    <div role="alert" className="flex items-center gap-2 p-3 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                      {saveError}
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-end gap-3 p-6 border-t border-border/50 bg-white">
                  <button
                    type="button"
                    onClick={handleCloseModal}
                    className="min-h-9 py-1.5 px-4 text-sm bg-white border border-border text-foreground font-bold rounded-xl hover:bg-secondary transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleSave}
                    disabled={saving}
                    className="min-h-9 py-1.5 px-4 text-sm flex items-center justify-center gap-2 bg-primary text-white font-bold rounded-xl hover:bg-primary/90 transition-colors disabled:opacity-60"
                  >
                    {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                    {editingId ? "Save Changes" : "Save Interviewer"}
                  </button>
                </div>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {toast}
    </div>
  );
}
