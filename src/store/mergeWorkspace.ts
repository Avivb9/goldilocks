import type { Memo, Scenario, Study } from '../logic/types';

interface Saved {
  state?: { studies?: Study[]; scenarios?: Scenario[]; memos?: Memo[] };
  version?: number;
}

/** Items every workspace starts with. They are never carried over, or each sign-in would add a second set. */
export interface Starters {
  scenarios: string[];
  memos: string[];
}

function onlyMine<T extends { id: string }>(local: T[] | undefined, remote: T[] | undefined, skip: (x: T) => boolean): T[] {
  const known = new Set((remote ?? []).map((x) => x.id));
  return (local ?? []).filter((x) => !known.has(x.id) && !skip(x));
}

/**
 * Someone can build a study before they sign in. When they then sign in to an account that already has
 * work in it, this adds what they made in this browser to the account's copy. Nothing in the account changes.
 * Both arguments are the saved text of the workspace store. Returns the text to save.
 */
export function mergeWorkspace(remote: string, local: string | null, starters: Starters): string {
  if (!local) return remote;
  try {
    const r = JSON.parse(remote) as Saved;
    const l = JSON.parse(local) as Saved;
    if (!r.state || !l.state) return remote;
    const studies = onlyMine(l.state.studies, r.state.studies, (s) => !!s.sample);
    const scenarios = onlyMine(l.state.scenarios, r.state.scenarios, (s) => starters.scenarios.includes(s.id)).map((s) => ({ ...s, isBaseline: false }));
    const memos = onlyMine(l.state.memos, r.state.memos, (m) => starters.memos.includes(m.id));
    if (!studies.length && !scenarios.length && !memos.length) return remote;
    return JSON.stringify({
      ...r,
      state: {
        ...r.state,
        studies: [...studies, ...(r.state.studies ?? [])],
        scenarios: [...(r.state.scenarios ?? []), ...scenarios],
        memos: [...memos, ...(r.state.memos ?? [])],
      },
    });
  } catch {
    return remote;
  }
}
