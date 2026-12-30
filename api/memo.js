// Writes a pricing recommendation memo from the numbers Goldilocks has already
// computed. The model never sees raw survey rows and never does arithmetic of its
// own: it is given a list of figures and asked to cite them, and the client then
// checks every number in the answer against that same list.

const MODEL = 'claude-haiku-4-5-20251001';
const MAX_TOKENS = 1500;
const RATE_LIMIT = 10; // requests per IP per hour
const WINDOW_MS = 60 * 60 * 1000;

// Per-instance only; a serverless deployment may run several. Enough to keep a
// public endpoint from being hammered, not a substitute for a real rate limiter.
const hits = new Map();

function rateLimit(ip) {
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < WINDOW_MS);
  if (recent.length >= RATE_LIMIT) {
    hits.set(ip, recent);
    return { ok: false, retryAfter: Math.ceil((WINDOW_MS - (now - recent[0])) / 1000) };
  }
  recent.push(now);
  hits.set(ip, recent);
  if (hits.size > 5000) hits.clear();
  return { ok: true, remaining: RATE_LIMIT - recent.length };
}

const MEMO_TOOL = {
  name: 'submit_memo',
  description: 'Return the pricing recommendation memo as structured fields.',
  input_schema: {
    type: 'object',
    properties: {
      recommendation: {
        type: 'string',
        description:
          'Two or three sentences: the price, the range buyers accept, and the main reason. Cite figures from the list.',
      },
      rationale: {
        type: 'array',
        minItems: 3,
        maxItems: 5,
        items: { type: 'string' },
        description: 'Each point must cite at least one specific figure from the list, written the way the list displays it.',
      },
      risks: {
        type: 'array',
        minItems: 2,
        maxItems: 4,
        items: { type: 'string' },
        description: 'Each risk names what could go wrong and one mitigation. Cite a figure where one applies.',
      },
      priceTestPlan: {
        type: 'array',
        minItems: 3,
        maxItems: 5,
        items: { type: 'string' },
        description: 'The steps of the price test, in order, ending with the rule for keeping or dropping the price. Use the test figures provided.',
      },
    },
    required: ['recommendation', 'rationale', 'risks', 'priceTestPlan'],
  },
};

const SYSTEM = `You are a pricing analyst writing an internal recommendation memo for a B2B SaaS product marketing team.

Rules:
- Every number you write MUST come from the "figures" list in the user message. Write each one exactly as its "display" field shows it (for example "$75", "81%", "15.7%").
- Do not calculate, estimate, combine or round figures into new numbers. If a number is not in the list, describe it in words instead.
- The figures come from a survey. Each has a "basis": measured in the answers, estimated from them, entered by the person, or assumed. Say which one where it matters. People have not paid these prices yet, so the price test decides.
- Do not promise or predict revenue. Nothing in the input supports it.
- Keep the conclusions in "findings". You may reorder and reword them, not change them.
- Be specific and plain. No preamble, no marketing language, no bullet padding. Write for a product leader who will decide this week.
- Call the submit_memo tool exactly once.`;

// ── One hard monthly limit for all model calls, kept in the database (database/2-model-budget.sql). ──
// Two cents is more than one memo can cost: the input is capped below and the output by MAX_TOKENS.
const MEMO_CENTS = 2;
const MAX_INPUT = 24_000;

const database = (fn, args) =>
  fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` },
    body: JSON.stringify(args),
  }).then((r) => (r.ok ? r.json() : null));

/** Without the server secret there is no limit to check, which is only fine on a developer's own computer. */
const isLocal = () => !process.env.SAAS_SERVER_SECRET && !process.env.VERCEL;

async function writerReady() {
  if (!process.env.ANTHROPIC_API_KEY) return false;
  if (isLocal()) return true;
  return !!process.env.SAAS_SERVER_SECRET && (await database('saas_gl_version', {}).catch(() => 0)) >= 2;
}

async function withinBudget() {
  if (isLocal()) return true;
  const usd = Number(process.env.MODEL_MONTHLY_LIMIT_USD ?? 20);
  const limit = Number.isFinite(usd) && usd >= 0 ? usd * 100 : 2000;
  const total = await database('saas_server_spend', { p_product: 'goldilocks', p_secret: process.env.SAAS_SERVER_SECRET, p_cents: MEMO_CENTS, p_limit: limit }).catch(() => null);
  return typeof total === 'number' && total >= 0;
}

// ── Plan check: rewriting comes with Team and its trial, and with Starter for anyone who still has it. ──
// Only enforced once accounts are configured (SAAS_SERVER_SECRET set), so local
// development and the test suite run without a database.
const SUPABASE_URL = process.env.SUPABASE_URL || 'https://luytidaiucfrofhprwkn.supabase.co';
const SUPABASE_KEY = process.env.SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_ieK4veyMvmxM9uflwSquxQ_AMsMqGPg';

async function planCheck(req) {
  const secret = process.env.SAAS_SERVER_SECRET;
  if (!secret) return null;
  const token = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  if (!token) return { status: 401, error: 'Sign in to write memos with AI.' };
  const u = await fetch(`${SUPABASE_URL}/auth/v1/user`, { headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${token}` } });
  const user = u.ok ? await u.json() : null;
  if (!user?.id) return { status: 401, error: 'Your session expired. Sign in again.' };
  const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/saas_server_account`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` },
    body: JSON.stringify({ p_product: 'goldilocks', p_secret: secret, p_user: user.id }),
  });
  const account = r.ok ? await r.json() : null;
  if (!account) return { status: 403, error: 'Finish setting up your account first.' };
  if (!['starter', 'team'].includes(account.effective)) {
    return { status: 402, error: account.trialExpired ? 'Your Team trial has ended, and rewriting with AI comes with that plan. Your text has not changed.' : 'Rewriting with AI comes with the Team plan. Your text has not changed.' };
  }
  return null;
}

export default async function handler(req, res) {
  // Lets the app show the AI option only where it works.
  if (req.method === 'GET') return res.status(200).json({ available: await writerReady() });
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Use POST.' });
  }
  if (!(await writerReady())) {
    return res.status(503).json({ error: 'Writing with AI is not available right now. Your text has not changed.' });
  }

  const denied = await planCheck(req).catch(() => ({ status: 503, error: 'Could not check your plan. Try again in a minute.' }));
  if (denied) return res.status(denied.status).json({ error: denied.error });

  const ip = (req.headers['x-forwarded-for'] || '').split(',')[0].trim() || req.socket?.remoteAddress || 'unknown';
  const limit = rateLimit(ip);
  if (!limit.ok) {
    res.setHeader('Retry-After', String(limit.retryAfter));
    return res.status(429).json({ error: `That's ${RATE_LIMIT} memos this hour. Try again in ${Math.ceil(limit.retryAfter / 60)} minutes.` });
  }

  const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
  const inputs = body.inputs;
  if (!inputs || !Array.isArray(inputs.figures) || inputs.figures.length === 0) {
    return res.status(400).json({ error: 'There is nothing to write from yet. Open a recommendation first.' });
  }
  if (JSON.stringify(inputs).length > MAX_INPUT) return res.status(413).json({ error: 'This recommendation is too long to rewrite with AI. Edit the text by hand.' });
  if (!(await withinBudget())) return res.status(429).json({ error: 'Writing with AI has reached its limit for this month. Edit the text by hand.' });

  try {
    const upstream = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': process.env.ANTHROPIC_API_KEY,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: MAX_TOKENS,
        system: SYSTEM,
        tools: [MEMO_TOOL],
        tool_choice: { type: 'tool', name: 'submit_memo' },
        messages: [
          {
            role: 'user',
            content: `Write the memo from these inputs.\n\n${JSON.stringify(
              {
                project: inputs.project,
                title: inputs.title,
                findings: inputs.findings,
                conventions: inputs.conventions,
                figures: inputs.figures.map((f) => ({ label: f.label, display: f.display, basis: f.basis })),
              },
              null,
              1,
            )}`,
          },
        ],
      }),
    });

    if (!upstream.ok) {
      const detail = await upstream.text();
      console.error('anthropic error', upstream.status, detail.slice(0, 500));
      const message =
        upstream.status === 429 ? 'The memo writer is busy right now. Try again in a moment.' : 'The memo writer could not be reached.';
      return res.status(502).json({ error: message });
    }

    const data = await upstream.json();
    const tool = (data.content ?? []).find((c) => c.type === 'tool_use' && c.name === 'submit_memo');
    if (!tool) return res.status(502).json({ error: 'The memo writer returned an unexpected response.' });

    return res.status(200).json({
      memo: tool.input,
      model: data.model,
      usage: data.usage,
      remaining: limit.remaining,
    });
  } catch (err) {
    console.error('memo handler failed', err);
    return res.status(502).json({ error: 'The memo writer could not be reached.' });
  }
}
