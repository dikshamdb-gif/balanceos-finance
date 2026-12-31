import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { isOffered } from '../lib/features';
import { editFacility, editLoan, movedEnd, openerOf, type FacilityPatch, type LoanPatch } from '../lib/loanEdits';
import { DEFAULT_PREFS, DEFAULT_ROLES, INITIAL_STATE } from '../data/seedData';
import { addMonths, derive, grossOf, gstInside, nextCode, round2, settledByTxn } from '../lib/ledger';
import { canWrite, isHosted, useDb as openDb } from '../lib/platform';
import { useTrail, type Here, type View } from './trail';
import { checkPassword, hasPassword, setPassword } from '../lib/password';
import { interestAfter, loanLeft, loanPaid, loanTotal } from '../lib/loanMath';
import { withSub, withoutSub } from '../lib/subfolders';
import { invoiceFields } from '../lib/receipts';
import { claimLeft, entriesOf, hidePay, isStaff, lendRefusal, withSalary } from '../lib/staff';
import { type Proof, extraEntry, payBackEntries, salaryEntries, staffEditProblem, staffRemoval, type ExtraInput, type PayBackInput, type SalaryInput } from '../lib/staffPay';
import { barredRole, drawRefusal, dropPartners, hasWaiting, member, roleOf, withLogin, withPartner, withRolePartners } from '../lib/partners';
import { detach, isReady, KINDS, mirrorOf, type BankChoice } from '../lib/categorize';
import { importKey, type StatementRow } from '../lib/statement';
import { COLLECTIONS, CloudStore, SETTINGS, diff, toWorkspace, type Doc, type SyncState } from '../lib/store';
import type {
  AppState,
  AuthScreen,
  BankAccount,
  BorrowLendFacility,
  Company,
  EmployeeLoan,
  FolderItem,
  Invoice,
  InvoicePaymentLink,
  InvoiceSettings,
  NotificationItem,
  OrganizationSettings,
  PageId,
  PartnerProfile,
  RolePermissionMatrix,
  StaffPay,
  TagItem,
  Transaction,
  UserItem,
  LoanPolicy,
  WithdrawalPolicy,
} from '../types/finance';
import { findFolder, folderInUse, linkFolders, same, tagFor, type PartyKind } from '../lib/parties';
import { formatINR, formatMoney, setNumberGrouping, todayISO, uid } from '../utils/format';

const LOCAL_KEY = 'balanceos_workspace_v4';
const DEVICE_KEY = 'balanceos_device_v4';
const AUDIT_CAP = 300;
const NOTIFICATION_CAP = 60;

export type PermissionKey = keyof RolePermissionMatrix['permissions'];
export const PAGE_PERMISSION: Record<PageId, PermissionKey> = {
  dashboard: 'dashboard',
  transactions: 'transactions',
  invoices: 'invoices',
  'borrow-lend': 'borrowLend',
  banking: 'banking',
  folders: 'transactions',
  'employee-loans': 'employeeLoans',
  withdrawals: 'withdrawals',
  taxes: 'taxes',
  settings: 'settings',
  profile: 'dashboard',
};
const AREA_LABEL: Record<PermissionKey, string> = {
  dashboard: 'the dashboard',
  transactions: 'transactions',
  invoices: 'invoices',
  banking: 'bank accounts',
  borrowLend: 'borrow & lend',
  employeeLoans: 'employee pay and loans',
  withdrawals: 'withdrawals',
  taxes: 'taxes',
  settings: 'settings',
};
export const ADMIN_ROLE_ID = 'role-admin';

export interface ToastMessage {
  id: string;
  text: string;
  tone: 'success' | 'info' | 'warning' | 'error';
}

export interface ExpenseBatchRow {
  date: string;
  party: string;
  amount: number; // bill value, GST included
  gstInclusive: boolean;
  gstRate: number;
  tdsAmount?: number;
  utr?: string;
  remarks: string;
  attachmentName?: string;
  attachmentId?: string;
}

interface IncomeInput {
  companyId: string;
  accountId: string;
  date: string;
  client: string;
  invoiceId?: string;
  currency: 'INR' | 'USD';
  receivedAmount: number;
  exchangeRate?: number;
  tdsWithheld?: number;
  gstRate?: number;
  utr: string;
  remarks: string;
  attachmentName?: string;
  attachmentId?: string;
}

export interface TransactionPatch {
  date: string;
  party: string;
  remarks: string;
  accountId: string;
  toAccountId?: string;
  amount: number;
  gstInclusive: boolean;
  gstRate: number;
  tdsAmount: number;
  utr: string;
  attachmentName?: string;
  attachmentId?: string;
  /** Income only: the invoice it pays, or '' for none. Left out, the link stays. */
  invoiceId?: string;
  /** Expense in an employee's folder only: what the pay was for, or '' for none. Left out, it stays. */
  staffPay?: StaffPay | '';
  staffMonth?: string;
  /** Expense in an employee's folder only: a subfolder added by name, or '' for none. Left out, it stays. */
  subId?: string;
}

export type InvoiceDraft = Omit<Invoice, 'id' | 'paidAmount' | 'status' | 'seq'>;
type AccountDraft = Omit<BankAccount, 'id' | 'balance' | 'seq'>;
type FacilityDraft = Omit<BorrowLendFacility, 'id' | 'code' | 'settledAmount' | 'status' | 'events' | 'seq'>;

export interface NewWorkspace {
  user: { name: string; email: string; phone: string };
  orgName: string;
  company: Omit<Company, 'id'>;
  financialYearCycle: string;
  booksFrom: string;
  numbering: 'indian' | 'international';
}

/** connecting: waiting for the shared database. empty: connected, nothing stored yet. */
export type Phase = 'connecting' | 'empty' | 'ready';
export type Sync = SyncState | 'local' | 'readonly' | 'offline';

type Result = AppState | string;

interface FinanceContextValue {
  state: AppState;
  phase: Phase;
  sync: Sync;
  slowConnect: boolean;
  storageBlocked: boolean;
  useThisDeviceOnly: () => void;
  retrySync: () => void;
  can: (key: PermissionKey) => boolean;
  isAdmin: boolean;
  notifications: NotificationItem[];
  lastSyncedAt: number;
  here: Here;
  goTo: (page: PageId, view?: View) => void;
  goBack: () => void;
  showList: () => void;
  toasts: ToastMessage[];
  pushToast: (text: string, tone?: ToastMessage['tone']) => void;
  dismissToast: (id: string) => void;

  setAuthScreen: (screen: AuthScreen) => void;
  setSelectedCompanyId: (companyId: string) => void;
  /** 'new' means this person has never chosen a password. */
  signInUser: (email: string, password: string) => Promise<'ok' | 'new' | 'refused'>;
  savePassword: (email: string, password: string, current?: string) => Promise<boolean>;
  createWorkspace: (input: NewWorkspace) => boolean;
  loadSampleData: () => boolean;
  updateCurrentUser: (patch: Partial<Pick<AppState['currentUser'], 'name' | 'email' | 'phone' | 'defaultCompanyId'>>) => boolean;

  /** With `by`, an employee paid from their own money: no account moves and the company owes them. */
  addExpenses: (companyId: string, accountId: string, rows: ExpenseBatchRow[], by?: { employee: string; approvedBy: string }) => boolean;
  paySalaries: (input: SalaryInput) => boolean;
  addStaffPay: (input: ExtraInput) => boolean;
  payBack: (input: PayBackInput) => boolean;
  /** Adds a subfolder to an employee, or renames the one with this id. */
  saveSub: (folderId: string, name: string, id?: string) => boolean;
  removeSub: (folderId: string, id: string) => boolean;
  setSalary: (folderId: string, step: { from: string; amount: number; note: string }) => boolean;
  removeSalaryStep: (folderId: string, from: string) => boolean;
  addIncome: (input: IncomeInput) => boolean;
  addTransfer: (input: { companyId: string; fromAccountId: string; toAccountId: string; date: string; amount: number; transferMode: string; utr: string; remarks: string; attachmentName?: string; attachmentId?: string }) => boolean;
  /** Books an incomplete bank line where it belongs: income, expense, transfer, loan, withdrawal or inter-company. */
  categorizeTransaction: (txnId: string, choice: BankChoice) => boolean;
  /** Takes the category of a bank line back; it waits under Incomplete again. */
  uncategorizeTransaction: (txnId: string) => boolean;
  updateTransaction: (txnId: string, patch: TransactionPatch) => boolean;
  /** Saves an entry as another type (or against another loan or partner): the old record goes, the right one is made. */
  reclassifyTransaction: (txnId: string, patch: TransactionPatch, choice: BankChoice) => boolean;
  deleteTransactions: (txnIds: string[]) => boolean;
  importStatementRows: (companyId: string, accountId: string, rows: Array<StatementRow & { choice: BankChoice }>) => boolean;

  createInvoice: (inv: InvoiceDraft) => boolean;
  updateInvoice: (id: string, inv: InvoiceDraft) => boolean;
  deleteInvoice: (id: string) => boolean;
  addPaymentLink: (invoiceId: string, link: Omit<InvoicePaymentLink, 'id'>) => boolean;
  removePaymentLink: (invoiceId: string, linkId: string) => boolean;
  recordInvoicePayment: (input: { invoiceId: string; receivedAmount: number; exchangeRate?: number; tdsWithheld?: number; accountId: string; date: string; utr: string }) => boolean;
  updateInvoiceSettings: (settings: InvoiceSettings) => boolean;

  addBankAccount: (acc: AccountDraft, replenishFrom?: { accountId: string; amount: number }) => boolean;
  updateBankAccount: (id: string, patch: Partial<AccountDraft>) => boolean;
  deleteBankAccount: (id: string) => boolean;

  createFacility: (input: FacilityDraft & Proof) => boolean;
  recordFacilityEvent: (input: { facilityId: string; amount: number; accountId: string; toAccountId?: string; date: string; utr: string; remarks: string } & Proof) => boolean;
  updateFacility: (id: string, patch: FacilityPatch) => boolean;
  deleteFacility: (id: string) => boolean;

  createEmployeeLoan: (input: Omit<EmployeeLoan, 'id' | 'code' | 'recoveredAmount' | 'status' | 'events' | 'seq' | 'openingRecovered'> & { alreadyRecoveredAmount?: number; alreadyDisbursed: boolean; utr?: string } & Proof) => boolean;
  recordEmployeeLoanRecovery: (input: { loanId: string; accountId: string; amount: number; channel: string; date: string; utr: string; remarks: string } & Proof) => boolean;
  updateEmployeeLoan: (id: string, patch: LoanPatch) => boolean;
  deleteEmployeeLoan: (id: string) => boolean;

  recordWithdrawal: (input: { partnerId: string; companyId: string; accountId: string; amount: number; withdrawalType: string; date: string; utr: string; remarks: string }) => boolean;
  approveWithdrawal: (id: string) => boolean;
  rejectWithdrawal: (id: string) => boolean;
  savePartner: (partner: Omit<PartnerProfile, 'id' | 'seq'>, id?: string) => boolean;
  deletePartner: (id: string) => boolean;

  /** `area` is the permission of the form it is added from; Folders itself needs 'transactions'. */
  addFolder: (folder: Omit<FolderItem, 'id'>, area?: PermissionKey) => boolean;
  updateFolder: (id: string, patch: Partial<Omit<FolderItem, 'id'>>) => boolean;
  deleteFolder: (id: string) => boolean;
  addTag: (tag: Omit<TagItem, 'id'>) => boolean;
  updateTag: (id: string, patch: Partial<Omit<TagItem, 'id'>>) => boolean;
  toggleTagStatus: (id: string) => boolean;
  deleteTag: (id: string) => boolean;

  updateOrganization: (patch: Partial<OrganizationSettings>) => boolean;
  addCompany: (company: Omit<Company, 'id'>) => boolean;
  updateCompany: (id: string, patch: Partial<Omit<Company, 'id'>>) => boolean;
  deleteCompany: (id: string) => boolean;
  /** `roles` says, by role id, which roles may withdraw from now on; roles left out stay as they are. */
  updateLoanPolicy: (policy: LoanPolicy) => boolean;
  updateWithdrawalPolicy: (policy: WithdrawalPolicy, roles?: Record<string, boolean>) => boolean;
  inviteUser: (user: Omit<UserItem, 'id' | 'status' | 'twoFactorEnabled'>) => boolean;
  updateUser: (id: string, patch: Partial<Pick<UserItem, 'role' | 'companyScope' | 'name' | 'phone' | 'status'>>) => boolean;
  removeUser: (id: string) => boolean;
  toggleRolePermission: (roleId: string, key: PermissionKey) => boolean;
  addRole: (name: string, description: string, copyFromRoleId?: string) => boolean;
  deleteRole: (id: string) => boolean;
  toggleNotificationPref: (id: string, channel: 'web' | 'email') => boolean;
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;
}

const FinanceContext = createContext<FinanceContextValue | null>(null);

/* ---------- Building blocks ---------- */

interface Device {
  email: string;
  companyId: string;
  authScreen: AuthScreen;
}

const EMPTY_ORG: OrganizationSettings = {
  orgName: '',
  primaryCurrency: 'INR',
  financialYearCycle: 'April 1 – March 31',
  booksBeginningFrom: todayISO(),
  numberingFormat: 'indian',
  setupOrgDone: false,
  setupFyDone: false,
  setupTaxDone: false,
  showPrereqBanner: true,
  usdInrRate: 86,
};

const seqNow = () => Date.now();

function fromStored(data: Record<string, unknown[]> | Record<string, unknown>, device: Device): AppState {
  const d = data as Record<string, Doc[]>;
  const settings = Object.fromEntries((d.settings || []).map(({ id, ...body }) => [id as string, body]));
  const base = {} as Record<string, unknown>;
  for (const name of COLLECTIONS) base[name] = d[name] || [];
  const s = {
    ...base,
    organization: { ...EMPTY_ORG, ...settings.organization },
    invoiceSettings: { prefix: 'INV-', nextSequence: 1, defaultPaymentTermsDays: 15, ...settings.invoiceSettings },
    withdrawalPolicy: { ...INITIAL_STATE.withdrawalPolicy, ...settings.withdrawalPolicy },
    loanPolicy: { ...INITIAL_STATE.loanPolicy, ...settings.loanPolicy },
  } as unknown as AppState;
  return withDevice(linkFolders(derive(s)), device);
}

function withDevice(s: AppState, device: Device): AppState {
  const user = s.users.find((u) => u.email.toLowerCase() === device.email.toLowerCase()) || s.users[0];
  setNumberGrouping(s.organization.numberingFormat);
  return {
    ...s,
    authScreen: device.authScreen,
    selectedCompanyId: s.companies.some((c) => c.id === device.companyId) ? device.companyId : 'all',
    currentUser: {
      id: user?.id || '',
      name: user?.name || '',
      email: user?.email || '',
      phone: user?.phone || '',
      role: user?.role || '',
      defaultCompanyId: user?.defaultCompanyId || 'all',
      twoFactorEnabled: Boolean(user?.twoFactorEnabled),
    },
  };
}

function storageWorks(): boolean {
  try {
    localStorage.setItem('balanceos_check', '1');
    localStorage.removeItem('balanceos_check');
    return true;
  } catch {
    return false;
  }
}

const isStored = (s: AppState) => s.companies.length > 0 && s.users.length > 0;

function readDevice(): Device {
  try {
    const raw = localStorage.getItem(DEVICE_KEY);
    if (raw) {
      const d = JSON.parse(raw) as Device;
      // Half-finished sign-up screens hold nothing worth resuming.
      return { ...d, authScreen: d.authScreen === 'app' ? 'app' : 'login' };
    }
  } catch {
    // no storage in this view
  }
  return { email: INITIAL_STATE.currentUser.email, companyId: 'all', authScreen: 'app' };
}

function readLocal(): Record<string, unknown[]> | null {
  try {
    const raw = localStorage.getItem(LOCAL_KEY);
    if (!raw) return null;
    return unpack(JSON.parse(raw) as Record<string, unknown>);
  } catch {
    return null;
  }
}
const unpack = (w: Record<string, unknown>): Record<string, unknown[]> => ({
  ...(w as Record<string, unknown[]>),
  settings: SETTINGS.map((k) => ({ ...(w[k] as object), id: k })),
});

/* ---------- Rules shared by several actions ---------- */

const cleanAmount = (n: number) => (Number.isFinite(n) ? round2(n) : 0);
const isDate = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d);

const codeFor = (s: AppState, date: string, offset = 0) => {
  const prefix = `TXN-${date.slice(0, 4)}-`;
  const next = nextCode(s.transactions.map((t) => t.txnCode), prefix, 4);
  return offset ? `${prefix}${String(Number(next.slice(prefix.length)) + offset).padStart(4, '0')}` : next;
};

/** A vendor or client IS a folder. Finds the party's folder in this company, or opens one with the same name. */
function withFolder(s: AppState, party: string, companyId: string, kind: PartyKind = 'party'): [AppState, string | undefined] {
  const p = party.trim();
  if (!p) return [s, undefined];
  const known = findFolder(s.folders, p, companyId)?.id;
  if (known) return [s, known];
  const used = s.transactions.find((t) => t.folderId && same(t.party, p) && s.folders.some((f) => f.id === t.folderId && f.companyId === companyId))?.folderId;
  if (used) return [s, used];
  const folder: FolderItem = { id: uid('fol'), name: p, tagId: tagFor(s.tags, kind), description: '', companyId, seq: seqNow() + s.folders.length };
  return [{ ...s, folders: [...s.folders, folder] }, folder.id];
}

type NewTxn = Omit<Transaction, 'id' | 'txnCode' | 'updatedBy' | 'seq'>;
function addTxns(s: AppState, items: NewTxn[]): AppState {
  const base = seqNow();
  const rows = items.map((t, i): Transaction => ({
    ...t,
    id: uid('txn'),
    txnCode: codeFor(s, t.date, items.slice(0, i).filter((x) => x.date.slice(0, 4) === t.date.slice(0, 4)).length),
    updatedBy: s.currentUser.name,
    seq: base + i,
  }));
  return { ...s, transactions: [...rows, ...s.transactions] };
}

const audit = (s: AppState, module: string, action: string, details: string): AppState => ({
  ...s,
  auditLogs: [{ id: uid('aud'), at: new Date().toISOString(), actor: s.currentUser.name, module, action, details }, ...s.auditLogs].slice(0, AUDIT_CAP),
});

const notify = (s: AppState, n: Omit<NotificationItem, 'id' | 'at' | 'read'>, pref?: string): AppState => {
  if (pref && s.notificationPreferences.find((p) => p.id === pref)?.web === false) return s;
  return {
    ...s,
    notifications: [{ ...n, id: uid('notif'), at: new Date().toISOString(), read: false }, ...s.notifications].slice(0, NOTIFICATION_CAP),
  };
};

const accountName = (s: AppState, id?: string) => s.accounts.find((a) => a.id === id)?.displayName || 'account';

/** What an invoice still needs, in its own currency. */
export const invoiceDue = (inv: Invoice) => Math.max(0, round2(inv.totalAmount - inv.paidAmount));

/** Refuses a receipt that would settle more than the invoice is worth. */
function overpays(s: AppState, invoiceId: string, t: Pick<Transaction, 'amount' | 'tdsAmount' | 'foreignAmount' | 'exchangeRate'>, ignoreTxnId?: string): string | null {
  const inv = s.invoices.find((i) => i.id === invoiceId);
  if (!inv) return 'That invoice no longer exists';
  const already = s.transactions.filter((x) => x.type === 'Income' && x.invoiceId === invoiceId && x.id !== ignoreTxnId).reduce((n, x) => n + settledByTxn(inv, x), 0);
  const due = round2(inv.totalAmount - already);
  const settles = settledByTxn(inv, t as Transaction);
  if (settles > due + 0.5) return `${inv.invoiceNo} has only ${formatMoney(Math.max(0, due), inv.currency)} left to receive${t.tdsAmount ? `, but ${formatINR(t.amount)} + ${formatINR(t.tdsAmount)} TDS comes to more. Lower the received amount` : '. Record the extra as a separate receipt'}.`;
  return null;
}

/** Undo the records that exist only because of these transactions. Returns a reason when that is not possible. */
function removeTxns(s: AppState, picked: Set<string>): Result {
  const ids = staffRemoval(s.transactions, picked);
  if (typeof ids === 'string') return ids;
  const gone = s.transactions.filter((t) => ids.has(t.id));
  const left = s.transactions.filter((t) => !ids.has(t.id));
  let next: AppState = { ...s, transactions: left };
  for (const t of gone) {
    if (t.facilityAction === 'create') {
      const f = s.facilities.find((x) => x.id === t.facilityId);
      if (f && left.some((x) => x.facilityId === f.id)) return `${t.txnCode} opened ${f.code}, which has other entries. Delete ${f.code} from Borrow & Lend instead.`;
      next = { ...next, facilities: next.facilities.filter((x) => x.id !== t.facilityId) };
    }
    if (t.loanAction === 'disburse') {
      const l = s.employeeLoans.find((x) => x.id === t.loanId);
      if (l && left.some((x) => x.loanId === l.id)) return `${t.txnCode} opened ${l.code}, which has recoveries. Delete ${l.code} from Employee Loans instead.`;
      next = { ...next, employeeLoans: next.employeeLoans.filter((x) => x.id !== t.loanId) };
    }
    if (t.type === 'Partner Withdraw') next = { ...next, withdrawals: next.withdrawals.filter((w) => w.id !== t.withdrawalId) };
  }
  return next;
}

type BankLine = Pick<Transaction, 'date' | 'companyId' | 'accountId' | 'amount' | 'remarks'> & { id?: string; utr: string };
/** Opens or settles whatever the choice points at. Gives the new books and the fields that turn the bank line into that entry. */
function applyCategory(s: AppState, l: BankLine, c: BankChoice): string | { base: AppState; patch: Pick<Transaction, 'type' | 'party'> & Partial<Transaction> } {
  const k = KINDS[c.kind];
  const extra = Number(c.extra) || 0;
  if (!isReady(c)) return k.party ? 'Enter the party name' : k.pick === 'partner' ? 'Choose the partner' : k.pick === 'account' || k.pick === 'other-company' ? 'Choose the other account' : 'Choose the loan this belongs to';
  if (extra < 0) return 'Enter zero or more';
  const party = c.party.trim();
  const months = Math.max(1, Math.round(extra) || 12);
  const other = s.accounts.find((a) => a.id === c.target);
  const nameOf = (id?: string) => s.companies.find((x) => x.id === id)?.name || '';

  if (c.kind === 'income' || c.kind === 'expense') {
    const inv = c.kind === 'income' ? s.invoices.find((i) => i.id === c.invoiceId) : undefined;
    const [base, folderId] = withFolder(s, party, inv?.companyId || l.companyId, c.kind === 'income' ? 'client' : 'vendor');
    const person = c.kind === 'expense' && (c.pay || c.subId) ? findFolder(base.folders, party, l.companyId) : undefined;
    if (c.pay && !person) return 'Choose the employee';
    if (c.pay)
      return { base, patch: { type: 'Expense', party: person!.name, folderId: person!.id, staffPay: c.pay, staffMonth: c.pay === 'Salary' ? c.month || l.date.slice(0, 7) : undefined, gstInclusive: false, gstRate: 0, gstAmount: 0 } };
    if (c.subId && !person?.subs?.some((x) => x.id === c.subId)) return 'Choose the subfolder';
    if (!inv && extra > 100) return 'GST can not be above 100%';
    const usd = inv?.currency === 'USD';
    const tds = inv && !usd ? cleanAmount(extra) : 0;
    const rate = inv ? (inv.gstEnabled && !usd ? inv.gstRate : 0) : extra;
    const patch = {
      type: c.kind === 'income' ? ('Income' as const) : ('Expense' as const),
      party,
      folderId,
      subId: c.subId,
      gstInclusive: rate > 0,
      gstRate: rate,
      gstAmount: gstInside(l.amount + tds, rate),
      tdsAmount: tds || undefined,
      ...(inv ? { invoiceId: inv.id, companyId: inv.companyId } : {}),
      // The bank line has no dollars on it, so a dollar invoice is taken as paid in full at the rate that gives.
      ...(inv && usd ? { currency: 'USD' as const, foreignAmount: invoiceDue(inv), exchangeRate: l.amount / Math.max(0.01, invoiceDue(inv)) } : {}),
    };
    const over = inv && overpays(s, inv.id, { amount: l.amount, ...patch });
    return over || { base, patch };
  }
  if (k.pick === 'account') {
    if (!other) return 'That account no longer exists';
    const mine = accountName(s, l.accountId);
    return {
      base: s,
      patch: k.dir === 'out'
        ? { type: 'Transfer', party: `${mine} → ${other.displayName}`, toAccountId: other.id }
        : { type: 'Transfer', party: `${other.displayName} → ${mine}`, accountId: other.id, toAccountId: l.accountId, companyId: other.companyId },
    };
  }
  if (c.kind === 'withdraw') {
    const p = s.partners.find((x) => x.id === c.target);
    if (!p) return 'Choose the partner';
    const no = drawRefusal(s, p);
    if (no) return no;
    // The money has already left the bank, so this is a record and not a request.
    const w = { id: uid('wd'), partnerId: p.id, companyId: l.companyId, date: l.date, amount: l.amount, withdrawalType: 'Monthly Drawing', accountId: l.accountId, utr: l.utr, remarks: l.remarks, status: 'Completed' as const, seq: seqNow() };
    const limit = p.monthlyLimit || s.withdrawalPolicy.globalMonthlyLimit;
    const total = s.withdrawals.filter((x) => x.partnerId === p.id && x.status === 'Completed' && x.date.startsWith(l.date.slice(0, 7))).reduce((n, x) => n + x.amount, l.amount);
    const base = { ...s, withdrawals: [w, ...s.withdrawals] };
    return {
      base: limit > 0 && total > limit && s.withdrawalPolicy.overLimitAlertGate ? notify(base, { category: 'Compliance', title: `${p.name} passed the ${formatINR(limit)} monthly limit.`, targetPage: 'withdrawals' }, 'np-4') : base,
      patch: { type: 'Partner Withdraw', party: p.name, partnerId: p.id, withdrawalId: w.id },
    };
  }
  if (c.kind === 'employee-paid-back') {
    const claim = s.transactions.find((x) => x.id === c.target);
    const f = s.folders.find((x) => x.id === claim?.paidById);
    if (!claim || !f) return 'That expense no longer exists';
    if (claim.companyId !== l.companyId) return 'That expense belongs to another company';
    const left = claimLeft(s.transactions, claim.id);
    if (l.amount > left + 0.005) return `Only ${formatINR(left)} is left to pay back for ${claim.party}`;
    return { base: s, patch: { type: 'Reimbursement', party: f.name, folderId: f.id, claimId: claim.id } };
  }
  if (c.kind === 'employee-new') {
    const [base, folderId] = withFolder(s, party, l.companyId, 'employee');
    const id = uid('emp');
    const loan: EmployeeLoan = {
      id, code: nextCode(s.employeeLoans.map((x) => x.code), 'LN-', 3), companyId: l.companyId, employeeName: party, department: '', principalAmount: l.amount, openingRecovered: 0, recoveredAmount: 0, interestRate: 0, interestAmount: 0, tenureMonths: months,
      installmentAmount: Math.ceil(l.amount / months), recoveryMode: 'Auto-Deduct via Monthly Payroll', disbursementAccountId: l.accountId, disbursementDate: l.date, expectedClosureDate: addMonths(l.date, months), purpose: l.remarks, status: 'Active', events: [], seq: seqNow(),
    };
    return { base: { ...base, employeeLoans: [loan, ...s.employeeLoans] }, patch: { type: 'Employee Loan', party, folderId, loanId: id, loanAction: 'disburse' } };
  }
  if (c.kind === 'employee-back') {
    const loan = s.employeeLoans.find((x) => x.id === c.target);
    if (!loan) return 'That loan no longer exists';
    const left = loanLeft(loan);
    if (l.amount > left + 0.005) return `${loan.code} has only ${formatINR(left)} left to recover`;
    const [base, folderId] = withFolder(s, loan.employeeName, loan.companyId, 'employee');
    return { base, patch: { type: 'Employee Loan', party: loan.employeeName, folderId, companyId: loan.companyId, loanId: loan.id, loanAction: 'recovery', channel: 'Bank Transfer / NEFT' } };
  }
  if (k.pick === 'facility') {
    const f = s.facilities.find((x) => x.id === c.target);
    if (!f) return 'That record no longer exists';
    const left = loanLeft(f);
    if (l.amount > left + 0.005) return `${f.code} has only ${formatINR(left)} left. If the rest is interest, add it with Edit in Borrow & Lend first.`;
    const inter = f.nature === 'Inter-Company';
    const [base, folderId] = inter ? [s, undefined] : withFolder(s, f.partyName, f.companyId);
    const far = k.dir === 'out' ? f.accountId : f.toAccountId;
    if (inter && (!far || far === l.accountId)) return `${f.code} uses this same account on both sides. Record it from Borrow & Lend.`;
    return {
      base,
      patch: {
        type: f.nature === 'Borrowing' ? 'Borrow' : inter ? 'Inter-Company' : 'Lend',
        party: f.partyName,
        folderId,
        companyId: inter ? f.toCompanyId || f.companyId : f.companyId,
        facilityId: f.id,
        facilityAction: 'event',
        ...(inter ? (k.dir === 'out' ? { toAccountId: far } : { accountId: far, toAccountId: l.accountId }) : {}),
      },
    };
  }
  // A new borrowing, lending or inter-company entry.
  const inter = k.pick === 'other-company';
  if (inter && !other) return 'That account no longer exists';
  const [from, to] = k.dir === 'out' ? [l.accountId, c.target] : [c.target, l.accountId];
  const [lender, borrower] = k.dir === 'out' ? [l.companyId, other?.companyId] : [other?.companyId || l.companyId, l.companyId];
  if (inter && lender === borrower) return 'Choose an account of another company';
  const no = c.kind === 'lend-new' && lendRefusal(s, party, l.companyId);
  if (no) return no;
  const [base, folderId] = inter ? [s, undefined] : withFolder(s, party, l.companyId);
  const name = inter ? `${nameOf(lender)} → ${nameOf(borrower)}` : party;
  const id = uid('fac');
  const f: BorrowLendFacility = {
    id, code: nextCode(s.facilities.map((x) => x.code), 'BL-', 3), nature: inter ? 'Inter-Company' : c.kind === 'borrow-new' ? 'Borrowing' : 'Lending', companyId: inter ? lender : l.companyId, toCompanyId: inter ? borrower : undefined, partyName: name,
    accountId: inter ? from : l.accountId, toAccountId: inter ? to : undefined, principalAmount: l.amount, settledAmount: 0, interestRate: 0, interestAmount: 0, tenureMonths: months, installmentAmount: Math.ceil(l.amount / months), disbursementDate: l.date, maturityDate: addMonths(l.date, months),
    utr: l.utr, purpose: l.remarks, status: 'Active', events: [], seq: seqNow(),
  };
  return {
    base: { ...base, facilities: [f, ...s.facilities] },
    patch: { type: inter ? 'Inter-Company' : c.kind === 'borrow-new' ? 'Borrow' : 'Lend', party: name, folderId, facilityId: id, facilityAction: 'create', ...(inter ? { companyId: lender, accountId: from, toAccountId: to } : {}) },
  };
}

/** Reminders worked out from the books right now. They disappear once the cause is fixed. */
function liveAlerts(s: AppState): Array<Omit<NotificationItem, 'read'>> {
  const today = todayISO();
  const soon = (() => {
    const d = new Date();
    d.setDate(d.getDate() + 7);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  })();
  const out: Array<Omit<NotificationItem, 'read'>> = [];
  const add = (id: string, category: NotificationItem['category'], title: string, targetPage: PageId, day: string) =>
    out.push({ id: `live-${id}`, category, title, targetPage, at: new Date(`${day}T09:00:00`).toISOString() });
  for (const i of s.invoices) {
    if (i.status === 'Paid') continue;
    const due = formatMoney(invoiceDue(i), i.currency);
    if (i.dueDate < today) add(`inv-${i.id}`, 'Invoices & Payments', `${i.invoiceNo} (${i.client}) is overdue: ${due}.`, 'invoices', i.dueDate);
    else if (i.dueDate <= soon) add(`inv-soon-${i.id}`, 'Invoices & Payments', `${i.invoiceNo} (${i.client}) is due by ${i.dueDate.split('-').reverse().join('/')}: ${due}.`, 'invoices', today);
  }
  const open = s.transactions.filter((t) => t.incomplete);
  if (open.length) add(`incomplete-${open.length}`, 'Banking & Imports', `${open.length} imported ${open.length > 1 ? 'entries need' : 'entry needs'} a party and category.`, 'transactions', open[0].date);
  for (const a of s.accounts) {
    if (a.archived || !isOffered(a)) continue;
    if (a.type === 'Corporate Card' && a.creditLimit && a.balance >= a.creditLimit * 0.8)
      add(`card-${a.id}`, 'Compliance', `${a.displayName} is ${Math.round((a.balance / a.creditLimit) * 100)}% used.`, 'banking', today);
    if (a.type !== 'Corporate Card' && a.balance < 0) add(`neg-${a.id}`, 'Banking & Imports', `${a.displayName} is below zero: ${formatINR(a.balance)}.`, 'banking', today);
  }
  for (const f of s.facilities)
    if (f.status === 'Active' && f.maturityDate <= soon) add(`fac-${f.id}`, 'Compliance', `${f.code} (${f.partyName}) ${f.maturityDate < today ? 'has passed its' : 'reaches'} maturity date.`, 'borrow-lend', today);
  const waiting = s.withdrawals.filter((w) => w.status === 'Pending Approval').length;
  if (waiting) add(`wd-${waiting}`, 'Compliance', `${waiting} withdrawal${waiting > 1 ? 's' : ''} waiting for approval.`, 'withdrawals', today);
  return out;
}

const localState = (): AppState => {
  const device = readDevice();
  const stored = readLocal();
  const s = stored && fromStored(stored, device);
  return s && isStored(s) ? s : withDevice(INITIAL_STATE, device);
};

export const FinanceProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setView] = useState<AppState>(localState);
  const ref = useRef(state);
  const { here, goTo, goBack, showList, restart } = useTrail(state.selectedCompanyId);
  const [phase, setPhase] = useState<Phase>(isHosted() ? 'connecting' : 'ready');
  const [sync, setSync] = useState<Sync>(isHosted() ? 'saving' : 'local');
  const [slowConnect, setSlowConnect] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState(() => Date.now());
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const cloud = useRef<CloudStore | null>(null);
  const localOnly = useRef(!isHosted());
  const readOnly = useRef(false);

  const pushToast = useCallback((text: string, tone: ToastMessage['tone'] = 'success') => {
    const id = uid('toast');
    setToasts((prev) => [...prev.slice(-3), { id, text, tone }]);
    window.setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), tone === 'error' || tone === 'warning' ? 7000 : 4200);
  }, []);
  const dismissToast = (id: string) => setToasts((prev) => prev.filter((t) => t.id !== id));

  const show = useCallback((s: AppState) => {
    ref.current = s;
    setView(s);
  }, []);

  const [storageBlocked, setStorageBlocked] = useState(() => !isHosted() && !storageWorks());
  /** False when the browser refused; nothing may then be reported as saved. */
  const saveLocal = (s: AppState): boolean => {
    try {
      localStorage.setItem(LOCAL_KEY, JSON.stringify(toWorkspace(s)));
      setLastSyncedAt(Date.now());
      return true;
    } catch {
      return false;
    }
  };

  const setDevice = useCallback(
    (patch: Partial<Device>) => {
      const s = ref.current;
      const device: Device = { email: s.currentUser.email, companyId: s.selectedCompanyId, authScreen: s.authScreen, ...patch };
      try {
        localStorage.setItem(DEVICE_KEY, JSON.stringify(device));
      } catch {
        // kept for this visit only
      }
      show(withDevice(s, device));
    },
    [show]
  );

  /* ---------- Connection ---------- */
  useEffect(() => {
    if (!isHosted()) {
      // Local mode: keep other tabs of this browser in step.
      const onStorage = (e: StorageEvent) => {
        if (e.key !== LOCAL_KEY || !e.newValue) return;
        const s = ref.current;
        const next = fromStored(unpack(JSON.parse(e.newValue)), { email: s.currentUser.email, companyId: s.selectedCompanyId, authScreen: s.authScreen });
        show(next);
        setLastSyncedAt(Date.now());
      };
      window.addEventListener('storage', onStorage);
      return () => window.removeEventListener('storage', onStorage);
    }
    let live = true;
    const timer = window.setTimeout(() => live && setSlowConnect(true), 10000);
    void (async () => {
      const db = await openDb();
      if (!live || localOnly.current) return;
      if (!db) {
        setSlowConnect(true);
        return;
      }
      readOnly.current = !(await canWrite());
      if (!live || localOnly.current) return;
      const store = new CloudStore(db, {
        onData: (data) => {
          const s = ref.current;
          const device = { ...readDevice(), authScreen: s.authScreen };
          show(fromStored(data, device));
          setLastSyncedAt(Date.now());
          setPhase(isStored(ref.current) ? 'ready' : 'empty');
        },
        onReady: () => {
          window.clearTimeout(timer);
          setSlowConnect(false);
          setSync(readOnly.current ? 'readonly' : 'saved');
        },
        onSync: (x) => {
          setSync(readOnly.current ? 'readonly' : x);
          if (x === 'saved') setLastSyncedAt(Date.now());
        },
        onRefused: () => pushToast('One change was not accepted and has been undone', 'error'),
        onLost: () => setSync('offline'),
      });
      cloud.current = store;
      store.start();
    })();
    return () => {
      live = false;
      window.clearTimeout(timer);
      cloud.current?.stop();
      cloud.current = null;
    };
  }, [pushToast, show]);

  const useThisDeviceOnly = () => {
    localOnly.current = true;
    cloud.current?.stop();
    cloud.current = null;
    show(localState());
    setSync('local');
    setPhase('ready');
  };

  /* ---------- Every change goes through here ---------- */
  const store = (next: AppState): 'saved' | 'visit-only' | 'refused' => {
    const prev = ref.current;
    if (!localOnly.current) {
      show(next);
      cloud.current?.push(diff(prev, next));
      return 'saved';
    }
    if (saveLocal(next)) {
      show(next);
      return 'saved';
    }
    if (storageWorks()) {
      pushToast('Not saved: this browser has no space left. Remove an old attachment and try again.', 'error');
      return 'refused';
    }
    // The view forbids storage altogether. Keep it on screen; the bar at the top says it will not last.
    setStorageBlocked(true);
    show(next);
    return 'visit-only';
  };

  const can = useCallback((key: PermissionKey) => {
    const s = ref.current;
    return Boolean(s.roles.find((r) => r.name === s.currentUser.role)?.permissions[key]);
  }, []);

  /** Runs a rule. A returned sentence means "refused, and here is why": nothing changes and the form stays open. */
  const change = (area: PermissionKey | null, fn: (s: AppState) => Result, done?: string | ((s: AppState) => string), tone?: ToastMessage['tone']): boolean => {
    if (readOnly.current) {
      pushToast('You can view this workspace but not change it', 'error');
      return false;
    }
    if (!localOnly.current && !cloud.current) {
      pushToast('Still connecting. Please try again in a moment.', 'warning');
      return false;
    }
    if (area && !can(area)) {
      pushToast(`Your role (${ref.current.currentUser.role}) can not change ${AREA_LABEL[area]}`, 'error');
      return false;
    }
    const out = fn(ref.current);
    if (typeof out === 'string') {
      pushToast(out, 'error');
      return false;
    }
    if (out === ref.current) return true;
    const s = out;
    const next = withDevice(derive(s), { email: s.currentUser.email, companyId: s.selectedCompanyId, authScreen: s.authScreen });
    const kept = store(next);
    if (kept === 'refused') return false;
    if (done && kept === 'saved') pushToast(typeof done === 'string' ? done : done(next), tone);
    return true;
  };

  /* ---------- Workspace & sign-in ---------- */
  const enter = (email: string) => {
    const user = ref.current.users.find((u) => u.email.toLowerCase() === email.trim().toLowerCase());
    if (!user) return;
    setDevice({ email: user.email, companyId: user.companyScope !== 'all' ? user.companyScope : user.defaultCompanyId || 'all', authScreen: 'app' });
    restart();
  };
  const signInUser: FinanceContextValue['signInUser'] = async (email, password) => {
    const user = ref.current.users.find((u) => u.email.toLowerCase() === email.trim().toLowerCase());
    if (user && !hasPassword(user.email)) return 'new';
    if (!user || !(await checkPassword(user.email, password))) {
      pushToast('Email or password is not correct', 'error');
      return 'refused';
    }
    enter(user.email);
    return 'ok';
  };
  const savePassword: FinanceContextValue['savePassword'] = async (email, password, current) => {
    if (current !== undefined && hasPassword(email) && !(await checkPassword(email, current))) {
      pushToast('Current password is not correct', 'error');
      return false;
    }
    if (!(await setPassword(email, password))) {
      pushToast('The password could not be saved in this browser', 'error');
      return false;
    }
    if (ref.current.authScreen === 'create-password') enter(email);
    pushToast('Password saved');
    return true;
  };

  const replaceWorkspace = (s: AppState) => {
    const next = withDevice(derive(s), { email: s.currentUser.email, companyId: 'all', authScreen: 'app' });
    if (store(next) === 'refused') return;
    setDevice({ email: s.currentUser.email, companyId: 'all', authScreen: 'app' });
    setPhase('ready');
    restart();
  };
  const mayReplace = () => {
    if (readOnly.current || (!localOnly.current && !cloud.current)) {
      pushToast('This workspace can not be changed from here', 'error');
      return false;
    }
    if (isStored(ref.current) && !can('settings')) {
      pushToast('Only someone with settings access can replace the workspace', 'error');
      return false;
    }
    return true;
  };

  const createWorkspace: FinanceContextValue['createWorkspace'] = (w) => {
    if (!mayReplace()) return false;
    const email = w.user.email.trim().toLowerCase();
    const s: AppState = {
      ...INITIAL_STATE,
      currentUser: { ...INITIAL_STATE.currentUser, email },
      organization: {
        ...EMPTY_ORG,
        orgName: w.orgName.trim(),
        financialYearCycle: w.financialYearCycle,
        booksBeginningFrom: w.booksFrom,
        numberingFormat: w.numbering,
        setupOrgDone: true,
        setupFyDone: true,
        setupTaxDone: Boolean(w.company.gstin),
        showPrereqBanner: true,
      },
      companies: [{ ...w.company, id: uid('comp'), seq: 1 }],
      users: [{ id: uid('usr'), name: w.user.name.trim(), email, phone: w.user.phone.trim(), role: DEFAULT_ROLES[0].name, companyScope: 'all', status: 'Active', twoFactorEnabled: false, seq: 1 }],
      roles: DEFAULT_ROLES,
      notificationPreferences: DEFAULT_PREFS,
      invoiceSettings: { prefix: `INV-${todayISO().slice(0, 4)}-`, nextSequence: 1001, defaultPaymentTermsDays: 15 },
      tags: INITIAL_STATE.tags,
      accounts: [],
      transactions: [],
      invoices: [],
      facilities: [],
      employeeLoans: [],
      partners: [],
      withdrawals: [],
      folders: [],
      notifications: [],
      auditLogs: [{ id: uid('aud'), at: new Date().toISOString(), actor: w.user.name.trim(), module: 'Workspace', action: 'Workspace created', details: `${w.orgName.trim()} set up with ${w.company.legalName}.` }],
    };
    replaceWorkspace(s);
    pushToast('Your workspace is ready');
    return true;
  };

  const loadSampleData = () => {
    if (!mayReplace()) return false;
    replaceWorkspace(INITIAL_STATE);
    pushToast('Sample data loaded', 'info');
    return true;
  };

  const updateCurrentUser: FinanceContextValue['updateCurrentUser'] = (patch) =>
    change(null, (s) => {
      const email = patch.email?.trim().toLowerCase() || s.currentUser.email;
      if (patch.name !== undefined && !patch.name.trim()) return 'Name can not be empty';
      if (s.users.some((u) => u.email.toLowerCase() === email && u.id !== s.currentUser.id)) return 'Another person already uses that email';
      return audit(
        {
          ...s,
          currentUser: { ...s.currentUser, email },
          users: s.users.map((u) => (u.id === s.currentUser.id ? { ...u, ...patch, email } : u)),
          partners: s.partners.map((p) => (same(p.email, s.currentUser.email) ? { ...p, email } : p)),
        },
        'Profile',
        'Profile updated',
        'Updated own profile.'
      );
    }, 'Profile saved') && (setDevice({ email: patch.email?.trim().toLowerCase() || ref.current.currentUser.email }), true);

  /* ---------- Transactions ---------- */
  const addExpenses: FinanceContextValue['addExpenses'] = (companyId, accountId, rows, by) =>
    change('transactions', (s) => {
      const from = by ? undefined : s.accounts.find((a) => a.id === accountId);
      if (by && !by.employee.trim()) return 'Choose the employee who paid';
      if (!by && !from) return 'Choose the account this was paid from';
      if (from && from.companyId && from.companyId !== companyId) return `${from.displayName} belongs to another company. Choose an account of this company.`;
      const used = rows.filter((r) => r.amount || r.party.trim());
      if (!used.length) return 'Enter a vendor and an amount';
      for (const [i, r] of used.entries()) {
        if (!r.party.trim()) return `Row ${i + 1}: enter the vendor`;
        if (!(r.amount > 0)) return `Row ${i + 1}: enter an amount above zero`;
        if (!isDate(r.date)) return `Row ${i + 1}: enter a date`;
        if ((r.tdsAmount || 0) >= r.amount) return `Row ${i + 1}: TDS must be less than the amount`;
      }
      let base = s;
      const folderIds = used.map((r) => {
        const [with_, id] = withFolder(base, r.party, companyId);
        base = with_;
        return id;
      });
      const [withStaff, paidById] = by ? withFolder(base, by.employee, companyId, 'employee') : [base, undefined];
      base = withStaff;
      const next = addTxns(
        base,
        used.map((r, i) => {
          const tds = cleanAmount(r.tdsAmount || 0);
          return {
            date: r.date,
            companyId,
            type: 'Expense',
            party: r.party.trim(),
            folderId: folderIds[i],
            remarks: r.remarks.trim() || `Paid to ${r.party.trim()}`,
            accountId: by ? '' : accountId,
            paidById,
            approvedBy: by?.approvedBy.trim() || undefined,
            amount: cleanAmount(r.amount - tds),
            gstInclusive: r.gstInclusive,
            gstRate: r.gstInclusive ? r.gstRate : 0,
            gstAmount: r.gstInclusive ? gstInside(r.amount, r.gstRate) : 0,
            tdsAmount: tds || undefined,
            utr: r.utr?.trim() || (by ? '' : `EXP${String(Date.now()).slice(-6)}${i}`),
            attachmentName: r.attachmentName,
            attachmentId: r.attachmentId,
          };
        })
      );
      const total = used.reduce((n, r) => n + r.amount, 0);
      return audit(next, 'Transactions', used.length > 1 ? 'Expenses added' : 'Expense added', `${used.length > 1 ? `${used.length} entries` : used[0].party.trim()} totalling ${formatINR(total)} ${by ? `paid by ${by.employee.trim()}` : `from ${accountName(s, accountId)}`}.`);
    }, rows.filter((r) => r.amount > 0).length > 1 ? `${rows.filter((r) => r.amount > 0).length} expenses saved` : 'Expense saved');

  const paySalaries = (i: SalaryInput) => {
    const some = i.rows.length > 1;
    return change('employeeLoans', (s) => {
      const items = salaryEntries(s, i, () => uid('pay'));
      if (typeof items === 'string') return items;
      // The first salary someone gets is their monthly salary until it is changed.
      const folders = s.folders.map((f) => {
        const r = f.salaries?.length ? undefined : i.rows.find((x) => x.folderId === f.id);
        return r ? { ...f, salaries: withSalary(f.salaries, { from: i.month, amount: cleanAmount(r.salary) }) } : f;
      });
      return audit(addTxns({ ...s, folders }, items), 'Employees', some ? 'Salaries paid' : 'Salary paid', `${i.rows.length} ${some ? 'employees' : 'employee'} for ${i.month}, from ${accountName(s, i.accountId)}.`);
    }, some ? `${i.rows.length} salaries saved` : 'Salary saved');
  };
  const addStaffPay = (i: ExtraInput) =>
    change(i.pay ? 'employeeLoans' : 'transactions', (s) => {
      const t = extraEntry(s, i);
      return typeof t === 'string' ? t : audit(addTxns(s, [t]), 'Employees', i.pay ? `${i.pay} paid` : 'Expense added', `${t.party}, from ${accountName(s, i.accountId)}.`);
    }, i.pay ? `${i.pay} saved` : 'Expense saved');
  const putFolder = (s: AppState, next: FolderItem | string, what: string) => (typeof next === 'string' ? next : audit({ ...s, folders: s.folders.map((f) => (f.id === next.id ? next : f)) }, 'Folders', what, next.name));
  const saveSub = (folderId: string, name: string, id?: string) =>
    change('transactions', (s) => {
      const f = s.folders.find((x) => x.id === folderId);
      return f ? putFolder(s, withSub(f, name, id || uid('sub')), id ? 'Subfolder renamed' : 'Subfolder added') : 'That folder no longer exists';
    }, id ? 'Subfolder saved' : 'Subfolder created');
  const removeSub = (folderId: string, id: string) =>
    change('transactions', (s) => {
      const f = s.folders.find((x) => x.id === folderId);
      return f ? putFolder(s, withoutSub(f, id, s.transactions), 'Subfolder deleted') : 'That folder no longer exists';
    }, 'Subfolder deleted', 'info');
  const payBack = (i: PayBackInput) =>
    change('transactions', (s) => {
      const items = payBackEntries(s, i);
      return typeof items === 'string' ? items : audit(addTxns(s, items), 'Employees', 'Paid back', `${formatINR(i.amount)} to ${items[0].party} from ${accountName(s, i.accountId)}.`);
    }, 'Payment saved');
  const setSalary: FinanceContextValue['setSalary'] = (id, step) =>
    change('employeeLoans', (s) => {
      const f = s.folders.find((x) => x.id === id);
      if (!f) return 'Choose the employee';
      if (!(cleanAmount(step.amount) > 0)) return 'Enter the monthly salary';
      if (!/^\d{4}-\d{2}$/.test(step.from)) return 'Choose the month it starts';
      const salaries = withSalary(f.salaries, { from: step.from, amount: cleanAmount(step.amount), note: step.note.trim() || undefined });
      return audit({ ...s, folders: s.folders.map((x) => (x.id === id ? { ...x, salaries } : x)) }, 'Employees', 'Salary changed', `${f.name}, from ${step.from}.`);
    }, 'Salary updated. Salaries already paid stay as they are.');
  const removeSalaryStep: FinanceContextValue['removeSalaryStep'] = (id, from) =>
    change('employeeLoans', (s) => audit({ ...s, folders: s.folders.map((x) => (x.id === id ? { ...x, salaries: x.salaries?.filter((y) => y.from !== from) } : x)) }, 'Employees', 'Salary change removed', `${s.folders.find((x) => x.id === id)?.name}, from ${from}.`), 'Salary change removed', 'info');

  const incomeTxn = (s: AppState, input: IncomeInput): NewTxn | string => {
    const inv = input.invoiceId ? s.invoices.find((i) => i.id === input.invoiceId) : undefined;
    if (!s.accounts.some((a) => a.id === input.accountId)) return 'Choose the account the money came into';
    if (!input.client.trim()) return 'Enter who paid';
    if (!isDate(input.date)) return 'Enter a date';
    // A client may send the TDS details after paying: then only the TDS is left to record.
    const tdsOnly = Boolean(inv) && input.receivedAmount === 0 && (input.tdsWithheld || 0) > 0;
    if (!(input.receivedAmount > 0) && !tdsOnly) return 'Enter an amount above zero';
    if (inv && inv.currency !== input.currency) return `${inv.invoiceNo} is in ${inv.currency}. Choose the same currency.`;
    const usd = input.currency === 'USD';
    const rate = usd ? input.exchangeRate || 0 : 1;
    if (usd && !(rate > 0)) return 'Enter the exchange rate';
    const tds = usd ? 0 : cleanAmount(input.tdsWithheld || 0);
    if (tds < 0) return 'TDS can not be negative';
    const amount = cleanAmount(input.receivedAmount * rate);
    const gross = amount + tds;
    const gstRate = usd ? 0 : inv ? (inv.gstEnabled ? inv.gstRate : 0) : input.gstRate ?? 18;
    const t: NewTxn = {
      date: input.date,
      companyId: inv?.companyId || input.companyId,
      type: 'Income',
      party: input.client.trim(),
      remarks: input.remarks.trim() || (inv ? `${tdsOnly ? 'TDS withheld' : 'Payment'} against ${inv.invoiceNo}` : `Received from ${input.client.trim()}`),
      accountId: input.accountId,
      amount,
      currency: input.currency,
      foreignAmount: usd ? cleanAmount(input.receivedAmount) : undefined,
      exchangeRate: usd ? rate : undefined,
      tdsAmount: tds || undefined,
      gstInclusive: gstRate > 0,
      gstRate,
      gstAmount: gstInside(gross, gstRate),
      utr: input.utr.trim(),
      invoiceId: inv?.id,
      attachmentName: input.attachmentName,
      attachmentId: input.attachmentId,
    };
    return (inv && overpays(s, inv.id, t)) || t;
  };

  const addIncome = (input: IncomeInput) =>
    change('transactions', (s) => {
      const t = incomeTxn(s, input);
      if (typeof t === 'string') return t;
      const [base, folderId] = withFolder(s, t.party, t.companyId, 'client');
      return audit(addTxns(base, [{ ...t, folderId }]), 'Transactions', 'Income added', `${formatINR(t.amount)} from ${t.party} into ${accountName(s, t.accountId)}.`);
    }, 'Income saved');

  const addTransfer: FinanceContextValue['addTransfer'] = (i) =>
    change('transactions', (s) => {
      if (!i.fromAccountId || !i.toAccountId) return 'Choose both accounts';
      if (i.fromAccountId === i.toAccountId) return 'Choose two different accounts';
      if (!(i.amount > 0)) return 'Enter an amount above zero';
      if (!isDate(i.date)) return 'Enter a date';
      const from = s.accounts.find((a) => a.id === i.fromAccountId);
      const to = s.accounts.find((a) => a.id === i.toAccountId);
      if (!from || !to) return 'That account no longer exists';
      const next = addTxns(s, [
        {
          date: i.date,
          companyId: from.companyId,
          type: 'Transfer',
          party: `${from.displayName} → ${to.displayName}`,
          remarks: i.remarks.trim() || (to.type === 'Corporate Card' ? 'Card bill payment' : 'Transfer between own accounts'),
          accountId: from.id,
          toAccountId: to.id,
          amount: cleanAmount(i.amount),
          transferMode: i.transferMode,
          utr: i.utr.trim(),
          attachmentName: i.attachmentName,
          attachmentId: i.attachmentId,
        },
      ]);
      return audit(next, 'Banking', 'Funds transferred', `${formatINR(i.amount)} from ${from.displayName} to ${to.displayName}.`);
    }, `Transferred ${formatINR(i.amount)}`);

  const categorizeTransaction: FinanceContextValue['categorizeTransaction'] = (id, choice) => {
    const kind = KINDS[choice.kind];
    let matched = '';
    return change(PAGE_PERMISSION[kind.page], (s) => {
      const t = s.transactions.find((x) => x.id === id);
      if (!t) return 'That entry no longer exists';
      if (choice.pay && !can('employeeLoans')) return 'Your role can not record employee pay';
      const out = applyCategory(s, { ...t, utr: t.utr || '' }, choice);
      if (typeof out === 'string') return out;
      const mirror = kind.pick === 'account' || kind.pick === 'other-company' ? mirrorOf(s, choice.target, kind.dir, t.amount, t.date, id) : undefined;
      matched = mirror?.txnCode || '';
      const next: Transaction = { ...t, ...out.patch, incomplete: false, draftKind: undefined, bank: { accountId: t.accountId, dir: t.type === 'Income' ? 'in' : 'out' }, mirror, updatedBy: s.currentUser.name };
      return audit({ ...out.base, transactions: s.transactions.filter((x) => x.id !== mirror?.id).map((x) => (x.id === id ? next : x)) }, 'Transactions', 'Entry categorized', `${t.txnCode}: ${kind.label}, ${next.party}, ${formatINR(t.amount)}.`);
    }, () => (matched ? `${kind.saved}. ${matched} is the other side, so it is counted once.` : kind.saved));
  };

  const uncategorizeTransaction = (id: string) =>
    change('transactions', (s) => {
      const t = s.transactions.find((x) => x.id === id);
      if (!t?.bank) return 'Only bank statement entries can be categorized again';
      const { accountId, dir } = t.bank;
      const base = removeTxns(s, new Set([id]));
      if (typeof base === 'string') return base;
      const line: Transaction = {
        id, txnCode: t.txnCode, date: t.date, companyId: s.accounts.find((a) => a.id === accountId)?.companyId || t.companyId, type: dir === 'in' ? 'Income' : 'Expense', party: '', remarks: t.remarks, accountId, amount: t.amount, utr: t.utr,
        incomplete: true, draftKind: dir === 'in' ? 'income' : 'expense', updatedBy: s.currentUser.name, importKey: t.importKey, attachmentName: t.attachmentName, attachmentId: t.attachmentId, seq: t.seq,
      };
      return audit({ ...base, transactions: [line, ...(t.mirror ? [t.mirror] : []), ...base.transactions] }, 'Transactions', 'Category removed', `${t.txnCode}, ${formatINR(t.amount)}.`);
    }, 'Moved to Incomplete. Choose the right category there.', 'info');

  const reclassifyTransaction: FinanceContextValue['reclassifyTransaction'] = (id, p, choice) => {
    const kind = KINDS[choice.kind];
    return change('transactions', (s) => {
      const t = s.transactions.find((x) => x.id === id);
      if (!t) return 'That entry no longer exists';
      if (!can(PAGE_PERMISSION[kind.page])) return `Your role can not record ${kind.label}`;
      if (choice.pay && !can('employeeLoans')) return 'Your role can not record employee pay';
      if (!isDate(p.date)) return 'Enter a date';
      const amount = cleanAmount(p.amount);
      if (!(amount > 0)) return 'Enter an amount above zero';
      const acc = s.accounts.find((a) => a.id === p.accountId);
      if (!acc) return 'Choose an account';
      if (acc.type === 'Corporate Card' && choice.kind !== 'expense') return 'Choose a bank or cash account';
      const tds = kind.extra === 'gst' ? cleanAmount(p.tdsAmount) : 0;
      if (tds < 0) return 'TDS can not be negative';
      if (t.staffPay && !can('employeeLoans')) return 'Your role can not change employee pay';
      if (t.payId && s.transactions.some((x) => x.id !== t.id && x.payId === t.payId)) return 'This was saved together with a salary. Delete that salary and pay it again instead.';
      if (t.paidById) return 'An employee paid this, so it stays an expense. Delete it if it is wrong.';
      const base = detach(s, t);
      if (typeof base === 'string') return base;
      const companyId = p.accountId === t.accountId && !t.toAccountId ? t.companyId : acc.companyId || t.companyId;
      const line = { id, date: p.date, companyId, accountId: p.accountId, amount, remarks: p.remarks.trim(), utr: p.utr.trim() };
      const out = applyCategory(base, line, kind.extra === 'gst' ? { ...choice, extra: String(choice.invoiceId ? tds : p.gstRate) } : choice);
      if (typeof out === 'string') return out;
      const mirror = kind.pick === 'account' || kind.pick === 'other-company' ? mirrorOf(base, choice.target, kind.dir, amount, p.date, id) : undefined;
      const next: Transaction = {
        ...line,
        txnCode: t.txnCode,
        seq: t.seq,
        importKey: t.importKey,
        bank: t.bank || (t.incomplete ? { accountId: t.accountId, dir: t.type === 'Income' ? 'in' : 'out' } : undefined),
        attachmentName: p.attachmentName,
        attachmentId: p.attachmentId,
        ...out.patch,
        ...(kind.extra === 'gst' && !choice.invoiceId && !choice.pay ? { tdsAmount: tds || undefined, gstAmount: gstInside(amount + tds, p.gstRate) } : {}),
        mirror,
        updatedBy: s.currentUser.name,
      };
      const paid = s.withdrawals.find((w) => w.id === t.withdrawalId);
      const withdrawals = paid ? out.base.withdrawals.map((w) => (w.id === next.withdrawalId ? { ...w, withdrawalType: paid.withdrawalType } : w)) : out.base.withdrawals;
      return audit({ ...out.base, withdrawals, transactions: [next, ...base.transactions.filter((x) => x.id !== mirror?.id)] }, 'Transactions', 'Entry type changed', `${t.txnCode}: ${t.type} → ${kind.label}, ${next.party}, ${formatINR(amount)}.`);
    }, kind.saved);
  };

  const updateTransaction: FinanceContextValue['updateTransaction'] = (id, p) =>
    change('transactions', (s) => {
      const t = s.transactions.find((x) => x.id === id);
      if (!t) return 'That entry no longer exists';
      if (!isDate(p.date)) return 'Enter a date';
      if (!(p.amount > 0) && !(p.amount === 0 && t.type === 'Income' && t.invoiceId && p.tdsAmount > 0)) return 'Enter an amount above zero';
      if (!p.party.trim()) return 'Enter the party name';
      const staffPay = t.type === 'Expense' && !t.paidById ? (p.staffPay ?? t.staffPay) || undefined : undefined;
      if ((t.staffPay || staffPay) && !can('employeeLoans')) return 'Your role can not change employee pay';
      if (staffPay === 'Salary' && !(p.staffMonth || t.staffMonth)) return 'Choose the salary month';
      if (staffPay && !findFolder(s.folders, p.party, t.companyId)) return 'Choose the employee';
      const plain = t.type === 'Income' || t.type === 'Expense';
      const wanted = t.type === 'Income' ? p.invoiceId ?? t.invoiceId ?? '' : t.invoiceId || '';
      const relinked = wanted !== (t.invoiceId || '');
      const inv = s.invoices.find((i) => i.id === wanted);
      if (relinked && wanted && !inv) return 'That invoice no longer exists';
      if (relinked && inv && inv.companyId !== t.companyId) return `${inv.invoiceNo} belongs to another company`;
      if (relinked && inv && !same(inv.client, p.party)) return `${inv.invoiceNo} is for ${inv.client}. Choose that client or another invoice`;
      const twoLegs = t.type === 'Transfer' || t.type === 'Inter-Company';
      const toAccountId = twoLegs ? p.toAccountId || t.toAccountId : undefined;
      if (twoLegs && toAccountId === p.accountId) return 'Choose two different accounts';
      const tds = plain ? cleanAmount(p.tdsAmount) : 0;
      if (tds < 0) return 'TDS can not be negative';
      const amount = cleanAmount(p.amount);
      // Renaming the party moves the entry to that party's folder.
      const [filed, folderId] = plain && p.party.trim() !== t.party ? withFolder(s, p.party, t.companyId) : [s, t.folderId];
      const next: Transaction = {
        ...t,
        date: p.date,
        party: p.party.trim(),
        folderId,
        remarks: p.remarks.trim(),
        accountId: t.paidById ? '' : p.accountId,
        toAccountId,
        staffPay,
        subId: t.type === 'Expense' && !t.paidById && !staffPay ? s.folders.find((f) => f.id === folderId)?.subs?.find((x) => x.id === (p.subId ?? t.subId))?.id : undefined,
        staffMonth: staffPay === 'Salary' ? p.staffMonth || t.staffMonth : t.type === 'Expense' ? undefined : t.staffMonth,
        amount,
        utr: p.utr.trim(),
        attachmentName: p.attachmentName,
        attachmentId: p.attachmentId,
        incomplete: false,
        ...(t.incomplete ? { draftKind: undefined, bank: { accountId: t.accountId, dir: t.type === 'Income' ? ('in' as const) : ('out' as const) } } : {}),
        updatedBy: s.currentUser.name,
        ...(plain
          ? { gstInclusive: p.gstInclusive, gstRate: p.gstInclusive ? p.gstRate : 0, gstAmount: p.gstInclusive ? gstInside(amount + tds, p.gstRate) : 0, tdsAmount: tds || undefined }
          : {}),
        ...(t.currency === 'USD' && t.exchangeRate ? { foreignAmount: round2(amount / t.exchangeRate) } : {}),
        ...(relinked ? invoiceFields(t, inv, amount, tds, p.gstInclusive ? p.gstRate : 0) : {}),
      };
      const no = staffEditProblem(s.transactions, t, next);
      if (no) return no;
      if (wanted) {
        const over = overpays(s, wanted, next, t.id);
        if (over) return over;
      }
      const f = s.facilities.find((x) => x.id === t.facilityId);
      let facilities = s.facilities;
      if (f) {
        if (t.facilityAction === 'create') {
          const principal = round2(f.principalAmount - t.amount + amount);
          const interestAmount = interestAfter(f, principal);
          if (loanTotal({ ...f, principalAmount: principal, interestAmount }) < loanPaid(f)) return `${f.code} already has ${formatINR(loanPaid(f))} settled`;
          facilities = facilities.map((x) => (x.id === f.id ? { ...x, principalAmount: principal, interestAmount, ...(openerOf(s.transactions, f.id)?.id === t.id ? { disbursementDate: p.date, maturityDate: movedEnd(x.disbursementDate, x.maturityDate, p.date, x.tenureMonths), accountId: p.accountId, toAccountId, utr: p.utr.trim() } : {}) } : x));
        } else {
          if (f.interestAmount === undefined && amount < (t.interestComponent || 0)) return `Amount can not be less than the interest part (${formatINR(t.interestComponent || 0)})`;
          if (amount - t.amount > loanLeft(f) + 0.5) return `${f.code} does not have that much left`;
        }
      }
      const l = s.employeeLoans.find((x) => x.id === t.loanId);
      let employeeLoans = s.employeeLoans;
      if (l) {
        if (t.loanAction === 'disburse') {
          const interestAmount = interestAfter(l, amount);
          if (amount + (interestAmount || 0) < l.recoveredAmount) return `${l.code} already has ${formatINR(l.recoveredAmount)} recovered`;
          employeeLoans = employeeLoans.map((x) => (x.id === l.id ? { ...x, principalAmount: amount, interestAmount, disbursementDate: p.date, expectedClosureDate: movedEnd(x.disbursementDate, x.expectedClosureDate, p.date, x.tenureMonths), disbursementAccountId: p.accountId } : x));
        } else if (amount - t.amount > loanLeft(l) + 0.5) return `${l.code} does not have that much left to recover`;
      }
      return audit(
        {
          ...filed,
          facilities,
          employeeLoans,
          withdrawals: s.withdrawals.map((w) => (w.id === t.withdrawalId ? { ...w, date: p.date, amount, accountId: p.accountId, utr: p.utr.trim(), remarks: p.remarks.trim() } : w)),
          // One salary is one bank payment, so the day and the account stay the same for all of its parts.
          transactions: s.transactions.map((x) => (x.id === id ? next : t.payId && x.payId === t.payId ? { ...x, date: next.date, accountId: next.accountId, utr: next.utr } : x)),
        },
        'Transactions',
        'Entry edited',
        `${t.txnCode}: ${staffPay ? staffPay : `${formatINR(t.amount)} → ${formatINR(amount)}`}${t.paidById ? '' : `, ${accountName(s, p.accountId)}`}.${relinked ? ` Invoice ${s.invoices.find((i) => i.id === t.invoiceId)?.invoiceNo || 'none'} → ${inv?.invoiceNo || 'none'}.` : ''}`
      );
    }, 'Changes saved');

  const deleteTransactions = (ids: string[]) => {
    const ok = change('transactions', (s) => {
      const next = removeTxns(s, new Set(ids));
      if (typeof next === 'string') return next;
      const left = new Set(next.transactions.map((t) => t.id));
      const gone = s.transactions.filter((t) => !left.has(t.id));
      if (gone.some((t) => t.staffPay) && !can('employeeLoans')) return 'Your role can not delete employee pay';
      return audit(next, 'Transactions', gone.length > 1 ? 'Entries deleted' : 'Entry deleted', gone.map((t) => (t.staffPay ? `${t.txnCode} ${t.staffPay}` : `${t.txnCode} ${t.party || t.remarks} ${formatINR(t.amount)}`)).slice(0, 8).join('; ') + (gone.length > 8 ? ` and ${gone.length - 8} more` : ''));
    }, ids.length > 1 ? `${ids.length} entries deleted and balances updated` : 'Entry deleted and balance updated', 'info');
    return ok;
  };

  const importStatementRows: FinanceContextValue['importStatementRows'] = (companyId, accountId, rows) =>
    change('transactions', (s) => {
      const acc = s.accounts.find((a) => a.id === accountId);
      if (!acc) return 'Choose the account this statement belongs to';
      if (!rows.length) return 'Select at least one row to import';
      const denied = rows.find((r) => isReady(r.choice) && !can(PAGE_PERMISSION[KINDS[r.choice.kind].page]));
      if (denied) return `Your role can not record ${KINDS[denied.choice.kind].label}`;
      if (rows.some((r) => r.choice.pay) && !can('employeeLoans')) return 'Your role can not record employee pay';
      let next = s;
      // Oldest first so codes follow the calendar, and a loan is settled in the order it was paid.
      for (const r of [...rows].sort((a, b) => a.date.localeCompare(b.date) || a.line - b.line)) {
        const line = { date: r.date, companyId: acc.companyId || companyId, accountId, amount: cleanAmount(r.amount), remarks: r.narration, utr: r.utr };
        const dir = r.type === 'Income' ? ('in' as const) : ('out' as const);
        const key = importKey(accountId, r);
        if (!isReady(r.choice)) {
          next = addTxns(next, [{ ...line, type: r.type, party: '', incomplete: true, draftKind: r.choice.kind, importKey: key }]);
          continue;
        }
        const kind = KINDS[r.choice.kind];
        const out = applyCategory(next, line, r.choice);
        if (typeof out === 'string') return `${formatINR(r.amount)} on ${r.date.split('-').reverse().join('/')}: ${out}`;
        const mirror = kind.pick === 'account' || kind.pick === 'other-company' ? mirrorOf(next, r.choice.target, kind.dir, line.amount, r.date) : undefined;
        next = addTxns({ ...out.base, transactions: next.transactions.filter((t) => t.id !== mirror?.id) }, [{ ...line, ...out.patch, bank: { accountId, dir }, mirror, importKey: key }]);
        // What is left on a loan or invoice must be right before the next line uses it.
        if (kind.pick === 'facility' || kind.pick === 'loan' || r.choice.invoiceId) next = derive(next);
      }
      return audit(next, 'Banking', 'Statement imported', `${rows.length} rows into ${acc.displayName}.`);
    }, `${rows.length} rows imported`);

  /* ---------- Invoices ---------- */
  const checkInvoice = (s: AppState, inv: InvoiceDraft, id?: string): string | null => {
    if (!inv.invoiceNo.trim()) return 'Enter the invoice number';
    if (s.invoices.some((i) => i.id !== id && i.invoiceNo.toLowerCase() === inv.invoiceNo.trim().toLowerCase())) return `${inv.invoiceNo.trim()} is already used`;
    if (!inv.client.trim()) return 'Enter the client';
    if (!isDate(inv.date) || !isDate(inv.dueDate)) return 'Enter the invoice and due dates';
    if (inv.dueDate < inv.date) return 'Due date is before the invoice date';
    if (!(inv.totalAmount > 0)) return 'Add at least one item with an amount';
    return null;
  };
  const createInvoice = (inv: InvoiceDraft) =>
    change('invoices', (s) => {
      const bad = checkInvoice(s, inv);
      if (bad) return bad;
      const number = Number(inv.invoiceNo.trim().slice(s.invoiceSettings.prefix.length));
      const usesPrefix = inv.invoiceNo.trim().startsWith(s.invoiceSettings.prefix) && Number.isInteger(number);
      return audit(
        {
          ...withFolder(s, inv.client, inv.companyId, 'client')[0],
          invoices: [{ ...inv, invoiceNo: inv.invoiceNo.trim(), client: inv.client.trim(), id: uid('inv'), paidAmount: 0, status: 'Pending', seq: seqNow() }, ...s.invoices],
          invoiceSettings: usesPrefix ? { ...s.invoiceSettings, nextSequence: Math.max(s.invoiceSettings.nextSequence, number + 1) } : s.invoiceSettings,
        },
        'Invoices',
        'Invoice created',
        `${inv.invoiceNo.trim()} for ${inv.client.trim()}, ${formatMoney(inv.totalAmount, inv.currency)}.`
      );
    }, `Invoice ${inv.invoiceNo} created`);

  const updateInvoice = (id: string, inv: InvoiceDraft) =>
    change('invoices', (s) => {
      const old = s.invoices.find((i) => i.id === id);
      if (!old) return 'That invoice no longer exists';
      const bad = checkInvoice(s, inv, id);
      if (bad) return bad;
      if (inv.companyId !== old.companyId && s.transactions.some((t) => t.invoiceId === id)) return 'Company can not change after a payment is recorded';
      if (old.paidAmount > 0 && inv.currency !== old.currency) return 'Currency can not change after a payment is recorded';
      if (inv.totalAmount < old.paidAmount - 0.005) return `Total can not be below the ${formatMoney(old.paidAmount, old.currency)} already received`;
      return audit({ ...withFolder(s, inv.client, inv.companyId, 'client')[0], invoices: s.invoices.map((i) => (i.id === id ? { ...i, ...inv, invoiceNo: inv.invoiceNo.trim(), client: inv.client.trim() } : i)) }, 'Invoices', 'Invoice edited', `${inv.invoiceNo.trim()}, ${formatMoney(inv.totalAmount, inv.currency)}.`);
    }, 'Invoice saved');

  const deleteInvoice = (id: string) =>
    change('invoices', (s) => {
      const inv = s.invoices.find((i) => i.id === id);
      if (!inv) return s;
      if (s.transactions.some((t) => t.invoiceId === id)) return `${inv.invoiceNo} has payments recorded. Delete those entries first.`;
      return audit({ ...s, invoices: s.invoices.filter((i) => i.id !== id) }, 'Invoices', 'Invoice deleted', `${inv.invoiceNo} (${inv.client}).`);
    }, 'Invoice deleted', 'info');

  const patchLinks = (id: string, fn: (l: InvoicePaymentLink[]) => InvoicePaymentLink[], done: string) =>
    change('invoices', (s) => ({ ...s, invoices: s.invoices.map((i) => (i.id === id ? { ...i, paymentLinks: fn(i.paymentLinks) } : i)) }), done);
  const addPaymentLink: FinanceContextValue['addPaymentLink'] = (id, link) => {
    if (!/^https:\/\/[^\s]+\.[^\s]+/i.test(link.url)) {
      pushToast('Paste a full link starting with https://', 'error');
      return false;
    }
    return patchLinks(id, (l) => [...l, { ...link, id: uid('pl') }], 'Payment link added');
  };
  const removePaymentLink = (id: string, linkId: string) => patchLinks(id, (l) => l.filter((x) => x.id !== linkId), 'Payment link removed');

  const recordInvoicePayment: FinanceContextValue['recordInvoicePayment'] = (i) =>
    change('invoices', (s) => {
      const inv = s.invoices.find((x) => x.id === i.invoiceId);
      if (!inv) return 'That invoice no longer exists';
      const t = incomeTxn(s, {
        ...i,
        companyId: inv.companyId,
        client: inv.client,
        currency: inv.currency,
        remarks: '',
      });
      if (typeof t === 'string') return t;
      const [base, folderId] = withFolder(s, t.party, t.companyId, 'client');
      return audit(addTxns(base, [{ ...t, folderId }]), 'Invoices', 'Payment recorded', `${inv.invoiceNo}: ${formatINR(t.amount)} received${t.tdsAmount ? ` and ${formatINR(t.tdsAmount)} TDS` : ''} into ${accountName(s, i.accountId)}.`);
    }, 'Payment recorded');

  const updateInvoiceSettings = (x: InvoiceSettings) =>
    change('invoices', (s) => {
      if (!(x.nextSequence >= 1) || !(x.defaultPaymentTermsDays >= 0)) return 'Enter valid numbers';
      return audit({ ...s, invoiceSettings: { ...x, prefix: x.prefix.trim() } }, 'Invoices', 'Numbering updated', `Next invoice is ${x.prefix.trim()}${x.nextSequence}.`);
    }, 'Invoice settings saved');

  /* ---------- Bank accounts ---------- */
  const addBankAccount: FinanceContextValue['addBankAccount'] = (acc, from) =>
    change('banking', (s) => {
      if (!acc.displayName.trim()) return 'Enter an account name';
      if (acc.accountNumber && s.accounts.some((a) => a.accountNumber === acc.accountNumber)) return 'That account number is already added';
      if (from && !(from.amount > 0)) return 'Enter the top-up amount';
      const id = uid('acc');
      let next: AppState = { ...s, accounts: [...s.accounts, { ...acc, displayName: acc.displayName.trim(), openingBalance: cleanAmount(acc.openingBalance), balance: 0, id, seq: seqNow() }] };
      if (from) {
        const src = s.accounts.find((a) => a.id === from.accountId);
        if (!src) return 'Choose where the cash came from';
        next = addTxns(next, [
          { date: acc.asOfDate, companyId: src.companyId, type: 'Transfer', party: `${src.displayName} → ${acc.displayName.trim()}`, remarks: 'Opening cash', accountId: src.id, toAccountId: id, amount: cleanAmount(from.amount), transferMode: 'Cash withdrawal', utr: '' },
        ]);
      }
      return audit(next, 'Banking', 'Account added', `${acc.displayName.trim()} (${acc.type}).`);
    }, 'Account added');

  const updateBankAccount: FinanceContextValue['updateBankAccount'] = (id, patch) =>
    change('banking', (s) => {
      if (patch.displayName !== undefined && !patch.displayName.trim()) return 'Enter an account name';
      if (patch.accountNumber && s.accounts.some((a) => a.id !== id && a.accountNumber === patch.accountNumber)) return 'That account number is already added';
      return audit({ ...s, accounts: s.accounts.map((a) => (a.id === id ? { ...a, ...patch } : a)) }, 'Banking', 'Account updated', `${patch.displayName || accountName(s, id)}${patch.openingBalance !== undefined ? `, opening balance ${formatINR(patch.openingBalance)}` : ''}.`);
    }, 'Account saved');

  const deleteBankAccount = (id: string) =>
    change('banking', (s) => {
      if (s.transactions.some((t) => t.accountId === id || t.toAccountId === id)) return 'This account has entries, so it can only be archived';
      return audit({ ...s, accounts: s.accounts.filter((a) => a.id !== id) }, 'Banking', 'Account deleted', `${accountName(s, id)}.`);
    }, 'Account deleted', 'info');

  /* ---------- Borrow & lend ---------- */
  const createFacility: FinanceContextValue['createFacility'] = ({ attachmentName, attachmentId, ...i }) =>
    change('borrowLend', (s) => {
      if ((i.interestAmount || 0) < 0) return 'Interest can not be negative';
      if (!(i.principalAmount > 0)) return 'Enter an amount above zero';
      if (!isDate(i.disbursementDate)) return 'Enter a date';
      if (!i.accountId) return 'Choose an account';
      const inter = i.nature === 'Inter-Company';
      if (inter && (!i.toCompanyId || i.toCompanyId === i.companyId)) return 'Choose two different companies';
      if (inter && (!i.toAccountId || i.toAccountId === i.accountId)) return 'Choose two different accounts';
      if (!inter && !i.partyName.trim()) return 'Enter who this is with';
      const no = i.nature === 'Lending' && lendRefusal(s, i.partyName, i.companyId);
      if (no) return no;
      const id = uid('fac');
      const code = nextCode(s.facilities.map((f) => f.code), 'BL-', 3);
      const type = i.nature === 'Borrowing' ? 'Borrow' : i.nature === 'Lending' ? 'Lend' : 'Inter-Company';
      const f: BorrowLendFacility = { ...i, id, code, settledAmount: 0, status: 'Active', events: [], seq: seqNow(), maturityDate: i.maturityDate || addMonths(i.disbursementDate, i.tenureMonths) };
      const [base, folderId] = inter ? [s, undefined] : withFolder(s, i.partyName, i.companyId);
      const next = addTxns({ ...base, facilities: [f, ...s.facilities] }, [
        { date: i.disbursementDate, companyId: i.companyId, type, party: i.partyName.trim(), folderId, remarks: `${code} — ${i.purpose.trim() || `${i.nature} started`}`, accountId: i.accountId, toAccountId: inter ? i.toAccountId : undefined, amount: cleanAmount(i.principalAmount), utr: i.utr.trim(), facilityId: id, facilityAction: 'create', attachmentName, attachmentId },
      ]);
      return audit(next, 'Borrow & Lend', `${i.nature} added`, `${code} with ${i.partyName.trim()}, ${formatINR(i.principalAmount)}.`);
    }, 'Saved and balance updated');

  const recordFacilityEvent: FinanceContextValue['recordFacilityEvent'] = (i) =>
    change('borrowLend', (s) => {
      const f = s.facilities.find((x) => x.id === i.facilityId);
      if (!f) return 'That record no longer exists';
      const amount = cleanAmount(i.amount);
      if (!(amount > 0)) return 'Enter an amount above zero';
      if (!isDate(i.date)) return 'Enter a date';
      const left = loanLeft(f);
      if (amount > left + 0.005) return `${f.code} has only ${formatINR(left)} left. If the rest is interest, add it with Edit first.`;
      const inter = f.nature === 'Inter-Company';
      if (inter && (!i.toAccountId || i.toAccountId === i.accountId)) return 'Choose two different accounts';
      const label = f.nature === 'Borrowing' ? 'Repayment' : f.nature === 'Lending' ? 'Receipt' : 'Settlement';
      const [base, folderId] = inter ? [s, undefined] : withFolder(s, f.partyName, f.companyId);
      const next = addTxns(base, [
        {
          folderId,
          date: i.date,
          companyId: inter ? f.toCompanyId || f.companyId : f.companyId,
          type: f.nature === 'Borrowing' ? 'Borrow' : f.nature === 'Lending' ? 'Lend' : 'Inter-Company',
          party: f.partyName,
          remarks: `${f.code} ${label}${i.remarks.trim() ? ` — ${i.remarks.trim()}` : ''}`,
          accountId: i.accountId,
          toAccountId: inter ? i.toAccountId : undefined,
          amount,
          utr: i.utr.trim(),
          facilityId: f.id,
          facilityAction: 'event',
          attachmentName: i.attachmentName,
          attachmentId: i.attachmentId,
        },
      ]);
      const pref = f.nature === 'Borrowing' ? 'np-2' : 'np-3';
      return audit(notify(next, { category: 'Banking & Imports', title: `${f.code} ${label.toLowerCase()} of ${formatINR(amount)} recorded.`, targetPage: 'borrow-lend' }, pref), 'Borrow & Lend', `${label} recorded`, `${f.code} (${f.partyName}): ${formatINR(amount)}, ${formatINR(round2(left - amount))} left.`);
    }, 'Payment recorded');

  const updateFacility = (id: string, p: FacilityPatch) =>
    change('borrowLend', (s) => {
      const f = s.facilities.find((x) => x.id === id);
      if (!f) return 'That record no longer exists';
      const home = s.accounts.find((a) => a.id === p.accountId)?.companyId || f.companyId;
      // A lending made before the rule can still be corrected, but not moved to an employee.
      const no = f.nature === 'Lending' && (!same(p.partyName, f.partyName) || home !== f.companyId) && lendRefusal(s, p.partyName, home);
      if (no) return no;
      const [base, folderId] = f.nature === 'Inter-Company' ? [s, undefined] : withFolder(s, p.partyName, home);
      const next = editFacility(base, id, p, folderId);
      return typeof next === 'string' ? next : audit(next, 'Borrow & Lend', 'Record edited', `${f.code} (${f.partyName}): ${formatINR(f.principalAmount)} → ${formatINR(p.principalAmount)}.`);
    }, 'Changes saved and balance updated');

  const deleteFacility = (id: string) =>
    change('borrowLend', (s) => {
      const f = s.facilities.find((x) => x.id === id);
      if (!f) return s;
      return audit({ ...s, facilities: s.facilities.filter((x) => x.id !== id), transactions: s.transactions.filter((t) => t.facilityId !== id) }, 'Borrow & Lend', 'Record deleted', `${f.code} (${f.partyName}) and its entries.`);
    }, 'Deleted with its entries; balances updated', 'info');

  /* ---------- Employee loans ---------- */
  const createEmployeeLoan: FinanceContextValue['createEmployeeLoan'] = ({ alreadyDisbursed, alreadyRecoveredAmount, utr, attachmentName, attachmentId, ...i }) =>
    change('employeeLoans', (s) => {
      if (!i.employeeName.trim()) return 'Enter the employee name';
      if (!(i.principalAmount > 0)) return 'Enter an amount above zero';
      if (!isDate(i.disbursementDate)) return 'Enter a date';
      const before = alreadyDisbursed ? cleanAmount(alreadyRecoveredAmount || 0) : 0;
      if ((i.interestAmount || 0) < 0) return 'Interest can not be negative';
      if (before > i.principalAmount + (i.interestAmount || 0)) return 'Recovered amount is more than the loan';
      if (!alreadyDisbursed && !i.disbursementAccountId) return 'Choose the account the loan is paid from';
      const id = uid('emp');
      const code = nextCode(s.employeeLoans.map((l) => l.code), 'LN-', 3);
      const loan: EmployeeLoan = { ...i, id, code, employeeName: i.employeeName.trim(), openingRecovered: before, recoveredAmount: 0, status: 'Active', events: [], seq: seqNow() };
      const [base, folderId] = withFolder(s, loan.employeeName, i.companyId, 'employee');
      let next: AppState = { ...base, employeeLoans: [loan, ...s.employeeLoans] };
      if (!alreadyDisbursed)
        next = addTxns(next, [
          { date: i.disbursementDate, companyId: i.companyId, type: 'Employee Loan', party: loan.employeeName, folderId, remarks: `${code} — Loan disbursed${i.purpose.trim() ? ` (${i.purpose.trim()})` : ''}`, accountId: i.disbursementAccountId, amount: cleanAmount(i.principalAmount), loanId: id, loanAction: 'disburse', utr: utr?.trim() || `LOAN-${code}`, attachmentName, attachmentId },
        ]);
      return audit(next, 'Employee Loans', 'Loan added', `${code} for ${loan.employeeName}, ${formatINR(i.principalAmount)}.`);
    }, 'Loan added');

  const recordEmployeeLoanRecovery: FinanceContextValue['recordEmployeeLoanRecovery'] = (i) =>
    change('employeeLoans', (s) => {
      const l = s.employeeLoans.find((x) => x.id === i.loanId);
      if (!l) return 'That loan no longer exists';
      if (!(i.amount > 0)) return 'Enter an amount above zero';
      if (!isDate(i.date)) return 'Enter a date';
      if (!i.accountId) return 'Choose an account';
      const left = loanLeft(l);
      if (i.amount > left + 0.005) return `${l.code} has only ${formatINR(left)} left to recover`;
      const [base, folderId] = withFolder(s, l.employeeName, l.companyId, 'employee');
      const next = addTxns(base, [
        { date: i.date, companyId: l.companyId, type: 'Employee Loan', party: l.employeeName, folderId, remarks: i.remarks.trim() || `${l.code} — EMI #${l.events.length + 1} recovered`, accountId: i.accountId, amount: cleanAmount(i.amount), loanId: l.id, loanAction: 'recovery', channel: i.channel, utr: i.utr.trim(), attachmentName: i.attachmentName, attachmentId: i.attachmentId },
      ]);
      return audit(notify(next, { category: 'Banking & Imports', title: `${formatINR(i.amount)} recovered from ${l.employeeName} (${l.code}).`, targetPage: 'employee-loans' }, 'np-1'), 'Employee Loans', 'Recovery recorded', `${formatINR(i.amount)} from ${l.employeeName} (${l.code}).`);
    }, `Recovery of ${formatINR(i.amount)} recorded`);

  const updateEmployeeLoan = (id: string, p: LoanPatch) =>
    change('employeeLoans', (s) => {
      const l = s.employeeLoans.find((x) => x.id === id);
      if (!l) return 'That loan no longer exists';
      const [base, folderId] = withFolder(s, p.employeeName, s.accounts.find((a) => a.id === p.disbursementAccountId)?.companyId || l.companyId, 'employee');
      const next = editLoan(base, id, p, folderId);
      return typeof next === 'string' ? next : audit(next, 'Employee Loans', 'Loan edited', `${l.code} (${l.employeeName}): ${formatINR(l.principalAmount)} → ${formatINR(p.principalAmount)}.`);
    }, 'Changes saved and balance updated');

  const deleteEmployeeLoan = (id: string) =>
    change('employeeLoans', (s) => {
      const l = s.employeeLoans.find((x) => x.id === id);
      if (!l) return s;
      return audit({ ...s, employeeLoans: s.employeeLoans.filter((x) => x.id !== id), transactions: s.transactions.filter((t) => t.loanId !== id) }, 'Employee Loans', 'Loan deleted', `${l.code} (${l.employeeName}) and its entries.`);
    }, 'Loan deleted with its entries; balances updated', 'info');

  /* ---------- Partner withdrawals ---------- */
  const withdrawalTxn = (s: AppState, w: AppState['withdrawals'][number]): NewTxn => ({
    date: w.date,
    companyId: w.companyId,
    type: 'Partner Withdraw',
    party: s.partners.find((p) => p.id === w.partnerId)?.name || 'Partner',
    remarks: w.remarks,
    accountId: w.accountId,
    amount: w.amount,
    partnerId: w.partnerId,
    withdrawalId: w.id,
    utr: w.utr,
  });

  const recordWithdrawal: FinanceContextValue['recordWithdrawal'] = (i) => {
    let held = false;
    return change('withdrawals', (s) => {
      const p = s.partners.find((x) => x.id === i.partnerId);
      if (!p) return 'Choose a partner';
      const no = drawRefusal(s, p);
      if (no) return no;
      if (!(i.amount > 0)) return 'Enter an amount above zero';
      if (!isDate(i.date)) return 'Enter a date';
      if (!i.accountId) return 'Choose an account';
      const policy = s.withdrawalPolicy;
      const limit = p.monthlyLimit || policy.globalMonthlyLimit;
      const taken = s.withdrawals.filter((w) => w.partnerId === p.id && w.status === 'Completed' && w.date.startsWith(i.date.slice(0, 7))).reduce((n, w) => n + w.amount, 0);
      const total = taken + i.amount;
      const over = limit > 0 && total > limit;
      held = over && (policy.pausePayoutOnOverLimit || policy.requireFounderApproval);
      const w = { ...i, id: uid('wd'), amount: cleanAmount(i.amount), utr: i.utr.trim(), remarks: i.remarks.trim() || i.withdrawalType, status: held ? ('Pending Approval' as const) : ('Completed' as const), seq: seqNow() };
      let next: AppState = { ...s, withdrawals: [w, ...s.withdrawals] };
      if (!held) next = addTxns(next, [withdrawalTxn(s, w)]);
      if (over && policy.overLimitAlertGate)
        next = notify(next, { category: 'Compliance', title: `${p.name} would pass the ${formatINR(limit)} monthly limit${held ? '; payment held for approval' : ''}.`, targetPage: 'withdrawals' }, 'np-4');
      else if (!over && limit > 0 && policy.nearLimitAlert80 && total >= limit * 0.8)
        next = notify(next, { category: 'Compliance', title: `${p.name} has used ${Math.round((total / limit) * 100)}% of the monthly limit.`, targetPage: 'withdrawals' }, 'np-4');
      return audit(next, 'Withdrawals', held ? 'Withdrawal held' : 'Withdrawal paid', `${p.name} ${formatINR(i.amount)} (${i.withdrawalType}).`);
    }, () => (held ? 'Over the monthly limit: held for approval, no money moved' : `Withdrawal of ${formatINR(i.amount)} recorded`));
  };

  const decide = (id: string, approve: boolean) => {
    if (!can('settings')) {
      pushToast('Only a Founder / Admin can approve or reject withdrawals', 'error');
      return false;
    }
    return change('withdrawals', (s) => {
      const w = s.withdrawals.find((x) => x.id === id);
      if (!w || w.status !== 'Pending Approval') return 'Someone has already decided this request';
      const p = s.partners.find((x) => x.id === w.partnerId);
      const no = approve && p && drawRefusal(s, p);
      if (no) return no;
      const done = { ...w, status: approve ? ('Completed' as const) : ('Rejected' as const), decidedBy: s.currentUser.name };
      const next: AppState = { ...s, withdrawals: s.withdrawals.map((x) => (x.id === id ? done : x)) };
      return audit(approve ? addTxns(next, [withdrawalTxn(s, w)]) : next, 'Withdrawals', approve ? 'Withdrawal approved' : 'Withdrawal rejected', `${s.partners.find((p) => p.id === w.partnerId)?.name || 'Partner'} ${formatINR(w.amount)}.`);
    }, approve ? 'Approved and paid' : 'Request rejected', approve ? 'success' : 'info');
  };

  const savePartner: FinanceContextValue['savePartner'] = (p, editing) => {
    const name = p.name.trim();
    const email = p.email.trim().toLowerCase();
    let invited = false;
    return change('settings', (s) => {
      if (!name) return 'Enter the partner name';
      if (!/^\S+@\S+\.\S+$/.test(email)) return 'Enter a valid email';
      const twin = s.partners.find((x) => x.id !== editing && (same(x.email, email) || (!editing && same(x.name, name) && !x.email)));
      // Someone who was removed comes back to their own record and history.
      const id = editing || (twin?.removed ? twin.id : undefined);
      if (twin && !twin.removed && !barredRole(s, twin)) return `${twin.name} is already a partner`;
      const known = member(s, p);
      if (known && known.role !== p.roleTitle) return `${known.name} is in the team as ${known.role}. Change the role in Settings, Users & Access`;
      const role = barredRole(s, p);
      if (role) return `${role} can not withdraw. Allow the role in Settings, Withdrawal Policy`;
      if (!(p.monthlyLimit >= 0)) return 'Enter a valid limit';
      const partners = id ? s.partners.map((x) => (x.id === id ? { ...x, ...p, name, email, removed: undefined } : x)) : [...s.partners, { ...p, name, email, id: uid('part'), seq: seqNow() }];
      const next = withLogin({ ...s, partners }, { ...p, email });
      invited = next.users !== s.users;
      return audit(next, 'Withdrawals', editing ? 'Partner updated' : 'Partner added', `${name} as ${p.roleTitle}, limit ${formatINR(p.monthlyLimit)} a month${invited ? `, signs in with ${email}` : ''}.`);
    }, () => (invited ? `Partner saved. ${name} can sign in here with ${email}` : 'Partner saved'));
  };
  /** Only for a partner who has no login. Anyone else goes with their access, in removeUser. */
  const deletePartner = (id: string) =>
    change('settings', (s) => {
      const p = s.partners.find((x) => x.id === id);
      if (!p) return s;
      if (member(s, p)) return 'Remove their access in Settings, Users & Access';
      const gone = (x: PartnerProfile) => x.id === id;
      if (hasWaiting(s, gone)) return 'Approve or reject their waiting withdrawal first';
      return audit(dropPartners(s, gone), 'Withdrawals', 'Partner removed', p.name);
    }, 'Partner removed', 'info');

  /* ---------- Folders & tags ---------- */
  const folderClash = (s: AppState, name: string, companyId: string, id?: string) => s.folders.some((f) => f.id !== id && f.companyId === companyId && same(f.name, name));
  const addFolder: FinanceContextValue['addFolder'] = (f, area = 'transactions') =>
    change(area, (s) => {
      if (!f.name.trim()) return 'Enter a folder name';
      if (folderClash(s, f.name, f.companyId)) return `"${f.name.trim()}" already exists in this company`;
      return audit({ ...s, folders: [...s.folders, { ...f, name: f.name.trim(), id: uid('fol'), seq: seqNow() }] }, 'Folders', 'Folder added', f.name.trim());
    }, 'Folder created');
  const updateFolder: FinanceContextValue['updateFolder'] = (id, patch) =>
    change('transactions', (s) => {
      if (patch.name !== undefined && !patch.name.trim()) return 'Enter a folder name';
      const old = s.folders.find((f) => f.id === id);
      if (!old) return 'That folder no longer exists';
      const companyId = patch.companyId || old.companyId;
      if (companyId !== old.companyId && folderInUse(s, old)) return 'This folder has entries, so its company can not change';
      if (folderClash(s, patch.name || old.name, companyId, id)) return `"${(patch.name || old.name).trim()}" already exists in this company`;
      const next = { ...s, folders: s.folders.map((f) => (f.id === id ? { ...f, ...patch } : f)) };
      const name = patch.name?.trim();
      // The name is what links a folder to its invoices and loans, so a rename reaches them too.
      const moved =
        name && name !== old.name
          ? {
              ...next,
              transactions: s.transactions.map((t) => (t.folderId === id && same(t.party, old.name) ? { ...t, party: name } : t)),
              invoices: s.invoices.map((i) => (i.companyId === old.companyId && same(i.client, old.name) ? { ...i, client: name } : i)),
              employeeLoans: s.employeeLoans.map((l) => (l.companyId === old.companyId && same(l.employeeName, old.name) ? { ...l, employeeName: name } : l)),
              facilities: s.facilities.map((x) => (x.nature !== 'Inter-Company' && x.companyId === old.companyId && same(x.partyName, old.name) ? { ...x, partyName: name } : x)),
            }
          : next;
      return audit(moved, 'Folders', 'Folder updated', name || old.name);
    }, 'Folder saved');
  const deleteFolder = (id: string) =>
    change('transactions', (s) => {
      const f = s.folders.find((x) => x.id === id);
      // The link to the employee is what says who owes whom.
      if (f && isStaff(s, f) && entriesOf(s.transactions, id).some((t) => t.staffPay || t.paidById || t.claimId)) return `${f.name} has pay or company purchases recorded. Mark them as left instead, so the record stays.`;
      return audit(
        { ...s, folders: s.folders.filter((f) => f.id !== id), transactions: s.transactions.map((t) => (t.folderId === id ? { ...t, folderId: undefined } : t)) },
        'Folders',
        'Folder deleted',
        f?.name || ''
      );
    }, 'Folder deleted; its entries are kept', 'info');
  const addTag = (tag: Omit<TagItem, 'id'>) =>
    change('transactions', (s) => {
      if (!tag.name.trim()) return 'Enter a tag name';
      if (s.tags.some((t) => t.name.toLowerCase() === tag.name.trim().toLowerCase())) return `"${tag.name.trim()}" already exists`;
      return audit({ ...s, tags: [...s.tags, { ...tag, name: tag.name.trim(), id: uid('tag'), seq: seqNow() }] }, 'Folders', 'Tag added', tag.name.trim());
    }, 'Tag created');
  const updateTag: FinanceContextValue['updateTag'] = (id, patch) =>
    change('transactions', (s) => {
      if (patch.name !== undefined && !patch.name.trim()) return 'Enter a tag name';
      if (patch.name && s.tags.some((t) => t.id !== id && t.name.toLowerCase() === patch.name!.trim().toLowerCase())) return 'That tag already exists';
      return audit({ ...s, tags: s.tags.map((t) => (t.id === id ? { ...t, ...patch } : t)) }, 'Folders', 'Tag updated', patch.name || '');
    }, 'Tag saved');
  const toggleTagStatus = (id: string) => change('transactions', (s) => ({ ...s, tags: s.tags.map((t) => (t.id === id ? { ...t, active: !t.active } : t)) }));
  const deleteTag = (id: string) =>
    change('transactions', (s) => {
      if (s.folders.some((f) => f.tagId === id)) return 'Folders use this tag. Move them first, or turn the tag off.';
      return audit({ ...s, tags: s.tags.filter((t) => t.id !== id) }, 'Folders', 'Tag deleted', s.tags.find((t) => t.id === id)?.name || '');
    }, 'Tag deleted', 'info');

  /* ---------- Settings ---------- */
  const updateOrganization = (patch: Partial<OrganizationSettings>) =>
    change('settings', (s) => {
      if (patch.usdInrRate !== undefined && !(patch.usdInrRate > 0)) return 'Enter a valid dollar rate';
      if (patch.orgName !== undefined && !patch.orgName.trim()) return 'Enter the organization name';
      return audit({ ...s, organization: { ...s.organization, ...patch } }, 'Settings', 'Organization updated', Object.keys(patch).length === 1 && patch.usdInrRate ? `Dollar rate set to ₹${patch.usdInrRate}.` : 'Organization details changed.');
    }, 'Organization saved');
  const addCompany = (c: Omit<Company, 'id'>) =>
    change('settings', (s) => {
      if (!c.name.trim()) return 'Enter the company name';
      if (s.companies.some((x) => (c.gstin && x.gstin === c.gstin) || x.name.toLowerCase() === c.name.trim().toLowerCase())) return 'That company is already added';
      return audit({ ...s, companies: [...s.companies, { ...c, id: uid('comp'), seq: seqNow() }] }, 'Settings', 'Company added', c.name.trim());
    }, 'Company added');
  const updateCompany: FinanceContextValue['updateCompany'] = (id, patch) =>
    change('settings', (s) => {
      if (patch.name !== undefined && !patch.name.trim()) return 'Enter the company name';
      return audit({ ...s, companies: s.companies.map((c) => (c.id === id ? { ...c, ...patch } : c)) }, 'Settings', 'Company updated', patch.name || s.companies.find((c) => c.id === id)?.name || '');
    }, 'Company saved');
  const deleteCompany = (id: string) =>
    change('settings', (s) => {
      if (s.companies.length === 1) return 'A workspace needs at least one company';
      const used = [s.accounts, s.transactions, s.invoices, s.facilities, s.employeeLoans, s.withdrawals, s.folders].some((rows) => (rows as Array<{ companyId: string }>).some((r) => r.companyId === id)) || s.facilities.some((f) => f.toCompanyId === id);
      if (used) return 'This company has accounts or entries, so it can not be deleted';
      return audit({ ...s, companies: s.companies.filter((c) => c.id !== id) }, 'Settings', 'Company deleted', s.companies.find((c) => c.id === id)?.name || '');
    }, 'Company deleted', 'info');
  const updateLoanPolicy = (p: LoanPolicy) =>
    change('settings', (s) => audit({ ...s, loanPolicy: p }, 'Settings', 'Loan policy updated', p.employeeLoanOnly ? 'Employees get an Employee Loan only.' : 'Employees can be given an Employee Loan or a lending.'), 'Loan policy saved');
  const updateWithdrawalPolicy = (p: WithdrawalPolicy, picks: Record<string, boolean> = {}) =>
    change('settings', (s) => {
      if (!(p.globalMonthlyLimit > 0)) return 'Enter a monthly limit above zero';
      // Partners who were on the old standard limit follow the new one; individual limits stay.
      const partners = s.partners.map((x) => (x.monthlyLimit === s.withdrawalPolicy.globalMonthlyLimit ? { ...x, monthlyLimit: p.globalMonthlyLimit, annualLimit: p.globalMonthlyLimit * 12 } : x));
      const roles = s.roles.map((r) => (r.id !== ADMIN_ROLE_ID && r.id in picks && picks[r.id] !== r.permissions.withdrawals ? { ...r, permissions: { ...r.permissions, withdrawals: picks[r.id] } } : r));
      const allowed = roles.filter((r) => r.permissions.withdrawals).map((r) => r.name).join(', ');
      return audit(withRolePartners(s, { ...s, withdrawalPolicy: p, partners, roles }), 'Settings', 'Withdrawal policy updated', `Standard limit ${formatINR(p.globalMonthlyLimit)} a month. Roles that can withdraw: ${allowed}.`);
    }, 'Withdrawal policy saved');

  const lastAdmin = (s: AppState, id: string) => {
    const admins = s.users.filter((u) => s.roles.find((r) => r.name === u.role)?.permissions.settings);
    return admins.length === 1 && admins[0].id === id;
  };
  const inviteUser: FinanceContextValue['inviteUser'] = (u) =>
    change('settings', (s) => {
      if (!u.name.trim() || !/^\S+@\S+\.\S+$/.test(u.email.trim())) return 'Enter a name and a valid email';
      if (s.users.some((x) => x.email.toLowerCase() === u.email.trim().toLowerCase())) return 'That email is already in the team';
      return audit(withPartner({ ...s, users: [...s.users, { ...u, name: u.name.trim(), email: u.email.trim().toLowerCase(), id: uid('usr'), status: 'Invited', twoFactorEnabled: false, seq: seqNow() }] }, u.email), 'Settings', 'Person added', `${u.name.trim()} as ${u.role}.`);
    }, 'Person added. They can sign in here with this email.');
  const updateUser: FinanceContextValue['updateUser'] = (id, patch) =>
    change('settings', (s) => {
      if (patch.role && lastAdmin(s, id) && !s.roles.find((r) => r.name === patch.role)?.permissions.settings) return 'At least one person must keep settings access';
      const next = { ...s, users: s.users.map((u) => (u.id === id ? { ...u, ...patch } : u)) };
      const was = s.users.find((u) => u.id === id);
      return audit(was && patch.role && patch.role !== was.role ? withPartner(next, was.email) : next, 'Settings', 'Person updated', s.users.find((u) => u.id === id)?.name || '');
    }, 'Person saved');
  const removeUser = (id: string) =>
    change('settings', (s) => {
      if (id === s.currentUser.id) return 'You can not remove yourself';
      if (lastAdmin(s, id)) return 'At least one person must keep settings access';
      const gone = (p: PartnerProfile) => member(s, p)?.id === id;
      if (hasWaiting(s, gone)) return 'Approve or reject their waiting withdrawal first';
      return audit({ ...dropPartners(s, gone), users: s.users.filter((u) => u.id !== id) }, 'Settings', 'Person removed', s.users.find((u) => u.id === id)?.name || '');
    }, 'Person removed', 'info');
  const toggleRolePermission = (roleId: string, key: PermissionKey) =>
    change('settings', (s) => {
      if (roleId === ADMIN_ROLE_ID) return 'Founder / Admin always has full access';
      return audit(withRolePartners(s, { ...s, roles: s.roles.map((r) => (r.id === roleId ? { ...r, permissions: { ...r.permissions, [key]: !r.permissions[key] } } : r)) }), 'Settings', 'Role changed', `${s.roles.find((r) => r.id === roleId)?.name}: ${AREA_LABEL[key]}.`);
    });
  const addRole: FinanceContextValue['addRole'] = (name, description, copyFrom) =>
    change('settings', (s) => {
      if (!name.trim()) return 'Enter a role name';
      if (s.roles.some((r) => r.name.toLowerCase() === name.trim().toLowerCase())) return 'That role already exists';
      const base = s.roles.find((r) => r.id === copyFrom) || s.roles[s.roles.length - 1];
      return audit({ ...s, roles: [...s.roles, { id: uid('role'), name: name.trim(), description: description.trim(), permissions: { ...base.permissions }, seq: seqNow() }] }, 'Settings', 'Role added', name.trim());
    }, 'Role added');
  const deleteRole = (id: string) =>
    change('settings', (s) => {
      const r = s.roles.find((x) => x.id === id);
      if (!r) return s;
      if (id === ADMIN_ROLE_ID) return 'Founder / Admin can not be deleted';
      if (s.users.some((u) => u.role === r.name)) return 'People still have this role. Change their role first.';
      if (s.partners.some((p) => !p.removed && roleOf(s, p) === r.name)) return 'A partner still has this role. Change their role first.';
      return audit({ ...s, roles: s.roles.filter((x) => x.id !== id) }, 'Settings', 'Role deleted', r.name);
    }, 'Role deleted', 'info');
  const toggleNotificationPref = (id: string, channel: 'web' | 'email') =>
    change(null, (s) => ({ ...s, notificationPreferences: s.notificationPreferences.map((p) => (p.id === id ? { ...p, [channel]: !p[channel] } : p)) }));

  /* ---------- Notifications: stored events plus reminders worked out live ---------- */
  const notifications = useMemo(() => {
    const live = liveAlerts(state);
    const stored = new Map(state.notifications.map((n) => [n.id, n]));
    return [
      ...live.map((n) => ({ ...n, read: Boolean(stored.get(n.id)?.read) })),
      ...state.notifications.filter((n) => !n.id.startsWith('live-')),
    ].sort((a, b) => Number(a.read) - Number(b.read) || b.at.localeCompare(a.at));
  }, [state]);

  const markRead = (ids: string[]) => {
    if (readOnly.current || !ids.length) return;
    change(null, (s) => {
      const byId = new Map(s.notifications.map((n) => [n.id, n]));
      const live = new Set(liveAlerts(s).map((n) => n.id));
      for (const n of notifications) if (ids.includes(n.id)) byId.set(n.id, { ...n, read: true });
      return { ...s, notifications: [...byId.values()].filter((n) => !n.id.startsWith('live-') || live.has(n.id)) };
    });
  };

  // Rules always work on the full books; only what is put on screen is held back.
  const seesPay = Boolean(state.roles.find((r) => r.name === state.currentUser.role)?.permissions.employeeLoans);
  const shown = useMemo(() => (seesPay ? state : hidePay(state)), [state, seesPay]);

  return (
    <FinanceContext.Provider
      value={{
        state: shown,
        phase,
        sync,
        slowConnect,
        storageBlocked,
        useThisDeviceOnly,
        retrySync: () => cloud.current?.retry(),
        can,
        isAdmin: can('settings'),
        notifications,
        lastSyncedAt,
        here,
        goTo,
        goBack,
        showList,
        toasts,
        pushToast,
        dismissToast,
        setAuthScreen: (authScreen) => setDevice({ authScreen }),
        setSelectedCompanyId: (companyId) => setDevice({ companyId }),
        signInUser,
        savePassword,
        createWorkspace,
        loadSampleData,
        updateCurrentUser,
        addExpenses,
        paySalaries,
        addStaffPay,
        payBack,
        setSalary,
        removeSalaryStep,
        addIncome,
        addTransfer,
        categorizeTransaction,
        uncategorizeTransaction,
        reclassifyTransaction,
        updateTransaction,
        deleteTransactions,
        importStatementRows,
        createInvoice,
        updateInvoice,
        deleteInvoice,
        addPaymentLink,
        removePaymentLink,
        recordInvoicePayment,
        updateInvoiceSettings,
        addBankAccount,
        updateBankAccount,
        deleteBankAccount,
        createFacility,
        recordFacilityEvent,
        updateFacility,
        deleteFacility,
        createEmployeeLoan,
        recordEmployeeLoanRecovery,
        updateEmployeeLoan,
        deleteEmployeeLoan,
        recordWithdrawal,
        approveWithdrawal: (id) => decide(id, true),
        rejectWithdrawal: (id) => decide(id, false),
        savePartner,
        deletePartner,
        addFolder,
        updateFolder,
        saveSub,
        removeSub,
        deleteFolder,
        addTag,
        updateTag,
        toggleTagStatus,
        deleteTag,
        updateOrganization,
        addCompany,
        updateCompany,
        deleteCompany,
        updateLoanPolicy,
        updateWithdrawalPolicy,
        inviteUser,
        updateUser,
        removeUser,
        toggleRolePermission,
        addRole,
        deleteRole,
        toggleNotificationPref,
        markNotificationRead: (id) => markRead([id]),
        markAllNotificationsRead: () => markRead(notifications.filter((n) => !n.read).map((n) => n.id)),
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
