/** The small set of formatting a memo uses, and how it reads outside Goldilocks. */
export type MemoBlock =
  | { type: 'h1'; text: string }
  | { type: 'h2'; text: string }
  | { type: 'h3'; text: string }
  | { type: 'p'; text: string }
  | { type: 'ul'; items: string[] }
  | { type: 'ol'; items: string[] }
  | { type: 'check'; items: { done: boolean; text: string }[] };

const CHECK = /^- \[( |x)\] /;
const NUMBERED = /^\d+\. /;

export function parseMemo(source: string): MemoBlock[] {
  const lines = source.split('\n');
  const blocks: MemoBlock[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) {
      i++;
    } else if (line.startsWith('# ')) {
      blocks.push({ type: 'h1', text: line.slice(2) });
      i++;
    } else if (line.startsWith('## ')) {
      blocks.push({ type: 'h2', text: line.slice(3) });
      i++;
    } else if (line.startsWith('### ')) {
      blocks.push({ type: 'h3', text: line.slice(4) });
      i++;
    } else if (CHECK.test(line)) {
      const items: { done: boolean; text: string }[] = [];
      while (i < lines.length && CHECK.test(lines[i])) {
        items.push({ done: lines[i][3] === 'x', text: lines[i].slice(6) });
        i++;
      }
      blocks.push({ type: 'check', items });
    } else if (line.startsWith('- ')) {
      const items: string[] = [];
      while (i < lines.length && lines[i].startsWith('- ') && !CHECK.test(lines[i])) {
        items.push(lines[i].slice(2));
        i++;
      }
      blocks.push({ type: 'ul', items });
    } else if (NUMBERED.test(line)) {
      const items: string[] = [];
      while (i < lines.length && NUMBERED.test(lines[i])) {
        items.push(lines[i].replace(NUMBERED, ''));
        i++;
      }
      blocks.push({ type: 'ol', items });
    } else {
      // always consume the current line so partial markup (e.g. a lone "#") can't stall the loop
      const para: string[] = [line];
      i++;
      while (i < lines.length && lines[i].trim() && !/^(#{1,3} |- |\d+\. )/.test(lines[i])) {
        para.push(lines[i]);
        i++;
      }
      blocks.push({ type: 'p', text: para.join(' ') });
    }
  }
  return blocks;
}

/** Splits a line into plain, **bold** and _italic_ pieces. */
export function parseInline(s: string): { kind: 'text' | 'strong' | 'em'; text: string }[] {
  return s
    .split(/(\*\*[^*]+\*\*|_[^_]+_)/g)
    .filter(Boolean)
    .map((t) => {
      if (/^\*\*[^*]+\*\*$/.test(t)) return { kind: 'strong' as const, text: t.slice(2, -2) };
      if (/^_[^_]+_$/.test(t)) return { kind: 'em' as const, text: t.slice(1, -1) };
      return { kind: 'text' as const, text: t };
    });
}

const escapeHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const inlineHtml = (s: string) =>
  parseInline(s)
    .map((p) => (p.kind === 'text' ? escapeHtml(p.text) : `<${p.kind}>${escapeHtml(p.text)}</${p.kind}>`))
    .join('');

const inlineText = (s: string) => parseInline(s).map((p) => p.text).join('');

/** Formatted copy, for documents and email. */
export function memoToHtml(source: string): string {
  return parseMemo(source)
    .map((b) => {
      if (b.type === 'check') return `<ul>${b.items.map((it) => `<li>${it.done ? '☑' : '☐'} ${inlineHtml(it.text)}</li>`).join('')}</ul>`;
      if (b.type === 'ul' || b.type === 'ol') return `<${b.type}>${b.items.map((it) => `<li>${inlineHtml(it)}</li>`).join('')}</${b.type}>`;
      return `<${b.type}>${inlineHtml(b.text)}</${b.type}>`;
    })
    .join('\n');
}

/** Clean text, for places that take no formatting. */
export function memoToText(source: string): string {
  return parseMemo(source)
    .map((b) => {
      if (b.type === 'check') return b.items.map((it) => `${it.done ? '☑' : '☐'} ${inlineText(it.text)}`).join('\n');
      if (b.type === 'ul') return b.items.map((it) => `• ${inlineText(it)}`).join('\n');
      if (b.type === 'ol') return b.items.map((it, i) => `${i + 1}. ${inlineText(it)}`).join('\n');
      return inlineText(b.text);
    })
    .join('\n\n');
}
