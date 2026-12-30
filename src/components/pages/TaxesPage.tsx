import React, { useMemo, useState } from 'react';
import { Download } from 'lucide-react';
import { useFinance } from '../../context/FinanceContext';
import { useKept } from '../../context/trail';
import { inPeriod } from '../../lib/ledger';
import { taxEntries, type TaxKind } from '../../lib/reports';
import { formatDisplayDate, formatINR } from '../../utils/format';
import { Badge } from '../ui/Badge';
import { EmptyState, FilterSelect, MonthPager, Pager, SearchBox, Strip, Table, Two, card, plainBtn, rowCls, useExport, usePaged, usePeriods } from '../ui/Kit';

const TONE = { 'GST Output': 'blue', 'GST Input': 'green', 'TDS Receivable': 'slate', 'TDS Payable': 'amber' } as const;
const NAME: Record<TaxKind, string> = { 'GST Output': 'GST Collected', 'GST Input': 'GST Paid', 'TDS Receivable': 'TDS by Client', 'TDS Payable': 'TDS Deducted' };

export const TaxesPage: React.FC = () => {
  const { state, can, goTo } = useFinance();
  const exportCsv = useExport();
  const periods = usePeriods();
  const [search, setSearch] = useKept('taxes.search', '');
  const [kind, setKind] = useKept('taxes.kind', 'all');
  const [period, setPeriod] = useKept('taxes.period', `fy:${periods.thisFy}`);

  const inScope = useMemo(() => taxEntries(state, state.selectedCompanyId).filter((e) => inPeriod(e.date, period, periods.start)), [state, period, periods.start]);
  const q = search.trim().toLowerCase();
  const rows = inScope.filter((e) => (kind === 'all' || e.kind === kind) && (!q || `${e.party} ${e.code} ${e.details}`.toLowerCase().includes(q)));
  const sum = (k: TaxKind) => inScope.filter((e) => e.kind === k).reduce((n, e) => n + e.tax, 0);
  const count = (k: TaxKind) => inScope.filter((e) => e.kind === k).length;
  const net = sum('GST Output') - sum('GST Input');

  const label = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
  const paged = usePaged(rows, 'list', [search, kind, period, state.selectedCompanyId].join('|'));
  const gst = (e: (typeof rows)[number]) => (e.kind.startsWith('GST') ? e.tax : 0);
  const tds = (e: (typeof rows)[number]) => (e.kind.startsWith('TDS') ? e.tax : 0);
  const all = (f: (e: (typeof rows)[number]) => number) => formatINR(rows.reduce((n, e) => n + f(e), 0));

  return (
    <div className="space-y-5">
      <Strip
        items={[
          { label: 'GST Collected (Income)', note: label(count('GST Output'), 'Invoice', 'Invoices'), value: formatINR(sum('GST Output')) },
          { label: 'GST Paid (Expenses)', note: label(count('GST Input'), 'Bill', 'Bills'), value: formatINR(sum('GST Input')), color: 'text-[#15803d]' },
          { label: net >= 0 ? 'Net GST Payable' : 'Net GST Credit', note: label(count('GST Output') + count('GST Input'), 'Txn', 'Txns'), value: formatINR(Math.abs(net)), color: 'text-[#b45309]' },
          { label: 'TDS Deducted', note: label(count('TDS Payable'), 'TDS Entry', 'TDS Entries'), value: formatINR(sum('TDS Payable')), color: 'text-[#004cb6]' },
        ]}
      />
      <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 rounded-[12px] bg-[#f8fafc] px-4 py-4 text-[13px] tabular-nums">
        <span>
          GST Collected <b className="ml-1 font-semibold">{formatINR(sum('GST Output'))}</b>
        </span>
        <span aria-hidden="true">−</span>
        <span>
          GST Paid <b className="ml-1 font-semibold text-[#15803d]">{formatINR(sum('GST Input'))}</b>
        </span>
        <span aria-hidden="true">=</span>
        <span>
          {net >= 0 ? 'Net GST Payable' : 'Net GST Credit'} <b className="ml-1 font-semibold text-[#b45309]">{formatINR(Math.abs(net))}</b>
        </span>
      </div>
      <div className={`${card} overflow-hidden`}>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e2e8f0] p-4">
          <SearchBox label="Search tax entries" value={search} onChange={setSearch} />
          <div className="flex flex-wrap gap-2">
            <FilterSelect label="Category" value={kind} onChange={setKind} options={[['all', 'All Category'], ...(Object.entries(NAME) as Array<[string, string]>)]} />
            <MonthPager value={period} onChange={setPeriod} />
            <button type="button" aria-label="Export tax entries" title="Export" className={`${plainBtn} !px-2.5`} onClick={() => exportCsv('tax-register', ['Txn / Invoice Date', 'Document', 'Party', 'Tax', 'Rate %', 'Taxable value', 'Tax amount'], rows.map((e) => [e.date, e.code, e.party, e.kind, e.rate, e.taxable, e.tax]))}>
              <Download className="h-4 w-4" />
            </button>
          </div>
        </div>
        <Table heads={['Txn / Invoice Date', 'Party & Description', 'Category', 'Base Amount>', 'GST>', 'TDS>', 'Total>']} empty={!rows.length && <EmptyState title="No tax entries here" text="GST and TDS appear when an invoice, income or expense includes them." />}>
          {paged.shown.map((e) => (
            <tr
              key={e.id}
              className={rowCls}
              onClick={() => {
                if (e.open.page === 'invoices') {
                  if (can('invoices')) goTo('invoices', { kind: 'open', id: e.open.id });
                } else if (can('transactions')) {
                  goTo('transactions', { kind: 'open', id: e.open.id });
                }
              }}
            >
              <td className="whitespace-nowrap">
                <Two a={formatDisplayDate(e.date)} b={e.code} mono />
              </td>
              <td>
                <Two a={e.party} b={e.details} />
              </td>
              <td>
                <Badge label={`${NAME[e.kind]} ${e.rate}%`} tone={TONE[e.kind]} />
              </td>
              <td className="whitespace-nowrap text-right">{formatINR(e.taxable)}</td>
              <td className="whitespace-nowrap text-right">{gst(e) ? formatINR(gst(e)) : '—'}</td>
              <td className="whitespace-nowrap text-right">{tds(e) ? formatINR(tds(e)) : '—'}</td>
              <td className="whitespace-nowrap text-right font-medium">{formatINR(e.taxable + gst(e) - tds(e))}</td>
            </tr>
          ))}
          <tr className="bg-[#f8fafc] font-semibold [&>td]:px-4 [&>td]:py-3">
            <td colSpan={4}>Total tax ({rows.length} entries)</td>
            <td className="whitespace-nowrap text-right">{all(gst)}</td>
            <td className="whitespace-nowrap text-right">{all(tds)}</td>
            <td />
          </tr>
        </Table>
        <Pager p={paged} noun="entries" />
      </div>
    </div>
  );
};
