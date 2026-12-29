import React from 'react';

type Tone = 'green' | 'red' | 'amber' | 'blue' | 'indigo' | 'purple' | 'slate';

const TONE_CLASSES: Record<Tone, string> = {
  green: 'bg-[#dcfce7] text-[#15803d]',
  red: 'bg-[#fee2e2] text-[#991b1b]',
  amber: 'bg-[#fef3c7] text-[#92400e]',
  blue: 'bg-[#dbeafe] text-[#1d4ed8]',
  indigo: 'bg-[#e0e7ff] text-[#3730a3]',
  purple: 'bg-[#f3e8ff] text-[#6b21a8]',
  slate: 'bg-[#f1f5f9] text-[#334155]',
};

export const Badge: React.FC<{ label: string; tone?: Tone; className?: string }> = ({
  label,
  tone = 'slate',
  className = '',
}) => (
  <span
    className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold tracking-[0.1px] whitespace-nowrap ${TONE_CLASSES[tone]} ${className}`}
  >
    {label}
  </span>
);

export function toneForTxnType(type: string): Tone {
  switch (type) {
    case 'Income':
      return 'green';
    case 'Expense':
      return 'red';
    case 'Borrow':
      return 'indigo';
    case 'Lend':
      return 'amber';
    case 'Transfer':
      return 'blue';
    case 'Inter-Company':
      return 'purple';
    case 'Employee Loan':
      return 'blue';
    case 'Partner Withdraw':
      return 'slate';
    default:
      return 'slate';
  }
}

export function toneForStatus(status: string): Tone {
  switch (status) {
    case 'Paid':
    case 'Completed':
    case 'Active':
    case 'Closed':
    case 'Settled':
      return 'green';
    case 'Partially Paid':
    case 'Pending Approval':
    case 'Invited':
    case 'Pending':
      return 'amber';
    case 'Overdue':
    case 'Expired':
    case 'Rejected':
      return 'red';
    default:
      return 'slate';
  }
}
