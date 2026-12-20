import { useState } from 'react';
import { Download, Star, Users } from 'lucide-react';
import { APPLICATION_STATUSES, dateText, setApplicantStatus, useApplicants, type Applicant } from '../lib/applications';
import type { PostedJob } from '../lib/jobs';
import { recordProfileView } from '../lib/portalData';
import { downloadResume } from '../lib/profile';
import { skillKey } from '../lib/skills';
import { field, PanelError, PanelLoading, secondaryButton } from './panelParts';
import SidePanel from './SidePanel';

interface ApplicantsPanelProps {
  job: PostedJob;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The job's id and opening, so each opening loads the list again. */
  key?: string;
}

/** Everyone who applied for a job, best skill match first. */
export default function ApplicantsPanel({ job, open, onOpenChange }: ApplicantsPanelProps) {
  const { items, loading, error, reload } = useApplicants(job.id);
  const matched = (applicant: Applicant) => {
    const keys = new Set(applicant.skills.map(skillKey));
    return job.skills.filter((s) => keys.has(skillKey(s)));
  };
  const people = items
    .map((applicant) => ({ applicant, shared: matched(applicant) }))
    .sort((a, b) => b.shared.length - a.shared.length || (b.applicant.rating ?? 0) - (a.applicant.rating ?? 0));

  return (
    <SidePanel open={open} onOpenChange={onOpenChange} title="Applicants" icon={Users}>
      <div className="flex-1 overflow-y-auto p-6">
        <h3 className="text-xl font-bold">{job.jobTitle}</h3>
        <p className="mb-5 text-slate-500">{job.company}, {job.jobCode}</p>
        <PanelLoading show={loading} text="Loading applicants..." />
        <PanelError error={error} onRetry={reload} />
        {!loading && !error && (people.length === 0 ? (
          <p className="rounded-2xl bg-slate-50 border border-slate-100 p-5 text-sm text-slate-600">
            Nobody has applied yet. New applications appear here as soon as candidates apply.
          </p>
        ) : (
          <>
            <p className="mb-3 text-sm text-slate-500">
              {people.length} {people.length === 1 ? 'applicant' : 'applicants, best skill match first'}
            </p>
            <ul className="space-y-4">
              {people.map(({ applicant, shared }) => (
                <ApplicantCard key={applicant.id} applicant={applicant} shared={shared} total={job.skills.length} />
              ))}
            </ul>
          </>
        ))}
      </div>
    </SidePanel>
  );
}

function ApplicantCard({ applicant, shared, total }: { applicant: Applicant; shared: string[]; total: number; key?: string }) {
  const [status, setStatus] = useState(applicant.status);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const change = async (next: string) => {
    const before = status;
    setStatus(next);
    setSaving(true);
    setNote('');
    setError('');
    try {
      await setApplicantStatus(applicant.id, next);
      setNote('Saved. The candidate can see this.');
      recordProfileView({ application: applicant.id });
    } catch (err) {
      setStatus(before);
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const { accountId, resumeName, noticePeriod } = applicant;
  const details = [applicant.experience, applicant.city, noticePeriod && `Notice period: ${noticePeriod}`, applicant.mobile].filter(Boolean);

  return (
    <li className="rounded-2xl border border-slate-200 p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-bold break-words">{applicant.name}</p>
          <a href={`mailto:${applicant.email}`} className="text-sm text-blue-600 break-all hover:underline underline-offset-4">{applicant.email}</a>
        </div>
        {applicant.rating !== null && (
          <p className="inline-flex shrink-0 items-center gap-1 text-sm font-bold">
            <Star className="w-4 h-4 fill-amber-400 text-amber-400" aria-hidden="true" />
            {applicant.rating.toFixed(1)}
            <span className="font-normal text-slate-500"><span className="sr-only">interview rating </span>/ 5</span>
          </p>
        )}
      </div>
      <p className="mt-3 text-sm font-bold">Matches {shared.length} of {total} skills</p>
      {shared.length > 0 && <p className="text-sm text-slate-600">{shared.join(', ')}</p>}
      {details.length > 0 && (
        <ul className="mt-3 space-y-0.5 text-sm text-slate-600">
          {details.map((detail) => <li key={detail}>{detail}</li>)}
        </ul>
      )}
      <p className="mt-1 text-sm text-slate-500">Applied on {dateText(applicant.appliedAt)}</p>
      {applicant.note && (
        <div className="mt-3 rounded-xl bg-slate-50 border border-slate-100 p-3">
          <p className="text-xs font-bold text-slate-500">Note from the candidate</p>
          <p className="mt-1 text-sm text-slate-700 leading-relaxed whitespace-pre-line break-words">{applicant.note}</p>
        </div>
      )}
      {accountId && resumeName && (
        <button
          type="button"
          onClick={() => {
            setError('');
            downloadResume(accountId, resumeName)
              .then(() => recordProfileView({ application: applicant.id }))
              .catch((err: Error) => setError(err.message));
          }}
          className={`${secondaryButton} mt-4 w-full py-2.5`}
        >
          <Download className="w-4 h-4" aria-hidden="true" />
          Download resume
        </button>
      )}
      <label htmlFor={`status-${applicant.id}`} className="mt-4 mb-1.5 block text-sm font-bold">Status</label>
      <select
        id={`status-${applicant.id}`}
        value={status}
        disabled={saving}
        onChange={(e) => change(e.target.value)}
        className={`${field} disabled:opacity-60`}
      >
        {APPLICATION_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
      </select>
      <p role="status" className={note ? 'mt-2 text-sm text-emerald-700' : 'sr-only'}>{note}</p>
      {error && <p role="alert" className="mt-2 text-sm text-red-600">{error}</p>}
    </li>
  );
}
