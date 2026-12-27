import { useState, useEffect, useMemo } from "react";
import { motion, AnimatePresence } from "motion/react";
import { Pencil, Save, Calendar as CalendarIcon, ChevronDown, ChevronLeft, ChevronRight, User, Code2, Clock, CalendarDays, Plus, X, CheckCircle, XCircle, LayoutGrid, List, Loader2, RotateCcw, AlertTriangle } from "lucide-react";
import { SearchableSelect } from "../../components/SearchableSelect";
import { supabase, unwrapRel, toLocalDateString } from "../../../lib/supabase";
import { AdminBriefingCard } from "../../components/SuperAdminAIComponents";
import { CoverageGapsCard } from "../../components/SuperAdminAITools";
import { HelperGroup } from "../../components/AccountManagerAITools";
import { ConfirmDeleteButton, useUndoDelete } from "../../components/UndoDelete";

type ScheduleItem = {
  id: string;
  shortId: string;
  interviewer: string;
  interviewerId: string;
  primarySkill: string;
  skillId: string;
  date: string;
  timeSlot: string;
  verified: boolean;
};

const TIME_SLOTS = [
  "09:00 AM - 09:30 AM",
  "09:30 AM - 10:00 AM",
  "10:00 AM - 10:30 AM",
  "10:30 AM - 11:00 AM",
  "11:00 AM - 11:30 AM",
  "11:30 AM - 12:00 PM",
  "12:00 PM - 12:30 PM",
  "12:30 PM - 01:00 PM",
  "02:00 PM - 02:30 PM",
  "02:30 PM - 03:00 PM",
  "03:00 PM - 03:30 PM",
  "03:30 PM - 04:00 PM",
];

const EMPTY_FORM = { primarySkill: "", interviewer: "", date: "", timeSlot: "" };

function formatTimeRange(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "10:00 AM - 10:30 AM";
  const end = new Date(d.getTime() + 30 * 60000);
  const fmt = (dt: Date) =>
    dt.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  return `${fmt(d)} - ${fmt(end)}`;
}

/** Minutes from midnight of the start time, so free times sort in day order. */
function startMinutes(slot: string): number {
  const m = /(\d{1,2}):(\d{2})\s*(AM|PM)?/i.exec(slot);
  if (!m) return 24 * 60;
  let h = Number(m[1]) % 12;
  if (m[3]?.toUpperCase() === "PM") h += 12;
  else if (!m[3]) h = Number(m[1]);
  return h * 60 + Number(m[2]);
}

function startOfDay(d: Date): Date {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  return x;
}

const niceDate = (iso: string) =>
  new Date(`${iso}T00:00:00`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });

export default function SuperAdminInterviewerSchedules() {
  const [data, setData] = useState<ScheduleItem[]>([]);
  const [skills, setSkills] = useState<string[]>([]);
  const [interviewersBySkill, setInterviewersBySkill] = useState<Record<string, { id: string; name: string }[]>>({});
  const [unassignedCount, setUnassignedCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [viewMode, setViewMode] = useState<"week" | "list">("week");
  const [weekStart, setWeekStart] = useState(() => startOfDay(new Date()));
  const [skillFilter, setSkillFilter] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [undoError, setUndoError] = useState("");
  const { remove, isHidden, toast } = useUndoDelete(setUndoError);

  // Form State
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formErrors, setFormErrors] = useState(EMPTY_FORM);

  // Dynamic interviewers based on selected skill
  const [availableInterviewers, setAvailableInterviewers] = useState<string[]>([]);

  const loadSchedules = async () => {
    if (!supabase) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const [availRes, skillRes, intvRes, unassignedRes] = await Promise.all([
      supabase
        .from("interviewer_availability")
        .select(`
          id,
          available_date,
          time_slot,
          interviewer_id,
          interviewer:interviewers(id, full_name, is_verified, skill:skills(id, name))
        `)
        .order("available_date", { ascending: true }),
      supabase.from("skills").select("id, name").order("name"),
      supabase
        .from("interviewers")
        .select("id, full_name, skill:skills(name)")
        .order("full_name"),
      supabase
        .from("interviews")
        .select("id", { count: "exact", head: true })
        .is("interviewer_id", null)
        .eq("status", "scheduled"),
    ]);

    setUnassignedCount(unassignedRes.count ?? 0);

    if (!skillRes.error && skillRes.data) {
      setSkills(skillRes.data.map((s) => s.name));
    }

    if (!intvRes.error && intvRes.data) {
      const grouped: Record<string, { id: string; name: string }[]> = {};
      for (const row of intvRes.data as any[]) {
        const skl = unwrapRel<any>(row.skill);
        const sName = skl?.name ?? "General";
        if (!grouped[sName]) grouped[sName] = [];
        grouped[sName].push({ id: row.id, name: row.full_name });
      }
      setInterviewersBySkill(grouped);
    }

    if (!availRes.error && availRes.data) {
      const mapped: ScheduleItem[] = availRes.data.map((row: any) => {
        const intv = unwrapRel<any>(row.interviewer);
        const skl = unwrapRel<any>(intv?.skill);
        return {
          id: row.id,
          shortId: `SCH-${String(row.id).slice(0, 6).toUpperCase()}`,
          interviewer: intv?.full_name ?? "Interviewer",
          interviewerId: row.interviewer_id ?? intv?.id ?? "",
          primarySkill: skl?.name ?? "General",
          skillId: skl?.id ?? "",
          date: String(row.available_date ?? "").slice(0, 10),
          timeSlot: row.time_slot || formatTimeRange(row.available_date),
          verified: Boolean(intv?.is_verified ?? true),
        };
      });
      setData(mapped);
    }
    setLoading(false);
  };

  useEffect(() => {
    loadSchedules();
  }, []);

  useEffect(() => {
    if (form.primarySkill && interviewersBySkill[form.primarySkill]) {
      const names = interviewersBySkill[form.primarySkill].map((i) => i.name);
      setAvailableInterviewers(names);
      if (!names.includes(form.interviewer)) {
        setForm((prev) => ({ ...prev, interviewer: "" }));
      }
    } else {
      setAvailableInterviewers([]);
      setForm((prev) => ({ ...prev, interviewer: "" }));
    }
  }, [form.primarySkill, interviewersBySkill]);

  const handleSave = async () => {
    let isValid = true;
    const errors = { ...EMPTY_FORM };

    if (!form.primarySkill) { errors.primarySkill = "Required"; isValid = false; }
    if (!form.interviewer) { errors.interviewer = "Required"; isValid = false; }
    if (!form.date) { errors.date = "Required"; isValid = false; }
    if (!form.timeSlot) { errors.timeSlot = "Required"; isValid = false; }

    setFormErrors(errors);
    if (!isValid) return;

    const matchedIntv = interviewersBySkill[form.primarySkill]?.find((i) => i.name === form.interviewer);

    if (supabase) {
      setSaving(true);
      setSaveError("");
      const { error } = editingId
        ? await supabase
            .from("interviewer_availability")
            .update({
              interviewer_id: matchedIntv?.id ?? undefined,
              available_date: form.date,
              time_slot: form.timeSlot,
            })
            .eq("id", editingId)
        : await supabase.from("interviewer_availability").insert({
            interviewer_id: matchedIntv?.id ?? null,
            available_date: form.date,
            time_slot: form.timeSlot,
            notes: `Added by SuperAdmin (${form.primarySkill})`,
          });
      setSaving(false);
      if (error) {
        setSaveError("The free time could not be saved. Please try again.");
        return;
      }
      await loadSchedules();
    }

    setIsModalOpen(false);
    handleReset();
  };

  const handleReset = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setFormErrors(EMPTY_FORM);
    setSaveError("");
  };

  const openAdd = (date = "") => {
    handleReset();
    setForm({ ...EMPTY_FORM, date, primarySkill: skillFilter });
    setIsModalOpen(true);
  };

  const handleEdit = (item: ScheduleItem) => {
    setEditingId(item.id);
    setForm({
      primarySkill: item.primarySkill,
      interviewer: item.interviewer,
      date: item.date,
      timeSlot: item.timeSlot,
    });
    setFormErrors(EMPTY_FORM);
    setSaveError("");
    setIsModalOpen(true);
  };

  // Delete at once, with a few seconds to undo.
  const deleteRow = (item: ScheduleItem) =>
    remove(item.id, `${item.interviewer}'s free time`, async () => {
      if (!supabase) return false;
      const { error } = await supabase.from("interviewer_availability").delete().eq("id", item.id);
      if (error) return false;
      await loadSchedules();
      return true;
    });

  const handleCloseModal = () => {
    setIsModalOpen(false);
    handleReset();
  };

  const visible = useMemo(
    () =>
      data
        .filter((d) => !isHidden(d.id) && (!skillFilter || d.primarySkill === skillFilter))
        .sort((a, b) => a.date.localeCompare(b.date) || startMinutes(a.timeSlot) - startMinutes(b.timeSlot)),
    [data, skillFilter, isHidden],
  );

  const todayStr = toLocalDateString(new Date());
  const weekDays = Array.from({ length: 7 }, (_, n) => {
    const d = new Date(weekStart);
    d.setDate(d.getDate() + n);
    return toLocalDateString(d);
  });
  const weekItems = visible.filter((d) => d.date >= weekDays[0] && d.date <= weekDays[6]);
  const weekPeople = new Set(weekItems.map((d) => d.interviewerId || d.interviewer)).size;
  const isThisWeek = weekDays[0] === todayStr;
  const moveWeek = (n: number) =>
    setWeekStart((w) => {
      const d = new Date(w);
      d.setDate(d.getDate() + n * 7);
      return d;
    });
  const weekLabel = `${new Date(`${weekDays[0]}T00:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" })} – ${new Date(`${weekDays[6]}T00:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}`;

  const verifiedIcon = (item: ScheduleItem, size = "w-3.5 h-3.5") =>
    item.verified ? (
      <CheckCircle className={`${size} text-blue-500 shrink-0`} aria-label="Approved interviewer" />
    ) : (
      <XCircle className={`${size} text-red-500 shrink-0`} aria-label="Not approved yet" />
    );

  const rowButtons = (item: ScheduleItem) => (
    <div className="flex items-center justify-end gap-2">
      <button
        type="button"
        onClick={() => handleEdit(item)}
        className="w-9 h-9 inline-flex items-center justify-center rounded-xl bg-primary/10 text-primary hover:bg-primary hover:text-white transition-colors"
        title="Edit Free Time"
        aria-label={`Edit ${item.interviewer}'s free time`}
      >
        <Pencil className="w-4 h-4" />
      </button>
      <ConfirmDeleteButton small label={`${item.interviewer}'s free time`} onConfirm={() => deleteRow(item)} />
    </div>
  );

  const fieldError = (msg: string) =>
    msg ? <span className="text-[11px] text-destructive font-medium">{msg}</span> : null;

  return (
    <div className="space-y-6 relative w-full">
      {/* Header */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold font-heading text-foreground">Interviewer Schedules</h1>
          <p className="text-muted-foreground mt-1">See when each interviewer is free, and add or change free times.</p>
        </div>
        <button
          type="button"
          onClick={() => openAdd()}
          className="min-h-9 py-1.5 px-4 text-sm flex items-center justify-center gap-2 bg-primary text-white font-bold rounded-xl shadow-sm hover:bg-primary/90 transition-colors shrink-0 w-full sm:w-auto"
        >
          <Plus className="w-4 h-4" />
          Add Free Time
        </button>
      </div>

      <HelperGroup>
        <AdminBriefingCard
          title="Summary of interviewer free times"
          subtitle="Compare interviewers' free times with interview requests that have no interviewer yet."
          scope="Interviewer Availability & Coverage"
          summaryData={{
            activeAvailabilitySlots: data.length,
            unassignedScheduledInterviews: unassignedCount,
            coveredSkills: [...new Set(data.map((d) => d.primarySkill))],
            allSkillsCatalog: skills,
          }}
          buttonLabel="Find Gaps"
        />
        <CoverageGapsCard />
      </HelperGroup>

      {undoError && (
        <div role="alert" className="flex items-center gap-2 p-3 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          {undoError}
        </div>
      )}

      {/* Toolbar */}
      <div className="bg-white p-4 rounded-2xl shadow-sm border border-border/50 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-col sm:flex-row sm:items-center gap-3">
          <div className="flex bg-secondary/50 p-1 rounded-xl w-full sm:w-auto" role="tablist" aria-label="View">
            {[
              { key: "week" as const, label: "Week", icon: LayoutGrid },
              { key: "list" as const, label: "List", icon: List },
            ].map((v) => (
              <button
                key={v.key}
                type="button"
                role="tab"
                aria-selected={viewMode === v.key}
                onClick={() => setViewMode(v.key)}
                className={`min-h-9 py-1.5 px-4 text-sm flex-1 sm:flex-none flex items-center justify-center gap-2 rounded-lg font-bold transition-colors ${
                  viewMode === v.key ? "bg-white text-primary shadow-sm" : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <v.icon className="w-4 h-4" />
                {v.label}
              </button>
            ))}
          </div>
          <div className="w-full sm:w-60">
            <SearchableSelect
              options={[{ label: "All Skills", value: "" }, ...skills.map((s) => ({ label: s, value: s }))]}
              value={skillFilter}
              onChange={setSkillFilter}
              placeholder="All Skills"
              className="w-full"
            />
          </div>
          {skillFilter && (
            <button
              type="button"
              onClick={() => setSkillFilter("")}
              className="min-h-9 py-1.5 px-4 text-sm inline-flex items-center justify-center gap-2 rounded-xl bg-white border border-border text-foreground font-semibold hover:bg-secondary/60"
            >
              <RotateCcw className="w-4 h-4" />
              Clear Filters
            </button>
          )}
        </div>
        {viewMode === "week" && (
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => moveWeek(-1)}
              className="w-9 h-9 inline-flex items-center justify-center rounded-xl bg-white border border-border text-foreground hover:bg-secondary/60"
              aria-label="Previous Week"
              title="Previous Week"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setWeekStart(startOfDay(new Date()))}
              disabled={isThisWeek}
              className="min-h-9 py-1.5 px-4 text-sm rounded-xl bg-white border border-border text-foreground font-semibold hover:bg-secondary/60 disabled:opacity-50"
            >
              From Today
            </button>
            <button
              type="button"
              onClick={() => moveWeek(1)}
              className="w-9 h-9 inline-flex items-center justify-center rounded-xl bg-white border border-border text-foreground hover:bg-secondary/60"
              aria-label="Next Week"
              title="Next Week"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            <span className="text-sm font-semibold text-foreground ml-1">{weekLabel}</span>
          </div>
        )}
      </div>

      {loading ? (
        <div className="p-20 flex flex-col items-center justify-center text-center bg-white rounded-2xl border border-border/50 gap-3">
          <Loader2 className="w-7 h-7 animate-spin text-primary" />
          <p className="text-sm text-muted-foreground font-medium">Loading interviewer schedules...</p>
        </div>
      ) : viewMode === "week" ? (
        <div className="space-y-3">
          <p className="text-sm text-muted-foreground" aria-live="polite">
            {weekItems.length === 0
              ? "No free times in these 7 days."
              : `${weekItems.length} free ${weekItems.length === 1 ? "time" : "times"} from ${weekPeople} ${weekPeople === 1 ? "interviewer" : "interviewers"} in these 7 days.`}
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7 gap-3">
            {weekDays.map((day) => {
              const items = weekItems.filter((d) => d.date === day);
              const isToday = day === todayStr;
              const isPast = day < todayStr;
              return (
                <section
                  key={day}
                  aria-label={niceDate(day)}
                  className={`bg-white rounded-2xl border shadow-sm flex flex-col min-h-[9rem] ${isToday ? "border-primary ring-2 ring-primary/15" : "border-border/50"} ${isPast ? "opacity-70" : ""}`}
                >
                  <div className="px-3 py-2 border-b border-border/50">
                    <p className={`text-sm font-bold whitespace-nowrap ${isToday ? "text-primary" : "text-foreground"}`}>{niceDate(day)}</p>
                    <div className="flex items-center justify-between gap-2 min-h-7">
                    <p className="text-xs text-muted-foreground">{isToday ? `Today • ${items.length} free` : `${items.length} free`}</p>
                    {!isPast && (
                      <button
                        type="button"
                        onClick={() => openAdd(day)}
                        className="w-7 h-7 inline-flex items-center justify-center rounded-lg text-muted-foreground hover:bg-primary/10 hover:text-primary"
                        aria-label={`Add Free Time on ${niceDate(day)}`}
                        title="Add Free Time"
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                    )}
                    </div>
                  </div>
                  <ul className="p-2 space-y-1.5 flex-1">
                    {items.length === 0 ? (
                      <li className="text-xs text-muted-foreground px-1 py-2">Nobody free</li>
                    ) : (
                      items.map((item) => (
                        <li key={item.id}>
                          <button
                            type="button"
                            onClick={() => handleEdit(item)}
                            className="w-full text-left rounded-xl border border-border/50 bg-secondary/20 hover:border-primary/40 hover:bg-primary/5 px-2.5 py-2 transition-colors"
                            aria-label={`${item.interviewer}, ${item.timeSlot}. Edit`}
                          >
                            <span className="flex items-center gap-1 text-xs font-bold text-foreground">
                              <Clock className="w-3 h-3 text-primary shrink-0" />
                              {item.timeSlot.split(" - ")[0]}
                            </span>
                            <span className="flex items-center gap-1 text-xs text-foreground mt-0.5 min-w-0">
                              <span className="truncate">{item.interviewer}</span>
                              {verifiedIcon(item, "w-3 h-3")}
                            </span>
                            <span className="block text-[11px] text-muted-foreground truncate">{item.primarySkill}</span>
                          </button>
                        </li>
                      ))
                    )}
                  </ul>
                </section>
              );
            })}
          </div>
        </div>
      ) : visible.length === 0 ? (
        <div className="p-16 flex flex-col items-center justify-center text-center bg-white rounded-2xl border border-border/50">
          <div className="w-16 h-16 bg-secondary rounded-full flex items-center justify-center mb-4">
            <CalendarIcon className="w-8 h-8 text-muted-foreground" />
          </div>
          <h3 className="text-lg font-bold text-foreground mb-2">No free times yet</h3>
          <p className="text-muted-foreground max-w-sm">
            {skillFilter ? "No free times for this skill. Try another skill." : "Add a free time to get started."}
          </p>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-border/50 shadow-sm">
          <ul aria-label="Free times" className="lg:hidden divide-y divide-border/50">
            {visible.map((item) => (
              <li key={item.id} className="p-4 flex items-start justify-between gap-3">
                <div className="min-w-0 space-y-1">
                  <p className="font-bold text-foreground flex items-center gap-1.5">
                    <span className="truncate">{item.interviewer}</span>
                    {verifiedIcon(item)}
                  </p>
                  <p className="text-xs text-muted-foreground">{item.primarySkill}</p>
                  <p className="text-xs text-foreground flex items-center gap-1.5">
                    <CalendarDays className="w-3.5 h-3.5 text-muted-foreground" />
                    {niceDate(item.date)} • {item.timeSlot}
                  </p>
                </div>
                {rowButtons(item)}
              </li>
            ))}
          </ul>
          <table className="hidden lg:table w-full text-sm text-left">
            <thead className="text-xs text-muted-foreground bg-secondary/50 border-b border-border/50">
              <tr>
                <th className="px-6 py-4 font-bold">Interviewer</th>
                <th className="px-6 py-4 font-bold">Primary Skill</th>
                <th className="px-6 py-4 font-bold">Date</th>
                <th className="px-6 py-4 font-bold">Time</th>
                <th className="px-6 py-4 font-bold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/50">
              {visible.map((item) => (
                <tr key={item.id} className="hover:bg-secondary/20 transition-colors">
                  <td className="px-6 py-4">
                    <span className="flex items-center gap-1.5 font-bold text-foreground">
                      {item.interviewer}
                      {verifiedIcon(item)}
                    </span>
                  </td>
                  <td className="px-6 py-4 text-foreground">{item.primarySkill}</td>
                  <td className="px-6 py-4 text-foreground">
                    {niceDate(item.date)}
                    {item.date === todayStr && <span className="ml-2 text-xs font-bold text-primary">Today</span>}
                  </td>
                  <td className="px-6 py-4 text-foreground">{item.timeSlot}</td>
                  <td className="px-6 py-4">{rowButtons(item)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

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
              aria-label={editingId ? "Edit Free Time" : "Add Free Time"}
              className="side-panel fixed right-0 top-0 bottom-0 w-full sm:w-[480px] bg-white shadow-2xl z-[101] border-l border-border/50 flex flex-col overflow-y-auto"
            >
              <div className="flex items-center justify-between p-6 border-b border-border/50">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-brand/10 rounded-lg">
                    {editingId ? <Pencil className="w-5 h-5 text-brand-strong" /> : <CalendarIcon className="w-5 h-5 text-brand-strong" />}
                  </div>
                  <h3 className="text-xl font-bold font-heading text-foreground">{editingId ? "Edit Free Time" : "Add Free Time"}</h3>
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
                      <span className="flex items-center gap-2 text-xs font-bold text-muted-foreground">
                        <Code2 className="w-4 h-4" /> Primary Skill
                      </span>
                      {fieldError(formErrors.primarySkill)}
                    </div>
                    <div className={`rounded-xl ${formErrors.primarySkill ? "ring-2 ring-destructive/20 border border-destructive/50" : ""}`}>
                      <SearchableSelect
                        options={skills.map((skill) => ({ label: skill, value: skill }))}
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

                  <div className="space-y-2">
                    <div className="flex justify-between items-center">
                      <span className="flex items-center gap-2 text-xs font-bold text-muted-foreground">
                        <User className="w-4 h-4" /> Interviewer
                      </span>
                      {fieldError(formErrors.interviewer)}
                    </div>
                    <div className={`rounded-xl ${formErrors.interviewer ? "ring-2 ring-destructive/20 border border-destructive/50" : ""}`}>
                      <SearchableSelect
                        options={availableInterviewers.map((name) => ({ label: name, value: name }))}
                        value={form.interviewer}
                        onChange={(val) => {
                          setForm({ ...form, interviewer: val });
                          if (formErrors.interviewer) setFormErrors({ ...formErrors, interviewer: "" });
                        }}
                        placeholder={form.primarySkill ? "Select Interviewer" : "Select Skill First"}
                        className={`w-full ${!form.primarySkill ? "opacity-50" : ""}`}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                    <div className="space-y-2">
                      <div className="flex justify-between items-center">
                        <label htmlFor="sch-date" className="flex items-center gap-2 text-xs font-bold text-muted-foreground">
                          <CalendarDays className="w-4 h-4" /> Date
                        </label>
                        {fieldError(formErrors.date)}
                      </div>
                      <input
                        id="sch-date"
                        type="date"
                        value={form.date}
                        min={editingId ? undefined : todayStr}
                        onChange={(e) => {
                          setForm({ ...form, date: e.target.value });
                          if (formErrors.date) setFormErrors({ ...formErrors, date: "" });
                        }}
                        className={`w-full h-11 px-4 bg-secondary/30 border rounded-xl text-sm font-medium focus:outline-none focus:ring-2 ${
                          formErrors.date ? "border-destructive/50 focus:ring-destructive/20" : "border-border/60 focus:ring-primary/20 focus:border-primary"
                        }`}
                      />
                    </div>

                    <div className="space-y-2">
                      <div className="flex justify-between items-center">
                        <label htmlFor="sch-time" className="flex items-center gap-2 text-xs font-bold text-muted-foreground">
                          <Clock className="w-4 h-4" /> Time
                        </label>
                        {fieldError(formErrors.timeSlot)}
                      </div>
                      <div className="relative">
                        <select
                          id="sch-time"
                          value={form.timeSlot}
                          onChange={(e) => {
                            setForm({ ...form, timeSlot: e.target.value });
                            if (formErrors.timeSlot) setFormErrors({ ...formErrors, timeSlot: "" });
                          }}
                          className={`w-full h-11 pl-4 pr-10 bg-secondary/30 border rounded-xl text-sm font-medium focus:outline-none focus:ring-2 appearance-none cursor-pointer ${
                            formErrors.timeSlot ? "border-destructive/50 focus:ring-destructive/20" : "border-border/60 focus:ring-primary/20 focus:border-primary"
                          }`}
                        >
                          <option value="" disabled>Select Time</option>
                          {[...new Set([...(form.timeSlot && !TIME_SLOTS.includes(form.timeSlot) ? [form.timeSlot] : []), ...TIME_SLOTS])].map((slot) => (
                            <option key={slot} value={slot}>{slot}</option>
                          ))}
                        </select>
                        <ChevronDown className="absolute right-4 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
                      </div>
                    </div>
                  </div>

                  {saveError && (
                    <div role="alert" className="flex items-center gap-2 p-3 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                      {saveError}
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-between gap-3 p-6 border-t border-border/50 bg-white">
                  <div>
                    {editingId && (
                      <ConfirmDeleteButton
                        small
                        label={`${form.interviewer || "this"} free time`}
                        onConfirm={() => {
                          const item = data.find((d) => d.id === editingId);
                          handleCloseModal();
                          if (item) deleteRow(item);
                        }}
                      />
                    )}
                  </div>
                  <div className="flex items-center gap-3">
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
                      {editingId ? "Save Changes" : "Save Free Time"}
                    </button>
                  </div>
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
