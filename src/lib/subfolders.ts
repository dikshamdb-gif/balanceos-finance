/**
 * The subfolders of an employee. The usual ones are always there and are worked out from the kind of entry;
 * others can be added by name and hold ordinary expenses.
 */
import type { AppState, FolderItem, SubFolder, Transaction } from '../types/finance';
import { round2 } from './ledger';
import { loanLeft } from './loanMath';
import { facilitiesOf, isStaff, loansOf, standing, tabOf } from './staff';
import { same } from './parties';

export type Usual = 'salary' | 'loan' | 'lend' | 'borrow' | 'claim';
export const USUAL: Array<{ id: Usual; name: string }> = [
  { id: 'salary', name: 'Salary' },
  { id: 'loan', name: 'Employee Loan' },
  { id: 'lend', name: 'Lend' },
  { id: 'borrow', name: 'Borrow' },
  { id: 'claim', name: 'Reimbursement' },
];
export type EntryKind = 'salary' | 'bonus' | 'compensation' | 'claim' | 'payback' | 'loan' | 'loan-back' | 'lend' | 'lend-back' | 'borrow' | 'borrow-back' | 'own';
export type Need = 'employeeLoans' | 'transactions' | 'borrowLend';
export const NEEDS: Record<EntryKind, Need> = { salary: 'employeeLoans', bonus: 'employeeLoans', compensation: 'employeeLoans', loan: 'employeeLoans', 'loan-back': 'employeeLoans', claim: 'transactions', payback: 'transactions', own: 'transactions', lend: 'borrowLend', 'lend-back': 'borrowLend', borrow: 'borrowLend', 'borrow-back': 'borrowLend' };

/** One line in a name search: "Rohan – Salary". */
export interface SubChoice {
  kind: EntryKind;
  subId?: string;
  label: string;
  /** What is open there now, in rupees. */
  open?: number;
}

type Books = Pick<AppState, 'folders' | 'tags' | 'transactions' | 'employeeLoans' | 'facilities' | 'loanPolicy'>;

export const subOf = (folders: FolderItem[], t: Pick<Transaction, 'folderId' | 'subId'>): SubFolder | undefined => (t.subId ? folders.find((f) => f.id === t.folderId)?.subs?.find((x) => x.id === t.subId) : undefined);

/** The subfolder an entry sits in: a usual one, one added by name, or 'all' when nobody has sorted it. Bonus sits with the salary. */
export const placeOf = (f: FolderItem, t: Transaction): string => {
  if (t.folderId === f.id && t.subId && f.subs?.some((x) => x.id === t.subId)) return t.subId;
  const tab = tabOf(t);
  return tab === 'extra' ? 'salary' : tab;
};

export function placeName(s: Pick<AppState, 'folders' | 'tags' | 'employeeLoans'>, t: Transaction): string {
  const f = s.folders.find((x) => x.id === (t.paidById || t.folderId));
  if (!f || !isStaff(s, f)) return '';
  const at = placeOf(f, t);
  return f.subs?.find((x) => x.id === at)?.name || USUAL.find((x) => x.id === at)?.name || '';
}

/** What can be recorded about an employee: money going out, coming in, or both. Paying back is offered only while something is open. */
export function subChoices(s: Books, f: FolderItem, dir: 'in' | 'out' | 'any', can: (k: Need) => boolean): SubChoice[] {
  if (!isStaff(s, f)) return [];
  const now = standing(s, f);
  const lent = round2(loansOf(s, f).reduce((n, l) => n + loanLeft(l), 0));
  const out = round2(facilitiesOf(s, f, 'Lending').reduce((n, x) => n + loanLeft(x), 0));
  const rows: Array<SubChoice & { dir: 'in' | 'out'; off?: boolean }> = [
    { kind: 'salary', label: 'Salary', dir: 'out' },
    { kind: 'bonus', label: 'Bonus', dir: 'out' },
    { kind: 'compensation', label: 'Compensation', dir: 'out' },
    { kind: 'loan', label: 'Employee Loan', dir: 'out' },
    { kind: 'loan-back', label: 'Loan Returned', open: lent, dir: 'in', off: !lent },
    { kind: 'lend', label: 'Lend', dir: 'out', off: s.loanPolicy.employeeLoanOnly },
    { kind: 'lend-back', label: 'Lend Returned', open: out, dir: 'in', off: !out },
    { kind: 'borrow', label: 'Borrow', dir: 'in' },
    { kind: 'borrow-back', label: 'Return Borrowed', open: now.borrowed, dir: 'out', off: !now.borrowed },
    { kind: 'claim', label: 'Reimbursement', dir: 'out' },
    { kind: 'payback', label: 'Pay Reimbursement', open: now.claims, dir: 'out', off: !now.claims },
    ...(f.subs || []).map((x) => ({ kind: 'own' as const, subId: x.id, label: x.name, dir: 'out' as const })),
  ];
  return rows.filter((x) => !x.off && (dir === 'any' || x.dir === dir) && can(NEEDS[x.kind])).map(({ dir: _, off: __, ...x }) => x);
}

/** "rohan", "rohan sal" and "Rohan – Salary" all find it; any order, any dash. */
export const finds = (q: string, name: string, label = '') => {
  const text = `${name} ${label}`.toLowerCase();
  return q.toLowerCase().split(/[\s–—-]+/).filter(Boolean).every((w) => text.includes(w));
};

/** Adds or renames a subfolder. A returned sentence says why it can not be saved. */
export function withSub(f: FolderItem, name: string, id: string): FolderItem | string {
  const clean = name.trim();
  if (!clean) return 'Enter a name';
  if ([...USUAL, ...(f.subs || [])].some((x) => x.id !== id && same(x.name, clean)) || same(clean, 'All')) return `${f.name} already has a subfolder named "${clean}"`;
  const known = f.subs?.some((x) => x.id === id);
  return { ...f, subs: known ? f.subs!.map((x) => (x.id === id ? { ...x, name: clean } : x)) : [...(f.subs || []), { id, name: clean }] };
}
export function withoutSub(f: FolderItem, id: string, list: Transaction[]): FolderItem | string {
  const n = list.filter((t) => t.folderId === f.id && t.subId === id).length;
  if (n) return `This subfolder has ${n} ${n > 1 ? 'entries' : 'entry'}. Move ${n > 1 ? 'them' : 'it'} first, with Edit on the entry.`;
  return { ...f, subs: f.subs?.filter((x) => x.id !== id) };
}
