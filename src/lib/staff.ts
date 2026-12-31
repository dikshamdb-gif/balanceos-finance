/**
 * One employee's account with the company, worked out from the entries. Salary, bonus and compensation are expenses.
 * A loan is money the employee owes. A borrowing, or something they bought for the company, is money the company owes.
 */
import type { AppState, BorrowLendFacility, EmployeeLoan, FolderItem, SalaryStep, StaffPay, Transaction } from '../types/finance';
import { addMonths, round2 } from './ledger';
import { loanLeft } from './loanMath';
import { same, tagFor } from './parties';

export const STAFF_PAY: StaffPay[] = ['Salary', 'Bonus', 'Compensation'];
type Books = Pick<AppState, 'folders' | 'tags' | 'transactions' | 'employeeLoans' | 'facilities'>;

export const isStaff = (s: Pick<AppState, 'tags' | 'employeeLoans'>, f: FolderItem): boolean => {
  const tag = tagFor(s.tags, 'employee');
  return Boolean((tag && f.tagId === tag) || f.salaries?.length || s.employeeLoans.some((l) => l.companyId === f.companyId && same(l.employeeName, f.name)));
};

/** An employee gets an Employee Loan, not a lending, while Settings say so. Returns why lending is refused. */
export function lendRefusal(s: Pick<AppState, 'folders' | 'tags' | 'employeeLoans' | 'loanPolicy'>, name: string, companyId: string): string {
  const f = s.loanPolicy.employeeLoanOnly ? s.folders.find((x) => x.companyId === companyId && same(x.name, name)) : undefined;
  return f && isStaff(s, f) ? `${f.name} is an employee, so give an Employee Loan. Lending to employees is off in Settings, Loan Policy.` : '';
}

/* ---------- Salary ---------- */

/** The monthly salary for a month. A change never reaches the months before it. */
export const salaryFor = (f: Pick<FolderItem, 'salaries'>, month: string): number =>
  [...(f.salaries || [])].filter((x) => x.from <= month).sort((a, b) => b.from.localeCompare(a.from))[0]?.amount || 0;

/** Puts a change in its place; a second one for the same month replaces the first. */
export const withSalary = (steps: SalaryStep[] | undefined, step: SalaryStep): SalaryStep[] =>
  [...(steps || []).filter((x) => x.from !== step.from), step].sort((a, b) => a.from.localeCompare(b.from));

export const salaryPaid = (s: Pick<AppState, 'transactions'>, folderId: string, month: string): number =>
  round2(s.transactions.filter((t) => t.staffPay === 'Salary' && t.folderId === folderId && t.staffMonth === month).reduce((n, t) => n + t.amount, 0));

/* ---------- Loans ---------- */

export const loansOf = (s: Pick<AppState, 'employeeLoans'>, f: FolderItem): EmployeeLoan[] => s.employeeLoans.filter((l) => l.companyId === f.companyId && same(l.employeeName, f.name));
export const facilitiesOf = (s: Pick<AppState, 'facilities'>, f: FolderItem, nature: 'Borrowing' | 'Lending'): BorrowLendFacility[] => s.facilities.filter((x) => x.nature === nature && x.companyId === f.companyId && same(x.partyName, f.name));

export const firstDeduction = (l: Pick<EmployeeLoan, 'deductFrom' | 'disbursementDate'>): string => l.deductFrom || addMonths(`${l.disbursementDate.slice(0, 7)}-01`, 1).slice(0, 7);

/** The EMI to cut from a month's salary, loan by loan. Nothing before the start month, and nothing twice. */
export function emisFor(s: Pick<AppState, 'employeeLoans' | 'transactions'>, f: FolderItem, month: string): Array<{ loan: EmployeeLoan; amount: number }> {
  return loansOf(s, f)
    .filter((l) => l.status === 'Active' && /payroll/i.test(l.recoveryMode) && firstDeduction(l) <= month)
    .filter((l) => !s.transactions.some((t) => t.loanId === l.id && t.loanAction === 'recovery' && (t.staffMonth || t.date.slice(0, 7)) === month))
    .map((loan) => ({ loan, amount: round2(Math.min(loanLeft(loan), loan.installmentAmount || loanLeft(loan))) }))
    .sort((a, b) => a.loan.disbursementDate.localeCompare(b.loan.disbursementDate));
}

/** Spreads one amount over several open balances, first come first served. What does not fit is left over. */
export function spread<T extends { left: number }>(rows: T[], amount: number): { parts: Array<{ row: T; amount: number }>; over: number } {
  let rest = round2(amount);
  const parts = rows.flatMap((row) => {
    const take = round2(Math.min(row.left, rest));
    rest = round2(rest - take);
    return take > 0 ? [{ row, amount: take }] : [];
  });
  return { parts, over: rest };
}

/* ---------- Bought with their own money ---------- */

export interface Claim {
  t: Transaction;
  paid: number;
  left: number;
}
const repaid = (list: Transaction[], id: string, not?: string) => round2(list.filter((t) => t.claimId === id && t.id !== not).reduce((n, t) => n + t.amount, 0));
/** What is still owed for one expense, leaving out the repayment `not`. */
export const claimLeft = (list: Transaction[], id: string, not?: string): number => {
  const t = list.find((x) => x.id === id);
  return t ? Math.max(0, round2(t.amount - repaid(list, id, not))) : 0;
};
/** Oldest first, so the oldest is paid back first. */
export const claimsOf = (list: Transaction[], folderId?: string): Claim[] =>
  list
    .filter((t) => t.paidById && (!folderId || t.paidById === folderId))
    .map((t) => ({ t, paid: repaid(list, t.id), left: claimLeft(list, t.id) }))
    .sort((a, b) => a.t.date.localeCompare(b.t.date) || (a.t.seq || 0) - (b.t.seq || 0));

/* ---------- The folder ---------- */

export type StaffTab = 'all' | 'salary' | 'extra' | 'loan' | 'lend' | 'borrow' | 'claim';
/** The tab an entry belongs to. 'all' is for entries nobody has sorted yet. */
export function tabOf(t: Transaction): StaffTab {
  if (t.paidById || t.type === 'Reimbursement') return 'claim';
  if (t.staffPay) return t.staffPay === 'Salary' ? 'salary' : 'extra';
  if (t.type === 'Employee Loan') return 'loan';
  if (t.type === 'Lend') return 'lend';
  if (t.type === 'Borrow') return 'borrow';
  return 'all';
}

export const entriesOf = (list: Transaction[], folderId: string): Transaction[] => list.filter((t) => t.folderId === folderId || t.paidById === folderId);

/** What each side owes the other. The two are never set off against each other. */
export function standing(s: Books, f: FolderItem) {
  const left = (rows: Array<EmployeeLoan | BorrowLendFacility>) => round2(rows.reduce((n, x) => n + loanLeft(x), 0));
  const loans = round2(left(loansOf(s, f)) + left(facilitiesOf(s, f, 'Lending')));
  const borrowed = left(facilitiesOf(s, f, 'Borrowing'));
  const claims = round2(claimsOf(s.transactions, f.id).reduce((n, c) => n + c.left, 0));
  return { owesUs: loans, weOwe: round2(borrowed + claims), borrowed, claims };
}

/** For roles that may not see pay: totals stay right, but whose pay it was and how much each earns is not shown. */
export function hidePay(s: AppState): AppState {
  if (!s.transactions.some((t) => t.staffPay) && !s.folders.some((f) => f.salaries)) return s;
  return {
    ...s,
    transactions: s.transactions.map((t) => (t.staffPay ? { ...t, party: 'Employee pay', remarks: 'Not visible to your role', folderId: undefined, utr: '', staffMonth: undefined, attachmentId: undefined, attachmentName: undefined, payId: undefined } : t.payId ? { ...t, payId: undefined } : t)),
    folders: s.folders.map((f) => (f.salaries ? { ...f, salaries: undefined } : f)),
  };
}
