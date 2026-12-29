import React, { useState } from 'react';
import { useFinance } from '../../context/FinanceContext';
import { hasPassword, strongPassword } from '../../lib/password';
import { isHosted } from '../../lib/platform';
import { Avatar } from '../layout/AppShell';
import { Field, FormFoot, card, plainBtn, primaryBtn } from '../ui/Kit';
import { Modal } from '../ui/Modal';

export const ProfilePage: React.FC = () => {
  const { state, updateCurrentUser, savePassword, setAuthScreen, pushToast } = useFinance();
  const me = state.currentUser;
  const [f, setF] = useState({ name: me.name, email: me.email, phone: me.phone, home: me.defaultCompanyId });
  const [open, setOpen] = useState(false);
  const [p, setP] = useState({ now: '', next: '', again: '' });
  const known = hasPassword(me.email);
  const block = 'flex flex-wrap items-center justify-between gap-3 rounded-[8px] border border-[#e2e8f0] px-4 py-3.5';
  return (
    <div className={`${card} divide-y divide-[#e2e8f0]`}>
      <form
        className="space-y-5 p-6"
        onSubmit={(e) => {
          e.preventDefault();
          updateCurrentUser({ name: f.name.trim(), email: f.email, phone: f.phone, defaultCompanyId: f.home });
        }}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Avatar name={me.name} size={44} />
            <div>
              <p className="text-[16px] font-semibold">{me.name}</p>
              <p className="text-[12px] text-[#475569]">{me.role}</p>
            </div>
          </div>
          <button type="submit" className={primaryBtn}>
            Save Profile
          </button>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Full Name">
            <input required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
          </Field>
          <Field label="Work Email">
            <input type="email" required readOnly={known} title={known ? 'Your password is linked to this email' : undefined} value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
          </Field>
          <Field label="Mobile Number">
            <input type="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} />
          </Field>
          <Field label="Default Landing Company">
            <select value={f.home} onChange={(e) => setF({ ...f, home: e.target.value })}>
              <option value="all">{state.organization.orgName} (Consolidated)</option>
              {state.companies.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </Field>
        </div>
      </form>
      {!isHosted() && (
        <>
          <section className="space-y-4 p-6">
            <h2 className="text-[16px] font-semibold">Password & Security</h2>
            <div className={block}>
              <div>
                <p className="text-[13px] font-medium">Account Password</p>
                <p className="mt-0.5 text-[12px] text-[#64748b]">{known ? 'You sign in with your work email and this password.' : 'Not set yet. You choose it here or the next time you sign in.'}</p>
              </div>
              <button type="button" className={plainBtn} onClick={() => setOpen(true)}>
                {known ? 'Change Password' : 'Set Password'}
              </button>
            </div>
          </section>
          <section className="space-y-4 p-6">
            <h2 className="text-[16px] font-semibold">Active Session</h2>
            <div className={block}>
              <div>
                <p className="text-[13px] font-medium">This browser</p>
                <p className="mt-0.5 text-[12px] text-[#64748b]">Signed in as {me.email}</p>
              </div>
              <button type="button" className={plainBtn} onClick={() => setAuthScreen('login')}>
                Sign Out
              </button>
            </div>
          </section>
        </>
      )}
      <Modal open={open} onClose={() => setOpen(false)} title={known ? 'Change Password' : 'Set Password'} maxWidthClass="max-w-[448px]">
        <form
          className="space-y-4"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!strongPassword(p.next)) return pushToast('Use at least 8 characters with 1 number and 1 symbol', 'error');
            if (p.next !== p.again) return pushToast('The two passwords do not match', 'error');
            if (await savePassword(me.email, p.next, p.now)) {
              setP({ now: '', next: '', again: '' });
              setOpen(false);
            }
          }}
        >
          {known && (
            <Field label="Current Password">
              <input type="password" required autoComplete="current-password" value={p.now} onChange={(e) => setP({ ...p, now: e.target.value })} />
            </Field>
          )}
          <Field label="New Password" hint="Minimum 8 characters with 1 number and 1 symbol.">
            <input type="password" required autoComplete="new-password" value={p.next} onChange={(e) => setP({ ...p, next: e.target.value })} />
          </Field>
          <Field label="Confirm New Password">
            <input type="password" required autoComplete="new-password" value={p.again} onChange={(e) => setP({ ...p, again: e.target.value })} />
          </Field>
          <FormFoot onCancel={() => setOpen(false)} />
        </form>
      </Modal>
    </div>
  );
};
