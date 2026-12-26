import { lazy, useEffect, useState, type ComponentType } from 'react';
import { Spinner } from '../components/ui';

const RELOADED = 'goldilocks-reloaded-at';

/** After a new version goes live, an open tab can ask for a file that is gone. Loading the page again gets the new one. */
function reloadOnce(e: unknown): never | Promise<never> {
  let last = 0;
  try {
    last = Number(sessionStorage.getItem(RELOADED) ?? 0);
    sessionStorage.setItem(RELOADED, String(Date.now()));
  } catch {
    throw e;
  }
  if (Date.now() - last < 60_000) throw e;
  window.location.reload();
  return new Promise<never>(() => {});
}

/** A page whose code loads when someone opens it. `load` can also be called early to have it ready. */
export function page<K extends string>(load: () => Promise<Record<K, ComponentType>>, name: K) {
  return Object.assign(
    lazy(() =>
      load()
        .catch(reloadOnce)
        .then((m) => ({ default: m[name] })),
    ),
    { load: () => void load().catch(() => {}) },
  );
}

/** Shown while a page’s code loads. Fast loads show nothing, so the screen doesn’t flicker. */
export function PageLoading() {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const t = window.setTimeout(() => setSlow(true), 400);
    return () => window.clearTimeout(t);
  }, []);
  return (
    <div role="status" className="flex min-h-[50vh] items-center justify-center gap-2.5 text-[15px] text-muted">
      {slow && (
        <>
          <Spinner /> Opening the page
        </>
      )}
    </div>
  );
}
