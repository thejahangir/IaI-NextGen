// Helpers for the hiring company (Antern Client) and its recruiters (Antern Recruiter).
// Names and contact details stay in the browser: the AI gets ids like a1, j1 or t1 and counts.
import { useEffect, useState } from 'react';
import { HelperResult } from './HelperResult';
import { Link } from 'react-router-dom';
import {
  CalendarCheck, ClipboardList, FileBarChart, Handshake, ListChecks, Loader2, MessageSquareText, Printer, Send, Timer, Users,
} from 'lucide-react';
import { supabase, toLocalDateString, unwrapRel } from '../../lib/supabase';
import { callAI, useAI } from '../lib/ai';
import { useAuth } from '../lib/auth';
import { experienceText, locationText, payText, usePostedJobs, type PostedJob } from '../lib/jobs';
import { resolveClientCompany } from '../lib/portalData';
import { readResume } from '../lib/resume';
import { HiringSummary, withoutNames, type InterviewFacts } from './HiringAIComponents';
import { PanelError, PointList } from './panelParts';
import { SearchableSelect } from './SearchableSelect';
import SidePanel from './SidePanel';
import { AIChip, alertBox, card, CardHead, clip, CopyButton, interviewerSkills, slotStart, smallPlain, smallPrimary } from './SuperAdminAITools';

const LOAD_FAILED = 'The data could not be loaded. Check your connection and try again.';
const DAY_MS = 86_400_000;
const lower = (s: string) => s.trim().toLowerCase();
const fieldBox = 'block w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 outline-none focus:ring-2 focus:ring-brand/20 focus:border-brand';
const okBox = 'text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-100 rounded-xl px-4 py-2.5';
const average = (list: number[]) => (list.length ? Math.round((list.reduce((a, b) => a + b, 0) / list.length) * 10) / 10 : null);
const daysSince = (iso: string, now = Date.now()) => Math.max(0, Math.floor((now - Date.parse(iso)) / DAY_MS));
const median = (list: number[]) => {
  if (!list.length) return null;
  const s = [...list].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
};
const undecided = (status: string) => status === 'active' || status === 'in_process';
const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const splitSkills = (text: string) => text.split(/[,;/|]/).map((s) => s.trim()).filter(Boolean);

/** One status for each candidate, from their decision and interviews. */
type Stage = 'selected' | 'not_selected' | 'waiting_for_interview' | 'booked' | 'waiting_for_decision' | 'in_progress';

// ---- The company's data (Antern Client) ----

/** Everything the client helpers need, read once. The access rules already limit a client to their own company. */
async function loadCompanyData(userId: string | undefined) {
  if (!supabase) throw new Error(LOAD_FAILED);
  const { companyId } = await resolveClientCompany(userId);
  const own = <T,>(q: T) => (companyId ? (q as any).eq('company_id', companyId) : q) as T;
  // The department and panel links come from supabase/panels_departments.sql. Without it the helpers still work.
  const withLink = async (table: string, columns: string, link: string, scoped: boolean) => {
    const read = (c: string) => (scoped ? own(supabase!.from(table).select(c)) : supabase!.from(table).select(c));
    const first = await read(`${columns}, ${link}`);
    return first.error ? { ...(await read(columns)), linked: false } : { ...first, linked: true };
  };
  const [jobs, candidates, applications, interviews, vendors, panels, complaints] = await Promise.all([
    withLink('jobs', 'id, job_code, title, company_id, skills, status, starts_on, created_at', 'department:company_departments(name)', true),
    supabase.from('candidates').select('id, full_name, job_code, account_id, status, created_at, vendor_id, vendor_source, skill:skills(name)'),
    supabase.from('applications').select('job_id, account_id, status, created_at').neq('status', 'Withdrawn'),
    withLink('interviews', 'id, candidate_id, status, rating, scheduled_at, rated_at', 'panel_id', false),
    own(supabase.from('vendors').select('id, name, contract_end')),
    own(supabase.from('company_panels').select('id, full_name, primary_skills')),
    own(supabase.from('client_escalations').select('status, created_at')),
  ]);
  if (jobs.error || candidates.error || interviews.error) throw new Error(LOAD_FAILED);
  const allJobs = ((jobs.data ?? []) as any[]).map((j) => ({
    id: j.id as string,
    code: (j.job_code ?? '') as string,
    title: (j.title ?? '') as string,
    skills: (j.skills ?? []) as string[],
    open: j.status === 'Active',
    startsOn: (j.starts_on ?? j.created_at) as string,
    createdAt: j.created_at as string,
    department: (unwrapRel<any>(j.department)?.name ?? '') as string,
  }));
  const apps = ((applications.data ?? []) as any[]).map((a) => ({ jobId: a.job_id as string, accountId: (a.account_id ?? '') as string, status: a.status as string }));
  const ivs = ((interviews.data ?? []) as any[]).map((i) => ({
    candidateId: i.candidate_id as string,
    status: i.status as string,
    rating: i.rating === null || i.rating === undefined ? null : Number(i.rating),
    at: (i.scheduled_at ?? '') as string,
    ratedAt: (i.rated_at ?? '') as string,
    panelId: (i.panel_id ?? '') as string,
  }));
  const now = Date.now();
  const people = ((candidates.data ?? []) as any[]).map((c) => {
    const id = c.id as string;
    const accountId = (c.account_id ?? '') as string;
    const mine = ivs.filter((i) => i.candidateId === id && i.status !== 'cancelled').sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
    const app = accountId ? apps.find((a) => a.accountId === accountId) : undefined;
    const status = (c.status ?? 'active') as string;
    const done = mine.filter((i) => i.status === 'completed');
    const last = done[done.length - 1];
    const stage: Stage =
      status === 'hired' || ['Selected', 'Hired'].includes(app?.status ?? '') ? 'selected'
        : status === 'rejected' || app?.status === 'Rejected' ? 'not_selected'
          : mine.some((i) => i.status === 'scheduled' && Date.parse(i.at) > now) ? 'booked'
            : mine.length === 0 ? 'waiting_for_interview'
              : last && now - Date.parse(last.ratedAt || last.at) > 3 * DAY_MS ? 'waiting_for_decision'
                : 'in_progress';
    const ratings = done.map((i) => i.rating).filter((r): r is number => r !== null);
    return {
      id,
      name: (c.full_name ?? '') as string,
      jobCode: (c.job_code ?? '') as string,
      accountId,
      status,
      createdAt: c.created_at as string,
      vendorId: (c.vendor_id ?? '') as string,
      vendorSource: (c.vendor_source ?? '') as string,
      skill: (unwrapRel<any>(c.skill)?.name ?? '') as string,
      stage,
      interviewed: done.length > 0,
      rating: ratings.length ? ratings[ratings.length - 1] : null,
      waitingSince: (last?.ratedAt || last?.at || c.created_at) as string,
    };
  });
  /** The candidates of one job: added with its job code, or who applied. */
  const candidatesOf = (job: (typeof allJobs)[number]) => {
    const applied = new Set(apps.filter((a) => a.jobId === job.id).map((a) => a.accountId).filter(Boolean));
    return people.filter((p) => (p.jobCode && p.jobCode === job.code) || (p.accountId && applied.has(p.accountId)));
  };
  const jobIds = new Set(allJobs.map((j) => j.id));
  const jobCodes = new Set(allJobs.map((j) => j.code).filter(Boolean));
  const appliedHere = new Set(apps.filter((a) => jobIds.has(a.jobId)).map((a) => a.accountId).filter(Boolean));
  return {
    jobs: allJobs,
    people: people.filter((p) => jobCodes.has(p.jobCode) || (p.accountId && appliedHere.has(p.accountId))),
    interviews: ivs,
    vendors: ((vendors.data ?? []) as any[]).map((v) => ({ id: v.id as string, name: (v.name ?? '') as string, contractEnd: (v.contract_end ?? '') as string })),
    panels: ((panels.data ?? []) as any[]).map((p) => ({ id: p.id as string, name: (p.full_name ?? '') as string, skills: splitSkills(String(p.primary_skills ?? '')) })),
    /** True when interviews can name a panel member and jobs a department. */
    panelsLinked: interviews.linked,
    departmentsLinked: jobs.linked,
    complaints: ((complaints.data ?? []) as any[]).map((c) => ({ open: c.status !== 'resolved', createdAt: c.created_at as string })),
    candidatesOf,
  };
}
type CompanyData = Awaited<ReturnType<typeof loadCompanyData>>;

// ---- 1. Which agencies work best (Vendors) ----

const AGENCY_FALLBACK = 'Could not compare your agencies right now. Please try again.';

/** Vendors: which agencies send candidates who get selected, and which to talk to. */
export function AgencyScoreCard() {
  const { user } = useAuth();
  const [result, setResult] = useState<{ summary: string; useMore: { name: string; reason: string }[]; talkTo: { name: string; reason: string }[]; rows: { name: string; sent: number; selected: number; rating: number | null }[] } | null>(null);
  const ai = useAI(AGENCY_FALLBACK);

  const run = () =>
    ai.run(async () => {
      setResult(null);
      const d = await loadCompanyData(user?.id);
      const now = Date.now();
      const stats = d.vendors.slice(0, 20).map((v) => {
        const sent = d.people.filter((p) => p.vendorId === v.id || (!p.vendorId && p.vendorSource && lower(p.vendorSource) === lower(v.name)));
        const ratings = sent.map((p) => p.rating).filter((r): r is number => r !== null);
        const firstByJob = d.jobs
          .map((j) => {
            const theirs = sent.filter((p) => p.jobCode === j.code).map((p) => Date.parse(p.createdAt));
            return theirs.length ? Math.max(0, Math.round((Math.min(...theirs) - Date.parse(j.startsOn)) / DAY_MS)) : null;
          })
          .filter((n): n is number => n !== null);
        return {
          v,
          row: {
            sent: sent.length,
            interviewed: sent.filter((p) => p.interviewed).length,
            selected: sent.filter((p) => p.stage === 'selected').length,
            notSelected: sent.filter((p) => p.stage === 'not_selected').length,
            averageRating: average(ratings),
            daysToFirstCandidate: median(firstByJob),
            contractEndsInDays: v.contractEnd ? Math.round((Date.parse(v.contractEnd) - now) / DAY_MS) : null,
          },
        };
      });
      if (stats.length === 0) {
        setResult({ summary: 'You have no agencies yet. Add them on this page first.', useMore: [], talkTo: [], rows: [] });
        return;
      }
      const keys = stats.map((_, i) => `a${i + 1}`);
      const { agencyScore } = await callAI({ agencyScore: { agencies: stats.map((s, i) => ({ id: keys[i], ...s.row })) } }, AGENCY_FALLBACK);
      const r = agencyScore as { summary: string; useMore: { id: string; reason: string }[]; talkTo: { id: string; reason: string }[] };
      const named = (list: { id: string; reason: string }[]) =>
        list.map((p) => ({ name: stats[keys.indexOf(p.id)]?.v.name, reason: p.reason })).filter((p): p is { name: string; reason: string } => !!p.name);
      setResult({
        summary: r.summary,
        useMore: named(r.useMore),
        talkTo: named(r.talkTo),
        rows: stats.map((s) => ({ name: s.v.name, sent: s.row.sent, selected: s.row.selected, rating: s.row.averageRating })).sort((a, b) => b.sent - a.sent),
      });
    });

  const Picks = ({ title, tone, list }: { title: string; tone: string; list: { name: string; reason: string }[] }) => (
    <div className="space-y-2">
      <p className={`text-xs font-bold ${tone}`}>{title}</p>
      {list.length ? (
        <ul className="space-y-2">
          {list.map((p) => (
            <li key={p.name} className="rounded-xl border border-slate-200 p-3">
              <p className="font-bold text-slate-900">{p.name}</p>
              <p className="text-xs text-slate-900 mt-0.5">{p.reason}</p>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-xs text-slate-900">None for now.</p>
      )}
    </div>
  );

  return (
    <section aria-labelledby="agency-title" className={card}>
      <CardHead id="agency-title" icon={Handshake} title="Which agencies work best" note="Compares how many candidates each agency sent, how many were selected, how fast they sent them and their ratings.">
        <AIChip loading={ai.loading} busyText="Comparing..." label={result ? 'Compare Again' : 'Which Agencies Work Best'} onClick={() => void run()} />
      </CardHead>
      <HelperResult title="Which Agencies Work Best" icon={Handshake} loading={ai.loading} error={ai.error} ready={!!(result)} onAgain={() => void run()} againLabel="Compare Again" busyText="Comparing...">
        {result && (
        <div className="space-y-4 text-sm">
          <p className="text-slate-900">{result.summary}</p>
          {result.rows.length > 0 && (
            <>
              <div className="grid gap-4">
                <Picks title="Use more" tone="text-emerald-700" list={result.useMore} />
                <Picks title="Talk to" tone="text-rose-600" list={result.talkTo} />
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-slate-900">
                  <thead>
                    <tr className="text-left border-b border-slate-100">
                      <th className="py-1.5 pr-4 font-bold">Agency</th>
                      <th className="py-1.5 pr-4 font-bold">Sent</th>
                      <th className="py-1.5 pr-4 font-bold">Selected</th>
                      <th className="py-1.5 font-bold">Average rating</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.rows.map((r) => (
                      <tr key={r.name} className="border-b border-slate-50">
                        <td className="py-1.5 pr-4 font-bold">{r.name}</td>
                        <td className="py-1.5 pr-4">{r.sent}</td>
                        <td className="py-1.5 pr-4">{r.selected}</td>
                        <td className="py-1.5">{r.rating === null ? '—' : `${r.rating} of 5`}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
          <p className="text-xs text-slate-900">Only counts are sent, never agency or candidate names. Suggestions can be wrong.</p>
        </div>
        )}
      </HelperResult>
    </section>
  );
}

// ---- 2. Where hiring is slow (Dashboard) ----

const SLOW_FALLBACK = 'Could not check your hiring right now. Please try again.';
const STAGE_LABEL: Record<string, string> = {
  few_candidates: 'Few candidates',
  waiting_for_interview: 'Waiting for an interview',
  waiting_for_decision: 'Waiting for a decision',
  many_not_selected: 'Many not selected',
};

const jobCounts = (d: CompanyData, job: CompanyData['jobs'][number]) => {
  const list = d.candidatesOf(job);
  const count = (s: Stage) => list.filter((p) => p.stage === s).length;
  return {
    candidates: list.length,
    waitingForInterview: count('waiting_for_interview'),
    interviewsBooked: count('booked'),
    waitingForDecision: count('waiting_for_decision'),
    notSelected: count('not_selected'),
    selected: count('selected'),
  };
};

/** Dashboard: open jobs where candidates are stuck, and one fix for each. */
export function SlowHiringCard() {
  const { user } = useAuth();
  const [result, setResult] = useState<{
    summary: string;
    stuck: { code: string; title: string; department: string; where: string; problem: string; fix: string }[];
    checked: number;
    departments: { name: string; jobs: number; candidates: number; waitingForInterview: number; waitingForDecision: number; notSelected: number }[];
    linked: boolean;
  } | null>(null);
  const ai = useAI(SLOW_FALLBACK);

  const run = () =>
    ai.run(async () => {
      setResult(null);
      const d = await loadCompanyData(user?.id);
      const open = d.jobs.filter((j) => j.open).slice(0, 30);
      if (open.length === 0) {
        setResult({ summary: 'You have no open jobs right now.', stuck: [], checked: 0, departments: [], linked: d.departmentsLinked });
        return;
      }
      const rows = open.map((j, i) => ({ id: `j${i + 1}`, title: j.title.slice(0, 150), ...(j.department && { department: j.department.slice(0, 100) }), daysOpen: daysSince(j.startsOn), ...jobCounts(d, j) }));
      const byDepartment = new Map<string, { name: string; jobs: number; candidates: number; waitingForInterview: number; waitingForDecision: number; notSelected: number }>();
      for (const r of rows) {
        const name = r.department || 'No department';
        const g = byDepartment.get(name) ?? { name, jobs: 0, candidates: 0, waitingForInterview: 0, waitingForDecision: 0, notSelected: 0 };
        g.jobs += 1;
        g.candidates += r.candidates;
        g.waitingForInterview += r.waitingForInterview;
        g.waitingForDecision += r.waitingForDecision;
        g.notSelected += r.notSelected;
        byDepartment.set(name, g);
      }
      const { slowHiring } = await callAI({ slowHiring: { jobs: rows } }, SLOW_FALLBACK);
      const r = slowHiring as { summary: string; stuck: { id: string; where: string; problem: string; fix: string }[] };
      setResult({
        summary: r.summary,
        checked: open.length,
        stuck: r.stuck
          .map((s) => ({ ...s, job: open[rows.findIndex((x) => x.id === s.id)] }))
          .filter((s) => s.job)
          .map((s) => ({ code: s.job.code, title: s.job.title, department: s.job.department, where: s.where, problem: s.problem, fix: s.fix })),
        departments: [...byDepartment.values()].sort((a, b) => b.waitingForInterview + b.waitingForDecision - (a.waitingForInterview + a.waitingForDecision)),
        linked: d.departmentsLinked,
      });
    });

  return (
    <section aria-labelledby="slow-title" className={card}>
      <CardHead id="slow-title" icon={Timer} title="Where hiring is slow" note="Finds open jobs where candidates are stuck: waiting for an interview, waiting for a decision or often not selected.">
        <AIChip loading={ai.loading} busyText="Checking..." label={result ? 'Check Again' : 'Where Hiring Is Slow'} onClick={() => void run()} />
      </CardHead>
      <HelperResult title="Where Hiring Is Slow" icon={Timer} loading={ai.loading} error={ai.error} ready={!!(result)} onAgain={() => void run()} busyText="Checking...">
        {result && (
        <div className="space-y-3 text-sm">
          <p className="text-slate-900">{result.summary}</p>
          {result.stuck.length > 0 ? (
            <ul className="grid gap-3">
              {result.stuck.map((s) => (
                <li key={s.code + s.title} className="rounded-xl border border-slate-200 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-bold text-slate-900">{s.code} • {s.title}</p>
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-amber-700 border border-amber-100">{STAGE_LABEL[s.where] ?? s.where}</span>
                  </div>
                  {s.department && <p className="text-xs text-slate-900 mt-0.5">{s.department}</p>}
                  <p className="text-xs text-slate-900 mt-1">{s.problem}</p>
                  <p className="text-xs text-brand-strong font-bold mt-1">Fix: {s.fix}</p>
                </li>
              ))}
            </ul>
          ) : (
            result.checked > 0 && <p className={okBox}>All {result.checked} open jobs are moving well.</p>
          )}
          {result.departments.length > 1 && (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-slate-900">
                <thead>
                  <tr className="text-left border-b border-slate-100">
                    <th className="py-1.5 pr-4 font-bold">Department</th>
                    <th className="py-1.5 pr-4 font-bold">Open jobs</th>
                    <th className="py-1.5 pr-4 font-bold">Candidates</th>
                    <th className="py-1.5 pr-4 font-bold">Waiting for an interview</th>
                    <th className="py-1.5 pr-4 font-bold">Waiting for a decision</th>
                    <th className="py-1.5 font-bold">Not selected</th>
                  </tr>
                </thead>
                <tbody>
                  {result.departments.map((g) => (
                    <tr key={g.name} className="border-b border-slate-50">
                      <td className="py-1.5 pr-4 font-bold">{g.name}</td>
                      <td className="py-1.5 pr-4">{g.jobs}</td>
                      <td className="py-1.5 pr-4">{g.candidates}</td>
                      <td className="py-1.5 pr-4">{g.waitingForInterview}</td>
                      <td className="py-1.5 pr-4">{g.waitingForDecision}</td>
                      <td className="py-1.5">{g.notSelected}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="text-xs text-slate-900">
            {result.linked ? 'Grouped by the department chosen on each job.' : 'Jobs cannot name a department yet: run supabase/panels_departments.sql.'} Only counts are sent, never names. Suggestions can be wrong.
          </p>
        </div>
        )}
      </HelperResult>
    </section>
  );
}

// ---- 3. Is my interview panel enough (Company Panels) ----

const PANEL_FALLBACK = 'Could not check your interview panel right now. Please try again.';

/** Company Panels: skills the open jobs need that the company's own interviewers do not cover. */
export function PanelCheckCard() {
  const { user } = useAuth();
  const [result, setResult] = useState<{
    summary: string;
    missing: { skill: string; advice: string }[];
    stretched: { skill: string; advice: string }[];
    busy: { name: string; next14: number; advice: string }[];
    rows: { skill: string; openJobs: number; interviewsComingUp: number; panelMembers: number }[];
    linked: boolean;
  } | null>(null);
  const ai = useAI(PANEL_FALLBACK);

  const run = () =>
    ai.run(async () => {
      setResult(null);
      const d = await loadCompanyData(user?.id);
      const open = d.jobs.filter((j) => j.open);
      const now = Date.now();
      const bySkill = new Map<string, { skill: string; openJobs: number; interviewsComingUp: number; panelMembers: number }>();
      for (const j of open) {
        for (const s of j.skills) {
          const k = lower(s);
          if (!k) continue;
          const row = bySkill.get(k) ?? { skill: s.slice(0, 60), openJobs: 0, interviewsComingUp: 0, panelMembers: d.panels.filter((p) => p.skills.some((x) => lower(x) === k)).length };
          row.openJobs += 1;
          bySkill.set(k, row);
        }
      }
      const people = new Map(d.people.map((p) => [p.id, p]));
      for (const i of d.interviews) {
        const at = Date.parse(i.at);
        if (i.status !== 'scheduled' || at < now || at > now + 14 * DAY_MS) continue;
        const row = bySkill.get(lower(people.get(i.candidateId)?.skill ?? ''));
        if (row) row.interviewsComingUp += 1;
      }
      const rows = [...bySkill.values()].sort((a, b) => b.openJobs + b.interviewsComingUp - (a.openJobs + a.interviewsComingUp)).slice(0, 30);
      if (rows.length === 0) {
        setResult({ summary: 'You have no open jobs, so there is nothing to check yet.', missing: [], stretched: [], busy: [], rows: [], linked: d.panelsLinked });
        return;
      }
      // Each panel member's interviews, when interviews can name a panel member.
      const members = d.panelsLinked
        ? d.panels.slice(0, 40).map((m, n) => ({
            m,
            row: {
              id: `m${n + 1}`,
              skills: m.skills.slice(0, 10).map((s) => s.slice(0, 60)),
              next14: d.interviews.filter((i) => i.panelId === m.id && i.status === 'scheduled' && Date.parse(i.at) >= now && Date.parse(i.at) <= now + 14 * DAY_MS).length,
              last30: d.interviews.filter((i) => i.panelId === m.id && i.status === 'completed' && now - Date.parse(i.at) <= 30 * DAY_MS).length,
            },
          }))
        : [];
      const { panelCheck } = await callAI(
        { panelCheck: { panelSize: d.panels.length, skills: rows, ...(members.length && { members: members.map((x) => x.row) }) } },
        PANEL_FALLBACK
      );
      const r = panelCheck as { summary: string; missing: { skill: string; advice: string }[]; stretched: { skill: string; advice: string }[]; busy?: { id: string; advice: string }[] };
      setResult({
        summary: r.summary,
        missing: r.missing,
        stretched: r.stretched,
        busy: (r.busy ?? []).flatMap((b) => {
          const x = members.find((y) => y.row.id === b.id);
          return x ? [{ name: x.m.name, next14: x.row.next14, advice: b.advice }] : [];
        }),
        rows,
        linked: d.panelsLinked,
      });
    });

  return (
    <section aria-labelledby="panel-title" className={card}>
      <CardHead id="panel-title" icon={Users} title="Is my interview panel enough" note="Compares your interviewers' skills with the skills your open jobs need and the interviews coming up in the next 14 days.">
        <AIChip loading={ai.loading} busyText="Checking..." label={result ? 'Check Again' : 'Is My Interview Panel Enough'} onClick={() => void run()} />
      </CardHead>
      <HelperResult title="Is My Interview Panel Enough" icon={Users} loading={ai.loading} error={ai.error} ready={!!(result)} onAgain={() => void run()} busyText="Checking...">
        {result && (
        <div className="space-y-4 text-sm">
          <p className="text-slate-900">{result.summary}</p>
          {result.rows.length > 0 && (
            <>
              <div className="grid gap-4">
                <div className="space-y-2">
                  <p className="text-xs font-bold text-rose-600">Nobody on the panel has</p>
                  {result.missing.length ? (
                    <ul className="space-y-2">
                      {result.missing.map((g) => (
                        <li key={g.skill} className="rounded-xl border border-rose-100 bg-rose-50/40 p-3">
                          <p className="font-bold text-slate-900">{g.skill}</p>
                          <p className="text-xs text-slate-900 mt-0.5">{g.advice}</p>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-xs text-slate-900">Every skill is covered.</p>
                  )}
                </div>
                <div className="space-y-2">
                  <p className="text-xs font-bold text-amber-700">Too few people for the interviews</p>
                  {result.stretched.length ? (
                    <ul className="space-y-2">
                      {result.stretched.map((g) => (
                        <li key={g.skill} className="rounded-xl border border-amber-100 bg-amber-50/40 p-3">
                          <p className="font-bold text-slate-900">{g.skill}</p>
                          <p className="text-xs text-slate-900 mt-0.5">{g.advice}</p>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-xs text-slate-900">No skill is short of people.</p>
                  )}
                </div>
              </div>
              {result.busy.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-bold text-amber-700">Busiest panel members</p>
                  <ul className="grid gap-2">
                    {result.busy.map((b) => (
                      <li key={b.name} className="rounded-xl border border-amber-100 bg-amber-50/40 p-3">
                        <p className="font-bold text-slate-900">{b.name} • {b.next14} {b.next14 === 1 ? 'interview' : 'interviews'} in 14 days</p>
                        <p className="text-xs text-slate-900 mt-0.5">{b.advice}</p>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-slate-900">
                  <thead>
                    <tr className="text-left border-b border-slate-100">
                      <th className="py-1.5 pr-4 font-bold">Skill</th>
                      <th className="py-1.5 pr-4 font-bold">Open jobs</th>
                      <th className="py-1.5 pr-4 font-bold">Interviews in 14 days</th>
                      <th className="py-1.5 font-bold">Panel members</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.rows.map((r) => (
                      <tr key={r.skill} className="border-b border-slate-50">
                        <td className="py-1.5 pr-4 font-bold">{r.skill}</td>
                        <td className="py-1.5 pr-4">{r.openJobs}</td>
                        <td className="py-1.5 pr-4">{r.interviewsComingUp}</td>
                        <td className={`py-1.5 ${r.panelMembers === 0 ? 'text-rose-600 font-bold' : ''}`}>{r.panelMembers}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
          <p className="text-xs text-slate-900">
            {result.linked ? "Counts each panel member's interviews." : 'Interviews cannot name a panel member yet: run supabase/panels_departments.sql to count how busy each one is.'} Only skills and counts are sent, never names.
          </p>
        </div>
        )}
      </HelperResult>
    </section>
  );
}

// ---- 4. Hiring report for my managers (Dashboard) ----

const REPORT_FALLBACK = 'Could not write the hiring report right now. Please try again.';
const REPORT_LABELS: Record<string, string> = {
  newCandidates: 'New candidates',
  interviewsDone: 'Interviews done',
  averageRating: 'Average rating',
  newJobs: 'New jobs',
  complaintsRaised: 'Complaints raised',
};
interface ClientReport {
  headline: string;
  wentWell: string[];
  problems: string[];
  actions: string[];
  thisWeek: Record<string, number | null>;
  lastWeek: Record<string, number | null>;
  waiting: { name: string; job: string; rating: number; days: number }[];
}

/** Dashboard: a weekly hiring report for the company's own managers, to copy or print. */
export function ClientReportCard() {
  const { user } = useAuth();
  const [report, setReport] = useState<ClientReport | null>(null);
  const ai = useAI(REPORT_FALLBACK);

  const run = () =>
    ai.run(async () => {
      setReport(null);
      const d = await loadCompanyData(user?.id);
      const now = Date.now();
      const week = (from: number, to: number) => {
        const inside = (iso: string) => !!iso && now - Date.parse(iso) >= from * DAY_MS && now - Date.parse(iso) < to * DAY_MS;
        const ids = new Set(d.people.map((p) => p.id));
        const done = d.interviews.filter((i) => ids.has(i.candidateId) && i.status === 'completed' && inside(i.ratedAt || i.at));
        return {
          newCandidates: d.people.filter((p) => inside(p.createdAt)).length,
          interviewsDone: done.length,
          averageRating: average(done.map((i) => i.rating).filter((r): r is number => r !== null)),
          newJobs: d.jobs.filter((j) => inside(j.createdAt)).length,
          complaintsRaised: d.complaints.filter((c) => inside(c.createdAt)).length,
        };
      };
      const open = d.jobs.filter((j) => j.open);
      const nowCounts = {
        openJobs: open.length,
        openJobsWithNoCandidates: open.filter((j) => d.candidatesOf(j).length === 0).length,
        candidatesInProgress: d.people.filter((p) => undecided(p.status) && p.stage !== 'selected' && p.stage !== 'not_selected').length,
        waitingForDecision: d.people.filter((p) => p.stage === 'waiting_for_decision').length,
        selectedSoFar: d.people.filter((p) => p.stage === 'selected').length,
        notSelectedSoFar: d.people.filter((p) => p.stage === 'not_selected').length,
        openComplaints: d.complaints.filter((c) => c.open).length,
      };
      const thisWeek = week(0, 7);
      const lastWeek = week(7, 14);
      const { clientReport } = await callAI({ clientReport: { thisWeek, lastWeek, now: nowCounts } }, REPORT_FALLBACK);
      const r = clientReport as Omit<ClientReport, 'thisWeek' | 'lastWeek' | 'waiting'>;
      const codeTitle = new Map(d.jobs.map((j) => [j.code, j.title]));
      const waiting = d.people
        .filter((p) => p.stage === 'waiting_for_decision' && p.rating !== null)
        .sort((a, b) => b.rating! - a.rating!)
        .slice(0, 3)
        .map((p) => ({ name: p.name, job: codeTitle.get(p.jobCode) ?? p.jobCode, rating: p.rating!, days: daysSince(p.waitingSince, now) }));
      setReport({ ...r, thisWeek, lastWeek, waiting });
    });

  const asText = (r: ClientReport) =>
    [
      `Hiring report, ${new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}`,
      '',
      r.headline,
      '',
      'What went well:', ...r.wentWell.map((x) => `- ${x}`),
      '', 'Problems:', ...r.problems.map((x) => `- ${x}`),
      '', 'To do this week:', ...r.actions.map((x) => `- ${x}`),
      ...(r.waiting.length ? ['', 'Best candidates waiting for a decision:', ...r.waiting.map((w) => `- ${w.name}, ${w.job}: ${w.rating} of 5, waiting ${w.days} days`)] : []),
    ].join('\n');

  const print = (r: ClientReport) => {
    const w = window.open('', '_blank', 'width=720,height=800');
    if (!w) return;
    const list = (title: string, items: string[]) => (items.length ? `<h2>${title}</h2><ul>${items.map((x) => `<li>${escapeHtml(x)}</li>`).join('')}</ul>` : '');
    w.document.write(
      `<!doctype html><title>Hiring report</title><body style="font-family:system-ui,sans-serif;color:#262626;max-width:640px;margin:32px auto;line-height:1.5">` +
        `<h1>Hiring report</h1><p>${escapeHtml(new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' }))}</p>` +
        `<p><strong>${escapeHtml(r.headline)}</strong></p>${list('What went well', r.wentWell)}${list('Problems', r.problems)}${list('To do this week', r.actions)}` +
        list('Best candidates waiting for a decision', r.waiting.map((x) => `${x.name}, ${x.job}: ${x.rating} of 5, waiting ${x.days} days`)) +
        `</body>`
    );
    w.document.close();
    w.focus();
    w.print();
  };

  return (
    <section aria-labelledby="client-report-title" className={card}>
      <CardHead id="client-report-title" icon={FileBarChart} title="Hiring report for my managers" note="The last 7 days next to the 7 days before: jobs, candidates, interviews and problems, ready to copy or print.">
        <AIChip loading={ai.loading} busyText="Writing..." label={report ? 'Write Again' : 'Hiring Report'} onClick={() => void run()} />
      </CardHead>
      <HelperResult title="Hiring Report for My Managers" icon={FileBarChart} loading={ai.loading} error={ai.error} ready={!!(report)} onAgain={() => void run()} againLabel="Write Again" busyText="Writing...">
        {report && (
        <div className="space-y-4 text-sm">
          <p className="font-semibold text-slate-900">{report.headline}</p>
          <dl className="grid gap-4">
            <PointList title="What went well" className="text-emerald-700" points={report.wentWell} empty="Nothing to report." />
            <PointList title="Problems" className="text-rose-600" points={report.problems} empty="No problems." />
            <PointList title="To do this week" className="text-brand-strong" points={report.actions} />
          </dl>
          {report.waiting.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-bold text-slate-900">Best candidates waiting for a decision</p>
              <ul className="grid gap-2">
                {report.waiting.map((w) => (
                  <li key={w.name + w.job} className="rounded-xl border border-slate-200 p-3">
                    <p className="font-bold text-slate-900">{w.name} • {w.rating} of 5</p>
                    <p className="text-xs text-slate-900 mt-0.5">{w.job}, waiting {w.days} {w.days === 1 ? 'day' : 'days'}</p>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-slate-900">
              <thead>
                <tr className="text-left border-b border-slate-100">
                  <th className="py-1.5 pr-4 font-bold">Number</th>
                  <th className="py-1.5 pr-4 font-bold">Last 7 days</th>
                  <th className="py-1.5 font-bold">7 days before</th>
                </tr>
              </thead>
              <tbody>
                {Object.keys(REPORT_LABELS).map((k) => (
                  <tr key={k} className="border-b border-slate-50">
                    <td className="py-1.5 pr-4">{REPORT_LABELS[k]}</td>
                    <td className="py-1.5 pr-4 font-bold">{report.thisWeek[k] ?? '—'}</td>
                    <td className="py-1.5">{report.lastWeek[k] ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex flex-wrap gap-2">
            <CopyButton text={asText(report)} label="Copy Report" />
            <button type="button" onClick={() => print(report)} className={smallPlain}>
              <Printer className="w-3.5 h-3.5" aria-hidden="true" />
              Print
            </button>
          </div>
          <p className="text-xs text-slate-900">Only counts are sent, never names. The names above are added on your screen.</p>
        </div>
        )}
      </HelperResult>
    </section>
  );
}

// ---- 5. What to do today (Recruiter Dashboard) ----

const TODAY_FALLBACK = 'Could not plan your day right now. Please try again.';
type TodayKind = 'no_interview' | 'feedback_missing' | 'decision_overdue' | 'follow_up_due';
const KIND_LABEL: Record<TodayKind, string> = {
  no_interview: 'No interview booked',
  feedback_missing: 'Feedback missing',
  decision_overdue: 'Decision overdue',
  follow_up_due: 'Follow-up date passed',
};

/** The candidates waiting on a recruiter. Only jobs given to this recruiter, or every open job when none are. */
async function waitingOnMe(email: string | undefined) {
  if (!supabase) throw new Error(LOAD_FAILED);
  const me = email ? await supabase.from('iai_users').select('id').eq('email', email).maybeSingle() : { data: null };
  const [jobs, candidates, applications, interviews, followUps] = await Promise.all([
    supabase.from('jobs').select('id, job_code, title, status, assigned_to'),
    supabase.from('candidates').select('id, full_name, job_code, account_id, status, created_at, skill:skills(name)'),
    supabase.from('applications').select('job_id, account_id').neq('status', 'Withdrawn'),
    supabase.from('interviews').select('candidate_id, status, rating, scheduled_at, rated_at'),
    supabase.from('follow_ups').select('entity_type, entity_id, due_date, status').eq('status', 'pending'),
  ]);
  if (jobs.error || candidates.error || interviews.error) throw new Error(LOAD_FAILED);
  const myId = (me.data as any)?.id as string | undefined;
  const open = ((jobs.data ?? []) as any[]).filter((j) => j.status === 'Active');
  const mine = myId ? open.filter((j) => j.assigned_to === myId) : [];
  const scope = mine.length ? mine : open;
  const byCode = new Map(scope.map((j) => [j.job_code as string, j]));
  const byId = new Map(scope.map((j) => [j.id as string, j]));
  const appliedTo = new Map<string, any>();
  for (const a of (applications.data ?? []) as any[]) if (a.account_id && byId.has(a.job_id)) appliedTo.set(a.account_id, byId.get(a.job_id));
  const now = Date.now();
  const today = toLocalDateString(new Date());
  const due = new Map<string, string>();
  for (const f of (followUps.data ?? []) as any[]) if (f.entity_type === 'candidate' && f.due_date <= today) due.set(f.entity_id, f.due_date);
  const items: { name: string; code: string; title: string; kind: TodayKind; daysWaiting: number; skill: string; rating: number | null }[] = [];
  for (const c of (candidates.data ?? []) as any[]) {
    const job = byCode.get(c.job_code) ?? (c.account_id ? appliedTo.get(c.account_id) : undefined);
    if (!job || !undecided(c.status ?? 'active')) continue;
    const ivs = ((interviews.data ?? []) as any[]).filter((i) => i.candidate_id === c.id && i.status !== 'cancelled').sort((a, b) => Date.parse(a.scheduled_at) - Date.parse(b.scheduled_at));
    const last = ivs[ivs.length - 1];
    const base = { name: (c.full_name ?? '') as string, code: job.job_code as string, title: job.title as string, skill: (unwrapRel<any>(c.skill)?.name ?? '') as string };
    const lastRating = [...ivs].reverse().find((i) => i.rating !== null && i.rating !== undefined)?.rating ?? null;
    let kind: TodayKind | null = null;
    let since = c.created_at as string;
    if (ivs.length === 0) kind = 'no_interview';
    else if (last && Date.parse(last.scheduled_at) < now - DAY_MS && (last.rating === null || last.rating === undefined) && last.status !== 'no_show') {
      kind = 'feedback_missing';
      since = last.scheduled_at;
    } else if (last && last.status === 'completed' && last.rating !== null && now - Date.parse(last.rated_at || last.scheduled_at) > 3 * DAY_MS) {
      kind = 'decision_overdue';
      since = last.rated_at || last.scheduled_at;
    } else if (due.has(c.id)) {
      kind = 'follow_up_due';
      since = `${due.get(c.id)}T00:00:00`;
    }
    if (kind) items.push({ ...base, kind, daysWaiting: daysSince(since, now), rating: lastRating === null ? null : Number(lastRating) });
  }
  return { items: items.sort((a, b) => b.daysWaiting - a.daysWaiting).slice(0, 30), scopedToMe: mine.length > 0 };
}

/** Recruiter Dashboard: who is waiting on me, most urgent first, with the next step. */
export function TodayListCard() {
  const { user } = useAuth();
  const [result, setResult] = useState<{ summary: string; scopedToMe: boolean; order: { name: string; code: string; title: string; kind: TodayKind; daysWaiting: number; why: string; step: string }[] } | null>(null);
  const ai = useAI(TODAY_FALLBACK);

  const run = () =>
    ai.run(async () => {
      setResult(null);
      const { items, scopedToMe } = await waitingOnMe(user?.email);
      if (items.length === 0) {
        setResult({ summary: 'Nobody is waiting on you today.', scopedToMe, order: [] });
        return;
      }
      const keys = items.map((_, i) => `t${i + 1}`);
      const { todayList } = await callAI(
        {
          todayList: {
            items: items.map((it, i) => ({ id: keys[i], kind: it.kind, daysWaiting: Math.min(10_000, it.daysWaiting), skill: it.skill.slice(0, 60), job: it.title.slice(0, 150), rating: it.rating })),
          },
        },
        TODAY_FALLBACK
      );
      const r = todayList as { summary: string; order: { id: string; why: string; step: string }[] };
      setResult({
        summary: r.summary,
        scopedToMe,
        order: r.order.map((o) => ({ ...items[keys.indexOf(o.id)], why: o.why, step: o.step })).filter((o) => o.name !== undefined),
      });
    });

  return (
    <section aria-labelledby="today-title" className={card}>
      <CardHead id="today-title" icon={ClipboardList} title="What to do today" note="Candidates waiting on you: no interview booked, feedback missing, a decision overdue or a follow-up date passed.">
        <AIChip loading={ai.loading} busyText="Planning..." label={result ? 'Plan Again' : 'What to Do Today'} onClick={() => void run()} />
      </CardHead>
      <HelperResult title="What to Do Today" icon={ClipboardList} loading={ai.loading} error={ai.error} ready={!!(result)} onAgain={() => void run()} againLabel="Plan Again" busyText="Planning...">
        {result && (
        <div className="space-y-3 text-sm">
          <p className="text-slate-900">{result.summary}</p>
          {result.order.length > 0 ? (
            <ol className="space-y-2">
              {result.order.map((o, i) => (
                <li key={o.name + o.code} className="rounded-xl border border-slate-200 p-3 flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-bold text-slate-900">
                      {i + 1}. {o.name} <span className="font-medium">• {o.code} {o.title}</span>
                    </p>
                    <p className="text-xs text-slate-900 mt-0.5">
                      <span className="font-bold text-amber-700">{KIND_LABEL[o.kind]}</span>, {o.daysWaiting} {o.daysWaiting === 1 ? 'day' : 'days'}. {o.why}
                    </p>
                    <p className="text-xs text-brand-strong font-bold mt-1">Next: {o.step}</p>
                  </div>
                  <Link to={`/dashboard/antern-recruiter/postings/${encodeURIComponent(o.code)}/profiles`} className={smallPlain}>
                    Open Job
                  </Link>
                </li>
              ))}
            </ol>
          ) : (
            <p className={okBox}>You are up to date.</p>
          )}
          <p className="text-xs text-slate-900">
            {result.scopedToMe ? 'Only the jobs given to you.' : 'No jobs are given to you yet, so this shows every open job.'} Names are never sent.
          </p>
        </div>
        )}
      </HelperResult>
    </section>
  );
}

// ---- 6. Suggest interview rounds (Post Job, Interview Process) ----

const ROUNDS_FALLBACK = 'Could not suggest rounds right now. Please try again.';
interface RoundIdea { name: string; type: 'Technical' | 'Managerial' | 'HR'; checks: string[]; minutes: number }

/** Side panel: the interview rounds for one job, which can be added to its interview process. */
export function RoundPlanPanel({ job, onClose, onSaved }: { job: PostedJob | null; onClose: () => void; onSaved?: () => void }) {
  const [plan, setPlan] = useState<{ summary: string; rounds: RoundIdea[] } | null>(null);
  const [forId, setForId] = useState('');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [saveError, setSaveError] = useState('');
  const ai = useAI(ROUNDS_FALLBACK);

  const run = (j: PostedJob) => {
    setPlan(null);
    setSaved(false);
    setSaveError('');
    setForId(j.id);
    void ai.run(async () => {
      const { roundPlan } = await callAI(
        { roundPlan: { title: j.jobTitle.slice(0, 150), skills: j.skills.slice(0, 15).map((s) => s.slice(0, 60)), experience: experienceText(j), workMode: j.workMode } },
        ROUNDS_FALLBACK
      );
      setPlan(roundPlan as { summary: string; rounds: RoundIdea[] });
    });
  };
  useEffect(() => {
    if (job && forId !== job.id) run(job);
  }, [job?.id]);

  const save = async () => {
    if (!supabase || !job || !plan) return;
    setSaving(true);
    setSaveError('');
    const { count } = await supabase.from('interview_processes').select('id', { count: 'exact', head: true }).eq('job_id', job.id);
    const start = (count ?? 0) + 1;
    const { error } = await supabase.from('interview_processes').insert(
      plan.rounds.map((r, i) => ({
        job_id: job.id,
        round_number: start + i,
        round_name: r.name.slice(0, 80),
        round_type: r.type === 'Technical' ? 'Technical' : 'Managerial',
        description: clip(`Checks: ${r.checks.join('; ')}. About ${r.minutes} minutes.`, 500),
      }))
    );
    setSaving(false);
    if (error) {
      setSaveError('The rounds were not added. Check your connection and try again.');
      return;
    }
    setSaved(true);
    onSaved?.();
  };

  return (
    <SidePanel
      open={!!job}
      onOpenChange={(open) => {
        if (!open) {
          setForId('');
          setPlan(null);
          setSaved(false);
          onClose();
        }
      }}
      title="Suggest Interview Rounds"
      icon={ListChecks}
    >
      {job && (
        <div className="flex-1 overflow-y-auto p-6 space-y-4 text-sm">
          <div className="rounded-xl bg-slate-50 border border-slate-100 p-3">
            <p className="font-bold text-slate-900">{job.jobCode} • {job.jobTitle}</p>
            <p className="text-xs text-slate-900">{job.skills.slice(0, 5).join(', ')} • {experienceText(job)}</p>
          </div>
          {ai.loading && (
            <p role="status" className="flex items-center gap-2 text-slate-900">
              <Loader2 className="w-4 h-4 animate-spin text-brand-strong" aria-hidden="true" />
              Planning the rounds...
            </p>
          )}
          <PanelError error={ai.error} onRetry={() => run(job)} />
          {plan && !ai.loading && (
            <div className="space-y-3">
              <p className="text-slate-900">{plan.summary}</p>
              <ol className="space-y-2">
                {plan.rounds.map((r, i) => (
                  <li key={r.name + i} className="rounded-xl border border-slate-200 p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-bold text-slate-900">Round {i + 1}: {r.name}</p>
                      <span className="text-[11px] font-bold text-slate-900">{r.type} • {r.minutes} min</span>
                    </div>
                    <ul className="mt-1 list-disc pl-5 text-xs text-slate-900 space-y-0.5">
                      {r.checks.map((c) => <li key={c}>{c}</li>)}
                    </ul>
                  </li>
                ))}
              </ol>
              {saveError && <p role="alert" className={alertBox}>{saveError}</p>}
              {saved ? (
                <p role="status" className={okBox}>Added {plan.rounds.length} rounds to this job's interview process.</p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={() => void save()} disabled={saving} className={smallPrimary}>
                    {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />}
                    Add These Rounds
                  </button>
                  <button type="button" onClick={() => run(job)} className={smallPlain}>Suggest Again</button>
                </div>
              )}
              <p className="text-xs text-slate-900">Uses only the job title, skills and experience. Check the rounds before you add them.</p>
            </div>
          )}
        </div>
      )}
    </SidePanel>
  );
}

/** Interview Process: choose a job, then plan its rounds in the side panel. */
export function RoundPlanCard({ onSaved }: { onSaved: () => void }) {
  const { jobs, loading, error } = usePostedJobs();
  const [jobId, setJobId] = useState('');
  const [open, setOpen] = useState<PostedJob | null>(null);
  const active = jobs.filter((j) => j.status === 'Active');
  return (
    <section aria-labelledby="round-plan-title" className={card}>
      <CardHead id="round-plan-title" icon={ListChecks} title="Suggest interview rounds for a job" note="Choose a job. It suggests the rounds and what each one should check, from the job's skills and experience." />
      {error && <p role="alert" className={alertBox}>{error}</p>}
      <div className="flex flex-col sm:flex-row sm:items-end gap-3">
        <div className="space-y-1 flex-1 min-w-0">
          <label htmlFor="round-job" className="text-xs font-bold text-slate-900">Job</label>
          <select id="round-job" value={jobId} onChange={(e) => setJobId(e.target.value)} className={`${fieldBox} min-h-9`}>
            <option value="">{loading ? 'Loading jobs...' : 'Choose a job'}</option>
            {active.map((j) => <option key={j.id} value={j.id}>{j.jobCode} • {j.jobTitle}</option>)}
          </select>
        </div>
        <AIChip loading={false} busyText="" label="Suggest Interview Rounds" disabled={!jobId} onClick={() => setOpen(active.find((j) => j.id === jobId) ?? null)} />
      </div>
      <RoundPlanPanel job={open} onClose={() => setOpen(null)} onSaved={onSaved} />
    </section>
  );
}

// ---- 7. Questions for this candidate (Posting Profiles) ----

const QUESTIONS_FALLBACK = 'Could not write questions right now. Please try again.';
export interface CandidateForQuestions {
  dbId: string;
  name: string;
  jobCode: string;
  primarySkill: string;
  experience: string;
  designation: string;
  roundName: string;
  resumeUrl: string;
}

/** Downloads a stored resume and reads its text, without contact details. Empty when it cannot be read. */
export async function storedResumeText(stored: string, name: string) {
  if (!supabase || !stored) return '';
  try {
    const path = decodeURIComponent(stored.split('/resumes/').pop() ?? stored);
    const { data } = await supabase.storage.from('resumes').download(path);
    if (!data) return '';
    const file = new File([data], path.split('/').pop() || 'resume.pdf', { type: data.type });
    const { text } = await readResume(file);
    return clip(withoutNames(text, [name]), 4000);
  } catch {
    return '';
  }
}

/** Side panel: questions for one candidate in the coming round, from the resume and earlier feedback. */
export function CandidateQuestionsPanel({ candidate, onClose }: { candidate: CandidateForQuestions | null; onClose: () => void }) {
  const [result, setResult] = useState<{ focus: string; questions: { question: string; why: string; goodAnswer: string }[]; usedResume: boolean; earlier: number } | null>(null);
  const [forId, setForId] = useState('');
  const ai = useAI(QUESTIONS_FALLBACK);

  const run = (c: CandidateForQuestions) => {
    setResult(null);
    setForId(c.dbId);
    void ai.run(async () => {
      if (!supabase) throw new Error(LOAD_FAILED);
      const [job, past, resume] = await Promise.all([
        supabase.from('jobs').select('title, skills').eq('job_code', c.jobCode).maybeSingle(),
        supabase.from('interviews').select('round_name, rating, did_well, work_on, status, scheduled_at').eq('candidate_id', c.dbId),
        storedResumeText(c.resumeUrl, c.name),
      ]);
      const jobRow = job.data as any;
      const earlier = ((past.data ?? []) as any[])
        .filter((i) => i.status === 'completed')
        .sort((a, b) => Date.parse(b.scheduled_at) - Date.parse(a.scheduled_at))
        .slice(0, 5)
        .map((i) => ({
          round: clip(String(i.round_name ?? 'Interview'), 60),
          rating: i.rating === null || i.rating === undefined ? null : Number(i.rating),
          didWell: clip(withoutNames(String(i.did_well ?? ''), [c.name]), 500),
          workOn: clip(withoutNames(String(i.work_on ?? ''), [c.name]), 500),
        }));
      const skills = ((jobRow?.skills ?? []) as string[]).slice(0, 15).map((s) => s.slice(0, 60));
      const { candidateQuestions } = await callAI(
        {
          candidateQuestions: {
            job: { title: clip(String(jobRow?.title ?? c.designation ?? 'This job'), 150), skills: skills.length ? skills : [c.primarySkill.slice(0, 60)] },
            candidate: { skill: c.primarySkill.slice(0, 60), years: Math.max(0, Math.min(60, parseFloat(c.experience) || 0)), designation: clip(c.designation || '', 100) },
            round: clip(c.roundName || 'Technical Round 1', 60),
            resume,
            earlier,
          },
        },
        QUESTIONS_FALLBACK
      );
      setResult({ ...(candidateQuestions as { focus: string; questions: { question: string; why: string; goodAnswer: string }[] }), usedResume: !!resume, earlier: earlier.length });
    });
  };
  useEffect(() => {
    if (candidate && forId !== candidate.dbId) run(candidate);
  }, [candidate?.dbId]);

  const asText = (r: NonNullable<typeof result>) =>
    [`Questions for ${candidate?.roundName ?? 'the interview'}`, '', r.focus, '', ...r.questions.map((q, i) => `${i + 1}. ${q.question}\n   Why: ${q.why}\n   A good answer: ${q.goodAnswer}`)].join('\n');

  return (
    <SidePanel
      open={!!candidate}
      onOpenChange={(open) => {
        if (!open) {
          setForId('');
          setResult(null);
          onClose();
        }
      }}
      title="Questions for This Candidate"
      icon={MessageSquareText}
    >
      {candidate && (
        <div className="flex-1 overflow-y-auto p-6 space-y-4 text-sm">
          <div className="rounded-xl bg-slate-50 border border-slate-100 p-3">
            <p className="font-bold text-slate-900">{candidate.name}</p>
            <p className="text-xs text-slate-900">{candidate.roundName || 'Technical Round 1'} • {candidate.primarySkill} • {candidate.experience}</p>
          </div>
          {ai.loading && (
            <p role="status" className="flex items-center gap-2 text-slate-900">
              <Loader2 className="w-4 h-4 animate-spin text-brand-strong" aria-hidden="true" />
              Reading the resume and earlier feedback...
            </p>
          )}
          <PanelError error={ai.error} onRetry={() => run(candidate)} />
          {result && !ai.loading && (
            <div className="space-y-3">
              <p className="text-slate-900">{result.focus}</p>
              <ol className="space-y-2">
                {result.questions.map((q, i) => (
                  <li key={i} className="rounded-xl border border-slate-200 p-3">
                    <p className="font-bold text-slate-900">{i + 1}. {q.question}</p>
                    <p className="text-xs text-slate-900 mt-1"><span className="font-bold">Why: </span>{q.why}</p>
                    <p className="text-xs text-emerald-700 mt-0.5"><span className="font-bold">A good answer: </span>{q.goodAnswer}</p>
                  </li>
                ))}
              </ol>
              <div className="flex flex-wrap gap-2">
                <CopyButton text={asText(result)} label="Copy Questions" />
                <button type="button" onClick={() => run(candidate)} className={smallPlain}>Write Again</button>
              </div>
              <p className="text-xs text-slate-900">
                {result.usedResume ? 'Uses the resume' : 'The resume could not be read, so this uses the profile'}
                {result.earlier ? ` and ${result.earlier} earlier ${result.earlier === 1 ? 'round' : 'rounds'}` : ''}. Names and contact details are not sent.
              </p>
            </div>
          )}
        </div>
      )}
    </SidePanel>
  );
}

// ---- 8. Suggest interviewer and time (Posting Profiles, schedule window) ----

const SLOT_FALLBACK = 'Could not suggest a time right now. Please try again.';
const HOUR_MS = 3_600_000;
export interface SlotChoice { label: string; hour: number; min: number }
export interface SchedulePick { interviewerId: string; date: string; time: string }

/** Inside the schedule window: interviewers with the skill and a free time in the next 7 days. One click fills the form. */
export function ScheduleSuggest({ skill, round, slots, onPick }: { skill: string; round: string; slots: SlotChoice[]; onPick: (p: SchedulePick) => void }) {
  const [result, setResult] = useState<{ summary: string; picks: { pick: SchedulePick; name: string; day: string; reason: string }[] } | null>(null);
  const [used, setUsed] = useState('');
  const ai = useAI(SLOT_FALLBACK);

  const run = () =>
    ai.run(async () => {
      setResult(null);
      setUsed('');
      if (!supabase) throw new Error(LOAD_FAILED);
      const from = new Date();
      const to = new Date(from.getTime() + 7 * DAY_MS);
      const [people, free, booked] = await Promise.all([
        interviewerSkills(),
        supabase.from('interviewer_availability').select('interviewer_id, account_id, available_date, time_slot').gte('available_date', toLocalDateString(from)).lte('available_date', toLocalDateString(to)),
        supabase.from('interviews').select('interviewer_id, scheduled_at').eq('status', 'scheduled').not('interviewer_id', 'is', null).gte('scheduled_at', from.toISOString()).lt('scheduled_at', new Date(to.getTime() + DAY_MS).toISOString()),
      ]);
      const wanted = lower(skill);
      const fits = people.filter((p) => p.available && p.skills.some((s) => lower(s) === wanted));
      const busy = ((booked.data ?? []) as any[]).map((b) => ({ id: b.interviewer_id as string, at: Date.parse(b.scheduled_at) }));
      const options: { person: (typeof people)[number]; at: Date; date: string; slot: SlotChoice; bookedThisWeek: number }[] = [];
      for (const p of fits) {
        const mine = ((free.data ?? []) as any[])
          .filter((f) => f.interviewer_id === p.id || (p.accountId && f.account_id === p.accountId))
          .sort((a, b) => String(a.available_date).localeCompare(String(b.available_date)));
        let added = 0;
        for (const f of mine) {
          const start = slotStart(String(f.time_slot ?? ''));
          if (start === null) continue;
          const slot = slots.find((s) => Math.abs(s.hour * 60 + s.min - start) < 60);
          if (!slot) continue;
          const at = new Date(`${f.available_date}T${String(slot.hour).padStart(2, '0')}:${String(slot.min).padStart(2, '0')}:00`);
          if (at.getTime() < Date.now() + HOUR_MS) continue;
          if (busy.some((b) => b.id === p.id && Math.abs(b.at - at.getTime()) < HOUR_MS)) continue;
          if (options.some((o) => o.person.id === p.id && o.date === f.available_date && o.slot.label === slot.label)) continue;
          options.push({ person: p, at, date: f.available_date, slot, bookedThisWeek: busy.filter((b) => b.id === p.id).length });
          if (++added === 2) break;
        }
      }
      const list = options.sort((a, b) => a.at.getTime() - b.at.getTime()).slice(0, 20);
      if (list.length === 0) {
        setResult({ summary: `No interviewer with ${skill} has a free time in the next 7 days. Choose one yourself or try again later.`, picks: [] });
        return;
      }
      const keys = list.map((_, i) => `o${i + 1}`);
      const day = (d: Date) => d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
      const { scheduleMatch } = await callAI(
        {
          scheduleMatch: {
            interview: { skills: [skill.slice(0, 60)], round: clip(round || 'Technical Round 1', 60) },
            options: list.map((o, i) => ({
              id: keys[i], skills: o.person.skills.slice(0, 20).map((s) => s.slice(0, 60)), rating: Math.max(0, Math.min(5, o.person.rating)), done: Math.min(100_000, o.person.done),
              bookedThisWeek: Math.min(1000, o.bookedThisWeek), day: day(o.at), time: o.slot.label, verified: o.person.verified,
            })),
          },
        },
        SLOT_FALLBACK
      );
      const r = scheduleMatch as { summary: string; picks: { id: string; reason: string }[] };
      setResult({
        summary: r.summary,
        picks: r.picks
          .map((p) => ({ o: list[keys.indexOf(p.id)], reason: p.reason }))
          .filter((x) => x.o)
          .map(({ o, reason }) => ({ pick: { interviewerId: o.person.id, date: o.date, time: o.slot.label }, name: o.person.name, day: `${day(o.at)}, ${o.slot.label}`, reason })),
      });
    });

  return (
    <div className="rounded-xl border border-blue-100 bg-blue-50/30 p-3 space-y-2 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
          <CalendarCheck className="w-3.5 h-3.5 text-brand-strong" aria-hidden="true" />
          Free interviewers with {skill || 'this skill'} in the next 7 days
        </p>
        <AIChip loading={ai.loading} busyText="Looking..." label={result ? 'Suggest Again' : 'Suggest Interviewer and Time'} onClick={() => void run()} disabled={!skill} />
      </div>
      {ai.error && <p role="alert" className={alertBox}>{ai.error}</p>}
      {result && !ai.loading && !ai.error && (
        <div className="space-y-2">
          <p className="text-xs text-slate-900">{result.summary}</p>
          {result.picks.map((p) => {
            const key = `${p.pick.interviewerId}-${p.pick.date}-${p.pick.time}`;
            return (
              <div key={key} className="rounded-xl border border-slate-200 bg-white p-2.5 flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-900">{p.name} • {p.day}</p>
                  <p className="text-xs text-slate-900 mt-0.5">{p.reason}</p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onPick(p.pick);
                    setUsed(key);
                  }}
                  className={used === key ? smallPlain : smallPrimary}
                >
                  {used === key ? 'Filled In' : 'Use This'}
                </button>
              </div>
            );
          })}
          <p className="text-xs text-slate-900">Only skills, ratings and free times are sent. You still confirm the schedule.</p>
        </div>
      )}
    </div>
  );
}

// ---- Company panel member for an interview (schedule windows) ----

/**
 * Optional choice of who from the client company joins the interview. Hidden until supabase/panels_departments.sql
 * has run, or when the company has no panel members. onReady says whether panel_id may be saved.
 */
export function PanelMemberSelect({ companyId, interviewId, value, onChange, onReady }: {
  companyId: string | null | undefined;
  interviewId: string | null | undefined;
  value: string;
  onChange: (panelId: string) => void;
  onReady: (ready: boolean) => void;
}) {
  const [members, setMembers] = useState<{ id: string; name: string; skills: string }[] | null>(null);
  useEffect(() => {
    let live = true;
    setMembers(null);
    onReady(false);
    void (async () => {
      if (!supabase || !companyId) return;
      const probe = interviewId
        ? await supabase.from('interviews').select('panel_id').eq('id', interviewId).maybeSingle()
        : await supabase.from('interviews').select('panel_id').limit(1);
      if (!live || probe.error) return;
      const { data, error } = await supabase.from('company_panels').select('id, full_name, primary_skills').eq('company_id', companyId).order('full_name');
      if (!live || error) return;
      setMembers(((data ?? []) as any[]).map((m) => ({ id: m.id, name: m.full_name ?? '', skills: m.primary_skills ?? '' })));
      onReady(true);
      if (interviewId) onChange(((probe.data as any)?.panel_id ?? '') as string);
    })();
    return () => {
      live = false;
    };
  }, [companyId, interviewId]);

  if (!members || members.length === 0) return null;
  return (
    <div>
      <label className="block text-sm font-bold text-slate-900 mb-1.5">Company Panel Member</label>
      <SearchableSelect
        value={value}
        onChange={onChange}
        options={[{ value: '', label: 'Nobody from the company' }, ...members.map((m) => ({ value: m.id, label: m.skills ? `${m.name} (${m.skills})` : m.name }))]}
        placeholder="Choose a panel member"
        className="h-[42px]"
      />
    </div>
  );
}

// ---- 9. All rounds in one note (Posting Profiles, View Profile) ----

/** In View Profile: every round's ratings and comments combined into one note with a suggested decision. */
export function AllRoundsNote({ candidate }: { candidate: { dbId: string; name: string; primarySkill: string; experience: string; status: string; jobCode: string; rating: number }; key?: string }) {
  const [interviews, setInterviews] = useState<InterviewFacts[] | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let live = true;
    setInterviews(null);
    setError('');
    if (!supabase) return;
    void supabase
      .from('interviews')
      .select('scheduled_at, status, rating, scores, did_well, work_on, feedback, recommend_next_round, is_genuine, skills')
      .eq('candidate_id', candidate.dbId)
      .then(({ data, error: e }) => {
        if (!live) return;
        if (e) {
          setError(LOAD_FAILED);
          return;
        }
        setInterviews(
          ((data ?? []) as any[])
            .filter((i) => i.status === 'completed')
            .sort((a, b) => Date.parse(a.scheduled_at) - Date.parse(b.scheduled_at))
            .map((i) => ({
              date: String(i.scheduled_at ?? '').slice(0, 10),
              skills: Array.isArray(i.skills) ? i.skills : [],
              rating: i.rating === null || i.rating === undefined ? null : Number(i.rating),
              scores: (Array.isArray(i.scores) ? i.scores : []).filter((s: any) => s && typeof s.score === 'number').map((s: any) => ({ skill: String(s.skill ?? ''), score: s.score })),
              didWell: i.did_well ?? '',
              workOn: i.work_on ?? '',
              feedback: i.feedback ?? '',
              recommendNextRound: typeof i.recommend_next_round === 'boolean' ? i.recommend_next_round : null,
              isGenuine: typeof i.is_genuine === 'boolean' ? i.is_genuine : null,
            }))
        );
      });
    return () => {
      live = false;
    };
  }, [candidate.dbId]);

  if (error) return <p role="alert" className={alertBox}>{error}</p>;
  if (!interviews) return <p className="text-xs text-slate-900">Loading the interview rounds...</p>;
  return (
    <HiringSummary
      key={candidate.dbId}
      title="All rounds in one note"
      subject={{ id: candidate.dbId, name: candidate.name, skill: candidate.primarySkill, experience: candidate.experience, status: candidate.status, jobCode: candidate.jobCode, rating: candidate.rating, interviews }}
    />
  );
}

// ---- 10. Brief for agencies (Post Job) ----

const BRIEF_FALLBACK = 'Could not write the brief right now. Please try again.';

/** Side panel: a message to the agencies on one job, using why earlier candidates were or were not selected. */
export function AgencyBriefPanel({ job, onClose }: { job: PostedJob | null; onClose: () => void }) {
  const [mail, setMail] = useState<{ subject: string; message: string } | null>(null);
  const [agencies, setAgencies] = useState<string[]>([]);
  const [learned, setLearned] = useState(0);
  const [forId, setForId] = useState('');
  const ai = useAI(BRIEF_FALLBACK);

  const run = (j: PostedJob) => {
    setMail(null);
    setForId(j.id);
    void ai.run(async () => {
      if (!supabase) throw new Error(LOAD_FAILED);
      const [people, shared] = await Promise.all([
        supabase.from('candidates').select('id, full_name, status').eq('job_code', j.jobCode),
        supabase.from('job_vendors').select('vendors(name)').eq('job_id', j.id),
      ]);
      setAgencies(((shared.data ?? []) as any[]).map((r) => unwrapRel<any>(r.vendors)?.name).filter(Boolean));
      const list = (people.data ?? []) as any[];
      const names = list.map((c) => String(c.full_name ?? ''));
      const ids = list.map((c) => c.id as string);
      const ivs = ids.length ? (await supabase.from('interviews').select('candidate_id, did_well, work_on, status').in('candidate_id', ids)).data ?? [] : [];
      const statusOf = new Map(list.map((c) => [c.id as string, c.status as string]));
      const notes = (status: string, field: 'work_on' | 'did_well', max: number) =>
        (ivs as any[])
          .filter((i) => i.status === 'completed' && statusOf.get(i.candidate_id) === status && String(i[field] ?? '').trim())
          .slice(0, max)
          .map((i) => clip(withoutNames(String(i[field]), names), 300));
      const notSelectedFor = notes('rejected', 'work_on', 10);
      const selectedFor = notes('hired', 'did_well', 5);
      setLearned(notSelectedFor.length + selectedFor.length);
      const { agencyBrief } = await callAI(
        {
          agencyBrief: {
            job: { title: j.jobTitle.slice(0, 150), skills: j.skills.slice(0, 15).map((s) => s.slice(0, 60)), experience: experienceText(j), city: clip(locationText(j), 60), workMode: j.workMode, pay: clip(payText(j), 60) },
            notSelectedFor,
            selectedFor,
          },
        },
        BRIEF_FALLBACK
      );
      setMail(agencyBrief as { subject: string; message: string });
    });
  };
  useEffect(() => {
    if (job && forId !== job.id) run(job);
  }, [job?.id]);

  return (
    <SidePanel
      open={!!job}
      onOpenChange={(open) => {
        if (!open) {
          setForId('');
          setMail(null);
          onClose();
        }
      }}
      title="Brief for Agencies"
      icon={Send}
    >
      {job && (
        <div className="flex-1 overflow-y-auto p-6 space-y-4 text-sm">
          <div className="rounded-xl bg-slate-50 border border-slate-100 p-3">
            <p className="font-bold text-slate-900">{job.jobCode} • {job.jobTitle}</p>
            <p className="text-xs text-slate-900">{agencies.length ? `Agencies on this job: ${agencies.join(', ')}` : 'No agencies are on this job yet. Add them with Add Vendors.'}</p>
          </div>
          {ai.loading && (
            <p role="status" className="flex items-center gap-2 text-slate-900">
              <Loader2 className="w-4 h-4 animate-spin text-brand-strong" aria-hidden="true" />
              Writing the brief...
            </p>
          )}
          <PanelError error={ai.error} onRetry={() => run(job)} />
          {mail && !ai.loading && (
            <div className="space-y-3">
              <div className="space-y-1">
                <label htmlFor="brief-subject" className="text-xs font-bold text-slate-900">Subject</label>
                <input id="brief-subject" value={mail.subject} onChange={(e) => setMail({ ...mail, subject: e.target.value })} className={fieldBox} />
              </div>
              <div className="space-y-1">
                <label htmlFor="brief-message" className="text-xs font-bold text-slate-900">Message</label>
                <textarea id="brief-message" rows={10} value={mail.message} onChange={(e) => setMail({ ...mail, message: e.target.value })} className={`${fieldBox} resize-none leading-relaxed`} />
              </div>
              <div className="flex flex-wrap gap-2">
                <CopyButton text={`${mail.subject}\n\n${mail.message}`} label="Copy Brief" />
                <button type="button" onClick={() => run(job)} className={smallPlain}>Write Again</button>
              </div>
              <p className="text-xs text-slate-900">
                {learned ? `Uses the job and ${learned} interview ${learned === 1 ? 'comment' : 'comments'} from earlier candidates.` : 'Uses the job details. There is no interview feedback for this job yet.'} No names are sent.
              </p>
            </div>
          )}
        </div>
      )}
    </SidePanel>
  );
}

