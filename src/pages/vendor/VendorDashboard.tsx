import { viewLink } from "../../components/QuickView";
import { useState, useEffect, useMemo, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import {
  Briefcase,
  Users,
  CalendarClock,
  UserCheck,
  RefreshCw,
  CalendarDays,
  MessageSquareWarning,
  FolderX,
  Hourglass,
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
import { HelperGroup } from "../../components/AccountManagerAITools";
import { DateBar, NeedsToday, NumberCard, changeWords } from "../../components/AgencyDashboardBits";

const BASE = "/dashboard/vendor";
const DAY = 86400000;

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
        supabase.from("jobs").select("id, job_code, title, status, created_at, ends_on"),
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
    // The numbers fall back to everyone when the agency has no candidates of its own yet; the lists follow.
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
    const pctDelta = (curr: number, prev: number) => ({ label: changeWords(curr, prev) });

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
    const rg = { from: fromDate, to: toDate, mine: vendorTaggedCands.length > 0 };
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

    const selectedStatus = (s?: string) => s === "hired" || s === "selected";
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
          title: vendorTaggedJobs.length > 0 ? "Jobs Given to You" : "Open Jobs",
          value: openJobsCount,
          icon: Briefcase,
          trend: jobsDelta.label,
          color: "text-blue-600",
          bg: "bg-blue-50",
          href: "/dashboard/vendor/postings",
        },
        {
          title: "Candidates Sent",
          value: fCands.length,
          icon: Users,
          trend: candsDelta.label,
          color: "text-indigo-600",
          bg: "bg-indigo-50",
          href: viewLink("/dashboard/vendor/profiles", "added", rg),
        },
        {
          title: "Interviews Booked",
          value: fInts.length,
          icon: CalendarClock,
          trend: intsDelta.label,
          color: "text-amber-600",
          bg: "bg-amber-50",
          href: viewLink("/dashboard/vendor/profiles", "booked", rg),
        },
        {
          title: "Candidates Selected",
          value: fSelected.length,
          icon: UserCheck,
          trend: selectedDelta.label,
          color: "text-emerald-600",
          bg: "bg-emerald-50",
          href: viewLink("/dashboard/vendor/profiles", "selected", rg),
        },
      ],
    };
  }, [fromDate, toDate, jobs, candidates, interviews, assignedJobIds, vendorCtx, recruitersCount]);

  // What is waiting on the agency right now, whatever dates are picked.
  const needs = useMemo(() => {
    const own = (c: any) =>
      (vendorCtx?.vendorId && c.vendor_id === vendorCtx.vendorId) ||
      (vendorCtx?.companyName && (c.vendor_source || "").toLowerCase().includes(vendorCtx.companyName.toLowerCase()));
    const myCands = candidates.filter(own);
    const myIds = new Set(myCands.map((c) => c.id));
    const myInts = interviews.filter((i) => myIds.has(i.candidate_id));
    const todayStr = toLocalDateString(new Date());
    const today = myInts.filter((i) => i.scheduled_at && toLocalDateString(new Date(i.scheduled_at)) === todayStr && i.status !== "cancelled").length;
    const waiting = myInts.filter((i) => i.status === "completed" && i.rating == null).length;
    const sentCodes = new Set(myCands.map((c) => c.job_code).filter(Boolean));
    const isOpen = (j: any) => ["active", "open"].includes((j.status || "Active").toLowerCase());
    const given = jobs.filter((j) => assignedJobIds.has(j.id) && isOpen(j));
    const empty = given.filter((j) => !sentCodes.has(j.job_code)).length;
    const soon = given.filter((j) => j.ends_on && Date.parse(j.ends_on) >= Date.now() - DAY && Date.parse(j.ends_on) <= Date.now() + 7 * DAY).length;
    return [
      { key: "today", icon: CalendarDays, count: today, text: today === 1 ? "interview today" : "interviews today", button: "See Candidates", to: viewLink(`${BASE}/profiles`, "today", { mine: true }), tone: "blue" as const },
      { key: "waiting", icon: MessageSquareWarning, count: waiting, text: waiting === 1 ? "interview is done but feedback has not come in" : "interviews are done but feedback has not come in", button: "See Candidates", to: viewLink(`${BASE}/profiles`, "feedback-due", { mine: true }), tone: "amber" as const },
      { key: "empty", icon: FolderX, count: empty, text: empty === 1 ? "job given to you has no candidates sent yet" : "jobs given to you have no candidates sent yet", button: "See Jobs", to: viewLink(`${BASE}/postings`, "no-candidates"), tone: "rose" as const },
      { key: "soon", icon: Hourglass, count: soon, text: soon === 1 ? "job closes within 7 days" : "jobs close within 7 days", button: "See Jobs", to: viewLink(`${BASE}/postings`, "closing-soon"), tone: "amber" as const },
    ];
  }, [candidates, interviews, jobs, assignedJobIds, vendorCtx]);

  return (
    <div className="w-full space-y-6 pb-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-2xl font-bold font-heading text-foreground">Dashboard</h1>
            {vendorCtx?.companyName && (
              <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-blue-50 text-brand-strong border border-primary/20">{vendorCtx.companyName}</span>
            )}
          </div>
          <p className="text-slate-900 mt-1 text-sm">
            {isScopedToVendor
              ? `How your agency is doing on the jobs given to you (${recruitersCount} recruiters).`
              : `Showing shared open jobs and candidates (${recruitersCount} recruiters set up).`}
          </p>
        </div>
        <button
          onClick={() => void loadDashboard()}
          disabled={isLoading}
          className="self-start md:self-auto w-9 h-9 flex items-center justify-center bg-white border border-slate-200 text-slate-900 rounded-xl hover:bg-slate-50 transition-colors shadow-sm disabled:opacity-60"
          title="Reload"
          aria-label="Reload"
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

      <NeedsToday items={needs} loading={isLoading} />

      <HelperGroup>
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
        {metrics.map((metric) => (
          <div key={metric.title} className="contents">
            <NumberCard
              title={metric.title}
              value={metric.value}
              note={metric.trend}
              icon={metric.icon}
              color={metric.color}
              bg={metric.bg}
              loading={isLoading}
              onOpen={() => navigate(metric.href)}
            />
          </div>
        ))}
      </div>

      {/* Main Content Split */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Submission & Interview Trend Chart */}
        <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 shadow-sm p-6 flex flex-col">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h2 className="text-lg font-bold text-slate-900">Candidates and Interviews by Day</h2>
              <p className="text-xs text-slate-900 mt-0.5">Which days of the week are busiest{fromDate || toDate ? ` (${fromDate || "start"} to ${toDate || "today"})` : ""}.</p>
            </div>
            <button
              onClick={() => navigate("/dashboard/vendor/profiles")}
              className="min-h-7 py-1 px-3 text-xs inline-flex items-center gap-1.5 rounded-xl bg-primary/5 hover:bg-primary/10 text-primary font-bold transition-colors"
            >
              <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
              Send Candidate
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
                <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: "#262626", fontSize: 12 }} />
                <YAxis allowDecimals={false} axisLine={false} tickLine={false} tick={{ fill: "#262626", fontSize: 12 }} />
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
                  name="Candidates Sent"
                  stroke="#6366f1"
                  strokeWidth={2.5}
                  fillOpacity={1}
                  fill="url(#vendorSubGrad)"
                />
                <Area
                  type="monotone"
                  dataKey="interviews"
                  name="Interviews Booked"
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
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold text-slate-900">Recent Activity</h2>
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
                      <span className="text-xs font-bold text-brand-strong capitalize">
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
