/** The full record of one kind of dealing with an employee: what was given, what came back, what is left, and what was left after each entry. */
import type { AppState, FolderItem, Transaction } from '../types/finance';
import { round2 } from './ledger';
import { loanInterest, loanLeft, loanTotal } from './loanMath';
import { claimsOf, facilitiesOf, loansOf } from './staff';

export interface Book {
  active: number;
  closed: number;
  /** Interest included. */
  given: number;
  interest: number;
  back: number;
  left: number;
  /** Entry id → what was left once it was made. */
  after: Map<string, number>;
}
type Books = Pick<AppState, 'transactions' | 'employeeLoans' | 'facilities'>;

export function bookOf(s: Books, f: FolderItem, kind: 'loan' | 'borrow' | 'claim'): Book {
  const claims = kind === 'claim' ? claimsOf(s.transactions, f.id) : [];
  const loans = kind === 'claim' ? [] : kind === 'loan' ? [...loansOf(s, f), ...facilitiesOf(s, f, 'Lending')] : facilitiesOf(s, f, 'Borrowing');
  const rows = [...loans.map((l) => ({ id: l.id, total: loanTotal(l), left: loanLeft(l) })), ...claims.map((c) => ({ id: c.t.id, total: c.t.amount, left: c.left }))];
  const sum = (list: number[]) => list.reduce((n, x) => round2(n + x), 0);
  const total = new Map(rows.map((r) => [r.id, r.total]));

  /** How much an entry moved the balance: up when money was given, down when it came back. */
  const move = (t: Transaction): number | undefined => {
    if (kind === 'claim') return t.paidById === f.id ? t.amount : t.claimId && total.has(t.claimId) ? -t.amount : undefined;
    const id = t.loanId || t.facilityId || '';
    if (!total.has(id)) return undefined;
    return t.loanAction === 'disburse' || t.facilityAction === 'create' ? total.get(id)! : -t.amount;
  };
  const moves = s.transactions.flatMap((t) => {
    const by = move(t);
    return by === undefined ? [] : [{ t, by }];
  });
  // Newest first, walking back from what is left today. On one day, giving comes before paying back.
  moves.sort((a, b) => b.t.date.localeCompare(a.t.date) || (b.t.seq || 0) - (a.t.seq || 0) || a.by - b.by);
  const left = sum(rows.map((r) => r.left));
  const after = new Map<string, number>();
  let at = left;
  for (const m of moves) {
    after.set(m.t.id, Math.max(0, at));
    at = round2(at - m.by);
  }
  const given = sum(rows.map((r) => r.total));
  const active = rows.filter((r) => r.left > 0).length;
  return { active, closed: rows.length - active, given, interest: sum(loans.map(loanInterest)), back: round2(given - left), left, after };
}
