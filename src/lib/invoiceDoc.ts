import type { Company, Invoice } from '../types/finance';
import { formatDisplayDate, formatMoney } from '../utils/format';
import { gstSplit } from './ledger';

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] as string);

/** A stand-alone invoice page. Opening it and choosing Print gives a clean A4 PDF. */
export function invoiceHtml(inv: Invoice, company?: Company): string {
  const m = (n: number) => esc(formatMoney(n, inv.currency));
  const tax = gstSplit(inv.gstAmount, company?.gstin, inv.clientGstin);
  const row = (k: string, v: string, cls = '') => `<tr class="${cls}"><td>${k}</td><td>${v}</td></tr>`;
  const half = inv.gstRate / 2;
  const totals = [
    row('Subtotal', m(inv.subtotal)),
    tax.igst ? row(`${inv.clientGstin && company?.gstin ? "IGST" : "GST"} ${inv.gstRate}%`, m(tax.igst)) : '',
    tax.cgst ? row(`CGST ${half}%`, m(tax.cgst)) + row(`SGST ${half}%`, m(tax.sgst)) : '',
    row('Total', m(inv.totalAmount), 'big'),
    inv.paidAmount ? row('Received', m(inv.paidAmount)) + row('Balance due', m(inv.totalAmount - inv.paidAmount), 'big') : '',
  ].join('');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${esc(inv.invoiceNo)}</title><style>
@page{size:A4;margin:16mm}body{font:14px/1.5 Arial,sans-serif;color:#0f172a;max-width:760px;margin:32px auto;padding:0 16px}
h1{font-size:26px;margin:0;color:#0c234b}h2{font-size:18px;margin:0}.top,.meta{display:flex;justify-content:space-between;gap:24px;margin-bottom:28px}.r{text-align:right}.m{color:#475569;white-space:pre-line}
table{width:100%;border-collapse:collapse}.items th{background:#0c234b;color:#fff;text-align:left;padding:8px 12px;-webkit-print-color-adjust:exact;print-color-adjust:exact}.items td{padding:10px 12px;border-bottom:1px solid #e2e8f0}.items th:last-child,.items td:last-child,.sum td:last-child{text-align:right;white-space:nowrap}
.sum{width:320px;margin:16px 0 0 auto}.sum td{padding:5px 12px}.big td{font-weight:700;font-size:16px;border-top:1px solid #0f172a}.note{margin-top:32px;color:#475569}</style></head><body>
<div class="top"><div><h2>${esc(company?.legalName || '')}</h2><div class="m">${esc([company?.address, company?.state].filter(Boolean).join('\n'))}${company?.gstin ? `\nGSTIN ${esc(company.gstin)}` : ''}${company?.pan ? `\nPAN ${esc(company.pan)}` : ''}</div></div>
<div class="r"><h1>${inv.gstEnabled ? 'Tax Invoice' : 'Invoice'}</h1><div>${esc(inv.invoiceNo)}</div></div></div>
<div class="meta"><div><b>Bill to</b><br>${esc(inv.client)}<div class="m">${esc(inv.clientAddress || '')}${inv.clientGstin ? `\nGSTIN ${esc(inv.clientGstin)}` : ''}</div></div><div class="r">Invoice date: ${formatDisplayDate(inv.date)}<br>Due: ${formatDisplayDate(inv.dueDate)}</div></div>
<table class="items"><thead><tr><th>Description</th><th>Amount</th></tr></thead><tbody>${inv.lineItems.map((l) => `<tr><td>${esc(l.description)}</td><td>${m(l.amount)}</td></tr>`).join('')}</tbody></table>
<table class="sum">${totals}</table>
${inv.notes ? `<p class="note">${esc(inv.notes)}</p>` : ''}${inv.paymentLinks.filter((p) => p.status === 'Active').map((p) => `<p class="note">Pay online: ${esc(p.url)}</p>`).join('')}
</body></html>`;
}

/** Opens the browser's print box for the invoice alone, where "Save as PDF" is a choice. */
export function printInvoice(html: string) {
  const frame = document.createElement('iframe');
  frame.style.cssText = 'position:fixed;width:0;height:0;border:0;right:0;bottom:0';
  frame.srcdoc = html;
  frame.onload = () => {
    frame.contentWindow?.addEventListener('afterprint', () => setTimeout(() => frame.remove(), 200));
    frame.contentWindow?.focus();
    frame.contentWindow?.print();
  };
  document.body.appendChild(frame);
}
