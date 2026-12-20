-- =============================================================================
-- IamInterviewed (IaI) SuperAdmin Complete Database Wiring
-- Run in the Supabase SQL Editor AFTER schema.sql, seed.sql, jobs.sql,
-- applications.sql, auth.sql, interviews.sql, roles_schema.sql, roles_seed.sql.
-- Safe to run multiple times (idempotent).
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- 1. Countries (replaces MOCK_COUNTRIES in SuperAdminCity.tsx)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.countries (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name       text NOT NULL UNIQUE,
  code       text NOT NULL UNIQUE,
  flag_url   text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.countries (name, code, flag_url) VALUES
  ('India',                'IN', 'https://flagcdn.com/w40/in.png'),
  ('United States',        'US', 'https://flagcdn.com/w40/us.png'),
  ('United Kingdom',       'GB', 'https://flagcdn.com/w40/gb.png'),
  ('Canada',               'CA', 'https://flagcdn.com/w40/ca.png'),
  ('Germany',              'DE', 'https://flagcdn.com/w40/de.png'),
  ('Singapore',            'SG', 'https://flagcdn.com/w40/sg.png'),
  ('Australia',            'AU', 'https://flagcdn.com/w40/au.png'),
  ('United Arab Emirates', 'AE', 'https://flagcdn.com/w40/ae.png'),
  ('Netherlands',          'NL', 'https://flagcdn.com/w40/nl.png'),
  ('France',               'FR', 'https://flagcdn.com/w40/fr.png'),
  ('Japan',                'JP', 'https://flagcdn.com/w40/jp.png'),
  ('Ireland',              'IE', 'https://flagcdn.com/w40/ie.png'),
  ('Sweden',               'SE', 'https://flagcdn.com/w40/se.png'),
  ('Switzerland',          'CH', 'https://flagcdn.com/w40/ch.png'),
  ('Israel',               'IL', 'https://flagcdn.com/w40/il.png'),
  ('Poland',               'PL', 'https://flagcdn.com/w40/pl.png'),
  ('Brazil',               'BR', 'https://flagcdn.com/w40/br.png'),
  ('South Africa',         'ZA', 'https://flagcdn.com/w40/za.png'),
  ('New Zealand',          'NZ', 'https://flagcdn.com/w40/nz.png'),
  ('South Korea',          'KR', 'https://flagcdn.com/w40/kr.png')
ON CONFLICT (name) DO NOTHING;

-- -----------------------------------------------------------------------------
-- 2. Secondary Skills & Topics (replaces local state in SuperAdminSecondarySkills.tsx)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.secondary_skills (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  primary_skill_id uuid NOT NULL REFERENCES public.skills(id) ON DELETE CASCADE,
  name             text NOT NULL,
  description      text NOT NULL DEFAULT '',
  created_at       timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT secondary_skills_unique UNIQUE (primary_skill_id, name)
);

CREATE TABLE IF NOT EXISTS public.secondary_skill_topics (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  secondary_skill_id uuid NOT NULL REFERENCES public.secondary_skills(id) ON DELETE CASCADE,
  name               text NOT NULL,
  description        text NOT NULL DEFAULT '',
  created_at         timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT secondary_skill_topics_unique UNIQUE (secondary_skill_id, name)
);

INSERT INTO public.secondary_skills (primary_skill_id, name, description)
SELECT s.id, v.name, v.description
FROM (VALUES
  ('React',         'React Hooks',       'Advanced hook patterns, custom hooks, and memoization'),
  ('React',         'Redux Toolkit',     'Predictable state containers, RTK Query, and slices'),
  ('Next.js',       'App Router',        'React Server Components, layouts, and streaming SSR'),
  ('Node.js',       'Express.js',        'REST middleware, routing, and error handling pipelines'),
  ('Node.js',       'NestJS',            'Modular TypeScript microservices and dependency injection'),
  ('Python',        'FastAPI',           'Async Python APIs with Pydantic validation and OpenAPI'),
  ('Python',        'Django',            'Full-featured ORM, auth, and enterprise web backend'),
  ('Java',          'Spring Boot',       'Production Spring microservices, JPA, and REST services'),
  ('AWS',           'ECS & Lambda',      'Container orchestration and serverless event compute'),
  ('Kubernetes',    'Helm & Ingress',    'Declarative chart releases and cluster traffic routing'),
  ('QA Automation', 'Playwright',        'Cross-browser end-to-end verification and trace debugging'),
  ('AI/ML',         'RAG & LangChain',   'Retrieval-augmented generation and LLM orchestration')
) AS v (primary_name, name, description)
JOIN public.skills s ON s.name = v.primary_name
ON CONFLICT (primary_skill_id, name) DO NOTHING;

INSERT INTO public.secondary_skill_topics (secondary_skill_id, name, description)
SELECT ss.id, t.name, t.description
FROM (VALUES
  ('React Hooks', 'useEffect Lifecycle',  'Dependency arrays, cleanup functions, and race condition guards'),
  ('React Hooks', 'useMemo & useCallback','Preventing unnecessary re-renders in complex trees'),
  ('FastAPI',     'Dependency Injection', 'Composable Depends() chains for auth and DB sessions'),
  ('Spring Boot', 'Spring Data JPA',      'Query tuning, N+1 prevention, and transaction boundaries')
) AS t (secondary_name, name, description)
JOIN public.secondary_skills ss ON ss.name = t.secondary_name
ON CONFLICT (secondary_skill_id, name) DO NOTHING;

-- -----------------------------------------------------------------------------
-- 3. Job Vendors Join Table (wires SuperAdminPostJob "Add Vendors" modal)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.job_vendors (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id     uuid NOT NULL REFERENCES public.jobs(id) ON DELETE CASCADE,
  vendor_id  uuid NOT NULL REFERENCES public.vendors(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT job_vendors_unique UNIQUE (job_id, vendor_id)
);

INSERT INTO public.job_vendors (job_id, vendor_id)
SELECT j.id, v.id
FROM public.jobs j
JOIN public.vendors v ON v.company_id = j.company_id
ON CONFLICT (job_id, vendor_id) DO NOTHING;

-- -----------------------------------------------------------------------------
-- 4. Unified Audit / Status History (replaces all mockHistoryData arrays)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.audit_history (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  entity_type    text NOT NULL CHECK (entity_type IN ('escalation', 'interview', 'follow_up', 'candidate', 'job')),
  entity_id      uuid NOT NULL,
  status_label   text NOT NULL DEFAULT '',
  follow_up_date date,
  notes          text NOT NULL DEFAULT '',
  actor_name     text NOT NULL DEFAULT 'SuperAdmin',
  created_at     timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_audit_history_entity ON public.audit_history (entity_type, entity_id, created_at DESC);

INSERT INTO public.audit_history (entity_type, entity_id, status_label, follow_up_date, notes, actor_name, created_at)
SELECT 'escalation', e.id, initcap(replace(e.status, '_', ' ')), e.follow_up_date,
       coalesce(nullif(e.description, ''), e.title), 'Account Manager', e.created_at
FROM public.client_escalations e
WHERE NOT EXISTS (
  SELECT 1 FROM public.audit_history h WHERE h.entity_type = 'escalation' AND h.entity_id = e.id
);

INSERT INTO public.audit_history (entity_type, entity_id, status_label, follow_up_date, notes, actor_name, created_at)
SELECT 'follow_up', f.id, initcap(f.status), f.due_date,
       coalesce(nullif(f.notes, ''), f.title), 'SuperAdmin Coordinator', f.created_at
FROM public.follow_ups f
WHERE NOT EXISTS (
  SELECT 1 FROM public.audit_history h WHERE h.entity_type = 'follow_up' AND h.entity_id = f.id
);

INSERT INTO public.audit_history (entity_type, entity_id, status_label, follow_up_date, notes, actor_name, created_at)
SELECT 'interview', i.id, initcap(replace(i.status, '_', ' ')), i.scheduled_at::date,
       coalesce(nullif(i.feedback, ''), 'Interview scheduled with candidate and panelist.'), 'Platform Coordinator', i.created_at
FROM public.interviews i
WHERE NOT EXISTS (
  SELECT 1 FROM public.audit_history h WHERE h.entity_type = 'interview' AND h.entity_id = i.id
);

INSERT INTO public.audit_history (entity_type, entity_id, status_label, follow_up_date, notes, actor_name, created_at)
SELECT 'candidate', c.id, initcap(replace(c.status, '_', ' ')), c.created_at::date,
       'Candidate profile added via ' || replace(c.registration_source, '_', ' ') || '.', 'IAI Operations', c.created_at
FROM public.candidates c
WHERE NOT EXISTS (
  SELECT 1 FROM public.audit_history h WHERE h.entity_type = 'candidate' AND h.entity_id = c.id
);

-- -----------------------------------------------------------------------------
-- 5. Missing Operational Columns on Existing Tables
-- -----------------------------------------------------------------------------
ALTER TABLE public.companies
  ADD COLUMN IF NOT EXISTS contract_start date,
  ADD COLUMN IF NOT EXISTS contract_end   date;

UPDATE public.companies
SET contract_start = coalesce(contract_start, created_at::date),
    contract_end   = coalesce(contract_end, (created_at + interval '1 year')::date)
WHERE contract_start IS NULL OR contract_end IS NULL;

ALTER TABLE public.candidates
  ADD COLUMN IF NOT EXISTS notice_period    text NOT NULL DEFAULT '30 Days',
  ADD COLUMN IF NOT EXISTS job_code         text,
  ADD COLUMN IF NOT EXISTS vendor_source    text NOT NULL DEFAULT 'Direct Source',
  ADD COLUMN IF NOT EXISTS recruiter_name   text,
  ADD COLUMN IF NOT EXISTS payment_bypassed boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS bypass_reason    text,
  ADD COLUMN IF NOT EXISTS bypassed_at      timestamptz;

WITH numbered AS (
  SELECT id, 'JC-' || (1001 + ((row_number() OVER (ORDER BY created_at DESC) - 1) % 8))::text AS jc
  FROM public.candidates
)
UPDATE public.candidates c
SET job_code = coalesce(c.job_code, n.jc)
FROM numbered n
WHERE c.id = n.id AND c.job_code IS NULL;

ALTER TABLE public.interviews
  ADD COLUMN IF NOT EXISTS edit_locked          boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS is_genuine           boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS recommend_next_round boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS follow_up_date       date,
  ADD COLUMN IF NOT EXISTS recording_url        text;

ALTER TABLE public.client_escalations
  ADD COLUMN IF NOT EXISTS job_id   uuid REFERENCES public.jobs(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS job_code text;

UPDATE public.client_escalations ce
SET job_id = j.id,
    job_code = j.job_code
FROM public.jobs j
WHERE ce.job_id IS NULL AND j.company_id = ce.company_id;

ALTER TABLE public.interviewer_availability
  ADD COLUMN IF NOT EXISTS interviewer_id uuid REFERENCES public.interviewers(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS notes          text NOT NULL DEFAULT '';

-- Link/seed availability slots for panelists if none exist yet
INSERT INTO public.interviewer_availability (interviewer_id, available_date, time_slot, notes)
SELECT v.id, current_date + s.day_offset, s.slot, 'Verified panel slot'
FROM (
  SELECT id, row_number() OVER (ORDER BY created_at) AS rn FROM public.interviewers LIMIT 8
) v
JOIN (VALUES
  (1, 1, '10:00 AM - 11:00 AM'),
  (2, 1, '11:00 AM - 12:00 PM'),
  (3, 2, '02:00 PM - 03:00 PM'),
  (4, 2, '03:00 PM - 04:00 PM'),
  (5, 3, '10:00 AM - 11:00 AM'),
  (6, 3, '04:00 PM - 05:00 PM'),
  (7, 4, '11:00 AM - 12:00 PM'),
  (8, 5, '02:00 PM - 03:00 PM')
) AS s (rn, day_offset, slot) ON v.rn = s.rn
WHERE NOT EXISTS (
  SELECT 1 FROM public.interviewer_availability a WHERE a.interviewer_id = v.id
);

ALTER TABLE public.activity_logs
  ADD COLUMN IF NOT EXISTS is_read boolean NOT NULL DEFAULT false;

ALTER TABLE public.accounts
  ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT true;

ALTER TABLE public.iai_users
  ADD COLUMN IF NOT EXISTS city       text NOT NULL DEFAULT 'Bengaluru',
  ADD COLUMN IF NOT EXISTS department text NOT NULL DEFAULT 'Platform Administration';

-- -----------------------------------------------------------------------------
-- 6. Grants & RLS Policies for New Tables and SuperAdmin Management
-- -----------------------------------------------------------------------------
DO $$
DECLARE tbl text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY['countries', 'secondary_skills', 'secondary_skill_topics', 'job_vendors', 'audit_history']
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', tbl);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO authenticated', tbl);
    EXECUTE format('GRANT ALL ON public.%I TO service_role', tbl);
  END LOOP;
END $$;

DROP POLICY IF EXISTS "Signed in read countries" ON public.countries;
CREATE POLICY "Signed in read countries" ON public.countries FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "SuperAdmin manages countries" ON public.countries;
CREATE POLICY "SuperAdmin manages countries" ON public.countries FOR ALL TO authenticated
  USING ((SELECT public.my_role()) = 'SuperAdmin') WITH CHECK ((SELECT public.my_role()) = 'SuperAdmin');

DROP POLICY IF EXISTS "Signed in read secondary_skills" ON public.secondary_skills;
CREATE POLICY "Signed in read secondary_skills" ON public.secondary_skills FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "SuperAdmin manages secondary_skills" ON public.secondary_skills;
CREATE POLICY "SuperAdmin manages secondary_skills" ON public.secondary_skills FOR ALL TO authenticated
  USING ((SELECT public.my_role()) = 'SuperAdmin') WITH CHECK ((SELECT public.my_role()) = 'SuperAdmin');

DROP POLICY IF EXISTS "Signed in read secondary_skill_topics" ON public.secondary_skill_topics;
CREATE POLICY "Signed in read secondary_skill_topics" ON public.secondary_skill_topics FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "SuperAdmin manages secondary_skill_topics" ON public.secondary_skill_topics;
CREATE POLICY "SuperAdmin manages secondary_skill_topics" ON public.secondary_skill_topics FOR ALL TO authenticated
  USING ((SELECT public.my_role()) = 'SuperAdmin') WITH CHECK ((SELECT public.my_role()) = 'SuperAdmin');

DROP POLICY IF EXISTS "Staff manages job_vendors" ON public.job_vendors;
CREATE POLICY "Staff manages job_vendors" ON public.job_vendors FOR ALL TO authenticated
  USING (public.is_portal_staff()) WITH CHECK (public.is_portal_staff());

DROP POLICY IF EXISTS "Staff manages audit_history" ON public.audit_history;
CREATE POLICY "Staff manages audit_history" ON public.audit_history FOR ALL TO authenticated
  USING (public.is_portal_staff()) WITH CHECK (public.is_portal_staff());

DROP POLICY IF EXISTS "SuperAdmin manages accounts" ON public.accounts;
CREATE POLICY "SuperAdmin manages accounts" ON public.accounts FOR ALL TO authenticated
  USING ((SELECT public.my_role()) = 'SuperAdmin') WITH CHECK ((SELECT public.my_role()) = 'SuperAdmin');

GRANT UPDATE, DELETE ON public.accounts TO authenticated;

COMMIT;

NOTIFY pgrst, 'reload schema';
