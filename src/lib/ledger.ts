/**
 * Pure ledger rules. Balances, invoice payments, loan recoveries and facility
 * settlements are never stored: they are always worked out from the recorded
 * transactions, so adding, editing, deleting or syncing an entry from another
 * device can not leave a stale total behind.
 */
import type {
  AppState,
  BankAccount,
  BorrowLendFacility,
  EmployeeLoan,
  Invoice,
  InvoiceStatus,
  Transaction,
} from '../types/finance';
import { todayISO } from '../utils/format';
import { splitInterest } from './loanMath';

export const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

/** Accounts a transaction takes money out of / puts money into. */
export function cashLegs(t: Transaction): Array<{ accountId: string; direction: 'in' | 'out'; amount: number }> {
  const main = (direction: 'in' | 'out') => [{ accountId: t.accountId, direction, amount: t.amount }];
  switch (t.type) {
    case 'Income':
      return main('in');
    case 'Expense':
      // Paid by an employee: no account of the company moved.
      return t.paidById ? [] : main('out');
    case 'Reimbursement':
    case 'Partner Withdraw':
      return main('out');
    case 'Employee Loan':
      return main(t.loanAction === 'disburse' ? 'out' : 'in');
    case 'Borrow':
      return main(t.facilityAction === 'create' ? 'in' : 'out');
    case 'Lend':
      return main(t.facilityAction === 'create' ? 'out' : 'in');
    case 'Transfer':
    case 'Inter-Company':
      return [
        ...main('out'),
        ...(t.toAccountId ? [{ accountId: t.toAccountId, direction: 'in' as const, amount: t.amount }] : []),
      ];
    default:
      return [];
  }
}

/** Signed effect on one account. For cards the balance is the amount used, so spending raises it. */
export function effectOn(account: Pick<BankAccount, 'id' | 'type'>, t: Transaction): number {
  let sum = 0;
  for (const leg of cashLegs(t)) {
    if (leg.accountId !== account.id) continue;
    const signed = leg.direction === 'in' ? leg.amount : -leg.amount;
    sum += account.type === 'Corporate Card' ? -signed : signed;
  }
  return sum;
}

/** How much of an invoice (in the invoice currency) a receipt settles. TDS kept back by the client counts as paid. */
export function settledByTxn(inv: Pick<Invoice, 'currency'>, t: Transaction): number {
  if (inv.currency === 'USD') {
    return t.foreignAmount ?? (t.exchangeRate ? round2(t.amount / t.exchangeRate) : 0);
  }
  return t.amount + (t.tdsAmount || 0);
}

/**
 * The bank amount after the TDS on a receipt is changed. A receipt that cleared the invoice still clears it:
 * more TDS means less in the bank. A part payment stays as typed while it fits.
 */
export function bankAfterTds(due: number, bank: number, oldTds: number, newTds: number): number {
  const rest = Math.max(0, round2(due - newTds));
  return bank + oldTds >= due - 0.5 ? rest : Math.min(bank, rest);
}

export function invoiceStatus(total: number, paid: number, dueDate: string, today = todayISO()): InvoiceStatus {
  if (paid >= total - 0.005) return 'Paid';
  if (dueDate < today) return 'Overdue';
  return paid > 0 ? 'Partially Paid' : 'Pending';
}

/** GST contained in a GST-inclusive amount. */
export function gstInside(gross: number, rate: number): number {
  return rate > 0 ? Math.round((gross * rate) / (100 + rate)) : 0;
}

export function addMonths(iso: string, months: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const last = new Date(y, m - 1 + months + 1, 0).getDate();
  const dt = new Date(y, m - 1 + months, Math.min(d, last));
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

export function nextCode(existing: string[], prefix: string, width: number): string {
  const max = existing.reduce((m, code) => {
    const n = code.startsWith(prefix) ? Number.parseInt(code.slice(prefix.length), 10) : NaN;
    return Number.isFinite(n) && n > m ? n : m;
  }, 0);
  return `${prefix}${String(max + 1).padStart(width, '0')}`;
}

export function byNewest(a: Transaction, b: Transaction): number {
  return b.date.localeCompare(a.date) || (b.seq || 0) - (a.seq || 0) || b.txnCode.localeCompare(a.txnCode);
}

/** Recomputes every derived figure from the stored records. */
export function derive(s: AppState): AppState {
  const transactions = splitInterest([...s.transactions].sort(byNewest), s.facilities, s.employeeLoans);
  const delta = new Map<string, { in: number; out: number }>();
  const byInvoice = new Map<string, Transaction[]>();
  const byLoan = new Map<string, Transaction[]>();
  const byFacility = new Map<string, Transaction[]>();
  const push = (m: Map<string, Transaction[]>, k: string | undefined, t: Transaction) => {
    if (!k) return;
    const list = m.get(k);
    if (list) list.push(t);
    else m.set(k, [t]);
  };
  for (const t of transactions) {
    for (const leg of cashLegs(t)) {
      const d = delta.get(leg.accountId) || { in: 0, out: 0 };
      d[leg.direction] += leg.amount;
      delta.set(leg.accountId, d);
    }
    if (t.type === 'Income') push(byInvoice, t.invoiceId, t);
    if (t.type === 'Employee Loan') push(byLoan, t.loanId, t);
    push(byFacility, t.facilityId, t);
  }

  const accounts = s.accounts.map((a) => {
    const d = delta.get(a.id) || { in: 0, out: 0 };
    const net = a.type === 'Corporate Card' ? d.out - d.in : d.in - d.out;
    return { ...a, balance: round2((a.openingBalance || 0) + net) };
  });

  const invoices = s.invoices.map((inv) => {
    const paid = round2((byInvoice.get(inv.id) || []).reduce((sum, t) => sum + settledByTxn(inv, t), 0));
    return { ...inv, paidAmount: paid, status: invoiceStatus(inv.totalAmount, paid, inv.dueDate) };
  });

  const employeeLoans = s.employeeLoans.map((l): EmployeeLoan => {
    const events = (byLoan.get(l.id) || [])
      .filter((t) => t.loanAction !== 'disburse')
      .map((t) => ({
        id: t.id,
        date: t.date,
        amount: t.amount,
        channel: t.channel || 'Recovery',
        accountId: t.accountId,
        utr: t.utr || '',
        remarks: t.remarks,
      }));
    const recoveredAmount = round2((l.openingRecovered || 0) + events.reduce((n, e) => n + e.amount, 0));
    return { ...l, events, recoveredAmount, status: recoveredAmount >= l.principalAmount + (l.interestAmount || 0) - 0.005 ? 'Closed' : 'Active' };
  });

  const facilities = s.facilities.map((f): BorrowLendFacility => {
    const rows = byFacility.get(f.id) || [];
    const events = rows.map((t) => ({
      id: t.id,
      date: t.date,
      amount: round2(t.amount - (t.interestComponent || 0)),
      interestComponent: t.interestComponent || 0,
      accountId: t.accountId,
      toAccountId: t.toAccountId,
      utr: t.utr || '',
      remarks: t.remarks,
      kind:
        t.facilityAction === 'create'
          ? f.nature === 'Inter-Company'
            ? ('Transfer' as const)
            : ('Disbursement' as const)
          : f.nature === 'Borrowing'
          ? ('Repayment' as const)
          : f.nature === 'Lending'
          ? ('Receipt' as const)
          : ('Settlement' as const),
    }));
    const settledAmount = round2(
      rows.filter((t) => t.facilityAction === 'event').reduce((n, t) => n + t.amount - (t.interestComponent || 0), 0)
    );
    return { ...f, events, settledAmount, status: settledAmount >= f.principalAmount - 0.005 ? 'Settled' : 'Active' };
  });

  const newestFirst = <T extends { at: string }>(rows: T[]) => [...rows].sort((a, b) => b.at.localeCompare(a.at));
  const inOrder = <T extends { id: string; seq?: number }>(rows: T[]) =>
    [...rows].sort((a, b) => (a.seq || 0) - (b.seq || 0) || a.id.localeCompare(b.id));

  return {
    ...s,
    transactions,
    companies: inOrder(s.companies),
    accounts: inOrder(accounts),
    invoices: invoices.sort((a, b) => b.date.localeCompare(a.date) || b.invoiceNo.localeCompare(a.invoiceNo)),
    employeeLoans: employeeLoans.sort((a, b) => b.disbursementDate.localeCompare(a.disbursementDate)),
    facilities: facilities.sort((a, b) => b.disbursementDate.localeCompare(a.disbursementDate)),
    withdrawals: [...s.withdrawals].sort((a, b) => b.date.localeCompare(a.date) || (b.seq || 0) - (a.seq || 0)),
    partners: inOrder(s.partners),
    tags: inOrder(s.tags),
    folders: inOrder(s.folders),
    users: inOrder(s.users),
    roles: inOrder(s.roles),
    notificationPreferences: inOrder(s.notificationPreferences),
    notifications: newestFirst(s.notifications),
    auditLogs: newestFirst(s.auditLogs),
  };
}

/** Receipts and payments with TDS added back: what the invoice or bill was worth. */
export const grossOf = (t: Transaction) => t.amount + (t.tdsAmount || 0);

/** First two GSTIN digits are the state: same state means CGST + SGST, otherwise IGST. */
export function gstSplit(gst: number, sellerGstin?: string, buyerGstin?: string) {
  const intra = Boolean(sellerGstin && buyerGstin && sellerGstin.slice(0, 2) === buyerGstin.slice(0, 2));
  if (!intra) return { igst: gst, cgst: 0, sgst: 0 };
  const half = round2(gst / 2);
  return { igst: 0, cgst: half, sgst: round2(gst - half) };
}

export const GSTIN_RE = /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
export const PAN_RE = /^[A-Z]{5}\d{4}[A-Z]$/;
export const TAN_RE = /^[A-Z]{4}\d{5}[A-Z]$/;
export const IFSC_RE = /^[A-Z]{4}0[A-Z0-9]{6}$/;

/* ---------- Financial periods ---------- */

/** 4 = April–March (India), 1 = calendar year. */
export const fyStartMonth = (cycle: string) => (/january/i.test(cycle) ? 1 : 4);

export function fyYearOf(iso: string, startMonth: number): number {
  const [y, m] = iso.split('-').map(Number);
  return m >= startMonth ? y : y - 1;
}

export function fyLabel(year: number, startMonth: number): string {
  return startMonth === 1 ? `CY ${year}` : `FY ${year}–${String((year + 1) % 100).padStart(2, '0')}`;
}

export function fyMonths(year: number, startMonth: number): string[] {
  return Array.from({ length: 12 }, (_, i) => {
    const d = new Date(year, startMonth - 1 + i, 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  });
}

/** period: 'all', 'fy:2026' or '2026-12'. */
export function inPeriod(iso: string, period: string, startMonth: number): boolean {
  if (period === 'all') return true;
  if (period.startsWith('fy:')) return fyYearOf(iso, startMonth) === Number(period.slice(3));
  return iso.startsWith(period);
}
