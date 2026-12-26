import { useEffect, useState } from 'react';
import { Check, Copy, Mic, Sparkles, Target } from 'lucide-react';
import { cn } from '@/lib/utils';
import { callAI, useAI } from '../lib/ai';
import { mySkills } from '../lib/candidateSkills';
import { useProfile } from '../lib/profile';
import { field, PanelError, PanelLoading, primaryButton } from './panelParts';

interface PitchScript {
  tone: string;
  script: string;
}

interface StarStory {
  situation: string;
  task: string;
  action: string;
  result: string;
  metricPrompts: string[];
  answersQuestions: string[];
}

const PITCH_FALLBACK = 'Could not generate intro scripts right now. Check your connection and try again.';
const STAR_FALLBACK = 'Could not write your story right now. Check your connection and try again.';

/** Interactive Gemini Pitch Builder & Work story Coach embedded in Interview Tips. */
export default function InterviewTipsCoach() {
  const { profile } = useProfile();
  const [tab, setTab] = useState<'pitch' | 'star'>('pitch');

  // Pitch builder state
  const [targetRole, setTargetRole] = useState(profile?.designation || 'Senior Software Engineer');
  const [scripts, setScripts] = useState<PitchScript[]>([]);
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);
  const pitchAI = useAI(PITCH_FALLBACK);

  // STAR story refiner state
  const [targetSkill, setTargetSkill] = useState(profile?.primarySkill || 'Problem Solving');
  const [notes, setNotes] = useState('');
  const [star, setStar] = useState<StarStory | null>(null);
  const starAI = useAI(STAR_FALLBACK);

  useEffect(() => {
    if (profile?.designation && targetRole === 'Senior Software Engineer') {
      setTargetRole(profile.designation);
    }
    if (profile?.primarySkill && targetSkill === 'Problem Solving') {
      setTargetSkill(profile.primarySkill);
    }
  }, [profile?.designation, profile?.primarySkill]);

  const handleGeneratePitch = () => {
    if (!targetRole.trim()) return;
    void pitchAI.run(async () => {
      const data = await callAI(
        {
          pitch: {
            targetRole: targetRole.trim(),
            designation: profile?.designation ?? '',
            experience: profile?.experience ?? '',
            primarySkill: profile?.primarySkill ?? '',
            skills: mySkills(profile).slice(0, 20),
          },
        },
        PITCH_FALLBACK
      );
      setScripts(data.pitch?.scripts ?? []);
    });
  };

  const handleRefineStar = () => {
    if (!notes.trim()) return;
    void starAI.run(async () => {
      const data = await callAI(
        {
          starCoach: {
            notes: notes.trim(),
            targetSkill: targetSkill.trim(),
          },
        },
        STAR_FALLBACK
      );
      setStar(data.starCoach ?? null);
    });
  };

  const copyScript = async (idx: number, text: string) => {
    if (typeof navigator === 'undefined' || !navigator.clipboard) return;
    await navigator.clipboard.writeText(text);
    setCopiedIdx(idx);
    setTimeout(() => setCopiedIdx(null), 1800);
  };

  return (
    <section className="rounded-3xl border border-blue-200/70 bg-gradient-to-br from-blue-50/70 via-white to-indigo-50/50 p-6 md:p-8 shadow-sm space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200/70 pb-5">
        <div>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-100/80 text-brand-strong text-xs font-bold uppercase tracking-wider">
            <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
            Coach
          </span>
          <h2 className="text-2xl font-bold font-heading text-slate-900 mt-2">
            Practise your introduction and your work stories
          </h2>
          <p className="text-sm text-slate-900 mt-1">
            Get a 60-second introduction made from your profile, or turn rough notes about your work into a clear story: the situation, your task, what you did and the result.
          </p>
        </div>

        <div className="flex p-1 bg-slate-100 rounded-xl border border-slate-200/80 self-start shrink-0">
          <button
            type="button"
            onClick={() => setTab('pitch')}
            className={cn(
              'min-h-9 py-1.5 px-4 text-sm rounded-lg font-bold transition-all inline-flex items-center gap-2',
              tab === 'pitch' ? 'bg-white text-brand-strong shadow-sm' : 'text-slate-900 hover:text-brand-strong'
            )}
          >
            <Mic className="w-4 h-4" />
            60-Second Introduction
          </button>
          <button
            type="button"
            onClick={() => setTab('star')}
            className={cn(
              'min-h-9 py-1.5 px-4 text-sm rounded-lg font-bold transition-all inline-flex items-center gap-2',
              tab === 'star' ? 'bg-white text-brand-strong shadow-sm' : 'text-slate-900 hover:text-brand-strong'
            )}
          >
            <Target className="w-4 h-4" />
            Turn Notes into a Clear Story
          </button>
        </div>
      </div>

      {tab === 'pitch' ? (
        <div className="space-y-5" aria-busy={pitchAI.loading}>
          <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-end">
            <div className="flex-1">
              <label htmlFor="pitch-target-role" className="block text-sm font-bold text-slate-700 mb-1.5">
                Target job title for your intro
              </label>
              <input
                id="pitch-target-role"
                type="text"
                value={targetRole}
                onChange={(e) => setTargetRole(e.target.value)}
                placeholder="e.g. Senior React Engineer"
                className={field}
              />
            </div>
            <button
              type="button"
              disabled={pitchAI.loading || !targetRole.trim()}
              onClick={handleGeneratePitch}
              className={`${primaryButton} shrink-0`}
            >
              <Sparkles className="w-4 h-4" aria-hidden="true" />
              {pitchAI.loading ? 'Drafting Scripts...' : 'Generate 3 Intro Scripts'}
            </button>
          </div>

          <PanelLoading show={pitchAI.loading} text="Writing 3 short introductions for you..." />
          {!pitchAI.loading && <PanelError error={pitchAI.error} onRetry={handleGeneratePitch} />}

          {scripts.length > 0 && !pitchAI.loading && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {scripts.map((item, idx) => (
                <div key={idx} className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col justify-between gap-4 shadow-sm">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700 text-xs font-bold">{item.tone}</span>
                      <button
                        type="button"
                        onClick={() => void copyScript(idx, item.script)}
                        className="inline-flex items-center gap-1 text-xs font-bold text-slate-900 hover:text-blue-600"
                      >
                        {copiedIdx === idx ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                        {copiedIdx === idx ? 'Copied' : 'Copy'}
                      </button>
                    </div>
                    <p className="text-sm text-slate-700 leading-relaxed">{item.script}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-5" aria-busy={starAI.loading}>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-1">
              <label htmlFor="star-skill" className="block text-sm font-bold text-slate-700 mb-1.5">
                Skill or topic
              </label>
              <input
                id="star-skill"
                type="text"
                value={targetSkill}
                onChange={(e) => setTargetSkill(e.target.value)}
                placeholder="e.g. Solving a disagreement in the team"
                className={field}
              />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="star-notes" className="block text-sm font-bold text-slate-700 mb-1.5">
                Rough notes about your project or challenge
              </label>
              <textarea
                id="star-notes"
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g. Our checkout page became slow during a big sale. I found the cause, fixed it, and errors dropped..."
                className={`${field} resize-y`}
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              disabled={starAI.loading || !notes.trim()}
              onClick={handleRefineStar}
              className={primaryButton}
            >
              <Sparkles className="w-4 h-4" aria-hidden="true" />
              {starAI.loading ? 'Structuring Story...' : 'Turn My Notes into a Story'}
            </button>
          </div>

          <PanelLoading show={starAI.loading} text="Turning your notes into a clear story..." />
          {!starAI.loading && <PanelError error={starAI.error} onRetry={handleRefineStar} />}

          {star && !starAI.loading && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {[
                  { label: 'Situation', text: star.situation, badge: 'bg-slate-100 text-slate-700' },
                  { label: 'Task', text: star.task, badge: 'bg-blue-50 text-blue-700' },
                  { label: 'Action', text: star.action, badge: 'bg-indigo-50 text-indigo-700' },
                  { label: 'Result', text: star.result, badge: 'bg-emerald-50 text-emerald-700' },
                ].map((block) => (
                  <div key={block.label} className="bg-white rounded-2xl border border-slate-200 p-4 space-y-1.5">
                    <span className={cn('inline-block px-2.5 py-0.5 rounded-md text-xs font-bold uppercase tracking-wider', block.badge)}>
                      {block.label}
                    </span>
                    <p className="text-sm text-slate-700 leading-relaxed">{block.text}</p>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="bg-amber-50/70 border border-amber-200/70 rounded-2xl p-4">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-amber-800 mb-2">Numbers to add to make it stronger</h4>
                  <ul className="space-y-1 text-sm text-slate-700 list-disc pl-4">
                    {star.metricPrompts.map((m, i) => <li key={i}>{m}</li>)}
                  </ul>
                </div>
                <div className="bg-white border border-slate-200 rounded-2xl p-4">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-900 mb-2">Interview questions this story answers</h4>
                  <ul className="space-y-1 text-sm text-slate-700 list-disc pl-4">
                    {star.answersQuestions.map((q, i) => <li key={i}>{q}</li>)}
                  </ul>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
