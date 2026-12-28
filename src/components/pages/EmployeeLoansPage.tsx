import React, { useMemo, useState } from 'react';
import { ArrowLeft, Plus, Search } from 'lucide-react';
import { useFinance } from '../../context/FinanceContext';
import type { EmployeeLoan } from '../../types/finance';
import { formatDisplayDate, formatINR, generateUTR, todayISO } from '../../utils/format';
import { Badge, toneForStatus } from '../ui/Badge';
import { Modal } from '../ui/Modal';

export const EmployeeLoansPage: React.FC = () => {
  const { state, createEmployeeLoan, recordEmployeeLoanRecovery } = useFinance();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'Active' | 'Closed'>('all');
  const [selectedLoanId, setSelectedLoanId] = useState<string | null>(null);

  const [addModalOpen, setAddModalOpen] = useState(false);
  const [loanTab, setLoanTab] = useState<'new' | 'existing'>('new');
  const [recoveryLoan, setRecoveryLoan] = useState<EmployeeLoan | null>(null);

  // New / Existing Loan fields
  const [empName, setEmpName] = useState('');
  const [empDept, setEmpDept] = useState('Engineering');
  const [principal, setPrincipal] = useState('');
  const [alreadyRec, setAlreadyRec] = useState('0');
  const [tenure, setTenure] = useState('6');
  const [interest, setInterest] = useState('0');
  const [installment, setInstallment] = useState('');
  const [recMode, setRecMode] = useState('Auto-Deduct from Monthly Payroll');
  const [accId, setAccId] = useState(state.accounts[0]?.id || 'acc-hdfc');
  const [disbDate, setDisbDate] = useState(() => todayISO());
  const [purpose, setPurpose] = useState('');

  // Recovery Modal fields
  const [recAmount, setRecAmount] = useState('');
  const [recChannel, setRecChannel] = useState('Payroll Salary Deduction');
  const [recAccId, setRecAccId] = useState(state.accounts[0]?.id || 'acc-hdfc');
  const [recDate, setRecDate] = useState(() => todayISO());
  const [recUtr, setRecUtr] = useState(() => generateUTR('PAYROLL'));
  const [recRemarks, setRecRemarks] = useState('');

  const compFiltered = useMemo(
    () => state.employeeLoans.filter((l) => state.selectedCompanyId === 'all' || l.companyId === state.selectedCompanyId),
    [state.employeeLoans, state.selectedCompanyId]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return compFiltered.filter((l) => {
      if (statusFilter !== 'all' && l.status !== statusFilter) return false;
      if (q && !l.employeeName.toLowerCase().includes(q) && !l.code.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [compFiltered, statusFilter, search]);

  const totals = useMemo(() => {
    const disbursed = compFiltered.reduce((s, l) => s + l.principalAmount, 0);
    const recovered = compFiltered.reduce((s, l) => s + l.recoveredAmount, 0);
    return { disbursed, recovered, outstanding: Math.max(0, disbursed - recovered) };
  }, [compFiltered]);

  const selectedLoan = state.employeeLoans.find((l) => l.id === selectedLoanId);

  if (selectedLoan) {
    const out = Math.max(0, selectedLoan.principalAmount - selectedLoan.recoveredAmount);
    const pct = Math.min(100, Math.round((selectedLoan.recoveredAmount / Math.max(1, selectedLoan.principalAmount)) * 100));
    const disbAcc = state.accounts.find((a) => a.id === selectedLoan.disbursementAccountId);

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setSelectedLoanId(null)}
            className="inline-flex items-center gap-1.5 rounded-[8px] border border-[#e2e8f0] bg-white px-3.5 py-2 text-[13px] font-medium hover:bg-[#f8fafc]"
          >
            <ArrowLeft className="h-4 w-4" /> Back to Employee Loans
          </button>
          {selectedLoan.status === 'Active' && (
            <button
              type="button"
              onClick={() => {
                setRecoveryLoan(selectedLoan);
                setRecAmount(String(Math.min(out, selectedLoan.installmentAmount)));
              }}
              className="rounded-[8px] bg-[#004cb6] px-4 py-2 text-[13px] font-medium text-white hover:bg-[#0b63e5]"
            >
              Record Repayment
            </button>
          )}
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div className="rounded-[12px] border border-[#e2e8f0] bg-white p-5">
            <p className="text-[12px] text-[#64748b]">Disbursed Principal</p>
            <p className="mt-1 text-[22px] font-bold text-[#0f172a]">{formatINR(selectedLoan.principalAmount)}</p>
          </div>
          <div className="rounded-[12px] border border-[#e2e8f0] bg-white p-5">
            <p className="text-[12px] text-[#64748b]">Amount Recovered</p>
            <p className="mt-1 text-[22px] font-bold text-[#16a34a]">{formatINR(selectedLoan.recoveredAmount)}</p>
          </div>
          <div className="rounded-[12px] border border-[#e2e8f0] bg-white p-5">
            <p className="text-[12px] text-[#64748b]">Outstanding Principal</p>
            <p className="mt-1 text-[22px] font-bold text-[#dc2626]">{formatINR(out)}</p>
          </div>
        </div>

        <div className="rounded-[12px] border border-[#e2e8f0] bg-white p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-[18px] font-semibold text-[#0f172a]">
                {selectedLoan.employeeName} ({selectedLoan.code})
              </h2>
              <p className="text-[13px] text-[#475569]">{selectedLoan.purpose}</p>
            </div>
            <Badge label={selectedLoan.status} tone={toneForStatus(selectedLoan.status)} />
          </div>

          <div className="mt-4">
            <div className="flex justify-between text-[12px] text-[#475569]">
              <span>Recovery Progress</span>
              <span className="font-semibold text-[#0f172a]">{pct}% recovered</span>
            </div>
            <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-[#f1f5f9]">
              <div style={{ width: `${pct}%` }} className="h-full rounded-full bg-[#16a34a]" />
            </div>
          </div>

          <div className="mt-5 grid gap-4 rounded-[8px] bg-[#f8fafc] p-4 text-[13px] sm:grid-cols-4">
            <div><span className="text-[#64748b]">EMI:</span><p className="font-semibold">{formatINR(selectedLoan.installmentAmount)}</p></div>
            <div><span className="text-[#64748b]">Tenure:</span><p className="font-semibold">{selectedLoan.tenureMonths} Months</p></div>
            <div><span className="text-[#64748b]">Disbursement Account:</span><p className="font-semibold">{disbAcc?.displayName}</p></div>
            <div><span className="text-[#64748b]">Disbursed → Closure:</span><p className="font-semibold">{formatDisplayDate(selectedLoan.disbursementDate)} → {formatDisplayDate(selectedLoan.expectedClosureDate)}</p></div>
          </div>

          <h3 className="mt-6 text-[14px] font-semibold">Repayment History & Payroll Recovery</h3>
          <div className="table-wrapper mt-3 rounded-[8px] border border-[#e2e8f0]">
            <table className="w-full border-collapse text-left text-[13px]">
              <thead className="bg-[#f8fafc] text-[11px] font-semibold uppercase text-[#64748b]">
                <tr>
                  <th scope="col" className="px-4 py-2.5">Date</th>
                  <th scope="col" className="px-4 py-2.5">Channel</th>
                  <th scope="col" className="px-4 py-2.5">Reference</th>
                  <th scope="col" className="px-4 py-2.5">Remarks</th>
                  <th scope="col" className="px-4 py-2.5 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e2e8f0]">
                {selectedLoan.events.map((ev) => (
                  <tr key={ev.id}>
                    <td className="px-4 py-3">{formatDisplayDate(ev.date)}</td>
                    <td className="px-4 py-3">{ev.channel}</td>
                    <td className="px-4 py-3 font-mono text-[12px]">{ev.utr}</td>
                    <td className="px-4 py-3 text-[#475569]">{ev.remarks}</td>
                    <td className="px-4 py-3 text-right font-semibold text-[#16a34a]">+ {formatINR(ev.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex h-[36px] w-[260px] items-center gap-2 rounded-[8px] border border-[#e2e8f0] bg-white px-3">
            <Search className="h-4 w-4 text-[#64748b]" />
            <input
              id="emp-search"
              aria-label="Search employee loans"
              type="search"
              placeholder="Search for anything"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full bg-transparent text-[13px] focus:outline-none"
            />
          </div>
          <select id="emp-status-filter" aria-label="Filter employee loans by status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as 'all' | 'Active' | 'Closed')} className="h-[36px] rounded-[8px] border border-[#e2e8f0] bg-white px-3 text-[13px]">
            <option value="all">All Status</option>
            <option value="Active">Active</option>
            <option value="Closed">Closed</option>
          </select>
        </div>

        <button
          type="button"
          onClick={() => setAddModalOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-[8px] bg-[#004cb6] px-4 py-2 text-[13px] font-medium text-white hover:bg-[#0b63e5]"
        >
          <Plus className="h-4 w-4" /> Add New
        </button>
      </div>

      {/* 3 KPIs */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-[12px] border border-[#e2e8f0] bg-white p-5 shadow-xs">
          <p className="text-[12px] text-[#475569]">Total Disbursed</p>
          <p className="mt-1.5 text-[24px] font-bold text-[#0f172a]">{formatINR(totals.disbursed)}</p>
        </div>
        <div className="rounded-[12px] border border-[#e2e8f0] bg-white p-5 shadow-xs">
          <p className="text-[12px] text-[#475569]">Recovered</p>
          <p className="mt-1.5 text-[24px] font-bold text-[#16a34a]">{formatINR(totals.recovered)}</p>
        </div>
        <div className="rounded-[12px] border border-[#e2e8f0] bg-white p-5 shadow-xs">
          <p className="text-[12px] text-[#475569]">Outstanding Balance</p>
          <p className="mt-1.5 text-[24px] font-bold text-[#dc2626]">{formatINR(totals.outstanding)}</p>
        </div>
      </div>

      {/* Table */}
      <div className="table-wrapper rounded-[12px] border border-[#e2e8f0] bg-white shadow-xs">
        <table className="w-full border-collapse text-left text-[13px]">
          <thead className="bg-[#f8fafc] text-[11px] font-semibold uppercase text-[#64748b]">
            <tr>
              <th scope="col" className="px-5 py-3">Loan ID & Employee</th>
              <th scope="col" className="px-5 py-3">Closure</th>
              <th scope="col" className="px-5 py-3">Last Entry</th>
              <th scope="col" className="px-5 py-3">Status</th>
              <th scope="col" className="px-5 py-3 text-right">Principal</th>
              <th scope="col" className="px-5 py-3 text-right">Outstanding</th>
              <th scope="col" className="px-5 py-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#e2e8f0]">
            {filtered.map((loan) => {
              const out = Math.max(0, loan.principalAmount - loan.recoveredAmount);
              return (
                <tr key={loan.id} onClick={() => setSelectedLoanId(loan.id)} className="cursor-pointer hover:bg-[#f8fafc]">
                  <td className="px-5 py-4">
                    <span className="font-mono text-[12px] font-semibold text-[#004cb6]">{loan.code}</span>
                    <p className="font-medium text-[#0f172a]">{loan.employeeName}</p>
                    <p className="text-[11px] text-[#64748b]">EMI: {formatINR(loan.installmentAmount)}/mo</p>
                  </td>
                  <td className="px-5 py-4 text-[#475569]">{formatDisplayDate(loan.expectedClosureDate)}</td>
                  <td className="px-5 py-4 text-[#475569]">{loan.events[0] ? formatDisplayDate(loan.events[0].date) : formatDisplayDate(loan.disbursementDate)}</td>
                  <td className="px-5 py-4"><Badge label={loan.status} tone={toneForStatus(loan.status)} /></td>
                  <td className="px-5 py-4 text-right font-medium">{formatINR(loan.principalAmount)}</td>
                  <td className="px-5 py-4 text-right font-semibold text-[#0f172a]">{formatINR(out)}</td>
                  <td className="px-5 py-4 text-right" onClick={(e) => e.stopPropagation()}>
                    {loan.status === 'Active' ? (
                      <button
                        type="button"
                        onClick={() => {
                          setRecoveryLoan(loan);
                          setRecAmount(String(Math.min(out, loan.installmentAmount)));
                        }}
                        className="rounded-[6px] border border-[#bfdbfe] bg-[#eff6ff] px-3 py-1 text-[12px] font-medium text-[#004cb6]"
                      >
                        Record EMI
                      </button>
                    ) : (
                      <span className="text-[12px] text-[#16a34a]">Closed</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Add Loan Modal (New Loan / Already Disbursed) */}
      <Modal open={addModalOpen} onClose={() => setAddModalOpen(false)} title="Employee Loan">
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            createEmployeeLoan({
              companyId: state.selectedCompanyId === 'all' ? state.companies[0]?.id || 'comp-1' : state.selectedCompanyId,
              employeeName: empName,
              department: empDept,
              principalAmount: Number(principal) || 0,
              alreadyRecoveredAmount: loanTab === 'existing' ? Number(alreadyRec) || 0 : 0,
              interestRate: Number(interest) || 0,
              tenureMonths: Number(tenure) || 6,
              installmentAmount: Number(installment) || 10000,
              recoveryMode: recMode,
              disbursementAccountId: accId,
              disbursementDate: disbDate,
              expectedClosureDate: '2027-06-21',
              purpose,
              alreadyDisbursed: loanTab === 'existing',
            });
            setAddModalOpen(false);
          }}
        >
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={() => setLoanTab('new')} className={`rounded-[8px] border py-2 text-[13px] font-medium ${loanTab === 'new' ? 'border-[#004cb6] bg-[#eff6ff] text-[#004cb6]' : 'border-[#e2e8f0]'}`}>
              New Loan (Disburse Now)
            </button>
            <button type="button" onClick={() => setLoanTab('existing')} className={`rounded-[8px] border py-2 text-[13px] font-medium ${loanTab === 'existing' ? 'border-[#004cb6] bg-[#eff6ff] text-[#004cb6]' : 'border-[#e2e8f0]'}`}>
              Already Disbursed Loan
            </button>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1">
              <label htmlFor="el-name" className="block text-[12px] font-medium">Employee Name *</label>
              <input id="el-name" required value={empName} onChange={(e) => setEmpName(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] px-3 py-2 text-[13px]" />
            </div>
            <div className="space-y-1">
              <label htmlFor="el-dept" className="block text-[12px] font-medium">Department</label>
              <input id="el-dept" value={empDept} onChange={(e) => setEmpDept(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] px-3 py-2 text-[13px]" />
            </div>
            <div className="space-y-1">
              <label htmlFor="el-prin" className="block text-[12px] font-medium">Principal Amount (₹) *</label>
              <input id="el-prin" type="number" min={1} required value={principal} onChange={(e) => setPrincipal(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] px-3 py-2 text-[13px]" />
            </div>
            {loanTab === 'existing' && (
              <div className="space-y-1">
                <label htmlFor="el-rec" className="block text-[12px] font-medium">Principal Already Recovered (₹)</label>
                <input id="el-rec" type="number" min={0} value={alreadyRec} onChange={(e) => setAlreadyRec(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] px-3 py-2 text-[13px]" />
              </div>
            )}
            <div className="space-y-1">
              <label htmlFor="el-ten" className="block text-[12px] font-medium">Repayment Tenure (Months)</label>
              <input id="el-ten" type="number" min={1} value={tenure} onChange={(e) => setTenure(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] px-3 py-2 text-[13px]" />
            </div>
            <div className="space-y-1">
              <label htmlFor="el-inst" className="block text-[12px] font-medium">Monthly Installment (₹)</label>
              <input id="el-inst" type="number" min={1} value={installment} onChange={(e) => setInstallment(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] px-3 py-2 text-[13px]" />
            </div>
            <div className="space-y-1">
              <label htmlFor="el-mode" className="block text-[12px] font-medium">Recovery Mode</label>
              <select id="el-mode" value={recMode} onChange={(e) => setRecMode(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] px-3 py-2 text-[13px]">
                <option>Auto-Deduct from Monthly Payroll</option>
                <option>Bank Transfer / NEFT</option>
              </select>
            </div>
            <div className="space-y-1">
              <label htmlFor="el-acc" className="block text-[12px] font-medium">Disbursement Bank Account</label>
              <select id="el-acc" value={accId} onChange={(e) => setAccId(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] px-3 py-2 text-[13px]">
                {state.accounts.filter((a) => a.type === 'Bank').map((a) => <option key={a.id} value={a.id}>{a.displayName}</option>)}
              </select>
            </div>
            <div className="space-y-1">
              <label htmlFor="el-date" className="block text-[12px] font-medium">Disbursement Date</label>
              <input id="el-date" type="date" value={disbDate} onChange={(e) => setDisbDate(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] px-3 py-2 text-[13px]" />
            </div>
          </div>

          <div className="space-y-1">
            <label htmlFor="el-purpose" className="block text-[12px] font-medium">Purpose & Agreement Notes</label>
            <input id="el-purpose" value={purpose} onChange={(e) => setPurpose(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] px-3 py-2 text-[13px]" />
          </div>

          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setAddModalOpen(false)} className="rounded-[8px] border border-[#e2e8f0] px-4 py-2 text-[13px]">Cancel</button>
            <button type="submit" className="rounded-[8px] bg-[#004cb6] px-5 py-2 text-[13px] font-medium text-white">Save Loan</button>
          </div>
        </form>
      </Modal>

      {/* Recovery Modal */}
      <Modal
        open={Boolean(recoveryLoan)}
        onClose={() => setRecoveryLoan(null)}
        title={recoveryLoan ? `Recovery Details — ${recoveryLoan.employeeName}` : ''}
      >
        {recoveryLoan && (
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              recordEmployeeLoanRecovery({
                loanId: recoveryLoan.id,
                accountId: recAccId,
                amount: Number(recAmount) || 0,
                channel: recChannel,
                date: recDate,
                utr: recUtr,
                remarks: recRemarks,
              });
              setRecoveryLoan(null);
            }}
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1">
                <label htmlFor="el-rec-amt" className="block text-[12px] font-medium">Amount Recovered (₹)</label>
                <input id="el-rec-amt" type="number" min={1} required value={recAmount} onChange={(e) => setRecAmount(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] px-3 py-2 text-[13px]" />
              </div>
              <div className="space-y-1">
                <label htmlFor="el-rec-chan" className="block text-[12px] font-medium">Recovery Channel</label>
                <select id="el-rec-chan" value={recChannel} onChange={(e) => setRecChannel(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] px-3 py-2 text-[13px]">
                  <option>Payroll Salary Deduction</option>
                  <option>NEFT / UPI Transfer</option>
                </select>
              </div>
              <div className="space-y-1">
                <label htmlFor="el-rec-acc" className="block text-[12px] font-medium">Deposit To Account</label>
                <select id="el-rec-acc" value={recAccId} onChange={(e) => setRecAccId(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] px-3 py-2 text-[13px]">
                  {state.accounts.filter((a) => a.type !== 'Corporate Card').map((a) => <option key={a.id} value={a.id}>{a.displayName}</option>)}
                </select>
              </div>
              <div className="space-y-1">
                <label htmlFor="el-rec-date" className="block text-[12px] font-medium">Recovery Date</label>
                <input id="el-rec-date" type="date" required value={recDate} onChange={(e) => setRecDate(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] px-3 py-2 text-[13px]" />
              </div>
            </div>
            <div className="space-y-1">
              <label htmlFor="el-rec-utr" className="block text-[12px] font-medium">Payroll / UTR Reference</label>
              <input id="el-rec-utr" required value={recUtr} onChange={(e) => setRecUtr(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] px-3 py-2 font-mono text-[13px]" />
            </div>
            <div className="space-y-1">
              <label htmlFor="el-rec-rem" className="block text-[12px] font-medium">Remarks</label>
              <input id="el-rec-rem" value={recRemarks} onChange={(e) => setRecRemarks(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] px-3 py-2 text-[13px]" />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setRecoveryLoan(null)} className="rounded-[8px] border border-[#e2e8f0] px-4 py-2 text-[13px]">Cancel</button>
              <button type="submit" className="rounded-[8px] bg-[#004cb6] px-5 py-2 text-[13px] font-medium text-white">Save Entry</button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
};
