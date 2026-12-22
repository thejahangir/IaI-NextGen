import { useState, useEffect, useMemo, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { motion } from "motion/react";
import {
  Briefcase,
  Users,
  CalendarClock,
  UserCheck,
  TrendingUp,
  TrendingDown,
  Calendar,
  RefreshCw,
  ArrowRight,
  Clock,
  AlertCircle,
  UserPlus,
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
import { supabase, formatRelativeTime, toLocalDateString } from "../../../lib/supabase";
import { useAuth } from "../../lib/auth";
import { resolveVendorContext, type VendorContext } from "../../lib/portalData";
import { AdminBriefingCard } from "../../components/SuperAdminAIComponents";
import { AgencyReportCard, useNameCleaner } from "../../components/AgencyAITools";

export default function VendorDashboard() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const withoutPeople = useNameCleaner();

  const [fromDate, setFromDate] = useState(() =>
    toLocalDateString(new Date(Date.now() - 14 * 86400000))
  );
  const [toDate, setToDate] = useState(() => toLocalDateString(new Date()));

  const [vendorCtx, setVendorCtx] = useState<VendorContext | null>(null);
  const [assignedJobIds, setAssignedJobIds] = useState<Set<string>>(new Set());
  const [jobs, setJobs] = useState<any[]>([]);
  const [candidates, setCandidates] = useState<any[]>([]);
  const [interviews, setInterviews] = useState<any[]>([]);
  const [recruitersCount, setRecruitersCount] = useState(0);
  const [recentActivity, setRecentActivity] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState("");

  const loadDashboard = useCallback(async () => {
    if (!supabase) {
      setErrorMsg("Cannot connect to the database right now. Please try again later.");
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    setErrorMsg("");
    try {
      const ctx = await resolveVendorContext(user?.id, user?.email);
      setVendorCtx(ctx);

      const [jvRes, jobsRes, candRes, intRes, vuRes, actRes] = await Promise.all([
        ctx.vendorId
          ? supabase.from("job_vendors").select("job_id").eq("vendor_id", ctx.vendorId)
          : supabase.from("job_vendors").select("job_id"),
        supabase.from("jobs").select("id, job_code, title, status, created_at"),
        supabase.from("candidates").select("id, full_name, status, job_code, vendor_id, vendor_source, created_at"),
        supabase.from("interviews").select("id, candidate_id, status, scheduled_at, rating, created_at"),
        ctx.vendorId
          ? supabase.from("vendor_users").select("id", { count: "exact", head: true }).eq("vendor_id", ctx.vendorId)
          : supabase.from("vendor_users").select("id", { count: "exact", head: true }),
        supabase
          .from("activity_logs")
          .select("id, action_type, description, entity_id, created_at")
          .order("created_at", { ascending: false })
          .limit(8),
      ]);

      const firstErr =
        jvRes.error || jobsRes.error || candRes.error || intRes.error || vuRes.error || actRes.error;
      if (firstErr) {
        setErrorMsg(firstErr.message);
      }

      setAssignedJobIds(new Set((jvRes.data ?? []).map((r: any) => r.job_id).filter(Boolean)));
      setJobs(jobsRes.data ?? []);
      setCandidates(candRes.data ?? []);
      setInterviews(intRes.data ?? []);
      setRecruitersCount(vuRes.count ?? 0);
      setRecentActivity(actRes.data ?? []);
    } catch (err: any) {
      setErrorMsg(err?.message || "Failed to load vendor dashboard.");
    } finally {
      setIsLoading(false);
    }
  }, [user?.id, user?.email]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const { metrics, chartData, isScopedToVendor, scopedCounts } = useMemo(() => {
    const startDt = fromDate ? new Date(`${fromDate}T00:00:00`) : new Date(0);
    const endDt = toDate ? new Date(`${toDate}T23:59:59`) : new Date();
    const spanMs = Math.max(86400000, endDt.getTime() - startDt.getTime());
    const prevEnd = new Date(startDt.getTime() - 1);
    const prevStart = new Date(prevEnd.getTime() - spanMs);

    const inCurr = (iso?: string | null) => {
      if (!iso) return false;
      const t = new Date(iso).getTime();
      return t >= startDt.getTime() && t <= endDt.getTime();
    };
    const inPrev = (iso?: string | null) => {
      if (!iso) return false;
      const t = new Date(iso).getTime();
      return t >= prevStart.getTime() && t <= prevEnd.getTime();
    };
    const pctDelta = (curr: number, prev: number) => {
      if (prev === 0) {
        return { label: curr > 0 ? `+${curr} new` : "0%", positive: true };
      }
      const diff = Math.round(((curr - prev) / prev) * 100);
      return { label: `${diff >= 0 ? "+" : ""}${diff}%`, positive: diff >= 0 };
    };

    const vendorTaggedJobs = jobs.filter((j) => assignedJobIds.has(j.id));
    const assignedCodes = new Set(vendorTaggedJobs.map((j) => j.job_code).filter(Boolean));
    const vendorTaggedCands = candidates.filter(
      (c) =>
        (vendorCtx?.vendorId && c.vendor_id === vendorCtx.vendorId) ||
        (vendorCtx?.companyName &&
          (c.vendor_source || "").toLowerCase().includes(vendorCtx.companyName.toLowerCase())) ||
        (c.job_code && assignedCodes.has(c.job_code))
    );

    const useScoped = vendorTaggedJobs.length > 0 || vendorTaggedCands.length > 0;
    const activeJobsPool = vendorTaggedJobs.length > 0 ? vendorTaggedJobs : jobs;
    const candPool = vendorTaggedCands.length > 0 ? vendorTaggedCands : candidates;
    const candIdSet = new Set(candPool.map((c) => c.id));
    const intPool =
      vendorTaggedCands.length > 0
        ? interviews.filter((i) => i.candidate_id && candIdSet.has(i.candidate_id))
        : interviews;

    const openJobsCount = activeJobsPool.filter(
      (j) => (j.status || "Active").toLowerCase() === "active" || (j.status || "").toLowerCase() === "open"
    ).length;
    const jobsDelta = pctDelta(
      activeJobsPool.filter((j) => inCurr(j.created_at)).length,
      activeJobsPool.filter((j) => inPrev(j.created_at)).length
    );

    const fCands = candPool.filter((c) => inCurr(c.created_at));
    const pCands = candPool.filter((c) => inPrev(c.created_at));
    const candsDelta = pctDelta(fCands.length, pCands.length);

    const fInts = intPool.filter(
      (i) => inCurr(i.scheduled_at || i.created_at) && (i.status === "scheduled" || i.status === "completed")
    );
    const pInts = intPool.filter(
      (i) => inPrev(i.scheduled_at || i.created_at) && (i.status === "scheduled" || i.status === "completed")
    );
    const intsDelta = pctDelta(fInts.length, pInts.length);

    const selectedStatus = (s?: string) => s === "hired" || s === "in_process" || s === "selected";
    const fSelected = fCands.filter((c) => selectedStatus(c.status));
    const pSelected = pCands.filter((c) => selectedStatus(c.status));
    const selectedDelta = pctDelta(fSelected.length, pSelected.length);

    const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
    const dayIdxToName = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    const dMap = Object.fromEntries(days.map((d) => [d, { name: d, submissions: 0, interviews: 0 }]));

    fCands.forEach((c) => {
      if (c.created_at) {
        const nm = dayIdxToName[new Date(c.created_at).getDay()];
        if (dMap[nm]) dMap[nm].submissions += 1;
      }
    });
    fInts.forEach((i) => {
      const dt = i.scheduled_at || i.created_at;
      if (dt) {
        const nm = dayIdxToName[new Date(dt).getDay()];
        if (dMap[nm]) dMap[nm].interviews += 1;
      }
    });

    return {
      isScopedToVendor: useScoped,
      scopedCounts: {
        openJobsCount,
        submissions: fCands.length,
        interviews: fInts.length,
        selected: fSelected.length,
        recruitersCount,
      },
      chartData: days.map((d) => dMap[d]),
      metrics: [
        {
          title: vendorTaggedJobs.length > 0 ? "Assigned Postings" : "Open Postings",
          value: openJobsCount.toString(),
          icon: Briefcase,
          trend: jobsDelta.label,
          positive: jobsDelta.positive,
          color: "text-blue-600",
          bg: "bg-blue-50",
          href: "/dashboard/vendor/postings",
        },
        {
          title: "Profiles Submitted",
          value: fCands.length.toString(),
          icon: Users,
          trend: candsDelta.label,
          positive: candsDelta.positive,
          color: "text-indigo-600",
          bg: "bg-indigo-50",
          href: "/dashboard/vendor/profiles",
        },
        {
          title: "Interviews Scheduled",
          value: fInts.length.toString(),
          icon: CalendarClock,
          trend: intsDelta.label,
          positive: intsDelta.positive,
          color: "text-amber-600",
          bg: "bg-amber-50",
          href: "/dashboard/vendor/profiles",
        },
        {
          title: "Profiles Selected",
          value: fSelected.length.toString(),
          icon: UserCheck,
          trend: selectedDelta.label,
          positive: selectedDelta.positive,
          color: "text-emerald-600",
          bg: "bg-emerald-50",
          href: "/dashboard/vendor/profiles",
        },
      ],
    };
  }, [fromDate, toDate, jobs, candidates, interviews, assignedJobIds, vendorCtx, recruitersCount]);

  return (
    <div className="space-y-6 pb-8">
      {/* Header & Date Filter */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h2 className="text-3xl font-bold font-heading text-slate-800 tracking-tight">
              Vendor Dashboard
            </h2>
            {vendorCtx?.companyName && (
              <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-primary/10 text-primary border border-primary/20">
                {vendorCtx.companyName}
              </span>
            )}
          </div>
          <p className="text-slate-900 mt-1 text-sm">
            {isScopedToVendor
              ? `How your agency is doing on the jobs given to you (${recruitersCount} active recruiters).`
              : `Showing shared open jobs and submissions (${recruitersCount} recruiters set up).`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 bg-white p-2.5 rounded-2xl border border-slate-200 shadow-sm">
          <div className="flex items-center gap-2 px-2">
            <Calendar className="w-4 h-4 text-slate-900" />
            <span className="text-xs font-bold text-slate-900 uppercase tracking-wider">From</span>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="text-xs font-semibold text-slate-700 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 outline-none focus:ring-2 focus:ring-primary/20"
            />
          </div>
          <div className="flex items-center gap-2 px-2">
            <span className="text-xs font-bold text-slate-900 uppercase tracking-wider">To</span>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="text-xs font-semibold text-slate-700 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 outline-none focus:ring-2 focus:ring-primary/20"
            />
          </div>
          <button
            onClick={() => void loadDashboard()}
            disabled={isLoading}
            className="flex items-center justify-center w-9 h-9 bg-primary text-white rounded-xl hover:bg-primary/90 transition-colors shadow-sm disabled:opacity-60"
            title="Refresh Dashboard"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="flex items-center gap-2 px-4 py-3 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-sm font-medium">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Gemini AI summary */}
      <AdminBriefingCard
        title="Summary of your submissions"
        subtitle="A short summary of the jobs given to you, your recruiters' workload and candidate results"
        scope="vendor_dashboard"
        summaryData={{
          agency: vendorCtx?.companyName || "Vendor Agency",
          dateRange: { fromDate, toDate },
          isScopedToVendor,
          counts: scopedCounts,
          dailyFlow: chartData,
          recentSignals: recentActivity.slice(0, 4).map((a) => withoutPeople(a.description)),
        }}
      />

      <AgencyReportCard vendorId={vendorCtx?.vendorId ?? null} agency={vendorCtx?.companyName || ""} />

      {/* Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        {metrics.map((metric, idx) => (
          <motion.div
            key={metric.title}
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: idx * 0.05 }}
            onClick={() => navigate(metric.href)}
            className="bg-white rounded-3xl border border-slate-100 shadow-sm p-6 flex flex-col justify-between cursor-pointer hover:shadow-md hover:border-primary/20 transition-all group"
          >
            <div className="flex items-center justify-between mb-4">
              <div className={`w-12 h-12 rounded-2xl ${metric.bg} flex items-center justify-center`}>
                <metric.icon className={`w-6 h-6 ${metric.color}`} />
              </div>
              <span
                className={`inline-flex items-center gap-1 text-xs font-bold px-2.5 py-1 rounded-full ${
                  metric.positive ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-600"
                }`}
              >
                {metric.positive ? <TrendingUp className="w-3.5 h-3.5" /> : <TrendingDown className="w-3.5 h-3.5" />}
                {metric.trend}
              </span>
            </div>
            <div>
              <h3 className="text-3xl font-bold text-slate-800 tracking-tight">
                {isLoading ? "—" : metric.value}
              </h3>
              <p className="text-sm font-medium text-slate-900 mt-1 flex items-center justify-between">
                <span>{metric.title}</span>
                <ArrowRight className="w-3.5 h-3.5 opacity-0 group-hover:opacity-100 text-primary transition-opacity" />
              </p>
            </div>
          </motion.div>
        ))}
      </div>

      {/* Main Content Split */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Submission & Interview Trend Chart */}
        <div className="lg:col-span-2 bg-white rounded-3xl border border-slate-100 shadow-sm p-6 flex flex-col">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h3 className="text-lg font-bold text-slate-800">Submissions and interviews over time</h3>
              <p className="text-xs text-slate-900 mt-0.5">
                Day-of-week distribution across {fromDate} – {toDate}
              </p>
            </div>
            <button
              onClick={() => navigate("/dashboard/vendor/profiles")}
              className="min-h-7 py-1 px-3 text-xs inline-flex items-center gap-1.5 rounded-xl bg-primary/5 hover:bg-primary/10 text-primary font-bold transition-colors"
            >
              <UserPlus className="w-3.5 h-3.5" />
              Submit Profile
            </button>
          </div>

          <div className="h-[290px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData} margin={{ top: 10, right: 16, left: -16, bottom: 0 }}>
                <defs>
                  <linearGradient id="vendorSubGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#6366f1" stopOpacity={0.25} />
                    <stop offset="95%" stopColor="#6366f1" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="vendorIntGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10b981" stopOpacity={0.25} />
                    <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: "#0f172a", fontSize: 12 }} />
                <YAxis allowDecimals={false} axisLine={false} tickLine={false} tick={{ fill: "#0f172a", fontSize: 12 }} />
                <Tooltip
                  contentStyle={{
                    borderRadius: "14px",
                    border: "1px solid #e2e8f0",
                    boxShadow: "0 10px 25px -5px rgba(0,0,0,0.08)",
                    fontSize: "12px",
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="submissions"
                  name="Profiles Submitted"
                  stroke="#6366f1"
                  strokeWidth={2.5}
                  fillOpacity={1}
                  fill="url(#vendorSubGrad)"
                />
                <Area
                  type="monotone"
                  dataKey="interviews"
                  name="Interviews Scheduled"
                  stroke="#10b981"
                  strokeWidth={2.5}
                  fillOpacity={1}
                  fill="url(#vendorIntGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Recent Activity Feed */}
        <div className="bg-white rounded-3xl border border-slate-100 shadow-sm p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-slate-800">Recent Activity</h3>
              <span className="text-xs font-semibold text-slate-900">Live feed</span>
            </div>

            {isLoading ? (
              <div className="space-y-3">
                {[1, 2, 3, 4].map((n) => (
                  <div key={n} className="h-14 rounded-2xl bg-slate-100 animate-pulse" />
                ))}
              </div>
            ) : recentActivity.length === 0 ? (
              <div className="py-12 text-center border border-dashed border-slate-200 rounded-2xl">
                <Clock className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                <p className="text-sm font-semibold text-slate-900">No recent activity logged</p>
                <p className="text-xs text-slate-900 mt-1">
                  Submissions and recruiter updates will appear here.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {recentActivity.slice(0, 6).map((item) => (
                  <div
                    key={item.id}
                    className="p-3 rounded-2xl bg-slate-50/70 border border-slate-100 hover:bg-slate-50 transition-colors"
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-primary">
                        {(item.action_type || "update").replace(/_/g, " ")}
                      </span>
                      <span className="text-[11px] font-medium text-slate-900 shrink-0">
                        {formatRelativeTime(item.created_at)}
                      </span>
                    </div>
                    <p className="text-xs text-slate-700 font-medium line-clamp-2">
                      {item.description}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>

          <button
            onClick={() => navigate("/dashboard/vendor/notifications")}
            className="min-h-9 py-1.5 px-4 text-sm w-full mt-6 font-bold text-primary bg-primary/5 hover:bg-primary/10 rounded-xl transition-colors flex items-center justify-center gap-1.5"
          >
            View All Activity
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
