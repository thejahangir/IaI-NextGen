import { useEffect, useState } from "react";
import { Bell, CheckCircle2, AlertTriangle, Clock, Loader2 } from "lucide-react";
import { supabase, formatRelativeTime, type ActivityActionType, type ActivityLogRow } from "../../../lib/supabase";
import { AdminBriefingCard } from "../../components/SuperAdminAIComponents";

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
  candidate_rejected: { title: "Candidate Status Updated", type: "alert" },
  self_registered: { title: "Candidate Self-Registered", type: "info" },
  interview_rated: { title: "Interview Rated", type: "success" },
};

export default function AccountManagerNotifications() {
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!supabase) {
      setLoading(false);
      return;
    }
    let active = true;
    supabase
      .from("activity_logs")
      .select("id, action_type, description, is_read, created_at")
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
  }, []);

  const markAllRead = async () => {
    const unreadIds = notifications.filter((n) => !n.read).map((n) => n.id);
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    if (supabase && unreadIds.length > 0) {
      await supabase.from("activity_logs").update({ is_read: true }).in("id", unreadIds);
    }
  };

  const markSingleRead = async (id: string) => {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
    if (supabase) {
      await supabase.from("activity_logs").update({ is_read: true }).eq("id", id);
    }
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
          <h2 className="text-3xl font-bold font-heading text-foreground">Account Notifications</h2>
          <p className="text-muted-foreground mt-1">Track live updates across your client requisitions, ratings, and escalations.</p>
        </div>
        <button
          onClick={markAllRead}
          className="px-4 py-2 text-sm font-bold text-[#0085F7] bg-[#0085F7]/10 hover:bg-[#0085F7]/20 rounded-xl transition-colors shrink-0"
        >
          Mark all as read
        </button>
      </div>

      <AdminBriefingCard
        title="AI Client Activity Digest"
        subtitle="Summarize unread client alerts and interview milestones."
        scope="Account Manager Notifications"
        summaryData={{
          total: notifications.length,
          unread: notifications.filter((n) => !n.read).length,
          alerts: notifications.filter((n) => n.type === "alert").map((n) => n.message).slice(0, 6),
          recent: notifications.slice(0, 8).map((n) => `${n.title}: ${n.message}`),
        }}
        buttonLabel="Summarize Updates"
      />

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
