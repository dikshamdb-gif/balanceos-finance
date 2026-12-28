import React, { useState } from 'react';
import { FinanceProvider, useFinance } from './context/FinanceContext';
import { AuthAndOnboarding } from './components/auth/AuthAndOnboarding';
import { AppShell } from './components/layout/AppShell';
import { DashboardPage } from './components/pages/DashboardPage';
import { TransactionsPage, type EntryFormMode } from './components/pages/TransactionsPage';
import { InvoicesPage } from './components/pages/InvoicesPage';
import { BorrowLendPage } from './components/pages/BorrowLendPage';
import { BankingPage } from './components/pages/BankingPage';
import { FoldersPage } from './components/pages/FoldersPage';
import { EmployeeLoansPage } from './components/pages/EmployeeLoansPage';
import { WithdrawalsPage } from './components/pages/WithdrawalsPage';
import { TaxesPage } from './components/pages/TaxesPage';
import { SettingsPage } from './components/pages/SettingsPage';

const BalanceOSRouter: React.FC = () => {
  const { state, activePage, setActivePage } = useFinance();
  const [quickTxnMode, setQuickTxnMode] = useState<EntryFormMode | null>(null);
  const [quickCreateInvoice, setQuickCreateInvoice] = useState(false);

  if (state.authScreen !== 'app') {
    return <AuthAndOnboarding />;
  }

  const handleQuickCreate = (kind: string) => {
    if (kind === 'invoice') {
      setActivePage('invoices');
      setQuickCreateInvoice(true);
      return;
    }
    if (kind === 'borrow-lend') {
      setActivePage('transactions');
      setQuickTxnMode('borrow');
      return;
    }
    setActivePage('transactions');
    setQuickTxnMode(kind as EntryFormMode);
  };

  return (
    <AppShell onQuickCreate={handleQuickCreate}>
      {activePage === 'dashboard' && <DashboardPage onQuickCreate={handleQuickCreate} />}
      {activePage === 'transactions' && (
        <TransactionsPage
          externalFormMode={quickTxnMode}
          onClearExternalFormMode={() => setQuickTxnMode(null)}
        />
      )}
      {activePage === 'invoices' && (
        <InvoicesPage
          openCreateExternal={quickCreateInvoice}
          onClearCreateExternal={() => setQuickCreateInvoice(false)}
        />
      )}
      {activePage === 'borrow-lend' && <BorrowLendPage />}
      {activePage === 'banking' && <BankingPage />}
      {activePage === 'folders' && <FoldersPage />}
      {activePage === 'employee-loans' && <EmployeeLoansPage />}
      {activePage === 'withdrawals' && <WithdrawalsPage />}
      {activePage === 'taxes' && <TaxesPage />}
      {activePage === 'settings' && <SettingsPage />}
    </AppShell>
  );
};

export function App() {
  return (
    <FinanceProvider>
      <BalanceOSRouter />
    </FinanceProvider>
  );
}

export default App;
