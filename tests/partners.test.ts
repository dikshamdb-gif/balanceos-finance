import { describe, expect, it } from 'vitest';
import { INITIAL_STATE as S } from '../src/data/seedData';
import { targetsFor } from '../src/lib/categorize';
import { activePartners, barredRole, drawRefusal, drawable, drawingRoles } from '../src/lib/partners';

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
  it('accepts a partner without a login', () => {
    const s = { ...S, partners: [...S.partners, { ...by('Kabir Kapoor'), id: 'x', name: 'Neha', email: '' }] };
    expect(names(drawable(s))).toEqual(['Arjun Mehta', 'Kabir Kapoor', 'Neha']);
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
});
