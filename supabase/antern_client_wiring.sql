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

-- Link the demo client to the first company. Link real clients with link_client (see access_rules.sql):
-- the company name in a profile is typed by the client, so it must not decide which data they see.
UPDATE public.client_profiles cp
SET company_id = (SELECT c.id FROM public.companies c ORDER BY c.created_at ASC LIMIT 1)
WHERE cp.company_id IS NULL
  AND cp.id = (SELECT a.id FROM public.accounts a WHERE a.email = 'client@company.com');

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

-- Who may read and change these tables is in access_rules.sql. Run that file last.

COMMIT;

NOTIFY pgrst, 'reload schema';
