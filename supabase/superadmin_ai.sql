-- SuperAdmin announcements: a message from the SuperAdmin that one or more groups of users see in their bell.
-- Run in the Supabase SQL Editor after access_rules.sql and notifications.sql. Safe to run again: it keeps all data.

BEGIN;

-- Who an announcement is for: account roles such as 'Candidate' or 'Interviewer'. Empty for every other message.
ALTER TABLE public.activity_logs ADD COLUMN IF NOT EXISTS audience text[];

-- Allow the new kind of message.
ALTER TABLE public.activity_logs DROP CONSTRAINT IF EXISTS activity_logs_action_type_check;
ALTER TABLE public.activity_logs
  ADD CONSTRAINT activity_logs_action_type_check
  CHECK (action_type IN (
    'company_added', 'escalation_created', 'interview_completed',
    'candidate_rejected', 'self_registered', 'interview_rated',
    'vendor_submission', 'vendor_assignment', 'vendor_recruiter_added',
    'vendor_status_update', 'interview_scheduled', 'follow_up_created',
    'announcement'
  ));

-- An announcement must name at least one group and stay short.
ALTER TABLE public.activity_logs DROP CONSTRAINT IF EXISTS activity_logs_announcement_check;
ALTER TABLE public.activity_logs
  ADD CONSTRAINT activity_logs_announcement_check
  CHECK (action_type <> 'announcement' OR (coalesce(cardinality(audience), 0) > 0 AND char_length(description) <= 600));

-- Everyone in a named group can read the announcement. Their reads are kept by notifications.sql as for any message.
DROP POLICY IF EXISTS "Read announcements" ON public.activity_logs;
CREATE POLICY "Read announcements" ON public.activity_logs FOR SELECT TO authenticated
  USING (action_type = 'announcement' AND (SELECT public.my_role()) = ANY (audience));

-- Other people may add messages (agencies do), but never an announcement.
CREATE OR REPLACE FUNCTION public.only_admin_announces()
RETURNS trigger LANGUAGE plpgsql SET search_path = ''
AS $$
BEGIN
  IF NEW.action_type = 'announcement' AND auth.uid() IS NOT NULL AND public.my_role() IS DISTINCT FROM 'SuperAdmin' THEN
    RAISE EXCEPTION 'only_admin_announces';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS only_admin_announces ON public.activity_logs;
CREATE TRIGGER only_admin_announces BEFORE INSERT ON public.activity_logs
  FOR EACH ROW EXECUTE FUNCTION public.only_admin_announces();

COMMIT;

NOTIFY pgrst, 'reload schema';
