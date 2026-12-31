/** Turns what someone filled in for an employee into entries. A returned sentence says why it can not be saved. */
import type { AppState, StaffPay, Transaction } from '../types/finance';
import { formatINR, formatMonthLabel } from '../utils/format';
import { gstInside, round2 } from './ledger';
import { claimLeft, claimsOf, emisFor, loansOf, spread } from './staff';
import { loanLeft } from './loanMath';

/** The bill or slip kept with an entry. */
export interface Proof {
  attachmentName?: string;
  attachmentId?: string;
}
export type NewEntry = Omit<Transaction, 'id' | 'txnCode' | 'updatedBy' | 'seq'>;
type Books = Pick<AppState, 'folders' | 'transactions' | 'employeeLoans' | 'accounts'>;

const proofOf = (i: Proof): Proof => ({ attachmentName: i.attachmentName, attachmentId: i.attachmentId });
const isDate = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d);
const money = (n: number) => (Number.isFinite(n) ? round2(n) : 0);
/** Company pay leaves a bank or cash account of that same company. */
const payer = (s: Books, accountId: string, companyId: string): string | null => {
  const a = s.accounts.find((x) => x.id === accountId);
  if (!a) return 'Choose the account this is paid from';
  if (a.companyId !== companyId) return `${a.displayName} belongs to another company`;
  return a.type === 'Corporate Card' ? 'Choose a bank or cash account' : null;
};

export interface SalaryRow {
  folderId: string;
  /** The full salary, before the EMI is kept back. */
  salary: number;
  emi: number;
  /** Pay back everything they are owed for company purchases along with it. */
  claims: boolean;
}
export interface SalaryInput extends Proof {
  companyId: string;
  accountId: string;
  date: string;
  month: string;
  utr: string;
  remarks: string;
  rows: SalaryRow[];
}

/** One salary is one payment from the bank, and up to three things in the books: the salary, the EMI kept back, and money given back. */
export function salaryEntries(s: Books, i: SalaryInput, newId: () => string): NewEntry[] | string {
  if (!/^\d{4}-\d{2}$/.test(i.month)) return 'Choose the salary month';
  if (!isDate(i.date)) return 'Enter a date';
  if (!i.rows.length) return 'Choose at least one employee';
  const no = payer(s, i.accountId, i.companyId);
  if (no) return no;
  const label = formatMonthLabel(i.month);
  const out: NewEntry[] = [];
  for (const r of i.rows) {
    const f = s.folders.find((x) => x.id === r.folderId);
    if (!f || f.companyId !== i.companyId) return 'That employee is not in this company';
    const salary = money(r.salary);
    const emi = money(r.emi);
    if (!(salary > 0)) return `${f.name}: enter the salary`;
    if (emi < 0) return `${f.name}: EMI can not be negative`;
    if (emi > salary) return `${f.name}: EMI is more than the salary`;
    const base = { date: i.date, companyId: i.companyId, party: f.name, folderId: f.id, accountId: i.accountId, utr: i.utr.trim(), payId: newId(), staffMonth: i.month };
    out.push({ ...base, type: 'Expense', staffPay: 'Salary', ...proofOf(i), amount: salary, remarks: i.remarks.trim() || `Salary for ${label}` });
    if (emi > 0) {
      // The loans that are due this month come first; a higher amount goes on to the others.
      const due = emisFor(s, f, i.month);
      const open = loansOf(s, f).filter((l) => l.status === 'Active');
      const { parts, over } = spread([...due.map((d) => ({ loan: d.loan, left: d.amount })), ...open.map((l) => ({ loan: l, left: round2(loanLeft(l) - (due.find((d) => d.loan.id === l.id)?.amount || 0)) }))], emi);
      if (over > 0) return `${f.name} has only ${formatINR(round2(emi - over))} left to recover`;
      const byLoan = new Map<string, number>();
      for (const p of parts) byLoan.set(p.row.loan.id, round2((byLoan.get(p.row.loan.id) || 0) + p.amount));
      for (const [loanId, amount] of byLoan) out.push({ ...base, type: 'Employee Loan', loanAction: 'recovery', loanId, channel: 'Payroll Salary Deduction', amount, remarks: `${open.find((l) => l.id === loanId)?.code} — EMI from ${label} salary` });
    }
    if (r.claims) for (const c of claimsOf(s.transactions, f.id)) if (c.left > 0) out.push({ ...base, staffMonth: undefined, type: 'Reimbursement', claimId: c.t.id, amount: c.left, remarks: `Paid back for ${c.t.party}, with ${label} salary` });
  }
  return out;
}

export interface ExtraInput extends Proof {
  folderId: string;
  /** Left out for an expense in a subfolder added by name. */
  pay?: Exclude<StaffPay, 'Salary'>;
  subId?: string;
  /** GST inside the amount, for such an expense. */
  gstRate?: number;
  amount: number;
  accountId: string;
  date: string;
  utr: string;
  remarks: string;
}
export function extraEntry(s: Books, i: ExtraInput): NewEntry | string {
  const f = s.folders.find((x) => x.id === i.folderId);
  if (!f) return 'Choose the employee';
  const sub = i.pay ? undefined : f.subs?.find((x) => x.id === i.subId);
  if (!i.pay && !sub) return 'Choose the subfolder';
  if (!(money(i.amount) > 0)) return 'Enter an amount above zero';
  if (!isDate(i.date)) return 'Enter a date';
  return payer(s, i.accountId, f.companyId) || { date: i.date, companyId: f.companyId, party: f.name, folderId: f.id, accountId: i.accountId, type: 'Expense', staffPay: i.pay, subId: sub?.id, ...(sub && i.gstRate ? { gstInclusive: true, gstRate: i.gstRate, gstAmount: gstInside(money(i.amount), i.gstRate) } : {}), ...proofOf(i), amount: money(i.amount), utr: i.utr.trim(), remarks: i.remarks.trim() || i.pay || sub!.name };
}

export interface PayBackInput extends Proof {
  folderId: string;
  /** One expense, or '' for all of them, oldest first. */
  claimId: string;
  amount: number;
  accountId: string;
  date: string;
  utr: string;
  remarks: string;
}
export function payBackEntries(s: Books, i: PayBackInput): NewEntry[] | string {
  const f = s.folders.find((x) => x.id === i.folderId);
  if (!f) return 'Choose the employee';
  if (!(money(i.amount) > 0)) return 'Enter an amount above zero';
  if (!isDate(i.date)) return 'Enter a date';
  const no = payer(s, i.accountId, f.companyId);
  if (no) return no;
  const { parts, over } = spread(claimsOf(s.transactions, f.id).filter((c) => c.left > 0 && (!i.claimId || c.t.id === i.claimId)), money(i.amount));
  if (over > 0) return `Only ${formatINR(round2(money(i.amount) - over))} is left to pay back`;
  return parts.map(({ row, amount }) => ({ date: i.date, companyId: f.companyId, party: f.name, folderId: f.id, accountId: i.accountId, type: 'Reimbursement', claimId: row.t.id, ...proofOf(i), amount, utr: i.utr.trim(), remarks: i.remarks.trim() || `Paid back for ${row.t.party}` }));
}

/** Why these entries can not simply be deleted, and what has to go with them. */
export function staffRemoval(list: Transaction[], ids: Set<string>): Set<string> | string {
  const all = new Set(ids);
  // The EMI was never received by itself: without the salary it was cut from, it did not happen.
  for (const t of list) if (ids.has(t.id) && t.staffPay === 'Salary' && t.payId) for (const x of list) if (x.payId === t.payId) all.add(x.id);
  const stuck = list.find((t) => t.claimId && all.has(t.claimId) && !all.has(t.id));
  if (stuck) return `${list.find((t) => t.id === stuck.claimId)?.txnCode} is already paid back in ${stuck.txnCode}. Delete ${stuck.txnCode} first.`;
  return all;
}

/** Checks an edited entry against the rest of the employee's account. */
export function staffEditProblem(list: Transaction[], was: Transaction, next: Transaction): string | null {
  if (was.paidById) {
    const back = round2(was.amount - claimLeft(list, was.id));
    if (next.amount < back) return `${formatINR(back)} is already paid back for this, so it can not be less`;
  }
  if (next.claimId && next.amount > claimLeft(list, next.claimId, was.id) + 0.005) return `Only ${formatINR(claimLeft(list, next.claimId, was.id))} is left to pay back`;
  return null;
}

/** What the bank statement shows for a salary: the salary, less the EMI, plus what was given back with it. */
export const netOfPay = (list: Transaction[], t: Transaction): number =>
  round2(list.filter((x) => x.payId === t.payId).reduce((n, x) => n + (x.type === 'Employee Loan' ? -x.amount : x.amount), 0));

