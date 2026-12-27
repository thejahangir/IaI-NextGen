import { useState, useEffect, useMemo, type ComponentType } from "react";
import { useNavigate } from "react-router-dom";
import {
  Users,
  CalendarClock,
  Star,
  AlertTriangle,
  Clock,
  Briefcase,
  RefreshCw,
  Calendar,
  ArrowRight,
  CalendarDays,
  UserX,
  UserCheck,
  FolderX,
  CheckCircle2,
} from "lucide-react";
import { AreaChart, Area, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell, Legend } from "recharts";
import { supabase, toLocalDateString } from "../../../lib/supabase";
import { AdminBriefingCard } from "../../components/SuperAdminAIComponents";
import { TodayListCard } from "../../components/HiringTeamAITools";
import { HelperGroup } from "../../components/AccountManagerAITools";

const BASE = "/dashboard/antern-recruiter";
const COLORS = ["#94a3b8", "#8DB4F2", "#3982EA", "#10b981"];
const DAY = 86400000;

/** Start and end dates for a quick date button. */
function quickRange(kind: "today" | "week" | "month" | "30") {
  const now = new Date();
  const today = toLocalDateString(now);
  if (kind === "today") return [today, today];
  if (kind === "week") {
    const d = new Date(now);
    d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
    return [toLocalDateString(d), today];
  }
  if (kind === "month") return [toLocalDateString(new Date(now.getFullYear(), now.getMonth(), 1)), today];
  return [toLocalDateString(new Date(now.getTime() - 29 * DAY)), today];
}

const QUICK = [
  { id: "today", label: "Today" },
  { id: "week", label: "This Week" },
  { id: "month", label: "This Month" },
  { id: "30", label: "Last 30 Days" },
] as const;

export default function AnternRecruiterDashboard() {
  const navigate = useNavigate();
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [candidates, setCandidates] = useState<any[]>([]);
  const [interviews, setInterviews] = useState<any[]>([]);
  const [escalations, setEscalations] = useState<any[]>([]);
  const [jobs, setJobs] = useState<any[]>([]);
  const [apps, setApps] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState("");

  const loadDashboard = async () => {
    setIsLoading(true);
    setErrorMsg("");
    try {
      const [candRes, intRes, escRes, jobsRes, appsRes] = await Promise.all([
        supabase.from("candidates").select("id, status, job_code, created_at"),
        supabase.from("interviews").select("id, candidate_id, interviewer_id, status, scheduled_at, rating, created_at"),
        supabase.from("client_escalations").select("id, status, created_at"),
        supabase.from("jobs").select("id, job_code, status"),
        supabase.from("applications").select("id, job_id"),
      ]);
      if (candRes.error || intRes.error || escRes.error || jobsRes.error) {
        setErrorMsg("Could not load all the numbers. Please try again.");
      }
      setCandidates(candRes.data ?? []);
      setInterviews(intRes.data ?? []);
      setEscalations(escRes.data ?? []);
      setJobs(jobsRes.data ?? []);
      setApps(appsRes.error ? [] : appsRes.data ?? []);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void loadDashboard();
  }, []);

  const inRange = (iso?: string | null) => {
    if (!iso) return true;
    const d = toLocalDateString(new Date(iso));
    if (startDate && d < startDate) return false;
    if (endDate && d > endDate) return false;
    return true;
  };

  const { kpis, funnelData, timelineData } = useMemo(() => {
    const fCands = candidates.filter((c) => inRange(c.created_at));
    const fInts = interviews.filter((i) => inRange(i.scheduled_at || i.created_at));
    const fEscs = escalations.filter((e) => inRange(e.created_at));

    const scheduledCount = fInts.filter((i) => i.status === "scheduled" || i.status === "completed").length;
    const ratedCount = fInts.filter((i) => i.rating != null).length;
    const openEscCount = fEscs.filter((e) => e.status !== "resolved").length;
    const todayStr = toLocalDateString(new Date());
    const todaysCount = interviews.filter((i) => i.scheduled_at && toLocalDateString(new Date(i.scheduled_at)) === todayStr && i.status !== "cancelled").length;
    const completedCount = fInts.filter((i) => i.status === "completed").length;
    const selectedCount = fCands.filter((c) => c.status === "hired").length;

    // Compare with the same number of days just before.
    const endDt = endDate ? new Date(`${endDate}T23:59:59`) : new Date();
    const startDt = startDate ? new Date(`${startDate}T00:00:00`) : new Date(endDt.getTime() - 7 * DAY);
    const spanMs = Math.max(DAY, endDt.getTime() - startDt.getTime());
    const prevEnd = new Date(startDt.getTime() - 1);
    const prevStart = new Date(prevEnd.getTime() - spanMs);
    const within = (iso: string | null | undefined, a: Date, b: Date) => {
      if (!iso) return false;
      const t = new Date(iso).getTime();
      return t >= a.getTime() && t <= b.getTime();
    };
    const change = (curr: number, prev: number) => {
      if (prev === 0) return curr > 0 ? `${curr} new` : "No change";
      const diff = Math.round(((curr - prev) / prev) * 100);
      return diff === 0 ? "Same as before" : `${diff > 0 ? "Up" : "Down"} ${Math.abs(diff)}% on the days before`;
    };
    const count = (list: any[], test: (x: any) => boolean, key: (x: any) => string | null) => [
      list.filter((x) => test(x) && within(key(x), startDt, endDt)).length,
      list.filter((x) => test(x) && within(key(x), prevStart, prevEnd)).length,
    ] as const;
    const booked = (i: any) => i.status === "scheduled" || i.status === "completed";
    const [cNow, cBefore] = count(candidates, () => true, (c) => c.created_at);
    const [iNow, iBefore] = count(interviews, booked, (i) => i.scheduled_at || i.created_at);
    const [rNow, rBefore] = count(interviews, (i) => i.rating != null, (i) => i.scheduled_at || i.created_at);

    const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
    const tMap = Object.fromEntries(days.map((d) => [d, { name: d, interviews: 0, profiles: 0 }]));
    const dayIdxToName = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    fCands.forEach((c) => {
      if (c.created_at) tMap[dayIdxToName[new Date(c.created_at).getDay()]].profiles += 1;
    });
    fInts.forEach((i) => {
      const dt = i.scheduled_at || i.created_at;
      if (dt) tMap[dayIdxToName[new Date(dt).getDay()]].interviews += 1;
    });

    return {
      kpis: [
        { title: "Profiles Added", value: fCands.length, note: change(cNow, cBefore), icon: Users, color: "text-blue-600", bg: "bg-blue-50", to: `${BASE}/all-profiles` },
        { title: "Interviews Scheduled", value: scheduledCount, note: change(iNow, iBefore), icon: CalendarClock, color: "text-indigo-600", bg: "bg-indigo-50", to: `${BASE}/all-profiles` },
        { title: "Interviews Rated", value: ratedCount, note: change(rNow, rBefore), icon: Star, color: "text-amber-600", bg: "bg-amber-50", to: `${BASE}/all-profiles` },
        { title: "Open Complaints", value: openEscCount, note: openEscCount === 0 ? "None open" : openEscCount > 3 ? "Needs attention" : "A few open", icon: AlertTriangle, color: "text-rose-600", bg: "bg-rose-50", to: `${BASE}/postings` },
        { title: "Interviews Today", value: todaysCount, note: todaysCount === 0 ? "Nothing today" : "Booked for today", icon: Clock, color: "text-emerald-600", bg: "bg-emerald-50", to: `${BASE}/all-profiles` },
        { title: "Jobs", value: jobs.length, note: `${jobs.filter((j) => j.status === "Active").length} open`, icon: Briefcase, color: "text-purple-600", bg: "bg-purple-50", to: `${BASE}/postings` },
      ],
      funnelData: [
        { name: "Profiles Added", value: fCands.length },
        { name: "Scheduled", value: scheduledCount },
        { name: "Interviewed", value: completedCount },
        { name: "Selected", value: selectedCount },
      ],
      timelineData: days.map((d) => tMap[d]),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [candidates, interviews, escalations, jobs, startDate, endDate]);

  const needs = useMemo(() => {
    const now = Date.now();
    const todayStr = toLocalDateString(new Date());
    const todayInterviews = interviews.filter((i) => i.scheduled_at && toLocalDateString(new Date(i.scheduled_at)) === todayStr && i.status !== "cancelled").length;
    const noInterviewer = interviews.filter((i) => i.status === "scheduled" && !i.interviewer_id && i.scheduled_at && Date.parse(i.scheduled_at) > now).length;
    const undecided = new Set(candidates.filter((c) => c.status === "active" || c.status === "in_process").map((c) => c.id));
    const waiting = new Set(interviews.filter((i) => i.status === "completed" && i.rating != null && undecided.has(i.candidate_id)).map((i) => i.candidate_id)).size;
    const jobsWithApps = new Set(apps.map((a) => a.job_id));
    const codesWithPeople = new Set(candidates.map((c) => c.job_code).filter(Boolean));
    const emptyJobs = jobs.filter((j) => j.status === "Active" && !jobsWithApps.has(j.id) && !(j.job_code && codesWithPeople.has(j.job_code))).length;
    const openComplaints = escalations.filter((e) => e.status !== "resolved").length;
    return { todayInterviews, noInterviewer, waiting, emptyJobs, openComplaints };
  }, [interviews, candidates, apps, jobs, escalations]);

  const TONES: Record<string, string> = {
    blue: "bg-blue-50 text-brand-strong",
    amber: "bg-amber-50 text-amber-700",
    emerald: "bg-emerald-50 text-emerald-700",
    rose: "bg-rose-50 text-rose-700",
  };
  const needItems: { key: string; icon: ComponentType<{ className?: string }>; count: number; text: string; button: string; to: string; tone: string }[] = [
    { key: "today", icon: CalendarDays, count: needs.todayInterviews, text: needs.todayInterviews === 1 ? "interview today" : "interviews today", button: "See Candidates", to: `${BASE}/all-profiles`, tone: "blue" },
    { key: "nobody", icon: UserX, count: needs.noInterviewer, text: needs.noInterviewer === 1 ? "upcoming interview has no interviewer yet" : "upcoming interviews have no interviewer yet", button: "See Candidates", to: `${BASE}/all-profiles`, tone: "amber" },
    { key: "waiting", icon: UserCheck, count: needs.waiting, text: needs.waiting === 1 ? "candidate is rated and waiting for a decision" : "candidates are rated and waiting for a decision", button: "See Candidates", to: `${BASE}/all-profiles`, tone: "emerald" },
    { key: "empty", icon: FolderX, count: needs.emptyJobs, text: needs.emptyJobs === 1 ? "open job has no candidates yet" : "open jobs have no candidates yet", button: "See Jobs", to: `${BASE}/postings`, tone: "amber" },
    { key: "complaints", icon: AlertTriangle, count: needs.openComplaints, text: needs.openComplaints === 1 ? "complaint is still open" : "complaints are still open", button: "See Jobs", to: `${BASE}/postings`, tone: "rose" },
  ].filter((n) => n.count > 0);

  const activeQuick = QUICK.find((q) => {
    const [a, b] = quickRange(q.id);
    return a === startDate && b === endDate;
  })?.id;

  const clearDates = () => {
    setStartDate("");
    setEndDate("");
  };

  return (
    <div className="w-full space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold font-heading text-foreground">Dashboard</h1>
          <p className="text-slate-900 mt-1 text-sm">Your candidates and interviews at a glance{isLoading ? " (loading...)" : ""}.</p>
        </div>
        <button
          onClick={() => void loadDashboard()}
          className="self-start lg:self-auto w-9 h-9 flex items-center justify-center bg-white border border-slate-200 text-slate-900 rounded-xl hover:bg-slate-50 transition-colors shadow-sm"
          title="Reload"
          aria-label="Reload"
        >
          <RefreshCw className={`w-4 h-4 ${isLoading ? "animate-spin" : ""}`} />
        </button>
      </div>

      {errorMsg && (
        <div role="alert" className="px-4 py-3 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-sm font-semibold">
          {errorMsg}
        </div>
      )}

      {/* Needs You Today */}
      <section className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm" aria-labelledby="needs-today">
        <h2 id="needs-today" className="text-lg font-bold text-slate-900">Needs You Today</h2>
        {isLoading ? (
          <p className="text-sm text-slate-900 mt-2">Checking...</p>
        ) : needItems.length === 0 ? (
          <p className="text-sm text-slate-900 mt-2 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" aria-hidden="true" /> Nothing is waiting for you right now.
          </p>
        ) : (
          <ul className="mt-3 flex flex-wrap gap-3">
            {needItems.map((n) => (
              <li key={n.key} className="flex-1 min-w-[260px] max-w-[520px] flex items-center gap-3 p-3 rounded-xl border border-slate-100 bg-slate-50/60">
                <span className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${TONES[n.tone]}`}>
                  <n.icon className="w-4 h-4" />
                </span>
                <p className="flex-1 text-sm text-slate-900">
                  <span className="font-bold">{n.count}</span> {n.text}
                </p>
                <button
                  type="button"
                  onClick={() => navigate(n.to)}
                  className="min-h-7 py-1 px-3 text-xs shrink-0 rounded-xl font-bold bg-white border border-slate-200 text-slate-900 hover:bg-slate-100 transition-colors"
                >
                  {n.button}
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <HelperGroup>
        <AdminBriefingCard
          title="Summary of your recruiting"
          subtitle="A short summary of interview results, open escalations and today's interviews"
          scope="antern_recruiter_dashboard"
          summaryData={{
            dateRange: { startDate: startDate || "All", endDate: endDate || "All" },
            jobsCount: jobs.length,
            kpis: kpis.map((k) => ({ title: k.title, value: k.value, trend: k.note })),
            funnelData,
          }}
        />
        <TodayListCard />
      </HelperGroup>

      {/* Dates */}
      <section className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm flex flex-wrap items-center gap-3" aria-label="Dates">
        <div className="flex flex-wrap gap-2">
          {QUICK.map((q) => (
            <button
              key={q.id}
              type="button"
              aria-pressed={activeQuick === q.id}
              onClick={() => {
                const [a, b] = quickRange(q.id);
                setStartDate(a);
                setEndDate(b);
              }}
              className={`min-h-9 py-1.5 px-4 text-sm rounded-xl font-bold transition-colors ${activeQuick === q.id ? "bg-primary text-white" : "bg-slate-100 text-slate-900 hover:bg-slate-200"}`}
            >
              {q.label}
            </button>
          ))}
        </div>
        <div className="flex items-center bg-white border border-slate-200 rounded-xl px-2 h-9">
          <Calendar className="w-4 h-4 text-slate-900 mx-1" aria-hidden="true" />
          <input type="date" aria-label="From" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="bg-transparent text-sm font-medium focus:outline-none text-slate-900 min-w-[110px]" />
          <ArrowRight className="w-4 h-4 text-slate-400 mx-1 shrink-0" aria-hidden="true" />
          <input type="date" aria-label="To" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="bg-transparent text-sm font-medium focus:outline-none text-slate-900 min-w-[110px]" />
        </div>
        {(startDate || endDate) && (
          <button type="button" onClick={clearDates} className="min-h-9 py-1.5 px-4 text-sm rounded-xl font-bold bg-white border border-slate-200 text-slate-900 hover:bg-slate-50">
            Clear Dates
          </button>
        )}
        <p className="text-sm text-slate-900 ml-auto">{startDate || endDate ? "Numbers below are for these dates." : "Showing all dates."}</p>
      </section>

      {/* Number cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
        {kpis.map((kpi) => (
          <button
            key={kpi.title}
            type="button"
            onClick={() => navigate(kpi.to)}
            aria-label={`${kpi.title}: ${kpi.value}. Open`}
            className="group text-left bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex items-center gap-4 hover:border-primary/40 hover:shadow-md transition-all"
          >
            <span className={`w-11 h-11 rounded-xl ${kpi.bg} flex items-center justify-center shrink-0`}>
              <kpi.icon className={`w-5 h-5 ${kpi.color}`} />
            </span>
            <span className="flex-1 min-w-0">
              <span className="block text-sm font-bold text-slate-900">{kpi.title}</span>
              <span className="block text-2xl font-black text-slate-900 mt-0.5">{kpi.value.toLocaleString()}</span>
              <span className="block text-xs text-slate-900 mt-0.5">{kpi.note}</span>
            </span>
            <ArrowRight className="w-4 h-4 text-slate-400 opacity-0 group-hover:opacity-100 transition-opacity" aria-hidden="true" />
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
          <h2 className="text-lg font-bold text-slate-900">Candidates at Each Stage</h2>
          <p className="text-sm text-slate-900 mb-4">From profile added to selected.</p>
          <div className="h-[280px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={funnelData} layout="vertical" margin={{ top: 0, right: 30, left: 20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" horizontal vertical={false} stroke="#f1f5f9" />
                <XAxis type="number" hide allowDecimals={false} />
                <YAxis dataKey="name" type="category" axisLine={false} tickLine={false} tick={{ fill: "#262626", fontSize: 12, fontWeight: 600 }} width={100} />
                <Tooltip cursor={{ fill: "#f8fafc" }} contentStyle={{ borderRadius: "12px", border: "none", boxShadow: "0 4px 6px -1px rgb(0 0 0 / 0.1)" }} />
                <Bar dataKey="value" name="Candidates" radius={[0, 4, 4, 0]} barSize={32}>
                  {funnelData.map((_, index) => (
                    <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
          <h2 className="text-lg font-bold text-slate-900">Interviews and Profiles by Day</h2>
          <p className="text-sm text-slate-900 mb-4">Which days of the week are busiest.</p>
          <div className="h-[280px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={timelineData} margin={{ top: 0, right: 0, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="colorInterviews" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#3982EA" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#3982EA" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="colorProfiles" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#8b5cf6" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#8b5cf6" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: "#262626", fontSize: 12 }} dy={10} />
                <YAxis axisLine={false} tickLine={false} tick={{ fill: "#262626", fontSize: 12 }} allowDecimals={false} />
                <Tooltip contentStyle={{ borderRadius: "12px", border: "none", boxShadow: "0 4px 6px -1px rgb(0 0 0 / 0.1)" }} />
                <Legend />
                <Area type="monotone" dataKey="profiles" name="Profiles" stroke="#8b5cf6" strokeWidth={3} fillOpacity={1} fill="url(#colorProfiles)" />
                <Area type="monotone" dataKey="interviews" name="Interviews" stroke="#3982EA" strokeWidth={3} fillOpacity={1} fill="url(#colorInterviews)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>
    </div>
  );
}
