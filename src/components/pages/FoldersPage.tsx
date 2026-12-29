import React, { useMemo, useState } from 'react';
import { Pencil, Plus, Tags, Trash2 } from 'lucide-react';
import { useFinance } from '../../context/FinanceContext';
import type { FolderItem, TagItem, Transaction } from '../../types/finance';
import { formatDisplayDate, formatINR } from '../../utils/format';
import { useStartCompany } from '../forms/Forms';
import { Badge, toneForTxnType } from '../ui/Badge';
import { BackButton, EmptyState, Field, FilterSelect, FormFoot, SearchBox, Table, Tile, card, dangerBtn, inputCls, plainBtn, primaryBtn, useConfirm } from '../ui/Kit';
import { Modal } from '../ui/Modal';

export const TAG_TONE = { blue: 'blue', green: 'green', amber: 'amber', purple: 'purple', rose: 'red' } as const;

const FolderForm: React.FC<{ folder?: FolderItem; onDone: () => void }> = ({ folder, onDone }) => {
  const { state, addFolder, updateFolder } = useFinance();
  const company = useStartCompany();
  const tags = state.tags.filter((t) => t.active || t.id === folder?.tagId);
  const [f, setF] = useState({ name: folder?.name || '', tagId: folder?.tagId || tags[0]?.id || '', description: folder?.description || '', companyId: folder?.companyId || company });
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
      <Field label="Folder or party name">
        <input required value={f.name} onChange={(e) => set({ name: e.target.value })} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Tag">
          <select value={f.tagId} onChange={(e) => set({ tagId: e.target.value })}>
            {tags.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Company">
          <select value={f.companyId} onChange={(e) => set({ companyId: e.target.value })}>
            {state.companies.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <Field label="Description (optional)">
        <textarea rows={3} value={f.description} onChange={(e) => set({ description: e.target.value })} />
      </Field>
      <FormFoot onCancel={onDone} save="Save folder" />
    </form>
  );
};

const TagManager: React.FC = () => {
  const { state, addTag, toggleTagStatus, deleteTag } = useFinance();
  const [t, setT] = useState<{ name: string; description: string; color: TagItem['color'] }>({ name: '', description: '', color: 'blue' });
  return (
    <div className="space-y-5">
      <div className="divide-y divide-[#e2e8f0] rounded-[8px] border border-[#e2e8f0]">
        {state.tags.map((x) => (
          <div key={x.id} className="flex items-center justify-between gap-3 px-4 py-3 text-[13px]">
            <div className="min-w-0">
              <Badge label={x.name} tone={TAG_TONE[x.color]} />
              <p className="mt-1 text-[12px] text-[#64748b]">{x.description}</p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <button type="button" aria-pressed={x.active} onClick={() => toggleTagStatus(x.id)} className={`rounded-full px-3 py-1 text-[11px] font-semibold ${x.active ? 'bg-[#dcfce7] text-[#15803d]' : 'bg-[#f1f5f9] text-[#64748b]'}`}>
                {x.active ? 'In use' : 'Off'}
              </button>
              {!state.folders.some((f) => f.tagId === x.id) && (
                <button type="button" aria-label={`Delete tag ${x.name}`} onClick={() => deleteTag(x.id)} className="text-[#64748b] hover:text-[#dc2626]">
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
      <form
        className="space-y-3 rounded-[8px] border border-[#e2e8f0] bg-[#f8fafc] p-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (addTag({ ...t, description: t.description.trim(), active: true })) setT({ name: '', description: '', color: 'blue' });
        }}
      >
        <p className="text-[13px] font-semibold">Add a tag</p>
        <div className="grid gap-3 sm:grid-cols-[1fr_1fr_110px]">
          <input required aria-label="Tag name" placeholder="Tag name" value={t.name} onChange={(e) => setT({ ...t, name: e.target.value })} className={inputCls} />
          <input aria-label="Description" placeholder="Description (optional)" value={t.description} onChange={(e) => setT({ ...t, description: e.target.value })} className={inputCls} />
          <select aria-label="Colour" value={t.color} onChange={(e) => setT({ ...t, color: e.target.value as TagItem['color'] })} className={inputCls}>
            {(['blue', 'green', 'amber', 'purple', 'rose'] as const).map((c) => (
              <option key={c} value={c}>
                {c[0].toUpperCase() + c.slice(1)}
              </option>
            ))}
          </select>
        </div>
        <button type="submit" className={primaryBtn}>
          Add tag
        </button>
      </form>
    </div>
  );
};

export const FoldersPage: React.FC = () => {
  const { state, deleteFolder, setSelectedTxnId, setActivePage } = useFinance();
  const confirm = useConfirm();
  const [search, setSearch] = useState('');
  const [tag, setTag] = useState('all');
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
  const rows = stats.filter(({ folder: f }) => (state.selectedCompanyId === 'all' || f.companyId === state.selectedCompanyId) && (tag === 'all' || f.tagId === tag) && (!q || `${f.name} ${f.description}`.toLowerCase().includes(q)));
  const open = stats.find((x) => x.folder.id === openId);

  const remove = async (x: (typeof stats)[number]) => {
    if (await confirm({ title: `Delete "${x.folder.name}"?`, text: x.txns.length ? `Its ${x.txns.length} entries stay in Transactions without a folder.` : 'It has no entries.', confirmLabel: 'Delete folder', danger: true })) if (deleteFolder(x.folder.id)) setOpenId(null);
  };
  const modals = (
    <>
      <Modal open={form !== null} onClose={() => setForm(null)} title={form === 'new' ? 'Add folder or party' : 'Edit folder'}>
        {form && <FolderForm folder={form === 'new' ? undefined : form} onDone={() => setForm(null)} />}
      </Modal>
      <Modal open={tagsOpen} onClose={() => setTagsOpen(false)} title="Manage tags">
        <TagManager />
      </Modal>
    </>
  );

  if (open)
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <BackButton onClick={() => setOpenId(null)} label="Back to Folders" />
          <div className="flex gap-2">
            <button type="button" className={plainBtn} onClick={() => setForm(open.folder)}>
              <Pencil className="h-4 w-4" /> Edit
            </button>
            <button type="button" className={dangerBtn} onClick={() => remove(open)}>
              <Trash2 className="h-4 w-4" /> Delete
            </button>
          </div>
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          <div className={`${card} p-5`}>
            <div className="flex items-center gap-2.5">
              <h2 className="text-[18px] font-semibold">{open.folder.name}</h2>
              {open.tag && <Badge label={open.tag.name} tone={TAG_TONE[open.tag.color]} />}
            </div>
            <p className="mt-1 text-[13px] text-[#475569]">{open.folder.description}</p>
          </div>
          <Tile label="Money in" value={formatINR(open.income)} color="text-[#16a34a]" />
          <Tile label="Money out" value={formatINR(open.spend)} color="text-[#dc2626]" />
        </div>
        <Table className={card} heads={['Date', 'Party', 'Details', 'Type', 'Amount>', 'GST>']} empty={!open.txns.length && <EmptyState title="No entries yet" text="Choose this folder when you add an income or expense." />}>
          {open.txns.map((t) => (
            <tr
              key={t.id}
              onClick={() => {
                setSelectedTxnId(t.id);
                setActivePage('transactions');
              }}
              className="cursor-pointer hover:bg-[#f8fafc]"
            >
              <td className="whitespace-nowrap px-5 py-3.5">{formatDisplayDate(t.date)}</td>
              <td className="px-5 py-3.5 font-medium">{t.party}</td>
              <td className="px-5 py-3.5 text-[#475569]">{t.remarks}</td>
              <td className="px-5 py-3.5">
                <Badge label={t.type} tone={toneForTxnType(t.type)} />
              </td>
              <td className="whitespace-nowrap px-5 py-3.5 text-right font-semibold">{formatINR(t.amount)}</td>
              <td className="whitespace-nowrap px-5 py-3.5 text-right text-[#475569]">{t.gstAmount ? formatINR(t.gstAmount) : '—'}</td>
            </tr>
          ))}
        </Table>
        {modals}
      </div>
    );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex w-full flex-wrap items-center gap-2.5 sm:w-auto">
          <SearchBox label="Search folders" value={search} onChange={setSearch} />
          <FilterSelect label="Tag" value={tag} onChange={setTag} options={[['all', 'All tags'], ...state.tags.map((t) => [t.id, t.name] as [string, string])]} />
        </div>
        <div className="flex gap-2.5">
          <button type="button" onClick={() => setTagsOpen(true)} className={plainBtn}>
            <Tags className="h-4 w-4" /> Manage Tags
          </button>
          <button type="button" onClick={() => setForm('new')} className={primaryBtn}>
            <Plus className="h-4 w-4" /> Add New
          </button>
        </div>
      </div>
      <Table
        className={card}
        heads={['Name', 'Tag', 'Description', 'Money in>', 'Money out>', 'Last entry>', '>']}
        empty={!rows.length && (state.folders.length ? <EmptyState title="No folder matches" text="Try another search or tag." /> : <EmptyState title="No folders yet" text="A folder groups everything for one client, vendor or cost." action={{ label: 'Add folder', onClick: () => setForm('new') }} />)}
      >
        {rows.map((x) => (
          <tr key={x.folder.id} onClick={() => setOpenId(x.folder.id)} className="cursor-pointer hover:bg-[#f8fafc]">
            <td className="px-5 py-4 font-semibold">{x.folder.name}</td>
            <td className="px-5 py-4">{x.tag ? <Badge label={x.tag.name} tone={TAG_TONE[x.tag.color]} /> : '—'}</td>
            <td className="px-5 py-4 text-[#475569]">{x.folder.description}</td>
            <td className="whitespace-nowrap px-5 py-4 text-right">{x.income ? formatINR(x.income) : '—'}</td>
            <td className="whitespace-nowrap px-5 py-4 text-right">{x.spend ? formatINR(x.spend) : '—'}</td>
            <td className="whitespace-nowrap px-5 py-4 text-right text-[#475569]">{x.txns[0] ? formatDisplayDate(x.txns[0].date) : '—'}</td>
            <td className="whitespace-nowrap px-5 py-4 text-right text-[12px] font-medium" onClick={(e) => e.stopPropagation()}>
              <button type="button" onClick={() => setForm(x.folder)} className="mr-3 text-[#475569] hover:underline">
                Edit
              </button>
              <button type="button" onClick={() => remove(x)} className="mr-3 text-[#dc2626] hover:underline">
                Delete
              </button>
              <button type="button" onClick={() => setOpenId(x.folder.id)} className="text-[#004cb6] hover:underline">
                Open →
              </button>
            </td>
          </tr>
        ))}
      </Table>
      {modals}
    </div>
  );
};
