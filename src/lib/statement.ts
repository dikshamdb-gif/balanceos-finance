/** Bank statement (CSV) reader: quotes, Indian dates and amounts, and the column layouts banks actually export. */

export interface StatementRow {
  line: number;
  date: string;
  narration: string;
  type: 'Income' | 'Expense';
  amount: number;
  utr: string;
}

export interface ColumnMap {
  date: number;
  narration: number;
  ref: number;
  debit: number;
  credit: number;
  amount: number;
  type: number;
}

export function parseDelimited(text: string): string[][] {
  const src = text.replace(/^\uFEFF/, '');
  const head = src.split(/\r?\n/).slice(0, 30).join('\n');
  const count = (ch: string) => head.split(ch).length;
  const sep = [',', '\t', ';', '|'].sort((a, b) => count(b) - count(a))[0];
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < src.length; i += 1) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else quoted = false;
      } else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === sep) {
      row.push(cell.trim());
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i += 1;
      row.push(cell.trim());
      rows.push(row);
      row = [];
      cell = '';
    } else cell += ch;
  }
  if (cell || row.length) {
    row.push(cell.trim());
    rows.push(row);
  }
  return rows.filter((r) => r.some(Boolean));
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

/** Returns '' when the text is not a real calendar date. Slashed dates are read as DD/MM, the Indian order. */
export function parseDate(raw: string): string {
  const s = raw.trim();
  let y = 0;
  let m = 0;
  let d = 0;
  let hit = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/.exec(s);
  if (hit) [y, m, d] = [Number(hit[1]), Number(hit[2]), Number(hit[3])];
  else if ((hit = /^(\d{1,2})[-/. ](\d{1,2})[-/. ](\d{2,4})/.exec(s)))
    [d, m, y] = [Number(hit[1]), Number(hit[2]), Number(hit[3])];
  else if ((hit = /^(\d{1,2})[-/. ]?([A-Za-z]{3})[a-z]*[-/., ]*(\d{2,4})/.exec(s)))
    [d, m, y] = [Number(hit[1]), MONTHS.indexOf(hit[2].toLowerCase()) + 1, Number(hit[3])];
  if (y > 0 && y < 100) y += 2000;
  const dt = new Date(y, m - 1, d);
  if (!m || dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d) return '';
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

/** "₹1,45,000.00", "(500)", "1200.50 Dr" → signed number, or null when there is no number. */
export function parseAmount(raw: string): number | null {
  const s = (raw || '').trim();
  const digits = s.replace(/rs\.?|inr/gi, '').replace(/[^0-9.]/g, '').replace(/^\.+(?=\d+\.)/, '');
  if (!/\d/.test(digits)) return null;
  const n = Number(digits);
  if (!Number.isFinite(n)) return null;
  const negative = /^\(.*\)$/.test(s) || /^[^0-9]*-/.test(s) || /\bdr\b/i.test(s);
  return Math.round((negative ? -n : n) * 100) / 100;
}

const find = (header: string[], re: RegExp, not?: RegExp) =>
  header.findIndex((h) => re.test(h) && !(not && not.test(h)));

function mapHeader(header: string[]): ColumnMap {
  const drcr = find(header, /^(type|cr\s*\/\s*dr|dr\s*\/\s*cr|txn type|transaction type|debit\s*\/\s*credit)$/i);
  return {
    date: find(header, /date/i, /value/i) >= 0 ? find(header, /date/i, /value/i) : find(header, /date/i),
    narration: find(header, /narration|description|particular|remark|details/i),
    ref: find(header, /utr|ref|chq|cheque/i),
    debit: find(header, /withdraw|debit|paid out|\bdr\b/i, /\//),
    credit: find(header, /deposit|credit|paid in|\bcr\b/i, /\//),
    amount: find(header, /amount/i, /withdraw|deposit|debit|credit|balance|\bdr\b|\bcr\b/i),
    type: drcr,
  };
}

const usable = (m: ColumnMap) => m.date >= 0 && m.narration >= 0 && (m.amount >= 0 || m.debit >= 0 || m.credit >= 0);

/** Finds the header row (banks often print address lines above it) and guesses the columns. */
export function detectColumns(rows: string[][]): { headerIndex: number; header: string[]; map: ColumnMap; ok: boolean } {
  for (let i = 0; i < Math.min(rows.length, 40); i += 1) {
    const map = mapHeader(rows[i]);
    if (usable(map)) return { headerIndex: i, header: rows[i], map, ok: true };
  }
  const header = rows[0] || [];
  return { headerIndex: 0, header, map: mapHeader(header), ok: false };
}

export function readRows(rows: string[][], headerIndex: number, map: ColumnMap): { rows: StatementRow[]; skipped: Array<{ line: number; reason: string }> } {
  const out: StatementRow[] = [];
  const skipped: Array<{ line: number; reason: string }> = [];
  const cell = (r: string[], i: number) => (i >= 0 ? r[i] || '' : '');
  rows.slice(headerIndex + 1).forEach((r, k) => {
    const line = headerIndex + 2 + k;
    const rawDate = cell(r, map.date);
    const date = parseDate(rawDate);
    if (!date) {
      skipped.push({ line, reason: rawDate ? `Date "${rawDate}" not understood` : 'No date' });
      return;
    }
    const debit = map.debit >= 0 ? parseAmount(cell(r, map.debit)) : null;
    const credit = map.credit >= 0 ? parseAmount(cell(r, map.credit)) : null;
    let signed = 0;
    if (debit || credit) signed = Math.abs(credit || 0) - Math.abs(debit || 0);
    else if (map.amount >= 0) {
      const amt = parseAmount(cell(r, map.amount)) || 0;
      const kind = cell(r, map.type).toLowerCase();
      if (/^c|cr|dep|inc|in$/.test(kind)) signed = Math.abs(amt);
      else if (/^d|dr|wit|exp|out/.test(kind)) signed = -Math.abs(amt);
      else signed = /\bcr\b/i.test(cell(r, map.amount)) ? Math.abs(amt) : amt;
    }
    if (!signed) {
      skipped.push({ line, reason: 'No amount' });
      return;
    }
    out.push({
      line,
      date,
      narration: cell(r, map.narration) || `Statement line ${line}`,
      type: signed > 0 ? 'Income' : 'Expense',
      amount: Math.abs(signed),
      utr: cell(r, map.ref).replace(/^0+$/, ''),
    });
  });
  return { rows: out, skipped };
}

/** Same account, day, direction, amount and reference (or narration) is the same bank line. */
export function importKey(accountId: string, r: Pick<StatementRow, 'date' | 'type' | 'amount' | 'utr' | 'narration'>): string {
  const ref = (r.utr || r.narration).toLowerCase().replace(/[^a-z0-9]/g, '');
  return [accountId, r.date, r.type === 'Income' ? 'in' : 'out', r.amount.toFixed(2), ref].join('|');
}
