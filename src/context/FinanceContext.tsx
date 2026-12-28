import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { INITIAL_STATE } from '../data/seedData';
import type {
  AppState,
  AuditLogEntry,
  AuthScreen,
  BankAccount,
  BorrowLendFacility,
  Company,
  EmployeeLoan,
  FolderItem,
  Invoice,
  InvoiceSettings,
  OrganizationSettings,
  PageId,
  RolePermissionMatrix,
  TagItem,
  Transaction,
  TransactionType,
  UserItem,
  WithdrawalPolicy,
} from '../types/finance';
import { currentMonthISO, formatINR, todayISO, uid } from '../utils/format';

const STORAGE_KEY = 'balanceos_finance_state_v3';
const SYNC_CHANNEL = 'balanceos_live_sync_v3';

interface ToastMessage {
  id: string;
  text: string;
  tone: 'success' | 'info' | 'warning' | 'error';
}

interface ExpenseBatchRow {
  date: string;
  party: string;
  folderId?: string;
  amount: number;
  gstInclusive: boolean;
  gstRate: number;
  remarks: string;
  attachmentName?: string;
}

interface FinanceContextValue {
  state: AppState;
  lastSyncedAt: number;
  activePage: PageId;
  setActivePage: (page: PageId) => void;
  selectedTxnId: string | null;
  setSelectedTxnId: (id: string | null) => void;
  toasts: ToastMessage[];
  pushToast: (text: string, tone?: ToastMessage['tone']) => void;
  dismissToast: (id: string) => void;

  // Auth & Onboarding
  setAuthScreen: (screen: AuthScreen) => void;
  setSelectedCompanyId: (companyId: string) => void;
  signInUser: (email: string) => void;
  signUpUser: (name: string, email: string, phone: string) => void;
  completeOnboardingOrg: (company: Omit<Company, 'id'>, orgName: string) => void;
  completeOnboardingFy: (fy: string, booksFrom: string, currency: 'INR' | 'USD', numbering: 'indian' | 'international') => void;
  finishOnboarding: () => void;
  startFreshWorkspace: () => void;
  resetDemoData: () => void;
  updateCurrentUser: (patch: Partial<AppState['currentUser']>) => void;

  // Transactions
  addExpenses: (companyId: string, accountId: string, rows: ExpenseBatchRow[]) => void;
  addIncome: (input: {
    companyId: string;
    accountId: string;
    date: string;
    client: string;
    folderId?: string;
    invoiceId?: string;
    currency: 'INR' | 'USD';
    receivedAmount: number;
    exchangeRate?: number;
    tdsWithheld?: number;
    utr: string;
    remarks: string;
    attachmentName?: string;
  }) => void;
  addTransfer: (input: {
    companyId: string;
    fromAccountId: string;
    toAccountId: string;
    date: string;
    amount: number;
    transferMode: string;
    utr: string;
    remarks: string;
  }) => void;
  completeTransaction: (txnId: string, party: string, type: TransactionType, folderId?: string) => void;
  updateTransaction: (
    txnId: string,
    patch: {
      date: string;
      party: string;
      folderId?: string;
      remarks: string;
      accountId: string;
      amount: number;
      gstInclusive: boolean;
      gstRate: number;
      tdsAmount: number;
      utr: string;
      attachmentName?: string;
    }
  ) => void;
  deleteTransaction: (txnId: string) => void;
  bulkDeleteTransactions: (txnIds: string[]) => void;
  importStatementRows: (
    companyId: string,
    accountId: string,
    rows: Array<{ date: string; narration: string; party: string; folderId?: string; type: 'Income' | 'Expense'; amount: number; utr: string; incomplete: boolean }>
  ) => void;

  // Invoices
  createInvoice: (inv: Omit<Invoice, 'id' | 'paidAmount' | 'status'>) => void;
  recordInvoicePayment: (input: {
    invoiceId: string;
    receivedAmount: number;
    exchangeRate?: number;
    tdsWithheld?: number;
    accountId: string;
    date: string;
    utr: string;
  }) => void;
  updateInvoiceSettings: (settings: InvoiceSettings) => void;

  // Banking
  addBankAccount: (acc: Omit<BankAccount, 'id'>, replenishFromAccountId?: string) => void;

  // Borrow & Lend
  createFacility: (input: Omit<BorrowLendFacility, 'id' | 'code' | 'settledAmount' | 'status' | 'events'>) => void;
  recordFacilityEvent: (input: {
    facilityId: string;
    amount: number;
    interestComponent: number;
    accountId: string;
    toAccountId?: string;
    date: string;
    utr: string;
    remarks: string;
  }) => void;

  // Employee Loans
  createEmployeeLoan: (input: {
    companyId: string;
    employeeName: string;
    department: string;
    principalAmount: number;
    alreadyRecoveredAmount?: number;
    interestRate: number;
    tenureMonths: number;
    installmentAmount: number;
    recoveryMode: string;
    disbursementAccountId: string;
    disbursementDate: string;
    expectedClosureDate: string;
    purpose: string;
    alreadyDisbursed: boolean;
  }) => void;
  recordEmployeeLoanRecovery: (input: {
    loanId: string;
    accountId: string;
    amount: number;
    channel: string;
    date: string;
    utr: string;
    remarks: string;
  }) => void;

  // Withdrawals
  recordWithdrawal: (input: {
    partnerId: string;
    companyId: string;
    accountId: string;
    amount: number;
    withdrawalType: string;
    date: string;
    utr: string;
    remarks: string;
  }) => void;
  approveWithdrawal: (withdrawalId: string) => void;
  rejectWithdrawal: (withdrawalId: string) => void;

  // Folders & Tags
  addFolder: (folder: Omit<FolderItem, 'id'>) => void;
  updateFolder: (folderId: string, patch: Partial<Omit<FolderItem, 'id'>>) => void;
  deleteFolder: (folderId: string) => void;
  addTag: (tag: Omit<TagItem, 'id'>) => void;
  toggleTagStatus: (tagId: string) => void;

  // Settings
  updateOrganization: (patch: Partial<OrganizationSettings>) => void;
  addCompany: (company: Omit<Company, 'id'>) => void;
  updateWithdrawalPolicy: (policy: WithdrawalPolicy) => void;
  inviteUser: (user: Omit<UserItem, 'id' | 'status' | 'twoFactorEnabled'>) => void;
  removeUser: (userId: string) => void;
  toggleRolePermission: (roleId: string, key: keyof RolePermissionMatrix['permissions']) => void;
  addRole: (name: string, description: string, copyFromRoleId?: string) => void;
  toggleNotificationPref: (id: string, channel: 'web' | 'email') => void;
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;
}

const FinanceContext = createContext<FinanceContextValue | null>(null);

function nowTimestamp(): string {
  return new Date().toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

function nextTxnCode(transactions: Transaction[], offset = 0): string {
  const maxNum = transactions.reduce((max, t) => {
    const tail = Number.parseInt(t.txnCode.split('-').pop() || '0', 10);
    return Number.isFinite(tail) && tail > max ? tail : max;
  }, 891);
  const year = todayISO().slice(0, 4);
  return `TXN-${year}-${String(maxNum + 1 + offset).padStart(4, '0')}`;
}

/**
 * Applies a signed cashflow delta to a Bank/Cash/Corporate Card account.
 * For Bank & Cash: positive = balance increases; negative = balance decreases.
 * For Corporate Card: balance tracks utilized spend, so spending (direction='out') increases utilized balance
 * while repayments/reversals decrease utilized balance.
 */
function adjustAccountBalance(
  accounts: BankAccount[],
  accountId: string,
  amount: number,
  direction: 'in' | 'out'
): BankAccount[] {
  return accounts.map((acc) => {
    if (acc.id !== accountId) return acc;
    if (acc.type === 'Corporate Card') {
      const next = direction === 'out' ? acc.balance + amount : acc.balance - amount;
      return { ...acc, balance: Math.max(0, next) };
    }
    const next = direction === 'in' ? acc.balance + amount : acc.balance - amount;
    return { ...acc, balance: Math.max(0, next) };
  });
}

function reverseSingleTransaction(prev: AppState, target: Transaction): AppState {
  let accounts = prev.accounts;
  let invoices = prev.invoices;
  let facilities = prev.facilities;
  let employeeLoans = prev.employeeLoans;
  let withdrawals = prev.withdrawals;

  if (target.type === 'Income') {
    accounts = adjustAccountBalance(accounts, target.accountId, target.amount, 'out');
    if (target.invoiceId) {
      invoices = invoices.map((inv) => {
        if (inv.id !== target.invoiceId) return inv;
        const settledDelta =
          inv.currency === 'USD'
            ? target.foreignAmount || Math.round(target.amount / (target.exchangeRate || 96))
            : target.amount + (target.tdsAmount || 0);
        const newPaid = Math.max(0, inv.paidAmount - settledDelta);
        const status =
          newPaid >= inv.totalAmount
            ? 'Paid'
            : newPaid > 0
            ? 'Partially Paid'
            : inv.dueDate < todayISO()
            ? 'Overdue'
            : 'Pending';
        return { ...inv, paidAmount: newPaid, status };
      });
    }
  } else if (target.type === 'Expense') {
    accounts = adjustAccountBalance(accounts, target.accountId, target.amount, 'in');
  } else if (target.type === 'Transfer') {
    accounts = adjustAccountBalance(accounts, target.accountId, target.amount, 'in');
    if (target.toAccountId) {
      accounts = adjustAccountBalance(accounts, target.toAccountId, target.amount, 'out');
    }
  } else if (target.type === 'Partner Withdraw') {
    accounts = adjustAccountBalance(accounts, target.accountId, target.amount, 'in');
    if (target.withdrawalId) {
      withdrawals = withdrawals.filter((w) => w.id !== target.withdrawalId);
    } else {
      withdrawals = withdrawals.filter(
        (w) => !(w.partnerId === target.partnerId && w.utr === target.utr && w.amount === target.amount)
      );
    }
  } else if (target.type === 'Employee Loan' && target.loanId) {
    if (target.loanAction === 'disburse') {
      accounts = adjustAccountBalance(accounts, target.accountId, target.amount, 'in');
      employeeLoans = employeeLoans.filter((l) => l.id !== target.loanId);
    } else {
      accounts = adjustAccountBalance(accounts, target.accountId, target.amount, 'out');
      employeeLoans = employeeLoans.map((l) => {
        if (l.id !== target.loanId) return l;
        const newRec = Math.max(0, l.recoveredAmount - target.amount);
        return {
          ...l,
          recoveredAmount: newRec,
          status: newRec >= l.principalAmount ? 'Closed' : 'Active',
          events: target.loanEventId
            ? l.events.filter((ev) => ev.id !== target.loanEventId)
            : l.events.filter((ev) => !(ev.utr === target.utr && ev.amount === target.amount)),
        };
      });
    }
  } else if ((target.type === 'Borrow' || target.type === 'Lend' || target.type === 'Inter-Company') && target.facilityId) {
    const fac = facilities.find((f) => f.id === target.facilityId);
    if (fac) {
      if (target.facilityAction === 'create') {
        if (target.type === 'Borrow') {
          accounts = adjustAccountBalance(accounts, target.accountId, target.amount, 'out');
        } else if (target.type === 'Lend') {
          accounts = adjustAccountBalance(accounts, target.accountId, target.amount, 'in');
        } else if (target.type === 'Inter-Company') {
          accounts = adjustAccountBalance(accounts, target.accountId, target.amount, 'in');
          if (target.toAccountId) accounts = adjustAccountBalance(accounts, target.toAccountId, target.amount, 'out');
        }
        facilities = facilities.filter((f) => f.id !== target.facilityId);
      } else {
        const matchedEv = target.facilityEventId
          ? fac.events.find((e) => e.id === target.facilityEventId)
          : fac.events.find((e) => e.utr === target.utr && e.amount + e.interestComponent === target.amount);
        const principalPart = matchedEv ? matchedEv.amount : target.amount;
        if (target.type === 'Borrow') {
          accounts = adjustAccountBalance(accounts, target.accountId, target.amount, 'in');
        } else if (target.type === 'Lend') {
          accounts = adjustAccountBalance(accounts, target.accountId, target.amount, 'out');
        } else if (target.type === 'Inter-Company') {
          accounts = adjustAccountBalance(accounts, target.accountId, target.amount, 'in');
          if (target.toAccountId) accounts = adjustAccountBalance(accounts, target.toAccountId, target.amount, 'out');
        }
        facilities = facilities.map((f) => {
          if (f.id !== target.facilityId) return f;
          const newSettled = Math.max(0, f.settledAmount - principalPart);
          return {
            ...f,
            settledAmount: newSettled,
            status: newSettled >= f.principalAmount ? 'Settled' : 'Active',
            events: matchedEv ? f.events.filter((e) => e.id !== matchedEv.id) : f.events,
          };
        });
      }
    }
  }

  return {
    ...prev,
    accounts,
    invoices,
    facilities,
    employeeLoans,
    withdrawals,
    transactions: prev.transactions.filter((t) => t.id !== target.id),
  };
}

export const FinanceProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<AppState>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        return JSON.parse(raw) as AppState;
      }
    } catch {
      // fallback to seed
    }
    return INITIAL_STATE;
  });

  const [lastSyncedAt, setLastSyncedAt] = useState<number>(() => Date.now());
  const [activePage, setActivePage] = useState<PageId>('dashboard');
  const [selectedTxnId, setSelectedTxnId] = useState<string | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const skipNextBroadcastRef = useRef(false);
  const channelRef = useRef<BroadcastChannel | null>(null);

  useEffect(() => {
    if (typeof BroadcastChannel !== 'undefined') {
      const ch = new BroadcastChannel(SYNC_CHANNEL);
      channelRef.current = ch;
      ch.onmessage = (event) => {
        if (event.data && event.data.type === 'STATE_SYNC' && event.data.payload) {
          skipNextBroadcastRef.current = true;
          setState(event.data.payload as AppState);
          setLastSyncedAt(Date.now());
        }
      };
    }
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY && e.newValue) {
        try {
          skipNextBroadcastRef.current = true;
          setState(JSON.parse(e.newValue) as AppState);
          setLastSyncedAt(Date.now());
        } catch {
          // ignore parse failures
        }
      }
    };
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener('storage', onStorage);
      channelRef.current?.close();
    };
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      setLastSyncedAt(Date.now());
      if (skipNextBroadcastRef.current) {
        skipNextBroadcastRef.current = false;
      } else {
        channelRef.current?.postMessage({ type: 'STATE_SYNC', payload: state });
      }
    } catch {
      // ignore quota errors
    }
  }, [state]);

  const pushToast = (text: string, tone: ToastMessage['tone'] = 'success') => {
    const id = uid('toast');
    setToasts((prev) => [...prev, { id, text, tone }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
  };

  const dismissToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  const makeAudit = (actor: string, module: string, action: string, details: string): AuditLogEntry => ({
    id: uid('aud'),
    timestamp: nowTimestamp(),
    actor,
    module,
    action,
    details,
  });

  const setAuthScreen = (authScreen: AuthScreen) => {
    setState((prev) => ({ ...prev, authScreen }));
  };

  const setSelectedCompanyId = (selectedCompanyId: string) => {
    setState((prev) => ({ ...prev, selectedCompanyId }));
  };

  const signInUser = (email: string) => {
    setState((prev) => {
      const matched = prev.users.find((u) => u.email.toLowerCase() === email.toLowerCase());
      return {
        ...prev,
        currentUser: {
          ...prev.currentUser,
          email,
          name: matched?.name || prev.currentUser.name,
          role: matched?.role || prev.currentUser.role,
        },
        authScreen: 'login-2fa',
      };
    });
  };

  const signUpUser = (name: string, email: string, phone: string) => {
    setState((prev) => ({
      ...prev,
      currentUser: {
        ...prev.currentUser,
        name: name.trim() || 'Arjun Mehta',
        email: email.trim(),
        phone: phone.trim(),
        role: 'Founder • Admin',
      },
      authScreen: 'signup-verify',
    }));
  };

  const completeOnboardingOrg = (company: Omit<Company, 'id'>, orgName: string) => {
    setState((prev) => {
      const newCompId = prev.companies[0]?.id || 'comp-1';
      const updatedCompanies =
        prev.companies.length > 0
          ? [{ ...company, id: newCompId }, ...prev.companies.slice(1)]
          : [{ ...company, id: newCompId }];
      return {
        ...prev,
        companies: updatedCompanies,
        organization: {
          ...prev.organization,
          orgName: orgName || prev.organization.orgName,
          setupOrgDone: true,
          setupTaxDone: Boolean(company.gstin),
          showPrereqBanner: false,
        },
        authScreen: 'onboarding-fy',
      };
    });
  };

  const completeOnboardingFy = (
    fy: string,
    booksFrom: string,
    currency: 'INR' | 'USD',
    numbering: 'indian' | 'international'
  ) => {
    setState((prev) => ({
      ...prev,
      organization: {
        ...prev.organization,
        financialYearCycle: fy,
        booksBeginningFrom: booksFrom,
        primaryCurrency: currency,
        numberingFormat: numbering,
        setupFyDone: true,
      },
      authScreen: 'onboarding-complete',
    }));
  };

  const finishOnboarding = () => {
    setState((prev) => ({ ...prev, authScreen: 'app' }));
    setActivePage('dashboard');
  };

  const startFreshWorkspace = () => {
    setState((prev) => ({
      ...prev,
      authScreen: 'onboarding-welcome',
      accounts: [],
      transactions: [],
      invoices: [],
      facilities: [],
      employeeLoans: [],
      withdrawals: [],
      organization: {
        ...prev.organization,
        setupOrgDone: false,
        setupFyDone: false,
        setupTaxDone: false,
        showPrereqBanner: true,
      },
    }));
  };

  const resetDemoData = () => {
    localStorage.removeItem(STORAGE_KEY);
    setState(INITIAL_STATE);
    setActivePage('dashboard');
    setSelectedTxnId(null);
    pushToast('Demo workspace restored to initial state', 'info');
  };

  const updateCurrentUser = (patch: Partial<AppState['currentUser']>) => {
    setState((prev) => ({
      ...prev,
      currentUser: { ...prev.currentUser, ...patch },
      auditLogs: [makeAudit(prev.currentUser.name, 'Profile', 'Updated Profile', 'Updated account preferences or security settings.'), ...prev.auditLogs],
    }));
    pushToast('Profile settings saved');
  };

  const addExpenses = (companyId: string, accountId: string, rows: ExpenseBatchRow[]) => {
    const validCount = rows.filter((r) => r.amount > 0 && r.party.trim()).length;
    if (validCount === 0) {
      pushToast('Please enter a vendor name and valid amount', 'warning');
      return;
    }
    setState((prev) => {
      const validRows = rows.filter((r) => r.amount > 0 && r.party.trim());
      if (validRows.length === 0) return prev;
      let totalSpent = 0;
      const newTxns: Transaction[] = validRows.map((r, idx) => {
        totalSpent += r.amount;
        const gstAmount = r.gstInclusive ? Math.round((r.amount * r.gstRate) / (100 + r.gstRate)) : 0;
        return {
          id: uid('txn'),
          txnCode: nextTxnCode(prev.transactions, idx),
          date: r.date,
          companyId,
          type: 'Expense',
          party: r.party.trim(),
          folderId: r.folderId || undefined,
          remarks: r.remarks.trim() || `Expense paid to ${r.party.trim()}`,
          accountId,
          amount: r.amount,
          gstInclusive: r.gstInclusive,
          gstRate: r.gstInclusive ? r.gstRate : 0,
          gstAmount,
          utr: `EXP${Date.now().toString().slice(-6)}${idx}`,
          updatedBy: prev.currentUser.name,
          attachmentName: r.attachmentName,
        };
      });

      const accounts = adjustAccountBalance(prev.accounts, accountId, totalSpent, 'out');
      const updatedAcc = accounts.find((a) => a.id === accountId);
      const notifications =
        updatedAcc && updatedAcc.type !== 'Corporate Card' && updatedAcc.balance < 25000
          ? [
              {
                id: uid('notif'),
                category: 'Banking & Imports' as const,
                title: `Low balance alert: ${updatedAcc.displayName} is now at ${formatINR(updatedAcc.balance)}.`,
                timeAgo: 'Just now',
                read: false,
                targetPage: 'banking' as const,
              },
              ...prev.notifications,
            ]
          : updatedAcc && updatedAcc.type === 'Corporate Card' && updatedAcc.creditLimit && updatedAcc.balance >= updatedAcc.creditLimit * 0.8
          ? [
              {
                id: uid('notif'),
                category: 'Compliance' as const,
                title: `Card limit alert: ${updatedAcc.displayName} is ${Math.round((updatedAcc.balance / updatedAcc.creditLimit) * 100)}% utilized.`,
                timeAgo: 'Just now',
                read: false,
                targetPage: 'banking' as const,
              },
              ...prev.notifications,
            ]
          : prev.notifications;

      return {
        ...prev,
        accounts,
        notifications,
        transactions: [...newTxns, ...prev.transactions],
        auditLogs: [
          makeAudit(
            prev.currentUser.name,
            'Transactions',
            'Expense Batch Saved',
            `Recorded ${newTxns.length} expense entr${newTxns.length > 1 ? 'ies' : 'y'} totaling ${formatINR(totalSpent)}.`
          ),
          ...prev.auditLogs,
        ],
      };
    });
    pushToast(`Recorded ${validCount} expense entr${validCount > 1 ? 'ies' : 'y'}`);
  };

  const addIncome: FinanceContextValue['addIncome'] = (input) => {
    const rate = input.currency === 'USD' ? input.exchangeRate || 85 : 1;
    const baseInr = Math.round(input.receivedAmount * rate);
    const tds = input.tdsWithheld || 0;

    setState((prev) => {
      const txn: Transaction = {
        id: uid('txn'),
        txnCode: nextTxnCode(prev.transactions),
        date: input.date,
        companyId: input.companyId,
        type: 'Income',
        party: input.client.trim(),
        folderId: input.folderId || undefined,
        remarks: input.remarks.trim() || (input.invoiceId ? `Payment against ${input.invoiceId}` : `Receipt from ${input.client}`),
        accountId: input.accountId,
        amount: baseInr,
        currency: input.currency,
        foreignAmount: input.currency === 'USD' ? input.receivedAmount : undefined,
        exchangeRate: input.currency === 'USD' ? rate : undefined,
        tdsAmount: tds,
        gstAmount: Math.round((baseInr * 18) / 118),
        gstInclusive: true,
        gstRate: 18,
        utr: input.utr,
        invoiceId: input.invoiceId || undefined,
        updatedBy: prev.currentUser.name,
        attachmentName: input.attachmentName,
      };

      const accounts = adjustAccountBalance(prev.accounts, input.accountId, baseInr, 'in');

      const invoices = input.invoiceId
        ? prev.invoices.map((inv) => {
            if (inv.id !== input.invoiceId) return inv;
            const settledDelta = inv.currency === 'USD' ? input.receivedAmount : baseInr + tds;
            const newPaid = Math.min(inv.totalAmount, inv.paidAmount + settledDelta);
            const status = newPaid >= inv.totalAmount ? 'Paid' : newPaid > 0 ? 'Partially Paid' : inv.status;
            return { ...inv, paidAmount: newPaid, status };
          })
        : prev.invoices;

      return {
        ...prev,
        accounts,
        invoices,
        transactions: [txn, ...prev.transactions],
        auditLogs: [
          makeAudit(prev.currentUser.name, 'Transactions', 'Income Recorded', `Credited ${formatINR(baseInr)} from ${input.client}.`),
          ...prev.auditLogs,
        ],
      };
    });
    pushToast(`Income of ${formatINR(baseInr)} recorded`);
  };

  const addTransfer: FinanceContextValue['addTransfer'] = (input) => {
    if (input.fromAccountId === input.toAccountId || input.amount <= 0) return;
    setState((prev) => {
      const fromAcc = prev.accounts.find((a) => a.id === input.fromAccountId);
      const toAcc = prev.accounts.find((a) => a.id === input.toAccountId);
      let accounts = adjustAccountBalance(prev.accounts, input.fromAccountId, input.amount, 'out');
      accounts = adjustAccountBalance(accounts, input.toAccountId, input.amount, 'in');
      const txn: Transaction = {
        id: uid('txn'),
        txnCode: nextTxnCode(prev.transactions),
        date: input.date,
        companyId: input.companyId,
        type: 'Transfer',
        party: `Internal Transfer — ${fromAcc?.displayName || 'Source'} → ${toAcc?.displayName || 'Dest'}`,
        remarks: input.remarks || `${input.transferMode} internal fund transfer`,
        accountId: input.fromAccountId,
        toAccountId: input.toAccountId,
        amount: input.amount,
        transferMode: input.transferMode,
        utr: input.utr,
        updatedBy: prev.currentUser.name,
      };
      return {
        ...prev,
        accounts,
        transactions: [txn, ...prev.transactions],
        auditLogs: [
          makeAudit(
            prev.currentUser.name,
            'Banking',
            'Funds Transferred',
            `Transferred ${formatINR(input.amount)} from ${fromAcc?.displayName} to ${toAcc?.displayName}.`
          ),
          ...prev.auditLogs,
        ],
      };
    });
    pushToast(`Transferred ${formatINR(input.amount)} between accounts`);
  };

  const completeTransaction = (txnId: string, party: string, type: TransactionType, folderId?: string) => {
    setState((prev) => ({
      ...prev,
      transactions: prev.transactions.map((t) =>
        t.id === txnId ? { ...t, party, type, folderId: folderId || t.folderId, incomplete: false, updatedBy: prev.currentUser.name } : t
      ),
      auditLogs: [
        makeAudit(prev.currentUser.name, 'Transactions', 'Categorized Entry', `Completed bank feed entry for ${party} (${type}).`),
        ...prev.auditLogs,
      ],
    }));
    pushToast('Incomplete transaction categorized');
  };

  const updateTransaction: FinanceContextValue['updateTransaction'] = (txnId, patch) => {
    setState((prev) => {
      const target = prev.transactions.find((t) => t.id === txnId);
      if (!target) return prev;
      let accounts = prev.accounts;
      if (target.type === 'Income') {
        accounts = adjustAccountBalance(accounts, target.accountId, target.amount, 'out');
        accounts = adjustAccountBalance(accounts, patch.accountId, patch.amount, 'in');
      } else if (target.type === 'Expense') {
        accounts = adjustAccountBalance(accounts, target.accountId, target.amount, 'in');
        accounts = adjustAccountBalance(accounts, patch.accountId, patch.amount, 'out');
      }
      const gstAmount = patch.gstInclusive ? Math.round((patch.amount * patch.gstRate) / (100 + patch.gstRate)) : 0;
      return {
        ...prev,
        accounts,
        transactions: prev.transactions.map((t) =>
          t.id === txnId
            ? {
                ...t,
                date: patch.date,
                party: patch.party.trim(),
                folderId: patch.folderId || undefined,
                remarks: patch.remarks,
                accountId: patch.accountId,
                amount: patch.amount,
                gstInclusive: patch.gstInclusive,
                gstRate: patch.gstInclusive ? patch.gstRate : 0,
                gstAmount,
                tdsAmount: patch.tdsAmount,
                utr: patch.utr,
                attachmentName: patch.attachmentName,
                incomplete: false,
                updatedBy: prev.currentUser.name,
              }
            : t
        ),
        auditLogs: [
          makeAudit(
            prev.currentUser.name,
            'Transactions',
            'Updated Entry',
            `Edited ${target.txnCode} (${patch.party}) to ${formatINR(patch.amount)}.`
          ),
          ...prev.auditLogs,
        ],
      };
    });
    pushToast('Transaction updated & balances reconciled');
  };

  const deleteTransaction = (txnId: string) => {
    setState((prev) => {
      const target = prev.transactions.find((t) => t.id === txnId);
      if (!target) return prev;
      const reverted = reverseSingleTransaction(prev, target);
      return {
        ...reverted,
        auditLogs: [
          makeAudit(
            prev.currentUser.name,
            'Transactions',
            'Deleted & Reversed Entry',
            `Removed ${target.txnCode} (${target.party || target.remarks}) and reversed balance impact.`
          ),
          ...reverted.auditLogs,
        ],
      };
    });
    setSelectedTxnId(null);
    pushToast('Transaction deleted & balance reversed', 'info');
  };

  const bulkDeleteTransactions = (txnIds: string[]) => {
    if (txnIds.length === 0) return;
    setState((prev) => {
      let next = prev;
      let count = 0;
      for (const id of txnIds) {
        const target = next.transactions.find((t) => t.id === id);
        if (target) {
          next = reverseSingleTransaction(next, target);
          count += 1;
        }
      }
      if (count === 0) return prev;
      return {
        ...next,
        auditLogs: [
          makeAudit(
            prev.currentUser.name,
            'Transactions',
            'Bulk Deleted & Reversed',
            `Removed ${count} transaction(s) and reversed linked balances.`
          ),
          ...next.auditLogs,
        ],
      };
    });
    pushToast(`Deleted ${txnIds.length} transaction(s) & reversed balances`, 'info');
  };

  const importStatementRows: FinanceContextValue['importStatementRows'] = (companyId, accountId, rows) => {
    setState((prev) => {
      let accounts = prev.accounts;
      const imported: Transaction[] = rows.map((r, i) => {
        accounts = adjustAccountBalance(accounts, accountId, r.amount, r.type === 'Income' ? 'in' : 'out');
        return {
          id: uid('txn'),
          txnCode: nextTxnCode(prev.transactions, i),
          date: r.date,
          companyId,
          type: r.type,
          party: r.party,
          folderId: r.folderId,
          remarks: r.narration,
          accountId,
          amount: r.amount,
          utr: r.utr,
          incomplete: r.incomplete,
          updatedBy: 'Statement Import',
        };
      });
      return {
        ...prev,
        accounts,
        transactions: [...imported, ...prev.transactions],
        auditLogs: [
          makeAudit(prev.currentUser.name, 'Transactions', 'Statement Imported', `Imported ${imported.length} rows from bank statement.`),
          ...prev.auditLogs,
        ],
      };
    });
    pushToast(`Imported ${rows.length} bank statement transactions`);
  };

  const createInvoice = (inv: Omit<Invoice, 'id' | 'paidAmount' | 'status'>) => {
    setState((prev) => ({
      ...prev,
      invoices: [{ ...inv, id: uid('inv'), paidAmount: 0, status: 'Pending' }, ...prev.invoices],
      invoiceSettings: {
        ...prev.invoiceSettings,
        nextSequence: prev.invoiceSettings.nextSequence + 1,
      },
      auditLogs: [
        makeAudit(prev.currentUser.name, 'Invoice', 'Invoice Created', `Generated ${inv.invoiceNo} for ${inv.client}.`),
        ...prev.auditLogs,
      ],
    }));
    pushToast(`Invoice ${inv.invoiceNo} created`);
  };

  const recordInvoicePayment: FinanceContextValue['recordInvoicePayment'] = (input) => {
    setState((prev) => {
      const target = prev.invoices.find((i) => i.id === input.invoiceId);
      if (!target) return prev;
      const rate = target.currency === 'USD' ? input.exchangeRate || 85 : 1;
      const inrReceived = Math.round(input.receivedAmount * rate);
      const tds = input.tdsWithheld || 0;
      const settledDelta = target.currency === 'USD' ? input.receivedAmount : input.receivedAmount + tds;

      const invoices = prev.invoices.map((inv) => {
        if (inv.id !== input.invoiceId) return inv;
        const newPaid = Math.min(inv.totalAmount, inv.paidAmount + settledDelta);
        const status = newPaid >= inv.totalAmount ? 'Paid' : newPaid > 0 ? 'Partially Paid' : inv.status;
        return { ...inv, paidAmount: newPaid, status };
      });

      const accounts = adjustAccountBalance(prev.accounts, input.accountId, inrReceived, 'in');

      const txn: Transaction = {
        id: uid('txn'),
        txnCode: nextTxnCode(prev.transactions),
        date: input.date,
        companyId: target.companyId,
        type: 'Income',
        party: target.client,
        remarks: `Payment against ${target.invoiceNo}`,
        accountId: input.accountId,
        amount: inrReceived,
        currency: target.currency,
        foreignAmount: target.currency === 'USD' ? input.receivedAmount : undefined,
        exchangeRate: target.currency === 'USD' ? rate : undefined,
        tdsAmount: tds,
        gstAmount: target.gstEnabled ? Math.round((inrReceived * target.gstRate) / (100 + target.gstRate)) : 0,
        gstInclusive: target.gstEnabled,
        gstRate: target.gstRate,
        utr: input.utr,
        invoiceId: target.id,
        updatedBy: prev.currentUser.name,
      };

      return {
        ...prev,
        invoices,
        accounts,
        transactions: [txn, ...prev.transactions],
        auditLogs: [
          makeAudit(
            prev.currentUser.name,
            'Invoice',
            'Payment Recorded',
            `Recorded ${formatINR(inrReceived)} against ${target.invoiceNo} (${target.client}).`
          ),
          ...prev.auditLogs,
        ],
      };
    });
    pushToast('Invoice payment recorded & ledger updated');
  };

  const updateInvoiceSettings = (invoiceSettings: InvoiceSettings) => {
    setState((prev) => ({
      ...prev,
      invoiceSettings,
      auditLogs: [makeAudit(prev.currentUser.name, 'Invoice', 'Settings Updated', `Updated prefix to ${invoiceSettings.prefix}.`), ...prev.auditLogs],
    }));
    pushToast('Invoice settings saved');
  };

  const addBankAccount = (acc: Omit<BankAccount, 'id'>, replenishFromAccountId?: string) => {
    setState((prev) => {
      const newId = uid('acc');
      const shouldReplenish = Boolean(replenishFromAccountId && acc.type === 'Cash' && acc.balance > 0);
      const accounts = prev.accounts.map((a) =>
        shouldReplenish && a.id === replenishFromAccountId
          ? { ...a, balance: Math.max(0, a.balance - acc.balance) }
          : a
      );
      const sourceAcc = shouldReplenish ? prev.accounts.find((a) => a.id === replenishFromAccountId) : undefined;
      const newTxns = shouldReplenish
        ? [
            {
              id: uid('txn'),
              txnCode: nextTxnCode(prev.transactions),
              date: acc.asOfDate,
              companyId: acc.companyId,
              type: 'Transfer' as const,
              party: `Cash Replenishment — ${sourceAcc?.displayName || 'Bank'} → ${acc.displayName}`,
              remarks: `Opening cash balance replenished from ${sourceAcc?.displayName || 'Bank'}`,
              accountId: replenishFromAccountId!,
              toAccountId: newId,
              amount: acc.balance,
              transferMode: 'Cash Replenishment',
              utr: `CASH-${Date.now().toString().slice(-6)}`,
              updatedBy: prev.currentUser.name,
            },
            ...prev.transactions,
          ]
        : prev.transactions;

      return {
        ...prev,
        accounts: [{ ...acc, id: newId }, ...accounts],
        transactions: newTxns,
        auditLogs: [
          makeAudit(prev.currentUser.name, 'Banking', 'Account Added', `Added ${acc.type} account ${acc.displayName} (${formatINR(acc.balance)}).`),
          ...prev.auditLogs,
        ],
      };
    });
    pushToast(`${acc.displayName} added to Banking`);
  };

  const createFacility: FinanceContextValue['createFacility'] = (input) => {
    setState((prev) => {
      const code = `BL-${String(prev.facilities.length + 1).padStart(3, '0')}`;
      const id = uid('fac');
      const evId = uid('fe');
      const kind = input.nature === 'Inter-Company' ? 'Transfer' : 'Disbursement';
      const facility: BorrowLendFacility = {
        ...input,
        id,
        code,
        settledAmount: 0,
        status: 'Active',
        events: [
          {
            id: evId,
            date: input.disbursementDate,
            amount: input.principalAmount,
            interestComponent: 0,
            accountId: input.accountId,
            toAccountId: input.toAccountId,
            utr: input.utr,
            remarks: input.purpose || `${input.nature} facility initiated`,
            kind,
          },
        ],
      };

      let accounts = prev.accounts;
      if (input.nature === 'Borrowing') {
        accounts = adjustAccountBalance(accounts, input.accountId, input.principalAmount, 'in');
      } else if (input.nature === 'Lending') {
        accounts = adjustAccountBalance(accounts, input.accountId, input.principalAmount, 'out');
      } else if (input.nature === 'Inter-Company') {
        accounts = adjustAccountBalance(accounts, input.accountId, input.principalAmount, 'out');
        if (input.toAccountId) {
          accounts = adjustAccountBalance(accounts, input.toAccountId, input.principalAmount, 'in');
        }
      }

      const txnType: TransactionType =
        input.nature === 'Borrowing' ? 'Borrow' : input.nature === 'Lending' ? 'Lend' : 'Inter-Company';

      const txn: Transaction = {
        id: uid('txn'),
        txnCode: nextTxnCode(prev.transactions),
        date: input.disbursementDate,
        companyId: input.companyId,
        type: txnType,
        party: input.partyName,
        remarks: `${code} — ${input.purpose || input.nature}`,
        accountId: input.accountId,
        toAccountId: input.toAccountId,
        amount: input.principalAmount,
        utr: input.utr,
        facilityId: id,
        facilityEventId: evId,
        facilityAction: 'create',
        updatedBy: prev.currentUser.name,
      };

      return {
        ...prev,
        facilities: [facility, ...prev.facilities],
        accounts,
        transactions: [txn, ...prev.transactions],
        auditLogs: [
          makeAudit(prev.currentUser.name, 'Borrow & Lend', `${input.nature} Created`, `Created ${code} (${input.partyName}) for ${formatINR(input.principalAmount)}.`),
          ...prev.auditLogs,
        ],
      };
    });
    pushToast(`${input.nature} facility created`);
  };

  const recordFacilityEvent: FinanceContextValue['recordFacilityEvent'] = (input) => {
    setState((prev) => {
      const target = prev.facilities.find((f) => f.id === input.facilityId);
      if (!target) return prev;
      const totalCash = input.amount + input.interestComponent;
      const newSettled = Math.min(target.principalAmount, target.settledAmount + input.amount);
      const status: 'Settled' | 'Active' = newSettled >= target.principalAmount ? 'Settled' : 'Active';
      const kind: 'Repayment' | 'Receipt' | 'Settlement' =
        target.nature === 'Borrowing' ? 'Repayment' : target.nature === 'Lending' ? 'Receipt' : 'Settlement';

      const evId = uid('fe');
      const facilities = prev.facilities.map((f) =>
        f.id === input.facilityId
          ? {
              ...f,
              settledAmount: newSettled,
              status,
              events: [
                {
                  id: evId,
                  date: input.date,
                  amount: input.amount,
                  interestComponent: input.interestComponent,
                  accountId: input.accountId,
                  toAccountId: input.toAccountId,
                  utr: input.utr,
                  remarks: input.remarks || `${kind} recorded`,
                  kind,
                },
                ...f.events,
              ],
            }
          : f
      );

      let accounts = prev.accounts;
      if (target.nature === 'Borrowing') {
        accounts = adjustAccountBalance(accounts, input.accountId, totalCash, 'out');
      } else if (target.nature === 'Lending') {
        accounts = adjustAccountBalance(accounts, input.accountId, totalCash, 'in');
      } else if (target.nature === 'Inter-Company') {
        accounts = adjustAccountBalance(accounts, input.accountId, input.amount, 'out');
        if (input.toAccountId) accounts = adjustAccountBalance(accounts, input.toAccountId, input.amount, 'in');
      }

      const txnType: TransactionType =
        target.nature === 'Borrowing' ? 'Borrow' : target.nature === 'Lending' ? 'Lend' : 'Inter-Company';

      const txn: Transaction = {
        id: uid('txn'),
        txnCode: nextTxnCode(prev.transactions),
        date: input.date,
        companyId: target.companyId,
        type: txnType,
        party: target.partyName,
        remarks: `${target.code} ${kind} — ${input.remarks || 'Scheduled entry'}`,
        accountId: input.accountId,
        toAccountId: input.toAccountId,
        amount: totalCash,
        utr: input.utr,
        facilityId: target.id,
        facilityEventId: evId,
        facilityAction: 'event',
        updatedBy: prev.currentUser.name,
      };

      return {
        ...prev,
        facilities,
        accounts,
        transactions: [txn, ...prev.transactions],
        auditLogs: [
          makeAudit(prev.currentUser.name, 'Borrow & Lend', `${kind} Recorded`, `Recorded ${formatINR(totalCash)} on ${target.code} (${target.partyName}).`),
          ...prev.auditLogs,
        ],
      };
    });
    pushToast('Facility transaction recorded');
  };

  const createEmployeeLoan: FinanceContextValue['createEmployeeLoan'] = (input) => {
    setState((prev) => {
      const code = `LN-${String(prev.employeeLoans.length + 1).padStart(3, '0')}`;
      const id = uid('emp');
      const recovered = input.alreadyDisbursed ? input.alreadyRecoveredAmount || 0 : 0;
      const loan: EmployeeLoan = {
        id,
        code,
        companyId: input.companyId,
        employeeName: input.employeeName,
        department: input.department || 'Operations',
        principalAmount: input.principalAmount,
        recoveredAmount: recovered,
        interestRate: input.interestRate,
        tenureMonths: input.tenureMonths,
        installmentAmount: input.installmentAmount,
        recoveryMode: input.recoveryMode,
        disbursementAccountId: input.disbursementAccountId,
        disbursementDate: input.disbursementDate,
        expectedClosureDate: input.expectedClosureDate,
        purpose: input.purpose,
        status: recovered >= input.principalAmount ? 'Closed' : 'Active',
        events: [],
      };

      const accounts = input.alreadyDisbursed
        ? prev.accounts
        : prev.accounts.map((acc) =>
            acc.id === input.disbursementAccountId
              ? { ...acc, balance: Math.max(0, acc.balance - input.principalAmount) }
              : acc
          );

      const newTxns = input.alreadyDisbursed
        ? prev.transactions
        : [
            {
              id: uid('txn'),
              txnCode: nextTxnCode(prev.transactions),
              date: input.disbursementDate,
              companyId: input.companyId,
              type: 'Employee Loan' as const,
              party: input.employeeName,
              remarks: `${code} — Loan Disbursed (${input.purpose || 'Employee advance'})`,
              accountId: input.disbursementAccountId,
              amount: input.principalAmount,
              loanId: id,
              loanAction: 'disburse' as const,
              utr: `LOAN-${code}`,
              updatedBy: prev.currentUser.name,
            },
            ...prev.transactions,
          ];

      return {
        ...prev,
        employeeLoans: [loan, ...prev.employeeLoans],
        accounts,
        transactions: newTxns,
        auditLogs: [
          makeAudit(prev.currentUser.name, 'Employee Loans', 'Loan Created', `Created ${code} for ${input.employeeName} (${formatINR(input.principalAmount)}).`),
          ...prev.auditLogs,
        ],
      };
    });
    pushToast(`Employee loan created for ${input.employeeName}`);
  };

  const recordEmployeeLoanRecovery: FinanceContextValue['recordEmployeeLoanRecovery'] = (input) => {
    setState((prev) => {
      const target = prev.employeeLoans.find((l) => l.id === input.loanId);
      if (!target) return prev;
      const newRecovered = Math.min(target.principalAmount, target.recoveredAmount + input.amount);
      const status: 'Closed' | 'Active' = newRecovered >= target.principalAmount ? 'Closed' : 'Active';

      const evId = uid('ee');
      const employeeLoans = prev.employeeLoans.map((l) =>
        l.id === input.loanId
          ? {
              ...l,
              recoveredAmount: newRecovered,
              status,
              events: [
                {
                  id: evId,
                  date: input.date,
                  amount: input.amount,
                  channel: input.channel,
                  accountId: input.accountId,
                  utr: input.utr,
                  remarks: input.remarks || `${input.channel} recovery`,
                },
                ...l.events,
              ],
            }
          : l
      );

      const accounts = adjustAccountBalance(prev.accounts, input.accountId, input.amount, 'in');

      const txn: Transaction = {
        id: uid('txn'),
        txnCode: nextTxnCode(prev.transactions),
        date: input.date,
        companyId: target.companyId,
        type: 'Employee Loan',
        party: target.employeeName,
        remarks: `${target.employeeName} — ${target.code} EMI Recovery (${input.channel})`,
        accountId: input.accountId,
        amount: input.amount,
        loanId: target.id,
        loanEventId: evId,
        loanAction: 'recovery',
        utr: input.utr,
        updatedBy: prev.currentUser.name,
      };

      return {
        ...prev,
        employeeLoans,
        accounts,
        transactions: [txn, ...prev.transactions],
        auditLogs: [
          makeAudit(prev.currentUser.name, 'Employee Loans', 'Recovery Recorded', `Recovered ${formatINR(input.amount)} from ${target.employeeName} (${target.code}).`),
          ...prev.auditLogs,
        ],
      };
    });
    pushToast(`EMI recovery of ${formatINR(input.amount)} recorded`);
  };

  const recordWithdrawal: FinanceContextValue['recordWithdrawal'] = (input) => {
    let wasPaused = false;
    setState((prev) => {
      const partner = prev.partners.find((p) => p.id === input.partnerId);
      if (!partner) return prev;
      const targetMonth = input.date.slice(0, 7) || currentMonthISO();
      const limit = prev.withdrawalPolicy.globalMonthlyLimit || partner.monthlyLimit;
      const currentTotal = prev.withdrawals
        .filter((w) => w.partnerId === input.partnerId && w.status === 'Completed' && w.date.startsWith(targetMonth))
        .reduce((s, w) => s + w.amount, 0);
      const exceeds = currentTotal + input.amount > limit;
      const paused = exceeds && prev.withdrawalPolicy.overLimitAlertGate && prev.withdrawalPolicy.pausePayoutOnOverLimit;
      wasPaused = paused;

      const wdId = uid('wd');
      const withdrawal = {
        id: wdId,
        partnerId: input.partnerId,
        companyId: input.companyId,
        date: input.date,
        amount: input.amount,
        withdrawalType: input.withdrawalType,
        accountId: input.accountId,
        utr: input.utr,
        remarks: input.remarks || `${input.withdrawalType} — ${partner.name}`,
        status: (paused ? 'Pending Approval' : 'Completed') as 'Completed' | 'Pending Approval',
      };

      const accounts = paused
        ? prev.accounts
        : adjustAccountBalance(prev.accounts, input.accountId, input.amount, 'out');

      const transactions = paused
        ? prev.transactions
        : [
            {
              id: uid('txn'),
              txnCode: nextTxnCode(prev.transactions),
              date: input.date,
              companyId: input.companyId,
              type: 'Partner Withdraw' as const,
              party: partner.name,
              remarks: withdrawal.remarks,
              accountId: input.accountId,
              amount: input.amount,
              partnerId: partner.id,
              withdrawalId: wdId,
              utr: input.utr,
              updatedBy: prev.currentUser.name,
            },
            ...prev.transactions,
          ];

      const reached80 = !exceeds && prev.withdrawalPolicy.nearLimitAlert80 && currentTotal + input.amount >= limit * 0.8;
      const notifications =
        exceeds || reached80
          ? [
              {
                id: uid('notif'),
                category: 'Compliance' as const,
                title: exceeds
                  ? `${partner.name} exceeded monthly withdrawal cap (${formatINR(limit)}) — ${paused ? 'awaiting Founder approval' : 'alert logged'}.`
                  : `${partner.name} reached ${Math.round(((currentTotal + input.amount) / limit) * 100)}% of monthly withdrawal limit.`,
                timeAgo: 'Just now',
                read: false,
                targetPage: 'withdrawals' as const,
              },
              ...prev.notifications,
            ]
          : prev.notifications;

      return {
        ...prev,
        withdrawals: [withdrawal, ...prev.withdrawals],
        accounts,
        transactions,
        notifications,
        auditLogs: [
          makeAudit(
            prev.currentUser.name,
            'Withdrawals',
            paused ? 'Withdrawal Held for Approval' : 'Partner Withdrawal Completed',
            `${partner.name}: ${formatINR(input.amount)} (${input.withdrawalType}).`
          ),
          ...prev.auditLogs,
        ],
      };
    });

    if (wasPaused) {
      pushToast('Over-limit withdrawal placed in Pending Approval queue', 'warning');
    } else {
      pushToast(`Partner withdrawal of ${formatINR(input.amount)} recorded`);
    }
  };

  const approveWithdrawal = (withdrawalId: string) => {
    setState((prev) => {
      const target = prev.withdrawals.find((w) => w.id === withdrawalId);
      if (!target || target.status === 'Completed') return prev;
      const partner = prev.partners.find((p) => p.id === target.partnerId);
      const withdrawals = prev.withdrawals.map((w) =>
        w.id === withdrawalId ? { ...w, status: 'Completed' as const } : w
      );
      const accounts = prev.accounts.map((acc) =>
        acc.id === target.accountId ? { ...acc, balance: Math.max(0, acc.balance - target.amount) } : acc
      );
      const txn: Transaction = {
        id: uid('txn'),
        txnCode: nextTxnCode(prev.transactions),
        date: target.date,
        companyId: target.companyId,
        type: 'Partner Withdraw',
        party: partner?.name || 'Partner',
        remarks: `${target.remarks} (Founder Approved)`,
        accountId: target.accountId,
        amount: target.amount,
        partnerId: target.partnerId,
        withdrawalId: target.id,
        utr: target.utr,
        updatedBy: prev.currentUser.name,
      };
      return {
        ...prev,
        withdrawals,
        accounts,
        transactions: [txn, ...prev.transactions],
        auditLogs: [
          makeAudit(prev.currentUser.name, 'Withdrawals', 'Over-Limit Approved', `Approved ${formatINR(target.amount)} withdrawal for ${partner?.name}.`),
          ...prev.auditLogs,
        ],
      };
    });
    pushToast('Pending withdrawal approved & disbursed');
  };

  const rejectWithdrawal = (withdrawalId: string) => {
    setState((prev) => {
      const target = prev.withdrawals.find((w) => w.id === withdrawalId);
      if (!target || target.status !== 'Pending Approval') return prev;
      const partner = prev.partners.find((p) => p.id === target.partnerId);
      return {
        ...prev,
        withdrawals: prev.withdrawals.map((w) =>
          w.id === withdrawalId ? { ...w, status: 'Rejected' as const } : w
        ),
        auditLogs: [
          makeAudit(prev.currentUser.name, 'Withdrawals', 'Over-Limit Rejected', `Rejected ${formatINR(target.amount)} withdrawal request for ${partner?.name}.`),
          ...prev.auditLogs,
        ],
      };
    });
    pushToast('Pending withdrawal request rejected', 'info');
  };

  const addFolder = (folder: Omit<FolderItem, 'id'>) => {
    setState((prev) => ({
      ...prev,
      folders: [{ ...folder, id: uid('fol') }, ...prev.folders],
      auditLogs: [makeAudit(prev.currentUser.name, 'Folders', 'Folder Added', `Created folder/party "${folder.name}".`), ...prev.auditLogs],
    }));
    pushToast(`Folder "${folder.name}" created`);
  };

  const updateFolder = (folderId: string, patch: Partial<Omit<FolderItem, 'id'>>) => {
    setState((prev) => ({
      ...prev,
      folders: prev.folders.map((f) => (f.id === folderId ? { ...f, ...patch } : f)),
      auditLogs: [makeAudit(prev.currentUser.name, 'Folders', 'Folder Updated', `Updated folder details.`), ...prev.auditLogs],
    }));
    pushToast('Folder updated');
  };

  const deleteFolder = (folderId: string) => {
    setState((prev) => {
      const target = prev.folders.find((f) => f.id === folderId);
      return {
        ...prev,
        folders: prev.folders.filter((f) => f.id !== folderId),
        transactions: prev.transactions.map((t) => (t.folderId === folderId ? { ...t, folderId: undefined } : t)),
        auditLogs: [
          makeAudit(prev.currentUser.name, 'Folders', 'Folder Deleted', `Deleted folder "${target?.name || folderId}".`),
          ...prev.auditLogs,
        ],
      };
    });
    pushToast('Folder removed', 'info');
  };

  const addTag = (tag: Omit<TagItem, 'id'>) => {
    setState((prev) => ({
      ...prev,
      tags: [...prev.tags, { ...tag, id: uid('tag') }],
      auditLogs: [makeAudit(prev.currentUser.name, 'Folders', 'Tag Added', `Created tag "${tag.name}".`), ...prev.auditLogs],
    }));
    pushToast(`Tag "${tag.name}" created`);
  };

  const toggleTagStatus = (tagId: string) => {
    setState((prev) => ({
      ...prev,
      tags: prev.tags.map((t) => (t.id === tagId ? { ...t, active: !t.active } : t)),
    }));
  };

  const updateOrganization = (patch: Partial<OrganizationSettings>) => {
    setState((prev) => ({
      ...prev,
      organization: { ...prev.organization, ...patch },
      auditLogs: [makeAudit(prev.currentUser.name, 'Settings', 'Organization Updated', 'Updated organization configuration.'), ...prev.auditLogs],
    }));
    pushToast('Organization profile updated');
  };

  const addCompany = (company: Omit<Company, 'id'>) => {
    setState((prev) => ({
      ...prev,
      companies: [...prev.companies, { ...company, id: uid('comp') }],
      auditLogs: [makeAudit(prev.currentUser.name, 'Settings', 'Company Added', `Added entity ${company.legalName} (${company.gstin}).`), ...prev.auditLogs],
    }));
    pushToast(`Company "${company.name}" added`);
  };

  const updateWithdrawalPolicy = (withdrawalPolicy: WithdrawalPolicy) => {
    setState((prev) => ({
      ...prev,
      withdrawalPolicy,
      partners: prev.partners.map((p) => ({
        ...p,
        monthlyLimit: withdrawalPolicy.globalMonthlyLimit,
        annualLimit: withdrawalPolicy.globalMonthlyLimit,
      })),
      auditLogs: [
        makeAudit(prev.currentUser.name, 'Settings', 'Withdrawal Policy Updated', `Monthly cap set to ${formatINR(withdrawalPolicy.globalMonthlyLimit)}.`),
        ...prev.auditLogs,
      ],
    }));
    pushToast('Withdrawal policy & thresholds saved');
  };

  const inviteUser = (user: Omit<UserItem, 'id' | 'status' | 'twoFactorEnabled'>) => {
    setState((prev) => ({
      ...prev,
      users: [...prev.users, { ...user, id: uid('usr'), status: 'Invited', twoFactorEnabled: false }],
      auditLogs: [makeAudit(prev.currentUser.name, 'Settings', 'User Invited', `Invited ${user.name} (${user.email}) as ${user.role}.`), ...prev.auditLogs],
    }));
    pushToast(`Invitation sent to ${user.email}`);
  };

  const removeUser = (userId: string) => {
    setState((prev) => {
      const target = prev.users.find((u) => u.id === userId);
      return {
        ...prev,
        users: prev.users.filter((u) => u.id !== userId),
        auditLogs: [makeAudit(prev.currentUser.name, 'Settings', 'Access Removed', `Revoked workspace access for ${target?.email || userId}.`), ...prev.auditLogs],
      };
    });
    pushToast('User access removed', 'info');
  };

  const toggleRolePermission = (roleId: string, key: keyof RolePermissionMatrix['permissions']) => {
    setState((prev) => ({
      ...prev,
      roles: prev.roles.map((r) =>
        r.id === roleId ? { ...r, permissions: { ...r.permissions, [key]: !r.permissions[key] } } : r
      ),
    }));
  };

  const addRole = (name: string, description: string, copyFromRoleId?: string) => {
    setState((prev) => {
      const base = prev.roles.find((r) => r.id === copyFromRoleId);
      const permissions = base
        ? { ...base.permissions }
        : {
            dashboard: true,
            transactions: true,
            invoices: false,
            banking: false,
            borrowLend: false,
            employeeLoans: false,
            withdrawals: false,
            taxes: false,
            settings: false,
          };
      return {
        ...prev,
        roles: [...prev.roles, { id: uid('role'), name, description, permissions }],
        auditLogs: [makeAudit(prev.currentUser.name, 'Settings', 'Role Created', `Created custom role "${name}".`), ...prev.auditLogs],
      };
    });
    pushToast(`Role "${name}" added`);
  };

  const toggleNotificationPref = (id: string, channel: 'web' | 'email') => {
    setState((prev) => ({
      ...prev,
      notificationPreferences: prev.notificationPreferences.map((p) =>
        p.id === id ? { ...p, [channel]: !p[channel] } : p
      ),
    }));
  };

  const markNotificationRead = (id: string) => {
    setState((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) => (n.id === id ? { ...n, read: true } : n)),
    }));
  };

  const markAllNotificationsRead = () => {
    setState((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) => ({ ...n, read: true })),
    }));
  };

  return (
    <FinanceContext.Provider
      value={{
        state,
        lastSyncedAt,
        activePage,
        setActivePage,
        selectedTxnId,
        setSelectedTxnId,
        toasts,
        pushToast,
        dismissToast,
        setAuthScreen,
        setSelectedCompanyId,
        signInUser,
        signUpUser,
        completeOnboardingOrg,
        completeOnboardingFy,
        finishOnboarding,
        startFreshWorkspace,
        resetDemoData,
        updateCurrentUser,
        addExpenses,
        addIncome,
        addTransfer,
        completeTransaction,
        updateTransaction,
        deleteTransaction,
        bulkDeleteTransactions,
        importStatementRows,
        createInvoice,
        recordInvoicePayment,
        updateInvoiceSettings,
        addBankAccount,
        createFacility,
        recordFacilityEvent,
        createEmployeeLoan,
        recordEmployeeLoanRecovery,
        recordWithdrawal,
        approveWithdrawal,
        rejectWithdrawal,
        addFolder,
        updateFolder,
        deleteFolder,
        addTag,
        toggleTagStatus,
        updateOrganization,
        addCompany,
        updateWithdrawalPolicy,
        inviteUser,
        removeUser,
        toggleRolePermission,
        addRole,
        toggleNotificationPref,
        markNotificationRead,
        markAllNotificationsRead,
      }}
    >
      {children}
    </FinanceContext.Provider>
  );
};

export function useFinance(): FinanceContextValue {
  const ctx = useContext(FinanceContext);
  if (!ctx) throw new Error('useFinance must be used within FinanceProvider');
  return ctx;
}
