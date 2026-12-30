import { describe, expect, it } from 'vitest';
import { INITIAL_STATE as S } from '../src/data/seedData';
import { derive } from '../src/lib/ledger';
import { taxEntries } from '../src/lib/reports';
import { dueWithout, invoiceFields, invoicesFor, likelyTds, noteFor } from '../src/lib/receipts';
import type { Invoice, Transaction } from '../src/types/finance';

const base = S.invoices.find((i) => i.currency === 'INR')!;
const bill = (id: string, client: string, more: Partial<Invoice> = {}): Invoice => ({ ...base, id, invoiceNo: id, client, companyId: 'comp-1', gstEnabled: true, gstRate: 18, subtotal: 100000, gstAmount: 18000, tdsAmount: 10000, totalAmount: 118000, paidAmount: 0, dueDate: '2099-01-01', ...more });
const pay = (more: Partial<Transaction> = {}): Transaction => ({ ...S.transactions[0], id: 't', type: 'Income', companyId: 'comp-1', accountId: 'acc-hdfc', party: 'ABC', amount: 118000, tdsAmount: undefined, invoiceId: undefined, currency: 'INR', foreignAmount: undefined, exchangeRate: undefined, gstRate: 18, gstInclusive: true, gstAmount: 18000, ...more });
const books = (t: Transaction, ...invoices: Invoice[]) => derive({ ...S, invoices, transactions: [t] });

describe('linking money already received to an invoice', () => {
  const [a, b] = [bill('A', 'ABC'), bill('B', 'ABC')];
  it('pays an invoice made later, without new income or a second GST', () => {
    const before = books(pay(), a);
    const after = books({ ...pay(), ...invoiceFields(pay(), a, 118000, 0, 0) }, a);
    expect([before.invoices[0].status, after.invoices[0].status]).toEqual(['Pending', 'Paid']);
    expect(after.accounts).toEqual(before.accounts);
    const gst = (s: typeof before) => taxEntries(s, 'comp-1').filter((e) => e.kind === 'GST Output').reduce((n, e) => n + e.tax, 0);
    expect([gst(before), gst(after)]).toEqual([36000, 18000]);
  });
  it('moves from the wrong invoice to the right one, and off it', () => {
    const wrong = books(pay({ invoiceId: 'A' }), a, b);
    const t = wrong.transactions[0];
    expect(dueWithout(wrong.invoices[0], t)).toBe(118000);
    const paid = (inv?: Invoice) => books({ ...t, ...invoiceFields(t, inv, t.amount, 0, 0) }, a, b).invoices.map((i) => i.paidAmount);
    expect(paid(wrong.invoices[1])).toEqual([0, 118000]);
    expect(paid()).toEqual([0, 0]);
  });
  it('offers open invoices of the company and the one linked now', () => {
    const s = books(pay({ invoiceId: 'A' }), a, b, bill('C', 'XYZ'), bill('D', 'ABC', { companyId: 'comp-2' }));
    const list = invoicesFor(s, s.transactions[0], 'abc ');
    expect([list.mine.map((i) => i.id).sort(), list.others.map((i) => i.id)]).toEqual([['A', 'B'], ['C']]);
  });
  it('switches between rupees and dollars', () => {
    const d = bill('U', 'ABC', { currency: 'USD', gstEnabled: false, totalAmount: 1000, tdsAmount: 0 });
    const inr = { ...pay({ amount: 86000 }), ...invoiceFields(pay({ amount: 86000 }), d, 86000, 0, 0) };
    expect(inr).toMatchObject({ currency: 'USD', foreignAmount: 1000, exchangeRate: 86, gstAmount: 0 });
    expect(books(inr, d).invoices[0].status).toBe('Paid');
    const back = { ...inr, ...invoiceFields(inr, a, 86000, 0, 0) };
    expect([back.currency, back.foreignAmount, back.exchangeRate]).toEqual(['INR', undefined, undefined]);
    expect(books(back, a).invoices[0]).toMatchObject({ paidAmount: 86000, status: 'Partially Paid' });
  });
  it('sees the TDS in a payment that is short by exactly that', () => {
    expect([likelyTds(a, pay(), 108000), likelyTds(a, pay(), 50000), likelyTds(a, pay(), 118000)]).toEqual([10000, 0, 0]);
  });
  it('rewrites only its own notes', () => {
    expect([noteFor('Payment against A', b, 'ABC'), noteFor('Payment against A', undefined, 'ABC'), noteFor('Advance for March', b, 'ABC')]).toEqual(['Payment against B', 'Received from ABC', 'Advance for March']);
  });
});
