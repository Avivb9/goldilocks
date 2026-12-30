import { create } from 'zustand';
import { createJSONStorage, persist, type StateStorage } from 'zustand/middleware';
import {
  DEFAULT_ASSUMPTIONS,
  DEFAULT_TIERS,
  SAMPLE_PACK_STUDY,
  seedMemos,
  seedScenarios,
  seedStudies,
  type AppNotification,
} from '../data/seed';
import { setToday, surveyedPlan } from '../logic/pack';
import { acceptsResponses } from '../logic/sample';
import { uid } from '../logic/format';
import { repairWorkspace } from './repair';
import type {
  Assumptions,
  BillingPeriod,
  Currency,
  Memo,
  Pack,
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
  /** Opens a page, or runs something such as an undo. */
  action?: { label: string; href?: string; run?: () => void };
}

export interface Settings {
  profile: { name: string; title: string; email: string; timezone: string };
  defaults: { currency: Currency; billing: BillingPeriod; targetResponses: number; trimOutliers: boolean };
  notifications: {
    milestones: boolean;
    completed: boolean;
    /** Missing in workspaces saved before pages could be shared, which counts as on. */
    comments?: boolean;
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
  /** The newest comment the bell has told this person about. */
  commentsSeen?: number;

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
  /** Changes a project's plans and options. Return undefined to start over. */
  updatePack: (id: string, change: (pack: Pack | undefined) => Pack | undefined) => void;
  deleteStudy: (id: string) => void;
  duplicateStudy: (id: string) => string | null;
  /** Returns false, and changes nothing, when simulated and real answers would mix. */
  addResponses: (id: string, responses: VWResponse[]) => boolean;
  completeStudy: (id: string) => void;

  // memos
  addMemo: (m: Memo) => void;
  updateMemo: (id: string, patch: Partial<Memo>) => void;
  deleteMemo: (id: string) => void;

  // notifications & toasts
  notify: (n: Omit<AppNotification, 'id' | 'at' | 'read'>) => void;
  markAllRead: () => void;
  markRead: (id: string) => void;
  setCommentsSeen: (id: number) => void;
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
          studies: st.studies.map((s) => {
            if (s.id !== id) return s;
            // What is charged today is one fact, so the plan the survey asked about follows it.
            const main = s.pack && surveyedPlan(s.pack);
            const price = patch.currentPrice;
            const pack = s.pack && main && price && price !== main.price ? setToday(s.pack, s.pack.today.map((p) => (p.id === main.id ? { ...p, price } : p)), { unsold: undefined }) : s.pack;
            return { ...s, rec: { ...s.rec, ...patch }, ...(pack ? { pack } : {}), updatedAt: new Date().toISOString() };
          }),
        })),
      updatePack: (id, change) =>
        set((st) => ({
          studies: st.studies.map((s) => {
            if (s.id !== id) return s;
            const pack = change(s.pack);
            if (pack === s.pack) return s;
            const was = s.pack && surveyedPlan(s.pack)?.price;
            const now = pack && !pack.unsold ? surveyedPlan(pack)?.price : undefined;
            const rec = now && now !== was ? { ...s.rec, currentPrice: now } : s.rec;
            const { pack: _, ...rest } = s;
            return { ...rest, ...(rec ? { rec } : {}), ...(pack ? { pack } : {}), updatedAt: new Date().toISOString() };
          }),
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
          team: undefined,
          // What you charge and sell stays true. The price and the note belonged to the old answers.
          rec: src.rec ? { ...src.rec, price: undefined, note: undefined } : undefined,
          pack: src.pack ? { ...src.pack, chosen: undefined } : undefined,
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
      setCommentsSeen: (id) => set({ commentsSeen: id }),
      toast: (message, kind = 'success', action) => {
        const id = uid('t');
        // The same news twice is one message, shown again.
        set((st) => ({ toasts: [...st.toasts.filter((t) => t.message !== message).slice(-3), { id, message, kind, action }] }));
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
          // Options a person saved with the sample's plans are their work, so they stay.
          const old = st.studies.find((s) => s.id === SAMPLE_PACK_STUDY && s.sample)?.pack;
          fresh.studies = fresh.studies.map((s) => {
            if (s.id !== SAMPLE_PACK_STUDY || !s.pack || !old) return s;
            const pack = s.pack;
            const kept = old.options.filter((o) => !pack.options.some((x) => x.id === o.id));
            const features = [...pack.features, ...old.features.filter((f) => !pack.features.some((x) => x.id === f.id))];
            return { ...s, pack: { ...pack, features, options: [...pack.options, ...kept] } };
          });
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
        commentsSeen: s.commentsSeen,
      }),
      // Runs on every load, including when a cloud copy arrives. The version stays at 1 on purpose:
      // a bump would make any older open tab discard the saved workspace and overwrite it.
      merge: (saved, current) => ({ ...current, ...repairWorkspace(saved as Partial<State> | undefined) }),
    },
  ),
);

export const toast = (message: string, kind?: Toast['kind'], action?: Toast['action']) =>
  useStore.getState().toast(message, kind, action);
