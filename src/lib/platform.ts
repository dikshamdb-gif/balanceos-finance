/** Everything the page asks its host for: saving files, storing attachments. Falls back to plain browser features in local development. */
export interface DbSnapshot {
  id: string;
  exists: boolean;
  data(): Record<string, unknown> | undefined;
  metadata: { fromCache: boolean; hasPendingWrites: boolean };
}
export interface DbQuerySnapshot {
  docs: DbSnapshot[];
  metadata: { fromCache: boolean; hasPendingWrites: boolean };
}
export interface Db {
  doc(path: string): { set(data: Record<string, unknown>): Promise<void>; delete(): Promise<void> };
  collection(path: string): {
    limit(n: number): { onSnapshot(next: (s: DbQuerySnapshot) => void, error?: (e: { code: string }) => void): () => void };
  };
}
interface Assets {
  upload(blob: Blob, options?: { type?: string }): Promise<{ id: string; url: string }>;
}
interface Downloads {
  save(req: { filename: string; data: string | Blob }): Promise<{ status: string }>;
}
interface UserCap {
  can(name: string): Promise<boolean | null>;
}
interface Host {
  use(name: 'db'): Promise<Db | null>;
  use(name: 'assets'): Promise<Assets | null>;
  use(name: 'downloads'): Promise<Downloads | null>;
  use(name: 'user'): Promise<UserCap | null>;
}

const host = (): Host | null => {
  const c = (window as unknown as { claude?: Host }).claude;
  return c && typeof c.use === 'function' ? c : null;
};

export const isHosted = () => host() !== null;
export const useDb = async (): Promise<Db | null> => (await host()?.use('db')) ?? null;

export async function canWrite(): Promise<boolean> {
  const user = await host()?.use('user');
  return (await user?.can('data.write')) !== false;
}

export type SaveOutcome = 'saved' | 'declined' | 'unavailable';

/** Offers a generated file to the person. Call it from a click. */
export async function saveFile(filename: string, data: string | Blob): Promise<SaveOutcome> {
  const h = host();
  if (h) {
    const downloads = await h.use('downloads');
    if (!downloads) return 'unavailable';
    try {
      await downloads.save({ filename, data });
      return 'saved';
    } catch (e) {
      const code = (e as { code?: string })?.code;
      return code === 'declined' || code === 'rate_limited' ? 'declined' : 'unavailable';
    }
  }
  const url = URL.createObjectURL(data instanceof Blob ? data : new Blob([data]));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return 'saved';
}

const TYPES: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  gif: 'image/gif',
  pdf: 'application/pdf',
  csv: 'text/csv',
  txt: 'text/plain',
};
export const ATTACHMENT_ACCEPT = Object.keys(TYPES).map((x) => `.${x}`).join(',');

const FILE_KEY = 'balanceos_file_';
const LOCAL_LIMIT = 700 * 1024;

/** Phone photos are several MB; a bill stays readable at 1400 px. */
async function shrinkImage(file: File): Promise<Blob> {
  if (!/\.(png|jpe?g|webp)$/i.test(file.name) || file.size < 150 * 1024) return file;
  try {
    const bmp = await createImageBitmap(file);
    const k = Math.min(1, 1400 / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas');
    c.width = Math.round(bmp.width * k);
    c.height = Math.round(bmp.height * k);
    const g = c.getContext('2d');
    if (!g) return file;
    g.fillStyle = '#fff';
    g.fillRect(0, 0, c.width, c.height);
    g.drawImage(bmp, 0, 0, c.width, c.height);
    return await new Promise((done) => c.toBlob((b) => done(b || file), 'image/jpeg', 0.7));
  } catch {
    return file;
  }
}

async function keepLocally(file: File): Promise<{ id: string } | { error: string }> {
  const small = await shrinkImage(file);
  if (small.size > LOCAL_LIMIT) return { error: 'File is too large to keep in this browser (limit 700 KB for PDFs)' };
  const url = await new Promise<string>((done, fail) => {
    const r = new FileReader();
    r.onload = () => done(String(r.result));
    r.onerror = () => fail(r.error);
    r.readAsDataURL(small);
  });
  const id = `local-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  try {
    localStorage.setItem(FILE_KEY + id, url);
  } catch {
    return { error: 'Browser storage is full. Remove an old attachment first.' };
  }
  return { id };
}

export async function uploadAttachment(file: File): Promise<{ id: string } | { error: string }> {
  const type = TYPES[file.name.split('.').pop()?.toLowerCase() || ''];
  if (!type) return { error: 'Only images, PDF, CSV or text files can be attached' };
  if (file.size > 10 * 1024 * 1024) return { error: 'File is larger than 10 MB' };
  if (file.size === 0) return { error: 'File is empty' };
  if (!isHosted()) return keepLocally(file);
  const assets = await host()?.use('assets');
  if (!assets) return { error: 'Attachments can not be stored in this view' };
  try {
    return { id: (await assets.upload(file, { type })).id };
  } catch (e) {
    return { error: (e as { message?: string })?.message || 'Upload failed. Please try again.' };
  }
}
export const attachmentUrl = (id: string) => {
  if (!id.startsWith('local-')) return `/_blob/${encodeURIComponent(id)}`;
  try {
    return localStorage.getItem(FILE_KEY + id) || '';
  } catch {
    return '';
  }
};

/* ---------- Backup of the browser copy ---------- */
export function readBackup(): string {
  const out: Record<string, string> = {};
  for (let i = 0; i < localStorage.length; i += 1) {
    const k = localStorage.key(i);
    if (k?.startsWith('balanceos_')) out[k] = localStorage.getItem(k) || '';
  }
  return JSON.stringify({ app: 'balanceos', savedAt: new Date().toISOString(), data: out });
}
/** Puts a backup back. Returns what went wrong, or null. The old data stays if anything fails. */
export function restoreBackup(text: string): string | null {
  let data: Record<string, string>;
  try {
    const j = JSON.parse(text) as { app?: string; data?: Record<string, string> };
    if (j.app !== 'balanceos' || !j.data?.balanceos_workspace_v4) return 'This is not a BalanceOS backup file';
    JSON.parse(j.data.balanceos_workspace_v4);
    data = j.data;
  } catch {
    return 'This is not a BalanceOS backup file';
  }
  const old = JSON.parse(readBackup()).data as Record<string, string>;
  const put = (x: Record<string, string>) => {
    Object.keys(JSON.parse(readBackup()).data).forEach((k) => localStorage.removeItem(k));
    Object.entries(x).forEach(([k, v]) => k.startsWith('balanceos_') && localStorage.setItem(k, v));
  };
  try {
    put(data);
    return null;
  } catch {
    put(old);
    return 'Browser storage is full, so the backup could not be restored';
  }
}
