import React from 'react';
import { GSTIN_RE, PAN_RE, TAN_RE } from '../../lib/ledger';
import type { Company } from '../../types/finance';
import { Field } from '../ui/Kit';

export type CompanyDraft = Omit<Company, 'id' | 'seq'>;
export const emptyCompany = (): CompanyDraft => ({ name: '', legalName: '', entityType: 'Private Limited (Pvt Ltd)', pan: '', state: '', gstin: '', filingFrequency: 'Monthly', tan: '', address: '' });

/** Returns what is wrong, or null. PAN, GSTIN and TAN are optional but must be real when given. */
export function checkCompany(c: CompanyDraft): string | null {
  if (!c.name.trim()) return 'Enter the company name';
  if (c.pan && !PAN_RE.test(c.pan)) return 'PAN looks wrong. Example: AABCM9876D';
  if (c.gstin && !GSTIN_RE.test(c.gstin)) return 'GSTIN looks wrong. It has 15 characters, for example 29AABCM9876D1Z4';
  if (c.gstin && c.pan && c.gstin.slice(2, 12) !== c.pan) return 'GSTIN and PAN do not match: the middle of the GSTIN is the PAN';
  if (c.tan && !TAN_RE.test(c.tan)) return 'TAN looks wrong. Example: BLRM12345E';
  return null;
}

export const CompanyFields: React.FC<{ value: CompanyDraft; onChange: (c: CompanyDraft) => void }> = ({ value: c, onChange }) => {
  const set = (p: Partial<CompanyDraft>) => onChange({ ...c, ...p });
  const code = (s: string) => s.toUpperCase().replace(/\s/g, '');
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label="Company legal name">
        <input required value={c.name} onChange={(e) => set({ name: e.target.value, legalName: e.target.value })} />
      </Field>
      <Field label="Entity type">
        <select value={c.entityType} onChange={(e) => set({ entityType: e.target.value })}>
          <option>Private Limited (Pvt Ltd)</option>
          <option>Limited Liability Partnership (LLP)</option>
          <option>Partnership Firm</option>
          <option>Sole Proprietorship</option>
          <option>One Person Company (OPC)</option>
        </select>
      </Field>
      <Field label="GSTIN (optional)" hint="Fills the PAN for you">
        <input
          maxLength={15}
          value={c.gstin}
          onChange={(e) => {
            const gstin = code(e.target.value);
            set({ gstin, ...(GSTIN_RE.test(gstin) && !c.pan ? { pan: gstin.slice(2, 12) } : {}) });
          }}
        />
      </Field>
      <Field label="PAN (optional)">
        <input maxLength={10} value={c.pan} onChange={(e) => set({ pan: code(e.target.value) })} />
      </Field>
      <Field label="State">
        <input required value={c.state} onChange={(e) => set({ state: e.target.value })} />
      </Field>
      <Field label="GST filing">
        <select value={c.filingFrequency} onChange={(e) => set({ filingFrequency: e.target.value as Company['filingFrequency'] })}>
          <option>Monthly</option>
          <option>Quarterly</option>
        </select>
      </Field>
      <Field label="TAN (optional)">
        <input maxLength={10} value={c.tan || ''} onChange={(e) => set({ tan: code(e.target.value) })} />
      </Field>
      <Field label="Address on invoices (optional)">
        <input value={c.address || ''} onChange={(e) => set({ address: e.target.value })} />
      </Field>
    </div>
  );
};
