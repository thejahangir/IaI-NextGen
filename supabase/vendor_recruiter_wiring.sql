-- =============================================================================
-- IamInterviewed (IaI) Vendor Recruiter Complete Database Wiring & RLS
-- Run in the Supabase SQL Editor AFTER vendor_wiring.sql.
-- Safe to run multiple times (idempotent).
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- 1. Link Vendor Recruiters (vendor_users) to Auth Accounts & Job FKs
-- -----------------------------------------------------------------------------
ALTER TABLE public.vendor_users
  ADD COLUMN IF NOT EXISTS account_id uuid REFERENCES public.accounts(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_vendor_users_account ON public.vendor_users (account_id);

-- Link existing vendor_users rows matching account email
UPDATE public.vendor_users vu
SET account_id = a.id
FROM public.accounts a
WHERE vu.account_id IS NULL
  AND lower(vu.email) = lower(a.email)
  AND a.role IN ('Vendor Recruiter', 'Vendor');

-- Ensure every 'Vendor Recruiter' auth account has a linked vendor_users row
INSERT INTO public.vendor_users (vendor_id, account_id, full_name, email, phone, assigned_job_id)
SELECT
  (SELECT v.id FROM public.vendors v ORDER BY v.created_at ASC LIMIT 1),
  a.id,
  a.full_name,
  a.email,
  '+91 98100 30099',
  (SELECT j.id FROM public.jobs j ORDER BY j.created_at ASC LIMIT 1)
FROM public.accounts a
WHERE a.role = 'Vendor Recruiter'
  AND NOT EXISTS (
    SELECT 1 FROM public.vendor_users vu WHERE vu.account_id = a.id OR lower(vu.email) = lower(a.email)
  );

-- -----------------------------------------------------------------------------
-- 2. Schema Enhancements & Relaxed CHECK Constraints for Portal Staff Writes
-- -----------------------------------------------------------------------------

-- Optional job_id on candidates & interviews for direct relational linking
ALTER TABLE public.candidates
  ADD COLUMN IF NOT EXISTS job_id uuid REFERENCES public.jobs(id) ON DELETE SET NULL;

UPDATE public.candidates c
SET job_id = j.id
FROM public.jobs j
WHERE c.job_id IS NULL
  AND c.job_code IS NOT NULL
  AND lower(c.job_code) = lower(j.job_code);

ALTER TABLE public.interviews
  ADD COLUMN IF NOT EXISTS job_id uuid REFERENCES public.jobs(id) ON DELETE SET NULL;

-- Expand candidates.registration_source CHECK to support 'vendor' submissions
ALTER TABLE public.candidates DROP CONSTRAINT IF EXISTS candidates_registration_source_check;
ALTER TABLE public.candidates
  ADD CONSTRAINT candidates_registration_source_check
  CHECK (registration_source IN ('self_registered', 'admin_added', 'referral', 'vendor'));

-- Relax activity_logs.action_type CHECK so all portal workflow actions persist cleanly
ALTER TABLE public.activity_logs DROP CONSTRAINT IF EXISTS activity_logs_action_type_check;
ALTER TABLE public.activity_logs
  ADD CONSTRAINT activity_logs_action_type_check
  CHECK (action_type IN (
    'company_added', 'escalation_created', 'interview_completed',
    'candidate_rejected', 'self_registered', 'interview_rated',
    'vendor_submission', 'vendor_assignment', 'vendor_recruiter_added',
    'vendor_status_update', 'interview_scheduled', 'follow_up_created'
  ));

-- Allow general/recruiter follow-ups without requiring entity_id and add optional priority
ALTER TABLE public.follow_ups
  ALTER COLUMN entity_id DROP NOT NULL;

ALTER TABLE public.follow_ups
  ADD COLUMN IF NOT EXISTS priority text NOT NULL DEFAULT 'blue';

ALTER TABLE public.follow_ups DROP CONSTRAINT IF EXISTS follow_ups_entity_type_check;
ALTER TABLE public.follow_ups
  ADD CONSTRAINT follow_ups_entity_type_check
  CHECK (entity_type IN ('candidate', 'company', 'escalation', 'job', 'general'));

-- -----------------------------------------------------------------------------
-- 3. RLS Policies for Vendor Recruiter Self-Profile & Activity Updates
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "Vendor Recruiter updates activity_logs" ON public.activity_logs;
CREATE POLICY "Vendor Recruiter updates activity_logs" ON public.activity_logs
  FOR UPDATE TO authenticated
  USING (public.my_role() IN ('Vendor', 'Vendor Recruiter'))
  WITH CHECK (public.my_role() IN ('Vendor', 'Vendor Recruiter'));

GRANT UPDATE ON public.activity_logs TO authenticated;
GRANT INSERT, UPDATE, SELECT ON public.vendor_users TO authenticated;
GRANT UPDATE ON public.vendors TO authenticated;

COMMIT;

NOTIFY pgrst, 'reload schema';
