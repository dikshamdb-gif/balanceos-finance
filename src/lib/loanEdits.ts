/** Correcting a loan that is already in the books. The entry that opened it is kept in step, so balances follow. */
import type { AppState, BorrowLendFacility, EmployeeLoan, Transaction } from '../types/finance';
import { formatINR } from '../utils/format';
import { addMonths, round2 } from './ledger';

export type FacilityPatch = Pick<
  BorrowLendFacility,
  'partyName' | 'contactPhone' | 'accountId' | 'toAccountId' | 'principalAmount' | 'interestRate' | 'tenureMonths' | 'installmentAmount' | 'dueDay' | 'disbursementDate' | 'maturityDate' | 'utr' | 'purpose'
>;
export type LoanPatch = Pick<
  EmployeeLoan,
  'employeeName' | 'principalAmount' | 'openingRecovered' | 'interestRate' | 'tenureMonths' | 'installmentAmount' | 'recoveryMode' | 'disbursementAccountId' | 'disbursementDate' | 'expectedClosureDate' | 'purpose'
>;

const isDate = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d);
const shown = (d: string) => d.split('-').reverse().join('/');
const firstLater = (list: Transaction[]) => list.reduce((m, t) => (!m || t.date < m ? t.date : m), '');

/** The end date moves with the start date; one that was set by hand stays when only other things change. */
export const movedEnd = (oldStart: string, oldEnd: string, newStart: string, months: number) => (newStart === oldStart ? oldEnd : addMonths(newStart, months));

/** The entry that started a borrowing or lending. Money given later under the same record has its own entries. */
export const openerOf = (list: Transaction[], facilityId: string): Transaction | undefined =>
  list.filter((t) => t.facilityId === facilityId && t.facilityAction === 'create').sort((a, b) => a.date.localeCompare(b.date) || (a.seq || 0) - (b.seq || 0))[0];

export function editFacility(s: AppState, id: string, p: FacilityPatch, folderId?: string): AppState | string {
  const f = s.facilities.find((x) => x.id === id);
  if (!f) return 'That record no longer exists';
  const inter = f.nature === 'Inter-Company';
  const principalAmount = round2(p.principalAmount);
  if (!(principalAmount > 0)) return 'Enter an amount above zero';
  if (!isDate(p.disbursementDate)) return 'Enter a date';
  if (p.maturityDate < p.disbursementDate) return 'Maturity date is before the start date';
  if (!inter && !p.partyName.trim()) return 'Enter who this is with';
  const acc = s.accounts.find((a) => a.id === p.accountId);
  if (!acc) return 'Choose an account';
  if (inter && (!p.toAccountId || p.toAccountId === p.accountId)) return 'Choose two different accounts';
  if (principalAmount < f.settledAmount) return `${f.code} already has ${formatINR(f.settledAmount)} settled, so the amount can not be less`;
  const mine = s.transactions.filter((t) => t.facilityId === id);
  const opener = openerOf(mine, id);
  // Only the change goes on the first entry: a record can hold money given in several parts.
  const openingAmount = round2((opener?.amount || 0) + principalAmount - f.principalAmount);
  if (opener && !(openingAmount > 0)) return `${f.code} was given in parts. Edit or delete the later entries in Transactions first.`;
  const first = firstLater(mine.filter((t) => t.id !== opener?.id));
  if (first && p.disbursementDate > first) return `${f.code} already has an entry on ${shown(first)}, so it can not start later`;
  const partyName = inter ? f.partyName : p.partyName.trim();
  const companyId = inter ? f.companyId : acc.companyId || f.companyId;
  const purpose = p.purpose.trim();
  const next: BorrowLendFacility = { ...f, ...p, partyName, companyId, principalAmount, purpose, utr: p.utr.trim(), toAccountId: inter ? p.toAccountId : undefined };
  return {
    ...s,
    facilities: s.facilities.map((x) => (x.id === id ? next : x)),
    transactions: s.transactions.map((t): Transaction => {
      if (t.facilityId !== id) return t;
      const named = inter ? t : { ...t, party: partyName, folderId, companyId };
      if (t.id !== opener?.id) return named;
      return {
        ...named,
        date: p.disbursementDate,
        amount: openingAmount,
        accountId: p.accountId,
        toAccountId: next.toAccountId,
        utr: next.utr,
        remarks: purpose === f.purpose.trim() ? t.remarks : `${f.code} — ${purpose || `${f.nature} started`}`,
        updatedBy: s.currentUser.name,
      };
    }),
  };
}

export function editLoan(s: AppState, id: string, p: LoanPatch, folderId?: string): AppState | string {
  const l = s.employeeLoans.find((x) => x.id === id);
  if (!l) return 'That loan no longer exists';
  const principalAmount = round2(p.principalAmount);
  const mine = s.transactions.filter((t) => t.loanId === id);
  const opened = mine.some((t) => t.loanAction === 'disburse');
  const openingRecovered = opened ? l.openingRecovered : round2(p.openingRecovered);
  if (!p.employeeName.trim()) return 'Enter the employee name';
  if (!(principalAmount > 0)) return 'Enter an amount above zero';
  if (!isDate(p.disbursementDate)) return 'Enter a date';
  const acc = s.accounts.find((a) => a.id === p.disbursementAccountId);
  if (opened && !acc) return 'Choose the account the loan is paid from';
  if (openingRecovered < 0) return 'Outstanding amount is more than the loan';
  const recovered = round2(l.recoveredAmount - l.openingRecovered + openingRecovered);
  if (principalAmount < recovered) return `${l.code} has ${formatINR(recovered)} recovered, so the loan can not be less`;
  const first = firstLater(mine.filter((t) => t.loanAction !== 'disburse'));
  if (first && p.disbursementDate > first) return `${l.code} already has a recovery on ${shown(first)}, so it can not start later`;
  const employeeName = p.employeeName.trim();
  const companyId = acc?.companyId || l.companyId;
  const purpose = p.purpose.trim();
  return {
    ...s,
    employeeLoans: s.employeeLoans.map((x) => (x.id === id ? { ...x, ...p, employeeName, companyId, principalAmount, openingRecovered, purpose } : x)),
    transactions: s.transactions.map((t): Transaction => {
      if (t.loanId !== id) return t;
      const named = { ...t, party: employeeName, folderId, companyId };
      if (t.loanAction !== 'disburse') return named;
      return {
        ...named,
        date: p.disbursementDate,
        amount: principalAmount,
        accountId: p.disbursementAccountId,
        remarks: purpose === l.purpose.trim() ? t.remarks : `${l.code} — Loan disbursed${purpose ? ` (${purpose})` : ''}`,
        updatedBy: s.currentUser.name,
      };
    }),
  };
}

/** The companies a folder is used in: where it was made, and wherever its name has entries, invoices or loans. */
export function folderCompanies(s: Pick<AppState, 'folders' | 'transactions' | 'invoices' | 'facilities' | 'employeeLoans'>): Map<string, Set<string>> {
  const out = new Map(s.folders.map((f) => [f.id, new Set([f.companyId])]));
  const byName = new Map(s.folders.map((f) => [f.name.trim().toLowerCase(), f.id]));
  const add = (id: string | undefined, companyId: string) => id && out.get(id)?.add(companyId);
  const named = (name: string, companyId: string) => add(byName.get(name.trim().toLowerCase()), companyId);
  for (const t of s.transactions) add(t.folderId, t.companyId);
  for (const i of s.invoices) named(i.client, i.companyId);
  for (const l of s.employeeLoans) named(l.employeeName, l.companyId);
  for (const f of s.facilities) named(f.partyName, f.companyId);
  return out;
}
