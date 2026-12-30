import React, { useEffect, useMemo, useState } from 'react';
import { Trash2, UserPlus } from 'lucide-react';
import { ADMIN_ROLE_ID, useFinance } from '../../context/FinanceContext';
import { activePartners, barredRole, drawRefusal, drawable, drawingRoles, member, roleOf } from '../../lib/partners';
import { useKept } from '../../context/trail';
import { inPeriod } from '../../lib/ledger';
import type { PartnerProfile } from '../../types/finance';
import { currentMonthISO, formatDisplayDate, formatINR } from '../../utils/format';
import { WithdrawForm } from '../forms/Forms';
import { Badge, toneForStatus } from '../ui/Badge';
import { Bar, EmptyState, Field, FilterSelect, FormFoot, MonthPager, PageHead, SearchBox, PagedTable, Strip, Toolbar, Two, card, plainBtn, primaryBtn, rowBtn, rowCls, usageTone, useConfirm, usePeriods } from '../ui/Kit';
import { Modal } from '../ui/Modal';

const PartnerForm: React.FC<{ partner?: PartnerProfile; onDone: () => void }> = ({ partner, onDone }) => {
  const { state, savePartner } = useFinance();
  const roles = drawingRoles(state);
  /** Set when the partner is in the team: their name, email and role are kept there. */
  const known = partner && member(state, partner);
  const [f, setF] = useState({
    name: known?.name || partner?.name || '',
    email: known?.email || partner?.email || '',
    role: known?.role || (roles.find((r) => r.name === partner?.roleTitle) || roles.find((r) => r.id !== ADMIN_ROLE_ID) || roles[0])?.name || '',
    limit: String(partner?.monthlyLimit ?? state.withdrawalPolicy.globalMonthlyLimit),
  });
  const set = (p: Partial<typeof f>) => setF({ ...f, ...p });
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        const limit = Number(f.limit) || 0;
        if (savePartner({ name: f.name, email: f.email, roleTitle: f.role, monthlyLimit: limit, annualLimit: limit * 12 }, partner?.id)) onDone();
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Partner name">
          <input required disabled={Boolean(known)} value={f.name} onChange={(e) => set({ name: e.target.value })} />
        </Field>
        <Field label="Email">
          <input type="email" required disabled={Boolean(known)} value={f.email} onChange={(e) => set({ email: e.target.value })} />
        </Field>
        <Field label="Role">
          <select required disabled={Boolean(known)} value={f.role} onChange={(e) => set({ role: e.target.value })}>
            {roles.map((r) => (
              <option key={r.id}>{r.name}</option>
            ))}
          </select>
        </Field>
        <Field label="Monthly limit (₹)">
          <input type="number" min="1" required value={f.limit} onChange={(e) => set({ limit: e.target.value })} />
        </Field>
      </div>
      <p className="text-[12px] text-[#475569]">{known ? 'Name and role are changed in Settings, Users & Access.' : 'They are added to Users & Access too, and sign in with this email to record their own withdrawals.'}</p>
      <FormFoot onCancel={onDone} save="Save partner" />
    </form>
  );
};

export const WithdrawalsPage: React.FC = () => {
  const { state, isAdmin, deletePartner, approveWithdrawal, rejectWithdrawal, here, goTo, goBack } = useFinance();
  const confirm = useConfirm();
  const periods = usePeriods();
  const [search, setSearch] = useKept('withdrawals.search', '');
  const [status, setStatus] = useKept('withdrawals.status', 'all');
  const [period, setPeriod] = useKept('withdrawals.period', 'all');
  const openId = here.view && here.view.kind !== 'new' ? here.view.id : null;
  const setOpenId = (id: string) => goTo('withdrawals', { kind: 'open', id });
  const [paying, setPaying] = useState(false);
  const [editing, setEditing] = useState<PartnerProfile | 'new' | null>(null);
  const month = currentMonthISO();

  const cards = useMemo(
    () =>
      state.partners.map((p) => {
        const limit = p.monthlyLimit || state.withdrawalPolicy.globalMonthlyLimit;
        const drawn = state.withdrawals.filter((w) => w.partnerId === p.id && w.status === 'Completed' && w.date.startsWith(month)).reduce((n, w) => n + w.amount, 0);
        return { p, limit, drawn, left: Math.max(0, limit - drawn), pct: limit > 0 ? Math.round((drawn / limit) * 100) : 0 };
      }),
    [state.partners, state.withdrawals, state.withdrawalPolicy.globalMonthlyLimit, month]
  );
  const active = new Set(activePartners(state).map((p) => p.id));
  const listed = cards.filter((c) => active.has(c.p.id));
  const nameOf = (id: string) => state.partners.find((p) => p.id === id)?.name || '—';
  const q = search.trim().toLowerCase();
  const rows = state.withdrawals.filter(
    (w) =>
      (state.selectedCompanyId === 'all' || w.companyId === state.selectedCompanyId) &&
      (!openId || w.partnerId === openId) &&
      (status === 'all' || w.status === status) &&
      inPeriod(w.date, period, periods.start) &&
      (!q || `${nameOf(w.partnerId)} ${w.utr} ${w.remarks} ${w.withdrawalType}`.toLowerCase().includes(q))
  );
  const open = cards.find((c) => c.p.id === openId);
  const tag = (pct: number) => (pct > 100 ? <Badge label="Over limit" tone="red" /> : pct >= 80 ? <Badge label={pct === 100 ? 'At limit' : 'Near limit'} tone="red" /> : <Badge label="Active" tone="green" />);
  const table = (
    <PagedTable name="list" noun="withdrawals" resetKey={[openId, search, status, period, state.selectedCompanyId].join('|')}
      className={card}
      heads={['Txn Date & Ref', 'Partner', 'Account', 'Type', 'Remarks', 'Amount>']}
      empty={!rows.length && <EmptyState title="No withdrawals here" text="Change the filters, or record one with Withdraw." />}
    >
      {rows.map((w) => (
        <tr
          key={w.id}
          className={rowCls}
          onClick={() => {
            const t = state.transactions.find((x) => x.withdrawalId === w.id);
            if (!t) return;
            goTo('transactions', { kind: 'open', id: t.id });
          }}
        >
          <td className="whitespace-nowrap">
            <Two a={formatDisplayDate(w.date)} b={w.utr} mono />
          </td>
          <td className="font-medium">{nameOf(w.partnerId)}</td>
          <td>{state.accounts.find((a) => a.id === w.accountId)?.displayName || '—'}</td>
          <td>{w.withdrawalType}</td>
          <td className="text-[#475569]">{w.remarks}</td>
          <td className="whitespace-nowrap text-right">
            <p className="font-medium">{formatINR(w.amount)}</p>
            {w.status !== 'Completed' && (
              <p className="mt-1">
                <Badge label={w.status} tone={toneForStatus(w.status)} />
              </p>
            )}
            {w.status === 'Pending Approval' && isAdmin && (
              <p className="mt-2 space-x-2" onClick={(e) => e.stopPropagation()}>
                <button type="button" className={rowBtn} onClick={() => rejectWithdrawal(w.id)}>
                  Reject
                </button>
                <button
                  type="button"
                  className={`${rowBtn} !bg-[#004cb6] !text-white`}
                  onClick={async () => {
                    if (await confirm({ title: 'Approve and pay?', text: `${formatINR(w.amount)} goes to ${nameOf(w.partnerId)} from ${state.accounts.find((a) => a.id === w.accountId)?.displayName}.`, confirmLabel: 'Approve' })) approveWithdrawal(w.id);
                  }}
                >
                  Approve
                </button>
              </p>
            )}
          </td>
        </tr>
      ))}
    </PagedTable>
  );
  const modals = (
    <>
      <Modal open={paying} onClose={() => setPaying(false)} title="Record Partner Withdrawal" maxWidthClass="max-w-[720px]">
        <WithdrawForm partnerId={openId || undefined} onDone={() => setPaying(false)} onCancel={() => setPaying(false)} />
      </Modal>
      <Modal open={editing !== null} onClose={() => setEditing(null)} title={editing === 'new' ? 'Add Partner' : 'Edit Partner'}>
        {editing && <PartnerForm partner={editing === 'new' ? undefined : editing} onDone={() => setEditing(null)} />}
      </Modal>
    </>
  );

  if (open) {
    const role = barredRole(state, open.p);
    return (
      <div className="space-y-5">
        <PageHead title={open.p.name} sub={[open.p.email, roleOf(state, open.p)].filter(Boolean).join(' • ')} onBack={goBack} chips={open.p.removed ? <Badge label="Removed" tone="slate" /> : role ? <Badge label={`${role}, not a partner`} tone="slate" /> : !member(state, open.p) ? <Badge label={open.p.email ? 'Access removed' : 'Email needed'} tone="amber" /> : tag(open.pct)}>
          <SearchBox label="Search withdrawals" value={search} onChange={setSearch} />
          <MonthPager value={period} onChange={setPeriod} />
          {isAdmin && !open.p.removed && (
            <button
              type="button"
              className={`${plainBtn} !text-[#dc2626]`}
              onClick={async () => {
                const kept = state.withdrawals.some((w) => w.partnerId === open.p.id) ? ' Their old withdrawals stay in the list, so bank balances do not change.' : '';
                const login = member(state, open.p) ? ' Their login stays in Settings, Users & Access.' : '';
                if (await confirm({ title: `Remove ${open.p.name}?`, text: `They leave the partner list and nothing more can be withdrawn in their name.${kept}${login}`, confirmLabel: 'Remove partner', danger: true })) if (deletePartner(open.p.id)) goBack();
              }}
            >
              <Trash2 className="h-4 w-4" /> Remove
            </button>
          )}
          {isAdmin && !role && !open.p.removed && (
            <button type="button" onClick={() => setEditing(open.p)} className={plainBtn}>
              {member(state, open.p) ? 'Edit Limit' : open.p.email ? 'Give Access' : 'Add Email'}
            </button>
          )}
          {!drawRefusal(state, open.p) && (
            <button type="button" onClick={() => setPaying(true)} className={primaryBtn}>
              Withdraw
            </button>
          )}
        </PageHead>
        <Strip
          items={[
            { label: 'Monthly Limit', value: formatINR(open.limit) },
            { label: 'Total Withdrawn', note: 'This month', value: formatINR(open.drawn), color: usageTone(open.pct).text },
            { label: 'Remaining Drawing Limit', value: formatINR(open.left), color: usageTone(open.pct).text },
          ]}
        />
        <div className={`${card} p-4`}>
          <div className="mb-2 flex justify-between text-[13px] font-medium">
            <span>Monthly Drawing Limit Used</span>
            <span className={usageTone(open.pct).text}>{open.pct}%</span>
          </div>
          <Bar pct={open.pct} color={usageTone(open.pct).bar} />
        </div>
        {table}
        {modals}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <Toolbar label="Search withdrawals" search={search} onSearch={setSearch}>
        <FilterSelect label="Status" value={status} onChange={setStatus} options={[['all', 'All Status'], ['Completed', 'Completed'], ['Pending Approval', 'Pending Approval'], ['Rejected', 'Rejected']]} />
        {isAdmin && (
          <button type="button" onClick={() => setEditing('new')} className={plainBtn}>
            <UserPlus className="h-4 w-4" /> Add Partner
          </button>
        )}
        <button type="button" onClick={() => setPaying(true)} disabled={!drawable(state).length} className={primaryBtn}>
          Withdraw
        </button>
      </Toolbar>
      {!listed.length ? (
        <div className={card}>
          <EmptyState title="Add your partners first" text="Each partner gets a monthly limit. Withdrawals above it wait for approval." action={isAdmin ? { label: 'Add Partner', onClick: () => setEditing('new') } : undefined} />
        </div>
      ) : (
        <div className={`${card} grid p-2 md:grid-cols-2 xl:grid-cols-3`}>
          {listed.map(({ p, limit, drawn, left, pct }) => (
            <button key={p.id} type="button" onClick={() => setOpenId(p.id)} className="min-w-0 rounded-[8px] p-4 text-left hover:bg-[#f8fafc]">
              <span className="flex items-start justify-between gap-2">
                <span className="min-w-0">
                  <span className="block truncate text-[15px] font-semibold">{p.name}</span>
                  <span className="mt-0.5 block truncate text-[12px] text-[#475569]">{[p.email, roleOf(state, p)].filter(Boolean).join(' • ')}</span>
                </span>
                {member(state, p) ? tag(pct) : <Badge label={p.email ? 'Access removed' : 'Email needed'} tone="amber" />}
              </span>
              <span className="mt-4 grid grid-cols-2 gap-3 text-[12px]">
                <span>
                  <span className="block text-[#475569]">Monthly Limit</span>
                  <span className="mt-1 block text-[14px] font-semibold">{formatINR(limit)}</span>
                </span>
                <span>
                  <span className="block text-[#475569]">Remaining Limit</span>
                  <span className={`mt-1 block text-[14px] font-semibold ${usageTone(pct).text}`}>{formatINR(left)}</span>
                </span>
              </span>
              <span className="mb-1.5 mt-3 flex justify-between text-[12px] text-[#475569]">
                <span>Withdrawn: {formatINR(drawn)}</span>
                <span className={`font-semibold ${usageTone(pct).text}`}>{pct}%</span>
              </span>
              <Bar pct={pct} color={usageTone(pct).bar} />
            </button>
          ))}
        </div>
      )}
      {table}
      {modals}
    </div>
  );
};
