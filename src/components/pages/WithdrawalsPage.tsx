import React, { useMemo, useState } from 'react';
import { CheckCircle2, Download, Plus, UserPlus } from 'lucide-react';
import { useFinance } from '../../context/FinanceContext';
import { inPeriod } from '../../lib/ledger';
import type { PartnerProfile } from '../../types/finance';
import { currentMonthISO, formatDisplayDate, formatINR, formatMonthLabel } from '../../utils/format';
import { WithdrawForm } from '../forms/Forms';
import { Badge, toneForStatus } from '../ui/Badge';
import { EmptyState, Field, FilterSelect, FormFoot, PeriodSelect, SearchBox, Table, card, plainBtn, primaryBtn, useConfirm, useExport, usePeriods } from '../ui/Kit';
import { Modal } from '../ui/Modal';

const PartnerForm: React.FC<{ partner?: PartnerProfile; onDone: () => void }> = ({ partner, onDone }) => {
  const { state, savePartner, deletePartner } = useFinance();
  const [f, setF] = useState({ name: partner?.name || '', email: partner?.email || '', role: partner?.roleTitle || 'Partner', limit: String(partner?.monthlyLimit ?? state.withdrawalPolicy.globalMonthlyLimit) });
  const set = (p: Partial<typeof f>) => setF({ ...f, ...p });
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        const limit = Number(f.limit) || 0;
        if (savePartner({ name: f.name, email: f.email.trim().toLowerCase(), roleTitle: f.role.trim() || 'Partner', monthlyLimit: limit, annualLimit: limit * 12 }, partner?.id)) onDone();
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Partner name">
          <input required value={f.name} onChange={(e) => set({ name: e.target.value })} />
        </Field>
        <Field label="Email (optional)">
          <input type="email" value={f.email} onChange={(e) => set({ email: e.target.value })} />
        </Field>
        <Field label="Title">
          <input value={f.role} onChange={(e) => set({ role: e.target.value })} />
        </Field>
        <Field label="Monthly limit (₹)">
          <input type="number" min="1" required value={f.limit} onChange={(e) => set({ limit: e.target.value })} />
        </Field>
      </div>
      {partner && !state.withdrawals.some((w) => w.partnerId === partner.id) && (
        <button type="button" onClick={() => deletePartner(partner.id) && onDone()} className="text-[13px] font-medium text-[#dc2626] hover:underline">
          Remove this partner
        </button>
      )}
      <FormFoot onCancel={onDone} save="Save partner" />
    </form>
  );
};

export const WithdrawalsPage: React.FC = () => {
  const { state, isAdmin, approveWithdrawal, rejectWithdrawal, setActivePage, setSelectedTxnId } = useFinance();
  const confirm = useConfirm();
  const exportCsv = useExport();
  const periods = usePeriods();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const [period, setPeriod] = useState('all');
  const [partnerId, setPartnerId] = useState('all');
  const [paying, setPaying] = useState(false);
  const [editing, setEditing] = useState<PartnerProfile | 'new' | null>(null);
  const month = currentMonthISO();

  const cards = useMemo(
    () =>
      state.partners.map((p) => {
        const limit = p.monthlyLimit || state.withdrawalPolicy.globalMonthlyLimit;
        const drawn = state.withdrawals.filter((w) => w.partnerId === p.id && w.status === 'Completed' && w.date.startsWith(month)).reduce((n, w) => n + w.amount, 0);
        return { p, limit, drawn, left: Math.max(0, limit - drawn), pct: limit > 0 ? Math.round((drawn / limit) * 100) : 0 };
      }),
    [state.partners, state.withdrawals, state.withdrawalPolicy.globalMonthlyLimit, month]
  );
  const nameOf = (id: string) => state.partners.find((p) => p.id === id)?.name || '—';
  const q = search.trim().toLowerCase();
  const rows = state.withdrawals.filter(
    (w) =>
      (state.selectedCompanyId === 'all' || w.companyId === state.selectedCompanyId) &&
      (partnerId === 'all' || w.partnerId === partnerId) &&
      (status === 'all' || w.status === status) &&
      inPeriod(w.date, period, periods.start) &&
      (!q || `${nameOf(w.partnerId)} ${w.utr} ${w.remarks} ${w.withdrawalType}`.toLowerCase().includes(q))
  );
  const paid = rows.filter((w) => w.status === 'Completed').reduce((n, w) => n + w.amount, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex w-full flex-wrap items-center gap-2.5 sm:w-auto">
          <SearchBox label="Search withdrawals" value={search} onChange={setSearch} />
          <FilterSelect label="Status" value={status} onChange={setStatus} options={[['all', 'All status'], ['Completed', 'Completed'], ['Pending Approval', 'Pending Approval'], ['Rejected', 'Rejected']]} />
          <PeriodSelect value={period} onChange={setPeriod} className="h-[36px] !py-0" />
        </div>
        <div className="flex flex-wrap gap-2.5">
          {isAdmin && (
            <button type="button" onClick={() => setEditing('new')} className={plainBtn}>
              <UserPlus className="h-4 w-4" /> Add partner
            </button>
          )}
          <button type="button" onClick={() => setPaying(true)} disabled={!state.partners.length} className={primaryBtn}>
            <Plus className="h-4 w-4" /> Withdraw
          </button>
        </div>
      </div>

      {!cards.length ? (
        <div className={card}>
          <EmptyState title="Add your partners first" text="Each partner gets a monthly limit. Withdrawals above it wait for approval." action={isAdmin ? { label: 'Add partner', onClick: () => setEditing('new') } : undefined} />
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {cards.map(({ p, limit, drawn, left, pct }) => {
            const on = partnerId === p.id;
            return (
              <div key={p.id} className={`rounded-[12px] border bg-white p-5 shadow-xs ${on ? 'border-[#004cb6] ring-2 ring-[#004cb6]/20' : 'border-[#e2e8f0]'}`}>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-[15px] font-semibold">{p.name}</p>
                    <p className="truncate text-[12px] text-[#64748b]">{[p.email, p.roleTitle].filter(Boolean).join(' • ')}</p>
                  </div>
                  {pct >= 80 && <Badge label={pct > 100 ? 'Over limit' : pct === 100 ? 'At limit' : 'Near limit'} tone={pct > 100 ? 'red' : 'amber'} />}
                </div>
                <div className="mt-4 grid grid-cols-2 gap-3 rounded-[8px] bg-[#f8fafc] p-3 text-[12px]">
                  <div>
                    <p className="text-[#64748b]">Monthly limit</p>
                    <p className="font-semibold">{formatINR(limit)}</p>
                  </div>
                  <div>
                    <p className="text-[#64748b]">Left in {formatMonthLabel(month)}</p>
                    <p className="font-semibold text-[#16a34a]">{formatINR(left)}</p>
                  </div>
                </div>
                <div className="mt-3 flex justify-between text-[12px] text-[#475569]">
                  <span>Withdrawn {formatINR(drawn)}</span>
                  <span>{pct}%</span>
                </div>
                <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-[#e2e8f0]">
                  <div style={{ width: `${Math.min(100, pct)}%` }} className={`h-full rounded-full ${pct >= 80 ? 'bg-[#d97706]' : 'bg-[#0b63e5]'}`} />
                </div>
                <div className="mt-3 flex justify-between text-[12px] font-medium text-[#004cb6]">
                  <button type="button" onClick={() => setPartnerId(on ? 'all' : p.id)} className="hover:underline">
                    {on ? 'Show everyone' : 'Show only these'}
                  </button>
                  {isAdmin && (
                    <button type="button" onClick={() => setEditing(p)} className="hover:underline">
                      Edit limit
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <div className={card}>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e2e8f0] px-5 py-3">
          <p className="text-[13px] text-[#475569]">
            {rows.length} withdrawals • <strong className="text-[#0f172a]">{formatINR(paid)}</strong> paid
          </p>
          <button type="button" className={plainBtn} onClick={() => exportCsv('withdrawals', ['Date', 'Partner', 'Type', 'Details', 'Account', 'Reference', 'Status', 'Amount'], rows.map((w) => [w.date, nameOf(w.partnerId), w.withdrawalType, w.remarks, state.accounts.find((a) => a.id === w.accountId)?.displayName || '', w.utr, w.status, w.amount]))}>
            <Download className="h-4 w-4" /> Export
          </button>
        </div>
        <Table heads={['Date & ref', 'Partner', 'Type', 'Account', 'Status', 'Amount>', '>']} empty={!rows.length && <EmptyState title="No withdrawals here" text="Change the filters, or record one with Withdraw." />}>
          {rows.map((w) => (
            <tr key={w.id} className="hover:bg-[#f8fafc]">
              <td className="whitespace-nowrap px-5 py-4">
                <p className="font-medium">{formatDisplayDate(w.date)}</p>
                <p className="font-mono text-[11px] text-[#64748b]">{w.utr || '—'}</p>
              </td>
              <td className="px-5 py-4 font-medium">{nameOf(w.partnerId)}</td>
              <td className="px-5 py-4">
                <p>{w.withdrawalType}</p>
                {w.remarks !== w.withdrawalType && <p className="text-[12px] text-[#64748b]">{w.remarks}</p>}
              </td>
              <td className="px-5 py-4 text-[#475569]">{state.accounts.find((a) => a.id === w.accountId)?.displayName || '—'}</td>
              <td className="px-5 py-4">
                <Badge label={w.status} tone={toneForStatus(w.status)} />
                {w.decidedBy && <p className="mt-0.5 text-[11px] text-[#64748b]">by {w.decidedBy}</p>}
              </td>
              <td className="whitespace-nowrap px-5 py-4 text-right font-semibold">{formatINR(w.amount)}</td>
              <td className="whitespace-nowrap px-5 py-4 text-right">
                {w.status === 'Pending Approval' ? (
                  isAdmin ? (
                    <span className="inline-flex gap-1.5">
                      <button
                        type="button"
                        onClick={async () => {
                          if (await confirm({ title: 'Approve and pay?', text: `${formatINR(w.amount)} goes to ${nameOf(w.partnerId)} from ${state.accounts.find((a) => a.id === w.accountId)?.displayName}.`, confirmLabel: 'Approve' })) approveWithdrawal(w.id);
                        }}
                        className="inline-flex items-center gap-1 rounded-[6px] bg-[#15803d] px-2.5 py-1 text-[12px] font-medium text-white hover:bg-[#166534]"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" /> Approve
                      </button>
                      <button type="button" onClick={() => rejectWithdrawal(w.id)} className="rounded-[6px] border border-[#fecaca] bg-[#fef2f2] px-2.5 py-1 text-[12px] font-medium text-[#dc2626] hover:bg-[#fee2e2]">
                        Reject
                      </button>
                    </span>
                  ) : (
                    <span className="text-[12px] text-[#64748b]">Waiting for Founder</span>
                  )
                ) : w.status === 'Completed' ? (
                  <button
                    type="button"
                    onClick={() => {
                      const t = state.transactions.find((x) => x.withdrawalId === w.id);
                      if (t) {
                        setSelectedTxnId(t.id);
                        setActivePage('transactions');
                      }
                    }}
                    className="text-[12px] font-medium text-[#004cb6] hover:underline"
                  >
                    View entry
                  </button>
                ) : null}
              </td>
            </tr>
          ))}
        </Table>
      </div>

      <Modal open={paying} onClose={() => setPaying(false)} title="Record partner withdrawal">
        <WithdrawForm partnerId={partnerId === 'all' ? undefined : partnerId} onDone={() => setPaying(false)} onCancel={() => setPaying(false)} />
      </Modal>
      <Modal open={editing !== null} onClose={() => setEditing(null)} title={editing === 'new' ? 'Add partner' : 'Edit partner'}>
        {editing && <PartnerForm partner={editing === 'new' ? undefined : editing} onDone={() => setEditing(null)} />}
      </Modal>
    </div>
  );
};
