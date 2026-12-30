import { beforeAll, describe, expect, it } from 'vitest';
import { ANA, BEN, CAL, DEE, call, db, openDatabase } from './test/db';

const SECRET = 'x'.repeat(40);
const pay = (user: string, study: string, session: string, payment: string | null = `pi_${session}`, secret = SECRET) =>
  call<{ added: boolean; twice: boolean }>(null, 'saas_server_purchase', { p_product: 'goldilocks', p_secret: secret, p_user: user, p_study_id: study, p_session: session, p_payment: payment, p_amount: 4900, p_currency: 'USD' });
const refund = (payment: string, secret = SECRET) => call<boolean>(null, 'saas_server_refund', { p_product: 'goldilocks', p_secret: secret, p_payment: payment });
const paid = async (who: string | null) => (await call<{ paid: string[] }>(who, 'saas_gl_paid')).paid;
const publish = (who: string, slug: string, study: string, status = 'fielding') => call<{ maxResponses: number }>(who, 'saas_gl_publish', { p_slug: slug, p_study_id: study, p_survey: {}, p_status: status });
const cap = async (slug: string) => (await db.query<{ n: number }>('select max_responses as n from saas.gl_surveys where slug = $1', [slug])).rows[0].n;

beforeAll(async () => {
  await openDatabase(2);
  await db.query('insert into saas.secrets values ($1, $2)', ['goldilocks', SECRET]);
}, 60_000);

describe('paying for one project', () => {
  it('lets that project collect 500 answers, also in a survey that is already out', async () => {
    expect((await publish(BEN, 'ben-one', 'study-1')).maxResponses).toBe(50);
    expect((await publish(BEN, 'ben-two', 'study-2')).maxResponses).toBe(50);
    expect(await pay(BEN, 'study-1', 'cs_1')).toEqual({ added: true, twice: false });
    expect(await paid(BEN)).toEqual(['study-1']);
    expect(await cap('ben-one')).toBe(500);
    expect(await cap('ben-two')).toBe(50);
    expect((await publish(BEN, 'ben-one', 'study-1')).maxResponses).toBe(500);
  });

  it('counts a repeated report once, and says when someone paid twice', async () => {
    expect(await pay(BEN, 'study-1', 'cs_1')).toEqual({ added: false, twice: false });
    expect(await pay(BEN, 'study-1', 'cs_1b')).toEqual({ added: true, twice: true });
    expect(await paid(BEN)).toEqual(['study-1']);
  });

  it('belongs to the person who paid', async () => {
    expect(await paid(CAL)).toEqual([]);
    expect(await paid(null)).toEqual([]);
    expect((await publish(CAL, 'cal-one', 'study-1')).maxResponses).toBe(50);
  });

  it('never lowers what a plan allows', async () => {
    await pay(ANA, 'ana-1', 'cs_ana');
    expect((await publish(ANA, 'ana-one', 'ana-1')).maxResponses).toBe(5000);
  });

  it('locks again after a refund, but not while another payment stands', async () => {
    expect(await refund('pi_cs_1b')).toBe(true);
    expect(await paid(BEN)).toEqual(['study-1']);
    expect(await refund('pi_cs_1')).toBe(true);
    expect(await refund('pi_cs_1')).toBe(true);
    expect(await paid(BEN)).toEqual([]);
    expect(await cap('ben-one')).toBe(50);
    expect(await refund('pi_unknown')).toBe(false);
  });

  it('records a payment only for the server', async () => {
    await expect(pay(BEN, 'study-2', 'cs_fake', 'pi_fake', 'y'.repeat(40))).rejects.toThrow(/forbidden/);
    await expect(refund('pi_cs_ana', 'y'.repeat(40))).rejects.toThrow(/forbidden/);
    await expect(call(BEN, 'saas_gl_publish', { p_slug: 'x-one', p_study_id: 'a', p_survey: {}, p_status: 'draft' })).resolves.toBeTruthy();
    await expect(call(null, 'saas_gl_publish', { p_slug: 'x-two', p_study_id: 'a', p_survey: {}, p_status: 'draft' })).rejects.toThrow(/permission denied/);
  });

  it('remembers when payments first opened, apart for test and live keys', async () => {
    const open = (p_mode: string, p_secret = SECRET) => call<string>(null, 'saas_server_open', { p_product: 'goldilocks', p_secret, p_mode });
    const first = await open('test');
    expect(Math.abs(Date.now() - new Date(first).getTime())).toBeLessThan(120_000);
    await db.query(`update saas.gl_sales set opened_at = '2027-01-10T09:00:00Z' where mode = 'test'`);
    expect(new Date(await open('test')).toISOString()).toBe('2027-01-10T09:00:00.000Z');
    expect(new Date(await open('live')).getTime()).not.toBe(new Date('2027-01-10T09:00:00Z').getTime());
    await expect(open('live', 'y'.repeat(40))).rejects.toThrow(/forbidden/);
  });
});

describe('the Team trial for someone on Free', () => {
  it('starts once, for 14 days', async () => {
    const a = await call<{ plan: string; status: string; effective: string; trialEndsAt: string }>(CAL, 'saas_gl_trial');
    expect(a).toMatchObject({ plan: 'team', status: 'trialing', effective: 'team' });
    expect((new Date(a.trialEndsAt).getTime() - Date.now()) / 86_400_000).toBeCloseTo(14, 1);
    expect((await publish(CAL, 'cal-one', 'study-1')).maxResponses).toBe(5000);
    await expect(call(CAL, 'saas_gl_trial')).rejects.toThrow(/trial used/);
    await db.query(`update saas.accounts set trial_ends_at = now() - interval '1 day' where user_id = $1`, [CAL]);
    await expect(call(CAL, 'saas_gl_trial')).rejects.toThrow(/trial used/);
  });

  it('is not for people who pay already, or for visitors', async () => {
    await expect(call(DEE, 'saas_gl_trial')).rejects.toThrow(/trial used/);
    await expect(call(null, 'saas_gl_trial')).rejects.toThrow(/permission denied/);
  });
});

describe('daily totals', () => {
  const funnel = async (days = 30) => Object.fromEntries((await db.query<{ step: string; total: string }>('select * from saas.gl_funnel($1)', [days])).rows.map((r) => [r.step, Number(r.total)]));

  it('adds up what browsers report, and ignores anything else', async () => {
    await call(null, 'saas_gl_count', { p_event: 'survey_created' });
    await call(BEN, 'saas_gl_count', { p_event: 'survey_created' });
    await call(BEN, 'saas_gl_count', { p_event: 'survey_launched' });
    await call(null, 'saas_gl_count', { p_event: 'paid' });
    await call(null, 'saas_gl_count', { p_event: 'x; drop table' });
    expect(await funnel()).toMatchObject({ survey_created: 2, survey_launched: 1, csv_imported: 0, checkout_started: 0 });
    expect((await db.query('select * from saas.gl_counts')).rows).toHaveLength(2);
  });

  it('counts answers and payments from the real rows', async () => {
    await db.query(`insert into saas.gl_responses (slug, answer) select 'ben-two', '{}'::jsonb from generate_series(1, 50)`);
    await db.query(`insert into saas.gl_responses (slug, answer) select 'ben-one', '{}'::jsonb from generate_series(1, 20)`);
    // Ana's payment stands, both of Ben's were refunded. Ana and Dee are on Team.
    expect(await funnel()).toMatchObject({ answers_20: 2, answers_50: 1, paid: 1, team_plans_now: 2 });
    await db.query(`update saas.gl_responses set created_at = now() - interval '40 days'`);
    expect(await funnel()).toMatchObject({ answers_20: 0, answers_50: 0 });
  });

  it('gives nobody but the owner of the database a look', async () => {
    await db.exec('set role authenticated');
    await expect(db.query('select * from saas.gl_funnel(30)')).rejects.toThrow(/permission denied/);
    await db.exec('reset role');
  });
});
