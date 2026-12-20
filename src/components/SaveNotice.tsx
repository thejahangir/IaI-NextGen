import { useEffect, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, X } from 'lucide-react';
import { useLocation } from 'react-router-dom';
import { dismissSaveProblem, onSaveProblem, saveProblem } from '../../lib/saves';

/** Says that something was not saved, and why. Sits above open windows and stays until it is closed. */
export default function SaveNotice() {
  const problem = useSyncExternalStore(onSaveProblem, saveProblem);
  const { pathname } = useLocation();
  useEffect(() => {
    dismissSaveProblem();
  }, [pathname]);

  return createPortal(
    <div role="alert" className="pointer-events-none fixed inset-x-4 top-4 z-[2000] flex justify-center">
      {problem && (
        <div className="pointer-events-auto flex w-full max-w-md items-start gap-3 rounded-xl border border-red-200 bg-white p-4 text-left shadow-2xl">
          <span className="rounded-lg bg-red-50 p-2 text-red-600">
            <AlertTriangle className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold text-slate-900">{problem.title}</p>
            <p className="mt-0.5 break-words text-sm text-slate-600">{problem.text}</p>
          </div>
          <button
            type="button"
            onClick={dismissSaveProblem}
            aria-label="Close this message"
            className="-mr-1 -mt-1 shrink-0 rounded-lg p-2 text-slate-500 outline-none transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:ring-3 focus-visible:ring-[#0085F7]/40"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}
    </div>,
    document.body
  );
}
