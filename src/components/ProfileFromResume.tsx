import { useState } from 'react';
import { FileText } from 'lucide-react';
import { cn } from '@/lib/utils';
import { callAI, useAI } from '../lib/ai';
import { readResume, type ResumeContact } from '../lib/resume';
import { focusRing, PanelError, PanelLoading, primaryButton, secondaryButton } from './panelParts';
import ResumeForm from './ResumeForm';
import SidePanel from './SidePanel';

const FALLBACK = 'Could not read your resume. Check your connection and try again.';

export interface ResumeDetails extends ResumeContact {
  designation: string;
  yearsOfExperience: number | null;
  city: string;
  primarySkill: string;
  skills: string[];
  education: string[];
}

/** One profile field: the value to store, and how the old and new values read. */
export interface ProfileChange {
  field: string;
  label: string;
  value: string;
  text: string;
  current: string;
}

interface ProfileFromResumeProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Matches the resume to the profile form. Only fields that would change. */
  toChanges: (details: ResumeDetails) => ProfileChange[];
  onApply: (changes: ProfileChange[]) => void;
}

/** Side panel: reads a resume with AI, then the candidate picks what goes into the profile. */
export default function ProfileFromResume({ open, onOpenChange, toChanges, onApply }: ProfileFromResumeProps) {
  const [changes, setChanges] = useState(null as ProfileChange[] | null);
  const [skipped, setSkipped] = useState([] as string[]);
  const { loading, error, run } = useAI(FALLBACK);

  const read = (file: File) =>
    run(async () => {
      const { text, contact } = await readResume(file);
      const { resume } = await callAI({ resume: { text } }, FALLBACK);
      setChanges(toChanges({ ...resume, ...contact }));
      setSkipped([]);
    });

  const picked = changes?.filter((c) => !skipped.includes(c.field)) ?? [];

  return (
    <SidePanel open={open} onOpenChange={onOpenChange} title="Fill profile from resume" icon={FileText}>
      <div className="flex-1 overflow-y-auto p-6" aria-busy={loading}>
        {/* Only hidden while loading, so the file and consent are kept after an error. */}
        {!changes && (
          <div hidden={loading}>
            <p className="mb-5 text-sm text-slate-900 leading-relaxed">AI reads your resume and suggests your profile details. You check them before anything changes.</p>
            <ResumeForm action="Read my resume" loading={loading} onSubmit={read} />
            <div className="mt-5"><PanelError error={error} /></div>
          </div>
        )}
        <PanelLoading show={loading} text="Reading your resume. This can take up to a minute." />

        {changes && !loading && (
          changes.length > 0 ? (
            <>
              <h3 className="font-bold">Check what we found</h3>
              <p className="mt-1 text-sm text-slate-900 leading-relaxed">Untick anything that is wrong. AI can make mistakes.</p>
              <ul className="mt-5 space-y-3">
                {changes.map((c) => (
                  <li key={c.field}>
                    <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-slate-200 p-4 transition-colors hover:bg-slate-50 has-checked:border-blue-200 has-checked:bg-blue-50/50">
                      <input
                        type="checkbox"
                        checked={!skipped.includes(c.field)}
                        onChange={() => setSkipped((all) => (all.includes(c.field) ? all.filter((f) => f !== c.field) : [...all, c.field]))}
                        className={cn('mt-0.5 w-5 h-5 shrink-0 rounded accent-[#0085F7]', focusRing)}
                      />
                      <span className="min-w-0 text-sm break-words">
                        <span className="block text-slate-900">{c.label}</span>
                        <span className="block font-bold">{c.text}</span>
                        {c.current && <span className="mt-0.5 block text-slate-900">Now: {c.current}</span>}
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p className="text-sm text-slate-900">We found nothing new. Your profile already matches this resume.</p>
          )
        )}
      </div>
      {changes && !loading && (
        <div className="flex gap-3 border-t border-slate-200/60 bg-slate-50 p-4 shrink-0">
          <button type="button" onClick={() => setChanges(null)} className={cn(secondaryButton, 'flex-1')}>Use another file</button>
          <button
            type="button"
            disabled={picked.length === 0}
            onClick={() => {
              onApply(picked);
              onOpenChange(false);
              setChanges(null);
            }}
            className={cn(primaryButton, 'flex-1 disabled:opacity-50')}
          >
            Add to profile
          </button>
        </div>
      )}
    </SidePanel>
  );
}
