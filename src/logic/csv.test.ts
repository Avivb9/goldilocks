import { describe, expect, it } from 'vitest';
import { countAlreadyImported, MAX_CSV_ROWS, normalizeSegment, parseResponsesCsv, responsesToCsv } from './csv';
import { parseMoney } from './parseMoney';

const opts = { defaultSegment: 'mid' as const, idPrefix: 'x' };

describe('parseMoney', () => {
  it.each([
    ['$1,200', 1200],
    ['39,90 €', 39.9],
    ['1.234,56', 1234.56],
    ['1,234.56', 1234.56],
    ['GBP 45', 45],
    ['1,200,000', 1200000],
    ['12.5', 12.5],
    ['1.200.000', 1200000],
    ['US$1,200', 1200],
    ['₪450', 450],
    ['45 GBP', 45],
  ])('reads %s', (text, value) => {
    expect(parseMoney(text)).toBe(value);
  });

  it.each(['', 'abc', '10-20', '1.2.3', null, undefined])('refuses %s', (text) => {
    expect(parseMoney(text)).toBeNull();
  });
});

describe('import limits and messages', () => {
  it('explains a file that can not hold four prices', () => {
    expect(parseResponsesCsv('cheap,expensive\n1,2', opts).headerError).toMatch(/2 columns.*four prices/);
    expect(parseResponsesCsv('10,20,30,40\n11,21,31,41', opts).headerError).toMatch(/first row holds prices/);
  });

  it('asks which column is which, and reads the file once it is told', () => {
    const text = 'Q1,Q2,Q3,Q4\n10,20,30,40';
    const r = parseResponsesCsv(text, opts);
    expect(r.headerError).toBeNull();
    expect(r.missing).toEqual(['tooCheap', 'cheap', 'expensive', 'tooExpensive']);
    expect(r.valid).toHaveLength(0);
    const told = parseResponsesCsv(text, { ...opts, mapping: { tooCheap: 'Q1', cheap: 'Q2', expensive: 'Q3', tooExpensive: 'Q4' } });
    expect(told.missing).toEqual([]);
    expect(told.valid[0]).toMatchObject({ tooCheap: 10, cheap: 20, expensive: 30, tooExpensive: 40 });
  });

  it('recognizes the questions other survey tools export as column names', () => {
    const own = [
      'At what monthly price would Acme be so cheap that you would question its quality?',
      'At what monthly price would Acme be a bargain, a great buy for the money?',
      'At what monthly price would Acme start to feel expensive, though you would still consider it?',
      'At what monthly price would Acme be so expensive that you would not consider buying it?',
    ];
    const textbook = [
      'At what price would you consider the product to be priced so low that you would feel the quality couldn’t be very good?',
      'At what price would you consider the product to be a bargain—a great buy for the money?',
      'At what price would you consider the product starting to get expensive, so that it is not out of the question, but you would have to give some thought to buying it?',
      'At what price would you consider the product to be so expensive that you would not consider buying it?',
    ];
    for (const q of [own, textbook, ['Too cheap ($)', 'Bargain', 'Getting expensive', 'Too expensive ($)']]) {
      const head = ['Timestamp', 'How large is your company?', ...q].map((x) => `"${x}"`).join(',');
      const r = parseResponsesCsv(`${head}\n2026-01-01,50-200 employees,10,20,30,40`, opts);
      expect(r.missing).toEqual([]);
      expect(r.guessed).toBe(true);
      expect(r.valid[0]).toMatchObject({ segment: 'mid', tooCheap: 10, cheap: 20, expensive: 30, tooExpensive: 40 });
    }
  });

  it('does not guess between two columns that could both be right', () => {
    const r = parseResponsesCsv('Too cheap (US),Too cheap (EU),Bargain,Pricey,Too expensive\n1,2,3,4,5', opts);
    expect(r.missing).toEqual(['tooCheap']);
  });

  it('reads dots as thousands unless the file also uses them for decimals', () => {
    const head = 'tooCheap;cheap;expensive;tooExpensive\n';
    expect(parseResponsesCsv(head + '1.200,50;1.500;2.000;2.600', opts).valid[0]).toMatchObject({ tooCheap: 1200.5, cheap: 1500, tooExpensive: 2600 });
    expect(parseResponsesCsv(head + '900;1.500;2.000;2.600', opts).valid[0]).toMatchObject({ tooCheap: 900, tooExpensive: 2600 });
    expect(parseResponsesCsv(head + '1.5;2.125;3;4', opts).valid[0]).toMatchObject({ tooCheap: 1.5, cheap: 2.125 });
  });

  it('gives the row number a spreadsheet shows, and skips blank rows', () => {
    const r = parseResponsesCsv('tooCheap,cheap,expensive,tooExpensive\n10,20,30,40\n,,,\n\n40,30,20,10', opts);
    expect(r.totalRows).toBe(2);
    expect(r.errors[0].row).toBe(5);
  });

  it('says which currencies are written in the file', () => {
    expect(parseResponsesCsv('tooCheap,cheap,expensive,tooExpensive\n€10,€20,€30,€40', opts).currencies).toEqual(['EUR']);
  });

  it.each([
    ['1–49 employees', 'smb'],
    ['11-50', 'smb'],
    ['50-200', 'mid'],
    ['50–999 employees', 'mid'],
    ['1,000+ employees', 'ent'],
    ['5k+', 'ent'],
    ['<50', 'smb'],
    ['Small business', 'smb'],
    ['Mid-market', 'mid'],
    ['Enterprise', 'ent'],
    ['Government', null],
  ])('reads a company size of %s', (text, seg) => {
    expect(normalizeSegment(text)).toBe(seg);
  });

  it('refuses a file over the row limit and accepts one at it', () => {
    const head = 'tooCheap,cheap,expensive,tooExpensive\n';
    const row = '10,20,30,40\n';
    expect(parseResponsesCsv(head + row.repeat(MAX_CSV_ROWS), opts).valid).toHaveLength(MAX_CSV_ROWS);
    const over = parseResponsesCsv(head + row.repeat(MAX_CSV_ROWS + 1), opts);
    expect(over.headerError).toMatch(/10,000/);
    expect(over.valid).toHaveLength(0);
  });

  it('rejects prices that are out of order, equal or zero', () => {
    const r = parseResponsesCsv('tooCheap,cheap,expensive,tooExpensive\n40,30,20,10\n10,10,20,30\n0,10,20,30', opts);
    expect(r.valid).toHaveLength(0);
    expect(r.errors).toHaveLength(3);
  });

  it('reads back its own export', () => {
    const first = parseResponsesCsv('tooCheap,cheap,expensive,tooExpensive,segment\n10,20,30,40,SMB\n"39,90","50,00","60,00","70,00",Enterprise', opts).valid;
    const again = parseResponsesCsv(responsesToCsv(first), opts).valid;
    expect(again.map((r) => [r.segment, r.tooCheap, r.tooExpensive])).toEqual([
      ['smb', 10, 40],
      ['ent', 39.9, 70],
    ]);
  });
});

describe('countAlreadyImported', () => {
  const rows = parseResponsesCsv('tooCheap,cheap,expensive,tooExpensive\n10,20,30,40\n10,20,30,40\n15,25,35,45', opts).valid;

  it('spots the same file imported twice', () => {
    expect(countAlreadyImported(rows, rows)).toBe(3);
  });

  it('does not treat two equal rows in a new file as a repeat', () => {
    expect(countAlreadyImported([], rows)).toBe(0);
    expect(countAlreadyImported([rows[0]], rows)).toBe(1);
  });

  it('ignores answers that came from the survey link', () => {
    expect(countAlreadyImported(rows.map((r) => ({ ...r, source: 'link' as const })), rows)).toBe(0);
  });
});
