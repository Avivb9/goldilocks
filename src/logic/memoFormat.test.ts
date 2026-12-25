import { describe, expect, it } from 'vitest';
import { memoToHtml, memoToText } from './memoFormat';

const MEMO = '# Pro at $99\n\n_Dec 23_\n\n## Plans\n\n- **Pro: $99** (from $79)\n- Starter\n\n1. First\n2. Second\n\n- [ ] Tell sales\n- [x] Pick a date';

describe('copying a memo', () => {
  it('keeps headings, bold and lists as real formatting', () => {
    const html = memoToHtml(MEMO);
    expect(html).toContain('<h1>Pro at $99</h1>');
    expect(html).toContain('<li><strong>Pro: $99</strong> (from $79)</li>');
    expect(html).toContain('<ol><li>First</li><li>Second</li></ol>');
    expect(html).toContain('<li>☐ Tell sales</li>');
  });

  it('leaves no formatting marks in the plain version', () => {
    const text = memoToText(MEMO);
    expect(text).not.toMatch(/[#*_]|\[ \]/);
    expect(text).toContain('• Pro: $99 (from $79)');
    expect(text).toContain('2. Second');
    expect(text).toContain('☑ Pick a date');
  });

  it('treats typed code as text', () => {
    expect(memoToHtml('A <img src=x onerror=alert(1)> & **<b>**')).toBe('<p>A &lt;img src=x onerror=alert(1)&gt; &amp; <strong>&lt;b&gt;</strong></p>');
  });
});
