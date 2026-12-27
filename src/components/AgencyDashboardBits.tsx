import { type ComponentType } from "react";
import { useNavigate } from "react-router-dom";
import { CheckCircle2, Calendar, ArrowRight } from "lucide-react";
import { toLocalDateString } from "../../lib/supabase";

export interface NeedItem {
  key: string;
  icon: ComponentType<{ className?: string }>;
  count: number;
  /** Words after the number, already singular or plural. */
  text: string;
  button: string;
  to: string;
  /** Used in place of going to `to`, for something on the same page. */
  onClick?: () => void;
  tone: "blue" | "amber" | "emerald" | "rose";
}

const TONES: Record<NeedItem["tone"], { icon: string }> = {
  blue: { icon: "bg-blue-50 text-brand-strong" },
  amber: { icon: "bg-amber-50 text-amber-700" },
  emerald: { icon: "bg-emerald-50 text-emerald-700" },
  rose: { icon: "bg-rose-50 text-rose-700" },
};

/**
 * "Needs You Today": things waiting on this person. Each one is a tile: a big number, a short line,
 * and where it takes you. The whole tile is the button. Items with 0 are left out.
 */
export function NeedsToday({ items, loading, error }: { items: NeedItem[]; loading: boolean; error?: string }) {
  const navigate = useNavigate();
  const shown = items.filter((n) => n.count > 0);
  return (
    <section className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm" aria-labelledby="needs-today">
      <div className="flex items-center gap-2">
        <h2 id="needs-today" className="text-lg font-bold text-slate-900">Needs You Today</h2>
        {!loading && !error && shown.length > 0 && (
          <span className="px-2 py-0.5 rounded-full bg-slate-100 text-xs font-bold text-slate-900">
            {shown.length} {shown.length === 1 ? "thing" : "things"}
          </span>
        )}
      </div>
      {error ? (
        <p role="alert" className="mt-2 text-sm text-rose-600">{error}</p>
      ) : loading ? (
        <p role="status" className="text-sm text-slate-900 mt-2">Checking...</p>
      ) : shown.length === 0 ? (
        <p className="text-sm text-slate-900 mt-2 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600" aria-hidden="true" /> Nothing is waiting for you right now.
        </p>
      ) : (
        <ul className="mt-4 grid gap-3 grid-cols-2 md:grid-cols-[repeat(auto-fit,minmax(10.5rem,1fr))]">
          {shown.map((n) => (
            <li key={n.key} className="flex">
              <button
                type="button"
                onClick={() => (n.onClick ? n.onClick() : navigate(n.to))}
                className={`group relative overflow-hidden w-full text-left flex flex-col gap-2 rounded-xl border border-slate-200 bg-white px-3 py-3 sm:px-4 sm:py-4 transition-all hover:border-brand/40 hover:shadow-md outline-none focus-visible:ring-3 focus-visible:ring-brand/40`}
              >
                <span className="flex items-start justify-between gap-3">
                  <span className="text-2xl sm:text-3xl font-extrabold font-heading leading-none tabular-nums text-slate-900">{n.count}</span>
                  <span className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${TONES[n.tone].icon}`} aria-hidden="true">
                    <n.icon className="w-4 h-4" />
                  </span>
                </span>
                <span className="flex-1 text-sm leading-snug text-slate-900">{n.text}</span>
                <span className="inline-flex items-center gap-1 text-xs font-bold text-brand-strong">
                  {n.button}
                  <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none" aria-hidden="true" />
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

const DAY = 86400000;
type Quick = "today" | "week" | "month" | "30";
const QUICK: { id: Quick; label: string }[] = [
  { id: "today", label: "Today" },
  { id: "week", label: "This Week" },
  { id: "month", label: "This Month" },
  { id: "30", label: "Last 30 Days" },
];

/** Start and end dates for a quick date button. */
export function quickRange(kind: Quick): [string, string] {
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

/** Quick date buttons, two date boxes and Clear Dates. */
export function DateBar({ from, to, onChange, note }: { from: string; to: string; onChange: (from: string, to: string) => void; note?: string }) {
  const active = QUICK.find((q) => {
    const [a, b] = quickRange(q.id);
    return a === from && b === to;
  })?.id;
  return (
    <section className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm flex flex-wrap items-center gap-3" aria-label="Dates">
      <div className="flex flex-wrap gap-2">
        {QUICK.map((q) => (
          <button
            key={q.id}
            type="button"
            aria-pressed={active === q.id}
            onClick={() => onChange(...quickRange(q.id))}
            className={`min-h-9 py-1.5 px-4 text-sm rounded-xl font-bold transition-colors ${active === q.id ? "bg-primary text-white" : "bg-slate-100 text-slate-900 hover:bg-slate-200"}`}
          >
            {q.label}
          </button>
        ))}
      </div>
      <div className="flex items-center bg-white border border-slate-200 rounded-xl px-2 h-9">
        <Calendar className="w-4 h-4 text-slate-900 mx-1" aria-hidden="true" />
        <input type="date" aria-label="From" value={from} onChange={(e) => onChange(e.target.value, to)} className="bg-transparent text-sm font-medium focus:outline-none text-slate-900 min-w-[110px]" />
        <ArrowRight className="w-4 h-4 text-slate-400 mx-1 shrink-0" aria-hidden="true" />
        <input type="date" aria-label="To" value={to} onChange={(e) => onChange(from, e.target.value)} className="bg-transparent text-sm font-medium focus:outline-none text-slate-900 min-w-[110px]" />
      </div>
      {(from || to) && (
        <button type="button" onClick={() => onChange("", "")} className="min-h-9 py-1.5 px-4 text-sm rounded-xl font-bold bg-white border border-slate-200 text-slate-900 hover:bg-slate-50">
          Clear Dates
        </button>
      )}
      <p className="text-sm text-slate-900 ml-auto">{note ?? (from || to ? "Numbers below are for these dates." : "Showing all dates.")}</p>
    </section>
  );
}

/** Plain words for a change against the same number of days before. */
export function changeWords(curr: number, prev: number) {
  if (prev === 0) return curr > 0 ? `${curr} new` : "No change";
  const diff = Math.round(((curr - prev) / prev) * 100);
  return diff === 0 ? "Same as before" : `${diff > 0 ? "Up" : "Down"} ${Math.abs(diff)}% on the days before`;
}

/** A number card that opens a page. */
export function NumberCard({
  title,
  value,
  note,
  icon: Icon,
  color,
  bg,
  loading,
  onOpen,
}: {
  title: string;
  value: number;
  note: string;
  icon: ComponentType<{ className?: string }>;
  color: string;
  bg: string;
  loading?: boolean;
  onOpen: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={`${title}: ${loading ? "loading" : value}. Open`}
      className="group text-left bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex items-center gap-4 hover:border-primary/40 hover:shadow-md transition-all"
    >
      <span className={`w-11 h-11 rounded-xl ${bg} flex items-center justify-center shrink-0`}>
        <Icon className={`w-5 h-5 ${color}`} />
      </span>
      <span className="flex-1 min-w-0">
        <span className="block text-sm font-bold text-slate-900">{title}</span>
        <span className="block text-2xl font-black text-slate-900 mt-0.5">{loading ? "..." : value.toLocaleString()}</span>
        <span className="block text-xs text-slate-900 mt-0.5">{note}</span>
      </span>
      <ArrowRight className="w-4 h-4 text-slate-400 opacity-0 group-hover:opacity-100 transition-opacity" aria-hidden="true" />
    </button>
  );
}
