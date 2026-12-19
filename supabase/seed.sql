-- =============================================================================
-- IamInterviewed (IaI) Cohesive Seed Script (~153 Mock Records)
-- Dynamic timestamps relative to NOW() / CURRENT_DATE so recent activity,
-- Today's Interviews, Today's Follow-ups, 7-day charts, and WoW % deltas
-- always look live when seeded.
-- =============================================================================

BEGIN;

-- Clear existing data cleanly so seed.sql can be re-run idempotently
TRUNCATE TABLE
  public.activity_logs,
  public.follow_ups,
  public.client_escalations,
  public.interviews,
  public.interviewers,
  public.candidates,
  public.companies,
  public.skills,
  public.cities,
  public.iai_users
CASCADE;

-- =============================================================================
-- 1. IAI Users (5 records)
-- =============================================================================
INSERT INTO public.iai_users (id, full_name, email, phone, role, is_active, created_at) VALUES
  ('10000000-0000-0000-0000-000000000001', 'Kavya Nair',     'kavya.nair@iaminterviewed.com',     '+91 98450 11001', 'super_admin',     true, NOW() - INTERVAL '14 days'),
  ('10000000-0000-0000-0000-000000000002', 'Sameer Verma',   'sameer.verma@iaminterviewed.com',   '+91 98450 11002', 'account_manager', true, NOW() - INTERVAL '12 days'),
  ('10000000-0000-0000-0000-000000000003', 'Neha Mehta',     'neha.mehta@iaminterviewed.com',     '+91 98450 11003', 'coordinator',     true, NOW() - INTERVAL '10 days'),
  ('10000000-0000-0000-0000-000000000004', 'Divya Prasad',   'divya.prasad@iaminterviewed.com',   '+91 98450 11004', 'account_manager', true, NOW() - INTERVAL '8 days'),
  ('10000000-0000-0000-0000-000000000005', 'Eshaan Wadhwa',  'eshaan.wadhwa@iaminterviewed.com',  '+91 98450 11005', 'coordinator',     true, NOW() - INTERVAL '4 days');

-- =============================================================================
-- 2. Cities (8 records)
-- =============================================================================
INSERT INTO public.cities (id, name, state, country, description, created_at) VALUES
  ('20000000-0000-0000-0000-000000000001', 'Bengaluru',     'Karnataka',     'India',          'India''s Silicon Valley and primary engineering hub.',           NOW() - INTERVAL '14 days'),
  ('20000000-0000-0000-0000-000000000002', 'Hyderabad',     'Telangana',     'India',          'Major enterprise SaaS, cloud, and global capability center hub.', NOW() - INTERVAL '14 days'),
  ('20000000-0000-0000-0000-000000000003', 'Pune',          'Maharashtra',   'India',          'Thriving IT services, automotive tech, and product engineering city.', NOW() - INTERVAL '13 days'),
  ('20000000-0000-0000-0000-000000000004', 'Chennai',       'Tamil Nadu',    'India',          'SaaS capital of India and enterprise engineering center.',       NOW() - INTERVAL '13 days'),
  ('20000000-0000-0000-0000-000000000005', 'Mumbai',        'Maharashtra',   'India',          'Financial capital and fintech engineering powerhouse.',          NOW() - INTERVAL '12 days'),
  ('20000000-0000-0000-0000-000000000006', 'Delhi NCR',     'Delhi',         'India',          'Consumer internet, e-commerce, and enterprise tech corridor.',   NOW() - INTERVAL '12 days'),
  ('20000000-0000-0000-0000-000000000007', 'San Francisco', 'California',    'United States',  'Global AI, cloud infrastructure, and venture tech hub.',         NOW() - INTERVAL '11 days'),
  ('20000000-0000-0000-0000-000000000008', 'London',        'England',       'United Kingdom', 'European fintech, enterprise software, and AI hub.',             NOW() - INTERVAL '11 days');

-- =============================================================================
-- 3. Skills (12 records)
-- =============================================================================
INSERT INTO public.skills (id, name, category, description, created_at) VALUES
  ('30000000-0000-0000-0000-000000000001', 'React',         'Frontend',   'Component-driven UI library for modern web applications.',         NOW() - INTERVAL '14 days'),
  ('30000000-0000-0000-0000-000000000002', 'Next.js',       'Frontend',   'Full-stack React framework with SSR, routing, and edge support.',  NOW() - INTERVAL '14 days'),
  ('30000000-0000-0000-0000-000000000003', 'Node.js',       'Backend',    'Event-driven JavaScript runtime for scalable APIs and services.',  NOW() - INTERVAL '14 days'),
  ('30000000-0000-0000-0000-000000000004', 'Python',        'Backend',    'Versatile backend, automation, and data engineering language.',     NOW() - INTERVAL '14 days'),
  ('30000000-0000-0000-0000-000000000005', 'Java',          'Backend',    'Enterprise-grade JVM language for microservices and Spring Boot.', NOW() - INTERVAL '13 days'),
  ('30000000-0000-0000-0000-000000000006', 'Go',            'Backend',    'High-concurrency compiled language for cloud-native backends.',    NOW() - INTERVAL '13 days'),
  ('30000000-0000-0000-0000-000000000007', 'AWS',           'DevOps',     'Amazon Web Services cloud architecture, IAM, ECS, and Lambda.',    NOW() - INTERVAL '13 days'),
  ('30000000-0000-0000-0000-000000000008', 'Kubernetes',    'DevOps',     'Container orchestration, Helm charts, and cluster reliability.',   NOW() - INTERVAL '12 days'),
  ('30000000-0000-0000-0000-000000000009', 'SQL',           'Backend',    'Relational database design, query tuning, and PostgreSQL.',        NOW() - INTERVAL '12 days'),
  ('30000000-0000-0000-0000-000000000010', 'QA Automation', 'QA',         'End-to-end Playwright, Cypress, and Selenium test frameworks.',    NOW() - INTERVAL '12 days'),
  ('30000000-0000-0000-0000-000000000011', 'Flutter',       'Mobile',     'Cross-platform iOS and Android UI toolkit in Dart.',               NOW() - INTERVAL '11 days'),
  ('30000000-0000-0000-0000-000000000012', 'AI/ML',         'Data/AI',    'Applied machine learning, LLMs, RAG pipelines, and MLOps.',        NOW() - INTERVAL '11 days');

-- =============================================================================
-- 4. Companies (12 records)
-- =============================================================================
INSERT INTO public.companies (id, name, industry, email, interviews_allowed, city_id, account_manager_id, status, created_at) VALUES
  -- Current 7-day window (7 companies, Wipro added 10 minutes ago)
  ('40000000-0000-0000-0000-000000000001', 'Wipro',         'IT Services & Consulting', 'talent@wipro.com',          120, '20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000002', 'active',     NOW() - INTERVAL '10 minutes'),
  ('40000000-0000-0000-0000-000000000002', 'Razorpay',      'Fintech',                  'hiring@razorpay.com',       80,  '20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000002', 'active',     NOW() - INTERVAL '1 day'),
  ('40000000-0000-0000-0000-000000000003', 'Swiggy',        'Consumer Tech',            'careers@swiggy.in',         60,  '20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000004', 'active',     NOW() - INTERVAL '2 days'),
  ('40000000-0000-0000-0000-000000000004', 'Zoho',          'Enterprise SaaS',          'recruit@zohocorp.com',      90,  '20000000-0000-0000-0000-000000000004', '10000000-0000-0000-0000-000000000004', 'active',     NOW() - INTERVAL '3 days'),
  ('40000000-0000-0000-0000-000000000005', 'Flipkart',      'E-Commerce',               'tech-hiring@flipkart.com',  110, '20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000002', 'active',     NOW() - INTERVAL '4 days'),
  ('40000000-0000-0000-0000-000000000006', 'Freshworks',    'Enterprise SaaS',          'talent@freshworks.com',     50,  '20000000-0000-0000-0000-000000000004', '10000000-0000-0000-0000-000000000004', 'onboarding', NOW() - INTERVAL '5 days'),
  ('40000000-0000-0000-0000-000000000007', 'CRED',          'Fintech',                  'engineering@cred.club',     45,  '20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000002', 'onboarding', NOW() - INTERVAL '6 days'),
  -- Prior 7-day window (5 companies)
  ('40000000-0000-0000-0000-000000000008', 'TCS',           'IT Services & Consulting', 'hr@tcs.com',                200, '20000000-0000-0000-0000-000000000005', '10000000-0000-0000-0000-000000000002', 'active',     NOW() - INTERVAL '8 days'),
  ('40000000-0000-0000-0000-000000000009', 'Infosys',       'IT Services & Consulting', 'talent@infosys.com',        180, '20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000004', 'active',     NOW() - INTERVAL '9 days'),
  ('40000000-0000-0000-0000-000000000010', 'HCLTech',       'IT Services & Consulting', 'careers@hcltech.com',       140, '20000000-0000-0000-0000-000000000006', '10000000-0000-0000-0000-000000000002', 'active',     NOW() - INTERVAL '10 days'),
  ('40000000-0000-0000-0000-000000000011', 'Accenture',     'Consulting & Technology',  'recruiting@accenture.com',  150, '20000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000004', 'active',     NOW() - INTERVAL '11 days'),
  ('40000000-0000-0000-0000-000000000012', 'Tech Mahindra', 'IT Services & Consulting', 'hiring@techmahindra.com',   75,  '20000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000004', 'inactive',   NOW() - INTERVAL '13 days');

-- =============================================================================
-- 5. Interviewers (15 records)
-- =============================================================================
INSERT INTO public.interviewers (id, full_name, email, primary_skill_id, city_id, company_name, experience_years, rating_avg, total_interviews, is_available, is_verified, created_at) VALUES
  ('50000000-0000-0000-0000-000000000001', 'Aarohi Patel',     'aarohi.patel@panel.iai.io',     '30000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'Atlassian',      7,  4.85, 42, true,  true, NOW() - INTERVAL '14 days'),
  ('50000000-0000-0000-0000-000000000002', 'Amit Kumar',       'amit.kumar@panel.iai.io',       '30000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-000000000002', 'Amazon',         9,  4.70, 38, true,  true, NOW() - INTERVAL '13 days'),
  ('50000000-0000-0000-0000-000000000003', 'Chandan Das',      'chandan.das@panel.iai.io',      '30000000-0000-0000-0000-000000000004', '20000000-0000-0000-0000-000000000001', 'Google',         8,  4.90, 51, true,  true, NOW() - INTERVAL '13 days'),
  ('50000000-0000-0000-0000-000000000004', 'Rahul Joshi',      'rahul.joshi@panel.iai.io',      '30000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000003', 'Vercel Partner', 6,  4.45, 22, true,  false, NOW() - INTERVAL '12 days'),
  ('50000000-0000-0000-0000-000000000005', 'Ananya Deshmukh',  'ananya.d@panel.iai.io',         '30000000-0000-0000-0000-000000000005', '20000000-0000-0000-0000-000000000005', 'Goldman Sachs',  10, 4.80, 64, true,  true, NOW() - INTERVAL '12 days'),
  ('50000000-0000-0000-0000-000000000006', 'Siddharth Menon',  'siddharth.m@panel.iai.io',      '30000000-0000-0000-0000-000000000006', '20000000-0000-0000-0000-000000000001', 'Uber',           7,  4.65, 29, true,  true, NOW() - INTERVAL '11 days'),
  ('50000000-0000-0000-0000-000000000007', 'Meenakshi Iyer',   'meenakshi.i@panel.iai.io',      '30000000-0000-0000-0000-000000000007', '20000000-0000-0000-0000-000000000004', 'Microsoft',      11, 4.92, 47, true,  true, NOW() - INTERVAL '11 days'),
  ('50000000-0000-0000-0000-000000000008', 'Karthik Subramanian','karthik.s@panel.iai.io',       '30000000-0000-0000-0000-000000000008', '20000000-0000-0000-0000-000000000002', 'Cloudflare',     8,  4.75, 33, true,  true, NOW() - INTERVAL '10 days'),
  ('50000000-0000-0000-0000-000000000009', 'Nikhil Bansal',    'nikhil.b@panel.iai.io',         '30000000-0000-0000-0000-000000000009', '20000000-0000-0000-0000-000000000006', 'Oracle',         9,  4.50, 19, false, true, NOW() - INTERVAL '9 days'),
  ('50000000-0000-0000-0000-000000000010', 'Pooja Kulkarni',   'pooja.k@panel.iai.io',          '30000000-0000-0000-0000-000000000010', '20000000-0000-0000-0000-000000000003', 'BrowserStack',   6,  4.60, 26, true,  true, NOW() - INTERVAL '8 days'),
  ('50000000-0000-0000-0000-000000000011', 'Devansh Bhatia',   'devansh.b@panel.iai.io',        '30000000-0000-0000-0000-000000000011', '20000000-0000-0000-0000-000000000006', 'PhonePe',        5,  4.40, 14, true,  false, NOW() - INTERVAL '7 days'),
  ('50000000-0000-0000-0000-000000000012', 'Elena Vance',      'elena.vance@panel.iai.io',      '30000000-0000-0000-0000-000000000012', '20000000-0000-0000-0000-000000000007', 'Anthropic',      8,  4.95, 31, true,  true, NOW() - INTERVAL '6 days'),
  ('50000000-0000-0000-0000-000000000013', 'Oliver Wright',    'oliver.wright@panel.iai.io',    '30000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000008', 'Monzo',          7,  4.55, 18, true,  true, NOW() - INTERVAL '5 days'),
  ('50000000-0000-0000-0000-000000000014', 'Ritu Chatterjee',  'ritu.c@panel.iai.io',           '30000000-0000-0000-0000-000000000004', '20000000-0000-0000-0000-000000000005', 'JPMorgan',       10, 4.72, 27, true,  true, NOW() - INTERVAL '4 days'),
  ('50000000-0000-0000-0000-000000000015', 'Arvind Krishnan',  'arvind.k@panel.iai.io',         '30000000-0000-0000-0000-000000000007', '20000000-0000-0000-0000-000000000007', 'Databricks',     9,  4.88, 35, false, true, NOW() - INTERVAL '2 days');

-- =============================================================================
-- 6. Candidates (35 records: 21 in current 7 days, 14 in prior 7 days)
-- Includes Alex Rivera (Frontend/React), Sarah Jenkins (rejected), Marcus Thorne (self_registered)
-- =============================================================================
INSERT INTO public.candidates (id, full_name, email, phone, primary_skill_id, city_id, experience_years, registration_source, status, company_id, is_verified, created_at) VALUES
  -- Current 7-day window (21 candidates)
  ('60000000-0000-0000-0000-000000000001', 'Marcus Thorne',     'marcus.thorne@gmail.com',     '+1 415 555 0101', '30000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-000000000007', 4.5, 'self_registered', 'active',     '40000000-0000-0000-0000-000000000002', true,  NOW() - INTERVAL '4 hours'),
  ('60000000-0000-0000-0000-000000000002', 'Sarah Jenkins',     'sarah.jenkins@outlook.com',   '+44 7700 900102', '30000000-0000-0000-0000-000000000004', '20000000-0000-0000-0000-000000000008', 3.0, 'admin_added',     'rejected',   '40000000-0000-0000-0000-000000000008', true,  NOW() - INTERVAL '1 day'),
  ('60000000-0000-0000-0000-000000000003', 'Alex Rivera',       'alex.rivera@devmail.io',      '+1 415 555 0103', '30000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000007', 5.0, 'referral',        'in_process', '40000000-0000-0000-0000-000000000001', true,  NOW() - INTERVAL '2 days'),
  ('60000000-0000-0000-0000-000000000004', 'Rohan Gupta',       'rohan.gupta@mail.in',         '+91 98111 22004', '30000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 4.0, 'self_registered', 'in_process', '40000000-0000-0000-0000-000000000001', true,  NOW() - INTERVAL '6 hours'),
  ('60000000-0000-0000-0000-000000000005', 'Sneha Reddy',       'sneha.reddy@mail.in',         '+91 98111 22005', '30000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-000000000002', 6.0, 'admin_added',     'active',     '40000000-0000-0000-0000-000000000008', true,  NOW() - INTERVAL '12 hours'),
  ('60000000-0000-0000-0000-000000000006', 'Vikram Malhotra',   'vikram.m@mail.in',            '+91 98111 22006', '30000000-0000-0000-0000-000000000005', '20000000-0000-0000-0000-000000000006', 7.5, 'referral',        'hired',      '40000000-0000-0000-0000-000000000002', true,  NOW() - INTERVAL '1 day'),
  ('60000000-0000-0000-0000-000000000007', 'Ananya Desai',      'ananya.desai@mail.in',        '+91 98111 22007', '30000000-0000-0000-0000-000000000007', '20000000-0000-0000-0000-000000000003', 5.0, 'self_registered', 'in_process', '40000000-0000-0000-0000-000000000003', true,  NOW() - INTERVAL '1 day'),
  ('60000000-0000-0000-0000-000000000008', 'Aditya Singh',      'aditya.singh@mail.in',        '+91 98111 22008', '30000000-0000-0000-0000-000000000004', '20000000-0000-0000-0000-000000000001', 2.5, 'self_registered', 'active',     '40000000-0000-0000-0000-000000000004', false, NOW() - INTERVAL '2 days'),
  ('60000000-0000-0000-0000-000000000009', 'Meera Nair',        'meera.nair@mail.in',          '+91 98111 22009', '30000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000004', 4.0, 'admin_added',     'active',     '40000000-0000-0000-0000-000000000005', true,  NOW() - INTERVAL '2 days'),
  ('60000000-0000-0000-0000-000000000010', 'Rohan Kapoor',      'rohan.kapoor@mail.in',        '+91 98111 22010', '30000000-0000-0000-0000-000000000006', '20000000-0000-0000-0000-000000000005', 6.5, 'self_registered', 'in_process', '40000000-0000-0000-0000-000000000002', true,  NOW() - INTERVAL '2 days'),
  ('60000000-0000-0000-0000-000000000011', 'Priya Sharma',      'priya.sharma@mail.in',        '+91 98111 22011', '30000000-0000-0000-0000-000000000012', '20000000-0000-0000-0000-000000000001', 5.5, 'referral',        'hired',      '40000000-0000-0000-0000-000000000005', true,  NOW() - INTERVAL '3 days'),
  ('60000000-0000-0000-0000-000000000012', 'Karan Desai',       'karan.desai@mail.in',         '+91 98111 22012', '30000000-0000-0000-0000-000000000008', '20000000-0000-0000-0000-000000000003', 4.0, 'self_registered', 'rejected',   '40000000-0000-0000-0000-000000000008', false, NOW() - INTERVAL '3 days'),
  ('60000000-0000-0000-0000-000000000013', 'Arjun Verma',       'arjun.verma@mail.in',         '+91 98111 22013', '30000000-0000-0000-0000-000000000009', '20000000-0000-0000-0000-000000000006', 3.5, 'admin_added',     'active',     '40000000-0000-0000-0000-000000000004', true,  NOW() - INTERVAL '3 days'),
  ('60000000-0000-0000-0000-000000000014', 'Anjali Menon',      'anjali.menon@mail.in',        '+91 98111 22014', '30000000-0000-0000-0000-000000000010', '20000000-0000-0000-0000-000000000004', 4.0, 'self_registered', 'in_process', '40000000-0000-0000-0000-000000000006', true,  NOW() - INTERVAL '4 days'),
  ('60000000-0000-0000-0000-000000000015', 'Jahnavi Pudi',      'jahnavi.pudi@mail.in',        '+91 98111 22015', '30000000-0000-0000-0000-000000000004', '20000000-0000-0000-0000-000000000002', 4.0, 'admin_added',     'rejected',   '40000000-0000-0000-0000-000000000009', true,  NOW() - INTERVAL '4 days'),
  ('60000000-0000-0000-0000-000000000016', 'Siddharth Rao',     'siddharth.rao@mail.in',       '+91 98111 22016', '30000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-000000000002', 6.0, 'self_registered', 'hired',      '40000000-0000-0000-0000-000000000003', true,  NOW() - INTERVAL '5 days'),
  ('60000000-0000-0000-0000-000000000017', 'Ishita Banerjee',   'ishita.b@mail.in',            '+91 98111 22017', '30000000-0000-0000-0000-000000000011', '20000000-0000-0000-0000-000000000005', 3.0, 'self_registered', 'active',     '40000000-0000-0000-0000-000000000007', true,  NOW() - INTERVAL '5 days'),
  ('60000000-0000-0000-0000-000000000018', 'Tanmay Kulkarni',   'tanmay.k@mail.in',            '+91 98111 22018', '30000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000003', 5.0, 'referral',        'in_process', '40000000-0000-0000-0000-000000000001', true,  NOW() - INTERVAL '5 days'),
  ('60000000-0000-0000-0000-000000000019', 'Nandini Krishnan',  'nandini.k@mail.in',           '+91 98111 22019', '30000000-0000-0000-0000-000000000005', '20000000-0000-0000-0000-000000000004', 7.0, 'admin_added',     'active',     '40000000-0000-0000-0000-000000000004', true,  NOW() - INTERVAL '6 days'),
  ('60000000-0000-0000-0000-000000000020', 'Varun Saxena',      'varun.saxena@mail.in',        '+91 98111 22020', '30000000-0000-0000-0000-000000000007', '20000000-0000-0000-0000-000000000006', 6.0, 'self_registered', 'rejected',   '40000000-0000-0000-0000-000000000010', false, NOW() - INTERVAL '6 days'),
  ('60000000-0000-0000-0000-000000000021', 'Liam O''Connor',    'liam.oconnor@techmail.uk',    '+44 7700 900121', '30000000-0000-0000-0000-000000000006', '20000000-0000-0000-0000-000000000008', 5.5, 'self_registered', 'in_process', '40000000-0000-0000-0000-000000000011', true,  NOW() - INTERVAL '6 days'),
  -- Prior 7-day window (14 candidates, Dec 3 - Dec 9 relative to Dec 17)
  ('60000000-0000-0000-0000-000000000022', 'Aarav Mehta',       'aarav.mehta@mail.in',         '+91 98111 22022', '30000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000005', 3.0, 'self_registered', 'active',     '40000000-0000-0000-0000-000000000008', true,  NOW() - INTERVAL '8 days'),
  ('60000000-0000-0000-0000-000000000023', 'Bhavna Tiwari',     'bhavna.t@mail.in',            '+91 98111 22023', '30000000-0000-0000-0000-000000000004', '20000000-0000-0000-0000-000000000001', 4.5, 'admin_added',     'hired',      '40000000-0000-0000-0000-000000000009', true,  NOW() - INTERVAL '8 days'),
  ('60000000-0000-0000-0000-000000000024', 'Chetan Joshi',      'chetan.joshi@mail.in',        '+91 98111 22024', '30000000-0000-0000-0000-000000000005', '20000000-0000-0000-0000-000000000003', 8.0, 'admin_added',     'rejected',   '40000000-0000-0000-0000-000000000010', true,  NOW() - INTERVAL '9 days'),
  ('60000000-0000-0000-0000-000000000025', 'Deepika Rao',       'deepika.rao@mail.in',         '+91 98111 22025', '30000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-000000000002', 5.0, 'self_registered', 'in_process', '40000000-0000-0000-0000-000000000011', true,  NOW() - INTERVAL '9 days'),
  ('60000000-0000-0000-0000-000000000026', 'Farhan Qureshi',    'farhan.q@mail.in',            '+91 98111 22026', '30000000-0000-0000-0000-000000000008', '20000000-0000-0000-0000-000000000006', 6.0, 'referral',        'active',     '40000000-0000-0000-0000-000000000008', true,  NOW() - INTERVAL '10 days'),
  ('60000000-0000-0000-0000-000000000027', 'Gaurav Sharma',     'gaurav.s@mail.in',            '+91 98111 22027', '30000000-0000-0000-0000-000000000010', '20000000-0000-0000-0000-000000000003', 3.5, 'self_registered', 'rejected',   '40000000-0000-0000-0000-000000000012', false, NOW() - INTERVAL '10 days'),
  ('60000000-0000-0000-0000-000000000028', 'Harshita Agarwal',  'harshita.a@mail.in',          '+91 98111 22028', '30000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000001', 4.0, 'admin_added',     'hired',      '40000000-0000-0000-0000-000000000009', true,  NOW() - INTERVAL '11 days'),
  ('60000000-0000-0000-0000-000000000029', 'Irfan Sheikh',      'irfan.sheikh@mail.in',        '+91 98111 22029', '30000000-0000-0000-0000-000000000009', '20000000-0000-0000-0000-000000000005', 5.0, 'self_registered', 'active',     '40000000-0000-0000-0000-000000000008', true,  NOW() - INTERVAL '11 days'),
  ('60000000-0000-0000-0000-000000000030', 'Maya Lin',          'maya.lin@devmail.io',         '+1 415 555 0130', '30000000-0000-0000-0000-000000000012', '20000000-0000-0000-0000-000000000007', 6.5, 'referral',        'hired',      '40000000-0000-0000-0000-000000000011', true,  NOW() - INTERVAL '11 days'),
  ('60000000-0000-0000-0000-000000000031', 'Nitin Choudhary',   'nitin.c@mail.in',             '+91 98111 22031', '30000000-0000-0000-0000-000000000007', '20000000-0000-0000-0000-000000000006', 7.0, 'admin_added',     'in_process', '40000000-0000-0000-0000-000000000010', true,  NOW() - INTERVAL '12 days'),
  ('60000000-0000-0000-0000-000000000032', 'Ojaswi Patel',      'ojaswi.p@mail.in',            '+91 98111 22032', '30000000-0000-0000-0000-000000000011', '20000000-0000-0000-0000-000000000003', 2.5, 'self_registered', 'rejected',   '40000000-0000-0000-0000-000000000012', false, NOW() - INTERVAL '12 days'),
  ('60000000-0000-0000-0000-000000000033', 'Pranav Gokhale',    'pranav.g@mail.in',            '+91 98111 22033', '30000000-0000-0000-0000-000000000006', '20000000-0000-0000-0000-000000000003', 4.5, 'self_registered', 'active',     '40000000-0000-0000-0000-000000000009', true,  NOW() - INTERVAL '13 days'),
  ('60000000-0000-0000-0000-000000000034', 'Rhea D''Souza',     'rhea.dsouza@mail.in',         '+91 98111 22034', '30000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000005', 3.5, 'admin_added',     'rejected',   '40000000-0000-0000-0000-000000000008', true,  NOW() - INTERVAL '13 days'),
  ('60000000-0000-0000-0000-000000000035', 'Shruti Venkatesh',  'shruti.v@mail.in',            '+91 98111 22035', '30000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-000000000004', 5.0, 'referral',        'active',     '40000000-0000-0000-0000-000000000009', true,  NOW() - INTERVAL '13 days');

-- =============================================================================
-- 7. Interviews (35 records)
-- 21 across current 7 days (including Today = CURRENT_DATE and Alex Rivera 2h ago)
-- 14 across prior 7 days for WoW % comparisons
-- =============================================================================
INSERT INTO public.interviews (id, candidate_id, interviewer_id, company_id, skill_id, scheduled_at, status, rating, feedback, meeting_link, rated_at, created_at) VALUES
  -- TODAY (CURRENT_DATE): 5 interviews (including Alex Rivera completed 2 hours ago)
  ('70000000-0000-0000-0000-000000000001', '60000000-0000-0000-0000-000000000003', '50000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001', NOW() - INTERVAL '2 hours',               'completed', 5,    'Alex demonstrated deep React internals knowledge, clean state architecture, and strong UI debugging.', 'https://meet.iaminterviewed.com/iai-alex-01', NOW() - INTERVAL '2 hours', NOW() - INTERVAL '2 days'),
  ('70000000-0000-0000-0000-000000000002', '60000000-0000-0000-0000-000000000004', '50000000-0000-0000-0000-000000000013', '40000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001', CURRENT_DATE + TIME '11:00:00',           'scheduled', NULL, NULL, 'https://meet.iaminterviewed.com/iai-rohan-02', NULL, NOW() - INTERVAL '1 day'),
  ('70000000-0000-0000-0000-000000000003', '60000000-0000-0000-0000-000000000005', '50000000-0000-0000-0000-000000000002', '40000000-0000-0000-0000-000000000008', '30000000-0000-0000-0000-000000000003', CURRENT_DATE + TIME '15:30:00',           'scheduled', NULL, NULL, 'https://meet.iaminterviewed.com/iai-sneha-03', NULL, NOW() - INTERVAL '1 day'),
  ('70000000-0000-0000-0000-000000000004', '60000000-0000-0000-0000-000000000010', '50000000-0000-0000-0000-000000000006', '40000000-0000-0000-0000-000000000002', '30000000-0000-0000-0000-000000000006', CURRENT_DATE + TIME '17:00:00',           'scheduled', NULL, NULL, 'https://meet.iaminterviewed.com/iai-rohank-04', NULL, NOW() - INTERVAL '12 hours'),
  ('70000000-0000-0000-0000-000000000005', '60000000-0000-0000-0000-000000000018', '50000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001', CURRENT_DATE + TIME '18:30:00',           'scheduled', NULL, NULL, 'https://meet.iaminterviewed.com/iai-tanmay-05', NULL, NOW() - INTERVAL '8 hours'),

  -- Day -1 (Yesterday): 4 interviews
  ('70000000-0000-0000-0000-000000000006', '60000000-0000-0000-0000-000000000002', '50000000-0000-0000-0000-000000000003', '40000000-0000-0000-0000-000000000008', '30000000-0000-0000-0000-000000000004', (CURRENT_DATE - INTERVAL '1 day') + TIME '10:30:00', 'completed', 2, 'Struggled with Python concurrency and SQL indexing questions.', 'https://meet.iaminterviewed.com/iai-sarah-06', NOW() - INTERVAL '3 hours', NOW() - INTERVAL '2 days'),
  ('70000000-0000-0000-0000-000000000007', '60000000-0000-0000-0000-000000000006', '50000000-0000-0000-0000-000000000005', '40000000-0000-0000-0000-000000000002', '30000000-0000-0000-0000-000000000005', (CURRENT_DATE - INTERVAL '1 day') + TIME '14:00:00', 'completed', 5, 'Outstanding Java microservices and distributed locking design.', 'https://meet.iaminterviewed.com/iai-vikram-07', NOW() - INTERVAL '1 day',   NOW() - INTERVAL '2 days'),
  ('70000000-0000-0000-0000-000000000008', '60000000-0000-0000-0000-000000000007', '50000000-0000-0000-0000-000000000007', '40000000-0000-0000-0000-000000000003', '30000000-0000-0000-0000-000000000007', (CURRENT_DATE - INTERVAL '1 day') + TIME '16:00:00', 'scheduled', NULL, NULL, 'https://meet.iaminterviewed.com/iai-ananya-08', NULL, NOW() - INTERVAL '2 days'),
  ('70000000-0000-0000-0000-000000000009', '60000000-0000-0000-0000-000000000008', '50000000-0000-0000-0000-000000000014', '40000000-0000-0000-0000-000000000004', '30000000-0000-0000-0000-000000000004', (CURRENT_DATE - INTERVAL '1 day') + TIME '17:30:00', 'completed', 4, 'Strong algorithmic fundamentals and clean Python code.', 'https://meet.iaminterviewed.com/iai-aditya-09', NOW() - INTERVAL '20 hours', NOW() - INTERVAL '2 days'),

  -- Day -2: 3 interviews
  ('70000000-0000-0000-0000-000000000010', '60000000-0000-0000-0000-000000000009', '50000000-0000-0000-0000-000000000004', '40000000-0000-0000-0000-000000000005', '30000000-0000-0000-0000-000000000002', (CURRENT_DATE - INTERVAL '2 days') + TIME '11:00:00', 'completed', 4, 'Good Next.js App Router and SSR caching knowledge.', 'https://meet.iaminterviewed.com/iai-meera-10', NOW() - INTERVAL '2 days', NOW() - INTERVAL '3 days'),
  ('70000000-0000-0000-0000-000000000011', '60000000-0000-0000-0000-000000000011', '50000000-0000-0000-0000-000000000012', '40000000-0000-0000-0000-000000000005', '30000000-0000-0000-0000-000000000012', (CURRENT_DATE - INTERVAL '2 days') + TIME '15:00:00', 'completed', 5, 'Excellent RAG evaluation and vector indexing experience.', 'https://meet.iaminterviewed.com/iai-priya-11', NOW() - INTERVAL '2 days', NOW() - INTERVAL '3 days'),
  ('70000000-0000-0000-0000-000000000012', '60000000-0000-0000-0000-000000000012', '50000000-0000-0000-0000-000000000008', '40000000-0000-0000-0000-000000000008', '30000000-0000-0000-0000-000000000008', (CURRENT_DATE - INTERVAL '2 days') + TIME '17:00:00', 'no_show',   NULL, 'Candidate did not join the video bridge.', 'https://meet.iaminterviewed.com/iai-karan-12', NULL, NOW() - INTERVAL '3 days'),

  -- Day -3: 3 interviews
  ('70000000-0000-0000-0000-000000000013', '60000000-0000-0000-0000-000000000013', '50000000-0000-0000-0000-000000000009', '40000000-0000-0000-0000-000000000004', '30000000-0000-0000-0000-000000000009', (CURRENT_DATE - INTERVAL '3 days') + TIME '10:00:00', 'completed', 4, 'Strong SQL query optimization and partitioning concepts.', 'https://meet.iaminterviewed.com/iai-arjun-13', NOW() - INTERVAL '3 days', NOW() - INTERVAL '4 days'),
  ('70000000-0000-0000-0000-000000000014', '60000000-0000-0000-0000-000000000014', '50000000-0000-0000-0000-000000000010', '40000000-0000-0000-0000-000000000006', '30000000-0000-0000-0000-000000000010', (CURRENT_DATE - INTERVAL '3 days') + TIME '14:30:00', 'scheduled', NULL, NULL, 'https://meet.iaminterviewed.com/iai-anjali-14', NULL, NOW() - INTERVAL '4 days'),
  ('70000000-0000-0000-0000-000000000015', '60000000-0000-0000-0000-000000000015', '50000000-0000-0000-0000-000000000003', '40000000-0000-0000-0000-000000000009', '30000000-0000-0000-0000-000000000004', (CURRENT_DATE - INTERVAL '3 days') + TIME '16:30:00', 'completed', 2, 'Needs stronger hands-on debugging in Python.', 'https://meet.iaminterviewed.com/iai-jahnavi-15', NOW() - INTERVAL '3 days', NOW() - INTERVAL '4 days'),

  -- Day -4: 2 interviews
  ('70000000-0000-0000-0000-000000000016', '60000000-0000-0000-0000-000000000016', '50000000-0000-0000-0000-000000000002', '40000000-0000-0000-0000-000000000003', '30000000-0000-0000-0000-000000000003', (CURRENT_DATE - INTERVAL '4 days') + TIME '11:30:00', 'completed', 5, 'Solid Node.js event loop, queues, and Redis caching.', 'https://meet.iaminterviewed.com/iai-siddharth-16', NOW() - INTERVAL '4 days', NOW() - INTERVAL '5 days'),
  ('70000000-0000-0000-0000-000000000017', '60000000-0000-0000-0000-000000000017', '50000000-0000-0000-0000-000000000011', '40000000-0000-0000-0000-000000000007', '30000000-0000-0000-0000-000000000011', (CURRENT_DATE - INTERVAL '4 days') + TIME '15:00:00', 'scheduled', NULL, NULL, 'https://meet.iaminterviewed.com/iai-ishita-17', NULL, NOW() - INTERVAL '5 days'),

  -- Day -5: 2 interviews
  ('70000000-0000-0000-0000-000000000018', '60000000-0000-0000-0000-000000000019', '50000000-0000-0000-0000-000000000005', '40000000-0000-0000-0000-000000000004', '30000000-0000-0000-0000-000000000005', (CURRENT_DATE - INTERVAL '5 days') + TIME '12:00:00', 'completed', 4, 'Strong Java Spring Boot and Kafka consumer patterns.', 'https://meet.iaminterviewed.com/iai-nandini-18', NOW() - INTERVAL '5 days', NOW() - INTERVAL '6 days'),
  ('70000000-0000-0000-0000-000000000019', '60000000-0000-0000-0000-000000000020', '50000000-0000-0000-0000-000000000015', '40000000-0000-0000-0000-000000000010', '30000000-0000-0000-0000-000000000007', (CURRENT_DATE - INTERVAL '5 days') + TIME '16:30:00', 'cancelled', NULL, 'Candidate requested reschedule.', 'https://meet.iaminterviewed.com/iai-varun-19', NULL, NOW() - INTERVAL '6 days'),

  -- Day -6: 2 interviews
  ('70000000-0000-0000-0000-000000000020', '60000000-0000-0000-0000-000000000021', '50000000-0000-0000-0000-000000000006', '40000000-0000-0000-0000-000000000011', '30000000-0000-0000-0000-000000000006', (CURRENT_DATE - INTERVAL '6 days') + TIME '14:00:00', 'completed', 4, 'Clean Go routines and context cancellation handling.', 'https://meet.iaminterviewed.com/iai-liam-20', NOW() - INTERVAL '6 days', NOW() - INTERVAL '6 days'),
  ('70000000-0000-0000-0000-000000000021', '60000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000002', '40000000-0000-0000-0000-000000000002', '30000000-0000-0000-0000-000000000003', (CURRENT_DATE - INTERVAL '6 days') + TIME '17:00:00', 'scheduled', NULL, NULL, 'https://meet.iaminterviewed.com/iai-marcus-21', NULL, NOW() - INTERVAL '6 days'),

  -- Prior 7-day window (Days -7 through -13: 14 interviews)
  ('70000000-0000-0000-0000-000000000022', '60000000-0000-0000-0000-000000000022', '50000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000008', '30000000-0000-0000-0000-000000000001', (CURRENT_DATE - INTERVAL '7 days')  + TIME '10:30:00', 'completed', 4, 'Good React hooks understanding.', 'https://meet.iaminterviewed.com/iai-22', NOW() - INTERVAL '7 days',  NOW() - INTERVAL '8 days'),
  ('70000000-0000-0000-0000-000000000023', '60000000-0000-0000-0000-000000000023', '50000000-0000-0000-0000-000000000003', '40000000-0000-0000-0000-000000000009', '30000000-0000-0000-0000-000000000004', (CURRENT_DATE - INTERVAL '8 days')  + TIME '11:30:00', 'completed', 5, 'Strong FastAPI and async workers.', 'https://meet.iaminterviewed.com/iai-23', NOW() - INTERVAL '8 days',  NOW() - INTERVAL '9 days'),
  ('70000000-0000-0000-0000-000000000024', '60000000-0000-0000-0000-000000000024', '50000000-0000-0000-0000-000000000005', '40000000-0000-0000-0000-000000000010', '30000000-0000-0000-0000-000000000005', (CURRENT_DATE - INTERVAL '8 days')  + TIME '15:00:00', 'completed', 2, 'Weak system design depth.', 'https://meet.iaminterviewed.com/iai-24', NOW() - INTERVAL '8 days',  NOW() - INTERVAL '9 days'),
  ('70000000-0000-0000-0000-000000000025', '60000000-0000-0000-0000-000000000025', '50000000-0000-0000-0000-000000000002', '40000000-0000-0000-0000-000000000011', '30000000-0000-0000-0000-000000000003', (CURRENT_DATE - INTERVAL '9 days')  + TIME '12:00:00', 'completed', 4, 'Solid Express and PostgreSQL skills.', 'https://meet.iaminterviewed.com/iai-25', NOW() - INTERVAL '9 days',  NOW() - INTERVAL '10 days'),
  ('70000000-0000-0000-0000-000000000026', '60000000-0000-0000-0000-000000000026', '50000000-0000-0000-0000-000000000008', '40000000-0000-0000-0000-000000000008', '30000000-0000-0000-0000-000000000008', (CURRENT_DATE - INTERVAL '9 days')  + TIME '16:30:00', 'scheduled', NULL, NULL, 'https://meet.iaminterviewed.com/iai-26', NULL, NOW() - INTERVAL '10 days'),
  ('70000000-0000-0000-0000-000000000027', '60000000-0000-0000-0000-000000000027', '50000000-0000-0000-0000-000000000010', '40000000-0000-0000-0000-000000000012', '30000000-0000-0000-0000-000000000010', (CURRENT_DATE - INTERVAL '10 days') + TIME '10:00:00', 'completed', 2, 'Limited CI/CD test automation experience.', 'https://meet.iaminterviewed.com/iai-27', NOW() - INTERVAL '10 days', NOW() - INTERVAL '11 days'),
  ('70000000-0000-0000-0000-000000000028', '60000000-0000-0000-0000-000000000028', '50000000-0000-0000-0000-000000000004', '40000000-0000-0000-0000-000000000009', '30000000-0000-0000-0000-000000000002', (CURRENT_DATE - INTERVAL '10 days') + TIME '14:00:00', 'completed', 5, 'Excellent Next.js performance tuning.', 'https://meet.iaminterviewed.com/iai-28', NOW() - INTERVAL '10 days', NOW() - INTERVAL '11 days'),
  ('70000000-0000-0000-0000-000000000029', '60000000-0000-0000-0000-000000000029', '50000000-0000-0000-0000-000000000009', '40000000-0000-0000-0000-000000000008', '30000000-0000-0000-0000-000000000009', (CURRENT_DATE - INTERVAL '11 days') + TIME '11:00:00', 'scheduled', NULL, NULL, 'https://meet.iaminterviewed.com/iai-29', NULL, NOW() - INTERVAL '12 days'),
  ('70000000-0000-0000-0000-000000000030', '60000000-0000-0000-0000-000000000030', '50000000-0000-0000-0000-000000000012', '40000000-0000-0000-0000-000000000011', '30000000-0000-0000-0000-000000000012', (CURRENT_DATE - INTERVAL '11 days') + TIME '16:00:00', 'completed', 5, 'Deep production LLM deployment knowledge.', 'https://meet.iaminterviewed.com/iai-30', NOW() - INTERVAL '11 days', NOW() - INTERVAL '12 days'),
  ('70000000-0000-0000-0000-000000000031', '60000000-0000-0000-0000-000000000031', '50000000-0000-0000-0000-000000000007', '40000000-0000-0000-0000-000000000010', '30000000-0000-0000-0000-000000000007', (CURRENT_DATE - INTERVAL '12 days') + TIME '13:00:00', 'completed', 4, 'Good AWS VPC and Terraform proficiency.', 'https://meet.iaminterviewed.com/iai-31', NOW() - INTERVAL '12 days', NOW() - INTERVAL '13 days'),
  ('70000000-0000-0000-0000-000000000032', '60000000-0000-0000-0000-000000000032', '50000000-0000-0000-0000-000000000011', '40000000-0000-0000-0000-000000000012', '30000000-0000-0000-0000-000000000011', (CURRENT_DATE - INTERVAL '12 days') + TIME '17:00:00', 'no_show',   NULL, 'Candidate unavailable.', 'https://meet.iaminterviewed.com/iai-32', NULL, NOW() - INTERVAL '13 days'),
  ('70000000-0000-0000-0000-000000000033', '60000000-0000-0000-0000-000000000033', '50000000-0000-0000-0000-000000000006', '40000000-0000-0000-0000-000000000009', '30000000-0000-0000-0000-000000000006', (CURRENT_DATE - INTERVAL '13 days') + TIME '11:30:00', 'completed', 4, 'Strong gRPC and Go concurrency fundamentals.', 'https://meet.iaminterviewed.com/iai-33', NOW() - INTERVAL '13 days', NOW() - INTERVAL '13 days'),
  ('70000000-0000-0000-0000-000000000034', '60000000-0000-0000-0000-000000000034', '50000000-0000-0000-0000-000000000013', '40000000-0000-0000-0000-000000000008', '30000000-0000-0000-0000-000000000001', (CURRENT_DATE - INTERVAL '13 days') + TIME '15:00:00', 'completed', 2, 'Struggled with TypeScript generics and React rendering.', 'https://meet.iaminterviewed.com/iai-34', NOW() - INTERVAL '13 days', NOW() - INTERVAL '13 days'),
  ('70000000-0000-0000-0000-000000000035', '60000000-0000-0000-0000-000000000035', '50000000-0000-0000-0000-000000000002', '40000000-0000-0000-0000-000000000009', '30000000-0000-0000-0000-000000000003', (CURRENT_DATE - INTERVAL '13 days') + TIME '17:30:00', 'cancelled', NULL, 'Panelist conflict.', 'https://meet.iaminterviewed.com/iai-35', NULL, NOW() - INTERVAL '13 days');

-- =============================================================================
-- 8. Client Escalations (8 records, including open TCS escalation 1h ago)
-- =============================================================================
INSERT INTO public.client_escalations (id, company_id, interview_id, title, description, severity, status, assigned_to, follow_up_date, created_at) VALUES
  -- Current 7-day window (5 escalations)
  ('80000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000008', '70000000-0000-0000-0000-000000000003', 'Urgent Panel Reschedule Needed',      'TCS hiring manager requested immediate panel confirmation for Node.js backend drive.', 'critical', 'open',        '10000000-0000-0000-0000-000000000002', CURRENT_DATE,                    NOW() - INTERVAL '1 hour'),
  ('80000000-0000-0000-0000-000000000002', '40000000-0000-0000-0000-000000000001', '70000000-0000-0000-0000-000000000002', 'Frontend Pipeline Turnaround SLA',    'Wipro requested 5 additional React profiles before tomorrow morning sync.',           'high',     'in_progress', '10000000-0000-0000-0000-000000000002', CURRENT_DATE + INTERVAL '1 day', NOW() - INTERVAL '1 day'),
  ('80000000-0000-0000-0000-000000000003', '40000000-0000-0000-0000-000000000008', '70000000-0000-0000-0000-000000000012', 'Candidate No-Show Follow-up',         'Candidate missed Kubernetes screening slot; replacement slot requested.',             'medium',   'open',        '10000000-0000-0000-0000-000000000003', CURRENT_DATE,                    NOW() - INTERVAL '2 days'),
  ('80000000-0000-0000-0000-000000000004', '40000000-0000-0000-0000-000000000003', NULL,                                    'Feedback Delay on Senior Backend',    'Swiggy engineering lead requested detailed scorecard notes for round 1.',           'low',      'resolved',    '10000000-0000-0000-0000-000000000004', CURRENT_DATE - INTERVAL '1 day', NOW() - INTERVAL '4 days'),
  ('80000000-0000-0000-0000-000000000005', '40000000-0000-0000-0000-000000000005', '70000000-0000-0000-0000-000000000011', 'AI/ML Rubric Calibration',            'Flipkart requested stricter LLM evaluation weightage on system design.',            'medium',   'in_progress', '10000000-0000-0000-0000-000000000002', CURRENT_DATE + INTERVAL '2 days',NOW() - INTERVAL '5 days'),
  -- Prior 7-day window (3 escalations)
  ('80000000-0000-0000-0000-000000000006', '40000000-0000-0000-0000-000000000009', '70000000-0000-0000-0000-000000000023', 'Audio Quality Issue During Bridge',   'Infosys interview bridge experienced brief echo; recording verified.',              'low',      'resolved',    '10000000-0000-0000-0000-000000000003', CURRENT_DATE - INTERVAL '7 days', NOW() - INTERVAL '8 days'),
  ('80000000-0000-0000-0000-000000000007', '40000000-0000-0000-0000-000000000010', '70000000-0000-0000-0000-000000000024', 'Skill Mismatch Flagged by Client',    'HCLTech flagged Java Spring version mismatch in candidate batch.',                  'high',     'resolved',    '10000000-0000-0000-0000-000000000004', CURRENT_DATE - INTERVAL '8 days', NOW() - INTERVAL '9 days'),
  ('80000000-0000-0000-0000-000000000008', '40000000-0000-0000-0000-000000000012', NULL,                                    'QA Automation Batch Cancellation',    'Tech Mahindra paused QA hiring batch pending Q1 budget sign-off.',                  'medium',   'open',        '10000000-0000-0000-0000-000000000004', CURRENT_DATE + INTERVAL '3 days', NOW() - INTERVAL '11 days');

-- =============================================================================
-- 9. Follow-ups (8 records, several with due_date = CURRENT_DATE)
-- =============================================================================
INSERT INTO public.follow_ups (id, entity_type, entity_id, title, notes, due_date, status, assigned_to, created_at) VALUES
  ('90000000-0000-0000-0000-000000000001', 'escalation', '80000000-0000-0000-0000-000000000001', 'TCS Escalation Callback',            'Confirm backup Node.js panelist with TCS HR lead.',                        CURRENT_DATE,                    'pending',   '10000000-0000-0000-0000-000000000002', NOW() - INTERVAL '45 minutes'),
  ('90000000-0000-0000-0000-000000000002', 'company',    '40000000-0000-0000-0000-000000000001', 'Wipro Onboarding Kickoff',           'Verify Wipro interview quota and send welcome credentials.',               CURRENT_DATE,                    'pending',   '10000000-0000-0000-0000-000000000002', NOW() - INTERVAL '10 minutes'),
  ('90000000-0000-0000-0000-000000000003', 'candidate',  '60000000-0000-0000-0000-000000000003', 'Alex Rivera Round 2 Availability',   'Share Alex Rivera''s 5/5 Frontend scorecard with Wipro hiring manager.',    CURRENT_DATE,                    'pending',   '10000000-0000-0000-0000-000000000003', NOW() - INTERVAL '90 minutes'),
  ('90000000-0000-0000-0000-000000000004', 'candidate',  '60000000-0000-0000-0000-000000000001', 'Marcus Thorne Profile Verification', 'Verify Node.js work history and send Razorpay slot options.',              CURRENT_DATE,                    'pending',   '10000000-0000-0000-0000-000000000005', NOW() - INTERVAL '3 hours'),
  ('90000000-0000-0000-0000-000000000005', 'candidate',  '60000000-0000-0000-0000-000000000004', 'Rohan Gupta Bridge Check-in',        'Ensure candidate received Zoom/Meet invite for today''s React round.',       CURRENT_DATE,                    'completed', '10000000-0000-0000-0000-000000000003', NOW() - INTERVAL '5 hours'),
  ('90000000-0000-0000-0000-000000000006', 'escalation', '80000000-0000-0000-0000-000000000003', 'Karan Desai No-Show Reschedule',     'Reach out to Karan Desai for new Kubernetes screening slot.',              CURRENT_DATE + INTERVAL '1 day', 'pending',   '10000000-0000-0000-0000-000000000003', NOW() - INTERVAL '1 day'),
  ('90000000-0000-0000-0000-000000000007', 'company',    '40000000-0000-0000-0000-000000000006', 'Freshworks Domain Whitelisting',     'Confirm QA Automation panel preferences with Freshworks TA team.',         CURRENT_DATE + INTERVAL '2 days','pending',   '10000000-0000-0000-0000-000000000004', NOW() - INTERVAL '2 days'),
  ('90000000-0000-0000-0000-000000000008', 'candidate',  '60000000-0000-0000-0000-000000000006', 'Vikram Malhotra Offer Closure',      'Confirm joining date with Razorpay HR.',                                   CURRENT_DATE - INTERVAL '1 day', 'completed', '10000000-0000-0000-0000-000000000002', NOW() - INTERVAL '3 days');

-- =============================================================================
-- 10. Activity Logs (15 records)
-- =============================================================================
INSERT INTO public.activity_logs (id, action_type, description, entity_id, created_at) VALUES
  ('a0000000-0000-0000-0000-000000000001', 'company_added',       'New Wipro company profile onboarded',                                '40000000-0000-0000-0000-000000000001', NOW() - INTERVAL '10 minutes'),
  ('a0000000-0000-0000-0000-000000000002', 'escalation_created',  'TCS raised a critical client escalation: Urgent Panel Reschedule',   '80000000-0000-0000-0000-000000000001', NOW() - INTERVAL '1 hour'),
  ('a0000000-0000-0000-0000-000000000003', 'interview_completed', 'Alex Rivera (Frontend) completed an interview with Aarohi Patel',    '70000000-0000-0000-0000-000000000001', NOW() - INTERVAL '2 hours'),
  ('a0000000-0000-0000-0000-000000000004', 'candidate_rejected',  'Candidate Sarah Jenkins was rejected after Python technical review',  '60000000-0000-0000-0000-000000000002', NOW() - INTERVAL '3 hours'),
  ('a0000000-0000-0000-0000-000000000005', 'self_registered',     'Marcus Thorne self-registered as a Node.js candidate',               '60000000-0000-0000-0000-000000000001', NOW() - INTERVAL '4 hours'),
  ('a0000000-0000-0000-0000-000000000006', 'interview_rated',     'Alex Rivera rated 5/5 for React Frontend Engineering',               '70000000-0000-0000-0000-000000000001', NOW() - INTERVAL '5 hours'),
  ('a0000000-0000-0000-0000-000000000007', 'self_registered',     'Rohan Gupta self-registered for React opportunities',                '60000000-0000-0000-0000-000000000004', NOW() - INTERVAL '6 hours'),
  ('a0000000-0000-0000-0000-000000000008', 'interview_completed', 'Vikram Malhotra completed Java interview for Razorpay (5/5)',         '70000000-0000-0000-0000-000000000007', NOW() - INTERVAL '1 day'),
  ('a0000000-0000-0000-0000-000000000009', 'company_added',       'New Razorpay company profile activated with 80 interview credits',   '40000000-0000-0000-0000-000000000002', NOW() - INTERVAL '1 day'),
  ('a0000000-0000-0000-0000-000000000010', 'interview_rated',     'Priya Sharma rated 5/5 for AI/ML Engineering at Flipkart',           '70000000-0000-0000-0000-000000000011', NOW() - INTERVAL '2 days'),
  ('a0000000-0000-0000-0000-000000000011', 'company_added',       'Swiggy joined IamInterviewed platform',                              '40000000-0000-0000-0000-000000000003', NOW() - INTERVAL '2 days'),
  ('a0000000-0000-0000-0000-000000000012', 'escalation_created',  'Wipro raised high-priority Frontend pipeline escalation',            '80000000-0000-0000-0000-000000000002', NOW() - INTERVAL '2 days'),
  ('a0000000-0000-0000-0000-000000000013', 'candidate_rejected',  'Candidate Karan Desai marked rejected following no-show',            '60000000-0000-0000-0000-000000000012', NOW() - INTERVAL '3 days'),
  ('a0000000-0000-0000-0000-000000000014', 'interview_completed', 'Siddharth Rao completed Node.js technical evaluation',               '70000000-0000-0000-0000-000000000016', NOW() - INTERVAL '4 days'),
  ('a0000000-0000-0000-0000-000000000015', 'self_registered',     'Liam O''Connor self-registered from London tech hub',                '60000000-0000-0000-0000-000000000021', NOW() - INTERVAL '6 days');

COMMIT;
