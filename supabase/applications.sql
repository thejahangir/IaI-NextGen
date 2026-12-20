-- Job applications. Run once in the Supabase SQL Editor, after jobs.sql.
-- Then run auth.sql, which decides who may read and change applications.
-- Safe to run again: it keeps saved applications and only adds samples that are missing.
--
-- Note: running seed.sql again deletes the jobs, and that also deletes the applications.
-- Run jobs.sql, this file and then auth.sql again to bring the samples back.

BEGIN;

CREATE TABLE IF NOT EXISTS public.applications (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id           uuid NOT NULL REFERENCES public.jobs(id) ON DELETE CASCADE,
  candidate_email  text NOT NULL CHECK (char_length(candidate_email) BETWEEN 3 AND 254),
  candidate_name   text NOT NULL CHECK (char_length(candidate_name) BETWEEN 1 AND 150),
  -- The candidate's skills and average interview rating on the day they applied.
  skills           text[] NOT NULL DEFAULT '{}' CHECK (cardinality(skills) <= 50),
  interview_rating numeric(2, 1) CHECK (interview_rating BETWEEN 0 AND 5),
  status           text NOT NULL DEFAULT 'Applied'
                   CHECK (status IN ('Applied', 'In Review', 'Interview Scheduled', 'Selected', 'Not Selected', 'Withdrawn')),
  applied_at       timestamptz NOT NULL DEFAULT now(),
  -- One application for each job. Applying again after withdrawing reuses the same row.
  CONSTRAINT applications_once_per_job UNIQUE (job_id, candidate_email)
);

CREATE INDEX IF NOT EXISTS idx_applications_candidate ON public.applications (candidate_email, applied_at DESC);

-- Nobody can read or change applications until auth.sql adds the rules for each role.
ALTER TABLE public.applications ENABLE ROW LEVEL SECURITY;
GRANT ALL ON public.applications TO service_role;

-- Sample applications, for the jobs in jobs.sql.
INSERT INTO public.applications (job_id, candidate_email, candidate_name, skills, interview_rating, status, applied_at)
SELECT j.id, s.email, s.name, s.skills, s.rating, s.status, now() - s.days_ago * INTERVAL '1 day'
FROM (VALUES
  ('JC-1003', 'candidate@gmail.com', 'Vikram Candidate', ARRAY['React.js', 'JavaScript', 'TypeScript', 'HTML/CSS', 'System Design', 'Node.js'], 4.2, 'Interview Scheduled', 5),
  ('JC-1002', 'candidate@gmail.com', 'Vikram Candidate', ARRAY['React.js', 'JavaScript', 'TypeScript', 'HTML/CSS', 'System Design', 'Node.js'], 4.2, 'In Review', 3),
  ('JC-1008', 'candidate@gmail.com', 'Vikram Candidate', ARRAY['React.js', 'JavaScript', 'TypeScript', 'HTML/CSS', 'System Design', 'Node.js'], 4.2, 'Not Selected', 10),
  ('JC-1001', 'neha.kapoor@example.com', 'Neha Kapoor', ARRAY['React', 'TypeScript', 'Tailwind CSS', 'Next.js'], 4.6, 'In Review', 2),
  ('JC-1001', 'arjun.nair@example.com', 'Arjun Nair', ARRAY['React', 'JavaScript', 'HTML/CSS'], 3.8, 'Applied', 1),
  ('JC-1001', 'meera.iyer@example.com', 'Meera Iyer', ARRAY['Flutter', 'Figma'], NULL, 'Applied', 1),
  ('JC-1004', 'arjun.nair@example.com', 'Arjun Nair', ARRAY['React', 'JavaScript', 'SQL'], 3.8, 'Not Selected', 1),
  ('JC-1006', 'kabir.singh@example.com', 'Kabir Singh', ARRAY['AWS', 'Kubernetes', 'Python', 'Go'], 4.4, 'Interview Scheduled', 3)
) AS s (job_code, email, name, skills, rating, status, days_ago)
JOIN public.jobs j ON j.job_code = s.job_code
ON CONFLICT (job_id, candidate_email) DO NOTHING;

COMMIT;

-- Make the new table visible to the API straight away.
NOTIFY pgrst, 'reload schema';

-- You should see 8 applications.
SELECT j.job_code, j.title, a.candidate_name, a.status
FROM public.applications a JOIN public.jobs j ON j.id = a.job_id
ORDER BY j.job_code, a.applied_at;
