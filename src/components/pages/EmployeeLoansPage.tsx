import React, { useEffect, useMemo, useState } from 'react';
import { Plus } from 'lucide-react';
import { useFinance } from '../../context/FinanceContext';
import { useKept } from '../../context/trail';
import type { EmployeeLoan } from '../../types/finance';
import { loanInterest, loanLeft, loanTotal } from '../../lib/loanMath';
import { firstDeduction } from '../../lib/staff';
import { formatDisplayDate, formatINR, formatMonthLabel } from '../../utils/format';
import { EmployeeLoanForm, RecoveryForm } from '../forms/Forms';
import { Badge } from '../ui/Badge';
import { EmptyState, Facts, FilterSelect, PageHead, RowMenu, SearchBox, Section, Segmented, PagedTable, Strip, Toolbar, Two, card, plainBtn, primaryBtn, rowBtn, rowCls, useConfirm, useCompanySwitch } from '../ui/Kit';
import { Icon } from '../ui/Icon';
import { Modal } from '../ui/Modal';

const tone = (s: string) => (s === 'Active' ? 'blue' : 'green');

export const EmployeeLoansPage: React.FC = () => {
  const { state, deleteEmployeeLoan, here, goTo, goBack, showList } = useFinance();
  const confirm = useConfirm();
  const [search, setSearch] = useKept('employee-loans.search', '');
  const [find, setFind] = useKept('employee-loans.find', '');
  const [status, setStatus] = useKept('employee-loans.status', 'all');
  const openId = here.view && here.view.kind !== 'new' ? here.view.id : null;
  const setOpenId = (id: string) => goTo('employee-loans', { kind: 'open', id });
  const editing = here.view?.kind === 'edit';
  const adding = here.view?.kind === 'new' ? (here.view.id as 'new' | 'existing') : null;
  const setAdding = (id: 'new' | 'existing') => goTo('employee-loans', { kind: 'new', id });
  const [paying, setPaying] = useState<EmployeeLoan | null>(null);

  const mine = useMemo(() => state.employeeLoans.filter((l) => state.selectedCompanyId === 'all' || l.companyId === state.selectedCompanyId), [state.employeeLoans, state.selectedCompanyId]);
  const q = search.trim().toLowerCase();
  const rows = mine.filter((l) => (status === 'all' || l.status === status) && (!q || `${l.code} ${l.employeeName} ${l.department}`.toLowerCase().includes(q)));
  const given = mine.reduce((n, l) => n + l.principalAmount, 0);
  const due = mine.reduce((n, l) => n + loanLeft(l), 0);
  const got = mine.reduce((n, l) => n + l.recoveredAmount, 0);
  const l = state.employeeLoans.find((x) => x.id === openId);
  useCompanySwitch(l && [l.companyId], showList);
  const account = (id?: string) => state.accounts.find((a) => a.id === id)?.displayName;
  const remove = async (x: EmployeeLoan) => {
    if (await confirm({ title: `Delete ${x.code}?`, text: `${x.employeeName}'s loan and all its entries go, and account balances are put back. It can not be undone.`, confirmLabel: 'Delete loan', danger: true })) if (deleteEmployeeLoan(x.id) && l) goBack();
  };
  const modal = (
    <Modal open={paying !== null} onClose={() => setPaying(null)} title="Record Repayment" subtitle={paying ? `${paying.code} • ${paying.employeeName}` : undefined}>
      {paying && <RecoveryForm loan={paying} onDone={() => setPaying(null)} onCancel={() => setPaying(null)} />}
    </Modal>
  );

  if (adding)
    return (
      <div className="space-y-6">
        <PageHead title={adding === 'new' ? 'New Loan' : 'Already Disbursed Loan'} onBack={goBack} />
        <Segmented
          label="Loan type"
          value={adding}
          onChange={(v) => setAdding(v as 'new' | 'existing')}
          options={[
            { id: 'new', label: 'New Loan' },
            { id: 'existing', label: 'Already disbursed loan' },
          ]}
        />
        <EmployeeLoanForm key={adding} existing={adding === 'existing'} onDone={goBack} onCancel={goBack} />
      </div>
    );

  if (l && editing)
    return (
      <div className="space-y-6">
        <PageHead title={`Edit ${l.code}`} sub={l.employeeName} onBack={goBack} />
        <EmployeeLoanForm loan={l} existing={!state.transactions.some((t) => t.loanId === l.id && t.loanAction === 'disburse')} onDone={goBack} onCancel={goBack} />
      </div>
    );

  if (l) {
    const w = find.trim().toLowerCase();
    const interest = loanInterest(l);
    const noted = l.interestAmount === undefined && l.interestRate > 0;
    let owed = loanLeft(l);
    const history = l.events.map((e) => {
      const balance = owed;
      owed = Math.round((owed + e.amount) * 100) / 100;
      return { ...e, balance };
    });
    const events = history.filter((e) => !w || `${e.channel} ${e.utr} ${e.remarks} ${e.amount}`.toLowerCase().includes(w));
    return (
      <div className="space-y-5">
        <PageHead title={l.employeeName} onBack={goBack} chips={<Badge label={l.status} tone={tone(l.status)} />}>
          <SearchBox label="Search repayments" value={find} onChange={setFind} />
          <button type="button" className={plainBtn} onClick={() => goTo('employee-loans', { kind: 'edit', id: l.id })}>
            <Icon name="edit" /> Edit
          </button>
          {l.status === 'Active' && (
            <button type="button" className={primaryBtn} onClick={() => setPaying(l)}>
              Record Repayment
            </button>
          )}
          <RowMenu label="More actions" items={[{ label: 'Delete', danger: true, onClick: () => void remove(l) }]} />
        </PageHead>
        <Section>
          <Facts
            cols="sm:grid-cols-2 lg:grid-cols-3"
            items={[
              ['Loan ID', l.code],
              ['Monthly Installment (EMI)', formatINR(l.installmentAmount)],
              ...(/payroll/i.test(l.recoveryMode) ? ([['Cut From Salary Starting', formatMonthLabel(firstDeduction(l))]] as Array<[string, string]>) : []),
              ['Recovery Mode', l.recoveryMode],
              ['Disbursement Date', formatDisplayDate(l.disbursementDate)],
              ['Expected Closure', formatDisplayDate(l.expectedClosureDate)],
              ['Disbursed From', account(l.disbursementAccountId)],
              ['Interest', noted ? `${l.interestRate}% noted, not added to the balance` : interest ? `${formatINR(interest)}${l.interestRate ? ` (${l.interestRate}% per year)` : ''}` : 'None'],
              ['Tenure', `${l.tenureMonths} Months`],
              ['Purpose', l.purpose],
            ]}
          />
        </Section>
        <Strip
          items={[
            { label: 'Disbursed Principal', value: formatINR(l.principalAmount) },
            ...(interest
              ? [
                  { label: 'Interest', value: formatINR(interest) },
                  { label: 'Total (Principal + Interest)', value: formatINR(loanTotal(l)) },
                ]
              : []),
            { label: 'Amount Recovered', value: formatINR(l.recoveredAmount), color: 'text-[#15803d]' },
            { label: 'Outstanding Balance', value: formatINR(loanLeft(l)), color: 'text-[#b45309]' },
          ]}
        />
        <div className={`${card} overflow-hidden`}>
          <h3 className="px-4 py-4 text-[14px] font-semibold">Repayment History & Payroll Recovery</h3>
          <PagedTable name="entries" noun="entries" resetKey={`${l.id}|${find}`} heads={['Txn Date & Ref', 'Channel', 'Account', 'Remarks', 'Balance Left', 'Amount>']} empty={!events.length && !l.openingRecovered && <EmptyState title="No repayments yet" />}>
            {events.map((e) => (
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
                <td>{e.channel}</td>
                <td>{account(e.accountId) || '—'}</td>
                <td className="text-[#475569]">{e.remarks}</td>
                <td className="whitespace-nowrap">{formatINR(e.balance)}</td>
                <td className="whitespace-nowrap text-right font-medium text-[#15803d]">+ {formatINR(e.amount)}</td>
              </tr>
            ))}
            {l.openingRecovered > 0 && (
              <tr>
                <td className="px-4 py-3 text-[#475569]" colSpan={5}>
                  Recovered before it was added here
                </td>
                <td className="px-4 py-3 text-right font-medium text-[#15803d]">+ {formatINR(l.openingRecovered)}</td>
              </tr>
            )}
          </PagedTable>
        </div>
        {modal}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <Toolbar label="Search employee loans" search={search} onSearch={setSearch}>
        <FilterSelect label="Status" value={status} onChange={setStatus} options={[['all', 'All Status'], ['Active', 'Active'], ['Closed', 'Closed']]} />
        <button type="button" onClick={() => setAdding('new')} className={primaryBtn}>
          <Plus className="h-4 w-4" /> Add New
        </button>
      </Toolbar>
      <Strip
        items={[
          { label: 'Total Disbursed', value: formatINR(given) },
          { label: 'Recovered', value: formatINR(got), color: 'text-[#15803d]' },
          { label: 'Outstanding Balance', value: formatINR(due), color: 'text-[#b45309]' },
        ]}
      />
      <PagedTable name="list" noun="loans" resetKey={[search, status, state.selectedCompanyId].join('|')}
        className={card}
        heads={['Loan ID', 'Employee', 'Closure', 'Loan amount', 'Outstanding', 'EMI', 'Last Entry', 'Status', 'Action>']}
        empty={!rows.length && (mine.length ? <EmptyState title="Nothing matches" text="Try another search or filter." /> : <EmptyState title="No employee loans yet" text="Add a new loan or one you have already given, then record each EMI." action={{ label: 'Add New', onClick: () => setAdding('new') }} />)}
      >
        {rows.map((x) => (
          <tr key={x.id} onClick={() => setOpenId(x.id)} className={rowCls}>
            <td className="whitespace-nowrap font-medium">{x.code}</td>
            <td className="font-medium text-[#004cb6]">{x.employeeName}</td>
            <td className="whitespace-nowrap">{formatMonthLabel(x.expectedClosureDate.slice(0, 7))}</td>
            <td className="whitespace-nowrap font-medium">
              <Two a={formatINR(loanTotal(x))} b={loanInterest(x) ? `Incl. ${formatINR(loanInterest(x))} interest` : undefined} />
            </td>
            <td className="whitespace-nowrap font-medium">{formatINR(loanLeft(x))}</td>
            <td className="whitespace-nowrap">{formatINR(x.installmentAmount)}</td>
            <td className="whitespace-nowrap">{formatMonthLabel((x.events[0]?.date || x.disbursementDate).slice(0, 7))}</td>
            <td>
              <Badge label={x.status} tone={tone(x.status)} />
            </td>
            <td className="whitespace-nowrap text-right" onClick={(e) => e.stopPropagation()}>
              {x.status === 'Active' ? (
                <button type="button" onClick={() => setPaying(x)} className={rowBtn}>
                  Record Repayment
                </button>
              ) : (
                <button type="button" onClick={() => setOpenId(x.id)} className={rowBtn}>
                  View
                </button>
              )}
            </td>
          </tr>
        ))}
      </PagedTable>
      {modal}
    </div>
  );
};
