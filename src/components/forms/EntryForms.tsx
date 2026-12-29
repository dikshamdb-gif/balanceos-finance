import React, { useState } from 'react';
import { useFinance } from '../../context/FinanceContext';
import { gstInside, round2 } from '../../lib/ledger';
import { formatINR, formatMoney, todayISO } from '../../utils/format';
import { AccountOptions, AttachmentField, Field, FormFoot, inputCls, type Attachment } from '../ui/Kit';
import { BalancePreview, useStartAccount, useStartCompany } from './Forms';

interface FormProps {
  onDone: () => void;
  onCancel: () => void;
}
const num = (s: string) => Number(s) || 0;
const GST = [0, 5, 12, 18, 28];

export const FolderOptions: React.FC = () => {
  const { state } = useFinance();
  return (
    <>
      <option value="">No folder</option>
      {state.folders.map((f) => (
        <option key={f.id} value={f.id}>
          {f.name}
        </option>
      ))}
    </>
  );
};
export const PartyList: React.FC<{ id: string }> = ({ id }) => {
  const { state } = useFinance();
  return (
    <datalist id={id}>
      {[...new Set([...state.folders.map((f) => f.name), ...state.transactions.filter((t) => t.type === 'Income' || t.type === 'Expense').map((t) => t.party)])].filter(Boolean).map((p) => (
        <option key={p} value={p} />
      ))}
    </datalist>
  );
};
/** The folder last used with this party, or the one with the same name. */
export const useFolderFor = () => {
  const { state } = useFinance();
  return (party: string) => {
    const p = party.trim().toLowerCase();
    if (!p) return '';
    return state.folders.find((f) => f.name.toLowerCase() === p)?.id || state.transactions.find((t) => t.folderId && t.party.toLowerCase() === p)?.folderId || '';
  };
};

interface Row {
  key: number;
  date: string;
  party: string;
  folderId: string;
  amount: string;
  gst: string;
  tds: string;
  utr: string;
  remarks: string;
  file: Attachment | null;
}
const newRow = (date = todayISO()): Row => ({ key: Math.random(), date, party: '', folderId: '', amount: '', gst: '18', tds: '', utr: '', remarks: '', file: null });

export const ExpenseForm: React.FC<FormProps> = ({ onDone, onCancel }) => {
  const { state, addExpenses } = useFinance();
  const folderFor = useFolderFor();
  const startCompany = useStartCompany();
  const startAccount = useStartAccount();
  const [company, setCompany] = useState(startCompany);
  const [account, setAccount] = useState(startAccount);
  const [rows, setRows] = useState<Row[]>(() => [newRow()]);
  const edit = (key: number, p: Partial<Row>) => setRows((old) => old.map((r) => (r.key === key ? { ...r, ...p } : r)));
  const bill = rows.reduce((n, r) => n + num(r.amount), 0);
  const tds = rows.reduce((n, r) => n + num(r.tds), 0);
  const gst = rows.reduce((n, r) => n + gstInside(num(r.amount), num(r.gst)), 0);
  const cell = `${inputCls} !px-2 !py-1.5`;
  return (
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        const ok = addExpenses(
          company,
          account,
          rows.map((r) => ({ date: r.date, party: r.party, folderId: r.folderId || undefined, amount: num(r.amount), gstInclusive: num(r.gst) > 0, gstRate: num(r.gst), tdsAmount: num(r.tds), utr: r.utr, remarks: r.remarks, attachmentName: r.file?.name, attachmentId: r.file?.id }))
        );
        if (ok) onDone();
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Company">
          <select value={company} onChange={(e) => setCompany(e.target.value)}>
            {state.companies.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Paid from">
          <select required value={account} onChange={(e) => setAccount(e.target.value)}>
            <AccountOptions />
          </select>
        </Field>
      </div>
      <PartyList id="expense-parties" />
      <div className="table-wrapper rounded-[8px] border border-[#e2e8f0]">
        <table className="w-full min-w-[1180px] border-collapse text-left text-[13px]">
          <thead className="bg-[#f8fafc] text-[11px] font-semibold uppercase text-[#64748b]">
            <tr>
              {['Date', 'Vendor / party', 'Folder', 'Bill amount (₹)', 'GST inside', 'TDS cut (₹)', 'Reference', 'Note', 'Bill', ''].map((h, i) => (
                <th key={i} scope="col" className="whitespace-nowrap px-2 py-2.5">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#e2e8f0]">
            {rows.map((r, i) => (
              <tr key={r.key} className="[&>td]:px-2 [&>td]:py-2">
                <td className="w-[138px]">
                  <input type="date" required aria-label={`Row ${i + 1} date`} value={r.date} onChange={(e) => edit(r.key, { date: e.target.value })} className={cell} />
                </td>
                <td className="min-w-[160px]">
                  <input required list="expense-parties" aria-label={`Row ${i + 1} vendor`} value={r.party} onChange={(e) => edit(r.key, { party: e.target.value, folderId: folderFor(e.target.value) || r.folderId })} className={cell} />
                </td>
                <td className="min-w-[150px]">
                  <select aria-label={`Row ${i + 1} folder`} value={r.folderId} onChange={(e) => edit(r.key, { folderId: e.target.value })} className={cell}>
                    <FolderOptions />
                  </select>
                </td>
                <td className="w-[120px]">
                  <input type="number" min="0.01" step="0.01" required aria-label={`Row ${i + 1} amount`} value={r.amount} onChange={(e) => edit(r.key, { amount: e.target.value })} className={cell} />
                </td>
                <td className="w-[125px]">
                  <select aria-label={`Row ${i + 1} GST rate`} value={r.gst} onChange={(e) => edit(r.key, { gst: e.target.value })} className={cell}>
                    {GST.map((g) => (
                      <option key={g} value={g}>
                        {g ? `${g}%` : 'No GST'}
                      </option>
                    ))}
                  </select>
                  {num(r.gst) > 0 && num(r.amount) > 0 && <span className="text-[11px] text-[#64748b]">{formatINR(gstInside(num(r.amount), num(r.gst)))}</span>}
                </td>
                <td className="w-[100px]">
                  <input type="number" min="0" step="0.01" aria-label={`Row ${i + 1} TDS`} value={r.tds} onChange={(e) => edit(r.key, { tds: e.target.value })} className={cell} />
                </td>
                <td className="min-w-[110px]">
                  <input aria-label={`Row ${i + 1} reference`} value={r.utr} onChange={(e) => edit(r.key, { utr: e.target.value })} className={cell} />
                </td>
                <td className="min-w-[130px]">
                  <input aria-label={`Row ${i + 1} note`} value={r.remarks} onChange={(e) => edit(r.key, { remarks: e.target.value })} className={cell} />
                </td>
                <td>
                  <AttachmentField compact value={r.file} onChange={(file) => edit(r.key, { file })} />
                </td>
                <td>
                  {rows.length > 1 && (
                    <button type="button" onClick={() => setRows(rows.filter((x) => x.key !== r.key))} className="text-[12px] font-medium text-[#dc2626] hover:underline">
                      Remove
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 text-[13px]">
        <button type="button" onClick={() => setRows([...rows, newRow(rows[rows.length - 1].date)])} className="font-medium text-[#004cb6] hover:underline">
          + Add row
        </button>
        <p className="text-[#475569]">
          Bills {formatINR(bill)} • GST credit <strong className="text-[#16a34a]">{formatINR(gst)}</strong>
          {tds > 0 && ` • TDS ${formatINR(tds)}`} • You pay <strong className="text-[#0f172a]">{formatINR(bill - tds)}</strong>
        </p>
      </div>
      <BalancePreview moves={[{ accountId: account, change: -(bill - tds) }]} />
      <FormFoot onCancel={onCancel} save={`Save ${formatINR(bill - tds)}`} />
    </form>
  );
};

export const IncomeForm: React.FC<FormProps> = ({ onDone, onCancel }) => {
  const { state, addIncome } = useFinance();
  const folderFor = useFolderFor();
  const company = useStartCompany();
  const account = useStartAccount();
  const [f, setF] = useState({ company, account, date: todayISO(), client: '', folder: '', invoice: '', currency: 'INR' as 'INR' | 'USD', amount: '', rate: String(state.organization.usdInrRate), tds: '', gst: '18', utr: '', remarks: '' });
  const [file, setFile] = useState<Attachment | null>(null);
  const set = (p: Partial<typeof f>) => setF({ ...f, ...p });
  const usd = f.currency === 'USD';
  const inv = state.invoices.find((i) => i.id === f.invoice);
  const cash = round2(num(f.amount) * (usd ? num(f.rate) : 1));
  const open = state.invoices.filter((i) => i.status !== 'Paid' && (state.selectedCompanyId === 'all' || i.companyId === state.selectedCompanyId));
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        const ok = addIncome({ companyId: f.company, accountId: f.account, date: f.date, client: f.client, folderId: f.folder || undefined, invoiceId: f.invoice || undefined, currency: f.currency, receivedAmount: num(f.amount), exchangeRate: num(f.rate), tdsWithheld: num(f.tds), gstRate: num(f.gst), utr: f.utr, remarks: f.remarks, attachmentName: file?.name, attachmentId: file?.id });
        if (ok) onDone();
      }}
    >
      <PartyList id="income-parties" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Field label="Against an open invoice (optional)" className="sm:col-span-2">
          <select
            value={f.invoice}
            onChange={(e) => {
              const i = state.invoices.find((x) => x.id === e.target.value);
              if (!i) return set({ invoice: '' });
              const tds = i.currency === 'INR' && !i.paidAmount ? i.tdsAmount : 0;
              set({ invoice: i.id, client: i.client, currency: i.currency, company: i.companyId, folder: folderFor(i.client), tds: tds ? String(tds) : '', amount: String(round2(i.totalAmount - i.paidAmount - tds)) });
            }}
          >
            <option value="">No, direct income</option>
            {open.map((i) => (
              <option key={i.id} value={i.id}>
                {i.invoiceNo} — {i.client} ({formatMoney(i.totalAmount - i.paidAmount, i.currency)} due)
              </option>
            ))}
          </select>
        </Field>
        <Field label="Company">
          <select disabled={Boolean(inv)} value={f.company} onChange={(e) => set({ company: e.target.value })}>
            {state.companies.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Received from">
          <input required list="income-parties" value={f.client} onChange={(e) => set({ client: e.target.value, folder: folderFor(e.target.value) || f.folder })} />
        </Field>
        <Field label="Into account">
          <select required value={f.account} onChange={(e) => set({ account: e.target.value })}>
            <AccountOptions only={(a) => a.type !== 'Corporate Card'} />
          </select>
        </Field>
        <Field label="Date">
          <input type="date" required value={f.date} onChange={(e) => set({ date: e.target.value })} />
        </Field>
        <Field label="Currency">
          <select disabled={Boolean(inv)} value={f.currency} onChange={(e) => set({ currency: e.target.value as 'INR' | 'USD' })}>
            <option value="INR">₹ Indian rupee</option>
            <option value="USD">$ US dollar</option>
          </select>
        </Field>
        <Field label={`Received in bank (${usd ? '$' : '₹'})`}>
          <input type="number" min="0.01" step="0.01" required value={f.amount} onChange={(e) => set({ amount: e.target.value })} />
        </Field>
        {usd ? (
          <Field label="Rate (₹ for $1)" hint={`${formatINR(cash)} comes into the bank`}>
            <input type="number" min="1" step="0.01" required value={f.rate} onChange={(e) => set({ rate: e.target.value })} />
          </Field>
        ) : (
          <Field label="TDS kept back by client (₹)">
            <input type="number" min="0" step="0.01" value={f.tds} onChange={(e) => set({ tds: e.target.value })} />
          </Field>
        )}
        {!usd && !inv && (
          <Field label="GST inside this amount" hint={num(f.gst) ? `GST ${formatINR(gstInside(cash + num(f.tds), num(f.gst)))}` : undefined}>
            <select value={f.gst} onChange={(e) => set({ gst: e.target.value })}>
              {GST.map((g) => (
                <option key={g} value={g}>
                  {g ? `${g}%` : 'No GST'}
                </option>
              ))}
            </select>
          </Field>
        )}
        <Field label="Folder">
          <select value={f.folder} onChange={(e) => set({ folder: e.target.value })}>
            <FolderOptions />
          </select>
        </Field>
        <Field label="UTR / reference (optional)">
          <input value={f.utr} onChange={(e) => set({ utr: e.target.value })} />
        </Field>
        <Field label="Note (optional)">
          <input value={f.remarks} onChange={(e) => set({ remarks: e.target.value })} />
        </Field>
      </div>
      <AttachmentField value={file} onChange={setFile} label="Attach receipt" />
      <BalancePreview moves={[{ accountId: f.account, change: cash }]} />
      <FormFoot onCancel={onCancel} save={`Save ${formatINR(cash)}`} />
    </form>
  );
};
