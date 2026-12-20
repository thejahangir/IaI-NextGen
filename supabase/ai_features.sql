-- Data for the AI features. Run once in the Supabase SQL Editor, after interviews.sql and profile_views.sql.
-- Safe to run again.
--
--   1. Application note: a short note from the candidate, saved with the application.
--   2. My rating balance: an interviewer's average score per skill, next to the average of other interviewers.
--   3. Data clean-up finder: records the SuperAdmin should check, and two safe fixes.
--   4. Ask about the platform: counts the AI answers from. Only counts, never names or contact details.

BEGIN;

-- ---- 1. Application note ----

ALTER TABLE public.applications ADD COLUMN IF NOT EXISTS note text;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'applications_note_length') THEN
    ALTER TABLE public.applications ADD CONSTRAINT applications_note_length CHECK (char_length(note) <= 1000);
  END IF;
END $$;

-- The candidate's own application for this job. An empty note removes it.
CREATE OR REPLACE FUNCTION public.set_application_note(job uuid, message text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  clean text := nullif(btrim(message), '');
BEGIN
  IF public.my_role() IS DISTINCT FROM 'Candidate' THEN RAISE EXCEPTION 'not_candidate'; END IF;
  IF char_length(clean) > 1000 THEN RAISE EXCEPTION 'note_too_long'; END IF;
  UPDATE public.applications a SET note = clean
  WHERE a.job_id = job AND a.account_id = auth.uid() AND a.status <> 'Withdrawn';
  IF NOT FOUND THEN RAISE EXCEPTION 'not_applied'; END IF;
END;
$$;

-- ---- 2. My rating balance ----

-- For each skill I have scored: how many scores I gave and their average, and the same for all other
-- interviewers together. Their average is only shown when it is based on at least 3 scores.
CREATE OR REPLACE FUNCTION public.my_rating_balance()
RETURNS TABLE (skill text, my_count integer, my_average numeric, others_count integer, others_average numeric)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  me uuid;
BEGIN
  IF public.my_role() IS DISTINCT FROM 'Interviewer' THEN RAISE EXCEPTION 'not_interviewer'; END IF;
  SELECT i.id INTO me FROM public.interviewers i WHERE i.account_id = auth.uid();
  IF me IS NULL THEN RETURN; END IF;

  RETURN QUERY
  WITH scored AS (
    -- One row for every skill score.
    SELECT iv.interviewer_id AS who, e ->> 'skill' AS name, (e ->> 'score')::numeric AS score
    FROM public.interviews iv,
      jsonb_array_elements(CASE WHEN jsonb_typeof(iv.scores) = 'array' THEN iv.scores ELSE '[]'::jsonb END) e
    WHERE iv.status = 'completed' AND iv.interviewer_id IS NOT NULL
      AND coalesce(e ->> 'skill', '') <> '' AND coalesce(e ->> 'score', '') ~ '^[1-5]$'
    UNION ALL
    -- Older interviews without scores: the rating counts for the interview's skill.
    SELECT iv.interviewer_id, coalesce(sk.name, iv.skills[1]), iv.rating
    FROM public.interviews iv LEFT JOIN public.skills sk ON sk.id = iv.skill_id
    WHERE iv.status = 'completed' AND iv.interviewer_id IS NOT NULL AND iv.rating IS NOT NULL
      AND (jsonb_typeof(iv.scores) IS DISTINCT FROM 'array' OR jsonb_array_length(iv.scores) = 0)
      AND coalesce(sk.name, iv.skills[1], '') <> ''
  ),
  mine AS (SELECT DISTINCT s.name FROM scored s WHERE s.who = me)
  SELECT m.name,
    (count(*) FILTER (WHERE s.who = me))::integer,
    round(avg(s.score) FILTER (WHERE s.who = me), 2),
    (count(*) FILTER (WHERE s.who <> me))::integer,
    CASE WHEN count(*) FILTER (WHERE s.who <> me) >= 3 THEN round(avg(s.score) FILTER (WHERE s.who <> me), 2) END
  FROM mine m JOIN scored s ON s.name = m.name
  GROUP BY m.name
  ORDER BY 2 DESC, 1;
END;
$$;

-- ---- 3. Data clean-up finder ----

-- At most 50 records of each kind. item is the id the fix or the link needs.
CREATE OR REPLACE FUNCTION public.data_cleanup_report()
RETURNS TABLE (kind text, item uuid, label text, detail text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  today date := (now() AT TIME ZONE 'Asia/Kolkata')::date;
BEGIN
  IF public.my_role() IS DISTINCT FROM 'SuperAdmin' THEN RAISE EXCEPTION 'not_superadmin'; END IF;

  -- Free times whose time cannot be read, so candidates never see them.
  RETURN QUERY
  SELECT 'bad_free_time', f.id, f.time_slot, coalesce(a.full_name, 'Unknown interviewer') || ', ' || to_char(f.available_date, 'DD Mon YYYY')
  FROM public.interviewer_availability f LEFT JOIN public.accounts a ON a.id = f.account_id
  WHERE public.slot_start(f.time_slot) IS NULL
  ORDER BY f.available_date DESC LIMIT 50;

  -- Client logins without a company see no jobs or candidates.
  RETURN QUERY
  SELECT 'client_without_company', a.id, a.full_name, a.email
  FROM public.accounts a LEFT JOIN public.client_profiles cp ON cp.id = a.id
  WHERE a.role = 'Antern Client' AND cp.company_id IS NULL
  ORDER BY a.created_at DESC LIMIT 50;

  -- Interviews still marked as scheduled two days after their time.
  RETURN QUERY
  SELECT 'stale_interview', i.id, coalesce(c.full_name, 'Unknown candidate'),
    to_char(i.scheduled_at AT TIME ZONE 'Asia/Kolkata', 'DD Mon YYYY, HH12:MI AM')
      || CASE WHEN i.interviewer_id IS NULL THEN ', no interviewer' ELSE '' END
  FROM public.interviews i LEFT JOIN public.candidates c ON c.id = i.candidate_id
  WHERE i.status = 'scheduled' AND i.scheduled_at < now() - interval '2 days'
  ORDER BY i.scheduled_at LIMIT 50;

  -- Candidates who share a phone number (the last 10 digits), so they may be the same person.
  RETURN QUERY
  WITH phones AS (
    SELECT c.id, c.full_name, c.created_at, right(regexp_replace(c.phone, '\D', '', 'g'), 10) AS digits
    FROM public.candidates c
    WHERE length(regexp_replace(coalesce(c.phone, ''), '\D', '', 'g')) >= 10
  ), counted AS (
    SELECT p.*, count(*) OVER (PARTITION BY p.digits) AS same FROM phones p
  )
  SELECT 'duplicate_phone', x.id, x.full_name, 'Same phone number as ' || (x.same - 1) || ' other candidate' || CASE WHEN x.same > 2 THEN 's' ELSE '' END
  FROM counted x WHERE x.same > 1
  ORDER BY x.digits, x.created_at LIMIT 50;

  -- Jobs still marked as active after their end date.
  RETURN QUERY
  SELECT 'expired_job', j.id, j.job_code || ' ' || j.title, 'Ended on ' || to_char(j.ends_on, 'DD Mon YYYY')
  FROM public.jobs j
  WHERE j.status = 'Active' AND j.ends_on < today
  ORDER BY j.ends_on LIMIT 50;
END;
$$;

-- The two fixes that are safe to do from the list. Everything else is a link to the right page.
CREATE OR REPLACE FUNCTION public.fix_cleanup_item(kind text, item uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  IF public.my_role() IS DISTINCT FROM 'SuperAdmin' THEN RAISE EXCEPTION 'not_superadmin'; END IF;
  IF kind = 'bad_free_time' THEN
    DELETE FROM public.interviewer_availability f WHERE f.id = item AND public.slot_start(f.time_slot) IS NULL;
  ELSIF kind = 'expired_job' THEN
    UPDATE public.jobs j SET status = 'Inactive'
    WHERE j.id = item AND j.status = 'Active' AND j.ends_on < (now() AT TIME ZONE 'Asia/Kolkata')::date;
  ELSE
    RAISE EXCEPTION 'cannot_fix';
  END IF;
  IF NOT FOUND THEN RAISE EXCEPTION 'already_fixed'; END IF;
END;
$$;

-- ---- 4. Ask about the platform ----

-- Counts and averages only. The AI answers questions from this and nothing else.
CREATE OR REPLACE FUNCTION public.platform_facts()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  today date := (now() AT TIME ZONE 'Asia/Kolkata')::date;
  facts jsonb;
BEGIN
  IF public.my_role() IS DISTINCT FROM 'SuperAdmin' THEN RAISE EXCEPTION 'not_superadmin'; END IF;

  SELECT jsonb_build_object(
    'today', today,
    'accountsByRole', (SELECT coalesce(jsonb_object_agg(role, n), '{}') FROM (SELECT a.role, count(*) AS n FROM public.accounts a GROUP BY a.role) r),
    'candidates', (SELECT count(*) FROM public.candidates),
    'candidatesByStatus', (SELECT coalesce(jsonb_object_agg(status, n), '{}') FROM (SELECT c.status, count(*) AS n FROM public.candidates c GROUP BY c.status) r),
    'candidatesAddedLast30Days', (SELECT count(*) FROM public.candidates c WHERE c.created_at >= now() - interval '30 days'),
    'topCandidateSkills', (
      SELECT coalesce(jsonb_agg(jsonb_build_object('skill', name, 'candidates', n) ORDER BY n DESC), '[]')
      FROM (SELECT s.name, count(*) AS n FROM public.candidates c JOIN public.skills s ON s.id = c.primary_skill_id
            GROUP BY s.name ORDER BY count(*) DESC LIMIT 10) r),
    'interviewers', (SELECT count(*) FROM public.interviewers),
    'interviewersAvailable', (SELECT count(*) FROM public.interviewers i WHERE i.is_available),
    'freeTimesNext7Days', (SELECT count(*) FROM public.interviewer_availability f
                           WHERE f.available_date BETWEEN today AND today + 7 AND public.slot_start(f.time_slot) IS NOT NULL),
    'interviewsByStatus', (SELECT coalesce(jsonb_object_agg(status, n), '{}') FROM (SELECT i.status, count(*) AS n FROM public.interviews i GROUP BY i.status) r),
    'interviewsLast7Days', (SELECT coalesce(jsonb_object_agg(status, n), '{}') FROM (
      SELECT i.status, count(*) AS n FROM public.interviews i
      WHERE i.scheduled_at >= now() - interval '7 days' AND i.scheduled_at < now() GROUP BY i.status) r),
    'interviewsLast30Days', (SELECT coalesce(jsonb_object_agg(status, n), '{}') FROM (
      SELECT i.status, count(*) AS n FROM public.interviews i
      WHERE i.scheduled_at >= now() - interval '30 days' AND i.scheduled_at < now() GROUP BY i.status) r),
    'upcomingInterviews', (SELECT count(*) FROM public.interviews i WHERE i.status = 'scheduled' AND i.scheduled_at >= now()),
    'upcomingWithoutInterviewer', (SELECT count(*) FROM public.interviews i
                                   WHERE i.status = 'scheduled' AND i.scheduled_at >= now() AND i.interviewer_id IS NULL),
    'averageRating', (SELECT round(avg(i.rating), 2) FROM public.interviews i WHERE i.status = 'completed' AND i.rating IS NOT NULL),
    'ratingBySkill', (
      SELECT coalesce(jsonb_agg(jsonb_build_object('skill', name, 'interviews', n, 'averageRating', avg_rating) ORDER BY n DESC), '[]')
      FROM (SELECT coalesce(s.name, i.skills[1]) AS name, count(*) AS n, round(avg(i.rating), 2) AS avg_rating
            FROM public.interviews i LEFT JOIN public.skills s ON s.id = i.skill_id
            WHERE i.status = 'completed' AND i.rating IS NOT NULL AND coalesce(s.name, i.skills[1]) IS NOT NULL
            GROUP BY 1 ORDER BY count(*) DESC LIMIT 10) r),
    'companiesByStatus', (SELECT coalesce(jsonb_object_agg(status, n), '{}') FROM (SELECT c.status, count(*) AS n FROM public.companies c GROUP BY c.status) r),
    'openJobs', (SELECT count(*) FROM public.jobs j WHERE j.status = 'Active' AND today BETWEEN j.starts_on AND j.ends_on),
    'openJobsBySkill', (
      SELECT coalesce(jsonb_agg(jsonb_build_object('skill', name, 'jobs', n) ORDER BY n DESC), '[]')
      FROM (SELECT j.skills[1] AS name, count(*) AS n FROM public.jobs j
            WHERE j.status = 'Active' AND today BETWEEN j.starts_on AND j.ends_on
            GROUP BY 1 ORDER BY count(*) DESC LIMIT 10) r),
    'applicationsByStatus', (SELECT coalesce(jsonb_object_agg(status, n), '{}') FROM (SELECT a.status, count(*) AS n FROM public.applications a GROUP BY a.status) r),
    'applicationsLast30Days', (SELECT count(*) FROM public.applications a WHERE a.applied_at >= now() - interval '30 days'),
    'escalationsByStatus', (SELECT coalesce(jsonb_object_agg(status, n), '{}') FROM (SELECT e.status, count(*) AS n FROM public.client_escalations e GROUP BY e.status) r),
    'followUpsDueTodayOrLate', (SELECT count(*) FROM public.follow_ups f WHERE f.status = 'pending' AND f.due_date <= today)
  ) INTO facts;
  RETURN facts;
END;
$$;

REVOKE ALL ON FUNCTION public.set_application_note(uuid, text), public.my_rating_balance(), public.data_cleanup_report(),
  public.fix_cleanup_item(text, uuid), public.platform_facts() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_application_note(uuid, text), public.my_rating_balance(), public.data_cleanup_report(),
  public.fix_cleanup_item(text, uuid), public.platform_facts() TO authenticated;

COMMIT;

NOTIFY pgrst, 'reload schema';
