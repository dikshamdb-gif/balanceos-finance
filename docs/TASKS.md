# Task list

Agreed work, done one at a time and only when asked for. Nothing here is started until its status says so.

| # | Task | Status |
|---|---|---|
| 1 | Employee folder with sub-accounts | Built, waiting for approval |
| 2 | Reimbursement (paid by employee) | Built, waiting for approval |
| 3 | Service-wise tracking and comparison | To do |
| 4 | Folder profile with linked records | To do |
| 5 | Recurring clients and next invoice | To do |
| 6 | GST / TDS rates in Settings | To do |
| 7 | Employee loan policy | To do |
| 8 | Loan deduction start month | Built with task 1, waiting for approval |
| 9 | Invoice preview, sharing and branding | To do |
| 10 | HRMS, Payroll and Trackline integration | Future |
| 11 | AI analysis and forecasting | Future |

Suggested order: 1 and 2, then 8 and 7, 6 and 9, 4 and 5, 3, then a database, then 10 and 11.
Before 3 and 11: Dashboard income, expense and profit still include GST, so profit would be wrong there too.

## Design screens for Figma
When a module is called final, hand over its screens in a form Figma can import and edit (SVG, or HTML for the html.to.design plugin).
- Same UI as the app, taken from the real screens at 1440px wide.
- Every new or changed screen of the module, with popups, empty and error states.
- Clear file and layer names, one folder per module. Try one screen in Figma first.
- Not before the module is called final.

## 1. Employee folder with sub-accounts
- One folder per employee, inside the employee's own company. "What is this for?" decides how an entry counts.
- Salary, Bonus, Compensation: expense, each shown separately.
- Employee Loan: not an expense, the employee owes the company. Borrow: not an expense, the company owes the employee.
- Reimbursement: see task 2.
- Appraisal: not a payment. Changes the monthly salary from a chosen date; salaries already paid stay.
- Adding an entry: choose the employee, choose what it is for, and see only the fields that type needs.
- Folder page: totals for paid salary and bonus, employee owes us, we owe employee. Tabs: All, Salary, Bonus, Compensation, Loan, Borrow, Reimbursement, each with its total.
- Salary with EMI: salary 50,000 and EMI 10,000 means the bank pays 40,000, the expense is 50,000 and the loan falls by 10,000.
- Existing loans appear under Loan. Other old entries stay under All until sorted. No balance changes.
- Folder totals match Dashboard and Banking.
- Layout follows the owner's wireframe: four cards, then tabs (All Transactions, Salary, Employee Loan, Borrow, Reimbursement), then one table. The cards belong to the open tab: a loan shows active, given, recovered and outstanding, and each entry shows the balance left after it. A cleared balance shows zero; the record stays. Add Subfolder adds a tab, for example Travel, which counts as a normal expense.
- Add Entry opens one popup; its fields follow the Entry Type. In a new transaction, typing the employee's name lists "Rohan – Salary" and so on and opens the same popup.
- A reimbursement, loan or borrowing stays open until it is fully paid back.
- Employee Loan and Lend are separate tabs with separate records. Settings, Loan Policy has a switch: on (the default), an employee can only get an Employee Loan and choosing one while lending shows an alert; off, both are allowed.
- The same subfolders are offered in bank import, in Incomplete and in Edit. Bonus and compensation are not subfolders: they are chosen under "Salary For" and kept in Salary.
- Not included: PF, ESI, salary TDS, payslips.

## 2. Reimbursement (paid by employee)
- An employee buys something for the company with their own money and is paid back later.
- Add Expense gets "Paid By": Company or Employee. Employee asks for the employee, who approved it and the bill.
- The expense counts once, on the purchase date, under its real category (for example Subscription). The bank does not change that day.
- The amount shows as owed to the employee. It can be repaid in parts, and a repayment is not an expense again.
- Can be added from Add Expense or from the employee folder; both make the same entry.

## 3. Service-wise tracking and comparison
- A folder per service (for example WordPress, Shopify, UI/UX) with its income and expenses by category.
- Number of employees on the service and what they cost.
- Profit or loss per service, comparison between services, and different periods.

## 4. Folder profile with linked records
- Basic details of the folder and everything linked to it in one place.
- Invoices: paid, unpaid, partly paid, overdue. Loans: active, pending, closed, with the amount left.
- Income, expenses, history, total to receive and to pay. Each record opens from here.

## 5. Recurring clients and next invoice
- While adding a client: one-time, recurring or project-based; how often billed, agreed amount, start and end date. Can be changed later.
- The client shows previous, current and upcoming invoices, with the next invoice date and expected amount.
- Example: 50,000 a month. Once this month's invoice is made, next month's shows as upcoming.

## 6. GST / TDS rates in Settings
- Add, edit and switch off tax types and percentages, and choose the default.
- Effective dates and a change history. Old entries keep the rate they were made with.

## 7. Employee loan policy
- Set in Settings: whether a second loan is allowed while one is running, the waiting period after a loan ends (for example 6 months), highest amount and longest tenure.
- Checked while adding a loan. A refusal gives the reason and the next eligible date.

## 8. Loan deduction start month
- Choose the month and year deductions start, separate from the date the loan was given.
- Show the installment, the last month, the full schedule, and what is paid and pending.
- Example: 10,000 given in November 2026 for 5 months, starting January 2027: 2,000 a month until May 2027, nothing in November and December.

## 9. Invoice preview, sharing and branding
- See the full invoice before saving it. Edit it, download it as PDF and share it with the client. Older invoices stay available.
- Settings: company name, logo, address, contact, GSTIN, PAN, bank and payment details, numbering and prefix, terms, signature, footer and notes.
- New invoices use the current settings. Invoices already issued keep the details they were issued with.

## 10. HRMS, Payroll and Trackline integration (future, needs a database)
- Payroll: loan installments and reimbursements show while salary is made; once paid, Finance updates by itself.
- HRMS: one employee profile across products. An employee raises a reimbursement ticket, it is approved, and it appears in the employee's folder and in payroll.
- Trackline: approved billable hours x hourly rate makes the invoice (100 hours x $25 = $2,500). Hours are then marked billed, never billed twice, and payment status syncs both ways.

## 11. AI analysis and forecasting (future, needs a database)
- Trends in income, expense, profit and growth against earlier months and years, and a forecast for next year.
- Unusual spending, risks, weak services, and suggestions to cut cost or grow, with graphs. Needs task 3 first.
