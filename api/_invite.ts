// The email with an invite link. Names in it were typed by people, so nothing in them may become a link.
const PLAIN = 60;

/** A name that is safe to put in an email, or the words to use instead. */
export function safeName(name: string | null | undefined, instead: string): string {
  const s = (name ?? '')
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f\u200b-\u200f\u2028-\u202e<>]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  // Mail apps turn anything like an address into a link, and a stranger could point it anywhere.
  if (!s || /:\/\/|www\.|[\p{L}\p{N}-]\.[\p{L}]{2,}/iu.test(s)) return instead;
  return s.length > PLAIN ? `${s.slice(0, PLAIN - 1).trim()}…` : s;
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function letter({ project, from, url }: { project: string | null; from: string | null; url: string }): { subject: string; text: string; html: string } {
  const who = safeName(from, 'Someone');
  const what = safeName(project, 'a pricing project');
  const named = what === 'a pricing project' ? what : `“${what}”`;
  const first = `${who} invited you to work on ${named} in Goldilocks.`;
  const about = 'Goldilocks finds the price buyers accept, from a short survey. With a free account you can change the survey, the plans and the recommendation together.';
  const last = `The link works for one person, for 14 days. If you did not expect this, ignore the email and nothing happens.`;
  const p = (s: string, small = false) => `<p style="margin:0 0 16px;font-size:${small ? 14 : 16}px;line-height:1.5;color:${small ? '#50635a' : '#10231c'}">${esc(s)}</p>`;
  return {
    subject: `${who} invited you to work on ${named}`,
    text: `${first}\n\n${about}\n\nOpen the project:\n${url}\n\n${last}\n`,
    html: `<!doctype html><html lang="en"><body style="margin:0;padding:32px 20px;background:#f5f8f6;font-family:-apple-system,'Segoe UI',Helvetica,Arial,sans-serif"><div style="max-width:480px;margin:0 auto;padding:28px;background:#ffffff;border:1px solid #d5ded9;border-radius:10px">${p(first)}${p(about)}<p style="margin:0 0 20px"><a href="${esc(url)}" style="display:inline-block;padding:12px 20px;background:#14532d;color:#ffffff;text-decoration:none;border-radius:10px;font-size:16px;font-weight:600">Open the project</a></p>${p(last, true)}</div></body></html>`,
  };
}
