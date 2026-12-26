import { useState, useEffect, useMemo, type ComponentType } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Video,
  FileText,
  Users,
  Briefcase,
  Clock,
  ArrowRight,
  CalendarDays,
  UserCheck,
  FolderX,
  AlertTriangle,
  CheckCircle2,
  Gauge,
} from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  LineChart,
  Line,
} from 'recharts';
import { supabase, unwrapRel } from "../../../lib/supabase";
import { useAuth } from "../../lib/auth";
import { resolveClientCompany } from "../../lib/portalData";
import { AdminBriefingCard } from "../../components/SuperAdminAIComponents";
import { ClientReportCard, SlowHiringCard } from "../../components/HiringTeamAITools";
import { HelperGroup } from "../../components/AccountManagerAITools";

const BASE = "/dashboard/antern-client";
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const OPEN_JOB = (s: string) => s === "Active" || s === "Open";
const CLOSED_JOB = (s: string) => s === "Inactive" || s === "Closed";

function ChartEmpty({ text }: { text: string }) {
  return <div className="h-[280px] flex items-center justify-center text-sm text-slate-900 text-center px-6">{text}</div>;
}

export default function AnternClientDashboard() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [jobs, setJobs] = useState<any[]>([]);
  const [interviews, setInterviews] = useState<any[]>([]);
  const [candidates, setCandidates] = useState<any[]>([]);
  const [apps, setApps] = useState<any[]>([]);
  const [complaints, setComplaints] = useState<any[]>([]);
  const [interviewsAllowed, setInterviewsAllowed] = useState<number>(0);
  const [companyName, setCompanyName] = useState<string>("");
  const [loading, setLoading] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string>("");

  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all([
      resolveClientCompany(user?.id),
      supabase.from("jobs").select("id, job_code, company_id, status, created_at"),
      supabase.from("interviews").select("id, candidate_id, company_id, status, rating, scheduled_at, created_at"),
      supabase.from("candidates").select("id, company_id, status, job_code, created_at, skills(name)"),
      supabase.from("applications").select("id, job_id"),
      supabase.from("client_escalations").select("id, status"),
    ])
      .then(([ctx, jRes, iRes, cRes, aRes, eRes]) => {
        if (!active) return;
        if (jRes.error || iRes.error || cRes.error) {
          setErrorMsg(jRes.error?.message || iRes.error?.message || cRes.error?.message || "Could not load the dashboard. Please try again.");
        }
        setInterviewsAllowed(ctx.interviewsAllowed || 0);
        setCompanyName(ctx.companyName || "");
        setJobs(jRes.data ?? []);
        setInterviews(iRes.data ?? []);
        setCandidates(cRes.data ?? []);
        // These two only feed the "Needs You Today" card, so a missing table just shows nothing.
        setApps(aRes.error ? [] : aRes.data ?? []);
        setComplaints(eRes.error ? [] : eRes.data ?? []);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [user?.id]);

  const stats = useMemo(() => {
    const hasPlan = interviewsAllowed > 0;
    const totalLimit = hasPlan ? interviewsAllowed : interviews.length;
    const used = interviews.length;
    const remaining = Math.max(0, totalLimit - used);
    const pctUsed = totalLimit > 0 ? Math.min(100, Math.round((used / totalLimit) * 100)) : 0;
    const doneOrBooked = interviews.filter((i) => i.status === "scheduled" || i.status === "completed").length;
    const cancelled = interviews.filter((i) => i.status === "cancelled" || i.status === "no_show").length;
    const now = Date.now();
    const upcoming = interviews.filter((i) => i.status === "scheduled" && i.scheduled_at && Date.parse(i.scheduled_at) >= now).length;

    const openJobs = jobs.filter((j) => OPEN_JOB(j.status)).length;
    const closedJobs = jobs.filter((j) => CLOSED_JOB(j.status)).length;
    const holdJobs = Math.max(0, jobs.length - openJobs - closedJobs);
    const pct = (n: number) => (jobs.length ? Math.round((n / jobs.length) * 100) : 0);

    const skillCounts: Record<string, number> = {};
    candidates.forEach((c) => {
      const sName = unwrapRel<{ name: string }>(c.skills)?.name || "General";
      skillCounts[sName] = (skillCounts[sName] ?? 0) + 1;
    });
    const profilesBySkillData = Object.entries(skillCounts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 7)
      .map(([skill, profiles]) => ({ skill, profiles }));

    // Real hires only, for the last 6 months, by the month the candidate was added.
    const today = new Date();
    const hiresByMonth = Array.from({ length: 6 }, (_, k) => {
      const d = new Date(today.getFullYear(), today.getMonth() - 5 + k, 1);
      return { key: `${d.getFullYear()}-${d.getMonth()}`, month: MONTHS[d.getMonth()], hires: 0 };
    });
    candidates.forEach((c) => {
      if (c.status !== "hired" || !c.created_at) return;
      const dt = new Date(c.created_at);
      const row = hiresByMonth.find((r) => r.key === `${dt.getFullYear()}-${dt.getMonth()}`);
      if (row) row.hires += 1;
    });
    const anyHires = hiresByMonth.some((r) => r.hires > 0);

    return {
      hasPlan,
      totalLimit,
      used,
      remaining,
      pctUsed,
      doneOrBooked,
      cancelled,
      upcoming,
      openJobs,
      closedJobs,
      holdJobs,
      openPct: pct(openJobs),
      closedPct: pct(closedJobs),
      holdPct: pct(holdJobs),
      totalReqs: jobs.length,
      totalProfiles: candidates.length,
      profilesBySkillData,
      hiresByMonth: hiresByMonth.map(({ month, hires }) => ({ month, hires })),
      anyHires,
    };
  }, [jobs, interviews, candidates, interviewsAllowed]);

  const needs = useMemo(() => {
    const now = new Date();
    const dayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const dayEnd = dayStart + 86400000;
    const todayInterviews = interviews.filter((i) => {
      const t = i.scheduled_at ? Date.parse(i.scheduled_at) : NaN;
      return t >= dayStart && t < dayEnd && i.status !== "cancelled";
    }).length;
    const undecided = new Set(candidates.filter((c) => c.status === "active" || c.status === "in_process").map((c) => c.id));
    const waiting = new Set(
      interviews.filter((i) => i.status === "completed" && i.rating !== null && i.rating !== undefined && undecided.has(i.candidate_id)).map((i) => i.candidate_id)
    ).size;
    const jobsWithApps = new Set(apps.map((a) => a.job_id));
    const codesWithPeople = new Set(candidates.map((c) => c.job_code).filter(Boolean));
    const emptyJobs = jobs.filter((j) => OPEN_JOB(j.status) && !jobsWithApps.has(j.id) && !(j.job_code && codesWithPeople.has(j.job_code))).length;
    const openComplaints = complaints.filter((e) => String(e.status || "").toLowerCase() !== "resolved").length;
    return { todayInterviews, waiting, emptyJobs, openComplaints };
  }, [interviews, candidates, apps, jobs, complaints]);

  const lowQuota = stats.hasPlan && stats.remaining <= Math.max(1, Math.ceil(stats.totalLimit * 0.1));
  const quotaTone = !stats.hasPlan ? "" : stats.remaining === 0 ? "red" : lowQuota ? "amber" : "";

  const needItems: { key: string; icon: ComponentType<{ className?: string }>; count: number; text: string; button: string; to: string; tone: string }[] = [
    { key: "today", icon: CalendarDays, count: needs.todayInterviews, text: needs.todayInterviews === 1 ? "interview today" : "interviews today", button: "See Candidates", to: `${BASE}/all-profiles`, tone: "blue" },
    { key: "waiting", icon: UserCheck, count: needs.waiting, text: needs.waiting === 1 ? "candidate is rated and waiting for your decision" : "candidates are rated and waiting for your decision", button: "Decide Now", to: `${BASE}/all-profiles`, tone: "emerald" },
    { key: "empty", icon: FolderX, count: needs.emptyJobs, text: needs.emptyJobs === 1 ? "open job has no candidates yet" : "open jobs have no candidates yet", button: "See Jobs", to: `${BASE}/postings`, tone: "amber" },
    { key: "complaints", icon: AlertTriangle, count: needs.openComplaints, text: needs.openComplaints === 1 ? "complaint is still open" : "complaints are still open", button: "See Jobs", to: `${BASE}/postings`, tone: "rose" },
  ].filter((n) => n.count > 0);

  const TONES: Record<string, string> = {
    blue: "bg-blue-50 text-brand-strong",
    emerald: "bg-emerald-50 text-emerald-700",
    amber: "bg-amber-50 text-amber-700",
    rose: "bg-rose-50 text-rose-700",
  };

  const metricCards = [
    { label: "Interviews Used", value: stats.used, icon: Video, tone: "bg-blue-50 text-blue-600", to: `${BASE}/all-profiles` },
    { label: "Jobs Posted", value: stats.totalReqs, icon: Briefcase, tone: "bg-emerald-50 text-emerald-600", to: `${BASE}/postings` },
    { label: "Candidates", value: stats.totalProfiles, icon: Users, tone: "bg-purple-50 text-purple-600", to: `${BASE}/all-profiles` },
    { label: "Upcoming Interviews", value: stats.upcoming, icon: Clock, tone: "bg-amber-50 text-amber-600", to: `${BASE}/all-profiles` },
  ];

  const ringColor = quotaTone === "red" ? "#e11d48" : quotaTone === "amber" ? "#d97706" : "#3982EA";

  return (
    <div className="w-full space-y-6">
      <div>
        <h1 className="text-2xl font-bold font-heading text-foreground flex items-center gap-2">
          <LayoutDashboard className="w-6 h-6 text-primary" />
          Dashboard
        </h1>
        <p className="text-slate-900 mt-1 text-sm">
          {companyName ? `${companyName}: ` : ""}your interviews, jobs and hiring at a glance{loading ? " (loading...)" : ""}.
        </p>
      </div>

      {errorMsg && (
        <div className="px-4 py-3 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-sm font-semibold" role="alert">
          {errorMsg}
        </div>
      )}

      {quotaTone && (
        <div
          role="status"
          className={`px-4 py-3 rounded-2xl border text-sm font-semibold flex items-center gap-2 ${quotaTone === "red" ? "bg-rose-50 border-rose-200 text-rose-700" : "bg-amber-50 border-amber-200 text-amber-800"}`}
        >
          <Gauge className="w-4 h-4 shrink-0" aria-hidden="true" />
          {stats.remaining === 0
            ? `You have used all ${stats.totalLimit} interviews in your plan. Ask your account manager to add more.`
            : `Only ${stats.remaining} of ${stats.totalLimit} interviews left in your plan. Ask your account manager if you need more.`}
        </div>
      )}

      {/* Needs You Today */}
      <section className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm" aria-labelledby="needs-today">
        <h2 id="needs-today" className="text-lg font-bold text-slate-900">Needs You Today</h2>
        {loading ? (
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
          title="Summary of your hiring"
          subtitle="A short summary of interviews used, open jobs and available skills"
          scope="antern_client_dashboard"
          summaryData={{
            companyName: companyName || "Client Workspace",
            interviewQuotaLimit: stats.totalLimit,
            interviewsUsed: stats.used,
            interviewsRemaining: stats.remaining,
            openRequirements: stats.openJobs,
            onHoldRequirements: stats.holdJobs,
            closedRequirements: stats.closedJobs,
            totalCandidateProfiles: stats.totalProfiles,
            topSkills: stats.profilesBySkillData.slice(0, 5),
          }}
        />
        <SlowHiringCard />
        <ClientReportCard />
      </HelperGroup>

      {/* Number cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {metricCards.map((m) => (
          <button
            key={m.label}
            type="button"
            onClick={() => navigate(m.to)}
            aria-label={`${m.label}: ${m.value}. Open`}
            className="group text-left bg-white p-5 rounded-2xl shadow-sm border border-slate-200 flex items-center gap-4 hover:border-primary/40 hover:shadow-md transition-all"
          >
            <span className={`p-3 rounded-xl ${m.tone}`}>
              <m.icon className="w-5 h-5" />
            </span>
            <span className="flex-1 min-w-0">
              <span className="block text-sm font-bold text-slate-900">{m.label}</span>
              <span className="block text-2xl font-black text-slate-900 mt-0.5">{m.value.toLocaleString()}</span>
            </span>
            <ArrowRight className="w-4 h-4 text-slate-400 opacity-0 group-hover:opacity-100 transition-opacity" aria-hidden="true" />
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {/* Interviews in your plan */}
        <section className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200 flex flex-col">
          <div className="flex flex-wrap justify-between items-start gap-3 mb-6">
            <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <Video className="w-5 h-5 text-primary" /> Interviews in Your Plan
            </h2>
            <p className="text-sm text-slate-900 bg-slate-50 px-3 py-1.5 rounded-xl border border-slate-100">
              {stats.hasPlan ? <>Plan: <span className="font-bold">{stats.totalLimit.toLocaleString()}</span> interviews</> : "No interview limit set"}
            </p>
          </div>
          <div className="flex-1 flex flex-col md:flex-row items-center gap-8">
            <div className="relative w-44 h-44 shrink-0">
              <svg className="w-full h-full -rotate-90" viewBox="0 0 100 100" aria-hidden="true">
                <circle cx="50" cy="50" r="40" stroke="#f1f5f9" strokeWidth="8" fill="none" />
                <circle
                  cx="50"
                  cy="50"
                  r="40"
                  stroke={ringColor}
                  strokeWidth="8"
                  fill="none"
                  strokeDasharray="251.2"
                  strokeDashoffset={251.2 - (251.2 * stats.pctUsed) / 100}
                  strokeLinecap="round"
                  className="transition-all duration-700 ease-out"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-3xl font-bold text-slate-900">{stats.pctUsed}%</span>
                <span className="text-xs font-semibold text-slate-900 mt-0.5">Used</span>
              </div>
            </div>
            <dl className="w-full grid grid-cols-2 gap-3">
              {[
                { label: "Used", value: stats.used },
                { label: "Left", value: stats.hasPlan ? stats.remaining : "—" },
                { label: "Done or Booked", value: stats.doneOrBooked },
                { label: "Cancelled or Missed", value: stats.cancelled },
              ].map((r) => (
                <div key={r.label} className="p-3 rounded-xl border border-slate-100 bg-slate-50/60">
                  <dt className="text-xs font-semibold text-slate-900">{r.label}</dt>
                  <dd className="text-xl font-bold text-slate-900 mt-0.5">{r.value}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        {/* Jobs */}
        <section className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200 flex flex-col">
          <div className="flex flex-wrap justify-between items-start gap-3 mb-6">
            <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <FileText className="w-5 h-5 text-amber-600" /> Your Jobs
            </h2>
            <button
              type="button"
              onClick={() => navigate(`${BASE}/postings`)}
              className="min-h-7 py-1 px-3 text-xs rounded-xl font-bold bg-slate-100 text-slate-900 hover:bg-slate-200 transition-colors"
            >
              See All {stats.totalReqs} Jobs
            </button>
          </div>
          {stats.totalReqs === 0 ? (
            <p className="text-sm text-slate-900">No jobs posted yet. Your account manager adds jobs for you.</p>
          ) : (
            <div className="space-y-5">
              {[
                { label: "Open", n: stats.openJobs, p: stats.openPct, bar: "bg-emerald-500" },
                { label: "On Hold", n: stats.holdJobs, p: stats.holdPct, bar: "bg-amber-500" },
                { label: "Closed", n: stats.closedJobs, p: stats.closedPct, bar: "bg-blue-500" },
              ].map((r) => (
                <div key={r.label}>
                  <div className="flex justify-between text-sm mb-1.5">
                    <span className="font-bold text-slate-900">{r.label}</span>
                    <span className="text-slate-900">
                      <span className="font-bold">{r.n}</span> ({r.p}%)
                    </span>
                  </div>
                  <div className="h-3 w-full bg-slate-100 rounded-full overflow-hidden" role="presentation">
                    <div className={`h-full rounded-full ${r.bar}`} style={{ width: `${r.p}%` }} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <section className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200 lg:col-span-2">
          <h2 className="text-lg font-bold text-slate-900 mb-1">Candidates by Main Skill</h2>
          <p className="text-sm text-slate-900 mb-4">The skills with the most candidates.</p>
          {stats.profilesBySkillData.length === 0 ? (
            <ChartEmpty text="No candidates yet." />
          ) : (
            <ResponsiveContainer width="100%" height={280}>
              <BarChart data={stats.profilesBySkillData} margin={{ top: 10, right: 10, left: -10, bottom: 10 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                <XAxis dataKey="skill" axisLine={{ stroke: '#e2e8f0' }} tickLine={false} tick={{ fontSize: 12, fill: '#262626' }} interval={0} />
                <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: '#262626' }} allowDecimals={false} />
                <Tooltip cursor={{ fill: '#f8fafc' }} contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }} />
                <Bar dataKey="profiles" name="Candidates" fill="#3982EA" radius={[4, 4, 0, 0]} maxBarSize={56} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </section>

        <section className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200">
          <h2 className="text-lg font-bold text-slate-900 mb-1">Hires by Month</h2>
          <p className="text-sm text-slate-900 mb-4">Selected candidates in the last 6 months.</p>
          {!stats.anyHires ? (
            <ChartEmpty text="No one has been selected in the last 6 months." />
          ) : (
            <ResponsiveContainer width="100%" height={280}>
              <LineChart data={stats.hiresByMonth} margin={{ top: 10, right: 10, left: -20, bottom: 10 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                <XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: '#262626' }} />
                <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: '#262626' }} allowDecimals={false} />
                <Tooltip contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }} />
                <Line type="monotone" dataKey="hires" name="Hires" stroke="#10b981" strokeWidth={3} dot={{ r: 4, fill: '#10b981', strokeWidth: 2, stroke: '#fff' }} />
              </LineChart>
            </ResponsiveContainer>
          )}
        </section>
      </div>
    </div>
  );
}
