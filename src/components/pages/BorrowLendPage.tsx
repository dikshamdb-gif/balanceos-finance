import React, { useEffect, useMemo, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, Plus, Repeat } from 'lucide-react';
import { useFinance } from '../../context/FinanceContext';
import { useKept } from '../../context/trail';
import type { BorrowLendFacility, BorrowLendNature } from '../../types/finance';
import { loanInterest, loanLeft, loanPaid, loanTotal } from '../../lib/loanMath';
import { formatDisplayDate, formatINR, todayISO } from '../../utils/format';
import { FacilityEventForm, FacilityForm } from '../forms/Forms';
import { Badge, toneForStatus } from '../ui/Badge';
import { Bar, EmptyState, Facts, FilterSelect, PageHead, RowMenu, Section, Segmented, PagedTable, Strip, Tile, Toolbar, Two, card, plainBtn, primaryBtn, rowBtn, rowCls, useConfirm, useCompanySwitch } from '../ui/Kit';
import { Icon } from '../ui/Icon';
import { Modal } from '../ui/Modal';

const TONE = { Borrowing: 'red', Lending: 'green', 'Inter-Company': 'amber' } as const;
const NEW: Array<[BorrowLendNature, string, typeof Repeat]> = [
  ['Borrowing', 'Add New Borrowing', ArrowDownLeft],
  ['Lending', 'Add New Lending', ArrowUpRight],
  ['Inter-Company', 'New Inter-Company', Repeat],
];
const WORDS = {
  Borrowing: { info: 'Terms Information', party: 'Lender Party', amount: 'Amount Borrowed', from: 'Received In', given: 'Disbursed amount', done: 'Repaid So Far', left: 'Outstanding Liability', record: 'Record Repayment', history: 'Repayment History' },
  Lending: { info: 'Borrower & Lending Terms Info', party: 'Borrower Party', amount: 'Amount Lend', from: 'Paid From', given: 'Principal Lent', done: 'Recovered So Far', left: 'Pending Receivable', record: 'Record Recovery', history: 'Recovery History' },
  'Inter-Company': { info: 'Borrowing Information', party: 'Companies', amount: 'Amount Transferred', from: 'Paid From', given: 'Total Transferred', done: 'Returned / Settled', left: 'Net Inter-Entity Balance', record: 'Record Settlement', history: 'Transfer & Settlement History' },
};

export const BorrowLendPage: React.FC = () => {
  const { state, deleteFacility, here, goTo, goBack, showList } = useFinance();
  const confirm = useConfirm();
  const [search, setSearch] = useKept('borrow-lend.search', '');
  const [nature, setNature] = useKept('borrow-lend.nature', 'all');
  const [status, setStatus] = useKept('borrow-lend.status', 'all');
  const openId = here.view && here.view.kind !== 'new' ? here.view.id : null;
  const setOpenId = (id: string) => goTo('borrow-lend', { kind: 'open', id });
  const editing = here.view?.kind === 'edit';
  const edit = (id: string) => goTo('borrow-lend', { kind: 'edit', id });
  const creating = here.view?.kind === 'new' ? (here.view.id as BorrowLendNature) : null;
  const setCreating = (id: BorrowLendNature) => goTo('borrow-lend', { kind: 'new', id });
  const [paying, setPaying] = useState<BorrowLendFacility | null>(null);

  const co = state.selectedCompanyId;
  const mine = useMemo(() => state.facilities.filter((f) => co === 'all' || f.companyId === co || f.toCompanyId === co), [state.facilities, co]);
  const q = search.trim().toLowerCase();
  const rows = mine.filter((f) => (nature === 'all' || f.nature === nature) && (status === 'all' || f.status === status) && (!q || `${f.code} ${f.partyName} ${f.purpose}`.toLowerCase().includes(q)));
  const sum = (n: BorrowLendNature) => formatINR(mine.filter((f) => f.nature === n).reduce((s, f) => s + loanLeft(f), 0));
  const f = state.facilities.find((x) => x.id === openId);
  useCompanySwitch(f && [f.companyId, f.toCompanyId], showList);
  const account = (id?: string) => state.accounts.find((a) => a.id === id)?.displayName || '—';
  const remove = async (x: BorrowLendFacility) => {
    if (await confirm({ title: `Delete ${x.code}?`, text: `This also deletes its ${x.events.length} entries and puts the account balances back. It can not be undone.`, confirmLabel: 'Delete', danger: true })) if (deleteFacility(x.id) && f) goBack();
  };
  const modal = (
    <Modal open={paying !== null} onClose={() => setPaying(null)} title={paying ? WORDS[paying.nature].record : ''} subtitle={paying ? `${paying.code} • ${paying.partyName}` : undefined} maxWidthClass="max-w-[816px]">
      {paying && <FacilityEventForm facility={paying} onDone={() => setPaying(null)} onCancel={() => setPaying(null)} />}
    </Modal>
  );

  if (creating)
    return (
      <div className="space-y-6">
        <PageHead title={NEW.find(([n]) => n === creating)![1]} onBack={goBack} />
        <Segmented label="Nature" value={creating} onChange={(v) => setCreating(v as BorrowLendNature)} options={NEW.map(([id, , I]) => ({ id, label: id, icon: <I className="h-4 w-4" /> }))} />
        <FacilityForm key={creating} nature={creating} onDone={goBack} onCancel={goBack} />
      </div>
    );

  if (f && editing)
    return (
      <div className="space-y-6">
        <PageHead title={`Edit ${f.code}`} sub={f.partyName} onBack={goBack} />
        <FacilityForm nature={f.nature} facility={f} onDone={goBack} onCancel={goBack} />
      </div>
    );

  if (f) {
    const w = WORDS[f.nature];
    const pct = Math.min(100, Math.floor((loanPaid(f) / Math.max(1, loanTotal(f))) * 100));
    const days = Math.round((Date.parse(f.maturityDate) - Date.parse(todayISO())) / 86400000);
    const interest = loanInterest(f);
    const noted = f.interestAmount === undefined && f.interestRate > 0;
    // Newest first, so walk back from what is left now.
    let owed = loanLeft(f);
    const history = f.events.map((e) => {
      const gave = e.kind === 'Disbursement' || e.kind === 'Transfer';
      const row = { ...e, gave, paid: e.amount + e.interestComponent, balance: owed };
      if (!gave) owed = Math.round((owed + row.paid) * 100) / 100;
      return row;
    });
    return (
      <div className="space-y-5">
        <PageHead
          title={f.partyName}
          onBack={goBack}
          chips={
            <>
              <Badge label={f.nature} tone={TONE[f.nature]} />
              <Badge label={f.status} tone={toneForStatus(f.status)} />
            </>
          }
        >
          <button type="button" className={plainBtn} onClick={() => edit(f.id)}>
            <Icon name="edit" /> Edit
          </button>
          {f.status === 'Active' && (
            <button type="button" className={primaryBtn} onClick={() => setPaying(f)}>
              {w.record}
            </button>
          )}
          <RowMenu label="More actions" items={[{ label: 'Delete', danger: true, onClick: () => void remove(f) }]} />
        </PageHead>
        <Section title={w.info}>
          <Facts
            items={[
              ['Loan ID', f.code],
              [w.party, f.partyName],
              ['Primary Contact', f.contactPhone],
              ['Installment', formatINR(f.installmentAmount || 0)],
              ['Maturity Date', `${formatDisplayDate(f.maturityDate)}${f.status !== 'Active' ? '' : days >= 0 ? ` (${days} days left)` : ` (${-days} days late)`}`],
              ['Interest', noted ? `${f.interestRate}% noted, not added to the balance` : interest ? `${formatINR(interest)}${f.interestRate ? ` (${f.interestRate}% per year)` : ''}` : 'None'],
              [w.amount, formatINR(f.principalAmount)],
              ['Disbursement Date', formatDisplayDate(f.disbursementDate)],
              ['UTR/REF', f.events[f.events.length - 1]?.utr],
              ['Duration', `${f.tenureMonths} Months`],
              [w.from, `${account(f.accountId)}${f.toAccountId ? ` → ${account(f.toAccountId)}` : ''}`],
              ...(f.purpose ? ([['Purpose', f.purpose]] as Array<[string, string]>) : []),
            ]}
          />
        </Section>
        <div className={`${card} p-4`}>
          <div className="mb-2 flex justify-between text-[13px] font-medium">
            <span>Settlement Progress</span>
            <span>
              {pct}% • {formatINR(loanPaid(f))} of {formatINR(loanTotal(f))}
            </span>
          </div>
          <Bar pct={pct} color="#15803d" />
        </div>
        <div className={`grid gap-4 sm:grid-cols-2 ${interest ? 'lg:grid-cols-5' : 'lg:grid-cols-3'}`}>
          <Tile label={w.given} value={formatINR(f.principalAmount)} />
          {interest > 0 && <Tile label="Interest" value={formatINR(interest)} />}
          {interest > 0 && <Tile label="Total (Principal + Interest)" value={formatINR(loanTotal(f))} />}
          <Tile label={w.done} value={formatINR(loanPaid(f))} color="text-[#15803d]" />
          <Tile label={w.left} value={formatINR(loanLeft(f))} color="text-[#b45309]" />
        </div>
        <div className={`${card} overflow-hidden`}>
          <div className="flex items-center justify-between px-4 py-4">
            <h3 className="text-[14px] font-semibold">{w.history}</h3>
            <span className="text-[12px] text-[#475569]">{f.events.length} entries</span>
          </div>
          <PagedTable name="entries" noun="entries" resetKey={String(openId)} heads={['Txn Date & Ref', 'Account', 'Amount', 'Balance Left', 'Remarks', 'Type>']}>
            {history.map((e) => (
              <tr
                key={e.id}
                className={rowCls}
                onClick={() => {
                  goTo('transactions', { kind: 'open', id: e.id });
                }}
              >
                <td className="whitespace-nowrap">
                  <Two a={formatDisplayDate(e.date)} b={e.utr} mono />
                </td>
                <td>{account(e.accountId)}</td>
                <td className="whitespace-nowrap font-medium">{formatINR(e.paid)}</td>
                <td className="whitespace-nowrap">{e.gave ? '—' : formatINR(e.balance)}</td>
                <td className="text-[#475569]">{e.remarks}</td>
                <td className="text-right">
                  <Badge label={e.kind} tone={e.gave ? 'blue' : 'green'} />
                </td>
              </tr>
            ))}
          </PagedTable>
        </div>
        {modal}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <Toolbar label="Search borrow and lend" search={search} onSearch={setSearch}>
        <FilterSelect label="Nature" value={nature} onChange={setNature} options={[['all', 'All Nature'], ['Borrowing', 'Borrowing'], ['Lending', 'Lending'], ['Inter-Company', 'Inter-Company']]} />
        <FilterSelect label="Status" value={status} onChange={setStatus} options={[['all', 'All Status'], ['Active', 'Active'], ['Settled', 'Settled']]} />
        <button type="button" onClick={() => setCreating('Borrowing')} className={primaryBtn}>
          <Plus className="h-4 w-4" /> Create New
        </button>
      </Toolbar>
      <Strip
        items={[
          { label: 'Total Borrowed (Liability)', value: sum('Borrowing'), color: 'text-[#b91c1c]' },
          { label: 'Total Lent (Receivable)', value: sum('Lending'), color: 'text-[#15803d]' },
          { label: 'Internal Company Transfers', value: sum('Inter-Company') },
        ]}
      />
      <PagedTable name="list" noun="records" resetKey={[search, nature, status, state.selectedCompanyId].join('|')}
        className={card}
        heads={['ID', 'Party', 'Nature', 'Total', 'Settled', 'Outstanding', 'Status', 'Action>']}
        empty={!rows.length && (mine.length ? <EmptyState title="Nothing matches" text="Try another search or filter." /> : <EmptyState title="Nothing borrowed or lent yet" text="Record a loan you took, money you lent, or an advance between your companies." action={{ label: 'Create New', onClick: () => setCreating('Borrowing') }} />)}
      >
        {rows.map((x) => (
          <tr key={x.id} onClick={() => setOpenId(x.id)} className={rowCls}>
            <td className="whitespace-nowrap font-medium text-[#004cb6]">{x.code}</td>
            <td>
              <Two a={x.partyName} b={`Matures ${formatDisplayDate(x.maturityDate)}`} />
            </td>
            <td>
              <Badge label={x.nature} tone={TONE[x.nature]} />
            </td>
            <td className="whitespace-nowrap font-medium">
              <Two a={formatINR(loanTotal(x))} b={loanInterest(x) ? `Incl. ${formatINR(loanInterest(x))} interest` : undefined} />
            </td>
            <td className="whitespace-nowrap text-[#15803d]">{formatINR(loanPaid(x))}</td>
            <td className="whitespace-nowrap font-medium">{formatINR(loanLeft(x))}</td>
            <td>
              <Badge label={x.status} tone={x.status === 'Active' ? 'blue' : 'green'} />
            </td>
            <td className="whitespace-nowrap text-right" onClick={(e) => e.stopPropagation()}>
              {x.status === 'Active' && (
                <button type="button" onClick={() => setPaying(x)} className={`${rowBtn} mr-2`}>
                  Record
                </button>
              )}
              <RowMenu label={`Actions for ${x.code}`} items={[{ label: 'View Details', onClick: () => setOpenId(x.id) }, { label: 'Edit', onClick: () => edit(x.id) }, { label: 'Delete', danger: true, onClick: () => void remove(x) }]} />
            </td>
          </tr>
        ))}
      </PagedTable>
      {modal}
    </div>
  );
};
