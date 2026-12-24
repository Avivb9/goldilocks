import { describe, expect, it } from 'vitest';
import { seedMemos, seedScenarios, seedStudies } from '../data/seed';
import type { Study } from '../logic/types';
import { repairWorkspace } from './repair';
import type { Settings } from './useStore';

const settings = (name: string, email: string) => ({ profile: { name, email, title: 'Product Marketing', timezone: '' } }) as Settings;

describe('repairWorkspace', () => {
  it('leaves a first visit alone', () => {
    expect(repairWorkspace(undefined)).toEqual({});
  });

  it('removes the placeholder identity but keeps a name the person typed', () => {
    expect(repairWorkspace({ settings: settings('Aviv Braun', 'aviv@tidepool.io') }).settings!.profile).toMatchObject({ name: '', email: '', title: '' });
    expect(repairWorkspace({ settings: settings('Test Person', 'aviv@tidepool.io') }).settings!.profile).toMatchObject({ name: 'Test Person', email: '' });
    const own = settings('Test Person', 'test@example.com');
    expect(repairWorkspace({ settings: own }).settings).toEqual(own);
  });

  it('strips the old signature from memos and keeps the rest of the text', () => {
    const memo = { ...seedMemos(seedStudies(0), seedScenarios(0), 0)[0], id: 'mine', content: '# T\n\n_Prepared by Aviv Braun, Product Marketing · Sep 1 · Sources_\n\nMy words' };
    const fixed = repairWorkspace({ memos: [memo] }).memos![0];
    expect(fixed.content).toBe('# T\n\n_Sep 1 · Sources_\n\nMy words');
  });

  it('gives the same result when run twice', () => {
    const studies = seedStudies(0).map(({ sample: _s, ...s }) => s as Study);
    const once = repairWorkspace({ studies, settings: settings('Aviv Braun', 'aviv@tidepool.io') });
    expect(repairWorkspace(once)).toEqual(once);
  });
});
