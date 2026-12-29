import { describe, expect, it } from 'vitest';
import { INITIAL_STATE as S } from '../src/data/seedData';
import { suggest, targetsFor } from '../src/lib/categorize';
import { derive } from '../src/lib/ledger';
import { findFolder, folderInUse, linkFolders, partyGroups } from '../src/lib/parties';
import type { AppState } from '../src/types/finance';

const sound = (s: AppState) => {
  for (const t of s.transactions) if (t.folderId) expect(s.folders.find((f) => f.id === t.folderId)?.companyId, t.txnCode).toBe(t.companyId);
  const keys = s.folders.map((f) => `${f.companyId}|${f.name.toLowerCase()}`);
  expect(new Set(keys).size).toBe(keys.length);
  expect(new Set(s.folders.map((f) => f.id)).size).toBe(s.folders.length);
};
/** Books saved before folders were kept per company. */
const old = (p: Partial<AppState>): AppState => ({ ...S, ...p, organization: { ...S.organization, foldersPerCompany: undefined } });
const vikram = S.folders.find((f) => f.name === 'Vikram Kulkarni')!;
const lent = { ...S.transactions[0], id: 'lent', type: 'Lend' as const, party: vikram.name, companyId: 'comp-1', accountId: 'acc-hdfc', folderId: vikram.id, invoiceId: undefined };

describe('folders belong to one company', () => {
  it('keeps every sample entry in a folder of its own company', () => sound(S));
  it('gives the second company its own folder and leaves the first one alone', () => {
    const n = linkFolders(old({ transactions: [lent, ...S.transactions] }));
    sound(n);
    const [a, b] = ['comp-1', 'comp-3'].map((c) => findFolder(n.folders, 'vikram kulkarni', c)!);
    expect(a.id).not.toBe(b.id);
    expect(b.id).toBe(vikram.id);
    expect(n.transactions.filter((t) => t.folderId === a.id).map((t) => t.id)).toEqual(['lent']);
    expect(derive(n).accounts).toEqual(derive({ ...S, transactions: [lent, ...S.transactions] }).accounts);
  });
  it('moves a folder its own company never used', () => {
    const f = { ...vikram, id: 'x', name: 'Only Here', companyId: 'comp-2' };
    const n = linkFolders(old({ folders: [...S.folders, f], transactions: [{ ...lent, party: 'Only Here', folderId: 'x' }, ...S.transactions] }));
    expect(n.folders.filter((x) => x.name === 'Only Here').map((x) => [x.id, x.companyId])).toEqual([['x', 'comp-1']]);
  });
  it('runs once', () => {
    const n = linkFolders(old({}));
    expect(linkFolders(n)).toBe(n);
  });
  it('offers and matches only the names of the company', () => {
    const all = (c: string) => Object.values(partyGroups(S, 'employee', c)).flat();
    expect(all('comp-1').every((f) => f.companyId === 'comp-1')).toBe(true);
    expect(all('comp-1').some((f) => f.name === vikram.name)).toBe(false);
    expect(all('comp-3').some((f) => f.name === vikram.name)).toBe(true);
    expect(folderInUse(S, vikram)).toBe(true);
    const labs = S.folders.find((f) => f.companyId === 'comp-2' && !findFolder(S.folders, f.name, 'comp-1'))!;
    expect(suggest(S, `NEFT/${labs.name}/X`, 'out', 'acc-hdfc').party).toBe('');
    expect(suggest(S, `NEFT/${labs.name}/X`, 'out', 'acc-sbi').party).toBe(labs.name);
  });
  it('offers only the loans of the account company, plus the one already chosen', () => {
    const other = S.employeeLoans.find((l) => l.companyId === 'comp-2' && l.status === 'Active')!;
    const ids = (keep?: string) => targetsFor(S, 'employee-back', 'acc-hdfc', keep).map((x) => x.id);
    expect(ids()).not.toContain(other.id);
    expect(ids(other.id)).toContain(other.id);
  });
});
