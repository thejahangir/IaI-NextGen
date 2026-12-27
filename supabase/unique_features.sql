-- Proof of Skill links, the Second Chance Pool, "Did the hire work out?" and interviews within 4 hours.
-- Run in the Supabase SQL Editor after access_rules.sql. Safe to run again: it keeps all data.
-- Hidden Names and the Fair Rating Check need nothing here: they use data the pages already read.

BEGIN;

-- ---- Proof of Skill link ----
-- A candidate shares one link. Anyone with it sees the checked scores, never contact details.

CREATE TABLE IF NOT EXISTS public.skill_proofs (
  account_id uuid PRIMARY KEY REFERENCES public.accounts(id) ON DELETE CASCADE,
  -- Hard to guess. A new link replaces the old one, so an old link stops working.
  token      text NOT NULL UNIQUE DEFAULT replace(gen_random_uuid()::text, '-', ''),
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.skill_proofs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.skill_proofs FROM anon, authenticated;
GRANT SELECT, DELETE, INSERT (account_id) ON public.skill_proofs TO authenticated;
GRANT ALL ON public.skill_proofs TO service_role;
DROP POLICY IF EXISTS "Own proof link" ON public.skill_proofs;
CREATE POLICY "Own proof link" ON public.skill_proofs FOR ALL TO authenticated
  USING (account_id = (SELECT auth.uid()))
  WITH CHECK (account_id = (SELECT auth.uid()) AND (SELECT public.my_role()) = 'Candidate');

-- The latest checked score for each skill of one candidate, from finished interviews.
CREATE OR REPLACE FUNCTION public.checked_skills(person uuid)
RETURNS TABLE (skill text, score numeric, scored_at timestamptz) LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT DISTINCT ON (lower(e.skill)) e.skill, e.score, e.at
  FROM (
    SELECT coalesce(s ->> 'skill', i.skills[1]) AS skill,
           -- An interview about one skill uses the rating, so a correction by the SuperAdmin counts.
           CASE WHEN cardinality(i.skills) = 1 THEN i.rating ELSE (s ->> 'score')::numeric END AS score,
           i.scheduled_at AS at
    FROM public.interviews i
    JOIN public.candidates c ON c.id = i.candidate_id
    CROSS JOIN LATERAL jsonb_array_elements(
      CASE WHEN jsonb_array_length(i.scores) > 0 THEN i.scores ELSE jsonb_build_array(jsonb_build_object('skill', i.skills[1])) END) s
    WHERE c.account_id = person AND i.status = 'completed' AND i.rating IS NOT NULL
  ) e
  WHERE e.skill IS NOT NULL AND e.score IS NOT NULL
  ORDER BY lower(e.skill), e.at DESC
$$;

-- What the shared link shows. Null when the link is wrong or was turned off.
CREATE OR REPLACE FUNCTION public.skill_proof(proof_token text)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT jsonb_build_object(
    -- First name and the first letter of the last name only.
    'name', trim(split_part(a.full_name, ' ', 1) || coalesce(' ' || nullif(left(split_part(a.full_name, ' ', 2), 1), '') || '.', '')),
    'designation', coalesce(p.designation, ''),
    'experience', coalesce(p.experience, ''),
    'rating', (SELECT round(avg(i.rating), 1) FROM public.interviews i JOIN public.candidates c ON c.id = i.candidate_id
               WHERE c.account_id = a.id AND i.status = 'completed' AND i.rating IS NOT NULL),
    'interviews', (SELECT count(*) FROM public.interviews i JOIN public.candidates c ON c.id = i.candidate_id
                   WHERE c.account_id = a.id AND i.status = 'completed' AND i.rating IS NOT NULL),
    'interviewers', (SELECT count(DISTINCT i.interviewer_id) FROM public.interviews i JOIN public.candidates c ON c.id = i.candidate_id
                     WHERE c.account_id = a.id AND i.status = 'completed' AND i.rating IS NOT NULL),
    'skills', coalesce((SELECT jsonb_agg(jsonb_build_object('skill', k.skill, 'score', k.score, 'at', k.scored_at) ORDER BY k.score DESC, k.skill)
                        FROM public.checked_skills(a.id) k), '[]'::jsonb),
    'created_at', sp.created_at
  )
  FROM public.skill_proofs sp
  JOIN public.accounts a ON a.id = sp.account_id
  LEFT JOIN public.candidate_profiles p ON p.id = a.id
  WHERE sp.token = proof_token AND char_length(proof_token) = 32
$$;

-- ---- Second Chance Pool ----
-- Candidates who scored well can choose to be shown to other employers. Names stay hidden until they apply.

CREATE TABLE IF NOT EXISTS public.talent_pool (
  account_id uuid PRIMARY KEY REFERENCES public.accounts(id) ON DELETE CASCADE,
  joined_at  timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.talent_pool ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.talent_pool FROM anon, authenticated;
GRANT SELECT, DELETE, INSERT (account_id) ON public.talent_pool TO authenticated;
GRANT ALL ON public.talent_pool TO service_role;
DROP POLICY IF EXISTS "Own pool place" ON public.talent_pool;
CREATE POLICY "Own pool place" ON public.talent_pool FOR ALL TO authenticated
  USING (account_id = (SELECT auth.uid()))
  WITH CHECK (account_id = (SELECT auth.uid()) AND (SELECT public.my_role()) = 'Candidate');

CREATE TABLE IF NOT EXISTS public.pool_invites (
  id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  candidate_account_id uuid NOT NULL REFERENCES public.talent_pool(account_id) ON DELETE CASCADE,
  job_id               uuid NOT NULL REFERENCES public.jobs(id) ON DELETE CASCADE,
  invited_by           uuid DEFAULT auth.uid() REFERENCES public.accounts(id) ON DELETE SET NULL,
  created_at           timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT pool_invites_once UNIQUE (candidate_account_id, job_id)
);
ALTER TABLE public.pool_invites ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.pool_invites FROM anon, authenticated;
GRANT SELECT, DELETE, INSERT (candidate_account_id, job_id) ON public.pool_invites TO authenticated;
GRANT ALL ON public.pool_invites TO service_role;
DROP POLICY IF EXISTS "Invite from the pool" ON public.pool_invites;
DROP POLICY IF EXISTS "Read invites" ON public.pool_invites;
DROP POLICY IF EXISTS "Remove invites" ON public.pool_invites;
-- Clients invite to their own jobs; account managers and recruiters to any job.
CREATE POLICY "Invite from the pool" ON public.pool_invites FOR INSERT TO authenticated
  WITH CHECK (((SELECT public.is_client()) AND job_id IN (SELECT public.my_job_ids())) OR (SELECT public.is_hiring_staff()));
CREATE POLICY "Read invites" ON public.pool_invites FOR SELECT TO authenticated
  USING (candidate_account_id = (SELECT auth.uid()) OR (SELECT public.is_hiring_staff())
    OR ((SELECT public.is_client()) AND job_id IN (SELECT public.my_job_ids())));
-- The candidate can dismiss an invite.
CREATE POLICY "Remove invites" ON public.pool_invites FOR DELETE TO authenticated
  USING (candidate_account_id = (SELECT auth.uid()) OR (SELECT public.is_hiring_staff()));

-- The pool as employers see it: checked scores, no name and no contact details.
-- Only candidates with an overall rating of 3.5 or more are shown.
CREATE OR REPLACE FUNCTION public.second_chance_pool()
RETURNS TABLE (pool_id uuid, designation text, experience text, primary_skill text, rating numeric, interviews bigint, skills jsonb, joined_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT t.account_id, coalesce(p.designation, ''), coalesce(p.experience, ''), coalesce(p.primary_skill, ''), r.rating, r.n,
         coalesce((SELECT jsonb_agg(jsonb_build_object('skill', k.skill, 'score', k.score) ORDER BY k.score DESC, k.skill)
                   FROM public.checked_skills(t.account_id) k), '[]'::jsonb),
         t.joined_at
  FROM public.talent_pool t
  LEFT JOIN public.candidate_profiles p ON p.id = t.account_id
  CROSS JOIN LATERAL (
    SELECT round(avg(i.rating), 1) AS rating, count(*) AS n FROM public.interviews i JOIN public.candidates c ON c.id = i.candidate_id
    WHERE c.account_id = t.account_id AND i.status = 'completed' AND i.rating IS NOT NULL
  ) r
  WHERE r.rating >= 3.5 AND ((SELECT public.is_client()) OR (SELECT public.is_hiring_staff()))
  ORDER BY r.rating DESC, t.joined_at DESC
$$;

-- The invites a candidate got, with the job, newest first.
CREATE OR REPLACE FUNCTION public.my_pool_invites()
RETURNS TABLE (id uuid, job_code text, title text, company text, invited_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT v.id, j.job_code, j.title, c.name, v.created_at
  FROM public.pool_invites v
  JOIN public.jobs j ON j.id = v.job_id
  JOIN public.companies c ON c.id = j.company_id
  WHERE v.candidate_account_id = auth.uid() AND j.status = 'Active' AND j.ends_on >= current_date
  ORDER BY v.created_at DESC
$$;

-- ---- Did the hire work out? ----
-- 90 days after a client marks a candidate as hired, the client says how it is going.

ALTER TABLE public.candidates ADD COLUMN IF NOT EXISTS hired_at timestamptz;
UPDATE public.candidates SET hired_at = created_at WHERE status = 'hired' AND hired_at IS NULL;

CREATE OR REPLACE FUNCTION public.set_hired_at()
RETURNS trigger LANGUAGE plpgsql SET search_path = ''
AS $$
BEGIN
  IF NEW.status = 'hired' AND (TG_OP = 'INSERT' OR OLD.status IS DISTINCT FROM 'hired') THEN NEW.hired_at := now();
  ELSIF NEW.status IS DISTINCT FROM 'hired' THEN NEW.hired_at := NULL;
  END IF;
  RETURN NEW;
END;
$$;
-- Named after guard_columns, so that trigger checks the row before this one adds the date.
DROP TRIGGER IF EXISTS set_hired_at ON public.candidates;
CREATE TRIGGER set_hired_at BEFORE INSERT OR UPDATE OF status ON public.candidates
  FOR EACH ROW EXECUTE FUNCTION public.set_hired_at();

CREATE TABLE IF NOT EXISTS public.hire_checks (
  candidate_id uuid PRIMARY KEY REFERENCES public.candidates(id) ON DELETE CASCADE,
  outcome      text NOT NULL CHECK (outcome IN ('doing_well', 'okay', 'not_working')),
  answered_by  uuid DEFAULT auth.uid() REFERENCES public.accounts(id) ON DELETE SET NULL,
  answered_at  timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.hire_checks ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.hire_checks FROM anon, authenticated;
-- Saving an answer again changes it, so the page can save with one upsert.
GRANT SELECT, INSERT (candidate_id, outcome), UPDATE (candidate_id, outcome) ON public.hire_checks TO authenticated;
GRANT ALL ON public.hire_checks TO service_role;
DROP POLICY IF EXISTS "Read hire checks" ON public.hire_checks;
DROP POLICY IF EXISTS "Answer hire checks" ON public.hire_checks;
DROP POLICY IF EXISTS "Change hire checks" ON public.hire_checks;
CREATE POLICY "Read hire checks" ON public.hire_checks FOR SELECT TO authenticated
  USING ((SELECT public.is_hiring_staff()) OR ((SELECT public.is_client()) AND candidate_id IN (SELECT public.my_candidate_ids())));
CREATE POLICY "Answer hire checks" ON public.hire_checks FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.is_hiring_staff()) OR ((SELECT public.is_client()) AND candidate_id IN (SELECT public.my_candidate_ids())));
CREATE POLICY "Change hire checks" ON public.hire_checks FOR UPDATE TO authenticated
  USING ((SELECT public.is_hiring_staff()) OR ((SELECT public.is_client()) AND candidate_id IN (SELECT public.my_candidate_ids())))
  WITH CHECK ((SELECT public.is_hiring_staff()) OR ((SELECT public.is_client()) AND candidate_id IN (SELECT public.my_candidate_ids())));

-- ---- Interview within 4 hours ----
-- Times from 30 minutes to 4 hours from now when an interviewer who can sign in is free.
-- Booking one gives the interview to that interviewer at once, so nobody has to pick it up.

CREATE OR REPLACE FUNCTION public.fast_free_interviewers()
RETURNS TABLE (interviewer uuid, at timestamptz) LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT DISTINCT v.id, x.at
  FROM public.interviewer_availability a
  JOIN public.interviewers v ON v.id = a.interviewer_id OR (a.interviewer_id IS NULL AND v.account_id = a.account_id)
  CROSS JOIN LATERAL (SELECT (a.available_date + public.slot_start(a.time_slot)) AT TIME ZONE 'Asia/Kolkata' AS at) x
  WHERE a.available_date BETWEEN (now() AT TIME ZONE 'Asia/Kolkata')::date AND (now() AT TIME ZONE 'Asia/Kolkata')::date + 1
    AND public.slot_start(a.time_slot) IS NOT NULL
    AND v.is_available AND v.account_id IS NOT NULL
    AND x.at BETWEEN now() + INTERVAL '30 minutes' AND now() + INTERVAL '4 hours'
    AND NOT public.is_interviewer_busy(v.id, x.at, '00000000-0000-0000-0000-000000000000')
$$;

CREATE OR REPLACE FUNCTION public.fast_interview_times()
RETURNS TABLE (starts_at timestamptz) LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
DECLARE person uuid;
BEGIN
  IF public.my_role() IS DISTINCT FROM 'Candidate' THEN RETURN; END IF;
  SELECT c.id INTO person FROM public.candidates c WHERE c.account_id = auth.uid();
  RETURN QUERY
  SELECT f.at FROM public.fast_free_interviewers() f
  WHERE NOT EXISTS (SELECT 1 FROM public.interviews i WHERE i.candidate_id = person AND i.status = 'scheduled'
    AND i.scheduled_at > f.at - INTERVAL '1 hour' AND i.scheduled_at < f.at + INTERVAL '1 hour')
  GROUP BY f.at
  -- Interviews that still wait for an interviewer need one of these people too.
  HAVING count(*) > (SELECT count(*) FROM public.interviews i
    WHERE i.status = 'scheduled' AND i.interviewer_id IS NULL
      AND i.scheduled_at > f.at - INTERVAL '1 hour' AND i.scheduled_at < f.at + INTERVAL '1 hour')
  ORDER BY f.at;
END;
$$;

CREATE OR REPLACE FUNCTION public.book_fast_interview(at timestamptz, wanted_skills text[])
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  me public.accounts;
  person uuid;
  chosen uuid;
  booked uuid;
BEGIN
  SELECT * INTO me FROM public.accounts WHERE id = auth.uid() FOR UPDATE;
  IF me.role IS DISTINCT FROM 'Candidate' THEN RAISE EXCEPTION 'not_candidate'; END IF;
  IF wanted_skills IS NULL OR cardinality(wanted_skills) NOT BETWEEN 1 AND 6
    OR cardinality(wanted_skills) <> (SELECT count(DISTINCT s) FROM unnest(wanted_skills) s JOIN public.skills k ON k.name = s)
  THEN RAISE EXCEPTION 'bad_skills'; END IF;

  SELECT id INTO person FROM public.candidates WHERE account_id = me.id;
  IF person IS NULL THEN
    INSERT INTO public.candidates AS c (full_name, email, phone, primary_skill_id, registration_source, account_id)
    VALUES (me.full_name, me.email,
      (SELECT nullif(mobile, '') FROM public.candidate_profiles WHERE id = me.id),
      (SELECT id FROM public.skills WHERE name = wanted_skills[1]), 'self_registered', me.id)
    ON CONFLICT (email) DO UPDATE SET account_id = EXCLUDED.account_id WHERE c.account_id IS NULL
    RETURNING id INTO person;
    IF person IS NULL THEN RAISE EXCEPTION 'not_candidate'; END IF;
  END IF;

  IF (SELECT count(*) FROM public.interviews WHERE candidate_id = person AND status = 'scheduled' AND scheduled_at > now()) >= 5
  THEN RAISE EXCEPTION 'too_many'; END IF;
  IF EXISTS (SELECT 1 FROM public.interviews WHERE candidate_id = person AND status = 'scheduled'
    AND scheduled_at > at - INTERVAL '1 hour' AND scheduled_at < at + INTERVAL '1 hour') THEN RAISE EXCEPTION 'time_taken'; END IF;
  PERFORM pg_advisory_xact_lock(hashtext('interview_times'));
  IF at IS NULL OR at NOT IN (SELECT starts_at FROM public.fast_interview_times()) THEN RAISE EXCEPTION 'bad_time'; END IF;

  -- Someone who interviews for the main skill first, then the best rated.
  SELECT f.interviewer INTO chosen
  FROM public.fast_free_interviewers() f JOIN public.interviewers v ON v.id = f.interviewer
  WHERE f.at = book_fast_interview.at
  ORDER BY (v.primary_skill_id IS NOT DISTINCT FROM (SELECT id FROM public.skills WHERE name = wanted_skills[1])) DESC, v.rating_avg DESC, random()
  LIMIT 1;
  IF chosen IS NULL THEN RAISE EXCEPTION 'bad_time'; END IF;

  INSERT INTO public.interviews (candidate_id, interviewer_id, skill_id, skills, scheduled_at)
  VALUES (person, chosen, (SELECT id FROM public.skills WHERE name = wanted_skills[1]), wanted_skills, at)
  RETURNING id INTO booked;
  RETURN booked;
END;
$$;

-- ---- Who may call the functions ----

REVOKE ALL ON FUNCTION public.checked_skills(uuid), public.skill_proof(text), public.second_chance_pool(), public.my_pool_invites(),
  public.set_hired_at(), public.fast_free_interviewers(), public.fast_interview_times(), public.book_fast_interview(timestamptz, text[])
  FROM PUBLIC, anon, authenticated;
-- The shared link works without signing in.
GRANT EXECUTE ON FUNCTION public.skill_proof(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.second_chance_pool(), public.my_pool_invites(), public.fast_interview_times(),
  public.book_fast_interview(timestamptz, text[]) TO authenticated;

COMMIT;

NOTIFY pgrst, 'reload schema';
