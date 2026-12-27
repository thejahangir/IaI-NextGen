import { useState, useEffect } from "react";
import { ChevronRight, Edit, X, Plus, Trash2, CheckCircle2, RefreshCw, Sparkles, AlertCircle, ArrowUp, ArrowDown, ListChecks, Loader2 } from "lucide-react";
import { ConfirmDeleteButton } from "../../components/UndoDelete";
import { useNavigate } from "react-router-dom";
import { SearchableSelect } from "../../components/SearchableSelect";
import { supabase } from "../../../lib/supabase";
import { AdminBriefingCard, AdminTaxonomyPanel } from "../../components/SuperAdminAIComponents";
import { RoundPlanCard } from "../../components/HiringTeamAITools";
import { HelperGroup } from "../../components/AccountManagerAITools";

const STANDARD_ROUNDS = [
  "IAI Technical Screening",
  "System Design & Architecture",
  "Technical Interview 1",
  "Technical Interview 2",
  "Managerial Interview",
  "HR Round",
];

type ProcessRow = {
  id: string;
  step: string;
  round: string;
  roundNumber: number;
  description: string;
};

export default function AnternRecruiterInterviewProcess() {
  const navigate = useNavigate();
  const [data, setData] = useState<ProcessRow[]>([]);
  const [skillOptions, setSkillOptions] = useState<{ label: string; value: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [aiOpen, setAiOpen] = useState(false);
  const [modalMode, setModalMode] = useState<'add' | 'edit' | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  
  const [selectedRound, setSelectedRound] = useState("Technical Interview 1");
  const [skills, setSkills] = useState<{ id: number; skill: string; needComments: boolean }[]>([]);
  const [saving, setSaving] = useState(false);
  const [moving, setMoving] = useState<string | null>(null);

  const loadProcesses = async () => {
    setLoading(true);
    try {
      const [procRes, sklRes] = await Promise.all([
        supabase
          .from("interview_processes")
          .select("id, round_number, round_name, round_type, description")
          .order("round_number", { ascending: true }),
        supabase.from("skills").select("name").order("name"),
      ]);

      if (procRes.error) throw procRes.error;
      if (!sklRes.error && sklRes.data) {
        setSkillOptions(sklRes.data.map((s) => ({ label: s.name, value: s.name })));
      }
      if (procRes.data) {
        setData(
          procRes.data.map((r: any) => ({
            id: r.id,
            step: r.round_name,
            round: `Round ${r.round_number}`,
            roundNumber: r.round_number,
            description: r.description ?? "",
          }))
        );
      }
    } catch (err: any) {
      setBanner({ type: "error", text: err?.message || "Failed to load interview process." });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadProcesses();
  }, []);

  const handleAddSkill = () => {
    setSkills([...skills, { id: Date.now(), skill: "", needComments: false }]);
  };

  const handleRemoveSkill = (id: number) => {
    setSkills(skills.filter(s => s.id !== id));
  };

  const handleSave = async () => {
    if (!selectedRound) return;
    const formattedSkills = skills
      .filter((s) => s.skill)
      .map((s) => (s.needComments ? `${s.skill} (comments)` : s.skill));
    const desc = formattedSkills.length
      ? `Evaluates: ${formattedSkills.join(", ")}`
      : "Standard evaluation round";

    setSaving(true);
    try {
      if (modalMode === "edit" && editingId) {
        const { error } = await supabase
          .from("interview_processes")
          .update({ round_name: selectedRound, description: desc })
          .eq("id", editingId);
        if (error) {
          setBanner({ type: "error", text: "Could not save this step. Please try again." });
          return;
        }
        setBanner({ type: "success", text: `Saved step "${selectedRound}".` });
      } else {
        const { error } = await supabase.from("interview_processes").insert({
          round_number: Math.max(0, ...data.map((d) => d.roundNumber)) + 1,
          round_name: selectedRound,
          round_type: selectedRound.toLowerCase().includes("hr") || selectedRound.toLowerCase().includes("manager") ? "Managerial" : "Technical",
          description: desc,
        });
        if (error) {
          setBanner({ type: "error", text: "Could not add this step. Please try again." });
          return;
        }
        setBanner({ type: "success", text: `Added step "${selectedRound}".` });
      }
      await loadProcesses();
      setModalMode(null);
      setEditingId(null);
    } finally {
      setSaving(false);
    }
  };

  /** Swap a step with the one above or below it. */
  const moveStep = async (index: number, dir: -1 | 1) => {
    const a = data[index];
    const b = data[index + dir];
    if (!a || !b) return;
    setMoving(a.id);
    const [r1, r2] = await Promise.all([
      supabase.from("interview_processes").update({ round_number: b.roundNumber }).eq("id", a.id),
      supabase.from("interview_processes").update({ round_number: a.roundNumber }).eq("id", b.id),
    ]);
    if (r1.error || r2.error) setBanner({ type: "error", text: "Could not change the order. Please try again." });
    await loadProcesses();
    setMoving(null);
  };

  const startAdd = () => {
    setEditingId(null);
    setSelectedRound("Technical Interview 1");
    setSkills([]);
    setModalMode("add");
  };

  const startEdit = (item: ProcessRow) => {
    setEditingId(item.id);
    setSelectedRound(item.step);
    const parsed = item.description.replace(/^Evaluates:\s*/i, "").split(",").map((x) => x.trim()).filter(Boolean);
    setSkills(
      parsed
        .filter((raw) => !/^Standard evaluation round$/i.test(raw))
        .map((raw, idx) => ({
          id: idx + 1,
          skill: raw.replace(/\s*\(comments\)\s*$/i, "").trim(),
          needComments: /\(comments\)/i.test(raw),
        }))
    );
    setModalMode("edit");
  };

  const closeForm = () => {
    setModalMode(null);
    setEditingId(null);
  };

  const handleDeleteProcess = async (id: string) => {
    const { error } = await supabase.from("interview_processes").delete().eq("id", id);
    if (error) {
      setBanner({ type: "error", text: "Could not delete this step. Please try again." });
      return;
    }
    setBanner({ type: "success", text: "Step deleted." });
    await loadProcesses();
  };

  const roundChoices = Array.from(new Set([...STANDARD_ROUNDS, ...data.map((d) => d.step)]))
    .filter(Boolean)
    .map((r) => ({ label: r, value: r }));

  const form = (
    <div className="border border-primary/30 rounded-2xl p-4 sm:p-5 bg-blue-50/30 space-y-5">
      <p className="text-sm font-bold text-slate-900">{modalMode === "add" ? "New Step" : "Edit Step"}</p>
      <div>
        <p className="text-xs font-bold text-slate-900 mb-1">Interview Round *</p>
        <SearchableSelect options={roundChoices} value={selectedRound} onChange={setSelectedRound} placeholder="Interview Round *" className="w-full h-11 bg-white" />
      </div>
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm font-bold text-slate-900">Skills Checked in This Step</p>
          <button type="button" onClick={handleAddSkill} className="min-h-7 py-1 px-3 text-xs flex items-center gap-1.5 font-bold text-brand-strong bg-blue-50 hover:bg-blue-100 rounded-xl transition-colors">
            <Plus className="w-3.5 h-3.5" aria-hidden="true" /> Add Skill
          </button>
        </div>
        {skills.length === 0 ? (
          <p className="text-sm text-slate-900 p-4 border border-dashed border-slate-200 rounded-xl bg-white text-center">No skills yet. Press "Add Skill" to pick the skills this step checks.</p>
        ) : (
          <ul className="space-y-2">
            {skills.map((skillItem, index) => (
              <li key={skillItem.id} className="flex flex-wrap sm:flex-nowrap items-center gap-3 p-2.5 bg-white border border-slate-200 rounded-xl">
                <div className="flex-1 min-w-[180px]">
                  <span className="sr-only">Skill {index + 1}</span>
                  <SearchableSelect
                    options={skillOptions}
                    value={skillItem.skill}
                    onChange={(val) => setSkills(skills.map((x) => (x.id === skillItem.id ? { ...x, skill: val } : x)))}
                    placeholder="Select Skill..."
                    className="w-full h-10 bg-white"
                  />
                </div>
                <label className="flex items-center gap-2 cursor-pointer text-xs font-medium text-slate-900 shrink-0">
                  <input
                    type="checkbox"
                    checked={skillItem.needComments}
                    onChange={(e) => setSkills(skills.map((x) => (x.id === skillItem.id ? { ...x, needComments: e.target.checked } : x)))}
                    className="w-4 h-4 rounded accent-brand"
                  />
                  Ask for Comments
                </label>
                <button
                  type="button"
                  onClick={() => handleRemoveSkill(skillItem.id)}
                  className="w-9 h-9 shrink-0 flex items-center justify-center rounded-xl text-slate-900 hover:bg-red-50 hover:text-red-600 transition-colors"
                  title="Remove Skill"
                  aria-label={`Remove skill ${index + 1}`}
                >
                  <Trash2 className="w-4 h-4" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="flex justify-end gap-2">
        <button type="button" onClick={closeForm} className="min-h-9 py-1.5 px-4 text-sm rounded-xl font-bold bg-white text-slate-900 border border-slate-200 hover:bg-slate-50 transition-colors">
          Cancel
        </button>
        <button type="button" disabled={saving || !selectedRound} onClick={() => void handleSave()} className="min-h-9 py-1.5 px-4 text-sm rounded-xl font-bold bg-primary text-white hover:bg-primary/90 transition-colors disabled:opacity-60 inline-flex items-center gap-2">
          {saving && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
          {modalMode === "add" ? "Add Step" : "Save Changes"}
        </button>
      </div>
    </div>
  );

  return (
    <div className="w-full space-y-6 relative">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-sm text-slate-900 mb-2">
            <button onClick={() => navigate("/dashboard/antern-recruiter/post-job")} className="hover:text-primary transition-colors">Post Job</button>
            <ChevronRight className="w-4 h-4" />
            <span className="text-foreground font-medium">Interview Process</span>
          </div>
          <h1 className="text-2xl font-bold font-heading text-foreground">Interview Process</h1>
          <p className="text-slate-900 mt-1 text-sm">The steps every candidate goes through, in order.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button onClick={() => setAiOpen(true)} className="min-h-9 py-1.5 px-4 text-sm inline-flex items-center gap-2 rounded-xl bg-purple-50 text-purple-700 hover:bg-purple-100 border border-purple-200 font-bold transition-colors">
            <Sparkles className="w-4 h-4" />
            Suggest Rounds
          </button>
          <button onClick={() => void loadProcesses()} title="Reload" aria-label="Reload" className="w-9 h-9 flex items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-900 hover:bg-slate-50 transition-colors shadow-sm">
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          </button>
          <button
            onClick={startAdd}
            disabled={modalMode === "add"}
            className="min-h-9 py-1.5 px-4 text-sm flex items-center gap-2 bg-primary text-white font-bold rounded-xl hover:bg-primary/90 transition-colors shadow-sm shadow-primary/20"
          >
            <Plus className="w-4 h-4" />
            Add Step
          </button>
        </div>
      </div>

      {banner && (
        <div
          className={`px-4 py-3 rounded-2xl border text-sm font-semibold flex items-center justify-between gap-3 ${
            banner.type === "success"
              ? "bg-emerald-50 border-emerald-200 text-emerald-700"
              : "bg-rose-50 border-rose-200 text-rose-700"
          }`}
        >
          <span className="flex items-center gap-2">
            {banner.type === "success" ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
            {banner.text}
          </span>
          <button onClick={() => setBanner(null)} className="p-1 hover:opacity-70"><X className="w-4 h-4" /></button>
        </div>
      )}

      <HelperGroup>
        <AdminBriefingCard
          title="Summary of interview rounds"
          subtitle="A short check of your interview rounds, the skills they cover and how long they take"
          scope="antern_recruiter_interview_process"
          summaryData={{
            roundCount: data.length,
            rounds: data.map((d) => ({ round: d.round, step: d.step, description: d.description })),
          }}
        />
        <RoundPlanCard onSaved={() => void loadProcesses()} />
      </HelperGroup>

      {/* Numbered steps */}
      <section className="bg-white border border-slate-200 rounded-2xl shadow-sm p-4 sm:p-5 space-y-3" aria-labelledby="steps-title">
        <h2 id="steps-title" className="text-lg font-bold text-slate-900">Steps</h2>
        {loading && data.length === 0 ? (
          <p className="text-sm text-slate-900">Loading steps...</p>
        ) : data.length === 0 && modalMode !== "add" ? (
          <div className="text-center py-10 border border-dashed border-slate-200 rounded-xl">
            <ListChecks className="w-8 h-8 mx-auto text-slate-400" aria-hidden="true" />
            <p className="font-bold text-slate-900 mt-2">No steps yet</p>
            <p className="text-sm text-slate-900 mt-1">Add the first step, such as a screening call.</p>
            <button type="button" onClick={startAdd} className="mt-3 min-h-9 py-1.5 px-4 text-sm inline-flex items-center gap-2 bg-primary text-white font-bold rounded-xl hover:bg-primary/90 transition-colors">
              <Plus className="w-4 h-4" aria-hidden="true" /> Add Step
            </button>
          </div>
        ) : (
          <ol className="space-y-3">
            {data.map((item, index) =>
              modalMode === "edit" && editingId === item.id ? (
                <li key={item.id}>{form}</li>
              ) : (
                <li key={item.id} className="flex flex-wrap sm:flex-nowrap items-start gap-3 p-3 rounded-xl border border-slate-200">
                  <span className="w-9 h-9 shrink-0 rounded-full bg-blue-50 text-brand-strong font-bold flex items-center justify-center" aria-hidden="true">
                    {index + 1}
                  </span>
                  <div className="flex-1 min-w-0">
                    <p className="font-bold text-slate-900">
                      <span className="sr-only">Step {index + 1}: </span>
                      {item.step}
                    </p>
                    {item.description && <p className="text-sm text-slate-900 mt-0.5 break-words">{item.description}</p>}
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => void moveStep(index, -1)}
                      disabled={index === 0 || moving !== null}
                      title="Move Up"
                      aria-label={`Move Up: ${item.step}`}
                      className="w-9 h-9 flex items-center justify-center rounded-xl border border-slate-200 text-slate-900 hover:bg-slate-50 disabled:opacity-40 transition-colors"
                    >
                      <ArrowUp className="w-4 h-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void moveStep(index, 1)}
                      disabled={index === data.length - 1 || moving !== null}
                      title="Move Down"
                      aria-label={`Move Down: ${item.step}`}
                      className="w-9 h-9 flex items-center justify-center rounded-xl border border-slate-200 text-slate-900 hover:bg-slate-50 disabled:opacity-40 transition-colors"
                    >
                      <ArrowDown className="w-4 h-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => startEdit(item)}
                      aria-label={`Edit ${item.step}`}
                      className="min-h-7 py-1 px-3 text-xs inline-flex items-center gap-1 font-bold rounded-xl bg-blue-50 text-brand-strong hover:bg-blue-100 transition-colors"
                    >
                      <Edit className="w-3.5 h-3.5" aria-hidden="true" /> Edit
                    </button>
                    <ConfirmDeleteButton small label={item.step} onConfirm={() => void handleDeleteProcess(item.id)} />
                  </div>
                </li>
              )
            )}
            {modalMode === "add" && <li>{form}</li>}
          </ol>
        )}
      </section>

      <AdminTaxonomyPanel
        open={aiOpen}
        onOpenChange={setAiOpen}
        title="Interview round suggestions"
        mode="interview_rounds"
        contextLabel="Full Stack and Cloud hiring rounds"
        existingItems={data.map((d) => d.step)}
        acceptLabel="Add Round"
        onAcceptItem={async (item) => {
          const { error } = await supabase.from("interview_processes").insert({
            round_number: Math.max(0, ...data.map((d) => d.roundNumber)) + 1,
            round_name: item.title,
            round_type: item.subtitle || "Technical",
            description: item.description,
          });
          if (error) return false;
          await loadProcesses();
          setBanner({ type: "success", text: `Added step "${item.title}".` });
        }}
      />
    </div>
  );
}

