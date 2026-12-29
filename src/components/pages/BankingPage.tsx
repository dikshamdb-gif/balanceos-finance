import React, { useMemo, useState } from 'react';
import { ArrowLeftRight, Download, Pencil, Plus } from 'lucide-react';
import { useFinance } from '../../context/FinanceContext';
import { IFSC_RE, cashLegs, effectOn, inPeriod } from '../../lib/ledger';
import type { AccountType, BankAccount } from '../../types/finance';
import { formatDisplayDate, formatINR, todayISO } from '../../utils/format';
import { TransferForm, useStartCompany } from '../forms/Forms';
import { Badge, toneForTxnType } from '../ui/Badge';
import { AccountOptions, BackButton, Choice, EmptyState, Field, FilterSelect, FormFoot, PeriodSelect, SearchBox, Table, Tile, card, plainBtn, primaryBtn, useConfirm, useExport, usePeriods } from '../ui/Kit';
import { Modal } from '../ui/Modal';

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
      className="space-y-4"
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
      {!account && <Choice label="Account type" options={['Bank', 'Cash', 'Corporate Card']} value={type} onChange={(v) => setType(v as AccountType)} />}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Company">
          <select value={f.company} onChange={(e) => set({ company: e.target.value })}>
            {state.companies.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Name shown in BalanceOS">
          <input required value={f.name} placeholder={type === 'Bank' ? 'HDFC Current A/C' : type === 'Cash' ? 'Petty cash — Head office' : 'ICICI Corporate Card'} onChange={(e) => set({ name: e.target.value })} />
        </Field>
        {type === 'Bank' && (
          <>
            <Field label="Bank">
              <input required value={f.bank} onChange={(e) => set({ bank: e.target.value })} />
            </Field>
            <Field label="Account type">
              <select value={f.sub} onChange={(e) => set({ sub: e.target.value })}>
                <option>Current Account</option>
                <option>Overdraft Account</option>
                <option>Business Savings</option>
              </select>
            </Field>
            <Field label="Account number">
              <input required inputMode="numeric" pattern="[0-9]{6,20}" title="6 to 20 digits" value={f.number} onChange={(e) => set({ number: e.target.value.replace(/\s/g, '') })} />
            </Field>
            <Field label="IFSC">
              <input required maxLength={11} value={f.ifsc} onChange={(e) => set({ ifsc: e.target.value.toUpperCase().trim() })} />
            </Field>
            <Field label="Account holder (optional)">
              <input value={f.holder} onChange={(e) => set({ holder: e.target.value })} />
            </Field>
            <Field label="UPI ID (optional)">
              <input value={f.upi} onChange={(e) => set({ upi: e.target.value })} />
            </Field>
          </>
        )}
        {type === 'Cash' && (
          <>
            <Field label="Kept by">
              <input required value={f.custodian} onChange={(e) => set({ custodian: e.target.value })} />
            </Field>
            <Field label="Location (optional)">
              <input value={f.branch} onChange={(e) => set({ branch: e.target.value })} />
            </Field>
          </>
        )}
        {type === 'Corporate Card' && (
          <>
            <Field label="Card issuer">
              <input required value={f.issuer} onChange={(e) => set({ issuer: e.target.value })} />
            </Field>
            <Field label="Last 4 digits">
              <input required inputMode="numeric" maxLength={4} value={f.last4} onChange={(e) => set({ last4: e.target.value })} />
            </Field>
            <Field label="Credit limit (₹)">
              <input type="number" min="1" required value={f.limit} onChange={(e) => set({ limit: e.target.value })} />
            </Field>
            <Field label="Bill due day (optional)">
              <input value={f.due} placeholder="15th of every month" onChange={(e) => set({ due: e.target.value })} />
            </Field>
            <Field label="Card holder (optional)" className="sm:col-span-2">
              <input value={f.holder} onChange={(e) => set({ holder: e.target.value })} />
            </Field>
          </>
        )}
        <Field label={type === 'Corporate Card' ? 'Used so far (₹)' : 'Opening balance (₹)'} hint="Before any entry recorded here. Entries then add to it.">
          <input type="number" step="0.01" required value={f.opening} onChange={(e) => set({ opening: e.target.value })} />
        </Field>
        <Field label="As on">
          <input type="date" required value={f.asOf} onChange={(e) => set({ asOf: e.target.value })} />
        </Field>
        {type === 'Cash' && !account && (
          <>
            <Field label="Also top up from a bank (optional)">
              <select value={f.topFrom} onChange={(e) => set({ topFrom: e.target.value })}>
                <AccountOptions only={(a) => a.type === 'Bank'} />
              </select>
            </Field>
            {f.topFrom && (
              <Field label="Top-up amount (₹)">
                <input type="number" min="1" required value={f.topAmount} onChange={(e) => set({ topAmount: e.target.value })} />
              </Field>
            )}
          </>
        )}
      </div>
      <FormFoot onCancel={onDone} save={account ? 'Save changes' : 'Add account'} />
    </form>
  );
};

export const BankingPage: React.FC = () => {
  const { state, updateBankAccount, deleteBankAccount, setSelectedTxnId, setActivePage } = useFinance();
  const confirm = useConfirm();
  const exportCsv = useExport();
  const periods = usePeriods();
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [period, setPeriod] = useState('all');
  const [openId, setOpenId] = useState<string | null>(null);
  const [form, setForm] = useState<'add' | 'edit' | null>(null);
  const [transfer, setTransfer] = useState<{ from?: string; to?: string; amount?: number } | null>(null);

  const accounts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.accounts.filter(
      (a) =>
        (state.selectedCompanyId === 'all' || a.companyId === state.selectedCompanyId) &&
        (typeFilter === 'archived' ? a.archived : !a.archived && (typeFilter === 'all' || a.type === typeFilter)) &&
        (!q || [a.displayName, a.bankName, a.ifsc, a.custodian, a.accountNumber, a.last4].some((x) => x?.toLowerCase().includes(q)))
    );
  }, [state.accounts, state.selectedCompanyId, typeFilter, search]);
  const sum = (t: AccountType) => accounts.filter((a) => a.type === t).reduce((n, a) => n + a.balance, 0);
  const count = (t: AccountType) => accounts.filter((a) => a.type === t).length;

  const acc = state.accounts.find((a) => a.id === openId);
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

  const modals = (
    <>
      <Modal open={form !== null} onClose={() => setForm(null)} title={form === 'edit' ? 'Edit account' : 'Add account'} subtitle={form === 'edit' ? undefined : 'Bank account, cash box or company card'}>
        <AccountForm account={form === 'edit' ? acc : undefined} onDone={() => setForm(null)} />
      </Modal>
      <Modal open={transfer !== null} onClose={() => setTransfer(null)} title="Transfer funds" subtitle="Between your own accounts, or to pay a card bill">
        <TransferForm {...transfer} onDone={() => setTransfer(null)} onCancel={() => setTransfer(null)} />
      </Modal>
    </>
  );

  if (acc) {
    const shown = lines.filter((l) => inPeriod(l.t.date, period, periods.start));
    const legs = shown.flatMap((l) => cashLegs(l.t).filter((x) => x.accountId === acc.id));
    const total = (d: 'in' | 'out') => legs.filter((x) => x.direction === d).reduce((n, x) => n + x.amount, 0);
    const isCard = acc.type === 'Corporate Card';
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <BackButton onClick={() => setOpenId(null)} label="Back to Banking" />
          <div className="flex flex-wrap gap-2">
            <button type="button" className={plainBtn} onClick={() => setTransfer(isCard ? { to: acc.id, amount: acc.balance || undefined } : { from: acc.id })}>
              <ArrowLeftRight className="h-4 w-4" /> {isCard ? 'Pay bill' : 'Transfer'}
            </button>
            <button type="button" className={plainBtn} onClick={() => setForm('edit')}>
              <Pencil className="h-4 w-4" /> Edit
            </button>
            {lines.length ? (
              <button type="button" className={plainBtn} onClick={() => updateBankAccount(acc.id, { archived: !acc.archived })}>
                {acc.archived ? 'Bring back' : 'Archive'}
              </button>
            ) : (
              <button
                type="button"
                className={plainBtn}
                onClick={async () => {
                  if (await confirm({ title: `Delete ${acc.displayName}?`, text: 'It has no entries. This can not be undone.', confirmLabel: 'Delete account', danger: true })) if (deleteBankAccount(acc.id)) setOpenId(null);
                }}
              >
                Delete
              </button>
            )}
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <Tile label={`${acc.displayName} • ${isCard ? 'Used' : 'Balance now'}`} value={formatINR(acc.balance)} note={isCard && acc.creditLimit ? `of ${formatINR(acc.creditLimit)}` : undefined} color={acc.balance < 0 ? 'text-[#dc2626]' : undefined} />
          <Tile label={isCard ? 'Paid to card' : 'Money in'} note={periods.label(period)} value={`+ ${formatINR(total('in'))}`} color="text-[#16a34a]" />
          <Tile label={isCard ? 'Spent on card' : 'Money out'} note={periods.label(period)} value={`- ${formatINR(total('out'))}`} color="text-[#dc2626]" />
        </div>
        <div className={`${card} grid gap-4 p-5 text-[13px] sm:grid-cols-4`}>
          {(isCard
            ? [['Issuer', acc.cardIssuer], ['Card', `•••• ${acc.last4 || ''}`], ['Holder', acc.holderName], ['Bill due', acc.statementDueDay]]
            : acc.type === 'Cash'
            ? [['Kept by', acc.custodian], ['Location', acc.branchLocation], ['Opening balance', formatINR(acc.openingBalance)], ['As on', formatDisplayDate(acc.asOfDate)]]
            : [['Account number', acc.accountNumber], ['IFSC', acc.ifsc], ['UPI', acc.upiId], ['Opening balance', `${formatINR(acc.openingBalance)} on ${formatDisplayDate(acc.asOfDate)}`]]
          ).map(([k, v]) => (
            <div key={k}>
              <p className="text-[12px] text-[#64748b]">{k}</p>
              <p className="break-all font-medium">{v || '—'}</p>
            </div>
          ))}
        </div>
        <div className={card}>
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e2e8f0] px-5 py-4">
            <h2 className="text-[16px] font-semibold">Account statement</h2>
            <div className="flex gap-2">
              <PeriodSelect value={period} onChange={setPeriod} />
              <button
                type="button"
                className={plainBtn}
                onClick={() => exportCsv(`statement-${acc.displayName.replace(/\W+/g, '-')}`, ['Date', 'Code', 'Party', 'Details', 'Reference', 'Change', 'Balance'], shown.map((l) => [l.t.date, l.t.txnCode, l.t.party, l.t.remarks, l.t.utr || '', l.effect, l.after]))}
              >
                <Download className="h-4 w-4" /> Export
              </button>
            </div>
          </div>
          <Table heads={['Date & ref', 'Party', 'Type', 'Amount>', isCard ? 'Used after>' : 'Balance after>']} empty={!shown.length && <EmptyState title="No entries in this period" />}>
            {shown.map(({ t, effect, after }) => {
              const good = isCard ? effect < 0 : effect > 0;
              return (
                <tr
                  key={t.id}
                  onClick={() => {
                    setSelectedTxnId(t.id);
                    setActivePage('transactions');
                  }}
                  className="cursor-pointer hover:bg-[#f8fafc]"
                >
                  <td className="whitespace-nowrap px-5 py-3">
                    <p className="font-medium">{formatDisplayDate(t.date)}</p>
                    <p className="font-mono text-[11px] text-[#64748b]">{t.utr || t.txnCode}</p>
                  </td>
                  <td className="px-5 py-3">
                    <p className="font-medium">{t.party || 'Not categorized'}</p>
                    <p className="text-[12px] text-[#64748b]">{t.remarks}</p>
                  </td>
                  <td className="px-5 py-3">
                    <Badge label={t.type} tone={toneForTxnType(t.type)} />
                  </td>
                  <td className={`whitespace-nowrap px-5 py-3 text-right font-semibold ${good ? 'text-[#16a34a]' : 'text-[#dc2626]'}`}>
                    {good ? '+' : '-'} {formatINR(Math.abs(effect))}
                  </td>
                  <td className="whitespace-nowrap px-5 py-3 text-right">{formatINR(after)}</td>
                </tr>
              );
            })}
          </Table>
        </div>
        {modals}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex w-full flex-wrap items-center gap-2.5 sm:w-auto">
          <SearchBox label="Search accounts" value={search} onChange={setSearch} />
          <FilterSelect label="Account type" value={typeFilter} onChange={setTypeFilter} options={[['all', 'All types'], ['Bank', 'Bank'], ['Cash', 'Cash'], ['Corporate Card', 'Corporate Card'], ['archived', 'Archived']]} />
        </div>
        <div className="flex gap-2.5">
          <button type="button" onClick={() => setTransfer({})} className={plainBtn}>
            <ArrowLeftRight className="h-4 w-4" /> Transfer
          </button>
          <button type="button" onClick={() => setForm('add')} className={primaryBtn}>
            <Plus className="h-4 w-4" /> Add New
          </button>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Tile label="In bank accounts" note={`${count('Bank')} accounts`} value={formatINR(sum('Bank'))} />
        <Tile label="Cash in hand" note={`${count('Cash')} cash boxes`} value={formatINR(sum('Cash'))} />
        <Tile label="Used on cards" note={`${count("Corporate Card")} card${count("Corporate Card") === 1 ? "" : "s"}`} value={formatINR(sum('Corporate Card'))} color="text-[#dc2626]" />
      </div>

      <Table
        className={card}
        heads={['Account', 'Company', 'Type', 'Balance>', '>']}
        empty={!accounts.length && (state.accounts.length ? <EmptyState title="No account matches" text="Try another search or filter." /> : <EmptyState title="Add your first account" text="Enter a bank account, cash box or card with its opening balance. Every entry then updates it." action={{ label: 'Add account', onClick: () => setForm('add') }} />)}
      >
        {accounts.map((a) => (
          <tr key={a.id} onClick={() => setOpenId(a.id)} className="cursor-pointer hover:bg-[#f8fafc]">
            <td className="px-5 py-4">
              <p className="font-semibold">{a.displayName}</p>
              <p className="mt-0.5 text-[12px] text-[#64748b]">
                {a.type === 'Bank' ? `•••• ${a.accountNumber?.slice(-4) || '—'} • ${a.ifsc || 'No IFSC'}` : a.type === 'Cash' ? `Kept by ${a.custodian || '—'}` : `${a.cardIssuer || 'Card'} •••• ${a.last4}`}
              </p>
            </td>
            <td className="px-5 py-4 text-[#475569]">{state.companies.find((c) => c.id === a.companyId)?.name || '—'}</td>
            <td className="px-5 py-4">
              <Badge label={a.type} tone={a.type === 'Bank' ? 'blue' : a.type === 'Cash' ? 'green' : 'purple'} />
            </td>
            <td className="whitespace-nowrap px-5 py-4 text-right">
              <span className={`font-semibold ${a.type === 'Corporate Card' || a.balance < 0 ? 'text-[#dc2626]' : ''}`}>
                {formatINR(a.balance)}
                {a.type === 'Corporate Card' && ' used'}
              </span>
              {a.type === 'Corporate Card' && <p className="text-[11px] text-[#64748b]">of {formatINR(a.creditLimit || 0)} limit</p>}
            </td>
            <td className="whitespace-nowrap px-5 py-4 text-right" onClick={(e) => e.stopPropagation()}>
              {a.type === 'Corporate Card' && a.balance > 0 && (
                <button type="button" onClick={() => setTransfer({ to: a.id, amount: a.balance })} className="mr-3 rounded-[6px] border border-[#bfdbfe] bg-[#eff6ff] px-2.5 py-1 text-[11px] font-medium text-[#004cb6] hover:bg-[#dbeafe]">
                  Pay bill
                </button>
              )}
              <button type="button" onClick={() => setOpenId(a.id)} className="text-[12px] font-medium text-[#004cb6] hover:underline">
                View ledger →
              </button>
            </td>
          </tr>
        ))}
      </Table>
      {modals}
    </div>
  );
};
