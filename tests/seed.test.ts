import { expect, it } from 'vitest';
import { INITIAL_STATE as S } from '../src/data/seedData';
import { effectOn } from '../src/lib/ledger';

it('sample books close on the designed balances and never go negative on the way', () => {
  const closing: Record<string, number> = { 'acc-hdfc': 2845900, 'acc-sbi': 1280420, 'acc-icici': 515550, 'acc-kotak': 48450, 'acc-cash-blr': 40000, 'acc-cash-bom': 18450, 'acc-card-icici': 165000 };
  for (const a of S.accounts) {
    expect(a.balance).toBe(closing[a.id]);
    expect(a.openingBalance, a.id).toBeGreaterThanOrEqual(0);
    let run = a.openingBalance;
    for (const t of [...S.transactions].reverse()) {
      run += effectOn(a, t);
      expect(run, `${a.id} after ${t.txnCode}`).toBeGreaterThanOrEqual(0);
    }
  }
});

it('sample invoices, loans and facilities reconcile with the ledger', () => {
  expect(S.invoices.map((i) => [i.invoiceNo, i.status, i.paidAmount])).toEqual([
    ['INV-2026-1043', expect.any(String), 0],
    ['INV-2026-1042', 'Paid', 245000],
    ['INV-2026-1039', expect.any(String), 350000],
    ['INV-2026-1034', 'Overdue', 0],
  ]);
  for (const i of S.invoices) {
    expect(i.lineItems.reduce((n, l) => n + l.amount, 0)).toBe(i.subtotal);
    expect(i.subtotal + i.gstAmount).toBe(i.totalAmount);
  }
  expect(Object.fromEntries(S.employeeLoans.map((l) => [l.code, l.recoveredAmount]))).toEqual({ 'LN-001': 60000, 'LN-002': 105000, 'LN-003': 60000, 'LN-004': 150000 });
  expect(Object.fromEntries(S.facilities.map((f) => [f.code, f.settledAmount]))).toEqual({ 'BL-001': 0, 'BL-002': 50000, 'BL-003': 150000, 'BL-004': 200000 });
  const ids = new Set([...S.accounts, ...S.companies, ...S.folders, ...S.invoices, ...S.facilities, ...S.employeeLoans].map((x) => x.id));
  for (const t of S.transactions)
    for (const ref of [t.accountId, t.toAccountId, t.companyId, t.folderId, t.invoiceId, t.facilityId, t.loanId]) if (ref) expect(ids.has(ref), `${t.txnCode} ${ref}`).toBe(true);
});
