/**
 * Who may take money out. The partner list and the team are kept apart, because a partner need not have a login.
 * When a partner is in the team, their role decides: one without the Withdrawals permission is not a partner here.
 */
import type { AppState, PartnerProfile } from '../types/finance';

type People = Pick<AppState, 'partners' | 'users' | 'roles' | 'currentUser'>;
const clean = (x: string) => x.trim().toLowerCase();
const allows = (s: People, role: string, key: 'withdrawals' | 'settings') => Boolean(s.roles.find((r) => r.name === role)?.permissions[key]);

/** The team member this partner is: by email, or by name when no email was given. */
const member = (s: People, p: Pick<PartnerProfile, 'name' | 'email'>) => s.users.find((u) => (clean(p.email) ? clean(u.email) === clean(p.email) : clean(u.name) === clean(p.name)));
/** The role that keeps this person from being a partner, if there is one. */
export const barredRole = (s: People, p: Pick<PartnerProfile, 'name' | 'email'>) => {
  const u = member(s, p);
  return u && !allows(s, u.role, 'withdrawals') ? u.role : undefined;
};
export const activePartners = (s: People) => s.partners.filter((p) => !barredRole(s, p));

/** Why the signed-in person can not record a withdrawal for this partner. Undefined means they can. */
export function drawRefusal(s: People, p: PartnerProfile): string | undefined {
  const role = barredRole(s, p);
  if (role) return `${p.name} is ${role} in the team. Only a Founder or Partner can withdraw`;
  if (!allows(s, s.currentUser.role, 'settings') && member(s, p)?.email.toLowerCase() !== s.currentUser.email.toLowerCase()) return 'You can record only your own withdrawal';
  return undefined;
}
export const drawable = (s: People) => s.partners.filter((p) => !drawRefusal(s, p));
