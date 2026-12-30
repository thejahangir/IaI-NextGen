import { lazy, Suspense, type ComponentType } from "react";

// Each page is its own file, downloaded the first time someone opens it.

const RELOADED = "iai-page-reload";

/**
 * After an update the old page files are gone, so a tab that was already open cannot load them.
 * Reloading gets the new version. Only once in 30 seconds, so a real problem does not reload forever.
 */
function reloadOnce(): boolean {
  if (!navigator.onLine) return false;
  try {
    if (Date.now() - Number(sessionStorage.getItem(RELOADED) ?? 0) < 30_000) return false;
    sessionStorage.setItem(RELOADED, String(Date.now()));
  } catch {
    return false;
  }
  window.location.reload();
  return true;
}

function PageLoading() {
  return (
    <div role="status" className="min-h-[50vh] flex items-center justify-center p-6 text-muted-foreground">
      Loading...
    </div>
  );
}

function PageFailed() {
  return (
    <div role="alert" className="min-h-[50vh] flex flex-col items-center justify-center gap-6 p-6 text-center">
      <p className="max-w-md text-muted-foreground">This page could not be loaded. Check your internet and try again.</p>
      <button
        type="button"
        onClick={() => window.location.reload()}
        className="px-6 py-2.5 rounded-xl text-sm font-bold transition-colors bg-primary text-white hover:bg-primary/90"
      >
        Try Again
      </button>
    </div>
  );
}

export function lazyPage<P extends object>(load: () => Promise<{ default: ComponentType<P> }>): ComponentType<P> {
  const Page = lazy<ComponentType<any>>(() =>
    load().catch((error) => {
      console.error(error);
      // While the browser reloads, keep showing "Loading...".
      return reloadOnce() ? new Promise<never>(() => {}) : { default: PageFailed };
    }),
  );
  return function LazyPage(props: P) {
    return (
      <Suspense fallback={<PageLoading />}>
        <Page {...props} />
      </Suspense>
    );
  };
}
