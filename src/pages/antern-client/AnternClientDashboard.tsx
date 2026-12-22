import React, { useState, useEffect, useMemo } from 'react';
import { 
  LayoutDashboard, 
  Video, 
  FileText, 
  Users, 
  Briefcase,
  TrendingUp,
  Clock,
  Activity,
  Hourglass,
  CalendarCheck,
  Ban,
  FolderOpen,
  CheckCircle2,
  PauseCircle,
  BriefcaseBusiness
} from 'lucide-react';
import { 
  PieChart, 
  Pie, 
  Cell, 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer,
  Legend,
  LineChart,
  Line,
  Label
} from 'recharts';
import { supabase, unwrapRel } from "../../../lib/supabase";
import { useAuth } from "../../lib/auth";
import { resolveClientCompany } from "../../lib/portalData";
import { AdminBriefingCard } from "../../components/SuperAdminAIComponents";
import { ClientReportCard, SlowHiringCard } from "../../components/HiringTeamAITools";

export default function AnternClientDashboard() {
  const { user } = useAuth();
  const [jobs, setJobs] = useState<any[]>([]);
  const [interviews, setInterviews] = useState<any[]>([]);
  const [candidates, setCandidates] = useState<any[]>([]);
  const [interviewsAllowed, setInterviewsAllowed] = useState<number>(0);
  const [companyName, setCompanyName] = useState<string>("");
  const [loading, setLoading] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string>("");

  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all([
      resolveClientCompany(user?.id),
      supabase.from("jobs").select("id, company_id, status, created_at"),
      supabase.from("interviews").select("id, company_id, status, scheduled_at, created_at"),
      supabase.from("candidates").select("id, company_id, status, created_at, skills(name)"),
    ])
      .then(([ctx, jRes, iRes, cRes]) => {
        if (!active) return;
        if (jRes.error || iRes.error || cRes.error) {
          setErrorMsg(jRes.error?.message || iRes.error?.message || cRes.error?.message || "Failed to load dashboard data.");
        }
        setInterviewsAllowed(ctx.interviewsAllowed || 0);
        setCompanyName(ctx.companyName || "");
        setJobs(jRes.data ?? []);
        setInterviews(iRes.data ?? []);
        setCandidates(cRes.data ?? []);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [user?.id]);

  const stats = useMemo(() => {
    const totalLimit = interviewsAllowed > 0 ? interviewsAllowed : Math.max(interviews.length, 50);
    const used = interviews.length;
    const remaining = Math.max(0, totalLimit - used);
    const activeSchedules = interviews.filter((i) => i.status === "scheduled" || i.status === "completed").length;
    const cancelledSchedules = interviews.filter((i) => i.status === "cancelled" || i.status === "no_show").length;
    const pctUsed = totalLimit > 0 ? Math.min(100, Math.round((used / totalLimit) * 100)) : 0;

    const openJobs = jobs.filter((j) => j.status === "Active" || j.status === "Open").length;
    const closedJobs = jobs.filter((j) => j.status === "Inactive" || j.status === "Closed").length;
    const holdJobs = Math.max(0, jobs.length - openJobs - closedJobs);
    const totalJobs = jobs.length || 1;

    const skillCounts: Record<string, number> = {};
    candidates.forEach((c) => {
      const sName = unwrapRel<{ name: string }>(c.skills)?.name || "General";
      skillCounts[sName] = (skillCounts[sName] ?? 0) + 1;
    });
    const profilesBySkillData = Object.entries(skillCounts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 7)
      .map(([skill, profiles]) => ({ skill, profiles }));

    const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const hireMap: Record<number, number> = {};
    candidates.forEach((c) => {
      const dt = c.created_at ? new Date(c.created_at) : null;
      if (dt && !Number.isNaN(dt.getTime()) && (c.status === "hired" || c.status === "in_process")) {
        const mIdx = dt.getMonth();
        hireMap[mIdx] = (hireMap[mIdx] ?? 0) + 1;
      }
    });
    const activeMonths = Object.entries(hireMap)
      .map(([idx, hires]) => ({ idx: Number(idx), month: months[Number(idx)], hires }))
      .sort((a, b) => a.idx - b.idx)
      .map(({ month, hires }) => ({ month, hires }));
    const hiringTrendsData =
      activeMonths.length > 0
        ? activeMonths
        : months.slice(0, 6).map((month) => ({ month, hires: 0 }));

    return {
      totalLimit,
      used,
      remaining,
      activeSchedules,
      cancelledSchedules,
      pctUsed,
      openJobs,
      closedJobs,
      holdJobs,
      openPct: Math.round((openJobs / totalJobs) * 100),
      closedPct: Math.round((closedJobs / totalJobs) * 100),
      holdPct: Math.round((holdJobs / totalJobs) * 100),
      totalReqs: jobs.length,
      totalProfiles: candidates.length,
      profilesBySkillData,
      hiringTrendsData,
    };
  }, [jobs, interviews, candidates, interviewsAllowed]);

  const { profilesBySkillData, hiringTrendsData } = stats;
  return (
    <div className="w-full space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold font-heading text-foreground flex items-center gap-2">
            <LayoutDashboard className="w-6 h-6 text-primary" />
            Dashboard
          </h1>
          <p className="text-muted-foreground mt-1 text-sm">
            {companyName ? `${companyName} — ` : ""}Overview of your interviews, job postings, and hiring metrics{loading ? " (updating...)" : ""}.
          </p>
        </div>
      </div>

      {errorMsg && (
        <div className="px-4 py-3 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-sm font-semibold">
          {errorMsg}
        </div>
      )}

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
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 items-start">
        <SlowHiringCard />
        <ClientReportCard />
      </div>

      {/* Top Stat Cards (Bonus for better UX) */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <div className="bg-white p-6 rounded-3xl shadow-sm border border-border/50 flex items-center gap-4 hover:shadow-md transition-shadow">
          <div className="p-4 bg-blue-50 text-blue-600 rounded-2xl">
            <Video className="w-6 h-6" />
          </div>
          <div>
            <p className="text-sm font-bold text-muted-foreground">Total Interviews</p>
            <h3 className="text-2xl font-black text-foreground mt-1">{stats.used.toLocaleString()}</h3>
          </div>
        </div>

        <div className="bg-white p-6 rounded-3xl shadow-sm border border-border/50 flex items-center gap-4 hover:shadow-md transition-shadow">
          <div className="p-4 bg-emerald-50 text-emerald-600 rounded-2xl">
            <Briefcase className="w-6 h-6" />
          </div>
          <div>
            <p className="text-sm font-bold text-muted-foreground">Total Requirements</p>
            <h3 className="text-2xl font-black text-foreground mt-1">{stats.totalReqs}</h3>
          </div>
        </div>

        <div className="bg-white p-6 rounded-3xl shadow-sm border border-border/50 flex items-center gap-4 hover:shadow-md transition-shadow">
          <div className="p-4 bg-purple-50 text-purple-600 rounded-2xl">
            <Users className="w-6 h-6" />
          </div>
          <div>
            <p className="text-sm font-bold text-muted-foreground">Total Profiles</p>
            <h3 className="text-2xl font-black text-foreground mt-1">{stats.totalProfiles}</h3>
          </div>
        </div>

        <div className="bg-white p-6 rounded-3xl shadow-sm border border-border/50 flex items-center gap-4 hover:shadow-md transition-shadow">
          <div className="p-4 bg-amber-50 text-amber-600 rounded-2xl">
            <Clock className="w-6 h-6" />
          </div>
          <div>
            <p className="text-sm font-bold text-muted-foreground">Active Schedules</p>
            <h3 className="text-2xl font-black text-foreground mt-1">{stats.activeSchedules}</h3>
          </div>
        </div>
      </div>

      {/* Main Charts Row - Creative Redesign */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-8">
        {/* Interviews Card - Creative Redesign (White Theme) */}
        <div className="relative overflow-hidden bg-white p-8 rounded-3xl shadow-sm border border-border/50 flex flex-col group">
          {/* Decorative background elements */}
          <div className="absolute -top-24 -right-24 w-64 h-64 bg-blue-50 rounded-full blur-3xl transition-transform duration-700 group-hover:scale-150"></div>
          <div className="absolute bottom-0 left-0 w-full h-1/2 bg-gradient-to-t from-slate-50/50 to-transparent"></div>
          
          <div className="relative z-10 flex flex-col sm:flex-row justify-between sm:items-start gap-4 mb-10">
            <h3 className="text-2xl font-bold font-heading text-slate-800 flex items-center gap-3">
              <div className="p-3 bg-blue-100/50 text-blue-600 rounded-2xl shadow-sm border border-blue-100">
                <Video className="w-6 h-6" />
              </div>
              Interviews Overview
            </h3>
            <div className="sm:text-right bg-slate-50 px-4 py-2 rounded-xl border border-slate-100 self-start">
              <p className="text-slate-900 text-xs font-semibold tracking-wider uppercase mb-0.5">Total Limit</p>
              <h4 className="text-xl font-bold text-slate-800">{stats.totalLimit.toLocaleString()}</h4>
            </div>
          </div>

          <div className="relative z-10 flex-1 flex flex-col md:flex-row items-center justify-between gap-10">
            <div className="w-full md:w-5/12 flex flex-col items-center justify-center">
              {/* Custom SVG Donut */}
              <div className="relative w-52 h-52">
                <svg className="w-full h-full transform -rotate-90 drop-shadow-sm" viewBox="0 0 100 100">
                  <circle cx="50" cy="50" r="40" stroke="#f1f5f9" strokeWidth="6" fill="none" />
                  <circle 
                    cx="50" 
                    cy="50" 
                    r="40" 
                    stroke="#3b82f6" 
                    strokeWidth="6" 
                    fill="none" 
                    strokeDasharray="251.2" 
                    strokeDashoffset={251.2 - (251.2 * Math.max(2, stats.pctUsed)) / 100} 
                    strokeLinecap="round" 
                    className="transition-all duration-1000 ease-out"
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-3xl font-bold text-slate-800">{stats.pctUsed}%</span>
                  <span className="text-xs font-semibold text-slate-900 tracking-widest mt-1">USED</span>
                </div>
              </div>
            </div>

            <div className="w-full md:w-7/12 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="bg-white border border-slate-100 shadow-sm p-4 rounded-2xl hover:border-blue-200 transition-all hover:-translate-y-1">
                <div className="flex items-center gap-2 mb-2">
                  <div className="p-1.5 bg-amber-50 text-amber-500 rounded-lg">
                    <TrendingUp className="w-4 h-4" />
                  </div>
                  <span className="text-xs font-semibold text-slate-900">Used</span>
                </div>
                <h4 className="text-xl font-bold text-slate-800">{stats.used}</h4>
              </div>
              
              <div className="bg-white border border-slate-100 shadow-sm p-4 rounded-2xl hover:border-blue-200 transition-all hover:-translate-y-1">
                <div className="flex items-center gap-2 mb-2">
                  <div className="p-1.5 bg-blue-50 text-blue-500 rounded-lg">
                    <Hourglass className="w-4 h-4" />
                  </div>
                  <span className="text-xs font-semibold text-slate-900">Remaining</span>
                </div>
                <h4 className="text-xl font-bold text-slate-800">{stats.remaining}</h4>
              </div>

              <div className="bg-white border border-slate-100 shadow-sm p-4 rounded-2xl hover:border-blue-200 transition-all hover:-translate-y-1">
                <div className="flex items-center gap-2 mb-2">
                  <div className="p-1.5 bg-emerald-50 text-emerald-500 rounded-lg">
                    <CalendarCheck className="w-4 h-4" />
                  </div>
                  <span className="text-xs font-semibold text-slate-900">Active</span>
                </div>
                <h4 className="text-xl font-bold text-slate-800">{stats.activeSchedules}</h4>
              </div>

              <div className="bg-white border border-slate-100 shadow-sm p-4 rounded-2xl hover:border-blue-200 transition-all hover:-translate-y-1">
                <div className="flex items-center gap-2 mb-2">
                  <div className="p-1.5 bg-rose-50 text-rose-500 rounded-lg">
                    <Ban className="w-4 h-4" />
                  </div>
                  <span className="text-xs font-semibold text-slate-900">Inactive</span>
                </div>
                <h4 className="text-xl font-bold text-slate-800">{stats.cancelledSchedules}</h4>
              </div>
            </div>
          </div>
        </div>

        {/* Job Postings Card - Creative Pipeline */}
        <div className="relative overflow-hidden bg-white p-8 rounded-3xl shadow-sm border border-border/50 flex flex-col group">
          <div className="absolute top-0 right-0 w-64 h-64 bg-amber-50 rounded-bl-full -z-10 transition-transform duration-700 group-hover:scale-110"></div>
          
          <div className="flex justify-between items-start mb-10">
            <h3 className="text-2xl font-bold font-heading text-slate-800 flex items-center gap-3">
              <div className="p-3 bg-amber-100 rounded-2xl text-amber-600 shadow-sm border border-amber-200/50">
                <FileText className="w-6 h-6" />
              </div>
              Job Requirements
            </h3>
          </div>

          <div className="flex-1 flex flex-col md:flex-row items-center justify-between gap-12">
            <div className="w-full md:w-1/2 flex flex-col gap-7 z-10">
              {/* Creative progress bars */}
              <div className="space-y-3">
                <div className="flex justify-between text-sm font-bold">
                  <span className="text-slate-700 flex items-center gap-2"><FolderOpen className="w-5 h-5 text-emerald-500" /> Open</span>
                  <span className="text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-lg">{stats.openJobs} ({stats.openPct}%)</span>
                </div>
                <div className="h-4 w-full bg-slate-100 rounded-full overflow-hidden shadow-inner">
                  <div className="h-full bg-gradient-to-r from-emerald-400 to-emerald-500 rounded-full relative" style={{ width: `${stats.openPct}%` }}>
                    <div className="absolute inset-0 bg-white/20 w-full animate-[shimmer_2s_infinite]"></div>
                  </div>
                </div>
              </div>

              <div className="space-y-3">
                <div className="flex justify-between text-sm font-bold">
                  <span className="text-slate-700 flex items-center gap-2"><CheckCircle2 className="w-5 h-5 text-blue-500" /> Closed</span>
                  <span className="text-blue-600 bg-blue-50 px-2 py-0.5 rounded-lg">{stats.closedJobs} ({stats.closedPct}%)</span>
                </div>
                <div className="h-4 w-full bg-slate-100 rounded-full overflow-hidden shadow-inner">
                  <div className="h-full bg-gradient-to-r from-blue-400 to-blue-500 rounded-full" style={{ width: `${stats.closedPct}%` }}></div>
                </div>
              </div>

              <div className="space-y-3">
                <div className="flex justify-between text-sm font-bold">
                  <span className="text-slate-700 flex items-center gap-2"><PauseCircle className="w-5 h-5 text-amber-500" /> On-Hold</span>
                  <span className="text-amber-600 bg-amber-50 px-2 py-0.5 rounded-lg">{stats.holdJobs} ({stats.holdPct}%)</span>
                </div>
                <div className="h-4 w-full bg-slate-100 rounded-full overflow-hidden shadow-inner">
                  <div className="h-full bg-gradient-to-r from-amber-400 to-amber-500 rounded-full" style={{ width: `${stats.holdPct}%` }}></div>
                </div>
              </div>
            </div>

            <div className="w-full md:w-1/2 flex justify-center z-10">
              <div className="bg-slate-50 border border-slate-100 rounded-3xl p-8 flex flex-col items-center justify-center shadow-sm w-full max-w-xs transition-colors hover:border-amber-200">
                <div className="p-3 bg-amber-100 text-amber-600 rounded-2xl mb-4">
                  <BriefcaseBusiness className="w-8 h-8" />
                </div>
                <span className="text-4xl font-bold text-slate-800">{stats.totalReqs}</span>
                <span className="text-xs font-semibold text-slate-900 uppercase mt-2">Total Requirements Added</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Bar Chart & Line Chart Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Profiles By Skill Bar Chart */}
        <div className="bg-white p-8 rounded-3xl shadow-sm border border-border/50 lg:col-span-2 flex flex-col">
          <h3 className="text-xl font-bold font-heading mb-8 text-foreground">
            Profiles By Skill
          </h3>
          <div className="w-full min-h-[320px]">
            <ResponsiveContainer width="100%" height={320}>
              <BarChart data={profilesBySkillData} margin={{ top: 10, right: 10, left: 30, bottom: 30 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                <XAxis 
                  dataKey="skill" 
                  axisLine={{ stroke: '#e2e8f0' }} 
                  tickLine={false} 
                  tick={{ fontSize: 12, fill: '#0f172a' }} 
                  dy={10} 
                  height={60}
                >
                  <Label value="Primary Skill" offset={0} position="insideBottom" fill="#0f172a" fontSize={14} fontWeight="medium" />
                </XAxis>
                <YAxis 
                  axisLine={false} 
                  tickLine={false} 
                  tick={{ fontSize: 12, fill: '#0f172a' }} 
                  width={80}
                >
                  <Label value="No Of Profiles" angle={-90} position="insideLeft" style={{ textAnchor: 'middle' }} fill="#0f172a" fontSize={14} fontWeight="medium" offset={-20} />
                </YAxis>
                <Tooltip 
                  cursor={{ fill: '#f8fafc' }}
                  contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}
                />
                <Bar dataKey="profiles" fill="#3b82f6" radius={[4, 4, 0, 0]} maxBarSize={60} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Hiring Trends Line Chart */}
        <div className="bg-white p-8 rounded-3xl shadow-sm border border-border/50 flex flex-col">
          <h3 className="text-xl font-bold font-heading mb-8 flex items-center gap-2 text-foreground">
            Hiring Trends
          </h3>
          <div className="w-full min-h-[320px]">
            <ResponsiveContainer width="100%" height={320}>
              <LineChart data={hiringTrendsData} margin={{ top: 10, right: 10, left: -20, bottom: 20 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                <XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: '#0f172a' }} dy={10} />
                <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: '#0f172a' }} />
                <Tooltip 
                  contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}
                />
                <Line type="monotone" dataKey="hires" stroke="#10b981" strokeWidth={4} dot={{ r: 5, fill: '#10b981', strokeWidth: 3, stroke: '#fff' }} activeDot={{ r: 7 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
}

