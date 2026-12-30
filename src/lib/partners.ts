/**
 * Who may take money out. A partner with an email is also in the team, whichever screen they were added on, so they
 * can sign in and withdraw for themselves. One who is not in the team (saved before emails were required, or whose
 * access was removed) stays listed, but no withdrawal can be recorded for them.
 * A team member goes by their team role, anyone else by the role chosen for them. The role needs the Withdrawals
 * permission, which Settings shows in both Withdrawal Policy and Role Permissions.
 */
import type { AppState, PartnerProfile, RolePermissionMatrix } from '../types/finance';
import { uid } from '../utils/format';

type Who = Pick<PartnerProfile, 'name' | 'email' | 'roleTitle'>;
type People = Pick<AppState, 'partners' | 'users' | 'roles' | 'currentUser'>;
const clean = (x: string) => x.trim().toLowerCase();
const allows = (s: People, role: string, key: 'withdrawals' | 'settings') => Boolean(s.roles.find((r) => r.name === role)?.permissions[key]);

/** The team member this partner is: by email, or by name when no email was given. */
export const member = (s: People, p: Pick<PartnerProfile, 'name' | 'email'>) => s.users.find((u) => (clean(p.email) ? clean(u.email) === clean(p.email) : clean(u.name) === clean(p.name)));
export const roleOf = (s: People, p: Who) => member(s, p)?.role || p.roleTitle;
/** The role that keeps this person from being a partner, if there is one. */
export const barredRole = (s: People, p: Who) => {
  const name = roleOf(s, p);
  const role = s.roles.find((r) => r.name === name);
  return role && !role.permissions.withdrawals ? name : undefined;
};
export const drawingRoles = (s: { roles: RolePermissionMatrix[] }) => s.roles.filter((r) => r.permissions.withdrawals);
export const activePartners = (s: People) => s.partners.filter((p) => !p.removed && !barredRole(s, p));

/** Why the signed-in person can not record a withdrawal for this partner. Undefined means they can. */
export function drawRefusal(s: People, p: PartnerProfile): string | undefined {
  if (p.removed) return `${p.name} is no longer a partner`;
  const role = barredRole(s, p);
  if (role) return `${p.name} is ${role}, a role that can not withdraw`;
  if (!member(s, p)) return `${p.name} is not in Users & Access. Open the partner in Withdrawals and add their email first`;
  if (!allows(s, s.currentUser.role, 'settings') && member(s, p)?.email.toLowerCase() !== s.currentUser.email.toLowerCase()) return 'You can record only your own withdrawal';
  return undefined;
}
export const drawable = (s: People) => s.partners.filter((p) => !drawRefusal(s, p));

/** Puts a partner in the team as well. */
export function withLogin(s: AppState, p: Who): AppState {
  const email = clean(p.email);
  if (!email || s.users.some((u) => clean(u.email) === email)) return s;
  return { ...s, users: [...s.users, { id: uid('usr'), name: p.name.trim(), email, phone: '', role: p.roleTitle, companyScope: 'all', status: 'Invited', twoFactorEnabled: false, seq: Date.now() }] };
}
/** Makes a team member whose role can withdraw a partner as well. A Founder / Admin is made one only by hand. */
export function withPartner(s: AppState, email: string): AppState {
  const u = s.users.find((x) => clean(x.email) === clean(email));
  if (!u || !allows(s, u.role, 'withdrawals')) return s;
  const p = s.partners.find((x) => member(s, x)?.id === u.id);
  if (p) return clean(p.email) && !p.removed ? s : { ...s, partners: s.partners.map((x) => (x.id === p.id ? { ...x, email: u.email, roleTitle: u.role, removed: undefined } : x)) };
  if (allows(s, u.role, 'settings')) return s;
  const limit = s.withdrawalPolicy.globalMonthlyLimit;
  return { ...s, partners: [...s.partners, { id: uid('part'), name: u.name, email: u.email, roleTitle: u.role, monthlyLimit: limit, annualLimit: limit * 12, seq: Date.now() }] };
}
/** The same for everyone whose role was allowed to withdraw just now. */
export const withRolePartners = (was: AppState, next: AppState) =>
  next.users.filter((u) => allows(next, u.role, 'withdrawals') && !allows(was, u.role, 'withdrawals')).reduce((s, u) => withPartner(s, u.email), next);
/** Takes partners off the list. Old withdrawals moved real money, so a partner who has any keeps a hidden record that names them. */
export function dropPartners(s: AppState, gone: (p: PartnerProfile) => boolean): AppState {
  const used = (p: PartnerProfile) => s.withdrawals.some((w) => w.partnerId === p.id);
  return { ...s, partners: s.partners.filter((p) => !gone(p) || used(p)).map((p) => (gone(p) ? { ...p, removed: true } : p)) };
}
export const hasWaiting = (s: AppState, gone: (p: PartnerProfile) => boolean) => s.withdrawals.some((w) => w.status === 'Pending Approval' && s.partners.some((p) => p.id === w.partnerId && gone(p)));
