import { create } from 'zustand';
import { persist } from 'zustand/middleware';

/** First-run state: who signed up, which guide steps are done, and what has been dismissed. */
export type GuideStep = 'estimate' | 'lab' | 'scenario' | 'memo';

export const GUIDE: { id: GuideStep; title: string; body: string; href: string; cta: string }[] = [
  {
    id: 'estimate',
    title: 'Read the accepted range',
    body: 'Open the Pro plan study. The shaded part of the chart is the range of prices buyers accept.',
    href: '/studies/pro-q3/analysis',
    cta: 'Open the study',
  },
  {
    id: 'lab',
    title: 'Move a price',
    body: 'In the Packaging lab, change a price and see what 2,000 simulated buyers would do.',
    href: '/lab',
    cta: 'Open the lab',
  },
  {
    id: 'scenario',
    title: 'Compare scenarios',
    body: 'Put two pricing options side by side, against your current price.',
    href: '/scenarios',
    cta: 'Compare',
  },
  {
    id: 'memo',
    title: 'Write the memo',
    body: 'Turn the option you picked into a written recommendation with a test plan.',
    href: '/memos',
    cta: 'Open memos',
  },
];

export interface Signup {
  name: string;
  company: string;
  role: string;
  goal: string;
  /** Plan chosen on /pricing (free, starter, team). Trials run 14 days. */
  plan?: string;
  startedAt?: string;
}

interface OnboardingState {
  signup: Signup | null;
  done: GuideStep[];
  welcomed: boolean;
  guideHidden: boolean;
  tipsSeen: string[];
  setSignup: (s: Signup) => void;
  complete: (step: GuideStep) => void;
  setWelcomed: (v: boolean) => void;
  setGuideHidden: (v: boolean) => void;
  seeTip: (id: string) => void;
  reset: () => void;
}

export const useOnboarding = create<OnboardingState>()(
  persist(
    (set, get) => ({
      signup: null,
      done: [],
      welcomed: false,
      guideHidden: false,
      tipsSeen: [],
      setSignup: (signup) => set({ signup }),
      complete: (step) => {
        if (!get().done.includes(step)) set({ done: [...get().done, step] });
      },
      setWelcomed: (welcomed) => set({ welcomed }),
      setGuideHidden: (guideHidden) => set({ guideHidden }),
      seeTip: (id) => {
        if (!get().tipsSeen.includes(id)) set({ tipsSeen: [...get().tipsSeen, id] });
      },
      reset: () => set({ done: [], welcomed: false, guideHidden: false, tipsSeen: [] }),
    }),
    { name: 'goldilocks-onboarding-v1' },
  ),
);
