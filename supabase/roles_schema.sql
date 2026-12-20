-- =============================================================================
-- IamInterviewed (IaI) Extended Schema & RLS for All 8 User Roles
-- Run in Supabase SQL Editor AFTER schema.sql, seed.sql, jobs.sql,
-- applications.sql, auth.sql, and interviews.sql. Run access_rules.sql last.
-- Safe to run multiple times (idempotent).
-- =============================================================================

BEGIN;

-- =============================================================================
-- 1. Role-Specific Domain Tables
-- =============================================================================

-- Client / Organization Departments
CREATE TABLE IF NOT EXISTS public.company_departments (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id  uuid REFERENCES public.companies(id) ON DELETE CASCADE,
  name        text NOT NULL,
  description text NOT NULL DEFAULT '',
  created_at  timestamptz NOT NULL DEFAULT now()
);

-- Client / Recruiter Designations
CREATE TABLE IF NOT EXISTS public.company_designations (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id  uuid REFERENCES public.companies(id) ON DELETE CASCADE,
  name        text NOT NULL,
  description text NOT NULL DEFAULT '',
  created_at  timestamptz NOT NULL DEFAULT now()
);

-- Client / Recruiter Domains (Industry Verticals)
CREATE TABLE IF NOT EXISTS public.company_domains (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id  uuid REFERENCES public.companies(id) ON DELETE CASCADE,
  name        text NOT NULL,
  description text NOT NULL DEFAULT '',
  created_at  timestamptz NOT NULL DEFAULT now()
);

-- Client Sub-Users
CREATE TABLE IF NOT EXISTS public.company_sub_users (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id   uuid REFERENCES public.companies(id) ON DELETE CASCADE,
  full_name    text NOT NULL,
  email        text NOT NULL,
  role         text NOT NULL DEFAULT 'Standard User',
  department   text NOT NULL DEFAULT 'Engineering',
  location     text NOT NULL DEFAULT 'Bengaluru',
  reporting_to text NOT NULL DEFAULT '',
  created_at   timestamptz NOT NULL DEFAULT now()
);

-- Client Vendors (Staffing / Partner Agencies)
CREATE TABLE IF NOT EXISTS public.vendors (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id     uuid REFERENCES public.companies(id) ON DELETE CASCADE,
  name           text NOT NULL,
  email          text NOT NULL,
  phone          text NOT NULL DEFAULT '',
  contract_start date,
  contract_end   date,
  created_at     timestamptz NOT NULL DEFAULT now()
);

-- Vendor Users (Recruiters belonging to a Vendor agency)
CREATE TABLE IF NOT EXISTS public.vendor_users (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  vendor_id       uuid REFERENCES public.vendors(id) ON DELETE CASCADE,
  full_name       text NOT NULL,
  email           text NOT NULL,
  phone           text NOT NULL DEFAULT '',
  assigned_job_id uuid REFERENCES public.jobs(id) ON DELETE SET NULL,
  created_at      timestamptz NOT NULL DEFAULT now()
);

-- Company Interview Panels
CREATE TABLE IF NOT EXISTS public.company_panels (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id     uuid REFERENCES public.companies(id) ON DELETE CASCADE,
  full_name      text NOT NULL,
  email          text NOT NULL,
  phone          text NOT NULL DEFAULT '',
  primary_skills text NOT NULL DEFAULT '',
  city           text NOT NULL DEFAULT '',
  experience     text NOT NULL DEFAULT '',
  created_at     timestamptz NOT NULL DEFAULT now()
);

-- Client Company Profile (1 per client account or shared demo profile)
CREATE TABLE IF NOT EXISTS public.client_profiles (
  id                    uuid PRIMARY KEY REFERENCES public.accounts(id) ON DELETE CASCADE,
  company_name          text NOT NULL DEFAULT '',
  mobile                text NOT NULL DEFAULT '',
  website               text NOT NULL DEFAULT '',
  contact_person_name   text NOT NULL DEFAULT '',
  contact_person_mobile text NOT NULL DEFAULT '',
  contact_person_email  text NOT NULL DEFAULT '',
  address               text NOT NULL DEFAULT '',
  updated_at            timestamptz NOT NULL DEFAULT now()
);

-- Interviewer Personal Info
CREATE TABLE IF NOT EXISTS public.interviewer_profiles (
  id          uuid PRIMARY KEY REFERENCES public.accounts(id) ON DELETE CASCADE,
  city        text NOT NULL DEFAULT '',
  experience  text NOT NULL DEFAULT '',
  mobile      text NOT NULL DEFAULT '',
  address     text NOT NULL DEFAULT '',
  resume_name text,
  updated_at  timestamptz NOT NULL DEFAULT now()
);

-- Interviewer Skill Profiles (InterviewerProfile page)
CREATE TABLE IF NOT EXISTS public.interviewer_skill_profiles (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id       uuid REFERENCES public.accounts(id) ON DELETE CASCADE,
  profile_name     text NOT NULL,
  primary_skill    text NOT NULL,
  secondary_skills text[] NOT NULL DEFAULT '{}',
  interviews_count integer NOT NULL DEFAULT 0,
  created_at       timestamptz NOT NULL DEFAULT now()
);

-- Interviewer Availability Slots (InterviewerSchedule page)
CREATE TABLE IF NOT EXISTS public.interviewer_availability (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id     uuid REFERENCES public.accounts(id) ON DELETE CASCADE,
  available_date date NOT NULL,
  time_slot      text NOT NULL,
  created_at     timestamptz NOT NULL DEFAULT now()
);

-- Candidate Profile Views (CandidateViewedProfiles page)
CREATE TABLE IF NOT EXISTS public.candidate_profile_views (
  id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  candidate_account_id uuid REFERENCES public.accounts(id) ON DELETE CASCADE,
  company_name         text NOT NULL,
  designation          text NOT NULL,
  job_code             text NOT NULL DEFAULT '',
  has_access           boolean NOT NULL DEFAULT false,
  viewed_at            timestamptz NOT NULL DEFAULT now()
);

-- Job Interview Process Rounds (SuperAdmin & AnternRecruiter InterviewProcess pages)
CREATE TABLE IF NOT EXISTS public.interview_processes (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id       uuid REFERENCES public.jobs(id) ON DELETE CASCADE,
  round_number integer NOT NULL DEFAULT 1,
  round_name   text NOT NULL,
  round_type   text NOT NULL DEFAULT 'Technical',
  description  text NOT NULL DEFAULT '',
  created_at   timestamptz NOT NULL DEFAULT now()
);

-- =============================================================================
-- 2. Indexes
-- =============================================================================
CREATE INDEX IF NOT EXISTS idx_company_departments_company ON public.company_departments (company_id);
CREATE INDEX IF NOT EXISTS idx_company_designations_company ON public.company_designations (company_id);
CREATE INDEX IF NOT EXISTS idx_company_domains_company ON public.company_domains (company_id);
CREATE INDEX IF NOT EXISTS idx_company_sub_users_company ON public.company_sub_users (company_id);
CREATE INDEX IF NOT EXISTS idx_vendors_company ON public.vendors (company_id);
CREATE INDEX IF NOT EXISTS idx_vendor_users_vendor ON public.vendor_users (vendor_id);
CREATE INDEX IF NOT EXISTS idx_company_panels_company ON public.company_panels (company_id);
CREATE INDEX IF NOT EXISTS idx_interviewer_skill_profiles_account ON public.interviewer_skill_profiles (account_id);
CREATE INDEX IF NOT EXISTS idx_interviewer_availability_account ON public.interviewer_availability (account_id, available_date);
CREATE INDEX IF NOT EXISTS idx_candidate_profile_views_account ON public.candidate_profile_views (candidate_account_id, viewed_at DESC);
CREATE INDEX IF NOT EXISTS idx_interview_processes_job ON public.interview_processes (job_id, round_number);

-- =============================================================================
-- 3. Grants & RLS Policies Across All 8 Roles
-- =============================================================================

DO $$
DECLARE tbl text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'company_departments', 'company_designations', 'company_domains',
    'company_sub_users', 'vendors', 'vendor_users', 'company_panels',
    'client_profiles', 'interviewer_profiles', 'interviewer_skill_profiles',
    'interviewer_availability', 'candidate_profile_views', 'interview_processes'
  ]
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', tbl);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO authenticated', tbl);
    EXECUTE format('GRANT ALL ON public.%I TO service_role', tbl);
    EXECUTE format('DROP POLICY IF EXISTS "Authenticated role access" ON public.%I', tbl);
  END LOOP;
END $$;

-- Signed-in non-candidate portal roles helper
CREATE OR REPLACE FUNCTION public.is_portal_staff()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT coalesce(public.my_role() IN (
    'SuperAdmin', 'Account Manager', 'Antern Recruiter',
    'Antern Client', 'Vendor', 'Vendor Recruiter'
  ), false)
$$;

REVOKE ALL ON FUNCTION public.is_portal_staff() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_portal_staff() TO authenticated;

-- Who may read and change these tables is in access_rules.sql. Run that file last.

COMMIT;

NOTIFY pgrst, 'reload schema';
