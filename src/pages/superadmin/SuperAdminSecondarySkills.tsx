import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import { ConfirmDeleteButton, useUndoDelete } from "../../components/UndoDelete";
import { Pencil, Plus, RotateCcw, RotateCw, X, Code2, Map as MapIcon, LayoutList, Search, Loader2, Sparkles, Check } from "lucide-react";
import { SearchableSelect } from "../../components/SearchableSelect";
import { supabase, type SecondarySkillRow, type SecondarySkillTopicRow, type SkillRow } from "../../../lib/supabase";
import { AdminTaxonomyPanel } from "../../components/SuperAdminAIComponents";

type SecondarySkillItem = {
  id: string;
  primarySkillId: string;
  primarySkillName: string;
  name: string;
  description: string;
  topics: { id: string; name: string; description: string }[];
};

export default function SuperAdminSecondarySkills() {
  const [undoError, setUndoError] = useState("");
  const { remove, isHidden, toast } = useUndoDelete(setUndoError);
  const [primarySkills, setPrimarySkills] = useState<SkillRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<SecondarySkillItem[]>([]);
  const [aiSkillOpen, setAiSkillOpen] = useState(false);
  const [aiTopicOpen, setAiTopicOpen] = useState(false);
  
  // Modals state
  const [showAddModal, setShowAddModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showMapTopicModal, setShowMapTopicModal] = useState(false);
  
  const [selectedSkill, setSelectedSkill] = useState<any>(null);
  
  // Main form
  const [form, setForm] = useState({ primarySkillId: "", name: "", description: "" });
  const [formErrors, setFormErrors] = useState({ primarySkillId: "", name: "", description: "" });

  // Topic form
  const [topicForm, setTopicForm] = useState({ name: "", description: "" });
  const [topicFormErrors, setTopicFormErrors] = useState({ name: "", description: "" });
  
  const [searchTerm, setSearchTerm] = useState("");
  const [filterPrimary, setFilterPrimary] = useState("");
  const [saveError, setSaveError] = useState("");
  const [renameId, setRenameId] = useState<string | null>(null);
  const [renameText, setRenameText] = useState("");
  const [renameError, setRenameError] = useState("");

  const filteredData = data.filter(item =>
    (!filterPrimary || item.primarySkillId === filterPrimary) && (
    item.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    item.primarySkillName.toLowerCase().includes(searchTerm.toLowerCase()) ||
    item.description.toLowerCase().includes(searchTerm.toLowerCase()))
  );
  const hasFilters = !!(searchTerm || filterPrimary);
  const clearFilters = () => {
    setSearchTerm("");
    setFilterPrimary("");
  };
  // Same name under the same primary skill, other than the one being edited.
  const sameSub = (name: string, primaryId: string, exceptId?: string) =>
    data.find((s) => s.id !== exceptId && s.primarySkillId === primaryId && s.name.trim().toLowerCase() === name.trim().toLowerCase());

  const loadPrimarySkills = async () => {
    if (!supabase) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const [primaryRes, secondaryRes, topicRes] = await Promise.all([
      supabase
        .from("skills")
        .select("id, name, category, description, created_at")
        .order("name", { ascending: true }),
      supabase
        .from("secondary_skills")
        .select("id, primary_skill_id, name, description, created_at")
        .order("name", { ascending: true }),
      supabase
        .from("secondary_skill_topics")
        .select("id, secondary_skill_id, name, description, created_at")
        .order("name", { ascending: true }),
    ]);

    const skillRows = (!primaryRes.error && primaryRes.data ? primaryRes.data : []) as SkillRow[];
    setPrimarySkills(skillRows);

    const skillMap = new Map<string, string>();
    for (const s of skillRows) skillMap.set(s.id, s.name);

    const topicsBySkill = new Map<string, { id: string; name: string; description: string }[]>();
    if (!topicRes.error && topicRes.data) {
      for (const t of topicRes.data as SecondarySkillTopicRow[]) {
        const list = topicsBySkill.get(t.secondary_skill_id) ?? [];
        list.push({ id: t.id, name: t.name, description: t.description });
        topicsBySkill.set(t.secondary_skill_id, list);
      }
    }

    if (!secondaryRes.error && secondaryRes.data) {
      const mapped: SecondarySkillItem[] = (secondaryRes.data as SecondarySkillRow[]).map((row) => ({
        id: row.id,
        primarySkillId: row.primary_skill_id,
        primarySkillName: skillMap.get(row.primary_skill_id) ?? "Unassigned",
        name: row.name,
        description: row.description,
        topics: topicsBySkill.get(row.id) ?? [],
      }));
      setData(mapped);
      if (selectedSkill) {
        const refreshed = mapped.find((m) => m.id === selectedSkill.id);
        if (refreshed) setSelectedSkill(refreshed);
      }
    }
    setLoading(false);
  };

  useEffect(() => {
    loadPrimarySkills();
  }, []);

  const handleReload = () => {
    loadPrimarySkills();
  };

  const validateForm = () => {
    let isValid = true;
    const errors = { primarySkillId: "", name: "", description: "" };

    if (!form.primarySkillId) {
      errors.primarySkillId = "Required";
      isValid = false;
    }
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

  const validateTopicForm = () => {
    let isValid = true;
    const errors = { name: "", description: "" };

    if (!topicForm.name.trim()) {
      errors.name = "Required";
      isValid = false;
    }
    if (!topicForm.description.trim()) {
      errors.description = "Required";
      isValid = false;
    }

    setTopicFormErrors(errors);
    return isValid;
  };

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateForm() || formDuplicate) return;
    setSaveError("");

    if (supabase) {
      const { error } = await supabase.from("secondary_skills").insert({
        primary_skill_id: form.primarySkillId,
        name: form.name.trim(),
        description: form.description.trim(),
      });
      if (error) {
        setSaveError("Could not save the skill. Please try again.");
        return;
      }
      await loadPrimarySkills();
    }
    setShowAddModal(false);
    setForm({ primarySkillId: "", name: "", description: "" });
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateForm() || !selectedSkill || formDuplicate) return;
    setSaveError("");

    if (supabase) {
      const { error } = await supabase
        .from("secondary_skills")
        .update({
          primary_skill_id: form.primarySkillId,
          name: form.name.trim(),
          description: form.description.trim(),
        })
        .eq("id", selectedSkill.id);
      if (error) {
        setSaveError("Could not save the changes. Please try again.");
        return;
      }
      await loadPrimarySkills();
    }

    setShowEditModal(false);
    setSelectedSkill(null);
    setForm({ primarySkillId: "", name: "", description: "" });
  };

  // Delete at once, with a few seconds to undo.
  const deleteRow = (row: any) =>
    remove(row.id, row.name || "this item", async () => {
      if (!supabase) return false;
      const { error } = await supabase.from("secondary_skills").delete().eq("id", row.id);
      if (error) return false;
      await loadPrimarySkills();
      return true;
    });

  const handleAddTopic = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateTopicForm() || !selectedSkill) return;
    setSaveError("");

    if (supabase) {
      const { error } = await supabase.from("secondary_skill_topics").insert({
        secondary_skill_id: selectedSkill.id,
        name: topicForm.name.trim(),
        description: topicForm.description.trim(),
      });
      if (error) {
        setSaveError("Could not add the topic. Please try again.");
        return;
      }
      await loadPrimarySkills();
    }
    setTopicForm({ name: "", description: "" });
  };

  const handleDeleteTopic = async (topicId: string) => {
    if (!selectedSkill) return;
    if (supabase) {
      setSaveError("");
      const { error } = await supabase.from("secondary_skill_topics").delete().eq("id", topicId);
      if (error) {
        setSaveError("Could not delete the topic. Please try again.");
        return;
      }
      await loadPrimarySkills();
    }
  };

  const formDuplicate = form.name.trim() && form.primarySkillId ? sameSub(form.name, form.primarySkillId, showEditModal ? selectedSkill?.id : undefined) : undefined;
  const saveRename = async (item: SecondarySkillItem) => {
    const name = renameText.trim();
    if (!name || name === item.name) {
      setRenameId(null);
      return;
    }
    if (sameSub(name, item.primarySkillId, item.id)) {
      setRenameError("This skill is already listed under the same primary skill.");
      return;
    }
    if (!supabase) return;
    const { error } = await supabase.from("secondary_skills").update({ name }).eq("id", item.id);
    if (error) {
      setRenameError("Could not save the new name. Please try again.");
      return;
    }
    setRenameId(null);
    await loadPrimarySkills();
  };
  const openTopics = (item: SecondarySkillItem) => {
    setSelectedSkill(item);
    setShowMapTopicModal(true);
    setSaveError("");
    setTopicForm({ name: "", description: "" });
    setTopicFormErrors({ name: "", description: "" });
  };
  const openEdit = (item: SecondarySkillItem) => {
    setSelectedSkill(item);
    setForm({ primarySkillId: item.primarySkillId, name: item.name, description: item.description });
    setFormErrors({ primarySkillId: "", name: "", description: "" });
    setSaveError("");
    setShowEditModal(true);
  };
  const shown = filteredData.filter((x) => !isHidden(x.id));

  return (
    <div className="space-y-6 relative w-full">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold font-heading text-foreground">Secondary Skills</h1>
          <p className="text-muted-foreground mt-1">Smaller skills under each primary skill, with their topics. {data.length} in total.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setAiSkillOpen(true)}
            className="min-h-9 py-1.5 px-4 text-sm flex items-center justify-center gap-2 bg-blue-50 text-brand-strong hover:bg-blue-100 font-bold rounded-xl transition-colors shrink-0"
          >
            <Sparkles className="w-4 h-4 shrink-0" />
            Suggest Sub-Skills
          </button>
          <button
            type="button"
            onClick={() => {
              setForm({ primarySkillId: filterPrimary, name: "", description: "" });
              setFormErrors({ primarySkillId: "", name: "", description: "" });
              setSaveError("");
              setShowAddModal(true);
            }}
            className="min-h-9 py-1.5 px-4 text-sm flex items-center justify-center gap-2 bg-primary text-white font-bold rounded-xl shadow-sm hover:bg-primary/90 transition-colors whitespace-nowrap"
          >
            <Plus className="w-4 h-4 shrink-0" />
            Add Skill
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white p-4 rounded-2xl shadow-sm border border-border/50 grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-3 items-end">
        <div className="space-y-1">
          <label htmlFor="ss-search" className="text-[11px] font-bold text-muted-foreground ml-1">Search</label>
          <div className="relative">
            <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              id="ss-search"
              type="search"
              placeholder="Skill or description"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full h-[42px] pl-9 pr-3 bg-secondary/30 border border-border/60 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
            />
          </div>
        </div>
        <div className="space-y-1">
          <span className="text-[11px] font-bold text-muted-foreground ml-1">Primary Skill</span>
          <SearchableSelect
            options={[{ label: "All Primary Skills", value: "" }, ...primarySkills.map((s) => ({ label: s.name, value: s.id }))]}
            value={filterPrimary}
            onChange={setFilterPrimary}
            placeholder="All Primary Skills"
            className="w-full h-[42px]"
          />
        </div>
        <div className="flex items-center justify-end gap-2">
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

      {/* Skills */}
      {loading && data.length === 0 ? (
        <div className="p-16 flex flex-col items-center justify-center text-center bg-white rounded-2xl border border-border/50 gap-3">
          <Loader2 className="w-7 h-7 animate-spin text-primary" />
          <p className="text-sm text-muted-foreground font-medium">Loading skills...</p>
        </div>
      ) : shown.length === 0 ? (
        <div className="p-12 flex flex-col items-center justify-center text-center bg-white rounded-2xl border border-border/50">
          <Code2 className="w-8 h-8 text-muted-foreground mb-3" />
          <p className="font-semibold text-foreground">No skills here</p>
          <p className="text-sm text-muted-foreground mt-1">{hasFilters ? "Try clearing the filters." : "Use Add Skill to add the first one."}</p>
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
        <ul aria-label="Secondary skills" className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-3">
          {shown.map((item) => (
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
                  <p className="text-xs font-semibold text-muted-foreground mt-0.5">Under {item.primarySkillName}</p>
                </div>
              </div>
              <p className="text-sm text-muted-foreground line-clamp-2" title={item.description}>
                {item.description || "No description yet."}
              </p>
              <div className="flex items-center justify-between gap-2 mt-auto pt-1">
                <button
                  type="button"
                  onClick={() => openTopics(item)}
                  className="min-h-7 py-1 px-3 text-xs inline-flex items-center gap-1.5 rounded-xl bg-indigo-50 text-indigo-700 font-bold hover:bg-indigo-100 transition-colors"
                >
                  <MapIcon className="w-3.5 h-3.5" />
                  {item.topics.length} {item.topics.length === 1 ? "Topic" : "Topics"}
                </button>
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
                  <h3 className="text-xl font-bold font-heading text-foreground">Add Secondary Skill</h3>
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
                      <label className="text-sm font-semibold text-foreground">Primary Skill</label>
                      <AnimatePresence>
                        {formErrors.primarySkillId && (
                          <motion.span 
                            initial={{ opacity: 0, x: 10 }}
                            animate={{ opacity: 1, x: 0 }}
                            exit={{ opacity: 0, x: 10 }}
                            className="text-[11px] text-destructive font-medium"
                          >
                            {formErrors.primarySkillId}
                          </motion.span>
                        )}
                      </AnimatePresence>
                    </div>
                    <SearchableSelect
                      options={primarySkills.map(s => ({ label: s.name, value: s.id }))}
                      value={form.primarySkillId}
                      onChange={val => {
                        setForm({...form, primarySkillId: val});
                        if (formErrors.primarySkillId) setFormErrors({...formErrors, primarySkillId: ""});
                      }}
                      placeholder="Select a primary skill..."
                      className="w-full h-[42px]"
                    />
                  </div>

                  <div className="space-y-2">
                    <div className="flex justify-between items-center">
                      <label className="text-sm font-semibold text-foreground">Secondary Skill Name</label>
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
                      placeholder="e.g. React Hooks"
                    />
                  </div>
                  
                  <div className="space-y-2">
                    <div className="flex justify-between items-center">
                      <label className="text-sm font-semibold text-foreground">Description</label>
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
                  {formDuplicate && <p className="text-xs font-semibold text-rose-600">This skill is already listed under the same primary skill.</p>}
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
                    className="min-h-9 py-1.5 px-4 text-sm font-bold text-white bg-primary hover:bg-primary/90 rounded-xl shadow-sm transition-colors"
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
                      <label className="text-sm font-semibold text-foreground">Primary Skill</label>
                      <AnimatePresence>
                        {formErrors.primarySkillId && (
                          <motion.span 
                            initial={{ opacity: 0, x: 10 }}
                            animate={{ opacity: 1, x: 0 }}
                            exit={{ opacity: 0, x: 10 }}
                            className="text-[11px] text-destructive font-medium"
                          >
                            {formErrors.primarySkillId}
                          </motion.span>
                        )}
                      </AnimatePresence>
                    </div>
                    <SearchableSelect
                      options={primarySkills.map(s => ({ label: s.name, value: s.id }))}
                      value={form.primarySkillId}
                      onChange={val => {
                        setForm({...form, primarySkillId: val});
                        if (formErrors.primarySkillId) setFormErrors({...formErrors, primarySkillId: ""});
                      }}
                      placeholder="Select a primary skill..."
                      className="w-full h-[42px]"
                    />
                  </div>

                  <div className="space-y-2">
                    <div className="flex justify-between items-center">
                      <label className="text-sm font-semibold text-foreground">Secondary Skill Name</label>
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
                  
                  <div className="space-y-2">
                    <div className="flex justify-between items-center">
                      <label className="text-sm font-semibold text-foreground">Description</label>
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
                  {formDuplicate && <p className="text-xs font-semibold text-rose-600">This skill is already listed under the same primary skill.</p>}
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
                    className="min-h-9 py-1.5 px-4 text-sm font-bold text-white bg-primary hover:bg-primary/90 rounded-xl shadow-sm transition-colors"
                  >
                    Save Changes
                  </button>
                </div>
              </form>
            </motion.div>
          </>
        )}
      </AnimatePresence>


      {/* Map Topic Modal */}
      <AnimatePresence>
        {showMapTopicModal && selectedSkill && (
          <>
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[100]"
              onClick={() => setShowMapTopicModal(false)}
            />
            <motion.div 
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "tween", duration: 0.25 }}
              className="side-panel fixed right-0 top-0 bottom-0 w-full sm:w-[720px] bg-white shadow-2xl z-[101] border-l border-border/50 flex flex-col overflow-y-auto"
            >
              <div className="flex items-center justify-between p-6 border-b border-border/50 shrink-0">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-indigo-500/10 rounded-lg">
                    <MapIcon className="w-5 h-5 text-indigo-500" />
                  </div>
                  <div>
                    <h3 className="text-xl font-bold font-heading text-foreground">Topics</h3>
                    <p className="text-sm font-bold text-foreground mt-0.5">{selectedSkill.primarySkillName} &gt; {selectedSkill.name}</p>
                  </div>
                </div>
                <button 
                  onClick={() => setShowMapTopicModal(false)}
                  type="button"
                  aria-label="Close"
                  className="w-9 h-9 inline-flex items-center justify-center rounded-xl hover:bg-secondary text-muted-foreground transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              
              <div>
              <div className="p-6 bg-secondary/10 flex flex-col gap-6">
                
                {saveError && <p role="alert" className="text-xs font-semibold text-rose-600 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2">{saveError}</p>}
                {/* Add Topic Form Panel */}
                <div className="bg-white p-5 rounded-2xl border border-border/50 shadow-sm">
                  <div className="flex items-center justify-between gap-2 mb-4">
                    <h4 className="text-sm font-bold text-foreground">Add New Topic</h4>
                    <button
                      type="button"
                      onClick={() => setAiTopicOpen(true)}
                      className="min-h-7 py-1 px-3 text-xs inline-flex items-center gap-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-brand-strong font-bold transition-colors"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      Suggest Topics
                    </button>
                  </div>
                  <form onSubmit={handleAddTopic} className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-start" noValidate>
                    <div className="sm:col-span-4 space-y-1.5">
                      <div className="flex justify-between items-center">
                        <label htmlFor="ss-topic-name" className="text-xs font-semibold text-muted-foreground">Topic Name</label>
                        <AnimatePresence>
                          {topicFormErrors.name && (
                            <motion.span 
                              initial={{ opacity: 0, x: 10 }}
                              animate={{ opacity: 1, x: 0 }}
                              exit={{ opacity: 0, x: 10 }}
                              className="text-[10px] text-destructive font-medium"
                            >
                              {topicFormErrors.name}
                            </motion.span>
                          )}
                        </AnimatePresence>
                      </div>
                      <input
                        id="ss-topic-name"
                        type="text"
                        value={topicForm.name}
                        onChange={e => {
                          setTopicForm({...topicForm, name: e.target.value});
                          if (topicFormErrors.name) setTopicFormErrors({...topicFormErrors, name: ""});
                        }}
                        className={`w-full px-3 py-2 bg-secondary/30 border rounded-lg text-sm focus:outline-none focus:ring-2 transition-all ${
                          topicFormErrors.name 
                            ? 'border-destructive/50 focus:ring-destructive/20 focus:border-destructive' 
                            : 'border-border/50 focus:ring-primary/20 focus:border-primary'
                        }`}
                        placeholder="e.g. useState"
                      />
                    </div>
                    <div className="sm:col-span-5 space-y-1.5">
                      <div className="flex justify-between items-center">
                        <label htmlFor="ss-topic-desc" className="text-xs font-semibold text-muted-foreground">Description</label>
                        <AnimatePresence>
                          {topicFormErrors.description && (
                            <motion.span 
                              initial={{ opacity: 0, x: 10 }}
                              animate={{ opacity: 1, x: 0 }}
                              exit={{ opacity: 0, x: 10 }}
                              className="text-[10px] text-destructive font-medium"
                            >
                              {topicFormErrors.description}
                            </motion.span>
                          )}
                        </AnimatePresence>
                      </div>
                      <input
                        id="ss-topic-desc"
                        type="text"
                        value={topicForm.description}
                        onChange={e => {
                          setTopicForm({...topicForm, description: e.target.value});
                          if (topicFormErrors.description) setTopicFormErrors({...topicFormErrors, description: ""});
                        }}
                        className={`w-full px-3 py-2 bg-secondary/30 border rounded-lg text-sm focus:outline-none focus:ring-2 transition-all ${
                          topicFormErrors.description 
                            ? 'border-destructive/50 focus:ring-destructive/20 focus:border-destructive' 
                            : 'border-border/50 focus:ring-primary/20 focus:border-primary'
                        }`}
                        placeholder="Short description..."
                      />
                    </div>
                    <div className="sm:col-span-3 sm:pt-[22px]">
                      <button 
                        type="submit"
                        className="min-h-9 py-1.5 px-4 text-sm w-full flex items-center justify-center gap-2 whitespace-nowrap bg-primary text-white font-bold rounded-xl shadow-sm hover:bg-primary/90 transition-all active:scale-95"
                      >
                        <Plus className="w-4 h-4 shrink-0" />
                        Add Topic
                      </button>
                    </div>
                  </form>
                </div>

                {/* Topics Grid */}
                <div className="bg-white rounded-2xl border border-border/50 shadow-sm overflow-hidden flex-1">
                  {(!selectedSkill.topics || selectedSkill.topics.length === 0) ? (
                    <div className="p-12 flex flex-col items-center justify-center text-center bg-secondary/10 rounded-2xl border border-border/50 mt-4">
                      <div className="w-16 h-16 bg-white rounded-full shadow-sm flex items-center justify-center mb-4">
                        <MapIcon className="w-8 h-8 text-muted-foreground" />
                      </div>
                      <h3 className="text-lg font-bold text-foreground mb-2">No topics yet</h3>
                      <p className="text-muted-foreground max-w-sm">Add the first topic above.</p>
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm text-left">
                      <thead className="text-xs text-muted-foreground bg-secondary/50 border-b border-border/50">
                        <tr>
                          <th className="px-6 py-4 font-bold w-1/4">Topic Name</th>
                          <th className="px-6 py-4 font-bold">Description</th>
                          <th className="px-6 py-4 font-bold text-right w-24">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border/50">
                        {selectedSkill.topics && selectedSkill.topics.map((topic: any) => (
                          <tr key={topic.id} className="hover:bg-primary/5 transition-colors group">
                            <td className="px-6 py-3 font-bold text-foreground">
                              {topic.name}
                            </td>
                            <td className="px-6 py-3 text-muted-foreground">
                              {topic.description}
                            </td>
                            <td className="px-6 py-3">
                              <div className="flex items-center justify-end gap-2">
                                <ConfirmDeleteButton small label={topic.name} onConfirm={() => void handleDeleteTopic(topic.id)} />
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  )}
                </div>

              </div>
              <div className="bg-secondary/50 px-6 py-4 flex justify-end gap-3 border-t border-border/50 shrink-0 rounded-b-2xl">
                <button
                  type="button"
                  onClick={() => setShowMapTopicModal(false)}
                  className="min-h-9 py-1.5 px-4 text-sm font-bold text-white bg-primary hover:bg-primary/90 rounded-xl shadow-sm transition-colors"
                >
                  Done
                </button>
              </div>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
      <AdminTaxonomyPanel
        open={aiSkillOpen}
        onOpenChange={setAiSkillOpen}
        title="Sub-skill suggestions"
        mode="secondary_skills"
        contextLabel={primarySkills.find((p) => p.name.toLowerCase().includes(searchTerm.toLowerCase()))?.name || primarySkills[0]?.name || "Full Stack"}
        existingItems={data.map((d) => d.name)}
        acceptLabel="Add Sub-Skill"
        onAcceptItem={async (item) => {
          if (!supabase || primarySkills.length === 0) return;
          const targetPrimary =
            primarySkills.find((p) => `${item.subtitle} ${item.title}`.toLowerCase().includes(p.name.toLowerCase())) ??
            primarySkills[0];
          const { error } = await supabase.from("secondary_skills").insert({
            primary_skill_id: targetPrimary.id,
            name: item.title.slice(0, 80),
            description: item.description,
          });
          if (error) return false;
          await loadPrimarySkills();
        }}
      />

      <AdminTaxonomyPanel
        open={aiTopicOpen}
        onOpenChange={setAiTopicOpen}
        title="Topic suggestions"
        mode="topics"
        contextLabel={selectedSkill ? `${selectedSkill.primarySkillName} - ${selectedSkill.name}` : ""}
        existingItems={(selectedSkill?.topics ?? []).map((t: any) => t.name)}
        acceptLabel="Add Topic"
        onAcceptItem={async (item) => {
          if (!supabase || !selectedSkill) return;
          const { error } = await supabase.from("secondary_skill_topics").insert({
            secondary_skill_id: selectedSkill.id,
            name: item.title.slice(0, 80),
            description: item.description,
          });
          if (error) return false;
          await loadPrimarySkills();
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

