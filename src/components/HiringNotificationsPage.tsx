import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Bell, CheckCircle2, AlertTriangle, Clock, Loader2, ArrowRight, RefreshCw, CheckCheck } from "lucide-react";
import { supabase, formatRelativeTime, type ActivityActionType } from "../../lib/supabase";
import { markAllPortalNotificationsRead, markPortalNotificationRead, useReadMarks } from "../lib/portalData";
import { AdminBriefingCard } from "./SuperAdminAIComponents";


type Kind = "interviews" | "ratings" | "candidates" | "complaints" | "other";

type ClientNotificationItem = {
  id: string;
  actionType: ActivityActionType;
  title: string;
  description: string;
  tone: "success" | "alert" | "info";
  time: string;
  createdAt: string;
  kind: Kind;
  isRead: boolean;
};

/** Title, filter chip and page for each kind of update. */
const metaFor = (BASE: string): Record<ActivityActionType, { title: string; tone: ClientNotificationItem["tone"]; kind: Kind; to: string }> => ({
  interview_completed: { title: "Interview Completed", tone: "success", kind: "interviews", to: `${BASE}/all-profiles` },
  interview_rated: { title: "Interview Rated", tone: "success", kind: "ratings", to: `${BASE}/all-profiles` },
  candidate_rejected: { title: "Candidate Status Updated", tone: "alert", kind: "candidates", to: `${BASE}/all-profiles` },
  self_registered: { title: "New Candidate", tone: "info", kind: "candidates", to: `${BASE}/all-profiles` },
  escalation_created: { title: "Complaint Raised", tone: "alert", kind: "complaints", to: `${BASE}/postings` },
  company_added: { title: "Company Added", tone: "info", kind: "other", to: "" },
  announcement: { title: "Announcement", tone: "info", kind: "other", to: "" },
});

const FILTERS: { id: "all" | "unread" | Kind; label: string }[] = [
  { id: "all", label: "All" },
  { id: "unread", label: "Unread" },
  { id: "interviews", label: "Interviews" },
  { id: "ratings", label: "Ratings" },
  { id: "candidates", label: "Candidates" },
  { id: "complaints", label: "Complaints" },
];

/** Today, Yesterday or Earlier. */
function dayGroup(iso: string) {
  const d = new Date(iso);
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  if (d >= start) return "Today";
  start.setDate(start.getDate() - 1);
  if (d >= start) return "Yesterday";
  return "Earlier";
}

const ROLE = {
  client: {
    base: "/dashboard/antern-client",
    scope: "antern_client_notifications",
    subtitle: "A short summary of urgent hiring updates, rated interviews and unread notifications",
  },
  recruiter: {
    base: "/dashboard/antern-recruiter",
    scope: "antern_recruiter_notifications",
    subtitle: "A short summary of candidate progress, rated interviews and urgent follow-ups",
  },
} as const;

/** Notifications for the client and the Antern recruiter. */
export default function HiringNotificationsPage({ role }: { role: keyof typeof ROLE }) {
  const R = ROLE[role];
  const META = metaFor(R.base);
  const [items, setItems] = useState<ClientNotificationItem[]>([]);
  useReadMarks(setItems, { isRead: true });
  const [filter, setFilter] = useState<(typeof FILTERS)[number]["id"]>("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const navigate = useNavigate();

  const loadNotifications = async () => {
    setLoading(true);
    setError("");
    try {
      const { data, error: err } = await supabase
        .from("activity_logs")
        .select("id, action_type, description, created_at, is_read:read_by_me")
        .order("created_at", { ascending: false })
        .limit(50);
      if (err) throw err;
      setItems(
        (data || []).map((row: any) => {
          const meta = META[row.action_type as ActivityActionType] ?? { title: row.action_type, tone: "info" as const, kind: "other" as const, to: "" };
          return {
            id: row.id,
            actionType: row.action_type,
            title: meta.title,
            description: row.description,
            tone: meta.tone,
            time: formatRelativeTime(row.created_at),
            createdAt: row.created_at,
            kind: meta.kind,
            isRead: Boolean(row.is_read),
          };
        })
      );
    } catch {
      setError("Could not load your notifications. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadNotifications();
  }, []);

  const handleMarkRead = async (id: string) => {
    setItems((prev) => prev.map((it) => (it.id === id ? { ...it, isRead: true } : it)));
    await markPortalNotificationRead(id);
  };

  const handleMarkAllRead = async () => {
    setItems((prev) => prev.map((it) => ({ ...it, isRead: true })));
    await markAllPortalNotificationsRead();
  };

  const unreadCount = items.filter((i) => !i.isRead).length;
  const list = items.filter((x) => filter === "all" || (filter === "unread" ? !x.isRead : x.kind === filter));

  const icon = (tone: ClientNotificationItem["tone"]) =>
    tone === "success" ? (
      <CheckCircle2 className="w-5 h-5 text-emerald-600" aria-hidden="true" />
    ) : tone === "alert" ? (
      <AlertTriangle className="w-5 h-5 text-rose-600" aria-hidden="true" />
    ) : (
      <Bell className="w-5 h-5 text-brand-strong" aria-hidden="true" />
    );

  return (
    <div className="w-full space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold font-heading text-foreground">Notifications</h1>
          <p className="text-slate-900 mt-1 text-sm">
            {loading ? "Loading..." : unreadCount === 0 ? "You have read everything." : `${unreadCount} unread ${unreadCount === 1 ? "update" : "updates"} on interviews, ratings, candidates and complaints.`}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => void loadNotifications()}
            className="w-9 h-9 flex items-center justify-center rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-900 transition-colors"
            title="Reload"
            aria-label="Reload"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          </button>
          <button
            onClick={handleMarkAllRead}
            disabled={unreadCount === 0}
            className="min-h-9 py-1.5 px-4 text-sm whitespace-nowrap inline-flex items-center gap-2 rounded-xl bg-primary text-white hover:bg-primary/90 font-bold transition-colors disabled:opacity-50"
          >
            <CheckCheck className="w-4 h-4" aria-hidden="true" />
            Mark All as Read
          </button>
        </div>
      </div>

      {error && (
        <div role="alert" className="px-4 py-3 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-sm font-semibold">
          {error}
        </div>
      )}

      <AdminBriefingCard
        title="Summary of updates"
        subtitle={R.subtitle}
        scope={R.scope}
        summaryData={{
          totalAlerts: items.length,
          unreadCount,
          // Only the kind of update and when: the message text can hold candidate names.
          recentEvents: items.slice(0, 15).map((i) => ({ type: i.title, time: i.time, unread: !i.isRead })),
        }}
      />

      <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
        {loading && items.length === 0 ? (
          <div className="p-16 flex flex-col items-center justify-center text-slate-900 gap-3">
            <Loader2 className="w-6 h-6 animate-spin text-primary" />
            <p className="text-sm font-medium">Loading notifications...</p>
          </div>
        ) : items.length === 0 ? (
          <div className="p-16 flex flex-col items-center justify-center text-center">
            <Bell className="w-10 h-10 text-slate-400 mb-3" aria-hidden="true" />
            <h2 className="text-lg font-bold text-slate-900">No Notifications Yet</h2>
            <p className="text-sm text-slate-900 mt-1">Updates on your interviews and candidates will show here.</p>
          </div>
        ) : (
          <>
            <div role="tablist" aria-label="Show" className="flex flex-wrap gap-2 p-4 border-b border-slate-100">
              {FILTERS.map((f) => {
                const n = items.filter((x) => f.id === "all" || (f.id === "unread" ? !x.isRead : x.kind === f.id)).length;
                if (n === 0 && f.id !== "all" && f.id !== "unread") return null;
                const on = filter === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    role="tab"
                    aria-selected={on}
                    onClick={() => setFilter(f.id)}
                    className={`min-h-7 py-1 px-3 text-xs rounded-xl font-bold border transition-colors inline-flex items-center gap-1.5 ${on ? "bg-primary text-white border-primary" : "bg-white text-slate-900 border-slate-200 hover:border-primary/50"}`}
                  >
                    {f.label}
                    <span className={`px-1.5 rounded-md ${on ? "bg-white/20" : "bg-slate-100"}`}>{n}</span>
                  </button>
                );
              })}
            </div>
            {list.length === 0 ? (
              <p className="p-10 text-center text-sm text-slate-900">{filter === "unread" ? "You have read everything." : "Nothing here yet."}</p>
            ) : (
              (["Today", "Yesterday", "Earlier"] as const).map((g) => {
                const group = list.filter((x) => dayGroup(x.createdAt) === g);
                if (group.length === 0) return null;
                return (
                  <section key={g} aria-label={g}>
                    <h2 className="px-6 pt-4 pb-1 text-xs font-bold text-slate-900">{g}</h2>
                    <ul className="divide-y divide-slate-100">
                      {group.map((n) => {
                        const to = META[n.actionType]?.to;
                        return (
                          <li key={n.id}>
                            <button
                              type="button"
                              onClick={() => {
                                void handleMarkRead(n.id);
                                if (to) navigate(to);
                              }}
                              className={`w-full text-left px-6 py-4 flex gap-4 transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:bg-slate-100 ${!n.isRead ? "bg-primary/5" : ""}`}
                            >
                              <span className="mt-0.5 shrink-0">{icon(n.tone)}</span>
                              <span className="flex-1 min-w-0">
                                <span className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                                  <span className={`text-sm ${!n.isRead ? "font-bold" : "font-semibold"} text-slate-900`}>{n.title}</span>
                                  <span className="flex items-center gap-1.5 text-xs font-medium text-slate-900">
                                    <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                                    {n.time}
                                  </span>
                                </span>
                                <span className="block mt-1 text-sm leading-relaxed text-slate-900">{n.description}</span>
                                {to && (
                                  <span className="mt-1.5 inline-flex items-center gap-1 text-xs font-bold text-brand-strong">
                                    Open <ArrowRight className="w-3 h-3" aria-hidden="true" />
                                  </span>
                                )}
                              </span>
                              {!n.isRead && <span className="shrink-0 self-center w-2.5 h-2.5 rounded-full bg-brand" title="Unread" />}
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </section>
                );
              })
            )}
          </>
        )}
      </div>
    </div>
  );
}
