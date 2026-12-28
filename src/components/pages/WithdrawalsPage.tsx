import React, { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Plus, Search } from 'lucide-react';
import { useFinance } from '../../context/FinanceContext';
import { currentMonthISO, formatDisplayDate, formatINR, generateUTR, todayISO } from '../../utils/format';
import { Badge, toneForStatus } from '../ui/Badge';
import { Modal } from '../ui/Modal';

export const WithdrawalsPage: React.FC = () => {
  const { state, recordWithdrawal, approveWithdrawal, rejectWithdrawal } = useFinance();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'Completed' | 'Pending Approval'>('all');
  const [selectedPartnerId, setSelectedPartnerId] = useState<string>('all');
  const [withdrawOpen, setWithdrawOpen] = useState(false);

  // Modal fields
  const [wdPartnerId, setWdPartnerId] = useState(state.partners[0]?.id || 'part-arjun');
  const [wdAmount, setWdAmount] = useState('');
  const [wdType, setWdType] = useState('Monthly Drawing');
  const [wdAccountId, setWdAccountId] = useState(state.accounts[0]?.id || 'acc-hdfc');
  const [wdCompanyId, setWdCompanyId] = useState(state.companies[0]?.id || 'comp-1');
  const [wdDate, setWdDate] = useState(() => todayISO());
  const [wdUtr, setWdUtr] = useState(() => generateUTR('WD'));
  const [wdRemarks, setWdRemarks] = useState('');

  const limit = state.withdrawalPolicy.globalMonthlyLimit || 100000;
  const activeMonth = currentMonthISO();

  const partnerCards = useMemo(() => {
    return state.partners.map((p) => {
      const drawn = state.withdrawals
        .filter((w) => w.partnerId === p.id && w.status === 'Completed' && w.date.startsWith(activeMonth))
        .reduce((s, w) => s + w.amount, 0);
      const remaining = Math.max(0, limit - drawn);
      const pct = Math.min(100, Math.round((drawn / limit) * 100));
      return { partner: p, drawn, remaining, pct };
    });
  }, [state.partners, state.withdrawals, limit, activeMonth]);

  const filteredWithdrawals = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.withdrawals.filter((w) => {
      if (state.selectedCompanyId !== 'all' && w.companyId !== state.selectedCompanyId) return false;
      if (selectedPartnerId !== 'all' && w.partnerId !== selectedPartnerId) return false;
      if (statusFilter !== 'all' && w.status !== statusFilter) return false;
      if (q) {
        const partnerName = state.partners.find((p) => p.id === w.partnerId)?.name.toLowerCase() || '';
        if (!partnerName.includes(q) && !w.utr.toLowerCase().includes(q) && !w.remarks.toLowerCase().includes(q)) {
          return false;
        }
      }
      return true;
    });
  }, [state.withdrawals, state.selectedCompanyId, state.partners, selectedPartnerId, statusFilter, search]);

  const selectedModalCard = partnerCards.find((c) => c.partner.id === wdPartnerId);
  const willExceed = selectedModalCard ? (Number(wdAmount) || 0) > selectedModalCard.remaining : false;

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex h-[36px] w-[260px] items-center gap-2 rounded-[8px] border border-[#e2e8f0] bg-white px-3">
            <Search className="h-4 w-4 text-[#64748b]" />
            <input
              id="wd-search"
              aria-label="Search partner withdrawals"
              type="search"
              placeholder="Search for anything"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full bg-transparent text-[13px] focus:outline-none"
            />
          </div>
          <select
            id="wd-status-filter"
            aria-label="Filter withdrawals by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | 'Completed' | 'Pending Approval')}
            className="h-[36px] rounded-[8px] border border-[#e2e8f0] bg-white px-3 text-[13px]"
          >
            <option value="all">All Status</option>
            <option value="Completed">Completed</option>
            <option value="Pending Approval">Pending Approval</option>
          </select>
        </div>

        <button
          type="button"
          onClick={() => setWithdrawOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-[8px] bg-[#004cb6] px-4 py-2 text-[13px] font-medium text-white hover:bg-[#0b63e5]"
        >
          <Plus className="h-4 w-4" /> Withdraw
        </button>
      </div>

      {/* Partner Limit Cards */}
      <div className="grid gap-4 md:grid-cols-3">
        {partnerCards.map(({ partner, drawn, remaining, pct }) => {
          const isSelected = selectedPartnerId === partner.id;
          return (
            <button
              key={partner.id}
              type="button"
              onClick={() => setSelectedPartnerId((prev) => (prev === partner.id ? 'all' : partner.id))}
              className={`rounded-[12px] border bg-white p-5 text-left shadow-xs transition-colors ${
                isSelected ? 'border-[#004cb6] ring-2 ring-[#004cb6]/20' : 'border-[#e2e8f0] hover:border-[#94a3b8]'
              }`}
            >
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-[15px] font-semibold text-[#0f172a]">{partner.name}</p>
                  <p className="text-[12px] text-[#64748b]">{partner.email} • {partner.roleTitle}</p>
                </div>
                {pct >= 80 && <Badge label={pct >= 100 ? 'At Cap' : 'Near Limit'} tone="amber" />}
              </div>

              <div className="mt-4 grid grid-cols-2 gap-3 rounded-[8px] bg-[#f8fafc] p-3 text-[12px]">
                <div>
                  <p className="text-[#64748b]">Monthly Limit</p>
                  <p className="font-semibold text-[#0f172a]">{formatINR(limit)}</p>
                </div>
                <div>
                  <p className="text-[#64748b]">Remaining Limit</p>
                  <p className="font-semibold text-[#16a34a]">{formatINR(remaining)}</p>
                </div>
              </div>

              <div className="mt-3">
                <div className="flex justify-between text-[12px] text-[#475569]">
                  <span>Withdrawn: {formatINR(drawn)}</span>
                  <span>{pct}%</span>
                </div>
                <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-[#e2e8f0]">
                  <div
                    style={{ width: `${pct}%` }}
                    className={`h-full rounded-full ${pct >= 80 ? 'bg-[#d97706]' : 'bg-[#0b63e5]'}`}
                  />
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Selected Partner Summary Banner (matching Figma 1:24090) */}
      {selectedPartnerId !== 'all' && (() => {
        const sel = partnerCards.find((c) => c.partner.id === selectedPartnerId);
        if (!sel) return null;
        return (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-[#bfdbfe] bg-[#eff6ff] px-5 py-3 text-[13px]">
            <div>
              <span className="font-semibold text-[#0f172a]">{sel.partner.name} ({sel.partner.email})</span>
              <span className="ml-3 text-[#475569]">
                Monthly Drawing Limit Used: <strong>{formatINR(sel.drawn)}</strong> of {formatINR(limit)} ({formatINR(sel.remaining)} available)
              </span>
            </div>
            <button
              type="button"
              onClick={() => setSelectedPartnerId('all')}
              className="font-medium text-[#004cb6] hover:underline"
            >
              Show All Partners
            </button>
          </div>
        );
      })()}

      {/* Withdrawals Ledger */}
      <div className="table-wrapper rounded-[12px] border border-[#e2e8f0] bg-white shadow-xs">
        <table className="w-full border-collapse text-left text-[13px]">
          <thead className="bg-[#f8fafc] text-[11px] font-semibold uppercase text-[#64748b]">
            <tr>
              <th scope="col" className="px-5 py-3">Date & Ref</th>
              <th scope="col" className="px-5 py-3">Partner</th>
              <th scope="col" className="px-5 py-3">Remarks</th>
              <th scope="col" className="px-5 py-3">Account</th>
              <th scope="col" className="px-5 py-3">Status</th>
              <th scope="col" className="px-5 py-3 text-right">Amount</th>
              <th scope="col" className="px-5 py-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#e2e8f0]">
            {filteredWithdrawals.map((w) => {
              const partner = state.partners.find((p) => p.id === w.partnerId);
              const acc = state.accounts.find((a) => a.id === w.accountId);
              return (
                <tr key={w.id} className="hover:bg-[#f8fafc]">
                  <td className="px-5 py-4">
                    <p className="font-medium text-[#0f172a]">{formatDisplayDate(w.date)}</p>
                    <p className="font-mono text-[11px] text-[#64748b]">{w.utr}</p>
                  </td>
                  <td className="px-5 py-4 font-medium text-[#0f172a]">{partner?.name}</td>
                  <td className="px-5 py-4 text-[#475569]">{w.remarks}</td>
                  <td className="px-5 py-4 text-[#475569]">{acc?.displayName}</td>
                  <td className="px-5 py-4">
                    <Badge label={w.status} tone={toneForStatus(w.status)} />
                  </td>
                  <td className="px-5 py-4 text-right font-semibold text-[#0f172a]">{formatINR(w.amount)}</td>
                  <td className="px-5 py-4 text-right">
                    {w.status === 'Pending Approval' ? (
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => approveWithdrawal(w.id)}
                          className="inline-flex items-center gap-1 rounded-[6px] bg-[#16a34a] px-2.5 py-1 text-[12px] font-medium text-white hover:bg-[#15803d]"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" /> Approve
                        </button>
                        <button
                          type="button"
                          onClick={() => rejectWithdrawal(w.id)}
                          className="rounded-[6px] border border-[#fecaca] bg-[#fef2f2] px-2.5 py-1 text-[12px] font-medium text-[#dc2626] hover:bg-[#fee2e2]"
                        >
                          Reject
                        </button>
                      </div>
                    ) : w.status === 'Rejected' ? (
                      <span className="text-[12px] text-[#dc2626]">Rejected</span>
                    ) : (
                      <span className="text-[12px] text-[#64748b]">Disbursed</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Record Partner Withdrawal Modal */}
      <Modal
        open={withdrawOpen}
        onClose={() => setWithdrawOpen(false)}
        title="Record Partner Withdrawal"
        subtitle="Select partner and bank account. Over-limit drawings trigger policy gate."
      >
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            recordWithdrawal({
              partnerId: wdPartnerId,
              companyId: wdCompanyId,
              accountId: wdAccountId,
              amount: Number(wdAmount) || 0,
              withdrawalType: wdType,
              date: wdDate,
              utr: wdUtr,
              remarks: wdRemarks,
            });
            setWithdrawOpen(false);
          }}
        >
          <div className="grid gap-2.5 sm:grid-cols-3">
            {partnerCards.map(({ partner, remaining }) => (
              <button
                key={partner.id}
                type="button"
                onClick={() => setWdPartnerId(partner.id)}
                className={`rounded-[8px] border p-3 text-left ${
                  wdPartnerId === partner.id ? 'border-[#004cb6] bg-[#eff6ff]' : 'border-[#e2e8f0]'
                }`}
              >
                <p className="text-[13px] font-semibold">{partner.name}</p>
                <p className="text-[11px] text-[#475569]">Rem. Limit: {formatINR(remaining)}</p>
              </button>
            ))}
          </div>

          {willExceed && state.withdrawalPolicy.overLimitAlertGate && (
            <div className="flex items-start gap-2.5 rounded-[8px] border border-[#fde68a] bg-[#fffbeb] p-3 text-[12px] text-[#92400e]">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                This withdrawal exceeds the monthly limit ({formatINR(limit)}). Per policy, it will be saved as{' '}
                <strong>Pending Approval</strong> until approved by Founder.
              </span>
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1">
              <label htmlFor="wd-modal-amt" className="block text-[12px] font-medium">Withdrawal Amount (₹) *</label>
              <input id="wd-modal-amt" type="number" min={1} required value={wdAmount} onChange={(e) => setWdAmount(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] px-3 py-2 text-[13px]" />
            </div>
            <div className="space-y-1">
              <label htmlFor="wd-modal-type" className="block text-[12px] font-medium">Withdrawal Type *</label>
              <select id="wd-modal-type" value={wdType} onChange={(e) => setWdType(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] px-3 py-2 text-[13px]">
                <option>Monthly Drawing</option>
                <option>Profit Share</option>
                <option>Partner Reimbursement</option>
              </select>
            </div>
            <div className="space-y-1">
              <label htmlFor="wd-modal-acc" className="block text-[12px] font-medium">Paid From Bank Account *</label>
              <select id="wd-modal-acc" value={wdAccountId} onChange={(e) => setWdAccountId(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] px-3 py-2 text-[13px]">
                {state.accounts.filter((a) => a.type === 'Bank').map((a) => (
                  <option key={a.id} value={a.id}>{a.displayName}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label htmlFor="wd-modal-comp" className="block text-[12px] font-medium">Company</label>
              <select id="wd-modal-comp" value={wdCompanyId} onChange={(e) => setWdCompanyId(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] px-3 py-2 text-[13px]">
                {state.companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <div className="space-y-1">
              <label htmlFor="wd-modal-date" className="block text-[12px] font-medium">Withdrawal Date *</label>
              <input id="wd-modal-date" type="date" required value={wdDate} onChange={(e) => setWdDate(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] px-3 py-2 text-[13px]" />
            </div>
            <div className="space-y-1">
              <label htmlFor="wd-modal-utr" className="block text-[12px] font-medium">UTR / REF *</label>
              <input id="wd-modal-utr" required value={wdUtr} onChange={(e) => setWdUtr(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] px-3 py-2 font-mono text-[13px]" />
            </div>
          </div>

          <div className="space-y-1">
            <label htmlFor="wd-modal-remarks" className="block text-[12px] font-medium">Remarks</label>
            <input id="wd-modal-remarks" value={wdRemarks} onChange={(e) => setWdRemarks(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] px-3 py-2 text-[13px]" />
          </div>

          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setWithdrawOpen(false)} className="rounded-[8px] border border-[#e2e8f0] px-4 py-2 text-[13px]">Cancel</button>
            <button type="submit" className="rounded-[8px] bg-[#004cb6] px-5 py-2 text-[13px] font-medium text-white">Submit Withdrawal</button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
