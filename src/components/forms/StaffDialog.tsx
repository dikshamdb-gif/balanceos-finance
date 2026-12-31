import React, { useState } from 'react';
import { useFinance } from '../../context/FinanceContext';
import { addMonths, gstInside, round2 } from '../../lib/ledger';
import { loanLeft } from '../../lib/loanMath';
import { claimsOf, emisFor, facilitiesOf, loansOf, salaryFor, salaryPaid } from '../../lib/staff';
import { subChoices, type EntryKind, type SubChoice } from '../../lib/subfolders';
import type { FolderItem } from '../../types/finance';
import { currentMonthISO, formatDisplayDate, formatINR, formatMonthLabel, monthsBetween, shiftMonth, todayISO } from '../../utils/format';
import { AccountOptions, AttachmentField, Field, FormFoot, linkBtn, type Attachment } from '../ui/Kit';
import { Modal } from '../ui/Modal';
import { PartyPicker, useParties } from '../ui/PartyPicker';
import { useAccountFor } from './Forms';

const num = (s: string) => Number(s) || 0;
const text = (n: number) => (n > 0 ? String(n) : '');

export const MonthOptions: React.FC<{ from?: number; to?: number; keep?: string }> = ({ from = -12, to = 1, keep }) => {
  const list = Array.from({ length: to - from + 1 }, (_, i) => shiftMonth(currentMonthISO(), to - i));
  return (
    <>
      {(keep && !list.includes(keep) ? [keep, ...list] : list).map((m) => (
        <option key={m} value={m}>
          {formatMonthLabel(m)}
        </option>
      ))}
    </>
  );
};

/** The month of a salary, or another kind of pay kept in the same subfolder. */
export const PayForOptions: React.FC<{ keep?: string }> = ({ keep }) => (
  <>
    <optgroup label="Salary of">
      <MonthOptions keep={keep && /^\d/.test(keep) ? keep : undefined} />
    </optgroup>
    <optgroup label="Other pay">
      <option>Bonus</option>
      <option>Compensation</option>
    </optgroup>
  </>
);

/** Says in plain words what saving will do, so a wrong choice is seen before it is made. */
export const Effect: React.FC<{ lines: Array<string | false | undefined> }> = ({ lines }) => {
  const said = lines.filter(Boolean);
  if (!said.length) return null;
  return (
    <p role="status" className="rounded-[8px] border border-[#bfdbfe] bg-[#eff6ff] px-3 py-2.5 text-[13px] text-[#1e3a8a]">
      <b className="font-semibold">When you save:</b> {said.join(' ')}
    </p>
  );
};

/** What the popup opens on. Without a kind the person chooses it. */
export type StaffStart = { kind?: EntryKind; subId?: string; claimId?: string };
const keyOf = (c: Pick<SubChoice, 'kind' | 'subId'>) => c.subId || c.kind;

const Form: React.FC<{ folder: FolderItem; start: StaffStart; onSaved: () => void; onCancel: () => void }> = ({ folder, start, onSaved, onCancel }) => {
  const { state, can, paySalaries, addStaffPay, payBack, addExpenses, createEmployeeLoan, recordEmployeeLoanRecovery, createFacility, recordFacilityEvent } = useFinance();
  const { ensure } = useParties();
  const accountFor = useAccountFor();
  const types = subChoices(state, folder, 'any', can);
  const [on, setOn] = useState(start.kind ? keyOf({ kind: start.kind, subId: start.subId }) : '');
  const [f, setF] = useState({ date: todayISO(), account: accountFor(folder.companyId), utr: '', remarks: '', month: currentMonthISO(), months: '', from: '', vendor: '', gst: '', approvedBy: '', target: start.claimId || '', withClaims: false });
  /** Only what was typed; until then the amount and the EMI follow the choices above them. */
  const [amountTyped, setAmount] = useState<string | null>(null);
  const [emiTyped, setEmi] = useState<string | null>(null);
  const [file, setFile] = useState<Attachment | null>(null);
  const set = (p: Partial<typeof f>) => setF({ ...f, ...p });
  const picked = types.find((t) => keyOf(t) === on)?.kind;
  /** Bonus and compensation sit in the Salary subfolder, chosen in place of a month. */
  const other = picked === 'salary' && (f.month === 'Bonus' || f.month === 'Compensation') ? f.month : undefined;
  const kind = other ? 'bonus' : picked;
  const sub = folder.subs?.find((x) => x.id === on);
  const who = folder.name.trim().split(/\s+/)[0];

  const loans = loansOf(state, folder).filter((l) => l.status === 'Active');
  const borrowed = facilitiesOf(state, folder, 'Borrowing').filter((x) => loanLeft(x) > 0);
  const lent = facilitiesOf(state, folder, 'Lending').filter((x) => loanLeft(x) > 0);
  const claims = claimsOf(state.transactions, folder.id).filter((c) => c.left > 0);
  const owedClaims = round2(claims.reduce((n, c) => n + c.left, 0));
  const loan = loans.find((l) => l.id === f.target) || loans[0];
  /** The borrowing or lending being returned. */
  const back = kind === 'borrow-back' ? borrowed : kind === 'lend-back' ? lent : [];
  const debt = back.find((x) => x.id === f.target) || back[0];
  const claim = claims.find((c) => c.t.id === f.target);

  const full = other ? 0 : salaryFor(folder, f.month);
  const paid = other ? 0 : salaryPaid(state, folder.id, f.month);
  const usual = (x?: { installmentAmount: number } & Parameters<typeof loanLeft>[0]) => (x ? Math.min(loanLeft(x), x.installmentAmount || loanLeft(x)) : 0);
  const left = kind === 'payback' ? (claim ? claim.left : owedClaims) : kind === 'loan-back' ? (loan ? loanLeft(loan) : 0) : debt ? loanLeft(debt) : 0;
  const amount = amountTyped ?? text(kind === 'salary' ? Math.max(0, round2(full - paid)) : kind === 'payback' ? left : kind === 'loan-back' ? usual(loan) : usual(debt));
  const n = num(amount);
  const emi = kind === 'salary' && loans.length ? emiTyped ?? text(Math.min(n || Infinity, emisFor(state, folder, f.month).reduce((sum, d) => round2(sum + d.amount), 0))) : '';
  const net = round2(n - num(emi) + (f.withClaims ? owedClaims : 0));

  const months = Math.max(1, Math.round(num(f.months)));
  const next = f.date ? shiftMonth(f.date.slice(0, 7), 1) : currentMonthISO();
  const from = f.from || next;
  const each = Math.ceil(n / months);
  const own = kind === 'claim';
  const into = kind === 'loan-back' || kind === 'lend-back' || kind === 'borrow';
  const bank = state.accounts.find((a) => a.id === f.account)?.displayName || 'The account';
  const after = round2(left - n);

  const save = async () => {
    const proof = { attachmentName: file?.name, attachmentId: file?.id };
    const base = { accountId: f.account, date: f.date, utr: f.utr, remarks: f.remarks, amount: n, ...proof };
    if (kind === 'salary') return paySalaries({ companyId: folder.companyId, month: f.month, rows: [{ folderId: folder.id, salary: n, emi: num(emi), claims: f.withClaims }], ...base });
    if (other) return addStaffPay({ folderId: folder.id, pay: other as 'Bonus' | 'Compensation', ...base });
    if (kind === 'own') return addStaffPay({ folderId: folder.id, subId: sub?.id, gstRate: num(f.gst), ...base });
    if (kind === 'payback') return payBack({ folderId: folder.id, claimId: claim?.t.id || '', ...base });
    if (kind === 'loan-back') return recordEmployeeLoanRecovery({ loanId: loan?.id || '', channel: 'NEFT Transfer', ...base });
    if (kind === 'borrow-back' || kind === 'lend-back') return recordFacilityEvent({ facilityId: debt?.id || '', ...base });
    if (kind === 'claim') {
      const party = await ensure(f.vendor, 'vendor', folder.companyId);
      return Boolean(party) && addExpenses(folder.companyId, '', [{ date: f.date, party: party!, amount: n, gstInclusive: num(f.gst) > 0, gstRate: num(f.gst), remarks: f.remarks, ...proof }], { employee: folder.name, approvedBy: f.approvedBy });
    }
    if (kind === 'loan')
      return createEmployeeLoan({
        companyId: folder.companyId, employeeName: folder.name, department: '', principalAmount: n, interestRate: 0, interestAmount: 0, tenureMonths: months, installmentAmount: each, recoveryMode: 'Auto-Deduct via Monthly Payroll',
        disbursementAccountId: f.account, disbursementDate: f.date, deductFrom: from !== next ? from : undefined, expectedClosureDate: addMonths(f.date, months + monthsBetween(next, from)), purpose: f.remarks, alreadyDisbursed: false, utr: f.utr, ...proof,
      });
    if (kind === 'borrow' || kind === 'lend')
      return createFacility({
        nature: kind === 'lend' ? 'Lending' : 'Borrowing', companyId: folder.companyId, partyName: folder.name, accountId: f.account, principalAmount: n, interestRate: 0, interestAmount: 0, tenureMonths: months, installmentAmount: Math.round(n / months), disbursementDate: f.date, maturityDate: addMonths(f.date, months), utr: f.utr, purpose: f.remarks, ...proof,
      });
    return false;
  };

  const pickOne = (label: string, value: string, rows: Array<[string, string]>) => (
    <Field label={label}>
      <select value={value} onChange={(e) => (setAmount(null), set({ target: e.target.value }))}>
        {rows.map(([id, name]) => (
          <option key={id} value={id}>
            {name}
          </option>
        ))}
      </select>
    </Field>
  );
  const gst = (
    <Field label="Inclusive GST (%)" hint={num(f.gst) > 0 && n > 0 ? `GST ${formatINR(gstInside(n, num(f.gst)))}` : undefined}>
      <input type="number" min="0" max="100" step="0.01" placeholder="0" value={f.gst} onChange={(e) => set({ gst: e.target.value })} />
    </Field>
  );
  const said: Array<string | false | undefined> = !(n > 0)
    ? []
    : kind === 'salary'
      ? [`Expense goes up by ${formatINR(n)}.`, `${bank} pays ${formatINR(net)}.`, num(emi) > 0 && `The loan goes down by ${formatINR(num(emi))}.`, f.withClaims && `Reimbursement of ${formatINR(owedClaims)} is closed.`]
      : own
        ? [`Expense goes up by ${formatINR(n)}.`, 'No bank account changes.', `It stays open until we pay ${who} back.`]
        : kind === 'payback'
          ? ['Expense does not change, it was counted on purchase.', `${bank} pays ${formatINR(n)}.`, after > 0 ? `${formatINR(after)} stays open.` : after === 0 && 'It is then closed.']
          : kind === 'loan'
            ? ['Not an expense.', `${bank} pays ${formatINR(n)}.`, num(f.months) > 0 && `${formatINR(each)} a month from salary, ${formatMonthLabel(from)} to ${formatMonthLabel(shiftMonth(from, Math.ceil(n / each) - 1))}.`]
            : kind === 'borrow'
              ? ['Not income.', `${bank} receives ${formatINR(n)}.`, num(f.months) > 0 && f.date !== '' && `To be returned by ${formatDisplayDate(addMonths(f.date, months))}.`]
              : kind === 'lend'
                ? ['Not an expense.', `${bank} pays ${formatINR(n)}.`, 'Nothing is cut from the salary.', num(f.months) > 0 && f.date !== '' && `To be returned by ${formatDisplayDate(addMonths(f.date, months))}.`]
              : kind === 'lend-back'
                ? [`${bank} receives ${formatINR(n)}.`, after >= 0 && `${formatINR(after)} is left to come back.`]
              : kind === 'loan-back'
                ? [`${bank} receives ${formatINR(n)}.`, after >= 0 && `${formatINR(after)} of the loan is left.`]
                : kind === 'borrow-back'
                  ? ['Not an expense.', `${bank} pays ${formatINR(n)}.`, after >= 0 && `${formatINR(after)} is left to return.`]
                  : [`Expense goes up by ${formatINR(n)}.`, `${bank} pays ${formatINR(n)}.`];
  return (
    <form
      className="space-y-4"
      onSubmit={async (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (await save()) onSaved();
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Employee Name">
          <input readOnly value={folder.name} className="!bg-[#f8fafc]" />
        </Field>
        <Field label="Entry Type *">
          <select required value={kind ? on : ''} onChange={(e) => (setOn(e.target.value), setAmount(null), setEmi(null), set({ target: '' }))}>
            <option value="">Select</option>
            {types.map((t) => (
              <option key={keyOf(t)} value={keyOf(t)}>
                {t.label}
                {t.open ? ` (${formatINR(t.open)} open)` : ''}
              </option>
            ))}
          </select>
        </Field>
        <Field label={own ? 'Bought On *' : 'Transaction Date *'}>
          <input type="date" required value={f.date} onChange={(e) => set({ date: e.target.value })} />
        </Field>
        <Field label="Amount (₹) *" hint={left > 0 && after < 0 ? `Only ${formatINR(left)} is left` : kind === 'salary' && !full ? 'Kept as the monthly salary from now on' : undefined}>
          <input type="number" min="0.01" step="0.01" required placeholder="0.00" value={amount} onChange={(e) => setAmount(e.target.value)} />
        </Field>
        {own ? (
          <>
            <Field label="Bought From *">
              <PartyPicker kind="vendor" companyId={folder.companyId} required placeholder="Select or add a vendor" value={f.vendor} onChange={(vendor) => set({ vendor })} />
            </Field>
            <Field label="Approved By">
              <input placeholder="Who allowed it" value={f.approvedBy} onChange={(e) => set({ approvedBy: e.target.value })} />
            </Field>
            {gst}
          </>
        ) : (
          <>
            <Field label={into ? 'Received In Account *' : 'Paid From Bank Account *'}>
              <select required value={f.account} onChange={(e) => set({ account: e.target.value })}>
                <AccountOptions only={(a) => a.type !== 'Corporate Card'} company={folder.companyId} />
              </select>
            </Field>
            <Field label="UTR / Reference No.">
              <input placeholder="Enter UTR" value={f.utr} onChange={(e) => set({ utr: e.target.value })} />
            </Field>
          </>
        )}
        {kind === 'own' && gst}
        {picked === 'salary' && (
          <>
            <Field label="Salary For" hint={paid > 0 ? `${formatINR(paid)} is already paid for this month` : undefined}>
              <select value={f.month} onChange={(e) => (setAmount(null), setEmi(null), set({ month: e.target.value }))}>
                <PayForOptions />
              </select>
            </Field>
            {!other && loans.length > 0 && (
              <div className="relative">
                <Field label="Loan EMI to Deduct (₹)" hint={`${formatINR(round2(loans.reduce((sum, l) => sum + loanLeft(l), 0)))} of the loan is left`}>
                  <input type="number" min="0" step="0.01" placeholder="0.00" value={emi} onChange={(e) => setEmi(e.target.value)} />
                </Field>
                {num(emi) > 0 && (
                  <button type="button" onClick={() => setEmi('')} className={`${linkBtn} absolute right-0 top-0 !text-[11px]`}>
                    Skip this month
                  </button>
                )}
              </div>
            )}
            {!other && owedClaims > 0 && (
              <label className="flex items-center gap-2.5 text-[13px] sm:col-span-2">
                <input type="checkbox" checked={f.withClaims} onChange={(e) => set({ withClaims: e.target.checked })} /> Pay the open reimbursement of {formatINR(owedClaims)} too
              </label>
            )}
          </>
        )}
        {kind === 'loan' && (
          <>
            <Field label="Return In (Months) *">
              <input type="number" min="1" max="600" required placeholder="For example: 5" value={f.months} onChange={(e) => set({ months: e.target.value })} />
            </Field>
            <Field label="Deduct From Salary Of">
              <select value={from} onChange={(e) => set({ from: e.target.value })}>
                {Array.from({ length: 12 }, (_, i) => shiftMonth(next, i)).map((m) => (
                  <option key={m} value={m}>
                    {formatMonthLabel(m)}
                  </option>
                ))}
              </select>
            </Field>
          </>
        )}
        {(kind === 'borrow' || kind === 'lend') && (
          <Field label="Return In (Months) *">
            <input type="number" min="1" max="600" required placeholder="For example: 3" value={f.months} onChange={(e) => set({ months: e.target.value })} />
          </Field>
        )}
        {kind === 'payback' && claims.length > 1 && pickOne('For', claim?.t.id || '', [['', `Everything (${formatINR(owedClaims)})`], ...claims.map((c): [string, string] => [c.t.id, `${c.t.party}, ${formatDisplayDate(c.t.date)} (${formatINR(c.left)})`])])}
        {kind === 'loan-back' && loans.length > 1 && pickOne('Which Loan', loan.id, loans.map((l) => [l.id, `${l.code} (${formatINR(loanLeft(l))} left)`]))}
        {back.length > 1 && pickOne(kind === 'lend-back' ? 'Which Lending' : 'Which Borrowing', debt.id, back.map((x) => [x.id, `${x.code} (${formatINR(loanLeft(x))} left)`]))}
        <Field label="Remarks" className="sm:col-span-2">
          <textarea rows={2} placeholder="Remarks here..." value={f.remarks} onChange={(e) => set({ remarks: e.target.value })} />
        </Field>
      </div>
      <div className="space-y-1.5">
        <p className="text-[12px] font-medium">Attachment</p>
        <AttachmentField value={file} onChange={setFile} />
      </div>
      {kind && <Effect lines={said} />}
      <FormFoot onCancel={onCancel} />
    </form>
  );
};

/** One popup for everything that can be recorded about an employee. */
export const StaffDialog: React.FC<{ folder?: FolderItem; start?: StaffStart; onSaved?: () => void; onClose: () => void }> = ({ folder, start = {}, onSaved, onClose }) => (
  <Modal open={Boolean(folder)} onClose={onClose} title="New Entry">
    {folder && <Form key={folder.id + (start.kind || '') + (start.subId || '') + (start.claimId || '')} folder={folder} start={start} onSaved={() => (onClose(), onSaved?.())} onCancel={onClose} />}
  </Modal>
);
