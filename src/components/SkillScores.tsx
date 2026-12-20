import { useRef } from 'react';
import { cn } from '@/lib/utils';

export interface SkillScore {
  name: string;
  /** 1 to 5 */
  score: number;
  primary?: boolean;
}

interface SkillScoresProps {
  skills: SkillScore[];
  selected: string;
  onSelect: (name: string) => void;
  /** Id of the tab panel that shows details for the selected skill. */
  panelId: string;
}

/** Skill scores as simple progress bars. Each row is a tab that opens its feedback. */
export default function SkillScores({ skills, selected, onSelect, panelId }: SkillScoresProps) {
  const tabs = useRef([] as (HTMLButtonElement | null)[]);

  const onKeyDown = (e: { key: string; preventDefault: () => void }, i: number) => {
    const last = skills.length - 1;
    const next =
      e.key === 'ArrowDown' ? (i === last ? 0 : i + 1)
      : e.key === 'ArrowUp' ? (i === 0 ? last : i - 1)
      : e.key === 'Home' ? 0
      : e.key === 'End' ? last
      : null;
    if (next === null) return;
    e.preventDefault();
    onSelect(skills[next].name);
    tabs.current[next]?.focus();
  };

  return (
    <div role="tablist" aria-label="Skills" aria-orientation="vertical" className="space-y-1">
      {skills.map((s, i) => {
        const active = s.name === selected;
        return (
          <button
            key={s.name}
            ref={(el) => { tabs.current[i] = el; }}
            id={`${panelId}-tab-${i}`}
            role="tab"
            type="button"
            aria-selected={active}
            aria-controls={panelId}
            tabIndex={active ? 0 : -1}
            onClick={() => onSelect(s.name)}
            onKeyDown={(e) => onKeyDown(e, i)}
            className={cn(
              'block w-full rounded-xl px-4 py-3 text-left transition-colors outline-none focus-visible:ring-3 focus-visible:ring-[#0085F7]/40',
              active ? 'bg-blue-50' : 'hover:bg-slate-50'
            )}
          >
            <span className="flex items-center justify-between gap-3 text-sm">
              <span className="flex flex-wrap items-center gap-2 font-bold text-slate-800">
                {s.name}
                {s.primary && <span className="rounded-md bg-blue-100 px-2 py-0.5 text-xs font-bold text-blue-700">Primary</span>}
              </span>
              <span className="shrink-0 text-slate-900"><span className="font-bold text-slate-800">{s.score}</span> / 5</span>
            </span>
            <span className={cn('mt-2 block h-2 overflow-hidden rounded-full', active ? 'bg-blue-100' : 'bg-slate-100')} aria-hidden="true">
              <span className="block h-full rounded-full bg-[#0085F7]" style={{ width: `${s.score * 20}%` }} />
            </span>
          </button>
        );
      })}
    </div>
  );
}
