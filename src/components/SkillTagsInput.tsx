import { useId, useState, type KeyboardEvent } from 'react';
import { Plus, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { skillKey } from '../lib/skills';

interface SkillTagsInputProps {
  id?: string;
  /** The skills as stored: names separated by commas. */
  value: string;
  onChange: (value: string) => void;
  /** Names offered while typing, so skills are spelt the same way everywhere. */
  suggestions: string[];
  placeholder?: string;
}

const split = (value: string) => value.split(',').map((s) => s.trim()).filter(Boolean);

/** Skills as small tags: type to see suggestions, press Enter or a comma to add, tap the cross to remove. */
export default function SkillTagsInput({ id, value, onChange, suggestions, placeholder = 'Type a skill' }: SkillTagsInputProps) {
  const listId = useId();
  const [text, setText] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const tags = split(value);
  const has = (name: string) => tags.some((t) => skillKey(t) === skillKey(name));

  const typed = text.trim();
  const matches = typed
    ? suggestions.filter((s) => !has(s) && s.toLowerCase().includes(typed.toLowerCase())).slice(0, 6)
    : [];

  const add = (raw: string) => {
    const name = raw.trim().replace(/,$/, '');
    // A name from the list is used as the list spells it.
    const known = suggestions.find((s) => skillKey(s) === skillKey(name));
    if (name && !has(name)) onChange([...tags, known ?? name].join(', '));
    setText('');
    setActive(0);
  };

  const remove = (name: string) => onChange(tags.filter((t) => t !== name).join(', '));

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      add(matches[active] ?? text);
    } else if (e.key === 'ArrowDown' && matches.length > 0) {
      e.preventDefault();
      setActive((a) => (a + 1) % matches.length);
    } else if (e.key === 'ArrowUp' && matches.length > 0) {
      e.preventDefault();
      setActive((a) => (a - 1 + matches.length) % matches.length);
    } else if (e.key === 'Backspace' && !text && tags.length > 0) {
      remove(tags[tags.length - 1]);
    } else if (e.key === 'Escape') {
      setOpen(false);
    }
  };

  return (
    <div className="relative">
      <div className="flex flex-wrap items-center gap-2 w-full px-3 py-2 bg-white border border-slate-200 rounded-xl focus-within:ring-2 focus-within:ring-[#0085F7]/20 focus-within:border-[#0085F7] transition-all">
        {tags.map((tag) => (
          <span key={tag} className="inline-flex items-center gap-1 rounded-lg bg-blue-50 border border-blue-100 pl-2.5 pr-1 py-0.5 text-sm font-bold text-blue-700">
            {tag}
            <button
              type="button"
              onClick={() => remove(tag)}
              aria-label={`Remove ${tag}`}
              title={`Remove ${tag}`}
              className="w-5 h-5 inline-flex items-center justify-center rounded-md hover:bg-blue-100 outline-none focus-visible:ring-2 focus-visible:ring-[#0085F7]/40"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </span>
        ))}
        <input
          id={id}
          type="text"
          value={text}
          role="combobox"
          aria-expanded={open && matches.length > 0}
          aria-controls={listId}
          aria-autocomplete="list"
          onChange={(e) => {
            const next = e.target.value;
            // A pasted list is split into tags straight away.
            if (next.includes(',')) {
              const parts = next.split(',');
              const last = parts.pop() ?? '';
              const added = parts.map((p) => p.trim()).filter((p) => p && !has(p));
              if (added.length) onChange([...tags, ...added].join(', '));
              setText(last);
            } else {
              setText(next);
            }
            setOpen(true);
            setActive(0);
          }}
          onKeyDown={onKeyDown}
          onFocus={() => setOpen(true)}
          onBlur={() => {
            setOpen(false);
            if (text.trim()) add(text);
          }}
          placeholder={tags.length === 0 ? placeholder : 'Add another skill'}
          className="flex-1 min-w-32 py-1 text-sm bg-transparent outline-none text-slate-900"
        />
      </div>
      {open && matches.length > 0 && (
        <ul id={listId} role="listbox" className="absolute z-30 mt-1 w-full max-w-sm bg-white rounded-xl border border-slate-200 shadow-lg py-1">
          {matches.map((m, i) => (
            <li
              key={m}
              role="option"
              aria-selected={i === active}
              // Chosen on mouse down, before the box loses focus.
              onMouseDown={(e) => {
                e.preventDefault();
                add(m);
              }}
              className={cn('flex items-center gap-2 px-3 py-2 text-sm cursor-pointer text-slate-900', i === active ? 'bg-blue-50 text-blue-700 font-bold' : 'hover:bg-slate-50')}
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              {m}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
