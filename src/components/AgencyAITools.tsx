// Helpers for recruitment agencies (Vendor) and their recruiters (Vendor Recruiter).
// Names and contact details stay in the browser: the AI gets ids like g1, r1 or c1, counts and cleaned notes.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { HelperResult } from './HelperResult';
import {
  BadgeCheck, ClipboardCheck, FileBarChart, FilePen, Handshake, Loader2, MessageSquareReply, Printer, Target, UserSearch, Users, XCircle,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { supabase, unwrapRel } from '../../lib/supabase';
import { callAI, useAI } from '../lib/ai';
import { useAuth } from '../lib/auth';
import { readResume } from '../lib/resume';
import { storedResumeText } from './HiringTeamAITools';
import { withoutNames } from './HiringAIComponents';
import { field, PanelError, PointList, primaryButton } from './panelParts';
import { SearchableSelect } from './SearchableSelect';
import SidePanel from './SidePanel';
import { AIChip, alertBox, card, CardHead, clip, CopyButton, smallPlain } from './SuperAdminAITools';

const LOAD_FAILED = 'The data could not be loaded. Check your connection and try again.';
const DAY_MS = 86_400_000;
const lower = (s: string) => s.trim().toLowerCase();
const average = (list: number[]) => (list.length ? Math.round((list.reduce((a, b) => a + b, 0) / list.length) * 10) / 10 : null);
const median = (list: number[]) => {
  if (!list.length) return null;
  const s = [...list].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
};
const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const years = (n: unknown) => Math.max(0, Math.min(60, Math.round(Number(n) || 0)));
const experienceOf = (j: { minExp: number; maxExp: number }) => `${j.minExp}-${j.maxExp} years`;
/** Replaces each name (and each part of it) with `put`, and removes e-mail addresses and phone numbers. */
const nameless = (text: string, names: string[], put: string) => {
  const parts = [...new Set(names.flatMap((n) => n.split(/\s+/)).filter((p) => p.length >= 2))].map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const clean = withoutNames(text, []);
  return parts.length ? clean.replace(new RegExp(`\\b(?:${parts.join('|')})\\b(?:\\s+\\[Name\\])*`, 'gi'), put).replace(/(\[Name\]\s*)+\[Name\]/g, put) : clean;
};

type Stage = 'selected' | 'not_selected' | 'booked' | 'waiting_for_decision' | 'waiting_for_interview';
const STAGE_TEXT: Record<Stage, string> = {
  selected: 'selected',
  not_selected: 'not selected',
  booked: 'interview booked',
  waiting_for_decision: 'interviewed, waiting for a decision',
  waiting_for_interview: 'waiting for an interview',
};

/** Names of the people an agency can see, loaded once. Returns a function that puts [Name] in their place in a text. */
export function useNameCleaner() {
  const [names, setNames] = useState<string[]>([]);
  useEffect(() => {
    if (!supabase) return;
    let live = true;
    void Promise.all([
      supabase.from('candidates').select('full_name'),
      supabase.from('vendor_users').select('full_name'),
      supabase.from('interviewer_directory').select('full_name'),
    ]).then((results) => {
      if (live) setNames(results.flatMap((r) => (r.data ?? []) as any[]).map((r) => String(r.full_name ?? '')).filter(Boolean));
    });
    return () => {
      live = false;
    };
  }, []);
  return useCallback((text: string) => nameless(String(text ?? ''), names, '[Name]'), [names]);
}

// ---- The agency's data ----

/** Everything the agency helpers need, read once. The access rules already limit an agency to its own candidates. */
async function loadAgencyData(vendorIds: string[]) {
  if (!supabase) throw new Error(LOAD_FAILED);
  const ids = vendorIds.filter(Boolean);
  const candidatesQuery = supabase
    .from('candidates')
    .select('id, full_name, job_code, status, created_at, experience_years, designation, recruiter_name, resume_url, company_id, vendor_id, skill:skills(name), city:cities(name)');
  const [cands, ivs, jobs, shared] = await Promise.all([
    ids.length ? candidatesQuery.in('vendor_id', ids) : candidatesQuery,
    supabase.from('interviews').select('id, candidate_id, round_name, status, rating, scheduled_at, rated_at, work_on'),
    supabase.from('jobs').select('id, job_code, title, skills, min_experience, max_experience, status, company_id, created_at, city:cities(name)'),
    ids.length ? supabase.from('job_vendors').select('job_id').in('vendor_id', ids) : Promise.resolve({ data: [], error: null } as any),
  ]);
  if (cands.error || ivs.error || jobs.error) throw new Error(LOAD_FAILED);
  const now = Date.now();
  const allJobs = ((jobs.data ?? []) as any[]).map((j) => ({
    id: j.id as string,
    code: (j.job_code ?? '') as string,
    title: (j.title ?? '') as string,
    skills: ((j.skills ?? []) as string[]).filter(Boolean),
    minExp: Number(j.min_experience ?? 0),
    maxExp: Number(j.max_experience ?? 0),
    open: j.status === 'Active',
    companyId: (j.company_id ?? '') as string,
    createdAt: (j.created_at ?? '') as string,
    city: (unwrapRel<any>(j.city)?.name ?? '') as string,
  }));
  const interviews = ((ivs.data ?? []) as any[]).map((i) => ({
    candidateId: i.candidate_id as string,
    round: (i.round_name ?? 'Interview') as string,
    status: i.status as string,
    rating: i.rating === null || i.rating === undefined ? null : Number(i.rating),
    at: (i.scheduled_at ?? '') as string,
    ratedAt: (i.rated_at ?? '') as string,
    workOn: (i.work_on ?? '') as string,
  }));
  const people = ((cands.data ?? []) as any[]).map((c) => {
    const mine = interviews.filter((i) => i.candidateId === c.id).sort((a, b) => Date.parse(b.at || '0') - Date.parse(a.at || '0'));
    const done = mine.filter((i) => i.status === 'completed');
    const next = mine.filter((i) => i.status === 'scheduled' && Date.parse(i.at) > now).sort((a, b) => Date.parse(a.at) - Date.parse(b.at))[0];
    const stage: Stage =
      c.status === 'hired' ? 'selected'
        : c.status === 'rejected' ? 'not_selected'
          : next ? 'booked'
            : done.length ? 'waiting_for_decision'
              : 'waiting_for_interview';
    return {
      id: c.id as string,
      name: (c.full_name ?? '') as string,
      jobCode: (c.job_code ?? '') as string,
      createdAt: (c.created_at ?? '') as string,
      years: years(c.experience_years),
      designation: (c.designation ?? '') as string,
      recruiter: (c.recruiter_name ?? '') as string,
      resumeUrl: (c.resume_url ?? '') as string,
      companyId: (c.company_id ?? '') as string,
      skill: (unwrapRel<any>(c.skill)?.name ?? '') as string,
      city: (unwrapRel<any>(c.city)?.name ?? '') as string,
      stage,
      done,
      next,
      lastRating: done.find((i) => i.rating !== null)?.rating ?? null,
    };
  });
  const sharedIds = new Set(((shared.data ?? []) as any[]).map((r) => r.job_id as string));
  const byCode = new Map(allJobs.map((j) => [lower(j.code), j]));
  return {
    jobs: allJobs,
    people,
    interviews,
    sharedIds,
    jobOf: (code: string) => byCode.get(lower(code)),
    names: people.map((p) => p.name).filter(Boolean),
  };
}
type AgencyData = Awaited<ReturnType<typeof loadAgencyData>>;
type Person = AgencyData['people'][number];
const decided = (p: Person) => p.stage === 'selected' || p.stage === 'not_selected';
const hasSkill = (p: Person, skills: string[]) => skills.some((s) => lower(s) === lower(p.skill));

// ---- 1. Why our candidates are not selected (All Profiles) ----

const REASONS_FALLBACK = 'Could not look at the results right now. Please try again.';
interface ReasonsResult {
  summary: string;
  reasons: { reason: string; groups: string[] }[];
  changes: string[];
  labels: Record<string, string>;
  counted: number;
  onlyMine: boolean;
}

/** Common reasons from the interviewers' notes on candidates who were not selected, with 3 things to change. */
export function NotSelectedCard({ vendorId, recruiterName }: { vendorId: string | null; recruiterName?: string }) {
  const [result, setResult] = useState<ReasonsResult | null>(null);
  const [empty, setEmpty] = useState(false);
  const ai = useAI(REASONS_FALLBACK);

  const run = () =>
    ai.run(async () => {
      setResult(null);
      setEmpty(false);
      const d = await loadAgencyData(vendorId ? [vendorId] : []);
      const mine = recruiterName ? d.people.filter((p) => lower(p.recruiter) === lower(recruiterName)) : [];
      const onlyMine = mine.some((p) => p.stage === 'not_selected');
      const people = onlyMine ? mine : d.people;
      const notSelected = people.filter((p) => p.stage === 'not_selected');
      if (!notSelected.length) {
        setEmpty(true);
        return;
      }
      const groups = new Map<string, { id: string; skill: string; job: string; people: Person[] }>();
      for (const p of people.filter(decided)) {
        const key = `${lower(p.skill)}|${lower(p.jobCode)}`;
        if (!groups.has(key)) {
          const job = d.jobOf(p.jobCode);
          groups.set(key, { id: '', skill: p.skill || 'Other', job: job?.title ?? '', people: [] });
        }
        groups.get(key)!.people.push(p);
      }
      const list = [...groups.values()]
        .sort((a, b) => b.people.filter((p) => p.stage === 'not_selected').length - a.people.filter((p) => p.stage === 'not_selected').length)
        .slice(0, 20)
        .map((g, i) => ({ ...g, id: `g${i + 1}` }));
      const groupOf = new Map(list.flatMap((g) => g.people.map((p) => [p.id, g.id] as const)));
      const notes = notSelected
        .flatMap((p) => p.done.filter((i) => i.workOn.trim()).map((i) => ({ group: groupOf.get(p.id) ?? '', workOn: clip(withoutNames(i.workOn, d.names), 500), rating: i.rating })))
        .filter((n) => n.group)
        .slice(0, 40);
      const { notSelectedReasons } = await callAI(
        {
          notSelectedReasons: {
            groups: list.map((g) => ({
              id: g.id,
              skill: clip(g.skill, 60),
              ...(g.job && { job: clip(g.job, 150) }),
              notSelected: g.people.filter((p) => p.stage === 'not_selected').length,
              selected: g.people.filter((p) => p.stage === 'selected').length,
              averageRating: average(g.people.map((p) => p.lastRating).filter((r): r is number => r !== null)),
            })),
            notes,
          },
        },
        REASONS_FALLBACK
      );
      const labels = Object.fromEntries(list.map((g) => [g.id, g.job ? `${g.skill}, ${g.job}` : g.skill]));
      setResult({ ...(notSelectedReasons as Omit<ReasonsResult, 'labels' | 'counted' | 'onlyMine'>), labels, counted: notSelected.length, onlyMine });
    });

  return (
    <section aria-labelledby="not-selected-title" className={card}>
      <CardHead
        id="not-selected-title"
        icon={XCircle}
        title="Why our candidates are not selected"
        note={recruiterName ? 'Common reasons from the interviewers\' notes on your candidates who were not selected, and what to change.' : 'Common reasons from the interviewers\' notes on your agency\'s candidates who were not selected, and what to change.'}
      >
        <AIChip loading={ai.loading} busyText="Looking..." label={result || empty ? 'Look Again' : 'Find the Reasons'} onClick={() => void run()} />
      </CardHead>
      {empty && !ai.loading && <p className="text-sm text-slate-900 pt-3 border-t border-slate-100">None of these candidates has been marked not selected yet.</p>}
      <HelperResult title="Why Our Candidates Are Not Selected" icon={XCircle} loading={ai.loading} error={ai.error} ready={!!(result)} onAgain={() => void run()} againLabel="Look Again" busyText="Looking...">
        {result && (
        <div className="space-y-4 text-sm">
          <p className="font-semibold text-slate-900">{result.summary}</p>
          {result.reasons.length > 0 && (
            <ul className="grid gap-2">
              {result.reasons.map((r, i) => (
                <li key={i} className="rounded-xl border border-slate-200 p-3">
                  <p className="font-bold text-slate-900">{r.reason}</p>
                  {r.groups.length > 0 && <p className="text-xs text-slate-900 mt-1">Seen in: {r.groups.map((g) => result.labels[g]).filter(Boolean).join('; ')}</p>}
                </li>
              ))}
            </ul>
          )}
          <dl><PointList title="What to change" className="text-brand-strong" points={result.changes} /></dl>
          <p className="text-xs text-slate-900">
            Based on {result.counted} {result.counted === 1 ? 'candidate' : 'candidates'} not selected
            {recruiterName && !result.onlyMine ? ' in the whole agency, because none of yours was marked not selected yet' : ''}.
            Only skills, job titles, ratings and notes without names are sent. Suggestions can be wrong.
          </p>
        </div>
        )}
      </HelperResult>
    </section>
  );
}

// ---- 2. Who should work on this job (Users, Map Requirement) ----

const PICK_FALLBACK = 'Could not suggest a recruiter right now. Please try again.';
export interface RecruiterChoice {
  id: string;
  name: string;
  assignedJobId: string;
}

/** Inside the Map Requirement window: which recruiter suits the chosen job best, from their past results and how busy they are. */
export function RecruiterPick({ vendorId, jobId, recruiters, currentId, onPick }: {
  vendorId: string | null;
  jobId: string;
  recruiters: RecruiterChoice[];
  currentId: string | null;
  onPick: (id: string) => void;
}) {
  const [result, setResult] = useState<{ summary: string; picks: { id: string; reason: string }[]; forJob: string } | null>(null);
  const ai = useAI(PICK_FALLBACK);
  const shown = result && result.forJob === jobId ? result : null;

  const run = () =>
    ai.run(async () => {
      setResult(null);
      const d = await loadAgencyData(vendorId ? [vendorId] : []);
      const job = d.jobs.find((j) => j.id === jobId);
      if (!job) throw new Error(LOAD_FAILED);
      const skills = job.skills.length ? job.skills : [job.title];
      const list = recruiters.slice(0, 30).map((r, i) => {
        const theirs = d.people.filter((p) => lower(p.recruiter) === lower(r.name));
        const withSkill = theirs.filter((p) => hasSkill(p, skills));
        return {
          id: `r${i + 1}`,
          sent: theirs.length,
          sentWithSkill: withSkill.length,
          selected: theirs.filter((p) => p.stage === 'selected').length,
          selectedWithSkill: withSkill.filter((p) => p.stage === 'selected').length,
          notSelected: theirs.filter((p) => p.stage === 'not_selected').length,
          activeNow: theirs.filter((p) => !decided(p)).length,
          hasJob: !!r.assignedJobId && r.assignedJobId !== job.id,
        };
      });
      const { recruiterPick } = await callAI(
        { recruiterPick: { job: { title: clip(job.title, 150), skills: skills.slice(0, 15).map((s) => clip(s, 60)), experience: experienceOf(job) }, recruiters: list } },
        PICK_FALLBACK
      );
      const idOf = new Map(list.map((l, i) => [l.id, recruiters[i].id]));
      const picks = ((recruiterPick.picks ?? []) as { id: string; reason: string }[])
        .filter((p) => idOf.has(p.id))
        .map((p) => ({ id: idOf.get(p.id)!, reason: p.reason }));
      setResult({ summary: recruiterPick.summary, picks, forJob: jobId });
    });

  if (!jobId || recruiters.length === 0) return null;
  const nameOf = (id: string) => recruiters.find((r) => r.id === id)?.name ?? '';

  return (
    <div className="rounded-xl border border-blue-100 bg-blue-50/40 p-3 space-y-2 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
          <Users className="w-3.5 h-3.5 text-brand-strong" aria-hidden="true" />
          Who should work on this job
        </p>
        <AIChip loading={ai.loading} busyText="Comparing..." label={shown ? 'Suggest Again' : 'Suggest Recruiter'} onClick={() => void run()} />
      </div>
      {ai.error && <p role="alert" className="text-xs font-medium text-rose-600">{ai.error}</p>}
      {shown && !ai.loading && (
        <>
          <p className="text-slate-900">{shown.summary}</p>
          <ul className="space-y-2">
            {shown.picks.map((p) => (
              <li key={p.id} className="rounded-xl border border-slate-200 bg-white p-3 flex items-start justify-between gap-3">
                <div>
                  <p className="font-bold text-slate-900">{nameOf(p.id)}</p>
                  <p className="text-xs text-slate-900 mt-0.5">{p.reason}</p>
                </div>
                {p.id === currentId ? (
                  <span className="text-xs font-bold text-emerald-700 shrink-0 inline-flex items-center gap-1"><BadgeCheck className="w-3.5 h-3.5" aria-hidden="true" />Chosen</span>
                ) : (
                  <button type="button" onClick={() => onPick(p.id)} className={smallPlain}>Choose</button>
                )}
              </li>
            ))}
          </ul>
          {currentId && <p className="text-xs text-slate-900">This job will go to <span className="font-bold">{nameOf(currentId)}</span>.</p>}
          <p className="text-xs text-slate-900">Only counts are sent, never names. Suggestions can be wrong.</p>
        </>
      )}
    </div>
  );
}

// ---- 3. Agency report (Dashboard) ----

const REPORT_FALLBACK = 'Could not write the report right now. Please try again.';
const REPORT_LABELS: Record<string, string> = {
  candidatesSent: 'Candidates sent',
  interviewsBooked: 'Interviews on these days',
  interviewsDone: 'Interviews done',
  averageRating: 'Average rating',
};
interface AgencyReport {
  headline: string;
  wentWell: string[];
  problems: string[];
  actions: string[];
  thisWeek: Record<string, number | null>;
  lastWeek: Record<string, number | null>;
}

/** Dashboard: the last 7 days next to the 7 days before, for the agency owner, to copy or print. */
export function AgencyReportCard({ vendorId, agency }: { vendorId: string | null; agency: string }) {
  const [report, setReport] = useState<AgencyReport | null>(null);
  const ai = useAI(REPORT_FALLBACK);

  const run = () =>
    ai.run(async () => {
      setReport(null);
      const d = await loadAgencyData(vendorId ? [vendorId] : []);
      const now = Date.now();
      const ids = new Set(d.people.map((p) => p.id));
      const week = (from: number, to: number) => {
        const inside = (iso: string) => !!iso && now - Date.parse(iso) >= from * DAY_MS && now - Date.parse(iso) < to * DAY_MS;
        const mine = d.interviews.filter((i) => ids.has(i.candidateId));
        const done = mine.filter((i) => i.status === 'completed' && inside(i.ratedAt || i.at));
        return {
          candidatesSent: d.people.filter((p) => inside(p.createdAt)).length,
          interviewsBooked: mine.filter((i) => i.status !== 'cancelled' && inside(i.at)).length,
          interviewsDone: done.length,
          averageRating: average(done.map((i) => i.rating).filter((r): r is number => r !== null)),
        };
      };
      const openShared = d.jobs.filter((j) => j.open && d.sharedIds.has(j.id));
      const nowCounts = {
        openJobsSharedWithUs: openShared.length,
        openSharedJobsWithNoCandidate: openShared.filter((j) => !d.people.some((p) => lower(p.jobCode) === lower(j.code))).length,
        waitingForInterview: d.people.filter((p) => p.stage === 'waiting_for_interview').length,
        interviewsBooked: d.people.filter((p) => p.stage === 'booked').length,
        waitingForDecision: d.people.filter((p) => p.stage === 'waiting_for_decision').length,
        selectedSoFar: d.people.filter((p) => p.stage === 'selected').length,
        notSelectedSoFar: d.people.filter((p) => p.stage === 'not_selected').length,
      };
      const perJob = new Map<string, Person[]>();
      for (const p of d.people) if (p.jobCode) perJob.set(lower(p.jobCode), [...(perJob.get(lower(p.jobCode)) ?? []), p]);
      const jobs = [...perJob.entries()]
        .map(([code, list]) => ({ title: clip(d.jobOf(code)?.title || code.toUpperCase(), 150), sent: list.length, selected: list.filter((p) => p.stage === 'selected').length, notSelected: list.filter((p) => p.stage === 'not_selected').length }))
        .sort((a, b) => b.sent - a.sent)
        .slice(0, 5);
      const thisWeek = week(0, 7);
      const lastWeek = week(7, 14);
      const { agencyReport } = await callAI({ agencyReport: { thisWeek, lastWeek, now: nowCounts, jobs } }, REPORT_FALLBACK);
      setReport({ ...(agencyReport as Omit<AgencyReport, 'thisWeek' | 'lastWeek'>), thisWeek, lastWeek });
    });

  const today = () => new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });
  const title = agency ? `${agency} report` : 'Agency report';
  const asText = (r: AgencyReport) =>
    [
      `${title}, ${today()}`, '', r.headline,
      '', 'What went well:', ...r.wentWell.map((x) => `- ${x}`),
      '', 'Problems:', ...r.problems.map((x) => `- ${x}`),
      '', 'To do this week:', ...r.actions.map((x) => `- ${x}`),
      '', ...Object.keys(REPORT_LABELS).map((k) => `${REPORT_LABELS[k]}: ${r.thisWeek[k] ?? '-'} (7 days before: ${r.lastWeek[k] ?? '-'})`),
    ].join('\n');

  const print = (r: AgencyReport) => {
    const w = window.open('', '_blank', 'width=720,height=800');
    if (!w) return;
    const list = (head: string, items: string[]) => (items.length ? `<h2>${head}</h2><ul>${items.map((x) => `<li>${escapeHtml(x)}</li>`).join('')}</ul>` : '');
    const rows = Object.keys(REPORT_LABELS).map((k) => `<tr><td>${REPORT_LABELS[k]}</td><td>${r.thisWeek[k] ?? '-'}</td><td>${r.lastWeek[k] ?? '-'}</td></tr>`).join('');
    w.document.write(
      `<!doctype html><title>${escapeHtml(title)}</title><body style="font-family:system-ui,sans-serif;color:#262626;max-width:640px;margin:32px auto;line-height:1.5">` +
        `<h1>${escapeHtml(title)}</h1><p>${escapeHtml(today())}</p><p><strong>${escapeHtml(r.headline)}</strong></p>` +
        `${list('What went well', r.wentWell)}${list('Problems', r.problems)}${list('To do this week', r.actions)}` +
        `<table cellpadding="6" style="border-collapse:collapse"><tr><th align="left">Number</th><th align="left">Last 7 days</th><th align="left">7 days before</th></tr>${rows}</table></body>`
    );
    w.document.close();
    w.focus();
    w.print();
  };

  return (
    <section aria-labelledby="agency-report-title" className={card}>
      <CardHead id="agency-report-title" icon={FileBarChart} title="Agency report" note="The last 7 days next to the 7 days before: candidates sent, interviews and results, ready to copy or print.">
        <AIChip loading={ai.loading} busyText="Writing..." label={report ? 'Write Again' : 'Write Report'} onClick={() => void run()} />
      </CardHead>
      <HelperResult title="Agency Report" icon={FileBarChart} loading={ai.loading} error={ai.error} ready={!!(report)} onAgain={() => void run()} againLabel="Write Again" busyText="Writing...">
        {report && (
        <div className="space-y-4 text-sm">
          <p className="font-semibold text-slate-900">{report.headline}</p>
          <dl className="grid gap-4">
            <PointList title="What went well" className="text-emerald-700" points={report.wentWell} empty="Nothing to report." />
            <PointList title="Problems" className="text-rose-600" points={report.problems} empty="No problems." />
            <PointList title="To do this week" className="text-brand-strong" points={report.actions} />
          </dl>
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
          <p className="text-xs text-slate-900">Only counts and job titles are sent, never names. Suggestions can be wrong.</p>
        </div>
        )}
      </HelperResult>
    </section>
  );
}

// ---- 4. Note to the client before renewal (Agency Profile) ----

const RENEWAL_FALLBACK = 'Could not write the note right now. Please try again.';
interface Contract {
  vendorId: string;
  companyId: string;
  company: string;
  agency: string;
  endsInDays: number;
}

/** Agency Profile: a note to a client company whose contract ends soon, with the agency's results for it. */
export function RenewalNoteCard() {
  const { user } = useAuth();
  const [contracts, setContracts] = useState<Contract[] | null>(null);
  const [chosen, setChosen] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [usedFor, setUsedFor] = useState('');
  const ai = useAI(RENEWAL_FALLBACK);

  useEffect(() => {
    let live = true;
    void (async () => {
      if (!supabase) return setContracts([]);
      const { data } = await supabase.from('vendors').select('id, name, email, account_id, company_id, contract_end, company:companies(name)');
      const rows = (data ?? []) as any[];
      const email = lower(user?.email ?? '');
      const mine = rows.filter((v) => (user?.id && v.account_id === user.id) || (email && lower(v.email ?? '') === email));
      const list = mine
        .filter((v) => v.company_id && v.contract_end)
        .map((v) => ({
          vendorId: v.id as string,
          companyId: v.company_id as string,
          company: (unwrapRel<any>(v.company)?.name ?? 'Client') as string,
          agency: (v.name ?? '') as string,
          endsInDays: Math.ceil((Date.parse(v.contract_end) - Date.now()) / DAY_MS),
        }))
        .sort((a, b) => a.endsInDays - b.endsInDays);
      if (!live) return;
      setContracts(list);
      setChosen((c) => c || list[0]?.vendorId || '');
    })();
    return () => {
      live = false;
    };
  }, [user?.id, user?.email]);

  const contract = contracts?.find((c) => c.vendorId === chosen);
  const endsText = (c: Contract) =>
    c.endsInDays < 0 ? `ended ${-c.endsInDays} days ago` : c.endsInDays === 0 ? 'ends today' : `ends in ${c.endsInDays} days`;

  const run = () =>
    ai.run(async () => {
      if (!contract) return;
      const d = await loadAgencyData(contracts!.map((c) => c.vendorId));
      const theirs = d.people.filter((p) => p.companyId === contract.companyId || d.jobOf(p.jobCode)?.companyId === contract.companyId);
      const jobs = d.jobs.filter((j) => j.companyId === contract.companyId);
      const firstDays = jobs
        .map((j) => {
          const first = theirs.filter((p) => lower(p.jobCode) === lower(j.code)).map((p) => Date.parse(p.createdAt)).sort((a, b) => a - b)[0];
          return first && j.createdAt ? Math.max(0, Math.round((first - Date.parse(j.createdAt)) / DAY_MS)) : null;
        })
        .filter((n): n is number => n !== null);
      const worked = jobs.filter((j) => theirs.some((p) => lower(p.jobCode) === lower(j.code))).map((j) => clip(j.title, 150)).slice(0, 8);
      const ratings = theirs.flatMap((p) => p.done.map((i) => i.rating)).filter((r): r is number => r !== null);
      const { renewalNote } = await callAI(
        {
          renewalNote: {
            company: clip(contract.company, 150),
            ...(contract.agency && { agency: clip(contract.agency, 150) }),
            contractEndsInDays: contract.endsInDays,
            results: {
              sent: theirs.length,
              interviewed: theirs.filter((p) => p.done.length > 0).length,
              selected: theirs.filter((p) => p.stage === 'selected').length,
              notSelected: theirs.filter((p) => p.stage === 'not_selected').length,
              averageRating: average(ratings),
              daysToFirstCandidate: median(firstDays),
            },
            jobs: worked,
          },
        },
        RENEWAL_FALLBACK
      );
      setSubject(renewalNote.subject);
      setMessage(renewalNote.message);
      setUsedFor(contract.vendorId);
    });

  return (
    <section aria-labelledby="renewal-title" className={card}>
      <CardHead id="renewal-title" icon={Handshake} title="Note to the client before renewal" note="When a client's contract ends soon, this writes a short note with your results for that client. Edit it before you send it." />
      {contracts === null && <p role="status" className="text-sm text-slate-900">Loading your contracts...</p>}
      {contracts !== null && contracts.length === 0 && <p className="text-sm text-slate-900">None of your client contracts has an end date yet.</p>}
      {contracts && contracts.length > 0 && (
        <div className="space-y-3 text-sm">
          <div className="flex flex-col sm:flex-row sm:items-end gap-3">
            <div className="flex-1">
              <label htmlFor="renewal-client" className="block text-xs font-bold text-slate-900 mb-1">Client</label>
              <select id="renewal-client" value={chosen} onChange={(e) => setChosen(e.target.value)} className="block w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900">
                {contracts.map((c) => (
                  <option key={c.vendorId} value={c.vendorId}>{c.company} ({endsText(c)})</option>
                ))}
              </select>
            </div>
            <AIChip loading={ai.loading} busyText="Writing..." label={usedFor === chosen && message ? 'Write Again' : 'Write Note'} onClick={() => void run()} disabled={!contract} />
          </div>
          <HelperResult title="Note to the Client Before Renewal" icon={Handshake} loading={ai.loading} error={ai.error} ready={!!(usedFor === chosen && message)} onAgain={() => void run()} againLabel="Write Again" busyText="Writing...">
            {usedFor === chosen && message && (
            <div className="space-y-3">
              <div>
                <label htmlFor="renewal-subject" className="block text-xs font-bold text-slate-900 mb-1">Subject</label>
                <input id="renewal-subject" value={subject} onChange={(e) => setSubject(e.target.value)} className="block w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900" />
              </div>
              <div>
                <label htmlFor="renewal-message" className="block text-xs font-bold text-slate-900 mb-1">Note</label>
                <textarea id="renewal-message" rows={8} value={message} onChange={(e) => setMessage(e.target.value)} className={field} />
              </div>
              <CopyButton text={`${subject}\n\n${message}`} label="Copy Note" />
              <p className="text-xs text-slate-900">Only counts, job titles and the company names are sent, never candidate names. Check the numbers before you send.</p>
            </div>
            )}
          </HelperResult>
        </div>
      )}
    </section>
  );
}

// ---- 5. Is this candidate a good fit (All Profiles) ----

const FIT_FALLBACK = 'Could not check the fit right now. Please try again.';
const FIT_TONE: Record<string, string> = {
  Strong: 'bg-emerald-100 text-emerald-700',
  Partial: 'bg-amber-100 text-amber-800',
  Weak: 'bg-rose-100 text-rose-700',
};
const ADVICE_TEXT: Record<string, string> = {
  send_now: 'Send now',
  improve_first: 'Improve the resume first',
  not_a_fit: 'Not a good fit',
};
export interface CandidateForFit {
  dbId: string;
  name: string;
  primarySkill: string;
  experienceYears: number;
  designation: string;
  resumeUrl: string;
  jobCode: string;
}
interface FitJob {
  id: string;
  job_code: string;
  title: string;
}

/** Side panel: compares one candidate with a job, from the profile and the stored resume. */
export function FitCheckPanel({ candidate, jobs, onClose }: { candidate: CandidateForFit | null; jobs: FitJob[]; onClose: () => void }) {
  const [jobId, setJobId] = useState('');
  const [result, setResult] = useState<{ level: string; matches: string[]; missing: string[]; advice: string; why: string; usedResume: boolean; forJob: string } | null>(null);
  const ai = useAI(FIT_FALLBACK);

  useEffect(() => {
    if (!candidate) return;
    setResult(null);
    setJobId(jobs.find((j) => lower(j.job_code) === lower(candidate.jobCode))?.id ?? '');
  }, [candidate?.dbId]);

  const run = () =>
    ai.run(async () => {
      if (!candidate || !supabase || !jobId) return;
      setResult(null);
      const [{ data: job }, resume] = await Promise.all([
        supabase.from('jobs').select('title, skills, min_experience, max_experience').eq('id', jobId).maybeSingle(),
        storedResumeText(candidate.resumeUrl, candidate.name),
      ]);
      if (!job) throw new Error(LOAD_FAILED);
      const skills = ((job.skills ?? []) as string[]).slice(0, 15).map((s) => clip(s, 60));
      const { fitCheck } = await callAI(
        {
          fitCheck: {
            job: { title: clip(String(job.title), 150), skills: skills.length ? skills : [clip(String(job.title), 60)], experience: `${job.min_experience ?? 0}-${job.max_experience ?? 0} years` },
            candidate: { skill: clip(candidate.primarySkill || 'Not given', 60), years: years(candidate.experienceYears), designation: clip(candidate.designation || '', 100) },
            ...(resume && { resume }),
          },
        },
        FIT_FALLBACK
      );
      setResult({ ...fitCheck, usedResume: !!resume, forJob: jobId });
    });

  const shown = result && result.forJob === jobId ? result : null;

  return (
    <SidePanel open={!!candidate} onOpenChange={(open) => !open && onClose()} title="Is This Candidate a Good Fit" icon={Target}>
      {candidate && (
        <div className="flex-1 overflow-y-auto p-6 space-y-4 text-sm">
          <div className="rounded-xl bg-slate-50 border border-slate-100 p-3">
            <p className="font-bold text-slate-900">{candidate.name}</p>
            <p className="text-xs text-slate-900">{[candidate.primarySkill, `${candidate.experienceYears} years`, candidate.designation].filter(Boolean).join(' • ')}</p>
          </div>
          <div>
            <p className="block text-xs font-bold text-slate-900 mb-1">Job</p>
            <SearchableSelect value={jobId} onChange={setJobId} options={jobs.map((j) => ({ value: j.id, label: `${j.job_code} - ${j.title}` }))} placeholder="Choose a job..." />
          </div>
          <button type="button" onClick={() => void run()} disabled={!jobId || ai.loading} className={cn(primaryButton, 'w-full')}>
            {ai.loading ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : <Target className="w-4 h-4" aria-hidden="true" />}
            {ai.loading ? 'Checking...' : shown ? 'Check Again' : 'Check Fit'}
          </button>
          <PanelError error={ai.error} onRetry={() => void run()} />
          {shown && !ai.loading && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className={cn('inline-flex px-2.5 py-1 rounded-full text-xs font-bold', FIT_TONE[shown.level] ?? 'bg-slate-100 text-slate-900')}>{shown.level} fit</span>
                <span className="font-bold text-slate-900">{ADVICE_TEXT[shown.advice] ?? ''}</span>
              </div>
              <p className="text-slate-900">{shown.why}</p>
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <PointList title="Fits" className="text-emerald-700" points={shown.matches} empty="Nothing clear." />
                <PointList title="Missing" className="text-rose-700" points={shown.missing} empty="Nothing important." />
              </dl>
              <p className="text-xs text-slate-900">
                {shown.usedResume ? 'Uses the resume and the profile.' : 'The resume could not be read, so this uses the profile only.'} Names and contact details are not sent. Suggestions can be wrong.
              </p>
            </div>
          )}
        </div>
      )}
    </SidePanel>
  );
}

// ---- 6. Find from my candidates (All Postings) ----

const POOL_FALLBACK = 'Could not look through your candidates right now. Please try again.';
export interface JobForPool {
  dbId: string;
  id: string;
  title: string;
  skills: string[];
  minExp: number;
  maxExp: number;
  cityName?: string;
}

/** Side panel: candidates the agency already has who could fit this job. */
export function PoolMatchPanel({ job, vendorId, onClose }: { job: JobForPool | null; vendorId: string | null; onClose: () => void }) {
  const [result, setResult] = useState<{ summary: string; picks: { person: Person; reason: string }[]; looked: number; forJob: string } | null>(null);
  const [none, setNone] = useState(false);
  const ai = useAI(POOL_FALLBACK);

  const run = (j: JobForPool) =>
    ai.run(async () => {
      setResult(null);
      setNone(false);
      const d = await loadAgencyData(vendorId ? [vendorId] : []);
      const skills = j.skills.length ? j.skills : [j.title];
      const pool = d.people
        .filter((p) => lower(p.jobCode) !== lower(j.id) && p.stage !== 'selected')
        .sort((a, b) => Number(hasSkill(b, skills)) - Number(hasSkill(a, skills)) || (b.lastRating ?? 0) - (a.lastRating ?? 0))
        .slice(0, 40);
      if (!pool.length) {
        setNone(true);
        return;
      }
      const people = pool.map((p, i) => ({
        id: `c${i + 1}`,
        skill: clip(p.skill || 'Not given', 60),
        years: p.years,
        ...(p.designation && { designation: clip(p.designation, 100) }),
        ...(p.city && { city: clip(p.city, 60) }),
        result: STAGE_TEXT[p.stage],
        rating: p.lastRating,
      }));
      const { poolMatch } = await callAI(
        {
          poolMatch: {
            job: { title: clip(j.title, 150), skills: skills.slice(0, 15).map((s) => clip(s, 60)), experience: experienceOf(j), ...(j.cityName && { city: clip(j.cityName, 60) }) },
            people,
          },
        },
        POOL_FALLBACK
      );
      const byId = new Map(people.map((p, i) => [p.id, pool[i]]));
      const picks = ((poolMatch.picks ?? []) as { id: string; reason: string }[]).filter((p) => byId.has(p.id)).map((p) => ({ person: byId.get(p.id)!, reason: p.reason }));
      setResult({ summary: poolMatch.summary, picks, looked: pool.length, forJob: j.dbId });
    });

  useEffect(() => {
    if (job && result?.forJob !== job.dbId) void run(job);
  }, [job?.dbId]);

  return (
    <SidePanel open={!!job} onOpenChange={(open) => !open && onClose()} title="Find From My Candidates" icon={UserSearch}>
      {job && (
        <div className="flex-1 overflow-y-auto p-6 space-y-4 text-sm">
          <div className="rounded-xl bg-slate-50 border border-slate-100 p-3">
            <p className="font-bold text-slate-900">{job.title}</p>
            <p className="text-xs text-slate-900">{[job.id, job.skills.slice(0, 5).join(', '), experienceOf(job)].filter(Boolean).join(' • ')}</p>
          </div>
          {ai.loading && (
            <p role="status" className="flex items-center gap-2 text-slate-900">
              <Loader2 className="w-4 h-4 animate-spin text-brand-strong" aria-hidden="true" />
              Looking through your candidates...
            </p>
          )}
          <PanelError error={ai.error} onRetry={() => void run(job)} />
          {none && !ai.loading && <p className="text-slate-900">You have no other candidates yet to look through.</p>}
          {result && result.forJob === job.dbId && !ai.loading && (
            <div className="space-y-3">
              <p className="text-slate-900">{result.summary}</p>
              {result.picks.length === 0 && <p className="text-slate-900">Nobody you have now fits this job well.</p>}
              <ul className="space-y-2">
                {result.picks.map(({ person, reason }) => (
                  <li key={person.id} className="rounded-xl border border-slate-200 p-3">
                    <p className="font-bold text-slate-900">{person.name}</p>
                    <p className="text-xs text-slate-900 mt-0.5">
                      {[person.skill, `${person.years} years`, person.lastRating !== null ? `rated ${person.lastRating} of 5` : '', STAGE_TEXT[person.stage]].filter(Boolean).join(' • ')}
                    </p>
                    <p className="text-xs text-emerald-700 mt-1">{reason}</p>
                  </li>
                ))}
              </ul>
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => void run(job)} className={smallPlain}>Look Again</button>
              </div>
              <p className="text-xs text-slate-900">
                Looked at {result.looked} of your candidates. Only skills, years, cities and results are sent, never names. Ask the candidate before you send them for this job.
              </p>
            </div>
          )}
        </div>
      )}
    </SidePanel>
  );
}

// ---- 7. Help my candidate prepare (All Profiles) ----

const PREP_FALLBACK = 'Could not write the message right now. Please try again.';
export interface CandidateForPrep {
  dbId: string;
  name: string;
  primarySkill: string;
  experienceYears: number;
  jobCode: string;
  round: string;
  when: string;
}

/** Side panel: a preparation message for a candidate with an interview coming up. */
export function PrepNotePanel({ candidate, onClose }: { candidate: CandidateForPrep | null; onClose: () => void }) {
  const [message, setMessage] = useState('');
  const [checklist, setChecklist] = useState<string[]>([]);
  const [forId, setForId] = useState('');
  const [used, setUsed] = useState({ gaps: 0, earlier: 0 });
  const ai = useAI(PREP_FALLBACK);

  const run = (c: CandidateForPrep) => {
    setMessage('');
    setChecklist([]);
    setForId(c.dbId);
    void ai.run(async () => {
      if (!supabase) throw new Error(LOAD_FAILED);
      const d = await loadAgencyData([]);
      const job = d.jobOf(c.jobCode);
      const me = d.people.find((p) => p.id === c.dbId);
      const others = d.people.filter((p) => p.id !== c.dbId && lower(p.jobCode) === lower(c.jobCode));
      const commonGaps = others
        .flatMap((p) => p.done.map((i) => i.workOn).filter((w) => w.trim()))
        .slice(0, 10)
        .map((w) => clip(withoutNames(w, d.names), 500));
      const earlier = (me?.done ?? []).slice(0, 3).map((i) => ({
        round: clip(i.round, 60),
        rating: i.rating,
        ...(i.workOn.trim() && { workOn: clip(withoutNames(i.workOn, d.names), 500) }),
      }));
      const skills = (job?.skills.length ? job.skills : [c.primarySkill || 'General']).slice(0, 15).map((s) => clip(s, 60));
      const { prepNote } = await callAI(
        {
          prepNote: {
            job: { title: clip(job?.title || `${c.primarySkill} role`, 150), skills },
            round: clip(c.round || 'Technical Round', 60),
            candidate: { skill: clip(c.primarySkill || 'Not given', 60), years: years(c.experienceYears) },
            commonGaps,
            earlier,
          },
        },
        PREP_FALLBACK
      );
      const first = c.name.trim().split(/\s+/)[0] || 'there';
      setMessage(String(prepNote.message).split('{name}').join(first));
      setChecklist(prepNote.checklist);
      setUsed({ gaps: commonGaps.length, earlier: earlier.length });
    });
  };
  useEffect(() => {
    if (candidate && forId !== candidate.dbId) run(candidate);
  }, [candidate?.dbId]);

  return (
    <SidePanel
      open={!!candidate}
      onOpenChange={(open) => {
        if (!open) {
          setForId('');
          onClose();
        }
      }}
      title="Help My Candidate Prepare"
      icon={ClipboardCheck}
    >
      {candidate && (
        <div className="flex-1 overflow-y-auto p-6 space-y-4 text-sm">
          <div className="rounded-xl bg-slate-50 border border-slate-100 p-3">
            <p className="font-bold text-slate-900">{candidate.name}</p>
            <p className="text-xs text-slate-900">{[candidate.round, candidate.when, candidate.primarySkill].filter(Boolean).join(' • ')}</p>
          </div>
          {ai.loading && (
            <p role="status" className="flex items-center gap-2 text-slate-900">
              <Loader2 className="w-4 h-4 animate-spin text-brand-strong" aria-hidden="true" />
              Writing the message...
            </p>
          )}
          <PanelError error={ai.error} onRetry={() => run(candidate)} />
          {message && !ai.loading && (
            <div className="space-y-3">
              <label htmlFor="prep-message" className="block text-xs font-bold text-slate-900">Message to the candidate</label>
              <textarea id="prep-message" rows={9} value={message} onChange={(e) => setMessage(e.target.value)} className={field} />
              <dl><PointList title="Checklist" className="text-brand-strong" points={checklist} /></dl>
              <div className="flex flex-wrap gap-2">
                <CopyButton text={[message, '', ...checklist.map((x) => `- ${x}`)].join('\n')} label="Copy Message" />
                <button type="button" onClick={() => run(candidate)} className={smallPlain}>Write Again</button>
              </div>
              <p className="text-xs text-slate-900">
                Uses the job's skills{used.gaps ? `, ${used.gaps} ${used.gaps === 1 ? 'note' : 'notes'} from other interviews for this job` : ''}{used.earlier ? ` and ${used.earlier} earlier ${used.earlier === 1 ? 'round' : 'rounds'}` : ''}.
                The name is added on your screen and never sent. Suggestions can be wrong.
              </p>
            </div>
          )}
        </div>
      )}
    </SidePanel>
  );
}

// ---- 8. Resume tips before sending (Submit Candidate form) ----

const TIPS_FALLBACK = 'Could not read the resume right now. Please try again.';

/** In the Submit Candidate form: changes that make the resume show the fit for the chosen job. */
export function ResumeTips({ file, jobId, name }: { file: File | null; jobId: string; name: string }) {
  const [result, setResult] = useState<{ summary: string; tips: { change: string; why: string }[]; key: string } | null>(null);
  const ai = useAI(TIPS_FALLBACK);
  const readable = !!file && /\.(pdf|docx)$/i.test(file.name);
  const key = `${file?.name ?? ''}|${jobId}`;
  const shown = result && result.key === key ? result : null;

  const run = () =>
    ai.run(async () => {
      if (!file || !jobId || !supabase) return;
      setResult(null);
      const [{ text }, { data: job }] = await Promise.all([
        readResume(file),
        supabase.from('jobs').select('title, skills, min_experience, max_experience').eq('id', jobId).maybeSingle(),
      ]);
      if (!job) throw new Error(LOAD_FAILED);
      const skills = ((job.skills ?? []) as string[]).slice(0, 15).map((s) => clip(s, 60));
      const { resumeTips } = await callAI(
        {
          resumeTips: {
            job: { title: clip(String(job.title), 150), skills: skills.length ? skills : [clip(String(job.title), 60)], experience: `${job.min_experience ?? 0}-${job.max_experience ?? 0} years` },
            resume: clip(withoutNames(text, name ? [name] : []), 6000),
          },
        },
        TIPS_FALLBACK
      );
      setResult({ ...resumeTips, key });
    });

  return (
    <div className="space-y-2">
      <button
        type="button"
        onClick={() => void run()}
        disabled={!readable || !jobId || ai.loading}
        className="min-h-9 py-1.5 px-4 text-sm w-full inline-flex items-center justify-center gap-2 bg-white hover:bg-slate-50 text-slate-900 border border-slate-200 rounded-xl font-bold transition-colors disabled:opacity-50"
      >
        {ai.loading ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : <FilePen className="w-4 h-4 text-brand-strong" aria-hidden="true" />}
        {ai.loading ? 'Reading the Resume...' : 'Resume Tips Before Sending'}
      </button>
      {(!readable || !jobId) && !ai.error && <p className="text-xs text-slate-900">Choose a job and a resume (PDF or Word file) to get tips for this job.</p>}
      {ai.error && <p role="alert" className="text-xs font-medium text-rose-600">{ai.error}</p>}
      {shown && !ai.loading && (
        <div role="status" className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs space-y-2">
          <p className="font-semibold text-slate-900">{shown.summary}</p>
          <ol className="space-y-1.5 list-decimal pl-4">
            {shown.tips.map((t, i) => (
              <li key={i} className="text-slate-900">
                <span className="font-bold">{t.change}</span> {t.why}
              </li>
            ))}
          </ol>
          <p className="text-slate-900">Only change what is true. The name, email and phone are not sent. Suggestions can be wrong.</p>
        </div>
      )}
    </div>
  );
}

// ---- 9. Reply to the client (Notifications) ----

const REPLY_FALLBACK = 'Could not write a reply right now. Please try again.';
export interface UpdateToAnswer {
  id: string;
  kind: string;
  text: string;
}
/** Kinds of update that need no reply. */
export const NO_REPLY = new Set(['announcement', 'company_added', 'Announcement', 'Company Added']);

/** Side panel: a short reply to one update from a client or recruiter. Names are sent as [Name]. */
export function ReplyPanel({ update, agency, onClose }: { update: UpdateToAnswer | null; agency: string; onClose: () => void }) {
  const [point, setPoint] = useState('');
  const [reply, setReply] = useState('');
  const [names, setNames] = useState<string[] | null>(null);
  const ai = useAI(REPLY_FALLBACK);

  useEffect(() => {
    if (!update) return;
    setPoint('');
    setReply('');
    if (names !== null || !supabase) return;
    void (async () => {
      const [c, u, i] = await Promise.all([
        supabase!.from('candidates').select('full_name'),
        supabase!.from('vendor_users').select('full_name'),
        supabase!.from('interviewer_directory').select('full_name'),
      ]);
      setNames([...(c.data ?? []), ...(u.data ?? []), ...(i.data ?? [])].map((r: any) => String(r.full_name ?? '')).filter(Boolean));
    })();
  }, [update?.id]);

  const cleaned = useMemo(() => (update ? clip(nameless(update.text, names ?? [], '[Name]'), 600) : ''), [update?.text, names]);

  const run = () =>
    ai.run(async () => {
      if (!update) return;
      const { replyDraft } = await callAI(
        {
          replyDraft: {
            kind: clip(update.kind, 60),
            update: cleaned || 'An update was received.',
            ...(point.trim() && { point: clip(nameless(point.trim(), names ?? [], '[Name]'), 500) }),
            ...(agency && { agency: clip(agency, 150) }),
          },
        },
        REPLY_FALLBACK
      );
      setReply(replyDraft.reply);
    });

  return (
    <SidePanel open={!!update} onOpenChange={(open) => !open && onClose()} title="Reply to the Client" icon={MessageSquareReply}>
      {update && (
        <div className="flex-1 overflow-y-auto p-6 space-y-4 text-sm">
          <div className="rounded-xl bg-slate-50 border border-slate-100 p-3">
            <p className="font-bold text-slate-900">{update.kind}</p>
            <p className="text-slate-900 mt-1">{update.text}</p>
          </div>
          <div>
            <label htmlFor="reply-point" className="block text-xs font-bold text-slate-900 mb-1">What do you want to say? (optional)</label>
            <textarea id="reply-point" rows={3} value={point} onChange={(e) => setPoint(e.target.value)} placeholder="For example: we will send two more React candidates this week" className={field} />
          </div>
          <button type="button" onClick={() => void run()} disabled={ai.loading || names === null} className={cn(primaryButton, 'w-full')}>
            {ai.loading ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : <MessageSquareReply className="w-4 h-4" aria-hidden="true" />}
            {ai.loading ? 'Writing...' : reply ? 'Write Again' : 'Write a Reply'}
          </button>
          <PanelError error={ai.error} onRetry={() => void run()} />
          {reply && !ai.loading && (
            <div className="space-y-3">
              <label htmlFor="reply-text" className="block text-xs font-bold text-slate-900">Reply</label>
              <textarea id="reply-text" rows={6} value={reply} onChange={(e) => setReply(e.target.value)} className={field} />
              <CopyButton text={reply} label="Copy Reply" />
              <p className="text-xs text-slate-900">Names are sent as [Name]: put the right name back before you send. Suggestions can be wrong.</p>
            </div>
          )}
        </div>
      )}
    </SidePanel>
  );
}
