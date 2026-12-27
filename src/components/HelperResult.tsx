import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Loader2, PanelRightOpen, RotateCw, type LucideIcon } from 'lucide-react';
import SidePanel from './SidePanel';
import { PanelError, focusRing } from './panelParts';

/** A helper card: a small tile. Its answer opens in a panel on the right (see HelperResult). */
export const card = '@container bg-white rounded-2xl border border-border/50 shadow-sm p-4 space-y-3';

/** The top of a helper card: icon, title, a short note, and its buttons. */
export function CardHead({ id, icon: Icon, title, note, children }: { id: string; icon: LucideIcon; title: string; note: ReactNode; children?: ReactNode }) {
  return (
    <div className="flex flex-col @md:flex-row @md:items-center justify-between gap-3">
      <div className="flex items-start gap-3 min-w-0">
        <span className="w-9 h-9 shrink-0 rounded-xl bg-brand/10 text-brand-strong flex items-center justify-center" aria-hidden="true">
          <Icon className="w-4 h-4" />
        </span>
        <div className="min-w-0">
          <h3 id={id} className="text-sm font-bold text-slate-900">{title}</h3>
          <p className="text-xs text-slate-900 mt-0.5 line-clamp-2" title={typeof note === 'string' ? note : undefined}>{note}</p>
        </div>
      </div>
      {children && <div className="flex flex-wrap items-center gap-2 shrink-0 @md:justify-end">{children}</div>}
    </div>
  );
}

const smallPlain = `min-h-7 py-1 px-3 text-xs inline-flex items-center justify-center gap-1.5 bg-white hover:bg-slate-50 border border-slate-200 text-slate-900 rounded-xl font-bold transition-colors shrink-0 ${focusRing}`;
const regularPlain = `min-h-9 py-1.5 px-4 text-sm inline-flex items-center justify-center gap-2 bg-white hover:bg-slate-50 border border-slate-200 text-slate-900 rounded-xl font-bold transition-colors disabled:opacity-60 ${focusRing}`;
const regularBlue = `min-h-9 py-1.5 px-4 text-sm inline-flex items-center justify-center gap-2 bg-brand hover:bg-brand/90 text-white rounded-xl font-bold transition-colors disabled:opacity-60 ${focusRing}`;

/**
 * The answer of a helper card, shown in a panel on the right instead of inside the card.
 * The panel opens when the helper starts working and can be closed at any time.
 * Once closed, the card keeps a small "See Result" button to open it again without asking again.
 */
export function HelperResult({
  title,
  icon,
  loading,
  error,
  ready,
  onAgain,
  againLabel = 'Check Again',
  busyText = 'Working on it...',
  children,
}: {
  title: string;
  icon: LucideIcon;
  loading: boolean;
  error?: string;
  /** True when there is an answer to show. */
  ready: boolean;
  onAgain?: () => void;
  againLabel?: string;
  busyText?: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const wasLoading = useRef(loading);
  useEffect(() => {
    // Open as soon as the person asks, so they see it working.
    if (loading && !wasLoading.current) setOpen(true);
    wasLoading.current = loading;
  }, [loading]);

  return (
    <>
      {(ready || error) && !open && !loading && (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {error ? (
            <p role="alert" className="font-medium text-rose-600">{error}</p>
          ) : (
            <p className="font-medium text-emerald-700 dark:text-emerald-400">Your result is ready.</p>
          )}
          <button type="button" onClick={() => setOpen(true)} className={smallPlain}>
            <PanelRightOpen className="w-3.5 h-3.5" aria-hidden="true" />
            See Result
          </button>
        </div>
      )}
      <SidePanel open={open} onOpenChange={setOpen} title={title} icon={icon}>
        <div className="flex-1 overflow-y-auto p-6 space-y-4 text-sm">
          {loading && (
            <p role="status" className="flex items-center gap-2 text-slate-900">
              <Loader2 className="w-4 h-4 animate-spin text-brand-strong" aria-hidden="true" />
              {busyText}
            </p>
          )}
          {!loading && <PanelError error={error ?? ''} onRetry={onAgain} />}
          {!loading && !error && ready && children}
        </div>
        <div className="shrink-0 border-t border-slate-200/60 px-6 py-4 flex flex-wrap gap-2 justify-end">
          <button type="button" onClick={() => setOpen(false)} className={regularPlain}>
            Close
          </button>
          {onAgain && (
            <button type="button" onClick={onAgain} disabled={loading} className={regularBlue}>
              <RotateCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
              {againLabel}
            </button>
          )}
        </div>
      </SidePanel>
    </>
  );
}
