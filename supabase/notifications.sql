-- Notifications: each person has their own read and unread ones.
-- Run in the Supabase SQL Editor after access_rules.sql. Safe to run again: it keeps all data.

BEGIN;

-- One row for each notification that a person has read.
CREATE TABLE IF NOT EXISTS public.notification_reads (
  account_id uuid NOT NULL DEFAULT auth.uid() REFERENCES public.accounts(id) ON DELETE CASCADE,
  log_id uuid NOT NULL REFERENCES public.activity_logs(id) ON DELETE CASCADE,
  read_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (account_id, log_id)
);
CREATE INDEX IF NOT EXISTS idx_notification_reads_log_id ON public.notification_reads (log_id);

-- Until now one mark counted for everyone. Keep it, so old notifications do not come back as unread.
INSERT INTO public.notification_reads (account_id, log_id)
SELECT a.id, l.id FROM public.accounts a CROSS JOIN public.activity_logs l WHERE l.is_read
ON CONFLICT DO NOTHING;

ALTER TABLE public.notification_reads ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Own reads" ON public.notification_reads;
CREATE POLICY "Own reads" ON public.notification_reads FOR SELECT TO authenticated USING (account_id = (SELECT auth.uid()));
-- Only for notifications that this person can see.
DROP POLICY IF EXISTS "Add own reads" ON public.notification_reads;
CREATE POLICY "Add own reads" ON public.notification_reads FOR INSERT TO authenticated
  WITH CHECK (account_id = (SELECT auth.uid()) AND log_id IN (SELECT id FROM public.activity_logs));
REVOKE ALL ON public.notification_reads FROM anon, authenticated;
GRANT SELECT, INSERT ON public.notification_reads TO authenticated;

-- Pages read this as a column of activity_logs: select=is_read:read_by_me
CREATE OR REPLACE FUNCTION public.read_by_me(message public.activity_logs)
RETURNS boolean LANGUAGE sql STABLE SET search_path = ''
AS $$ SELECT EXISTS (SELECT 1 FROM public.notification_reads r WHERE r.log_id = message.id AND r.account_id = (SELECT auth.uid())) $$;

-- Marks the given notifications as read for the person asking, or all of theirs when none are given.
CREATE OR REPLACE FUNCTION public.mark_notifications_read(ids uuid[] DEFAULT NULL)
RETURNS void LANGUAGE sql SET search_path = ''
AS $$
  INSERT INTO public.notification_reads (log_id)
  SELECT id FROM public.activity_logs WHERE ids IS NULL OR id = ANY (ids)
  ON CONFLICT DO NOTHING
$$;

REVOKE ALL ON FUNCTION public.read_by_me(public.activity_logs), public.mark_notifications_read(uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.read_by_me(public.activity_logs), public.mark_notifications_read(uuid[]) TO authenticated;

-- The shared mark is no longer used, so browsers cannot change a notification any more.
DROP POLICY IF EXISTS "Mark own messages" ON public.activity_logs;
REVOKE UPDATE ON public.activity_logs FROM authenticated;

COMMIT;

NOTIFY pgrst, 'reload schema';
