'use client';

import React, { useState, useEffect, useTransition } from 'react';
import { 
  FolderTree, 
  Search, 
  Edit3, 
  GitMerge, 
  ArrowRight, 
  ArrowLeft, 
  Package, 
  Layers, 
  AlertCircle, 
  CheckCircle2, 
  Loader2, 
  RefreshCw, 
  ShieldAlert,
  Info,
  X,
  Eye
} from 'lucide-react';
import Link from 'next/link';
import { 
  getCategoryStats, 
  renameGroupCategory, 
  mergeGroupCategories, 
  type CategoryStat 
} from '@/app/actions/categories';

export default function CategoryManagerPage() {
  const [categories, setCategories] = useState<CategoryStat[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Rename Modal State
  const [isRenameOpen, setIsRenameOpen] = useState(false);
  const [renameTarget, setRenameTarget] = useState<CategoryStat | null>(null);
  const [newCategoryName, setNewCategoryName] = useState('');

  // Merge Modal State
  const [isMergeOpen, setIsMergeOpen] = useState(false);
  const [mergeSource, setMergeSource] = useState<string>('');
  const [mergeTarget, setMergeTarget] = useState<string>('');

  // Groups Popup / Detail Modal State
  const [viewingGroupsCategory, setViewingGroupsCategory] = useState<CategoryStat | null>(null);
  const [groupSearchInModal, setGroupSearchInModal] = useState('');

  const [isPending, startTransition] = useTransition();

  const loadStats = async () => {
    setLoading(true);
    try {
      const stats = await getCategoryStats();
      setCategories(stats);
    } catch (e: any) {
      setMessage({ type: 'error', text: 'Failed to load category statistics.' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadStats();
  }, []);

  // Filtered list
  const filteredCategories = categories.filter(c => 
    c.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    c.groups.some(g => g.toLowerCase().includes(searchQuery.toLowerCase()))
  );

  // Total summary calculations
  const totalCategories = categories.length;
  const totalUniqueShades = categories.reduce((sum, c) => sum + c.unique_shades, 0);
  const totalItems = categories.reduce((sum, c) => sum + c.total_items, 0);
  const totalPcs = categories.reduce((sum, c) => sum + c.total_pcs, 0);

  // Handle Rename Submit
  const handleRenameSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!renameTarget || !newCategoryName.trim()) return;

    startTransition(async () => {
      setMessage(null);
      const res = await renameGroupCategory(renameTarget.name, newCategoryName.trim());
      if (res.success) {
        setMessage({ type: 'success', text: res.message || 'Category renamed successfully!' });
        setIsRenameOpen(false);
        setRenameTarget(null);
        setNewCategoryName('');
        await loadStats();
      } else {
        setMessage({ type: 'error', text: res.error || 'Failed to rename category.' });
      }
    });
  };

  // Handle Merge Submit
  const handleMergeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!mergeSource || !mergeTarget || mergeSource === mergeTarget) return;

    startTransition(async () => {
      setMessage(null);
      const res = await mergeGroupCategories(mergeSource, mergeTarget);
      if (res.success) {
        setMessage({ type: 'success', text: res.message || 'Categories merged successfully!' });
        setIsMergeOpen(false);
        setMergeSource('');
        setMergeTarget('');
        await loadStats();
      } else {
        setMessage({ type: 'error', text: res.error || 'Failed to merge categories.' });
      }
    });
  };

  // Pre-selected stats for Merge preview
  const sourceStat = categories.find(c => c.name === mergeSource);
  const targetStat = categories.find(c => c.name === mergeTarget);

  return (
    <div className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8 font-sans animate-in fade-in duration-300">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-gray-200 dark:border-gray-800">
        <div className="flex items-center space-x-3.5">
          <Link
            href="/admin"
            className="p-2.5 rounded-xl bg-gray-100 hover:bg-gray-200 dark:bg-gray-800 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-300 transition-colors cursor-pointer"
            title="Back to Admin Panel"
          >
            <ArrowLeft className="w-5 h-5" />
          </Link>
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-violet-600 to-indigo-600 flex items-center justify-center shadow-lg shadow-violet-500/20 text-white shrink-0">
            <FolderTree className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center space-x-2">
              <h1 className="text-2xl sm:text-3xl font-black text-gray-900 dark:text-white tracking-tight">
                Group Category Manager
              </h1>
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-violet-50 dark:bg-violet-950/50 text-violet-600 dark:text-violet-400 border border-violet-200 dark:border-violet-800">
                Live Inventory
              </span>
            </div>
            <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400 mt-0.5">
              Rename existing group categories or safely transfer & merge duplicate categories across all inventory items.
            </p>
          </div>
        </div>

        {/* Global Action Buttons */}
        <div className="flex items-center gap-2.5">
          <button
            onClick={() => {
              setMergeSource('');
              setMergeTarget('');
              setIsMergeOpen(true);
            }}
            className="px-4 py-2.5 bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-700 hover:to-indigo-700 text-white text-xs sm:text-sm font-bold rounded-xl shadow-md shadow-violet-500/20 flex items-center transition-all active:scale-95 cursor-pointer"
          >
            <GitMerge className="w-4 h-4 mr-2" />
            Transfer & Merge
          </button>
          <button
            onClick={loadStats}
            disabled={loading}
            className="p-2.5 rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800 transition-all cursor-pointer disabled:opacity-50"
            title="Refresh List"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Alert Notifications */}
      {message && (
        <div
          className={`p-4 rounded-xl border flex items-start justify-between gap-3 animate-in fade-in slide-in-from-top-1 duration-200 ${
            message.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800/60 text-emerald-800 dark:text-emerald-300'
              : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800/60 text-rose-800 dark:text-rose-300'
          }`}
        >
          <div className="flex items-start gap-2.5">
            {message.type === 'success' ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
            ) : (
              <AlertCircle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
            )}
            <span className="text-xs sm:text-sm font-semibold">{message.text}</span>
          </div>
          <button
            onClick={() => setMessage(null)}
            className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 p-1"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* KPI Stats Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white dark:bg-gray-900 p-5 rounded-2xl border border-gray-200 dark:border-gray-800 shadow-sm flex items-center gap-4">
          <div className="p-3 bg-violet-50 dark:bg-violet-950/50 rounded-xl text-violet-600 dark:text-violet-400">
            <FolderTree className="w-6 h-6" />
          </div>
          <div>
            <span className="text-xs font-semibold text-gray-500 dark:text-gray-400">Total Group Categories</span>
            <p className="text-2xl font-black text-gray-900 dark:text-white tracking-tight">{totalCategories}</p>
          </div>
        </div>

        <div className="bg-white dark:bg-gray-900 p-5 rounded-2xl border border-gray-200 dark:border-gray-800 shadow-sm flex items-center gap-4">
          <div className="p-3 bg-indigo-50 dark:bg-indigo-950/50 rounded-xl text-indigo-600 dark:text-indigo-400">
            <Layers className="w-6 h-6" />
          </div>
          <div>
            <span className="text-xs font-semibold text-gray-500 dark:text-gray-400">Unique Color Shades</span>
            <div className="flex items-baseline gap-2">
              <p className="text-2xl font-black text-gray-900 dark:text-white tracking-tight">{totalUniqueShades}</p>
              <span className="text-[11px] text-gray-400 font-medium">({totalItems} inventory SKUs)</span>
            </div>
          </div>
        </div>

        <div className="bg-white dark:bg-gray-900 p-5 rounded-2xl border border-gray-200 dark:border-gray-800 shadow-sm flex items-center gap-4">
          <div className="p-3 bg-emerald-50 dark:bg-emerald-950/50 rounded-xl text-emerald-600 dark:text-emerald-400">
            <Package className="w-6 h-6" />
          </div>
          <div>
            <span className="text-xs font-semibold text-gray-500 dark:text-gray-400">Total In-Stock Units</span>
            <p className="text-2xl font-black text-gray-900 dark:text-white tracking-tight">{totalPcs.toLocaleString('en-IN')} pcs</p>
          </div>
        </div>
      </div>

      {/* Main Table Container */}
      <div className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 shadow-sm overflow-hidden">
        {/* Search & Filter Header */}
        <div className="p-4 sm:p-5 border-b border-gray-200 dark:border-gray-800 flex flex-col sm:flex-row items-center justify-between gap-3 bg-gray-50/50 dark:bg-gray-800/30">
          <div className="relative w-full sm:w-80">
            <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search category or group name..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2 text-xs sm:text-sm bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl text-gray-900 dark:text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-violet-500"
            />
          </div>
          <span className="text-xs text-gray-500 dark:text-gray-400 self-end sm:self-center">
            Showing <b>{filteredCategories.length}</b> of <b>{categories.length}</b> categories
          </span>
        </div>

        {/* Categories Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs sm:text-sm border-collapse">
            <thead>
              <tr className="border-b border-gray-200 dark:border-gray-800 bg-gray-100/60 dark:bg-gray-800/60 text-gray-600 dark:text-gray-300 font-bold">
                <th className="py-3.5 px-4 sm:px-6">Category Name</th>
                <th className="py-3.5 px-4">Associated Groups</th>
                <th className="py-3.5 px-4 text-center">Shades / Items</th>
                <th className="py-3.5 px-4 text-right">Total Stock</th>
                <th className="py-3.5 px-4 sm:px-6 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
              {loading ? (
                <tr>
                  <td colSpan={5} className="py-12 text-center text-gray-500 dark:text-gray-400">
                    <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-violet-500" />
                    Loading categories from inventory...
                  </td>
                </tr>
              ) : filteredCategories.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-12 text-center text-gray-500 dark:text-gray-400">
                    No categories found matching your search.
                  </td>
                </tr>
              ) : (
                filteredCategories.map((cat) => (
                  <tr 
                    key={cat.name}
                    className="hover:bg-gray-50/70 dark:hover:bg-gray-800/40 transition-colors group"
                  >
                    <td className="py-4 px-4 sm:px-6">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-lg bg-violet-50 dark:bg-violet-950/60 border border-violet-200 dark:border-violet-800/60 flex items-center justify-center text-violet-600 dark:text-violet-400 shrink-0">
                          <FolderTree className="w-4 h-4" />
                        </div>
                        <div>
                          <span className="font-extrabold text-gray-900 dark:text-white block tracking-tight">
                            {cat.name}
                          </span>
                          {cat.name === 'Uncategorized' && (
                            <span className="text-[10px] text-amber-600 dark:text-amber-400 font-semibold">
                              Default / Not Assigned
                            </span>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="py-4 px-4">
                      {cat.groups.length === 0 ? (
                        <span className="text-gray-400 italic text-xs">No active groups</span>
                      ) : (
                        <div className="flex flex-wrap items-center gap-1.5 max-w-md">
                          {/* First 2 groups as neat clickable badges */}
                          {cat.groups.slice(0, 2).map((grp) => (
                            <button
                              key={grp}
                              type="button"
                              onClick={() => {
                                setViewingGroupsCategory(cat);
                                setGroupSearchInModal('');
                              }}
                              className="px-2 py-0.5 bg-gray-100 hover:bg-gray-200 dark:bg-gray-800 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-300 rounded text-[11px] font-semibold border border-gray-200 dark:border-gray-700 transition-colors cursor-pointer"
                              title="Click to view group details"
                            >
                              {grp}
                            </button>
                          ))}

                          {/* If more than 2 groups, show interactive pill with Hover Popover + Click Modal */}
                          {cat.groups.length > 2 && (
                            <div className="relative group/popover inline-block">
                              <button
                                type="button"
                                onClick={() => {
                                  setViewingGroupsCategory(cat);
                                  setGroupSearchInModal('');
                                }}
                                className="px-2 py-0.5 bg-violet-100 hover:bg-violet-200 dark:bg-violet-950/70 dark:hover:bg-violet-900/80 text-violet-700 dark:text-violet-300 rounded text-[11px] font-extrabold border border-violet-300 dark:border-violet-800/80 transition-all flex items-center gap-1 cursor-pointer shadow-xs"
                                title="Hover to preview all groups or click to open"
                              >
                                <span>+{cat.groups.length - 2} more...</span>
                              </button>

                              {/* Desktop Hover Popover Card */}
                              <div className="absolute left-0 bottom-full mb-2 w-72 p-3 bg-gray-900/95 dark:bg-gray-800/95 text-white rounded-2xl shadow-2xl border border-gray-700 dark:border-gray-600 z-50 invisible group-hover/popover:visible opacity-0 group-hover/popover:opacity-100 transition-all duration-200 backdrop-blur-md pointer-events-none group-hover/popover:pointer-events-auto">
                                <div className="flex items-center justify-between pb-2 border-b border-gray-800 dark:border-gray-700 text-xs font-black text-gray-200">
                                  <span className="truncate max-w-[180px]">Groups in &ldquo;{cat.name}&rdquo;</span>
                                  <span className="bg-violet-900/80 text-violet-300 px-2 py-0.5 rounded-full text-[10px] font-bold">
                                    {cat.groups.length} Groups
                                  </span>
                                </div>
                                <div className="max-h-48 overflow-y-auto divide-y divide-gray-800/60 dark:divide-gray-700/60 mt-2 pr-1 space-y-0.5">
                                  {(cat.group_details && cat.group_details.length > 0 ? cat.group_details : cat.groups.map(g => ({ group_name: g, unique_shades: 0, items_count: 0, total_pcs: 0 }))).map((g) => (
                                    <div key={g.group_name} className="py-1.5 flex items-center justify-between text-xs">
                                      <span className="font-semibold text-gray-200 truncate max-w-[130px]">{g.group_name}</span>
                                      <span className="text-[10px] font-mono text-gray-400">
                                        {g.unique_shades} shades ({g.total_pcs.toLocaleString('en-IN')} pcs)
                                      </span>
                                    </div>
                                  ))}
                                </div>
                                <p className="text-[10px] text-indigo-400 mt-2.5 pt-1.5 border-t border-gray-800 dark:border-gray-700 text-center font-bold">
                                  Click pill to open full modal
                                </p>
                              </div>
                            </div>
                          )}

                          {/* Quick Eye Button for Easy Mobile / Desktop Open */}
                          <button
                            type="button"
                            onClick={() => {
                              setViewingGroupsCategory(cat);
                              setGroupSearchInModal('');
                            }}
                            className="p-1 hover:bg-gray-100 dark:hover:bg-gray-800 text-gray-400 hover:text-violet-500 rounded transition-colors cursor-pointer"
                            title="View all groups in popup"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </td>
                    <td className="py-4 px-4 text-center">
                      <div className="flex flex-col items-center">
                        <span className="inline-flex items-center justify-center px-2.5 py-0.5 rounded-full text-xs font-black bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800/60">
                          {cat.unique_shades} Shades
                        </span>
                        <span className="text-[10px] text-gray-400 font-medium mt-0.5" title="Total inventory items (Panel, L-Profile, U-Profile)">
                          {cat.total_items} items (SKUs)
                        </span>
                      </div>
                    </td>
                    <td className="py-4 px-4 text-right font-black text-gray-900 dark:text-gray-200 tracking-tight">
                      {cat.total_pcs.toLocaleString('en-IN')} pcs
                    </td>
                    <td className="py-4 px-4 sm:px-6 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          onClick={() => {
                            setRenameTarget(cat);
                            setNewCategoryName(cat.name);
                            setIsRenameOpen(true);
                          }}
                          className="px-2.5 py-1.5 rounded-lg bg-gray-100 hover:bg-gray-200 dark:bg-gray-800 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-300 text-xs font-bold transition-all flex items-center gap-1 cursor-pointer"
                          title={`Rename "${cat.name}"`}
                        >
                          <Edit3 className="w-3.5 h-3.5 text-blue-500" />
                          Rename
                        </button>
                        <button
                          onClick={() => {
                            setMergeSource(cat.name);
                            setMergeTarget('');
                            setIsMergeOpen(true);
                          }}
                          className="px-2.5 py-1.5 rounded-lg bg-violet-50 hover:bg-violet-100 dark:bg-violet-950/60 dark:hover:bg-violet-900/60 text-violet-700 dark:text-violet-300 text-xs font-bold border border-violet-200 dark:border-violet-800/60 transition-all flex items-center gap-1 cursor-pointer"
                          title={`Transfer all items from "${cat.name}" into another category`}
                        >
                          <GitMerge className="w-3.5 h-3.5 text-violet-500" />
                          Transfer
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ======================================================== */}
      {/* MODAL 1: Rename Category Modal                           */}
      {/* ======================================================== */}
      {isRenameOpen && renameTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-5 animate-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between border-b border-gray-100 dark:border-gray-800 pb-3">
              <div className="flex items-center space-x-2.5">
                <div className="p-2 bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 rounded-xl">
                  <Edit3 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-black text-gray-900 dark:text-white">
                    Rename Category
                  </h3>
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    Replace category name across all inventory items
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsRenameOpen(false)}
                className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleRenameSubmit} className="space-y-4">
              <div>
                <label className="text-xs font-bold text-gray-500 dark:text-gray-400 block mb-1">
                  Current Category Name
                </label>
                <input
                  type="text"
                  disabled
                  value={renameTarget.name}
                  className="w-full px-3.5 py-2.5 text-sm bg-gray-100 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl text-gray-500 dark:text-gray-400 cursor-not-allowed font-medium"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-gray-700 dark:text-gray-300 block mb-1">
                  New Category Name <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Wall Panels"
                  value={newCategoryName}
                  onChange={(e) => setNewCategoryName(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-700 rounded-xl text-gray-900 dark:text-white font-bold focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  autoFocus
                />
              </div>

              {/* Information / Warning Banner */}
              <div className="p-3 bg-blue-50 dark:bg-blue-950/40 rounded-xl border border-blue-200 dark:border-blue-800/50 flex items-start gap-2.5 text-xs text-blue-800 dark:text-blue-300">
                <Info className="w-4 h-4 shrink-0 mt-0.5 text-blue-600 dark:text-blue-400" />
                <span>
                  This will instantly rename <b>{renameTarget.total_items} items</b> and <b>{renameTarget.groups.length} groups</b> to &ldquo;{newCategoryName.trim() || '...'}&rdquo;.
                </span>
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setIsRenameOpen(false)}
                  className="px-4 py-2.5 bg-gray-100 hover:bg-gray-200 dark:bg-gray-800 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-300 text-xs font-bold rounded-xl transition-all cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isPending || !newCategoryName.trim() || newCategoryName.trim().toLowerCase() === renameTarget.name.toLowerCase()}
                  className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-black rounded-xl shadow-md shadow-blue-500/20 transition-all flex items-center justify-center disabled:opacity-50 cursor-pointer"
                >
                  {isPending ? <Loader2 className="w-4 h-4 animate-spin mr-1.5" /> : null}
                  Confirm & Rename
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* MODAL 2: Transfer & Merge Categories Modal               */}
      {/* ======================================================== */}
      {isMergeOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-5 animate-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between border-b border-gray-100 dark:border-gray-800 pb-3">
              <div className="flex items-center space-x-2.5">
                <div className="p-2 bg-violet-50 dark:bg-violet-950/60 text-violet-600 dark:text-violet-400 rounded-xl">
                  <GitMerge className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-black text-gray-900 dark:text-white">
                    Transfer & Merge Categories
                  </h3>
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    Consolidate duplicate categories into a single unified category
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsMergeOpen(false)}
                className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleMergeSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Source Category */}
                <div>
                  <label className="text-xs font-bold text-gray-700 dark:text-gray-300 block mb-1">
                    Source (Transfer Hone Wali) <span className="text-red-500">*</span>
                  </label>
                  <select
                    required
                    value={mergeSource}
                    onChange={(e) => setMergeSource(e.target.value)}
                    className="w-full px-3 py-2.5 text-xs sm:text-sm bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-700 rounded-xl text-gray-900 dark:text-white font-bold focus:ring-2 focus:ring-violet-500 focus:outline-none"
                  >
                    <option value="">-- Choose Source --</option>
                    {categories.map((c) => (
                      <option key={c.name} value={c.name} disabled={c.name === mergeTarget}>
                        {c.name} ({c.total_items} items)
                      </option>
                    ))}
                  </select>
                  <span className="text-[10px] text-gray-400 mt-1 block">
                    Yeh category merge hokar khatam ho jaegi.
                  </span>
                </div>

                {/* Target Category */}
                <div>
                  <label className="text-xs font-bold text-gray-700 dark:text-gray-300 block mb-1">
                    Target (Jisme Transfer Hoga) <span className="text-red-500">*</span>
                  </label>
                  <select
                    required
                    value={mergeTarget}
                    onChange={(e) => setMergeTarget(e.target.value)}
                    className="w-full px-3 py-2.5 text-xs sm:text-sm bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-700 rounded-xl text-gray-900 dark:text-white font-bold focus:ring-2 focus:ring-violet-500 focus:outline-none"
                  >
                    <option value="">-- Choose Target --</option>
                    {categories.map((c) => (
                      <option key={c.name} value={c.name} disabled={c.name === mergeSource}>
                        {c.name} ({c.total_items} items)
                      </option>
                    ))}
                  </select>
                  <span className="text-[10px] text-gray-400 mt-1 block">
                    Sare items is category me shamil ho jaenge.
                  </span>
                </div>
              </div>

              {/* Visual Merge Preview Card */}
              {mergeSource && mergeTarget && (
                <div className="p-4 bg-violet-50 dark:bg-violet-950/40 rounded-xl border border-violet-200 dark:border-violet-800/60 space-y-2.5">
                  <div className="flex items-center justify-between text-xs font-extrabold text-violet-900 dark:text-violet-200">
                    <span>Merge Preview</span>
                    <span className="text-[10px] px-2 py-0.5 rounded bg-violet-200/80 dark:bg-violet-900/80 text-violet-800 dark:text-violet-300">
                      Automatic Consolidation
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-xs py-2 px-3 bg-white dark:bg-gray-900 rounded-lg border border-violet-200 dark:border-violet-800/40">
                    <div className="flex flex-col">
                      <span className="font-black text-rose-600 dark:text-rose-400 line-through">
                        {mergeSource}
                      </span>
                      <span className="text-[10px] text-gray-400">
                        {sourceStat?.total_items || 0} items
                      </span>
                    </div>

                    <ArrowRight className="w-4 h-4 text-violet-500 shrink-0" />

                    <div className="flex flex-col text-right">
                      <span className="font-black text-emerald-600 dark:text-emerald-400">
                        {mergeTarget}
                      </span>
                      <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-bold">
                        New Total: {(sourceStat?.total_items || 0) + (targetStat?.total_items || 0)} items
                      </span>
                    </div>
                  </div>

                  <p className="text-[11px] text-violet-800 dark:text-violet-300 leading-relaxed">
                    Inventory me se jinki category <b>&ldquo;{mergeSource}&rdquo;</b> hai, wo automatically <b>&ldquo;{mergeTarget}&rdquo;</b> me convert ho jaenge aur <b>&ldquo;{mergeSource}&rdquo;</b> category list se hat jaegi.
                  </p>
                </div>
              )}

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setIsMergeOpen(false)}
                  className="px-4 py-2.5 bg-gray-100 hover:bg-gray-200 dark:bg-gray-800 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-300 text-xs font-bold rounded-xl transition-all cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isPending || !mergeSource || !mergeTarget || mergeSource === mergeTarget}
                  className="px-5 py-2.5 bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-700 hover:to-indigo-700 text-white text-xs font-black rounded-xl shadow-md shadow-violet-500/20 transition-all flex items-center justify-center disabled:opacity-50 cursor-pointer"
                >
                  {isPending ? <Loader2 className="w-4 h-4 animate-spin mr-1.5" /> : null}
                  Confirm & Transfer
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* MODAL 3: Groups Detail Modal (Mobile & Desktop Popup)     */}
      {/* ======================================================== */}
      {viewingGroupsCategory && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-4 animate-in zoom-in-95 duration-200 max-h-[90vh] flex flex-col">
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-gray-100 dark:border-gray-800 pb-3">
              <div className="flex items-center space-x-2.5">
                <div className="p-2 bg-violet-50 dark:bg-violet-950/60 text-violet-600 dark:text-violet-400 rounded-xl">
                  <Layers className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-black text-gray-900 dark:text-white">
                    Associated Groups
                  </h3>
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    Category: <b className="text-violet-600 dark:text-violet-400">{viewingGroupsCategory.name}</b>
                  </p>
                </div>
              </div>
              <button
                onClick={() => setViewingGroupsCategory(null)}
                className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 p-1 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Quick KPI stats inside modal */}
            <div className="grid grid-cols-3 gap-2 py-2.5 px-3 bg-gray-50 dark:bg-gray-800/50 rounded-xl border border-gray-200 dark:border-gray-700 text-center">
              <div>
                <span className="text-[10px] text-gray-500 dark:text-gray-400 block font-semibold">Total Groups</span>
                <span className="text-sm font-black text-gray-900 dark:text-white">{viewingGroupsCategory.groups.length}</span>
              </div>
              <div>
                <span className="text-[10px] text-gray-500 dark:text-gray-400 block font-semibold">Unique Shades</span>
                <span className="text-sm font-black text-indigo-600 dark:text-indigo-400">{viewingGroupsCategory.unique_shades} Shades</span>
                <span className="text-[9px] text-gray-400 block">({viewingGroupsCategory.total_items} items)</span>
              </div>
              <div>
                <span className="text-[10px] text-gray-500 dark:text-gray-400 block font-semibold">Total Stock</span>
                <span className="text-sm font-black text-emerald-600 dark:text-emerald-400">{viewingGroupsCategory.total_pcs.toLocaleString('en-IN')} pcs</span>
              </div>
            </div>

            {/* Search if more than 3 groups */}
            {viewingGroupsCategory.groups.length > 3 && (
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Filter groups..."
                  value={groupSearchInModal}
                  onChange={(e) => setGroupSearchInModal(e.target.value)}
                  className="w-full pl-8 pr-3 py-1.5 text-xs bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg text-gray-900 dark:text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-violet-500"
                />
              </div>
            )}

            {/* Groups List */}
            <div className="flex-1 overflow-y-auto divide-y divide-gray-100 dark:divide-gray-800 pr-1 max-h-72">
              {(viewingGroupsCategory.group_details && viewingGroupsCategory.group_details.length > 0
                ? viewingGroupsCategory.group_details
                : viewingGroupsCategory.groups.map(g => ({ group_name: g, unique_shades: 0, items_count: 0, total_pcs: 0 }))
              )
                .filter(g => g.group_name.toLowerCase().includes(groupSearchInModal.toLowerCase()))
                .map((grp) => (
                  <div key={grp.group_name} className="py-2.5 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-violet-500 shrink-0" />
                      <span className="text-xs font-bold text-gray-800 dark:text-gray-200">
                        {grp.group_name}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="text-[11px] font-black text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/60 px-2 py-0.5 rounded border border-indigo-200 dark:border-indigo-800/60">
                        {grp.unique_shades} shades
                      </span>
                      <span className="text-[10px] text-gray-400 bg-gray-100 dark:bg-gray-800 px-1.5 py-0.5 rounded font-medium" title="Total component items (Panel, L, U)">
                        {grp.items_count} items
                      </span>
                      <span className="text-[11px] font-black text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 px-2 py-0.5 rounded border border-emerald-200 dark:border-emerald-800/40">
                        {grp.total_pcs.toLocaleString('en-IN')} pcs
                      </span>
                    </div>
                  </div>
                ))}
            </div>

            {/* Modal Footer / Close Button */}
            <div className="pt-3 border-t border-gray-100 dark:border-gray-800 text-right">
              <button
                type="button"
                onClick={() => setViewingGroupsCategory(null)}
                className="px-5 py-2 bg-gray-900 hover:bg-black dark:bg-gray-800 dark:hover:bg-gray-700 text-white text-xs font-bold rounded-xl transition-all cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
