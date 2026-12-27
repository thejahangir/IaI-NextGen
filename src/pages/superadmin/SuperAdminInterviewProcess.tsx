import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import { ChevronRight, Edit, X, Plus, Trash2, CheckCircle2, RefreshCw, Loader2, Sparkles } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { SearchableSelect } from "../../components/SearchableSelect";
import { supabase } from "../../../lib/supabase";
import { AdminTaxonomyPanel } from "../../components/SuperAdminAIComponents";
import { ConfirmDeleteButton } from "../../components/UndoDelete";

const ROUND_OPTIONS = [
  { label: "IAI Technical Screening", value: "IAI Technical Screening" },
  { label: "System Design & Architecture", value: "System Design & Architecture" },
  { label: "Technical Interview 1", value: "Technical Interview 1" },
  { label: "Technical Interview 2", value: "Technical Interview 2" },
  { label: "Hiring Manager & Culture Fit", value: "Hiring Manager & Culture Fit" },
  { label: "HR Round", value: "HR Round" },
];

type ProcessRow = {
  id: string;
  step: string;
  round: string;
  roundNumber: number;
  description: string;
};

export default function SuperAdminInterviewProcess() {
  const navigate = useNavigate();
  const [data, setData] = useState<ProcessRow[]>([]);
  const [skillOptions, setSkillOptions] = useState<{ label: string; value: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalMode, setModalMode] = useState<'add' | 'edit' | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [selectedRound, setSelectedRound] = useState("IAI Technical Screening");
  const [skills, setSkills] = useState<{ id: number; skill: string; needComments: boolean }[]>([]);
  const [aiOpen, setAiOpen] = useState(false);

  const loadProcesses = async () => {
    if (!supabase) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const [procRes, sklRes] = await Promise.all([
      supabase
        .from("interview_processes")
        .select("id, round_number, round_name, round_type, description")
        .order("round_number", { ascending: true }),
      supabase.from("skills").select("name").order("name"),
    ]);

    if (!sklRes.error && sklRes.data) {
      setSkillOptions(sklRes.data.map((s) => ({ label: s.name, value: s.name })));
    }
    if (!procRes.error && procRes.data) {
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
    setLoading(false);
  };

  useEffect(() => {
    loadProcesses();
  }, []);

  const handleAddSkill = () => {
    setSkills([...skills, { id: Date.now(), skill: "", needComments: false }]);
  };

  const handleRemoveSkill = (id: number) => {
    setSkills(skills.filter((s) => s.id !== id));
  };

  const handleSave = async () => {
    if (!selectedRound) return;
    const formattedSkills = skills
      .filter((s) => s.skill.trim())
      .map((s) => (s.needComments ? `${s.skill} (comments required)` : s.skill));
    const desc = formattedSkills.length
      ? `Evaluates: ${formattedSkills.join(", ")}`
      : "Standard evaluation round";

    if (supabase) {
      if (modalMode === "edit" && editingId) {
        const { error } = await supabase
          .from("interview_processes")
          .update({ round_name: selectedRound, description: desc })
          .eq("id", editingId);
        if (error) return;
      } else {
        const { error } = await supabase.from("interview_processes").insert({
          round_number: data.length + 1,
          round_name: selectedRound,
          round_type: selectedRound.toLowerCase().includes("hr") || selectedRound.toLowerCase().includes("manager") ? "Managerial" : "Technical",
          description: desc,
        });
        if (error) return;
      }
      await loadProcesses();
    }
    setModalMode(null);
    setEditingId(null);
  };

  const [listError, setListError] = useState("");
  const handleDelete = async (id: string) => {
    if (!supabase) return;
    setListError("");
    const { error } = await supabase.from("interview_processes").delete().eq("id", id);
    if (error) {
      setListError("Could not delete the round. Please try again.");
      return;
    }
    await loadProcesses();
  };
  const openEdit = (item: ProcessRow) => {
    setEditingId(item.id);
    setSelectedRound(item.step);
    const raw = item.description.replace(/^Evaluates:\s*/i, "");
    const parsed = raw && raw !== "Standard evaluation round"
      ? raw.split(",").map((part, idx) => {
          const clean = part.trim();
          const needComments = clean.includes("(comments required)");
          return {
            id: Date.now() + idx,
            skill: clean.replace(/\s*\(comments required\)/i, "").trim(),
            needComments,
          };
        }).filter((s) => s.skill)
      : [];
    setSkills(parsed);
    setModalMode('edit');
  };
  const rowButtons = (item: ProcessRow) => (
    <div className="flex items-center justify-end gap-2">
      <button
        type="button"
        onClick={() => openEdit(item)}
        className="min-h-7 py-1 px-3 text-xs inline-flex items-center gap-1.5 rounded-xl bg-primary/10 text-primary font-bold hover:bg-primary hover:text-white transition-colors"
      >
        <Edit className="w-3.5 h-3.5" />
        Edit
      </button>
      <ConfirmDeleteButton small label={item.step} onConfirm={() => void handleDelete(item.id)} />
    </div>
  );

  return (
    <div className="space-y-6 relative w-full">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-sm text-muted-foreground mb-2">
            <button onClick={() => navigate("/dashboard/superadmin/company/post")} className="hover:text-primary transition-colors">Post Job</button>
            <ChevronRight className="w-4 h-4" />
            <span className="text-foreground font-medium">Interview Process</span>
          </div>
          <h1 className="text-2xl font-bold font-heading text-foreground">Interview Process</h1>
          <p className="text-muted-foreground mt-1">The interview rounds and what each one checks.</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setAiOpen(true)}
            className="min-h-9 py-1.5 px-4 text-sm inline-flex items-center gap-2 rounded-xl bg-blue-50 hover:bg-blue-100 text-brand-strong font-bold transition-colors"
          >
            <Sparkles className="w-4 h-4" />
            Suggest Rounds
          </button>
          <button
            type="button"
            onClick={loadProcesses}
            className="w-9 h-9 inline-flex items-center justify-center rounded-xl border border-border/50 bg-white text-muted-foreground hover:text-primary hover:bg-primary/5 transition-colors shadow-sm"
            title="Reload"
            aria-label="Reload"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
          <button
            onClick={() => {
              setEditingId(null);
              setSelectedRound("IAI Technical Screening");
              setSkills([]);
              setModalMode('add');
            }}
            className="min-h-9 py-1.5 px-4 text-sm flex items-center gap-2 bg-primary text-white font-bold rounded-xl hover:bg-primary/90 transition-colors shadow-sm shadow-primary/20 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Add Round
          </button>
        </div>
      </div>

      {listError && <p role="alert" className="text-sm font-semibold text-rose-600">{listError}</p>}
      <div className="bg-white rounded-2xl border border-border/50 shadow-sm">
        {loading && data.length === 0 ? (
          <div className="px-6 py-10 flex items-center justify-center gap-2 text-muted-foreground">
            <Loader2 className="w-5 h-5 animate-spin text-primary" />
            <span>Loading interview rounds...</span>
          </div>
        ) : data.length === 0 ? (
          <div className="px-6 py-10 text-center">
            <p className="font-semibold text-foreground">No interview rounds yet</p>
            <p className="text-sm text-muted-foreground mt-1">Use Add Round to set up the first one.</p>
          </div>
        ) : (
          <>
            <ul aria-label="Interview rounds" className="lg:hidden divide-y divide-border/50">
              {data.map((item) => (
                <li key={item.id} className="p-4 space-y-2">
                  <div>
                    <p className="font-bold text-foreground">{item.step}</p>
                    <p className="text-xs text-muted-foreground">{item.round}</p>
                  </div>
                  {item.description && <p className="text-sm text-muted-foreground line-clamp-2">{item.description}</p>}
                  {rowButtons(item)}
                </li>
              ))}
            </ul>
            <table className="hidden lg:table w-full text-sm text-left">
              <thead className="text-xs text-muted-foreground bg-secondary/50 border-b border-border/50">
                <tr>
                  <th className="px-5 py-4 font-bold">Round Name</th>
                  <th className="px-5 py-4 font-bold">Stage</th>
                  <th className="px-5 py-4 font-bold">What It Checks</th>
                  <th className="px-5 py-4 font-bold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {data.map((item) => (
                  <tr key={item.id} className="hover:bg-primary/5 transition-colors">
                    <td className="px-5 py-4 font-bold text-foreground whitespace-nowrap">{item.step}</td>
                    <td className="px-5 py-4 text-muted-foreground whitespace-nowrap">{item.round}</td>
                    <td className="px-5 py-4 text-muted-foreground"><span className="line-clamp-2">{item.description}</span></td>
                    <td className="px-5 py-4">{rowButtons(item)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
      </div>

      <AnimatePresence>
        {modalMode && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[100]"
              onClick={() => setModalMode(null)}
            />
            <motion.div
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "tween", duration: 0.25 }}
              className="side-panel fixed right-0 top-0 bottom-0 w-full sm:w-[720px] bg-white shadow-2xl z-[101] border-l border-border/50 flex flex-col overflow-y-auto"
            >
              <div className="flex items-center justify-between p-6 border-b border-border/50 shrink-0">
                <h3 className="text-xl font-bold font-heading text-foreground">{modalMode === 'add' ? 'Add Interview Round' : 'Edit Interview Round'}</h3>
                <button type="button" aria-label="Close" onClick={() => setModalMode(null)} className="w-9 h-9 inline-flex items-center justify-center rounded-xl hover:bg-secondary text-muted-foreground transition-colors">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-8 overflow-y-auto flex-1 space-y-8 bg-secondary/5">
                <div className="relative">
                  <div className="absolute -top-2 left-3 bg-white px-1 text-[10px] font-bold text-muted-foreground z-10">Interview Round *</div>
                  <SearchableSelect
                    options={ROUND_OPTIONS}
                    value={selectedRound}
                    onChange={setSelectedRound}
                    placeholder="Interview Round *"
                    className="w-full h-11 bg-white"
                  />
                </div>

                <div className="space-y-4 mt-6">
                  <div className="flex items-center justify-between pb-3 border-b border-border/50">
                    <h4 className="text-sm font-bold text-foreground">Secondary Skills Evaluated</h4>
                    <button
                      onClick={handleAddSkill}
                      className="min-h-7 py-1 px-3 text-xs flex items-center gap-1.5 font-bold text-primary bg-primary/5 hover:bg-primary/10 rounded-lg transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" /> ADD NEW SKILL
                    </button>
                  </div>

                  <div className="space-y-3">
                    {skills.map((skillItem, index) => (
                      <div key={skillItem.id} className="flex items-center gap-3 p-2.5 bg-white border border-border/50 rounded-xl shadow-sm relative group hover:border-primary/30 transition-colors">
                        <div className="relative flex-1">
                          <div className="absolute -top-2 left-2.5 bg-white px-1 text-[10px] font-bold text-muted-foreground z-10">Skill {index + 1} *</div>
                          <SearchableSelect
                            options={skillOptions}
                            value={skillItem.skill}
                            onChange={(val) => {
                              setSkills(skills.map((s) => (s.id === skillItem.id ? { ...s, skill: val } : s)));
                            }}
                            placeholder="Select Skill..."
                            className="w-full h-10 bg-white"
                          />
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <label className="flex items-center gap-2 cursor-pointer group/cb w-fit">
                            <div className="relative flex items-center justify-center">
                              <input
                                type="checkbox"
                                checked={skillItem.needComments}
                                onChange={(e) => {
                                  setSkills(skills.map((s) => (s.id === skillItem.id ? { ...s, needComments: e.target.checked } : s)));
                                }}
                                className="peer sr-only"
                              />
                              <div className="w-4 h-4 border-2 border-border rounded text-primary flex items-center justify-center transition-colors peer-checked:bg-primary peer-checked:border-primary group-hover/cb:border-primary/50">
                                {skillItem.needComments && <CheckCircle2 className="w-3 h-3 text-white" />}
                              </div>
                            </div>
                            <span className="text-xs font-medium text-muted-foreground group-hover/cb:text-foreground transition-colors mr-2">Need Comments</span>
                          </label>
                        </div>
                        <div className="shrink-0 flex items-center justify-center border-l border-border/50 pl-3 py-0.5">
                          <button
                            onClick={() => handleRemoveSkill(skillItem.id)}
                            className="p-1.5 rounded-lg text-muted-foreground hover:bg-red-50 hover:text-red-500 transition-colors"
                            title="Remove Skill"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                    {skills.length === 0 && (
                      <div className="text-center p-8 border border-dashed border-border/80 rounded-xl bg-white text-muted-foreground text-sm">
                        No skills added yet. Click "Add New Skill" to evaluate specific skills in this round.
                      </div>
                    )}
                  </div>
                </div>
              </div>

              <div className="p-6 border-t border-border/50 flex justify-end gap-3 bg-white shrink-0 rounded-b-2xl">
                <button
                  onClick={() => setModalMode(null)}
                  className="min-h-9 py-1.5 px-4 text-sm rounded-xl font-bold bg-white text-muted-foreground border border-border/50 hover:bg-secondary hover:text-foreground transition-colors"
                >
                  CLOSE
                </button>
                <button
                  onClick={handleSave}
                  className="min-h-9 py-1.5 px-4 text-sm rounded-xl font-bold bg-primary text-white hover:bg-primary/90 transition-colors shadow-sm shadow-primary/20"
                >
                  SAVE
                </button>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      <AdminTaxonomyPanel
        open={aiOpen}
        onOpenChange={setAiOpen}
        title="Interview round suggestions"
        mode="interview_rounds"
        contextLabel="Technical and hiring manager rounds"
        existingItems={data.map((d) => d.step)}
        acceptLabel="Add Round"
        onAcceptItem={async (item) => {
          if (!supabase) return;
          const { error } = await supabase.from("interview_processes").insert({
            round_number: data.length + 1,
            round_name: item.title.slice(0, 120),
            round_type: item.subtitle.toLowerCase().includes("manager") || item.subtitle.toLowerCase().includes("hr") ? "Managerial" : "Technical",
            description: item.description,
          });
          if (error) return false;
          await loadProcesses();
        }}
      />
    </div>
  );
}
