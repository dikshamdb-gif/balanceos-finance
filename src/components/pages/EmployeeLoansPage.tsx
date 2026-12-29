import React, { useMemo, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { useFinance } from '../../context/FinanceContext';
import type { EmployeeLoan } from '../../types/finance';
import { formatDisplayDate, formatINR } from '../../utils/format';
import { EmployeeLoanForm, RecoveryForm } from '../forms/Forms';
import { Badge, toneForStatus } from '../ui/Badge';
import { BackButton, EmptyState, FilterSelect, SearchBox, Table, Tile, card, dangerBtn, primaryBtn, useConfirm } from '../ui/Kit';
import { Modal } from '../ui/Modal';

const left = (l: EmployeeLoan) => Math.max(0, l.principalAmount - l.recoveredAmount);

export const EmployeeLoansPage: React.FC = () => {
  const { state, deleteEmployeeLoan } = useFinance();
  const confirm = useConfirm();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const [openId, setOpenId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [paying, setPaying] = useState<EmployeeLoan | null>(null);

  const mine = useMemo(() => state.employeeLoans.filter((l) => state.selectedCompanyId === 'all' || l.companyId === state.selectedCompanyId), [state.employeeLoans, state.selectedCompanyId]);
  const q = search.trim().toLowerCase();
  const rows = mine.filter((l) => (status === 'all' || l.status === status) && (!q || `${l.code} ${l.employeeName} ${l.department}`.toLowerCase().includes(q)));
  const given = mine.reduce((n, l) => n + l.principalAmount, 0);
  const got = mine.reduce((n, l) => n + l.recoveredAmount, 0);
  const l = state.employeeLoans.find((x) => x.id === openId);

  const modals = (
    <>
      <Modal open={adding} onClose={() => setAdding(false)} title="Employee loan">
        <EmployeeLoanForm onDone={() => setAdding(false)} onCancel={() => setAdding(false)} />
      </Modal>
      <Modal open={paying !== null} onClose={() => setPaying(null)} title="Record recovery">
        {paying && <RecoveryForm loan={paying} onDone={() => setPaying(null)} onCancel={() => setPaying(null)} />}
      </Modal>
    </>
  );

  if (l) {
    const pct = Math.min(100, Math.round((l.recoveredAmount / Math.max(1, l.principalAmount)) * 100));
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <BackButton onClick={() => setOpenId(null)} label="Back to Employee Loans" />
          <div className="flex gap-2">
            <button
              type="button"
              className={dangerBtn}
              onClick={async () => {
                if (await confirm({ title: `Delete ${l.code}?`, text: `${l.employeeName}'s loan and all its entries go, and account balances are put back. It can not be undone.`, confirmLabel: 'Delete loan', danger: true })) if (deleteEmployeeLoan(l.id)) setOpenId(null);
              }}
            >
              <Trash2 className="h-4 w-4" /> Delete
            </button>
            {l.status === 'Active' && (
              <button type="button" className={primaryBtn} onClick={() => setPaying(l)}>
                Record repayment
              </button>
            )}
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <Tile label="Loan given" value={formatINR(l.principalAmount)} />
          <Tile label="Recovered" value={formatINR(l.recoveredAmount)} color="text-[#16a34a]" />
          <Tile label="Outstanding" value={formatINR(left(l))} color="text-[#dc2626]" />
        </div>
        <div className={`${card} p-6`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-[18px] font-semibold">
                {l.employeeName} ({l.code})
              </h2>
              <p className="text-[13px] text-[#475569]">{[l.department, l.purpose].filter(Boolean).join(' • ')}</p>
            </div>
            <Badge label={l.status} tone={toneForStatus(l.status)} />
          </div>
          <div className="mt-4">
            <div className="flex justify-between text-[12px] text-[#475569]">
              <span>Recovery progress</span>
              <span className="font-semibold text-[#0f172a]">{pct}% recovered</span>
            </div>
            <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-[#f1f5f9]">
              <div style={{ width: `${pct}%` }} className="h-full rounded-full bg-[#16a34a]" />
            </div>
          </div>
          <div className="mt-5 grid gap-4 rounded-[8px] bg-[#f8fafc] p-4 text-[13px] sm:grid-cols-4">
            {[
              ['EMI', formatINR(l.installmentAmount)],
              ['Recovery', l.recoveryMode],
              ['Paid from', state.accounts.find((a) => a.id === l.disbursementAccountId)?.displayName || '—'],
              ['Given → closes', `${formatDisplayDate(l.disbursementDate)} → ${formatDisplayDate(l.expectedClosureDate)}`],
            ].map(([k, v]) => (
              <div key={k}>
                <p className="text-[12px] text-[#64748b]">{k}</p>
                <p className="font-semibold">{v}</p>
              </div>
            ))}
          </div>
          <h3 className="mt-6 text-[14px] font-semibold">Repayment history</h3>
          <Table className="mt-3 rounded-[8px] border border-[#e2e8f0]" heads={['Date', 'Channel', 'Reference', 'Details', 'Amount>']} empty={!l.events.length && !l.openingRecovered && <EmptyState title="No repayments yet" />}>
            {l.events.map((e) => (
              <tr key={e.id}>
                <td className="whitespace-nowrap px-5 py-3">{formatDisplayDate(e.date)}</td>
                <td className="px-5 py-3">{e.channel}</td>
                <td className="px-5 py-3 font-mono text-[12px]">{e.utr || '—'}</td>
                <td className="px-5 py-3 text-[#475569]">{e.remarks}</td>
                <td className="whitespace-nowrap px-5 py-3 text-right font-semibold text-[#16a34a]">+ {formatINR(e.amount)}</td>
              </tr>
            ))}
            {l.openingRecovered > 0 && (
              <tr>
                <td className="px-5 py-3 text-[#475569]" colSpan={4}>
                  Recovered before it was added here
                </td>
                <td className="px-5 py-3 text-right font-semibold text-[#16a34a]">+ {formatINR(l.openingRecovered)}</td>
              </tr>
            )}
          </Table>
        </div>
        {modals}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex w-full flex-wrap items-center gap-2.5 sm:w-auto">
          <SearchBox label="Search employee loans" value={search} onChange={setSearch} />
          <FilterSelect label="Status" value={status} onChange={setStatus} options={[['all', 'All status'], ['Active', 'Active'], ['Closed', 'Closed']]} />
        </div>
        <button type="button" onClick={() => setAdding(true)} className={primaryBtn}>
          <Plus className="h-4 w-4" /> Add New
        </button>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <Tile label="Total given" value={formatINR(given)} />
        <Tile label="Recovered" value={formatINR(got)} color="text-[#16a34a]" />
        <Tile label="Outstanding" value={formatINR(given - got)} color="text-[#dc2626]" />
      </div>
      <Table
        className={card}
        heads={['Loan & employee', 'Closes', 'Last entry', 'Status', 'Loan>', 'Outstanding>', '>']}
        empty={!rows.length && (mine.length ? <EmptyState title="Nothing matches" text="Try another search or filter." /> : <EmptyState title="No employee loans yet" text="Add a new loan or one you have already given, then record each EMI." action={{ label: 'Add loan', onClick: () => setAdding(true) }} />)}
      >
        {rows.map((x) => (
          <tr key={x.id} onClick={() => setOpenId(x.id)} className="cursor-pointer hover:bg-[#f8fafc]">
            <td className="px-5 py-4">
              <span className="font-mono text-[12px] font-semibold text-[#004cb6]">{x.code}</span>
              <p className="font-medium">{x.employeeName}</p>
              <p className="text-[11px] text-[#64748b]">EMI {formatINR(x.installmentAmount)} a month</p>
            </td>
            <td className="whitespace-nowrap px-5 py-4 text-[#475569]">{formatDisplayDate(x.expectedClosureDate)}</td>
            <td className="whitespace-nowrap px-5 py-4 text-[#475569]">{formatDisplayDate(x.events[0]?.date || x.disbursementDate)}</td>
            <td className="px-5 py-4">
              <Badge label={x.status} tone={toneForStatus(x.status)} />
            </td>
            <td className="whitespace-nowrap px-5 py-4 text-right">{formatINR(x.principalAmount)}</td>
            <td className="whitespace-nowrap px-5 py-4 text-right font-semibold">{formatINR(left(x))}</td>
            <td className="px-5 py-4 text-right" onClick={(e) => e.stopPropagation()}>
              {x.status === 'Active' ? (
                <button type="button" onClick={() => setPaying(x)} className="whitespace-nowrap rounded-[6px] border border-[#bfdbfe] bg-[#eff6ff] px-3 py-1 text-[12px] font-medium text-[#004cb6] hover:bg-[#dbeafe]">
                  Record EMI
                </button>
              ) : (
                <span className="text-[12px] text-[#64748b]">Done</span>
              )}
            </td>
          </tr>
        ))}
      </Table>
      {modals}
    </div>
  );
};
