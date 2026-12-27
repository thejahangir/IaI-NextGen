import { supabase } from '../../lib/supabase';
import { useList } from './jobs';

// Proof of Skill links, the Second Chance Pool and invites from it (see supabase/unique_features.sql).

const NOT_SET_UP = 'This is not set up yet. Run supabase/unique_features.sql in the Supabase SQL Editor.';
const missing = (code?: string) => ['PGRST202', 'PGRST205', '42P01', '42883'].includes(code ?? '');

export interface CheckedSkill {
  skill: string;
  score: number;
}

/** What a shared Proof of Skill link shows. */
export interface SkillProof {
  name: string;
  designation: string;
  experience: string;
  rating: number | null;
  interviews: number;
  interviewers: number;
  skills: (CheckedSkill & { at: string })[];
}

/** The page address of a Proof of Skill link. */
export const proofUrl = (token: string) => `${window.location.origin}/proof/${token}`;

/** Null when the link is wrong or was turned off. */
export async function fetchSkillProof(token: string): Promise<SkillProof | null> {
  if (!supabase) throw new Error('This link could not be opened. Please try again later.');
  const { data, error } = await supabase.rpc('skill_proof', { proof_token: token });
  if (error) throw new Error(missing(error.code) ? NOT_SET_UP : 'This link could not be opened. Check your connection and try again.');
  if (!data) return null;
  return {
    name: data.name || 'Candidate',
    designation: data.designation ?? '',
    experience: data.experience ?? '',
    rating: data.rating === null ? null : Number(data.rating),
    interviews: Number(data.interviews ?? 0),
    interviewers: Number(data.interviewers ?? 0),
    skills: (data.skills ?? []).map((s: any) => ({ skill: s.skill, score: Number(s.score), at: s.at })),
  };
}

/** The candidate's own link: its token, or null when there is none. */
export const useMyProofLink = () => useList(async (): Promise<string[]> => {
  if (!supabase) throw new Error('Your link could not be loaded.');
  const { data, error } = await supabase.from('skill_proofs').select('token');
  if (error) throw new Error(missing(error.code) ? NOT_SET_UP : 'Your link could not be loaded. Check your connection and try again.');
  return (data ?? []).map((row: any) => row.token);
});

/** Makes a new link. An old one stops working. */
export async function newProofLink(accountId: string) {
  if (!supabase) throw new Error('Your link could not be made.');
  await supabase.from('skill_proofs').delete().eq('account_id', accountId);
  const { error } = await supabase.from('skill_proofs').insert({ account_id: accountId });
  if (error) throw new Error(missing(error.code) ? NOT_SET_UP : 'Your link could not be made. Check your connection and try again.');
}

export async function turnOffProofLink(accountId: string) {
  if (!supabase) throw new Error('Your link could not be turned off.');
  const { error } = await supabase.from('skill_proofs').delete().eq('account_id', accountId);
  if (error) throw new Error('Your link could not be turned off. Check your connection and try again.');
}

// ---- Second Chance Pool ----

/** One entry when the candidate is in the pool. */
export const useMyPoolPlace = () => useList(async (): Promise<string[]> => {
  if (!supabase) throw new Error('Could not load your choice.');
  const { data, error } = await supabase.from('talent_pool').select('joined_at');
  if (error) throw new Error(missing(error.code) ? NOT_SET_UP : 'Could not load your choice. Check your connection and try again.');
  return (data ?? []).map((row: any) => row.joined_at);
});

export async function setInPool(accountId: string, join: boolean) {
  if (!supabase) throw new Error('Your choice could not be saved.');
  const { error } = join
    ? await supabase.from('talent_pool').upsert({ account_id: accountId }, { onConflict: 'account_id', ignoreDuplicates: true })
    : await supabase.from('talent_pool').delete().eq('account_id', accountId);
  if (error) throw new Error(missing(error.code) ? NOT_SET_UP : 'Your choice could not be saved. Check your connection and try again.');
}

export interface PoolInvite {
  id: string;
  jobCode: string;
  title: string;
  company: string;
  invitedAt: string;
}

/** Jobs employers invited this candidate to apply for. */
export const useMyPoolInvites = () => useList(async (): Promise<PoolInvite[]> => {
  if (!supabase) return [];
  const { data, error } = await supabase.rpc('my_pool_invites');
  // Before the SQL file runs there are simply no invites.
  if (error) {
    if (missing(error.code)) return [];
    throw new Error('Your invites could not be loaded. Check your connection and try again.');
  }
  return (data ?? []).map((row: any) => ({ id: row.id, jobCode: row.job_code, title: row.title, company: row.company, invitedAt: row.invited_at }));
});

export async function dismissPoolInvite(id: string) {
  if (!supabase) throw new Error('The invite could not be removed.');
  const { error } = await supabase.from('pool_invites').delete().eq('id', id);
  if (error) throw new Error('The invite could not be removed. Check your connection and try again.');
}

/** A candidate in the pool, as employers see them: no name and no contact details. */
export interface PoolCandidate {
  poolId: string;
  designation: string;
  experience: string;
  primarySkill: string;
  rating: number;
  interviews: number;
  skills: CheckedSkill[];
  joinedAt: string;
}

export async function fetchSecondChancePool(): Promise<PoolCandidate[]> {
  if (!supabase) throw new Error('The pool could not be loaded.');
  const { data, error } = await supabase.rpc('second_chance_pool');
  if (error) throw new Error(missing(error.code) ? NOT_SET_UP : 'The pool could not be loaded. Check your connection and try again.');
  return (data ?? []).map((row: any) => ({
    poolId: row.pool_id,
    designation: row.designation || 'Candidate',
    experience: row.experience ?? '',
    primarySkill: row.primary_skill ?? '',
    rating: Number(row.rating),
    interviews: Number(row.interviews),
    skills: (row.skills ?? []).map((s: any) => ({ skill: s.skill, score: Number(s.score) })),
    joinedAt: row.joined_at,
  }));
}

/** The pool ids already invited to each job. */
export async function fetchSentInvites(): Promise<{ poolId: string; jobId: string }[]> {
  if (!supabase) return [];
  const { data, error } = await supabase.from('pool_invites').select('candidate_account_id, job_id');
  if (error) return [];
  return (data ?? []).map((row: any) => ({ poolId: row.candidate_account_id, jobId: row.job_id }));
}

export async function inviteFromPool(poolId: string, jobId: string) {
  if (!supabase) throw new Error('The invite could not be sent.');
  const { error } = await supabase.from('pool_invites').insert({ candidate_account_id: poolId, job_id: jobId });
  // Sent before: nothing more to do.
  if (error && error.code !== '23505') throw new Error('The invite could not be sent. Check your connection and try again.');
}
