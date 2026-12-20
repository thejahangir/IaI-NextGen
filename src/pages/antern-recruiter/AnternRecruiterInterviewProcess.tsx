import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "motion/react";
import { ChevronRight, Edit, X, Plus, Trash2, CheckCircle2, RefreshCw, Sparkles, AlertCircle } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { SearchableSelect } from "../../components/SearchableSelect";
import { supabase } from "../../../lib/supabase";
import { AdminBriefingCard, AdminTaxonomyPanel } from "../../components/SuperAdminAIComponents";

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

    if (modalMode === "edit" && editingId) {
      const { error } = await supabase
        .from("interview_processes")
        .update({ round_name: selectedRound, description: desc })
        .eq("id", editingId);
      if (error) { setBanner({ type: "error", text: error.message }); return; }
      setBanner({ type: "success", text: `Updated interview step "${selectedRound}".` });
    } else {
      const { error } = await supabase.from("interview_processes").insert({
        round_number: data.length + 1,
        round_name: selectedRound,
        round_type: selectedRound.toLowerCase().includes("hr") || selectedRound.toLowerCase().includes("manager") ? "Managerial" : "Technical",
        description: desc,
      });
      if (error) { setBanner({ type: "error", text: error.message }); return; }
      setBanner({ type: "success", text: `Added interview step "${selectedRound}".` });
    }
    await loadProcesses();
    setModalMode(null);
  };

  const handleDeleteProcess = async (id: string) => {
    const { error } = await supabase.from("interview_processes").delete().eq("id", id);
    if (error) { setBanner({ type: "error", text: error.message }); return; }
    setBanner({ type: "success", text: "Interview round deleted." });
    await loadProcesses();
  };

  const roundChoices = Array.from(new Set([...STANDARD_ROUNDS, ...data.map((d) => d.step)]))
    .filter(Boolean)
    .map((r) => ({ label: r, value: r }));

  return (
    <div className="space-y-6 relative">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <div className="flex items-center gap-2 text-sm text-muted-foreground mb-2">
            <button onClick={() => navigate("/dashboard/antern-recruiter/post-job")} className="hover:text-primary transition-colors">Post Job</button>
            <ChevronRight className="w-4 h-4" />
            <span className="text-foreground font-medium">Interview Process</span>
          </div>
          <h2 className="text-2xl font-bold font-heading text-foreground">Interview Process</h2>
        </div>
        <div className="flex items-center gap-3">
          <button onClick={() => setAiOpen(true)} className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-purple-50 text-purple-700 hover:bg-purple-100 border border-purple-200 text-sm font-bold transition-colors">
            <Sparkles className="w-4 h-4" />
            AI Suggest Rounds
          </button>
          <button onClick={() => void loadProcesses()} className="p-2.5 rounded-xl border border-border/50 bg-white text-muted-foreground hover:text-primary hover:bg-primary/5 transition-colors shadow-sm">
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          </button>
          <button 
            onClick={() => {
              setEditingId(null);
              setSelectedRound("Technical Interview 1");
              setSkills([]);
              setModalMode('add');
            }}
            className="flex items-center gap-2 px-4 py-2.5 bg-primary text-white text-sm font-bold rounded-xl hover:bg-primary/90 transition-colors shadow-sm shadow-primary/20"
          >
            <Plus className="w-4 h-4" />
            Add Interview Process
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

      <AdminBriefingCard
        title="AI Interview Loop & Rubric Brief"
        subtitle="Gemini assessment of interview round sequence, skill coverage, and turnaround balance"
        scope="antern_recruiter_interview_process"
        summaryData={{
          roundCount: data.length,
          rounds: data.map((d) => ({ round: d.round, step: d.step, description: d.description })),
        }}
      />

      {/* Grid */}
      <div className="bg-white border border-border/50 rounded-xl overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left whitespace-nowrap">
            <thead className="text-xs text-muted-foreground uppercase bg-secondary/50 border-b border-border/50">
              <tr>
                <th className="px-6 py-4 font-bold">Interview Step</th>
                <th className="px-6 py-4 font-bold">Round</th>
                <th className="px-6 py-4 font-bold text-center w-24">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/50">
              {data.map((item) => (
                <tr key={item.id} className="hover:bg-primary/5 transition-colors">
                  <td className="px-6 py-4">
                    <div className="font-bold text-foreground">{item.step}</div>
                    {item.description && <div className="text-xs text-muted-foreground mt-0.5">{item.description}</div>}
                  </td>
                  <td className="px-6 py-4 text-muted-foreground">{item.round}</td>
                  <td className="px-6 py-4 text-center">
                    <div className="flex items-center justify-center gap-1.5">
                      <button 
                        onClick={() => {
                          setEditingId(item.id);
                          setSelectedRound(item.step);
                          const parsed = item.description.replace(/^Evaluates:\s*/i, "").split(",").map((s) => s.trim()).filter(Boolean);
                          setSkills(parsed.map((raw, idx) => ({
                            id: idx + 1,
                            skill: raw.replace(/\s*\(comments\)\s*$/i, "").trim(),
                            needComments: /\(comments\)/i.test(raw),
                          })));
                          setModalMode('edit');
                        }}
                        className="p-1.5 rounded-lg text-primary hover:bg-primary/10 transition-colors inline-flex"
                        title="Edit"
                      >
                        <Edit className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => void handleDeleteProcess(item.id)}
                        className="p-1.5 rounded-lg text-red-500 hover:bg-red-50 transition-colors inline-flex"
                        title="Delete Round"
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
      </div>

      {/* Edit Modal */}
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
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-full max-w-3xl bg-white rounded-2xl shadow-2xl z-[101] border border-border/50 flex flex-col max-h-[90vh]"
            >
              <div className="flex items-center justify-between p-6 border-b border-border/50 shrink-0">
                <h3 className="text-xl font-bold font-heading text-foreground">{modalMode === 'add' ? 'Add Interview Round' : 'Edit Interview Round'}</h3>
                <button 
                  onClick={() => setModalMode(null)}
                  className="p-2 rounded-xl hover:bg-secondary text-muted-foreground transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-8 overflow-y-auto flex-1 space-y-8 bg-secondary/5">
                <div className="relative">
                  <div className="absolute -top-2 left-3 bg-white px-1 text-[10px] font-bold text-muted-foreground z-10">Interview Round *</div>
                  <SearchableSelect 
                    options={roundChoices} 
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
                      className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-primary bg-primary/5 hover:bg-primary/10 rounded-lg transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" /> ADD NEW SKILL
                    </button>
                  </div>
                  
                  <div className="space-y-3">
                    {skills.map((skillItem, index) => (
                      <div key={skillItem.id} className="flex items-center gap-3 p-2.5 bg-white border border-border/50 rounded-xl shadow-sm relative group hover:border-primary/30 transition-colors">
                        <div className="relative flex-1">
                          <div className="absolute -top-2 left-2.5 bg-white px-1 text-[10px] font-bold text-muted-foreground z-10">Secondary Skill {index + 1} *</div>
                          <SearchableSelect 
                            options={skillOptions} 
                            value={skillItem.skill} 
                            onChange={(val) => {
                              setSkills(skills.map(s => s.id === skillItem.id ? { ...s, skill: val } : s));
                            }} 
                            placeholder={`Select Skill...`} 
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
                                  setSkills(skills.map(s => s.id === skillItem.id ? { ...s, needComments: e.target.checked } : s));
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
                        No secondary skills added yet. Click "Add New Skill" to evaluate specific skills in this round.
                      </div>
                    )}
                  </div>
                </div>
              </div>

              <div className="p-6 border-t border-border/50 flex justify-end gap-3 bg-white shrink-0 rounded-b-2xl shadow-[0_-4px_10px_rgba(0,0,0,0.02)]">
                <button 
                  onClick={() => setModalMode(null)}
                  className="px-6 py-2 rounded-xl text-sm font-bold bg-white text-muted-foreground border border-border/50 hover:bg-secondary hover:text-foreground transition-colors"
                >
                  CLOSE
                </button>
                <button 
                  onClick={() => void handleSave()}
                  className="px-6 py-2 rounded-xl text-sm font-bold bg-primary text-white hover:bg-primary/90 transition-colors shadow-sm shadow-primary/20"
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
        title="AI Interview Process Suggestions"
        mode="interview_rounds"
        contextLabel="Full Stack & Cloud Technical Recruiting Pipeline"
        existingItems={data.map((d) => d.step)}
        acceptLabel="Add Round"
        onAcceptItem={async (item) => {
          const { error } = await supabase.from("interview_processes").insert({
            round_number: data.length + 1,
            round_name: item.title,
            round_type: item.subtitle || "Technical",
            description: item.description,
          });
          if (error) {
            setBanner({ type: "error", text: error.message });
            return;
          }
          await loadProcesses();
          setBanner({ type: "success", text: `Added round "${item.title}" to Supabase.` });
        }}
      />
    </div>
  );
}

