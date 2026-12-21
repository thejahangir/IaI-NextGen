// Shared styles and small parts for the content of a SidePanel.

export const focusRing = 'outline-none focus-visible:ring-3 focus-visible:ring-[#0085F7]/40';
const button = `inline-flex items-center justify-center gap-2 min-h-9 py-1.5 px-4 rounded-xl text-sm font-bold transition-colors disabled:cursor-not-allowed aria-disabled:opacity-60 aria-disabled:cursor-not-allowed ${focusRing}`;
export const primaryButton = `${button} bg-[#0085F7] hover:bg-[#0085F7]/90 text-white shadow-sm shadow-[#0085F7]/20`;
export const secondaryButton = `${button} bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 disabled:text-slate-300 disabled:hover:bg-white`;
export const aiButton = `${button} bg-blue-50 hover:bg-blue-100 text-blue-600 border border-blue-100`;
export const textButton = `inline-flex items-center gap-1.5 rounded text-sm font-bold text-blue-600 hover:underline underline-offset-4 aria-disabled:text-slate-400 aria-disabled:no-underline ${focusRing}`;
export const field = 'block w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-base sm:text-sm leading-relaxed text-slate-700 outline-none transition-all focus:ring-2 focus:ring-[#0085F7]/20 focus:border-[#0085F7]';

/** Says what the AI is doing. Keep it mounted, so screen readers announce the change. */
export function PanelLoading({ show, text }: { show: boolean; text: string }) {
  return (
    <>
      <p role="status" className={show ? 'text-sm text-slate-900' : 'sr-only'}>{show ? text : ''}</p>
      {show && (
        <div className="mt-6 space-y-4 animate-pulse motion-reduce:animate-none" aria-hidden="true">
          <div className="h-6 w-24 rounded-lg bg-slate-100" />
          <div className="h-5 w-full rounded-lg bg-slate-100" />
          <div className="h-5 w-4/5 rounded-lg bg-slate-100" />
          <div className="h-28 w-full rounded-2xl bg-slate-50" />
        </div>
      )}
    </>
  );
}

export function PanelError({ error, onRetry }: { error: string; onRetry?: () => void }) {
  if (!error) return null;
  return (
    <div role="alert" className="rounded-2xl bg-red-50 border border-red-100 p-4">
      <p className="text-sm text-red-600">{error}</p>
      {onRetry && <button type="button" onClick={onRetry} className={`${secondaryButton} mt-3`}>Try Again</button>}
    </div>
  );
}

/** One titled list inside a <dl>. */
export function PointList({ title, className, points, empty }: { title: string; className: string; points: string[]; empty?: string }) {
  return (
    <div>
      <dt className={`font-bold ${className}`}>{title}</dt>
      {points.length > 0
        ? points.map((point, i) => <dd key={i} className="mt-1 text-slate-900">{point}</dd>)
        : <dd className="mt-1 text-slate-900">{empty}</dd>}
    </div>
  );
}
