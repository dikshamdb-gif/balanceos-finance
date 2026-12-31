/**
 * Sample workspace, written as a real ledger: every balance, invoice payment,
 * EMI and settlement comes from a transaction below. Opening balances are
 * worked back from the closing balances shown in the design, so nothing here
 * can disagree with anything else.
 */
import { EMPLOYEE_TAG, linkFolders } from '../lib/parties';
import type {
  AppState,
  BankAccount,
  BorrowLendFacility,
  Company,
  EmployeeLoan,
  FolderItem,
  Invoice,
  NotificationPreference,
  RolePermissionMatrix,
  TagItem,
  Transaction,
  UserItem,
} from '../types/finance';
import { derive, effectOn, gstInside } from '../lib/ledger';

const BOOKS_FROM = '2026-04-01';

const companies: Company[] = [
    {
      id: 'comp-1',
      seq: 1,
      name: 'MadBrains Technologies LLP',
      legalName: 'MadBrains Technologies LLP',
      entityType: 'Limited Liability Partnership (LLP)',
      pan: 'AABCM9876D',
      state: 'Karnataka',
      gstin: '29AABCM9876D1Z4',
      filingFrequency: 'Monthly',
      tan: 'BLRM12345E',
    },
    {
      id: 'comp-2',
      seq: 2,
      name: 'MadBrains Digital LLP',
      legalName: 'MadBrains Digital LLP',
      entityType: 'Limited Liability Partnership (LLP)',
      pan: 'AADFM4410K',
      state: 'Maharashtra',
      gstin: '27AADFM4410K1Z2',
      filingFrequency: 'Monthly',
      tan: 'MUMM44102A',
    },
    {
      id: 'comp-3',
      seq: 3,
      name: 'MadBrains Labs Pvt Ltd',
      legalName: 'MadBrains Labs Pvt Ltd',
      entityType: 'Private Limited (Pvt Ltd)',
      pan: 'AAACM7712L',
      state: 'Chandigarh',
      gstin: '04AAACM7712L1Z8',
      filingFrequency: 'Quarterly',
      tan: 'CHDM77120C',
    },
  ];

/** closing = balance after every entry below. */
const accounts: Array<Omit<BankAccount, 'balance' | 'openingBalance'> & { closing: number }> = [
    {
      id: 'acc-hdfc',
      seq: 1,
      companyId: 'comp-1',
      displayName: 'HDFC Current A/C',
      type: 'Bank',
      bankName: 'HDFC Bank',
      subType: 'Current Account',
      accountNumber: '50200048214821',
      ifsc: 'HDFC0000142',
      holderName: 'MadBrains Technologies LLP',
      upiId: 'madbrains@hdfcbank',
      closing: 2845900,
      asOfDate: BOOKS_FROM,
    },
    {
      id: 'acc-sbi',
      seq: 2,
      companyId: 'comp-2',
      displayName: 'SBI OD Account',
      type: 'Bank',
      bankName: 'State Bank of India',
      subType: 'Overdraft Account',
      accountNumber: '39100099109910',
      ifsc: 'SBIN0004120',
      holderName: 'MadBrains Digital LLP',
      closing: 1280420,
      asOfDate: BOOKS_FROM,
    },
    {
      id: 'acc-icici',
      seq: 3,
      companyId: 'comp-3',
      displayName: 'ICICI Business Savings',
      type: 'Bank',
      bankName: 'ICICI Bank',
      subType: 'Business Savings',
      accountNumber: '00410531043104',
      ifsc: 'ICIC0000201',
      holderName: 'MadBrains Labs Pvt Ltd',
      closing: 515550,
      asOfDate: BOOKS_FROM,
    },
    {
      id: 'acc-kotak',
      seq: 4,
      companyId: 'comp-1',
      displayName: 'Kotak Reserve A/C',
      type: 'Bank',
      bankName: 'Kotak Mahindra Bank',
      subType: 'Current Account',
      accountNumber: '941200887742',
      ifsc: 'KKBK0000421',
      holderName: 'MadBrains Technologies LLP',
      closing: 48450,
      asOfDate: BOOKS_FROM,
    },
    {
      id: 'acc-cash-blr',
      seq: 5,
      companyId: 'comp-1',
      displayName: 'Petty Cash — Bengaluru HQ',
      type: 'Cash',
      custodian: 'Priya Nair',
      branchLocation: 'Bengaluru HQ',
      closing: 40000,
      asOfDate: BOOKS_FROM,
    },
    {
      id: 'acc-cash-bom',
      seq: 6,
      companyId: 'comp-2',
      displayName: 'Petty Cash — Mumbai West',
      type: 'Cash',
      custodian: 'Kabir Kapoor',
      branchLocation: 'Mumbai West',
      closing: 18450,
      asOfDate: BOOKS_FROM,
    },
    {
      id: 'acc-card-icici',
      seq: 7,
      companyId: 'comp-1',
      displayName: 'ICICI Corp Card',
      type: 'Corporate Card',
      cardIssuer: 'ICICI Corporate Visa',
      last4: '8821',
      creditLimit: 500000,
      statementDueDay: '15th of every month',
      holderName: 'Arjun Mehta',
      closing: 165000,
      asOfDate: BOOKS_FROM,
    },
  ];

const tags: TagItem[] = [
    { id: 'tag-client', seq: 1, name: 'Client', description: 'Client retainer invoices & milestone receipts', color: 'green', active: true },
    { id: 'tag-payroll', seq: 2, name: 'Payrolls', description: 'Monthly engineering & design payroll', color: 'blue', active: true },
    { id: 'tag-ads', seq: 3, name: 'Performance Ads', description: 'Google Ads & Meta acquisition spend eligible for GST ITC', color: 'rose', active: true },
    { id: 'tag-saas', seq: 4, name: 'Subscription', description: 'Cloud infrastructure, SaaS tools & workspace licenses', color: 'purple', active: true },
    { id: 'tag-office', seq: 5, name: 'Office Utilities', description: 'Office lease, internet, travel & operations', color: 'amber', active: true },
    EMPLOYEE_TAG,
  ];

const employee = (id: string, seq: number, name: string, description: string, companyId: string, amount: number): FolderItem => ({ id, seq, name, tagId: EMPLOYEE_TAG.id, description, companyId, salaries: [{ from: '2026-04', amount }] });
const folders: FolderItem[] = [
    { id: 'fol-bbq', seq: 1, name: 'BBQ Nation', tagId: 'tag-client', description: 'Enterprise product retainer & analytics portal', companyId: 'comp-1' },
    { id: 'fol-mass', seq: 2, name: 'Massmetrics', tagId: 'tag-client', description: 'SaaS platform UI/UX & cloud engineering', companyId: 'comp-1' },
    { id: 'fol-reesrio', seq: 3, name: 'Reesrio', tagId: 'tag-client', description: 'Digital marketing & growth retainer', companyId: 'comp-2' },
    { id: 'fol-apex', seq: 4, name: 'Apex Tech Solutions Pvt Ltd', tagId: 'tag-client', description: 'Product engineering & design system retainer', companyId: 'comp-1' },
    { id: 'fol-vanguard', seq: 5, name: 'Vanguard Retail India', tagId: 'tag-client', description: 'Omnichannel checkout & mobile sprint', companyId: 'comp-1' },
    { id: 'fol-payroll', seq: 6, name: 'Engineering Payroll', tagId: 'tag-payroll', description: 'Monthly team salaries & statutory payouts', companyId: 'comp-1' },
    { id: 'fol-gads', seq: 7, name: 'Google Ads India', tagId: 'tag-ads', description: 'Performance acquisition & search campaigns', companyId: 'comp-2' },
    { id: 'fol-meta', seq: 8, name: 'Meta Ads', tagId: 'tag-ads', description: 'Q4 paid social & lead generation campaigns', companyId: 'comp-2' },
    { id: 'fol-aws', seq: 9, name: 'AWS India Cloud Services', tagId: 'tag-saas', description: 'Production cloud clusters & RDS instances', companyId: 'comp-1' },
    { id: 'fol-figma', seq: 10, name: 'Figma & Claude SaaS', tagId: 'tag-saas', description: 'Design & AI engineering team licenses', companyId: 'comp-3' },
    { id: 'fol-office', seq: 11, name: 'WeWork India', tagId: 'tag-office', description: 'WeWork lease, travel & Bengaluru HQ upkeep', companyId: 'comp-1' },
    { id: 'fol-travel', seq: 12, name: 'Travel & Client Visits', tagId: 'tag-office', description: 'Flights, hotels and client workshops', companyId: 'comp-1' },
    { id: 'fol-pantry', seq: 13, name: 'Office Pantry & Courier', tagId: 'tag-office', description: 'Tea, snacks and courier', companyId: 'comp-1' },
    { id: 'fol-cab', seq: 14, name: 'Local Conveyance', tagId: 'tag-office', description: 'Cab fares for client meetings', companyId: 'comp-2' },
    { id: 'fol-notion', seq: 15, name: 'Notion', tagId: 'tag-saas', description: 'Team notes and documents', companyId: 'comp-1' },
    employee('fol-rohan', 16, 'Rohan Verma', 'Senior Engineer', 'comp-1', 50000),
    employee('fol-ananya', 17, 'Ananya Deshmukh', 'Product Designer', 'comp-1', 65000),
    employee('fol-rahul', 18, 'Rahul Sharma', 'Growth Manager', 'comp-2', 60000),
    employee('fol-vikram', 19, 'Vikram Kulkarni', 'DevOps Engineer', 'comp-3', 55000),
  ];

const invoices: Invoice[] = [
    {
      id: 'inv-1042',
      invoiceNo: 'INV-2026-1042',
      companyId: 'comp-1',
      date: '2026-12-01',
      dueDate: '2026-12-15',
      client: 'Apex Tech Solutions Pvt Ltd',
      clientGstin: '29AAGCA5512P1ZK',
      clientAddress: '4th Floor, Prestige Tech Park, Bengaluru 560103',
      currency: 'INR' as const,
      gstEnabled: true,
      gstRate: 18,
      tdsEnabled: true,
      tdsRate: 10,
      lineItems: [
        { id: 'li-1', description: 'Product Engineering Retainer (Dec 2026)', amount: 150000 },
        { id: 'li-2', description: 'UI/UX Design System Upgrade', amount: 57627 },
      ],
      subtotal: 207627,
      gstAmount: 37373,
      tdsAmount: 20763,
      totalAmount: 245000,
      paidAmount: 0,
      status: 'Pending' as const,
      paymentLinks: [
        { id: 'pl-1', url: 'https://rzp.io/i/inv-1042', addedDate: '2026-12-01', validForDays: 30, status: 'Active' as const },
      ],
    },
    {
      id: 'inv-1039',
      invoiceNo: 'INV-2026-1039',
      companyId: 'comp-1',
      date: '2026-11-24',
      dueDate: '2026-12-30',
      client: 'Vanguard Retail India',
      clientGstin: '27AACCV8821Q1Z5',
      clientAddress: 'Lower Parel, Mumbai 400013',
      currency: 'INR' as const,
      gstEnabled: true,
      gstRate: 18,
      tdsEnabled: false,
      tdsRate: 0,
      lineItems: [
        { id: 'li-3', description: 'Omnichannel Checkout Architecture', amount: 350000 },
        { id: 'li-4', description: 'Mobile App Sprint 4', amount: 150000 },
      ],
      subtotal: 500000,
      gstAmount: 90000,
      tdsAmount: 0,
      totalAmount: 590000,
      paidAmount: 0,
      status: 'Pending' as const,
      paymentLinks: [
        { id: 'pl-2', url: 'https://rzp.io/i/inv-1039', addedDate: '2026-11-24', validForDays: 30, status: 'Active' as const },
      ],
    },
    {
      id: 'inv-1034',
      invoiceNo: 'INV-2026-1034',
      companyId: 'comp-2',
      date: '2026-11-05',
      dueDate: '2026-11-20',
      client: 'Zenith Logistics Corp',
      clientAddress: '1200 Harbor Blvd, Weehawken, NJ, USA',
      currency: 'USD' as const,
      gstEnabled: false,
      gstRate: 0,
      tdsEnabled: false,
      tdsRate: 0,
      lineItems: [
        { id: 'li-5', description: 'Fleet Telemetry API Consulting', amount: 1000 },
      ],
      subtotal: 1000,
      gstAmount: 0,
      tdsAmount: 0,
      totalAmount: 1000,
      paidAmount: 0,
      status: 'Pending' as const,
      paymentLinks: [
        { id: 'pl-3', url: 'https://rzp.io/i/inv-1034', addedDate: '2026-11-05', validForDays: 15, status: 'Expired' as const },
      ],
    },
    {
      id: 'inv-1043',
      invoiceNo: 'INV-2026-1043',
      companyId: 'comp-1',
      date: '2026-12-10',
      dueDate: '2027-01-08',
      client: 'Bright Pixel Studio',
      clientGstin: '29AAKFB3390L1ZQ',
      clientAddress: 'Indiranagar, Bengaluru 560038',
      currency: 'INR' as const,
      gstEnabled: true,
      gstRate: 18,
      tdsEnabled: true,
      tdsRate: 10,
      lineItems: [
        { id: 'li-6', description: 'Brand & Design System Sprint', amount: 250000 },
      ],
      subtotal: 250000,
      gstAmount: 45000,
      tdsAmount: 25000,
      totalAmount: 295000,
      paidAmount: 0,
      status: 'Pending' as const,
      paymentLinks: [],
    },
  ];

const users: UserItem[] = [
    {
      id: 'usr-1',
      seq: 1,
      name: 'Arjun Mehta',
      email: 'arjun@madbrains.in',
      phone: '+91 98450 11209',
      role: 'Founder • Admin',
      companyScope: 'all',
      status: 'Active',
      twoFactorEnabled: true,
    },
    {
      id: 'usr-2',
      seq: 2,
      name: 'Priya Nair',
      email: 'priya@madbrains.in',
      phone: '+91 98450 22310',
      role: 'Finance Manager',
      companyScope: 'comp-1',
      status: 'Active',
      twoFactorEnabled: true,
    },
    {
      id: 'usr-3',
      seq: 3,
      name: 'Kabir Kapoor',
      email: 'kabir@madbrains.in',
      phone: '+91 98201 55419',
      role: 'Partner',
      companyScope: 'all',
      status: 'Active',
      twoFactorEnabled: false,
    },
  ];

export const DEFAULT_ROLES: RolePermissionMatrix[] = [
    {
      id: 'role-admin',
      seq: 1,
      name: 'Founder • Admin',
      description: 'Full access across all companies, bank accounts, approvals, tax filings, and user permissions.',
      permissions: {
        dashboard: true,
        transactions: true,
        invoices: true,
        banking: true,
        borrowLend: true,
        employeeLoans: true,
        withdrawals: true,
        taxes: true,
        settings: true,
      },
    },
    {
      id: 'role-fm',
      seq: 2,
      name: 'Finance Manager',
      description: 'Create & edit transactions, invoices, bank reconciliation, borrow/lend & employee loans and Taxes.',
      permissions: {
        dashboard: true,
        transactions: true,
        invoices: true,
        banking: true,
        borrowLend: true,
        employeeLoans: true,
        withdrawals: false,
        taxes: true,
        settings: false,
      },
    },
    {
      id: 'role-partner',
      seq: 3,
      name: 'Partner',
      description: 'View P&L & cashflow summary, track own capital & profit share, and request monthly withdrawals.',
      permissions: {
        dashboard: true,
        transactions: false,
        invoices: false,
        banking: false,
        borrowLend: true,
        employeeLoans: false,
        withdrawals: true,
        taxes: false,
        settings: false,
      },
    },
    {
      id: 'role-acc',
      seq: 4,
      name: 'Accountant',
      description: 'Record daily income/expense and manage invoices & GST/TDS ledger entries.',
      permissions: {
        dashboard: true,
        transactions: true,
        invoices: true,
        banking: true,
        borrowLend: false,
        employeeLoans: false,
        withdrawals: false,
        taxes: true,
        settings: false,
      },
    },
  ];

export const DEFAULT_PREFS: NotificationPreference[] = [
    {
      id: 'np-1',
      seq: 1,
      label: 'Employee loan instalment recorded',
      description: 'Notify when an EMI deduction or direct repayment is logged.',
      web: true,
      email: false,
    },
    {
      id: 'np-2',
      seq: 2,
      label: 'Borrowing repayment recorded',
      description: 'Alert when scheduled borrowing principal or interest payment is posted.',
      web: true,
      email: true,
    },
    {
      id: 'np-3',
      seq: 3,
      label: 'Lending repayment recorded',
      description: 'Alert when a borrower settles part or full lent amount.',
      web: true,
      email: false,
    },
    {
      id: 'np-4',
      seq: 4,
      label: 'Partner withdrawal & threshold alerts',
      description: 'Notify Founder & Partners when drawings reach 80% or exceed monthly cap.',
      web: true,
      email: true,
    },
  ];

const ARJUN = 'Arjun Mehta';
const PRIYA = 'Priya Nair';
const KABIR = 'Kabir Kapoor';

type Extra = Partial<Transaction>;
type Row = [date: string, company: string, type: Transaction['type'], party: string, account: string, amount: number, remarks: string, utr: string, by: string, extra?: Extra];

/** Receipt or bill of `gross`, GST included, with TDS at `tds`% of the taxable value kept back. */
const taxed = (gross: number, tds = 0): { amount: number; extra: Extra } => {
  const gstAmount = gstInside(gross, 18);
  const tdsAmount = tds ? Math.round(((gross - gstAmount) * tds) / 100) : 0;
  return {
    amount: gross - tdsAmount,
    extra: { gstInclusive: true, gstRate: 18, gstAmount, ...(tds ? { tdsRate: tds, tdsAmount } : {}) },
  };
};
const T = (date: string, company: string, type: 'Income' | 'Expense', party: string, folderId: string, account: string, gross: number, tds: number, remarks: string, utr: string, by: string, more: Extra = {}): Row => {
  const t = taxed(gross, tds);
  return [date, company, type, party, account, t.amount, remarks, utr, by, { folderId, ...t.extra, ...more }];
};
const payroll = (date: string, label: string, amount: number, code: string): Row => [
  date, 'comp-1', 'Expense', 'Engineering Payroll', 'acc-hdfc', amount, `Team salaries — ${label}`, `SAL-${code}-BATCH`, PRIYA, { folderId: 'fol-payroll' },
];
const emi = (date: string, company: string, party: string, loanId: string, account: string, amount: number, n: number, utr: string, channel = 'Payroll Salary Deduction'): Row => [
  date, company, 'Employee Loan', party, account, amount, `${party} — EMI #${n} recovered`, utr, PRIYA, { loanId, loanAction: 'recovery', channel },
];
const disburse = (date: string, company: string, party: string, loanId: string, account: string, amount: number, code: string): Row => [
  date, company, 'Employee Loan', party, account, amount, `${code} — Loan disbursed to ${party}`, `LOAN-${code}`, ARJUN, { loanId, loanAction: 'disburse' },
];
const draw = (date: string, company: string, party: string, partnerId: string, withdrawalId: string, account: string, amount: number, utr: string): Row => [
  date, company, 'Partner Withdraw', party, account, amount, 'Monthly partner drawing', utr, ARJUN, { partnerId, withdrawalId },
];

const rows: Row[] = [
  // April 2026
  payroll('2026-04-06', 'Apr 2026', 220000, 'APR26'),
  T('2026-04-21', 'comp-1', 'Income', 'BBQ Nation', 'fol-bbq', 'acc-hdfc', 320000, 10, 'FY 2026–27 kickoff retainer', 'RTGS009182', ARJUN),
  // May
  disburse('2026-05-01', 'comp-1', 'Ananya Deshmukh', 'emp-2', 'acc-hdfc', 180000, 'LN-002'),
  disburse('2026-05-01', 'comp-3', 'Vikram Kulkarni', 'emp-4', 'acc-icici', 150000, 'LN-004'),
  T('2026-05-04', 'comp-3', 'Expense', 'AWS India Cloud Services', 'fol-aws', 'acc-icici', 72000, 0, 'Staging & production cloud — May 2026', 'NACH119022', KABIR),
  payroll('2026-05-05', 'May 2026', 225000, 'MAY26'),
  T('2026-05-15', 'comp-1', 'Income', 'Massmetrics', 'fol-mass', 'acc-hdfc', 260000, 10, 'Onboarding & discovery sprint', 'NEFT119022', ARJUN),
  // June
  disburse('2026-06-01', 'comp-1', 'Rohan Verma', 'emp-1', 'acc-hdfc', 120000, 'LN-001'),
  emi('2026-06-01', 'comp-1', 'Ananya Deshmukh', 'emp-2', 'acc-hdfc', 15000, 1, 'PAYROLL-JUN26-AD01'),
  emi('2026-06-01', 'comp-3', 'Vikram Kulkarni', 'emp-4', 'acc-icici', 25000, 1, 'NEFT551201', 'NEFT Transfer'),
  payroll('2026-06-04', 'Jun 2026', 230000, 'JUN26'),
  T('2026-06-05', 'comp-1', 'Expense', 'WeWork India', 'fol-office', 'acc-hdfc', 148000, 10, 'Office lease & setup (Jun 2026)', 'NEFT228810', PRIYA),
  T('2026-06-19', 'comp-1', 'Income', 'Apex Tech Solutions Pvt Ltd', 'fol-apex', 'acc-hdfc', 290000, 10, 'Phase 1 architecture retainer', 'NEFT229018', ARJUN),
  // July
  emi('2026-07-01', 'comp-1', 'Rohan Verma', 'emp-1', 'acc-hdfc', 10000, 1, 'PAYROLL-JUL26-RV01'),
  emi('2026-07-01', 'comp-1', 'Ananya Deshmukh', 'emp-2', 'acc-hdfc', 15000, 2, 'PAYROLL-JUL26-AD02'),
  emi('2026-07-01', 'comp-3', 'Vikram Kulkarni', 'emp-4', 'acc-icici', 25000, 2, 'NEFT561202', 'NEFT Transfer'),
  payroll('2026-07-08', 'Jul 2026', 240000, 'JUL26'),
  T('2026-07-22', 'comp-1', 'Income', 'BBQ Nation', 'fol-bbq', 'acc-hdfc', 380000, 10, 'Product retainer — Jul 2026', 'RTGS331029', ARJUN),
  // August
  emi('2026-08-01', 'comp-1', 'Rohan Verma', 'emp-1', 'acc-hdfc', 10000, 2, 'PAYROLL-AUG26-RV02'),
  emi('2026-08-01', 'comp-1', 'Ananya Deshmukh', 'emp-2', 'acc-hdfc', 15000, 3, 'PAYROLL-AUG26-AD03'),
  emi('2026-08-01', 'comp-3', 'Vikram Kulkarni', 'emp-4', 'acc-icici', 25000, 3, 'NEFT571203', 'NEFT Transfer'),
  T('2026-08-06', 'comp-2', 'Expense', 'Google Ads India', 'fol-gads', 'acc-sbi', 145000, 0, 'Q3 acquisition campaigns', 'UPI441920', KABIR),
  payroll('2026-08-07', 'Aug 2026', 260000, 'AUG26'),
  T('2026-08-18', 'comp-2', 'Income', 'Reesrio', 'fol-reesrio', 'acc-sbi', 310000, 10, 'Growth retainer — Aug 2026', 'RTGS441920', ARJUN),
  T('2026-08-24', 'comp-1', 'Income', 'BBQ Nation', 'fol-bbq', 'acc-hdfc', 390000, 10, 'Product retainer — Aug 2026', 'RTGS441977', ARJUN),
  // September
  emi('2026-09-01', 'comp-1', 'Rohan Verma', 'emp-1', 'acc-hdfc', 10000, 3, 'PAYROLL-SEP26-RV03'),
  emi('2026-09-01', 'comp-1', 'Ananya Deshmukh', 'emp-2', 'acc-hdfc', 15000, 4, 'PAYROLL-SEP26-AD04'),
  emi('2026-09-01', 'comp-3', 'Vikram Kulkarni', 'emp-4', 'acc-icici', 25000, 4, 'NEFT581204', 'NEFT Transfer'),
  payroll('2026-09-05', 'Sep 2026', 280000, 'SEP26'),
  disburse('2026-09-15', 'comp-2', 'Rahul Sharma', 'emp-3', 'acc-sbi', 200000, 'LN-003'),
  ['2026-09-15', 'comp-1', 'Lend', 'Apex Creative Labs LLP', 'acc-hdfc', 450000, 'BL-003 — Advance given for production hardware', 'NEFT9201844', ARJUN, { facilityId: 'fac-3', facilityAction: 'create' }],
  T('2026-09-20', 'comp-1', 'Income', 'Massmetrics', 'fol-mass', 'acc-hdfc', 360000, 10, 'Analytics module milestone 1', 'NEFT551029', ARJUN),
  // October
  emi('2026-10-01', 'comp-1', 'Rohan Verma', 'emp-1', 'acc-hdfc', 10000, 4, 'PAYROLL-OCT26-RV04'),
  emi('2026-10-01', 'comp-1', 'Ananya Deshmukh', 'emp-2', 'acc-hdfc', 15000, 5, 'PAYROLL-OCT26-AD05'),
  emi('2026-10-01', 'comp-2', 'Rahul Sharma', 'emp-3', 'acc-sbi', 20000, 1, 'PAYROLL-OCT26-RS01'),
  emi('2026-10-01', 'comp-3', 'Vikram Kulkarni', 'emp-4', 'acc-icici', 25000, 5, 'NEFT661205', 'NEFT Transfer'),
  payroll('2026-10-02', 'Oct 2026', 300000, 'OCT26'),
  T('2026-10-08', 'comp-1', 'Expense', 'WeWork India', 'fol-office', 'acc-hdfc', 148000, 10, 'Office lease & utilities (Oct 2026)', 'NEFT661201', PRIYA),
  ['2026-10-12', 'comp-1', 'Inter-Company', 'MadBrains Tech → MadBrains Labs', 'acc-hdfc', 350000, 'BL-004 — Server & office setup working capital', 'RTGS10492', ARJUN, { toAccountId: 'acc-icici', facilityId: 'fac-4', facilityAction: 'create' }],
  ['2026-10-15', 'comp-1', 'Borrow', 'Vertex Design Studio', 'acc-hdfc', 1200000, 'BL-002 — Sanctioned principal received', 'RTGS401928', ARJUN, { facilityId: 'fac-2', facilityAction: 'create' }],
  T('2026-10-18', 'comp-1', 'Income', 'BBQ Nation', 'fol-bbq', 'acc-hdfc', 420000, 10, 'Product engineering retainer — Oct 2026', 'RTGS882019', ARJUN),
  T('2026-10-21', 'comp-2', 'Income', 'Reesrio', 'fol-reesrio', 'acc-sbi', 295000, 10, 'Growth retainer — Oct 2026', 'RTGS882144', ARJUN),
  ['2026-10-24', 'comp-1', 'Transfer', 'HDFC Current A/C → Petty Cash — Bengaluru HQ', 'acc-hdfc', 30000, 'Petty cash top-up', 'CHQ000412', PRIYA, { toAccountId: 'acc-cash-blr', transferMode: 'Cash withdrawal' }],
  // November
  emi('2026-11-01', 'comp-1', 'Rohan Verma', 'emp-1', 'acc-hdfc', 10000, 5, 'PAYROLL-NOV26-RV05'),
  emi('2026-11-01', 'comp-1', 'Ananya Deshmukh', 'emp-2', 'acc-hdfc', 15000, 6, 'PAYROLL-NOV26-AD06'),
  emi('2026-11-01', 'comp-2', 'Rahul Sharma', 'emp-3', 'acc-sbi', 20000, 2, 'PAYROLL-NOV26-RS02'),
  emi('2026-11-01', 'comp-3', 'Vikram Kulkarni', 'emp-4', 'acc-icici', 25000, 6, 'NEFT771209', 'NEFT Transfer'),
  ['2026-11-02', 'comp-1', 'Inter-Company', 'MadBrains Tech → MadBrains Labs', 'acc-hdfc', 250000, 'BL-004 — November engineering payroll support', 'NEFT88412', ARJUN, { toAccountId: 'acc-icici', facilityId: 'fac-4', facilityAction: 'create' }],
  payroll('2026-11-05', 'Nov 2026', 310000, 'NOV26'),
  T('2026-11-10', 'comp-3', 'Expense', 'AWS India Cloud Services', 'fol-aws', 'acc-icici', 76000, 0, 'Cloud infrastructure — Nov 2026', 'NACH772109', KABIR),
  T('2026-11-12', 'comp-1', 'Expense', 'Travel & Client Visits', 'fol-travel', 'acc-card-icici', 47200, 0, 'Mumbai client workshop — flights and hotel', 'CARD771044', ARJUN),
  ['2026-11-14', 'comp-1', 'Borrow', 'Arjun Mehta (Director Loan)', 'acc-hdfc', 500000, 'BL-001 — Unsecured director loan received', 'NEFT11820', ARJUN, { facilityId: 'fac-1', facilityAction: 'create' }],
  ['2026-11-15', 'comp-1', 'Lend', 'Apex Creative Labs LLP', 'acc-hdfc', 153375, 'BL-003 — Tranche 1 recovery with interest', 'NEFT661029', ARJUN, { facilityId: 'fac-3', facilityAction: 'event', interestComponent: 3375 }],
  T('2026-11-25', 'comp-2', 'Income', 'Reesrio', 'fol-reesrio', 'acc-sbi', 310000, 10, 'Digital growth retainer — Nov 2026', 'RTGS990123', ARJUN),
  T('2026-11-28', 'comp-1', 'Income', 'Vanguard Retail India', 'fol-vanguard', 'acc-hdfc', 350000, 0, 'Part payment against INV-2026-1039', 'RTGS990441', ARJUN, { invoiceId: 'inv-1039' }),
  ['2026-11-28', 'comp-3', 'Inter-Company', 'MadBrains Labs → MadBrains Tech', 'acc-icici', 200000, 'BL-004 — Labs repaid part of the advance', 'IMPS29104', ARJUN, { toAccountId: 'acc-hdfc', facilityId: 'fac-4', facilityAction: 'event' }],
  // December
  payroll('2026-12-01', 'Dec 2026', 320000, 'DEC26'),
  emi('2026-12-01', 'comp-1', 'Rohan Verma', 'emp-1', 'acc-hdfc', 10000, 6, 'PAYROLL-DEC26-RV06'),
  emi('2026-12-01', 'comp-1', 'Ananya Deshmukh', 'emp-2', 'acc-hdfc', 15000, 7, 'PAYROLL-DEC26-AD07'),
  emi('2026-12-01', 'comp-2', 'Rahul Sharma', 'emp-3', 'acc-sbi', 20000, 3, 'PAYROLL-DEC26-RS03'),
  T('2026-12-02', 'comp-1', 'Expense', 'WeWork India', 'fol-office', 'acc-hdfc', 148000, 10, 'Office lease & utilities (Dec 2026)', 'NEFT7712088', PRIYA),
  T('2026-12-04', 'comp-3', 'Expense', 'Figma & Claude SaaS', 'fol-figma', 'acc-icici', 42000, 0, 'Design & AI seats renewal — Dec 2026', 'CARD992011', PRIYA),
  draw('2026-12-05', 'comp-2', KABIR, 'part-kabir', 'wd-3', 'acc-sbi', 60000, 'NEFT88110'),
  T('2026-12-06', 'comp-1', 'Income', 'Massmetrics', 'fol-mass', 'acc-hdfc', 380000, 10, 'Analytics module milestone 2', 'NEFT3049182', ARJUN),
  T('2026-12-08', 'comp-2', 'Expense', 'Meta Ads', 'fol-meta', 'acc-sbi', 165000, 0, 'Q4 lead generation campaign', 'NEFT7712093', KABIR),
  draw('2026-12-08', 'comp-1', PRIYA, 'part-priya', 'wd-2', 'acc-hdfc', 20000, 'NEFT88192'),
  T('2026-12-09', 'comp-1', 'Income', 'BBQ Nation', 'fol-bbq', 'acc-hdfc', 420000, 10, 'Monthly product retainer — Dec 2026', 'RTGS9018231', ARJUN),
  draw('2026-12-10', 'comp-1', ARJUN, 'part-arjun', 'wd-1', 'acc-hdfc', 40000, 'NEFT88210'),
  ['2026-12-10', 'comp-1', 'Transfer', 'HDFC Current A/C → SBI OD Account', 'acc-hdfc', 200000, 'Liquidity rebalancing', 'IMPS5120948', ARJUN, { toAccountId: 'acc-sbi', transferMode: 'NEFT / RTGS' }],
  ['2026-12-12', 'comp-1', 'Borrow', 'Vertex Design Studio', 'acc-hdfc', 59000, 'BL-002 — Repayment #1 (₹ 50,000 principal + ₹ 9,000 interest)', 'HDFCN2635509182', ARJUN, { facilityId: 'fac-2', facilityAction: 'event', interestComponent: 9000 }],
  T('2026-12-12', 'comp-2', 'Expense', 'Google Ads India', 'fol-gads', 'acc-sbi', 125000, 0, 'Q4 search & performance campaign', 'UPI63918204', PRIYA),
  T('2026-12-14', 'comp-1', 'Expense', 'AWS India Cloud Services', 'fol-aws', 'acc-card-icici', 84500, 0, 'Production cloud infrastructure — Dec 2026', 'NACH882104', PRIYA),
  ['2026-12-14', 'comp-1', 'Expense', 'Notion', '', 2400, 'Team plan for a month, paid from own card', '', ARJUN, { folderId: 'fol-notion', paidById: 'fol-rohan', approvedBy: ARJUN }],
  T('2026-12-15', 'comp-1', 'Income', 'Apex Tech Solutions Pvt Ltd', 'fol-apex', 'acc-hdfc', 245000, 10, 'Payment against INV-2026-1042', 'HDFCR520261215991', ARJUN, { invoiceId: 'inv-1042' }),
  ['2026-12-15', 'comp-2', 'Income', '', 'acc-sbi', 85000, 'NEFT CR-HDFC0004829103-KAVERI LOGISTICS ADVANCE', 'HDFCR0004829103', 'Statement import', { incomplete: true }],
  ['2026-12-16', 'comp-1', 'Expense', '', 'acc-hdfc', 6400, 'UPI/ZEPTO CORP/884120 — Pantry & office supplies', 'UPI88412099', 'Statement import', { incomplete: true }],
  ['2026-12-18', 'comp-1', 'Expense', 'Office Pantry & Courier', 'acc-cash-blr', 4200, 'Tea, snacks and courier charges', 'CASH-0418', PRIYA, { folderId: 'fol-pantry' }],
  ['2026-12-19', 'comp-2', 'Expense', 'Local Conveyance', 'acc-cash-bom', 2650, 'Cab fares for client meetings', 'CASH-0122', KABIR, { folderId: 'fol-cab' }],
];

const transactions: Transaction[] = rows.map(([date, companyId, type, party, accountId, amount, remarks, utr, updatedBy, extra], i) => ({
  id: `txn-${String(i + 1).padStart(3, '0')}`,
  txnCode: `TXN-2026-${String(i + 1).padStart(4, '0')}`,
  seq: i + 1,
  date,
  companyId,
  type,
  party,
  accountId,
  amount,
  remarks,
  utr,
  updatedBy,
  ...extra,
}));

const facility = (seq: number, f: Omit<BorrowLendFacility, 'id' | 'code' | 'settledAmount' | 'status' | 'events' | 'seq'>): BorrowLendFacility => ({
  id: `fac-${seq}`, code: `BL-00${seq}`, seq, settledAmount: 0, status: 'Active', events: [], ...f,
});
const facilities = [
  facility(1, { nature: 'Borrowing', companyId: 'comp-1', partyName: 'Arjun Mehta (Director Loan)', contactPhone: '+91 98450 11209', accountId: 'acc-hdfc', principalAmount: 500000, interestRate: 0, tenureMonths: 12, installmentAmount: 0, disbursementDate: '2026-11-14', maturityDate: '2027-11-14', utr: 'NEFT11820', purpose: 'Working capital bridge for Q3 expansion' }),
  facility(2, { nature: 'Borrowing', companyId: 'comp-1', partyName: 'Vertex Design Studio', contactPhone: '+91 98204 11209', accountId: 'acc-hdfc', principalAmount: 1200000, interestRate: 9, tenureMonths: 24, installmentAmount: 58340, disbursementDate: '2026-10-15', maturityDate: '2028-10-15', utr: 'RTGS401928', purpose: 'Equipment & studio infrastructure credit facility' }),
  facility(3, { nature: 'Lending', companyId: 'comp-1', partyName: 'Apex Creative Labs LLP', contactPhone: '+91 98110 44290', accountId: 'acc-hdfc', principalAmount: 450000, interestRate: 9, tenureMonths: 4, installmentAmount: 115000, disbursementDate: '2026-09-15', maturityDate: '2027-01-15', utr: 'NEFT9201844', purpose: 'Short-term vendor advance for production hardware' }),
  facility(4, { nature: 'Inter-Company', companyId: 'comp-1', toCompanyId: 'comp-3', partyName: 'MadBrains Tech → MadBrains Labs', accountId: 'acc-hdfc', toAccountId: 'acc-icici', principalAmount: 600000, interestRate: 0, tenureMonths: 6, installmentAmount: 100000, disbursementDate: '2026-10-12', maturityDate: '2027-04-12', utr: 'RTGS10492', purpose: 'Chandigarh Labs server setup & engineering payroll bridge' }),
];

const loan = (seq: number, l: Omit<EmployeeLoan, 'id' | 'code' | 'openingRecovered' | 'recoveredAmount' | 'status' | 'events' | 'seq' | 'interestRate'>): EmployeeLoan => ({
  id: `emp-${seq}`, code: `LN-00${seq}`, seq, interestRate: 0, openingRecovered: 0, recoveredAmount: 0, status: 'Active', events: [], ...l,
});
const PAYROLL = 'Auto-Deduct via Monthly Payroll';
const employeeLoans = [
  loan(1, { companyId: 'comp-1', employeeName: 'Rohan Verma', department: 'Engineering', principalAmount: 120000, tenureMonths: 12, installmentAmount: 10000, recoveryMode: PAYROLL, disbursementAccountId: 'acc-hdfc', disbursementDate: '2026-06-01', expectedClosureDate: '2027-06-01', purpose: 'Medical & family relocation support' }),
  loan(2, { companyId: 'comp-1', employeeName: 'Ananya Deshmukh', department: 'Product Design', principalAmount: 180000, tenureMonths: 12, installmentAmount: 15000, recoveryMode: PAYROLL, disbursementAccountId: 'acc-hdfc', disbursementDate: '2026-05-01', expectedClosureDate: '2027-05-01', purpose: 'Home deposit assistance' }),
  loan(3, { companyId: 'comp-2', employeeName: 'Rahul Sharma', department: 'Growth', principalAmount: 200000, tenureMonths: 10, installmentAmount: 20000, recoveryMode: PAYROLL, disbursementAccountId: 'acc-sbi', disbursementDate: '2026-09-15', expectedClosureDate: '2027-07-15', purpose: 'Family emergency medical advance' }),
  loan(4, { companyId: 'comp-3', employeeName: 'Vikram Kulkarni', department: 'DevOps', principalAmount: 150000, tenureMonths: 6, installmentAmount: 25000, recoveryMode: 'Bank Transfer / NEFT', disbursementAccountId: 'acc-icici', disbursementDate: '2026-05-01', expectedClosureDate: '2026-11-01', purpose: 'Equipment & workstation relocation' }),
];

const partner = (seq: number, id: string, name: string, email: string, roleTitle: string) => ({ id, seq, name, email, roleTitle, monthlyLimit: 100000, annualLimit: 1200000 });

export const INITIAL_STATE: AppState = linkFolders(derive({
  authScreen: 'app',
  currentUser: { id: 'usr-1', name: ARJUN, email: 'arjun@madbrains.in', phone: '+91 98450 11209', role: 'Founder • Admin', defaultCompanyId: 'all', twoFactorEnabled: true },
  selectedCompanyId: 'all',
  organization: {
    orgName: 'MadBrains Group',
    primaryCurrency: 'INR',
    financialYearCycle: 'April 1 – March 31',
    booksBeginningFrom: BOOKS_FROM,
    numberingFormat: 'indian',
    setupOrgDone: true,
    setupFyDone: true,
    setupTaxDone: true,
    showPrereqBanner: false,
    usdInrRate: 86,
  },
  companies,
  accounts: accounts.map(({ closing, ...a }) => ({
    ...a,
    balance: 0,
    openingBalance: Math.round(closing - transactions.reduce((n, t) => n + effectOn(a, t), 0)),
  })),
  tags,
  folders,
  invoices,
  invoiceSettings: { prefix: 'INV-2026-', nextSequence: 1044, defaultPaymentTermsDays: 15 },
  facilities,
  employeeLoans,
  partners: [
    partner(1, 'part-arjun', ARJUN, 'arjun@madbrains.in', 'Founder'),
    partner(2, 'part-priya', PRIYA, 'priya@madbrains.in', 'Partner'),
    partner(3, 'part-kabir', KABIR, 'kabir@madbrains.in', 'Partner'),
  ],
  loanPolicy: { employeeLoanOnly: true },
  withdrawalPolicy: { globalMonthlyLimit: 100000, overLimitAlertGate: true, requireFounderApproval: true, pausePayoutOnOverLimit: true, nearLimitAlert80: true },
  withdrawals: transactions
    .filter((t) => t.type === 'Partner Withdraw')
    .map((t) => ({
      id: t.withdrawalId!, partnerId: t.partnerId!, companyId: t.companyId, date: t.date, amount: t.amount, withdrawalType: 'Monthly Drawing',
      accountId: t.accountId, utr: t.utr!, remarks: t.remarks, status: 'Completed' as const, seq: t.seq,
    })),
  transactions,
  users,
  roles: DEFAULT_ROLES,
  notifications: [
    { id: 'notif-3', category: 'Team & Access', title: 'Priya Nair joined as Finance Manager.', at: '2026-12-15T06:12:00.000Z', read: true, targetPage: 'settings' },
  ],
  notificationPreferences: DEFAULT_PREFS,
  auditLogs: [
    { id: 'aud-1', at: '2026-12-15T10:48:00.000Z', actor: ARJUN, module: 'Invoices', action: 'Payment recorded', details: 'INV-2026-1042 (Apex Tech Solutions Pvt Ltd) paid: ₹ 2,24,237 received and ₹ 20,763 TDS.' },
    { id: 'aud-2', at: '2026-12-14T06:12:00.000Z', actor: PRIYA, module: 'Transactions', action: 'Expense added', details: 'AWS India Cloud Services ₹ 84,500 (₹ 12,890 GST) on ICICI Corp Card.' },
    { id: 'aud-3', at: '2026-12-10T03:45:00.000Z', actor: ARJUN, module: 'Withdrawals', action: 'Withdrawal paid', details: 'Arjun Mehta ₹ 40,000 monthly drawing (NEFT88210).' },
  ],
}));
