import React, { useMemo, useState } from 'react';
import { ArrowLeft, Plus, Search } from 'lucide-react';
import { useFinance } from '../../context/FinanceContext';
import type { BorrowLendFacility, BorrowLendNature } from '../../types/finance';
import { formatDisplayDate, formatINR, generateUTR, todayISO } from '../../utils/format';
import { Badge, toneForStatus } from '../ui/Badge';
import { Modal } from '../ui/Modal';

export const BorrowLendPage: React.FC = () => {
  const { state, createFacility, recordFacilityEvent } = useFinance();

  const [search, setSearch] = useState('');
  const [natureFilter, setNatureFilter] = useState<'all' | BorrowLendNature>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'Active' | 'Settled'>('all');
  const [selectedFacilityId, setSelectedFacilityId] = useState<string | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [createNature, setCreateNature] = useState<BorrowLendNature>('Borrowing');
  const [recordFacility, setRecordFacility] = useState<BorrowLendFacility | null>(null);

  // Create form
  const [partyName, setPartyName] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [companyId, setCompanyId] = useState(state.companies[0]?.id || 'comp-1');
  const [toCompanyId, setToCompanyId] = useState(state.companies[2]?.id || 'comp-3');
  const [accountId, setAccountId] = useState(state.accounts[0]?.id || 'acc-hdfc');
  const [toAccountId, setToAccountId] = useState(state.accounts[2]?.id || 'acc-icici');
  const [principal, setPrincipal] = useState('');
  const [rate, setRate] = useState('9.0');
  const [tenure, setTenure] = useState('6');
  const [disbDate, setDisbDate] = useState(() => todayISO());
  const [utr, setUtr] = useState(() => generateUTR('BL'));
  const [purpose, setPurpose] = useState('');

  // Record Event form
  const [evAmount, setEvAmount] = useState('');
  const [evInterest, setEvInterest] = useState('0');
  const [evAccountId, setEvAccountId] = useState(state.accounts[0]?.id || 'acc-hdfc');
  const [evDate, setEvDate] = useState(() => todayISO());
  const [evUtr, setEvUtr] = useState(() => generateUTR('SETTLE'));
  const [evRemarks, setEvRemarks] = useState('');

  const compFiltered = useMemo(
    () => state.facilities.filter((f) => state.selectedCompanyId === 'all' || f.companyId === state.selectedCompanyId),
    [state.facilities, state.selectedCompanyId]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return compFiltered.filter((f) => {
      if (natureFilter !== 'all' && f.nature !== natureFilter) return false;
      if (statusFilter !== 'all' && f.status !== statusFilter) return false;
      if (q && !f.code.toLowerCase().includes(q) && !f.partyName.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [compFiltered, natureFilter, statusFilter, search]);

  const kpis = useMemo(() => {
    const sum = (n: BorrowLendNature) =>
      compFiltered
        .filter((f) => f.nature === n)
        .reduce((s, f) => s + Math.max(0, f.principalAmount - f.settledAmount), 0);
    return {
      borrowed: sum('Borrowing'),
      lent: sum('Lending'),
      interCo: sum('Inter-Company'),
    };
  }, [compFiltered]);

  const selectedFacility = state.facilities.find((f) => f.id === selectedFacilityId);

  if (selectedFacility) {
    const outstanding = Math.max(0, selectedFacility.principalAmount - selectedFacility.settledAmount);
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setSelectedFacilityId(null)}
            className="inline-flex items-center gap-1.5 rounded-[8px] border border-[#e2e8f0] bg-white px-3.5 py-2 text-[13px] font-medium hover:bg-[#f8fafc]"
          >
            <ArrowLeft className="h-4 w-4" /> Back to Borrow & Lend
          </button>
          {selectedFacility.status === 'Active' && (
            <button
              type="button"
              onClick={() => {
                setRecordFacility(selectedFacility);
                setEvAmount(String(Math.min(outstanding, selectedFacility.installmentAmount || outstanding)));
              }}
              className="rounded-[8px] bg-[#004cb6] px-4 py-2 text-[13px] font-medium text-white hover:bg-[#0b63e5]"
            >
              Record {selectedFacility.nature === 'Borrowing' ? 'Repayment' : selectedFacility.nature === 'Lending' ? 'Receipt' : 'Settlement'}
            </button>
          )}
        </div>

        <div className="grid gap-4 sm:grid-cols-4">
          <div className="rounded-[12px] border border-[#e2e8f0] bg-white p-5">
            <p className="text-[12px] text-[#64748b]">{selectedFacility.code} • {selectedFacility.nature}</p>
            <p className="mt-1 text-[18px] font-semibold text-[#0f172a]">{selectedFacility.partyName}</p>
          </div>
          <div className="rounded-[12px] border border-[#e2e8f0] bg-white p-5">
            <p className="text-[12px] text-[#64748b]">Principal Amount</p>
            <p className="mt-1 text-[20px] font-bold text-[#0f172a]">{formatINR(selectedFacility.principalAmount)}</p>
          </div>
          <div className="rounded-[12px] border border-[#e2e8f0] bg-white p-5">
            <p className="text-[12px] text-[#64748b]">Repaid / Settled</p>
            <p className="mt-1 text-[20px] font-bold text-[#16a34a]">{formatINR(selectedFacility.settledAmount)}</p>
          </div>
          <div className="rounded-[12px] border border-[#e2e8f0] bg-white p-5">
            <p className="text-[12px] text-[#64748b]">Outstanding Balance</p>
            <p className="mt-1 text-[20px] font-bold text-[#dc2626]">{formatINR(outstanding)}</p>
          </div>
        </div>

        <div className="rounded-[12px] border border-[#e2e8f0] bg-white p-6">
          <h2 className="text-[16px] font-semibold">Terms & Transaction History</h2>
          <p className="mt-1 text-[13px] text-[#475569]">
            Interest Rate: {selectedFacility.interestRate}% p.a. • Tenure: {selectedFacility.tenureMonths} Months • Maturity: {formatDisplayDate(selectedFacility.maturityDate)} • Purpose: {selectedFacility.purpose}
          </p>

          <div className="table-wrapper mt-4 rounded-[8px] border border-[#e2e8f0]">
            <table className="w-full border-collapse text-left text-[13px]">
              <thead className="bg-[#f8fafc] text-[11px] font-semibold uppercase text-[#64748b]">
                <tr>
                  <th scope="col" className="px-4 py-2.5">Date</th>
                  <th scope="col" className="px-4 py-2.5">Type</th>
                  <th scope="col" className="px-4 py-2.5">UTR / Ref</th>
                  <th scope="col" className="px-4 py-2.5">Remarks</th>
                  <th scope="col" className="px-4 py-2.5 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e2e8f0]">
                {selectedFacility.events.map((ev) => (
                  <tr key={ev.id}>
                    <td className="px-4 py-3">{formatDisplayDate(ev.date)}</td>
                    <td className="px-4 py-3"><Badge label={ev.kind} tone="blue" /></td>
                    <td className="px-4 py-3 font-mono text-[12px]">{ev.utr}</td>
                    <td className="px-4 py-3 text-[#475569]">{ev.remarks}</td>
                    <td className="px-4 py-3 text-right font-semibold">{formatINR(ev.amount + ev.interestComponent)}</td>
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
              id="bl-search"
              aria-label="Search borrow and lend facilities"
              type="search"
              placeholder="Search for anything"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full bg-transparent text-[13px] focus:outline-none"
            />
          </div>
          <select id="bl-nature-filter" aria-label="Filter by facility nature" value={natureFilter} onChange={(e) => setNatureFilter(e.target.value as 'all' | BorrowLendNature)} className="h-[36px] rounded-[8px] border border-[#e2e8f0] bg-white px-3 text-[13px]">
            <option value="all">All Nature</option>
            <option value="Borrowing">Borrowing</option>
            <option value="Lending">Lending</option>
            <option value="Inter-Company">Inter-Company</option>
          </select>
          <select id="bl-status-filter" aria-label="Filter by facility status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as 'all' | 'Active' | 'Settled')} className="h-[36px] rounded-[8px] border border-[#e2e8f0] bg-white px-3 text-[13px]">
            <option value="all">All Status</option>
            <option value="Active">Active</option>
            <option value="Settled">Settled</option>
          </select>
        </div>

        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-[8px] bg-[#004cb6] px-4 py-2 text-[13px] font-medium text-white hover:bg-[#0b63e5]"
        >
          <Plus className="h-4 w-4" /> Create New
        </button>
      </div>

      {/* 3 KPIs */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-[12px] border border-[#e2e8f0] bg-white p-5 shadow-xs">
          <p className="text-[12px] text-[#475569]">Total Borrowed (Liability)</p>
          <p className="mt-1.5 text-[24px] font-bold text-[#dc2626]">{formatINR(kpis.borrowed)}</p>
        </div>
        <div className="rounded-[12px] border border-[#e2e8f0] bg-white p-5 shadow-xs">
          <p className="text-[12px] text-[#475569]">Total Lent (Receivable)</p>
          <p className="mt-1.5 text-[24px] font-bold text-[#16a34a]">{formatINR(kpis.lent)}</p>
        </div>
        <div className="rounded-[12px] border border-[#e2e8f0] bg-white p-5 shadow-xs">
          <p className="text-[12px] text-[#475569]">Internal Company Transfers</p>
          <p className="mt-1.5 text-[24px] font-bold text-[#004cb6]">{formatINR(kpis.interCo)}</p>
        </div>
      </div>

      {/* Table */}
      <div className="table-wrapper rounded-[12px] border border-[#e2e8f0] bg-white shadow-xs">
        <table className="w-full border-collapse text-left text-[13px]">
          <thead className="bg-[#f8fafc] text-[11px] font-semibold uppercase text-[#64748b]">
            <tr>
              <th scope="col" className="px-5 py-3">ID & Party</th>
              <th scope="col" className="px-5 py-3">Nature</th>
              <th scope="col" className="px-5 py-3">Status</th>
              <th scope="col" className="px-5 py-3 text-right">Principal</th>
              <th scope="col" className="px-5 py-3 text-right">Outstanding</th>
              <th scope="col" className="px-5 py-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#e2e8f0]">
            {filtered.map((f) => {
              const out = Math.max(0, f.principalAmount - f.settledAmount);
              return (
                <tr key={f.id} onClick={() => setSelectedFacilityId(f.id)} className="cursor-pointer hover:bg-[#f8fafc]">
                  <td className="px-5 py-4">
                    <span className="font-mono text-[12px] font-semibold text-[#004cb6]">{f.code}</span>
                    <p className="font-medium text-[#0f172a]">{f.partyName}</p>
                  </td>
                  <td className="px-5 py-4">
                    <Badge
                      label={f.nature}
                      tone={f.nature === 'Borrowing' ? 'indigo' : f.nature === 'Lending' ? 'amber' : 'purple'}
                    />
                  </td>
                  <td className="px-5 py-4">
                    <Badge label={f.status} tone={toneForStatus(f.status)} />
                  </td>
                  <td className="px-5 py-4 text-right font-medium">{formatINR(f.principalAmount)}</td>
                  <td className="px-5 py-4 text-right font-semibold text-[#0f172a]">{formatINR(out)}</td>
                  <td className="px-5 py-4 text-right" onClick={(e) => e.stopPropagation()}>
                    {f.status === 'Active' ? (
                      <button
                        type="button"
                        onClick={() => {
                          setRecordFacility(f);
                          setEvAmount(String(Math.min(out, f.installmentAmount || out)));
                        }}
                        className="rounded-[6px] border border-[#bfdbfe] bg-[#eff6ff] px-3 py-1 text-[12px] font-medium text-[#004cb6] hover:bg-[#dbeafe]"
                      >
                        Record
                      </button>
                    ) : (
                      <span className="text-[12px] text-[#64748b]">Settled</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Create New Facility Modal */}
      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Create Borrow / Lend / Inter-Company">
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            const p = Number(principal) || 0;
            const t = Number(tenure) || 6;
            const c1 = state.companies.find((c) => c.id === companyId)?.name || 'Source';
            const c2 = state.companies.find((c) => c.id === toCompanyId)?.name || 'Dest';
            createFacility({
              nature: createNature,
              companyId,
              toCompanyId: createNature === 'Inter-Company' ? toCompanyId : undefined,
              partyName: createNature === 'Inter-Company' ? `${c1} → ${c2}` : partyName,
              contactPhone,
              accountId,
              toAccountId: createNature === 'Inter-Company' ? toAccountId : undefined,
              principalAmount: p,
              interestRate: Number(rate) || 0,
              tenureMonths: t,
              installmentAmount: Math.round(p / Math.max(1, t)),
              disbursementDate: disbDate,
              maturityDate: '2027-06-20',
              utr,
              purpose,
            });
            setCreateOpen(false);
          }}
        >
          <div className="grid grid-cols-3 gap-2">
            {(['Borrowing', 'Lending', 'Inter-Company'] as BorrowLendNature[]).map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setCreateNature(n)}
                className={`rounded-[8px] border py-2 text-[13px] font-medium ${
                  createNature === n ? 'border-[#004cb6] bg-[#eff6ff] text-[#004cb6]' : 'border-[#e2e8f0]'
                }`}
              >
                {n}
              </button>
            ))}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            {createNature !== 'Inter-Company' ? (
              <>
                <div className="space-y-1">
                  <label htmlFor="bl-c-party" className="block text-[12px] font-medium">{createNature === 'Borrowing' ? 'Lender / Director Name *' : 'Borrower / Party Name *'}</label>
                  <input id="bl-c-party" required value={partyName} onChange={(e) => setPartyName(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] px-3 py-2 text-[13px]" />
                </div>
                <div className="space-y-1">
                  <label htmlFor="bl-c-phone" className="block text-[12px] font-medium">Contact Phone</label>
                  <input id="bl-c-phone" value={contactPhone} onChange={(e) => setContactPhone(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] px-3 py-2 text-[13px]" />
                </div>
              </>
            ) : (
              <>
                <div className="space-y-1">
                  <label htmlFor="bl-c-from-co" className="block text-[12px] font-medium">From Company (Lender)</label>
                  <select id="bl-c-from-co" value={companyId} onChange={(e) => setCompanyId(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] px-3 py-2 text-[13px]">
                    {state.companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                </div>
                <div className="space-y-1">
                  <label htmlFor="bl-c-to-co" className="block text-[12px] font-medium">To Company (Borrower)</label>
                  <select id="bl-c-to-co" value={toCompanyId} onChange={(e) => setToCompanyId(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] px-3 py-2 text-[13px]">
                    {state.companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                </div>
              </>
            )}

            <div className="space-y-1">
              <label htmlFor="bl-c-acc" className="block text-[12px] font-medium">
                {createNature === 'Borrowing' ? 'Disbursed Into Bank Account *' : 'Paid From Bank Account *'}
              </label>
              <select id="bl-c-acc" value={accountId} onChange={(e) => setAccountId(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] px-3 py-2 text-[13px]">
                {state.accounts.filter((a) => a.type === 'Bank').map((a) => <option key={a.id} value={a.id}>{a.displayName}</option>)}
              </select>
            </div>

            {createNature === 'Inter-Company' && (
              <div className="space-y-1">
                <label htmlFor="bl-c-to-acc" className="block text-[12px] font-medium">Receiving Entity Bank Account *</label>
                <select id="bl-c-to-acc" value={toAccountId} onChange={(e) => setToAccountId(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] px-3 py-2 text-[13px]">
                  {state.accounts.filter((a) => a.type === 'Bank').map((a) => <option key={a.id} value={a.id}>{a.displayName}</option>)}
                </select>
              </div>
            )}

            <div className="space-y-1">
              <label htmlFor="bl-c-prin" className="block text-[12px] font-medium">Principal Amount (₹) *</label>
              <input id="bl-c-prin" type="number" min={1} required value={principal} onChange={(e) => setPrincipal(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] px-3 py-2 text-[13px]" />
            </div>
            <div className="space-y-1">
              <label htmlFor="bl-c-rate" className="block text-[12px] font-medium">Interest Rate (% p.a.)</label>
              <input id="bl-c-rate" type="number" step="0.1" value={rate} onChange={(e) => setRate(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] px-3 py-2 text-[13px]" />
            </div>
            <div className="space-y-1">
              <label htmlFor="bl-c-ten" className="block text-[12px] font-medium">Tenure (Months)</label>
              <input id="bl-c-ten" type="number" min={1} value={tenure} onChange={(e) => setTenure(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] px-3 py-2 text-[13px]" />
            </div>
            <div className="space-y-1">
              <label htmlFor="bl-c-date" className="block text-[12px] font-medium">Date *</label>
              <input id="bl-c-date" type="date" required value={disbDate} onChange={(e) => setDisbDate(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] px-3 py-2 text-[13px]" />
            </div>
            <div className="space-y-1">
              <label htmlFor="bl-c-utr" className="block text-[12px] font-medium">UTR / REF</label>
              <input id="bl-c-utr" value={utr} onChange={(e) => setUtr(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] px-3 py-2 font-mono text-[13px]" />
            </div>
            <div className="space-y-1 sm:col-span-2">
              <label htmlFor="bl-c-purp" className="block text-[12px] font-medium">Purpose / Remarks</label>
              <input id="bl-c-purp" value={purpose} onChange={(e) => setPurpose(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] px-3 py-2 text-[13px]" />
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setCreateOpen(false)} className="rounded-[8px] border border-[#e2e8f0] px-4 py-2 text-[13px]">Cancel</button>
            <button type="submit" className="rounded-[8px] bg-[#004cb6] px-5 py-2 text-[13px] font-medium text-white">Save Facility</button>
          </div>
        </form>
      </Modal>

      {/* Record Event Modal */}
      <Modal
        open={Boolean(recordFacility)}
        onClose={() => setRecordFacility(null)}
        title={recordFacility ? `Record ${recordFacility.nature} Entry — ${recordFacility.code}` : ''}
        subtitle={recordFacility?.partyName}
      >
        {recordFacility && (
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              recordFacilityEvent({
                facilityId: recordFacility.id,
                amount: Number(evAmount) || 0,
                interestComponent: Number(evInterest) || 0,
                accountId: evAccountId,
                toAccountId: recordFacility.toAccountId,
                date: evDate,
                utr: evUtr,
                remarks: evRemarks,
              });
              setRecordFacility(null);
            }}
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1">
                <label htmlFor="bl-r-amt" className="block text-[12px] font-medium">Principal Amount (₹) *</label>
                <input id="bl-r-amt" type="number" min={1} required value={evAmount} onChange={(e) => setEvAmount(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] px-3 py-2 text-[13px]" />
              </div>
              <div className="space-y-1">
                <label htmlFor="bl-r-int" className="block text-[12px] font-medium">Interest Component (₹)</label>
                <input id="bl-r-int" type="number" min={0} value={evInterest} onChange={(e) => setEvInterest(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] px-3 py-2 text-[13px]" />
              </div>
              <div className="space-y-1">
                <label htmlFor="bl-r-acc" className="block text-[12px] font-medium">Bank Account *</label>
                <select id="bl-r-acc" value={evAccountId} onChange={(e) => setEvAccountId(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] px-3 py-2 text-[13px]">
                  {state.accounts.filter((a) => a.type === 'Bank').map((a) => <option key={a.id} value={a.id}>{a.displayName}</option>)}
                </select>
              </div>
              <div className="space-y-1">
                <label htmlFor="bl-r-date" className="block text-[12px] font-medium">Transaction Date *</label>
                <input id="bl-r-date" type="date" required value={evDate} onChange={(e) => setEvDate(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] px-3 py-2 text-[13px]" />
              </div>
              <div className="space-y-1">
                <label htmlFor="bl-r-utr" className="block text-[12px] font-medium">UTR / Reference No.</label>
                <input id="bl-r-utr" required value={evUtr} onChange={(e) => setEvUtr(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] px-3 py-2 font-mono text-[13px]" />
              </div>
              <div className="space-y-1">
                <label htmlFor="bl-r-rem" className="block text-[12px] font-medium">Remarks</label>
                <input id="bl-r-rem" value={evRemarks} onChange={(e) => setEvRemarks(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] px-3 py-2 text-[13px]" />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setRecordFacility(null)} className="rounded-[8px] border border-[#e2e8f0] px-4 py-2 text-[13px]">Cancel</button>
              <button type="submit" className="rounded-[8px] bg-[#004cb6] px-5 py-2 text-[13px] font-medium text-white">Save Entry</button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
};
