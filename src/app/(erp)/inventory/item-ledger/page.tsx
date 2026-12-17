'use client';

import React, { useState, useEffect, useMemo, useRef, Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  Package,
  Search,
  Layers,
  Truck,
  Building2,
  Calendar,
  Filter,
  ArrowUpDown,
  Download,
  FileSpreadsheet,
  Printer,
  ChevronRight,
  ExternalLink,
  Loader2,
  X,
  Check,
  CheckCircle2,
  Boxes,
  TrendingUp,
  FileText,
  Phone,
  RefreshCw,
  Clock,
  ArrowLeft,
  User,
  CreditCard,
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { format } from 'date-fns';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  getItemListForLedger,
  getItemLedgerData,
  type ItemLedgerResult,
  type ItemSelectorOption,
  type ItemDispatchRecord,
  type ItemBuyerSummary,
} from '@/app/actions/itemLedger';
import DocumentDownloadMenu from '@/components/shared/DocumentDownloadMenu';

function ItemLedgerContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const urlShade = searchParams.get('shade') || '';
  const urlGroup = searchParams.get('group') || '';
  const urlItemId = searchParams.get('itemId') || '';

  const [catalog, setCatalog] = useState<ItemSelectorOption[]>([]);
  const [loadingCatalog, setLoadingCatalog] = useState(true);

  // Selected item state
  const [selectedShade, setSelectedShade] = useState<string>(urlShade);
  const [selectedGroup, setSelectedGroup] = useState<string>(urlGroup);
  const [selectedItemId, setSelectedItemId] = useState<string>(urlItemId);
  const [catalogSearchTerm, setCatalogSearchTerm] = useState<string>('');

  // Ledger Data State
  const [ledgerData, setLedgerData] = useState<ItemLedgerResult | null>(null);
  const [isLoadingLedger, setIsLoadingLedger] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Active Tab: 'dispatches' (Chronological Ledger) vs 'buyers' (Party Summary)
  const [activeTab, setActiveTab] = useState<'dispatches' | 'buyers'>('dispatches');

  // Filter Popover & Search State
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const filterRef = useRef<HTMLDivElement>(null);
  const [partyFilter, setPartyFilter] = useState<string>('ALL');
  const [docTypeFilter, setDocTypeFilter] = useState<'ALL' | 'CHALLAN' | 'INVOICE'>('ALL');
  const [dateFilter, setDateFilter] = useState<'ALL' | 'TODAY' | '7DAYS' | 'MONTH' | 'LAST_MONTH'>('ALL');
  const [tableSearch, setTableSearch] = useState<string>('');
  const [sortOrder, setSortOrder] = useState<'NEWEST' | 'OLDEST' | 'QTY_HIGH' | 'AMOUNT_HIGH'>('NEWEST');

  const activeFiltersCount =
    (partyFilter !== 'ALL' ? 1 : 0) +
    (docTypeFilter !== 'ALL' ? 1 : 0) +
    (dateFilter !== 'ALL' ? 1 : 0) +
    (sortOrder !== 'NEWEST' ? 1 : 0);

  // 1. Load entire catalog list for dropdown & sync URL params
  useEffect(() => {
    setSelectedShade(urlShade);
    setSelectedGroup(urlGroup);
    setSelectedItemId(urlItemId);

    getItemListForLedger()
      .then((items) => {
        setCatalog(items);
      })
      .catch((err) => console.error('Failed to load item catalog:', err))
      .finally(() => setLoadingCatalog(false));
  }, [urlShade, urlGroup, urlItemId]);

  // Click outside to close filter popover
  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (filterRef.current && !filterRef.current.contains(e.target as Node)) {
        setIsFilterOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  // 2. Fetch Ledger whenever selectedShade or selectedItemId changes
  useEffect(() => {
    if (!selectedShade && !selectedItemId) {
      setLedgerData(null);
      return;
    }
    fetchItemLedger();
  }, [selectedShade, selectedGroup, selectedItemId]);

  const fetchItemLedger = async () => {
    setIsLoadingLedger(true);
    setErrorMessage(null);
    try {
      const res = await getItemLedgerData({
        shade_code: selectedShade || undefined,
        group_name: selectedGroup || undefined,
        itemId: selectedItemId || undefined,
      });
      setLedgerData(res);
    } catch (err: any) {
      setErrorMessage(err.message || 'Failed to load item movement ledger');
    } finally {
      setIsLoadingLedger(false);
    }
  };

  const handleSelectItem = (item: ItemSelectorOption) => {
    setSelectedShade(item.shade_code);
    setSelectedGroup(item.group_name);
    setSelectedItemId(item.id);
    router.replace(`/inventory/item-ledger?shade=${encodeURIComponent(item.shade_code)}&group=${encodeURIComponent(item.group_name)}`);
  };

  const handleDeselectItem = () => {
    setSelectedShade('');
    setSelectedGroup('');
    setSelectedItemId('');
    setCatalogSearchTerm('');
    router.replace('/inventory/item-ledger');
  };

  // Filter catalog in sidebar
  const filteredCatalog = useMemo(() => {
    if (!catalogSearchTerm.trim()) return catalog;
    const q = catalogSearchTerm.toLowerCase().trim();
    return catalog.filter(
      (item) =>
        item.shade_code.toLowerCase().includes(q) ||
        item.group_name.toLowerCase().includes(q) ||
        item.item_category.toLowerCase().includes(q)
    );
  }, [catalog, catalogSearchTerm]);

  // Dispatches filtered & sorted
  const displayedDispatches = useMemo(() => {
    if (!ledgerData) return [];
    let list = [...ledgerData.dispatches];

    // Filter by Party
    if (partyFilter !== 'ALL') {
      list = list.filter((d) => d.party_id === partyFilter);
    }

    // Filter by Document Type
    if (docTypeFilter !== 'ALL') {
      if (docTypeFilter === 'CHALLAN') {
        list = list.filter((d) => !d.invoice_id);
      } else if (docTypeFilter === 'INVOICE') {
        list = list.filter((d) => !!d.invoice_id);
      }
    }

    // Filter by Date
    if (dateFilter !== 'ALL') {
      const now = new Date();
      list = list.filter((d) => {
        const itemDate = new Date(d.date);
        const diffDays = (now.getTime() - itemDate.getTime()) / (1000 * 3600 * 24);
        if (dateFilter === 'TODAY') {
          return format(now, 'yyyy-MM-dd') === format(itemDate, 'yyyy-MM-dd');
        } else if (dateFilter === '7DAYS') {
          return diffDays <= 7 && diffDays >= 0;
        } else if (dateFilter === 'MONTH') {
          return diffDays <= 30 && diffDays >= 0;
        } else if (dateFilter === 'LAST_MONTH') {
          return diffDays <= 60 && diffDays > 30;
        }
        return true;
      });
    }

    // Filter by Table Search
    if (tableSearch.trim()) {
      const q = tableSearch.toLowerCase().trim();
      list = list.filter(
        (d) =>
          d.party_name.toLowerCase().includes(q) ||
          d.challan_number.toString().includes(q) ||
          (d.invoice_no && d.invoice_no.toLowerCase().includes(q)) ||
          (d.vehicle_no && d.vehicle_no.toLowerCase().includes(q)) ||
          (d.ship_to_address && d.ship_to_address.toLowerCase().includes(q))
      );
    }

    // Sort
    list.sort((a, b) => {
      const dateA = new Date(a.date).getTime();
      const dateB = new Date(b.date).getTime();
      if (sortOrder === 'NEWEST') return dateB - dateA;
      if (sortOrder === 'OLDEST') return dateA - dateB;
      if (sortOrder === 'QTY_HIGH') return b.quantity - a.quantity;
      if (sortOrder === 'AMOUNT_HIGH') return b.total_amount - a.total_amount;
      return 0;
    });

    return list;
  }, [ledgerData, partyFilter, docTypeFilter, dateFilter, tableSearch, sortOrder]);

  // Export to CSV
  const handleExportCSV = () => {
    if (!ledgerData || displayedDispatches.length === 0) return;
    const headers = [
      'Date',
      'Party Name',
      'Challan No',
      'Invoice No',
      'Quantity',
      'Unit Rate',
      'Total Amount',
      'Vehicle No',
      'Ship To Address',
    ];

    const rows = displayedDispatches.map((d) => [
      format(new Date(d.date), 'dd/MM/yyyy'),
      d.party_name,
      `CH-${d.challan_number.toString().padStart(4, '0')}`,
      d.invoice_no || 'Challan Only',
      `${d.quantity} ${d.unit}`,
      d.price_per_unit.toFixed(2),
      d.total_amount.toFixed(2),
      d.vehicle_no || '',
      `"${(d.ship_to_address || '').replace(/"/g, '""')}"`,
    ]);

    const csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `Item_Ledger_${ledgerData.item?.shade_code || 'Export'}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Export to PDF
  const handleExportPDF = () => {
    if (!ledgerData || displayedDispatches.length === 0) return;
    const doc = new jsPDF('p', 'mm', 'a4');

    doc.setFontSize(16);
    doc.text(`Item Movement Ledger: ${ledgerData.item?.shade_code || ''}`, 14, 18);

    doc.setFontSize(10);
    doc.setTextColor(100);
    doc.text(
      `Group: ${ledgerData.item?.group_name || ''} • Current Stock: ${ledgerData.current_stock} pcs • Total Dispatched: ${ledgerData.total_dispatched_qty} pcs`,
      14,
      25
    );
    doc.text(`Generated on: ${format(new Date(), 'dd MMMM yyyy, hh:mm a')}`, 14, 31);

    const tableRows = displayedDispatches.map((d) => [
      format(new Date(d.date), 'dd/MM/yyyy'),
      d.party_name,
      `CH-${d.challan_number.toString().padStart(4, '0')}`,
      d.invoice_no || 'Challan Only',
      `${d.quantity} pcs`,
      `INR ${d.price_per_unit.toFixed(2)}`,
      `INR ${d.total_amount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`,
    ]);

    autoTable(doc, {
      startY: 36,
      head: [['Date', 'Party Name', 'Challan', 'Invoice', 'Quantity', 'Rate', 'Total Value']],
      body: tableRows,
      theme: 'grid',
      headStyles: { fillColor: [30, 41, 59] },
      styles: { fontSize: 8 },
    });

    doc.save(`Item_Ledger_${ledgerData.item?.shade_code || 'Export'}.pdf`);
  };

  const selectedItemOption = catalog.find(
    (c) => c.shade_code === selectedShade && (!selectedGroup || c.group_name === selectedGroup)
  );

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-[#06090e] p-3 sm:p-5 lg:p-6 font-sans">
      <div className="max-w-[1600px] mx-auto space-y-4">

        {/* ── Page Header ────────────────────────────────────── */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-500/10 text-blue-500 flex items-center justify-center shrink-0">
              <Package className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-black tracking-tight text-gray-900 dark:text-white leading-tight">
                Item Movement Ledger
              </h1>
            </div>
          </div>
        </div>

        {/* ── 2-Column Master-Detail Layout ────────────────── */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">

          {/* ── LEFT COLUMN: Product Selection Sidebar (Tab) ── */}
          <div className="lg:col-span-4 xl:col-span-3 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-2xl shadow-2xs overflow-hidden lg:sticky lg:top-[74px] lg:h-[calc(100vh-168px)] flex flex-col self-start">

            {selectedShade && (ledgerData?.item || selectedItemOption) ? (
              /* Dedicated Item Profile Card (Replaces list upon selection) */
              <div className="h-full flex flex-col justify-between p-4 overflow-y-auto">
                <div>
                  {/* Top Bar with Cancel / Deselect Button */}
                  <div className="flex items-center justify-between pb-3 border-b border-gray-100 dark:border-gray-800">
                    <span className="text-[10.5px] font-bold uppercase tracking-wider text-gray-400">
                      Product Profile
                    </span>
                    <button
                      type="button"
                      onClick={handleDeselectItem}
                      className="p-1.5 rounded-xl text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors cursor-pointer"
                      title="Choose another product"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Centered Avatar Icon & Item Info */}
                  <div className="flex flex-col items-center text-center pt-5 pb-4">
                    <div className="w-16 h-16 rounded-2xl bg-gradient-to-tr from-blue-600 to-indigo-600 text-white flex items-center justify-center shadow-lg shadow-blue-500/20 mb-3 ring-4 ring-blue-50 dark:ring-blue-950/60">
                      <Package className="w-8 h-8" />
                    </div>
                    <h3 className="text-xl font-black font-mono text-gray-900 dark:text-white leading-tight px-1">
                      {ledgerData?.item?.shade_code || selectedShade}
                    </h3>
                    <p className="text-xs font-bold text-gray-600 dark:text-gray-300 mt-1">
                      {ledgerData?.item?.group_name || selectedGroup}
                    </p>
                    {(ledgerData?.item?.item_category || selectedItemOption?.item_category) && (
                      <span className="mt-2 inline-flex items-center text-[10.5px] font-bold px-2.5 py-0.5 rounded-full bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800/80">
                        {ledgerData?.item?.item_category || selectedItemOption?.item_category}
                      </span>
                    )}
                  </div>

                  {/* Item Specs & Stock Details */}
                  <div className="space-y-2.5 pt-2">
                    <div className="p-3 bg-gray-50/80 dark:bg-gray-800/40 rounded-xl border border-gray-100 dark:border-gray-800/80">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400 mb-0.5">Godown Stock</p>
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-mono font-black text-gray-900 dark:text-white">
                          {(ledgerData?.current_stock ?? selectedItemOption?.total_pcs ?? 0).toLocaleString('en-IN')} pcs
                        </span>
                        <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60 px-2 py-0.5 rounded-full border border-emerald-200/60 dark:border-emerald-800/60">
                          Ready in Godown
                        </span>
                      </div>
                    </div>

                    {ledgerData?.item?.hsn_code && (
                      <div className="p-3 bg-gray-50/80 dark:bg-gray-800/40 rounded-xl border border-gray-100 dark:border-gray-800/80">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400 mb-0.5">HSN / SAC Code</p>
                        <p className="text-xs font-mono font-bold text-gray-800 dark:text-gray-200">
                          {ledgerData.item.hsn_code}
                        </p>
                      </div>
                    )}

                    {(ledgerData?.item?.accessory_name || selectedItemOption?.accessory_name) && (
                      <div className="p-3 bg-gray-50/80 dark:bg-gray-800/40 rounded-xl border border-gray-100 dark:border-gray-800/80">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400 mb-0.5">Accessory / Profile</p>
                        <p className="text-xs font-semibold text-gray-700 dark:text-gray-300">
                          {ledgerData?.item?.accessory_name || selectedItemOption?.accessory_name}
                        </p>
                      </div>
                    )}
                  </div>
                </div>

                {/* Bottom Action: Switch Item */}
                <div className="pt-4 border-t border-gray-100 dark:border-gray-800 mt-4">
                  <button
                    type="button"
                    onClick={handleDeselectItem}
                    className="w-full py-2.5 px-3 bg-gray-100 hover:bg-gray-200 dark:bg-gray-800 dark:hover:bg-gray-750 text-gray-700 dark:text-gray-200 text-xs font-bold rounded-xl transition-all cursor-pointer text-center flex items-center justify-center gap-1.5"
                  >
                    <ArrowUpDown className="w-3.5 h-3.5" />
                    <span>Change Product</span>
                  </button>
                </div>
              </div>
            ) : (
              /* Directory View: Header, Search Bar & Scrollable Item List */
              <>
                {/* Sidebar Header */}
                <div className="p-3.5 border-b border-gray-100 dark:border-gray-800 flex items-center justify-between bg-gray-50/50 dark:bg-gray-800/30">
                  <div className="flex items-center gap-2">
                    <Package className="w-4 h-4 text-blue-500" />
                    <span className="text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-gray-300">
                      Products
                    </span>
                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-gray-200 dark:bg-gray-800 text-gray-700 dark:text-gray-300">
                      {filteredCatalog.length}
                    </span>
                  </div>
                </div>

                {/* Search Input Bar */}
                <div className="p-2.5 border-b border-gray-100 dark:border-gray-800">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={catalogSearchTerm}
                      onChange={(e) => setCatalogSearchTerm(e.target.value)}
                      placeholder="Search shade, group, category..."
                      className="w-full pl-10 pr-8 py-2 bg-gray-50 dark:bg-gray-800/80 border border-gray-200 dark:border-gray-700 rounded-xl text-xs font-medium text-gray-900 dark:text-white placeholder:text-gray-400 focus:outline-none focus:ring-1 focus:ring-blue-500 transition-all"
                    />
                    {catalogSearchTerm && (
                      <button
                        type="button"
                        onClick={() => setCatalogSearchTerm('')}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Catalog List */}
                <div className="overflow-y-auto divide-y divide-gray-100 dark:divide-gray-800/60 p-1.5 space-y-0.5 flex-1">
                  {loadingCatalog ? (
                    <div className="p-8 text-center text-xs text-gray-400 flex items-center justify-center gap-2">
                      <Loader2 className="w-4 h-4 animate-spin text-blue-500" />
                      <span>Loading products catalog...</span>
                    </div>
                  ) : filteredCatalog.length === 0 ? (
                    <div className="p-8 text-center text-xs text-gray-400">
                      No products found matching &quot;{catalogSearchTerm}&quot;
                    </div>
                  ) : (
                    filteredCatalog.map((item) => {
                      const isSelected = selectedShade === item.shade_code && selectedGroup === item.group_name;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleSelectItem(item)}
                          className={`w-full text-left p-2.5 rounded-xl transition-all cursor-pointer flex flex-col justify-between gap-1.5 ${
                            isSelected
                              ? 'bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 text-blue-900 dark:text-white shadow-2xs'
                              : 'hover:bg-gray-50 dark:hover:bg-gray-800/60 border border-transparent text-gray-800 dark:text-gray-200'
                          }`}
                        >
                          {/* Top Row: Category + Shade Code + Name */}
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200/70 dark:border-blue-800/60 uppercase tracking-wider shrink-0">
                              {item.item_category || 'Panel'}
                            </span>
                            <span className="font-mono font-black text-xs text-gray-900 dark:text-white truncate">
                              {item.shade_code}
                            </span>
                            {item.accessory_name && (
                              <span className="text-[11px] font-medium text-gray-500 dark:text-gray-400 truncate">
                                {item.accessory_name}
                              </span>
                            )}
                          </div>

                          {/* Bottom Row: Group Name right side niche */}
                          <div className="flex justify-end w-full">
                            <span className="text-[10px] font-semibold text-gray-400 dark:text-gray-500 truncate text-right">
                              {item.group_name}
                            </span>
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              </>
            )}

          </div>

          {/* ── RIGHT COLUMN: Main Item Movement Dashboard ───── */}
          <div className="lg:col-span-8 xl:col-span-9">
            {!selectedShade ? (
              <div className="bg-white dark:bg-gray-900/60 border border-gray-200 dark:border-gray-800 rounded-2xl p-12 text-center space-y-3">
                <div className="w-14 h-14 rounded-2xl bg-blue-500/10 text-blue-500 flex items-center justify-center mx-auto">
                  <Package className="w-7 h-7" />
                </div>
                <h3 className="text-base font-bold text-gray-900 dark:text-white">
                  No Product Selected
                </h3>
                <p className="text-xs text-gray-500 dark:text-gray-400 max-w-sm mx-auto">
                  Select a product shade from the left sidebar to inspect its movement ledger, dispatch history, and customer breakdown.
                </p>
              </div>
            ) : isLoadingLedger ? (
              <div className="bg-white dark:bg-gray-900/60 border border-gray-200 dark:border-gray-800 rounded-2xl p-16 text-center text-gray-400 space-y-3">
                <Loader2 className="w-8 h-8 animate-spin text-blue-500 mx-auto" />
                <p className="text-xs font-bold uppercase tracking-wider text-gray-500">
                  Loading Item Ledger Details...
                </p>
              </div>
            ) : ledgerData ? (
              <div className="bg-white dark:bg-gray-900/60 backdrop-blur-xl border border-gray-200 dark:border-gray-800 rounded-2xl p-4 sm:p-5 space-y-4 shadow-2xs">

                {/* 1. Header Inside Right Box */}
                <div className="flex items-center justify-between gap-3 pb-3 border-b border-gray-100 dark:border-gray-800">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="font-mono text-base sm:text-lg font-black px-2.5 py-0.5 rounded-lg bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800 shrink-0">
                      {ledgerData.item?.shade_code || selectedShade}
                    </span>
                    <h2 className="text-base sm:text-lg font-black text-gray-900 dark:text-white tracking-tight truncate">
                      {ledgerData.item?.group_name || selectedGroup}
                    </h2>
                    {ledgerData.item?.item_category && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 shrink-0">
                        {ledgerData.item.item_category}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={handleExportCSV}
                      className="px-3 py-1.5 bg-gray-50 dark:bg-gray-800 hover:bg-gray-100 dark:hover:bg-gray-750 border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-200 text-xs font-bold rounded-xl transition-all flex items-center gap-1.5 shadow-2xs cursor-pointer"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Export CSV</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleExportPDF}
                      className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl transition-all flex items-center gap-1.5 shadow-2xs cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Download PDF</span>
                    </button>
                    <button
                      type="button"
                      onClick={fetchItemLedger}
                      title="Refresh Ledger"
                      className="p-2 bg-gray-50 dark:bg-gray-800 hover:bg-gray-100 dark:hover:bg-gray-750 border border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300 rounded-xl transition-all cursor-pointer"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${isLoadingLedger ? 'animate-spin' : ''}`} />
                    </button>
                  </div>
                </div>

                {/* 2. Compact Metric Boxes */}
                <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5 sm:gap-4">
                  {/* Godown Stock */}
                  <div className="bg-gray-50/70 dark:bg-gray-800/40 rounded-xl p-2.5 sm:p-3.5 border border-gray-100 dark:border-gray-800/80">
                    <p className="text-[10px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                      Godown Stock (Available)
                    </p>
                    <p className="text-base sm:text-xl font-black font-mono text-gray-900 dark:text-white mt-0.5">
                      {ledgerData.current_stock.toLocaleString('en-IN')} <span className="text-xs font-normal text-gray-400">pcs</span>
                    </p>
                    <p className="text-[10px] sm:text-[10.5px] text-gray-400 mt-0.5">Physical count ready</p>
                  </div>

                  {/* Total Dispatched Qty */}
                  <div className="bg-blue-50/40 dark:bg-blue-950/20 rounded-xl p-2.5 sm:p-3.5 border border-blue-100 dark:border-blue-900/40">
                    <p className="text-[10px] font-bold text-blue-700 dark:text-blue-300 uppercase tracking-wider">
                      Total Dispatched (All-Time)
                    </p>
                    <p className="text-base sm:text-xl font-black font-mono text-blue-700 dark:text-blue-300 mt-0.5">
                      {ledgerData.total_dispatched_qty.toLocaleString('en-IN')} <span className="text-xs font-normal opacity-70">pcs</span>
                    </p>
                    <p className="text-[10px] sm:text-[10.5px] text-blue-500 mt-0.5">In {ledgerData.total_challans_count} challans</p>
                  </div>

                  {/* Total Dispatched Value */}
                  <div className="bg-emerald-50/40 dark:bg-emerald-950/20 rounded-xl p-2.5 sm:p-3.5 border border-emerald-100 dark:border-emerald-900/40">
                    <p className="text-[10px] font-bold text-emerald-700 dark:text-emerald-300 uppercase tracking-wider">
                      Total Dispatched Value
                    </p>
                    <p className="text-base sm:text-xl font-black font-mono text-emerald-700 dark:text-emerald-300 mt-0.5 truncate">
                      ₹ {ledgerData.total_dispatched_amount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                    </p>
                    <p className="text-[10px] sm:text-[10.5px] text-emerald-500 mt-0.5">Revenue generated</p>
                  </div>

                  {/* Parties / Buyers Count */}
                  <div className="bg-purple-50/40 dark:bg-purple-950/20 rounded-xl p-2.5 sm:p-3.5 border border-purple-100 dark:border-purple-900/40">
                    <p className="text-[10px] font-bold text-purple-700 dark:text-purple-300 uppercase tracking-wider">
                      Parties / Buyers
                    </p>
                    <p className="text-base sm:text-xl font-black font-mono text-purple-700 dark:text-purple-300 mt-0.5">
                      {ledgerData.total_buyers_count} <span className="text-xs font-normal opacity-70">parties</span>
                    </p>
                    <p className="text-[10px] sm:text-[10.5px] text-purple-500 mt-0.5">Purchased this shade</p>
                  </div>
                </div>

                {/* 3. Main Switcher Tabs */}
                <div className="flex items-center gap-1 p-1 bg-gray-100 dark:bg-gray-800/80 rounded-xl text-xs font-bold w-fit">
                  <button
                    type="button"
                    onClick={() => setActiveTab('dispatches')}
                    className={`px-3 py-1.5 rounded-lg transition-all flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                      activeTab === 'dispatches'
                        ? 'bg-white dark:bg-gray-700 text-gray-900 dark:text-white shadow-2xs'
                        : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white'
                    }`}
                  >
                    <Truck className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                    <span>Dispatches Feed ({displayedDispatches.length})</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveTab('buyers')}
                    className={`px-3 py-1.5 rounded-lg transition-all flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                      activeTab === 'buyers'
                        ? 'bg-white dark:bg-gray-700 text-gray-900 dark:text-white shadow-2xs'
                        : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white'
                    }`}
                  >
                    <Building2 className="w-3.5 h-3.5 text-purple-500 shrink-0" />
                    <span>Party-wise Summary ({ledgerData.buyers_summary.length})</span>
                  </button>
                </div>

                {/* ── TAB 1: DISPATCHES FEED ───────────────────────── */}
                {activeTab === 'dispatches' && (
                  <div className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 shadow-2xs">
                    <div className="px-4 py-3.5 border-b border-gray-100 dark:border-gray-800 bg-gray-50/70 dark:bg-gray-800/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3 relative z-30 rounded-t-2xl">
                      <div>
                        <h3 className="text-sm font-black text-gray-900 dark:text-white flex items-center gap-2">
                          <Truck className="w-4 h-4 text-blue-500" />
                          <span>Dispatches Feed</span>
                        </h3>
                      </div>

                      {/* Right Controls: Search + Filter Popover */}
                      <div className="flex items-center gap-2">
                        {/* Search input */}
                        <div className="relative">
                          <Search className="w-3.5 h-3.5 text-gray-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <input
                            type="text"
                            value={tableSearch}
                            onChange={(e) => setTableSearch(e.target.value)}
                            placeholder="Search party, challan..."
                            className="pl-8 pr-7 py-1.5 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl text-xs font-medium text-gray-900 dark:text-white placeholder:text-gray-400 focus:outline-none focus:ring-1 focus:ring-blue-500 w-44 sm:w-56"
                          />
                          {tableSearch && (
                            <button
                              type="button"
                              onClick={() => setTableSearch('')}
                              className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 cursor-pointer"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          )}
                        </div>

                        {/* Filter Popover Button */}
                        <div className="relative shrink-0" ref={filterRef}>
                          <button
                            type="button"
                            onClick={() => setIsFilterOpen(!isFilterOpen)}
                            className={`px-3 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer shadow-2xs ${
                              isFilterOpen || activeFiltersCount > 0
                                ? 'bg-blue-600 text-white border-blue-600 shadow-blue-500/20'
                                : 'bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-700'
                            }`}
                          >
                            <Filter className="w-3.5 h-3.5" />
                            <span>Filters</span>
                            {activeFiltersCount > 0 && (
                              <span className="w-4 h-4 rounded-full bg-white text-blue-600 text-[10px] font-black flex items-center justify-center">
                                {activeFiltersCount}
                              </span>
                            )}
                          </button>

                          {/* Filter Popover Dropdown */}
                          <AnimatePresence>
                            {isFilterOpen && (
                              <motion.div
                                initial={{ opacity: 0, y: 6, scale: 0.96 }}
                                animate={{ opacity: 1, y: 0, scale: 1 }}
                                exit={{ opacity: 0, y: 6, scale: 0.96 }}
                                transition={{ duration: 0.14 }}
                                className="absolute right-0 mt-2 w-[calc(100vw-2.5rem)] sm:w-80 max-w-sm bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-2xl shadow-2xl p-4 z-50 backdrop-blur-xl space-y-4 max-h-[80vh] overflow-y-auto"
                              >
                                {/* Popover Header */}
                                <div className="flex items-center justify-between border-b border-gray-100 dark:border-gray-800 pb-2.5">
                                  <div className="flex items-center gap-2">
                                    <Filter className="w-4 h-4 text-blue-500" />
                                    <h4 className="text-xs font-black text-gray-900 dark:text-white uppercase tracking-wider">
                                      Filter Dispatches
                                    </h4>
                                    {activeFiltersCount > 0 && (
                                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-blue-100 dark:bg-blue-900/60 text-blue-700 dark:text-blue-300">
                                        {activeFiltersCount} Active
                                      </span>
                                    )}
                                  </div>
                                  {activeFiltersCount > 0 && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setPartyFilter('ALL');
                                        setDocTypeFilter('ALL');
                                        setDateFilter('ALL');
                                        setSortOrder('NEWEST');
                                      }}
                                      className="text-[11px] font-bold text-red-500 hover:text-red-700 flex items-center gap-1 cursor-pointer"
                                    >
                                      <X className="w-3 h-3" />
                                      <span>Reset All</span>
                                    </button>
                                  )}
                                </div>

                                {/* 1. Buyer Party */}
                                {ledgerData.buyers_summary.length > 0 && (
                                  <div>
                                    <label className="text-[11px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
                                      <Building2 className="w-3 h-3 text-blue-500" />
                                      <span>Buyer / Customer</span>
                                    </label>
                                    <select
                                      value={partyFilter}
                                      onChange={(e) => setPartyFilter(e.target.value)}
                                      className="w-full px-3 py-2 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl text-xs font-bold text-gray-900 dark:text-white focus:outline-none cursor-pointer"
                                    >
                                      <option value="ALL">All Parties ({ledgerData.buyers_summary.length})</option>
                                      {ledgerData.buyers_summary.map((b) => (
                                        <option key={b.party_id} value={b.party_id}>
                                          {b.party_name} ({b.total_qty} pcs)
                                        </option>
                                      ))}
                                    </select>
                                  </div>
                                )}

                                {/* 2. Document Type */}
                                <div>
                                  <label className="text-[11px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
                                    <CheckCircle2 className="w-3 h-3 text-blue-500" />
                                    <span>Document Type</span>
                                  </label>
                                  <div className="grid grid-cols-3 gap-1.5">
                                    {[
                                      { id: 'ALL', label: 'All' },
                                      { id: 'CHALLAN', label: 'Challans' },
                                      { id: 'INVOICE', label: 'Invoices' },
                                    ].map((t) => (
                                      <button
                                        key={t.id}
                                        type="button"
                                        onClick={() => setDocTypeFilter(t.id as any)}
                                        className={`py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer text-center ${
                                          docTypeFilter === t.id
                                            ? 'bg-blue-600 text-white shadow-2xs'
                                            : 'bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-750'
                                        }`}
                                      >
                                        {t.label}
                                      </button>
                                    ))}
                                  </div>
                                </div>

                                {/* 3. Date Range */}
                                <div>
                                  <label className="text-[11px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
                                    <Calendar className="w-3 h-3 text-blue-500" />
                                    <span>Date Range</span>
                                  </label>
                                  <div className="grid grid-cols-2 gap-1.5">
                                    {[
                                      { id: 'ALL', label: 'All Time' },
                                      { id: 'TODAY', label: 'Today' },
                                      { id: '7DAYS', label: 'Last 7 Days' },
                                      { id: 'MONTH', label: 'Last 30 Days' },
                                    ].map((d) => (
                                      <button
                                        key={d.id}
                                        type="button"
                                        onClick={() => setDateFilter(d.id as any)}
                                        className={`py-1.5 px-2 rounded-lg text-xs font-bold transition-all cursor-pointer text-center ${
                                          dateFilter === d.id
                                            ? 'bg-gray-900 dark:bg-gray-100 text-white dark:text-gray-900 shadow-2xs'
                                            : 'bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700'
                                        }`}
                                      >
                                        {d.label}
                                      </button>
                                    ))}
                                  </div>
                                </div>

                                {/* 4. Sort Order */}
                                <div>
                                  <label className="text-[11px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
                                    <ArrowUpDown className="w-3 h-3 text-blue-500" />
                                    <span>Sort By</span>
                                  </label>
                                  <div className="grid grid-cols-2 gap-1.5">
                                    {[
                                      { id: 'NEWEST', label: '⚡ Newest First' },
                                      { id: 'OLDEST', label: '⏳ Oldest First' },
                                      { id: 'QTY_HIGH', label: '📦 Qty: High' },
                                      { id: 'AMOUNT_HIGH', label: '💰 Amount: High' },
                                    ].map((s) => (
                                      <button
                                        key={s.id}
                                        type="button"
                                        onClick={() => setSortOrder(s.id as any)}
                                        className={`py-1.5 px-2 rounded-lg text-xs font-bold transition-all cursor-pointer text-left flex items-center justify-between border ${
                                          sortOrder === s.id
                                            ? 'bg-blue-50 dark:bg-blue-950/60 border-blue-500 text-blue-700 dark:text-blue-300'
                                            : 'bg-gray-50 dark:bg-gray-800/80 border-gray-200 dark:border-gray-700/80 text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-750'
                                        }`}
                                      >
                                        <span className="truncate">{s.label}</span>
                                        {sortOrder === s.id && (
                                          <Check className="w-3 h-3 text-blue-600 shrink-0 ml-1" />
                                        )}
                                      </button>
                                    ))}
                                  </div>
                                </div>

                                {/* Apply & Close */}
                                <button
                                  type="button"
                                  onClick={() => setIsFilterOpen(false)}
                                  className="w-full py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition-all cursor-pointer shadow-2xs"
                                >
                                  Apply & Close
                                </button>
                              </motion.div>
                            )}
                          </AnimatePresence>
                        </div>
                      </div>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-gray-50/80 dark:bg-gray-800/60 border-b border-gray-200 dark:border-gray-800 text-[11px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                            <th className="py-3 px-4 pl-5">Date</th>
                            <th className="py-3 px-4">Party / Customer</th>
                            <th className="py-3 px-4">Challan No.</th>
                            <th className="py-3 px-4">Invoice Ref</th>
                            <th className="py-3 px-4 text-right">Quantity</th>
                            <th className="py-3 px-4 text-right">Unit Rate (₹)</th>
                            <th className="py-3 px-4 text-right">Total Amount (₹)</th>
                            <th className="py-3 px-4 pr-5 text-right">Action</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100 dark:divide-gray-800/60">
                          {displayedDispatches.length === 0 ? (
                            <tr>
                              <td colSpan={8} className="py-12 text-center text-gray-400">
                                No dispatch records found matching the selected filter.
                              </td>
                            </tr>
                          ) : (
                            displayedDispatches.map((d) => (
                              <tr
                                key={d.id}
                                className="hover:bg-blue-50/40 dark:hover:bg-gray-800/40 transition-colors"
                              >
                                {/* Date */}
                                <td className="py-3 px-4 pl-5 text-gray-600 dark:text-gray-300 font-medium whitespace-nowrap">
                                  {format(new Date(d.date), 'dd MMM yyyy')}
                                </td>

                                {/* Party Name (Clickable Link to Party Ledger) */}
                                <td className="py-3 px-4 font-bold text-gray-900 dark:text-white">
                                  <Link
                                    href={`/sales/ledger?partyId=${d.party_id}`}
                                    className="text-blue-600 dark:text-blue-400 hover:underline inline-flex items-center gap-1 group"
                                    title="Open this Party's Ledger"
                                  >
                                    <span>{d.party_name}</span>
                                    <ExternalLink className="w-3 h-3 opacity-0 group-hover:opacity-100 transition-opacity" />
                                  </Link>
                                  {d.party_phone && (
                                    <p className="text-[10px] text-gray-400 font-normal">📞 {d.party_phone}</p>
                                  )}
                                </td>

                                {/* Challan No. */}
                                <td className="py-3 px-4 whitespace-nowrap">
                                  <span className="font-mono font-bold px-2 py-0.5 rounded bg-blue-50 dark:bg-blue-900/30 text-blue-800 dark:text-blue-200 border border-blue-200 dark:border-blue-800">
                                    CH-{d.challan_number.toString().padStart(4, '0')}
                                  </span>
                                </td>

                                {/* Invoice Ref */}
                                <td className="py-3 px-4 whitespace-nowrap">
                                  {d.invoice_no ? (
                                    <span className="font-mono font-bold px-2 py-0.5 rounded bg-purple-50 dark:bg-purple-900/30 text-purple-800 dark:text-purple-200 border border-purple-200 dark:border-purple-800">
                                      {d.invoice_no}
                                    </span>
                                  ) : (
                                    <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                                      Challan Only
                                    </span>
                                  )}
                                </td>

                                {/* Quantity */}
                                <td className="py-3 px-4 text-right whitespace-nowrap font-mono font-bold text-gray-900 dark:text-white">
                                  {d.quantity.toLocaleString('en-IN')} <span className="text-gray-400 font-normal">{d.unit}</span>
                                </td>

                                {/* Unit Rate */}
                                <td className="py-3 px-4 text-right whitespace-nowrap font-mono text-gray-600 dark:text-gray-300">
                                  ₹ {d.price_per_unit.toFixed(2)}
                                </td>

                                {/* Total Amount */}
                                <td className="py-3 px-4 text-right whitespace-nowrap font-mono font-black text-gray-900 dark:text-white">
                                  ₹ {d.total_amount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                                </td>

                                {/* Actions (View Challan PDF / Details) */}
                                <td className="py-3 px-4 pr-5 text-right whitespace-nowrap">
                                  <DocumentDownloadMenu
                                    docType="challan"
                                    docId={d.challan_id}
                                    pdfUrl={`/api/challans/${d.challan_id}/pdf`}
                                    viewUrl={`/api/challans/${d.challan_id}/pdf`}
                                    viewLabel="View Challan"
                                    defaultFileName={`Challan_${d.challan_number}`}
                                    variant="dots"
                                    openDirection="down"
                                    align="right"
                                  />
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {/* ── TAB 2: PARTY-WISE SUMMARY ───────────────────── */}
                {activeTab === 'buyers' && (
                  <div className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 shadow-2xs overflow-hidden">
                    <div className="px-4 py-3.5 border-b border-gray-100 dark:border-gray-800 bg-gray-50/70 dark:bg-gray-800/40">
                      <h3 className="text-sm font-black text-gray-900 dark:text-white flex items-center gap-2">
                        <Building2 className="w-4 h-4 text-purple-500" />
                        <span>Customer Distribution Summary</span>
                      </h3>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-gray-50/80 dark:bg-gray-800/60 border-b border-gray-200 dark:border-gray-800 text-[11px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                            <th className="py-3 px-4 pl-5">Party Name</th>
                            <th className="py-3 px-4">Contact & GSTIN</th>
                            <th className="py-3 px-4 text-center">Challans Count</th>
                            <th className="py-3 px-4 text-right">Total Quantity Dispatched</th>
                            <th className="py-3 px-4 text-right">Total Dispatched Value (₹)</th>
                            <th className="py-3 px-4">Last Dispatched Date</th>
                            <th className="py-3 px-4 pr-5 text-right">Party Ledger</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100 dark:divide-gray-800/60">
                          {ledgerData.buyers_summary.length === 0 ? (
                            <tr>
                              <td colSpan={7} className="py-12 text-center text-gray-400">
                                No parties have purchased this shade yet.
                              </td>
                            </tr>
                          ) : (
                            ledgerData.buyers_summary.map((buyer) => (
                              <tr
                                key={buyer.party_id}
                                className="hover:bg-purple-50/40 dark:hover:bg-gray-800/40 transition-colors"
                              >
                                {/* Party Name */}
                                <td className="py-3 px-4 pl-5 font-bold text-gray-900 dark:text-white">
                                  <div className="flex items-center gap-2">
                                    <div className="w-7 h-7 rounded-lg bg-purple-100 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 flex items-center justify-center font-black text-xs shrink-0">
                                      {buyer.party_name.charAt(0).toUpperCase()}
                                    </div>
                                    <span>{buyer.party_name}</span>
                                  </div>
                                </td>

                                {/* Contact & GSTIN */}
                                <td className="py-3 px-4 text-gray-600 dark:text-gray-300">
                                  {buyer.phone && <p>📞 {buyer.phone}</p>}
                                  {buyer.gstin && <p className="font-mono text-[10px] text-gray-400">{buyer.gstin}</p>}
                                </td>

                                {/* Challans Count */}
                                <td className="py-3 px-4 text-center font-bold text-gray-700 dark:text-gray-300">
                                  {buyer.dispatches_count} dispatches
                                </td>

                                {/* Total Qty */}
                                <td className="py-3 px-4 text-right font-mono font-bold text-blue-700 dark:text-blue-300">
                                  {buyer.total_qty.toLocaleString('en-IN')} pcs
                                </td>

                                {/* Total Value */}
                                <td className="py-3 px-4 text-right font-mono font-black text-emerald-700 dark:text-emerald-400">
                                  ₹ {buyer.total_amount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                                </td>

                                {/* Last Date */}
                                <td className="py-3 px-4 text-gray-500 dark:text-gray-400">
                                  {format(new Date(buyer.last_dispatch_date), 'dd MMM yyyy')}
                                </td>

                                {/* Link to Party Ledger */}
                                <td className="py-3 px-4 pr-5 text-right">
                                  <Link
                                    href={`/sales/ledger?partyId=${buyer.party_id}`}
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-50 dark:bg-blue-950/50 hover:bg-blue-100 dark:hover:bg-blue-900/60 text-blue-700 dark:text-blue-300 font-bold transition-all text-xs"
                                  >
                                    <span>View Ledger</span>
                                    <ChevronRight className="w-3.5 h-3.5" />
                                  </Link>
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

              </div>
            ) : null}

          </div>
        </div>

      </div>
    </div>
  );
}

export default function ItemLedgerPage() {
  return (
    <Suspense
      fallback={
        <div className="p-16 text-center text-gray-400">
          <Loader2 className="w-8 h-8 animate-spin mx-auto text-blue-500 mb-2" />
          <p className="text-xs font-semibold">Loading Item Movement Ledger...</p>
        </div>
      }
    >
      <ItemLedgerContent />
    </Suspense>
  );
}
