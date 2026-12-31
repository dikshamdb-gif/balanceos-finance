import React, { useState } from 'react';
import { Check, Upload } from 'lucide-react';
import { useFinance } from '../../context/FinanceContext';
import { detectColumns, importKey, parseDelimited, readRows, type ColumnMap, type StatementRow } from '../../lib/statement';
import { saveFile } from '../../lib/platform';
import { formatDisplayDate, formatINR, todayISO } from '../../utils/format';
import { Badge } from '../ui/Badge';
import { Icon } from '../ui/Icon';
import { AccountOptions, Field, FormFoot, PageHead, Section, Table, Tile, card, inputCls, linkBtn, plainBtn } from '../ui/Kit';
import { alreadyBooked, isReady, type BankChoice } from '../../lib/categorize';
import { cashLegs } from '../../lib/ledger';
import { ExtraCell, KindSelect, TargetCell, useSettleParty, useSuggest } from './BankCategory';
import { useStartAccount } from './Forms';

type Draft = StatementRow & { choice: BankChoice; include: boolean; duplicate: string };
const FIELDS: Array<[keyof ColumnMap, string]> = [
  ['date', 'Transaction Date (Required)'],
  ['narration', 'Description / Narration (Required)'],
  ['ref', 'Reference / UTR No.'],
  ['debit', 'Debit / Expense Amount (₹)'],
  ['credit', 'Credit / Income Amount (₹)'],
  ['amount', 'Amount (single column)'],
  ['type', 'Dr / Cr marker'],
];
const STEPS = ['Upload Statement File', 'Map Statement Column', 'Verify & Import transaction'];

export const ImportWizard: React.FC<{ onDone: () => void }> = ({ onDone }) => {
  const { state, importStatementRows, pushToast } = useFinance();
  const settle = useSettleParty();
  const guess = useSuggest();
  const [account, setAccount] = useState(useStartAccount());
  const [step, setStep] = useState(0);
  const [file, setFile] = useState<{ name: string; size: number } | null>(null);
  const [raw, setRaw] = useState<string[][]>([]);
  const [head, setHead] = useState<ReturnType<typeof detectColumns> | null>(null);
  const [map, setMap] = useState<ColumnMap | null>(null);
  const [rows, setRows] = useState<Draft[]>([]);
  const [skipped, setSkipped] = useState<Array<{ line: number; reason: string }>>([]);

  const load = async (f?: File) => {
    if (!f) return;
    if (/\.(xlsx?|pdf)$/i.test(f.name)) return pushToast('Save the statement as CSV from your bank or Excel, then choose it here', 'error');
    const grid = parseDelimited(await f.text());
    if (grid.length < 2) return pushToast('No rows found in this file', 'error');
    const found = detectColumns(grid);
    setFile({ name: f.name, size: f.size });
    setRaw(grid);
    setHead(found);
    setMap(found.map);
  };
  const review = () => {
    if (!head || !map) return;
    if (map.date < 0 || map.narration < 0) return pushToast('Choose the date and description columns', 'error');
    if (map.amount < 0 && map.debit < 0 && map.credit < 0) return pushToast('Choose the debit and credit columns', 'error');
    const r = readRows(raw, head.headerIndex, map);
    const here = state.transactions.filter((t) => t.accountId === account || t.toAccountId === account);
    const known = new Set(here.flatMap((t) => [t.importKey, t.mirror?.importKey]).filter(Boolean));
    const refs = new Set(here.filter((t) => t.utr).map((t) => `${t.utr}|${t.amount}`));
    const seen = new Set<string>();
    const used = new Set<string>();
    setSkipped(r.skipped);
    setRows(
      r.rows.map((x) => {
        const key = importKey(account, x);
        const dir = x.type === 'Income' ? 'in' : 'out';
        const exact = known.has(key) || seen.has(key) || Boolean(x.utr && refs.has(`${x.utr}|${x.amount}`));
        const alike = exact ? undefined : alreadyBooked(here, cashLegs, { accountId: account, dir, amount: x.amount, date: x.date }, used);
        if (alike) used.add(alike.id);
        const duplicate = exact ? 'Already in the books' : alike ? `Looks like ${alike.txnCode}. Tick it if it is a separate payment.` : '';
        seen.add(key);
        return { ...x, choice: guess(x.narration, dir, account), include: !duplicate, duplicate };
      })
    );
    setStep(2);
  };
  const chosen = rows.filter((r) => r.include);
  const edit = (line: number, p: Partial<Draft>) => setRows((old) => old.map((r) => (r.line === line ? { ...r, ...p } : r)));
  const cat = (r: Draft) => ({ value: r.choice, onChange: (choice: BankChoice) => edit(r.line, { choice }), accountId: account, amount: r.amount, date: r.date, dir: r.type === 'Income' ? ('in' as const) : ('out' as const), name: `Line ${r.line}` });
  const fieldOf = (i: number) => (map ? FIELDS.find(([k]) => map[k] === i)?.[0] || '' : '');
  const setField = (i: number, k: string) =>
    setMap((m) => {
      if (!m) return m;
      const next = { ...m };
      for (const [f] of FIELDS) if (next[f] === i) next[f] = -1;
      if (k) next[k as keyof ColumnMap] = i;
      return next;
    });
  const fileRow = file && (
    <div className="flex items-center justify-between gap-3 rounded-[8px] border border-[#e2e8f0] px-4 py-3 text-[13px]">
      <span className="flex min-w-0 items-center gap-2">
        <Icon name="attachment" className="text-[#64748b]" />
        <span className="truncate font-medium">{file.name}</span>
        <span className="shrink-0 text-[12px] text-[#64748b]">
          {Math.max(1, Math.round(file.size / 1024))} KB • {Math.max(0, raw.length - (head?.headerIndex ?? 0) - 1)} rows
        </span>
      </span>
      <button type="button" aria-label="Remove file" className="text-[#94a3b8] hover:text-[#b91c1c]" onClick={() => (setFile(null), setStep(0))}>
        <Icon name="delete" />
      </button>
    </div>
  );

  return (
    <form
      className="flex min-h-[calc(100dvh-136px)] flex-col gap-6"
      onSubmit={async (e) => {
        e.preventDefault();
        if (step === 0) return file ? setStep(1) : pushToast('Choose your bank statement first', 'error');
        if (step === 1) return review();
        if (!chosen.length) return pushToast('Tick at least one row', 'error');
        const ready: Array<StatementRow & { choice: BankChoice }> = [];
        for (const { line, date, narration, type, amount, utr, choice: c } of chosen) {
          const choice = await settle(c, state.accounts.find((a) => a.id === account)?.companyId || '');
          if (!choice) return;
          ready.push({ line, date, narration, type, amount, utr, choice });
          edit(line, { choice });
        }
        if (importStatementRows('', account, ready)) onDone();
      }}
    >
      <PageHead title="Import Bank Statement" onBack={() => (step ? setStep(step - 1) : onDone())} />
      <ol className={`${card} grid gap-3 p-4 sm:grid-cols-3`}>
        {STEPS.map((s, i) => (
          <li key={s} aria-current={i === step ? 'step' : undefined} className="flex items-center gap-3 text-[13px] font-medium">
            <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[12px] ${i < step ? 'bg-[#15803d] text-white' : i === step ? 'bg-[#0b63e5] text-white' : 'bg-[#f1f5f9] text-[#64748b]'}`}>{i < step ? <Check className="h-4 w-4" /> : i + 1}</span>
            <span className={i === step ? '' : 'text-[#64748b]'}>{s}</span>
          </li>
        ))}
      </ol>

      {step === 0 && (
        <Section>
          <div className="mx-auto max-w-[720px] space-y-4">
            <Field label="Bank Account">
              <select required value={account} onChange={(e) => setAccount(e.target.value)}>
                <AccountOptions company={state.selectedCompanyId} />
              </select>
            </Field>
            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                void load(e.dataTransfer.files[0]);
              }}
              className="flex flex-col items-center gap-2 rounded-[8px] border border-dashed border-[#cbd5e1] bg-[#f8fafc] px-6 py-10 text-center"
            >
              <Upload className="h-6 w-6 text-[#64748b]" />
              <p className="text-[14px] font-medium">Drag & drop your bank statement here</p>
              <p className="text-[12px] text-[#64748b]">CSV from HDFC, ICICI, SBI, Axis and most other banks</p>
              <label className={`${plainBtn} mt-1 cursor-pointer`}>
                Browse File
                <input
                  type="file"
                  accept=".csv,.tsv,.txt"
                  className="visually-hidden"
                  onChange={(e) => {
                    void load(e.target.files?.[0]);
                    e.target.value = '';
                  }}
                />
              </label>
            </div>
            {fileRow}
            <button type="button" className={linkBtn} onClick={() => void saveFile('sample-statement.csv', `Date,Narration,Ref No,Withdrawal,Deposit\n${todayISO().split('-').reverse().join('/')},NEFT CLIENT PAYMENT,N0001,,"1,18,000.00"\n${todayISO().split('-').reverse().join('/')},OFFICE INTERNET BILL,U0002,"2,360.00",\n`)}>
              Download sample format
            </button>
          </div>
        </Section>
      )}

      {step === 1 && head && map && (
        <>
          {fileRow}
          <div className={`${card} overflow-hidden`}>
            <Table heads={['Statement Column', 'Sample Data', 'Map To Field', 'Status']}>
              {head.header.map((h, i) => {
                const f = fieldOf(i);
                return (
                  <tr key={i} className="[&>td]:px-4 [&>td]:py-2.5">
                    <td className="font-medium">{h || `Column ${i + 1}`}</td>
                    <td className="max-w-[280px] truncate text-[#475569]">{raw.slice(head.headerIndex + 1).find((r) => r[i]?.trim())?.[i] || '—'}</td>
                    <td className="min-w-[230px]">
                      <select aria-label={`Field for ${h || `column ${i + 1}`}`} value={f} onChange={(e) => setField(i, e.target.value)} className={`${inputCls} !h-[32px] !text-[12px]`}>
                        <option value="">Ignore Column</option>
                        {FIELDS.map(([k, l]) => (
                          <option key={k} value={k}>
                            {l}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td>
                      <Badge label={f ? 'Matched' : 'Ignored'} tone={f ? 'green' : 'slate'} />
                    </td>
                  </tr>
                );
              })}
            </Table>
          </div>
        </>
      )}

      {step === 2 && (
        <>
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <Tile label="Detected Rows" value={String(rows.length)} note={skipped.length ? `${skipped.length} unreadable` : undefined} />
            <Tile label="Auto-Matched" value={String(rows.filter((r) => isReady(r.choice) && !r.duplicate).length)} color="text-[#15803d]" />
            <Tile label="Needs Category" value={String(chosen.filter((r) => !isReady(r.choice)).length)} color="text-[#b45309]" />
            <Tile label="Duplicates Skipped" value={String(rows.filter((r) => r.duplicate).length)} />
          </div>
          <div className={`${card} overflow-hidden`}>
            <h3 className="px-4 py-3 text-[14px] font-semibold">Statement Review & Matches</h3>
            <Table heads={['', 'Transaction Date', 'Bank Narration / Description', 'Type', 'Party / Category', 'GST / Month', 'UTR / REF', 'Amount>']} empty={!rows.length && <p className="p-8 text-center text-[13px] text-[#64748b]">No usable rows. Go back and check the columns.</p>}>
              {rows.map((r) => (
                <tr key={r.line} className={`[&>td]:px-4 [&>td]:py-2.5 ${r.include ? '' : 'text-[#94a3b8]'}`}>
                  <td>
                    <input type="checkbox" aria-label={`Import line ${r.line}`} checked={r.include} onChange={(e) => edit(r.line, { include: e.target.checked })} className="round-check" />
                  </td>
                  <td className="whitespace-nowrap">{formatDisplayDate(r.date)}</td>
                  <td className="max-w-[300px]">
                    <span className="line-clamp-2">{r.narration}</span>
                    {r.duplicate && <span className="font-medium text-[#b45309]">{r.duplicate}</span>}
                  </td>
                  <td className="min-w-[220px]">
                    <KindSelect {...cat(r)} />
                  </td>
                  <td className="min-w-[220px]">
                    <TargetCell {...cat(r)} />
                  </td>
                  <td className="w-[130px] min-w-[130px]">
                    <ExtraCell {...cat(r)} />
                  </td>
                  <td className="font-mono">{r.utr || '—'}</td>
                  <td className={`whitespace-nowrap text-right font-medium ${r.type === 'Income' ? 'text-[#15803d]' : 'text-[#b91c1c]'}`}>
                    {r.type === 'Income' ? '+' : '-'} {formatINR(r.amount)}
                  </td>
                </tr>
              ))}
            </Table>
          </div>
        </>
      )}
      <div className="mt-auto">
        <FormFoot onCancel={onDone} save={step === 2 ? `Import ${chosen.length} Transactions` : 'Continue'} />
      </div>
    </form>
  );
};
