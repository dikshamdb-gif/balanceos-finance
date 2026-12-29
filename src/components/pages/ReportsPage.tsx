import React, { useState } from 'react';
import { Download } from 'lucide-react';
import { useFinance } from '../../context/FinanceContext';
import { cashFlow, profitAndLoss, receivables } from '../../lib/reports';
import { formatDisplayDate, formatINR, formatMoney, todayISO } from '../../utils/format';
import { EmptyState, PeriodSelect, Table, Tile, card, plainBtn, useExport, usePeriods } from '../ui/Kit';

type Tab = 'pl' | 'cash' | 'due';

const Lines: React.FC<{ title: string; rows: Array<{ label: string; value: number }>; total: number; color: string }> = ({ title, rows, total, color }) => (
  <div className={`${card} p-5`}>
    <div className="flex items-baseline justify-between">
      <h2 className="text-[16px] font-semibold">{title}</h2>
      <span className="text-[16px] font-bold tabular-nums">{formatINR(total)}</span>
    </div>
    {!rows.length && <p className="py-8 text-center text-[13px] text-[#64748b]">Nothing in this period.</p>}
    <ul className="mt-4 space-y-3 text-[13px]">
      {rows.map((r) => (
        <li key={r.label}>
          <div className="flex justify-between gap-3">
            <span className="text-[#334155]">{r.label}</span>
            <span className="font-medium tabular-nums">
              {formatINR(r.value)} <span className="inline-block w-9 text-right text-[#64748b]">{Math.round((r.value / Math.max(1, total)) * 100)}%</span>
            </span>
          </div>
          <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-[#f1f5f9]">
            <div className="h-full rounded-full" style={{ width: `${(r.value / Math.max(1, total)) * 100}%`, background: color }} />
          </div>
        </li>
      ))}
    </ul>
  </div>
);

export const ReportsPage: React.FC<{ onOpenInvoice: (id: string) => void }> = ({ onOpenInvoice }) => {
  const { state, can } = useFinance();
  const periods = usePeriods();
  const exportCsv = useExport();
  const [tab, setTab] = useState<Tab>('pl');
  const [period, setPeriod] = useState(`fy:${periods.thisFy}`);
  const co = state.selectedCompanyId;
  const pl = profitAndLoss(state, co, period, periods.start);
  const cash = cashFlow(state, co, period, periods.start);
  const due = receivables(state, co, todayISO());
  const buckets = ['Not due yet', '1–30 days late', '31–60 days late', 'Over 60 days late'];

  const doExport = () => {
    if (tab === 'pl') return exportCsv('profit-and-loss', ['Section', 'Head', 'Amount'], [...pl.income.map((r) => ['Income', r.label, r.value]), ...pl.expense.map((r) => ['Expense', r.label, r.value]), ['Result', 'Profit', pl.profit]]);
    if (tab === 'cash') return exportCsv('cash-flow', ['Head', 'Money in', 'Money out'], [['Opening balance', cash.opening, ''], ...cash.lines.map((l) => [l.label, l.in, l.out]), ['Closing balance', cash.closing, '']]);
    return exportCsv('receivables', ['Invoice', 'Client', 'Due date', 'Days late', 'Currency', 'Due', 'Due in INR'], due.map((d) => [d.invoice.invoiceNo, d.invoice.client, d.invoice.dueDate, Math.max(0, d.late), d.invoice.currency, d.due, d.inr]));
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="tablist" aria-label="Reports" className="flex flex-wrap gap-2">
          {(
            [
              ['pl', 'Profit & Loss'],
              ['cash', 'Cash flow'],
              ['due', 'Money to collect'],
            ] as Array<[Tab, string]>
          ).map(([id, label]) => (
            <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)} className={`rounded-[8px] border px-3.5 py-2 text-[13px] font-medium ${tab === id ? 'border-[#004cb6] bg-[#004cb6] text-white' : 'border-[#e2e8f0] bg-white text-[#475569] hover:bg-[#f8fafc]'}`}>
              {label}
            </button>
          ))}
        </div>
        <div className="flex gap-2.5">
          {tab !== 'due' && <PeriodSelect value={period} onChange={setPeriod} />}
          <button type="button" className={plainBtn} onClick={doExport}>
            <Download className="h-4 w-4" /> Export
          </button>
        </div>
      </div>

      {tab === 'pl' && (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            <Tile label="Income" value={formatINR(pl.totalIncome)} color="text-[#16a34a]" />
            <Tile label="Expense" value={formatINR(pl.totalExpense)} color="text-[#dc2626]" />
            <Tile label={pl.profit >= 0 ? 'Profit' : 'Loss'} note={pl.totalIncome ? `${Math.round((pl.profit / pl.totalIncome) * 100)}% of income` : undefined} value={formatINR(pl.profit)} color={pl.profit >= 0 ? 'text-[#004cb6]' : 'text-[#dc2626]'} />
          </div>
          <p className="text-[12px] text-[#64748b]">On received and paid entries, without GST and before TDS. Loans, transfers and partner withdrawals are not income or expense.</p>
          <div className="grid gap-4 lg:grid-cols-2">
            <Lines title="Income" rows={pl.income} total={pl.totalIncome} color="#16a34a" />
            <Lines title="Expense" rows={pl.expense} total={pl.totalExpense} color="#dc2626" />
          </div>
        </>
      )}

      {tab === 'cash' && (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            <Tile label="Opening bank & cash" value={formatINR(cash.opening)} />
            <Tile label="Change" value={`${cash.closing >= cash.opening ? '+' : '-'} ${formatINR(Math.abs(cash.closing - cash.opening))}`} color={cash.closing >= cash.opening ? 'text-[#16a34a]' : 'text-[#dc2626]'} />
            <Tile label="Closing bank & cash" value={formatINR(cash.closing)} color="text-[#004cb6]" />
          </div>
          <Table className={card} heads={['Head', 'Money in>', 'Money out>', 'Net>']} empty={!cash.lines.length && <EmptyState title="Nothing in this period" />}>
            {cash.lines.map((l) => (
              <tr key={l.label}>
                <td className="px-5 py-3.5 font-medium">{l.label}</td>
                <td className="px-5 py-3.5 text-right text-[#16a34a]">{l.in ? formatINR(l.in) : '—'}</td>
                <td className="px-5 py-3.5 text-right text-[#dc2626]">{l.out ? formatINR(l.out) : '—'}</td>
                <td className="px-5 py-3.5 text-right font-semibold">{formatINR(l.in - l.out)}</td>
              </tr>
            ))}
          </Table>
        </>
      )}

      {tab === 'due' && (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {buckets.map((b) => {
              const rows = due.filter((d) => d.bucket === b);
              return <Tile key={b} label={b} note={`${rows.length} invoices`} value={formatINR(rows.reduce((n, d) => n + d.inr, 0))} color={b === buckets[0] ? undefined : 'text-[#dc2626]'} />;
            })}
          </div>
          <Table className={card} heads={['Invoice', 'Client', 'Due date', 'Late by', 'Due>', 'In ₹>']} empty={!due.length && <EmptyState title="Nothing to collect" text="Every invoice is paid." />}>
            {due.map((d) => (
              <tr key={d.invoice.id} onClick={() => can('invoices') && onOpenInvoice(d.invoice.id)} className="cursor-pointer hover:bg-[#f8fafc]">
                <td className="px-5 py-3.5 font-mono text-[12px] font-semibold text-[#004cb6]">{d.invoice.invoiceNo}</td>
                <td className="px-5 py-3.5 font-medium">{d.invoice.client}</td>
                <td className="whitespace-nowrap px-5 py-3.5">{formatDisplayDate(d.invoice.dueDate)}</td>
                <td className={`whitespace-nowrap px-5 py-3.5 ${d.late > 0 ? 'font-semibold text-[#dc2626]' : 'text-[#64748b]'}`}>{d.late > 0 ? `${d.late} days` : 'On time'}</td>
                <td className="whitespace-nowrap px-5 py-3.5 text-right">{formatMoney(d.due, d.invoice.currency)}</td>
                <td className="whitespace-nowrap px-5 py-3.5 text-right font-semibold">{formatINR(d.inr)}</td>
              </tr>
            ))}
          </Table>
        </>
      )}
    </div>
  );
};
