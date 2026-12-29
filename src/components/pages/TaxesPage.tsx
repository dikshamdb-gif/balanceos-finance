import React, { useMemo, useState } from 'react';
import { Download } from 'lucide-react';
import { useFinance } from '../../context/FinanceContext';
import { inPeriod } from '../../lib/ledger';
import { taxEntries, type TaxKind } from '../../lib/reports';
import { formatDisplayDate, formatINR } from '../../utils/format';
import { Badge } from '../ui/Badge';
import { EmptyState, FilterSelect, PeriodSelect, SearchBox, Table, Tile, card, plainBtn, useExport, usePeriods } from '../ui/Kit';

const TONE = { 'GST Output': 'blue', 'GST Input': 'green', 'TDS Receivable': 'purple', 'TDS Payable': 'amber' } as const;

export const TaxesPage: React.FC<{ onOpenInvoice: (id: string) => void }> = ({ onOpenInvoice }) => {
  const { state, can, setSelectedTxnId, setActivePage } = useFinance();
  const exportCsv = useExport();
  const periods = usePeriods();
  const [search, setSearch] = useState('');
  const [kind, setKind] = useState('all');
  const [period, setPeriod] = useState(`fy:${periods.thisFy}`);

  const inScope = useMemo(() => taxEntries(state, state.selectedCompanyId).filter((e) => inPeriod(e.date, period, periods.start)), [state, period, periods.start]);
  const q = search.trim().toLowerCase();
  const rows = inScope.filter((e) => (kind === 'all' || e.kind === kind) && (!q || `${e.party} ${e.code} ${e.details}`.toLowerCase().includes(q)));
  const sum = (k: TaxKind) => inScope.filter((e) => e.kind === k).reduce((n, e) => n + e.tax, 0);
  const count = (k: TaxKind) => inScope.filter((e) => e.kind === k).length;
  const net = sum('GST Output') - sum('GST Input');

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <Tile label="GST on sales" note={`${count('GST Output')} entries`} value={formatINR(sum('GST Output'))} />
        <Tile label="GST credit (ITC)" note={`${count('GST Input')} bills`} value={formatINR(sum('GST Input'))} color="text-[#16a34a]" />
        <Tile label={net >= 0 ? 'Net GST to pay' : 'GST credit left over'} value={formatINR(Math.abs(net))} color={net >= 0 ? 'text-[#004cb6]' : 'text-[#16a34a]'} />
        <Tile label="TDS clients kept back" note={`${count('TDS Receivable')}`} value={formatINR(sum('TDS Receivable'))} color="text-[#16a34a]" />
        <Tile label="TDS you must deposit" note={`${count('TDS Payable')}`} value={formatINR(sum('TDS Payable'))} color="text-[#dc2626]" />
      </div>
      <p className="text-[12px] text-[#64748b]">Worked out from your entries to help you prepare returns. Please check with your CA before filing.</p>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex w-full flex-wrap items-center gap-2.5 sm:w-auto">
          <SearchBox label="Search tax entries" value={search} onChange={setSearch} />
          <FilterSelect label="Tax type" value={kind} onChange={setKind} options={[['all', 'All taxes'], ['GST Output', 'GST on sales'], ['GST Input', 'GST credit (ITC)'], ['TDS Receivable', 'TDS kept back by clients'], ['TDS Payable', 'TDS to deposit']]} />
        </div>
        <div className="flex gap-2.5">
          <PeriodSelect value={period} onChange={setPeriod} />
          <button type="button" className={plainBtn} onClick={() => exportCsv('tax-register', ['Date', 'Document', 'Party', 'Tax', 'Rate %', 'Taxable value', 'Tax amount'], rows.map((e) => [e.date, e.code, e.party, e.kind, e.rate, e.taxable, e.tax]))}>
            <Download className="h-4 w-4" /> Export
          </button>
        </div>
      </div>

      <Table className={card} heads={['Date & document', 'Party', 'Tax', 'Taxable value>', 'Tax>']} empty={!rows.length && <EmptyState title="No tax entries here" text="GST and TDS appear when an invoice, income or expense includes them." />}>
        {rows.map((e) => (
          <tr
            key={e.id}
            onClick={() => {
              if (e.open.page === 'invoices') {
                if (can('invoices')) onOpenInvoice(e.open.id);
              } else if (can('transactions')) {
                setSelectedTxnId(e.open.id);
                setActivePage('transactions');
              }
            }}
            className="cursor-pointer hover:bg-[#f8fafc]"
          >
            <td className="whitespace-nowrap px-5 py-3.5">
              <p className="font-medium">{formatDisplayDate(e.date)}</p>
              <p className="font-mono text-[11px] text-[#64748b]">{e.code}</p>
            </td>
            <td className="px-5 py-3.5">
              <p className="font-medium">{e.party}</p>
              <p className="text-[12px] text-[#64748b]">{e.details}</p>
            </td>
            <td className="px-5 py-3.5">
              <Badge label={`${e.kind} ${e.rate}%`} tone={TONE[e.kind]} />
            </td>
            <td className="whitespace-nowrap px-5 py-3.5 text-right text-[#475569]">{formatINR(e.taxable)}</td>
            <td className="whitespace-nowrap px-5 py-3.5 text-right font-semibold">{formatINR(e.tax)}</td>
          </tr>
        ))}
      </Table>
    </div>
  );
};
