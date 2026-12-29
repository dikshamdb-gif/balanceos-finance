import type { AppState, FolderItem, TagItem, Transaction } from '../types/finance';

/** Who a name field asks for. Every name in the app is a folder; the kind decides which come first. */
export type PartyKind = 'client' | 'vendor' | 'employee' | 'party';

export const EMPLOYEE_TAG: TagItem = { id: 'tag-employee', seq: 6, name: 'Employee', description: 'Team members with loans and advances', color: 'purple', active: true };

export const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
export const findFolder = (folders: FolderItem[], name: string) => (name.trim() ? folders.find((f) => same(f.name, name)) : undefined);

const TAG: Partial<Record<PartyKind, [id: string, name: RegExp]>> = { client: ['tag-client', /^clients?$/i], employee: ['tag-employee', /^(employees?|staff|team)$/i] };
export const tagFor = (tags: TagItem[], kind: PartyKind): string => {
  const t = TAG[kind];
  return (t && (tags.find((x) => x.id === t[0]) || tags.find((x) => t[1].test(x.name)))?.id) || '';
};

/** Folders for a name field: `main` fits the kind, `other` is the rest. */
export function partyGroups(s: Pick<AppState, 'folders' | 'tags' | 'invoices' | 'employeeLoans'>, kind: PartyKind): { main: FolderItem[]; other: FolderItem[] } {
  const all = [...s.folders].sort((a, b) => a.name.localeCompare(b.name));
  if (kind === 'party') return { main: all, other: [] };
  const names = (list: string[]) => new Set(list.map((n) => n.trim().toLowerCase()));
  const clients = names(s.invoices.map((i) => i.client));
  const staff = names(s.employeeLoans.map((l) => l.employeeName));
  const [clientTag, staffTag] = [tagFor(s.tags, 'client'), tagFor(s.tags, 'employee')];
  const isStaff = (f: FolderItem) => (staffTag && f.tagId === staffTag) || staff.has(f.name.toLowerCase());
  const isClient = (f: FolderItem) => (clientTag && f.tagId === clientTag) || clients.has(f.name.toLowerCase());
  const fits = (f: FolderItem) => Boolean(kind === 'employee' ? isStaff(f) : kind === 'client' ? isClient(f) : !isStaff(f) && !isClient(f));
  return { main: all.filter(fits), other: all.filter((f) => !fits(f)) };
}

/**
 * Runs once per workspace: books kept before every name had to be a folder get the missing ones,
 * so existing employees, clients and lenders can still be picked.
 */
export function linkFolders(s: AppState): AppState {
  if (s.organization.foldersLinked) return s;
  const tags = tagFor(s.tags, 'employee') ? s.tags : [...s.tags, EMPLOYEE_TAG];
  const folders = [...s.folders];
  const open = (name: string, companyId: string, kind: PartyKind, description = ''): string | undefined => {
    if (!name.trim()) return undefined;
    const known = findFolder(folders, name);
    if (known) return known.id;
    const base = `fol-${name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
    const id = folders.some((f) => f.id === base) ? `${base}-${folders.length}` : base;
    folders.push({ id, name: name.trim(), tagId: tagFor(tags, kind), description, companyId, seq: folders.length + 1 });
    return id;
  };
  for (const i of s.invoices) open(i.client, i.companyId, 'client');
  for (const l of s.employeeLoans) open(l.employeeName, l.companyId, 'employee', l.department);
  const transactions = s.transactions.map((t): Transaction => {
    if (t.folderId || t.incomplete) return t;
    const kind: PartyKind | null = t.type === 'Income' ? 'client' : t.type === 'Employee Loan' ? 'employee' : t.type === 'Expense' || t.type === 'Borrow' || t.type === 'Lend' ? 'party' : null;
    const folderId = kind && open(t.party, t.companyId, kind);
    return folderId ? { ...t, folderId } : t;
  });
  return { ...s, tags, folders, transactions, organization: { ...s.organization, foldersLinked: true } };
}
