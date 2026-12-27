import { Children, Fragment, isValidElement, useEffect, useState, type ReactNode } from 'react';
import { Award, Building2, Loader2, Mail, TriangleAlert, UserPlus, UserX } from 'lucide-react';
import { HelperResult } from './HelperResult';
import { supabase, unwrapRel } from '../../lib/supabase';
import { callAI, useAI } from '../lib/ai';
import { useAuth } from '../lib/auth';
import { appendAuditHistory } from '../lib/portalData';
import { withoutName } from './InterviewerAITools';
import { PanelError } from './panelParts';
import SidePanel from './SidePanel';
import { AIChip, alertBox, card, CardHead, clip, CopyButton, smallPrimary } from './SuperAdminAITools';

const LOAD_FAILED = 'The data could not be loaded. Check your connection and try again.';
const DAY_MS = 86_400_000;
const lower = (s: string) => s.trim().toLowerCase();
const daysBetween = (a: string | Date, b: string | Date = new Date()) => Math.round((new Date(b).getTime() - new Date(a).getTime()) / DAY_MS);
const fieldBox = 'block w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 outline-none focus:ring-2 focus:ring-brand/20 focus:border-brand';

interface Score { skill: string; score: number }

/** Everything the Account Manager helpers need, read once. Only companies this Account Manager looks after, or all when none are linked. */
async function loadAccountData(email: string | undefined) {
  if (!supabase) throw new Error(LOAD_FAILED);
  const me = email ? await supabase.from('iai_users').select('id').eq('email', email).maybeSingle() : { data: null };
  const [companies, jobs, candidates, applications, interviews, complaints] = await Promise.all([
    supabase.from('companies').select('id, name, account_manager_id').order('name'),
    supabase.from('jobs').select('id, job_code, title, company_id, skills, min_experience, max_experience, max_pay, starts_on, ends_on, status, created_at, cities(name)'),
    supabase.from('candidates').select('id, full_name, job_code, account_id, status, experience_years, created_at, company_id, skill:skills(name), city:cities(name)'),
    supabase.from('applications').select('job_id, account_id, status, created_at').neq('status', 'Withdrawn'),
    supabase
      .from('interviews')
      .select('id, candidate_id, company_id, status, rating, scores, did_well, work_on, recommend_next_round, interviewer_id, scheduled_at, rated_at'),
    supabase.from('client_escalations').select('company_id, status'),
  ]);
  if (companies.error || jobs.error || candidates.error || interviews.error) throw new Error(LOAD_FAILED);
  const myId = (me.data as any)?.id as string | undefined;
  const mine = myId ? (companies.data ?? []).filter((c: any) => c.account_manager_id === myId) : [];
  const companyList = (mine.length ? mine : companies.data ?? []) as { id: string; name: string }[];
  const companyIds = new Set(companyList.map((c) => c.id));
  const people = ((candidates.data ?? []) as any[]).map((c) => ({
    id: c.id as string,
    name: (c.full_name ?? '') as string,
    jobCode: (c.job_code ?? '') as string,
    accountId: (c.account_id ?? '') as string,
    status: (c.status ?? 'active') as string,
    years: Number(c.experience_years ?? 0),
    createdAt: c.created_at as string,
    skill: (unwrapRel<any>(c.skill)?.name ?? '') as string,
    city: (unwrapRel<any>(c.city)?.name ?? '') as string,
  }));
  const allJobs = ((jobs.data ?? []) as any[]).map((j) => ({
    id: j.id as string,
    code: j.job_code as string,
    title: j.title as string,
    companyId: j.company_id as string,
    skills: (j.skills ?? []) as string[],
    minExp: Number(j.min_experience ?? 0),
    maxExp: Number(j.max_experience ?? 0),
    maxPay: Number(j.max_pay ?? 0),
    startsOn: (j.starts_on ?? j.created_at) as string,
    endsOn: (j.ends_on ?? '') as string,
    open: j.status === 'Active',
    city: (unwrapRel<any>(j.cities)?.name ?? '') as string,
  }));
  const ivs = ((interviews.data ?? []) as any[]).map((i) => ({
    candidateId: i.candidate_id as string,
    companyId: (i.company_id ?? '') as string,
    status: i.status as string,
    rating: i.rating === null || i.rating === undefined ? null : Number(i.rating),
    scores: (Array.isArray(i.scores) ? i.scores : []).filter((s: any) => s && typeof s.score === 'number' && String(s.skill ?? '').trim()).slice(0, 12).map((s: any) => ({ skill: String(s.skill).slice(0, 60), score: Math.max(0, Math.min(5, s.score)) })) as Score[],
    didWell: (i.did_well ?? '') as string,
    workOn: (i.work_on ?? '') as string,
    recommend: Boolean(i.recommend_next_round),
    hasInterviewer: !!i.interviewer_id,
    at: (i.scheduled_at ?? '') as string,
    ratedAt: (i.rated_at ?? '') as string,
  }));
  const apps = ((applications.data ?? []) as any[]).map((a) => ({ jobId: a.job_id as string, accountId: (a.account_id ?? '') as string, status: a.status as string, createdAt: a.created_at as string }));
  /** The candidates of one job: added with its job code, or who applied. */
  const candidatesOf = (job: (typeof allJobs)[number]) => {
    const applied = new Set(apps.filter((a) => a.jobId === job.id).map((a) => a.accountId).filter(Boolean));
    return people.filter((p) => (p.jobCode && p.jobCode === job.code) || (p.accountId && applied.has(p.accountId)));
  };
  const interviewsOf = (candidateIds: Set<string>) => ivs.filter((i) => candidateIds.has(i.candidateId));
  const selected = (job: (typeof allJobs)[number], list: typeof people) =>
    list.filter((p) => p.status === 'hired').length + apps.filter((a) => a.jobId === job.id && ['Selected', 'Hired'].includes(a.status)).length;
  return {
    companies: companyList,
    scopedToMe: mine.length > 0,
    jobs: allJobs.filter((j) => companyIds.has(j.companyId)),
    /** Codes of every open job, for all clients: a candidate on any of them is already taken. */
    openCodes: new Set(allJobs.filter((j) => j.open).map((j) => j.code)),
    people,
    interviews: ivs,
    apps,
    complaints: ((complaints.data ?? []) as any[]).map((c) => ({ companyId: c.company_id as string, open: c.status !== 'resolved' })),
    candidatesOf,
    interviewsOf,
    selected,
  };
}
type AccountData = Awaited<ReturnType<typeof loadAccountData>>;
type Job = AccountData['jobs'][number];

/** Helper cards side by side as small tiles. Their answers open in a panel on the right, so the page does not grow. */
export function HelperGroup({ children }: { children: ReactNode }) {
  // Cards passed in a fragment (<>...</>) count one by one, so two of them still share the row.
  const flat = (nodes: ReactNode): ReactNode[] =>
    Children.toArray(nodes).flatMap((c) => (isValidElement(c) && c.type === Fragment ? flat((c.props as { children?: ReactNode }).children) : [c]));
  const items = flat(children).filter(Boolean);
  return (
    // Two or more cards share the row equally. One card alone keeps a tile's width instead of stretching across the page.
    <div className={`grid gap-3 grid-cols-1 ${items.length > 1 ? "md:grid-cols-[repeat(auto-fit,minmax(22rem,1fr))]" : "md:grid-cols-[repeat(auto-fill,minmax(22rem,1fr))]"}`}>
      {items.map((child, n) => (
        <Fragment key={n}>{child}</Fragment>
      ))}
    </div>
  );
}

/**
 * The companies this Account Manager looks after, for a list opened from the dashboard with ?mine=1.
 * null means none are linked, so the dashboard counted every company and the list shows them all too.
 */
export function useMyCompanyIds(enabled: boolean) {
  const { user } = useAuth();
  const [ids, setIds] = useState<Set<string> | null>(null);
  useEffect(() => {
    if (!enabled || !supabase || !user?.email) return;
    let live = true;
    void (async () => {
      const me = await supabase.from('iai_users').select('id').eq('email', user.email).maybeSingle();
      const myId = (me.data as any)?.id as string | undefined;
      if (!myId) return;
      const { data } = await supabase.from('companies').select('id').eq('account_manager_id', myId);
      if (live && data?.length) setIds(new Set(data.map((c: any) => c.id as string)));
    })();
    return () => {
      live = false;
    };
  }, [enabled, user?.email]);
  return ids;
}

/** Dashboard "Needs You Today": plain counts, no AI. Only the companies this Account Manager looks after (or all when none are linked). */
export async function loadNeedsToday(email: string | undefined) {
  const d = await loadAccountData(email);
  const ids = new Set(d.companies.map((c) => c.id));
  const now = new Date();
  const dayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const dayEnd = dayStart + DAY_MS;
  const mineIv = d.interviews.filter((i) => !i.companyId || ids.has(i.companyId));
  return {
    openComplaints: d.complaints.filter((c) => c.open && ids.has(c.companyId)).length,
    // Same rule as the job list: nobody applied and nobody was added with its code.
    emptyJobs: d.jobs.filter((j) => j.open && !d.apps.some((a) => a.jobId === j.id) && d.candidatesOf(j).length === 0).length,
    todayInterviews: mineIv.filter((i) => i.at && Date.parse(i.at) >= dayStart && Date.parse(i.at) < dayEnd && i.status !== 'cancelled').length,
    noInterviewer: mineIv.filter((i) => i.status === 'scheduled' && !i.hasInterviewer && i.at && Date.parse(i.at) > now.getTime()).length,
  };
}

const average = (list: number[]) => (list.length ? Math.round((list.reduce((a, b) => a + b, 0) / list.length) * 10) / 10 : null);

// ---- 1. Which clients need me (Dashboard) ----

const CLIENTS_FALLBACK = 'Could not check your clients right now. Please try again.';

/** Dashboard: the client companies that need attention today, most urgent first. */
export function ClientsNeedMeCard() {
  const { user } = useAuth();
  const [result, setResult] = useState<{ summary: string; scopedToMe: boolean; picks: { name: string; reason: string; nextStep: string }[] } | null>(null);
  const ai = useAI(CLIENTS_FALLBACK);

  const run = () =>
    ai.run(async () => {
      setResult(null);
      const d = await loadAccountData(user?.email);
      const now = Date.now();
      const rows = d.companies.slice(0, 30).map((c, n) => {
        const jobs = d.jobs.filter((j) => j.companyId === c.id && j.open);
        const quiet = jobs.filter((j) => {
          const list = d.candidatesOf(j);
          const newOnes = list.filter((p) => now - Date.parse(p.createdAt) < 10 * DAY_MS).length + d.apps.filter((a) => a.jobId === j.id && now - Date.parse(a.createdAt) < 10 * DAY_MS).length;
          return newOnes === 0;
        }).length;
        const mineIv = d.interviews.filter((i) => i.companyId === c.id);
        const rated = (from: number, to: number) => average(mineIv.filter((i) => i.rating !== null && i.ratedAt && now - Date.parse(i.ratedAt) >= from * DAY_MS && now - Date.parse(i.ratedAt) < to * DAY_MS).map((i) => i.rating!));
        const lastProfile = d.people.filter((p) => jobs.some((j) => j.code && p.jobCode === j.code)).map((p) => Date.parse(p.createdAt)).sort((a, b) => b - a)[0];
        return {
          id: `c${n + 1}`,
          openJobs: jobs.length,
          quietJobs: quiet,
          waitingInterviews: mineIv.filter((i) => i.status === 'scheduled' && !i.hasInterviewer && Date.parse(i.at) > now).length,
          openComplaints: d.complaints.filter((x) => x.companyId === c.id && x.open).length,
          interviewsLast30: mineIv.filter((i) => i.at && now - Date.parse(i.at) < 30 * DAY_MS && Date.parse(i.at) <= now).length,
          ratingNow: rated(0, 30),
          ratingBefore: rated(30, 60),
          daysSinceLastProfile: lastProfile ? Math.max(0, Math.round((now - lastProfile) / DAY_MS)) : null,
        };
      });
      if (rows.length === 0) {
        setResult({ summary: 'You have no client companies yet.', scopedToMe: d.scopedToMe, picks: [] });
        return;
      }
      const { clientsAttention } = await callAI({ clientsAttention: { companies: rows } }, CLIENTS_FALLBACK);
      const r = clientsAttention as { summary: string; picks: { id: string; reason: string; nextStep: string }[] };
      setResult({
        summary: r.summary,
        scopedToMe: d.scopedToMe,
        picks: r.picks
          .map((p) => ({ ...p, name: d.companies[rows.findIndex((x) => x.id === p.id)]?.name }))
          .filter((p): p is typeof p & { name: string } => !!p.name),
      });
    });

  return (
    <section aria-labelledby="clients-title" className={card}>
      <CardHead id="clients-title" icon={Building2} title="Which clients need me" note="Looks at quiet jobs, waiting interviews, open complaints and ratings for each client company.">
        <AIChip loading={ai.loading} busyText="Checking..." label={result ? 'Check Again' : 'Which Clients Need Me'} onClick={() => void run()} />
      </CardHead>
      <HelperResult title="Which Clients Need Me" icon={Building2} loading={ai.loading} error={ai.error} ready={!!(result)} onAgain={() => void run()} busyText="Checking...">
        {result && (
        <div className="space-y-3 text-sm">
          <p className="text-slate-900">{result.summary}</p>
          {result.picks.length > 0 ? (
            <ol className="grid gap-3">
              {result.picks.map((p, i) => (
                <li key={p.name} className="rounded-xl border border-slate-200 p-3">
                  <p className="font-bold text-slate-900">{i + 1}. {p.name}</p>
                  <p className="text-xs text-slate-900 mt-0.5">{p.reason}</p>
                  <p className="text-xs text-brand-strong font-bold mt-1">Next: {p.nextStep}</p>
                </li>
              ))}
            </ol>
          ) : (
            <p className="text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-100 rounded-xl px-4 py-2.5">All your clients look fine today.</p>
          )}
          <p className="text-xs text-slate-900">
            {result.scopedToMe ? 'Only the companies you look after.' : 'No companies are linked to you yet, so this shows every client.'} Only counts are sent, never names.
          </p>
        </div>
        )}
      </HelperResult>
    </section>
  );
}

// ---- 2. Jobs at risk (All Postings) ----

const RISK_FALLBACK = 'Could not check the jobs right now. Please try again.';

/** All Postings: open jobs most likely to stay unfilled, each with a fix. */
export function JobsAtRiskCard() {
  const { user } = useAuth();
  const [result, setResult] = useState<{ summary: string; jobs: { job: Job; company: string; problem: string; fix: string }[]; checked: number } | null>(null);
  const ai = useAI(RISK_FALLBACK);

  const run = () =>
    ai.run(async () => {
      setResult(null);
      const d = await loadAccountData(user?.email);
      const open = d.jobs.filter((j) => j.open).slice(0, 30);
      if (open.length === 0) {
        setResult({ summary: 'There are no open jobs right now.', jobs: [], checked: 0 });
        return;
      }
      const now = Date.now();
      const rows = open.map((j, n) => {
        const list = d.candidatesOf(j);
        const ids = new Set(list.map((p) => p.id));
        return {
          id: `j${n + 1}`,
          title: j.title.slice(0, 150),
          skills: j.skills.slice(0, 15).map((s) => s.slice(0, 60)),
          experience: `${j.minExp}-${j.maxExp} years`,
          maxPay: Math.max(0, Math.min(10_000, j.maxPay)),
          daysOpen: Math.max(0, daysBetween(j.startsOn)),
          daysLeft: j.endsOn ? Math.max(-10_000, Math.min(10_000, daysBetween(new Date(), j.endsOn))) : 30,
          profiles: list.length,
          newProfiles10Days: list.filter((p) => now - Date.parse(p.createdAt) < 10 * DAY_MS).length,
          interviews: d.interviewsOf(ids).length,
          selected: d.selected(j, list),
        };
      });
      const { jobsAtRisk } = await callAI({ jobsAtRisk: { jobs: rows } }, RISK_FALLBACK);
      const r = jobsAtRisk as { summary: string; jobs: { id: string; problem: string; fix: string }[] };
      setResult({
        summary: r.summary,
        checked: open.length,
        jobs: r.jobs
          .map((x) => ({ ...x, job: open[rows.findIndex((row) => row.id === x.id)] }))
          .filter((x) => x.job)
          .map((x) => ({ job: x.job, company: d.companies.find((c) => c.id === x.job.companyId)?.name ?? '', problem: x.problem, fix: x.fix })),
      });
    });

  return (
    <section aria-labelledby="risk-title" className={card}>
      <CardHead id="risk-title" icon={TriangleAlert} title="Jobs at risk" note="Finds open jobs that are stuck: few candidates, no interviews or close to the end date.">
        <AIChip loading={ai.loading} busyText="Checking..." label={result ? 'Check Again' : 'Jobs at Risk'} onClick={() => void run()} />
      </CardHead>
      <HelperResult title="Jobs at Risk" icon={TriangleAlert} loading={ai.loading} error={ai.error} ready={!!(result)} onAgain={() => void run()} busyText="Checking...">
        {result && (
        <div className="space-y-3 text-sm">
          <p className="text-slate-900">{result.summary}</p>
          {result.jobs.length > 0 ? (
            <ul className="grid gap-3">
              {result.jobs.map(({ job, company, problem, fix }) => (
                <li key={job.id} className="rounded-xl border border-amber-100 bg-amber-50/50 p-3">
                  <p className="font-bold text-slate-900">{job.code} • {job.title}</p>
                  {company && <p className="text-xs text-slate-900">{company}</p>}
                  <p className="text-xs text-slate-900 mt-1">{problem}</p>
                  <p className="text-xs text-brand-strong font-bold mt-1">Fix: {fix}</p>
                </li>
              ))}
            </ul>
          ) : (
            result.checked > 0 && <p className="text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-100 rounded-xl px-4 py-2.5">All {result.checked} open jobs look on track.</p>
          )}
          <p className="text-xs text-slate-900">Only job details and counts are sent. Suggestions can be wrong.</p>
        </div>
        )}
      </HelperResult>
    </section>
  );
}

// ---- 3. Find candidates for this job (All Postings) ----

export interface PostingRef {
  id: string;
  code: string;
  title: string;
  companyId: string;
}

const FIND_FALLBACK = 'Could not find candidates right now. Please try again.';
const CLOSED = new Set(['hired', 'rejected']);

interface Found {
  id: string;
  name: string;
  skill: string;
  years: number;
  city: string;
  bestRating: number | null;
  otherJob: string;
  reason: string;
}

/** Side panel on All Postings: candidates already on the platform who fit one job. */
export function FindCandidatesPanel({ posting, onClose }: { posting: PostingRef | null; onClose: () => void }) {
  const { user } = useAuth();
  const [found, setFound] = useState<{ summary: string; picks: Found[] } | null>(null);
  const [forId, setForId] = useState('');
  const [added, setAdded] = useState<string[]>([]);
  const [savingId, setSavingId] = useState('');
  const [saveError, setSaveError] = useState('');
  const ai = useAI(FIND_FALLBACK);

  const run = (p: PostingRef) => {
    setFound(null);
    setForId(p.id);
    void ai.run(async () => {
      const d = await loadAccountData(user?.email);
      const job = d.jobs.find((j) => j.id === p.id);
      if (!job) throw new Error(LOAD_FAILED);
      const already = new Set(d.candidatesOf(job).map((c) => c.id));
      const wanted = job.skills.map(lower);
      const openCodes = d.openCodes;
      const pool = d.people
        .filter((c) => !already.has(c.id) && !CLOSED.has(c.status) && c.skill && wanted.includes(lower(c.skill)))
        .map((c) => {
          const ratings = d.interviews.filter((i) => i.candidateId === c.id && i.rating !== null).map((i) => i.rating!);
          return { c, bestRating: ratings.length ? Math.max(...ratings) : null, interviews: ratings.length, otherJob: c.jobCode && openCodes.has(c.jobCode) ? c.jobCode : '' };
        })
        .sort((a, b) => Number(!!a.otherJob) - Number(!!b.otherJob) || (b.bestRating ?? 0) - (a.bestRating ?? 0))
        .slice(0, 25);
      if (pool.length === 0) {
        setFound({ summary: `Nobody on the platform has ${job.skills.slice(0, 3).join(', ')} and is free for a new job.`, picks: [] });
        return;
      }
      const keys = pool.map((_, n) => `p${n + 1}`);
      const { candidateMatch } = await callAI(
        {
          candidateMatch: {
            job: { title: job.title.slice(0, 150), skills: job.skills.slice(0, 15).map((s) => s.slice(0, 60)), experience: `${job.minExp}-${job.maxExp} years`, city: job.city.slice(0, 60) },
            people: pool.map((x, n) => ({
              id: keys[n], skills: [x.c.skill.slice(0, 60)], years: Math.max(0, Math.min(60, x.c.years)), city: x.c.city.slice(0, 60),
              bestRating: x.bestRating, interviews: Math.min(1000, x.interviews), onOtherOpenJob: !!x.otherJob,
            })),
          },
        },
        FIND_FALLBACK
      );
      const r = candidateMatch as { summary: string; picks: { id: string; reason: string }[] };
      setFound({
        summary: r.summary,
        picks: r.picks
          .map((pick) => ({ x: pool[keys.indexOf(pick.id)], reason: pick.reason }))
          .filter((y) => y.x)
          .map(({ x, reason }) => ({ id: x.c.id, name: x.c.name, skill: x.c.skill, years: x.c.years, city: x.c.city, bestRating: x.bestRating, otherJob: x.otherJob, reason })),
      });
    });
  };
  useEffect(() => {
    if (posting && forId !== posting.id) run(posting);
  }, [posting?.id]);

  const add = async (person: Found) => {
    if (!supabase || !posting) return;
    setSavingId(person.id);
    setSaveError('');
    const { error } = await supabase.from('candidates').update({ job_code: posting.code, company_id: posting.companyId }).eq('id', person.id);
    if (error) {
      setSavingId('');
      setSaveError('The candidate was not added. Check your connection and try again.');
      return;
    }
    await appendAuditHistory({ entityType: 'candidate', entityId: person.id, statusLabel: 'Added to Job', notes: `Added to ${posting.code} (${posting.title}).`, actorName: 'Account Manager' });
    setSavingId('');
    setAdded((list) => [...list, person.id]);
  };

  return (
    <SidePanel
      open={!!posting}
      onOpenChange={(open) => {
        if (!open) {
          setForId('');
          setFound(null);
          setAdded([]);
          setSaveError('');
          onClose();
        }
      }}
      title="Find Candidates for This Job"
      icon={UserPlus}
    >
      {posting && (
        <div className="flex-1 overflow-y-auto p-6 space-y-4 text-sm">
          <div className="rounded-xl bg-slate-50 border border-slate-100 p-3">
            <p className="font-bold text-slate-900">{posting.code} • {posting.title}</p>
          </div>
          {ai.loading && (
            <p role="status" className="flex items-center gap-2 text-slate-900">
              <Loader2 className="w-4 h-4 animate-spin text-brand-strong" aria-hidden="true" />
              Looking at skills, experience and past interviews...
            </p>
          )}
          <PanelError error={ai.error} onRetry={() => run(posting)} />
          {found && !ai.loading && (
            <div className="space-y-3">
              <p className="text-slate-900">{found.summary}</p>
              {found.picks.length > 0 && (
                <ol className="space-y-3">
                  {found.picks.map((p, i) => (
                    <li key={p.id} className="rounded-xl border border-slate-200 p-3 flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-bold text-slate-900">{i + 1}. {p.name}</p>
                        <p className="text-xs text-slate-900">
                          {p.skill} • {p.years} years{p.city ? ` • ${p.city}` : ''} • {p.bestRating !== null ? `best rating ${p.bestRating} of 5` : 'no interview yet'}
                        </p>
                        <p className="text-xs text-slate-900 mt-1">{p.reason}</p>
                        {p.otherJob && <p className="text-xs text-amber-800 mt-1">On another open job ({p.otherJob}).</p>}
                      </div>
                      {added.includes(p.id) ? (
                        <span className="min-h-7 py-1 px-3 text-xs inline-flex items-center rounded-xl bg-emerald-50 text-emerald-700 font-bold shrink-0">Added</span>
                      ) : p.otherJob ? null : (
                        <button type="button" onClick={() => void add(p)} disabled={!!savingId} className={smallPrimary}>
                          {savingId === p.id ? 'Adding...' : 'Add to Job'}
                        </button>
                      )}
                    </li>
                  ))}
                </ol>
              )}
              <p className="text-xs text-slate-900">Names and contact details are not sent. Check the profile before you add someone.</p>
            </div>
          )}
          {saveError && <p role="alert" className={alertBox}>{saveError}</p>}
        </div>
      )}
    </SidePanel>
  );
}

// ---- 6. Write client update (All Postings) ----

const UPDATE_FALLBACK = 'Could not write the update right now. Please try again.';

/** Side panel on All Postings: a progress email to the client about one job. */
export function ClientUpdatePanel({ posting, onClose }: { posting: PostingRef | null; onClose: () => void }) {
  const { user } = useAuth();
  const [mail, setMail] = useState<{ subject: string; message: string } | null>(null);
  const [forId, setForId] = useState('');
  const ai = useAI(UPDATE_FALLBACK);

  const run = (p: PostingRef) => {
    setMail(null);
    setForId(p.id);
    void ai.run(async () => {
      const d = await loadAccountData(user?.email);
      const job = d.jobs.find((j) => j.id === p.id);
      if (!job) throw new Error(LOAD_FAILED);
      const list = d.candidatesOf(job);
      const ivs = d.interviewsOf(new Set(list.map((c) => c.id)));
      const now = Date.now();
      const rated = ivs.filter((i) => i.rating !== null);
      const best = [...rated].sort((a, b) => b.rating! - a.rating!).slice(0, 3);
      const nameOf = (id: string) => list.find((c) => c.id === id)?.name ?? '';
      const { clientUpdate } = await callAI(
        {
          clientUpdate: {
            job: { title: job.title.slice(0, 150), skills: job.skills.slice(0, 15).map((s) => s.slice(0, 60)), daysOpen: Math.max(0, daysBetween(job.startsOn)), daysLeft: job.endsOn ? Math.max(-10_000, Math.min(10_000, daysBetween(new Date(), job.endsOn))) : 30 },
            counts: {
              candidatesSent: list.length,
              interviewsDone: ivs.filter((i) => i.status === 'completed').length,
              interviewsComingUp: ivs.filter((i) => i.status === 'scheduled' && Date.parse(i.at) > now).length,
              selected: d.selected(job, list),
              notSelected: list.filter((c) => c.status === 'rejected').length,
              averageRating: average(rated.map((i) => i.rating!)),
            },
            best: best.map((i) => ({ rating: i.rating!, strengths: clip(withoutName(i.didWell, nameOf(i.candidateId)), 300) })),
          },
        },
        UPDATE_FALLBACK
      );
      setMail(clientUpdate as { subject: string; message: string });
    });
  };
  useEffect(() => {
    if (posting && forId !== posting.id) run(posting);
  }, [posting?.id]);

  return (
    <SidePanel
      open={!!posting}
      onOpenChange={(open) => {
        if (!open) {
          setForId('');
          setMail(null);
          onClose();
        }
      }}
      title="Write Client Update"
      icon={Mail}
    >
      {posting && (
        <div className="flex-1 overflow-y-auto p-6 space-y-4 text-sm">
          <div className="rounded-xl bg-slate-50 border border-slate-100 p-3">
            <p className="font-bold text-slate-900">{posting.code} • {posting.title}</p>
          </div>
          {ai.loading && (
            <p role="status" className="flex items-center gap-2 text-slate-900">
              <Loader2 className="w-4 h-4 animate-spin text-brand-strong" aria-hidden="true" />
              Writing the update...
            </p>
          )}
          <PanelError error={ai.error} onRetry={() => run(posting)} />
          {mail && !ai.loading && (
            <div className="space-y-3">
              <div className="space-y-1">
                <label htmlFor="update-subject" className="text-xs font-bold text-slate-900">Subject</label>
                <input id="update-subject" value={mail.subject} onChange={(e) => setMail({ ...mail, subject: e.target.value })} className={fieldBox} />
              </div>
              <div className="space-y-1">
                <label htmlFor="update-message" className="text-xs font-bold text-slate-900">Message</label>
                <textarea id="update-message" rows={9} value={mail.message} onChange={(e) => setMail({ ...mail, message: e.target.value })} className={`${fieldBox} resize-none leading-relaxed`} />
              </div>
              <div className="flex flex-wrap gap-2">
                <CopyButton text={`${mail.subject}\n\n${mail.message}`} label="Copy Email" />
                <button type="button" onClick={() => run(posting)} className="min-h-7 py-1 px-3 text-xs inline-flex items-center justify-center gap-1.5 bg-white hover:bg-slate-50 border border-slate-200 text-slate-900 rounded-xl font-bold transition-colors">
                  Write Again
                </button>
              </div>
              <p className="text-xs text-slate-900">Uses only this job's numbers. No names are sent. Read it before you send it.</p>
            </div>
          )}
        </div>
      )}
    </SidePanel>
  );
}

// ---- 7. Pick the best for the client (View Rating) ----

const BEST_FALLBACK = 'Could not pick candidates right now. Please try again.';

function useJobs() {
  const { user } = useAuth();
  const [data, setData] = useState<AccountData | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let live = true;
    loadAccountData(user?.email).then((d) => live && setData(d)).catch(() => live && setError(LOAD_FAILED));
    return () => {
      live = false;
    };
  }, [user?.email]);
  return { data, error };
}

function JobPicker({ id, jobs, value, onChange }: { id: string; jobs: { job: Job; note: string }[]; value: string; onChange: (id: string) => void }) {
  return (
    <div className="space-y-1">
      <label htmlFor={id} className="text-xs font-bold text-slate-900">Job</label>
      <select id={id} value={value} onChange={(e) => onChange(e.target.value)} className={`${fieldBox} min-h-9`}>
        <option value="">Choose a job</option>
        {jobs.map(({ job, note }) => (
          <option key={job.id} value={job.id}>{job.code} • {job.title} ({note})</option>
        ))}
      </select>
    </div>
  );
}

/** View Rating: the best 3 interviewed candidates for one job, ready to share with the client. */
export function BestForClientCard() {
  const { data, error } = useJobs();
  const [jobId, setJobId] = useState('');
  const [result, setResult] = useState<{ summary: string; picks: { name: string; rating: number; reason: string }[]; job: Job } | null>(null);
  const ai = useAI(BEST_FALLBACK);

  const ratedOf = (job: Job) => {
    if (!data) return [];
    const list = data.candidatesOf(job);
    return list
      .map((c) => ({ c, iv: data.interviews.filter((i) => i.candidateId === c.id && i.rating !== null).sort((a, b) => Date.parse(b.ratedAt || b.at) - Date.parse(a.ratedAt || a.at))[0] }))
      .filter((x) => x.iv && x.c.status !== 'rejected')
      .slice(0, 15);
  };
  const jobs = (data?.jobs ?? []).map((job) => ({ job, n: ratedOf(job).length })).filter((x) => x.n > 0).map((x) => ({ job: x.job, note: `${x.n} rated` }));

  const run = () =>
    ai.run(async () => {
      setResult(null);
      const job = data?.jobs.find((j) => j.id === jobId);
      if (!job) return;
      const rated = ratedOf(job);
      const keys = rated.map((_, n) => `p${n + 1}`);
      const { bestCandidates } = await callAI(
        {
          bestCandidates: {
            job: { title: job.title.slice(0, 150), skills: job.skills.slice(0, 15).map((s) => s.slice(0, 60)) },
            people: rated.map(({ c, iv }, n) => ({
              id: keys[n], overall: Math.max(0, Math.min(5, iv!.rating!)), scores: iv!.scores,
              didWell: clip(withoutName(iv!.didWell, c.name), 400), workOn: clip(withoutName(iv!.workOn, c.name), 400), recommend: iv!.recommend,
            })),
          },
        },
        BEST_FALLBACK
      );
      const r = bestCandidates as { summary: string; picks: { id: string; reason: string }[] };
      setResult({
        job,
        summary: r.summary,
        picks: r.picks.map((p) => ({ x: rated[keys.indexOf(p.id)], reason: p.reason })).filter((y) => y.x).map(({ x, reason }) => ({ name: x.c.name, rating: x.iv!.rating!, reason })),
      });
    });

  const shareText = result
    ? [`Recommended for ${result.job.code} ${result.job.title}:`, ...result.picks.map((p, i) => `${i + 1}. ${p.name} (${p.rating} of 5): ${p.reason}`)].join('\n')
    : '';

  return (
    <section aria-labelledby="best-title" className={card}>
      <CardHead id="best-title" icon={Award} title="Pick the best for the client" note="Choose a job. It picks the top 3 interviewed candidates with a reason for each." />
      {error && <p role="alert" className={alertBox}>{error}</p>}
      {!data && !error && <p role="status" className="text-xs text-slate-900">Loading jobs...</p>}
      {data && (
        jobs.length === 0 ? (
          <p className="text-xs text-slate-900">No job has rated candidates yet.</p>
        ) : (
          <div className="flex flex-col sm:flex-row sm:items-end gap-3">
            <div className="flex-1">
              <JobPicker id="best-job" jobs={jobs} value={jobId} onChange={(v) => { setJobId(v); setResult(null); }} />
            </div>
            <AIChip loading={ai.loading} busyText="Picking..." label="Pick the Best for the Client" onClick={() => void run()} disabled={!jobId} />
          </div>
        )
      )}
      <HelperResult title="Pick the Best for the Client" icon={Award} loading={ai.loading} error={ai.error} ready={!!(result)} onAgain={() => void run()} busyText="Picking...">
        {result && (
        <div className="space-y-3 text-sm">
          <p className="text-slate-900">{result.summary}</p>
          {result.picks.length > 0 ? (
            <>
              <ol className="space-y-2">
                {result.picks.map((p, i) => (
                  <li key={p.name} className="rounded-xl border border-slate-200 p-3">
                    <p className="font-bold text-slate-900">{i + 1}. {p.name} • {p.rating} of 5</p>
                    <p className="text-xs text-slate-900 mt-0.5">{p.reason}</p>
                  </li>
                ))}
              </ol>
              <CopyButton text={shareText} label="Copy List" />
            </>
          ) : (
            <p className="text-slate-900">None of the candidates is strong enough to recommend yet.</p>
          )}
          <p className="text-xs text-slate-900">Only scores and feedback are sent, without names. You decide who to share.</p>
        </div>
        )}
      </HelperResult>
    </section>
  );
}

// ---- 8. Why candidates are not selected (Profiles Dashboard) ----

const WHY_FALLBACK = 'Could not look at the feedback right now. Please try again.';

/** Profiles Dashboard: common gaps of candidates who were not selected for one job. */
export function WhyNotSelectedCard() {
  const { data, error } = useJobs();
  const [jobId, setJobId] = useState('');
  const [result, setResult] = useState<{ summary: string; gaps: { gap: string; howMany: number; lookFor: string }[]; count: number } | null>(null);
  const ai = useAI(WHY_FALLBACK);

  const notSelectedOf = (job: Job) => {
    if (!data) return [];
    const list = data.candidatesOf(job);
    return data.interviewsOf(new Set(list.map((c) => c.id)))
      .filter((i) => i.rating !== null && (i.rating < 3 || list.find((c) => c.id === i.candidateId)?.status === 'rejected'))
      .map((i) => ({ iv: i, name: list.find((c) => c.id === i.candidateId)?.name ?? '' }))
      .slice(0, 25);
  };
  const jobs = (data?.jobs ?? []).map((job) => ({ job, n: notSelectedOf(job).length })).filter((x) => x.n > 0).map((x) => ({ job: x.job, note: `${x.n} not selected` }));

  const run = () =>
    ai.run(async () => {
      setResult(null);
      const job = data?.jobs.find((j) => j.id === jobId);
      if (!job) return;
      const list = notSelectedOf(job);
      const { rejectionPatterns } = await callAI(
        {
          rejectionPatterns: {
            job: { title: job.title.slice(0, 150), skills: job.skills.slice(0, 15).map((s) => s.slice(0, 60)) },
            feedback: list.map(({ iv, name }) => ({ overall: Math.max(0, Math.min(5, iv.rating!)), scores: iv.scores, workOn: clip(withoutName(iv.workOn, name), 500) })),
          },
        },
        WHY_FALLBACK
      );
      setResult({ ...(rejectionPatterns as { summary: string; gaps: { gap: string; howMany: number; lookFor: string }[] }), count: list.length });
    });

  const shareText = result ? [result.summary, ...result.gaps.map((g) => `- ${g.gap} (${g.howMany} of ${result.count}): ${g.lookFor}`)].join('\n') : '';

  return (
    <section aria-labelledby="why-title" className={card}>
      <CardHead id="why-title" icon={UserX} title="Why candidates are not selected" note="Choose a job. It reads the feedback of candidates who were not selected and finds what they had in common." />
      {error && <p role="alert" className={alertBox}>{error}</p>}
      {!data && !error && <p role="status" className="text-xs text-slate-900">Loading jobs...</p>}
      {data && (
        jobs.length === 0 ? (
          <p className="text-xs text-slate-900">No job has candidates who were not selected yet.</p>
        ) : (
          <div className="flex flex-col sm:flex-row sm:items-end gap-3">
            <div className="flex-1">
              <JobPicker id="why-job" jobs={jobs} value={jobId} onChange={(v) => { setJobId(v); setResult(null); }} />
            </div>
            <AIChip loading={ai.loading} busyText="Reading..." label="Why Candidates Are Not Selected" onClick={() => void run()} disabled={!jobId} />
          </div>
        )
      )}
      <HelperResult title="Why Candidates Are Not Selected" icon={UserX} loading={ai.loading} error={ai.error} ready={!!(result)} onAgain={() => void run()} busyText="Reading...">
        {result && (
        <div className="space-y-3 text-sm">
          <p className="text-slate-900">{result.summary}</p>
          {result.gaps.length > 0 ? (
            <>
              <ul className="grid gap-3">
                {result.gaps.map((g) => (
                  <li key={g.gap} className="rounded-xl border border-rose-100 bg-rose-50/40 p-3">
                    <p className="font-bold text-slate-900">{g.gap}</p>
                    <p className="text-xs text-slate-900">{g.howMany} of {result.count} candidates</p>
                    <p className="text-xs text-brand-strong font-bold mt-1">Look for: {g.lookFor}</p>
                  </li>
                ))}
              </ul>
              <CopyButton text={shareText} label="Copy for Agencies" />
            </>
          ) : (
            <p className="text-slate-900">No common gap stands out.</p>
          )}
          <p className="text-xs text-slate-900">Only scores and feedback are sent, without names. Suggestions can be wrong.</p>
        </div>
        )}
      </HelperResult>
    </section>
  );
}

