import type { ReactNode } from 'react';
import { parseInline, parseMemo } from '../logic/memoFormat';

function inline(s: string): ReactNode[] {
  return parseInline(s).map((p, i) => (p.kind === 'strong' ? <strong key={i}>{p.text}</strong> : p.kind === 'em' ? <em key={i}>{p.text}</em> : p.text));
}

/** Draws a memo: headings, paragraphs, lists, checklists, bold, italic. */
export function Markdown({ source }: { source: string }) {
  return (
    <div className="memo-prose">
      {parseMemo(source).map((b, k) => {
        if (b.type === 'h1') return <h1 key={k}>{inline(b.text)}</h1>;
        if (b.type === 'h2') return <h2 key={k}>{inline(b.text)}</h2>;
        if (b.type === 'h3') return <h3 key={k} className="mt-4 font-semibold">{inline(b.text)}</h3>;
        if (b.type === 'p') return <p key={k}>{inline(b.text)}</p>;
        if (b.type === 'ul') return <ul key={k}>{b.items.map((it, j) => <li key={j}>{inline(it)}</li>)}</ul>;
        if (b.type === 'ol') return <ol key={k}>{b.items.map((it, j) => <li key={j}>{inline(it)}</li>)}</ol>;
        return (
          <ul key={k} className="checklist">
            {b.items.map((it, j) => (
              <li key={j} className="flex items-start gap-2.5">
                <span
                  className={`mt-[5px] flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded border ${it.done ? 'border-brand-600 bg-brand-600 text-white' : 'border-line-strong bg-surface'}`}
                >
                  {it.done && (
                    <svg viewBox="0 0 12 12" className="h-2.5 w-2.5">
                      <path d="M2.5 6.5 5 9l4.5-6" stroke="currentColor" strokeWidth="1.8" fill="none" />
                    </svg>
                  )}
                </span>
                <span>{inline(it.text)}</span>
              </li>
            ))}
          </ul>
        );
      })}
    </div>
  );
}
