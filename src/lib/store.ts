import type { AppState } from '../types/finance';
import type { Db, DbQuerySnapshot } from './platform';

export const COLLECTIONS = [
  'companies',
  'accounts',
  'transactions',
  'invoices',
  'facilities',
  'employeeLoans',
  'partners',
  'withdrawals',
  'tags',
  'folders',
  'users',
  'roles',
  'notifications',
  'notificationPreferences',
  'auditLogs',
] as const;
export type CollectionName = (typeof COLLECTIONS)[number];

export const SETTINGS = ['organization', 'invoiceSettings', 'withdrawalPolicy', 'loanPolicy'] as const;

/** Worked out by derive(); never written to storage. */
const DERIVED: Partial<Record<CollectionName, string[]>> = {
  accounts: ['balance'],
  invoices: ['paidAmount', 'status'],
  facilities: ['settledAmount', 'status', 'events'],
  employeeLoans: ['recoveredAmount', 'status', 'events'],
};

export type Doc = Record<string, unknown>;
export type Op = { path: string; body: Doc | null };

function clean(name: CollectionName, item: object): Doc {
  const body = JSON.parse(JSON.stringify(item)) as Doc;
  for (const key of DERIVED[name] || []) delete body[key];
  return body;
}

export type Workspace = Pick<AppState, CollectionName | (typeof SETTINGS)[number]>;

export function toWorkspace(s: AppState): Workspace {
  const out: Record<string, unknown> = {};
  for (const name of COLLECTIONS) out[name] = (s[name] as object[]).map((x) => clean(name, x));
  for (const key of SETTINGS) out[key] = JSON.parse(JSON.stringify(s[key]));
  return out as unknown as Workspace;
}

/** The smallest set of document writes that turns prev into next. */
export function diff(prev: AppState | null, next: AppState): Op[] {
  const ops: Op[] = [];
  for (const key of SETTINGS) {
    if (prev && prev[key] === next[key]) continue;
    const body = JSON.stringify(next[key]);
    if (!prev || JSON.stringify(prev[key]) !== body) ops.push({ path: `settings/${key}`, body: JSON.parse(body) });
  }
  for (const name of COLLECTIONS) {
    const before = new Map(((prev?.[name] || []) as Array<{ id: string }>).map((x) => [x.id, x]));
    for (const item of next[name] as Array<{ id: string }>) {
      const old = before.get(item.id);
      before.delete(item.id);
      if (old === item) continue;
      const body = clean(name, item);
      if (!old || JSON.stringify(clean(name, old)) !== JSON.stringify(body)) ops.push({ path: `${name}/${item.id}`, body });
    }
    for (const id of before.keys()) ops.push({ path: `${name}/${id}`, body: null });
  }
  return ops;
}

export type SyncState = 'saved' | 'saving' | 'error';

interface CloudEvents {
  /** A complete picture of the stored workspace, with unsent local edits laid on top. */
  onData(data: Record<string, Doc[]>): void;
  onReady(): void;
  onSync(state: SyncState): void;
  onRefused(): void;
  onLost(): void;
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Live two-way link to the shared database: one document per record, one write at a time per document. */
export class CloudStore {
  private snaps: Record<string, Doc[]> = {};
  private confirmed = new Set<string>();
  private pending = new Map<string, Doc | null>();
  private busy = new Set<string>();
  private failed = false;
  private ready = false;
  private stops: Array<() => void> = [];
  private closed = false;

  constructor(private db: Db, private ev: CloudEvents) {}

  start() {
    const names = [...COLLECTIONS, 'settings'];
    for (const name of names) {
      this.stops.push(
        this.db
          .collection(name)
          .limit(1000)
          .onSnapshot(
            (snap: DbQuerySnapshot) => {
              this.snaps[name] = snap.docs.map((d) => ({ ...(d.data() || {}), id: d.id }));
              if (!snap.metadata.fromCache) this.confirmed.add(name);
              if (!this.ready && names.every((n) => this.confirmed.has(n))) {
                this.ready = true;
                this.emit();
                this.ev.onReady();
              } else if (this.ready) this.emit();
            },
            () => this.ev.onLost()
          )
      );
    }
  }

  stop() {
    this.closed = true;
    this.stops.forEach((f) => f());
  }

  private emit() {
    const data: Record<string, Doc[]> = {};
    for (const [name, docs] of Object.entries(this.snaps)) {
      const map = new Map(docs.map((d) => [d.id as string, d]));
      for (const [path, body] of this.pending) {
        const cut = path.indexOf('/');
        if (path.slice(0, cut) !== name) continue;
        const id = path.slice(cut + 1);
        if (body) map.set(id, { ...body, id });
        else map.delete(id);
      }
      data[name] = [...map.values()];
    }
    this.ev.onData(data);
  }

  push(ops: Op[]) {
    for (const op of ops) this.pending.set(op.path, op.body);
    if (ops.length) this.pump();
  }

  retry() {
    this.failed = false;
    this.pump();
  }

  private pump() {
    if (this.closed || this.failed) return;
    this.ev.onSync(this.pending.size || this.busy.size ? 'saving' : 'saved');
    for (const path of this.pending.keys()) {
      if (this.busy.size >= 4) break;
      if (!this.busy.has(path)) void this.write(path);
    }
  }

  private async write(path: string) {
    const body = this.pending.get(path)!;
    this.busy.add(path);
    for (let attempt = 0; ; attempt += 1) {
      try {
        const ref = this.db.doc(path);
        await (body ? ref.set(body) : ref.delete());
        // Keep it pending if it changed again while this write was under way.
        if (this.pending.get(path) === body) this.pending.delete(path);
        break;
      } catch (e) {
        const code = (e as { code?: string })?.code || 'unavailable';
        if (code === 'invalid_argument' || code === 'transform_error') {
          this.pending.delete(path);
          this.emit();
          this.ev.onRefused();
          break;
        }
        if (attempt >= 5 || code === 'quota_exceeded' || code === 'revoked') {
          this.failed = true;
          this.ev.onSync('error');
          break;
        }
        await wait(400 * 2 ** attempt + Math.random() * 300);
      }
    }
    this.busy.delete(path);
    this.pump();
  }
}
