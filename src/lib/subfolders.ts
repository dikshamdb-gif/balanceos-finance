/**
 * The sub-folders of an employee. The usual ones are always there and are worked out from the kind of entry;
 * others can be added by name and hold ordinary expenses.
 */
import type { AppState, FolderItem, SubFolder, Transaction } from '../types/finance';
import { round2 } from './ledger';
import { loanLeft } from './loanMath';
import { isStaff, loansOf, standing, tabOf, type StaffTab } from './staff';
import { same } from './parties';

export const USUAL: Array<{ id: Exclude<StaffTab, 'all'>; name: string }> = [
  { id: 'salary', name: 'Salary' },
  { id: 'extra', name: 'Bonus & Extra' },
  { id: 'claim', name: 'Reimbursement' },
  { id: 'loan', name: 'Loan' },
  { id: 'borrow', name: 'Borrow' },
];
export type EntryKind = 'salary' | 'extra' | 'claim' | 'payback' | 'loan' | 'loan-back' | 'borrow' | 'borrow-back' | 'own';
export type Need = 'employeeLoans' | 'transactions' | 'borrowLend';
export const NEEDS: Record<EntryKind, Need> = { salary: 'employeeLoans', extra: 'employeeLoans', loan: 'employeeLoans', 'loan-back': 'employeeLoans', claim: 'transactions', payback: 'transactions', own: 'transactions', borrow: 'borrowLend', 'borrow-back': 'borrowLend' };

/** One line in a name search: "Rohan – Salary". */
export interface SubChoice {
  kind: EntryKind;
  subId?: string;
  label: string;
  /** What is open there now, in rupees. */
  open?: number;
}

type Books = Pick<AppState, 'folders' | 'tags' | 'transactions' | 'employeeLoans' | 'facilities'>;

export const subOf = (folders: FolderItem[], t: Pick<Transaction, 'folderId' | 'subId'>): SubFolder | undefined => (t.subId ? folders.find((f) => f.id === t.folderId)?.subs?.find((x) => x.id === t.subId) : undefined);

/** The sub-folder an entry sits in: a usual one, one added by name, or 'all' when nobody has sorted it. */
export const placeOf = (f: FolderItem, t: Transaction): string => (t.folderId === f.id && t.subId && f.subs?.some((x) => x.id === t.subId) ? t.subId : tabOf(t));

export function placeName(s: Pick<AppState, 'folders' | 'tags' | 'employeeLoans'>, t: Transaction): string {
  const f = s.folders.find((x) => x.id === (t.paidById || t.folderId));
  if (!f || !isStaff(s, f)) return '';
  const at = placeOf(f, t);
  return f.subs?.find((x) => x.id === at)?.name || USUAL.find((x) => x.id === at)?.name || '';
}

/** Where money going out to, or coming in from, an employee can be filed. Paying back is offered only while something is open. */
export function subChoices(s: Books, f: FolderItem, dir: 'in' | 'out', can: (k: Need) => boolean): SubChoice[] {
  if (!isStaff(s, f)) return [];
  const now = standing(s, f);
  const lent = round2(loansOf(s, f).reduce((n, l) => n + loanLeft(l), 0));
  const list: Array<SubChoice | false> =
    dir === 'in'
      ? [lent > 0 && { kind: 'loan-back', label: 'Loan Returned', open: lent }, { kind: 'borrow', label: 'Borrow' }]
      : [
          { kind: 'salary', label: 'Salary' },
          { kind: 'extra', label: 'Bonus & Extra' },
          { kind: 'claim', label: 'Reimbursement' },
          now.claims > 0 && { kind: 'payback', label: 'Pay Reimbursement', open: now.claims },
          { kind: 'loan', label: 'Loan' },
          now.borrowed > 0 && { kind: 'borrow-back', label: 'Return Borrowed', open: now.borrowed },
          ...(f.subs || []).map((x): SubChoice => ({ kind: 'own', subId: x.id, label: x.name })),
        ];
  return list.filter((x): x is SubChoice => Boolean(x) && can(NEEDS[(x as SubChoice).kind]));
}

/** "rohan", "rohan sal" and "Rohan – Salary" all find it; any order, any dash. */
export const finds = (q: string, name: string, label = '') => {
  const text = `${name} ${label}`.toLowerCase();
  return q.toLowerCase().split(/[\s–—-]+/).filter(Boolean).every((w) => text.includes(w));
};

/** Adds or renames a sub-folder. A returned sentence says why it can not be saved. */
export function withSub(f: FolderItem, name: string, id: string): FolderItem | string {
  const clean = name.trim();
  if (!clean) return 'Enter a name';
  if ([...USUAL, ...(f.subs || [])].some((x) => x.id !== id && same(x.name, clean)) || same(clean, 'All')) return `${f.name} already has a sub-folder named "${clean}"`;
  const known = f.subs?.some((x) => x.id === id);
  return { ...f, subs: known ? f.subs!.map((x) => (x.id === id ? { ...x, name: clean } : x)) : [...(f.subs || []), { id, name: clean }] };
}
export function withoutSub(f: FolderItem, id: string, list: Transaction[]): FolderItem | string {
  const n = list.filter((t) => t.folderId === f.id && t.subId === id).length;
  if (n) return `This sub-folder has ${n} ${n > 1 ? 'entries' : 'entry'}. Move ${n > 1 ? 'them' : 'it'} first, with Edit on the entry.`;
  return { ...f, subs: f.subs?.filter((x) => x.id !== id) };
}
