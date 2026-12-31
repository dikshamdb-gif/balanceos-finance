import { describe, expect, it } from 'vitest';
import { INITIAL_STATE } from '../src/data/seedData';
import { derive } from '../src/lib/ledger';
import { extraEntry, payBackEntries } from '../src/lib/staffPay';
import { finds, placeName, placeOf, subChoices, withSub, withoutSub } from '../src/lib/subfolders';
import type { AppState, FolderItem, Transaction } from '../src/types/finance';

const S = derive(INITIAL_STATE);
const rohan = S.folders.find((f) => f.id === 'fol-rohan')!;
const travel = withSub(rohan, ' Travel ', 'sub-1') as FolderItem;
const T: AppState = { ...S, folders: S.folders.map((f) => (f.id === rohan.id ? travel : f)) };
const book = (s: AppState, list: unknown): AppState => {
  if (typeof list === 'string') throw new Error(list);
  return derive({ ...s, transactions: [...(Array.isArray(list) ? list : [list]).map((t, i): Transaction => ({ ...t, id: `n${i}`, txnCode: `N${i}`, updatedBy: 'x' })), ...s.transactions] });
};
const all = () => true;

describe('subfolders of an employee', () => {
  it('are offered in the name search, with what is still open', () => {
    const out = subChoices(T, travel, 'out', all);
    expect(out.map((c) => c.label)).toEqual(['Salary', 'Bonus', 'Compensation', 'Employee Loan', 'Reimbursement', 'Pay Reimbursement', 'Travel']);
    expect(out.find((c) => c.kind === 'payback')?.open).toBe(2400);
    expect(subChoices(T, travel, 'in', all).map((c) => c.label)).toEqual(['Loan Returned', 'Borrow']);
    expect(subChoices(T, travel, 'out', (k) => k === 'transactions').map((c) => c.kind)).toEqual(['claim', 'payback', 'own']);
    expect(subChoices(T, S.folders.find((f) => f.id === 'fol-aws')!, 'out', all)).toEqual([]);
  });
  it('are found by any part of either name', () => {
    expect(['rohan', 'rohan sal', 'Rohan Verma – Salary', 'salary rohan'].map((q) => finds(q, 'Rohan Verma', 'Salary'))).toEqual([true, true, true, true]);
    expect(finds('rohan loan', 'Rohan Verma', 'Salary')).toBe(false);
  });
  it('keep an added one as a plain expense in its own place', () => {
    const t = extraEntry(T, { folderId: rohan.id, subId: 'sub-1', amount: 900, accountId: 'acc-hdfc', date: '2026-12-20', utr: '', remarks: '' });
    const next = book(T, t);
    expect([next.transactions.find((x) => x.id === 'n0')].map((x) => [x!.type, x!.staffPay, placeOf(travel, x!), placeName(next, x!)])).toEqual([['Expense', undefined, 'sub-1', 'Travel']]);
    expect(withoutSub(travel, 'sub-1', next.transactions)).toMatch(/has 1 entry/);
    expect(extraEntry(T, { folderId: rohan.id, subId: 'gone', amount: 900, accountId: 'acc-hdfc', date: '2026-12-20', utr: '', remarks: '' })).toBe('Choose the subfolder');
  });
  it('put a bonus with the salary, and keep GST and the bill of an added one', () => {
    const base = { folderId: rohan.id, amount: 1180, accountId: 'acc-hdfc', date: '2026-12-20', utr: '', remarks: '', attachmentName: 'bill.pdf', attachmentId: 'f1' };
    const bonus = book(T, extraEntry(T, { ...base, pay: 'Bonus' })).transactions.find((x) => x.id === 'n0')!;
    expect([bonus.staffPay, placeOf(travel, bonus), bonus.gstAmount]).toEqual(['Bonus', 'salary', undefined]);
    expect(extraEntry(T, { ...base, subId: 'sub-1', gstRate: 18 })).toMatchObject({ gstRate: 18, gstAmount: 180, attachmentId: 'f1' });
  });
  it('stop offering a repayment once the reimbursement is closed', () => {
    const pay = (amount: number) => book(T, payBackEntries(T, { folderId: rohan.id, claimId: '', amount, accountId: 'acc-hdfc', date: '2026-12-20', utr: '', remarks: '' }));
    const open = (s: AppState) => subChoices(s, travel, 'out', all).find((c) => c.kind === 'payback')?.open;
    expect([open(pay(1000)), open(pay(2400))]).toEqual([1400, undefined]);
  });
  it('refuse a name that is taken, and can be renamed or deleted while empty', () => {
    expect(withSub(travel, 'salary', 'sub-2')).toMatch(/already has/);
    expect(withSub(travel, 'TRAVEL', 'sub-2')).toMatch(/already has/);
    expect((withSub(travel, 'Trips', 'sub-1') as FolderItem).subs).toEqual([{ id: 'sub-1', name: 'Trips' }]);
    expect((withoutSub(travel, 'sub-1', S.transactions) as FolderItem).subs).toEqual([]);
  });
});
