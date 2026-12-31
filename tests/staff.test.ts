import { describe, expect, it } from 'vitest';
import { INITIAL_STATE as S } from '../src/data/seedData';
import { alreadyBooked, targetsFor } from '../src/lib/categorize';
import { cashLegs, derive } from '../src/lib/ledger';
import { loanLeft } from '../src/lib/loanMath';
import { claimLeft, claimsOf, emisFor, hidePay, isStaff, salaryFor, salaryPaid, standing, withSalary } from '../src/lib/staff';
import { extraEntry, netOfPay, payBackEntries, salaryEntries, staffEditProblem, staffRemoval, type NewEntry, type SalaryInput } from '../src/lib/staffPay';
import type { AppState, Transaction } from '../src/types/finance';

let n = 0;
const add = (s: AppState, items: NewEntry[] | NewEntry | string): AppState => {
  if (typeof items === 'string') throw new Error(items);
  const list = (Array.isArray(items) ? items : [items]).map((t): Transaction => ({ ...t, id: `new-${++n}`, txnCode: `TXN-N-${n}`, seq: 9000 + n, updatedBy: 'Test' }));
  return derive({ ...s, transactions: [...list, ...s.transactions] });
};
const balance = (s: AppState, id = 'acc-hdfc') => s.accounts.find((a) => a.id === id)!.balance;
const spend = (s: AppState) => s.transactions.filter((t) => t.type === 'Expense').reduce((x, t) => x + t.amount, 0);
const loan = (s: AppState) => loanLeft(s.employeeLoans.find((l) => l.id === 'emp-1')!);
const rohan = S.folders.find((f) => f.id === 'fol-rohan')!;
const pay = (p: Partial<SalaryInput['rows'][number]> = {}, i: Partial<SalaryInput> = {}): SalaryInput => ({ companyId: 'comp-1', accountId: 'acc-hdfc', date: '2027-01-05', month: '2027-01', utr: 'NEFT1', remarks: '', rows: [{ folderId: rohan.id, salary: 50000, emi: 10000, claims: false, ...p }], ...i });
const go = (s: AppState, i: SalaryInput) => add(s, salaryEntries(s, i, () => `pay-${++n}`));

describe('salary', () => {
  it('50,000 with a 10,000 EMI: 40,000 leaves the bank, 50,000 is expense, the loan is 10,000 less', () => {
    const next = go(S, pay());
    expect([balance(S) - balance(next), spend(next) - spend(S), loan(S) - loan(next)]).toEqual([40000, 50000, 10000]);
    expect(salaryPaid(next, rohan.id, '2027-01')).toBe(50000);
    expect(emisFor(next, rohan, '2027-01')).toEqual([]);
  });
  it('pays back what they bought in the same payment, and that is not an expense again', () => {
    const next = go(S, pay({ claims: true }));
    expect([balance(S) - balance(next), spend(next) - spend(S)]).toEqual([42400, 50000]);
    expect(standing(next, rohan).claims).toBe(0);
    expect(netOfPay(next.transactions, next.transactions.find((t) => t.staffPay === 'Salary')!)).toBe(42400);
  });
  it('keeps the EMI off when it is skipped, and refuses one that is too high', () => {
    expect(loan(go(S, pay({ emi: 0 })))).toBe(loan(S));
    expect(salaryEntries(S, pay({ emi: 60000 }), () => 'x')).toMatch(/more than the salary/);
    expect(salaryEntries(S, pay({ salary: 90000, emi: 80000 }), () => 'x')).toMatch(/left to recover/);
    expect(salaryEntries(S, pay({}, { accountId: 'acc-sbi' }), () => 'x')).toMatch(/another company/);
  });
  it('makes one entry group for each person', () => {
    const next = go(S, pay({}, { rows: [{ folderId: 'fol-rohan', salary: 50000, emi: 10000, claims: false }, { folderId: 'fol-ananya', salary: 65000, emi: 15000, claims: false }] }));
    expect(balance(S) - balance(next)).toBe(90000);
    expect(new Set(next.transactions.filter((t) => t.payId).map((t) => t.payId)).size).toBe(2);
  });
  it('an appraisal does not reach the months before it', () => {
    const f = { ...rohan, salaries: withSalary(rohan.salaries, { from: '2027-04', amount: 60000 }) };
    expect([salaryFor(f, '2027-03'), salaryFor(f, '2027-04'), salaryFor(f, '2026-01')]).toEqual([50000, 60000, 0]);
  });
  it('starts the EMI in the month that was agreed', () => {
    const later = { ...S, employeeLoans: S.employeeLoans.map((l) => (l.id === 'emp-1' ? { ...l, deductFrom: '2027-03' } : l)) };
    expect(emisFor(later, rohan, '2027-02')).toEqual([]);
    expect(emisFor(later, rohan, '2027-03').map((x) => x.amount)).toEqual([10000]);
  });
  it('deleting the salary takes its EMI along, and the bank statement line is known', () => {
    const next = go(S, pay());
    const t = next.transactions.find((x) => x.staffPay)!;
    expect((staffRemoval(next.transactions, new Set([t.id])) as Set<string>).size).toBe(2);
    expect(alreadyBooked(next.transactions, cashLegs, { date: '2027-01-05', amount: 40000, accountId: 'acc-hdfc', dir: 'out' }, new Set())).toBeTruthy();
  });
});

describe('bought with their own money', () => {
  const claim = claimsOf(S.transactions, rohan.id)[0];
  const back = (s: AppState, amount: number) => add(s, payBackEntries(s, { folderId: rohan.id, claimId: '', amount, accountId: 'acc-hdfc', date: '2027-01-06', utr: '', remarks: '' }));
  it('is an expense once, moves no bank account, and is paid back in parts', () => {
    expect(claim.left).toBe(2400);
    const half = back(S, 1000);
    expect([balance(S) - balance(half), spend(half) - spend(S), claimLeft(half.transactions, claim.t.id)]).toEqual([1000, 0, 1400]);
    expect(claimLeft(back(half, 1400).transactions, claim.t.id)).toBe(0);
    expect(() => back(half, 1500)).toThrow(/Only/);
  });
  it('can not be deleted or made smaller than what was paid back', () => {
    const half = back(S, 1000);
    expect(staffRemoval(half.transactions, new Set([claim.t.id]))).toMatch(/already paid back/);
    expect(staffEditProblem(half.transactions, claim.t, { ...claim.t, amount: 900 })).toMatch(/can not be less/);
    expect(staffEditProblem(half.transactions, claim.t, { ...claim.t, amount: 1200 })).toBeNull();
  });
  it('is offered for a bank line of its own company only', () => {
    expect(targetsFor(S, 'employee-paid-back', 'acc-hdfc')).toHaveLength(1);
    expect(targetsFor(S, 'employee-paid-back', 'acc-sbi')).toHaveLength(0);
  });
});

it('bonus is an expense; roles without access see the total but not whose it is', () => {
  const next = add(S, extraEntry(S, { folderId: rohan.id, pay: 'Bonus', amount: 5000, accountId: 'acc-hdfc', date: '2027-01-07', utr: '', remarks: 'Diwali' }));
  expect(spend(next) - spend(S)).toBe(5000);
  const seen = hidePay(next);
  expect(spend(seen)).toBe(spend(next));
  expect(JSON.stringify([seen.transactions, seen.folders])).not.toMatch(/Diwali|"salaries":\[/);
  expect(isStaff(seen, seen.folders.find((f) => f.id === rohan.id)!)).toBe(true);
});
