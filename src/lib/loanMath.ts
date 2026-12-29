/**
 * A loan is one figure: principal plus the interest agreed for it. Every payment brings that figure down,
 * and the loan is over when it reaches zero. The interest part of each payment is worked out here, in the
 * background, so interest never counts as money borrowed or lent.
 */
import type { BorrowLendFacility, EmployeeLoan, Transaction } from '../types/finance';

type Loan = BorrowLendFacility | EmployeeLoan;
const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

/** Interest that was entered by hand with each payment, before loans had one agreed amount. */
const interestInPayments = (l: Loan) => ('partyName' in l ? r2(l.events.reduce((n, e) => n + e.interestComponent, 0)) : 0);
export const loanInterest = (l: Loan) => l.interestAmount ?? interestInPayments(l);
export const loanTotal = (l: Loan) => r2(l.principalAmount + loanInterest(l));
export const loanPaid = (l: Loan) => ('partyName' in l ? r2(l.settledAmount + interestInPayments(l)) : l.recoveredAmount);
export const loanLeft = (l: Loan) => Math.max(0, r2(loanTotal(l) - loanPaid(l)));

/** Simple yearly interest for the whole duration. */
export const interestFor = (principal: number, ratePerYear: number, months: number) => r2((principal * ratePerYear * months) / 1200);

/** Interest worked out from a rate follows the principal; a fixed amount stays. */
export function interestAfter(l: Loan, principal: number): number | undefined {
  const fromRate = l.interestRate > 0 && l.interestAmount !== undefined && Math.abs(l.interestAmount - interestFor(l.principalAmount, l.interestRate, l.tenureMonths)) < 0.01;
  return fromRate ? interestFor(principal, l.interestRate, l.tenureMonths) : l.interestAmount;
}

/** Shares the agreed interest over the payments in proportion, so principal and interest reach zero together. */
export function splitInterest(transactions: Transaction[], facilities: BorrowLendFacility[], loans: EmployeeLoan[]): Transaction[] {
  const part = new Map<string, number>();
  const share = (rows: Transaction[], principal: number, interest: number, before = 0) => {
    const total = principal + interest;
    const upTo = (paid: number) => (total > 0 ? r2((Math.min(paid, total) * interest) / total) : 0);
    let paid = before;
    for (const t of [...rows].sort((a, b) => a.date.localeCompare(b.date) || (a.seq || 0) - (b.seq || 0) || a.txnCode.localeCompare(b.txnCode))) {
      part.set(t.id, r2(upTo(paid + t.amount) - upTo(paid)));
      paid = r2(paid + t.amount);
    }
  };
  for (const f of facilities) if (f.interestAmount !== undefined) share(transactions.filter((t) => t.facilityId === f.id && t.facilityAction === 'event'), f.principalAmount, f.interestAmount);
  for (const l of loans) if (l.interestAmount !== undefined) share(transactions.filter((t) => t.loanId === l.id && t.loanAction !== 'disburse'), l.principalAmount, l.interestAmount, l.openingRecovered || 0);
  if (!part.size) return transactions;
  return transactions.map((t) => {
    const p = part.get(t.id);
    return p === undefined || p === (t.interestComponent || 0) ? t : { ...t, interestComponent: p || undefined };
  });
}
