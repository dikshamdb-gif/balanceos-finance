import type { AppState } from '../types/finance';
import { grossOf, inPeriod } from './ledger';

export type TaxKind = 'GST Output' | 'GST Input' | 'TDS Receivable' | 'TDS Payable';
export interface TaxEntry {
  id: string;
  date: string;
  code: string;
  party: string;
  details: string;
  kind: TaxKind;
  taxable: number;
  tax: number;
  rate: number;
  open: { page: 'transactions' | 'invoices'; id: string };
}

/**
 * GST on sales is due on the invoice, not on the payment, so output tax comes
 * from invoices plus receipts that have no invoice. Everything else follows
 * the entry itself.
 */
export function taxEntries(s: AppState, companyId: string): TaxEntry[] {
  const out: TaxEntry[] = [];
  const mine = (id: string) => companyId === 'all' || id === companyId;
  for (const i of s.invoices) {
    if (!mine(i.companyId) || !i.gstEnabled || !i.gstAmount || i.currency !== 'INR') continue;
    out.push({ id: `${i.id}-gst`, date: i.date, code: i.invoiceNo, party: i.client, details: 'Tax invoice', kind: 'GST Output', taxable: i.subtotal, tax: i.gstAmount, rate: i.gstRate, open: { page: 'invoices', id: i.id } });
  }
  for (const t of s.transactions) {
    if (!mine(t.companyId) || (t.type !== 'Income' && t.type !== 'Expense')) continue;
    const open = { page: 'transactions' as const, id: t.id };
    const taxable = grossOf(t) - (t.gstAmount || 0);
    const base = { date: t.date, code: t.txnCode, party: t.party || 'Not categorized', details: t.remarks, taxable, open };
    if (t.gstAmount && !(t.type === 'Income' && t.invoiceId)) out.push({ ...base, id: `${t.id}-gst`, kind: t.type === 'Income' ? 'GST Output' : 'GST Input', tax: t.gstAmount, rate: t.gstRate || 0 });
    if (t.tdsAmount) out.push({ ...base, id: `${t.id}-tds`, kind: t.type === 'Income' ? 'TDS Receivable' : 'TDS Payable', tax: t.tdsAmount, rate: t.tdsRate || Math.round((t.tdsAmount / Math.max(1, taxable)) * 1000) / 10 });
  }
  return out.sort((a, b) => b.date.localeCompare(a.date));
}

/** Income and spend without GST and before TDS: what the business really earned and used. */
export function profitAndLoss(s: AppState, companyId: string, period: string, start: number) {
  const income = new Map<string, number>();
  const expense = new Map<string, number>();
  const add = (m: Map<string, number>, k: string, v: number) => m.set(k, (m.get(k) || 0) + v);
  for (const t of s.transactions) {
    // Between own companies interest is income for one and a cost for the other; for the group it cancels out.
    if (t.type === 'Inter-Company' && t.interestComponent && companyId !== 'all' && inPeriod(t.date, period, start)) {
      const f = s.facilities.find((x) => x.id === t.facilityId);
      if (f?.companyId === companyId) add(income, 'Interest received', t.interestComponent);
      else if (f?.toCompanyId === companyId) add(expense, 'Interest paid', t.interestComponent);
    }
    if ((companyId !== 'all' && t.companyId !== companyId) || !inPeriod(t.date, period, start)) continue;
    const label = t.incomplete ? 'Not categorized' : t.staffPay ? (t.staffPay === 'Salary' ? 'Salaries' : 'Bonus & extra pay') : s.folders.find((f) => f.id === t.folderId)?.name || 'Other';
    if (t.type === 'Income') add(income, label, grossOf(t) - (t.gstAmount || 0));
    else if (t.type === 'Expense') add(expense, label, grossOf(t) - (t.gstAmount || 0));
    else if (t.interestComponent && t.type === 'Borrow') add(expense, 'Interest paid', t.interestComponent);
    else if (t.interestComponent && (t.type === 'Lend' || t.type === 'Employee Loan')) add(income, 'Interest received', t.interestComponent);
  }
  const list = (m: Map<string, number>) => [...m].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value);
  const total = (m: Map<string, number>) => [...m.values()].reduce((n, v) => n + v, 0);
  return { income: list(income), expense: list(expense), totalIncome: total(income), totalExpense: total(expense), profit: total(income) - total(expense) };
}

/** Every rupee in and out of bank and cash. Moves between own accounts cancel out unless one company is chosen. */
export function cashFlow(s: AppState, companyId: string, period: string, start: number) {
  const own = new Map(s.accounts.filter((a) => a.type !== 'Corporate Card' && (companyId === 'all' || a.companyId === companyId)).map((a) => [a.id, a]));
  const lines = new Map<string, { in: number; out: number }>();
  let opening = [...own.values()].reduce((n, a) => n + a.openingBalance, 0);
  let closing = opening;
  const inScope = s.transactions.filter((t) => own.has(t.accountId) || (t.toAccountId && own.has(t.toAccountId)));
  const firstIn = inScope.filter((t) => inPeriod(t.date, period, start)).reduce((m, t) => (!m || t.date < m ? t.date : m), '');
  for (const t of inScope) {
    let put = 0;
    let take = 0;
    const credit = t.type === 'Income' || (t.type === 'Employee Loan' && t.loanAction !== 'disburse') || (t.type === 'Borrow' && t.facilityAction === 'create') || (t.type === 'Lend' && t.facilityAction === 'event');
    const two = t.type === 'Transfer' || t.type === 'Inter-Company';
    if (own.has(t.accountId)) credit ? (put += t.amount) : (take += t.amount);
    if (two && t.toAccountId && own.has(t.toAccountId)) put += t.amount;
    if (put && take) continue;
    if (inPeriod(t.date, period, start)) {
      const cardBill = t.type === 'Transfer' && s.accounts.find((a) => a.id === t.toAccountId)?.type === 'Corporate Card';
      const label = cardBill ? 'Card bills paid' : t.type === 'Borrow' ? 'Borrowing' : t.type === 'Lend' ? 'Lending' : t.type === 'Employee Loan' ? 'Employee loans' : t.type === 'Reimbursement' ? 'Paid back to employees' : t.type === 'Partner Withdraw' ? 'Partner withdrawals' : t.type;
      const l = lines.get(label) || { in: 0, out: 0 };
      lines.set(label, { in: l.in + put, out: l.out + take });
      closing += put - take;
    } else if (period !== 'all' && firstIn && t.date < firstIn) {
      opening += put - take;
      closing += put - take;
    }
  }
  return { opening, closing, lines: [...lines].map(([label, v]) => ({ label, ...v })) };
}

export function receivables(s: AppState, companyId: string, today: string) {
  const days = (d: string) => Math.floor((Date.parse(today) - Date.parse(d)) / 86400000);
  return s.invoices
    .filter((i) => i.status !== 'Paid' && (companyId === 'all' || i.companyId === companyId))
    .map((i) => {
      const due = i.totalAmount - i.paidAmount;
      const inr = Math.round(i.currency === 'USD' ? due * s.organization.usdInrRate : due);
      const late = days(i.dueDate);
      return { invoice: i, due, inr, late, bucket: late <= 0 ? 'Not due yet' : late <= 30 ? '1–30 days late' : late <= 60 ? '31–60 days late' : 'Over 60 days late' };
    })
    .sort((a, b) => b.late - a.late);
}
