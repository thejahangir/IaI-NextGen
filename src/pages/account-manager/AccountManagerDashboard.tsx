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
  Briefcase,
  Loader2,
  ArrowRight,
  CheckCircle2,
  Inbox,
} from "lucide-react";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  BarChart,
  Bar,
  Legend,
} from "recharts";
import { motion } from "motion/react";
import { supabase, toLocalDateString, unwrapRel } from "../../../lib/supabase";
import { AdminBriefingCard } from "../../components/SuperAdminAIComponents";
import { ClientsNeedMeCard, HelperGroup, loadNeedsToday } from "../../components/AccountManagerAITools";
import { useAuth } from "../../lib/auth";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;

type MetricItem = {
  title: string;
  value: string;
  icon: ElementType;
  trend: string;
  positive: boolean;
  href: string;
};

function calcTrend(current: number, previous: number): { trend: string; positive: boolean } {
  if (previous === 0) {
    if (current === 0) return { trend: "0.0%", positive: true };
    return { trend: "+100.0%", positive: true };
  }
  const pct = ((current - previous) / previous) * 100;
  return { trend: `${pct >= 0 ? "+" : ""}${pct.toFixed(1)}%`, positive: pct >= 0 };
}

function getDefaultRange() {
  const end = new Date();
  const start = new Date();
  start.setDate(end.getDate() - 14);
  return {
    startDate: toLocalDateString(start),
    endDate: toLocalDateString(end),
  };
}

const QUICK_RANGES = [
  { label: "Today", days: 0 },
  { label: "This Week", days: -1 },
  { label: "This Month", days: -2 },
  { label: "Last 30 Days", days: 30 },
] as const;

/** Start and end dates for a quick choice. -1 = since Monday, -2 = since the 1st of the month. */
function quickRange(days: number) {
  const end = new Date();
  const start = new Date();
  if (days === -1) start.setDate(end.getDate() - ((end.getDay() + 6) % 7));
  else if (days === -2) start.setDate(1);
  else start.setDate(end.getDate() - days);
  return { startDate: toLocalDateString(start), endDate: toLocalDateString(end) };
}

/** Shown in place of a chart that has nothing to draw. */
function ChartEmpty({ text }: { text: string }) {
  return (
    <div className="h-full flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-slate-200 text-center px-4">
      <Inbox className="w-8 h-8 text-slate-400" aria-hidden="true" />
      <p className="text-sm font-medium text-slate-900">{text}</p>
      <p className="text-xs text-slate-900">Try a wider date range above.</p>
    </div>
  );
}

type NeedsToday = Awaited<ReturnType<typeof loadNeedsToday>>;

export default function AccountManagerDashboard() {
  const { user } = useAuth();
  const [needs, setNeeds] = useState<NeedsToday | null>(null);
  const [needsError, setNeedsError] = useState(false);

  useEffect(() => {
    let live = true;
    loadNeedsToday(user?.email)
      .then((n) => live && setNeeds(n))
      .catch(() => live && setNeedsError(true));
    return () => {
      live = false;
    };
  }, [user?.email]);

  const navigate = useNavigate();
  const defaults = getDefaultRange();
  const [draftRange, setDraftRange] = useState(defaults);
  const [appliedRange, setAppliedRange] = useState(defaults);
  const [loading, setLoading] = useState(true);

  const [metrics, setMetrics] = useState<MetricItem[]>([
    { title: "Profiles Added", value: "0", icon: Users, trend: "0.0%", positive: true, href: "/dashboard/account-manager/company/all-profiles" },
    { title: "Interviews Scheduled", value: "0", icon: CalendarPlus, trend: "0.0%", positive: true, href: "/dashboard/account-manager/company/all-profiles" },
    { title: "Interviews Rated", value: "0", icon: Star, trend: "0.0%", positive: true, href: "/dashboard/account-manager/company/view-rating" },
    { title: "Self-Registered Candidates", value: "0", icon: UserPlus, trend: "0.0%", positive: true, href: "/dashboard/account-manager/company/add-profiles" },
    { title: "Companies Added", value: "0", icon: Building, trend: "0.0%", positive: true, href: "/dashboard/account-manager/company/profiles-dashboard" },
    { title: "Rejected Candidates", value: "0", icon: UserX, trend: "0.0%", positive: true, href: "/dashboard/account-manager/company/all-profiles" },
    { title: "Escalations", value: "0", icon: AlertOctagon, trend: "0.0%", positive: true, href: "/dashboard/account-manager/client-escalation" },
    { title: "Today's Interviews", value: "0", icon: CalendarClock, trend: "Today", positive: true, href: "/dashboard/account-manager/company/all-profiles" },
  ]);

  const [escalationData, setEscalationData] = useState(
    WEEKDAYS.map((name) => ({ name, escalated: 0, resolved: 0 }))
  );
  const [companyData, setCompanyData] = useState<{ name: string; profiles: number }[]>([]);

  const loadMetrics = useCallback(async (startStr: string, endStr: string) => {
    if (!supabase) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const startObj = new Date(`${startStr}T00:00:00`);
    const endObj = new Date(`${endStr}T23:59:59.999`);
    const spanDays = Math.max(1, Math.round((endObj.getTime() - startObj.getTime()) / (1000 * 60 * 60 * 24)));
    const prevEndObj = new Date(startObj.getTime() - 1);
    const prevStartObj = new Date(startObj);
    prevStartObj.setDate(prevStartObj.getDate() - spanDays);

    const startIso = startObj.toISOString();
    const endIso = endObj.toISOString();
    const prevStartIso = prevStartObj.toISOString();
    const todayStr = toLocalDateString(new Date());
    const todayStart = new Date(`${todayStr}T00:00:00`).toISOString();
    const todayEnd = new Date(`${todayStr}T23:59:59.999`).toISOString();
    const queryMinIso = prevStartIso < todayStart ? prevStartIso : todayStart;
    const queryMaxIso = endIso > todayEnd ? endIso : todayEnd;

    const [candRes, intvRes, compRes, escRes] = await Promise.all([
      supabase
        .from("candidates")
        .select("id, registration_source, status, created_at, company:companies(name)")
        .gte("created_at", prevStartIso)
        .lte("created_at", endIso),
      supabase
        .from("interviews")
        .select("id, scheduled_at, status, rating")
        .gte("scheduled_at", queryMinIso)
        .lte("scheduled_at", queryMaxIso),
      supabase
        .from("companies")
        .select("id, created_at")
        .gte("created_at", prevStartIso)
        .lte("created_at", endIso),
      supabase
        .from("client_escalations")
        .select("id, status, created_at")
        .gte("created_at", prevStartIso)
        .lte("created_at", endIso),
    ]);

    const allCands = candRes.data ?? [];
    const allIntvs = intvRes.data ?? [];
    const allComps = compRes.data ?? [];
    const allEscs = escRes.data ?? [];

    const prevEndIso = prevEndObj.toISOString();
    const cands = allCands.filter((c) => c.created_at >= startIso && c.created_at <= endIso);
    const prevCands = allCands.filter((c) => c.created_at >= prevStartIso && c.created_at <= prevEndIso);
    const inRangeIntvs = allIntvs.filter((i) => i.scheduled_at >= startIso && i.scheduled_at <= endIso);
    const prevIntvs = allIntvs.filter((i) => i.scheduled_at >= prevStartIso && i.scheduled_at <= prevEndIso);
    const ratedIntvs = inRangeIntvs.filter((i) => i.rating !== null);
    const prevRatedIntvs = prevIntvs.filter((i) => i.rating !== null);
    const selfReg = cands.filter((c) => c.registration_source === "self_registered");
    const prevSelfReg = prevCands.filter((c) => c.registration_source === "self_registered");
    const comps = allComps.filter((c) => c.created_at >= startIso && c.created_at <= endIso);
    const prevComps = allComps.filter((c) => c.created_at >= prevStartIso && c.created_at <= prevEndIso);
    const rejected = cands.filter((c) => c.status === "rejected");
    const prevRejected = prevCands.filter((c) => c.status === "rejected");
    const escs = allEscs.filter((e) => e.created_at >= startIso && e.created_at <= endIso);
    const prevEscs = allEscs.filter((e) => e.created_at >= prevStartIso && e.created_at <= prevEndIso);
    const todayIntvs = allIntvs.filter((i) => i.scheduled_at >= todayStart && i.scheduled_at <= todayEnd);
    const rejTrend = calcTrend(rejected.length, prevRejected.length);
    const escTrend = calcTrend(escs.length, prevEscs.length);

    setMetrics([
      { title: "Profiles Added", value: cands.length.toLocaleString(), icon: Users, ...calcTrend(cands.length, prevCands.length), href: "/dashboard/account-manager/company/all-profiles" },
      { title: "Interviews Scheduled", value: inRangeIntvs.length.toLocaleString(), icon: CalendarPlus, ...calcTrend(inRangeIntvs.length, prevIntvs.length), href: "/dashboard/account-manager/company/all-profiles" },
      { title: "Interviews Rated", value: ratedIntvs.length.toLocaleString(), icon: Star, ...calcTrend(ratedIntvs.length, prevRatedIntvs.length), href: "/dashboard/account-manager/company/view-rating" },
      { title: "Self-Registered Candidates", value: selfReg.length.toLocaleString(), icon: UserPlus, ...calcTrend(selfReg.length, prevSelfReg.length), href: "/dashboard/account-manager/company/add-profiles" },
      { title: "Companies Added", value: comps.length.toLocaleString(), icon: Building, ...calcTrend(comps.length, prevComps.length), href: "/dashboard/account-manager/company/profiles-dashboard" },
      { title: "Rejected Candidates", value: rejected.length.toLocaleString(), icon: UserX, trend: rejTrend.trend, positive: !rejTrend.positive || rejected.length === 0, href: "/dashboard/account-manager/company/all-profiles" },
      { title: "Escalations", value: escs.length.toLocaleString(), icon: AlertOctagon, trend: escTrend.trend, positive: !escTrend.positive || escs.length === 0, href: "/dashboard/account-manager/client-escalation" },
      { title: "Today's Interviews", value: todayIntvs.length.toLocaleString(), icon: CalendarClock, trend: "Today", positive: true, href: "/dashboard/account-manager/company/all-profiles" },
    ]);

    const escBuckets: Record<(typeof WEEKDAYS)[number], { escalated: number; resolved: number }> = {
      Mon: { escalated: 0, resolved: 0 },
      Tue: { escalated: 0, resolved: 0 },
      Wed: { escalated: 0, resolved: 0 },
      Thu: { escalated: 0, resolved: 0 },
      Fri: { escalated: 0, resolved: 0 },
      Sat: { escalated: 0, resolved: 0 },
      Sun: { escalated: 0, resolved: 0 },
    };

    for (const esc of escs) {
      const jsDay = new Date(esc.created_at).getDay();
      const label = WEEKDAYS[jsDay === 0 ? 6 : jsDay - 1];
      escBuckets[label].escalated += 1;
      if (esc.status === "resolved") escBuckets[label].resolved += 1;
    }
    setEscalationData(WEEKDAYS.map((name) => ({ name, ...escBuckets[name] })));

    const countsByCompany = new Map<string, number>();
    for (const c of cands as any[]) {
      const comp = unwrapRel<{ name: string }>(c.company);
      const cName = comp?.name ?? "Direct";
      countsByCompany.set(cName, (countsByCompany.get(cName) ?? 0) + 1);
    }
    setCompanyData(
      Array.from(countsByCompany.entries())
        .map(([name, profiles]) => ({ name, profiles }))
        .sort((a, b) => b.profiles - a.profiles)
        .slice(0, 6)
    );
    setLoading(false);
  }, []);

  useEffect(() => {
    loadMetrics(appliedRange.startDate, appliedRange.endDate);
  }, [appliedRange.startDate, appliedRange.endDate, loadMetrics]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h2 className="text-3xl font-bold font-heading text-foreground tracking-tight flex items-center gap-3">
            Account Manager Dashboard
            {loading && <Loader2 className="w-5 h-5 animate-spin text-primary" />}
          </h2>
          <p className="text-muted-foreground mt-1">See your accounts, escalations and results.</p>
        </div>
      </div>

      {/* Needs You Today: plain counts, each opening the page that fixes it */}
      <section aria-labelledby="needs-title" className="bg-white p-5 rounded-2xl border border-border/50 shadow-sm">
        <h3 id="needs-title" className="text-lg font-bold font-heading">Needs You Today</h3>
        {needsError ? (
          <p role="alert" className="mt-2 text-sm text-rose-600">These counts could not be loaded. Check your connection and refresh the page.</p>
        ) : !needs ? (
          <p className="mt-2 text-sm text-slate-900 flex items-center gap-2"><Loader2 className="w-4 h-4 animate-spin text-primary" /> Checking...</p>
        ) : needs.openComplaints + needs.emptyJobs + needs.todayInterviews + needs.noInterviewer === 0 ? (
          <p className="mt-2 text-sm font-medium text-emerald-700 flex items-center gap-2"><CheckCircle2 className="w-4 h-4" /> Nothing needs you right now.</p>
        ) : (
          <ul className="mt-3 flex flex-wrap gap-3">
            {[
              { n: needs.openComplaints, one: "open complaint", many: "open complaints", to: "/dashboard/account-manager/client-escalation", action: "See Complaints", icon: AlertOctagon, tone: "text-rose-600 bg-rose-50" },
              { n: needs.emptyJobs, one: "open job with no candidates", many: "open jobs with no candidates", to: "/dashboard/account-manager/postings", action: "Find Candidates", icon: Briefcase, tone: "text-amber-700 bg-amber-50" },
              { n: needs.noInterviewer, one: "interview with no interviewer yet", many: "interviews with no interviewer yet", to: "/dashboard/account-manager/company/all-profiles", action: "See Interviews", icon: UserX, tone: "text-amber-700 bg-amber-50" },
              { n: needs.todayInterviews, one: "interview today", many: "interviews today", to: "/dashboard/account-manager/company/all-profiles", action: "See Today", icon: CalendarClock, tone: "text-brand-strong bg-blue-50" },
            ]
              .filter((x) => x.n > 0)
              .map((x) => (
                <li key={x.one} className="flex-1 min-w-[260px] max-w-[520px] rounded-xl border border-slate-200 p-3 flex items-center gap-3">
                  <span className={`p-2 rounded-lg shrink-0 ${x.tone}`}><x.icon className="w-4 h-4" /></span>
                  <p className="flex-1 min-w-0 text-sm text-slate-900">
                    <span className="font-bold">{x.n}</span> {x.n === 1 ? x.one : x.many}
                  </p>
                  <button
                    type="button"
                    onClick={() => navigate(x.to)}
                    className="min-h-7 py-1 px-3 text-xs shrink-0 inline-flex items-center gap-1 rounded-xl font-bold bg-blue-50 text-brand-strong hover:bg-blue-100 transition-colors"
                  >
                    {x.action} <ArrowRight className="w-3 h-3" />
                  </button>
                </li>
              ))}
          </ul>
        )}
      </section>

      {/* Date Range Section */}
      <div className="bg-white p-5 rounded-2xl border border-border/50 shadow-sm flex flex-col xl:flex-row items-start xl:items-center justify-between gap-4">
        <div>
          <h3 className="text-lg font-bold font-heading">Dates</h3>
          <p className="text-sm text-muted-foreground">Showing {appliedRange.startDate} to {appliedRange.endDate}.</p>
          <div className="flex flex-wrap gap-2 mt-2" role="group" aria-label="Quick Dates">
            {QUICK_RANGES.map((q) => {
              const r = quickRange(q.days);
              const on = r.startDate === appliedRange.startDate && r.endDate === appliedRange.endDate;
              return (
                <button
                  key={q.label}
                  type="button"
                  aria-pressed={on}
                  onClick={() => {
                    setDraftRange(r);
                    setAppliedRange(r);
                  }}
                  className={`min-h-7 py-1 px-3 text-xs rounded-xl font-bold border transition-colors ${on ? "bg-primary text-primary-foreground border-primary" : "bg-white text-slate-900 border-slate-200 hover:border-primary/50"}`}
                >
                  {q.label}
                </button>
              );
            })}
          </div>
        </div>
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
          <div className="flex items-center bg-slate-50 border border-border/50 rounded-xl px-3 py-2 transition-all hover:border-primary/50 focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/20">
            <Calendar className="w-4 h-4 text-primary mr-3" />
            <input
              type="date"
              className="text-sm border-none outline-none bg-transparent text-foreground font-semibold cursor-pointer w-32"
              value={draftRange.startDate}
              onChange={(e) => setDraftRange((p) => ({ ...p, startDate: e.target.value }))}
            />
            <span className="mx-2 text-muted-foreground font-medium text-sm">to</span>
            <input
              type="date"
              className="text-sm border-none outline-none bg-transparent text-foreground font-semibold cursor-pointer w-32"
              value={draftRange.endDate}
              onChange={(e) => setDraftRange((p) => ({ ...p, endDate: e.target.value }))}
            />
          </div>
          <button
            onClick={() => setAppliedRange({ ...draftRange })}
            className="min-h-9 py-1.5 px-4 text-sm self-center whitespace-nowrap shrink-0 bg-primary text-primary-foreground font-bold rounded-xl shadow-sm hover:bg-primary/90 transition-all hover:shadow-md active:scale-95"
          >
            Apply Filter
          </button>
        </div>
      </div>

      <HelperGroup>
      <AdminBriefingCard
        title="Summary of your accounts"
        subtitle="A short summary of how your clients are doing, how fast escalations are solved, and what to do first."
        scope="Account Manager Executive Dashboard"
        summaryData={{
          dateRange: appliedRange,
          metrics: metrics.map((m) => ({ label: m.title, value: m.value, trend: m.trend })),
          topCompanies: companyData,
          escalationTrend: escalationData,
        }}
        buttonLabel="Get Summary"
        onActionClick={(act) => {
          const low = act.toLowerCase();
          if (low.includes("escalat")) navigate("/dashboard/account-manager/client-escalation");
          else if (low.includes("rating") || low.includes("score")) navigate("/dashboard/account-manager/company/view-rating");
          else if (low.includes("post") || low.includes("job")) navigate("/dashboard/account-manager/postings");
          else navigate("/dashboard/account-manager/company/profiles-dashboard");
        }}
      />

      <ClientsNeedMeCard />
      </HelperGroup>

      {/* Metrics Grid: each card opens the page with those records */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
        {metrics.map((metric, i) => (
          <motion.button
            type="button"
            key={metric.title}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.05 }}
            onClick={() => navigate(metric.href)}
            aria-label={`${metric.title}: ${loading ? "loading" : metric.value}. Open`}
            className="text-left bg-white p-5 rounded-2xl border border-border/50 shadow-sm hover:shadow-lg hover:-translate-y-1 hover:border-brand/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 transition-all duration-300 relative overflow-hidden group cursor-pointer"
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
                {metric.positive ? <ArrowUpRight className="w-3 h-3" /> : <ArrowDownRight className="w-3 h-3" />}
                {metric.trend}
              </div>
            </div>
            <div>
              <h3 className="text-3xl font-black font-heading text-foreground tracking-tight">
                {loading ? "—" : metric.value}
              </h3>
              <p className="text-sm font-medium text-muted-foreground mt-1 flex items-center justify-between gap-2">
                {metric.title}
                <ArrowRight className="w-4 h-4 text-brand-strong opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity shrink-0" aria-hidden="true" />
              </p>
            </div>
          </motion.button>
        ))}
      </div>

      <div className="grid lg:grid-cols-2 gap-6 mt-6">
        {/* Escalations Chart Section */}
        <div className="bg-white rounded-2xl border border-border/50 shadow-sm p-6 hover:shadow-lg hover:border-brand/30 transition-all duration-300">
          <div className="mb-6">
            <h3 className="text-lg font-bold font-heading flex items-center gap-2">
              <AlertOctagon className="w-5 h-5 text-rose-500" />
              Complaints Raised and Solved
            </h3>
            <p className="text-sm text-muted-foreground">Complaints raised and solved on each day of the week</p>
          </div>
          <div className="h-[300px] w-full">
            {!loading && escalationData.every((d) => d.escalated === 0 && d.resolved === 0) ? (
              <ChartEmpty text="No complaints in these dates." />
            ) : (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={escalationData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="colorEscalated" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#f43f5e" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#f43f5e" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="colorResolved" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10b981" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e5e7eb" />
                <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: "#262626" }} dy={10} />
                <YAxis allowDecimals={false} axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: "#262626" }} />
                <Tooltip
                  contentStyle={{ borderRadius: "12px", border: "none", boxShadow: "0 10px 15px -3px rgb(0 0 0 / 0.1)" }}
                  cursor={{ stroke: "#e5e7eb", strokeWidth: 2, strokeDasharray: "5 5" }}
                />
                <Legend verticalAlign="top" height={36} iconType="circle" />
                <Area type="monotone" dataKey="resolved" name="Resolved" stroke="#10b981" strokeWidth={3} fillOpacity={1} fill="url(#colorResolved)" />
                <Area type="monotone" dataKey="escalated" name="Escalated" stroke="#f43f5e" strokeWidth={3} fillOpacity={1} fill="url(#colorEscalated)" />
              </AreaChart>
            </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Company Profiles Chart */}
        <div className="bg-white rounded-2xl border border-border/50 shadow-sm p-6 hover:shadow-lg hover:border-brand/30 transition-all duration-300">
          <div className="mb-6">
            <h3 className="text-lg font-bold font-heading flex items-center gap-2">
              <Briefcase className="w-5 h-5 text-primary" />
              Top Companies by Profiles Added
            </h3>
            <p className="text-sm text-muted-foreground">The clients with the most new profiles</p>
          </div>
          <div className="h-[300px] w-full">
            {!loading && companyData.length === 0 ? (
              <ChartEmpty text="No profiles were added in these dates." />
            ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={companyData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#e5e7eb" />
                <XAxis type="number" allowDecimals={false} axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: "#262626" }} />
                <YAxis dataKey="name" type="category" axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: "#262626" }} width={100} />
                <Tooltip
                  cursor={{ fill: "#f3f4f6" }}
                  contentStyle={{ borderRadius: "12px", border: "none", boxShadow: "0 10px 15px -3px rgb(0 0 0 / 0.1)" }}
                />
                <Bar dataKey="profiles" name="Profiles Added" fill="#3982EA" radius={[0, 6, 6, 0]} barSize={24} />
              </BarChart>
            </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
