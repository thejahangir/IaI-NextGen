import { useEffect, useState } from 'react';
import { Check, Copy, RefreshCw, Sparkles, Target } from 'lucide-react';
import { callAI, useAI } from '../lib/ai';
import { mySkills } from '../lib/candidateSkills';
import { useProfile } from '../lib/profile';
import { PanelError, PanelLoading, PointList, secondaryButton, textButton } from './panelParts';
import SidePanel from './SidePanel';

export interface JobMatchCoachInput {
  id: string;
  title: string;
  company: string;
  experience: string;
  skills: string[];
  description?: string;
}

interface JobMatchResult {
  summary: string;
  transferableSkills: string[];
  blockers: string[];
  introNote: string;
}

const FALLBACK = 'Could not analyze job match right now. Check your connection and try again.';

/** Side panel explaining semantic fit, transferable skills, screening gaps, and a ready-to-use fit note via Gemini. */
export default function JobMatchCoach({
  open,
  onOpenChange,
  job,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  job: JobMatchCoachInput | null;
}) {
  const { profile } = useProfile();
  const [result, setResult] = useState<JobMatchResult | null>(null);
  const [copied, setCopied] = useState(false);
  const { loading, error, run } = useAI(FALLBACK);

  const analyze = () => {
    if (!job) return;
    const candidateSkills = mySkills(profile);
    void run(async () => {
      const data = await callAI(
        {
          jobMatch: {
            job: {
              title: job.title,
              experience: job.experience,
              skills: job.skills.slice(0, 25),
              description: (job.description ?? '').slice(0, 2500),
            },
            candidate: {
              designation: profile?.designation ?? '',
              experience: profile?.experience ?? '',
              primarySkill: profile?.primarySkill ?? '',
              skills: candidateSkills.slice(0, 25),
            },
          },
        },
        FALLBACK
      );
      setResult(data.jobMatch);
    });
  };

  useEffect(() => {
    setResult(null);
    setCopied(false);
    if (open && job) {
      analyze();
    }
  }, [open, job?.id]);

  const copyIntro = async () => {
    if (!result?.introNote || typeof navigator === 'undefined' || !navigator.clipboard) return;
    await navigator.clipboard.writeText(result.introNote);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <SidePanel open={open} onOpenChange={onOpenChange} title="AI job match" icon={Target}>
      <div className="flex-1 overflow-y-auto p-6 space-y-6" aria-busy={loading}>
        {job && (
          <div className="rounded-2xl bg-slate-50 border border-slate-200/70 p-4">
            <p className="text-xs font-bold uppercase tracking-wider text-blue-600 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
              How ready you are for this job
            </p>
            <h3 className="text-lg font-bold text-slate-800 mt-1">{job.title}</h3>
            <p className="text-sm text-slate-900">{job.company} • {job.experience}</p>
          </div>
        )}

        <PanelLoading show={loading} text="Comparing your profile with this job requirement..." />
        {!loading && <PanelError error={error} onRetry={analyze} />}

        {result && !loading && (
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-bold uppercase tracking-wider text-slate-900">How well you match</h4>
              <button type="button" onClick={analyze} className={textButton}>
                <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                Refresh
              </button>
            </div>

            <p className="text-sm text-slate-700 leading-relaxed bg-blue-50/50 border border-blue-100 rounded-2xl p-4">
              {result.summary}
            </p>

            <dl className="space-y-5 text-sm">
              <PointList
                title="Transferable strengths"
                className="text-emerald-700"
                points={result.transferableSkills}
                empty="Add more skills to your profile to highlight matching experience."
              />
              <PointList
                title="What could stop you getting this job"
                className="text-amber-700"
                points={result.blockers}
                empty="Nothing major found that would stop you."
              />
            </dl>

            <div className="rounded-2xl border border-slate-200 p-4 space-y-3 bg-white">
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-sm font-bold text-slate-800">Suggested note to the recruiter</h4>
                <button
                  type="button"
                  onClick={copyIntro}
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-600 hover:text-blue-700"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  {copied ? 'Copied' : 'Copy Note'}
                </button>
              </div>
              <p className="text-sm text-slate-900 leading-relaxed">{result.introNote}</p>
            </div>

            <button
              type="button"
              onClick={() => onOpenChange(false)}
              className={`${secondaryButton} w-full`}
            >
              Done
            </button>
          </div>
        )}
      </div>
    </SidePanel>
  );
}
