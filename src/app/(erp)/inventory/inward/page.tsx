'use client';

import React, { useState, useEffect, useRef, useTransition, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Package, Plus, AlertCircle, Loader2, Sparkles, LayoutGrid, CheckCircle2, Trash2, Search, ArrowRight, ShieldCheck, X,
  Layers, ChevronRight, ChevronDown, Hash, Wrench, Info, Link2
} from 'lucide-react';
import {
  searchInwardItems,
  getUniqueGroups,
  getUniqueAccessories,
  getExistingGroupsWithCategories,
  getUniqueGroupCategories,
  submitInwardStock,
  type SubmitInwardPayload,
  type GroupWithCategory
} from '@/app/actions/inward';

interface QueuedInwardItem extends SubmitInwardPayload {
  id: string; // client-side temp id for keying
}

interface AccessoryEntry {
  name: string;
  qty: number | '';
}

function InwardStockContent() {
  const searchParams = useSearchParams();

  // Mode Selection: 'CODE' (Add Code / Panels & Profiles) vs 'ACCESSORY' (Add Accessories linked to code)
  const [inwardMode, setInwardMode] = useState<'CODE' | 'ACCESSORY'>('CODE');

  // Master Form State (Add Code Mode)
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<{ group_name: string; shade_code: string }[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [showDropdown, setShowDropdown] = useState(false);
  
  // Active Selected Item State
  const [groupName, setGroupName] = useState('');
  const [shadeCode, setShadeCode] = useState('');
  const [hsnCode, setHsnCode] = useState('');
  const [isCreatingNew, setIsCreatingNew] = useState(false);

  // Smart Matrix Quantities State (Add Code Mode)
  const [panelQty, setPanelQty] = useState<number | ''>('');
  const [lProfileQty, setLProfileQty] = useState<number | ''>('');
  const [uProfileQty, setUProfileQty] = useState<number | ''>('');

  // Dedicated Add Accessories Mode State
  const [accName, setAccName] = useState('');
  const [accQty, setAccQty] = useState<number | ''>('');
  const [accHsn, setAccHsn] = useState('');
  const [accLinkCode, setAccLinkCode] = useState('');
  const [accLinkGroup, setAccLinkGroup] = useState('');
  const [accSearchCodeQuery, setAccSearchCodeQuery] = useState('');
  const [accCodeResults, setAccCodeResults] = useState<{ group_name: string; shade_code: string }[]>([]);
  const [isSearchingAccCode, setIsSearchingAccCode] = useState(false);
  const [showAccCodeDropdown, setShowAccCodeDropdown] = useState(false);
  const [isCreatingNewAccGroup, setIsCreatingNewAccGroup] = useState(false);
  const [isAccGroupDropdownOpen, setIsAccGroupDropdownOpen] = useState(false);
  const accGroupDropdownRef = useRef<HTMLDivElement>(null);
  
  // Accessories for Group (Legacy/Direct)
  const [groupAccessories, setGroupAccessories] = useState<AccessoryEntry[]>([]);
  const [showNewAccessoryInput, setShowNewAccessoryInput] = useState(false);
  const [customAccessoryName, setCustomAccessoryName] = useState('');
  const [customAccessoryQty, setCustomAccessoryQty] = useState<number | ''>('');

  // Combobox Options & Parent Group Categories
  const [uniqueGroups, setUniqueGroups] = useState<string[]>([]);
  const [uniqueAccessories, setUniqueAccessories] = useState<string[]>([]);
  const [knownGroups, setKnownGroups] = useState<GroupWithCategory[]>([]);
  const [uniqueCategories, setUniqueCategories] = useState<string[]>([]);
  const [showInfoTooltip, setShowInfoTooltip] = useState(false);
  const [isCreatingNewGroup, setIsCreatingNewGroup] = useState(false);
  const [isGroupDropdownOpen, setIsGroupDropdownOpen] = useState(false);
  const groupDropdownRef = useRef<HTMLDivElement>(null);

  // Close custom group dropdown on outside click
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (groupDropdownRef.current && !groupDropdownRef.current.contains(event.target as Node)) {
        setIsGroupDropdownOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Batch Queue
  const [queue, setQueue] = useState<QueuedInwardItem[]>([]);
  const [isPosting, startPostingTransition] = useTransition();

  // Feedback Messages
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<{ title: string; text: string } | null>(null);

  const searchRef = useRef<HTMLInputElement>(null);

  // Pre-fill shade if coming from Navbar Global Search
  useEffect(() => {
    const shadeParam = searchParams?.get('shade');
    if (shadeParam && shadeParam.trim()) {
      const cleanParam = shadeParam.trim();
      setSearchQuery(cleanParam);
      setShadeCode(cleanParam.toUpperCase());
      setIsCreatingNew(true);
    }
  }, [searchParams]);

  // Load Auto-Complete Lists & Category Hierarchy
  useEffect(() => {
    getUniqueGroups().then(setUniqueGroups).catch(console.error);
    getUniqueAccessories().then(setUniqueAccessories).catch(console.error);
    getExistingGroupsWithCategories().then(setKnownGroups).catch(console.error);
    getUniqueGroupCategories().then(setUniqueCategories).catch(console.error);
  }, []);

  // Live Item Search
  useEffect(() => {
    if (searchQuery.trim().length < 2) {
      setSearchResults([]);
      return;
    }

    const timer = setTimeout(async () => {
      setIsSearching(true);
      try {
        const results = await searchInwardItems(searchQuery);
        setSearchResults(results);
      } catch (err) {
        console.error(err);
      } finally {
        setIsSearching(false);
      }
    }, 200);

    return () => clearTimeout(timer);
  }, [searchQuery]);

  // Live Item Search for Accessory Mode Linking
  useEffect(() => {
    if (accSearchCodeQuery.trim().length < 2) {
      setAccCodeResults([]);
      return;
    }

    const timer = setTimeout(async () => {
      setIsSearchingAccCode(true);
      try {
        const results = await searchInwardItems(accSearchCodeQuery);
        setAccCodeResults(results);
      } catch (err) {
        console.error(err);
      } finally {
        setIsSearchingAccCode(false);
      }
    }, 200);

    return () => clearTimeout(timer);
  }, [accSearchCodeQuery]);

  // Close accessory custom group dropdown on outside click
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (accGroupDropdownRef.current && !accGroupDropdownRef.current.contains(event.target as Node)) {
        setIsAccGroupDropdownOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Fetch accessories when groupName changes
  useEffect(() => {
    if (!groupName.trim()) {
      setGroupAccessories([]);
      return;
    }

    getUniqueAccessories(groupName.trim()).then(accList => {
      if (accList && accList.length > 0) {
        setGroupAccessories(accList.map(name => ({ name, qty: '' })));
      } else {
        setGroupAccessories([]);
      }
    }).catch(() => {
      setGroupAccessories([]);
    });
  }, [groupName]);

  const selectExistingItem = (grp: string, shade: string) => {
    setGroupName(grp);
    setShadeCode(shade);
    setSearchQuery(`${shade} (${grp})`);
    setShowDropdown(false);
    setIsCreatingNew(false);
    setIsCreatingNewGroup(false);
    // Reset Matrix Quantities
    setPanelQty('');
    setLProfileQty('');
    setUProfileQty('');
    setShowNewAccessoryInput(false);
    setCustomAccessoryName('');
    setCustomAccessoryQty('');
    setErrorMsg(null);
  };

  const handleCreateNewClick = () => {
    const rawVal = searchQuery.trim();
    if (!rawVal) return;

    // Never split by space/hyphens! The search input is ALWAYS the panel/code:
    setShadeCode(rawVal.toUpperCase());
    setGroupName(''); // Keep empty so user selects existing group from dropdown or creates new group explicitly
    setIsCreatingNewGroup(false);

    setShowDropdown(false);
    setIsCreatingNew(true);
    // Reset Matrix Quantities
    setPanelQty('');
    setLProfileQty('');
    setUProfileQty('');
    setShowNewAccessoryInput(false);
    setCustomAccessoryName('');
    setCustomAccessoryQty('');
    setErrorMsg(null);
  };

  const selectAccLinkedItem = (grp: string, shade: string) => {
    setAccLinkCode(shade);
    setAccLinkGroup(grp);
    setAccSearchCodeQuery(`${shade} (${grp})`);
    setShowAccCodeDropdown(false);
    setIsCreatingNewAccGroup(false);
    setErrorMsg(null);
  };

  const handleCreateNewAccCodeClick = () => {
    const rawVal = accSearchCodeQuery.trim();
    if (!rawVal) return;
    setAccLinkCode(rawVal.toUpperCase());
    setAccLinkGroup('');
    setIsCreatingNewAccGroup(false);
    setShowAccCodeDropdown(false);
    setErrorMsg(null);
  };

  const handleAccessoryQtyChange = (index: number, val: string) => {
    const updated = [...groupAccessories];
    updated[index].qty = val === '' ? '' : Math.max(0, parseInt(val));
    setGroupAccessories(updated);
  };

  const handleAddNewAccessoryToMatrix = () => {
    if (!customAccessoryName.trim()) return;
    const name = customAccessoryName.trim();
    const existingIndex = groupAccessories.findIndex(a => a.name.toLowerCase() === name.toLowerCase());
    
    if (existingIndex >= 0) {
      const updated = [...groupAccessories];
      updated[existingIndex].qty = customAccessoryQty;
      setGroupAccessories(updated);
    } else {
      setGroupAccessories([...groupAccessories, { name, qty: customAccessoryQty }]);
    }

    setCustomAccessoryName('');
    setCustomAccessoryQty('');
    setShowNewAccessoryInput(false);
  };

  // Helper to push items to queue with assigned category
  const executeQueueAddition = (assignedCategory: string) => {
    const itemsToQueue: QueuedInwardItem[] = [];
    const cleanGroup = groupName.trim();
    const cleanShade = shadeCode.trim().toUpperCase();
    const cleanHsn = hsnCode.trim() || undefined;

    // 1. Check Panel
    if (typeof panelQty === 'number' && panelQty > 0) {
      itemsToQueue.push({
        id: Math.random().toString(36).substr(2, 9),
        group_name: cleanGroup,
        group_category: assignedCategory,
        shade_code: cleanShade,
        item_category: 'Panel',
        accessory_name: null,
        quantity: panelQty,
        hsn_sac: cleanHsn,
      });
    }

    // 2. Check L-Profile
    if (typeof lProfileQty === 'number' && lProfileQty > 0) {
      itemsToQueue.push({
        id: Math.random().toString(36).substr(2, 9),
        group_name: cleanGroup,
        group_category: assignedCategory,
        shade_code: cleanShade,
        item_category: 'L-Profile',
        accessory_name: null,
        quantity: lProfileQty,
        hsn_sac: cleanHsn,
      });
    }

    // 3. Check U-Profile
    if (typeof uProfileQty === 'number' && uProfileQty > 0) {
      itemsToQueue.push({
        id: Math.random().toString(36).substr(2, 9),
        group_name: cleanGroup,
        group_category: assignedCategory,
        shade_code: cleanShade,
        item_category: 'U-Profile',
        accessory_name: null,
        quantity: uProfileQty,
        hsn_sac: cleanHsn,
      });
    }

    // 4. Check Group Accessories
    groupAccessories.forEach(acc => {
      if (acc.name.trim() && typeof acc.qty === 'number' && acc.qty > 0) {
        itemsToQueue.push({
          id: Math.random().toString(36).substr(2, 9),
          group_name: cleanGroup,
          group_category: assignedCategory,
          shade_code: cleanShade,
          item_category: 'Accessory',
          accessory_name: acc.name.trim(),
          quantity: acc.qty,
          hsn_sac: cleanHsn,
        });
      }
    });

    // 5. Check inline custom accessory if user entered it directly without clicking add
    if (customAccessoryName.trim() && typeof customAccessoryQty === 'number' && customAccessoryQty > 0) {
      itemsToQueue.push({
        id: Math.random().toString(36).substr(2, 9),
        group_name: cleanGroup,
        group_category: assignedCategory,
        shade_code: cleanShade,
        item_category: 'Accessory',
        accessory_name: customAccessoryName.trim(),
        quantity: customAccessoryQty,
        hsn_sac: cleanHsn,
      });
    }

    if (itemsToQueue.length === 0) {
      setErrorMsg('Please enter a quantity greater than 0 for at least one item (Panel, Profile, or Accessory).');
      return;
    }

    setQueue(prev => [...prev, ...itemsToQueue]);
    
    // Reset Matrix Quantities
    setPanelQty('');
    setLProfileQty('');
    setUProfileQty('');
    setGroupAccessories(groupAccessories.map(a => ({ ...a, qty: '' })));
    setCustomAccessoryName('');
    setCustomAccessoryQty('');
    setShowNewAccessoryInput(false);
    setErrorMsg(null);
    
    // Focus back on search for fast repeated entry
    setTimeout(() => searchRef.current?.focus(), 100);
  };

  const handleAddToQueue = (e: React.FormEvent) => {
    e.preventDefault();
    if (!groupName.trim() || !shadeCode.trim()) {
      setErrorMsg('Please select or specify Group Name and Panel Code first.');
      return;
    }

    // Verify at least one quantity is entered for Panel, L-Profile, or U-Profile
    const hasAnyQty =
      (typeof panelQty === 'number' && panelQty > 0) ||
      (typeof lProfileQty === 'number' && lProfileQty > 0) ||
      (typeof uProfileQty === 'number' && uProfileQty > 0);

    if (!hasAnyQty) {
      setErrorMsg('Please enter a quantity greater than 0 for Panel, L-Profile, or U-Profile.');
      return;
    }

    // Check if group is already known with a category
    const cleanGroupLower = groupName.trim().toLowerCase();
    const existingGroup = knownGroups.find(g => g.group_name.trim().toLowerCase() === cleanGroupLower);

    // Default to 'Wall Panels' if new or uncategorized - NO POPUP!
    const assignedCategory = (existingGroup && existingGroup.group_category && existingGroup.group_category !== 'Uncategorized')
      ? existingGroup.group_category
      : 'Wall Panels';

    executeQueueAddition(assignedCategory);
  };

  const handleAddAccessoryToQueue = (e: React.FormEvent) => {
    e.preventDefault();
    if (!accLinkCode.trim()) {
      setErrorMsg('Please select or specify the Master Item Code (e.g. PP201) to link this accessory with.');
      return;
    }
    if (!accLinkGroup.trim()) {
      setErrorMsg('Please specify or select a Group Name for the linked product code.');
      return;
    }
    if (!accName.trim()) {
      setErrorMsg('Please enter an Accessory Name (e.g. End Cap, Corner Clip).');
      return;
    }
    if (typeof accQty !== 'number' || accQty <= 0) {
      setErrorMsg('Please enter a valid quantity greater than 0.');
      return;
    }

    const cleanGroupLower = accLinkGroup.trim().toLowerCase();
    const existingGroup = knownGroups.find(g => g.group_name.trim().toLowerCase() === cleanGroupLower);
    const assignedCategory = (existingGroup && existingGroup.group_category && existingGroup.group_category !== 'Uncategorized')
      ? existingGroup.group_category
      : 'Wall Panels';

    const cleanShade = accLinkCode.trim().toUpperCase();
    const cleanGroup = accLinkGroup.trim();

    setQueue(prev => [
      ...prev,
      {
        id: Math.random().toString(36).substr(2, 9),
        group_name: cleanGroup,
        group_category: assignedCategory,
        shade_code: cleanShade,
        item_category: 'Accessory',
        accessory_name: accName.trim(),
        quantity: Math.floor(accQty),
        hsn_sac: accHsn.trim() || undefined,
      }
    ]);

    // Keep accLinkCode and accLinkGroup so user can rapidly add another accessory for this code if needed!
    setAccName('');
    setAccQty('');
    setAccHsn('');
    setErrorMsg(null);
  };

  const removeFromQueue = (id: string) => {
    setQueue(queue.filter(q => q.id !== id));
  };

  const handleCommitInward = () => {
    if (queue.length === 0) return;
    setErrorMsg(null);

    startPostingTransition(async () => {
      try {
        let errorEncountered = false;
        let lastError = '';
        for (const item of queue) {
          const res = await submitInwardStock(item);
          if (!res.success) {
            errorEncountered = true;
            lastError = res.error || 'Unknown error';
            break;
          }
        }
        
        if (errorEncountered) {
          setErrorMsg(`Batch processing failed: ${lastError}`);
        } else {
          setSuccessMsg({
            title: 'Inward Successful!',
            text: `Successfully processed ${queue.length} items into the master inventory.`
          });
          setQueue([]);
          // Reset form completely
          setSearchQuery('');
          setGroupName('');
          setShadeCode('');
          setHsnCode('');
          setIsCreatingNew(false);
          setIsCreatingNewGroup(false);

          // Refresh group categories and autocompletes from DB
          getExistingGroupsWithCategories().then(setKnownGroups).catch(console.error);
          getUniqueGroupCategories().then(setUniqueCategories).catch(console.error);
          getUniqueGroups().then(setUniqueGroups).catch(console.error);
        }
      } catch (err: any) {
        setErrorMsg(err.message || 'Fatal error submitting inward');
      }
    });
  };

  const totalPcsInQueue = queue.reduce((sum, item) => sum + item.quantity, 0);

  // Look up assigned parent category for currently selected group
  const assignedCategoryForCurrentGroup = groupName.trim()
    ? knownGroups.find(g => g.group_name.trim().toLowerCase() === groupName.trim().toLowerCase())?.group_category
    : null;

  return (
    <div className="w-full px-4 sm:px-6 lg:px-8 py-5 animate-in fade-in slide-in-from-bottom-2 duration-300 font-sans">
      
      {/* Notifications */}
      <AnimatePresence>
        {errorMsg && (
          <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="mb-4 p-4 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 flex items-center text-red-800 dark:text-red-300 shadow-sm">
            <AlertCircle className="w-5 h-5 mr-3 flex-shrink-0" />
            <p className="text-sm font-bold">{errorMsg}</p>
          </motion.div>
        )}
        {successMsg && (
          <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="mb-4 p-4 rounded-xl bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800 flex items-center text-blue-900 dark:text-blue-300 shadow-sm">
            <CheckCircle2 className="w-5 h-5 mr-3 flex-shrink-0 text-blue-600 dark:text-blue-400" />
            <div>
              <p className="text-sm font-bold text-blue-900 dark:text-blue-200">{successMsg.title}</p>
              <p className="text-xs font-medium text-blue-700 dark:text-blue-400">{successMsg.text}</p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        
        {/* ── Left Column: Inward Stock Form ───────────────── */}
        <div className="lg:col-span-7 flex flex-col">
          <form onSubmit={inwardMode === 'CODE' ? handleAddToQueue : handleAddAccessoryToQueue} className="bg-white dark:bg-gray-900 rounded-2xl shadow-sm border border-gray-200 dark:border-gray-800 overflow-visible relative z-10 flex flex-col flex-1 h-full">
            <div className="p-5 space-y-5 flex-1">
              
              {/* Header & Mode Switcher */}
              <div className="pb-3 border-b border-gray-100 dark:border-gray-800 space-y-3">
                <div className="flex items-center space-x-3">
                  <div className="w-9 h-9 rounded-xl flex items-center justify-center bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400">
                    {inwardMode === 'CODE' ? <Package className="w-5 h-5" /> : <Wrench className="w-5 h-5" />}
                  </div>
                  <div>
                    <h2 className="text-base sm:text-lg font-black text-gray-900 dark:text-white tracking-tight">
                      Inward Stock
                    </h2>
                  </div>
                </div>

                {/* Mode Selector Tabs */}
                <div className="grid grid-cols-2 p-1 bg-gray-100 dark:bg-gray-800/80 rounded-xl gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      setInwardMode('CODE');
                      setErrorMsg(null);
                    }}
                    className={`flex items-center justify-center gap-2 py-2 px-3 rounded-lg text-xs font-black transition-all cursor-pointer ${
                      inwardMode === 'CODE'
                        ? 'bg-white dark:bg-gray-900 text-blue-600 dark:text-blue-400 shadow-xs'
                        : 'text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white'
                    }`}
                  >
                    <Layers className="w-3.5 h-3.5" />
                    <span>Add Code</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setInwardMode('ACCESSORY');
                      setErrorMsg(null);
                    }}
                    className={`flex items-center justify-center gap-2 py-2 px-3 rounded-lg text-xs font-black transition-all cursor-pointer ${
                      inwardMode === 'ACCESSORY'
                        ? 'bg-white dark:bg-gray-900 text-blue-600 dark:text-blue-400 shadow-xs'
                        : 'text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white'
                    }`}
                  >
                    <Wrench className="w-3.5 h-3.5" />
                    <span>Add Accessories</span>
                  </button>
                </div>
              </div>

              {/* ────────────────────────────────────────────────────────── */}
              {/* MODE 1: ADD CODE (Panel & Profiles)                       */}
              {/* ────────────────────────────────────────────────────────── */}
              {inwardMode === 'CODE' && (
                <div className="space-y-4">
                  {/* Search Bar */}
                  <div className="relative">
                    <div className="flex items-center justify-between mb-1.5">
                      <div className="flex items-center space-x-1.5 relative">
                        <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 uppercase tracking-wider">
                          Search Code <span className="text-red-500">*</span>
                        </label>
                        <button
                          type="button"
                          onMouseEnter={() => setShowInfoTooltip(true)}
                          onMouseLeave={() => setShowInfoTooltip(false)}
                          onClick={() => setShowInfoTooltip(!showInfoTooltip)}
                          className="text-gray-400 hover:text-blue-600 dark:hover:text-blue-400 transition-colors p-0.5 rounded-full focus:outline-none cursor-pointer"
                          aria-label="Code Information"
                        >
                          <Info className="w-3.5 h-3.5" />
                        </button>

                        <AnimatePresence>
                          {showInfoTooltip && (
                            <motion.div
                              initial={{ opacity: 0, y: 4, scale: 0.95 }}
                              animate={{ opacity: 1, y: 0, scale: 1 }}
                              exit={{ opacity: 0, y: 4, scale: 0.95 }}
                              transition={{ duration: 0.15 }}
                              className="absolute left-0 top-full mt-1.5 z-50 w-72 sm:w-80 p-3 bg-gray-900 text-white rounded-xl shadow-2xl border border-gray-700 text-xs leading-relaxed font-normal pointer-events-none sm:pointer-events-auto"
                            >
                              <p className="font-bold text-blue-400 mb-1 flex items-center gap-1.5">
                                <Info className="w-3.5 h-3.5 shrink-0" /> Product Code Information
                              </p>
                              Enter master product code (e.g., <strong className="text-white font-mono">PP201</strong>) to receive panels and profiles.
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </div>
                    </div>

                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-gray-400">
                        <Search className={`w-4 h-4 ${isSearching ? 'text-blue-500 animate-pulse' : ''}`} />
                      </div>
                      <input
                        ref={searchRef}
                        type="text"
                        value={searchQuery}
                        onChange={e => {
                          setSearchQuery(e.target.value);
                          setShowDropdown(true);
                          if (groupName || shadeCode) {
                            setGroupName('');
                            setShadeCode('');
                          }
                        }}
                        onFocus={() => setShowDropdown(true)}
                        placeholder="Type code (e.g. PP201)..."
                        className="w-full pl-10 pr-4 py-2.5 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl text-sm font-bold text-gray-900 dark:text-white focus:bg-white dark:focus:bg-gray-800 focus:ring-2 focus:ring-blue-500 outline-none transition-all placeholder:text-gray-400"
                      />
                      {searchQuery && (
                        <button 
                          type="button" 
                          onClick={() => { 
                            setSearchQuery(''); 
                            setGroupName(''); 
                            setShadeCode(''); 
                            setIsCreatingNew(false);
                            setIsCreatingNewGroup(false);
                          }} 
                          className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 cursor-pointer"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      )}
                    </div>

                    {/* Dropdown Results */}
                    {showDropdown && searchQuery.length >= 2 && (
                      <div className="absolute top-full left-0 right-0 mt-2 bg-gray-900 rounded-xl shadow-2xl border border-gray-700 max-h-60 overflow-y-auto z-50 divide-y divide-gray-800">
                        {searchResults.length > 0 ? (
                          searchResults.map((res, idx) => (
                            <div
                              key={idx}
                              onClick={() => selectExistingItem(res.group_name, res.shade_code)}
                              className="px-4 py-3 hover:bg-gray-800 cursor-pointer transition-colors flex justify-between items-center"
                            >
                              <span className="text-sm font-black text-white">{res.shade_code}</span>
                              <span className="text-xs font-bold text-gray-300 bg-gray-800 px-2 py-0.5 rounded-md border border-gray-700">{res.group_name}</span>
                            </div>
                          ))
                        ) : (
                          !isSearching && (
                            <div className="px-4 py-6 text-center">
                              <p className="text-sm font-bold text-white mb-1">Item not found in master stock</p>
                              <p className="text-xs text-gray-400 mb-3">You can create it on the fly below.</p>
                            </div>
                          )
                        )}
                        
                        {/* Inline Create Option */}
                        <div
                          onClick={handleCreateNewClick}
                          className="px-4 py-3 bg-gray-950/80 hover:bg-gray-800 cursor-pointer transition-colors border-t border-gray-800 flex items-center justify-center text-blue-400 font-bold"
                        >
                          <Plus className="w-4 h-4 mr-2" />
                          <span className="text-sm font-bold">Create &quot;{searchQuery}&quot; as New Code</span>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Inline Create Form Expansion */}
                  <AnimatePresence>
                    {isCreatingNew && (
                      <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}>
                        <div className="p-4 bg-blue-50/50 dark:bg-blue-950/30 border border-blue-100 dark:border-blue-900/60 rounded-xl space-y-3">
                          <div className="flex items-center space-x-2 text-blue-800 dark:text-blue-300">
                            <Sparkles className="w-4 h-4" />
                            <h4 className="text-xs font-bold uppercase tracking-wider">New Master Item Configuration</h4>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-start">
                            {/* Custom Group Name Dropdown */}
                            <div className="relative" ref={groupDropdownRef}>
                              <label className="block text-[10px] font-bold text-gray-500 dark:text-gray-400 mb-1 uppercase tracking-wider">
                                Group Name <span className="text-red-500">*</span>
                              </label>

                              <button
                                type="button"
                                onClick={() => setIsGroupDropdownOpen(!isGroupDropdownOpen)}
                                className={`w-full px-3 py-2 bg-white dark:bg-gray-800 border rounded-lg text-left text-sm font-bold flex items-center justify-between transition-all cursor-pointer ${
                                  isGroupDropdownOpen
                                    ? 'border-blue-500 ring-2 ring-blue-500/20 text-gray-900 dark:text-white'
                                    : groupName && !isCreatingNewGroup
                                    ? 'border-gray-200 dark:border-gray-700 text-gray-900 dark:text-white hover:border-gray-300 dark:hover:border-gray-600'
                                    : isCreatingNewGroup
                                    ? 'border-blue-500 text-blue-600 dark:text-blue-400'
                                    : 'border-gray-200 dark:border-gray-700 text-gray-400 hover:border-gray-300 dark:hover:border-gray-600'
                                }`}
                              >
                                <span className="truncate">
                                  {isCreatingNewGroup
                                    ? ' Create New Group'
                                    : groupName || 'Select Group Name'}
                                </span>
                                <ChevronDown className={`w-4 h-4 text-gray-400 transition-transform duration-200 shrink-0 ${isGroupDropdownOpen ? 'rotate-180 text-blue-500' : ''}`} />
                              </button>

                              <AnimatePresence>
                                {isGroupDropdownOpen && (
                                  <motion.div
                                    initial={{ opacity: 0, y: 4, scale: 0.98 }}
                                    animate={{ opacity: 1, y: 0, scale: 1 }}
                                    exit={{ opacity: 0, y: 4, scale: 0.98 }}
                                    transition={{ duration: 0.15 }}
                                    className="absolute left-0 right-0 top-full mt-1.5 z-50 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl shadow-2xl overflow-hidden divide-y divide-gray-100 dark:divide-gray-800 max-h-60 overflow-y-auto"
                                  >
                                    <div className="p-1.5 space-y-0.5">
                                      <div className="px-3 py-1.5 text-[10px] font-black uppercase tracking-wider text-gray-400">
                                        Existing Groups ({uniqueGroups.length})
                                      </div>
                                      {uniqueGroups.length > 0 ? (
                                        uniqueGroups.map((g) => {
                                          const isSelected = !isCreatingNewGroup && groupName.toLowerCase() === g.toLowerCase();
                                          return (
                                            <button
                                              key={g}
                                              type="button"
                                              onClick={() => {
                                                setGroupName(g);
                                                setIsCreatingNewGroup(false);
                                                setIsGroupDropdownOpen(false);
                                              }}
                                              className={`w-full px-3 py-2 rounded-lg text-left text-xs font-bold transition-all flex items-center justify-between cursor-pointer ${
                                                isSelected
                                                  ? 'bg-blue-50 dark:bg-blue-950/70 text-blue-600 dark:text-blue-400 font-extrabold'
                                                  : 'text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800'
                                              }`}
                                            >
                                              <span className="truncate">{g}</span>
                                              {isSelected && (
                                                <CheckCircle2 className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                                              )}
                                            </button>
                                          );
                                        })
                                      ) : (
                                        <div className="px-3 py-2 text-xs text-gray-400 text-center">
                                          No groups created yet
                                        </div>
                                      )}
                                    </div>

                                    <div className="p-1.5 bg-gray-50/80 dark:bg-gray-950/80">
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setIsCreatingNewGroup(true);
                                          setGroupName('');
                                          setIsGroupDropdownOpen(false);
                                        }}
                                        className="w-full px-3 py-2 rounded-lg text-left text-xs font-bold text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/60 transition-all flex items-center cursor-pointer"
                                      >
                                        <Plus className="w-3.5 h-3.5 mr-1.5 shrink-0" />
                                        <span> Create New Group Name</span>
                                      </button>
                                    </div>
                                  </motion.div>
                                )}
                              </AnimatePresence>

                              {isCreatingNewGroup && (
                                <div className="mt-2 space-y-1">
                                  <div className="relative">
                                    <input
                                      type="text"
                                      autoFocus
                                      required
                                      placeholder="Type new group name (e.g. Charcoal Louvers)..."
                                      value={groupName}
                                      onChange={(e) => setGroupName(e.target.value)}
                                      className="w-full px-3 py-2 bg-white dark:bg-gray-800 border-2 border-blue-500 dark:border-blue-500 rounded-lg text-sm font-bold text-gray-900 dark:text-white focus:outline-none pr-8"
                                    />
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setIsCreatingNewGroup(false);
                                        setGroupName('');
                                      }}
                                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 cursor-pointer"
                                      title="Cancel new group"
                                    >
                                      <X className="w-4 h-4" />
                                    </button>
                                  </div>
                                  <p className="text-[10px] text-blue-600 dark:text-blue-400 font-semibold pl-1">
                                    Enter the name of your new master product group.
                                  </p>
                                </div>
                              )}
                            </div>

                            <div>
                              <label className="block text-[10px] font-bold text-gray-500 dark:text-gray-400 mb-1 uppercase">Panel Code *</label>
                              <input
                                type="text"
                                required
                                value={shadeCode}
                                onChange={e => setShadeCode(e.target.value)}
                                placeholder="e.g. PP201"
                                className="w-full px-3 py-2 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg text-sm font-bold text-gray-900 dark:text-white uppercase focus:ring-2 focus:ring-blue-500 outline-none"
                              />
                            </div>

                            <div className="sm:col-span-2">
                              <label className="block text-[10px] font-bold text-gray-500 dark:text-gray-400 mb-1 uppercase">HSN Code (Optional)</label>
                              <input
                                type="text"
                                value={hsnCode}
                                onChange={e => setHsnCode(e.target.value)}
                                placeholder="e.g. 39259090"
                                className="w-full px-3 py-2 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg text-sm font-bold text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 outline-none"
                              />
                            </div>
                          </div>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>

                  {/* Active Selected Code Summary */}
                  {groupName && shadeCode && !isCreatingNew && (
                    <div className="p-3 bg-gray-50 dark:bg-gray-800/60 rounded-xl border border-gray-200 dark:border-gray-700/80 flex items-center justify-between">
                      <div className="flex items-center space-x-2">
                        <span className="text-[10px] font-black text-gray-400 uppercase tracking-wider">Code:</span>
                        <span className="font-mono font-extrabold text-sm text-gray-900 dark:text-white px-2 py-0.5 rounded bg-gray-200 dark:bg-gray-700">
                          {shadeCode}
                        </span>
                        <span className="text-gray-300 dark:text-gray-600 text-xs">•</span>
                        <span className="text-[10px] font-black text-gray-400 uppercase tracking-wider">Group:</span>
                        <span className="text-xs font-bold text-gray-700 dark:text-gray-200">
                          {groupName}
                        </span>
                      </div>
                      <div className="flex items-center space-x-2">
                        <input
                          type="text"
                          value={hsnCode}
                          onChange={e => setHsnCode(e.target.value)}
                          placeholder="HSN (Optional)"
                          className="px-2.5 py-1 text-xs font-mono bg-white dark:bg-gray-900 border border-gray-300 dark:border-gray-600 rounded-lg text-gray-900 dark:text-white w-28 focus:ring-1 focus:ring-blue-500 outline-none"
                        />
                      </div>
                    </div>
                  )}

                  {/* Quantities for Panel & Profiles */}
                  {groupName && shadeCode ? (
                    <div className="space-y-3 pt-1">
                      <div className="flex items-center justify-between">
                        <label className="block text-xs font-extrabold text-gray-700 dark:text-gray-200 uppercase tracking-wider flex items-center gap-1.5">
                          <Layers className="w-4 h-4 text-blue-500" />
                          Enter Profile Inward Quantities (Pieces)
                        </label>
                        <span className="text-[11px] font-bold text-gray-400">
                          Leave blank for 0 pcs
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        {/* Panel Input */}
                        <div className="p-3.5 rounded-xl bg-blue-50/40 dark:bg-blue-950/20 border border-blue-200/80 dark:border-blue-900/50 space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-extrabold text-blue-900 dark:text-blue-300 uppercase tracking-wide">
                              Panel
                            </span>
                            <span className="text-[10px] font-bold text-blue-600 dark:text-blue-400 bg-blue-100 dark:bg-blue-900/60 px-1.5 py-0.5 rounded">
                              Main Board
                            </span>
                          </div>
                          <input
                            type="number"
                            min={0}
                            placeholder="0 pcs"
                            value={panelQty}
                            onChange={e => setPanelQty(e.target.value === '' ? '' : Math.max(0, parseInt(e.target.value)))}
                            className="w-full px-3 py-2 bg-white dark:bg-gray-800 border border-blue-300 dark:border-blue-800/80 rounded-lg text-base font-black font-mono text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 outline-none"
                          />
                        </div>

                        {/* L-Profile Input */}
                        <div className="p-3.5 rounded-xl bg-purple-50/40 dark:bg-purple-950/20 border border-purple-200/80 dark:border-purple-900/50 space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-extrabold text-purple-900 dark:text-purple-300 uppercase tracking-wide">
                              L-Profile
                            </span>
                            <span className="text-[10px] font-bold text-purple-600 dark:text-purple-400 bg-purple-100 dark:bg-purple-900/60 px-1.5 py-0.5 rounded">
                              Corner Trim
                            </span>
                          </div>
                          <input
                            type="number"
                            min={0}
                            placeholder="0 pcs"
                            value={lProfileQty}
                            onChange={e => setLProfileQty(e.target.value === '' ? '' : Math.max(0, parseInt(e.target.value)))}
                            className="w-full px-3 py-2 bg-white dark:bg-gray-800 border border-purple-300 dark:border-purple-800/80 rounded-lg text-base font-black font-mono text-gray-900 dark:text-white focus:ring-2 focus:ring-purple-500 outline-none"
                          />
                        </div>

                        {/* U-Profile Input */}
                        <div className="p-3.5 rounded-xl bg-sky-50/40 dark:bg-sky-950/20 border border-sky-200/80 dark:border-sky-900/50 space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-extrabold text-sky-900 dark:text-sky-300 uppercase tracking-wide">
                              U-Profile
                            </span>
                            <span className="text-[10px] font-bold text-sky-600 dark:text-sky-400 bg-sky-100 dark:bg-sky-900/60 px-1.5 py-0.5 rounded">
                              End Edge
                            </span>
                          </div>
                          <input
                            type="number"
                            min={0}
                            placeholder="0 pcs"
                            value={uProfileQty}
                            onChange={e => setUProfileQty(e.target.value === '' ? '' : Math.max(0, parseInt(e.target.value)))}
                            className="w-full px-3 py-2 bg-white dark:bg-gray-800 border border-sky-300 dark:border-sky-800/80 rounded-lg text-base font-black font-mono text-gray-900 dark:text-white focus:ring-2 focus:ring-sky-500 outline-none"
                          />
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="p-8 border border-dashed border-gray-200 dark:border-gray-700/80 rounded-xl text-center space-y-2">
                      <Package className="w-8 h-8 mx-auto text-gray-300 dark:text-gray-600" />
                      <p className="text-xs font-bold text-gray-500 dark:text-gray-400">
                        Search or enter a code above to enter Panel & Profile quantities.
                      </p>
                    </div>
                  )}
                </div>
              )}

              {/* ────────────────────────────────────────────────────────── */}
              {/* MODE 2: ADD ACCESSORIES (Linked with Master Code)          */}
              {/* ────────────────────────────────────────────────────────── */}
              {inwardMode === 'ACCESSORY' && (
                <div className="space-y-4">
                  {/* Master Code Link Banner or Search Box */}
                  {accLinkCode && accLinkGroup ? (
                    <div className="p-3.5 bg-blue-50/70 dark:bg-blue-950/30 rounded-xl border border-blue-200 dark:border-blue-900/60 flex items-center justify-between">
                      <div className="flex items-center space-x-3">
                        <div className="w-8 h-8 rounded-lg bg-blue-100 dark:bg-blue-900/60 text-blue-700 dark:text-blue-300 flex items-center justify-center shrink-0">
                          <Link2 className="w-4 h-4" />
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-[10px] font-black text-blue-800 dark:text-blue-400 uppercase tracking-wider">
                              Linked Code:
                            </span>
                            <span className="font-mono font-black text-sm text-gray-950 dark:text-white px-2 py-0.5 rounded bg-blue-100/80 dark:bg-blue-900/50">
                              {accLinkCode}
                            </span>
                          </div>
                          <p className="text-[11px] font-bold text-gray-600 dark:text-gray-400 mt-0.5">
                            Group: <span className="text-gray-900 dark:text-white">{accLinkGroup}</span>
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setAccLinkCode('');
                          setAccLinkGroup('');
                          setAccSearchCodeQuery('');
                          setShowAccCodeDropdown(true);
                        }}
                        className="px-2.5 py-1 text-xs font-bold text-blue-700 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900/60 rounded-lg transition-colors cursor-pointer"
                      >
                        Change Code
                      </button>
                    </div>
                  ) : (
                    /* Search Code to Link With */
                    <div className="relative">
                      <div className="flex items-center justify-between mb-1.5">
                        <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 uppercase tracking-wider flex items-center gap-1.5">
                          <Link2 className="w-3.5 h-3.5 text-blue-500" />
                          Link to Code <span className="text-red-500">*</span>
                        </label>
                      </div>

                      <div className="relative">
                        <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-gray-400">
                          <Search className={`w-4 h-4 ${isSearchingAccCode ? 'text-blue-500 animate-pulse' : ''}`} />
                        </div>
                        <input
                          type="text"
                          value={accSearchCodeQuery}
                          onChange={e => {
                            setAccSearchCodeQuery(e.target.value);
                            setShowAccCodeDropdown(true);
                          }}
                          onFocus={() => setShowAccCodeDropdown(true)}
                          placeholder="Search code (e.g. PP201)..."
                          className="w-full pl-10 pr-4 py-2.5 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl text-sm font-bold text-gray-900 dark:text-white focus:bg-white dark:focus:bg-gray-800 focus:ring-2 focus:ring-blue-500 outline-none transition-all placeholder:text-gray-400"
                        />
                        {accSearchCodeQuery && (
                          <button 
                            type="button" 
                            onClick={() => { 
                              setAccSearchCodeQuery(''); 
                              setAccLinkCode(''); 
                              setAccLinkGroup(''); 
                            }} 
                            className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 cursor-pointer"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        )}
                      </div>

                      {/* Code Autocomplete Dropdown */}
                      {showAccCodeDropdown && accSearchCodeQuery.length >= 2 && (
                        <div className="absolute top-full left-0 right-0 mt-2 bg-gray-900 rounded-xl shadow-2xl border border-gray-700 max-h-60 overflow-y-auto z-50 divide-y divide-gray-800">
                          {accCodeResults.length > 0 ? (
                            accCodeResults.map((res, idx) => (
                              <div
                                key={idx}
                                onClick={() => selectAccLinkedItem(res.group_name, res.shade_code)}
                                className="px-4 py-3 hover:bg-gray-800 cursor-pointer transition-colors flex justify-between items-center"
                              >
                                <div className="flex items-center gap-2">
                                  <Link2 className="w-3.5 h-3.5 text-blue-400" />
                                  <span className="text-sm font-black text-white">{res.shade_code}</span>
                                </div>
                                <span className="text-xs font-bold text-gray-300 bg-gray-800 px-2 py-0.5 rounded-md border border-gray-700">
                                  {res.group_name}
                                </span>
                              </div>
                            ))
                          ) : (
                            !isSearchingAccCode && (
                              <div className="px-4 py-4 text-center">
                                <p className="text-sm font-bold text-white mb-1">Code not found in stock</p>
                                <p className="text-xs text-gray-400">You can create & link to this new code below.</p>
                              </div>
                            )
                          )}

                          <div
                            onClick={handleCreateNewAccCodeClick}
                            className="px-4 py-3 bg-gray-950/80 hover:bg-gray-800 cursor-pointer transition-colors border-t border-gray-800 flex items-center justify-center text-blue-400 font-bold"
                          >
                            <Plus className="w-4 h-4 mr-2" />
                            <span className="text-sm font-bold">Link with New Code &quot;{accSearchCodeQuery}&quot;</span>
                          </div>
                        </div>
                      )}

                      {/* If user picked a new code without group */}
                      {accLinkCode && !accLinkGroup && (
                        <div className="mt-3 p-3 bg-blue-50/50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900/60 rounded-xl space-y-2">
                          <label className="block text-[10px] font-bold text-blue-800 dark:text-blue-300 uppercase tracking-wider">
                            Select Product Group for Code {accLinkCode} <span className="text-red-500">*</span>
                          </label>
                          <div className="relative" ref={accGroupDropdownRef}>
                            <button
                              type="button"
                              onClick={() => setIsAccGroupDropdownOpen(!isAccGroupDropdownOpen)}
                              className="w-full px-3 py-2 bg-white dark:bg-gray-800 border rounded-lg text-left text-sm font-bold flex items-center justify-between cursor-pointer"
                            >
                              <span>{isCreatingNewAccGroup ? 'Create New Group' : accLinkGroup || 'Select Group Name'}</span>
                              <ChevronDown className="w-4 h-4 text-gray-400" />
                            </button>

                            <AnimatePresence>
                              {isAccGroupDropdownOpen && (
                                <motion.div
                                  initial={{ opacity: 0, y: 4, scale: 0.98 }}
                                  animate={{ opacity: 1, y: 0, scale: 1 }}
                                  exit={{ opacity: 0, y: 4, scale: 0.98 }}
                                  className="absolute left-0 right-0 top-full mt-1.5 z-50 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl shadow-2xl overflow-hidden divide-y divide-gray-100 dark:divide-gray-800 max-h-60 overflow-y-auto"
                                >
                                  <div className="p-1.5 space-y-0.5">
                                    {uniqueGroups.map((g) => (
                                      <button
                                        key={g}
                                        type="button"
                                        onClick={() => {
                                          setAccLinkGroup(g);
                                          setIsCreatingNewAccGroup(false);
                                          setIsAccGroupDropdownOpen(false);
                                        }}
                                        className="w-full px-3 py-2 rounded-lg text-left text-xs font-bold text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800 cursor-pointer"
                                      >
                                        {g}
                                      </button>
                                    ))}
                                  </div>
                                  <div className="p-1.5 bg-gray-50/80 dark:bg-gray-950/80">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setIsCreatingNewAccGroup(true);
                                        setAccLinkGroup('');
                                        setIsAccGroupDropdownOpen(false);
                                      }}
                                      className="w-full px-3 py-2 rounded-lg text-left text-xs font-bold text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/60 cursor-pointer flex items-center"
                                    >
                                      <Plus className="w-3.5 h-3.5 mr-1.5" />
                                      Create New Group Name
                                    </button>
                                  </div>
                                </motion.div>
                              )}
                            </AnimatePresence>

                            {isCreatingNewAccGroup && (
                              <div className="mt-2">
                                <input
                                  type="text"
                                  autoFocus
                                  placeholder="Type new group name..."
                                  value={accLinkGroup}
                                  onChange={e => setAccLinkGroup(e.target.value)}
                                  className="w-full px-3 py-2 bg-white dark:bg-gray-800 border-2 border-blue-500 rounded-lg text-sm font-bold text-gray-900 dark:text-white focus:outline-none"
                                />
                              </div>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Accessory Details Inputs */}
                  <div className="space-y-3 pt-1">
                    <div>
                      <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 uppercase tracking-wider mb-1.5">
                        Accessory Name <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="text"
                        value={accName}
                        onChange={e => setAccName(e.target.value)}
                        placeholder="e.g. End Cap"
                        className="w-full px-3.5 py-2.5 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl text-sm font-bold text-gray-900 dark:text-white focus:bg-white dark:focus:bg-gray-800 focus:ring-2 focus:ring-blue-500 outline-none"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 uppercase tracking-wider mb-1.5">
                          Inward Quantity (Pcs) <span className="text-red-500">*</span>
                        </label>
                        <input
                          type="number"
                          min={1}
                          value={accQty}
                          onChange={e => setAccQty(e.target.value === '' ? '' : Math.max(1, parseInt(e.target.value)))}
                          placeholder="e.g. 50"
                          className="w-full px-3.5 py-2.5 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl text-sm font-black font-mono text-gray-900 dark:text-white focus:bg-white dark:focus:bg-gray-800 focus:ring-2 focus:ring-blue-500 outline-none"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 uppercase tracking-wider mb-1.5">
                          HSN Code (Optional)
                        </label>
                        <input
                          type="text"
                          value={accHsn}
                          onChange={e => setAccHsn(e.target.value)}
                          placeholder="e.g. 39259090"
                          className="w-full px-3.5 py-2.5 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl text-sm font-bold text-gray-900 dark:text-white focus:bg-white dark:focus:bg-gray-800 focus:ring-2 focus:ring-blue-500 outline-none"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              )}

            </div>
            
            {/* Submit to Queue Button */}
            <div className="p-4 bg-gray-50 dark:bg-gray-800/50 border-t border-gray-100 dark:border-gray-800 flex items-center justify-between mt-auto">
              <span className="text-xs text-gray-400 truncate max-w-[240px]">
                {inwardMode === 'CODE' ? (
                  groupName && shadeCode ? `Target: ${shadeCode} (${groupName})` : 'No code selected'
                ) : (
                  accLinkCode ? (
                    `Target: ${accLinkCode} • ${accName || 'Accessory'}`
                  ) : 'Select a code to link accessory'
                )}
              </span>

              <button
                type="submit"
                disabled={
                  inwardMode === 'CODE'
                    ? (!groupName || !shadeCode)
                    : (!accLinkCode || !accLinkGroup || !accName.trim() || !accQty)
                }
                className="px-6 py-2.5 text-white text-sm font-bold rounded-xl shadow-md flex items-center transition-all active:scale-95 disabled:opacity-40 disabled:pointer-events-none cursor-pointer bg-blue-600 hover:bg-blue-700 shadow-blue-500/20"
              >
                <Plus className="w-4 h-4 mr-2" />
                {inwardMode === 'CODE' ? 'Add Code to Queue' : 'Add Accessory to Queue'}
              </button>
            </div>
          </form>
        </div>

        {/* ── Right Column: Queue ─────────────────────────────────── */}
        <div className="lg:col-span-5 relative z-0 flex flex-col">
          <div className="bg-white dark:bg-gray-900 rounded-2xl shadow-sm border border-gray-200 dark:border-gray-800 flex flex-col flex-1 h-full min-h-[460px]">
            <div className="p-4 border-b border-gray-100 dark:border-gray-800 bg-gray-50/50 dark:bg-gray-800/40 flex items-center justify-between">
              <h2 className="text-xs font-extrabold text-gray-900 dark:text-white flex items-center uppercase tracking-wider">
                <LayoutGrid className="w-4 h-4 mr-2 text-blue-600 dark:text-blue-400" />
                Inward Queue
              </h2>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300">
                {queue.length} {queue.length === 1 ? 'item' : 'items'}
                {totalPcsInQueue > 0 && ` • ${totalPcsInQueue.toLocaleString('en-IN')} pcs`}
              </span>
            </div>

            <div className="flex-1 p-4 pt-5 overflow-y-auto space-y-3.5">
              {queue.length === 0 ? (
                <div className="h-full min-h-[260px] flex flex-col items-center justify-center py-12 text-center text-gray-400">
                  <Package className="w-10 h-10 mb-2 opacity-30" />
                  <p className="text-sm font-bold text-gray-600 dark:text-gray-300">No items queued</p>
                  <p className="text-xs text-gray-400 mt-0.5 max-w-xs">
                    Add items on the left to prepare inward stock entries.
                  </p>
                </div>
              ) : (
                queue.map((item) => (
                  <motion.div
                    key={item.id}
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.95 }}
                    className="relative p-3.5 bg-gray-50/80 dark:bg-gray-800/60 border border-gray-200 dark:border-gray-700/80 rounded-xl flex items-center justify-between gap-3 shadow-xs"
                  >
                    {/* Category Capsule placed half on top-right border above delete button */}
                    <div className="absolute -top-3.5 right-3 z-10">
                      <span className={`px-2.5 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider border shadow-2xs ${
                        item.item_category === 'Panel'
                          ? 'bg-blue-50 dark:bg-blue-950 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800'
                          : item.item_category === 'L-Profile'
                          ? 'bg-purple-50 dark:bg-purple-950 text-purple-700 dark:text-purple-300 border-purple-200 dark:border-purple-800'
                          : item.item_category === 'U-Profile'
                          ? 'bg-sky-50 dark:bg-sky-950 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-800'
                          : 'bg-blue-50 dark:bg-blue-950 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800'
                      }`}>
                        {item.item_category === 'Accessory' && item.accessory_name
                          ? item.accessory_name
                          : item.item_category}
                      </span>
                    </div>

                    {/* Left: CODE & GROUP info */}
                    <div className="space-y-1 min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-[11px] font-black text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                          CODE:
                        </span>
                        <span className="font-mono font-black text-sm text-gray-950 dark:text-white">
                          {item.shade_code}
                        </span>
                        {item.item_category === 'Accessory' && (
                          <span className="inline-flex items-center gap-1 text-[9px] font-black uppercase text-blue-700 dark:text-blue-300 bg-blue-100/80 dark:bg-blue-900/40 px-1.5 py-0.5 rounded border border-blue-200 dark:border-blue-800">
                            <Link2 className="w-2.5 h-2.5" /> Linked
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 text-xs">
                        <span className="text-[11px] font-black text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                          GROUP:
                        </span>
                        <span className="font-extrabold text-gray-900 dark:text-white truncate">
                          {item.group_name}
                        </span>
                      </div>
                    </div>

                    {/* Right: +pcs in green & delete button */}
                    <div className="flex items-center space-x-3 shrink-0 pt-1">
                      <span className="font-mono font-black text-sm sm:text-base text-emerald-600 dark:text-emerald-400">
                        +{item.quantity} <span className="text-xs font-bold text-emerald-600/80 dark:text-emerald-400/80">pcs</span>
                      </span>

                      <button
                        type="button"
                        onClick={() => removeFromQueue(item.id)}
                        className="p-1.5 text-gray-400 hover:text-red-500 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-lg transition-colors cursor-pointer"
                        title="Remove from Queue"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </motion.div>
                ))
              )}
            </div>

            {/* Commit Button */}
            <div className="p-4 border-t border-gray-100 dark:border-gray-800 bg-gray-50/50 dark:bg-gray-800/40 mt-auto">
              <button
                type="button"
                onClick={handleCommitInward}
                disabled={queue.length === 0 || isPosting}
                className="w-full py-3 bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold rounded-xl shadow-lg shadow-blue-600/20 flex items-center justify-center transition-all disabled:opacity-40 disabled:pointer-events-none cursor-pointer"
              >
                {isPosting ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    <span>Committing {queue.length} items to Ledger...</span>
                  </>
                ) : (
                  <>
                    <ShieldCheck className="w-4 h-4 mr-2" />
                    <span>Commit to Ledger ({totalPcsInQueue} pcs)</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>

      </div>
    </div>
  );
}

export default function InwardStockPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex flex-col items-center justify-center text-gray-400">
          <Loader2 className="w-8 h-8 animate-spin text-blue-600 mb-2" />
          <p className="text-xs font-semibold">Loading Inward Stock...</p>
        </div>
      }
    >
      <InwardStockContent />
    </Suspense>
  );
}
