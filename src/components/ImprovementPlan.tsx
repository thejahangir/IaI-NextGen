import { useEffect, useState } from 'react';
import { RefreshCw, TrendingUp } from 'lucide-react';
import { cn } from '@/lib/utils';
import { callAI, useAI } from '../lib/ai';
import { useAuth } from '../lib/auth';
import type { PrepSkill } from './InterviewPrep';
import { focusRing, PanelError, PanelLoading, textButton } from './panelParts';
import SidePanel from './SidePanel';

const FALLBACK = 'Could not create your plan. Check your connection and try again.';

interface Week {
  skill: string;
  focus: string;
  tasks: string[];
}

interface SavedPlan {
  weeks: Week[];
  /** Finished tasks, as "week-task" numbers. */
  done: string[];
}

// Kept in this browser for each signed-in user, because a plan lasts four weeks.
const storageKey = (userId: string) => `iai-plan-${userId}`;

function readSaved(userId: string): SavedPlan | null {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey(userId)) ?? 'null');
    return Array.isArray(saved?.weeks) && Array.isArray(saved.done) ? saved : null;
  } catch {
    return null;
  }
}

/** Side panel: a four-week plan made from interviewer feedback. AI writes it the first time it opens. */
export default function ImprovementPlan({ open, onOpenChange, skills }: { open: boolean; onOpenChange: (open: boolean) => void; skills: PrepSkill[] }) {
  const userId = useAuth().user?.id ?? '';
  const [plan, setPlan] = useState(() => readSaved(userId));
  const { loading, error, run } = useAI(FALLBACK);

  const save = (next: SavedPlan) => {
    setPlan(next);
    try {
      localStorage.setItem(storageKey(userId), JSON.stringify(next));
    } catch {
      // Storage is blocked: the plan lasts until the page is reloaded.
    }
  };

  const create = () =>
    run(async () => {
      const { plan: weeks } = await callAI({ plan: { skills } }, FALLBACK);
      save({ weeks, done: [] });
    });

  useEffect(() => {
    if (open && !plan && !error) create();
  }, [open]);

  const toggle = (id: string) => plan && save({ ...plan, done: plan.done.includes(id) ? plan.done.filter((d) => d !== id) : [...plan.done, id] });
  const total = plan?.weeks.reduce((sum, w) => sum + w.tasks.length, 0) ?? 0;

  return (
    <SidePanel open={open} onOpenChange={onOpenChange} title="My improvement plan" icon={TrendingUp}>
      <div className="flex-1 overflow-y-auto p-6" aria-busy={loading}>
        <PanelLoading show={loading} text="Writing your plan. This can take up to a minute." />
        {!loading && <PanelError error={error} onRetry={create} />}

        {plan && !loading && (
          <div className={error ? 'mt-6' : undefined}>
            <div className="flex items-center justify-between gap-4">
              <p className="text-sm font-bold text-slate-900">{plan.done.length} of {total} tasks done</p>
              <button
                type="button"
                onClick={() => {
                  if (plan.done.length === 0 || window.confirm('A new plan replaces this one and clears your ticked tasks. Continue?')) create();
                }}
                className={textButton}
              >
                <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                New Plan
              </button>
            </div>
            <div className="mt-3 h-1.5 rounded-full bg-slate-100 overflow-hidden" aria-hidden="true">
              <div className="h-full rounded-full bg-[#0085F7] transition-all motion-reduce:transition-none" style={{ width: `${total ? (plan.done.length / total) * 100 : 0}%` }} />
            </div>

            <ol className="mt-6 space-y-4">
              {plan.weeks.map((week, w) => (
                <li key={w} className="rounded-2xl border border-slate-200 p-5">
                  <h3 className="font-bold">Week {w + 1}: {week.focus}</h3>
                  <p className="text-sm text-slate-900">{week.skill}</p>
                  <div className="mt-2">
                    {week.tasks.map((task, t) => {
                      const id = `${w}-${t}`;
                      const done = plan.done.includes(id);
                      return (
                        <label key={id} className="flex cursor-pointer items-start gap-3 py-2 text-sm leading-relaxed">
                          <input type="checkbox" checked={done} onChange={() => toggle(id)} className={cn('mt-0.5 w-5 h-5 shrink-0 rounded accent-[#0085F7]', focusRing)} />
                          <span className={done ? 'text-slate-900 line-through' : 'text-slate-700'}>{task}</span>
                        </label>
                      );
                    })}
                  </div>
                </li>
              ))}
            </ol>
          </div>
        )}
      </div>
      {plan && !loading && (
        <p className="border-t border-slate-200/60 bg-slate-50 p-4 text-center text-xs text-slate-900 shrink-0">Written by AI from your interviewers' feedback. Saved in this browser.</p>
      )}
    </SidePanel>
  );
}
