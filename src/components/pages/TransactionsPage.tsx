import React, { useEffect, useMemo, useState } from 'react';
import { Check, ChevronLeft, ChevronRight, Download, Pencil, Plus, Trash2, Upload } from 'lucide-react';
import { useFinance } from '../../context/FinanceContext';
import { inPeriod } from '../../lib/ledger';
import type { BorrowLendNature, Transaction, TransactionType } from '../../types/finance';
import { formatDisplayDate, formatINR, formatUSD } from '../../utils/format';
import { ExpenseForm, FolderOptions, IncomeForm, PartyList, useFolderFor } from '../forms/EntryForms';
import { EmployeeLoanForm, FacilityEventForm, FacilityForm, RecoveryForm, TransferForm, WithdrawForm } from '../forms/Forms';
import { ImportWizard } from '../forms/ImportWizard';
import { Badge, toneForTxnType } from '../ui/Badge';
import { AccountOptions, AttachmentField, AttachmentView, BackButton, Choice, EmptyState, Field, FilterSelect, FormFoot, PeriodSelect, SearchBox, Table, Tile, card, dangerBtn, inputCls, plainBtn, primaryBtn, useConfirm, useExport, usePeriods, type Attachment } from '../ui/Kit';
import { Modal } from '../ui/Modal';

export type EntryFormMode = 'expense' | 'income' | 'transfer' | 'employee-loan' | 'withdraw' | 'borrow' | 'lend' | 'inter-company';
const MODES: Array<[EntryFormMode, string]> = [
  ['expense', 'Expense'],
  ['income', 'Income'],
  ['transfer', 'Transfer'],
  ['employee-loan', 'Employee Loan'],
  ['withdraw', 'Partner Withdraw'],
  ['borrow', 'Borrowing'],
  ['lend', 'Lending'],
  ['inter-company', 'Inter-Company'],
];
const TYPES: TransactionType[] = ['Income', 'Expense', 'Transfer', 'Borrow', 'Lend', 'Inter-Company', 'Employee Loan', 'Partner Withdraw'];
const PAGE = 15;

/** +1 money came in, -1 it went out, 0 it moved between own accounts. */
const sign = (t: Transaction) => {
  if (t.type === 'Transfer' || t.type === 'Inter-Company') return 0;
  if (t.type === 'Income' || (t.type === 'Employee Loan' && t.loanAction !== 'disburse') || (t.type === 'Borrow' && t.facilityAction === 'create') || (t.type === 'Lend' && t.facilityAction === 'event')) return 1;
  return -1;
};
const Amount: React.FC<{ t: Transaction }> = ({ t }) => {
  const s = sign(t);
  return (
    <span className={`font-semibold ${s > 0 ? 'text-[#16a34a]' : s < 0 ? 'text-[#dc2626]' : 'text-[#004cb6]'}`}>
      {s > 0 ? '+ ' : s < 0 ? '- ' : ''}
      {formatINR(t.amount)}
    </span>
  );
};

const NewEntry: React.FC<{ mode: EntryFormMode; onMode: (m: EntryFormMode) => void; onClose: () => void }> = ({ mode, onMode, onClose }) => {
  const [sub, setSub] = useState('Record payment');
  const done = { onDone: onClose, onCancel: onClose };
  const nature: BorrowLendNature | null = mode === 'borrow' ? 'Borrowing' : mode === 'lend' ? 'Lending' : mode === 'inter-company' ? 'Inter-Company' : null;
  const wide = mode === 'expense' || mode === 'income';
  return (
    <div className="space-y-5">
      <BackButton onClick={onClose} label="Back to Transactions" />
      <div className={`${card} p-4 sm:p-6`}>
        <div role="tablist" aria-label="Entry type" className="flex flex-wrap gap-2 border-b border-[#e2e8f0] pb-4">
          {MODES.map(([id, label]) => (
            <button key={id} type="button" role="tab" aria-selected={mode === id} onClick={() => onMode(id)} className={`rounded-[8px] px-4 py-2 text-[13px] font-medium ${mode === id ? 'bg-[#004cb6] text-white' : 'border border-[#e2e8f0] bg-[#f8fafc] text-[#475569] hover:bg-[#f1f5f9]'}`}>
              {label}
            </button>
          ))}
        </div>
        <div className={`mt-5 space-y-5 ${wide ? '' : 'max-w-[760px]'}`}>
          {(nature || mode === 'employee-loan') && <Choice label="What to record" options={['Record payment', 'Start new']} value={sub} onChange={setSub} />}
          {mode === 'expense' && <ExpenseForm {...done} />}
          {mode === 'income' && <IncomeForm {...done} />}
          {mode === 'transfer' && <TransferForm {...done} />}
          {mode === 'withdraw' && <WithdrawForm {...done} />}
          {mode === 'employee-loan' && (sub === 'Start new' ? <EmployeeLoanForm {...done} /> : <RecoveryForm {...done} />)}
          {nature && (sub === 'Start new' ? <FacilityForm key={nature} nature={nature} lockNature {...done} /> : <FacilityEventForm key={nature} nature={nature} {...done} />)}
        </div>
      </div>
    </div>
  );
};

const EditForm: React.FC<{ t: Transaction; onDone: () => void }> = ({ t, onDone }) => {
  const { updateTransaction } = useFinance();
  const plain = t.type === 'Income' || t.type === 'Expense';
  const two = t.type === 'Transfer' || t.type === 'Inter-Company';
  const [f, setF] = useState({ date: t.date, party: t.party, folder: t.folderId || '', account: t.accountId, to: t.toAccountId || '', amount: String(t.amount), gst: String(t.gstInclusive ? t.gstRate || 0 : 0), tds: String(t.tdsAmount || ''), utr: t.utr || '', remarks: t.remarks });
  const [file, setFile] = useState<Attachment | null>(t.attachmentName ? { name: t.attachmentName, id: t.attachmentId } : null);
  const set = (p: Partial<typeof f>) => setF({ ...f, ...p });
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        const gst = Number(f.gst) || 0;
        if (updateTransaction(t.id, { date: f.date, party: f.party, folderId: f.folder || undefined, remarks: f.remarks, accountId: f.account, toAccountId: f.to || undefined, amount: Number(f.amount) || 0, gstInclusive: gst > 0, gstRate: gst, tdsAmount: Number(f.tds) || 0, utr: f.utr, attachmentName: file?.name, attachmentId: file?.id })) onDone();
      }}
    >
      <PartyList id="edit-parties" />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Date">
          <input type="date" required value={f.date} onChange={(e) => set({ date: e.target.value })} />
        </Field>
        <Field label={plain ? 'Amount through the account (₹)' : 'Amount (₹)'} hint={plain && Number(f.tds) > 0 ? 'After TDS' : t.interestComponent ? `Includes ${formatINR(t.interestComponent)} interest` : undefined}>
          <input type="number" min="0.01" step="0.01" required value={f.amount} onChange={(e) => set({ amount: e.target.value })} />
        </Field>
        <Field label="Party">
          <input required list="edit-parties" readOnly={!plain} value={f.party} onChange={(e) => set({ party: e.target.value })} />
        </Field>
        {plain && (
          <Field label="Folder">
            <select value={f.folder} onChange={(e) => set({ folder: e.target.value })}>
              <FolderOptions />
            </select>
          </Field>
        )}
        <Field label={two ? 'From account' : 'Account'}>
          <select required value={f.account} onChange={(e) => set({ account: e.target.value })}>
            <AccountOptions only={(a) => a.type !== 'Corporate Card' || t.type === 'Expense'} />
          </select>
        </Field>
        {two && (
          <Field label="To account">
            <select required value={f.to} onChange={(e) => set({ to: e.target.value })}>
              <AccountOptions />
            </select>
          </Field>
        )}
        {plain && t.currency !== 'USD' && (
          <>
            <Field label="GST inside">
              <select value={f.gst} onChange={(e) => set({ gst: e.target.value })}>
                {[...new Set([0, 5, 12, 18, 28, Number(f.gst)])].map((g) => (
                  <option key={g} value={g}>
                    {g ? `${g}%` : 'No GST'}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="TDS (₹)">
              <input type="number" min="0" step="0.01" value={f.tds} onChange={(e) => set({ tds: e.target.value })} />
            </Field>
          </>
        )}
        <Field label="UTR / reference">
          <input value={f.utr} onChange={(e) => set({ utr: e.target.value })} />
        </Field>
        <Field label="Note">
          <input value={f.remarks} onChange={(e) => set({ remarks: e.target.value })} />
        </Field>
      </div>
      <AttachmentField value={file} onChange={setFile} />
      <FormFoot onCancel={onDone} save="Save changes" />
    </form>
  );
};

const deleteText = (list: Transaction[]) => {
  const linked = list.some((t) => t.facilityAction === 'create' || t.loanAction === 'disburse');
  return `Account balances are put back.${list.some((t) => t.invoiceId) ? ' The invoice becomes due again.' : ''}${linked ? ' The loan and all its entries go too.' : ''} This can not be undone.`;
};

const Detail: React.FC<{ t: Transaction; onOpenInvoice: (id: string) => void }> = ({ t, onOpenInvoice }) => {
  const { state, setSelectedTxnId, deleteTransactions } = useFinance();
  const confirm = useConfirm();
  const [editing, setEditing] = useState(false);
  const account = (id?: string) => state.accounts.find((a) => a.id === id)?.displayName || '—';
  const inv = state.invoices.find((i) => i.id === t.invoiceId);
  const gross = t.amount + (t.tdsAmount || 0);
  const rows: Array<[string, React.ReactNode]> = [
    ['Date', formatDisplayDate(t.date)],
    ['Company', state.companies.find((c) => c.id === t.companyId)?.name || '—'],
    [t.toAccountId ? 'From account' : 'Account', account(t.accountId)],
    ...(t.toAccountId ? ([['To account', account(t.toAccountId)]] as Array<[string, string]>) : []),
    ['Folder', state.folders.find((f) => f.id === t.folderId)?.name || '—'],
    ['UTR / reference', t.utr || '—'],
    ...(t.transferMode ? ([['Mode', t.transferMode]] as Array<[string, string]>) : []),
    ...(t.channel ? ([['Channel', t.channel]] as Array<[string, string]>) : []),
    ...(t.exchangeRate && t.foreignAmount ? ([['Foreign amount', `${formatUSD(t.foreignAmount)} at ₹${t.exchangeRate}`]] as Array<[string, string]>) : []),
    ...(inv
      ? ([
          [
            'Invoice',
            <button key="i" type="button" onClick={() => onOpenInvoice(inv.id)} className="font-medium text-[#004cb6] hover:underline">
              {inv.invoiceNo}
            </button>,
          ],
        ] as Array<[string, React.ReactNode]>)
      : []),
    ['Last changed by', t.updatedBy],
  ];
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <BackButton onClick={() => setSelectedTxnId(null)} label="Back to Transactions" />
        <div className="flex gap-2">
          <button type="button" className={plainBtn} onClick={() => setEditing(true)}>
            <Pencil className="h-4 w-4" /> Edit
          </button>
          <button
            type="button"
            className={dangerBtn}
            onClick={async () => {
              if (await confirm({ title: `Delete ${t.txnCode}?`, text: deleteText([t]), confirmLabel: 'Delete entry', danger: true })) deleteTransactions([t.id]);
            }}
          >
            <Trash2 className="h-4 w-4" /> Delete
          </button>
        </div>
      </div>
      <div className={`${card} p-6`}>
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#e2e8f0] pb-5">
          <div>
            <p className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-[12px] text-[#64748b]">{t.txnCode}</span> <Badge label={t.type} tone={toneForTxnType(t.type)} /> {t.incomplete && <Badge label="Incomplete" tone="amber" />}
            </p>
            <h2 className="mt-1.5 text-[20px] font-semibold">{t.party || 'Not categorized'}</h2>
            <p className="text-[13px] text-[#475569]">{t.remarks}</p>
          </div>
          <p className="text-[26px] tabular-nums">
            <Amount t={t} />
          </p>
        </div>
        <dl className="mt-5 grid gap-5 text-[13px] sm:grid-cols-2 lg:grid-cols-4">
          {rows.map(([k, v]) => (
            <div key={k}>
              <dt className="text-[12px] text-[#64748b]">{k}</dt>
              <dd className="break-words font-medium">{v}</dd>
            </div>
          ))}
        </dl>
        <div className="mt-6 grid gap-4 lg:grid-cols-2">
          {(t.gstAmount || t.tdsAmount || t.interestComponent) && (
            <div className="space-y-1.5 rounded-[8px] bg-[#f8fafc] p-4 text-[13px] tabular-nums">
              {(
                [
                  ...(t.type === 'Income' || t.type === 'Expense'
                    ? [['Value without GST', gross - (t.gstAmount || 0)], ...(t.gstAmount ? [[`GST ${t.gstRate}%`, t.gstAmount]] : []), ...(t.tdsAmount ? [['TDS cut', -t.tdsAmount]] : [])]
                    : [['Principal', t.amount - (t.interestComponent || 0)], ['Interest', t.interestComponent || 0]]),
                ] as Array<[string, number]>
              ).map(([k, v]) => (
                <p key={k} className="flex justify-between">
                  <span className="text-[#475569]">{k}</span> {formatINR(v)}
                </p>
              ))}
              <p className="flex justify-between border-t border-[#e2e8f0] pt-1.5 font-semibold">
                <span>Through the account</span> {formatINR(t.amount)}
              </p>
            </div>
          )}
          <div className="rounded-[8px] border border-dashed border-[#cbd5e1] p-4 text-[13px]">
            <p className="mb-2 text-[12px] font-semibold text-[#475569]">Bill or receipt</p>
            <AttachmentView name={t.attachmentName} id={t.attachmentId} />
          </div>
        </div>
      </div>
      <Modal open={editing} onClose={() => setEditing(false)} title={`Edit ${t.txnCode}`} subtitle="Balances update when you save">
        <EditForm t={t} onDone={() => setEditing(false)} />
      </Modal>
    </div>
  );
};

/** One uncategorized row, finished in place. */
const FinishRow: React.FC<{ t: Transaction }> = ({ t }) => {
  const { state, completeTransaction, setSelectedTxnId } = useFinance();
  const folderFor = useFolderFor();
  const [f, setF] = useState({ party: t.party, type: t.type as 'Income' | 'Expense', folder: t.folderId || '', gst: '0' });
  const cell = `${inputCls} !px-2 !py-1.5`;
  return (
    <tr>
      <td className="whitespace-nowrap px-5 py-3">
        <button type="button" onClick={() => setSelectedTxnId(t.id)} className="text-left hover:underline">
          <span className="block font-medium">{formatDisplayDate(t.date)}</span>
          <span className="font-mono text-[11px] text-[#64748b]">{t.txnCode}</span>
        </button>
      </td>
      <td className="max-w-[220px] px-5 py-3">
        <p className="line-clamp-2 text-[#475569]">{t.remarks}</p>
        <p className="text-[11px] text-[#64748b]">{state.accounts.find((a) => a.id === t.accountId)?.displayName}</p>
      </td>
      <td className="min-w-[170px] px-2 py-3">
        <input list="finish-parties" aria-label="Party" placeholder="Party name" value={f.party} onChange={(e) => setF({ ...f, party: e.target.value, folder: folderFor(e.target.value) || f.folder })} className={cell} />
      </td>
      <td className="min-w-[150px] px-2 py-3">
        <select aria-label="Folder" value={f.folder} onChange={(e) => setF({ ...f, folder: e.target.value })} className={cell}>
          <FolderOptions />
        </select>
      </td>
      <td className="min-w-[110px] px-2 py-3">
        <select aria-label="Type" value={f.type} onChange={(e) => setF({ ...f, type: e.target.value as 'Income' | 'Expense' })} className={cell}>
          <option>Income</option>
          <option>Expense</option>
        </select>
      </td>
      <td className="min-w-[100px] px-2 py-3">
        <select aria-label="GST inside" value={f.gst} onChange={(e) => setF({ ...f, gst: e.target.value })} className={cell}>
          {[0, 5, 12, 18, 28].map((g) => (
            <option key={g} value={g}>
              {g ? `${g}%` : 'No GST'}
            </option>
          ))}
        </select>
      </td>
      <td className="whitespace-nowrap px-5 py-3 text-right">
        <Amount t={{ ...t, type: f.type }} />
      </td>
      <td className="px-5 py-3 text-right">
        <button type="button" onClick={() => completeTransaction(t.id, f.party, f.type, f.folder || undefined, Number(f.gst))} className={`${primaryBtn} !px-3 !py-1.5`}>
          <Check className="h-4 w-4" /> Save
        </button>
      </td>
    </tr>
  );
};

export const TransactionsPage: React.FC<{ externalFormMode: EntryFormMode | null; onClearExternalFormMode: () => void; onOpenInvoice: (id: string) => void }> = ({ externalFormMode, onClearExternalFormMode, onOpenInvoice }) => {
  const { state, selectedTxnId, setSelectedTxnId, deleteTransactions } = useFinance();
  const confirm = useConfirm();
  const exportCsv = useExport();
  const periods = usePeriods();
  const [tab, setTab] = useState<'all' | 'incomplete'>('all');
  const [search, setSearch] = useState('');
  const [account, setAccount] = useState('all');
  const [type, setType] = useState('all');
  const [party, setParty] = useState('all');
  const [period, setPeriod] = useState('all');
  const [page, setPage] = useState(1);
  const [picked, setPicked] = useState<string[]>([]);
  const [mode, setMode] = useState<EntryFormMode | null>(null);
  const [importing, setImporting] = useState(false);

  useEffect(() => {
    if (!externalFormMode) return;
    setSelectedTxnId(null);
    setMode(externalFormMode);
    onClearExternalFormMode();
  }, [externalFormMode, onClearExternalFormMode, setSelectedTxnId]);

  const accountOf = (id?: string) => state.accounts.find((a) => a.id === id);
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
      (type === 'all' || t.type === type) &&
      (party === 'all' || t.party === party) &&
      (!q || `${t.party} ${t.remarks} ${t.txnCode} ${t.utr || ''} ${t.amount}`.toLowerCase().includes(q))
  );
  useEffect(() => {
    setPage(1);
    setPicked([]);
  }, [tab, account, type, party, period, search, co]);
  const pages = Math.max(1, Math.ceil(rows.length / PAGE));
  const at = Math.min(page, pages);
  const shown = rows.slice((at - 1) * PAGE, at * PAGE);
  const sum = (x: TransactionType, keep: (t: Transaction) => boolean = () => true) => inScope.filter((t) => t.type === x && keep(t)).reduce((n, t) => n + t.amount, 0);
  const waiting = mine.filter((t) => t.incomplete).length;

  const txn = state.transactions.find((t) => t.id === selectedTxnId);
  if (mode) return <NewEntry mode={mode} onMode={setMode} onClose={() => setMode(null)} />;
  if (txn) return <Detail key={txn.id} t={txn} onOpenInvoice={onOpenInvoice} />;

  const allPicked = shown.length > 0 && shown.every((t) => picked.includes(t.id));
  const pager = pages > 1 && (
    <div className="flex items-center justify-between border-t border-[#e2e8f0] px-5 py-3 text-[13px] text-[#475569]">
      <span>
        {(at - 1) * PAGE + 1}–{Math.min(at * PAGE, rows.length)} of {rows.length}
      </span>
      <span className="flex items-center gap-2">
        <button type="button" aria-label="Previous page" disabled={at === 1} onClick={() => setPage(at - 1)} className={`${plainBtn} !px-2 !py-1.5`}>
          <ChevronLeft className="h-4 w-4" />
        </button>
        {at} / {pages}
        <button type="button" aria-label="Next page" disabled={at === pages} onClick={() => setPage(at + 1)} className={`${plainBtn} !px-2 !py-1.5`}>
          <ChevronRight className="h-4 w-4" />
        </button>
      </span>
    </div>
  );

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-3 xl:grid-cols-6">
        <Tile label="Income" value={formatINR(sum('Income'))} color="text-[#16a34a]" />
        <Tile label="Expense" value={formatINR(sum('Expense'))} color="text-[#dc2626]" />
        <Tile label="Borrowed" value={formatINR(sum('Borrow', (t) => t.facilityAction === 'create'))} />
        <Tile label="Lent" value={formatINR(sum('Lend', (t) => t.facilityAction === 'create'))} />
        <Tile label="Withdrawn" value={formatINR(sum('Partner Withdraw'))} />
        <Tile label="Transferred" value={formatINR(sum('Transfer'))} />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="tablist" aria-label="Transactions" className="flex gap-2">
          {(
            [
              ['all', 'All'],
              ['incomplete', `Incomplete (${waiting})`],
            ] as const
          ).map(([id, label]) => (
            <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)} className={`rounded-[8px] border px-4 py-2 text-[13px] font-medium ${tab === id ? 'border-[#004cb6] bg-[#eff6ff] text-[#004cb6]' : 'border-[#e2e8f0] bg-white text-[#475569]'}`}>
              {label}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap gap-2.5">
          <button type="button" className={plainBtn} onClick={() => setImporting(true)}>
            <Upload className="h-4 w-4" /> Import Statement
          </button>
          <button type="button" className={plainBtn} onClick={() => exportCsv('transactions', ['Code', 'Date', 'Type', 'Party', 'Folder', 'Details', 'Account', 'To account', 'Amount', 'GST', 'TDS', 'Reference'], rows.map((t) => [t.txnCode, t.date, t.type, t.party, state.folders.find((f) => f.id === t.folderId)?.name || '', t.remarks, accountOf(t.accountId)?.displayName || '', accountOf(t.toAccountId)?.displayName || '', t.amount, t.gstAmount || 0, t.tdsAmount || 0, t.utr || '']))}>
            <Download className="h-4 w-4" /> Export
          </button>
          <button type="button" className={primaryBtn} onClick={() => setMode('expense')}>
            <Plus className="h-4 w-4" /> New Entry
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        <SearchBox label="Search transactions" placeholder="Party, note, UTR or amount" value={search} onChange={setSearch} />
        <FilterSelect label="Account" value={account} onChange={setAccount} options={[['all', 'All accounts'], ...state.accounts.map((a) => [a.id, a.displayName] as [string, string])]} />
        <FilterSelect label="Type" value={type} onChange={setType} options={[['all', 'All types'], ...TYPES.map((t) => [t, t] as [string, string])]} />
        <FilterSelect label="Party" value={party} onChange={setParty} options={[['all', 'All parties'], ...parties.map((p) => [p, p] as [string, string])]} />
        <PeriodSelect value={period} onChange={setPeriod} className="h-[36px] !py-0" />
        {picked.length > 0 && (
          <button
            type="button"
            className={dangerBtn}
            onClick={async () => {
              const list = state.transactions.filter((t) => picked.includes(t.id));
              if (await confirm({ title: `Delete ${list.length} entries?`, text: deleteText(list), confirmLabel: 'Delete entries', danger: true })) if (deleteTransactions(picked)) setPicked([]);
            }}
          >
            <Trash2 className="h-4 w-4" /> Delete {picked.length}
          </button>
        )}
      </div>

      {tab === 'incomplete' ? (
        <div className={card}>
          <PartyList id="finish-parties" />
          <Table heads={['Date', 'Bank details', 'Party', 'Folder', 'Type', 'GST', 'Amount>', '>']} empty={!shown.length && <EmptyState title="Nothing left to finish" text="Imported rows without a party show up here." />}>
            {shown.map((t) => (
              <FinishRow key={t.id} t={t} />
            ))}
          </Table>
          {pager}
        </div>
      ) : (
        <div className={card}>
          {!rows.length ? (
            mine.length ? (
              <EmptyState title="No entry matches" text="Try another search or filter." />
            ) : (
              <EmptyState title="No entries yet" text="Add an income or expense, or import your bank statement." action={{ label: 'New entry', onClick: () => setMode('expense') }} />
            )
          ) : (
            <div className="table-wrapper">
              <table className="w-full border-collapse text-left text-[13px] tabular-nums">
                <thead className="bg-[#f8fafc] text-[11px] font-semibold uppercase tracking-wide text-[#64748b]">
                  <tr>
                    <th scope="col" className="w-10 px-5 py-3">
                      <input type="checkbox" aria-label="Select this page" checked={allPicked} onChange={() => setPicked(allPicked ? [] : shown.map((t) => t.id))} className="h-4 w-4 accent-[#004cb6]" />
                    </th>
                    {['Date', 'Party', 'Account', 'Type'].map((h) => (
                      <th key={h} scope="col" className="px-5 py-3">
                        {h}
                      </th>
                    ))}
                    <th scope="col" className="px-5 py-3 text-right">
                      Amount
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e2e8f0]">
                  {shown.map((t) => (
                    <tr key={t.id} onClick={() => setSelectedTxnId(t.id)} className="cursor-pointer hover:bg-[#f8fafc]">
                      <td className="px-5 py-3.5" onClick={(e) => e.stopPropagation()}>
                        <input type="checkbox" aria-label={`Select ${t.txnCode}`} checked={picked.includes(t.id)} onChange={() => setPicked((p) => (p.includes(t.id) ? p.filter((x) => x !== t.id) : [...p, t.id]))} className="h-4 w-4 accent-[#004cb6]" />
                      </td>
                      <td className="whitespace-nowrap px-5 py-3.5">
                        <p className="font-medium">{formatDisplayDate(t.date)}</p>
                        <p className="font-mono text-[11px] text-[#64748b]">{t.txnCode}</p>
                      </td>
                      <td className="px-5 py-3.5">
                        <button type="button" className="text-left font-medium" onClick={() => setSelectedTxnId(t.id)}>
                          {t.party || 'Not categorized'}
                        </button>
                        <p className="line-clamp-1 text-[12px] text-[#64748b]">{t.remarks}</p>
                      </td>
                      <td className="px-5 py-3.5 text-[#475569]">
                        {accountOf(t.accountId)?.displayName}
                        {t.toAccountId && <span className="block text-[12px]">→ {accountOf(t.toAccountId)?.displayName}</span>}
                      </td>
                      <td className="px-5 py-3.5">
                        <Badge label={t.type} tone={toneForTxnType(t.type)} /> {t.incomplete && <Badge label="Incomplete" tone="amber" />}
                      </td>
                      <td className="whitespace-nowrap px-5 py-3.5 text-right">
                        <Amount t={t} />
                        {(t.gstAmount || t.tdsAmount) && <p className="text-[11px] text-[#64748b]">{[t.gstAmount && `GST ${formatINR(t.gstAmount)}`, t.tdsAmount && `TDS ${formatINR(t.tdsAmount)}`].filter(Boolean).join(' • ')}</p>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {pager}
        </div>
      )}

      <Modal open={importing} onClose={() => setImporting(false)} title="Import bank statement" maxWidthClass="max-w-[960px]">
        <ImportWizard onDone={() => setImporting(false)} />
      </Modal>
    </div>
  );
};
