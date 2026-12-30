import { DEFAULT_SCENARIO_IDS, SAMPLE_MEMO_ID, SAMPLE_OWNER, SAMPLE_PACK_STUDY, samplePack, seedMemos, withFeatureAnswers } from '../data/seed';
import { separateSampleData } from '../logic/sample';
import type { Memo, Scenario, Study } from '../logic/types';
import type { AppNotification } from '../data/seed';
import type { Settings } from './useStore';

interface Saved {
  studies?: Study[];
  scenarios?: Scenario[];
  memos?: Memo[];
  notifications?: AppNotification[];
  settings?: Settings;
}

/** Older versions filled these in for everyone, whoever was using the app. */
const OLD_NAME = 'Aviv Braun';
const OLD_EMAIL = 'aviv@tidepool.io';
const OLD_SIGNATURE = `_Prepared by ${OLD_NAME}, Product Marketing · `;
/** News about the samples, which every new workspace used to start with. */
const OLD_NOTIFICATIONS = ['n1', 'n2', 'n3', 'n4'];
/** Pages moved when the survey, the range and the recommendation became stages of one project. */
const newAddress = (href: string) =>
  href
    .replace(/^\/studies\/([^/]+)\/analysis$/, '/projects/$1/range')
    .replace(/^\/studies\/([^/]+)\/fielding$/, '/projects/$1/ask')
    .replace(/^\/studies(\/new)?.*$/, '/projects$1')
    .replace(/^\/memos.*$/, '/projects');
const OLD_TARGET = / (That clears our \+10% MRR target\.|That is below our \+10% MRR target, so we should treat it as a first step rather than the end state\.)/;

/** Brings a saved workspace up to date without dropping anything a person made. Safe to repeat. */
export function repairWorkspace<T extends Saved>(saved: T | undefined): Partial<T> {
  if (!saved) return {};
  const out: T = { ...saved };
  const placeholder = saved.settings?.profile?.email === OLD_EMAIL;
  if (saved.studies)
    out.studies = separateSampleData(saved.studies).map((s) =>
      s.sample ? { ...s, owner: SAMPLE_OWNER } : placeholder && s.owner === OLD_NAME ? { ...s, owner: '' } : s,
    );
  // Plans used to live in one lab for everyone. The sample's plans, and options people saved with them, now belong to the sample.
  out.studies = out.studies?.map((s) => {
    if (s.id !== SAMPLE_PACK_STUDY || !s.sample || s.pack) return s;
    const own = (saved.scenarios ?? []).filter((x) => !DEFAULT_SCENARIO_IDS.includes(x.id));
    return { ...s, responses: withFeatureAnswers(s.responses), pack: samplePack(own), rec: { currentPrice: 79, ...s.rec } };
  });
  if (!out.studies) delete out.studies;
  const sampleStudies = (out.studies ?? []).filter((s) => s.sample && s.responses.length > 0);
  if (saved.memos)
    out.memos = saved.memos.map((m) => {
      // The sample text used to quote revenue from an invented market. If nobody has edited it, write it again from the answers.
      if (m.id === SAMPLE_MEMO_ID && m.scenarioId && m.updatedAt === m.createdAt) {
        const source = sampleStudies.find((s) => s.id === m.studyId);
        if (source) return { ...seedMemos([source])[0], createdAt: m.createdAt, updatedAt: m.updatedAt };
      }
      const sample = m.id === SAMPLE_MEMO_ID;
      const content = m.content.replace(OLD_SIGNATURE, '_');
      return {
        ...m,
        content: sample ? content.replace(OLD_TARGET, '') : content,
        author: sample ? SAMPLE_OWNER : placeholder && m.author === OLD_NAME ? '' : m.author,
        // There is no way to share a memo yet, so nothing can be "shared".
        status: 'draft',
      };
    });
  if (saved.notifications) {
    // The example used to leave notes under the bell as if it were someone's own survey.
    const samples = (out.studies ?? []).filter((s) => s.sample).map((s) => `/projects/${s.id}/`);
    out.notifications = saved.notifications
      .filter((n) => !OLD_NOTIFICATIONS.includes(n.id))
      .map((n) => ({ ...n, href: newAddress(n.href) }))
      .filter((n) => !samples.some((p) => n.href.startsWith(p)));
  }
  if (saved.settings && placeholder) {
    const p = saved.settings.profile;
    const untouched = p.name === OLD_NAME;
    out.settings = {
      ...saved.settings,
      profile: { ...p, email: '', name: untouched ? '' : p.name, title: untouched ? '' : p.title },
    };
  }
  return out;
}
