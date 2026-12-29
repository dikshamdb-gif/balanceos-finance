import React, { useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { useFinance } from '../../context/FinanceContext';
import { addMonths } from '../../lib/ledger';
import type { BorrowLendFacility, BorrowLendNature, EmployeeLoan } from '../../types/finance';
import { formatDisplayDate, formatINR, todayISO } from '../../utils/format';
import { AccountOptions, Choice, Field, FormFoot } from '../ui/Kit';

interface FormProps {
  onDone: () => void;
  onCancel: () => void;
}

const num = (s: string) => Number(s) || 0;

const CompanyOptions: React.FC<{ not?: string }> = ({ not }) => {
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
export const useStartAccount = () => {
  const { state } = useFinance();
  const company = useStartCompany();
  const open = state.accounts.filter((a) => !a.archived && a.type === 'Bank');
  return (open.find((a) => a.companyId === company) || open[0])?.id || '';
};

/** Shows what each account will hold after saving. */
export const BalancePreview: React.FC<{ moves: Array<{ accountId: string; change: number }> }> = ({ moves }) => {
  const { state } = useFinance();
  const rows = moves.flatMap((m) => {
    const a = state.accounts.find((x) => x.id === m.accountId);
    if (!a || !m.change) return [];
    const isCard = a.type === 'Corporate Card';
    const after = a.balance + (isCard ? -m.change : m.change);
    const bad = isCard ? Boolean(a.creditLimit && after > a.creditLimit) : after < 0;
    return [{ a, after, bad, isCard }];
  });
  if (!rows.length) return null;
  const bad = rows.some((r) => r.bad);
  return (
    <div className={`space-y-1 rounded-[8px] border px-4 py-2.5 text-[12px] ${bad ? 'border-[#fecaca] bg-[#fef2f2] text-[#991b1b]' : 'border-[#bfdbfe] bg-[#eff6ff] text-[#1e40af]'}`}>
      {rows.map((r, i) => (
        <p key={i} className="flex flex-wrap items-center gap-1.5">
          {r.bad && <AlertTriangle className="h-3.5 w-3.5 shrink-0" />}
          {r.a.displayName}
          {r.isCard ? ' used' : ''}: {formatINR(r.a.balance)} → <strong>{formatINR(r.after)}</strong>
          {r.bad && (r.isCard ? '(over the card limit)' : '(goes below zero)')}
        </p>
      ))}
    </div>
  );
};

export const TransferForm: React.FC<FormProps & { from?: string; to?: string; amount?: number }> = ({ onDone, onCancel, from, to, amount }) => {
  const { state, addTransfer } = useFinance();
  const start = useStartAccount();
  const [f, setF] = useState({ from: from || start, to: to || '', amount: amount ? String(amount) : '', date: todayISO(), mode: 'NEFT / RTGS', utr: '', remarks: '' });
  const set = (p: Partial<typeof f>) => setF({ ...f, ...p });
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (addTransfer({ companyId: '', fromAccountId: f.from, toAccountId: f.to, amount: num(f.amount), date: f.date, transferMode: f.mode, utr: f.utr, remarks: f.remarks })) onDone();
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="From account">
          <select required value={f.from} onChange={(e) => set({ from: e.target.value })}>
            <AccountOptions only={(a) => a.type !== 'Corporate Card'} />
          </select>
        </Field>
        <Field label="To account or card" hint={state.accounts.find((a) => a.id === f.to)?.type === 'Corporate Card' ? 'Paying a card lowers its used amount' : undefined}>
          <select required value={f.to} onChange={(e) => set({ to: e.target.value })}>
            <AccountOptions only={(a) => a.id !== f.from} />
          </select>
        </Field>
        <Field label="Amount (₹)">
          <input type="number" min="0.01" step="0.01" required value={f.amount} onChange={(e) => set({ amount: e.target.value })} />
        </Field>
        <Field label="Date">
          <input type="date" required value={f.date} onChange={(e) => set({ date: e.target.value })} />
        </Field>
        <Field label="Mode">
          <select value={f.mode} onChange={(e) => set({ mode: e.target.value })}>
            {['NEFT / RTGS', 'IMPS', 'UPI', 'Cheque', 'Cash withdrawal', 'Cash deposit', 'Card bill payment'].map((m) => (
              <option key={m}>{m}</option>
            ))}
          </select>
        </Field>
        <Field label="UTR / reference (optional)">
          <input value={f.utr} onChange={(e) => set({ utr: e.target.value })} />
        </Field>
        <Field label="Note (optional)" className="sm:col-span-2">
          <input value={f.remarks} onChange={(e) => set({ remarks: e.target.value })} />
        </Field>
      </div>
      <BalancePreview moves={[{ accountId: f.from, change: -num(f.amount) }, { accountId: f.to, change: num(f.amount) }]} />
      <FormFoot onCancel={onCancel} save="Transfer funds" />
    </form>
  );
};

export const FacilityForm: React.FC<FormProps & { nature?: BorrowLendNature; lockNature?: boolean }> = ({ onDone, onCancel, nature: start = 'Borrowing', lockNature }) => {
  const { state, createFacility } = useFinance();
  const company = useStartCompany();
  const account = useStartAccount();
  const [nature, setNature] = useState<BorrowLendNature>(start);
  const [f, setF] = useState({ party: '', phone: '', company, toCompany: '', account, toAccount: '', amount: '', rate: '0', tenure: '12', date: todayISO(), utr: '', purpose: '' });
  const set = (p: Partial<typeof f>) => setF({ ...f, ...p });
  const inter = nature === 'Inter-Company';
  const months = Math.max(1, Math.round(num(f.tenure)));
  const name = (id: string) => state.companies.find((c) => c.id === id)?.name || '';
  const maturity = f.date ? addMonths(f.date, months) : '';
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        const ok = createFacility({
          nature,
          companyId: f.company,
          toCompanyId: inter ? f.toCompany : undefined,
          partyName: inter ? `${name(f.company)} → ${name(f.toCompany)}` : f.party,
          contactPhone: f.phone.trim() || undefined,
          accountId: f.account,
          toAccountId: inter ? f.toAccount : undefined,
          principalAmount: num(f.amount),
          interestRate: num(f.rate),
          tenureMonths: months,
          installmentAmount: Math.round(num(f.amount) / months),
          disbursementDate: f.date,
          maturityDate: maturity,
          utr: f.utr,
          purpose: f.purpose,
        });
        if (ok) onDone();
      }}
    >
      {!lockNature && <Choice label="Kind" options={['Borrowing', 'Lending', 'Inter-Company']} value={nature} onChange={(v) => setNature(v as BorrowLendNature)} />}
      {inter && state.companies.length < 2 && <p className="rounded-[8px] bg-[#fffbeb] p-3 text-[12px] text-[#92400e]">Add a second company in Settings first.</p>}
      <div className="grid gap-4 sm:grid-cols-2">
        {inter ? (
          <>
            <Field label="From company (gives)">
              <select value={f.company} onChange={(e) => set({ company: e.target.value, toCompany: e.target.value === f.toCompany ? '' : f.toCompany })}>
                <CompanyOptions />
              </select>
            </Field>
            <Field label="To company (receives)">
              <select required value={f.toCompany} onChange={(e) => set({ toCompany: e.target.value, toAccount: '' })}>
                <option value="">Choose a company</option>
                <CompanyOptions not={f.company} />
              </select>
            </Field>
          </>
        ) : (
          <>
            <Field label={nature === 'Borrowing' ? 'Borrowed from' : 'Lent to'}>
              <input required value={f.party} onChange={(e) => set({ party: e.target.value })} />
            </Field>
            <Field label="Phone (optional)">
              <input type="tel" value={f.phone} onChange={(e) => set({ phone: e.target.value })} />
            </Field>
            <Field label="Company" className="sm:col-span-2">
              <select value={f.company} onChange={(e) => set({ company: e.target.value })}>
                <CompanyOptions />
              </select>
            </Field>
          </>
        )}
        <Field label={nature === 'Borrowing' ? 'Received into' : 'Paid from'}>
          <select required value={f.account} onChange={(e) => set({ account: e.target.value })}>
            <AccountOptions only={(a) => a.type !== 'Corporate Card' && (!inter || a.companyId === f.company)} />
          </select>
        </Field>
        {inter && (
          <Field label="Received into">
            <select required value={f.toAccount} onChange={(e) => set({ toAccount: e.target.value })}>
              <AccountOptions only={(a) => a.type !== 'Corporate Card' && a.companyId === f.toCompany} />
            </select>
          </Field>
        )}
        <Field label="Amount (₹)">
          <input type="number" min="0.01" step="0.01" required value={f.amount} onChange={(e) => set({ amount: e.target.value })} />
        </Field>
        <Field label="Date">
          <input type="date" required value={f.date} onChange={(e) => set({ date: e.target.value })} />
        </Field>
        <Field label="Interest (% a year)">
          <input type="number" min="0" max="100" step="0.01" value={f.rate} onChange={(e) => set({ rate: e.target.value })} />
        </Field>
        <Field label="Tenure (months)" hint={maturity ? `Ends ${formatDisplayDate(maturity)}` : undefined}>
          <input type="number" min="1" max="600" step="1" required value={f.tenure} onChange={(e) => set({ tenure: e.target.value })} />
        </Field>
        <Field label="UTR / reference (optional)">
          <input value={f.utr} onChange={(e) => set({ utr: e.target.value })} />
        </Field>
        <Field label="Purpose (optional)">
          <input value={f.purpose} onChange={(e) => set({ purpose: e.target.value })} />
        </Field>
      </div>
      <BalancePreview
        moves={inter ? [{ accountId: f.account, change: -num(f.amount) }, { accountId: f.toAccount, change: num(f.amount) }] : [{ accountId: f.account, change: nature === 'Borrowing' ? num(f.amount) : -num(f.amount) }]}
      />
      <FormFoot onCancel={onCancel} save="Save" />
    </form>
  );
};

/** One month's simple interest on what is still owed. */
const monthInterest = (f?: BorrowLendFacility) => (f ? Math.round((Math.max(0, f.principalAmount - f.settledAmount) * f.interestRate) / 1200) : 0);

export const FacilityEventForm: React.FC<FormProps & { facility?: BorrowLendFacility; nature?: BorrowLendNature }> = ({ onDone, onCancel, facility, nature }) => {
  const { state, recordFacilityEvent } = useFinance();
  const open = state.facilities.filter((x) => x.status === 'Active' && (!nature || x.nature === nature) && (state.selectedCompanyId === 'all' || x.companyId === state.selectedCompanyId || x.toCompanyId === state.selectedCompanyId));
  const seed = (x?: BorrowLendFacility) => ({
    id: x?.id || '',
    principal: x ? String(Math.min(x.principalAmount - x.settledAmount, x.installmentAmount || x.principalAmount - x.settledAmount)) : '',
    interest: String(monthInterest(x)),
    // Settling an inter-company advance moves the money back the other way.
    account: (x?.nature === 'Inter-Company' ? x.toAccountId : x?.accountId) || '',
    toAccount: (x?.nature === 'Inter-Company' && x.accountId) || '',
  });
  const [f, setF] = useState({ ...seed(facility), date: todayISO(), utr: '', remarks: '' });
  const set = (p: Partial<typeof f>) => setF({ ...f, ...p });
  const x = state.facilities.find((y) => y.id === f.id);
  const inter = x?.nature === 'Inter-Company';
  const total = num(f.principal) + num(f.interest);
  if (!facility && !open.length) return <p className="py-6 text-center text-[13px] text-[#64748b]">Nothing is open to settle.</p>;
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (recordFacilityEvent({ facilityId: f.id, amount: num(f.principal), interestComponent: num(f.interest), accountId: f.account, toAccountId: f.toAccount || undefined, date: f.date, utr: f.utr, remarks: f.remarks })) onDone();
      }}
    >
      {!facility && (
        <Field label="Which one">
          <select required value={f.id} onChange={(e) => set(seed(open.find((y) => y.id === e.target.value)))}>
            <option value="">Choose</option>
            {open.map((y) => (
              <option key={y.id} value={y.id}>
                {y.code} — {y.partyName} ({formatINR(y.principalAmount - y.settledAmount)} left)
              </option>
            ))}
          </select>
        </Field>
      )}
      {x && (
        <p className="rounded-[8px] bg-[#f8fafc] p-3 text-[13px] text-[#475569]">
          {x.code} • {x.partyName} • <strong className="text-[#0f172a]">{formatINR(x.principalAmount - x.settledAmount)}</strong> principal left
        </p>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Principal (₹)">
          <input type="number" min="0" step="0.01" required value={f.principal} onChange={(e) => set({ principal: e.target.value })} />
        </Field>
        <Field label="Interest (₹)" hint={x && x.interestRate > 0 ? `One month at ${x.interestRate}% is ${formatINR(monthInterest(x))}` : undefined}>
          <input type="number" min="0" step="0.01" value={f.interest} onChange={(e) => set({ interest: e.target.value })} />
        </Field>
        <Field label={x?.nature === 'Lending' ? 'Received into' : 'Paid from'}>
          <select required value={f.account} onChange={(e) => set({ account: e.target.value })}>
            <AccountOptions only={(a) => a.type !== 'Corporate Card'} />
          </select>
        </Field>
        {inter && (
          <Field label="Received into">
            <select required value={f.toAccount} onChange={(e) => set({ toAccount: e.target.value })}>
              <AccountOptions only={(a) => a.type !== 'Corporate Card'} />
            </select>
          </Field>
        )}
        <Field label="Date">
          <input type="date" required value={f.date} onChange={(e) => set({ date: e.target.value })} />
        </Field>
        <Field label="UTR / reference (optional)">
          <input value={f.utr} onChange={(e) => set({ utr: e.target.value })} />
        </Field>
        <Field label="Note (optional)">
          <input value={f.remarks} onChange={(e) => set({ remarks: e.target.value })} />
        </Field>
      </div>
      <BalancePreview moves={inter ? [{ accountId: f.account, change: -total }, { accountId: f.toAccount, change: total }] : [{ accountId: f.account, change: x?.nature === 'Lending' ? total : -total }]} />
      <FormFoot onCancel={onCancel} save={`Record ${formatINR(total)}`} />
    </form>
  );
};

export const EmployeeLoanForm: React.FC<FormProps> = ({ onDone, onCancel }) => {
  const { createEmployeeLoan } = useFinance();
  const company = useStartCompany();
  const account = useStartAccount();
  const [kind, setKind] = useState('New loan');
  const [f, setF] = useState({ name: '', dept: '', company, amount: '', recovered: '', tenure: '12', emi: '', mode: 'Auto-Deduct via Monthly Payroll', account, date: todayISO(), purpose: '' });
  const set = (p: Partial<typeof f>) => setF({ ...f, ...p });
  const existing = kind === 'Already given';
  const months = Math.max(1, Math.round(num(f.tenure)));
  const emi = num(f.emi) || Math.ceil(num(f.amount) / months);
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        const ok = createEmployeeLoan({
          companyId: f.company,
          employeeName: f.name,
          department: f.dept.trim(),
          principalAmount: num(f.amount),
          alreadyRecoveredAmount: num(f.recovered),
          interestRate: 0,
          tenureMonths: months,
          installmentAmount: emi,
          recoveryMode: f.mode,
          disbursementAccountId: f.account,
          disbursementDate: f.date,
          expectedClosureDate: addMonths(f.date, months),
          purpose: f.purpose,
          alreadyDisbursed: existing,
        });
        if (ok) onDone();
      }}
    >
      <Choice label="Loan type" options={['New loan', 'Already given']} value={kind} onChange={setKind} />
      {existing && <p className="text-[12px] text-[#475569]">Use this for a loan paid before you started here. No bank balance changes.</p>}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Employee name">
          <input required value={f.name} onChange={(e) => set({ name: e.target.value })} />
        </Field>
        <Field label="Department (optional)">
          <input value={f.dept} onChange={(e) => set({ dept: e.target.value })} />
        </Field>
        <Field label="Company">
          <select value={f.company} onChange={(e) => set({ company: e.target.value })}>
            <CompanyOptions />
          </select>
        </Field>
        <Field label={existing ? 'Account it was paid from' : 'Paid from'}>
          <select required={!existing} value={f.account} onChange={(e) => set({ account: e.target.value })}>
            <AccountOptions only={(a) => a.type !== 'Corporate Card'} />
          </select>
        </Field>
        <Field label="Loan amount (₹)">
          <input type="number" min="0.01" step="0.01" required value={f.amount} onChange={(e) => set({ amount: e.target.value })} />
        </Field>
        {existing && (
          <Field label="Recovered so far (₹)">
            <input type="number" min="0" step="0.01" value={f.recovered} onChange={(e) => set({ recovered: e.target.value })} />
          </Field>
        )}
        <Field label="Date given">
          <input type="date" required value={f.date} onChange={(e) => set({ date: e.target.value })} />
        </Field>
        <Field label="Tenure (months)" hint={f.date ? `Closes ${formatDisplayDate(addMonths(f.date, months))}` : undefined}>
          <input type="number" min="1" max="360" required value={f.tenure} onChange={(e) => set({ tenure: e.target.value })} />
        </Field>
        <Field label="Monthly EMI (₹)" hint={f.emi ? undefined : `Works out to ${formatINR(emi)}`}>
          <input type="number" min="0" step="0.01" value={f.emi} onChange={(e) => set({ emi: e.target.value })} />
        </Field>
        <Field label="Recovery">
          <select value={f.mode} onChange={(e) => set({ mode: e.target.value })}>
            <option>Auto-Deduct via Monthly Payroll</option>
            <option>Bank Transfer / NEFT</option>
            <option>Cash</option>
          </select>
        </Field>
        <Field label="Purpose (optional)" className="sm:col-span-2">
          <input value={f.purpose} onChange={(e) => set({ purpose: e.target.value })} />
        </Field>
      </div>
      {!existing && <BalancePreview moves={[{ accountId: f.account, change: -num(f.amount) }]} />}
      <FormFoot onCancel={onCancel} save="Save loan" />
    </form>
  );
};

export const RecoveryForm: React.FC<FormProps & { loan?: EmployeeLoan }> = ({ onDone, onCancel, loan }) => {
  const { state, recordEmployeeLoanRecovery } = useFinance();
  const open = state.employeeLoans.filter((l) => l.status === 'Active' && (state.selectedCompanyId === 'all' || l.companyId === state.selectedCompanyId));
  const seed = (l?: EmployeeLoan) => ({ id: l?.id || '', amount: l ? String(Math.min(l.principalAmount - l.recoveredAmount, l.installmentAmount || l.principalAmount)) : '', account: l?.disbursementAccountId || '' });
  const [f, setF] = useState({ ...seed(loan), channel: 'Payroll Salary Deduction', date: todayISO(), utr: '', remarks: '' });
  const set = (p: Partial<typeof f>) => setF({ ...f, ...p });
  const l = state.employeeLoans.find((x) => x.id === f.id);
  if (!loan && !open.length) return <p className="py-6 text-center text-[13px] text-[#64748b]">No employee loan is open.</p>;
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (recordEmployeeLoanRecovery({ loanId: f.id, accountId: f.account, amount: num(f.amount), channel: f.channel, date: f.date, utr: f.utr, remarks: f.remarks })) onDone();
      }}
    >
      {!loan && (
        <Field label="Employee loan">
          <select required value={f.id} onChange={(e) => set(seed(open.find((x) => x.id === e.target.value)))}>
            <option value="">Choose</option>
            {open.map((x) => (
              <option key={x.id} value={x.id}>
                {x.code} — {x.employeeName} ({formatINR(x.principalAmount - x.recoveredAmount)} left)
              </option>
            ))}
          </select>
        </Field>
      )}
      {l && (
        <p className="rounded-[8px] bg-[#f8fafc] p-3 text-[13px] text-[#475569]">
          {l.employeeName} • {l.code} • <strong className="text-[#0f172a]">{formatINR(l.principalAmount - l.recoveredAmount)}</strong> left
        </p>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Amount (₹)">
          <input type="number" min="0.01" step="0.01" required value={f.amount} onChange={(e) => set({ amount: e.target.value })} />
        </Field>
        <Field label="How it was recovered">
          <select value={f.channel} onChange={(e) => set({ channel: e.target.value })}>
            <option>Payroll Salary Deduction</option>
            <option>NEFT Transfer</option>
            <option>UPI</option>
            <option>Cash</option>
          </select>
        </Field>
        <Field label="Into account">
          <select required value={f.account} onChange={(e) => set({ account: e.target.value })}>
            <AccountOptions only={(a) => a.type !== 'Corporate Card'} />
          </select>
        </Field>
        <Field label="Date">
          <input type="date" required value={f.date} onChange={(e) => set({ date: e.target.value })} />
        </Field>
        <Field label="Reference (optional)">
          <input value={f.utr} onChange={(e) => set({ utr: e.target.value })} />
        </Field>
        <Field label="Note (optional)">
          <input value={f.remarks} onChange={(e) => set({ remarks: e.target.value })} />
        </Field>
      </div>
      <BalancePreview moves={[{ accountId: f.account, change: num(f.amount) }]} />
      <FormFoot onCancel={onCancel} save="Record recovery" />
    </form>
  );
};

export const WithdrawForm: React.FC<FormProps & { partnerId?: string }> = ({ onDone, onCancel, partnerId }) => {
  const { state, recordWithdrawal } = useFinance();
  const company = useStartCompany();
  const account = useStartAccount();
  const [f, setF] = useState({ partner: partnerId || state.partners[0]?.id || '', amount: '', type: 'Monthly Drawing', account, company, date: todayISO(), utr: '', remarks: '' });
  const set = (p: Partial<typeof f>) => setF({ ...f, ...p });
  const usage = (id: string) => {
    const p = state.partners.find((x) => x.id === id);
    const limit = p?.monthlyLimit || state.withdrawalPolicy.globalMonthlyLimit;
    const used = state.withdrawals.filter((w) => w.partnerId === id && w.status === 'Completed' && w.date.startsWith(f.date.slice(0, 7))).reduce((n, w) => n + w.amount, 0);
    return { limit, left: limit - used };
  };
  if (!state.partners.length) return <p className="py-6 text-center text-[13px] text-[#64748b]">Add a partner on the Withdrawals page first.</p>;
  const u = usage(f.partner);
  const over = num(f.amount) > u.left;
  const held = over && (state.withdrawalPolicy.pausePayoutOnOverLimit || state.withdrawalPolicy.requireFounderApproval);
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (recordWithdrawal({ partnerId: f.partner, companyId: f.company, accountId: f.account, amount: num(f.amount), withdrawalType: f.type, date: f.date, utr: f.utr, remarks: f.remarks })) onDone();
      }}
    >
      <div className="grid gap-2.5 sm:grid-cols-3">
        {state.partners.map((p) => (
          <button key={p.id} type="button" aria-pressed={f.partner === p.id} onClick={() => set({ partner: p.id })} className={`rounded-[8px] border p-3 text-left ${f.partner === p.id ? 'border-[#004cb6] bg-[#eff6ff]' : 'border-[#e2e8f0]'}`}>
            <p className="text-[13px] font-semibold">{p.name}</p>
            <p className="text-[11px] text-[#475569]">Left this month: {formatINR(Math.max(0, usage(p.id).left))}</p>
          </button>
        ))}
      </div>
      {over && (
        <p className="flex items-start gap-2.5 rounded-[8px] border border-[#fde68a] bg-[#fffbeb] p-3 text-[12px] text-[#92400e]">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            This passes the {formatINR(u.limit)} monthly limit. {held ? 'It will wait for Founder approval and no money moves until then.' : 'It will be paid, and an alert is added.'}
          </span>
        </p>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Amount (₹)">
          <input type="number" min="0.01" step="0.01" required value={f.amount} onChange={(e) => set({ amount: e.target.value })} />
        </Field>
        <Field label="Type">
          <select value={f.type} onChange={(e) => set({ type: e.target.value })}>
            <option>Monthly Drawing</option>
            <option>Profit Share</option>
            <option>Partner Reimbursement</option>
          </select>
        </Field>
        <Field label="Paid from">
          <select required value={f.account} onChange={(e) => set({ account: e.target.value })}>
            <AccountOptions only={(a) => a.type !== 'Corporate Card'} />
          </select>
        </Field>
        <Field label="Company">
          <select value={f.company} onChange={(e) => set({ company: e.target.value })}>
            <CompanyOptions />
          </select>
        </Field>
        <Field label="Date">
          <input type="date" required value={f.date} onChange={(e) => set({ date: e.target.value })} />
        </Field>
        <Field label="UTR / reference (optional)">
          <input value={f.utr} onChange={(e) => set({ utr: e.target.value })} />
        </Field>
        <Field label="Note (optional)" className="sm:col-span-2">
          <input value={f.remarks} onChange={(e) => set({ remarks: e.target.value })} />
        </Field>
      </div>
      {!held && <BalancePreview moves={[{ accountId: f.account, change: -num(f.amount) }]} />}
      <FormFoot onCancel={onCancel} save={held ? 'Send for approval' : 'Record withdrawal'} />
    </form>
  );
};
