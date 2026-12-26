import { useCallback, useEffect, useRef, useState } from "react";
import { Trash2, Undo2 } from "lucide-react";

const WAIT_MS = 6000;

type Pending = { id: string; label: string; commit: () => Promise<boolean>; timer: number };

/**
 * Delete with a chance to undo. The item is hidden at once and really deleted after a few seconds,
 * unless the person presses Undo. If the delete fails, the item comes back with an error message.
 */
export function useUndoDelete(onError?: (text: string) => void) {
  const [hidden, setHidden] = useState<string[]>([]);
  const [last, setLast] = useState<{ id: string; label: string } | null>(null);
  const pending = useRef(new Map<string, Pending>());

  const run = useCallback(
    async (p: Pending) => {
      pending.current.delete(p.id);
      const ok = await p.commit().catch(() => false);
      if (!ok) {
        setHidden((h) => h.filter((x) => x !== p.id));
        onError?.(`Could not delete ${p.label}. Please try again.`);
      }
      setLast((l) => (l?.id === p.id ? null : l));
    },
    [onError]
  );

  const remove = useCallback(
    (id: string, label: string, commit: () => Promise<boolean>) => {
      setHidden((h) => [...h, id]);
      setLast({ id, label });
      const p: Pending = { id, label, commit, timer: 0 };
      p.timer = window.setTimeout(() => void run(p), WAIT_MS);
      pending.current.set(id, p);
    },
    [run]
  );

  const undo = useCallback((id: string) => {
    const p = pending.current.get(id);
    if (p) window.clearTimeout(p.timer);
    pending.current.delete(id);
    setHidden((h) => h.filter((x) => x !== id));
    setLast((l) => (l?.id === id ? null : l));
  }, []);

  // Leaving the page does the deletes that are still waiting.
  useEffect(() => {
    const map = pending.current;
    return () => {
      map.forEach((p) => {
        window.clearTimeout(p.timer);
        void p.commit();
      });
      map.clear();
    };
  }, []);

  const isHidden = useCallback((id: string) => hidden.includes(id), [hidden]);

  const toast = last ? (
    <div
      role="status"
      className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[130] flex items-center gap-3 bg-slate-900 text-white pl-4 pr-2 py-2 rounded-2xl shadow-xl max-w-[92vw]"
    >
      <span className="text-sm truncate">Deleted {last.label}.</span>
      <button
        type="button"
        onClick={() => undo(last.id)}
        className="min-h-7 py-1 px-3 text-xs inline-flex items-center gap-1 rounded-xl font-bold bg-white/15 hover:bg-white/25 transition-colors"
      >
        <Undo2 className="w-3.5 h-3.5" aria-hidden="true" /> Undo
      </button>
    </div>
  ) : null;

  return { remove, undo, isHidden, toast };
}

/** A delete button that asks "Delete?" in place instead of a browser pop-up. */
export function ConfirmDeleteButton({ label, onConfirm, small = false }: { label: string; onConfirm: () => void; small?: boolean }) {
  const [asking, setAsking] = useState(false);
  useEffect(() => {
    if (!asking) return;
    const t = window.setTimeout(() => setAsking(false), 5000);
    return () => window.clearTimeout(t);
  }, [asking]);

  if (asking) {
    return (
      <span className="inline-flex items-center gap-1" role="group" aria-label={`Delete ${label}?`}>
        <span className="text-xs font-bold text-rose-700 px-1">Delete?</span>
        <button
          type="button"
          autoFocus
          onClick={() => {
            setAsking(false);
            onConfirm();
          }}
          className="min-h-7 py-1 px-3 text-xs rounded-xl font-bold bg-rose-600 text-white hover:bg-rose-700 transition-colors"
        >
          Yes
        </button>
        <button
          type="button"
          onClick={() => setAsking(false)}
          className="min-h-7 py-1 px-3 text-xs rounded-xl font-bold bg-slate-100 text-slate-900 hover:bg-slate-200 transition-colors"
        >
          No
        </button>
      </span>
    );
  }
  return (
    <button
      type="button"
      onClick={() => setAsking(true)}
      aria-label={`Delete ${label}`}
      title="Delete"
      className={`${small ? "w-7 h-7" : "w-9 h-9"} inline-flex items-center justify-center rounded-xl text-rose-600 hover:bg-rose-50 transition-colors`}
    >
      <Trash2 className="w-4 h-4" aria-hidden="true" />
    </button>
  );
}
