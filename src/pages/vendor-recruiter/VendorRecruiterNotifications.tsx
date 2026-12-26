import { useEffect, useState } from "react";
import { motion } from "motion/react";
import { Bell, CheckCheck, Clock, RefreshCw } from "lucide-react";
import { cn } from "@/lib/utils";
import { supabase, formatRelativeTime } from "../../../lib/supabase";
import {
  markAllPortalNotificationsRead,
  markPortalNotificationRead,
  useReadMarks,
} from "../../lib/portalData";
import { AdminBriefingCard } from "../../components/SuperAdminAIComponents";
import { NO_REPLY, ReplyPanel, useNameCleaner, type UpdateToAnswer } from "../../components/AgencyAITools";
import { MessageSquareReply } from "lucide-react";

interface RecruiterNotificationItem {
  id: string;
  actionType: string;
  description: string;
  time: string;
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
  vendor_submission: "Candidate Submitted",
  vendor_assignment: "Job Assigned",
  interview_scheduled: "Interview Scheduled",
  vendor_status_update: "Candidate Status Updated",
};

export default function VendorRecruiterNotifications() {
  const [items, setItems] = useState<RecruiterNotificationItem[]>([]);
  useReadMarks(setItems, { isRead: true });
  const [filter, setFilter] = useState<"all" | "unread">("all");
  const [loading, setLoading] = useState(true);
  const [replyTo, setReplyTo] = useState<UpdateToAnswer | null>(null);
  const withoutPeople = useNameCleaner();

  const loadNotifications = async () => {
    if (!supabase) {
      setLoading(false);
      return;
    }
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
          actionType: ACTION_LABELS[row.action_type] || row.action_type.replace(/_/g, " "),
          description: row.description,
          time: formatRelativeTime(row.created_at),
          isRead: Boolean(row.is_read),
        }))
      );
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

  const visibleItems = filter === "unread" ? items.filter((i) => !i.isRead) : items;
  const unreadCount = items.filter((i) => !i.isRead).length;

  return (
    <div className="w-full space-y-6 pb-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold font-heading text-foreground">Notifications</h1>
          <p className="text-slate-900 mt-1">
            Updates on interview bookings, candidate ratings and jobs given to you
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
        subtitle="A short summary of submitted candidates, interview ratings and urgent follow-ups"
        scope="vendor_recruiter_notifications"
        summaryData={{
          totalAlerts: items.length,
          unreadCount,
          recentEvents: items.slice(0, 15).map((i) => ({
            type: i.actionType,
            message: withoutPeople(i.description),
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
              ? "bg-slate-900 text-white"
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
              ? "bg-primary text-white"
              : "bg-white border border-slate-200 text-slate-900 hover:bg-slate-50"
          )}
        >
          Unread ({unreadCount})
        </button>
      </div>

      <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
        {loading ? (
          <div className="p-10 text-center text-sm text-slate-900">Loading notifications...</div>
        ) : visibleItems.length === 0 ? (
          <div className="p-12 text-center">
            <Bell className="w-10 h-10 text-slate-300 mx-auto mb-2" />
            <p className="text-sm font-semibold text-slate-900">No notifications in this view.</p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {visibleItems.map((item) => (
              <motion.div
                key={item.id}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                onClick={() => !item.isRead && void handleMarkRead(item.id)}
                className={cn(
                  "p-5 flex items-start justify-between gap-4 transition-colors",
                  !item.isRead ? "bg-primary/[0.03] hover:bg-primary/[0.06] cursor-pointer" : "hover:bg-slate-50/70"
                )}
              >
                <div className="flex items-start gap-3.5">
                  <div
                    className={cn(
                      "w-2.5 h-2.5 rounded-full mt-2 shrink-0",
                      !item.isRead ? "bg-primary" : "bg-slate-200"
                    )}
                  />
                  <div>
                    <span className="text-[11px] font-bold uppercase tracking-wider text-primary">
                      {item.actionType}
                    </span>
                    <p className="text-sm font-medium text-slate-800 mt-0.5">{item.description}</p>
                    <p className="text-xs text-slate-900 mt-1 flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      {item.time}
                    </p>
                    {!NO_REPLY.has(item.actionType) && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setReplyTo({ id: item.id, kind: item.actionType, text: item.description });
                        }}
                        className="min-h-7 py-1 px-3 text-xs mt-2 inline-flex items-center gap-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-brand-strong font-bold transition-colors"
                      >
                        <MessageSquareReply className="w-3.5 h-3.5" aria-hidden="true" />
                        Write a Reply
                      </button>
                    )}
                  </div>
                </div>
                {!item.isRead && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      void handleMarkRead(item.id);
                    }}
                    className="min-h-7 py-1 px-3 text-xs rounded-lg bg-white border border-slate-200 font-bold text-slate-900 hover:text-primary shrink-0"
                  >
                    Mark Read
                  </button>
                )}
              </motion.div>
            ))}
          </div>
        )}
      </div>

      <ReplyPanel update={replyTo} agency="" onClose={() => setReplyTo(null)} />
    </div>
  );
}
