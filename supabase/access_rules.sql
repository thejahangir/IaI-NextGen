-- Who may see and change what: staff, clients, vendors, vendor recruiters, interviewers and candidates.
-- Run in the Supabase SQL Editor after every other file. Safe to run again: it keeps all data.
-- Run it again after auth.sql, because auth.sql removes these rules.
--
--   SuperAdmin                          everything
--   Account Manager, Antern Recruiter   the recruitment data of every company
--   Antern Client                       only their own company
--   Vendor, Vendor Recruiter            only their own agency, and the jobs shared with it
--   Interviewer, Candidate              only their own data
--
-- A client sees nothing until the login is linked to a company. To link one, run this here:
--   SELECT public.link_client('person@example.com', 'Razorpay');
-- Vendors and vendor recruiters are linked by themselves when their email address is in the list of
-- vendors or agency recruiters.

BEGIN;

-- ---- Own data ----

ALTER TABLE public.follow_ups ADD COLUMN IF NOT EXISTS created_by uuid DEFAULT auth.uid();

-- These functions read the tables as their owner on purpose. Each one returns only what belongs to the person asking.

CREATE OR REPLACE FUNCTION public.is_vendor()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$ SELECT coalesce(public.my_role() IN ('Vendor', 'Vendor Recruiter'), false) $$;

CREATE OR REPLACE FUNCTION public.is_client()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$ SELECT coalesce(public.my_role() = 'Antern Client', false) $$;

-- The company of a client.
CREATE OR REPLACE FUNCTION public.my_company_id()
RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$ SELECT company_id FROM public.client_profiles WHERE id = auth.uid() AND public.is_client() $$;

-- The agencies of a vendor or vendor recruiter. One agency can be listed by several companies.
CREATE OR REPLACE FUNCTION public.my_vendor_ids()
RETURNS SETOF uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT id FROM public.vendors WHERE account_id = auth.uid() AND public.my_role() = 'Vendor'
  UNION
  SELECT vendor_id FROM public.vendor_users
  WHERE account_id = auth.uid() AND vendor_id IS NOT NULL AND public.my_role() = 'Vendor Recruiter'
$$;

CREATE OR REPLACE FUNCTION public.my_job_ids()
RETURNS SETOF uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT id FROM public.jobs WHERE company_id = public.my_company_id()
  UNION
  SELECT job_id FROM public.job_vendors WHERE vendor_id IN (SELECT public.my_vendor_ids())
$$;

CREATE OR REPLACE FUNCTION public.my_candidate_ids()
RETURNS SETOF uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT id FROM public.candidates
  WHERE company_id = public.my_company_id() OR vendor_id IN (SELECT public.my_vendor_ids())
$$;

-- For clients and vendors it leaves out interviews that a candidate booked for themselves.
CREATE OR REPLACE FUNCTION public.my_interview_ids()
RETURNS SETOF uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT i.id FROM public.interviews i JOIN public.candidates c ON c.id = i.candidate_id
  WHERE i.company_id = public.my_company_id()
     OR (c.company_id = public.my_company_id() AND i.company_id IS NULL AND c.account_id IS NULL)
     OR (c.vendor_id IN (SELECT public.my_vendor_ids()) AND (i.company_id IS NOT NULL OR c.account_id IS NULL))
  UNION
  SELECT i.id FROM public.interviews i JOIN public.candidates c ON c.id = i.candidate_id WHERE c.account_id = auth.uid()
  UNION
  SELECT i.id FROM public.interviews i JOIN public.interviewers v ON v.id = i.interviewer_id WHERE v.account_id = auth.uid()
$$;

-- The companies whose names a client or vendor may read.
CREATE OR REPLACE FUNCTION public.my_company_ids()
RETURNS SETOF uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT public.my_company_id() WHERE public.my_company_id() IS NOT NULL
  UNION
  SELECT company_id FROM public.vendors WHERE id IN (SELECT public.my_vendor_ids()) AND company_id IS NOT NULL
  UNION
  SELECT company_id FROM public.jobs WHERE id IN (SELECT public.my_job_ids())
  UNION
  SELECT company_id FROM public.candidates WHERE vendor_id IN (SELECT public.my_vendor_ids()) AND company_id IS NOT NULL
$$;

-- What history, messages and follow-ups may be about. Agencies share jobs, so they do not see the history of a job.
CREATE OR REPLACE FUNCTION public.my_entity_ids()
RETURNS SETOF uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT public.my_candidate_ids()
  UNION SELECT public.my_interview_ids()
  UNION SELECT public.my_vendor_ids()
  UNION SELECT public.my_company_id() WHERE public.my_company_id() IS NOT NULL
  UNION SELECT id FROM public.jobs WHERE company_id = public.my_company_id()
  UNION SELECT id FROM public.client_escalations WHERE company_id = public.my_company_id()
$$;

-- ---- Links between logins and companies or agencies ----

-- Only for the SQL Editor: browsers cannot call it.
CREATE OR REPLACE FUNCTION public.link_client(person_email text, company text)
RETURNS text LANGUAGE plpgsql SET search_path = ''
AS $$
DECLARE
  person uuid;
  target public.companies;
BEGIN
  SELECT id INTO person FROM public.accounts WHERE email = lower(trim(person_email)) AND role = 'Antern Client';
  IF person IS NULL THEN RAISE EXCEPTION 'No account with the role Antern Client for %.', person_email; END IF;
  SELECT * INTO target FROM public.companies WHERE lower(name) = lower(trim(company));
  IF target.id IS NULL THEN RAISE EXCEPTION 'No company with the name %.', company; END IF;
  INSERT INTO public.client_profiles AS p (id, company_name, company_id) VALUES (person, target.name, target.id)
  ON CONFLICT (id) DO UPDATE SET company_name = EXCLUDED.company_name, company_id = EXCLUDED.company_id;
  RETURN person_email || ' now works for ' || target.name;
END;
$$;

-- A client cannot choose the company. The profile page sends it along, so it is put back without an error.
CREATE OR REPLACE FUNCTION public.keep_client_company()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND public.my_role() IS DISTINCT FROM 'SuperAdmin' AND pg_trigger_depth() = 1 THEN
    IF TG_OP = 'UPDATE' THEN NEW.company_id := OLD.company_id; ELSE NEW.company_id := NULL; END IF;
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS keep_client_company ON public.client_profiles;
CREATE TRIGGER keep_client_company BEFORE INSERT OR UPDATE ON public.client_profiles
  FOR EACH ROW EXECUTE FUNCTION public.keep_client_company();

-- A new vendor or agency recruiter gets the login with the same email address.
CREATE OR REPLACE FUNCTION public.find_login()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  -- Nobody may connect someone else's login.
  IF TG_OP = 'INSERT' AND public.my_role() IN ('Antern Client', 'Vendor') AND NEW.account_id IS DISTINCT FROM auth.uid() THEN
    NEW.account_id := NULL;
  END IF;
  IF NEW.account_id IS NULL THEN
    SELECT id INTO NEW.account_id FROM public.accounts WHERE lower(email) = lower(trim(NEW.email)) AND role = TG_ARGV[0];
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS link_login ON public.vendors;
CREATE TRIGGER link_login BEFORE INSERT OR UPDATE OF email ON public.vendors
  FOR EACH ROW EXECUTE FUNCTION public.find_login('Vendor');
DROP TRIGGER IF EXISTS link_login ON public.vendor_users;
CREATE TRIGGER link_login BEFORE INSERT OR UPDATE OF email ON public.vendor_users
  FOR EACH ROW EXECUTE FUNCTION public.find_login('Vendor Recruiter');

-- The same, when the login or its role comes later.
CREATE OR REPLACE FUNCTION public.link_agency()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  IF NEW.role = 'Vendor' THEN
    UPDATE public.vendors SET account_id = NEW.id WHERE account_id IS NULL AND lower(email) = lower(NEW.email);
  ELSIF NEW.role = 'Vendor Recruiter' THEN
    UPDATE public.vendor_users SET account_id = NEW.id WHERE account_id IS NULL AND lower(email) = lower(NEW.email);
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS link_agency ON public.accounts;
CREATE TRIGGER link_agency AFTER INSERT OR UPDATE OF email, role ON public.accounts
  FOR EACH ROW EXECUTE FUNCTION public.link_agency();

-- Agency recruiters keep the job they already work on.
INSERT INTO public.job_vendors (job_id, vendor_id)
SELECT DISTINCT assigned_job_id, vendor_id FROM public.vendor_users WHERE assigned_job_id IS NOT NULL AND vendor_id IS NOT NULL
ON CONFLICT (job_id, vendor_id) DO NOTHING;

-- ---- Columns that each role may change ----

-- The argument lists the columns for each limited role. Roles that are not in the list are not limited here.
CREATE OR REPLACE FUNCTION public.guard_columns()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  allowed jsonb := TG_ARGV[0]::jsonb -> public.my_role();
  names text[];
BEGIN
  -- Deeper than 1: the database itself changes the row, such as when a vendor is deleted.
  IF allowed IS NULL OR pg_trigger_depth() > 1 THEN RETURN NEW; END IF;
  names := ARRAY(SELECT jsonb_array_elements_text(allowed));
  IF (to_jsonb(NEW) - names) IS DISTINCT FROM (to_jsonb(OLD) - names) THEN
    RAISE EXCEPTION 'Your role cannot change this information.';
  END IF;
  IF TG_TABLE_NAME = 'interviews' THEN
    IF to_jsonb(OLD) ->> 'status' = 'completed' THEN RAISE EXCEPTION 'This interview is completed and can no longer be changed.'; END IF;
    IF to_jsonb(NEW) ->> 'status' NOT IN ('scheduled', 'cancelled') THEN RAISE EXCEPTION 'Only the interviewer can finish an interview.'; END IF;
  END IF;
  RETURN NEW;
END;
$$;

DO $$
DECLARE r record;
BEGIN
  FOR r IN SELECT * FROM (VALUES
    ('candidates',   '{"Antern Client": ["status"], "Vendor": ["status"], "Vendor Recruiter": ["status"]}'),
    -- panel_id and department_id come from panels_departments.sql.
    ('interviews',   '{"Antern Client": ["scheduled_at", "interviewer_id", "meeting_link", "status", "panel_id"]}'),
    ('jobs',         '{"Antern Client": ["status", "assigned_to", "department_id"]}'),
    ('follow_ups',   '{"Vendor": ["status"], "Vendor Recruiter": ["status"]}'),
    ('iai_users',    '{"Account Manager": ["phone", "city", "department"]}'),
    ('vendors',      '{"Antern Client": ["name", "email", "phone", "contract_start", "contract_end"],
                       "Vendor": ["name", "contact_person_name", "phone", "website", "city", "address", "logo_url"],
                       "Vendor Recruiter": ["logo_url"]}'),
    ('vendor_users', '{"Vendor": ["full_name", "email", "phone", "assigned_job_id"],
                       "Vendor Recruiter": ["full_name", "phone", "assigned_job_id"]}')
  ) AS v (tbl, rules)
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS guard_columns ON public.%I', r.tbl);
    EXECUTE format('CREATE TRIGGER guard_columns BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.guard_columns(%L)', r.tbl, r.rules);
  END LOOP;
END $$;

-- ---- Remove every older rule on these tables ----

DO $$
DECLARE p record;
BEGIN
  FOR p IN
    SELECT policyname, tablename FROM pg_policies WHERE schemaname = 'public' AND tablename IN (
      'accounts', 'applications', 'jobs', 'companies', 'iai_users', 'candidates', 'interviewers', 'interviews',
      'client_escalations', 'follow_ups', 'activity_logs', 'audit_history', 'job_vendors',
      'company_departments', 'company_designations', 'company_domains', 'company_sub_users', 'company_panels',
      'vendors', 'vendor_users', 'interview_processes', 'client_profiles', 'interviewer_profiles',
      'interviewer_skill_profiles', 'interviewer_availability', 'candidate_profile_views')
  LOOP
    EXECUTE format('DROP POLICY %I ON public.%I', p.policyname, p.tablename);
  END LOOP;
END $$;

-- ---- Columns that browsers can change at all ----

REVOKE INSERT, UPDATE ON public.accounts FROM authenticated;
GRANT SELECT, DELETE, UPDATE (full_name) ON public.accounts TO authenticated;
REVOKE UPDATE ON public.applications FROM authenticated;
GRANT SELECT, INSERT, UPDATE (status) ON public.applications TO authenticated;
REVOKE UPDATE ON public.activity_logs FROM authenticated;
GRANT SELECT, INSERT, DELETE ON public.activity_logs TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.jobs TO authenticated;

-- ---- SuperAdmin and staff ----

DO $$
DECLARE t text;
BEGIN
  -- Accounts are left out: a SuperAdmin reads and deletes them below. Roles change only in the SQL Editor.
  FOREACH t IN ARRAY ARRAY['applications', 'jobs', 'companies', 'iai_users', 'candidates', 'interviewers', 'interviews',
    'client_escalations', 'follow_ups', 'activity_logs', 'audit_history', 'job_vendors', 'company_departments',
    'company_designations', 'company_domains', 'company_sub_users', 'company_panels', 'vendors', 'vendor_users',
    'interview_processes', 'client_profiles', 'interviewer_profiles', 'interviewer_skill_profiles',
    'interviewer_availability', 'candidate_profile_views']
  LOOP
    EXECUTE format('CREATE POLICY "SuperAdmin manages" ON public.%I FOR ALL TO authenticated
      USING ((SELECT public.my_role()) = ''SuperAdmin'') WITH CHECK ((SELECT public.my_role()) = ''SuperAdmin'')', t);
  END LOOP;
  FOREACH t IN ARRAY ARRAY['candidates', 'interviews', 'client_escalations', 'follow_ups', 'activity_logs', 'audit_history',
    'job_vendors', 'company_departments', 'company_designations', 'company_domains', 'company_sub_users', 'company_panels',
    'vendors', 'vendor_users', 'interview_processes']
  LOOP
    EXECUTE format('CREATE POLICY "Staff manage" ON public.%I FOR ALL TO authenticated
      USING ((SELECT public.is_hiring_staff())) WITH CHECK ((SELECT public.is_hiring_staff()))', t);
  END LOOP;
  FOREACH t IN ARRAY ARRAY['applications', 'jobs', 'companies', 'iai_users', 'interviewers']
  LOOP
    EXECUTE format('CREATE POLICY "Staff read" ON public.%I FOR SELECT TO authenticated USING ((SELECT public.is_hiring_staff()))', t);
  END LOOP;
END $$;

CREATE POLICY "Own account" ON public.accounts FOR SELECT TO authenticated USING (id = (SELECT auth.uid()));
CREATE POLICY "Own name" ON public.accounts FOR UPDATE TO authenticated
  USING (id = (SELECT auth.uid())) WITH CHECK (id = (SELECT auth.uid()));
CREATE POLICY "SuperAdmin reads accounts" ON public.accounts FOR SELECT TO authenticated USING ((SELECT public.my_role()) = 'SuperAdmin');
CREATE POLICY "SuperAdmin deletes accounts" ON public.accounts FOR DELETE TO authenticated USING ((SELECT public.my_role()) = 'SuperAdmin');

CREATE POLICY "Staff add jobs" ON public.jobs FOR INSERT TO authenticated WITH CHECK ((SELECT public.is_hiring_staff()));
CREATE POLICY "Staff edit jobs" ON public.jobs FOR UPDATE TO authenticated
  USING ((SELECT public.is_hiring_staff())) WITH CHECK ((SELECT public.is_hiring_staff()));
CREATE POLICY "Recruiter deletes jobs" ON public.jobs FOR DELETE TO authenticated USING ((SELECT public.my_role()) = 'Antern Recruiter');
CREATE POLICY "Staff set the status" ON public.applications FOR UPDATE TO authenticated
  USING ((SELECT public.is_hiring_staff()) AND status <> 'Withdrawn') WITH CHECK (status <> 'Withdrawn');

-- Account managers keep their own phone, city and department up to date.
CREATE POLICY "Account manager edits own details" ON public.iai_users FOR UPDATE TO authenticated
  USING ((SELECT public.my_role()) = 'Account Manager' AND lower(email) = (SELECT lower(a.email) FROM public.accounts a WHERE a.id = auth.uid()))
  WITH CHECK ((SELECT public.my_role()) = 'Account Manager');
CREATE POLICY "Account manager adds own details" ON public.iai_users FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.my_role()) = 'Account Manager' AND role = 'account_manager'
    AND lower(email) = (SELECT lower(a.email) FROM public.accounts a WHERE a.id = auth.uid()));

-- ---- Clients: one company ----

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['company_departments', 'company_designations', 'company_domains', 'company_sub_users', 'company_panels', 'vendors']
  LOOP
    EXECUTE format('CREATE POLICY "Client manages own" ON public.%I FOR ALL TO authenticated
      USING (company_id = (SELECT public.my_company_id())) WITH CHECK (company_id = (SELECT public.my_company_id()))', t);
  END LOOP;
END $$;

CREATE POLICY "Own client profile" ON public.client_profiles FOR ALL TO authenticated
  USING (id = (SELECT auth.uid())) WITH CHECK (id = (SELECT auth.uid()));
CREATE POLICY "Client edits own jobs" ON public.jobs FOR UPDATE TO authenticated
  USING (company_id = (SELECT public.my_company_id())) WITH CHECK (company_id = (SELECT public.my_company_id()));
CREATE POLICY "Client reads own rounds" ON public.interview_processes FOR SELECT TO authenticated
  USING ((SELECT public.is_client()) AND job_id IN (SELECT public.my_job_ids()));
CREATE POLICY "Client reads applications" ON public.applications FOR SELECT TO authenticated
  USING ((SELECT public.is_client()) AND job_id IN (SELECT public.my_job_ids()));
CREATE POLICY "Client reads escalations" ON public.client_escalations FOR SELECT TO authenticated
  USING (company_id = (SELECT public.my_company_id()));
CREATE POLICY "Client raises escalations" ON public.client_escalations FOR INSERT TO authenticated
  WITH CHECK (company_id = (SELECT public.my_company_id()) AND (job_id IS NULL OR job_id IN (SELECT public.my_job_ids())));
-- Their account manager, and the people who work on their jobs.
CREATE POLICY "Client reads contacts" ON public.iai_users FOR SELECT TO authenticated
  USING ((SELECT public.is_client()) AND (id IN (SELECT account_manager_id FROM public.companies) OR id IN (SELECT assigned_to FROM public.jobs)));
CREATE POLICY "Client moves interviews" ON public.interviews FOR UPDATE TO authenticated
  USING ((SELECT public.is_client()) AND id IN (SELECT public.my_interview_ids()))
  WITH CHECK ((SELECT public.is_client()) AND id IN (SELECT public.my_interview_ids()));

-- ---- Vendors and vendor recruiters: one agency ----

CREATE POLICY "Own agency" ON public.vendors FOR SELECT TO authenticated
  USING (id IN (SELECT public.my_vendor_ids()) OR account_id = (SELECT auth.uid()));
CREATE POLICY "Agency edits own details" ON public.vendors FOR UPDATE TO authenticated
  USING (id IN (SELECT public.my_vendor_ids())) WITH CHECK (id IN (SELECT public.my_vendor_ids()));
-- A vendor that no company listed yet can add the agency once. Staff then share jobs with it.
CREATE POLICY "Vendor adds own agency" ON public.vendors FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.my_role()) = 'Vendor' AND account_id = (SELECT auth.uid()) AND company_id IS NULL
    AND contract_start IS NULL AND contract_end IS NULL AND NOT EXISTS (SELECT public.my_vendor_ids()));

CREATE POLICY "Agency reads recruiters" ON public.vendor_users FOR SELECT TO authenticated
  USING (vendor_id IN (SELECT public.my_vendor_ids()));
CREATE POLICY "Agency edits recruiters" ON public.vendor_users FOR UPDATE TO authenticated
  USING (vendor_id IN (SELECT public.my_vendor_ids()))
  WITH CHECK (vendor_id IN (SELECT public.my_vendor_ids()) AND (assigned_job_id IS NULL OR assigned_job_id IN (SELECT public.my_job_ids())));
CREATE POLICY "Vendor adds recruiters" ON public.vendor_users FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.my_role()) = 'Vendor' AND vendor_id IN (SELECT public.my_vendor_ids())
    AND (assigned_job_id IS NULL OR assigned_job_id IN (SELECT public.my_job_ids())));
CREATE POLICY "Vendor removes recruiters" ON public.vendor_users FOR DELETE TO authenticated
  USING ((SELECT public.my_role()) = 'Vendor' AND vendor_id IN (SELECT public.my_vendor_ids()));
-- Staff share a job with an agency. An agency cannot do that itself.
CREATE POLICY "Agency reads shared jobs" ON public.job_vendors FOR SELECT TO authenticated
  USING (vendor_id IN (SELECT public.my_vendor_ids()));

CREATE POLICY "Agency adds candidates" ON public.candidates FOR INSERT TO authenticated
  WITH CHECK (vendor_id IN (SELECT public.my_vendor_ids()) AND account_id IS NULL AND status = 'active' AND NOT payment_bypassed
    AND (company_id IS NULL OR company_id IN (SELECT public.my_company_ids()))
    AND (job_id IS NULL OR job_id IN (SELECT public.my_job_ids())));
CREATE POLICY "Agency reads applications" ON public.applications FOR SELECT TO authenticated
  USING ((SELECT public.is_vendor()) AND account_id IS NULL AND candidate_email IN (SELECT email FROM public.candidates));
CREATE POLICY "Agency adds applications" ON public.applications FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.is_vendor()) AND account_id IS NULL AND status = 'Applied' AND interview_rating IS NULL
    AND job_id IN (SELECT public.my_job_ids()) AND candidate_email IN (SELECT email FROM public.candidates));

-- ---- Clients and vendors ----

CREATE POLICY "Own companies" ON public.companies FOR SELECT TO authenticated USING (id IN (SELECT public.my_company_ids()));
CREATE POLICY "Own jobs" ON public.jobs FOR SELECT TO authenticated USING (id IN (SELECT public.my_job_ids()));
CREATE POLICY "Own candidates" ON public.candidates FOR SELECT TO authenticated
  USING (company_id = (SELECT public.my_company_id()) OR vendor_id IN (SELECT public.my_vendor_ids()));
CREATE POLICY "Own candidates status" ON public.candidates FOR UPDATE TO authenticated
  USING (company_id = (SELECT public.my_company_id()) OR vendor_id IN (SELECT public.my_vendor_ids()))
  WITH CHECK (company_id = (SELECT public.my_company_id()) OR vendor_id IN (SELECT public.my_vendor_ids()));
CREATE POLICY "Own interviews" ON public.interviews FOR SELECT TO authenticated
  USING (((SELECT public.is_client()) OR (SELECT public.is_vendor())) AND id IN (SELECT public.my_interview_ids()));
-- New interviews have no result yet. Only the interviewer and staff can add one.
CREATE POLICY "Plan interviews" ON public.interviews FOR INSERT TO authenticated
  WITH CHECK (((SELECT public.is_client()) OR (SELECT public.is_vendor())) AND candidate_id IN (SELECT public.my_candidate_ids())
    AND (company_id IS NULL OR company_id IN (SELECT public.my_company_ids()))
    AND (job_id IS NULL OR job_id IN (SELECT public.my_job_ids()))
    AND status = 'scheduled' AND rating IS NULL AND rated_at IS NULL AND scores = '[]'
    AND feedback IS NULL AND did_well IS NULL AND work_on IS NULL);
CREATE POLICY "Own interviewers" ON public.interviewers FOR SELECT TO authenticated
  USING (((SELECT public.is_client()) OR (SELECT public.is_vendor())) AND id IN (SELECT interviewer_id FROM public.interviews));

CREATE POLICY "Read own history" ON public.audit_history FOR SELECT TO authenticated
  USING (((SELECT public.is_client()) OR (SELECT public.is_vendor())) AND entity_id IN (SELECT public.my_entity_ids()));
CREATE POLICY "Add own history" ON public.audit_history FOR INSERT TO authenticated
  WITH CHECK (((SELECT public.is_client()) OR (SELECT public.is_vendor()))
    AND (entity_id IN (SELECT public.my_entity_ids()) OR entity_id IN (SELECT public.my_job_ids())));
CREATE POLICY "Read own follow-ups" ON public.follow_ups FOR SELECT TO authenticated
  USING (((SELECT public.is_client()) OR (SELECT public.is_vendor()))
    AND (entity_id IN (SELECT public.my_entity_ids()) OR created_by = (SELECT auth.uid())));
CREATE POLICY "Add own follow-ups" ON public.follow_ups FOR INSERT TO authenticated
  WITH CHECK (((SELECT public.is_client()) OR (SELECT public.is_vendor())) AND created_by = (SELECT auth.uid())
    AND (entity_id IS NULL OR entity_id IN (SELECT public.my_entity_ids())));
CREATE POLICY "Finish own follow-ups" ON public.follow_ups FOR UPDATE TO authenticated
  USING ((SELECT public.is_vendor()) AND (entity_id IN (SELECT public.my_entity_ids()) OR created_by = (SELECT auth.uid())))
  WITH CHECK ((SELECT public.is_vendor()) AND (entity_id IN (SELECT public.my_entity_ids()) OR created_by = (SELECT auth.uid())));

-- ---- Messages ----

-- Everyone else gets only messages about their own company, agency or interviews.
-- notifications.sql keeps who has read which message.
CREATE POLICY "Read own messages" ON public.activity_logs FOR SELECT TO authenticated
  USING (entity_id IN (SELECT public.my_entity_ids()));
CREATE POLICY "Agency adds messages" ON public.activity_logs FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.is_vendor())
    AND (entity_id IS NULL OR entity_id IN (SELECT public.my_entity_ids()) OR entity_id IN (SELECT public.my_job_ids())));

-- ---- Interviewers and candidates ----

CREATE POLICY "Own interviewer profile" ON public.interviewer_profiles FOR ALL TO authenticated
  USING (id = (SELECT auth.uid())) WITH CHECK (id = (SELECT auth.uid()));
CREATE POLICY "Own skill profiles" ON public.interviewer_skill_profiles FOR ALL TO authenticated
  USING (account_id = (SELECT auth.uid())) WITH CHECK (account_id = (SELECT auth.uid()));
CREATE POLICY "Own free times" ON public.interviewer_availability FOR ALL TO authenticated
  USING (account_id = (SELECT auth.uid())) WITH CHECK (account_id = (SELECT auth.uid()) AND interviewer_id IS NULL);
-- Free times a SuperAdmin added for this interviewer (see team_free_times.sql): they can see and remove them.
CREATE OR REPLACE FUNCTION public.my_interviewer_id()
RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$ SELECT id FROM public.interviewers WHERE account_id = auth.uid() $$;
REVOKE ALL ON FUNCTION public.my_interviewer_id() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_interviewer_id() TO authenticated;
CREATE POLICY "Free times added for me" ON public.interviewer_availability FOR SELECT TO authenticated
  USING (interviewer_id IS NOT NULL AND interviewer_id = (SELECT public.my_interviewer_id()));
CREATE POLICY "Remove free times added for me" ON public.interviewer_availability FOR DELETE TO authenticated
  USING (interviewer_id IS NOT NULL AND interviewer_id = (SELECT public.my_interviewer_id()));
CREATE POLICY "Own applications" ON public.applications FOR SELECT TO authenticated USING (account_id = (SELECT auth.uid()));
CREATE POLICY "Own profile views" ON public.candidate_profile_views FOR SELECT TO authenticated
  USING (candidate_account_id = (SELECT auth.uid()));

-- Names for the list when planning an interview, without email addresses.
DROP VIEW IF EXISTS public.interviewer_directory;
CREATE VIEW public.interviewer_directory WITH (security_barrier = true) AS
SELECT id, full_name FROM public.interviewers WHERE is_available AND (SELECT public.is_portal_staff());

-- ---- Resumes ----
-- auth.sql keeps each candidate's own resume private, and lets staff read it after the person applied.

DROP POLICY IF EXISTS "Hiring staff manage resumes" ON storage.objects;
CREATE POLICY "Hiring staff manage resumes" ON storage.objects FOR ALL TO authenticated
  USING (bucket_id = 'resumes' AND (storage.foldername(name))[1] IN ('candidates', 'vendor') AND (SELECT public.is_hiring_staff()))
  WITH CHECK (bucket_id = 'resumes' AND (storage.foldername(name))[1] IN ('candidates', 'vendor') AND (SELECT public.is_hiring_staff()));
DROP POLICY IF EXISTS "Vendor staff manage resumes" ON storage.objects;
CREATE POLICY "Vendor staff manage resumes" ON storage.objects FOR ALL TO authenticated
  USING (bucket_id = 'resumes' AND (storage.foldername(name))[1] = 'vendor'
    AND (storage.foldername(name))[2] IN (SELECT public.my_vendor_ids()::text))
  WITH CHECK (bucket_id = 'resumes' AND (storage.foldername(name))[1] = 'vendor'
    AND (storage.foldername(name))[2] IN (SELECT public.my_vendor_ids()::text));

-- ---- Who may call the functions ----

REVOKE ALL ON public.interviewer_directory FROM anon, authenticated;
GRANT SELECT ON public.interviewer_directory TO authenticated;
REVOKE ALL ON FUNCTION public.is_vendor(), public.is_client(), public.my_company_id(), public.my_vendor_ids(), public.my_job_ids(),
  public.my_candidate_ids(), public.my_interview_ids(), public.my_company_ids(), public.my_entity_ids(), public.link_client(text, text),
  public.keep_client_company(), public.find_login(), public.link_agency(), public.guard_columns() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.is_vendor(), public.is_client(), public.my_company_id(), public.my_vendor_ids(), public.my_job_ids(),
  public.my_candidate_ids(), public.my_interview_ids(), public.my_company_ids(), public.my_entity_ids() TO authenticated;

COMMIT;

NOTIFY pgrst, 'reload schema';

-- Check this list: every login, its role, and the company or agency it belongs to.
SELECT a.email, a.role, coalesce(c.name, v.name, av.name) AS belongs_to
FROM public.accounts a
LEFT JOIN public.client_profiles p ON p.id = a.id AND a.role = 'Antern Client'
LEFT JOIN public.companies c ON c.id = p.company_id
LEFT JOIN public.vendors v ON v.account_id = a.id AND a.role = 'Vendor'
LEFT JOIN public.vendor_users u ON u.account_id = a.id AND a.role = 'Vendor Recruiter'
LEFT JOIN public.vendors av ON av.id = u.vendor_id
ORDER BY a.role, a.email;
