// One hard monthly limit for everything spent on AI models. Before a call, the most it can cost is set
// aside in the database. Without a key, the server secret or that database step, AI features stay off.
import { PRODUCT, rpc, secret } from './_saas.js';

/** US dollars for a million tokens, in and out. */
export const MODELS: Record<string, { in: number; out: number }> = {
  'claude-opus-5-6': { in: 4, out: 20 },
  'claude-sonnet-5-6': { in: 2, out: 10 },
  'claude-haiku-5-5': { in: 0.1, out: 0.5 },
};

export const centsFor = (model: string, tokensIn: number, tokensOut: number) => ((tokensIn * MODELS[model].in + tokensOut * MODELS[model].out) / 1_000_000) * 100;

/** The limit for a calendar month (UTC), in cents. $20 unless MODEL_MONTHLY_LIMIT_USD says otherwise. */
export function monthlyLimit(): number {
  const usd = Number(process.env.MODEL_MONTHLY_LIMIT_USD ?? 20);
  return Number.isFinite(usd) && usd >= 0 ? usd * 100 : 2000;
}

let hasStep = false;
/** AI features need a key, and the database step that keeps the limit. */
export async function modelsReady(): Promise<boolean> {
  if (!process.env.ANTHROPIC_API_KEY || (process.env.SAAS_SERVER_SECRET ?? '').length < 32) return false;
  hasStep ||= await rpc<number>('saas_gl_version', {}).then((n) => n >= 2, () => false);
  return hasStep;
}

const spend = (cents: number) => rpc<number>('saas_server_spend', { p_product: PRODUCT, p_secret: secret(), p_cents: cents, p_limit: monthlyLimit() });

/** Sets money aside. False when it would go over this month's limit. */
export const setAside = async (cents: number) => (await spend(cents)) >= 0;

/** Gives back what a call did not use. If that fails, the month only looks more expensive than it was. */
export const giveBack = (cents: number) => (cents > 0 ? spend(-cents).then(() => {}, (e) => console.error('budget', e)) : Promise.resolve());
