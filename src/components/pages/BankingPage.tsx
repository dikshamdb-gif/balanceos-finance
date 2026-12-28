import React, { useMemo, useState } from 'react';
import { ArrowLeft, ArrowLeftRight, Plus, Search } from 'lucide-react';
import { useFinance } from '../../context/FinanceContext';
import type { AccountType } from '../../types/finance';
import { formatDisplayDate, formatINR, generateUTR, todayISO } from '../../utils/format';
import { Badge, toneForTxnType } from '../ui/Badge';
import { Modal } from '../ui/Modal';

export const BankingPage: React.FC = () => {
  const { state, addBankAccount, addTransfer, setSelectedTxnId, setActivePage } = useFinance();

  const [search, setSearch] = useState('');
  const [companyFilter, setCompanyFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState<'all' | AccountType>('all');
  const [selectedAccountId, setSelectedAccountId] = useState<string | null>(null);

  // Modals
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [addType, setAddType] = useState<AccountType>('Bank');
  const [transferOpen, setTransferOpen] = useState(false);

  // Add Account fields
  const [accCompanyId, setAccCompanyId] = useState(state.companies[0]?.id || 'comp-1');
  const [accDisplayName, setAccDisplayName] = useState('Kotak Mahindra Current A/C');
  const [bankName, setBankName] = useState('Kotak Mahindra Bank');
  const [subType, setSubType] = useState('Current Account');
  const [accNumber, setAccNumber] = useState('941200887742');
  const [ifsc, setIfsc] = useState('KKBK0000421');
  const [holderName, setHolderName] = useState('MadBrains Technologies LLP');
  const [upiId, setUpiId] = useState('madbrains@kotak');
  const [custodian, setCustodian] = useState('Priya Nair');
  const [replenishFromId, setReplenishFromId] = useState('');
  const [branchLoc, setBranchLoc] = useState('Bengaluru HQ');
  const [cardIssuer, setCardIssuer] = useState('HDFC Corporate Visa');
  const [last4, setLast4] = useState('8821');
  const [creditLimit, setCreditLimit] = useState('500000');
  const [statementDueDay, setStatementDueDay] = useState('15th of every month');
  const [cardHolderName, setCardHolderName] = useState('Arjun Mehta');
  const [openingBalance, setOpeningBalance] = useState('250000');
  const [asOfDate, setAsOfDate] = useState(() => todayISO());

  // Transfer Funds modal
  const [trFrom, setTrFrom] = useState(state.accounts[0]?.id || 'acc-hdfc');
  const [trTo, setTrTo] = useState(state.accounts[4]?.id || 'acc-cash-blr');
  const [trAmount, setTrAmount] = useState('');
  const [trDate, setTrDate] = useState(() => todayISO());
  const [trUtr, setTrUtr] = useState(() => generateUTR('TRF'));
  const [trDesc, setTrDesc] = useState('');

  const activeCompanyFilter = companyFilter !== 'all' ? companyFilter : state.selectedCompanyId;

  const filteredAccounts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.accounts.filter((a) => {
      if (activeCompanyFilter !== 'all' && a.companyId !== activeCompanyFilter) return false;
      if (typeFilter !== 'all' && a.type !== typeFilter) return false;
      if (q) {
        const hit =
          a.displayName.toLowerCase().includes(q) ||
          (a.ifsc || '').toLowerCase().includes(q) ||
          (a.custodian || '').toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [state.accounts, activeCompanyFilter, typeFilter, search]);

  const bankAccounts = filteredAccounts.filter((a) => a.type === 'Bank');
  const cashAccounts = filteredAccounts.filter((a) => a.type === 'Cash');
  const totalBank = bankAccounts.reduce((s, a) => s + a.balance, 0);
  const totalCash = cashAccounts.reduce((s, a) => s + a.balance, 0);

  const selectedAccount = state.accounts.find((a) => a.id === selectedAccountId);

  if (selectedAccount) {
    const accountTxns = state.transactions.filter(
      (t) => t.accountId === selectedAccount.id || t.toAccountId === selectedAccount.id
    );
    const totalCredit = accountTxns
      .filter((t) => t.type === 'Income' || t.toAccountId === selectedAccount.id)
      .reduce((s, t) => s + t.amount, 0);
    const totalDebit = accountTxns
      .filter((t) => t.type === 'Expense' || t.type === 'Partner Withdraw' || (t.type === 'Transfer' && t.accountId === selectedAccount.id))
      .reduce((s, t) => s + t.amount, 0);

    return (
      <div className="space-y-6">
        <button
          type="button"
          onClick={() => setSelectedAccountId(null)}
          className="inline-flex items-center gap-1.5 rounded-[8px] border border-[#e2e8f0] bg-white px-3.5 py-2 text-[13px] font-medium hover:bg-[#f8fafc]"
        >
          <ArrowLeft className="h-4 w-4" /> Back to Banking
        </button>

        <div className="grid gap-4 sm:grid-cols-3">
          <div className="rounded-[12px] border border-[#e2e8f0] bg-white p-5 shadow-xs">
            <p className="text-[12px] text-[#64748b]">{selectedAccount.displayName} • Available Balance</p>
            <p className="mt-1 text-[24px] font-bold text-[#0f172a]">{formatINR(selectedAccount.balance)}</p>
          </div>
          <div className="rounded-[12px] border border-[#e2e8f0] bg-white p-5 shadow-xs">
            <p className="text-[12px] text-[#64748b]">Total Credits</p>
            <p className="mt-1 text-[24px] font-bold text-[#16a34a]">+ {formatINR(totalCredit)}</p>
          </div>
          <div className="rounded-[12px] border border-[#e2e8f0] bg-white p-5 shadow-xs">
            <p className="text-[12px] text-[#64748b]">Total Debits</p>
            <p className="mt-1 text-[24px] font-bold text-[#dc2626]">- {formatINR(totalDebit)}</p>
          </div>
        </div>

        <div className="rounded-[12px] border border-[#e2e8f0] bg-white shadow-xs">
          <div className="border-b border-[#e2e8f0] px-5 py-4">
            <h2 className="text-[16px] font-semibold">Account Statement Ledger</h2>
          </div>
          <div className="table-wrapper">
            <table className="w-full border-collapse text-left text-[13px]">
              <thead className="bg-[#f8fafc] text-[11px] font-semibold uppercase text-[#64748b]">
                <tr>
                  <th scope="col" className="px-5 py-3">Date & UTR</th>
                  <th scope="col" className="px-5 py-3">Party / Vendor</th>
                  <th scope="col" className="px-5 py-3">Description</th>
                  <th scope="col" className="px-5 py-3">Type</th>
                  <th scope="col" className="px-5 py-3 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e2e8f0]">
                {accountTxns.map((t) => (
                  <tr
                    key={t.id}
                    onClick={() => {
                      setSelectedTxnId(t.id);
                      setActivePage('transactions');
                    }}
                    className="cursor-pointer hover:bg-[#f8fafc]"
                  >
                    <td className="px-5 py-3">
                      <p className="font-medium text-[#0f172a]">{formatDisplayDate(t.date)}</p>
                      <p className="font-mono text-[11px] text-[#64748b]">{t.utr || t.txnCode}</p>
                    </td>
                    <td className="px-5 py-3 font-medium text-[#0f172a]">{t.party || 'Uncategorized'}</td>
                    <td className="px-5 py-3 text-[#475569]">{t.remarks}</td>
                    <td className="px-5 py-3">
                      <Badge label={t.type} tone={toneForTxnType(t.type)} />
                    </td>
                    <td className="px-5 py-3 text-right font-semibold">{formatINR(t.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex h-[36px] w-[260px] items-center gap-2 rounded-[8px] border border-[#e2e8f0] bg-white px-3">
            <Search className="h-4 w-4 text-[#64748b]" />
            <input
              id="bank-search"
              aria-label="Search accounts"
              type="search"
              placeholder="Search for anything"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full bg-transparent text-[13px] focus:outline-none"
            />
          </div>
          <select
            id="bank-comp-filter"
            aria-label="Filter accounts by company"
            value={companyFilter}
            onChange={(e) => setCompanyFilter(e.target.value)}
            className="h-[36px] rounded-[8px] border border-[#e2e8f0] bg-white px-3 text-[13px]"
          >
            <option value="all">All Company</option>
            {state.companies.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <select
            id="bank-type-filter"
            aria-label="Filter accounts by type"
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as 'all' | AccountType)}
            className="h-[36px] rounded-[8px] border border-[#e2e8f0] bg-white px-3 text-[13px]"
          >
            <option value="all">All Type</option>
            <option value="Bank">Bank</option>
            <option value="Cash">Cash</option>
            <option value="Corporate Card">Corporate Card</option>
          </select>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setTransferOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-[8px] border border-[#e2e8f0] bg-white px-4 py-2 text-[13px] font-medium text-[#0f172a] hover:bg-[#f8fafc]"
          >
            <ArrowLeftRight className="h-4 w-4" /> Transfer
          </button>
          <button
            type="button"
            onClick={() => setAddModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-[8px] bg-[#004cb6] px-4 py-2 text-[13px] font-medium text-white hover:bg-[#0b63e5]"
          >
            <Plus className="h-4 w-4" /> Add New
          </button>
        </div>
      </div>

      {/* 2 Summary Cards matching Figma 1:10655 */}
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-[12px] border border-[#e2e8f0] bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between text-[13px] text-[#475569]">
            <span>Total Available Amount</span>
            <span>{bankAccounts.length} Bank accounts</span>
          </div>
          <p className="mt-2 text-[26px] font-bold tracking-tight text-[#0f172a]">{formatINR(totalBank)}</p>
        </div>
        <div className="rounded-[12px] border border-[#e2e8f0] bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between text-[13px] text-[#475569]">
            <span>Total Available Amount</span>
            <span>{cashAccounts.length} Cash accounts</span>
          </div>
          <p className="mt-2 text-[26px] font-bold tracking-tight text-[#0f172a]">{formatINR(totalCash)}</p>
        </div>
      </div>

      {/* Accounts Table */}
      <div className="table-wrapper rounded-[12px] border border-[#e2e8f0] bg-white shadow-xs">
        <table className="w-full border-collapse text-left text-[13px]">
          <thead className="bg-[#f8fafc] text-[11px] font-semibold uppercase tracking-wide text-[#64748b]">
            <tr>
              <th scope="col" className="px-5 py-3">Account Name & Number</th>
              <th scope="col" className="px-5 py-3">Company</th>
              <th scope="col" className="px-5 py-3">Type</th>
              <th scope="col" className="px-5 py-3 text-right">Available Balance</th>
              <th scope="col" className="px-5 py-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#e2e8f0]">
            {filteredAccounts.map((acc) => {
              const comp = state.companies.find((c) => c.id === acc.companyId);
              return (
                <tr
                  key={acc.id}
                  onClick={() => setSelectedAccountId(acc.id)}
                  className="cursor-pointer hover:bg-[#f8fafc]"
                >
                  <td className="px-5 py-4">
                    <p className="font-semibold text-[#0f172a]">{acc.displayName}</p>
                    {acc.type === 'Bank' && (
                      <p className="mt-0.5 font-mono text-[12px] text-[#64748b]">
                        •••• {acc.accountNumber?.slice(-4) || '0000'} • IFSC {acc.ifsc}
                      </p>
                    )}
                    {acc.type === 'Cash' && (
                      <p className="mt-0.5 text-[12px] text-[#64748b]">Custodian: {acc.custodian}</p>
                    )}
                    {acc.type === 'Corporate Card' && (
                      <p className="mt-0.5 font-mono text-[12px] text-[#64748b]">
                        {acc.cardIssuer} •••• {acc.last4}
                      </p>
                    )}
                  </td>
                  <td className="px-5 py-4 text-[#475569]">{comp?.name || '—'}</td>
                  <td className="px-5 py-4">
                    <Badge
                      label={acc.type}
                      tone={acc.type === 'Bank' ? 'blue' : acc.type === 'Cash' ? 'green' : 'purple'}
                    />
                  </td>
                  <td className="px-5 py-4 text-right">
                    {acc.type === 'Corporate Card' ? (
                      <div>
                        <p className="font-semibold text-[#dc2626]">{formatINR(acc.balance)} used</p>
                        <p className="text-[11px] text-[#64748b]">
                          of {formatINR(acc.creditLimit || 500000)} limit
                        </p>
                      </div>
                    ) : (
                      <span className="font-semibold text-[#0f172a]">{formatINR(acc.balance)}</span>
                    )}
                  </td>
                  <td className="px-5 py-4 text-right" onClick={(e) => e.stopPropagation()}>
                    <div className="inline-flex items-center gap-3">
                      {acc.type === 'Corporate Card' && acc.balance > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            const srcBank = state.accounts.find((b) => b.type === 'Bank' && b.companyId === acc.companyId) || state.accounts.find((b) => b.type === 'Bank');
                            if (srcBank) setTrFrom(srcBank.id);
                            setTrTo(acc.id);
                            setTrAmount(String(acc.balance));
                            setTrUtr(generateUTR('CARD'));
                            setTrDesc(`Bill settlement — ${acc.displayName}`);
                            setTransferOpen(true);
                          }}
                          className="rounded-[6px] border border-[#bfdbfe] bg-[#eff6ff] px-2.5 py-1 text-[11px] font-medium text-[#004cb6] hover:bg-[#dbeafe]"
                        >
                          Pay Bill
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setSelectedAccountId(acc.id)}
                        className="text-[12px] font-medium text-[#004cb6] hover:underline"
                      >
                        View Ledger →
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Add New Account Modal (Bank / Cash / Corporate Card) */}
      <Modal
        open={addModalOpen}
        onClose={() => setAddModalOpen(false)}
        title="Add New Account"
        subtitle="Connect a Bank account, Cash box, or Corporate Card."
      >
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            addBankAccount(
              {
                companyId: accCompanyId,
                displayName: accDisplayName,
                type: addType,
                bankName: addType === 'Bank' ? bankName : undefined,
                subType: addType === 'Bank' ? subType : undefined,
                accountNumber: addType === 'Bank' ? accNumber : undefined,
                ifsc: addType === 'Bank' ? ifsc : undefined,
                holderName: addType === 'Bank' ? holderName : addType === 'Corporate Card' ? cardHolderName : undefined,
                upiId: addType === 'Bank' ? upiId : undefined,
                custodian: addType === 'Cash' ? custodian : undefined,
                branchLocation: branchLoc,
                cardIssuer: addType === 'Corporate Card' ? cardIssuer : undefined,
                last4: addType === 'Corporate Card' ? last4 : undefined,
                creditLimit: addType === 'Corporate Card' ? Number(creditLimit) : undefined,
                statementDueDay: addType === 'Corporate Card' ? statementDueDay : undefined,
                balance: Number(openingBalance) || 0,
                asOfDate,
              },
              addType === 'Cash' ? replenishFromId || undefined : undefined
            );
            setAddModalOpen(false);
          }}
        >
          <div className="grid grid-cols-3 gap-2">
            {(['Bank', 'Cash', 'Corporate Card'] as AccountType[]).map((tp) => (
              <button
                key={tp}
                type="button"
                onClick={() => setAddType(tp)}
                className={`rounded-[8px] border py-2 text-[13px] font-medium ${
                  addType === tp ? 'border-[#004cb6] bg-[#eff6ff] text-[#004cb6]' : 'border-[#e2e8f0] text-[#475569]'
                }`}
              >
                {tp}
              </button>
            ))}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1">
              <label htmlFor="ba-comp" className="block text-[12px] font-medium">Company / Entity *</label>
              <select id="ba-comp" value={accCompanyId} onChange={(e) => setAccCompanyId(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] bg-white px-3 py-2 text-[13px]">
                {state.companies.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label htmlFor="ba-name" className="block text-[12px] font-medium">Account Display Name *</label>
              <input id="ba-name" required value={accDisplayName} onChange={(e) => setAccDisplayName(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] bg-white px-3 py-2 text-[13px]" />
            </div>
          </div>

          {addType === 'Bank' && (
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1">
                <label htmlFor="ba-bname" className="block text-[12px] font-medium">Bank Name *</label>
                <input id="ba-bname" required value={bankName} onChange={(e) => setBankName(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] bg-white px-3 py-2 text-[13px]" />
              </div>
              <div className="space-y-1">
                <label htmlFor="ba-sub" className="block text-[12px] font-medium">Account Sub-Type</label>
                <select id="ba-sub" value={subType} onChange={(e) => setSubType(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] bg-white px-3 py-2 text-[13px]">
                  <option>Current Account</option>
                  <option>Overdraft Account</option>
                  <option>Business Savings</option>
                </select>
              </div>
              <div className="space-y-1">
                <label htmlFor="ba-num" className="block text-[12px] font-medium">Account Number *</label>
                <input id="ba-num" required value={accNumber} onChange={(e) => setAccNumber(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] bg-white px-3 py-2 font-mono text-[13px]" />
              </div>
              <div className="space-y-1">
                <label htmlFor="ba-ifsc" className="block text-[12px] font-medium">IFSC Code *</label>
                <input id="ba-ifsc" required value={ifsc} onChange={(e) => setIfsc(e.target.value.toUpperCase())} className="w-full rounded-[8px] border border-[#e2e8f0] bg-white px-3 py-2 font-mono text-[13px]" />
              </div>
              <div className="space-y-1">
                <label htmlFor="ba-holder" className="block text-[12px] font-medium">Account Holder Name</label>
                <input id="ba-holder" value={holderName} onChange={(e) => setHolderName(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] bg-white px-3 py-2 text-[13px]" />
              </div>
              <div className="space-y-1">
                <label htmlFor="ba-upi" className="block text-[12px] font-medium">Linked UPI ID (Optional)</label>
                <input id="ba-upi" value={upiId} onChange={(e) => setUpiId(e.target.value)} placeholder="e.g., madbrains@kotak" className="w-full rounded-[8px] border border-[#e2e8f0] bg-white px-3 py-2 text-[13px]" />
              </div>
            </div>
          )}

          {addType === 'Cash' && (
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1">
                <label htmlFor="ba-cust" className="block text-[12px] font-medium">Custodian / Handler Name *</label>
                <input id="ba-cust" required value={custodian} onChange={(e) => setCustodian(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] bg-white px-3 py-2 text-[13px]" />
              </div>
              <div className="space-y-1">
                <label htmlFor="ba-branch" className="block text-[12px] font-medium">Branch Location</label>
                <input id="ba-branch" value={branchLoc} onChange={(e) => setBranchLoc(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] bg-white px-3 py-2 text-[13px]" />
              </div>
              <div className="space-y-1 sm:col-span-2">
                <label htmlFor="ba-repl" className="block text-[12px] font-medium">Replenish From (Optional)</label>
                <select id="ba-repl" value={replenishFromId} onChange={(e) => setReplenishFromId(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] bg-white px-3 py-2 text-[13px]">
                  <option value="">Opening cash balance (no bank deduction)</option>
                  {state.accounts.filter((a) => a.type === 'Bank').map((a) => (
                    <option key={a.id} value={a.id}>{a.displayName} ({formatINR(a.balance)})</option>
                  ))}
                </select>
              </div>
            </div>
          )}

          {addType === 'Corporate Card' && (
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1">
                <label htmlFor="ba-issuer" className="block text-[12px] font-medium">Card Issuer / Network *</label>
                <input id="ba-issuer" required value={cardIssuer} onChange={(e) => setCardIssuer(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] bg-white px-3 py-2 text-[13px]" />
              </div>
              <div className="space-y-1">
                <label htmlFor="ba-last4" className="block text-[12px] font-medium">Last 4 Digits *</label>
                <input id="ba-last4" required maxLength={4} value={last4} onChange={(e) => setLast4(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] bg-white px-3 py-2 font-mono text-[13px]" />
              </div>
              <div className="space-y-1">
                <label htmlFor="ba-limit" className="block text-[12px] font-medium">Monthly Credit Limit (₹)</label>
                <input id="ba-limit" type="number" value={creditLimit} onChange={(e) => setCreditLimit(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] bg-white px-3 py-2 text-[13px]" />
              </div>
              <div className="space-y-1">
                <label htmlFor="ba-due" className="block text-[12px] font-medium">Statement Due Day</label>
                <input id="ba-due" value={statementDueDay} onChange={(e) => setStatementDueDay(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] bg-white px-3 py-2 text-[13px]" />
              </div>
              <div className="space-y-1 sm:col-span-2">
                <label htmlFor="ba-cholder" className="block text-[12px] font-medium">Cardholder Name</label>
                <input id="ba-cholder" value={cardHolderName} onChange={(e) => setCardHolderName(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] bg-white px-3 py-2 text-[13px]" />
              </div>
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1">
              <label htmlFor="ba-obal" className="block text-[12px] font-medium">Opening Balance (₹) *</label>
              <input id="ba-obal" type="number" min={0} required value={openingBalance} onChange={(e) => setOpeningBalance(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] bg-white px-3 py-2 text-[13px]" />
            </div>
            <div className="space-y-1">
              <label htmlFor="ba-asof" className="block text-[12px] font-medium">As-of Date</label>
              <input id="ba-asof" type="date" value={asOfDate} onChange={(e) => setAsOfDate(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] bg-white px-3 py-2 text-[13px]" />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setAddModalOpen(false)} className="rounded-[8px] border border-[#e2e8f0] px-4 py-2 text-[13px]">Cancel</button>
            <button type="submit" className="rounded-[8px] bg-[#004cb6] px-5 py-2 text-[13px] font-medium text-white">Save Account</button>
          </div>
        </form>
      </Modal>

      {/* Transfer Funds Modal (1:10246) */}
      <Modal
        open={transferOpen}
        onClose={() => setTransferOpen(false)}
        title="Transfer Funds"
        subtitle="Move funds between bank or cash accounts"
      >
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (trFrom === trTo) return;
            addTransfer({
              companyId: state.companies[0]?.id || 'comp-1',
              fromAccountId: trFrom,
              toAccountId: trTo,
              date: trDate,
              amount: Number(trAmount) || 0,
              transferMode: state.accounts.find((a) => a.id === trTo)?.type === 'Corporate Card' ? 'Card Bill Payment' : 'NEFT / Internal',
              utr: trUtr,
              remarks: trDesc,
            });
            setTransferOpen(false);
          }}
        >
          <div className="space-y-1">
            <label htmlFor="trm-from" className="block text-[12px] font-medium">Source Account</label>
            <select id="trm-from" value={trFrom} onChange={(e) => setTrFrom(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] bg-white px-3 py-2 text-[13px]">
              {state.accounts.filter((a) => a.type !== 'Corporate Card').map((a) => (
                <option key={a.id} value={a.id}>{a.displayName} ({formatINR(a.balance)})</option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <label htmlFor="trm-to" className="block text-[12px] font-medium">Destination Account / Card Repayment</label>
            <select id="trm-to" value={trTo} onChange={(e) => setTrTo(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] bg-white px-3 py-2 text-[13px]">
              {state.accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.displayName} ({a.type === 'Corporate Card' ? `Used ${formatINR(a.balance)}` : formatINR(a.balance)})
                </option>
              ))}
            </select>
          </div>
          {(() => {
            const src = state.accounts.find((a) => a.id === trFrom);
            const dst = state.accounts.find((a) => a.id === trTo);
            const amt = Number(trAmount) || 0;
            if (!src || !dst) return null;
            const afterDst = dst.type === 'Corporate Card' ? Math.max(0, dst.balance - amt) : dst.balance + amt;
            return (
              <div className="rounded-[8px] border border-[#bfdbfe] bg-[#eff6ff] p-3 text-[12px] text-[#1e40af]">
                <div>{src.displayName}: {formatINR(src.balance)} → <strong>{formatINR(Math.max(0, src.balance - amt))}</strong></div>
                <div>{dst.displayName}: {formatINR(dst.balance)} → <strong>{formatINR(afterDst)}</strong></div>
              </div>
            );
          })()}
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1">
              <label htmlFor="trm-amt" className="block text-[12px] font-medium">Amount (₹)</label>
              <input id="trm-amt" type="number" min={1} required value={trAmount} onChange={(e) => setTrAmount(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] bg-white px-3 py-2 text-[13px]" />
            </div>
            <div className="space-y-1">
              <label htmlFor="trm-date" className="block text-[12px] font-medium">Transfer Date</label>
              <input id="trm-date" type="date" required value={trDate} onChange={(e) => setTrDate(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] bg-white px-3 py-2 text-[13px]" />
            </div>
          </div>
          <div className="space-y-1">
            <label htmlFor="trm-utr" className="block text-[12px] font-medium">UTR / REF</label>
            <input id="trm-utr" required value={trUtr} onChange={(e) => setTrUtr(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] bg-white px-3 py-2 text-[13px]" />
          </div>
          <div className="space-y-1">
            <label htmlFor="trm-desc" className="block text-[12px] font-medium">Description</label>
            <input id="trm-desc" value={trDesc} onChange={(e) => setTrDesc(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] bg-white px-3 py-2 text-[13px]" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setTransferOpen(false)} className="rounded-[8px] border border-[#e2e8f0] px-4 py-2 text-[13px]">Cancel</button>
            <button type="submit" className="rounded-[8px] bg-[#004cb6] px-5 py-2 text-[13px] font-medium text-white">Transfer Funds</button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
