import React, { useState } from 'react';
import { Plus } from 'lucide-react';
import { useFinance } from '../../context/FinanceContext';
import { useKept } from '../../context/trail';
import { cashLegs, inPeriod, round2 } from '../../lib/ledger';
import { loanLeft } from '../../lib/loanMath';
import { bookOf } from '../../lib/folderBook';
import { claimLeft, entriesOf, facilitiesOf, loansOf, salaryFor, salaryPaid, standing } from '../../lib/staff';
import { USUAL, placeOf, subOf, type EntryKind } from '../../lib/subfolders';
import type { FolderItem, SubFolder, Transaction } from '../../types/finance';
import { currentMonthISO, formatDisplayDate, formatINR, formatMonthLabel } from '../../utils/format';
import { StaffDialog, type StaffStart } from '../forms/StaffDialog';
import { RaiseForm } from '../forms/StaffForms';
import { Badge, TAG_TONE } from '../ui/Badge';
import { Icon } from '../ui/Icon';
import { EmptyState, Field, FormFoot, MonthPager, PageHead, PagedTable, RowMenu, SearchBox, UnderTabs, card, plainBtn, primaryBtn, rowBtn, rowCls, useConfirm, usePeriods } from '../ui/Kit';
import { Modal } from '../ui/Modal';

const EMPTY: Record<string, string> = {
  all: 'Salary, loans and everything else for this person will show here.',
  salary: 'No salary or bonus is recorded yet.',
  loan: 'No loan was given to this person.',
  lend: 'Nothing was lent to this person.',
  borrow: 'Nothing was borrowed from this person.',
  claim: 'They have not bought anything for the company with their own money.',
};
/** Tabs about pay, for roles that may see it. */
const PAY = ['salary', 'loan'];
const what = (t: Transaction): string => {
  if (t.paidById) return 'Reimbursement';
  if (t.type === 'Reimbursement') return 'Reimbursement Paid';
  if (t.staffPay) return t.staffPay;
  if (t.type === 'Employee Loan') return t.loanAction === 'recovery' ? 'Loan Recovery' : 'Loan Given';
  if (t.type === 'Borrow') return t.facilityAction === 'event' ? 'Borrow Returned' : 'Borrow';
  if (t.type === 'Lend') return t.facilityAction === 'event' ? 'Lend Returned' : 'Lend';
  return t.type === 'Expense' ? 'Not sorted' : t.type;
};

interface Figure {
  label: string;
  value: string;
  note?: string;
  color?: string;
}
const Tile: React.FC<Figure> = ({ label, value, note, color = 'text-[#0f172a]' }) => (
  <div className={`${card} min-w-0 p-4`}>
    <p className="truncate text-[12px] font-medium text-[#475569]">{label}</p>
    <p className={`mt-1 whitespace-nowrap text-[20px] font-semibold leading-[28px] tabular-nums ${color}`}>{value}</p>
    <p className="min-h-[17px] text-[11px] text-[#64748b]">{note}</p>
  </div>
);

/** Each change to the monthly salary, newest first. */
const SalaryHistory: React.FC<{ folder: FolderItem }> = ({ folder }) => {
  const { removeSalaryStep } = useFinance();
  if (!folder.salaries?.length) return null;
  return (
    <div className="mt-5 border-t border-[#e2e8f0] pt-4">
      <h3 className="text-[13px] font-semibold">Salary History</h3>
      <ul className="mt-1 divide-y divide-[#e2e8f0] text-[13px]">
        {[...folder.salaries].reverse().map((s) => (
          <li key={s.from} className="flex items-center justify-between gap-3 py-2">
            <span>
              <b className="font-medium">{formatINR(s.amount)} a month</b>{' '}
              <span className="text-[#64748b]">
                from {formatMonthLabel(s.from)}
                {s.note && `, ${s.note}`}
              </span>
            </span>
            <button type="button" className="text-[12px] text-[#64748b] hover:text-[#b91c1c]" onClick={() => removeSalaryStep(folder.id, s.from)}>
              Remove
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
};

export const EmployeeFolder: React.FC<{ folder: FolderItem; onEdit: () => void; onDelete: () => void }> = ({ folder, onEdit, onDelete }) => {
  const { state, can, goTo, goBack, updateFolder, saveSub, removeSub } = useFinance();
  const confirm = useConfirm();
  const periods = usePeriods();
  const [picked, setTab] = useKept<string>('folders.staffTab', 'all');
  const [find, setFind] = useKept('folders.find', '');
  const [period, setPeriod] = useKept('folders.period', 'all');
  const [entry, setEntry] = useState<StaffStart | null>(null);
  const [naming, setNaming] = useState<SubFolder | null>(null);
  const [raising, setRaising] = useState(false);
  const seesPay = can('employeeLoans');
  const own = folder.subs?.find((x) => x.id === picked);
  const lent = facilitiesOf(state, folder, 'Lending');
  // Lending has its own place, shown when it is allowed or was used before.
  const lends = !state.loanPolicy.employeeLoanOnly || lent.length > 0;
  const tabs = [{ id: 'all', name: 'All Transactions' }, ...USUAL.filter((x) => (seesPay || !PAY.includes(x.id)) && (x.id !== 'lend' || lends)), ...(folder.subs || [])];
  const tab = tabs.find((x) => x.id === picked) || tabs[0];

  const say = (t: Transaction) => subOf([folder], t)?.name || what(t);
  const mine = entriesOf(state.transactions, folder.id).filter((t) => seesPay || !PAY.includes(placeOf(folder, t)));
  const inTime = mine.filter((t) => inPeriod(t.date, period, periods.start));
  const q = find.trim().toLowerCase();
  const list = inTime.filter((t) => (tab.id === 'all' || placeOf(folder, t) === tab.id) && (!q || `${t.party} ${t.remarks} ${t.txnCode} ${t.amount} ${say(t)}`.toLowerCase().includes(q)));
  const sum = (...kinds: string[]) => formatINR(round2(inTime.filter((t) => kinds.includes(what(t))).reduce((n, t) => n + t.amount, 0)));

  const now = standing(state, folder);
  const month = currentMonthISO();
  const salary = salaryFor(folder, month);
  const paidNow = salaryPaid(state, folder.id, month);
  const unsorted = seesPay ? mine.filter((t) => say(t) === 'Not sorted').length : 0;
  const tag = state.tags.find((t) => t.id === folder.tagId);
  const co = state.companies.length > 1 && state.companies.find((c) => c.id === folder.companyId)?.name;
  /** The loans behind the entries of this tab, with what is left of each. */
  const records =
    tab.id === 'loan'
      ? loansOf(state, folder).map((l) => ({ id: l.id, code: l.code, left: loanLeft(l), page: 'employee-loans' as const }))
      : tab.id === 'borrow' || tab.id === 'lend'
        ? (tab.id === 'lend' ? lent : facilitiesOf(state, folder, 'Borrowing')).map((x) => ({ id: x.id, code: x.code, left: loanLeft(x), page: 'borrow-lend' as const }))
        : [];
  const claims = tab.id === 'claim';

  /* The figures above the tabs are those of the open subfolder. Balances are as of today, whatever month is chosen. */
  const who = folder.name.trim().split(/\s+/)[0];
  const RED = 'text-[#b91c1c]';
  const GREEN = 'text-[#15803d]';
  const loan = bookOf(state, folder, 'loan');
  const lend = bookOf(state, folder, 'lend');
  const borrow = bookOf(state, folder, 'borrow');
  const claim = bookOf(state, folder, 'claim');
  const book = tab.id === 'loan' ? loan : tab.id === 'lend' ? lend : tab.id === 'borrow' ? borrow : claims ? claim : undefined;
  const past = (n: number) => (n ? `${n} closed` : undefined);
  const extra = (n: number) => (n > 0 ? `With ${formatINR(n)} interest` : undefined);
  const owed = (b: typeof loan, text: string) => (b.left > 0 ? text : b.given > 0 ? 'Clear' : undefined);
  const both = (b: typeof loan, gave: string, got: string) => (b.given > 0 ? `${gave} ${formatINR(b.given)} • ${got} ${formatINR(b.back)}` : undefined);
  const thisMonth = folder.left || !salary ? undefined : `${formatMonthLabel(month)}: ${paidNow >= salary ? 'paid' : paidNow ? `${formatINR(round2(salary - paidNow))} left` : 'not paid'}`;
  const figures: Figure[] =
    tab.id === 'loan'
      ? [
          { label: 'Active Loans', value: String(loan.active), note: past(loan.closed) },
          { label: 'Total Given', value: formatINR(loan.given), note: extra(loan.interest), color: RED },
          { label: 'Recovered', value: formatINR(loan.back), color: GREEN },
          { label: 'Outstanding', value: formatINR(loan.left), note: owed(loan, `${who} has to return`) },
        ]
      : tab.id === 'lend'
        ? [
            { label: 'Active Lendings', value: String(lend.active), note: past(lend.closed) },
            { label: 'Total Lent', value: formatINR(lend.given), note: extra(lend.interest), color: RED },
            { label: 'Returned', value: formatINR(lend.back), color: GREEN },
            { label: 'Outstanding', value: formatINR(lend.left), note: owed(lend, `${who} has to return`) },
          ]
      : tab.id === 'borrow'
        ? [
            { label: 'Active Borrowings', value: String(borrow.active), note: past(borrow.closed) },
            { label: 'Total Borrowed', value: formatINR(borrow.given), note: extra(borrow.interest), color: GREEN },
            { label: 'Returned', value: formatINR(borrow.back), color: RED },
            { label: 'Balance', value: formatINR(borrow.left), note: owed(borrow, `We have to return to ${who}`) },
          ]
        : claims
          ? [
              { label: 'Open Claims', value: String(claim.active), note: past(claim.closed) },
              { label: `Spent by ${who}`, value: formatINR(claim.given) },
              { label: 'Paid Back', value: formatINR(claim.back), color: RED },
              { label: 'To Pay', value: formatINR(claim.left), note: owed(claim, `We have to pay ${who}`) },
            ]
          : tab.id === 'salary'
            ? [
                { label: 'Monthly Salary', value: formatINR(salary), note: thisMonth },
                { label: 'Salary Paid', value: sum('Salary'), color: RED },
                { label: 'Bonus', value: sum('Bonus'), color: RED },
                { label: 'Compensation', value: sum('Compensation'), color: RED },
              ]
            : own
              ? [
                  { label: 'Total Spent', value: formatINR(round2(inTime.filter((t) => placeOf(folder, t) === own.id).reduce((n, t) => n + t.amount, 0))), color: RED },
                  { label: 'GST in It', value: formatINR(round2(inTime.filter((t) => placeOf(folder, t) === own.id).reduce((n, t) => n + (t.gstAmount || 0), 0))) },
                  { label: 'Entries', value: String(inTime.filter((t) => placeOf(folder, t) === own.id).length) },
                ]
              : [
                  ...(seesPay
                    ? [
                        { label: 'Salary Paid', value: sum('Salary'), note: thisMonth },
                        { label: 'Loan Outstanding', value: formatINR(loan.left), note: both(loan, 'Given', 'Recovered') },
                      ]
                    : []),
                  ...(lends ? [{ label: 'Lend Outstanding', value: formatINR(lend.left), note: both(lend, 'Lent', 'Returned') }] : []),
                  { label: 'Borrow Balance', value: formatINR(borrow.left), note: both(borrow, 'Taken', 'Returned') },
                  { label: 'Reimbursement to Pay', value: formatINR(claim.left), note: both(claim, 'Spent', 'Paid') },
                ];

  const toggleLeft = async () => {
    const owed = [now.owesUs && `they owe us ${formatINR(now.owesUs)}`, now.weOwe && `we owe them ${formatINR(now.weOwe)}`].filter(Boolean).join(' and ');
    if (folder.left || (await confirm({ title: `Mark ${folder.name} as left?`, text: `They will not come up in Pay Salaries. Everything recorded stays here.${owed ? ` Still open: ${owed}.` : ''}`, confirmLabel: 'Mark as left' }))) updateFolder(folder.id, { left: !folder.left });
  };
  const dropSub = async (x: SubFolder) => {
    if (await confirm({ title: `Delete the subfolder "${x.name}"?`, text: 'Only an empty subfolder can be deleted.', confirmLabel: 'Delete', danger: true })) if (removeSub(folder.id, x.id)) setTab('all');
  };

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
        {can('transactions') && (
          <button type="button" onClick={() => setNaming({ id: '', name: '' })} className={plainBtn}>
            <Plus className="h-4 w-4" /> Add Subfolder
          </button>
        )}
        <button type="button" onClick={() => setEntry(own ? { kind: 'own', subId: own.id } : tab.id === 'all' ? {} : { kind: tab.id as EntryKind })} className={primaryBtn}>
          <Plus className="h-4 w-4" /> Add Entry
        </button>
        <RowMenu label="More actions" items={[{ label: 'Edit', onClick: onEdit }, seesPay && { label: 'Change Salary', onClick: () => setRaising(true) }, { label: folder.left ? 'Mark as Working' : 'Mark as Left', onClick: () => void toggleLeft() }, { label: 'Delete', danger: true, onClick: onDelete }]} />
      </PageHead>

      <div className={`grid grid-cols-2 gap-4 ${figures.length > 4 ? 'md:grid-cols-3 xl:grid-cols-5' : 'lg:grid-cols-4'}`}>
        {figures.map((x) => (
          <Tile key={x.label} {...x} />
        ))}
      </div>

      <UnderTabs label="Subfolders" value={tab.id} onChange={setTab} options={tabs.map((x) => ({ id: x.id, label: x.name }))} />

      {tab.id === 'all' && unsorted > 0 && (
        <p className="rounded-[8px] border border-[#fde68a] bg-[#fffbeb] px-3 py-2 text-[12px] text-[#92400e]">
          {unsorted} {unsorted > 1 ? 'entries are' : 'entry is'} not sorted yet. Open one, press Edit and choose its subfolder. Nothing changes in the bank.
        </p>
      )}

      <div>
        <div className="mb-3 flex min-h-[28px] flex-wrap items-center gap-x-4 gap-y-1">
          <h3 className="text-[14px] font-semibold">{tab.id === 'all' ? 'Transactions' : tab.name}</h3>
          {own && can('transactions') && <RowMenu label="Subfolder actions" items={[{ label: 'Rename', onClick: () => setNaming(own) }, { label: 'Delete', danger: true, onClick: () => void dropSub(own) }]} />}
          {records.map((r) => (
            <button key={r.id} type="button" onClick={() => goTo(r.page, { kind: 'open', id: r.id })} className="text-[13px] text-[#475569] hover:underline">
              <span className="font-medium text-[#004cb6]">{r.code}</span> {r.left > 0 ? `${formatINR(r.left)} left` : 'Closed'}
            </button>
          ))}
        </div>
        <PagedTable
          name="entries"
          noun="entries"
          resetKey={[folder.id, tab.id, find, period].join('|')}
          className={card}
          heads={['Transaction Date', 'Type', 'Paid Amount>', ...(book ? ['Balance Left>'] : ['Inclusive GST>', 'GST Amount>']), 'Narration / Notes', ...(claims ? ['Status'] : []), 'Attachments>', ...(claims ? ['Action>'] : [])]}
          empty={!list.length && <EmptyState title="No entries here" text={q || period !== 'all' ? 'Try another search or period.' : EMPTY[tab.id] || `Nothing is in ${tab.name} yet.`} />}
        >
          {list.map((t) => {
            // An EMI kept back from a salary never went through the bank by itself.
            const way = t.payId && t.loanAction === 'recovery' ? undefined : cashLegs(t)[0]?.direction;
            const left = t.paidById ? claimLeft(state.transactions, t.id) : 0;
            return (
              <tr key={t.id} onClick={() => goTo('transactions', { kind: 'open', id: t.id })} className={rowCls}>
                <td className="whitespace-nowrap">{formatDisplayDate(t.date)}</td>
                <td className="whitespace-nowrap font-medium">
                  {say(t)}
                  {t.staffPay === 'Salary' && t.staffMonth && <span className="font-normal text-[#64748b]"> {formatMonthLabel(t.staffMonth)}</span>}
                </td>
                <td className={`whitespace-nowrap text-right font-medium ${!way ? '' : way === 'in' ? 'text-[#15803d]' : 'text-[#b91c1c]'}`}>
                  {way && (way === 'in' ? '+ ' : '− ')}
                  {formatINR(t.amount)}
                </td>
                {book ? (
                  <td className="whitespace-nowrap text-right font-medium">{book.after.has(t.id) ? formatINR(book.after.get(t.id)!) : '—'}</td>
                ) : (
                  <>
                    <td className="text-right">{t.gstAmount ? `${t.gstRate}%` : '—'}</td>
                    <td className="whitespace-nowrap text-right">{t.gstAmount ? formatINR(t.gstAmount) : '—'}</td>
                  </>
                )}
                <td className="text-[#475569]">
                  {t.paidById && <span className="font-medium text-[#0f172a]">{t.party}. </span>}
                  {t.remarks}
                </td>
                {claims && (
                  <td className="whitespace-nowrap">
                    {t.paidById && <Badge label={left <= 0 ? 'Paid back' : left < t.amount ? 'Part paid' : 'Open'} tone={left > 0 ? 'amber' : 'green'} />}
                    {left > 0 && left < t.amount && <span className="ml-2 text-[#64748b]">{formatINR(left)} left</span>}
                  </td>
                )}
                <td className="text-right">{t.attachmentName ? <Icon name="attachment" className="text-[#004cb6]" /> : '—'}</td>
                {claims && (
                  <td className="text-right" onClick={(e) => e.stopPropagation()}>
                    {left > 0 && can('transactions') && (
                      <button type="button" className={rowBtn} onClick={() => setEntry({ kind: 'payback', claimId: t.id })}>
                        Pay Back
                      </button>
                    )}
                  </td>
                )}
              </tr>
            );
          })}
        </PagedTable>
      </div>

      <StaffDialog folder={entry ? folder : undefined} start={entry || undefined} onClose={() => setEntry(null)} />
      <Modal open={naming !== null} onClose={() => setNaming(null)} title={naming?.id ? 'Rename Subfolder' : 'Add Subfolder'} maxWidthClass="max-w-[440px]">
        {naming && (
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              if (saveSub(folder.id, naming.name, naming.id || undefined)) setNaming(null);
            }}
          >
            <Field label="Name">
              <input required autoFocus placeholder="Enter name here" value={naming.name} onChange={(e) => setNaming({ ...naming, name: e.target.value })} />
            </Field>
            <FormFoot onCancel={() => setNaming(null)} />
          </form>
        )}
      </Modal>
      <Modal open={raising} onClose={() => setRaising(false)} title="Change Salary">
        {raising && (
          <>
            <RaiseForm who={folder} onDone={() => setRaising(false)} onCancel={() => setRaising(false)} />
            <SalaryHistory folder={folder} />
          </>
        )}
      </Modal>
    </div>
  );
};
