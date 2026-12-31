import type { AppState, FolderItem, TagItem, Transaction } from '../types/finance';

/** Who a name field asks for. Every name in the app is a folder; the kind decides which come first. */
export type PartyKind = 'client' | 'vendor' | 'employee' | 'party';

export const EMPLOYEE_TAG: TagItem = { id: 'tag-employee', seq: 6, name: 'Employee', description: 'Team members with loans and advances', color: 'purple', active: true };

export const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
/** A folder belongs to one company. The same name in two companies is two folders. */
export const findFolder = (folders: FolderItem[], name: string, companyId: string) => (name.trim() ? folders.find((f) => f.companyId === companyId && same(f.name, name)) : undefined);

type Named = Pick<AppState, 'transactions' | 'invoices' | 'employeeLoans' | 'facilities'>;
/** Every name in the books with the company it is used in. Entries point at their folder; the rest is matched by name. */
const usesOf = (s: Named): Array<{ folderId?: string; name: string; companyId: string }> => [
  ...s.transactions.filter((t) => t.folderId).map((t) => ({ folderId: t.folderId, name: t.party, companyId: t.companyId })),
  ...s.transactions.filter((t) => t.paidById).map((t) => ({ folderId: t.paidById, name: '', companyId: t.companyId })),
  ...s.invoices.map((i) => ({ name: i.client, companyId: i.companyId })),
  ...s.employeeLoans.map((l) => ({ name: l.employeeName, companyId: l.companyId })),
  ...s.facilities.filter((f) => f.nature !== 'Inter-Company').map((f) => ({ name: f.partyName, companyId: f.companyId })),
];
export const folderInUse = (s: Named, f: FolderItem) => usesOf(s).some((u) => (u.folderId ? u.folderId === f.id : u.companyId === f.companyId && same(u.name, f.name)));

const TAG: Partial<Record<PartyKind, [id: string, name: RegExp]>> = { client: ['tag-client', /^clients?$/i], employee: ['tag-employee', /^(employees?|staff|team)$/i] };
export const tagFor = (tags: TagItem[], kind: PartyKind): string => {
  const t = TAG[kind];
  return (t && (tags.find((x) => x.id === t[0]) || tags.find((x) => t[1].test(x.name)))?.id) || '';
};

/** One company's folders for a name field: `main` fits the kind, `other` is the rest. */
export function partyGroups(s: Pick<AppState, 'folders' | 'tags' | 'invoices' | 'employeeLoans'>, kind: PartyKind, companyId: string): { main: FolderItem[]; other: FolderItem[] } {
  const all = s.folders.filter((f) => f.companyId === companyId).sort((a, b) => a.name.localeCompare(b.name));
  if (kind === 'party') return { main: all, other: [] };
  const names = (list: string[]) => new Set(list.map((n) => n.trim().toLowerCase()));
  const clients = names(s.invoices.filter((i) => i.companyId === companyId).map((i) => i.client));
  const staff = names(s.employeeLoans.filter((l) => l.companyId === companyId).map((l) => l.employeeName));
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
function openFolders(s: AppState): AppState {
  if (s.organization.foldersLinked) return s;
  const tags = tagFor(s.tags, 'employee') ? s.tags : [...s.tags, EMPLOYEE_TAG];
  const folders = [...s.folders];
  const open = (name: string, companyId: string, kind: PartyKind, description = ''): string | undefined => {
    if (!name.trim()) return undefined;
    const known = findFolder(folders, name, companyId);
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

/**
 * Runs once per workspace: folders used to be shared between companies. Each entry now goes to a folder of its own company.
 * A folder its own company never used simply moves to the company that does; otherwise the other company gets its own copy.
 */
function splitFolders(s: AppState): AppState {
  if (s.organization.foldersPerCompany) return s;
  let folders = [...s.folders];
  const real = new Set(s.companies.map((c) => c.id));
  const moved = new Map<string, string>();
  const homeFor = (src: FolderItem, companyId: string): string => {
    const now = folders.find((f) => f.id === src.id) || src;
    if (now.companyId === companyId || !real.has(companyId)) return now.id;
    const known = findFolder(folders, now.name, companyId);
    if (known) return known.id;
    if (!folderInUse({ ...s, transactions: s.transactions.filter((t) => t.companyId === now.companyId) }, now) && !moved.has(now.id)) {
      moved.set(now.id, companyId);
      folders = folders.map((f) => (f.id === now.id ? { ...f, companyId } : f));
      return now.id;
    }
    const id = `${now.id}-${companyId}`;
    folders.push({ ...now, id, companyId, seq: folders.length + 1 });
    return id;
  };
  const transactions = s.transactions.map((t): Transaction => {
    const src = t.folderId ? s.folders.find((f) => f.id === t.folderId) : undefined;
    const folderId = src && homeFor(src, t.companyId);
    return folderId && folderId !== t.folderId ? { ...t, folderId } : t;
  });
  for (const u of usesOf(s)) {
    if (u.folderId || findFolder(folders, u.name, u.companyId)) continue;
    const src = folders.find((f) => same(f.name, u.name));
    if (src) homeFor(src, u.companyId);
  }
  return { ...s, folders, transactions, organization: { ...s.organization, foldersPerCompany: true } };
}

export const linkFolders = (s: AppState): AppState => splitFolders(openFolders(s));
