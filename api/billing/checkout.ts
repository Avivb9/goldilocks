// GET  /api/billing/checkout → { open, since }: whether anything can be bought right now, and when that began.
// POST /api/billing/checkout {plan: 'team', billing} or {project: {id, name}} → { url } of a Stripe Checkout page.
// Someone still in their free Team trial keeps the rest of it, so choosing the plan early never cuts it short.
import { PRODUCT, PROJECT_PRICE, caller, fail, getAccount, json, lookupKey, origin, rpc, setBilling, stripe, type ServerAccount } from '../_saas.js';
import { openSince } from './_open.js';

const NOT_OPEN = 'Payments are not open yet. You have not been charged.';

export async function GET(): Promise<Response> {
  const since = await openSince();
  return Response.json({ open: !!since, since }, { headers: { 'Cache-Control': 'public, max-age=60, s-maxage=300' } });
}

/** Stripe shows this name on its page. Only plain text on one line goes there. */
const plain = (v: unknown) =>
  String(v ?? '')
    .replace(/[\u0000-\u001f<>[\]()*_`]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 60);

async function priceId(key: string): Promise<string | undefined> {
  const { data } = await stripe<{ data: { id: string }[] }>('prices', { lookup_keys: [key], active: 'true', limit: 1 }, 'GET');
  if (!data[0]) console.error(`No active Stripe price ${key}. Run scripts/stripe-setup.mjs.`);
  return data[0]?.id;
}

/** What the database writes when someone gave no name. It would end up on their invoice. */
const NO_NAME = 'New user';

type Caller = { id: string; email: string | null; token: string };

async function customerOf(user: Caller, account: ServerAccount): Promise<string> {
  if (account.stripeCustomerId) {
    // A customer made with a test key is unknown to the live one. Anything else that goes wrong is a real problem.
    const known = await stripe<{ deleted?: boolean }>(`customers/${account.stripeCustomerId}`).then(
      (c) => !c.deleted,
      (e: Error) => {
        if (/No such customer/i.test(e.message)) return false;
        throw e;
      },
    );
    if (known) return account.stripeCustomerId;
  }
  const c = await stripe<{ id: string }>('customers', { email: user.email ?? account.email ?? undefined, name: account.name === NO_NAME ? undefined : account.name, metadata: { user_id: user.id, product: PRODUCT } });
  await setBilling(user.id, { customerId: c.id });
  return c.id;
}

/** Everything both kinds of payment share. */
const common = (user: Caller, price: string, customer: string, metadata: Record<string, string>) => ({
  customer,
  client_reference_id: user.id,
  line_items: [{ price, quantity: 1 }],
  allow_promotion_codes: true,
  billing_address_collection: 'auto',
  metadata,
});

async function forProject(req: Request, user: Caller, account: ServerAccount, project: { id?: unknown; name?: unknown }): Promise<Response> {
  const id = typeof project.id === 'string' && /^[\w-]{1,80}$/.test(project.id) ? project.id : null;
  if (!id) return fail('That project was not found.');
  if (account.effective === 'team' && account.status !== 'trialing') return fail('Your Team plan already covers this project. Reload the page.', 409);
  const { paid } = await rpc<{ paid: string[] }>('saas_gl_paid', {}, user.token);
  if (paid.includes(id)) return fail('This project is paid for already. Reload the page to open it.', 409);
  const price = await priceId(PROJECT_PRICE);
  if (!price) return fail(NOT_OPEN, 503);
  const customer = await customerOf(user, account);
  const metadata = { user_id: user.id, product: PRODUCT, project: id };
  const name = plain(project.name);
  const base = origin(req);
  const session = await stripe<{ url: string }>('checkout/sessions', {
    ...common(user, price, customer, metadata),
    mode: 'payment',
    payment_intent_data: { metadata, receipt_email: user.email ?? undefined, description: name ? `Goldilocks project: ${name}` : 'One Goldilocks project' },
    ...(name ? { custom_text: { submit: { message: `This pays once for the project “${name}”.` } } } : {}),
    success_url: `${base}/billing/done?project=${id}`,
    cancel_url: `${base}/projects/${id}/recommendation?pay=1`,
  });
  return json({ url: session.url });
}

async function forTeam(req: Request, user: Caller, account: ServerAccount, billing: 'monthly' | 'annual'): Promise<Response> {
  if (account.stripeSubscriptionId && ['active', 'past_due', 'trialing'].includes(account.status)) {
    return fail('You already have a subscription. Manage it from billing.', 409);
  }
  const price = await priceId(lookupKey('team', billing));
  if (!price) return fail(NOT_OPEN, 503);
  const customer = await customerOf(user, account);
  const trialEnd = account.status === 'trialing' && account.trialEndsAt ? Math.floor(new Date(account.trialEndsAt).getTime() / 1000) : 0;
  // Stripe needs a trial end at least 48 hours away; closer than that, billing starts now.
  const keepTrial = trialEnd > Date.now() / 1000 + 49 * 3600;
  const metadata = { user_id: user.id, product: PRODUCT, plan: 'team' };
  const base = origin(req);
  const session = await stripe<{ url: string }>('checkout/sessions', {
    ...common(user, price, customer, metadata), // flat price; the people in a team are included
    mode: 'subscription',
    subscription_data: { metadata, ...(keepTrial ? { trial_end: trialEnd } : {}) },
    success_url: `${base}/billing/done`,
    cancel_url: `${base}/settings/billing`,
  });
  return json({ url: session.url });
}

export async function POST(req: Request): Promise<Response> {
  try {
    if (!(await openSince())) return fail(NOT_OPEN, 503);
    const user = await caller(req);
    if (!user) return fail('Your sign-in ran out. Sign in again, then pay.', 401);
    const account = await getAccount(user.id);
    if (!account) return fail('Finish setting up your account first.', 403);
    const body = (await req.json().catch(() => ({}))) as { plan?: unknown; billing?: unknown; project?: { id?: unknown; name?: unknown } };
    const res = body.project
      ? await forProject(req, user, account, body.project)
      : body.plan === 'team'
        ? await forTeam(req, user, account, body.billing === 'annual' ? 'annual' : 'monthly')
        : fail('That plan is not sold.');
    // A daily total without any person in it (database step 6). It must never stop a payment.
    if (res.ok) await rpc('saas_gl_count', { p_event: 'checkout_started' }).catch(() => undefined);
    return res;
  } catch (e) {
    console.error(e);
    return fail('The payment page did not open. You have not been charged. Try again in a minute.', 500);
  }
}
