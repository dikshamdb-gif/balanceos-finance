import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Landmark, Menu, Receipt, Users, X } from 'lucide-react';
import { forgetFilters, type View } from '../../context/trail';
import { activePartners } from '../../lib/partners';
import { loanLeft } from '../../lib/loanMath';
import { isOffered } from '../../lib/features';
import { PAGE_PERMISSION, invoiceDue, useFinance } from '../../context/FinanceContext';
import type { PageId } from '../../types/finance';
import { currentMonthISO, formatINR, formatMoney, timeAgo } from '../../utils/format';
import { Icon } from '../ui/Icon';
import { linkBtn, usageTone } from '../ui/Kit';

interface AppShellProps {
  children: React.ReactNode;
  onQuickCreate: (kind: string) => void;
}

const NAV_ITEMS: Array<{ id: PageId; label: string; icon: string }> = [
  { id: 'dashboard', label: 'Dashboard', icon: 'nav-dashboard' },
  { id: 'transactions', label: 'Transactions', icon: 'nav-transactions-active' },
  { id: 'invoices', label: 'Invoices', icon: 'nav-invoices' },
  { id: 'borrow-lend', label: 'Borrow & Lend', icon: 'nav-borrow' },
  { id: 'banking', label: 'Banking', icon: 'nav-banking' },
  { id: 'folders', label: 'Folders', icon: 'nav-folders' },
  { id: 'employee-loans', label: 'Employee Loans', icon: 'nav-loans' },
  { id: 'withdrawals', label: 'Withdrawals', icon: 'nav-withdrawals' },
  { id: 'taxes', label: 'Taxes', icon: 'nav-taxes' },
];
const TITLES: Record<PageId, string> = {
  dashboard: '',
  transactions: 'Transaction',
  invoices: 'Invoices',
  'borrow-lend': 'Borrow & Lend',
  banking: 'Banking',
  folders: 'Folders',
  'employee-loans': 'Employee Loans',
  withdrawals: 'Withdrawals',
  taxes: 'Taxes',
  settings: 'Settings',
  profile: 'Profile',
};
const CREATE = [
  { key: 'income', label: 'Income / Receipt', icon: 'tab-income', needs: 'transactions' },
  { key: 'expense', label: 'Expense / Payout', icon: 'tab-expense', needs: 'transactions' },
  { key: 'transfer', label: 'Account Transfer', icon: 'tab-transfer', needs: 'transactions' },
  { key: 'borrow-lend', label: 'Borrow, lend & Inter', icon: 'tab-borrow', needs: 'borrowLend' },
  { key: 'employee-loan', label: 'Employee Loan', icon: 'tab-loan', needs: 'employeeLoans' },
  { key: 'withdraw', label: 'Partner Withdrawal', icon: 'tab-withdraw', needs: 'withdrawals' },
  { key: 'invoice', label: 'Invoice', icon: 'nav-invoices', needs: 'invoices' },
] as const;

export const Avatar: React.FC<{ name: string; size?: number }> = ({ name, size = 32 }) => (
  <span aria-hidden="true" style={{ width: size, height: size, fontSize: size * 0.375 }} className="flex shrink-0 items-center justify-center rounded-full bg-[#ea580c] font-semibold text-white">
    {name.split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase() || '?'}
  </span>
);

export const AppShell: React.FC<AppShellProps> = ({ children, onQuickCreate }) => {
  const { state, here, goTo, setSelectedCompanyId, notifications, can, sync, storageBlocked, markNotificationRead, markAllNotificationsRead } = useFinance();
  const [drawer, setDrawer] = useState(false);
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState<'search' | 'bell' | 'plus' | 'partners' | null>(null);

  const activePage = here.page;
  const unread = notifications.filter((n) => !n.read).length;
  const month = currentMonthISO();
  const allowed = (page: PageId) => can(PAGE_PERMISSION[page]);
  useEffect(() => {
    document.title = `${TITLES[activePage] || 'Dashboard'} | BalanceOS`;
    setOpen(null);
  }, [activePage]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(null);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const partners = useMemo(
    () =>
      activePartners(state).map((p) => {
        const drawn = state.withdrawals.filter((w) => w.partnerId === p.id && w.status === 'Completed' && w.date.startsWith(month)).reduce((s, w) => s + w.amount, 0);
        const cap = p.monthlyLimit || state.withdrawalPolicy.globalMonthlyLimit;
        return { id: p.id, name: p.email.toLowerCase() === state.currentUser.email.toLowerCase() ? 'You' : p.name, drawn, cap, pct: cap > 0 ? Math.round((drawn / cap) * 100) : 0 };
      }),
    [state, month]
  );

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    const co = state.selectedCompanyId;
    const own = (...ids: Array<string | undefined>) => co === 'all' || ids.includes(co);
    const companyOf = (id: string) => (co === 'all' && state.companies.length > 1 && state.companies.find((c) => c.id === id)?.name) || '';
    const accountCompany = (id?: string) => state.accounts.find((a) => a.id === id)?.companyId;
    const has = (...x: Array<string | undefined>) => x.some((v) => v?.toLowerCase().includes(q));
    const out: Array<{ kind: string; title: string; sub: string; page: PageId; txnId?: string }> = [
      ...state.transactions
        .filter((t) => own(t.companyId, accountCompany(t.toAccountId)) && has(t.party, t.remarks, t.txnCode, t.utr))
        .slice(0, 5)
        .map((t) => ({ kind: t.type, title: t.party || t.remarks, sub: `${t.txnCode} • ${formatINR(t.amount)}`, page: 'transactions' as const, txnId: t.id })),
      ...state.invoices.filter((i) => own(i.companyId) && has(i.invoiceNo, i.client)).map((i) => ({ kind: 'Invoice', title: `${i.invoiceNo} — ${i.client}`, sub: i.status === 'Paid' ? 'Paid' : `${i.status} • ${formatMoney(invoiceDue(i), i.currency)} due`, page: 'invoices' as const })),
      ...state.accounts.filter((a) => isOffered(a) && own(a.companyId) && has(a.displayName, a.bankName)).map((a) => ({ kind: a.type, title: a.displayName, sub: formatINR(a.balance), page: 'banking' as const })),
      ...state.folders.filter((f) => own(f.companyId) && has(f.name, f.description)).map((f) => ({ kind: 'Folder', title: f.name, sub: [companyOf(f.companyId), f.description].filter(Boolean).join(' • '), page: 'folders' as const })),
      ...state.facilities.filter((f) => own(f.companyId, f.toCompanyId) && has(f.partyName, f.code)).map((f) => ({ kind: f.nature, title: f.partyName, sub: `${f.code} • ${formatINR(loanLeft(f))} left`, page: 'borrow-lend' as const })),
      ...state.employeeLoans.filter((l) => own(l.companyId) && has(l.employeeName, l.code)).map((l) => ({ kind: 'Loan', title: l.employeeName, sub: `${l.code} • ${formatINR(loanLeft(l))} left`, page: 'employee-loans' as const })),
    ];
    return out.filter((x) => can(PAGE_PERMISSION[x.page])).slice(0, 10);
  }, [query, state.transactions, state.invoices, state.accounts, state.folders, state.facilities, state.employeeLoans, state.companies, state.selectedCompanyId, can]);

  /** Clicking the open page's own menu item brings back its list. */
  const [visit, setVisit] = useState(0);
  const go = (page: PageId, view?: View) => {
    forgetFilters(page);
    if (page === activePage) setVisit((v) => v + 1);
    goTo(page, view);
    setDrawer(false);
    setOpen(null);
  };

  const sidebar = (
    <div className="flex h-full flex-col bg-[#0c234b] text-white">
      <div className="flex-1 overflow-y-auto p-4">
        <button type="button" onClick={() => go('dashboard')} className="flex h-[44px] w-full items-center gap-2 rounded-[12px] bg-white px-4">
          <span className="flex h-7 w-7 items-center justify-center rounded-[6px] bg-[#ea580c] text-white">
            <Icon name="logo" />
          </span>
          <span className="text-[16px] font-semibold text-[#0f172a]">BalanceOS</span>
        </button>
        <label className="relative mt-4 flex h-[44px] flex-col justify-center rounded-[8px] border border-[#94a3b84d] bg-[#163567] px-2 focus-within:outline-2 focus-within:outline-white">
          <span className="text-[11px] font-medium leading-[16px] text-[#94a3b8]">Company</span>
          <select value={state.selectedCompanyId} onChange={(e) => setSelectedCompanyId(e.target.value)} className="w-full truncate !bg-none text-[12px] font-medium leading-[20px] text-white !outline-none [&>option]:text-[#0f172a]">
            <option value="all">All Companies</option>
            {state.companies.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <Icon name="updown" className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[#94a3b8]" />
        </label>
        <nav aria-label="Main navigation" className="mt-4 space-y-1">
          {NAV_ITEMS.filter((i) => allowed(i.id)).map((i) => (
            <button key={i.id} type="button" onClick={() => go(i.id)} aria-current={activePage === i.id ? 'page' : undefined} className={`flex h-9 w-full items-center gap-2 rounded-[8px] px-4 text-[14px] font-medium ${activePage === i.id ? 'bg-[#0b63e5] text-white' : 'text-[#94a3b8] hover:bg-[#163567] hover:text-white'}`}>
              <Icon name={i.icon} />
              {i.label}
            </button>
          ))}
        </nav>
      </div>
      <div className="flex items-center justify-between border-t border-[#163567] p-4">
        <button type="button" onClick={() => go('profile')} className="flex min-w-0 items-center gap-2 text-left">
          <Avatar name={state.currentUser.name} />
          <span className="min-w-0">
            <span className="block truncate text-[12px] font-medium leading-[16px] text-white">{state.currentUser.name}</span>
            <span className="block truncate text-[12px] leading-[16px] text-[#94a3b8]">{state.currentUser.role}</span>
          </span>
        </button>
        {allowed('settings') && (
          <button type="button" onClick={() => go('settings')} aria-label="Settings" className={`flex h-7 w-7 items-center justify-center rounded-[8px] ${activePage === 'settings' ? 'bg-[#0b63e5] text-white' : 'text-[#94a3b8] hover:text-white'}`}>
            <Icon name="settings" />
          </button>
        )}
      </div>
    </div>
  );

  const usage = (p: (typeof partners)[number]) => (
    <button key={p.id} type="button" onClick={() => go('withdrawals')} className={`h-10 w-[136px] shrink-0 rounded-[8px] border px-[6px] text-left ${usageTone(p.pct).box} ${usageTone(p.pct).hover}`}>
      <span className="flex justify-between gap-2 text-[10px] font-medium leading-[14px]">
        <span className="truncate">{p.name}</span>
        <span className={`shrink-0 ${usageTone(p.pct).text}`}>{formatINR(p.drawn)}</span>
      </span>
      <span className="block text-[8px] leading-[13px] text-[#475569]">
        {p.pct}% of {formatINR(p.cap)} monthly limit
      </span>
    </button>
  );
  const pop = 'absolute right-0 top-[42px] z-40 rounded-[8px] border border-[#e2e8f0] bg-white p-1 shadow-lg';
  return (
    <div className="flex min-h-screen bg-white">
      <aside className="sticky top-0 hidden h-screen w-[255px] shrink-0 lg:block">{sidebar}</aside>
      {drawer && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-black/40" onClick={() => setDrawer(false)} aria-hidden="true" />
          <div className="relative h-full w-[255px]">{sidebar}</div>
          <button type="button" onClick={() => setDrawer(false)} aria-label="Close menu" className="absolute left-[263px] top-3 rounded-[8px] bg-white p-1.5">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
      {open && <div className="fixed inset-0 z-20" onClick={() => setOpen(null)} aria-hidden="true" />}

      <div className="flex min-w-0 flex-1 flex-col">
        {(storageBlocked || sync === 'offline' || sync === 'error') && (
          <p role="alert" className="bg-[#b91c1c] px-6 py-2 text-[13px] font-medium text-white">
            {storageBlocked ? 'This preview window can not save anything. Download the file and open it in Chrome; your data will be saved there.' : 'Connection lost. Your last changes may not be saved. Reload the page to reconnect.'}
          </p>
        )}
        <header className="sticky top-0 z-30 flex min-h-[73px] flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-[#e2e8f0] bg-white px-4 py-2.5 sm:px-6">
          <div className="flex items-center gap-3">
            <button type="button" onClick={() => setDrawer(true)} aria-label="Open menu" className="flex h-9 w-9 items-center justify-center rounded-[8px] border border-[#ebecee] lg:hidden">
              <Menu className="h-4 w-4" />
            </button>
            {TITLES[activePage] && <h1 className="text-[24px] font-semibold leading-[32px] tracking-[-0.24px]">{TITLES[activePage]}</h1>}
          </div>
          <div className="flex min-w-0 flex-1 items-center justify-end gap-2.5">
            {allowed('withdrawals') && (
              <div className="hidden gap-2 xl:flex">
                {partners.slice(0, 3).map(usage)}
                {partners.length > 3 && (
                  <div className="relative">
                    <button type="button" aria-label={`${partners.length - 3} more partners`} aria-expanded={open === 'partners'} onClick={() => setOpen(open === 'partners' ? null : 'partners')} className="h-10 rounded-[8px] border border-[#e2e8f0] px-2.5 text-[12px] font-semibold text-[#004cb6] hover:bg-[#f8fafc]">
                      +{partners.length - 3}
                    </button>
                    {open === 'partners' && <div className={`${pop} flex max-h-[60vh] flex-col gap-1.5 overflow-y-auto !p-2`}>{partners.slice(3).map(usage)}</div>}
                  </div>
                )}
              </div>
            )}
            <div className="relative min-w-0 max-w-[250px] flex-1">
              <div className="flex h-[33px] items-center gap-2.5 rounded-[8px] border border-[#ebecee] px-3 focus-within:outline-2 focus-within:outline-[#0b63e5]">
                <Icon name="search" />
                <input
                  type="search"
                  aria-label="Search for anything"
                  placeholder="Search for anything"
                  value={query}
                  onFocus={() => setOpen('search')}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setOpen('search');
                  }}
                  className="w-full min-w-0 bg-transparent text-[14px] !outline-none placeholder:text-[#475569]"
                />
              </div>
              {open === 'search' && query.trim() && (
                <div className={`${pop} w-[min(340px,calc(100vw-2rem))]`}>
                  {!results.length && <p className="px-3 py-4 text-center text-[13px] text-[#64748b]">Nothing found for “{query.trim()}”.</p>}
                  {results.map((r, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => {
                        go(r.page, r.txnId ? { kind: 'open', id: r.txnId } : null);
                        setQuery('');
                      }}
                      className="flex w-full items-center justify-between gap-3 rounded-[6px] px-3 py-2 text-left hover:bg-[#f1f5f9]"
                    >
                      <span className="min-w-0">
                        <span className="block truncate text-[13px] font-medium">{r.title}</span>
                        <span className="block truncate text-[11px] text-[#64748b]">{r.sub}</span>
                      </span>
                      <span className="shrink-0 text-[11px] text-[#64748b]">{r.kind}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
            <button type="button" aria-label={`Notifications, ${unread} unread`} aria-expanded={open === 'bell'} onClick={() => setOpen(open === 'bell' ? null : 'bell')} className="relative flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-[8px] border border-[#ebecee] hover:bg-[#f8fafc]">
              <Icon name="bell" />
              {unread > 0 && <span className="absolute right-[8px] top-[7px] h-[7px] w-[7px] rounded-full bg-[#ea580c] ring-1 ring-white" />}
            </button>
            <div className="relative shrink-0">
              <button type="button" aria-label="Create new" aria-expanded={open === 'plus'} onClick={() => setOpen(open === 'plus' ? null : 'plus')} className="flex h-[34px] w-[34px] items-center justify-center rounded-[8px] bg-[#004cb6] text-white hover:bg-[#0b63e5]">
                <Icon name="plus" size={18} />
              </button>
              {open === 'plus' && (
                <div className={`${pop} w-[210px]`}>
                  {CREATE.filter((c) => can(c.needs)).map((c) => (
                    <button
                      key={c.key}
                      type="button"
                      onClick={() => {
                        setOpen(null);
                        onQuickCreate(c.key);
                      }}
                      className="flex w-full items-center gap-2.5 rounded-[6px] px-3 py-2 text-left text-[13px] font-medium hover:bg-[#f1f5f9]"
                    >
                      <Icon name={c.icon} className="text-[#64748b]" /> {c.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </header>
        <main className="min-w-0 flex-1 px-4 pb-8 pt-7 sm:px-8">
          <React.Fragment key={visit}>{children}</React.Fragment>
        </main>
      </div>

      {open === 'bell' && (
        <aside aria-label="Notifications" className="fixed bottom-0 right-0 top-0 z-40 flex w-full max-w-[448px] flex-col border-l border-[#e2e8f0] bg-white shadow-xl">
          <div className="flex h-[65px] shrink-0 items-center gap-3 border-b border-[#e2e8f0] px-5">
            <h2 className="text-[16px] font-semibold">Notifications</h2>
            {unread > 0 && <span className="rounded-full bg-[#e0e7ff] px-2 py-0.5 text-[11px] font-semibold text-[#1e40af]">{unread} unread</span>}
            <button type="button" onClick={markAllNotificationsRead} className={`${linkBtn} ml-auto`}>
              Mark all read
            </button>
            <button type="button" aria-label="Close notifications" onClick={() => setOpen(null)} className="flex h-7 w-7 items-center justify-center rounded-[6px] text-[#64748b] hover:bg-[#f1f5f9]">
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="divide-y divide-[#e2e8f0] overflow-y-auto">
            {!notifications.length && <p className="px-5 py-12 text-center text-[13px] text-[#64748b]">You are all caught up.</p>}
            {notifications.map((n) => {
              const Mark = n.category === 'Invoices & Payments' ? Receipt : n.category === 'Banking & Imports' ? Landmark : n.category === 'Team & Access' ? Users : CheckCircle2;
              return (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => {
                    markNotificationRead(n.id);
                    go(n.targetPage);
                  }}
                  className={`flex w-full gap-3 px-4 py-4 text-left hover:bg-[#f8fafc] ${n.read ? '' : 'bg-[#f3f6ff]'}`}
                >
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] bg-[#e0e7ff] text-[#004cb6]">
                    <Mark className="h-4 w-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[13px]">{n.title}</span>
                    <span className="mt-1.5 flex justify-between text-[11px] text-[#64748b]">
                      <span>{n.category}</span>
                      <span>{timeAgo(n.at)}</span>
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </aside>
      )}
    </div>
  );
};
