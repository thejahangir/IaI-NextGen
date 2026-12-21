import { useEffect, useState } from 'react';
import { Award, CheckCircle, Compass, HelpCircle, RefreshCw, Sparkles, Zap } from 'lucide-react';
import { cn } from '@/lib/utils';
import { callAI, useAI } from '../lib/ai';
import { type Job } from '../lib/jobs';
import { type PrepSkill } from './InterviewPrep';
import { aiButton, PanelError, PanelLoading, PointList, secondaryButton, textButton } from './panelParts';
import SidePanel from './SidePanel';

// ---- Feature #7: 5-Minute Pre-Interview Cram Sheet ----

interface CramSheetData {
  keyConcepts: string[];
  rapidChecks: string[];
  questionsToAsk: string[];
}

const CRAM_FALLBACK = 'Could not create your quick revision notes. Check your connection and try again.';

export function CramSheetPanel({
  open,
  onOpenChange,
  interviewId,
  skills,
  designation,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  interviewId: string;
  skills: PrepSkill[];
  designation: string;
}) {
  const storageKey = `iai-cram-${interviewId}`;
  const [data, setData] = useState<CramSheetData | null>(() => {
    try {
      return JSON.parse(sessionStorage.getItem(storageKey) ?? 'null');
    } catch {
      return null;
    }
  });
  const { loading, error, run } = useAI(CRAM_FALLBACK);

  const load = () => {
    const safeSkills = (skills.length ? skills : [{ name: designation || 'Technical Interview' }]).slice(0, 6);
    void run(async () => {
      const res = await callAI(
        { cramSheet: { skills: safeSkills, designation: (designation || '').slice(0, 120) } },
        CRAM_FALLBACK
      );
      const next = res.cramSheet as CramSheetData;
      setData(next);
      try {
        sessionStorage.setItem(storageKey, JSON.stringify(next));
      } catch {
        // Ignore storage errors in private browsing.
      }
    });
  };

  useEffect(() => {
    if (open && !data && !error) load();
  }, [open]);

  return (
    <SidePanel open={open} onOpenChange={onOpenChange} title="Quick revision notes" icon={Zap}>
      <div className="flex-1 overflow-y-auto p-6 space-y-6" aria-busy={loading}>
        <PanelLoading show={loading} text="Making your quick revision notes..." />
        {!loading && <PanelError error={error} onRetry={load} />}

        {data && !loading && (
          <div className="space-y-6">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-bold uppercase tracking-wider text-amber-600 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                Quick Review Before You Join
              </p>
              <button type="button" onClick={load} className={textButton}>
                <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                Refresh
              </button>
            </div>

            <dl className="space-y-5 text-sm">
              <PointList
                title="Main points to remember"
                className="text-blue-700"
                points={data.keyConcepts}
                empty="Go over the basics of your interview skills."
              />
              <PointList
                title="Common mistakes to avoid"
                className="text-amber-700"
                points={data.rapidChecks}
                empty="Say out loud what you are assuming and what could go wrong."
              />
              <PointList
                title="Smart questions to ask your interviewer"
                className="text-emerald-700"
                points={data.questionsToAsk}
                empty="Ask how the system is built and how success is measured."
              />
            </dl>

            <button type="button" onClick={() => onOpenChange(false)} className={`${secondaryButton} w-full`}>
              Ready to Join
            </button>
          </div>
        )}
      </div>
    </SidePanel>
  );
}

// ---- Feature #5: Post-Interview Your scores explained ----

interface DebriefData {
  overallTakeaway: string;
  skillBreakdowns: {
    skill: string;
    expectationGap: string;
    fiveMinuteDrill: string;
  }[];
}

const DEBRIEF_FALLBACK = 'Could not explain your scores right now. Check your connection and try again.';

export function ScorecardDebriefPanel({
  open,
  onOpenChange,
  skills,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  skills: PrepSkill[];
}) {
  const [data, setData] = useState<DebriefData | null>(null);
  const { loading, error, run } = useAI(DEBRIEF_FALLBACK);

  const analyze = () => {
    if (skills.length === 0) return;
    void run(async () => {
      const res = await callAI({ debrief: { skills: skills.slice(0, 6) } }, DEBRIEF_FALLBACK);
      setData(res.debrief as DebriefData);
    });
  };

  useEffect(() => {
    if (open && !data && !error) analyze();
  }, [open]);

  return (
    <SidePanel open={open} onOpenChange={onOpenChange} title="Explain my scores" icon={HelpCircle}>
      <div className="flex-1 overflow-y-auto p-6 space-y-6" aria-busy={loading}>
        <PanelLoading show={loading} text="Working out what would take you to 5 out of 5..." />
        {!loading && <PanelError error={error} onRetry={analyze} />}

        {data && !loading && (
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-blue-600 flex items-center gap-1.5">
                <Award className="w-3.5 h-3.5" aria-hidden="true" />
                Why You Got These Scores
              </span>
              <button type="button" onClick={analyze} className={textButton}>
                <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                Regenerate
              </button>
            </div>

            <p className="text-sm text-slate-700 leading-relaxed bg-blue-50/50 border border-blue-100 rounded-2xl p-4">
              {data.overallTakeaway}
            </p>

            <div className="space-y-4">
              {data.skillBreakdowns.map((item, idx) => (
                <div key={idx} className="rounded-2xl border border-slate-200 p-4 space-y-2.5 bg-white">
                  <h4 className="font-bold text-slate-800">{item.skill}</h4>
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-amber-700">What was missing</p>
                    <p className="text-sm text-slate-900 leading-relaxed mt-0.5">{item.expectationGap}</p>
                  </div>
                  <div className="pt-2 border-t border-slate-100">
                    <p className="text-xs font-bold uppercase tracking-wider text-emerald-700">5-minute practice</p>
                    <p className="text-sm text-slate-700 leading-relaxed mt-0.5">{item.fiveMinuteDrill}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </SidePanel>
  );
}

// ---- Feature #8: Smart Career Path & Skill ROI Recommender ----

interface SkillRoiData {
  strategyNote: string;
  topSkills: {
    skill: string;
    matchingJobsCount: number;
    reason: string;
    nextStep: string;
  }[];
}

const ROI_FALLBACK = 'Could not find your next skill right now. Check your connection and try again.';

export function SkillRoiPanel({
  open,
  onOpenChange,
  candidateSkills,
  openJobs,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  candidateSkills: string[];
  openJobs: Job[];
}) {
  const [data, setData] = useState<SkillRoiData | null>(null);
  const { loading, error, run } = useAI(ROI_FALLBACK);

  const calculate = () => {
    if (openJobs.length === 0) return;
    void run(async () => {
      const payloadJobs = openJobs.slice(0, 30).map((j) => ({
        title: j.jobTitle,
        skills: j.skills.slice(0, 15),
      }));
      const res = await callAI(
        {
          skillRoi: {
            candidateSkills: candidateSkills.slice(0, 20),
            openJobs: payloadJobs,
          },
        },
        ROI_FALLBACK
      );
      setData(res.skillRoi as SkillRoiData);
    });
  };

  useEffect(() => {
    if (open && !data && !error) calculate();
  }, [open]);

  return (
    <SidePanel open={open} onOpenChange={onOpenChange} title="Which skill to learn next" icon={Compass}>
      <div className="flex-1 overflow-y-auto p-6 space-y-6" aria-busy={loading}>
        <PanelLoading show={loading} text="Looking at open jobs to find the skills that would help you most..." />
        {!loading && <PanelError error={error} onRetry={calculate} />}

        {data && !loading && (
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-emerald-700 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                Jobs asking for it
              </span>
              <button type="button" onClick={calculate} className={textButton}>
                <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                Recalculate
              </button>
            </div>

            <p className="text-sm text-slate-700 leading-relaxed bg-emerald-50/60 border border-emerald-100 rounded-2xl p-4">
              {data.strategyNote}
            </p>

            <div className="space-y-3">
              {data.topSkills.map((item, idx) => (
                <div key={idx} className="rounded-2xl border border-slate-200 p-4 space-y-2 bg-white">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="font-bold text-slate-800">{item.skill}</h4>
                    <span className="px-2.5 py-1 rounded-full bg-blue-50 text-blue-700 text-xs font-bold border border-blue-100">
                      {item.matchingJobsCount} open {item.matchingJobsCount === 1 ? 'job' : 'jobs'}
                    </span>
                  </div>
                  <p className="text-sm text-slate-900">{item.reason}</p>
                  <p className="text-xs font-medium text-emerald-700 flex items-start gap-1.5 pt-1">
                    <CheckCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>Next step: {item.nextStep}</span>
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </SidePanel>
  );
}

/** Compact trigger badge for the CandidateDashboard sidebar. */
export function SkillRoiTriggerCard({
  jobsCount,
  onOpen,
}: {
  jobsCount: number;
  onOpen: () => void;
}) {
  return (
    <section className={cn('bg-gradient-to-br from-slate-900 to-slate-800 rounded-3xl p-6 text-white shadow-sm border border-slate-700')}>
      <div className="flex items-center gap-2 text-blue-300 text-xs font-bold uppercase tracking-wider">
        <Compass className="w-4 h-4" aria-hidden="true" />
        AI career help
      </div>
      <h2 className="text-lg font-bold mt-2">Which skill unlocks the most jobs?</h2>
      <p className="text-sm text-slate-300 mt-1.5 leading-relaxed">
        AI compares your skills with {jobsCount} open {jobsCount === 1 ? 'role' : 'roles'} to find the skills that would open the most jobs for you.
      </p>
      <button
        type="button"
        disabled={jobsCount === 0}
        onClick={onOpen}
        className={cn(aiButton, 'w-full mt-4 bg-white hover:bg-blue-50 text-slate-900 border-0')}
      >
        <Sparkles className="w-4 h-4 text-[#0085F7]" aria-hidden="true" />
        Find My Next Skill
      </button>
    </section>
  );
}
