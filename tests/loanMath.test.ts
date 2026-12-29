import { describe, expect, it } from 'vitest';
import { INITIAL_STATE as S } from '../src/data/seedData';
import { derive } from '../src/lib/ledger';
import { editFacility } from '../src/lib/loanEdits';
import { interestFor, loanInterest, loanLeft, loanPaid, loanTotal } from '../src/lib/loanMath';
import { profitAndLoss } from '../src/lib/reports';
import type { AppState, BorrowLendFacility, EmployeeLoan, Transaction } from '../src/types/finance';

const fac: BorrowLendFacility = { ...S.facilities.find((f) => f.nature === 'Borrowing')!, id: 'F', code: 'BL-900', principalAmount: 120000, interestRate: 12, interestAmount: 14400, tenureMonths: 12, disbursementDate: '2026-04-05' };
const loan: EmployeeLoan = { ...S.employeeLoans[0], id: 'L', code: 'LN-900', principalAmount: 120000, interestRate: 0, interestAmount: 14400, openingRecovered: 0 };
const txn = (id: string, date: string, amount: number, more: Partial<Transaction>): Transaction => ({ ...S.transactions[0], id, txnCode: id, date, amount, companyId: 'comp-1', accountId: 'acc-hdfc', invoiceId: undefined, gstAmount: 0, tdsAmount: undefined, ...more });
const borrow = (...paid: number[]): AppState =>
  derive({ ...S, invoices: [], employeeLoans: [], facilities: [fac], transactions: [txn('c', '2026-04-05', 120000, { type: 'Borrow', facilityId: 'F', facilityAction: 'create' }), ...paid.map((n, i) => txn(`p${i}`, `2026-0${5 + i}-10`, n, { type: 'Borrow', facilityId: 'F', facilityAction: 'event' }))] });
const lent = (...paid: number[]): AppState =>
  derive({ ...S, invoices: [], facilities: [], employeeLoans: [loan], transactions: [txn('d', '2026-04-05', 120000, { type: 'Employee Loan', loanId: 'L', loanAction: 'disburse' }), ...paid.map((n, i) => txn(`p${i}`, `2026-0${5 + i}-10`, n, { type: 'Employee Loan', loanId: 'L', loanAction: 'recovery' }))] });

describe('principal and interest as one figure', () => {
  it('works interest out from a yearly rate', () => expect(interestFor(120000, 12, 12)).toBe(14400));
  it('goes down by every payment, whatever its size, and closes at zero', () => {
    const at = (...p: number[]) => borrow(...p).facilities[0];
    expect([at(), at(10000), at(10000, 15000), at(10000, 15000, 20000)].map(loanLeft)).toEqual([134400, 124400, 109400, 89400]);
    expect(at(10000, 15000, 20000).status).toBe('Active');
    const done = at(10000, 15000, 20000, 89400);
    expect([loanLeft(done), loanPaid(done), done.settledAmount, done.status]).toEqual([0, 134400, 120000, 'Settled']);
  });
  it('is not over when only the principal is paid', () => expect([borrow(120000).facilities[0].status, loanLeft(borrow(120000).facilities[0])]).toEqual(['Active', 14400]));
  it('puts exactly the agreed interest in profit and loss, and all of the cash in the bank', () => {
    const s = borrow(10000, 15000.55, 20000, 89399.45);
    expect(profitAndLoss(s, 'comp-1', 'all', 4).totalExpense).toBeCloseTo(14400, 2);
    const start = derive({ ...S, invoices: [], facilities: [], employeeLoans: [], transactions: [] });
    const bal = (x: AppState) => x.accounts.find((a) => a.id === 'acc-hdfc')!.balance;
    expect(bal(s) - bal(start)).toBeCloseTo(-14400, 2);
  });
  it('works the same for an employee loan', () => {
    const l = lent(11200, 50000).employeeLoans[0];
    expect([loanTotal(l), loanLeft(l), l.status]).toEqual([134400, 73200, 'Active']);
    const s = lent(11200, 50000, 73200);
    expect([loanLeft(s.employeeLoans[0]), s.employeeLoans[0].status]).toEqual([0, 'Closed']);
    expect(profitAndLoss(s, 'comp-1', 'all', 4).totalIncome).toBeCloseTo(14400, 2);
  });
  it('follows a changed interest amount, for past payments too', () => {
    const s = borrow(10000, 15000);
    const n = derive(editFacility(s, 'F', { ...s.facilities[0], interestRate: 0, interestAmount: 5000 }) as AppState);
    expect([loanLeft(n.facilities[0]), loanPaid(n.facilities[0])]).toEqual([100000, 25000]);
    expect(editFacility(s, 'F', { ...s.facilities[0], principalAmount: 20000, interestAmount: 0 })).toContain('settled');
  });
  it('leaves older loans exactly as they were', () => {
    const old = S.facilities.find((f) => f.code === 'BL-002')!;
    expect([loanLeft(old), loanInterest(old), loanPaid(old)]).toEqual([1150000, 9000, 59000]);
    expect(derive(S)).toEqual(S);
  });
});
