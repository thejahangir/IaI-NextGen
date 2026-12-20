-- =============================================================================
-- IamInterviewed (IaI) Bulk Cohesive Seed Script (300+ Records)
-- Adds on top of existing seed data (safe & idempotent; does NOT truncate):
--   * 50 distinct Candidates (varied names, skills, designations, roles)
--   * 50 distinct Interviewers (varied names, skills, companies, ratings)
--   * 100 distinct Jobs / Postings (JC-2001 .. JC-2100 across roles & stacks)
--   * 100 Interviews (35 Scheduled, 30 Completed/Rating Pending, 35 Completed & Rated)
--   * Supporting Applications & Audit History records
--
-- Prerequisite: Run schema.sql, seed.sql, jobs.sql, applications.sql,
-- auth.sql, interviews.sql, roles_schema.sql, roles_seed.sql, and wiring scripts first.
-- =============================================================================

BEGIN;

-- Ensure extended skill catalog entries exist cleanly
INSERT INTO public.skills (name, category, description) VALUES
  ('React',         'Frontend',   'Component-driven UI library for modern web applications.'),
  ('Next.js',       'Frontend',   'Full-stack React framework with SSR and routing.'),
  ('TypeScript',    'Frontend',   'Statically typed JavaScript for large-scale codebases.'),
  ('JavaScript',    'Frontend',   'Core web scripting language for browser and Node runtimes.'),
  ('Tailwind CSS',  'Frontend',   'Utility-first CSS framework for rapid UI engineering.'),
  ('Node.js',       'Backend',    'Event-driven JavaScript runtime for scalable APIs.'),
  ('Python',        'Backend',    'Versatile backend, automation, and data engineering language.'),
  ('Java',          'Backend',    'Enterprise JVM language for Spring Boot microservices.'),
  ('Go',            'Backend',    'High-concurrency compiled language for cloud services.'),
  ('SQL',           'Backend',    'Relational database modeling, PostgreSQL tuning, and analytics.'),
  ('MongoDB',       'Backend',    'Document-oriented NoSQL database for flexible schemas.'),
  ('System Design', 'Full Stack', 'Distributed architecture, scalability, and fault tolerance.'),
  ('AWS',           'DevOps',     'Amazon Web Services cloud architecture and automation.'),
  ('Kubernetes',    'DevOps',     'Container orchestration, Helm charts, and cluster reliability.'),
  ('QA Automation', 'QA',         'Playwright, Cypress, and Selenium automated test suites.'),
  ('Flutter',       'Mobile',     'Cross-platform iOS and Android UI toolkit in Dart.'),
  ('AI/ML',         'Data/AI',    'Applied machine learning, LLMs, RAG pipelines, and MLOps.')
ON CONFLICT (name) DO NOTHING;

-- =============================================================================
-- 1. 50 Distinct Candidates (Varied Names, Skills, Designations, Roles)
-- =============================================================================
WITH skill_pool AS (
  SELECT name, id FROM public.skills
),
city_pool AS (
  SELECT id, row_number() OVER (ORDER BY name) AS rn, count(*) OVER () AS cnt FROM public.cities
),
comp_pool AS (
  SELECT id, row_number() OVER (ORDER BY name) AS rn, count(*) OVER () AS cnt FROM public.companies
),
cand_data AS (
  SELECT
    ('55000000-0000-0000-0000-' || lpad(idx::text, 12, '0'))::uuid AS id,
    idx,
    full_name,
    'bulk.cand.' || lpad(idx::text, 3, '0') || '@candidates.iai.io' AS email,
    '+91 982' || lpad((1000000 + idx * 1379)::text, 7, '0') AS phone,
    skill_name,
    designation,
    exp_years,
    reg_source,
    status_val,
    notice_val,
    vendor_src,
    recruiter_nm,
    'JC-' || (2001 + ((idx - 1) * 2))::text AS job_code,
    NOW() - ((idx % 28)::text || ' days')::interval - ((idx % 12)::text || ' hours')::interval AS created_at
  FROM (VALUES
    (1,  'Aarav Kulkarni',      'React',         'Senior Frontend Engineer',           5.5, 'self_registered', 'active',     'Immediate', 'Apex Talent Partners', 'Ramesh Nair'),
    (2,  'Bhavya Narayanan',    'Next.js',       'Lead Next.js Architect',             7.0, 'admin_added',     'in_process', '30 Days',   'Direct Source',        'Sameer Verma'),
    (3,  'Chirag Malhotra',     'Node.js',       'Senior Backend Engineer',            6.0, 'referral',        'active',     '15 Days',   'Summit Staffing Co',   'Priya Menon'),
    (4,  'Devika Subramanian',  'Python',        'Staff Python & API Engineer',        8.5, 'self_registered', 'in_process', '30 Days',   'Apex Talent Partners', 'Ramesh Nair'),
    (5,  'Eklavya Chatterjee',  'Java',          'Principal Java Microservices Dev',   9.0, 'admin_added',     'hired',      'Immediate', 'Direct Source',        'Divya Prasad'),
    (6,  'Farah Siddiqui',      'Go',            'Senior Distributed Systems Dev',     6.5, 'referral',        'in_process', '30 Days',   'TalentBridge India',   'Arjun Kapoor'),
    (7,  'Gaurav Deshmukh',     'AWS',           'Cloud Infrastructure Architect',     8.0, 'self_registered', 'active',     '45 Days',   'Summit Staffing Co',   'Priya Menon'),
    (8,  'Harshita Agrawal',    'Kubernetes',    'Platform & SRE Engineer',            5.0, 'admin_added',     'in_process', '15 Days',   'Apex Talent Partners', 'Ramesh Nair'),
    (9,  'Ishaan Saxena',       'SQL',           'Database Reliability Engineer',      7.5, 'referral',        'active',     '30 Days',   'Direct Source',        'Sameer Verma'),
    (10, 'Jhanvi Parekh',       'QA Automation', 'Lead SDET / QA Architect',           6.0, 'self_registered', 'rejected',   'Immediate', 'TalentBridge India',   'Arjun Kapoor'),
    (11, 'Karanveer Gill',      'Flutter',       'Senior Mobile Engineer',             4.5, 'admin_added',     'active',     '30 Days',   'Apex Talent Partners', 'Ramesh Nair'),
    (12, 'Lavanya Krishnan',    'AI/ML',         'Applied LLM & ML Engineer',          5.0, 'self_registered', 'in_process', '15 Days',   'Direct Source',        'Divya Prasad'),
    (13, 'Manan Trivedi',       'TypeScript',    'Full Stack TypeScript Engineer',     4.0, 'referral',        'active',     '30 Days',   'Summit Staffing Co',   'Priya Menon'),
    (14, 'Nandini Kulkarni',    'React',         'UI Performance Specialist',          6.5, 'self_registered', 'hired',      'Immediate', 'Apex Talent Partners', 'Ramesh Nair'),
    (15, 'Omkar Deshpande',     'Node.js',       'Backend Tech Lead',                  8.0, 'admin_added',     'in_process', '60 Days',   'Direct Source',        'Sameer Verma'),
    (16, 'Pallavi Venkatesh',   'Python',        'Data & Analytics Engineer',          4.5, 'referral',        'active',     '30 Days',   'TalentBridge India',   'Arjun Kapoor'),
    (17, 'Qasim Merchant',      'Java',          'Senior Spring Boot Engineer',        7.0, 'self_registered', 'rejected',   '30 Days',   'Summit Staffing Co',   'Priya Menon'),
    (18, 'Rhea Sengupta',       'System Design', 'Staff Full Stack Architect',        10.0, 'admin_added',     'in_process', '45 Days',   'Direct Source',        'Divya Prasad'),
    (19, 'Samarth Gokhale',     'AWS',           'DevSecOps Lead Engineer',            7.5, 'referral',        'active',     '15 Days',   'Apex Talent Partners', 'Ramesh Nair'),
    (20, 'Tanvi Rajagopal',     'Next.js',       'Product Frontend Lead',              6.0, 'self_registered', 'in_process', 'Immediate', 'TalentBridge India',   'Arjun Kapoor'),
    (21, 'Udayan Bhardwaj',     'Go',            'Cloud-Native Backend Engineer',      5.5, 'admin_added',     'active',     '30 Days',   'Summit Staffing Co',   'Priya Menon'),
    (22, 'Vaishnavi Hegde',     'Kubernetes',    'Senior DevOps Engineer',             6.0, 'referral',        'hired',      '15 Days',   'Direct Source',        'Sameer Verma'),
    (23, 'Waseem Qureshi',      'AI/ML',         'Senior Computer Vision & MLOps Dev', 7.0, 'self_registered', 'in_process', '30 Days',   'Apex Talent Partners', 'Ramesh Nair'),
    (24, 'Yashika Chopra',      'QA Automation', 'Senior Playwright Automation Eng',   4.0, 'admin_added',     'active',     'Immediate', 'TalentBridge India',   'Arjun Kapoor'),
    (25, 'Zoya Merchant',       'Flutter',       'Cross-Platform Mobile Lead',         6.5, 'referral',        'in_process', '30 Days',   'Summit Staffing Co',   'Priya Menon'),
    (26, 'Abhinav Tiwary',      'React',         'Frontend Engineering Manager',       9.5, 'self_registered', 'active',     '45 Days',   'Direct Source',        'Divya Prasad'),
    (27, 'Bhumika Chauhan',     'SQL',           'Senior PostgreSQL Engineer',         5.5, 'admin_added',     'rejected',   '30 Days',   'Apex Talent Partners', 'Ramesh Nair'),
    (28, 'Chetan Nambiar',      'Java',          'Java Kafka Streaming Engineer',      7.5, 'referral',        'in_process', '15 Days',   'TalentBridge India',   'Arjun Kapoor'),
    (29, 'Darshini Rao',        'Python',        'FastAPI Microservices Developer',    3.5, 'self_registered', 'active',     'Immediate', 'Summit Staffing Co',   'Priya Menon'),
    (30, 'Eshan Kapadia',       'TypeScript',    'Senior Web Platform Engineer',       6.0, 'admin_added',     'in_process', '30 Days',   'Direct Source',        'Sameer Verma'),
    (31, 'Falguni Shastri',     'AWS',           'Site Reliability Engineer',          5.0, 'referral',        'active',     '30 Days',   'Apex Talent Partners', 'Ramesh Nair'),
    (32, 'Gautam Suryavanshi',  'Node.js',       'GraphQL & Node API Engineer',        4.5, 'self_registered', 'hired',      '15 Days',   'TalentBridge India',   'Arjun Kapoor'),
    (33, 'Himani Sethi',        'Next.js',       'Senior React/Next Engineer',         5.5, 'admin_added',     'in_process', '30 Days',   'Summit Staffing Co',   'Priya Menon'),
    (34, 'Inderjit Sandhu',     'Kubernetes',    'Cloud Platform Architect',           9.0, 'referral',        'active',     '60 Days',   'Direct Source',        'Divya Prasad'),
    (35, 'Juhi Varghese',       'AI/ML',         'RAG & Generative AI Engineer',       4.0, 'self_registered', 'in_process', 'Immediate', 'Apex Talent Partners', 'Ramesh Nair'),
    (36, 'Kaustubh Pradhan',    'Go',            'Principal Systems Engineer',         8.5, 'admin_added',     'active',     '45 Days',   'TalentBridge India',   'Arjun Kapoor'),
    (37, 'Lakshita Solanki',    'QA Automation', 'Staff Quality Engineer',             7.0, 'referral',        'in_process', '30 Days',   'Summit Staffing Co',   'Priya Menon'),
    (38, 'Mayank Agarwal',      'System Design', 'Solutions Architect',               11.0, 'self_registered', 'active',     '30 Days',   'Direct Source',        'Sameer Verma'),
    (39, 'Nikita Fernandes',    'Flutter',       'Senior Dart / Flutter Engineer',     5.0, 'admin_added',     'rejected',   '15 Days',   'Apex Talent Partners', 'Ramesh Nair'),
    (40, 'Ojaswi Kulkarni',     'React',         'Design Systems Engineer',            4.5, 'referral',        'active',     'Immediate', 'TalentBridge India',   'Arjun Kapoor'),
    (41, 'Pranav Venkataraman', 'Java',          'Enterprise Backend Specialist',      6.5, 'self_registered', 'in_process', '30 Days',   'Summit Staffing Co',   'Priya Menon'),
    (42, 'Ritika Bhasin',       'Python',        'MLOps & Data Pipeline Engineer',     6.0, 'admin_added',     'hired',      '30 Days',   'Direct Source',        'Divya Prasad'),
    (43, 'Shashank Dubey',      'Node.js',       'Realtime Backend Engineer',          5.0, 'referral',        'active',     '15 Days',   'Apex Talent Partners', 'Ramesh Nair'),
    (44, 'Tara Balakrishnan',   'TypeScript',    'Senior Full Stack Developer',        6.0, 'self_registered', 'in_process', '30 Days',   'TalentBridge India',   'Arjun Kapoor'),
    (45, 'Utkarsh Srivastava',  'AWS',           'Multi-Cloud DevOps Engineer',        7.0, 'admin_added',     'active',     '45 Days',   'Summit Staffing Co',   'Priya Menon'),
    (46, 'Vanshika Arora',      'AI/ML',         'Applied NLP Scientist',              5.5, 'referral',        'in_process', '30 Days',   'Direct Source',        'Sameer Verma'),
    (47, 'Yuvraj Rathore',      'Kubernetes',    'Infrastructure Automation Lead',     8.0, 'self_registered', 'active',     '15 Days',   'Apex Talent Partners', 'Ramesh Nair'),
    (48, 'Zubin Contractor',    'SQL',           'Data Warehouse & ETL Lead',          7.5, 'admin_added',     'rejected',   '30 Days',   'TalentBridge India',   'Arjun Kapoor'),
    (49, 'Anirudh Deshpande',   'Next.js',       'Staff Web Architect',                8.5, 'referral',        'in_process', 'Immediate', 'Summit Staffing Co',   'Priya Menon'),
    (50, 'Charvi Bhatnagar',    'React',         'Senior Full Stack React Engineer',   5.0, 'self_registered', 'active',     '30 Days',   'Direct Source',        'Divya Prasad')
  ) AS t(idx, full_name, skill_name, designation, exp_years, reg_source, status_val, notice_val, vendor_src, recruiter_nm)
)
INSERT INTO public.candidates (
  id, full_name, email, phone, primary_skill_id, city_id, experience_years,
  registration_source, status, company_id, is_verified, designation,
  notice_period, job_code, vendor_source, recruiter_name, created_at
)
SELECT
  cd.id,
  cd.full_name,
  cd.email,
  cd.phone,
  sp.id,
  cp.id,
  cd.exp_years,
  cd.reg_source,
  cd.status_val,
  comp.id,
  true,
  cd.designation,
  cd.notice_val,
  cd.job_code,
  cd.vendor_src,
  cd.recruiter_nm,
  cd.created_at
FROM cand_data cd
LEFT JOIN skill_pool sp ON sp.name = cd.skill_name
LEFT JOIN city_pool cp ON cp.rn = ((cd.idx - 1) % cp.cnt) + 1
LEFT JOIN comp_pool comp ON comp.rn = ((cd.idx - 1) % comp.cnt) + 1
ON CONFLICT (email) DO NOTHING;

-- =============================================================================
-- 2. 50 Distinct Interviewers (Varied Names, Skills, Companies, Ratings)
-- =============================================================================
WITH skill_pool AS (
  SELECT name, id FROM public.skills
),
city_pool AS (
  SELECT id, row_number() OVER (ORDER BY name) AS rn, count(*) OVER () AS cnt FROM public.cities
),
intv_data AS (
  SELECT
    ('65000000-0000-0000-0000-' || lpad(idx::text, 12, '0'))::uuid AS id,
    idx,
    full_name,
    'bulk.panel.' || lpad(idx::text, 3, '0') || '@panelists.iai.io' AS email,
    skill_name,
    company_name,
    exp_years,
    rating_avg,
    total_ints,
    is_avail,
    NOW() - ((idx % 25)::text || ' days')::interval AS created_at
  FROM (VALUES
    (1,  'Advait Kulkarni',      'React',         'Atlassian',      9,  4.85, 44, true),
    (2,  'Barkha Sengupta',      'Next.js',       'Vercel',         7,  4.75, 31, true),
    (3,  'Cyril D''Souza',       'Node.js',       'Amazon',        10,  4.82, 58, true),
    (4,  'Deepali Deshpande',    'Python',        'Google',        11,  4.94, 67, true),
    (5,  'Eshanvi Malhotra',     'Java',          'Goldman Sachs', 12,  4.78, 52, true),
    (6,  'Feroz Khan',           'Go',            'Uber',           8,  4.68, 36, true),
    (7,  'Gayatri Iyer',         'AWS',           'Microsoft',     13,  4.91, 74, true),
    (8,  'Harshvardhan Joshi',   'Kubernetes',    'Cloudflare',     9,  4.79, 41, true),
    (9,  'Ipsita Chatterjee',    'SQL',           'Snowflake',     10,  4.72, 33, true),
    (10, 'Jayesh Bhatia',        'QA Automation', 'BrowserStack',   7,  4.61, 29, true),
    (11, 'Kaveri Subramanian',   'Flutter',       'PhonePe',        6,  4.55, 24, true),
    (12, 'Lokesh Verma',         'AI/ML',         'Anthropic',      9,  4.96, 48, true),
    (13, 'Madhura Patwardhan',   'TypeScript',    'Figma',          8,  4.80, 39, true),
    (14, 'Nitin Rajadhyaksha',   'System Design', 'Netflix',       14,  4.93, 81, true),
    (15, 'Oindrila Basu',        'React',         'Stripe',         8,  4.84, 37, true),
    (16, 'Parthasarathy Menon',  'Node.js',       'Razorpay',       9,  4.70, 46, true),
    (17, 'Quentin Nazareth',     'Go',            'Datadog',       10,  4.76, 40, true),
    (18, 'Rashmi Narasimhan',    'Python',        'Databricks',     9,  4.88, 55, true),
    (19, 'Saurabh Chawla',       'Java',          'PayPal',        11,  4.67, 49, true),
    (20, 'Tejaswini Gokhale',    'AWS',           'HashiCorp',     10,  4.86, 42, true),
    (21, 'Ujjwal Srivastava',    'Kubernetes',    'Red Hat',       12,  4.74, 53, true),
    (22, 'Vidya Balasubramanian','AI/ML',         'Cohere',         8,  4.90, 34, true),
    (23, 'Waman Nadkarni',       'SQL',           'Oracle',        13,  4.52, 61, false),
    (24, 'Xenia D''Mello',       'Next.js',       'Shopify',        7,  4.71, 28, true),
    (25, 'Yogeshwari Naik',      'QA Automation', 'Postman',        8,  4.64, 35, true),
    (26, 'Zafar Alam',           'Flutter',       'Swiggy',         6,  4.58, 22, true),
    (27, 'Anirban Mukherjee',    'System Design', 'LinkedIn',      15,  4.95, 85, true),
    (28, 'Brinda Krishnan',      'React',         'Freshworks',     7,  4.66, 30, true),
    (29, 'Chaitanya Gokhale',    'TypeScript',    'Linear',         8,  4.87, 38, true),
    (30, 'Damini Bedi',          'Node.js',       'Flipkart',       9,  4.73, 45, true),
    (31, 'Ekansh Saxena',        'Python',        'Nvidia',        10,  4.92, 51, true),
    (32, 'Fatima Merchant',      'Java',          'JPMorgan',      11,  4.69, 57, true),
    (33, 'Girishankar Rao',      'Go',            'Confluent',     10,  4.81, 43, true),
    (34, 'Hema Venkataraman',    'AWS',           'Cisco',         12,  4.63, 47, true),
    (35, 'Irfan Sheikh',         'Kubernetes',    'DigitalOcean',   8,  4.77, 32, true),
    (36, 'Janaki Prasad',        'AI/ML',         'OpenAI Partner', 9,  4.89, 27, true),
    (37, 'Kishore Babu',         'SQL',           'MongoDB',       11,  4.59, 44, true),
    (38, 'Leelavati Nair',       'Next.js',       'CRED',           7,  4.74, 26, true),
    (39, 'Mrunal Kulkarni',      'QA Automation', 'Zoho',           6,  4.48, 21, true),
    (40, 'Nagesh Kamath',        'Flutter',       'Dream11',        7,  4.62, 25, true),
    (41, 'Ojasvi Kapoor',        'React',         'Adobe',          9,  4.78, 49, true),
    (42, 'Pradeep Shetty',       'System Design', 'Salesforce',    14,  4.86, 68, true),
    (43, 'Qudsiya Begum',        'Python',        'Meta',          10,  4.91, 54, true),
    (44, 'Raghavendra Hegde',    'Java',          'Walmart Labs',  12,  4.65, 59, true),
    (45, 'Shraddha Bhosale',     'Node.js',       'Meesho',         8,  4.70, 33, true),
    (46, 'Tushar Awasthi',       'Go',            'Zomato',         7,  4.60, 29, false),
    (47, 'Urvashi Kaul',         'AWS',           'Intuit',        11,  4.83, 46, true),
    (48, 'Vikramaditya Sen',     'Kubernetes',    'VMware',        13,  4.79, 63, true),
    (49, 'Yamini Sundaram',      'AI/ML',         'DeepMind Alum', 10,  4.97, 56, true),
    (50, 'Zorawar Grewal',       'TypeScript',    'GitLab',         8,  4.75, 34, true)
  ) AS t(idx, full_name, skill_name, company_name, exp_years, rating_avg, total_ints, is_avail)
)
INSERT INTO public.interviewers (
  id, full_name, email, primary_skill_id, city_id, company_name,
  experience_years, rating_avg, total_interviews, is_available, is_verified, created_at
)
SELECT
  iv.id,
  iv.full_name,
  iv.email,
  sp.id,
  cp.id,
  iv.company_name,
  iv.exp_years,
  iv.rating_avg,
  iv.total_ints,
  iv.is_avail,
  true,
  iv.created_at
FROM intv_data iv
LEFT JOIN skill_pool sp ON sp.name = iv.skill_name
LEFT JOIN city_pool cp ON cp.rn = ((iv.idx - 1) % cp.cnt) + 1
ON CONFLICT (email) DO NOTHING;

-- =============================================================================
-- 3. 100 Distinct Jobs / Postings (JC-2001 .. JC-2100)
-- =============================================================================
WITH comp_pool AS (
  SELECT id, row_number() OVER (ORDER BY created_at ASC, name ASC) AS rn, count(*) OVER () AS cnt FROM public.companies
),
city_pool AS (
  SELECT id, row_number() OVER (ORDER BY name ASC) AS rn, count(*) OVER () AS cnt FROM public.cities
),
role_templates AS (
  SELECT * FROM (VALUES
    (1,  'Senior React UI Engineer',          ARRAY['React', 'TypeScript', 'Tailwind CSS'],     4,  8, 20.0, 34.0),
    (2,  'Full Stack Next.js Developer',      ARRAY['Next.js', 'React', 'SQL'],                 3,  6, 16.0, 28.0),
    (3,  'Staff Node.js Microservices Eng',   ARRAY['Node.js', 'TypeScript', 'AWS'],            6, 10, 28.0, 44.0),
    (4,  'Senior Python Backend Engineer',    ARRAY['Python', 'SQL', 'AWS'],                    4,  7, 18.0, 30.0),
    (5,  'Principal Java Platform Engineer',  ARRAY['Java', 'System Design', 'Kubernetes'],     8, 12, 34.0, 52.0),
    (6,  'Cloud-Native Go Developer',         ARRAY['Go', 'Kubernetes', 'AWS'],                 4,  8, 24.0, 38.0),
    (7,  'Site Reliability Engineer (SRE)',   ARRAY['AWS', 'Kubernetes', 'Python'],             5,  9, 24.0, 40.0),
    (8,  'Platform Infrastructure Architect', ARRAY['Kubernetes', 'Go', 'System Design'],       7, 12, 32.0, 48.0),
    (9,  'Data & PostgreSQL Architect',       ARRAY['SQL', 'Python', 'AWS'],                    6, 10, 25.0, 42.0),
    (10, 'Lead QA Automation Engineer',       ARRAY['QA Automation', 'TypeScript', 'JavaScript'],4, 8, 15.0, 26.0),
    (11, 'Mobile App Lead (Flutter)',         ARRAY['Flutter', 'TypeScript', 'Node.js'],        4,  7, 18.0, 30.0),
    (12, 'Applied Generative AI Engineer',    ARRAY['AI/ML', 'Python', 'System Design'],        4,  8, 26.0, 45.0),
    (13, 'Design Systems Frontend Lead',      ARRAY['React', 'Next.js', 'Tailwind CSS'],        5,  9, 22.0, 36.0),
    (14, 'Distributed Systems Engineer',      ARRAY['Go', 'Java', 'System Design'],             6, 11, 30.0, 46.0),
    (15, 'MLOps & LLM Infrastructure Eng',    ARRAY['AI/ML', 'Kubernetes', 'AWS'],              5,  9, 28.0, 44.0),
    (16, 'API Security & Backend Developer',  ARRAY['Node.js', 'Python', 'SQL'],                3,  6, 16.0, 26.0),
    (17, 'Frontend Performance Engineer',     ARRAY['JavaScript', 'React', 'Next.js'],          3,  6, 15.0, 25.0),
    (18, 'Enterprise Spring Boot Developer',  ARRAY['Java', 'SQL', 'AWS'],                      4,  8, 18.0, 32.0),
    (19, 'SDET - API & Web Automation',       ARRAY['QA Automation', 'Python', 'SQL'],          3,  6, 13.0, 22.0),
    (20, 'Solutions Architect - Cloud & AI',  ARRAY['System Design', 'AWS', 'AI/ML'],           8, 14, 36.0, 58.0)
  ) AS rt(r_idx, base_title, skills, min_exp, max_exp, min_pay, max_pay)
),
domains AS (
  SELECT * FROM (VALUES
    (1, 'Payments'),
    (2, 'Core Platform'),
    (3, 'Growth & Checkout'),
    (4, 'Enterprise Cloud'),
    (5, 'AI & Intelligence')
  ) AS dm(d_idx, domain_label)
),
posters AS (
  SELECT * FROM (VALUES
    (1, 'Sameer Verma'),
    (2, 'Divya Prasad'),
    (3, 'Rohan Gupta'),
    (4, 'Priya Desai'),
    (5, 'Kavya Nair')
  ) AS ps(p_idx, poster_name)
),
job_gen AS (
  SELECT
    gs AS idx,
    'JC-' || (2000 + gs)::text AS job_code,
    rt.base_title || ' (' || dm.domain_label || ')' AS title,
    rt.skills,
    rt.min_exp,
    rt.max_exp,
    rt.min_pay,
    rt.max_pay,
    CASE (gs % 3) WHEN 0 THEN 'Remote' WHEN 1 THEN 'Hybrid' ELSE 'On-site' END AS work_mode,
    CASE WHEN gs % 7 = 0 THEN 'Contract' WHEN gs % 15 = 0 THEN 'Part Time' WHEN gs % 25 = 0 THEN 'Internship' ELSE 'Full Time' END AS job_type,
    CASE WHEN gs % 10 = 0 THEN 'Inactive' WHEN gs % 6 = 0 THEN 'Pending' ELSE 'Active' END AS status,
    (current_date - ((gs % 20))::integer) AS starts_on,
    (current_date + 45 + (gs % 30)::integer) AS ends_on,
    ps.poster_name,
    dm.domain_label,
    NOW() - ((gs % 21)::text || ' days')::interval AS created_at
  FROM generate_series(1, 100) AS gs
  JOIN role_templates rt ON rt.r_idx = ((gs - 1) % 20) + 1
  JOIN domains dm ON dm.d_idx = (((gs - 1) / 20) % 5) + 1
  JOIN posters ps ON ps.p_idx = ((gs - 1) % 5) + 1
)
INSERT INTO public.jobs (
  job_code, title, company_id, city_id, work_mode, job_type,
  skills, min_experience, max_experience, min_pay, max_pay,
  description, starts_on, ends_on, status, posted_by, created_at
)
SELECT
  jg.job_code,
  jg.title,
  cp.id,
  ct.id,
  jg.work_mode,
  jg.job_type,
  jg.skills,
  jg.min_exp,
  jg.max_exp,
  jg.min_pay,
  jg.max_pay,
  E'Join our ' || jg.domain_label || E' engineering group to architect and ship high-reliability customer systems.\n\nResponsibilities\n- Design, implement, and review production services and UI workflows\n- Collaborate with product, SRE, and QA teams on scalable architecture\n- Maintain strong code quality, observability, and test coverage\n\nRequired Skills\n- Hands-on expertise with ' || array_to_string(jg.skills, ', '),
  jg.starts_on,
  jg.ends_on,
  jg.status,
  jg.poster_name,
  jg.created_at
FROM job_gen jg
JOIN comp_pool cp ON cp.rn = ((jg.idx - 1) % cp.cnt) + 1
LEFT JOIN city_pool ct ON ct.rn = ((jg.idx - 1) % ct.cnt) + 1
ON CONFLICT (job_code) DO NOTHING;

-- =============================================================================
-- 4. 100 Interviews (35 Scheduled, 30 Completed Rating-Pending, 35 Rated)
-- =============================================================================
WITH cand_pool AS (
  SELECT id, primary_skill_id, company_id, row_number() OVER (ORDER BY created_at DESC, id) AS rn, count(*) OVER () AS cnt
  FROM public.candidates
),
intv_pool AS (
  SELECT id, row_number() OVER (ORDER BY created_at DESC, id) AS rn, count(*) OVER () AS cnt
  FROM public.interviewers
),
skill_names AS (
  SELECT id, name FROM public.skills
),
int_gen AS (
  SELECT
    gs AS idx,
    ('75000000-0000-0000-0000-' || lpad(gs::text, 12, '0'))::uuid AS id,
    CASE
      WHEN gs <= 35 THEN 'scheduled'
      ELSE 'completed'
    END AS status,
    CASE (gs % 4)
      WHEN 0 THEN 'L1 Technical'
      WHEN 1 THEN 'L2 System Design'
      WHEN 2 THEN 'Coding & Architecture'
      ELSE 'Final Technical Bar'
    END AS round_name,
    CASE
      -- 35 scheduled: spread across today and next 14 days
      WHEN gs <= 35 THEN
        ((current_date + ((gs % 14)::integer))::timestamptz +
         CASE (gs % 4)
           WHEN 0 THEN INTERVAL '10 hours'
           WHEN 1 THEN INTERVAL '11 hours 30 minutes'
           WHEN 2 THEN INTERVAL '14 hours'
           ELSE INTERVAL '16 hours'
         END)
      -- 65 completed (30 unrated + 35 rated): spread across last 1..14 days
      ELSE
        (NOW() - (((gs - 35) % 14 + 1)::text || ' days')::interval - ((gs % 6)::text || ' hours')::interval)
    END AS scheduled_at,
    CASE
      -- 36..65 = 30 completed interviews where rating is TO BE DONE (NULL)
      WHEN gs <= 65 THEN NULL::numeric(2,1)
      -- 66..100 = 35 completed interviews WITH rating 3.0..5.0
      ELSE (ARRAY[3.5, 4.0, 4.2, 4.5, 4.7, 4.8, 5.0])[((gs - 66) % 7) + 1]::numeric(2,1)
    END AS rating,
    CASE
      WHEN gs <= 65 THEN NULL::timestamptz
      ELSE (NOW() - (((gs - 65) % 10)::text || ' days')::interval)
    END AS rated_at
  FROM generate_series(1, 100) AS gs
)
INSERT INTO public.interviews (
  id, candidate_id, interviewer_id, company_id, skill_id, round_name,
  scheduled_at, status, rating, feedback, meeting_link, rated_at,
  skills, scores, did_well, work_on, is_genuine, recommend_next_round, created_at
)
SELECT
  ig.id,
  cp.id,
  CASE WHEN ig.idx <= 10 THEN NULL ELSE ip.id END, -- 10 open pickup slots + 90 assigned
  cp.company_id,
  cp.primary_skill_id,
  ig.round_name,
  ig.scheduled_at,
  ig.status,
  ig.rating,
  CASE
    WHEN ig.rating IS NOT NULL THEN 'Strong problem decomposition, clean trade-off reasoning, and verified production experience.'
    WHEN ig.status = 'completed' THEN 'Interview session completed; scorecard submission pending from panelist.'
    ELSE 'Scheduled technical evaluation round.'
  END,
  CASE
    WHEN ig.status = 'scheduled' AND ig.idx > 10 THEN 'https://meet.jit.si/iai-round-' || lpad(ig.idx::text, 3, '0')
    ELSE NULL
  END,
  ig.rated_at,
  ARRAY[COALESCE(sn.name, 'System Design')],
  CASE
    WHEN ig.rating IS NOT NULL THEN
      jsonb_build_array(
        jsonb_build_object('skill', COALESCE(sn.name, 'Core Engineering'), 'score', ig.rating),
        jsonb_build_object('skill', 'Problem Solving', 'score', GREATEST(3.0, ig.rating - 0.2))
      )
    ELSE '[]'::jsonb
  END,
  CASE WHEN ig.rating IS NOT NULL THEN 'Clear architecture explanation, clean modular coding, and pragmatic debugging.' ELSE NULL END,
  CASE WHEN ig.rating IS NOT NULL THEN 'Dive deeper into multi-region failover and observability edge cases.' ELSE NULL END,
  true,
  COALESCE(ig.rating >= 4.0, false),
  LEAST(ig.scheduled_at, NOW()) - INTERVAL '1 day'
FROM int_gen ig
JOIN cand_pool cp ON cp.rn = ((ig.idx - 1) % cp.cnt) + 1
JOIN intv_pool ip ON ip.rn = ((ig.idx * 3 - 1) % ip.cnt) + 1
LEFT JOIN skill_names sn ON sn.id = cp.primary_skill_id
ON CONFLICT (id) DO NOTHING;

-- =============================================================================
-- 5. Supporting Applications, Job-Vendor Links & Follow-Ups for New Data
-- =============================================================================
INSERT INTO public.applications (job_id, candidate_email, candidate_name, skills, interview_rating, status, applied_at)
SELECT
  j.id,
  c.email,
  c.full_name,
  j.skills[1:2],
  CASE c.status WHEN 'hired' THEN 4.7 WHEN 'in_process' THEN 4.2 ELSE NULL END,
  CASE c.status
    WHEN 'hired' THEN 'Selected'
    WHEN 'rejected' THEN 'Not Selected'
    WHEN 'in_process' THEN 'Interview Scheduled'
    ELSE 'Applied'
  END,
  c.created_at
FROM public.candidates c
JOIN public.jobs j ON j.job_code = c.job_code
WHERE c.email LIKE 'bulk.cand.%@candidates.iai.io'
ON CONFLICT (job_id, candidate_email) DO NOTHING;

INSERT INTO public.job_vendors (job_id, vendor_id)
SELECT j.id, v.id
FROM (
  SELECT id, row_number() OVER (ORDER BY created_at DESC) AS rn FROM public.jobs WHERE job_code LIKE 'JC-2%' LIMIT 30
) j
CROSS JOIN LATERAL (
  SELECT id FROM public.vendors ORDER BY created_at ASC LIMIT 1
) v
ON CONFLICT (job_id, vendor_id) DO NOTHING;

INSERT INTO public.follow_ups (entity_type, entity_id, title, notes, due_date, status, created_at)
SELECT
  'candidate',
  i.candidate_id,
  'Pending scorecard follow-up (' || i.round_name || ')',
  '[amber] Interview completed without rating; follow up with panelist for scorecard submission.',
  CURRENT_DATE,
  'pending',
  NOW()
FROM public.interviews i
WHERE i.id::text LIKE '75000000-0000-0000-0000-%'
  AND i.status = 'completed'
  AND i.rating IS NULL
  AND NOT EXISTS (
    SELECT 1 FROM public.follow_ups f
    WHERE f.entity_id = i.candidate_id
      AND f.title LIKE 'Pending scorecard follow-up%'
  )
LIMIT 12;

-- =============================================================================
-- 6. Extended App Completeness Data Across All Portals
-- =============================================================================

-- Backfill vendor_id on bulk candidates matching vendor agencies
UPDATE public.candidates c
SET vendor_id = v.id
FROM public.vendors v
WHERE c.vendor_id IS NULL
  AND (
    lower(coalesce(c.vendor_source, '')) = lower(v.name)
    OR (c.vendor_source IN ('Summit Staffing Co', 'TalentBridge India') AND v.id = 'b0000000-0000-0000-0000-000000000001')
  );

-- Seed interview_processes rounds for new postings JC-2001 .. JC-2030
INSERT INTO public.interview_processes (job_id, round_number, round_name, round_type, description)
SELECT j.id, r.round_number, r.round_name, r.round_type, r.description
FROM public.jobs j
CROSS JOIN (VALUES
  (1, 'IAI Technical Screening',      'Technical',  '60-minute live coding and primary skill evaluation with verified IAI panelist.'),
  (2, 'System Design & Architecture', 'Technical',  'Scalability, API design, database schema, and trade-off discussion.'),
  (3, 'Hiring Manager & Culture Fit', 'Managerial', 'Role expectations, leadership scope, and team alignment.')
) AS r (round_number, round_name, round_type, description)
WHERE j.job_code BETWEEN 'JC-2001' AND 'JC-2030'
  AND NOT EXISTS (
    SELECT 1 FROM public.interview_processes ip WHERE ip.job_id = j.id AND ip.round_number = r.round_number
  );

-- Seed interviewer_availability slots for bulk panelists over next 14 days
INSERT INTO public.interviewer_availability (interviewer_id, available_date, time_slot, notes)
SELECT
  iv.id,
  (current_date + ((gs % 10) + 1))::date,
  (ARRAY['10:00 AM', '11:30 AM', '02:00 PM', '04:00 PM'])[(gs % 4) + 1],
  'Available for technical screening rounds'
FROM public.interviewers iv
CROSS JOIN generate_series(1, 2) AS gs
WHERE iv.email LIKE 'bulk.panel.%@panelists.iai.io'
  AND iv.is_available = true
  AND NOT EXISTS (
    SELECT 1 FROM public.interviewer_availability ia
    WHERE ia.interviewer_id = iv.id
      AND ia.available_date = (current_date + ((gs % 10) + 1))::date
  );

-- Seed candidate_profile_views for Candidate Dashboard & Viewed Profiles pages
INSERT INTO public.candidate_profile_views (candidate_account_id, company_name, designation, job_code, has_access, viewed_at)
SELECT
  (SELECT id FROM public.accounts WHERE role = 'Candidate' ORDER BY created_at ASC LIMIT 1),
  v.company_name,
  v.designation,
  v.job_code,
  v.has_access,
  NOW() - (v.hours_ago::text || ' hours')::interval
FROM (VALUES
  ('Razorpay',   'Senior Frontend Engineer',        'JC-2001', true,  2),
  ('Swiggy',     'Full Stack Next.js Developer',    'JC-2002', true,  5),
  ('Flipkart',   'Staff Node.js Microservices Eng', 'JC-2003', false, 11),
  ('Zoho',       'Design Systems Frontend Lead',    'JC-2013', true,  24),
  ('Freshworks', 'Lead QA Automation Engineer',     'JC-2010', false, 36)
) AS v (company_name, designation, job_code, has_access, hours_ago)
WHERE NOT EXISTS (
  SELECT 1 FROM public.candidate_profile_views cpv
  WHERE cpv.company_name = v.company_name AND cpv.job_code = v.job_code
);

-- Seed additional client_escalations linked to bulk interviews/jobs
INSERT INTO public.client_escalations (company_id, interview_id, job_id, job_code, title, description, severity, status, assigned_to, follow_up_date, created_at)
SELECT
  c.id,
  i.id,
  j.id,
  j.job_code,
  e.title,
  e.description,
  e.severity,
  e.status,
  (SELECT id FROM public.iai_users ORDER BY created_at ASC LIMIT 1),
  current_date + 2,
  NOW() - (e.days_ago::text || ' days')::interval
FROM (VALUES
  ('Wipro',    'JC-2001', 'Urgent Panel Reassignment Needed',       'Candidate requested early morning IST slot for L1 React round.',         'high',     'open',        0),
  ('Razorpay', 'JC-2003', 'Pending Scorecard Over 24h SLA',         'Completed technical round awaits final rating and notes.',               'critical', 'open',        1),
  ('Flipkart', 'JC-2005', 'Additional System Design Round Request', 'Hiring manager requested architectural deep-dive for shortlisted lead.', 'medium',   'in_progress', 2),
  ('Swiggy',   'JC-2012', 'Resume & Notice Period Clarification',   'Verify 15-day buyout eligibility before scheduling managerial round.',    'low',      'resolved',    4)
) AS e (company_name, job_code, title, description, severity, status, days_ago)
JOIN public.companies c ON c.name = e.company_name
LEFT JOIN public.jobs j ON j.job_code = e.job_code
LEFT JOIN LATERAL (
  SELECT id FROM public.interviews ORDER BY scheduled_at DESC LIMIT 1
) i ON true
WHERE NOT EXISTS (
  SELECT 1 FROM public.client_escalations ce WHERE ce.title = e.title
);

-- Seed audit_history entries for new candidates & completed interviews
INSERT INTO public.audit_history (entity_type, entity_id, status_label, follow_up_date, notes, actor_name, created_at)
SELECT
  'candidate',
  c.id,
  initcap(replace(c.status, '_', ' ')),
  c.created_at::date,
  'Profile synced for ' || coalesce(c.designation, 'Engineering Role') || ' (' || coalesce(c.job_code, 'General') || ').',
  coalesce(c.recruiter_name, 'IAI Operations'),
  c.created_at
FROM public.candidates c
WHERE c.email LIKE 'bulk.cand.%@candidates.iai.io'
  AND NOT EXISTS (
    SELECT 1 FROM public.audit_history h WHERE h.entity_type = 'candidate' AND h.entity_id = c.id
  );

-- Seed recent activity_logs so notification drawers across all roles stay live
INSERT INTO public.activity_logs (action_type, description, entity_id, is_read, created_at)
SELECT
  a.action_type,
  a.description,
  (SELECT id FROM public.candidates WHERE email LIKE 'bulk.cand.%@candidates.iai.io' ORDER BY created_at DESC LIMIT 1),
  false,
  NOW() - (a.mins_ago::text || ' minutes')::interval
FROM (VALUES
  ('interview_rated',     'Bulk panelist submitted 4.8/5 scorecard for Aarav Kulkarni (JC-2001)',         12),
  ('self_registered',     '50 new multi-skill candidate profiles & 100 postings synced to platform',       25),
  ('interview_completed', '30 completed technical interviews awaiting panelist scorecard submission',      45),
  ('escalation_created',  'Razorpay SLA alert: pending scorecard reminder queued for L2 round',           90)
) AS a (action_type, description, mins_ago)
WHERE NOT EXISTS (
  SELECT 1 FROM public.activity_logs al WHERE al.description = a.description
);

-- Allow Candidate & Interviewer roles to read & mark-read notifications in activity_logs
DROP POLICY IF EXISTS "Authenticated reads activity_logs" ON public.activity_logs;
CREATE POLICY "Authenticated reads activity_logs" ON public.activity_logs
  FOR SELECT TO authenticated
  USING (true);

DROP POLICY IF EXISTS "Authenticated updates activity_logs read" ON public.activity_logs;
CREATE POLICY "Authenticated updates activity_logs read" ON public.activity_logs
  FOR UPDATE TO authenticated
  USING (true)
  WITH CHECK (true);

GRANT SELECT, UPDATE ON public.activity_logs TO authenticated;

COMMIT;

NOTIFY pgrst, 'reload schema';

-- Verification Summary
SELECT 'candidates' AS table_name, count(*) AS total_rows FROM public.candidates
UNION ALL
SELECT 'interviewers', count(*) FROM public.interviewers
UNION ALL
SELECT 'jobs', count(*) FROM public.jobs
UNION ALL
SELECT 'interviews', count(*) FROM public.interviews;
