import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Download, FileUp, Plus } from 'lucide-react';
import { isOffered } from '../../lib/features';
import { loanInterest, loanLeft, loanPaid } from '../../lib/loanMath';
import { PAGE_PERMISSION, useFinance } from '../../context/FinanceContext';
import { useKept } from '../../context/trail';
import { finds, placeName, subChoices, subOf } from '../../lib/subfolders';
import { dueWithout, invoicesFor, likelyTds, noteFor } from '../../lib/receipts';
import { findFolder, same } from '../../lib/parties';
import { claimLeft, isStaff } from '../../lib/staff';
import { netOfPay } from '../../lib/staffPay';
import { bankAfterTds, inPeriod, round2 } from '../../lib/ledger';
import { choiceForSub, dependentsOf, detach, kindOf, KINDS, startChoice, type BankChoice, type BankKind } from '../../lib/categorize';
import type { AppState, BorrowLendNature, Invoice, RecordPage, StaffPay, Transaction, TransactionType } from '../../types/finance';
import { currentMonthISO, formatDisplayDate, formatINR, formatMoney, formatMonthLabel, formatUSD } from '../../utils/format';
import { ExpenseForm, IncomeForm } from '../forms/EntryForms';
import { FacilityEventForm, FacilityForm, TransferForm, WithdrawForm } from '../forms/Forms';
import { PayForOptions } from '../forms/StaffDialog';
import { StaffEntry, type StaffKind } from '../forms/StaffForms';
import { ExtraCell, KindOptions, KindSelect, TargetCell, useSettleParty, useSuggest } from '../forms/BankCategory';
import { ImportWizard } from '../forms/ImportWizard';
import { Badge, toneForStatus, toneForTxnType } from '../ui/Badge';
import { Icon } from '../ui/Icon';
import { AccountOptions, AttachmentField, AttachmentView, Back, EmptyState, Facts, Field, FilterSelect, FormFoot, MonthPager, OverInvoice, PageHead, Pager, RowMenu, SearchBox, Section, Segmented, Table, Tile, Two, UnderTabs, card, dangerBtn, inputCls, linkBtn, plainBtn, primaryBtn, useCompanySwitch, useConfirm, useExport, usePaged, usePeriods, type Attachment } from '../ui/Kit';
import { Modal } from '../ui/Modal';
import { PartyPicker, useParties } from '../ui/PartyPicker';

export type EntryFormMode = 'expense' | 'income' | 'transfer' | 'employee' | 'withdraw' | 'borrow' | 'lend' | 'inter-company';
const TABS: Array<[string, string, string]> = [
  ['income', 'Income / Receipt', 'tab-income'],
  ['expense', 'Expense / Payout', 'tab-expense'],
  ['transfer', 'Account Transfer', 'tab-transfer'],
  ['borrow', 'Borrow, lend & Inter', 'tab-borrow'],
  ['employee', 'Employee', 'tab-loan'],
  ['withdraw', 'Partner Withdrawal', 'tab-withdraw'],
];
const NATURE: Partial<Record<EntryFormMode, BorrowLendNature>> = { borrow: 'Borrowing', lend: 'Lending', 'inter-company': 'Inter-Company' };
const TYPES: TransactionType[] = ['Income', 'Expense', 'Transfer', 'Borrow', 'Lend', 'Inter-Company', 'Employee Loan', 'Reimbursement', 'Partner Withdraw'];

/** +1 money came in, -1 it went out, 0 it moved between own accounts. */
const sign = (t: Transaction) => {
  if (t.type === 'Transfer' || t.type === 'Inter-Company') return 0;
  if (t.type === 'Income' || (t.type === 'Employee Loan' && t.loanAction !== 'disburse') || (t.type === 'Borrow' && t.facilityAction === 'create') || (t.type === 'Lend' && t.facilityAction === 'event')) return 1;
  return -1;
};
/** Green with + for money in, red with - for money out, blue for a move that leaves the chosen company's total as it was. */
export const Amount: React.FC<{ t: Transaction }> = ({ t }) => {
  const { state } = useFinance();
  const viewed = state.selectedCompanyId;
  const owner = (id?: string) => state.accounts.find((a) => a.id === id)?.companyId;
  // Seen from one company, money sent to another company is money out.
  const crosses = !sign(t) && viewed !== 'all' && t.toAccountId && owner(t.accountId) !== owner(t.toAccountId);
  const s = !crosses ? sign(t) : owner(t.accountId) === viewed ? -1 : owner(t.toAccountId) === viewed ? 1 : 0;
  return (
    <span className={`whitespace-nowrap font-medium ${s > 0 ? 'text-[#15803d]' : s < 0 ? 'text-[#b91c1c]' : 'text-[#004cb6]'}`}>
      {s > 0 ? '+ ' : s < 0 ? '- ' : ''}
      {formatINR(t.amount)}
    </span>
  );
};

/** `about` is what an employee entry is for and whose folder it was opened from. */
const NewEntry: React.FC<{ mode: EntryFormMode; about: string[]; onMode: (m: EntryFormMode) => void; onDone: () => void; onCancel: () => void }> = ({ mode, about, onMode, onDone, onCancel }) => {
  const { state } = useFinance();
  const who = state.folders.find((x) => x.id === about[1]);
  const [fresh, setFresh] = useState(false);
  const nature = NATURE[mode];
  const pick = (m: string) => {
    setFresh(false);
    onMode(m as EntryFormMode);
  };
  const tabs = (
    <div className="mb-4">
      <Segmented label="Transaction type" value={nature ? 'borrow' : mode} onChange={pick} options={TABS.map(([id, label, icon]) => ({ id, label, icon: <Icon name={icon} /> }))} />
    </div>
  );
  const props = { onDone, onCancel, tabs: who ? undefined : tabs };
  const link = (label: string) => (
    <button type="button" className={linkBtn} onClick={() => setFresh(!fresh)}>
      {label}
    </button>
  );
  const kinds = nature && (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
      <UnderTabs
        small
        label="Borrow or lend"
        value={mode}
        onChange={pick}
        options={[
          { id: 'borrow', label: 'Borrowing' },
          { id: 'lend', label: 'Lending' },
          { id: 'inter-company', label: 'Inter-Company' },
        ]}
      />
      {link(fresh ? (nature === 'Inter-Company' ? 'Record Existing' : `Record Existing ${nature}`) : nature === 'Inter-Company' ? 'New Inter Company' : `New ${nature}`)}
    </div>
  );
  return (
    <div className="flex min-h-[calc(100dvh-136px)] flex-col gap-6">
      <div>
        <Back onClick={onCancel} />
      </div>
      {mode === 'expense' && <ExpenseForm {...props} />}
      {mode === 'income' && <IncomeForm {...props} />}
      {mode === 'transfer' && <TransferForm {...props} />}
      {mode === 'withdraw' && <WithdrawForm {...props} />}
      {mode === 'employee' && <StaffEntry key={about.join()} {...props} kind={about[0] as StaffKind} who={who} />}
      {nature && (fresh ? <FacilityForm key={nature} nature={nature} {...props} swap={kinds} /> : <FacilityEventForm key={nature} nature={nature} {...props} swap={kinds} />)}
    </div>
  );
};

const EditForm: React.FC<{ t: Transaction; onDone: () => void }> = ({ t, onDone }) => {
  const { state, can, updateTransaction, reclassifyTransaction } = useFinance();
  const settle = useSettleParty();
  const { ensure } = useParties();
  const [link, setLink] = useState(t.invoiceId || '');
  const bill = t.type === 'Income' ? state.invoices.find((i) => i.id === link) : undefined;
  const usd = bill ? bill.currency === 'USD' : t.currency === 'USD';
  const inv = usd ? undefined : bill;
  // What the invoice needs without this receipt.
  const due = inv ? dueWithout(inv, t) : 0;
  const was = kindOf(t);
  /** The loan or partner this entry is booked against can be corrected without changing the type. */
  const relink = ['borrow-repay', 'lend-back', 'employee-back', 'employee-paid-back', 'withdraw'].includes(was);
  const first: BankChoice = { ...startChoice(was), target: relink ? t.claimId || t.facilityId || t.loanId || t.partnerId || '' : '', extra: '' };
  const [c, setC] = useState(first);
  const moved = c.kind !== was;
  const changed = moved || c.target !== first.target || c.extra !== first.extra;
  const books = useMemo(() => detach(state, t), [state, t]);
  const linked = moved ? dependentsOf(state.transactions, t) : [];
  const opened = moved ? state.facilities.find((x) => t.facilityAction === 'create' && x.id === t.facilityId)?.code || state.employeeLoans.find((x) => t.loanAction === 'disburse' && x.id === t.loanId)?.code : undefined;
  const plain = c.kind === 'income' || c.kind === 'expense';
  const two = !moved && (t.type === 'Transfer' || t.type === 'Inter-Company');
  const [f, setF] = useState({ date: t.date, party: t.party, account: t.accountId, to: t.toAccountId || '', amount: String(t.amount), gst: String((t.gstInclusive && t.gstRate) || ''), tds: String(t.tdsAmount || ''), utr: t.utr || '', remarks: t.remarks });
  const [file, setFile] = useState<Attachment | null>(t.attachmentName ? { name: t.attachmentName, id: t.attachmentId } : null);
  const [pay, setPay] = useState({ kind: (t.staffPay || '') as StaffPay | '', sub: t.subId || '', month: t.staffMonth || t.date.slice(0, 7) });
  const buyer = state.folders.find((x) => x.id === t.paidById);
  const folder = findFolder(state.folders, f.party, t.companyId);
  // An older payment to an employee is sorted here: salary, bonus or neither.
  const staff = was === 'expense' && !moved && !t.paidById && can('employeeLoans') && Boolean(t.staffPay || (folder && isStaff(state, folder)));
  /** The tabs of this employee's folder that money going out can belong to. */
  const subs = staff && folder ? subChoices(state, folder, 'out', can).filter((x) => x.kind !== 'claim') : [];
  const set = (p: Partial<typeof f>) => setF({ ...f, ...p });
  const choose = (id: string) => {
    const next = state.invoices.find((i) => i.id === id);
    const party = next?.client || f.party;
    setLink(id);
    set({ party, tds: next ? String((next.currency === 'INR' && (id === t.invoiceId ? t.tdsAmount : likelyTds(next, t, Number(f.amount) || 0))) || '') : f.tds, remarks: id === (t.invoiceId || '') ? t.remarks : noteFor(f.remarks, next, party) });
  };
  const bills = invoicesFor(state, t, f.party);
  const billOption = (i: Invoice, client = '') => (
    <option key={i.id} value={i.id}>
      {i.invoiceNo}
      {client && ` — ${client}`} ({i.id === t.invoiceId ? 'linked now' : `${formatMoney(dueWithout(i, t), i.currency)} due`})
    </option>
  );
  const retype = (kind: BankKind) => {
    if (kind === was) {
      setC(first);
      set({ account: t.accountId, remarks: t.remarks });
      return;
    }
    const into = KINDS[kind].dir === 'in';
    const own = t.bank?.accountId || (into && t.toAccountId) || t.accountId;
    const card = kind !== 'expense' && state.accounts.find((a) => a.id === own)?.type === 'Corporate Card';
    setC({ ...startChoice(kind), party: KINDS[kind].party && !t.toAccountId ? c.party || t.party : '' });
    // The loan's code was put in front of the note; it means nothing once the entry is something else.
    set({ account: card ? '' : own, remarks: t.remarks.replace(/^(BL|LN)-\d+ — /, '') });
  };
  // Moving an entry to another company's account moves it to that company, but only when its type changes too.
  const company = f.account === t.accountId && !t.toAccountId ? t.companyId : state.accounts.find((a) => a.id === f.account)?.companyId || t.companyId;
  const take = (next: BankChoice) => {
    if (next.kind !== was || was !== 'expense') return setC(next);
    // Back to the expense it was: the fields of this form say the rest.
    setC(first);
    setPay({ ...pay, kind: next.pay || '', sub: next.subId || '' });
    if (next.party) set({ party: next.party });
  };
  const cat = { value: c, onChange: take, accountId: f.account, companyId: company, amount: Number(f.amount) || 0, date: f.date, dir: KINDS[c.kind].dir, name: 'Entry', books: typeof books === 'string' ? undefined : books, className: inputCls };
  const k = KINDS[c.kind];
  const taxed = plain && (moved || !usd) && !(staff && pay.kind);
  const gstShown = !c.invoiceId && (moved || !bill);
  /** Half-width fields above the UTR. After an odd number it takes the free half, so no gap is left. */
  const cells = 5 + [was === 'income' && !moved, staff, staff && Boolean(pay.kind), two, moved && k.extra === 'months', taxed && gstShown, taxed && !buyer].filter(Boolean).length;
  const targetLabel = k.party === 'employee' ? 'Employee' : k.party ? 'Vendor / Party' : k.pick === 'partner' ? 'Partner' : k.pick === 'loan' ? 'Employee Loan' : k.pick === 'claim' ? 'What Is Paid Back' : k.pick === 'facility' ? 'Loan' : k.dir === 'in' ? 'From Account' : 'To Account';
  return (
    <form
      className="space-y-4"
      onSubmit={async (e) => {
        e.preventDefault();
        const gst = staff && pay.kind ? 0 : Number(f.gst) || 0;
        const fields = { date: f.date, remarks: f.remarks, accountId: f.account, amount: Number(f.amount) || 0, gstInclusive: gst > 0, gstRate: gst, tdsAmount: Number(f.tds) || 0, utr: f.utr, attachmentName: file?.name, attachmentId: file?.id };
        if (changed) {
          const choice = await settle(c, company);
          if (choice && reclassifyTransaction(t.id, { ...fields, party: choice.party }, choice)) onDone();
          return;
        }
        const party = plain && f.party.trim() !== t.party ? await ensure(f.party, t.type === 'Income' ? 'client' : 'vendor', t.companyId) : f.party;
        if (!party) return;
        if (updateTransaction(t.id, { ...fields, party, toAccountId: f.to || undefined, invoiceId: t.type === 'Income' ? link : undefined, ...(staff ? { staffPay: pay.kind, staffMonth: pay.month, subId: pay.sub } : {}) })) onDone();
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Transaction Date">
          <input type="date" required value={f.date} onChange={(e) => set({ date: e.target.value })} />
        </Field>
        <Field label="Type">
          <select value={c.kind} disabled={Boolean(buyer)} onChange={(e) => retype(e.target.value as BankKind)}>
            <KindOptions dir={t.bank?.dir || KINDS[was].dir} />
          </select>
        </Field>
        {moved || relink ? (
          <div className="min-w-0 space-y-1.5">
            <p className="text-[12px] font-medium">{targetLabel}</p>
            <TargetCell {...cat} />
          </div>
        ) : (
          <Field label="Vendor / Party">
            <PartyPicker
              kind={t.type === 'Income' ? 'client' : t.staffPay ? 'employee' : 'vendor'}
              companyId={t.companyId}
              required
              readOnly={!plain}
              value={f.party}
              onChange={(party) => {
                // An invoice of another client can not stay linked.
                const off = bill && !same(bill.client, party);
                if (off) setLink('');
                set({ party, ...(off ? { remarks: noteFor(f.remarks, undefined, party) } : {}) });
              }}
            />
          </Field>
        )}
        {was === 'income' && !moved && (
          <Field label="Linked Invoice" hint={bill && usd && t.currency !== 'USD' ? `Counts as paying the ${formatMoney(dueWithout(bill, t), 'USD')} due in full.` : !bills.mine.length ? `No open invoice for ${f.party || 'this client'}. Create it in Invoices, then choose it here.` : undefined}>
            <select value={bill?.id || ''} onChange={(e) => choose(e.target.value)}>
              <option value="">Direct income (no invoice)</option>
              {bills.mine.map((i) => billOption(i))}
              {bills.others.length > 0 && <optgroup label="Other clients">{bills.others.map((i) => billOption(i, i.client))}</optgroup>}
            </select>
          </Field>
        )}
        {staff && (
          <Field label="Subfolder">
            <select
              value={folder?.subs?.some((x) => x.id === pay.sub) ? pay.sub : pay.kind ? 'salary' : ''}
              onChange={(e) => {
                const sub = subs.find((x) => (x.subId || x.kind) === e.target.value);
                if (!sub || sub.kind === 'own') return setPay({ ...pay, kind: '', sub: sub?.subId || '' });
                if (sub.kind === 'salary') return setPay({ ...pay, kind: 'Salary', sub: '' });
                // The other subfolders hold loans and repayments, so the entry becomes one.
                const next = choiceForSub(state, folder!, sub, Number(f.amount) || 0);
                retype(next.kind);
                setC(next);
              }}
            >
              <option value="">Not sorted</option>
              {subs.map((x) => (
                <option key={x.subId || x.kind} value={x.subId || x.kind}>
                  {x.label}
                </option>
              ))}
            </select>
          </Field>
        )}
        <Field label="Amount (₹)" hint={plain && Number(f.tds) > 0 ? 'After TDS' : !changed && t.interestComponent ? `Includes ${formatINR(t.interestComponent)} interest` : undefined}>
          <input type="number" min={inv && Number(f.tds) > 0 ? 0 : 0.01} step="0.01" required value={f.amount} onChange={(e) => set({ amount: e.target.value })} />
        </Field>
        {buyer ? (
          <Field label="Paid By" hint="From their own money, so no account changed">
            <input readOnly value={buyer.name} className="!bg-[#f8fafc]" />
          </Field>
        ) : (
          <Field label={two ? 'From Account' : 'Account'}>
            <select required value={f.account} onChange={(e) => set({ account: e.target.value })}>
              <AccountOptions keep={t.accountId} company={two ? 'all' : t.companyId} only={(a) => a.type !== 'Corporate Card' || c.kind === 'expense'} />
            </select>
          </Field>
        )}
        {staff && pay.kind && (
          <Field label="Salary For">
            <select
              value={pay.kind === 'Salary' ? pay.month : pay.kind}
              onChange={(e) => {
                const month = /^\d/.test(e.target.value);
                setPay({ ...pay, kind: month ? 'Salary' : (e.target.value as StaffPay), ...(month ? { month: e.target.value } : {}) });
              }}
            >
              <PayForOptions keep={pay.month} />
            </select>
          </Field>
        )}
        {two && (
          <Field label="To Account">
            <select required value={f.to} onChange={(e) => set({ to: e.target.value })}>
              <AccountOptions keep={t.toAccountId} />
            </select>
          </Field>
        )}
        {moved && k.extra === 'months' && (
          <div className="min-w-0 space-y-1.5">
            <p className="text-[12px] font-medium">Tenure (Months)</p>
            <ExtraCell {...cat} />
          </div>
        )}
        {taxed && (
          <>
            {gstShown && (
              <Field label="Inclusive GST (%)">
                <input type="number" min="0" max="100" step="0.01" placeholder="0" value={f.gst} onChange={(e) => set({ gst: e.target.value })} />
              </Field>
            )}
            {!buyer && (
              <Field label="TDS (₹)">
                <input type="number" min="0" step="0.01" placeholder="0.00" value={f.tds} onChange={(e) => set({ tds: e.target.value, ...(inv && !moved ? { amount: String(bankAfterTds(due, Number(f.amount) || 0, Number(f.tds) || 0, Number(e.target.value) || 0)) } : {}) })} />
              </Field>
            )}
          </>
        )}
        <Field label="UTR / Bank Ref" className={cells % 2 ? '' : 'sm:col-span-2'}>
          <input value={f.utr} onChange={(e) => set({ utr: e.target.value })} />
        </Field>
        <Field label="Narration / Notes" className="sm:col-span-2">
          <textarea rows={2} value={f.remarks} onChange={(e) => set({ remarks: e.target.value })} />
        </Field>
      </div>
      {moved && t.bank && KINDS[c.kind].dir !== t.bank.dir && <p className="rounded-[8px] border border-[#fde68a] bg-[#fffbeb] px-3 py-2 text-[12px] text-[#92400e]">The bank statement shows money {t.bank.dir === 'in' ? 'coming in' : 'going out'} for this entry.</p>}
      {opened && (
        <p role="status" className="rounded-[8px] border border-[#fde68a] bg-[#fffbeb] px-3 py-2 text-[12px] text-[#92400e]">
          {typeof books === 'string' ? `${books}.` : `${opened} was opened by this entry and will be removed.${linked.length ? ` ${linked.map((x) => x.txnCode).join(', ')} will move to Incomplete, so you can choose the right type there too.` : ''}`}
        </p>
      )}
      {inv && !moved && <OverInvoice due={due} bank={Number(f.amount) || 0} tds={Number(f.tds) || 0} onFix={(n) => set({ amount: String(n) })} />}
      <div className="space-y-1.5">
        <p className="text-[12px] font-medium">Attachment</p>
        <AttachmentField value={file} onChange={setFile} />
      </div>
      <FormFoot onCancel={onDone} />
    </form>
  );
};

const deleteText = (list: Transaction[]) => {
  if (list.length === 1 && list[0].paidById) return 'The employee is no longer owed this amount. This can not be undone.';
  const linked = list.some((t) => t.facilityAction === 'create' || t.loanAction === 'disburse');
  return `Account balances are put back.${list.some((t) => t.invoiceId) ? ' The invoice becomes due again.' : ''}${linked ? ' The loan and all its entries go too.' : ''}${list.some((t) => t.staffPay === 'Salary' && t.payId) ? ' The EMI and anything paid back with this salary go too.' : ''} This can not be undone.`;
};

const RefLink: React.FC<{ open: () => void; children: React.ReactNode }> = ({ open, children }) => (
  <button type="button" onClick={open} className="text-left font-medium text-[#004cb6] hover:underline">
    {children}
  </button>
);

/** The invoice, loan or withdrawal an entry belongs to. */
function linkedRecord(s: AppState, t: Transaction): { page: RecordPage; id: string; code: string; title: string; status: string; facts: Array<[string, string]> } | null {
  const inv = s.invoices.find((i) => i.id === t.invoiceId);
  if (inv) {
    const m = (n: number) => formatMoney(n, inv.currency);
    return { page: 'invoices', id: inv.id, code: inv.invoiceNo, title: 'Linked Invoice', status: inv.status, facts: [['Client', inv.client], ['Due Date', formatDisplayDate(inv.dueDate)], ['Invoice Total', m(inv.totalAmount)], ['Received', m(inv.paidAmount)], ['Remaining', m(Math.max(0, inv.totalAmount - inv.paidAmount))]] };
  }
  const f = s.facilities.find((x) => x.id === t.facilityId);
  if (f) {
    const inter = f.nature === 'Inter-Company';
    return { page: 'borrow-lend', id: f.id, code: f.code, title: `Linked ${inter ? 'Inter-Company Record' : f.nature}`, status: f.status, facts: [[inter ? 'Companies' : f.nature === 'Borrowing' ? 'Lender' : 'Borrower', f.partyName], ['Maturity Date', formatDisplayDate(f.maturityDate)], ['Principal', formatINR(f.principalAmount)], ['Interest', formatINR(loanInterest(f))], [f.nature === 'Lending' ? 'Recovered' : 'Settled', formatINR(loanPaid(f))], ['Remaining', formatINR(loanLeft(f))]] };
  }
  const l = s.employeeLoans.find((x) => x.id === t.loanId);
  if (l) return { page: 'employee-loans', id: l.id, code: l.code, title: 'Linked Employee Loan', status: l.status, facts: [['Employee', l.employeeName], ['Closure', formatDisplayDate(l.expectedClosureDate)], ['Loan Amount', formatINR(l.principalAmount)], ['Interest', formatINR(loanInterest(l))], ['Recovered', formatINR(l.recoveredAmount)], ['Remaining', formatINR(loanLeft(l))]] };
  const w = s.withdrawals.find((x) => x.id === t.withdrawalId);
  const p = w && s.partners.find((x) => x.id === w.partnerId);
  if (w && p) {
    const month = w.date.slice(0, 7);
    const limit = p.monthlyLimit || s.withdrawalPolicy.globalMonthlyLimit;
    const drawn = s.withdrawals.filter((x) => x.partnerId === p.id && x.status === 'Completed' && x.date.startsWith(month)).reduce((n, x) => n + x.amount, 0);
    return { page: 'withdrawals', id: p.id, code: p.name, title: 'Linked Withdrawal', status: w.status, facts: [['Type', w.withdrawalType], ['Month', formatMonthLabel(month)], ['Monthly Limit', formatINR(limit)], ['Withdrawn That Month', formatINR(drawn)], ['Remaining', formatINR(Math.max(0, limit - drawn))]] };
  }
  return null;
}

const Detail: React.FC<{ t: Transaction; onEdit: () => void; onDelete: () => void; onRecategorize: () => void }> = ({ t, onEdit, onDelete, onRecategorize }) => {
  const { state, can, goTo, goBack } = useFinance();
  const onOpenRecord = (page: RecordPage, id: string) => goTo(page, { kind: 'open', id });
  const account = (id?: string) => state.accounts.find((a) => a.id === id)?.displayName || '—';
  const inv = state.invoices.find((i) => i.id === t.invoiceId);
  const loan = state.employeeLoans.find((l) => l.id === t.loanId);
  const fac = state.facilities.find((f) => f.id === t.facilityId);
  const folder = state.folders.find((f) => f.id === t.folderId);
  const ref = linkedRecord(state, t);
  const gross = t.amount + (t.tdsAmount || 0);
  const plain = t.type === 'Income' || t.type === 'Expense';
  const label = t.staffPay || (plain ? (t.type === 'Income' ? 'Income Received' : 'Expense Paid') : t.type === 'Reimbursement' ? 'Paid Back to Employee' : t.type);
  const buyer = state.folders.find((f) => f.id === t.paidById);
  /** Saved together as one salary payment, or an expense and the times it was paid back. */
  const claimId = t.claimId || (t.paidById ? t.id : '');
  const together = state.transactions.filter((x) => (t.payId && x.payId === t.payId) || (claimId && (x.id === claimId || x.claimId === claimId)));
  const facts: Array<[string, React.ReactNode]> = [
    [t.type === 'Transfer' ? 'Transfer Date' : t.loanAction === 'disburse' ? 'Disbursed On' : 'Transaction Date', formatDisplayDate(t.date)],
    ...(t.toAccountId
      ? ([
          ['From Account', account(t.accountId)],
          ['To Account', account(t.toAccountId)],
        ] as Array<[string, string]>)
      : buyer
      ? ([['Paid By', <RefLink key="b" open={() => onOpenRecord('folders', buyer.id)}>{buyer.name}</RefLink>], ...(t.approvedBy ? [['Approved By', t.approvedBy]] : []), ['Still to Pay Back', formatINR(claimLeft(state.transactions, t.id))]] as Array<[string, React.ReactNode]>)
      : ([[sign(t) > 0 ? 'Deposited Into' : 'Paid From', account(t.accountId)]] as Array<[string, string]>)),
    ...(t.staffMonth && t.staffPay ? ([['Salary For', formatMonthLabel(t.staffMonth)]] as Array<[string, string]>) : []),
    ['Company', state.companies.find((c) => c.id === t.companyId)?.name],
    ...(t.transferMode ? ([['Transfer Mode', t.transferMode]] as Array<[string, string]>) : []),
    ...(t.channel ? ([['Recovery Channel', t.channel]] as Array<[string, string]>) : []),
    ['UTR / Bank Ref', t.utr],
    ...(folder ? ([['Folder', <RefLink key="f" open={() => onOpenRecord('folders', folder.id)}>{[folder.name, !t.claimId && placeName(state, t)].filter(Boolean).join(' – ')}</RefLink>]] as Array<[string, React.ReactNode]>) : []),
    ...(loan ? ([['Remaining Balance', formatINR(loanLeft(loan))]] as Array<[string, string]>) : []),
    ...(fac
      ? ([
          ['Due Date', formatDisplayDate(fac.maturityDate)],
          [fac.nature === 'Lending' ? 'Pending Recovery' : 'Outstanding', formatINR(loanLeft(fac))],
        ] as Array<[string, string]>)
      : []),
    ...(t.exchangeRate && t.foreignAmount ? ([['Foreign Amount', `${formatUSD(t.foreignAmount)} at ₹${t.exchangeRate}`]] as Array<[string, string]>) : []),
    ['Description & Narration', t.remarks],
  ];
  const lines: Array<[string, number]> = [
    [t.remarks || t.party, gross - (t.gstAmount || 0)],
    ...(t.gstAmount ? ([[`GST (${t.gstRate}%)`, t.gstAmount]] as Array<[string, number]>) : []),
    ...(t.tdsAmount ? ([['TDS Withheld', -t.tdsAmount]] as Array<[string, number]>) : []),
  ];
  const linked = loan || fac ? state.transactions.filter((x) => (loan ? x.loanId === loan.id : x.facilityId === fac!.id)) : [t];
  return (
    <div className="space-y-6">
      <PageHead title={t.party || 'Not categorized'} onBack={goBack}>
        <button type="button" className={plainBtn} onClick={onEdit}>
          <Icon name="edit" /> Edit
        </button>
        {t.bank && (
          <button type="button" className={plainBtn} onClick={onRecategorize}>
            Change Category
          </button>
        )}
        <button type="button" className={dangerBtn} onClick={onDelete}>
          <Icon name="delete" /> Delete
        </button>
      </PageHead>
      <Section>
        <div className="mb-5 flex flex-wrap items-start justify-between gap-4 border-b border-[#e2e8f0] pb-5">
          <div className="min-w-0">
            <p className="text-[12px] text-[#64748b]">{label}</p>
            <h3 className="mt-1 text-[18px] font-semibold">{t.party || 'Not categorized'}</h3>
            <p className="mt-1 font-mono text-[12px] text-[#475569]">{t.txnCode}</p>
          </div>
          <div className="text-right">
            <p className="text-[22px] tabular-nums [&_span]:font-semibold">
              <Amount t={t} />
            </p>
            <div className="mt-1">
              <Badge label={t.incomplete ? 'Incomplete' : 'Completed'} tone={t.incomplete ? 'amber' : 'green'} />
            </div>
          </div>
        </div>
        <Facts items={facts} cols="sm:grid-cols-2 lg:grid-cols-5" />
      </Section>
      {(ref || t.type === 'Income') && (
        <Section title={ref ? ref.title : 'Linked Invoice'}>
          {ref ? (
            <div className="overflow-hidden rounded-[8px] border border-[#e2e8f0]">
              <Table heads={['Reference', ...ref.facts.map(([k]) => k), 'Status>']}>
                <tr>
                  <td className="whitespace-nowrap px-4 py-3 font-medium">{can(PAGE_PERMISSION[ref.page]) ? <RefLink open={() => onOpenRecord(ref.page, ref.id)}>{ref.code}</RefLink> : ref.code}</td>
                  {ref.facts.map(([k, v]) => (
                    <td key={k} className="px-4 py-3">
                      {v}
                    </td>
                  ))}
                  <td className="px-4 py-3 text-right">
                    <Badge label={ref.status} tone={toneForStatus(ref.status)} />
                  </td>
                </tr>
              </Table>
            </div>
          ) : (
            <p className="text-[13px] text-[#475569]">This income is not linked to an invoice.</p>
          )}
        </Section>
      )}
      {together.length > 1 && (
        <Section title={t.payId ? 'Paid Together' : 'Bought and Paid Back'}>
          <div className="overflow-hidden rounded-[8px] border border-[#e2e8f0]">
            <Table heads={['Txn Date', 'Transaction', 'What', 'Remarks', 'Amount>']}>
              {together.map((x) => (
                <tr key={x.id} className={x.id === t.id ? 'bg-[#f8fafc]' : ''}>
                  <td className="whitespace-nowrap px-4 py-3">{formatDisplayDate(x.date)}</td>
                  <td className="whitespace-nowrap px-4 py-3">{x.id === t.id ? x.txnCode : <RefLink open={() => goTo('transactions', { kind: 'open', id: x.id })}>{x.txnCode}</RefLink>}</td>
                  <td className="px-4 py-3">{x.staffPay || (x.paidById ? 'Bought by employee' : x.type === 'Reimbursement' ? 'Paid back' : 'EMI kept back')}</td>
                  <td className="px-4 py-3 text-[#475569]">{x.remarks}</td>
                  <td className="px-4 py-3 text-right">
                    <Amount t={x} />
                  </td>
                </tr>
              ))}
              {t.payId && (
                <tr className="font-semibold">
                  <td className="px-4 py-3" colSpan={4}>
                    Left the bank
                  </td>
                  <td className="px-4 py-3 text-right">{formatINR(netOfPay(state.transactions, t))}</td>
                </tr>
              )}
            </Table>
          </div>
        </Section>
      )}
      <Section title={fac?.nature === 'Lending' ? 'Lending Terms & Recovery Summary' : 'Record'}>
        <div className="overflow-hidden rounded-[8px] border border-[#e2e8f0]">
          {plain ? (
            <Table heads={['Services', 'Amount>']}>
              {lines.map(([k, v]) => (
                <tr key={k}>
                  <td className="px-4 py-3">{k}</td>
                  <td className="px-4 py-3 text-right font-medium">{formatINR(v)}</td>
                </tr>
              ))}
              <tr className="font-semibold">
                <td className="px-4 py-3">Total Amount</td>
                <td className="px-4 py-3 text-right">{formatINR(t.amount)}</td>
              </tr>
            </Table>
          ) : (
            <Table heads={['Txn Date', 'Account', 'UTR / REF', 'Remarks', 'Amount>']}>
              {(t.toAccountId && !fac ? [t.accountId, t.toAccountId] : [null]).flatMap((leg, i) =>
                linked.map((x) => (
                  <tr key={`${x.id}${i}`} className={x.id === t.id && linked.length > 1 ? 'bg-[#f8fafc]' : ''}>
                    <td className="whitespace-nowrap px-4 py-3">{formatDisplayDate(x.date)}</td>
                    <td className="px-4 py-3">{leg ? account(leg) : `${account(x.accountId)}${x.toAccountId ? ` → ${account(x.toAccountId)}` : ''}`}</td>
                    <td className="px-4 py-3 font-mono">{x.utr || '—'}</td>
                    <td className="px-4 py-3 text-[#475569]">{x.remarks}</td>
                    <td className="px-4 py-3 text-right">
                      {leg ? <span className={`whitespace-nowrap font-medium ${i ? 'text-[#15803d]' : 'text-[#b91c1c]'}`}>{`${i ? '+' : '-'} ${formatINR(x.amount)}`}</span> : <Amount t={x} />}
                    </td>
                  </tr>
                ))
              )}
            </Table>
          )}
        </div>
      </Section>
      <Section title="Attached Proof">
        <AttachmentView name={t.attachmentName} id={t.attachmentId} />
      </Section>
    </div>
  );
};

/** One uncategorized row, finished in place. */
const FinishRow: React.FC<{ t: Transaction }> = ({ t }) => {
  const { state, categorizeTransaction, goTo } = useFinance();
  const settle = useSettleParty();
  const suggest = useSuggest();
  const dir = t.type === 'Income' ? 'in' : 'out';
  const [c, setC] = useState<BankChoice>(() => {
    const guess = suggest(t.remarks, dir, t.accountId);
    return t.draftKind && t.draftKind in KINDS && t.draftKind !== guess.kind ? startChoice(t.draftKind as BankKind) : { ...guess, party: t.party || guess.party };
  });
  const cat = { value: c, onChange: setC, accountId: t.accountId, companyId: t.companyId, amount: t.amount, date: t.date, dir, name: t.txnCode } as const;
  const finish = async () => {
    const choice = await settle(c, t.companyId);
    if (choice) categorizeTransaction(t.id, choice);
  };
  return (
    <tr className="[&>td]:px-4 [&>td]:py-3">
      <td className="whitespace-nowrap">
        <button type="button" onClick={() => goTo('transactions', { kind: 'open', id: t.id })} className="text-left">
          <span className="block text-[14px]">{formatDisplayDate(t.date)}</span>
          <span className="mt-1 block font-mono text-[#475569]">{t.txnCode}</span>
        </button>
      </td>
      <td className="min-w-[190px]">
        <KindSelect {...cat} />
      </td>
      <td className="min-w-[210px]">
        <TargetCell {...cat} />
      </td>
      <td className="w-[130px] min-w-[130px]">
        <ExtraCell {...cat} />
      </td>
      <td className="max-w-[260px] text-[#475569]">
        <span className="line-clamp-2">{t.remarks}</span>
      </td>
      <td className="text-[#475569]">{state.accounts.find((a) => a.id === t.accountId)?.displayName}</td>
      <td className="text-right">
        <Amount t={{ ...t, type: KINDS[c.kind].dir === 'in' ? 'Income' : 'Expense' }} />
      </td>
      <td className="text-right">
        <button type="button" onClick={() => void finish()} className={`${primaryBtn} !h-[30px] !text-[12px]`}>
          Save
        </button>
      </td>
    </tr>
  );
};

export const TransactionsPage: React.FC = () => {
  const { state, here, goTo, goBack, showList, setSelectedCompanyId, deleteTransactions, uncategorizeTransaction } = useFinance();
  const confirm = useConfirm();
  const exportCsv = useExport();
  const periods = usePeriods();
  const [tab, setTab] = useKept<'all' | 'incomplete'>('transactions.tab', 'all');
  const [search, setSearch] = useKept('transactions.search', '');
  const [account, setAccount] = useKept('transactions.account', 'all');
  const [type, setType] = useKept('transactions.type', 'all');
  const [party, setParty] = useKept('transactions.party', 'all');
  const [by, setBy] = useKept('transactions.by', 'all');
  const [period, setPeriod] = useKept('transactions.period', () => (state.transactions.some((t) => t.date.startsWith(currentMonthISO())) ? currentMonthISO() : 'all'));
  const [picked, setPicked] = useState<string[]>([]);
  const form = here.view?.kind === 'new' ? here.view.id : null;
  const importing = form === 'import';
  // 'employee:salary:<folder>' opens the employee form on one kind of entry and one person.
  const [mode, ...about] = importing || !form ? [null] : (form.split(':') as [EntryFormMode, ...string[]]);
  const openTxn = (id: string) => goTo('transactions', { kind: 'open', id });
  const [editId, setEditId] = useState<string | null>(null);
  /** Ids that existed when a form was opened: whatever is new afterwards must be in view. */
  const before = useRef<Set<string> | null>(null);

  const startEntry = (m: EntryFormMode) => goTo('transactions', { kind: 'new', id: m });
  useEffect(() => {
    if (form) before.current ??= new Set(state.transactions.map((t) => t.id));
  }, [form, state.transactions]);
  useEffect(() => {
    if (form || !before.current) return;
    const added = state.transactions.filter((t) => !before.current!.has(t.id));
    before.current = null;
    if (!added.length) return;
    setSearch('');
    setAccount('all');
    setType('all');
    setParty('all');
    setTab(added.every((t) => t.incomplete) ? 'incomplete' : 'all');
    const months = [...new Set(added.map((t) => t.date.slice(0, 7)))];
    setPeriod(months.length === 1 ? months[0] : 'all');
    if (state.selectedCompanyId !== 'all' && added.some((t) => t.companyId !== state.selectedCompanyId)) setSelectedCompanyId('all');
  }, [form, state.transactions, state.selectedCompanyId, setSelectedCompanyId]);

  const accountOf = (id?: string) => state.accounts.find((a) => a.id === id)?.displayName || '';
  const buyerOf = (t: Transaction) => state.folders.find((x) => x.id === t.paidById)?.name || 'an employee';
  const co = state.selectedCompanyId;
  const mine = useMemo(() => {
    const own = new Set(state.accounts.filter((a) => a.companyId === co).map((a) => a.id));
    return state.transactions.filter((t) => co === 'all' || t.companyId === co || Boolean(t.toAccountId && own.has(t.toAccountId)));
  }, [state.transactions, state.accounts, co]);
  const parties = useMemo(() => [...new Set(mine.map((t) => t.party).filter(Boolean))].sort(), [mine]);
  const inScope = useMemo(() => mine.filter((t) => inPeriod(t.date, period, periods.start)), [mine, period, periods.start]);
  const q = search.trim().toLowerCase();
  const rows = inScope.filter(
    (t) =>
      (tab === 'all' || t.incomplete) &&
      (account === 'all' || t.accountId === account || t.toAccountId === account) &&
      (tab === 'incomplete' ? by === 'all' || t.updatedBy === by : type === 'all' || t.type === type) &&
      (party === 'all' || t.party === party) &&
      (!q || `${t.party} ${t.remarks} ${t.txnCode} ${t.utr || ''} ${t.amount}`.toLowerCase().includes(q) || finds(q, t.paidById ? buyerOf(t) : t.party, placeName(state, t)))
  );
  const key = [tab, account, type, party, by, period, search, co].join('|');
  useEffect(() => setPicked([]), [key]);
  const paged = usePaged(rows, 'list', key);
  const shown = paged.shown;
  const sum = (x: TransactionType, keep: (t: Transaction) => boolean = () => true) => formatINR(inScope.filter((t) => t.type === x && keep(t)).reduce((n, t) => n + t.amount, 0));
  const waiting = mine.filter((t) => t.incomplete).length;

  const drop = async (list: Transaction[]) => {
    if (await confirm({ title: list.length > 1 ? `Delete ${list.length} transactions?` : `Delete ${list[0].txnCode}?`, text: deleteText(list), confirmLabel: 'Delete', danger: true })) if (deleteTransactions(list.map((t) => t.id))) {
      setPicked([]);
      if (txn) goBack();
    }
  };
  /** Back to Incomplete, with the row in view so the right category can be chosen. */
  const recategorize = (t: Transaction) => {
    if (!uncategorizeTransaction(t.id)) return;
    showList();
    setTab('incomplete');
    setSearch(t.txnCode);
    setAccount('all');
    setParty('all');
    setBy('all');
  };
  const editing = state.transactions.find((t) => t.id === editId);
  const editor = (
    <Modal open={Boolean(editing)} onClose={() => setEditId(null)} title={`Edit ${editing?.txnCode || ''}`}>
      {editing && <EditForm key={editing.id} t={editing} onDone={() => setEditId(null)} />}
    </Modal>
  );

  const txn = state.transactions.find((t) => t.id === here.view?.id);
  useCompanySwitch(txn && [txn.companyId, state.accounts.find((a) => a.id === txn.toAccountId)?.companyId], showList);
  if (mode) return <NewEntry mode={mode} about={about} onMode={startEntry} onDone={goBack} onCancel={goBack} />;
  if (importing) return <ImportWizard onDone={goBack} />;
  if (txn)
    return (
      <>
        <Detail key={txn.id} t={txn} onEdit={() => setEditId(txn.id)} onDelete={() => void drop([txn])} onRecategorize={() => recategorize(txn)} />
        {editor}
      </>
    );

  const allPicked = shown.length > 0 && shown.every((t) => picked.includes(t.id));
  const round = 'round-check';
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-6">
        <Tile label="Total Income" value={sum('Income')} color="text-[#15803d]" />
        <Tile label="Total Expense" value={sum('Expense')} color="text-[#b91c1c]" />
        <Tile label="Total Borrow" value={sum('Borrow', (t) => t.facilityAction === 'create')} color="text-[#b91c1c]" />
        <Tile label="Total Lend" value={sum('Lend', (t) => t.facilityAction === 'create')} color="text-[#15803d]" />
        <Tile label="Total Withdraw" value={sum('Partner Withdraw')} />
        <Tile label="Internal Transfers" value={sum('Transfer')} />
      </div>

      <div className={`${card} overflow-hidden`}>
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5">
          <UnderTabs
            label="Transactions"
            value={tab}
            onChange={(v) => setTab(v as 'all' | 'incomplete')}
            options={[
              { id: 'all', label: 'All Transactions' },
              { id: 'incomplete', label: <>Incomplete {waiting > 0 && <span className="rounded-full bg-[#fef3c7] px-1.5 text-[12px] font-semibold leading-[20px] text-[#92400e]">{waiting}</span>}</> },
            ]}
          />
          <div className="flex flex-wrap gap-2">
            {picked.length > 0 && (
              <button type="button" className={dangerBtn} onClick={() => void drop(state.transactions.filter((t) => picked.includes(t.id)))}>
                <Icon name="delete" /> Delete {picked.length}
              </button>
            )}
            <button
              type="button"
              className={`${plainBtn} !h-[30px] !px-2.5 !text-[12px]`}
              onClick={() => goTo('transactions', { kind: 'new', id: 'import' })}
            >
              <FileUp className="h-4 w-4" /> Import
            </button>
            <button type="button" className={`${plainBtn} !h-[30px] !px-2.5 !text-[12px]`} onClick={() => exportCsv('transactions', ['Txn ID', 'Txn Date', 'Type', 'Party / Vendor', 'Remarks', 'Account', 'To Account', 'Amount', 'GST', 'TDS', 'UTR'], rows.map((t) => [t.txnCode, t.date, t.type, t.party, t.remarks, t.paidById ? `Paid by ${buyerOf(t)}` : accountOf(t.accountId), accountOf(t.toAccountId), t.amount, t.gstAmount || 0, t.tdsAmount || 0, t.utr || '']))}>
              <Download className="h-4 w-4" /> Export
            </button>
            <button type="button" className={`${primaryBtn} !h-[30px] !px-2.5 !text-[12px]`} onClick={() => startEntry('expense')}>
              <Plus className="h-4 w-4" /> Add New
            </button>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 border-y border-[#e2e8f0] bg-[#f8fafc] px-4 py-4">
          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
            <SearchBox label="Search transactions" placeholder="Search party, voucher, ref..." value={search} onChange={setSearch} />
            <FilterSelect label="Account" value={account} onChange={setAccount} options={[['all', 'All Accounts'], ...state.accounts.filter(isOffered).map((a) => [a.id, a.displayName] as [string, string])]} className="sm:w-[178px]" />
            <FilterSelect label="Vendor or party" value={party} onChange={setParty} options={[['all', 'All Vendor/Party'], ...parties.map((p) => [p, p] as [string, string])]} className="sm:w-[146px]" />
            {tab === 'all' ? (
              <FilterSelect label="Type" value={type} onChange={setType} options={[['all', 'All Type'], ...TYPES.map((t) => [t, t] as [string, string])]} />
            ) : (
              <FilterSelect label="Updated by" value={by} onChange={setBy} options={[['all', 'All Updated by'], ...[...new Set(mine.map((t) => t.updatedBy))].map((n) => [n, n] as [string, string])]} />
            )}
          </div>
          <MonthPager value={period} onChange={setPeriod} />
        </div>

        {tab === 'incomplete' ? (
          <>
            <Table heads={['Txn Date & ID', 'Type', 'Party / Category', 'GST / Month', 'Bank narration / Remarks', 'Account', 'Amount>', 'Action>']} empty={!shown.length && <EmptyState title="Nothing left to complete" text="Imported bank entries that still need a category show up here." />}>
              {shown.map((t) => (
                <FinishRow key={t.id} t={t} />
              ))}
            </Table>
          </>
        ) : !rows.length ? (
          mine.length ? (
            <EmptyState title="No transactions match" text={inScope.length ? 'Try another search or filter.' : `Nothing is recorded in ${periods.label(period)}.`} action={{ label: 'Show all', onClick: () => (setPeriod('all'), setSearch(''), setAccount('all'), setType('all'), setParty('all')) }} />
          ) : (
            <EmptyState title="No transactions yet" text="Add an income or expense, or import your bank statement." action={{ label: 'Add New', onClick: () => startEntry('expense') }} />
          )
        ) : (
          <Table heads={[<input key="all" type="checkbox" aria-label="Select this page" checked={allPicked} onChange={() => setPicked(allPicked ? [] : shown.map((t) => t.id))} className={round} />, 'Txn Date & ID', 'Party / Vendor', 'Remarks', 'Account', 'Type', 'Amount>', 'Action>']}>
            {shown.map((t) => (
              <tr key={t.id} onClick={() => openTxn(t.id)} className="cursor-pointer hover:bg-[#f8fafc] [&>td]:px-4 [&>td]:py-2.5">
                <td className="w-12" onClick={(e) => e.stopPropagation()}>
                  <input type="checkbox" aria-label={`Select ${t.txnCode}`} checked={picked.includes(t.id)} onChange={() => setPicked((p) => (p.includes(t.id) ? p.filter((x) => x !== t.id) : [...p, t.id]))} className={round} />
                </td>
                <td className="whitespace-nowrap">
                  <p className="text-[14px]">{formatDisplayDate(t.date)}</p>
                  <p className="mt-1 font-mono text-[#475569]">{t.txnCode}</p>
                </td>
                <td className="max-w-[230px]">
                  <Two
                    a={
                      <button type="button" className="text-left hover:underline" onClick={(e) => (e.stopPropagation(), openTxn(t.id))}>
                        {t.type === 'Transfer' ? 'Internal Transfer' : t.party || 'Not categorized'}
                      </button>
                    }
                    b={t.type === 'Transfer' ? t.party : t.facilityId || t.loanId ? linkedRecord(state, t)?.code : t.invoiceId ? `${state.invoices.find((i) => i.id === t.invoiceId)?.invoiceNo}${t.tdsAmount ? ` • TDS ${formatINR(t.tdsAmount)}` : ''}` : t.gstAmount ? `GST ${formatINR(t.gstAmount)}` : subOf(state.folders, t)?.name}
                  />
                </td>
                <td className="max-w-[260px]">
                  <span className="line-clamp-2">{t.remarks}</span>
                </td>
                <td className="text-[#475569]">
                  {t.paidById ? `Paid by ${buyerOf(t)}` : accountOf(t.accountId)}
                  {t.toAccountId && ` → ${accountOf(t.toAccountId)}`}
                </td>
                <td>
                  <Badge label={t.staffPay || t.type} tone={toneForTxnType(t.type)} /> {t.incomplete && <Badge label="Incomplete" tone="amber" />}
                </td>
                <td className="text-right">
                  <Amount t={t} />
                </td>
                <td className="text-right" onClick={(e) => e.stopPropagation()}>
                  <RowMenu label={`Actions for ${t.txnCode}`} items={[{ label: 'View Details', onClick: () => openTxn(t.id) }, { label: 'Edit', onClick: () => setEditId(t.id) }, ...(t.bank ? [{ label: 'Change Category', onClick: () => recategorize(t) }] : []), { label: 'Delete', danger: true, onClick: () => void drop([t]) }]} />
                </td>
              </tr>
            ))}
          </Table>
        )}
        <Pager p={paged} noun="transactions" />
      </div>
      {editor}
    </div>
  );
};
