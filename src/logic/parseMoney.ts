export const stripCurrency = (v: unknown) =>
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
