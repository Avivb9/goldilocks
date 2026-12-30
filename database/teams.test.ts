import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { sharedCopy } from '../src/logic/team';
import type { Memo, Pack, Study } from '../src/logic/types';
import { ANA, BEN, call, CAL, openDatabase } from './test/db';

/** The app as one person has it open: its own store and its own memory, talking to the real functions. */
async function openApp(who: string, name: string) {
  vi.resetModules();
  vi.doMock('../src/lib/cloud', () => ({
    TEAM_KEY: `team-${who}`,
    beforeSignOut: [],
    accountName: (a: { name: string } | null) => a?.name ?? '',
    useCloud: { getState: () => ({ account: { name } }) },
    supabase: { rpc: async () => ({ data: 4 }) },
    rpc: (fn: string, args: Record<string, unknown>) => call(who, fn, args),
    api: async () => ({ available: false }),
  }));
  const teams = await import('../src/lib/teams');
  const { useStore } = await import('../src/store/useStore');
  const toasts: string[] = [];
  useStore.setState({ studies: [], memos: [], toast: (message) => void toasts.push(message) });
  const study = (id = 's1') => useStore.getState().studies.find((s) => s.id === id)!;
  const set = (patch: Partial<Study>, id = 's1') => useStore.getState().updateStudy(id, patch);
  return { teams, store: useStore, toasts, study, set, sync: () => teams.syncNow() };
}
type App = Awaited<ReturnType<typeof openApp>>;

const harbor = (over: Partial<Study> = {}): Study =>
  ({
    id: 's1', slug: 'harbor', name: 'Harbor', product: 'Harbor Pro', description: '', currency: 'USD', billing: 'monthly', status: 'draft', owner: 'Ana',
    createdAt: '2026-12-01T00:00:00Z', updatedAt: '2026-12-01T00:00:00Z', segmentMix: { smb: 1, mid: 0, ent: 0 }, targetResponses: 50,
    questions: { tooCheap: 'a', cheap: 'b', expensive: 'c', tooExpensive: 'd' }, responses: [], anchors: { smb: 1, mid: 1, ent: 1 }, rec: { price: 24 },
    pack: { features: [], today: [{ id: 'p1', name: 'Pro', price: 20, seatLimit: null, features: [] }], surveyed: 'p1', options: [], draft: [], compare: [], market: {} }, ...over,
  }) as Study;
const text: Memo = { id: 'm1', title: 'For the CEO', scenarioId: '', studyId: 's1', content: 'One.\n\nTwo.', createdAt: 'a', updatedAt: 'a', author: 'Ana', status: 'draft' };

let ana: App;
let ben: App;
/** What both see, without what is personal. */
const shown = (a: App) => sharedCopy(a.study(), a.store.getState().memos);
const settle = async () => {
  for (const a of [ana, ben, ana, ben]) await a.sync();
};

beforeAll(async () => {
  await openDatabase();
  // Pages know where they are. These have no page.
  vi.stubGlobal('window', { location: { pathname: '/projects/s1/ask', origin: 'https://example.com' }, setTimeout, clearTimeout });
  ana = await openApp(ANA, 'Ana');
  ben = await openApp(BEN, 'Ben');
  ana.store.setState({ studies: [harbor()], memos: [text] });
}, 60_000);

// Other test files start their own database, which would take the stand-in for a browser.
afterAll(() => vi.unstubAllGlobals());

describe('two people in one project', () => {
  it('opens for someone who uses the invite', async () => {
    const i = await ana.teams.invite('s1', 'Ben@example.com');
    expect(i).toMatchObject({ email: 'ben@example.com', joined: false });
    expect(ana.study().team).toMatchObject({ role: 'owner' });
    expect(await ben.teams.invited(i.token!)).toMatchObject({ project: 'Harbor', from: 'Ana', state: 'open' });
    expect(await ben.teams.joinTeam(i.token!)).toBe('/projects/s1');
    expect(ben.study().team).toMatchObject({ role: 'member' });
    expect(shown(ben)).toMatchObject({ name: 'Harbor', rec: { price: 24 }, memos: [{ content: text.content }] });
    // Opening it a second time changes nothing.
    await ben.teams.joinTeam(i.token!);
    expect(ben.store.getState().studies).toHaveLength(1);
  });

  it('keeps what both do at the same time', async () => {
    ana.set({ rec: { price: 29 }, name: 'Harbor 2027' });
    ben.set({ targetResponses: 80, rec: { price: 24, note: 'Decide by Friday.' } });
    ana.store.getState().updateMemo('m1', { content: 'One, by Ana.\n\nTwo.' });
    ben.store.getState().updateMemo('m1', { content: 'One.\n\nTwo, by Ben.' });
    await Promise.all([ana.sync(), ben.sync()]);
    await settle();
    expect(shown(ana)).toEqual(shown(ben));
    expect(shown(ana)).toMatchObject({ name: 'Harbor 2027', targetResponses: 80, rec: { price: 29, note: 'Decide by Friday.' }, memos: [{ content: 'One, by Ana.\n\nTwo, by Ben.' }] });
    expect([...ana.toasts, ...ben.toasts].join()).not.toMatch(/both|rewrote/);
  });

  it('says so when both changed one thing, and ends the same for both', async () => {
    ana.set({ rec: { ...ana.study().rec, price: 31 } });
    ben.set({ rec: { ...ben.study().rec, price: 27 } });
    await ana.sync();
    await ben.sync();
    expect(ben.toasts).toContain('You and Ana both changed the recommendation in “Harbor 2027”. Your version was kept.');
    await settle();
    expect([ana.study().rec?.price, ben.study().rec?.price]).toEqual([27, 27]);
  });

  it('names the plans when both changed a plan price, though the price on the recommendation moves with it', async () => {
    const price = (n: number) => (p?: Pack) => ({ ...p!, today: p!.today.map((x, i) => (i ? x : { ...x, price: n })) });
    ana.store.getState().updatePack('s1', price(41));
    ben.store.getState().updatePack('s1', price(43));
    await ana.sync();
    await ben.sync();
    expect(ben.toasts).toContain('You and Ana both changed the plans in “Harbor 2027”. Your version was kept.');
    await settle();
    expect([ana, ben].map((x) => [x.study().pack?.today[0].price, x.study().rec?.currentPrice])).toEqual([[43, 43], [43, 43]]);
  });

  it('sends nothing when nothing changed, and keeps what someone is only trying out', async () => {
    const version = ana.study().team!.version;
    ben.store.getState().updatePack('s1', (p) => ({ ...p!, draft: [{ ...p!.today[0], price: 99 }] }));
    await settle();
    expect(ana.study().team!.version).toBe(version);
    expect(ana.study().pack?.draft?.[0]?.price).not.toBe(99);
    ana.set({ name: 'Harbor' });
    await settle();
    expect(ben.study()).toMatchObject({ name: 'Harbor', pack: { draft: [{ price: 99 }] } });
  });

  it('shows answers from the survey link to both, also to someone who comes later', async () => {
    const survey = { product: 'Harbor Pro', currency: 'USD', billing: 'monthly', questions: harbor().questions, brand: 'Harbor' };
    await call(ANA, 'saas_gl_publish', { p_slug: 'harbor', p_study_id: 's1', p_survey: survey, p_status: 'fielding' });
    ana.set({ live: true, status: 'fielding' });
    for (const n of [1, 2, 3]) expect(await call(null, 'saas_gl_respond', { p_slug: 'harbor', p_answer: { segment: 'smb', tooCheap: n, cheap: n + 5, expensive: n + 20, tooExpensive: n + 40 } })).toBe(true);
    await settle();
    expect([ana.study().responses.length, ben.study().responses.length]).toEqual([3, 3]);
    // They are read from the link by each browser, so they are not copied into the shared project.
    const stored = await call<{ parts: { responses: unknown[] } }>(ANA, 'saas_gl_project_get', { p_project: ana.study().team!.id, p_version: 0 });
    expect(stored.parts.responses).toEqual([]);

    const i = await ana.teams.invite('s1', 'cal@example.com');
    const cal = await openApp(CAL, 'Cal');
    await cal.teams.joinTeam(i.token!);
    expect(cal.study().responses).toHaveLength(3);
    // The same person in a browser that has never seen the project.
    const again = await openApp(CAL, 'Cal');
    await again.sync();
    expect(again.study()).toMatchObject({ name: 'Harbor', team: { role: 'member' } });
    expect(again.study().responses).toHaveLength(3);
    await again.teams.leaveTeam('s1');
    expect(again.store.getState().studies).toEqual([]);
    await cal.sync();
    expect(cal.store.getState().studies).toEqual([]);
    expect(cal.store.getState().notifications[0]?.title).toBe('“Harbor” is no longer shared with you');
  });

  it('takes the server’s copy when this browser no longer knows what it agreed on', async () => {
    ben.store.setState((s) => ({ studies: s.studies.map((x) => ({ ...x, name: 'An old name', team: { ...x.team!, version: 1 } })) }));
    await ben.sync();
    expect(ben.study().name).toBe('Harbor');
    expect(ana.study().name).toBe('Harbor');
  });

  it('lets a project of one’s own with the same id be', async () => {
    const i = await ana.teams.invite('s1', 'cal@example.com');
    const cal = await openApp(CAL, 'Cal');
    cal.store.setState({ studies: [harbor({ name: 'My own' })], memos: [{ ...text, id: 'm9' }] });
    await cal.teams.joinTeam(i.token!);
    const own = cal.store.getState().studies.find((s) => s.name === 'My own')!;
    expect(own.id).not.toBe('s1');
    expect(own.team).toBeUndefined();
    expect(cal.store.getState().memos.find((m) => m.id === 'm9')?.studyId).toBe(own.id);
    expect(cal.study().name).toBe('Harbor');
  });

  it('ends for the others when the owner stops, and the owner keeps everything', async () => {
    ben.set({ rec: { ...ben.study().rec, note: 'Last words.' } });
    await ben.sync();
    await ana.teams.endTeam('s1');
    expect(ana.study()).toMatchObject({ name: 'Harbor', rec: { note: 'Last words.' } });
    expect(ana.study().team).toBeUndefined();
    await ben.sync();
    expect(ben.store.getState().studies).toEqual([]);
    expect(ben.store.getState().memos).toEqual([]);
    await ana.sync();
    expect(ana.study().team).toBeUndefined();
  });

  it('explains in plain words why an invite was not made', async () => {
    await expect(ana.teams.invite('s1', 'nobody')).rejects.toThrow('That doesn’t look like an email address');
    await expect(ana.teams.invite('s1', 'ana@example.com')).rejects.toThrow('That is your own email');
    ben.store.setState({ studies: [harbor({ id: 'b1', slug: 'b1' })] });
    await expect(ben.teams.invite('b1', 'cal@example.com')).rejects.toThrow('part of the Team plan');
    expect(ben.study('b1').team).toBeUndefined();
  });
});
