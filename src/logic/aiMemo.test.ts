import { describe, expect, it, vi } from 'vitest';
import { aiMemoToMarkdown, buildAiMemoInputs, checkGrounding, type AiMemo } from './aiMemo';
import { seedStudies } from '../data/seed';
import { recommend } from './recommendation';

const study = seedStudies(Date.parse('2026-09-21T09:00:00Z'))[0];
const inputs = buildAiMemoInputs(study, recommend(study, { currentPrice: 59 })!);

describe('AI memo inputs', () => {
  it('collects the figures the model is allowed to cite', () => {
    expect(inputs.figures.length).toBeGreaterThan(12);
    expect(inputs.figures.every((f) => isFinite(f.value) && f.display.length > 0 && f.basis.length > 0)).toBe(true);
    expect(inputs.figures.find((f) => f.key === 'range.low')).toBeTruthy();
    expect(inputs.findings.why.length).toBeGreaterThan(1);
  });

  it('sends no raw answers, and nothing from a simulated market', () => {
    const sent = JSON.stringify(inputs);
    expect(sent).not.toMatch(/submittedAt|segment"|responses|MRR|scenario/);
    expect(inputs.conventions.join(' ')).toMatch(/simulated answers/);
  });
});

describe('grounding check', () => {
  const figure = (key: string) => inputs.figures.find((f) => f.key === key)!;

  it('traces every number in our own findings', () => {
    const f = inputs.findings;
    const g = checkGrounding({ recommendation: f.summary, rationale: f.why, risks: f.risks, priceTestPlan: f.test }, inputs);
    expect(g.untraced).toEqual([]);
    expect(g.total).toBeGreaterThan(10);
  });

  it('flags a number that is not in the inputs', () => {
    const memo: AiMemo = {
      recommendation: `Buyers accept ${figure('range.low').display} to ${figure('range.high').display}.`,
      rationale: ['Churn improves by 31.7% and 412 accounts asked for it.'],
      risks: [],
      priceTestPlan: [],
    };
    const g = checkGrounding(memo, inputs);
    expect(g.untraced.map((h) => h.text)).toEqual(['31.7%', '412']);
    expect(g.traced).toBe(2);
  });

  it('accepts the figure as shown but not a different one', () => {
    const shown = figure('range.high').display;
    const wrong = `$${Math.round(figure('range.high').value * 1.4)}`;
    const g = checkGrounding({ recommendation: `${shown} vs ${wrong}`, rationale: [], risks: [], priceTestPlan: [] }, inputs);
    expect(g.hits.find((h) => h.text === shown)?.traced).toBe(true);
    expect(g.hits.find((h) => h.text === wrong)?.traced).toBe(false);
  });

  it('renders the structured fields as memo markdown', () => {
    const md = aiMemoToMarkdown(
      { recommendation: 'Ship it.', rationale: ['One', 'Two'], risks: ['A risk'], priceTestPlan: ['A step'] },
      inputs,
      new Date('2026-11-10T00:00:00Z'),
    );
    expect(md).toContain('## Recommendation');
    expect(md).toContain('1. One');
    expect(md).toContain('- A risk');
    expect(md).toContain('## How to test it');
  });
});

describe('memo API handler', () => {
  const load = async () => (await import('../../api/memo.js')).default as (req: unknown, res: unknown) => Promise<unknown>;
  const makeRes = () => {
    const res = {
      statusCode: 0,
      body: null as unknown,
      headers: {} as Record<string, string>,
      setHeader(k: string, v: string) {
        res.headers[k] = v;
      },
      status(code: number) {
        res.statusCode = code;
        return res;
      },
      json(payload: unknown) {
        res.body = payload;
        return res;
      },
    };
    return res;
  };
  const makeReq = (ip = '1.2.3.4') => ({
    method: 'POST',
    headers: { 'x-forwarded-for': ip },
    socket: { remoteAddress: ip },
    body: { inputs },
  });

  it('calls the model with a forced tool and returns the structured memo', async () => {
    process.env.ANTHROPIC_API_KEY = 'test-key';
    const memo = { recommendation: 'Ship it.', rationale: ['a'], risks: ['b'], priceTestPlan: ['c'] };
    const fetchMock = vi.fn(async (_url: string, init: { body: string }) => {
      void init;
      return {
        ok: true,
        json: async () => ({ model: 'claude-haiku-4-5-20251001', content: [{ type: 'tool_use', name: 'submit_memo', input: memo }], usage: {} }),
      };
    });
    vi.stubGlobal('fetch', fetchMock);

    const handler = await load();
    const res = makeRes();
    await handler(makeReq('9.9.9.1'), res);

    expect(res.statusCode).toBe(200);
    expect((res.body as { memo: unknown }).memo).toEqual(memo);
    const sent = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(sent.model).toBe('claude-haiku-4-5-20251001');
    expect(sent.max_tokens).toBeLessThanOrEqual(1500);
    expect(sent.tool_choice).toEqual({ type: 'tool', name: 'submit_memo' });
    expect(sent.tools[0].input_schema.required).toEqual(['recommendation', 'rationale', 'risks', 'priceTestPlan']);
    // raw survey responses never leave the browser
    expect(fetchMock.mock.calls[0][1].body).not.toContain('tooExpensive');
    vi.unstubAllGlobals();
  });

  it('rate limits an IP after 10 requests an hour', async () => {
    process.env.ANTHROPIC_API_KEY = 'test-key';
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: true,
        json: async () => ({ content: [{ type: 'tool_use', name: 'submit_memo', input: { recommendation: 'x', rationale: [], risks: [], priceTestPlan: [] } }] }),
      })),
    );
    const handler = await load();
    let last = makeRes();
    for (let i = 0; i < 11; i++) {
      last = makeRes();
      await handler(makeReq('8.8.8.8'), last);
    }
    expect(last.statusCode).toBe(429);
    expect(last.headers['Retry-After']).toBeTruthy();
    vi.unstubAllGlobals();
  });

  it('refuses when the key is missing or the payload is empty', async () => {
    const handler = await load();
    delete process.env.ANTHROPIC_API_KEY;
    const noKey = makeRes();
    await handler(makeReq('7.7.7.1'), noKey);
    expect(noKey.statusCode).toBe(503);

    process.env.ANTHROPIC_API_KEY = 'test-key';
    const bad = makeRes();
    await handler({ ...makeReq('7.7.7.2'), body: {} }, bad);
    expect(bad.statusCode).toBe(400);
  });
});
