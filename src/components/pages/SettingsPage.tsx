import React, { useState } from 'react';
import { Download, Pencil, Plus, Trash2 } from 'lucide-react';
import { ADMIN_ROLE_ID, useFinance, type PermissionKey } from '../../context/FinanceContext';
import type { Company, UserItem } from '../../types/finance';
import { formatDateTime, formatINR, todayISO } from '../../utils/format';
import { readBackup, restoreBackup, saveFile } from '../../lib/platform';
import { CompanyFields, checkCompany, emptyCompany, type CompanyDraft } from '../forms/CompanyFields';
import { Badge, toneForStatus } from '../ui/Badge';
import { EmptyState, Field, FilterSelect, FormFoot, SearchBox, Table, card, plainBtn, primaryBtn, useConfirm, useExport } from '../ui/Kit';
import { Modal } from '../ui/Modal';

type Tab = 'org' | 'withdraw' | 'users' | 'roles' | 'audit' | 'notifications';
const TABS: Array<[Tab, string]> = [
  ['org', 'Organization & Companies'],
  ['withdraw', 'Withdraw Limit'],
  ['users', 'Users & Access'],
  ['roles', 'Role Permissions'],
  ['audit', 'Audit Logs'],
  ['notifications', 'Notifications'],
];
const PERMS: Array<[PermissionKey, string]> = [
  ['dashboard', 'Dashboard'],
  ['transactions', 'Txns'],
  ['invoices', 'Invoices'],
  ['banking', 'Banking'],
  ['borrowLend', 'Borrow/Lend'],
  ['employeeLoans', 'Emp Loans'],
  ['withdrawals', 'Withdraw'],
  ['taxes', 'Taxes'],
  ['settings', 'Settings'],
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
      <FormFoot onCancel={onDone} save="Save company" />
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
        <Field label="Opens on" className="sm:col-span-2" hint="The company shown first when this person signs in">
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
      {!user && <p className="rounded-[8px] bg-[#eff6ff] p-3 text-[12px] text-[#1e40af]">No email is sent. They sign in with this email in this same browser, because data is stored only here.</p>}
      <FormFoot onCancel={onDone} save={user ? 'Save' : 'Add person'} />
    </form>
  );
};

export const SettingsPage: React.FC = () => {
  const { state, updateOrganization, deleteCompany, updateWithdrawalPolicy, removeUser, toggleRolePermission, addRole, deleteRole, toggleNotificationPref, pushToast } = useFinance();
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
  const logs = state.auditLogs.filter((l) => (auditModule === 'all' || l.module === auditModule) && (!q || `${l.actor} ${l.action} ${l.details}`.toLowerCase().includes(q)));

  return (
    <div className="space-y-6">
      <div role="tablist" aria-label="Settings sections" className="flex flex-wrap gap-2 border-b border-[#e2e8f0] pb-3">
        {TABS.map(([id, label]) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)} className={`rounded-[8px] border px-3.5 py-2 text-[13px] font-medium ${tab === id ? 'border-[#004cb6] bg-[#004cb6] text-white' : 'border-[#e2e8f0] bg-white text-[#475569] hover:bg-[#f8fafc]'}`}>
            {label}
          </button>
        ))}
      </div>

      {tab === 'org' && (
        <div className="space-y-6">
          <form
            className={`${card} p-6`}
            onSubmit={(e) => {
              e.preventDefault();
              updateOrganization({ orgName: org.orgName.trim(), financialYearCycle: org.fy, booksBeginningFrom: org.books, numberingFormat: org.numbering, usdInrRate: Number(org.rate) || 0 });
            }}
          >
            <h2 className="text-[16px] font-semibold">Organization</h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <Field label="Organization name">
                <input required value={org.orgName} onChange={(e) => setOrg({ ...org, orgName: e.target.value })} />
              </Field>
              <Field label="Financial year">
                <select value={org.fy} onChange={(e) => setOrg({ ...org, fy: e.target.value })}>
                  <option>April 1 – March 31</option>
                  <option>January 1 – December 31</option>
                </select>
              </Field>
              <Field label="Books start from">
                <input type="date" required value={org.books} onChange={(e) => setOrg({ ...org, books: e.target.value })} />
              </Field>
              <Field label="Number style">
                <select value={org.numbering} onChange={(e) => setOrg({ ...org, numbering: e.target.value as typeof org.numbering })}>
                  <option value="indian">Lakhs and crores (1,42,85,000)</option>
                  <option value="international">Millions (14,285,000)</option>
                </select>
              </Field>
              <Field label="1 US dollar in ₹" hint="Values open dollar invoices. Each payment keeps its own rate.">
                <input type="number" min="1" step="0.01" required value={org.rate} onChange={(e) => setOrg({ ...org, rate: e.target.value })} />
              </Field>
            </div>
            <div className="mt-4 flex justify-end">
              <button type="submit" className={primaryBtn}>
                Save organization
              </button>
            </div>
          </form>
          <div className={`${card} p-6`}>
            <div className="flex items-center justify-between">
              <h2 className="text-[16px] font-semibold">Companies ({state.companies.length})</h2>
              <button type="button" onClick={() => setCompany('new')} className={primaryBtn}>
                <Plus className="h-4 w-4" /> Add Company
              </button>
            </div>
            <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {state.companies.map((c) => (
                <div key={c.id} className="rounded-[10px] border border-[#e2e8f0] bg-[#f8fafc] p-4">
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-semibold">{c.legalName}</p>
                    <span className="flex shrink-0 gap-2 text-[#64748b]">
                      <button type="button" aria-label={`Edit ${c.name}`} onClick={() => setCompany(c)} className="hover:text-[#004cb6]">
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete ${c.name}`}
                        onClick={async () => {
                          if (await confirm({ title: `Delete ${c.name}?`, text: 'Only a company with no accounts or entries can be deleted.', confirmLabel: 'Delete company', danger: true })) deleteCompany(c.id);
                        }}
                        className="hover:text-[#dc2626]"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </span>
                  </div>
                  <p className="mt-0.5 text-[12px] text-[#64748b]">{[c.entityType, c.state].filter(Boolean).join(' • ')}</p>
                  <div className="mt-3 space-y-1 font-mono text-[12px] text-[#334155]">
                    <p>GSTIN: {c.gstin || '—'}</p>
                    <p>PAN: {c.pan || '—'}</p>
                    {c.tan && <p>TAN: {c.tan}</p>}
                  </div>
                </div>
              ))}
            </div>
          </div>
          <div className={`${card} p-6`}>
            <h2 className="text-[16px] font-semibold">Backup</h2>
            <p className="mt-1 text-[13px] text-[#475569]">All data is stored in this browser. Clearing browser data deletes it, so keep a backup file.</p>
            <div className="mt-4 flex flex-wrap gap-2">
              <button type="button" className={plainBtn} onClick={() => void saveFile(`balanceos-backup-${todayISO()}.json`, readBackup())}>
                <Download className="h-4 w-4" /> Download backup
              </button>
              <label className={`${plainBtn} cursor-pointer focus-within:border-[#004cb6]`}>
                Restore backup
                <input
                  type="file"
                  accept=".json"
                  className="visually-hidden"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    if (!file || !(await confirm({ title: 'Restore this backup?', text: 'It replaces everything stored in this browser now.', confirmLabel: 'Restore', danger: true }))) return;
                    const bad = restoreBackup(await file.text());
                    if (bad) pushToast(bad, 'error');
                    else window.location.reload();
                  }}
                />
              </label>
            </div>
          </div>
        </div>
      )}

      {tab === 'withdraw' && (
        <form
          className={`${card} max-w-[720px] space-y-5 p-6`}
          onSubmit={(e) => {
            e.preventDefault();
            const { limit, ...rest } = policy;
            updateWithdrawalPolicy({ ...rest, globalMonthlyLimit: Number(limit) || 0 });
          }}
        >
          <div>
            <h2 className="text-[16px] font-semibold">Partner withdrawal rules</h2>
            <p className="mt-1 text-[13px] text-[#475569]">Partners with their own limit keep it. Change those on the Withdrawals page.</p>
          </div>
          <Field label="Standard monthly limit for each partner (₹)" className="max-w-[260px]">
            <input type="number" min="1" required value={policy.limit} onChange={(e) => setPolicy({ ...policy, limit: e.target.value })} />
          </Field>
          <div className="space-y-3 border-t border-[#e2e8f0] pt-4 text-[13px]">
            {(
              [
                ['requireFounderApproval', 'Founder must approve anything over the limit', 'The request waits and no money moves until it is approved'],
                ['pausePayoutOnOverLimit', 'Hold payouts over the limit', 'Keeps over-limit withdrawals in Pending Approval'],
                ['overLimitAlertGate', 'Alert when a limit is passed', 'Adds a notification for the team'],
                ['nearLimitAlert80', 'Alert at 80% of the limit', 'Adds a notification before the limit is reached'],
              ] as const
            ).map(([k, t, d]) => (
              <label key={k} className="flex items-start gap-3">
                <input type="checkbox" checked={policy[k]} onChange={(e) => setPolicy({ ...policy, [k]: e.target.checked })} className="mt-1 h-4 w-4 accent-[#004cb6]" />
                <span>
                  <span className="block font-medium">{t}</span>
                  <span className="block text-[12px] text-[#64748b]">{d}</span>
                </span>
              </label>
            ))}
          </div>
          <div className="flex justify-end">
            <button type="submit" className={primaryBtn}>
              Save rules ({formatINR(Number(policy.limit) || 0)} a month)
            </button>
          </div>
        </form>
      )}

      {tab === 'users' && (
        <div className={card}>
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e2e8f0] px-6 py-4">
            <h2 className="text-[16px] font-semibold">People ({state.users.length})</h2>
            <button type="button" onClick={() => setPerson('new')} className={primaryBtn}>
              <Plus className="h-4 w-4" /> Add Person
            </button>
          </div>
          <Table heads={['Person', 'Role', 'Opens on', 'Status', '>']}>
            {state.users.map((u) => (
              <tr key={u.id}>
                <td className="px-5 py-4">
                  <p className="font-semibold">{u.name}</p>
                  <p className="text-[12px] text-[#64748b]">{u.email}</p>
                </td>
                <td className="px-5 py-4 font-medium">{u.role}</td>
                <td className="px-5 py-4 text-[#475569]">{state.companies.find((c) => c.id === u.companyScope)?.name || 'All companies'}</td>
                <td className="px-5 py-4">
                  <Badge label={u.status} tone={toneForStatus(u.status)} />
                </td>
                <td className="whitespace-nowrap px-5 py-4 text-right text-[12px] font-medium">
                  <button type="button" onClick={() => setPerson(u)} className="text-[#004cb6] hover:underline">
                    Edit
                  </button>
                  {u.id !== state.currentUser.id ? (
                    <button
                      type="button"
                      onClick={async () => {
                        if (await confirm({ title: `Remove ${u.name}?`, text: 'They can no longer sign in here. Entries they made stay.', confirmLabel: 'Remove', danger: true })) removeUser(u.id);
                      }}
                      className="ml-3 text-[#dc2626] hover:underline"
                    >
                      Remove
                    </button>
                  ) : (
                    <span className="ml-3 text-[#64748b]">You</span>
                  )}
                </td>
              </tr>
            ))}
          </Table>
        </div>
      )}

      {tab === 'roles' && (
        <div className={card}>
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e2e8f0] px-6 py-4">
            <div>
              <h2 className="text-[16px] font-semibold">What each role can open and change</h2>
              <p className="text-[12px] text-[#64748b]">Changes apply at once. Sign in as another person to see their view.</p>
            </div>
            <button type="button" onClick={() => setRole({ name: '', description: '', copy: state.roles[state.roles.length - 1]?.id || '' })} className={primaryBtn}>
              <Plus className="h-4 w-4" /> New Role
            </button>
          </div>
          <Table heads={['Role', ...PERMS.map(([, l]) => l), '']}>
            {state.roles.map((r) => (
              <tr key={r.id}>
                <td className="min-w-[220px] px-5 py-4">
                  <p className="font-semibold">{r.name}</p>
                  <p className="text-[11px] text-[#64748b]">{r.description}</p>
                </td>
                {PERMS.map(([k, l]) => (
                  <td key={k} className="px-5 py-4">
                    <input type="checkbox" aria-label={`${r.name}: ${l}`} checked={r.permissions[k]} disabled={r.id === ADMIN_ROLE_ID} onChange={() => toggleRolePermission(r.id, k)} className="h-4 w-4 accent-[#004cb6]" />
                  </td>
                ))}
                <td className="px-5 py-4 text-right">
                  {r.id !== ADMIN_ROLE_ID && !state.users.some((u) => u.role === r.name) && (
                    <button type="button" aria-label={`Delete role ${r.name}`} onClick={() => deleteRole(r.id)} className="text-[#64748b] hover:text-[#dc2626]">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </Table>
        </div>
      )}

      {tab === 'audit' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex w-full flex-wrap gap-2.5 sm:w-auto">
              <SearchBox label="Search audit log" value={auditQuery} onChange={setAuditQuery} />
              <FilterSelect label="Area" value={auditModule} onChange={setAuditModule} options={[['all', 'All areas'], ...modules.map((m) => [m, m] as [string, string])]} />
            </div>
            <button type="button" className={plainBtn} onClick={() => exportCsv('audit-log', ['Time', 'Person', 'Area', 'Action', 'Details'], logs.map((l) => [l.at, l.actor, l.module, l.action, l.details]))}>
              <Download className="h-4 w-4" /> Export
            </button>
          </div>
          <Table className={card} heads={['Time', 'Person', 'Area', 'Action', 'Details']} empty={!logs.length && <EmptyState title="Nothing recorded here" />}>
            {logs.map((l) => (
              <tr key={l.id}>
                <td className="whitespace-nowrap px-5 py-3.5 text-[12px] text-[#64748b]">{formatDateTime(l.at)}</td>
                <td className="whitespace-nowrap px-5 py-3.5 font-medium">{l.actor}</td>
                <td className="px-5 py-3.5">
                  <Badge label={l.module} tone="blue" />
                </td>
                <td className="px-5 py-3.5 font-medium">{l.action}</td>
                <td className="min-w-[240px] px-5 py-3.5 text-[#475569]">{l.details}</td>
              </tr>
            ))}
          </Table>
          <p className="text-[12px] text-[#64748b]">The latest 300 changes are kept.</p>
        </div>
      )}

      {tab === 'notifications' && (
        <div className={`${card} p-6`}>
          <h2 className="text-[16px] font-semibold">Which events add a notification</h2>
          <p className="mt-1 text-[13px] text-[#475569]">Overdue invoices, low balances and pending approvals always show. Email alerts need a server, so they are not available here.</p>
          <div className="mt-4 divide-y divide-[#e2e8f0]">
            {state.notificationPreferences.map((p) => (
              <label key={p.id} className="flex items-center justify-between gap-4 py-4 text-[13px]">
                <span>
                  <span className="block font-semibold">{p.label}</span>
                  <span className="block text-[12px] text-[#64748b]">{p.description}</span>
                </span>
                <input type="checkbox" checked={p.web} onChange={() => toggleNotificationPref(p.id, 'web')} className="h-4 w-4 shrink-0 accent-[#004cb6]" />
              </label>
            ))}
          </div>
        </div>
      )}

      <Modal open={company !== null} onClose={() => setCompany(null)} title={company === 'new' ? 'Add company' : 'Edit company'}>
        {company && <CompanyForm company={company === 'new' ? undefined : company} onDone={() => setCompany(null)} />}
      </Modal>
      <Modal open={person !== null} onClose={() => setPerson(null)} title={person === 'new' ? 'Add person' : 'Edit person'}>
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
            <FormFoot onCancel={() => setRole(null)} save="Add role" />
          </form>
        )}
      </Modal>
    </div>
  );
};
