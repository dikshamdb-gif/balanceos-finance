/**
 * Who may take money out. The partner list and the team are kept apart, because a partner need not have a login.
 * A team member goes by their team role, anyone else by the role chosen for them. The role needs the Withdrawals
 * permission, which Settings shows in both Withdrawal Policy and Role Permissions.
 */
import type { AppState, PartnerProfile, RolePermissionMatrix } from '../types/finance';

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
export const activePartners = (s: People) => s.partners.filter((p) => !barredRole(s, p));

/** Why the signed-in person can not record a withdrawal for this partner. Undefined means they can. */
export function drawRefusal(s: People, p: PartnerProfile): string | undefined {
  const role = barredRole(s, p);
  if (role) return `${p.name} is ${role}, a role that can not withdraw`;
  if (!allows(s, s.currentUser.role, 'settings') && member(s, p)?.email.toLowerCase() !== s.currentUser.email.toLowerCase()) return 'You can record only your own withdrawal';
  return undefined;
}
export const drawable = (s: People) => s.partners.filter((p) => !drawRefusal(s, p));
