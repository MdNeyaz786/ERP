'use client';

import React, { useState, useEffect, useRef, useTransition, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Package, Plus, AlertCircle, Loader2, Sparkles, LayoutGrid, CheckCircle2, Trash2, Search, ArrowRight, ShieldCheck, X,
  Layers, ChevronDown, Wrench, Info, Link2, Box, Grid, Pencil, Check
} from 'lucide-react';
import {
  searchInwardItems,
  getUniqueGroups,
  getExistingGroupsWithCategories,
  getUniqueGroupCategories,
  getGroupAccessoriesWithStock,
  getGroupOrShadeConfig,
  submitInwardStock,
  type SubmitInwardPayload,
  type GroupWithCategory,
  type GroupAccessoryStockItem,
} from '@/app/actions/inward';
import {
  ENABLE_PANELS,
  ENABLE_FLOORING,
  getDefaultProductType,
  type ProductType,
} from '@/config/erpFeatures';

const GROUP_ACCESSORY_SHADE_CODE = 'COMMON';

interface QueuedInwardItem extends SubmitInwardPayload {
  id: string;
}

interface AccessoryEntry {
  name: string;
  currentStock?: number;
  qty: number | '';
}

function InwardStockContent() {
  const searchParams = useSearchParams();

  // Mode Selection: 'CODE' (Add Code / Panels or Flooring) vs 'ACCESSORY' (Add Group Accessories)
  const [inwardMode, setInwardMode] = useState<'CODE' | 'ACCESSORY'>('CODE');

  // Master Form State (Add Code Mode)
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<
    { group_name: string; shade_code: string; product_type: ProductType; pcs_per_box: number }[]
  >([]);
  const [isSearching, setIsSearching] = useState(false);
  const [showDropdown, setShowDropdown] = useState(false);

  // Active Selected Item State
  const [groupName, setGroupName] = useState('');
  const [shadeCode, setShadeCode] = useState('');
  const [hsnCode, setHsnCode] = useState('');
  const [isCreatingNew, setIsCreatingNew] = useState(false);
  const [productType, setProductType] = useState<ProductType>(getDefaultProductType());

  // Wall Panel Quantities State
  const [panelQty, setPanelQty] = useState<number | ''>('');
  const [lProfileQty, setLProfileQty] = useState<number | ''>('');
  const [uProfileQty, setUProfileQty] = useState<number | ''>('');

  // Flooring Box-to-Pcs State (Always enter Pcs directly; 1 Box = ? Pcs calculates Boxes automatically)
  const [pcsPerBox, setPcsPerBox] = useState<number | ''>(1);
  const [savedPcsPerBox, setSavedPcsPerBox] = useState<number>(1);
  const [existingShadePcs, setExistingShadePcs] = useState<number>(0);
  const [isEditingBoxSize, setIsEditingBoxSize] = useState(false);
  const [flooringDirectPcsQty, setFlooringDirectPcsQty] = useState<number | ''>('');

  // Dedicated Add Accessories Mode State (Directly selects an Item, linking both Item & its Group)
  const [accGroupName, setAccGroupName] = useState('');
  const [accShadeCode, setAccShadeCode] = useState('');
  const [accItemOptions, setAccItemOptions] = useState<
    {
      group_name: string;
      shade_code: string;
      product_type: ProductType;
      pcs_per_box: number;
      group_accessories?: { accessory_name: string; total_pcs: number }[];
    }[]
  >([]);
  const [accItemSearch, setAccItemSearch] = useState('');
  const [isAccItemDropdownOpen, setIsAccItemDropdownOpen] = useState(false);
  const accItemDropdownRef = useRef<HTMLDivElement>(null);
  const [accName, setAccName] = useState('');
  const [isAccNameDropdownOpen, setIsAccNameDropdownOpen] = useState(false);
  const accNameDropdownRef = useRef<HTMLDivElement>(null);
  const [accQty, setAccQty] = useState<number | ''>('');
  const [accHsn, setAccHsn] = useState('');
  const [existingModeAccessories, setExistingModeAccessories] = useState<GroupAccessoryStockItem[]>([]);

  // Group-level Accessories shown inside Add Code Mode
  const [groupAccessories, setGroupAccessories] = useState<AccessoryEntry[]>([]);
  const [isLoadingGroupAccs, setIsLoadingGroupAccs] = useState(false);
  const [showNewAccessoryInput, setShowNewAccessoryInput] = useState(false);
  const [customAccessoryName, setCustomAccessoryName] = useState('');
  const [customAccessoryQty, setCustomAccessoryQty] = useState<number | ''>('');

  // Combobox Options & Parent Group Categories
  const [uniqueGroups, setUniqueGroups] = useState<string[]>([]);
  const [knownGroups, setKnownGroups] = useState<GroupWithCategory[]>([]);
  const [uniqueCategories, setUniqueCategories] = useState<string[]>([]);
  const [showInfoTooltip, setShowInfoTooltip] = useState(false);
  const [isCreatingNewGroup, setIsCreatingNewGroup] = useState(false);
  const [isGroupDropdownOpen, setIsGroupDropdownOpen] = useState(false);
  const groupDropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (groupDropdownRef.current && !groupDropdownRef.current.contains(event.target as Node)) {
        setIsGroupDropdownOpen(false);
      }
      if (accItemDropdownRef.current && !accItemDropdownRef.current.contains(event.target as Node)) {
        setIsAccItemDropdownOpen(false);
      }
      if (accNameDropdownRef.current && !accNameDropdownRef.current.contains(event.target as Node)) {
        setIsAccNameDropdownOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Batch Queue
  const [queue, setQueue] = useState<QueuedInwardItem[]>([]);
  const [isPosting, startPostingTransition] = useTransition();
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<{ title: string; text: string } | null>(null);

  const searchRef = useRef<HTMLInputElement>(null);

  // Load Auto-Complete Lists & Category Hierarchy
  useEffect(() => {
    getUniqueGroups().then(setUniqueGroups).catch(console.error);
    getExistingGroupsWithCategories().then(setKnownGroups).catch(console.error);
    getUniqueGroupCategories().then(setUniqueCategories).catch(console.error);
    searchInwardItems('').then(setAccItemOptions).catch(console.error);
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

  // Fetch Accessories (scoped to shadeCode for live stock, discovering all names across groupName) + Group Config
  useEffect(() => {
    const cleanGroup = groupName.trim();
    const cleanShade = shadeCode.trim().toUpperCase();
    if (!cleanGroup) {
      setGroupAccessories([]);
      return;
    }

    setIsLoadingGroupAccs(true);
    getGroupAccessoriesWithStock(cleanGroup, cleanShade || undefined)
      .then((accList) => {
        setGroupAccessories(
          (accList || []).map((a) => ({
            name: a.accessory_name,
            currentStock: a.total_pcs,
            qty: '',
          }))
        );
      })
      .catch(() => setGroupAccessories([]))
      .finally(() => setIsLoadingGroupAccs(false));

    // Sync group's product_type & pcs_per_box if it's an existing group
    const matchedGroup = knownGroups.find(
      (g) => g.group_name.trim().toLowerCase() === cleanGroup.toLowerCase()
    );
    if (matchedGroup && !isCreatingNewGroup) {
      if (matchedGroup.product_type === 'FLOORING' && ENABLE_FLOORING) {
        setProductType('FLOORING');
      } else if (matchedGroup.product_type === 'PANEL' && ENABLE_PANELS) {
        setProductType('PANEL');
      }
      if (matchedGroup.pcs_per_box > 1 && isCreatingNew) {
        setPcsPerBox(matchedGroup.pcs_per_box);
      }
    }
  }, [groupName, shadeCode, knownGroups, isCreatingNewGroup, isCreatingNew]);

  // Fetch accessories in Mode 2 when an item (accGroupName + accShadeCode) is chosen
  useEffect(() => {
    const cleanGroup = accGroupName.trim();
    const cleanShade = accShadeCode.trim();
    if (!cleanGroup || !cleanShade) {
      setExistingModeAccessories([]);
      return;
    }

    // Immediate preloaded fallback from accItemOptions while live fetch refreshes
    const preloaded = accItemOptions.find(
      (opt) =>
        opt.group_name.toLowerCase() === cleanGroup.toLowerCase() &&
        opt.shade_code.toUpperCase() === cleanShade.toUpperCase()
    )?.group_accessories;
    if (preloaded && preloaded.length > 0) {
      setExistingModeAccessories(
        preloaded.map((p) => ({
          accessory_name: p.accessory_name,
          total_pcs: p.total_pcs,
          hsn_code: null,
        }))
      );
    }

    getGroupAccessoriesWithStock(cleanGroup, cleanShade)
      .then((res) => {
        if (res && res.length > 0) {
          setExistingModeAccessories(res);
        } else if (!preloaded || preloaded.length === 0) {
          setExistingModeAccessories([]);
        }
      })
      .catch(() => {
        if (!preloaded || preloaded.length === 0) {
          setExistingModeAccessories([]);
        }
      });
  }, [accGroupName, accShadeCode, accItemOptions]);

  const selectExistingItem = async (
    grp: string,
    shade: string,
    hintType?: ProductType,
    hintPcsPerBox?: number
  ) => {
    setGroupName(grp);
    setShadeCode(shade);
    setSearchQuery(`${shade} (${grp})`);
    setShowDropdown(false);
    setIsCreatingNew(false);
    setIsCreatingNewGroup(false);

    // Reset quantities
    setPanelQty('');
    setLProfileQty('');
    setUProfileQty('');
    setFlooringDirectPcsQty('');
    setIsEditingBoxSize(false);
    setShowNewAccessoryInput(false);
    setCustomAccessoryName('');
    setCustomAccessoryQty('');
    setErrorMsg(null);

    if (hintType) {
      setProductType(
        hintType === 'FLOORING' && ENABLE_FLOORING
          ? 'FLOORING'
          : ENABLE_PANELS
          ? 'PANEL'
          : 'FLOORING'
      );
    }
    if (hintPcsPerBox && hintPcsPerBox > 1) {
      setPcsPerBox(hintPcsPerBox);
      setSavedPcsPerBox(hintPcsPerBox);
    }

    try {
      const cfg = await getGroupOrShadeConfig(grp, shade);
      if (cfg.product_type === 'FLOORING' && ENABLE_FLOORING) {
        setProductType('FLOORING');
      } else if (cfg.product_type === 'PANEL' && ENABLE_PANELS) {
        setProductType('PANEL');
      }
      const boxVal = cfg.pcs_per_box || 1;
      setPcsPerBox(boxVal);
      setSavedPcsPerBox(boxVal);
      setExistingShadePcs(cfg.existing_total_pcs || 0);
    } catch {
      // ignore
    }
  };

  const handleCreateNewClick = () => {
    const rawVal = searchQuery.trim();
    if (!rawVal) return;

    setShadeCode(rawVal.toUpperCase());
    setGroupName('');
    setIsCreatingNewGroup(false);
    setProductType(getDefaultProductType());
    setPcsPerBox(1);
    setSavedPcsPerBox(1);
    setExistingShadePcs(0);
    setIsEditingBoxSize(false);

    setShowDropdown(false);
    setIsCreatingNew(true);

    setPanelQty('');
    setLProfileQty('');
    setUProfileQty('');
    setFlooringDirectPcsQty('');
    setShowNewAccessoryInput(false);
    setCustomAccessoryName('');
    setCustomAccessoryQty('');
    setErrorMsg(null);
  };

  const handleAccessoryQtyChange = (index: number, val: string) => {
    const updated = [...groupAccessories];
    updated[index].qty = val === '' ? '' : Math.max(0, parseInt(val, 10) || 0);
    setGroupAccessories(updated);
  };

  const handleAddNewAccessoryToMatrix = () => {
    if (!customAccessoryName.trim()) return;
    const name = customAccessoryName.trim();
    const existingIndex = groupAccessories.findIndex(
      (a) => a.name.toLowerCase() === name.toLowerCase()
    );

    if (existingIndex >= 0) {
      const updated = [...groupAccessories];
      updated[existingIndex].qty = customAccessoryQty;
      setGroupAccessories(updated);
    } else {
      setGroupAccessories([
        ...groupAccessories,
        { name, currentStock: 0, qty: customAccessoryQty },
      ]);
    }

    setCustomAccessoryName('');
    setCustomAccessoryQty('');
    setShowNewAccessoryInput(false);
  };

  // Computed total pcs & box breakdown for Flooring
  const effectivePcsPerBox = Math.max(1, Number(pcsPerBox) || 1);
  const computedFlooringTotalPcs =
    typeof flooringDirectPcsQty === 'number' && flooringDirectPcsQty > 0
      ? flooringDirectPcsQty
      : 0;
  const computedWholeBoxes =
    effectivePcsPerBox > 1 && computedFlooringTotalPcs > 0
      ? Math.floor(computedFlooringTotalPcs / effectivePcsPerBox)
      : 0;
  const computedLoosePcs =
    effectivePcsPerBox > 1 && computedFlooringTotalPcs > 0
      ? computedFlooringTotalPcs % effectivePcsPerBox
      : 0;
  const computedFlooringBoxesCount = computedWholeBoxes > 0 ? computedWholeBoxes : undefined;

  // Helper to push items to queue
  const executeQueueAddition = (assignedCategory: string) => {
    const itemsToQueue: QueuedInwardItem[] = [];
    const cleanGroup = groupName.trim();
    const cleanShade = shadeCode.trim().toUpperCase();
    const cleanHsn = hsnCode.trim() || undefined;

    if (productType === 'FLOORING') {
      if (computedFlooringTotalPcs > 0) {
        itemsToQueue.push({
          id: Math.random().toString(36).substr(2, 9),
          group_name: cleanGroup,
          group_category: assignedCategory,
          product_type: 'FLOORING',
          pcs_per_box: effectivePcsPerBox,
          boxes_count: computedFlooringBoxesCount,
          shade_code: cleanShade,
          item_category: 'Flooring',
          accessory_name: null,
          quantity: computedFlooringTotalPcs,
          hsn_sac: cleanHsn,
        });
      }
    } else {
      // 1. Check Panel
      if (typeof panelQty === 'number' && panelQty > 0) {
        itemsToQueue.push({
          id: Math.random().toString(36).substr(2, 9),
          group_name: cleanGroup,
          group_category: assignedCategory,
          product_type: 'PANEL',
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
          product_type: 'PANEL',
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
          product_type: 'PANEL',
          shade_code: cleanShade,
          item_category: 'U-Profile',
          accessory_name: null,
          quantity: uProfileQty,
          hsn_sac: cleanHsn,
        });
      }
    }

    // Accessories linked directly to THIS item/shade code (cleanShade), keeping each shade separate while sharing accessory names across cleanGroup
    groupAccessories.forEach((acc) => {
      if (acc.name.trim() && typeof acc.qty === 'number' && acc.qty > 0) {
        itemsToQueue.push({
          id: Math.random().toString(36).substr(2, 9),
          group_name: cleanGroup,
          group_category: assignedCategory,
          product_type: productType,
          shade_code: cleanShade,
          item_category: 'Accessory',
          accessory_name: acc.name.trim(),
          quantity: acc.qty,
          hsn_sac: cleanHsn,
        });
      }
    });

    // Inline custom accessory if entered without clicking Add
    if (
      customAccessoryName.trim() &&
      typeof customAccessoryQty === 'number' &&
      customAccessoryQty > 0
    ) {
      itemsToQueue.push({
        id: Math.random().toString(36).substr(2, 9),
        group_name: cleanGroup,
        group_category: assignedCategory,
        product_type: productType,
        shade_code: cleanShade,
        item_category: 'Accessory',
        accessory_name: customAccessoryName.trim(),
        quantity: customAccessoryQty,
        hsn_sac: cleanHsn,
      });
    }

    if (itemsToQueue.length === 0) {
      setErrorMsg('Please enter at least one valid quantity.');
      return;
    }

    setQueue((prev) => [...prev, ...itemsToQueue]);

    // Reset inputs for next entry
    setSearchQuery('');
    setGroupName('');
    setShadeCode('');
    setHsnCode('');
    setIsCreatingNew(false);
    setIsCreatingNewGroup(false);
    setIsEditingBoxSize(false);
    setSavedPcsPerBox(1);
    setExistingShadePcs(0);
    setPanelQty('');
    setLProfileQty('');
    setUProfileQty('');
    setFlooringDirectPcsQty('');
    setGroupAccessories([]);
    setCustomAccessoryName('');
    setCustomAccessoryQty('');
    setShowNewAccessoryInput(false);
    setErrorMsg(null);

    setTimeout(() => searchRef.current?.focus(), 100);
  };

  const handleAddToQueue = (e: React.FormEvent) => {
    e.preventDefault();
    if (!groupName.trim() || !shadeCode.trim()) {
      setErrorMsg('Please select or specify Group Name and Item/Shade Code first.');
      return;
    }

    const hasGroupAccQty =
      groupAccessories.some((a) => typeof a.qty === 'number' && a.qty > 0) ||
      (customAccessoryName.trim().length > 0 &&
        typeof customAccessoryQty === 'number' &&
        customAccessoryQty > 0);

    const hasMainQty =
      productType === 'FLOORING'
        ? computedFlooringTotalPcs > 0
        : (typeof panelQty === 'number' && panelQty > 0) ||
          (typeof lProfileQty === 'number' && lProfileQty > 0) ||
          (typeof uProfileQty === 'number' && uProfileQty > 0);

    if (!hasMainQty && !hasGroupAccQty) {
      setErrorMsg(
        productType === 'FLOORING'
          ? 'Please enter Total Pieces (Pcs) or a Group Accessory quantity.'
          : 'Please enter a quantity greater than 0 for Panel, L-Profile, U-Profile, or Group Accessories.'
      );
      return;
    }

    const cleanGroupLower = groupName.trim().toLowerCase();
    const existingGroup = knownGroups.find(
      (g) => g.group_name.trim().toLowerCase() === cleanGroupLower
    );

    const defaultGroupCategory = productType === 'FLOORING' ? 'Flooring' : 'Wall Panels';
    const assignedCategory =
      existingGroup && existingGroup.group_category && existingGroup.group_category !== 'Uncategorized'
        ? existingGroup.group_category
        : defaultGroupCategory;

    executeQueueAddition(assignedCategory);
  };

  const handleAddAccessoryToQueue = (e: React.FormEvent) => {
    e.preventDefault();
    if (!accGroupName.trim() || !accShadeCode.trim()) {
      setErrorMsg('Please select an Item / Shade Code first.');
      return;
    }
    const targetShade = accShadeCode.trim().toUpperCase();
    if (!accName.trim()) {
      setErrorMsg('Please enter an Accessory Name (e.g. Side Profile, Skirting, Reducer).');
      return;
    }
    if (typeof accQty !== 'number' || accQty <= 0) {
      setErrorMsg('Please enter a valid quantity greater than 0.');
      return;
    }

    const cleanGroup = accGroupName.trim();
    const cleanGroupLower = cleanGroup.toLowerCase();
    const existingGroup = knownGroups.find(
      (g) => g.group_name.trim().toLowerCase() === cleanGroupLower
    );
    const inferredGroupType: ProductType =
      existingGroup?.product_type || getDefaultProductType();
    const assignedCategory =
      existingGroup && existingGroup.group_category && existingGroup.group_category !== 'Uncategorized'
        ? existingGroup.group_category
        : inferredGroupType === 'FLOORING'
        ? 'Flooring'
        : 'Wall Panels';

    setQueue((prev) => [
      ...prev,
      {
        id: Math.random().toString(36).substr(2, 9),
        group_name: cleanGroup,
        group_category: assignedCategory,
        product_type: inferredGroupType,
        shade_code: targetShade,
        item_category: 'Accessory',
        accessory_name: accName.trim(),
        quantity: Math.floor(accQty),
        hsn_sac: accHsn.trim() || undefined,
      },
    ]);

    setAccName('');
    setAccQty('');
    setAccHsn('');
    setErrorMsg(null);
  };

  const removeFromQueue = (id: string) => {
    setQueue(queue.filter((q) => q.id !== id));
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
            text: `Successfully processed ${queue.length} items into the master inventory.`,
          });
          setQueue([]);
          setSearchQuery('');
          setGroupName('');
          setShadeCode('');
          setHsnCode('');
          setIsCreatingNew(false);
          setIsCreatingNewGroup(false);
          setAccGroupName('');
          setAccShadeCode('');

          getExistingGroupsWithCategories().then(setKnownGroups).catch(console.error);
          getUniqueGroupCategories().then(setUniqueCategories).catch(console.error);
          getUniqueGroups().then(setUniqueGroups).catch(console.error);
          searchInwardItems('').then(setAccItemOptions).catch(console.error);
        }
      } catch (err: any) {
        setErrorMsg(err.message || 'Fatal error submitting inward');
      }
    });
  };

  const totalPcsInQueue = queue.reduce((sum, item) => sum + item.quantity, 0);
  const bothModulesEnabled = ENABLE_PANELS && ENABLE_FLOORING;

  return (
    <div className="w-full max-w-6xl mx-auto px-4 sm:px-6 py-6 animate-in fade-in slide-in-from-bottom-2 duration-300 font-sans">
      {/* Notifications */}
      <AnimatePresence>
        {errorMsg && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="mb-4 p-4 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 flex items-center text-red-800 dark:text-red-300 shadow-sm"
          >
            <AlertCircle className="w-5 h-5 mr-3 flex-shrink-0" />
            <p className="text-sm font-bold">{errorMsg}</p>
          </motion.div>
        )}
        {successMsg && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="mb-4 p-4 rounded-xl bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800 flex items-center text-blue-900 dark:text-blue-300 shadow-sm"
          >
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
          <form
            onSubmit={inwardMode === 'CODE' ? handleAddToQueue : handleAddAccessoryToQueue}
            className="bg-white dark:bg-gray-900 rounded-2xl shadow-sm border border-gray-200 dark:border-gray-800 overflow-visible relative z-10 flex flex-col flex-1 h-full"
          >
            <div className="p-5 space-y-5 flex-1">
              {/* Header & Mode Switcher */}
              <div className="pb-3 border-b border-gray-100 dark:border-gray-800 space-y-3">
                <div className="flex items-center space-x-3">
                  <div className="w-9 h-9 rounded-xl flex items-center justify-center bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400">
                    {inwardMode === 'CODE' ? (
                      <Package className="w-5 h-5" />
                    ) : (
                      <Wrench className="w-5 h-5" />
                    )}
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
                    <span>Add Item / Code</span>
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
              {/* MODE 1: ADD CODE (Panels or Flooring + Group Accessories) */}
              {/* ────────────────────────────────────────────────────────── */}
              {inwardMode === 'CODE' && (
                <div className="space-y-4">
                  {/* Search Bar */}
                  <div className="relative">
                    <div className="flex items-center justify-between mb-1.5">
                      <div className="flex items-center space-x-1.5 relative">
                        <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 uppercase tracking-wider">
                          Search Item / Shade Code <span className="text-red-500">*</span>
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
                              Existing shade code search karein ya naya code type karke create karein. Group select karte hi us group ki saari accessories bhi dikh jaayengi.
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
                        onChange={(e) => {
                          setSearchQuery(e.target.value);
                          setShowDropdown(true);
                          if (groupName || shadeCode) {
                            setGroupName('');
                            setShadeCode('');
                          }
                        }}
                        onFocus={() => setShowDropdown(true)}
                        placeholder={
                          ENABLE_FLOORING && !ENABLE_PANELS
                            ? 'Type flooring code (e.g. SPC101, OAK01)...'
                            : 'Type code (e.g. FP101, SPC101)...'
                        }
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
                              onClick={() =>
                                selectExistingItem(
                                  res.group_name,
                                  res.shade_code,
                                  res.product_type,
                                  res.pcs_per_box
                                )
                              }
                              className="px-4 py-3 hover:bg-gray-800 cursor-pointer transition-colors flex justify-between items-center"
                            >
                              <div className="flex items-center gap-2">
                                <span className="text-sm font-black text-white">{res.shade_code}</span>
                                <span
                                  className={`text-[9px] font-black uppercase px-1.5 py-0.5 rounded ${
                                    res.product_type === 'FLOORING'
                                      ? 'bg-amber-500/20 text-amber-300'
                                      : 'bg-blue-500/20 text-blue-300'
                                  }`}
                                >
                                  {res.product_type === 'FLOORING' ? 'Flooring' : 'Panel'}
                                </span>
                              </div>
                              <span className="text-xs font-bold text-gray-300 bg-gray-800 px-2 py-0.5 rounded-md border border-gray-700">
                                {res.group_name}
                              </span>
                            </div>
                          ))
                        ) : (
                          !isSearching && (
                            <div className="px-4 py-5 text-center">
                              <p className="text-sm font-bold text-white mb-1">
                                Item not found in master stock
                              </p>
                              <p className="text-xs text-gray-400">
                                You can create it on the fly below.
                              </p>
                            </div>
                          )
                        )}

                        {/* Inline Create Option */}
                        <div
                          onClick={handleCreateNewClick}
                          className="px-4 py-3 bg-gray-950/80 hover:bg-gray-800 cursor-pointer transition-colors border-t border-gray-800 flex items-center justify-center text-blue-400 font-bold"
                        >
                          <Plus className="w-4 h-4 mr-2" />
                          <span className="text-sm font-bold">
                            Create &quot;{searchQuery}&quot; as New Code
                          </span>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Inline Create Form Expansion */}
                  <AnimatePresence>
                    {isCreatingNew && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                      >
                        <div className="p-4 bg-blue-50/50 dark:bg-blue-950/30 border border-blue-100 dark:border-blue-900/60 rounded-xl space-y-3">
                          <div className="flex items-center justify-between flex-wrap gap-2">
                            <div className="flex items-center space-x-2 text-blue-800 dark:text-blue-300">
                              <Sparkles className="w-4 h-4" />
                              <h4 className="text-xs font-bold uppercase tracking-wider">
                                New Master Item Configuration
                              </h4>
                            </div>

                            {/* Product Type Selector (Only shown if BOTH Panels & Flooring are enabled) */}
                            {bothModulesEnabled && (
                              <div className="flex items-center p-0.5 bg-white dark:bg-gray-900 border border-blue-200 dark:border-blue-800 rounded-lg gap-0.5">
                                <button
                                  type="button"
                                  onClick={() => setProductType('PANEL')}
                                  className={`px-2.5 py-1 rounded-md text-[11px] font-black transition-all cursor-pointer ${
                                    productType === 'PANEL'
                                      ? 'bg-blue-600 text-white shadow-xs'
                                      : 'text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800'
                                  }`}
                                >
                                  Wall Panels
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setProductType('FLOORING')}
                                  className={`px-2.5 py-1 rounded-md text-[11px] font-black transition-all cursor-pointer ${
                                    productType === 'FLOORING'
                                      ? 'bg-amber-600 text-white shadow-xs'
                                      : 'text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800'
                                  }`}
                                >
                                  Flooring
                                </button>
                              </div>
                            )}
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
                                    ? 'Create New Group'
                                    : groupName || 'Select Group Name'}
                                </span>
                                <ChevronDown
                                  className={`w-4 h-4 text-gray-400 transition-transform duration-200 shrink-0 ${
                                    isGroupDropdownOpen ? 'rotate-180 text-blue-500' : ''
                                  }`}
                                />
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
                                        Existing Groups ({knownGroups.length})
                                      </div>
                                      {knownGroups.length > 0 ? (
                                        knownGroups.map((g) => {
                                          const isSelected =
                                            !isCreatingNewGroup &&
                                            groupName.toLowerCase() === g.group_name.toLowerCase();
                                          return (
                                            <button
                                              key={g.group_name}
                                              type="button"
                                              onClick={() => {
                                                setGroupName(g.group_name);
                                                setIsCreatingNewGroup(false);
                                                setIsGroupDropdownOpen(false);
                                                if (g.product_type === 'FLOORING' && ENABLE_FLOORING) {
                                                  setProductType('FLOORING');
                                                } else if (g.product_type === 'PANEL' && ENABLE_PANELS) {
                                                  setProductType('PANEL');
                                                }
                                                setPcsPerBox(g.pcs_per_box || 1);
                                              }}
                                              className={`w-full px-3 py-2 rounded-lg text-left text-xs font-bold transition-all flex items-center justify-between cursor-pointer ${
                                                isSelected
                                                  ? 'bg-blue-50 dark:bg-blue-950/70 text-blue-600 dark:text-blue-400 font-extrabold'
                                                  : 'text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800'
                                              }`}
                                            >
                                              <span className="truncate">{g.group_name}</span>
                                              <span className="text-[9px] font-black uppercase px-1.5 py-0.5 rounded bg-gray-100 dark:bg-gray-800 text-gray-500">
                                                {g.product_type === 'FLOORING' ? 'Flooring' : 'Panel'}
                                              </span>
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
                                        <span>Create New Group Name</span>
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
                                      placeholder={
                                        productType === 'FLOORING'
                                          ? 'e.g. SPC Wooden Flooring...'
                                          : 'e.g. Charcoal Louvers...'
                                      }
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
                                </div>
                              )}
                            </div>

                            <div>
                              <label className="block text-[10px] font-bold text-gray-500 dark:text-gray-400 mb-1 uppercase">
                                {productType === 'FLOORING' ? 'Flooring Code *' : 'Panel Code *'}
                              </label>
                              <input
                                type="text"
                                required
                                value={shadeCode}
                                onChange={(e) => setShadeCode(e.target.value)}
                                placeholder={productType === 'FLOORING' ? 'e.g. SPC101' : 'e.g. PP201'}
                                className="w-full px-3 py-2 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg text-sm font-bold text-gray-900 dark:text-white uppercase focus:ring-2 focus:ring-blue-500 outline-none"
                              />
                            </div>

                            <div className="sm:col-span-2">
                              <label className="block text-[10px] font-bold text-gray-500 dark:text-gray-400 mb-1 uppercase">
                                HSN Code (Optional)
                              </label>
                              <input
                                type="text"
                                value={hsnCode}
                                onChange={(e) => setHsnCode(e.target.value)}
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
                    <div className="p-3 bg-gray-50 dark:bg-gray-800/60 rounded-xl border border-gray-200 dark:border-gray-700/80 flex items-center justify-between flex-wrap gap-2">
                      <div className="flex items-center space-x-2 flex-wrap">
                        <span className="text-[10px] font-black text-gray-400 uppercase tracking-wider">
                          Code:
                        </span>
                        <span className="font-mono font-extrabold text-sm text-gray-900 dark:text-white px-2 py-0.5 rounded bg-gray-200 dark:bg-gray-700">
                          {shadeCode}
                        </span>
                        <span className="text-gray-300 dark:text-gray-600 text-xs">•</span>
                        <span className="text-[10px] font-black text-gray-400 uppercase tracking-wider">
                          Group:
                        </span>
                        <span className="text-xs font-bold text-gray-700 dark:text-gray-200">
                          {groupName}
                        </span>
                        <span
                          className={`text-[9px] font-black uppercase px-1.5 py-0.5 rounded ${
                            productType === 'FLOORING'
                              ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300'
                              : 'bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300'
                          }`}
                        >
                          {productType === 'FLOORING' ? 'Flooring' : 'Panel'}
                        </span>
                      </div>
                      <div className="flex items-center space-x-2">
                        <input
                          type="text"
                          value={hsnCode}
                          onChange={(e) => setHsnCode(e.target.value)}
                          placeholder="HSN (Optional)"
                          className="px-2.5 py-1 text-xs font-mono bg-white dark:bg-gray-900 border border-gray-300 dark:border-gray-600 rounded-lg text-gray-900 dark:text-white w-28 focus:ring-1 focus:ring-blue-500 outline-none"
                        />
                      </div>
                    </div>
                  )}

                  {/* Quantities Section: Wall Panels OR Flooring */}
                  {groupName && shadeCode ? (
                    <div className="space-y-4 pt-1">
                      {productType === 'FLOORING' && ENABLE_FLOORING ? (
                        /* ── FLOORING QUANTITY: Editable 1 Box = ? Pcs ONLY on Create; Fixed inside box on Existing ── */
                        <div className="pt-2 border-t border-gray-100 dark:border-gray-800 space-y-3">
                          <div className="flex items-center justify-between">
                            <label className="text-xs font-extrabold text-gray-700 dark:text-gray-200 uppercase tracking-wider flex items-center gap-1.5">
                              <Grid className="w-4 h-4 text-amber-500" />
                              <span>Flooring Quantity</span>
                            </label>
                            {effectivePcsPerBox > 1 && computedFlooringTotalPcs > 0 && (
                              <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400 font-mono">
                                {computedWholeBoxes > 0 ? `${computedWholeBoxes} Box${computedWholeBoxes > 1 ? 'es' : ''}` : ''}
                                {computedWholeBoxes > 0 && computedLoosePcs > 0 ? ' + ' : ''}
                                {computedLoosePcs > 0 ? `${computedLoosePcs} Pcs` : ''}
                              </span>
                            )}
                          </div>

                          {isCreatingNew ? (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              <div>
                                <label className="block text-[11px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-1">
                                  1 Box = Kitne Pcs <span className="text-red-500">*</span>
                                </label>
                                <div className="relative">
                                  <Box className="w-4 h-4 text-amber-500 absolute left-3 top-1/2 -translate-y-1/2" />
                                  <input
                                    type="number"
                                    min={1}
                                    required
                                    value={pcsPerBox}
                                    onChange={(e) =>
                                      setPcsPerBox(
                                        e.target.value === ''
                                          ? ''
                                          : Math.max(1, parseInt(e.target.value, 10) || 1)
                                      )
                                    }
                                    placeholder="e.g. 16"
                                    className="w-full pl-9 pr-16 py-2.5 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl text-sm font-black font-mono text-gray-900 dark:text-white focus:ring-2 focus:ring-amber-500 outline-none"
                                  />
                                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[10px] font-bold text-gray-400 uppercase">
                                    pcs/box
                                  </span>
                                </div>
                              </div>

                              <div>
                                <label className="block text-[11px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-1">
                                  Total Pieces (Pcs)
                                </label>
                                <div className="relative">
                                  <input
                                    type="number"
                                    min={0}
                                    value={flooringDirectPcsQty}
                                    onChange={(e) =>
                                      setFlooringDirectPcsQty(
                                        e.target.value === ''
                                          ? ''
                                          : Math.max(0, parseInt(e.target.value, 10) || 0)
                                      )
                                    }
                                    placeholder="0"
                                    className="w-full pl-3.5 pr-12 py-2.5 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl text-sm font-black font-mono text-gray-900 dark:text-white focus:ring-2 focus:ring-amber-500 outline-none"
                                  />
                                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[10px] font-bold text-gray-400 uppercase">
                                    pcs
                                  </span>
                                </div>
                              </div>
                            </div>
                          ) : (
                            /* Existing Item: 1 Box = X Pcs inside box, clickable to edit when packing changes */
                            <div className="space-y-2">
                              <label className="block text-[11px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                                Total Pieces (Pcs)
                              </label>
                              <div className="flex items-center bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl focus-within:ring-2 focus-within:ring-amber-500 overflow-hidden">
                                {!isEditingBoxSize ? (
                                  <button
                                    type="button"
                                    onClick={() => setIsEditingBoxSize(true)}
                                    className="inline-flex items-center gap-1.5 px-3 py-2.5 bg-amber-500/10 hover:bg-amber-500/20 dark:bg-amber-950/50 dark:hover:bg-amber-900/60 border-r border-gray-200 dark:border-gray-700 text-[11px] font-black text-amber-700 dark:text-amber-300 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                                    title="Click to edit pieces per box for this new batch"
                                  >
                                    <span>1 Box = {effectivePcsPerBox} Pcs</span>
                                    <Pencil className="w-3 h-3 opacity-80" />
                                  </button>
                                ) : (
                                  <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-amber-500/15 dark:bg-amber-950/70 border-r border-amber-300 dark:border-amber-800 shrink-0">
                                    <span className="text-[10px] font-black text-amber-800 dark:text-amber-200 whitespace-nowrap">
                                      1 Box =
                                    </span>
                                    <input
                                      type="number"
                                      min={1}
                                      autoFocus
                                      value={pcsPerBox}
                                      onChange={(e) =>
                                        setPcsPerBox(
                                          e.target.value === ''
                                            ? ''
                                            : Math.max(1, parseInt(e.target.value, 10) || 1)
                                        )
                                      }
                                      className="w-12 px-1.5 py-1 bg-white dark:bg-gray-900 border border-amber-300 dark:border-amber-700 rounded-md text-xs font-black font-mono text-gray-900 dark:text-white outline-none text-center"
                                    />
                                    <span className="text-[10px] font-bold text-amber-700 dark:text-amber-300">
                                      Pcs
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => setIsEditingBoxSize(false)}
                                      className="p-1 rounded-md bg-amber-600 hover:bg-amber-700 text-white cursor-pointer"
                                      title="Done"
                                    >
                                      <Check className="w-3 h-3" />
                                    </button>
                                  </div>
                                )}
                                <input
                                  type="number"
                                  min={0}
                                  value={flooringDirectPcsQty}
                                  onChange={(e) =>
                                    setFlooringDirectPcsQty(
                                      e.target.value === ''
                                        ? ''
                                        : Math.max(0, parseInt(e.target.value, 10) || 0)
                                    )
                                  }
                                  placeholder="Enter pieces..."
                                  className="flex-1 min-w-0 px-3.5 py-2.5 bg-transparent text-sm font-black font-mono text-gray-900 dark:text-white outline-none"
                                />
                                <span className="pr-3.5 text-[10px] font-bold text-gray-400 uppercase shrink-0">
                                  pcs
                                </span>
                              </div>

                              {existingShadePcs > 0 && effectivePcsPerBox !== savedPcsPerBox && (
                                <p className="text-[11px] font-medium text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200/80 dark:border-amber-800/60 px-3 py-2 rounded-xl leading-snug">
                                  <b>Packing Note:</b> Existing {existingShadePcs} pcs ({savedPcsPerBox}/box) remain intact in pieces; the new batch adds at {effectivePcsPerBox}/box and Matrix will display <b>Mixed Boxes</b>.
                                </p>
                              )}
                            </div>
                          )}
                        </div>
                      ) : (
                        /* ── WALL PANELS QUANTITIES (Panel, L-Profile, U-Profile) ── */
                        <div className="space-y-3">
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
                                onChange={(e) =>
                                  setPanelQty(
                                    e.target.value === ''
                                      ? ''
                                      : Math.max(0, parseInt(e.target.value, 10) || 0)
                                  )
                                }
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
                                onChange={(e) =>
                                  setLProfileQty(
                                    e.target.value === ''
                                      ? ''
                                      : Math.max(0, parseInt(e.target.value, 10) || 0)
                                  )
                                }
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
                                onChange={(e) =>
                                  setUProfileQty(
                                    e.target.value === ''
                                      ? ''
                                      : Math.max(0, parseInt(e.target.value, 10) || 0)
                                  )
                                }
                                className="w-full px-3 py-2 bg-white dark:bg-gray-800 border border-sky-300 dark:border-sky-800/80 rounded-lg text-base font-black font-mono text-gray-900 dark:text-white focus:ring-2 focus:ring-sky-500 outline-none"
                              />
                            </div>
                          </div>
                        </div>
                      )}

                      {/* ── GROUP ACCESSORIES (Clean Button + Inline Inputs when needed) ── */}
                      <div className="pt-2 border-t border-gray-100 dark:border-gray-800 space-y-2.5">
                        {groupAccessories.length > 0 && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {groupAccessories.map((acc, idx) => (
                              <div
                                key={acc.name}
                                className="px-3 py-2 rounded-xl bg-gray-50 dark:bg-gray-800/70 border border-gray-200 dark:border-gray-700 flex items-center justify-between gap-2"
                              >
                                <div className="min-w-0">
                                  <p className="text-xs font-bold text-gray-900 dark:text-white truncate">
                                    {acc.name}
                                  </p>
                                  <p className="text-[10px] text-gray-400">
                                    {acc.currentStock ?? 0} pcs in {shadeCode}
                                  </p>
                                </div>
                                <input
                                  type="number"
                                  min={0}
                                  value={acc.qty}
                                  onChange={(e) => handleAccessoryQtyChange(idx, e.target.value)}
                                  placeholder="+0 pcs"
                                  className="w-20 px-2.5 py-1.5 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-lg text-xs font-black font-mono text-gray-900 dark:text-white focus:ring-2 focus:ring-indigo-500 outline-none text-right"
                                />
                              </div>
                            ))}
                          </div>
                        )}

                        {showNewAccessoryInput && (
                          <div className="space-y-2 p-3 rounded-xl bg-gray-50/70 dark:bg-gray-800/40 border border-gray-200 dark:border-gray-700/80">
                            {groupAccessories.length > 0 && (
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="text-[10px] font-bold uppercase text-gray-400 mr-1">
                                  Existing in {groupName}:
                                </span>
                                {groupAccessories.map((a) => (
                                  <button
                                    key={a.name}
                                    type="button"
                                    onClick={() => setCustomAccessoryName(a.name)}
                                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer transition-colors ${
                                      customAccessoryName.toLowerCase() === a.name.toLowerCase()
                                        ? 'bg-indigo-600 text-white border-indigo-600'
                                        : 'bg-white dark:bg-gray-900 text-gray-700 dark:text-gray-200 border-gray-200 dark:border-gray-700 hover:border-indigo-400'
                                    }`}
                                  >
                                    {a.name} ({a.currentStock ?? 0} pcs)
                                  </button>
                                ))}
                              </div>
                            )}

                            <div className="flex flex-col sm:flex-row gap-2 items-stretch sm:items-center">
                              <input
                                type="text"
                                value={customAccessoryName}
                                onChange={(e) => setCustomAccessoryName(e.target.value)}
                                placeholder={
                                  groupAccessories.length > 0
                                    ? 'Pick above or type new accessory name...'
                                    : 'New accessory name (e.g. Side Profile, Skirting)'
                                }
                                className="flex-1 px-3 py-2 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl text-xs font-bold text-gray-900 dark:text-white focus:ring-2 focus:ring-indigo-500 outline-none"
                              />
                              <input
                                type="number"
                                min={0}
                                value={customAccessoryQty}
                                onChange={(e) =>
                                  setCustomAccessoryQty(
                                    e.target.value === ''
                                      ? ''
                                      : Math.max(0, parseInt(e.target.value, 10) || 0)
                                  )
                                }
                                placeholder="Qty (pcs)"
                                className="w-full sm:w-28 px-3 py-2 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl text-xs font-black font-mono text-gray-900 dark:text-white focus:ring-2 focus:ring-indigo-500 outline-none"
                              />
                              <button
                                type="button"
                                onClick={handleAddNewAccessoryToMatrix}
                                className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer shrink-0"
                              >
                                Add
                              </button>
                            </div>
                          </div>
                        )}

                        <div className="flex items-center justify-between">
                          <button
                            type="button"
                            onClick={() => setShowNewAccessoryInput(!showNewAccessoryInput)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800/60 hover:bg-indigo-100 transition-colors cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Add Accessory to Group</span>
                          </button>

                          {isLoadingGroupAccs && (
                            <span className="inline-flex items-center gap-1.5 text-[11px] text-gray-400">
                              <Loader2 className="w-3 h-3 animate-spin" />
                              Loading accessories...
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="p-8 border border-dashed border-gray-200 dark:border-gray-700/80 rounded-xl text-center space-y-2">
                      <Package className="w-8 h-8 mx-auto text-gray-300 dark:text-gray-600" />
                      <p className="text-xs font-bold text-gray-500 dark:text-gray-400">
                        Search or enter a code above to enter stock quantities.
                      </p>
                    </div>
                  )}
                </div>
              )}

              {/* ────────────────────────────────────────────────────────── */}
              {/* MODE 2: ADD ACCESSORIES (Select Item -> links Item & Group)*/}
              {/* ────────────────────────────────────────────────────────── */}
              {inwardMode === 'ACCESSORY' && (
                <div className="space-y-4">
                  {/* Direct Item Selector */}
                  <div className="p-4 bg-blue-50/50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900/60 rounded-xl space-y-2.5">
                    <label className="block text-[10px] font-bold text-blue-800 dark:text-blue-300 uppercase tracking-wider flex items-center gap-1.5">
                      <Link2 className="w-3.5 h-3.5" />
                      <span>Select Item / Shade Code *</span>
                    </label>

                    <div className="relative" ref={accItemDropdownRef}>
                      <button
                        type="button"
                        onClick={() => {
                          setIsAccItemDropdownOpen((prev) => !prev);
                          setAccItemSearch('');
                        }}
                        className="w-full px-3.5 py-2.5 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl text-left text-sm font-bold flex items-center justify-between cursor-pointer text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                      >
                        {accShadeCode && accGroupName ? (
                          <span className="flex items-center gap-2 min-w-0">
                            <span className="font-mono font-black text-blue-700 dark:text-blue-300">
                              {accShadeCode}
                            </span>
                            <span className="text-xs font-semibold text-gray-500 dark:text-gray-400 truncate">
                              ({accGroupName})
                            </span>
                          </span>
                        ) : (
                          <span className="text-gray-400 font-semibold">Select Item / Shade Code...</span>
                        )}
                        <ChevronDown className="w-4 h-4 text-gray-400 shrink-0" />
                      </button>

                      <AnimatePresence>
                        {isAccItemDropdownOpen && (
                          <motion.div
                            initial={{ opacity: 0, y: 4, scale: 0.98 }}
                            animate={{ opacity: 1, y: 0, scale: 1 }}
                            exit={{ opacity: 0, y: 4, scale: 0.98 }}
                            className="absolute left-0 right-0 top-full mt-1.5 z-50 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl shadow-2xl overflow-hidden"
                          >
                            <div className="p-2 border-b border-gray-100 dark:border-gray-800">
                              <div className="relative">
                                <Search className="w-3.5 h-3.5 text-gray-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                                <input
                                  type="text"
                                  autoFocus
                                  value={accItemSearch}
                                  onChange={(e) => setAccItemSearch(e.target.value)}
                                  placeholder="Search shade code or group..."
                                  className="w-full pl-8 pr-3 py-1.5 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg text-xs font-bold text-gray-900 dark:text-white outline-none focus:ring-1 focus:ring-blue-500"
                                />
                              </div>
                            </div>
                            <div className="max-h-60 overflow-y-auto p-1.5 space-y-0.5">
                              {accItemOptions
                                .filter((opt) => {
                                  const q = accItemSearch.trim().toLowerCase();
                                  if (!q) return true;
                                  return (
                                    opt.shade_code.toLowerCase().includes(q) ||
                                    opt.group_name.toLowerCase().includes(q)
                                  );
                                })
                                .map((opt) => {
                                  const isSelected =
                                    accShadeCode === opt.shade_code && accGroupName === opt.group_name;
                                  return (
                                    <button
                                      key={`${opt.group_name}_${opt.shade_code}`}
                                      type="button"
                                      onClick={() => {
                                        setAccShadeCode(opt.shade_code);
                                        setAccGroupName(opt.group_name);
                                        setIsAccItemDropdownOpen(false);
                                      }}
                                      className={`w-full px-3 py-2 rounded-lg text-left text-xs font-bold flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                                        isSelected
                                          ? 'bg-blue-50 dark:bg-blue-950/70 text-blue-700 dark:text-blue-300'
                                          : 'text-gray-800 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800'
                                      }`}
                                    >
                                      <span className="flex items-center gap-2 min-w-0">
                                        <span className="font-mono font-black">{opt.shade_code}</span>
                                        <span className="text-[11px] font-medium text-gray-500 dark:text-gray-400 truncate">
                                          {opt.group_name}
                                        </span>
                                      </span>
                                      <span
                                        className={`text-[9px] font-black uppercase px-1.5 py-0.5 rounded shrink-0 ${
                                          opt.product_type === 'FLOORING'
                                            ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300'
                                            : 'bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300'
                                        }`}
                                      >
                                        {opt.product_type === 'FLOORING' ? 'Flooring' : 'Panel'}
                                      </span>
                                    </button>
                                  );
                                })}
                              {accItemOptions.filter((opt) => {
                                const q = accItemSearch.trim().toLowerCase();
                                if (!q) return true;
                                return (
                                  opt.shade_code.toLowerCase().includes(q) ||
                                  opt.group_name.toLowerCase().includes(q)
                                );
                              }).length === 0 && (
                                <p className="px-3 py-4 text-center text-xs text-gray-400">
                                  No items found. Create an item in Add Item / Code first.
                                </p>
                              )}
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>

                    {/* Existing accessories quick-select pills */}
                    {accGroupName && accShadeCode && existingModeAccessories.length > 0 && (
                      <div className="pt-1">
                        <p className="text-[10px] font-bold text-gray-500 dark:text-gray-400 uppercase mb-1.5">
                          Existing in {accGroupName} ({accShadeCode} stock):
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {existingModeAccessories.map((a) => (
                            <button
                              key={a.accessory_name}
                              type="button"
                              onClick={() => {
                                setAccName(a.accessory_name);
                                setIsAccNameDropdownOpen(false);
                              }}
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer transition-colors ${
                                accName.toLowerCase() === a.accessory_name.toLowerCase()
                                  ? 'bg-blue-600 text-white border-blue-600'
                                  : 'bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 border-gray-200 dark:border-gray-700 hover:border-blue-400'
                              }`}
                            >
                              {a.accessory_name} ({a.total_pcs} pcs)
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Accessory Details Inputs */}
                  <div className="space-y-3 pt-1">
                    <div className="relative" ref={accNameDropdownRef}>
                      <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 uppercase tracking-wider mb-1.5">
                        Accessory Name <span className="text-red-500">*</span>
                      </label>
                      <div className="relative">
                        <input
                          type="text"
                          value={accName}
                          onFocus={() => setIsAccNameDropdownOpen(true)}
                          onClick={() => setIsAccNameDropdownOpen(true)}
                          onChange={(e) => {
                            setAccName(e.target.value);
                            setIsAccNameDropdownOpen(true);
                          }}
                          placeholder={
                            existingModeAccessories.length > 0
                              ? 'Select existing or type new accessory name...'
                              : 'e.g. Side Profile, Skirting, Reducer'
                          }
                          className="w-full pl-3.5 pr-9 py-2.5 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl text-sm font-bold text-gray-900 dark:text-white focus:bg-white dark:focus:bg-gray-800 focus:ring-2 focus:ring-blue-500 outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => setIsAccNameDropdownOpen((prev) => !prev)}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 cursor-pointer"
                          tabIndex={-1}
                        >
                          <ChevronDown className="w-4 h-4" />
                        </button>
                      </div>

                      <AnimatePresence>
                        {isAccNameDropdownOpen && accGroupName && accShadeCode && (
                          <motion.div
                            initial={{ opacity: 0, y: 4, scale: 0.98 }}
                            animate={{ opacity: 1, y: 0, scale: 1 }}
                            exit={{ opacity: 0, y: 4, scale: 0.98 }}
                            className="absolute left-0 right-0 top-full mt-1.5 z-50 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl shadow-2xl overflow-hidden max-h-56 overflow-y-auto p-1.5 space-y-0.5"
                          >
                            {existingModeAccessories
                              .filter((a) => {
                                const q = accName.trim().toLowerCase();
                                return !q || a.accessory_name.toLowerCase().includes(q);
                              })
                              .map((a) => (
                                <button
                                  key={a.accessory_name}
                                  type="button"
                                  onClick={() => {
                                    setAccName(a.accessory_name);
                                    setIsAccNameDropdownOpen(false);
                                  }}
                                  className={`w-full px-3 py-2 rounded-lg text-left text-xs font-bold flex items-center justify-between cursor-pointer transition-colors ${
                                    accName.toLowerCase() === a.accessory_name.toLowerCase()
                                      ? 'bg-blue-50 dark:bg-blue-950/70 text-blue-700 dark:text-blue-300'
                                      : 'text-gray-800 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800'
                                  }`}
                                >
                                  <span>{a.accessory_name}</span>
                                  <span className="text-[11px] font-mono text-gray-500 dark:text-gray-400">
                                    {a.total_pcs} pcs in {accShadeCode}
                                  </span>
                                </button>
                              ))}
                            {accName.trim() &&
                              !existingModeAccessories.some(
                                (a) => a.accessory_name.toLowerCase() === accName.trim().toLowerCase()
                              ) && (
                                <button
                                  type="button"
                                  onClick={() => setIsAccNameDropdownOpen(false)}
                                  className="w-full px-3 py-2 rounded-lg text-left text-xs font-bold text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/60 flex items-center gap-1.5 cursor-pointer"
                                >
                                  <Plus className="w-3.5 h-3.5" />
                                  <span>Add &ldquo;{accName.trim()}&rdquo; as new accessory</span>
                                </button>
                              )}
                            {existingModeAccessories.length === 0 && !accName.trim() && (
                              <p className="px-3 py-3 text-center text-xs text-gray-400">
                                No existing accessories in {accGroupName}. Type a name to create one.
                              </p>
                            )}
                          </motion.div>
                        )}
                      </AnimatePresence>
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
                          onChange={(e) =>
                            setAccQty(
                              e.target.value === ''
                                ? ''
                                : Math.max(1, parseInt(e.target.value, 10) || 1)
                            )
                          }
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
                          onChange={(e) => setAccHsn(e.target.value)}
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
                {inwardMode === 'CODE'
                  ? groupName && shadeCode
                    ? `Target: ${shadeCode} (${groupName})`
                    : 'No code selected'
                  : accGroupName && accShadeCode
                  ? `Target: ${accShadeCode} (${accGroupName}) • ${accName || 'Accessory'}`
                  : 'Select an item to link accessory'}
              </span>

              <button
                type="submit"
                disabled={
                  inwardMode === 'CODE'
                    ? !groupName || !shadeCode
                    : !accGroupName.trim() || !accShadeCode.trim() || !accName.trim() || !accQty
                }
                className="px-6 py-2.5 text-white text-sm font-bold rounded-xl shadow-md flex items-center transition-all active:scale-95 disabled:opacity-40 disabled:pointer-events-none cursor-pointer bg-blue-600 hover:bg-blue-700 shadow-blue-500/20"
              >
                <Plus className="w-4 h-4 mr-2" />
                {inwardMode === 'CODE' ? 'Add to Queue' : 'Add Accessory to Queue'}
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
                queue.map((item) => {
                  const isGroupAcc =
                    item.item_category === 'Accessory' &&
                    item.shade_code === GROUP_ACCESSORY_SHADE_CODE;

                  return (
                    <motion.div
                      key={item.id}
                      initial={{ opacity: 0, scale: 0.95 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.95 }}
                      className="relative p-3.5 bg-gray-50/80 dark:bg-gray-800/60 border border-gray-200 dark:border-gray-700/80 rounded-xl flex items-center justify-between gap-3 shadow-xs"
                    >
                      <div className="absolute -top-3.5 right-3 z-10">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider border shadow-2xs ${
                            item.item_category === 'Flooring'
                              ? 'bg-amber-50 dark:bg-amber-950 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                              : item.item_category === 'Panel'
                              ? 'bg-blue-50 dark:bg-blue-950 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800'
                              : item.item_category === 'L-Profile'
                              ? 'bg-purple-50 dark:bg-purple-950 text-purple-700 dark:text-purple-300 border-purple-200 dark:border-purple-800'
                              : item.item_category === 'U-Profile'
                              ? 'bg-sky-50 dark:bg-sky-950 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-800'
                              : 'bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800'
                          }`}
                        >
                          {item.item_category === 'Accessory' && item.accessory_name
                            ? item.accessory_name
                            : item.item_category}
                        </span>
                      </div>

                      <div className="space-y-1 min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-[11px] font-black text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                            {isGroupAcc ? 'SCOPE:' : 'CODE:'}
                          </span>
                          <span className="font-mono font-black text-sm text-gray-950 dark:text-white">
                            {isGroupAcc ? 'Group-Wide' : item.shade_code}
                          </span>
                          {item.boxes_count && item.pcs_per_box && item.pcs_per_box > 1 && (
                            <span className="text-[10px] font-bold text-amber-700 dark:text-amber-300 bg-amber-100/80 dark:bg-amber-900/40 px-1.5 py-0.5 rounded">
                              {item.boxes_count} Box × {item.pcs_per_box}
                            </span>
                          )}
                          {item.item_category === 'Accessory' && (
                            <span className="inline-flex items-center gap-1 text-[9px] font-black uppercase text-indigo-700 dark:text-indigo-300 bg-indigo-100/80 dark:bg-indigo-900/40 px-1.5 py-0.5 rounded border border-indigo-200 dark:border-indigo-800">
                              <Link2 className="w-2.5 h-2.5" /> {isGroupAcc ? 'Group Shared' : 'Item Linked'}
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

                      <div className="flex items-center space-x-3 shrink-0 pt-1">
                        <span className="font-mono font-black text-sm sm:text-base text-emerald-600 dark:text-emerald-400">
                          +{item.quantity}{' '}
                          <span className="text-xs font-bold text-emerald-600/80 dark:text-emerald-400/80">
                            pcs
                          </span>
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
                  );
                })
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
