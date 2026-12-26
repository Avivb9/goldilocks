// Reads one public web page the way a careful visitor would: plain web addresses only,
// never a private network, with limits on time and size.
import { lookup as dnsLookup, type LookupAddress } from 'node:dns';
import * as http from 'node:http';
import * as https from 'node:https';
import { BlockList, isIP } from 'node:net';
import { brotliDecompressSync, gunzipSync, inflateSync } from 'node:zlib';

/** A message the person can act on. Anything else that goes wrong is logged and shown as a general error. */
export class PageError extends Error {}

const blocked = new BlockList();
for (const [net, bits] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24],
  ['192.88.99.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4],
] as const) blocked.addSubnet(net, bits, 'ipv4');
const openV6 = new BlockList();
openV6.addSubnet('2000::', 3, 'ipv6');
// Inside the public range, but they can point back at private IPv4 addresses or at nothing.
for (const [net, bits] of [['2001::', 23], ['2001:db8::', 32], ['2002::', 16]] as const) blocked.addSubnet(net, bits, 'ipv6');

/** True for an address anyone on the internet can reach. */
export function isPublicAddress(ip: string): boolean {
  const kind = isIP(ip);
  if (kind === 4) return !blocked.check(ip, 'ipv4');
  return kind === 6 && openV6.check(ip, 'ipv6') && !blocked.check(ip, 'ipv6');
}

/** Turns what someone typed into an address that is safe to open. */
export function webAddress(typed: string, base?: URL): URL {
  let url: URL;
  try {
    const t = typed.trim();
    url = base ? new URL(t, base) : new URL(/^[a-z][a-z0-9+.-]*:/i.test(t) && !/^[^/]+:\d/.test(t) ? t : `https://${t}`);
  } catch {
    throw new PageError('That is not a web address. It should look like example.com/pricing.');
  }
  const host = url.hostname;
  if (!/^https?:$/.test(url.protocol) || url.username || url.password || (url.port && url.port !== '80' && url.port !== '443')) throw new PageError('Use a normal web address, like example.com/pricing.');
  if (isIP(host.replace(/^\[|\]$/g, '')) || !host.includes('.') || /\.(local|localhost|internal|lan|home|corp|test|invalid|example|onion|arpa)\.?$/i.test(host)) throw new PageError('That address is not on the public internet.');
  url.hash = '';
  return url;
}

/** Refuses names that lead to a private network. It runs for the very connection being made, so the answer can't change in between. */
function publicLookup(host: string, options: { all?: boolean }, done: (err: Error | null, address: string | LookupAddress[], family?: number) => void) {
  dnsLookup(host, { all: true }, (err, list) => {
    if (err) return done(err, '');
    if (!list.length || !list.every((a) => isPublicAddress(a.address))) return done(new PageError('That address is not on the public internet.'), '');
    return options.all ? done(null, list) : done(null, list[0].address, list[0].family);
  });
}

const MAX_BYTES = 4_000_000;
const TIME_MS = 10_000;

function get(url: URL, signal: AbortSignal): Promise<{ status: number; type: string; location?: string; body: string }> {
  return new Promise((resolve, reject) => {
    const req = (url.protocol === 'https:' ? https : http).request(
      url,
      {
        lookup: publicLookup as never,
        signal,
        headers: { accept: 'text/html,application/xhtml+xml', 'accept-language': 'en', 'accept-encoding': 'gzip, br, deflate', 'user-agent': 'Mozilla/5.0 (compatible; PlanReader/1.0)' },
      },
      (res) => {
        const status = res.statusCode ?? 0;
        const type = String(res.headers['content-type'] ?? '');
        if (status >= 300 && status < 400 && res.headers.location) {
          res.destroy();
          return resolve({ status, type, location: res.headers.location, body: '' });
        }
        const parts: Buffer[] = [];
        let size = 0;
        res.on('data', (d: Buffer) => {
          size += d.length;
          if (size > MAX_BYTES) return res.destroy(new PageError('That page is too large to read. Type your plans in instead.'));
          parts.push(d);
        });
        res.on('error', reject);
        res.on('end', () => {
          try {
            const raw = Buffer.concat(parts);
            const how = String(res.headers['content-encoding'] ?? '');
            const limit = { maxOutputLength: MAX_BYTES * 3 };
            const body = how === 'gzip' ? gunzipSync(raw, limit) : how === 'br' ? brotliDecompressSync(raw, limit) : how === 'deflate' ? inflateSync(raw, limit) : raw;
            const charset = /charset=["']?([\w-]+)/i.exec(type)?.[1] ?? 'utf-8';
            let decoder: TextDecoder;
            try {
              decoder = new TextDecoder(charset);
            } catch {
              decoder = new TextDecoder();
            }
            resolve({ status, type, body: decoder.decode(body) });
          } catch (e) {
            reject(e);
          }
        });
      },
    );
    req.on('error', reject);
    req.end();
  });
}

/** The page's HTML and the address it ended up at. */
export async function readPage(typed: string): Promise<{ url: string; html: string }> {
  let url = webAddress(typed);
  const signal = AbortSignal.timeout(TIME_MS);
  try {
    for (let hop = 0; hop < 5; hop++) {
      const r = await get(url, signal);
      if (r.location) {
        url = webAddress(r.location, url);
        continue;
      }
      if (r.status === 404 || r.status === 410) throw new PageError('There is no page at that address. Check it and try again.');
      if (r.status === 401 || r.status === 403 || r.status === 429) throw new PageError('That site does not let tools read its pages. Type your plans in instead.');
      if (r.status < 200 || r.status >= 300) throw new PageError('That site answered with an error. Try again later, or type your plans in.');
      if (!/html|text\/plain/i.test(r.type)) throw new PageError('That address is not a web page. Use the address of your pricing page.');
      return { url: url.href, html: r.body };
    }
    throw new PageError('That address keeps redirecting. Open the page yourself and copy its final address.');
  } catch (e) {
    if (e instanceof PageError) throw e;
    if (signal.aborted) throw new PageError('That site took too long to answer. Try again, or type your plans in.');
    const code = (e as NodeJS.ErrnoException).code;
    if (code === 'ENOTFOUND' || code === 'EAI_AGAIN') throw new PageError('No website answers at that address. Check the spelling.');
    console.error('page', code ?? (e as Error).message);
    throw new PageError('That page could not be opened. Check the address, or type your plans in.');
  }
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', euro: '€', pound: '£', yen: '¥', cent: '¢', ndash: '–', mdash: '—', rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”', hellip: '…', middot: '·', bull: '•', times: '×', check: '✓', infin: '∞' };
const decode = (s: string) =>
  s.replace(/&(#x[0-9a-f]{1,6}|#\d{1,7}|\w+);/gi, (all, code: string) => {
    if (code[0] !== '#') return ENTITIES[code] ?? ENTITIES[code.toLowerCase()] ?? all;
    const n = /^#x/i.test(code) ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
    return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : ' ';
  });

/** What a visitor reads on the page, one block on each line. */
export function pageText(html: string): string {
  return decode(
    html
      .replace(/<!--[\s\S]*?-->/g, ' ')
      .replace(/<(script|style|noscript|template|svg|head|iframe)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, ' ')
      .replace(/<li\b[^>]*>/gi, '\n- ')
      .replace(/<\/?(p|div|section|article|header|footer|nav|main|ul|ol|table|tr|h[1-6]|br|button|dl|dt|dd|label|option)\b[^>]*>/gi, '\n')
      .replace(/<\/?(td|th)\b[^>]*>/gi, ' | ')
      .replace(/<[^>]+>/g, ' '),
  )
    .replace(/[ \t\u00a0\r\f\v]+/g, ' ')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l && l !== '-' && l !== '|')
    .join('\n');
}

const PRICE = /[$€£₪¥]\s?\d|\d\s?[€₪]/;

/** The part of a long page that has the prices. */
export function pricePart(text: string, max: number): { text: string; cut: boolean } {
  if (text.length <= max) return { text, cut: false };
  const at = Math.max(0, text.search(PRICE) - Math.round(max * 0.1));
  const from = Math.min(at, text.length - max);
  return { text: text.slice(from, from + max), cut: true };
}
