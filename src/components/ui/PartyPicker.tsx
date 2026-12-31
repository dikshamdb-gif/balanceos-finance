import React, { createContext, useContext, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { Plus } from 'lucide-react';
import { useFinance, type PermissionKey } from '../../context/FinanceContext';
import { findFolder, partyGroups, type PartyKind } from '../../lib/parties';
import type { FolderItem } from '../../types/finance';
import { finds, subChoices, type SubChoice } from '../../lib/subfolders';
import { formatINR } from '../../utils/format';
import { Badge, TAG_TONE } from './Badge';

type Option = { f: FolderItem; sub?: SubChoice };

export const PARTY_NOUN: Record<PartyKind, string> = { client: 'client', vendor: 'vendor', employee: 'employee', party: 'party' };
const PLURAL: Record<PartyKind, string> = { client: 'Clients', vendor: 'Vendors', employee: 'Employees', party: 'Folders' };

export interface PartyActions {
  /** Opens the add form over the current screen. Gives the saved name, or null when cancelled. */
  add: (name: string, kind: PartyKind, companyId: string, area?: PermissionKey) => Promise<string | null>;
  /** The folder's own spelling of a name. An unknown name must be added first; null when that is cancelled. */
  ensure: (name: string, kind: PartyKind, companyId: string, area?: PermissionKey) => Promise<string | null>;
}
export const PartyContext = createContext<PartyActions>({ add: async () => null, ensure: async () => null });
export const useParties = () => useContext(PartyContext);

interface Props extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'list'> {
  kind: PartyKind;
  /** The company this entry is for: only its folders are offered. */
  companyId: string;
  value: string;
  onChange: (name: string) => void;
  /** Permission that covers this form, so someone who may use it may also add a name from it. */
  area?: PermissionKey;
  /** In table cells: no note under the box. */
  compact?: boolean;
  /** Offers an employee's subfolders ('Rohan – Salary') for money going out or coming in. */
  dir?: 'in' | 'out';
  onSub?: (folder: FolderItem, choice: SubChoice) => void;
  /** Leaves out what an employee paid themselves: a bank line is never that. */
  bank?: boolean;
}

/** A name box that lists only names with a folder, and adds a new one without leaving the screen. */
export const PartyPicker: React.FC<Props> = ({ kind, companyId, value, onChange, area, compact, dir = 'out', onSub, bank, readOnly, onKeyDown, ...rest }) => {
  const { state, can } = useFinance();
  const { add } = useParties();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState(false);
  const [at, setAt] = useState(-1);
  const box = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  /** Focus comes back by itself when the add form closes; that must not open the list again. */
  const quiet = useRef(false);
  const listId = useId();
  const known = findFolder(state.folders, value, companyId);
  const q = typed ? value.trim().toLowerCase() : '';
  const groups = partyGroups(state, kind, companyId);
  /** An employee is one name until something is typed; then each subfolder is a line of its own. */
  const subsOf = (f: FolderItem) => (onSub ? subChoices(state, f, dir, can).filter((x) => !bank || x.kind !== 'claim') : []);
  const spreadOut = (f: FolderItem): Option[] => {
    const subs = q ? subsOf(f) : [];
    return subs.length ? subs.filter((sub) => finds(q, f.name, sub.label)).map((sub) => ({ f, sub })) : !q || f.name.toLowerCase().includes(q) ? [{ f }] : [];
  };
  const main = groups.main.flatMap(spreadOut);
  // Vendors in an employee list would only confuse; they still turn up in a search.
  const other = kind === 'employee' && !q ? [] : groups.other.flatMap(spreadOut);
  const options = [...main, ...other];
  const name = value.trim();
  const fresh = name && !known ? name : '';

  const place = () => {
    const el = list.current;
    const r = box.current?.getBoundingClientRect();
    if (!el || !r) return;
    const below = window.innerHeight - r.bottom - 12;
    const up = below < 220 && r.top > below;
    const width = Math.min(Math.max(r.width, onSub ? 340 : 260), window.innerWidth - 16);
    el.style.width = `${width}px`;
    el.style.left = `${Math.max(8, Math.min(r.left, window.innerWidth - width - 8))}px`;
    el.style.maxHeight = `${Math.min(320, up ? r.top - 12 : below)}px`;
    el.style.top = up ? 'auto' : `${r.bottom + 4}px`;
    el.style.bottom = up ? `${window.innerHeight - r.top + 4}px` : 'auto';
  };
  useLayoutEffect(() => {
    if (!open) return;
    // The top layer keeps the list clear of tables and dialogs that would cut it off.
    list.current?.showPopover?.();
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [open]);
  useEffect(() => {
    if (open && at >= 0) list.current?.querySelector(`[data-at="${at}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [at, open]);

  const show = () => {
    if (readOnly || open) return;
    // An employee already in the box: their subfolders come up at once.
    const person = Boolean(known && subsOf(known).length);
    setTyped(person);
    setAt(-1);
    setOpen(true);
  };
  const choose = ({ f, sub }: Option) => {
    if (sub) {
      setOpen(false);
      return onSub?.(f, sub);
    }
    onChange(f.name);
    if (!q && subsOf(f).length) {
      setTyped(true);
      return setAt(0);
    }
    setOpen(false);
  };
  const addNew = async () => {
    setOpen(false);
    quiet.current = true;
    const saved = await add(fresh, kind, companyId, area);
    if (saved) onChange(saved);
    window.setTimeout(() => (quiet.current = false), 150);
  };
  const row = (o: Option, i: number) => {
    const { f, sub } = o;
    const tag = state.tags.find((t) => t.id === f.tagId);
    return (
      <div key={`${f.id}${sub?.kind || ''}${sub?.subId || ''}`} id={`${listId}-${i}`} data-at={i} role="option" aria-selected={f.id === known?.id} onClick={() => choose(o)} onMouseEnter={() => setAt(i)} className={`flex cursor-pointer items-center justify-between gap-3 px-3 py-2 ${i === at ? 'bg-[#f1f5f9]' : ''} ${f.id === known?.id ? 'text-[#004cb6]' : ''}`}>
        <span className="truncate">
          {f.name}
          {sub && <span className="font-semibold"> – {sub.label}</span>}
        </span>
        {sub ? sub.open && <span className="shrink-0 text-[12px] font-normal text-[#92400e]">{formatINR(sub.open)} open</span> : tag && <Badge label={tag.name} tone={TAG_TONE[tag.color]} />}
      </div>
    );
  };
  const head = (text: string) => <p className="px-3 pb-1 pt-2 text-[11px] font-medium text-[#64748b]">{text}</p>;
  return (
    <>
      <input
        {...rest}
        ref={box}
        readOnly={readOnly}
        value={value}
        autoComplete="off"
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={open && at >= 0 ? `${listId}-${at}` : undefined}
        onFocus={() => !quiet.current && show()}
        onClick={show}
        onChange={(e) => {
          onChange(e.target.value);
          setTyped(true);
          setOpen(true);
          setAt(e.target.value.trim() ? 0 : -1);
        }}
        onBlur={() => {
          setOpen(false);
          if (known && known.name !== value) onChange(known.name);
        }}
        onKeyDown={(e) => {
          const last = options.length - 1 + (fresh ? 1 : 0);
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            if (!open) return show();
            return setAt(e.key === 'ArrowDown' ? (at >= last ? 0 : at + 1) : at <= 0 ? last : at - 1);
          }
          if (open && e.key === 'Escape') {
            e.preventDefault();
            e.stopPropagation();
            return setOpen(false);
          }
          if (open && e.key === 'Enter' && at >= 0) {
            e.preventDefault();
            e.stopPropagation();
            return at < options.length ? choose(options[at]) : void addNew();
          }
          onKeyDown?.(e);
        }}
      />
      {open && (
        <div ref={list} id={listId} role="listbox" aria-label={PLURAL[kind]} popover="manual" onMouseDown={(e) => e.preventDefault()} className="fixed inset-auto m-0 overflow-hidden rounded-[8px] border border-[#e2e8f0] bg-white p-0 text-left text-[13px] font-medium text-[#0f172a] shadow-lg [&:popover-open]:flex [&:popover-open]:flex-col">
          <div className="min-h-0 flex-1 overflow-y-auto py-1">
            {main.length > 0 && other.length > 0 && head(PLURAL[kind])}
            {main.map(row)}
            {other.length > 0 && head('Other folders')}
            {other.map((f, i) => row(f, main.length + i))}
            {!options.length && <p className="px-3 py-2.5 font-normal text-[#64748b]">{q ? `No folder named “${name}”` : `No ${PLURAL[kind].toLowerCase()} yet`}</p>}
          </div>
          <button type="button" tabIndex={-1} id={`${listId}-${options.length}`} data-at={options.length} onMouseEnter={() => fresh && setAt(options.length)} onClick={() => void addNew()} className={`flex shrink-0 items-center gap-2 border-t border-[#e2e8f0] px-3 py-2.5 text-left font-medium text-[#004cb6] hover:bg-[#eff6ff] ${fresh && at === options.length ? 'bg-[#eff6ff]' : ''}`}>
            <Plus className="h-4 w-4 shrink-0" />
            <span className="truncate">{fresh ? `Add “${fresh}”` : `Add new ${PARTY_NOUN[kind]}`}</span>
          </button>
        </div>
      )}
      {!compact && !open && fresh && !readOnly && (
        <p className="text-[11px] text-[#b45309]">
          Not in this company's folders yet.{' '}
          <button type="button" onClick={() => void addNew()} className="font-semibold text-[#004cb6] underline">
            Add now
          </button>
        </p>
      )}
    </>
  );
};
