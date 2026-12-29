import React, { useState } from 'react';
import { FileUp } from 'lucide-react';
import { useFinance } from '../../context/FinanceContext';
import { detectColumns, importKey, parseDelimited, readRows, type ColumnMap, type StatementRow } from '../../lib/statement';
import { saveFile } from '../../lib/platform';
import { formatDisplayDate, formatINR, todayISO } from '../../utils/format';
import { AccountOptions, Field, inputCls, plainBtn, primaryBtn } from '../ui/Kit';
import { FolderOptions, PartyList, useFolderFor } from './EntryForms';
import { useStartAccount } from './Forms';

type Draft = StatementRow & { party: string; folderId: string; include: boolean; duplicate: boolean };
const FIELDS: Array<[keyof ColumnMap, string]> = [
  ['date', 'Date'],
  ['narration', 'Details'],
  ['ref', 'Reference'],
  ['debit', 'Money out'],
  ['credit', 'Money in'],
  ['amount', 'Amount (one column)'],
  ['type', 'Dr / Cr'],
];

export const ImportWizard: React.FC<{ onDone: () => void }> = ({ onDone }) => {
  const { state, importStatementRows, pushToast } = useFinance();
  const folderFor = useFolderFor();
  const [account, setAccount] = useState(useStartAccount());
  const [name, setName] = useState('');
  const [raw, setRaw] = useState<string[][]>([]);
  const [head, setHead] = useState<ReturnType<typeof detectColumns> | null>(null);
  const [map, setMap] = useState<ColumnMap | null>(null);
  const [rows, setRows] = useState<Draft[] | null>(null);
  const [skipped, setSkipped] = useState<Array<{ line: number; reason: string }>>([]);

  const review = (grid: string[][], headerIndex: number, m: ColumnMap) => {
    const r = readRows(grid, headerIndex, m);
    const known = new Set(state.transactions.filter((t) => t.accountId === account || t.toAccountId === account).map((t) => t.importKey).filter(Boolean));
    const refs = new Set(state.transactions.filter((t) => (t.accountId === account || t.toAccountId === account) && t.utr).map((t) => `${t.utr}|${t.amount}`));
    const seen = new Set<string>();
    setSkipped(r.skipped);
    setRows(
      r.rows.map((x) => {
        const key = importKey(account, x);
        const duplicate = known.has(key) || seen.has(key) || Boolean(x.utr && refs.has(`${x.utr}|${x.amount}`));
        seen.add(key);
        // A known party named in the narration saves typing it again.
        const text = x.narration.toLowerCase();
        const party = [...new Set(state.transactions.filter((t) => t.type === x.type && t.party.length > 3).map((t) => t.party))].find((p) => text.includes(p.toLowerCase())) || '';
        return { ...x, party, folderId: folderFor(party), include: !duplicate, duplicate };
      })
    );
  };
  const load = async (file?: File) => {
    if (!file) return;
    if (/\.(xlsx?|pdf)$/i.test(file.name)) return pushToast('Save the statement as CSV from your bank or Excel, then choose it here', 'error');
    const grid = parseDelimited(await file.text());
    if (grid.length < 2) return pushToast('No rows found in this file', 'error');
    const found = detectColumns(grid);
    setName(file.name);
    setRaw(grid);
    setHead(found);
    setMap(found.map);
    setRows(null);
    if (found.ok) review(grid, found.headerIndex, found.map);
  };
  const chosen = rows?.filter((r) => r.include) || [];
  const edit = (line: number, p: Partial<Draft>) => setRows((old) => old && old.map((r) => (r.line === line ? { ...r, ...p } : r)));

  if (!rows)
    return (
      <div className="space-y-4">
        <Field label="Account this statement belongs to">
          <select value={account} onChange={(e) => setAccount(e.target.value)}>
            <AccountOptions />
          </select>
        </Field>
        <label className={`flex flex-col items-center gap-2 rounded-[10px] border-2 border-dashed border-[#cbd5e1] bg-[#f8fafc] px-6 py-8 text-center text-[13px] focus-within:border-[#004cb6] ${account ? 'cursor-pointer hover:border-[#004cb6]' : 'opacity-50'}`}>
          <FileUp className="h-7 w-7 text-[#004cb6]" />
          <span className="font-semibold">{name || 'Choose the CSV statement'}</span>
          <span className="text-[#64748b]">CSV files from HDFC, ICICI, SBI, Axis and most other banks</span>
          <input
            type="file"
            accept=".csv,.tsv,.txt"
            disabled={!account}
            className="visually-hidden"
            onChange={(e) => {
              void load(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
        </label>
        {head && map && (
          <div className="space-y-3">
            <p className="text-[13px] font-medium text-[#b45309]">Tell us which column is which:</p>
            <div className="grid gap-3 sm:grid-cols-3">
              {FIELDS.map(([k, label]) => (
                <Field key={k} label={label}>
                  <select value={map[k]} onChange={(e) => setMap({ ...map, [k]: Number(e.target.value) })}>
                    <option value={-1}>Not in file</option>
                    {head.header.map((h, i) => (
                      <option key={i} value={i}>
                        {h || `Column ${i + 1}`}
                      </option>
                    ))}
                  </select>
                </Field>
              ))}
            </div>
            <button type="button" className={primaryBtn} disabled={map.date < 0 || (map.amount < 0 && map.debit < 0 && map.credit < 0)} onClick={() => review(raw, head.headerIndex, map)}>
              Read rows
            </button>
          </div>
        )}
        <button type="button" className="text-[12px] font-medium text-[#004cb6] hover:underline" onClick={() => void saveFile('sample-statement.csv', `Date,Narration,Ref No,Withdrawal,Deposit\n${todayISO().split('-').reverse().join('/')},NEFT CLIENT PAYMENT,N0001,,"1,18,000.00"\n${todayISO().split('-').reverse().join('/')},OFFICE INTERNET BILL,U0002,"2,360.00",\n`)}>
          Download a sample file
        </button>
      </div>
    );

  return (
    <div className="space-y-4">
      <p className="text-[13px] text-[#475569]">
        {name}: {rows.length} rows read
        {rows.some((r) => r.duplicate) && `, ${rows.filter((r) => r.duplicate).length} already in the books and left out`}
        {skipped.length > 0 && `, ${skipped.length} lines skipped`}. Rows without a party go to Incomplete.
      </p>
      {skipped.length > 0 && (
        <details className="text-[12px] text-[#64748b]">
          <summary className="cursor-pointer">See skipped lines</summary>
          <ul className="mt-1 max-h-24 overflow-auto">
            {skipped.map((s) => (
              <li key={s.line}>
                Line {s.line}: {s.reason}
              </li>
            ))}
          </ul>
        </details>
      )}
      <PartyList id="import-parties" />
      <div className="table-wrapper max-h-[46vh] overflow-auto rounded-[8px] border border-[#e2e8f0]">
        <table className="w-full min-w-[820px] text-left text-[12px] tabular-nums">
          <thead className="sticky top-0 bg-[#f8fafc] text-[11px] font-semibold uppercase text-[#64748b]">
            <tr>
              {['', 'Date', 'Details', 'Party', 'Folder', 'Amount'].map((h, i) => (
                <th key={i} scope="col" className={`px-3 py-2 ${h === 'Amount' ? 'text-right' : ''}`}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#e2e8f0]">
            {rows.map((r) => (
              <tr key={r.line} className={r.include ? '' : 'text-[#64748b]'}>
                <td className="px-3 py-2">
                  <input type="checkbox" aria-label={`Import line ${r.line}`} checked={r.include} onChange={(e) => edit(r.line, { include: e.target.checked })} className="h-4 w-4 accent-[#004cb6]" />
                </td>
                <td className="whitespace-nowrap px-3 py-2">{formatDisplayDate(r.date)}</td>
                <td className="max-w-[240px] px-3 py-2">
                  <span className="line-clamp-2">{r.narration}</span>
                  {r.duplicate && <span className="font-medium text-[#b45309]">Already added</span>}
                </td>
                <td className="px-3 py-2">
                  <input list="import-parties" aria-label={`Line ${r.line} party`} value={r.party} onChange={(e) => edit(r.line, { party: e.target.value, folderId: folderFor(e.target.value) || r.folderId })} className={`${inputCls} !px-2 !py-1`} />
                </td>
                <td className="px-3 py-2">
                  <select aria-label={`Line ${r.line} folder`} value={r.folderId} onChange={(e) => edit(r.line, { folderId: e.target.value })} className={`${inputCls} !px-2 !py-1`}>
                    <FolderOptions />
                  </select>
                </td>
                <td className={`whitespace-nowrap px-3 py-2 text-right font-semibold ${r.type === 'Income' ? 'text-[#16a34a]' : 'text-[#dc2626]'}`}>
                  {r.type === 'Income' ? '+' : '-'} {formatINR(r.amount)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!rows.length && <p className="p-6 text-center text-[13px] text-[#64748b]">No usable rows. Check the columns and try again.</p>}
      </div>
      <div className="flex flex-wrap justify-between gap-2 border-t border-[#e2e8f0] pt-4">
        <button type="button" className={plainBtn} onClick={() => setRows(null)}>
          Back
        </button>
        <button
          type="button"
          className={primaryBtn}
          disabled={!chosen.length}
          onClick={() => {
            const ok = importStatementRows(
              '',
              account,
              chosen.map(({ line, date, narration, type, amount, utr, party, folderId }) => ({ line, date, narration, type, amount, utr, party, folderId: folderId || undefined }))
            );
            if (ok) onDone();
          }}
        >
          Import {chosen.length} rows
        </button>
      </div>
    </div>
  );
};
