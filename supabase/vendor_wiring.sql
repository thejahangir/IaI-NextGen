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

-- Link existing vendor accounts (matched by email, and the first vendor for the demo account)
UPDATE public.vendors v
SET account_id = a.id
FROM public.accounts a
WHERE v.account_id IS NULL
  AND lower(a.email) = lower(v.email)
  AND a.role = 'Vendor';

UPDATE public.vendors v
SET account_id = (SELECT a.id FROM public.accounts a WHERE a.role = 'Vendor' AND a.email = 'vendor@agency.com')
WHERE v.account_id IS NULL
  AND v.id = (SELECT v2.id FROM public.vendors v2 ORDER BY v2.created_at ASC LIMIT 1);

-- Backfill candidates.vendor_id from candidates.vendor_source
UPDATE public.candidates c
SET vendor_id = v.id
FROM public.vendors v
WHERE c.vendor_id IS NULL
  AND lower(coalesce(c.vendor_source, '')) = lower(v.name);

-- Who may read and change these tables is in access_rules.sql. Run that file last.

COMMIT;

NOTIFY pgrst, 'reload schema';
