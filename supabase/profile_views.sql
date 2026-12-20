-- Who viewed your profile: records real visits.
-- Run in the Supabase SQL Editor after access_rules.sql. Safe to run again: it keeps all real visits.
-- It also removes the sample visits.
--
-- A visit is recorded when an Account Manager, Antern Recruiter, Antern Client, Vendor or Vendor Recruiter
-- opens the profile of a candidate who has a login. The candidate sees the company, never the person.
-- SuperAdmins look after the data and do not hire, so their visits are not recorded.

BEGIN;

-- Give a candidate, or an application for a job. Nothing happens when the person asking may not see that profile.
-- It works out the company and the job itself, so a browser cannot make up a visit by another company.
CREATE OR REPLACE FUNCTION public.record_profile_view(candidate uuid DEFAULT NULL, application uuid DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  staff boolean := public.is_hiring_staff();
  person public.candidates;
  viewed uuid;       -- the candidate's login
  job public.jobs;
  company text;
  resume boolean := false;
BEGIN
  IF public.my_role() IS NULL OR public.my_role() = 'SuperAdmin' THEN RETURN; END IF;

  IF application IS NOT NULL THEN
    IF NOT staff THEN RETURN; END IF;
    SELECT a.account_id INTO viewed FROM public.applications a WHERE a.id = application AND a.status <> 'Withdrawn';
    SELECT j.* INTO job FROM public.jobs j JOIN public.applications a ON a.job_id = j.id WHERE a.id = application;
  ELSE
    SELECT c.* INTO person FROM public.candidates c
    WHERE c.id = candidate AND (staff OR c.id IN (SELECT public.my_candidate_ids()));
    viewed := person.account_id;
    SELECT j.* INTO job FROM public.jobs j WHERE j.job_code = person.job_code;
    resume := coalesce(person.resume_url, '') <> '' AND NOT public.is_client();
  END IF;
  IF viewed IS NULL THEN RETURN; END IF;

  -- Clients and agencies look for themselves. Our own recruiters look for the company with the job.
  IF public.is_client() THEN
    SELECT c.name INTO company FROM public.companies c WHERE c.id = public.my_company_id();
  ELSIF public.is_vendor() THEN
    SELECT v.name INTO company FROM public.vendors v WHERE v.id = person.vendor_id;
  ELSE
    SELECT c.name INTO company FROM public.companies c WHERE c.id = coalesce(job.company_id, person.company_id);
    -- Recruiters can open the resume of everyone who applied.
    resume := resume OR (public.can_review_candidate(viewed::text)
      AND EXISTS (SELECT 1 FROM public.candidate_profiles p WHERE p.id = viewed AND p.resume_name IS NOT NULL));
  END IF;
  company := coalesce(company, 'IAmInterviewed');

  -- The same company looking again on the same day (in India) only moves the time.
  PERFORM pg_advisory_xact_lock(hashtext('profile_view:' || viewed));
  UPDATE public.candidate_profile_views v SET viewed_at = now(), has_access = v.has_access OR resume
  WHERE v.candidate_account_id = viewed AND v.company_name = company AND v.job_code = coalesce(job.job_code, '')
    AND (v.viewed_at AT TIME ZONE 'Asia/Kolkata')::date = (now() AT TIME ZONE 'Asia/Kolkata')::date;
  IF NOT FOUND THEN
    INSERT INTO public.candidate_profile_views (candidate_account_id, company_name, designation, job_code, has_access)
    VALUES (viewed, company, coalesce(job.title, 'No specific job'), coalesce(job.job_code, ''), resume);
  END IF;
END;
$$;

-- Remove the sample visits that older versions of roles_seed.sql and bulk_seed_data.sql added.
-- Samples were added together, so their times are exact hours apart. Real visits never are, and stay.
WITH sample AS (
  SELECT v.id, v.candidate_account_id, v.viewed_at
  FROM public.candidate_profile_views v
  JOIN (VALUES
    ('Razorpay',   'Senior Frontend Engineer',        'JC-1001'),
    ('Swiggy',     'Full Stack Developer',            'JC-1002'),
    ('CRED',       'UI Engineer',                     'JC-1003'),
    ('Flipkart',   'Backend Engineer',                'JC-1004'),
    ('Zoho',       'Frontend Developer',              'JC-1005'),
    ('Razorpay',   'Senior Frontend Engineer',        'JC-2001'),
    ('Swiggy',     'Full Stack Next.js Developer',    'JC-2002'),
    ('Flipkart',   'Staff Node.js Microservices Eng', 'JC-2003'),
    ('Zoho',       'Design Systems Frontend Lead',    'JC-2013'),
    ('Freshworks', 'Lead QA Automation Engineer',     'JC-2010')
  ) AS s (company, title, code) ON v.company_name = s.company AND v.designation = s.title AND v.job_code = s.code
)
DELETE FROM public.candidate_profile_views WHERE id IN (
  SELECT a.id FROM sample a JOIN sample b ON b.id <> a.id AND b.candidate_account_id IS NOT DISTINCT FROM a.candidate_account_id
    AND mod(extract(epoch FROM a.viewed_at - b.viewed_at), 3600) = 0);

REVOKE ALL ON FUNCTION public.record_profile_view(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_profile_view(uuid, uuid) TO authenticated;

COMMIT;

NOTIFY pgrst, 'reload schema';
