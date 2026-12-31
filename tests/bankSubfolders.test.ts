import { describe, expect, it } from 'vitest';
import { INITIAL_STATE } from '../src/data/seedData';
import { choiceForSub, subOfChoice, suggest } from '../src/lib/categorize';
import { derive } from '../src/lib/ledger';
import { subChoices } from '../src/lib/subfolders';

const S = derive(INITIAL_STATE);
const rohan = S.folders.find((f) => f.id === 'fol-rohan')!;

describe('a bank line of an employee', () => {
  it('turns into the entry its subfolder stands for', () => {
    expect(choiceForSub(S, rohan, { kind: 'salary' }, 50000)).toMatchObject({ kind: 'expense', party: 'Rohan Verma', pay: 'Salary' });
    expect(choiceForSub(S, rohan, { kind: 'own', subId: 'sub-1' }, 900)).toMatchObject({ kind: 'expense', subId: 'sub-1' });
    expect(choiceForSub(S, rohan, { kind: 'loan' }, 900).kind).toBe('employee-new');
    const back = choiceForSub(S, rohan, { kind: 'loan-back' }, 10000);
    expect([back.kind, S.employeeLoans.find((l) => l.id === back.target)?.code]).toEqual(['employee-back', 'LN-001']);
    const paid = choiceForSub(S, rohan, { kind: 'payback' }, 2400);
    expect([paid.kind, S.transactions.find((t) => t.id === paid.target)?.paidById]).toEqual(['employee-paid-back', rohan.id]);
  });
  it('shows the subfolder it was put in', () => {
    const at = (kind: Parameters<typeof choiceForSub>[2]['kind'], subId?: string) => subOfChoice(choiceForSub(S, rohan, { kind, subId }, 1));
    expect([at('salary'), at('own', 'sub-1'), at('loan'), at('borrow')]).toEqual(['salary', 'sub-1', 'loan', 'borrow']);
  });
  it('is guessed as salary when the bank says so', () => {
    expect(suggest(S, 'NEFT DR / Rohan Verma / DEC SALARY', 'out', 'acc-hdfc')).toMatchObject({ kind: 'expense', party: 'Rohan Verma', pay: 'Salary' });
    expect(suggest(S, 'NEFT DR / Rohan Verma', 'out', 'acc-hdfc').pay).toBeUndefined();
  });
  it('is never offered a subfolder that is not in the folder', () => {
    expect(subChoices(S, rohan, 'any', () => true).map((x) => x.label)).not.toContain('Bonus');
  });
});
