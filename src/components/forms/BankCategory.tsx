import React from 'react';
import { invoiceDue, PAGE_PERMISSION, useFinance } from '../../context/FinanceContext';
import { choiceForSub, KIND_LIST, KINDS, startChoice, subOfChoice, suggest, targetsFor, type BankChoice, type BankKind } from '../../lib/categorize';
import type { AppState, FolderItem, StaffPay } from '../../types/finance';
import { findFolder, same } from '../../lib/parties';
import { subChoices, type SubChoice } from '../../lib/subfolders';
import { PayForOptions } from './StaffDialog';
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
  /** Day of the entry: the month a salary is for, until another is chosen. */
  date?: string;
}

type Can = ReturnType<typeof useFinance>['can'];
/** The subfolders a bank line can go to. What an employee paid themselves never came from our bank. */
const bankSubs = (s: AppState, f: FolderItem, dir: 'in' | 'out', can: Can): SubChoice[] => subChoices(s, f, dir, can).filter((x) => x.kind !== 'claim');

/** Adds the name first when it has no folder yet. Null means the person cancelled. */
export const useSettleParty = () => {
  const { ensure } = useParties();
  const { state, can, pushToast } = useFinance();
  return async (c: BankChoice, companyId: string): Promise<BankChoice | null> => {
    const { party, page } = KINDS[c.kind];
    if (!party || !c.party.trim()) return c;
    // An employee's own name does not say what the money was for.
    const person = c.kind === 'expense' && !c.pay && !c.subId ? findFolder(state.folders, c.party, companyId) : undefined;
    const subs = person ? bankSubs(state, person, 'out', can) : [];
    if (person && subs.length) {
      pushToast(`Choose a subfolder for ${person.name}, for example ${subs[0].label}`, 'error');
      return null;
    }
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
  'employee-paid-back': 'Nothing is owed to an employee',
  withdraw: 'Add a partner in Withdrawals first',
  'inter-new-out': 'Add another company account first',
  'inter-new-in': 'Add another company account first',
  'inter-repay-out': 'No open inter-company entry',
  'inter-repay-in': 'No open inter-company entry',
};

/** Who or what the money belongs to: a name, or the loan, account or partner it settles. */
export const TargetCell: React.FC<Props> = ({ value, onChange, accountId, companyId, amount, name, books, className = cell }) => {
  const { state: saved, can } = useFinance();
  const state = books || saved;
  const k = KINDS[value.kind];
  const company = companyId || state.accounts.find((a) => a.id === accountId)?.companyId || '';
  if (k.party) {
    const open = value.kind === 'income' && value.party.trim() ? state.invoices.filter((i) => i.status !== 'Paid' && (i.companyId === company || i.id === value.invoiceId) && same(i.client, value.party)) : [];
    const person = findFolder(state.folders, value.party, company);
    const subs = person ? bankSubs(state, person, k.dir, can) : [];
    const at = subOfChoice(value);
    const pick = (f: FolderItem, sub: SubChoice) => onChange(choiceForSub(state, f, sub, amount));
    const plain = value.kind === 'expense' || value.kind === 'income';
    return (
      <div className="space-y-1.5">
        <PartyPicker compact bank dir={k.dir} onSub={plain ? pick : undefined} kind={k.party} companyId={company} area={PAGE_PERMISSION[k.page]} placeholder={k.party === 'employee' ? 'Select Employee' : 'Select Vendor / Party'} aria-label={`${name} party`} value={value.party} onChange={(party) => onChange({ ...value, party, ...(same(party, value.party) ? {} : { pay: undefined, month: undefined, subId: undefined, invoiceId: '', extra: value.invoiceId ? '' : value.extra }) })} className={className} />
        {person && subs.length > 0 && (
          <select
            aria-label={`${name} subfolder`}
            value={at}
            onChange={(e) => {
              const sub = subs.find((x) => (x.subId || x.kind) === e.target.value);
              if (sub) pick(person, sub);
              else onChange({ ...startChoice(k.dir === 'out' ? 'expense' : 'income'), party: person.name });
            }}
            className={`${className} ${at || value.kind === 'income' ? '' : '!border-[#f59e0b]'}`}
          >
            <option value="">{value.kind === 'income' ? 'No subfolder' : 'Select Subfolder'}</option>
            {subs.map((x) => (
              <option key={x.subId || x.kind} value={x.subId || x.kind}>
                {x.label}
              </option>
            ))}
          </select>
        )}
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
  const prompt = k.pick === 'partner' ? 'Select Partner' : k.pick === 'loan' ? 'Select Employee Loan' : k.pick === 'claim' ? 'Select What Is Paid Back' : k.pick === 'facility' ? 'Select Loan' : value.kind === 'transfer-in' || value.kind === 'inter-new-in' ? 'From which account' : 'To which account';
  return (
    <select
      aria-label={`${name} ${k.pick === 'account' || k.pick === 'other-company' ? 'account' : k.pick}`}
      value={value.target}
      disabled={!list.length}
      onChange={(e) => {
        onChange({ ...value, target: e.target.value });
      }}
      className={`${className} truncate !pr-8 disabled:bg-[#f8fafc] disabled:text-[#64748b]`}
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

export const ExtraCell: React.FC<Props> = ({ value, onChange, name, date, className = cell }) => {
  const { state } = useFinance();
  if (value.pay) {
    const now = value.pay === 'Salary' ? value.month || (date || '').slice(0, 7) : value.pay;
    return (
      <select
        aria-label={`${name} salary for`}
        title="Salary for"
        value={now}
        onChange={(e) => {
          const month = /^\d/.test(e.target.value);
          onChange({ ...value, pay: month ? 'Salary' : (e.target.value as StaffPay), month: month ? e.target.value : undefined });
        }}
        className={className}
      >
        <PayForOptions keep={now} />
      </select>
    );
  }
  const inv = state.invoices.find((i) => i.id === value.invoiceId);
  const extra = inv ? (inv.currency === 'USD' ? undefined : 'tds') : KINDS[value.kind].extra;
  if (!extra) return <span className="text-[#94a3b8]">—</span>;
  const [label, hint] = { tds: ['TDS cut by client', 'TDS ₹'], gst: ['Inclusive GST percent', 'GST %'], months: ['tenure in months', 'Months'] }[extra];
  return <input type="number" min="0" max={extra === 'gst' ? 100 : extra === 'months' ? 360 : undefined} step={extra === 'months' ? 1 : 0.01} aria-label={`${name} ${label}`} title={label} placeholder={hint} value={value.extra} onChange={(e) => onChange({ ...value, extra: e.target.value })} className={`${className} no-spin`} />;
};
