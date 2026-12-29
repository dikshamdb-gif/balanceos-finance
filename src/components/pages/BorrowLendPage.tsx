import React, { useMemo, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { useFinance } from '../../context/FinanceContext';
import type { BorrowLendFacility, BorrowLendNature } from '../../types/finance';
import { formatDisplayDate, formatINR, todayISO } from '../../utils/format';
import { FacilityEventForm, FacilityForm } from '../forms/Forms';
import { Badge, toneForStatus } from '../ui/Badge';
import { BackButton, EmptyState, FilterSelect, SearchBox, Table, Tile, card, dangerBtn, primaryBtn, useConfirm } from '../ui/Kit';
import { Modal } from '../ui/Modal';

const left = (f: BorrowLendFacility) => Math.max(0, f.principalAmount - f.settledAmount);
const verb = (n: BorrowLendNature) => (n === 'Borrowing' ? 'Repayment' : n === 'Lending' ? 'Receipt' : 'Settlement');

export const BorrowLendPage: React.FC = () => {
  const { state, deleteFacility, setSelectedTxnId, setActivePage } = useFinance();
  const confirm = useConfirm();
  const [search, setSearch] = useState('');
  const [nature, setNature] = useState('all');
  const [status, setStatus] = useState('all');
  const [openId, setOpenId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [paying, setPaying] = useState<BorrowLendFacility | null>(null);

  const mine = useMemo(() => state.facilities.filter((f) => state.selectedCompanyId === 'all' || f.companyId === state.selectedCompanyId || f.toCompanyId === state.selectedCompanyId), [state.facilities, state.selectedCompanyId]);
  const q = search.trim().toLowerCase();
  const rows = mine.filter((f) => (nature === 'all' || f.nature === nature) && (status === 'all' || f.status === status) && (!q || `${f.code} ${f.partyName} ${f.purpose}`.toLowerCase().includes(q)));
  const sum = (n: BorrowLendNature) => mine.filter((f) => f.nature === n).reduce((s, f) => s + left(f), 0);
  const f = state.facilities.find((x) => x.id === openId);

  const modals = (
    <>
      <Modal open={creating} onClose={() => setCreating(false)} title="Borrow, lend or inter-company">
        <FacilityForm onDone={() => setCreating(false)} onCancel={() => setCreating(false)} />
      </Modal>
      <Modal open={paying !== null} onClose={() => setPaying(null)} title={paying ? `Record ${verb(paying.nature).toLowerCase()}` : ''}>
        {paying && <FacilityEventForm facility={paying} onDone={() => setPaying(null)} onCancel={() => setPaying(null)} />}
      </Modal>
    </>
  );

  if (f) {
    const interest = f.events.reduce((n, e) => n + e.interestComponent, 0);
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <BackButton onClick={() => setOpenId(null)} label="Back to Borrow & Lend" />
          <div className="flex gap-2">
            <button
              type="button"
              className={dangerBtn}
              onClick={async () => {
                if (await confirm({ title: `Delete ${f.code}?`, text: `This also deletes its ${f.events.length} entries and puts the account balances back. It can not be undone.`, confirmLabel: 'Delete', danger: true })) if (deleteFacility(f.id)) setOpenId(null);
              }}
            >
              <Trash2 className="h-4 w-4" /> Delete
            </button>
            {f.status === 'Active' && (
              <button type="button" className={primaryBtn} onClick={() => setPaying(f)}>
                Record {verb(f.nature).toLowerCase()}
              </button>
            )}
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className={`${card} p-5`}>
            <div className="flex items-center justify-between gap-2">
              <p className="text-[12px] text-[#64748b]">
                {f.code} • {f.nature}
              </p>
              <Badge label={f.status} tone={toneForStatus(f.status)} />
            </div>
            <p className="mt-1 text-[17px] font-semibold">{f.partyName}</p>
            {f.contactPhone && <p className="text-[12px] text-[#64748b]">{f.contactPhone}</p>}
          </div>
          <Tile label="Principal" value={formatINR(f.principalAmount)} />
          <Tile label={f.nature === 'Lending' ? 'Received back' : 'Repaid'} note={interest ? `+ ${formatINR(interest)} interest` : undefined} value={formatINR(f.settledAmount)} color="text-[#16a34a]" />
          <Tile label="Outstanding" value={formatINR(left(f))} color="text-[#dc2626]" />
        </div>
        <div className={`${card} p-6`}>
          <h2 className="text-[16px] font-semibold">Terms and history</h2>
          <p className="mt-1 text-[13px] text-[#475569]">
            {f.interestRate}% a year • {f.tenureMonths} months • Ends {formatDisplayDate(f.maturityDate)}
            {f.status === 'Active' && f.maturityDate < todayISO() && <strong className="text-[#dc2626]"> (past due)</strong>}
            {f.purpose && ` • ${f.purpose}`}
          </p>
          <Table className="mt-4 rounded-[8px] border border-[#e2e8f0]" heads={['Date', 'Type', 'Reference', 'Details', 'Principal>', 'Interest>', 'Total>']}>
            {f.events.map((e) => (
              <tr
                key={e.id}
                className="cursor-pointer hover:bg-[#f8fafc]"
                onClick={() => {
                  setSelectedTxnId(e.id);
                  setActivePage('transactions');
                }}
              >
                <td className="whitespace-nowrap px-5 py-3">{formatDisplayDate(e.date)}</td>
                <td className="px-5 py-3">
                  <Badge label={e.kind} tone={e.kind === 'Disbursement' || e.kind === 'Transfer' ? 'indigo' : 'green'} />
                </td>
                <td className="px-5 py-3 font-mono text-[12px]">{e.utr || '—'}</td>
                <td className="px-5 py-3 text-[#475569]">{e.remarks}</td>
                <td className="whitespace-nowrap px-5 py-3 text-right">{formatINR(e.amount)}</td>
                <td className="whitespace-nowrap px-5 py-3 text-right">{e.interestComponent ? formatINR(e.interestComponent) : '—'}</td>
                <td className="whitespace-nowrap px-5 py-3 text-right font-semibold">{formatINR(e.amount + e.interestComponent)}</td>
              </tr>
            ))}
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
          <SearchBox label="Search borrow and lend" value={search} onChange={setSearch} />
          <FilterSelect label="Kind" value={nature} onChange={setNature} options={[['all', 'All kinds'], ['Borrowing', 'Borrowing'], ['Lending', 'Lending'], ['Inter-Company', 'Inter-Company']]} />
          <FilterSelect label="Status" value={status} onChange={setStatus} options={[['all', 'All status'], ['Active', 'Active'], ['Settled', 'Settled']]} />
        </div>
        <button type="button" onClick={() => setCreating(true)} className={primaryBtn}>
          <Plus className="h-4 w-4" /> Create New
        </button>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <Tile label="You owe" value={formatINR(sum('Borrowing'))} color="text-[#dc2626]" />
        <Tile label="Owed to you" value={formatINR(sum('Lending'))} color="text-[#16a34a]" />
        <Tile label="Between your companies" value={formatINR(sum('Inter-Company'))} color="text-[#004cb6]" />
      </div>
      <Table
        className={card}
        heads={['ID & party', 'Kind', 'Status', 'Ends', 'Principal>', 'Outstanding>', '>']}
        empty={!rows.length && (mine.length ? <EmptyState title="Nothing matches" text="Try another search or filter." /> : <EmptyState title="Nothing borrowed or lent yet" text="Record a loan you took, money you lent, or an advance between your companies." action={{ label: 'Create new', onClick: () => setCreating(true) }} />)}
      >
        {rows.map((x) => (
          <tr key={x.id} onClick={() => setOpenId(x.id)} className="cursor-pointer hover:bg-[#f8fafc]">
            <td className="px-5 py-4">
              <span className="font-mono text-[12px] font-semibold text-[#004cb6]">{x.code}</span>
              <p className="font-medium">{x.partyName}</p>
            </td>
            <td className="px-5 py-4">
              <Badge label={x.nature} tone={x.nature === 'Borrowing' ? 'indigo' : x.nature === 'Lending' ? 'amber' : 'purple'} />
            </td>
            <td className="px-5 py-4">
              <Badge label={x.status} tone={toneForStatus(x.status)} />
            </td>
            <td className="whitespace-nowrap px-5 py-4 text-[#475569]">{formatDisplayDate(x.maturityDate)}</td>
            <td className="whitespace-nowrap px-5 py-4 text-right">{formatINR(x.principalAmount)}</td>
            <td className="whitespace-nowrap px-5 py-4 text-right font-semibold">{formatINR(left(x))}</td>
            <td className="px-5 py-4 text-right" onClick={(e) => e.stopPropagation()}>
              {x.status === 'Active' ? (
                <button type="button" onClick={() => setPaying(x)} className="rounded-[6px] border border-[#bfdbfe] bg-[#eff6ff] px-3 py-1 text-[12px] font-medium text-[#004cb6] hover:bg-[#dbeafe]">
                  Record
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
