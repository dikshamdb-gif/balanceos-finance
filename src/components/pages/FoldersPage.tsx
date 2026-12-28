import React, { useMemo, useState } from 'react';
import { ArrowLeft, Plus, Search, Tags } from 'lucide-react';
import { useFinance } from '../../context/FinanceContext';
import { formatDisplayDate, formatINR } from '../../utils/format';
import { Badge, toneForTxnType } from '../ui/Badge';
import { Modal } from '../ui/Modal';

export const FoldersPage: React.FC = () => {
  const { state, addFolder, updateFolder, deleteFolder, addTag, toggleTagStatus, setSelectedTxnId, setActivePage } = useFinance();

  const [search, setSearch] = useState('');
  const [tagFilter, setTagFilter] = useState('all');
  const [selectedFolderId, setSelectedFolderId] = useState<string | null>(null);
  const [addFolderOpen, setAddFolderOpen] = useState(false);
  const [editingFolderId, setEditingFolderId] = useState<string | null>(null);
  const [manageTagsOpen, setManageTagsOpen] = useState(false);

  // Add Folder form
  const [folName, setFolName] = useState('');
  const [folTagId, setFolTagId] = useState(state.tags[0]?.id || 'tag-expense');
  const [folDesc, setFolDesc] = useState('');

  // Add Tag form
  const [tagName, setTagName] = useState('');
  const [tagDesc, setTagDesc] = useState('');

  const folderStats = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.folders
      .filter((f) => state.selectedCompanyId === 'all' || f.companyId === state.selectedCompanyId)
      .filter((f) => tagFilter === 'all' || f.tagId === tagFilter)
      .filter((f) => !q || f.name.toLowerCase().includes(q) || f.description.toLowerCase().includes(q))
      .map((f) => {
        const txns = state.transactions.filter(
          (t) => t.folderId === f.id || t.party.toLowerCase() === f.name.toLowerCase()
        );
        const income = txns.filter((t) => t.type === 'Income').reduce((s, t) => s + t.amount, 0);
        const spend = txns.filter((t) => t.type === 'Expense').reduce((s, t) => s + t.amount, 0);
        const lastTxn = txns[0];
        const tag = state.tags.find((tg) => tg.id === f.tagId);
        return { folder: f, tag, txns, income, spend, lastTxn };
      });
  }, [state.folders, state.transactions, state.tags, state.selectedCompanyId, tagFilter, search]);

  const activeFolderStat = folderStats.find((fs) => fs.folder.id === selectedFolderId);

  if (activeFolderStat) {
    return (
      <div className="space-y-6">
        <button
          type="button"
          onClick={() => setSelectedFolderId(null)}
          className="inline-flex items-center gap-1.5 rounded-[8px] border border-[#e2e8f0] bg-white px-3.5 py-2 text-[13px] font-medium hover:bg-[#f8fafc]"
        >
          <ArrowLeft className="h-4 w-4" /> Back to Folders
        </button>

        <div className="flex flex-wrap items-center justify-between gap-4 rounded-[12px] border border-[#e2e8f0] bg-white p-6 shadow-xs">
          <div>
            <div className="flex items-center gap-2.5">
              <h2 className="text-[22px] font-semibold text-[#0f172a]">{activeFolderStat.folder.name}</h2>
              {activeFolderStat.tag && <Badge label={activeFolderStat.tag.name} tone="blue" />}
            </div>
            <p className="mt-1 text-[13px] text-[#475569]">{activeFolderStat.folder.description}</p>
          </div>
          <div className="flex gap-6">
            <div>
              <p className="text-[12px] text-[#64748b]">Recorded Income</p>
              <p className="text-[20px] font-bold text-[#16a34a]">{formatINR(activeFolderStat.income)}</p>
            </div>
            <div>
              <p className="text-[12px] text-[#64748b]">Recorded Spend</p>
              <p className="text-[20px] font-bold text-[#dc2626]">{formatINR(activeFolderStat.spend)}</p>
            </div>
          </div>
        </div>

        <div className="table-wrapper rounded-[12px] border border-[#e2e8f0] bg-white shadow-xs">
          <table className="w-full border-collapse text-left text-[13px]">
            <thead className="bg-[#f8fafc] text-[11px] font-semibold uppercase text-[#64748b]">
              <tr>
                <th scope="col" className="px-5 py-3">Transaction Date</th>
                <th scope="col" className="px-5 py-3">Vendor / Party</th>
                <th scope="col" className="px-5 py-3">Narration / Notes</th>
                <th scope="col" className="px-5 py-3">Type</th>
                <th scope="col" className="px-5 py-3 text-right">Amount</th>
                <th scope="col" className="px-5 py-3 text-right">GST Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e2e8f0]">
              {activeFolderStat.txns.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-8 text-center text-[#64748b]">
                    No transactions linked to this folder yet.
                  </td>
                </tr>
              ) : (
                activeFolderStat.txns.map((t) => (
                  <tr
                    key={t.id}
                    onClick={() => {
                      setSelectedTxnId(t.id);
                      setActivePage('transactions');
                    }}
                    className="cursor-pointer hover:bg-[#f8fafc]"
                  >
                    <td className="px-5 py-3.5">{formatDisplayDate(t.date)}</td>
                    <td className="px-5 py-3.5 font-medium">{t.party}</td>
                    <td className="px-5 py-3.5 text-[#475569]">{t.remarks}</td>
                    <td className="px-5 py-3.5"><Badge label={t.type} tone={toneForTxnType(t.type)} /></td>
                    <td className="px-5 py-3.5 text-right font-semibold">{formatINR(t.amount)}</td>
                    <td className="px-5 py-3.5 text-right text-[#475569]">{formatINR(t.gstAmount || 0)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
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
              id="fol-search"
              aria-label="Search folders"
              type="search"
              placeholder="Search for anything"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full bg-transparent text-[13px] focus:outline-none"
            />
          </div>
          <select
            id="fol-tag-filter"
            aria-label="Filter folders by tag"
            value={tagFilter}
            onChange={(e) => setTagFilter(e.target.value)}
            className="h-[36px] rounded-[8px] border border-[#e2e8f0] bg-white px-3 text-[13px]"
          >
            <option value="all">All Tags</option>
            {state.tags.map((t) => (
              <option key={t.id} value={t.id}>{t.name}</option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setManageTagsOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-[8px] border border-[#e2e8f0] bg-white px-4 py-2 text-[13px] font-medium text-[#0f172a] hover:bg-[#f8fafc]"
          >
            <Tags className="h-4 w-4" /> Manage Tags
          </button>
          <button
            type="button"
            onClick={() => setAddFolderOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-[8px] bg-[#004cb6] px-4 py-2 text-[13px] font-medium text-white hover:bg-[#0b63e5]"
          >
            <Plus className="h-4 w-4" /> Add New
          </button>
        </div>
      </div>

      <div className="table-wrapper rounded-[12px] border border-[#e2e8f0] bg-white shadow-xs">
        <table className="w-full border-collapse text-left text-[13px]">
          <thead className="bg-[#f8fafc] text-[11px] font-semibold uppercase text-[#64748b]">
            <tr>
              <th scope="col" className="px-5 py-3">Name</th>
              <th scope="col" className="px-5 py-3">Tag</th>
              <th scope="col" className="px-5 py-3">Description</th>
              <th scope="col" className="px-5 py-3 text-right">Total Volume</th>
              <th scope="col" className="px-5 py-3 text-right">Last Transaction</th>
              <th scope="col" className="px-5 py-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#e2e8f0]">
            {folderStats.map(({ folder, tag, income, spend, lastTxn }) => (
              <tr
                key={folder.id}
                onClick={() => setSelectedFolderId(folder.id)}
                className="cursor-pointer hover:bg-[#f8fafc]"
              >
                <td className="px-5 py-4 font-semibold text-[#0f172a]">{folder.name}</td>
                <td className="px-5 py-4">
                  <Badge label={tag?.name || 'General'} tone={tag?.color === 'green' ? 'green' : tag?.color === 'rose' ? 'red' : 'blue'} />
                </td>
                <td className="px-5 py-4 text-[#475569]">{folder.description}</td>
                <td className="px-5 py-4 text-right font-semibold">{formatINR(income + spend)}</td>
                <td className="px-5 py-4 text-right text-[#475569]">
                  {lastTxn ? formatINR(lastTxn.amount) : '—'}
                </td>
                <td className="px-5 py-4 text-right" onClick={(e) => e.stopPropagation()}>
                  <div className="inline-flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingFolderId(folder.id);
                        setFolName(folder.name);
                        setFolTagId(folder.tagId);
                        setFolDesc(folder.description);
                        setAddFolderOpen(true);
                      }}
                      className="text-[12px] font-medium text-[#475569] hover:text-[#0f172a]"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteFolder(folder.id)}
                      className="text-[12px] font-medium text-[#dc2626] hover:underline"
                    >
                      Delete
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedFolderId(folder.id)}
                      className="text-[12px] font-medium text-[#004cb6] hover:underline"
                    >
                      Open →
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Add / Edit Folder Modal */}
      <Modal
        open={addFolderOpen}
        onClose={() => {
          setAddFolderOpen(false);
          setEditingFolderId(null);
        }}
        title={editingFolderId ? 'Edit Folder / Party' : 'Add New Folder / Party'}
      >
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (editingFolderId) {
              updateFolder(editingFolderId, { name: folName, tagId: folTagId, description: folDesc });
            } else {
              addFolder({
                name: folName,
                tagId: folTagId,
                description: folDesc,
                companyId: state.selectedCompanyId === 'all' ? state.companies[0]?.id || 'comp-1' : state.selectedCompanyId,
              });
            }
            setFolName('');
            setFolDesc('');
            setEditingFolderId(null);
            setAddFolderOpen(false);
          }}
        >
          <div className="space-y-1">
            <label htmlFor="af-name" className="block text-[12px] font-medium">Name *</label>
            <input id="af-name" required placeholder="Enter Name" value={folName} onChange={(e) => setFolName(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] bg-white px-3 py-2 text-[13px]" />
          </div>
          <div className="space-y-1">
            <label htmlFor="af-tag" className="block text-[12px] font-medium">Tag *</label>
            <select id="af-tag" value={folTagId} onChange={(e) => setFolTagId(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] bg-white px-3 py-2 text-[13px]">
              {state.tags.filter((t) => t.active).map((t) => (
                <option key={t.id} value={t.id}>{t.name}</option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <label htmlFor="af-desc" className="block text-[12px] font-medium">Description</label>
            <textarea id="af-desc" rows={3} placeholder="Description write here..." value={folDesc} onChange={(e) => setFolDesc(e.target.value)} className="w-full rounded-[8px] border border-[#e2e8f0] bg-white px-3 py-2 text-[13px]" />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => { setAddFolderOpen(false); setEditingFolderId(null); }} className="rounded-[8px] border border-[#e2e8f0] px-4 py-2 text-[13px]">Cancel</button>
            <button type="submit" className="rounded-[8px] bg-[#004cb6] px-5 py-2 text-[13px] font-medium text-white">Save</button>
          </div>
        </form>
      </Modal>

      {/* Manage Tags Modal */}
      <Modal open={manageTagsOpen} onClose={() => setManageTagsOpen(false)} title="Manage Tags">
        <div className="space-y-5">
          <div className="divide-y divide-[#e2e8f0] rounded-[8px] border border-[#e2e8f0]">
            {state.tags.map((tg) => (
              <div key={tg.id} className="flex items-center justify-between px-4 py-3 text-[13px]">
                <div>
                  <p className="font-semibold text-[#0f172a]">{tg.name}</p>
                  <p className="text-[12px] text-[#64748b]">{tg.description}</p>
                </div>
                <button
                  type="button"
                  onClick={() => toggleTagStatus(tg.id)}
                  className={`rounded-full px-3 py-1 text-[11px] font-semibold ${
                    tg.active ? 'bg-[#dcfce7] text-[#15803d]' : 'bg-[#f1f5f9] text-[#64748b]'
                  }`}
                >
                  {tg.active ? 'Active' : 'Inactive'}
                </button>
              </div>
            ))}
          </div>

          <form
            className="space-y-3 rounded-[8px] border border-[#e2e8f0] bg-[#f8fafc] p-4"
            onSubmit={(e) => {
              e.preventDefault();
              addTag({ name: tagName, description: tagDesc, color: 'blue', active: true });
              setTagName('');
              setTagDesc('');
            }}
          >
            <p className="text-[13px] font-semibold">Add New Tag</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <input required placeholder="Tag Name *" value={tagName} onChange={(e) => setTagName(e.target.value)} className="rounded-[8px] border border-[#e2e8f0] bg-white px-3 py-2 text-[13px]" />
              <input required placeholder="Short description *" value={tagDesc} onChange={(e) => setTagDesc(e.target.value)} className="rounded-[8px] border border-[#e2e8f0] bg-white px-3 py-2 text-[13px]" />
            </div>
            <button type="submit" className="rounded-[8px] bg-[#004cb6] px-4 py-1.5 text-[12px] font-medium text-white">
              + Create Tag
            </button>
          </form>
        </div>
      </Modal>
    </div>
  );
};
