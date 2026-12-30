import React, { createContext, useCallback, useContext, useEffect, useId, useRef, useState, useSyncExternalStore } from 'react';
import { ChevronLeft, ChevronRight, MoreVertical, Upload, X } from 'lucide-react';
import { isOffered } from '../../lib/features';
import { Icon } from './Icon';
import { useFinance } from '../../context/FinanceContext';
import { useKept } from '../../context/trail';
import { ATTACHMENT_ACCEPT, attachmentUrl, saveFile, uploadAttachment } from '../../lib/platform';
import { fyLabel, fyMonths, fyStartMonth, fyYearOf } from '../../lib/ledger';
import { currentMonthISO, formatINR, formatMonthLabel, shiftMonth, toCSV, todayISO } from '../../utils/format';
import { Modal } from './Modal';

export const inputCls = 'h-[38px] w-full rounded-[8px] border border-[#e2e8f0] bg-white px-[9px] text-[14px] text-[#0f172a] placeholder:text-[#94a3b8]';
export const primaryBtn = 'inline-flex h-[34px] items-center justify-center gap-1.5 whitespace-nowrap rounded-[8px] bg-[#004cb6] px-3.5 text-[13px] font-medium text-white hover:bg-[#0b63e5] disabled:cursor-not-allowed disabled:opacity-50';
export const plainBtn = 'inline-flex h-[34px] items-center justify-center gap-1.5 whitespace-nowrap rounded-[8px] border border-[#e2e8f0] bg-white px-3.5 text-[13px] font-medium text-[#0f172a] hover:bg-[#f8fafc] disabled:cursor-not-allowed disabled:opacity-50';
export const dangerBtn = 'inline-flex h-[34px] items-center justify-center gap-1.5 whitespace-nowrap rounded-[8px] border border-[#fecaca] bg-white px-3.5 text-[13px] font-medium text-[#b91c1c] hover:bg-[#fef2f2]';
export const linkBtn = 'text-[12px] font-medium text-[#004cb6] hover:underline';

/** Label + control. Pass one input, select or textarea; it gets the id and the standard look. */
export const Field: React.FC<{ label: string; hint?: string; className?: string; children: React.ReactElement<{ id?: string; className?: string }> }> = ({ label, hint, className = '', children }) => {
  const id = useId();
  return (
    <div className={`min-w-0 space-y-1.5 ${className}`}>
      <label htmlFor={id} className="block text-[12px] font-medium text-[#0f172a]">
        {label}
      </label>
      {React.cloneElement(children, { id, className: `${inputCls} ${children.type === 'textarea' ? '!h-auto py-2' : ''} ${children.props.className || ''}` })}
      {hint && <p className="text-[11px] text-[#64748b]">{hint}</p>}
    </div>
  );
};

/** Shown when bank amount + TDS is more than the invoice still needs, with the amount that fits. */
export const OverInvoice: React.FC<{ due: number; bank: number; tds: number; onFix: (bank: number) => void }> = ({ due, bank, tds, onFix }) => {
  if (bank + tds <= due + 0.5) return null;
  const fits = Math.round((due - tds) * 100) / 100;
  return (
    <p role="alert" className="rounded-[8px] border border-[#fecaca] bg-[#fef2f2] px-3 py-2 text-[12px] text-[#b91c1c]">
      {fits < 0 ? (
        `TDS is more than the ${formatINR(due)} due.`
      ) : (
        <>
          {tds > 0 ? `${formatINR(bank)} + ${formatINR(tds)} TDS` : formatINR(bank)} is more than the {formatINR(due)} due.{' '}
          <button type="button" className="font-semibold underline" onClick={() => onFix(fits)}>
            Use {formatINR(fits)}
          </button>
        </>
      )}
    </p>
  );
};

export const EmptyState: React.FC<{ title: string; text?: string; action?: { label: string; onClick: () => void } }> = ({ title, text, action }) => (
  <div className="flex flex-col items-center gap-2 px-6 py-12 text-center">
    <p className="text-[15px] font-semibold text-[#0f172a]">{title}</p>
    {text && <p className="max-w-[420px] text-[13px] text-[#64748b]">{text}</p>}
    {action && (
      <button type="button" onClick={action.onClick} className={`${primaryBtn} mt-2`}>
        {action.label}
      </button>
    )}
  </div>
);

/* ---------- In-page confirmation ---------- */
interface ConfirmRequest {
  title: string;
  text: React.ReactNode;
  confirmLabel: string;
  danger?: boolean;
}
const ConfirmContext = createContext<(r: ConfirmRequest) => Promise<boolean>>(async () => false);
export const useConfirm = () => useContext(ConfirmContext);

export const ConfirmProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [req, setReq] = useState<ConfirmRequest | null>(null);
  const answer = useRef<(v: boolean) => void>(() => {});
  const ask = useCallback(
    (r: ConfirmRequest) =>
      new Promise<boolean>((resolve) => {
        answer.current = resolve;
        setReq(r);
      }),
    []
  );
  const finish = useCallback((v: boolean) => {
    answer.current(v);
    setReq(null);
  }, []);
  const cancel = useCallback(() => finish(false), [finish]);
  return (
    <ConfirmContext.Provider value={ask}>
      {children}
      <Modal open={Boolean(req)} onClose={cancel} title={req?.title || ''} maxWidthClass="max-w-[440px]">
        <div className="space-y-5">
          <div className="text-[14px] leading-[21px] text-[#475569]">{req?.text}</div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={cancel} className={plainBtn}>
              Cancel
            </button>
            <button type="button" onClick={() => finish(true)} className={req?.danger ? `${primaryBtn} !bg-[#dc2626] hover:!bg-[#b91c1c]` : primaryBtn}>
              {req?.confirmLabel}
            </button>
          </div>
        </div>
      </Modal>
    </ConfirmContext.Provider>
  );
};

/* ---------- Toasts: shown above open dialogs too ---------- */
const TOAST_TONE = {
  error: 'border-[#fecaca] bg-[#fef2f2] text-[#991b1b]',
  warning: 'border-[#fde68a] bg-[#fffbeb] text-[#92400e]',
  info: 'border-[#bfdbfe] bg-[#eff6ff] text-[#1e40af]',
  success: 'border-[#bbf7d0] bg-[#f0fdf4] text-[#166534]',
};
export const Toasts: React.FC = () => {
  const { toasts, dismissToast } = useFinance();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || !('showPopover' in el)) return;
    // Hide and show again so it joins the top layer last, over any dialog opened since.
    if (el.matches(':popover-open')) el.hidePopover();
    if (toasts.length) el.showPopover();
  }, [toasts]);
  return (
    <div
      ref={ref}
      popover="manual"
      aria-live="polite"
      className="fixed inset-auto left-1/2 top-4 m-0 -translate-x-1/2 max-w-[calc(100vw-2rem)] flex-col gap-2 overflow-visible border-0 bg-transparent p-0 [&:popover-open]:flex"
    >
      {toasts.slice(-1).map((t) => (
        <div key={t.id} className={`flex max-w-[420px] items-start justify-between gap-3 rounded-[10px] border px-4 py-2.5 text-[13px] font-medium shadow-lg ${TOAST_TONE[t.tone]}`}>
          <span>{t.text}</span>
          <button type="button" onClick={() => dismissToast(t.id)} aria-label="Dismiss message" className="mt-0.5 opacity-70 hover:opacity-100">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
};

/* ---------- Attachments ---------- */
export interface Attachment {
  name: string;
  id?: string;
}
export function useAttach(onChange: (a: Attachment | null) => void) {
  const { pushToast } = useFinance();
  const [busy, setBusy] = useState(false);
  const pick = async (file?: File) => {
    if (!file) return;
    setBusy(true);
    const r = await uploadAttachment(file);
    setBusy(false);
    if ('error' in r) pushToast(r.error, 'error');
    else onChange({ name: file.name, id: r.id });
  };
  return { busy, pick };
}
const FileInput: React.FC<{ busy: boolean; pick: (f?: File) => void; label: string }> = ({ busy, pick, label }) => (
  <input
    type="file"
    aria-label={label}
    accept={ATTACHMENT_ACCEPT}
    disabled={busy}
    className="visually-hidden"
    onChange={(e) => {
      pick(e.target.files?.[0]);
      e.target.value = '';
    }}
  />
);
/** The drag & drop box under every form. */
export const AttachmentField: React.FC<{ value: Attachment | null; onChange: (a: Attachment | null) => void }> = ({ value, onChange }) => {
  const { busy, pick } = useAttach(onChange);
  return (
    <div
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        void pick(e.dataTransfer.files[0]);
      }}
      className="flex min-h-[116px] flex-col items-center justify-center gap-2 rounded-[8px] border border-dashed border-[#cbd5e1] bg-[#f8fafc] px-4 py-4 text-center"
    >
      {value ? (
        <span className="flex max-w-full items-center gap-2 text-[13px] font-medium">
          <Icon name="attachment" className="text-[#64748b]" />
          <span className="truncate">{value.name}</span>
          <button type="button" onClick={() => onChange(null)} aria-label="Remove attachment" className="text-[#64748b] hover:text-[#b91c1c]">
            <X className="h-4 w-4" />
          </button>
        </span>
      ) : (
        <>
          <Upload className="h-5 w-5 text-[#64748b]" />
          <p className="text-[13px] font-medium">{busy ? 'Uploading…' : 'Drag & drop your invoice or receipt here'}</p>
          <p className="text-[11px] text-[#64748b]">PDF, PNG, JPG or CSV</p>
        </>
      )}
      <label className={`${plainBtn} !h-[30px] cursor-pointer !text-[12px]`}>
        {value ? 'Replace File' : 'Browse File'}
        <FileInput busy={busy} pick={(f) => void pick(f)} label="Attach a file" />
      </label>
    </div>
  );
};
/** Paper-clip only, for table rows. */
export const AttachmentClip: React.FC<{ value: Attachment | null; onChange: (a: Attachment | null) => void }> = ({ value, onChange }) => {
  const { busy, pick } = useAttach(onChange);
  return (
    <span className="inline-flex items-center gap-1">
      <label title={value ? value.name : 'Attach a bill'} className={`inline-flex cursor-pointer rounded p-1 focus-within:outline-2 focus-within:outline-[#0b63e5] ${busy ? 'animate-pulse' : ''} ${value ? 'text-[#0b63e5]' : 'text-[#94a3b8] hover:text-[#0b63e5]'}`}>
        <Icon name="attachment" />
        <FileInput busy={busy} pick={(f) => void pick(f)} label="Attach a bill" />
      </label>
      {value && (
        <button type="button" onClick={() => onChange(null)} aria-label={`Remove ${value.name}`} className="text-[#94a3b8] hover:text-[#b91c1c]">
          <X className="h-3 w-3" />
        </button>
      )}
    </span>
  );
};

export const AttachmentView: React.FC<{ name?: string; id?: string }> = ({ name, id }) => {
  if (!name) return <p className="text-[12px] text-[#64748b]">No proof attached.</p>;
  const url = id ? attachmentUrl(id) : '';
  const inline = url.startsWith('data:');
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-3 rounded-[8px] border border-[#e2e8f0] px-3 py-2.5 text-[13px]">
        <span className="flex min-w-0 items-center gap-2 font-medium">
          <Icon name="attachment" className="text-[#64748b]" />
          <span className="truncate">{name}</span>
        </span>
        {url && (
          <a href={url} {...(inline ? { download: name } : { target: '_blank', rel: 'noreferrer' })} className={linkBtn}>
            {inline ? 'Download' : 'View'}
          </a>
        )}
      </div>
      {url && /\.(png|jpe?g|webp|gif)$/i.test(name) && <img src={url} alt={name} className="max-h-[320px] rounded-[8px] border border-[#e2e8f0]" />}
    </div>
  );
};

/* ---------- CSV export ---------- */
export function useExport() {
  const { pushToast } = useFinance();
  return async (name: string, headers: string[], rows: (string | number)[][]) => {
    if (!rows.length) {
      pushToast('Nothing to export for this selection', 'info');
      return;
    }
    const r = await saveFile(`${name}-${todayISO()}.csv`, toCSV(headers, rows));
    if (r === 'saved') pushToast(`${rows.length} rows exported`);
    else if (r === 'unavailable') pushToast('Saving files is not available in this view', 'error');
  };
}

/* ---------- Period picker ---------- */
export function usePeriods() {
  const { state } = useFinance();
  const start = fyStartMonth(state.organization.financialYearCycle);
  const thisFy = fyYearOf(todayISO(), start);
  const dates = [...state.transactions.map((t) => t.date), ...state.invoices.map((i) => i.date)];
  const oldest = dates.reduce((m, d) => (d < m ? d : m), `${thisFy}-${String(start).padStart(2, '0')}-01`);
  const newest = dates.reduce((m, d) => (d > m ? d : m), todayISO());
  const years: number[] = [];
  for (let y = fyYearOf(newest, start); y >= fyYearOf(oldest, start); y -= 1) years.push(y);
  const months: string[] = [];
  const last = newest.slice(0, 7) > currentMonthISO() ? newest.slice(0, 7) : currentMonthISO();
  for (const y of years) months.push(...fyMonths(y, start).filter((m) => m <= last && m >= oldest.slice(0, 7)).reverse());
  return {
    start,
    thisFy,
    years,
    months,
    label: (p: string) => (p === 'all' ? 'All time' : p.startsWith('fy:') ? fyLabel(Number(p.slice(3)), start) : formatMonthLabel(p)),
    fyLabel: (y: number) => fyLabel(y, start),
    fyMonths: (y: number) => fyMonths(y, start),
  };
}

export const accountTail = (a: { accountNumber?: string; last4?: string }) => a.last4 || a.accountNumber?.slice(-4) || '';
/** `company` limits the list to that company's accounts. `keep` is the account an entry already has: it stays in the list even when it would no longer be offered. */
export const AccountOptions: React.FC<{ only?: (t: { id: string; type: string; companyId: string }) => boolean; keep?: string; company?: string }> = ({ only = () => true, keep, company = 'all' }) => {
  const { state } = useFinance();
  const own = (a: { id: string; companyId: string }) => company === 'all' || !a.companyId || a.companyId === company || a.id === keep;
  const list = state.accounts.filter((a) => !a.archived && (isOffered(a) || a.id === keep) && own(a) && only(a));
  return (
    <>
      <option value="">{list.length ? 'Choose an account' : 'This company has no account yet'}</option>
      {list.map((a) => (
        <option key={a.id} value={a.id}>
          {a.displayName}
          {accountTail(a) && ` (•••• ${accountTail(a)})`}
        </option>
      ))}
    </>
  );
};

/** Closes an open record when the sidebar switches to a company it does not belong to. */
export function useCompanySwitch(companyIds: Array<string | undefined> | undefined, close: () => void) {
  const { state, here } = useFinance();
  const co = state.selectedCompanyId;
  const seen = useRef(here);
  const last = useRef(here.company);
  useEffect(() => {
    // Coming back to something opened under another company counts as a switch too.
    if (seen.current !== here) last.current = here.company;
    seen.current = here;
    if (last.current === co) return;
    last.current = co;
    if (co !== 'all' && companyIds && !companyIds.includes(co)) close();
  });
}

/* ---------- Page furniture ---------- */
export const card = 'rounded-[12px] border border-[#e2e8f0] bg-white';
export const SearchBox: React.FC<{ value: string; onChange: (v: string) => void; label: string; placeholder?: string }> = ({ value, onChange, label, placeholder }) => (
  <div className="flex h-[32px] w-full items-center gap-2 rounded-[8px] border border-[#e2e8f0] bg-white px-3 focus-within:outline-2 focus-within:outline-[#0b63e5] sm:w-[256px]">
    <Icon name="search" className="shrink-0 text-[#0f172a]" />
    <input type="search" aria-label={label} placeholder={placeholder || 'Search for anything'} value={value} onChange={(e) => onChange(e.target.value)} className="w-full min-w-0 bg-transparent text-[14px] !outline-none placeholder:text-[#64748b]" />
  </div>
);
export const FilterSelect: React.FC<{ value: string; onChange: (v: string) => void; label: string; options: Array<[string, string]>; className?: string }> = ({ value, onChange, label, options, className = '' }) => (
  <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} className={`h-[32px] max-w-[190px] rounded-[8px] border border-[#e2e8f0] bg-white pl-2 text-[12px] font-medium ${className}`}>
    {options.map(([v, l]) => (
      <option key={v} value={v}>
        {l}
      </option>
    ))}
  </select>
);
/** ‹ Dec 2026 ▣ › : arrows step a month, the middle opens the full period list. */
export const MonthPager: React.FC<{ value: string; onChange: (v: string) => void }> = ({ value, onChange }) => {
  const p = usePeriods();
  const isMonth = /^\d{4}-\d{2}$/.test(value);
  const step = (n: number) => onChange(isMonth ? shiftMonth(value, n) : currentMonthISO());
  const months = isMonth && !p.months.includes(value) ? [value, ...p.months] : p.months;
  return (
    <div className="inline-flex h-[32px] shrink-0 items-center rounded-[8px] border border-[#e2e8f0] bg-white px-1.5">
      <button type="button" aria-label="Previous month" onClick={() => step(-1)} className="rounded p-1 text-[#475569] hover:bg-[#f1f5f9]">
        <ChevronLeft className="h-3.5 w-3.5" />
      </button>
      <span className="relative flex items-center gap-2 rounded px-1 text-[12px] font-medium focus-within:outline-2 focus-within:outline-[#0b63e5]">
        {p.label(value)}
        <Icon name="calendar" />
        <select aria-label="Period" value={value} onChange={(e) => onChange(e.target.value)} className="absolute inset-0 w-full cursor-pointer !bg-none opacity-0">
          <option value="all">All time</option>
          {p.years.map((y) => (
            <option key={y} value={`fy:${y}`}>
              {p.fyLabel(y)}
            </option>
          ))}
          {months.map((m) => (
            <option key={m} value={m}>
              {formatMonthLabel(m)}
            </option>
          ))}
        </select>
      </span>
      <button type="button" aria-label="Next month" onClick={() => step(1)} className="rounded p-1 text-[#475569] hover:bg-[#f1f5f9]">
        <ChevronRight className="h-3.5 w-3.5" />
      </button>
    </div>
  );
};
export const Tile: React.FC<{ label: string; value: string; note?: string; color?: string }> = ({ label, value, note, color = 'text-[#0f172a]' }) => (
  <div className={`${card} min-w-0 px-4 py-4`}>
    <div className="flex items-center justify-between gap-2 text-[12px] font-medium text-[#475569]">
      <span className="truncate">{label}</span>
      {note && <span className="shrink-0 text-[11px] font-normal text-[#64748b]">{note}</span>}
    </div>
    <p className={`mt-1 whitespace-nowrap text-[20px] font-semibold leading-[28px] tabular-nums ${color}`}>{value}</p>
  </div>
);
export const Back: React.FC<{ onClick: () => void }> = ({ onClick }) => (
  <button type="button" onClick={onClick} className="inline-flex items-center gap-2 rounded text-[16px] text-[#475569] hover:text-[#0f172a]">
    <Icon name="back" /> Back
  </button>
);
/** Boxed arrow + title, on detail and create pages. */
export const PageHead: React.FC<{ title: string; onBack: () => void; sub?: React.ReactNode; chips?: React.ReactNode; children?: React.ReactNode }> = ({ title, onBack, sub, chips, children }) => (
  <div className="flex flex-wrap items-center justify-between gap-3">
    <div className="flex min-w-0 items-center gap-3">
      <button type="button" onClick={onBack} aria-label="Back" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] border border-[#e2e8f0] hover:bg-[#f8fafc]">
        <Icon name="back" />
      </button>
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-[20px] font-semibold leading-[28px]">{title}</h2>
          {chips}
        </div>
        {sub && <p className="text-[12px] text-[#475569]">{sub}</p>}
      </div>
    </div>
    <div className="flex flex-wrap items-center gap-2">{children}</div>
  </div>
);
/** Titled white section of a form or detail page. */
export const Section: React.FC<{ title?: string; right?: React.ReactNode; children: React.ReactNode; className?: string }> = ({ title, right, children, className = '' }) => (
  <section className={`${card} p-4 sm:p-6 ${className}`}>
    {(title || right) && (
      <div className="mb-4 flex items-center justify-between gap-3">
        <h3 className="text-[14px] font-semibold">{title}</h3>
        {right}
      </div>
    )}
    {children}
  </section>
);
export const Facts: React.FC<{ items: Array<[string, React.ReactNode]>; cols?: string }> = ({ items, cols = 'sm:grid-cols-2 lg:grid-cols-4' }) => (
  <dl className={`grid gap-x-6 gap-y-4 ${cols}`}>
    {items.map(([k, v]) => (
      <div key={k} className="min-w-0">
        <dt className="text-[12px] text-[#64748b]">{k}</dt>
        <dd className="mt-1 break-words text-[13px] font-medium">{v || '—'}</dd>
      </div>
    ))}
  </dl>
);
/** heads: a trailing ">" right-aligns the column. */
export const Table: React.FC<{ heads: React.ReactNode[]; children: React.ReactNode; className?: string; empty?: React.ReactNode }> = ({ heads, children, className = '', empty }) => (
  <div className={`table-wrapper ${className}`}>
    {empty || (
      <table className="w-full border-collapse text-left text-[12px] tabular-nums">
        <thead className="bg-[#f1f5f9] text-[12px] text-[#475569]">
          <tr>
            {heads.map((h, i) => (
              <th key={i} scope="col" className={`h-[40px] whitespace-nowrap px-4 font-medium ${typeof h === 'string' && h.endsWith('>') ? 'text-right' : ''}`}>
                {typeof h === 'string' ? h.replace(/>$/, '') : h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-[#e2e8f0]">{children}</tbody>
      </table>
    )}
  </div>
);
/** Two-line cell: name on top, detail below. */
export const Two: React.FC<{ a: React.ReactNode; b?: React.ReactNode; mono?: boolean }> = ({ a, b, mono }) => (
  <>
    <p className="font-medium">{a}</p>
    {b && <p className={`mt-1 text-[#475569] ${mono ? 'font-mono' : ''}`}>{b}</p>}
  </>
);
/* Rows per page is one choice for every list, remembered in this browser. */
const ROWS_KEY = 'balanceos_rows_per_page';
const ROW_CHOICES = [10, 20, 50, 100];
const rowWatchers = new Set<() => void>();
let rowsPerPage = 20;
try {
  const saved = Number(localStorage.getItem(ROWS_KEY));
  if (ROW_CHOICES.includes(saved)) rowsPerPage = saved;
} catch {
  /* storage is blocked: the standard size is used */
}
const setRowsPerPage = (n: number) => {
  rowsPerPage = n;
  try {
    localStorage.setItem(ROWS_KEY, String(n));
  } catch {
    /* kept until the page is reloaded */
  }
  rowWatchers.forEach((f) => f());
};
const watchRows = (f: () => void) => {
  rowWatchers.add(f);
  return () => void rowWatchers.delete(f);
};
/** `name` tells the lists of one page apart. A new `resetKey` (another filter or record) starts at the first page. */
export function usePaged<T>(rows: T[], name: string, resetKey: string) {
  const size = useSyncExternalStore(watchRows, () => rowsPerPage);
  // The first row on screen is kept, not the page number, so a new size stays at the same place.
  const [held, setHeld] = useKept(`${useFinance().here.page}.paged-${name}`, { key: resetKey, first: 0 });
  const pages = Math.max(1, Math.ceil(rows.length / size));
  const at = Math.min(Math.floor((held.key === resetKey ? held.first : 0) / size) + 1, pages);
  return { shown: rows.slice((at - 1) * size, at * size), at, pages, setPage: (n: number) => setHeld({ key: resetKey, first: (n - 1) * size }), size, total: rows.length };
}
/** 1 … 4 5 6 … 12: the first, the last and the pages around this one. Null is a gap. */
export const pageNumbers = (at: number, pages: number): Array<number | null> => {
  const from = Math.max(2, Math.min(at - 1, pages - 4));
  const to = Math.min(pages - 1, Math.max(at + 1, 5));
  const mid = Array.from({ length: Math.max(0, to - from + 1) }, (_, i) => from + i);
  // A gap of a single page shows that page.
  const before = from === 3 ? [2] : from > 3 ? [null] : [];
  const after = to === pages - 2 ? [pages - 1] : to < pages - 2 ? [null] : [];
  return [1, ...before, ...mid, ...after, ...(pages > 1 ? [pages] : [])];
};
export const Pager: React.FC<{ p: { at: number; pages: number; setPage: (n: number) => void; size: number; total: number }; noun: string }> = ({ p, noun }) => {
  const nav = useRef<HTMLElement>(null);
  if (!p.total) return null;
  const go = (n: number) => {
    p.setPage(n);
    const list = nav.current?.parentElement;
    if (list && list.getBoundingClientRect().top < 0) list.scrollIntoView();
  };
  const step = 'flex h-8 items-center gap-1.5 rounded-[8px] border border-[#e2e8f0] bg-white px-3 hover:bg-[#f8fafc] disabled:text-[#94a3b8] disabled:hover:bg-white';
  return (
    <nav ref={nav} aria-label="Pages" className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-t border-[#e2e8f0] px-4 py-2.5 text-[12px]">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-[#475569]">
        {p.total > ROW_CHOICES[0] && (
          <label className="flex items-center gap-2">
            Rows per page
            <select value={p.size} onChange={(e) => setRowsPerPage(Number(e.target.value))} className="h-8 rounded-[8px] border border-[#e2e8f0] bg-white pl-2 text-[12px] font-medium text-[#0f172a]">
              {ROW_CHOICES.map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          </label>
        )}
        <span>
          Showing {(p.at - 1) * p.size + 1}–{Math.min(p.at * p.size, p.total)} of {p.total} {noun}
        </span>
      </div>
      {p.pages > 1 && (
        <div className="flex flex-wrap items-center gap-1.5 font-medium">
          <button type="button" disabled={p.at === 1} onClick={() => go(p.at - 1)} className={step}>
            <ChevronLeft className="h-3.5 w-3.5" /> Back
          </button>
          {pageNumbers(p.at, p.pages).map((n, i) =>
            n === null ? (
              <span key={`gap-${i}`} className="w-6 text-center text-[#475569]">
                …
              </span>
            ) : (
              <button key={n} type="button" aria-label={`Page ${n}`} aria-current={n === p.at ? 'page' : undefined} onClick={() => go(n)} className={`h-8 min-w-8 rounded-[8px] border px-2 ${n === p.at ? 'border-[#004cb6] bg-[#004cb6] text-white' : 'border-[#e2e8f0] bg-white hover:bg-[#f8fafc]'}`}>
                {n}
              </button>
            )
          )}
          <button type="button" disabled={p.at === p.pages} onClick={() => go(p.at + 1)} className={step}>
            Next <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </nav>
  );
};
/** A table that shows its rows a page at a time. */
export const PagedTable: React.FC<React.ComponentProps<typeof Table> & { name: string; noun: string; resetKey: string }> = ({ name, noun, resetKey, className = '', children, ...table }) => {
  const paged = usePaged(React.Children.toArray(children), name, resetKey);
  return (
    <div className={`${className} scroll-mt-[88px] overflow-hidden`}>
      <Table {...table}>{paged.shown}</Table>
      <Pager p={paged} noun={noun} />
    </div>
  );
};
/** ⋮ menu. Opens in the top layer so a scrolling table never clips it. */
export const RowMenu: React.FC<{ label: string; items: Array<{ label: string; onClick: () => void; danger?: boolean } | false | undefined> }> = ({ label, items }) => {
  const id = useId();
  const pop = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const place = () => {
    const el = pop.current;
    const r = btn.current?.getBoundingClientRect();
    if (!el || !r) return;
    el.style.left = `${Math.max(8, r.right - 176)}px`;
    el.style.top = `${Math.min(r.bottom + 4, window.innerHeight - items.length * 36 - 16)}px`;
  };
  return (
    <>
      <button ref={btn} type="button" aria-label={label} popoverTarget={id} onClick={(e) => (e.stopPropagation(), place())} className="inline-flex h-7 w-7 items-center justify-center rounded-[6px] hover:bg-[#f1f5f9]">
        <MoreVertical className="h-4 w-4" />
      </button>
      <div ref={pop} id={id} popover="auto" onClick={(e) => e.stopPropagation()} className="fixed inset-auto m-0 w-[176px] rounded-[8px] border border-[#e2e8f0] bg-white p-1 text-left shadow-lg">
        {items.map(
          (x) =>
            x && (
              <button
                key={x.label}
                type="button"
                onClick={() => {
                  pop.current?.hidePopover();
                  x.onClick();
                }}
                className={`block w-full rounded-[6px] px-3 py-2 text-left text-[13px] hover:bg-[#f1f5f9] ${x.danger ? 'text-[#b91c1c]' : ''}`}
              >
                {x.label}
              </button>
            )
        )}
      </div>
    </>
  );
};
export const Toggle: React.FC<{ on: boolean; onChange: () => void; label: string; disabled?: boolean }> = ({ on, onChange, label, disabled }) => (
  <button type="button" role="switch" aria-checked={on} aria-label={label} disabled={disabled} onClick={onChange} className={`relative h-5 w-9 shrink-0 rounded-full transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${on ? 'bg-[#0b63e5]' : 'bg-[#cbd5e1]'}`}>
    <span className={`absolute left-0.5 top-0.5 h-4 w-4 rounded-full bg-white transition-transform ${on ? 'translate-x-4' : ''}`} />
  </button>
);
/** Grey track, white active tab. */
export const Segmented: React.FC<{ options: Array<{ id: string; label: string; icon?: React.ReactNode }>; value: string; onChange: (v: string) => void; label: string }> = ({ options, value, onChange, label }) => (
  <div role="group" aria-label={label} className="flex gap-1 overflow-x-auto rounded-[8px] border border-[#e2e8f0] bg-[#f1f5f9] p-1">
    {options.map((o) => (
      <button key={o.id} type="button" aria-pressed={value === o.id} onClick={() => onChange(o.id)} className={`flex h-[36px] flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-[6px] border px-3 text-[14px] font-medium ${value === o.id ? 'border-[#e2e8f0] bg-white text-[#0f172a]' : 'border-transparent text-[#475569] hover:text-[#0f172a]'}`}>
        {o.icon}
        {o.label}
      </button>
    ))}
  </div>
);
export const UnderTabs: React.FC<{ options: Array<{ id: string; label: React.ReactNode }>; value: string; onChange: (v: string) => void; label: string; small?: boolean }> = ({ options, value, onChange, label, small }) => (
  <div role="group" aria-label={label} className="flex gap-4 overflow-x-auto">
    {options.map((o) => (
      <button key={o.id} type="button" aria-pressed={value === o.id} onClick={() => onChange(o.id)} className={`flex items-center gap-1 whitespace-nowrap border-b-2 pb-1.5 font-medium ${small ? 'text-[13px]' : 'text-[14px]'} ${value === o.id ? 'border-[#004cb6] text-[#004cb6]' : 'border-transparent text-[#475569] hover:text-[#0f172a]'}`}>
        {o.label}
      </button>
    ))}
  </div>
);
/** Colour for how much of a limit is used: green below half, amber from 50%, red from 80%. */
export const usageTone = (pct: number) =>
  pct >= 80
    ? { bar: '#dc2626', text: 'text-[#b91c1c]', box: 'border-[#fecaca] bg-[#fef2f2]', hover: 'hover:bg-[#fee2e2]' }
    : pct >= 50
      ? { bar: '#d97706', text: 'text-[#b45309]', box: 'border-[#fde68a] bg-[#fffbeb]', hover: 'hover:bg-[#fef3c7]' }
      : { bar: '#16a34a', text: 'text-[#15803d]', box: 'border-[#bbf7d0] bg-[#f0fdf4]', hover: 'hover:bg-[#dcfce7]' };
export const Bar: React.FC<{ pct: number; color?: string; track?: string }> = ({ pct, color = '#0b63e5', track = '#f1f5f9' }) => (
  <div className="h-[8px] overflow-hidden rounded-full" style={{ background: track }}>
    <div className="h-full rounded-full" style={{ width: `${Math.min(100, Math.max(0, pct))}%`, background: color }} />
  </div>
);
/** Cancel + Save, bottom right, as on every form in the design. */
export const FormFoot: React.FC<{ onCancel: () => void; save?: string }> = ({ onCancel, save = 'Save' }) => (
  <div className="flex justify-end gap-2.5 pt-2">
    <button type="button" onClick={onCancel} className="h-[35px] flex-1 rounded-[8px] border border-[#e2e8f0] bg-white px-4 text-[14px] font-medium hover:bg-[#f8fafc] sm:max-w-[222px]">
      Cancel
    </button>
    <button type="submit" className="h-[33px] flex-1 self-center whitespace-nowrap rounded-[8px] bg-[#0b63e5] px-4 text-[14px] font-medium text-white hover:bg-[#004cb6] sm:max-w-[220px] sm:min-w-[175px]">
      {save}
    </button>
  </div>
);
/** Key figures in one bordered box, side by side. */
export const Strip: React.FC<{ items: Array<{ label: string; value: string; note?: string; color?: string }> }> = ({ items }) => (
  <div className={`${card} flex flex-wrap`}>
    {items.map((x) => (
      <div key={x.label + (x.note || '')} className="min-w-[180px] flex-1 px-4 py-5">
        <div className="flex items-center justify-between gap-2 text-[12px] font-medium text-[#475569]">
          <span>{x.label}</span>
          {x.note && <span className="shrink-0 text-[#64748b]">{x.note}</span>}
        </div>
        <p className={`mt-1 whitespace-nowrap text-[20px] font-semibold leading-[28px] tabular-nums ${x.color || ''}`}>{x.value}</p>
      </div>
    ))}
  </div>
);
/** Search on the left, filters and buttons on the right. */
export const Toolbar: React.FC<{ search: string; onSearch: (v: string) => void; label: string; children: React.ReactNode }> = ({ search, onSearch, label, children }) => (
  <div className="flex flex-wrap items-center justify-between gap-3">
    <SearchBox label={label} value={search} onChange={onSearch} />
    <div className="flex flex-wrap items-center gap-2">{children}</div>
  </div>
);
/** Small outlined button inside a table row. */
export const rowBtn = 'inline-flex h-[26px] items-center whitespace-nowrap rounded-[6px] border border-[#004cb633] bg-[#e0e7ff66] px-2.5 text-[12px] font-medium text-[#004cb6] hover:bg-[#e0e7ff]';
export const rowCls = 'cursor-pointer hover:bg-[#f8fafc] [&>td]:px-4 [&>td]:py-3';
