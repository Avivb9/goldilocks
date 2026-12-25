import { describe, expect, it } from 'vitest';
import { countAlreadyImported, MAX_CSV_ROWS, parseMoney, parseResponsesCsv, responsesToCsv } from './csv';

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
  ])('reads %s', (text, value) => {
    expect(parseMoney(text)).toBe(value);
  });

  it.each(['', 'abc', '10-20', '1.2.3', null, undefined])('refuses %s', (text) => {
    expect(parseMoney(text)).toBeNull();
  });
});

describe('import limits and messages', () => {
  it('names the missing columns in words', () => {
    const r = parseResponsesCsv('cheap,expensive\n1,2', opts);
    expect(r.headerError).toMatch(/Too cheap/);
    expect(r.headerError).toMatch(/Too expensive/);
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
