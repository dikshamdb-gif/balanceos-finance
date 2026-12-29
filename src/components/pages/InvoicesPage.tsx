import React, { useEffect, useMemo, useState } from 'react';
import { Copy, Download, Pencil, Plus, Printer, Settings, Trash2, X } from 'lucide-react';
import { invoiceDue, useFinance, type InvoiceDraft } from '../../context/FinanceContext';
import { invoiceHtml, printInvoice } from '../../lib/invoiceDoc';
import { GSTIN_RE, gstSplit, inPeriod, round2 } from '../../lib/ledger';
import { saveFile } from '../../lib/platform';
import type { Invoice } from '../../types/finance';
import { formatDisplayDate, formatINR, formatMoney, todayISO, uid } from '../../utils/format';
import { useStartAccount, useStartCompany } from '../forms/Forms';
import { Badge, toneForStatus } from '../ui/Badge';
import { AccountOptions, AttachmentField, AttachmentView, EmptyState, Field, FilterSelect, FormFoot, PeriodSelect, SearchBox, Table, Tile, card, dangerBtn, inputCls, plainBtn, primaryBtn, useConfirm, useExport, usePeriods, type Attachment } from '../ui/Kit';
import { Modal } from '../ui/Modal';

const addDays = (iso: string, n: number) => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
};

const InvoiceForm: React.FC<{ invoice?: Invoice; onDone: () => void }> = ({ invoice, onDone }) => {
  const { state, createInvoice, updateInvoice, pushToast } = useFinance();
  const company = useStartCompany();
  const cfg = state.invoiceSettings;
  const [f, setF] = useState({
    no: invoice?.invoiceNo || `${cfg.prefix}${cfg.nextSequence}`,
    date: invoice?.date || todayISO(),
    due: invoice?.dueDate || addDays(todayISO(), cfg.defaultPaymentTermsDays),
    client: invoice?.client || '',
    gstin: invoice?.clientGstin || '',
    address: invoice?.clientAddress || '',
    company: invoice?.companyId || company,
    currency: invoice?.currency || ('INR' as 'INR' | 'USD'),
    gst: String(invoice ? (invoice.gstEnabled ? invoice.gstRate : 0) : 18),
    tds: String(invoice?.tdsEnabled ? invoice.tdsRate : 0),
    notes: invoice?.notes || '',
    link: '',
  });
  const [items, setItems] = useState(() => (invoice?.lineItems || [{ id: uid('li'), description: '', amount: 0 }]).map((l) => ({ ...l, amount: l.amount ? String(l.amount) : '' })));
  const [file, setFile] = useState<Attachment | null>(invoice?.attachmentName ? { name: invoice.attachmentName, id: invoice.attachmentId } : null);
  const set = (p: Partial<typeof f>) => setF({ ...f, ...p });
  const inr = f.currency === 'INR';
  const subtotal = round2(items.reduce((n, l) => n + (Number(l.amount) || 0), 0));
  const gstRate = inr ? Number(f.gst) : 0;
  const gst = round2((subtotal * gstRate) / 100);
  const tdsRate = inr ? Number(f.tds) || 0 : 0;
  const tds = round2((subtotal * tdsRate) / 100);
  const total = round2(subtotal + gst);
  const split = gstSplit(gst, state.companies.find((c) => c.id === f.company)?.gstin, f.gstin);

  return (
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        if (f.gstin && !GSTIN_RE.test(f.gstin)) return pushToast("The client's GSTIN looks wrong. It has 15 characters.", 'error');
        if (f.link && !/^https:\/\//.test(f.link)) return pushToast('Payment link must start with https://', 'error');
        const draft: InvoiceDraft = {
          invoiceNo: f.no,
          companyId: f.company,
          date: f.date,
          dueDate: f.due,
          client: f.client,
          clientGstin: f.gstin || undefined,
          clientAddress: f.address.trim() || undefined,
          currency: f.currency,
          gstEnabled: gstRate > 0,
          gstRate,
          tdsEnabled: tdsRate > 0,
          tdsRate,
          lineItems: items.map((l) => ({ ...l, description: l.description.trim(), amount: round2(Number(l.amount) || 0) })),
          subtotal,
          gstAmount: gst,
          tdsAmount: tds,
          totalAmount: total,
          paymentLinks: [...(invoice?.paymentLinks || []), ...(f.link ? [{ id: uid('pl'), url: f.link.trim(), addedDate: todayISO(), validForDays: 30, status: 'Active' as const }] : [])],
          notes: f.notes.trim() || undefined,
          attachmentName: file?.name,
          attachmentId: file?.id,
        };
        if (invoice ? updateInvoice(invoice.id, draft) : createInvoice(draft)) onDone();
      }}
    >
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Invoice number">
          <input required value={f.no} onChange={(e) => set({ no: e.target.value })} />
        </Field>
        <Field label="Date">
          <input type="date" required value={f.date} onChange={(e) => set({ date: e.target.value, ...(e.target.value && !invoice ? { due: addDays(e.target.value, cfg.defaultPaymentTermsDays) } : {}) })} />
        </Field>
        <Field label="Due date">
          <input type="date" required min={f.date} value={f.due} onChange={(e) => set({ due: e.target.value })} />
        </Field>
        <Field label="Client">
          <input
            required
            list="known-clients"
            value={f.client}
            onChange={(e) => {
              const old = state.invoices.find((i) => i.client.toLowerCase() === e.target.value.trim().toLowerCase());
              set({ client: e.target.value, ...(old ? { gstin: old.clientGstin || f.gstin, address: old.clientAddress || f.address } : {}) });
            }}
          />
        </Field>
        <Field label="Client GSTIN (optional)">
          <input maxLength={15} value={f.gstin} onChange={(e) => set({ gstin: e.target.value.toUpperCase().trim() })} />
        </Field>
        <Field label="Client address (optional)">
          <input value={f.address} onChange={(e) => set({ address: e.target.value })} />
        </Field>
        <Field label="Your company">
          <select value={f.company} onChange={(e) => set({ company: e.target.value })}>
            {state.companies.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Currency">
          <select value={f.currency} onChange={(e) => set({ currency: e.target.value as 'INR' | 'USD' })}>
            <option value="INR">₹ Indian rupee</option>
            <option value="USD">$ US dollar (no GST)</option>
          </select>
        </Field>
        {inr && (
          <div className="grid grid-cols-2 gap-3">
            <Field label="GST">
              <select value={f.gst} onChange={(e) => set({ gst: e.target.value })}>
                {[...new Set([0, 5, 12, 18, 28, gstRate])].sort((a, b) => a - b).map((r) => (
                  <option key={r} value={r}>
                    {r ? `${r}%` : 'None'}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="TDS by client">
              <select value={f.tds} onChange={(e) => set({ tds: e.target.value })}>
                {[...new Set([0, 1, 2, 5, 10, tdsRate])].sort((a, b) => a - b).map((r) => (
                  <option key={r} value={r}>
                    {r ? `${r}%` : 'None'}
                  </option>
                ))}
              </select>
            </Field>
          </div>
        )}
      </div>
      <datalist id="known-clients">
        {[...new Set([...state.invoices.map((i) => i.client), ...state.folders.map((x) => x.name)])].map((c) => (
          <option key={c} value={c} />
        ))}
      </datalist>

      <fieldset className="space-y-2">
        <legend className="mb-2 text-[13px] font-semibold">Items</legend>
        {items.map((l, i) => {
          const edit = (p: Partial<typeof l>) => setItems(items.map((x, k) => (k === i ? { ...x, ...p } : x)));
          return (
            <div key={l.id} className="flex items-center gap-2">
              <input required aria-label={`Item ${i + 1} description`} placeholder="Service or product" value={l.description} onChange={(e) => edit({ description: e.target.value })} className={`${inputCls} min-w-0 flex-1`} />
              <input required type="number" min="0.01" step="0.01" aria-label={`Item ${i + 1} amount before GST`} placeholder="Amount" value={l.amount} onChange={(e) => edit({ amount: e.target.value })} className={`${inputCls} !w-[130px] text-right`} />
              <button type="button" aria-label={`Remove item ${i + 1}`} disabled={items.length === 1} onClick={() => setItems(items.filter((_, k) => k !== i))} className="text-[#64748b] hover:text-[#dc2626] disabled:invisible">
                <X className="h-4 w-4" />
              </button>
            </div>
          );
        })}
        <button type="button" onClick={() => setItems([...items, { id: uid('li'), description: '', amount: '' }])} className="text-[12px] font-medium text-[#004cb6] hover:underline">
          + Add item
        </button>
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Payment link (optional)">
          <input type="url" placeholder="https://" value={f.link} onChange={(e) => set({ link: e.target.value })} />
        </Field>
        <Field label="Note on invoice (optional)">
          <input value={f.notes} onChange={(e) => set({ notes: e.target.value })} />
        </Field>
      </div>
      <AttachmentField value={file} onChange={setFile} label="Attach PO or agreement" />

      <div className="ml-auto max-w-[340px] space-y-1.5 rounded-[10px] bg-[#f8fafc] p-4 text-[13px] tabular-nums">
        {(
          [
            ['Subtotal', subtotal],
            ...(split.igst ? [[`${f.gstin ? "IGST" : "GST"} ${gstRate}%`, split.igst]] : []),
            ...(split.cgst ? [[`CGST ${gstRate / 2}%`, split.cgst], [`SGST ${gstRate / 2}%`, split.sgst]] : []),
          ] as Array<[string, number]>
        ).map(([k, v]) => (
          <p key={k} className="flex justify-between">
            <span className="text-[#475569]">{k}</span> {formatMoney(v, f.currency)}
          </p>
        ))}
        <p className="flex justify-between border-t border-[#e2e8f0] pt-2 text-[15px] font-bold">
          <span>Total</span> {formatMoney(total, f.currency)}
        </p>
        {tds > 0 && (
          <p className="flex justify-between text-[#b45309]">
            <span>You receive after {tdsRate}% TDS</span> {formatINR(total - tds)}
          </p>
        )}
      </div>
      <FormFoot onCancel={onDone} save={invoice ? 'Save changes' : 'Save invoice'} />
    </form>
  );
};

const PaymentForm: React.FC<{ invoice?: Invoice; onDone: () => void }> = ({ invoice, onDone }) => {
  const { state, recordInvoicePayment } = useFinance();
  const start = useStartAccount();
  const open = state.invoices.filter((i) => i.status !== 'Paid' && (state.selectedCompanyId === 'all' || i.companyId === state.selectedCompanyId));
  // The first payment normally carries the whole TDS.
  const seed = (i?: Invoice) => {
    const tds = i && i.currency === 'INR' && !i.paidAmount ? i.tdsAmount : 0;
    return { id: i?.id || '', tds: String(tds), amount: i ? String(round2(invoiceDue(i) - tds)) : '', account: state.accounts.find((a) => !a.archived && a.type === 'Bank' && a.companyId === i?.companyId)?.id || start };
  };
  const [f, setF] = useState({ ...seed(invoice), rate: String(state.organization.usdInrRate), date: todayISO(), utr: '' });
  const set = (p: Partial<typeof f>) => setF({ ...f, ...p });
  const inv = state.invoices.find((i) => i.id === f.id);
  const usd = inv?.currency === 'USD';
  const cash = round2((Number(f.amount) || 0) * (usd ? Number(f.rate) || 0 : 1));
  if (!invoice && !open.length) return <p className="py-6 text-center text-[13px] text-[#64748b]">Every invoice is paid.</p>;
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (recordInvoicePayment({ invoiceId: f.id, receivedAmount: Number(f.amount) || 0, exchangeRate: Number(f.rate) || 0, tdsWithheld: usd ? 0 : Number(f.tds) || 0, accountId: f.account, date: f.date, utr: f.utr })) onDone();
      }}
    >
      {!invoice && (
        <Field label="Invoice">
          <select required value={f.id} onChange={(e) => set(seed(open.find((i) => i.id === e.target.value)))}>
            <option value="">Choose an invoice</option>
            {open.map((i) => (
              <option key={i.id} value={i.id}>
                {i.invoiceNo} — {i.client} ({formatMoney(invoiceDue(i), i.currency)} due)
              </option>
            ))}
          </select>
        </Field>
      )}
      {inv && (
        <div className="grid grid-cols-3 gap-3 rounded-[8px] bg-[#f8fafc] p-3 text-[13px]">
          {(
            [
              ['Total', inv.totalAmount],
              ['Received', inv.paidAmount],
              ['Due', invoiceDue(inv)],
            ] as Array<[string, number]>
          ).map(([k, v]) => (
            <div key={k}>
              <p className="text-[#64748b]">{k}</p>
              <p className="font-semibold">{formatMoney(v, inv.currency)}</p>
            </div>
          ))}
        </div>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={`Received in bank (${usd ? '$' : '₹'})`}>
          <input type="number" min="0.01" step="0.01" required value={f.amount} onChange={(e) => set({ amount: e.target.value })} />
        </Field>
        {usd ? (
          <Field label="Rate (₹ for $1)">
            <input type="number" min="1" step="0.01" required value={f.rate} onChange={(e) => set({ rate: e.target.value })} />
          </Field>
        ) : (
          <Field label="TDS kept back by client (₹)" hint="Counts towards the invoice">
            <input type="number" min="0" step="0.01" value={f.tds} onChange={(e) => set({ tds: e.target.value })} />
          </Field>
        )}
        <Field label="Into account">
          <select required value={f.account} onChange={(e) => set({ account: e.target.value })}>
            <AccountOptions only={(a) => a.type !== 'Corporate Card'} />
          </select>
        </Field>
        <Field label="Date">
          <input type="date" required value={f.date} onChange={(e) => set({ date: e.target.value })} />
        </Field>
        <Field label="UTR / reference (optional)" className="sm:col-span-2">
          <input value={f.utr} onChange={(e) => set({ utr: e.target.value })} />
        </Field>
      </div>
      <FormFoot onCancel={onDone} save={`Record ${formatINR(cash)}`} />
    </form>
  );
};

const NumberingForm: React.FC<{ onDone: () => void }> = ({ onDone }) => {
  const { state, updateInvoiceSettings } = useFinance();
  const c = state.invoiceSettings;
  const [f, setF] = useState({ prefix: c.prefix, next: String(c.nextSequence), terms: String(c.defaultPaymentTermsDays) });
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (updateInvoiceSettings({ prefix: f.prefix, nextSequence: Number(f.next), defaultPaymentTermsDays: Number(f.terms) })) onDone();
      }}
    >
      <Field label="Prefix">
        <input value={f.prefix} onChange={(e) => setF({ ...f, prefix: e.target.value })} />
      </Field>
      <Field label="Next number" hint={`Next invoice: ${f.prefix}${f.next}`}>
        <input type="number" min="1" step="1" required value={f.next} onChange={(e) => setF({ ...f, next: e.target.value })} />
      </Field>
      <Field label="Days to pay">
        <input type="number" min="0" max="365" step="1" required value={f.terms} onChange={(e) => setF({ ...f, terms: e.target.value })} />
      </Field>
      <FormFoot onCancel={onDone} save="Save" />
    </form>
  );
};

const Links: React.FC<{ invoice: Invoice }> = ({ invoice }) => {
  const { addPaymentLink, removePaymentLink, pushToast } = useFinance();
  const [url, setUrl] = useState('');
  return (
    <div className="space-y-2">
      <p className="text-[12px] font-semibold text-[#475569]">Payment links</p>
      {invoice.paymentLinks.map((l) => (
        <div key={l.id} className="flex items-center gap-2 rounded-[8px] border border-[#e2e8f0] px-3 py-2 text-[12px]">
          <span className="min-w-0 flex-1 truncate font-mono text-[#004cb6]">{l.url}</span>
          <button
            type="button"
            aria-label="Copy link"
            onClick={() =>
              navigator.clipboard?.writeText(l.url).then(
                () => pushToast('Link copied', 'info'),
                () => pushToast('Could not copy. Select the link and copy it.', 'error')
              )
            }
            className="text-[#64748b] hover:text-[#004cb6]"
          >
            <Copy className="h-4 w-4" />
          </button>
          <button type="button" aria-label="Remove link" onClick={() => removePaymentLink(invoice.id, l.id)} className="text-[#64748b] hover:text-[#dc2626]">
            <X className="h-4 w-4" />
          </button>
        </div>
      ))}
      {invoice.status !== 'Paid' && (
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (addPaymentLink(invoice.id, { url: url.trim(), addedDate: todayISO(), validForDays: 30, status: 'Active' })) setUrl('');
          }}
        >
          <input type="url" required aria-label="New payment link" placeholder="https://" value={url} onChange={(e) => setUrl(e.target.value)} className={inputCls} />
          <button type="submit" className={`${plainBtn} shrink-0`}>
            Add link
          </button>
        </form>
      )}
    </div>
  );
};

type View = { kind: 'new' | 'settings' | 'pay' } | { kind: 'detail' | 'edit' | 'payOne'; id: string };

export const InvoicesPage: React.FC<{ openCreateExternal?: boolean; onClearCreateExternal?: () => void; openId?: string | null; onClearOpenId?: () => void }> = ({ openCreateExternal, onClearCreateExternal, openId, onClearOpenId }) => {
  const { state, deleteInvoice, setActivePage, setSelectedTxnId } = useFinance();
  const confirm = useConfirm();
  const exportCsv = useExport();
  const periods = usePeriods();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const [period, setPeriod] = useState('all');
  const [view, setView] = useState<View | null>(null);

  useEffect(() => {
    if (openCreateExternal) {
      setView({ kind: 'new' });
      onClearCreateExternal?.();
    }
  }, [openCreateExternal, onClearCreateExternal]);
  useEffect(() => {
    if (openId) {
      setView({ kind: 'detail', id: openId });
      onClearOpenId?.();
    }
  }, [openId, onClearOpenId]);

  const mine = useMemo(() => state.invoices.filter((i) => state.selectedCompanyId === 'all' || i.companyId === state.selectedCompanyId), [state.invoices, state.selectedCompanyId]);
  const inScope = mine.filter((i) => inPeriod(i.date, period, periods.start));
  const q = search.trim().toLowerCase();
  const rows = inScope.filter((i) => (status === 'all' || i.status === status) && (!q || `${i.invoiceNo} ${i.client}`.toLowerCase().includes(q)));
  const inr = (i: Invoice, n: number) => (i.currency === 'USD' ? n * state.organization.usdInrRate : n);
  const sum = (fn: (i: Invoice) => number) => Math.round(inScope.reduce((n, i) => n + inr(i, fn(i)), 0));

  const inv = view && 'id' in view ? state.invoices.find((i) => i.id === view.id) : undefined;
  const company = state.companies.find((c) => c.id === inv?.companyId);
  const payments = inv ? state.transactions.filter((t) => t.invoiceId === inv.id) : [];
  const close = () => setView(null);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex w-full flex-wrap items-center gap-2.5 sm:w-auto">
          <SearchBox label="Search invoices" value={search} onChange={setSearch} />
          <FilterSelect label="Status" value={status} onChange={setStatus} options={[['all', 'All status'], ['Pending', 'Pending'], ['Partially Paid', 'Partially Paid'], ['Overdue', 'Overdue'], ['Paid', 'Paid']]} />
          <PeriodSelect value={period} onChange={setPeriod} className="h-[36px] !py-0" />
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button type="button" aria-label="Invoice settings" onClick={() => setView({ kind: 'settings' })} className={`${plainBtn} !px-2.5`}>
            <Settings className="h-4 w-4" />
          </button>
          <button type="button" className={plainBtn} onClick={() => exportCsv('invoices', ['Invoice', 'Date', 'Due', 'Client', 'Client GSTIN', 'Currency', 'Subtotal', 'GST', 'Total', 'Received', 'Due amount', 'Status'], rows.map((i) => [i.invoiceNo, i.date, i.dueDate, i.client, i.clientGstin || '', i.currency, i.subtotal, i.gstAmount, i.totalAmount, i.paidAmount, invoiceDue(i), i.status]))}>
            <Download className="h-4 w-4" /> Export
          </button>
          <button type="button" onClick={() => setView({ kind: 'pay' })} className={plainBtn}>
            Record Payment
          </button>
          <button type="button" onClick={() => setView({ kind: 'new' })} className={primaryBtn}>
            <Plus className="h-4 w-4" /> Create New
          </button>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Tile label="Invoiced" value={formatINR(sum((i) => i.totalAmount))} />
        <Tile label="Collected" value={formatINR(sum((i) => i.paidAmount))} color="text-[#16a34a]" />
        <Tile label="Still to collect" value={formatINR(sum(invoiceDue))} />
        <Tile label="Overdue" value={formatINR(sum((i) => (i.status === 'Overdue' ? invoiceDue(i) : 0)))} color="text-[#dc2626]" />
      </div>
      {inScope.some((i) => i.currency === 'USD') && <p className="-mt-3 text-[12px] text-[#64748b]">Dollar invoices are counted at ₹{state.organization.usdInrRate} for $1. Change the rate in Settings.</p>}

      <Table
        className={card}
        heads={['Invoice', 'Client', 'Due date', 'Status', 'Total / due>', '>']}
        empty={!rows.length && (mine.length ? <EmptyState title="No invoice matches" text="Try another search or filter." /> : <EmptyState title="No invoices yet" text="Create one, then record each payment against it." action={{ label: 'Create invoice', onClick: () => setView({ kind: 'new' }) }} />)}
      >
        {rows.map((i) => (
          <tr key={i.id} onClick={() => setView({ kind: 'detail', id: i.id })} className="cursor-pointer hover:bg-[#f8fafc]">
            <td className="whitespace-nowrap px-5 py-4">
              <p className="font-semibold text-[#004cb6]">{i.invoiceNo}</p>
              <p className="text-[11px] text-[#64748b]">{formatDisplayDate(i.date)}</p>
            </td>
            <td className="px-5 py-4 font-medium">{i.client}</td>
            <td className={`whitespace-nowrap px-5 py-4 ${i.status === 'Overdue' ? 'font-medium text-[#dc2626]' : 'text-[#475569]'}`}>{formatDisplayDate(i.dueDate)}</td>
            <td className="px-5 py-4">
              <Badge label={i.status} tone={toneForStatus(i.status)} />
            </td>
            <td className="whitespace-nowrap px-5 py-4 text-right">
              <p className="font-semibold">{formatMoney(i.totalAmount, i.currency)}</p>
              <p className={`text-[11px] ${invoiceDue(i) ? 'text-[#dc2626]' : 'text-[#16a34a]'}`}>Due {formatMoney(invoiceDue(i), i.currency)}</p>
            </td>
            <td className="whitespace-nowrap px-5 py-4 text-right" onClick={(e) => e.stopPropagation()}>
              {i.status !== 'Paid' ? (
                <button type="button" onClick={() => setView({ kind: 'payOne', id: i.id })} className="rounded-[6px] border border-[#bfdbfe] bg-[#eff6ff] px-3 py-1 text-[12px] font-medium text-[#004cb6] hover:bg-[#dbeafe]">
                  Record Pay
                </button>
              ) : (
                <button type="button" onClick={() => setView({ kind: 'detail', id: i.id })} className="text-[12px] font-medium text-[#475569] hover:underline">
                  View
                </button>
              )}
            </td>
          </tr>
        ))}
      </Table>

      <Modal open={view?.kind === 'new' || (view?.kind === 'edit' && Boolean(inv))} onClose={close} title={view?.kind === 'edit' ? `Edit ${inv?.invoiceNo}` : 'New invoice'} maxWidthClass="max-w-[860px]">
        <InvoiceForm key={inv?.id || 'new'} invoice={inv} onDone={close} />
      </Modal>
      <Modal open={view?.kind === 'pay' || (view?.kind === 'payOne' && Boolean(inv))} onClose={close} title="Record invoice payment" subtitle={inv ? `${inv.invoiceNo} • ${inv.client}` : undefined}>
        <PaymentForm key={inv?.id || 'any'} invoice={inv} onDone={close} />
      </Modal>
      <Modal open={view?.kind === 'settings'} onClose={close} title="Invoice settings">
        <NumberingForm onDone={close} />
      </Modal>
      <Modal open={view?.kind === 'detail' && Boolean(inv)} onClose={close} title={inv?.invoiceNo || ''} subtitle={inv ? `${inv.client} • ${company?.name || ''}` : undefined}>
        {inv && (
          <div className="space-y-5 text-[13px]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Badge label={inv.status} tone={toneForStatus(inv.status)} />
              <span className="text-[#475569]">
                {formatDisplayDate(inv.date)} • Due {formatDisplayDate(inv.dueDate)}
              </span>
            </div>
            <div className="divide-y divide-[#e2e8f0] rounded-[8px] border border-[#e2e8f0] tabular-nums">
              {inv.lineItems.map((l) => (
                <div key={l.id} className="flex justify-between gap-4 px-4 py-2.5">
                  <span>{l.description}</span>
                  <span className="shrink-0 font-medium">{formatMoney(l.amount, inv.currency)}</span>
                </div>
              ))}
              <div className="space-y-1 bg-[#f8fafc] px-4 py-3">
                {(
                  [
                    ['Subtotal', inv.subtotal],
                    ...(inv.gstAmount ? [[`GST ${inv.gstRate}%`, inv.gstAmount]] : []),
                    ['Total', inv.totalAmount],
                    ['Received', inv.paidAmount],
                    ['Due', invoiceDue(inv)],
                  ] as Array<[string, number]>
                ).map(([k, v]) => (
                  <p key={k} className={`flex justify-between ${k === 'Total' || k === 'Due' ? 'font-bold' : k === 'Received' ? 'text-[#16a34a]' : ''}`}>
                    <span>{k}</span> {formatMoney(v, inv.currency)}
                  </p>
                ))}
              </div>
            </div>
            {payments.length > 0 && (
              <div className="space-y-2">
                <p className="text-[12px] font-semibold text-[#475569]">Payments received</p>
                {payments.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      close();
                      setSelectedTxnId(t.id);
                      setActivePage('transactions');
                    }}
                    className="flex w-full justify-between rounded-[8px] border border-[#e2e8f0] px-3 py-2 text-left hover:bg-[#f8fafc]"
                  >
                    <span>
                      {formatDisplayDate(t.date)} • {state.accounts.find((a) => a.id === t.accountId)?.displayName}
                    </span>
                    <span className="font-semibold">
                      {formatINR(t.amount)}
                      {t.tdsAmount ? ` + ${formatINR(t.tdsAmount)} TDS` : ''}
                    </span>
                  </button>
                ))}
              </div>
            )}
            <Links invoice={inv} />
            {inv.attachmentName && <AttachmentView name={inv.attachmentName} id={inv.attachmentId} />}
            <div className="flex flex-wrap justify-end gap-2 border-t border-[#e2e8f0] pt-4">
              <button
                type="button"
                className={dangerBtn}
                onClick={async () => {
                  if (await confirm({ title: `Delete ${inv.invoiceNo}?`, text: 'This can not be undone.', confirmLabel: 'Delete invoice', danger: true })) if (deleteInvoice(inv.id)) close();
                }}
              >
                <Trash2 className="h-4 w-4" /> Delete
              </button>
              <button type="button" className={plainBtn} onClick={() => setView({ kind: 'edit', id: inv.id })}>
                <Pencil className="h-4 w-4" /> Edit
              </button>
              <button type="button" className={plainBtn} onClick={() => void saveFile(`${inv.invoiceNo.replace(/[^\w-]+/g, '-')}.html`, invoiceHtml(inv, company))}>
                <Download className="h-4 w-4" /> Download
              </button>
              <button type="button" className={plainBtn} onClick={() => printInvoice(invoiceHtml(inv, company))}>
                <Printer className="h-4 w-4" /> Print / PDF
              </button>
              {inv.status !== 'Paid' && (
                <button type="button" className={primaryBtn} onClick={() => setView({ kind: 'payOne', id: inv.id })}>
                  Record payment
                </button>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
