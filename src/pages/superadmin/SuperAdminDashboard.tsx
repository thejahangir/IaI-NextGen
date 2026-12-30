import { viewLink } from "../../components/QuickView";
import { useCallback, useEffect, useState, type ComponentType } from "react";
import { useNavigate } from "react-router-dom";
import {
  Users,
  CalendarPlus,
  Star,
  UserPlus,
  Building,
  UserX,
  AlertOctagon,
  CalendarClock,
  AlertCircle,
  Loader2,
  RefreshCw,
  UserSearch,
  MessageSquareWarning,
  CalendarCheck,
} from "lucide-react";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import {
  supabase,
  isSupabaseConfigured,
  formatRelativeTime,
  toLocalDateString,
  type ActivityActionType,
  type ActivityLogRow,
} from "../../../lib/supabase";
import { AdminBriefingCard } from "../../components/SuperAdminAIComponents";
import { AskPlatformCard, DataCleanupCard } from "../../components/PlatformAIComponents";
import { WeeklyReportCard } from "../../components/SuperAdminAITools";
import { HelperGroup } from "../../components/AccountManagerAITools";
import { NeedsToday, DateBar, NumberCard, changeWords } from "../../components/AgencyDashboardBits";

type MetricCard = {
  title: string;
  curr: number;
  prev: number;
  icon: ComponentType<{ className?: string }>;
  href: string;
  color: string;
  bg: string;
  /** Words under the number, if not the usual change words. */
  note?: string;
};

const card = (title: string, curr: number, prev: number, icon: MetricCard["icon"], href: string, color: string, bg: string, note?: string): MetricCard => ({
  title,
  curr,
  prev,
  icon,
  href: `/dashboard/superadmin${href}`,
  color,
  bg,
  note,
});

function emptyCards(): MetricCard[] {
  return [
    card("Today's Interviews", 0, 0, CalendarClock, "/interviews?show=today", "text-brand-strong", "bg-blue-50"),
    card("Interviews Booked", 0, 0, CalendarPlus, "/interviews?show=booked", "text-brand-strong", "bg-blue-50"),
    card("Interviews Rated", 0, 0, Star, "/interviews/rating?show=rated", "text-amber-600", "bg-amber-50"),
    card("Profiles Added", 0, 0, Users, "/candidate/registered?show=added", "text-emerald-600", "bg-emerald-50"),
    card("Signed Up Themselves", 0, 0, UserPlus, "/candidate/registered?show=self", "text-emerald-600", "bg-emerald-50"),
    card("New Companies", 0, 0, Building, "/company/onboard", "text-brand-strong", "bg-blue-50"),
    card("Candidates Rejected", 0, 0, UserX, "/candidate/registered", "text-rose-600", "bg-rose-50"),
    card("Escalations", 0, 0, AlertOctagon, "/escalation", "text-rose-600", "bg-rose-50"),
  ];
}

type ChartPoint = {
  name: string;
  completed: number;
  scheduled: number;
};

type ActivityItem = {
  id: string;
  action: string;
  target: string;
  time: string;
  status: "success" | "danger" | "warning" | "info";
};

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;

const ACTION_META: Record<
  ActivityActionType,
  { label: string; status: ActivityItem["status"] }
> = {
  company_added: { label: "New Company Profile", status: "success" },
  escalation_created: { label: "Escalation Raised", status: "danger" },
  interview_completed: { label: "Interview Completed", status: "success" },
  candidate_rejected: { label: "Candidate Rejected", status: "warning" },
  self_registered: { label: "Self Registration", status: "info" },
  interview_rated: { label: "Interview Rated", status: "success" },
  announcement: { label: "Announcement", status: "info" },
};

function getDefaultDateRange() {
  const end = new Date();
  const start = new Date();
  start.setDate(end.getDate() - 6);
  return {
    startDate: toLocalDateString(start),
    endDate: toLocalDateString(end),
  };
}

function startOfDayIso(dateStr: string): string {
  return new Date(`${dateStr}T00:00:00`).toISOString();
}

function endOfDayIso(dateStr: string): string {
  return new Date(`${dateStr}T23:59:59.999`).toISOString();
}

export default function SuperAdminDashboard() {
  const navigate = useNavigate();
  const defaultRange = getDefaultDateRange();

  const [appliedRange, setAppliedRange] = useState(defaultRange);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [metrics, setMetrics] = useState<MetricCard[]>(emptyCards);
  const [needs, setNeeds] = useState({ noInterviewer: 0, ratingDue: 0, escalations: 0, followUps: 0 });
  const [needsLoading, setNeedsLoading] = useState(true);

  const [chartData, setChartData] = useState<ChartPoint[]>(
    WEEKDAYS.map((name) => ({ name, completed: 0, scheduled: 0 }))
  );
  const [recentActivity, setRecentActivity] = useState<ActivityItem[]>([]);

  const fetchDashboardData = useCallback(async (startStr: string, endStr: string) => {
    if (!supabase) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setErrorMsg(null);

    try {
      const startDateObj = new Date(`${startStr}T00:00:00`);
      const endDateObj = new Date(`${endStr}T23:59:59.999`);
      const spanDays = Math.max(
        1,
        Math.round((endDateObj.getTime() - startDateObj.getTime()) / (1000 * 60 * 60 * 24))
      );

      const prevEndObj = new Date(startDateObj.getTime() - 1);
      const prevStartObj = new Date(startDateObj);
      prevStartObj.setDate(prevStartObj.getDate() - spanDays);

      const curStartIso = startOfDayIso(startStr);
      const curEndIso = endOfDayIso(endStr);
      const prevStartIso = prevStartObj.toISOString();
      const prevEndIso = prevEndObj.toISOString();

      const todayStr = toLocalDateString(new Date());
      const yesterdayDate = new Date();
      yesterdayDate.setDate(yesterdayDate.getDate() - 1);
      const yesterdayStr = toLocalDateString(yesterdayDate);

      const [
        candidatesRes,
        companiesRes,
        interviewsRes,
        escalationsRes,
        activityRes,
      ] = await Promise.all([
        supabase
          .from("candidates")
          .select("id, registration_source, status, created_at")
          .gte("created_at", prevStartIso)
          .lte("created_at", curEndIso),
        supabase
          .from("companies")
          .select("id, created_at")
          .gte("created_at", prevStartIso)
          .lte("created_at", curEndIso),
        supabase
          .from("interviews")
          .select("id, scheduled_at, status, rating, rated_at")
          .gte("scheduled_at", prevStartIso < startOfDayIso(yesterdayStr) ? prevStartIso : startOfDayIso(yesterdayStr))
          .lte("scheduled_at", curEndIso > endOfDayIso(todayStr) ? curEndIso : endOfDayIso(todayStr)),
        supabase
          .from("client_escalations")
          .select("id, created_at")
          .gte("created_at", prevStartIso)
          .lte("created_at", curEndIso),
        supabase
          .from("activity_logs")
          .select("id, action_type, description, entity_id, created_at")
          .order("created_at", { ascending: false })
          .limit(8),
      ]);

      const firstError =
        candidatesRes.error ||
        companiesRes.error ||
        interviewsRes.error ||
        escalationsRes.error ||
        activityRes.error;

      if (firstError) {
        throw firstError;
      }

      const candidates = candidatesRes.data ?? [];
      const companies = companiesRes.data ?? [];
      const interviews = interviewsRes.data ?? [];
      const escalations = escalationsRes.data ?? [];
      const logs = (activityRes.data ?? []) as ActivityLogRow[];

      const inCurrent = (iso: string) => iso >= curStartIso && iso <= curEndIso;
      const inPrev = (iso: string) => iso >= prevStartIso && iso <= prevEndIso;

      // 1. Profiles Added
      const curProfiles = candidates.filter((c) => inCurrent(c.created_at)).length;
      const prevProfiles = candidates.filter((c) => inPrev(c.created_at)).length;

      // 2. Interviews Scheduled (scheduled_at within range)
      const curScheduled = interviews.filter((i) => inCurrent(i.scheduled_at)).length;
      const prevScheduled = interviews.filter((i) => inPrev(i.scheduled_at)).length;

      // 3. Interviews Rated
      const curRated = interviews.filter(
        (i) => i.rating !== null && inCurrent(i.rated_at ?? i.scheduled_at)
      ).length;
      const prevRated = interviews.filter(
        (i) => i.rating !== null && inPrev(i.rated_at ?? i.scheduled_at)
      ).length;

      // 4. Self Registered
      const curSelfReg = candidates.filter(
        (c) => c.registration_source === "self_registered" && inCurrent(c.created_at)
      ).length;
      const prevSelfReg = candidates.filter(
        (c) => c.registration_source === "self_registered" && inPrev(c.created_at)
      ).length;

      // 5. Company Profiles
      const curCompanies = companies.filter((c) => inCurrent(c.created_at)).length;
      const prevCompanies = companies.filter((c) => inPrev(c.created_at)).length;

      // 6. Rejected Candidates
      const curRejected = candidates.filter(
        (c) => c.status === "rejected" && inCurrent(c.created_at)
      ).length;
      const prevRejected = candidates.filter(
        (c) => c.status === "rejected" && inPrev(c.created_at)
      ).length;

      // 7. Escalations
      const curEscalations = escalations.filter((e) => inCurrent(e.created_at)).length;
      const prevEscalations = escalations.filter((e) => inPrev(e.created_at)).length;

      // 8. Today's Interviews
      const todayStart = startOfDayIso(todayStr);
      const todayEnd = endOfDayIso(todayStr);
      const yestStart = startOfDayIso(yesterdayStr);
      const yestEnd = endOfDayIso(yesterdayStr);

      const todayInterviews = interviews.filter(
        (i) => i.scheduled_at >= todayStart && i.scheduled_at <= todayEnd
      ).length;
      const yesterdayInterviews = interviews.filter(
        (i) => i.scheduled_at >= yestStart && i.scheduled_at <= yestEnd
      ).length;

      setMetrics([
        card("Today's Interviews", todayInterviews, yesterdayInterviews, CalendarClock, "/interviews?show=today", "text-brand-strong", "bg-blue-50", `${yesterdayInterviews} yesterday`),
        card("Interviews Booked", curScheduled, prevScheduled, CalendarPlus, "/interviews?show=booked", "text-brand-strong", "bg-blue-50"),
        card("Interviews Rated", curRated, prevRated, Star, "/interviews/rating?show=rated", "text-amber-600", "bg-amber-50"),
        card("Profiles Added", curProfiles, prevProfiles, Users, "/candidate/registered?show=added", "text-emerald-600", "bg-emerald-50"),
        card("Signed Up Themselves", curSelfReg, prevSelfReg, UserPlus, "/candidate/registered?show=self", "text-emerald-600", "bg-emerald-50"),
        card("New Companies", curCompanies, prevCompanies, Building, "/company/onboard", "text-brand-strong", "bg-blue-50"),
        card("Candidates Rejected", curRejected, prevRejected, UserX, "/candidate/registered?show=rejected", "text-rose-600", "bg-rose-50"),
        card("Escalations", curEscalations, prevEscalations, AlertOctagon, "/escalation", "text-rose-600", "bg-rose-50"),
      ]);

      // Group interviews in current range by Mon-Sun
      const buckets: Record<(typeof WEEKDAYS)[number], { completed: number; scheduled: number }> = {
        Mon: { completed: 0, scheduled: 0 },
        Tue: { completed: 0, scheduled: 0 },
        Wed: { completed: 0, scheduled: 0 },
        Thu: { completed: 0, scheduled: 0 },
        Fri: { completed: 0, scheduled: 0 },
        Sat: { completed: 0, scheduled: 0 },
        Sun: { completed: 0, scheduled: 0 },
      };

      for (const interview of interviews) {
        if (!inCurrent(interview.scheduled_at)) continue;
        const jsDay = new Date(interview.scheduled_at).getDay(); // 0=Sun, 1=Mon...6=Sat
        const weekdayIdx = jsDay === 0 ? 6 : jsDay - 1;
        const label = WEEKDAYS[weekdayIdx];
        buckets[label].scheduled += 1;
        if (interview.status === "completed") {
          buckets[label].completed += 1;
        }
      }

      setChartData(
        WEEKDAYS.map((name) => ({
          name,
          completed: buckets[name].completed,
          scheduled: buckets[name].scheduled,
        }))
      );

      setRecentActivity(
        logs.map((log) => {
          const meta = ACTION_META[log.action_type] ?? {
            label: log.action_type,
            status: "info" as const,
          };
          return {
            id: log.id,
            action: meta.label,
            target: log.description,
            time: formatRelativeTime(log.created_at),
            status: meta.status,
          };
        })
      );
    } catch (err) {
      console.error("Failed to fetch SuperAdmin dashboard metrics:", err);
      setErrorMsg(
        "Could not load the latest numbers. Please try again."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchDashboardData(appliedRange.startDate, appliedRange.endDate);
  }, [appliedRange.startDate, appliedRange.endDate, fetchDashboardData]);

  // Things waiting on the team, for Needs You Today. These do not depend on the dates.
  const loadNeeds = useCallback(async () => {
    if (!supabase) {
      setNeedsLoading(false);
      return;
    }
    setNeedsLoading(true);
    const nowIso = new Date().toISOString();
    const today = toLocalDateString(new Date());
    const [noIv, due, esc, fu] = await Promise.all([
      supabase.from("interviews").select("id").eq("status", "scheduled").is("interviewer_id", null).gte("scheduled_at", nowIso),
      supabase.from("interviews").select("id").eq("status", "completed").is("rating", null),
      supabase.from("client_escalations").select("id, status"),
      supabase.from("follow_ups").select("id").eq("status", "pending").lte("due_date", today),
    ]);
    setNeeds({
      noInterviewer: noIv.data?.length ?? 0,
      ratingDue: due.data?.length ?? 0,
      escalations: (esc.data ?? []).filter((e: any) => !["resolved", "closed"].includes(String(e.status || "").toLowerCase())).length,
      followUps: fu.data?.length ?? 0,
    });
    setNeedsLoading(false);
  }, []);

  useEffect(() => {
    void loadNeeds();
  }, [loadNeeds]);

  // Clearing the dates goes back to the last 7 days.
  const changeDates = (from: string, to: string) => {
    if (!from && !to) {
      setAppliedRange(getDefaultDateRange());
      return;
    }
    const next = { startDate: from || to, endDate: to || from };
    if (next.startDate <= next.endDate) setAppliedRange(next);
  };

  const reload = () => {
    void fetchDashboardData(appliedRange.startDate, appliedRange.endDate);
    void loadNeeds();
  };

  const BASE = "/dashboard/superadmin";
  const needItems = [
    { key: "noiv", icon: UserSearch, count: needs.noInterviewer, text: needs.noInterviewer === 1 ? "upcoming interview has no interviewer yet" : "upcoming interviews have no interviewer yet", button: "Give to Interviewer", to: viewLink(`${BASE}/interviews`, "no-interviewer"), tone: "rose" as const },
    { key: "rating", icon: Star, count: needs.ratingDue, text: needs.ratingDue === 1 ? "finished interview has no rating yet" : "finished interviews have no rating yet", button: "See Ratings", to: viewLink(`${BASE}/interviews/rating`, "due"), tone: "amber" as const },
    { key: "esc", icon: MessageSquareWarning, count: needs.escalations, text: needs.escalations === 1 ? "client escalation is still open" : "client escalations are still open", button: "See Escalations", to: viewLink(`${BASE}/escalation`, "open"), tone: "rose" as const },
    { key: "fu", icon: CalendarCheck, count: needs.followUps, text: needs.followUps === 1 ? "follow-up is due today or late" : "follow-ups are due today or late", button: "See Follow-Ups", to: viewLink(`${BASE}/follow-ups`, "late"), tone: "blue" as const },
  ];

  return (
    <div className="w-full space-y-6 pb-8">
      {!isSupabaseConfigured && (
        <div className="flex items-start gap-3 p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-sm">
          <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          <div>
            <p className="font-bold">Supabase is not configured yet</p>
            <p className="text-amber-800 mt-0.5">
              Create a <code className="font-mono bg-amber-100 px-1.5 py-0.5 rounded">.env.local</code> file with{" "}
              <code className="font-mono bg-amber-100 px-1.5 py-0.5 rounded">VITE_SUPABASE_URL</code> and{" "}
              <code className="font-mono bg-amber-100 px-1.5 py-0.5 rounded">VITE_SUPABASE_ANON_KEY</code>, then run{" "}
              <code className="font-mono bg-amber-100 px-1.5 py-0.5 rounded">supabase/schema.sql</code> and{" "}
              <code className="font-mono bg-amber-100 px-1.5 py-0.5 rounded">supabase/seed.sql</code>.
            </p>
          </div>
        </div>
      )}

      {errorMsg && (
        <div className="flex items-start gap-3 p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-900 text-sm">
          <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
          <div>
            <p className="font-bold">Error loading dashboard data</p>
            <p className="text-rose-800 mt-0.5">{errorMsg}</p>
          </div>
        </div>
      )}

      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold font-heading text-foreground flex items-center gap-3">
            Dashboard
            {loading && <Loader2 className="w-5 h-5 animate-spin text-primary" aria-label="Loading" />}
          </h1>
          <p className="text-slate-900 mt-1 text-sm">How the whole platform is doing, and what needs the team today.</p>
        </div>
        <button
          type="button"
          onClick={reload}
          title="Reload"
          aria-label="Reload"
          className="w-9 h-9 shrink-0 flex items-center justify-center bg-white border border-slate-200 text-slate-900 rounded-xl hover:bg-slate-50 transition-colors"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
        </button>
      </div>

      <NeedsToday items={needItems} loading={needsLoading} />

      <HelperGroup>
      {/* Summary of the platform */}      {/* Summary of the platform */}
      <AdminBriefingCard
        title="Summary of the platform"
        subtitle="A short summary of today's numbers, interviews this week and recent alerts, with what to do first."
        scope="SuperAdmin Executive Dashboard"
        summaryData={{
          dateRange: appliedRange,
          metrics: metrics.map((m) => ({ label: m.title, value: m.curr, daysBefore: m.prev })),
          weekdayVolume: chartData,
          // Only the kind of event and when: the activity text can hold people's names.
          recentEvents: recentActivity.slice(0, 6).map((a) => ({ type: a.action, time: a.time })),
        }}
        buttonLabel="Get Summary"
        onActionClick={(act) => {
          const low = act.toLowerCase();
          if (low.includes("escalat")) navigate("/dashboard/superadmin/escalation");
          else if (low.includes("follow")) navigate("/dashboard/superadmin/follow-ups");
          else if (low.includes("rating") || low.includes("score")) navigate("/dashboard/superadmin/interviews/rating");
          else navigate("/dashboard/superadmin/interviews");
        }}
      />

        <WeeklyReportCard />
      </HelperGroup>

      <DateBar
        from={appliedRange.startDate}
        to={appliedRange.endDate}
        onChange={changeDates}
        note={`Numbers below are for ${appliedRange.startDate} to ${appliedRange.endDate}, next to the same number of days before.`}
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {metrics.map((m) => (
          <div key={m.title} className="contents">
            <NumberCard
              title={m.title}
              value={m.curr}
              note={m.note ?? changeWords(m.curr, m.prev)}
              icon={m.icon}
              color={m.color}
              bg={m.bg}
              loading={loading}
              onOpen={() =>
                // A number for the picked dates opens its list for the same dates.
                navigate(m.href.includes("show=") && !m.href.includes("show=today") ? `${m.href}&from=${appliedRange.startDate}&to=${appliedRange.endDate}` : m.href)
              }
            />
          </div>
        ))}
      </div>

      <div className="grid lg:grid-cols-3 gap-6 mt-6">
        {/* Chart Section */}
        <div className="lg:col-span-2 bg-white rounded-2xl border border-border/50 shadow-sm p-6 hover:shadow-lg hover:border-brand/30 transition-all duration-300">
          <div className="mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-bold font-heading">Interviews by Day</h2>
              <p className="text-sm text-muted-foreground">
                Booked and finished interviews for each day of the week.
              </p>
            </div>
            <div className="flex items-center gap-4 text-xs font-semibold text-muted-foreground">
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-brand-yellow" /> Booked
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-brand" /> Finished
              </span>
            </div>
          </div>
          <div className="h-[300px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="colorCompleted" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#3982EA" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#3982EA" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="colorScheduled" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#F8C448" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#F8C448" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e5e7eb" />
                <XAxis
                  dataKey="name"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 12, fill: "#262626" }}
                  dy={10}
                />
                <YAxis allowDecimals={false} axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: "#262626" }} />
                <Tooltip
                  contentStyle={{
                    borderRadius: "12px",
                    border: "none",
                    boxShadow: "0 10px 15px -3px rgb(0 0 0 / 0.1)",
                  }}
                  cursor={{ stroke: "#e5e7eb", strokeWidth: 2, strokeDasharray: "5 5" }}
                />
                <Area
                  type="monotone"
                  name="Booked"
                  dataKey="scheduled"
                  stroke="#F8C448"
                  strokeWidth={3}
                  fillOpacity={1}
                  fill="url(#colorScheduled)"
                />
                <Area
                  type="monotone"
                  name="Finished"
                  dataKey="completed"
                  stroke="#3982EA"
                  strokeWidth={3}
                  fillOpacity={1}
                  fill="url(#colorCompleted)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Recent Activity */}
        <div className="bg-white rounded-2xl border border-border/50 shadow-sm p-6 flex flex-col hover:shadow-lg hover:border-brand/30 transition-all duration-300">
          <div className="mb-6 flex justify-between items-center">
            <div>
              <h2 className="text-lg font-bold font-heading">Recent Activity</h2>
              <p className="text-sm text-muted-foreground">Latest actions across the platform</p>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto pr-2 space-y-4">
            {loading ? (
              <div className="py-10 flex flex-col items-center justify-center text-muted-foreground text-sm gap-2">
                <Loader2 className="w-5 h-5 animate-spin text-primary" />
                <span>Loading activity feed...</span>
              </div>
            ) : recentActivity.length === 0 ? (
              <div className="py-10 text-center text-sm text-muted-foreground">
                No recent activity recorded yet.
              </div>
            ) : (
              recentActivity.map((activity) => (
                <div key={activity.id} className="flex gap-4 items-start">
                  <div className="mt-1 flex-shrink-0">
                    <div
                      className={`w-2.5 h-2.5 rounded-full ${
                        activity.status === "success"
                          ? "bg-emerald-500"
                          : activity.status === "danger"
                          ? "bg-rose-500"
                          : activity.status === "warning"
                          ? "bg-amber-500"
                          : "bg-primary"
                      }`}
                    />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-foreground truncate">{activity.action}</p>
                    <p className="text-xs text-muted-foreground truncate mt-0.5">{activity.target}</p>
                  </div>
                  <div className="text-[10px] font-bold text-muted-foreground whitespace-nowrap bg-secondary px-2 py-1 rounded-md">
                    {activity.time}
                  </div>
                </div>
              ))
            )}
          </div>

          <button
            onClick={() => navigate("/dashboard/superadmin/notifications")}
            className="min-h-9 py-1.5 px-4 text-sm w-full mt-6 font-bold text-primary bg-primary/5 hover:bg-primary/10 rounded-xl transition-colors"
          >
            View All Activity
          </button>
        </div>
      </div>

      {/* AI: questions and data clean-up */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 sm:gap-6 items-start">
        <AskPlatformCard />
        <DataCleanupCard />
      </div>
    </div>
  );
}
