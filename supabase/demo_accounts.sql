-- One demo account for each role. Run in the Supabase SQL Editor, after auth.sql.
--
-- 1. Change the password on the marked line. Use at least 10 characters, and never save the real one in this file:
--    this project is public on GitHub.
-- 2. Run it. Every demo account gets that password. Run it again to change the password.
--
-- Only for testing. Delete these users (Authentication > Users) before real people use the app.

DO $$
DECLARE
  demo_password constant text := 'CHANGE-ME';   -- <<< change this
  person record;
  user_id uuid;
BEGIN
  IF char_length(demo_password) < 10 THEN
    RAISE EXCEPTION 'The password on the marked line has only % characters. Use at least 10.', char_length(demo_password);
  END IF;

  FOR person IN SELECT * FROM (VALUES
    ('superadmin@iaminterviewed.com',      'System SuperAdmin',       'SuperAdmin'),
    ('accountmanager@company.com',         'Sam Account Manager',     'Account Manager'),
    ('client@company.com',                 'Esha Client',             'Antern Client'),
    ('recruiter@company.com',              'Aarohi Recruiter',        'Antern Recruiter'),
    ('vendor@agency.com',                  'Rahul Vendor',            'Vendor'),
    ('vendorrecruiter@iaminterviewed.com', 'Global Vendor Recruiter', 'Vendor Recruiter'),
    ('interviewer@iaminterviewed.com',     'Deepak Interviewer',      'Interviewer'),
    ('candidate@gmail.com',                'Vikram Candidate',        'Candidate')
  ) AS p (email, full_name, role)
  LOOP
    SELECT id INTO user_id FROM auth.users WHERE email = person.email;

    IF user_id IS NULL THEN
      user_id := gen_random_uuid();
      INSERT INTO auth.users (
        instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
        raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
        confirmation_token, recovery_token, email_change, email_change_token_new)
      VALUES (
        '00000000-0000-0000-0000-000000000000', user_id, 'authenticated', 'authenticated', person.email,
        extensions.crypt(demo_password, extensions.gen_salt('bf')), now(),
        '{"provider": "email", "providers": ["email"]}', jsonb_build_object('full_name', person.full_name), now(), now(),
        '', '', '', '');
      INSERT INTO auth.identities (id, user_id, provider_id, provider, identity_data, last_sign_in_at, created_at, updated_at)
      VALUES (gen_random_uuid(), user_id, user_id::text, 'email',
        jsonb_build_object('sub', user_id::text, 'email', person.email, 'email_verified', true), now(), now(), now());
    ELSE
      UPDATE auth.users
      SET encrypted_password = extensions.crypt(demo_password, extensions.gen_salt('bf')),
          email_confirmed_at = coalesce(email_confirmed_at, now()), updated_at = now()
      WHERE id = user_id;
    END IF;

    UPDATE public.accounts SET role = person.role, full_name = person.full_name WHERE id = user_id;
  END LOOP;

  -- The sample applications and a sample profile for the demo candidate.
  UPDATE public.applications a SET account_id = c.id
  FROM public.accounts c WHERE a.account_id IS NULL AND lower(a.candidate_email) = c.email;

  INSERT INTO public.candidate_profiles (id, mobile, linkedin, github, designation, experience, primary_skill, skills, education, city, current_pay, notice_period)
  SELECT id, '+91 9876543210', 'linkedin.com/in/example', 'github.com/example', 'Senior Software Engineer', '6-8 Years', 'React.js',
         ARRAY['React.js', 'JavaScript', 'TypeScript', 'HTML/CSS', 'System Design', 'Node.js'], 'B.Tech, Computer Science', 'Bangalore, India', '25,00,000 INR', '30 Days'
  FROM public.accounts WHERE email = 'candidate@gmail.com'
  ON CONFLICT (id) DO NOTHING;
END $$;

-- You should see 8 demo accounts.
SELECT email, role FROM public.accounts ORDER BY role;
