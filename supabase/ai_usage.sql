-- Daily limit for AI calls. Run once in the Supabase SQL Editor. Safe to run again.
-- It adds one small table and one function, and does not touch your existing data.

CREATE TABLE IF NOT EXISTS public.ai_usage (
  day   date PRIMARY KEY,
  calls integer NOT NULL DEFAULT 0
);

-- No policies on purpose: browsers cannot read or change the counter.
ALTER TABLE public.ai_usage ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.ai_usage FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.ai_usage TO service_role;

-- Adds one to today's count. Returns false, without counting, once the limit is reached.
CREATE OR REPLACE FUNCTION public.claim_ai_call(daily_limit integer)
RETURNS boolean
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  INSERT INTO public.ai_usage AS u (day, calls)
  VALUES (current_date, 1)
  ON CONFLICT (day) DO UPDATE SET calls = u.calls + 1
  WHERE u.calls < daily_limit;
  RETURN FOUND;
END;
$$;

REVOKE ALL ON FUNCTION public.claim_ai_call(integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_ai_call(integer) TO service_role;

-- Make the new function visible to the API straight away.
NOTIFY pgrst, 'reload schema';
