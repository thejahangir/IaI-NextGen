-- Real interviews: booking, picking up, new times, scores and feedback.
-- Run in the Supabase SQL Editor after auth.sql and demo_accounts.sql. Safe to run again.
-- Run it again after seed.sql, which clears every interview.
-- Booking also needs the table of free times, from roles_schema.sql and superadmin_wiring.sql.
--
-- How it works:
--   1. Interviewers add their free times. A candidate books one of them. No interviewer is chosen yet.
--   2. An interviewer picks it up and adds a meeting link.
--   3. After the interview the interviewer scores each skill and writes feedback.
--   4. The candidate sees the scores and the feedback, and recruiters see the average.
-- Candidates and interviewers only use the views and functions below, never the table itself.

BEGIN;

-- ---- Who is who ----

-- Connects the people on the SuperAdmin pages with their logins.
ALTER TABLE public.candidates   ADD COLUMN IF NOT EXISTS account_id uuid UNIQUE REFERENCES public.accounts(id) ON DELETE SET NULL;
ALTER TABLE public.interviewers ADD COLUMN IF NOT EXISTS account_id uuid UNIQUE REFERENCES public.accounts(id) ON DELETE SET NULL;

CREATE OR REPLACE FUNCTION public.link_account()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  IF NEW.role = 'Candidate' THEN
    UPDATE public.candidates SET account_id = NEW.id
    WHERE account_id IS NULL AND lower(email) = lower(NEW.email) AND NOT EXISTS (SELECT 1 FROM public.candidates WHERE account_id = NEW.id);
  ELSIF NEW.role = 'Interviewer' THEN
    UPDATE public.interviewers SET account_id = NEW.id
    WHERE account_id IS NULL AND lower(email) = lower(NEW.email) AND NOT EXISTS (SELECT 1 FROM public.interviewers WHERE account_id = NEW.id);
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS link_account ON public.accounts;
CREATE TRIGGER link_account AFTER INSERT OR UPDATE OF email, role ON public.accounts
  FOR EACH ROW EXECUTE FUNCTION public.link_account();

-- Accounts made before this file.
UPDATE public.accounts SET role = role;

-- ---- Interviews ----

-- Made again below. They would block a change of the columns they read.
DROP VIEW IF EXISTS public.candidate_interviews, public.interviewer_interviews, public.interview_requests;

ALTER TABLE public.interviews
  ADD COLUMN IF NOT EXISTS skills text[] NOT NULL DEFAULT '{}',
  -- A new time the candidate asked for. The old time counts until the interviewer accepts.
  ADD COLUMN IF NOT EXISTS requested_at timestamptz,
  -- [{"skill": "React", "score": 4}, ...]
  ADD COLUMN IF NOT EXISTS scores jsonb NOT NULL DEFAULT '[]',
  ADD COLUMN IF NOT EXISTS did_well text CHECK (char_length(did_well) <= 2000),
  ADD COLUMN IF NOT EXISTS work_on text CHECK (char_length(work_on) <= 2000),
  -- A short message from the interviewer, such as why the interview moves. The candidate sees it.
  ADD COLUMN IF NOT EXISTS candidate_note text CHECK (char_length(candidate_note) <= 600),
  ADD COLUMN IF NOT EXISTS candidate_note_at timestamptz;
-- The rating is the average of the scores, such as 4.3.
DO $$ BEGIN
  -- Only the first time: access_rules.sql uses this column, so it cannot change later.
  IF (SELECT numeric_scale FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'interviews' AND column_name = 'rating') IS DISTINCT FROM 1 THEN
    ALTER TABLE public.interviews ALTER COLUMN rating TYPE numeric(2, 1);
  END IF;
END $$;

-- The start of a free time, such as "02:00 PM - 03:00 PM". Null when the text is not a time.
CREATE OR REPLACE FUNCTION public.slot_start(slot text)
RETURNS time LANGUAGE plpgsql IMMUTABLE SET search_path = ''
AS $$
DECLARE
  part text[] := regexp_match(slot, '^\s*(\d{1,2}):([0-5]\d)\s*([ap]m)?', 'i');
  hour integer := part[1]::integer;
BEGIN
  IF part[3] IS NULL THEN
    RETURN CASE WHEN hour < 24 THEN make_time(hour, part[2]::integer, 0) END;
  END IF;
  RETURN CASE WHEN hour BETWEEN 1 AND 12 THEN make_time(hour % 12 + CASE WHEN lower(part[3]) = 'pm' THEN 12 ELSE 0 END, part[2]::integer, 0) END;
END;
$$;

-- ---- What each person sees ----

-- These views read the tables as their owner on purpose: each one returns only the person's own rows.
CREATE VIEW public.candidate_interviews WITH (security_barrier = true) AS
SELECT i.id, i.scheduled_at, i.status, i.rating, i.scores, i.did_well, i.work_on,
       CASE WHEN cardinality(i.skills) > 0 THEN i.skills ELSE array_remove(ARRAY[s.name], NULL) END AS skills,
       v.full_name AS interviewer_name,
       CASE WHEN i.status = 'scheduled' THEN i.meeting_link END AS meeting_link,
       CASE WHEN i.status = 'scheduled' AND i.requested_at > now() THEN i.requested_at END AS requested_at,
       i.candidate_note, i.candidate_note_at
FROM public.interviews i
JOIN public.candidates c ON c.id = i.candidate_id
LEFT JOIN public.interviewers v ON v.id = i.interviewer_id
LEFT JOIN public.skills s ON s.id = i.skill_id
WHERE c.account_id = (SELECT auth.uid());

CREATE VIEW public.interviewer_interviews WITH (security_barrier = true) AS
SELECT i.id, i.scheduled_at, i.status, i.rating, i.scores, i.did_well, i.work_on,
       CASE WHEN cardinality(i.skills) > 0 THEN i.skills ELSE array_remove(ARRAY[s.name], NULL) END AS skills,
       c.full_name AS candidate_name, p.experience, i.meeting_link,
       CASE WHEN i.status = 'scheduled' AND i.requested_at > now() THEN i.requested_at END AS requested_at,
       -- What the interviewer needs to get ready: no contact details and no pay.
       p.designation, p.primary_skill, p.skills AS profile_skills, p.education, i.rated_at
FROM public.interviews i
JOIN public.candidates c ON c.id = i.candidate_id
JOIN public.interviewers v ON v.id = i.interviewer_id
LEFT JOIN public.candidate_profiles p ON p.id = c.account_id
LEFT JOIN public.skills s ON s.id = i.skill_id
WHERE v.account_id = (SELECT auth.uid()) AND (SELECT public.my_role()) = 'Interviewer';

-- Interviews without an interviewer. The candidate's name is left out until somebody picks it up.
CREATE VIEW public.interview_requests WITH (security_barrier = true) AS
SELECT i.id, i.scheduled_at, p.experience,
       CASE WHEN cardinality(i.skills) > 0 THEN i.skills ELSE array_remove(ARRAY[s.name], NULL) END AS skills
FROM public.interviews i
JOIN public.candidates c ON c.id = i.candidate_id
LEFT JOIN public.candidate_profiles p ON p.id = c.account_id
LEFT JOIN public.skills s ON s.id = i.skill_id
WHERE i.status = 'scheduled' AND i.interviewer_id IS NULL AND i.scheduled_at > now()
  AND (SELECT public.my_role()) = 'Interviewer';

-- ---- Candidates ----

-- The times this candidate can book, from tomorrow up to 60 days ahead. To move an interview, give its id:
-- when an interviewer has picked it up, only the times of that interviewer count.
CREATE OR REPLACE FUNCTION public.open_interview_times(interview uuid DEFAULT NULL)
RETURNS TABLE (starts_at timestamptz) LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  -- Never the id of a real interview, so nothing is left out when booking a new one.
  this uuid := coalesce(interview, '00000000-0000-0000-0000-000000000000');
  today date := (now() AT TIME ZONE 'Asia/Kolkata')::date;
  person uuid;
  moved public.interviews;
BEGIN
  IF public.my_role() IS DISTINCT FROM 'Candidate' THEN RETURN; END IF;
  SELECT c.id INTO person FROM public.candidates c WHERE c.account_id = auth.uid();
  IF interview IS NOT NULL THEN
    SELECT * INTO moved FROM public.interviews i WHERE i.id = interview AND i.candidate_id = person AND i.status = 'scheduled';
    IF moved.id IS NULL THEN RETURN; END IF;
  END IF;

  RETURN QUERY
  WITH free AS (
    -- Interviewers add their own times with their login. A SuperAdmin adds times for people on the list of interviewers.
    SELECT DISTINCT coalesce(v.id, a.account_id) AS who, v.id AS listed,
           (a.available_date + public.slot_start(a.time_slot)) AT TIME ZONE 'Asia/Kolkata' AS at
    FROM public.interviewer_availability a
    LEFT JOIN public.interviewers v ON v.id = a.interviewer_id OR (a.interviewer_id IS NULL AND v.account_id = a.account_id)
    WHERE a.available_date BETWEEN today + 1 AND today + 60 AND public.slot_start(a.time_slot) IS NOT NULL
      AND coalesce(v.is_available, true)
      AND (a.interviewer_id IS NOT NULL OR EXISTS (SELECT 1 FROM public.accounts x WHERE x.id = a.account_id AND x.role = 'Interviewer'))
      AND (moved.interviewer_id IS NULL OR v.id = moved.interviewer_id)
  )
  SELECT f.at FROM free f
  WHERE NOT public.is_interviewer_busy(f.listed, f.at, this)
    AND f.at IS DISTINCT FROM moved.scheduled_at
    AND NOT EXISTS (SELECT 1 FROM public.interviews i WHERE i.candidate_id = person AND i.status = 'scheduled' AND i.id <> this
      AND i.scheduled_at > f.at - INTERVAL '1 hour' AND i.scheduled_at < f.at + INTERVAL '1 hour')
  GROUP BY f.at
  -- Interviews that still wait for an interviewer need one of these people too.
  HAVING moved.interviewer_id IS NOT NULL OR count(*) > (SELECT count(*) FROM public.interviews i
    WHERE i.status = 'scheduled' AND i.interviewer_id IS NULL AND i.id <> this
      AND i.scheduled_at > f.at - INTERVAL '1 hour' AND i.scheduled_at < f.at + INTERVAL '1 hour')
  ORDER BY f.at;
END;
$$;

CREATE OR REPLACE FUNCTION public.book_interview(at timestamptz, wanted_skills text[])
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  me public.accounts;
  person uuid;
  booked uuid;
BEGIN
  -- The lock stops two bookings at the same moment.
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
  -- One booking at a time, so two candidates cannot take the last free interviewer together.
  PERFORM pg_advisory_xact_lock(hashtext('interview_times'));
  IF at NOT IN (SELECT starts_at FROM public.open_interview_times()) OR at IS NULL THEN RAISE EXCEPTION 'bad_time'; END IF;

  INSERT INTO public.interviews (candidate_id, skill_id, skills, scheduled_at)
  VALUES (person, (SELECT id FROM public.skills WHERE name = wanted_skills[1]), wanted_skills, at)
  RETURNING id INTO booked;
  RETURN booked;
END;
$$;

-- Moves the interview at once when nobody picked it up yet. Otherwise it asks the interviewer.
CREATE OR REPLACE FUNCTION public.request_new_time(interview uuid, at timestamptz)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE person uuid;
BEGIN
  SELECT c.id INTO person FROM public.candidates c WHERE c.account_id = auth.uid() FOR UPDATE;
  IF EXISTS (SELECT 1 FROM public.interviews WHERE candidate_id = person AND status = 'scheduled' AND id <> interview
    AND scheduled_at > at - INTERVAL '1 hour' AND scheduled_at < at + INTERVAL '1 hour') THEN RAISE EXCEPTION 'time_taken'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.interviews WHERE id = interview AND candidate_id = person AND status = 'scheduled' AND scheduled_at > now())
  THEN RAISE EXCEPTION 'changed'; END IF;
  PERFORM pg_advisory_xact_lock(hashtext('interview_times'));
  IF at NOT IN (SELECT starts_at FROM public.open_interview_times(interview)) OR at IS NULL THEN RAISE EXCEPTION 'bad_time'; END IF;
  UPDATE public.interviews SET
    scheduled_at = CASE WHEN interviewer_id IS NULL THEN at ELSE scheduled_at END,
    requested_at = CASE WHEN interviewer_id IS NULL THEN NULL ELSE at END
  WHERE id = interview AND candidate_id = person AND status = 'scheduled' AND scheduled_at > now();
  IF NOT FOUND THEN RAISE EXCEPTION 'changed'; END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.cancel_interview(interview uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  UPDATE public.interviews SET status = 'cancelled', requested_at = NULL
  WHERE id = interview AND status = 'scheduled' AND scheduled_at > now()
    AND candidate_id = (SELECT id FROM public.candidates WHERE account_id = auth.uid());
  IF NOT FOUND THEN RAISE EXCEPTION 'changed'; END IF;
END;
$$;

-- ---- Interviewers ----

-- The id of the signed-in interviewer. The row stays locked, so one person cannot take two interviews at once.
CREATE OR REPLACE FUNCTION public.lock_interviewer()
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  me public.accounts;
  person uuid;
BEGIN
  SELECT * INTO me FROM public.accounts WHERE id = auth.uid();
  IF me.role IS DISTINCT FROM 'Interviewer' THEN RAISE EXCEPTION 'not_interviewer'; END IF;
  SELECT id INTO person FROM public.interviewers WHERE account_id = me.id FOR UPDATE;
  IF person IS NULL THEN
    INSERT INTO public.interviewers AS v (full_name, email, account_id) VALUES (me.full_name, me.email, me.id)
    ON CONFLICT (email) DO UPDATE SET account_id = EXCLUDED.account_id WHERE v.account_id IS NULL
    RETURNING id INTO person;
    IF person IS NULL THEN RAISE EXCEPTION 'not_interviewer'; END IF;
  END IF;
  RETURN person;
END;
$$;

CREATE OR REPLACE FUNCTION public.is_interviewer_busy(person uuid, at timestamptz, besides uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT EXISTS (SELECT 1 FROM public.interviews WHERE interviewer_id = person AND status = 'scheduled' AND id <> besides
    AND scheduled_at > at - INTERVAL '1 hour' AND scheduled_at < at + INTERVAL '1 hour')
$$;

CREATE OR REPLACE FUNCTION public.pick_up_interview(interview uuid, link text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  person uuid := public.lock_interviewer();
  at timestamptz;
BEGIN
  IF link IS NULL OR link !~ '^https://[^\s<>"]+$' OR char_length(link) > 500 THEN RAISE EXCEPTION 'bad_link'; END IF;
  SELECT scheduled_at INTO at FROM public.interviews
  WHERE id = interview AND status = 'scheduled' AND interviewer_id IS NULL AND scheduled_at > now() FOR UPDATE;
  IF at IS NULL THEN RAISE EXCEPTION 'taken'; END IF;
  IF public.is_interviewer_busy(person, at, interview) THEN RAISE EXCEPTION 'busy'; END IF;
  UPDATE public.interviews SET interviewer_id = person, meeting_link = link WHERE id = interview;
END;
$$;

CREATE OR REPLACE FUNCTION public.set_meeting_link(interview uuid, link text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE person uuid := public.lock_interviewer();
BEGIN
  IF link IS NULL OR link !~ '^https://[^\s<>"]+$' OR char_length(link) > 500 THEN RAISE EXCEPTION 'bad_link'; END IF;
  UPDATE public.interviews SET meeting_link = link WHERE id = interview AND interviewer_id = person AND status = 'scheduled';
  IF NOT FOUND THEN RAISE EXCEPTION 'changed'; END IF;
END;
$$;

-- The interviewer cannot come: others can pick the interview up again.
-- Older versions took no message.
DROP FUNCTION IF EXISTS public.give_back_interview(uuid);
DROP FUNCTION IF EXISTS public.answer_new_time(uuid, boolean);

-- A message for the candidate: empty keeps the last one.
CREATE OR REPLACE FUNCTION public.clean_note(note text)
RETURNS text LANGUAGE sql IMMUTABLE SET search_path = ''
AS $$ SELECT nullif(left(trim(coalesce(note, '')), 600), '') $$;

CREATE OR REPLACE FUNCTION public.give_back_interview(interview uuid, note text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE person uuid := public.lock_interviewer();
BEGIN
  -- A time the candidate asked for takes effect now, because there is nobody left to ask.
  UPDATE public.interviews SET interviewer_id = NULL, meeting_link = NULL, requested_at = NULL,
    candidate_note = coalesce(public.clean_note(note), candidate_note),
    candidate_note_at = CASE WHEN public.clean_note(note) IS NULL THEN candidate_note_at ELSE now() END,
    scheduled_at = CASE WHEN requested_at > now() THEN requested_at ELSE scheduled_at END
  WHERE id = interview AND interviewer_id = person AND status = 'scheduled' AND scheduled_at > now();
  IF NOT FOUND THEN RAISE EXCEPTION 'changed'; END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.answer_new_time(interview uuid, accept boolean, note text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  person uuid := public.lock_interviewer();
  at timestamptz;
BEGIN
  SELECT requested_at INTO at FROM public.interviews
  WHERE id = interview AND interviewer_id = person AND status = 'scheduled' AND requested_at > now() FOR UPDATE;
  IF at IS NULL THEN RAISE EXCEPTION 'changed'; END IF;
  IF accept AND public.is_interviewer_busy(person, at, interview) THEN RAISE EXCEPTION 'busy'; END IF;
  UPDATE public.interviews SET scheduled_at = CASE WHEN accept THEN at ELSE scheduled_at END, requested_at = NULL,
    candidate_note = coalesce(public.clean_note(note), candidate_note),
    candidate_note_at = CASE WHEN public.clean_note(note) IS NULL THEN candidate_note_at ELSE now() END
  WHERE id = interview;
END;
$$;

-- new_scores: {"React": 4, "SQL": 3}, with a score from 1 to 5 for every booked skill.
CREATE OR REPLACE FUNCTION public.save_interview_feedback(interview uuid, new_scores jsonb, went_well text, improve text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  person uuid := public.lock_interviewer();
  row public.interviews;
  booked text[];
  average numeric(2, 1);
BEGIN
  SELECT * INTO row FROM public.interviews
  WHERE id = interview AND interviewer_id = person AND status IN ('scheduled', 'completed') AND scheduled_at <= now() FOR UPDATE;
  IF row.id IS NULL THEN RAISE EXCEPTION 'changed'; END IF;
  went_well := trim(went_well);
  improve := trim(improve);
  IF coalesce(char_length(went_well), 0) NOT BETWEEN 1 AND 2000 OR coalesce(char_length(improve), 0) NOT BETWEEN 1 AND 2000
  THEN RAISE EXCEPTION 'bad_feedback'; END IF;

  booked := CASE WHEN cardinality(row.skills) > 0 THEN row.skills ELSE ARRAY(SELECT name FROM public.skills WHERE id = row.skill_id) END;
  IF new_scores IS NULL OR jsonb_typeof(new_scores) <> 'object' OR cardinality(booked) = 0
    OR (SELECT count(*) FROM jsonb_object_keys(new_scores)) <> cardinality(booked)
    OR EXISTS (SELECT 1 FROM unnest(booked) s WHERE coalesce(new_scores ->> s, '') !~ '^[1-5]$')
  THEN RAISE EXCEPTION 'bad_scores'; END IF;

  SELECT round(avg((new_scores ->> s)::integer), 1) INTO average FROM unnest(booked) s;
  UPDATE public.interviews SET
    status = 'completed', rating = average, rated_at = now(), requested_at = NULL,
    scores = (SELECT jsonb_agg(jsonb_build_object('skill', s, 'score', (new_scores ->> s)::integer) ORDER BY n) FROM unnest(booked) WITH ORDINALITY AS b (s, n)),
    did_well = went_well, work_on = improve,
    -- The SuperAdmin pages show one text.
    feedback = 'What went well: ' || went_well || E'\nWhat to work on: ' || improve
  WHERE id = interview;

  IF row.rated_at IS NULL THEN
    UPDATE public.interviewers SET total_interviews = total_interviews + 1 WHERE id = person;
    INSERT INTO public.activity_logs (action_type, description, entity_id)
    SELECT 'interview_rated', c.full_name || ' was rated ' || average || ' of 5', interview FROM public.candidates c WHERE c.id = row.candidate_id;
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.mark_no_show(interview uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE person uuid := public.lock_interviewer();
BEGIN
  UPDATE public.interviews SET status = 'no_show', requested_at = NULL
  WHERE id = interview AND interviewer_id = person AND status = 'scheduled' AND scheduled_at <= now();
  IF NOT FOUND THEN RAISE EXCEPTION 'changed'; END IF;
END;
$$;

-- ---- Who may do what ----

-- Older versions of this file allowed four fixed times.
DROP FUNCTION IF EXISTS public.is_interview_time(timestamptz);

REVOKE ALL ON public.candidate_interviews, public.interviewer_interviews, public.interview_requests FROM anon, authenticated;
GRANT SELECT ON public.candidate_interviews, public.interviewer_interviews, public.interview_requests TO authenticated;

REVOKE ALL ON FUNCTION public.clean_note(text), public.link_account(), public.lock_interviewer(), public.is_interviewer_busy(uuid, timestamptz, uuid), public.slot_start(text),
  public.open_interview_times(uuid),
  public.book_interview(timestamptz, text[]), public.request_new_time(uuid, timestamptz), public.cancel_interview(uuid),
  public.pick_up_interview(uuid, text), public.set_meeting_link(uuid, text), public.give_back_interview(uuid, text), public.answer_new_time(uuid, boolean, text),
  public.save_interview_feedback(uuid, jsonb, text, text), public.mark_no_show(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.open_interview_times(uuid), public.book_interview(timestamptz, text[]), public.request_new_time(uuid, timestamptz), public.cancel_interview(uuid),
  public.pick_up_interview(uuid, text), public.set_meeting_link(uuid, text), public.give_back_interview(uuid, text), public.answer_new_time(uuid, boolean, text),
  public.save_interview_feedback(uuid, jsonb, text, text), public.mark_no_show(uuid) TO authenticated;

-- ---- Samples for the demo candidate and the demo interviewer ----

DO $$
DECLARE
  who public.accounts;
  candidate uuid;
  interviewer uuid;
  today date := (now() AT TIME ZONE 'Asia/Kolkata')::date;
BEGIN
  SELECT * INTO who FROM public.accounts WHERE email = 'candidate@gmail.com' AND role = 'Candidate';
  IF who.id IS NULL THEN RETURN; END IF;
  SELECT id INTO candidate FROM public.candidates WHERE account_id = who.id;
  IF candidate IS NULL THEN
    INSERT INTO public.candidates (full_name, email, registration_source, account_id)
    VALUES (who.full_name, who.email, 'self_registered', who.id) RETURNING id INTO candidate;
  END IF;
  -- Only once, so that running this file again keeps what you changed.
  IF EXISTS (SELECT 1 FROM public.interviews WHERE candidate_id = candidate) THEN RETURN; END IF;

  SELECT * INTO who FROM public.accounts WHERE email = 'interviewer@iaminterviewed.com' AND role = 'Interviewer';
  IF who.id IS NOT NULL THEN
    SELECT id INTO interviewer FROM public.interviewers WHERE account_id = who.id;
    IF interviewer IS NULL THEN
      INSERT INTO public.interviewers (full_name, email, account_id) VALUES (who.full_name, who.email, who.id) RETURNING id INTO interviewer;
    END IF;
  END IF;

  INSERT INTO public.interviews (candidate_id, interviewer_id, skill_id, skills, scheduled_at, status, rating, rated_at, scores, did_well, work_on, feedback)
  SELECT candidate, (SELECT id FROM public.interviewers WHERE full_name = s.who LIMIT 1), (SELECT id FROM public.skills WHERE name = s.skill), ARRAY[s.skill],
         (today - s.days + TIME '11:30') AT TIME ZONE 'Asia/Kolkata', 'completed', s.score, (today - s.days + TIME '18:00') AT TIME ZONE 'Asia/Kolkata',
         jsonb_build_array(jsonb_build_object('skill', s.skill, 'score', s.score)), s.well, s.work, 'What went well: ' || s.well || E'\nWhat to work on: ' || s.work
  FROM (VALUES
    ('React', 4, 'Aarohi Patel', 12, 'Built the component quickly and kept its state simple.', 'Find the cause of slow rendering before trying a fix. Practise with the React profiler.'),
    ('System Design', 3, 'Siddharth Menon', 20, 'Asked good questions about the users first.', 'Cover caching and what happens when a service fails.'),
    ('JavaScript', 5, 'Amit Kumar', 34, 'Explained closures and async code with clear examples.', 'Nothing major. Keep explaining your thinking out loud.'),
    ('HTML/CSS', 5, 'Rahul Joshi', 48, 'Built a responsive layout that also worked with a keyboard.', 'Nothing major. Learn container queries next.'),
    ('TypeScript', 4, 'Amit Kumar', 60, 'Typed the form data correctly without help.', 'Use generics in place of repeated types.')
  ) AS s (skill, score, who, days, well, work);

  -- One that still needs feedback, one tomorrow, and one that nobody picked up yet.
  INSERT INTO public.interviews (candidate_id, interviewer_id, skill_id, skills, scheduled_at, meeting_link)
  SELECT candidate, CASE WHEN s.taken THEN interviewer END, (SELECT id FROM public.skills WHERE name = s.skills[1]), s.skills,
         (today + s.days + s.at) AT TIME ZONE 'Asia/Kolkata', CASE WHEN s.taken AND interviewer IS NOT NULL THEN 'https://meet.google.com/abc-defg-hij' END
  FROM (VALUES
    (ARRAY['Node.js', 'SQL'], -1, TIME '14:00', true),
    (ARRAY['React', 'System Design'], 1, TIME '16:00', true),
    (ARRAY['JavaScript', 'HTML/CSS'], 3, TIME '11:30', false)
  ) AS s (skills, days, at, taken);
END $$;

COMMIT;

NOTIFY pgrst, 'reload schema';

-- You should see 8 interviews of Vikram Candidate at the top of this list, when the demo accounts exist.
SELECT c.full_name AS candidate, i.skills, i.scheduled_at, i.status, i.rating
FROM public.interviews i JOIN public.candidates c ON c.id = i.candidate_id
ORDER BY (c.email = 'candidate@gmail.com') DESC, i.scheduled_at DESC;
