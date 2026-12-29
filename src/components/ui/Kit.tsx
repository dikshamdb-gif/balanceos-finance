import React, { createContext, useCallback, useContext, useEffect, useId, useRef, useState } from 'react';
import { ArrowLeft, Paperclip, Search, X } from 'lucide-react';
import { useFinance } from '../../context/FinanceContext';
import { ATTACHMENT_ACCEPT, attachmentUrl, saveFile, uploadAttachment } from '../../lib/platform';
import { fyLabel, fyMonths, fyStartMonth, fyYearOf } from '../../lib/ledger';
import { currentMonthISO, formatINR, formatMonthLabel, toCSV, todayISO } from '../../utils/format';
import { Modal } from './Modal';

export const inputCls = 'w-full rounded-[8px] border border-[#e2e8f0] bg-white px-3 py-2 text-[13px] text-[#0f172a]';
export const primaryBtn = 'inline-flex items-center justify-center gap-1.5 rounded-[8px] bg-[#004cb6] px-4 py-2 text-[13px] font-medium text-white hover:bg-[#0b63e5] disabled:cursor-not-allowed disabled:opacity-50';
export const plainBtn = 'inline-flex items-center justify-center gap-1.5 rounded-[8px] border border-[#e2e8f0] bg-white px-4 py-2 text-[13px] font-medium text-[#334155] hover:bg-[#f8fafc] disabled:cursor-not-allowed disabled:opacity-50';
export const dangerBtn = 'inline-flex items-center justify-center gap-1.5 rounded-[8px] border border-[#fecaca] bg-[#fef2f2] px-4 py-2 text-[13px] font-medium text-[#dc2626] hover:bg-[#fee2e2]';

/** Label + control. Pass one input, select or textarea; it gets the id and the standard look. */
export const Field: React.FC<{ label: string; hint?: string; className?: string; children: React.ReactElement<{ id?: string; className?: string }> }> = ({ label, hint, className = '', children }) => {
  const id = useId();
  return (
    <div className={`space-y-1 ${className}`}>
      <label htmlFor={id} className="block text-[12px] font-medium text-[#0f172a]">
        {label}
      </label>
      {React.cloneElement(children, { id, className: `${inputCls} ${children.props.className || ''}` })}
      {hint && <p className="text-[11px] text-[#64748b]">{hint}</p>}
    </div>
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
      className="fixed inset-auto bottom-4 right-4 m-0 max-w-[calc(100vw-2rem)] flex-col gap-2 overflow-visible border-0 bg-transparent p-0 [&:popover-open]:flex"
    >
      {toasts.map((t) => (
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
export const AttachmentField: React.FC<{ value: Attachment | null; onChange: (a: Attachment | null) => void; compact?: boolean; label?: string }> = ({ value, onChange, compact, label = 'Attach bill or receipt' }) => {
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
  return (
    <span className="inline-flex max-w-full items-center gap-1.5">
      <label
        className={`inline-flex min-w-0 cursor-pointer items-center gap-1.5 rounded-[8px] border border-dashed border-[#cbd5e1] bg-[#f8fafc] font-medium text-[#475569] focus-within:border-[#004cb6] hover:border-[#004cb6] hover:text-[#004cb6] ${compact ? 'px-2 py-1 text-[11px]' : 'px-3 py-2 text-[13px]'}`}
      >
        <Paperclip className="h-3.5 w-3.5 shrink-0" />
        <span className={`truncate ${compact ? 'max-w-[90px]' : 'max-w-[220px]'}`}>{busy ? 'Uploading…' : value?.name || (compact ? 'Attach' : label)}</span>
        <input
          type="file"
          accept={ATTACHMENT_ACCEPT}
          disabled={busy}
          className="visually-hidden"
          onChange={(e) => {
            void pick(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
      </label>
      {value && !busy && (
        <button type="button" onClick={() => onChange(null)} aria-label="Remove attachment" className="text-[#64748b] hover:text-[#dc2626]">
          <X className="h-3.5 w-3.5" />
        </button>
      )}
    </span>
  );
};

export const AttachmentView: React.FC<{ name?: string; id?: string }> = ({ name, id }) => {
  if (!name) return <span className="text-[#64748b]">No bill or receipt attached.</span>;
  if (!id) return <span className="text-[#475569]">{name} (name only, file not stored)</span>;
  const url = attachmentUrl(id);
  if (!url) return <span className="text-[#475569]">{name} (file is not in this browser)</span>;
  return (
    <span className="block space-y-2">
      {/\.(png|jpe?g|webp|gif)$/i.test(name) && <img src={url} alt={name} className="mx-auto max-h-[320px] rounded-[8px] border border-[#e2e8f0]" />}
      <a href={url} {...(url.startsWith('data:') ? { download: name } : { target: '_blank', rel: 'noreferrer' })} className="font-medium text-[#004cb6] hover:underline">
        {url.startsWith('data:') ? 'Download' : 'Open'} {name}
      </a>
    </span>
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
export const PeriodSelect: React.FC<{ value: string; onChange: (v: string) => void; className?: string }> = ({ value, onChange, className = '' }) => {
  const p = usePeriods();
  return (
    <select aria-label="Period" value={value} onChange={(e) => onChange(e.target.value)} className={`rounded-[8px] border border-[#e2e8f0] bg-white px-3 py-2 text-[13px] font-medium text-[#0f172a] ${className}`}>
      <option value="all">All time</option>
      <optgroup label="Year">
        {p.years.map((y) => (
          <option key={y} value={`fy:${y}`}>
            {p.fyLabel(y)}
          </option>
        ))}
      </optgroup>
      <optgroup label="Month">
        {p.months.map((m) => (
          <option key={m} value={m}>
            {formatMonthLabel(m)}
          </option>
        ))}
      </optgroup>
    </select>
  );
};

export const AccountOptions: React.FC<{ only?: (t: { id: string; type: string; companyId: string }) => boolean }> = ({ only = () => true }) => {
  const { state } = useFinance();
  return (
    <>
      <option value="">Choose an account</option>
      {state.accounts
        .filter((a) => !a.archived && only(a))
        .map((a) => (
          <option key={a.id} value={a.id}>
            {a.displayName} ({a.type === 'Corporate Card' ? 'used ' : ''}
            {formatINR(a.balance)})
          </option>
        ))}
    </>
  );
};

/* ---------- Page furniture ---------- */
export const card = 'rounded-[12px] border border-[#e2e8f0] bg-white shadow-xs';
export const SearchBox: React.FC<{ value: string; onChange: (v: string) => void; label: string; placeholder?: string }> = ({ value, onChange, label, placeholder }) => (
  <div className="flex h-[36px] w-full items-center gap-2 rounded-[8px] border border-[#e2e8f0] bg-white px-3 sm:w-[260px]">
    <Search className="h-4 w-4 shrink-0 text-[#64748b]" />
    <input type="search" aria-label={label} placeholder={placeholder || 'Search for anything'} value={value} onChange={(e) => onChange(e.target.value)} className="w-full bg-transparent text-[13px] focus:outline-none" />
  </div>
);
export const FilterSelect: React.FC<{ value: string; onChange: (v: string) => void; label: string; options: Array<[string, string]> }> = ({ value, onChange, label, options }) => (
  <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} className="h-[36px] max-w-full rounded-[8px] border border-[#e2e8f0] bg-white px-3 text-[13px]">
    {options.map(([v, l]) => (
      <option key={v} value={v}>
        {l}
      </option>
    ))}
  </select>
);
export const Tile: React.FC<{ label: string; value: string; note?: string; color?: string }> = ({ label, value, note, color = 'text-[#0f172a]' }) => (
  <div className={`${card} p-5`}>
    <div className="flex items-center justify-between gap-2 text-[12px] text-[#475569]">
      <span>{label}</span>
      {note && <span className="text-right text-[#64748b]">{note}</span>}
    </div>
    <p className={`mt-1.5 text-[22px] font-bold tracking-tight tabular-nums ${color}`}>{value}</p>
  </div>
);
export const BackButton: React.FC<{ onClick: () => void; label: string }> = ({ onClick, label }) => (
  <button type="button" onClick={onClick} className={plainBtn}>
    <ArrowLeft className="h-4 w-4" /> {label}
  </button>
);
/** heads: a trailing ">" right-aligns the column. */
export const Table: React.FC<{ heads: string[]; children: React.ReactNode; className?: string; empty?: React.ReactNode }> = ({ heads, children, className = '', empty }) => (
  <div className={`table-wrapper ${className}`}>
    {empty || (
      <table className="w-full border-collapse text-left text-[13px] tabular-nums">
        <thead className="bg-[#f8fafc] text-[11px] font-semibold uppercase tracking-wide text-[#64748b]">
          <tr>
            {heads.map((h, i) => (
              <th key={i} scope="col" className={`whitespace-nowrap px-5 py-3 ${h.endsWith('>') ? 'text-right' : ''}`}>
                {h.replace(/>$/, '')}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-[#e2e8f0]">{children}</tbody>
      </table>
    )}
  </div>
);
export const Choice: React.FC<{ options: string[]; value: string; onChange: (v: string) => void; label: string }> = ({ options, value, onChange, label }) => (
  <div role="group" aria-label={label} className="grid auto-cols-fr grid-flow-col gap-2">
    {options.map((o) => (
      <button key={o} type="button" aria-pressed={value === o} onClick={() => onChange(o)} className={`rounded-[8px] border px-2 py-2 text-[13px] font-medium ${value === o ? 'border-[#004cb6] bg-[#eff6ff] text-[#004cb6]' : 'border-[#e2e8f0] bg-white text-[#475569]'}`}>
        {o}
      </button>
    ))}
  </div>
);
export const FormFoot: React.FC<{ onCancel: () => void; save: string; busy?: boolean }> = ({ onCancel, save }) => (
  <div className="flex justify-end gap-2 border-t border-[#e2e8f0] pt-4">
    <button type="button" onClick={onCancel} className={plainBtn}>
      Cancel
    </button>
    <button type="submit" className={primaryBtn}>
      {save}
    </button>
  </div>
);
