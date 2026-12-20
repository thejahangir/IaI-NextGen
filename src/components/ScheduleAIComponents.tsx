import { useEffect, useState } from 'react';
import { Briefcase, CalendarClock, Check, CheckCircle2, Compass, Layers, RefreshCw, Sparkles, Wand2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { callAI, useAI } from '../lib/ai';
import { type Job } from '../lib/jobs';
import { field, PanelError, PanelLoading, primaryButton, secondaryButton, textButton } from './panelParts';
import { SearchableSelect } from './SearchableSelect';
import SidePanel from './SidePanel';

// ---- Shared types ----

export interface RecommendedStack {
  rationale: string;
  primarySkill: string;
  secondarySkills: string[];
}

export interface ScopeBlueprint {
  timeBreakdown: { segment: string; minutes: string; focus: string }[];
  sampleTopics: string[];
  tip: string;
}

export interface PrepRoadmap {
  summary: string;
  days: { dayLabel: string; focus: string; checklist: string[] }[];
}

const RECOMMEND_FALLBACK = 'Could not recommend a skill stack right now. Check your connection and try again.';
const PRESET_FALLBACK = 'Could not match skills for that role right now. Check your connection and try again.';
const SCOPE_FALLBACK = 'Could not preview the 60-minute scope right now. Check your connection and try again.';
const ROADMAP_FALLBACK = 'Could not build your countdown prep roadmap right now. Check your connection and try again.';

/** Sanitize AI-picked skills against the live catalog so dropdown values always stay valid. */
function normalizeStack(raw: RecommendedStack, availableSkills: string[]): RecommendedStack {
  const findExact = (target: string) =>
    availableSkills.find((s) => s.toLowerCase() === target.toLowerCase()) ??
    availableSkills.find((s) => s.toLowerCase().includes(target.toLowerCase()));

  const primarySkill = findExact(raw.primarySkill) ?? availableSkills[0] ?? '';
  const secondary = [...new Set(raw.secondarySkills.map(findExact).filter((s): s is string => Boolean(s) && s !== primarySkill))];
  for (const fallback of availableSkills) {
    if (secondary.length >= 3) break;
    if (fallback !== primarySkill && !secondary.includes(fallback)) secondary.push(fallback);
  }
  return {
    rationale: raw.rationale,
    primarySkill,
    secondarySkills: secondary.slice(0, 5),
  };
}

// ---- Feature 1 & 3: AI Optimal Stack Recommender + Role-Driven Booking Preset ----

export function ScheduleAIAssistantBar({
  designation,
  candidateSkills,
  availableSkills,
  pastScores,
  openJobs,
  onApplyStack,
}: {
  designation: string;
  candidateSkills: string[];
  availableSkills: string[];
  pastScores: { name: string; score: number }[];
  openJobs: Job[];
  onApplyStack: (primary: string, secondary: string[]) => void;
}) {
  const [mode, setMode] = useState<'none' | 'recommend' | 'role'>('none');
  const [recommendation, setRecommendation] = useState<RecommendedStack | null>(null);
  const [selectedJobId, setSelectedJobId] = useState('');
  const [customRole, setCustomRole] = useState('');
  const [applied, setApplied] = useState(false);

  const recAI = useAI(RECOMMEND_FALLBACK);
  const roleAI = useAI(PRESET_FALLBACK);

  const runRecommend = () => {
    setMode('recommend');
    setApplied(false);
    void recAI.run(async () => {
      const data = await callAI(
        {
          scheduleRecommend: {
            designation,
            candidateSkills: candidateSkills.slice(0, 20),
            availableSkills: availableSkills.slice(0, 55),
            pastScores: pastScores.slice(0, 10),
            openJobs: openJobs.slice(0, 15).map((j) => ({ title: j.jobTitle, skills: j.skills.slice(0, 15) })),
          },
        },
        RECOMMEND_FALLBACK
      );
      setRecommendation(normalizeStack(data.scheduleRecommend as RecommendedStack, availableSkills));
    });
  };

  const runRolePreset = () => {
    const job = openJobs.find((j) => j.id === selectedJobId);
    const roleTitle = job ? `${job.jobTitle} at ${job.company}` : customRole.trim();
    if (!roleTitle) return;
    setApplied(false);
    void roleAI.run(async () => {
      const data = await callAI(
        {
          scheduleRolePreset: {
            roleTitle: roleTitle.slice(0, 150),
            jobSkills: job ? job.skills.slice(0, 20) : candidateSkills.slice(0, 15),
            availableSkills: availableSkills.slice(0, 55),
          },
        },
        PRESET_FALLBACK
      );
      setRecommendation(normalizeStack(data.scheduleRolePreset as RecommendedStack, availableSkills));
    });
  };

  const activeError = mode === 'recommend' ? recAI.error : mode === 'role' ? roleAI.error : '';
  const activeLoading = recAI.loading || roleAI.loading;

  return (
    <div className="rounded-2xl border border-blue-200/70 bg-gradient-to-br from-blue-50/60 via-white to-indigo-50/40 p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-[#0085F7] flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
            Gemini Stack Assistants
          </p>
          <p className="text-sm font-medium text-slate-600 mt-0.5">
            Let AI choose your highest-impact skill stack or match skills to a specific open job.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={activeLoading || availableSkills.length < 4}
            onClick={runRecommend}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0085F7] hover:bg-[#0085F7]/90 text-white text-xs font-bold shadow-sm shadow-[#0085F7]/20 transition-colors disabled:opacity-50"
          >
            <Wand2 className="w-3.5 h-3.5" aria-hidden="true" />
            Recommend best stack
          </button>
          <button
            type="button"
            onClick={() => {
              setMode((prev) => (prev === 'role' ? 'none' : 'role'));
              setApplied(false);
            }}
            className={cn(
              'inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border transition-colors',
              mode === 'role'
                ? 'bg-indigo-600 text-white border-indigo-600'
                : 'bg-white hover:bg-slate-50 text-slate-700 border-slate-200'
            )}
          >
            <Briefcase className="w-3.5 h-3.5" aria-hidden="true" />
            Prepare for target job
          </button>
        </div>
      </div>

      {mode === 'role' && (
        <div className="rounded-xl bg-white border border-slate-200/80 p-4 space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {openJobs.length > 0 && (
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Pick an open job on IamInterviewed</label>
                <SearchableSelect
                  options={openJobs.map((j) => ({ value: j.id, label: `${j.jobTitle} — ${j.company}` }))}
                  value={selectedJobId}
                  onChange={(val) => {
                    setSelectedJobId(val);
                    if (val) setCustomRole('');
                  }}
                  placeholder="Search open jobs..."
                />
              </div>
            )}
            <div className={openJobs.length > 0 ? '' : 'md:col-span-2'}>
              <label htmlFor="target-role-preset" className="block text-xs font-bold text-slate-600 mb-1">
                Or enter any target role title
              </label>
              <input
                id="target-role-preset"
                type="text"
                value={customRole}
                onChange={(e) => {
                  setCustomRole(e.target.value);
                  if (e.target.value) setSelectedJobId('');
                }}
                placeholder="e.g. Senior Frontend Engineer"
                className={field}
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              disabled={roleAI.loading || (!selectedJobId && !customRole.trim()) || availableSkills.length < 4}
              onClick={runRolePreset}
              className={primaryButton}
            >
              <Sparkles className="w-4 h-4" aria-hidden="true" />
              {roleAI.loading ? 'Matching role skills...' : 'Match Skills to Role'}
            </button>
          </div>
        </div>
      )}

      <PanelLoading
        show={activeLoading}
        text={mode === 'role' ? 'Mapping target role requirements to evaluation skills...' : 'Analyzing your scores, profile, and live jobs...'}
      />
      {!activeLoading && activeError && (
        <PanelError error={activeError} onRetry={mode === 'role' ? runRolePreset : runRecommend} />
      )}

      {recommendation && !activeLoading && mode !== 'none' && (
        <div className="rounded-xl bg-white border border-emerald-200/80 p-4 space-y-3 shadow-sm">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <p className="text-xs font-bold uppercase tracking-wider text-emerald-700 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
              {mode === 'role' ? 'Role-Targeted Stack Ready' : 'Optimal Stack Recommendation'}
            </p>
            <button
              type="button"
              onClick={() => {
                onApplyStack(recommendation.primarySkill, recommendation.secondarySkills);
                setApplied(true);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors self-start sm:self-auto"
            >
              <Check className="w-3.5 h-3.5" aria-hidden="true" />
              {applied ? 'Applied to form!' : 'Apply this stack'}
            </button>
          </div>
          <p className="text-sm text-slate-600 leading-relaxed">{recommendation.rationale}</p>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <span className="px-3 py-1 rounded-lg bg-[#0085F7] text-white text-xs font-bold">
              Primary: {recommendation.primarySkill}
            </span>
            {recommendation.secondarySkills.map((sk) => (
              <span key={sk} className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 text-xs font-semibold">
                {sk}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ---- Feature 2: AI Interview Scope & Round Blueprint Preview ----

export function ScopeBlueprintPanel({
  open,
  onOpenChange,
  primarySkill,
  secondarySkills,
  designation,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  primarySkill: string;
  secondarySkills: string[];
  designation: string;
}) {
  const [data, setData] = useState<ScopeBlueprint | null>(null);
  const { loading, error, run } = useAI(SCOPE_FALLBACK);
  const key = `${primarySkill}|${secondarySkills.join(',')}`;

  const load = () => {
    if (!primarySkill) return;
    void run(async () => {
      const res = await callAI(
        {
          scheduleScope: {
            primarySkill,
            secondarySkills: secondarySkills.filter(Boolean).slice(0, 6),
            designation,
          },
        },
        SCOPE_FALLBACK
      );
      setData(res.scheduleScope as ScopeBlueprint);
    });
  };

  useEffect(() => {
    setData(null);
    if (open && primarySkill) load();
  }, [open, key]);

  return (
    <SidePanel open={open} onOpenChange={onOpenChange} title="60-Min Interview Blueprint" icon={Layers}>
      <div className="flex-1 overflow-y-auto p-6 space-y-6" aria-busy={loading}>
        <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-4">
          <p className="text-xs font-bold uppercase tracking-wider text-blue-600">Selected Scope</p>
          <p className="text-base font-bold text-slate-800 mt-1">{primarySkill}</p>
          {secondarySkills.filter(Boolean).length > 0 && (
            <p className="text-xs text-slate-500 mt-1">+ {secondarySkills.filter(Boolean).join(', ')}</p>
          )}
        </div>

        <PanelLoading show={loading} text="Mapping your 60-minute evaluation structure..." />
        {!loading && <PanelError error={error} onRetry={load} />}

        {data && !loading && (
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">Time Allocation</h4>
              <button type="button" onClick={load} className={textButton}>
                <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                Refresh
              </button>
            </div>

            <div className="space-y-3">
              {data.timeBreakdown.map((blk, i) => (
                <div key={i} className="rounded-2xl border border-slate-200 p-4 bg-white space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-sm text-slate-800">{blk.segment}</span>
                    <span className="px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 text-xs font-bold">{blk.minutes}</span>
                  </div>
                  <p className="text-sm text-slate-600">{blk.focus}</p>
                </div>
              ))}
            </div>

            <div className="space-y-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">Sample Focus Areas</h4>
              <ul className="space-y-2 text-sm text-slate-700">
                {data.sampleTopics.map((topic, idx) => (
                  <li key={idx} className="flex items-start gap-2 bg-slate-50 rounded-xl p-3 border border-slate-100">
                    <Compass className="w-4 h-4 text-[#0085F7] shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{topic}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-2xl bg-emerald-50/60 border border-emerald-100 p-4">
              <p className="text-xs font-bold uppercase tracking-wider text-emerald-700 mb-1">Pro Execution Tip</p>
              <p className="text-sm text-slate-700 leading-relaxed">{data.tip}</p>
            </div>

            <button type="button" onClick={() => onOpenChange(false)} className={`${secondaryButton} w-full`}>
              Close Blueprint
            </button>
          </div>
        )}
      </div>
    </SidePanel>
  );
}

// ---- Feature 4: Post-Booking Countdown Prep Roadmap ----

export function BookedPrepRoadmap({
  primarySkill,
  skills,
  daysUntil,
}: {
  primarySkill: string;
  skills: string[];
  daysUntil: number;
}) {
  const [roadmap, setRoadmap] = useState<PrepRoadmap | null>(null);
  const { loading, error, run } = useAI(ROADMAP_FALLBACK);

  const generate = () => {
    void run(async () => {
      const data = await callAI(
        {
          scheduleRoadmap: {
            primarySkill,
            skills: skills.slice(0, 6),
            daysUntil: Math.max(1, Math.min(60, daysUntil)),
          },
        },
        ROADMAP_FALLBACK
      );
      setRoadmap(data.scheduleRoadmap as PrepRoadmap);
    });
  };

  useEffect(() => {
    generate();
  }, []);

  return (
    <section className="w-full max-w-2xl bg-white rounded-3xl border border-blue-200/70 shadow-sm p-6 sm:p-8 text-left space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-50 text-[#0085F7] flex items-center justify-center border border-blue-100 shrink-0">
            <CalendarClock className="w-5 h-5" aria-hidden="true" />
          </div>
          <div>
            <h3 className="text-lg font-bold text-slate-800">
              AI Countdown Prep Roadmap ({daysUntil} {daysUntil === 1 ? 'day' : 'days'} to go)
            </h3>
            <p className="text-xs text-slate-500">Personalized plan leading up to your {primarySkill} round</p>
          </div>
        </div>
        {!loading && roadmap && (
          <button type="button" onClick={generate} className={textButton}>
            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
            Regenerate
          </button>
        )}
      </div>

      <PanelLoading show={loading} text="Creating your countdown roadmap to interview day..." />
      {!loading && <PanelError error={error} onRetry={generate} />}

      {roadmap && !loading && (
        <div className="space-y-4">
          <p className="text-sm text-slate-700 bg-blue-50/50 border border-blue-100 rounded-2xl p-4 leading-relaxed">
            {roadmap.summary}
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {roadmap.days.map((d, i) => (
              <div key={i} className="rounded-2xl border border-slate-200 p-4 space-y-2 bg-slate-50/40">
                <span className="inline-block px-2.5 py-0.5 rounded-md bg-blue-100/80 text-blue-700 text-xs font-bold">
                  {d.dayLabel}
                </span>
                <h4 className="font-bold text-sm text-slate-800">{d.focus}</h4>
                <ul className="space-y-1.5 text-xs text-slate-600">
                  {d.checklist.map((item, j) => (
                    <li key={j} className="flex items-start gap-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
