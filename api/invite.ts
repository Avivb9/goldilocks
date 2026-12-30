// GET  /api/invite → { available }: whether invites can be emailed from here.
// POST /api/invite { member } → { sent }: emails one invite. The database keeps the limits.
import { letter } from './_invite.js';
import { caller, fail, json, origin, PRODUCT, rpc, secret } from './_saas.js';

let hasStep = false;
/** Off until the email service has a key and a sender, and the database knows shared projects. */
async function ready(): Promise<boolean> {
  if (!process.env.RESEND_API_KEY || !process.env.MAIL_FROM || (process.env.SAAS_SERVER_SECRET ?? '').length < 32) return false;
  hasStep ||= await rpc<number>('saas_gl_version', {}).then((n) => n >= 4, () => false);
  return hasStep;
}

export async function GET(): Promise<Response> {
  return json({ available: await ready() });
}

const COPY = 'Copy the link and send it yourself.';

export async function POST(req: Request): Promise<Response> {
  try {
    if (!(await ready())) return fail(`Goldilocks can’t send emails yet. ${COPY}`, 503);
    const user = await caller(req);
    if (!user) return fail('Your sign-in ran out. Sign in again, then send the invite.', 401);
    const { member } = (await req.json().catch(() => ({}))) as { member?: unknown };
    if (!Number.isSafeInteger(member)) return fail('That invite was not found.');
    const found = await rpc<{ wait: true } | { email: string; token: string; project: string | null; from: string | null } | null>('saas_server_invite', { p_product: PRODUCT, p_secret: secret(), p_user: user.id, p_member: member });
    if (!found) return fail('That invite was taken back or used already.', 404);
    if ('wait' in found) return fail(`This invite was emailed a moment ago, or too many went out today. ${COPY}`, 429);
    const mail = letter({ project: found.project, from: found.from, url: `${origin(req)}/join/${found.token}` });
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: process.env.MAIL_FROM, to: [found.email], ...mail }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) {
      console.error('invite email', res.status, (await res.text()).slice(0, 200));
      return fail(`The email was not sent. ${COPY}`, 502);
    }
    return json({ sent: true });
  } catch (e) {
    console.error('invite', e instanceof Error ? e.message : e);
    return fail(`The email was not sent. ${COPY}`, 502);
  }
}
