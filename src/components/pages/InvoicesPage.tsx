import React, { useEffect, useMemo, useState } from 'react';
import { Copy, Download, Plus, Printer, Settings, X } from 'lucide-react';
import { invoiceDue, useFinance, type InvoiceDraft } from '../../context/FinanceContext';
import { invoiceHtml, printInvoice } from '../../lib/invoiceDoc';
import { bankAfterTds, GSTIN_RE, gstSplit, inPeriod, round2 } from '../../lib/ledger';
import { same } from '../../lib/parties';
import { saveFile } from '../../lib/platform';
import type { Invoice, InvoicePaymentLink } from '../../types/finance';
import { formatDisplayDate, formatINR, formatMoney, todayISO, uid } from '../../utils/format';
import { useStartAccount, useStartCompany } from '../forms/Forms';
import { Badge, toneForStatus } from '../ui/Badge';
import { Icon } from '../ui/Icon';
import { AccountOptions, AttachmentField, AttachmentView, EmptyState, Facts, Field, FilterSelect, FormFoot, MonthPager, OverInvoice, PageHead, Pager, RowMenu, Section, Strip, Table, Toolbar, Two, card, dangerBtn, inputCls, linkBtn, plainBtn, primaryBtn, rowBtn, rowCls, useConfirm, useExport, usePaged, usePeriods, type Attachment, useCompanySwitch } from '../ui/Kit';
import { Modal } from '../ui/Modal';
import { PartyPicker, useParties } from '../ui/PartyPicker';

const addDays = (iso: string, n: number) => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
};

/** A link lapses once its valid days are over. */
const linkStatus = (l: InvoicePaymentLink) => (addDays(l.addedDate, l.validForDays) < todayISO() ? 'Expired' : l.status);

const LinkModal: React.FC<{ onClose: () => void; onAdd: (l: Omit<InvoicePaymentLink, 'id'>) => boolean }> = ({ onClose, onAdd }) => {
  const [f, setF] = useState({ url: '', date: todayISO(), days: '30' });
  return (
    <Modal open onClose={onClose} title="Add Payment Link" maxWidthClass="max-w-[448px]">
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (onAdd({ url: f.url.trim(), addedDate: f.date, validForDays: Number(f.days) || 30, status: 'Active' })) onClose();
        }}
      >
        <Field label="Enter Payment link">
          <input type="url" required pattern="https://.+" title="Starts with https://" placeholder="https://rzp.io/..." value={f.url} onChange={(e) => setF({ ...f, url: e.target.value })} />
        </Field>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Added Date">
            <input type="date" required value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} />
          </Field>
          <Field label="Valid for (days)">
            <input type="number" required min="1" max="365" value={f.days} onChange={(e) => setF({ ...f, days: e.target.value })} />
          </Field>
        </div>
        <button type="submit" className={`${primaryBtn} !h-[38px] w-full`}>
          Add Link
        </button>
      </form>
    </Modal>
  );
};

const LinkTable: React.FC<{ links: InvoicePaymentLink[]; onAdd?: () => void; onRemove: (id: string) => void }> = ({ links, onAdd, onRemove }) => {
  const { pushToast } = useFinance();
  return (
    <div>
      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-[14px] font-semibold">Payment Links</h3>
        {onAdd && (
          <button type="button" className={linkBtn} onClick={onAdd}>
            + Add Link
          </button>
        )}
      </div>
      <div className="overflow-hidden rounded-[8px] border border-[#e2e8f0]">
        <Table heads={['URL', 'Added Date', 'Valid for', 'Status', 'Action>']}>
          {links.map((l) => (
            <tr key={l.id} className="[&>td]:px-4 [&>td]:py-3">
              <td className="max-w-[240px] truncate text-[#004cb6]">{l.url}</td>
              <td className="whitespace-nowrap">{formatDisplayDate(l.addedDate)}</td>
              <td className="whitespace-nowrap">{l.validForDays} days</td>
              <td>
                <Badge label={linkStatus(l)} tone={toneForStatus(linkStatus(l))} />
              </td>
              <td className="whitespace-nowrap text-right text-[#475569]">
                <button
                  type="button"
                  aria-label="Copy link"
                  className="mr-3"
                  onClick={() =>
                    navigator.clipboard?.writeText(l.url).then(
                      () => pushToast('Link copied', 'info'),
                      () => pushToast('Could not copy. Select the link and copy it.', 'error')
                    )
                  }
                >
                  <Copy className="h-4 w-4" />
                </button>
                <button type="button" aria-label="Remove link" onClick={() => onRemove(l.id)}>
                  <Icon name="delete" />
                </button>
              </td>
            </tr>
          ))}
          {!links.length && (
            <tr>
              <td colSpan={5} className="px-4 py-4 text-center text-[#64748b]">
                No payment link added.
              </td>
            </tr>
          )}
        </Table>
      </div>
    </div>
  );
};

/** The money box shown beside an invoice. */
const Sums: React.FC<{ rows: Array<[string, string, string?]>; total: string }> = ({ rows, total }) => (
  <dl className="rounded-[8px] bg-[#f8fafc] p-4 text-[13px] tabular-nums">
    {rows.map(([k, v, c]) => (
      <div key={k} className="flex justify-between py-1.5">
        <dt className="text-[#475569]">{k}</dt>
        <dd className={`font-medium ${c || ''}`}>{v}</dd>
      </div>
    ))}
    <div className="mt-1.5 flex justify-between border-t border-[#e2e8f0] pt-3 text-[14px] font-semibold">
      <dt>Total</dt>
      <dd>{total}</dd>
    </div>
  </dl>
);

const InvoiceForm: React.FC<{ invoice?: Invoice; onDone: () => void }> = ({ invoice, onDone }) => {
  const { state, createInvoice, updateInvoice, pushToast } = useFinance();
  const { ensure } = useParties();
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
  });
  const [items, setItems] = useState(() => (invoice?.lineItems || [{ id: uid('li'), description: '', amount: 0 }]).map((l) => ({ ...l, amount: l.amount ? String(l.amount) : '' })));
  const [file, setFile] = useState<Attachment | null>(invoice?.attachmentName ? { name: invoice.attachmentName, id: invoice.attachmentId } : null);
  const [links, setLinks] = useState<InvoicePaymentLink[]>(invoice?.paymentLinks || []);
  const [linking, setLinking] = useState(false);
  const set = (p: Partial<typeof f>) => setF({ ...f, ...p });
  const paid = Boolean(invoice && state.transactions.some((t) => t.invoiceId === invoice.id));
  const inr = f.currency === 'INR';
  // The total is what the person typed. The services only share it out, and never change it.
  const [amount, setAmount] = useState(invoice ? String(invoice.subtotal) : '');
  const subtotal = round2(Number(amount) || 0);
  const left = round2(subtotal - items.reduce((n, l) => n + (Number(l.amount) || 0), 0));
  const gstRate = inr ? Number(f.gst) : 0;
  const gst = round2((subtotal * gstRate) / 100);
  const tdsRate = inr ? Number(f.tds) || 0 : 0;
  const tds = round2((subtotal * tdsRate) / 100);
  const total = round2(subtotal + gst);
  const split = gstSplit(gst, state.companies.find((c) => c.id === f.company)?.gstin, f.gstin);

  const m = (n: number) => formatMoney(n, f.currency);
  const terms = f.date && f.due ? Math.round((Date.parse(f.due) - Date.parse(f.date)) / 86400000) : 0;
  const rates = (list: number[], now: number, yes: string) =>
    [...new Set([...list, now])].sort((a, b) => a - b).map((r) => (
      <option key={r} value={r}>
        {r ? `${yes} (${r}%)` : 'No'}
      </option>
    ));
  return (
    <>
    <form
      className="space-y-6"
      onSubmit={async (e) => {
        e.preventDefault();
        if (f.gstin && !GSTIN_RE.test(f.gstin)) return pushToast("The client's GSTIN looks wrong. It has 15 characters.", 'error');
        if (left) return pushToast(left > 0 ? `${m(left)} of the amount is not split yet. Add it to a service.` : `The services are ${m(-left)} more than the amount`, 'error');
        const client = await ensure(f.client, 'client', f.company, 'invoices');
        if (!client) return;
        const draft: InvoiceDraft = {
          invoiceNo: f.no,
          companyId: f.company,
          date: f.date,
          dueDate: f.due,
          client,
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
          paymentLinks: links,
          notes: f.notes.trim() || undefined,
          attachmentName: file?.name,
          attachmentId: file?.id,
        };
        if (invoice ? updateInvoice(invoice.id, draft) : createInvoice(draft)) onDone();
      }}
    >
      <PageHead title={invoice ? `Edit ${invoice.invoiceNo}` : 'New Invoice'} onBack={onDone} />
      <div className="grid items-start gap-6 xl:grid-cols-[1fr_300px]">
        <div className={`${card} min-w-0 space-y-6 p-4 sm:p-6`}>
          <div>
            <h3 className="mb-4 text-[14px] font-semibold">Invoice Info</h3>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Invoice No.">
                <input required value={f.no} onChange={(e) => set({ no: e.target.value })} />
              </Field>
        <Field label="Client">
          <PartyPicker
            kind="client"
            companyId={f.company}
            area="invoices"
            required
            placeholder="Select or add a client"
            value={f.client}
            onChange={(client) => {
              const old = state.invoices.find((i) => i.companyId === f.company && same(i.client, client));
              set({ client, ...(old ? { gstin: old.clientGstin || f.gstin, address: old.clientAddress || f.address } : {}) });
            }}
          />
        </Field>
              <Field label="Invoice Date">
                <input type="date" required value={f.date} onChange={(e) => set({ date: e.target.value, ...(e.target.value && !invoice ? { due: addDays(e.target.value, cfg.defaultPaymentTermsDays) } : {}) })} />
              </Field>
              <Field label={`Due Date${terms > 0 ? ` (${terms} Days)` : ''}`}>
                <input type="date" required min={f.date} value={f.due} onChange={(e) => set({ due: e.target.value })} />
              </Field>
        <Field label="Client GSTIN (optional)">
          <input maxLength={15} value={f.gstin} onChange={(e) => set({ gstin: e.target.value.toUpperCase().trim() })} />
        </Field>
        <Field label="Client address (optional)">
          <input value={f.address} onChange={(e) => set({ address: e.target.value })} />
        </Field>
        <Field label="Your company" hint={paid ? 'It has payments, so its company can not change.' : undefined}>
          <select disabled={paid} value={f.company} onChange={(e) => set({ company: e.target.value })}>
            {state.companies.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </Field>
            </div>
          </div>
          <div>
            <h3 className="mb-4 text-[14px] font-semibold">Amount</h3>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Currency">
                <select value={f.currency} onChange={(e) => set({ currency: e.target.value as 'INR' | 'USD' })}>
                  <option value="INR">₹ Indian Rupee</option>
                  <option value="USD">$ US Dollar (no GST)</option>
                </select>
              </Field>
              <Field label="Amount" hint="Total before GST">
                <input
                  type="number"
                  min="0.01"
                  step="0.01"
                  required
                  placeholder="0.00"
                  value={amount}
                  onChange={(e) => {
                    // A single service that still holds the whole amount keeps following it.
                    if (items.length === 1 && items[0].amount === amount) setItems([{ ...items[0], amount: e.target.value }]);
                    setAmount(e.target.value);
                  }}
                />
              </Field>
              {inr && (
                <>
                  <Field label="GST">
                    <select value={f.gst} onChange={(e) => set({ gst: e.target.value })}>
                      {rates([0, 5, 12, 18, 28], gstRate, 'Yes')}
                    </select>
                  </Field>
                  <Field label="TDS Includes">
                    <select value={f.tds} onChange={(e) => set({ tds: e.target.value })}>
                      {rates([0, 1, 2, 5, 10], tdsRate, 'Yes')}
                    </select>
                  </Field>
                </>
              )}
            </div>
          </div>
          <div>
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-[14px] font-semibold">Split Record</h3>
              <button type="button" className={linkBtn} onClick={() => setItems([...items, { id: uid('li'), description: '', amount: left > 0 ? String(left) : '' }])}>
                + Add
              </button>
            </div>
            <div className="overflow-hidden rounded-[8px] border border-[#e2e8f0]">
              <Table heads={['Services', 'Amount', 'Action>']}>
                {items.map((l, i) => {
                  const edit = (p: Partial<typeof l>) => setItems(items.map((x, k) => (k === i ? { ...x, ...p } : x)));
                  return (
                    <tr key={l.id} className="[&>td]:px-4 [&>td]:py-2">
                      <td>
                        <input required aria-label={`Service ${i + 1}`} placeholder="Service or product" value={l.description} onChange={(e) => edit({ description: e.target.value })} className={inputCls} />
                      </td>
                      <td className="w-[160px]">
                        <input required type="number" min="0.01" step="0.01" aria-label={`Amount ${i + 1} before GST`} placeholder="0.00" value={l.amount} onChange={(e) => edit({ amount: e.target.value })} className={inputCls} />
                      </td>
                      <td className="w-[70px] text-right">
                        <button type="button" aria-label={`Remove service ${i + 1}`} disabled={items.length === 1} onClick={() => setItems(items.filter((_, k) => k !== i).map((x, _, rest) => (rest.length === 1 ? { ...x, amount } : x)))} className="text-[#475569] hover:text-[#b91c1c] disabled:opacity-40">
                          <Icon name="delete" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </Table>
            </div>
            {(items.length > 1 || left !== 0) && (
              <p role="status" className={`mt-2 flex flex-wrap justify-between gap-2 text-[12px] font-medium ${left > 0 ? 'text-[#b45309]' : left < 0 ? 'text-[#b91c1c]' : 'text-[#15803d]'}`}>
                <span>
                  Split {m(round2(subtotal - left))} of {m(subtotal)}
                </span>
                <span>{left > 0 ? `${m(left)} left to split` : left < 0 ? `${m(-left)} too much` : 'Fully split'}</span>
              </p>
            )}
          </div>
          <LinkTable links={links} onAdd={() => setLinking(true)} onRemove={(id) => setLinks(links.filter((l) => l.id !== id))} />
          <Field label="Remarks">
            <textarea rows={2} placeholder="Printed on the invoice" value={f.notes} onChange={(e) => set({ notes: e.target.value })} />
          </Field>
          <AttachmentField value={file} onChange={setFile} />
        </div>
        <aside className={`${card} space-y-4 p-5 xl:sticky xl:top-[97px]`}>
          <div className="flex items-center justify-between gap-2">
            <span className="text-[14px] font-semibold">{f.no}</span>
            <Badge label={invoice?.status || 'New'} tone={invoice ? toneForStatus(invoice.status) : 'blue'} />
          </div>
          <p className="text-[13px] text-[#475569]">
            Bill To: <span className="font-medium text-[#0f172a]">{f.client || '—'}</span>
          </p>
          <Sums
            rows={[
              ['Subtotal', m(subtotal)],
              ...(split.igst ? [[`${f.gstin ? 'IGST' : 'GST'} (${gstRate}%)`, m(split.igst)] as [string, string]] : []),
              ...(split.cgst ? ([[`CGST (${gstRate / 2}%)`, m(split.cgst)], [`SGST (${gstRate / 2}%)`, m(split.sgst)]] as Array<[string, string]>) : []),
            ]}
            total={m(total)}
          />
          {tds > 0 && (
            <p className="flex justify-between text-[12px] text-[#475569]">
              <span>After {tdsRate}% TDS (- {m(tds)})</span>
              <span className="font-medium text-[#0f172a]">{m(total - tds)}</span>
            </p>
          )}
        </aside>
      </div>
      <FormFoot onCancel={onDone} />
    </form>
    {linking && (
      <LinkModal
        onClose={() => setLinking(false)}
        onAdd={(l) => {
          setLinks([...links, { ...l, id: uid('pl') }]);
          return true;
        }}
      />
    )}
    </>
  );
};

const PaymentForm: React.FC<{ invoice?: Invoice; onDone: () => void }> = ({ invoice, onDone }) => {
  const { state, recordInvoicePayment } = useFinance();
  const start = useStartAccount();
  const open = state.invoices.filter((i) => i.status !== 'Paid' && (state.selectedCompanyId === 'all' || i.companyId === state.selectedCompanyId));
  // The first payment normally carries the whole TDS.
  const seed = (i?: Invoice) => {
    const tds = i && i.currency === 'INR' && !i.paidAmount ? i.tdsAmount : 0;
    return { id: i?.id || '', tds: tds ? String(tds) : '', amount: i ? String(round2(invoiceDue(i) - tds)) : '', account: state.accounts.find((a) => !a.archived && a.type === 'Bank' && a.companyId === i?.companyId)?.id || (i ? '' : start) };
  };
  const [f, setF] = useState({ ...seed(invoice), rate: String(state.organization.usdInrRate), date: todayISO(), utr: '' });
  const set = (p: Partial<typeof f>) => setF({ ...f, ...p });
  const inv = state.invoices.find((i) => i.id === f.id);
  const usd = inv?.currency === 'USD';
  const due = inv ? invoiceDue(inv) : 0;
  const tds = usd ? 0 : Number(f.tds) || 0;
  const cash = round2((Number(f.amount) || 0) * (usd ? Number(f.rate) || 0 : 1));
  if (!invoice && !open.length) return <p className="py-6 text-center text-[13px] text-[#64748b]">Every invoice is paid.</p>;
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (recordInvoicePayment({ invoiceId: f.id, receivedAmount: Number(f.amount) || 0, exchangeRate: Number(f.rate) || 0, tdsWithheld: tds, accountId: f.account, date: f.date, utr: f.utr })) onDone();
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
        <div className="grid grid-cols-2 gap-3 rounded-[8px] bg-[#f8fafc] p-4 text-[12px]">
          <div>
            <p className="text-[#475569]">Invoice Amount</p>
            <p className="mt-1 text-[16px] font-semibold">{formatMoney(inv.totalAmount, inv.currency)}</p>
          </div>
          <div>
            <p className="text-[#475569]">Previously Received</p>
            <p className="mt-1 text-[16px] font-semibold text-[#15803d]">{formatMoney(inv.paidAmount, inv.currency)}</p>
          </div>
        </div>
      )}
      <div className="grid grid-cols-2 gap-4">
        <Field label={`Received Payment (${usd ? '$' : '₹'})`}>
          <input type="number" min={tds > 0 ? 0 : 0.01} step="0.01" required value={f.amount} onChange={(e) => set({ amount: e.target.value })} />
        </Field>
        {usd ? (
          <Field label="Exchange Rate (₹ for $1)">
            <input type="number" min="1" step="0.01" required value={f.rate} onChange={(e) => set({ rate: e.target.value })} />
          </Field>
        ) : (
          <Field label="TDS Withheld by Client (If Any)">
            <input type="number" min="0" step="0.01" placeholder="0.00" value={f.tds} onChange={(e) => set({ tds: e.target.value, ...(inv ? { amount: String(bankAfterTds(due, Number(f.amount) || 0, tds, Number(e.target.value) || 0)) } : {}) })} />
          </Field>
        )}
      </div>
      {inv && !usd && <OverInvoice due={due} bank={Number(f.amount) || 0} tds={tds} onFix={(n) => set({ amount: String(n) })} />}
      <Field label="Receiving Account">
        <select required value={f.account} onChange={(e) => set({ account: e.target.value })}>
          <AccountOptions company={inv?.companyId} only={(a) => a.type !== 'Corporate Card'} />
        </select>
      </Field>
      <div className="grid grid-cols-2 gap-4">
        <Field label="Payment Date">
          <input type="date" required value={f.date} onChange={(e) => set({ date: e.target.value })} />
        </Field>
        <Field label="UTR / REF">
          <input placeholder="Enter UTR" value={f.utr} onChange={(e) => set({ utr: e.target.value })} />
        </Field>
      </div>
      {inv && (
        <div className="space-y-1.5 rounded-[8px] border border-[#e2e8f0] p-3 text-[12px]">
          <p className="flex justify-between">
            <span className="text-[#475569]">Net Received in Bank</span>
            <span className="font-semibold">{formatINR(cash)}</span>
          </p>
          {tds > 0 && (
            <p className="flex justify-between">
              <span className="text-[#475569]">TDS Withheld by Client</span>
              <span className="font-semibold">{formatINR(tds)}</span>
            </p>
          )}
          <p className="flex justify-between">
            <span className="text-[#475569]">Balance after this payment</span>
            <span className="font-semibold">{formatMoney(Math.max(0, round2(due - (Number(f.amount) || 0) - tds)), inv.currency)}</span>
          </p>
        </div>
      )}
      <button type="submit" className={`${primaryBtn} !h-[38px] w-full`}>
        {!cash && tds > 0 ? `Record ${formatINR(tds)} TDS` : `Record ${formatINR(cash)} Payment`}
      </button>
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
      <Field label="Invoice Prefix">
        <input value={f.prefix} onChange={(e) => setF({ ...f, prefix: e.target.value })} />
      </Field>
      <Field label="Next Sequence #" hint={`Next invoice: ${f.prefix}${f.next}`}>
        <input type="number" min="1" step="1" required value={f.next} onChange={(e) => setF({ ...f, next: e.target.value })} />
      </Field>
      <Field label="Default Payment Terms">
        <select value={f.terms} onChange={(e) => setF({ ...f, terms: e.target.value })}>
          {[...new Set([0, 7, 15, 30, 45, 60, c.defaultPaymentTermsDays])].sort((a, b) => a - b).map((d) => (
            <option key={d} value={d}>
              {d ? `Net ${d} Days` : 'Due on receipt'}
            </option>
          ))}
        </select>
      </Field>
      <FormFoot onCancel={onDone} save="Save" />
    </form>
  );
};

type View = { kind: 'new' | 'settings' | 'pay' } | { kind: 'detail' | 'edit' | 'payOne'; id: string };

export const InvoicesPage: React.FC<{ openCreateExternal?: boolean; onClearCreateExternal?: () => void; openId?: string | null; onClearOpenId?: () => void }> = ({ openCreateExternal, onClearCreateExternal, openId, onClearOpenId }) => {
  const { state, deleteInvoice, addPaymentLink, removePaymentLink, setActivePage, setSelectedTxnId } = useFinance();
  const confirm = useConfirm();
  const exportCsv = useExport();
  const periods = usePeriods();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const [period, setPeriod] = useState('all');
  const [view, setView] = useState<View | null>(null);
  const [linking, setLinking] = useState(false);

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
  const tdsOf = (id: string) => state.transactions.reduce((n, t) => (t.invoiceId === id ? n + (t.tdsAmount || 0) : n), 0);
  const close = () => setView(null);
  useCompanySwitch(inv && [inv.companyId], close);
  const back = () => setView(inv ? { kind: 'detail', id: inv.id } : null);
  const paged = usePaged(rows, 10, [search, status, period, state.selectedCompanyId].join('|'));
  const remove = async (i: Invoice) => {
    if (await confirm({ title: `Delete ${i.invoiceNo}?`, text: 'This can not be undone.', confirmLabel: 'Delete invoice', danger: true })) if (deleteInvoice(i.id)) close();
  };
  const file = (i: Invoice) => invoiceHtml(i, state.companies.find((c) => c.id === i.companyId));
  const payModal = (
    <Modal open={view?.kind === 'pay' || (view?.kind === 'payOne' && Boolean(inv))} onClose={close} title="Record Payment" subtitle={inv ? `${inv.invoiceNo} • ${inv.client}` : undefined} maxWidthClass="max-w-[448px]">
      <PaymentForm key={inv?.id || 'any'} invoice={inv} onDone={close} />
    </Modal>
  );

  if (view?.kind === 'new' || (view?.kind === 'edit' && inv)) return <InvoiceForm key={inv?.id || 'new'} invoice={inv} onDone={back} />;
  if (view?.kind === 'detail' && inv) {
    const m = (n: number) => formatMoney(n, inv.currency);
    const tax = gstSplit(inv.gstAmount, company?.gstin, inv.clientGstin);
    return (
      <div className="space-y-6">
        <PageHead title={inv.invoiceNo} onBack={close} chips={<Badge label={inv.status} tone={toneForStatus(inv.status)} />}>
          <button type="button" className={dangerBtn} onClick={() => void remove(inv)}>
            <Icon name="delete" /> Delete
          </button>
          <button type="button" className={plainBtn} onClick={() => setView({ kind: 'edit', id: inv.id })}>
            <Icon name="edit" /> Edit
          </button>
          <button type="button" className={plainBtn} onClick={() => void saveFile(`${inv.invoiceNo.replace(/[^\w-]+/g, '-')}.html`, file(inv))}>
            <Download className="h-4 w-4" /> Download
          </button>
          <button type="button" className={plainBtn} onClick={() => printInvoice(file(inv))}>
            <Printer className="h-4 w-4" /> Print / PDF
          </button>
          {inv.status !== 'Paid' && (
            <button type="button" className={primaryBtn} onClick={() => setView({ kind: 'payOne', id: inv.id })}>
              Record Payment
            </button>
          )}
        </PageHead>
        <div className="grid items-start gap-6 xl:grid-cols-[1fr_300px]">
          <div className="min-w-0 space-y-6">
            <Section title="Invoice Info">
              <Facts items={[['Client', inv.client], ['Client GSTIN', inv.clientGstin], ['Billed By', company?.name], ['Currency', inv.currency], ['Invoice Date', formatDisplayDate(inv.date)], ['Due Date', formatDisplayDate(inv.dueDate)], ['Client Address', inv.clientAddress], ['Remarks', inv.notes]]} />
            </Section>
            <Section title="Split Record">
              <div className="overflow-hidden rounded-[8px] border border-[#e2e8f0]">
                <Table heads={['Services', 'Amount>']}>
                  {inv.lineItems.map((l) => (
                    <tr key={l.id}>
                      <td className="px-4 py-3">{l.description}</td>
                      <td className="px-4 py-3 text-right font-medium">{m(l.amount)}</td>
                    </tr>
                  ))}
                </Table>
              </div>
            </Section>
            <Section title="Payments Received">
              <div className="overflow-hidden rounded-[8px] border border-[#e2e8f0]">
                <Table heads={['Txn Date', 'Account', 'UTR / REF', 'TDS>', 'Amount>']}>
                  {payments.map((t) => (
                    <tr
                      key={t.id}
                      className={rowCls}
                      onClick={() => {
                        setSelectedTxnId(t.id);
                        setActivePage('transactions');
                      }}
                    >
                      <td className="whitespace-nowrap">{formatDisplayDate(t.date)}</td>
                      <td>{state.accounts.find((a) => a.id === t.accountId)?.displayName}</td>
                      <td>{t.utr || '—'}</td>
                      <td className="text-right">{t.tdsAmount ? formatINR(t.tdsAmount) : '—'}</td>
                      <td className="whitespace-nowrap text-right font-medium text-[#15803d]">+ {formatINR(t.amount)}</td>
                    </tr>
                  ))}
                  {!payments.length && (
                    <tr>
                      <td colSpan={5} className="px-4 py-4 text-center text-[#64748b]">
                        No payment received yet.
                      </td>
                    </tr>
                  )}
                </Table>
              </div>
            </Section>
            <Section>
              <LinkTable links={inv.paymentLinks} onAdd={inv.status !== 'Paid' ? () => setLinking(true) : undefined} onRemove={(id) => removePaymentLink(inv.id, id)} />
            </Section>
            {inv.attachmentName && (
              <Section title="Attached File">
                <AttachmentView name={inv.attachmentName} id={inv.attachmentId} />
              </Section>
            )}
          </div>
          <aside className={`${card} space-y-4 p-5`}>
            <p className="text-[13px] text-[#475569]">
              Bill To: <span className="font-medium text-[#0f172a]">{inv.client}</span>
            </p>
            <Sums
              rows={[
                ['Subtotal', m(inv.subtotal)],
                ...(tax.igst ? [[`${inv.clientGstin ? 'IGST' : 'GST'} (${inv.gstRate}%)`, m(tax.igst)] as [string, string]] : []),
                ...(tax.cgst ? ([[`CGST (${inv.gstRate / 2}%)`, m(tax.cgst)], [`SGST (${inv.gstRate / 2}%)`, m(tax.sgst)]] as Array<[string, string]>) : []),
              ]}
              total={m(inv.totalAmount)}
            />
            <Facts cols="grid-cols-2" items={[...((tdsOf(inv.id) ? [['Received in Bank', m(round2(inv.paidAmount - tdsOf(inv.id)))], ['TDS by Client', m(tdsOf(inv.id))]] : [['Received', m(inv.paidAmount)]]) as Array<[string, string]>), ['Due', m(invoiceDue(inv))]]} />
          </aside>
        </div>
        {payModal}
        {linking && <LinkModal onClose={() => setLinking(false)} onAdd={(l) => addPaymentLink(inv.id, l)} />}
      </div>
    );
  }


  return (
    <div className="space-y-5">
      <Toolbar label="Search invoices" search={search} onSearch={setSearch}>
        <FilterSelect label="Status" value={status} onChange={setStatus} options={[['all', 'All Status'], ['Pending', 'Pending'], ['Partially Paid', 'Partially Paid'], ['Overdue', 'Overdue'], ['Paid', 'Paid']]} />
        <MonthPager value={period} onChange={setPeriod} />
        <button type="button" aria-label="Invoice settings" title="Invoice settings" onClick={() => setView({ kind: 'settings' })} className={`${plainBtn} !px-2.5`}>
          <Settings className="h-4 w-4" />
        </button>
        <button type="button" aria-label="Export invoices" title="Export" className={`${plainBtn} !px-2.5`} onClick={() => exportCsv('invoices', ['Invoice', 'Invoice Date', 'Due Date', 'Client', 'Client GSTIN', 'Currency', 'Subtotal', 'GST', 'Total', 'Received', 'Due amount', 'Status'], rows.map((i) => [i.invoiceNo, i.date, i.dueDate, i.client, i.clientGstin || '', i.currency, i.subtotal, i.gstAmount, i.totalAmount, i.paidAmount, invoiceDue(i), i.status]))}>
          <Download className="h-4 w-4" />
        </button>
        <button type="button" onClick={() => setView({ kind: 'pay' })} className={plainBtn}>
          Record Payment
        </button>
        <button type="button" onClick={() => setView({ kind: 'new' })} className={primaryBtn}>
          <Plus className="h-4 w-4" /> Create New
        </button>
      </Toolbar>
      <Strip
        items={[
          { label: 'Total Invoiced', value: formatINR(sum((i) => i.totalAmount)) },
          { label: 'Collected Amount', value: formatINR(sum((i) => i.paidAmount)), color: 'text-[#15803d]' },
          { label: 'Outstanding Receivables', value: formatINR(sum(invoiceDue)), color: 'text-[#b45309]' },
          { label: 'Overdue Invoices', value: formatINR(sum((i) => (i.status === 'Overdue' ? invoiceDue(i) : 0))), color: 'text-[#b91c1c]' },
        ]}
      />
      <div className={`${card} overflow-hidden`}>
        <Table
          heads={['Invoice No.', 'Client', 'Due Date', 'Status', 'Total / Due', 'Action>']}
          empty={!rows.length && (mine.length ? <EmptyState title="No invoice matches" text="Try another month, search or status." /> : <EmptyState title="No invoices yet" text="Create one, then record each payment against it." action={{ label: 'Create New', onClick: () => setView({ kind: 'new' }) }} />)}
        >
          {paged.shown.map((i) => (
            <tr key={i.id} onClick={() => setView({ kind: 'detail', id: i.id })} className={rowCls}>
              <td className="whitespace-nowrap">
                <Two a={i.invoiceNo} b={formatDisplayDate(i.date)} />
              </td>
              <td className="font-medium">{i.client}</td>
              <td className="whitespace-nowrap">{formatDisplayDate(i.dueDate)}</td>
              <td>
                <Badge label={i.status} tone={toneForStatus(i.status)} />
              </td>
              <td className="whitespace-nowrap">
                <p className="font-medium">{formatMoney(i.totalAmount, i.currency)}</p>
                <p className={`mt-1 ${invoiceDue(i) ? 'text-[#b91c1c]' : 'text-[#15803d]'}`}>{invoiceDue(i) ? `Due ${formatMoney(invoiceDue(i), i.currency)}` : 'Fully paid'}</p>
                {tdsOf(i.id) > 0 && <p className="mt-1 text-[#475569]">TDS by client {formatINR(tdsOf(i.id))}</p>}
              </td>
              <td className="whitespace-nowrap text-right" onClick={(e) => e.stopPropagation()}>
                {i.status !== 'Paid' && (
                  <button type="button" onClick={() => setView({ kind: 'payOne', id: i.id })} className={`${rowBtn} mr-2`}>
                    Record Payment
                  </button>
                )}
                <RowMenu
                  label={`Actions for ${i.invoiceNo}`}
                  items={[
                    { label: 'View', onClick: () => setView({ kind: 'detail', id: i.id }) },
                    { label: 'Edit', onClick: () => setView({ kind: 'edit', id: i.id }) },
                    { label: 'Print / PDF', onClick: () => printInvoice(file(i)) },
                    { label: 'Delete', danger: true, onClick: () => void remove(i) },
                  ]}
                />
              </td>
            </tr>
          ))}
        </Table>
        <Pager p={paged} noun="invoices" />
      </div>
      {payModal}
      <Modal open={view?.kind === 'settings'} onClose={close} title="Invoice Settings" maxWidthClass="max-w-[448px]">
        <NumberingForm onDone={close} />
      </Modal>
    </div>
  );
};
