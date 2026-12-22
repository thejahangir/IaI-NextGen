import { useState, useEffect, useMemo } from "react";
import { motion } from "motion/react";
import { 
  Users, 
  CalendarClock, 
  Star, 
  AlertTriangle, 
  Clock, 
  Briefcase,
  RefreshCw,
  Search,
  TrendingUp,
  TrendingDown,
  Calendar,
  ArrowRight
} from "lucide-react";
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Cell
} from "recharts";
import { supabase, toLocalDateString } from "../../../lib/supabase";
import { AdminBriefingCard } from "../../components/SuperAdminAIComponents";
import { TodayListCard } from "../../components/HiringTeamAITools";

const COLORS = ['#94a3b8', '#60a5fa', '#3b82f6', '#10b981'];

export default function AnternRecruiterDashboard() {
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [candidates, setCandidates] = useState<any[]>([]);
  const [interviews, setInterviews] = useState<any[]>([]);
  const [escalations, setEscalations] = useState<any[]>([]);
  const [jobsCount, setJobsCount] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState("");

  const loadDashboard = async () => {
    setIsLoading(true);
    setErrorMsg("");
    try {
      const [candRes, intRes, escRes, jobsRes] = await Promise.all([
        supabase.from("candidates").select("id, status, created_at"),
        supabase.from("interviews").select("id, status, scheduled_at, rating, created_at"),
        supabase.from("client_escalations").select("id, status, created_at"),
        supabase.from("jobs").select("id", { count: "exact", head: true }),
      ]);
      if (candRes.error || intRes.error || escRes.error || jobsRes.error) {
        setErrorMsg(
          candRes.error?.message ||
            intRes.error?.message ||
            escRes.error?.message ||
            jobsRes.error?.message ||
            "Failed to load dashboard metrics."
        );
      }
      setCandidates(candRes.data ?? []);
      setInterviews(intRes.data ?? []);
      setEscalations(escRes.data ?? []);
      setJobsCount(jobsRes.count ?? 0);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void loadDashboard();
  }, []);

  const inRange = (iso?: string | null) => {
    if (!iso) return true;
    const d = iso.slice(0, 10);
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
    const todaysCount = interviews.filter((i) => (i.scheduled_at || "").slice(0, 10) === todayStr).length;
    const completedCount = fInts.filter((i) => i.status === "completed").length;
    const selectedCount = fCands.filter((c) => c.status === "hired" || c.status === "in_process").length;

    const endDt = endDate ? new Date(`${endDate}T23:59:59`) : new Date();
    const startDt = startDate ? new Date(`${startDate}T00:00:00`) : new Date(endDt.getTime() - 7 * 86400000);
    const spanMs = Math.max(86400000, endDt.getTime() - startDt.getTime());
    const prevEnd = new Date(startDt.getTime() - 1);
    const prevStart = new Date(prevEnd.getTime() - spanMs);
    const inPrev = (iso?: string | null) => {
      if (!iso) return false;
      const t = new Date(iso).getTime();
      return t >= prevStart.getTime() && t <= prevEnd.getTime();
    };
    const inCurr = (iso?: string | null) => {
      if (!iso) return false;
      const t = new Date(iso).getTime();
      return t >= startDt.getTime() && t <= endDt.getTime();
    };
    const pctDelta = (curr: number, prev: number) => {
      if (prev === 0) return { label: curr > 0 ? `+${curr} new` : "0%", isPositive: true };
      const diff = Math.round(((curr - prev) / prev) * 100);
      return { label: `${diff >= 0 ? "+" : ""}${diff}%`, isPositive: diff >= 0 };
    };

    const candDelta = pctDelta(
      candidates.filter((c) => inCurr(c.created_at)).length,
      candidates.filter((c) => inPrev(c.created_at)).length
    );
    const intDelta = pctDelta(
      interviews.filter((i) => inCurr(i.scheduled_at || i.created_at) && (i.status === "scheduled" || i.status === "completed")).length,
      interviews.filter((i) => inPrev(i.scheduled_at || i.created_at) && (i.status === "scheduled" || i.status === "completed")).length
    );
    const ratedDelta = pctDelta(
      interviews.filter((i) => inCurr(i.scheduled_at || i.created_at) && i.rating != null).length,
      interviews.filter((i) => inPrev(i.scheduled_at || i.created_at) && i.rating != null).length
    );

    const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
    const tMap = Object.fromEntries(days.map((d) => [d, { name: d, interviews: 0, profiles: 0 }]));
    const dayIdxToName = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    fCands.forEach((c) => {
      if (c.created_at) {
        const name = dayIdxToName[new Date(c.created_at).getDay()];
        if (tMap[name]) tMap[name].profiles += 1;
      }
    });
    fInts.forEach((i) => {
      const dt = i.scheduled_at || i.created_at;
      if (dt) {
        const name = dayIdxToName[new Date(dt).getDay()];
        if (tMap[name]) tMap[name].interviews += 1;
      }
    });

    return {
      kpis: [
        {
          title: "No of Profiles Added",
          value: fCands.length.toLocaleString(),
          trend: candDelta.label,
          isPositive: candDelta.isPositive,
          icon: Users,
          color: "text-blue-600",
          bg: "bg-blue-50"
        },
        {
          title: "Interviews Scheduled",
          value: scheduledCount.toLocaleString(),
          trend: intDelta.label,
          isPositive: intDelta.isPositive,
          icon: CalendarClock,
          color: "text-indigo-600",
          bg: "bg-indigo-50"
        },
        {
          title: "Interviews Rated",
          value: ratedCount.toLocaleString(),
          trend: ratedDelta.label,
          isPositive: ratedDelta.isPositive,
          icon: Star,
          color: "text-amber-500",
          bg: "bg-amber-50"
        },
        {
          title: "Escalations",
          value: openEscCount.toString(),
          trend: openEscCount > 3 ? "High" : "Controlled",
          isPositive: openEscCount <= 3,
          icon: AlertTriangle,
          color: "text-rose-500",
          bg: "bg-rose-50"
        },
        {
          title: "Today's Interviews",
          value: todaysCount.toString(),
          trend: "Live",
          isPositive: true,
          icon: Clock,
          color: "text-emerald-600",
          bg: "bg-emerald-50"
        },
        {
          title: "No Of Postings",
          value: jobsCount.toString(),
          trend: "Active",
          isPositive: true,
          icon: Briefcase,
          color: "text-purple-600",
          bg: "bg-purple-50"
        }
      ],
      funnelData: [
        { name: 'Profiles Added', value: fCands.length },
        { name: 'Scheduled', value: scheduledCount },
        { name: 'Interviewed', value: completedCount },
        { name: 'Selected', value: selectedCount },
      ],
      timelineData: days.map((d) => tMap[d]),
    };
  }, [candidates, interviews, escalations, jobsCount, startDate, endDate]);

  const handleReload = () => {
    setStartDate("");
    setEndDate("");
    void loadDashboard();
  };

  return (
    <div className="w-full space-y-8">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 relative z-10">
        <div>
          <motion.h1 
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            className="text-2xl font-bold font-heading text-foreground"
          >
            Dashboard
          </motion.h1>
          <motion.p 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            className="text-slate-900 mt-2 font-medium"
          >
            Overview of your candidates and interviews.
          </motion.p>
        </div>

        {/* Sleek Inline Date Range Filter */}
        <motion.div 
          initial={{ opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          className="flex items-center gap-3"
        >
          <div className="flex items-center bg-white border border-slate-200 rounded-xl p-1 shadow-sm h-[42px] focus-within:ring-2 focus-within:ring-primary/20 focus-within:border-primary transition-all">
            <div className="flex items-center px-3 text-slate-900">
              <Calendar className="w-4 h-4 mr-2" />
              <input 
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="bg-transparent border-none text-sm font-medium focus:outline-none text-slate-700 w-auto min-w-[110px]"
              />
            </div>
            <ArrowRight className="w-4 h-4 text-slate-300 mx-1 shrink-0" />
            <div className="flex items-center px-3 text-slate-900">
              <input 
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="bg-transparent border-none text-sm font-medium focus:outline-none text-slate-700 w-auto min-w-[110px]"
              />
            </div>
          </div>
          
          <div className="flex gap-2 items-center">
            <button 
              onClick={handleReload}
              className="w-9 h-9 flex items-center justify-center bg-white border border-slate-200 text-slate-900 rounded-xl hover:bg-slate-50 hover:text-rose-500 transition-colors shadow-sm shrink-0"
              title="Clear Dates & Reload"
            >
              <RefreshCw className={`w-4 h-4 ${isLoading ? "animate-spin" : ""}`} />
            </button>
            <button 
              onClick={() => void loadDashboard()}
              className="w-9 h-9 flex items-center justify-center bg-primary text-white rounded-xl hover:bg-primary/90 transition-colors shadow-sm shadow-primary/20 shrink-0"
              title="Refresh numbers"
            >
              <Search className="w-4 h-4" />
            </button>
          </div>
        </motion.div>
      </div>

      {errorMsg && (
        <div className="px-4 py-3 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-sm font-semibold">
          {errorMsg}
        </div>
      )}

      <AdminBriefingCard
        title="Summary of your recruiting"
        subtitle="A short summary of interview results, open escalations and today's interviews"
        scope="antern_recruiter_dashboard"
        summaryData={{
          dateRange: { startDate: startDate || "All", endDate: endDate || "All" },
          jobsCount,
          kpis: kpis.map((k) => ({ title: k.title, value: k.value, trend: k.trend })),
          funnelData,
        }}
      />
      <TodayListCard />

      {/* KPIs Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {kpis.map((kpi, index) => (
          <motion.div
            key={kpi.title}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: index * 0.05 }}
            className="bg-white rounded-3xl border border-slate-100 shadow-sm p-6 flex flex-col relative overflow-hidden group"
          >
            <div className={`absolute top-0 right-0 w-24 h-24 ${kpi.bg} rounded-bl-full -z-10 transition-transform group-hover:scale-110 opacity-50`}></div>
            
            <div className="flex justify-between items-start mb-4">
              <div className={`w-12 h-12 rounded-2xl ${kpi.bg} flex items-center justify-center shrink-0`}>
                <kpi.icon className={`w-6 h-6 ${kpi.color}`} />
              </div>
              <div className={`flex items-center gap-1 text-sm font-bold ${kpi.isPositive ? 'text-emerald-600' : 'text-rose-500'}`}>
                {kpi.isPositive ? <TrendingUp className="w-4 h-4" /> : <TrendingDown className="w-4 h-4" />}
                {kpi.trend}
              </div>
            </div>

            <div>
              <h3 className="text-3xl font-bold text-slate-800 tracking-tight">
                {kpi.value}
              </h3>
              <p className="text-sm font-medium text-slate-900 mt-1">
                {kpi.title}
              </p>
            </div>
          </motion.div>
        ))}
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Funnel Chart */}
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3 }}
          className="bg-white p-6 rounded-3xl border border-slate-100 shadow-sm"
        >
          <div className="mb-6">
            <h3 className="text-lg font-bold text-slate-800">Candidates at each stage</h3>
            <p className="text-sm font-medium text-slate-900">Conversion across hiring stages</p>
          </div>
          <div className="h-[300px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={funnelData} layout="vertical" margin={{ top: 0, right: 30, left: 20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" horizontal={true} vertical={false} stroke="#f1f5f9" />
                <XAxis type="number" hide />
                <YAxis dataKey="name" type="category" axisLine={false} tickLine={false} tick={{ fill: '#0f172a', fontSize: 12, fontWeight: 600 }} width={100} />
                <Tooltip 
                  cursor={{ fill: '#f8fafc' }}
                  contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}
                />
                <Bar dataKey="value" radius={[0, 4, 4, 0]} barSize={32}>
                  {funnelData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </motion.div>

        {/* Timeline Chart */}
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.4 }}
          className="bg-white p-6 rounded-3xl border border-slate-100 shadow-sm"
        >
          <div className="mb-6">
            <h3 className="text-lg font-bold text-slate-800">Interviews & Profiles Trend</h3>
            <p className="text-sm font-medium text-slate-900">Weekly activity overview</p>
          </div>
          <div className="h-[300px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={timelineData} margin={{ top: 0, right: 0, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="colorInterviews" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.3}/>
                    <stop offset="95%" stopColor="#3b82f6" stopOpacity={0}/>
                  </linearGradient>
                  <linearGradient id="colorProfiles" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#8b5cf6" stopOpacity={0.3}/>
                    <stop offset="95%" stopColor="#8b5cf6" stopOpacity={0}/>
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: '#0f172a', fontSize: 12 }} dy={10} />
                <YAxis axisLine={false} tickLine={false} tick={{ fill: '#0f172a', fontSize: 12 }} />
                <Tooltip 
                  contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}
                />
                <Area type="monotone" dataKey="profiles" stroke="#8b5cf6" strokeWidth={3} fillOpacity={1} fill="url(#colorProfiles)" />
                <Area type="monotone" dataKey="interviews" stroke="#3b82f6" strokeWidth={3} fillOpacity={1} fill="url(#colorInterviews)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </motion.div>
      </div>
    </div>
  );
}

