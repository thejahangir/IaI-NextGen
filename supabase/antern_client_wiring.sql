-- =============================================================================
-- IamInterviewed (IaI) Antern Client Complete Database Wiring & RLS
-- Run in the Supabase SQL Editor AFTER schema.sql, seed.sql, jobs.sql,
-- applications.sql, auth.sql, interviews.sql, roles_schema.sql, roles_seed.sql,
-- and superadmin_wiring.sql.
-- Safe to run multiple times (idempotent).
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- 1. Link client_profiles to companies & persist brand logo URL
-- -----------------------------------------------------------------------------
ALTER TABLE public.client_profiles
  ADD COLUMN IF NOT EXISTS logo_url   text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS company_id uuid REFERENCES public.companies(id) ON DELETE SET NULL;

-- Link existing client_profiles rows to matching companies row (or first company)
UPDATE public.client_profiles cp
SET company_id = COALESCE(
  (SELECT c.id FROM public.companies c WHERE lower(c.name) = lower(cp.company_name) LIMIT 1),
  (SELECT c.id FROM public.companies c ORDER BY c.created_at ASC LIMIT 1)
)
WHERE cp.company_id IS NULL;

-- -----------------------------------------------------------------------------
-- 2. Track job assignee for status triage modals
-- -----------------------------------------------------------------------------
ALTER TABLE public.jobs
  ADD COLUMN IF NOT EXISTS assigned_to uuid REFERENCES public.iai_users(id) ON DELETE SET NULL;

-- Backfill company_id on client operational tables if null
UPDATE public.company_departments d
SET company_id = (SELECT cp.company_id FROM public.client_profiles cp WHERE cp.company_id IS NOT NULL LIMIT 1)
WHERE d.company_id IS NULL;

UPDATE public.company_designations d
SET company_id = (SELECT cp.company_id FROM public.client_profiles cp WHERE cp.company_id IS NOT NULL LIMIT 1)
WHERE d.company_id IS NULL;

UPDATE public.company_domains d
SET company_id = (SELECT cp.company_id FROM public.client_profiles cp WHERE cp.company_id IS NOT NULL LIMIT 1)
WHERE d.company_id IS NULL;

UPDATE public.company_sub_users u
SET company_id = (SELECT cp.company_id FROM public.client_profiles cp WHERE cp.company_id IS NOT NULL LIMIT 1)
WHERE u.company_id IS NULL;

UPDATE public.company_panels p
SET company_id = (SELECT cp.company_id FROM public.client_profiles cp WHERE cp.company_id IS NOT NULL LIMIT 1)
WHERE p.company_id IS NULL;

UPDATE public.vendors v
SET company_id = (SELECT cp.company_id FROM public.client_profiles cp WHERE cp.company_id IS NOT NULL LIMIT 1)
WHERE v.company_id IS NULL;

-- -----------------------------------------------------------------------------
-- 3. RLS Policies Allowing Antern Client Operational Writes
-- -----------------------------------------------------------------------------

-- Client Escalations: Antern Client can raise and update escalations
DROP POLICY IF EXISTS "Client manages escalations" ON public.client_escalations;
CREATE POLICY "Client manages escalations" ON public.client_escalations
  FOR ALL TO authenticated
  USING (public.my_role() = 'Antern Client')
  WITH CHECK (public.my_role() = 'Antern Client');

-- Candidates: Antern Client can update candidate pipeline status
DROP POLICY IF EXISTS "Client updates candidates" ON public.candidates;
CREATE POLICY "Client updates candidates" ON public.candidates
  FOR UPDATE TO authenticated
  USING (public.my_role() = 'Antern Client')
  WITH CHECK (public.my_role() = 'Antern Client');

-- Interviews: Antern Client can schedule / reschedule interviews
DROP POLICY IF EXISTS "Client manages interviews" ON public.interviews;
CREATE POLICY "Client manages interviews" ON public.interviews
  FOR INSERT TO authenticated
  WITH CHECK (public.my_role() = 'Antern Client');

DROP POLICY IF EXISTS "Client updates interviews" ON public.interviews;
CREATE POLICY "Client updates interviews" ON public.interviews
  FOR UPDATE TO authenticated
  USING (public.my_role() = 'Antern Client')
  WITH CHECK (public.my_role() = 'Antern Client');

-- Applications: Antern Client can shortlist / update application status
DROP POLICY IF EXISTS "Client updates applications" ON public.applications;
CREATE POLICY "Client updates applications" ON public.applications
  FOR UPDATE TO authenticated
  USING (public.my_role() = 'Antern Client')
  WITH CHECK (public.my_role() = 'Antern Client');

-- Follow-ups: Antern Client can log follow-ups
DROP POLICY IF EXISTS "Client manages follow_ups" ON public.follow_ups;
CREATE POLICY "Client manages follow_ups" ON public.follow_ups
  FOR ALL TO authenticated
  USING (public.my_role() = 'Antern Client')
  WITH CHECK (public.my_role() = 'Antern Client');

-- Activity Logs: Portal staff can mark notifications as read
DROP POLICY IF EXISTS "Portal staff updates activity_logs" ON public.activity_logs;
CREATE POLICY "Portal staff updates activity_logs" ON public.activity_logs
  FOR UPDATE TO authenticated
  USING (public.is_portal_staff())
  WITH CHECK (public.is_portal_staff());

GRANT UPDATE ON public.activity_logs TO authenticated;
GRANT INSERT, UPDATE ON public.client_escalations TO authenticated;
GRANT INSERT, UPDATE ON public.follow_ups TO authenticated;
GRANT INSERT, UPDATE ON public.interviews TO authenticated;
GRANT UPDATE ON public.candidates TO authenticated;
GRANT UPDATE ON public.applications TO authenticated;

COMMIT;

NOTIFY pgrst, 'reload schema';
