import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { centsFor } from './_budget';
import { isPublicAddress, pageText, pricePart, readPage, webAddress } from './_page';
import { onThePage } from './_plans';

const parse = vi.hoisted(() => vi.fn());
vi.mock('@anthropic-ai/sdk', () => {
  class APIError extends Error {
    constructor(public status?: number) {
      super('api');
    }
  }
  return { default: Object.assign(class { beta = { messages: { parse } } }, { APIError }) };
});

const web = vi.hoisted(() => ({ html: '', ips: ['8.8.8.8'] }));
vi.mock('node:dns', () => ({ lookup: (_host: string, _o: object, done: (e: null, list: object[]) => void) => done(null, web.ips.map((address) => ({ address, family: 4 }))) }));
vi.mock('node:https', async () => {
  const { EventEmitter } = await import('node:events');
  type Lookup = (host: string, o: object, done: (e: Error | null) => void) => void;
  const request = (url: URL, o: { lookup: Lookup }, done: (r: unknown) => void) => {
    const req = new EventEmitter();
    const answer = (e: Error | null) => {
      if (e) return req.emit('error', e);
      const res = Object.assign(new EventEmitter(), { statusCode: 200, headers: { 'content-type': 'text/html' }, destroy: () => {} });
      done(res);
      res.emit('data', Buffer.from(web.html));
      return res.emit('end');
    };
    return Object.assign(req, { end: () => queueMicrotask(() => o.lookup(url.hostname, { all: true }, answer)) });
  };
  return { default: { request }, request };
});

describe('which addresses may be opened', () => {
  it('knows public addresses from private ones', () => {
    for (const ip of ['8.8.8.8', '76.76.21.21', '2606:4700::1111']) expect(isPublicAddress(ip), ip).toBe(true);
    for (const ip of ['127.0.0.1', '10.1.2.3', '172.20.0.1', '192.168.1.1', '169.254.169.254', '100.64.0.1', '0.0.0.0', '255.255.255.255', '224.0.0.1', '::1', '::', 'fe80::1', 'fd00:ec2::254', '::ffff:127.0.0.1', '::ffff:8.8.8.8', '64:ff9b::a00:1', '2002:7f00:1::', '2001:db8::1', 'nonsense'])
      expect(isPublicAddress(ip), ip).toBe(false);
  });

  it('takes what people type', () => {
    expect(webAddress(' example.com/pricing#plans ').href).toBe('https://example.com/pricing');
    expect(webAddress('http://example.com').href).toBe('http://example.com/');
    expect(webAddress('example.com:443/a').href).toBe('https://example.com/a');
    expect(webAddress('/b', new URL('https://example.com/a')).href).toBe('https://example.com/b');
  });

  it('refuses everything else', () => {
    for (const a of ['', 'two words', 'ftp://example.com', 'file:///etc/passwd', 'javascript:alert(1)', 'localhost', 'http://localhost:3000', '127.0.0.1', '2130706433', '0x7f.1', '[::1]', 'http://[::ffff:127.0.0.1]/', 'https://user:pass@example.com', 'example.com:8080', 'db.internal', 'printer.local', 'printer.local.'])
      expect(() => webAddress(a), a).toThrow();
    expect(() => webAddress('http://169.254.169.254/latest', new URL('https://example.com'))).toThrow(/public internet/);
  });

  it('refuses a name that leads to a private network, even when only one of its addresses does', async () => {
    web.html = '<p>secret</p>';
    web.ips = ['127.0.0.1'];
    await expect(readPage('sneaky.com')).rejects.toThrow(/public internet/);
    web.ips = ['8.8.8.8', '10.0.0.1'];
    await expect(readPage('sneaky.com')).rejects.toThrow(/public internet/);
    web.ips = ['8.8.8.8'];
    expect((await readPage('fine.com')).html).toBe('<p>secret</p>');
  });
});

const html = `<html><head><title>Pricing</title><style>.a{width:999px}</style></head><body><script>var price = 12345</script>
<h2>Starter</h2><p>$39<span>/month</span></p><ul><li>5 users</li><li>API&nbsp;access</li></ul>
<h2>Pro</h2><p>$1,200 a year</p><!-- $77 --><p>Everything in Starter</p><h2>Free</h2><p>Free forever &amp; ever</p></body></html>`;

describe('the text of a page', () => {
  it('keeps what a visitor reads', () => {
    expect(pageText(html)).toBe('Starter\n$39 /month\n- 5 users\n- API access\nPro\n$1,200 a year\nEverything in Starter\nFree\nFree forever & ever');
  });

  it('keeps the part of a long page with the prices', () => {
    const long = `${'word '.repeat(4000)}Pro $49${' word'.repeat(4000)}`;
    const part = pricePart(long, 10_000);
    expect(part.cut).toBe(true);
    expect(part.text).toHaveLength(10_000);
    expect(part.text).toContain('Pro $49');
    expect(pricePart('Pro $49', 100)).toEqual({ text: 'Pro $49', cut: false });
  });
});

const plan = (p: object) => ({ name: 'Pro', monthly: '', monthlyWhenYearly: '', yearly: '', users: '', includes: '', features: [], ...p });

describe('checking the model against the page', () => {
  const text = pageText(html);
  it('drops prices, limits and plans that are not on the page', () => {
    const r = onThePage(text, { currency: 'usd', perUser: false, plans: [plan({ name: 'Starter', monthly: '$39', yearly: '$468', users: '5' }), plan({ yearly: '$1,200', monthly: '$100' }), plan({ name: 'Free', monthly: '$0' }), plan({ name: 'Enterprise', monthly: '$39' })] });
    expect(r.currency).toBe('USD');
    expect(r.plans.map((p) => [p.name, p.monthly, p.yearly, p.users])).toEqual([['Starter', '$39', '', '5'], ['Pro', '', '$1,200', ''], ['Free', '$0', '', '']]);
  });
  it('does not take part of a number for a price', () => {
    expect(onThePage('Pro $1200', { currency: 'USD', perUser: false, plans: [plan({ monthly: '$120' })] }).plans[0].monthly).toBe('');
  });
});

describe('the reader', () => {
  const calls: { fn: string; args: Record<string, number> }[] = [];
  let version: number;
  let total: number;
  let units: number;
  const send = async (url: string, token = 'person') => {
    const { POST } = await import('./plans');
    const r = await POST(new Request('https://app.test/api/plans', { method: 'POST', headers: token ? { authorization: `Bearer ${token}` } : {}, body: JSON.stringify({ url }) }));
    return { status: r.status, body: (await r.json()) as Record<string, never> };
  };
  const spent = () => calls.filter((c) => c.fn === 'saas_server_spend').map((c) => c.args.p_cents);
  const good = { model: 'claude-opus-5-6', stop_reason: 'end_turn', usage: { input_tokens: 3000, output_tokens: 500 }, parsed_output: { currency: 'USD', perUser: false, plans: [plan({ name: 'Starter', monthly: '$39', features: ['API access'] })] } };

  beforeEach(() => {
    vi.resetModules();
    calls.length = 0;
    version = 2;
    total = 0;
    units = 0;
    web.ips = ['8.8.8.8'];
    web.html = html.replace('</body>', `<p>${'More about what is included in each plan. '.repeat(6)}</p></body>`);
    parse.mockReset().mockResolvedValue(good);
    vi.stubEnv('ANTHROPIC_API_KEY', 'test');
    vi.stubEnv('SAAS_SERVER_SECRET', 's'.repeat(40));
    vi.stubGlobal('fetch', async (url: string, init: { body: string; headers: Record<string, string> }) => {
      if (url.includes('/auth/v1/user')) return Response.json({ id: 'u1', email: 'a@b.c' });
      const fn = url.split('/rpc/')[1];
      const args = JSON.parse(init.body);
      calls.push({ fn, args });
      if (fn === 'saas_gl_version') return Response.json(version);
      if (fn === 'saas_server_account') return Response.json({ plan: 'free', effective: 'free' });
      if (fn === 'saas_server_use') return Response.json(units + args.p_units > args.p_limit ? -1 : (units += args.p_units));
      if (fn === 'saas_server_spend') return Response.json(args.p_cents > 0 && total + args.p_cents > args.p_limit ? -1 : (total += args.p_cents));
      return Response.json({ message: 'unknown' }, { status: 404 });
    });
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it('returns the plans, and only the real cost stays counted', async () => {
    const r = await send('example.com/pricing');
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ site: 'example.com', cut: false, currency: 'USD', plans: [{ name: 'Starter', monthly: '$39' }] });
    expect(total).toBeCloseTo(centsFor('claude-opus-5-6', 3000, 500), 6);
    const sent = parse.mock.calls[0][0];
    expect(sent.max_tokens).toBeLessThanOrEqual(4000);
    expect(sent.messages[0].content).toContain('Everything in Starter');
    expect(sent.messages[0].content).not.toContain('12345');
  });

  it('is off without a key, the secret or the database step', async () => {
    version = 1;
    expect((await send('example.com')).status).toBe(503);
    vi.stubEnv('ANTHROPIC_API_KEY', '');
    const { GET } = await import('./plans');
    expect(await (await GET()).json()).toEqual({ available: false });
    expect(parse).not.toHaveBeenCalled();
  });

  it('needs an account', async () => {
    expect((await send('example.com', '')).status).toBe(401);
    expect(parse).not.toHaveBeenCalled();
  });

  it('stops at the monthly limit before the model is called', async () => {
    vi.stubEnv('MODEL_MONTHLY_LIMIT_USD', '0.10');
    const r = await send('example.com');
    expect(r.status).toBe(429);
    expect(parse).not.toHaveBeenCalled();
    expect(total).toBe(0);
  });

  it('stops one person after ten pages and gives the money back', async () => {
    units = 10;
    expect((await send('example.com')).status).toBe(429);
    expect(parse).not.toHaveBeenCalled();
    expect(total).toBe(0);
  });

  it('costs nothing when the page can’t be used', async () => {
    web.html = '<html><body><div id="root"></div><script>render()</script></body></html>';
    const r = await send('example.com');
    expect(r.status).toBe(422);
    expect(r.body.error).toMatch(/Type your plans in/);
    expect((await send('localhost')).status).toBe(422);
    expect(spent()).toEqual([]);
  });

  it('gives money back after an error answer, and keeps it counted when the connection was lost', async () => {
    const { default: Anthropic } = (await import('@anthropic-ai/sdk')) as unknown as { default: { APIError: new (s?: number) => Error } };
    parse.mockRejectedValueOnce(new Anthropic.APIError(529));
    expect((await send('example.com')).status).toBe(502);
    expect(total).toBe(0);
    parse.mockRejectedValueOnce(new Anthropic.APIError());
    expect((await send('example.com')).status).toBe(502);
    expect(total).toBeGreaterThan(20);
  });

  it('does not use an answer that was cut off or refused', async () => {
    for (const stop_reason of ['refusal', 'max_tokens', 'schema_enforcement_failed']) {
      parse.mockResolvedValueOnce({ ...good, stop_reason });
      expect((await send('example.com')).status, stop_reason).toBe(422);
    }
  });
});
