import { describe, expect, it } from 'vitest';
import { INITIAL_STATE } from '../src/data/seedData';
import { addMonths, bankAfterTds, derive, gstInside, gstSplit } from '../src/lib/ledger';
import { cashFlow, profitAndLoss, taxEntries } from '../src/lib/reports';
import { detach, suggest } from '../src/lib/categorize';
import { detectColumns, importKey, parseDelimited, readRows } from '../src/lib/statement';

const read = (csv: string) => {
  const grid = parseDelimited(csv);
  const c = detectColumns(grid);
  return { ...readRows(grid, c.headerIndex, c.map), ok: c.ok };
};

describe('statement import', () => {
  it('reads quoted lakh amounts, Indian dates and separate in/out columns', () => {
    const r = read('Date,Narration,Ref No,Withdrawal,Deposit\n05/12/2026,"NEFT, ACME",N1,,"1,45,000.00"\n13/12/2026,RENT,N2,"64,000.50",\n');
    expect(r.ok).toBe(true);
    expect(r.rows.map((x) => [x.date, x.type, x.amount])).toEqual([
      ['2026-12-05', 'Income', 145000],
      ['2026-12-13', 'Expense', 64000.5],
    ]);
  });
  it('gives the same row the same key and different rows different keys', () => {
    const [a, b] = read('Date,Narration,Ref No,Withdrawal,Deposit\n05/12/2026,A,N1,,100\n05/12/2026,A,N2,,100\n').rows;
    expect(importKey('x', a)).toBe(importKey('x', { ...a }));
    expect(importKey('x', a)).not.toBe(importKey('x', b));
  });
});

describe('ledger', () => {
  it('returns to the exact balance after an overspend is deleted', () => {
    const acc = INITIAL_STATE.accounts.find((a) => a.type === 'Bank')!;
    const big = { ...INITIAL_STATE.transactions.find((t) => t.type === 'Expense')!, id: 'big', accountId: acc.id, amount: acc.balance + 5000 };
    const over = derive({ ...INITIAL_STATE, transactions: [big, ...INITIAL_STATE.transactions] });
    expect(over.accounts.find((a) => a.id === acc.id)!.balance).toBe(-5000);
    const back = derive({ ...over, transactions: over.transactions.filter((t) => t.id !== 'big') });
    expect(back.accounts.find((a) => a.id === acc.id)!.balance).toBe(acc.balance);
  });
  it('handles GST and month ends', () => {
    expect(gstInside(118000, 18)).toBe(18000);
    expect(gstSplit(18000, '29AABCM9876D1Z4', '27AABCM9876D1Z4').igst).toBe(18000);
    expect(gstSplit(18000, '29AABCM9876D1Z4', '29AAACB1234C1Z5')).toEqual({ igst: 0, cgst: 9000, sgst: 9000 });
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28');
  });
});

describe('reports', () => {
  it('cash flow closes on the bank and cash balance, for all and for each company', () => {
    for (const co of ['all', ...INITIAL_STATE.companies.map((c) => c.id)]) {
      const own = INITIAL_STATE.accounts.filter((a) => a.type !== 'Corporate Card' && (co === 'all' || a.companyId === co));
      expect(cashFlow(INITIAL_STATE, co, 'all', 4).closing).toBeCloseTo(own.reduce((n, a) => n + a.balance, 0), 2);
    }
  });
  it('months of cash flow join up: each opens where the last closed', () => {
    const months = ['2026-10', '2026-11', '2026-12'].map((m) => cashFlow(INITIAL_STATE, 'all', m, 4));
    expect(months[1].opening).toBeCloseTo(months[0].closing, 2);
    expect(months[2].opening).toBeCloseTo(months[1].closing, 2);
  });
  it('does not count GST twice for an invoice and its payment', () => {
    const tax = taxEntries(INITIAL_STATE, 'all').filter((e) => e.kind === 'GST Output');
    const linked = new Set(INITIAL_STATE.transactions.filter((t) => t.invoiceId).map((t) => t.id));
    expect(tax.some((e) => linked.has(e.open.id))).toBe(false);
  });
  it('profit is income minus expense', () => {
    const p = profitAndLoss(INITIAL_STATE, 'all', 'all', 4);
    expect(p.profit).toBeCloseTo(p.totalIncome - p.totalExpense, 2);
    expect(p.totalIncome).toBeGreaterThan(0);
  });
});

describe('TDS on an invoice receipt', () => {
  it('comes out of a full payment, also while it is typed', () => {
    let bank = 118000;
    let tds = 0;
    for (const typed of [1, 10, 100, 1000, 10000]) {
      bank = bankAfterTds(118000, bank, tds, typed);
      tds = typed;
    }
    expect(bank).toBe(108000);
    expect(bankAfterTds(118000, bank, tds, 0)).toBe(118000);
  });
  it('leaves a part payment alone, and never settles more than is due', () => {
    expect(bankAfterTds(118000, 50000, 0, 10000)).toBe(50000);
    expect(bankAfterTds(118000, 110000, 0, 10000)).toBe(108000);
  });
  it('leaves nothing for the bank when only the TDS is still open', () => {
    expect(bankAfterTds(10000, 10000, 0, 10000)).toBe(0);
  });
});

describe('bank line categories', () => {
  const s = INITIAL_STATE;
  const bank = s.accounts.find((a) => a.type === 'Bank')!.id;
  const kind = (text: string, dir: 'in' | 'out') => suggest(s, text, dir, bank).kind;
  it('guesses the type from the narration and never against the bank direction', () => {
    expect(kind('Loan principal repayment', 'out')).toBe('borrow-repay');
    expect(kind('Partner withdrawal', 'out')).toBe('withdraw');
    expect(kind('Employee loan disbursement', 'out')).toBe('employee-new');
    expect(kind('Employee loan repayment received', 'in')).toBe('employee-back');
    expect(kind('Funding received from director', 'in')).toBe('borrow-new');
    expect(kind('Transfer to company reserve account', 'out')).toBe('transfer-out');
    expect(kind('Employee salary batch', 'out')).toBe('expense');
    expect(kind('BANK SERVICE CHARGE', 'out')).toBe('expense');
    expect(kind('INWARD REMITTANCE / USD invoice', 'in')).toBe('income');
    expect(kind('Partner withdrawal', 'in')).toBe('income');
  });
});

describe('changing the type of an entry', () => {
  it('taking an entry out keeps the money of what was linked to it', () => {
    for (const t of INITIAL_STATE.transactions) {
      const out = detach(INITIAL_STATE, t);
      if (typeof out === 'string') {
        expect(t.type).toBe('Inter-Company');
        continue;
      }
      const alone = derive({ ...INITIAL_STATE, transactions: INITIAL_STATE.transactions.filter((x) => x.id !== t.id) });
      expect(out.accounts.map((a) => a.balance)).toEqual(alone.accounts.map((a) => a.balance));
    }
  });
});
