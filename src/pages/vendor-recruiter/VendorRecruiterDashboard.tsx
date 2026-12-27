import { viewLink } from "../../components/QuickView";
import { useState, useEffect, useMemo, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import {
  Briefcase,
  CalendarClock,
  UserCheck,
  MessageSquare,
  Clock,
  CalendarDays,
  MessageSquareWarning,
  FolderX,
  Hourglass,
  ListTodo,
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
import { DateBar, NeedsToday, NumberCard, changeWords, quickRange } from "../../components/AgencyDashboardBits";

import { HelperGroup } from "../../components/AccountManagerAITools";
const BASE = "/dashboard/vendor-recruiter";
const DAY = 86400000;

export default function VendorRecruiterDashboard() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const withoutPeople = useNameCleaner();

  const [recruiterCtx, setRecruiterCtx] = useState<VendorRecruiterContext | null>(null);
  // The dates the numbers and chart cover. Starts at the last 30 days.
  const [fromDate, setFromDate] = useState(() => quickRange("30")[0]);
  const [toDate, setToDate] = useState(() => quickRange("30")[1]);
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

  const { metrics, chartData, upcomingTasks, scopedInfo, needs } = useMemo(() => {
    const now = toDate ? new Date(`${toDate}T23:59:59`).getTime() : Date.now();
    const cutoff = fromDate ? new Date(`${fromDate}T00:00:00`).getTime() : 0;
    const span = Math.max(DAY, now - cutoff);
    const prevCutoff = cutoff - span;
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
    const pctDelta = (curr: number, prev: number) => ({ label: changeWords(curr, prev) });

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
    // The numbers fall back to everyone when nobody is this recruiter's yet; the lists follow.
    const mine = { mine: recruiterCands.length > 0 };
    const candIds = new Set(candPool.map((c) => c.id));
    const intPool =
      recruiterCands.length > 0
        ? interviews.filter((i) => i.candidate_id && candIds.has(i.candidate_id))
        : interviews;

    const todaysInterviews = intPool.filter((i) => i.scheduled_at && toLocalDateString(new Date(i.scheduled_at)) === todayStr && i.status !== "cancelled").length;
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
        due: f.due_date || "9999",
        statusColor: color,
        done: f.status === "completed",
      };
    });

    const sentCodes = new Set(candPool.map((c) => c.job_code).filter(Boolean));
    const myJobs = assignedPost.length > 0 ? assignedPost : [];
    const emptyJobs = myJobs.filter((j) => j.status === "Open" && !sentCodes.has(j.jobCode)).length;
    const closingSoon = (myJobs.length > 0 ? myJobs : activeJobs).filter(
      (j) => j.endsOn && Date.parse(j.endsOn) >= Date.now() - DAY && Date.parse(j.endsOn) <= Date.now() + 7 * DAY
    ).length;
    const overdue = followUps.filter((fu: any) => fu.status !== "completed" && fu.due_date && fu.due_date < todayStr).length;
    const needs = [
      { key: "today", icon: CalendarDays, count: todaysInterviews, text: todaysInterviews === 1 ? "interview today" : "interviews today", button: "See Candidates", to: viewLink(`${BASE}/profiles`, "today", mine), tone: "blue" as const },
      { key: "feedback", icon: MessageSquareWarning, count: feedbackPending, text: feedbackPending === 1 ? "interview is done but feedback has not come in" : "interviews are done but feedback has not come in", button: "See Candidates", to: viewLink(`${BASE}/profiles`, "feedback-due", mine), tone: "amber" as const },
      { key: "empty", icon: FolderX, count: emptyJobs, text: emptyJobs === 1 ? "job given to you has no candidates sent yet" : "jobs given to you have no candidates sent yet", button: "See Jobs", to: viewLink(`${BASE}/postings`, "no-candidates"), tone: "rose" as const },
      { key: "soon", icon: Hourglass, count: closingSoon, text: closingSoon === 1 ? "job closes within 7 days" : "jobs close within 7 days", button: "See Jobs", to: viewLink(`${BASE}/postings`, "closing-soon"), tone: "amber" as const },
      { key: "overdue", icon: ListTodo, count: overdue, text: overdue === 1 ? "task is past its due date" : "tasks are past their due date", button: "See Tasks", to: BASE, onClick: () => document.getElementById("agenda")?.scrollIntoView({ behavior: "smooth" }), tone: "rose" as const },
    ];

    return {
      needs,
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
          title: assignedPost.length > 0 ? "Jobs Given to You" : "Open Jobs",
          value: assignedPost.length > 0 ? assignedPost.length : activeJobs.length,
          icon: Briefcase,
          trend: assignedPost.length > 0 ? `${activeJobs.length} open in all` : `${activeJobs.length} open`,
          href: "/dashboard/vendor-recruiter/postings",
        },
        {
          title: "Interviews Today",
          value: todaysInterviews,
          icon: CalendarClock,
          trend: todaysInterviews > 0 ? "Booked for today" : "Nothing today",
          href: viewLink("/dashboard/vendor-recruiter/profiles", "today", mine),
        },
        {
          title: "Candidates Waiting",
          value: inReview,
          icon: UserCheck,
          trend: inReviewDelta.label,
          href: viewLink("/dashboard/vendor-recruiter/profiles", "undecided", mine),
        },
        {
          title: "Feedback Not In Yet",
          value: feedbackPending,
          icon: MessageSquare,
          trend: feedbackPending > 0 ? "Ask the client for it" : "All feedback is in",
          href: viewLink("/dashboard/vendor-recruiter/profiles", "feedback-due", mine),
        },
      ],
    };
  }, [postings, applications, interviews, candidates, followUps, fromDate, toDate, recruiterCtx]);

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
      if (error) {
        setTaskError("Could not add this task. Please try again.");
        return;
      }
      setFeedbackMsg(`Added task "${taskTarget.trim()}".`);
      setTaskTarget("");
      setTaskDue("");
      setTaskCandidateId("");
      setIsTaskModalOpen(false);
      await loadDashboard();
    } finally {
      setIsSavingTask(false);
    }
  };

  const visibleTasks = showAllTasks ? upcomingTasks : upcomingTasks.slice(0, 5);
  const todayLocal = toLocalDateString(new Date());

  return (
    <div className="w-full space-y-6 pb-8">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-end gap-4">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-2xl font-bold font-heading text-foreground">Dashboard</h1>
            {recruiterCtx?.assignedJobCode && (
              <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-blue-50 text-brand-strong border border-primary/20">
                Your Job: {recruiterCtx.assignedJobCode}
              </span>
            )}
          </div>
          <p className="text-slate-900 mt-1 text-sm">
            {recruiterCtx?.recruiterName
              ? `Welcome back, ${recruiterCtx.recruiterName} (${recruiterCtx.vendorName || "Vendor Agency"}).`
              : "Your jobs, candidates and follow-ups at a glance."}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadDashboard()}
          disabled={isLoading}
          title="Reload"
          aria-label="Reload"
          className="w-9 h-9 flex items-center justify-center bg-white border border-slate-200 rounded-xl text-slate-900 hover:bg-slate-50 shadow-sm disabled:opacity-60"
        >
          <RefreshCw className={`w-4 h-4 ${isLoading ? "animate-spin" : ""}`} aria-hidden="true" />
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

      <NeedsToday items={needs} loading={isLoading} />

      <HelperGroup>
        <AdminBriefingCard
          title="Plan for your day"
          subtitle="Tips on interviews coming up, ratings still due and open jobs"
          scope="vendor_recruiter_dashboard"
          summaryData={{
            agency: recruiterCtx?.vendorName || "Partner Agency",
            dateRange: { fromDate: fromDate || "All", toDate: toDate || "All" },
            scopedInfo,
            pendingTasksCount: upcomingTasks.filter((t) => !t.done).length,
            topTasks: upcomingTasks.slice(0, 5).map((t) => ({ type: t.type, target: withoutPeople(t.target), time: t.time })),
            jobPerformance: chartData,
          }}
        />
      </HelperGroup>

      <DateBar
        from={fromDate}
        to={toDate}
        onChange={(f, t) => {
          setFromDate(f);
          setToDate(t);
        }}
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {metrics.map((metric, i) => (
          <div key={metric.title} className="contents">
            <NumberCard
              title={metric.title}
              value={metric.value}
              note={metric.trend}
              icon={metric.icon}
              color={["text-blue-600", "text-emerald-600", "text-indigo-600", "text-amber-600"][i]}
              bg={["bg-blue-50", "bg-emerald-50", "bg-indigo-50", "bg-amber-50"][i]}
              loading={isLoading}
              onOpen={() => navigate(metric.href)}
            />
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Chart Section */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          className="lg:col-span-2 bg-white p-6 rounded-2xl border border-slate-200 shadow-sm"
        >
          <div className="flex items-center justify-between mb-6">
            <div>
              <h2 className="text-lg font-bold text-slate-900">Candidates and Interviews by Job</h2>
              <p className="text-sm text-slate-900 mt-0.5">For the dates picked above.</p>
            </div>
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
                <Bar dataKey="submissions" fill="#3982EA" radius={[4, 4, 0, 0]} name="Candidates Sent" barSize={20} />
                <Bar dataKey="interviews" fill="#10b981" radius={[4, 4, 0, 0]} name="Interviews Booked" barSize={20} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </motion.div>

        {/* Upcoming Tasks */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          id="agenda"
          className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm flex flex-col"
        >
          <div className="flex items-center justify-between mb-5">
            <h2 className="text-lg font-bold text-slate-900">My Tasks</h2>
            <button
              type="button"
              onClick={() => setShowAllTasks((v) => !v)}
              className="min-h-7 py-1 px-3 text-xs rounded-xl font-bold text-brand-strong bg-blue-50 hover:bg-blue-100 transition-colors"
            >
              {showAllTasks ? "Show Top 5" : `View All (${upcomingTasks.length})`}
            </button>
          </div>

          <div className="space-y-3 flex-1 overflow-y-auto max-h-[300px]">
            {visibleTasks.length === 0 ? (
              <div className="py-10 text-center border border-dashed border-slate-200 rounded-2xl">
                <Clock className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                <p className="text-sm font-semibold text-slate-900">No tasks yet.</p>
                <p className="text-xs text-slate-900 mt-1">Add a reminder to follow up on a candidate.</p>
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
                    <p className="text-xs font-bold text-slate-900 mt-1">{task.due < todayLocal && !task.done ? `Overdue: ${task.time}` : task.time}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleToggleTaskDone(task.id, task.done)}
                    title={task.done ? "Reopen Task" : "Mark Done"}
                    aria-label={`${task.done ? "Reopen" : "Mark done"}: ${task.target}`}
                    aria-pressed={task.done}
                    className={`w-9 h-9 rounded-xl flex items-center justify-center border shrink-0 transition-colors ${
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
            Add Task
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
                  <h2 className="text-xl font-bold text-slate-800">Add Task</h2>
                  <p className="text-sm text-slate-900 mt-0.5">A reminder to follow up on a candidate or an interview.</p>
                </div>
                <button
                  onClick={() => setIsTaskModalOpen(false)}
                  aria-label="Close"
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
                      { value: "Follow up", label: "Follow Up" },
                    ]}
                    value={taskType}
                    onChange={setTaskType}
                    placeholder="Select task type..."
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-sm font-bold text-slate-700">Candidate (Optional)</label>
                  <SearchableSelect
                    options={[
                      { value: "", label: "No Candidate" },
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
                    What to Do <span className="text-rose-500">*</span>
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
                        { value: "blue", label: "Normal" },
                        { value: "purple", label: "Medium" },
                        { value: "amber", label: "High" },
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
                    disabled={isSavingTask}
                    onClick={() => {
                      if (!taskTarget.trim()) {
                        setTaskError("Write what needs to be done.");
                        return;
                      }
                      void handleConfirmTask();
                    }}
                    className="min-h-9 py-1.5 px-4 text-sm flex-1 bg-primary hover:bg-primary/90 text-white font-bold rounded-xl shadow-sm transition-colors disabled:opacity-60"
                  >
                    {isSavingTask ? "Saving..." : "Add Task"}
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

    </div>
  );
}
