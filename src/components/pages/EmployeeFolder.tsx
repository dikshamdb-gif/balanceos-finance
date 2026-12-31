import React, { useState } from 'react';
import { Folder as FolderIcon, FolderOpen, Plus } from 'lucide-react';
import { useFinance } from '../../context/FinanceContext';
import { useKept } from '../../context/trail';
import { cashLegs, inPeriod, round2 } from '../../lib/ledger';
import { loanLeft, loanTotal } from '../../lib/loanMath';
import { claimsOf, entriesOf, facilitiesOf, firstDeduction, loansOf, salaryFor, salaryPaid, standing, tabOf, type StaffTab } from '../../lib/staff';
import { placeOf, subOf } from '../../lib/subfolders';
import type { FolderItem, SubFolder, Transaction } from '../../types/finance';
import { currentMonthISO, formatDisplayDate, formatINR, formatMonthLabel } from '../../utils/format';
import { PayBackForm, type StaffKind } from '../forms/StaffForms';
import { Badge, TAG_TONE } from '../ui/Badge';
import { EmptyState, Field, FormFoot, MonthPager, PageHead, PagedTable, RowMenu, SearchBox, Section, Strip, Table, card, plainBtn, primaryBtn, rowBtn, rowCls, useConfirm, usePeriods } from '../ui/Kit';
import { Modal } from '../ui/Modal';

const TABS: Array<{ id: string; label: string; pay?: boolean; add: StaffKind; empty: string }> = [
  { id: 'all', label: 'All', add: 'salary', empty: 'Salary, loans and everything else for this person will show here.' },
  { id: 'salary', label: 'Salary', pay: true, add: 'salary', empty: 'No salary is recorded yet.' },
  { id: 'extra', label: 'Bonus & Extra', pay: true, add: 'extra', empty: 'No bonus or compensation is recorded yet.' },
  { id: 'loan', label: 'Loan', pay: true, add: 'loan', empty: 'No loan was given to this person.' },
  { id: 'borrow', label: 'Borrow', add: 'borrow', empty: 'Nothing was borrowed from this person.' },
  { id: 'claim', label: 'Reimbursement', add: 'claim', empty: 'They have not bought anything for the company with their own money.' },
];
const what = (t: Transaction): string => {
  if (t.paidById) return 'Bought for us';
  if (t.type === 'Reimbursement') return 'Paid back';
  if (t.staffPay) return t.staffPay;
  if (t.type === 'Employee Loan') return t.loanAction === 'recovery' ? (/payroll/i.test(t.channel || '') ? 'EMI from salary' : 'Loan returned') : 'Loan given';
  if (t.type === 'Borrow') return t.facilityAction === 'event' ? 'Borrowed money returned' : 'Borrowed from them';
  if (t.type === 'Lend') return t.facilityAction === 'event' ? 'Loan returned' : 'Loan given';
  return t.type === 'Expense' ? 'Not sorted' : t.type;
};

export const EmployeeFolder: React.FC<{ folder: FolderItem; onEdit: () => void; onDelete: () => void }> = ({ folder, onEdit, onDelete }) => {
  const { state, can, goTo, goBack, updateFolder, removeSalaryStep, saveSub, removeSub } = useFinance();
  const confirm = useConfirm();
  const periods = usePeriods();
  const [picked, setTab] = useKept<string>('folders.staffTab', 'all');
  const [find, setFind] = useKept('folders.find', '');
  const [period, setPeriod] = useKept('folders.period', 'all');
  const [paying, setPaying] = useState<string | null>(null);
  const seesPay = can('employeeLoans');
  const [naming, setNaming] = useState<SubFolder | null>(null);
  const tabs = [...TABS.filter((t) => !t.pay || seesPay), ...(folder.subs || []).map((x) => ({ id: x.id, label: x.name, pay: false, add: 'own' as StaffKind, empty: `Nothing is in ${x.name} yet.` }))];
  const own = folder.subs?.find((x) => x.id === picked);
  const tab = tabs.find((t) => t.id === picked) || tabs[0];

  const say = (t: Transaction) => subOf([folder], t)?.name || what(t);
  const mine = entriesOf(state.transactions, folder.id).filter((t) => seesPay || (tabOf(t) !== 'loan' && !t.staffPay));
  const q = find.trim().toLowerCase();
  const inTime = mine.filter((t) => inPeriod(t.date, period, periods.start));
  const list = inTime.filter((t) => (tab.id === 'all' || placeOf(folder, t) === tab.id) &&
      // Purchases have their own table on that tab, with what is left of each.
      !(tab.id === 'claim' && t.paidById) && (!q || `${t.party} ${t.remarks} ${t.txnCode} ${t.amount} ${say(t)}`.toLowerCase().includes(q)));
  const now = standing(state, folder);
  const month = currentMonthISO();
  const short = formatMonthLabel(month).slice(0, 3);
  const salary = salaryFor(folder, month);
  const paidNow = salaryPaid(state, folder.id, month);
  const paid = (kind: StaffTab) => round2(inTime.filter((t) => tabOf(t) === kind && t.staffPay).reduce((n, t) => n + t.amount, 0));
  const claims = claimsOf(state.transactions, folder.id);
  const loans = loansOf(state, folder);
  const others = [...facilitiesOf(state, folder, 'Lending')];
  const borrowed = facilitiesOf(state, folder, 'Borrowing');
  const unsorted = seesPay ? mine.filter((t) => say(t) === 'Not sorted').length : 0;
  const tag = state.tags.find((t) => t.id === folder.tagId);
  const add = (kind: StaffKind) => goTo('transactions', { kind: 'new', id: `employee:${kind}:${folder.id}${kind === 'own' ? `:${tab.id}` : ''}` });
  /** What is still open in a sub-folder. It stays open until the last rupee is paid back. */
  const factOf = (id: string) => {
    const left = id === 'loan' ? now.owesUs : id === 'borrow' ? now.borrowed : id === 'claim' ? now.claims : 0;
    return left ? `${formatINR(left)} open` : '';
  };
  const dropSub = async (x: SubFolder) => {
    if (await confirm({ title: `Delete the sub-folder "${x.name}"?`, text: 'Only an empty sub-folder can be deleted.', confirmLabel: 'Delete', danger: true })) if (removeSub(folder.id, x.id)) setTab('all');
  };
  const co = state.companies.length > 1 && state.companies.find((c) => c.id === folder.companyId)?.name;
  const accountOf = (t: Transaction) => (t.paidById ? 'Their own money' : state.accounts.find((a) => a.id === t.accountId)?.displayName || '—');
  const toggleLeft = async () => {
    const owed = [now.owesUs && `they owe us ${formatINR(now.owesUs)}`, now.weOwe && `we owe them ${formatINR(now.weOwe)}`].filter(Boolean).join(' and ');
    if (folder.left || (await confirm({ title: `Mark ${folder.name} as left?`, text: `They will not come up in Pay Salaries. Everything recorded stays here.${owed ? ` Still open: ${owed}.` : ''}`, confirmLabel: 'Mark as left' }))) updateFolder(folder.id, { left: !folder.left });
  };
  const loanTable = (rows: Array<{ id: string; code: string; date: string; purpose: string; total: number; left: number; emi: number; from: string; status: string; open: () => void }>, back: string) => (
    <div className={`${card} overflow-hidden`}>
      <Table heads={['Code', 'Given On', 'Purpose', 'Total>', `${back}>`, 'Left>', 'EMI', 'Status']}>
        {rows.map((l) => (
          <tr key={l.id} onClick={l.open} className={rowCls}>
            <td className="whitespace-nowrap font-medium text-[#004cb6]">{l.code}</td>
            <td className="whitespace-nowrap">{formatDisplayDate(l.date)}</td>
            <td className="text-[#475569]">{l.purpose || '—'}</td>
            <td className="whitespace-nowrap text-right">{formatINR(l.total)}</td>
            <td className="whitespace-nowrap text-right text-[#15803d]">{formatINR(round2(l.total - l.left))}</td>
            <td className="whitespace-nowrap text-right font-medium">{formatINR(l.left)}</td>
            <td className="whitespace-nowrap">
              {l.emi ? `${formatINR(l.emi)} a month` : '—'}
              {l.from && <span className="block text-[#64748b]">from {formatMonthLabel(l.from)}</span>}
            </td>
            <td>
              <Badge label={l.left > 0 ? l.status : 'Closed'} tone={l.left > 0 ? 'amber' : 'green'} />
            </td>
          </tr>
        ))}
      </Table>
    </div>
  );
  const facility = (f: (typeof borrowed)[number]) => ({ id: f.id, code: f.code, date: f.disbursementDate, purpose: f.purpose, total: loanTotal(f), left: loanLeft(f), emi: f.installmentAmount, from: '', status: f.status as string, open: () => goTo('borrow-lend', { kind: 'open', id: f.id }) });

  return (
    <div className="space-y-5">
      <PageHead
        title={folder.name}
        sub={[co, folder.description].filter(Boolean).join(' • ')}
        onBack={goBack}
        chips={
          <>
            {tag && <Badge label={tag.name} tone={TAG_TONE[tag.color]} />}
            {folder.left && <Badge label="Left" tone="slate" />}
          </>
        }
      >
        <SearchBox label="Search this folder" value={find} onChange={setFind} />
        <MonthPager value={period} onChange={setPeriod} />
        <button type="button" onClick={() => add(seesPay || !tab.pay ? (tab.id === 'all' && !seesPay ? 'claim' : tab.add) : 'claim')} className={primaryBtn}>
          <Plus className="h-4 w-4" /> Add Entry
        </button>
        <RowMenu label="More actions" items={[{ label: 'Edit', onClick: onEdit }, seesPay && { label: 'Change Salary', onClick: () => add('raise') }, { label: folder.left ? 'Mark as Working' : 'Mark as Left', onClick: () => void toggleLeft() }, { label: 'Delete', danger: true, onClick: onDelete }]} />
      </PageHead>
      <Strip
        items={[
          ...(seesPay
            ? [
                { label: 'Salary', value: salary ? formatINR(salary) : 'Not set', note: folder.left || !salary ? undefined : paidNow >= salary ? `${short} paid` : paidNow ? `${short} part paid` : `${short} not paid` },
                { label: 'Salary Paid', value: formatINR(paid('salary')) },
                { label: 'Bonus & Extra Paid', value: formatINR(paid('extra')) },
                { label: `${folder.name.split(' ')[0]} Owes Us`, value: formatINR(now.owesUs), color: now.owesUs ? 'text-[#b45309]' : '' },
              ]
            : []),
          { label: `We Owe ${folder.name.split(' ')[0]}`, value: formatINR(now.weOwe), color: now.weOwe ? 'text-[#b91c1c]' : '' },
        ]}
      />
      <div role="group" aria-label="Sub-folders" className="grid grid-cols-2 gap-3 sm:grid-cols-[repeat(auto-fill,minmax(168px,1fr))]">
        {tabs.map((t) => {
          const n = t.id === 'all' ? inTime.length : inTime.filter((x) => placeOf(folder, x) === t.id).length;
          const on = t.id === tab.id;
          const fact = factOf(t.id);
          return (
            <button key={t.id} type="button" aria-pressed={on} onClick={() => setTab(t.id)} className={`min-w-0 rounded-[8px] border px-3 py-3 text-left ${on ? 'border-[#0b63e5] bg-[#eff6ff]' : 'border-[#e2e8f0] bg-white hover:bg-[#f8fafc]'}`}>
              <span className={`flex items-center gap-2 text-[13px] font-semibold ${on ? 'text-[#004cb6]' : ''}`}>
                {on ? <FolderOpen className="h-4 w-4 shrink-0" /> : <FolderIcon className="h-4 w-4 shrink-0 text-[#64748b]" />}
                <span className="truncate">{t.label}</span>
              </span>
              <span className={`mt-1 block truncate text-[12px] ${fact ? 'font-medium text-[#92400e]' : 'text-[#64748b]'}`}>{fact || (n ? `${n} ${n > 1 ? 'entries' : 'entry'}` : 'Empty')}</span>
            </button>
          );
        })}
        {can('transactions') && (
          <button type="button" onClick={() => setNaming({ id: '', name: '' })} className="flex items-center justify-center gap-2 rounded-[8px] border border-dashed border-[#94a3b8] px-3 py-3 text-[13px] font-medium text-[#004cb6] hover:bg-[#eff6ff]">
            <Plus className="h-4 w-4" /> New Sub-folder
          </button>
        )}
      </div>
      <div className="flex min-h-[32px] items-center gap-2">
        <h3 className="text-[14px] font-semibold">
          <span className="font-medium text-[#64748b]">{folder.name} – </span>
          {tab.id === 'all' ? 'All entries' : tab.label}
        </h3>
        {own && can('transactions') && <RowMenu label="Sub-folder actions" items={[{ label: 'Rename', onClick: () => setNaming(own) }, { label: 'Delete', danger: true, onClick: () => void dropSub(own) }]} />}
      </div>
      {tab.id === 'all' && unsorted > 0 && (
        <p className="rounded-[8px] border border-[#fde68a] bg-[#fffbeb] px-3 py-2 text-[12px] text-[#92400e]">
          {unsorted} {unsorted > 1 ? 'entries are' : 'entry is'} not sorted yet. Open one, press Edit and choose its sub-folder. Nothing changes in the bank.
        </p>
      )}
      {tab.id === 'salary' && (
        <Section
          title="Salary History"
          right={
            <button type="button" onClick={() => add('raise')} className={plainBtn}>
              Change Salary
            </button>
          }
        >
          {folder.salaries?.length ? (
            <ul className="divide-y divide-[#e2e8f0] text-[13px]">
              {[...folder.salaries].reverse().map((s) => (
                <li key={s.from} className="flex items-center justify-between gap-3 py-2">
                  <span>
                    <b className="font-medium">{formatINR(s.amount)} a month</b> <span className="text-[#64748b]">from {formatMonthLabel(s.from)}{s.note && `, ${s.note}`}</span>
                  </span>
                  <button
                    type="button"
                    className="text-[12px] text-[#64748b] hover:text-[#b91c1c]"
                    onClick={async () => {
                      if (await confirm({ title: `Remove the salary from ${formatMonthLabel(s.from)}?`, text: 'Salaries already paid stay as they are.', confirmLabel: 'Remove', danger: true })) removeSalaryStep(folder.id, s.from);
                    }}
                  >
                    Remove
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-[13px] text-[#64748b]">No monthly salary is set. It is set by itself when you pay the first salary.</p>
          )}
        </Section>
      )}
      {tab.id === 'loan' && loans.length + others.length > 0 && loanTable([...loans.map((l) => ({ id: l.id, code: l.code, date: l.disbursementDate, purpose: l.purpose, total: loanTotal(l), left: loanLeft(l), emi: l.installmentAmount, from: /payroll/i.test(l.recoveryMode) ? firstDeduction(l) : '', status: l.status as string, open: () => goTo('employee-loans', { kind: 'open', id: l.id }) })), ...others.map(facility)], 'Recovered')}
      {tab.id === 'borrow' && borrowed.length > 0 && loanTable(borrowed.map(facility), 'Returned')}
      {tab.id === 'claim' && claims.length > 0 && (
        <div className={`${card} overflow-hidden`}>
          <Table heads={['Bought On', 'What', 'Approved By', 'Amount>', 'Paid Back>', 'Left>', 'Status', 'Action>']}>
            {claims.map((c) => (
              <tr key={c.t.id} onClick={() => goTo('transactions', { kind: 'open', id: c.t.id })} className={rowCls}>
                <td className="whitespace-nowrap">{formatDisplayDate(c.t.date)}</td>
                <td>
                  <p className="font-medium">{c.t.party}</p>
                  <p className="mt-0.5 text-[#64748b]">{c.t.remarks}</p>
                </td>
                <td className="text-[#475569]">{c.t.approvedBy || '—'}</td>
                <td className="whitespace-nowrap text-right">{formatINR(c.t.amount)}</td>
                <td className="whitespace-nowrap text-right text-[#15803d]">{formatINR(c.paid)}</td>
                <td className="whitespace-nowrap text-right font-medium">{formatINR(c.left)}</td>
                <td>
                  <Badge label={c.left <= 0 ? 'Paid back' : c.paid ? 'Part paid' : 'Open'} tone={c.left > 0 ? 'amber' : 'green'} />
                </td>
                <td className="text-right" onClick={(e) => e.stopPropagation()}>
                  {c.left > 0 ? (
                    <button type="button" className={rowBtn} onClick={() => setPaying(c.t.id)}>
                      Pay Back
                    </button>
                  ) : (
                    '—'
                  )}
                </td>
              </tr>
            ))}
          </Table>
        </div>
      )}
      {!(tab.id === 'claim' && claims.length > 0 && !list.length) && <PagedTable name="entries" noun="entries" resetKey={[folder.id, tab.id, find, period].join('|')} className={card} heads={['Transaction Date', 'What', 'Details', 'Account', 'Amount>']} empty={!list.length && <EmptyState title="No entries here" text={q || period !== 'all' ? 'Try another search or period.' : tab.empty} />}>
        {list.map((t) => {
          const way = cashLegs(t)[0]?.direction;
          const kept = Boolean(t.payId && t.loanAction === 'recovery');
          return (
            <tr key={t.id} onClick={() => goTo('transactions', { kind: 'open', id: t.id })} className={rowCls}>
              <td className="whitespace-nowrap">{formatDisplayDate(t.date)}</td>
              <td className="whitespace-nowrap font-medium">
                {say(t)}
                {t.staffPay === 'Salary' && t.staffMonth && <span className="block font-normal text-[#64748b]">{formatMonthLabel(t.staffMonth)}</span>}
              </td>
              <td className="text-[#475569]">
                {t.paidById && <span className="font-medium text-[#0f172a]">{t.party}. </span>}
                {t.remarks}
              </td>
              <td className="text-[#475569]">{accountOf(t)}</td>
              <td className={`whitespace-nowrap text-right font-medium ${kept || !way ? '' : way === 'in' ? 'text-[#15803d]' : 'text-[#b91c1c]'}`}>
                {!kept && way ? (way === 'in' ? '+ ' : '− ') : ''}
                {formatINR(t.amount)}
              </td>
            </tr>
          );
        })}
      </PagedTable>}
      <Modal open={naming !== null} onClose={() => setNaming(null)} title={naming?.id ? 'Rename Sub-folder' : `New Sub-folder for ${folder.name}`} maxWidthClass="max-w-[480px]">
        {naming && (
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              if (saveSub(folder.id, naming.name, naming.id || undefined)) setNaming(null);
            }}
          >
            <Field label="Name" hint="Entries here count as a normal expense. Salary, loan, borrow and reimbursement already have their own.">
              <input required autoFocus placeholder="For example: Travel" value={naming.name} onChange={(e) => setNaming({ ...naming, name: e.target.value })} />
            </Field>
            <FormFoot onCancel={() => setNaming(null)} />
          </form>
        )}
      </Modal>
      <Modal open={paying !== null} onClose={() => setPaying(null)} title={`Pay Back ${folder.name}`} maxWidthClass="max-w-[640px]">
        {paying && <PayBackForm who={folder} claimId={paying} onDone={() => setPaying(null)} onCancel={() => setPaying(null)} />}
      </Modal>
    </div>
  );
};
