import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  Calendar,
  SlidersHorizontal,
  ArrowRight,
} from 'lucide-react';
import { useFinance } from '../../context/FinanceContext';
import { currentMonthISO, formatDisplayDate, formatINR, formatMonthLabel, todayISO } from '../../utils/format';
import { Badge, toneForTxnType } from '../ui/Badge';

interface DashboardPageProps {
  onQuickCreate: (kind: string) => void;
}

const BASE_MONTHS = [
  '2026-04',
  '2026-05',
  '2026-06',
  '2026-07',
  '2026-08',
  '2026-09',
  '2026-10',
  '2026-11',
  '2026-12',
];

const DONUT_COLORS = ['#0b63e5', '#16a34a', '#f59e0b', '#8b5cf6', '#ec4899'];

export const DashboardPage: React.FC<DashboardPageProps> = ({ onQuickCreate }) => {
  const {
    state,
    setSelectedCompanyId,
    setActivePage,
    setSelectedTxnId,
    setAuthScreen,
    updateOrganization,
  } = useFinance();

  const [dateFilter, setDateFilter] = useState<string>('all');
  const [showAllElements, setShowAllElements] = useState(true);
  const [hoveredMonth, setHoveredMonth] = useState<string | null>(null);

  const compFilter = state.selectedCompanyId;
  const activeMonthForCap = dateFilter === 'all' ? currentMonthISO() : dateFilter;

  const availableMonths = useMemo(() => {
    const set = new Set<string>(BASE_MONTHS);
    state.transactions.forEach((t) => {
      if (/^\d{4}-\d{2}/.test(t.date)) {
        set.add(t.date.slice(0, 7));
      }
    });
    return [...set].sort();
  }, [state.transactions]);

  const filteredTxns = useMemo(() => {
    return state.transactions.filter((t) => {
      if (compFilter !== 'all' && t.companyId !== compFilter) return false;
      if (dateFilter !== 'all' && !t.date.startsWith(dateFilter)) return false;
      return true;
    });
  }, [state.transactions, compFilter, dateFilter]);

  const filteredAccounts = useMemo(
    () => state.accounts.filter((a) => compFilter === 'all' || a.companyId === compFilter),
    [state.accounts, compFilter]
  );

  const filteredInvoices = useMemo(
    () => state.invoices.filter((i) => compFilter === 'all' || i.companyId === compFilter),
    [state.invoices, compFilter]
  );

  const filteredFacilities = useMemo(
    () => state.facilities.filter((f) => compFilter === 'all' || f.companyId === compFilter),
    [state.facilities, compFilter]
  );

  const filteredEmpLoans = useMemo(
    () => state.employeeLoans.filter((l) => compFilter === 'all' || l.companyId === compFilter),
    [state.employeeLoans, compFilter]
  );

  const kpis = useMemo(() => {
    const totalIncome = filteredTxns
      .filter((t) => t.type === 'Income')
      .reduce((s, t) => s + t.amount, 0);
    const totalExpense = filteredTxns
      .filter((t) => t.type === 'Expense')
      .reduce((s, t) => s + t.amount, 0);
    const totalWithdraw = state.withdrawals
      .filter(
        (w) =>
          (compFilter === 'all' || w.companyId === compFilter) &&
          w.status === 'Completed' &&
          (dateFilter === 'all' || w.date.startsWith(dateFilter))
      )
      .reduce((s, w) => s + w.amount, 0);
    const empLoanOutstanding = filteredEmpLoans.reduce(
      (s, l) => s + Math.max(0, l.principalAmount - l.recoveredAmount),
      0
    );
    const empLoanRecovered = filteredEmpLoans.reduce((s, l) => s + l.recoveredAmount, 0);
    const empLoanTotal = filteredEmpLoans.reduce((s, l) => s + l.principalAmount, 0);

    const bankCashBalance = filteredAccounts
      .filter((a) => a.type !== 'Corporate Card')
      .reduce((s, a) => s + a.balance, 0);

    const totalBorrow = filteredFacilities
      .filter((f) => f.nature === 'Borrowing')
      .reduce((s, f) => s + Math.max(0, f.principalAmount - f.settledAmount), 0);
    const totalLend = filteredFacilities
      .filter((f) => f.nature === 'Lending')
      .reduce((s, f) => s + Math.max(0, f.principalAmount - f.settledAmount), 0);
    const interCompany = filteredFacilities
      .filter((f) => f.nature === 'Inter-Company')
      .reduce((s, f) => s + Math.max(0, f.principalAmount - f.settledAmount), 0);

    const gstCollected = filteredTxns
      .filter((t) => t.type === 'Income')
      .reduce((s, t) => s + (t.gstAmount || 0), 0);
    const gstPaid = filteredTxns
      .filter((t) => t.type === 'Expense')
      .reduce((s, t) => s + (t.gstAmount || 0), 0);
    const netGstPayable = Math.max(0, gstCollected - gstPaid);
    const totalTds = filteredTxns.reduce((s, t) => s + (t.tdsAmount || 0), 0);

    return {
      totalIncome,
      totalExpense,
      totalWithdraw,
      empLoanOutstanding,
      empLoanRecovered,
      empLoanTotal,
      bankCashBalance,
      totalBorrow,
      totalLend,
      interCompany,
      gstCollected,
      gstPaid,
      netGstPayable,
      totalTds,
    };
  }, [filteredTxns, filteredAccounts, filteredFacilities, filteredEmpLoans, state.withdrawals, compFilter]);

  // Chart data (100% derived from actual ledger transactions)
  const monthlySeries = useMemo(() => {
    return availableMonths.map((ym) => {
      const [y, m] = ym.split('-').map(Number);
      const label = new Date(y, m - 1, 1).toLocaleDateString('en-US', { month: 'short' });
      const txInc = state.transactions
        .filter((t) => (compFilter === 'all' || t.companyId === compFilter) && t.type === 'Income' && t.date.startsWith(ym))
        .reduce((s, t) => s + t.amount, 0);
      const txExp = state.transactions
        .filter((t) => (compFilter === 'all' || t.companyId === compFilter) && t.type === 'Expense' && t.date.startsWith(ym))
        .reduce((s, t) => s + t.amount, 0);
      return {
        key: ym,
        label,
        income: txInc,
        expense: txExp,
      };
    });
  }, [availableMonths, state.transactions, compFilter]);

  const maxChartVal = Math.max(
    100000,
    ...monthlySeries.map((m) => Math.max(m.income, m.expense))
  );

  // Income Breakdown Donut (sums 100% of filtered income so center matches Total Income KPI)
  const incomeBreakdown = useMemo(() => {
    const map = new Map<string, number>();
    filteredTxns
      .filter((t) => t.type === 'Income')
      .forEach((t) => {
        const key = t.party || 'Uncategorized Receipts';
        map.set(key, (map.get(key) || 0) + t.amount);
      });
    const sortedAll = [...map.entries()].sort((a, b) => b[1] - a[1]);
    const top = sortedAll.slice(0, 4);
    const restSum = sortedAll.slice(4).reduce((s, [, v]) => s + v, 0);
    const items = restSum > 0 ? [...top, ['Other Clients', restSum] as [string, number]] : top;
    const total = sortedAll.reduce((s, [, v]) => s + v, 0);
    return { items, total };
  }, [filteredTxns]);

  // Tag-wise Expenses
  const tagExpenses = useMemo(() => {
    const map = new Map<string, number>();
    filteredTxns
      .filter((t) => t.type === 'Expense')
      .forEach((t) => {
        const folder = state.folders.find((f) => f.id === t.folderId);
        const tag = state.tags.find((tg) => tg.id === folder?.tagId);
        const label = tag?.name || folder?.name || 'Operations';
        map.set(label, (map.get(label) || 0) + t.amount);
      });
    const rows = [...map.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
    const max = Math.max(1, ...rows.map((r) => r[1]));
    return rows.map(([label, amount]) => ({ label, amount, pct: Math.round((amount / max) * 100) }));
  }, [filteredTxns, state.folders, state.tags]);

  // Company-wise comparison
  const companyRows = useMemo(() => {
    return state.companies.map((c) => {
      const inc = state.transactions
        .filter((t) => t.companyId === c.id && t.type === 'Income')
        .reduce((s, t) => s + t.amount, 0);
      const exp = state.transactions
        .filter((t) => t.companyId === c.id && t.type === 'Expense')
        .reduce((s, t) => s + t.amount, 0);
      const bal = state.accounts
        .filter((a) => a.companyId === c.id && a.type !== 'Corporate Card')
        .reduce((s, a) => s + a.balance, 0);
      return { company: c, income: inc, expense: exp, net: inc - exp, balance: bal };
    });
  }, [state.companies, state.transactions, state.accounts]);

  // Receivables Aging (live due-date evaluation)
  const receivables = useMemo(() => {
    let totalDue = 0;
    let current = 0;
    let dueSoon = 0;
    let overdue = 0;
    const today = todayISO();
    filteredInvoices.forEach((inv) => {
      const rate = inv.currency === 'USD' ? 96 : 1;
      const due = Math.max(0, inv.totalAmount - inv.paidAmount) * rate;
      if (due <= 0) return;
      totalDue += due;
      if (inv.status === 'Overdue' || inv.dueDate < today) overdue += due;
      else if (inv.status === 'Partially Paid') dueSoon += due;
      else current += due;
    });
    return { totalDue, current, dueSoon, overdue };
  }, [filteredInvoices]);

  const partnerRows = useMemo(() => {
    const cap = state.withdrawalPolicy.globalMonthlyLimit || 100000;
    return state.partners.map((p) => {
      const drawn = state.withdrawals
        .filter((w) => w.partnerId === p.id && w.status === 'Completed' && w.date.startsWith(activeMonthForCap))
        .reduce((s, w) => s + w.amount, 0);
      const pct = Math.min(100, Math.round((drawn / cap) * 100));
      return { ...p, drawn, cap, pct };
    });
  }, [state.partners, state.withdrawals, state.withdrawalPolicy.globalMonthlyLimit, activeMonthForCap]);

  const showGate = state.organization.showPrereqBanner;
  const isFreshEmpty = state.accounts.length === 0 && state.transactions.length === 0;

  if (isFreshEmpty) {
    return (
      <div className="space-y-6">
        {showGate && (
          <section className="rounded-[12px] border border-[#b45309] bg-white p-6 shadow-xs">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="flex items-start gap-4">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#fef3c7] text-[#b45309]">
                  <AlertTriangle className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-[20px] font-semibold tracking-[-0.2px] text-[#0f172a]">
                    Add these required details before recording transactions
                  </h2>
                  <p className="mt-1 max-w-[740px] text-[14px] text-[#475569]">
                    Complete Organization & Financial Year setup to unlock invoicing, GST tracking, and bank imports.
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setAuthScreen('onboarding-org')}
                      className="rounded-[8px] bg-[#004cb6] px-5 py-2 text-[14px] font-medium text-white hover:bg-[#0b63e5]"
                    >
                      Resume Setup (Step 2 of 4)
                    </button>
                    <button
                      type="button"
                      onClick={() => updateOrganization({ showPrereqBanner: false })}
                      className="rounded-[8px] border border-[#e2e8f0] px-4 py-2 text-[13px] font-medium text-[#475569] hover:bg-[#f8fafc]"
                    >
                      Dismiss
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </section>
        )}

        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-[12px] border border-[#e2e8f0] bg-white p-5 shadow-xs">
            <p className="text-[12px] text-[#64748b]">Bank & Cash Balance</p>
            <p className="mt-1 text-[24px] font-bold text-[#0f172a]">₹ 0</p>
            <p className="mt-1 text-[12px] text-[#64748b]">No bank accounts added yet</p>
          </div>
          <div className="rounded-[12px] border border-[#e2e8f0] bg-white p-5 shadow-xs">
            <p className="text-[12px] text-[#64748b]">Total Income (This Month)</p>
            <p className="mt-1 text-[24px] font-bold text-[#16a34a]">₹ 0</p>
            <p className="mt-1 text-[12px] text-[#64748b]">0 receipts recorded</p>
          </div>
          <div className="rounded-[12px] border border-[#e2e8f0] bg-white p-5 shadow-xs">
            <p className="text-[12px] text-[#64748b]">Total Expenses (This Month)</p>
            <p className="mt-1 text-[24px] font-bold text-[#dc2626]">₹ 0</p>
            <p className="mt-1 text-[12px] text-[#64748b]">0 payouts recorded</p>
          </div>
          <div className="rounded-[12px] border border-[#e2e8f0] bg-white p-5 shadow-xs">
            <p className="text-[12px] text-[#64748b]">Outstanding Receivables</p>
            <p className="mt-1 text-[24px] font-bold text-[#0f172a]">₹ 0</p>
            <p className="mt-1 text-[12px] text-[#64748b]">0 open invoices</p>
          </div>
        </section>

        <section className="rounded-[12px] border border-[#e2e8f0] bg-white p-6 shadow-xs">
          <h2 className="text-[18px] font-semibold text-[#0f172a]">Get started with your BalanceOS workspace</h2>
          <p className="mt-1 text-[13px] text-[#475569]">Complete these 4 steps to populate your live financial command center.</p>
          <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <article className="flex flex-col justify-between rounded-[10px] border border-[#e2e8f0] bg-[#f8fafc] p-4">
              <div>
                <h3 className="text-[15px] font-semibold text-[#0f172a]">1. Add Bank & Cash</h3>
                <p className="mt-1 text-[12px] text-[#475569]">Add HDFC, ICICI, or Petty Cash with opening balances.</p>
              </div>
              <button
                type="button"
                onClick={() => setActivePage('banking')}
                className="mt-4 text-left text-[13px] font-medium text-[#004cb6] hover:underline"
              >
                Add Account →
              </button>
            </article>
            <article className="flex flex-col justify-between rounded-[10px] border border-[#e2e8f0] bg-[#f8fafc] p-4">
              <div>
                <h3 className="text-[15px] font-semibold text-[#0f172a]">2. Import Statement</h3>
                <p className="mt-1 text-[12px] text-[#475569]">Upload CSV/Excel bank feed to auto-populate ledger.</p>
              </div>
              <button
                type="button"
                onClick={() => setActivePage('transactions')}
                className="mt-4 text-left text-[13px] font-medium text-[#004cb6] hover:underline"
              >
                Import Feed →
              </button>
            </article>
            <article className="flex flex-col justify-between rounded-[10px] border border-[#e2e8f0] bg-[#f8fafc] p-4">
              <div>
                <h3 className="text-[15px] font-semibold text-[#0f172a]">3. Create an Invoice</h3>
                <p className="mt-1 text-[12px] text-[#475569]">Issue a GST tax invoice and track TDS & payments.</p>
              </div>
              <button
                type="button"
                onClick={() => onQuickCreate('invoice')}
                className="mt-4 text-left text-[13px] font-medium text-[#004cb6] hover:underline"
              >
                Create Invoice →
              </button>
            </article>
            <article className="flex flex-col justify-between rounded-[10px] border border-[#e2e8f0] bg-[#f8fafc] p-4">
              <div>
                <h3 className="text-[15px] font-semibold text-[#0f172a]">4. Add Transaction</h3>
                <p className="mt-1 text-[12px] text-[#475569]">Record your first income, expense, or project spend.</p>
              </div>
              <button
                type="button"
                onClick={() => onQuickCreate('expense')}
                className="mt-4 text-left text-[13px] font-medium text-[#004cb6] hover:underline"
              >
                Record Entry →
              </button>
            </article>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Prerequisite Gate Banner (if fresh onboarding was skipped) */}
      {showGate && (
        <section className="rounded-[12px] border border-[#b45309] bg-white p-6 shadow-xs">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-start gap-4">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#fef3c7] text-[#b45309]">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-[20px] font-semibold tracking-[-0.2px] text-[#0f172a]">
                  Add these required details before recording transactions
                </h2>
                <p className="mt-1 max-w-[740px] text-[14px] text-[#475569]">
                  You chose to explore the dashboard first. Complete Organization & Financial Year setup to unlock invoicing, GST tracking, and bank imports.
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setAuthScreen('onboarding-org')}
                    className="rounded-[8px] bg-[#004cb6] px-5 py-2 text-[14px] font-medium text-white hover:bg-[#0b63e5]"
                  >
                    Resume Setup (Step 2 of 4)
                  </button>
                  <button
                    type="button"
                    onClick={() => updateOrganization({ showPrereqBanner: false })}
                    className="rounded-[8px] border border-[#e2e8f0] px-4 py-2 text-[13px] font-medium text-[#475569] hover:bg-[#f8fafc]"
                  >
                    Dismiss
                  </button>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-6 grid gap-4 md:grid-cols-3">
            <article className="flex flex-col justify-between rounded-[8px] border border-[#e2e8f0] bg-[#f8fafc] p-4">
              <div>
                <Badge label="Required" tone="red" />
                <h3 className="mt-2 text-[16px] font-semibold">1. Organization & Entity</h3>
                <p className="mt-1 text-[12px] text-[#475569]">
                  Add company name, entity type, PAN, and registered state.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAuthScreen('onboarding-org')}
                className="mt-3 text-left text-[12px] font-medium text-[#004cb6] hover:underline"
              >
                Add Organization →
              </button>
            </article>
            <article className="flex flex-col justify-between rounded-[8px] border border-[#e2e8f0] bg-[#f8fafc] p-4">
              <div>
                <Badge label="Required" tone="red" />
                <h3 className="mt-2 text-[16px] font-semibold">2. Financial Year & Currency</h3>
                <p className="mt-1 text-[12px] text-[#475569]">
                  Confirm FY 2025–26 (Apr–Mar), INR (₹), and Indian numbering.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAuthScreen('onboarding-fy')}
                className="mt-3 text-left text-[12px] font-medium text-[#004cb6] hover:underline"
              >
                Set FY & Currency →
              </button>
            </article>
            <article className="flex flex-col justify-between rounded-[8px] border border-[#e2e8f0] bg-[#f8fafc] p-4">
              <div>
                <Badge label="Optional" tone="amber" />
                <h3 className="mt-2 text-[16px] font-semibold">3. GST & TDS Compliance</h3>
                <p className="mt-1 text-[12px] text-[#475569]">
                  Add 15-digit GSTIN and 10-digit TAN if your business is GST registered.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActivePage('settings')}
                className="mt-3 text-left text-[12px] font-medium text-[#004cb6] hover:underline"
              >
                Configure Taxes →
              </button>
            </article>
          </div>
        </section>
      )}

      {/* Top Dashboard Filters Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-[13px] text-[#475569]">
          <span>
            Live consolidated metrics for{' '}
            <span className="font-semibold text-[#0f172a]">
              {compFilter === 'all'
                ? state.organization.orgName
                : state.companies.find((c) => c.id === compFilter)?.name}
            </span>
          </span>
          <span
            className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
              kpis.totalIncome - kpis.totalExpense >= 0
                ? 'bg-[#dcfce7] text-[#166534]'
                : 'bg-[#fee2e2] text-[#991b1b]'
            }`}
          >
            Net Cashflow: {kpis.totalIncome - kpis.totalExpense >= 0 ? '+' : ''}
            {formatINR(kpis.totalIncome - kpis.totalExpense)}
          </span>
          {dateFilter !== 'all' && (
            <button
              type="button"
              onClick={() => setDateFilter('all')}
              className="rounded-full bg-[#eff6ff] px-2.5 py-0.5 text-[11px] font-medium text-[#004cb6] hover:bg-[#dbeafe]"
            >
              {formatMonthLabel(dateFilter)} ✕
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex items-center rounded-[8px] border border-[#e2e8f0] bg-white px-3 py-1.5">
            <Building2 className="mr-2 h-4 w-4 text-[#64748b]" />
            <select
              aria-label="Filter by Company"
              value={compFilter}
              onChange={(e) => setSelectedCompanyId(e.target.value)}
              className="bg-transparent text-[13px] font-medium text-[#0f172a] focus:outline-none"
            >
              <option value="all">All Companies ({state.companies.length})</option>
              {state.companies.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div className="relative flex items-center rounded-[8px] border border-[#e2e8f0] bg-white px-3 py-1.5">
            <Calendar className="mr-2 h-4 w-4 text-[#64748b]" />
            <select
              aria-label="Date Range"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="bg-transparent text-[13px] font-medium text-[#0f172a] focus:outline-none"
            >
              <option value="all">All FY 2026–27 ({availableMonths.length} mo)</option>
              {[...availableMonths].reverse().map((ym) => (
                <option key={ym} value={ym}>
                  {formatMonthLabel(ym)}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={() => setShowAllElements((v) => !v)}
            className="inline-flex items-center gap-2 rounded-[8px] border border-[#e2e8f0] bg-white px-3 py-1.5 text-[13px] font-medium text-[#0f172a] hover:bg-[#f8fafc]"
          >
            <SlidersHorizontal className="h-3.5 w-3.5 text-[#64748b]" />
            {showAllElements ? 'All Elements' : 'Compact View'}
          </button>
        </div>
      </div>

      {/* 10 KPI Summary Strip (2 rows of 5 matching Figma 1:14979 + 1:15030) */}
      <section aria-label="Key financial metrics" className="overflow-hidden rounded-[12px] border border-[#e2e8f0] bg-white shadow-xs">
        <div className="grid grid-cols-2 divide-x divide-y divide-[#e2e8f0] sm:grid-cols-5 sm:divide-y-0">
          {[
            { label: 'Total Expense', value: formatINR(kpis.totalExpense), color: 'text-[#dc2626]', page: 'transactions' as const },
            { label: 'Total Income', value: formatINR(kpis.totalIncome), color: 'text-[#16a34a]', page: 'transactions' as const },
            { label: 'Total Withdraw', value: formatINR(kpis.totalWithdraw), color: 'text-[#0f172a]', page: 'withdrawals' as const },
            { label: 'Total Employee Loan', value: formatINR(kpis.empLoanOutstanding), color: 'text-[#0f172a]', page: 'employee-loans' as const },
            { label: 'Bank & Cash Balance', value: formatINR(kpis.bankCashBalance), color: 'text-[#004cb6]', page: 'banking' as const },
          ].map((item) => (
            <button
              key={item.label}
              type="button"
              onClick={() => setActivePage(item.page)}
              className="flex flex-col items-start px-4 py-3.5 text-left transition-colors hover:bg-[#f8fafc]"
            >
              <span className="text-[11px] font-medium text-[#64748b]">{item.label}</span>
              <span className={`mt-1 text-[18px] font-semibold tracking-tight ${item.color}`}>
                {item.value}
              </span>
            </button>
          ))}
        </div>
        <div className="grid grid-cols-2 divide-x divide-y divide-[#e2e8f0] border-t border-[#e2e8f0] sm:grid-cols-5 sm:divide-y-0">
          {[
            { label: 'Total Borrow', value: formatINR(kpis.totalBorrow), color: 'text-[#0f172a]', page: 'borrow-lend' as const },
            { label: 'Total Lend', value: formatINR(kpis.totalLend), color: 'text-[#0f172a]', page: 'borrow-lend' as const },
            { label: 'Total GST Payable', value: formatINR(kpis.netGstPayable), color: 'text-[#0f172a]', page: 'taxes' as const },
            { label: 'Total TDS', value: formatINR(kpis.totalTds), color: 'text-[#0f172a]', page: 'taxes' as const },
            { label: 'Company-Interchange', value: formatINR(kpis.interCompany), color: 'text-[#0f172a]', page: 'borrow-lend' as const },
          ].map((item) => (
            <button
              key={item.label}
              type="button"
              onClick={() => setActivePage(item.page)}
              className="flex flex-col items-start px-4 py-3.5 text-left transition-colors hover:bg-[#f8fafc]"
            >
              <span className="text-[11px] font-medium text-[#64748b]">{item.label}</span>
              <span className={`mt-1 text-[18px] font-semibold tracking-tight ${item.color}`}>
                {item.value}
              </span>
            </button>
          ))}
        </div>
      </section>

      {/* Row 2: Income vs Expense Chart (7 cols) + Partner Withdrawals (5 cols) */}
      <div className="grid gap-5 lg:grid-cols-12">
        <article className="rounded-[12px] border border-[#e2e8f0] bg-white p-6 shadow-xs lg:col-span-8">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-[16px] font-semibold text-[#0f172a]">Income vs Expense</h2>
              <p className="text-[12px] text-[#64748b]">
                Click any month bar to drill down • {formatMonthLabel(availableMonths[0])} – {formatMonthLabel(availableMonths[availableMonths.length - 1])}
              </p>
            </div>
            <div className="flex items-center gap-4 text-[12px] text-[#475569]">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-[2px] bg-[#0b63e5]" /> Income
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-[2px] bg-[#cbd5e1]" /> Expense
              </span>
            </div>
          </div>

          <div className="mt-5 flex gap-3">
            <div className="flex h-[210px] flex-col justify-between pb-2 text-right text-[10px] text-[#94a3b8]">
              <span>{formatINR(maxChartVal)}</span>
              <span>{formatINR(Math.round(maxChartVal / 2))}</span>
              <span>₹ 0</span>
            </div>
            <div className="min-w-0 flex-1">
              <div className="relative flex h-[210px] items-end justify-between gap-2 border-b border-l border-[#e2e8f0] px-2 pb-2">
                <div className="pointer-events-none absolute inset-x-0 top-1/2 border-t border-dashed border-[#f1f5f9]" />
                {monthlySeries.map((m) => {
                  const incH = m.income > 0 ? Math.max(8, Math.round((m.income / maxChartVal) * 180)) : 2;
                  const expH = m.expense > 0 ? Math.max(8, Math.round((m.expense / maxChartVal) * 180)) : 2;
                  const isHover = hoveredMonth === m.key;
                  const isSelected = dateFilter === m.key;
                  return (
                    <button
                      key={m.key}
                      type="button"
                      onClick={() => setDateFilter((prev) => (prev === m.key ? 'all' : m.key))}
                      onMouseEnter={() => setHoveredMonth(m.key)}
                      onMouseLeave={() => setHoveredMonth(null)}
                      aria-label={`${m.label} Income ${formatINR(m.income)}, Expense ${formatINR(m.expense)}`}
                      className={`relative flex h-full flex-1 flex-col items-center justify-end rounded-t-[6px] transition-colors ${
                        isSelected ? 'bg-[#eff6ff]' : 'hover:bg-[#f8fafc]'
                      }`}
                    >
                      {isHover && (
                        <div className="absolute -top-12 z-10 whitespace-nowrap rounded-[6px] bg-[#0f172a] px-2.5 py-1 text-[11px] text-white shadow-md">
                          <div className="font-semibold text-[#93c5fd]">{formatMonthLabel(m.key)}</div>
                          <div>In: {formatINR(m.income)}</div>
                          <div>Out: {formatINR(m.expense)}</div>
                        </div>
                      )}
                      <div className="flex items-end gap-1">
                        <div
                          style={{ height: `${incH}px` }}
                          className={`w-3 rounded-t-[3px] transition-all sm:w-4 ${
                            isSelected ? 'bg-[#004cb6]' : 'bg-[#0b63e5]'
                          }`}
                        />
                        <div
                          style={{ height: `${expH}px` }}
                          className={`w-3 rounded-t-[3px] transition-all sm:w-4 ${
                            isSelected ? 'bg-[#94a3b8]' : 'bg-[#cbd5e1]'
                          }`}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>
              <div className="mt-2 flex justify-between px-2 text-[11px] text-[#64748b]">
                {monthlySeries.map((m) => (
                  <span
                    key={m.key}
                    className={`flex-1 text-center ${dateFilter === m.key ? 'font-semibold text-[#004cb6]' : ''}`}
                  >
                    {m.label}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </article>

        <article className="flex flex-col justify-between rounded-[12px] border border-[#e2e8f0] bg-white p-6 shadow-xs lg:col-span-4">
          <div>
            <div className="flex items-center justify-between">
              <h2 className="text-[16px] font-semibold text-[#0f172a]">Partner Withdrawals</h2>
              <button
                type="button"
                onClick={() => onQuickCreate('withdraw')}
                className="text-[12px] font-medium text-[#004cb6] hover:underline"
              >
                + Withdraw
              </button>
            </div>
            <div className="mt-4 space-y-3">
              {partnerRows.map((p) => (
                <div key={p.id} className="rounded-[8px] border border-[#e2e8f0] bg-[#f8fafc] p-2.5">
                  <div className="flex items-center justify-between text-[12px]">
                    <span className="font-medium text-[#0f172a]">
                      {p.name} <span className="text-[#64748b]">({p.roleTitle})</span>
                    </span>
                    <span className="font-semibold text-[#0f172a]">{formatINR(p.drawn)}</span>
                  </div>
                  <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#e2e8f0]">
                    <div
                      style={{ width: `${p.pct}%` }}
                      className={`h-full rounded-full ${p.pct >= 80 ? 'bg-[#d97706]' : 'bg-[#0b63e5]'}`}
                    />
                  </div>
                  <p className="mt-1 text-[11px] text-[#64748b]">
                    {p.pct}% of {formatINR(p.cap)} monthly limit
                  </p>
                </div>
              ))}
            </div>
          </div>
          <div className="mt-4 flex items-center justify-between border-t border-[#e2e8f0] pt-3 text-[12px]">
            <span className="text-[#64748b]">Total Drawn: {formatINR(kpis.totalWithdraw)}</span>
            <button
              type="button"
              onClick={() => setActivePage('withdrawals')}
              className="font-medium text-[#004cb6] hover:underline"
            >
              View All →
            </button>
          </div>
        </article>
      </div>

      {showAllElements && (
        <>
          {/* Row 3: Income Breakdown Donut + Borrow & Lend Position + Employee Loans */}
          <div className="grid gap-5 lg:grid-cols-3">
            <article className="rounded-[12px] border border-[#e2e8f0] bg-white p-6 shadow-xs">
              <div className="flex items-center justify-between">
                <h2 className="text-[16px] font-semibold text-[#0f172a]">Income Breakdown</h2>
                <button
                  type="button"
                  onClick={() => setActivePage('folders')}
                  className="text-[12px] font-medium text-[#004cb6] hover:underline"
                >
                  Folders →
                </button>
              </div>
              <div className="mt-4 flex flex-col items-center">
                {(() => {
                  const total = incomeBreakdown.total || 1;
                  let offset = 0;
                  const radius = 56;
                  const circumference = 2 * Math.PI * radius;
                  return (
                    <svg viewBox="0 0 160 160" className="h-36 w-36" role="img" aria-label="Income breakdown donut chart">
                      <circle cx="80" cy="80" r={radius} fill="none" stroke="#e2e8f0" strokeWidth="18" />
                      {incomeBreakdown.items.map(([name, val], idx) => {
                        const dash = (val / total) * circumference;
                        const el = (
                          <circle
                            key={name}
                            cx="80"
                            cy="80"
                            r={radius}
                            fill="none"
                            stroke={DONUT_COLORS[idx % DONUT_COLORS.length]}
                            strokeWidth="18"
                            strokeDasharray={`${dash} ${circumference - dash}`}
                            strokeDashoffset={-offset}
                            transform="rotate(-90 80 80)"
                          />
                        );
                        offset += dash;
                        return el;
                      })}
                      <text x="80" y="76" textAnchor="middle" className="fill-[#64748b] text-[10px]">
                        Total Income
                      </text>
                      <text x="80" y="94" textAnchor="middle" className="fill-[#0f172a] text-[12px] font-semibold">
                        {formatINR(incomeBreakdown.total)}
                      </text>
                    </svg>
                  );
                })()}
              </div>
              <ul className="mt-4 space-y-2 text-[12px]">
                {incomeBreakdown.items.map(([name, val], idx) => (
                  <li key={name} className="flex items-center justify-between">
                    <span className="flex items-center gap-2 truncate text-[#334155]">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-[2px]"
                        style={{ backgroundColor: DONUT_COLORS[idx % DONUT_COLORS.length] }}
                      />
                      <span className="truncate">{name}</span>
                    </span>
                    <span className="font-semibold text-[#0f172a]">{formatINR(val)}</span>
                  </li>
                ))}
              </ul>
            </article>

            <article className="flex flex-col justify-between rounded-[12px] border border-[#e2e8f0] bg-white p-6 shadow-xs">
              <div>
                <div className="flex items-center justify-between">
                  <h2 className="text-[16px] font-semibold text-[#0f172a]">Borrow & Lend</h2>
                  <button
                    type="button"
                    onClick={() => setActivePage('borrow-lend')}
                    className="text-[12px] font-medium text-[#004cb6] hover:underline"
                  >
                    Manage →
                  </button>
                </div>
                <div className="mt-4 space-y-2.5">
                  <div className="flex items-center justify-between rounded-[8px] border border-[#e2e8f0] bg-[#f8fafc] px-3.5 py-2.5">
                    <span className="text-[13px] font-medium text-[#475569]">Borrowed</span>
                    <span className="text-[15px] font-semibold text-[#dc2626]">{formatINR(kpis.totalBorrow)}</span>
                  </div>
                  <div className="flex items-center justify-between rounded-[8px] border border-[#e2e8f0] bg-[#f8fafc] px-3.5 py-2.5">
                    <span className="text-[13px] font-medium text-[#475569]">Lent</span>
                    <span className="text-[15px] font-semibold text-[#16a34a]">{formatINR(kpis.totalLend)}</span>
                  </div>
                  <div className="flex items-center justify-between rounded-[8px] border border-[#e2e8f0] bg-[#f8fafc] px-3.5 py-2.5">
                    <span className="text-[13px] font-medium text-[#475569]">Inter-company</span>
                    <span className="text-[15px] font-semibold text-[#0f172a]">{formatINR(kpis.interCompany)}</span>
                  </div>
                </div>
              </div>
              <div className="mt-4 flex items-center justify-between border-t border-[#e2e8f0] pt-3 text-[12px]">
                <span className="text-[#64748b]">Net Position:</span>
                <span className="font-semibold text-[#0f172a]">
                  {formatINR(Math.abs(kpis.totalBorrow - kpis.totalLend))}{' '}
                  {kpis.totalBorrow >= kpis.totalLend ? 'Liability' : 'Receivable'}
                </span>
              </div>
            </article>

            <article className="flex flex-col justify-between rounded-[12px] border border-[#e2e8f0] bg-white p-6 shadow-xs">
              <div>
                <div className="flex items-center justify-between">
                  <h2 className="text-[16px] font-semibold text-[#0f172a]">Employee Loans</h2>
                  <button
                    type="button"
                    onClick={() => setActivePage('employee-loans')}
                    className="text-[12px] font-medium text-[#004cb6] hover:underline"
                  >
                    View All →
                  </button>
                </div>
                <div className="mt-4 space-y-2.5">
                  <div className="rounded-[8px] bg-[#fef2f2] p-3">
                    <p className="text-[12px] text-[#991b1b]">Pending Balance</p>
                    <p className="mt-0.5 text-[20px] font-semibold text-[#991b1b]">
                      {formatINR(kpis.empLoanOutstanding)}
                    </p>
                  </div>
                  <div className="rounded-[8px] bg-[#f0fdf4] p-3">
                    <p className="text-[12px] text-[#166534]">Recovered</p>
                    <p className="mt-0.5 text-[20px] font-semibold text-[#166534]">
                      {formatINR(kpis.empLoanRecovered)}
                    </p>
                  </div>
                </div>
              </div>
              <div className="mt-4 flex items-center justify-between border-t border-[#e2e8f0] pt-3 text-[12px]">
                <span className="text-[#64748b]">
                  {kpis.empLoanTotal > 0 ? Math.round((kpis.empLoanRecovered / kpis.empLoanTotal) * 100) : 0}% recovered
                </span>
                <button
                  type="button"
                  onClick={() => onQuickCreate('employee-loan')}
                  className="font-medium text-[#004cb6] hover:underline"
                >
                  Record EMI →
                </button>
              </div>
            </article>
          </div>

          {/* Row 4: Tag-wise Expenses + Company-wise Comparison */}
          <div className="grid gap-5 lg:grid-cols-12">
            <article className="rounded-[12px] border border-[#e2e8f0] bg-white p-6 shadow-xs lg:col-span-5">
              <div className="flex items-center justify-between">
                <h2 className="text-[16px] font-semibold text-[#0f172a]">Tag-wise Expenses</h2>
                <button
                  type="button"
                  onClick={() => setActivePage('folders')}
                  className="text-[12px] font-medium text-[#004cb6] hover:underline"
                >
                  Manage Tags
                </button>
              </div>
              <div className="mt-4 space-y-3.5">
                {tagExpenses.map((item) => (
                  <div key={item.label}>
                    <div className="flex justify-between text-[12px]">
                      <span className="font-medium text-[#334155]">{item.label}</span>
                      <span className="font-semibold text-[#0f172a]">{formatINR(item.amount)}</span>
                    </div>
                    <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-[#f1f5f9]">
                      <div style={{ width: `${item.pct}%` }} className="h-full rounded-full bg-[#0b63e5]" />
                    </div>
                  </div>
                ))}
              </div>
            </article>

            <article className="rounded-[12px] border border-[#e2e8f0] bg-white p-6 shadow-xs lg:col-span-7">
              <h2 className="text-[16px] font-semibold text-[#0f172a]">Company-wise Comparison</h2>
              <div className="table-wrapper mt-4 rounded-[8px] border border-[#e2e8f0]">
                <table className="w-full border-collapse text-left text-[13px]">
                  <thead className="bg-[#f8fafc] text-[11px] font-semibold uppercase tracking-wide text-[#64748b]">
                    <tr>
                      <th scope="col" className="px-3.5 py-2.5">Company</th>
                      <th scope="col" className="px-3.5 py-2.5 text-right">Income</th>
                      <th scope="col" className="px-3.5 py-2.5 text-right">Expense</th>
                      <th scope="col" className="px-3.5 py-2.5 text-right">Net</th>
                      <th scope="col" className="px-3.5 py-2.5 text-right">Bank Balance</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#e2e8f0]">
                    {companyRows.map((row) => (
                      <tr
                        key={row.company.id}
                        onClick={() => setSelectedCompanyId(row.company.id)}
                        className="cursor-pointer hover:bg-[#f8fafc]"
                      >
                        <td className="px-3.5 py-3">
                          <p className="font-medium text-[#0f172a]">{row.company.name}</p>
                          <p className="text-[11px] text-[#64748b]">{row.company.state}</p>
                        </td>
                        <td className="px-3.5 py-3 text-right font-medium text-[#16a34a]">{formatINR(row.income)}</td>
                        <td className="px-3.5 py-3 text-right font-medium text-[#dc2626]">{formatINR(row.expense)}</td>
                        <td className="px-3.5 py-3 text-right font-semibold text-[#0f172a]">{formatINR(row.net)}</td>
                        <td className="px-3.5 py-3 text-right font-semibold text-[#004cb6]">{formatINR(row.balance)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </article>
          </div>

          {/* Row 5: Liquidity + Receivables + GST/TDS Snapshot */}
          <div className="grid gap-5 lg:grid-cols-3">
            <article className="rounded-[12px] border border-[#e2e8f0] bg-white p-6 shadow-xs">
              <div className="flex items-center justify-between">
                <h2 className="text-[16px] font-semibold text-[#0f172a]">Bank & Cash Liquidity</h2>
                <button
                  type="button"
                  onClick={() => setActivePage('banking')}
                  className="text-[12px] font-medium text-[#004cb6] hover:underline"
                >
                  All →
                </button>
              </div>
              <div className="mt-4 space-y-3">
                {filteredAccounts
                  .filter((a) => a.type !== 'Corporate Card')
                  .slice(0, 3)
                  .map((acc) => {
                    const pct = kpis.bankCashBalance > 0 ? Math.max(4, Math.round((acc.balance / kpis.bankCashBalance) * 100)) : 0;
                    return (
                      <div key={acc.id}>
                        <div className="flex justify-between text-[12px]">
                          <span className="font-medium text-[#334155]">{acc.displayName}</span>
                          <span className="font-semibold text-[#0f172a]">{formatINR(acc.balance)}</span>
                        </div>
                        <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-[#f1f5f9]">
                          <div style={{ width: `${pct}%` }} className="h-full rounded-full bg-[#004cb6]" />
                        </div>
                      </div>
                    );
                  })}
              </div>
            </article>

            <article className="rounded-[12px] border border-[#e2e8f0] bg-white p-6 shadow-xs">
              <div className="flex items-center justify-between">
                <h2 className="text-[16px] font-semibold text-[#0f172a]">Receivables</h2>
                <button
                  type="button"
                  onClick={() => setActivePage('invoices')}
                  className="text-[12px] font-medium text-[#004cb6] hover:underline"
                >
                  Invoices →
                </button>
              </div>
              <div className="mt-4 flex items-center justify-between rounded-[8px] border border-[#e2e8f0] bg-[#f8fafc] px-4 py-4">
                <span className="text-[13px] font-medium text-[#475569]">Outstanding Receivable</span>
                <span className="text-[20px] font-semibold text-[#0f172a]">{formatINR(receivables.totalDue)}</span>
              </div>
              <div className="mt-4">
                <p className="text-[12px] font-medium text-[#475569]">Receivables Breakdown</p>
                <div className="mt-2 flex h-3 w-full overflow-hidden rounded-full bg-[#f1f5f9]">
                  {receivables.totalDue > 0 && (
                    <>
                      <div style={{ width: `${(receivables.current / receivables.totalDue) * 100}%` }} className="bg-[#16a34a]" />
                      <div style={{ width: `${(receivables.dueSoon / receivables.totalDue) * 100}%` }} className="bg-[#f59e0b]" />
                      <div style={{ width: `${(receivables.overdue / receivables.totalDue) * 100}%` }} className="bg-[#dc2626]" />
                    </>
                  )}
                </div>
                <div className="mt-2 flex justify-between text-[11px] text-[#64748b]">
                  <span>Current: {formatINR(receivables.current)}</span>
                  <span>Partial: {formatINR(receivables.dueSoon)}</span>
                  <span className="text-[#dc2626]">Overdue: {formatINR(receivables.overdue)}</span>
                </div>
              </div>
            </article>

            <article className="rounded-[12px] border border-[#e2e8f0] bg-white p-6 shadow-xs">
              <div className="flex items-center justify-between">
                <h2 className="text-[16px] font-semibold text-[#0f172a]">GST & TDS Snapshot</h2>
                <button
                  type="button"
                  onClick={() => setActivePage('taxes')}
                  className="text-[12px] font-medium text-[#004cb6] hover:underline"
                >
                  View Details
                </button>
              </div>
              <div className="mt-4 divide-y divide-[#e2e8f0] text-[13px]">
                <div className="flex justify-between py-2">
                  <span className="text-[#475569]">GST Collected (Income)</span>
                  <span className="font-semibold text-[#0f172a]">{formatINR(kpis.gstCollected)}</span>
                </div>
                <div className="flex justify-between py-2">
                  <span className="text-[#475569]">GST Paid (Expenses)</span>
                  <span className="font-semibold text-[#16a34a]">- {formatINR(kpis.gstPaid)}</span>
                </div>
                <div className="flex justify-between py-2">
                  <span className="font-medium text-[#0f172a]">Net GST Payable</span>
                  <span className="font-semibold text-[#004cb6]">{formatINR(kpis.netGstPayable)}</span>
                </div>
                <div className="flex justify-between py-2">
                  <span className="text-[#475569]">TDS Deduction</span>
                  <span className="font-semibold text-[#0f172a]">{formatINR(kpis.totalTds)}</span>
                </div>
              </div>
            </article>
          </div>
        </>
      )}

      {/* Row 6: Full-Width Recent Ledger Transactions */}
      <article className="rounded-[12px] border border-[#e2e8f0] bg-white p-6 shadow-xs">
        <div className="flex items-center justify-between">
          <h2 className="text-[16px] font-semibold text-[#0f172a]">Recent Ledger Transactions</h2>
          <button
            type="button"
            onClick={() => setActivePage('transactions')}
            className="inline-flex items-center gap-1 text-[13px] font-medium text-[#004cb6] hover:underline"
          >
            View All Transactions <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="table-wrapper mt-4 rounded-[8px] border border-[#e2e8f0]">
          <table className="w-full border-collapse text-left text-[13px]">
            <thead className="bg-[#f8fafc] text-[11px] font-semibold uppercase tracking-wide text-[#64748b]">
              <tr>
                <th scope="col" className="px-4 py-2.5">Date</th>
                <th scope="col" className="px-4 py-2.5">Folder / Party</th>
                <th scope="col" className="px-4 py-2.5">Description</th>
                <th scope="col" className="px-4 py-2.5">Type</th>
                <th scope="col" className="px-4 py-2.5 text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e2e8f0]">
              {filteredTxns.slice(0, 6).map((txn) => (
                <tr
                  key={txn.id}
                  onClick={() => {
                    setSelectedTxnId(txn.id);
                    setActivePage('transactions');
                  }}
                  className="cursor-pointer hover:bg-[#f8fafc]"
                >
                  <td className="whitespace-nowrap px-4 py-3 text-[#475569]">{formatDisplayDate(txn.date)}</td>
                  <td className="px-4 py-3 font-medium text-[#0f172a]">{txn.party || 'Uncategorized Entry'}</td>
                  <td className="px-4 py-3 text-[#475569]">{txn.remarks}</td>
                  <td className="px-4 py-3">
                    <Badge label={txn.type} tone={toneForTxnType(txn.type)} />
                  </td>
                  <td
                    className={`whitespace-nowrap px-4 py-3 text-right font-semibold ${
                      txn.type === 'Income'
                        ? 'text-[#16a34a]'
                        : txn.type === 'Expense'
                        ? 'text-[#dc2626]'
                        : 'text-[#004cb6]'
                    }`}
                  >
                    {txn.type === 'Income' ? `+ ${formatINR(txn.amount)}` : txn.type === 'Expense' ? `- ${formatINR(txn.amount)}` : formatINR(txn.amount)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </article>
    </div>
  );
};
