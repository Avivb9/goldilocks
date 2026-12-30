// Whether anything can be bought here right now.
import { PRODUCT, PROJECT_PRICE, lookupKey, rpc, secret, stripe } from '../_saas.js';

let last: { since: string | null; at: number } | null = null;

/**
 * Payments are open once Stripe has a key, both prices and a way to report back, and the database can record a
 * paid project (step 5). Then this is the moment they first opened: older projects stay as they were. If anything
 * is missing or can't be reached it is null, and the app locks nothing.
 */
export async function openSince(): Promise<string | null> {
  const { STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET, SAAS_SERVER_SECRET } = process.env;
  if (!STRIPE_SECRET_KEY || !STRIPE_WEBHOOK_SECRET || (SAAS_SERVER_SECRET ?? '').length < 32) return null;
  if (last && Date.now() - last.at < (last.since ? 600_000 : 30_000)) return last.since;
  const wanted = [PROJECT_PRICE, lookupKey('team', 'monthly'), lookupKey('team', 'annual')];
  const since = await Promise.all([
    rpc<number>('saas_gl_version', {}).then((n) => n >= 5),
    stripe<{ data: unknown[] }>('prices', { lookup_keys: wanted, active: 'true', limit: 10 }, 'GET').then((p) => p.data.length === wanted.length),
  ]).then(
    // Trying it out with a test key must not decide which real projects count as older.
    (all) => (all.every(Boolean) ? rpc<string>('saas_server_open', { p_product: PRODUCT, p_secret: secret(), p_mode: /^(sk|rk)_live_/.test(STRIPE_SECRET_KEY) ? 'live' : 'test' }) : null),
  ).catch((e: unknown) => {
    console.error('payments', e instanceof Error ? e.message : e);
    return null;
  });
  last = { since, at: Date.now() };
  return since;
}
