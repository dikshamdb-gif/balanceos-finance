import React, { useState } from 'react';
import { ArrowRight, Building2, Calendar, Check, CircleCheck, Landmark, Receipt, Users } from 'lucide-react';
import { useFinance } from '../../context/FinanceContext';
import { strongPassword } from '../../lib/password';
import { isHosted } from '../../lib/platform';
import type { AuthScreen } from '../../types/finance';
import { todayISO } from '../../utils/format';
import { CompanyFields, checkCompany, emptyCompany } from '../forms/CompanyFields';
import { Icon } from '../ui/Icon';
import { Field, plainBtn, primaryBtn, useConfirm } from '../ui/Kit';

const Brand: React.FC<{ dark?: boolean }> = ({ dark }) => (
  <div className="flex items-center gap-2">
    <span className="flex h-9 w-9 items-center justify-center rounded-[6px] bg-[#ea580c] text-white">
      <Icon name="logo" size={18} />
    </span>
    <span className={`font-semibold ${dark ? 'text-[32px] leading-[36px] tracking-[-0.3px] text-white' : 'text-[20px]'}`}>BalanceOS</span>
  </div>
);

const PANEL: Record<string, [string, string, string]> = {
  login: ['Welcome back to your financial command center.', 'Sign in to review cash flow, approve pending vendor bills, reconcile bank statements, and file GST returns.', 'Role-based enterprise security.'],
  signup: ['One workspace for every company and branch.', 'Track income, expenses, GST & TDS, invoices, employee loans, and partner withdrawals with real-time clarity.', 'Enterprise SMB Suite.'],
  'forgot-password': ['Account recovery with full audit traceability.', 'Confirm your details to set a new password and regain access to your multi-company workspace.', 'Role-based enterprise security.'],
  'create-password': ['Set a strong password for your workspace.', 'Use a unique password not shared with banking portals or external tax filing accounts.', 'Role-based enterprise security.'],
};

const Layout: React.FC<{ screen: string; title: string; text: string; children: React.ReactNode }> = ({ screen, title, text, children }) => (
  <div className="grid min-h-screen bg-white lg:grid-cols-[600px_1fr]">
    <aside className="flex flex-col justify-between gap-8 bg-[#0c234b] p-8 text-white lg:min-h-screen">
      <Brand dark />
      <div className="max-w-[430px]">
        <p className="text-[24px] font-bold leading-[32px] tracking-[-0.32px] lg:text-[32px] lg:leading-[40px]">{PANEL[screen][0]}</p>
        <p className="mt-4 text-[15px] leading-[22px] text-[#94a3b8]">{PANEL[screen][1]}</p>
        {screen === 'signup' && (
          <ul className="mt-6 space-y-2 text-[14px] leading-[20px]">
            {['Multi-company & multi-branch consolidation', 'Automated GST ITC & TDS tracking', 'Role-based access for owners, CAs & partners'].map((b) => (
              <li key={b} className="flex items-center gap-2">
                <CircleCheck className="h-4 w-4 shrink-0" /> {b}
              </li>
            ))}
          </ul>
        )}
      </div>
      <p className="text-[12px] text-[#94a3b8]">
        © {todayISO().slice(0, 4)} BalanceOS. {PANEL[screen][2]}
      </p>
    </aside>
    <main className="flex items-center justify-center p-6 sm:p-8">
      <div className="w-full max-w-[448px]">
        <h1 className="text-[24px] font-semibold leading-[32px] tracking-[-0.24px]">{title}</h1>
        <p className="mt-1 text-[14px] text-[#475569]">{text}</p>
        <div className="mt-6">{children}</div>
      </div>
    </main>
  </div>
);
const wide = `${primaryBtn} !h-[36px] w-full !text-[14px]`;
const link = 'font-medium text-[#004cb6] hover:underline';
const RULE = 'Minimum 8 characters with 1 number and 1 symbol.';

export const AuthAndOnboarding: React.FC = () => {
  const { state, setAuthScreen, signInUser, savePassword, createWorkspace, pushToast, setActivePage } = useFinance();
  const confirm = useConfirm();
  const screen = state.authScreen;
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [pass, setPass] = useState('');
  const [again, setAgain] = useState('');
  const [busy, setBusy] = useState(false);
  const [person, setPerson] = useState({ name: '', email: '', phone: '', pass: '' });
  const [orgName, setOrgName] = useState('');
  const [company, setCompany] = useState(emptyCompany);
  const month = Number(todayISO().slice(5, 7));
  const year = Number(todayISO().slice(0, 4));
  const [fy, setFy] = useState({ cycle: 'April 1 – March 31', from: `${month >= 4 ? year : year - 1}-04-01`, numbering: 'indian' as 'indian' | 'international' });
  const go = (s: AuthScreen) => {
    setPass('');
    setAgain('');
    setAuthScreen(s);
  };
  const submit = (fn: () => void | Promise<void>) => async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    await fn();
    setBusy(false);
  };
  const passOk = () => {
    if (!strongPassword(pass)) return pushToast('Use at least 8 characters with 1 number and 1 symbol', 'error'), false;
    if (pass !== again) return pushToast('The two passwords do not match', 'error'), false;
    return true;
  };
  const passFields = (a: string, b: string) => (
    <>
      <Field label={a} hint={RULE}>
        <input type="password" required autoComplete="new-password" value={pass} onChange={(e) => setPass(e.target.value)} />
      </Field>
      <Field label={b}>
        <input type="password" required autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} />
      </Field>
    </>
  );

  if (screen === 'login')
    return (
      <Layout screen={screen} title="Sign in to your account" text={`Enter your credentials to access ${state.organization.orgName || 'your workspace'}.`}>
        <form
          className="space-y-4"
          onSubmit={submit(async () => {
            const r = await signInUser(email, pass);
            if (r === 'new') {
              pushToast('Welcome! Choose your password to continue.', 'info');
              go('create-password');
            } else if (r === 'refused') setPass('');
          })}
        >
          <Field label="Work Email">
            <input type="email" required autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} />
          </Field>
          <div className="relative">
            <Field label="Password">
              <input type="password" required autoComplete="current-password" value={pass} onChange={(e) => setPass(e.target.value)} />
            </Field>
            <button type="button" className={`${link} absolute right-0 top-0 text-[11px]`} onClick={() => go('forgot-password')}>
              Forgot password?
            </button>
          </div>
          <button type="submit" disabled={busy} className={wide}>
            Sign In
          </button>
        </form>
        <p className="mt-6 text-center text-[14px] text-[#475569]">
          New to BalanceOS?{' '}
          <button type="button" className={link} onClick={() => go('signup')}>
            Create Workspace
          </button>
        </p>
      </Layout>
    );

  if (screen === 'signup')
    return (
      <Layout screen={screen} title="Create your workspace account" text="Start your guided setup in under 5 minutes.">
        <form
          className="space-y-4"
          onSubmit={submit(() => {
            if (!passOk()) return;
            setPerson({ ...person, pass });
            go('onboarding-welcome');
          })}
        >
          <Field label="Full Name">
            <input required autoComplete="name" value={person.name} onChange={(e) => setPerson({ ...person, name: e.target.value })} />
          </Field>
          <Field label="Work Email">
            <input type="email" required autoComplete="email" value={person.email} onChange={(e) => setPerson({ ...person, email: e.target.value })} />
          </Field>
          <Field label="Mobile Number">
            <input type="tel" required autoComplete="tel" value={person.phone} onChange={(e) => setPerson({ ...person, phone: e.target.value })} />
          </Field>
          {passFields('Password', 'Confirm Password')}
          <button type="submit" disabled={busy} className={wide}>
            Create Account
          </button>
        </form>
        <p className="mt-6 text-center text-[14px] text-[#475569]">
          Already have an account?{' '}
          <button type="button" className={link} onClick={() => go('login')}>
            Sign In
          </button>
        </p>
      </Layout>
    );

  if (screen === 'forgot-password')
    return (
      <Layout screen={screen} title="Reset your password" text="Enter the work email and mobile number saved in your profile.">
        <form
          className="space-y-4"
          onSubmit={submit(() => {
            const digits = (x: string) => x.replace(/\D/g, '').slice(-10);
            const u = state.users.find((x) => x.email.toLowerCase() === email.trim().toLowerCase());
            if (!u || digits(phone).length < 10 || digits(u.phone) !== digits(phone)) return pushToast('These details do not match any profile', 'error');
            go('create-password');
          })}
        >
          <Field label="Work Email">
            <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </Field>
          <Field label="Mobile Number">
            <input type="tel" required value={phone} onChange={(e) => setPhone(e.target.value)} />
          </Field>
          <button type="submit" className={wide}>
            Continue
          </button>
        </form>
        <p className="mt-6 text-center text-[14px]">
          <button type="button" className={link} onClick={() => go('login')}>
            Back to Sign In
          </button>
        </p>
      </Layout>
    );

  if (screen === 'create-password')
    return (
      <Layout screen={screen} title="Create new password" text={`Your new password for ${email || 'your account'}.`}>
        <form
          className="space-y-4"
          onSubmit={submit(async () => {
            if (!email) return go('login');
            if (passOk()) await savePassword(email, pass);
          })}
        >
          {passFields('New Password', 'Confirm New Password')}
          <button type="submit" disabled={busy} className={wide}>
            Save Password & Sign In
          </button>
        </form>
      </Layout>
    );

  // Someone already signed in can start a new workspace without signing up again.
  const owner = person.email ? person : { ...state.currentUser, pass: '' };
  const finish = async (page: 'dashboard' | 'banking' | 'invoices' | 'settings') => {
    if (state.companies.length && !(await confirm({ title: 'Open the new workspace?', text: `It replaces ${state.organization.orgName || 'the current one'} and its ${state.transactions.length} transactions in this browser. This can not be undone.`, confirmLabel: 'Replace and Open', danger: true }))) return;
    if (!createWorkspace({ user: owner, orgName, company, financialYearCycle: fy.cycle, booksFrom: fy.from, numbering: fy.numbering })) return;
    if (owner.pass) await savePassword(owner.email, owner.pass);
    setActivePage(page);
  };
  const first = owner.name.split(' ')[0];
  const top = (
    <header className="flex items-center justify-between px-6 py-5 sm:px-9">
      <Brand />
      <button type="button" className={`${link} text-[13px]`} onClick={() => go(state.companies.length && !person.email ? 'app' : 'login')}>
        {state.companies.length && !person.email ? 'Back to Workspace' : isHosted() ? '' : 'Sign Out'}
      </button>
    </header>
  );
  const box = 'rounded-[12px] border border-[#e2e8f0] bg-white p-6 sm:p-9';

  if (screen === 'onboarding-welcome')
    return (
      <div className="min-h-screen bg-white">
        {top}
        <main className={`${box} mx-4 mt-10 max-w-[936px] sm:mx-auto sm:mt-[12vh]`}>
          <div className="flex items-center justify-between text-[12px]">
            <span className="flex items-center gap-1.5 rounded-full bg-[#e0e7ff] px-2.5 py-1 font-medium text-[#1e40af]">
              <CircleCheck className="h-3.5 w-3.5" /> Workspace Setup
            </span>
            <span className="text-[#475569]">Estimated time: ~2 minutes</span>
          </div>
          <h1 className="mt-5 text-[28px] font-semibold tracking-[-0.3px]">Welcome to BalanceOS{first ? `, ${first}` : ''}.</h1>
          <p className="mt-2 text-[15px] leading-[24px] text-[#475569]">Let’s configure your financial workspace in quick steps. You can skip optional details and finish them later in Settings.</p>
          <div className="mt-7 grid gap-4 sm:grid-cols-2">
            {(
              [
                [Building2, 'Org & Tax Compliance'],
                [Calendar, 'Financial Year & Currency'],
              ] as const
            ).map(([I, t]) => (
              <div key={t} className="rounded-[8px] bg-[#f8fafc] p-5">
                <span className="flex h-10 w-10 items-center justify-center rounded-[8px] bg-[#e0e7ff] text-[#004cb6]">
                  <I className="h-5 w-5" />
                </span>
                <p className="mt-3 text-[16px] font-medium">{t}</p>
              </div>
            ))}
          </div>
          <div className="mt-8 flex justify-end">
            <button type="button" className={`${primaryBtn} !h-10 !px-6 !text-[14px]`} onClick={() => go('onboarding-org')}>
              Start Setup <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </main>
      </div>
    );

  if (screen === 'onboarding-complete')
    return (
      <div className="min-h-screen bg-white">
        {top}
        <main className={`${box} mx-4 mt-10 max-w-[936px] sm:mx-auto sm:mt-[16vh]`}>
          <div className="flex items-center gap-4">
            <span className="flex h-[54px] w-[54px] shrink-0 items-center justify-center rounded-full bg-[#dcfce7] text-[#15803d]">
              <Check className="h-6 w-6" />
            </span>
            <div>
              <h1 className="text-[22px] font-semibold">{orgName || 'Your workspace'} is ready.</h1>
              <p className="mt-1 text-[14px] text-[#475569]">
                {company.name} • {fy.cycle} • {company.gstin || 'GSTIN not added'}
              </p>
            </div>
          </div>
          <p className="mt-7 text-[13px] font-medium">Recommended next actions</p>
          <div className="mt-3 grid gap-3 sm:grid-cols-3">
            {(
              [
                [Landmark, 'Add Bank & Cash', 'banking'],
                [Receipt, 'Create an Invoice', 'invoices'],
                [Users, 'Invite Your Team', 'settings'],
              ] as const
            ).map(([I, t, page]) => (
              <button key={t} type="button" onClick={() => void finish(page)} className="flex h-[56px] items-center gap-3 rounded-[8px] border border-[#e2e8f0] px-4 text-[14px] font-medium hover:border-[#0b63e5]">
                <I className="h-5 w-5 text-[#004cb6]" /> {t}
              </button>
            ))}
          </div>
          <div className="mt-8 flex justify-between">
            <button type="button" className={`${plainBtn} !h-10`} onClick={() => go('onboarding-fy')}>
              Back
            </button>
            <button type="button" className={`${primaryBtn} !h-10 !px-6 !text-[14px]`} disabled={!orgName || !company.name || !owner.email} onClick={() => void finish('dashboard')}>
              Go to Dashboard <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </main>
      </div>
    );

  const step = screen === 'onboarding-org' ? 2 : 3;
  const sample = new Intl.NumberFormat(fy.numbering === 'indian' ? 'en-IN' : 'en-US').format(14285000);
  return (
    <div className="min-h-screen bg-white">
      {top}
      <div className="mx-auto grid max-w-[1140px] gap-8 px-4 pb-10 pt-8 md:grid-cols-[280px_1fr]">
        <aside>
          <p className="px-2 text-[11px] font-medium text-[#64748b]">WORKSPACE SETUP</p>
          <ol className="mt-3 space-y-1">
            {['Welcome', 'Organization & Structure', 'Financial Year & Currency', 'Setup Complete'].map((s, i) => (
              <li key={s} aria-current={step === i + 1 ? 'step' : undefined} className={`flex h-8 items-center gap-2 rounded-[8px] px-2 text-[14px] ${step === i + 1 ? 'bg-[#e0e7ff66] font-medium text-[#004cb6]' : 'text-[#475569]'}`}>
                <span className={`flex h-[18px] w-[18px] items-center justify-center rounded-full border ${step > i + 1 ? 'border-[#15803d] bg-[#15803d] text-white' : step === i + 1 ? 'border-[#004cb6]' : 'border-[#cbd5e1]'}`}>{step > i + 1 && <Check className="h-3 w-3" />}</span>
                {i + 1}. {s}
              </li>
            ))}
          </ol>
        </aside>
        <main className={box}>
          {step === 2 ? (
            <form
              className="space-y-5"
              onSubmit={submit(() => {
                const bad = checkCompany(company);
                if (bad) pushToast(bad, 'error');
                else go('onboarding-fy');
              })}
            >
              <div>
                <p className="text-[11px] font-medium text-[#64748b]">STEP 2 OF 4 • ORGANIZATION & STRUCTURE</p>
                <h1 className="mt-1 text-[20px] font-semibold">Set up your organization</h1>
              </div>
              <Field label="Organization / Group Name">
                <input required value={orgName} onChange={(e) => setOrgName(e.target.value)} />
              </Field>
              <CompanyFields value={company} onChange={setCompany} />
              <div className="flex justify-between pt-2">
                <button type="button" className={`${plainBtn} !h-10`} onClick={() => go('onboarding-welcome')}>
                  Back
                </button>
                <button type="submit" className={`${primaryBtn} !h-10 !px-6 !text-[14px]`}>
                  Save & Continue
                </button>
              </div>
            </form>
          ) : (
            <form className="space-y-5" onSubmit={submit(() => go('onboarding-complete'))}>
              <div>
                <p className="text-[11px] font-medium text-[#64748b]">STEP 3 OF 4 • ACCOUNTING PERIOD & CURRENCY</p>
                <h1 className="mt-1 text-[20px] font-semibold">Set your Financial year & Currency format</h1>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Financial Year Cycle">
                  <select value={fy.cycle} onChange={(e) => setFy({ ...fy, cycle: e.target.value, from: e.target.value.startsWith('April') ? `${month >= 4 ? year : year - 1}-04-01` : `${year}-01-01` })}>
                    <option>April 1 – March 31</option>
                    <option>January 1 – December 31</option>
                  </select>
                </Field>
                <Field label="Books Beginning From">
                  <input type="date" required value={fy.from} onChange={(e) => setFy({ ...fy, from: e.target.value })} />
                </Field>
                <Field label="Base Reporting Currency">
                  <input readOnly value="INR (₹) — Indian Rupee" />
                </Field>
                <Field label="Numbering Format">
                  <select value={fy.numbering} onChange={(e) => setFy({ ...fy, numbering: e.target.value as typeof fy.numbering })}>
                    <option value="indian">Indian Lakhs / Crores (₹ 1,42,85,000)</option>
                    <option value="international">International Millions (₹ 14,285,000)</option>
                  </select>
                </Field>
              </div>
              <div className="flex items-center justify-between rounded-[8px] bg-[#f8fafc] px-5 py-4">
                <div>
                  <p className="text-[11px] font-medium text-[#64748b]">PREVIEW</p>
                  <p className="mt-1 text-[16px] font-semibold">₹ {sample}</p>
                </div>
                <p className="text-[12px] text-[#475569]">{fy.cycle}</p>
              </div>
              <div className="flex justify-between pt-2">
                <button type="button" className={`${plainBtn} !h-10`} onClick={() => go('onboarding-org')}>
                  Back
                </button>
                <button type="submit" className={`${primaryBtn} !h-10 !px-6 !text-[14px]`}>
                  Save & Continue
                </button>
              </div>
            </form>
          )}
        </main>
      </div>
    </div>
  );
};
