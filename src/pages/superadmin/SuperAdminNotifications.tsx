import { useEffect, useState } from "react";
import { Bell, CheckCircle2, AlertTriangle, Clock, Loader2 } from "lucide-react";
import { supabase, formatRelativeTime, type ActivityActionType, type ActivityLogRow } from "../../../lib/supabase";
import { markAllPortalNotificationsRead, markPortalNotificationRead, useReadMarks } from "../../lib/portalData";
import { AdminBriefingCard } from "../../components/SuperAdminAIComponents";
import { AnnouncementCard } from "../../components/SuperAdminAITools";

type NotificationItem = {
  id: string;
  type: "success" | "alert" | "info";
  title: string;
  message: string;
  time: string;
  read: boolean;
};

const ACTION_META: Record<ActivityActionType, { title: string; type: NotificationItem["type"] }> = {
  company_added: { title: "New Company Registered", type: "success" },
  escalation_created: { title: "Client Escalation", type: "alert" },
  interview_completed: { title: "Interview Completed", type: "success" },
  candidate_rejected: { title: "Candidate Rejected", type: "alert" },
  self_registered: { title: "Candidate Self-Registered", type: "info" },
  interview_rated: { title: "Interview Rated", type: "success" },
  announcement: { title: "Announcement", type: "info" },
};

export default function SuperAdminNotifications() {
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  useReadMarks(setNotifications, { read: true });
  const [loading, setLoading] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);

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
  }, [reloadKey]);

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
        return <CheckCircle2 className="w-5 h-5 text-[#00A94B]" />;
      case "alert":
        return <AlertTriangle className="w-5 h-5 text-destructive" />;
      default:
        return <Bell className="w-5 h-5 text-[#0085F7]" />;
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-3xl font-bold font-heading text-foreground">Activity & Notifications</h2>
          <p className="text-muted-foreground mt-1">View and manage all platform alerts and activity logs.</p>
        </div>
        <button
          onClick={markAllRead}
          className="min-h-9 py-1.5 px-4 text-sm font-bold text-[#0085F7] bg-[#0085F7]/10 hover:bg-[#0085F7]/20 rounded-xl transition-colors shrink-0"
        >
          Mark All as Read
        </button>
      </div>

      <AdminBriefingCard
        title="Summary of alerts"
        subtitle="A short summary of unread alerts and serious problems on the platform."
        scope="Platform Notifications"
        summaryData={{
          total: notifications.length,
          unread: notifications.filter((n) => !n.read).length,
          alerts: notifications.filter((n) => n.type === "alert").map((n) => n.message).slice(0, 6),
          recent: notifications.slice(0, 8).map((n) => `${n.title}: ${n.message}`),
        }}
        buttonLabel="Get Summary"
      />

      <AnnouncementCard onSent={() => setReloadKey((k) => k + 1)} />

      <div className="bg-white rounded-2xl shadow-sm border border-border/50 overflow-hidden">
        {loading ? (
          <div className="p-16 flex flex-col items-center justify-center text-muted-foreground gap-3">
            <Loader2 className="w-6 h-6 animate-spin text-primary" />
            <p className="text-sm font-medium">Loading activity logs...</p>
          </div>
        ) : notifications.length === 0 ? (
          <div className="p-16 flex flex-col items-center justify-center text-center">
            <Bell className="w-10 h-10 text-muted-foreground mb-3" />
            <h3 className="text-lg font-bold text-foreground">No Notifications Yet</h3>
            <p className="text-sm text-muted-foreground mt-1">Platform activity logs will appear here once seeded.</p>
          </div>
        ) : (
          <div className="divide-y divide-border/50">
            {notifications.map((notif) => (
              <div
                key={notif.id}
                onClick={() => void markSingleRead(notif.id)}
                className={`p-6 flex gap-4 transition-colors cursor-pointer hover:bg-secondary/30 ${!notif.read ? "bg-primary/5" : ""}`}
              >
                <div className="mt-1 shrink-0">{getIcon(notif.type)}</div>
                <div className="flex-1">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <h3 className={`text-base ${!notif.read ? "font-bold text-foreground" : "font-semibold text-muted-foreground"}`}>
                      {notif.title}
                    </h3>
                    <div className="flex items-center gap-2 text-xs font-bold text-muted-foreground uppercase tracking-wider">
                      <Clock className="w-3.5 h-3.5" />
                      {notif.time}
                    </div>
                  </div>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{notif.message}</p>
                </div>
                {!notif.read && (
                  <div className="shrink-0 flex items-center justify-center">
                    <div className="w-2.5 h-2.5 rounded-full bg-[#0085F7]" title="Unread" />
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
