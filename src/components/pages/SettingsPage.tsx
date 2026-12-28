import React, { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { useFinance } from '../../context/FinanceContext';
import type { RolePermissionMatrix } from '../../types/finance';
import { formatINR } from '../../utils/format';
import { Badge, toneForStatus } from '../ui/Badge';
import { Modal } from '../ui/Modal';

type SettingsTab = 'org' | 'withdraw' | 'users' | 'roles' | 'audit' | 'notifications';

export const SettingsPage: React.FC = () => {
  const {
    state,
    updateOrganization,
    addCompany,
    updateWithdrawalPolicy,
    inviteUser,
    removeUser,
    toggleRolePermission,
    addRole,
    toggleNotificationPref,
  } = useFinance();

  const [tab, setTab] = useState<SettingsTab>('org');

  // Org Edit
  const [orgName, setOrgName] = useState(state.organization.orgName);
  const [fyCycle, setFyCycle] = useState(state.organization.financialYearCycle);
  const [addCompanyOpen, setAddCompanyOpen] = useState(false);

  // Add Company Modal
  const [compLegal, setCompLegal] = useState('MadBrains Ventures LLP');
  const [compType, setCompType] = useState('Limited Liability Partnership (LLP)');
  const [compPan, setCompPan] = useState('AABCM9911K');
  const [compState, setCompState] = useState('Delhi');
  const [compGst, setCompGst] = useState('07AABCM9911K1Z5');
  const [compFreq, setCompFreq] = useState<'Monthly' | 'Quarterly'>('Monthly');
  const [compTan, setCompTan] = useState('DELM99112E');

  // Withdrawal Policy
  const [wpLimit, setWpLimit] = useState(String(state.withdrawalPolicy.globalMonthlyLimit));
  const [wpGate, setWpGate] = useState(state.withdrawalPolicy.overLimitAlertGate);
  const [wpApproval, setWpApproval] = useState(state.withdrawalPolicy.requireFounderApproval);
  const [wpPause, setWpPause] = useState(state.withdrawalPolicy.pausePayoutOnOverLimit);
  const [wpNear80, setWpNear80] = useState(state.withdrawalPolicy.nearLimitAlert80);

  // Invite User Modal
  const [inviteOpen, setInviteOpen] = useState(false);
  const [invName, setInvName] = useState('Rohan Verma');
  const [invEmail, setInvEmail] = useState('rohan@madbrains.in');
  const [invPhone, setInvPhone] = useState('+91 98450 88210');
  const [invRole, setInvRole] = useState('Partner');
  const [invScope, setInvScope] = useState('All Companies (3)');

  // New Role Modal
  const [roleOpen, setRoleOpen] = useState(false);
  const [roleName, setRoleName] = useState('Payroll & HR Lead');
  const [roleCopy, setRoleCopy] = useState(state.roles[3]?.id || 'role-acc');
  const [roleDesc, setRoleDesc] = useState('Manage employee loans, payroll recoveries, and monthly reimbursements.');

  const tabs: Array<{ id: SettingsTab; label: string }> = [
    { id: 'org', label: 'Organization & Companies' },
    { id: 'withdraw', label: 'Withdraw Limit' },
    { id: 'users', label: 'Users & Access' },
    { id: 'roles', label: 'Role Permissions Matrix' },
    { id: 'audit', label: 'Audit Logs' },
    { id: 'notifications', label: 'Notifications & Integrations' },
  ];

  const permColumns: Array<{ key: keyof RolePermissionMatrix['permissions']; label: string }> = [
    { key: 'dashboard', label: 'Dashboard' },
    { key: 'transactions', label: 'Txns' },
    { key: 'invoices', label: 'Invoices' },
    { key: 'banking', label: 'Banking' },
    { key: 'borrowLend', label: 'Borrow/Lend' },
    { key: 'employeeLoans', label: 'Emp Loans' },
    { key: 'withdrawals', label: 'Withdraw' },
    { key: 'taxes', label: 'Taxes' },
    { key: 'settings', label: 'Settings' },
  ];

  return (
    <div className="space-y-6">
      {/* Sub-Navigation */}
      <div role="tablist" aria-label="Settings sections" className="flex flex-wrap gap-2 border-b border-[#e2e8f0] pb-3">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={`rounded-[8px] px-3.5 py-2 text-[13px] font-medium transition-colors ${
              tab === t.id ? 'bg-[#004cb6] text-white' : 'bg-white text-[#475569] border border-[#e2e8f0] hover:bg-[#f8fafc]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* 1. Organization & Companies */}
      {tab === 'org' && (
        <div className="space-y-6">
          <div className="rounded-[12px] border border-[#e2e8f0] bg-white p-6 shadow-xs">
            <h2 className="text-[16px] font-semibold">Organization Profile</h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="space-y-1">
                <label htmlFor="set-org-name" className="block text-[12px] font-medium">Organization Name</label>
                <input id="set-org-name" value={orgName} onChange={(e) => setOrgName(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] px-3 py-2 text-[13px]" />
              </div>
              <div className="space-y-1">
                <label htmlFor="set-org-curr" className="block text-[12px] font-medium">Primary Currency</label>
                <input id="set-org-curr" disabled value="INR (₹) — Indian Rupee" className="w-full rounded-[8px] border border-[#e2e8f0] bg-[#f8fafc] px-3 py-2 text-[13px] text-[#64748b]" />
              </div>
              <div className="space-y-1">
                <label htmlFor="set-org-fy" className="block text-[12px] font-medium">Financial Year Cycle</label>
                <input id="set-org-fy" value={fyCycle} onChange={(e) => setFyCycle(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] px-3 py-2 text-[13px]" />
              </div>
              <div className="space-y-1">
                <label htmlFor="set-org-num" className="block text-[12px] font-medium">Numbering Format</label>
                <input id="set-org-num" disabled value="Indian Lakhs / Crores (₹ 1,42,85,000)" className="w-full rounded-[8px] border border-[#e2e8f0] bg-[#f8fafc] px-3 py-2 text-[13px] text-[#64748b]" />
              </div>
            </div>
            <div className="mt-4 flex justify-end">
              <button
                type="button"
                onClick={() => updateOrganization({ orgName, financialYearCycle: fyCycle })}
                className="rounded-[8px] bg-[#004cb6] px-4 py-2 text-[13px] font-medium text-white"
              >
                Save Organization
              </button>
            </div>
          </div>

          <div className="rounded-[12px] border border-[#e2e8f0] bg-white p-6 shadow-xs">
            <div className="flex items-center justify-between">
              <h2 className="text-[16px] font-semibold">Companies ({state.companies.length})</h2>
              <button
                type="button"
                onClick={() => setAddCompanyOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-[8px] bg-[#004cb6] px-3.5 py-2 text-[13px] font-medium text-white"
              >
                <Plus className="h-4 w-4" /> Add Company
              </button>
            </div>
            <div className="mt-4 grid gap-4 md:grid-cols-3">
              {state.companies.map((c) => (
                <div key={c.id} className="rounded-[10px] border border-[#e2e8f0] bg-[#f8fafc] p-4">
                  <p className="font-semibold text-[#0f172a]">{c.legalName}</p>
                  <p className="mt-0.5 text-[12px] text-[#64748b]">{c.entityType} • {c.state}</p>
                  <div className="mt-3 space-y-1 font-mono text-[12px] text-[#334155]">
                    <p>GSTIN: {c.gstin}</p>
                    <p>PAN: {c.pan}</p>
                    {c.tan && <p>TAN: {c.tan}</p>}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 2. Withdrawal Policy */}
      {tab === 'withdraw' && (
        <form
          className="max-w-[720px] space-y-5 rounded-[12px] border border-[#e2e8f0] bg-white p-6 shadow-xs"
          onSubmit={(e) => {
            e.preventDefault();
            updateWithdrawalPolicy({
              globalMonthlyLimit: Number(wpLimit) || 100000,
              overLimitAlertGate: wpGate,
              requireFounderApproval: wpApproval,
              pausePayoutOnOverLimit: wpPause,
              nearLimitAlert80: wpNear80,
            });
          }}
        >
          <div>
            <h2 className="text-[16px] font-semibold">Withdrawal Policy & Alert Thresholds</h2>
            <p className="mt-1 text-[13px] text-[#475569]">Changes immediately update Partner Withdrawal caps and Top Header indicators.</p>
          </div>
          <div className="space-y-1">
            <label htmlFor="set-wp-limit" className="block text-[12px] font-medium">Global Monthly Limit (Per Partner) — ₹</label>
            <input id="set-wp-limit" type="number" min={1000} required value={wpLimit} onChange={(e) => setWpLimit(e.target.value)} className="w-[240px] rounded-[8px] border border-[#e2e8f0] px-3 py-2 text-[14px] font-semibold" />
          </div>
          <div className="space-y-3 border-t border-[#e2e8f0] pt-4 text-[13px]">
            <label className="flex items-start gap-3">
              <input type="checkbox" checked={wpGate} onChange={(e) => setWpGate(e.target.checked)} className="mt-1 h-4 w-4 accent-[#004cb6]" />
              <div>
                <p className="font-medium text-[#0f172a]">Over-Limit Alert & Approval Gate</p>
                <p className="text-[12px] text-[#64748b]">Trigger urgent alert and pause payout if drawing exceeds monthly limit</p>
              </div>
            </label>
            <label className="flex items-start gap-3">
              <input type="checkbox" checked={wpApproval} onChange={(e) => setWpApproval(e.target.checked)} className="mt-1 h-4 w-4 accent-[#004cb6]" />
              <div>
                <p className="font-medium text-[#0f172a]">Require Founder & Partners Approval</p>
                <p className="text-[12px] text-[#64748b]">Require explicit Founder approval when drawing exceeds monthly limit</p>
              </div>
            </label>
            <label className="flex items-start gap-3">
              <input type="checkbox" checked={wpPause} onChange={(e) => setWpPause(e.target.checked)} className="mt-1 h-4 w-4 accent-[#004cb6]" />
              <div>
                <p className="font-medium text-[#0f172a]">Pause Payout on Over-Limit</p>
                <p className="text-[12px] text-[#64748b]">Hold over-limit withdrawal in Pending Approval until approved</p>
              </div>
            </label>
            <label className="flex items-start gap-3">
              <input type="checkbox" checked={wpNear80} onChange={(e) => setWpNear80(e.target.checked)} className="mt-1 h-4 w-4 accent-[#004cb6]" />
              <div>
                <p className="font-medium text-[#0f172a]">Near-Limit Alert (Web & Email)</p>
                <p className="text-[12px] text-[#64748b]">Notify Partner & Admin when monthly drawings reach 80% of cap</p>
              </div>
            </label>
          </div>
          <div className="flex justify-end">
            <button type="submit" className="rounded-[8px] bg-[#004cb6] px-5 py-2 text-[13px] font-medium text-white">
              Save Policy ({formatINR(Number(wpLimit) || 100000)}/mo)
            </button>
          </div>
        </form>
      )}

      {/* 3. Users & Access */}
      {tab === 'users' && (
        <div className="rounded-[12px] border border-[#e2e8f0] bg-white shadow-xs">
          <div className="flex items-center justify-between border-b border-[#e2e8f0] px-6 py-4">
            <h2 className="text-[16px] font-semibold">Users & Access ({state.users.length})</h2>
            <button
              type="button"
              onClick={() => setInviteOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-[8px] bg-[#004cb6] px-3.5 py-2 text-[13px] font-medium text-white"
            >
              <Plus className="h-4 w-4" /> Invite User
            </button>
          </div>
          <div className="table-wrapper">
            <table className="w-full border-collapse text-left text-[13px]">
              <thead className="bg-[#f8fafc] text-[11px] font-semibold uppercase text-[#64748b]">
                <tr>
                  <th scope="col" className="px-5 py-3">User</th>
                  <th scope="col" className="px-5 py-3">Role & Access Level</th>
                  <th scope="col" className="px-5 py-3">Company Scope</th>
                  <th scope="col" className="px-5 py-3">Status</th>
                  <th scope="col" className="px-5 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e2e8f0]">
                {state.users.map((u) => (
                  <tr key={u.id}>
                    <td className="px-5 py-4">
                      <p className="font-semibold text-[#0f172a]">{u.name}</p>
                      <p className="text-[12px] text-[#64748b]">{u.email}</p>
                    </td>
                    <td className="px-5 py-4 font-medium">{u.role}</td>
                    <td className="px-5 py-4 text-[#475569]">{u.companyScope}</td>
                    <td className="px-5 py-4"><Badge label={u.status} tone={toneForStatus(u.status)} /></td>
                    <td className="px-5 py-4 text-right">
                      {u.email !== state.currentUser.email ? (
                        <button
                          type="button"
                          onClick={() => removeUser(u.id)}
                          className="inline-flex items-center gap-1 text-[12px] font-medium text-[#dc2626] hover:underline"
                        >
                          <Trash2 className="h-3.5 w-3.5" /> Remove Access
                        </button>
                      ) : (
                        <span className="text-[12px] text-[#64748b]">Owner</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 4. Role Permissions Matrix */}
      {tab === 'roles' && (
        <div className="rounded-[12px] border border-[#e2e8f0] bg-white shadow-xs">
          <div className="flex items-center justify-between border-b border-[#e2e8f0] px-6 py-4">
            <h2 className="text-[16px] font-semibold">Role Permissions Matrix</h2>
            <button
              type="button"
              onClick={() => setRoleOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-[8px] bg-[#004cb6] px-3.5 py-2 text-[13px] font-medium text-white"
            >
              <Plus className="h-4 w-4" /> New Role
            </button>
          </div>
          <div className="table-wrapper">
            <table className="w-full border-collapse text-left text-[13px]">
              <thead className="bg-[#f8fafc] text-[11px] font-semibold uppercase text-[#64748b]">
                <tr>
                  <th scope="col" className="px-5 py-3">Role</th>
                  {permColumns.map((col) => (
                    <th key={col.key} scope="col" className="px-3 py-3 text-center">{col.label}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e2e8f0]">
                {state.roles.map((r) => (
                  <tr key={r.id}>
                    <td className="px-5 py-4">
                      <p className="font-semibold text-[#0f172a]">{r.name}</p>
                      <p className="max-w-[260px] text-[11px] text-[#64748b]">{r.description}</p>
                    </td>
                    {permColumns.map((col) => (
                      <td key={col.key} className="px-3 py-4 text-center">
                        <input
                          type="checkbox"
                          aria-label={`${r.name} ${col.label} access`}
                          checked={r.permissions[col.key]}
                          onChange={() => toggleRolePermission(r.id, col.key)}
                          className="h-4 w-4 accent-[#004cb6]"
                        />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 5. Audit Logs */}
      {tab === 'audit' && (
        <div className="table-wrapper rounded-[12px] border border-[#e2e8f0] bg-white shadow-xs">
          <table className="w-full border-collapse text-left text-[13px]">
            <thead className="bg-[#f8fafc] text-[11px] font-semibold uppercase text-[#64748b]">
              <tr>
                <th scope="col" className="px-5 py-3">Timestamp</th>
                <th scope="col" className="px-5 py-3">Actor</th>
                <th scope="col" className="px-5 py-3">Module</th>
                <th scope="col" className="px-5 py-3">Action</th>
                <th scope="col" className="px-5 py-3">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e2e8f0]">
              {state.auditLogs.map((log) => (
                <tr key={log.id}>
                  <td className="whitespace-nowrap px-5 py-3.5 text-[12px] text-[#64748b]">{log.timestamp}</td>
                  <td className="px-5 py-3.5 font-medium text-[#0f172a]">{log.actor}</td>
                  <td className="px-5 py-3.5"><Badge label={log.module} tone="blue" /></td>
                  <td className="px-5 py-3.5 font-medium">{log.action}</td>
                  <td className="px-5 py-3.5 text-[#475569]">{log.details}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* 6. Notifications & Integrations */}
      {tab === 'notifications' && (
        <div className="rounded-[12px] border border-[#e2e8f0] bg-white p-6 shadow-xs">
          <h2 className="text-[16px] font-semibold">Event Notification Preferences</h2>
          <div className="mt-4 divide-y divide-[#e2e8f0]">
            {state.notificationPreferences.map((pref) => (
              <div key={pref.id} className="flex flex-wrap items-center justify-between gap-4 py-4 text-[13px]">
                <div>
                  <p className="font-semibold text-[#0f172a]">{pref.label}</p>
                  <p className="text-[12px] text-[#64748b]">{pref.description}</p>
                </div>
                <div className="flex items-center gap-6">
                  <label className="flex items-center gap-2">
                    <input type="checkbox" checked={pref.web} onChange={() => toggleNotificationPref(pref.id, 'web')} className="h-4 w-4 accent-[#004cb6]" />
                    Web Alert
                  </label>
                  <label className="flex items-center gap-2">
                    <input type="checkbox" checked={pref.email} onChange={() => toggleNotificationPref(pref.id, 'email')} className="h-4 w-4 accent-[#004cb6]" />
                    Email
                  </label>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Add Company Modal */}
      <Modal open={addCompanyOpen} onClose={() => setAddCompanyOpen(false)} title="Add New Company & Tax Compliance">
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            addCompany({
              name: compLegal,
              legalName: compLegal,
              entityType: compType,
              pan: compPan,
              state: compState,
              gstin: compGst,
              filingFrequency: compFreq,
              tan: compTan,
            });
            setAddCompanyOpen(false);
          }}
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1">
              <label htmlFor="set-comp-legal" className="block text-[12px] font-medium">Company Legal Name *</label>
              <input id="set-comp-legal" required value={compLegal} onChange={(e) => setCompLegal(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] px-3 py-2 text-[13px]" />
            </div>
            <div className="space-y-1">
              <label htmlFor="set-comp-type" className="block text-[12px] font-medium">Entity Type</label>
              <select id="set-comp-type" value={compType} onChange={(e) => setCompType(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] px-3 py-2 text-[13px]">
                <option>Private Limited (Pvt Ltd)</option>
                <option>Limited Liability Partnership (LLP)</option>
              </select>
            </div>
            <div className="space-y-1">
              <label htmlFor="set-comp-pan" className="block text-[12px] font-medium">PAN Number *</label>
              <input id="set-comp-pan" required value={compPan} onChange={(e) => setCompPan(e.target.value.toUpperCase())} className="w-full rounded-[8px] border border-[#e2e8f0] px-3 py-2 font-mono text-[13px]" />
            </div>
            <div className="space-y-1">
              <label htmlFor="set-comp-state" className="block text-[12px] font-medium">Registered State *</label>
              <input id="set-comp-state" required value={compState} onChange={(e) => setCompState(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] px-3 py-2 text-[13px]" />
            </div>
            <div className="space-y-1">
              <label htmlFor="set-comp-gst" className="block text-[12px] font-medium">15-Digit GSTIN</label>
              <input id="set-comp-gst" value={compGst} onChange={(e) => setCompGst(e.target.value.toUpperCase())} className="w-full rounded-[8px] border border-[#e2e8f0] px-3 py-2 font-mono text-[13px]" />
            </div>
            <div className="space-y-1">
              <label htmlFor="set-comp-freq" className="block text-[12px] font-medium">Filing Frequency</label>
              <select id="set-comp-freq" value={compFreq} onChange={(e) => setCompFreq(e.target.value as 'Monthly' | 'Quarterly')} className="w-full rounded-[8px] border border-[#e2e8f0] px-3 py-2 text-[13px]">
                <option value="Monthly">Monthly</option>
                <option value="Quarterly">Quarterly</option>
              </select>
            </div>
            <div className="space-y-1">
              <label htmlFor="set-comp-tan" className="block text-[12px] font-medium">10-Digit TAN (Optional)</label>
              <input id="set-comp-tan" value={compTan} onChange={(e) => setCompTan(e.target.value.toUpperCase())} className="w-full rounded-[8px] border border-[#e2e8f0] px-3 py-2 font-mono text-[13px]" />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setAddCompanyOpen(false)} className="rounded-[8px] border border-[#e2e8f0] px-4 py-2 text-[13px]">Cancel</button>
            <button type="submit" className="rounded-[8px] bg-[#004cb6] px-5 py-2 text-[13px] font-medium text-white">Save Company</button>
          </div>
        </form>
      </Modal>

      {/* Invite User Modal */}
      <Modal open={inviteOpen} onClose={() => setInviteOpen(false)} title="Invite User">
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            inviteUser({ name: invName, email: invEmail, phone: invPhone, role: invRole, companyScope: invScope });
            setInviteOpen(false);
          }}
        >
          <div className="space-y-1">
            <label htmlFor="set-inv-name" className="block text-[12px] font-medium">Full Name *</label>
            <input id="set-inv-name" required value={invName} onChange={(e) => setInvName(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] px-3 py-2 text-[13px]" />
          </div>
          <div className="space-y-1">
            <label htmlFor="set-inv-email" className="block text-[12px] font-medium">Work Email *</label>
            <input id="set-inv-email" type="email" required value={invEmail} onChange={(e) => setInvEmail(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] px-3 py-2 text-[13px]" />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1">
              <label htmlFor="set-inv-role" className="block text-[12px] font-medium">Role & Access Level</label>
              <select id="set-inv-role" value={invRole} onChange={(e) => setInvRole(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] px-3 py-2 text-[13px]">
                {state.roles.map((r) => <option key={r.id} value={r.name}>{r.name}</option>)}
              </select>
            </div>
            <div className="space-y-1">
              <label htmlFor="set-inv-scope" className="block text-[12px] font-medium">Company Scope</label>
              <select id="set-inv-scope" value={invScope} onChange={(e) => setInvScope(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] px-3 py-2 text-[13px]">
                <option>All Companies ({state.companies.length})</option>
                {state.companies.map((c) => <option key={c.id} value={c.name}>{c.name}</option>)}
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setInviteOpen(false)} className="rounded-[8px] border border-[#e2e8f0] px-4 py-2 text-[13px]">Cancel</button>
            <button type="submit" className="rounded-[8px] bg-[#004cb6] px-5 py-2 text-[13px] font-medium text-white">Send Invite</button>
          </div>
        </form>
      </Modal>

      {/* New Role Modal */}
      <Modal open={roleOpen} onClose={() => setRoleOpen(false)} title="Create New Role">
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            addRole(roleName, roleDesc, roleCopy);
            setRoleOpen(false);
          }}
        >
          <div className="space-y-1">
            <label htmlFor="set-role-name" className="block text-[12px] font-medium">Role Name *</label>
            <input id="set-role-name" required value={roleName} onChange={(e) => setRoleName(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] px-3 py-2 text-[13px]" />
          </div>
          <div className="space-y-1">
            <label htmlFor="set-role-copy" className="block text-[12px] font-medium">Copy Default Permissions From</label>
            <select id="set-role-copy" value={roleCopy} onChange={(e) => setRoleCopy(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] px-3 py-2 text-[13px]">
              {state.roles.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
            </select>
          </div>
          <div className="space-y-1">
            <label htmlFor="set-role-desc" className="block text-[12px] font-medium">Role Description</label>
            <textarea id="set-role-desc" rows={2} value={roleDesc} onChange={(e) => setRoleDesc(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] px-3 py-2 text-[13px]" />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setRoleOpen(false)} className="rounded-[8px] border border-[#e2e8f0] px-4 py-2 text-[13px]">Cancel</button>
            <button type="submit" className="rounded-[8px] bg-[#004cb6] px-5 py-2 text-[13px] font-medium text-white">Create Role</button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
