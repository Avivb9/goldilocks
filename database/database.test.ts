import { PGlite } from '@electric-sql/pglite';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';

const here = import.meta.dirname;
const steps = readdirSync(here)
  .filter((f) => /^\d+-.*\.sql$/.test(f))
  .sort((a, b) => parseInt(a) - parseInt(b));

const ANA = '00000000-0000-0000-0000-00000000000a';
const BEN = '00000000-0000-0000-0000-00000000000b';
const CAL = '00000000-0000-0000-0000-00000000000c';
const DEE = '00000000-0000-0000-0000-00000000000d';

let db: PGlite;
/** Calls a function the way the app does: as a signed-in person, or as a visitor when `who` is null. */
async function call<T>(who: string | null, fn: string, args: Record<string, unknown> = {}): Promise<T> {
  await db.query(`select set_config('test.uid', $1, false)`, [who ?? '']);
  await db.exec(`set role ${who ? 'authenticated' : 'anon'}`);
  try {
    const names = Object.keys(args);
    const values = names.map((n) => (args[n] !== null && typeof args[n] === 'object' ? JSON.stringify(args[n]) : args[n]));
    const r = await db.query<{ v: T }>(`select public.${fn}(${names.map((n, i) => `${n} => $${i + 1}`).join(', ')}) as v`, values);
    return r.rows[0].v;
  } finally {
    await db.exec('reset role');
  }
}

beforeAll(async () => {
  db = await PGlite.create();
  await db.exec(readFileSync(join(here, 'test/base.sql'), 'utf8'));
  // Twice, because every file promises to be safe to run again.
  for (const pass of [1, 2]) for (const f of steps) {
    try {
      await db.exec(readFileSync(join(here, f), 'utf8'));
    } catch (e) {
      throw new Error(`${f}, run ${pass}: ${(e as Error).message}`);
    }
  }
  for (const [id, name, plan] of [[ANA, 'Ana', 'team'], [BEN, 'Ben', 'free'], [CAL, 'Cal', 'free'], [DEE, 'Dee', 'team']]) {
    await db.query('insert into auth.users values ($1, $2)', [id, `${name.toLowerCase()}@example.com`]);
    await db.query(`insert into saas.accounts (user_id, product, email, name, plan, status) values ($1, 'goldilocks', $2, $3, $4, $5)`, [id, `${name.toLowerCase()}@example.com`, name, plan, plan === 'free' ? 'free' : 'active']);
  }
}, 60_000);

describe('step 2: the monthly limit for model calls', () => {
  const secret = 'x'.repeat(40);
  const spend = (cents: number, limit = 100, p_secret = secret) => call<string>(null, 'saas_server_spend', { p_product: 'goldilocks', p_secret, p_cents: cents, p_limit: limit }).then(Number);

  it('adds up, gives back what was not used, and says no at the limit', async () => {
    await db.query(`insert into saas.secrets values ('goldilocks', $1)`, [secret]);
    expect(await spend(60)).toBe(60);
    expect(await spend(-45.5)).toBe(14.5);
    expect(await spend(90)).toBe(-1);
    expect(await spend(85.5)).toBe(100);
    expect(await spend(0.01)).toBe(-1);
    expect(await spend(-500)).toBe(0);
  });

  it('refuses anyone without the server secret', async () => {
    await expect(spend(1, 100, 'guess')).rejects.toThrow(/forbidden/);
  });
});

type Row = Record<string, unknown>;
const KEY = '11111111-1111-4111-8111-111111111111';
const OTHER_KEY = '22222222-2222-4222-8222-222222222222';

describe('step 3: a shared recommendation and its comments', () => {
  const page = { view: { title: 'Charge $24' }, lines: { summary: 'Charge $24 a month.', 'why.0': 'Most buyers accept it.' } };
  const share = (who: string | null, study = 'r1', p_page: unknown = page) => call<{ slug: string }>(who, 'saas_gl_share', { p_study_id: study, p_page });
  const comment = (slug: string, over: Row = {}, who: string | null = null) =>
    call<Row>(who, 'saas_gl_comment', { p_slug: slug, p_line: 'why.0', p_name: ' Sam   Lee ', p_body: ' Why not $29? ', p_key: KEY, ...over });
  const state = (who: string, study = 'r1') => call<{ slug: string | null; comments: Row[] } | null>(who, 'saas_gl_share_state', { p_study_id: study });

  it('opens for anyone with the link and shows only the page and its comments', async () => {
    const { slug } = await share(BEN);
    expect(slug).toMatch(/^[0-9a-f]{32}$/);
    const c = await comment(slug);
    expect(c).toMatchObject({ line: 'why.0', quote: 'Most buyers accept it.', name: 'Sam Lee', body: 'Why not $29?', byOwner: false, done: false });
    const seen = await call<Row>(null, 'saas_gl_shared', { p_slug: slug });
    expect(Object.keys(seen).sort()).toEqual(['comments', 'studyId', 'updatedAt', 'view']);
    expect(seen).toMatchObject({ view: page.view, studyId: null });
    expect(JSON.stringify(seen)).not.toContain(KEY);
    expect(await call<Row>(BEN, 'saas_gl_shared', { p_slug: slug })).toMatchObject({ studyId: 'r1' });
    expect(await call<Row>(CAL, 'saas_gl_shared', { p_slug: slug })).toMatchObject({ studyId: null });
  });

  it('keeps the link when the page is updated, and keeps what a comment was about', async () => {
    const before = await share(BEN);
    const after = await share(BEN, 'r1', { view: { title: 'Charge $29' }, lines: { summary: 'Charge $29 a month.' } });
    expect(after.slug).toBe(before.slug);
    expect((await state(BEN))!.comments[0]).toMatchObject({ quote: 'Most buyers accept it.' });
    await expect(comment(after.slug)).rejects.toThrow(/no such line/);
    // An answer goes with the comment it answers, not with the new page.
    const old = (await state(BEN))!.comments[0];
    const answer = await comment(after.slug, { p_line: '', p_body: 'We moved to $29.', p_to: old.id }, BEN);
    expect(answer).toMatchObject({ line: 'why.0', quote: 'Most buyers accept it.' });
    await expect(comment(after.slug, { p_to: 999_999 })).rejects.toThrow(/no such line/);
    await share(BEN);
  });

  it('refuses empty, long and misplaced comments', async () => {
    const { slug } = await share(BEN);
    await expect(comment(slug, { p_name: '  ' })).rejects.toThrow(/invalid comment/);
    await expect(comment(slug, { p_body: ' ' })).rejects.toThrow(/invalid comment/);
    await expect(comment(slug, { p_body: 'x'.repeat(2001) })).rejects.toThrow(/invalid comment/);
    await expect(comment(slug, { p_line: 'why.9' })).rejects.toThrow(/no such line/);
    await expect(comment('0'.repeat(32))).rejects.toThrow(/closed/);
  });

  it('marks the owner’s replies, and tells the owner only about other people’s', async () => {
    const { slug } = await share(BEN);
    const reply = await comment(slug, { p_name: 'Ben', p_body: 'Because of the small teams.' }, BEN);
    expect(reply.byOwner).toBe(true);
    const fresh = await call<Row[]>(BEN, 'saas_gl_new_comments', { p_after: 0 });
    expect(fresh.map((c) => [c.studyId, c.name])).toEqual([['r1', 'Sam Lee']]);
    expect(await call(BEN, 'saas_gl_new_comments', { p_after: fresh[0].id })).toEqual([]);
    expect(await call(CAL, 'saas_gl_new_comments', { p_after: 0 })).toEqual([]);
  });

  it('lets a comment be ticked off by the owner, and taken back by whoever wrote it', async () => {
    const { slug } = await share(BEN);
    const c = await comment(slug, { p_body: 'Second thought' });
    expect(await call(CAL, 'saas_gl_comment_done', { p_id: c.id, p_done: true })).toBe(false);
    expect(await call(BEN, 'saas_gl_comment_done', { p_id: c.id, p_done: true })).toBe(true);
    // The whole exchange about a line is ticked off together, and a new answer opens it again.
    expect((await state(BEN))!.comments.every((x) => x.done)).toBe(true);
    const again = await comment(slug, { p_body: 'One more thing', p_to: c.id });
    expect((await state(BEN))!.comments.filter((x) => !x.done).map((x) => x.id)).toEqual([again.id]);
    expect(await call(null, 'saas_gl_comment_delete', { p_id: c.id, p_key: OTHER_KEY })).toBe(false);
    expect(await call(CAL, 'saas_gl_comment_delete', { p_id: c.id, p_key: null })).toBe(false);
    expect(await call(null, 'saas_gl_comment_delete', { p_id: c.id, p_key: KEY })).toBe(true);
    const d = await comment(slug, { p_body: 'Third thought' });
    expect(await call(BEN, 'saas_gl_comment_delete', { p_id: d.id, p_key: null })).toBe(true);
  });

  it('slows down a flood of comments, but not the owner', async () => {
    const { slug } = await share(DEE, 'flood');
    for (let i = 0; i < 30; i++) await comment(slug, { p_body: `Comment ${i}` });
    await expect(comment(slug)).rejects.toThrow(/slow down/);
    expect((await comment(slug, { p_name: 'Dee' }, DEE)).byOwner).toBe(true);
  });

  it('kills the old link for good when sharing stops, and keeps the comments', async () => {
    const { slug } = await share(BEN);
    expect(await call(CAL, 'saas_gl_unshare', { p_study_id: 'r1' })).toBe(false);
    expect(await call(BEN, 'saas_gl_unshare', { p_study_id: 'r1' })).toBe(true);
    expect(await call(null, 'saas_gl_shared', { p_slug: slug })).toBeNull();
    await expect(comment(slug)).rejects.toThrow(/closed/);
    expect(await state(BEN)).toMatchObject({ slug: null });
    const again = await share(BEN);
    expect(again.slug).not.toBe(slug);
    expect(await call(null, 'saas_gl_shared', { p_slug: slug })).toBeNull();
    expect((await state(BEN))!.comments.length).toBeGreaterThan(0);
  });

  it('forgets the page and its comments when the project is deleted, and only for its owner', async () => {
    const page = { view: {}, lines: { summary: 'Charge $24.' } };
    const { slug } = await call<{ slug: string }>(BEN, 'saas_gl_share', { p_study_id: 'gone', p_page: page });
    await call(null, 'saas_gl_comment', { p_slug: slug, p_line: 'summary', p_name: 'Kim', p_body: 'Good for the board', p_key: KEY });
    expect(await call(CAL, 'saas_gl_unshare', { p_study_id: 'gone', p_forget: true })).toBe(false);
    expect(await call(BEN, 'saas_gl_unshare', { p_study_id: 'gone', p_forget: true })).toBe(true);
    expect(await state(BEN, 'gone')).toBeNull();
    expect((await db.query(`select 1 from saas.gl_shares where study_id = 'gone'`)).rows).toEqual([]);
    expect((await db.query(`select 1 from saas.gl_comments where body = 'Good for the board'`)).rows).toEqual([]);
    // The other project's comments are untouched.
    expect((await state(BEN))!.comments.length).toBeGreaterThan(0);
  });

  it('is only for people with an account, and only for their own projects', async () => {
    await expect(share(null)).rejects.toThrow(/permission denied/);
    await expect(call(null, 'saas_gl_share_state', { p_study_id: 'r1' })).rejects.toThrow(/permission denied/);
    expect(await state(CAL)).toBeNull();
    await expect(share(BEN, 'r1', { view: {} })).rejects.toThrow(/invalid page/);
    await expect(share(BEN, 'r1', { view: { x: 'x'.repeat(210_000) }, lines: {} })).rejects.toThrow(/too large/);
  });
});

describe('step 4: projects with other people in them', () => {
  const secret = 's'.repeat(40);
  const data = { name: 'Harbor Pro', product: 'Harbor', rec: { price: 24 }, pack: { today: [] } };
  let project: string;
  let token: string;
  const start = (who: string, study = 'team1') => call<{ id: string; version: number }>(who, 'saas_gl_team_start', { p_study_id: study, p_data: data });
  const invite = (who: string, p_email: string, p_project = project) => call<{ id: number; token: string | null; joined: boolean }>(who, 'saas_gl_invite', { p_project, p_email });
  const team = (who: string) => call<{ role: string; owner: string; people: Row[] } | null>(who, 'saas_gl_team', { p_project: project });
  const put = (who: string, p_version: number, p_parts: Row) => call<{ saved: boolean; version: number; parts: Row; by: string } | null>(who, 'saas_gl_project_put', { p_project: project, p_version, p_parts });
  const get = (who: string, p_version = 0) => call<{ version: number; parts: Row; by: string | null } | null>(who, 'saas_gl_project_get', { p_project: project, p_version });

  it('needs the Team plan, and starting twice changes nothing', async () => {
    await expect(start(BEN)).rejects.toThrow(/team plan needed/);
    const a = await start(ANA);
    project = a.id;
    expect(await start(ANA)).toEqual(a);
    expect(a.version).toBe(1);
  });

  it('invites an address with a link only the owner can see', async () => {
    for (const bad of ['', 'ben', 'ben@', 'a@b.c d', 'a@b', '<x@example.com>']) await expect(invite(ANA, bad)).rejects.toThrow(/invalid email/);
    await expect(invite(ANA, 'Ana@Example.com')).rejects.toThrow(/that is you/);
    await expect(invite(BEN, 'cal@example.com')).rejects.toThrow(/not the owner/);
    const i = await invite(ANA, ' Ben@Example.com ');
    token = i.token!;
    expect((await invite(ANA, 'ben@example.com')).token).toBe(token);
    expect(await team(ANA)).toMatchObject({ role: 'owner', owner: 'Ana', people: [{ email: 'ben@example.com', joined: false, expired: false, token }] });
    expect(await team(BEN)).toBeNull();
    expect(await call(null, 'saas_gl_invited', { p_token: token })).toEqual({ project: 'Harbor Pro', from: 'Ana', state: 'open', studyId: null });
    expect(await call(null, 'saas_gl_invited', { p_token: '0'.repeat(32) })).toBeNull();
    // Someone who never gave a name is known by their email, not as "New user".
    await db.query(`update saas.accounts set name = 'New user' where user_id = $1`, [ANA]);
    expect(await call(null, 'saas_gl_invited', { p_token: token })).toMatchObject({ from: 'ana@example.com' });
    await db.query(`update saas.accounts set name = 'Ana' where user_id = $1`, [ANA]);
  });

  it('lets one person in with each link', async () => {
    expect(await get(BEN)).toBeNull();
    await expect(call(null, 'saas_gl_join', { p_token: token })).rejects.toThrow(/permission denied/);
    const joined = await call<Row>(BEN, 'saas_gl_join', { p_token: token });
    expect(joined).toMatchObject({ id: project, studyId: 'team1', role: 'member', data });
    expect(await call(BEN, 'saas_gl_join', { p_token: token })).toEqual(joined);
    await expect(call(CAL, 'saas_gl_join', { p_token: token })).rejects.toThrow(/invite used/);
    const t = await team(BEN);
    expect(t).toMatchObject({ role: 'member', people: [{ name: 'Ben', joined: true, you: true, token: null }] });
    expect(await call(BEN, 'saas_gl_projects')).toEqual([{ id: project, studyId: 'team1', version: 1, role: 'member' }]);
    expect(await call(CAL, 'saas_gl_projects')).toEqual([]);
  });

  it('turns an old invite away until it is sent again', async () => {
    const i = await invite(ANA, 'cal@example.com');
    await db.query(`update saas.gl_members set invited_at = now() - interval '15 days' where id = $1`, [i.id]);
    expect(await call(null, 'saas_gl_invited', { p_token: i.token })).toMatchObject({ state: 'expired' });
    await expect(call(CAL, 'saas_gl_join', { p_token: i.token })).rejects.toThrow(/invite expired/);
    const again = await invite(ANA, 'cal@example.com');
    expect(again.token).not.toBe(i.token);
    expect(await call(ANA, 'saas_gl_uninvite', { p_member: i.id })).toBe(true);
    expect(await call(null, 'saas_gl_invited', { p_token: again.token })).toBeNull();
  });

  it('saves work on different parts at the same time, and never over the same part', async () => {
    expect(await put(ANA, 1, { rec: { price: 25 } })).toMatchObject({ saved: true, version: 2, parts: {} });
    // Ben still has version 1, but works on something else.
    expect(await put(BEN, 1, { product: 'Harbor 2' })).toMatchObject({ saved: true, version: 3, parts: { rec: { price: 25 } }, by: 'Ana' });
    // Ana has version 2 and touches what Ben just changed.
    expect(await put(ANA, 2, { product: 'Harbor X', name: 'New' })).toMatchObject({ saved: false, version: 3, parts: { product: 'Harbor 2' }, by: 'Ben' });
    expect(await put(ANA, 3, { product: 'Harbor X' })).toMatchObject({ saved: true, version: 4 });
    expect(await get(BEN, 3)).toMatchObject({ version: 4, parts: { product: 'Harbor X' }, by: 'Ana' });
    expect(await get(BEN, 4)).toMatchObject({ version: 4, parts: {} });
    expect((await get(BEN, 0))!.parts).toEqual({ ...data, product: 'Harbor X', rec: { price: 25 } });
    expect(await put(CAL, 4, { name: 'Mine now' })).toBeNull();
    expect(await get(CAL, 0)).toBeNull();
  });

  it('shares the survey, its answers and its comments with the people in the project', async () => {
    const survey = { product: 'Harbor' };
    const prices = { segment: 'mid', tooCheap: 10, cheap: 20, expensive: 30, tooExpensive: 40 };
    await call(ANA, 'saas_gl_publish', { p_slug: 'harbor-pro', p_study_id: 'team1', p_survey: survey, p_status: 'fielding' });
    await call(ANA, 'saas_gl_publish', { p_slug: 'ana-secret', p_study_id: 'other', p_survey: survey, p_status: 'fielding' });
    await call(null, 'saas_gl_respond', { p_slug: 'harbor-pro', p_answer: prices });
    await call(null, 'saas_gl_respond', { p_slug: 'ana-secret', p_answer: prices });
    const read = (who: string, p_slug: string) => call<Row[]>(who, 'saas_gl_responses', { p_slug, p_after: 0 }).then((r) => r.length);
    expect(await read(BEN, 'harbor-pro')).toBe(1);
    expect(await read(BEN, 'ana-secret')).toBe(0);
    expect(await read(CAL, 'harbor-pro')).toBe(0);
    // The owner's plan decides how many answers fit, whoever presses the button.
    expect(await call(BEN, 'saas_gl_publish', { p_slug: 'harbor-pro', p_study_id: 'team1', p_survey: survey, p_status: 'completed' })).toMatchObject({ maxResponses: 5000 });
    await expect(call(BEN, 'saas_gl_publish', { p_slug: 'ana-secret', p_study_id: 'team1', p_survey: survey, p_status: 'completed' })).rejects.toThrow(/slug taken/);
    await expect(call(CAL, 'saas_gl_publish', { p_slug: 'harbor-pro', p_study_id: 'team1', p_survey: survey, p_status: 'fielding' })).rejects.toThrow(/slug taken/);

    const page = { view: {}, lines: { summary: 'Charge $24.' } };
    const a = await call<{ slug: string }>(ANA, 'saas_gl_share', { p_study_id: 'team1', p_page: page });
    expect((await call<{ slug: string }>(BEN, 'saas_gl_share', { p_study_id: 'team1', p_page: page })).slug).toBe(a.slug);
    await call(null, 'saas_gl_comment', { p_slug: a.slug, p_line: 'summary', p_name: 'Kim', p_body: 'Good', p_key: KEY });
    expect((await call<Row[]>(BEN, 'saas_gl_new_comments', { p_after: 0 })).some((c) => c.name === 'Kim')).toBe(true);
  });

  it('can’t be used to take over a project someone already has', async () => {
    const mine = await call<{ id: string }>(DEE, 'saas_gl_team_start', { p_study_id: 'r1', p_data: data });
    const i = await invite(DEE, 'someone@example.com', mine.id);
    await expect(call(BEN, 'saas_gl_join', { p_token: i.token })).rejects.toThrow(/project exists/);
  });

  it('gives the mail server what it needs, a few times at most', async () => {
    await db.query(`insert into saas.secrets values ('goldilocks', $1) on conflict (product) do update set secret = excluded.secret`, [secret]);
    const i = await invite(ANA, 'kim@example.com');
    const mail = (p_user = ANA, p_secret = secret) => call(null, 'saas_server_invite', { p_product: 'goldilocks', p_secret, p_user, p_member: i.id });
    await expect(mail(ANA, 'guess')).rejects.toThrow(/forbidden/);
    expect(await mail(BEN)).toBeNull();
    expect(await mail()).toEqual({ email: 'kim@example.com', token: i.token, project: 'Harbor Pro', from: 'Ana' });
    expect(await mail()).toEqual({ wait: true });
    await db.query(`update saas.gl_members set sent_at = now() - interval '1 hour', sent = 5 where id = $1`, [i.id]);
    expect(await mail()).toEqual({ wait: true });
  });

  it('closes the door behind people who leave or are taken out', async () => {
    const ben = (await team(ANA))!.people.find((p) => p.name === 'Ben')!;
    expect(await call(CAL, 'saas_gl_uninvite', { p_member: ben.id })).toBe(false);
    expect(await call(BEN, 'saas_gl_uninvite', { p_member: ben.id })).toBe(true);
    expect(await get(BEN)).toBeNull();
    expect(await put(BEN, 4, { name: 'x' })).toBeNull();
    expect(await call(BEN, 'saas_gl_responses', { p_slug: 'harbor-pro', p_after: 0 })).toEqual([]);
    expect(await call(BEN, 'saas_gl_team_end', { p_project: project })).toBe(false);
    expect(await call(ANA, 'saas_gl_team_end', { p_project: project })).toBe(true);
    expect(await get(ANA)).toBeNull();
    // Her survey and answers are still hers.
    expect((await call<Row[]>(ANA, 'saas_gl_responses', { p_slug: 'harbor-pro', p_after: 0 })).length).toBe(1);
  });

  it('keeps the new tables closed to direct reads', async () => {
    await db.exec('set role authenticated');
    for (const t of ['gl_shares', 'gl_comments', 'gl_projects', 'gl_members']) await expect(db.query(`select * from saas.${t}`)).rejects.toThrow(/permission denied/);
    await db.exec('reset role');
  });
});

describe('step 1: feature answers', () => {
  const prices = { segment: 'mid', tooCheap: 10, cheap: 20, expensive: 30, tooExpensive: 40 };
  const survey = { product: 'Acme Pro', features: [{ id: 'sso', name: 'SSO' }, { id: 'api', name: 'API' }] };

  it('says which steps have run', async () => {
    expect(await call(null, 'saas_gl_version')).toBe(steps.length);
  });

  it('keeps picks that are in the survey and drops everything else', async () => {
    await call(BEN, 'saas_gl_publish', { p_slug: 'acme-pro', p_study_id: 's1', p_survey: survey, p_status: 'fielding' });
    expect(await call(null, 'saas_gl_respond', { p_slug: 'acme-pro', p_answer: { ...prices, must: ['sso', 'made-up', { a: 1 }], extra: 'api', note: 'x' } })).toBe(true);
    expect(await call(null, 'saas_gl_respond', { p_slug: 'acme-pro', p_answer: prices })).toBe(true);
    const got = await call<Record<string, unknown>[]>(BEN, 'saas_gl_responses', { p_slug: 'acme-pro', p_after: 0 });
    expect(got.map(({ must, extra, note }) => ({ must, extra, note }))).toEqual([
      { must: ['sso'], extra: [], note: undefined },
      { must: [], extra: [], note: undefined },
    ]);
  });

  it('leaves surveys without features exactly as they were', async () => {
    await call(BEN, 'saas_gl_publish', { p_slug: 'acme-old', p_study_id: 's2', p_survey: { product: 'Old' }, p_status: 'fielding' });
    await call(null, 'saas_gl_respond', { p_slug: 'acme-old', p_answer: { ...prices, must: ['sso'] } });
    const [r] = await call<Record<string, unknown>[]>(BEN, 'saas_gl_responses', { p_slug: 'acme-old', p_after: 0 });
    expect(Object.keys(r).sort()).toEqual(['cheap', 'expensive', 'rid', 'segment', 'submittedAt', 'tooCheap', 'tooExpensive']);
  });

  it('still refuses prices out of order and closed surveys', async () => {
    await expect(call(null, 'saas_gl_respond', { p_slug: 'acme-pro', p_answer: { ...prices, cheap: 5 } })).rejects.toThrow(/invalid answer/);
    await call(BEN, 'saas_gl_publish', { p_slug: 'acme-pro', p_study_id: 's1', p_survey: survey, p_status: 'completed' });
    expect(await call(null, 'saas_gl_respond', { p_slug: 'acme-pro', p_answer: prices })).toBe(false);
  });

  it('does not let a visitor read tables or helpers directly', async () => {
    await db.exec('set role anon');
    await expect(db.query('select * from saas.gl_responses')).rejects.toThrow(/permission denied/);
    await expect(db.query(`select saas.gl_picked('[]', '[]')`)).rejects.toThrow(/permission denied/);
    await db.exec('reset role');
  });
});
