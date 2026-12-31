import React, { useEffect, useRef, useState } from 'react';
import { useFinance } from '../../context/FinanceContext';
import { bankAfterTds, gstInside, round2 } from '../../lib/ledger';
import { findFolder, same } from '../../lib/parties';
import { subChoices, type SubChoice } from '../../lib/subfolders';
import type { FolderItem } from '../../types/finance';
import { formatDisplayDate, formatINR, formatMoney, todayISO } from '../../utils/format';
import { Icon } from '../ui/Icon';
import { AccountOptions, AttachmentClip, AttachmentField, Field, FormFoot, OverInvoice, Section, linkBtn, type Attachment } from '../ui/Kit';
import { PartyPicker, useParties } from '../ui/PartyPicker';
import { StaffDialog } from './StaffDialog';
import { BalancePreview, CompanyOptions, useStartAccount, useStartCompany, useAccountFor, type FormProps } from './Forms';

const num = (s: string) => Number(s) || 0;

/** Keeps a half-typed form through a reload or a visit to another page. */
function useDraft<T>(key: string, start: () => T): [T, React.Dispatch<React.SetStateAction<T>>, () => void] {
  const name = `balanceos_draft_${key}`;
  const [value, setValue] = useState<T>(() => {
    try {
      const raw = localStorage.getItem(name);
      if (raw) return JSON.parse(raw) as T;
    } catch {
      // no storage in this view
    }
    return start();
  });
  const live = useRef(true);
  useEffect(() => {
    if (!live.current) return;
    try {
      localStorage.setItem(name, JSON.stringify(value));
    } catch {
      // kept on screen only
    }
  }, [name, value]);
  const clear = () => {
    live.current = false;
    try {
      localStorage.removeItem(name);
    } catch {
      // nothing was stored
    }
  };
  return [value, setValue, clear];
}

interface Row {
  key: number;
  date: string;
  party: string;
  amount: string;
  gst: string;
  remarks: string;
  file: Attachment | null;
}
const newRow = (date = todayISO()): Row => ({ key: Math.random(), date, party: '', amount: '', gst: '', remarks: '', file: null });
const blank = (r: Row) => !r.party.trim() && !r.amount && !r.remarks.trim() && !r.file;
const slashDate = (d: string) => d.split('-').reverse().join('/');

/** `paidBy` opens it for something an employee bought with their own money. */
export const ExpenseForm: React.FC<FormProps & { paidBy?: { name: string; companyId: string } }> = ({ onDone, onCancel, tabs, paidBy }) => {
  const { state, can, addExpenses, pushToast } = useFinance();
  const [pay, setPay] = useState<{ folder: FolderItem; start: SubChoice } | null>(null);
  const { ensure } = useParties();
  const startCompany = useStartCompany();
  const startAccount = useStartAccount();
  const accountFor = useAccountFor();
  const [d, setD, clearDraft] = useDraft(paidBy ? `claim_${paidBy.companyId}_${paidBy.name}` : 'expense', () => {
    const r = newRow();
    return { company: paidBy?.companyId || startCompany, account: startAccount, rows: [r], active: r.key, own: Boolean(paidBy), employee: paidBy?.name || '', approvedBy: '' };
  });
  const { rows, active } = d;
  const form = useRef<HTMLFormElement>(null);
  const edit = (key: number, p: Partial<Row>) => setD((o) => ({ ...o, rows: o.rows.map((r) => (r.key === key ? { ...r, ...p } : r)) }));
  const problem = (r: Row, i: number) => (!r.party.trim() ? `Row ${i + 1}: enter the vendor or party` : !(num(r.amount) > 0) ? `Row ${i + 1}: enter the paid amount` : !r.date ? `Row ${i + 1}: enter the date` : '');
  /** The row being typed must be complete before another one opens. */
  const settled = () => {
    const i = rows.findIndex((r) => r.key === active);
    const why = i >= 0 && !blank(rows[i]) ? problem(rows[i], i) : '';
    if (why) pushToast(why, 'error');
    return !why;
  };
  const focusRow = (key: number) => setTimeout(() => form.current?.querySelector<HTMLInputElement>(`[data-party="${key}"]`)?.focus());
  const addItem = () => {
    const open = rows.find((r) => r.key === active);
    if (open && blank(open)) return focusRow(open.key);
    if (!settled()) return;
    const r = newRow(rows[rows.length - 1]?.date);
    setD((o) => ({ ...o, rows: [...o.rows, r], active: r.key }));
    focusRow(r.key);
  };
  const remove = (key: number) =>
    setD((o) => {
      const left = o.rows.filter((r) => r.key !== key);
      if (left.length) return { ...o, rows: left };
      const r = newRow();
      return { ...o, rows: [r], active: r.key };
    });
  const total = rows.reduce((n, r) => n + num(r.amount), 0);
  const cell = 'h-[30px] w-full rounded-[6px] border border-transparent bg-transparent px-1 text-[12px] font-medium placeholder:text-[#64748b] hover:border-[#e2e8f0] focus:border-[#0b63e5] focus:bg-white focus:!outline-none';
  return (
    <>
    <form
      ref={form}
      className="flex flex-1 flex-col gap-6"
      noValidate
      onKeyDown={(e) => {
        // Enter moves on to the next line instead of saving half the list.
        if (e.key === 'Enter' && e.target instanceof HTMLInputElement && e.target.closest('tbody')) {
          e.preventDefault();
          addItem();
        }
      }}
      onSubmit={async (e) => {
        e.preventDefault();
        const used = rows.filter((r) => !blank(r));
        const bad = used.map((r) => problem(r, rows.indexOf(r))).find(Boolean);
        if (!used.length || bad) return pushToast(bad || 'Enter a vendor and an amount', 'error');
        // An employee's own name does not say what the money was for.
        const person = d.own ? undefined : used.map((r) => findFolder(state.folders, r.party, d.company)).find((x) => x && subChoices(state, x, 'out', can).length);
        if (person) return pushToast(`Choose a subfolder for ${person.name}, for example ${person.name} – ${subChoices(state, person, 'out', can)[0].label}`, 'error');
        const employee = d.own ? await ensure(d.employee || '', 'employee', d.company) : '';
        if (d.own && !employee) return d.employee?.trim() ? undefined : pushToast('Choose the employee who paid', 'error');
        const names: string[] = [];
        for (const r of used) {
          const party = await ensure(r.party, 'vendor', d.company);
          if (!party) return;
          names.push(party);
          edit(r.key, { party });
        }
        const ok = addExpenses(
          d.company,
          d.account,
          used.map((r, i) => ({ date: r.date, party: names[i], amount: num(r.amount), gstInclusive: num(r.gst) > 0, gstRate: num(r.gst), remarks: r.remarks, attachmentName: r.file?.name, attachmentId: r.file?.id })),
          employee ? { employee, approvedBy: d.approvedBy || '' } : undefined
        );
        if (!ok) return;
        clearDraft();
        onDone();
      }}
    >
      <Section>
        {tabs}
        <div className={`grid gap-3 sm:grid-cols-2 ${d.own ? 'lg:grid-cols-4' : 'lg:grid-cols-3'}`}>
          <Field label="Company">
            <select disabled={Boolean(paidBy?.name)} value={d.company} onChange={(e) => setD((o) => ({ ...o, company: e.target.value, account: accountFor(e.target.value), employee: '' }))}>
              <CompanyOptions />
            </select>
          </Field>
          {!paidBy && (
            <Field label="Who Paid?">
              <select value={d.own ? 'own' : 'us'} onChange={(e) => setD((o) => ({ ...o, own: e.target.value === 'own' }))}>
                <option value="us">Company account</option>
                <option value="own">Employee, from their own money</option>
              </select>
            </Field>
          )}
          {d.own ? (
            <>
              <Field label="Employee *">
                <PartyPicker kind="employee" companyId={d.company} required readOnly={Boolean(paidBy?.name)} placeholder="Select or add an employee" value={d.employee || ''} onChange={(employee) => setD((o) => ({ ...o, employee }))} />
              </Field>
              <Field label="Approved By">
                <input placeholder="Who allowed it" value={d.approvedBy || ''} onChange={(e) => setD((o) => ({ ...o, approvedBy: e.target.value }))} />
              </Field>
            </>
          ) : (
            <Field label="Paid From Account">
              <select required value={d.account} onChange={(e) => setD((o) => ({ ...o, account: e.target.value }))}>
                <AccountOptions company={d.company} />
              </select>
            </Field>
          )}
        </div>
      </Section>
      <div>
        <div className="mb-2 flex items-center justify-between">
          <h3 className="text-[14px] font-medium">Entries</h3>
          <button type="button" onClick={addItem} className={linkBtn}>
            + Add Item
          </button>
        </div>
        <div className="table-wrapper rounded-[8px] border border-[#e2e8f0]">
          <table className="w-full min-w-[960px] table-fixed border-collapse text-left text-[12px] font-medium tabular-nums">
            <thead className="bg-[#f1f5f9] text-[11px] text-[#475569]">
              <tr>
                {(
                  [
                    ['Transaction Date', 'w-[140px]'],
                    ['Vendor / Party (Expense)', ''],
                    ['Paid Amount', 'w-[130px] text-right'],
                    ['Inclusive GST', 'w-[110px] text-right'],
                    ['GST Amount', 'w-[110px] text-right'],
                    ['Narration / Notes', 'w-[200px] text-right'],
                    ['Attachments', 'w-[100px] text-right'],
                    ['Action', 'w-[88px] text-right'],
                  ] as const
                ).map(([h, c]) => (
                  <th key={h} scope="col" className={`h-[39px] whitespace-nowrap px-2 font-semibold ${c}`}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e2e8f0]">
              {rows.map((r, i) => {
                const n = i + 1;
                const gst = num(r.gst) > 0 && num(r.amount) > 0 ? formatINR(gstInside(num(r.amount), num(r.gst))) : '';
                const open = r.key === active;
                return (
                  <tr key={r.key} className="h-[39px] [&>td]:px-2">
                    {open ? (
                      <>
                        <td>
                          <input type="date" aria-label={`Row ${n} date`} value={r.date} onChange={(e) => edit(r.key, { date: e.target.value })} className={cell} />
                        </td>
                        <td>
                          <PartyPicker compact kind="vendor" companyId={d.company} data-party={r.key} placeholder="Select or add..." aria-label={`Row ${n} vendor`} value={r.party} onChange={(party) => edit(r.key, { party })} onSub={d.own ? undefined : (f, c) => (edit(r.key, { party: '' }), setPay({ folder: f, start: c }))} className={cell} />
                        </td>
                        <td>
                          <input type="number" min="0" step="0.01" placeholder="Enter..." aria-label={`Row ${n} amount`} value={r.amount} onChange={(e) => edit(r.key, { amount: e.target.value })} className={`${cell} no-spin text-right`} />
                        </td>
                        <td>
                          <input type="number" min="0" max="100" step="0.01" placeholder="Enter..." aria-label={`Row ${n} GST percent`} value={r.gst} onChange={(e) => edit(r.key, { gst: e.target.value })} className={`${cell} no-spin text-right`} />
                        </td>
                        <td className="text-right">{gst || <span className="text-[#64748b]">Auto-Cal</span>}</td>
                        <td>
                          <input placeholder="Remarks here..." aria-label={`Row ${n} note`} value={r.remarks} onChange={(e) => edit(r.key, { remarks: e.target.value })} className={`${cell} text-right`} />
                        </td>
                      </>
                    ) : (
                      <>
                        <td>{slashDate(r.date)}</td>
                        <td className="truncate">{r.party}</td>
                        <td className="text-right">{formatINR(num(r.amount))}</td>
                        <td className="text-right">{num(r.gst) ? `${num(r.gst)}%` : '—'}</td>
                        <td className="text-right">{gst || '—'}</td>
                        <td className="truncate text-right">{r.remarks || '—'}</td>
                      </>
                    )}
                    <td className="text-right">
                      <AttachmentClip value={r.file} onChange={(file) => edit(r.key, { file })} />
                    </td>
                    <td className="whitespace-nowrap text-right text-[#94a3b8]">
                      {!open && (
                        <button
                          type="button"
                          aria-label={`Edit row ${n}`}
                          className="p-1 hover:text-[#0b63e5]"
                          onClick={() => {
                            if (!settled()) return;
                            // An untouched line does not need to stay behind.
                            setD((o) => ({ ...o, rows: o.rows.filter((x) => x.key === r.key || !blank(x)), active: r.key }));
                            focusRow(r.key);
                          }}
                        >
                          <Icon name="edit" />
                        </button>
                      )}
                      <button type="button" aria-label={`Delete row ${n}`} className="p-1 hover:text-[#b91c1c]" onClick={() => remove(r.key)}>
                        <Icon name="delete" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
      {d.own ? (
        total > 0 && (
          <p role="status" className="rounded-[8px] border border-[#bfdbfe] bg-[#eff6ff] px-3 py-2.5 text-[13px] text-[#1e3a8a]">
            <b className="font-semibold">When you save:</b> Expense goes up by {formatINR(total)}. No bank account changes. We owe {d.employee?.trim() || 'the employee'} {formatINR(total)} for this.
          </p>
        )
      ) : (
        <BalancePreview moves={[{ accountId: d.account, change: -total }]} />
      )}
      <div className="mt-auto">
        <FormFoot
          onCancel={() => {
            clearDraft();
            onCancel();
          }}
        />
      </div>
    </form>
    <StaffDialog folder={pay?.folder} start={pay?.start} onClose={() => setPay(null)} onSaved={() => {
      // Lines still being typed stay; an empty form has nothing more to do.
      if (!rows.every(blank)) return;
      clearDraft();
      onDone();
    }} />
    </>
  );
};

export const IncomeForm: React.FC<FormProps> = ({ onDone, onCancel, tabs }) => {
  const { state, addIncome } = useFinance();
  const [pay, setPay] = useState<{ folder: FolderItem; start: SubChoice } | null>(null);
  const { ensure } = useParties();
  const company = useStartCompany();
  const account = useStartAccount();
  const accountFor = useAccountFor();
  const [f, setF, clearDraft] = useDraft('income', () => ({ company, account, date: todayISO(), client: '', invoice: '', currency: 'INR' as 'INR' | 'USD', amount: '', rate: String(state.organization.usdInrRate), tds: '', gst: '18', utr: '', remarks: '', file: null as Attachment | null }));
  const set = (p: Partial<typeof f>) => setF({ ...f, ...p });
  const usd = f.currency === 'USD';
  const inv = state.invoices.find((i) => i.id === f.invoice && i.status !== 'Paid');
  const due = inv ? round2(inv.totalAmount - inv.paidAmount) : 0;
  const cash = round2(num(f.amount) * (usd ? num(f.rate) : 1));
  const client = f.client.trim();
  const open = state.invoices.filter((i) => i.status !== 'Paid' && i.companyId === f.company && (!client || same(i.client, client)));
  return (
    <>
    <form
      className="flex flex-1 flex-col gap-6"
      onSubmit={async (e) => {
        e.preventDefault();
        const client = await ensure(f.client, 'client', inv?.companyId || f.company);
        if (!client) return;
        const ok = addIncome({ companyId: f.company, accountId: f.account, date: f.date, client, invoiceId: inv?.id, currency: f.currency, receivedAmount: num(f.amount), exchangeRate: num(f.rate), tdsWithheld: num(f.tds), gstRate: num(f.gst), utr: f.utr, remarks: f.remarks, attachmentName: f.file?.name, attachmentId: f.file?.id });
        if (!ok) return;
        clearDraft();
        onDone();
      }}
    >
      <Section>
        {tabs}
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Company">
            <select disabled={Boolean(inv)} value={f.company} onChange={(e) => set({ company: e.target.value, account: accountFor(e.target.value) })}>
              <CompanyOptions />
            </select>
          </Field>
          <Field label="Deposit To Account">
            <select required value={f.account} onChange={(e) => set({ account: e.target.value })}>
              <AccountOptions company={f.company} only={(a) => a.type !== 'Corporate Card'} />
            </select>
          </Field>
          <Field label="Transaction Date">
            <input type="date" required value={f.date} onChange={(e) => set({ date: e.target.value })} />
          </Field>
        </div>
      </Section>
      <Section
        title="Client, Invoice & TDS Withheld"
        right={
          <select aria-label="Currency" disabled={Boolean(inv)} value={f.currency} onChange={(e) => set({ currency: e.target.value as 'INR' | 'USD' })} className="h-[30px] rounded-[8px] border border-[#e2e8f0] pl-2 text-[12px] font-medium">
            <option value="INR">₹ INR</option>
            <option value="USD">$ USD</option>
          </select>
        }
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Client / Payer">
            <PartyPicker
              kind="client"
              companyId={f.company}
              required
              placeholder="Select or add a client"
              value={f.client}
              dir="in"
              onSub={(folder, c) => (set({ client: '' }), setPay({ folder, start: c }))}
              // An invoice of another client can not stay linked, nor the amounts it filled in.
              onChange={(client) => set({ client, ...(inv && !same(inv.client, client) ? { invoice: '', amount: '', tds: '', currency: 'INR' as const } : {}) })}
            />
          </Field>
          <Field label="Link to Open Invoice" hint={client ? (open.length ? `${open.length} open invoice${open.length > 1 ? 's' : ''} for ${client}` : `No open invoice for ${client}`) : undefined}>
            <select
              value={inv?.id || ''}
              onChange={(e) => {
                const i = state.invoices.find((x) => x.id === e.target.value);
                if (!i) return set({ invoice: '' });
                const tds = i.currency === 'INR' && !i.paidAmount ? i.tdsAmount : 0;
                set({ invoice: i.id, client: i.client, currency: i.currency, company: i.companyId, account: accountFor(i.companyId), tds: tds ? String(tds) : '', amount: String(round2(i.totalAmount - i.paidAmount - tds)) });
              }}
            >
              <option value="">Direct income (no invoice)</option>
              {open.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.invoiceNo} — {client ? `due ${formatDisplayDate(i.dueDate)}` : i.client} ({formatMoney(i.totalAmount - i.paidAmount, i.currency)} due)
                </option>
              ))}
            </select>
          </Field>
          {usd ? (
            <>
              <Field label="Net Received ($)">
                <input type="number" min="0.01" step="0.01" required placeholder="0.00" value={f.amount} onChange={(e) => set({ amount: e.target.value })} />
              </Field>
              <Field label="Exchange Rate ($ → ₹)">
                <input type="number" min="1" step="0.01" required value={f.rate} onChange={(e) => set({ rate: e.target.value })} />
              </Field>
              <Field label="Net Received in Bank (₹)">
                <input readOnly value={cash ? formatINR(cash) : ''} placeholder="Auto-Cal" className="!bg-[#f8fafc]" />
              </Field>
            </>
          ) : (
            <Field label="Net Received in Bank (₹)">
              <input type="number" min={inv && num(f.tds) > 0 ? 0 : 0.01} step="0.01" required placeholder="0.00" value={f.amount} onChange={(e) => set({ amount: e.target.value })} />
            </Field>
          )}
          <Field label="UTR / Reference No.">
            <input placeholder="Enter UTR" value={f.utr} onChange={(e) => set({ utr: e.target.value })} />
          </Field>
          {!usd && (
            <Field label="TDS Withheld by Client (₹)">
              <input type="number" min="0" step="0.01" placeholder="0.00" value={f.tds} onChange={(e) => set({ tds: e.target.value, ...(inv ? { amount: String(bankAfterTds(due, num(f.amount), num(f.tds), num(e.target.value))) } : {}) })} />
            </Field>
          )}
          {!usd && !inv && (
            <Field label={`Inclusive GST (%)${num(f.gst) && cash ? ` — ${formatINR(gstInside(cash + num(f.tds), num(f.gst)))}` : ''}`}>
              <input type="number" min="0" max="100" step="0.01" placeholder="0" value={f.gst} onChange={(e) => set({ gst: e.target.value })} />
            </Field>
          )}
          {inv && !usd && (
            <div className="empty:hidden sm:col-span-2">
              <OverInvoice due={due} bank={num(f.amount)} tds={num(f.tds)} onFix={(n) => set({ amount: String(n) })} />
            </div>
          )}
          <Field label="Remarks" className="sm:col-span-2">
            <textarea rows={3} placeholder="Remarks here..." value={f.remarks} onChange={(e) => set({ remarks: e.target.value })} />
          </Field>
          <div className="sm:col-span-2">
            <AttachmentField value={f.file} onChange={(file) => set({ file })} />
          </div>
        </div>
      </Section>
      <div className="mt-auto">
        <FormFoot
          onCancel={() => {
            clearDraft();
            onCancel();
          }}
        />
      </div>
    </form>
    <StaffDialog folder={pay?.folder} start={pay?.start} onClose={() => setPay(null)} onSaved={() => {
      if (f.amount) return;
      clearDraft();
      onDone();
    }} />
    </>
  );
};
