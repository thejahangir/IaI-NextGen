import { useState } from 'react';
import { FileText, Loader2, Megaphone, Sparkles } from 'lucide-react';
import { cn } from '@/lib/utils';
import { callAI, useAI } from '../lib/ai';
import { readResume } from '../lib/resume';
import { supabase } from '../../lib/supabase';
import { CopyButton } from './HiringAIComponents';
import { PanelError, PanelLoading, PointList, primaryButton, secondaryButton } from './panelParts';
import SidePanel from './SidePanel';

// ---- Resume to submission ----

export interface SubmissionFields {
  fullName: string;
  email: string;
  phone: string;
  experienceYears: string;
  skillId: string;
  cityId: string;
}

interface Fit {
  level: string;
  strengths: string[];
  gaps: string[];
}

const FILL_FALLBACK = 'Could not read the resume. Check your connection and try again.';
const FIT_TONE: Record<string, string> = {
  Strong: 'bg-emerald-100 text-emerald-700',
  Partial: 'bg-amber-100 text-amber-800',
  Weak: 'bg-rose-100 text-rose-700',
};

const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** The job the candidate is submitted for, with the skills the fit check needs. Null when it cannot be read. */
async function jobForFit(jobId: string) {
  if (!supabase || !jobId) return null;
  const { data } = await supabase.from('jobs').select('title, skills, min_experience, max_experience').eq('id', jobId).maybeSingle();
  if (!data || !Array.isArray(data.skills) || data.skills.length === 0) return null;
  return { title: String(data.title).slice(0, 150), skills: data.skills.slice(0, 20), experience: `${data.min_experience}-${data.max_experience} years` };
}

/**
 * In the Submit Candidate form: reads the chosen resume, fills the empty fields and checks the fit with the job.
 * Email and phone are found in the browser; only the resume text without them goes to the AI.
 */
export function ResumeFill({ file, jobId, form, skills, cities, onFill }: {
  file: File | null;
  jobId: string;
  form: SubmissionFields;
  skills: { id: string; name: string }[];
  cities: { id: string; name: string }[];
  onFill: (changes: Partial<SubmissionFields>) => void;
}) {
  const [filled, setFilled] = useState([] as string[]);
  const [fit, setFit] = useState(null as Fit | null);
  const { loading, error, run } = useAI(FILL_FALLBACK);
  const readable = !!file && /\.(pdf|docx)$/i.test(file.name);

  const fill = () =>
    run(async () => {
      if (!file) return;
      const { text, contact } = await readResume(file);
      const job = await jobForFit(jobId);
      const { resumeSubmission: r } = await callAI({ resumeSubmission: { text, ...(job && { job }) } }, FILL_FALLBACK);
      const changes: Partial<SubmissionFields> = {};
      const names: string[] = [];
      const set = (key: keyof SubmissionFields, value: string, label: string, always = false) => {
        if (!value || (!always && form[key].trim())) return;
        changes[key] = value;
        names.push(label);
      };
      set('fullName', String(r.fullName ?? '').trim().slice(0, 150), 'name');
      set('email', contact.email, 'email');
      set('phone', contact.mobile, 'mobile phone');
      // The form starts with a guess for experience, so the resume wins.
      if (typeof r.yearsOfExperience === 'number') set('experienceYears', String(Math.round(r.yearsOfExperience)), 'experience', true);
      set('skillId', skills.find((s) => sameName(s.name, r.primarySkill ?? ''))?.id ?? '', 'primary skill');
      set('cityId', cities.find((c) => sameName(c.name, r.city ?? ''))?.id ?? '', 'city');
      onFill(changes);
      setFilled(names);
      setFit(job && r.fitLevel ? { level: r.fitLevel, strengths: r.fitStrengths ?? [], gaps: r.fitGaps ?? [] } : null);
    });

  return (
    <div className="space-y-3">
      <button
        type="button"
        onClick={fill}
        disabled={!readable || loading}
        className="min-h-9 py-1.5 px-4 text-sm w-full inline-flex items-center justify-center gap-2 bg-blue-50 hover:bg-blue-100 text-brand-strong border border-blue-100 rounded-xl font-bold transition-colors disabled:opacity-50"
      >
        {loading ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : <Sparkles className="w-4 h-4" aria-hidden="true" />}
        {loading ? 'Reading the Resume...' : jobId ? 'Fill from Resume and Check the Fit' : 'Fill from Resume'}
      </button>
      {!readable && !error && (
        <p className="text-xs text-slate-900">{file ? 'Only PDF and Word files can be read.' : 'Choose a resume (PDF or Word file) above to fill the form for you.'}</p>
      )}
      {readable && !error && filled.length === 0 && !fit && !loading && (
        <p className="text-xs text-slate-900">Email and phone are found on this device. Only the resume text is sent out, without them, and only empty fields are filled.</p>
      )}
      {error && <p role="alert" className="text-xs font-medium text-rose-600">{error}</p>}
      {!loading && !error && (filled.length > 0 || fit) && (
        <div role="status" className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs space-y-2">
          <p className="text-slate-700">
            {filled.length > 0 ? `Filled from the resume: ${filled.join(', ')}. Check them before you submit.` : 'Nothing new to fill: the form already has these details.'}
          </p>
          {fit && (
            <>
              <span className={cn('inline-flex px-2.5 py-1 rounded-full font-bold', FIT_TONE[fit.level] ?? 'bg-slate-100 text-slate-700')}>
                {fit.level} fit for this job
              </span>
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <PointList title="Fits" className="text-emerald-700" points={fit.strengths} empty="Nothing clear in the resume." />
                <PointList title="Missing" className="text-rose-700" points={fit.gaps} empty="Nothing important." />
              </dl>
            </>
          )}
          <p className="text-slate-900">Suggestions can be wrong.</p>
        </div>
      )}
    </div>
  );
}

// ---- Candidate outreach message ----

export interface OutreachJob {
  id: string;
  title: string;
  companyName?: string;
  cityName?: string;
  workMode?: string;
  jobType?: string;
  experience?: string;
  skills: string[];
  maxPay?: number;
  description?: string;
}

interface Outreach {
  whatsapp: string;
  emailSubject: string;
  emailBody: string;
}

const OUTREACH_FALLBACK = 'Could not write the messages right now. Please try again.';
const NAME_SPOT = '[Name]';

/** Side panel: a WhatsApp message and an email to send to possible candidates about one job. */
export function OutreachPanel({ open, onOpenChange, job, agency }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  job: OutreachJob | null;
  agency: string;
}) {
  const [result, setResult] = useState(null as Outreach | null);
  const [forJob, setForJob] = useState('');
  const { loading, error, run } = useAI(OUTREACH_FALLBACK);
  const shown = result && job && forJob === job.id ? result : null;

  const write = () =>
    run(async () => {
      if (!job) return;
      const { outreachMessage } = await callAI({
        outreachMessage: {
          job: {
            title: job.title.slice(0, 150),
            skills: job.skills.slice(0, 20),
            ...(job.companyName && { company: job.companyName }),
            ...(job.cityName && { city: job.cityName }),
            ...(job.workMode && { workMode: job.workMode }),
            ...(job.jobType && { jobType: job.jobType }),
            ...(job.experience && { experience: job.experience }),
            ...(job.maxPay && job.maxPay > 0 && { pay: `Up to ${job.maxPay} lakh rupees per year` }),
            ...(job.description && { description: job.description.slice(0, 2500) }),
          },
          ...(agency && { agency: agency.slice(0, 150) }),
        },
      }, OUTREACH_FALLBACK);
      const named = (text: string) => String(text).split('{name}').join(NAME_SPOT);
      setResult({ whatsapp: named(outreachMessage.whatsapp), emailSubject: outreachMessage.emailSubject, emailBody: named(outreachMessage.emailBody) });
      setForJob(job.id);
    });

  return (
    <SidePanel open={open} onOpenChange={onOpenChange} title="Message about this job" icon={Megaphone}>
      <div className="flex-1 overflow-y-auto p-6" aria-busy={loading}>
        {job && (
          <div className="rounded-2xl bg-slate-50 border border-slate-100 p-4 text-sm">
            <p className="font-bold text-slate-800">{job.title}</p>
            <p className="text-slate-900">{[job.id, job.companyName, job.cityName].filter(Boolean).join(' · ')}</p>
          </div>
        )}
        {!shown && !loading && (
          <>
            <p className="mt-5 text-sm text-slate-900 leading-relaxed">
              This writes a short WhatsApp message and an email about this job, from its details only. Replace {NAME_SPOT} with the candidate's name before you send.
            </p>
            <button type="button" onClick={write} disabled={!job} className={cn(primaryButton, 'mt-5 w-full')}>
              <Sparkles className="w-4 h-4" aria-hidden="true" />
              Write Messages
            </button>
          </>
        )}
        <div className="mt-5"><PanelError error={error} /></div>
        <PanelLoading show={loading} text="Writing the messages. This can take up to a minute." />

        {shown && !loading && (
          <div className="mt-6 space-y-6 text-sm">
            <section>
              <div className="flex items-center justify-between gap-3">
                <h3 className="font-bold text-slate-800">WhatsApp</h3>
                <CopyButton text={shown.whatsapp} label="Copy" />
              </div>
              <p className="mt-2 rounded-2xl bg-emerald-50/60 border border-emerald-100 p-4 text-slate-700 leading-relaxed whitespace-pre-line">{shown.whatsapp}</p>
            </section>
            <section>
              <div className="flex items-center justify-between gap-3">
                <h3 className="font-bold text-slate-800">Email</h3>
                <CopyButton text={`${shown.emailSubject}\n\n${shown.emailBody}`} label="Copy" />
              </div>
              <div className="mt-2 rounded-2xl bg-slate-50 border border-slate-100 p-4">
                <p><span className="text-slate-900">Subject: </span><span className="font-bold text-slate-800">{shown.emailSubject}</span></p>
                <p className="mt-3 text-slate-700 leading-relaxed whitespace-pre-line">{shown.emailBody}</p>
              </div>
            </section>
            <p className="text-xs text-slate-900">Check the details before you send. Suggestions can be wrong.</p>
          </div>
        )}
      </div>
      {shown && !loading && (
        <div className="flex gap-3 border-t border-slate-200/60 bg-slate-50 p-4 shrink-0">
          <button type="button" onClick={write} className={cn(secondaryButton, 'flex-1')}>
            <FileText className="w-4 h-4" aria-hidden="true" />
            Write Again
          </button>
        </div>
      )}
    </SidePanel>
  );
}
