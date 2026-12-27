-- Interviewers see the free times a SuperAdmin added for them, and can remove ones they cannot make.
-- Run in the Supabase SQL Editor after access_rules.sql. Safe to run again: it changes no data.
-- access_rules.sql has the same rules, so running that file again keeps them.

BEGIN;

-- The row on the list of interviewers that belongs to the person signed in.
CREATE OR REPLACE FUNCTION public.my_interviewer_id()
RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$ SELECT id FROM public.interviewers WHERE account_id = auth.uid() $$;

REVOKE ALL ON FUNCTION public.my_interviewer_id() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_interviewer_id() TO authenticated;

DROP POLICY IF EXISTS "Free times added for me" ON public.interviewer_availability;
CREATE POLICY "Free times added for me" ON public.interviewer_availability FOR SELECT TO authenticated
  USING (interviewer_id IS NOT NULL AND interviewer_id = (SELECT public.my_interviewer_id()));

DROP POLICY IF EXISTS "Remove free times added for me" ON public.interviewer_availability;
CREATE POLICY "Remove free times added for me" ON public.interviewer_availability FOR DELETE TO authenticated
  USING (interviewer_id IS NOT NULL AND interviewer_id = (SELECT public.my_interviewer_id()));

COMMIT;

NOTIFY pgrst, 'reload schema';
