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

-- Who may read and change these tables is in access_rules.sql. Run that file last.

COMMIT;

NOTIFY pgrst, 'reload schema';
