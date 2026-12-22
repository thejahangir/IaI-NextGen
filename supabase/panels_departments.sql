-- Links a company's own interview panel to interviews, and its departments to jobs.
-- Run in the Supabase SQL Editor after access_rules.sql. Safe to run again: it keeps all data.

BEGIN;

-- Which member of the company's own panel takes part in an interview. Empty when nobody from the company joins.
ALTER TABLE public.interviews ADD COLUMN IF NOT EXISTS panel_id uuid REFERENCES public.company_panels(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_interviews_panel ON public.interviews (panel_id) WHERE panel_id IS NOT NULL;

-- Which department of the company a job is for.
ALTER TABLE public.jobs ADD COLUMN IF NOT EXISTS department_id uuid REFERENCES public.company_departments(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_jobs_department ON public.jobs (department_id) WHERE department_id IS NOT NULL;

-- A panel member or department must belong to the same company as the interview or job.
CREATE OR REPLACE FUNCTION public.same_company_links()
RETURNS trigger LANGUAGE plpgsql SET search_path = ''
AS $$
DECLARE
  owner uuid;
  target uuid;
BEGIN
  IF TG_TABLE_NAME = 'interviews' THEN
    IF NEW.panel_id IS NULL THEN RETURN NEW; END IF;
    SELECT company_id INTO owner FROM public.company_panels WHERE id = NEW.panel_id;
    target := coalesce(NEW.company_id, (SELECT company_id FROM public.candidates WHERE id = NEW.candidate_id));
    IF owner IS NULL OR owner IS DISTINCT FROM target THEN
      RAISE EXCEPTION 'This panel member belongs to another company.';
    END IF;
  ELSE
    IF NEW.department_id IS NULL THEN RETURN NEW; END IF;
    SELECT company_id INTO owner FROM public.company_departments WHERE id = NEW.department_id;
    IF owner IS NULL OR owner IS DISTINCT FROM NEW.company_id THEN
      RAISE EXCEPTION 'This department belongs to another company.';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS same_company_panel ON public.interviews;
CREATE TRIGGER same_company_panel BEFORE INSERT OR UPDATE OF panel_id, company_id ON public.interviews
  FOR EACH ROW EXECUTE FUNCTION public.same_company_links();
DROP TRIGGER IF EXISTS same_company_department ON public.jobs;
CREATE TRIGGER same_company_department BEFORE INSERT OR UPDATE OF department_id, company_id ON public.jobs
  FOR EACH ROW EXECUTE FUNCTION public.same_company_links();

-- A client may also choose the panel member of an interview and the department of a job.
-- The same lists are in access_rules.sql, so running that file again keeps them.
DROP TRIGGER IF EXISTS guard_columns ON public.interviews;
CREATE TRIGGER guard_columns BEFORE UPDATE ON public.interviews FOR EACH ROW
  EXECUTE FUNCTION public.guard_columns('{"Antern Client": ["scheduled_at", "interviewer_id", "meeting_link", "status", "panel_id"]}');
DROP TRIGGER IF EXISTS guard_columns ON public.jobs;
CREATE TRIGGER guard_columns BEFORE UPDATE ON public.jobs FOR EACH ROW
  EXECUTE FUNCTION public.guard_columns('{"Antern Client": ["status", "assigned_to", "department_id"]}');

COMMIT;

NOTIFY pgrst, 'reload schema';
