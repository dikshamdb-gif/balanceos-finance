import { describe, expect, it } from 'vitest';
import { INITIAL_STATE } from '../src/data/seedData';
import { bookOf } from '../src/lib/folderBook';
import { derive } from '../src/lib/ledger';
import { lendRefusal } from '../src/lib/staff';
import { subChoices } from '../src/lib/subfolders';
import { payBackEntries } from '../src/lib/staffPay';
import type { AppState, BorrowLendFacility, Transaction } from '../src/types/finance';

const S = derive(INITIAL_STATE);
const rohan = S.folders.find((f) => f.id === 'fol-rohan')!;
const txn = (id: string, x: Partial<Transaction>): Transaction => ({ id, txnCode: id, date: '2026-12-20', companyId: rohan.companyId, party: rohan.name, folderId: rohan.id, remarks: '', accountId: 'acc-hdfc', amount: 0, updatedBy: 'x', ...x }) as Transaction;
const borrow = (interestAmount: number, back: number[]): AppState => {
  const f = { id: 'b1', code: 'BL-9', nature: 'Borrowing', companyId: rohan.companyId, partyName: rohan.name, accountId: 'acc-hdfc', principalAmount: 20000, interestRate: 0, interestAmount, tenureMonths: 2, installmentAmount: 0, disbursementDate: '2026-12-01', maturityDate: '2027-02-01', utr: '', purpose: '', settledAmount: 0, status: 'Active', events: [] } as BorrowLendFacility;
  return derive({ ...S, facilities: [f, ...S.facilities], transactions: [txn('b', { type: 'Borrow', facilityId: 'b1', facilityAction: 'create', date: '2026-12-01', amount: 20000 }), ...back.map((amount, i) => txn(`r${i}`, { type: 'Borrow', facilityId: 'b1', facilityAction: 'event', date: `2026-12-${10 + i}`, amount })), ...S.transactions] });
};

describe('the record of an employee', () => {
  it('shows what a loan gave, got back and has left, entry by entry', () => {
    const b = bookOf(S, rohan, 'loan');
    expect([b.active, b.given, b.back, b.left]).toEqual([1, 120000, 60000, 60000]);
    const mine = S.transactions.filter((t) => b.after.has(t.id)).sort((x, y) => x.date.localeCompare(y.date));
    expect(mine.map((t) => b.after.get(t.id))).toEqual([120000, 110000, 100000, 90000, 80000, 70000, 60000]);
  });
  it('comes to zero when all of it is returned, interest included', () => {
    const b = bookOf(borrow(500, [5000, 15500]), rohan, 'borrow');
    expect([b.active, b.closed, b.given, b.back, b.left]).toEqual([0, 1, 20500, 20500, 0]);
    expect(['b', 'r0', 'r1'].map((id) => b.after.get(id))).toEqual([20500, 15500, 0]);
  });
  it('closes a reimbursement and keeps its record', () => {
    const list = payBackEntries(S, { folderId: rohan.id, claimId: '', amount: 2400, accountId: 'acc-hdfc', date: '2026-12-20', utr: '', remarks: '' });
    if (typeof list === 'string') throw new Error(list);
    const next = derive({ ...S, transactions: [...list.map((t, i): Transaction => ({ ...t, id: `n${i}`, txnCode: `N${i}`, updatedBy: 'x' })), ...S.transactions] });
    const b = bookOf(next, rohan, 'claim');
    expect([b.active, b.given, b.back, b.left, b.after.get('n0')]).toEqual([0, 2400, 2400, 0, 0]);
  });
});

describe('employee loan and lend', () => {
  const off: AppState = { ...S, loanPolicy: { employeeLoanOnly: false } };
  it('refuses to lend to an employee only while the setting is on', () => {
    expect(lendRefusal(S, ' rohan verma ', rohan.companyId)).toMatch(/is an employee/);
    expect([lendRefusal(off, 'Rohan Verma', rohan.companyId), lendRefusal(S, 'Apex Creative Labs LLP', rohan.companyId), lendRefusal(S, '', rohan.companyId)]).toEqual(['', '', '']);
  });
  it('offers Lend only when it is allowed', () => {
    const kinds = (s: AppState) => subChoices(s, rohan, 'any', () => true).map((c) => c.kind);
    expect([kinds(S).includes('lend'), kinds(off).includes('lend')]).toEqual([false, true]);
  });
  it('keeps the two records apart', () => {
    const s = borrow(0, [5000]);
    const lent = derive({ ...s, facilities: s.facilities.map((f) => (f.id === 'b1' ? { ...f, nature: 'Lending' as const } : f)), transactions: s.transactions.map((t) => (t.facilityId === 'b1' ? { ...t, type: 'Lend' as const } : t)) });
    expect([bookOf(lent, rohan, 'loan').left, bookOf(lent, rohan, 'lend').left, bookOf(lent, rohan, 'borrow').left]).toEqual([60000, 15000, 0]);
    expect(subChoices(lent, rohan, 'in', () => true).find((c) => c.kind === 'lend-back')?.open).toBe(15000);
  });
});
