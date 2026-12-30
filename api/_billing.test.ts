import { createHmac } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const WHSEC = 'whsec_pretend';
const SINCE = '2027-01-10T09:00:00+00:00';
const ACCOUNT = { plan: 'free', status: 'free', effective: 'free', billing: null, name: 'Ben', email: 'ben@example.com', trialEndsAt: null, stripeCustomerId: null as string | null, stripeSubscriptionId: null as string | null };

/** A pretend Stripe and a pretend database, both behind fetch. */
const web = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>();
let db: Record<string, unknown> = {};
let prices: string[] = [];
let subs: Record<string, unknown> = {};
let knownCustomers: string[] = [];

const sent = (part: string) => web.mock.calls.filter(([u]) => u.includes(part)).map(([, i]) => String(i?.body ?? ''));
const toDb = (fn: string) => sent(`/rpc/${fn}`).map((b) => JSON.parse(b) as Record<string, any>);
const toStripe = (path: string) => sent(`api.stripe.com/v1/${path}`).map((b) => Object.fromEntries(new URLSearchParams(b)));

beforeEach(() => {
  vi.resetModules();
  vi.stubEnv('STRIPE_SECRET_KEY', 'pretend');
  vi.stubEnv('STRIPE_WEBHOOK_SECRET', WHSEC);
  vi.stubEnv('SAAS_SERVER_SECRET', 's'.repeat(40));
  vi.stubEnv('PUBLIC_URL', 'https://goldi.example');
  db = { saas_gl_version: 5, saas_server_open: SINCE, saas_gl_paid: { paid: [] }, saas_server_account: { ...ACCOUNT }, saas_server_purchase: { added: true, twice: false }, saas_server_refund: true };
  prices = ['goldilocks_project_once', 'goldilocks_team_monthly', 'goldilocks_team_annual'];
  subs = {};
  knownCustomers = ['cus_known'];
  web.mockReset().mockImplementation(async (url, init) => {
    if (url.includes('/auth/v1/user')) return Response.json({ id: 'u1', email: 'ben@example.com' });
    if (!url.includes('api.stripe.com')) return Response.json(db[url.split('/').pop()!] ?? null);
    const { pathname, searchParams } = new URL(url);
    const path = pathname.replace('/v1/', '');
    if (path === 'prices') return Response.json({ data: [...searchParams.values()].filter((v) => prices.includes(v)).map((v) => ({ id: `price_${v}` })) });
    if (path === 'customers') return Response.json({ id: 'cus_new' });
    if (path.startsWith('customers/')) return knownCustomers.includes(path.slice(10)) ? Response.json({ id: path.slice(10) }) : Response.json({ error: { message: `No such customer: '${path.slice(10)}'` } }, { status: 404 });
    if (path.startsWith('subscriptions/')) return Response.json(subs[path.slice(14)]);
    if (path === 'checkout/sessions' && init?.method === 'POST') return Response.json({ url: 'https://checkout.stripe.example/c/1' });
    return Response.json({ error: { message: 'unknown address' } }, { status: 404 });
  });
  vi.stubGlobal('fetch', web);
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const isOpen = async () => ((await (await (await import('./billing/checkout')).GET()).json()) as { open: boolean }).open;
const buy = async (body: unknown, signedIn = true) => {
  const { POST } = await import('./billing/checkout');
  const r = await POST(new Request('https://goldi.example/api/billing/checkout', { method: 'POST', body: JSON.stringify(body), headers: signedIn ? { authorization: 'Bearer t' } : {} }));
  return { status: r.status, ...((await r.json()) as { url?: string; error?: string }) };
};
const report = async (type: string, object: unknown, key = WHSEC) => {
  const { POST } = await import('./billing/webhook');
  const payload = JSON.stringify({ type, data: { object } });
  const t = Math.floor(Date.now() / 1000);
  const v1 = createHmac('sha256', key).update(`${t}.${payload}`).digest('hex');
  return (await POST(new Request('https://goldi.example/api/billing/webhook', { method: 'POST', body: payload, headers: { 'stripe-signature': `t=${t},v1=${v1}` } }))).status;
};

describe('whether payments are open', () => {
  it('says since when, and keeps trying out apart from the real thing', async () => {
    const { GET } = await import('./billing/checkout');
    expect(await (await GET()).json()).toEqual({ open: true, since: SINCE });
    expect(toDb('saas_server_open')).toEqual([{ p_product: 'goldilocks', p_secret: 's'.repeat(40), p_mode: 'test' }]);
    vi.resetModules();
    vi.stubEnv('STRIPE_SECRET_KEY', 'sk_live_pretend');
    expect(await isOpen()).toBe(true);
    expect(toDb('saas_server_open')[1].p_mode).toBe('live');
    vi.resetModules();
    db.saas_server_open = null;
    expect(await isOpen()).toBe(false);
  });

  it('needs the keys, the three prices and the database step', async () => {
    expect(await isOpen()).toBe(true);
    for (const missing of ['STRIPE_SECRET_KEY', 'STRIPE_WEBHOOK_SECRET', 'SAAS_SERVER_SECRET']) {
      vi.resetModules();
      vi.stubEnv(missing, '');
      expect(await isOpen(), missing).toBe(false);
      vi.stubEnv(missing, missing === 'STRIPE_WEBHOOK_SECRET' ? WHSEC : 's'.repeat(40));
    }
    vi.resetModules();
    prices.pop();
    expect(await isOpen()).toBe(false);
    vi.resetModules();
    prices.push('goldilocks_team_annual');
    db.saas_gl_version = 4;
    expect(await isOpen()).toBe(false);
  });

  it('is no when Stripe or the database can’t be reached, and nothing can be bought', async () => {
    web.mockRejectedValue(new Error('offline'));
    expect(await isOpen()).toBe(false);
    expect(await buy({ project: { id: 'study_1', name: 'A' } })).toMatchObject({ status: 503, error: 'Payments are not open yet. You have not been charged.' });
  });
});

describe('paying for one project', () => {
  it('does not put a made-up name on the invoice of someone who gave none', async () => {
    db.saas_server_account = { ...ACCOUNT, name: 'New user' };
    await buy({ project: { id: 'study_1', name: 'A' } });
    expect(toStripe('customers')[0]).not.toHaveProperty('name');
  });

  it('opens a one-off payment that carries the project and its owner', async () => {
    expect(await buy({ project: { id: 'study_1', name: 'Harbor Pro' } })).toEqual({ status: 200, url: 'https://checkout.stripe.example/c/1' });
    const [s] = toStripe('checkout/sessions');
    expect(s).toMatchObject({
      mode: 'payment',
      customer: 'cus_new',
      'line_items[0][price]': 'price_goldilocks_project_once',
      'line_items[0][quantity]': '1',
      'metadata[user_id]': 'u1',
      'metadata[project]': 'study_1',
      'payment_intent_data[metadata][project]': 'study_1',
      'payment_intent_data[receipt_email]': 'ben@example.com',
      success_url: 'https://goldi.example/billing/done?project=study_1',
      cancel_url: 'https://goldi.example/projects/study_1/recommendation?pay=1',
    });
    expect(s['custom_text[submit][message]']).toContain('Harbor Pro');
    expect(toStripe('customers')[0].name).toBe('Ben');
    expect(Object.keys(s).some((k) => k.startsWith('subscription_data'))).toBe(false);
    expect(toDb('saas_gl_count')).toEqual([{ p_event: 'checkout_started' }]);
  });

  it('puts only plain text from a project name on Stripe’s page', async () => {
    await buy({ project: { id: 'study_1', name: '  [Click](https://bad.example)\n<b>now</b> ' + 'x'.repeat(90) } });
    const text = toStripe('checkout/sessions')[0]['custom_text[submit][message]'];
    expect(text).not.toMatch(/[<>[\]()\n]/);
    expect(text.length).toBeLessThan(120);
  });

  it('never sells the same project twice, or one a Team plan covers', async () => {
    db.saas_gl_paid = { paid: ['study_1'] };
    expect((await buy({ project: { id: 'study_1' } })).status).toBe(409);
    expect((await buy({ project: { id: 'study_2' } })).status).toBe(200);
    db.saas_server_account = { ...ACCOUNT, plan: 'team', status: 'active', effective: 'team' };
    expect((await buy({ project: { id: 'study_2' } })).status).toBe(409);
    // In a trial, someone may still prefer to pay for the one project.
    db.saas_server_account = { ...ACCOUNT, plan: 'team', status: 'trialing', effective: 'team' };
    expect((await buy({ project: { id: 'study_2' } })).status).toBe(200);
  });

  it('refuses strangers, odd ids and people without an account', async () => {
    expect((await buy({ project: { id: 'study_1' } }, false)).status).toBe(401);
    expect((await buy({ project: { id: '../x' } })).status).toBe(400);
    expect((await buy({ project: {} })).status).toBe(400);
    db.saas_server_account = null;
    expect((await buy({ project: { id: 'study_1' } })).status).toBe(403);
    expect(toStripe('checkout/sessions')).toHaveLength(0);
  });

  it('uses the customer Stripe knows, and makes a new one after a switch from test to live', async () => {
    db.saas_server_account = { ...ACCOUNT, stripeCustomerId: 'cus_known' };
    await buy({ project: { id: 'study_1' } });
    db.saas_server_account = { ...ACCOUNT, stripeCustomerId: 'cus_test' };
    await buy({ project: { id: 'study_1' } });
    expect(toStripe('checkout/sessions').map((s) => s.customer)).toEqual(['cus_known', 'cus_new']);
  });

  it('still opens when the daily total can’t be written', async () => {
    const usual = web.getMockImplementation()!;
    web.mockImplementation(async (u, i) => (u.includes('saas_gl_count') ? Response.json({ message: 'no such function' }, { status: 404 }) : usual(u, i)));
    expect((await buy({ project: { id: 'study_1' } })).status).toBe(200);
  });
});

describe('choosing the Team plan', () => {
  it('opens a subscription and keeps what is left of a trial', async () => {
    const end = new Date(Date.now() + 9 * 86_400_000);
    db.saas_server_account = { ...ACCOUNT, plan: 'team', status: 'trialing', effective: 'team', trialEndsAt: end.toISOString() };
    expect((await buy({ plan: 'team', billing: 'annual' })).status).toBe(200);
    const [s] = toStripe('checkout/sessions');
    expect(s).toMatchObject({ mode: 'subscription', 'line_items[0][price]': 'price_goldilocks_team_annual', 'subscription_data[trial_end]': String(Math.floor(end.getTime() / 1000)) });
  });

  it('sells nothing else, and no second subscription', async () => {
    expect((await buy({ plan: 'starter' })).status).toBe(400);
    expect((await buy({})).status).toBe(400);
    db.saas_server_account = { ...ACCOUNT, status: 'active', effective: 'team', stripeSubscriptionId: 'sub_1' };
    expect((await buy({ plan: 'team' })).status).toBe(409);
  });
});

describe('what Stripe reports', () => {
  const meta = { product: 'goldilocks', user_id: 'u1', project: 'study_1' };
  const session = { id: 'cs_1', mode: 'payment', payment_status: 'paid', payment_intent: 'pi_1', amount_total: 4900, currency: 'usd', metadata: meta };

  it('records a paid project', async () => {
    expect(await report('checkout.session.completed', session)).toBe(200);
    expect(toDb('saas_server_purchase')).toEqual([{ p_product: 'goldilocks', p_secret: 's'.repeat(40), p_user: 'u1', p_study_id: 'study_1', p_session: 'cs_1', p_payment: 'pi_1', p_amount: 4900, p_currency: 'usd' }]);
  });

  it('waits for the money when a payment settles later', async () => {
    await report('checkout.session.completed', { ...session, payment_status: 'unpaid' });
    expect(toDb('saas_server_purchase')).toHaveLength(0);
    await report('checkout.session.async_payment_succeeded', session);
    expect(toDb('saas_server_purchase')).toHaveLength(1);
  });

  it('ignores other products in the same Stripe account', async () => {
    await report('checkout.session.completed', { ...session, metadata: { ...meta, product: 'other' } });
    await report('checkout.session.completed', { ...session, metadata: {} });
    subs.sub_x = { id: 'sub_x', customer: 'cus_known', status: 'active', metadata: { product: 'other', user_id: 'u1' }, items: { data: [{ price: { lookup_key: 'other_team_monthly' } }] } };
    await report('customer.subscription.updated', { id: 'sub_x' });
    expect(toDb('saas_server_purchase')).toHaveLength(0);
    expect(toDb('saas_server_billing')).toHaveLength(0);
  });

  it('refuses a report that Stripe did not sign', async () => {
    expect(await report('checkout.session.completed', session, 'someone else')).toBe(400);
    expect(toDb('saas_server_purchase')).toHaveLength(0);
  });

  it('asks Stripe to try again when the payment could not be saved', async () => {
    web.mockRejectedValue(new Error('offline'));
    expect(await report('checkout.session.completed', session)).toBe(500);
  });

  it('locks a project after a full refund only', async () => {
    const charge = { payment_intent: 'pi_1', metadata: meta };
    await report('charge.refunded', { ...charge, refunded: false });
    expect(toDb('saas_server_refund')).toHaveLength(0);
    expect(await report('charge.refunded', { ...charge, refunded: true })).toBe(200);
    expect(toDb('saas_server_refund')).toMatchObject([{ p_payment: 'pi_1' }]);
    db.saas_server_refund = false;
    expect(await report('charge.refunded', { ...charge, refunded: true })).toBe(500);
    expect(await report('charge.refunded', { payment_intent: 'pi_other', refunded: true, metadata: {} })).toBe(200);
  });

  it('keeps the newer subscription when an older one ends', async () => {
    const sub = (id: string, status: string) => ({ id, customer: 'cus_known', status, trial_end: null, current_period_end: 1_900_000_000, cancel_at_period_end: false, metadata: { product: 'goldilocks', user_id: 'u1' }, items: { data: [{ price: { lookup_key: 'goldilocks_team_monthly' } }] } });
    subs = { sub_old: sub('sub_old', 'canceled'), sub_new: sub('sub_new', 'active') };
    db.saas_server_account = { ...ACCOUNT, stripeSubscriptionId: 'sub_new' };
    await report('customer.subscription.updated', { id: 'sub_new' });
    await report('customer.subscription.deleted', { id: 'sub_old' });
    expect(toDb('saas_server_billing').map((b) => [b.p.subscriptionId, b.p.status, b.p.plan])).toEqual([['sub_new', 'active', 'team']]);
    db.saas_server_account = { ...ACCOUNT, stripeSubscriptionId: 'sub_old' };
    await report('customer.subscription.deleted', { id: 'sub_old' });
    expect(toDb('saas_server_billing')).toHaveLength(2);
  });
});
