import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { saveFetch } from './saves';

export type IaiUserRole = 'super_admin' | 'coordinator' | 'account_manager';
export type SkillCategory = 'Frontend' | 'Backend' | 'Full Stack' | 'DevOps' | 'Data/AI' | 'QA' | 'Mobile';
export type CompanyStatus = 'active' | 'onboarding' | 'inactive';
export type RegistrationSource = 'self_registered' | 'admin_added' | 'referral';
export type CandidateStatus = 'active' | 'rejected' | 'hired' | 'in_process';
export type InterviewStatus = 'scheduled' | 'completed' | 'cancelled' | 'no_show';
export type EscalationSeverity = 'low' | 'medium' | 'high' | 'critical';
export type EscalationStatus = 'open' | 'in_progress' | 'resolved';
export type FollowUpEntityType = 'candidate' | 'company' | 'escalation';
export type FollowUpStatus = 'pending' | 'completed';
export type ActivityActionType =
  | 'company_added'
  | 'escalation_created'
  | 'interview_completed'
  | 'candidate_rejected'
  | 'self_registered'
  | 'interview_rated'
  | 'announcement';

export interface IaiUserRow {
  id: string;
  full_name: string;
  email: string;
  phone: string | null;
  role: IaiUserRole;
  is_active: boolean;
  city?: string | null;
  department?: string | null;
  created_at: string;
}

export interface CountryRow {
  id: string;
  name: string;
  code: string;
  flag_url: string;
  created_at: string;
}

export interface CityRow {
  id: string;
  name: string;
  state: string;
  country: string;
  description: string | null;
  created_at: string;
}

export interface SkillRow {
  id: string;
  name: string;
  category: SkillCategory;
  description: string | null;
  created_at: string;
}

export interface SecondarySkillTopicRow {
  id: string;
  secondary_skill_id: string;
  name: string;
  description: string;
  created_at: string;
}

export interface SecondarySkillRow {
  id: string;
  primary_skill_id: string;
  name: string;
  description: string;
  created_at: string;
}

export interface CompanyRow {
  id: string;
  name: string;
  industry: string;
  email: string | null;
  interviews_allowed: number;
  city_id: string | null;
  account_manager_id: string | null;
  status: CompanyStatus;
  contract_start?: string | null;
  contract_end?: string | null;
  created_at: string;
}

export interface CandidateRow {
  id: string;
  full_name: string;
  email: string;
  phone: string | null;
  primary_skill_id: string | null;
  city_id: string | null;
  experience_years: number;
  registration_source: RegistrationSource;
  status: CandidateStatus;
  company_id: string | null;
  is_verified: boolean;
  notice_period?: string | null;
  job_code?: string | null;
  vendor_source?: string | null;
  recruiter_name?: string | null;
  payment_bypassed?: boolean;
  bypass_reason?: string | null;
  bypassed_at?: string | null;
  created_at: string;
}

export interface InterviewerRow {
  id: string;
  full_name: string;
  email: string;
  primary_skill_id: string | null;
  city_id: string | null;
  company_name: string | null;
  experience_years: number;
  rating_avg: number;
  total_interviews: number;
  is_available: boolean;
  is_verified: boolean;
  created_at: string;
}

export interface InterviewRow {
  id: string;
  candidate_id: string;
  interviewer_id: string | null;
  company_id: string | null;
  skill_id: string | null;
  scheduled_at: string;
  status: InterviewStatus;
  rating: number | null;
  feedback: string | null;
  meeting_link: string | null;
  rated_at: string | null;
  edit_locked?: boolean;
  is_genuine?: boolean;
  recommend_next_round?: boolean;
  follow_up_date?: string | null;
  recording_url?: string | null;
  created_at: string;
}

export interface ClientEscalationRow {
  id: string;
  company_id: string;
  interview_id: string | null;
  job_id?: string | null;
  job_code?: string | null;
  title: string;
  description: string | null;
  severity: EscalationSeverity;
  status: EscalationStatus;
  assigned_to: string | null;
  follow_up_date: string | null;
  created_at: string;
}

export type AuditEntityType = 'escalation' | 'interview' | 'follow_up' | 'candidate' | 'job';

export interface AuditHistoryRow {
  id: string;
  entity_type: AuditEntityType;
  entity_id: string;
  status_label: string;
  follow_up_date: string | null;
  notes: string;
  actor_name: string;
  created_at: string;
}

export interface FollowUpRow {
  id: string;
  entity_type: FollowUpEntityType;
  entity_id: string;
  title: string;
  notes: string | null;
  due_date: string;
  status: FollowUpStatus;
  assigned_to: string | null;
  created_at: string;
}

export interface ActivityLogRow {
  id: string;
  action_type: ActivityActionType;
  description: string;
  entity_id: string | null;
  is_read?: boolean;
  created_at: string;
}

const metaEnv = (import.meta as unknown as { env?: Record<string, string | undefined> }).env ?? {};
const rawUrl = metaEnv.VITE_SUPABASE_URL?.trim() ?? '';
const rawAnonKey = metaEnv.VITE_SUPABASE_ANON_KEY?.trim() ?? '';

const hasValidUrl = /^https?:\/\/.+/.test(rawUrl) && !rawUrl.includes('your-project-id');
const hasValidKey = rawAnonKey.length > 0 && !rawAnonKey.includes('your-supabase-anon-key');

export const isSupabaseConfigured = hasValidUrl && hasValidKey;

/**
 * Where the sign-in is kept. It lives in sessionStorage, which the browser clears when it closes, so closing the
 * browser signs the person out. Open tabs share it over a BroadcastChannel: a new tab asks the others, and every
 * change (sign in, token refresh, sign out) is copied to them, so all open tabs stay signed in and in step.
 */
function tabSessionStorage() {
  const store = window.sessionStorage;
  const channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('iai-sign-in') : null;
  const asked = new Set<string>();
  channel?.addEventListener('message', ({ data }) => {
    if (!data || typeof data.key !== 'string') return;
    if (data.type === 'ask') {
      const value = store.getItem(data.key);
      if (value !== null) channel.postMessage({ type: 'answer', id: data.id, key: data.key, value });
    } else if (data.type === 'set') store.setItem(data.key, data.value);
    else if (data.type === 'remove') {
      const wasSignedIn = store.getItem(data.key) !== null;
      store.removeItem(data.key);
      // Signed out in another tab: reload so this tab signs out too, instead of waiting for its next load.
      if (wasSignedIn && /-auth-token$/.test(data.key)) window.location.reload();
    }
  });
  return {
    getItem(key: string): Promise<string | null> | string | null {
      const value = store.getItem(key);
      // Ask the other open tabs once; with none open (or none signed in) the answer is "not signed in".
      if (value !== null || !channel || asked.has(key)) return value;
      asked.add(key);
      return new Promise((resolve) => {
        const id = Math.random().toString(36).slice(2);
        const done = (found: string | null) => {
          clearTimeout(timer);
          channel.removeEventListener('message', onAnswer);
          resolve(found);
        };
        const onAnswer = ({ data }: MessageEvent) => {
          if (data?.type === 'answer' && data.id === id) {
            store.setItem(key, data.value);
            done(data.value);
          }
        };
        const timer = setTimeout(() => done(null), 250);
        channel.addEventListener('message', onAnswer);
        channel.postMessage({ type: 'ask', id, key });
      });
    },
    setItem(key: string, value: string) {
      store.setItem(key, value);
      channel?.postMessage({ type: 'set', key, value });
    },
    removeItem(key: string) {
      store.removeItem(key);
      channel?.postMessage({ type: 'remove', key });
    },
  };
}

const inBrowser = typeof window !== 'undefined' && typeof window.sessionStorage !== 'undefined';

// Sign-ins from before this change were kept in localStorage, which outlives the browser. Remove them.
if (inBrowser) {
  try {
    Object.keys(window.localStorage)
      .filter((k) => /^sb-.+-auth-token/.test(k))
      .forEach((k) => window.localStorage.removeItem(k));
  } catch {
    /* storage blocked: nothing to remove */
  }
}

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(rawUrl, rawAnonKey, {
      global: { fetch: saveFetch },
      auth: inBrowser ? { storage: tabSessionStorage(), persistSession: true, autoRefreshToken: true } : undefined,
    })
  : null;

/** Formats an ISO timestamp as a human-readable relative string (e.g. "10 minutes ago"). */
export function formatRelativeTime(isoDate: string): string {
  const diffMs = Date.now() - new Date(isoDate).getTime();
  const diffMins = Math.max(0, Math.floor(diffMs / 60000));
  if (diffMins < 1) return 'Just now';
  if (diffMins === 1) return '1 minute ago';
  if (diffMins < 60) return `${diffMins} minutes ago`;
  const diffHours = Math.floor(diffMins / 60);
  if (diffHours === 1) return '1 hour ago';
  if (diffHours < 24) return `${diffHours} hours ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return '1 day ago';
  return `${diffDays} days ago`;
}

/** Returns local YYYY-MM-DD for a Date object. */
export function toLocalDateString(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/** Safely unwraps a Supabase foreign-key relation that may be typed as object or array. */
export function unwrapRel<T>(value: T | T[] | null | undefined): T | null {
  if (!value) return null;
  return Array.isArray(value) ? (value[0] ?? null) : value;
}
