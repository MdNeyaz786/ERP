'use client';

import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { 
  Database, AlertTriangle, ShieldAlert, CheckCircle2, GitMerge, 
  ArrowRightLeft, Loader2, ArrowLeft, X, Layers, ArrowRight, Sparkles, Info 
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import Link from 'next/link';
import { 
  getDistinctGroups, 
  getSafeRenameCategories, 
  getDistinctCategoriesInGroup, 
  getDistinctShadesInCategory, 
  getDistinctShadesInGroup, 
  getStockQuantity, 
  mergeGroups, 
  getGroupMergePreview,
  type GroupMergePreviewData,
  shiftItemStock, 
  renameShadeCode, 
  renameSafeCategory 
} from '@/app/actions/surgical';

type Tab = 'rename' | 'merge' | 'shift' | 'shade';

export default function SurgicalStrikePage() {
  const [activeTab, setActiveTab] = useState<Tab>('rename');
  const [mounted, setMounted] = useState(false);
  
  // Shared State
  const [distinctGroups, setDistinctGroups] = useState<string[]>([]);
  const [isFetchingGroups, setIsFetchingGroups] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error', text: string } | null>(null);

  // Tab 1: Rename State
  const [groupName, setGroupName] = useState('');
  const [oldCategory, setOldCategory] = useState('');
  const [newCategory, setNewCategory] = useState('');
  const [distinctSafeCategories, setDistinctSafeCategories] = useState<string[]>([]);
  const [isFetchingSafeCategories, setIsFetchingSafeCategories] = useState(false);

  // Tab 2: Merge State & Modal
  const [mergeSource, setMergeSource] = useState('');
  const [mergeTarget, setMergeTarget] = useState('');
  const [mergePreviewData, setMergePreviewData] = useState<GroupMergePreviewData | null>(null);
  const [isMergeModalOpen, setIsMergeModalOpen] = useState(false);
  const [isPreparingMerge, setIsPreparingMerge] = useState(false);
  const [isMerging, setIsMerging] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Tab 3: Shift State
  const [shiftSource, setShiftSource] = useState('');
  const [shiftTarget, setShiftTarget] = useState('');
  const [shiftCategory, setShiftCategory] = useState('');
  const [shiftShade, setShiftShade] = useState('');
  const [shiftQuantity, setShiftQuantity] = useState<number | ''>('');
  
  const [distinctCategories, setDistinctCategories] = useState<string[]>([]);
  const [distinctShades, setDistinctShades] = useState<string[]>([]);
  const [availableStock, setAvailableStock] = useState<number | null>(null);
  const [isFetchingCategories, setIsFetchingCategories] = useState(false);
  const [isFetchingShades, setIsFetchingShades] = useState(false);
  const [isFetchingStock, setIsFetchingStock] = useState(false);

  // Tab 4: Shade Rename State
  const [shadeGroup, setShadeGroup] = useState('');
  const [oldShade, setOldShade] = useState('');
  const [newShade, setNewShade] = useState('');
  
  const [groupShades, setGroupShades] = useState<string[]>([]);
  const [isFetchingGroupShades, setIsFetchingGroupShades] = useState(false);

  // Fetch groups on mount
  useEffect(() => {
    let isMounted = true;
    const fetchGroups = async () => {
      setIsFetchingGroups(true);
      const groups = await getDistinctGroups();
      if (isMounted) setDistinctGroups(groups);
      setIsFetchingGroups(false);
    };
    fetchGroups();
    return () => { isMounted = false; };
  }, []);

  // Fetch safe categories for Tab 1
  useEffect(() => {
    let isMounted = true;
    const fetchSafeCategories = async () => {
      if (!groupName) {
        setDistinctSafeCategories([]);
        return;
      }
      setIsFetchingSafeCategories(true);
      setOldCategory('');
      const categories = await getSafeRenameCategories(groupName);
      if (isMounted) setDistinctSafeCategories(categories);
      setIsFetchingSafeCategories(false);
    };
    fetchSafeCategories();
    return () => { isMounted = false; };
  }, [groupName]);

  // Fetch categories for Tab 3
  useEffect(() => {
    let isMounted = true;
    const fetchCategories = async () => {
      if (!shiftSource) {
        setDistinctCategories([]);
        return;
      }
      setIsFetchingCategories(true);
      setShiftCategory('');
      setShiftShade('');
      setAvailableStock(null);
      const cats = await getDistinctCategoriesInGroup(shiftSource);
      if (isMounted) setDistinctCategories(cats);
      setIsFetchingCategories(false);
    };
    fetchCategories();
    return () => { isMounted = false; };
  }, [shiftSource]);

  // Fetch shades for Tab 3
  useEffect(() => {
    let isMounted = true;
    const fetchShades = async () => {
      if (!shiftSource || !shiftCategory) {
        setDistinctShades([]);
        return;
      }
      setIsFetchingShades(true);
      setShiftShade('');
      setAvailableStock(null);
      const shades = await getDistinctShadesInCategory(shiftSource, shiftCategory);
      if (isMounted) setDistinctShades(shades);
      setIsFetchingShades(false);
    };
    fetchShades();
    return () => { isMounted = false; };
  }, [shiftSource, shiftCategory]);

  // Fetch available stock for Tab 3
  useEffect(() => {
    let isMounted = true;
    const fetchStock = async () => {
      if (!shiftSource || !shiftCategory || !shiftShade) {
        setAvailableStock(null);
        return;
      }
      setIsFetchingStock(true);
      const stock = await getStockQuantity(shiftSource, shiftCategory, shiftShade);
      if (isMounted) setAvailableStock(stock);
      setIsFetchingStock(false);
    };
    fetchStock();
    return () => { isMounted = false; };
  }, [shiftSource, shiftCategory, shiftShade]);

  // Fetch shades for Tab 4
  useEffect(() => {
    let isMounted = true;
    const fetchShades = async () => {
      if (!shadeGroup) {
        setGroupShades([]);
        return;
      }
      setIsFetchingGroupShades(true);
      setOldShade('');
      const shades = await getDistinctShadesInGroup(shadeGroup);
      if (isMounted) setGroupShades(shades);
      setIsFetchingGroupShades(false);
    };
    fetchShades();
    return () => { isMounted = false; };
  }, [shadeGroup]);

  const handleRename = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!groupName || !oldCategory || !newCategory) {
      setMessage({ type: 'error', text: 'All fields are required.' });
      return;
    }
    if (!confirm(`Are you sure you want to rename category "${oldCategory}" to "${newCategory}" inside group "${groupName}"?`)) return;

    setIsLoading(true);
    setMessage(null);
    const result = await renameSafeCategory(groupName, oldCategory, newCategory);
    if (result.success) {
      setMessage({ type: 'success', text: result.message || 'Rename successful' });
      setOldCategory('');
      setNewCategory('');
      setDistinctSafeCategories(await getSafeRenameCategories(groupName));
    } else {
      setMessage({ type: 'error', text: result.error || 'Rename failed' });
    }
    setIsLoading(false);
  };

  const handleMerge = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mergeSource || !mergeTarget) {
      setMessage({ type: 'error', text: 'Please select both source and target groups.' });
      return;
    }
    if (mergeSource === mergeTarget) {
      setMessage({ type: 'error', text: 'Source and Target cannot be the same group.' });
      return;
    }

    setIsPreparingMerge(true);
    setMessage(null);
    const result = await getGroupMergePreview(mergeSource, mergeTarget);
    setIsPreparingMerge(false);

    if (result.success && result.preview) {
      setMergePreviewData(result.preview);
      setIsMergeModalOpen(true);
    } else {
      setMessage({ type: 'error', text: result.error || 'Failed to prepare merge preview.' });
    }
  };

  const executeConfirmMerge = async () => {
    if (!mergeSource || !mergeTarget) return;

    setIsMerging(true);
    const result = await mergeGroups(mergeSource, mergeTarget);
    setIsMerging(false);
    setIsMergeModalOpen(false);

    if (result.success) {
      setMessage({ type: 'success', text: result.message || 'Merge successful' });
      setMergeSource('');
      setMergeTarget('');
      setMergePreviewData(null);
      setDistinctGroups(await getDistinctGroups());
    } else {
      setMessage({ type: 'error', text: result.error || 'Merge failed' });
    }
  };

  const handleShift = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!shiftSource || !shiftCategory || !shiftShade || !shiftTarget || !shiftQuantity) {
      setMessage({ type: 'error', text: 'All fields are required.' });
      return;
    }
    if (shiftSource === shiftTarget) {
      setMessage({ type: 'error', text: 'Source and Target groups must be different.' });
      return;
    }
    const q = Number(shiftQuantity);
    if (q <= 0 || (availableStock !== null && q > availableStock)) {
      setMessage({ type: 'error', text: 'Invalid quantity.' });
      return;
    }
    if (!confirm(`WARNING: You are about to shift ${q} pcs of item "${shiftCategory} - ${shiftShade}" from "${shiftSource}" to "${shiftTarget}". Are you sure?`)) return;

    setIsLoading(true);
    setMessage(null);
    const result = await shiftItemStock(shiftSource, shiftCategory, shiftShade, shiftTarget, q);
    if (result.success) {
      setMessage({ type: 'success', text: result.message || 'Shift successful' });
      setShiftCategory('');
      setShiftShade('');
      setShiftQuantity('');
      setAvailableStock(null);
      setDistinctCategories(await getDistinctCategoriesInGroup(shiftSource));
    } else {
      setMessage({ type: 'error', text: result.error || 'Shift failed' });
    }
    setIsLoading(false);
  };

  const handleShadeRename = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!shadeGroup || !oldShade || !newShade) {
      setMessage({ type: 'error', text: 'All fields are required.' });
      return;
    }
    if (!confirm(`WARNING: You are about to safely rename shade "${oldShade}" to "${newShade}" within "${shadeGroup}". Are you sure?`)) return;

    setIsLoading(true);
    setMessage(null);
    const result = await renameShadeCode(shadeGroup, oldShade, newShade);
    if (result.success) {
      setMessage({ type: 'success', text: result.message || 'Rename successful' });
      setOldShade('');
      setNewShade('');
      setGroupShades(await getDistinctShadesInGroup(shadeGroup));
    } else {
      setMessage({ type: 'error', text: result.error || 'Rename failed' });
    }
    setIsLoading(false);
  };

  return (
    <div className="w-full max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8 font-sans animate-in fade-in slide-in-from-bottom-2 duration-300">
      {/* Header Section */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-gray-200 dark:border-gray-800">
        <div className="flex items-center space-x-3.5">
          <div className="w-12 h-12 rounded-2xl bg-amber-600 flex items-center justify-center shadow-lg shadow-amber-500/20 text-white shrink-0">
            <Database className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center space-x-2">
              <h1 className="text-2xl sm:text-3xl font-black text-gray-900 dark:text-white tracking-tight">
                Surgical Strike
              </h1>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 border border-amber-200 dark:border-amber-800">
                Master Fixes
              </span>
            </div>
            <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400 mt-0.5">
              Live database correction tools, typo merge, category rename, and item reallocation.
            </p>
          </div>
        </div>

        <Link
          href="/admin"
          className="self-start sm:self-auto px-3.5 py-2 rounded-xl bg-gray-100 hover:bg-gray-200 dark:bg-gray-800 dark:hover:bg-gray-700 text-xs font-bold text-gray-700 dark:text-gray-300 flex items-center gap-1.5 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" /> Back to Admin
        </Link>
      </div>

      {/* Message Feedback Alert */}
      {message && (
        <div className={`p-4 rounded-xl flex items-center gap-3 border shadow-sm ${
          message.type === 'success' 
            ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800' 
            : 'bg-red-50 dark:bg-red-950/50 text-red-800 dark:text-red-300 border-red-200 dark:border-red-800'
        }`}>
          {message.type === 'success' ? <CheckCircle2 className="w-5 h-5 shrink-0" /> : <AlertTriangle className="w-5 h-5 shrink-0" />}
          <span className="font-bold text-xs sm:text-sm">{message.text}</span>
        </div>
      )}

      {/* Tab Navigation */}
      <div className="flex overflow-x-auto sm:flex-wrap gap-2 p-1.5 bg-gray-200/80 dark:bg-gray-800/80 rounded-2xl w-full sm:w-fit" style={{ scrollbarWidth: 'none' }}>
        <button 
          onClick={() => { setActiveTab('rename'); setMessage(null); }}
          className={`shrink-0 px-4 py-2.5 rounded-xl font-bold text-xs sm:text-sm transition-all flex items-center gap-2 ${
            activeTab === 'rename' 
              ? 'bg-white dark:bg-gray-900 shadow-sm text-indigo-700 dark:text-indigo-400' 
              : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white'
          }`}
        >
          <ShieldAlert className="w-4 h-4" /> Safe Category Rename
        </button>
        <button 
          onClick={() => { setActiveTab('merge'); setMessage(null); }}
          className={`shrink-0 px-4 py-2.5 rounded-xl font-bold text-xs sm:text-sm transition-all flex items-center gap-2 ${
            activeTab === 'merge' 
              ? 'bg-white dark:bg-gray-900 shadow-sm text-blue-700 dark:text-blue-400' 
              : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white'
          }`}
        >
          <GitMerge className="w-4 h-4" /> Merge Groups
        </button>
        <button 
          onClick={() => { setActiveTab('shift'); setMessage(null); }}
          className={`shrink-0 px-4 py-2.5 rounded-xl font-bold text-xs sm:text-sm transition-all flex items-center gap-2 ${
            activeTab === 'shift' 
              ? 'bg-white dark:bg-gray-900 shadow-sm text-amber-700 dark:text-amber-400' 
              : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white'
          }`}
        >
          <ArrowRightLeft className="w-4 h-4" /> Shift Item
        </button>
        <button 
          onClick={() => { setActiveTab('shade'); setMessage(null); }}
          className={`shrink-0 px-4 py-2.5 rounded-xl font-bold text-xs sm:text-sm transition-all flex items-center gap-2 ${
            activeTab === 'shade' 
              ? 'bg-white dark:bg-gray-900 shadow-sm text-fuchsia-700 dark:text-fuchsia-400' 
              : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white'
          }`}
        >
          <AlertTriangle className="w-4 h-4" /> Shade Rename
        </button>
      </div>

      <div className="max-w-3xl w-full">
        {/* TAB 1: RENAME CATEGORY */}
        {activeTab === 'rename' && (
          <div className="bg-white dark:bg-gray-900 p-6 rounded-2xl shadow-sm border border-gray-200 dark:border-gray-800 animate-in fade-in slide-in-from-bottom-2 duration-300">
            <div className="flex items-center gap-3 mb-3">
              <ShieldAlert className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
              <h2 className="text-base font-bold text-gray-900 dark:text-white">Safe Category Rename</h2>
            </div>
            <p className="text-xs text-gray-500 dark:text-gray-400 mb-6">Strictly limited to rewriting category names within a specific group to avoid accidental corruption of core data.</p>
            
            <form onSubmit={handleRename} className="space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-gray-300 mb-1.5">1. Select Target Group</label>
                <select 
                  required
                  value={groupName}
                  onChange={(e) => setGroupName(e.target.value)}
                  disabled={isFetchingGroups || distinctGroups.length === 0}
                  className="w-full p-3 bg-gray-50 dark:bg-gray-800 border border-gray-300 dark:border-gray-700 text-gray-900 dark:text-white rounded-xl text-sm focus:ring-2 focus:ring-indigo-500 outline-none disabled:opacity-50"
                >
                  <option value="" disabled>{isFetchingGroups ? 'Loading groups...' : '-- Select Group --'}</option>
                  {distinctGroups.map(grp => <option key={grp} value={grp}>{grp}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-gray-300 mb-1.5">2. Select Category to Rename</label>
                <select 
                  required
                  value={oldCategory}
                  onChange={(e) => setOldCategory(e.target.value)}
                  disabled={!groupName || isFetchingSafeCategories || distinctSafeCategories.length === 0}
                  className="w-full p-3 bg-gray-50 dark:bg-gray-800 border border-gray-300 dark:border-gray-700 text-gray-900 dark:text-white rounded-xl text-sm focus:ring-2 focus:ring-indigo-500 outline-none disabled:opacity-50"
                >
                  <option value="" disabled>
                    {!groupName ? 'Select a group first' : (isFetchingSafeCategories ? 'Loading categories...' : (distinctSafeCategories.length === 0 ? 'No safe categories found in this group' : '-- Select Existing Category --'))}
                  </option>
                  {distinctSafeCategories.map(cat => <option key={cat} value={cat}>{cat}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-gray-300 mb-1.5">3. Enter New Category Name</label>
                <input 
                  type="text" 
                  required
                  placeholder="e.g., Corner Clip"
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value)}
                  disabled={!oldCategory}
                  className="w-full p-3 bg-gray-50 dark:bg-gray-800 border border-gray-300 dark:border-gray-700 text-gray-900 dark:text-white rounded-xl text-sm focus:ring-2 focus:ring-indigo-500 outline-none disabled:opacity-50"
                />
              </div>
              <button 
                type="submit" 
                disabled={isLoading}
                className="w-full mt-4 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold py-3 rounded-xl transition-all shadow-md active:scale-95 disabled:opacity-50 cursor-pointer"
              >
                {isLoading ? 'EXECUTING...' : 'EXECUTE RENAME'}
              </button>
            </form>
          </div>
        )}

        {/* TAB 2: MERGE GROUPS */}
        {activeTab === 'merge' && (
          <div className="bg-white dark:bg-gray-900 p-6 rounded-2xl shadow-sm border border-gray-200 dark:border-gray-800 animate-in fade-in slide-in-from-bottom-2 duration-300">
            <div className="flex items-center gap-3 mb-3">
              <GitMerge className="w-5 h-5 text-blue-600 dark:text-blue-400" />
              <h2 className="text-base font-bold text-gray-900 dark:text-white">Merge Groups (Fix Typos)</h2>
            </div>
            <p className="text-xs text-gray-500 dark:text-gray-400 mb-6">Migrates all stock items and historical ledger records from a wrongly spelled group into the correct target group.</p>
            
            <form onSubmit={handleMerge} className="space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-gray-300 mb-1.5">1. Source Group (Wrong Name / Typo)</label>
                <select 
                  required
                  value={mergeSource}
                  onChange={(e) => setMergeSource(e.target.value)}
                  disabled={isFetchingGroups || distinctGroups.length === 0}
                  className="w-full p-3 bg-gray-50 dark:bg-gray-800 border border-gray-300 dark:border-gray-700 text-gray-900 dark:text-white rounded-xl text-sm focus:ring-2 focus:ring-blue-500 outline-none disabled:opacity-50"
                >
                  <option value="" disabled>{isFetchingGroups ? 'Loading groups...' : '-- Select Source Group --'}</option>
                  {distinctGroups.map(grp => <option key={grp} value={grp}>{grp}</option>)}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-gray-300 mb-1.5">2. Target Group (Correct Name)</label>
                <select 
                  required
                  value={mergeTarget}
                  onChange={(e) => setMergeTarget(e.target.value)}
                  disabled={isFetchingGroups || distinctGroups.length === 0 || !mergeSource}
                  className="w-full p-3 bg-gray-50 dark:bg-gray-800 border border-gray-300 dark:border-gray-700 text-gray-900 dark:text-white rounded-xl text-sm focus:ring-2 focus:ring-blue-500 outline-none disabled:opacity-50"
                >
                  <option value="" disabled>{!mergeSource ? 'Select Source first' : (isFetchingGroups ? 'Loading groups...' : '-- Select Target Group --')}</option>
                  {distinctGroups.filter(g => g !== mergeSource).map(grp => <option key={grp} value={grp}>{grp}</option>)}
                </select>
              </div>

              <div className="bg-blue-50 dark:bg-blue-950/40 p-4 rounded-xl border border-blue-200 dark:border-blue-900/60 mt-2">
                <p className="text-xs font-bold text-blue-900 dark:text-blue-200">What happens next?</p>
                <p className="text-xs text-blue-800 dark:text-blue-300 mt-1">Every single item inside &quot;{mergeSource || 'Source'}&quot; will be moved to &quot;{mergeTarget || 'Target'}&quot;. The &quot;{mergeSource || 'Source'}&quot; group will become empty.</p>
              </div>

              <button 
                type="submit" 
                disabled={isPreparingMerge || isMerging || !mergeSource || !mergeTarget}
                className="w-full mt-4 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold py-3 rounded-xl transition-all shadow-md active:scale-95 disabled:opacity-50 cursor-pointer flex items-center justify-center gap-2"
              >
                {isPreparingMerge ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin text-white" />
                    <span>CHECKING GROUP CONFLICTS...</span>
                  </>
                ) : (
                  <>
                    <GitMerge className="w-4 h-4 text-white" />
                    <span>REVIEW & MERGE GROUPS</span>
                  </>
                )}
              </button>
            </form>
          </div>
        )}

        {/* TAB 3: SHIFT ITEM */}
        {activeTab === 'shift' && (
          <div className="bg-white dark:bg-gray-900 p-6 rounded-2xl shadow-sm border border-gray-200 dark:border-gray-800 animate-in fade-in slide-in-from-bottom-2 duration-300">
            <div className="flex items-center gap-3 mb-3">
              <ArrowRightLeft className="w-5 h-5 text-amber-600 dark:text-amber-400" />
              <h2 className="text-base font-bold text-gray-900 dark:text-white">Shift Item to Another Group</h2>
            </div>
            <p className="text-xs text-gray-500 dark:text-gray-400 mb-6">Move a specific item (e.g. wrongly inwarded L-Profile) from one group into another without affecting other items.</p>
            
            <form onSubmit={handleShift} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="col-span-1 md:col-span-2">
                  <label className="block text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-gray-300 mb-1.5">1. Source Group</label>
                  <select 
                    required
                    value={shiftSource}
                    onChange={(e) => setShiftSource(e.target.value)}
                    disabled={isFetchingGroups || distinctGroups.length === 0}
                    className="w-full p-3 bg-gray-50 dark:bg-gray-800 border border-gray-300 dark:border-gray-700 text-gray-900 dark:text-white rounded-xl text-sm focus:ring-2 focus:ring-amber-500 outline-none disabled:opacity-50"
                  >
                    <option value="" disabled>{isFetchingGroups ? 'Loading groups...' : '-- Select Source Group --'}</option>
                    {distinctGroups.map(grp => <option key={grp} value={grp}>{grp}</option>)}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-gray-300 mb-1.5">2. Item Category</label>
                  <select 
                    required
                    value={shiftCategory}
                    onChange={(e) => setShiftCategory(e.target.value)}
                    disabled={!shiftSource || isFetchingCategories || distinctCategories.length === 0}
                    className="w-full p-3 bg-gray-50 dark:bg-gray-800 border border-gray-300 dark:border-gray-700 text-gray-900 dark:text-white rounded-xl text-sm focus:ring-2 focus:ring-amber-500 outline-none disabled:opacity-50"
                  >
                    <option value="" disabled>
                      {!shiftSource ? 'Select Source first' : (isFetchingCategories ? 'Loading...' : (distinctCategories.length === 0 ? 'No categories found' : '-- Category --'))}
                    </option>
                    {distinctCategories.map(cat => <option key={cat} value={cat}>{cat}</option>)}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-gray-300 mb-1.5">3. Item Shade / Accessory Name</label>
                  <select 
                    required
                    value={shiftShade}
                    onChange={(e) => setShiftShade(e.target.value)}
                    disabled={!shiftCategory || isFetchingShades || distinctShades.length === 0}
                    className="w-full p-3 bg-gray-50 dark:bg-gray-800 border border-gray-300 dark:border-gray-700 text-gray-900 dark:text-white rounded-xl text-sm focus:ring-2 focus:ring-amber-500 outline-none disabled:opacity-50"
                  >
                    <option value="" disabled>
                      {!shiftCategory ? 'Select Category first' : (isFetchingShades ? 'Loading...' : (distinctShades.length === 0 ? 'No shades found' : '-- Select Shade --'))}
                    </option>
                    {distinctShades.map(shade => <option key={shade} value={shade}>{shade}</option>)}
                  </select>
                </div>
                
                <div className="col-span-1 md:col-span-2 pt-2 grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-gray-300 mb-1.5">4. Quantity to Shift</label>
                    <input 
                      type="number" 
                      required
                      min="1"
                      max={availableStock ?? undefined}
                      value={shiftQuantity}
                      onChange={(e) => setShiftQuantity(e.target.value === '' ? '' : Number(e.target.value))}
                      disabled={!shiftShade || isFetchingStock || availableStock === null}
                      className="w-full p-3 bg-gray-50 dark:bg-gray-800 border border-gray-300 dark:border-gray-700 text-gray-900 dark:text-white rounded-xl text-sm focus:ring-2 focus:ring-amber-500 outline-none disabled:opacity-50 font-mono"
                      placeholder="0"
                    />
                    {shiftShade && (
                      <p className="text-xs mt-1 font-bold text-amber-600 dark:text-amber-400">
                        {isFetchingStock ? 'Checking stock...' : `Available Stock: ${availableStock || 0} pcs`}
                      </p>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-gray-300 mb-1.5">5. Target Group</label>
                    <select 
                      required
                      value={shiftTarget}
                      onChange={(e) => setShiftTarget(e.target.value)}
                      disabled={isFetchingGroups || distinctGroups.length === 0 || !shiftSource}
                      className="w-full p-3 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/60 text-gray-900 dark:text-white rounded-xl text-sm focus:ring-2 focus:ring-amber-500 outline-none disabled:opacity-50"
                    >
                      <option value="" disabled>{!shiftSource ? 'Select Source first' : '-- Select Target Group --'}</option>
                      {distinctGroups.filter(g => g !== shiftSource).map(grp => <option key={grp} value={grp}>{grp}</option>)}
                    </select>
                  </div>
                </div>
              </div>

              <button 
                type="submit" 
                disabled={isLoading || !shiftShade || !shiftTarget || !shiftQuantity || (availableStock !== null && Number(shiftQuantity) > availableStock) || Number(shiftQuantity) <= 0}
                className="w-full mt-4 bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold py-3 rounded-xl transition-all shadow-md active:scale-95 disabled:opacity-50 cursor-pointer"
              >
                {isLoading ? 'SHIFTING...' : 'SHIFT ITEM STOCK'}
              </button>
            </form>
          </div>
        )}

        {/* TAB 4: SHADE RENAME */}
        {activeTab === 'shade' && (
          <div className="bg-white dark:bg-gray-900 p-6 rounded-2xl shadow-sm border border-gray-200 dark:border-gray-800 animate-in fade-in slide-in-from-bottom-2 duration-300">
            <div className="flex items-center gap-3 mb-3">
              <AlertTriangle className="w-5 h-5 text-fuchsia-600 dark:text-fuchsia-400" />
              <h2 className="text-base font-bold text-gray-900 dark:text-white">Safe Shade Rename</h2>
            </div>
            <p className="text-xs text-gray-500 dark:text-gray-400 mb-6">Strictly limited to rewriting shade codes within a specific group. Built-in collision protection prevents creating duplicates.</p>
            
            <form onSubmit={handleShadeRename} className="space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-gray-300 mb-1.5">1. Select Target Group</label>
                <select 
                  required
                  value={shadeGroup}
                  onChange={(e) => setShadeGroup(e.target.value)}
                  disabled={isFetchingGroups || distinctGroups.length === 0}
                  className="w-full p-3 bg-gray-50 dark:bg-gray-800 border border-gray-300 dark:border-gray-700 text-gray-900 dark:text-white rounded-xl text-sm focus:ring-2 focus:ring-fuchsia-500 outline-none disabled:opacity-50"
                >
                  <option value="" disabled>{isFetchingGroups ? 'Loading groups...' : '-- Select Group --'}</option>
                  {distinctGroups.map(grp => <option key={grp} value={grp}>{grp}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-gray-300 mb-1.5">2. Select Old Shade Code</label>
                <select 
                  required
                  value={oldShade}
                  onChange={(e) => setOldShade(e.target.value)}
                  disabled={!shadeGroup || isFetchingGroupShades || groupShades.length === 0}
                  className="w-full p-3 bg-gray-50 dark:bg-gray-800 border border-gray-300 dark:border-gray-700 text-gray-900 dark:text-white rounded-xl text-sm focus:ring-2 focus:ring-fuchsia-500 outline-none disabled:opacity-50"
                >
                  <option value="" disabled>
                    {!shadeGroup ? 'Select a group first' : (isFetchingGroupShades ? 'Loading shade codes...' : (groupShades.length === 0 ? 'No shades found in this group' : '-- Select Existing Shade --'))}
                  </option>
                  {groupShades.map(shade => <option key={shade} value={shade}>{shade}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-gray-300 mb-1.5">3. New Shade Code</label>
                <input 
                  type="text" 
                  required
                  placeholder="e.g., PP201"
                  value={newShade}
                  onChange={(e) => setNewShade(e.target.value)}
                  disabled={!oldShade}
                  className="w-full p-3 bg-gray-50 dark:bg-gray-800 border border-gray-300 dark:border-gray-700 text-gray-900 dark:text-white rounded-xl text-sm focus:ring-2 focus:ring-fuchsia-500 outline-none disabled:opacity-50"
                />
              </div>
              <button 
                type="submit" 
                disabled={isLoading || !oldShade || !newShade}
                className="w-full mt-4 bg-fuchsia-600 hover:bg-fuchsia-700 text-white text-xs font-bold py-3 rounded-xl transition-all shadow-md active:scale-95 disabled:opacity-50 cursor-pointer"
              >
                {isLoading ? 'EXECUTING...' : 'EXECUTE CODE RENAME'}
              </button>
            </form>
          </div>
        )}
      </div>

      {/* ── Merge Confirmation Modal with Conflict Resolution ── */}
      {mounted && typeof document !== 'undefined' && createPortal(
        <AnimatePresence>
          {isMergeModalOpen && mergePreviewData && (
            <div 
              className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200"
              onClick={() => !isMerging && setIsMergeModalOpen(false)}
            >
              <motion.div
                initial={{ opacity: 0, scale: 0.95, y: 15 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95, y: 15 }}
                transition={{ duration: 0.2 }}
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
              >
                {/* Modal Header */}
                <div className="p-5 sm:p-6 border-b border-gray-100 dark:border-gray-800 flex items-start justify-between gap-3 bg-gradient-to-r from-blue-50/70 to-indigo-50/70 dark:from-blue-950/30 dark:to-indigo-950/30">
                  <div className="flex items-center gap-3">
                    <div className="w-11 h-11 rounded-2xl bg-blue-600 text-white flex items-center justify-center shadow-lg shadow-blue-500/30 shrink-0">
                      <GitMerge className="w-6 h-6" />
                    </div>
                    <div>
                      <h3 className="text-base sm:text-lg font-black text-gray-900 dark:text-white">
                        Confirm Group Merge
                      </h3>
                      <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                        Migrating <strong className="text-gray-800 dark:text-gray-200">{mergePreviewData.sourceGroup}</strong> ➔ <strong className="text-gray-800 dark:text-gray-200">{mergePreviewData.targetGroup}</strong>
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={isMerging}
                    onClick={() => setIsMergeModalOpen(false)}
                    className="p-1.5 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 rounded-xl transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {/* Modal Body */}
                <div className="p-5 sm:p-6 overflow-y-auto space-y-4 text-xs">
                  
                  {/* Overview Stats */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="p-3 bg-gray-50 dark:bg-gray-800/70 rounded-2xl border border-gray-200/80 dark:border-gray-700/60">
                      <span className="text-[10px] uppercase font-bold text-gray-400 block mb-0.5">Source Stock</span>
                      <p className="text-sm font-black text-blue-600 dark:text-blue-400">{mergePreviewData.sourceTotalPcs} pcs</p>
                      <span className="text-[11px] text-gray-500 dark:text-gray-400">across {mergePreviewData.sourceTotalRows} item(s)</span>
                    </div>
                    <div className="p-3 bg-gray-50 dark:bg-gray-800/70 rounded-2xl border border-gray-200/80 dark:border-gray-700/60">
                      <span className="text-[10px] uppercase font-bold text-gray-400 block mb-0.5">Target Current Stock</span>
                      <p className="text-sm font-black text-gray-800 dark:text-gray-200">{mergePreviewData.targetTotalPcs} pcs</p>
                      <span className="text-[11px] text-gray-500 dark:text-gray-400">across {mergePreviewData.targetTotalRows} item(s)</span>
                    </div>
                    <div className="p-3 bg-emerald-50 dark:bg-emerald-950/40 rounded-2xl border border-emerald-200/80 dark:border-emerald-800/60">
                      <span className="text-[10px] uppercase font-bold text-emerald-600 dark:text-emerald-400 block mb-0.5">Final Total After Merge</span>
                      <p className="text-sm font-black text-emerald-600 dark:text-emerald-300">{mergePreviewData.finalTargetTotalPcs} pcs</p>
                      <span className="text-[11px] text-emerald-700/80 dark:text-emerald-400 font-medium">+ combined stocks</span>
                    </div>
                  </div>

                  {/* Conflict / Duplicate Shade Code Section */}
                  {mergePreviewData.conflicts.length > 0 && (
                    <div className="bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/60 rounded-2xl p-4 space-y-3">
                      <div className="flex items-start gap-2.5">
                        <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                        <div>
                          <p className="font-black text-xs text-amber-950 dark:text-amber-200">
                            Duplicate Shades Detected ({mergePreviewData.conflicts.length})
                          </p>
                          <p className="text-[11px] text-amber-800/90 dark:text-amber-300 mt-0.5 leading-relaxed">
                            Yeh code target group me pehle se maujood hai. Continue karne par <b>source group ke pieces target group ke stock me add (sum)</b> ho jaenge aur new total ban jaega. Iske baad purani duplicate entry clear ho jaegi:
                          </p>
                        </div>
                      </div>

                      <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                        {mergePreviewData.conflicts.map((c, idx) => (
                          <div key={idx} className="p-2.5 bg-white dark:bg-gray-800/90 rounded-xl border border-amber-200/80 dark:border-gray-700/80 flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <div className="flex items-center gap-1.5">
                                <span className="font-mono font-black text-xs text-gray-900 dark:text-white px-2 py-0.5 bg-gray-100 dark:bg-gray-700 rounded">
                                  {c.shade_code}
                                </span>
                                <span className="text-[11px] font-bold text-gray-500 dark:text-gray-400">
                                  {c.item_category}{c.accessory_name ? ` • ${c.accessory_name}` : ''}
                                </span>
                              </div>
                            </div>

                            <div className="flex items-center gap-2 font-mono text-xs">
                              <span className="text-gray-500 line-through">Target: {c.target_qty}</span>
                              <span className="text-blue-600 dark:text-blue-400 font-bold">+{c.source_qty}</span>
                              <span className="text-gray-400">➔</span>
                              <span className="font-black px-2 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800">
                                New Total: {c.combined_qty} pcs
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Non-conflicting Items Summary */}
                  {mergePreviewData.nonConflicts.length > 0 && (
                    <div className="p-3.5 bg-blue-50/60 dark:bg-blue-950/20 border border-blue-100 dark:border-blue-900/40 rounded-2xl text-[11px] text-blue-900 dark:text-blue-300 flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-blue-500 shrink-0" />
                      <span>
                        <b>{mergePreviewData.nonConflicts.length} unique item(s)</b> ({mergePreviewData.nonConflicts.reduce((a, b) => a + b.source_qty, 0)} pcs) will be directly migrated to <b>&quot;{mergePreviewData.targetGroup}&quot;</b>.
                      </span>
                    </div>
                  )}

                  {/* Final Warning Note */}
                  <div className="p-3 bg-red-50/70 dark:bg-red-950/20 border border-red-200/70 dark:border-red-900/40 rounded-2xl text-[11px] text-red-900 dark:text-red-300">
                    <p>
                      <b>⚠️ Note:</b> Merge complete hone ke baad source group <b>&quot;{mergePreviewData.sourceGroup}&quot;</b> poori tarah se khali ho jaega aur khatam ho jaega. Purani saari challan/invoice ledger history safely <b>&quot;{mergePreviewData.targetGroup}&quot;</b> me point karne lagegi.
                    </p>
                  </div>
                </div>

                {/* Modal Footer Actions */}
                <div className="p-4 sm:p-5 border-t border-gray-100 dark:border-gray-800 bg-gray-50/70 dark:bg-gray-800/40 flex items-center justify-end gap-2.5">
                  <button
                    type="button"
                    disabled={isMerging}
                    onClick={() => setIsMergeModalOpen(false)}
                    className="px-4 py-2.5 text-xs font-bold text-gray-600 dark:text-gray-400 hover:bg-gray-200 dark:hover:bg-gray-700 rounded-xl transition-colors cursor-pointer disabled:opacity-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={isMerging}
                    onClick={executeConfirmMerge}
                    className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 active:scale-95 text-white text-xs font-black rounded-xl shadow-lg shadow-blue-600/30 transition-all flex items-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    {isMerging ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Merging & Combining Stocks...</span>
                      </>
                    ) : (
                      <>
                        <span>Yes, Continue & Merge Stocks</span>
                        <ArrowRight className="w-4 h-4" />
                      </>
                    )}
                  </button>
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>,
        document.body
      )}
    </div>
  );
}
