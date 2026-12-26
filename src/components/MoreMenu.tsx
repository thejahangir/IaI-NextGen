import { useEffect, useRef, useState, type ElementType } from "react";
import { ChevronDown } from "lucide-react";

export interface MoreItem {
  label: string;
  icon: ElementType;
  onClick: () => void;
  /** Red text, for actions like Escalate or Delete. */
  danger?: boolean;
  hidden?: boolean;
}

/** A small "More" button that opens a list of less-used actions. Closes on a click outside or Escape. */
export function MoreMenu({ items, label = "More", align = "right", up = true, small = false }: { items: MoreItem[]; label?: string; align?: "left" | "right"; /** Open above the button (default) or below it. */ up?: boolean; /** The 28px button size. */ small?: boolean }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const shown = items.filter((i) => !i.hidden);

  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", away);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);

  if (shown.length === 0) return null;
  return (
    <div ref={box} className="relative shrink-0">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className={`${small ? "min-h-7 py-1 px-3 text-xs" : "min-h-9 py-1.5 px-4 text-sm"} inline-flex items-center gap-1.5 rounded-xl font-bold border border-slate-200 bg-white text-slate-900 hover:bg-slate-50 transition-colors`}
      >
        {label}
        <ChevronDown className={`w-4 h-4 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden="true" />
      </button>
      {open && (
        <div role="menu" className={`absolute z-30 ${up ? "bottom-full mb-1" : "top-full mt-1"} ${align === "right" ? "right-0" : "left-0"} min-w-[190px] bg-white rounded-xl border border-slate-200 shadow-lg py-1`}>
          {shown.map((i) => (
            <button
              key={i.label}
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                i.onClick();
              }}
              className={`w-full flex items-center gap-2.5 px-3 py-2 text-sm font-medium text-left hover:bg-slate-50 transition-colors ${i.danger ? "text-rose-600" : "text-slate-900"}`}
            >
              <i.icon className="w-4 h-4 shrink-0" aria-hidden="true" />
              {i.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
