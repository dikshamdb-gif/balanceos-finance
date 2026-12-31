import React, { useCallback, useMemo, useRef, useState } from 'react';
import { useFinance, type PermissionKey } from '../../context/FinanceContext';
import { findFolder, folderInUse, tagFor, type PartyKind } from '../../lib/parties';
import type { FolderItem } from '../../types/finance';
import { currentMonthISO } from '../../utils/format';
import { Field, FormFoot, linkBtn } from '../ui/Kit';
import { Modal } from '../ui/Modal';
import { PARTY_NOUN, PartyContext, type PartyActions } from '../ui/PartyPicker';
import { CompanyOptions, useStartCompany } from './Forms';

export const FolderForm: React.FC<{ folder?: FolderItem; start?: { name: string; tagId: string; companyId: string }; area?: PermissionKey; onDone: () => void; onSaved?: (name: string) => void; onTags?: () => void }> = ({ folder, start, area, onDone, onSaved, onTags }) => {
  const { state, can, addFolder, updateFolder } = useFinance();
  const company = useStartCompany();
  const tags = state.tags.filter((t) => t.active || t.id === folder?.tagId);
  const [f, setF] = useState({ name: folder?.name || start?.name || '', tagId: folder?.tagId || start?.tagId || '', description: folder?.description || '', companyId: folder?.companyId || start?.companyId || company });
  const [salary, setSalary] = useState('');
  const asksSalary = !folder && can('employeeLoans') && Boolean(f.tagId) && f.tagId === tagFor(state.tags, 'employee');
  const fixed = Boolean(start) || Boolean(folder && folderInUse(state, folder));
  const set = (p: Partial<typeof f>) => setF({ ...f, ...p });
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        const body = { ...f, name: f.name.trim(), description: f.description.trim() };
        if (!(folder ? updateFolder(folder.id, body) : addFolder(asksSalary && Number(salary) > 0 ? { ...body, salaries: [{ from: currentMonthISO(), amount: Number(salary) }] } : body, area))) return;
        onSaved?.(body.name);
        onDone();
      }}
    >
      <Field label="Name">
        <input required placeholder="Vendor, client, employee or project" value={f.name} onChange={(e) => set({ name: e.target.value })} />
      </Field>
      <div className="relative">
        <Field label="Tag">
          <select value={f.tagId} onChange={(e) => set({ tagId: e.target.value })}>
            <option value="">No tag</option>
            {tags.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </Field>
        {onTags && (
          <button type="button" onClick={onTags} className={`${linkBtn} absolute right-0 top-0`}>
            Manage Tag
          </button>
        )}
      </div>
      {state.companies.length > 1 && (
        <Field label="Company" hint={folder && fixed ? 'It has entries, so its company can not change.' : undefined}>
          <select disabled={fixed} value={f.companyId} onChange={(e) => set({ companyId: e.target.value })}>
            <CompanyOptions />
          </select>
        </Field>
      )}
      {asksSalary && (
        <Field label="Monthly Salary (₹)" hint="You can leave this empty and set it later">
          <input type="number" min="0" step="0.01" placeholder="0.00" value={salary} onChange={(e) => setSalary(e.target.value)} />
        </Field>
      )}
      <Field label={asksSalary ? 'Role / Description' : 'Description'}>
        <textarea rows={3} value={f.description} onChange={(e) => set({ description: e.target.value })} />
      </Field>
      <FormFoot onCancel={onDone} />
    </form>
  );
};

/** Lets any form add a missing client, vendor or employee on the spot. */
export const PartyProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { state } = useFinance();
  const live = useRef(state);
  live.current = state;
  const [ask, setAsk] = useState<{ name: string; kind: PartyKind; companyId: string; area?: PermissionKey } | null>(null);
  const answer = useRef<(name: string | null) => void>(() => {});
  const saved = useRef<string | null>(null);
  const close = useCallback(() => {
    answer.current(saved.current);
    saved.current = null;
    answer.current = () => {};
    setAsk(null);
  }, []);
  const actions = useMemo<PartyActions>(() => {
    const add: PartyActions['add'] = (name, kind, companyId, area) =>
      new Promise((resolve) => {
        answer.current = resolve;
        saved.current = null;
        setAsk({ name: name.trim(), kind, companyId, area });
      });
    return { add, ensure: async (name, kind, companyId, area) => findFolder(live.current.folders, name, companyId)?.name ?? (name.trim() ? add(name, kind, companyId, area) : null) };
  }, []);
  const noun = ask ? PARTY_NOUN[ask.kind] : '';
  return (
    <PartyContext.Provider value={actions}>
      {children}
      <Modal open={Boolean(ask)} onClose={close} title={`Add New ${noun.charAt(0).toUpperCase()}${noun.slice(1)}`} subtitle="Saved in Folders. You stay on this entry." maxWidthClass="max-w-[480px]">
        {ask && (
          <FolderForm
            key={`${ask.kind}|${ask.name}`}
            start={{ name: ask.name, tagId: tagFor(state.tags, ask.kind), companyId: ask.companyId }}
            area={ask.area}
            onSaved={(n) => {
              saved.current = n;
            }}
            onDone={close}
          />
        )}
      </Modal>
    </PartyContext.Provider>
  );
};
