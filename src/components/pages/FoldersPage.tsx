import React, { useMemo, useState } from 'react';
import { Plus, Tags } from 'lucide-react';
import { useFinance } from '../../context/FinanceContext';
import { inPeriod } from '../../lib/ledger';
import type { FolderItem, TagItem, Transaction } from '../../types/finance';
import { formatDisplayDate, formatINR } from '../../utils/format';
import { CompanyOptions, useStartCompany } from '../forms/Forms';
import { Badge } from '../ui/Badge';
import { Icon } from '../ui/Icon';
import { EmptyState, Field, FormFoot, MonthPager, PageHead, Pager, RowMenu, SearchBox, Strip, Table, Toolbar, card, linkBtn, plainBtn, primaryBtn, rowCls, useConfirm, usePaged, usePeriods } from '../ui/Kit';
import { Modal } from '../ui/Modal';

export const TAG_TONE = { blue: 'blue', green: 'green', amber: 'amber', purple: 'purple', rose: 'red' } as const;

const FolderForm: React.FC<{ folder?: FolderItem; onDone: () => void; onTags: () => void }> = ({ folder, onDone, onTags }) => {
  const { state, addFolder, updateFolder } = useFinance();
  const company = useStartCompany();
  const tags = state.tags.filter((t) => t.active || t.id === folder?.tagId);
  const [f, setF] = useState({ name: folder?.name || '', tagId: folder?.tagId || '', description: folder?.description || '', companyId: folder?.companyId || company });
  const set = (p: Partial<typeof f>) => setF({ ...f, ...p });
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        const body = { ...f, name: f.name.trim(), description: f.description.trim() };
        if (folder ? updateFolder(folder.id, body) : addFolder(body)) onDone();
      }}
    >
      <Field label="Name">
        <input required placeholder="Vendor, client or project" value={f.name} onChange={(e) => set({ name: e.target.value })} />
      </Field>
      <div className="relative">
        <Field label="Tag">
          <select value={f.tagId} onChange={(e) => set({ tagId: e.target.value })}>
            <option value="">No tag</option>
            {tags.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </Field>
        <button type="button" onClick={onTags} className={`${linkBtn} absolute right-0 top-0`}>
          Manage Tag
        </button>
      </div>
      {state.companies.length > 1 && (
        <Field label="Company">
          <select value={f.companyId} onChange={(e) => set({ companyId: e.target.value })}>
            <CompanyOptions />
          </select>
        </Field>
      )}
      <Field label="Description">
        <textarea rows={3} value={f.description} onChange={(e) => set({ description: e.target.value })} />
      </Field>
      <FormFoot onCancel={onDone} />
    </form>
  );
};

const TagForm: React.FC<{ tag?: TagItem; onDone: () => void }> = ({ tag, onDone }) => {
  const { addTag, updateTag } = useFinance();
  const [t, setT] = useState({ name: tag?.name || '', description: tag?.description || '', color: tag?.color || ('blue' as TagItem['color']), active: tag?.active ?? true });
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        const body = { ...t, name: t.name.trim(), description: t.description.trim() };
        if (tag ? updateTag(tag.id, body) : addTag(body)) onDone();
      }}
    >
      <Field label="Tag Name">
        <input required value={t.name} onChange={(e) => setT({ ...t, name: e.target.value })} />
      </Field>
      <Field label="Description">
        <textarea rows={3} value={t.description} onChange={(e) => setT({ ...t, description: e.target.value })} />
      </Field>
      <div className="grid grid-cols-2 gap-4">
        <Field label="Status">
          <select value={t.active ? 'on' : 'off'} onChange={(e) => setT({ ...t, active: e.target.value === 'on' })}>
            <option value="on">Active</option>
            <option value="off">Inactive</option>
          </select>
        </Field>
        <Field label="Colour">
          <select value={t.color} onChange={(e) => setT({ ...t, color: e.target.value as TagItem['color'] })}>
            {(['blue', 'green', 'amber', 'purple', 'rose'] as const).map((c) => (
              <option key={c} value={c}>
                {c[0].toUpperCase() + c.slice(1)}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <FormFoot onCancel={onDone} />
    </form>
  );
};

const TagManager: React.FC<{ onEdit: (t: TagItem | 'new') => void }> = ({ onEdit }) => {
  const { state, deleteTag } = useFinance();
  const confirm = useConfirm();
  const [search, setSearch] = useState('');
  const q = search.trim().toLowerCase();
  const rows = state.tags.filter((t) => !q || `${t.name} ${t.description}`.toLowerCase().includes(q));
  const paged = usePaged(rows, 8, q);
  return (
    <div className="space-y-4">
      <Toolbar label="Search tags" search={search} onSearch={setSearch}>
        <button type="button" onClick={() => onEdit('new')} className={primaryBtn}>
          <Plus className="h-4 w-4" /> Add tag
        </button>
      </Toolbar>
      <div className={`${card} overflow-hidden`}>
        <Table heads={['Name', 'Description', 'Status', 'Actions>']} empty={!rows.length && <EmptyState title="No tags here" text="Tags group folders, for example Clients or Office Expense." />}>
          {paged.shown.map((x) => (
            <tr key={x.id} className="[&>td]:px-4 [&>td]:py-3">
              <td className="font-medium">
                <Badge label={x.name} tone={TAG_TONE[x.color]} />
              </td>
              <td className="text-[#475569]">{x.description || '—'}</td>
              <td>
                <Badge label={x.active ? 'Active' : 'Inactive'} tone={x.active ? 'green' : 'slate'} />
              </td>
              <td className="whitespace-nowrap text-right text-[#475569]">
                <button type="button" aria-label={`Edit ${x.name}`} onClick={() => onEdit(x)} className="mr-4 hover:text-[#004cb6]">
                  <Icon name="edit" />
                </button>
                <button
                  type="button"
                  aria-label={`Delete ${x.name}`}
                  onClick={async () => {
                    if (await confirm({ title: `Delete tag "${x.name}"?`, text: 'A tag that folders use can not be deleted. Make it inactive instead.', confirmLabel: 'Delete tag', danger: true })) deleteTag(x.id);
                  }}
                  className="hover:text-[#b91c1c]"
                >
                  <Icon name="delete" />
                </button>
              </td>
            </tr>
          ))}
        </Table>
        <Pager p={paged} noun="tags" />
      </div>
    </div>
  );
};

export const FoldersPage: React.FC = () => {
  const { state, deleteFolder, setSelectedTxnId, setActivePage } = useFinance();
  const confirm = useConfirm();
  const [search, setSearch] = useState('');
  const periods = usePeriods();
  const [find, setFind] = useState('');
  const [period, setPeriod] = useState('all');
  const [tagForm, setTagForm] = useState<TagItem | 'new' | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [form, setForm] = useState<FolderItem | 'new' | null>(null);
  const [tagsOpen, setTagsOpen] = useState(false);

  const stats = useMemo(() => {
    const byFolder = new Map<string, Transaction[]>();
    for (const t of state.transactions) if (t.folderId) byFolder.set(t.folderId, [...(byFolder.get(t.folderId) || []), t]);
    const sum = (list: Transaction[], type: string) => list.filter((t) => t.type === type).reduce((n, t) => n + t.amount, 0);
    return state.folders.map((folder) => {
      const txns = byFolder.get(folder.id) || [];
      return { folder, txns, income: sum(txns, 'Income'), spend: sum(txns, 'Expense'), tag: state.tags.find((t) => t.id === folder.tagId) };
    });
  }, [state.folders, state.tags, state.transactions]);
  const q = search.trim().toLowerCase();
  const rows = stats.filter(({ folder: f }) => (state.selectedCompanyId === 'all' || f.companyId === state.selectedCompanyId) && (!q || `${f.name} ${f.description} ${state.tags.find((t) => t.id === f.tagId)?.name || ''}`.toLowerCase().includes(q)));
  const paged = usePaged(rows, 10, `${q}|${state.selectedCompanyId}`);
  const open = stats.find((x) => x.folder.id === openId);

  const remove = async (x: (typeof stats)[number]) => {
    if (await confirm({ title: `Delete "${x.folder.name}"?`, text: x.txns.length ? `Its ${x.txns.length} entries stay in Transactions without a folder.` : 'It has no entries.', confirmLabel: 'Delete folder', danger: true })) if (deleteFolder(x.folder.id)) setOpenId(null);
  };
  const modals = (
    <>
      <Modal open={form !== null} onClose={() => setForm(null)} title={form === 'new' ? 'Add New' : 'Edit'} maxWidthClass="max-w-[480px]">
        {form && <FolderForm folder={form === 'new' ? undefined : form} onDone={() => setForm(null)} onTags={() => setTagsOpen(true)} />}
      </Modal>
      <Modal open={tagsOpen} onClose={() => setTagsOpen(false)} title="Manage Tags" maxWidthClass="max-w-[1030px]">
        <TagManager onEdit={setTagForm} />
      </Modal>
      <Modal open={tagForm !== null} onClose={() => setTagForm(null)} title={tagForm === 'new' ? 'Add tag' : 'Edit tag'} maxWidthClass="max-w-[480px]">
        {tagForm && <TagForm tag={tagForm === 'new' ? undefined : tagForm} onDone={() => setTagForm(null)} />}
      </Modal>
    </>
  );

  if (open) {
    const w = find.trim().toLowerCase();
    const inMonth = open.txns.filter((t) => inPeriod(t.date, period, periods.start));
    const list = inMonth.filter((t) => !w || `${t.party} ${t.remarks} ${t.txnCode} ${t.amount}`.toLowerCase().includes(w));
    const sum = (type: string) => formatINR(inMonth.filter((t) => t.type === type).reduce((n, t) => n + t.amount, 0));
    return (
      <div className="space-y-5">
        <PageHead title={open.folder.name} sub={open.folder.description} onBack={() => setOpenId(null)} chips={open.tag && <Badge label={open.tag.name} tone={TAG_TONE[open.tag.color]} />}>
          <SearchBox label="Search this folder" value={find} onChange={setFind} />
          <MonthPager value={period} onChange={setPeriod} />
          <RowMenu
            label="More actions"
            items={[
              { label: 'Edit', onClick: () => setForm(open.folder) },
              { label: 'Delete', danger: true, onClick: () => void remove(open) },
            ]}
          />
        </PageHead>
        <Strip
          items={[
            { label: 'Recorded Income', value: sum('Income'), color: 'text-[#15803d]' },
            { label: 'Recorded Spend', value: sum('Expense'), color: 'text-[#b91c1c]' },
          ]}
        />
        <Table className={card} heads={['Transaction Date', 'Vendor / Party', 'Paid Amount', 'Inclusive GST', 'GST Amount', 'Narration / Notes', 'Attachments>']} empty={!list.length && <EmptyState title="No entries here" text="Entries appear when you use this name as the Vendor / Party." />}>
          {list.map((t) => (
            <tr
              key={t.id}
              onClick={() => {
                setSelectedTxnId(t.id);
                setActivePage('transactions');
              }}
              className={rowCls}
            >
              <td className="whitespace-nowrap">{formatDisplayDate(t.date)}</td>
              <td className="font-medium">
                {t.party} <span className={t.type === 'Income' ? 'text-[#15803d]' : 'text-[#b91c1c]'}>({t.type})</span>
              </td>
              <td className="whitespace-nowrap font-medium">{formatINR(t.amount)}</td>
              <td>{t.gstAmount ? `${t.gstRate}%` : 'No'}</td>
              <td className="whitespace-nowrap">{t.gstAmount ? formatINR(t.gstAmount) : '—'}</td>
              <td className="text-[#475569]">{t.remarks}</td>
              <td className="text-right">{t.attachmentName ? <Icon name="attachment" className="text-[#004cb6]" /> : '—'}</td>
            </tr>
          ))}
        </Table>
        {modals}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <Toolbar label="Search folders" search={search} onSearch={setSearch}>
        <button type="button" onClick={() => setTagsOpen(true)} className={plainBtn}>
          <Tags className="h-4 w-4" /> Manage Tags
        </button>
        <button type="button" onClick={() => setForm('new')} className={primaryBtn}>
          <Plus className="h-4 w-4" /> Add New
        </button>
      </Toolbar>
      <div className={`${card} overflow-hidden`}>
        <Table
          heads={['Name', 'Description', 'Last Transaction (₹)', 'Action>']}
          empty={!rows.length && (state.folders.length ? <EmptyState title="No folder matches" text="Try another search." /> : <EmptyState title="No folders yet" text="Every vendor or party you enter gets a folder here by itself." action={{ label: 'Add New', onClick: () => setForm('new') }} />)}
        >
          {paged.shown.map((x) => (
            <tr key={x.folder.id} onClick={() => setOpenId(x.folder.id)} className={rowCls}>
              <td className="whitespace-nowrap font-medium">
                {x.folder.name} {x.tag && <Badge label={x.tag.name} tone={TAG_TONE[x.tag.color]} className="ml-2" />}
              </td>
              <td className="text-[#475569]">{x.folder.description || '—'}</td>
              <td className="whitespace-nowrap">
                {x.txns[0] ? (
                  <>
                    <span className={`font-medium ${x.txns[0].type === 'Income' ? 'text-[#15803d]' : 'text-[#b91c1c]'}`}>{formatINR(x.txns[0].amount)}</span> <span className="text-[#475569]">• {formatDisplayDate(x.txns[0].date)}</span>
                  </>
                ) : (
                  '—'
                )}
              </td>
              <td className="whitespace-nowrap text-right" onClick={(e) => e.stopPropagation()}>
                <button type="button" aria-label={`Edit ${x.folder.name}`} onClick={() => setForm(x.folder)} className="mr-4 text-[#475569] hover:text-[#004cb6]">
                  <Icon name="edit" />
                </button>
                <button type="button" aria-label={`Delete ${x.folder.name}`} onClick={() => void remove(x)} className="text-[#475569] hover:text-[#b91c1c]">
                  <Icon name="delete" />
                </button>
              </td>
            </tr>
          ))}
        </Table>
        <Pager p={paged} noun="folders" />
      </div>
      {modals}
    </div>
  );
};
