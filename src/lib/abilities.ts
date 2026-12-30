import { useEffect, useState } from 'react';
import { supabase } from './cloud';

/**
 * Some features need a step in the database first (the numbered files in /database). The database says which
 * steps it has, and anything that needs a later step stays hidden instead of failing.
 */
export const NEEDS = { featureQuestions: 1, sharing: 3, teams: 4 } as const;

let known: Promise<number> | null = null;

/** How many of the numbered steps the database has. 0 when it has none, or can't be reached. */
export function databaseStep(): Promise<number> {
  known ??= (async () => {
    const { data, error } = await supabase.rpc('saas_gl_version');
    if (!error) return Number(data) || 0;
    // Only a missing function means "no steps". After a lost connection, ask again next time.
    if (error.code !== 'PGRST202') known = null;
    return 0;
  })().catch(() => {
    known = null;
    return 0;
  });
  return known;
}

/** The steps the database has. 0 until it has answered. */
function useStep(when = true): number {
  const [step, setStep] = useState(0);
  useEffect(() => {
    if (!when) return;
    let on = true;
    void databaseStep().then((n) => on && setStep(n));
    return () => {
      on = false;
    };
  }, [when]);
  return step;
}

/** True once the database is known to have this step. */
export const useAbility = (needs: number, when = true): boolean => useStep(when) >= needs;

/** What works right now. Texts about plans, help and privacy follow it, so the site never promises more than that. */
export interface SwitchedOn {
  sharing: boolean;
  teams: boolean;
}

export function useSwitchedOn(): SwitchedOn {
  const step = useStep();
  return { sharing: step >= NEEDS.sharing, teams: step >= NEEDS.teams };
}
