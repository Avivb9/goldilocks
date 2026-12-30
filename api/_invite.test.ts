import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { letter, safeName } from './_invite';

describe('names in an email', () => {
  it('keeps ordinary names', () => {
    for (const n of ['Harbor Pro', 'Ana', 'Jean-Luc O’Neil', 'Q3 2026: Pro + Team', 'Plan v1.2', 'Zoë & Co.']) expect(safeName(n, 'x')).toBe(n);
    expect(safeName('  two\n lines ', 'x')).toBe('two lines');
    expect(safeName('a'.repeat(80), 'x')).toHaveLength(60);
  });

  it('replaces anything a mail app would turn into a link', () => {
    for (const n of ['http://bad.example', 'Win at bad.example/now', 'www.bad', 'ana@example.com', 'пример.рф', 'https://1.2.3.4', '', null, ' \u200b ']) expect(safeName(n, 'Someone'), String(n)).toBe('Someone');
  });

  it('writes text and page with one link, and no markup from names', () => {
    const m = letter({ project: '<b>Harbor</b> & "Co"', from: 'Ana', url: 'https://example.com/join/abc' });
    expect(m.subject).toBe('Ana invited you to work on “b Harbor /b & "Co"”');
    expect(m.html).toContain('&amp; &quot;Co&quot;');
    expect(m.html.match(/href=/g)).toHaveLength(1);
    expect(m.text).toContain('https://example.com/join/abc');
    expect(letter({ project: null, from: null, url: 'u' }).subject).toBe('Someone invited you to work on a pricing project');
  });
});

describe('sending an invite', () => {
  const web = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>();
  const answers: Record<string, unknown> = {};
  let mailStatus = 200;
  const post = async (body: unknown, signedIn = true) => {
    const { POST } = await import('./invite');
    const r = await POST(new Request('https://goldi.example/api/invite', { method: 'POST', body: JSON.stringify(body), headers: signedIn ? { authorization: 'Bearer t' } : {} }));
    return { status: r.status, ...((await r.json()) as { sent?: boolean; error?: string }) };
  };
  const mails = () => web.mock.calls.filter(([u]) => u.includes('resend'));

  beforeEach(() => {
    vi.resetModules();
    vi.stubEnv('RESEND_API_KEY', 'key');
    vi.stubEnv('MAIL_FROM', 'Goldilocks <hi@example.com>');
    vi.stubEnv('SAAS_SERVER_SECRET', 's'.repeat(40));
    vi.stubEnv('PUBLIC_URL', 'https://goldi.example');
    Object.assign(answers, { saas_gl_version: 4, saas_server_invite: { email: 'ben@example.com', token: 'abc', project: 'Harbor', from: 'Ana' } });
    mailStatus = 200;
    web.mockReset().mockImplementation(async (url) => {
      if (url.includes('resend')) return new Response('{}', { status: mailStatus });
      if (url.includes('/auth/v1/user')) return Response.json({ id: 'u1', email: 'ana@example.com' });
      return Response.json(answers[url.split('/').pop()!] ?? null);
    });
    vi.stubGlobal('fetch', web);
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('emails the address the database gives, never one from the request', async () => {
    expect(await post({ member: 7, email: 'other@example.com' })).toEqual({ status: 200, sent: true });
    const sent = JSON.parse(String(mails()[0][1]?.body)) as { to: string[]; text: string };
    expect(sent.to).toEqual(['ben@example.com']);
    expect(sent.text).toContain('https://goldi.example/join/abc');
  });

  it('is off without a key or the database step, and says what to do instead', async () => {
    vi.stubEnv('RESEND_API_KEY', '');
    expect(await post({ member: 7 })).toMatchObject({ status: 503, error: expect.stringContaining('Copy the link') });
    vi.stubEnv('RESEND_API_KEY', 'key');
    answers.saas_gl_version = 3;
    expect((await post({ member: 7 })).status).toBe(503);
    const { GET } = await import('./invite');
    expect(await (await GET()).json()).toEqual({ available: false });
    expect(mails()).toHaveLength(0);
  });

  it('sends nothing to strangers, for bad input, or past the limits', async () => {
    expect((await post({ member: 7 }, false)).status).toBe(401);
    expect((await post({ member: 'x' })).status).toBe(400);
    answers.saas_server_invite = { wait: true };
    expect(await post({ member: 7 })).toMatchObject({ status: 429, error: expect.stringContaining('Copy the link') });
    answers.saas_server_invite = null;
    expect((await post({ member: 7 })).status).toBe(404);
    expect(mails()).toHaveLength(0);
  });

  it('says so when the email service refuses', async () => {
    mailStatus = 422;
    expect(await post({ member: 7 })).toMatchObject({ status: 502, error: 'The email was not sent. Copy the link and send it yourself.' });
  });
});
