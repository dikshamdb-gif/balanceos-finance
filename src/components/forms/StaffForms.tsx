import React, { useMemo, useState } from 'react';
import { useFinance, type PermissionKey } from '../../context/FinanceContext';
import { round2 } from '../../lib/ledger';
import { loanLeft } from '../../lib/loanMath';
import { findFolder } from '../../lib/parties';
import { claimsOf, emisFor, isStaff, loansOf, salaryFor, salaryPaid, standing } from '../../lib/staff';
import type { EntryKind } from '../../lib/subfolders';
import type { FolderItem, SubFolder } from '../../types/finance';
import { currentMonthISO, formatDisplayDate, formatINR, formatMonthLabel, shiftMonth, todayISO } from '../../utils/format';
import { AccountOptions, EmptyState, Field, FormFoot, Section, Table, card, linkBtn } from '../ui/Kit';
import { PartyPicker, useParties } from '../ui/PartyPicker';
import { ExpenseForm } from './EntryForms';
import { BalancePreview, CompanyOptions, EmployeeLoanForm, FacilityEventForm, FacilityForm, RecoveryForm, useAccountFor, useStartCompany, type FormProps } from './Forms';

export type StaffKind = EntryKind | 'raise';
const KIND: Array<{ id: Exclude<StaffKind, 'own'>; label: string; note: string; needs: PermissionKey }> = [
  { id: 'salary', label: 'Salary', note: 'Monthly pay, EMI cut by itself', needs: 'employeeLoans' },
  { id: 'extra', label: 'Bonus & Extra', note: 'Bonus or compensation', needs: 'employeeLoans' },
  { id: 'claim', label: 'Reimbursement', note: 'They bought it for us', needs: 'transactions' },
  { id: 'payback', label: 'Pay Reimbursement', note: 'Closes an open one', needs: 'transactions' },
  { id: 'loan', label: 'Loan', note: 'They will return it', needs: 'employeeLoans' },
  { id: 'loan-back', label: 'Loan Returned', note: 'Paid to us directly', needs: 'employeeLoans' },
  { id: 'borrow', label: 'Borrow', note: 'We will return it', needs: 'borrowLend' },
  { id: 'borrow-back', label: 'Return Borrowed', note: 'We pay it back', needs: 'borrowLend' },
  { id: 'raise', label: 'Salary Change', note: 'Appraisal, no payment', needs: 'employeeLoans' },
];
const num = (s: string) => Number(s) || 0;
const notCard = (a: { type: string }) => a.type !== 'Corporate Card';
const first = (name: string) => name.trim().split(/\s+/)[0];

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

type Mine = FormProps & { who?: FolderItem };
/** The company and the employee, for the forms that are about one person. */
function useWho(who?: FolderItem) {
  const { state } = useFinance();
  const start = useStartCompany();
  const accountFor = useAccountFor();
  const [w, setW] = useState({ company: who?.companyId || start, name: who?.name || '', account: accountFor(who?.companyId || start) });
  const folder = findFolder(state.folders, w.name, w.company);
  const fields = (
    <>
      {!who && state.companies.length > 1 && (
        <Field label="Company">
          <select value={w.company} onChange={(e) => setW({ company: e.target.value, name: '', account: accountFor(e.target.value) })}>
            <CompanyOptions />
          </select>
        </Field>
      )}
      <Field label="Employee *">
        <PartyPicker kind="employee" companyId={w.company} area="transactions" required readOnly={Boolean(who)} placeholder="Select or add an employee" value={w.name} onChange={(name) => setW({ ...w, name })} className={who ? '!bg-[#f8fafc]' : ''} />
      </Field>
    </>
  );
  const account = (label = 'Paid From Account *') => (
    <Field label={label}>
      <select required value={w.account} onChange={(e) => setW({ ...w, account: e.target.value })}>
        <AccountOptions only={notCard} company={w.company} />
      </select>
    </Field>
  );
  return { w, folder, fields, account };
}

/* ---------- Salary: one person or everyone at once ---------- */

interface Pay {
  on: boolean;
  salary: string;
  emi: string;
  claims: boolean;
}
export const SalaryForm: React.FC<Mine> = ({ onDone, onCancel, tabs, who }) => {
  const { state, paySalaries } = useFinance();
  const startCompany = useStartCompany();
  const accountFor = useAccountFor();
  const [f, setF] = useState({ company: who?.companyId || startCompany, month: currentMonthISO(), date: todayISO(), account: accountFor(who?.companyId || startCompany), utr: '', remarks: '' });
  const [one, setOne] = useState(who);
  /** Only what someone changed by hand; the rest follows the month. */
  const [own, setOwn] = useState<Record<string, Partial<Pay>>>({});
  const set = (p: Partial<typeof f>) => setF({ ...f, ...p });
  const rows = useMemo(
    () =>
      state.folders
        .filter((x) => x.companyId === f.company && isStaff(state, x) && (one ? x.id === one.id : !x.left))
        .sort((a, b) => a.name.localeCompare(b.name))
        .map((x) => {
          const full = salaryFor(x, f.month);
          const paid = salaryPaid(state, x.id, f.month);
          const rest = Math.max(0, round2(full - paid));
          const due = emisFor(state, x, f.month);
          const emi = Math.min(rest || Infinity, due.reduce((n, d) => round2(n + d.amount), 0));
          const claims = standing(state, x).claims;
          const o = own[x.id] || {};
          const pay: Pay = { on: one ? true : rest > 0, salary: rest ? String(rest) : '', emi: emi ? String(emi) : '', claims: claims > 0, ...o };
          return { f: x, full, paid, due, claims, taken: round2(state.transactions.filter((t) => t.loanAction === 'recovery' && /payroll/i.test(t.channel || '') && (t.staffMonth || t.date.slice(0, 7)) === f.month && loansOf(state, x).some((l) => l.id === t.loanId)).reduce((n, t) => n + t.amount, 0)), loans: loansOf(state, x).filter((l) => l.status === 'Active'), pay, net: round2(num(pay.salary) - num(pay.emi) + (pay.claims ? claims : 0)) };
        }),
    [state, f.company, f.month, one, own]
  );
  const edit = (id: string, p: Partial<Pay>) => setOwn((o) => ({ ...o, [id]: { ...o[id], ...p } }));
  const used = rows.filter((r) => r.pay.on);
  const sum = (pick: (r: (typeof rows)[number]) => number) => round2(used.reduce((n, r) => n + pick(r), 0));
  const [salary, emi, back, net] = [sum((r) => num(r.pay.salary)), sum((r) => num(r.pay.emi)), sum((r) => (r.pay.claims ? r.claims : 0)), sum((r) => r.net)];
  const bank = state.accounts.find((a) => a.id === f.account)?.displayName || 'The account';
  const box = 'h-[32px] w-[120px] rounded-[8px] border border-[#e2e8f0] bg-white px-2 text-right no-spin disabled:bg-[#f8fafc] disabled:text-[#94a3b8]';
  const me = one && rows[0];
  return (
    <form
      className="flex flex-1 flex-col gap-6"
      onSubmit={(e) => {
        e.preventDefault();
        if (paySalaries({ companyId: f.company, accountId: f.account, date: f.date, month: f.month, utr: f.utr, remarks: f.remarks, rows: used.map((r) => ({ folderId: r.f.id, salary: num(r.pay.salary), emi: num(r.pay.emi), claims: r.pay.claims && r.claims > 0 })) })) onDone();
      }}
    >
      <Section>
        {tabs}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {!one && state.companies.length > 1 && (
            <Field label="Company">
              <select value={f.company} onChange={(e) => (setOwn({}), set({ company: e.target.value, account: accountFor(e.target.value) }))}>
                <CompanyOptions />
              </select>
            </Field>
          )}
          <Field label="Salary For">
            <select value={f.month} onChange={(e) => (setOwn({}), set({ month: e.target.value }))}>
              <MonthOptions />
            </select>
          </Field>
          <Field label="Paid From Account *">
            <select required value={f.account} onChange={(e) => set({ account: e.target.value })}>
              <AccountOptions only={notCard} company={f.company} />
            </select>
          </Field>
          <Field label="Paid On">
            <input type="date" required value={f.date} onChange={(e) => set({ date: e.target.value })} />
          </Field>
          <Field label="UTR / Reference No.">
            <input placeholder="Enter UTR" value={f.utr} onChange={(e) => set({ utr: e.target.value })} />
          </Field>
        </div>
      </Section>
      {me ? (
        <Section
          title={`${me.f.name} — ${formatMonthLabel(f.month)}`}
          right={
            <button type="button" className={linkBtn} onClick={() => setOne(undefined)}>
              Pay everyone instead
            </button>
          }
        >
          {me.paid > 0 && (
            <p className="mb-4 rounded-[8px] border border-[#fde68a] bg-[#fffbeb] px-3 py-2 text-[12px] text-[#92400e]">
              {formatINR(me.paid)} is already paid for {formatMonthLabel(f.month)}. Saving adds to it.
            </p>
          )}
          <div className="max-w-[560px] divide-y divide-[#e2e8f0] rounded-[8px] border border-[#e2e8f0] text-[14px]">
            <label className="flex items-center justify-between gap-4 px-4 py-3">
              <span>
                Salary {!me.full && <span className="block text-[12px] text-[#64748b]">Kept as the monthly salary from now on</span>}
              </span>
              <input type="number" aria-label="Salary" min="0.01" step="0.01" required placeholder="0.00" value={me.pay.salary} onChange={(e) => edit(me.f.id, { salary: e.target.value })} className={box} />
            </label>
            {me.loans.length > 0 && (
              <div className="flex items-center justify-between gap-4 px-4 py-3">
                <span>
                  Loan EMI kept back
                  <span className="block text-[12px] text-[#64748b]">
                    {me.loans.map((l) => `${l.code}: ${formatINR(loanLeft(l))} left`).join(', ')}
                    {me.taken > 0 && `. ${formatINR(me.taken)} for ${formatMonthLabel(f.month)} is already taken`}
                    {num(me.pay.emi) > 0 && (
                      <button type="button" className={`${linkBtn} ml-2 !text-[12px]`} onClick={() => edit(me.f.id, { emi: '' })}>
                        Skip this month
                      </button>
                    )}
                  </span>
                </span>
                <input type="number" aria-label="Loan EMI" min="0" step="0.01" placeholder="0.00" value={me.pay.emi} onChange={(e) => edit(me.f.id, { emi: e.target.value })} className={box} />
              </div>
            )}
            {me.claims > 0 && (
              <label className="flex items-center justify-between gap-4 px-4 py-3">
                <span className="flex items-start gap-2.5">
                  <input type="checkbox" checked={me.pay.claims} onChange={(e) => edit(me.f.id, { claims: e.target.checked })} className="mt-1" />
                  <span>
                    Pay back what they bought for us
                    <span className="block text-[12px] text-[#64748b]">
                      {claimsOf(state.transactions, me.f.id)
                        .filter((c) => c.left > 0)
                        .map((c) => c.t.party)
                        .join(', ')}
                    </span>
                  </span>
                </span>
                <span className="tabular-nums">{me.pay.claims ? `+ ${formatINR(me.claims)}` : '—'}</span>
              </label>
            )}
            <div className="flex items-center justify-between gap-4 bg-[#f8fafc] px-4 py-3 font-semibold">
              <span>Leaves the bank</span>
              <span className="tabular-nums">{formatINR(me.net)}</span>
            </div>
          </div>
        </Section>
      ) : (
        <div className={`${card} overflow-hidden`}>
          <Table heads={['Pay', 'Employee', 'Salary', 'Loan EMI', 'Pay Back Too', 'Leaves the Bank>']} empty={!rows.length && <EmptyState title="No employees in this company" text="Add a folder with the Employee tag first." />}>
            {rows.map((r) => (
              <tr key={r.f.id} className={`[&>td]:px-4 [&>td]:py-2.5 ${r.pay.on ? '' : 'text-[#64748b]'}`}>
                <td className="w-12">
                  <input type="checkbox" className="round-check" aria-label={`Pay ${r.f.name}`} checked={r.pay.on} onChange={(e) => edit(r.f.id, { on: e.target.checked })} />
                </td>
                <td>
                  <p className="font-medium">{r.f.name}</p>
                  <p className="mt-0.5 text-[#64748b]">{r.paid > 0 ? `${formatINR(r.paid)} already paid for ${formatMonthLabel(f.month)}` : r.full ? r.f.description : 'No monthly salary set yet'}</p>
                </td>
                <td>
                  <input type="number" min="0" step="0.01" placeholder="0.00" aria-label={`${r.f.name} salary`} value={r.pay.salary} onChange={(e) => edit(r.f.id, { salary: e.target.value, on: num(e.target.value) > 0 })} className={box} />
                </td>
                <td>{r.loans.length ? <input type="number" min="0" step="0.01" placeholder="0.00" aria-label={`${r.f.name} EMI`} disabled={!r.pay.on} value={r.pay.emi} onChange={(e) => edit(r.f.id, { emi: e.target.value })} className={box} /> : '—'}</td>
                <td>
                  {r.claims > 0 ? (
                    <label className="inline-flex items-center gap-2">
                      <input type="checkbox" disabled={!r.pay.on} checked={r.pay.claims} onChange={(e) => edit(r.f.id, { claims: e.target.checked })} /> {formatINR(r.claims)}
                    </label>
                  ) : (
                    '—'
                  )}
                </td>
                <td className="text-right font-medium">{r.pay.on ? formatINR(r.net) : '—'}</td>
              </tr>
            ))}
          </Table>
        </div>
      )}
      {salary > 0 && <Effect lines={[`Expense goes up by ${formatINR(salary)}.`, `${bank} pays ${formatINR(net)}.`, emi > 0 && `Employee loans go down by ${formatINR(emi)}.`, back > 0 && `${formatINR(back)} we owed is cleared.`]} />}
      <BalancePreview moves={[{ accountId: f.account, change: -net }]} />
      <div className="mt-auto">
        <FormFoot onCancel={onCancel} save={!one && used.length > 1 ? `Pay ${used.length} Salaries` : 'Save'} />
      </div>
    </form>
  );
};

/* ---------- Bonus, compensation ---------- */

/** With `sub` it is an ordinary expense in that sub-folder. */
const ExtraForm: React.FC<Mine & { sub?: SubFolder }> = ({ onDone, onCancel, tabs, who, sub }) => {
  const { addStaffPay } = useFinance();
  const { ensure } = useParties();
  const { state } = useFinance();
  const { w, fields, account } = useWho(who);
  const [f, setF] = useState({ pay: 'Bonus' as 'Bonus' | 'Compensation', amount: '', date: todayISO(), utr: '', remarks: '' });
  const set = (p: Partial<typeof f>) => setF({ ...f, ...p });
  const folder = findFolder(state.folders, w.name, w.company);
  return (
    <form
      className="flex flex-1 flex-col gap-6"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!folder) return void (await ensure(w.name, 'employee', w.company));
        if (addStaffPay({ folderId: folder.id, ...(sub ? { subId: sub.id } : { pay: f.pay }), amount: num(f.amount), accountId: w.account, date: f.date, utr: f.utr, remarks: f.remarks })) onDone();
      }}
    >
      <Section>
        {tabs}
        <div className="grid gap-4 sm:grid-cols-2">
          {fields}
          {sub ? (
            <Field label="Sub-folder">
              <input readOnly value={sub.name} className="!bg-[#f8fafc]" />
            </Field>
          ) : (
            <Field label="Type">
              <select value={f.pay} onChange={(e) => set({ pay: e.target.value as typeof f.pay })}>
                <option>Bonus</option>
                <option>Compensation</option>
              </select>
            </Field>
          )}
          <Field label="Amount (₹) *">
            <input type="number" min="0.01" step="0.01" required placeholder="0.00" value={f.amount} onChange={(e) => set({ amount: e.target.value })} />
          </Field>
          {account()}
          <Field label="Transaction Date">
            <input type="date" required value={f.date} onChange={(e) => set({ date: e.target.value })} />
          </Field>
          <Field label="UTR / Reference No.">
            <input placeholder="Enter UTR" value={f.utr} onChange={(e) => set({ utr: e.target.value })} />
          </Field>
          <Field label="Reason" className="sm:col-span-2">
            <textarea rows={2} placeholder={sub ? 'Remarks here...' : 'For example: Diwali bonus'} value={f.remarks} onChange={(e) => set({ remarks: e.target.value })} />
          </Field>
        </div>
      </Section>
      {num(f.amount) > 0 && <Effect lines={[`Expense goes up by ${formatINR(num(f.amount))}.`, `${state.accounts.find((a) => a.id === w.account)?.displayName || 'The account'} pays ${formatINR(num(f.amount))}.`]} />}
      <BalancePreview moves={[{ accountId: w.account, change: -num(f.amount) }]} />
      <div className="mt-auto">
        <FormFoot onCancel={onCancel} />
      </div>
    </form>
  );
};

/* ---------- Paying back what they bought ---------- */

export const PayBackForm: React.FC<Mine & { claimId?: string }> = ({ onDone, onCancel, tabs, who, claimId = '' }) => {
  const { state, payBack } = useFinance();
  const { w, folder, fields, account } = useWho(who);
  const open = folder ? claimsOf(state.transactions, folder.id).filter((c) => c.left > 0) : [];
  const [f, setF] = useState({ claim: claimId, amount: '', date: todayISO(), utr: '', remarks: '' });
  const [typed, setTyped] = useState(false);
  const set = (p: Partial<typeof f>) => setF({ ...f, ...p });
  const claim = open.find((c) => c.t.id === f.claim);
  const left = round2(claim ? claim.left : open.reduce((n, c) => n + c.left, 0));
  const amount = typed ? f.amount : left ? String(left) : '';
  const after = round2(left - num(amount));
  const page = Boolean(tabs);
  const Box = page ? Section : React.Fragment;
  return (
    <form
      className={page ? 'flex flex-1 flex-col gap-6' : 'space-y-4'}
      onSubmit={(e) => {
        e.preventDefault();
        if (payBack({ folderId: folder?.id || '', claimId: claim?.t.id || '', amount: num(amount), accountId: w.account, date: f.date, utr: f.utr, remarks: f.remarks })) onDone();
      }}
    >
      <Box>
        {tabs}
        <div className="grid gap-4 sm:grid-cols-2">
          {fields}
          <Field label="For" hint={folder && !open.length ? `Nothing is owed to ${folder.name}` : undefined}>
            <select value={claim?.t.id || ''} disabled={!open.length} onChange={(e) => (setTyped(false), set({ claim: e.target.value }))}>
              <option value="">{open.length ? `Everything (${formatINR(open.reduce((n, c) => n + c.left, 0))})` : 'Nothing to pay back'}</option>
              {open.map((c) => (
                <option key={c.t.id} value={c.t.id}>
                  {c.t.party}, {formatDisplayDate(c.t.date)} ({formatINR(c.left)} left)
                </option>
              ))}
            </select>
          </Field>
          <Field label="Amount (₹) *" hint={num(amount) > 0 && left ? (after > 0 ? `${formatINR(after)} will be left` : after < 0 ? `${formatINR(-after)} more than what is left` : 'This clears it') : undefined}>
            <input type="number" min="0.01" step="0.01" required placeholder="0.00" value={amount} onChange={(e) => (setTyped(true), set({ amount: e.target.value }))} />
          </Field>
          {account()}
          <Field label="Transaction Date">
            <input type="date" required value={f.date} onChange={(e) => set({ date: e.target.value })} />
          </Field>
          <Field label="UTR / Reference No.">
            <input placeholder="Enter UTR" value={f.utr} onChange={(e) => set({ utr: e.target.value })} />
          </Field>
          <Field label="Remarks" className="sm:col-span-2">
            <textarea rows={2} placeholder="Remarks here..." value={f.remarks} onChange={(e) => set({ remarks: e.target.value })} />
          </Field>
        </div>
      </Box>
      {folder && num(amount) > 0 && after >= 0 && <Effect lines={['Expense does not change, it was counted when they bought it.', `${state.accounts.find((a) => a.id === w.account)?.displayName || 'The account'} pays ${formatINR(num(amount))}.`, `We owe ${first(folder.name)} ${formatINR(round2(standing(state, folder).claims - num(amount)))} for purchases after this.`]} />}
      <BalancePreview moves={[{ accountId: w.account, change: -num(amount) }]} />
      <div className={page ? 'mt-auto' : ''}>
        <FormFoot onCancel={onCancel} />
      </div>
    </form>
  );
};

/* ---------- Appraisal ---------- */

const RaiseForm: React.FC<Mine> = ({ onDone, onCancel, tabs, who }) => {
  const { state, setSalary } = useFinance();
  const { ensure } = useParties();
  const { w, folder, fields } = useWho(who);
  const [f, setF] = useState({ amount: '', from: currentMonthISO(), note: '' });
  const set = (p: Partial<typeof f>) => setF({ ...f, ...p });
  const now = folder ? salaryFor(folder, f.from) : 0;
  const up = round2(num(f.amount) - now);
  return (
    <form
      className="flex flex-1 flex-col gap-6"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!folder) return void (await ensure(w.name, 'employee', w.company));
        if (setSalary(folder.id, { from: f.from, amount: num(f.amount), note: f.note })) onDone();
      }}
    >
      <Section>
        {tabs}
        <div className="grid gap-4 sm:grid-cols-2">
          {fields}
          <Field label="Salary Now">
            <input readOnly value={now ? formatINR(now) : 'Not set yet'} className="!bg-[#f8fafc]" />
          </Field>
          <Field label="New Monthly Salary (₹) *" hint={now && num(f.amount) && up ? `${formatINR(Math.abs(up))} ${up > 0 ? 'more' : 'less'} (${Math.abs(Math.round((up / now) * 1000) / 10)}%)` : undefined}>
            <input type="number" min="0.01" step="0.01" required placeholder="0.00" value={f.amount} onChange={(e) => set({ amount: e.target.value })} />
          </Field>
          <Field label="From Month">
            <select value={f.from} onChange={(e) => set({ from: e.target.value })}>
              <MonthOptions from={-24} to={12} />
            </select>
          </Field>
          <Field label="Note" className="sm:col-span-2">
            <input placeholder="For example: Yearly appraisal" value={f.note} onChange={(e) => set({ note: e.target.value })} />
          </Field>
        </div>
      </Section>
      {folder && num(f.amount) > 0 && <Effect lines={[`${folder.name}'s salary is ${formatINR(num(f.amount))} from ${formatMonthLabel(f.from)}.`, 'No money moves, and salaries already paid stay as they are.', state.transactions.some((t) => t.staffPay === 'Salary' && t.folderId === folder.id && (t.staffMonth || '') >= f.from) && 'A month already paid at the old salary will show the difference as still to pay.']} />}
      <div className="mt-auto">
        <FormFoot onCancel={onCancel} />
      </div>
    </form>
  );
};

/* ---------- One place for everything about an employee ---------- */

export const StaffEntry: React.FC<FormProps & { kind?: StaffKind; who?: FolderItem; subId?: string }> = ({ kind, who, subId, tabs, onDone, onCancel }) => {
  const { state, can } = useFinance();
  const now = who && standing(state, who);
  const lent = who && loansOf(state, who).some((l) => l.status === 'Active');
  // Paying back is a choice only while there is something to pay back.
  const nothing = (id: StaffKind) => Boolean(now && ((id === 'payback' && !now.claims) || (id === 'borrow-back' && !now.borrowed) || (id === 'loan-back' && !lent)));
  const offered: Array<{ id: string; label: string; note: string }> = [
    ...KIND.filter((k) => can(k.needs) && (k.id === kind || !nothing(k.id))),
    ...(can('transactions') ? who?.subs || [] : []).map((x) => ({ id: x.id, label: x.name, note: 'Expense in this sub-folder' })),
  ];
  const wanted = kind === 'own' ? subId : kind;
  const [on, setOn] = useState<string>(offered.some((k) => k.id === wanted) ? wanted! : offered[0]?.id || 'claim');
  const sub = who?.subs?.find((x) => x.id === on);
  const [existing, setExisting] = useState(false);
  const top = (
    <>
      {tabs}
      <h3 className="mb-3 text-[14px] font-semibold">{who ? `What is this for, ${who.name}?` : 'What is this for?'}</h3>
      <div role="group" aria-label="What is this for" className="mb-5 grid grid-cols-2 gap-2 md:grid-cols-4">
        {offered.map((k) => (
          <button key={k.id} type="button" aria-pressed={on === k.id} onClick={() => setOn(k.id)} className={`rounded-[8px] border px-3 py-2.5 text-left ${on === k.id ? 'border-[#0b63e5] bg-[#eff6ff]' : 'border-[#e2e8f0] hover:bg-[#f8fafc]'}`}>
            <span className={`block text-[13px] font-semibold ${on === k.id ? 'text-[#004cb6]' : ''}`}>{k.label}</span>
            <span className="mt-0.5 block text-[12px] text-[#64748b]">{k.note}</span>
          </button>
        ))}
      </div>
    </>
  );
  const props = { tabs: top, who, onDone, onCancel };
  const start = who && { name: who.name, companyId: who.companyId };
  if (sub) return <ExtraForm key={sub.id} {...props} sub={sub} />;
  if (on === 'borrow-back') return <FacilityEventForm nature="Borrowing" tabs={top} onDone={onDone} onCancel={onCancel} start={start} />;
  if (on === 'salary') return <SalaryForm {...props} />;
  if (on === 'extra') return <ExtraForm {...props} />;
  if (on === 'payback') return <PayBackForm {...props} />;
  if (on === 'raise') return <RaiseForm {...props} />;
  if (on === 'claim') return <ExpenseForm tabs={top} onDone={onDone} onCancel={onCancel} paidBy={start || { name: '', companyId: '' }} />;
  if (on === 'loan-back') return <RecoveryForm tabs={top} onDone={onDone} onCancel={onCancel} start={start} />;
  if (on === 'borrow') return <FacilityForm nature="Borrowing" tabs={top} onDone={onDone} onCancel={onCancel} start={start} />;
  return (
    <EmployeeLoanForm
      key={String(existing)}
      existing={existing}
      tabs={top}
      onDone={onDone}
      onCancel={onCancel}
      start={start}
      swap={
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-[14px] font-semibold">{existing ? 'Loan Already Given Earlier' : 'New Loan'}</h3>
          <button type="button" className={linkBtn} onClick={() => setExisting(!existing)}>
            {existing ? 'New loan' : 'Already given earlier'}
          </button>
        </div>
      }
    />
  );
};
