/**
 * Where to go after signing up. Confirming an email opens a new tab, so the address can't carry it.
 * Only pages inside the app are accepted.
 */
const KEY = 'goldilocks-return-to';

export function safePath(path: string | null | undefined, fallback = '/studies'): string {
  return path && /^\/(?![/\\])/.test(path) ? path : fallback;
}

export function rememberReturn(path: string) {
  try {
    localStorage.setItem(KEY, safePath(path));
  } catch {
    /* storage blocked: they land on their studies instead */
  }
}

/** Reads the saved page once and forgets it. */
export function takeReturn(fallback = '/studies'): string {
  try {
    const p = localStorage.getItem(KEY);
    localStorage.removeItem(KEY);
    return safePath(p, fallback);
  } catch {
    return fallback;
  }
}
