// GET  /api/plans → { available }: whether the pricing page reader is on.
// POST /api/plans { url } → the plans written on that page, for the person to check.
import Anthropic from '@anthropic-ai/sdk';
import { centsFor, giveBack, MODELS, modelsReady, setAside } from './_budget.js';
import { PageError, pageText, pricePart, readPage } from './_page.js';
import { FORMAT, onThePage, SYSTEM } from './_plans.js';
import { caller, fail, getAccount, json, useUnits } from './_saas.js';

/** Pages one person can have read in a month. */
const READS = 10;
/** Together these two decide the most one read can cost. */
const MAX_CHARS = 40_000;
const MAX_TOKENS = 4000;

const chosen = process.env.PLAN_READER_MODEL ?? '';
const MODEL = MODELS[chosen] ? chosen : 'claude-opus-5-6';
/** Text can take up to one token for every two characters. Doubled, because a declined request may run again on another model. */
const MOST = Math.ceil(centsFor(MODEL, MAX_CHARS / 2 + 2000, MAX_TOKENS) * 2);

export async function GET(): Promise<Response> {
  return json({ available: await modelsReady() });
}

export async function POST(req: Request): Promise<Response> {
  try {
    if (!(await modelsReady())) return fail('Reading a pricing page is not available right now. Type your plans in instead.', 503);
    const user = await caller(req);
    if (!user) return fail('Sign in to have your pricing page read.', 401);
    if (!(await getAccount(user.id))) return fail('Finish setting up your account first.', 403);
    const body = (await req.json().catch(() => ({}))) as { url?: unknown };
    const typed = typeof body.url === 'string' ? body.url.slice(0, 2000) : '';
    if (!typed.trim()) return fail('Enter the address of your pricing page.');

    const page = await readPage(typed);
    const all = pageText(page.html);
    // Pages that build themselves in the browser arrive almost empty.
    if (all.length < 200 || !/\d/.test(all)) return fail('That page only shows its prices after it loads in a browser, so it can’t be read from here. Type your plans in instead.', 422);
    const { text, cut } = pricePart(all, MAX_CHARS);

    if (!(await setAside(MOST))) return fail('Reading pages has reached its limit for this month. Type your plans in instead.', 429);
    if ((await useUnits(user.id, 1, READS)) === null) {
      await giveBack(MOST);
      return fail(`You have had ${READS} pages read this month, which is the most. Type your plans in instead.`, 429);
    }

    // No automatic retries: each one could cost money that was not set aside.
    const client = new Anthropic({ maxRetries: 0, timeout: 50_000 });
    let answer;
    try {
      answer = await client.beta.messages.parse({
        model: MODEL,
        max_tokens: MAX_TOKENS,
        system: SYSTEM,
        output_config: { effort: 'low', format: FORMAT },
        ...(MODEL.includes('haiku') ? {} : { betas: ['server-side-fallback-2026-07-01' as const], fallbacks: 'default' as const }),
        messages: [{ role: 'user', content: `<page address="${encodeURI(page.url)}">\n${text}\n</page>\n\nCopy the plans from this page.` }],
      });
    } catch (e) {
      // An error answer costs nothing. After a lost connection nobody knows, so that money stays counted.
      if (e instanceof Anthropic.APIError && e.status) await giveBack(MOST);
      throw e;
    }
    // When a second model stepped in, the simple sum below would miss one of them.
    if (answer.model === MODEL) await giveBack(MOST - centsFor(MODEL, answer.usage.input_tokens, answer.usage.output_tokens));
    if (answer.stop_reason !== 'end_turn' || !answer.parsed_output) {
      console.error('plans', answer.stop_reason);
      return fail('The plans on that page could not be made out. Type them in instead.', 422);
    }

    const found = onThePage(all, answer.parsed_output);
    if (!found.plans.length) return fail('No plans were found on that page. Check that it is your pricing page, or type your plans in.', 422);
    return json({ ...found, site: new URL(page.url).hostname.replace(/^www\./, ''), cut });
  } catch (e) {
    if (e instanceof PageError) return fail(e.message, 422);
    console.error('plans', e instanceof Error ? e.message : e);
    return fail('The page could not be read just now. Try again in a minute, or type your plans in.', 502);
  }
}
