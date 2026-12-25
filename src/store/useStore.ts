import { create } from 'zustand';
import { createJSONStorage, persist, type StateStorage } from 'zustand/middleware';
import {
  DEFAULT_ASSUMPTIONS,
  DEFAULT_TIERS,
  seedMemos,
  seedScenarios,
  seedStudies,
  type AppNotification,
} from '../data/seed';
import { acceptsResponses } from '../logic/sample';
import { uid } from '../logic/format';
import { repairWorkspace } from './repair';
import type {
  Assumptions,
  BillingPeriod,
  Currency,
  FeatureId,
  Memo,
  RecommendationInputs,
  Scenario,
  Study,
  Tier,
  VWResponse,
} from '../logic/types';

export interface Toast {
  id: string;
  message: string;
  kind: 'success' | 'info' | 'error';
  action?: { label: string; href: string };
}

export interface Settings {
  profile: { name: string; title: string; email: string; timezone: string };
  defaults: { currency: Currency; billing: BillingPeriod; targetResponses: number; trimOutliers: boolean };
  notifications: {
    milestones: boolean;
    completed: boolean;
  };
}

export interface LabState {
  tiers: Tier[];
  assumptions: Assumptions;
  selectedTierId: string;
  loadedScenarioId: string | null;
}

interface State {
  studies: Study[];
  scenarios: Scenario[];
  memos: Memo[];
  notifications: AppNotification[];
  settings: Settings;
  lab: LabState;
  compareIds: string[];

  // session-only UI state
  toasts: Toast[];
  paletteOpen: boolean;
  introOpen: boolean;
  shortcutsOpen: boolean;

  // studies
  addStudy: (s: Study) => void;
  updateStudy: (id: string, patch: Partial<Study>) => void;
  /** Changes what the recommendation is worked out with. A value of undefined clears it. */
  updateRecommendation: (id: string, patch: RecommendationInputs) => void;
  deleteStudy: (id: string) => void;
  duplicateStudy: (id: string) => string | null;
  /** Returns false, and changes nothing, when simulated and real answers would mix. */
  addResponses: (id: string, responses: VWResponse[]) => boolean;
  completeStudy: (id: string) => void;

  // lab
  setTiers: (tiers: Tier[]) => void;
  updateTier: (id: string, patch: Partial<Tier>) => void;
  toggleFeature: (tierId: string, f: FeatureId) => void;
  setAssumptions: (patch: Partial<Assumptions>) => void;
  selectTier: (id: string) => void;
  loadScenario: (id: string) => void;
  resetLab: () => void;

  // scenarios
  saveScenario: (name: string, note: string) => string;
  renameScenario: (id: string, name: string, note?: string) => void;
  deleteScenario: (id: string) => void;
  duplicateScenario: (id: string) => string | null;
  setBaseline: (id: string) => void;
  setCompareIds: (ids: string[]) => void;

  // memos
  addMemo: (m: Memo) => void;
  updateMemo: (id: string, patch: Partial<Memo>) => void;
  deleteMemo: (id: string) => void;

  // notifications & toasts
  notify: (n: Omit<AppNotification, 'id' | 'at' | 'read'>) => void;
  markAllRead: () => void;
  markRead: (id: string) => void;
  toast: (message: string, kind?: Toast['kind'], action?: Toast['action']) => void;
  dismissToast: (id: string) => void;

  // workspace
  updateSettings: <K extends keyof Settings>(key: K, patch: Partial<Settings[K]>) => void;
  resetSampleData: () => void;

  setPaletteOpen: (v: boolean) => void;
  setIntroOpen: (v: boolean) => void;
  setShortcutsOpen: (v: boolean) => void;
}

let storageWarned = false;

const safeStorage: StateStorage = {
  getItem: (name) => {
    try {
      return window.localStorage.getItem(name);
    } catch {
      return null;
    }
  },
  setItem: (name, value) => {
    try {
      window.localStorage.setItem(name, value);
    } catch {
      // Storage is full or blocked. Work goes on in memory, but the person has to know it won't be kept.
      if (storageWarned) return;
      storageWarned = true;
      setTimeout(() => toast('This browser has no room left, so new changes won’t be kept here. Export your answers as a CSV before you close this tab.', 'error'), 0);
    }
  },
  removeItem: (name) => {
    try {
      window.localStorage.removeItem(name);
    } catch {
      /* ignore */
    }
  },
};

const cloneTiers = (t: Tier[]) => t.map((x) => ({ ...x, features: [...x.features] }));

function initialData() {
  const now = Date.now();
  const studies = seedStudies(now);
  const scenarios = seedScenarios(now);
  return {
    studies,
    scenarios,
    memos: seedMemos(studies, now),
    notifications: [] as AppNotification[],
    lab: {
      tiers: cloneTiers(DEFAULT_TIERS),
      assumptions: { ...DEFAULT_ASSUMPTIONS, mix: { ...DEFAULT_ASSUMPTIONS.mix } },
      selectedTierId: 'pro',
      loadedScenarioId: 'scn-baseline',
    } as LabState,
    compareIds: ['scn-pro99', 'scn-starter39'],
  };
}

const defaultSettings: Settings = {
  profile: { name: '', title: '', email: '', timezone: '' },
  defaults: { currency: 'USD', billing: 'monthly', targetResponses: 200, trimOutliers: true },
  notifications: { milestones: true, completed: true },
};

export const useStore = create<State>()(
  persist(
    (set, get) => ({
      ...initialData(),
      settings: defaultSettings,
      toasts: [],
      paletteOpen: false,
      introOpen: false,
      shortcutsOpen: false,

      addStudy: (s) => set((st) => ({ studies: [s, ...st.studies] })),
      updateStudy: (id, patch) =>
        set((st) => ({
          studies: st.studies.map((s) => (s.id === id ? { ...s, ...patch, updatedAt: new Date().toISOString() } : s)),
        })),
      updateRecommendation: (id, patch) =>
        set((st) => ({
          studies: st.studies.map((s) => (s.id === id ? { ...s, rec: { ...s.rec, ...patch }, updatedAt: new Date().toISOString() } : s)),
        })),
      deleteStudy: (id) => set((st) => ({ studies: st.studies.filter((s) => s.id !== id) })),
      duplicateStudy: (id) => {
        const src = get().studies.find((s) => s.id === id);
        if (!src) return null;
        const nid = uid('study');
        const now = new Date().toISOString();
        const copy: Study = {
          ...src,
          id: nid,
          slug: `${src.slug}-copy-${nid.slice(-4)}`,
          name: `${src.name} (copy)`,
          status: 'draft',
          responses: [],
          createdAt: now,
          updatedAt: now,
          launchedAt: undefined,
          completedAt: undefined,
          owner: get().settings.profile.name,
          sample: false,
          live: false,
          // What you charge and sell stays true. The price and the note belonged to the old answers.
          rec: src.rec ? { ...src.rec, price: undefined, note: undefined } : undefined,
        };
        set((st) => ({ studies: [copy, ...st.studies] }));
        return nid;
      },
      addResponses: (id, responses) => {
        const study = get().studies.find((s) => s.id === id);
        if (!study || !acceptsResponses(study, responses)) return false;
        set((st) => ({
          studies: st.studies.map((s) =>
            s.id === id
              ? { ...s, responses: [...s.responses, ...responses], updatedAt: new Date().toISOString() }
              : s,
          ),
        }));
        return true;
      },
      completeStudy: (id) =>
        set((st) => ({
          studies: st.studies.map((s) =>
            s.id === id
              ? { ...s, status: 'completed', completedAt: new Date().toISOString(), updatedAt: new Date().toISOString() }
              : s,
          ),
        })),

      setTiers: (tiers) => set((st) => ({ lab: { ...st.lab, tiers } })),
      updateTier: (id, patch) =>
        set((st) => ({ lab: { ...st.lab, tiers: st.lab.tiers.map((t) => (t.id === id ? { ...t, ...patch } : t)) } })),
      toggleFeature: (tierId, f) =>
        set((st) => ({
          lab: {
            ...st.lab,
            tiers: st.lab.tiers.map((t) =>
              t.id === tierId
                ? { ...t, features: t.features.includes(f) ? t.features.filter((x) => x !== f) : [...t.features, f] }
                : t,
            ),
          },
        })),
      setAssumptions: (patch) =>
        set((st) => ({ lab: { ...st.lab, assumptions: { ...st.lab.assumptions, ...patch } } })),
      selectTier: (id) => set((st) => ({ lab: { ...st.lab, selectedTierId: id } })),
      loadScenario: (id) => {
        const s = get().scenarios.find((x) => x.id === id);
        if (!s) return;
        set((st) => ({
          lab: {
            ...st.lab,
            tiers: cloneTiers(s.tiers),
            assumptions: { ...s.assumptions, mix: { ...s.assumptions.mix } },
            loadedScenarioId: id,
          },
        }));
      },
      resetLab: () => {
        const base = get().scenarios.find((s) => s.isBaseline);
        set((st) => ({
          lab: {
            ...st.lab,
            tiers: cloneTiers(base?.tiers ?? DEFAULT_TIERS),
            assumptions: base ? { ...base.assumptions, mix: { ...base.assumptions.mix } } : { ...DEFAULT_ASSUMPTIONS },
            loadedScenarioId: base?.id ?? null,
          },
        }));
      },

      saveScenario: (name, note) => {
        const id = uid('scn');
        const now = new Date().toISOString();
        const { lab } = get();
        const s: Scenario = {
          id,
          name,
          note,
          tiers: cloneTiers(lab.tiers),
          assumptions: { ...lab.assumptions, mix: { ...lab.assumptions.mix } },
          createdAt: now,
          updatedAt: now,
        };
        set((st) => ({
          scenarios: [...st.scenarios, s],
          lab: { ...st.lab, loadedScenarioId: id },
          compareIds: [...st.compareIds.filter((x) => x !== id), id].slice(-3),
        }));
        return id;
      },
      renameScenario: (id, name, note) =>
        set((st) => ({
          scenarios: st.scenarios.map((s) =>
            s.id === id ? { ...s, name, note: note ?? s.note, updatedAt: new Date().toISOString() } : s,
          ),
        })),
      deleteScenario: (id) =>
        set((st) => ({
          scenarios: st.scenarios.filter((s) => s.id !== id),
          compareIds: st.compareIds.filter((x) => x !== id),
          lab: st.lab.loadedScenarioId === id ? { ...st.lab, loadedScenarioId: null } : st.lab,
        })),
      duplicateScenario: (id) => {
        const src = get().scenarios.find((s) => s.id === id);
        if (!src) return null;
        const nid = uid('scn');
        const now = new Date().toISOString();
        set((st) => ({
          scenarios: [
            ...st.scenarios,
            {
              ...src,
              id: nid,
              name: `${src.name} (copy)`,
              tiers: cloneTiers(src.tiers),
              assumptions: { ...src.assumptions, mix: { ...src.assumptions.mix } },
              isBaseline: false,
              createdAt: now,
              updatedAt: now,
            },
          ],
        }));
        return nid;
      },
      setBaseline: (id) =>
        set((st) => ({
          scenarios: st.scenarios.map((s) => ({ ...s, isBaseline: s.id === id })),
          compareIds: st.compareIds.filter((x) => x !== id),
        })),
      setCompareIds: (ids) => set({ compareIds: ids.slice(0, 3) }),

      addMemo: (m) => set((st) => ({ memos: [m, ...st.memos] })),
      updateMemo: (id, patch) =>
        set((st) => ({
          memos: st.memos.map((m) => (m.id === id ? { ...m, ...patch, updatedAt: new Date().toISOString() } : m)),
        })),
      deleteMemo: (id) => set((st) => ({ memos: st.memos.filter((m) => m.id !== id) })),

      notify: (n) =>
        set((st) => ({
          notifications: [{ ...n, id: uid('n'), at: new Date().toISOString(), read: false }, ...st.notifications].slice(0, 30),
        })),
      markAllRead: () => set((st) => ({ notifications: st.notifications.map((n) => ({ ...n, read: true })) })),
      markRead: (id) =>
        set((st) => ({ notifications: st.notifications.map((n) => (n.id === id ? { ...n, read: true } : n)) })),
      toast: (message, kind = 'success', action) => {
        const id = uid('t');
        set((st) => ({ toasts: [...st.toasts.slice(-3), { id, message, kind, action }] }));
        setTimeout(() => get().dismissToast(id), action ? 6500 : 4000);
      },
      dismissToast: (id) => set((st) => ({ toasts: st.toasts.filter((t) => t.id !== id) })),

      updateSettings: (key, patch) =>
        set((st) => ({ settings: { ...st.settings, [key]: { ...st.settings[key], ...patch } } })),
      resetSampleData: () =>
        set((st) => {
          const fresh = initialData();
          const own = <T extends { id: string }>(mine: T[], samples: T[]) => mine.filter((x) => !samples.some((y) => y.id === x.id));
          const ownStudies = st.studies.filter((s) => !s.sample);
          const ownScenarios = own(st.scenarios, fresh.scenarios);
          const ownBaseline = ownScenarios.some((s) => s.isBaseline);
          return {
            studies: [...ownStudies, ...own(fresh.studies, ownStudies)],
            scenarios: [...fresh.scenarios.map((s) => (ownBaseline ? { ...s, isBaseline: false } : s)), ...ownScenarios],
            memos: [...own(st.memos, fresh.memos), ...fresh.memos],
          };
        }),

      setPaletteOpen: (v) => set({ paletteOpen: v }),
      setIntroOpen: (v) => set({ introOpen: v }),
      setShortcutsOpen: (v) => set({ shortcutsOpen: v }),
    }),
    {
      name: 'goldilocks-workspace-v2',
      version: 1,
      storage: createJSONStorage(() => safeStorage),
      partialize: (s) => ({
        studies: s.studies,
        scenarios: s.scenarios,
        memos: s.memos,
        notifications: s.notifications,
        settings: s.settings,
        lab: s.lab,
        compareIds: s.compareIds,
      }),
      // Runs on every load, including when a cloud copy arrives. The version stays at 1 on purpose:
      // a bump would make any older open tab discard the saved workspace and overwrite it.
      merge: (saved, current) => ({ ...current, ...repairWorkspace(saved as Partial<State> | undefined) }),
    },
  ),
);

export const toast = (message: string, kind?: Toast['kind'], action?: Toast['action']) =>
  useStore.getState().toast(message, kind, action);

export function useBaseline(): Scenario {
  const scenarios = useStore((s) => s.scenarios);
  return scenarios.find((s) => s.isBaseline) ?? scenarios[0];
}
