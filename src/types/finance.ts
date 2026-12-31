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
  | 'settings'
  | 'profile';

export type AuthScreen =
  | 'app'
  | 'login'
  | 'signup'
  | 'forgot-password'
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
  /** Money given back to an employee for something they bought for the company. The expense was counted when they bought it. */
  | 'Reimbursement'
  | 'Partner Withdraw';

/** What a payment to an employee was for. All of these are expenses. */
export type StaffPay = 'Salary' | 'Bonus' | 'Compensation';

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
  /** Rupees per US dollar, used to value open USD invoices everywhere in the app. */
  usdInrRate: number;
  /** Set once every name already in the books has a folder. */
  foldersLinked?: boolean;
  /** Set once shared folders have been split by company. */
  foldersPerCompany?: boolean;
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
  address?: string;
  seq?: number;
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
  /** Balance (or card utilisation) on asOfDate, before any recorded transaction. This is what is stored. */
  openingBalance: number;
  /** Derived: openingBalance plus every recorded transaction. Never stored. */
  balance: number;
  asOfDate: string;
  archived?: boolean;
  seq?: number;
}

export interface Transaction {
  id: string;
  txnCode: string;
  date: string; // YYYY-MM-DD
  companyId: string;
  type: TransactionType;
  party: string;
  folderId?: string;
  /** Expense in an employee's folder only: a subfolder added by name. The usual ones follow from the kind of entry. */
  subId?: string;
  remarks: string;
  accountId: string;
  toAccountId?: string;
  amount: number; // positive INR that moved through the account (after TDS)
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
  channel?: string;
  facilityId?: string;
  facilityEventId?: string;
  facilityAction?: 'create' | 'event';
  /** Part of amount that is interest rather than principal (loans of any kind). Worked out by derive() when the loan has an agreed interest. */
  interestComponent?: number;
  partnerId?: string;
  withdrawalId?: string;
  staffPay?: StaffPay;
  /** The month a salary is for, or the one an EMI was cut from: YYYY-MM. */
  staffMonth?: string;
  /** Entries saved together as one salary payment: the salary, the EMI kept back and what was given back. */
  payId?: string;
  /** Expense only: folder of the employee who paid from their own money. The entry then has no account. */
  paidById?: string;
  approvedBy?: string;
  /** Reimbursement only: the expense it pays back. */
  claimId?: string;
  incomplete?: boolean;
  updatedBy: string;
  attachmentName?: string;
  attachmentId?: string;
  importKey?: string;
  /** Set on a categorized bank line: what the bank said, so the category can be taken back. */
  bank?: { accountId: string; dir: 'in' | 'out' };
  /** Category chosen for a line that is still incomplete. */
  draftKind?: string;
  /** The other bank's line for the same transfer, counted once with this one. */
  mirror?: Transaction;
  seq?: number;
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
  clientGstin?: string;
  clientAddress?: string;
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
  attachmentId?: string;
  seq?: number;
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
  settledAmount: number; // derived: principal only
  /** All the interest agreed for this loan. Unset on older records, where interest was entered with each payment. */
  interestAmount?: number;
  interestRate: number;
  tenureMonths: number;
  installmentAmount: number;
  /** Day of the month an EMI falls due. */
  dueDay?: number;
  disbursementDate: string;
  maturityDate: string;
  utr: string;
  purpose: string;
  status: 'Active' | 'Settled'; // derived
  events: BorrowLendEvent[]; // derived
  seq?: number;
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
  /** Recovered before the loan was entered here. */
  openingRecovered: number;
  recoveredAmount: number; // derived
  /** All the interest agreed for this loan. */
  interestAmount?: number;
  interestRate: number;
  tenureMonths: number;
  installmentAmount: number;
  recoveryMode: string;
  disbursementAccountId: string;
  disbursementDate: string;
  /** First month an EMI is cut from the salary: YYYY-MM. Unset: the month after the loan was given. */
  deductFrom?: string;
  expectedClosureDate: string;
  purpose: string;
  status: 'Active' | 'Closed'; // derived
  events: EmployeeLoanEvent[]; // derived
  seq?: number;
}

export interface PartnerProfile {
  id: string;
  name: string;
  email: string;
  roleTitle: string;
  monthlyLimit: number;
  annualLimit: number;
  isCurrentUser?: boolean;
  /** Taken off the partner list. The record stays only to name their old withdrawals. */
  removed?: boolean;
  seq?: number;
}

export interface LoanPolicy {
  /** Employees get an Employee Loan only; lending to them in Borrow & Lend is refused. */
  employeeLoanOnly: boolean;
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
  decidedBy?: string;
  seq?: number;
}

export interface TagItem {
  id: string;
  name: string;
  description: string;
  color: 'blue' | 'green' | 'amber' | 'purple' | 'rose';
  active: boolean;
  seq?: number;
}

export interface FolderItem {
  id: string;
  name: string;
  tagId: string;
  description: string;
  companyId: string;
  /** Employees: the monthly salary and every change to it. */
  salaries?: SalaryStep[];
  /** Employees: they no longer work here. Their record stays. */
  left?: boolean;
  /** Employees: subfolders added by name, next to Salary, Loan and the other usual ones. */
  subs?: SubFolder[];
  seq?: number;
}

export interface SubFolder {
  id: string;
  name: string;
}

export interface SalaryStep {
  /** First month this salary is for: YYYY-MM. */
  from: string;
  amount: number;
  note?: string;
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
  defaultCompanyId?: string;
  seq?: number;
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
  seq?: number;
}

export interface NotificationItem {
  id: string;
  category: 'Invoices & Payments' | 'Banking & Imports' | 'Team & Access' | 'Compliance';
  title: string;
  at: string; // ISO time
  read: boolean;
  targetPage: PageId;
}

export interface AuditLogEntry {
  id: string;
  at: string; // ISO time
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
  seq?: number;
}

export interface AppState {
  authScreen: AuthScreen;
  /** Derived from users + the signed-in email. */
  currentUser: {
    id: string;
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
  loanPolicy: LoanPolicy;
  withdrawals: PartnerWithdrawal[];
  tags: TagItem[];
  folders: FolderItem[];
  users: UserItem[];
  roles: RolePermissionMatrix[];
  notifications: NotificationItem[];
  notificationPreferences: NotificationPreference[];
  auditLogs: AuditLogEntry[];
}

/** Opens a page on one record, for links between screens. */
export type RecordPage = 'invoices' | 'borrow-lend' | 'employee-loans' | 'withdrawals' | 'folders';
