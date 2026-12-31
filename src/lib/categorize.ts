import { isOffered } from './features';
import type { AppState, FolderItem, PageId, StaffPay, Transaction } from '../types/finance';
import { cashLegs, derive } from './ledger';
import { loanLeft } from './loanMath';
import { drawRefusal } from './partners';
import { claimsOf, facilitiesOf, isStaff, loansOf } from './staff';
import type { SubChoice } from './subfolders';
import { netOfPay } from './staffPay';
import type { PartyKind } from './parties';

/** Everything a bank line can turn out to be. The direction is which way money moved in that bank account. */
export type BankKind =
  | 'expense' | 'transfer-out' | 'borrow-repay' | 'lend-new' | 'employee-new' | 'employee-paid-back' | 'withdraw' | 'inter-new-out' | 'inter-repay-out'
  | 'income' | 'transfer-in' | 'borrow-new' | 'lend-back' | 'employee-back' | 'inter-new-in' | 'inter-repay-in';

export interface BankChoice {
  kind: BankKind;
  /** Name, for kinds that need one. */
  party: string;
  /** Account, loan, facility or partner, for the other kinds. */
  target: string;
  /** GST % or months, as `extra` of the kind says. With an invoice: the TDS ₹ the client kept back. */
  extra: string;
  invoiceId: string;
  /** For an expense that is an employee's pay: which pay, and the month of a salary (the month of the entry when unset). */
  pay?: StaffPay;
  month?: string;
  /** For an expense in a subfolder added by name. */
  subId?: string;
}

interface KindInfo {
  label: string;
  dir: 'in' | 'out';
  page: PageId;
  saved: string;
  party?: PartyKind;
  pick?: 'account' | 'other-company' | 'facility' | 'loan' | 'partner' | 'claim';
  extra?: 'gst' | 'months';
}
export const KINDS: Record<BankKind, KindInfo> = {
  expense: { label: 'Expense', dir: 'out', page: 'transactions', saved: 'Expense saved', party: 'vendor', extra: 'gst' },
  'transfer-out': { label: 'Account Transfer', dir: 'out', page: 'banking', saved: 'Transfer saved in Banking', pick: 'account' },
  'borrow-repay': { label: 'Borrow Repayment', dir: 'out', page: 'borrow-lend', saved: 'Repayment saved in Borrow & Lend', pick: 'facility' },
  'lend-new': { label: 'Lend (New)', dir: 'out', page: 'borrow-lend', saved: 'Lending saved in Borrow & Lend', party: 'party', extra: 'months' },
  'employee-new': { label: 'Employee Loan Given', dir: 'out', page: 'employee-loans', saved: 'Loan saved in Employee Loans', party: 'employee', extra: 'months' },
  'employee-paid-back': { label: 'Paid Back to Employee', dir: 'out', page: 'transactions', saved: 'Saved in the employee folder', pick: 'claim' },
  withdraw: { label: 'Partner Withdrawal', dir: 'out', page: 'withdrawals', saved: 'Withdrawal saved in Withdrawals', pick: 'partner' },
  'inter-new-out': { label: 'Inter-Company Given', dir: 'out', page: 'borrow-lend', saved: 'Inter-company entry saved in Borrow & Lend', pick: 'other-company', extra: 'months' },
  'inter-repay-out': { label: 'Inter-Company Repayment', dir: 'out', page: 'borrow-lend', saved: 'Settlement saved in Borrow & Lend', pick: 'facility' },
  income: { label: 'Income', dir: 'in', page: 'transactions', saved: 'Income saved', party: 'client', extra: 'gst' },
  'transfer-in': { label: 'Account Transfer', dir: 'in', page: 'banking', saved: 'Transfer saved in Banking', pick: 'account' },
  'borrow-new': { label: 'Borrow (New)', dir: 'in', page: 'borrow-lend', saved: 'Borrowing saved in Borrow & Lend', party: 'party', extra: 'months' },
  'lend-back': { label: 'Lend Recovery', dir: 'in', page: 'borrow-lend', saved: 'Recovery saved in Borrow & Lend', pick: 'facility' },
  'employee-back': { label: 'Employee Loan Recovery', dir: 'in', page: 'employee-loans', saved: 'Recovery saved in Employee Loans', pick: 'loan' },
  'inter-new-in': { label: 'Inter-Company Received', dir: 'in', page: 'borrow-lend', saved: 'Inter-company entry saved in Borrow & Lend', pick: 'other-company', extra: 'months' },
  'inter-repay-in': { label: 'Inter-Company Recovery', dir: 'in', page: 'borrow-lend', saved: 'Settlement saved in Borrow & Lend', pick: 'facility' },
};
export const KIND_LIST = Object.keys(KINDS) as BankKind[];
export const startChoice = (kind: BankKind): BankChoice => ({ kind, party: '', target: '', extra: '', invoiceId: '' });
export const isReady = (c: BankChoice) => Boolean(KINDS[c.kind].party ? c.party.trim() : c.target);

/** What a bank line becomes when a subfolder of an employee is chosen for it. With several open loans it takes the first one the amount fits. */
export function choiceForSub(s: Pick<AppState, 'transactions' | 'employeeLoans' | 'facilities'>, f: FolderItem, sub: Pick<SubChoice, 'kind' | 'subId'>, amount: number): BankChoice {
  const named = (kind: BankKind, more: Partial<BankChoice> = {}): BankChoice => ({ ...startChoice(kind), party: f.name, ...more });
  const on = (kind: BankKind, rows: Array<{ id: string; left: number }>): BankChoice => {
    const open = rows.filter((x) => x.left > 0);
    return { ...startChoice(kind), target: (open.find((x) => x.left >= amount) || open[0])?.id || '' };
  };
  const loans = (rows: Array<Parameters<typeof loanLeft>[0]>) => rows.map((x) => ({ id: x.id, left: loanLeft(x) }));
  switch (sub.kind) {
    case 'salary':
      return named('expense', { pay: 'Salary' });
    case 'loan':
      return named('employee-new');
    case 'lend':
      return named('lend-new');
    case 'borrow':
      return named('borrow-new');
    case 'loan-back':
      return on('employee-back', loans(loansOf(s, f)));
    case 'lend-back':
      return on('lend-back', loans(facilitiesOf(s, f, 'Lending')));
    case 'borrow-back':
      return on('borrow-repay', loans(facilitiesOf(s, f, 'Borrowing')));
    case 'payback':
      return on('employee-paid-back', claimsOf(s.transactions, f.id).map((c) => ({ id: c.t.id, left: c.left })));
    default:
      return named('expense', { subId: sub.subId });
  }
}
/** The subfolder a choice stands for, as `kind` or the id of an added one. */
export const subOfChoice = (c: BankChoice): string => (c.kind === 'expense' ? (c.pay ? 'salary' : c.subId || '') : { 'employee-new': 'loan', 'lend-new': 'lend', 'borrow-new': 'borrow' }[c.kind as string] || '');

type Books = Pick<AppState, 'transactions' | 'folders' | 'accounts' | 'facilities' | 'employeeLoans' | 'partners' | 'companies' | 'users' | 'roles' | 'currentUser'>;
/** What the second box offers for a kind that points at an existing record of the account's company. `name` is what to look for in a narration; `keep` is the record already chosen. */
export function targetsFor(s: Books, kind: BankKind, accountId: string, keep = ''): Array<{ id: string; label: string; name: string; left?: number }> {
  const { pick } = KINDS[kind];
  const companyId = s.accounts.find((a) => a.id === accountId)?.companyId;
  const own = (x: { id: string; companyId: string }) => !companyId || x.companyId === companyId || x.id === keep;
  const money = (n: number) => `₹ ${n.toLocaleString('en-IN')} left`;
  if (pick === 'account' || pick === 'other-company')
    return s.accounts
      .filter((a) => !a.archived && isOffered(a) && a.id !== accountId && (pick === 'account' || (a.companyId !== companyId && a.type !== 'Corporate Card')))
      .map((a) => {
        const co = s.companies.find((c) => c.id === a.companyId)?.name || '';
        return { id: a.id, label: pick === 'other-company' ? `${co} — ${a.displayName}` : a.displayName, name: a.displayName };
      });
  if (pick === 'partner') return s.partners.filter((p) => p.id === keep || !drawRefusal(s, p)).map((p) => ({ id: p.id, label: p.name, name: p.name }));
  if (pick === 'claim')
    return claimsOf(s.transactions)
      .filter((c) => (c.left > 0 || c.t.id === keep) && own(c.t))
      .map((c) => {
        const name = s.folders.find((f) => f.id === c.t.paidById)?.name || 'Employee';
        return { id: c.t.id, label: `${name} — ${c.t.party} (${money(c.left)})`, name, left: c.left };
      });
  if (pick === 'loan') return s.employeeLoans.filter((l) => l.status === 'Active' && own(l)).map((l) => ({ id: l.id, label: `${l.employeeName} — ${l.code} (${money(loanLeft(l))})`, name: l.employeeName, left: loanLeft(l) }));
  if (pick === 'facility')
    return s.facilities
      .filter(
        (f) =>
          f.status === 'Active' &&
          (kind === 'borrow-repay' ? f.nature === 'Borrowing' && own(f) : kind === 'lend-back' ? f.nature === 'Lending' && own(f) : f.nature === 'Inter-Company' && (kind === 'inter-repay-out' ? f.toCompanyId : f.companyId) === companyId)
      )
      .map((f) => ({ id: f.id, label: `${f.partyName} — ${f.code} (${money(loanLeft(f))})`, name: f.partyName, left: loanLeft(f) }));
  return [];
}

const RAILS = /^(neft|imps|rtgs|upi|card|ach|nach|pos|atm|cash|chq|cheque|transfer|payment|bank)$/i;
/** The folder a narration talks about: its full name, or a part between slashes that starts the name ("Google Ads" → Google Ads India). */
export function partyIn(narration: string, folders: FolderItem[]): string {
  const text = narration.toLowerCase();
  const full = folders.filter((f) => f.name.length > 3 && text.includes(f.name.toLowerCase())).sort((a, b) => b.name.length - a.name.length)[0];
  if (full) return full.name;
  for (const part of text.split(/[/|]|\s-\s/).map((p) => p.trim())) {
    if (part.length < 6 || RAILS.test(part)) continue;
    const hits = folders.filter((f) => f.name.toLowerCase().startsWith(`${part} `));
    if (hits.length === 1) return hits[0].name;
  }
  return '';
}

/** A first guess from the narration. It is only shown, never booked by itself unless the other box could be filled too. */
export function suggest(s: Books & Pick<AppState, 'invoices' | 'tags'>, narration: string, dir: 'in' | 'out', accountId: string): BankChoice {
  const t = narration.toLowerCase();
  const companyId = s.accounts.find((a) => a.id === accountId)?.companyId;
  const mine = (x: { companyId: string }) => !companyId || x.companyId === companyId;
  const staff = /\b(employee|staff)\b/.test(t) && /\b(loan|advance|emi)\b/.test(t) && !/salary|reimburs/.test(t);
  const inv = dir === 'in' ? s.invoices.find((i) => mine(i) && i.status !== 'Paid' && i.invoiceNo.length > 4 && t.includes(i.invoiceNo.toLowerCase())) : undefined;
  if (inv) return { ...startChoice('income'), party: inv.client, invoiceId: inv.id };
  const own = /\b(self|own account|sweep)\b|transfer (to|from) .*(account|a\/c)|inter.?bank/.test(t);
  const has = (k: BankKind) => targetsFor(s, k, accountId).length > 0;
  const rules: Array<[boolean, BankKind]> =
    dir === 'out'
      ? [
          [staff, 'employee-new'],
          [/\bpartner\b|\bdrawings?\b/.test(t), 'withdraw'],
          [/inter.?company/.test(t), 'inter-new-out'],
          [own, 'transfer-out'],
          [/\b(loan|emi|borrow\w*)\b/.test(t) && !/employee|staff/.test(t), 'borrow-repay'],
        ]
      : [
          [staff, 'employee-back'],
          [/inter.?company/.test(t), 'inter-new-in'],
          [own, 'transfer-in'],
          [/\b(loan|lent|lending)\b.*\b(repay\w*|recover\w*|return\w*)\b/.test(t), 'lend-back'],
          [/\b(loan|funding|borrow\w*)\b|director|promoter/.test(t), 'borrow-new'],
        ];
  const kind = rules.find(([yes, k]) => yes && (!KINDS[k].pick || has(k)))?.[1] || (dir === 'out' ? 'expense' : 'income');
  const c = startChoice(kind);
  if (KINDS[kind].party) {
    const party = partyIn(narration, s.folders.filter(mine));
    const f = kind === 'expense' && /\b(salary|payroll|wages)\b/.test(t) ? s.folders.find((x) => mine(x) && x.name === party) : undefined;
    return { ...c, party, ...(f && isStaff(s, f) ? { pay: 'Salary' as const } : {}) };
  }
  const named = targetsFor(s, kind, accountId).filter((x) => x.name.length > 3 && t.includes(x.name.toLowerCase()));
  return named.length === 1 ? { ...c, target: named[0].id } : c;
}

const days = (a: string, b: string) => Math.abs(Date.parse(a) - Date.parse(b)) / 86400000;
/** The other bank's line for the same transfer, still waiting for a category. */
export const mirrorOf = (s: Pick<AppState, 'transactions'>, otherAccount: string, dir: 'in' | 'out', amount: number, date: string, notId?: string): Transaction | undefined =>
  s.transactions.find((t) => t.incomplete && t.id !== notId && t.accountId === otherAccount && t.type === (dir === 'out' ? 'Income' : 'Expense') && t.amount === amount && days(t.date, date) <= 3);

/** An entry already in the books, typed by hand or booked from the other bank's statement, that this line would repeat. */
export function alreadyBooked(list: Transaction[], legs: (t: Transaction) => Array<{ accountId: string; direction: 'in' | 'out'; amount: number }>, line: { accountId: string; dir: 'in' | 'out'; amount: number; date: string }, used: Set<string>): Transaction | undefined {
  return list.find(
    (t) =>
      !used.has(t.id) &&
      !t.importKey?.startsWith(`${line.accountId}|`) &&
      !t.mirror?.importKey?.startsWith(`${line.accountId}|`) &&
      days(t.date, line.date) <= (t.type === 'Transfer' || t.type === 'Inter-Company' ? 3 : 0) &&
      (legs(t).some((l) => l.accountId === line.accountId && l.direction === line.dir && l.amount === line.amount) ||
        // A salary leaves the bank as one amount, after the EMI.
        (t.staffPay === 'Salary' && Boolean(t.payId) && line.dir === 'out' && t.accountId === line.accountId && netOfPay(list, t) === line.amount))
  );
}

/** What an entry is now, in the same words the category list uses. */
export function kindOf(t: Transaction): BankKind {
  const opens = t.facilityAction === 'create';
  switch (t.type) {
    case 'Income':
      return 'income';
    case 'Transfer':
      return 'transfer-out';
    case 'Partner Withdraw':
      return 'withdraw';
    case 'Reimbursement':
      return 'employee-paid-back';
    case 'Employee Loan':
      return t.loanAction === 'disburse' ? 'employee-new' : 'employee-back';
    case 'Borrow':
      return opens ? 'borrow-new' : 'borrow-repay';
    case 'Lend':
      return opens ? 'lend-new' : 'lend-back';
    case 'Inter-Company':
      return opens ? 'inter-new-out' : 'inter-repay-out';
    default:
      return 'expense';
  }
}

/** Entries that only make sense because this one opened the loan. */
export const dependentsOf = (list: Transaction[], t: Transaction): Transaction[] =>
  t.facilityAction === 'create' ? list.filter((x) => x.id !== t.id && x.facilityId === t.facilityId) : t.loanAction === 'disburse' ? list.filter((x) => x.id !== t.id && x.loanId === t.loanId) : [];

/** The books without this entry and what it opened. Entries of a loan that disappears wait under Incomplete: their money still moved. */
export function detach(s: AppState, t: Transaction): AppState | string {
  const linked = dependentsOf(s.transactions, t);
  const stuck = linked.filter((x) => x.type === 'Inter-Company');
  if (stuck.length) return `Change or delete ${stuck.map((x) => x.txnCode).join(', ')} first: ${stuck.length > 1 ? 'they settle' : 'it settles'} this inter-company entry`;
  const ids = new Set(linked.map((x) => x.id));
  const rest = s.transactions
    .filter((x) => x.id !== t.id)
    .map((x): Transaction => {
      if (!ids.has(x.id)) return x;
      const into = cashLegs(x)[0]?.direction === 'in';
      const { id, txnCode, date, companyId, remarks, accountId, amount, utr, updatedBy, importKey, attachmentName, attachmentId, seq } = x;
      return { id, txnCode, date, companyId, remarks, accountId, amount, utr, updatedBy, importKey, attachmentName, attachmentId, seq, type: into ? 'Income' : 'Expense', party: '', incomplete: true, draftKind: into ? 'income' : 'expense' };
    });
  return derive({
    ...s,
    transactions: t.mirror ? [t.mirror, ...rest] : rest,
    facilities: t.facilityAction === 'create' ? s.facilities.filter((f) => f.id !== t.facilityId) : s.facilities,
    employeeLoans: t.loanAction === 'disburse' ? s.employeeLoans.filter((l) => l.id !== t.loanId) : s.employeeLoans,
    withdrawals: t.withdrawalId ? s.withdrawals.filter((w) => w.id !== t.withdrawalId) : s.withdrawals,
  });
}
