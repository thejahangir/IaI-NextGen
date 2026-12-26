import { useState, useEffect, useMemo, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import {
  Briefcase,
  CalendarClock,
  UserCheck,
  MessageSquare,
  ArrowUpRight,
  ArrowDownRight,
  Clock,
  Calendar,
  X,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
  Check,
} from "lucide-react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import { motion, AnimatePresence } from "motion/react";
import { SearchableSelect } from "../../components/SearchableSelect";
import { supabase, toLocalDateString, formatRelativeTime } from "../../../lib/supabase";
import { useAuth } from "../../lib/auth";
import {
  fetchPostingsWithMetrics,
  resolveVendorRecruiterContext,
  type VendorRecruiterContext,
} from "../../lib/portalData";
import { AdminBriefingCard } from "../../components/SuperAdminAIComponents";
import { useNameCleaner } from "../../components/AgencyAITools";

export default function VendorRecruiterDashboard() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const withoutPeople = useNameCleaner();

  const [recruiterCtx, setRecruiterCtx] = useState<VendorRecruiterContext | null>(null);
  const [windowDays, setWindowDays] = useState<"7" | "30">("7");
  const [isLoading, setIsLoading] = useState(true);
  const [isSavingTask, setIsSavingTask] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [feedbackMsg, setFeedbackMsg] = useState("");

  // Task Modal
  const [isTaskModalOpen, setIsTaskModalOpen] = useState(false);
  const [taskType, setTaskType] = useState("Follow up");
  const [taskTarget, setTaskTarget] = useState("");
  const [taskCandidateId, setTaskCandidateId] = useState("");
  const [taskDue, setTaskDue] = useState("");
  const [priorityColor, setPriorityColor] = useState("blue");
  const [taskError, setTaskError] = useState("");
  const [showTaskConfirm, setShowTaskConfirm] = useState(false);
  const [showAllTasks, setShowAllTasks] = useState(false);

  const [postings, setPostings] = useState<any[]>([]);
  const [applications, setApplications] = useState<any[]>([]);
  const [interviews, setInterviews] = useState<any[]>([]);
  const [candidates, setCandidates] = useState<any[]>([]);
  const [followUps, setFollowUps] = useState<any[]>([]);

  const loadDashboard = useCallback(async () => {
    if (!supabase) {
      setErrorMsg("Cannot connect to the database right now. Please try again later.");
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    setErrorMsg("");
    try {
      const ctx = await resolveVendorRecruiterContext(user?.id, user?.email);
      setRecruiterCtx(ctx);

      const [postRows, appRes, intRes, candRes, fuRes] = await Promise.all([
        fetchPostingsWithMetrics(),
        supabase.from("applications").select("id, job_id, candidate_email, status, applied_at"),
        supabase.from("interviews").select("id, candidate_id, status, scheduled_at, rating, created_at"),
        supabase.from("candidates").select("id, full_name, email, status, job_code, vendor_id, recruiter_name, created_at"),
        supabase
          .from("follow_ups")
          .select("id, entity_type, entity_id, title, notes, due_date, status, created_at")
          .order("due_date", { ascending: true })
          .limit(20),
      ]);

      const firstErr = appRes.error || intRes.error || candRes.error || fuRes.error;
      if (firstErr) setErrorMsg(firstErr.message);

      setPostings(postRows);
      setApplications(appRes.data ?? []);
      setInterviews(intRes.data ?? []);
      setCandidates(candRes.data ?? []);
      setFollowUps(fuRes.data ?? []);
    } catch (err: any) {
      setErrorMsg(err?.message || "Failed to load recruiter dashboard.");
    } finally {
      setIsLoading(false);
    }
  }, [user?.id, user?.email]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const { metrics, chartData, upcomingTasks, scopedInfo } = useMemo(() => {
    const daysNum = windowDays === "30" ? 30 : 7;
    const now = Date.now();
    const cutoff = now - daysNum * 86400000;
    const prevCutoff = cutoff - daysNum * 86400000;
    const todayStr = toLocalDateString(new Date());

    const inCurr = (iso?: string | null) => {
      if (!iso) return false;
      const t = new Date(iso).getTime();
      return t >= cutoff && t <= now;
    };
    const inPrev = (iso?: string | null) => {
      if (!iso) return false;
      const t = new Date(iso).getTime();
      return t >= prevCutoff && t < cutoff;
    };
    const pctDelta = (curr: number, prev: number) => {
      if (prev === 0) return { label: curr > 0 ? `+${curr} new` : "0%", positive: true };
      const diff = Math.round(((curr - prev) / prev) * 100);
      return { label: `${diff >= 0 ? "+" : ""}${diff}%`, positive: diff >= 0 };
    };

    const assignedPost = recruiterCtx?.assignedJobId
      ? postings.filter((p) => p.id === recruiterCtx.assignedJobId)
      : [];
    const activeJobs = postings.filter((p) => p.status === "Open");

    const recruiterCands = candidates.filter(
      (c) =>
        (recruiterCtx?.recruiterName &&
          (c.recruiter_name || "").toLowerCase() === recruiterCtx.recruiterName.toLowerCase()) ||
        (recruiterCtx?.vendorId && c.vendor_id === recruiterCtx.vendorId) ||
        (recruiterCtx?.assignedJobCode && c.job_code === recruiterCtx.assignedJobCode)
    );
    const candPool = recruiterCands.length > 0 ? recruiterCands : candidates;
    const candIds = new Set(candPool.map((c) => c.id));
    const intPool =
      recruiterCands.length > 0
        ? interviews.filter((i) => i.candidate_id && candIds.has(i.candidate_id))
        : interviews;

    const todaysInterviews = intPool.filter((i) => (i.scheduled_at || "").slice(0, 10) === todayStr).length;
    const inReview = candPool.filter((c) => c.status === "active" || c.status === "in_process").length;
    const feedbackPending = intPool.filter((i) => i.status === "completed" && i.rating == null).length;

    const inReviewDelta = pctDelta(
      candPool.filter((c) => inCurr(c.created_at) && (c.status === "active" || c.status === "in_process")).length,
      candPool.filter((c) => inPrev(c.created_at) && (c.status === "active" || c.status === "in_process")).length
    );

    const candByJobCode = new Map<string, string[]>();
    candidates.forEach((c) => {
      if (c.job_code) {
        const list = candByJobCode.get(c.job_code) ?? [];
        list.push(c.id);
        candByJobCode.set(c.job_code, list);
      }
    });

    const windowedInts = intPool.filter((i) => inCurr(i.scheduled_at || i.created_at));
    const windowedApps = applications.filter((a) => inCurr(a.applied_at));

    const perJob = activeJobs.slice(0, 6).map((j) => {
      const appCount = windowedApps.filter((a) => a.job_id === j.id).length;
      const candIdsForJob = new Set(candByJobCode.get(j.jobCode) ?? []);
      const candCount = candidates.filter((c) => c.job_code === j.jobCode && inCurr(c.created_at)).length;
      const intCount = windowedInts.filter((i) => i.candidate_id && candIdsForJob.has(i.candidate_id)).length;
      return {
        name: j.title.length > 14 ? `${j.title.slice(0, 14)}…` : j.title,
        submissions: appCount > 0 ? appCount : candCount > 0 ? candCount : j.metrics?.applied ?? 0,
        interviews: intCount,
      };
    });

    const mappedTasks = followUps.map((f: any) => {
      const notesStr = String(f.notes || "");
      const color = notesStr.includes("[amber]")
        ? "amber"
        : notesStr.includes("[purple]")
        ? "purple"
        : "blue";
      const typeLabel =
        f.entity_type === "escalation"
          ? "Feedback Needed"
          : notesStr.toLowerCase().includes("interview")
          ? "Interview"
          : "Follow up";
      return {
        id: f.id,
        type: typeLabel,
        target: f.title,
        time: f.due_date || formatRelativeTime(f.created_at),
        statusColor: color,
        done: f.status === "completed",
      };
    });

    return {
      scopedInfo: {
        assignedJobCode: recruiterCtx?.assignedJobCode || "",
        assignedJobTitle: recruiterCtx?.assignedJobTitle || "",
        isScoped: recruiterCands.length > 0 || assignedPost.length > 0,
        openCount: activeJobs.length,
        inReview,
        todaysInterviews,
        feedbackPending,
      },
      upcomingTasks: mappedTasks,
      chartData: perJob,
      metrics: [
        {
          title: assignedPost.length > 0 ? "Assigned / Active Postings" : "Active Postings",
          value: (assignedPost.length > 0 ? assignedPost.length : activeJobs.length).toString(),
          icon: Briefcase,
          trend: assignedPost.length > 0 ? `${activeJobs.length} open total` : "Live",
          positive: true,
          href: "/dashboard/vendor-recruiter/postings",
        },
        {
          title: "Interviews Today",
          value: todaysInterviews.toString(),
          icon: CalendarClock,
          trend: todaysInterviews > 0 ? "Scheduled" : "Clear",
          positive: true,
          href: "/dashboard/vendor-recruiter/profiles",
        },
        {
          title: "Profiles in Review",
          value: inReview.toString(),
          icon: UserCheck,
          trend: inReviewDelta.label,
          positive: inReviewDelta.positive,
          href: "/dashboard/vendor-recruiter/profiles",
        },
        {
          title: "Feedback Pending",
          value: feedbackPending.toString(),
          icon: MessageSquare,
          trend: feedbackPending > 0 ? "Needs follow-up" : "On track",
          positive: feedbackPending === 0,
          href: "/dashboard/vendor-recruiter/profiles",
        },
      ],
    };
  }, [postings, applications, interviews, candidates, followUps, windowDays, recruiterCtx]);

  const handleToggleTaskDone = async (taskId: string, currentlyDone: boolean) => {
    if (!supabase) return;
    const nextStatus = currentlyDone ? "pending" : "completed";
    setFollowUps((prev) => prev.map((f) => (f.id === taskId ? { ...f, status: nextStatus } : f)));
    const { error } = await supabase.from("follow_ups").update({ status: nextStatus }).eq("id", taskId);
    if (error) await loadDashboard();
  };

  const handleConfirmTask = async () => {
    if (!supabase || !taskTarget.trim()) return;
    setIsSavingTask(true);
    setErrorMsg("");
    try {
      const fallbackEntityId = taskCandidateId || candidates[0]?.id || null;
      const entityType = taskType === "Feedback Needed" ? "escalation" : "candidate";
      const priorityTag = `[${priorityColor || "blue"}]`;
      const payload: Record<string, any> = {
        entity_type: entityType,
        title: taskTarget.trim(),
        notes: `${priorityTag} ${taskType || "Follow up"}`.trim(),
        due_date: taskDue ? taskDue.slice(0, 10) : toLocalDateString(new Date()),
        status: "pending",
      };
      if (fallbackEntityId) {
        payload.entity_id = fallbackEntityId;
      }

      const { error } = await supabase.from("follow_ups").insert(payload);
      if (error) return;
      setFeedbackMsg(`Added "${taskTarget.trim()}" to today's agenda.`);
      setTaskTarget("");
      setTaskDue("");
      setTaskCandidateId("");
      setShowTaskConfirm(false);
      await loadDashboard();
    } finally {
      setIsSavingTask(false);
    }
  };

  const visibleTasks = showAllTasks ? upcomingTasks : upcomingTasks.slice(0, 5);

  return (
    <div className="space-y-6 pb-8">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h2 className="text-3xl font-bold font-heading text-slate-800 tracking-tight">
              Recruiter Workspace
            </h2>
            {recruiterCtx?.assignedJobCode && (
              <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-primary/10 text-primary border border-primary/20">
                Assigned: {recruiterCtx.assignedJobCode}
              </span>
            )}
          </div>
          <p className="text-slate-900 mt-1 text-sm">
            {recruiterCtx?.recruiterName
              ? `Welcome back, ${recruiterCtx.recruiterName} (${recruiterCtx.vendorName || "Vendor Agency"}).`
              : "Manage your active postings, submissions, and candidate interview follow-ups."}
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadDashboard()}
          disabled={isLoading}
          className="min-h-7 py-1 px-3 text-xs inline-flex items-center gap-2 bg-white border border-slate-200 rounded-xl font-bold text-slate-700 hover:bg-slate-50 shadow-sm disabled:opacity-60"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      {errorMsg && (
        <div className="flex items-center gap-2 px-4 py-3 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-sm font-medium">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {feedbackMsg && (
        <div className="flex items-center justify-between gap-2 px-4 py-3 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-sm font-medium">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{feedbackMsg}</span>
          </div>
          <button type="button" onClick={() => setFeedbackMsg("")} className="text-xs font-bold underline">
            Dismiss
          </button>
        </div>
      )}

      {/* Gemini AI Recruiter Briefing */}
      <AdminBriefingCard
        title="Plan for your day"
        subtitle="Tips on interviews coming up, ratings still due and open jobs"
        scope="vendor_recruiter_dashboard"
        summaryData={{
          agency: recruiterCtx?.vendorName || "Partner Agency",
          windowDays: Number(windowDays),
          scopedInfo,
          pendingTasksCount: upcomingTasks.filter((t) => !t.done).length,
          topTasks: upcomingTasks.slice(0, 5).map((t) => ({ type: t.type, target: withoutPeople(t.target), time: t.time })),
          jobPerformance: chartData,
        }}
      />

      {/* Metrics Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
        {metrics.map((metric, i) => (
          <motion.div
            key={metric.title}
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.05 }}
            onClick={() => navigate(metric.href)}
            className="bg-white p-5 rounded-2xl border border-slate-100 shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all duration-300 relative overflow-hidden group cursor-pointer"
          >
            <div className="flex justify-between items-start mb-4">
              <div className="p-3 rounded-xl bg-blue-50 text-blue-600 group-hover:scale-110 transition-transform">
                <metric.icon className="w-5 h-5" />
              </div>
              <div
                className={`flex items-center gap-1 text-xs font-bold px-2 py-1 rounded-full ${
                  metric.positive ? "bg-emerald-50 text-emerald-600" : "bg-amber-50 text-amber-600"
                }`}
              >
                {metric.positive ? <ArrowUpRight className="w-3 h-3" /> : <ArrowDownRight className="w-3 h-3" />}
                {metric.trend}
              </div>
            </div>
            <div>
              <h3 className="text-3xl font-black text-slate-800">{isLoading ? "—" : metric.value}</h3>
              <p className="text-sm font-medium text-slate-900 mt-1">{metric.title}</p>
            </div>
          </motion.div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Chart Section */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          className="lg:col-span-2 bg-white p-6 rounded-3xl border border-slate-100 shadow-sm"
        >
          <div className="flex items-center justify-between mb-6">
            <div>
              <h3 className="text-lg font-bold text-slate-800">My Postings Performance</h3>
              <p className="text-sm font-medium text-slate-900 mt-0.5">
                Live submissions vs scheduled interviews (Last {windowDays} Days)
              </p>
            </div>
            <select
              value={windowDays}
              onChange={(e) => setWindowDays(e.target.value as "7" | "30")}
              className="bg-slate-50 border border-slate-200 text-slate-700 text-sm font-bold rounded-xl px-3 py-1.5 outline-none focus:ring-2 focus:ring-blue-500/20"
            >
              <option value="7">Last 7 Days</option>
              <option value="30">Last 30 Days</option>
            </select>
          </div>
          <div className="h-[300px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                <XAxis
                  dataKey="name"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 12, fill: "#262626", fontWeight: 600 }}
                  dy={10}
                />
                <YAxis
                  allowDecimals={false}
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 12, fill: "#262626", fontWeight: 600 }}
                />
                <Tooltip
                  contentStyle={{
                    borderRadius: "16px",
                    border: "none",
                    boxShadow: "0 4px 6px -1px rgb(0 0 0 / 0.1)",
                  }}
                  cursor={{ fill: "#f8fafc" }}
                />
                <Bar dataKey="submissions" fill="#3982EA" radius={[4, 4, 0, 0]} name="Profiles Submitted" barSize={20} />
                <Bar dataKey="interviews" fill="#10b981" radius={[4, 4, 0, 0]} name="Interviews Scheduled" barSize={20} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </motion.div>

        {/* Upcoming Tasks */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-white p-6 rounded-3xl border border-slate-100 shadow-sm flex flex-col"
        >
          <div className="flex items-center justify-between mb-5">
            <h3 className="text-lg font-bold text-slate-800">Today's Agenda</h3>
            <button
              type="button"
              onClick={() => setShowAllTasks((v) => !v)}
              className="text-sm font-bold text-blue-600 hover:text-blue-700 transition-colors"
            >
              {showAllTasks ? "Show Top 5" : `View All (${upcomingTasks.length})`}
            </button>
          </div>

          <div className="space-y-3 flex-1 overflow-y-auto max-h-[300px]">
            {visibleTasks.length === 0 ? (
              <div className="py-10 text-center border border-dashed border-slate-200 rounded-2xl">
                <Clock className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                <p className="text-xs font-semibold text-slate-900">No follow-ups queued yet.</p>
              </div>
            ) : (
              visibleTasks.map((task) => (
                <div
                  key={task.id}
                  className={`flex items-start gap-3 p-3.5 rounded-2xl border transition-colors ${
                    task.done ? "bg-slate-50/50 border-slate-100 opacity-60" : "bg-slate-50 border-slate-100 hover:border-slate-200"
                  }`}
                >
                  <div
                    className={`p-2 rounded-xl shrink-0 ${
                      task.statusColor === "amber"
                        ? "bg-amber-100 text-amber-600"
                        : task.statusColor === "purple"
                        ? "bg-purple-100 text-purple-600"
                        : "bg-blue-100 text-blue-600"
                    }`}
                  >
                    {task.type === "Interview" ? (
                      <Calendar className="w-4 h-4" />
                    ) : task.type === "Feedback Needed" ? (
                      <MessageSquare className="w-4 h-4" />
                    ) : (
                      <Clock className="w-4 h-4" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <h4 className={`text-sm font-bold leading-tight ${task.done ? "line-through text-slate-900" : "text-slate-800"}`}>
                      {task.type}
                    </h4>
                    <p className="text-xs font-medium text-slate-900 line-clamp-1 mt-0.5">{task.target}</p>
                    <p className="text-[10px] font-bold text-slate-900 mt-1 uppercase tracking-wider">{task.time}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleToggleTaskDone(task.id, task.done)}
                    title={task.done ? "Reopen task" : "Mark completed"}
                    className={`w-7 h-7 rounded-lg flex items-center justify-center border shrink-0 transition-colors ${
                      task.done
                        ? "bg-emerald-500 text-white border-emerald-500"
                        : "bg-white text-slate-900 border-slate-200 hover:text-emerald-600"
                    }`}
                  >
                    <Check className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>

          <button
            onClick={() => {
              setTaskError("");
              setIsTaskModalOpen(true);
            }}
            className="min-h-9 py-1.5 px-4 text-sm w-full mt-5 bg-slate-50 hover:bg-slate-100 text-slate-700 font-bold rounded-xl transition-colors border border-slate-200"
          >
            Create New Task
          </button>
        </motion.div>
      </div>

      {/* Create New Task Modal */}
      <AnimatePresence>
        {isTaskModalOpen && (
          <div className="fixed inset-0 z-[110] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsTaskModalOpen(false)}
              className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm"
            />

            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="relative w-full max-w-lg bg-white rounded-3xl shadow-2xl overflow-hidden flex flex-col"
            >
              <div className="px-6 py-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
                <div>
                  <h2 className="text-xl font-bold text-slate-800">Create New Task</h2>
                  <p className="text-sm font-medium text-slate-900 mt-0.5">
                    Schedule an interview follow-up or candidate reminder.
                  </p>
                </div>
                <button
                  onClick={() => setIsTaskModalOpen(false)}
                  className="p-2 text-slate-900 hover:text-brand-strong hover:bg-slate-100 rounded-xl transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-6 space-y-4">
                {taskError && (
                  <div className="px-3 py-2 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
                    {taskError}
                  </div>
                )}

                <div className="space-y-1.5">
                  <label className="text-sm font-bold text-slate-700">
                    Task Type <span className="text-rose-500">*</span>
                  </label>
                  <SearchableSelect
                    options={[
                      { value: "Interview", label: "Interview" },
                      { value: "Feedback Needed", label: "Feedback Needed" },
                      { value: "Follow up", label: "Follow up" },
                    ]}
                    value={taskType}
                    onChange={setTaskType}
                    placeholder="Select task type..."
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-sm font-bold text-slate-700">Linked Candidate (Optional)</label>
                  <SearchableSelect
                    options={[
                      { value: "", label: "General / Unlinked" },
                      ...candidates.map((c) => ({
                        value: c.id,
                        label: `${c.full_name}${c.job_code ? ` (${c.job_code})` : ""}`,
                      })),
                    ]}
                    value={taskCandidateId}
                    onChange={(val) => {
                      setTaskCandidateId(val);
                      const cand = candidates.find((c) => c.id === val);
                      if (cand && !taskTarget.trim()) {
                        setTaskTarget(`${cand.full_name}${cand.job_code ? ` (${cand.job_code})` : ""}`);
                      }
                    }}
                    placeholder="Select candidate..."
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-sm font-bold text-slate-700">
                    Target / Title <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={taskTarget}
                    onChange={(e) => {
                      setTaskTarget(e.target.value);
                      setTaskError("");
                    }}
                    placeholder="e.g. Follow up with Priya Sharma (JC-1001)"
                    className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium focus:outline-none focus:ring-2 focus:ring-blue-500/20 text-slate-700"
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="text-sm font-bold text-slate-700">Due Date</label>
                    <input
                      type="date"
                      value={taskDue}
                      onChange={(e) => setTaskDue(e.target.value)}
                      className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium focus:outline-none focus:ring-2 focus:ring-blue-500/20 text-slate-700"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-sm font-bold text-slate-700">Priority</label>
                    <SearchableSelect
                      options={[
                        { value: "blue", label: "Blue (Normal)" },
                        { value: "amber", label: "Amber (High)" },
                        { value: "purple", label: "Purple (Medium)" },
                      ]}
                      value={priorityColor}
                      onChange={setPriorityColor}
                      placeholder="Select priority..."
                    />
                  </div>
                </div>

                <div className="pt-4 flex gap-3">
                  <button
                    onClick={() => setIsTaskModalOpen(false)}
                    className="min-h-9 py-1.5 px-4 text-sm flex-1 bg-slate-50 hover:bg-slate-100 text-slate-700 font-bold rounded-xl transition-colors border border-slate-200"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={() => {
                      if (!taskTarget.trim()) {
                        setTaskError("Please enter a task title or candidate target.");
                        return;
                      }
                      setIsTaskModalOpen(false);
                      setShowTaskConfirm(true);
                    }}
                    className="min-h-9 py-1.5 px-4 text-sm flex-1 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl shadow-sm transition-colors"
                  >
                    Create Task
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Task Confirmation Prompt */}
      <AnimatePresence>
        {showTaskConfirm && (
          <div className="fixed inset-0 z-[120] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowTaskConfirm(false)}
              className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="relative w-full max-w-sm bg-white rounded-3xl shadow-2xl overflow-hidden p-6 text-center"
            >
              <div className="w-16 h-16 bg-blue-50 text-blue-500 rounded-full flex items-center justify-center mx-auto mb-4">
                <CalendarClock className="w-8 h-8" />
              </div>
              <h3 className="text-xl font-bold text-slate-800 mb-2">Confirm Task Creation</h3>
              <p className="text-sm text-slate-900 mb-6">
                Add <span className="font-bold text-slate-800">{taskTarget}</span> to your persisted agenda?
              </p>

              <div className="flex gap-3">
                <button
                  onClick={() => setShowTaskConfirm(false)}
                  className="min-h-9 py-1.5 px-4 text-sm flex-1 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl"
                >
                  Cancel
                </button>
                <button
                  disabled={isSavingTask}
                  onClick={handleConfirmTask}
                  className="min-h-9 py-1.5 px-4 text-sm flex-1 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl disabled:opacity-60"
                >
                  {isSavingTask ? "Saving..." : "Confirm"}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
