-- =============================================================================
-- IamInterviewed (IaI) Antern Recruiter Complete Database Wiring & RLS
-- Run in the Supabase SQL Editor AFTER schema.sql, seed.sql, jobs.sql,
-- applications.sql, auth.sql, interviews.sql, roles_schema.sql, roles_seed.sql,
-- superadmin_wiring.sql, and antern_client_wiring.sql.
-- Safe to run multiple times (idempotent).
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- 1. Extended Candidate & Interview Columns for Recruiter Workflows
-- -----------------------------------------------------------------------------
ALTER TABLE public.candidates
  ADD COLUMN IF NOT EXISTS designation text,
  ADD COLUMN IF NOT EXISTS resume_url  text,
  ADD COLUMN IF NOT EXISTS resume_name text;

ALTER TABLE public.interviews
  ADD COLUMN IF NOT EXISTS round_name text NOT NULL DEFAULT 'Technical Round 1';

-- -----------------------------------------------------------------------------
-- 2. RLS & Grants for Antern Recruiter Profile, Jobs, and Candidate Resumes
-- -----------------------------------------------------------------------------

-- Allow users to update their own display name safely
DROP POLICY IF EXISTS "Users update own full_name" ON public.accounts;
CREATE POLICY "Users update own full_name" ON public.accounts
  FOR UPDATE TO authenticated
  USING (id = (SELECT auth.uid()))
  WITH CHECK (id = (SELECT auth.uid()));

GRANT UPDATE (full_name) ON public.accounts TO authenticated;

-- Allow Antern Recruiter to delete jobs from their postings board
DROP POLICY IF EXISTS "Recruiter deletes jobs" ON public.jobs;
CREATE POLICY "Recruiter deletes jobs" ON public.jobs
  FOR DELETE TO authenticated
  USING (public.my_role() = 'Antern Recruiter');

GRANT DELETE ON public.jobs TO authenticated;

-- Allow hiring staff (SuperAdmin, Account Manager, Antern Recruiter) to store/read candidate resumes
DROP POLICY IF EXISTS "Hiring staff manage resumes" ON storage.objects;
CREATE POLICY "Hiring staff manage resumes" ON storage.objects
  FOR ALL TO authenticated
  USING (bucket_id = 'resumes' AND public.is_hiring_staff())
  WITH CHECK (bucket_id = 'resumes' AND public.is_hiring_staff());

COMMIT;

NOTIFY pgrst, 'reload schema';
