import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import { ConfirmDeleteButton, useUndoDelete } from "../../components/UndoDelete";
import { Pencil, Plus, RotateCcw, RotateCw, X, Code2, Search, Loader2, Sparkles, Check } from "lucide-react";
import { supabase, type SkillCategory, type SkillRow } from "../../../lib/supabase";
import { AdminTaxonomyPanel } from "../../components/SuperAdminAIComponents";

const SKILL_CATEGORIES: SkillCategory[] = [
  "Frontend",
  "Backend",
  "Full Stack",
  "DevOps",
  "Data/AI",
  "QA",
  "Mobile",
];

export default function SuperAdminPrimarySkills() {
  const [undoError, setUndoError] = useState("");
  const { remove, isHidden, toast } = useUndoDelete(setUndoError);
  const [data, setData] = useState<SkillRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAddModal, setShowAddModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [selectedSkill, setSelectedSkill] = useState<SkillRow | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [aiOpen, setAiOpen] = useState(false);
  const [tab, setTab] = useState<string>("All");
  const [saveError, setSaveError] = useState("");
  const [usage, setUsage] = useState<Record<string, { candidates: number; interviewers: number; topics: number }>>({});
  const [renameId, setRenameId] = useState<string | null>(null);
  const [renameText, setRenameText] = useState("");
  const [renameError, setRenameError] = useState("");
  
  const [form, setForm] = useState<{ name: string; category: SkillCategory; description: string }>({
    name: "",
    category: "Backend",
    description: "",
  });
  const [formErrors, setFormErrors] = useState({ name: "", description: "" });

  const loadSkills = async () => {
    if (!supabase) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const [skillRes, candRes, intRes, topicRes] = await Promise.all([
      supabase.from("skills").select("id, name, category, description, created_at").order("name", { ascending: true }),
      supabase.from("candidates").select("primary_skill_id"),
      supabase.from("interviewers").select("primary_skill_id"),
      supabase.from("secondary_skills").select("primary_skill_id"),
    ]);
    if (!skillRes.error && skillRes.data) {
      setData(skillRes.data as SkillRow[]);
    }
    const counts: Record<string, { candidates: number; interviewers: number; topics: number }> = {};
    const bump = (id: string | null | undefined, key: "candidates" | "interviewers" | "topics") => {
      if (!id) return;
      counts[id] = counts[id] ?? { candidates: 0, interviewers: 0, topics: 0 };
      counts[id][key] += 1;
    };
    (candRes.data ?? []).forEach((r: any) => bump(r.primary_skill_id, "candidates"));
    (intRes.data ?? []).forEach((r: any) => bump(r.primary_skill_id, "interviewers"));
    (topicRes.data ?? []).forEach((r: any) => bump(r.primary_skill_id, "topics"));
    setUsage(counts);
    setLoading(false);
  };

  useEffect(() => {
    loadSkills();
  }, []);

  const searched = data.filter(item =>
    item.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    item.category.toLowerCase().includes(searchTerm.toLowerCase()) ||
    (item.description ?? "").toLowerCase().includes(searchTerm.toLowerCase())
  );
  const filteredData = tab === "All" ? searched : searched.filter((s) => s.category === tab);
  const tabs = ["All", ...SKILL_CATEGORIES.filter((c) => data.some((d) => d.category === c))];
  const hasFilters = !!(searchTerm || tab !== "All");
  const clearFilters = () => {
    setSearchTerm("");
    setTab("All");
  };

  const sameSkill = (name: string, exceptId?: string) =>
    data.find((s) => s.id !== exceptId && s.name.trim().toLowerCase() === name.trim().toLowerCase());
  const formDuplicate = form.name.trim() ? sameSkill(form.name, showEditModal ? selectedSkill?.id : undefined) : undefined;

  const usageText = (id: string) => {
    const u = usage[id];
    const parts = u
      ? [
          u.candidates && `${u.candidates} ${u.candidates === 1 ? "candidate" : "candidates"}`,
          u.interviewers && `${u.interviewers} ${u.interviewers === 1 ? "interviewer" : "interviewers"}`,
          u.topics && `${u.topics} ${u.topics === 1 ? "topic" : "topics"}`,
        ].filter(Boolean)
      : [];
    return parts.length ? parts.join(" • ") : "Not used yet";
  };

  const saveRename = async (item: SkillRow) => {
    const name = renameText.trim();
    if (!name || name === item.name) {
      setRenameId(null);
      return;
    }
    if (sameSkill(name, item.id)) {
      setRenameError("This skill is already in the list.");
      return;
    }
    if (!supabase) return;
    const { error } = await supabase.from("skills").update({ name }).eq("id", item.id);
    if (error) {
      setRenameError("Could not save the new name. Please try again.");
      return;
    }
    setRenameId(null);
    await loadSkills();
  };

  const handleReload = () => {
    loadSkills();
  };

  const validateForm = () => {
    let isValid = true;
    const errors = { name: "", description: "" };

    if (!form.name.trim()) {
      errors.name = "Required";
      isValid = false;
    }
    if (!form.description.trim()) {
      errors.description = "Required";
      isValid = false;
    }

    setFormErrors(errors);
    return isValid;
  };

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateForm() || formDuplicate) return;
    setSaveError("");

    if (supabase) {
      const { error } = await supabase.from("skills").insert({
        name: form.name.trim(),
        category: form.category,
        description: form.description.trim(),
      });
      if (error) {
        setSaveError("Could not save the skill. Please try again.");
        return;
      }
      await loadSkills();
    }
    setShowAddModal(false);
    setForm({ name: "", category: "Backend", description: "" });
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateForm() || !selectedSkill || formDuplicate) return;
    setSaveError("");

    if (supabase) {
      const { error } = await supabase
        .from("skills")
        .update({
          name: form.name.trim(),
          category: form.category,
          description: form.description.trim(),
        })
        .eq("id", selectedSkill.id);
      if (error) {
        setSaveError("Could not save the changes. Please try again.");
        return;
      }
      await loadSkills();
    }
    setShowEditModal(false);
    setSelectedSkill(null);
    setForm({ name: "", category: "Backend", description: "" });
  };

  // Delete at once, with a few seconds to undo.
  const deleteRow = (row: any) =>
    remove(row.id, row.name || "this item", async () => {
      if (!supabase) return false;
      const { error } = await supabase.from("skills").delete().eq("id", row.id);
      if (error) return false;
      await loadSkills();
      return true;
    });

  const openAdd = () => {
    setForm({ name: "", category: tab !== "All" ? (tab as SkillCategory) : "Backend", description: "" });
    setFormErrors({ name: "", description: "" });
    setSaveError("");
    setShowAddModal(true);
  };
  const openEdit = (item: SkillRow) => {
    setSelectedSkill(item);
    setForm({ name: item.name, category: item.category, description: item.description ?? "" });
    setFormErrors({ name: "", description: "" });
    setSaveError("");
    setShowEditModal(true);
  };

  return (
    <div className="space-y-6 relative w-full">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold font-heading text-foreground">Primary Skills</h1>
          <p className="text-muted-foreground mt-1">The main skills used for candidates, interviewers and jobs. {data.length} in total.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setAiOpen(true)}
            className="min-h-9 py-1.5 px-4 text-sm flex items-center justify-center gap-2 bg-blue-50 text-brand-strong hover:bg-blue-100 font-bold rounded-xl transition-colors shrink-0"
          >
            <Sparkles className="w-4 h-4 shrink-0" />
            Suggest Skills
          </button>
          <button
            type="button"
            onClick={openAdd}
            className="min-h-9 py-1.5 px-4 text-sm flex items-center justify-center gap-2 bg-primary text-white font-bold rounded-xl shadow-sm hover:bg-primary/90 transition-colors whitespace-nowrap"
          >
            <Plus className="w-4 h-4 shrink-0" />
            Add Skill
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white p-4 rounded-2xl shadow-sm border border-border/50 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-end gap-3">
          <div className="space-y-1 flex-1 sm:max-w-md">
            <label htmlFor="ps-search" className="text-[11px] font-bold text-muted-foreground ml-1">Search</label>
            <div className="relative">
              <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                id="ps-search"
                type="search"
                placeholder="Skill, category or description"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full h-[42px] pl-9 pr-3 bg-secondary/30 border border-border/60 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
              />
            </div>
          </div>
          <div className="flex items-center justify-end gap-2 sm:ml-auto">
            {hasFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="min-h-9 py-1.5 px-4 text-sm inline-flex items-center justify-center gap-2 bg-white border border-slate-200 text-slate-900 font-bold rounded-xl hover:bg-slate-50 transition-colors"
              >
                <RotateCcw className="w-4 h-4" aria-hidden="true" />
                Clear Filters
              </button>
            )}
            <button
              type="button"
              onClick={handleReload}
              className="w-9 h-9 flex items-center justify-center bg-secondary text-secondary-foreground rounded-xl hover:bg-black/5 transition-colors shrink-0"
              title="Reload"
              aria-label="Reload"
            >
              <RotateCw className={loading ? "w-4 h-4 animate-spin" : "w-4 h-4"} />
            </button>
          </div>
        </div>
        <div role="tablist" aria-label="Category" className="flex flex-wrap gap-2">
          {tabs.map((t) => (
            <button
              key={t}
              type="button"
              role="tab"
              aria-selected={tab === t}
              onClick={() => setTab(t)}
              className={`min-h-9 py-1.5 px-4 text-sm rounded-xl font-semibold border transition-colors ${tab === t ? "bg-primary text-white border-primary" : "bg-white text-foreground border-border hover:bg-secondary/60"}`}
            >
              {t}
              <span className={`ml-1.5 text-xs ${tab === t ? "text-white/80" : "text-muted-foreground"}`}>{t === "All" ? searched.length : searched.filter((s) => s.category === t).length}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Skills */}
      {loading && data.length === 0 ? (
        <div className="p-16 flex flex-col items-center justify-center text-center bg-white rounded-2xl border border-border/50 gap-3">
          <Loader2 className="w-7 h-7 animate-spin text-primary" />
          <p className="text-sm text-muted-foreground font-medium">Loading skills...</p>
        </div>
      ) : filteredData.filter((x) => !isHidden(x.id)).length === 0 ? (
        <div className="p-12 flex flex-col items-center justify-center text-center bg-white rounded-2xl border border-border/50">
          <Code2 className="w-8 h-8 text-muted-foreground mb-3" />
          <p className="font-semibold text-foreground">No skills here</p>
          <p className="text-sm text-muted-foreground mt-1">{hasFilters ? "Try another category or clear the filters." : "Use Add Skill to add the first one."}</p>
          {hasFilters && (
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
        <ul aria-label="Primary skills" className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-3">
          {filteredData.filter((x) => !isHidden(x.id)).map((item) => (
            <li key={item.id} className="bg-white rounded-2xl p-4 border border-border/50 shadow-sm flex flex-col gap-2">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 bg-primary/10 text-primary rounded-xl flex items-center justify-center shrink-0">
                  <Code2 className="w-5 h-5" />
                </div>
                <div className="flex-1 min-w-0">
                  {renameId === item.id ? (
                    <div className="space-y-1">
                      <div className="flex items-center gap-1.5">
                        <input
                          autoFocus
                          aria-label={`New name for ${item.name}`}
                          value={renameText}
                          onChange={(e) => { setRenameText(e.target.value); setRenameError(""); }}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") void saveRename(item);
                            if (e.key === "Escape") setRenameId(null);
                          }}
                          className="h-9 px-3 w-full min-w-0 bg-white border border-primary rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/20"
                        />
                        <button type="button" onClick={() => void saveRename(item)} aria-label="Save Name" title="Save Name" className="w-9 h-9 inline-flex items-center justify-center rounded-xl bg-primary text-white hover:bg-primary/90 shrink-0">
                          <Check className="w-4 h-4" />
                        </button>
                        <button type="button" onClick={() => setRenameId(null)} aria-label="Cancel" title="Cancel" className="w-9 h-9 inline-flex items-center justify-center rounded-xl bg-secondary text-foreground hover:bg-black/5 shrink-0">
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                      {renameError && <p role="alert" className="text-xs font-semibold text-rose-600">{renameError}</p>}
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => { setRenameId(item.id); setRenameText(item.name); setRenameError(""); }}
                      title="Click to rename"
                      aria-label={`Rename ${item.name}`}
                      className="group/name inline-flex items-center gap-1.5 text-base font-bold text-foreground hover:text-primary text-left max-w-full"
                    >
                      <span className="truncate">{item.name}</span>
                      <Pencil className="w-3.5 h-3.5 shrink-0 opacity-0 group-hover/name:opacity-100 text-primary" aria-hidden="true" />
                    </button>
                  )}
                  <p className="text-xs font-semibold text-muted-foreground mt-0.5">{item.category}</p>
                </div>
              </div>
              <p className="text-sm text-muted-foreground line-clamp-2" title={item.description}>
                {item.description || "No description yet."}
              </p>
              <div className="flex items-center justify-between gap-2 mt-auto pt-1">
                <span className="text-xs text-muted-foreground">{usageText(item.id)}</span>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => openEdit(item)}
                    className="min-h-7 py-1 px-3 text-xs inline-flex items-center gap-1.5 rounded-xl bg-primary/10 text-primary font-bold hover:bg-primary hover:text-white transition-colors"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    Edit
                  </button>
                  <ConfirmDeleteButton small label={item.name || "this item"} onConfirm={() => deleteRow(item)} />
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}

      {/* Add Modal */}
      <AnimatePresence>
        {showAddModal && (
          <>
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[100]"
              onClick={() => setShowAddModal(false)}
            />
            <motion.div 
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "tween", duration: 0.25 }}
              className="side-panel fixed right-0 top-0 bottom-0 w-full sm:w-[480px] bg-white shadow-2xl z-[101] border-l border-border/50 flex flex-col overflow-y-auto"
            >
              <div className="flex items-center justify-between p-6 border-b border-border/50">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-primary/10 rounded-lg">
                    <Plus className="w-5 h-5 text-primary" />
                  </div>
                  <h3 className="text-xl font-bold font-heading text-foreground">Add Primary Skill</h3>
                </div>
                <button 
                  onClick={() => setShowAddModal(false)}
                  type="button"
                  aria-label="Close"
                  className="w-9 h-9 inline-flex items-center justify-center rounded-xl hover:bg-secondary text-muted-foreground transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              
              <form onSubmit={handleAddSubmit} noValidate>
                <div className="p-6 space-y-4">
                  <div className="space-y-2">
                    <div className="flex justify-between items-center">
                      <label htmlFor="ps-name" className="text-sm font-semibold text-foreground">Primary Skill Name</label>
                      <AnimatePresence>
                        {formErrors.name && (
                          <motion.span 
                            initial={{ opacity: 0, x: 10 }}
                            animate={{ opacity: 1, x: 0 }}
                            exit={{ opacity: 0, x: 10 }}
                            className="text-[11px] text-destructive font-medium"
                          >
                            {formErrors.name}
                          </motion.span>
                        )}
                      </AnimatePresence>
                    </div>
                    <input
                      id="ps-name"
                      type="text"
                      value={form.name}
                      onChange={e => {
                        setForm({...form, name: e.target.value});
                        if (formErrors.name) setFormErrors({...formErrors, name: ""});
                      }}
                      className={`w-full px-4 py-3 bg-secondary/30 border rounded-xl text-sm focus:outline-none focus:ring-2 transition-all h-[42px] ${
                        formErrors.name 
                          ? 'border-destructive/50 focus:ring-destructive/20 focus:border-destructive' 
                          : 'border-border/50 focus:ring-primary/20 focus:border-primary'
                      }`}
                      placeholder="e.g. React"
                    />
                  </div>

                  {formDuplicate && <p className="text-xs font-semibold text-rose-600 -mt-2">This skill is already in the list.</p>}
                  <div className="space-y-2">
                    <label htmlFor="ps-category" className="text-sm font-semibold text-foreground">Category</label>
                    <select
                      id="ps-category"
                      value={form.category}
                      onChange={e => setForm({ ...form, category: e.target.value as SkillCategory })}
                      className="w-full px-4 bg-secondary/30 border border-border/50 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all h-[42px]"
                    >
                      {SKILL_CATEGORIES.map((cat) => (
                        <option key={cat} value={cat}>{cat}</option>
                      ))}
                    </select>
                  </div>
                  
                  <div className="space-y-2">
                    <div className="flex justify-between items-center">
                      <label htmlFor="ps-desc" className="text-sm font-semibold text-foreground">Description</label>
                      <AnimatePresence>
                        {formErrors.description && (
                          <motion.span 
                            initial={{ opacity: 0, x: 10 }}
                            animate={{ opacity: 1, x: 0 }}
                            exit={{ opacity: 0, x: 10 }}
                            className="text-[11px] text-destructive font-medium"
                          >
                            {formErrors.description}
                          </motion.span>
                        )}
                      </AnimatePresence>
                    </div>
                    <textarea
                      id="ps-desc"
                      rows={4}
                      value={form.description}
                      onChange={e => {
                        setForm({...form, description: e.target.value});
                        if (formErrors.description) setFormErrors({...formErrors, description: ""});
                      }}
                      className={`w-full px-4 py-3 bg-secondary/30 border rounded-xl text-sm focus:outline-none focus:ring-2 transition-all resize-none ${
                        formErrors.description 
                          ? 'border-destructive/50 focus:ring-destructive/20 focus:border-destructive' 
                          : 'border-border/50 focus:ring-primary/20 focus:border-primary'
                      }`}
                      placeholder="Skill description..."
                    />
                  </div>
                  {saveError && <p role="alert" className="text-xs font-semibold text-rose-600 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2">{saveError}</p>}
                </div>

                <div className="bg-secondary/50 px-6 py-4 flex justify-end gap-3 border-t border-border/50 rounded-b-2xl">
                  <button 
                    type="button"
                    onClick={() => setShowAddModal(false)}
                    className="min-h-9 py-1.5 px-4 text-sm font-bold text-muted-foreground hover:text-foreground hover:bg-black/5 rounded-xl transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={!!formDuplicate}
                    className="min-h-9 py-1.5 px-4 text-sm font-bold text-white bg-primary hover:bg-primary/90 rounded-xl shadow-sm transition-colors disabled:opacity-60"
                  >
                    Save Skill
                  </button>
                </div>
              </form>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Edit Modal */}
      <AnimatePresence>
        {showEditModal && selectedSkill && (
          <>
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[100]"
              onClick={() => setShowEditModal(false)}
            />
            <motion.div 
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "tween", duration: 0.25 }}
              className="side-panel fixed right-0 top-0 bottom-0 w-full sm:w-[480px] bg-white shadow-2xl z-[101] border-l border-border/50 flex flex-col overflow-y-auto"
            >
              <div className="flex items-center justify-between p-6 border-b border-border/50">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-primary/10 rounded-lg">
                    <Pencil className="w-5 h-5 text-primary" />
                  </div>
                  <div>
                    <h3 className="text-xl font-bold font-heading text-foreground">Edit Skill</h3>
                    <p className="text-sm font-bold text-foreground mt-0.5">{selectedSkill.id}</p>
                  </div>
                </div>
                <button 
                  onClick={() => setShowEditModal(false)}
                  type="button"
                  aria-label="Close"
                  className="w-9 h-9 inline-flex items-center justify-center rounded-xl hover:bg-secondary text-muted-foreground transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              
              <form onSubmit={handleEditSubmit} noValidate>
                <div className="p-6 space-y-4">
                  <div className="space-y-2">
                    <div className="flex justify-between items-center">
                      <label htmlFor="ps-name" className="text-sm font-semibold text-foreground">Primary Skill Name</label>
                      <AnimatePresence>
                        {formErrors.name && (
                          <motion.span 
                            initial={{ opacity: 0, x: 10 }}
                            animate={{ opacity: 1, x: 0 }}
                            exit={{ opacity: 0, x: 10 }}
                            className="text-[11px] text-destructive font-medium"
                          >
                            {formErrors.name}
                          </motion.span>
                        )}
                      </AnimatePresence>
                    </div>
                    <input
                      id="ps-name"
                      type="text"
                      value={form.name}
                      onChange={e => {
                        setForm({...form, name: e.target.value});
                        if (formErrors.name) setFormErrors({...formErrors, name: ""});
                      }}
                      className={`w-full px-4 py-3 bg-secondary/30 border rounded-xl text-sm focus:outline-none focus:ring-2 transition-all h-[42px] ${
                        formErrors.name 
                          ? 'border-destructive/50 focus:ring-destructive/20 focus:border-destructive' 
                          : 'border-border/50 focus:ring-primary/20 focus:border-primary'
                      }`}
                    />
                  </div>

                  {formDuplicate && <p className="text-xs font-semibold text-rose-600 -mt-2">This skill is already in the list.</p>}
                  <div className="space-y-2">
                    <label htmlFor="ps-category" className="text-sm font-semibold text-foreground">Category</label>
                    <select
                      id="ps-category"
                      value={form.category}
                      onChange={e => setForm({ ...form, category: e.target.value as SkillCategory })}
                      className="w-full px-4 bg-secondary/30 border border-border/50 rounded-xl text-sm font-medium focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary h-[42px]"
                    >
                      {SKILL_CATEGORIES.map((cat) => (
                        <option key={cat} value={cat}>{cat}</option>
                      ))}
                    </select>
                  </div>
                  
                  <div className="space-y-2">
                    <div className="flex justify-between items-center">
                      <label htmlFor="ps-desc" className="text-sm font-semibold text-foreground">Description</label>
                      <AnimatePresence>
                        {formErrors.description && (
                          <motion.span 
                            initial={{ opacity: 0, x: 10 }}
                            animate={{ opacity: 1, x: 0 }}
                            exit={{ opacity: 0, x: 10 }}
                            className="text-[11px] text-destructive font-medium"
                          >
                            {formErrors.description}
                          </motion.span>
                        )}
                      </AnimatePresence>
                    </div>
                    <textarea
                      id="ps-desc"
                      rows={4}
                      value={form.description}
                      onChange={e => {
                        setForm({...form, description: e.target.value});
                        if (formErrors.description) setFormErrors({...formErrors, description: ""});
                      }}
                      className={`w-full px-4 py-3 bg-secondary/30 border rounded-xl text-sm focus:outline-none focus:ring-2 transition-all resize-none ${
                        formErrors.description 
                          ? 'border-destructive/50 focus:ring-destructive/20 focus:border-destructive' 
                          : 'border-border/50 focus:ring-primary/20 focus:border-primary'
                      }`}
                    />
                  </div>
                  {saveError && <p role="alert" className="text-xs font-semibold text-rose-600 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2">{saveError}</p>}
                </div>

                <div className="bg-secondary/50 px-6 py-4 flex justify-end gap-3 border-t border-border/50 rounded-b-2xl">
                  <button 
                    type="button"
                    onClick={() => setShowEditModal(false)}
                    className="min-h-9 py-1.5 px-4 text-sm font-bold text-muted-foreground hover:text-foreground hover:bg-black/5 rounded-xl transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={!!formDuplicate}
                    className="min-h-9 py-1.5 px-4 text-sm font-bold text-white bg-primary hover:bg-primary/90 rounded-xl shadow-sm transition-colors disabled:opacity-60"
                  >
                    Save Changes
                  </button>
                </div>
              </form>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      <AdminTaxonomyPanel
        open={aiOpen}
        onOpenChange={setAiOpen}
        title="Skill suggestions"
        mode="primary_skill_info"
        contextLabel="Software and cloud jobs"
        existingItems={data.map((s) => s.name)}
        acceptLabel="Add Skill"
        onAcceptItem={async (item) => {
          if (!supabase) return;
          const catMatch = SKILL_CATEGORIES.find((c) =>
            `${item.subtitle} ${item.title}`.toLowerCase().includes(c.toLowerCase())
          ) ?? "Full Stack";
          const { error } = await supabase.from("skills").insert({
            name: item.title.slice(0, 60),
            category: catMatch,
            description: item.description,
          });
          if (error) return false;
          await loadSkills();
        }}
      />
      {undoError && (
        <div role="alert" className="fixed bottom-20 left-1/2 -translate-x-1/2 z-[130] bg-rose-50 border border-rose-200 text-rose-700 text-sm font-medium px-4 py-2 rounded-xl shadow">
          {undoError}
        </div>
      )}
      {toast}
    </div>
  );
}

