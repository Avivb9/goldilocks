import { SAMPLE_MEMO_ID, SAMPLE_OWNER } from '../data/seed';
import { separateSampleData } from '../logic/sample';
import type { Memo, Study } from '../logic/types';
import type { AppNotification } from '../data/seed';
import type { Settings } from './useStore';

interface Saved {
  studies?: Study[];
  memos?: Memo[];
  notifications?: AppNotification[];
  settings?: Settings;
}

/** Older versions filled these in for everyone, whoever was using the app. */
const OLD_NAME = 'Aviv Braun';
const OLD_EMAIL = 'aviv@tidepool.io';
const OLD_SIGNATURE = `_Prepared by ${OLD_NAME}, Product Marketing · `;
const OLD_NOTIFICATIONS = ['n2', 'n3'];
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
  if (saved.memos)
    out.memos = saved.memos.map((m) => {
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
  if (saved.notifications) out.notifications = saved.notifications.filter((n) => !OLD_NOTIFICATIONS.includes(n.id));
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
