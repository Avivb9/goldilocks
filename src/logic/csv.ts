import Papa from 'papaparse';
import type { Segment, VWResponse } from './types';
import { SEGMENT_LABEL } from './types';

export interface CsvRowError {
  row: number; // 1-based data row (header excluded), matches spreadsheet row - 1
  message: string;
}

export interface CsvParseResult {
  valid: VWResponse[];
  errors: CsvRowError[];
  totalRows: number;
  hasSegment: boolean;
  headerError: string | null;
  columns: string[];
}

/** The largest file the import accepts. */
export const MAX_CSV_ROWS = 10_000;

const REQUIRED = ['toocheap', 'cheap', 'expensive', 'tooexpensive'] as const;
type Key = (typeof REQUIRED)[number];
const COLUMN_LABEL: Record<Key, string> = {
  toocheap: 'Too cheap',
  cheap: 'Cheap',
  expensive: 'Expensive',
  tooexpensive: 'Too expensive',
};

const norm = (s: string) => s.toLowerCase().replace(/[^a-z]/g, '');

export function normalizeSegment(v: string): Segment | null {
  const s = norm(v);
  if (!s) return null;
  if (['smb', 'small', 'smallbusiness', 'startup', 'sb'].includes(s)) return 'smb';
  if (['mid', 'midmarket', 'mm', 'midsize', 'mme'].includes(s)) return 'mid';
  if (['ent', 'enterprise', 'large', 'ente'].includes(s)) return 'ent';
  return null;
}

/** Reads a price the way people write it: "$1,200", "39,90 €", "1.234,56", "GBP 45". */
export function parseMoney(v: unknown): number | null {
  if (v === null || v === undefined) return null;
  let s = String(v)
    .replace(/usd|eur|gbp/gi, '')
    .replace(/[$€£\s'’]/g, '');
  const comma = s.lastIndexOf(',');
  const dot = s.lastIndexOf('.');
  if (comma >= 0 && dot >= 0) {
    // Both marks: the last one is the decimal mark, the other groups thousands.
    s = comma > dot ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
  } else if (comma >= 0) {
    // Only commas: "1,200" is twelve hundred, "39,90" is thirty-nine ninety.
    s = /^-?\d{1,3}(,\d{3})+$/.test(s) ? s.replace(/,/g, '') : s.replace(',', '.');
  }
  return /^-?(\d+\.?\d*|\.\d+)$/.test(s) ? Number(s) : null;
}

export function parseResponsesCsv(
  text: string,
  opts: { defaultSegment: Segment; idPrefix: string },
): CsvParseResult {
  const parsed = Papa.parse<Record<string, string>>(text.trim(), {
    header: true,
    skipEmptyLines: 'greedy',
    transformHeader: (h) => h.trim(),
  });
  const columns = parsed.meta.fields ?? [];
  const map = new Map<string, string>();
  for (const c of columns) map.set(norm(c), c);
  const missing = REQUIRED.filter((k) => !map.has(k));
  const empty: CsvParseResult = {
    valid: [],
    errors: [],
    totalRows: parsed.data.length,
    hasSegment: map.has('segment'),
    headerError: null,
    columns,
  };
  if (columns.length === 0) return { ...empty, headerError: 'The file is empty or has no header row.' };
  if (missing.length) {
    return {
      ...empty,
      headerError: `The file has no column for ${missing.map((m) => `“${COLUMN_LABEL[m]}”`).join(', ')}. The first row must hold the column names.`,
    };
  }
  if (parsed.data.length > MAX_CSV_ROWS) {
    return {
      ...empty,
      headerError: `This file has ${parsed.data.length.toLocaleString('en-US')} rows. The limit is ${MAX_CSV_ROWS.toLocaleString('en-US')}. Split it into smaller files and import them one after another.`,
    };
  }

  const valid: VWResponse[] = [];
  const errors: CsvRowError[] = [];
  const now = new Date().toISOString();
  parsed.data.forEach((raw, i) => {
    const row = i + 1;
    const vals = REQUIRED.map((k) => parseMoney(raw[map.get(k)!]));
    const bad = vals.findIndex((v) => v === null);
    if (bad >= 0) {
      const rawVal = raw[map.get(REQUIRED[bad])!];
      errors.push({
        row,
        message: rawVal ? `“${COLUMN_LABEL[REQUIRED[bad]]}” says "${rawVal}", which is not a price.` : `“${COLUMN_LABEL[REQUIRED[bad]]}” is empty.`,
      });
      return;
    }
    const [tc, c, e, te] = vals as number[];
    if ([tc, c, e, te].some((v) => v <= 0)) {
      errors.push({ row, message: 'Every price must be more than zero.' });
      return;
    }
    if (!(tc < c && c < e && e < te)) {
      errors.push({ row, message: `The prices are out of order (${tc}, ${c}, ${e}, ${te}). Each one should be higher than the one before.` });
      return;
    }
    let segment: Segment = opts.defaultSegment;
    if (map.has('segment')) {
      const rawSeg = raw[map.get('segment')!] ?? '';
      const s = normalizeSegment(rawSeg);
      if (!s && rawSeg.trim() !== '') {
        errors.push({ row, message: `“${rawSeg}” is not a company size we know. Use SMB, Mid-market or Enterprise.` });
        return;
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
  });
  return { valid, errors, totalRows: parsed.data.length, hasSegment: map.has('segment'), headerError: null, columns };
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
