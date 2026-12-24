'use client';

import React, { useState, useEffect, useMemo, useTransition } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Package,
  Search,
  Trash2,
  MinusCircle,
  AlertTriangle,
  Boxes,
  Layers,
  Filter,
  CheckCircle2,
  Loader2,
  X,
  AlertCircle,
  IndianRupee,
  ShieldAlert,
  RotateCcw,
  ExternalLink,
  BookOpen,
} from 'lucide-react';
import Link from 'next/link';
import {
  getInventoryItems,
  writeOffStock,
  deleteInventoryGroup,
  unarchiveInventoryGroup,
  type InventoryItem
} from '@/app/actions/inventory';

export default function AdminMasterInventoryPage() {
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedGroup, setSelectedGroup] = useState<string>('ALL');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [isPending, startTransition] = useTransition();

  const loadData = async () => {
    setLoading(true);
    try {
      const data = await getInventoryItems(false);
      setItems(data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  // Toast / notification
  const [notification, setNotification] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Group Delete Modal State
  const [groupToDelete, setGroupToDelete] = useState<{ group_name: string; total_items: number; total_stock: number } | null>(null);

  // Write-off Modal State (For individual item adjustment)
  const [writeOffTarget, setWriteOffTarget] = useState<InventoryItem | null>(null);
  const [writeOffQty, setWriteOffQty] = useState<number | ''>('');
  const [writeOffReason, setWriteOffReason] = useState<string>('Damaged in Godown');
  const [customReason, setCustomReason] = useState<string>('');

  const showToast = (type: 'success' | 'error', message: string) => {
    setNotification({ type, message });
    setTimeout(() => setNotification(null), 4000);
  };

  // Unique groups and categories for filters
  const uniqueGroups = useMemo(() => {
    const set = new Set<string>();
    items.forEach(i => {
      if (i.group_name) set.add(i.group_name);
    });
    return Array.from(set).sort();
  }, [items]);

  const uniqueCategories = useMemo(() => {
    const set = new Set<string>();
    items.forEach(i => {
      if (i.item_category) set.add(i.item_category);
    });
    return Array.from(set).sort();
  }, [items]);

  // Group summary mapping (for quick stats on group deletion)
  const groupStatsMap = useMemo(() => {
    const map = new Map<string, { total_items: number; total_stock: number }>();
    items.forEach(i => {
      const g = i.group_name || 'Unknown';
      if (!map.has(g)) {
        map.set(g, { total_items: 0, total_stock: 0 });
      }
      const entry = map.get(g)!;
      entry.total_items += 1;
      entry.total_stock += i.total_pcs || 0;
    });
    return map;
  }, [items]);

  // Filtered items
  const filteredItems = useMemo(() => {
    return items.filter(item => {
      // Group filter
      if (selectedGroup !== 'ALL' && item.group_name !== selectedGroup) return false;

      // Category filter
      if (selectedCategory !== 'ALL' && item.item_category !== selectedCategory) return false;

      // Search Query filter
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchShade = item.shade_code?.toLowerCase().includes(q);
        const matchGroup = item.group_name?.toLowerCase().includes(q);
        const matchCat = item.item_category?.toLowerCase().includes(q);
        const matchAcc = item.accessory_name?.toLowerCase().includes(q);
        const matchHsn = item.hsn_code?.toLowerCase().includes(q);
        return matchShade || matchGroup || matchCat || matchAcc || matchHsn;
      }

      return true;
    });
  }, [items, selectedGroup, selectedCategory, searchQuery]);

  // KPI Calculations
  const totalActiveItems = useMemo(() => items.length, [items]);
  const totalPhysicalStock = useMemo(() => items.reduce((sum, i) => sum + i.total_pcs, 0), [items]);
  const totalValuation = useMemo(() => {
    return items.reduce((sum, i) => sum + (i.total_pcs * (i.default_price || 0)), 0);
  }, [items]);
  const activeGroupsCount = useMemo(() => uniqueGroups.length, [uniqueGroups]);

  // Handle Confirm Group Deletion
  const handleConfirmDeleteGroup = () => {
    if (!groupToDelete) return;
    const targetGroup = groupToDelete.group_name;

    startTransition(async () => {
      const res = await deleteInventoryGroup(targetGroup);
      if (res.success) {
        showToast('success', res.message || `Deleted group "${targetGroup}" successfully.`);
        setGroupToDelete(null);
        await loadData();
      } else {
        showToast('error', res.error || 'Failed to delete group.');
      }
    });
  };

  // Handle Confirm Write-off
  const handleConfirmWriteOff = (e: React.FormEvent) => {
    e.preventDefault();
    if (!writeOffTarget) return;
    if (!writeOffQty || writeOffQty <= 0) {
      showToast('error', 'Quantity to write off must be greater than 0.');
      return;
    }
    if (writeOffQty > writeOffTarget.total_pcs) {
      showToast('error', `Cannot write off ${writeOffQty} pcs. Maximum available is ${writeOffTarget.total_pcs} pcs.`);
      return;
    }

    const finalReason = writeOffReason === 'Other (Specify)' 
      ? (customReason.trim() || 'Unspecified loss') 
      : writeOffReason;

    startTransition(async () => {
      const res = await writeOffStock(writeOffTarget.id, Number(writeOffQty), finalReason);
      if (res.success) {
        showToast('success', res.message || `Successfully written off ${writeOffQty} pcs.`);
        setWriteOffTarget(null);
        setWriteOffQty('');
        setCustomReason('');
        await loadData();
      } else {
        showToast('error', res.error || 'Failed to process write-off.');
      }
    });
  };

  return (
    <div className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6 font-sans animate-in fade-in slide-in-from-bottom-2 duration-300">
      {/* Toast Notification */}
      <AnimatePresence>
        {notification && (
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className={`fixed top-4 right-4 z-50 px-4 py-3 rounded-xl shadow-xl flex items-center space-x-3 border ${
              notification.type === 'success'
                ? 'bg-emerald-950/90 text-emerald-200 border-emerald-800'
                : 'bg-red-950/90 text-red-200 border-red-800'
            }`}
          >
            {notification.type === 'success' ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
            ) : (
              <AlertCircle className="w-5 h-5 text-red-400 shrink-0" />
            )}
            <span className="text-sm font-semibold">{notification.message}</span>
            <button
              onClick={() => setNotification(null)}
              className="text-gray-400 hover:text-white ml-2 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-gray-200 dark:border-gray-800">
        <div className="flex items-center space-x-3.5">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-red-600 to-indigo-700 flex items-center justify-center shadow-lg shadow-red-500/20 text-white shrink-0">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center space-x-2">
              <h1 className="text-2xl font-black text-gray-900 dark:text-white tracking-tight">
                Master Inventory Register
              </h1>
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-red-50 dark:bg-red-950/50 text-red-600 dark:text-red-400 border border-red-200 dark:border-red-800">
                Admin Control
              </span>
            </div>
            <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400 mt-0.5">
              Live Stock Catalog, Item-Level Write-Offs & Full-Group Archival Controls
            </p>
          </div>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-gray-900/60 backdrop-blur-xl p-4 sm:p-5 rounded-2xl border border-gray-200 dark:border-gray-800/80 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-[11px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">Total Active Items</p>
            <p className="text-xl sm:text-2xl font-black text-gray-900 dark:text-white mt-1">
              {totalActiveItems.toLocaleString('en-IN')}
            </p>
          </div>
          <div className="p-3 bg-blue-50 dark:bg-blue-950/60 rounded-xl text-blue-600 dark:text-blue-400">
            <Boxes className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white dark:bg-gray-900/60 backdrop-blur-xl p-4 sm:p-5 rounded-2xl border border-gray-200 dark:border-gray-800/80 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-[11px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">Physical Stock</p>
            <p className="text-xl sm:text-2xl font-black text-emerald-600 dark:text-emerald-400 mt-1">
              {totalPhysicalStock.toLocaleString('en-IN')} <span className="text-xs font-bold text-gray-400">pcs</span>
            </p>
          </div>
          <div className="p-3 bg-emerald-50 dark:bg-emerald-950/60 rounded-xl text-emerald-600 dark:text-emerald-400">
            <Package className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white dark:bg-gray-900/60 backdrop-blur-xl p-4 sm:p-5 rounded-2xl border border-gray-200 dark:border-gray-800/80 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-[11px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">Stock Valuation</p>
            <p className="text-xl sm:text-2xl font-black text-purple-600 dark:text-purple-400 mt-1">
              ₹{totalValuation.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
            </p>
          </div>
          <div className="p-3 bg-purple-50 dark:bg-purple-950/60 rounded-xl text-purple-600 dark:text-purple-400">
            <IndianRupee className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white dark:bg-gray-900/60 backdrop-blur-xl p-4 sm:p-5 rounded-2xl border border-gray-200 dark:border-gray-800/80 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-[11px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">Active Groups</p>
            <p className="text-xl sm:text-2xl font-black text-teal-600 dark:text-teal-400 mt-1">
              {activeGroupsCount} <span className="text-xs font-bold text-gray-400">groups</span>
            </p>
          </div>
          <div className="p-3 bg-teal-50 dark:bg-teal-950/60 rounded-xl text-teal-600 dark:text-teal-400">
            <Layers className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="bg-white dark:bg-gray-900/60 backdrop-blur-xl p-4 rounded-2xl border border-gray-200 dark:border-gray-800 flex flex-col md:flex-row items-stretch md:items-center gap-3">
        {/* Search */}
        <div className="relative flex-1">
          <div className="absolute left-3 top-1/2 -translate-y-1/2 flex items-center justify-center pointer-events-none text-gray-400">
            <Search className="w-4 h-4" />
          </div>
          <input
            type="text"
            placeholder="Search by shade code, group, accessory, HSN..."
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-4 py-2 bg-gray-50 dark:bg-gray-800/80 border border-gray-200 dark:border-gray-700 rounded-xl text-xs font-bold text-gray-900 dark:text-white focus:bg-white dark:focus:bg-gray-800 focus:ring-2 focus:ring-indigo-500 outline-none transition-all placeholder:text-gray-400"
          />
        </div>

        {/* Group Filter */}
        <div className="w-full md:w-56">
          <select
            value={selectedGroup}
            onChange={e => setSelectedGroup(e.target.value)}
            className="w-full px-3 py-2 bg-gray-50 dark:bg-gray-800/80 border border-gray-200 dark:border-gray-700 rounded-xl text-xs font-bold text-gray-900 dark:text-white focus:bg-white dark:focus:bg-gray-800 focus:ring-2 focus:ring-indigo-500 outline-none cursor-pointer"
          >
            <option value="ALL">All Groups ({uniqueGroups.length})</option>
            {uniqueGroups.map(g => (
              <option key={g} value={g}>{g}</option>
            ))}
          </select>
        </div>

        {/* Category Filter */}
        <div className="w-full md:w-48">
          <select
            value={selectedCategory}
            onChange={e => setSelectedCategory(e.target.value)}
            className="w-full px-3 py-2 bg-gray-50 dark:bg-gray-800/80 border border-gray-200 dark:border-gray-700 rounded-xl text-xs font-bold text-gray-900 dark:text-white focus:bg-white dark:focus:bg-gray-800 focus:ring-2 focus:ring-indigo-500 outline-none cursor-pointer"
          >
            <option value="ALL">All Categories ({uniqueCategories.length})</option>
            {uniqueCategories.map(c => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </div>
      </div>

      {/* Main Inventory Data Table */}
      <div className="bg-white dark:bg-gray-900/60 backdrop-blur-xl rounded-2xl border border-gray-200 dark:border-gray-800 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-gray-50/80 dark:bg-gray-800/60 border-b border-gray-200 dark:border-gray-800 text-[11px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                <th className="py-3.5 px-4">Group Name</th>
                <th className="py-3.5 px-4">Item / Shade</th>
                <th className="py-3.5 px-4">Category & Profile</th>
                <th className="py-3.5 px-4">HSN Code</th>
                <th className="py-3.5 px-4 text-right">Physical Stock</th>
                <th className="py-3.5 px-4 text-right">Default Rate (₹)</th>
                <th className="py-3.5 px-4 text-center">GST Rate</th>
                <th className="py-3.5 px-4 text-center">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 dark:divide-gray-800/60">
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-gray-400">
                    <Loader2 className="w-6 h-6 animate-spin mx-auto text-indigo-600 mb-2" />
                    <p className="text-xs font-semibold">Loading master inventory...</p>
                  </td>
                </tr>
              ) : filteredItems.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-gray-400">
                    <Package className="w-8 h-8 mx-auto text-gray-300 dark:text-gray-600 mb-2" />
                    <p className="text-sm font-bold text-gray-600 dark:text-gray-300">No inventory items found</p>
                    <p className="text-xs text-gray-400 mt-0.5">Try adjusting your search query or group filter.</p>
                  </td>
                </tr>
              ) : (
                filteredItems.map(item => {
                  const gStats = groupStatsMap.get(item.group_name) || { total_items: 1, total_stock: item.total_pcs };
                  return (
                    <tr
                      key={item.id}
                      className="hover:bg-gray-50/60 dark:hover:bg-gray-800/40 transition-colors"
                    >
                      {/* Group Name */}
                      <td className="py-3 px-4">
                        <span className="font-extrabold text-gray-900 dark:text-white text-xs tracking-wide">
                          {item.group_name}
                        </span>
                      </td>

                      {/* Shade Code (Clickable to Item Movement Ledger) */}
                      <td className="py-3 px-4">
                        <Link
                          href={`/inventory/item-ledger?shade=${encodeURIComponent(item.shade_code)}&group=${encodeURIComponent(item.group_name)}`}
                          className="inline-flex items-center gap-1 font-mono font-black text-xs text-blue-700 dark:text-blue-400 hover:text-blue-900 dark:hover:text-blue-200 px-2 py-0.5 rounded bg-blue-50 dark:bg-blue-950/60 hover:bg-blue-100 dark:hover:bg-blue-900/60 border border-blue-200 dark:border-blue-800 transition-colors group cursor-pointer"
                          title={`Click to view Item Movement Ledger for ${item.shade_code}`}
                        >
                          <span>{item.shade_code === 'COMMON' ? 'Group Accessory' : item.shade_code}</span>
                          <ExternalLink className="w-2.5 h-2.5 opacity-60 group-hover:opacity-100" />
                        </Link>
                        {item.pcs_per_box && item.pcs_per_box > 1 && (
                          <span className="ml-1.5 text-[10px] font-bold text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50 px-1.5 py-0.5 rounded">
                            1 Box = {item.pcs_per_box} pcs
                          </span>
                        )}
                      </td>

                      {/* Category & Accessory */}
                      <td className="py-3 px-4">
                        <div className="flex items-center space-x-2">
                          <span className="font-bold text-gray-800 dark:text-gray-200">
                            {item.item_category}
                          </span>
                          {item.accessory_name && (
                            <span className="text-[10px] font-bold text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 px-1.5 py-0.5 rounded">
                              {item.accessory_name}
                            </span>
                          )}
                        </div>
                      </td>

                      {/* HSN Code */}
                      <td className="py-3 px-4 font-mono text-gray-500 dark:text-gray-400 text-xs">
                        {item.hsn_code || '-'}
                      </td>

                      {/* Physical Stock */}
                      <td className="py-3 px-4 text-right">
                        <span
                          className={`font-mono font-bold text-xs px-2 py-0.5 rounded-full ${
                            item.total_pcs > 10
                              ? 'text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50'
                              : item.total_pcs > 0
                              ? 'text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50'
                              : 'text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50'
                          }`}
                        >
                          {item.total_pcs.toLocaleString('en-IN')} pcs
                        </span>
                      </td>

                      {/* Default Price */}
                      <td className="py-3 px-4 text-right font-mono font-bold text-gray-900 dark:text-white">
                        ₹{(item.default_price || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                      </td>

                      {/* GST Rate */}
                      <td className="py-3 px-4 text-center font-mono font-semibold text-gray-600 dark:text-gray-300">
                        {item.default_gst ?? 18}%
                      </td>

                      {/* Actions: Write-off Item (Minus) & Delete Full Group (Trash) */}
                      <td className="py-3 px-4">
                        <div className="flex items-center justify-center space-x-2">
                          {/* Item Movement Ledger Button */}
                          <Link
                            href={`/inventory/item-ledger?shade=${encodeURIComponent(item.shade_code)}&group=${encodeURIComponent(item.group_name)}`}
                            title={`Open Item Movement Ledger for ${item.shade_code}`}
                            className="p-1.5 rounded-lg text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/60 border border-transparent hover:border-blue-200 dark:border-blue-800 transition-colors cursor-pointer"
                          >
                            <BookOpen className="w-4 h-4" />
                          </Link>

                          {/* Write-off Item Button (Orange Minus) */}
                          <button
                            type="button"
                            title={`Write-off stock for ${item.shade_code}`}
                            onClick={() => {
                              setWriteOffTarget(item);
                              setWriteOffQty('');
                              setWriteOffReason('Damaged in Godown');
                              setCustomReason('');
                            }}
                            disabled={item.total_pcs <= 0}
                            className="p-1.5 rounded-lg text-amber-600 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/60 border border-transparent hover:border-amber-200 dark:hover:border-amber-800 transition-colors disabled:opacity-30 disabled:pointer-events-none cursor-pointer"
                          >
                            <MinusCircle className="w-4 h-4" />
                          </button>

                          {/* Delete Entire Group Button (Red Trash) */}
                          <button
                            type="button"
                            title={`Delete Entire "${item.group_name}" Group`}
                            onClick={() => {
                              setGroupToDelete({
                                group_name: item.group_name,
                                total_items: gStats.total_items,
                                total_stock: gStats.total_stock
                              });
                            }}
                            className="p-1.5 rounded-lg text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/60 border border-transparent hover:border-red-200 dark:hover:border-red-800 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ─── MODAL 1: STOCK WRITE-OFF (ADJUSTMENT) ─── */}
      <AnimatePresence>
        {writeOffTarget && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 overflow-y-auto font-sans">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setWriteOffTarget(null)}
              className="fixed inset-0 bg-black/70 backdrop-blur-xs transition-opacity"
            />

            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              className="relative w-full max-w-md bg-white dark:bg-gray-900 rounded-2xl shadow-2xl border border-gray-200 dark:border-gray-800 overflow-hidden z-10"
            >
              {/* Header */}
              <div className="px-5 py-4 bg-gray-900 text-white border-b border-gray-800 flex items-center justify-between">
                <div className="flex items-center space-x-3">
                  <div className="w-8 h-8 rounded-lg bg-amber-500/20 text-amber-400 flex items-center justify-center shrink-0">
                    <MinusCircle className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-sm font-extrabold tracking-tight text-white uppercase">
                      Stock Write-off / Adjustment
                    </h3>
                    <p className="text-[11px] text-gray-400">
                      Deduct physical inventory for damage, loss or sampling
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setWriteOffTarget(null)}
                  className="p-1 rounded-lg text-gray-400 hover:text-white hover:bg-gray-800 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Item Details summary */}
              <div className="p-4 bg-amber-500/5 dark:bg-amber-950/20 border-b border-amber-200 dark:border-amber-900/40 flex items-center justify-between text-xs">
                <div>
                  <span className="font-bold text-gray-900 dark:text-white text-sm font-mono">
                    {writeOffTarget.shade_code}
                  </span>
                  <span className="text-gray-500 dark:text-gray-400 ml-1.5">
                    ({writeOffTarget.group_name} • {writeOffTarget.item_category})
                  </span>
                </div>
                <div className="text-right">
                  <span className="text-[11px] text-gray-500 dark:text-gray-400 block">Available:</span>
                  <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                    {writeOffTarget.total_pcs} pcs
                  </span>
                </div>
              </div>

              {/* Form */}
              <form onSubmit={handleConfirmWriteOff} className="p-5 space-y-4">
                {/* Quantity Input */}
                <div>
                  <div className="flex justify-between items-center mb-1">
                    <label className="block text-xs font-bold text-gray-800 dark:text-gray-200 uppercase tracking-wide">
                      Quantity to Remove <span className="text-red-500">*</span>
                    </label>
                    <span className="text-[11px] text-gray-400 font-mono">
                      Max: {writeOffTarget.total_pcs} pcs
                    </span>
                  </div>
                  <input
                    type="number"
                    required
                    min={1}
                    max={writeOffTarget.total_pcs}
                    autoFocus
                    placeholder="Enter pcs to write off"
                    value={writeOffQty}
                    onChange={e => {
                      const val = e.target.value === '' ? '' : Math.max(1, Number(e.target.value));
                      setWriteOffQty(val);
                    }}
                    className="w-full px-3 py-2 rounded-lg bg-gray-50 dark:bg-gray-800 border border-gray-300 dark:border-gray-700 text-sm font-mono font-bold text-gray-900 dark:text-white focus:ring-2 focus:ring-amber-500 outline-none"
                  />
                  {typeof writeOffQty === 'number' && writeOffQty > 0 && (
                    <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-1 font-mono">
                      New Balance: <span className="font-bold text-gray-900 dark:text-white">{Math.max(0, writeOffTarget.total_pcs - writeOffQty)} pcs</span>
                      {' • '}
                      Value Lost: <span className="font-bold text-red-500">₹{(writeOffQty * (writeOffTarget.default_price || 0)).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                    </p>
                  )}
                </div>

                {/* Reason Dropdown */}
                <div>
                  <label className="block text-xs font-bold text-gray-800 dark:text-gray-200 uppercase tracking-wide mb-1">
                    Reason for Write-off <span className="text-red-500">*</span>
                  </label>
                  <select
                    value={writeOffReason}
                    onChange={e => setWriteOffReason(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-gray-50 dark:bg-gray-800 border border-gray-300 dark:border-gray-700 text-xs font-bold text-gray-900 dark:text-white focus:ring-2 focus:ring-amber-500 outline-none cursor-pointer"
                  >
                    <option value="Damaged in Godown">Damaged in Godown / Handling</option>
                    <option value="Transit Damage">Transit / Delivery Damage</option>
                    <option value="Lost / Inventory Shrinkage">Lost / Inventory Shrinkage</option>
                    <option value="Manufacturing Quality Defect">Manufacturing / Quality Defect</option>
                    <option value="Showroom Sample Usage">Showroom Sample / Display Usage</option>
                    <option value="Other (Specify)">Other (Specify Custom Reason)</option>
                  </select>
                </div>

                {/* Custom Reason Textarea if "Other" selected */}
                {writeOffReason === 'Other (Specify)' && (
                  <div>
                    <label className="block text-xs font-bold text-gray-800 dark:text-gray-200 uppercase tracking-wide mb-1">
                      Specify Custom Reason <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Water leakage, broken in sorting"
                      value={customReason}
                      onChange={e => setCustomReason(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-gray-50 dark:bg-gray-800 border border-gray-300 dark:border-gray-700 text-xs text-gray-900 dark:text-white focus:ring-2 focus:ring-amber-500 outline-none"
                    />
                  </div>
                )}

                {/* Action Buttons */}
                <div className="pt-3 border-t border-gray-100 dark:border-gray-800 flex items-center justify-end space-x-3">
                  <button
                    type="button"
                    onClick={() => setWriteOffTarget(null)}
                    className="px-4 py-2 rounded-lg text-xs font-bold text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isPending || !writeOffQty || writeOffQty <= 0 || writeOffQty > writeOffTarget.total_pcs}
                    className="px-4 py-2 rounded-lg text-xs font-bold bg-amber-600 hover:bg-amber-700 text-white shadow-md shadow-amber-600/20 disabled:opacity-50 flex items-center space-x-2 cursor-pointer"
                  >
                    {isPending ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Deducting...</span>
                      </>
                    ) : (
                      <span>Confirm Stock Write-off</span>
                    )}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ─── MODAL 2: GROUP DELETION (ARCHIVAL) CONFIRMATION ─── */}
      <AnimatePresence>
        {groupToDelete && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 overflow-y-auto font-sans">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setGroupToDelete(null)}
              className="fixed inset-0 bg-black/70 backdrop-blur-xs transition-opacity"
            />

            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              className="relative w-full max-w-md bg-white dark:bg-gray-900 rounded-2xl shadow-2xl border border-gray-200 dark:border-gray-800 overflow-hidden z-10 p-6 space-y-4"
            >
              <div className="flex items-start space-x-4">
                <div className="w-10 h-10 rounded-xl bg-red-100 dark:bg-red-950/80 text-red-600 dark:text-red-400 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-gray-900 dark:text-white">
                    Delete Entire Group [{groupToDelete.group_name}]?
                  </h3>
                  <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 leading-relaxed">
                    Are you sure you want to delete the entire <strong className="text-gray-900 dark:text-white font-bold">[{groupToDelete.group_name}]</strong> group? All panels and accessories under this group will be hidden from new billing.
                  </p>
                </div>
              </div>

              {/* Group summary */}
              <div className="p-3 bg-gray-50 dark:bg-gray-800/80 rounded-xl border border-gray-200 dark:border-gray-700 text-xs font-mono">
                <p className="text-gray-900 dark:text-white font-bold">
                  Group: {groupToDelete.group_name}
                </p>
                <p className="text-gray-500 dark:text-gray-400 text-[11px] mt-0.5">
                  Items Affected: {groupToDelete.total_items} shades • {groupToDelete.total_stock.toLocaleString('en-IN')} pcs
                </p>
              </div>

              {/* Actions */}
              <div className="pt-2 flex items-center justify-end space-x-3">
                <button
                  type="button"
                  onClick={() => setGroupToDelete(null)}
                  className="px-4 py-2 rounded-lg text-xs font-bold text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirmDeleteGroup}
                  disabled={isPending}
                  className="px-4 py-2 rounded-lg text-xs font-bold bg-red-600 hover:bg-red-700 text-white shadow-md shadow-red-600/20 disabled:opacity-50 flex items-center space-x-2 cursor-pointer"
                >
                  {isPending ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Deleting Group...</span>
                    </>
                  ) : (
                    <span>Yes, Delete Group</span>
                  )}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
