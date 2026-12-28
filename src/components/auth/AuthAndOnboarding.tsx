import React, { useState } from 'react';
import { ArrowRight, CheckCircle2, ShieldCheck, Building2, Calendar, Sparkles } from 'lucide-react';
import { useFinance } from '../../context/FinanceContext';

const BrandPanel: React.FC<{
  headline: string;
  subtitle: string;
  bullets?: string[];
  footer?: string;
}> = ({
  headline,
  subtitle,
  bullets,
  footer = '© 2026 BalanceOS. Role-based enterprise security.',
}) => (
  <aside className="flex flex-col justify-between bg-[#0c234b] p-8 text-white lg:col-span-5 lg:min-h-screen">
    <div className="flex items-center gap-2.5">
      <div className="flex h-9 w-9 items-center justify-center rounded-[6px] bg-[#ea580c]">
        <img src="/assets/balanceos-logo.svg" alt="BalanceOS" className="h-5 w-5" />
      </div>
      <span className="text-[28px] font-semibold tracking-tight text-white">BalanceOS</span>
    </div>

    <div className="my-12 max-w-[448px] space-y-4">
      <h1 className="text-[32px] font-bold leading-[40px] tracking-[-0.5px] text-white">{headline}</h1>
      <p className="text-[15px] leading-[22px] text-[#94a3b8]">{subtitle}</p>
      {bullets && (
        <ul className="space-y-2.5 pt-2">
          {bullets.map((b) => (
            <li key={b} className="flex items-center gap-2.5 text-[14px] text-white">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-[#38bdf8]" />
              <span>{b}</span>
            </li>
          ))}
        </ul>
      )}
    </div>

    <p className="text-[12px] text-[#94a3b8]">{footer}</p>
  </aside>
);

export const AuthAndOnboarding: React.FC = () => {
  const {
    state,
    setAuthScreen,
    signInUser,
    signUpUser,
    completeOnboardingOrg,
    completeOnboardingFy,
    finishOnboarding,
    pushToast,
  } = useFinance();

  const screen = state.authScreen;

  // Sign In
  const [loginEmail, setLoginEmail] = useState(state.currentUser.email || 'arjun@madbrains.in');
  const [loginPass, setLoginPass] = useState('MadBrains@2026!');

  // Sign Up
  const [fullName, setFullName] = useState('Arjun Mehta');
  const [workEmail, setWorkEmail] = useState('arjun@madbrains.in');
  const [mobile, setMobile] = useState('+91 98450 12345');
  const [password, setPassword] = useState('MadBrains@2026!');
  const [confirmPass, setConfirmPass] = useState('MadBrains@2026!');

  // Codes
  const [otpCode, setOtpCode] = useState('482910');
  const [trustDevice, setTrustDevice] = useState(true);
  const [newPassword, setNewPassword] = useState('BalanceOS#2026!');
  const [confirmNewPassword, setConfirmNewPassword] = useState('BalanceOS#2026!');

  // Onboarding Org
  const [orgGroupName, setOrgGroupName] = useState(state.organization.orgName || 'MadBrains Group');
  const [companyLegalName, setCompanyLegalName] = useState('MadBrains Technologies LLP');
  const [entityType, setEntityType] = useState('Limited Liability Partnership (LLP)');
  const [panNumber, setPanNumber] = useState('AABCM9876D');
  const [regState, setRegState] = useState('Karnataka');
  const [gstin, setGstin] = useState('29AABCM9876D1Z4');
  const [filingFreq, setFilingFreq] = useState<'Monthly' | 'Quarterly'>('Monthly');
  const [tanNumber, setTanNumber] = useState('BLRM12345E');

  // Onboarding FY
  const [fyCycle, setFyCycle] = useState('April 1 – March 31 (Indian FY 2025–26)');
  const [booksFrom, setBooksFrom] = useState('2025-04-01');
  const [baseCurrency, setBaseCurrency] = useState<'INR' | 'USD'>('INR');
  const [numberingFormat, setNumberingFormat] = useState<'indian' | 'international'>('indian');

  if (screen === 'signup') {
    return (
      <div className="grid min-h-screen grid-cols-1 bg-white lg:grid-cols-12">
        <BrandPanel
          headline="One workspace for every company and branch."
          subtitle="Track income, expenses, GST & TDS, invoices, employee loans, and partner withdrawals with real-time clarity."
          bullets={[
            'Multi-company & multi-branch consolidation',
            'Automated GST ITC & TDS 194J/194C tracking',
            'Role-based access for owners, CAs & partners',
          ]}
          footer="© 2026 BalanceOS. Enterprise SMB Suite."
        />
        <main className="flex items-center justify-center p-8 lg:col-span-7">
          <div className="w-full max-w-[448px] space-y-6">
            <div>
              <h2 className="text-[24px] font-semibold tracking-[-0.25px] text-[#0f172a]">
                Create your workspace account
              </h2>
              <p className="mt-1 text-[14px] text-[#475569]">Start your guided setup in under 5 minutes.</p>
            </div>
            <form
              className="space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                if (password !== confirmPass) {
                  pushToast('Passwords do not match', 'error');
                  return;
                }
                signUpUser(fullName, workEmail, mobile);
              }}
            >
              <div className="space-y-1">
                <label htmlFor="su-name" className="block text-[12px] font-medium text-[#0f172a]">
                  Full Name
                </label>
                <input
                  id="su-name"
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full rounded-[8px] border border-[#e2e8f0] px-3 py-2 text-[14px]"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="su-email" className="block text-[12px] font-medium text-[#0f172a]">
                  Work Email
                </label>
                <input
                  id="su-email"
                  type="email"
                  required
                  value={workEmail}
                  onChange={(e) => setWorkEmail(e.target.value)}
                  className="w-full rounded-[8px] border border-[#e2e8f0] px-3 py-2 text-[14px]"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="su-phone" className="block text-[12px] font-medium text-[#0f172a]">
                  Mobile Number
                </label>
                <input
                  id="su-phone"
                  type="tel"
                  required
                  value={mobile}
                  onChange={(e) => setMobile(e.target.value)}
                  className="w-full rounded-[8px] border border-[#e2e8f0] px-3 py-2 text-[14px]"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="su-pass" className="block text-[12px] font-medium text-[#0f172a]">
                  Password
                </label>
                <input
                  id="su-pass"
                  type="password"
                  minLength={8}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-[8px] border border-[#e2e8f0] px-3 py-2 text-[14px]"
                />
                <p className="text-[12px] text-[#475569]">Minimum 8 characters with 1 number and 1 symbol.</p>
              </div>
              <div className="space-y-1">
                <label htmlFor="su-cpass" className="block text-[12px] font-medium text-[#0f172a]">
                  Confirm Password
                </label>
                <input
                  id="su-cpass"
                  type="password"
                  minLength={8}
                  required
                  value={confirmPass}
                  onChange={(e) => setConfirmPass(e.target.value)}
                  className="w-full rounded-[8px] border border-[#e2e8f0] px-3 py-2 text-[14px]"
                />
              </div>
              <button
                type="submit"
                className="w-full rounded-[8px] bg-[#004cb6] py-2.5 text-[14px] font-medium text-white hover:bg-[#0b63e5]"
              >
                Create Account & Verify Email
              </button>
            </form>
            <p className="text-center text-[14px] text-[#475569]">
              Already have an account?{' '}
              <button type="button" onClick={() => setAuthScreen('login')} className="font-medium text-[#004cb6] hover:underline">
                Sign In
              </button>
            </p>
          </div>
        </main>
      </div>
    );
  }

  if (screen === 'signup-verify' || screen === 'login-2fa' || screen === 'forgot-verify') {
    const is2fa = screen === 'login-2fa';
    const isForgot = screen === 'forgot-verify';
    return (
      <div className="grid min-h-screen grid-cols-1 bg-white lg:grid-cols-12">
        <BrandPanel
          headline={
            isForgot
              ? 'Account recovery with full audit traceability.'
              : 'Two-step verification keeps your ledger protected.'
          }
          subtitle={
            isForgot
              ? 'Confirm your recovery code to set a new password and regain access to your multi-company workspace.'
              : 'Every sign-in to MadBrains Group is verified to safeguard company bank balances, GST filings, and partner records.'
          }
        />
        <main className="flex items-center justify-center p-8 lg:col-span-7">
          <div className="w-full max-w-[448px] space-y-6">
            <div>
              <h2 className="text-[24px] font-semibold tracking-[-0.25px] text-[#0f172a]">
                {isForgot ? 'Check your email' : is2fa ? 'Verify your identity' : 'Verify your work email'}
              </h2>
              <p className="mt-1 text-[14px] text-[#475569]">
                Enter the 6-digit verification code sent to <span className="font-medium text-[#0f172a]">{state.currentUser.email}</span> to continue.
              </p>
            </div>
            <form
              className="space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                if (isForgot) setAuthScreen('create-password');
                else if (is2fa) setAuthScreen('app');
                else setAuthScreen('onboarding-welcome');
              }}
            >
              <div className="space-y-1">
                <label htmlFor="otp-code" className="block text-[12px] font-medium text-[#0f172a]">
                  {isForgot ? 'Password Reset Code' : '6-Digit Verification Code'}
                </label>
                <input
                  id="otp-code"
                  type="text"
                  inputMode="numeric"
                  pattern="\d{6}"
                  maxLength={6}
                  required
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value)}
                  className="w-full rounded-[8px] border border-[#e2e8f0] px-3 py-2.5 text-center font-mono text-[18px] tracking-[0.4em]"
                />
              </div>
              {!isForgot && (
                <label className="flex items-center gap-2 text-[13px] text-[#475569]">
                  <input
                    type="checkbox"
                    checked={trustDevice}
                    onChange={(e) => setTrustDevice(e.target.checked)}
                    className="h-4 w-4 rounded accent-[#004cb6]"
                  />
                  Trust this browser for 30 days on BalanceOS
                </label>
              )}
              <button
                type="submit"
                className="w-full rounded-[8px] bg-[#004cb6] py-2.5 text-[14px] font-medium text-white hover:bg-[#0b63e5]"
              >
                Verify & Continue
              </button>
            </form>
            <div className="flex items-center justify-between text-[13px] text-[#475569]">
              <button
                type="button"
                onClick={() => pushToast('Verification code resent to ' + state.currentUser.email, 'info')}
                className="font-medium text-[#004cb6] hover:underline"
              >
                Resend Code
              </button>
              <button type="button" onClick={() => setAuthScreen('login')} className="hover:underline">
                Back to Sign In
              </button>
            </div>
          </div>
        </main>
      </div>
    );
  }

  if (screen === 'forgot-password') {
    return (
      <div className="grid min-h-screen grid-cols-1 bg-white lg:grid-cols-12">
        <BrandPanel
          headline="Account recovery with full audit traceability."
          subtitle="Resetting your password logs a security audit event across MadBrains Group."
        />
        <main className="flex items-center justify-center p-8 lg:col-span-7">
          <div className="w-full max-w-[448px] space-y-6">
            <div>
              <h2 className="text-[24px] font-semibold tracking-[-0.25px]">Reset your password</h2>
              <p className="mt-1 text-[14px] text-[#475569]">Enter your work email and we will send a 6-digit recovery code.</p>
            </div>
            <form
              className="space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                setAuthScreen('forgot-verify');
              }}
            >
              <div className="space-y-1">
                <label htmlFor="fp-email" className="block text-[12px] font-medium">
                  Work Email
                </label>
                <input
                  id="fp-email"
                  type="email"
                  required
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  className="w-full rounded-[8px] border border-[#e2e8f0] px-3 py-2 text-[14px]"
                />
              </div>
              <button
                type="submit"
                className="w-full rounded-[8px] bg-[#004cb6] py-2.5 text-[14px] font-medium text-white hover:bg-[#0b63e5]"
              >
                Send Recovery Code
              </button>
            </form>
            <button type="button" onClick={() => setAuthScreen('login')} className="text-[13px] font-medium text-[#004cb6] hover:underline">
              Back to Sign In
            </button>
          </div>
        </main>
      </div>
    );
  }

  if (screen === 'create-password') {
    return (
      <div className="grid min-h-screen grid-cols-1 bg-white lg:grid-cols-12">
        <BrandPanel
          headline="Set a strong password for your workspace."
          subtitle="Use a unique password not shared with banking portals or external tax filing accounts."
        />
        <main className="flex items-center justify-center p-8 lg:col-span-7">
          <div className="w-full max-w-[448px] space-y-6">
            <div>
              <h2 className="text-[24px] font-semibold tracking-[-0.25px]">Create new password</h2>
              <p className="mt-1 text-[14px] text-[#475569]">
                Your new password for {state.currentUser.email} must be different from previously used passwords.
              </p>
            </div>
            <form
              className="space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                if (newPassword !== confirmNewPassword) {
                  pushToast('Passwords do not match', 'error');
                  return;
                }
                pushToast('Password updated successfully');
                setAuthScreen('login');
              }}
            >
              <div className="space-y-1">
                <label htmlFor="np-1" className="block text-[12px] font-medium">
                  New Password
                </label>
                <input
                  id="np-1"
                  type="password"
                  minLength={8}
                  required
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full rounded-[8px] border border-[#e2e8f0] px-3 py-2 text-[14px]"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="np-2" className="block text-[12px] font-medium">
                  Confirm New Password
                </label>
                <input
                  id="np-2"
                  type="password"
                  minLength={8}
                  required
                  value={confirmNewPassword}
                  onChange={(e) => setConfirmNewPassword(e.target.value)}
                  className="w-full rounded-[8px] border border-[#e2e8f0] px-3 py-2 text-[14px]"
                />
              </div>
              <div className="rounded-[8px] bg-[#f8fafc] p-3 text-[12px] text-[#475569]">
                <p className="font-semibold text-[#0f172a]">PASSWORD REQUIREMENTS</p>
                <ul className="mt-1 list-disc pl-4 space-y-0.5">
                  <li>At least 8 characters long</li>
                  <li>Includes at least 1 uppercase letter, number & symbol</li>
                </ul>
              </div>
              <button
                type="submit"
                className="w-full rounded-[8px] bg-[#004cb6] py-2.5 text-[14px] font-medium text-white hover:bg-[#0b63e5]"
              >
                Save New Password
              </button>
            </form>
          </div>
        </main>
      </div>
    );
  }

  if (screen === 'login') {
    return (
      <div className="grid min-h-screen grid-cols-1 bg-white lg:grid-cols-12">
        <BrandPanel
          headline="Welcome back to your financial command center."
          subtitle="Sign in to review cash flow, approve pending vendor bills, reconcile bank statements, and file GST returns."
        />
        <main className="flex items-center justify-center p-8 lg:col-span-7">
          <div className="w-full max-w-[448px] space-y-6">
            <div>
              <h2 className="text-[24px] font-semibold tracking-[-0.25px] text-[#0f172a]">Sign in to your account</h2>
              <p className="mt-1 text-[14px] text-[#475569]">Enter your credentials to access {state.organization.orgName}.</p>
            </div>
            <form
              className="space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                signInUser(loginEmail);
              }}
            >
              <div className="space-y-1">
                <label htmlFor="li-email" className="block text-[12px] font-medium text-[#0f172a]">
                  Work Email
                </label>
                <input
                  id="li-email"
                  type="email"
                  required
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  className="w-full rounded-[8px] border border-[#e2e8f0] px-3 py-2 text-[14px]"
                />
              </div>
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <label htmlFor="li-pass" className="block text-[12px] font-medium text-[#0f172a]">
                    Password
                  </label>
                  <button
                    type="button"
                    onClick={() => setAuthScreen('forgot-password')}
                    className="text-[12px] font-medium text-[#004cb6] hover:underline"
                  >
                    Forgot password?
                  </button>
                </div>
                <input
                  id="li-pass"
                  type="password"
                  required
                  value={loginPass}
                  onChange={(e) => setLoginPass(e.target.value)}
                  className="w-full rounded-[8px] border border-[#e2e8f0] px-3 py-2 text-[14px]"
                />
              </div>
              <button
                type="submit"
                className="w-full rounded-[8px] bg-[#004cb6] py-2.5 text-[14px] font-medium text-white hover:bg-[#0b63e5]"
              >
                Sign In
              </button>
            </form>
            <p className="text-center text-[14px] text-[#475569]">
              New to BalanceOS?{' '}
              <button type="button" onClick={() => setAuthScreen('signup')} className="font-medium text-[#004cb6] hover:underline">
                Create Workspace
              </button>
            </p>
          </div>
        </main>
      </div>
    );
  }

  // Onboarding Step Wrapper
  const stepNumber =
    screen === 'onboarding-welcome'
      ? 1
      : screen === 'onboarding-org'
      ? 2
      : screen === 'onboarding-fy'
      ? 3
      : 4;

  const onboardingSteps = [
    { num: 1, title: 'Welcome' },
    { num: 2, title: 'Org, & Tax Compliance' },
    { num: 3, title: 'Financial Year & Currency' },
    { num: 4, title: 'Setup Complete' },
  ];

  return (
    <div className="min-h-screen bg-[#f8fafc] p-6 lg:p-10">
      <div className="mx-auto max-w-[1040px]">
        {/* Header bar */}
        <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-[6px] bg-[#ea580c]">
              <img src="/assets/balanceos-logo.svg" alt="BalanceOS" className="h-4 w-4" />
            </div>
            <span className="text-[18px] font-semibold text-[#0f172a]">BalanceOS</span>
            <span className="ml-2 rounded-full bg-[#e2e8f0] px-2.5 py-0.5 text-[11px] font-semibold text-[#475569]">
              WORKSPACE SETUP
            </span>
          </div>
          <button
            type="button"
            onClick={finishOnboarding}
            className="text-[13px] font-medium text-[#004cb6] hover:underline"
          >
            Explore Dashboard First →
          </button>
        </div>

        {/* Stepper */}
        <nav aria-label="Workspace setup progress" className="mb-8 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {onboardingSteps.map((st) => {
            const active = st.num === stepNumber;
            const done = st.num < stepNumber;
            return (
              <div
                key={st.num}
                className={`rounded-[10px] border px-3.5 py-2.5 text-[13px] ${
                  active
                    ? 'border-[#004cb6] bg-white font-semibold text-[#004cb6] shadow-xs'
                    : done
                    ? 'border-[#bbf7d0] bg-[#f0fdf4] font-medium text-[#15803d]'
                    : 'border-[#e2e8f0] bg-white text-[#64748b]'
                }`}
              >
                {st.num}. {st.title}
              </div>
            );
          })}
        </nav>

        <div className="rounded-[12px] border border-[#e2e8f0] bg-white p-8 shadow-xs">
          {screen === 'onboarding-welcome' && (
            <div className="space-y-6">
              <div className="inline-flex items-center gap-2 rounded-full bg-[#eff6ff] px-3 py-1 text-[12px] font-medium text-[#004cb6]">
                <Sparkles className="h-3.5 w-3.5" /> Estimated time: ~2 minutes
              </div>
              <div>
                <h1 className="text-[28px] font-bold tracking-tight text-[#0f172a]">
                  Welcome to BalanceOS, {state.currentUser.name.split(' ')[0]}.
                </h1>
                <p className="mt-2 max-w-[680px] text-[15px] text-[#475569]">
                  Let’s configure your financial workspace in quick steps. You can skip optional configurations anytime and finish them later in Settings.
                </p>
              </div>
              <div className="grid gap-4 sm:grid-cols-3">
                <div className="rounded-[10px] border border-[#e2e8f0] bg-[#f8fafc] p-4">
                  <Building2 className="h-5 w-5 text-[#004cb6]" />
                  <h2 className="mt-3 text-[15px] font-semibold">Org & Tax Compliance</h2>
                  <p className="mt-1 text-[13px] text-[#475569]">Legal entity, PAN, state, GSTIN & TAN configuration.</p>
                </div>
                <div className="rounded-[10px] border border-[#e2e8f0] bg-[#f8fafc] p-4">
                  <Calendar className="h-5 w-5 text-[#004cb6]" />
                  <h2 className="mt-3 text-[15px] font-semibold">Financial Year & Currency</h2>
                  <p className="mt-1 text-[13px] text-[#475569]">Apr–Mar Indian FY cycle, INR ₹ & Lakhs/Crores formatting.</p>
                </div>
                <div className="rounded-[10px] border border-[#e2e8f0] bg-[#f8fafc] p-4">
                  <ShieldCheck className="h-5 w-5 text-[#004cb6]" />
                  <h2 className="mt-3 text-[15px] font-semibold">Role-Based Controls</h2>
                  <p className="mt-1 text-[13px] text-[#475569]">Partner drawing caps, audit trail & approval workflows.</p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setAuthScreen('onboarding-org')}
                  className="inline-flex items-center gap-2 rounded-[8px] bg-[#004cb6] px-5 py-2.5 text-[14px] font-medium text-white hover:bg-[#0b63e5]"
                >
                  Start Guided Setup <ArrowRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={finishOnboarding}
                  className="rounded-[8px] border border-[#e2e8f0] px-4 py-2.5 text-[14px] font-medium text-[#475569] hover:bg-[#f8fafc]"
                >
                  Skip & Explore Dashboard
                </button>
              </div>
            </div>
          )}

          {screen === 'onboarding-org' && (
            <form
              className="space-y-6"
              onSubmit={(e) => {
                e.preventDefault();
                completeOnboardingOrg(
                  {
                    name: companyLegalName,
                    legalName: companyLegalName,
                    entityType,
                    pan: panNumber,
                    state: regState,
                    gstin,
                    filingFrequency: filingFreq,
                    tan: tanNumber,
                  },
                  orgGroupName
                );
              }}
            >
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.4px] text-[#004cb6]">
                  STEP 2 OF 4 • ORGANIZATION & STRUCTURE
                </p>
                <h1 className="mt-1 text-[22px] font-semibold text-[#0f172a]">
                  Set up your Organization & Tax Compliance
                </h1>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1 sm:col-span-2">
                  <label htmlFor="ob-org" className="block text-[12px] font-medium">
                    Organization / Group Name
                  </label>
                  <input
                    id="ob-org"
                    required
                    value={orgGroupName}
                    onChange={(e) => setOrgGroupName(e.target.value)}
                    className="w-full rounded-[8px] border border-[#e2e8f0] px-3 py-2 text-[14px]"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="ob-comp" className="block text-[12px] font-medium">
                    Company Legal Name
                  </label>
                  <input
                    id="ob-comp"
                    required
                    value={companyLegalName}
                    onChange={(e) => setCompanyLegalName(e.target.value)}
                    className="w-full rounded-[8px] border border-[#e2e8f0] px-3 py-2 text-[14px]"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="ob-type" className="block text-[12px] font-medium">
                    Entity Type
                  </label>
                  <select
                    id="ob-type"
                    value={entityType}
                    onChange={(e) => setEntityType(e.target.value)}
                    className="w-full rounded-[8px] border border-[#e2e8f0] px-3 py-2 text-[14px]"
                  >
                    <option>Private Limited (Pvt Ltd)</option>
                    <option>Limited Liability Partnership (LLP)</option>
                    <option>Partnership Firm</option>
                    <option>Sole Proprietorship</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label htmlFor="ob-pan" className="block text-[12px] font-medium">
                    PAN Number
                  </label>
                  <input
                    id="ob-pan"
                    required
                    value={panNumber}
                    onChange={(e) => setPanNumber(e.target.value.toUpperCase())}
                    className="w-full rounded-[8px] border border-[#e2e8f0] px-3 py-2 font-mono text-[14px]"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="ob-state" className="block text-[12px] font-medium">
                    Registered State
                  </label>
                  <input
                    id="ob-state"
                    required
                    value={regState}
                    onChange={(e) => setRegState(e.target.value)}
                    className="w-full rounded-[8px] border border-[#e2e8f0] px-3 py-2 text-[14px]"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="ob-gst" className="block text-[12px] font-medium">
                    15-Digit GSTIN
                  </label>
                  <input
                    id="ob-gst"
                    value={gstin}
                    onChange={(e) => setGstin(e.target.value.toUpperCase())}
                    className="w-full rounded-[8px] border border-[#e2e8f0] px-3 py-2 font-mono text-[14px]"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="ob-freq" className="block text-[12px] font-medium">
                    Filing Frequency
                  </label>
                  <select
                    id="ob-freq"
                    value={filingFreq}
                    onChange={(e) => setFilingFreq(e.target.value as 'Monthly' | 'Quarterly')}
                    className="w-full rounded-[8px] border border-[#e2e8f0] px-3 py-2 text-[14px]"
                  >
                    <option value="Monthly">Monthly</option>
                    <option value="Quarterly">Quarterly</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label htmlFor="ob-tan" className="block text-[12px] font-medium">
                    10-Digit TAN Number (Optional)
                  </label>
                  <input
                    id="ob-tan"
                    value={tanNumber}
                    onChange={(e) => setTanNumber(e.target.value.toUpperCase())}
                    className="w-full rounded-[8px] border border-[#e2e8f0] px-3 py-2 font-mono text-[14px]"
                  />
                </div>
              </div>

              <div className="flex justify-between pt-2">
                <button
                  type="button"
                  onClick={() => setAuthScreen('onboarding-welcome')}
                  className="rounded-[8px] border border-[#e2e8f0] px-4 py-2 text-[14px] font-medium text-[#475569]"
                >
                  Back
                </button>
                <button
                  type="submit"
                  className="rounded-[8px] bg-[#004cb6] px-6 py-2 text-[14px] font-medium text-white hover:bg-[#0b63e5]"
                >
                  Save & Continue
                </button>
              </div>
            </form>
          )}

          {screen === 'onboarding-fy' && (
            <form
              className="space-y-6"
              onSubmit={(e) => {
                e.preventDefault();
                completeOnboardingFy(fyCycle, booksFrom, baseCurrency, numberingFormat);
              }}
            >
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.4px] text-[#004cb6]">
                  STEP 3 OF 4 • ACCOUNTING PERIOD & CURRENCY
                </p>
                <h1 className="mt-1 text-[22px] font-semibold text-[#0f172a]">
                  Set your Financial year & Currency format
                </h1>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1">
                  <label htmlFor="ob-fy" className="block text-[12px] font-medium">
                    Financial Year Cycle
                  </label>
                  <select
                    id="ob-fy"
                    value={fyCycle}
                    onChange={(e) => setFyCycle(e.target.value)}
                    className="w-full rounded-[8px] border border-[#e2e8f0] px-3 py-2 text-[14px]"
                  >
                    <option>April 1 – March 31 (Indian FY 2025–26)</option>
                    <option>January 1 – December 31 (Calendar Year)</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label htmlFor="ob-books" className="block text-[12px] font-medium">
                    Books Beginning From
                  </label>
                  <input
                    id="ob-books"
                    type="date"
                    value={booksFrom}
                    onChange={(e) => setBooksFrom(e.target.value)}
                    className="w-full rounded-[8px] border border-[#e2e8f0] px-3 py-2 text-[14px]"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="ob-curr" className="block text-[12px] font-medium">
                    Base Reporting Currency
                  </label>
                  <select
                    id="ob-curr"
                    value={baseCurrency}
                    onChange={(e) => setBaseCurrency(e.target.value as 'INR' | 'USD')}
                    className="w-full rounded-[8px] border border-[#e2e8f0] px-3 py-2 text-[14px]"
                  >
                    <option value="INR">INR (₹) — Indian Rupee</option>
                    <option value="USD">USD ($) — US Dollar</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label htmlFor="ob-num" className="block text-[12px] font-medium">
                    Numbering Format
                  </label>
                  <select
                    id="ob-num"
                    value={numberingFormat}
                    onChange={(e) => setNumberingFormat(e.target.value as 'indian' | 'international')}
                    className="w-full rounded-[8px] border border-[#e2e8f0] px-3 py-2 text-[14px]"
                  >
                    <option value="indian">Indian Lakhs / Crores (₹ 1,42,85,000)</option>
                    <option value="international">International Millions (14,285,000)</option>
                  </select>
                </div>
              </div>

              <div className="rounded-[8px] border border-[#e2e8f0] bg-[#f8fafc] p-4">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[#64748b]">PREVIEW</p>
                <p className="mt-1 text-[20px] font-semibold text-[#0f172a]">
                  {baseCurrency === 'INR' ? '₹ ' : '$ '}
                  {numberingFormat === 'indian' ? '1,42,85,000' : '14,285,000'}
                </p>
              </div>

              <div className="flex justify-between pt-2">
                <button
                  type="button"
                  onClick={() => setAuthScreen('onboarding-org')}
                  className="rounded-[8px] border border-[#e2e8f0] px-4 py-2 text-[14px] font-medium text-[#475569]"
                >
                  Back
                </button>
                <button
                  type="submit"
                  className="rounded-[8px] bg-[#004cb6] px-6 py-2 text-[14px] font-medium text-white hover:bg-[#0b63e5]"
                >
                  Save & Complete
                </button>
              </div>
            </form>
          )}

          {screen === 'onboarding-complete' && (
            <div className="space-y-6 py-4 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#dcfce7] text-[#16a34a]">
                <CheckCircle2 className="h-8 w-8" />
              </div>
              <div>
                <h1 className="text-[26px] font-bold text-[#0f172a]">Your BalanceOS workspace is ready!</h1>
                <p className="mt-1 text-[14px] text-[#475569]">
                  {state.organization.orgName} is configured for {state.organization.financialYearCycle}.
                </p>
              </div>
              <div className="mx-auto max-w-[520px] rounded-[10px] border border-[#e2e8f0] bg-[#f8fafc] p-5 text-left">
                <p className="text-[12px] font-semibold uppercase tracking-wide text-[#475569]">
                  Recommended next actions
                </p>
                <ul className="mt-3 space-y-2 text-[14px] text-[#0f172a]">
                  <li>• Add your primary Bank & Petty Cash opening balances</li>
                  <li>• Import CSV/Excel bank feed to auto-populate your ledger</li>
                  <li>• Create your first GST Tax Invoice & invite your CA or Partners</li>
                </ul>
              </div>
              <button
                type="button"
                onClick={finishOnboarding}
                className="inline-flex items-center gap-2 rounded-[8px] bg-[#004cb6] px-6 py-2.5 text-[14px] font-medium text-white hover:bg-[#0b63e5]"
              >
                Go to Dashboard <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
