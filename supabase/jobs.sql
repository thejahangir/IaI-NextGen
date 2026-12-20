-- Jobs table. Run once in the Supabase SQL Editor, after schema.sql and seed.sql.
-- Then run auth.sql, which decides who may read and change jobs.
-- Safe to run again: it keeps your jobs and only adds sample jobs that are missing.
--
-- Note: running seed.sql again clears the companies, and that also deletes the jobs.
-- Run this file again afterwards to bring the sample jobs back.

BEGIN;

CREATE TABLE IF NOT EXISTS public.jobs (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  job_code         text NOT NULL UNIQUE CHECK (char_length(job_code) BETWEEN 1 AND 30),
  title            text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 150),
  company_id       uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  city_id          uuid REFERENCES public.cities(id) ON DELETE SET NULL,
  work_mode        text NOT NULL DEFAULT 'On-site' CHECK (work_mode IN ('On-site', 'Hybrid', 'Remote')),
  job_type         text NOT NULL DEFAULT 'Full Time' CHECK (job_type IN ('Full Time', 'Part Time', 'Contract', 'Internship')),
  -- Skill names. The first one is the primary skill.
  skills           text[] NOT NULL CHECK (cardinality(skills) BETWEEN 1 AND 15),
  min_experience   smallint NOT NULL CHECK (min_experience BETWEEN 0 AND 50),
  max_experience   smallint NOT NULL CHECK (max_experience BETWEEN 0 AND 50),
  -- Yearly pay in lakhs of rupees.
  min_pay          numeric(6, 1) CHECK (min_pay >= 0),
  max_pay          numeric(6, 1) NOT NULL CHECK (max_pay > 0),
  description      text NOT NULL CHECK (char_length(description) BETWEEN 1 AND 10000),
  starts_on        date NOT NULL DEFAULT current_date,
  ends_on          date NOT NULL DEFAULT current_date + 30,
  status           text NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Pending', 'Inactive')),
  posted_by        text,
  -- Recruiter notes such as client inputs. The candidate pages never ask for this column.
  internal         jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (pg_column_size(internal) < 20000),
  created_at       timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT jobs_experience_order CHECK (max_experience >= min_experience),
  CONSTRAINT jobs_pay_order CHECK (min_pay IS NULL OR max_pay >= min_pay),
  CONSTRAINT jobs_dates_order CHECK (ends_on >= starts_on)
);

CREATE INDEX IF NOT EXISTS idx_jobs_company_id ON public.jobs (company_id);
CREATE INDEX IF NOT EXISTS idx_jobs_city_id ON public.jobs (city_id);
CREATE INDEX IF NOT EXISTS idx_jobs_open ON public.jobs (starts_on DESC) WHERE status = 'Active';

-- Nobody can read or change jobs until auth.sql adds the rules for each role.
ALTER TABLE public.jobs ENABLE ROW LEVEL SECURITY;
GRANT ALL ON public.jobs TO service_role;

-- Skills that jobs often need and seed.sql does not have. Add more on the Primary Skills page.
INSERT INTO public.skills (name, category) VALUES
  ('JavaScript', 'Frontend'), ('TypeScript', 'Frontend'), ('HTML/CSS', 'Frontend'), ('Tailwind CSS', 'Frontend'),
  ('Figma', 'Frontend'), ('MongoDB', 'Backend'), ('System Design', 'Full Stack')
ON CONFLICT (name) DO NOTHING;

-- Sample jobs, for the companies and cities in seed.sql.
INSERT INTO public.jobs
  (job_code, title, company_id, city_id, work_mode, job_type, skills, min_experience, max_experience, min_pay, max_pay, starts_on, ends_on, status, posted_by, description)
SELECT
  s.code, s.title, c.id, city.id, s.mode, s.type, s.skills, s.min_exp, s.max_exp, s.min_pay, s.max_pay,
  current_date - s.days_ago, current_date + 60, s.status, s.posted_by, s.description
FROM (VALUES
  ('JC-1001', 'Senior Frontend Engineer', 'Razorpay', 'Bengaluru', 'Hybrid', 'Full Time', ARRAY['React', 'TypeScript', 'Tailwind CSS'], 5, 8, 25.0, 35.0, 2, 'Active', 'Rohan Gupta',
   E'Build the payment screens that merchants use every day.\n\nWhat you will do\n- Build and test React screens\n- Improve page speed\n- Review code with the team\n\nWhat you need\n- React and TypeScript\n- Experience with Tailwind CSS'),
  ('JC-1002', 'Full Stack Developer', 'Swiggy', 'Bengaluru', 'Remote', 'Full Time', ARRAY['Node.js', 'React', 'MongoDB'], 3, 5, 18.0, 25.0, 5, 'Active', 'Priya Desai',
   E'Work on the tools that restaurant partners use to manage orders.\n\nWhat you will do\n- Build APIs in Node.js\n- Build screens in React\n\nWhat you need\n- Node.js and React\n- Experience with MongoDB'),
  ('JC-1003', 'UI Engineer', 'CRED', 'Mumbai', 'On-site', 'Full Time', ARRAY['React', 'Figma', 'HTML/CSS'], 4, 7, 20.0, 30.0, 7, 'Active', 'Rohan Gupta',
   E'Turn designs into smooth, accessible screens.\n\nWhat you will do\n- Build shared components\n- Work closely with designers\n\nWhat you need\n- React and strong HTML/CSS\n- Able to work from Figma files'),
  ('JC-1004', 'Backend Engineer', 'Flipkart', 'Bengaluru', 'Hybrid', 'Full Time', ARRAY['Java', 'SQL', 'System Design'], 4, 8, 24.0, 38.0, 1, 'Active', 'Sameer Verma',
   E'Build order services that stay fast during big sales.\n\nWhat you will do\n- Design and build Java services\n- Tune slow database queries\n\nWhat you need\n- Java and SQL\n- Good system design skills'),
  ('JC-1005', 'Frontend Developer', 'Zoho', 'Chennai', 'On-site', 'Full Time', ARRAY['JavaScript', 'HTML/CSS'], 1, 3, 7.0, 12.0, 3, 'Active', 'Priya Desai',
   E'Build screens for business apps used around the world.\n\nWhat you will do\n- Build and fix web pages\n- Write simple tests\n\nWhat you need\n- JavaScript and HTML/CSS'),
  ('JC-1006', 'Cloud Engineer', 'TCS', 'Hyderabad', 'Hybrid', 'Contract', ARRAY['AWS', 'Kubernetes', 'Python'], 6, 10, 22.0, 32.0, 4, 'Active', 'Sameer Verma',
   E'Run cloud systems for a banking client.\n\nWhat you will do\n- Automate releases\n- Keep services secure and available\n\nWhat you need\n- AWS and Kubernetes\n- Python scripting'),
  ('JC-1007', 'QA Automation Engineer', 'Freshworks', 'Chennai', 'Hybrid', 'Full Time', ARRAY['QA Automation', 'JavaScript'], 3, 6, 12.0, 20.0, 6, 'Pending', 'Priya Desai',
   E'Build automated tests for customer support software.\n\nWhat you need\n- Test automation\n- JavaScript'),
  ('JC-1008', 'Data Engineer', 'Infosys', 'Pune', 'On-site', 'Full Time', ARRAY['Python', 'SQL', 'AWS'], 4, 7, 16.0, 24.0, 12, 'Inactive', 'Rohan Gupta',
   E'Build data pipelines for retail clients.\n\nWhat you need\n- Python and SQL\n- AWS')
) AS s (code, title, company, city, mode, type, skills, min_exp, max_exp, min_pay, max_pay, days_ago, status, posted_by, description)
JOIN public.companies c ON c.name = s.company
LEFT JOIN public.cities city ON city.name = s.city AND city.country = 'India'
ON CONFLICT (job_code) DO NOTHING;

COMMIT;

-- Make the new table visible to the API straight away.
NOTIFY pgrst, 'reload schema';

-- You should see 8 jobs.
SELECT job_code, title, status FROM public.jobs ORDER BY job_code;
