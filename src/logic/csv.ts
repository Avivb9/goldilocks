import Papa from 'papaparse';
import type { Currency, Segment, VWResponse } from './types';
import { SEGMENT_LABEL } from './types';

export interface CsvRowError {
  /** The row number a spreadsheet shows for it. The column names are row 1. */
  row: number;
  message: string;
}

const REQUIRED = ['tooCheap', 'cheap', 'expensive', 'tooExpensive'] as const;
export type PriceColumn = (typeof REQUIRED)[number];
export type ColumnKey = PriceColumn | 'segment';
/** Which column of the file holds what. */
export type ColumnMap = Partial<Record<ColumnKey, string>>;

export const PRICE_COLUMNS: readonly PriceColumn[] = REQUIRED;
export const COLUMN_LABEL: Record<ColumnKey, string> = {
  tooCheap: 'Too cheap',
  cheap: 'Cheap',
  expensive: 'Expensive',
  tooExpensive: 'Too expensive',
  segment: 'Company size',
};

export interface CsvParseResult {
  valid: VWResponse[];
  errors: CsvRowError[];
  totalRows: number;
  hasSegment: boolean;
  /** The file can't be read at all. */
  headerError: string | null;
  columns: string[];
  mapping: ColumnMap;
  /** Price columns nobody has pointed at yet. Nothing is read until this is empty. */
  missing: PriceColumn[];
  /** A column was matched by its meaning, not its exact name, so a person should check it. */
  guessed: boolean;
  /** Currencies written next to the prices. */
  currencies: Currency[];
}

/** The largest file the import accepts. */
export const MAX_CSV_ROWS = 10_000;

const norm = (s: string) => s.toLowerCase().replace(/[^a-z]/g, '');

/** Reads "Mid-market", "Small business" or a head count such as "50-200 employees", "1,000+" or "<50". */
export function normalizeSegment(v: string): Segment | null {
  const s = norm(v);
  if (/^(smb|sb|small|startup)/.test(s)) return 'smb';
  if (/^(mid|mm|medium)/.test(s)) return 'mid';
  if (/^(ent|large)/.test(s)) return 'ent';
  const first = v.replace(/(\d)[,.\s](?=\d{3}(?!\d))/g, '$1').match(/\d+/);
  if (!first) return null;
  const below = /^\s*(<|under|below|less|fewer|up to)/i.test(v);
  const people = Number(first[0]) * (/^\s*\D*\d+\s*k/i.test(v) ? 1000 : 1) - (below ? 1 : 0);
  return people < 50 ? 'smb' : people < 1000 ? 'mid' : 'ent';
}

const stripCurrency = (v: unknown) =>
  String(v)
    .replace(/[\p{Sc}\s'’]/gu, '')
    .replace(/^[a-z]{2,3}(?=[\d.,-])/i, '')
    .replace(/([\d.,])[a-z]{3}$/i, '$1');

/**
 * Reads a price the way people write it: "$1,200", "39,90 €", "1.234,56", "GBP 45".
 * "2.000" is two thousand in much of Europe and two elsewhere, so the caller says which the file uses.
 */
export function parseMoney(v: unknown, dotGroups = false): number | null {
  if (v === null || v === undefined) return null;
  let s = stripCurrency(v);
  const comma = s.lastIndexOf(',');
  const dot = s.lastIndexOf('.');
  if (comma >= 0 && dot >= 0) {
    // Both marks: the last one is the decimal mark, the other groups thousands.
    s = comma > dot ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
  } else if (comma >= 0) {
    // Only commas: "1,200" is twelve hundred, "39,90" is thirty-nine ninety.
    s = /^-?\d{1,3}(,\d{3})+$/.test(s) ? s.replace(/,/g, '') : s.replace(',', '.');
  } else if (/^-?[1-9]\d{0,2}(\.\d{3}){2,}$/.test(s) || (dotGroups && /^-?[1-9]\d{0,2}\.\d{3}$/.test(s))) {
    s = s.replace(/\./g, '');
  }
  return /^-?(\d+\.?\d*|\.\d+)$/.test(s) ? Number(s) : null;
}

/** True unless some price in the file uses the dot as a decimal mark ("12.5", "1,234.50"). */
function usesDotGroups(cells: string[]): boolean {
  return !cells.some((c) => {
    const s = stripCurrency(c);
    return /\.\d+$/.test(s) && !/\.\d{3}$/.test(s);
  });
}

const MEANING: [ColumnKey, RegExp][] = [
  ['segment', /segment|company size|size of (your |the )?(company|business|team)|how (large|big) is|employees|headcount|head count/],
  ['tooCheap', /too (cheap|low|inexpensive)|so (cheap|low|inexpensive)|(question|doubt)\w* (its|the|about)( \w+)? quality/],
  ['tooExpensive', /too (expensive|high|much)|so (expensive|high)|(not|never|n't) (even )?consider/],
  ['cheap', /bargain|great buy|(good|great) (value|deal)|\bcheap\b/],
  ['expensive', /expensive|pricey|high side/],
];

/** Finds the column for each price: by our own name first, then by what the question asks. */
function matchColumns(columns: string[]): { mapping: ColumnMap; guessed: boolean } {
  const mapping: ColumnMap = {};
  const left = new Set(columns);
  for (const c of columns) {
    const key = [...REQUIRED, 'segment' as const].find((k) => norm(k) === norm(c));
    if (key && !mapping[key]) {
      mapping[key] = c;
      left.delete(c);
    }
  }
  const byMeaning: Partial<Record<ColumnKey, string[]>> = {};
  for (const c of left) {
    const key = MEANING.find(([, re]) => re.test(c.toLowerCase().replace(/[_-]+/g, ' ').replace(/’/g, "'")))?.[0];
    if (key) (byMeaning[key] ??= []).push(c);
  }
  let guessed = false;
  for (const [key, found] of Object.entries(byMeaning) as [ColumnKey, string[]][]) {
    // Two columns that could both be right is a question for a person.
    if (mapping[key] || found.length !== 1) continue;
    mapping[key] = found[0];
    guessed = true;
  }
  return { mapping, guessed };
}

const CURRENCY_MARK: [Currency, RegExp][] = [
  ['USD', /\$|usd/i],
  ['EUR', /€|eur/i],
  ['GBP', /£|gbp/i],
];

export function parseResponsesCsv(
  text: string,
  opts: { defaultSegment: Segment; idPrefix: string; mapping?: ColumnMap },
): CsvParseResult {
  const parsed = Papa.parse<Record<string, string>>(text.trim(), {
    header: true,
    skipEmptyLines: false,
    transformHeader: (h) => h.trim(),
  });
  const columns = (parsed.meta.fields ?? []).filter((c) => c !== '');
  const rows = parsed.data
    .map((raw, i) => ({ raw, row: i + 2 }))
    .filter(({ raw }) => columns.some((c) => (raw[c] ?? '').trim() !== ''));
  const { mapping, guessed } = opts.mapping ? { mapping: opts.mapping, guessed: false } : matchColumns(columns);
  const missing = REQUIRED.filter((k) => !mapping[k]);
  const empty: CsvParseResult = {
    valid: [],
    errors: [],
    totalRows: rows.length,
    hasSegment: !!mapping.segment,
    headerError: null,
    columns,
    mapping,
    missing,
    guessed,
    currencies: [],
  };
  if (columns.length === 0) return { ...empty, headerError: 'The file is empty or has no header row.' };
  if (missing.length && columns.filter((c) => parseMoney(c.replace(/_\d+$/, '')) !== null).length >= REQUIRED.length) {
    return { ...empty, headerError: 'The first row holds prices. Add a row above it with the column names, then try again.' };
  }
  if (columns.length < REQUIRED.length) {
    return {
      ...empty,
      headerError: `This file has ${columns.length} ${columns.length === 1 ? 'column' : 'columns'}. An import needs four prices for each person, in four columns.`,
    };
  }
  if (rows.length > MAX_CSV_ROWS) {
    return {
      ...empty,
      headerError: `This file has ${rows.length.toLocaleString('en-US')} rows. The limit is ${MAX_CSV_ROWS.toLocaleString('en-US')}. Split it into smaller files and import them one after another.`,
    };
  }
  if (missing.length) return empty;

  const cells = rows.flatMap(({ raw }) => REQUIRED.map((k) => raw[mapping[k]!] ?? ''));
  const dotGroups = usesDotGroups(cells);
  const valid: VWResponse[] = [];
  const errors: CsvRowError[] = [];
  const now = new Date().toISOString();
  for (const { raw, row } of rows) {
    const vals = REQUIRED.map((k) => parseMoney(raw[mapping[k]!], dotGroups));
    const bad = vals.findIndex((v) => v === null);
    if (bad >= 0) {
      const rawVal = raw[mapping[REQUIRED[bad]]!];
      errors.push({
        row,
        message: rawVal ? `“${COLUMN_LABEL[REQUIRED[bad]]}” says "${rawVal}", which is not a price.` : `“${COLUMN_LABEL[REQUIRED[bad]]}” is empty.`,
      });
      continue;
    }
    const [tc, c, e, te] = vals as number[];
    if ([tc, c, e, te].some((v) => v <= 0)) {
      errors.push({ row, message: 'Every price must be more than zero.' });
      continue;
    }
    if (!(tc < c && c < e && e < te)) {
      errors.push({
        row,
        message: `The prices are out of order (${[tc, c, e, te].map((v) => v.toLocaleString('en-US')).join(' / ')}). Each one should be higher than the one before.`,
      });
      continue;
    }
    let segment: Segment = opts.defaultSegment;
    if (mapping.segment) {
      const rawSeg = raw[mapping.segment] ?? '';
      const s = normalizeSegment(rawSeg);
      if (!s && rawSeg.trim() !== '') {
        errors.push({ row, message: `“${rawSeg}” is not a company size we know. Use SMB, Mid-market, Enterprise or a number of employees.` });
        continue;
      }
      segment = s ?? opts.defaultSegment;
    }
    valid.push({
      id: `${opts.idPrefix}-i${row}`,
      segment,
      tooCheap: tc,
      cheap: c,
      expensive: e,
      tooExpensive: te,
      submittedAt: now,
      source: 'import',
    });
  }
  const currencies = CURRENCY_MARK.filter(([, re]) => cells.some((c) => re.test(c))).map(([c]) => c);
  return { ...empty, valid, errors, currencies };
}

const signature = (r: VWResponse) => [r.segment, r.tooCheap, r.cheap, r.expensive, r.tooExpensive].join('|');

/**
 * How many of the new rows are already in the study. Each stored answer can match one new row, so two
 * people who gave the same four prices in one file are not mistaken for a repeat.
 */
export function countAlreadyImported(existing: VWResponse[], incoming: VWResponse[]): number {
  const left = new Map<string, number>();
  for (const r of existing) if (r.source === 'import') left.set(signature(r), (left.get(signature(r)) ?? 0) + 1);
  let same = 0;
  for (const r of incoming) {
    const n = left.get(signature(r)) ?? 0;
    if (n > 0) {
      same++;
      left.set(signature(r), n - 1);
    }
  }
  return same;
}

export function responsesToCsv(responses: VWResponse[]): string {
  return Papa.unparse(
    responses.map((r) => ({
      id: r.id,
      segment: SEGMENT_LABEL[r.segment],
      tooCheap: r.tooCheap,
      cheap: r.cheap,
      expensive: r.expensive,
      tooExpensive: r.tooExpensive,
      submittedAt: r.submittedAt,
      source: r.source,
    })),
  );
}

export const CSV_TEMPLATE = `tooCheap,cheap,expensive,tooExpensive,segment
35,55,90,120,SMB
50,70,110,150,Mid-market
80,110,160,220,Enterprise
`;

export function downloadText(filename: string, text: string, mime = 'text/csv') {
  const blob = new Blob([text], { type: `${mime};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
