import { useEffect } from 'react';
import {
  supabase,
  formatRelativeTime,
  unwrapRel,
  type ActivityActionType,
  type ActivityLogRow,
  type AuditEntityType,
  type AuditHistoryRow,
  type CandidateStatus,
  type EscalationStatus,
} from '../../lib/supabase';
import { reportSaveProblem } from '../../lib/saves';

export interface PortalNotification {
  id: string;
  title: string;
  message: string;
  time: string;
  read: boolean;
}

const NOTIF_TITLES: Record<ActivityActionType, string> = {
  company_added: 'New Company Registered',
  escalation_created: 'Interview Escalation',
  interview_completed: 'Interview Completed',
  candidate_rejected: 'Candidate Status Updated',
  self_registered: 'Candidate Self-Registered',
  interview_rated: 'Interview Rated',
  announcement: 'Announcement',
};

export async function fetchPortalNotifications(limit = 6): Promise<PortalNotification[]> {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from('activity_logs')
    .select('id, action_type, description, created_at, is_read:read_by_me')
    .order('created_at', { ascending: false })
    .limit(limit);
  if (error || !data) return [];
  return (data as (ActivityLogRow & { is_read?: boolean })[]).map((row) => ({
    id: row.id,
    title: NOTIF_TITLES[row.action_type] ?? row.action_type,
    message: row.description,
    time: formatRelativeTime(row.created_at),
    read: Boolean(row.is_read),
  }));
}

type ReadListener = (ids?: string[]) => void;
const readListeners = new Set<ReadListener>();

/** Keeps a list of notifications up to date when they are marked as read elsewhere, such as the bell and the page. */
export function useReadMarks<T extends { id: string }>(setList: (update: (list: T[]) => T[]) => void, mark: Partial<T>) {
  useEffect(() => {
    const listener: ReadListener = (ids) =>
      setList((list) => list.map((n) => (!ids || ids.includes(n.id) ? { ...n, ...mark } : n)));
    readListeners.add(listener);
    return () => void readListeners.delete(listener);
  }, []);
}

/** Only for the person signed in. Without ids, all of their notifications. */
async function markRead(ids?: string[]) {
  const { error } = (await supabase?.rpc('mark_notifications_read', ids ? { ids } : {})) ?? { error: null };
  if (error) {
    reportSaveProblem(
      ids ? 'The notification was not marked as read' : 'The notifications were not marked as read',
      'Check your connection and try again.'
    );
    return;
  }
  readListeners.forEach((listener) => listener(ids));
}

export async function markPortalNotificationRead(id: string) {
  if (id) await markRead([id]);
}

export async function markAllPortalNotificationsRead() {
  await markRead();
}

export interface ClientCompanyContext {
  companyId: string | null;
  companyName: string;
  logoUrl: string;
  interviewsAllowed: number;
  mobile: string;
  website: string;
  contactPersonName: string;
  contactPersonMobile: string;
  contactPersonEmail: string;
  address: string;
}

export async function resolveClientCompany(userId?: string): Promise<ClientCompanyContext> {
  const empty: ClientCompanyContext = {
    companyId: null,
    companyName: '',
    logoUrl: '',
    interviewsAllowed: 0,
    mobile: '',
    website: '',
    contactPersonName: '',
    contactPersonMobile: '',
    contactPersonEmail: '',
    address: '',
  };
  if (!supabase) return empty;

  let profileData: any = null;
  if (userId) {
    const { data } = await supabase
      .from('client_profiles')
      .select('company_id, company_name, mobile, website, contact_person_name, contact_person_mobile, contact_person_email, address, logo_url')
      .eq('id', userId)
      .maybeSingle();
    profileData = data;
  }

  const { data: companies } = await supabase
    .from('companies')
    .select('id, name, interviews_allowed')
    .order('created_at', { ascending: true });

  const matchedCompany =
    (profileData?.company_id && (companies || []).find((c: any) => c.id === profileData.company_id)) ||
    (profileData?.company_name &&
      (companies || []).find((c: any) => c.name?.toLowerCase() === String(profileData.company_name).toLowerCase())) ||
    (companies || [])[0] ||
    null;

  return {
    companyId: matchedCompany?.id ?? profileData?.company_id ?? null,
    companyName: profileData?.company_name || matchedCompany?.name || '',
    logoUrl: profileData?.logo_url || '',
    interviewsAllowed: Number(matchedCompany?.interviews_allowed ?? 0),
    mobile: profileData?.mobile || '',
    website: profileData?.website || '',
    contactPersonName: profileData?.contact_person_name || '',
    contactPersonMobile: profileData?.contact_person_mobile || '',
    contactPersonEmail: profileData?.contact_person_email || '',
    address: profileData?.address || '',
  };
}

export interface VendorContext {
  vendorId: string | null;
  companyId: string | null;
  vendorName: string;
  companyName: string;
  email: string;
  phone: string;
  logoUrl: string;
  website: string;
  city: string;
  address: string;
  contactPersonName: string;
  contractStart: string;
  contractEnd: string;
}

export async function resolveVendorContext(userId?: string, userEmail?: string): Promise<VendorContext> {
  const empty: VendorContext = {
    vendorId: null,
    companyId: null,
    vendorName: '',
    companyName: '',
    email: userEmail || '',
    phone: '',
    logoUrl: '',
    website: '',
    city: '',
    address: '',
    contactPersonName: '',
    contractStart: '',
    contractEnd: '',
  };
  if (!supabase) return empty;

  const { data: rows } = await supabase
    .from('vendors')
    .select('id, company_id, account_id, name, email, phone, contract_start, contract_end, logo_url, website, city, address, contact_person_name')
    .order('created_at', { ascending: true });

  const list = rows ?? [];
  const matched =
    (userId && list.find((v: any) => v.account_id === userId)) ||
    (userEmail && list.find((v: any) => v.email?.toLowerCase() === userEmail.toLowerCase())) ||
    list[0] ||
    null;

  if (!matched) return empty;
  return {
    vendorId: matched.id,
    companyId: matched.company_id ?? null,
    vendorName: matched.name || '',
    companyName: matched.name || '',
    email: matched.email || userEmail || '',
    phone: matched.phone || '',
    logoUrl: matched.logo_url || '',
    website: matched.website || '',
    city: matched.city || '',
    address: matched.address || '',
    contactPersonName: matched.contact_person_name || '',
    contractStart: matched.contract_start || '',
    contractEnd: matched.contract_end || '',
  };
}

export interface VendorRecruiterContext {
  vendorUserId: string | null;
  vendorId: string | null;
  recruiterName: string;
  email: string;
  phone: string;
  assignedJobId: string | null;
  assignedJobCode: string;
  assignedJobTitle: string;
  vendorName: string;
  logoUrl: string;
  city: string;
  website: string;
}

export async function resolveVendorRecruiterContext(
  userId?: string,
  userEmail?: string
): Promise<VendorRecruiterContext> {
  const empty: VendorRecruiterContext = {
    vendorUserId: null,
    vendorId: null,
    recruiterName: '',
    email: userEmail || '',
    phone: '',
    assignedJobId: null,
    assignedJobCode: '',
    assignedJobTitle: '',
    vendorName: '',
    logoUrl: '',
    city: '',
    website: '',
  };
  if (!supabase) return empty;

  const { data: vuRows } = await supabase
    .from('vendor_users')
    .select('id, vendor_id, account_id, full_name, email, phone, assigned_job_id')
    .order('created_at', { ascending: true });

  const list = vuRows ?? [];
  const matched =
    (userId && list.find((u: any) => u.account_id === userId)) ||
    (userEmail && list.find((u: any) => u.email?.toLowerCase() === userEmail.toLowerCase())) ||
    list[0] ||
    null;

  const vendorCtx = await resolveVendorContext(userId, userEmail);

  let vendorData: any = null;
  if (matched?.vendor_id) {
    const { data: vRow } = await supabase
      .from('vendors')
      .select('id, name, logo_url, city, website')
      .eq('id', matched.vendor_id)
      .maybeSingle();
    vendorData = vRow;
  }

  let jobData: any = null;
  if (matched?.assigned_job_id) {
    const { data: jRow } = await supabase
      .from('jobs')
      .select('id, job_code, title')
      .eq('id', matched.assigned_job_id)
      .maybeSingle();
    jobData = jRow;
  }

  if (!matched) {
    return {
      ...empty,
      vendorId: vendorCtx.vendorId,
      vendorName: vendorCtx.vendorName,
      logoUrl: vendorCtx.logoUrl,
      city: vendorCtx.city,
      website: vendorCtx.website,
    };
  }

  return {
    vendorUserId: matched.id,
    vendorId: matched.vendor_id || vendorCtx.vendorId,
    recruiterName: matched.full_name || '',
    email: matched.email || userEmail || '',
    phone: matched.phone || '',
    assignedJobId: matched.assigned_job_id || null,
    assignedJobCode: jobData?.job_code || '',
    assignedJobTitle: jobData?.title || '',
    vendorName: vendorData?.name || vendorCtx.vendorName,
    logoUrl: vendorData?.logo_url || vendorCtx.logoUrl,
    city: vendorData?.city || vendorCtx.city,
    website: vendorData?.website || vendorCtx.website,
  };
}

export interface PostingWithMetrics {
  id: string;
  jobCode: string;
  title: string;
  companyId: string;
  companyName: string;
  cityName: string;
  postedBy: string;
  postedOn: string;
  startsOn: string;
  endsOn: string;
  experience: string;
  minExp: number;
  maxExp: number;
  maxPay: number;
  workMode: string;
  jobType: string;
  designation: string;
  skills: string[];
  description: string;
  status: 'Open' | 'On-Hold' | 'Closed';
  rawStatus: string;
  metrics: {
    related: number;
    applied: number;
    shortlisted: number;
    /** Applications marked Selected or Hired. */
    selected: number;
    /** Candidates added with this job's code. */
    sent: number;
  };
}

export async function fetchPostingsWithMetrics(): Promise<PostingWithMetrics[]> {
  if (!supabase) return [];
  const [jobsRes, appsRes, candRes] = await Promise.all([
    supabase
      .from('jobs')
      .select('id, job_code, title, company_id, work_mode, job_type, skills, min_experience, max_experience, max_pay, description, starts_on, ends_on, status, posted_by, internal, created_at, companies(name), cities(name)')
      .order('created_at', { ascending: false }),
    supabase.from('applications').select('id, job_id, status').neq('status', 'Withdrawn'),
    supabase.from('candidates').select('id, job_code, skill:skills(name)'),
  ]);

  if (jobsRes.error || !jobsRes.data) return [];

  const apps = appsRes.data ?? [];
  const cands = candRes.data ?? [];

  return jobsRes.data.map((row: any) => {
    const comp = unwrapRel<{ name: string }>(row.companies);
    const city = unwrapRel<{ name: string }>(row.cities);
    const jobApps = apps.filter((a) => a.job_id === row.id);
    const applied = jobApps.length;
    const shortlisted = jobApps.filter((a) =>
      ['Interview Scheduled', 'Selected'].includes(a.status)
    ).length;
    const selected = jobApps.filter((a) => ['Selected', 'Hired'].includes(a.status)).length;
    const primarySkill = row.skills?.[0] ?? '';
    const related = cands.filter((c: any) => {
      const skl = unwrapRel<{ name: string }>(c.skill);
      return skl?.name && row.skills?.includes(skl.name);
    }).length || Math.max(applied, 1);

    const statusMapped: PostingWithMetrics['status'] =
      row.status === 'Active' ? 'Open' : row.status === 'Pending' ? 'On-Hold' : 'Closed';

    return {
      id: row.id,
      jobCode: row.job_code,
      title: row.title,
      companyId: row.company_id,
      companyName: comp?.name ?? 'Company',
      cityName: city?.name ?? 'Remote',
      postedBy: row.posted_by || 'Recruiter',
      postedOn: row.starts_on,
      startsOn: row.starts_on,
      endsOn: row.ends_on,
      experience: `${row.min_experience}-${row.max_experience} Years`,
      minExp: row.min_experience,
      maxExp: row.max_experience,
      maxPay: Number(row.max_pay ?? 0),
      workMode: row.work_mode,
      jobType: row.job_type,
      designation: row.internal?.designation || row.title,
      skills: row.skills ?? (primarySkill ? [primarySkill] : []),
      description: row.description ?? '',
      status: statusMapped,
      rawStatus: row.status,
      metrics: { related, applied, shortlisted, selected, sent: cands.filter((c: any) => c.job_code && c.job_code === row.job_code).length },
    };
  });
}

export interface CandidateProfileRecord {
  id: string;
  shortId: string;
  name: string;
  email: string;
  mobile: string;
  designation: string;
  experience: string;
  experienceYears: number;
  city: string;
  primarySkill: string;
  skillId: string;
  skills: string[];
  companyId: string;
  companyName: string;
  recruiter: string;
  iaiRecruiter: string;
  interviewDate: string;
  rating: string;
  numericRating: number;
  status: string;
  rawStatus: CandidateStatus;
  jobCode: string;
  createdDate: string;
  meetingUrl: string;
  recordingUrl: string;
  feedback: string;
  interviewerName: string;
  noticePeriod: string;
  vendorId: string;
  vendorSource: string;
  resumeUrl: string;
  resumeName: string;
}

const CANDIDATE_STATUS_LABEL: Record<CandidateStatus, string> = {
  active: 'Active',
  in_process: 'In Progress',
  hired: 'Selected',
  rejected: 'Rejected',
};

export async function fetchCandidateProfilesPool(): Promise<CandidateProfileRecord[]> {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from('candidates')
    .select(`
      id,
      full_name,
      email,
      phone,
      experience_years,
      status,
      notice_period,
      job_code,
      vendor_id,
      vendor_source,
      recruiter_name,
      designation,
      resume_url,
      resume_name,
      created_at,
      company:companies(id, name, account_manager:iai_users(full_name)),
      skill:skills(id, name),
      city:cities(name),
      interviews(id, scheduled_at, status, rating, feedback, meeting_link, recording_url, interviewer:interviewers(full_name))
    `)
    .order('created_at', { ascending: false });

  if (error || !data) return [];

  return data.map((row: any, idx: number) => {
    const comp = unwrapRel<any>(row.company);
    const mgr = unwrapRel<any>(comp?.account_manager);
    const skl = unwrapRel<any>(row.skill);
    const cty = unwrapRel<any>(row.city);
    const intvList: any[] = Array.isArray(row.interviews)
      ? row.interviews
      : row.interviews
      ? [row.interviews]
      : [];
    const latest = intvList[0];
    const intvPerson = unwrapRel<any>(latest?.interviewer);
    const rawStatus = row.status as CandidateStatus;

    return {
      id: row.id,
      shortId: `CAN-${String(row.id).slice(0, 6).toUpperCase()}`,
      name: row.full_name,
      email: row.email,
      mobile: row.phone ?? '—',
      designation: row.designation || (skl?.name ? `${skl.name} Engineer` : 'Engineer'),
      experience: `${row.experience_years ?? 0} Years`,
      experienceYears: Number(row.experience_years ?? 0),
      city: cty?.name ?? '—',
      primarySkill: skl?.name ?? 'Unassigned',
      skillId: skl?.id ?? '',
      skills: skl?.name ? [skl.name] : [],
      companyId: comp?.id ?? '',
      companyName: comp?.name ?? 'Direct',
      recruiter: row.recruiter_name || mgr?.full_name || 'Unassigned',
      iaiRecruiter: mgr?.full_name || row.recruiter_name || 'Unassigned',
      interviewDate: latest?.scheduled_at ? latest.scheduled_at.slice(0, 10) : 'Pending',
      rating: latest?.rating !== null && latest?.rating !== undefined ? String(latest.rating) : 'Pending',
      numericRating: Number(latest?.rating ?? 0),
      status: CANDIDATE_STATUS_LABEL[rawStatus] ?? rawStatus,
      rawStatus,
      jobCode: row.job_code || `JC-${1001 + (idx % 8)}`,
      createdDate: row.created_at ? row.created_at.slice(0, 10) : '',
      meetingUrl: latest?.meeting_link ?? '',
      recordingUrl: latest?.recording_url ?? '',
      feedback: latest?.feedback ?? '',
      interviewerName: intvPerson?.full_name ?? 'Unassigned',
      noticePeriod: row.notice_period || 'Not specified',
      vendorId: row.vendor_id || '',
      vendorSource: row.vendor_source || 'Direct Source',
      resumeUrl: row.resume_url || '',
      resumeName: row.resume_name || '',
    };
  });
}

/** False when it was not saved. SaveNotice then shows why. */
export async function updateCandidateStatusInDb(candidateId: string, labelStatus: string): Promise<boolean> {
  if (!supabase) return false;
  const map: Record<string, CandidateStatus> = {
    Active: 'active',
    Applied: 'active',
    'Pending Review': 'active',
    'In Progress': 'in_process',
    Shortlisted: 'in_process',
    Confirmed: 'in_process',
    'Interview Scheduled': 'in_process',
    'Interviewer Rescheduled': 'in_process',
    'Candidate Rescheduled': 'in_process',
    'No Response': 'in_process',
    Selected: 'hired',
    Offered: 'hired',
    Hired: 'hired',
    Rejected: 'rejected',
    'JD Mismatch': 'rejected',
    'Client Rejected': 'rejected',
    'Candidate Rejected': 'rejected',
  };
  const nextStatus = map[labelStatus] ?? 'in_process';
  const { error } = await supabase.from('candidates').update({ status: nextStatus }).eq('id', candidateId);
  return !error;
}

/** Stores a resume file. Gives its path, or null when it was not stored. SaveNotice then shows why. */
export async function storeResume(path: string, file: File): Promise<string | null> {
  const { error } = (await supabase?.storage.from('resumes').upload(path, file)) ?? { error: true };
  if (!error) return path;
  reportSaveProblem('The resume was not uploaded', 'Nothing was saved. Check the file and your connection, then try again, or continue without the file.');
  return null;
}

/**
 * Tells a candidate that someone looked at their profile (see supabase/profile_views.sql).
 * The recruiter did not ask for this, so a failure is not shown to them.
 */
export function recordProfileView(of: { candidate: string } | { application: string }) {
  void supabase?.rpc('record_profile_view', of).then(({ error }) => error && console.warn('Profile view not recorded:', error.message));
}

/** Opens a resume that an agency or recruiter uploaded. The link works for five minutes. */
export async function openStoredResume(stored: string) {
  // Older rows hold a full address instead of the path.
  const path = decodeURIComponent(stored.split('/resumes/').pop() ?? stored);
  const { data } = (await supabase?.storage.from('resumes').createSignedUrl(path, 300)) ?? { data: null };
  if (!data?.signedUrl) throw new Error('This resume could not be opened.');
  window.open(data.signedUrl, '_blank', 'noopener,noreferrer');
}

export interface EscalationRecord {
  id: string;
  shortId: string;
  jobId: string | null;
  jobCode: string;
  company: string;
  companyId: string;
  followedUpDate: string;
  followUpDate: string;
  status: 'Open' | 'In Progress' | 'Resolved';
  rawStatus: EscalationStatus;
  severity: string;
  title: string;
  comments: string;
  /** The complaint text without the title. */
  description: string;
  interviewId: string;
  escalatedBy: string;
  escalatedDate: string;
  /** When it was raised, as a full time. */
  escalatedAt: string;
}

const ESC_LABEL: Record<EscalationStatus, EscalationRecord['status']> = {
  open: 'Open',
  in_progress: 'In Progress',
  resolved: 'Resolved',
};

export async function fetchEscalationsList(): Promise<EscalationRecord[]> {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from('client_escalations')
    .select('id, job_id, job_code, interview_id, title, description, severity, status, follow_up_date, created_at, company:companies(id, name), assignee:iai_users(full_name)')
    .order('created_at', { ascending: false });

  if (error || !data) return [];

  return data.map((row: any, idx: number) => {
    const comp = unwrapRel<any>(row.company);
    const assignee = unwrapRel<any>(row.assignee);
    const rawStatus = row.status as EscalationStatus;
    const fuDate = row.follow_up_date ?? (row.created_at ? row.created_at.slice(0, 10) : '');
    return {
      id: row.id,
      shortId: `ESC-${String(idx + 1).padStart(3, '0')}`,
      jobId: row.job_id ?? null,
      jobCode: row.job_code || (row.severity || 'medium').toUpperCase(),
      company: comp?.name ?? 'Company',
      companyId: comp?.id ?? '',
      followedUpDate: fuDate,
      followUpDate: fuDate,
      status: ESC_LABEL[rawStatus] ?? 'Open',
      rawStatus,
      severity: row.severity,
      title: row.title,
      comments: row.description ? `${row.title} — ${row.description}` : row.title,
      description: row.description ?? '',
      interviewId: row.interview_id ?? '',
      escalatedBy: assignee?.full_name ?? 'Account Manager',
      escalatedDate: row.created_at ? row.created_at.slice(0, 10) : '',
      escalatedAt: row.created_at ?? '',
    };
  });
}

export async function updateEscalationInDb(
  id: string,
  statusLabel: string,
  followUpDate?: string,
  comments?: string
): Promise<boolean> {
  if (!supabase) return false;
  const statusMap: Record<string, EscalationStatus> = {
    Open: 'open',
    High: 'open',
    Medium: 'in_progress',
    'In Progress': 'in_progress',
    Resolved: 'resolved',
  };
  const { error } = await supabase
    .from('client_escalations')
    .update({
      status: statusMap[statusLabel] ?? 'in_progress',
      ...(followUpDate ? { follow_up_date: followUpDate } : {}),
      ...(comments ? { description: comments } : {}),
    })
    .eq('id', id);
  return !error;
}

/** Shares a job with exactly these agencies. Adds first, so a failure never leaves the job without any. */
export async function shareJob(jobId: string, vendorIds: string[]): Promise<boolean> {
  if (!supabase) return false;
  if (vendorIds.length > 0) {
    const { error } = await supabase
      .from('job_vendors')
      .upsert(vendorIds.map((id) => ({ job_id: jobId, vendor_id: id })), { onConflict: 'job_id,vendor_id', ignoreDuplicates: true });
    if (error) return false;
  }
  const others = supabase.from('job_vendors').delete().eq('job_id', jobId);
  const { error } = await (vendorIds.length > 0 ? others.not('vendor_id', 'in', `(${vendorIds.join(',')})`) : others);
  return !error;
}

export async function fetchLookupOptions() {
  if (!supabase) return { companies: [], skills: [], cities: [], iaiUsers: [], vendors: [], jobs: [] };
  const [compRes, skillRes, cityRes, userRes, vendorRes, jobRes] = await Promise.all([
    supabase.from('companies').select('id, name, status, interviews_allowed, email, industry').order('name'),
    supabase.from('skills').select('id, name, category').order('name'),
    supabase.from('cities').select('id, name, state, country').order('name'),
    supabase.from('iai_users').select('id, full_name, role, email').order('full_name'),
    supabase.from('vendors').select('id, company_id, name, email, phone').order('name'),
    supabase.from('jobs').select('id, job_code, title, company_id').order('job_code'),
  ]);
  return {
    companies: compRes.data ?? [],
    skills: skillRes.data ?? [],
    cities: cityRes.data ?? [],
    iaiUsers: userRes.data ?? [],
    vendors: vendorRes.data ?? [],
    jobs: jobRes.data ?? [],
  };
}

export async function fetchAuditHistory(entityType: AuditEntityType, entityId: string): Promise<AuditHistoryRow[]> {
  if (!supabase || !entityId) return [];
  const { data, error } = await supabase
    .from('audit_history')
    .select('id, entity_type, entity_id, status_label, follow_up_date, notes, actor_name, created_at')
    .eq('entity_type', entityType)
    .eq('entity_id', entityId)
    .order('created_at', { ascending: false });
  if (error || !data) return [];
  return data as AuditHistoryRow[];
}

export async function appendAuditHistory(entry: {
  entityType: AuditEntityType;
  entityId: string;
  statusLabel: string;
  followUpDate?: string | null;
  notes: string;
  actorName?: string;
}) {
  if (!supabase || !entry.entityId) return;
  await supabase.from('audit_history').insert({
    entity_type: entry.entityType,
    entity_id: entry.entityId,
    status_label: entry.statusLabel,
    follow_up_date: entry.followUpDate || null,
    notes: entry.notes,
    actor_name: entry.actorName || 'SuperAdmin',
  });
}
