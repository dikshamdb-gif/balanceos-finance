export type PageId =
  | 'dashboard'
  | 'transactions'
  | 'invoices'
  | 'borrow-lend'
  | 'banking'
  | 'folders'
  | 'employee-loans'
  | 'withdrawals'
  | 'taxes'
  | 'settings';

export type AuthScreen =
  | 'app'
  | 'login'
  | 'login-2fa'
  | 'signup'
  | 'signup-verify'
  | 'forgot-password'
  | 'forgot-verify'
  | 'create-password'
  | 'onboarding-welcome'
  | 'onboarding-org'
  | 'onboarding-fy'
  | 'onboarding-complete';

export type TransactionType =
  | 'Income'
  | 'Expense'
  | 'Transfer'
  | 'Borrow'
  | 'Lend'
  | 'Inter-Company'
  | 'Employee Loan'
  | 'Partner Withdraw';

export interface OrganizationSettings {
  orgName: string;
  primaryCurrency: 'INR' | 'USD';
  financialYearCycle: string;
  booksBeginningFrom: string;
  numberingFormat: 'indian' | 'international';
  setupOrgDone: boolean;
  setupFyDone: boolean;
  setupTaxDone: boolean;
  showPrereqBanner: boolean;
}

export interface Company {
  id: string;
  name: string;
  legalName: string;
  entityType: string;
  pan: string;
  state: string;
  gstin: string;
  filingFrequency: 'Monthly' | 'Quarterly';
  tan?: string;
}

export type AccountType = 'Bank' | 'Cash' | 'Corporate Card';

export interface BankAccount {
  id: string;
  companyId: string;
  displayName: string;
  type: AccountType;
  bankName?: string;
  subType?: string;
  accountNumber?: string;
  ifsc?: string;
  holderName?: string;
  upiId?: string;
  custodian?: string;
  branchLocation?: string;
  cardIssuer?: string;
  last4?: string;
  creditLimit?: number;
  statementDueDay?: string;
  balance: number;
  asOfDate: string;
}

export interface Transaction {
  id: string;
  txnCode: string;
  date: string; // YYYY-MM-DD
  companyId: string;
  type: TransactionType;
  party: string;
  folderId?: string;
  remarks: string;
  accountId: string;
  toAccountId?: string;
  amount: number; // positive base INR amount
  currency?: 'INR' | 'USD';
  foreignAmount?: number;
  exchangeRate?: number;
  gstInclusive?: boolean;
  gstRate?: number;
  gstAmount?: number;
  tdsRate?: number;
  tdsAmount?: number;
  utr?: string;
  transferMode?: string;
  invoiceId?: string;
  loanId?: string;
  loanEventId?: string;
  loanAction?: 'disburse' | 'recovery';
  facilityId?: string;
  facilityEventId?: string;
  facilityAction?: 'create' | 'event';
  partnerId?: string;
  withdrawalId?: string;
  incomplete?: boolean;
  updatedBy: string;
  attachmentName?: string;
}

export interface InvoiceLineItem {
  id: string;
  description: string;
  amount: number;
}

export interface InvoicePaymentLink {
  id: string;
  url: string;
  addedDate: string;
  validForDays: number;
  status: 'Active' | 'Expired';
}

export type InvoiceStatus = 'Paid' | 'Partially Paid' | 'Pending' | 'Overdue';

export interface Invoice {
  id: string;
  invoiceNo: string;
  companyId: string;
  date: string;
  dueDate: string;
  client: string;
  currency: 'INR' | 'USD';
  gstEnabled: boolean;
  gstRate: number;
  tdsEnabled: boolean;
  tdsRate: number;
  lineItems: InvoiceLineItem[];
  subtotal: number;
  gstAmount: number;
  tdsAmount: number;
  totalAmount: number; // in invoice currency
  paidAmount: number; // in invoice currency
  status: InvoiceStatus;
  paymentLinks: InvoicePaymentLink[];
  notes?: string;
  attachmentName?: string;
}

export interface InvoiceSettings {
  prefix: string;
  nextSequence: number;
  defaultPaymentTermsDays: number;
}

export type BorrowLendNature = 'Borrowing' | 'Lending' | 'Inter-Company';

export interface BorrowLendEvent {
  id: string;
  date: string;
  amount: number;
  interestComponent: number;
  accountId: string;
  toAccountId?: string;
  utr: string;
  remarks: string;
  kind: 'Disbursement' | 'Repayment' | 'Receipt' | 'Transfer' | 'Settlement';
}

export interface BorrowLendFacility {
  id: string;
  code: string; // BL-001
  nature: BorrowLendNature;
  companyId: string;
  toCompanyId?: string;
  partyName: string;
  contactPhone?: string;
  accountId: string;
  toAccountId?: string;
  principalAmount: number;
  settledAmount: number;
  interestRate: number;
  tenureMonths: number;
  installmentAmount: number;
  disbursementDate: string;
  maturityDate: string;
  utr: string;
  purpose: string;
  status: 'Active' | 'Settled';
  events: BorrowLendEvent[];
}

export interface EmployeeLoanEvent {
  id: string;
  date: string;
  amount: number;
  channel: string;
  accountId: string;
  utr: string;
  remarks: string;
}

export interface EmployeeLoan {
  id: string;
  code: string; // LN-001
  companyId: string;
  employeeName: string;
  department: string;
  principalAmount: number;
  recoveredAmount: number;
  interestRate: number;
  tenureMonths: number;
  installmentAmount: number;
  recoveryMode: string;
  disbursementAccountId: string;
  disbursementDate: string;
  expectedClosureDate: string;
  purpose: string;
  status: 'Active' | 'Closed';
  events: EmployeeLoanEvent[];
}

export interface PartnerProfile {
  id: string;
  name: string;
  email: string;
  roleTitle: string;
  monthlyLimit: number;
  annualLimit: number;
  isCurrentUser?: boolean;
}

export interface WithdrawalPolicy {
  globalMonthlyLimit: number;
  overLimitAlertGate: boolean;
  requireFounderApproval: boolean;
  pausePayoutOnOverLimit: boolean;
  nearLimitAlert80: boolean;
}

export interface PartnerWithdrawal {
  id: string;
  partnerId: string;
  companyId: string;
  date: string;
  amount: number;
  withdrawalType: string;
  accountId: string;
  utr: string;
  remarks: string;
  status: 'Completed' | 'Pending Approval' | 'Rejected';
}

export interface TagItem {
  id: string;
  name: string;
  description: string;
  color: 'blue' | 'green' | 'amber' | 'purple' | 'rose';
  active: boolean;
}

export interface FolderItem {
  id: string;
  name: string;
  tagId: string;
  description: string;
  companyId: string;
}

export interface UserItem {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: string;
  companyScope: string;
  status: 'Active' | 'Invited';
  twoFactorEnabled: boolean;
}

export interface RolePermissionMatrix {
  id: string;
  name: string;
  description: string;
  permissions: {
    dashboard: boolean;
    transactions: boolean;
    invoices: boolean;
    banking: boolean;
    borrowLend: boolean;
    employeeLoans: boolean;
    withdrawals: boolean;
    taxes: boolean;
    settings: boolean;
  };
}

export interface NotificationItem {
  id: string;
  category: 'Invoices & Payments' | 'Banking & Imports' | 'Team & Access' | 'Compliance';
  title: string;
  timeAgo: string;
  read: boolean;
  targetPage: PageId;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  actor: string;
  module: string;
  action: string;
  details: string;
}

export interface NotificationPreference {
  id: string;
  label: string;
  description: string;
  web: boolean;
  email: boolean;
}

export interface AppState {
  authScreen: AuthScreen;
  currentUser: {
    name: string;
    email: string;
    phone: string;
    role: string;
    defaultCompanyId: string;
    twoFactorEnabled: boolean;
  };
  selectedCompanyId: string; // 'all' or company.id
  organization: OrganizationSettings;
  companies: Company[];
  accounts: BankAccount[];
  transactions: Transaction[];
  invoices: Invoice[];
  invoiceSettings: InvoiceSettings;
  facilities: BorrowLendFacility[];
  employeeLoans: EmployeeLoan[];
  partners: PartnerProfile[];
  withdrawalPolicy: WithdrawalPolicy;
  withdrawals: PartnerWithdrawal[];
  tags: TagItem[];
  folders: FolderItem[];
  users: UserItem[];
  roles: RolePermissionMatrix[];
  notifications: NotificationItem[];
  notificationPreferences: NotificationPreference[];
  auditLogs: AuditLogEntry[];
}
