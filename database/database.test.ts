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
  for (const [id, name, plan] of [[ANA, 'Ana', 'team'], [BEN, 'Ben', 'free'], [CAL, 'Cal', 'free']]) {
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
