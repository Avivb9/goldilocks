#!/usr/bin/env node
// Creates (or updates) this product's Stripe catalogue, customer portal and webhook.
// Safe to run again. Use a test key first, then your live key.
//
//   STRIPE_SECRET_KEY=sk_test_... node scripts/stripe-setup.mjs https://your-domain.com
//
// Prints the STRIPE_WEBHOOK_SECRET to add to the hosting environment.

import { readFileSync } from 'node:fs';

const PRODUCT = 'goldilocks';
const LABEL = 'Goldilocks';
/** The version the server code was written for. Reports to the webhook use the same one. */
const VERSION = '2024-06-20';
/** The same file the website reads, so a price can't differ between the page and the checkout. */
const PRICES = JSON.parse(readFileSync(new URL('../src/data/prices.json', import.meta.url), 'utf8'));
/** What is sold: [name to find the price by, dollars, how often]. */
const SELLS = {
  project: { name: 'One project', prices: [['once', PRICES.project, null]] },
  team: { name: 'Team', prices: [['monthly', PRICES.team.monthly, 'month'], ['annual', PRICES.team.yearly, 'year']] },
};
const EVENTS = [
  'checkout.session.completed',
  'checkout.session.async_payment_succeeded',
  'charge.refunded',
  'customer.subscription.created',
  'customer.subscription.updated',
  'customer.subscription.deleted',
];

const key = process.env.STRIPE_SECRET_KEY;
if (!key) {
  console.error('Set STRIPE_SECRET_KEY first.');
  process.exit(1);
}
const site = process.argv[2]?.replace(/\/$/, '');

function form(obj, prefix = '', out = new URLSearchParams()) {
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined || v === null) continue;
    const kk = prefix ? `${prefix}[${k}]` : k;
    if (Array.isArray(v)) v.forEach((x, i) => (typeof x === 'object' ? form(x, `${kk}[${i}]`, out) : out.append(`${kk}[${i}]`, String(x))));
    else if (typeof v === 'object') form(v, kk, out);
    else out.append(kk, String(v));
  }
  return out;
}
async function api(path, params, method = params ? 'POST' : 'GET') {
  const qs = method === 'GET' && params ? `?${form(params)}` : '';
  const res = await fetch(`https://api.stripe.com/v1/${path}${qs}`, {
    method,
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/x-www-form-urlencoded', 'Stripe-Version': VERSION },
    body: method === 'POST' && params ? form(params) : undefined,
  });
  const body = await res.json();
  if (!res.ok) throw new Error(`${path}: ${body.error?.message ?? res.status}`);
  return body;
}

const portalProducts = [];
for (const [plan, { name, prices: wanted }] of Object.entries(SELLS)) {
  const productId = `${PRODUCT}_${plan}`;
  let product;
  try {
    product = await api(`products/${productId}`);
  } catch {
    product = await api('products', { id: productId, name: `${LABEL} ${name}`, metadata: { product: PRODUCT, plan } });
    console.log(`created product ${product.id}`);
  }
  const prices = [];
  for (const [billing, amount, interval] of wanted) {
    const lookup = `${PRODUCT}_${plan}_${billing}`;
    const label = `${lookup} = $${amount}${interval ? `/${interval}` : ' once'}`;
    const found = (await api('prices', { 'lookup_keys[]': lookup, active: 'true' }, 'GET')).data[0];
    if (found && found.unit_amount === amount * 100 && (found.recurring?.interval ?? null) === interval) {
      prices.push(found.id);
      console.log(`ok      ${label}`);
      continue;
    }
    const price = await api('prices', {
      product: product.id,
      currency: 'usd',
      unit_amount: amount * 100,
      recurring: interval ? { interval } : undefined,
      lookup_key: lookup,
      transfer_lookup_key: 'true',
      tax_behavior: 'exclusive',
      nickname: `${LABEL} ${name}, ${billing}`,
      metadata: { product: PRODUCT, plan, billing },
    });
    if (found) await api(`prices/${found.id}`, { active: 'false' });
    prices.push(price.id);
    console.log(`created ${label}`);
  }
  // Only subscriptions can be changed in the portal.
  if (wanted.every(([, , interval]) => interval)) portalProducts.push({ product: product.id, prices });
}

const portal = {
  business_profile: { headline: `Manage your ${LABEL} subscription` },
  features: {
    invoice_history: { enabled: 'true' },
    payment_method_update: { enabled: 'true' },
    customer_update: { enabled: 'true', allowed_updates: ['email', 'address', 'tax_id'] },
    subscription_cancel: { enabled: 'true', mode: 'at_period_end' },
    subscription_update: { enabled: 'true', default_allowed_updates: ['price'], proration_behavior: 'create_prorations', products: portalProducts },
  },
  metadata: { product: PRODUCT },
};
const configs = (await api('billing_portal/configurations', { limit: 100 }, 'GET')).data.filter((c) => c.metadata?.product === PRODUCT);
if (configs[0]) await api(`billing_portal/configurations/${configs[0].id}`, { ...portal, default_return_url: undefined });
else await api('billing_portal/configurations', portal);
console.log('ok      customer portal');

if (site) {
  const url = `${site}/api/billing/webhook`;
  const hooks = (await api('webhook_endpoints', { limit: 100 }, 'GET')).data;
  const existing = hooks.find((h) => h.url === url);
  if (existing) {
    await api(`webhook_endpoints/${existing.id}`, { enabled_events: EVENTS });
    console.log(`ok      webhook ${url} (secret unchanged; find it in the dashboard)`);
  } else {
    const hook = await api('webhook_endpoints', { url, enabled_events: EVENTS, api_version: VERSION, description: `${LABEL} billing` });
    console.log(`created webhook ${url}`);
    console.log(`\nSTRIPE_WEBHOOK_SECRET=${hook.secret}\n`);
  }
} else {
  console.log('Pass your site URL to also create the webhook, e.g. node scripts/stripe-setup.mjs https://example.com');
}
