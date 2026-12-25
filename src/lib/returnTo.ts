/**
 * Where to go after signing up. Confirming an email opens a new tab, so the address can't carry it.
 * Only pages inside the app are accepted.
 */
const KEY = 'goldilocks-return-to';

export function safePath(path: string | null | undefined, fallback = '/projects'): string {
  return path && /^\/(?![/\\])/.test(path) ? path : fallback;
}

export function rememberReturn(path: string) {
  try {
    localStorage.setItem(KEY, safePath(path));
  } catch {
    /* storage blocked: they land on their projects instead */
  }
}

/** Where they were going, without forgetting it. */
export function peekReturn(fallback = '/projects'): string {
  try {
    return safePath(localStorage.getItem(KEY), fallback);
  } catch {
    return fallback;
  }
}

/** Reads the saved page once and forgets it. */
export function takeReturn(fallback = '/projects'): string {
  try {
    const p = localStorage.getItem(KEY);
    localStorage.removeItem(KEY);
    return safePath(p, fallback);
  } catch {
    return fallback;
  }
}
