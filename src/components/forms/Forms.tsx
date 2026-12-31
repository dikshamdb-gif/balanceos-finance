import React, { useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { CARDS_ON } from '../../lib/features';
import { useFinance } from '../../context/FinanceContext';
import { addMonths } from '../../lib/ledger';
import { interestAfter, interestFor, loanInterest, loanLeft } from '../../lib/loanMath';
import { drawable } from '../../lib/partners';
import type { BorrowLendFacility, BorrowLendNature, EmployeeLoan, FolderItem } from '../../types/finance';
import { findFolder, same } from '../../lib/parties';
import { firstDeduction, lendRefusal } from '../../lib/staff';
import { currentMonthISO, formatDisplayDate, formatINR, formatMonthLabel, monthsBetween, shiftMonth, todayISO } from '../../utils/format';
import { PartyPicker, useParties } from '../ui/PartyPicker';
import { AccountOptions, AttachmentField, Field, FormFoot, Section, linkBtn, plainBtn, type Attachment } from '../ui/Kit';
import { StaffDialog } from './StaffDialog';

/** `tabs` is set on the full-page New Transaction screen; without it the form sits in a dialog or its own page. */
export interface FormProps {
  onDone: () => void;
  onCancel: () => void;
  tabs?: React.ReactNode;
}

const num = (s: string) => Number(s) || 0;
const notCard = (a: { type: string }) => a.type !== 'Corporate Card';

export const CompanyOptions: React.FC<{ not?: string }> = ({ not }) => {
  const { state } = useFinance();
  return (
    <>
      {state.companies
        .filter((c) => c.id !== not)
        .map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
    </>
  );
};

/** The company in focus, or the first one when all are shown. */
export const useStartCompany = () => {
  const { state } = useFinance();
  return state.selectedCompanyId !== 'all' ? state.selectedCompanyId : state.companies[0]?.id || '';
};
export const useAccountFor = () => {
  const { state } = useFinance();
  return (company: string) => {
    const open = state.accounts.filter((a) => !a.archived && notCard(a) && a.companyId === company);
    return (open.find((a) => a.type === 'Bank') || open[0])?.id || '';
  };
};
export const useStartAccount = () => {
  const company = useStartCompany();
  const accountFor = useAccountFor();
  return accountFor(company);
};

type Move = { accountId: string; change: number };
/** Speaks up only when saving would overdraw an account or pass a card limit. */
export const BalancePreview: React.FC<{ moves: Move[] }> = ({ moves }) => {
  const { state } = useFinance();
  const bad = moves.flatMap((m) => {
    const a = state.accounts.find((x) => x.id === m.accountId);
    if (!a || !m.change) return [];
    const card = !notCard(a);
    const after = a.balance + (card ? -m.change : m.change);
    return (card ? Boolean(a.creditLimit && after > a.creditLimit) : after < 0) ? [`${a.displayName}: ${formatINR(a.balance)} → ${formatINR(after)}, ${card ? 'over the card limit' : 'below zero'}`] : [];
  });
  if (!bad.length) return null;
  return (
    <p className="flex items-center gap-2 rounded-[8px] border border-[#fecaca] bg-[#fef2f2] px-3 py-2 text-[12px] font-medium text-[#b91c1c]">
      <AlertTriangle className="h-4 w-4 shrink-0" /> {bad.join(' • ')}
    </p>
  );
};
const ImpactPreview: React.FC<{ from: string; to: string; amount: number }> = ({ from, to, amount }) => {
  const { state } = useFinance();
  const box = (id: string, change: number, role: string) => {
    const a = state.accounts.find((x) => x.id === id);
    const after = a ? a.balance + (notCard(a) ? change : -change) : 0;
    const low = Boolean(a && notCard(a) && after < 0);
    return (
      <div className="rounded-[8px] border border-[#e2e8f0] bg-[#f8fafc] p-3">
        <p className="text-[12px] text-[#475569]">
          {a?.displayName || 'Choose an account'} ({role})
        </p>
        <p className={`mt-1 text-[14px] font-semibold tabular-nums ${low ? 'text-[#b91c1c]' : ''}`}>{a ? `${formatINR(a.balance)} → ${formatINR(after)}` : '—'}</p>
      </div>
    );
  };
  return (
    <>
      <h3 className="mb-3 text-[14px] font-semibold">Balance Impact Preview</h3>
      <div className="grid gap-3 sm:grid-cols-2">
        {box(from, -amount, 'Source')}
        {box(to, amount, 'Destination')}
      </div>
    </>
  );
};

/** Cards on a page, plain groups in a dialog. */
const Group: React.FC<{ page: boolean; title?: string; right?: React.ReactNode; children: React.ReactNode }> = ({ page, title, right, children }) =>
  page ? (
    <Section title={title} right={right}>
      {children}
    </Section>
  ) : (
    <div>
      {title && <h3 className="mb-3 text-[13px] font-semibold">{title}</h3>}
      {children}
    </div>
  );
const shell = (page: boolean) => (page ? 'flex flex-1 flex-col gap-6' : 'space-y-4');
const Foot: React.FC<{ page: boolean; onCancel: () => void; save?: string }> = ({ page, onCancel, save }) => (
  <div className={page ? 'mt-auto' : ''}>
    <FormFoot onCancel={onCancel} save={save} />
  </div>
);

export const TransferForm: React.FC<FormProps & { from?: string; to?: string; amount?: number }> = ({ onDone, onCancel, from, to, amount, tabs }) => {
  const { addTransfer } = useFinance();
  const start = useStartAccount();
  const [f, setF] = useState({ from: from || start, to: to || '', amount: amount ? String(amount) : '', date: todayISO(), mode: 'NEFT / RTGS', utr: '', remarks: '' });
  const [file, setFile] = useState<Attachment | null>(null);
  const set = (p: Partial<typeof f>) => setF({ ...f, ...p });
  const page = Boolean(tabs);
  return (
    <form
      className={shell(page)}
      onSubmit={(e) => {
        e.preventDefault();
        if (addTransfer({ companyId: '', fromAccountId: f.from, toAccountId: f.to, amount: num(f.amount), date: f.date, transferMode: f.mode, utr: f.utr, remarks: f.remarks, attachmentName: file?.name, attachmentId: file?.id })) onDone();
      }}
    >
      <Group page={page}>
        {tabs}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="From Account (Source)">
            <select required value={f.from} onChange={(e) => set({ from: e.target.value, to: e.target.value === f.to ? '' : f.to })}>
              <AccountOptions only={notCard} />
            </select>
          </Field>
          <Field label="To Account (Destination)">
            <select required value={f.to} onChange={(e) => set({ to: e.target.value })}>
              <AccountOptions only={(a) => a.id !== f.from} />
            </select>
          </Field>
        </div>
        <div className={`mt-4 grid gap-4 sm:grid-cols-2 ${page ? 'lg:grid-cols-4' : ''}`}>
          <Field label="Transfer Date">
            <input type="date" required value={f.date} onChange={(e) => set({ date: e.target.value })} />
          </Field>
          <Field label="Transfer Amount (₹)">
            <input type="number" min="0.01" step="0.01" required placeholder="0.00" value={f.amount} onChange={(e) => set({ amount: e.target.value })} />
          </Field>
          <Field label="Transfer Mode">
            <select value={f.mode} onChange={(e) => set({ mode: e.target.value })}>
              {['NEFT / RTGS', 'IMPS', 'UPI', 'Cheque', 'Cash withdrawal', 'Cash deposit', ...(CARDS_ON ? ['Card bill payment'] : [])].map((m) => (
                <option key={m}>{m}</option>
              ))}
            </select>
          </Field>
          <Field label="UTR / Reference No.">
            <input placeholder="Enter UTR" value={f.utr} onChange={(e) => set({ utr: e.target.value })} />
          </Field>
        </div>
        <div className="mt-4 space-y-4">
          <Field label={page ? 'Remarks' : 'Description'}>
            <textarea rows={page ? 3 : 2} placeholder="Remarks here..." value={f.remarks} onChange={(e) => set({ remarks: e.target.value })} />
          </Field>
          {page && <AttachmentField value={file} onChange={setFile} />}
        </div>
      </Group>
      {page ? (
        <Section>
          <ImpactPreview from={f.from} to={f.to} amount={num(f.amount)} />
        </Section>
      ) : (
        <BalancePreview moves={[{ accountId: f.from, change: -num(f.amount) }]} />
      )}
      {page ? (
        <Foot page onCancel={onCancel} />
      ) : (
        <button type="submit" className="h-[38px] w-full rounded-[8px] bg-[#0b63e5] text-[14px] font-medium text-white hover:bg-[#004cb6]">
          Transfer {num(f.amount) ? formatINR(num(f.amount)) : 'Funds'}
        </button>
      )}
    </form>
  );
};

/** What the interest box holds: a yearly rate for the whole duration, or a fixed amount. */
type InterestInput = { by: 'rate' | 'amount'; interest: string };
const startInterest = (old?: BorrowLendFacility | EmployeeLoan): InterestInput => {
  if (!old) return { by: 'rate', interest: '' };
  const fromRate = old.interestRate > 0 && interestAfter(old, old.principalAmount * 2) !== old.interestAmount;
  return fromRate ? { by: 'rate', interest: String(old.interestRate) } : { by: 'amount', interest: old.interestAmount ? String(old.interestAmount) : '' };
};
/** The rate and total interest to save. An older loan left blank keeps what it had. */
const readInterest = (f: InterestInput, amount: number, months: number, old?: BorrowLendFacility | EmployeeLoan) => {
  if (old && old.interestAmount === undefined && f.interest === '') return { interestRate: old.interestRate, interestAmount: undefined };
  const n = num(f.interest);
  return f.by === 'rate' ? { interestRate: n, interestAmount: interestFor(amount, n, months) } : { interestRate: 0, interestAmount: n };
};
const InterestField: React.FC<{ value: InterestInput; onChange: (v: InterestInput) => void; amount: number; months: number; old?: BorrowLendFacility | EmployeeLoan }> = ({ value, onChange, amount, months, old }) => {
  const now = readInterest(value, amount, months, old);
  const interest = now.interestAmount ?? (old ? loanInterest(old) : 0);
  const noted = old && old.interestAmount === undefined && value.interest === '' && old.interestRate > 0 ? `${old.interestRate}% was noted, but not added to the balance. Enter it to add.` : '';
  return (
    <div className="relative min-w-0">
      <Field label="Interest (optional)" hint={noted || (amount > 0 && interest > 0 ? `${formatINR(amount)} + ${formatINR(interest)} interest = ${formatINR(amount + interest)} in all` : 'Leave blank for no interest')}>
        <input type="number" min="0" max={value.by === 'rate' ? 100 : undefined} step="0.01" placeholder="0" value={value.interest} onChange={(e) => onChange({ ...value, interest: e.target.value })} />
      </Field>
      <select aria-label="Interest is a rate or an amount" value={value.by} onChange={(e) => onChange({ by: e.target.value as InterestInput['by'], interest: '' })} className="absolute right-0 top-[-3px] h-[22px] rounded-[6px] text-[11px] font-medium text-[#004cb6]">
        <option value="rate">% per year</option>
        <option value="amount">Fixed ₹</option>
      </select>
    </div>
  );
};

/** An instalment that is just amount ÷ months is left blank on Edit, so it keeps following the amount. */
const ownEmi = (emi: number, amount: number, months: number) => (emi && Math.abs(emi - amount / Math.max(1, months)) > 1 ? String(emi) : '');

/** A borrowing, lending or inter-company advance: new, or `facility` to correct one. */
export const FacilityForm: React.FC<FormProps & { nature: BorrowLendNature; facility?: BorrowLendFacility; swap?: React.ReactNode; start?: { name: string; companyId: string } }> = ({ onDone, onCancel, nature, facility: old, tabs, swap, start }) => {
  const { state, can, createFacility, updateFacility } = useFinance();
  const [loanFor, setLoanFor] = useState<FolderItem | undefined>();
  const { ensure } = useParties();
  const chosen = useStartCompany();
  const accountFor = useAccountFor();
  const company = start?.companyId || chosen;
  const account = accountFor(company);
  const [f, setF] = useState(
    old
      ? {
          party: old.partyName, phone: old.contactPhone || '', company: old.companyId, toCompany: old.toCompanyId || '', account: old.accountId, toAccount: old.toAccountId || '', amount: String(old.principalAmount),
          emi: ownEmi(old.installmentAmount, old.principalAmount + (old.interestAmount || 0), old.tenureMonths), ...startInterest(old), tenure: String(old.tenureMonths), due: old.dueDay ? String(old.dueDay) : '', date: old.disbursementDate, utr: old.utr, purpose: old.purpose,
        }
      : { party: start?.name || '', phone: '', company, toCompany: '', account, toAccount: '', amount: '', emi: '', ...startInterest(), tenure: '12', due: '', date: todayISO(), utr: '', purpose: '' }
  );
  const set = (p: Partial<typeof f>) => setF({ ...f, ...p });
  const inter = nature === 'Inter-Company';
  // The account decides which company's books this belongs to.
  const home = state.accounts.find((a) => a.id === f.account)?.companyId || f.company;
  const months = Math.max(1, Math.round(num(f.tenure)));
  const name = (id: string) => state.companies.find((c) => c.id === id)?.name || '';
  const maturity = !f.date ? '' : old && f.date === old.disbursementDate && months === old.tenureMonths ? old.maturityDate : addMonths(f.date, months);
  const cost = readInterest(f, num(f.amount), months, old);
  const autoEmi = Math.round((num(f.amount) + (cost.interestAmount || 0)) / months);
  const staff = nature === 'Lending' && !(old && same(old.partyName, f.party) && old.companyId === home) && lendRefusal(state, f.party, home) ? findFolder(state.folders, f.party, home) : undefined;
  const field = {
    amount: (label: string) => (
      <Field label={label}>
        <input type="number" min="0.01" step="0.01" required placeholder="0.00" value={f.amount} onChange={(e) => set({ amount: e.target.value })} />
      </Field>
    ),
    emi: (
      <Field label="Installment Amount (₹)">
        <input type="number" min="0" step="0.01" placeholder={autoEmi ? String(autoEmi) : 'Auto-Cal'} value={f.emi} onChange={(e) => set({ emi: e.target.value })} />
      </Field>
    ),
    interest: <InterestField value={f} onChange={set} amount={num(f.amount)} months={months} old={old} />,
    tenure: (label: string) => (
      <Field label={label} hint={maturity ? `Matures ${formatDisplayDate(maturity)}` : undefined}>
        <input type="number" min="1" max="600" required value={f.tenure} onChange={(e) => set({ tenure: e.target.value })} />
      </Field>
    ),
    date: (label: string) => (
      <Field label={label}>
        <input type="date" required value={f.date} onChange={(e) => set({ date: e.target.value })} />
      </Field>
    ),
    utr: (
      <Field label="UTR / REF">
        <input placeholder="Enter UTR" value={f.utr} onChange={(e) => set({ utr: e.target.value })} />
      </Field>
    ),
  };
  return (
    <>
    <form
      className={shell(true)}
      onSubmit={async (e) => {
        e.preventDefault();
        const party = inter ? '' : await ensure(f.party, 'party', home, 'borrowLend');
        if (party === null) return;
        if (old) {
          const saved = updateFacility(old.id, {
            partyName: party,
            contactPhone: f.phone.trim() || undefined,
            accountId: f.account,
            toAccountId: f.toAccount || undefined,
            principalAmount: num(f.amount),
            ...cost,
            tenureMonths: months,
            installmentAmount: num(f.emi) || autoEmi,
            dueDay: num(f.due) || undefined,
            disbursementDate: f.date,
            maturityDate: maturity,
            utr: f.utr,
            purpose: f.purpose,
          });
          if (saved) onDone();
          return;
        }
        const ok = createFacility({
          nature,
          companyId: inter ? f.company : home,
          toCompanyId: inter ? f.toCompany : undefined,
          partyName: inter ? `${name(f.company)} → ${name(f.toCompany)}` : party,
          contactPhone: f.phone.trim() || undefined,
          accountId: f.account,
          toAccountId: inter ? f.toAccount : undefined,
          principalAmount: num(f.amount),
          ...cost,
          tenureMonths: months,
          installmentAmount: num(f.emi) || autoEmi,
          dueDay: num(f.due) || undefined,
          disbursementDate: f.date,
          maturityDate: maturity,
          utr: f.utr,
          purpose: f.purpose,
        });
        if (ok) onDone();
      }}
    >
      {tabs && <Section className="!pb-2">{tabs}</Section>}
      {swap}
      {inter ? (
        <>
          <Section title="1. Source & Destination Entities">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="From Company (Lender)">
                <select disabled={Boolean(old)} value={f.company} onChange={(e) => set({ company: e.target.value, account: accountFor(e.target.value), ...(e.target.value === f.toCompany ? { toCompany: '', toAccount: '' } : {}) })}>
                  <CompanyOptions />
                </select>
              </Field>
              <Field label="From Bank Account">
                <select required value={f.account} onChange={(e) => set({ account: e.target.value })}>
                  <AccountOptions only={(a) => notCard(a) && a.companyId === f.company} />
                </select>
              </Field>
              <Field label="To Company (Borrower)" hint={state.companies.length < 2 ? 'Add a second company in Settings first' : undefined}>
                <select required disabled={Boolean(old)} value={f.toCompany} onChange={(e) => set({ toCompany: e.target.value, toAccount: accountFor(e.target.value) })}>
                  <option value="">Choose a company</option>
                  <CompanyOptions not={f.company} />
                </select>
              </Field>
              <Field label="To Bank Account">
                <select required value={f.toAccount} onChange={(e) => set({ toAccount: e.target.value })}>
                  <AccountOptions only={(a) => notCard(a) && a.companyId === f.toCompany} />
                </select>
              </Field>
            </div>
          </Section>
          <Section title="2. Transfer Amount & Purpose">
            <div className="grid gap-4 sm:grid-cols-3">
              {field.amount('Transfer Amount (₹)')}
              {field.date('Transfer Date')}
              {field.utr}
              {field.tenure('Duration (Months)')}
              {field.interest}
              {field.emi}
              <Field label="Purpose" className="sm:col-span-3">
                <textarea rows={3} placeholder="Remarks here..." value={f.purpose} onChange={(e) => set({ purpose: e.target.value })} />
              </Field>
            </div>
          </Section>
        </>
      ) : (
        <>
          <Section title={nature === 'Borrowing' ? '1. Lender & Security Details' : '1. Borrower & Contact Details'}>
            <div className={`grid gap-4 ${nature === 'Borrowing' ? 'sm:grid-cols-2' : 'sm:grid-cols-3'}`}>
              <Field label={nature === 'Borrowing' ? 'Lender / Bank / Director Name *' : 'Borrower / Party Name *'}>
                <PartyPicker kind="party" companyId={home} area="borrowLend" required placeholder="Select or add a name" value={f.party} onChange={(party) => set({ party })} />
              </Field>
              <Field label={nature === 'Borrowing' ? 'Disbursed Into Bank Account *' : 'Paid From Bank Account *'}>
                <select required value={f.account} onChange={(e) => set({ account: e.target.value })}>
                  <AccountOptions only={notCard} company={start?.companyId || state.selectedCompanyId} keep={old?.accountId} />
                </select>
              </Field>
              {nature === 'Lending' && (
                <Field label="Contact Phone (For Reminders)">
                  <input type="tel" placeholder="+91" value={f.phone} onChange={(e) => set({ phone: e.target.value })} />
                </Field>
              )}
            </div>
            {staff && (
              <div role="alert" className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-[8px] border border-[#fecaca] bg-[#fef2f2] px-4 py-3">
                <div className="text-[13px] text-[#991b1b]">
                  <p className="font-semibold">{staff.name} is an employee. You can not lend here.</p>
                  <p className="mt-0.5 text-[12px]">Give an Employee Loan instead. Lending to employees can be allowed in Settings, Loan Policy.</p>
                </div>
                {can('employeeLoans') && (
                  <button type="button" onClick={() => setLoanFor(staff)} className={plainBtn}>
                    Give Employee Loan
                  </button>
                )}
              </div>
            )}
          </Section>
          <Section title={nature === 'Borrowing' ? '2. Sanctioned Amount, Fee & EMI Terms' : '2. Amount, Interest & Expected Return Date'}>
            <div className="grid gap-4 sm:grid-cols-3">
              {field.amount(nature === 'Borrowing' ? 'Sanctioned Principal (₹) *' : 'Amount Lent (₹) *')}
              {field.tenure(nature === 'Borrowing' ? 'Tenure (Months)' : 'Duration (Months)')}
              {field.interest}
              {field.emi}
              {nature === 'Borrowing' ? (
                <Field label="Monthly EMI Due Day">
                  <input type="number" min="1" max="31" placeholder={f.date ? String(Number(f.date.slice(8))) : '5'} value={f.due} onChange={(e) => set({ due: e.target.value })} />
                </Field>
              ) : (
                field.utr
              )}
              {field.date('Disbursement Date *')}
              {old && nature === 'Borrowing' && field.utr}
              <Field label="Remarks" className="sm:col-span-3">
                <textarea rows={3} placeholder="Remarks here..." value={f.purpose} onChange={(e) => set({ purpose: e.target.value })} />
              </Field>
            </div>
          </Section>
        </>
      )}
      <BalancePreview moves={nature === 'Borrowing' ? [] : [{ accountId: f.account, change: (old && old.accountId === f.account ? old.principalAmount : 0) - num(f.amount) }]} />
      <Foot page onCancel={onCancel} />
    </form>
    <StaffDialog folder={loanFor} start={{ kind: 'loan' }} onClose={() => setLoanFor(undefined)} onSaved={onDone} />
    </>
  );
};

/** Repayment, recovery or settlement of something already open. */
export const FacilityEventForm: React.FC<FormProps & { facility?: BorrowLendFacility; nature?: BorrowLendNature; swap?: React.ReactNode }> = ({ onDone, onCancel, facility, nature, tabs, swap }) => {
  const { state, recordFacilityEvent } = useFinance();
  const open = state.facilities.filter((x) => x.status === 'Active' && (!nature || x.nature === nature) && (state.selectedCompanyId === 'all' || x.companyId === state.selectedCompanyId || x.toCompanyId === state.selectedCompanyId));
  const seed = (x?: BorrowLendFacility) => ({
    id: x?.id || '',
    amount: x ? String(Math.min(loanLeft(x), x.installmentAmount || loanLeft(x))) : '',
    // Settling an inter-company advance moves the money back the other way.
    account: (x?.nature === 'Inter-Company' ? x.toAccountId : x?.accountId) || '',
    toAccount: (x?.nature === 'Inter-Company' && x.accountId) || '',
  });
  const [f, setF] = useState({ ...seed(facility), date: todayISO(), utr: '', remarks: '' });
  const set = (p: Partial<typeof f>) => setF({ ...f, ...p });
  const x = state.facilities.find((y) => y.id === f.id);
  const kind = x?.nature || nature;
  const inter = kind === 'Inter-Company';
  const total = num(f.amount);
  const left = x ? loanLeft(x) : 0;
  const after = Math.round((left - total) * 100) / 100;
  const page = Boolean(tabs);
  return (
    <form
      className={shell(page)}
      onSubmit={(e) => {
        e.preventDefault();
        if (recordFacilityEvent({ facilityId: f.id, amount: total, accountId: f.account, toAccountId: f.toAccount || undefined, date: f.date, utr: f.utr, remarks: f.remarks })) onDone();
      }}
    >
      {tabs && <Section className="!pb-2">{tabs}</Section>}
      <Group page={page}>
        {swap}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Party / Facility *" hint={!open.length && !facility ? 'Nothing is open here. Start a new one first.' : undefined}>
            <select required value={f.id} onChange={(e) => set(seed(state.facilities.find((y) => y.id === e.target.value)))}>
              <option value="">Choose</option>
              {(facility ? [facility] : open).map((y) => (
                <option key={y.id} value={y.id}>
                  {y.partyName} (Outstanding: {formatINR(loanLeft(y))})
                </option>
              ))}
            </select>
          </Field>
          {inter && (
            <Field label="Receiving Entity Bank Account *">
              <select required value={f.toAccount} onChange={(e) => set({ toAccount: e.target.value })}>
                <AccountOptions only={notCard} company={x?.companyId} />
              </select>
            </Field>
          )}
          <div className="relative">
            <Field label={inter ? 'Settlement Amount (₹) *' : kind === 'Lending' ? 'Amount Received (₹) *' : 'Amount Paid (₹) *'} hint={x && total > 0 ? (after > 0 ? `${formatINR(after)} will be left` : after < 0 ? `${formatINR(-after)} more than what is left` : 'This closes the loan') : undefined}>
              <input type="number" min="0.01" step="0.01" required placeholder="0.00" value={f.amount} onChange={(e) => set({ amount: e.target.value })} />
            </Field>
            {x && (
              <button type="button" onClick={() => set({ amount: String(left) })} className={`${linkBtn} absolute right-0 top-0 !text-[11px]`}>
                Full amount {formatINR(left)}
              </button>
            )}
          </div>
          <Field label={inter ? 'Sending Entity Bank Account *' : kind === 'Lending' ? 'Received Into Bank Account *' : 'Paid From Bank Account *'}>
            <select required value={f.account} onChange={(e) => set({ account: e.target.value })}>
              <AccountOptions only={notCard} company={inter ? x?.toCompanyId : x?.companyId} />
            </select>
          </Field>
          <Field label="Transaction Date *">
            <input type="date" required value={f.date} onChange={(e) => set({ date: e.target.value })} />
          </Field>
          <Field label="UTR / Reference No.">
            <input placeholder="Enter UTR" value={f.utr} onChange={(e) => set({ utr: e.target.value })} />
          </Field>
          <Field label="Remarks" className="sm:col-span-2">
            <textarea rows={page ? 3 : 2} placeholder="Remarks here..." value={f.remarks} onChange={(e) => set({ remarks: e.target.value })} />
          </Field>
        </div>
      </Group>
      <BalancePreview moves={kind === 'Lending' ? [] : [{ accountId: f.account, change: -total }]} />
      <Foot page={page} onCancel={onCancel} save={page || !total ? 'Save' : `Save ${formatINR(total)}`} />
    </form>
  );
};

export const EmployeeLoanForm: React.FC<FormProps & { existing?: boolean; loan?: EmployeeLoan; swap?: React.ReactNode; start?: { name: string; companyId: string } }> = ({ onDone, onCancel, loan: old, existing = false, tabs, swap, start }) => {
  const { state, createEmployeeLoan, updateEmployeeLoan } = useFinance();
  const { ensure } = useParties();
  const chosen = useStartCompany();
  const accountFor = useAccountFor();
  const company = start?.companyId || chosen;
  const account = accountFor(company);
  const [f, setF] = useState(
    old
      ? {
          name: old.employeeName, amount: String(old.principalAmount), left: '', got: String(old.openingRecovered), ...startInterest(old), tenure: String(old.tenureMonths),
          emi: ownEmi(old.installmentAmount, old.principalAmount + (old.interestAmount || 0), old.tenureMonths), mode: old.recoveryMode, from: firstDeduction(old), account: old.disbursementAccountId, date: old.disbursementDate, purpose: old.purpose,
        }
      : { name: start?.name || '', amount: '', left: '', got: '', ...startInterest(), tenure: '12', emi: '', mode: 'Auto-Deduct via Monthly Payroll', from: '', account, date: todayISO(), purpose: '' }
  );
  const set = (p: Partial<typeof f>) => setF({ ...f, ...p });
  // The account decides which company's books this belongs to.
  const home = state.accounts.find((a) => a.id === f.account)?.companyId || old?.companyId || company;
  const months = Math.max(1, Math.round(num(f.tenure)));
  const cost = readInterest(f, num(f.amount), months, old);
  const total = Math.round((num(f.amount) + (cost.interestAmount || 0)) * 100) / 100;
  const autoEmi = Math.ceil(total / months);
  // Cut from the salary from the month after the loan, unless another month is chosen.
  const usual = f.date ? shiftMonth(f.date.slice(0, 7), 1) : currentMonthISO();
  const from = f.from || usual;
  const wait = monthsBetween(usual, from);
  const payroll = /payroll/i.test(f.mode);
  const kept = old && f.date === old.disbursementDate && months === old.tenureMonths && from === firstDeduction(old);
  const closes = !f.date ? '' : kept ? old.expectedClosureDate : addMonths(f.date, months + (payroll ? wait : 0));
  const recovered = f.left === '' ? 0 : Math.max(0, Math.round((total - num(f.left)) * 100) / 100);
  return (
    <form
      className={shell(true)}
      onSubmit={async (e) => {
        e.preventDefault();
        const employeeName = await ensure(f.name, 'employee', home, 'employeeLoans');
        if (!employeeName) return;
        if (old) {
          const saved = updateEmployeeLoan(old.id, {
            employeeName,
            principalAmount: num(f.amount),
            openingRecovered: existing ? num(f.got) : 0,
            ...cost,
            tenureMonths: months,
            installmentAmount: num(f.emi) || autoEmi,
            recoveryMode: f.mode,
            disbursementAccountId: f.account,
            disbursementDate: f.date,
            deductFrom: payroll && from !== usual ? from : undefined,
            expectedClosureDate: closes,
            purpose: f.purpose,
          });
          if (saved) onDone();
          return;
        }
        const ok = createEmployeeLoan({
          companyId: home,
          employeeName,
          department: '',
          principalAmount: num(f.amount),
          alreadyRecoveredAmount: existing ? recovered : 0,
          ...cost,
          tenureMonths: months,
          installmentAmount: num(f.emi) || autoEmi,
          recoveryMode: f.mode,
          disbursementAccountId: f.account,
          disbursementDate: f.date,
          deductFrom: payroll && from !== usual ? from : undefined,
          expectedClosureDate: closes,
          purpose: f.purpose,
          alreadyDisbursed: existing,
        });
        if (ok) onDone();
      }}
    >
      {tabs && <Section className="!pb-2">{tabs}</Section>}
      <Section>
        {swap}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Select Employee *">
            <PartyPicker kind="employee" companyId={home} area="employeeLoans" required placeholder="Select or add an employee" value={f.name} onChange={(name) => set({ name })} />
          </Field>
          <Field label={existing ? 'Original Disbursement Date *' : 'Disbursement Date *'}>
            <input type="date" required value={f.date} onChange={(e) => set({ date: e.target.value })} />
          </Field>
          <Field label={existing ? 'Original Loan Amount (₹) *' : 'Principal Amount (₹) *'}>
            <input type="number" min="0.01" step="0.01" required placeholder="0.00" value={f.amount} onChange={(e) => set({ amount: e.target.value })} />
          </Field>
          {existing && old && (
            <Field label="Recovered Before It Was Added Here (₹)">
              <input type="number" min="0" step="0.01" placeholder="0" value={f.got} onChange={(e) => set({ got: e.target.value })} />
            </Field>
          )}
          {existing && !old && (
            <>
              <Field label="Outstanding Now, With Interest (₹) *">
                <input type="number" min="0" step="0.01" required placeholder="0.00" value={f.left} onChange={(e) => set({ left: e.target.value })} />
              </Field>
              <Field label="Already Recovered (₹)">
                <input readOnly value={formatINR(recovered)} className="!bg-[#f8fafc]" />
              </Field>
            </>
          )}
          <Field label="Repayment Tenure (Months)" hint={closes ? `Closes ${formatDisplayDate(closes)}` : undefined}>
            <input type="number" min="1" max="360" required value={f.tenure} onChange={(e) => set({ tenure: e.target.value })} />
          </Field>
          <InterestField value={f} onChange={set} amount={num(f.amount)} months={months} old={old} />
          <Field label={existing ? 'Agreed Monthly Instalment (₹)' : 'Installment Amount (₹)'}>
            <input type="number" min="0" step="0.01" placeholder={autoEmi ? String(autoEmi) : 'Auto-Cal'} value={f.emi} onChange={(e) => set({ emi: e.target.value })} />
          </Field>
          <Field label={existing ? 'Paid From Bank Account' : 'Disbursement Bank Account *'}>
            <select required={!existing} value={f.account} onChange={(e) => set({ account: e.target.value })}>
              <AccountOptions only={notCard} company={start?.companyId || state.selectedCompanyId} keep={old?.disbursementAccountId} />
            </select>
          </Field>
          <Field label="Recovery Mode">
            <select value={f.mode} onChange={(e) => set({ mode: e.target.value })}>
              <option>Auto-Deduct via Monthly Payroll</option>
              <option>Bank Transfer / NEFT</option>
              <option>Cash</option>
            </select>
          </Field>
          {payroll && !existing && (
            <Field label="Cut From Salary Starting" hint={total > 0 ? `${formatINR(Math.min(total, num(f.emi) || autoEmi))} a month, ${formatMonthLabel(from)} to ${formatMonthLabel(shiftMonth(from, Math.max(1, Math.ceil(total / (num(f.emi) || autoEmi))) - 1))}` : undefined}>
              <select value={from} onChange={(e) => set({ from: e.target.value })}>
                {Array.from({ length: 13 }, (_, i) => shiftMonth(f.date ? f.date.slice(0, 7) : currentMonthISO(), i))
                  .concat(from)
                  .filter((m, i, all) => all.indexOf(m) === i)
                  .map((m) => (
                    <option key={m} value={m}>
                      {formatMonthLabel(m)}
                    </option>
                  ))}
              </select>
            </Field>
          )}
          <Field label="Purpose & Agreement Notes" className="sm:col-span-2">
            <textarea rows={3} placeholder="Remarks here..." value={f.purpose} onChange={(e) => set({ purpose: e.target.value })} />
          </Field>
        </div>
      </Section>
      {!existing && <BalancePreview moves={[{ accountId: f.account, change: (old && old.disbursementAccountId === f.account ? old.principalAmount : 0) - num(f.amount) }]} />}
      <Foot page onCancel={onCancel} />
    </form>
  );
};

export const RecoveryForm: React.FC<FormProps & { loan?: EmployeeLoan; swap?: React.ReactNode; start?: { name: string; companyId: string } }> = ({ onDone, onCancel, loan, tabs, swap, start: who }) => {
  const { state, recordEmployeeLoanRecovery } = useFinance();
  const startCompany = useStartCompany();
  const [company, setCompany] = useState(who?.companyId || startCompany);
  const page = Boolean(tabs);
  const open = state.employeeLoans.filter((l) => l.status === 'Active' && (!who || same(l.employeeName, who.name)) && (page ? l.companyId === company : state.selectedCompanyId === 'all' || l.companyId === state.selectedCompanyId));
  const seed = (l?: EmployeeLoan) => ({ id: l?.id || '', amount: l ? String(Math.min(loanLeft(l), l.installmentAmount || loanLeft(l))) : '', account: l?.disbursementAccountId || '' });
  const accountFor = useAccountFor();
  const start = accountFor(company);
  const [f, setF] = useState({ ...seed(loan || (who && open[0])), channel: page ? 'NEFT Transfer' : 'Payroll Salary Deduction', date: todayISO(), utr: '', remarks: '', ...(loan ? {} : { account: start }) });
  const set = (p: Partial<typeof f>) => setF({ ...f, ...p });
  const picked = state.employeeLoans.find((l) => l.id === f.id);
  const due = picked && loanLeft(picked);
  const deposit = (
    <Field label="Deposit To Account">
      <select required value={f.account} onChange={(e) => set({ account: e.target.value })}>
        <AccountOptions only={notCard} company={picked?.companyId || company} />
      </select>
    </Field>
  );
  const date = (
    <Field label={page ? 'Transaction Date' : 'Recovery Date'}>
      <input type="date" required value={f.date} onChange={(e) => set({ date: e.target.value })} />
    </Field>
  );
  return (
    <form
      className={shell(page)}
      onSubmit={(e) => {
        e.preventDefault();
        if (recordEmployeeLoanRecovery({ loanId: f.id, accountId: f.account, amount: num(f.amount), channel: f.channel, date: f.date, utr: f.utr, remarks: f.remarks })) onDone();
      }}
    >
      {page && (
        <Section>
          {tabs}
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Company">
              <select disabled={Boolean(who)} value={company} onChange={(e) => (setCompany(e.target.value), set({ ...seed(), account: accountFor(e.target.value) }))}>
                <CompanyOptions />
              </select>
            </Field>
            {deposit}
            {date}
          </div>
        </Section>
      )}
      <Group page={page}>
        {swap}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Employee & Active Loan *" className="sm:col-span-2" hint={!loan && !open.length ? 'No open loan in this company.' : undefined}>
            <select required value={f.id} onChange={(e) => set(seed(state.employeeLoans.find((x) => x.id === e.target.value)))}>
              <option value="">Choose</option>
              {(loan ? [loan] : open).map((x) => (
                <option key={x.id} value={x.id}>
                  {x.employeeName} (Outstanding: {formatINR(loanLeft(x))} • EMI: {formatINR(x.installmentAmount)})
                </option>
              ))}
            </select>
          </Field>
          <Field label="Amount Recovered (₹) *" hint={due === undefined || !num(f.amount) ? undefined : due > num(f.amount) ? `${formatINR(due - num(f.amount))} will be left` : due < num(f.amount) ? `${formatINR(num(f.amount) - due)} more than what is left` : 'This closes the loan'}>
            <input type="number" min="0.01" step="0.01" required placeholder="0.00" value={f.amount} onChange={(e) => set({ amount: e.target.value })} />
          </Field>
          <Field label="Recovery Channel">
            <select value={f.channel} onChange={(e) => set({ channel: e.target.value })}>
              <option>Payroll Salary Deduction</option>
              <option>NEFT Transfer</option>
              <option>UPI</option>
              <option>Cash</option>
            </select>
          </Field>
          {!page && deposit}
          {!page && date}
          <Field label="Payroll / UTR Reference" className={page ? 'sm:col-span-2' : 'sm:col-span-2'}>
            <input placeholder="Enter reference" value={f.utr} onChange={(e) => set({ utr: e.target.value })} />
          </Field>
          <Field label="Remarks" className="sm:col-span-2">
            <textarea rows={page ? 3 : 2} placeholder="Remarks here..." value={f.remarks} onChange={(e) => set({ remarks: e.target.value })} />
          </Field>
        </div>
      </Group>
      <Foot page={page} onCancel={onCancel} />
    </form>
  );
};

export const WithdrawForm: React.FC<FormProps & { partnerId?: string }> = ({ onDone, onCancel, partnerId, tabs }) => {
  const { state, recordWithdrawal } = useFinance();
  const company = useStartCompany();
  const account = useStartAccount();
  const accountFor = useAccountFor();
  const people = drawable(state);
  const [f, setF] = useState({ partner: people.find((p) => p.id === partnerId)?.id || people[0]?.id || '', amount: '', type: 'Monthly Drawing', account, company, date: todayISO(), utr: '', remarks: '' });
  const set = (p: Partial<typeof f>) => setF({ ...f, ...p });
  const page = Boolean(tabs);
  const usage = (id: string) => {
    const p = state.partners.find((x) => x.id === id);
    const limit = p?.monthlyLimit || state.withdrawalPolicy.globalMonthlyLimit;
    const used = state.withdrawals.filter((w) => w.partnerId === id && w.status === 'Completed' && w.date.startsWith(f.date.slice(0, 7))).reduce((n, w) => n + w.amount, 0);
    return { limit, left: Math.max(0, limit - used) };
  };
  const u = usage(f.partner);
  const over = num(f.amount) > u.left;
  const held = over && (state.withdrawalPolicy.pausePayoutOnOverLimit || state.withdrawalPolicy.requireFounderApproval);
  const top = (
    <>
      <Field label="Company">
        <select value={f.company} onChange={(e) => set({ company: e.target.value, account: accountFor(e.target.value) })}>
          <CompanyOptions />
        </select>
      </Field>
      <Field label="Paid From Bank Account *">
        <select required value={f.account} onChange={(e) => set({ account: e.target.value })}>
          <AccountOptions only={notCard} company={f.company} />
        </select>
      </Field>
      <Field label="Transaction Date">
        <input type="date" required value={f.date} onChange={(e) => set({ date: e.target.value })} />
      </Field>
    </>
  );
  return (
    <form
      className={shell(page)}
      onSubmit={(e) => {
        e.preventDefault();
        if (recordWithdrawal({ partnerId: f.partner, companyId: f.company, accountId: f.account, amount: num(f.amount), withdrawalType: f.type, date: f.date, utr: f.utr, remarks: f.remarks })) onDone();
      }}
    >
      {page && (
        <Section>
          {tabs}
          <div className="grid gap-3 sm:grid-cols-3">{top}</div>
        </Section>
      )}
      {!page && (
        <Group page={false} title="1. Select Partner">
          <div className="grid gap-2.5 sm:grid-cols-3">
            {people.map((p) => (
              <button key={p.id} type="button" aria-pressed={f.partner === p.id} onClick={() => set({ partner: p.id })} className={`min-w-0 rounded-[8px] border p-3 text-left ${f.partner === p.id ? 'border-[#0b63e5] bg-[#eff6ff]' : 'border-[#e2e8f0]'}`}>
                <p className="truncate text-[13px] font-semibold">{p.name}</p>
                <p className="mt-0.5 text-[11px] text-[#475569]">Rem. Limit: {formatINR(usage(p.id).left)}</p>
              </button>
            ))}
          </div>
        </Group>
      )}
      <Group page={page} title={page ? undefined : '2. Withdrawal Details'}>
        <div className="grid gap-4 sm:grid-cols-2">
          {page && (
            <Field label="Partner / Founder" hint={people.length ? undefined : 'Add a partner on the Withdrawals page first.'}>
              <select required value={f.partner} onChange={(e) => set({ partner: e.target.value })}>
                {people.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} (Rem. Limit: {formatINR(usage(p.id).left)})
                  </option>
                ))}
              </select>
            </Field>
          )}
          <Field label="Withdrawal Type *">
            <select value={f.type} onChange={(e) => set({ type: e.target.value })}>
              <option>Monthly Drawing</option>
              <option>Profit Share</option>
              <option>Partner Reimbursement</option>
            </select>
          </Field>
          <Field label="Withdrawal Amount (₹) *">
            <input type="number" min="0.01" step="0.01" required placeholder="0.00" value={f.amount} onChange={(e) => set({ amount: e.target.value })} />
          </Field>
          {!page && top}
          <Field label="UTR / REF">
            <input placeholder="Enter UTR" value={f.utr} onChange={(e) => set({ utr: e.target.value })} />
          </Field>
          <Field label="Remarks" className="sm:col-span-2">
            <textarea rows={page ? 3 : 2} placeholder="Remarks here..." value={f.remarks} onChange={(e) => set({ remarks: e.target.value })} />
          </Field>
        </div>
      </Group>
      {over && (
        <p className="flex items-center gap-2 rounded-[8px] border border-[#fde68a] bg-[#fffbeb] px-3 py-2 text-[12px] text-[#92400e]">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          Over the {formatINR(u.limit)} monthly limit. {held ? 'It waits for Founder approval; no money moves until then.' : 'It will be paid and an alert is added.'}
        </p>
      )}
      {!held && <BalancePreview moves={[{ accountId: f.account, change: -num(f.amount) }]} />}
      <Foot page={page} onCancel={onCancel} save={held ? 'Send for Approval' : 'Save'} />
    </form>
  );
};
