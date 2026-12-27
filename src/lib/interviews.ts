import { supabase } from '../../lib/supabase';
import type { SkillScore } from '../components/SkillScores';
import { useList } from './jobs';
import { skillKey } from './skills';

// Candidates and interviewers read interviews through views that return only their own rows,
// and change them only through functions that check every rule again (see supabase/interviews.sql).

export interface Interview {
  id: string;
  at: Date;
  /** A time the candidate asked for. The old time counts until the interviewer accepts. */
  newTime: Date | null;
  status: 'scheduled' | 'completed' | 'cancelled' | 'no_show';
  skills: string[];
  /** The average of the scores. */
  rating: number | null;
  scores: { skill: string; score: number }[];
  didWell: string;
  workOn: string;
  meetingLink: string;
}

export interface MyInterview extends Interview {
  /** Empty until an interviewer picks the interview up. */
  interviewer: string;
  /** The last message from an interviewer, or empty. */
  note: string;
  noteAt: Date | null;
}

export interface AssignedInterview extends Interview {
  candidateName: string;
  experience: string;
  /** From the candidate's profile, to get ready. Empty when not filled in. */
  designation: string;
  primarySkill: string;
  profileSkills: string[];
  education: string;
  /** When the feedback was first saved. */
  ratedAt: Date | null;
}

/** A booked interview without an interviewer. */
export interface InterviewRequest {
  id: string;
  at: Date;
  skills: string[];
  experience: string;
}

// ---- Times ----

export const INTERVIEW_MINUTES = 60;

/** A date in India as YYYY-MM-DD. */
const dateInIndia = (d: Date) => d.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
export const firstDay = () => dateInIndia(new Date(Date.now() + 86_400_000));

export const timeText = (d: Date) => d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true });
export const endOf = (at: Date) => new Date(at.getTime() + INTERVIEW_MINUTES * 60_000);
/** Booked, and not over yet. */
export const isUpcoming = (i: Interview) => i.status === 'scheduled' && endOf(i.at).getTime() > Date.now();

// ---- Loading ----

// Rows come back untyped, because the project has no generated database types.
const toInterview = (row: any): Interview => ({
  id: row.id,
  at: new Date(row.scheduled_at),
  newTime: row.requested_at ? new Date(row.requested_at) : null,
  status: row.status,
  skills: row.skills,
  rating: row.rating === null ? null : Number(row.rating),
  scores: row.scores,
  didWell: row.did_well ?? '',
  workOn: row.work_on ?? '',
  meetingLink: row.meeting_link ?? '',
});

async function fetchView(view: string): Promise<any[]> {
  const failed = 'Interviews could not be loaded. Check your connection and try again.';
  if (!supabase) throw new Error(failed);
  const { data, error } = await supabase.from(view).select('*').order('scheduled_at', { ascending: false }).limit(500);
  if (error) {
    throw new Error(['PGRST205', '42P01'].includes(error.code)
      ? 'Interviews are not set up yet. Run supabase/interviews.sql in the Supabase SQL Editor.'
      : failed);
  }
  return data;
}

/** The candidate's interviews, newest first. */
export const useMyInterviews = () => useList(async (): Promise<MyInterview[]> =>
  (await fetchView('candidate_interviews')).map((row) => ({
    ...toInterview(row), interviewer: row.interviewer_name ?? '',
    note: row.candidate_note ?? '', noteAt: row.candidate_note_at ? new Date(row.candidate_note_at) : null,
  })));

/** The interviews this interviewer picked up, newest first. */
export const useAssignedInterviews = () => useList(async (): Promise<AssignedInterview[]> =>
  (await fetchView('interviewer_interviews')).map((row) => ({
    ...toInterview(row), candidateName: row.candidate_name, experience: row.experience ?? '',
    designation: row.designation ?? '', primarySkill: row.primary_skill ?? '', profileSkills: Array.isArray(row.profile_skills) ? row.profile_skills : [],
    education: row.education ?? '', ratedAt: row.rated_at ? new Date(row.rated_at) : null,
  })));

/** Interviews that wait for an interviewer, soonest first. */
export const useInterviewRequests = () => useList(async (): Promise<InterviewRequest[]> =>
  (await fetchView('interview_requests')).reverse().map((row) => ({ id: row.id, at: new Date(row.scheduled_at), skills: row.skills, experience: row.experience ?? '' })));

/** A time when an interviewer is free. */
export interface OpenTime {
  /** The moment as text, to compare and to save. */
  value: string;
  /** The date in India, as YYYY-MM-DD. */
  date: string;
  label: string;
}

/** The times this candidate can book, soonest first. With the id of an interview: the times it can move to. */
export const useOpenTimes = (interview?: string) => useList(async (): Promise<OpenTime[]> => {
  const failed = 'The free times could not be loaded. Check your connection and try again.';
  if (!supabase) throw new Error(failed);
  const { data, error } = await supabase.rpc('open_interview_times', interview ? { interview } : {});
  if (error) {
    throw new Error(error.code === 'PGRST202'
      ? 'Free times are not set up yet. Run supabase/interviews.sql again in the Supabase SQL Editor.'
      : failed);
  }
  const inIndia = (d: Date) => d.toLocaleTimeString('en-US', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit' });
  return data.map((row: { starts_at: string }) => {
    const at = new Date(row.starts_at);
    return { value: at.toISOString(), date: dateInIndia(at), label: `${inIndia(at)} - ${inIndia(endOf(at))}` };
  });
});

/**
 * Times from 30 minutes to 4 hours from now, with an interviewer who takes the interview at once.
 * Empty, without an error, until supabase/unique_features.sql runs.
 */
export const useFastTimes = () => useList(async (): Promise<OpenTime[]> => {
  if (!supabase) return [];
  const { data, error } = await supabase.rpc('fast_interview_times');
  if (error) return [];
  const inIndia = (d: Date) => d.toLocaleTimeString('en-US', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit' });
  return data.map((row: { starts_at: string }) => {
    const at = new Date(row.starts_at);
    return { value: at.toISOString(), date: dateInIndia(at), label: `${inIndia(at)} - ${inIndia(endOf(at))}` };
  });
});

/** A date such as "2026-12-28" as "Mon, 28 Dec 2026". */
export const dayLabel = (date: string) =>
  new Date(`${date}T00:00:00+05:30`).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' });

/** The skills a candidate can book. */
export const useInterviewSkills = () => useList(async (): Promise<string[]> => {
  const { data, error } = supabase ? await supabase.from('skills').select('name').order('name') : { data: null, error: true };
  if (error || !data) throw new Error('The skills could not be loaded. Check your connection and try again.');
  return data.map((row) => row.name);
});

// ---- Changing ----

// The database answers with one of these words when it refuses.
const REFUSALS: Record<string, string> = {
  not_candidate: 'Only candidates can book interviews.',
  not_interviewer: 'Only interviewers can do this.',
  bad_time: 'This time is no longer free. Choose another time.',
  bad_skills: 'Choose 1 to 6 different skills from the list.',
  too_many: 'You already have 5 interviews booked. Cancel one to book another.',
  time_taken: 'You already have an interview at this time. Choose another time.',
  bad_link: 'Enter a full meeting link that starts with https://',
  taken: 'Another interviewer has already picked up this interview, or its time has changed.',
  busy: 'You already have an interview at this time.',
  bad_scores: 'Score every skill from 1 to 5.',
  bad_feedback: 'Fill in both parts of the feedback, with at most 2,000 characters each.',
  changed: 'This interview has changed. Reload the page to see it.',
};

/** Calls a database function. Throws an Error whose message can be shown. */
async function change(action: string, values: Record<string, unknown>) {
  const failed = 'Your change could not be saved. Check your connection and try again.';
  if (!supabase) throw new Error(failed);
  const { error } = await supabase.rpc(action, values);
  if (error) throw new Error(REFUSALS[error.message] ?? failed);
}

export const bookInterview = (at: string, skills: string[]) => change('book_interview', { at, wanted_skills: skills });
/** Books a time within 4 hours and gives it to a free interviewer at once. */
export const bookFastInterview = (at: string, skills: string[]) => change('book_fast_interview', { at, wanted_skills: skills });
export const requestNewTime = (interview: string, at: string) => change('request_new_time', { interview, at });
export const cancelInterview = (interview: string) => change('cancel_interview', { interview });

export const pickUpInterview = (interview: string, link: string) => change('pick_up_interview', { interview, link: link.trim() });
export const setMeetingLink = (interview: string, link: string) => change('set_meeting_link', { interview, link: link.trim() });
/** A message for the candidate is sent only when there is one, so older databases still work without it. */
const withNote = (values: Record<string, unknown>, note: string) => (note.trim() ? { ...values, note: note.trim().slice(0, 600) } : values);
export const giveBackInterview = (interview: string, note = '') => change('give_back_interview', withNote({ interview }, note));
export const answerNewTime = (interview: string, accept: boolean, note = '') => change('answer_new_time', withNote({ interview, accept }, note));
export const markNoShow = (interview: string) => change('mark_no_show', { interview });
export const saveFeedback = (interview: string, scores: Record<string, number>, didWell: string, workOn: string) =>
  change('save_interview_feedback', { interview, new_scores: scores, went_well: didWell, improve: workOn });

// ---- Reading the results ----

export interface SkillFeedback extends SkillScore {
  from: string;
  didWell: string;
  workOn: string;
}

/** The latest score for each skill with its feedback, the primary skill first. */
export function skillFeedback(interviews: MyInterview[], primarySkill: string): SkillFeedback[] {
  const latest = new Map<string, SkillFeedback>();
  for (const i of [...interviews].sort((a, b) => b.at.getTime() - a.at.getTime())) {
    if (i.rating === null) continue;
    // An interview about one skill uses the rating, so a correction by the SuperAdmin shows here too.
    const scores = i.skills.length === 1 ? [{ skill: i.skills[0], score: i.rating }] : i.scores;
    for (const { skill, score } of scores) {
      const key = skillKey(skill);
      if (latest.has(key)) continue;
      latest.set(key, { name: skill, score, primary: key === skillKey(primarySkill), from: i.interviewer || 'your interviewer', didWell: i.didWell, workOn: i.workOn });
    }
  }
  return [...latest.values()].sort((a, b) => Number(b.primary) - Number(a.primary));
}

/** The overall rating after each rated interview, oldest first. The last one is the current rating, as recruiters see it. */
export function ratingHistory(interviews: Interview[]): number[] {
  const ratings = interviews.filter((i) => i.rating !== null).sort((a, b) => a.at.getTime() - b.at.getTime()).map((i) => i.rating as number);
  let sum = 0;
  return ratings.map((rating, i) => Math.round(((sum += rating) / (i + 1)) * 10) / 10);
}
