import React, { useEffect, useMemo, useState } from 'react';
import {
  LayoutDashboard,
  ArrowLeftRight,
  FileText,
  Scale,
  Landmark,
  Folder,
  Briefcase,
  UserCheck,
  Percent,
  Settings,
  Search,
  Bell,
  Plus,
  ChevronsUpDown,
  BarChart3,
  LogOut,
  Menu,
  X,
} from 'lucide-react';
import { PAGE_PERMISSION, useFinance } from '../../context/FinanceContext';
import type { PageId } from '../../types/finance';
import { invoiceDue } from '../../context/FinanceContext';
import { currentMonthISO, formatINR, formatMoney, timeAgo } from '../../utils/format';
import logoUrl from '../../assets/balanceos-logo.svg';
import { Field, plainBtn, primaryBtn, useConfirm } from '../ui/Kit';
import { Modal } from '../ui/Modal';

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace React.JSX {
    interface IntrinsicElements {
      'claude-share': React.HTMLAttributes<HTMLElement>;
      'claude-people': React.HTMLAttributes<HTMLElement>;
    }
  }
}

interface AppShellProps {
  children: React.ReactNode;
  onQuickCreate: (kind: string) => void;
}

const NAV_ITEMS: Array<{ id: PageId; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'transactions', label: 'Transactions', icon: ArrowLeftRight },
  { id: 'invoices', label: 'Invoices', icon: FileText },
  { id: 'borrow-lend', label: 'Borrow & Lend', icon: Scale },
  { id: 'banking', label: 'Banking', icon: Landmark },
  { id: 'folders', label: 'Folders', icon: Folder },
  { id: 'employee-loans', label: 'Employee Loans', icon: Briefcase },
  { id: 'withdrawals', label: 'Withdrawals', icon: UserCheck },
  { id: 'taxes', label: 'Taxes', icon: Percent },
  { id: 'reports', label: 'Reports', icon: BarChart3 },
];

const PAGE_TITLES: Record<PageId, string> = {
  dashboard: 'Dashboard',
  transactions: 'Transactions',
  invoices: 'Invoices',
  'borrow-lend': 'Borrow & Lend',
  banking: 'Banking',
  folders: 'Folders',
  'employee-loans': 'Employee Loans',
  withdrawals: 'Withdrawals',
  taxes: 'Taxes',
  reports: 'Reports',
  settings: 'Settings',
};

export const AppShell: React.FC<AppShellProps> = ({ children, onQuickCreate }) => {
  const {
    state,
    lastSyncedAt,
    activePage,
    setActivePage,
    setSelectedCompanyId,
    setSelectedTxnId,
    setAuthScreen,
    loadSampleData,
    updateCurrentUser,
    notifications,
    can,
    sync,
    retrySync,
    markNotificationRead,
    markAllNotificationsRead,
  } = useFinance();

  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [globalQuery, setGlobalQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [plusOpen, setPlusOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const confirm = useConfirm();

  // Profile form state
  const [profName, setProfName] = useState(state.currentUser.name);
  const [profPhone, setProfPhone] = useState(state.currentUser.phone);
  const [profDefaultComp, setProfDefaultComp] = useState(state.currentUser.defaultCompanyId);

  const unreadCount = notifications.filter((n) => !n.read).length;
  const activeMonth = currentMonthISO();
  const syncedLabel = new Date(lastSyncedAt).toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });

  const syncBadge = {
    saved: { text: `Saved • ${syncedLabel}`, dot: 'bg-[#16a34a]', cls: 'border-[#bbf7d0] bg-[#f0fdf4] text-[#166534]', tip: 'Everything is saved and shared live with everyone who has this page' },
    saving: { text: 'Saving…', dot: 'bg-[#d97706]', cls: 'border-[#fde68a] bg-[#fffbeb] text-[#92400e]', tip: 'Sending your changes' },
    local: { text: 'Saved on this device', dot: 'bg-[#64748b]', cls: 'border-[#e2e8f0] bg-[#f8fafc] text-[#475569]', tip: 'Data is kept in this browser only' },
    readonly: { text: 'View only', dot: 'bg-[#64748b]', cls: 'border-[#e2e8f0] bg-[#f8fafc] text-[#475569]', tip: 'You can look but not change anything' },
    offline: { text: 'Not connected', dot: 'bg-[#dc2626]', cls: 'border-[#fecaca] bg-[#fef2f2] text-[#991b1b]', tip: 'Live updates stopped. Reload the page to reconnect.' },
    error: { text: 'Not saved • Retry', dot: 'bg-[#dc2626]', cls: 'border-[#fecaca] bg-[#fef2f2] text-[#991b1b]', tip: 'Some changes are not saved yet. Press to try again.' },
  }[sync];
  const allowed = (page: PageId) => can(PAGE_PERMISSION[page]);
  const initials = state.currentUser.name.split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase() || '?';

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSearchOpen(false);
        setNotifOpen(false);
        setPlusOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Live partner pills (current month)
  const partnerSummaries = useMemo(() => {
    return state.partners.slice(0, 3).map((p) => {
      const drawn = state.withdrawals
        .filter((w) => w.partnerId === p.id && w.status === 'Completed' && w.date.startsWith(activeMonth))
        .reduce((s, w) => s + w.amount, 0);
      const cap = p.monthlyLimit || state.withdrawalPolicy.globalMonthlyLimit;
      const pct = cap > 0 ? Math.round((drawn / cap) * 100) : 0;
      return {
        ...p,
        displayLabel: p.email.toLowerCase() === state.currentUser.email.toLowerCase() ? 'You' : p.name,
        drawn,
        cap,
        pct,
      };
    });
  }, [state.partners, state.withdrawals, state.withdrawalPolicy.globalMonthlyLimit, state.currentUser.email, activeMonth]);

  const searchResults = useMemo(() => {
    const q = globalQuery.trim().toLowerCase();
    if (!q) return [];
    const results: Array<{ kind: string; title: string; subtitle: string; page: PageId; txnId?: string }> = [];

    for (const t of state.transactions) {
      if (
        t.party.toLowerCase().includes(q) ||
        t.remarks.toLowerCase().includes(q) ||
        t.txnCode.toLowerCase().includes(q) ||
        (t.utr || '').toLowerCase().includes(q)
      ) {
        results.push({
          kind: t.type,
          title: t.party || t.remarks,
          subtitle: `${t.txnCode} • ${formatINR(t.amount)}`,
          page: 'transactions',
          txnId: t.id,
        });
      }
      if (results.length >= 4) break;
    }

    for (const inv of state.invoices) {
      if (inv.invoiceNo.toLowerCase().includes(q) || inv.client.toLowerCase().includes(q)) {
        results.push({
          kind: 'Invoice',
          title: `${inv.invoiceNo} — ${inv.client}`,
          subtitle: inv.status === 'Paid' ? 'Paid' : `${inv.status} • ${formatMoney(invoiceDue(inv), inv.currency)} due`,
          page: 'invoices',
        });
      }
    }

    for (const acc of state.accounts) {
      if (acc.displayName.toLowerCase().includes(q)) {
        results.push({
          kind: acc.type,
          title: acc.displayName,
          subtitle: formatINR(acc.balance),
          page: 'banking',
        });
      }
    }

    for (const fol of state.folders) {
      if (fol.name.toLowerCase().includes(q) || fol.description.toLowerCase().includes(q)) {
        results.push({
          kind: 'Folder',
          title: fol.name,
          subtitle: fol.description,
          page: 'folders',
        });
      }
    }

    for (const fac of state.facilities) {
      if (fac.partyName.toLowerCase().includes(q) || fac.code.toLowerCase().includes(q)) {
        results.push({
          kind: fac.nature,
          title: `${fac.code} — ${fac.partyName}`,
          subtitle: `Outst: ${formatINR(Math.max(0, fac.principalAmount - fac.settledAmount))}`,
          page: 'borrow-lend',
        });
      }
    }

    for (const ln of state.employeeLoans) {
      if (ln.employeeName.toLowerCase().includes(q) || ln.code.toLowerCase().includes(q)) {
        results.push({
          kind: 'Emp Loan',
          title: `${ln.code} — ${ln.employeeName}`,
          subtitle: `Outst: ${formatINR(Math.max(0, ln.principalAmount - ln.recoveredAmount))}`,
          page: 'employee-loans',
        });
      }
    }

    return results.filter((x) => can(PAGE_PERMISSION[x.page])).slice(0, 10);
  }, [globalQuery, state.transactions, state.invoices, state.accounts, state.folders, state.facilities, state.employeeLoans, can, state.currentUser.role]);

  const navigate = (page: PageId) => {
    setActivePage(page);
    setSelectedTxnId(null);
    setMobileNavOpen(false);
    document.title = `${PAGE_TITLES[page]} | BalanceOS`;
  };

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between bg-[#0c234b] text-white">
      <div className="space-y-4 overflow-y-auto p-4">
        {/* Brand card */}
        <button
          type="button"
          onClick={() => navigate('dashboard')}
          className="flex w-full items-center gap-2.5 rounded-[12px] bg-white px-4 py-2 text-left shadow-xs"
        >
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[6px] bg-[#ea580c]">
            <img src={logoUrl} alt="" className="h-4 w-4" />
          </span>
          <span className="text-[16px] font-semibold leading-[20px] text-[#0f172a]">BalanceOS</span>
        </button>

        {/* Company switcher */}
        <div className="rounded-[8px] border border-[#94a3b84d] bg-[#163567] px-2.5 py-1.5">
          <label htmlFor="sidebar-company" className="block text-[11px] font-semibold tracking-[0.2px] text-[#94a3b8]">
            Company
          </label>
          <div className="relative mt-0.5 flex items-center">
            <select
              id="sidebar-company"
              value={state.selectedCompanyId}
              onChange={(e) => setSelectedCompanyId(e.target.value)}
              className="w-full appearance-none bg-transparent pr-5 text-[12px] font-medium text-white focus:outline-none"
            >
              <option value="all" className="text-[#0f172a]">
                All Companies ({state.companies.length})
              </option>
              {state.companies.map((c) => (
                <option key={c.id} value={c.id} className="text-[#0f172a]">
                  {c.name}
                </option>
              ))}
            </select>
            <ChevronsUpDown className="pointer-events-none absolute right-0 h-3.5 w-3.5 text-[#94a3b8]" />
          </div>
        </div>

        {/* Navigation */}
        <nav aria-label="Main navigation" className="space-y-1">
          {NAV_ITEMS.filter((item) => allowed(item.id)).map((item) => {
            const Icon = item.icon;
            const isActive = activePage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigate(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`flex w-full items-center gap-2.5 rounded-[8px] px-4 py-2 text-[14px] font-medium transition-colors ${
                  isActive
                    ? 'bg-[#0b63e5] text-white'
                    : 'text-[#94a3b8] hover:bg-[#163567] hover:text-white'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Sidebar Footer */}
      <div className="flex items-center justify-between border-t border-[#163567] p-4">
        <button
          type="button"
          onClick={() => {
            setProfName(state.currentUser.name);
            setProfPhone(state.currentUser.phone);
            setProfDefaultComp(state.currentUser.defaultCompanyId);
            setProfileOpen(true);
          }}
          className="flex min-w-0 items-center gap-2.5 rounded-[8px] p-1 text-left hover:bg-[#163567]"
        >
          <span aria-hidden="true" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#ea580c] text-[12px] font-semibold text-white">
            {initials}
          </span>
          <div className="min-w-0">
            <p className="truncate text-[12px] font-medium text-white">{state.currentUser.name}</p>
            <p className="truncate text-[12px] text-[#94a3b8]">{state.currentUser.role}</p>
          </div>
        </button>

        {allowed('settings') && <button
          type="button"
          onClick={() => navigate('settings')}
          aria-label="Open Settings"
          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] transition-colors ${
            activePage === 'settings'
              ? 'bg-[#0b63e5] text-white'
              : 'text-[#94a3b8] hover:bg-[#163567] hover:text-white'
          }`}
        >
          <Settings className="h-4 w-4" />
        </button>}
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#f8fafc] text-[#0f172a]">
      {/* Desktop Sidebar */}
      <aside className="sticky top-0 hidden h-screen w-[256px] shrink-0 border-r border-[#e2e8f0] lg:block">
        {sidebarContent}
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/40"
            onClick={() => setMobileNavOpen(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 h-full w-[256px]">
            <button
              type="button"
              onClick={() => setMobileNavOpen(false)}
              aria-label="Close navigation menu"
              className="absolute right-2 top-2 z-20 rounded-md p-1 text-white hover:bg-[#163567]"
            >
              <X className="h-5 w-5" />
            </button>
            {sidebarContent}
          </div>
        </div>
      )}

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Sticky Top Header */}
        <header className="sticky top-0 z-30 flex flex-wrap items-center justify-between gap-3 border-b border-[#e2e8f0] bg-white px-4 py-3 sm:px-6 sm:py-3.5">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation menu"
              className="inline-flex h-9 w-9 items-center justify-center rounded-[8px] border border-[#e2e8f0] lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>
            <h1 className="text-[20px] font-semibold leading-[28px] sm:text-[24px] sm:leading-[32px] tracking-[-0.25px] text-[#0f172a]">
              {PAGE_TITLES[activePage]}
            </h1>
            <button
              type="button"
              title={syncBadge.tip}
              aria-label={`${syncBadge.text}. ${syncBadge.tip}`}
              onClick={sync === 'error' ? retrySync : undefined}
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${sync === 'error' ? '' : '!cursor-default'} ${syncBadge.cls}`}
            >
              <span className={`h-1.5 w-1.5 rounded-full ${syncBadge.dot}`} />
              <span className="hidden sm:inline">{syncBadge.text}</span>
            </button>
          </div>

          <div className="flex w-full items-center gap-2.5 sm:w-auto">
            <claude-people />
            <claude-share />
            {/* 3 Partner Withdrawal Limit Pills */}
            <div className="hidden items-center gap-2 2xl:flex">
              {allowed('withdrawals') && partnerSummaries.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => navigate('withdrawals')}
                  className="flex flex-col justify-center rounded-[8px] border border-[#004cb633] bg-[#e0e7ff66] px-2.5 py-1.5 text-left transition-colors hover:bg-[#dbeafe]"
                >
                  <div className="flex items-center justify-between gap-3 text-[10px] font-medium text-[#0f172a]">
                    <span>{p.displayLabel}</span>
                    <span>{formatINR(p.drawn)}</span>
                  </div>
                  <span className="text-[8px] text-[#475569]">
                    {p.pct}% of {formatINR(p.cap)} monthly limit
                  </span>
                </button>
              ))}
            </div>

            {/* Global Search */}
            <div className="relative min-w-0 flex-1 sm:flex-none">
              <div className="flex h-[34px] w-full items-center gap-2 rounded-[8px] border border-[#ebecee] bg-white px-3 sm:w-[250px]">
                <Search className="h-4 w-4 shrink-0 text-[#64748b]" />
                <input
                  id="global-search"
                  name="global-search"
                  type="search"
                  aria-label="Search for anything"
                  placeholder="Search for anything"
                  value={globalQuery}
                  onFocus={() => setSearchOpen(true)}
                  onChange={(e) => {
                    setGlobalQuery(e.target.value);
                    setSearchOpen(true);
                  }}
                  className="w-full bg-transparent text-[13px] text-[#0f172a] placeholder:text-[#64748b] focus:outline-none"
                />
              </div>

              {searchOpen && globalQuery.trim().length > 0 && (
                <div className="absolute right-0 top-[40px] z-40 w-[min(340px,calc(100vw-2rem))] rounded-[10px] border border-[#e2e8f0] bg-white p-2 shadow-xl">
                  <div className="flex items-center justify-between px-2 py-1 text-[11px] font-semibold text-[#64748b]">
                    <span>SEARCH RESULTS</span>
                    <button type="button" onClick={() => setSearchOpen(false)} className="text-[#004cb6] hover:underline">
                      Close
                    </button>
                  </div>
                  {searchResults.length === 0 ? (
                    <p className="px-2 py-4 text-center text-[13px] text-[#64748b]">No matching records found.</p>
                  ) : (
                    <ul className="divide-y divide-[#f1f5f9]">
                      {searchResults.map((r, i) => (
                        <li key={i}>
                          <button
                            type="button"
                            onClick={() => {
                              navigate(r.page);
                              if (r.txnId) setSelectedTxnId(r.txnId);
                              setSearchOpen(false);
                            }}
                            className="flex w-full items-center justify-between rounded-[6px] px-2.5 py-2 text-left hover:bg-[#f8fafc]"
                          >
                            <div className="min-w-0 pr-2">
                              <p className="truncate text-[13px] font-medium text-[#0f172a]">{r.title}</p>
                              <p className="truncate text-[11px] text-[#64748b]">{r.subtitle}</p>
                            </div>
                            <span className="shrink-0 rounded-full bg-[#eff6ff] px-2 py-0.5 text-[10px] font-semibold text-[#004cb6]">
                              {r.kind}
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>

            {/* Notifications Bell */}
            <div className="relative">
              <button
                type="button"
                aria-label="Notifications"
                onClick={() => {
                  setNotifOpen((v) => !v);
                  setPlusOpen(false);
                }}
                className="relative flex h-[34px] w-[34px] items-center justify-center rounded-[8px] border border-[#ebecee] bg-white text-[#334155] hover:bg-[#f8fafc]"
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-[#dc2626]" />
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 top-[40px] z-40 w-[min(340px,calc(100vw-2rem))] rounded-[12px] border border-[#e2e8f0] bg-white shadow-xl">
                  <div className="flex items-center justify-between border-b border-[#e2e8f0] px-4 py-3">
                    <span className="text-[14px] font-semibold">Notifications ({unreadCount})</span>
                    <button
                      type="button"
                      onClick={markAllNotificationsRead}
                      className="text-[12px] font-medium text-[#004cb6] hover:underline"
                    >
                      Mark all read
                    </button>
                  </div>
                  <div className="max-h-[320px] divide-y divide-[#f1f5f9] overflow-y-auto">
                    {notifications.length === 0 && <p className="px-4 py-8 text-center text-[13px] text-[#64748b]">Nothing needs your attention.</p>}
                    {notifications.map((n) => (
                      <button
                        key={n.id}
                        type="button"
                        onClick={() => {
                          markNotificationRead(n.id);
                          navigate(n.targetPage);
                          setNotifOpen(false);
                        }}
                        className={`block w-full px-4 py-3 text-left hover:bg-[#f8fafc] ${
                          n.read ? 'opacity-70' : 'bg-[#f8fafc]/60'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-semibold text-[#004cb6]">{n.category}</span>
                          <span className="text-[11px] text-[#64748b]">{timeAgo(n.at)}</span>
                        </div>
                        <p className="mt-1 text-[13px] text-[#0f172a]">{n.title}</p>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Quick + Action */}
            <div className="relative">
              <button
                type="button"
                aria-label="Quick create action"
                onClick={() => {
                  setPlusOpen((v) => !v);
                  setNotifOpen(false);
                }}
                className="flex h-[34px] w-[34px] items-center justify-center rounded-[8px] bg-[#004cb6] text-white hover:bg-[#0b63e5]"
              >
                <Plus className="h-4 w-4" />
              </button>

              {plusOpen && (
                <div className="absolute right-0 top-[40px] z-40 w-[230px] rounded-[10px] border border-[#e2e8f0] bg-white p-1.5 shadow-xl">
                  <p className="px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-wide text-[#64748b]">
                    Quick Record
                  </p>
                  {[
                    { key: 'expense', label: 'New Expense' },
                    { key: 'income', label: 'New Income / Receipt' },
                    { key: 'transfer', label: 'Bank Account Transfer' },
                    { key: 'invoice', label: 'Create Tax Invoice' },
                    { key: 'employee-loan', label: 'Employee Loan / Recovery' },
                    { key: 'withdraw', label: 'Partner Withdrawal' },
                    { key: 'borrow-lend', label: 'Borrow / Lend / Inter-Co.' },
                  ].filter((item) => can(item.key === 'invoice' ? 'invoices' : item.key === 'employee-loan' ? 'employeeLoans' : item.key === 'withdraw' ? 'withdrawals' : item.key === 'borrow-lend' ? 'borrowLend' : 'transactions')).map((item) => (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => {
                        setPlusOpen(false);
                        onQuickCreate(item.key);
                      }}
                      className="flex w-full items-center rounded-[6px] px-2.5 py-2 text-left text-[13px] font-medium text-[#0f172a] hover:bg-[#f1f5f9]"
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Page Body */}
        <main className="min-w-0 flex-1 p-4 sm:p-6 lg:p-8">{children}</main>
      </div>

      <Modal open={profileOpen} onClose={() => setProfileOpen(false)} title="Your profile" subtitle={`${state.currentUser.email} • ${state.currentUser.role}`} maxWidthClass="max-w-[640px]">
        <form
          className="space-y-5"
          onSubmit={(e) => {
            e.preventDefault();
            if (updateCurrentUser({ name: profName, phone: profPhone, defaultCompanyId: profDefaultComp })) setProfileOpen(false);
          }}
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Full name">
              <input required value={profName} onChange={(e) => setProfName(e.target.value)} />
            </Field>
            <Field label="Mobile number">
              <input type="tel" value={profPhone} onChange={(e) => setProfPhone(e.target.value)} />
            </Field>
            <Field label="Company shown after sign-in" className="sm:col-span-2">
              <select value={profDefaultComp} onChange={(e) => setProfDefaultComp(e.target.value)}>
                <option value="all">All companies</option>
                {state.companies.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#e2e8f0] pt-4">
            <button
              type="button"
              onClick={() => {
                setProfileOpen(false);
                setAuthScreen('login');
              }}
              className={plainBtn}
            >
              <LogOut className="h-3.5 w-3.5" /> Sign out / switch person
            </button>
            <button type="submit" className={primaryBtn}>
              Save profile
            </button>
          </div>
        </form>
        {allowed('settings') && (
          <div className="mt-5 space-y-3 rounded-[10px] border border-[#e2e8f0] bg-[#f8fafc] p-4">
            <p className="text-[13px] font-semibold">Start with your own data</p>
            <p className="text-[12px] text-[#475569]">Set up an empty workspace for your company, or bring the sample data back. Both replace everything here now.</p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  setProfileOpen(false);
                  setAuthScreen('onboarding-welcome');
                }}
                className={plainBtn}
              >
                Set up my company
              </button>
              <button
                type="button"
                onClick={async () => {
                  setProfileOpen(false);
                  if (await confirm({ title: 'Load sample data?', text: `This removes ${state.transactions.length} entries, ${state.invoices.length} invoices and all other records here, for everyone using this page. It can not be undone.`, confirmLabel: 'Replace with sample data', danger: true })) loadSampleData();
                }}
                className={plainBtn}
              >
                Load sample data
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
