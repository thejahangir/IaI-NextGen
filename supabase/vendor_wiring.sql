-- =============================================================================
-- IamInterviewed (IaI) Vendor Complete Database Wiring & RLS
-- Run in the Supabase SQL Editor AFTER schema.sql, seed.sql, jobs.sql,
-- applications.sql, auth.sql, interviews.sql, roles_schema.sql, roles_seed.sql,
-- superadmin_wiring.sql, antern_client_wiring.sql, and antern_recruiter_wiring.sql.
-- Safe to run multiple times (idempotent).
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- 1. Agency Profile & Branding Columns on Vendors + Candidate Vendor FK
-- -----------------------------------------------------------------------------
ALTER TABLE public.vendors
  ADD COLUMN IF NOT EXISTS account_id          uuid REFERENCES public.accounts(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS logo_url            text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS website             text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS city                text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS address             text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS contact_person_name text NOT NULL DEFAULT '';

ALTER TABLE public.candidates
  ADD COLUMN IF NOT EXISTS vendor_id uuid REFERENCES public.vendors(id) ON DELETE SET NULL;

-- Link existing vendor accounts (matched by email or first vendor row for demo Vendor account)
UPDATE public.vendors v
SET account_id = a.id
FROM public.accounts a
WHERE v.account_id IS NULL
  AND lower(a.email) = lower(v.email)
  AND a.role = 'Vendor';

UPDATE public.vendors v
SET account_id = (SELECT a.id FROM public.accounts a WHERE a.role = 'Vendor' ORDER BY a.created_at ASC LIMIT 1)
WHERE v.account_id IS NULL
  AND v.id = (SELECT v2.id FROM public.vendors v2 ORDER BY v2.created_at ASC LIMIT 1);

-- Backfill candidates.vendor_id from candidates.vendor_source
UPDATE public.candidates c
SET vendor_id = v.id
FROM public.vendors v
WHERE c.vendor_id IS NULL
  AND lower(coalesce(c.vendor_source, '')) = lower(v.name);

-- -----------------------------------------------------------------------------
-- 2. Fix Missing Table Grants & RLS Policies for Vendor / Vendor Recruiter
-- -----------------------------------------------------------------------------

-- Applications: grant INSERT/UPDATE to authenticated (was missing INSERT grant in auth.sql)
GRANT INSERT, UPDATE ON public.applications TO authenticated;

DROP POLICY IF EXISTS "Vendor updates applications" ON public.applications;
CREATE POLICY "Vendor updates applications" ON public.applications
  FOR UPDATE TO authenticated
  USING (public.my_role() IN ('Vendor', 'Vendor Recruiter'))
  WITH CHECK (public.my_role() IN ('Vendor', 'Vendor Recruiter'));

-- Candidates: allow Vendor & Vendor Recruiter to update submitted candidate status/fields
DROP POLICY IF EXISTS "Vendor updates candidates" ON public.candidates;
CREATE POLICY "Vendor updates candidates" ON public.candidates
  FOR UPDATE TO authenticated
  USING (public.my_role() IN ('Vendor', 'Vendor Recruiter'))
  WITH CHECK (public.my_role() IN ('Vendor', 'Vendor Recruiter'));

-- Interviews: allow Vendor to schedule/update candidate interview slots
DROP POLICY IF EXISTS "Vendor manages interviews" ON public.interviews;
CREATE POLICY "Vendor manages interviews" ON public.interviews
  FOR INSERT TO authenticated
  WITH CHECK (public.my_role() IN ('Vendor', 'Vendor Recruiter'));

DROP POLICY IF EXISTS "Vendor updates interviews" ON public.interviews;
CREATE POLICY "Vendor updates interviews" ON public.interviews
  FOR UPDATE TO authenticated
  USING (public.my_role() IN ('Vendor', 'Vendor Recruiter'))
  WITH CHECK (public.my_role() IN ('Vendor', 'Vendor Recruiter'));

-- Follow-ups: allow Vendor & Vendor Recruiter to create/update follow-ups
DROP POLICY IF EXISTS "Vendor manages follow_ups" ON public.follow_ups;
CREATE POLICY "Vendor manages follow_ups" ON public.follow_ups
  FOR ALL TO authenticated
  USING (public.my_role() IN ('Vendor', 'Vendor Recruiter'))
  WITH CHECK (public.my_role() IN ('Vendor', 'Vendor Recruiter'));

-- Activity Logs: allow Vendor & Vendor Recruiter to log candidate submissions/events
DROP POLICY IF EXISTS "Vendor inserts activity_logs" ON public.activity_logs;
CREATE POLICY "Vendor inserts activity_logs" ON public.activity_logs
  FOR INSERT TO authenticated
  WITH CHECK (public.my_role() IN ('Vendor', 'Vendor Recruiter'));

GRANT INSERT ON public.activity_logs TO authenticated;
GRANT INSERT, UPDATE ON public.follow_ups TO authenticated;
GRANT INSERT, UPDATE ON public.interviews TO authenticated;
GRANT UPDATE ON public.candidates TO authenticated;

-- Storage (resumes bucket): allow Vendor & Vendor Recruiter to upload/read candidate resumes
DROP POLICY IF EXISTS "Vendor staff manage resumes" ON storage.objects;
CREATE POLICY "Vendor staff manage resumes" ON storage.objects
  FOR ALL TO authenticated
  USING (bucket_id = 'resumes' AND public.my_role() IN ('Vendor', 'Vendor Recruiter'))
  WITH CHECK (bucket_id = 'resumes' AND public.my_role() IN ('Vendor', 'Vendor Recruiter'));

COMMIT;

NOTIFY pgrst, 'reload schema';
