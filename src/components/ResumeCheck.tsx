import { useState } from 'react';
import { FileText } from 'lucide-react';
import { cn } from '@/lib/utils';
import { callAI, useAI } from '../lib/ai';
import { readResume } from '../lib/resume';
import { PanelError, PanelLoading, PointList, secondaryButton } from './panelParts';
import ResumeForm from './ResumeForm';
import SidePanel from './SidePanel';

const FALLBACK = 'Could not check your resume. Check your connection and try again.';

interface CheckResult {
  strengths: string[];
  gaps: string[];
  changes: { change: string; example: string }[];
}

interface ResumeCheckProps {
  key?: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  job: { title: string; company: string; experience: string; skills: string[] };
}

/** Side panel: AI advice on presenting a resume for one job. Give it the job's id as `key`. */
export default function ResumeCheck({ open, onOpenChange, job }: ResumeCheckProps) {
  const [result, setResult] = useState(null as CheckResult | null);
  const { loading, error, run } = useAI(FALLBACK);

  const check = (file: File) =>
    run(async () => {
      const { text } = await readResume(file);
      const { title, experience, skills } = job;
      const { resumeCheck } = await callAI({ resumeCheck: { text, job: { title, experience, skills } } }, FALLBACK);
      setResult(resumeCheck);
    });

  return (
    <SidePanel open={open} onOpenChange={onOpenChange} title="Check my resume" icon={FileText}>
      <div className="flex-1 overflow-y-auto p-6" aria-busy={loading}>
        <div className="mb-6">
          <h3 className="text-xl font-bold">{job.title}</h3>
          <p className="text-sm text-slate-900">{job.company}</p>
        </div>
        {/* Only hidden while loading, so the file and consent are kept after an error. */}
        {!result && (
          <div hidden={loading}>
            <p className="mb-5 text-sm text-slate-900 leading-relaxed">This compares your resume with this job and suggests how to present it better. The recruiter does not see this.</p>
            <ResumeForm action="Check my resume" loading={loading} onSubmit={check} />
            <div className="mt-5"><PanelError error={error} /></div>
          </div>
        )}
        <PanelLoading show={loading} text="Checking your resume. This can take up to a minute." />

        {result && !loading && (
          <>
            <dl className="space-y-5 text-sm leading-relaxed">
              <PointList title="What fits this job" className="text-emerald-600" points={result.strengths} empty="Nothing stands out yet. Start with the changes below." />
              <PointList title="Missing or unclear" className="text-red-600" points={result.gaps} empty="Nothing important." />
            </dl>
            <h4 className="mt-6 text-sm font-bold text-blue-600">Suggested changes</h4>
            <ul className="mt-2 space-y-3">
              {result.changes.map((c, i) => (
                <li key={i} className="rounded-2xl border border-slate-200 p-4 text-sm leading-relaxed">
                  <p className="font-bold">{c.change}</p>
                  <p className="mt-1.5 text-slate-900">For example: {c.example}</p>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
      {result && !loading && (
        <div className="border-t border-slate-200/60 bg-slate-50 p-4 shrink-0">
          <button type="button" onClick={() => setResult(null)} className={cn(secondaryButton, 'w-full')}>Check Another Resume</button>
          <p className="mt-3 text-center text-xs text-slate-900">These are suggestions, so they can be wrong. Add only what is true.</p>
        </div>
      )}
    </SidePanel>
  );
}
