-- Real login: accounts with roles, candidate profiles, private resumes, and who may see what.
-- Run in the Supabase SQL Editor after schema.sql, seed.sql, jobs.sql and applications.sql.
-- Safe to run again. Run it again after any of those files, so that everything stays connected.
--
-- Before this file, anyone could read and change every table. After it:
--   everyone signed in   reads city and skill names
--   Candidate            own profile, resume and applications, and the open jobs
--   Account Manager,
--   Antern Recruiter     all jobs, and the people who applied
--   SuperAdmin           everything
-- access_rules.sql adds the other roles and their tables. Run it again after this file.
--
-- Everyone who registers is a Candidate. To change a role, run this here:
--   SELECT public.set_account_role('person@example.com', 'Account Manager');

BEGIN;

-- ---- Accounts ----

CREATE TABLE IF NOT EXISTS public.accounts (
  id          uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email       text NOT NULL,
  full_name   text NOT NULL CHECK (char_length(full_name) BETWEEN 1 AND 150),
  role        text NOT NULL DEFAULT 'Candidate' CHECK (role IN (
                'SuperAdmin', 'Account Manager', 'Antern Client', 'Antern Recruiter',
                'Vendor', 'Vendor Recruiter', 'Interviewer', 'Candidate')),
  created_at  timestamptz NOT NULL DEFAULT now()
);

-- The role of the person asking, or null when signed out.
CREATE OR REPLACE FUNCTION public.my_role()
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$ SELECT role FROM public.accounts WHERE id = (SELECT auth.uid()) $$;

-- Account managers and recruiters work with every job and its applicants.
CREATE OR REPLACE FUNCTION public.is_hiring_staff()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$ SELECT coalesce(public.my_role() IN ('SuperAdmin', 'Account Manager', 'Antern Recruiter'), false) $$;

ALTER TABLE public.applications ADD COLUMN IF NOT EXISTS account_id uuid REFERENCES public.accounts(id) ON DELETE CASCADE;
CREATE UNIQUE INDEX IF NOT EXISTS applications_once_per_account ON public.applications (job_id, account_id);

-- Adds an account for each new login, and follows a changed email address.
-- The name comes from the registration form. The role never does.
CREATE OR REPLACE FUNCTION public.sync_account()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  INSERT INTO public.accounts (id, email, full_name)
  VALUES (
    NEW.id,
    coalesce(NEW.email, ''),
    coalesce(nullif(left(trim(NEW.raw_user_meta_data ->> 'full_name'), 150), ''), nullif(split_part(NEW.email, '@', 1), ''), 'New user')
  )
  ON CONFLICT (id) DO UPDATE SET email = EXCLUDED.email;
  UPDATE public.applications SET candidate_email = NEW.email WHERE account_id = NEW.id AND NEW.email IS NOT NULL;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS sync_account ON auth.users;
CREATE TRIGGER sync_account AFTER INSERT OR UPDATE OF email ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.sync_account();

-- Logins made before this file.
INSERT INTO public.accounts (id, email, full_name)
SELECT id, coalesce(email, ''), coalesce(nullif(left(trim(raw_user_meta_data ->> 'full_name'), 150), ''), nullif(split_part(email, '@', 1), ''), 'New user')
FROM auth.users
ON CONFLICT (id) DO NOTHING;

-- Only for the SQL Editor: browsers cannot call it.
CREATE OR REPLACE FUNCTION public.set_account_role(person_email text, new_role text)
RETURNS text LANGUAGE plpgsql SET search_path = ''
AS $$
BEGIN
  UPDATE public.accounts SET role = new_role WHERE email = lower(trim(person_email));
  IF NOT FOUND THEN
    RAISE EXCEPTION 'No account for %. Register in the app first.', person_email;
  END IF;
  RETURN person_email || ' is now ' || new_role;
END;
$$;

-- ---- Candidate profiles ----

CREATE TABLE IF NOT EXISTS public.candidate_profiles (
  id                 uuid PRIMARY KEY DEFAULT auth.uid() REFERENCES public.accounts(id) ON DELETE CASCADE,
  mobile             text NOT NULL DEFAULT '' CHECK (char_length(mobile) <= 30),
  linkedin           text NOT NULL DEFAULT '' CHECK (char_length(linkedin) <= 200),
  github             text NOT NULL DEFAULT '' CHECK (char_length(github) <= 200),
  designation        text NOT NULL DEFAULT '' CHECK (char_length(designation) <= 150),
  experience         text NOT NULL DEFAULT '' CHECK (char_length(experience) <= 30),
  primary_skill      text NOT NULL DEFAULT '' CHECK (char_length(primary_skill) <= 60),
  skills             text[] NOT NULL DEFAULT '{}' CHECK (cardinality(skills) <= 40 AND char_length(array_to_string(skills, '')) <= 2400),
  education          text NOT NULL DEFAULT '' CHECK (char_length(education) <= 500),
  city               text NOT NULL DEFAULT '' CHECK (char_length(city) <= 100),
  current_pay        text NOT NULL DEFAULT '' CHECK (char_length(current_pay) <= 50),
  notice_period      text NOT NULL DEFAULT '' CHECK (char_length(notice_period) <= 50),
  is_confidential    boolean NOT NULL DEFAULT false,
  resume_name        text CHECK (char_length(resume_name) BETWEEN 1 AND 255),
  resume_updated_at  timestamptz
);

-- ---- Resumes: a private folder for each candidate ----

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('resumes', 'resumes', false, 5242880, ARRAY[
  'application/pdf', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'])
ON CONFLICT (id) DO UPDATE SET public = false, file_size_limit = EXCLUDED.file_size_limit, allowed_mime_types = EXCLUDED.allowed_mime_types;

-- True when staff may open this candidate: the person applied for a job and has not withdrawn.
CREATE OR REPLACE FUNCTION public.can_review_candidate(candidate text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT public.is_hiring_staff() AND EXISTS (
    SELECT 1 FROM public.applications WHERE account_id::text = candidate AND status <> 'Withdrawn')
$$;

DROP POLICY IF EXISTS "Own resume" ON storage.objects;
CREATE POLICY "Own resume" ON storage.objects FOR ALL TO authenticated
  USING (bucket_id = 'resumes' AND (storage.foldername(name))[1] = (SELECT auth.uid())::text)
  WITH CHECK (bucket_id = 'resumes' AND (storage.foldername(name))[1] = (SELECT auth.uid())::text);
DROP POLICY IF EXISTS "Staff read applicant resumes" ON storage.objects;
CREATE POLICY "Staff read applicant resumes" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'resumes' AND public.can_review_candidate((storage.foldername(name))[1]));

-- ---- Jobs as candidates see them ----

-- Open jobs, and the jobs this person applied for. It leaves out recruiter notes and company contacts.
-- It reads the tables as their owner on purpose, because candidates may not read them directly.
DROP VIEW IF EXISTS public.job_listings;
CREATE VIEW public.job_listings WITH (security_barrier = true) AS
SELECT j.* FROM (
  SELECT id, title, company_id, (SELECT name FROM public.companies c WHERE c.id = company_id) AS company_name,
         city_id, (SELECT name FROM public.cities c WHERE c.id = city_id) AS city_name,
         work_mode, job_type, skills, min_experience, max_experience, min_pay, max_pay, description, starts_on, ends_on,
         status = 'Active' AND (now() AT TIME ZONE 'Asia/Kolkata')::date BETWEEN starts_on AND ends_on AS is_open
  FROM public.jobs
) j
WHERE (SELECT auth.uid()) IS NOT NULL
  AND (j.is_open OR EXISTS (
    SELECT 1 FROM public.applications a WHERE a.job_id = j.id AND a.account_id = (SELECT auth.uid())));

-- ---- Applying ----

-- The server fills in the name, skills and rating, so nobody can send made-up ones.
CREATE OR REPLACE FUNCTION public.apply_for_job(job uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  me public.accounts;
  my_skills text[];
  my_rating numeric(2, 1);
BEGIN
  SELECT * INTO me FROM public.accounts WHERE id = auth.uid();
  IF me.role IS DISTINCT FROM 'Candidate' THEN RAISE EXCEPTION 'not_candidate'; END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.jobs j WHERE j.id = job AND j.status = 'Active'
      AND (now() AT TIME ZONE 'Asia/Kolkata')::date BETWEEN j.starts_on AND j.ends_on
  ) THEN RAISE EXCEPTION 'job_closed'; END IF;

  SELECT array_agg(DISTINCT s) INTO my_skills
  FROM public.candidate_profiles p, unnest(array_append(p.skills, p.primary_skill)) AS s
  WHERE p.id = me.id AND s <> '';
  SELECT round(avg(i.rating), 1) INTO my_rating
  FROM public.interviews i JOIN public.candidates c ON c.id = i.candidate_id
  WHERE lower(c.email) = me.email;

  INSERT INTO public.applications AS a (job_id, account_id, candidate_email, candidate_name, skills, interview_rating)
  VALUES (job, me.id, me.email, me.full_name, coalesce(my_skills, '{}'), my_rating)
  ON CONFLICT (job_id, account_id) DO UPDATE
    SET candidate_name = EXCLUDED.candidate_name, skills = EXCLUDED.skills, interview_rating = EXCLUDED.interview_rating,
        status = 'Applied', applied_at = now()
    WHERE a.status = 'Withdrawn';
  IF NOT FOUND THEN RAISE EXCEPTION 'already_applied'; END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.withdraw_application(application uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  UPDATE public.applications SET status = 'Withdrawn'
  WHERE id = application AND account_id = auth.uid() AND status IN ('Applied', 'In Review', 'Interview Scheduled');
  IF NOT FOUND THEN RAISE EXCEPTION 'status_changed'; END IF;
END;
$$;

-- ---- Who may do what ----

-- Remove every older rule, including the "Prototype" ones that were open to everyone.
DO $$
DECLARE p record;
BEGIN
  FOR p IN
    SELECT policyname, tablename FROM pg_policies WHERE schemaname = 'public' AND tablename IN (
      'accounts', 'candidate_profiles', 'applications', 'jobs', 'companies', 'cities', 'skills', 'iai_users',
      'candidates', 'interviewers', 'interviews', 'client_escalations', 'follow_ups', 'activity_logs')
  LOOP
    EXECUTE format('DROP POLICY %I ON public.%I', p.policyname, p.tablename);
  END LOOP;
END $$;

ALTER TABLE public.accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.candidate_profiles ENABLE ROW LEVEL SECURITY;

-- Signed-out visitors get nothing.
REVOKE ALL ON public.accounts, public.candidate_profiles, public.job_listings, public.applications, public.jobs,
  public.companies, public.cities, public.skills, public.iai_users, public.candidates, public.interviewers,
  public.interviews, public.client_escalations, public.follow_ups, public.activity_logs FROM anon;
REVOKE ALL ON public.accounts, public.candidate_profiles, public.job_listings, public.applications, public.jobs FROM authenticated;
REVOKE UPDATE (candidate_name, skills, interview_rating, status, applied_at) ON public.applications FROM anon, authenticated;
GRANT SELECT ON public.accounts, public.job_listings, public.applications TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.candidate_profiles, public.jobs TO authenticated;
GRANT UPDATE (status) ON public.applications TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.companies, public.cities, public.skills, public.iai_users, public.candidates,
  public.interviewers, public.interviews, public.client_escalations, public.follow_ups, public.activity_logs TO authenticated;
GRANT ALL ON public.accounts, public.candidate_profiles TO service_role;

REVOKE ALL ON FUNCTION public.my_role(), public.is_hiring_staff(), public.can_review_candidate(text), public.sync_account(),
  public.set_account_role(text, text), public.apply_for_job(uuid), public.withdraw_application(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.my_role(), public.is_hiring_staff(), public.can_review_candidate(text),
  public.apply_for_job(uuid), public.withdraw_application(uuid) TO authenticated;

CREATE POLICY "Own account" ON public.accounts FOR SELECT TO authenticated USING (id = (SELECT auth.uid()));
CREATE POLICY "SuperAdmin reads accounts" ON public.accounts FOR SELECT TO authenticated USING ((SELECT public.my_role()) = 'SuperAdmin');

CREATE POLICY "Own profile" ON public.candidate_profiles FOR ALL TO authenticated
  USING (id = (SELECT auth.uid())) WITH CHECK (id = (SELECT auth.uid()) AND (SELECT public.my_role()) = 'Candidate');
CREATE POLICY "Staff read applicant profiles" ON public.candidate_profiles FOR SELECT TO authenticated
  USING (public.can_review_candidate(id::text));

CREATE POLICY "Own applications" ON public.applications FOR SELECT TO authenticated USING (account_id = (SELECT auth.uid()));
CREATE POLICY "Staff read applications" ON public.applications FOR SELECT TO authenticated USING ((SELECT public.is_hiring_staff()));
CREATE POLICY "Staff set the status" ON public.applications FOR UPDATE TO authenticated
  USING ((SELECT public.is_hiring_staff()) AND status <> 'Withdrawn') WITH CHECK (status <> 'Withdrawn');

CREATE POLICY "Staff read jobs" ON public.jobs FOR SELECT TO authenticated USING ((SELECT public.is_hiring_staff()));
CREATE POLICY "Staff add jobs" ON public.jobs FOR INSERT TO authenticated WITH CHECK ((SELECT public.is_hiring_staff()));
CREATE POLICY "Staff edit jobs" ON public.jobs FOR UPDATE TO authenticated
  USING ((SELECT public.is_hiring_staff())) WITH CHECK ((SELECT public.is_hiring_staff()));

CREATE POLICY "Staff read companies" ON public.companies FOR SELECT TO authenticated USING ((SELECT public.is_hiring_staff()));
CREATE POLICY "Signed in read cities" ON public.cities FOR SELECT TO authenticated USING (true);
CREATE POLICY "Signed in read skills" ON public.skills FOR SELECT TO authenticated USING (true);

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['companies', 'cities', 'skills', 'iai_users', 'candidates', 'interviewers', 'interviews',
                           'client_escalations', 'follow_ups', 'activity_logs']
  LOOP
    EXECUTE format('CREATE POLICY "SuperAdmin manages" ON public.%I FOR ALL TO authenticated
      USING ((SELECT public.my_role()) = ''SuperAdmin'') WITH CHECK ((SELECT public.my_role()) = ''SuperAdmin'')', t);
  END LOOP;
END $$;

-- Sample applications belong to the account with the same email address.
UPDATE public.applications a SET account_id = c.id
FROM public.accounts c WHERE a.account_id IS NULL AND lower(a.candidate_email) = c.email;

COMMIT;

NOTIFY pgrst, 'reload schema';

SELECT email, role FROM public.accounts ORDER BY created_at;
