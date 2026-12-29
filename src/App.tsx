import React, { useCallback, useState } from 'react';
import { AuthAndOnboarding } from './components/auth/AuthAndOnboarding';
import { AppShell } from './components/layout/AppShell';
import { BankingPage } from './components/pages/BankingPage';
import { BorrowLendPage } from './components/pages/BorrowLendPage';
import { DashboardPage } from './components/pages/DashboardPage';
import { EmployeeLoansPage } from './components/pages/EmployeeLoansPage';
import { FoldersPage } from './components/pages/FoldersPage';
import { InvoicesPage } from './components/pages/InvoicesPage';
import { ReportsPage } from './components/pages/ReportsPage';
import { SettingsPage } from './components/pages/SettingsPage';
import { TaxesPage } from './components/pages/TaxesPage';
import { TransactionsPage, type EntryFormMode } from './components/pages/TransactionsPage';
import { WithdrawalsPage } from './components/pages/WithdrawalsPage';
import { ConfirmProvider, EmptyState, Toasts, plainBtn, primaryBtn } from './components/ui/Kit';
import { FinanceProvider, PAGE_PERMISSION, useFinance } from './context/FinanceContext';

const Router: React.FC = () => {
  const { state, phase, slowConnect, useThisDeviceOnly: keepLocal, loadSampleData, setAuthScreen, activePage, setActivePage, can } = useFinance();
  const [entryMode, setEntryMode] = useState<EntryFormMode | null>(null);
  const [newInvoice, setNewInvoice] = useState(false);
  const [invoiceId, setInvoiceId] = useState<string | null>(null);
  const clearEntry = useCallback(() => setEntryMode(null), []);
  const clearNewInvoice = useCallback(() => setNewInvoice(false), []);
  const clearInvoiceId = useCallback(() => setInvoiceId(null), []);

  if (state.authScreen !== 'app') return <AuthAndOnboarding />;
  if (phase !== 'ready')
    return (
      <main className="flex min-h-screen items-center justify-center p-6 text-center">
        {phase === 'connecting' ? (
          <div className="space-y-4">
            <p className="text-[15px] font-medium">Opening your workspace…</p>
            {slowConnect && (
              <button type="button" className={plainBtn} onClick={keepLocal}>
                Continue on this device only
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            <h1 className="text-[22px] font-semibold">Nothing is stored here yet</h1>
            <div className="flex justify-center gap-2">
              <button type="button" className={primaryBtn} onClick={() => setAuthScreen('onboarding-welcome')}>
                Set up my company
              </button>
              <button type="button" className={plainBtn} onClick={loadSampleData}>
                Load sample data
              </button>
            </div>
          </div>
        )}
      </main>
    );

  const openInvoice = (id: string) => {
    setInvoiceId(id);
    setActivePage('invoices');
  };
  const quickCreate = (kind: string) => {
    if (kind === 'invoice') {
      setNewInvoice(true);
      setActivePage('invoices');
      return;
    }
    setEntryMode((kind === 'borrow-lend' ? 'borrow' : kind) as EntryFormMode);
    setActivePage('transactions');
  };
  const permission = PAGE_PERMISSION[activePage];

  return (
    <AppShell onQuickCreate={quickCreate}>
      {permission && !can(permission) ? (
        <div className="rounded-[12px] border border-[#e2e8f0] bg-white">
          <EmptyState title="Your role can not open this page" text={`${state.currentUser.role} does not have access. A Founder can change this in Settings.`} />
        </div>
      ) : (
        <>
          {activePage === 'dashboard' && <DashboardPage onQuickCreate={quickCreate} />}
          {activePage === 'transactions' && <TransactionsPage externalFormMode={entryMode} onClearExternalFormMode={clearEntry} onOpenInvoice={openInvoice} />}
          {activePage === 'invoices' && <InvoicesPage openCreateExternal={newInvoice} onClearCreateExternal={clearNewInvoice} openId={invoiceId} onClearOpenId={clearInvoiceId} />}
          {activePage === 'borrow-lend' && <BorrowLendPage />}
          {activePage === 'banking' && <BankingPage />}
          {activePage === 'folders' && <FoldersPage />}
          {activePage === 'employee-loans' && <EmployeeLoansPage />}
          {activePage === 'withdrawals' && <WithdrawalsPage />}
          {activePage === 'taxes' && <TaxesPage onOpenInvoice={openInvoice} />}
          {activePage === 'reports' && <ReportsPage onOpenInvoice={openInvoice} />}
          {activePage === 'settings' && <SettingsPage />}
        </>
      )}
    </AppShell>
  );
};

export function App() {
  return (
    <FinanceProvider>
      <ConfirmProvider>
        <Router />
        <Toasts />
      </ConfirmProvider>
    </FinanceProvider>
  );
}

export default App;
