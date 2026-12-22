import { useCallback, useEffect, useState, type ElementType } from "react";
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
  ArrowUpRight,
  ArrowDownRight,
  Calendar,
  AlertCircle,
  Loader2,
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
import { motion } from "motion/react";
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

type MetricCard = {
  title: string;
  value: string;
  icon: ElementType;
  trend: string;
  positive: boolean;
  href?: string;
};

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

function calcTrend(current: number, previous: number): { trend: string; positive: boolean } {
  if (previous === 0) {
    if (current === 0) return { trend: "0.0%", positive: true };
    return { trend: "+100.0%", positive: true };
  }
  const pct = ((current - previous) / previous) * 100;
  const formatted = `${pct >= 0 ? "+" : ""}${pct.toFixed(1)}%`;
  return { trend: formatted, positive: pct >= 0 };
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

  const [draftRange, setDraftRange] = useState(defaultRange);
  const [appliedRange, setAppliedRange] = useState(defaultRange);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [metrics, setMetrics] = useState<MetricCard[]>([
    { title: "Profiles Added", value: "0", icon: Users, trend: "0.0%", positive: true, href: "/dashboard/superadmin/candidate/registered" },
    { title: "Interviews Scheduled", value: "0", icon: CalendarPlus, trend: "0.0%", positive: true, href: "/dashboard/superadmin/interviews" },
    { title: "Interviews Rated", value: "0", icon: Star, trend: "0.0%", positive: true, href: "/dashboard/superadmin/interviews/rating" },
    { title: "Self Registered", value: "0", icon: UserPlus, trend: "0.0%", positive: true, href: "/dashboard/superadmin/candidate/registered" },
    { title: "Company Profiles", value: "0", icon: Building, trend: "0.0%", positive: true, href: "/dashboard/superadmin/company/onboard" },
    { title: "Rejected Candidates", value: "0", icon: UserX, trend: "0.0%", positive: true, href: "/dashboard/superadmin/candidate/registered" },
    { title: "Escalations", value: "0", icon: AlertOctagon, trend: "0.0%", positive: true, href: "/dashboard/superadmin/escalation" },
    { title: "Today's Interviews", value: "0", icon: CalendarClock, trend: "0.0%", positive: true, href: "/dashboard/superadmin/interviews" },
  ]);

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

      const profilesTrend = calcTrend(curProfiles, prevProfiles);
      const scheduledTrend = calcTrend(curScheduled, prevScheduled);
      const ratedTrend = calcTrend(curRated, prevRated);
      const selfRegTrend = calcTrend(curSelfReg, prevSelfReg);
      const companiesTrend = calcTrend(curCompanies, prevCompanies);
      const rejectedTrend = calcTrend(curRejected, prevRejected);
      const escalationsTrend = calcTrend(curEscalations, prevEscalations);
      const todayTrend = calcTrend(todayInterviews, yesterdayInterviews);

      setMetrics([
        {
          title: "Profiles Added",
          value: curProfiles.toLocaleString(),
          icon: Users,
          ...profilesTrend,
          href: "/dashboard/superadmin/candidate/registered",
        },
        {
          title: "Interviews Scheduled",
          value: curScheduled.toLocaleString(),
          icon: CalendarPlus,
          ...scheduledTrend,
          href: "/dashboard/superadmin/interviews",
        },
        {
          title: "Interviews Rated",
          value: curRated.toLocaleString(),
          icon: Star,
          ...ratedTrend,
          href: "/dashboard/superadmin/interviews/rating",
        },
        {
          title: "Self Registered",
          value: curSelfReg.toLocaleString(),
          icon: UserPlus,
          ...selfRegTrend,
          href: "/dashboard/superadmin/candidate/registered",
        },
        {
          title: "Company Profiles",
          value: curCompanies.toLocaleString(),
          icon: Building,
          ...companiesTrend,
          href: "/dashboard/superadmin/company/onboard",
        },
        {
          title: "Rejected Candidates",
          value: curRejected.toLocaleString(),
          icon: UserX,
          trend: rejectedTrend.trend,
          positive: curRejected <= prevRejected,
          href: "/dashboard/superadmin/candidate/registered",
        },
        {
          title: "Escalations",
          value: curEscalations.toLocaleString(),
          icon: AlertOctagon,
          trend: escalationsTrend.trend,
          positive: curEscalations <= prevEscalations,
          href: "/dashboard/superadmin/escalation",
        },
        {
          title: "Today's Interviews",
          value: todayInterviews.toLocaleString(),
          icon: CalendarClock,
          ...todayTrend,
          href: "/dashboard/superadmin/interviews",
        },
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
        err instanceof Error
          ? err.message
          : "Could not load the latest numbers. Please try again."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchDashboardData(appliedRange.startDate, appliedRange.endDate);
  }, [appliedRange.startDate, appliedRange.endDate, fetchDashboardData]);

  const handleSearch = () => {
    if (draftRange.startDate && draftRange.endDate && draftRange.startDate <= draftRange.endDate) {
      setAppliedRange({ ...draftRange });
    }
  };

  const handleReset = () => {
    const fresh = getDefaultDateRange();
    setDraftRange(fresh);
    setAppliedRange(fresh);
  };

  return (
    <div className="space-y-6">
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

      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h2 className="text-3xl font-bold font-heading text-foreground tracking-tight flex items-center gap-3">
            Overview
            {loading && <Loader2 className="w-5 h-5 animate-spin text-primary" />}
          </h2>
          <p className="text-muted-foreground mt-1">
            Welcome back. Showing live metrics from {appliedRange.startDate} to {appliedRange.endDate}.
          </p>
        </div>
        <div className="flex flex-col items-start sm:items-end gap-1.5 mt-4 sm:mt-0">
          <label className="text-[10px] font-black text-muted-foreground uppercase tracking-widest px-1">
            Filter by Date Range
          </label>
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <div className="flex items-center bg-white border border-border/50 rounded-xl shadow-sm px-3 py-1.5 transition-all hover:border-primary/50 focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/20 h-10">
              <Calendar className="w-4 h-4 text-primary mr-3" />
              <input
                type="date"
                className="text-sm border-none outline-none bg-transparent text-foreground font-semibold cursor-pointer w-32"
                value={draftRange.startDate}
                onChange={(e) => setDraftRange((prev) => ({ ...prev, startDate: e.target.value }))}
              />
              <span className="mx-2 text-muted-foreground font-medium text-sm">to</span>
              <input
                type="date"
                className="text-sm border-none outline-none bg-transparent text-foreground font-semibold cursor-pointer w-32"
                value={draftRange.endDate}
                onChange={(e) => setDraftRange((prev) => ({ ...prev, endDate: e.target.value }))}
              />
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={handleSearch}
                disabled={loading}
                className="min-h-9 py-1.5 px-4 text-sm bg-primary text-primary-foreground font-bold rounded-xl shadow-sm hover:bg-primary/90 transition-all hover:shadow-md active:scale-95 disabled:opacity-60"
              >
                Search
              </button>
              <button
                onClick={handleReset}
                disabled={loading}
                className="h-10 px-4 bg-[#00A94B] text-white text-sm font-bold rounded-xl shadow-sm hover:bg-[#00A94B]/90 transition-all active:scale-95 disabled:opacity-60"
              >
                Reset
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Summary of the platform */}
      <AdminBriefingCard
        title="Summary of the platform"
        subtitle="A short summary of today's numbers, interviews this week and recent alerts, with what to do first."
        scope="SuperAdmin Executive Dashboard"
        summaryData={{
          dateRange: appliedRange,
          metrics: metrics.map((m) => ({ label: m.title, value: m.value, trend: m.trend })),
          weekdayVolume: chartData,
          recentEvents: recentActivity.slice(0, 6).map((a) => `${a.action}: ${a.target}`),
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

      {/* Metrics Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
        {metrics.map((metric, i) => (
          <motion.div
            key={metric.title}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.05 }}
            onClick={() => metric.href && navigate(metric.href)}
            className="bg-white p-5 rounded-2xl border border-border/50 shadow-sm hover:shadow-lg hover:-translate-y-1 hover:border-[#0085F7]/30 transition-all duration-300 relative overflow-hidden group cursor-pointer"
          >
            <div className="flex justify-between items-start mb-4">
              <div className="p-3 rounded-xl bg-primary/10 text-primary group-hover:scale-110 transition-transform">
                <metric.icon className="w-5 h-5" />
              </div>
              <div
                className={`flex items-center gap-1 text-xs font-bold px-2 py-1 rounded-full ${
                  metric.positive ? "bg-emerald-50 text-emerald-600" : "bg-rose-50 text-rose-600"
                }`}
              >
                {metric.positive ? (
                  <ArrowUpRight className="w-3 h-3" />
                ) : (
                  <ArrowDownRight className="w-3 h-3" />
                )}
                {metric.trend}
              </div>
            </div>
            <div>
              <h3 className="text-3xl font-black font-heading text-foreground tracking-tight">
                {loading ? "—" : metric.value}
              </h3>
              <p className="text-sm font-medium text-muted-foreground mt-1">{metric.title}</p>
            </div>
          </motion.div>
        ))}
      </div>

      <div className="grid lg:grid-cols-3 gap-6 mt-6">
        {/* Chart Section */}
        <div className="lg:col-span-2 bg-white rounded-2xl border border-border/50 shadow-sm p-6 hover:shadow-lg hover:border-[#0085F7]/30 transition-all duration-300">
          <div className="mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="text-lg font-bold font-heading">Interview Volume</h3>
              <p className="text-sm text-muted-foreground">
                Completed vs Scheduled interviews ({appliedRange.startDate} to {appliedRange.endDate})
              </p>
            </div>
            <div className="flex items-center gap-4 text-xs font-semibold text-muted-foreground">
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#00A94B]" /> Scheduled
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#0085F7]" /> Completed
              </span>
            </div>
          </div>
          <div className="h-[300px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="colorCompleted" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#0085F7" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#0085F7" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="colorScheduled" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#00A94B" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#00A94B" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e5e7eb" />
                <XAxis
                  dataKey="name"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 12, fill: "#0f172a" }}
                  dy={10}
                />
                <YAxis allowDecimals={false} axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: "#0f172a" }} />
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
                  name="Scheduled"
                  dataKey="scheduled"
                  stroke="#00A94B"
                  strokeWidth={3}
                  fillOpacity={1}
                  fill="url(#colorScheduled)"
                />
                <Area
                  type="monotone"
                  name="Completed"
                  dataKey="completed"
                  stroke="#0085F7"
                  strokeWidth={3}
                  fillOpacity={1}
                  fill="url(#colorCompleted)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Recent Activity */}
        <div className="bg-white rounded-2xl border border-border/50 shadow-sm p-6 flex flex-col hover:shadow-lg hover:border-[#0085F7]/30 transition-all duration-300">
          <div className="mb-6 flex justify-between items-center">
            <div>
              <h3 className="text-lg font-bold font-heading">Recent Activity</h3>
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
        <div className="xl:col-span-2">
          <WeeklyReportCard />
        </div>
      </div>
    </div>
  );
}
