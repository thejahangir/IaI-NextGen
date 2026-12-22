import { useEffect, useRef, useState } from 'react';
import { ownMessage } from '../../lib/saves';
import { supabase, toLocalDateString, unwrapRel } from '../../lib/supabase';
import { skillKey } from './skills';

export const JOB_TYPES = ['Full Time', 'Part Time', 'Contract', 'Internship'];
export const WORK_MODES = ['On-site', 'Hybrid', 'Remote'];
export const JOB_STATUSES = ['Active', 'Pending', 'Inactive'];

/** A job as everyone may see it. */
export interface Job {
  id: string;
  jobTitle: string;
  company: string;
  companyId: string;
  city: string;
  cityId: string;
  workMode: string;
  jobType: string;
  /** The first one is the primary skill. */
  skills: string[];
  minExp: number;
  maxExp: number;
  /** Yearly pay in lakhs of rupees. */
  lowestPay: number | null;
  highestPay: number;
  description: string;
  postingStDate: string;
  postingEndDate: string;
}

/** Details that only recruiters need. */
export interface JobInternal {
  clientInputs: string;
  assessmentType: string;
  assessmentName: string;
  requirements: Record<string, boolean>;
  domain: string;
  designation: string;
  /** Secondary skills the interviewer must comment on. */
  commentSkills: string[];
}

export interface PostedJob extends Job {
  jobCode: string;
  primarySkill: string;
  status: string;
  postedBy: string;
  internal: Partial<JobInternal>;
  /** The company department the job is for. Empty when none is chosen. */
  departmentId: string;
  department: string;
}

/** True once supabase/panels_departments.sql has run and jobs can name a department. */
let departmentsLinked = false;
export const jobsHaveDepartments = () => departmentsLinked;
const missingColumn = (code?: string) => code === '42703' || code === 'PGRST200' || code === 'PGRST204';

const JOB_COLUMNS = 'id, title, company_id, city_id, work_mode, job_type, skills, min_experience, max_experience, min_pay, max_pay, description, starts_on, ends_on, companies(name), cities(name)';

// Rows come back untyped, because the project has no generated database types.
const toJob = (row: any): Job => ({
  id: row.id,
  jobTitle: row.title,
  company: unwrapRel<{ name: string }>(row.companies)?.name ?? '',
  companyId: row.company_id,
  city: unwrapRel<{ name: string }>(row.cities)?.name ?? '',
  cityId: row.city_id ?? '',
  workMode: row.work_mode,
  jobType: row.job_type,
  skills: row.skills,
  minExp: row.min_experience,
  maxExp: row.max_experience,
  lowestPay: row.min_pay === null ? null : Number(row.min_pay),
  highestPay: Number(row.max_pay),
  description: row.description,
  postingStDate: row.starts_on,
  postingEndDate: row.ends_on,
});

const LOAD_FAILED = 'Jobs could not be loaded. Check your connection and try again.';

/** Candidates read jobs through this view, which leaves out everything meant for recruiters. */
const toListing = ({ company_name, city_name, ...row }: any): Job => toJob({ ...row, companies: { name: company_name }, cities: { name: city_name } });

/** Active jobs inside their posting dates, newest first. For candidates. */
export async function fetchOpenJobs(): Promise<Job[]> {
  if (!supabase) throw new Error(LOAD_FAILED);
  const { data, error } = await supabase
    .from('job_listings')
    .select('*')
    .eq('is_open', true)
    .order('starts_on', { ascending: false })
    .limit(500);
  if (error) throw new Error(LOAD_FAILED);
  return data.map(toListing);
}

/** The jobs a candidate applied for, also when they have closed. */
export async function fetchAppliedJobs(ids: string[]): Promise<Job[]> {
  if (!supabase) throw new Error(LOAD_FAILED);
  const { data, error } = await supabase.from('job_listings').select('*').in('id', ids);
  if (error) throw new Error(LOAD_FAILED);
  return data.map(toListing);
}

/** Every job with its recruiter details, newest first. For the Post Job pages. */
export async function fetchPostedJobs(): Promise<PostedJob[]> {
  if (!supabase) throw new Error('Supabase is not connected. Check the .env.local file.');
  const read = (extra: string) =>
    supabase!
      .from('jobs')
      .select(`${JOB_COLUMNS}, job_code, status, posted_by, internal${extra}`)
      .order('created_at', { ascending: false })
      .order('job_code', { ascending: false })
      .limit(500);
  let { data, error } = await read(', department_id, department:company_departments(name)');
  departmentsLinked = !error;
  if (error && missingColumn(error.code)) ({ data, error } = await read(''));
  if (error || !data) {
    const noTable = error.code === 'PGRST205' || error.code === '42P01';
    throw new Error(noTable ? 'The jobs table does not exist yet. Run supabase/jobs.sql in the Supabase SQL Editor.' : LOAD_FAILED);
  }
  return data.map((row: any) => ({
    ...toJob(row),
    jobCode: row.job_code,
    primarySkill: row.skills[0],
    status: row.status,
    postedBy: row.posted_by ?? '',
    internal: row.internal ?? {},
    departmentId: row.department_id ?? '',
    department: unwrapRel<{ name: string }>(row.department)?.name ?? '',
  }));
}

/** Adds a job, or changes it when it has an id. Throws an Error whose message can be shown. */
export async function saveJob(job: Omit<PostedJob, 'id' | 'company' | 'city' | 'primarySkill' | 'department'>, id?: string) {
  const failed = 'The job could not be saved. Check your connection and try again.';
  if (!supabase) throw new Error(failed);
  const row = {
    job_code: job.jobCode,
    title: job.jobTitle,
    company_id: job.companyId,
    city_id: job.cityId || null,
    work_mode: job.workMode,
    job_type: job.jobType,
    skills: job.skills,
    min_experience: job.minExp,
    max_experience: job.maxExp,
    min_pay: job.lowestPay,
    max_pay: job.highestPay,
    description: job.description,
    starts_on: job.postingStDate,
    ends_on: job.postingEndDate,
    status: job.status,
    posted_by: job.postedBy || null,
    internal: job.internal,
    ...(departmentsLinked && { department_id: job.departmentId || null }),
  };
  const { data, error } = id
    ? await ownMessage(supabase.from('jobs').update(row).eq('id', id).select('id'))
    : await ownMessage(supabase.from('jobs').insert(row).select('id'));
  if (error?.code === '23505') throw new Error('This Job Code is already used. Choose another one.');
  if (error) throw new Error(failed);
  if (!data?.length) throw new Error('This job no longer exists. Reload the list.');
}

interface Choice {
  value: string;
  label: string;
}

/** Companies, cities and skills for the job form. */
export async function fetchJobChoices(): Promise<{ companies: Choice[]; cities: Choice[]; skills: Choice[] }> {
  const failed = new Error('The company, city and skill lists could not be loaded. Close this form and try again.');
  if (!supabase) throw failed;
  const [companies, cities, skills] = await Promise.all([
    supabase.from('companies').select('id, name').neq('status', 'inactive').order('name'),
    supabase.from('cities').select('id, name').order('name'),
    supabase.from('skills').select('name').order('name'),
  ]);
  if (companies.error || cities.error || skills.error) throw failed;
  const byId = (rows: { id: string; name: string }[]) => rows.map(({ id, name }) => ({ value: id, label: name }));
  return {
    companies: byId(companies.data),
    cities: byId(cities.data),
    skills: skills.data.map(({ name }) => ({ value: name, label: name })),
  };
}

/** Loads a list when the component opens, and again with reload. */
export function useList<T>(load: () => Promise<T[]>) {
  const [state, setState] = useState({ items: [] as T[], loading: true, error: '' });
  const latest = useRef(0);

  const reload = async () => {
    const call = ++latest.current;
    setState((s) => ({ ...s, loading: true, error: '' }));
    try {
      const items = await load();
      if (call === latest.current) setState({ items, loading: false, error: '' });
    } catch (err) {
      if (call === latest.current) setState((s) => ({ ...s, loading: false, error: err instanceof Error ? err.message : LOAD_FAILED }));
    }
  };

  useEffect(() => {
    reload();
    return () => {
      latest.current++;
    };
  }, []);

  return { ...state, reload };
}

const useJobs = <T>(load: () => Promise<T[]>) => {
  const { items, ...rest } = useList(load);
  return { jobs: items, ...rest };
};
export const useOpenJobs = () => useJobs(fetchOpenJobs);
export const usePostedJobs = () => useJobs(fetchPostedJobs);

// ---- Reading a job ----

export const experienceText = (job: Job) => `${job.minExp}-${job.maxExp} years`;
export const payText = (job: Job) => (job.lowestPay === null ? `Up to ₹${job.highestPay}L a year` : `₹${job.lowestPay}L - ₹${job.highestPay}L a year`);
export const locationText = (job: Job) =>
  job.workMode === 'Remote' ? 'Remote' : [job.city, job.workMode === 'Hybrid' && '(Hybrid)'].filter(Boolean).join(' ') || job.workMode;

export function postedText(job: Job) {
  const days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(`${job.postingStDate}T00:00`).getTime()) / 86_400_000);
  return days <= 0 ? 'Posted today' : days === 1 ? 'Posted yesterday' : `Posted ${days} days ago`;
}

/** What recruiters see: an active job outside its dates is not visible to candidates. */
export function statusText(job: PostedJob) {
  const today = toLocalDateString(new Date());
  if (job.status !== 'Active') return job.status;
  return job.postingEndDate < today ? 'Ended' : job.postingStDate > today ? 'Scheduled' : 'Active';
}

// ---- Matching ----

export interface JobMatch {
  job: Job;
  shared: string[];
  missing: string[];
}

/** Compares skills only. Every job stays in the list: the best matches come first, then the newest. */
export function rankJobs(jobs: Job[], mySkills: string[]): JobMatch[] {
  const mine = new Set(mySkills.map(skillKey));
  const share = (m: JobMatch) => m.shared.length / m.job.skills.length;
  return jobs
    .map((job) => ({
      job,
      shared: job.skills.filter((s) => mine.has(skillKey(s))),
      missing: job.skills.filter((s) => !mine.has(skillKey(s))),
    }))
    .sort((a, b) => share(b) - share(a) || b.shared.length - a.shared.length || b.job.postingStDate.localeCompare(a.job.postingStDate));
}

export interface JobFilters {
  search: string;
  city: string;
  experience: string;
  jobType: string;
  workMode: string;
}

export const NO_FILTERS: JobFilters = { search: '', city: '', experience: '', jobType: '', workMode: '' };

/** Every search word must appear in the title, company, city or skills. */
export function filterJobs(jobs: Job[], f: JobFilters): Job[] {
  const words = f.search.toLowerCase().split(/\s+/).filter(Boolean);
  const [from, to = 99] = f.experience.split('-').map(Number);
  return jobs.filter((job) => {
    const text = [job.jobTitle, job.company, job.city, job.workMode, job.jobType, ...job.skills].join(' ').toLowerCase();
    const keys = job.skills.map(skillKey);
    return (
      words.every((w) => text.includes(w) || keys.includes(skillKey(w))) &&
      (!f.city || job.city === f.city) &&
      (!f.experience || (job.minExp <= to && job.maxExp >= from)) &&
      (!f.jobType || job.jobType === f.jobType) &&
      (!f.workMode || job.workMode === f.workMode)
    );
  });
}
