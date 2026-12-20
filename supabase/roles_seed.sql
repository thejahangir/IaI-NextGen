-- =============================================================================
-- IamInterviewed (IaI) Seed Data for Extended Role Modules
-- Run AFTER roles_schema.sql (and demo_accounts.sql if you have demo accounts).
-- Safe to run multiple times (idempotent).
-- =============================================================================

BEGIN;

TRUNCATE TABLE
  public.company_departments,
  public.company_designations,
  public.company_domains,
  public.company_sub_users,
  public.vendor_users,
  public.vendors,
  public.company_panels,
  public.interview_processes
CASCADE;

-- 1. Company Departments (10 records)
INSERT INTO public.company_departments (company_id, name, description)
SELECT c.id, d.name, d.description
FROM (VALUES
  ('Wipro',   'Engineering',       'Develops and maintains core software products and cloud platforms.'),
  ('Wipro',   'Quality Assurance', 'Ensures software reliability through automated and manual testing.'),
  ('TCS',     'Cloud & DevOps',    'Manages CI/CD pipelines, Kubernetes infrastructure, and site reliability.'),
  ('TCS',     'Human Resources',   'Oversees talent acquisition, onboarding, and employee engagement.'),
  ('Razorpay','Payments Platform', 'Builds high-throughput merchant payment gateways and APIs.'),
  ('Razorpay','Product Design',    'Crafts intuitive merchant dashboards and design systems.'),
  ('Swiggy',  'Data & AI',         'Builds real-time dispatch optimization and ML recommendation models.'),
  ('Flipkart','Supply Chain Tech', 'Architects distributed fulfillment and warehouse automation systems.'),
  ('Infosys', 'Enterprise SaaS',   'Delivers global enterprise consulting and digital transformation.'),
  ('Zoho',    'Customer Success',  'Supports global B2B SaaS deployments and technical onboarding.')
) AS d (company_name, name, description)
JOIN public.companies c ON c.name = d.company_name;

-- 2. Company Designations (10 records)
INSERT INTO public.company_designations (company_id, name, description)
SELECT c.id, d.name, d.description
FROM (VALUES
  ('Wipro',   'Software Engineer',         'Develops and tests full-stack web applications and services.'),
  ('Wipro',   'Senior Software Engineer',  'Leads feature delivery, code reviews, and technical mentoring.'),
  ('TCS',     'Tech Lead',                 'Architects distributed services and guides engineering squads.'),
  ('TCS',     'QA Automation Engineer',    'Builds Playwright and Cypress end-to-end verification suites.'),
  ('Razorpay','Frontend Architect',        'Owns design systems, web performance, and React architecture.'),
  ('Razorpay','Backend Staff Engineer',    'Designs fault-tolerant financial ledgers and microservices.'),
  ('Swiggy',  'ML Engineer',               'Trains and deploys production ranking and ETA prediction models.'),
  ('Flipkart','DevOps Lead',               'Maintains multi-region Kubernetes clusters and observability.'),
  ('Infosys', 'Engineering Manager',       'Manages delivery milestones, hiring panels, and team growth.'),
  ('Zoho',    'Product Manager',           'Defines product roadmap, backlog priorities, and customer metrics.')
) AS d (company_name, name, description)
JOIN public.companies c ON c.name = d.company_name;

-- 3. Company Domains (10 records)
INSERT INTO public.company_domains (company_id, name, description)
SELECT c.id, d.name, d.description
FROM (VALUES
  ('Razorpay','Fintech',                 'Digital payments, banking APIs, and merchant settlement systems.'),
  ('Swiggy',  'Hyperlocal Commerce',     'Real-time logistics, food delivery, and quick-commerce marketplaces.'),
  ('Flipkart','E-Commerce',              'High-scale retail storefronts, catalog search, and checkout systems.'),
  ('Zoho',    'Enterprise SaaS',         'Cloud business productivity suites, CRM, and finance automation.'),
  ('Wipro',   'Healthcare Tech',         'HIPAA-compliant clinical workflows and patient data platforms.'),
  ('TCS',     'Banking & Capital Markets','Core banking modernization and regulatory reporting platforms.'),
  ('Infosys', 'Telecommunications',      '5G OSS/BSS orchestration and enterprise network analytics.'),
  ('HCLTech', 'Cybersecurity',           'Zero-trust identity, SOC automation, and cloud security posture.'),
  ('Freshworks','Customer Experience',   'Omnichannel helpdesk, CRM, and AI-assisted support workflows.'),
  ('CRED',    'Consumer Fintech',        'Credit card rewards, wealth management, and UPI ecosystems.')
) AS d (company_name, name, description)
JOIN public.companies c ON c.name = d.company_name;

-- 4. Company Sub-Users (8 records)
INSERT INTO public.company_sub_users (company_id, full_name, email, role, department, location, reporting_to)
SELECT c.id, u.full_name, u.email, u.role, u.department, u.location, u.reporting_to
FROM (VALUES
  ('Wipro',   'Aarav Sharma',  'aarav.sharma@wipro.com',   'Power User',    'Engineering',       'Bengaluru', 'Kavya Nair'),
  ('Wipro',   'Priya Patel',   'priya.patel@wipro.com',    'Coordinator',   'Quality Assurance', 'Pune',      'Aarav Sharma'),
  ('TCS',     'Vikram Singh',  'vikram.singh@tcs.com',     'Standard User', 'Cloud & DevOps',    'Mumbai',    'Sameer Verma'),
  ('TCS',     'Neha Gupta',    'neha.gupta@tcs.com',       'Reviewer',      'Human Resources',   'Hyderabad', 'Vikram Singh'),
  ('Razorpay','Rohan Desai',   'rohan.desai@razorpay.com', 'Power User',    'Payments Platform', 'Bengaluru', 'Esha Client'),
  ('Swiggy',  'Anjali Reddy',  'anjali.reddy@swiggy.in',   'Coordinator',   'Data & AI',         'Bengaluru', 'Esha Client'),
  ('Flipkart','Kiran Verma',   'kiran.verma@flipkart.com', 'Standard User', 'Supply Chain Tech', 'Bengaluru', 'Sameer Verma'),
  ('Zoho',    'Sneha Iyer',    'sneha.iyer@zohocorp.com',  'Read-Only',     'Customer Success',  'Chennai',   'Esha Client')
) AS u (company_name, full_name, email, role, department, location, reporting_to)
JOIN public.companies c ON c.name = u.company_name;

-- 5. Vendors (6 records)
INSERT INTO public.vendors (id, company_id, name, email, phone, contract_start, contract_end)
SELECT v.id::uuid, c.id, v.name, v.email, v.phone, v.c_start::date, v.c_end::date
FROM (VALUES
  ('b0000000-0000-0000-0000-000000000001', 'Wipro',    'Apex Talent Partners',    'contact@apextalent.in',    '+91 98201 10001', '2026-01-01', '2027-06-30'),
  ('b0000000-0000-0000-0000-000000000002', 'TCS',      'Quantum Staffing Group',  'hiring@quantumstaff.in',   '+91 98201 10002', '2026-02-01', '2027-02-01'),
  ('b0000000-0000-0000-0000-000000000003', 'Razorpay', 'NexGen Tech Recruiters',  'team@nexgenrec.io',        '+91 98201 10003', '2026-03-15', '2027-03-14'),
  ('b0000000-0000-0000-0000-000000000004', 'Swiggy',   'Elevate IT Consulting',   'partners@elevateit.in',    '+91 98201 10004', '2026-04-01', '2027-03-31'),
  ('b0000000-0000-0000-0000-000000000005', 'Flipkart', 'Prime Source Solutions',  'desk@primesource.co.in',   '+91 98201 10005', '2026-05-01', '2027-04-30'),
  ('b0000000-0000-0000-0000-000000000006', 'Infosys',  'Global Hire Collective',  'hello@globalhire.com',     '+91 98201 10006', '2026-06-01', '2027-05-31')
) AS v (id, company_name, name, email, phone, c_start, c_end)
JOIN public.companies c ON c.name = v.company_name;

-- 6. Vendor Users (6 records)
INSERT INTO public.vendor_users (vendor_id, full_name, email, phone, assigned_job_id)
SELECT v.vendor_id::uuid, v.full_name, v.email, v.phone, j.id
FROM (VALUES
  ('b0000000-0000-0000-0000-000000000001', 'Ramesh Nair',     'ramesh@apextalent.in',   '+91 98100 30001', 'JC-1001'),
  ('b0000000-0000-0000-0000-000000000001', 'Swati Deshmukh',  'swati@apextalent.in',    '+91 98100 30002', 'JC-1002'),
  ('b0000000-0000-0000-0000-000000000002', 'Manish Kulkarni', 'manish@quantumstaff.in', '+91 98100 30003', 'JC-1006'),
  ('b0000000-0000-0000-0000-000000000003', 'Pooja Joshi',     'pooja@nexgenrec.io',     '+91 98100 30004', 'JC-1003'),
  ('b0000000-0000-0000-0000-000000000004', 'Arjun Menon',     'arjun@elevateit.in',     '+91 98100 30005', 'JC-1004'),
  ('b0000000-0000-0000-0000-000000000005', 'Kavita Rao',      'kavita@primesource.co.in','+91 98100 30006', 'JC-1005')
) AS v (vendor_id, full_name, email, phone, job_code)
LEFT JOIN public.jobs j ON j.job_code = v.job_code;

-- 7. Company Panels (8 records)
INSERT INTO public.company_panels (company_id, full_name, email, phone, primary_skills, city, experience)
SELECT c.id, p.full_name, p.email, p.phone, p.skills, p.city, p.exp
FROM (VALUES
  ('Razorpay', 'Aarohi Patel',        'aarohi.patel@razorpay.com', '+91 98450 40001', 'React, Next.js, TypeScript', 'Bengaluru', '7 Years'),
  ('TCS',      'Amit Kumar',          'amit.kumar@tcs.com',        '+91 98450 40002', 'Node.js, PostgreSQL, AWS',   'Hyderabad', '9 Years'),
  ('Wipro',    'Chandan Das',         'chandan.das@wipro.com',     '+91 98450 40003', 'Python, FastAPI, SQL',       'Bengaluru', '8 Years'),
  ('Flipkart', 'Siddharth Menon',     'siddharth.m@flipkart.com',  '+91 98450 40004', 'Go, Kubernetes, Kafka',      'Bengaluru', '7 Years'),
  ('Swiggy',   'Elena Vance',         'elena.v@swiggy.in',         '+91 98450 40005', 'AI/ML, Python, PyTorch',     'Bengaluru', '8 Years'),
  ('Infosys',  'Ananya Deshmukh',     'ananya.d@infosys.com',      '+91 98450 40006', 'Java, Spring Boot, SQL',     'Mumbai',    '10 Years'),
  ('Zoho',     'Meenakshi Iyer',      'meenakshi.i@zohocorp.com',  '+91 98450 40007', 'AWS, Docker, Terraform',     'Chennai',   '11 Years'),
  ('Freshworks','Pooja Kulkarni',     'pooja.k@freshworks.com',    '+91 98450 40008', 'QA Automation, Playwright',  'Pune',      '6 Years')
) AS p (company_name, full_name, email, phone, skills, city, exp)
JOIN public.companies c ON c.name = p.company_name;

-- 8. Interview Processes (sample rounds linked to seeded jobs)
INSERT INTO public.interview_processes (job_id, round_number, round_name, round_type, description)
SELECT j.id, r.round_number, r.round_name, r.round_type, r.description
FROM public.jobs j
CROSS JOIN (VALUES
  (1, 'IAI Technical Screening', 'Technical',  '60-minute live coding and core primary-skill assessment with IAI panelist.'),
  (2, 'System Design & Architecture', 'Technical', 'Deep-dive architecture review, scalability trade-offs, and debugging.'),
  (3, 'Hiring Manager & Culture Fit', 'Managerial', 'Role alignment, leadership principles, and compensation discussion.')
) AS r (round_number, round_name, round_type, description)
WHERE j.job_code IN ('JC-1001', 'JC-1002', 'JC-1003', 'JC-1004');

-- 9. Demo Client Profile, Interviewer Profiles & Availability, Candidate Profile Views
-- (Only inserts when the corresponding demo accounts from demo_accounts.sql exist)
INSERT INTO public.client_profiles (id, company_name, mobile, website, contact_person_name, contact_person_mobile, contact_person_email, address)
SELECT id, 'Razorpay Enterprise', '+91 98765 43210', 'https://razorpay.com', full_name, '+91 99887 76655', email,
       E'1st Floor, SJR Cyber, Laskar Hosur Road\nBengaluru, Karnataka 560030\nIndia'
FROM public.accounts WHERE role = 'Antern Client'
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.interviewer_profiles (id, city, experience, mobile, address, resume_name)
SELECT id, 'Bengaluru', '8-12 Years', '+91 98450 99001', 'Indiranagar 100ft Road, Bengaluru', 'Deepak_Panel_CV.pdf'
FROM public.accounts WHERE role = 'Interviewer'
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.interviewer_skill_profiles (account_id, profile_name, primary_skill, secondary_skills, interviews_count)
SELECT a.id, p.profile_name, p.primary_skill, p.secondary_skills, p.cnt
FROM public.accounts a
CROSS JOIN (VALUES
  ('React Frontend Specialist',  'React',   ARRAY['Next.js', 'TypeScript', 'Tailwind CSS'], 18),
  ('Full Stack Node.js Architect','Node.js', ARRAY['React', 'SQL', 'AWS'], 12)
) AS p (profile_name, primary_skill, secondary_skills, cnt)
WHERE a.role = 'Interviewer'
  AND NOT EXISTS (SELECT 1 FROM public.interviewer_skill_profiles s WHERE s.account_id = a.id);

INSERT INTO public.interviewer_availability (account_id, available_date, time_slot)
SELECT a.id, (current_date + s.offset_days), s.slot
FROM public.accounts a
CROSS JOIN (VALUES
  (1, '10:00 AM - 11:00 AM'),
  (1, '02:00 PM - 03:00 PM'),
  (2, '11:30 AM - 12:30 PM'),
  (3, '04:00 PM - 05:00 PM')
) AS s (offset_days, slot)
WHERE a.role = 'Interviewer'
  AND NOT EXISTS (SELECT 1 FROM public.interviewer_availability v WHERE v.account_id = a.id);

INSERT INTO public.candidate_profile_views (candidate_account_id, company_name, designation, job_code, has_access, viewed_at)
SELECT a.id, v.company_name, v.designation, v.job_code, v.has_access, now() - v.ago
FROM public.accounts a
CROSS JOIN (VALUES
  ('Razorpay', 'Senior Frontend Engineer', 'JC-1001', true,  INTERVAL '2 hours'),
  ('Swiggy',   'Full Stack Developer',     'JC-1002', false, INTERVAL '5 hours'),
  ('CRED',     'UI Engineer',              'JC-1003', true,  INTERVAL '1 day'),
  ('Flipkart', 'Backend Engineer',         'JC-1004', false, INTERVAL '2 days'),
  ('Zoho',     'Frontend Developer',       'JC-1005', true,  INTERVAL '3 days')
) AS v (company_name, designation, job_code, has_access, ago)
WHERE a.role = 'Candidate'
  AND NOT EXISTS (SELECT 1 FROM public.candidate_profile_views pv WHERE pv.candidate_account_id = a.id);

COMMIT;

NOTIFY pgrst, 'reload schema';
