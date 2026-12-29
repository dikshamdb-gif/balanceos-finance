/** Sign-in passwords for this browser. Only a salted hash is kept, never the password. */
const KEY = 'balanceos_auth_v1';
type Stored = Record<string, { salt: string; hash: string }>;

const read = (): Stored => {
  try {
    return JSON.parse(localStorage.getItem(KEY) || '{}') as Stored;
  } catch {
    return {};
  }
};
const hex = (b: ArrayBuffer | Uint8Array) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');

async function hashOf(password: string, salt: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode(salt), iterations: 210000 }, key, 256));
}

export const strongPassword = (p: string) => p.length >= 8 && /\d/.test(p) && /[^A-Za-z0-9]/.test(p);
export const hasPassword = (email: string) => Boolean(read()[email.trim().toLowerCase()]);

export async function checkPassword(email: string, password: string): Promise<boolean> {
  const x = read()[email.trim().toLowerCase()];
  return Boolean(x) && (await hashOf(password, x.salt)) === x.hash;
}
export async function setPassword(email: string, password: string): Promise<boolean> {
  try {
    const salt = hex(crypto.getRandomValues(new Uint8Array(16)));
    localStorage.setItem(KEY, JSON.stringify({ ...read(), [email.trim().toLowerCase()]: { salt, hash: await hashOf(password, salt) } }));
    return true;
  } catch {
    return false;
  }
}
