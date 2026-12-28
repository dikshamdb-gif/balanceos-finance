import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Download,
  Pencil,
  Plus,
  Search,
  Trash2,
  Upload,
  Check,
  FileUp,
  AlertTriangle,
} from 'lucide-react';
import { useFinance } from '../../context/FinanceContext';
import type { Transaction, TransactionType } from '../../types/finance';
import {
  currentMonthISO,
  downloadCSV,
  formatDisplayDate,
  formatINR,
  formatMonthLabel,
  generateUTR,
  shiftMonth,
  todayISO,
} from '../../utils/format';
import { Badge, toneForTxnType } from '../ui/Badge';
import { Modal } from '../ui/Modal';

export type EntryFormMode =
  | 'expense'
  | 'income'
  | 'transfer'
  | 'employee-loan'
  | 'withdraw'
  | 'borrow'
  | 'lend'
  | 'inter-company';

interface TransactionsPageProps {
  externalFormMode: EntryFormMode | null;
  onClearExternalFormMode: () => void;
}

export const TransactionsPage: React.FC<TransactionsPageProps> = ({
  externalFormMode,
  onClearExternalFormMode,
}) => {
  const {
    state,
    selectedTxnId,
    setSelectedTxnId,
    addExpenses,
    addIncome,
    addTransfer,
    completeTransaction,
    updateTransaction,
    deleteTransaction,
    bulkDeleteTransactions,
    importStatementRows,
    recordEmployeeLoanRecovery,
    createEmployeeLoan,
    recordWithdrawal,
    recordFacilityEvent,
    createFacility,
    pushToast,
  } = useFinance();

  const [activeTab, setActiveTab] = useState<'all' | 'incomplete'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [accountFilter, setAccountFilter] = useState('all');
  const [partyFilter, setPartyFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [monthFilter, setMonthFilter] = useState('all');
  const [page, setPage] = useState(1);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  // Incomplete inline row edits
  const [draftParties, setDraftParties] = useState<Record<string, string>>({});
  const [draftTypes, setDraftTypes] = useState<Record<string, TransactionType>>({});
  const [draftFolders, setDraftFolders] = useState<Record<string, string>>({});

  // Import Wizard
  const [importOpen, setImportOpen] = useState(false);
  const [importStep, setImportStep] = useState<1 | 2 | 3>(1);
  const [importAccountId, setImportAccountId] = useState(state.accounts[0]?.id || 'acc-hdfc');
  const [importFileName, setImportFileName] = useState('HDFC_Dec_2026_Statement.csv');
  const [importRows, setImportRows] = useState([
    {
      id: 'imp-1',
      date: '2026-12-16',
      narration: 'NEFT CR-HDFC0004829103-BBQ NATION',
      party: 'BBQ Nation',
      folderId: 'fol-bbq',
      type: 'Income' as const,
      amount: 145000,
      utr: 'HDFCR520261216991',
      incomplete: false,
      include: true,
    },
    {
      id: 'imp-2',
      date: '2026-12-14',
      narration: 'NEFT DR-0048192-WEWORK BLR',
      party: 'WeWork India — Bengaluru HQ',
      folderId: 'fol-office',
      type: 'Expense' as const,
      amount: 64000,
      utr: 'HDFCR520261214772',
      incomplete: false,
      include: true,
    },
    {
      id: 'imp-3',
      date: '2026-12-12',
      narration: 'UPI/GOOGLE ADS INDIA/881920',
      party: '',
      folderId: '',
      type: 'Expense' as const,
      amount: 45000,
      utr: 'UPI88192011',
      incomplete: true,
      include: true,
    },
  ]);

  // New Entry Full-Page View (matching Figma 1:6926)
  const [internalMode, setInternalMode] = useState<EntryFormMode | null>(null);
  const activeMode = externalFormMode ?? internalMode;
  const closeEntryForm = () => {
    setInternalMode(null);
    onClearExternalFormMode();
    resetEntryForm();
  };

  // Shared entry fields
  const defaultCompany = state.selectedCompanyId === 'all' ? state.companies[0]?.id || 'comp-1' : state.selectedCompanyId;
  const [formCompanyId, setFormCompanyId] = useState(defaultCompany);
  const [formToCompanyId, setFormToCompanyId] = useState(state.companies[2]?.id || state.companies[1]?.id || defaultCompany);
  const [formAccountId, setFormAccountId] = useState(state.accounts[0]?.id || 'acc-hdfc');
  const [formToAccountId, setFormToAccountId] = useState(state.accounts[1]?.id || 'acc-sbi');
  const [formDate, setFormDate] = useState(() => todayISO());
  const [formUtr, setFormUtr] = useState(() => generateUTR());
  const [formRemarks, setFormRemarks] = useState('');
  const [formAttachment, setFormAttachment] = useState('');

  // Batch Expense rows (clean realistic defaults)
  const [expenseRows, setExpenseRows] = useState(() => [
    { date: todayISO(), party: '', folderId: state.folders.find((f) => f.tagId !== 'tag-client')?.id || '', amount: '', gstInclusive: true, gstRate: 18, remarks: '', attachmentName: '' },
  ]);

  // Income fields
  const [incClient, setIncClient] = useState('');
  const [incFolderId, setIncFolderId] = useState('');
  const [incInvoiceId, setIncInvoiceId] = useState('');
  const [incCurrency, setIncCurrency] = useState<'INR' | 'USD'>('INR');
  const [incAmount, setIncAmount] = useState('');
  const [incExRate, setIncExRate] = useState('86');
  const [incTds, setIncTds] = useState('0');

  // Transfer fields
  const [trAmount, setTrAmount] = useState('');
  const [trMode, setTrMode] = useState('NEFT / RTGS');

  // Employee Loan fields
  const [empSubMode, setEmpSubMode] = useState<'recovery' | 'new'>('recovery');
  const [empLoanId, setEmpLoanId] = useState(state.employeeLoans[0]?.id || '');
  const [empRecAmount, setEmpRecAmount] = useState(() => String(state.employeeLoans[0]?.installmentAmount || ''));
  const [empRecChannel, setEmpRecChannel] = useState('Payroll Salary Deduction');
  const [empNewName, setEmpNewName] = useState('');
  const [empNewPrincipal, setEmpNewPrincipal] = useState('');
  const [empNewTenure, setEmpNewTenure] = useState('6');

  // Partner Withdraw fields
  const [wdPartnerId, setWdPartnerId] = useState(state.partners[0]?.id || 'part-arjun');
  const [wdAmount, setWdAmount] = useState('');
  const [wdType, setWdType] = useState('Monthly Drawing');

  // Borrow / Lend / Inter-company fields
  const [blSubMode, setBlSubMode] = useState<'record' | 'new'>('record');
  const [blFacilityId, setBlFacilityId] = useState('');
  const [blAmount, setBlAmount] = useState('');
  const [blInterest, setBlInterest] = useState('0');
  const [blPartyName, setBlPartyName] = useState('');
  const [blRate, setBlRate] = useState('9');
  const [blTenure, setBlTenure] = useState('12');

  // Inline Edit mode on Transaction Detail
  const [editingTxnId, setEditingTxnId] = useState<string | null>(null);
  const [editDate, setEditDate] = useState('');
  const [editParty, setEditParty] = useState('');
  const [editFolderId, setEditFolderId] = useState('');
  const [editAccountId, setEditAccountId] = useState('');
  const [editAmount, setEditAmount] = useState('');
  const [editGstInclusive, setEditGstInclusive] = useState(true);
  const [editGstRate, setEditGstRate] = useState('18');
  const [editTdsAmount, setEditTdsAmount] = useState('0');
  const [editUtr, setEditUtr] = useState('');
  const [editRemarks, setEditRemarks] = useState('');
  const [editAttachment, setEditAttachment] = useState('');

  const resetEntryForm = () => {
    setFormDate(todayISO());
    setFormUtr(generateUTR());
    setFormRemarks('');
    setFormAttachment('');
    setExpenseRows([
      { date: todayISO(), party: '', folderId: state.folders.find((f) => f.tagId !== 'tag-client')?.id || '', amount: '', gstInclusive: true, gstRate: 18, remarks: '', attachmentName: '' },
    ]);
    setIncClient('');
    setIncFolderId('');
    setIncInvoiceId('');
    setIncAmount('');
    setIncTds('0');
    setTrAmount('');
    setEmpNewName('');
    setEmpNewPrincipal('');
    setWdAmount('');
    setBlAmount('');
    setBlInterest('0');
    setBlPartyName('');
  };

  const compFilteredTxns = useMemo(
    () => state.transactions.filter((t) => state.selectedCompanyId === 'all' || t.companyId === state.selectedCompanyId),
    [state.transactions, state.selectedCompanyId]
  );

  const incompleteCount = compFilteredTxns.filter((t) => t.incomplete).length;

  const uniqueParties = useMemo(() => {
    const s = new Set<string>();
    compFilteredTxns.forEach((t) => {
      if (t.party) s.add(t.party);
    });
    return [...s].sort();
  }, [compFilteredTxns]);

  const filteredTxns = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return compFilteredTxns.filter((t) => {
      if (activeTab === 'incomplete' && !t.incomplete) return false;
      if (accountFilter !== 'all' && t.accountId !== accountFilter && t.toAccountId !== accountFilter) return false;
      if (partyFilter !== 'all' && t.party !== partyFilter) return false;
      if (typeFilter !== 'all' && t.type !== typeFilter) return false;
      if (monthFilter !== 'all' && !t.date.startsWith(monthFilter)) return false;
      if (q) {
        const hit =
          t.party.toLowerCase().includes(q) ||
          t.remarks.toLowerCase().includes(q) ||
          t.txnCode.toLowerCase().includes(q) ||
          (t.utr || '').toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [compFilteredTxns, activeTab, accountFilter, partyFilter, typeFilter, monthFilter, searchQuery]);

  const pageSize = 10;
  const totalPages = Math.max(1, Math.ceil(filteredTxns.length / pageSize));
  const pagedTxns = filteredTxns.slice((page - 1) * pageSize, page * pageSize);

  const kpis = useMemo(() => {
    const sum = (tp: TransactionType) =>
      compFilteredTxns.filter((t) => t.type === tp).reduce((s, t) => s + t.amount, 0);
    return {
      income: sum('Income'),
      expense: sum('Expense'),
      borrow: sum('Borrow'),
      lend: sum('Lend'),
      withdraw: sum('Partner Withdraw'),
      transfer: sum('Transfer'),
    };
  }, [compFilteredTxns]);

  const selectedTxn: Transaction | undefined = state.transactions.find((t) => t.id === selectedTxnId);

  const handleExport = () => {
    downloadCSV(
      `balanceos-transactions-${monthFilter}.csv`,
      ['Txn Code', 'Date', 'Party / Vendor', 'Remarks', 'Account', 'Type', 'Amount (INR)', 'GST (INR)', 'TDS (INR)', 'UTR'],
      filteredTxns.map((t) => [
        t.txnCode,
        t.date,
        t.party,
        t.remarks,
        state.accounts.find((a) => a.id === t.accountId)?.displayName || t.accountId,
        t.type,
        t.amount,
        t.gstAmount || 0,
        t.tdsAmount || 0,
        t.utr || '',
      ])
    );
    pushToast(`Exported ${filteredTxns.length} transactions to CSV`);
  };

  // Full-Page New Transaction View (matching Figma 1:6926)
  if (activeMode) {
    return (
      <div className="space-y-5">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={closeEntryForm}
            className="inline-flex items-center gap-1.5 text-[14px] font-medium text-[#0f172a] hover:text-[#004cb6]"
          >
            <ArrowLeft className="h-4 w-4" /> Back
          </button>
          <span className="text-[12px] text-[#64748b]">
            Fields adapt automatically to entry type • Balances & GST/TDS update live
          </span>
        </div>

        <div className="rounded-[12px] border border-[#e2e8f0] bg-white p-6 shadow-xs">
          {/* Tablist - Transaction type */}
          <div role="tablist" aria-label="Transaction type" className="flex flex-wrap gap-2 border-b border-[#e2e8f0] pb-4">
            {[
              { id: 'expense' as const, label: 'Expense' },
              { id: 'income' as const, label: 'Income' },
              { id: 'transfer' as const, label: 'Transfer' },
              { id: 'employee-loan' as const, label: 'Employee Loan' },
              { id: 'withdraw' as const, label: 'Partner Withdraw' },
              { id: 'borrow' as const, label: 'Borrowing' },
              { id: 'lend' as const, label: 'Lending' },
              { id: 'inter-company' as const, label: 'Inter-Company' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={activeMode === tab.id}
                onClick={() => {
                  onClearExternalFormMode();
                  setInternalMode(tab.id);
                }}
                className={`rounded-[8px] px-4 py-2 text-[13px] font-medium transition-colors ${
                  activeMode === tab.id
                    ? 'bg-[#004cb6] text-white'
                    : 'border border-[#e2e8f0] bg-[#f8fafc] text-[#475569] hover:bg-[#f1f5f9]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="mt-5">
            {/* 1. BATCH EXPENSE FORM */}
            {activeMode === 'expense' && (
              <form
                className="space-y-5"
                onSubmit={(e) => {
                  e.preventDefault();
                  addExpenses(
                    formCompanyId,
                    formAccountId,
                    expenseRows.map((r) => ({
                      date: r.date,
                      party: r.party,
                      folderId: r.folderId || undefined,
                      amount: Number(r.amount) || 0,
                      gstInclusive: r.gstInclusive,
                      gstRate: r.gstRate,
                      remarks: r.remarks,
                      attachmentName: r.attachmentName || undefined,
                    }))
                  );
                  closeEntryForm();
                }}
              >
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1">
                    <label htmlFor="exp-company" className="block text-[12px] font-medium text-[#0f172a]">
                      Company
                    </label>
                    <select
                      id="exp-company"
                      value={formCompanyId}
                      onChange={(e) => setFormCompanyId(e.target.value)}
                      className="w-full rounded-[8px] border border-[#e2e8f0] bg-white px-3 py-2 text-[14px] text-[#0f172a]"
                    >
                      {state.companies.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="exp-account" className="block text-[12px] font-medium text-[#0f172a]">
                      Paid From Account
                    </label>
                    <select
                      id="exp-account"
                      value={formAccountId}
                      onChange={(e) => setFormAccountId(e.target.value)}
                      className="w-full rounded-[8px] border border-[#e2e8f0] bg-white px-3 py-2 text-[14px] text-[#0f172a]"
                    >
                      {state.accounts.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.displayName} ({formatINR(a.balance)})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <div className="mb-2 flex items-center justify-between">
                    <h2 className="text-[14px] font-semibold text-[#0f172a]">Entries</h2>
                    <button
                      type="button"
                      onClick={() =>
                        setExpenseRows((prev) => [
                          ...prev,
                          {
                            date: formDate,
                            party: '',
                            folderId: state.folders.find((f) => f.tagId !== 'tag-client')?.id || '',
                            amount: '',
                            gstInclusive: true,
                            gstRate: 18,
                            remarks: '',
                            attachmentName: '',
                          },
                        ])
                      }
                      className="text-[13px] font-medium text-[#004cb6] hover:underline"
                    >
                      + Add Row
                    </button>
                  </div>
                  <datalist id="vendor-suggestions">
                    {state.folders.map((f) => (
                      <option key={f.id} value={f.name} />
                    ))}
                  </datalist>

                  <div className="table-wrapper rounded-[8px] border border-[#e2e8f0]">
                    <table className="w-full border-collapse text-left text-[13px]">
                      <thead className="bg-[#f8fafc] text-[11px] font-semibold uppercase text-[#64748b]">
                        <tr>
                          <th scope="col" className="px-3 py-2.5">Transaction Date</th>
                          <th scope="col" className="px-3 py-2.5">Vendor / Party (Expense)</th>
                          <th scope="col" className="px-3 py-2.5">Folder / Category</th>
                          <th scope="col" className="px-3 py-2.5">Paid Amount (₹)</th>
                          <th scope="col" className="px-3 py-2.5 text-center">Incl. GST</th>
                          <th scope="col" className="px-3 py-2.5">GST Amount</th>
                          <th scope="col" className="px-3 py-2.5">Narration / Notes</th>
                          <th scope="col" className="px-3 py-2.5">Attachments</th>
                          <th scope="col" className="px-3 py-2.5 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#e2e8f0]">
                        {expenseRows.map((row, idx) => {
                          const amt = Number(row.amount) || 0;
                          const gst = row.gstInclusive ? Math.round((amt * 18) / 118) : 0;
                          return (
                            <tr key={idx}>
                              <td className="px-2.5 py-2.5">
                                <input
                                  type="date"
                                  aria-label={`Row ${idx + 1} date`}
                                  value={row.date}
                                  onChange={(e) =>
                                    setExpenseRows((prev) =>
                                      prev.map((r, i) => (i === idx ? { ...r, date: e.target.value } : r))
                                    )
                                  }
                                  className="rounded-[6px] border border-[#e2e8f0] bg-white px-2.5 py-1.5 text-[13px] text-[#0f172a]"
                                />
                              </td>
                              <td className="px-2.5 py-2.5">
                                <input
                                  type="text"
                                  required
                                  list="vendor-suggestions"
                                  aria-label={`Row ${idx + 1} vendor`}
                                  placeholder="Vendor or party..."
                                  value={row.party}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    const matchedFolder = state.folders.find(
                                      (f) => f.name.toLowerCase() === val.trim().toLowerCase()
                                    );
                                    setExpenseRows((prev) =>
                                      prev.map((r, i) =>
                                        i === idx
                                          ? { ...r, party: val, folderId: matchedFolder ? matchedFolder.id : r.folderId }
                                          : r
                                      )
                                    );
                                  }}
                                  className="w-[170px] rounded-[6px] border border-[#e2e8f0] bg-white px-2.5 py-1.5 text-[13px] text-[#0f172a]"
                                />
                              </td>
                              <td className="px-2.5 py-2.5">
                                <select
                                  aria-label={`Row ${idx + 1} folder`}
                                  value={row.folderId}
                                  onChange={(e) =>
                                    setExpenseRows((prev) =>
                                      prev.map((r, i) => (i === idx ? { ...r, folderId: e.target.value } : r))
                                    )
                                  }
                                  className="min-w-[185px] rounded-[6px] border border-[#e2e8f0] bg-white px-2.5 py-1.5 text-[13px] text-[#0f172a]"
                                >
                                  {state.folders.map((f) => (
                                    <option key={f.id} value={f.id}>
                                      {f.name}
                                    </option>
                                  ))}
                                </select>
                              </td>
                              <td className="px-2.5 py-2.5">
                                <input
                                  type="number"
                                  min={1}
                                  required
                                  aria-label={`Row ${idx + 1} amount`}
                                  value={row.amount}
                                  onChange={(e) =>
                                    setExpenseRows((prev) =>
                                      prev.map((r, i) => (i === idx ? { ...r, amount: e.target.value } : r))
                                    )
                                  }
                                  className="w-[110px] rounded-[6px] border border-[#e2e8f0] bg-white px-2.5 py-1.5 text-[13px] text-[#0f172a]"
                                />
                              </td>
                              <td className="px-2.5 py-2.5 text-center">
                                <input
                                  type="checkbox"
                                  aria-label={`Row ${idx + 1} inclusive GST`}
                                  checked={row.gstInclusive}
                                  onChange={(e) =>
                                    setExpenseRows((prev) =>
                                      prev.map((r, i) => (i === idx ? { ...r, gstInclusive: e.target.checked } : r))
                                    )
                                  }
                                  className="h-4 w-4 accent-[#004cb6]"
                                />
                              </td>
                              <td className="whitespace-nowrap px-3 py-2.5 font-medium text-[#475569]">
                                {formatINR(gst)}
                              </td>
                              <td className="px-2.5 py-2.5">
                                <input
                                  type="text"
                                  aria-label={`Row ${idx + 1} remarks`}
                                  placeholder="Remarks..."
                                  value={row.remarks}
                                  onChange={(e) =>
                                    setExpenseRows((prev) =>
                                      prev.map((r, i) => (i === idx ? { ...r, remarks: e.target.value } : r))
                                    )
                                  }
                                  className="w-[160px] rounded-[6px] border border-[#e2e8f0] bg-white px-2.5 py-1.5 text-[13px] text-[#0f172a]"
                                />
                              </td>
                              <td className="px-2.5 py-2.5">
                                <label className="inline-flex cursor-pointer items-center gap-1 rounded-[6px] border border-dashed border-[#cbd5e1] bg-[#f8fafc] px-2.5 py-1 text-[11px] font-medium text-[#475569] hover:border-[#004cb6] hover:text-[#004cb6]">
                                  <span>{row.attachmentName ? row.attachmentName.slice(0, 14) : 'Attach'}</span>
                                  <input
                                    type="file"
                                    className="hidden"
                                    onChange={(e) => {
                                      const f = e.target.files?.[0];
                                      if (f) {
                                        setExpenseRows((prev) =>
                                          prev.map((r, i) => (i === idx ? { ...r, attachmentName: f.name } : r))
                                        );
                                      }
                                    }}
                                  />
                                </label>
                              </td>
                              <td className="px-3 py-2.5 text-right">
                                {expenseRows.length > 1 && (
                                  <button
                                    type="button"
                                    onClick={() => setExpenseRows((prev) => prev.filter((_, i) => i !== idx))}
                                    className="text-[12px] font-medium text-[#dc2626] hover:underline"
                                  >
                                    Remove
                                  </button>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>

                {(() => {
                  const totalOut = expenseRows.reduce((s, r) => s + (Number(r.amount) || 0), 0);
                  const totalGst = expenseRows.reduce(
                    (s, r) => s + (r.gstInclusive ? Math.round(((Number(r.amount) || 0) * r.gstRate) / (100 + r.gstRate)) : 0),
                    0
                  );
                  const selAcc = state.accounts.find((a) => a.id === formAccountId);
                  const isCard = selAcc?.type === 'Corporate Card';
                  const afterBal = selAcc ? (isCard ? selAcc.balance + totalOut : selAcc.balance - totalOut) : 0;
                  const isWarning = selAcc
                    ? isCard
                      ? Boolean(selAcc.creditLimit && afterBal > selAcc.creditLimit)
                      : afterBal < 0
                    : false;
                  return (
                    <div className="space-y-3 border-t border-[#e2e8f0] pt-4">
                      {selAcc && (
                        <div
                          className={`flex flex-wrap items-center justify-between gap-2 rounded-[8px] border px-4 py-2.5 text-[12px] ${
                            isWarning
                              ? 'border-[#fecaca] bg-[#fef2f2] text-[#991b1b]'
                              : 'border-[#e2e8f0] bg-[#f8fafc] text-[#475569]'
                          }`}
                        >
                          <span className="flex items-center gap-1.5">
                            {isWarning && <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-[#dc2626]" />}
                            {isCard ? 'Card Utilization:' : 'Account Balance:'}{' '}
                            <strong>{formatINR(selAcc.balance)}</strong> →{' '}
                            <strong className={isWarning ? 'text-[#dc2626]' : 'text-[#0f172a]'}>
                              {formatINR(afterBal)}
                            </strong>
                            {isWarning && (isCard ? ' (Exceeds credit limit)' : ' (Insufficient funds)')}
                          </span>
                          <span>
                            Taxable: <strong>{formatINR(totalOut - totalGst)}</strong> • GST ITC:{' '}
                            <strong className="text-[#16a34a]">{formatINR(totalGst)}</strong>
                          </span>
                        </div>
                      )}
                      <div className="flex items-center justify-end gap-3">
                        <button
                          type="button"
                          onClick={closeEntryForm}
                          className="rounded-[8px] border border-[#e2e8f0] bg-white px-5 py-2 text-[13px] font-medium text-[#475569] hover:bg-[#f8fafc]"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          className="rounded-[8px] bg-[#004cb6] px-6 py-2 text-[13px] font-medium text-white hover:bg-[#0b63e5]"
                        >
                          Save ({formatINR(totalOut)})
                        </button>
                      </div>
                    </div>
                  );
                })()}
              </form>
            )}

            {/* 2. INCOME FORM */}
            {activeMode === 'income' && (
              <form
                className="space-y-4"
                onSubmit={(e) => {
                  e.preventDefault();
                  addIncome({
                    companyId: formCompanyId,
                    accountId: formAccountId,
                    date: formDate,
                    client: incClient,
                    folderId: incFolderId || undefined,
                    invoiceId: incInvoiceId || undefined,
                    currency: incCurrency,
                    receivedAmount: Number(incAmount) || 0,
                    exchangeRate: incCurrency === 'USD' ? Number(incExRate) || 96 : 1,
                    tdsWithheld: incCurrency === 'INR' ? Number(incTds) || 0 : 0,
                    utr: formUtr,
                    remarks: formRemarks,
                    attachmentName: formAttachment || undefined,
                  });
                  setFormAttachment('');
                  closeEntryForm();
                }}
              >
                <div className="grid gap-4 sm:grid-cols-3">
                  <div className="space-y-1">
                    <label htmlFor="inc-comp" className="block text-[12px] font-medium">Company</label>
                    <select id="inc-comp" value={formCompanyId} onChange={(e) => setFormCompanyId(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] bg-white px-3 py-2 text-[13px]">
                      {state.companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="inc-acc" className="block text-[12px] font-medium">Deposit To Account</label>
                    <select id="inc-acc" value={formAccountId} onChange={(e) => setFormAccountId(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] bg-white px-3 py-2 text-[13px]">
                      {state.accounts.filter((a) => a.type !== 'Corporate Card').map((a) => (
                        <option key={a.id} value={a.id}>{a.displayName} ({formatINR(a.balance)})</option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="inc-date" className="block text-[12px] font-medium">Date</label>
                    <input id="inc-date" type="date" required value={formDate} onChange={(e) => setFormDate(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] bg-white px-3 py-2 text-[13px]" />
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1">
                    <label htmlFor="inc-client" className="block text-[12px] font-medium">Client / Payer</label>
                    <input
                      id="inc-client"
                      required
                      list="vendor-suggestions"
                      placeholder="Client or payer name..."
                      value={incClient}
                      onChange={(e) => {
                        const val = e.target.value;
                        setIncClient(val);
                        const match = state.folders.find((f) => f.name.toLowerCase() === val.trim().toLowerCase());
                        if (match) setIncFolderId(match.id);
                      }}
                      className="w-full rounded-[8px] border border-[#e2e8f0] bg-white px-3 py-2 text-[13px]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="inc-inv" className="block text-[12px] font-medium">Link to Open Invoice (Optional)</label>
                    <select
                      id="inc-inv"
                      value={incInvoiceId}
                      onChange={(e) => {
                        const invId = e.target.value;
                        setIncInvoiceId(invId);
                        const inv = state.invoices.find((i) => i.id === invId);
                        if (inv) {
                          setIncClient(inv.client);
                          setIncCurrency(inv.currency);
                          setIncAmount(String(Math.max(0, inv.totalAmount - inv.paidAmount)));
                        }
                      }}
                      className="w-full rounded-[8px] border border-[#e2e8f0] bg-white px-3 py-2 text-[13px]"
                    >
                      <option value="">None (Direct Receipt)</option>
                      {state.invoices.filter((i) => i.status !== 'Paid').map((i) => (
                        <option key={i.id} value={i.id}>
                          {i.invoiceNo} — {i.client} (Due {i.currency === 'USD' ? `$${i.totalAmount - i.paidAmount}` : formatINR(i.totalAmount - i.paidAmount)})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-4">
                  <div className="space-y-1">
                    <label htmlFor="inc-curr" className="block text-[12px] font-medium">Currency</label>
                    <select id="inc-curr" value={incCurrency} onChange={(e) => setIncCurrency(e.target.value as 'INR' | 'USD')} className="w-full rounded-[8px] border border-[#e2e8f0] bg-white px-3 py-2 text-[13px]">
                      <option value="INR">INR (₹)</option>
                      <option value="USD">USD ($)</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="inc-amt" className="block text-[12px] font-medium">Net Received ({incCurrency === 'USD' ? '$' : '₹'})</label>
                    <input id="inc-amt" type="number" min={1} required value={incAmount} onChange={(e) => setIncAmount(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] bg-white px-3 py-2 text-[13px]" />
                  </div>
                  {incCurrency === 'USD' ? (
                    <div className="space-y-1">
                      <label htmlFor="inc-fx" className="block text-[12px] font-medium">Exchange Rate ($ → ₹)</label>
                      <input id="inc-fx" type="number" min={1} value={incExRate} onChange={(e) => setIncExRate(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] bg-white px-3 py-2 text-[13px]" />
                    </div>
                  ) : (
                    <div className="space-y-1">
                      <label htmlFor="inc-tds" className="block text-[12px] font-medium">TDS Withheld (₹)</label>
                      <input id="inc-tds" type="number" min={0} value={incTds} onChange={(e) => setIncTds(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] bg-white px-3 py-2 text-[13px]" />
                    </div>
                  )}
                  <div className="space-y-1">
                    <label htmlFor="inc-utr" className="block text-[12px] font-medium">UTR / Reference No.</label>
                    <input id="inc-utr" required value={formUtr} onChange={(e) => setFormUtr(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] bg-white px-3 py-2 font-mono text-[13px]" />
                  </div>
                </div>

                {incCurrency === 'USD' && (
                  <div className="rounded-[8px] bg-[#eff6ff] px-4 py-2.5 text-[13px] font-medium text-[#004cb6]">
                    Net Received in Bank (₹): {formatINR((Number(incAmount) || 0) * (Number(incExRate) || 96))}
                  </div>
                )}

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1">
                    <label htmlFor="inc-rem" className="block text-[12px] font-medium">Remarks</label>
                    <input id="inc-rem" value={formRemarks} onChange={(e) => setFormRemarks(e.target.value)} placeholder="Receipt narration..." className="w-full rounded-[8px] border border-[#e2e8f0] bg-white px-3 py-2 text-[13px]" />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="inc-fol" className="block text-[12px] font-medium">Folder / Category</label>
                    <select id="inc-fol" value={incFolderId} onChange={(e) => setIncFolderId(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] bg-white px-3 py-2 text-[13px]">
                      <option value="">None</option>
                      {state.folders.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
                    </select>
                  </div>
                </div>

                <label className="flex cursor-pointer items-center justify-between rounded-[8px] border border-dashed border-[#cbd5e1] bg-[#f8fafc] px-4 py-3 text-[13px] hover:border-[#004cb6]">
                  <span className="text-[#475569]">
                    {formAttachment ? `Attached: ${formAttachment}` : 'Drag & Drop receipt / remittance proof here'}
                  </span>
                  <span className="rounded-[6px] border border-[#e2e8f0] bg-white px-3 py-1 text-[12px] font-medium text-[#004cb6]">
                    Browse File
                  </span>
                  <input
                    type="file"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) setFormAttachment(f.name);
                    }}
                  />
                </label>

                <div className="flex justify-end gap-2 border-t border-[#e2e8f0] pt-4">
                  <button type="button" onClick={closeEntryForm} className="rounded-[8px] border border-[#e2e8f0] px-5 py-2 text-[13px]">Cancel</button>
                  <button type="submit" className="rounded-[8px] bg-[#004cb6] px-6 py-2 text-[13px] font-medium text-white hover:bg-[#0b63e5]">Save Income</button>
                </div>
              </form>
            )}

            {/* 3. TRANSFER FORM */}
            {activeMode === 'transfer' && (
              <form
                className="space-y-4"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (formAccountId === formToAccountId) {
                    pushToast('Source and destination accounts must be different', 'error');
                    return;
                  }
                  addTransfer({
                    companyId: formCompanyId,
                    fromAccountId: formAccountId,
                    toAccountId: formToAccountId,
                    date: formDate,
                    amount: Number(trAmount) || 0,
                    transferMode: trMode,
                    utr: formUtr,
                    remarks: formRemarks,
                  });
                  closeEntryForm();
                }}
              >
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1">
                    <label htmlFor="tr-from" className="block text-[12px] font-medium">From Account (Source)</label>
                    <select id="tr-from" value={formAccountId} onChange={(e) => setFormAccountId(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] bg-white px-3 py-2 text-[13px]">
                      {state.accounts.filter((a) => a.type !== 'Corporate Card').map((a) => (
                        <option key={a.id} value={a.id}>{a.displayName} — {formatINR(a.balance)}</option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="tr-to" className="block text-[12px] font-medium">To Account (Destination)</label>
                    <select id="tr-to" value={formToAccountId} onChange={(e) => setFormToAccountId(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] bg-white px-3 py-2 text-[13px]">
                      {state.accounts.filter((a) => a.type !== 'Corporate Card').map((a) => (
                        <option key={a.id} value={a.id}>{a.displayName} — {formatINR(a.balance)}</option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="tr-amt" className="block text-[12px] font-medium">Transfer Amount (₹)</label>
                    <input id="tr-amt" type="number" min={1} required value={trAmount} onChange={(e) => setTrAmount(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] bg-white px-3 py-2 text-[13px]" />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="tr-mode" className="block text-[12px] font-medium">Transfer Mode</label>
                    <select id="tr-mode" value={trMode} onChange={(e) => setTrMode(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] bg-white px-3 py-2 text-[13px]">
                      <option>NEFT / RTGS</option>
                      <option>IMPS</option>
                      <option>UPI</option>
                      <option>Cash Replenishment</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="tr-date" className="block text-[12px] font-medium">Transfer Date</label>
                    <input id="tr-date" type="date" required value={formDate} onChange={(e) => setFormDate(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] bg-white px-3 py-2 text-[13px]" />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="tr-utr" className="block text-[12px] font-medium">UTR / Reference No.</label>
                    <input id="tr-utr" required value={formUtr} onChange={(e) => setFormUtr(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] bg-white px-3 py-2 font-mono text-[13px]" />
                  </div>
                </div>
                <div className="space-y-1">
                  <label htmlFor="tr-rem" className="block text-[12px] font-medium">Remarks</label>
                  <input id="tr-rem" value={formRemarks} onChange={(e) => setFormRemarks(e.target.value)} placeholder="Internal liquidity transfer notes..." className="w-full rounded-[8px] border border-[#e2e8f0] bg-white px-3 py-2 text-[13px]" />
                </div>

                {(() => {
                  const src = state.accounts.find((a) => a.id === formAccountId);
                  const dst = state.accounts.find((a) => a.id === formToAccountId);
                  const amt = Number(trAmount) || 0;
                  return (
                    <div className="rounded-[8px] border border-[#bfdbfe] bg-[#eff6ff] p-4">
                      <p className="text-[12px] font-semibold text-[#1e40af]">Balance Impact Preview</p>
                      <div className="mt-2 grid gap-2 text-[13px] sm:grid-cols-2">
                        <div>
                          <p className="text-[#475569]">{src?.displayName} (Source)</p>
                          <p className="font-semibold text-[#0f172a]">
                            {formatINR(src?.balance || 0)} → {formatINR(Math.max(0, (src?.balance || 0) - amt))}
                          </p>
                        </div>
                        <div>
                          <p className="text-[#475569]">{dst?.displayName} (Destination)</p>
                          <p className="font-semibold text-[#16a34a]">
                            {formatINR(dst?.balance || 0)} → {formatINR((dst?.balance || 0) + amt)}
                          </p>
                        </div>
                      </div>
                    </div>
                  );
                })()}

                <div className="flex justify-end gap-2 border-t border-[#e2e8f0] pt-4">
                  <button type="button" onClick={closeEntryForm} className="rounded-[8px] border border-[#e2e8f0] px-5 py-2 text-[13px]">Cancel</button>
                  <button type="submit" className="rounded-[8px] bg-[#004cb6] px-6 py-2 text-[13px] font-medium text-white hover:bg-[#0b63e5]">Execute Transfer</button>
                </div>
              </form>
            )}

            {/* 4. EMPLOYEE LOAN */}
            {activeMode === 'employee-loan' && (
              <div className="space-y-4">
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setEmpSubMode('recovery')}
                    className={`rounded-[8px] px-3.5 py-1.5 text-[13px] font-medium ${
                      empSubMode === 'recovery' ? 'bg-[#eff6ff] text-[#004cb6]' : 'text-[#475569]'
                    }`}
                  >
                    Record Loan Recovery
                  </button>
                  <button
                    type="button"
                    onClick={() => setEmpSubMode('new')}
                    className={`rounded-[8px] px-3.5 py-1.5 text-[13px] font-medium ${
                      empSubMode === 'new' ? 'bg-[#eff6ff] text-[#004cb6]' : 'text-[#475569]'
                    }`}
                  >
                    Add New Employee Loan
                  </button>
                </div>

                {empSubMode === 'recovery' ? (
                  <form
                    className="space-y-4"
                    onSubmit={(e) => {
                      e.preventDefault();
                      recordEmployeeLoanRecovery({
                        loanId: empLoanId,
                        accountId: formAccountId,
                        amount: Number(empRecAmount) || 0,
                        channel: empRecChannel,
                        date: formDate,
                        utr: formUtr,
                        remarks: formRemarks,
                      });
                      closeEntryForm();
                    }}
                  >
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div className="space-y-1">
                        <label htmlFor="emp-sel" className="block text-[12px] font-medium">Employee & Active Loan</label>
                        <select id="emp-sel" value={empLoanId} onChange={(e) => setEmpLoanId(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] bg-white px-3 py-2 text-[13px]">
                          {state.employeeLoans.filter((l) => l.status === 'Active').map((l) => (
                            <option key={l.id} value={l.id}>
                              {l.employeeName} ({l.code} • Outst: {formatINR(l.principalAmount - l.recoveredAmount)})
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="space-y-1">
                        <label htmlFor="emp-dep" className="block text-[12px] font-medium">Deposit To Account</label>
                        <select id="emp-dep" value={formAccountId} onChange={(e) => setFormAccountId(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] bg-white px-3 py-2 text-[13px]">
                          {state.accounts.filter((a) => a.type !== 'Corporate Card').map((a) => (
                            <option key={a.id} value={a.id}>{a.displayName}</option>
                          ))}
                        </select>
                      </div>
                      <div className="space-y-1">
                        <label htmlFor="emp-rec-amt" className="block text-[12px] font-medium">Amount Recovered (₹)</label>
                        <input id="emp-rec-amt" type="number" min={1} required value={empRecAmount} onChange={(e) => setEmpRecAmount(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] bg-white px-3 py-2 text-[13px]" />
                      </div>
                      <div className="space-y-1">
                        <label htmlFor="emp-chan" className="block text-[12px] font-medium">Recovery Channel</label>
                        <select id="emp-chan" value={empRecChannel} onChange={(e) => setEmpRecChannel(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] bg-white px-3 py-2 text-[13px]">
                          <option>Payroll Salary Deduction</option>
                          <option>NEFT / UPI Repayment</option>
                          <option>Full & Final Settlement</option>
                        </select>
                      </div>
                      <div className="space-y-1">
                        <label htmlFor="emp-rec-date" className="block text-[12px] font-medium">Recovery Date</label>
                        <input id="emp-rec-date" type="date" required value={formDate} onChange={(e) => setFormDate(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] bg-white px-3 py-2 text-[13px]" />
                      </div>
                      <div className="space-y-1">
                        <label htmlFor="emp-rec-utr" className="block text-[12px] font-medium">UTR / Payroll Ref</label>
                        <input id="emp-rec-utr" value={formUtr} onChange={(e) => setFormUtr(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] bg-white px-3 py-2 font-mono text-[13px]" />
                      </div>
                      <div className="space-y-1 sm:col-span-2">
                        <label htmlFor="emp-rec-rem" className="block text-[12px] font-medium">Remarks</label>
                        <input id="emp-rec-rem" value={formRemarks} onChange={(e) => setFormRemarks(e.target.value)} placeholder="Monthly EMI deduction" className="w-full rounded-[8px] border border-[#e2e8f0] bg-white px-3 py-2 text-[13px]" />
                      </div>
                    </div>
                    <div className="flex justify-end gap-2 border-t border-[#e2e8f0] pt-4">
                      <button type="button" onClick={closeEntryForm} className="rounded-[8px] border border-[#e2e8f0] px-5 py-2 text-[13px]">Cancel</button>
                      <button type="submit" className="rounded-[8px] bg-[#004cb6] px-6 py-2 text-[13px] font-medium text-white">Save Recovery</button>
                    </div>
                  </form>
                ) : (
                  <form
                    className="space-y-4"
                    onSubmit={(e) => {
                      e.preventDefault();
                      const p = Number(empNewPrincipal) || 0;
                      const t = Number(empNewTenure) || 6;
                      createEmployeeLoan({
                        companyId: formCompanyId,
                        employeeName: empNewName,
                        department: 'Operations',
                        principalAmount: p,
                        interestRate: 0,
                        tenureMonths: t,
                        installmentAmount: Math.round(p / t),
                        recoveryMode: 'Auto-Deduct from Monthly Payroll',
                        disbursementAccountId: formAccountId,
                        disbursementDate: formDate,
                        expectedClosureDate: '2027-06-30',
                        purpose: formRemarks || 'Employee personal advance',
                        alreadyDisbursed: false,
                      });
                      closeEntryForm();
                    }}
                  >
                    <div className="grid gap-4 sm:grid-cols-3">
                      <div className="space-y-1">
                        <label htmlFor="emp-new-name" className="block text-[12px] font-medium">Employee Name</label>
                        <input id="emp-new-name" required value={empNewName} onChange={(e) => setEmpNewName(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] bg-white px-3 py-2 text-[13px]" />
                      </div>
                      <div className="space-y-1">
                        <label htmlFor="emp-new-prin" className="block text-[12px] font-medium">Principal Amount (₹)</label>
                        <input id="emp-new-prin" type="number" min={1} required value={empNewPrincipal} onChange={(e) => setEmpNewPrincipal(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] bg-white px-3 py-2 text-[13px]" />
                      </div>
                      <div className="space-y-1">
                        <label htmlFor="emp-new-ten" className="block text-[12px] font-medium">Repayment Tenure (Months)</label>
                        <input id="emp-new-ten" type="number" min={1} required value={empNewTenure} onChange={(e) => setEmpNewTenure(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] bg-white px-3 py-2 text-[13px]" />
                      </div>
                      <div className="space-y-1">
                        <label htmlFor="emp-new-acc" className="block text-[12px] font-medium">Disburse From Account</label>
                        <select id="emp-new-acc" value={formAccountId} onChange={(e) => setFormAccountId(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] bg-white px-3 py-2 text-[13px]">
                          {state.accounts.filter((a) => a.type === 'Bank').map((a) => (
                            <option key={a.id} value={a.id}>{a.displayName}</option>
                          ))}
                        </select>
                      </div>
                      <div className="space-y-1">
                        <label htmlFor="emp-new-date" className="block text-[12px] font-medium">Disbursement Date</label>
                        <input id="emp-new-date" type="date" required value={formDate} onChange={(e) => setFormDate(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] bg-white px-3 py-2 text-[13px]" />
                      </div>
                      <div className="space-y-1">
                        <label htmlFor="emp-new-rem" className="block text-[12px] font-medium">Purpose / Remarks</label>
                        <input id="emp-new-rem" value={formRemarks} onChange={(e) => setFormRemarks(e.target.value)} placeholder="Employee personal advance" className="w-full rounded-[8px] border border-[#e2e8f0] bg-white px-3 py-2 text-[13px]" />
                      </div>
                    </div>
                    <div className="flex justify-end gap-2 border-t border-[#e2e8f0] pt-4">
                      <button type="button" onClick={closeEntryForm} className="rounded-[8px] border border-[#e2e8f0] px-5 py-2 text-[13px]">Cancel</button>
                      <button type="submit" className="rounded-[8px] bg-[#004cb6] px-6 py-2 text-[13px] font-medium text-white">Disburse Loan</button>
                    </div>
                  </form>
                )}
              </div>
            )}

            {/* 5. PARTNER WITHDRAW */}
            {activeMode === 'withdraw' && (
              <form
                className="space-y-4"
                onSubmit={(e) => {
                  e.preventDefault();
                  recordWithdrawal({
                    partnerId: wdPartnerId,
                    companyId: formCompanyId,
                    accountId: formAccountId,
                    amount: Number(wdAmount) || 0,
                    withdrawalType: wdType,
                    date: formDate,
                    utr: formUtr,
                    remarks: formRemarks,
                  });
                  closeEntryForm();
                }}
              >
                <div className="grid gap-3 sm:grid-cols-3">
                  {state.partners.map((p) => {
                    const targetMonth = formDate.slice(0, 7) || currentMonthISO();
                    const drawn = state.withdrawals
                      .filter((w) => w.partnerId === p.id && w.status === 'Completed' && w.date.startsWith(targetMonth))
                      .reduce((s, w) => s + w.amount, 0);
                    const rem = Math.max(0, state.withdrawalPolicy.globalMonthlyLimit - drawn);
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => setWdPartnerId(p.id)}
                        className={`rounded-[8px] border p-3 text-left ${
                          wdPartnerId === p.id ? 'border-[#004cb6] bg-[#eff6ff]' : 'border-[#e2e8f0] bg-white'
                        }`}
                      >
                        <p className="text-[13px] font-semibold text-[#0f172a]">{p.name}</p>
                        <p className="text-[11px] text-[#475569]">Rem. Limit ({formatMonthLabel(targetMonth)}): {formatINR(rem)}</p>
                      </button>
                    );
                  })}
                </div>
                <div className="grid gap-4 sm:grid-cols-3">
                  <div className="space-y-1">
                    <label htmlFor="wd-amt" className="block text-[12px] font-medium">Withdrawal Amount (₹)</label>
                    <input id="wd-amt" type="number" min={1} required value={wdAmount} onChange={(e) => setWdAmount(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] bg-white px-3 py-2 text-[13px]" />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="wd-type" className="block text-[12px] font-medium">Withdrawal Type</label>
                    <select id="wd-type" value={wdType} onChange={(e) => setWdType(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] bg-white px-3 py-2 text-[13px]">
                      <option>Monthly Drawing</option>
                      <option>Profit Share Distribution</option>
                      <option>Reimbursement</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="wd-acc" className="block text-[12px] font-medium">Paid From Bank Account</label>
                    <select id="wd-acc" value={formAccountId} onChange={(e) => setFormAccountId(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] bg-white px-3 py-2 text-[13px]">
                      {state.accounts.filter((a) => a.type === 'Bank').map((a) => (
                        <option key={a.id} value={a.id}>{a.displayName}</option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="wd-date" className="block text-[12px] font-medium">Withdrawal Date</label>
                    <input id="wd-date" type="date" required value={formDate} onChange={(e) => setFormDate(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] bg-white px-3 py-2 text-[13px]" />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="wd-utr" className="block text-[12px] font-medium">UTR / Reference</label>
                    <input id="wd-utr" required value={formUtr} onChange={(e) => setFormUtr(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] bg-white px-3 py-2 font-mono text-[13px]" />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="wd-rem" className="block text-[12px] font-medium">Remarks</label>
                    <input id="wd-rem" value={formRemarks} onChange={(e) => setFormRemarks(e.target.value)} placeholder="Monthly partner drawing" className="w-full rounded-[8px] border border-[#e2e8f0] bg-white px-3 py-2 text-[13px]" />
                  </div>
                </div>
                <div className="flex justify-end gap-2 border-t border-[#e2e8f0] pt-4">
                  <button type="button" onClick={closeEntryForm} className="rounded-[8px] border border-[#e2e8f0] px-5 py-2 text-[13px]">Cancel</button>
                  <button type="submit" className="rounded-[8px] bg-[#004cb6] px-6 py-2 text-[13px] font-medium text-white">Record Withdrawal</button>
                </div>
              </form>
            )}

            {/* 6-8. BORROW / LEND / INTER-COMPANY */}
            {(activeMode === 'borrow' || activeMode === 'lend' || activeMode === 'inter-company') && (() => {
              const nature =
                activeMode === 'borrow' ? 'Borrowing' : activeMode === 'lend' ? 'Lending' : 'Inter-Company';
              const matchingFacilities = state.facilities.filter((f) => f.nature === nature && f.status === 'Active');
              return (
                <div className="space-y-4">
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setBlSubMode('record')}
                      className={`rounded-[8px] px-3.5 py-1.5 text-[13px] font-medium ${
                        blSubMode === 'record' ? 'bg-[#eff6ff] text-[#004cb6]' : 'text-[#475569]'
                      }`}
                    >
                      Record {nature} Entry
                    </button>
                    <button
                      type="button"
                      onClick={() => setBlSubMode('new')}
                      className={`rounded-[8px] px-3.5 py-1.5 text-[13px] font-medium ${
                        blSubMode === 'new' ? 'bg-[#eff6ff] text-[#004cb6]' : 'text-[#475569]'
                      }`}
                    >
                      New {nature} Facility
                    </button>
                  </div>

                  {blSubMode === 'record' ? (
                    <form
                      className="space-y-4"
                      onSubmit={(e) => {
                        e.preventDefault();
                        const fid = blFacilityId || matchingFacilities[0]?.id;
                        if (!fid) {
                          pushToast(`No active ${nature} facility — switch to New ${nature} Facility`, 'warning');
                          return;
                        }
                        recordFacilityEvent({
                          facilityId: fid,
                          amount: Number(blAmount) || 0,
                          interestComponent: Number(blInterest) || 0,
                          accountId: formAccountId,
                          toAccountId: activeMode === 'inter-company' ? formToAccountId : undefined,
                          date: formDate,
                          utr: formUtr,
                          remarks: formRemarks,
                        });
                        closeEntryForm();
                      }}
                    >
                      <div className="grid gap-4 sm:grid-cols-2">
                        <div className="space-y-1">
                          <label htmlFor="bl-fac" className="block text-[12px] font-medium">Party / Facility</label>
                          <select
                            id="bl-fac"
                            value={blFacilityId || matchingFacilities[0]?.id || ''}
                            onChange={(e) => setBlFacilityId(e.target.value)}
                            className="w-full rounded-[8px] border border-[#e2e8f0] bg-white px-3 py-2 text-[13px]"
                          >
                            {matchingFacilities.map((f) => (
                              <option key={f.id} value={f.id}>
                                {f.code} • {f.partyName} (Outst: {formatINR(f.principalAmount - f.settledAmount)})
                              </option>
                            ))}
                          </select>
                        </div>
                        <div className="space-y-1">
                          <label htmlFor="bl-amt" className="block text-[12px] font-medium">Amount (₹)</label>
                          <input id="bl-amt" type="number" min={1} required value={blAmount} onChange={(e) => setBlAmount(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] bg-white px-3 py-2 text-[13px]" />
                        </div>
                        <div className="space-y-1">
                          <label htmlFor="bl-int" className="block text-[12px] font-medium">Interest Component (₹)</label>
                          <input id="bl-int" type="number" min={0} value={blInterest} onChange={(e) => setBlInterest(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] bg-white px-3 py-2 text-[13px]" />
                        </div>
                        <div className="space-y-1">
                          <label htmlFor="bl-acc" className="block text-[12px] font-medium">
                            {activeMode === 'inter-company' ? 'Source Bank Account' : 'Bank Account'}
                          </label>
                          <select id="bl-acc" value={formAccountId} onChange={(e) => setFormAccountId(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] bg-white px-3 py-2 text-[13px]">
                            {state.accounts.filter((a) => a.type === 'Bank').map((a) => (
                              <option key={a.id} value={a.id}>{a.displayName}</option>
                            ))}
                          </select>
                        </div>
                        {activeMode === 'inter-company' && (
                          <div className="space-y-1">
                            <label htmlFor="bl-to-acc" className="block text-[12px] font-medium">Receiving Entity Bank Account</label>
                            <select id="bl-to-acc" value={formToAccountId} onChange={(e) => setFormToAccountId(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] bg-white px-3 py-2 text-[13px]">
                              {state.accounts.filter((a) => a.type === 'Bank').map((a) => (
                                <option key={a.id} value={a.id}>{a.displayName}</option>
                              ))}
                            </select>
                          </div>
                        )}
                        <div className="space-y-1">
                          <label htmlFor="bl-rec-date" className="block text-[12px] font-medium">Date</label>
                          <input id="bl-rec-date" type="date" required value={formDate} onChange={(e) => setFormDate(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] bg-white px-3 py-2 text-[13px]" />
                        </div>
                        <div className="space-y-1">
                          <label htmlFor="bl-rec-utr" className="block text-[12px] font-medium">UTR / Reference</label>
                          <input id="bl-rec-utr" required value={formUtr} onChange={(e) => setFormUtr(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] bg-white px-3 py-2 font-mono text-[13px]" />
                        </div>
                        <div className="space-y-1 sm:col-span-2">
                          <label htmlFor="bl-rec-rem" className="block text-[12px] font-medium">Remarks</label>
                          <input id="bl-rec-rem" value={formRemarks} onChange={(e) => setFormRemarks(e.target.value)} placeholder="Installment / Settlement note" className="w-full rounded-[8px] border border-[#e2e8f0] bg-white px-3 py-2 text-[13px]" />
                        </div>
                      </div>
                      <div className="flex justify-end gap-2 border-t border-[#e2e8f0] pt-4">
                        <button type="button" onClick={closeEntryForm} className="rounded-[8px] border border-[#e2e8f0] px-5 py-2 text-[13px]">Cancel</button>
                        <button type="submit" className="rounded-[8px] bg-[#004cb6] px-6 py-2 text-[13px] font-medium text-white">Save Entry</button>
                      </div>
                    </form>
                  ) : (
                    <form
                      className="space-y-4"
                      onSubmit={(e) => {
                        e.preventDefault();
                        const fromComp = state.companies.find((c) => c.id === formCompanyId)?.name || 'Source';
                        const toComp = state.companies.find((c) => c.id === formToCompanyId)?.name || 'Dest';
                        createFacility({
                          nature,
                          companyId: formCompanyId,
                          toCompanyId: activeMode === 'inter-company' ? formToCompanyId : undefined,
                          partyName: activeMode === 'inter-company' ? `${fromComp} → ${toComp}` : blPartyName,
                          accountId: formAccountId,
                          toAccountId: activeMode === 'inter-company' ? formToAccountId : undefined,
                          principalAmount: Number(blAmount) || 0,
                          interestRate: Number(blRate) || 0,
                          tenureMonths: Number(blTenure) || 12,
                          installmentAmount: Math.round((Number(blAmount) || 0) / Math.max(1, Number(blTenure) || 12)),
                          disbursementDate: formDate,
                          maturityDate: '2027-12-20',
                          utr: formUtr,
                          purpose: formRemarks || `${nature} facility`,
                        });
                        closeEntryForm();
                      }}
                    >
                      <div className="grid gap-4 sm:grid-cols-2">
                        {activeMode === 'inter-company' ? (
                          <>
                            <div className="space-y-1">
                              <label htmlFor="bl-from-co" className="block text-[12px] font-medium">From Company (Lender)</label>
                              <select id="bl-from-co" value={formCompanyId} onChange={(e) => setFormCompanyId(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] bg-white px-3 py-2 text-[13px]">
                                {state.companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                              </select>
                            </div>
                            <div className="space-y-1">
                              <label htmlFor="bl-to-co" className="block text-[12px] font-medium">To Company (Borrower)</label>
                              <select id="bl-to-co" value={formToCompanyId} onChange={(e) => setFormToCompanyId(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] bg-white px-3 py-2 text-[13px]">
                                {state.companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                              </select>
                            </div>
                            <div className="space-y-1">
                              <label htmlFor="bl-new-acc" className="block text-[12px] font-medium">Paid From Bank Account</label>
                              <select id="bl-new-acc" value={formAccountId} onChange={(e) => setFormAccountId(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] bg-white px-3 py-2 text-[13px]">
                                {state.accounts.filter((a) => a.type === 'Bank').map((a) => <option key={a.id} value={a.id}>{a.displayName}</option>)}
                              </select>
                            </div>
                            <div className="space-y-1">
                              <label htmlFor="bl-new-to-acc" className="block text-[12px] font-medium">Receiving Bank Account</label>
                              <select id="bl-new-to-acc" value={formToAccountId} onChange={(e) => setFormToAccountId(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] bg-white px-3 py-2 text-[13px]">
                                {state.accounts.filter((a) => a.type === 'Bank').map((a) => <option key={a.id} value={a.id}>{a.displayName}</option>)}
                              </select>
                            </div>
                          </>
                        ) : (
                          <>
                            <div className="space-y-1">
                              <label htmlFor="bl-party" className="block text-[12px] font-medium">Lender / Borrower / Entity Name</label>
                              <input id="bl-party" required value={blPartyName} onChange={(e) => setBlPartyName(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] bg-white px-3 py-2 text-[13px]" />
                            </div>
                            <div className="space-y-1">
                              <label htmlFor="bl-new-acc" className="block text-[12px] font-medium">
                                {activeMode === 'borrow' ? 'Disbursed Into Bank Account' : 'Paid From Bank Account'}
                              </label>
                              <select id="bl-new-acc" value={formAccountId} onChange={(e) => setFormAccountId(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] bg-white px-3 py-2 text-[13px]">
                                {state.accounts.filter((a) => a.type === 'Bank').map((a) => <option key={a.id} value={a.id}>{a.displayName}</option>)}
                              </select>
                            </div>
                          </>
                        )}
                        <div className="space-y-1">
                          <label htmlFor="bl-prin" className="block text-[12px] font-medium">Principal Amount (₹)</label>
                          <input id="bl-prin" type="number" min={1} required value={blAmount} onChange={(e) => setBlAmount(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] bg-white px-3 py-2 text-[13px]" />
                        </div>
                        <div className="space-y-1">
                          <label htmlFor="bl-rate" className="block text-[12px] font-medium">Interest Rate (% p.a.)</label>
                          <input id="bl-rate" type="number" step="0.1" value={blRate} onChange={(e) => setBlRate(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] bg-white px-3 py-2 text-[13px]" />
                        </div>
                        <div className="space-y-1">
                          <label htmlFor="bl-ten" className="block text-[12px] font-medium">Tenure (Months)</label>
                          <input id="bl-ten" type="number" min={1} value={blTenure} onChange={(e) => setBlTenure(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] bg-white px-3 py-2 text-[13px]" />
                        </div>
                        <div className="space-y-1">
                          <label htmlFor="bl-new-date" className="block text-[12px] font-medium">Disbursement Date</label>
                          <input id="bl-new-date" type="date" required value={formDate} onChange={(e) => setFormDate(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] bg-white px-3 py-2 text-[13px]" />
                        </div>
                        <div className="space-y-1">
                          <label htmlFor="bl-new-utr" className="block text-[12px] font-medium">UTR / Reference</label>
                          <input id="bl-new-utr" required value={formUtr} onChange={(e) => setFormUtr(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] bg-white px-3 py-2 font-mono text-[13px]" />
                        </div>
                        <div className="space-y-1">
                          <label htmlFor="bl-new-rem" className="block text-[12px] font-medium">Purpose / Remarks</label>
                          <input id="bl-new-rem" value={formRemarks} onChange={(e) => setFormRemarks(e.target.value)} placeholder={`${nature} facility`} className="w-full rounded-[8px] border border-[#e2e8f0] bg-white px-3 py-2 text-[13px]" />
                        </div>
                      </div>
                      <div className="flex justify-end gap-2 border-t border-[#e2e8f0] pt-4">
                        <button type="button" onClick={closeEntryForm} className="rounded-[8px] border border-[#e2e8f0] px-5 py-2 text-[13px]">Cancel</button>
                        <button type="submit" className="rounded-[8px] bg-[#004cb6] px-6 py-2 text-[13px] font-medium text-white">Create Facility</button>
                      </div>
                    </form>
                  )}
                </div>
              );
            })()}
          </div>
        </div>
      </div>
    );
  }

  // Transaction Detail View (matching 1:20843–1:23019 + inline Edit Entry)
  if (selectedTxn) {
    const acc = state.accounts.find((a) => a.id === selectedTxn.accountId);
    const toAcc = selectedTxn.toAccountId ? state.accounts.find((a) => a.id === selectedTxn.toAccountId) : undefined;
    const comp = state.companies.find((c) => c.id === selectedTxn.companyId);
    const baseAmt = selectedTxn.gstAmount ? selectedTxn.amount - selectedTxn.gstAmount : selectedTxn.amount;
    const isEditingThis = editingTxnId === selectedTxn.id;
    const canEdit = selectedTxn.type === 'Income' || selectedTxn.type === 'Expense';

    const startEditTxn = () => {
      setEditingTxnId(selectedTxn.id);
      setEditDate(selectedTxn.date);
      setEditParty(selectedTxn.party);
      setEditFolderId(selectedTxn.folderId || '');
      setEditAccountId(selectedTxn.accountId);
      setEditAmount(String(selectedTxn.amount));
      setEditGstInclusive(Boolean(selectedTxn.gstInclusive));
      setEditGstRate(String(selectedTxn.gstRate || 18));
      setEditTdsAmount(String(selectedTxn.tdsAmount || 0));
      setEditUtr(selectedTxn.utr || '');
      setEditRemarks(selectedTxn.remarks);
      setEditAttachment(selectedTxn.attachmentName || '');
    };

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              setEditingTxnId(null);
              setSelectedTxnId(null);
            }}
            className="inline-flex items-center gap-1.5 rounded-[8px] border border-[#e2e8f0] bg-white px-3.5 py-2 text-[13px] font-medium text-[#0f172a] hover:bg-[#f8fafc]"
          >
            <ArrowLeft className="h-4 w-4" /> Back to Transactions
          </button>

          <div className="flex items-center gap-2">
            {canEdit && !isEditingThis && (
              <button
                type="button"
                onClick={startEditTxn}
                className="inline-flex items-center gap-1.5 rounded-[8px] border border-[#e2e8f0] bg-white px-3.5 py-2 text-[13px] font-medium text-[#0f172a] hover:bg-[#f8fafc]"
              >
                <Pencil className="h-4 w-4" /> Edit Entry
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setEditingTxnId(null);
                deleteTransaction(selectedTxn.id);
              }}
              className="inline-flex items-center gap-1.5 rounded-[8px] border border-[#fecaca] bg-[#fef2f2] px-3.5 py-2 text-[13px] font-medium text-[#dc2626] hover:bg-[#fee2e2]"
            >
              <Trash2 className="h-4 w-4" /> Delete & Reverse
            </button>
          </div>
        </div>

        {isEditingThis ? (
          <form
            className="space-y-4 rounded-[12px] border border-[#e2e8f0] bg-white p-6 shadow-xs"
            onSubmit={(e) => {
              e.preventDefault();
              updateTransaction(selectedTxn.id, {
                date: editDate,
                party: editParty,
                folderId: editFolderId || undefined,
                remarks: editRemarks,
                accountId: editAccountId,
                amount: Number(editAmount) || 0,
                gstInclusive: editGstInclusive,
                gstRate: Number(editGstRate) || 18,
                tdsAmount: Number(editTdsAmount) || 0,
                utr: editUtr,
                attachmentName: editAttachment || undefined,
              });
              setEditingTxnId(null);
            }}
          >
            <div className="flex items-center justify-between border-b border-[#e2e8f0] pb-3">
              <div>
                <h2 className="text-[18px] font-semibold text-[#0f172a]">Edit {selectedTxn.txnCode}</h2>
                <p className="text-[12px] text-[#64748b]">Updating amount or account automatically reconciles live balances.</p>
              </div>
              <Badge label={selectedTxn.type} tone={toneForTxnType(selectedTxn.type)} />
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-1">
                <label htmlFor="ed-date" className="block text-[12px] font-medium">Date</label>
                <input id="ed-date" type="date" required value={editDate} onChange={(e) => setEditDate(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] px-3 py-2 text-[13px]" />
              </div>
              <div className="space-y-1">
                <label htmlFor="ed-party" className="block text-[12px] font-medium">Party / Vendor</label>
                <input id="ed-party" required value={editParty} onChange={(e) => setEditParty(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] px-3 py-2 text-[13px]" />
              </div>
              <div className="space-y-1">
                <label htmlFor="ed-folder" className="block text-[12px] font-medium">Folder / Category</label>
                <select id="ed-folder" value={editFolderId} onChange={(e) => setEditFolderId(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] bg-white px-3 py-2 text-[13px]">
                  <option value="">None</option>
                  {state.folders.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
                </select>
              </div>
              <div className="space-y-1">
                <label htmlFor="ed-acc" className="block text-[12px] font-medium">Account</label>
                <select id="ed-acc" value={editAccountId} onChange={(e) => setEditAccountId(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] bg-white px-3 py-2 text-[13px]">
                  {state.accounts.map((a) => <option key={a.id} value={a.id}>{a.displayName} ({formatINR(a.balance)})</option>)}
                </select>
              </div>
              <div className="space-y-1">
                <label htmlFor="ed-amt" className="block text-[12px] font-medium">Amount (₹)</label>
                <input id="ed-amt" type="number" min={1} required value={editAmount} onChange={(e) => setEditAmount(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] px-3 py-2 text-[13px]" />
              </div>
              <div className="space-y-1">
                <label htmlFor="ed-utr" className="block text-[12px] font-medium">UTR / Reference</label>
                <input id="ed-utr" value={editUtr} onChange={(e) => setEditUtr(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] px-3 py-2 font-mono text-[13px]" />
              </div>
              <div className="space-y-1 sm:col-span-2">
                <label htmlFor="ed-rem" className="block text-[12px] font-medium">Narration / Remarks</label>
                <input id="ed-rem" value={editRemarks} onChange={(e) => setEditRemarks(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] px-3 py-2 text-[13px]" />
              </div>
              <div className="space-y-1">
                <label htmlFor="ed-tds" className="block text-[12px] font-medium">TDS (₹)</label>
                <input id="ed-tds" type="number" min={0} value={editTdsAmount} onChange={(e) => setEditTdsAmount(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] px-3 py-2 text-[13px]" />
              </div>
            </div>
            <label className="inline-flex items-center gap-2 text-[13px]">
              <input type="checkbox" checked={editGstInclusive} onChange={(e) => setEditGstInclusive(e.target.checked)} className="h-4 w-4 accent-[#004cb6]" />
              Inclusive of GST ({editGstRate}%)
            </label>
            <div className="flex justify-end gap-2 border-t border-[#e2e8f0] pt-3">
              <button type="button" onClick={() => setEditingTxnId(null)} className="rounded-[8px] border border-[#e2e8f0] px-4 py-2 text-[13px]">Cancel</button>
              <button type="submit" className="rounded-[8px] bg-[#004cb6] px-5 py-2 text-[13px] font-medium text-white">Save Changes</button>
            </div>
          </form>
        ) : (
        <div className="rounded-[12px] border border-[#e2e8f0] bg-white p-6 shadow-xs">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#e2e8f0] pb-5">
            <div>
              <div className="flex items-center gap-2.5">
                <span className="font-mono text-[13px] font-semibold text-[#64748b]">{selectedTxn.txnCode}</span>
                <Badge label={selectedTxn.type} tone={toneForTxnType(selectedTxn.type)} />
              </div>
              <h2 className="mt-2 text-[22px] font-semibold text-[#0f172a]">
                {selectedTxn.party || 'Uncategorized Entry'}
              </h2>
              <p className="mt-1 text-[14px] text-[#475569]">{selectedTxn.remarks}</p>
            </div>
            <div className="text-right">
              <p className="text-[12px] text-[#64748b]">Total Amount</p>
              <p
                className={`text-[28px] font-bold tracking-tight ${
                  selectedTxn.type === 'Income'
                    ? 'text-[#16a34a]'
                    : selectedTxn.type === 'Expense'
                    ? 'text-[#dc2626]'
                    : 'text-[#004cb6]'
                }`}
              >
                {selectedTxn.type === 'Income' ? `+ ${formatINR(selectedTxn.amount)}` : selectedTxn.type === 'Expense' ? `- ${formatINR(selectedTxn.amount)}` : formatINR(selectedTxn.amount)}
              </p>
            </div>
          </div>

          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-[8px] bg-[#f8fafc] p-3.5">
              <p className="text-[11px] font-semibold uppercase text-[#64748b]">Transaction Date</p>
              <p className="mt-1 text-[14px] font-medium text-[#0f172a]">{formatDisplayDate(selectedTxn.date)}</p>
            </div>
            <div className="rounded-[8px] bg-[#f8fafc] p-3.5">
              <p className="text-[11px] font-semibold uppercase text-[#64748b]">Company Entity</p>
              <p className="mt-1 text-[14px] font-medium text-[#0f172a]">{comp?.name || '—'}</p>
            </div>
            <div className="rounded-[8px] bg-[#f8fafc] p-3.5">
              <p className="text-[11px] font-semibold uppercase text-[#64748b]">
                {toAcc ? 'From → To Account' : 'Account'}
              </p>
              <p className="mt-1 text-[14px] font-medium text-[#0f172a]">
                {toAcc ? `${acc?.displayName} → ${toAcc.displayName}` : acc?.displayName || '—'}
              </p>
            </div>
            <div className="rounded-[8px] bg-[#f8fafc] p-3.5">
              <p className="text-[11px] font-semibold uppercase text-[#64748b]">UTR / Reference</p>
              <p className="mt-1 font-mono text-[13px] font-medium text-[#0f172a]">{selectedTxn.utr || '—'}</p>
            </div>
          </div>

          <div className="mt-6 grid gap-6 lg:grid-cols-2">
            <div className="rounded-[10px] border border-[#e2e8f0] p-4">
              <h3 className="text-[14px] font-semibold text-[#0f172a]">Accounting & Tax Split</h3>
              <div className="mt-3 divide-y divide-[#f1f5f9] text-[13px]">
                <div className="flex justify-between py-2">
                  <span className="text-[#475569]">Base Taxable Value</span>
                  <span className="font-medium text-[#0f172a]">{formatINR(baseAmt)}</span>
                </div>
                <div className="flex justify-between py-2">
                  <span className="text-[#475569]">GST ({selectedTxn.gstRate || 0}%)</span>
                  <span className="font-medium text-[#0f172a]">{formatINR(selectedTxn.gstAmount || 0)}</span>
                </div>
                <div className="flex justify-between py-2">
                  <span className="text-[#475569]">TDS Withheld</span>
                  <span className="font-medium text-[#0f172a]">{formatINR(selectedTxn.tdsAmount || 0)}</span>
                </div>
                <div className="flex justify-between py-2 font-semibold">
                  <span>Recorded By</span>
                  <span>{selectedTxn.updatedBy}</span>
                </div>
              </div>
            </div>

            <div className="rounded-[10px] border border-[#e2e8f0] p-4">
              <h3 className="text-[14px] font-semibold text-[#0f172a]">Attached Proof & Narration</h3>
              <p className="mt-2 text-[13px] text-[#475569]">{selectedTxn.remarks}</p>
              <div className="mt-4 rounded-[8px] border border-dashed border-[#cbd5e1] bg-[#f8fafc] p-4 text-center text-[13px] text-[#64748b]">
                {selectedTxn.attachmentName ? (
                  <span className="font-medium text-[#004cb6]">Attached: {selectedTxn.attachmentName}</span>
                ) : (
                  'No supporting invoice/receipt file uploaded for this voucher.'
                )}
              </div>
            </div>
          </div>
        </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* 6 KPI Cards */}
      <section aria-label="Transaction totals" className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
        {[
          { label: 'Total Income', value: formatINR(kpis.income), color: 'text-[#16a34a]' },
          { label: 'Total Expense', value: formatINR(kpis.expense), color: 'text-[#dc2626]' },
          { label: 'Total Borrow', value: formatINR(kpis.borrow), color: 'text-[#0f172a]' },
          { label: 'Total Lend', value: formatINR(kpis.lend), color: 'text-[#0f172a]' },
          { label: 'Total Withdraw', value: formatINR(kpis.withdraw), color: 'text-[#0f172a]' },
          { label: 'Internal Transfers', value: formatINR(kpis.transfer), color: 'text-[#004cb6]' },
        ].map((card) => (
          <div key={card.label} className="rounded-[12px] border border-[#e2e8f0] bg-white px-4 py-3.5 shadow-xs">
            <p className="text-[12px] text-[#475569]">{card.label}</p>
            <p className={`mt-1.5 text-[20px] font-semibold tracking-tight ${card.color}`}>{card.value}</p>
          </div>
        ))}
      </section>

      {/* Main Ledger Card */}
      <div className="rounded-[12px] border border-[#e2e8f0] bg-white shadow-xs">
        {/* Tabs & Action Buttons */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e2e8f0] px-5 pt-3">
          <div role="tablist" aria-label="Transaction status tabs" className="flex items-center gap-6">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'all'}
              onClick={() => {
                setActiveTab('all');
                setPage(1);
              }}
              className={`border-b-2 pb-3 text-[14px] font-medium transition-colors ${
                activeTab === 'all'
                  ? 'border-[#0b63e5] text-[#0b63e5]'
                  : 'border-transparent text-[#64748b] hover:text-[#0f172a]'
              }`}
            >
              All Transactions
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'incomplete'}
              onClick={() => {
                setActiveTab('incomplete');
                setPage(1);
              }}
              className={`inline-flex items-center gap-2 border-b-2 pb-3 text-[14px] font-medium transition-colors ${
                activeTab === 'incomplete'
                  ? 'border-[#0b63e5] text-[#0b63e5]'
                  : 'border-transparent text-[#64748b] hover:text-[#0f172a]'
              }`}
            >
              Incomplete
              <span className="rounded-full bg-[#fef3c7] px-2 py-0.5 text-[11px] font-semibold text-[#b45309]">
                {incompleteCount}
              </span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2 pb-3">
            <button
              type="button"
              onClick={() => {
                setImportStep(1);
                setImportOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-[8px] border border-[#e2e8f0] bg-white px-3 py-1.5 text-[13px] font-medium text-[#0f172a] hover:bg-[#f8fafc]"
            >
              <Upload className="h-3.5 w-3.5" /> Import
            </button>
            <button
              type="button"
              onClick={handleExport}
              className="inline-flex items-center gap-1.5 rounded-[8px] border border-[#e2e8f0] bg-white px-3 py-1.5 text-[13px] font-medium text-[#0f172a] hover:bg-[#f8fafc]"
            >
              <Download className="h-3.5 w-3.5" /> Export
            </button>
            <button
              type="button"
              onClick={() => setInternalMode('expense')}
              className="inline-flex items-center gap-1.5 rounded-[8px] bg-[#004cb6] px-3.5 py-1.5 text-[13px] font-medium text-white hover:bg-[#0b63e5]"
            >
              <Plus className="h-4 w-4" /> Add New
            </button>
          </div>
        </div>

        {/* Filters Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e2e8f0] px-5 py-3.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex h-[34px] w-[240px] items-center gap-2 rounded-[8px] border border-[#e2e8f0] px-3">
              <Search className="h-4 w-4 text-[#64748b]" />
              <input
                type="search"
                aria-label="Search party, voucher, reference"
                placeholder="Search party, voucher, ref..."
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setPage(1);
                }}
                className="w-full bg-transparent text-[13px] focus:outline-none"
              />
            </div>

            <select
              aria-label="Filter by account"
              value={accountFilter}
              onChange={(e) => {
                setAccountFilter(e.target.value);
                setPage(1);
              }}
              className="h-[34px] rounded-[8px] border border-[#e2e8f0] bg-white px-3 text-[13px]"
            >
              <option value="all">All Accounts</option>
              {state.accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.displayName}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by vendor or party"
              value={partyFilter}
              onChange={(e) => {
                setPartyFilter(e.target.value);
                setPage(1);
              }}
              className="h-[34px] rounded-[8px] border border-[#e2e8f0] bg-white px-3 text-[13px]"
            >
              <option value="all">All Vendor/Party</option>
              {uniqueParties.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by transaction type"
              value={typeFilter}
              onChange={(e) => {
                setTypeFilter(e.target.value);
                setPage(1);
              }}
              className="h-[34px] rounded-[8px] border border-[#e2e8f0] bg-white px-3 text-[13px]"
            >
              <option value="all">All Type</option>
              {(['Income', 'Expense', 'Transfer', 'Borrow', 'Lend', 'Inter-Company', 'Employee Loan', 'Partner Withdraw'] as TransactionType[]).map(
                (tp) => (
                  <option key={tp} value={tp}>
                    {tp}
                  </option>
                )
              )}
            </select>
          </div>

          <div className="flex items-center gap-1 rounded-[8px] border border-[#e2e8f0] bg-white px-2 py-1 text-[13px]">
            <button
              type="button"
              aria-label="Previous month"
              onClick={() => setMonthFilter((m) => shiftMonth(m, -1))}
              className="rounded p-1 hover:bg-[#f1f5f9]"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setMonthFilter((m) => (m === 'all' ? '2026-12' : 'all'))}
              className="min-w-[96px] px-2 text-center font-medium text-[#0f172a]"
            >
              {formatMonthLabel(monthFilter)}
            </button>
            <button
              type="button"
              aria-label="Next month"
              onClick={() => setMonthFilter((m) => shiftMonth(m, 1))}
              className="rounded p-1 hover:bg-[#f1f5f9]"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Bulk selection bar */}
        {selectedIds.length > 0 && activeTab === 'all' && (
          <div className="flex items-center justify-between border-b border-[#bfdbfe] bg-[#eff6ff] px-5 py-2.5 text-[13px]">
            <span className="font-medium text-[#1e40af]">{selectedIds.length} transaction(s) selected</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  const selRows = state.transactions.filter((t) => selectedIds.includes(t.id));
                  downloadCSV(
                    'balanceos-selected-transactions.csv',
                    ['Txn Code', 'Date', 'Party / Vendor', 'Remarks', 'Type', 'Amount (INR)', 'UTR'],
                    selRows.map((t) => [t.txnCode, t.date, t.party, t.remarks, t.type, t.amount, t.utr || ''])
                  );
                  pushToast(`Exported ${selRows.length} selected transaction(s)`);
                }}
                className="rounded-[6px] border border-[#bfdbfe] bg-white px-3 py-1 text-[12px] font-medium text-[#004cb6]"
              >
                Export Selected
              </button>
              <button
                type="button"
                onClick={() => {
                  bulkDeleteTransactions(selectedIds);
                  setSelectedIds([]);
                }}
                className="rounded-[6px] bg-[#dc2626] px-3 py-1 text-[12px] font-medium text-white"
              >
                Delete Selected
              </button>
            </div>
          </div>
        )}

        {/* Table */}
        <div className="table-wrapper">
          <table className="w-full border-collapse text-left text-[13px]">
            <thead className="bg-[#f8fafc] text-[11px] font-semibold uppercase tracking-wide text-[#64748b]">
              <tr>
                <th scope="col" className="w-10 px-4 py-3">
                  <input
                    type="checkbox"
                    aria-label="Select all visible transactions"
                    checked={pagedTxns.length > 0 && pagedTxns.every((t) => selectedIds.includes(t.id))}
                    onChange={(e) => {
                      if (e.target.checked) {
                        setSelectedIds(pagedTxns.map((t) => t.id));
                      } else {
                        setSelectedIds([]);
                      }
                    }}
                    className="h-4 w-4 accent-[#004cb6]"
                  />
                </th>
                <th scope="col" className="px-5 py-3">Date & Txn ID</th>
                <th scope="col" className="px-5 py-3">Party / Vendor</th>
                <th scope="col" className="px-5 py-3">Remarks / Bank Narration</th>
                <th scope="col" className="px-5 py-3">Account</th>
                <th scope="col" className="px-5 py-3">Type</th>
                <th scope="col" className="px-5 py-3 text-right">Amount</th>
                <th scope="col" className="px-5 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e2e8f0]">
              {pagedTxns.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-5 py-10 text-center text-[#64748b]">
                    No transactions match your current filters.
                  </td>
                </tr>
              ) : (
                pagedTxns.map((txn) => {
                  const acc = state.accounts.find((a) => a.id === txn.accountId);
                  const toAcc = txn.toAccountId ? state.accounts.find((a) => a.id === txn.toAccountId) : null;
                  const isIncomplete = Boolean(txn.incomplete);
                  const isChecked = selectedIds.includes(txn.id);

                  return (
                    <tr
                      key={txn.id}
                      onClick={() => !isIncomplete && setSelectedTxnId(txn.id)}
                      className={isIncomplete ? 'bg-[#fffbeb]/40' : 'cursor-pointer hover:bg-[#f8fafc]'}
                    >
                      <td className="px-4 py-3.5" onClick={(e) => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          aria-label={`Select ${txn.txnCode}`}
                          checked={isChecked}
                          onChange={(e) => {
                            setSelectedIds((prev) =>
                              e.target.checked ? [...prev, txn.id] : prev.filter((id) => id !== txn.id)
                            );
                          }}
                          className="h-4 w-4 accent-[#004cb6]"
                        />
                      </td>
                      <td className="whitespace-nowrap px-5 py-3.5">
                        <p className="font-medium text-[#0f172a]">{formatDisplayDate(txn.date)}</p>
                        <p className="font-mono text-[11px] text-[#64748b]">{txn.txnCode}</p>
                      </td>

                      <td className="px-5 py-3.5" onClick={(e) => isIncomplete && e.stopPropagation()}>
                        {isIncomplete ? (
                          <div className="flex flex-col gap-1">
                            <input
                              type="text"
                              aria-label="Assign party or vendor"
                              placeholder="Assign party / vendor..."
                              value={draftParties[txn.id] ?? txn.party}
                              onChange={(e) =>
                                setDraftParties((p) => ({ ...p, [txn.id]: e.target.value }))
                              }
                              className="w-[180px] rounded-[6px] border border-[#cbd5e1] bg-white px-2.5 py-1 text-[12px]"
                            />
                            <select
                              aria-label="Assign folder"
                              value={draftFolders[txn.id] ?? ''}
                              onChange={(e) =>
                                setDraftFolders((p) => ({ ...p, [txn.id]: e.target.value }))
                              }
                              className="w-[180px] rounded-[6px] border border-[#cbd5e1] bg-white px-2 py-1 text-[11px] text-[#475569]"
                            >
                              <option value="">Select Folder (optional)...</option>
                              {state.folders.map((f) => (
                                <option key={f.id} value={f.id}>
                                  {f.name}
                                </option>
                              ))}
                            </select>
                          </div>
                        ) : (
                          <div>
                            <p className="font-medium text-[#0f172a]">{txn.party}</p>
                            {txn.utr && <p className="text-[11px] text-[#64748b]">UTR: {txn.utr}</p>}
                          </div>
                        )}
                      </td>

                      <td className="px-5 py-3.5 text-[#475569]">{txn.remarks}</td>

                      <td className="whitespace-nowrap px-5 py-3.5 text-[#334155]">
                        {toAcc ? `${acc?.displayName} → ${toAcc.displayName}` : acc?.displayName || '—'}
                      </td>

                      <td className="px-5 py-3.5" onClick={(e) => isIncomplete && e.stopPropagation()}>
                        {isIncomplete ? (
                          <select
                            aria-label="Assign transaction type"
                            value={draftTypes[txn.id] ?? txn.type}
                            onChange={(e) =>
                              setDraftTypes((p) => ({
                                ...p,
                                [txn.id]: e.target.value as TransactionType,
                              }))
                            }
                            className="rounded-[6px] border border-[#cbd5e1] bg-white px-2 py-1 text-[12px]"
                          >
                            <option value="Income">Income</option>
                            <option value="Expense">Expense</option>
                            <option value="Transfer">Transfer</option>
                          </select>
                        ) : (
                          <Badge label={txn.type} tone={toneForTxnType(txn.type)} />
                        )}
                      </td>

                      <td
                        className={`whitespace-nowrap px-5 py-3.5 text-right font-semibold ${
                          txn.type === 'Income'
                            ? 'text-[#16a34a]'
                            : txn.type === 'Expense'
                            ? 'text-[#dc2626]'
                            : 'text-[#004cb6]'
                        }`}
                      >
                        {txn.type === 'Income' ? `+ ${formatINR(txn.amount)}` : txn.type === 'Expense' ? `- ${formatINR(txn.amount)}` : formatINR(txn.amount)}
                      </td>

                      <td className="whitespace-nowrap px-5 py-3.5 text-right" onClick={(e) => e.stopPropagation()}>
                        {isIncomplete ? (
                          <button
                            type="button"
                            onClick={() => {
                              const partyVal = (draftParties[txn.id] ?? txn.party).trim();
                              if (!partyVal) {
                                pushToast('Please enter a party/vendor name before saving', 'warning');
                                return;
                              }
                              completeTransaction(
                                txn.id,
                                partyVal,
                                draftTypes[txn.id] ?? txn.type,
                                draftFolders[txn.id] || undefined
                              );
                            }}
                            className="inline-flex items-center gap-1 rounded-[6px] bg-[#004cb6] px-3 py-1 text-[12px] font-medium text-white hover:bg-[#0b63e5]"
                          >
                            <Check className="h-3.5 w-3.5" /> Save
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setSelectedTxnId(txn.id)}
                            className="text-[12px] font-medium text-[#004cb6] hover:underline"
                          >
                            View
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#e2e8f0] px-5 py-3 text-[13px] text-[#475569]">
          <span>
            Showing {filteredTxns.length === 0 ? 0 : (page - 1) * pageSize + 1}–
            {Math.min(page * pageSize, filteredTxns.length)} of {filteredTxns.length} transactions
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="rounded-[6px] border border-[#e2e8f0] px-2.5 py-1 disabled:opacity-40"
            >
              Previous
            </button>
            {Array.from({ length: totalPages }, (_, i) => i + 1).map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setPage(n)}
                className={`h-7 w-7 rounded-[6px] text-[12px] font-medium ${
                  n === page ? 'bg-[#004cb6] text-white' : 'border border-[#e2e8f0] hover:bg-[#f8fafc]'
                }`}
              >
                {n}
              </button>
            ))}
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="rounded-[6px] border border-[#e2e8f0] px-2.5 py-1 disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      </div>

      {/* 3-Step Bank Statement Import Modal */}
      <Modal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        title="Import Bank Statement"
        subtitle={`Step ${importStep} of 3 — Upload, map columns, verify & import into ledger`}
        maxWidthClass="max-w-[820px]"
      >
        <div className="space-y-5">
          <div className="grid grid-cols-3 gap-2 text-center text-[12px] font-medium">
            {['1. Upload Statement File', '2. Map Statement Columns', '3. Verify & Import'].map((label, i) => (
              <div
                key={label}
                className={`rounded-[8px] border py-2 ${
                  importStep === i + 1
                    ? 'border-[#004cb6] bg-[#eff6ff] text-[#004cb6]'
                    : importStep > i + 1
                    ? 'border-[#bbf7d0] bg-[#f0fdf4] text-[#15803d]'
                    : 'border-[#e2e8f0] text-[#64748b]'
                }`}
              >
                {label}
              </div>
            ))}
          </div>

          {importStep === 1 && (
            <div className="space-y-4">
              <div className="space-y-1">
                <label htmlFor="imp-acc" className="block text-[12px] font-medium">Target Bank Account</label>
                <select id="imp-acc" value={importAccountId} onChange={(e) => setImportAccountId(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] bg-white px-3 py-2 text-[13px]">
                  {state.accounts.filter((a) => a.type === 'Bank').map((a) => (
                    <option key={a.id} value={a.id}>{a.displayName}</option>
                  ))}
                </select>
              </div>
              <label className="flex cursor-pointer flex-col items-center justify-center rounded-[10px] border-2 border-dashed border-[#cbd5e1] bg-[#f8fafc] p-8 text-center hover:border-[#004cb6]">
                <FileUp className="h-8 w-8 text-[#004cb6]" />
                <p className="mt-2 text-[14px] font-medium text-[#0f172a]">
                  {importFileName ? `Selected: ${importFileName}` : 'Click to upload CSV bank statement'}
                </p>
                <p className="mt-1 text-[12px] text-[#64748b]">Real CSV files are parsed directly (Date, Narration, Type/Debit/Credit, UTR)</p>
                <input
                  type="file"
                  accept=".csv,.txt"
                  className="hidden"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    setImportFileName(f.name);
                    try {
                      const text = await f.text();
                      const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
                      if (lines.length >= 2) {
                        const parsed = lines.slice(1).map((line, idx) => {
                          const cols = line.split(',').map((c) => c.replace(/^"|"$/g, '').trim());
                          const rawDate = cols[0] || todayISO();
                          const dateIso = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : todayISO();
                          const narration = cols[1] || `Statement row ${idx + 1}`;
                          const rawType = (cols[2] || '').toLowerCase();
                          const amt = Math.abs(Number((cols[3] || '0').replace(/[^0-9.-]/g, ''))) || 0;
                          const utrVal = cols[4] || generateUTR('CSV');
                          const isCredit = rawType.includes('cr') || rawType.includes('inc') || rawType.includes('dep');
                          const matchedFolder = state.folders.find((fl) =>
                            narration.toLowerCase().includes(fl.name.toLowerCase().split(' ')[0])
                          );
                          return {
                            id: `imp-csv-${idx}`,
                            date: dateIso,
                            narration,
                            party: matchedFolder?.name || '',
                            folderId: matchedFolder?.id || '',
                            type: (isCredit ? 'Income' : 'Expense') as 'Income' | 'Expense',
                            amount: amt,
                            utr: utrVal,
                            incomplete: !matchedFolder,
                            include: amt > 0,
                          };
                        }).filter((r) => r.amount > 0);
                        if (parsed.length > 0) {
                          setImportRows(parsed);
                          pushToast(`Parsed ${parsed.length} rows from ${f.name}`, 'info');
                        }
                      }
                    } catch {
                      pushToast('Could not read CSV file; using pre-loaded rows', 'warning');
                    }
                  }}
                />
              </label>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setImportOpen(false)} className="rounded-[8px] border border-[#e2e8f0] px-4 py-2 text-[13px]">Cancel</button>
                <button type="button" onClick={() => setImportStep(2)} className="rounded-[8px] bg-[#004cb6] px-5 py-2 text-[13px] font-medium text-white">Continue to Mapping →</button>
              </div>
            </div>
          )}

          {importStep === 2 && (
            <div className="space-y-4">
              <div className="grid gap-3 rounded-[8px] border border-[#e2e8f0] bg-[#f8fafc] p-4 text-[13px] sm:grid-cols-2">
                <div>
                  <span className="text-[#64748b]">Transaction Date (Required):</span>
                  <p className="font-semibold">Column A → Date (DD/MM/YYYY)</p>
                </div>
                <div>
                  <span className="text-[#64748b]">Description / Narration (Required):</span>
                  <p className="font-semibold">Column B → Bank Narration</p>
                </div>
                <div>
                  <span className="text-[#64748b]">Reference / UTR No.:</span>
                  <p className="font-semibold">Column C → Chq./Ref.No.</p>
                </div>
                <div>
                  <span className="text-[#64748b]">Debit / Credit Amounts (₹):</span>
                  <p className="font-semibold">Columns D & E → Withdrawal / Deposit</p>
                </div>
              </div>
              <div className="flex justify-between">
                <button type="button" onClick={() => setImportStep(1)} className="rounded-[8px] border border-[#e2e8f0] px-4 py-2 text-[13px]">Back</button>
                <button type="button" onClick={() => setImportStep(3)} className="rounded-[8px] bg-[#004cb6] px-5 py-2 text-[13px] font-medium text-white">Review & Match Rows →</button>
              </div>
            </div>
          )}

          {importStep === 3 && (
            <div className="space-y-4">
              <div className="grid grid-cols-4 gap-3 text-center text-[12px]">
                <div className="rounded-[8px] bg-[#f8fafc] p-2.5"><p className="text-[#64748b]">Detected Rows</p><p className="text-[16px] font-semibold">{importRows.length}</p></div>
                <div className="rounded-[8px] bg-[#f0fdf4] p-2.5"><p className="text-[#166534]">Auto-Matched</p><p className="text-[16px] font-semibold text-[#16a34a]">{importRows.filter((r) => !r.incomplete).length}</p></div>
                <div className="rounded-[8px] bg-[#fffbeb] p-2.5"><p className="text-[#92400e]">Needs Category</p><p className="text-[16px] font-semibold text-[#b45309]">{importRows.filter((r) => r.incomplete).length}</p></div>
                <div className="rounded-[8px] bg-[#f8fafc] p-2.5"><p className="text-[#64748b]">Duplicates Skipped</p><p className="text-[16px] font-semibold">0</p></div>
              </div>

              <div className="table-wrapper rounded-[8px] border border-[#e2e8f0]">
                <table className="w-full border-collapse text-left text-[12px]">
                  <thead className="bg-[#f8fafc] text-[11px] font-semibold uppercase text-[#64748b]">
                    <tr>
                      <th scope="col" className="px-3 py-2">Date</th>
                      <th scope="col" className="px-3 py-2">Narration</th>
                      <th scope="col" className="px-3 py-2">Party / Folder</th>
                      <th scope="col" className="px-3 py-2">Type</th>
                      <th scope="col" className="px-3 py-2 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#e2e8f0]">
                    {importRows.map((r, i) => (
                      <tr key={r.id}>
                        <td className="px-3 py-2">{formatDisplayDate(r.date)}</td>
                        <td className="px-3 py-2 text-[#475569]">{r.narration}</td>
                        <td className="px-3 py-2">
                          <input
                            aria-label={`Import row ${i + 1} party`}
                            value={r.party}
                            placeholder="Leave empty for Incomplete tab"
                            onChange={(e) =>
                              setImportRows((prev) =>
                                prev.map((row, idx) =>
                                  idx === i ? { ...row, party: e.target.value, incomplete: !e.target.value.trim() } : row
                                )
                              )
                            }
                            className="w-[160px] rounded border border-[#e2e8f0] bg-white px-2 py-1 text-[12px]"
                          />
                        </td>
                        <td className="px-3 py-2">
                          <Badge label={r.type} tone={toneForTxnType(r.type)} />
                        </td>
                        <td className="px-3 py-2 text-right font-semibold">{formatINR(r.amount)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex justify-between">
                <button type="button" onClick={() => setImportStep(2)} className="rounded-[8px] border border-[#e2e8f0] px-4 py-2 text-[13px]">Back</button>
                <button
                  type="button"
                  onClick={() => {
                    importStatementRows(defaultCompany, importAccountId, importRows);
                    setImportOpen(false);
                  }}
                  className="rounded-[8px] bg-[#004cb6] px-5 py-2 text-[13px] font-medium text-white hover:bg-[#0b63e5]"
                >
                  Import {importRows.length} Transactions
                </button>
              </div>
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
};
