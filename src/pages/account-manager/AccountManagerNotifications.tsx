import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Bell, CheckCircle2, AlertTriangle, Clock, Loader2, ArrowRight } from "lucide-react";
import { supabase, formatRelativeTime, type ActivityActionType, type ActivityLogRow } from "../../../lib/supabase";
import { markAllPortalNotificationsRead, markPortalNotificationRead, useReadMarks } from "../../lib/portalData";
import { AdminBriefingCard } from "../../components/SuperAdminAIComponents";

import { HelperGroup } from "../../components/AccountManagerAITools";
type NotificationItem = {
  id: string;
  type: "success" | "alert" | "info";
  title: string;
  message: string;
  time: string;
  at: string;
  kind: Kind;
  read: boolean;
};

type Kind = "complaints" | "ratings" | "candidates" | "companies" | "other";

/** Which filter chip each update belongs to, and the page that shows it. */
const KIND: Record<ActivityActionType, { kind: Kind; to: string }> = {
  escalation_created: { kind: "complaints", to: "/dashboard/account-manager/client-escalation" },
  interview_completed: { kind: "ratings", to: "/dashboard/account-manager/company/view-rating" },
  interview_rated: { kind: "ratings", to: "/dashboard/account-manager/company/view-rating" },
  candidate_rejected: { kind: "candidates", to: "/dashboard/account-manager/company/all-profiles" },
  self_registered: { kind: "candidates", to: "/dashboard/account-manager/company/add-profiles" },
  company_added: { kind: "companies", to: "/dashboard/account-manager/company/profiles-dashboard" },
  announcement: { kind: "other", to: "" },
};
const PAGE_OF: Record<string, string> = Object.fromEntries(Object.values(KIND).map((k) => [k.kind, k.to]));

const FILTERS: { id: "all" | "unread" | Kind; label: string }[] = [
  { id: "all", label: "All" },
  { id: "unread", label: "Unread" },
  { id: "complaints", label: "Complaints" },
  { id: "ratings", label: "Ratings" },
  { id: "candidates", label: "Candidates" },
  { id: "companies", label: "Companies" },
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

const ACTION_META: Record<ActivityActionType, { title: string; type: NotificationItem["type"] }> = {
  company_added: { title: "New Company Registered", type: "success" },
  escalation_created: { title: "Client Escalation", type: "alert" },
  interview_completed: { title: "Interview Completed", type: "success" },
  candidate_rejected: { title: "Candidate Status Updated", type: "alert" },
  self_registered: { title: "Candidate Self-Registered", type: "info" },
  interview_rated: { title: "Interview Rated", type: "success" },
  announcement: { title: "Announcement", type: "info" },
};

export default function AccountManagerNotifications() {
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  useReadMarks(setNotifications, { read: true });
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<(typeof FILTERS)[number]["id"]>("all");
  const navigate = useNavigate();

  useEffect(() => {
    if (!supabase) {
      setLoading(false);
      return;
    }
    let active = true;
    supabase
      .from("activity_logs")
      .select("id, action_type, description, is_read:read_by_me, created_at")
      .order("created_at", { ascending: false })
      .then(({ data, error }) => {
        if (!active) return;
        if (!error && data) {
          setNotifications(
            (data as ActivityLogRow[]).map((row) => {
              const meta = ACTION_META[row.action_type] ?? { title: row.action_type, type: "info" as const };
              return {
                id: row.id,
                type: meta.type,
                title: meta.title,
                message: row.description,
                time: formatRelativeTime(row.created_at),
                at: row.created_at,
                kind: KIND[row.action_type]?.kind ?? "other",
                read: Boolean(row.is_read),
              };
            })
          );
        }
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const markAllRead = async () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    await markAllPortalNotificationsRead();
  };

  const markSingleRead = async (id: string) => {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
    await markPortalNotificationRead(id);
  };

  const getIcon = (type: string) => {
    switch (type) {
      case "success":
        return <CheckCircle2 className="w-5 h-5 text-emerald-600" />;
      case "alert":
        return <AlertTriangle className="w-5 h-5 text-destructive" />;
      default:
        return <Bell className="w-5 h-5 text-brand-strong" />;
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-3xl font-bold font-heading text-foreground">Account Notifications</h2>
          <p className="text-muted-foreground mt-1">Updates on your clients' job openings, ratings and escalations.</p>
        </div>
        <button
          type="button"
          onClick={markAllRead}
          disabled={!notifications.some((n) => !n.read)}
          className="min-h-9 py-1.5 px-4 text-sm font-bold text-brand-strong bg-brand/10 hover:bg-brand/20 rounded-xl transition-colors shrink-0 disabled:opacity-50"
        >
          Mark All as Read
        </button>
      </div>

      <HelperGroup>
        <AdminBriefingCard
          title="Summary of updates"
          subtitle="A short summary of unread client updates and interview progress."
          scope="Account Manager Notifications"
          summaryData={{
            total: notifications.length,
            unread: notifications.filter((n) => !n.read).length,
            // Only the kind of update and when: the message text can hold candidate names.
            alerts: notifications.filter((n) => n.type === "alert").map((n) => `${n.title} (${n.time})`).slice(0, 6),
            recent: notifications.slice(0, 8).map((n) => `${n.title} (${n.time})`),
          }}
          buttonLabel="Get Summary"
        />
      </HelperGroup>

      <div className="bg-white rounded-2xl shadow-sm border border-border/50 overflow-hidden">
        {loading ? (
          <div className="p-16 flex flex-col items-center justify-center text-muted-foreground gap-3">
            <Loader2 className="w-6 h-6 animate-spin text-primary" />
            <p className="text-sm font-medium">Loading notifications...</p>
          </div>
        ) : notifications.length === 0 ? (
          <div className="p-16 flex flex-col items-center justify-center text-center">
            <Bell className="w-10 h-10 text-muted-foreground mb-3" />
            <h3 className="text-lg font-bold text-foreground">No Notifications Yet</h3>
            <p className="text-sm text-muted-foreground mt-1">Account alerts and activity updates will appear here.</p>
          </div>
        ) : (
          <>
            <div role="tablist" aria-label="Show" className="flex flex-wrap gap-2 p-4 border-b border-border/50">
              {FILTERS.map((f) => {
                const n = notifications.filter((x) => f.id === "all" || (f.id === "unread" ? !x.read : x.kind === f.id)).length;
                if (n === 0 && f.id !== "all" && f.id !== "unread") return null;
                const on = filter === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    role="tab"
                    aria-selected={on}
                    onClick={() => setFilter(f.id)}
                    className={`min-h-7 py-1 px-3 text-xs rounded-xl font-bold border transition-colors inline-flex items-center gap-1.5 ${on ? "bg-primary text-primary-foreground border-primary" : "bg-white text-slate-900 border-slate-200 hover:border-primary/50"}`}
                  >
                    {f.label}
                    <span className={`px-1.5 rounded-md ${on ? "bg-white/20" : "bg-slate-100"}`}>{n}</span>
                  </button>
                );
              })}
            </div>
            {(() => {
              const list = notifications.filter((x) => filter === "all" || (filter === "unread" ? !x.read : x.kind === filter));
              if (list.length === 0) {
                return <p className="p-10 text-center text-sm text-slate-900">{filter === "unread" ? "You have read everything." : "Nothing here yet."}</p>;
              }
              return (["Today", "Yesterday", "Earlier"] as const).map((g) => {
                const items = list.filter((x) => dayGroup(x.at) === g);
                if (items.length === 0) return null;
                return (
                  <section key={g} aria-label={g}>
                    <h3 className="px-6 pt-4 pb-1 text-xs font-bold text-slate-900">{g}</h3>
                    <ul className="divide-y divide-border/50">
                      {items.map((notif) => {
                        const to = PAGE_OF[notif.kind];
                        return (
                          <li key={notif.id}>
                            <button
                              type="button"
                              onClick={() => {
                                void markSingleRead(notif.id);
                                if (to) navigate(to);
                              }}
                              className={`w-full text-left px-6 py-4 flex gap-4 transition-colors hover:bg-secondary/30 focus-visible:outline-none focus-visible:bg-secondary/40 ${!notif.read ? "bg-primary/5" : ""}`}
                            >
                              <span className="mt-0.5 shrink-0">{getIcon(notif.type)}</span>
                              <span className="flex-1 min-w-0">
                                <span className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                                  <span className={`text-sm ${!notif.read ? "font-bold" : "font-semibold"} text-slate-900`}>{notif.title}</span>
                                  <span className="flex items-center gap-1.5 text-xs font-medium text-slate-900">
                                    <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                                    {notif.time}
                                  </span>
                                </span>
                                <span className="block mt-1 text-sm leading-relaxed text-slate-900">{notif.message}</span>
                                {to && (
                                  <span className="mt-1.5 inline-flex items-center gap-1 text-xs font-bold text-brand-strong">
                                    Open <ArrowRight className="w-3 h-3" aria-hidden="true" />
                                  </span>
                                )}
                              </span>
                              {!notif.read && <span className="shrink-0 self-center w-2.5 h-2.5 rounded-full bg-brand" title="Unread" />}
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </section>
                );
              });
            })()}
          </>
        )}
      </div>
    </div>
  );
}
