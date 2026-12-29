import React, { useState } from 'react';
import { ArrowRight, Building2, Calendar, CheckCircle2, ShieldCheck } from 'lucide-react';
import logo from '../../assets/balanceos-logo.svg';
import { useFinance } from '../../context/FinanceContext';
import type { AuthScreen } from '../../types/finance';
import { todayISO } from '../../utils/format';
import { CompanyFields, checkCompany, emptyCompany } from '../forms/CompanyFields';
import { Field, plainBtn, primaryBtn, useConfirm } from '../ui/Kit';

const Brand: React.FC<{ small?: boolean }> = ({ small }) => (
  <div className="flex items-center gap-2.5">
    <span className={`flex items-center justify-center rounded-[6px] bg-[#ea580c] ${small ? 'h-8 w-8' : 'h-9 w-9'}`}>
      <img src={logo} alt="" className="h-5 w-5" />
    </span>
    <span className={`font-semibold tracking-tight ${small ? 'text-[18px]' : 'text-[28px] text-white'}`}>BalanceOS</span>
  </div>
);

const PANEL: Record<string, [string, string]> = {
  login: ['Welcome back to your financial command center.', 'See cash, bills, invoices and GST for every company in one place.'],
  'login-2fa': ['Two-step verification keeps your ledger protected.', 'Every sign-in is checked before bank balances and tax records open.'],
  signup: ['One workspace for every company and branch.', 'Track income, expenses, GST, TDS, invoices, loans and partner withdrawals.'],
  'signup-verify': ['Two-step verification keeps your ledger protected.', 'Confirm your work email to continue.'],
  'forgot-password': ['Get back into your workspace.', 'Reset your password with a code sent to your work email.'],
  'forgot-verify': ['Get back into your workspace.', 'Enter the code to set a new password.'],
  'create-password': ['Set a strong password for your workspace.', 'Use one that you do not use for banking or tax portals.'],
};

const Layout: React.FC<{ screen: string; title: string; text: string; children: React.ReactNode }> = ({ screen, title, text, children }) => (
  <div className="grid min-h-screen grid-cols-1 bg-white lg:grid-cols-12">
    <aside className="flex flex-col justify-between gap-8 bg-[#0c234b] p-8 text-white lg:col-span-5 lg:min-h-screen">
      <Brand />
      <div className="max-w-[448px] space-y-4">
        <p className="text-[24px] font-bold leading-tight tracking-[-0.5px] lg:text-[32px] lg:leading-[40px]">{PANEL[screen][0]}</p>
        <p className="text-[15px] leading-[22px] text-[#cbd5e1]">{PANEL[screen][1]}</p>
        {screen === 'signup' && (
          <ul className="space-y-2.5 pt-2 text-[14px]">
            {['Many companies in one view', 'GST credit and TDS worked out for you', 'Roles for owners, accountants and partners'].map((b) => (
              <li key={b} className="flex items-center gap-2.5">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-[#38bdf8]" /> {b}
              </li>
            ))}
          </ul>
        )}
      </div>
      <p className="text-[12px] text-[#cbd5e1]">Data is stored in this browser only.</p>
    </aside>
    <main className="flex items-center justify-center p-6 sm:p-8 lg:col-span-7">
      <div className="w-full max-w-[448px] space-y-6">
        <div>
          <h1 className="text-[24px] font-semibold tracking-[-0.25px]">{title}</h1>
          <p className="mt-1 text-[14px] text-[#475569]">{text}</p>
        </div>
        {children}
      </div>
    </main>
  </div>
);
const Note: React.FC<{ children: React.ReactNode }> = ({ children }) => <p className="rounded-[8px] border border-[#fde68a] bg-[#fffbeb] p-3 text-[12px] text-[#92400e]">{children}</p>;
const wide = `${primaryBtn} w-full !py-2.5 !text-[14px]`;
const link = 'font-medium text-[#004cb6] hover:underline';
const STEPS = ['Welcome', 'Organization & Tax', 'Financial Year', 'Setup Complete'];
const strong = (p: string) => p.length >= 8 && /[A-Z]/.test(p) && /\d/.test(p) && /[^A-Za-z0-9]/.test(p);

export const AuthAndOnboarding: React.FC = () => {
  const { state, setAuthScreen, signInUser, createWorkspace, pushToast } = useFinance();
  const confirm = useConfirm();
  const screen = state.authScreen;
  const [email, setEmail] = useState('');
  const [pass, setPass] = useState('');
  const [again, setAgain] = useState('');
  const [code, setCode] = useState('');
  const [person, setPerson] = useState({ name: '', email: '', phone: '' });
  const [orgName, setOrgName] = useState('');
  const [company, setCompany] = useState(emptyCompany);
  const month = Number(todayISO().slice(5, 7));
  const year = Number(todayISO().slice(0, 4));
  const [fy, setFy] = useState({ cycle: 'April 1 – March 31', from: `${month >= 4 ? year : year - 1}-04-01`, numbering: 'indian' as 'indian' | 'international' });
  const go = (s: AuthScreen) => {
    setPass('');
    setAgain('');
    setCode('');
    setAuthScreen(s);
  };
  const submit = (fn: () => void) => (e: React.FormEvent) => {
    e.preventDefault();
    fn();
  };
  const setNewPass = (next: AuthScreen) => {
    if (!strong(pass)) return pushToast('Use 8 or more characters with a capital letter, a number and a symbol', 'error');
    if (pass !== again) return pushToast('The two passwords do not match', 'error');
    go(next);
  };
  const passFields = (
    <>
      <Field label="Password" hint="8 or more characters with a capital letter, a number and a symbol">
        <input type="password" required autoComplete="new-password" value={pass} onChange={(e) => setPass(e.target.value)} />
      </Field>
      <Field label="Password again">
        <input type="password" required autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} />
      </Field>
    </>
  );

  if (screen === 'login')
    return (
      <Layout screen={screen} title="Sign in to your account" text={state.organization.orgName ? `Continue to ${state.organization.orgName}.` : 'Continue to your workspace.'}>
        <form className="space-y-4" onSubmit={submit(() => signInUser(email) && setPass(''))}>
          <Field label="Work email">
            <input type="email" required autoComplete="username" list="team-emails" value={email} onChange={(e) => setEmail(e.target.value)} />
          </Field>
          <datalist id="team-emails">
            {state.users.map((u) => (
              <option key={u.id} value={u.email}>
                {u.role}
              </option>
            ))}
          </datalist>
          <Field label="Password">
            <input type="password" required autoComplete="off" value={pass} onChange={(e) => setPass(e.target.value)} />
          </Field>
          <Note>Local version: the email must belong to someone in Settings → Users. The password is not checked or saved, so type anything, not a real one.</Note>
          <button type="submit" className={wide}>
            Sign In
          </button>
        </form>
        <p className="flex justify-between text-[13px]">
          <button type="button" className={link} onClick={() => go('forgot-password')}>
            Forgot password?
          </button>
          <button type="button" className={link} onClick={() => go('signup')}>
            Create workspace
          </button>
        </p>
      </Layout>
    );

  if (screen === 'signup')
    return (
      <Layout screen={screen} title="Create your workspace account" text="Setup takes about two minutes.">
        <form className="space-y-4" onSubmit={submit(() => setNewPass('signup-verify'))}>
          <Field label="Full name">
            <input required value={person.name} onChange={(e) => setPerson({ ...person, name: e.target.value })} />
          </Field>
          <Field label="Work email">
            <input type="email" required value={person.email} onChange={(e) => setPerson({ ...person, email: e.target.value })} />
          </Field>
          <Field label="Mobile number (optional)">
            <input type="tel" value={person.phone} onChange={(e) => setPerson({ ...person, phone: e.target.value })} />
          </Field>
          {passFields}
          <Note>Local version: the password is not saved. Do not use a real one.</Note>
          <button type="submit" className={wide}>
            Create Account
          </button>
        </form>
        <p className="text-center text-[14px] text-[#475569]">
          Already have an account?{' '}
          <button type="button" className={link} onClick={() => go('login')}>
            Sign in
          </button>
        </p>
      </Layout>
    );

  if (screen === 'login-2fa' || screen === 'signup-verify' || screen === 'forgot-verify') {
    const to = screen === 'login-2fa' ? state.currentUser.email : screen === 'signup-verify' ? person.email : email;
    return (
      <Layout screen={screen} title={screen === 'login-2fa' ? 'Verify your identity' : 'Check your email'} text={`Enter the 6-digit code for ${to || 'your email'}.`}>
        <form className="space-y-4" onSubmit={submit(() => go(screen === 'login-2fa' ? 'app' : screen === 'signup-verify' ? 'onboarding-welcome' : 'create-password'))}>
          <Field label="6-digit code">
            <input inputMode="numeric" pattern="\d{6}" title="6 digits" maxLength={6} required value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} />
          </Field>
          <Note>Local version: no code is sent. Type any 6 digits.</Note>
          <button type="submit" className={wide}>
            Verify & Continue
          </button>
        </form>
        <button type="button" className={`${link} text-[13px]`} onClick={() => go('login')}>
          Back to sign in
        </button>
      </Layout>
    );
  }

  if (screen === 'forgot-password')
    return (
      <Layout screen={screen} title="Reset your password" text="Enter your work email.">
        <form className="space-y-4" onSubmit={submit(() => go('forgot-verify'))}>
          <Field label="Work email">
            <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </Field>
          <button type="submit" className={wide}>
            Continue
          </button>
        </form>
        <button type="button" className={`${link} text-[13px]`} onClick={() => go('login')}>
          Back to sign in
        </button>
      </Layout>
    );

  if (screen === 'create-password')
    return (
      <Layout screen={screen} title="Create new password" text={email ? `For ${email}.` : 'Choose a new password.'}>
        <form className="space-y-4" onSubmit={submit(() => setNewPass('login'))}>
          {passFields}
          <Note>Local version: passwords are not saved.</Note>
          <button type="submit" className={wide}>
            Save New Password
          </button>
        </form>
      </Layout>
    );

  const step = screen === 'onboarding-welcome' ? 1 : screen === 'onboarding-org' ? 2 : screen === 'onboarding-fy' ? 3 : 4;
  // Someone already signed in can start a new workspace without signing up again.
  const owner = person.email ? person : { name: state.currentUser.name, email: state.currentUser.email, phone: state.currentUser.phone };
  const finish = async () => {
    if (state.companies.length && !(await confirm({ title: 'Replace what is here now?', text: `Your new workspace replaces ${state.organization.orgName || 'the current one'} and its ${state.transactions.length} entries. Take a backup in Settings first if you need it.`, confirmLabel: 'Replace and open', danger: true }))) return;
    createWorkspace({ user: owner, orgName, company, financialYearCycle: fy.cycle, booksFrom: fy.from, numbering: fy.numbering });
  };
  return (
    <div className="min-h-screen bg-[#f8fafc] p-4 sm:p-6 lg:p-10">
      <div className="mx-auto max-w-[1040px]">
        <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <Brand small />
          <button type="button" className={`${link} text-[13px]`} onClick={() => go(state.companies.length ? 'app' : 'login')}>
            {state.companies.length ? 'Go to current workspace →' : 'Back to sign in'}
          </button>
        </div>
        <ol aria-label="Setup steps" className="mb-8 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {STEPS.map((s, i) => (
            <li key={s} aria-current={step === i + 1 ? 'step' : undefined} className={`rounded-[10px] border px-3.5 py-2.5 text-[13px] ${step === i + 1 ? 'border-[#004cb6] bg-white font-semibold text-[#004cb6]' : step > i + 1 ? 'border-[#bbf7d0] bg-[#f0fdf4] font-medium text-[#15803d]' : 'border-[#e2e8f0] bg-white text-[#64748b]'}`}>
              {i + 1}. {s}
            </li>
          ))}
        </ol>
        <div className="rounded-[12px] border border-[#e2e8f0] bg-white p-5 shadow-xs sm:p-8">
          {step === 1 && (
            <div className="space-y-6">
              <div>
                <h1 className="text-[28px] font-bold tracking-tight">Welcome{owner.name ? `, ${owner.name.split(' ')[0]}` : ''}.</h1>
                <p className="mt-2 text-[15px] text-[#475569]">Two short forms, then you can add your accounts.</p>
              </div>
              <div className="grid gap-4 sm:grid-cols-3">
                {(
                  [
                    [Building2, 'Organization & Tax', 'Company name, state, GSTIN, PAN and TAN.'],
                    [Calendar, 'Financial Year', 'When your year and your books begin.'],
                    [ShieldCheck, 'Roles', 'You start as the Founder with full access.'],
                  ] as const
                ).map(([Icon, t, d]) => (
                  <div key={t} className="rounded-[10px] border border-[#e2e8f0] bg-[#f8fafc] p-4">
                    <Icon className="h-5 w-5 text-[#004cb6]" />
                    <h2 className="mt-3 text-[15px] font-semibold">{t}</h2>
                    <p className="mt-1 text-[13px] text-[#475569]">{d}</p>
                  </div>
                ))}
              </div>
              <button type="button" className={primaryBtn} onClick={() => go('onboarding-org')}>
                Start setup <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          )}
          {step === 2 && (
            <form
              className="space-y-6"
              onSubmit={submit(() => {
                const bad = checkCompany(company);
                if (bad) pushToast(bad, 'error');
                else go('onboarding-fy');
              })}
            >
              <h1 className="text-[22px] font-semibold">Your organization and first company</h1>
              <Field label="Organization or group name">
                <input required value={orgName} onChange={(e) => setOrgName(e.target.value)} />
              </Field>
              <CompanyFields value={company} onChange={setCompany} />
              <div className="flex justify-between">
                <button type="button" className={plainBtn} onClick={() => go('onboarding-welcome')}>
                  Back
                </button>
                <button type="submit" className={primaryBtn}>
                  Continue
                </button>
              </div>
            </form>
          )}
          {step === 3 && (
            <form className="space-y-6" onSubmit={submit(() => go('onboarding-complete'))}>
              <h1 className="text-[22px] font-semibold">Financial year and number style</h1>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Financial year">
                  <select value={fy.cycle} onChange={(e) => setFy({ ...fy, cycle: e.target.value, from: e.target.value.startsWith('April') ? `${month >= 4 ? year : year - 1}-04-01` : `${year}-01-01` })}>
                    <option>April 1 – March 31</option>
                    <option>January 1 – December 31</option>
                  </select>
                </Field>
                <Field label="Books start from">
                  <input type="date" required value={fy.from} onChange={(e) => setFy({ ...fy, from: e.target.value })} />
                </Field>
                <Field label="Number style" hint="Books are kept in Indian rupees. Dollar invoices are converted.">
                  <select value={fy.numbering} onChange={(e) => setFy({ ...fy, numbering: e.target.value as typeof fy.numbering })}>
                    <option value="indian">Lakhs and crores (1,42,85,000)</option>
                    <option value="international">Millions (14,285,000)</option>
                  </select>
                </Field>
              </div>
              <div className="flex justify-between">
                <button type="button" className={plainBtn} onClick={() => go('onboarding-org')}>
                  Back
                </button>
                <button type="submit" className={primaryBtn}>
                  Continue
                </button>
              </div>
            </form>
          )}
          {step === 4 && (
            <div className="space-y-6">
              <div className="flex items-center gap-3">
                <CheckCircle2 className="h-8 w-8 text-[#16a34a]" />
                <h1 className="text-[22px] font-semibold">{orgName || 'Your workspace'} is ready to open</h1>
              </div>
              <dl className="grid gap-4 rounded-[10px] bg-[#f8fafc] p-5 text-[13px] sm:grid-cols-3">
                {[
                  ['Company', company.name],
                  ['GSTIN', company.gstin || 'Not added'],
                  ['State', company.state],
                  ['Financial year', fy.cycle],
                  ['Books start from', fy.from],
                  ['Owner', owner.email],
                ].map(([k, v]) => (
                  <div key={k}>
                    <dt className="text-[#64748b]">{k}</dt>
                    <dd className="font-semibold">{v || '—'}</dd>
                  </div>
                ))}
              </dl>
              <div className="flex justify-between">
                <button type="button" className={plainBtn} onClick={() => go('onboarding-fy')}>
                  Back
                </button>
                <button type="button" className={primaryBtn} disabled={!orgName || !company.name || !owner.email} onClick={() => void finish()}>
                  Open my workspace
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
