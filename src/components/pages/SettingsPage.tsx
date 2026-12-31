import React, { useState } from 'react';
import { Plus } from 'lucide-react';
import { ADMIN_ROLE_ID, useFinance, type PermissionKey } from '../../context/FinanceContext';
import { activePartners, drawingRoles, member, roleOf } from '../../lib/partners';
import type { Company, RolePermissionMatrix, UserItem } from '../../types/finance';
import { formatDateTime } from '../../utils/format';
import { CompanyFields, checkCompany, emptyCompany, type CompanyDraft } from '../forms/CompanyFields';
import { Badge, toneForStatus } from '../ui/Badge';
import { Icon } from '../ui/Icon';
import { EmptyState, Field, FilterSelect, FormFoot, PageHead, Pager, PagedTable, SearchBox, Table, Toggle, Two, card, linkBtn, plainBtn, primaryBtn, rowBtn, useConfirm, useExport, usePaged } from '../ui/Kit';
import { Modal } from '../ui/Modal';

type Tab = 'org' | 'withdraw' | 'loans' | 'users' | 'roles' | 'audit' | 'notifications';
const TABS: Array<[Tab, string]> = [
  ['org', 'Organization Profile'],
  ['withdraw', 'Withdrawal Policy'],
  ['loans', 'Loan Policy'],
  ['users', 'Users & Access'],
  ['roles', 'Role Permissions'],
  ['audit', 'Audit Logs'],
  ['notifications', 'Notifications'],
];
const PERMS: Array<[PermissionKey, string, string]> = [
  ['dashboard', 'Dashboard', 'See totals, charts and balances'],
  ['transactions', 'Transactions', 'View, add, import, edit and delete entries'],
  ['invoices', 'Invoices', 'Create invoices, record payments and add links'],
  ['banking', 'Banking', 'Manage accounts, ledgers and transfers'],
  ['borrowLend', 'Borrow & Lend', 'Create facilities and record settlements'],
  ['employeeLoans', 'Employee Pay & Loans', 'See and pay salaries, bonus and loans'],
  ['withdrawals', 'Withdrawals', 'Be a partner and record withdrawals'],
  ['taxes', 'Taxes', 'View GST and TDS'],
  ['settings', 'Settings', 'Change organization, users and roles'],
];

const CompanyForm: React.FC<{ company?: Company; onDone: () => void }> = ({ company, onDone }) => {
  const { addCompany, updateCompany, pushToast } = useFinance();
  const [c, setC] = useState<CompanyDraft>(company ? { ...emptyCompany(), ...company } : emptyCompany());
  return (
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        const bad = checkCompany(c);
        if (bad) return pushToast(bad, 'error');
        if (company ? updateCompany(company.id, c) : addCompany(c)) onDone();
      }}
    >
      <CompanyFields value={c} onChange={setC} />
      <FormFoot onCancel={onDone} save="Save" />
    </form>
  );
};

const PersonForm: React.FC<{ user?: UserItem; onDone: () => void }> = ({ user, onDone }) => {
  const { state, inviteUser, updateUser } = useFinance();
  const [f, setF] = useState({ name: user?.name || '', email: user?.email || '', phone: user?.phone || '', role: user?.role || state.roles.find((r) => r.id !== ADMIN_ROLE_ID)?.name || '', scope: user?.companyScope || 'all' });
  const set = (p: Partial<typeof f>) => setF({ ...f, ...p });
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        const ok = user
          ? updateUser(user.id, { name: f.name.trim(), phone: f.phone.trim(), role: f.role, companyScope: f.scope })
          : inviteUser({ name: f.name, email: f.email, phone: f.phone.trim(), role: f.role, companyScope: f.scope });
        if (ok) onDone();
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Full name">
          <input required value={f.name} onChange={(e) => set({ name: e.target.value })} />
        </Field>
        <Field label="Work email">
          <input type="email" required disabled={Boolean(user)} value={f.email} onChange={(e) => set({ email: e.target.value })} />
        </Field>
        <Field label="Phone (optional)">
          <input type="tel" value={f.phone} onChange={(e) => set({ phone: e.target.value })} />
        </Field>
        <Field label="Role">
          <select value={f.role} onChange={(e) => set({ role: e.target.value })}>
            {state.roles.map((r) => (
              <option key={r.id}>{r.name}</option>
            ))}
          </select>
        </Field>
        <Field label="Company Access" className="sm:col-span-2" >
          <select value={f.scope} onChange={(e) => set({ scope: e.target.value })}>
            <option value="all">All companies</option>
            {state.companies.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </Field>
      </div>
      {f.role !== user?.role && drawingRoles(state).some((r) => r.name === f.role && !r.permissions.settings) && <p className="text-[12px] text-[#475569]">This role can withdraw, so they are added in Withdrawals as a partner too.</p>}
      {!user && <p className="text-[12px] text-[#475569]">They sign in on this computer with this email and choose their own password the first time.</p>}
      <FormFoot onCancel={onDone} save={user ? 'Save' : 'Invite User'} />
    </form>
  );
};

export const SettingsPage: React.FC = () => {
  const { state, updateOrganization, deleteCompany, updateLoanPolicy, updateWithdrawalPolicy, removeUser, toggleRolePermission, addRole, deleteRole, toggleNotificationPref, pushToast } = useFinance();
  const confirm = useConfirm();
  const exportCsv = useExport();
  const [tab, setTab] = useState<Tab>('org');
  const o = state.organization;
  const [org, setOrg] = useState({ orgName: o.orgName, fy: o.financialYearCycle, books: o.booksBeginningFrom, numbering: o.numberingFormat, rate: String(o.usdInrRate) });
  const [policy, setPolicy] = useState({ ...state.withdrawalPolicy, limit: String(state.withdrawalPolicy.globalMonthlyLimit) });
  const [company, setCompany] = useState<Company | 'new' | null>(null);
  const [person, setPerson] = useState<UserItem | 'new' | null>(null);
  const [role, setRole] = useState<{ name: string; description: string; copy: string } | null>(null);
  const [auditQuery, setAuditQuery] = useState('');
  const [auditModule, setAuditModule] = useState('all');
  const modules = [...new Set(state.auditLogs.map((l) => l.module))].sort();
  const q = auditQuery.trim().toLowerCase();
  const [managing, setManaging] = useState<string | null>(null);
  const logs = state.auditLogs.filter((l) => (auditModule === 'all' || l.module === auditModule) && (!q || `${l.actor} ${l.action} ${l.details}`.toLowerCase().includes(q)));

  const paged = usePaged(logs, 'logs', `${q}|${auditModule}`);
  /** Role switches not saved yet, by role id. */
  const [picks, setPicks] = useState<Record<string, boolean>>({});
  const mayDraw = (r: RolePermissionMatrix) => picks[r.id] ?? r.permissions.withdrawals;
  const partnersIn = (r: RolePermissionMatrix) => state.partners.filter((p) => !p.removed && roleOf(state, p) === r.name).map((p) => p.name).join(', ');
  const managed = state.roles.find((r) => r.id === managing);
  const head = (title: string, sub?: string, right?: React.ReactNode) => (
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e2e8f0] px-6 py-4">
      <div>
        <h2 className="text-[16px] font-semibold">{title}</h2>
        {sub && <p className="mt-0.5 text-[12px] text-[#475569]">{sub}</p>}
      </div>
      <div className="flex flex-wrap gap-2">{right}</div>
    </div>
  );
  const sw = (k: 'requireFounderApproval' | 'pausePayoutOnOverLimit' | 'overLimitAlertGate' | 'nearLimitAlert80', t: string, d: string) => (
    <div className="flex items-center justify-between gap-4 rounded-[8px] border border-[#e2e8f0] p-4">
      <div>
        <p className="text-[13px] font-medium">{t}</p>
        <p className="mt-0.5 text-[12px] text-[#475569]">{d}</p>
      </div>
      <Toggle label={t} on={policy[k]} onChange={() => setPolicy({ ...policy, [k]: !policy[k] })} />
    </div>
  );

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[220px_minmax(0,1fr)]">
      <nav aria-label="Settings sections" className="flex gap-1 overflow-x-auto lg:flex-col">
        {TABS.map(([id, label]) => (
          <button
            key={id}
            type="button"
            aria-current={tab === id ? 'page' : undefined}
            onClick={() => {
              setTab(id);
              setManaging(null);
            }}
            className={`whitespace-nowrap rounded-[8px] px-3 py-2 text-left text-[14px] font-medium ${tab === id ? 'bg-[#e0e7ff66] text-[#004cb6]' : 'text-[#475569] hover:bg-[#f8fafc]'}`}
          >
            {label}
          </button>
        ))}
      </nav>
      <div className="min-w-0 space-y-6">
        {tab === 'org' && (
          <>
            <form
              className={card}
              onSubmit={(e) => {
                e.preventDefault();
                updateOrganization({ orgName: org.orgName.trim(), financialYearCycle: org.fy, booksBeginningFrom: org.books, numberingFormat: org.numbering, usdInrRate: Number(org.rate) || 0 });
              }}
            >
              {head('Organization Profile', undefined, <button type="submit" className={primaryBtn}>Save Changes</button>)}
              <div className="grid gap-4 p-6 sm:grid-cols-2">
                <Field label="Organization Name">
                  <input required value={org.orgName} onChange={(e) => setOrg({ ...org, orgName: e.target.value })} />
                </Field>
                <Field label="Primary Currency">
                  <input readOnly value="INR (₹) — Indian Rupee" />
                </Field>
                <Field label="Financial Year Cycle">
                  <select value={org.fy} onChange={(e) => setOrg({ ...org, fy: e.target.value })}>
                    <option>April 1 – March 31</option>
                    <option>January 1 – December 31</option>
                  </select>
                </Field>
                <Field label="Numbering Format">
                  <select value={org.numbering} onChange={(e) => setOrg({ ...org, numbering: e.target.value as typeof org.numbering })}>
                    <option value="indian">Indian Lakhs / Crores (₹ 1,42,85,000)</option>
                    <option value="international">International Millions (₹ 14,285,000)</option>
                  </select>
                </Field>
                <Field label="Books Beginning From">
                  <input type="date" required value={org.books} onChange={(e) => setOrg({ ...org, books: e.target.value })} />
                </Field>
                <Field label="USD Rate (₹ for $1)" hint="Values open dollar invoices">
                  <input type="number" min="1" step="0.01" required value={org.rate} onChange={(e) => setOrg({ ...org, rate: e.target.value })} />
                </Field>
              </div>
            </form>
            <section className={card}>
              {head(
                `Companies (${state.companies.length})`,
                undefined,
                <button type="button" onClick={() => setCompany('new')} className={primaryBtn}>
                  <Plus className="h-4 w-4" /> Add Company
                </button>
              )}
              <div className="divide-y divide-[#e2e8f0]">
                {state.companies.map((c) => (
                  <div key={c.id} className="flex flex-wrap items-center justify-between gap-3 px-6 py-4">
                    <div>
                      <p className="text-[14px] font-medium">{c.legalName}</p>
                      <p className="mt-0.5 text-[12px] text-[#475569]">{[c.entityType, c.state, c.pan && `PAN ${c.pan}`].filter(Boolean).join(' • ')}</p>
                    </div>
                    <div className="flex items-center gap-3">
                      <Badge label={c.gstin ? `GSTIN: ${c.gstin}` : 'No GSTIN'} tone={c.gstin ? 'blue' : 'slate'} />
                      <button type="button" onClick={() => setCompany(c)} className={rowBtn}>
                        Edit
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete ${c.name}`}
                        onClick={async () => {
                          if (await confirm({ title: `Delete ${c.name}?`, text: 'Only a company with no accounts or entries can be deleted.', confirmLabel: 'Delete company', danger: true })) deleteCompany(c.id);
                        }}
                        className="text-[#475569] hover:text-[#b91c1c]"
                      >
                        <Icon name="delete" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </>
        )}

        {tab === 'withdraw' && (
          <form
            className={card}
            onSubmit={(e) => {
              e.preventDefault();
              const { limit, ...rest } = policy;
              if (updateWithdrawalPolicy({ ...rest, globalMonthlyLimit: Number(limit) || 0 }, picks)) setPicks({});
            }}
          >
            {head('Withdrawal Policy & Alert Thresholds', 'A partner with an own limit keeps it.', <button type="submit" className={primaryBtn}>Save Policy</button>)}
            <div className="space-y-5 p-6">
              <Field label="Global Monthly Limit per Partner (₹)" className="max-w-[320px]">
                <input type="number" min="1" required value={policy.limit} onChange={(e) => setPolicy({ ...policy, limit: e.target.value })} />
              </Field>
              <fieldset>
                <legend className="text-[13px] font-medium">Roles that can withdraw</legend>
                <p className="mt-0.5 text-[12px] text-[#475569]">Only people with these roles can be partners. Each partner records their own withdrawals, a Founder anyone's.</p>
                <div className="mt-3 divide-y divide-[#e2e8f0] rounded-[8px] border border-[#e2e8f0]">
                  {state.roles.map((r) => {
                    const names = partnersIn(r);
                    const leaving = names && r.permissions.withdrawals && !mayDraw(r);
                    const joining = names && !r.permissions.withdrawals && mayDraw(r);
                    return (
                      <div key={r.id} className="flex items-center justify-between gap-4 px-4 py-3">
                        <div className="min-w-0">
                          <p className="text-[13px] font-medium">{r.name}</p>
                          <p className={`mt-0.5 text-[12px] ${leaving ? 'text-[#92400e]' : 'text-[#475569]'}`}>
                            {r.id === ADMIN_ROLE_ID ? `Always allowed${names ? ` • ${names}` : ''}` : leaving ? `${names} will leave the partner list. Old withdrawals stay.` : joining ? `${names} will be a partner again.` : mayDraw(r) ? names || 'No partner has this role yet' : 'Can not withdraw'}
                          </p>
                        </div>
                        <Toggle label={`${r.name} can withdraw`} on={mayDraw(r)} disabled={r.id === ADMIN_ROLE_ID} onChange={() => setPicks({ ...picks, [r.id]: !mayDraw(r) })} />
                      </div>
                    );
                  })}
                </div>
              </fieldset>
              <div className="grid gap-4 md:grid-cols-2">
                {sw('requireFounderApproval', 'Founder approval over limit', 'The request waits until it is approved')}
                {sw('pausePayoutOnOverLimit', 'Pause payout over limit', 'No money moves until it is approved')}
                {sw('overLimitAlertGate', 'Alert when limit is crossed', 'Adds a notification for the team')}
                {sw('nearLimitAlert80', 'Alert at 80% of limit', 'Adds a notification before the limit')}
              </div>
            </div>
          </form>
        )}

        {tab === 'loans' && (
          <section className={card}>
            {head('Loan Policy', 'Employee loans and lendings are always kept apart, each with its own record.')}
            <div className="space-y-4 p-6">
              <div className="flex items-center justify-between gap-4 rounded-[8px] border border-[#e2e8f0] p-4">
                <div>
                  <p className="text-[13px] font-medium">Employees get an Employee Loan only</p>
                  <p className="mt-0.5 text-[12px] text-[#475569]">{state.loanPolicy.employeeLoanOnly ? 'On: choosing an employee while lending shows an alert and is not saved.' : 'Off: an employee can be given a loan, or lent money with nothing cut from the salary.'}</p>
                </div>
                <Toggle label="Employees get an Employee Loan only" on={state.loanPolicy.employeeLoanOnly} onChange={() => updateLoanPolicy({ employeeLoanOnly: !state.loanPolicy.employeeLoanOnly })} />
              </div>
              <p className="text-[12px] text-[#475569]">Money already lent to an employee stays in their folder under Lend, and its return can still be recorded.</p>
            </div>
          </section>
        )}

        {tab === 'users' && (
          <section className={`${card} overflow-hidden`}>
            {head(
              'Users & Access',
              undefined,
              <button type="button" onClick={() => setPerson('new')} className={primaryBtn}>
                <Plus className="h-4 w-4" /> Invite User
              </button>
            )}
            <PagedTable name="users" noun="people" resetKey="" heads={['User', 'Role', 'Company', 'Status', 'Action>']}>
              {state.users.map((u) => (
                <tr key={u.id} className="[&>td]:px-4 [&>td]:py-3">
                  <td>
                    <Two a={u.name} b={u.email} />
                  </td>
                  <td className="font-medium">{u.role}</td>
                  <td>{state.companies.find((c) => c.id === u.companyScope)?.name || 'All Companies'}</td>
                  <td>
                    <Badge label={u.status} tone={toneForStatus(u.status)} />
                  </td>
                  <td className="whitespace-nowrap text-right">
                    <button type="button" onClick={() => setPerson(u)} className={linkBtn}>
                      Edit
                    </button>
                    {u.id !== state.currentUser.id ? (
                      <button
                        type="button"
                        onClick={async () => {
                          if (await confirm({ title: `Remove access for ${u.name}?`, text: `They can no longer sign in.${activePartners(state).some((p) => member(state, p)?.id === u.id) ? ' They also leave Withdrawals as a partner; old withdrawals stay so bank balances do not change.' : ' Entries they made stay.'}`, confirmLabel: 'Remove Access', danger: true })) removeUser(u.id);
                        }}
                        className="ml-4 text-[12px] font-medium text-[#b91c1c] hover:underline"
                      >
                        Remove Access
                      </button>
                    ) : (
                      <span className="ml-4 text-[#475569]">You</span>
                    )}
                  </td>
                </tr>
              ))}
            </PagedTable>
          </section>
        )}

        {tab === 'roles' && !managed && (
          <section className={card}>
            {head(
              'Role Permissions Matrix',
              undefined,
              <button type="button" onClick={() => setRole({ name: '', description: '', copy: state.roles[state.roles.length - 1]?.id || '' })} className={primaryBtn}>
                <Plus className="h-4 w-4" /> New Role
              </button>
            )}
            <div className="divide-y divide-[#e2e8f0]">
              {state.roles.map((r) => (
                <div key={r.id} className="flex items-center justify-between gap-4 px-6 py-4">
                  <div>
                    <p className="flex items-center gap-2 text-[14px] font-medium">
                      {r.name} <Badge label={`${state.users.filter((u) => u.role === r.name).length} users`} />
                    </p>
                    <p className="mt-0.5 text-[12px] text-[#475569]">{r.description}</p>
                  </div>
                  <button type="button" onClick={() => setManaging(r.id)} className={rowBtn}>
                    Manage
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}
        {tab === 'roles' && managed && (
          <>
            <PageHead title={managed.name} sub={managed.description} onBack={() => setManaging(null)}>
              {managed.id !== ADMIN_ROLE_ID && !state.users.some((u) => u.role === managed.name) && (
                <button
                  type="button"
                  className={plainBtn}
                  onClick={async () => {
                    if (await confirm({ title: `Delete ${managed.name}?`, text: 'No one uses this role now.', confirmLabel: 'Delete role', danger: true })) if (deleteRole(managed.id)) setManaging(null);
                  }}
                >
                  <Icon name="delete" /> Delete Role
                </button>
              )}
            </PageHead>
            <Table className={card} heads={['Module', 'What it allows', 'Access>']}>
              {PERMS.map(([k, l, d]) => (
                <tr key={k} className="[&>td]:px-4 [&>td]:py-3">
                  <td className="font-medium">{l}</td>
                  <td className="text-[#475569]">{d}</td>
                  <td className="text-right">
                    <Toggle label={`${managed.name}: ${l}`} on={managed.permissions[k]} disabled={managed.id === ADMIN_ROLE_ID} onChange={() => toggleRolePermission(managed.id, k)} />
                  </td>
                </tr>
              ))}
            </Table>
          </>
        )}

        {tab === 'audit' && (
          <section className={`${card} overflow-hidden`}>
            {head(
              'Audit Logs',
              undefined,
              <>
                <SearchBox label="Search audit log" value={auditQuery} onChange={setAuditQuery} />
                <FilterSelect label="Module" value={auditModule} onChange={setAuditModule} options={[['all', 'All Modules'], ...modules.map((m) => [m, m] as [string, string])]} />
                <button type="button" className={plainBtn} onClick={() => exportCsv('audit-log', ['Time', 'User', 'Module', 'Action', 'Details'], logs.map((l) => [l.at, l.actor, l.module, l.action, l.details]))}>
                  Export
                </button>
              </>
            )}
            <Table heads={['Time', 'User', 'Module', 'Action']} empty={!logs.length && <EmptyState title="Nothing recorded here" />}>
              {paged.shown.map((l) => (
                <tr key={l.id} className="[&>td]:px-4 [&>td]:py-3">
                  <td className="whitespace-nowrap text-[#475569]">{formatDateTime(l.at)}</td>
                  <td className="whitespace-nowrap font-medium">{l.actor}</td>
                  <td>
                    <Badge label={l.module} tone="blue" />
                  </td>
                  <td>
                    <Two a={l.action} b={l.details} />
                  </td>
                </tr>
              ))}
            </Table>
            <Pager p={paged} noun="logs" />
          </section>
        )}

        {tab === 'notifications' && (
          <section className={`${card} overflow-hidden`}>
            {head('Notifications', 'Overdue invoices, low balances and pending approvals always show.')}
            <Table heads={['Event', 'Web>']}>
              {state.notificationPreferences.map((p) => (
                <tr key={p.id} className="[&>td]:px-4 [&>td]:py-3">
                  <td>
                    <Two a={p.label} b={p.description} />
                  </td>
                  <td className="text-right">
                    <Toggle label={`${p.label} in the app`} on={p.web} onChange={() => toggleNotificationPref(p.id, 'web')} />
                  </td>
                </tr>
              ))}
            </Table>
          </section>
        )}
      </div>

      <Modal open={company !== null} onClose={() => setCompany(null)} title={company === 'new' ? 'Add New Company & Tax Compliance' : 'Edit Company'}>
        {company && <CompanyForm company={company === 'new' ? undefined : company} onDone={() => setCompany(null)} />}
      </Modal>
      <Modal open={person !== null} onClose={() => setPerson(null)} title={person === 'new' ? 'Invite User' : 'Edit User'}>
        {person && <PersonForm user={person === 'new' ? undefined : person} onDone={() => setPerson(null)} />}
      </Modal>
      <Modal open={role !== null} onClose={() => setRole(null)} title="New role">
        {role && (
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              if (addRole(role.name, role.description, role.copy)) setRole(null);
            }}
          >
            <Field label="Role name">
              <input required value={role.name} onChange={(e) => setRole({ ...role, name: e.target.value })} />
            </Field>
            <Field label="Start with the access of">
              <select value={role.copy} onChange={(e) => setRole({ ...role, copy: e.target.value })}>
                {state.roles.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="What this role does (optional)">
              <input value={role.description} onChange={(e) => setRole({ ...role, description: e.target.value })} />
            </Field>
            <FormFoot onCancel={() => setRole(null)} save="Add Role" />
          </form>
        )}
      </Modal>
    </div>
  );
};
