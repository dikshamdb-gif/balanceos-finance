/** Whole rupees stay short; paise show only when there are some. */
let grouping: 'en-IN' | 'en-US' = 'en-IN';
export function setNumberGrouping(format: 'indian' | 'international'): void {
  grouping = format === 'international' ? 'en-US' : 'en-IN';
}

export function formatINR(amount: number, showDecimals = false): string {
  const absVal = Math.abs(amount || 0);
  const paise = showDecimals || Math.abs(absVal - Math.round(absVal)) > 0.004;
  const formatted = new Intl.NumberFormat(grouping, {
    minimumFractionDigits: paise ? 2 : 0,
    maximumFractionDigits: paise ? 2 : 0,
  }).format(absVal);
  return `${amount < 0 ? '-' : ''}₹\u00a0${formatted}`;
}

export function formatUSD(amount: number, showDecimals = true): string {
  const absVal = Math.abs(amount);
  const formatted = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: showDecimals ? 2 : 0,
    maximumFractionDigits: showDecimals ? 2 : 0,
  }).format(absVal);
  return `${amount < 0 ? '-' : ''}$ ${formatted}`;
}

export function formatMoney(amount: number, currency: 'INR' | 'USD' = 'INR', showDecimals = false): string {
  return currency === 'USD' ? formatUSD(amount, true) : formatINR(amount, showDecimals);
}

export function formatDisplayDate(isoDate: string): string {
  if (!isoDate) return '—';
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  const date = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  if (Number.isNaN(date.getTime())) return isoDate;
  return date.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function todayISO(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function currentMonthISO(): string {
  return todayISO().slice(0, 7);
}

export function generateUTR(prefix = 'HDFCR5'): string {
  const d = new Date();
  const stamp = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `${prefix}${stamp}${rand}`;
}

/** Whole months from one YYYY-MM to another. */
export function monthsBetween(a: string, b: string): number {
  const n = (m: string) => Number(m.slice(0, 4)) * 12 + Number(m.slice(5, 7));
  return n(b) - n(a);
}

export function formatMonthLabel(ym: string): string {
  if (ym === 'all') return 'All time';
  const [y, m] = ym.split('-');
  if (!y || !m) return ym;
  const date = new Date(Number(y), Number(m) - 1, 1);
  return date.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
}

export function shiftMonth(ym: string, delta: number): string {
  if (ym === 'all') return currentMonthISO();
  const [y, m] = ym.split('-').map(Number);
  const date = new Date(y, m - 1 + delta, 1);
  const ny = date.getFullYear();
  const nm = String(date.getMonth() + 1).padStart(2, '0');
  return `${ny}-${nm}`;
}

export function uid(prefix: string): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 8)}-${Date.now().toString(36).slice(-4)}`;
}

export function toCSV(headers: string[], rows: (string | number)[][]): string {
  const escapeCell = (val: string | number) => {
    let str = String(val ?? '');
    // Text starting with = + - @ would run as a formula in Excel.
    if (typeof val === 'string' && /^[=+\-@\t]/.test(str)) str = `'${str}`;
    return /[",\n\r]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
  };
  // The BOM makes Excel read ₹ and Hindi text correctly.
  return '\uFEFF' + [headers, ...rows].map((r) => r.map(escapeCell).join(',')).join('\r\n');
}

export function formatDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: true });
}

export function timeAgo(iso: string): string {
  const mins = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (!Number.isFinite(mins) || mins < 1) return 'Just now';
  if (mins < 60) return `${mins} min ago`;
  if (mins < 1440) return `${Math.floor(mins / 60)} hr ago`;
  if (mins < 2880) return 'Yesterday';
  return formatDisplayDate(iso.slice(0, 10));
}
