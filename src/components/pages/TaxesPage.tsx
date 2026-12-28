import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Download, Search } from 'lucide-react';
import { useFinance } from '../../context/FinanceContext';
import { downloadCSV, formatDisplayDate, formatINR, formatMonthLabel, shiftMonth } from '../../utils/format';
import { Badge } from '../ui/Badge';

export const TaxesPage: React.FC = () => {
  const { state, setSelectedTxnId, setActivePage, pushToast } = useFinance();

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | 'GST Output' | 'GST Input' | 'TDS'>('all');
  const [monthFilter, setMonthFilter] = useState('all');

  const taxEntries = useMemo(() => {
    const list: Array<{
      id: string;
      txnId: string;
      txnCode: string;
      date: string;
      party: string;
      description: string;
      category: 'GST Output' | 'GST Input' | 'TDS';
      taxableAmount: number;
      taxAmount: number;
      rateLabel: string;
    }> = [];

    state.transactions
      .filter((t) => state.selectedCompanyId === 'all' || t.companyId === state.selectedCompanyId)
      .forEach((t) => {
        if (t.gstAmount && t.gstAmount > 0) {
          list.push({
            id: `${t.id}-gst`,
            txnId: t.id,
            txnCode: t.txnCode,
            date: t.date,
            party: t.party || 'Uncategorized',
            description: t.remarks,
            category: t.type === 'Income' ? 'GST Output' : 'GST Input',
            taxableAmount: t.amount - t.gstAmount,
            taxAmount: t.gstAmount,
            rateLabel: `${t.gstRate || 18}% GST`,
          });
        }
        if (t.tdsAmount && t.tdsAmount > 0) {
          list.push({
            id: `${t.id}-tds`,
            txnId: t.id,
            txnCode: t.txnCode,
            date: t.date,
            party: t.party || 'Uncategorized',
            description: t.remarks,
            category: 'TDS',
            taxableAmount: t.amount - (t.gstAmount || 0),
            taxAmount: t.tdsAmount,
            rateLabel: `${t.tdsRate || 10}% TDS`,
          });
        }
      });

    return list;
  }, [state.transactions, state.selectedCompanyId]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return taxEntries.filter((e) => {
      if (categoryFilter !== 'all' && e.category !== categoryFilter) return false;
      if (monthFilter !== 'all' && !e.date.startsWith(monthFilter)) return false;
      if (q && !e.party.toLowerCase().includes(q) && !e.txnCode.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [taxEntries, categoryFilter, monthFilter, search]);

  const summary = useMemo(() => {
    const scopeEntries = monthFilter === 'all' ? taxEntries : taxEntries.filter((e) => e.date.startsWith(monthFilter));
    const output = scopeEntries.filter((e) => e.category === 'GST Output');
    const input = scopeEntries.filter((e) => e.category === 'GST Input');
    const tds = scopeEntries.filter((e) => e.category === 'TDS');
    const gstCollected = output.reduce((s, e) => s + e.taxAmount, 0);
    const gstPaid = input.reduce((s, e) => s + e.taxAmount, 0);
    const netGst = Math.max(0, gstCollected - gstPaid);
    const tdsTotal = tds.reduce((s, e) => s + e.taxAmount, 0);
    return {
      gstCollected,
      outputCount: output.length,
      gstPaid,
      inputCount: input.length,
      netGst,
      totalGstTxns: output.length + input.length,
      tdsTotal,
      tdsCount: tds.length,
    };
  }, [taxEntries, monthFilter]);

  return (
    <div className="space-y-6">
      {/* 4 Summary Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-[12px] border border-[#e2e8f0] bg-white p-5 shadow-xs">
          <div className="flex justify-between text-[12px] text-[#475569]">
            <span>GST Collected (Income)</span>
            <span>{summary.outputCount} Invoices</span>
          </div>
          <p className="mt-1.5 text-[22px] font-bold text-[#0f172a]">{formatINR(summary.gstCollected)}</p>
        </div>
        <div className="rounded-[12px] border border-[#e2e8f0] bg-white p-5 shadow-xs">
          <div className="flex justify-between text-[12px] text-[#475569]">
            <span>GST Paid (ITC Input)</span>
            <span>{summary.inputCount} Bills</span>
          </div>
          <p className="mt-1.5 text-[22px] font-bold text-[#16a34a]">{formatINR(summary.gstPaid)}</p>
        </div>
        <div className="rounded-[12px] border border-[#e2e8f0] bg-white p-5 shadow-xs">
          <div className="flex justify-between text-[12px] text-[#475569]">
            <span>Net GST Payable</span>
            <span>{summary.totalGstTxns} Txns</span>
          </div>
          <p className="mt-1.5 text-[22px] font-bold text-[#004cb6]">{formatINR(summary.netGst)}</p>
        </div>
        <div className="rounded-[12px] border border-[#e2e8f0] bg-white p-5 shadow-xs">
          <div className="flex justify-between text-[12px] text-[#475569]">
            <span>TDS Deducted</span>
            <span>{summary.tdsCount} TDS Entries</span>
          </div>
          <p className="mt-1.5 text-[22px] font-bold text-[#0f172a]">{formatINR(summary.tdsTotal)}</p>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex h-[36px] w-[260px] items-center gap-2 rounded-[8px] border border-[#e2e8f0] bg-white px-3">
            <Search className="h-4 w-4 text-[#64748b]" />
            <input
              id="tax-search"
              aria-label="Search tax entries"
              type="search"
              placeholder="Search for anything"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full bg-transparent text-[13px] focus:outline-none"
            />
          </div>
          <select
            id="tax-cat-filter"
            aria-label="Filter tax entries by category"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as 'all' | 'GST Output' | 'GST Input' | 'TDS')}
            className="h-[36px] rounded-[8px] border border-[#e2e8f0] bg-white px-3 text-[13px]"
          >
            <option value="all">All Category</option>
            <option value="GST Output">GST Output (Collected)</option>
            <option value="GST Input">GST Input (ITC)</option>
            <option value="TDS">TDS Deducted</option>
          </select>
        </div>

        <div className="flex items-center gap-2.5">
          <div className="flex h-[36px] items-center gap-1 rounded-[8px] border border-[#e2e8f0] bg-white px-2 text-[13px]">
            <button type="button" onClick={() => setMonthFilter((m) => shiftMonth(m, -1))} className="rounded p-1 hover:bg-[#f1f5f9]">
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setMonthFilter((m) => (m === 'all' ? '2026-12' : 'all'))}
              className="min-w-[92px] text-center font-medium"
            >
              {formatMonthLabel(monthFilter)}
            </button>
            <button type="button" onClick={() => setMonthFilter((m) => shiftMonth(m, 1))} className="rounded p-1 hover:bg-[#f1f5f9]">
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
          <button
            type="button"
            onClick={() => {
              downloadCSV(
                `balanceos-tax-register-${monthFilter}.csv`,
                ['Date', 'Txn Code', 'Party', 'Category', 'Taxable Value', 'Tax Amount', 'Rate'],
                filtered.map((e) => [e.date, e.txnCode, e.party, e.category, e.taxableAmount, e.taxAmount, e.rateLabel])
              );
              pushToast('Tax register exported to CSV');
            }}
            className="inline-flex items-center gap-1.5 rounded-[8px] border border-[#e2e8f0] bg-white px-3.5 py-2 text-[13px] font-medium hover:bg-[#f8fafc]"
          >
            <Download className="h-4 w-4" /> Export
          </button>
        </div>
      </div>

      {/* Table */}
      <div className="table-wrapper rounded-[12px] border border-[#e2e8f0] bg-white shadow-xs">
        <table className="w-full border-collapse text-left text-[13px]">
          <thead className="bg-[#f8fafc] text-[11px] font-semibold uppercase text-[#64748b]">
            <tr>
              <th scope="col" className="px-5 py-3">Date & Txn</th>
              <th scope="col" className="px-5 py-3">Party & Description</th>
              <th scope="col" className="px-5 py-3">Category</th>
              <th scope="col" className="px-5 py-3 text-right">Taxable Value</th>
              <th scope="col" className="px-5 py-3 text-right">Tax Amount</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#e2e8f0]">
            {filtered.map((entry) => (
              <tr
                key={entry.id}
                onClick={() => {
                  setSelectedTxnId(entry.txnId);
                  setActivePage('transactions');
                }}
                className="cursor-pointer hover:bg-[#f8fafc]"
              >
                <td className="px-5 py-3.5">
                  <p className="font-medium">{formatDisplayDate(entry.date)}</p>
                  <p className="font-mono text-[11px] text-[#64748b]">{entry.txnCode}</p>
                </td>
                <td className="px-5 py-3.5">
                  <p className="font-medium text-[#0f172a]">{entry.party}</p>
                  <p className="text-[12px] text-[#64748b]">{entry.description}</p>
                </td>
                <td className="px-5 py-3.5">
                  <Badge
                    label={entry.rateLabel}
                    tone={entry.category === 'GST Output' ? 'blue' : entry.category === 'GST Input' ? 'green' : 'amber'}
                  />
                </td>
                <td className="px-5 py-3.5 text-right text-[#475569]">{formatINR(entry.taxableAmount)}</td>
                <td className="px-5 py-3.5 text-right font-semibold text-[#0f172a]">{formatINR(entry.taxAmount)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
