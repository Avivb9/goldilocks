// POST /api/billing/webhook: Stripe reports what happened, and the account or the project follows.
// Reports can come late, twice or out of order, so each one is safe to handle again.
import { PRODUCT, fail, getAccount, json, parseLookup, rpc, secret, setBilling, stripe, userByCustomer, verifyStripe } from '../_saas.js';

type Sub = {
  id: string;
  customer: string;
  status: string;
  trial_end: number | null;
  current_period_end: number;
  cancel_at_period_end: boolean;
  metadata?: Record<string, string>;
  items: { data: { price: { lookup_key: string | null } }[] };
};

const STATUS: Record<string, string> = {
  trialing: 'trialing',
  active: 'active',
  past_due: 'past_due',
  unpaid: 'past_due',
  incomplete: 'past_due',
  canceled: 'canceled',
  incomplete_expired: 'canceled',
  paused: 'canceled',
};

/** One Stripe account can sell several products, and all of them report here. */
const ours = (o: { metadata?: Record<string, string> | null }) => !o.metadata?.product || o.metadata.product === PRODUCT;

/** Reads the subscription as it is now, because the report may be older. */
async function applySubscription(id: string) {
  const sub = await stripe<Sub>(`subscriptions/${id}`);
  if (!ours(sub)) return;
  const userId = sub.metadata?.user_id || (await userByCustomer(sub.customer));
  if (!userId) return;
  // The end of an old subscription must not switch off the one that replaced it.
  if (['canceled', 'incomplete_expired'].includes(sub.status)) {
    const now = (await getAccount(userId))?.stripeSubscriptionId;
    if (now && now !== sub.id) return;
  }
  const parsed = parseLookup(sub.items.data[0]?.price.lookup_key);
  const iso = (s: number | null) => (s ? new Date(s * 1000).toISOString() : null);
  await setBilling(userId, {
    customerId: sub.customer,
    subscriptionId: sub.id,
    status: STATUS[sub.status] ?? 'past_due',
    ...(parsed ? { plan: parsed.plan, billing: parsed.billing } : {}),
    ...(sub.trial_end ? { trialEndsAt: iso(sub.trial_end) } : {}),
    currentPeriodEnd: iso(sub.current_period_end),
    cancelAtPeriodEnd: sub.cancel_at_period_end,
  });
}

type Paid = { id: string; payment_intent: string | null; payment_status: string; amount_total: number | null; currency: string | null; metadata?: Record<string, string> | null };

/** A project was paid for. Some ways to pay settle days later; Stripe reports again when the money is there. */
async function applyProject(s: Paid) {
  const { product, user_id, project } = s.metadata ?? {};
  if (product !== PRODUCT || !user_id || !project || s.payment_status === 'unpaid') return;
  const r = await rpc<{ twice: boolean }>('saas_server_purchase', {
    p_product: PRODUCT,
    p_secret: secret(),
    p_user: user_id,
    p_study_id: project,
    p_session: s.id,
    p_payment: s.payment_intent,
    p_amount: s.amount_total ?? 0,
    p_currency: s.currency ?? 'usd',
  });
  if (r.twice) console.error(`Paid twice for one project. Refund ${s.payment_intent} in Stripe.`);
}

export async function POST(req: Request): Promise<Response> {
  const whsec = process.env.STRIPE_WEBHOOK_SECRET;
  if (!whsec) {
    console.error('STRIPE_WEBHOOK_SECRET is not set');
    return fail('Not set up.', 500);
  }
  const payload = await req.text();
  if (!verifyStripe(payload, req.headers.get('stripe-signature'), whsec)) return fail('bad signature', 400);
  const event = JSON.parse(payload) as { type: string; data: { object: Record<string, any> } };
  try {
    const o = event.data.object;
    if (event.type === 'checkout.session.completed' && o.mode === 'subscription' && o.subscription) await applySubscription(o.subscription);
    else if (event.type.startsWith('customer.subscription.')) await applySubscription(o.id);
    else if (event.type === 'checkout.session.completed' || event.type === 'checkout.session.async_payment_succeeded') {
      if (o.mode === 'payment') await applyProject(o as Paid);
    } else if (event.type === 'charge.refunded' && o.refunded && o.payment_intent) {
      // Only a full refund. After a part refund the project stays open.
      const known = await rpc<boolean>('saas_server_refund', { p_product: PRODUCT, p_secret: secret(), p_payment: o.payment_intent });
      if (!known && o.metadata?.product === PRODUCT && o.metadata.project) throw new Error('A refund came before its payment.');
    }
    return json({ received: true });
  } catch (e) {
    console.error(e);
    // A 500 makes Stripe retry later.
    return fail('Not saved.', 500);
  }
}
