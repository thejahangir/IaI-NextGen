// Data the AI features read from the database (see supabase/ai_features.sql).
import { supabase } from '../../lib/supabase';

const SETUP = 'This feature is not set up yet. Run supabase/ai_features.sql in the Supabase SQL Editor.';
const LOAD_FAILED = 'This could not be loaded. Check your connection and try again.';

function rpcError(error: { code?: string }) {
  return new Error(error.code === 'PGRST202' ? SETUP : LOAD_FAILED);
}

export interface RatingBalanceRow {
  skill: string;
  myCount: number;
  myAverage: number;
  othersCount: number;
  /** Null when other interviewers gave fewer than 3 scores. */
  othersAverage: number | null;
}

/** The signed-in interviewer's average score per skill, next to other interviewers. */
export async function fetchRatingBalance(): Promise<RatingBalanceRow[]> {
  if (!supabase) throw new Error(LOAD_FAILED);
  const { data, error } = await supabase.rpc('my_rating_balance');
  if (error) throw rpcError(error);
  return (data ?? []).map((r: any) => ({
    skill: r.skill,
    myCount: Number(r.my_count),
    myAverage: Number(r.my_average),
    othersCount: Number(r.others_count),
    othersAverage: r.others_average === null ? null : Number(r.others_average),
  }));
}

export type CleanupKind = 'bad_free_time' | 'client_without_company' | 'stale_interview' | 'duplicate_phone' | 'expired_job';

export interface CleanupItem {
  kind: CleanupKind;
  id: string;
  label: string;
  detail: string;
}

/** Records the SuperAdmin should check. At most 50 of each kind. */
export async function fetchCleanupReport(): Promise<CleanupItem[]> {
  if (!supabase) throw new Error(LOAD_FAILED);
  const { data, error } = await supabase.rpc('data_cleanup_report');
  if (error) throw rpcError(error);
  return (data ?? []).map((r: any) => ({ kind: r.kind, id: r.item, label: r.label ?? '', detail: r.detail ?? '' }));
}

/** Deletes a free time that cannot be read, or closes a job past its end date. */
export async function fixCleanupItem(item: CleanupItem) {
  if (!supabase) throw new Error('This could not be saved. Check your connection and try again.');
  const { error } = await supabase.rpc('fix_cleanup_item', { kind: item.kind, item: item.id });
  if (!error) return;
  if (error.message === 'already_fixed') throw new Error('This was already fixed. Reload the list.');
  if (error.code === 'PGRST202') throw new Error(SETUP);
  throw new Error('This could not be saved. Check your connection and try again.');
}

/** Counts and averages about the whole platform. No names or contact details. */
export async function fetchPlatformFacts(): Promise<Record<string, unknown>> {
  if (!supabase) throw new Error(LOAD_FAILED);
  const { data, error } = await supabase.rpc('platform_facts');
  if (error) throw rpcError(error);
  return (data ?? {}) as Record<string, unknown>;
}
