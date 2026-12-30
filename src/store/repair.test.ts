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

  it('writes the untouched sample text again from the answers, and leaves an edited one alone', () => {
    const studies = seedStudies(0);
    const old = { ...seedMemos(studies, 0)[0], scenarioId: 'scn-pro99', content: '# Pro $99\n\nRevenue rises by 8.5%.' };
    const [fresh] = repairWorkspace({ studies, memos: [old] }).memos!;
    expect(fresh.content).not.toMatch(/Revenue rises/);
    expect(fresh.content).toMatch(/Sample data, simulated answers/);
    const edited = { ...old, updatedAt: new Date(5).toISOString() };
    expect(repairWorkspace({ studies, memos: [edited] }).memos![0].content).toMatch(/Revenue rises/);
  });

  it('drops notes that the example left under the bell', () => {
    const note = (id: string, href: string) => ({ id, title: '', body: '', at: '', read: false, href, kind: 'study' as const });
    const sample = seedStudies().find((s) => s.sample)!;
    const out = repairWorkspace({ studies: [sample, { ...sample, id: 'mine', sample: undefined, responses: [] }], notifications: [note('a', `/projects/${sample.id}/range`), note('b', '/projects/mine/range')] });
    expect(out.notifications!.map((n) => n.id)).toEqual(['b']);
  });

  it('points saved notifications at the new pages', () => {
    const at = (href: string) => repairWorkspace({ notifications: [{ id: 'x', title: '', body: '', at: '', read: false, href, kind: 'study' as const }] }).notifications![0].href;
    expect(at('/studies/s1/analysis')).toBe('/projects/s1/range');
    expect(at('/studies/s1/fielding')).toBe('/projects/s1/ask');
    expect(at('/memos/m1')).toBe('/projects');
    expect(at('/projects/s1/range')).toBe('/projects/s1/range');
  });

  it('strips the old signature from memos and keeps the rest of the text', () => {
    const memo = { ...seedMemos(seedStudies(0), 0)[0], id: 'mine', content: '# T\n\n_Prepared by Aviv Braun, Product Marketing · Sep 1 · Sources_\n\nMy words' };
    const fixed = repairWorkspace({ memos: [memo] }).memos![0];
    expect(fixed.content).toBe('# T\n\n_Sep 1 · Sources_\n\nMy words');
  });

  it('moves plans from the older lab into the sample project, once', () => {
    const studies: Study[] = seedStudies(0).map(({ pack: _p, rec: _r, ...s }) => ({ ...s, responses: s.responses.map(({ must: _m, extra: _e, ...r }) => r) }));
    const mine = { ...seedScenarios(0)[1], id: 'scn_mine', name: 'My own idea' };
    const once = repairWorkspace({ studies, scenarios: [...seedScenarios(0), mine] });
    const pro = once.studies!.find((s) => s.id === 'pro-q3')!;
    expect(pro.pack!.today.map((p) => p.price)).toEqual([29, 79, 199]);
    expect(pro.pack!.options.map((o) => o.name)).toContain('My own idea');
    expect(pro.responses[0].must).toBeDefined();
    // Deleting it afterwards must not bring it back.
    const later = { ...once, studies: once.studies!.map((s) => (s === pro ? { ...pro, pack: { ...pro.pack!, options: [] } } : s)) };
    expect(repairWorkspace(later).studies!.find((s) => s.id === 'pro-q3')!.pack!.options).toEqual([]);
  });

  it('gives the same result when run twice', () => {
    const studies = seedStudies(0).map(({ sample: _s, ...s }) => s as Study);
    const once = repairWorkspace({ studies, settings: settings('Aviv Braun', 'aviv@tidepool.io') });
    expect(repairWorkspace(once)).toEqual(once);
  });
});
