import { useSearchParams } from "react-router-dom";
import { Filter, X } from "lucide-react";
import { toLocalDateString } from "../../lib/supabase";

/**
 * A dashboard number or "Needs You Today" item opens a list with ?show=<view>, and ?from= / ?to= when the
 * number was for a date range. The list then shows only those rows, under a bar that says so.
 */
export type CandidateView =
  | "today"
  | "no-interviewer"
  | "waiting"
  | "feedback-due"
  | "upcoming"
  | "booked"
  | "rated"
  | "added"
  | "rejected"
  | "selected"
  | "undecided";

export type JobView = "no-candidates" | "closing-soon" | "complaints" | "open";

export type ListView = "no-interviewer" | "open" | "due" | "today" | "booked" | "rated" | "late" | "added" | "rejected" | "self";

export const CANDIDATE_VIEWS = ["today", "no-interviewer", "waiting", "feedback-due", "upcoming", "booked", "rated", "added", "rejected", "selected", "undecided"] as const satisfies readonly CandidateView[];
export const JOB_VIEWS = ["no-candidates", "closing-soon", "complaints", "open"] as const satisfies readonly JobView[];

const CANDIDATE_LABEL: Record<CandidateView, string> = {
  today: "Interviews today",
  "no-interviewer": "Upcoming interviews with no interviewer",
  waiting: "Rated and waiting for a decision",
  "feedback-due": "Interview done, feedback not in yet",
  upcoming: "Upcoming interviews",
  booked: "Interviews booked",
  rated: "Interviews rated",
  added: "Candidates added",
  rejected: "Rejected candidates",
  selected: "Selected candidates",
  undecided: "Waiting for a decision",
};

const JOB_LABEL: Record<JobView, string> = {
  "no-candidates": "Open jobs with no candidates yet",
  "closing-soon": "Jobs closing within 7 days",
  complaints: "Jobs with an open complaint",
  open: "Open jobs",
};

const LIST_LABEL: Record<ListView, string> = {
  "no-interviewer": "Upcoming interviews with no interviewer",
  open: "Still open",
  due: "Finished interviews with no rating yet",
  today: "Interviews today",
  booked: "Interviews booked",
  rated: "Interviews rated",
  late: "Due today or late",
  added: "Candidates added",
  rejected: "Rejected candidates",
  self: "Signed up themselves",
};

/** The local date (YYYY-MM-DD) of a time, as the dashboards count days. */
export { dayOf, inRange };

/** One interview, as the lists need it. */
export interface InterviewFact {
  at: string;
  status: string;
  interviewerId?: string | null;
  rating: number | null;
}

/** A candidate, as the views need it. rawStatus is the database value: active, in_process, hired, rejected... */
export interface CandidateFact {
  rawStatus: string;
  createdDate: string;
  interviews: InterviewFact[];
}

const DAY = 86_400_000;
const dayOf = (iso: string) => (iso ? toLocalDateString(new Date(iso)) : "");
const inRange = (day: string, from: string, to: string) => !!day && (!from || day >= from) && (!to || day <= to);
const UNDECIDED = new Set(["active", "in_process"]);

/** The same rules the dashboards count with. */
export function candidateMatches(view: CandidateView, c: CandidateFact, from = "", to = ""): boolean {
  const now = Date.now();
  const today = toLocalDateString(new Date());
  const live = c.interviews.filter((i) => i.status !== "cancelled");
  switch (view) {
    case "today":
      return live.some((i) => dayOf(i.at) === today);
    case "no-interviewer":
      return c.interviews.some((i) => i.status === "scheduled" && !i.interviewerId && !!i.at && Date.parse(i.at) > now);
    case "waiting":
      return UNDECIDED.has(c.rawStatus) && c.interviews.some((i) => i.status === "completed" && i.rating !== null);
    case "feedback-due":
      return c.interviews.some((i) => i.status === "completed" && i.rating === null);
    case "upcoming":
      return c.interviews.some((i) => i.status === "scheduled" && !!i.at && Date.parse(i.at) > now);
    case "booked":
      return live.some((i) => inRange(dayOf(i.at), from, to));
    case "rated":
      return c.interviews.some((i) => i.rating !== null && inRange(dayOf(i.at), from, to));
    case "added":
      return inRange(c.createdDate, from, to);
    case "rejected":
      return c.rawStatus === "rejected" && (!from && !to ? true : inRange(c.createdDate, from, to));
    case "selected":
      return (c.rawStatus === "hired" || c.rawStatus === "selected") && (!from && !to ? true : inRange(c.createdDate, from, to));
    case "undecided":
      return UNDECIDED.has(c.rawStatus);
  }
}

/** True when a job's end date is between yesterday and 7 days from now. */
export const closesWithinWeek = (endsOn?: string | null) =>
  !!endsOn && Date.parse(endsOn) >= Date.now() - DAY && Date.parse(endsOn) <= Date.now() + 7 * DAY;

/** How many jobs have a complaint that is not solved yet, matched the way the job list matches them. */
export function jobsWithOpenComplaint(
  jobs: { id: string; job_code?: string | null }[],
  complaints: { status?: string | null; job_id?: string | null; job_code?: string | null; title?: string | null }[]
) {
  const open = complaints.filter((c) => String(c.status || "").toLowerCase() !== "resolved");
  return jobs.filter((j) =>
    open.some((c) => (c.job_id && c.job_id === j.id) || (j.job_code && (c.job_code === j.job_code || (c.title || "").includes(j.job_code))))
  ).length;
}

/** Reads ?show=, ?from= and ?to=. Only the views a page knows are kept. */
export function useQuickView<T extends string>(known: readonly T[]) {
  const [params, setParams] = useSearchParams();
  const raw = params.get("show") ?? "";
  const show = (known as readonly string[]).includes(raw) ? (raw as T) : null;
  const date = (k: string) => {
    const v = params.get(k) ?? "";
    return /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : "";
  };
  const clear = () => {
    const next = new URLSearchParams(params);
    ["show", "from", "to", "mine"].forEach((k) => next.delete(k));
    setParams(next, { replace: true });
  };
  return { show, from: date("from"), to: date("to"), mine: params.get("mine") === "1", clear };
}

/** A link that opens a list already showing one view. */
export function viewLink(path: string, show: string, range?: { from?: string; to?: string; mine?: boolean }) {
  const q = new URLSearchParams({ show });
  if (range?.from) q.set("from", range.from);
  if (range?.to) q.set("to", range.to);
  if (range?.mine) q.set("mine", "1");
  return `${path}?${q.toString()}`;
}

const pretty = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

/** The bar above a list that opened from a dashboard: what it shows, how many, and a way back to everything. */
export function QuickViewBar({
  kind,
  show,
  from,
  to,
  count,
  onClear,
}: {
  kind: "candidate" | "job" | "list";
  show: string | null;
  from?: string;
  to?: string;
  count: number;
  onClear: () => void;
}) {
  if (!show) return null;
  const label =
    kind === "candidate" ? CANDIDATE_LABEL[show as CandidateView] : kind === "job" ? JOB_LABEL[show as JobView] : LIST_LABEL[show as ListView];
  if (!label) return null;
  const dates = from && to ? (from === to ? ` on ${pretty(from)}` : ` from ${pretty(from)} to ${pretty(to)}`) : from ? ` from ${pretty(from)}` : to ? ` up to ${pretty(to)}` : "";
  return (
    <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-brand/30 bg-blue-50/70 px-4 py-3">
      <p className="flex items-center gap-2 text-sm text-slate-900 min-w-0">
        <Filter className="w-4 h-4 shrink-0 text-brand-strong" aria-hidden="true" />
        <span>
          Showing only: <strong>{label}</strong>
          {dates}
        </span>
        <span className="px-2 py-0.5 rounded-full bg-white border border-brand/20 text-xs font-bold text-brand-strong">{count}</span>
      </p>
      <button
        type="button"
        onClick={onClear}
        className="min-h-7 py-1 px-3 text-xs inline-flex items-center gap-1.5 rounded-xl font-bold bg-white border border-slate-200 text-slate-900 hover:bg-slate-50 transition-colors"
      >
        <X className="w-3.5 h-3.5" aria-hidden="true" />
        Show All
      </button>
    </div>
  );
}
