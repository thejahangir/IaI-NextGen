-- =============================================================================
-- IamInterviewed (IaI) Database Schema
-- Idempotent PostgreSQL / Supabase Migration
-- =============================================================================

-- Enable pgcrypto / uuid generation
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. IAI Users (SuperAdmin / internal platform users)
CREATE TABLE IF NOT EXISTS public.iai_users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name text NOT NULL,
  email text NOT NULL UNIQUE,
  phone text,
  role text NOT NULL CHECK (role IN ('super_admin', 'coordinator', 'account_manager')),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 2. Cities
CREATE TABLE IF NOT EXISTS public.cities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  state text NOT NULL,
  country text NOT NULL,
  description text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT cities_name_country_unique UNIQUE (name, country)
);

-- 3. Skills
CREATE TABLE IF NOT EXISTS public.skills (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  category text NOT NULL CHECK (category IN ('Frontend', 'Backend', 'Full Stack', 'DevOps', 'Data/AI', 'QA', 'Mobile')),
  description text,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 4. Companies
CREATE TABLE IF NOT EXISTS public.companies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  industry text NOT NULL,
  email text,
  interviews_allowed integer NOT NULL DEFAULT 50,
  city_id uuid REFERENCES public.cities(id) ON DELETE SET NULL,
  account_manager_id uuid REFERENCES public.iai_users(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'onboarding', 'inactive')),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 5. Candidates
CREATE TABLE IF NOT EXISTS public.candidates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name text NOT NULL,
  email text NOT NULL UNIQUE,
  phone text,
  primary_skill_id uuid REFERENCES public.skills(id) ON DELETE SET NULL,
  city_id uuid REFERENCES public.cities(id) ON DELETE SET NULL,
  experience_years numeric(4, 1) NOT NULL DEFAULT 0,
  registration_source text NOT NULL DEFAULT 'admin_added' CHECK (registration_source IN ('self_registered', 'admin_added', 'referral')),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'rejected', 'hired', 'in_process')),
  company_id uuid REFERENCES public.companies(id) ON DELETE SET NULL,
  is_verified boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 6. Interviewers
CREATE TABLE IF NOT EXISTS public.interviewers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name text NOT NULL,
  email text NOT NULL UNIQUE,
  primary_skill_id uuid REFERENCES public.skills(id) ON DELETE SET NULL,
  city_id uuid REFERENCES public.cities(id) ON DELETE SET NULL,
  company_name text,
  experience_years integer NOT NULL DEFAULT 5,
  rating_avg numeric(3, 2) NOT NULL DEFAULT 0.00,
  total_interviews integer NOT NULL DEFAULT 0,
  is_available boolean NOT NULL DEFAULT true,
  is_verified boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 7. Interviews
CREATE TABLE IF NOT EXISTS public.interviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  candidate_id uuid NOT NULL REFERENCES public.candidates(id) ON DELETE CASCADE,
  interviewer_id uuid REFERENCES public.interviewers(id) ON DELETE SET NULL,
  company_id uuid REFERENCES public.companies(id) ON DELETE SET NULL,
  skill_id uuid REFERENCES public.skills(id) ON DELETE SET NULL,
  scheduled_at timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'completed', 'cancelled', 'no_show')),
  rating integer CHECK (rating IS NULL OR (rating >= 1 AND rating <= 5)),
  feedback text,
  meeting_link text,
  rated_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 8. Client Escalations
CREATE TABLE IF NOT EXISTS public.client_escalations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  interview_id uuid REFERENCES public.interviews(id) ON DELETE SET NULL,
  title text NOT NULL,
  description text,
  severity text NOT NULL DEFAULT 'medium' CHECK (severity IN ('low', 'medium', 'high', 'critical')),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'resolved')),
  assigned_to uuid REFERENCES public.iai_users(id) ON DELETE SET NULL,
  follow_up_date date,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 9. Follow-ups
CREATE TABLE IF NOT EXISTS public.follow_ups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  entity_type text NOT NULL CHECK (entity_type IN ('candidate', 'company', 'escalation')),
  entity_id uuid NOT NULL,
  title text NOT NULL,
  notes text,
  due_date date NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'completed')),
  assigned_to uuid REFERENCES public.iai_users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 10. Activity Logs
CREATE TABLE IF NOT EXISTS public.activity_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  action_type text NOT NULL CHECK (action_type IN ('company_added', 'escalation_created', 'interview_completed', 'candidate_rejected', 'self_registered', 'interview_rated')),
  description text NOT NULL,
  entity_id uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- =============================================================================
-- Indexes (created_at, scheduled_at, status, and foreign keys)
-- =============================================================================

CREATE INDEX IF NOT EXISTS idx_iai_users_created_at ON public.iai_users (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_iai_users_role ON public.iai_users (role);

CREATE INDEX IF NOT EXISTS idx_cities_country ON public.cities (country);

CREATE INDEX IF NOT EXISTS idx_skills_category ON public.skills (category);

CREATE INDEX IF NOT EXISTS idx_companies_city_id ON public.companies (city_id);
CREATE INDEX IF NOT EXISTS idx_companies_account_manager_id ON public.companies (account_manager_id);
CREATE INDEX IF NOT EXISTS idx_companies_status ON public.companies (status);
CREATE INDEX IF NOT EXISTS idx_companies_created_at ON public.companies (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_candidates_primary_skill_id ON public.candidates (primary_skill_id);
CREATE INDEX IF NOT EXISTS idx_candidates_city_id ON public.candidates (city_id);
CREATE INDEX IF NOT EXISTS idx_candidates_company_id ON public.candidates (company_id);
CREATE INDEX IF NOT EXISTS idx_candidates_status ON public.candidates (status);
CREATE INDEX IF NOT EXISTS idx_candidates_registration_source ON public.candidates (registration_source);
CREATE INDEX IF NOT EXISTS idx_candidates_created_at ON public.candidates (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_interviewers_primary_skill_id ON public.interviewers (primary_skill_id);
CREATE INDEX IF NOT EXISTS idx_interviewers_city_id ON public.interviewers (city_id);
CREATE INDEX IF NOT EXISTS idx_interviewers_is_available ON public.interviewers (is_available);
CREATE INDEX IF NOT EXISTS idx_interviewers_created_at ON public.interviewers (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_interviews_candidate_id ON public.interviews (candidate_id);
CREATE INDEX IF NOT EXISTS idx_interviews_interviewer_id ON public.interviews (interviewer_id);
CREATE INDEX IF NOT EXISTS idx_interviews_company_id ON public.interviews (company_id);
CREATE INDEX IF NOT EXISTS idx_interviews_skill_id ON public.interviews (skill_id);
CREATE INDEX IF NOT EXISTS idx_interviews_scheduled_at ON public.interviews (scheduled_at DESC);
CREATE INDEX IF NOT EXISTS idx_interviews_rated_at ON public.interviews (rated_at DESC);
CREATE INDEX IF NOT EXISTS idx_interviews_status ON public.interviews (status);
CREATE INDEX IF NOT EXISTS idx_interviews_created_at ON public.interviews (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_client_escalations_company_id ON public.client_escalations (company_id);
CREATE INDEX IF NOT EXISTS idx_client_escalations_interview_id ON public.client_escalations (interview_id);
CREATE INDEX IF NOT EXISTS idx_client_escalations_assigned_to ON public.client_escalations (assigned_to);
CREATE INDEX IF NOT EXISTS idx_client_escalations_status ON public.client_escalations (status);
CREATE INDEX IF NOT EXISTS idx_client_escalations_created_at ON public.client_escalations (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_follow_ups_entity ON public.follow_ups (entity_type, entity_id);
CREATE INDEX IF NOT EXISTS idx_follow_ups_assigned_to ON public.follow_ups (assigned_to);
CREATE INDEX IF NOT EXISTS idx_follow_ups_due_date ON public.follow_ups (due_date);
CREATE INDEX IF NOT EXISTS idx_follow_ups_status ON public.follow_ups (status);
CREATE INDEX IF NOT EXISTS idx_follow_ups_created_at ON public.follow_ups (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_activity_logs_action_type ON public.activity_logs (action_type);
CREATE INDEX IF NOT EXISTS idx_activity_logs_entity_id ON public.activity_logs (entity_id);
CREATE INDEX IF NOT EXISTS idx_activity_logs_created_at ON public.activity_logs (created_at DESC);

-- =============================================================================
-- Row Level Security (RLS)
-- NOTE: Permissive RLS policies below are intended for local prototype
-- development only. Tighten them with Supabase Auth (`auth.uid()`) and strict
-- role-based policies before deploying to production.
-- =============================================================================

ALTER TABLE public.iai_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.skills ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.companies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.candidates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.interviewers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.interviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.client_escalations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.follow_ups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activity_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Prototype allow all on iai_users" ON public.iai_users;
CREATE POLICY "Prototype allow all on iai_users" ON public.iai_users FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Prototype allow all on cities" ON public.cities;
CREATE POLICY "Prototype allow all on cities" ON public.cities FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Prototype allow all on skills" ON public.skills;
CREATE POLICY "Prototype allow all on skills" ON public.skills FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Prototype allow all on companies" ON public.companies;
CREATE POLICY "Prototype allow all on companies" ON public.companies FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Prototype allow all on candidates" ON public.candidates;
CREATE POLICY "Prototype allow all on candidates" ON public.candidates FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Prototype allow all on interviewers" ON public.interviewers;
CREATE POLICY "Prototype allow all on interviewers" ON public.interviewers FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Prototype allow all on interviews" ON public.interviews;
CREATE POLICY "Prototype allow all on interviews" ON public.interviews FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Prototype allow all on client_escalations" ON public.client_escalations;
CREATE POLICY "Prototype allow all on client_escalations" ON public.client_escalations FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Prototype allow all on follow_ups" ON public.follow_ups;
CREATE POLICY "Prototype allow all on follow_ups" ON public.follow_ups FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Prototype allow all on activity_logs" ON public.activity_logs;
CREATE POLICY "Prototype allow all on activity_logs" ON public.activity_logs FOR ALL USING (true) WITH CHECK (true);
