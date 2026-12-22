import { useEffect, useState } from "react";
import { motion } from "motion/react";
import { Bell, CheckCheck, Clock, RefreshCw } from "lucide-react";
import { cn } from "@/lib/utils";
import { supabase, formatRelativeTime } from "@/lib/supabase";
import {
  markAllPortalNotificationsRead,
  markPortalNotificationRead,
  useReadMarks,
} from "../../lib/portalData";
import { AdminBriefingCard } from "../../components/SuperAdminAIComponents";

interface ClientNotificationItem {
  id: string;
  actionType: string;
  description: string;
  time: string;
  createdAt: string;
  isRead: boolean;
}

const ACTION_LABELS: Record<string, string> = {
  company_added: "Company Added",
  escalation_created: "Client Escalation",
  interview_completed: "Interview Completed",
  candidate_rejected: "Candidate Status Updated",
  self_registered: "Candidate Registered",
  interview_rated: "Interview Rated",
  announcement: "Announcement",
};

export default function AnternClientNotifications() {
  const [items, setItems] = useState<ClientNotificationItem[]>([]);
  useReadMarks(setItems, { isRead: true });
  const [filter, setFilter] = useState<"all" | "unread">("all");
  const [loading, setLoading] = useState(true);

  const loadNotifications = async () => {
    setLoading(true);
    try {
      const { data } = await supabase
        .from("activity_logs")
        .select("id, action_type, description, created_at, is_read:read_by_me")
        .order("created_at", { ascending: false })
        .limit(50);

      setItems(
        (data || []).map((row: any) => ({
          id: row.id,
          actionType: ACTION_LABELS[row.action_type] || row.action_type,
          description: row.description,
          time: formatRelativeTime(row.created_at),
          createdAt: row.created_at,
          isRead: Boolean(row.is_read),
        }))
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadNotifications();
  }, []);

  const handleMarkRead = async (id: string) => {
    setItems((prev) => prev.map((it) => (it.id === id ? { ...it, isRead: true } : it)));
    await markPortalNotificationRead(id);
  };

  const handleMarkAllRead = async () => {
    setItems((prev) => prev.map((it) => ({ ...it, isRead: true })));
    await markAllPortalNotificationsRead();
  };

  const visibleItems = filter === "unread" ? items.filter((i) => !i.isRead) : items;
  const unreadCount = items.filter((i) => !i.isRead).length;

  return (
    <div className="w-full space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold font-heading text-foreground">Notifications</h1>
          <p className="text-slate-900 mt-1">
            Updates on interviews, ratings, candidate progress and escalations
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={loadNotifications}
            className="min-h-9 py-1.5 px-4 text-sm flex items-center gap-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold transition-colors"
          >
            <RefreshCw className={cn("w-4 h-4", loading && "animate-spin")} />
            Refresh
          </button>
          <button
            onClick={handleMarkAllRead}
            disabled={unreadCount === 0}
            className="min-h-9 py-1.5 px-4 text-sm self-center whitespace-nowrap shrink-0 flex items-center gap-2 rounded-xl bg-primary text-white hover:bg-primary/90 font-bold transition-colors disabled:opacity-50"
          >
            <CheckCheck className="w-4 h-4" />
            Mark All Read ({unreadCount})
          </button>
        </div>
      </div>

      <AdminBriefingCard
        title="Summary of updates"
        subtitle="A short summary of urgent hiring updates, rated interviews and unread notifications"
        scope="antern_client_notifications"
        summaryData={{
          totalAlerts: items.length,
          unreadCount,
          recentEvents: items.slice(0, 15).map((i) => ({
            type: i.actionType,
            message: i.description,
            time: i.time,
            unread: !i.isRead,
          })),
        }}
      />

      <div className="flex items-center gap-2">
        <button
          onClick={() => setFilter("all")}
          className={cn(
            "min-h-9 py-1.5 px-4 text-sm rounded-xl font-bold transition-colors",
            filter === "all"
              ? "bg-primary text-white shadow-sm"
              : "bg-white border border-slate-200 text-slate-900 hover:bg-slate-50"
          )}
        >
          All ({items.length})
        </button>
        <button
          onClick={() => setFilter("unread")}
          className={cn(
            "min-h-9 py-1.5 px-4 text-sm rounded-xl font-bold transition-colors",
            filter === "unread"
              ? "bg-primary text-white shadow-sm"
              : "bg-white border border-slate-200 text-slate-900 hover:bg-slate-50"
          )}
        >
          Unread ({unreadCount})
        </button>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm divide-y divide-slate-100 overflow-hidden">
        {visibleItems.length > 0 ? (
          visibleItems.map((n, idx) => (
            <motion.div
              key={n.id}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: idx * 0.02 }}
              onClick={() => !n.isRead && handleMarkRead(n.id)}
              className={cn(
                "p-5 flex items-start justify-between gap-4 transition-colors",
                !n.isRead ? "bg-primary/5 hover:bg-primary/10 cursor-pointer" : "bg-white hover:bg-slate-50/70"
              )}
            >
              <div className="flex items-start gap-4">
                <div
                  className={cn(
                    "w-9 h-9 rounded-xl flex items-center justify-center shrink-0 mt-0.5",
                    !n.isRead ? "bg-primary text-white" : "bg-slate-100 text-slate-900"
                  )}
                >
                  <Bell className="w-4 h-4" />
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-bold text-slate-800 text-sm">{n.actionType}</span>
                    {!n.isRead && (
                      <span className="px-2 py-0.5 rounded-full bg-primary/15 text-primary text-[10px] font-bold uppercase tracking-wider">
                        New
                      </span>
                    )}
                  </div>
                  <p className="text-sm text-slate-900 mt-1">{n.description}</p>
                  <p className="text-xs font-semibold text-slate-900 mt-2 flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5" /> {n.time}
                  </p>
                </div>
              </div>

              {!n.isRead && (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    handleMarkRead(n.id);
                  }}
                  className="text-xs font-bold text-primary hover:underline shrink-0"
                >
                  Mark Read
                </button>
              )}
            </motion.div>
          ))
        ) : (
          <div className="p-12 text-center text-slate-900 font-medium">
            {loading ? "Loading notifications..." : "No notifications found in this view."}
          </div>
        )}
      </div>
    </div>
  );
}
