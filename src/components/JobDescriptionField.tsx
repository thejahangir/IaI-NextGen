import { useState } from 'react';
import { FileEdit, Sparkles } from 'lucide-react';
import { cn } from '@/lib/utils';
import { callAI, useAI } from '../lib/ai';
import { aiButton, field, focusRing, PanelError, primaryButton, secondaryButton } from './panelParts';
import SidePanel from './SidePanel';

const FALLBACK = 'Could not write the job description. Check your connection and try again.';

interface JobPost {
  summary: string;
  responsibilities: string[];
  requirements: string[];
  niceToHave: string[];
}

const toText = ({ summary, responsibilities, requirements, niceToHave }: JobPost) =>
  [
    summary,
    ...([['What you will do', responsibilities], ['What you need', requirements], ['Nice to have', niceToHave]] as [string, string[]][])
      .filter(([, points]) => points.length > 0)
      .map(([title, points]) => `${title}\n${points.map((p) => `- ${p}`).join('\n')}`),
  ].join('\n\n');

interface JobDescriptionFieldProps {
  value: string;
  onChange: (value: string) => void;
  /** Known details of the job, used to start the form. */
  job?: { jobTitle?: string; primarySkill?: string; minExp?: string; maxExp?: string } | null;
}

/** The Job Description box of the Post Job form, with an AI writer in a side panel. */
export default function JobDescriptionField({ value, onChange, job }: JobDescriptionFieldProps) {
  const [open, setOpen] = useState(false);

  return (
    <div className="relative mt-2">
      <div className="absolute -top-2 left-3 bg-white px-1 text-[10px] font-bold text-muted-foreground z-10">Job Description *</div>
      <textarea
        aria-label="Job Description"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Job Description *"
        rows={4}
        className="w-full px-4 py-3 border border-border/50 rounded-xl resize-y focus:outline-none focus:ring-2 focus:ring-primary/20 transition-all text-sm font-medium placeholder:font-normal bg-white"
      />
      <button type="button" aria-haspopup="dialog" onClick={() => setOpen(true)} className={cn('mt-1 inline-flex items-center gap-1.5 rounded text-sm font-bold text-primary hover:underline underline-offset-4', focusRing)}>
        <Sparkles className="w-4 h-4" aria-hidden="true" />
        Write for Me
      </button>
      <SidePanel open={open} onOpenChange={setOpen} title="Write job description" icon={FileEdit}>
        <Writer
          job={job}
          onUse={(text) => {
            onChange(text);
            setOpen(false);
          }}
        />
      </SidePanel>
    </div>
  );
}

function Writer({ job, onUse }: { job: JobDescriptionFieldProps['job']; onUse: (text: string) => void }) {
  const [title, setTitle] = useState(job?.jobTitle ?? '');
  const [skills, setSkills] = useState(job?.primarySkill ?? '');
  const [experience, setExperience] = useState(job?.minExp && job.maxExp ? `${job.minExp}-${job.maxExp} years` : '');
  const [notes, setNotes] = useState('');
  const [draft, setDraft] = useState('');
  const { loading, error, run } = useAI(FALLBACK);

  const inputs = [
    { id: 'job-title', label: 'Job title', value: title, set: setTitle, max: 150, required: true, hint: 'Senior Frontend Engineer' },
    { id: 'job-skills', label: 'Skills', value: skills, set: setSkills, max: 500, required: true, hint: 'React.js, TypeScript, testing' },
    { id: 'job-experience', label: 'Experience (optional)', value: experience, set: setExperience, max: 60, required: false, hint: '5-8 years' },
  ];

  return (
    <>
      <div className="flex-1 overflow-y-auto p-6" aria-busy={loading}>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            e.stopPropagation();
            run(async () => {
              const { jobPost } = await callAI({ jobPost: { title, skills, experience, notes } }, FALLBACK);
              setDraft(toText(jobPost));
            });
          }}
        >
          {inputs.map((i) => (
            <div key={i.id}>
              <label htmlFor={i.id} className="block text-sm font-bold">{i.label}</label>
              <input id={i.id} type="text" required={i.required} maxLength={i.max} value={i.value} onChange={(e) => i.set(e.target.value)} placeholder={i.hint} className={cn(field, 'mt-2 py-2.5')} />
            </div>
          ))}
          <div>
            <label htmlFor="job-notes" className="block text-sm font-bold">Anything else? (optional)</label>
            <textarea id="job-notes" rows={3} maxLength={1000} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Works with the payments team. Some on-call support." className={cn(field, 'mt-2')} />
            <p className="mt-2 text-xs text-slate-900">This is sent out to write the description. Leave out private client details.</p>
          </div>
          <button type="submit" aria-disabled={loading} className={cn(draft ? secondaryButton : aiButton, 'w-full')}>
            <Sparkles className="w-4 h-4" aria-hidden="true" />
            {loading ? 'Writing...' : draft ? 'Write Again' : 'Write Description'}
          </button>
          <PanelError error={error} />
        </form>
        {draft && (
          <div className="mt-6 border-t border-slate-100 pt-6">
            <label htmlFor="job-draft" className="block text-sm font-bold">Draft</label>
            <p className="mt-0.5 text-sm text-slate-900">Edit it before you use it. Suggestions can be wrong.</p>
            <textarea id="job-draft" rows={16} value={draft} readOnly={loading} onChange={(e) => setDraft(e.target.value)} className={cn(field, 'mt-3')} />
          </div>
        )}
      </div>
      {draft && (
        <div className="border-t border-slate-200/60 bg-slate-50 p-4 shrink-0">
          <button type="button" aria-disabled={loading} onClick={() => !loading && onUse(draft)} className={cn(primaryButton, 'w-full')}>Use This Description</button>
        </div>
      )}
    </>
  );
}
