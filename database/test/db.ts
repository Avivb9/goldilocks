/** A throwaway Postgres in memory with all numbered steps, and four people in it. */
import { PGlite } from '@electric-sql/pglite';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const here = join(import.meta.dirname, '..');
export const steps = readdirSync(here)
  .filter((f) => /^\d+-.*\.sql$/.test(f))
  .sort((a, b) => parseInt(a) - parseInt(b));

export const ANA = '00000000-0000-0000-0000-00000000000a';
export const BEN = '00000000-0000-0000-0000-00000000000b';
export const CAL = '00000000-0000-0000-0000-00000000000c';
export const DEE = '00000000-0000-0000-0000-00000000000d';

export let db: PGlite;

let last: Promise<unknown> = Promise.resolve();
/** Calls a function the way the app does: as a signed-in person, or as a visitor when `who` is null. */
export function call<T>(who: string | null, fn: string, args: Record<string, unknown> = {}): Promise<T> {
  // There is one connection, so two people have to take turns.
  const mine = last.then(async () => {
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
  });
  last = mine.catch(() => undefined);
  return mine;
}

export async function openDatabase(passes = 1) {
  db = await PGlite.create();
  await db.exec(readFileSync(join(here, 'test/base.sql'), 'utf8'));
  for (let pass = 1; pass <= passes; pass++)
    for (const f of steps) {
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
}
