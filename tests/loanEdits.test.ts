import { describe, expect, it } from 'vitest';
import { INITIAL_STATE as S } from '../src/data/seedData';
import { derive } from '../src/lib/ledger';
import { editFacility, editLoan, folderCompanies, movedEnd } from '../src/lib/loanEdits';
import type { AppState } from '../src/types/finance';

const ok = (r: AppState | string): AppState => {
  if (typeof r === 'string') throw new Error(r);
  return derive(r);
};
const bal = (s: AppState, id: string) => s.accounts.find((a) => a.id === id)!.balance;
const lend = S.facilities.find((f) => f.nature === 'Lending')!;
const loan = S.employeeLoans.find((l) => l.employeeName === 'Rohan Verma')!;

describe('editing a borrowing or lending', () => {
  it('moves the bank balance and the opening entry with the amount, and keeps what was recovered', () => {
    const n = ok(editFacility(S, lend.id, { ...lend, principalAmount: lend.principalAmount + 10000, partyName: 'New Name' }, 'fol-x'));
    const f = n.facilities.find((x) => x.id === lend.id)!;
    expect(bal(n, lend.accountId)).toBe(bal(S, lend.accountId) - 10000);
    expect(f.settledAmount).toBe(lend.settledAmount);
    const mine = n.transactions.filter((t) => t.facilityId === lend.id);
    expect(mine.every((t) => t.party === 'New Name' && t.folderId === 'fol-x')).toBe(true);
    expect(mine.find((t) => t.facilityAction === 'create')!.amount).toBe(f.principalAmount);
  });
  it('moves the money to another account when the account is corrected', () => {
    const n = ok(editFacility(S, lend.id, { ...lend, accountId: 'acc-sbi' }));
    expect(bal(n, lend.accountId)).toBe(bal(S, lend.accountId) + lend.principalAmount);
    expect(bal(n, 'acc-sbi')).toBe(bal(S, 'acc-sbi') - lend.principalAmount);
    expect(n.facilities.find((x) => x.id === lend.id)!.companyId).toBe('comp-2');
  });
  it('refuses less than is settled, and a start after the first payment', () => {
    const paid = S.facilities.find((f) => f.settledAmount > 0)!;
    expect(editFacility(S, paid.id, { ...paid, principalAmount: paid.settledAmount - 1 })).toContain('settled');
    expect(editFacility(S, paid.id, { ...paid, disbursementDate: '2026-12-31', maturityDate: '2028-01-01' })).toContain('start later');
  });
  it('changes only the first part when money was given in parts', () => {
    const inter = S.facilities.find((f) => f.nature === 'Inter-Company')!;
    const parts = (s: AppState) => s.transactions.filter((t) => t.facilityId === inter.id && t.facilityAction === 'create').map((t) => t.amount).sort();
    expect(parts(S)).toEqual([250000, 350000]);
    expect(parts(ok(editFacility(S, inter.id, { ...inter, principalAmount: 610000 })))).toEqual([250000, 360000]);
    expect(editFacility(S, inter.id, { ...inter, principalAmount: 240000 })).toContain('in parts');
  });
  it('leaves everything alone when nothing changed', () => {
    for (const f of S.facilities) {
      const folder = S.transactions.find((t) => t.facilityId === f.id)?.folderId;
      const n = ok(editFacility(S, f.id, f, folder));
      expect(n.accounts).toEqual(S.accounts);
      expect(n.facilities.find((x) => x.id === f.id)).toEqual(f);
    }
  });
});

describe('editing an employee loan', () => {
  it('keeps balance and recoveries right', () => {
    const n = ok(editLoan(S, loan.id, { ...loan, principalAmount: loan.principalAmount + 5000 }, 'x'));
    expect(bal(n, loan.disbursementAccountId)).toBe(bal(S, loan.disbursementAccountId) - 5000);
    expect(n.employeeLoans.find((l) => l.id === loan.id)!.recoveredAmount).toBe(loan.recoveredAmount);
    expect(editLoan(S, loan.id, { ...loan, principalAmount: loan.recoveredAmount - 1 })).toContain('recovered');
  });
  it('moves no money for a loan given before it was added here', () => {
    const old = { ...loan, id: 'old', openingRecovered: 1000, recoveredAmount: 1000 };
    const n = ok(editLoan({ ...S, employeeLoans: [old, ...S.employeeLoans] }, 'old', { ...old, principalAmount: 200000, openingRecovered: 5000 }));
    expect(n.accounts).toEqual(S.accounts);
    expect(n.employeeLoans.find((l) => l.id === 'old')!.recoveredAmount).toBe(5000);
  });
});

it('moves the end date only when the start moves', () => {
  expect(movedEnd('2026-01-01', '2026-09-09', '2026-01-01', 12)).toBe('2026-09-09');
  expect(movedEnd('2026-01-01', '2026-09-09', '2026-02-01', 12)).toBe('2027-02-01');
});

it('shows a folder in every company that uses the name', () => {
  const vikram = S.folders.find((f) => f.name === 'Vikram Kulkarni')!;
  expect([...folderCompanies(S).get(vikram.id)!]).toEqual(['comp-3']);
  const t = { ...S.transactions[0], id: 'n', companyId: 'comp-1', folderId: vikram.id };
  expect(folderCompanies({ ...S, transactions: [t, ...S.transactions] }).get(vikram.id)!.has('comp-1')).toBe(true);
});
