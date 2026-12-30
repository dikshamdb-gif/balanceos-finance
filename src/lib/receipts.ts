/** Moving money already received to another invoice, to one made later, or to no invoice. The bank entry itself stays as it is. */
import type { AppState, Invoice, Transaction } from '../types/finance';
import { gstInside, round2, settledByTxn } from './ledger';
import { same } from './parties';

/** What the invoice still needs without this receipt, in the invoice's currency. */
export const dueWithout = (inv: Invoice, t: Transaction) => round2(inv.totalAmount - inv.paidAmount + (t.invoiceId === inv.id ? settledByTxn(inv, t) : 0));

/** The invoices a receipt can belong to: open ones of its company and the one it has now. This client's come first. */
export function invoicesFor(s: Pick<AppState, 'invoices'>, t: Transaction, client: string): { mine: Invoice[]; others: Invoice[] } {
  const all = s.invoices.filter((i) => i.companyId === t.companyId && (i.id === t.invoiceId || i.status !== 'Paid'));
  return { mine: all.filter((i) => same(i.client, client)), others: all.filter((i) => !same(i.client, client)) };
}

/** The part of a receipt that follows from its invoice. `amount` and `tds` are rupees; `gstRate` counts only without an invoice. */
export function invoiceFields(t: Transaction, inv: Invoice | undefined, amount: number, tds: number, gstRate: number): Partial<Transaction> {
  if (!inv) return { invoiceId: undefined, gstInclusive: gstRate > 0, gstRate, gstAmount: gstInside(amount + tds, gstRate) };
  if (inv.currency === 'USD') {
    // A rupee entry has no dollars on it, so it is taken to pay what is left, at the rate that gives.
    const left = Math.max(0.01, dueWithout(inv, t));
    const known = t.currency === 'USD' && t.exchangeRate;
    return { invoiceId: inv.id, currency: 'USD', exchangeRate: known || amount / left, foreignAmount: known ? round2(amount / known) : left, gstInclusive: false, gstRate: 0, gstAmount: 0, tdsAmount: undefined };
  }
  const rate = inv.gstEnabled ? inv.gstRate : 0;
  return { invoiceId: inv.id, currency: 'INR', exchangeRate: undefined, foreignAmount: undefined, gstInclusive: rate > 0, gstRate: rate, gstAmount: gstInside(amount + tds, rate) };
}

/** The TDS when the bank amount is exactly the unpaid invoice less its TDS. */
export const likelyTds = (inv: Invoice, t: Transaction, amount: number) => (inv.currency === 'INR' && inv.tdsAmount > 0 && Math.abs(dueWithout(inv, t) - inv.totalAmount) < 0.01 && Math.abs(inv.totalAmount - inv.tdsAmount - amount) <= 1 ? round2(inv.totalAmount - amount) : 0);

/** The note the app wrote by itself follows the invoice; a note someone typed stays. */
export const noteFor = (note: string, inv: Invoice | undefined, client: string) =>
  /^(Payment|TDS withheld) against \S+$|^Received from .*$/.test(note.trim()) || !note.trim() ? (inv ? `Payment against ${inv.invoiceNo}` : `Received from ${client}`) : note;
