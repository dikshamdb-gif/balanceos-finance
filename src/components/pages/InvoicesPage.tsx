import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Copy, Link2, Plus, Printer, Search, Settings } from 'lucide-react';
import { useFinance } from '../../context/FinanceContext';
import type { Invoice, InvoiceLineItem, InvoicePaymentLink, InvoiceStatus } from '../../types/finance';
import { formatDisplayDate, formatINR, formatMoney, formatMonthLabel, generateUTR, shiftMonth, todayISO, uid } from '../../utils/format';
import { Badge, toneForStatus } from '../ui/Badge';
import { Modal } from '../ui/Modal';

interface InvoicesPageProps {
  openCreateExternal?: boolean;
  onClearCreateExternal?: () => void;
}

export const InvoicesPage: React.FC<InvoicesPageProps> = ({
  openCreateExternal,
  onClearCreateExternal,
}) => {
  const { state, createInvoice, recordInvoicePayment, updateInvoiceSettings, pushToast } = useFinance();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | InvoiceStatus>('all');
  const [monthFilter, setMonthFilter] = useState('all');

  const [createOpen, setCreateOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [paymentModalInvId, setPaymentModalInvId] = useState<string | null>(null);
  const [detailInvoice, setDetailInvoice] = useState<Invoice | null>(null);

  const isCreateModalOpen = Boolean(openCreateExternal || createOpen);
  const closeCreate = () => {
    setCreateOpen(false);
    onClearCreateExternal?.();
  };

  // Invoice Settings state
  const [prefix, setPrefix] = useState(state.invoiceSettings.prefix);
  const [nextSeq, setNextSeq] = useState(String(state.invoiceSettings.nextSequence));
  const [termsDays, setTermsDays] = useState(String(state.invoiceSettings.defaultPaymentTermsDays));

  // New Invoice form state
  const [invNo, setInvNo] = useState(`${state.invoiceSettings.prefix}${state.invoiceSettings.nextSequence}`);
  const [invDate, setInvDate] = useState(() => todayISO());
  const [invDueDate, setInvDueDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + (state.invoiceSettings.defaultPaymentTermsDays || 15));
    return d.toISOString().slice(0, 10);
  });
  const [invClient, setInvClient] = useState('');
  const [invCompanyId, setInvCompanyId] = useState(state.companies[0]?.id || 'comp-1');
  const [invCurrency, setInvCurrency] = useState<'INR' | 'USD'>('INR');
  const [invGst, setInvGst] = useState(true);
  const [invTds, setInvTds] = useState(false);
  const [lineItems, setLineItems] = useState<InvoiceLineItem[]>([
    { id: 'nli-1', description: '', amount: 0 },
  ]);
  const [paymentLinks, setPaymentLinks] = useState<InvoicePaymentLink[]>([]);
  const [newLinkUrl, setNewLinkUrl] = useState('');
  const [invAttachment, setInvAttachment] = useState('');

  // Record Payment modal state
  const activePayInv = state.invoices.find((i) => i.id === paymentModalInvId) || state.invoices.find((i) => i.status !== 'Paid');
  const [payInvId, setPayInvId] = useState(activePayInv?.id || '');
  const selectedPayInv = state.invoices.find((i) => i.id === (paymentModalInvId || payInvId)) || activePayInv;
  const [payAmount, setPayAmount] = useState('');
  const [payTds, setPayTds] = useState('0');
  const [payExRate, setPayExRate] = useState('86');
  const [payAccountId, setPayAccountId] = useState(state.accounts[0]?.id || 'acc-hdfc');
  const [payDate, setPayDate] = useState(() => todayISO());
  const [payUtr, setPayUtr] = useState(() => generateUTR('INV'));

  const compFiltered = useMemo(
    () => state.invoices.filter((i) => state.selectedCompanyId === 'all' || i.companyId === state.selectedCompanyId),
    [state.invoices, state.selectedCompanyId]
  );

  const today = todayISO();
  const getEffectiveStatus = (inv: Invoice): InvoiceStatus =>
    inv.status !== 'Paid' && inv.dueDate < today ? 'Overdue' : inv.status;

  const filteredInvoices = useMemo(() => {
    const q = search.trim().toLowerCase();
    return compFiltered.filter((inv) => {
      const eff = getEffectiveStatus(inv);
      if (statusFilter !== 'all' && eff !== statusFilter) return false;
      if (monthFilter !== 'all' && !inv.date.startsWith(monthFilter)) return false;
      if (q && !inv.invoiceNo.toLowerCase().includes(q) && !inv.client.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [compFiltered, statusFilter, monthFilter, search, today]);

  const kpis = useMemo(() => {
    const toInr = (inv: Invoice, amt: number) => (inv.currency === 'USD' ? amt * 86 : amt);
    const totalInvoiced = compFiltered.reduce((s, i) => s + toInr(i, i.totalAmount), 0);
    const collected = compFiltered.reduce((s, i) => s + toInr(i, i.paidAmount), 0);
    const outstanding = compFiltered.reduce((s, i) => s + toInr(i, Math.max(0, i.totalAmount - i.paidAmount)), 0);
    const overdue = compFiltered
      .filter((i) => getEffectiveStatus(i) === 'Overdue')
      .reduce((s, i) => s + toInr(i, Math.max(0, i.totalAmount - i.paidAmount)), 0);
    return { totalInvoiced, collected, outstanding, overdue };
  }, [compFiltered, today]);

  const subtotal = lineItems.reduce((s, li) => s + (Number(li.amount) || 0), 0);
  const gstAmt = invGst ? Math.round(subtotal * 0.18) : 0;
  const tdsAmt = invTds ? Math.round(subtotal * 0.1) : 0;
  const grandTotal = subtotal + gstAmt;

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex h-[36px] w-[260px] items-center gap-2 rounded-[8px] border border-[#e2e8f0] bg-white px-3">
            <Search className="h-4 w-4 text-[#64748b]" />
            <input
              id="inv-search"
              aria-label="Search invoices"
              type="search"
              placeholder="Search for anything"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full bg-transparent text-[13px] focus:outline-none"
            />
          </div>

          <select
            id="inv-status-filter"
            aria-label="Filter invoices by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | InvoiceStatus)}
            className="h-[36px] rounded-[8px] border border-[#e2e8f0] bg-white px-3 text-[13px]"
          >
            <option value="all">All Status</option>
            <option value="Paid">Paid</option>
            <option value="Partially Paid">Partially Paid</option>
            <option value="Pending">Pending</option>
            <option value="Overdue">Overdue</option>
          </select>

          <div className="flex h-[36px] items-center gap-1 rounded-[8px] border border-[#e2e8f0] bg-white px-2 text-[13px]">
            <button type="button" onClick={() => setMonthFilter((m) => shiftMonth(m, -1))} className="rounded p-1 hover:bg-[#f1f5f9]">
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setMonthFilter((m) => (m === 'all' ? '2026-12' : 'all'))}
              className="min-w-[92px] text-center font-medium"
            >
              {formatMonthLabel(monthFilter)}
            </button>
            <button type="button" onClick={() => setMonthFilter((m) => shiftMonth(m, 1))} className="rounded p-1 hover:bg-[#f1f5f9]">
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            aria-label="Invoice Settings"
            onClick={() => setSettingsOpen(true)}
            className="flex h-[36px] w-[36px] items-center justify-center rounded-[8px] border border-[#e2e8f0] bg-white text-[#475569] hover:bg-[#f8fafc]"
          >
            <Settings className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              const firstOpen = state.invoices.find((i) => i.status !== 'Paid');
              if (firstOpen) {
                setPaymentModalInvId(firstOpen.id);
                setPayInvId(firstOpen.id);
                setPayAmount(String(Math.max(0, firstOpen.totalAmount - firstOpen.paidAmount)));
              }
            }}
            className="rounded-[8px] border border-[#e2e8f0] bg-white px-4 py-2 text-[13px] font-medium text-[#0f172a] hover:bg-[#f8fafc]"
          >
            Record Payment
          </button>
          <button
            type="button"
            onClick={() => {
              setInvNo(`${state.invoiceSettings.prefix}${state.invoiceSettings.nextSequence}`);
              setCreateOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-[8px] bg-[#004cb6] px-4 py-2 text-[13px] font-medium text-white hover:bg-[#0b63e5]"
          >
            <Plus className="h-4 w-4" /> Create New
          </button>
        </div>
      </div>

      {/* 4 KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-[12px] border border-[#e2e8f0] bg-white p-5 shadow-xs">
          <p className="text-[12px] text-[#475569]">Total Invoiced</p>
          <p className="mt-1.5 text-[22px] font-semibold text-[#0f172a]">{formatINR(kpis.totalInvoiced)}</p>
        </div>
        <div className="rounded-[12px] border border-[#e2e8f0] bg-white p-5 shadow-xs">
          <p className="text-[12px] text-[#475569]">Collected Amount</p>
          <p className="mt-1.5 text-[22px] font-semibold text-[#16a34a]">{formatINR(kpis.collected)}</p>
        </div>
        <div className="rounded-[12px] border border-[#e2e8f0] bg-white p-5 shadow-xs">
          <p className="text-[12px] text-[#475569]">Outstanding Receivables</p>
          <p className="mt-1.5 text-[22px] font-semibold text-[#0f172a]">{formatINR(kpis.outstanding)}</p>
        </div>
        <div className="rounded-[12px] border border-[#e2e8f0] bg-white p-5 shadow-xs">
          <p className="text-[12px] text-[#475569]">Overdue Invoices</p>
          <p className="mt-1.5 text-[22px] font-semibold text-[#dc2626]">{formatINR(kpis.overdue)}</p>
        </div>
      </div>

      {/* Invoices Table */}
      <div className="table-wrapper rounded-[12px] border border-[#e2e8f0] bg-white shadow-xs">
        <table className="w-full border-collapse text-left text-[13px]">
          <thead className="bg-[#f8fafc] text-[11px] font-semibold uppercase tracking-wide text-[#64748b]">
            <tr>
              <th scope="col" className="px-5 py-3">Invoice #</th>
              <th scope="col" className="px-5 py-3">Client</th>
              <th scope="col" className="px-5 py-3">Due Date</th>
              <th scope="col" className="px-5 py-3">Status</th>
              <th scope="col" className="px-5 py-3 text-right">Total / Due</th>
              <th scope="col" className="px-5 py-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#e2e8f0]">
            {filteredInvoices.map((inv) => {
              const due = Math.max(0, inv.totalAmount - inv.paidAmount);
              const effStatus = getEffectiveStatus(inv);
              return (
                <tr
                  key={inv.id}
                  onClick={() => setDetailInvoice(inv)}
                  className="cursor-pointer hover:bg-[#f8fafc]"
                >
                  <td className="px-5 py-4">
                    <p className="font-semibold text-[#004cb6]">{inv.invoiceNo}</p>
                    <p className="text-[11px] text-[#64748b]">{formatDisplayDate(inv.date)}</p>
                  </td>
                  <td className="px-5 py-4 font-medium text-[#0f172a]">{inv.client}</td>
                  <td className={`px-5 py-4 ${effStatus === 'Overdue' ? 'font-medium text-[#dc2626]' : 'text-[#475569]'}`}>
                    {formatDisplayDate(inv.dueDate)}
                  </td>
                  <td className="px-5 py-4">
                    <Badge label={effStatus} tone={toneForStatus(effStatus)} />
                  </td>
                  <td className="px-5 py-4 text-right">
                    <p className="font-semibold text-[#0f172a]">{formatMoney(inv.totalAmount, inv.currency)}</p>
                    <p className={`text-[11px] ${due === 0 ? 'text-[#16a34a]' : 'text-[#dc2626]'}`}>
                      {due === 0 ? `Due ${formatMoney(0, inv.currency)}` : `Due ${formatMoney(due, inv.currency)}`}
                    </p>
                  </td>
                  <td className="px-5 py-4 text-right" onClick={(e) => e.stopPropagation()}>
                    {inv.status !== 'Paid' ? (
                      <button
                        type="button"
                        onClick={() => {
                          setPaymentModalInvId(inv.id);
                          setPayInvId(inv.id);
                          setPayAmount(String(due));
                        }}
                        className="rounded-[6px] border border-[#bfdbfe] bg-[#eff6ff] px-3 py-1 text-[12px] font-medium text-[#004cb6] hover:bg-[#dbeafe]"
                      >
                        Record Pay
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setDetailInvoice(inv)}
                        className="text-[12px] font-medium text-[#64748b] hover:text-[#0f172a]"
                      >
                        View
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Create New Invoice Modal */}
      <Modal
        open={isCreateModalOpen}
        onClose={closeCreate}
        title="New Invoice"
        subtitle="Create GST/TDS compliant INR or USD invoice with payment links."
        maxWidthClass="max-w-[860px]"
      >
        <form
          className="space-y-5"
          onSubmit={(e) => {
            e.preventDefault();
            createInvoice({
              invoiceNo: invNo,
              companyId: invCompanyId,
              date: invDate,
              dueDate: invDueDate,
              client: invClient,
              currency: invCurrency,
              gstEnabled: invCurrency === 'INR' ? invGst : false,
              gstRate: invCurrency === 'INR' && invGst ? 18 : 0,
              tdsEnabled: invCurrency === 'INR' ? invTds : false,
              tdsRate: invCurrency === 'INR' && invTds ? 10 : 0,
              lineItems,
              subtotal,
              gstAmount: invCurrency === 'INR' ? gstAmt : 0,
              tdsAmount: invCurrency === 'INR' ? tdsAmt : 0,
              totalAmount: invCurrency === 'INR' ? grandTotal : subtotal,
              paymentLinks,
              attachmentName: invAttachment || undefined,
            });
            setInvAttachment('');
            closeCreate();
          }}
        >
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1">
              <label htmlFor="ci-no" className="block text-[12px] font-medium">Invoice No.</label>
              <input id="ci-no" required value={invNo} onChange={(e) => setInvNo(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] bg-white px-3 py-2 font-mono text-[13px]" />
            </div>
            <div className="space-y-1">
              <label htmlFor="ci-date" className="block text-[12px] font-medium">Date</label>
              <input id="ci-date" type="date" required value={invDate} onChange={(e) => setInvDate(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] bg-white px-3 py-2 text-[13px]" />
            </div>
            <div className="space-y-1">
              <label htmlFor="ci-due" className="block text-[12px] font-medium">Due Date</label>
              <input id="ci-due" type="date" required value={invDueDate} onChange={(e) => setInvDueDate(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] bg-white px-3 py-2 text-[13px]" />
            </div>
            <div className="space-y-1">
              <label htmlFor="ci-client" className="block text-[12px] font-medium">Client</label>
              <input id="ci-client" required value={invClient} onChange={(e) => setInvClient(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] bg-white px-3 py-2 text-[13px]" />
            </div>
            <div className="space-y-1">
              <label htmlFor="ci-comp" className="block text-[12px] font-medium">Company</label>
              <select id="ci-comp" value={invCompanyId} onChange={(e) => setInvCompanyId(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] bg-white px-3 py-2 text-[13px]">
                {state.companies.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label htmlFor="ci-curr" className="block text-[12px] font-medium">Currency</label>
              <select id="ci-curr" value={invCurrency} onChange={(e) => setInvCurrency(e.target.value as 'INR' | 'USD')} className="w-full rounded-[8px] border border-[#e2e8f0] bg-white px-3 py-2 text-[13px]">
                <option value="INR">INR — ₹</option>
                <option value="USD">USD — $</option>
              </select>
            </div>
          </div>

          {invCurrency === 'INR' && (
            <div className="flex flex-wrap gap-6 rounded-[8px] border border-[#e2e8f0] bg-[#f8fafc] px-4 py-3 text-[13px]">
              <label className="flex items-center gap-2 font-medium">
                <input type="checkbox" checked={invGst} onChange={(e) => setInvGst(e.target.checked)} className="h-4 w-4 accent-[#004cb6]" />
                GST (18%)
              </label>
              <label className="flex items-center gap-2 font-medium">
                <input type="checkbox" checked={invTds} onChange={(e) => setInvTds(e.target.checked)} className="h-4 w-4 accent-[#004cb6]" />
                TDS Includes (10%)
              </label>
            </div>
          )}

          {/* Split Record Line Items */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="text-[13px] font-semibold text-[#0f172a]">Split Record (Services)</h3>
              <button
                type="button"
                onClick={() =>
                  setLineItems((prev) => [...prev, { id: uid('li'), description: 'Consulting', amount: 10000 }])
                }
                className="text-[12px] font-medium text-[#004cb6] hover:underline"
              >
                + Add Line Item
              </button>
            </div>
            <div className="space-y-2">
              {lineItems.map((li, i) => (
                <div key={li.id} className="flex items-center gap-2">
                  <input
                    required
                    placeholder="Service / Milestone description"
                    value={li.description}
                    onChange={(e) =>
                      setLineItems((prev) =>
                        prev.map((row, idx) => (idx === i ? { ...row, description: e.target.value } : row))
                      )
                    }
                    className="flex-1 rounded-[8px] border border-[#e2e8f0] px-3 py-2 text-[13px]"
                  />
                  <input
                    type="number"
                    min={1}
                    required
                    value={li.amount}
                    onChange={(e) =>
                      setLineItems((prev) =>
                        prev.map((row, idx) => (idx === i ? { ...row, amount: Number(e.target.value) || 0 } : row))
                      )
                    }
                    className="w-[140px] rounded-[8px] border border-[#e2e8f0] px-3 py-2 text-right text-[13px]"
                  />
                  {lineItems.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setLineItems((prev) => prev.filter((_, idx) => idx !== i))}
                      className="text-[12px] text-[#dc2626] hover:underline"
                    >
                      Remove
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Payment Links */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="text-[13px] font-semibold text-[#0f172a]">Payment Links</h3>
              <div className="flex items-center gap-2">
                <input
                  id="ci-link-url"
                  aria-label="New payment link URL"
                  type="url"
                  placeholder="https://rzp.io/i/..."
                  value={newLinkUrl}
                  onChange={(e) => setNewLinkUrl(e.target.value)}
                  className="rounded-[6px] border border-[#e2e8f0] px-2.5 py-1 text-[12px]"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!newLinkUrl.trim()) return;
                    setPaymentLinks((prev) => [
                      ...prev,
                      { id: uid('pl'), url: newLinkUrl.trim(), addedDate: invDate, validForDays: 30, status: 'Active' },
                    ]);
                    setNewLinkUrl('');
                  }}
                  className="inline-flex items-center gap-1 rounded-[6px] border border-[#e2e8f0] px-2.5 py-1 text-[12px] font-medium text-[#004cb6]"
                >
                  <Link2 className="h-3.5 w-3.5" /> + Add Link
                </button>
              </div>
            </div>
            {paymentLinks.length > 0 && (
              <div className="rounded-[8px] border border-[#e2e8f0] divide-y divide-[#e2e8f0] text-[12px]">
                {paymentLinks.map((pl) => (
                  <div key={pl.id} className="flex items-center justify-between px-3 py-2">
                    <span className="truncate font-mono text-[#004cb6]">{pl.url}</span>
                    <div className="flex items-center gap-3">
                      <span className="text-[#64748b]">{pl.validForDays} days</span>
                      <Badge label={pl.status} tone={toneForStatus(pl.status)} />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Attachment Upload */}
          <label className="flex cursor-pointer items-center justify-between rounded-[8px] border border-dashed border-[#cbd5e1] bg-[#f8fafc] px-4 py-3 text-[13px] hover:border-[#004cb6]">
            <span className="text-[#475569]">
              {invAttachment ? `Attached: ${invAttachment}` : 'Drag & Drop signed PO / agreement PDF here'}
            </span>
            <span className="rounded-[6px] border border-[#e2e8f0] bg-white px-3 py-1 text-[12px] font-medium text-[#004cb6]">
              Browse File
            </span>
            <input
              type="file"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) setInvAttachment(f.name);
              }}
            />
          </label>

          {/* Live Summary */}
          <div className="rounded-[10px] border border-[#e2e8f0] bg-[#f8fafc] p-4 text-[13px]">
            <p className="font-semibold text-[#0f172a]">Bill To: {invClient}</p>
            <div className="mt-2 space-y-1">
              <div className="flex justify-between">
                <span className="text-[#475569]">Subtotal</span>
                <span className="font-medium">{formatMoney(subtotal, invCurrency)}</span>
              </div>
              {invCurrency === 'INR' && invGst && (
                <div className="flex justify-between">
                  <span className="text-[#475569]">GST (18%)</span>
                  <span className="font-medium">+ {formatINR(gstAmt)}</span>
                </div>
              )}
              {invCurrency === 'INR' && invTds && (
                <div className="flex justify-between text-[#b45309]">
                  <span>TDS Deductible (10% by client)</span>
                  <span>- {formatINR(tdsAmt)}</span>
                </div>
              )}
              <div className="flex justify-between border-t border-[#e2e8f0] pt-2 text-[15px] font-bold">
                <span>Invoice Total</span>
                <span>{formatMoney(invCurrency === 'INR' ? grandTotal : subtotal, invCurrency)}</span>
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button type="button" onClick={closeCreate} className="rounded-[8px] border border-[#e2e8f0] px-4 py-2 text-[13px]">Cancel</button>
            <button type="submit" className="rounded-[8px] bg-[#004cb6] px-5 py-2 text-[13px] font-medium text-white hover:bg-[#0b63e5]">Save Invoice</button>
          </div>
        </form>
      </Modal>

      {/* Record Payment Modal (1:32317 & 1:32958) */}
      <Modal
        open={Boolean(paymentModalInvId)}
        onClose={() => setPaymentModalInvId(null)}
        title="Record Invoice Payment"
        subtitle={selectedPayInv ? `${selectedPayInv.invoiceNo} • ${selectedPayInv.client}` : ''}
      >
        {selectedPayInv && (
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              recordInvoicePayment({
                invoiceId: selectedPayInv.id,
                receivedAmount: Number(payAmount) || 0,
                exchangeRate: selectedPayInv.currency === 'USD' ? Number(payExRate) || 96 : 1,
                tdsWithheld: selectedPayInv.currency === 'INR' ? Number(payTds) || 0 : 0,
                accountId: payAccountId,
                date: payDate,
                utr: payUtr,
              });
              setPaymentModalInvId(null);
            }}
          >
            <div className="grid grid-cols-3 gap-3 rounded-[8px] bg-[#f8fafc] p-3 text-[13px]">
              <div>
                <p className="text-[#64748b]">Invoice Total</p>
                <p className="font-semibold">{formatMoney(selectedPayInv.totalAmount, selectedPayInv.currency)}</p>
              </div>
              <div>
                <p className="text-[#64748b]">Paid So Far</p>
                <p className="font-semibold text-[#16a34a]">{formatMoney(selectedPayInv.paidAmount, selectedPayInv.currency)}</p>
              </div>
              <div>
                <p className="text-[#64748b]">Remaining Due</p>
                <button
                  type="button"
                  onClick={() => {
                    const rem = Math.max(0, selectedPayInv.totalAmount - selectedPayInv.paidAmount);
                    const tdsNum = selectedPayInv.currency === 'INR' ? Number(payTds) || 0 : 0;
                    setPayAmount(String(Math.max(0, rem - tdsNum)));
                  }}
                  className="font-semibold text-[#004cb6] hover:underline"
                >
                  {formatMoney(Math.max(0, selectedPayInv.totalAmount - selectedPayInv.paidAmount), selectedPayInv.currency)} (Fill)
                </button>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1">
                <label htmlFor="pay-inv-amt" className="block text-[12px] font-medium">
                  Received Payment ({selectedPayInv.currency === 'USD' ? '$' : '₹'})
                </label>
                <input
                  id="pay-inv-amt"
                  type="number"
                  min={1}
                  required
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                  className="w-full rounded-[8px] border border-[#e2e8f0] px-3 py-2 text-[13px]"
                />
              </div>

              {selectedPayInv.currency === 'USD' ? (
                <div className="space-y-1">
                  <label htmlFor="pay-inv-fx" className="block text-[12px] font-medium">Exchange Rate ($ → ₹)</label>
                  <input
                    id="pay-inv-fx"
                    type="number"
                    min={1}
                    required
                    value={payExRate}
                    onChange={(e) => setPayExRate(e.target.value)}
                    className="w-full rounded-[8px] border border-[#e2e8f0] px-3 py-2 text-[13px]"
                  />
                </div>
              ) : (
                <div className="space-y-1">
                  <label htmlFor="pay-inv-tds" className="block text-[12px] font-medium">TDS Withheld by Client (₹)</label>
                  <input
                    id="pay-inv-tds"
                    type="number"
                    min={0}
                    value={payTds}
                    onChange={(e) => setPayTds(e.target.value)}
                    className="w-full rounded-[8px] border border-[#e2e8f0] px-3 py-2 text-[13px]"
                  />
                </div>
              )}

              <div className="space-y-1">
                <label htmlFor="pay-inv-acc" className="block text-[12px] font-medium">Receiving Account</label>
                <select id="pay-inv-acc" value={payAccountId} onChange={(e) => setPayAccountId(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] px-3 py-2 text-[13px]">
                  {state.accounts.filter((a) => a.type !== 'Corporate Card').map((a) => (
                    <option key={a.id} value={a.id}>{a.displayName}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label htmlFor="pay-inv-date" className="block text-[12px] font-medium">Payment Date</label>
                <input id="pay-inv-date" type="date" required value={payDate} onChange={(e) => setPayDate(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] px-3 py-2 text-[13px]" />
              </div>
            </div>

            <div className="space-y-1">
              <label htmlFor="pay-inv-utr" className="block text-[12px] font-medium">UTR / Reference No.</label>
              <input id="pay-inv-utr" required value={payUtr} onChange={(e) => setPayUtr(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] px-3 py-2 font-mono text-[13px]" />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setPaymentModalInvId(null)} className="rounded-[8px] border border-[#e2e8f0] px-4 py-2 text-[13px]">Cancel</button>
              <button type="submit" className="rounded-[8px] bg-[#004cb6] px-5 py-2 text-[13px] font-medium text-white">
                Record {formatINR((Number(payAmount) || 0) * (selectedPayInv.currency === 'USD' ? Number(payExRate) || 96 : 1))} Payment
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Invoice Settings Modal (1:32643) */}
      <Modal open={settingsOpen} onClose={() => setSettingsOpen(false)} title="Invoice Settings">
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            updateInvoiceSettings({
              prefix,
              nextSequence: Number(nextSeq) || 1044,
              defaultPaymentTermsDays: Number(termsDays) || 15,
            });
            setSettingsOpen(false);
          }}
        >
          <div className="space-y-1">
            <label htmlFor="inv-set-prefix" className="block text-[12px] font-medium">Invoice Prefix</label>
            <input id="inv-set-prefix" required value={prefix} onChange={(e) => setPrefix(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] px-3 py-2 font-mono text-[13px]" />
          </div>
          <div className="space-y-1">
            <label htmlFor="inv-set-seq" className="block text-[12px] font-medium">Next Sequence #</label>
            <input id="inv-set-seq" type="number" required value={nextSeq} onChange={(e) => setNextSeq(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] px-3 py-2 text-[13px]" />
          </div>
          <div className="space-y-1">
            <label htmlFor="inv-set-terms" className="block text-[12px] font-medium">Default Payment Terms (Days)</label>
            <input id="inv-set-terms" type="number" required value={termsDays} onChange={(e) => setTermsDays(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] px-3 py-2 text-[13px]" />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setSettingsOpen(false)} className="rounded-[8px] border border-[#e2e8f0] px-4 py-2 text-[13px]">Cancel</button>
            <button type="submit" className="rounded-[8px] bg-[#004cb6] px-5 py-2 text-[13px] font-medium text-white">Save</button>
          </div>
        </form>
      </Modal>

      {/* Invoice Detail Modal */}
      <Modal
        open={Boolean(detailInvoice)}
        onClose={() => setDetailInvoice(null)}
        title={detailInvoice ? `${detailInvoice.invoiceNo} — ${detailInvoice.client}` : ''}
      >
        {detailInvoice && (
          <div className="space-y-4 text-[13px]">
            <div className="flex items-center justify-between">
              <Badge label={detailInvoice.status} tone={toneForStatus(detailInvoice.status)} />
              <span className="text-[#64748b]">Due: {formatDisplayDate(detailInvoice.dueDate)}</span>
            </div>
            <div className="rounded-[8px] border border-[#e2e8f0] divide-y divide-[#e2e8f0]">
              {detailInvoice.lineItems.map((li) => (
                <div key={li.id} className="flex justify-between px-4 py-2.5">
                  <span>{li.description}</span>
                  <span className="font-medium">{formatMoney(li.amount, detailInvoice.currency)}</span>
                </div>
              ))}
            </div>
            <div className="space-y-1 rounded-[8px] bg-[#f8fafc] p-4">
              <div className="flex justify-between">
                <span>Subtotal</span>
                <span>{formatMoney(detailInvoice.subtotal, detailInvoice.currency)}</span>
              </div>
              <div className="flex justify-between">
                <span>GST ({detailInvoice.gstRate}%)</span>
                <span>{formatMoney(detailInvoice.gstAmount, detailInvoice.currency)}</span>
              </div>
              <div className="flex justify-between font-bold border-t border-[#e2e8f0] pt-2">
                <span>Total</span>
                <span>{formatMoney(detailInvoice.totalAmount, detailInvoice.currency)}</span>
              </div>
              <div className="flex justify-between text-[#16a34a]">
                <span>Paid</span>
                <span>{formatMoney(detailInvoice.paidAmount, detailInvoice.currency)}</span>
              </div>
            </div>

            {detailInvoice.paymentLinks.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-[12px] font-semibold text-[#475569]">Payment Links</p>
                <div className="divide-y divide-[#e2e8f0] rounded-[8px] border border-[#e2e8f0]">
                  {detailInvoice.paymentLinks.map((pl) => (
                    <div key={pl.id} className="flex items-center justify-between px-3 py-2 text-[12px]">
                      <span className="truncate font-mono text-[#004cb6]">{pl.url}</span>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText(pl.url);
                          pushToast('Payment link copied to clipboard', 'info');
                        }}
                        className="inline-flex items-center gap-1 rounded border border-[#e2e8f0] px-2 py-0.5 text-[11px] font-medium hover:bg-[#f8fafc]"
                      >
                        <Copy className="h-3 w-3" /> Copy
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="flex flex-wrap justify-end gap-2 border-t border-[#e2e8f0] pt-3">
              <button
                type="button"
                onClick={() => {
                  window.print();
                }}
                className="inline-flex items-center gap-1.5 rounded-[8px] border border-[#e2e8f0] px-3.5 py-2 text-[13px] font-medium text-[#0f172a] hover:bg-[#f8fafc]"
              >
                <Printer className="h-3.5 w-3.5" /> Print / PDF
              </button>
              {detailInvoice.status !== 'Paid' && (
                <button
                  type="button"
                  onClick={() => {
                    const inv = detailInvoice;
                    setDetailInvoice(null);
                    setPaymentModalInvId(inv.id);
                    setPayInvId(inv.id);
                    setPayAmount(String(Math.max(0, inv.totalAmount - inv.paidAmount)));
                  }}
                  className="rounded-[8px] bg-[#004cb6] px-4 py-2 text-[13px] font-medium text-white hover:bg-[#0b63e5]"
                >
                  Record Payment
                </button>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
