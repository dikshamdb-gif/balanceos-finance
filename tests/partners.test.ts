import { describe, expect, it } from 'vitest';
import { INITIAL_STATE as S } from '../src/data/seedData';
import { targetsFor } from '../src/lib/categorize';
import { activePartners, barredRole, drawRefusal, drawable, dropPartners, drawingRoles, withLogin, withPartner, withRolePartners } from '../src/lib/partners';

const by = (n: string) => S.partners.find((p) => p.name === n)!;
const as = (email: string) => {
  const u = S.users.find((x) => x.email === email)!;
  return { ...S, currentUser: { ...S.currentUser, name: u.name, email: u.email, role: u.role } };
};
const names = (l: Array<{ name: string }>) => l.map((p) => p.name);

describe('who may withdraw', () => {
  it('leaves out a team member whose role has no withdrawals', () => {
    expect(names(activePartners(S))).toEqual(['Arjun Mehta', 'Kabir Kapoor']);
    expect(barredRole(S, by('Priya Nair'))).toBe('Finance Manager');
    expect(drawRefusal(S, by('Priya Nair'))).toContain('Finance Manager');
    expect(barredRole(S, { name: ' priya nair', email: '', roleTitle: 'Partner' })).toBe('Finance Manager');
  });
  it('brings them back when the role changes', () => {
    const s = { ...S, users: S.users.map((u) => (u.name === 'Priya Nair' ? { ...u, role: 'Partner' } : u)) };
    expect(names(activePartners(s))).toContain('Priya Nair');
  });
  it('records nothing for a partner who is not in the team', () => {
    const neha = { ...by('Kabir Kapoor'), id: 'x', name: 'Neha', email: '' };
    const s = { ...S, partners: [...S.partners, neha] };
    expect(names(activePartners(s))).toContain('Neha');
    expect(names(drawable(s))).toEqual(['Arjun Mehta', 'Kabir Kapoor']);
    expect(drawRefusal(s, neha)).toContain('not in Users');
    const fixed = withLogin(s, { ...neha, email: 'neha@x.in', roleTitle: 'Partner' });
    expect(drawRefusal(fixed, { ...neha, email: 'neha@x.in' })).toBeUndefined();
  });
  it('drops a removed partner everywhere, and brings them back when invited again', () => {
    const s = { ...S, partners: S.partners.map((p) => (p.name === 'Kabir Kapoor' ? { ...p, removed: true } : p)) };
    expect(names(activePartners(s))).toEqual(['Arjun Mehta']);
    expect(names(drawable(s))).toEqual(['Arjun Mehta']);
    const back = withPartner(s, 'kabir@madbrains.in');
    expect(back.partners).toHaveLength(3);
    expect(names(activePartners(back))).toContain('Kabir Kapoor');
  });
  it('forgets a partner without withdrawals, and keeps the name of one with them', () => {
    const s = { ...S, partners: [...S.partners, { ...by('Kabir Kapoor'), id: 'x', name: 'Neha', email: 'neha@x.in' }] };
    const after = dropPartners(s, (p) => p.name === 'Neha' || p.name === 'Kabir Kapoor');
    expect(names(after.partners)).toEqual(['Arjun Mehta', 'Priya Nair', 'Kabir Kapoor']);
    expect(names(activePartners(after))).toEqual(['Arjun Mehta']);
    expect(after.withdrawals).toBe(s.withdrawals);
  });
  it('uses the chosen role for a partner without a login', () => {
    const neha = { name: 'Neha', email: '', roleTitle: 'Accountant' };
    expect(barredRole(S, neha)).toBe('Accountant');
    const roles = S.roles.map((r) => (r.name === 'Accountant' ? { ...r, permissions: { ...r.permissions, withdrawals: true } } : r));
    expect(barredRole({ ...S, roles }, neha)).toBeUndefined();
    expect(drawingRoles({ roles }).map((r) => r.name)).toEqual(['Founder • Admin', 'Partner', 'Accountant']);
  });
  it('lets a partner record only their own, and a founder everyone', () => {
    expect(names(drawable(as('kabir@madbrains.in')))).toEqual(['Kabir Kapoor']);
    expect(names(drawable(S))).toEqual(['Arjun Mehta', 'Kabir Kapoor']);
  });
  it('offers the same people in bank entries, plus the one already booked', () => {
    expect(names(targetsFor(S, 'withdraw', 'acc-hdfc'))).toEqual(['Arjun Mehta', 'Kabir Kapoor']);
    expect(names(targetsFor(S, 'withdraw', 'acc-hdfc', 'part-priya'))).toContain('Priya Nair');
  });
  it('gives a partner with an email a login, once', () => {
    const p = { name: 'Diksha', email: 'Diksha@x.in', roleTitle: 'Partner' };
    const s = withLogin(S, p);
    expect(s.users.at(-1)).toMatchObject({ name: 'Diksha', email: 'diksha@x.in', role: 'Partner', status: 'Invited' });
    expect(withLogin(s, p)).toBe(s);
    expect(withLogin(S, { ...p, email: '' })).toBe(S);
  });
  it('makes an invited partner a partner, joining a record without an email', () => {
    const user = { ...S.users[2], id: 'u9', name: 'Diksha', email: 'diksha@x.in' };
    const s = { ...S, users: [...S.users, user] };
    expect(names(withPartner(s, user.email).partners)).toContain('Diksha');
    const old = { ...s, partners: [...S.partners, { ...S.partners[2], id: 'd', name: 'Diksha', email: '' }] };
    const joined = withPartner(old, user.email).partners;
    expect(joined).toHaveLength(4);
    expect(joined[3]).toMatchObject({ id: 'd', email: 'diksha@x.in' });
    expect(withPartner(S, 'priya@madbrains.in')).toBe(S);
  });
  it('adds the people of a role that is allowed later', () => {
    const was = { ...S, partners: [] };
    const roles = S.roles.map((r) => (r.name === 'Finance Manager' ? { ...r, permissions: { ...r.permissions, withdrawals: true } } : r));
    expect(names(withRolePartners(was, { ...was, roles }).partners)).toEqual(['Priya Nair']);
  });
});
