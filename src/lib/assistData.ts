// IaI Assist: the data each user type may see, and the counting.
//
// The data is read here, with the person's own login, so the access rules decide what is in it.
// The assistant only gets a description of each table (field names and the values that are not names)
// and answers with a plan of what to count. The counting happens here, and names are put in here,
// so no person's name or contact details ever reach the assistant.

import { supabase } from '../../lib/supabase';
import { skillKey } from './skills';

export type Role =
  | 'Candidate' | 'Interviewer' | 'SuperAdmin' | 'Account Manager'
  | 'Antern Client' | 'Antern Recruiter' | 'Vendor' | 'Vendor Recruiter';

/** text: short values worth listing; note: free text whose values are not listed; person: a name, never sent. */
export type FieldType = 'text' | 'note' | 'number' | 'date' | 'list' | 'yesno' | 'person';

export interface Field {
  name: string;
  type: FieldType;
  about: string;
}

export type Value = string | number | boolean | string[] | null;
export type Row = Record<string, Value>;

export interface Dataset {
  name: string;
  about: string;
  fields: Field[];
  rows: Row[];
}

export interface Filter {
  field: string;
  op: 'is' | 'isNot' | 'contains' | 'anyOf' | 'atLeast' | 'atMost' | 'between' | 'isEmpty' | 'isNotEmpty';
  value?: string;
  value2?: string;
}

export interface Query {
  id: string;
  dataset: string;
  filters: Filter[];
  measure: 'count' | 'list' | 'group' | 'average' | 'sum' | 'lowest' | 'highest';
  /** The field to group by, or to average and so on. */
  field?: string;
  /** For lists: the field to sort by, newest or biggest first unless ascending. */
  sortBy?: string;
  ascending?: boolean;
  limit?: number;
}

export interface QueryResult {
  id: string;
  /** In plain words: what was counted. */
  described: string;
  /** For count and the number measures. */
  number: number | null;
  /** For group: label and count, biggest first. */
  groups: { label: string; count: number; average?: number }[];
  /** For list: the rows, with names, and the fields to show. */
  rows: Row[];
  columns: Field[];
  total: number;
  error?: string;
}

// ---- Reading ----

const day = (v: unknown) => (v ? new Date(String(v)).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }) : null);
const time = (v: unknown) => (v ? new Date(String(v)).toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: 'numeric', minute: '2-digit', hour12: true }) : null);
const num = (v: unknown) => (v === null || v === undefined || v === '' || Number.isNaN(Number(v)) ? null : Number(v));
const str = (v: unknown) => (v === null || v === undefined ? null : String(v).trim() || null);
const strList = (v: unknown) => (Array.isArray(v) ? v.map(String).filter(Boolean) : typeof v === 'string' && v ? v.split(',').map((s) => s.trim()).filter(Boolean) : []);
const nameOf = (v: any) => str(Array.isArray(v) ? v[0]?.full_name ?? v[0]?.name : v?.full_name ?? v?.name);

const INTERVIEW_STATUS: Record<string, string> = { scheduled: 'Booked', completed: 'Done', cancelled: 'Cancelled', no_show: 'Missed' };
const CANDIDATE_STATUS: Record<string, string> = { active: 'Active', in_process: 'In process', hired: 'Selected', rejected: 'Not selected' };

/** Reads a table or view. Anything the access rules hide is simply not there; a failure gives no rows. */
async function read(table: string, select = '*', apply?: (q: any) => any): Promise<any[]> {
  if (!supabase) return [];
  let query = supabase.from(table).select(select).limit(2000);
  if (apply) query = apply(query);
  const { data, error } = await query;
  if (error) {
    console.warn(`IaI Assist could not read ${table}`, error.code);
    return [];
  }
  return data ?? [];
}

const F = (name: string, type: FieldType, about: string): Field => ({ name, type, about });

const interviewFields = (withCandidate: boolean, withInterviewer: boolean, withCompany: boolean): Field[] => [
  F('date', 'date', 'Day of the interview, India time'),
  F('time', 'text', 'Start time, India time'),
  F('status', 'text', 'Booked (still to happen), Done, Cancelled or Missed'),
  F('waitingForInterviewer', 'yesno', 'Booked but no interviewer has picked it up yet'),
  F('skills', 'list', 'Skills tested'),
  F('rating', 'number', 'Average score from 1 to 5, once done'),
  ...(withCompany ? [F('company', 'text', 'Hiring company'), F('round', 'text', 'Interview round')] : []),
  ...(withCandidate ? [F('candidate', 'person', 'The candidate')] : []),
  ...(withInterviewer ? [F('interviewer', 'person', 'The interviewer')] : []),
];

const interviewRow = (r: any, extra: Row = {}): Row => ({
  date: day(r.scheduled_at),
  time: time(r.scheduled_at),
  status: INTERVIEW_STATUS[r.status] ?? str(r.status),
  waitingForInterviewer: r.status === 'scheduled' && !(r.interviewer_id || r.interviewer_name || r.interviewer || extra.interviewer),
  skills: strList(r.skills).length ? strList(r.skills) : strList(nameOf(r.skill)),
  rating: num(r.rating),
  ...extra,
});

const jobFields: Field[] = [
  F('title', 'text', 'Job title'),
  F('code', 'text', 'Job code'),
  F('company', 'text', 'Hiring company'),
  F('city', 'text', 'City'),
  F('workMode', 'text', 'On-site, Hybrid or Remote'),
  F('jobType', 'text', 'Full Time, Part Time, Contract or Internship'),
  F('skills', 'list', 'Skills asked for; the first is the main skill'),
  F('minExperience', 'number', 'Fewest years of experience'),
  F('maxExperience', 'number', 'Most years of experience'),
  F('maxPay', 'number', 'Highest yearly pay, in lakhs of rupees'),
  F('status', 'text', 'Active, Pending or Inactive'),
  F('postedOn', 'date', 'First day the job is open'),
  F('closesOn', 'date', 'Last day the job is open'),
];

const jobRow = (r: any): Row => ({
  title: str(r.title),
  code: str(r.job_code),
  company: str(r.company_name) ?? nameOf(r.company),
  city: str(r.city_name) ?? nameOf(r.city),
  workMode: str(r.work_mode),
  jobType: str(r.job_type),
  skills: strList(r.skills),
  minExperience: num(r.min_experience),
  maxExperience: num(r.max_experience),
  maxPay: num(r.max_pay),
  status: str(r.status) ?? (r.is_open ? 'Active' : null),
  postedOn: day(r.starts_on),
  closesOn: day(r.ends_on),
});

const applicationFields = (withCandidate: boolean): Field[] => [
  F('job', 'text', 'Job title'),
  F('company', 'text', 'Hiring company'),
  F('status', 'text', 'Applied, In Review, Interview Scheduled, Selected, Not Selected or Withdrawn'),
  F('appliedOn', 'date', 'Day of applying'),
  F('skills', 'list', "The candidate's skills when applying"),
  F('rating', 'number', "The candidate's average interview score when applying"),
  ...(withCandidate ? [F('candidate', 'person', 'The candidate')] : []),
];

async function staffApplications(): Promise<Row[]> {
  const rows = await read('applications', 'id, status, applied_at, skills, interview_rating, candidate_name, job:jobs(title, company:companies(name))');
  return rows.map((r) => ({
    job: nameOf(r.job) ?? str(r.job?.title),
    company: nameOf(r.job?.company),
    status: str(r.status),
    appliedOn: day(r.applied_at),
    skills: strList(r.skills),
    rating: num(r.interview_rating),
    candidate: str(r.candidate_name),
  }));
}

async function tableInterviews(): Promise<Row[]> {
  const rows = await read('interviews', '*, candidate:candidates(full_name), interviewer:interviewers(full_name), company:companies(name), skill:skills(name)');
  return rows.map((r) => interviewRow(r, {
    company: nameOf(r.company),
    round: str(r.round_name),
    candidate: nameOf(r.candidate),
    interviewer: nameOf(r.interviewer),
  }));
}

const candidateFields = (withAgency: boolean, withProfileSkills: boolean): Field[] => [
  F('candidate', 'person', 'The candidate'),
  F('mainSkill', 'text', 'Main skill'),
  ...(withProfileSkills ? [F('skills', 'list', 'All skills on the profile, including the main skill')] : []),
  F('experienceYears', 'number', 'Years of experience'),
  F('city', 'text', 'City'),
  F('status', 'text', 'Active, In process, Selected or Not selected'),
  F('designation', 'text', 'Current job title'),
  F('jobCode', 'text', 'Code of the job they were put forward for'),
  F('noticePeriod', 'text', 'Notice period'),
  F('company', 'text', 'Company they were put forward to'),
  ...(withAgency ? [F('agency', 'text', 'Agency that sent the candidate, or empty for direct'), F('recruiter', 'person', 'Recruiter who sent the candidate')] : []),
  F('addedOn', 'date', 'Day the profile was added'),
  F('selfRegistered', 'yesno', 'The candidate signed up on their own'),
];

async function tableCandidates(withProfiles: boolean): Promise<Row[]> {
  const [rows, profiles] = await Promise.all([
    read('candidates', '*, skill:skills(name), city:cities(name), vendor:vendors(name), company:companies(name)'),
    withProfiles ? read('candidate_profiles', 'id, skills, primary_skill') : Promise.resolve([]),
  ]);
  const byAccount = new Map(profiles.map((p: any) => [p.id, p]));
  return rows.map((r) => {
    const profile: any = r.account_id ? byAccount.get(r.account_id) : null;
    const main = nameOf(r.skill) ?? str(profile?.primary_skill);
    const all = [...new Set([...(main ? [main] : []), ...strList(profile?.skills)])];
    return {
      candidate: str(r.full_name),
      mainSkill: main,
      skills: all,
      experienceYears: num(r.experience_years),
      city: nameOf(r.city),
      status: CANDIDATE_STATUS[r.status] ?? str(r.status),
      designation: str(r.designation),
      jobCode: str(r.job_code),
      noticePeriod: str(r.notice_period),
      company: nameOf(r.company),
      agency: nameOf(r.vendor),
      recruiter: str(r.recruiter_name),
      addedOn: day(r.created_at),
      selfRegistered: r.registration_source === 'self_registered',
    };
  });
}

const interviewerFields: Field[] = [
  F('interviewer', 'person', 'The interviewer'),
  F('mainSkill', 'text', 'Main skill'),
  F('city', 'text', 'City'),
  F('employer', 'text', 'Company the interviewer works for'),
  F('experienceYears', 'number', 'Years of experience'),
  F('averageRating', 'number', 'Average rating from 0 to 5'),
  F('interviewsDone', 'number', 'Interviews done so far'),
  F('available', 'yesno', 'Takes new interviews'),
];

async function tableInterviewers(): Promise<Row[]> {
  const rows = await read('interviewers', '*, skill:skills(name), city:cities(name)');
  return rows.map((r) => ({
    interviewer: str(r.full_name),
    mainSkill: nameOf(r.skill),
    city: nameOf(r.city),
    employer: str(r.company_name),
    experienceYears: num(r.experience_years),
    averageRating: num(r.rating_avg),
    interviewsDone: num(r.total_interviews),
    available: Boolean(r.is_available),
  }));
}

const companyFields: Field[] = [
  F('company', 'text', 'Company name'),
  F('industry', 'text', 'Industry'),
  F('status', 'text', 'active, onboarding or inactive'),
  F('interviewsAllowed', 'number', 'Interviews the company may book'),
  F('city', 'text', 'City'),
  F('joinedOn', 'date', 'Day the company was added'),
];

async function tableCompanies(): Promise<Row[]> {
  return (await read('companies', '*, city:cities(name)')).map((r) => ({
    company: str(r.name), industry: str(r.industry), status: str(r.status), interviewsAllowed: num(r.interviews_allowed),
    city: nameOf(r.city), joinedOn: day(r.created_at),
  }));
}

const agencyFields: Field[] = [
  F('agency', 'text', 'Agency name'),
  F('client', 'text', 'Company the agency works for'),
  F('contractStart', 'date', 'First day of the contract'),
  F('contractEnd', 'date', 'Last day of the contract'),
];

async function tableAgencies(): Promise<Row[]> {
  return (await read('vendors', '*, company:companies(name)')).map((r) => ({
    agency: str(r.name), client: nameOf(r.company), contractStart: day(r.contract_start), contractEnd: day(r.contract_end),
  }));
}

const escalationFields: Field[] = [
  F('title', 'note', 'Short title of the problem'),
  F('company', 'text', 'Company that raised it'),
  F('severity', 'text', 'low, medium, high or critical'),
  F('status', 'text', 'open, in_progress or resolved'),
  F('followUpOn', 'date', 'Day to follow up'),
  F('raisedOn', 'date', 'Day it was raised'),
];

async function tableEscalations(): Promise<Row[]> {
  return (await read('client_escalations', '*, company:companies(name)')).map((r) => ({
    title: str(r.title), company: nameOf(r.company), severity: str(r.severity), status: str(r.status),
    followUpOn: day(r.follow_up_date), raisedOn: day(r.created_at),
  }));
}

const followUpFields: Field[] = [
  F('title', 'note', 'What to follow up'),
  F('about', 'text', 'candidate, company or escalation'),
  F('dueOn', 'date', 'Day it is due'),
  F('status', 'text', 'pending or completed'),
];

async function tableFollowUps(): Promise<Row[]> {
  return (await read('follow_ups')).map((r) => ({ title: str(r.title), about: str(r.entity_type), dueOn: day(r.due_date), status: str(r.status) }));
}

const freeTimeFields = (withInterviewer: boolean): Field[] => [
  F('date', 'date', 'Day of the free time'),
  F('slot', 'text', 'Time slot, India time'),
  ...(withInterviewer ? [F('interviewer', 'person', 'The interviewer')] : []),
];

// ---- Per user type ----

const D = (name: string, about: string, fields: Field[], rows: Row[]): Dataset => ({ name, about, fields, rows });

/** Everything this user type may ask about, read with their own login. */
export async function loadDatasets(role: Role, accountId: string): Promise<Dataset[]> {
  const staff = role === 'SuperAdmin' || role === 'Account Manager' || role === 'Antern Recruiter';
  const agency = role === 'Vendor' || role === 'Vendor Recruiter';

  if (role === 'Candidate') {
    const [ivs, jobs, apps, views, times] = await Promise.all([
      read('candidate_interviews'),
      read('job_listings', '*', (q) => q.eq('is_open', true)),
      read('applications', 'id, job_id, status, applied_at, skills, interview_rating', (q) => q.eq('account_id', accountId)),
      read('candidate_profile_views', 'company_name, designation, has_access, viewed_at'),
      supabase ? supabase.rpc('open_interview_times').then(({ data }: any) => data ?? []) : Promise.resolve([]),
    ]);
    const jobById = new Map<string, any>();
    for (const j of await read('job_listings', '*')) jobById.set(j.id, j);
    return [
      D('myInterviews', 'My own interviews', interviewFields(false, true, false), ivs.map((r) => interviewRow(r, { interviewer: str(r.interviewer_name) }))),
      D('openJobs', 'Jobs open for applying now', jobFields, jobs.map(jobRow)),
      D('myApplications', 'Jobs I applied for', applicationFields(false), apps.map((r) => {
        const job = jobById.get(r.job_id);
        return { job: str(job?.title), company: str(job?.company_name), status: str(r.status), appliedOn: day(r.applied_at), skills: strList(r.skills), rating: num(r.interview_rating) };
      })),
      D('profileViews', 'Companies that looked at my profile', [
        F('company', 'text', 'Company'), F('jobTitle', 'text', 'Job they looked for'), F('unlocked', 'yesno', 'They unlocked my full profile'), F('viewedOn', 'date', 'Day viewed'),
      ], views.map((r) => ({ company: str(r.company_name), jobTitle: str(r.designation), unlocked: Boolean(r.has_access), viewedOn: day(r.viewed_at) }))),
      D('freeTimes', 'Times I can book an interview', [F('date', 'date', 'Day'), F('time', 'text', 'Start time, India time')],
        (times as any[]).map((t) => ({ date: day(t.starts_at), time: time(t.starts_at) }))),
    ];
  }

  if (role === 'Interviewer') {
    const [mine, waiting, times] = await Promise.all([
      read('interviewer_interviews'),
      read('interview_requests'),
      read('interviewer_availability', 'available_date, time_slot'),
    ]);
    return [
      D('myInterviews', 'Interviews I picked up', [...interviewFields(true, false, false), F('candidateExperience', 'text', "The candidate's experience")],
        mine.map((r) => interviewRow(r, { candidate: str(r.candidate_name), candidateExperience: str(r.experience), waitingForInterviewer: false }))),
      D('waitingInterviews', 'Booked interviews that still need an interviewer and that I can pick up', [
        F('date', 'date', 'Day, India time'), F('time', 'text', 'Start time'), F('skills', 'list', 'Skills to test'), F('candidateExperience', 'text', "The candidate's experience"),
      ], waiting.map((r) => ({ date: day(r.scheduled_at), time: time(r.scheduled_at), skills: strList(r.skills), candidateExperience: str(r.experience) }))),
      D('myFreeTimes', 'The free times I added', freeTimeFields(false), times.map((r) => ({ date: day(r.available_date), slot: str(r.time_slot) }))),
    ];
  }

  const [interviews, candidates, jobs, applications] = await Promise.all([
    tableInterviews(),
    tableCandidates(role === 'SuperAdmin'),
    read('jobs', '*, company:companies(name), city:cities(name)').then((rows) => rows.map(jobRow)),
    staffApplications(),
  ]);
  const sets: Dataset[] = [
    D('interviews', staff ? 'All interviews' : agency ? "Interviews of our agency's candidates" : "Our company's interviews", interviewFields(true, true, true), interviews),
    D('candidates', staff ? 'All candidate profiles' : agency ? 'Candidates our agency sent' : 'Candidates put forward to our company', candidateFields(true, role === 'SuperAdmin'), candidates),
    D('jobs', staff ? 'All jobs' : agency ? 'Jobs shared with our agency' : "Our company's jobs", jobFields, jobs),
    D('applications', 'Applications from candidates who applied on their own', applicationFields(true), applications),
  ];

  if (staff) {
    const [interviewers, companies, agencies, escalations, followUps] = await Promise.all([
      tableInterviewers(), tableCompanies(), tableAgencies(), tableEscalations(), role === 'Antern Recruiter' ? Promise.resolve([]) : tableFollowUps(),
    ]);
    sets.push(
      D('interviewers', 'Interviewers', interviewerFields, interviewers),
      D('companies', 'Client companies', companyFields, companies),
      D('agencies', 'Recruiting agencies', agencyFields, agencies),
      D('escalations', 'Problems raised by clients', escalationFields, escalations),
    );
    if (role !== 'Antern Recruiter') sets.push(D('followUps', 'Follow-ups to do', followUpFields, followUps));
    if (role === 'SuperAdmin') {
      const times = await read('interviewer_availability', '*, interviewer:interviewers(full_name), account:accounts(full_name)');
      sets.push(D('freeTimes', 'Free times interviewers added', freeTimeFields(true), times.map((r) => ({
        date: day(r.available_date), slot: str(r.time_slot), interviewer: nameOf(r.interviewer) ?? nameOf(r.account),
      }))));
    }
  }

  if (role === 'Antern Client') {
    const [agencies, escalations, panels, departments] = await Promise.all([
      tableAgencies(), tableEscalations(), read('company_panels'), read('company_departments'),
    ]);
    sets.push(
      D('agencies', 'Agencies working for us', agencyFields, agencies),
      D('escalations', 'Problems we raised', escalationFields, escalations),
      D('panelists', 'Our own interview panel', [
        F('panelist', 'person', 'The panel member'), F('skills', 'list', 'Main skills'), F('city', 'text', 'City'), F('experience', 'text', 'Experience'),
      ], panels.map((r) => ({ panelist: str(r.full_name), skills: strList(r.primary_skills), city: str(r.city), experience: str(r.experience) }))),
      D('departments', 'Our departments', [F('department', 'text', 'Department name')], departments.map((r) => ({ department: str(r.name) }))),
    );
  }

  if (agency) {
    const recruiters = await read('vendor_users', '*, job:jobs(title)');
    sets.push(D('recruiters', 'Recruiters in our agency', [
      F('recruiter', 'person', 'The recruiter'), F('assignedJob', 'text', 'Job they work on'), F('addedOn', 'date', 'Day added'),
    ], recruiters.map((r) => ({ recruiter: str(r.full_name), assignedJob: nameOf(r.job) ?? str(r.job?.title), addedOn: day(r.created_at) }))));
  }

  return sets;
}

// ---- What the assistant may see ----

/** Field names, types and the values that are not names or free text, so it can match "react" to "React.js". */
export function describe(datasets: Dataset[]) {
  return datasets.map((d) => ({
    name: d.name,
    about: d.about,
    rows: d.rows.length,
    fields: d.fields.map((f) => {
      const shown = f.type === 'text' || f.type === 'list';
      const values = shown
        ? [...new Set(d.rows.flatMap((r) => (Array.isArray(r[f.name]) ? (r[f.name] as string[]) : r[f.name] ? [String(r[f.name])] : [])))].slice(0, 40)
        : undefined;
      return { name: f.name, type: f.type === 'note' ? 'text' : f.type, about: f.about, ...(values && values.length ? { values } : {}) };
    }),
  }));
}

/** Every person's name in the data, longest first, so a name typed in a question can be swapped for a tag. */
export function peopleIn(datasets: Dataset[]): string[] {
  const names = new Set<string>();
  for (const d of datasets) for (const f of d.fields) if (f.type === 'person') for (const r of d.rows) if (typeof r[f.name] === 'string') names.add(r[f.name] as string);
  return [...names].filter((n) => n.length >= 3).sort((a, b) => b.length - a.length);
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Replaces names in a question with [Person 1] and so on, and remembers which is which. */
export function hideNames(question: string, names: string[], tags: Map<string, string>): string {
  let out = question;
  const tagFor = (name: string) => {
    for (const [tag, n] of tags) if (n === name) return tag;
    const tag = `[Person ${tags.size + 1}]`;
    tags.set(tag, name);
    return tag;
  };
  for (const name of names) {
    const re = new RegExp(`\\b${escape(name)}\\b`, 'gi');
    if (re.test(out)) out = out.replace(re, tagFor(name));
  }
  // A first name alone, when only one person has it.
  const firsts = new Map<string, string[]>();
  for (const name of names) {
    const first = name.split(/\s+/)[0];
    if (first.length >= 3) firsts.set(first.toLowerCase(), [...(firsts.get(first.toLowerCase()) ?? []), name]);
  }
  for (const [first, all] of firsts) {
    if (all.length !== 1) continue;
    const re = new RegExp(`\\b${escape(first)}\\b`, 'g');
    // Only a capitalised first name counts, so "will" or "mark" in a sentence are left alone.
    out = out.replace(re, (m) => (m[0] === m[0].toUpperCase() ? tagFor(all[0]) : m));
  }
  // An email address or phone number never goes out.
  return out.replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '[email]').replace(/\+?\d[\d\s-]{8,}\d/g, '[phone]');
}

// ---- Counting ----

const key = (v: unknown) => skillKey(String(v ?? ''));

function matches(row: Row, field: Field | undefined, f: Filter, tags: Map<string, string>): boolean {
  if (!field) return true;
  const raw = row[field.name];
  // A tag stands for a name that was hidden from the assistant.
  const want = (v?: string) => (v && tags.has(v) ? tags.get(v)! : v ?? '');
  const value = want(f.value);
  const values = Array.isArray(raw) ? raw : raw === null || raw === undefined ? [] : [raw];
  const empty = values.length === 0 || values.every((v) => v === '' || v === null);
  switch (f.op) {
    case 'isEmpty': return empty;
    case 'isNotEmpty': return !empty;
    case 'is':
      if (field.type === 'yesno') return Boolean(raw) === /^(yes|true|1)$/i.test(value);
      if (field.type === 'number') return num(raw) === num(value);
      return values.some((v) => key(v) === key(value));
    case 'isNot':
      if (field.type === 'yesno') return Boolean(raw) !== /^(yes|true|1)$/i.test(value);
      return !values.some((v) => key(v) === key(value));
    case 'contains': return values.some((v) => key(v).includes(key(value)));
    case 'anyOf': {
      const options = value.split('|').map((s) => key(want(s.trim()))).filter(Boolean);
      return values.some((v) => options.some((o) => key(v) === o || key(v).includes(o)));
    }
    case 'atLeast': case 'atMost': case 'between': {
      if (raw === null || raw === undefined || raw === '') return false;
      const lowText = f.op === 'atMost' ? null : value;
      const highText = f.op === 'atLeast' ? null : f.op === 'between' ? want(f.value2) : value;
      if (field.type === 'date') return (!lowText || String(raw) >= lowText) && (!highText || String(raw) <= highText);
      const n = num(raw);
      if (n === null) return false;
      return (lowText === null || n >= Number(lowText)) && (highText === null || n <= Number(highText));
    }
    default: return true;
  }
}

const OP_WORDS: Record<Filter['op'], string> = {
  is: 'is', isNot: 'is not', contains: 'includes', anyOf: 'is one of', atLeast: 'is at least', atMost: 'is at most',
  between: 'is between', isEmpty: 'is empty', isNotEmpty: 'is filled in',
};

/** Splits camelCase into words: "experienceYears" becomes "experience years". */
export const words = (name: string) => name.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase();

const dateWords = (v?: string) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? new Date(`${v}T00:00:00+05:30`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' }) : v ?? '');

export function runQuery(q: Query, datasets: Dataset[], tags: Map<string, string>): QueryResult {
  const empty: QueryResult = { id: q.id, described: '', number: null, groups: [], rows: [], columns: [], total: 0 };
  const data = datasets.find((d) => d.name === q.dataset);
  if (!data) return { ...empty, error: 'There is no such information for your account.' };
  const fieldOf = (name?: string) => data.fields.find((f) => f.name === name);
  const filters = (q.filters ?? []).filter((f) => fieldOf(f.field));
  const rows = data.rows.filter((r) => filters.every((f) => matches(r, fieldOf(f.field), f, tags)));
  const shownValue = (f: Filter) => {
    const field = fieldOf(f.field)!;
    const show = (v?: string) => (v && tags.has(v) ? tags.get(v)! : field.type === 'date' ? dateWords(v) : v ?? '');
    return f.op === 'between' ? `${show(f.value)} and ${show(f.value2)}` : f.op === 'anyOf' ? (f.value ?? '').split('|').map((s) => show(s.trim())).join(', ') : show(f.value);
  };
  const described = `${data.about}${filters.length ? ' where ' + filters.map((f) => `${words(f.field)} ${OP_WORDS[f.op]}${['isEmpty', 'isNotEmpty'].includes(f.op) ? '' : ' ' + shownValue(f)}`).join(' and ') : ''}`;
  const base = { ...empty, described, total: rows.length };
  const field = fieldOf(q.field);

  if (q.measure === 'count') return { ...base, number: rows.length };

  if (q.measure === 'group') {
    if (!field) return { ...base, number: rows.length };
    const counts = new Map<string, number>();
    for (const r of rows) {
      const v = r[field.name];
      const labels = Array.isArray(v) ? v : [v === null || v === undefined || v === '' ? 'Not given' : typeof v === 'boolean' ? (v ? 'Yes' : 'No') : String(v)];
      for (const label of new Set(labels.map(String))) counts.set(label, (counts.get(label) ?? 0) + 1);
    }
    const groups = [...counts].map(([label, count]) => ({ label: field.type === 'date' ? dateWords(label) : label, count })).sort((a, b) => b.count - a.count);
    return { ...base, groups: groups.slice(0, Math.min(q.limit ?? 25, 50)) };
  }

  if (q.measure === 'list') {
    const sortField = fieldOf(q.sortBy);
    const sorted = sortField
      ? [...rows].sort((a, b) => {
        const x = a[sortField.name], y = b[sortField.name];
        const c = typeof x === 'number' && typeof y === 'number' ? x - y : String(x ?? '').localeCompare(String(y ?? ''));
        return q.ascending ? c : -c;
      })
      : rows;
    return { ...base, rows: sorted.slice(0, Math.min(q.limit ?? 10, 25)), columns: data.fields.filter((f) => f.type !== 'note' || data.fields.length < 6) };
  }

  // average, sum, lowest, highest of a number field
  if (!field || field.type !== 'number') return { ...base, number: rows.length };
  const nums = rows.map((r) => num(r[field.name])).filter((n): n is number => n !== null);
  if (nums.length === 0) return { ...base, number: null };
  const n =
    q.measure === 'average' ? nums.reduce((s, x) => s + x, 0) / nums.length
    : q.measure === 'sum' ? nums.reduce((s, x) => s + x, 0)
    : q.measure === 'lowest' ? Math.min(...nums)
    : Math.max(...nums);
  return { ...base, number: Math.round(n * 10) / 10 };
}

/** Shows a row value as text. Dates read like "28 Dec 2026". */
export function cellText(field: Field, v: Value): string {
  if (v === null || v === undefined || v === '') return '';
  if (Array.isArray(v)) return v.join(', ');
  if (typeof v === 'boolean') return v ? 'Yes' : 'No';
  if (field.type === 'date') return dateWords(String(v));
  return String(v);
}

/** Puts the results into the answer: {r1} is a number, {r1.top} the biggest group, {r1.topCount} its count. */
export function fillAnswer(template: string, results: QueryResult[], tags: Map<string, string>): string {
  let out = template.replace(/\{(r\d+)(?:\.(top|topCount|total))?\}/g, (_, id, part) => {
    const r = results.find((x) => x.id === id);
    if (!r) return '';
    if (part === 'top') return r.groups[0]?.label ?? 'none';
    if (part === 'topCount') return String(r.groups[0]?.count ?? 0);
    if (part === 'total') return String(r.total);
    return r.number === null ? (r.groups.length || r.rows.length ? String(r.total) : 'no') : String(r.number);
  });
  // Names come back in place of their tags.
  for (const [tag, name] of tags) out = out.split(tag).join(name);
  return out;
}
