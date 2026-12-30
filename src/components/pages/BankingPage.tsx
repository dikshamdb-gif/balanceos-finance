import React, { useMemo, useState } from 'react';
import { ArrowLeftRight, Check, CreditCard, Landmark, Plus, Wallet } from 'lucide-react';
import { CARDS_ON, isOffered } from '../../lib/features';
import { useFinance } from '../../context/FinanceContext';
import { useKept } from '../../context/trail';
import { IFSC_RE, cashLegs, effectOn, inPeriod } from '../../lib/ledger';
import type { AccountType, BankAccount } from '../../types/finance';
import { formatDisplayDate, formatINR, todayISO } from '../../utils/format';
import { CompanyOptions, TransferForm, useStartCompany } from '../forms/Forms';
import { Badge } from '../ui/Badge';
import { AccountOptions, EmptyState, Field, FilterSelect, FormFoot, MonthPager, PageHead, RowMenu, SearchBox, Section, PagedTable, Strip, Toolbar, Two, accountTail, card, plainBtn, primaryBtn, rowBtn, rowCls, useConfirm, useExport, usePeriods, useCompanySwitch } from '../ui/Kit';
import { Modal } from '../ui/Modal';

const KINDS: Array<[AccountType, string, string, typeof Landmark]> = [
  ['Bank', 'Bank Account', 'Current, savings or overdraft', Landmark],
  ['Cash', 'Cash / Petty Cash', 'Cash box with a custodian', Wallet],
  ['Corporate Card', 'Corporate Card', 'Company credit card', CreditCard],
];

const AccountForm: React.FC<{ account?: BankAccount; onDone: () => void }> = ({ account, onDone }) => {
  const { state, addBankAccount, updateBankAccount, pushToast } = useFinance();
  const company = useStartCompany();
  const [type, setType] = useState<AccountType>(account?.type || 'Bank');
  const [f, setF] = useState({
    company: account?.companyId || company,
    name: account?.displayName || '',
    bank: account?.bankName || '',
    sub: account?.subType || 'Current Account',
    number: account?.accountNumber || '',
    ifsc: account?.ifsc || '',
    holder: account?.holderName || '',
    upi: account?.upiId || '',
    custodian: account?.custodian || '',
    branch: account?.branchLocation || '',
    issuer: account?.cardIssuer || '',
    last4: account?.last4 || '',
    limit: account?.creditLimit ? String(account.creditLimit) : '',
    due: account?.statementDueDay || '',
    opening: account ? String(account.openingBalance) : '',
    asOf: account?.asOfDate || todayISO(),
    topFrom: '',
    topAmount: '',
  });
  const set = (p: Partial<typeof f>) => setF({ ...f, ...p });
  const opt = (s: string) => s.trim() || undefined;
  return (
    <form
      className="space-y-6"
      onSubmit={(e) => {
        e.preventDefault();
        if (type === 'Bank' && f.ifsc && !IFSC_RE.test(f.ifsc)) return pushToast('IFSC looks wrong. Example: HDFC0000142', 'error');
        if (type === 'Corporate Card' && !/^\d{4}$/.test(f.last4)) return pushToast('Enter the last 4 digits of the card', 'error');
        const bank = type === 'Bank';
        const isCard = type === 'Corporate Card';
        const body = {
          companyId: f.company,
          displayName: f.name.trim(),
          type,
          bankName: bank ? opt(f.bank) : undefined,
          subType: bank ? f.sub : undefined,
          accountNumber: bank ? opt(f.number) : undefined,
          ifsc: bank ? opt(f.ifsc) : undefined,
          holderName: type !== 'Cash' ? opt(f.holder) : undefined,
          upiId: bank ? opt(f.upi) : undefined,
          custodian: type === 'Cash' ? opt(f.custodian) : undefined,
          branchLocation: opt(f.branch),
          cardIssuer: isCard ? opt(f.issuer) : undefined,
          last4: isCard ? f.last4 : undefined,
          creditLimit: isCard ? Number(f.limit) || 0 : undefined,
          statementDueDay: isCard ? opt(f.due) : undefined,
          openingBalance: Number(f.opening) || 0,
          asOfDate: f.asOf,
        };
        const ok = account ? updateBankAccount(account.id, body) : addBankAccount(body, type === 'Cash' && f.topFrom ? { accountId: f.topFrom, amount: Number(f.topAmount) || 0 } : undefined);
        if (ok) onDone();
      }}
    >
      <PageHead title={account ? `Edit ${account.displayName}` : 'Add New Account'} onBack={onDone} />
      {!account && (
        <Section title="1. Select Account Type">
          <div className={`grid gap-4 ${CARDS_ON ? 'sm:grid-cols-3' : 'sm:grid-cols-2'}`}>
            {KINDS.filter(([id]) => isOffered({ type: id })).map(([id, t, d, I]) => (
              <button key={id} type="button" aria-pressed={type === id} onClick={() => setType(id)} className={`relative flex items-center gap-3 rounded-[8px] border p-4 text-left ${type === id ? 'border-[#0b63e5] bg-[#eff6ff]' : 'border-[#e2e8f0] hover:bg-[#f8fafc]'}`}>
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] bg-[#e0e7ff] text-[#004cb6]">
                  <I className="h-4 w-4" />
                </span>
                <span>
                  <span className="block text-[14px] font-medium">{t}</span>
                  <span className="mt-0.5 block text-[12px] text-[#475569]">{d}</span>
                </span>
                {type === id && (
                  <span className="absolute right-3 top-3 flex h-4 w-4 items-center justify-center rounded-full bg-[#0b63e5] text-white">
                    <Check className="h-3 w-3" />
                  </span>
                )}
              </button>
            ))}
          </div>
        </Section>
      )}
      <Section title="2. Basic Details & Company Mapping">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Account Display Name">
            <input required value={f.name} placeholder={type === 'Bank' ? 'HDFC Current A/C' : type === 'Cash' ? 'Petty Cash — Head Office' : 'ICICI Corporate Card'} onChange={(e) => set({ name: e.target.value })} />
          </Field>
          <Field label="Company / Entity">
            <select value={f.company} onChange={(e) => set({ company: e.target.value })}>
              <CompanyOptions />
            </select>
          </Field>
        </div>
      </Section>
      {type === 'Bank' && (
        <Section title="3. Bank Account Details">
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Bank Name">
              <input required value={f.bank} onChange={(e) => set({ bank: e.target.value })} />
            </Field>
            <Field label="Account Sub-Type">
              <select value={f.sub} onChange={(e) => set({ sub: e.target.value })}>
                <option>Current Account</option>
                <option>Overdraft Account</option>
                <option>Business Savings</option>
              </select>
            </Field>
            <Field label="Account Holder Name">
              <input value={f.holder} onChange={(e) => set({ holder: e.target.value })} />
            </Field>
            <Field label="Account Number">
              <input required inputMode="numeric" pattern="[0-9]{6,20}" title="6 to 20 digits" value={f.number} onChange={(e) => set({ number: e.target.value.replace(/\s/g, '') })} />
            </Field>
            <Field label="IFSC Code">
              <input required maxLength={11} placeholder="HDFC0000142" value={f.ifsc} onChange={(e) => set({ ifsc: e.target.value.toUpperCase().trim() })} />
            </Field>
            <Field label="UPI ID (optional)">
              <input value={f.upi} onChange={(e) => set({ upi: e.target.value })} />
            </Field>
          </div>
        </Section>
      )}
      {type === 'Cash' && (
        <Section title="3. Cash Box & Custodian">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Custodian">
              <input required value={f.custodian} onChange={(e) => set({ custodian: e.target.value })} />
            </Field>
            <Field label="Location (optional)">
              <input value={f.branch} onChange={(e) => set({ branch: e.target.value })} />
            </Field>
            {!account && (
              <Field label="Replenish From (optional)">
                <select value={f.topFrom} onChange={(e) => set({ topFrom: e.target.value })}>
                  <AccountOptions only={(a) => a.type === 'Bank'} />
                </select>
              </Field>
            )}
            {f.topFrom && (
              <Field label="Replenish Amount (₹)">
                <input type="number" min="1" required value={f.topAmount} onChange={(e) => set({ topAmount: e.target.value })} />
              </Field>
            )}
          </div>
        </Section>
      )}
      {type === 'Corporate Card' && (
        <Section title="3. Corporate Card Details">
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Card Issuer">
              <input required value={f.issuer} onChange={(e) => set({ issuer: e.target.value })} />
            </Field>
            <Field label="Cardholder">
              <input value={f.holder} onChange={(e) => set({ holder: e.target.value })} />
            </Field>
            <Field label="Last 4 Digits">
              <input required inputMode="numeric" maxLength={4} value={f.last4} onChange={(e) => set({ last4: e.target.value })} />
            </Field>
            <Field label="Credit Limit (₹)">
              <input type="number" min="1" required value={f.limit} onChange={(e) => set({ limit: e.target.value })} />
            </Field>
            <Field label="Statement Due Day">
              <input value={f.due} placeholder="15th of every month" onChange={(e) => set({ due: e.target.value })} />
            </Field>
          </div>
        </Section>
      )}
      <Section title="4. Opening Balance & Preferences">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={type === 'Corporate Card' ? 'Used so far (₹)' : 'Opening Balance (₹)'} hint="Before the entries recorded here">
            <input type="number" step="0.01" required value={f.opening} onChange={(e) => set({ opening: e.target.value })} />
          </Field>
          <Field label="As-of Date">
            <input type="date" required value={f.asOf} onChange={(e) => set({ asOf: e.target.value })} />
          </Field>
        </div>
      </Section>
      <FormFoot onCancel={onDone} />
    </form>
  );
};

export const BankingPage: React.FC = () => {
  const { state, setSelectedCompanyId, updateBankAccount, deleteBankAccount, here, goTo, goBack, showList } = useFinance();
  const confirm = useConfirm();
  const exportCsv = useExport();
  const periods = usePeriods();
  const [search, setSearch] = useKept('banking.search', '');
  const [find, setFind] = useKept('banking.find', '');
  const [typeFilter, setTypeFilter] = useKept('banking.typeFilter', 'all');
  const [period, setPeriod] = useKept('banking.period', 'all');
  const openId = here.view && here.view.kind !== 'new' ? here.view.id : null;
  const setOpenId = (id: string) => goTo('banking', { kind: 'open', id });
  const form = here.view && here.view.kind !== 'open' ? here.view.kind : null;
  const [transfer, setTransfer] = useState<{ from?: string; to?: string; amount?: number } | null>(null);

  const accounts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.accounts.filter(
      (a) =>
        isOffered(a) &&
        (state.selectedCompanyId === 'all' || a.companyId === state.selectedCompanyId) &&
        (typeFilter === 'archived' ? a.archived : !a.archived && (typeFilter === 'all' || a.type === typeFilter)) &&
        (!q || [a.displayName, a.bankName, a.ifsc, a.custodian, a.accountNumber, a.last4].some((x) => x?.toLowerCase().includes(q)))
    );
  }, [state.accounts, state.selectedCompanyId, typeFilter, search]);
  const sum = (t: AccountType) => accounts.filter((a) => a.type === t).reduce((n, a) => n + a.balance, 0);
  const count = (t: AccountType) => accounts.filter((a) => a.type === t).length;

  const acc = state.accounts.find((a) => a.id === openId);
  useCompanySwitch(acc && [acc.companyId], showList);
  const lines = useMemo(() => {
    if (!acc) return [];
    // Balance after each entry, oldest to newest, then shown newest first.
    let run = acc.openingBalance;
    return state.transactions
      .filter((t) => t.accountId === acc.id || t.toAccountId === acc.id)
      .reverse()
      .map((t) => ({ t, effect: effectOn(acc, t), after: (run += effectOn(acc, t)) }))
      .reverse();
  }, [acc, state.transactions]);

  const isCard = acc?.type === 'Corporate Card';
  const pay = (a: BankAccount) => setTransfer(a.type === 'Corporate Card' ? { to: a.id, amount: a.balance || undefined } : { from: a.id });
  const remove = async (a: BankAccount) => {
    if (await confirm({ title: `Delete ${a.displayName}?`, text: 'Only an account without entries can be deleted. This can not be undone.', confirmLabel: 'Delete account', danger: true })) if (deleteBankAccount(a.id) && acc) goBack();
  };
  const used = (a: BankAccount) => state.transactions.some((t) => t.accountId === a.id || t.toAccountId === a.id);
  const more = (a: BankAccount) => [
    { label: 'View Ledger', onClick: () => setOpenId(a.id) },
    { label: 'Edit', onClick: () => goTo('banking', { kind: 'edit', id: a.id }) },
    used(a) ? { label: a.archived ? 'Bring back' : 'Archive', onClick: () => updateBankAccount(a.id, { archived: !a.archived }) } : { label: 'Delete', danger: true, onClick: () => void remove(a) },
  ];
  const modal = (
    <Modal open={transfer !== null} onClose={() => setTransfer(null)} title="Transfer Funds" subtitle="Move funds between bank or cash accounts" maxWidthClass="max-w-[480px]">
      <TransferForm {...transfer} onDone={() => setTransfer(null)} onCancel={() => setTransfer(null)} />
    </Modal>
  );
  const about = (a: BankAccount) => (a.type === 'Bank' ? `•••• ${accountTail(a) || '—'} • IFSC ${a.ifsc || '—'}` : a.type === 'Cash' ? `Custodian: ${a.custodian || '—'}` : `${a.cardIssuer || 'Card'} •••• ${a.last4} • Limit ${formatINR(a.creditLimit || 0)}`);
  const companyOf = (a: BankAccount) => state.companies.find((c) => c.id === a.companyId)?.name || '—';

  if (form === 'new' || (form && acc)) return <AccountForm account={form === 'edit' ? acc : undefined} onDone={goBack} />;
  if (acc) {
    const q = find.trim().toLowerCase();
    const inMonth = lines.filter((l) => inPeriod(l.t.date, period, periods.start));
    const shown = inMonth.filter((l) => !q || `${l.t.party} ${l.t.remarks} ${l.t.txnCode} ${l.t.utr || ''} ${l.t.amount}`.toLowerCase().includes(q));
    const legs = inMonth.flatMap((l) => cashLegs(l.t).filter((x) => x.accountId === acc.id));
    const total = (d: 'in' | 'out') => formatINR(legs.filter((x) => x.direction === d).reduce((n, x) => n + x.amount, 0));
    return (
      <div className="space-y-5">
        <PageHead
          title={acc.displayName}
          onBack={goBack}
          sub={`${about(acc)} • ${companyOf(acc)}${acc.upiId ? ` • ${acc.upiId}` : ''}${acc.statementDueDay ? ` • Due ${acc.statementDueDay}` : ''}`}
          chips={
            <>
              <Badge label={acc.type} tone="blue" />
              <Badge label={acc.archived ? 'Archived' : 'Active'} tone={acc.archived ? 'slate' : 'green'} />
            </>
          }
        >
          <button type="button" className={plainBtn} onClick={() => exportCsv(`statement-${acc.displayName.replace(/\W+/g, '-')}`, ['Txn Date', 'Code', 'Party', 'Details', 'Reference', 'Change', 'Balance'], shown.map((l) => [l.t.date, l.t.txnCode, l.t.party, l.t.remarks, l.t.utr || '', l.effect, l.after]))}>
            Export
          </button>
          <button type="button" className={primaryBtn} onClick={() => pay(acc)}>
            <ArrowLeftRight className="h-4 w-4" /> {isCard ? 'Pay Bill' : 'Transfer'}
          </button>
          <RowMenu label="More actions" items={more(acc).slice(1)} />
        </PageHead>
        <Strip
          items={[
            { label: isCard ? 'Used Amount' : 'Available Balance', value: formatINR(acc.balance), color: acc.balance < 0 ? 'text-[#b91c1c]' : undefined },
            { label: 'Credit', value: total('in'), color: 'text-[#15803d]' },
            { label: 'Debit', value: total('out'), color: 'text-[#b91c1c]' },
          ]}
        />
        <div className="flex flex-wrap justify-between gap-3">
          <SearchBox label="Search this account" value={find} onChange={setFind} />
          <MonthPager value={period} onChange={setPeriod} />
        </div>
        <PagedTable name="entries" noun="entries" resetKey={[openId, find, period].join('|')} className={card} heads={['Txn Date & Voucher', 'Party / Vendor', 'Description', isCard ? 'Used after>' : 'Balance>', 'Amount>']} empty={!shown.length && <EmptyState title="No entries here" text="Try another month or search." />}>
          {shown.map(({ t, effect, after }) => {
            const good = isCard ? effect < 0 : effect > 0;
            return (
              <tr
                key={t.id}
                onClick={() => {
                  goTo('transactions', { kind: 'open', id: t.id });
                }}
                className={rowCls}
              >
                <td className="whitespace-nowrap">
                  <Two a={formatDisplayDate(t.date)} b={t.utr || t.txnCode} mono />
                </td>
                <td className="font-medium">{t.party || 'Not categorized'}</td>
                <td className="text-[#475569]">{t.remarks}</td>
                <td className="whitespace-nowrap text-right">{formatINR(after)}</td>
                <td className={`whitespace-nowrap text-right font-medium ${good ? 'text-[#15803d]' : 'text-[#b91c1c]'}`}>
                  {good ? '+' : '-'} {formatINR(Math.abs(effect))}
                </td>
              </tr>
            );
          })}
        </PagedTable>
        {modal}
      </div>
    );
  }

  const n = (t: AccountType, one: string) => `${count(t)} ${one}${count(t) === 1 ? '' : 's'}`;
  return (
    <div className="space-y-5">
      <Toolbar label="Search accounts" search={search} onSearch={setSearch}>
        <FilterSelect label="Company" value={state.selectedCompanyId} onChange={setSelectedCompanyId} options={[['all', 'All Company'], ...state.companies.map((c) => [c.id, c.name] as [string, string])]} />
        <FilterSelect label="Account type" value={typeFilter} onChange={setTypeFilter} options={[['all', 'All Type'], ['Bank', 'Bank'], ['Cash', 'Cash'], ...(CARDS_ON ? [['Corporate Card', 'Corporate Card'] as [string, string]] : []), ['archived', 'Archived']]} />
        <button type="button" onClick={() => setTransfer({})} className={plainBtn}>
          <ArrowLeftRight className="h-4 w-4" /> Transfer
        </button>
        <button type="button" onClick={() => goTo('banking', { kind: 'new', id: 'account' })} className={primaryBtn}>
          <Plus className="h-4 w-4" /> Add New
        </button>
      </Toolbar>
      <Strip
        items={[
          { label: 'Total Available Amount', note: n('Bank', 'Bank account'), value: formatINR(sum('Bank')) },
          { label: 'Total Available Amount', note: n('Cash', 'Cash account'), value: formatINR(sum('Cash')) },
          ...(count('Corporate Card') ? [{ label: 'Card Dues', note: n('Corporate Card', 'Card'), value: formatINR(sum('Corporate Card')), color: 'text-[#b91c1c]' }] : []),
        ]}
      />
      <PagedTable name="list" noun="accounts" resetKey={[search, typeFilter, state.selectedCompanyId].join('|')}
        className={card}
        heads={['Account', 'Company', 'Type', 'Available Balance', 'Action>']}
        empty={!accounts.length && (state.accounts.length ? <EmptyState title="No account matches" text="Try another search or filter." /> : <EmptyState title="Add your first account" text="Enter a bank account or cash box with its opening balance." action={{ label: 'Add New', onClick: () => goTo('banking', { kind: 'new', id: 'account' }) }} />)}
      >
        {accounts.map((a) => (
          <tr key={a.id} onClick={() => setOpenId(a.id)} className={rowCls}>
            <td>
              <Two a={a.displayName} b={about(a)} />
            </td>
            <td>{companyOf(a)}</td>
            <td>
              <Badge label={a.type} tone={a.type === 'Bank' ? 'blue' : a.type === 'Cash' ? 'green' : 'amber'} />
            </td>
            <td className={`whitespace-nowrap font-medium ${a.type === 'Corporate Card' || a.balance < 0 ? 'text-[#b91c1c]' : ''}`}>
              {formatINR(a.balance)}
              {a.type === 'Corporate Card' && ' due'}
            </td>
            <td className="whitespace-nowrap text-right" onClick={(e) => e.stopPropagation()}>
              {a.type === 'Corporate Card' && a.balance > 0 && (
                <button type="button" onClick={() => pay(a)} className={`${rowBtn} mr-2`}>
                  Pay Bill
                </button>
              )}
              <RowMenu label={`Actions for ${a.displayName}`} items={more(a)} />
            </td>
          </tr>
        ))}
      </PagedTable>
      {modal}
    </div>
  );
};
