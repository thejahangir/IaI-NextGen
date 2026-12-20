import { ownMessage } from '../../lib/saves';
import { supabase } from '../../lib/supabase';
import { fetchAppliedJobs, useList, type Job } from './jobs';

/** What a recruiter can set. A candidate can also withdraw. */
export const APPLICATION_STATUSES = ['Applied', 'In Review', 'Interview Scheduled', 'Selected', 'Not Selected'];

/** The candidate can withdraw until the company has decided. */
export const canWithdraw = (status: string) => ['Applied', 'In Review', 'Interview Scheduled'].includes(status);

export const APPLICATION_BADGE: Record<string, string> = {
  'Applied': 'text-blue-700 bg-blue-50 border-blue-200',
  'In Review': 'text-amber-700 bg-amber-100 border-amber-200',
  'Interview Scheduled': 'text-emerald-700 bg-emerald-100 border-emerald-200',
  'Selected': 'text-emerald-700 bg-emerald-100 border-emerald-200',
  'Not Selected': 'text-slate-700 bg-slate-100 border-slate-200',
};

/** What each status means for the candidate. */
export const APPLICATION_NEWS: Record<string, string> = {
  'Applied': 'Your application was sent. The recruiter will review it next.',
  'In Review': 'The recruiter is reviewing your application.',
  'Interview Scheduled': 'The company wants to interview you. The recruiter will contact you with the details.',
  'Selected': 'You have been selected. The recruiter will contact you about the next steps.',
  'Not Selected': 'The company chose other candidates this time. Thank you for your interest.',
};

export interface Application {
  id: string;
  status: string;
  appliedAt: string;
  job: Job;
}

export interface Applicant {
  id: string;
  /** Null for sample people without an account. */
  accountId: string | null;
  name: string;
  email: string;
  skills: string[];
  /** Average interview rating out of 5, or null without interviews. */
  rating: number | null;
  status: string;
  appliedAt: string;
  mobile: string;
  experience: string;
  city: string;
  noticePeriod: string;
  resumeName: string | null;
  /** The candidate's note to the recruiter, or empty. */
  note: string;
}

export const dateText = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

const NOT_SAVED = 'This could not be saved. Check your connection and try again.';

function loadError(code: string, what: string) {
  const noTable = ['PGRST205', 'PGRST200', '42P01'].includes(code);
  return new Error(noTable
    ? 'Applications are not set up yet. Run supabase/applications.sql in the Supabase SQL Editor.'
    : `${what} could not be loaded. Check your connection and try again.`);
}

/** The candidate's own applications, newest first, without withdrawn ones. */
async function fetchMyApplications(accountId: string): Promise<Application[]> {
  if (!supabase) throw loadError('', 'Your applications');
  const { data, error } = await supabase
    .from('applications')
    .select('id, job_id, status, applied_at')
    .eq('account_id', accountId)
    .neq('status', 'Withdrawn')
    .order('applied_at', { ascending: false })
    .limit(200);
  if (error) throw loadError(error.code, 'Your applications');
  if (data.length === 0) return [];
  const jobs = new Map((await fetchAppliedJobs(data.map((row) => row.job_id))).map((job): [string, Job] => [job.id, job]));
  return data.flatMap((row) => {
    const job = jobs.get(row.job_id);
    return job ? [{ id: row.id, status: row.status, appliedAt: row.applied_at, job }] : [];
  });
}

/** People who applied for one job, newest first. For recruiters. */
async function fetchApplicants(jobId: string): Promise<Applicant[]> {
  if (!supabase) throw loadError('', 'The applicants');
  const db = supabase;
  const select = (columns: string) => db
    .from('applications')
    .select(columns)
    .eq('job_id', jobId)
    .neq('status', 'Withdrawn')
    .order('applied_at', { ascending: false })
    .limit(500);
  const columns = 'id, account_id, candidate_name, candidate_email, skills, interview_rating, status, applied_at';
  let { data, error }: { data: any[] | null; error: { code: string } | null } = await select(`${columns}, note`);
  // Until supabase/ai_features.sql is run there is no note column.
  if (error?.code === '42703') ({ data, error } = await select(columns));
  if (error || !data) throw loadError(error?.code ?? '', 'The applicants');
  const accounts = data.map((row) => row.account_id).filter(Boolean);
  const profiles = await supabase.from('candidate_profiles').select('id, mobile, experience, city, notice_period, resume_name').in('id', accounts);
  if (profiles.error) throw loadError(profiles.error.code, 'The applicants');
  const profileOf = new Map(profiles.data.map((p): [string, any] => [p.id, p]));
  return data.map((row: any) => ({
    id: row.id,
    accountId: row.account_id,
    name: row.candidate_name,
    email: row.candidate_email,
    skills: row.skills,
    rating: row.interview_rating === null ? null : Number(row.interview_rating),
    status: row.status,
    appliedAt: row.applied_at,
    mobile: profileOf.get(row.account_id)?.mobile ?? '',
    experience: profileOf.get(row.account_id)?.experience ?? '',
    city: profileOf.get(row.account_id)?.city ?? '',
    noticePeriod: profileOf.get(row.account_id)?.notice_period ?? '',
    resumeName: profileOf.get(row.account_id)?.resume_name ?? null,
    note: row.note ?? '',
  }));
}

/** Number of applicants for each job. */
async function fetchApplicantCounts(): Promise<{ jobId: string; count: number }[]> {
  if (!supabase) throw loadError('', 'The applicants');
  const { data, error } = await supabase
    .from('jobs')
    .select('id, applications(count)')
    .neq('applications.status', 'Withdrawn')
    .order('created_at', { ascending: false })
    .limit(500);
  if (error) throw loadError(error.code, 'The applicants');
  return data.map((row: any) => ({ jobId: row.id, count: row.applications[0]?.count ?? 0 }));
}

export const useMyApplications = (accountId: string) => useList(() => fetchMyApplications(accountId));
export const useApplicants = (jobId: string) => useList(() => fetchApplicants(jobId));
export const useApplicantCounts = () => useList(fetchApplicantCounts);

// The database checks these itself and answers with one of these words (see supabase/auth.sql).
const REFUSALS: Record<string, string> = {
  job_closed: 'This job is no longer open.',
  already_applied: 'You have already applied for this job.',
  not_candidate: 'Only candidates can apply for jobs.',
  status_changed: 'The status of this application has changed. Reload the page to see it.',
};

/** Applies for a job, or again after withdrawing. Throws an Error whose message can be shown. */
export async function applyForJob(jobId: string) {
  if (!supabase) throw new Error(NOT_SAVED);
  const { error } = await supabase.rpc('apply_for_job', { job: jobId });
  if (error) throw new Error(REFUSALS[error.message] ?? NOT_SAVED);
}

/** Saves the candidate's note with their application for this job. An empty note removes it. */
export async function setApplicationNote(jobId: string, note: string) {
  if (!supabase) throw new Error(NOT_SAVED);
  const { error } = await supabase.rpc('set_application_note', { job: jobId, message: note });
  if (!error) return;
  if (error.code === 'PGRST202') throw new Error('Notes are not set up yet. Run supabase/ai_features.sql in the Supabase SQL Editor.');
  if (error.message === 'note_too_long') throw new Error('The note is too long. Keep it under 1000 characters.');
  throw new Error(NOT_SAVED);
}

export async function withdrawApplication(application: Application) {
  if (!supabase) throw new Error(NOT_SAVED);
  const { error } = await supabase.rpc('withdraw_application', { application: application.id });
  if (error) throw new Error(REFUSALS[error.message] ?? NOT_SAVED);
}

export async function setApplicantStatus(id: string, status: string) {
  if (!supabase) throw new Error(NOT_SAVED);
  const { data, error } = await ownMessage(
    supabase.from('applications').update({ status }).eq('id', id).neq('status', 'Withdrawn').select('id')
  );
  if (error) throw new Error(NOT_SAVED);
  if (data.length === 0) throw new Error('This candidate has withdrawn. Close and open this list again.');
}
