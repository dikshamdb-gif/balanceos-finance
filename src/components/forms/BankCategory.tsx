import React from 'react';
import { invoiceDue, PAGE_PERMISSION, useFinance } from '../../context/FinanceContext';
import { KIND_LIST, KINDS, startChoice, suggest, targetsFor, type BankChoice, type BankKind } from '../../lib/categorize';
import type { AppState } from '../../types/finance';
import { same } from '../../lib/parties';
import { formatMoney } from '../../utils/format';
import { inputCls } from '../ui/Kit';
import { PartyPicker, useParties } from '../ui/PartyPicker';

const cell = `${inputCls} !h-[32px] !text-[12px]`;
interface Props {
  value: BankChoice;
  onChange: (c: BankChoice) => void;
  accountId: string;
  /** Company of the entry, when it is not simply the account's. */
  companyId?: string;
  amount: number;
  /** Which way the bank says the money went. */
  dir: 'in' | 'out';
  name: string;
  /** Books to choose from, when they differ from the saved ones. */
  books?: AppState;
  className?: string;
}

/** Adds the name first when it has no folder yet. Null means the person cancelled. */
export const useSettleParty = () => {
  const { ensure } = useParties();
  return async (c: BankChoice, companyId: string): Promise<BankChoice | null> => {
    const { party, page } = KINDS[c.kind];
    if (!party || !c.party.trim()) return c;
    const known = await ensure(c.party, party, companyId, PAGE_PERMISSION[page]);
    return known ? { ...c, party: known } : null;
  };
};

/** The first guess for a bank line, kept to what this role may record. */
export const useSuggest = () => {
  const { state, can } = useFinance();
  return (narration: string, dir: 'in' | 'out', accountId: string): BankChoice => {
    const c = suggest(state, narration, dir, accountId);
    return can(PAGE_PERMISSION[KINDS[c.kind].page]) ? c : startChoice(dir === 'in' ? 'income' : 'expense');
  };
};

export const KindOptions: React.FC<{ dir: 'in' | 'out' }> = ({ dir }) => {
  const { can } = useFinance();
  const group = (d: 'in' | 'out') => (
    <optgroup label={d === 'out' ? 'Money Out' : 'Money In'}>
      {KIND_LIST.filter((k) => KINDS[k].dir === d && can(PAGE_PERMISSION[KINDS[k].page])).map((k) => (
        <option key={k} value={k}>
          {KINDS[k].label}
        </option>
      ))}
    </optgroup>
  );
  return (
    <>
      {group(dir)}
      {group(dir === 'out' ? 'in' : 'out')}
    </>
  );
};

export const KindSelect: React.FC<Props> = ({ value, onChange, dir, name }) => {
  return (
    <>
      <select
        aria-label={`${name} type`}
        value={value.kind}
        onChange={(e) => {
          const kind = e.target.value as BankKind;
          onChange({ ...startChoice(kind), party: KINDS[kind].party ? value.party : '' });
        }}
        className={cell}
      >
        <KindOptions dir={dir} />
      </select>
      {KINDS[value.kind].dir !== dir && <p className="mt-1 text-[11px] font-medium text-[#b45309]">Bank shows money {dir}</p>}
    </>
  );
};

const NONE: Partial<Record<BankKind, string>> = {
  'borrow-repay': 'No open borrowing',
  'lend-back': 'No open lending',
  'employee-back': 'No open employee loan',
  withdraw: 'Add a partner in Withdrawals first',
  'inter-new-out': 'Add another company account first',
  'inter-new-in': 'Add another company account first',
  'inter-repay-out': 'No open inter-company entry',
  'inter-repay-in': 'No open inter-company entry',
};

/** Who or what the money belongs to: a name, or the loan, account or partner it settles. */
export const TargetCell: React.FC<Props> = ({ value, onChange, accountId, companyId, amount, name, books, className = cell }) => {
  const saved = useFinance().state;
  const state = books || saved;
  const k = KINDS[value.kind];
  const company = companyId || state.accounts.find((a) => a.id === accountId)?.companyId || '';
  if (k.party) {
    const open = value.kind === 'income' && value.party.trim() ? state.invoices.filter((i) => i.status !== 'Paid' && (i.companyId === company || i.id === value.invoiceId) && same(i.client, value.party)) : [];
    return (
      <div className="space-y-1.5">
        <PartyPicker compact kind={k.party} companyId={company} area={PAGE_PERMISSION[k.page]} placeholder={k.party === 'employee' ? 'Select Employee' : 'Select Vendor / Party'} aria-label={`${name} party`} value={value.party} onChange={(party) => onChange({ ...value, party, ...(same(party, value.party) ? {} : { invoiceId: '', extra: value.invoiceId ? '' : value.extra }) })} className={className} />
        {open.length > 0 && (
          <select aria-label={`${name} invoice`} value={value.invoiceId} onChange={(e) => onChange({ ...value, invoiceId: e.target.value, extra: '' })} className={className}>
            <option value="">No invoice ({open.length} open)</option>
            {open.map((i) => (
              <option key={i.id} value={i.id}>
                {i.invoiceNo} ({formatMoney(invoiceDue(i), i.currency)} due{i.currency === 'USD' ? ', paid in full' : ''})
              </option>
            ))}
          </select>
        )}
      </div>
    );
  }
  const list = targetsFor(state, value.kind, accountId, value.target);
  const prompt = k.pick === 'partner' ? 'Select Partner' : k.pick === 'loan' ? 'Select Employee Loan' : k.pick === 'facility' ? 'Select Loan' : value.kind === 'transfer-in' || value.kind === 'inter-new-in' ? 'From which account' : 'To which account';
  return (
    <select
      aria-label={`${name} ${k.pick === 'account' || k.pick === 'other-company' ? 'account' : k.pick}`}
      value={value.target}
      disabled={!list.length}
      onChange={(e) => {
        const left = list.find((x) => x.id === e.target.value)?.left;
        // More than the principal still open can only be interest.
        const over = k.extra === 'interest' && left !== undefined && amount > left ? String(Math.round((amount - left) * 100) / 100) : '';
        onChange({ ...value, target: e.target.value, extra: k.extra === 'interest' ? over : value.extra });
      }}
      className={`${className} disabled:bg-[#f8fafc] disabled:text-[#64748b]`}
    >
      <option value="">{list.length ? prompt : NONE[value.kind] || 'Add another account first'}</option>
      {list.map((x) => (
        <option key={x.id} value={x.id}>
          {x.label}
        </option>
      ))}
    </select>
  );
};

export const ExtraCell: React.FC<Props> = ({ value, onChange, name, className = cell }) => {
  const { state } = useFinance();
  const inv = state.invoices.find((i) => i.id === value.invoiceId);
  const extra = inv ? (inv.currency === 'USD' ? undefined : 'tds') : KINDS[value.kind].extra;
  if (!extra) return <span className="text-[#94a3b8]">—</span>;
  const [label, hint] = { tds: ['TDS cut by client', 'TDS ₹'], gst: ['Inclusive GST percent', 'GST %'], interest: ['interest part', 'Interest ₹'], months: ['tenure in months', 'Months'] }[extra];
  return <input type="number" min="0" max={extra === 'gst' ? 100 : extra === 'months' ? 360 : undefined} step={extra === 'months' ? 1 : 0.01} aria-label={`${name} ${label}`} title={label} placeholder={hint} value={value.extra} onChange={(e) => onChange({ ...value, extra: e.target.value })} className={`${className} no-spin`} />;
};
