/**
 * Every save goes through `saveFetch`, so a save that fails always shows a message (see SaveNotice).
 * Pages only need to stop: `if (error) return;`.
 */
export interface SaveProblem {
  table: string;
  title: string;
  text: string;
}

const NAMES: Record<string, string> = {
  accounts: 'account',
  activity_logs: 'notification',
  applications: 'application',
  audit_history: 'history entry',
  candidates: 'candidate',
  cities: 'city',
  client_escalations: 'escalation',
  client_profiles: 'profile',
  companies: 'company',
  company_departments: 'department',
  company_designations: 'designation',
  company_domains: 'domain',
  company_panels: 'panel member',
  company_sub_users: 'sub-user',
  follow_ups: 'follow-up',
  iai_users: 'user',
  interview_processes: 'interview round',
  interviewer_availability: 'free time',
  interviewer_profiles: 'profile',
  interviewer_skill_profiles: 'skill profile',
  interviewers: 'interviewer',
  interviews: 'interview',
  job_vendors: 'vendor list',
  jobs: 'job',
  secondary_skill_topics: 'topic',
  secondary_skills: 'skill',
  skills: 'skill',
  vendor_users: 'recruiter',
  vendors: 'vendor',
};

/** These are written after the main change, so that change is already saved when they fail. */
const EXTRAS = ['activity_logs', 'audit_history'];

const NOT_ALLOWED = 'Your role is not allowed to make this change.';
const NOTHING_CHANGED = 'It may have been removed already, or your role cannot change it. Reload the page and try again.';

function reason(status: number, error: { code?: string; message?: string }, method: string): string {
  if (status === 0) return 'The server could not be reached. Check your connection and try again.';
  // PT204 is ours: the save went through but changed no rows.
  if (error.code === 'PT204') return NOTHING_CHANGED;
  // P0001 is raised by our own database rules, with a message written for people.
  if (error.code === 'P0001' && error.message) return error.message;
  if (error.code === '23505') return 'The same entry already exists. Change it and try again.';
  if (error.code === '23503') {
    return method === 'DELETE' ? 'It is still used somewhere else, so it cannot be deleted.' : 'Something it refers to no longer exists. Reload the page and try again.';
  }
  if (error.code === '23502') return 'A required detail is missing. Fill it in and try again.';
  if (error.code === '23514' || error.code?.startsWith('22')) return 'One of the details is not valid or is too long. Check them and try again.';
  if (error.code === '42501' || status === 403) return NOT_ALLOWED;
  if (status === 401) return 'You are no longer signed in. Sign in again, then repeat the change.';
  return 'Something went wrong. Try again in a moment.';
}

function title(table: string, method: string): string {
  const name = `The ${NAMES[table] ?? 'change'} was not`;
  if (table === 'activity_logs') return method === 'PATCH' ? `${name} marked as read` : `${name} sent`;
  return method === 'DELETE' ? `${name} deleted` : `${name} saved`;
}

// ---- The message on the screen ----

let current: SaveProblem | null = null;
const listeners = new Set<() => void>();

const show = (problem: SaveProblem | null) => {
  current = problem;
  listeners.forEach((listener) => listener());
};

export const saveProblem = () => current;
export const dismissSaveProblem = () => current && show(null);
export const onSaveProblem = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

/** For saves outside the tables, such as a file upload. */
export const reportSaveProblem = (heading: string, text: string) => show({ table: '', title: heading, text });

// ---- The check ----

const OWN_MESSAGE = 'x-own-message';

/** For a form that explains its own errors next to the fields, so the message is not shown twice. */
export const ownMessage = <T extends { setHeader(name: string, value: string): T }>(query: T): T => query.setHeader(OWN_MESSAGE, '1');

export const saveFetch: typeof fetch = async (input, init) => {
  const url = new URL(input instanceof Request ? input.url : String(input));
  const method = init?.method ?? 'GET';
  const table = /\/rest\/v1\/(\w+)$/.exec(url.pathname)?.[1];
  if (!table || method === 'GET' || method === 'HEAD') return fetch(input, init);

  const headers = new Headers(init?.headers);
  const quiet = headers.has(OWN_MESSAGE);
  headers.delete(OWN_MESSAGE);
  // A blocked change is not an error for the database: it just changes 0 rows. So ask for the number.
  const mustChange = method !== 'POST' && !quiet && table !== 'activity_logs' && table !== 'job_vendors';
  if (mustChange) headers.set('Prefer', [headers.get('Prefer'), 'count=exact'].filter(Boolean).join(','));

  const failed = (status: number, error: { code?: string; message?: string }) => {
    const extra = EXTRAS.includes(table);
    if (quiet || (extra && current)) return;
    show({ table, title: title(table, method), text: extra && method === 'POST' ? 'Your change itself was saved.' : reason(status, error, method) });
  };

  let response: Response;
  try {
    response = await fetch(input, { ...init, headers });
  } catch (error) {
    failed(0, {});
    throw error;
  }
  if (!response.ok) {
    failed(response.status, (await response.clone().json().catch(() => null)) ?? {});
    return response;
  }
  if (mustChange && response.headers.get('content-range')?.endsWith('/0')) {
    const error = { code: 'PT204', message: NOTHING_CHANGED, details: '', hint: '' };
    failed(409, error);
    return new Response(JSON.stringify(error), { status: 409, headers: { 'content-type': 'application/json' } });
  }
  if (current?.table === table) show(null);
  return response;
};
