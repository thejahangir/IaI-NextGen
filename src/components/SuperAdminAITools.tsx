import { useEffect, useState, type ReactNode } from 'react';
import {
  CalendarSearch, CheckCircle2, ClipboardList, Copy, FileBarChart, Loader2, Megaphone, Printer, Scale, ShieldCheck, Sparkles, UserPlus,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { supabase, unwrapRel } from '../../lib/supabase';
import { callAI, useAI } from '../lib/ai';
import { appendAuditHistory, fetchAuditHistory } from '../lib/portalData';
import { withoutName } from './InterviewerAITools';
import { field, PanelError, PointList, primaryButton, secondaryButton } from './panelParts';
import SidePanel from './SidePanel';

export const card = 'bg-white rounded-2xl border border-border/50 shadow-sm p-5 space-y-4';
const smallAIButton =
  'min-h-7 py-1 px-3 text-xs inline-flex items-center justify-center gap-2 bg-blue-50 hover:bg-blue-100 text-brand-strong rounded-xl font-bold transition-colors shrink-0 disabled:opacity-60 outline-none focus-visible:ring-3 focus-visible:ring-brand/40';
export const smallPrimary =
  'min-h-7 py-1 px-3 text-xs inline-flex items-center justify-center gap-1.5 bg-brand hover:bg-brand/90 text-white rounded-xl font-bold transition-colors shrink-0 disabled:opacity-60';
export const smallPlain =
  'min-h-7 py-1 px-3 text-xs inline-flex items-center justify-center gap-1.5 bg-white hover:bg-slate-50 border border-slate-200 text-slate-900 rounded-xl font-bold transition-colors shrink-0';
export const alertBox = 'text-xs font-medium text-rose-600 bg-rose-50 border border-rose-100 rounded-xl px-4 py-2.5';
const LOAD_FAILED = 'The data could not be loaded. Check your connection and try again.';
const DAY_MS = 86_400_000;

const dayText = (d: Date) => d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
const timeText = (d: Date) => d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
const lower = (s: string) => s.trim().toLowerCase();
/** Takes e-mail addresses and phone numbers out of free text. */
export const noContacts = (s: string) => s.replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '[email]').replace(/\+?\d[\d\s-]{7,}\d/g, '[phone]');
export const clip = (s: string, max: number) => (s.length > max ? `${s.slice(0, max - 1)}…` : s);

export function CardHead({ id, icon: Icon, title, note, children }: { id: string; icon: typeof Sparkles; title: string; note: ReactNode; children?: ReactNode }) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <div>
        <h3 id={id} className="text-sm font-bold text-slate-900 flex items-center gap-2">
          <Icon className="w-4 h-4 text-brand-strong" aria-hidden="true" />
          {title}
        </h3>
        <p className="text-xs text-slate-900 mt-0.5">{note}</p>
      </div>
      {children}
    </div>
  );
}

export function AIChip({ loading, busyText, label, onClick, disabled }: { loading: boolean; busyText: string; label: string; onClick: () => void; disabled?: boolean }) {
  return (
    <button type="button" onClick={onClick} disabled={loading || disabled} className={smallAIButton}>
      {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" /> : <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />}
      {loading ? busyText : label}
    </button>
  );
}

export function CopyButton({ text, label = 'Copy' }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      onClick={() => {
        void navigator.clipboard?.writeText(text);
        setDone(true);
        setTimeout(() => setDone(false), 1500);
      }}
      className={smallPlain}
    >
      {done ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" /> : <Copy className="w-3.5 h-3.5" aria-hidden="true" />}
      {done ? 'Copied' : label}
    </button>
  );
}

/** Start time of a free time such as "10:00 - 11:00" or "2:30 PM", as minutes after midnight. */
export function slotStart(slot: string): number | null {
  const m = slot.match(/(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm)?/i);
  if (!m) return null;
  let hour = Number(m[1]);
  const minute = Number(m[2] ?? 0);
  const half = (m[3] ?? "").toLowerCase();
  if (half === "pm" && hour < 12) hour += 12;
  if (half === "am" && hour === 12) hour = 0;
  return hour < 24 && minute < 60 ? hour * 60 + minute : null;
}

/** Skills of every interviewer, from the main skill and their skill profiles. Keyed by interviewer id. */
export async function interviewerSkills() {
  if (!supabase) throw new Error(LOAD_FAILED);
  const [people, profiles] = await Promise.all([
    supabase.from('interviewers').select('id, account_id, full_name, rating_avg, total_interviews, is_verified, is_available, skill:skills(name)'),
    supabase.from('interviewer_skill_profiles').select('account_id, primary_skill, secondary_skills'),
  ]);
  if (people.error) throw new Error(LOAD_FAILED);
  const byAccount = new Map<string, string[]>();
  for (const p of profiles.data ?? []) {
    if (!p.account_id) continue;
    byAccount.set(p.account_id, [...(byAccount.get(p.account_id) ?? []), p.primary_skill, ...(p.secondary_skills ?? [])]);
  }
  return (people.data ?? []).map((row: any) => {
    const main = unwrapRel<any>(row.skill)?.name as string | undefined;
    const all = [main, ...(row.account_id ? byAccount.get(row.account_id) ?? [] : [])].filter((s): s is string => !!s && !!s.trim());
    const seen = new Set<string>();
    return {
      id: row.id as string,
      accountId: (row.account_id ?? '') as string,
      name: (row.full_name ?? 'Interviewer') as string,
      mainSkill: main ?? 'General',
      skills: all.filter((s) => !seen.has(lower(s)) && seen.add(lower(s))).slice(0, 20),
      rating: Number(row.rating_avg ?? 0),
      done: Number(row.total_interviews ?? 0),
      verified: Boolean(row.is_verified),
      available: row.is_available !== false,
    };
  });
}
type Person = Awaited<ReturnType<typeof interviewerSkills>>[number];

// ---- 1. Check before approving (Registered Interviewers) ----

export interface InterviewerToCheck {
  id: string;
  name: string;
  primarySkill: string;
  experienceYears: number;
  companyName: string;
  location: string;
  ratingAvg: number;
  totalInterviews: number;
}

interface CheckResult {
  verdict: 'approve' | 'ask_more';
  summary: string;
  goodPoints: string[];
  doubts: string[];
  questions: string[];
}

const CHECK_FALLBACK = 'Could not check this interviewer right now. Please try again.';

async function checkInterviewer(person: InterviewerToCheck): Promise<CheckResult> {
  if (!supabase) throw new Error(CHECK_FALLBACK);
  const { data: row } = await supabase.from('interviewers').select('account_id').eq('id', person.id).maybeSingle();
  const account = row?.account_id as string | undefined;
  const [profile, skillProfiles, freeById, freeByAccount] = await Promise.all([
    account ? supabase.from('interviewer_profiles').select('experience, resume_name').eq('id', account).maybeSingle() : Promise.resolve({ data: null }),
    account ? supabase.from('interviewer_skill_profiles').select('primary_skill, secondary_skills').eq('account_id', account).limit(5) : Promise.resolve({ data: [] }),
    supabase.from('interviewer_availability').select('id', { count: 'exact', head: true }).eq('interviewer_id', person.id),
    account ? supabase.from('interviewer_availability').select('id', { count: 'exact', head: true }).eq('account_id', account) : Promise.resolve({ count: 0 }),
  ]);
  const p = (profile as any).data as { experience?: string; resume_name?: string | null } | null;
  const { interviewerCheck } = await callAI(
    {
      interviewerCheck: {
        skill: person.primarySkill.slice(0, 60),
        experienceYears: Math.max(0, Math.min(60, person.experienceYears)),
        experienceNote: noContacts(p?.experience ?? '').slice(0, 200),
        company: person.companyName.slice(0, 100),
        city: person.location.slice(0, 60),
        skillProfiles: (((skillProfiles as any).data ?? []) as any[]).slice(0, 5).map((s) => ({
          primary: String(s.primary_skill ?? '').slice(0, 60) || person.primarySkill,
          secondary: ((s.secondary_skills ?? []) as string[]).filter(Boolean).slice(0, 15).map((x) => x.slice(0, 60)),
        })),
        hasResume: Boolean(p?.resume_name),
        interviewsDone: person.totalInterviews,
        rating: Math.max(0, Math.min(5, person.ratingAvg)),
        freeTimes: ((freeById as any).count ?? 0) + ((freeByAccount as any).count ?? 0),
      },
    },
    CHECK_FALLBACK
  );
  return interviewerCheck as CheckResult;
}

/** Side panel on Registered Interviewers: should this new interviewer be approved? */
export function InterviewerCheckPanel({ person, onClose, onApproved }: { person: InterviewerToCheck | null; onClose: () => void; onApproved: () => void }) {
  const [result, setResult] = useState<CheckResult | null>(null);
  const [checkedId, setCheckedId] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const ai = useAI(CHECK_FALLBACK);

  const run = (p: InterviewerToCheck) => {
    setResult(null);
    setCheckedId(p.id);
    void ai.run(async () => setResult(await checkInterviewer(p)));
  };
  useEffect(() => {
    if (person && checkedId !== person.id) run(person);
  }, [person?.id]);

  const approve = async () => {
    if (!supabase || !person) return;
    setSaving(true);
    setSaveError('');
    const { error } = await supabase.from('interviewers').update({ is_verified: true }).eq('id', person.id);
    setSaving(false);
    if (error) {
      setSaveError('The interviewer was not approved. Check your connection and try again.');
      return;
    }
    onApproved();
    onClose();
  };

  return (
    <SidePanel
      open={!!person}
      onOpenChange={(open) => {
        if (!open) {
          setCheckedId('');
          setResult(null);
          setSaveError('');
          onClose();
        }
      }}
      title="Check Before Approving"
      icon={ShieldCheck}
    >
      {person && (
        <div className="flex-1 overflow-y-auto p-6 space-y-4 text-sm">
          <div className="rounded-xl bg-slate-50 border border-slate-100 p-3">
            <p className="font-bold text-slate-900">{person.name}</p>
            <p className="text-xs text-slate-900">{person.primarySkill} • {person.experienceYears} years • {person.location}</p>
          </div>
          {ai.loading && (
            <p role="status" className="flex items-center gap-2 text-slate-900">
              <Loader2 className="w-4 h-4 animate-spin text-brand-strong" aria-hidden="true" />
              Checking the profile...
            </p>
          )}
          <PanelError error={ai.error} onRetry={() => run(person)} />
          {result && !ai.loading && (
            <>
              <div
                role="status"
                className={cn('rounded-2xl border p-4 space-y-1', result.verdict === 'approve' ? 'bg-emerald-50 border-emerald-100' : 'bg-amber-50 border-amber-100')}
              >
                <p className={cn('font-bold', result.verdict === 'approve' ? 'text-emerald-800' : 'text-amber-800')}>
                  {result.verdict === 'approve' ? 'Looks ready to approve' : 'Ask for more details first'}
                </p>
                <p className="text-slate-900">{result.summary}</p>
              </div>
              <dl className="space-y-3">
              <PointList title="Looks good" className="text-emerald-700" points={result.goodPoints} empty="Nothing stands out yet." />
              <PointList title="Missing or unclear" className="text-amber-700" points={result.doubts} empty="Nothing missing." />
              <PointList title="Ask them" className="text-brand-strong" points={result.questions} empty="No questions needed." />
              </dl>
              <p className="text-xs text-slate-900">Only a suggestion. Their name and contact details were not sent. You decide.</p>
            </>
          )}
          {saveError && <p role="alert" className={alertBox}>{saveError}</p>}
          <div className="flex flex-wrap gap-2 pt-1">
            <button type="button" onClick={() => void approve()} disabled={saving} className={primaryButton}>
              <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
              {saving ? 'Approving...' : 'Approve'}
            </button>
            <button type="button" onClick={() => run(person)} disabled={ai.loading} className={secondaryButton}>
              Check Again
            </button>
          </div>
        </div>
      )}
    </SidePanel>
  );
}

// ---- 2. Find a matching interviewer (Interviews) ----

export interface InterviewToMatch {
  id: string;
  scheduledAt: string;
  primarySkill: string;
}

interface Match {
  summary: string;
  picks: { person: Person; reason: string }[];
}

const MATCH_FALLBACK = 'Could not find a match right now. Please try again.';
const HOUR_MS = 3_600_000;

async function findMatch(interview: InterviewToMatch): Promise<Match> {
  if (!supabase) throw new Error(MATCH_FALLBACK);
  const at = new Date(interview.scheduledAt);
  const weekStart = new Date(at.getTime() - 3 * DAY_MS).toISOString();
  const weekEnd = new Date(at.getTime() + 4 * DAY_MS).toISOString();
  const date = interview.scheduledAt.slice(0, 10);
  const [people, own, booked, free] = await Promise.all([
    interviewerSkills(),
    supabase.from('interviews').select('skills').eq('id', interview.id).maybeSingle(),
    supabase.from('interviews').select('interviewer_id, scheduled_at').eq('status', 'scheduled').not('interviewer_id', 'is', null).gte('scheduled_at', weekStart).lt('scheduled_at', weekEnd),
    supabase.from('interviewer_availability').select('interviewer_id, account_id, time_slot').eq('available_date', date),
  ]);
  const wanted = [...new Set([interview.primarySkill, ...(((own.data as any)?.skills ?? []) as string[])].filter((s) => s && s !== 'General'))].slice(0, 8);
  if (wanted.length === 0) wanted.push(interview.primarySkill);
  const wantedLower = wanted.map(lower);
  const minute = at.getHours() * 60 + at.getMinutes();

  const rows = people
    .filter((p) => p.available && p.skills.some((s) => wantedLower.includes(lower(s))))
    .map((p) => {
      const mine = ((booked.data ?? []) as any[]).filter((b) => b.interviewer_id === p.id);
      const busyThen = mine.some((b) => Math.abs(new Date(b.scheduled_at).getTime() - at.getTime()) < HOUR_MS);
      const freeThen = ((free.data ?? []) as any[]).some((f) => {
        if (f.interviewer_id !== p.id && !(p.accountId && f.account_id === p.accountId)) return false;
        const start = slotStart(String(f.time_slot ?? ''));
        return start !== null && Math.abs(start - minute) < 60;
      });
      return { p, busyThen, freeThen, bookedThisWeek: mine.length };
    })
    .filter((r) => !r.busyThen)
    .sort((a, b) => Number(b.freeThen) - Number(a.freeThen) || Number(b.p.verified) - Number(a.p.verified) || b.p.rating - a.p.rating)
    .slice(0, 20);
  if (rows.length === 0) return { summary: `No free interviewer has ${wanted.join(' or ')} at this time.`, picks: [] };

  const keys = rows.map((_, i) => `p${i + 1}`);
  const { interviewerMatch } = await callAI(
    {
      interviewerMatch: {
        interview: { skills: wanted.map((s) => s.slice(0, 60)), day: dayText(at), time: timeText(at) },
        people: rows.map((r, i) => ({
          id: keys[i], skills: r.p.skills.map((s) => s.slice(0, 60)), rating: Math.max(0, Math.min(5, r.p.rating)), done: r.p.done,
          bookedThisWeek: r.bookedThisWeek, freeThen: r.freeThen, busyThen: r.busyThen, verified: r.p.verified,
        })),
      },
    },
    MATCH_FALLBACK
  );
  const m = interviewerMatch as { summary: string; picks: { id: string; reason: string }[] };
  return { summary: m.summary, picks: m.picks.map((pick) => ({ person: rows[keys.indexOf(pick.id)]?.p, reason: pick.reason })).filter((x) => x.person) };
}

/** Side panel on Interviews: who should take an interview that has no interviewer. */
export function MatchInterviewerPanel({ interview, onClose, onAssigned }: { interview: InterviewToMatch | null; onClose: () => void; onAssigned: () => void }) {
  const [match, setMatch] = useState<Match | null>(null);
  const [forId, setForId] = useState('');
  const [savingId, setSavingId] = useState('');
  const [saveError, setSaveError] = useState('');
  const ai = useAI(MATCH_FALLBACK);

  const run = (i: InterviewToMatch) => {
    setMatch(null);
    setForId(i.id);
    void ai.run(async () => setMatch(await findMatch(i)));
  };
  useEffect(() => {
    if (interview && forId !== interview.id) run(interview);
  }, [interview?.id]);

  const assign = async (person: Person) => {
    if (!supabase || !interview) return;
    setSavingId(person.id);
    setSaveError('');
    const { error } = await supabase.from('interviews').update({ interviewer_id: person.id }).eq('id', interview.id).is('interviewer_id', null);
    if (error) {
      setSavingId('');
      setSaveError('The interviewer was not assigned. Check your connection and try again.');
      return;
    }
    await appendAuditHistory({ entityType: 'interview', entityId: interview.id, statusLabel: 'Scheduled', notes: `Interviewer assigned: ${person.name}.`, actorName: 'SuperAdmin' });
    setSavingId('');
    onAssigned();
    onClose();
  };

  const at = interview ? new Date(interview.scheduledAt) : null;
  return (
    <SidePanel
      open={!!interview}
      onOpenChange={(open) => {
        if (!open) {
          setForId('');
          setMatch(null);
          setSaveError('');
          onClose();
        }
      }}
      title="Find a Matching Interviewer"
      icon={UserPlus}
    >
      {interview && at && (
        <div className="flex-1 overflow-y-auto p-6 space-y-4 text-sm">
          <div className="rounded-xl bg-slate-50 border border-slate-100 p-3">
            <p className="font-bold text-slate-900">{interview.primarySkill}</p>
            <p className="text-xs text-slate-900">{dayText(at)}, {timeText(at)}</p>
          </div>
          {ai.loading && (
            <p role="status" className="flex items-center gap-2 text-slate-900">
              <Loader2 className="w-4 h-4 animate-spin text-brand-strong" aria-hidden="true" />
              Looking at skills, free times and busy weeks...
            </p>
          )}
          <PanelError error={ai.error} onRetry={() => run(interview)} />
          {match && !ai.loading && (
            <div className="space-y-3">
              <p className="text-slate-900">{match.summary}</p>
              {match.picks.length > 0 ? (
                <ol className="space-y-3">
                  {match.picks.map(({ person, reason }, i) => (
                    <li key={person.id} className="rounded-xl border border-slate-200 p-3 flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-bold text-slate-900">{i + 1}. {person.name}</p>
                        <p className="text-xs text-slate-900">
                          {person.mainSkill} • {person.rating > 0 ? `${person.rating.toFixed(1)} of 5` : 'Not rated yet'} • {person.verified ? 'Checked' : 'Not checked yet'}
                        </p>
                        <p className="text-xs text-slate-900 mt-1">{reason}</p>
                      </div>
                      <button type="button" onClick={() => void assign(person)} disabled={!!savingId} className={smallPrimary}>
                        {savingId === person.id ? 'Assigning...' : 'Assign'}
                      </button>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="text-amber-800 bg-amber-50 border border-amber-100 rounded-xl px-4 py-2.5">Nobody fits well. Ask interviewers with this skill to add free times, or move the interview.</p>
              )}
              <p className="text-xs text-slate-900">Names and contact details are not sent. Check before you assign.</p>
            </div>
          )}
          {saveError && <p role="alert" className={alertBox}>{saveError}</p>}
        </div>
      )}
    </SidePanel>
  );
}

// ---- 3. Where we are short (Interviewer Schedules) ----

interface Gaps {
  summary: string;
  gaps: { skill: string; when: string; advice: string }[];
  tip: string;
}

const GAPS_FALLBACK = 'Could not compare free times right now. Please try again.';
const GAP_DAYS = 14;

const partOfWeek = (date: Date, minute: number | null) => {
  const weekend = date.getDay() === 0 || date.getDay() === 6;
  const part = minute === null ? 'any time' : minute < 12 * 60 ? 'mornings' : minute < 17 * 60 ? 'afternoons' : 'evenings';
  return `${weekend ? 'Weekend' : 'Weekday'} ${part}`;
};

async function coverageRows() {
  if (!supabase) throw new Error(LOAD_FAILED);
  const now = new Date();
  const end = new Date(now.getTime() + GAP_DAYS * DAY_MS);
  const [people, waiting, free] = await Promise.all([
    interviewerSkills(),
    supabase.from('interviews').select('scheduled_at, skills, skill:skills(name)').eq('status', 'scheduled').is('interviewer_id', null)
      .gte('scheduled_at', now.toISOString()).lt('scheduled_at', end.toISOString()),
    supabase.from('interviewer_availability').select('interviewer_id, account_id, available_date, time_slot')
      .gte('available_date', now.toISOString().slice(0, 10)).lte('available_date', end.toISOString().slice(0, 10)),
  ]);
  if (waiting.error || free.error) throw new Error(LOAD_FAILED);
  const names = new Map<string, string>();
  const rows = new Map<string, { skill: string; when: string; waiting: number; freeTimes: number }>();
  const bump = (skill: string, when: string, key: 'waiting' | 'freeTimes') => {
    const k = lower(skill);
    if (!names.has(k)) names.set(k, skill.trim());
    const id = `${k}|${when}`;
    const row = rows.get(id) ?? { skill: names.get(k)!, when, waiting: 0, freeTimes: 0 };
    row[key] += 1;
    rows.set(id, row);
  };
  for (const w of (waiting.data ?? []) as any[]) {
    const at = new Date(w.scheduled_at);
    const skills = [...new Set([unwrapRel<any>(w.skill)?.name, ...((w.skills ?? []) as string[])].filter(Boolean).map(String))];
    for (const s of skills.length ? skills : ['General']) bump(s, partOfWeek(at, at.getHours() * 60 + at.getMinutes()), 'waiting');
  }
  const byId = new Map(people.map((p) => [p.id, p]));
  const byAccount = new Map(people.filter((p) => p.accountId).map((p) => [p.accountId, p]));
  for (const f of (free.data ?? []) as any[]) {
    const p = byId.get(f.interviewer_id) ?? byAccount.get(f.account_id);
    if (!p) continue;
    const when = partOfWeek(new Date(`${f.available_date}T12:00:00`), slotStart(String(f.time_slot ?? '')));
    for (const s of p.skills) bump(s, when, 'freeTimes');
  }
  const countFor = (skill: string) => people.filter((p) => p.skills.some((s) => lower(s) === lower(skill))).length;
  const list = [...rows.values()]
    .filter((r) => r.waiting > 0)
    .sort((a, b) => b.waiting - b.freeTimes - (a.waiting - a.freeTimes))
    .slice(0, 40)
    .map((r) => ({ skill: r.skill.slice(0, 60), when: r.when, waiting: r.waiting, freeTimes: r.freeTimes, interviewers: countFor(r.skill) }));
  return { list, totalWaiting: (waiting.data ?? []).length };
}

/** Interviewer Schedules: which skills and times have too few interviewers in the next 2 weeks. */
export function CoverageGapsCard() {
  const [result, setResult] = useState<(Gaps & { rows: { skill: string; when: string; waiting: number; freeTimes: number }[] }) | null>(null);
  const [nothing, setNothing] = useState(false);
  const ai = useAI(GAPS_FALLBACK);

  const run = () =>
    ai.run(async () => {
      setNothing(false);
      setResult(null);
      const { list } = await coverageRows();
      if (list.length === 0) {
        setNothing(true);
        return;
      }
      const { coverageGaps } = await callAI({ coverageGaps: { days: GAP_DAYS, rows: list } }, GAPS_FALLBACK);
      setResult({ ...(coverageGaps as Gaps), rows: list });
    });

  const numbers = (g: { skill: string; when: string }) => result?.rows.find((r) => lower(r.skill) === lower(g.skill) && r.when === g.when);

  return (
    <section aria-labelledby="gaps-title" className={card}>
      <CardHead id="gaps-title" icon={CalendarSearch} title="Where we are short" note={`Interviews with no interviewer in the next ${GAP_DAYS} days, next to the free times interviewers gave.`}>
        <AIChip loading={ai.loading} busyText="Comparing..." label={result ? 'Check Again' : 'Where We Are Short'} onClick={() => void run()} />
      </CardHead>
      {ai.error && <p role="alert" className={alertBox}>{ai.error}</p>}
      {nothing && !ai.loading && (
        <p className="text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-100 rounded-xl px-4 py-2.5">Every interview in the next {GAP_DAYS} days has an interviewer.</p>
      )}
      {result && !ai.loading && !ai.error && (
        <div className="space-y-3 pt-3 border-t border-slate-100 text-sm">
          <p className="text-slate-900">{result.summary}</p>
          {result.gaps.length > 0 ? (
            <ul className="grid gap-3 md:grid-cols-2">
              {result.gaps.map((g) => {
                const n = numbers(g);
                return (
                  <li key={`${g.skill}|${g.when}`} className="rounded-xl border border-amber-100 bg-amber-50/50 p-3">
                    <p className="font-bold text-slate-900">{g.skill} • {g.when}</p>
                    {n && <p className="text-xs text-slate-900">{n.waiting} waiting, {n.freeTimes} free {n.freeTimes === 1 ? 'time' : 'times'}</p>}
                    <p className="text-xs text-slate-900 mt-1">{g.advice}</p>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="text-slate-900">No skill is clearly short.</p>
          )}
          <p className="text-xs text-slate-900"><strong>Tip:</strong> {result.tip}</p>
        </div>
      )}
    </section>
  );
}

// ---- 4. Check score and comments (Edit Rating) ----

interface Flagged {
  id: string;
  label: string;
  skill: string;
  overall: number;
  problem: string;
}

const SCAN_FALLBACK = 'Could not check the ratings right now. Please try again.';
const SCAN_COUNT = 30;

/** Edit Rating: finds recent ratings whose scores and comments do not agree. */
export function RatingScanCard({ onOpen }: { onOpen: (id: string) => void }) {
  const [result, setResult] = useState<{ summary: string; flagged: Flagged[]; checked: number } | null>(null);
  const ai = useAI(SCAN_FALLBACK);

  const run = () =>
    ai.run(async () => {
      setResult(null);
      if (!supabase) throw new Error(SCAN_FALLBACK);
      const { data, error } = await supabase
        .from('interviews')
        .select('id, rating, scores, feedback, did_well, work_on, is_genuine, recommend_next_round, skill:skills(name), candidate:candidates(full_name)')
        .not('rating', 'is', null)
        .order('rated_at', { ascending: false, nullsFirst: false })
        .limit(SCAN_COUNT);
      if (error) throw new Error(LOAD_FAILED);
      const rows = (data ?? []) as any[];
      if (rows.length === 0) {
        setResult({ summary: 'There are no ratings to check yet.', flagged: [], checked: 0 });
        return;
      }
      const keys = rows.map((_, i) => `r${i + 1}`);
      const ratings = rows.map((r, i) => {
        const name = unwrapRel<any>(r.candidate)?.full_name ?? '';
        const scores = (Array.isArray(r.scores) ? r.scores : [])
          .filter((s: any) => s && typeof s.score === 'number' && String(s.skill ?? '').trim())
          .slice(0, 12);
        const comments = [r.feedback, r.did_well && `Did well: ${r.did_well}`, r.work_on && `Work on: ${r.work_on}`, ...scores.map((s: any) => s.comment && `${s.skill}: ${s.comment}`)]
          .filter(Boolean)
          .join(' | ');
        return {
          id: keys[i],
          skill: String(unwrapRel<any>(r.skill)?.name ?? 'General').slice(0, 60),
          overall: Math.max(0, Math.min(5, Number(r.rating))),
          scores: scores.map((s: any) => ({ skill: String(s.skill).slice(0, 60), score: Math.max(0, Math.min(5, s.score)) })),
          comments: clip(noContacts(withoutName(comments, name)), 700),
          recommend: Boolean(r.recommend_next_round),
          genuine: r.is_genuine !== false,
        };
      });
      const { ratingScan } = await callAI({ ratingScan: { ratings } }, SCAN_FALLBACK);
      const scan = ratingScan as { summary: string; flagged: { id: string; problem: string }[] };
      setResult({
        summary: scan.summary,
        checked: rows.length,
        flagged: scan.flagged
          .map((f) => ({ ...f, i: keys.indexOf(f.id) }))
          .filter((f) => f.i >= 0)
          .map(({ i, problem }) => ({ id: rows[i].id, label: `INT-${String(rows[i].id).slice(0, 6).toUpperCase()}`, skill: ratings[i].skill, overall: ratings[i].overall, problem })),
      });
    });

  return (
    <section aria-labelledby="scan-title" className={card}>
      <CardHead id="scan-title" icon={Scale} title="Check score and comments" note={`Looks at the last ${SCAN_COUNT} ratings for scores that do not match what was written.`}>
        <AIChip loading={ai.loading} busyText="Checking..." label={result ? 'Check Again' : 'Check Score and Comments'} onClick={() => void run()} />
      </CardHead>
      {ai.error && <p role="alert" className={alertBox}>{ai.error}</p>}
      {result && !ai.loading && !ai.error && (
        <div className="space-y-3 pt-3 border-t border-slate-100 text-sm">
          <p className="text-slate-900">{result.summary}</p>
          {result.flagged.length > 0 ? (
            <ul className="divide-y divide-slate-100 border-y border-slate-100">
              {result.flagged.map((f) => (
                <li key={f.id} className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-bold text-slate-900">{f.label} • {f.skill} • {f.overall} of 5</p>
                    <p className="text-xs text-slate-900">{f.problem}</p>
                  </div>
                  <button type="button" onClick={() => onOpen(f.id)} className={smallPlain}>Open Rating</button>
                </li>
              ))}
            </ul>
          ) : (
            result.checked > 0 && <p className="text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-100 rounded-xl px-4 py-2.5">All {result.checked} ratings look fine.</p>
          )}
          <p className="text-xs text-slate-900">Candidate names and contact details are taken out first. Suggestions can be wrong.</p>
        </div>
      )}
    </section>
  );
}

// ---- 5. Draft a reply to a client complaint (Client Escalation) ----

export type ComplaintFix = 'redo' | 'refund' | 'new_interviewer' | 'explain';
export const FIX_LABEL: Record<ComplaintFix, string> = {
  redo: 'Redo the interview',
  refund: 'Give a refund',
  new_interviewer: 'Use a different interviewer',
  explain: 'Explain what happened',
};

export interface ComplaintReply {
  severitySuggestion: string;
  rootCause: string;
  fix: ComplaintFix;
  clientReplyDraft: string;
  nextSteps: string[];
}

/** Gathers the interview, earlier complaints and latest updates, then drafts the reply. */
export async function draftComplaintReply(
  complaint: { id: string; title: string; description: string; severity: string; status: string; companyId: string; interviewId?: string },
  fallback: string
): Promise<ComplaintReply> {
  if (!supabase) throw new Error(fallback);
  const [interview, earlier, history] = await Promise.all([
    complaint.interviewId
      ? supabase
          .from('interviews')
          .select('status, scheduled_at, rating, feedback, skill:skills(name), interviewer:interviewers(rating_avg, total_interviews), candidate:candidates(full_name)')
          .eq('id', complaint.interviewId)
          .maybeSingle()
      : Promise.resolve({ data: null }),
    complaint.companyId
      ? supabase.from('client_escalations').select('id', { count: 'exact', head: true }).eq('company_id', complaint.companyId).neq('id', complaint.id)
      : Promise.resolve({ count: 0 }),
    fetchAuditHistory('escalation', complaint.id),
  ]);
  const i = (interview as any).data;
  const name: string = unwrapRel<any>(i?.candidate)?.full_name ?? '';
  const clean = (s: string) => noContacts(name ? withoutName(s, name) : s);
  const person = unwrapRel<any>(i?.interviewer);
  const { escalationReply } = await callAI(
    {
      escalationReply: {
        title: clip(clean(complaint.title), 300),
        description: clip(clean(complaint.description), 1500),
        severity: complaint.severity.slice(0, 20),
        status: complaint.status.slice(0, 20),
        interview: i
          ? {
              status: i.status,
              day: i.scheduled_at ? dayText(new Date(i.scheduled_at)) : '',
              skill: unwrapRel<any>(i.skill)?.name ?? '',
              rating: i.rating ?? null,
              hasFeedback: Boolean(i.feedback && String(i.feedback).trim()),
              interviewerRating: person ? Number(person.rating_avg ?? 0) : null,
              interviewerDone: person ? Number(person.total_interviews ?? 0) : null,
            }
          : undefined,
        earlierComplaints: (earlier as any).count ?? 0,
        updates: history.slice(0, 3).map((h) => clip(clean(h.notes ?? ''), 300)).filter((s) => s.trim()),
      },
    },
    fallback
  );
  return escalationReply as ComplaintReply;
}

// ---- 6. Plan my follow-ups (Today's Follow-ups) ----

export interface FollowUpToPlan {
  id: string;
  kind: string;
  label: string;
  title: string;
  notes: string;
  personName: string;
  dueDate: string;
}

interface PlanStep {
  item: FollowUpToPlan;
  why: string;
  message: string;
}

const PLAN_FALLBACK = 'Could not plan the follow-ups right now. Please try again.';

/** Today's Follow-ups: all follow-ups due today or late, in order, each with a message to send. */
export function FollowupPlanCard({ items }: { items: FollowUpToPlan[] }) {
  const [plan, setPlan] = useState<{ summary: string; steps: PlanStep[] } | null>(null);
  const ai = useAI(PLAN_FALLBACK);
  const today = new Date().toISOString().slice(0, 10);
  const due = items.filter((i) => i.dueDate && i.dueDate <= today).slice(0, 25);

  const run = () =>
    ai.run(async () => {
      const keys = due.map((_, n) => `f${n + 1}`);
      const clean = (s: string, item: FollowUpToPlan) => noContacts(item.personName ? withoutName(s, item.personName) : s);
      const { followupPlan } = await callAI(
        {
          followupPlan: {
            items: due.map((item, n) => ({
              id: keys[n],
              kind: item.kind.slice(0, 20),
              title: clip(clean(item.title, item), 300) || 'Follow-up',
              notes: clip(clean(item.notes, item), 400),
              daysLate: Math.max(-60, Math.min(3650, Math.round((Date.parse(today) - Date.parse(item.dueDate)) / DAY_MS))),
            })),
          },
        },
        PLAN_FALLBACK
      );
      const p = followupPlan as { summary: string; order: { id: string; why: string; message: string }[] };
      setPlan({ summary: p.summary, steps: p.order.map((o) => ({ item: due[keys.indexOf(o.id)], why: o.why, message: o.message })).filter((s) => s.item) });
    });

  return (
    <section aria-labelledby="plan-title" className={card}>
      <CardHead
        id="plan-title"
        icon={ClipboardList}
        title="Plan my follow-ups"
        note={due.length === 0 ? 'No follow-ups are due today.' : `${due.length} ${due.length === 1 ? 'follow-up is' : 'follow-ups are'} due today or late.`}
      >
        {due.length > 0 && <AIChip loading={ai.loading} busyText="Planning..." label={plan ? 'Plan Again' : 'Plan My Follow-Ups'} onClick={() => void run()} />}
      </CardHead>
      {ai.error && <p role="alert" className={alertBox}>{ai.error}</p>}
      {plan && !ai.loading && !ai.error && (
        <div className="space-y-3 pt-3 border-t border-slate-100 text-sm">
          <p className="text-slate-900">{plan.summary}</p>
          <ol className="space-y-3">
            {plan.steps.map((s, n) => (
              <li key={s.item.id} className="rounded-xl border border-slate-200 p-3 space-y-1.5">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-bold text-slate-900">{n + 1}. {s.item.label}</p>
                    <p className="text-xs text-slate-900">{s.why}</p>
                  </div>
                  <CopyButton text={s.message} label="Copy Message" />
                </div>
                <p className="text-xs text-slate-900 bg-slate-50 rounded-lg px-3 py-2">{s.message}</p>
              </li>
            ))}
          </ol>
          <p className="text-xs text-slate-900">Names and contact details are not sent. Add the name before you send a message.</p>
        </div>
      )}
    </section>
  );
}

// ---- 7. Write an announcement (Notifications) ----

const GROUPS: { label: string; roles: string[] }[] = [
  { label: 'Candidates', roles: ['Candidate'] },
  { label: 'Interviewers', roles: ['Interviewer'] },
  { label: 'Client companies', roles: ['Antern Client'] },
  { label: 'Agencies', roles: ['Vendor', 'Vendor Recruiter'] },
  { label: 'Our team', roles: ['Account Manager', 'Antern Recruiter'] },
];
const ANNOUNCE_FALLBACK = 'Could not write the announcement right now. Please try again.';
const SETUP = 'Announcements are not set up yet. Run supabase/superadmin_ai.sql in the Supabase SQL Editor.';

/** Notifications: write a short announcement and send it to the bell of one or more groups. */
export function AnnouncementCard({ onSent }: { onSent: () => void }) {
  const [groups, setGroups] = useState<string[]>([]);
  const [point, setPoint] = useState('');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState('');
  const [error, setError] = useState('');
  const ai = useAI(ANNOUNCE_FALLBACK);
  const roles = GROUPS.filter((g) => groups.includes(g.label)).flatMap((g) => g.roles);

  const write = () =>
    ai.run(async () => {
      setSent('');
      const { announcement } = await callAI({ announcement: { point: point.trim().slice(0, 300), audience: groups } }, ANNOUNCE_FALLBACK);
      setMessage(String((announcement as { message: string }).message).slice(0, 600));
    });

  const send = async () => {
    setError('');
    if (!supabase) return;
    setSending(true);
    const { error: e } = await supabase.from('activity_logs').insert({ action_type: 'announcement', description: message.trim(), audience: roles });
    setSending(false);
    if (e) {
      setError(e.code === '23514' || e.code === 'PGRST204' || e.code === '42703' ? SETUP : 'The announcement was not sent. Check your connection and try again.');
      return;
    }
    setSent(`Sent to ${groups.join(', ').toLowerCase()}.`);
    setMessage('');
    setPoint('');
    onSent();
  };

  return (
    <section aria-labelledby="announce-title" className={card}>
      <CardHead id="announce-title" icon={Megaphone} title="Write an announcement" note="It shows in the bell of everyone in the groups you choose." />
      <fieldset className="space-y-2">
        <legend className="text-xs font-bold text-slate-900">Who should see it?</legend>
        <div className="flex flex-wrap gap-2">
          {GROUPS.map((g) => {
            const on = groups.includes(g.label);
            return (
              <label key={g.label} className={cn('min-h-7 py-1 px-3 text-xs inline-flex items-center gap-2 rounded-xl border font-bold cursor-pointer', on ? 'bg-blue-50 border-blue-200 text-brand-strong' : 'bg-white border-slate-200 text-slate-900')}>
                <input
                  type="checkbox"
                  checked={on}
                  onChange={() => setGroups(on ? groups.filter((x) => x !== g.label) : [...groups, g.label])}
                  className="accent-brand"
                />
                {g.label}
              </label>
            );
          })}
        </div>
      </fieldset>
      <div className="space-y-2">
        <label htmlFor="announce-point" className="text-xs font-bold text-slate-900">What do you want to say?</label>
        <textarea
          id="announce-point"
          rows={2}
          maxLength={300}
          value={point}
          onChange={(e) => setPoint(e.target.value)}
          placeholder="A few words, for example: new rule from January, interviews can be moved up to 12 hours before"
          className={cn(field, 'resize-none')}
        />
        <div className="flex flex-wrap items-center gap-2">
          <AIChip loading={ai.loading} busyText="Writing..." label={message ? 'Write Again' : 'Write for Me'} onClick={() => void write()} disabled={!point.trim() || groups.length === 0} />
          {(!point.trim() || groups.length === 0) && <span className="text-xs text-slate-900">Choose who should see it and write the point first.</span>}
        </div>
      </div>
      {ai.error && <p role="alert" className={alertBox}>{ai.error}</p>}
      <div className="space-y-2">
        <label htmlFor="announce-message" className="text-xs font-bold text-slate-900">Announcement</label>
        <textarea
          id="announce-message"
          rows={4}
          maxLength={600}
          value={message}
          onChange={(e) => {
            setMessage(e.target.value);
            setSent('');
          }}
          placeholder="Write it yourself, or use Write for Me."
          className={cn(field, 'resize-none')}
        />
        <p className="text-xs text-slate-900">Read it before sending. You can change any word.</p>
      </div>
      {error && <p role="alert" className={alertBox}>{error}</p>}
      {sent && <p role="status" className="text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-100 rounded-xl px-4 py-2.5">{sent}</p>}
      <button type="button" onClick={() => void send()} disabled={sending || !message.trim() || roles.length === 0} className={primaryButton}>
        <Megaphone className="w-4 h-4" aria-hidden="true" />
        {sending ? 'Sending...' : 'Send Announcement'}
      </button>
    </section>
  );
}

// ---- 8. Weekly report (Dashboard) ----

interface Report {
  headline: string;
  wentUp: string[];
  wentDown: string[];
  actions: string[];
}

const REPORT_FALLBACK = 'Could not write the weekly report right now. Please try again.';
const NUMBER_LABELS: Record<string, string> = {
  interviewsDone: 'Interviews done',
  interviewsBooked: 'Interviews booked',
  missedOrCancelled: 'Missed or cancelled',
  averageRating: 'Average rating',
  newCandidates: 'New candidates',
  newInterviewers: 'New interviewers',
  newJobs: 'New jobs',
  applications: 'Job applications',
  complaints: 'Client complaints',
};

async function weekNumbers(from: Date, to: Date) {
  if (!supabase) throw new Error(LOAD_FAILED);
  const a = from.toISOString();
  const b = to.toISOString();
  const count = async (q: PromiseLike<{ count: number | null; error: unknown }>) => {
    const { count: n, error } = await q;
    if (error) throw new Error(LOAD_FAILED);
    return n ?? 0;
  };
  const head = { count: 'exact' as const, head: true };
  const [done, booked, missed, rated, candidates, interviewers, jobs, applications, complaints] = await Promise.all([
    count(supabase.from('interviews').select('id', head).eq('status', 'completed').gte('scheduled_at', a).lt('scheduled_at', b)),
    count(supabase.from('interviews').select('id', head).gte('created_at', a).lt('created_at', b)),
    count(supabase.from('interviews').select('id', head).in('status', ['cancelled', 'no_show']).gte('scheduled_at', a).lt('scheduled_at', b)),
    supabase.from('interviews').select('rating').not('rating', 'is', null).gte('rated_at', a).lt('rated_at', b).limit(1000),
    count(supabase.from('candidates').select('id', head).gte('created_at', a).lt('created_at', b)),
    count(supabase.from('interviewers').select('id', head).gte('created_at', a).lt('created_at', b)),
    count(supabase.from('jobs').select('id', head).gte('created_at', a).lt('created_at', b)),
    count(supabase.from('applications').select('id', head).gte('created_at', a).lt('created_at', b)),
    count(supabase.from('client_escalations').select('id', head).gte('created_at', a).lt('created_at', b)),
  ]);
  const scores = ((rated.data ?? []) as { rating: number }[]).map((r) => Number(r.rating)).filter((n) => n > 0);
  return {
    interviewsDone: done,
    interviewsBooked: booked,
    missedOrCancelled: missed,
    averageRating: scores.length ? Math.round((scores.reduce((x, y) => x + y, 0) / scores.length) * 10) / 10 : null,
    newCandidates: candidates,
    newInterviewers: interviewers,
    newJobs: jobs,
    applications,
    complaints,
  };
}

async function nowNumbers() {
  if (!supabase) throw new Error(LOAD_FAILED);
  const [waiting, open, unchecked] = await Promise.all([
    supabase.from('interviews').select('id', { count: 'exact', head: true }).eq('status', 'scheduled').is('interviewer_id', null).gte('scheduled_at', new Date().toISOString()),
    supabase.from('client_escalations').select('id', { count: 'exact', head: true }).neq('status', 'resolved'),
    supabase.from('interviewers').select('id', { count: 'exact', head: true }).eq('is_verified', false),
  ]);
  return { interviewsWithNoInterviewer: waiting.count ?? 0, openComplaints: open.count ?? 0, interviewersNotChecked: unchecked.count ?? 0 };
}

const escapeHtml = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** Dashboard: this week next to last week, in plain words, ready to copy or print. */
export function WeeklyReportCard() {
  const [report, setReport] = useState<(Report & { thisWeek: Record<string, number | null>; lastWeek: Record<string, number | null> }) | null>(null);
  const ai = useAI(REPORT_FALLBACK);

  const run = () =>
    ai.run(async () => {
      const now = new Date();
      const weekAgo = new Date(now.getTime() - 7 * DAY_MS);
      const [thisWeek, lastWeek, current] = await Promise.all([
        weekNumbers(weekAgo, now),
        weekNumbers(new Date(now.getTime() - 14 * DAY_MS), weekAgo),
        nowNumbers(),
      ]);
      const { weeklyReport } = await callAI({ weeklyReport: { thisWeek, lastWeek, now: current } }, REPORT_FALLBACK);
      setReport({ ...(weeklyReport as Report), thisWeek, lastWeek });
    });

  const asText = (r: Report) =>
    [
      'Weekly report',
      r.headline,
      r.wentUp.length ? `Went up:\n${r.wentUp.map((x) => `- ${x}`).join('\n')}` : '',
      r.wentDown.length ? `Went down:\n${r.wentDown.map((x) => `- ${x}`).join('\n')}` : '',
      `To do this week:\n${r.actions.map((x) => `- ${x}`).join('\n')}`,
    ].filter(Boolean).join('\n\n');

  const print = (r: Report) => {
    const w = window.open('', '_blank', 'width=720,height=800');
    if (!w) return;
    const list = (title: string, items: string[]) => (items.length ? `<h2>${title}</h2><ul>${items.map((x) => `<li>${escapeHtml(x)}</li>`).join('')}</ul>` : '');
    w.document.write(
      `<!doctype html><title>Weekly report</title><body style="font-family:system-ui,sans-serif;color:#262626;max-width:640px;margin:32px auto;line-height:1.5">` +
        `<h1>Weekly report</h1><p>${escapeHtml(new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' }))}</p>` +
        `<p><strong>${escapeHtml(r.headline)}</strong></p>${list('Went up', r.wentUp)}${list('Went down', r.wentDown)}${list('To do this week', r.actions)}</body>`
    );
    w.document.close();
    w.focus();
    w.print();
  };

  return (
    <section aria-labelledby="report-title" className={card}>
      <CardHead id="report-title" icon={FileBarChart} title="Weekly report" note="The last 7 days next to the 7 days before, in plain words for the owners.">
        <AIChip loading={ai.loading} busyText="Writing..." label={report ? 'Write Again' : 'Weekly Report'} onClick={() => void run()} />
      </CardHead>
      {ai.error && <p role="alert" className={alertBox}>{ai.error}</p>}
      {report && !ai.loading && !ai.error && (
        <div className="space-y-4 pt-3 border-t border-slate-100 text-sm">
          <p className="font-semibold text-slate-900">{report.headline}</p>
          <dl className="grid gap-4 md:grid-cols-3">
            <PointList title="Went up" className="text-emerald-700" points={report.wentUp} empty="Nothing went up." />
            <PointList title="Went down" className="text-rose-600" points={report.wentDown} empty="Nothing went down." />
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
                {Object.keys(NUMBER_LABELS).map((k) => (
                  <tr key={k} className="border-b border-slate-50">
                    <td className="py-1.5 pr-4">{NUMBER_LABELS[k]}</td>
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
          <p className="text-xs text-slate-900">Only counts are sent, never names. Check important numbers on their pages.</p>
        </div>
      )}
    </section>
  );
}
