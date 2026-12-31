import React, { useCallback, useMemo, useState } from 'react';
import { Building2, Calendar, FileUp, Landmark, Receipt, SlidersHorizontal } from 'lucide-react';
import { useFinance } from '../../context/FinanceContext';
import { useKept } from '../../context/trail';
import { inPeriod } from '../../lib/ledger';
import { activePartners } from '../../lib/partners';
import { loanLeft } from '../../lib/loanMath';
import { receivables as openInvoices, taxEntries } from '../../lib/reports';
import type { PageId } from '../../types/finance';
import { currentMonthISO, formatDisplayDate, formatINR, todayISO } from '../../utils/format';
import { Icon } from '../ui/Icon';
import { Bar, Table, accountTail, card, linkBtn, usageTone, usePeriods } from '../ui/Kit';
import { Amount } from './TransactionsPage';

interface DashboardPageProps {
  onQuickCreate: (kind: string) => void;
}

const COLORS = ['#004cb6', '#ea580c', '#15803d', '#b45309', '#4f5f94'];
const TAG_COLORS = ['#0b63e5', '#4f5f94', '#15803d', '#b45309', '#64748b'];
const ELEMENTS = ['Key Figures', 'Income vs Expense', 'Partner Withdrawals', 'Income Breakdown', 'Borrow & Lend', 'Loans & Recovery', 'Tag-wise Expenses', 'Company-wise Comparison', 'Bank & Cash Accounts', 'Receivables', 'GST & TDS Snapshot', 'Recent Ledger Transactions'];
const HIDDEN_KEY = 'balanceos_dashboard_hidden';
const short = (n: number) => (Math.abs(n) >= 1e7 ? `${+(n / 1e7).toFixed(2)}Cr` : Math.abs(n) >= 1e5 ? `${+(n / 1e5).toFixed(2)}L` : Math.abs(n) >= 1000 ? `${+(n / 1000).toFixed(1)}K` : String(Math.round(n)));

const Widget: React.FC<{ title: string; link?: string; onLink?: () => void; className?: string; children: React.ReactNode }> = ({ title, link, onLink, className = '', children }) => (
  <section className={`${card} flex min-w-0 flex-col p-6 ${className}`}>
    <div className="mb-4 flex items-center justify-between gap-3">
      <h3 className="text-[16px] font-semibold leading-[24px]">{title}</h3>
      {link && (
        <button type="button" onClick={onLink} className={`${linkBtn} whitespace-nowrap`}>
          {link}
        </button>
      )}
    </div>
    {children}
  </section>
);

export const DashboardPage: React.FC<DashboardPageProps> = ({ onQuickCreate }) => {
  const {
    state,
    setSelectedCompanyId,
    goTo,
    can,
  } = useFinance();

  const periods = usePeriods();
  const [dateFilter, setDateFilter] = useKept<string>('dashboard.dateFilter', `fy:${periods.thisFy}`);
  const [hidden, setHidden] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(HIDDEN_KEY) || '[]') as string[];
    } catch {
      return [];
    }
  });
  const show = (x: string) => !hidden.includes(x);
  const flip = (x: string) => {
    const next = show(x) ? [...hidden, x] : hidden.filter((h) => h !== x);
    setHidden(next);
    try {
      localStorage.setItem(HIDDEN_KEY, JSON.stringify(next));
    } catch {
      // kept for this visit only
    }
  };
  // The chart is drawn at the width it has, so a wide screen gives it room instead of enlarging its text.
  const [chartWidth, setChartWidth] = useState(690);
  const chartBox = useCallback((el: HTMLDivElement | null) => {
    if (!el) return;
    const measure = () => setChartWidth(Math.max(280, Math.round(el.clientWidth)));
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  const [hoveredMonth, setHoveredMonth] = useState<string | null>(null);

  const compFilter = state.selectedCompanyId;
  const isMonth = /^\d{4}-\d{2}$/.test(dateFilter);
  const activeMonthForCap = isMonth ? dateFilter : currentMonthISO();

  // The chart always shows one full year, so quiet months stay visible.
  const chartYear = dateFilter.startsWith('fy:') ? Number(dateFilter.slice(3)) : isMonth ? (periods.years.find((y) => periods.fyMonths(y).includes(dateFilter)) ?? periods.thisFy) : periods.thisFy;
  const availableMonths = periods.fyMonths(chartYear);

  const filteredTxns = useMemo(() => {
    return state.transactions.filter((t) => {
      if (compFilter !== 'all' && t.companyId !== compFilter) return false;
      if (!inPeriod(t.date, dateFilter, periods.start)) return false;
      return true;
    });
  }, [state.transactions, compFilter, dateFilter, periods.start]);

  const filteredAccounts = useMemo(
    () => state.accounts.filter((a) => !a.archived && (compFilter === 'all' || a.companyId === compFilter)),
    [state.accounts, compFilter]
  );

  const filteredFacilities = useMemo(
    () => state.facilities.filter((f) => compFilter === 'all' || f.companyId === compFilter || f.toCompanyId === compFilter),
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
          inPeriod(w.date, dateFilter, periods.start)
      )
      .reduce((s, w) => s + w.amount, 0);
    const empLoanOutstanding = filteredEmpLoans.reduce(
      (s, l) => s + loanLeft(l),
      0
    );
    const empLoanRecovered = filteredEmpLoans.reduce((s, l) => s + l.recoveredAmount, 0);
    const empLoanTotal = filteredEmpLoans.reduce((s, l) => s + l.principalAmount, 0);

    const bankCashBalance = filteredAccounts
      .filter((a) => a.type !== 'Corporate Card')
      .reduce((s, a) => s + a.balance, 0);

    const totalBorrow = filteredFacilities
      .filter((f) => f.nature === 'Borrowing')
      .reduce((s, f) => s + loanLeft(f), 0);
    const totalLend = filteredFacilities
      .filter((f) => f.nature === 'Lending')
      .reduce((s, f) => s + loanLeft(f), 0);
    const interCompany = filteredFacilities
      .filter((f) => f.nature === 'Inter-Company')
      .reduce((s, f) => s + loanLeft(f), 0);

    const taxes = taxEntries(state, compFilter).filter((e) => inPeriod(e.date, dateFilter, periods.start));
    const tax = (kind: string) => taxes.filter((e) => e.kind === kind).reduce((n, e) => n + e.tax, 0);
    const gstCollected = tax('GST Output');
    const gstPaid = tax('GST Input');
    const netGstPayable = gstCollected - gstPaid;
    const tdsReceivable = tax('TDS Receivable');
    const tdsPayable = tax('TDS Payable');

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
      tdsReceivable,
      tdsPayable,
    };
  }, [filteredTxns, filteredAccounts, filteredFacilities, filteredEmpLoans, state, compFilter, dateFilter, periods.start]);

  // Chart data (100% derived from actual ledger transactions)
  const monthlySeries = useMemo(() => {
    return availableMonths.map((ym) => {
      const [y, m] = ym.split('-').map(Number);
      const label = new Date(y, m - 1, 1).toLocaleDateString('en-US', { month: 'short' });
      const sum = (type: string) =>
        state.transactions
          .filter((t) => (compFilter === 'all' || t.companyId === compFilter) && t.type === type && t.date.startsWith(ym))
          .reduce((n, t) => n + t.amount, 0);
      return {
        key: ym,
        label,
        income: sum('Income'),
        expense: sum('Expense'),
      };
    });
  }, [chartYear, periods.start, state.transactions, compFilter]);

  // Round the axis up to a clean number: 1, 2, 2.5 or 5 times a power of ten.
  const peak = Math.max(1000, ...monthlySeries.map((m) => Math.max(m.income, m.expense)));
  const power = 10 ** Math.floor(Math.log10(peak));
  const maxChartVal = [1, 1.2, 1.5, 2, 2.5, 5, 10].map((n) => n * power).find((n) => n >= peak) || peak;

  // Income Breakdown Donut (sums 100% of filtered income so center matches Total Income KPI)
  const incomeBreakdown = useMemo(() => {
    const map = new Map<string, number>();
    filteredTxns
      .filter((t) => t.type === 'Income')
      .forEach((t) => {
        const key = t.party || 'Not categorized';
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
        const label = t.staffPay ? (t.staffPay === 'Salary' ? 'Salaries' : 'Bonus & Extra Pay') : tag?.name || folder?.name || 'Other';
        map.set(label, (map.get(label) || 0) + t.amount);
      });
    const all = Math.max(1, [...map.values()].reduce((n, v) => n + v, 0));
    return [...map.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([label, amount]) => ({ label, amount, pct: Math.round((amount / all) * 100) }));
  }, [filteredTxns, state.folders, state.tags]);

  // Company-wise comparison
  const companyRows = useMemo(() => {
    return state.companies.map((c) => {
      const inc = state.transactions
        .filter((t) => t.companyId === c.id && inPeriod(t.date, dateFilter, periods.start) && t.type === 'Income')
        .reduce((s, t) => s + t.amount, 0);
      const exp = state.transactions
        .filter((t) => t.companyId === c.id && inPeriod(t.date, dateFilter, periods.start) && t.type === 'Expense')
        .reduce((s, t) => s + t.amount, 0);
      const due = openInvoices(state, c.id, todayISO()).reduce((n, r) => n + r.inr, 0);
      return { company: c, income: inc, expense: exp, net: inc - exp, due };
    });
  }, [state, dateFilter, periods.start]);

  const receivables = useMemo(() => {
    const rows = openInvoices(state, compFilter, todayISO());
    const sum = (keep: (r: (typeof rows)[number]) => boolean) => rows.filter(keep).reduce((n, r) => n + r.inr, 0);
    return {
      totalDue: sum(() => true),
      fresh: sum((r) => r.late <= 30),
      mid: sum((r) => r.late > 30 && r.late <= 60),
      old: sum((r) => r.late > 60),
    };
  }, [state, compFilter]);

  const partnerRows = useMemo(() => {
    return activePartners(state).map((p) => {
      const cap = p.monthlyLimit || state.withdrawalPolicy.globalMonthlyLimit;
      const drawn = state.withdrawals
        .filter((w) => w.partnerId === p.id && w.status === 'Completed' && w.date.startsWith(activeMonthForCap))
        .reduce((s, w) => s + w.amount, 0);
      const pct = cap > 0 ? Math.round((drawn / cap) * 100) : 0;
      return { ...p, drawn, cap, pct };
    });
  }, [state, activeMonthForCap]);

  const go = (page: PageId) => () => goTo(page);

  if (state.accounts.length === 0 && state.transactions.length === 0)
    return (
      <div className="space-y-5">
        <h2 className="text-[24px] font-semibold leading-[32px]">Dashboard</h2>
        <div className="grid border border-[#e2e8f0] sm:grid-cols-2 lg:grid-cols-4">
          {[
            ['Bank & Cash Balance', 'No bank accounts added yet'],
            ['Total Income (This Month)', '0 receipts recorded'],
            ['Total Expenses (This Month)', '0 payouts recorded'],
            ['Outstanding Receivables', `${state.invoices.length} open invoices`],
          ].map(([l, n]) => (
            <div key={l} className="border-b border-r border-[#e2e8f0] p-4 last:border-r-0 lg:border-b-0">
              <p className="text-[11px] font-medium text-[#475569]">{l}</p>
              <p className="text-[18px] font-semibold leading-[28px]">₹ 0</p>
              <p className="mt-2 text-[11px] text-[#64748b]">{n}</p>
            </div>
          ))}
        </div>
        <section className={`${card} p-8`}>
          <h3 className="text-[18px] font-semibold">Get started with BalanceOS</h3>
          <p className="mt-1 text-[13px] text-[#475569]">Four steps to see your money here. Start with an account.</p>
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {(
              [
                [Landmark, '1. Add Bank & Cash', 'Add HDFC, ICICI, or Petty Cash with opening balances.', go('banking')],
                [FileUp, '2. Import Statement', 'Upload your bank’s CSV file to auto-populate the ledger.', go('transactions')],
                [Receipt, '3. Create an Invoice', 'Issue a GST tax invoice and track TDS & payments.', () => onQuickCreate('invoice')],
                [Calendar, '4. Add Transaction', 'Record your first income, expense, or project spend.', () => onQuickCreate('expense')],
              ] as const
            ).map(([I, t, d, f]) => (
              <button key={t} type="button" onClick={f} className="rounded-[8px] border border-[#e2e8f0] p-4 text-left hover:border-[#0b63e5]">
                <span className="flex h-9 w-9 items-center justify-center rounded-[8px] bg-[#e0e7ff] text-[#004cb6]">
                  <I className="h-4 w-4" />
                </span>
                <span className="mt-3 block text-[14px] font-medium">{t}</span>
                <span className="mt-1 block text-[12px] text-[#475569]">{d}</span>
              </button>
            ))}
          </div>
        </section>
      </div>
    );

  const net = kpis.netGstPayable;
  /** Red is spent or owed, green is earned or to come back. */
  const figures: Array<[string, number, PageId, string?]> = [
    ['Total Expense', kpis.totalExpense, 'transactions', 'text-[#b91c1c]'],
    ['Total Income', kpis.totalIncome, 'transactions', 'text-[#15803d]'],
    ['Total Withdraw', kpis.totalWithdraw, 'withdrawals'],
    ['Total Employee Loan', kpis.empLoanOutstanding, 'employee-loans'],
    ['Bank & Cash Balance', kpis.bankCashBalance, 'banking'],
    ['Total Borrow', kpis.totalBorrow, 'borrow-lend', 'text-[#b91c1c]'],
    ['Total Lend', kpis.totalLend, 'borrow-lend', 'text-[#15803d]'],
    [net < 0 ? 'Total GST Credit' : 'Total GST Payable', Math.abs(net), 'taxes'],
    ['Total TDS', kpis.tdsPayable, 'taxes'],
    ['Company-Interchange', kpis.interCompany, 'borrow-lend'],
  ];
  const position = kpis.totalLend - kpis.totalBorrow;
  const W = chartWidth;
  const H = 230;
  const left = 44;
  const base = 196;
  const top = 32;
  const slot = (W - left) / monthlySeries.length;
  const y = (v: number) => base - (v / maxChartVal) * (base - top);
  const bar = Math.min(26, slot * 0.3);
  const hover = monthlySeries.find((m) => m.key === hoveredMonth);
  const cards = filteredAccounts.filter((a) => a.type !== 'Corporate Card').sort((a, b) => b.balance - a.balance);
  const bigAccount = Math.max(1, ...cards.map((a) => a.balance));
  const recent = filteredTxns.slice(0, 5);
  let turn = 0;
  const row3 = 'grid gap-4 md:grid-cols-2 xl:grid-cols-3';
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-[24px] font-semibold leading-[32px] tracking-[-0.24px]">Dashboard</h2>
        <div className="flex flex-wrap items-center gap-3 text-[12px] font-medium">
          <label className="relative flex h-[32px] w-[250px] items-center rounded-[8px] border border-[#e2e8f0] bg-[#f8fafc]">
            <Building2 className="pointer-events-none absolute left-2.5 h-4 w-4 text-[#475569]" />
            <select aria-label="Company" value={compFilter} onChange={(e) => setSelectedCompanyId(e.target.value)} className="h-full w-full truncate rounded-[8px] bg-transparent pl-[30px]">
              <option value="all">All Companies</option>
              {state.companies.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <label className="relative flex h-[32px] items-center rounded-[8px] border border-[#e2e8f0] bg-[#f8fafc]">
            <Icon name="calendar" className="pointer-events-none absolute left-2.5" />
            <select aria-label="Period" value={dateFilter} onChange={(e) => setDateFilter(e.target.value)} className="h-full rounded-[8px] bg-transparent pl-[32px]">
              <option value="all">All time</option>
              {periods.years.map((v) => (
                <option key={v} value={`fy:${v}`}>
                  {periods.fyLabel(v)}
                </option>
              ))}
              {periods.months.map((m) => (
                <option key={m} value={m}>
                  {periods.label(m)}
                </option>
              ))}
            </select>
          </label>
          <button type="button" popoverTarget="dashboard-elements" className="flex h-[32px] items-center gap-2 rounded-[8px] border border-[#e2e8f0] px-2.5 hover:bg-[#f8fafc]" style={{ anchorName: '--elements' } as React.CSSProperties}>
            <SlidersHorizontal className="h-4 w-4" /> {hidden.length ? `${ELEMENTS.length - hidden.length} Elements` : 'All Elements'}
          </button>
          <div id="dashboard-elements" popover="auto" className="fixed inset-auto right-8 top-[136px] m-0 w-[240px] rounded-[8px] border border-[#e2e8f0] bg-white p-1 shadow-lg">
            {ELEMENTS.map((x) => (
              <label key={x} className="flex cursor-pointer items-center gap-2.5 rounded-[6px] px-3 py-2 text-[13px] font-normal hover:bg-[#f1f5f9]">
                <input type="checkbox" checked={show(x)} onChange={() => flip(x)} className="round-check" /> {x}
              </label>
            ))}
          </div>
        </div>
      </div>

      {show('Key Figures') && (
        <section aria-label="Key figures" className="grid grid-cols-2 gap-px border border-[#e2e8f0] bg-[#e2e8f0] md:grid-cols-5">
          {figures.map(([l, v, page, color = '']) => (
            <button key={l} type="button" onClick={go(page)} className="h-[72px] min-w-0 bg-white px-4 text-left hover:bg-[#f8fafc]">
              <span className="block truncate text-[11px] font-medium leading-[16px] text-[#475569]">{l}</span>
              <span className={`mt-0.5 block text-[18px] font-semibold leading-[26px] tabular-nums ${color}`}>{formatINR(v)}</span>
            </button>
          ))}
        </section>
      )}

      {(show('Income vs Expense') || show('Partner Withdrawals')) && (
        <div className="grid gap-6 xl:grid-cols-[1fr_358px]">
          {show('Income vs Expense') && (
            <section className={`${card} min-w-0 p-6`}>
              <div className="flex items-center justify-between">
                <h3 className="text-[16px] font-semibold leading-[24px]">Income vs Expense</h3>
                <span className="flex gap-4 text-[12px] text-[#475569]">
                  <span className="flex items-center gap-1.5">
                    <i className="h-2.5 w-2.5 rounded-full bg-[#0b63e5]" /> Income
                  </span>
                  <span className="flex items-center gap-1.5">
                    <i className="h-2.5 w-2.5 rounded-full bg-[#64748b]" /> Expense
                  </span>
                </span>
              </div>
              <p className="mt-2 h-5 text-right text-[12px] tabular-nums text-[#475569]" aria-live="polite">
                {hover && (
                  <>
                    {hover.label}: Income <b className="text-[#0f172a]">{formatINR(hover.income)}</b> • Expense <b className="text-[#0f172a]">{formatINR(hover.expense)}</b>
                  </>
                )}
              </p>
              <div ref={chartBox}>
                <svg viewBox={`0 0 ${W} ${H}`} height={H} role="img" aria-label="Income and expense by month" className="block w-full" onMouseLeave={() => setHoveredMonth(null)}>
                  {[0, 0.25, 0.5, 0.75, 1].map((k) => (
                    <g key={k}>
                      <line x1={left} x2={W} y1={y(maxChartVal * k)} y2={y(maxChartVal * k)} stroke="#e2e8f0" strokeDasharray={k ? '3 3' : undefined} />
                      <text x={left - 12} y={y(maxChartVal * k) + 4} textAnchor="end" fontSize="10.5" fill="#64748b">
                        {k ? short(maxChartVal * k) : 0}
                      </text>
                    </g>
                  ))}
                  {monthlySeries.map((m, i) => {
                    const mid = left + slot * (i + 0.5);
                    const col = (x: number, v: number, fill: string) => v > 0 && <rect x={x} y={y(v)} width={bar} height={base - y(v)} rx="2" fill={fill} />;
                    return (
                      <g key={m.key} onMouseEnter={() => setHoveredMonth(m.key)}>
                        <rect x={left + slot * i} y={top} width={slot} height={H - top} fill={hoveredMonth === m.key ? '#f1f5f9' : 'transparent'} />
                        {col(mid - bar - 2.5, m.income, '#0b63e5')}
                        {col(mid + 2.5, m.expense, '#94a3b8')}
                        <text x={mid} y={base + 18} textAnchor="middle" fontSize="10.5" fill="#475569">
                          {m.label}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>
            </section>
          )}
          {show('Partner Withdrawals') && (
            <Widget title="Partner Withdrawals" link="View All →" onLink={go('withdrawals')}>
              <div className="mb-2 max-h-[330px] space-y-1.5 overflow-y-auto">
                {partnerRows.map((p) => (
                  <div key={p.id} className={`rounded-[8px] border px-2 py-1.5 ${usageTone(p.pct).box}`}>
                    <p className="flex justify-between gap-2 text-[12px] font-medium leading-[16px]">
                      <span className="truncate">
                        {p.name} <span className="text-[11px] text-[#004cb6]">({p.email.toLowerCase() === state.currentUser.email.toLowerCase() ? 'You' : 'Partner'})</span>
                      </span>
                      <span className={`shrink-0 ${usageTone(p.pct).text}`}>{formatINR(p.drawn)}</span>
                    </p>
                    <div className="my-1.5 h-1.5 overflow-hidden rounded-full bg-white">
                      <div className="h-full rounded-full" style={{ width: `${Math.min(100, p.pct)}%`, background: usageTone(p.pct).bar }} />
                    </div>
                    <p className="text-[10px] text-[#475569]">
                      {p.pct}% of {formatINR(p.cap)} monthly limit
                    </p>
                  </div>
                ))}
                {!partnerRows.length && <p className="py-8 text-center text-[13px] text-[#64748b]">No partners added yet.</p>}
              </div>
              <div className="mt-auto flex justify-between border-t border-[#e2e8f0] pt-2 text-[12px]">
                <span className="text-[#475569]">
                  Total: <b className="font-semibold text-[#0f172a]">{formatINR(partnerRows.reduce((n, p) => n + p.drawn, 0))}</b>
                </span>
                <button type="button" onClick={() => onQuickCreate('withdraw')} className={linkBtn}>
                  + Record
                </button>
              </div>
            </Widget>
          )}
        </div>
      )}

      {(show('Income Breakdown') || show('Borrow & Lend') || show('Loans & Recovery')) && (
        <div className={row3}>
          {show('Income Breakdown') && (
            <Widget title="Income Breakdown">
              <div className="relative mx-auto h-[134px] w-[134px]">
                <svg viewBox="0 0 134 134" role="img" aria-label="Income by client" className="-rotate-90">
                  <circle cx="67" cy="67" r="57" fill="none" stroke="#f1f5f9" strokeWidth="20" />
                  {incomeBreakdown.items.map(([k, v], i) => {
                    const c = 2 * Math.PI * 57;
                    const len = (v / Math.max(1, incomeBreakdown.total)) * c;
                    const at = turn;
                    turn += len;
                    return (
                      <circle key={k} cx="67" cy="67" r="57" fill="none" stroke={COLORS[i]} strokeWidth="20" strokeDasharray={`${len} ${c - len}`} strokeDashoffset={-at}>
                        <title>{`${k}: ${formatINR(v)}`}</title>
                      </circle>
                    );
                  })}
                </svg>
                <p className="absolute inset-0 flex items-center justify-center text-[13px] font-semibold">₹ {short(incomeBreakdown.total)}</p>
              </div>
              <ul className="mt-6 space-y-1 text-[12px]">
                {incomeBreakdown.items.map(([k, v], i) => (
                  <li key={k} className="flex items-center gap-1.5">
                    <i className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: COLORS[i] }} />
                    <span className="flex-1 truncate">{k}</span>
                    <span className="tabular-nums">{formatINR(v)}</span>
                  </li>
                ))}
                {!incomeBreakdown.items.length && <li className="text-center text-[#64748b]">No income in this period.</li>}
              </ul>
            </Widget>
          )}
          {show('Borrow & Lend') && (
            <Widget title="Borrow & Lend" link="View Ledger →" onLink={go('borrow-lend')}>
              <div className="space-y-2">
                {(
                  [
                    ['Borrowed', kpis.totalBorrow, 'border-[#fecaca] bg-[#fef2f2] text-[#991b1b]'],
                    ['Lent', kpis.totalLend, 'border-[#bbf7d0] bg-[#f0fdf4] text-[#14532d]'],
                    ['Inter-company', kpis.interCompany, 'border-[#fde68a] bg-[#fffbeb] text-[#78350f]'],
                  ] as const
                ).map(([l, v, c]) => (
                  <div key={l} className={`flex h-12 items-center justify-between rounded-[8px] border px-2.5 ${c}`}>
                    <span className="text-[12px]">{l}</span>
                    <span className="text-[18px] font-semibold tabular-nums">{formatINR(v)}</span>
                  </div>
                ))}
              </div>
              <p className="mt-4 flex justify-between border-t border-[#e2e8f0] pt-1.5 text-[12px]">
                <span className="text-[#475569]">Net Position:</span>
                <span className="font-semibold">
                  {formatINR(Math.abs(position))} {position < 0 ? 'Liability' : 'Receivable'}
                </span>
              </p>
            </Widget>
          )}
          {show('Loans & Recovery') && (
            <Widget title="Loans & Recovery" link="View All →" onLink={go('employee-loans')}>
              <div className="mt-2 space-y-2">
                <div className="rounded-[8px] bg-[#f8fafc] px-2.5 py-2">
                  <p className="text-[12px] text-[#475569]">Pending Balance</p>
                  <p className="text-[18px] font-semibold leading-[26px]">{formatINR(kpis.empLoanOutstanding)}</p>
                </div>
                <div className="rounded-[8px] bg-[#f0fdf4] px-2.5 py-2 text-[#14532d]">
                  <p className="text-[12px]">Recovered</p>
                  <p className="text-[18px] font-semibold leading-[26px]">{formatINR(kpis.empLoanRecovered)}</p>
                </div>
              </div>
              <div className="mt-6 border-t border-[#e2e8f0] pt-1.5 text-right">
                <button type="button" onClick={() => onQuickCreate('employee:loan-back')} className={linkBtn}>
                  + Record Recovery
                </button>
              </div>
            </Widget>
          )}
        </div>
      )}

      {(show('Tag-wise Expenses') || show('Company-wise Comparison')) && (
        <div className="grid gap-4 xl:grid-cols-[457fr_647fr]">
          {show('Tag-wise Expenses') && (
            <Widget title="Tag-wise Expenses" link="View Folders" onLink={go('folders')}>
              <div className="space-y-4">
                {tagExpenses.map((t, i) => (
                  <div key={t.label}>
                    <p className="mb-1.5 flex justify-between text-[12px] font-medium">
                      <span>{t.label}</span>
                      <span className="tabular-nums">
                        {formatINR(t.amount)} ({t.pct}%)
                      </span>
                    </p>
                    <Bar pct={t.pct} color={TAG_COLORS[i]} />
                  </div>
                ))}
                {!tagExpenses.length && <p className="py-8 text-center text-[13px] text-[#64748b]">No expenses in this period.</p>}
              </div>
            </Widget>
          )}
          {show('Company-wise Comparison') && (
            <Widget title="Company-wise Comparison">
              <div className="overflow-hidden rounded-[8px] border border-[#e2e8f0]">
                <Table heads={['Company', 'Income>', 'Expenses>', 'Net Profit>', 'Receivables>']}>
                  {companyRows.map((c) => (
                    <tr key={c.company.id} className="h-[56px] text-[13px] [&>td]:px-3">
                      <td>
                        <p className="text-[12px] font-medium">{c.company.name}</p>
                        <p className="mt-1 text-[12px] text-[#475569]">{c.company.state}</p>
                      </td>
                      <td className="whitespace-nowrap text-right">{formatINR(c.income)}</td>
                      <td className="whitespace-nowrap text-right text-[#475569]">{formatINR(c.expense)}</td>
                      <td className={`whitespace-nowrap text-right text-[12px] font-medium ${c.net < 0 ? 'text-[#b91c1c]' : 'text-[#15803d]'}`}>{formatINR(c.net)}</td>
                      <td className="whitespace-nowrap text-right">{formatINR(c.due)}</td>
                    </tr>
                  ))}
                </Table>
              </div>
            </Widget>
          )}
        </div>
      )}

      {(show('Bank & Cash Accounts') || show('Receivables') || show('GST & TDS Snapshot')) && (
        <div className={`${row3} xl:gap-6`}>
          {show('Bank & Cash Accounts') && (
            <Widget title="Bank & Cash Accounts" link="Manage" onLink={go('banking')}>
              <div className="space-y-5">
                {cards.slice(0, 4).map((a, i) => (
                  <div key={a.id}>
                    <p className="mb-1.5 flex justify-between gap-3 text-[12px]">
                      <span className="truncate">
                        {a.displayName}
                        {accountTail(a) && ` (••${accountTail(a)})`}
                      </span>
                      <span className={`shrink-0 font-medium tabular-nums ${a.balance < 0 ? 'text-[#b91c1c]' : ''}`}>{formatINR(a.balance)}</span>
                    </p>
                    <Bar pct={(a.balance / bigAccount) * 100} color={['#004cb6', '#15803d', '#4f5f94', '#b45309'][i]} />
                  </div>
                ))}
              </div>
            </Widget>
          )}
          {show('Receivables') && (
            <Widget title="Receivables" link="Invoices" onLink={go('invoices')}>
              <div className="flex h-[70px] items-center justify-between rounded-[8px] border border-[#e2e8f0] bg-[#f8fafc] px-2">
                <span className="text-[11px] font-semibold text-[#475569]">Receivable</span>
                <span className="text-[16px] font-semibold text-[#b45309]">{formatINR(receivables.totalDue)}</span>
              </div>
              <p className="mt-4 text-[11px] font-semibold text-[#475569]">Receivables Breakdown</p>
              <div className="mt-1.5 flex h-3 overflow-hidden rounded-full bg-[#f1f5f9]">
                {(
                  [
                    [receivables.fresh, '#15803d'],
                    [receivables.mid, '#b45309'],
                    [receivables.old, '#b91c1c'],
                  ] as const
                ).map(([v, c]) => (
                  <div key={c} style={{ width: `${(v / Math.max(1, receivables.totalDue)) * 100}%`, background: c }} />
                ))}
              </div>
              <p className="mt-2 flex justify-between text-[12px] text-[#475569]">
                <span>0–30d: ₹ {short(receivables.fresh)}</span>
                <span>31–60d: ₹ {short(receivables.mid)}</span>
                <span className="text-[#b91c1c]">60+: ₹ {short(receivables.old)}</span>
              </p>
            </Widget>
          )}
          {show('GST & TDS Snapshot') && (
            <Widget title="GST & TDS Snapshot" link="View Details" onLink={go('taxes')}>
              <dl className="divide-y divide-[#e2e8f0] text-[12px]">
                {(
                  [
                    ['GST Collected (Income)', formatINR(kpis.gstCollected), ''],
                    ['GST Paid (Expenses)', `- ${formatINR(kpis.gstPaid)}`, 'text-[#15803d]'],
                    [net < 0 ? 'Net GST Credit' : 'Net GST Payable', formatINR(Math.abs(net)), 'text-[#b45309]'],
                    ['TDS Deduction', formatINR(kpis.tdsPayable), 'text-[#004cb6]'],
                  ] as const
                ).map(([k, v, c], i) => (
                  <div key={k} className="flex justify-between py-2.5">
                    <dt className={i === 2 ? 'font-medium' : 'text-[#475569]'}>{k}</dt>
                    <dd className={`font-medium tabular-nums ${c}`}>{v}</dd>
                  </div>
                ))}
              </dl>
            </Widget>
          )}
        </div>
      )}

      {show('Recent Ledger Transactions') && (
        <Widget title="Recent Ledger Transactions" link={`View all ${filteredTxns.length} transactions →`} onLink={go('transactions')}>
          <div className="table-wrapper">
            <table className="w-full text-left text-[14px] tabular-nums">
              <thead>
                <tr className="text-[11px] text-[#475569] [&>th]:whitespace-nowrap [&>th]:pb-2 [&>th]:pr-6 [&>th]:font-semibold">
                  <th>TXN DATE</th>
                  <th>FOLDER / CATEGORY</th>
                  <th>DESCRIPTION</th>
                  <th>ACCOUNT</th>
                  <th className="!pr-0 text-right">AMOUNT</th>
                </tr>
              </thead>
              <tbody>
                {recent.map((t) => (
                  <tr
                    key={t.id}
                    onClick={() => {
                      if (!can('transactions')) return;
                      goTo('transactions', { kind: 'open', id: t.id });
                    }}
                    className="h-[37px] cursor-pointer border-t border-[#e2e8f0] hover:bg-[#f8fafc] [&>td]:pr-6"
                  >
                    <td className="whitespace-nowrap text-[#475569]">{formatDisplayDate(t.date)}</td>
                    <td className="text-[#475569]">{((t.type === 'Income' || t.type === 'Expense') && state.folders.find((f) => f.id === t.folderId)?.name) || t.type}</td>
                    <td className="font-medium">{t.remarks}</td>
                    <td className="whitespace-nowrap text-[#475569]">{t.paidById ? `Paid by ${state.folders.find((f) => f.id === t.paidById)?.name || 'an employee'}` : state.accounts.find((a) => a.id === t.accountId)?.displayName}</td>
                    <td className="!pr-0 text-right">
                      <Amount t={t} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!recent.length && <p className="py-8 text-center text-[13px] text-[#64748b]">No transactions in this period.</p>}
          </div>
        </Widget>
      )}
    </div>
  );
};
