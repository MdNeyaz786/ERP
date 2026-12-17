'use client';

import React, { useState, useEffect, useMemo, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Search,
  Calendar,
  Download,
  Printer,
  ChevronDown,
  ChevronUp,
  FileSpreadsheet,
  FileText,
  Boxes,
  Truck,
  Building2,
  Phone,
  Layers,
  Eye,
  X,
  Filter,
  CheckCircle2,
  Clock,
  ExternalLink,
  Receipt,
  Car
} from 'lucide-react';
import { format } from 'date-fns';
import Link from 'next/link';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import DocumentDownloadMenu from '@/components/shared/DocumentDownloadMenu';
import {
  getChallanDispatchRegister,
  type ChallanDispatchRecord,
  type ChallanItemDetail
} from '@/app/actions/matrix';

export default function ChallanDispatchesRegister() {
  const [loading, setLoading] = useState(true);
  const [records, setRecords] = useState<ChallanDispatchRecord[]>([]);
  const [masterRecords, setMasterRecords] = useState<ChallanDispatchRecord[]>([]);
  const [earliestDate, setEarliestDate] = useState('2026-08-23');

  // Today string for date limits
  const todayStr = useMemo(() => new Date().toISOString().split('T')[0], []);

  // Default to ALL TIME so all previous challans (August, September, October) show up immediately!
  const [datePreset, setDatePreset] = useState<'all' | 'this_month' | 'last_month' | 'last_30_days' | 'custom'>('all');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  // Search & Document filter
  const [searchQuery, setSearchQuery] = useState('');
  const [docTypeFilter, setDocTypeFilter] = useState<'all' | 'challan_only' | 'has_invoice'>('all');

  // Filter Popover & Export Dropdown refs
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const filterRef = useRef<HTMLDivElement>(null);
  const [isExportOpen, setIsExportOpen] = useState(false);
  const exportRef = useRef<HTMLDivElement>(null);

  // Accordion & Modal states
  const [expandedChallanIds, setExpandedChallanIds] = useState<Set<string>>(new Set());
  const [selectedChallanForModal, setSelectedChallanForModal] = useState<ChallanDispatchRecord | null>(null);

  // Export Modal States
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);
  const [exportFormat, setExportFormat] = useState<'csv' | 'pdf'>('csv');
  const [exportPreset, setExportPreset] = useState<'all' | 'this_month' | 'last_month' | 'last_30_days' | 'last_6_months' | 'custom'>('all');
  const [exportStartDate, setExportStartDate] = useState('');
  const [exportEndDate, setExportEndDate] = useState('');
  const [isExporting, setIsExporting] = useState(false);

  // Click outside listener for Filter and Export popovers
  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (filterRef.current && !filterRef.current.contains(e.target as Node)) {
        setIsFilterOpen(false);
      }
      if (exportRef.current && !exportRef.current.contains(e.target as Node)) {
        setIsExportOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Fetch register data
  const fetchDispatches = async (sDate?: string, eDate?: string) => {
    setLoading(true);
    try {
      const res = await getChallanDispatchRegister({
        startDate: sDate || undefined,
        endDate: eDate || undefined,
      });
      setRecords(res.records);
      // If fetching without bounds, preserve as masterRecords for instant client-side export filtering
      if (!sDate && !eDate) {
        setMasterRecords(res.records);
      }
      if (res.earliestDate) {
        setEarliestDate(res.earliestDate);
      }
    } catch (err) {
      console.error('Failed to load challan dispatches:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDispatches(startDate, endDate);
  }, [startDate, endDate]);

  // Handle Preset changes for the main table view
  const applyPreset = (preset: 'all' | 'this_month' | 'last_month' | 'last_30_days' | 'custom') => {
    setDatePreset(preset);
    const now = new Date();

    if (preset === 'all') {
      setStartDate('');
      setEndDate('');
    } else if (preset === 'this_month') {
      const start = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().split('T')[0];
      setStartDate(start < earliestDate ? earliestDate : start);
      setEndDate(todayStr);
    } else if (preset === 'last_month') {
      const firstDayPrevMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1).toISOString().split('T')[0];
      const lastDayPrevMonth = new Date(now.getFullYear(), now.getMonth(), 0).toISOString().split('T')[0];
      setStartDate(firstDayPrevMonth < earliestDate ? earliestDate : firstDayPrevMonth);
      setEndDate(lastDayPrevMonth);
    } else if (preset === 'last_30_days') {
      const past30 = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
      setStartDate(past30 < earliestDate ? earliestDate : past30);
      setEndDate(todayStr);
    }
  };

  // Handle Preset changes for the EXPORT MODAL
  const applyExportPreset = (preset: 'all' | 'this_month' | 'last_month' | 'last_30_days' | 'last_6_months' | 'custom') => {
    setExportPreset(preset);
    const now = new Date();

    if (preset === 'all') {
      setExportStartDate(earliestDate);
      setExportEndDate(todayStr);
    } else if (preset === 'this_month') {
      const start = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().split('T')[0];
      setExportStartDate(start < earliestDate ? earliestDate : start);
      setExportEndDate(todayStr);
    } else if (preset === 'last_month') {
      const firstDayPrevMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1).toISOString().split('T')[0];
      const lastDayPrevMonth = new Date(now.getFullYear(), now.getMonth(), 0).toISOString().split('T')[0];
      setExportStartDate(firstDayPrevMonth < earliestDate ? earliestDate : firstDayPrevMonth);
      setExportEndDate(lastDayPrevMonth);
    } else if (preset === 'last_30_days') {
      const past30 = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
      setExportStartDate(past30 < earliestDate ? earliestDate : past30);
      setExportEndDate(todayStr);
    } else if (preset === 'last_6_months') {
      const past6Months = new Date(now.getFullYear(), now.getMonth() - 6, 1).toISOString().split('T')[0];
      setExportStartDate(past6Months < earliestDate ? earliestDate : past6Months);
      setExportEndDate(todayStr);
    }
  };

  // Open Export Modal with chosen format
  const openExportModal = (formatType: 'csv' | 'pdf') => {
    setExportFormat(formatType);
    applyExportPreset('all');
    setIsExportModalOpen(true);
    setIsExportOpen(false);
  };

  // Active filters count
  const activeFiltersCount = useMemo(() => {
    let count = 0;
    if (datePreset !== 'all' || startDate || endDate) count++;
    if (docTypeFilter !== 'all') count++;
    return count;
  }, [datePreset, startDate, endDate, docTypeFilter]);

  // Reset filters
  const resetFilters = () => {
    setDatePreset('all');
    setStartDate('');
    setEndDate('');
    setDocTypeFilter('all');
    setSearchQuery('');
  };

  // Filtered records
  const filteredRecords = useMemo(() => {
    return records.filter((rec) => {
      // Document type filter
      if (docTypeFilter === 'challan_only' && rec.invoice_id) return false;
      if (docTypeFilter === 'has_invoice' && !rec.invoice_id) return false;

      // Search query filter
      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase().trim();

      const matchesChallanNo = rec.challan_number.toString().includes(q) || `#${rec.challan_number}`.includes(q);
      const matchesParty = rec.party_name.toLowerCase().includes(q);
      const matchesPhone = (rec.party_phone || '').toLowerCase().includes(q);
      const matchesVehicle = (rec.vehicle_no || '').toLowerCase().includes(q);
      const matchesInvoice = (rec.invoice_no || '').toLowerCase().includes(q);

      const matchesItem = rec.items.some(
        (i) =>
          i.shade_code.toLowerCase().includes(q) ||
          i.group_name.toLowerCase().includes(q) ||
          i.item_category.toLowerCase().includes(q) ||
          (i.accessory_name || '').toLowerCase().includes(q)
      );

      return matchesChallanNo || matchesParty || matchesPhone || matchesVehicle || matchesInvoice || matchesItem;
    });
  }, [records, searchQuery, docTypeFilter]);

  // Total pieces
  const totalFilteredPcs = useMemo(() => {
    return filteredRecords.reduce((sum, r) => sum + r.total_pcs, 0);
  }, [filteredRecords]);

  // Unique parties
  const uniquePartiesCount = useMemo(() => {
    return new Set(filteredRecords.map((r) => r.party_name)).size;
  }, [filteredRecords]);

  // Toggle inline accordion
  const toggleAccordion = (challanId: string) => {
    setExpandedChallanIds((prev) => {
      const next = new Set(prev);
      if (next.has(challanId)) {
        next.delete(challanId);
      } else {
        next.add(challanId);
      }
      return next;
    });
  };

  // Matching records for the Export Modal (real-time preview)
  const exportMatchingRecords = useMemo(() => {
    const source = masterRecords.length > 0 ? masterRecords : records;
    const sDate = exportStartDate || earliestDate;
    const eDate = exportEndDate || todayStr;

    return source.filter((rec) => {
      const d = rec.created_at.split('T')[0];
      if (sDate && d < sDate) return false;
      if (eDate && d > eDate) return false;
      return true;
    });
  }, [masterRecords, records, exportStartDate, exportEndDate, earliestDate, todayStr]);

  const exportTotalPcs = useMemo(() => {
    return exportMatchingRecords.reduce((sum, r) => sum + r.total_pcs, 0);
  }, [exportMatchingRecords]);

  const exportPartiesCount = useMemo(() => {
    return new Set(exportMatchingRecords.map((r) => r.party_name)).size;
  }, [exportMatchingRecords]);

  // Execute export based on modal settings
  const handleExecuteExport = async () => {
    setIsExporting(true);
    try {
      const sDate = exportStartDate || earliestDate;
      const eDate = exportEndDate || todayStr;

      let recordsToExport = exportMatchingRecords;
      // If client cache was somehow empty, fetch from server action directly
      if (recordsToExport.length === 0 && (masterRecords.length === 0 || records.length < masterRecords.length)) {
        const res = await getChallanDispatchRegister({
          startDate: sDate,
          endDate: eDate,
        });
        recordsToExport = res.records;
      }

      if (recordsToExport.length === 0) {
        alert('Is date range me koi challan records nahi mile.');
        return;
      }

      if (exportFormat === 'csv') {
        runCSVDownload(recordsToExport, sDate, eDate);
      } else {
        runPDFDownload(recordsToExport, sDate, eDate);
      }

      setIsExportModalOpen(false);
    } catch (err) {
      console.error('Export failed:', err);
    } finally {
      setIsExporting(false);
    }
  };

  // CSV Export Runner: Line-Item Level (Standard ERP Format)
  const runCSVDownload = (recordsList: ChallanDispatchRecord[], sDateStr: string, eDateStr: string) => {
    if (recordsList.length === 0) return;

    const headers = [
      'Challan No',
      'Date',
      'Party Name',
      'Party Phone',
      'Vehicle No',
      'Tax Invoice No',
      'Shade Code',
      'Group Name',
      'Category',
      'Accessory',
      'Quantity (pcs)',
      'Price Per Unit',
      'GST %',
      'Line Total (INR)'
    ];

    const rows: (string | number)[][] = [];

    recordsList.forEach((rec) => {
      const dateFormatted = format(new Date(rec.created_at), 'dd-MM-yyyy');
      const invoiceLabel = rec.invoice_no ? rec.invoice_no : 'N/A';

      if (rec.items.length === 0) {
        rows.push([
          rec.challan_number,
          dateFormatted,
          rec.party_name,
          rec.party_phone || '',
          rec.vehicle_no || '',
          invoiceLabel,
          'N/A',
          'N/A',
          'N/A',
          'N/A',
          0,
          0,
          0,
          0
        ]);
      } else {
        rec.items.forEach((item) => {
          rows.push([
            rec.challan_number,
            dateFormatted,
            rec.party_name,
            rec.party_phone || '',
            rec.vehicle_no || '',
            invoiceLabel,
            item.shade_code,
            item.group_name,
            item.item_category,
            item.accessory_name || '',
            item.quantity,
            item.price_per_unit || 0,
            item.gst_rate || 0,
            item.total_amount || 0
          ]);
        });
      }
    });

    const csvContent = [
      headers.join(','),
      ...rows.map((row) =>
        row
          .map((cell) => {
            const str = String(cell ?? '');
            if (str.includes(',') || str.includes('"') || str.includes('\n')) {
              return `"${str.replace(/"/g, '""')}"`;
            }
            return `"${str}"`;
          })
          .join(',')
      )
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `Challan_Dispatches_${sDateStr}_to_${eDateStr}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // PDF Export Runner: Grouped Professional Register
  const runPDFDownload = (recordsList: ChallanDispatchRecord[], sDateStr: string, eDateStr: string) => {
    if (recordsList.length === 0) return;

    const doc = new jsPDF({
      orientation: 'landscape',
      unit: 'mm',
      format: 'a4'
    });

    const totalPcs = recordsList.reduce((sum, r) => sum + r.total_pcs, 0);
    const uniqueParties = new Set(recordsList.map((r) => r.party_name)).size;

    doc.setFontSize(15);
    doc.setTextColor(15, 23, 42);
    doc.text('FLOOR BOOK - OUTWARD CHALLAN DISPATCH REGISTER', 14, 15);

    doc.setFontSize(9);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `Period: ${sDateStr} to ${eDateStr}  |  Total Challans: ${recordsList.length}  |  Total Pcs: ${totalPcs.toLocaleString()} pcs`,
      14,
      22
    );
    doc.text(`Generated on: ${format(new Date(), 'dd MMM yyyy, hh:mm a')}`, 14, 27);

    const headers = ['Challan #', 'Date', 'Party Name', 'Vehicle No', 'Dispatched Items / Shades', 'Total Pcs', 'Invoice #'];

    const bodyData = recordsList.map((rec) => {
      const dateFormatted = format(new Date(rec.created_at), 'dd-MM-yyyy');
      const itemsSummary = rec.items
        .map((i) => {
          const cat = i.accessory_name ? `${i.item_category} (${i.accessory_name})` : i.item_category;
          return `• ${i.shade_code} [${cat}]: ${i.quantity} pcs`;
        })
        .join('\n');

      return [
        `#${rec.challan_number}`,
        dateFormatted,
        rec.party_name,
        rec.vehicle_no || '-',
        itemsSummary || 'No items recorded',
        `${rec.total_pcs.toLocaleString()} pcs`,
        rec.invoice_no ? `#${rec.invoice_no}` : 'Challan Only'
      ];
    });

    const footerRow = [
      'TOTAL',
      '',
      `${uniqueParties} Parties`,
      '',
      `${recordsList.length} Challans`,
      `${totalPcs.toLocaleString()} pcs`,
      ''
    ];
    bodyData.push(footerRow);

    autoTable(doc, {
      startY: 32,
      head: [headers],
      body: bodyData,
      theme: 'grid',
      headStyles: { fillColor: [30, 41, 59], textColor: [255, 255, 255], fontStyle: 'bold', fontSize: 9 },
      footStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42], fontStyle: 'bold', fontSize: 9 },
      styles: { fontSize: 8.5, cellPadding: 2.5, valign: 'top' },
      columnStyles: {
        0: { fontStyle: 'bold', cellWidth: 22 },
        1: { cellWidth: 24 },
        2: { fontStyle: 'bold', cellWidth: 45 },
        3: { cellWidth: 25 },
        4: { cellWidth: 'auto' },
        5: { fontStyle: 'bold', halign: 'right', cellWidth: 26 },
        6: { cellWidth: 28 }
      }
    });

    doc.save(`Challan_Register_${sDateStr}_to_${eDateStr}.pdf`);
  };

  return (
    <div className="space-y-4">
      {/* ─────────────────────────────────────────────────────────────
          MAIN TABLE CARD WITH COMPACT HEADER & FILTER POPOVER
         ───────────────────────────────────────────────────────────── */}
      <div className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 shadow-xs transition-colors overflow-hidden">
        
        {/* Table Header Bar */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-gray-100 dark:border-gray-800 bg-gray-50/70 dark:bg-gray-800/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          
          {/* Left: Heading & Count */}
          <div className="flex items-center space-x-2.5">
            <h3 className="text-sm font-bold text-gray-900 dark:text-white flex items-center">
              <Truck className="w-4 h-4 text-blue-500 mr-2 shrink-0" />
              Challan Dispatches
            </h3>
            <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border border-blue-200/80 dark:border-blue-800/40">
              {filteredRecords.length} of {records.length} Challans • {totalFilteredPcs.toLocaleString()} pcs
            </span>
          </div>

          {/* Right: Search Input + Filters Popover + Export Dropdown */}
          <div className="flex items-center gap-2 w-full sm:w-auto">
            
            {/* Search Input */}
            <div className="relative flex-1 sm:w-60 md:w-64">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-400 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search Challan #, Party, Shade..."
                className="w-full pl-9 pr-8 py-1.5 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl text-xs font-bold text-gray-900 dark:text-white placeholder:text-gray-400 focus:bg-white dark:focus:bg-gray-800 focus:ring-2 focus:ring-blue-500/30 outline-none transition-all shadow-xs"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>

            {/* Filter Button & Popover (Exact Pattern like Party/Estimate Ledger) */}
            <div className="relative shrink-0" ref={filterRef}>
              <button
                type="button"
                onClick={() => setIsFilterOpen(!isFilterOpen)}
                className={`px-3 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer shadow-xs ${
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
                    className="absolute right-0 mt-2 w-[calc(100vw-2.5rem)] sm:w-80 max-w-sm bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-2xl shadow-2xl p-4 z-50 backdrop-blur-xl space-y-4"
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
                          onClick={resetFilters}
                          className="text-[11px] font-bold text-red-500 hover:text-red-700 flex items-center gap-1 cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                          <span>Reset All</span>
                        </button>
                      )}
                    </div>

                    {/* 1. Date Range Presets */}
                    <div>
                      <label className="text-[11px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
                        <Calendar className="w-3 h-3 text-blue-500" />
                        <span>Date Presets</span>
                      </label>
                      <div className="grid grid-cols-2 gap-1.5">
                        {[
                          { id: 'all', label: 'All Time' },
                          { id: 'this_month', label: 'This Month' },
                          { id: 'last_month', label: 'Last Month' },
                          { id: 'last_30_days', label: 'Last 30 Days' },
                        ].map((p) => (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => applyPreset(p.id as any)}
                            className={`py-1.5 px-2 rounded-lg text-xs font-bold transition-all cursor-pointer text-center ${
                              datePreset === p.id
                                ? 'bg-blue-600 text-white shadow-xs'
                                : 'bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700'
                            }`}
                          >
                            {p.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* 2. Custom Date Range Pickers (Locked min=earliestDate, max=todayStr) */}
                    <div>
                      <label className="text-[11px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-1.5 block">
                        Custom Date Range
                      </label>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <span className="text-[10px] text-gray-400 block mb-0.5">From Date</span>
                          <input
                            type="date"
                            value={startDate}
                            min={earliestDate}
                            max={endDate || todayStr}
                            onChange={(e) => {
                              setDatePreset('custom');
                              setStartDate(e.target.value);
                            }}
                            className="w-full px-2 py-1.5 rounded-lg bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-xs text-gray-900 dark:text-white font-medium focus:outline-none focus:border-blue-500"
                          />
                        </div>
                        <div>
                          <span className="text-[10px] text-gray-400 block mb-0.5">To Date</span>
                          <input
                            type="date"
                            value={endDate}
                            min={startDate || earliestDate}
                            max={todayStr}
                            onChange={(e) => {
                              setDatePreset('custom');
                              setEndDate(e.target.value);
                            }}
                            className="w-full px-2 py-1.5 rounded-lg bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-xs text-gray-900 dark:text-white font-medium focus:outline-none focus:border-blue-500"
                          />
                        </div>
                      </div>
                    </div>

                    {/* 3. Document Status Filter */}
                    <div>
                      <label className="text-[11px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
                        <Receipt className="w-3 h-3 text-blue-500" />
                        <span>Document Status</span>
                      </label>
                      <div className="grid grid-cols-3 gap-1.5">
                        {[
                          { id: 'all', label: 'All' },
                          { id: 'challan_only', label: 'Challan' },
                          { id: 'has_invoice', label: 'Invoiced' },
                        ].map((doc) => (
                          <button
                            key={doc.id}
                            type="button"
                            onClick={() => setDocTypeFilter(doc.id as any)}
                            className={`py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer text-center ${
                              docTypeFilter === doc.id
                                ? 'bg-blue-600 text-white shadow-xs'
                                : 'bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700'
                            }`}
                          >
                            {doc.label}
                          </button>
                        ))}
                      </div>
                    </div>

                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Export Dropdown Button */}
            <div className="relative shrink-0" ref={exportRef}>
              <button
                type="button"
                onClick={() => setIsExportOpen(!isExportOpen)}
                className="px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-1.5 transition-all shadow-xs cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Export</span>
                <ChevronDown className={`w-3 h-3 transition-transform ${isExportOpen ? 'rotate-180' : ''}`} />
              </button>

              <AnimatePresence>
                {isExportOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 6, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 6, scale: 0.96 }}
                    transition={{ duration: 0.14 }}
                    className="absolute right-0 mt-2 w-52 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-2xl shadow-xl overflow-hidden z-50 divide-y divide-gray-100 dark:divide-gray-800"
                  >
                    <button
                      onClick={() => openExportModal('csv')}
                      className="w-full text-left px-4 py-2.5 text-xs font-bold text-gray-700 dark:text-gray-300 hover:bg-blue-50 dark:hover:bg-gray-800 hover:text-blue-600 flex items-center space-x-2.5 transition-colors cursor-pointer"
                    >
                      <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
                      <div>
                        <div>Download CSV</div>
                        <div className="text-[10px] font-normal text-gray-400">Line-item level (Excel)</div>
                      </div>
                    </button>
                    <button
                      onClick={() => openExportModal('pdf')}
                      className="w-full text-left px-4 py-2.5 text-xs font-bold text-gray-700 dark:text-gray-300 hover:bg-blue-50 dark:hover:bg-gray-800 hover:text-blue-600 flex items-center space-x-2.5 transition-colors cursor-pointer"
                    >
                      <Printer className="w-4 h-4 text-blue-600" />
                      <div>
                        <div>Export PDF</div>
                        <div className="text-[10px] font-normal text-gray-400">Grouped A4 Register</div>
                      </div>
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

          </div>

        </div>

        {/* ─────────────────────────────────────────────────────────────
            CHALLAN LISTINGS
           ───────────────────────────────────────────────────────────── */}
        {loading ? (
          <div className="flex flex-col items-center justify-center py-16 space-y-3">
            <div className="w-8 h-8 border-4 border-blue-200 border-t-blue-600 rounded-full animate-spin"></div>
            <p className="text-xs font-bold text-gray-500 dark:text-gray-400">Fetching Outward Challan Records...</p>
          </div>
        ) : filteredRecords.length === 0 ? (
          <div className="p-12 text-center flex flex-col items-center justify-center">
            <Truck className="w-12 h-12 text-gray-300 dark:text-gray-600 mb-3" />
            <h3 className="text-sm font-bold text-gray-900 dark:text-white">No Challan Dispatches Found</h3>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 max-w-sm">
              Try resetting your date filter or search criteria to view more records.
            </p>
            {activeFiltersCount > 0 && (
              <button
                type="button"
                onClick={resetFilters}
                className="mt-3 px-3 py-1.5 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 text-xs font-bold hover:bg-blue-100 transition-colors cursor-pointer"
              >
                Reset Filters
              </button>
            )}
          </div>
        ) : (
          <div>
            {/* DESKTOP TABLE VIEW */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-gray-150 dark:border-gray-800 bg-gray-50/50 dark:bg-gray-800/30 text-[11px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                    <th className="py-3 px-4">Challan #</th>
                    <th className="py-3 px-4">Date</th>
                    <th className="py-3 px-4">Party Details</th>
                    <th className="py-3 px-4">Vehicle</th>
                    <th className="py-3 px-4">Dispatched Items & Shades</th>
                    <th className="py-3 px-4 text-right">Total Qty</th>
                    <th className="py-3 px-4 text-center">Invoice Status</th>
                    <th className="py-3 px-4 text-center">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 dark:divide-gray-800/60 text-xs">
                  {filteredRecords.map((rec) => {
                    const isExpanded = expandedChallanIds.has(rec.id);
                    const hasMultipleItems = rec.items.length > 1;
                    const primaryItem = rec.items[0];

                    return (
                      <React.Fragment key={rec.id}>
                        <tr
                          onClick={() => setSelectedChallanForModal(rec)}
                          className="hover:bg-blue-50/40 dark:hover:bg-gray-800/40 transition-colors group cursor-pointer"
                        >
                          {/* Challan # */}
                          <td className="py-3 px-4 font-extrabold text-blue-600 dark:text-blue-400">
                            #{rec.challan_number}
                          </td>

                          {/* Date */}
                          <td className="py-3 px-4 font-medium text-gray-600 dark:text-gray-300 whitespace-nowrap">
                            {format(new Date(rec.created_at), 'dd MMM yyyy')}
                          </td>

                          {/* Party Details */}
                          <td className="py-3 px-4">
                            <div className="font-bold text-gray-900 dark:text-white leading-snug">
                              {rec.party_name}
                            </div>
                            {rec.party_phone && (
                              <div
                                onClick={(e) => e.stopPropagation()}
                                className="text-[11px] text-gray-400 dark:text-gray-500 flex items-center gap-1 mt-0.5"
                              >
                                <Phone className="w-3 h-3" /> {rec.party_phone}
                              </div>
                            )}
                          </td>

                          {/* Vehicle */}
                          <td className="py-3 px-4 text-gray-500 dark:text-gray-400 whitespace-nowrap font-medium">
                            {rec.vehicle_no ? (
                              <span className="flex items-center gap-1">
                                <Car className="w-3 h-3 text-gray-400" />
                                {rec.vehicle_no}
                              </span>
                            ) : (
                              <span className="text-gray-400">-</span>
                            )}
                          </td>

                          {/* Items / Shades (1 item vs 10 items) */}
                          <td className="py-3 px-4">
                            {rec.items.length === 0 ? (
                              <span className="text-gray-400 italic">No line items</span>
                            ) : !hasMultipleItems ? (
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="px-2 py-0.5 rounded-md bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 font-extrabold text-blue-700 dark:text-blue-300 text-[11px]">
                                  {primaryItem.shade_code}
                                </span>
                                <span className="font-semibold text-gray-700 dark:text-gray-300">
                                  {primaryItem.item_category}
                                  {primaryItem.accessory_name ? ` (${primaryItem.accessory_name})` : ''}
                                </span>
                                <span className="font-bold text-gray-500 text-[11px]">
                                  • {primaryItem.quantity} pcs
                                </span>
                              </div>
                            ) : (
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="px-2 py-0.5 rounded-md bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 font-extrabold text-blue-700 dark:text-blue-300 text-[11px]">
                                  {primaryItem.shade_code}
                                </span>
                                <span className="text-gray-600 dark:text-gray-400 font-medium">
                                  + {rec.items.length - 1} more
                                </span>

                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    toggleAccordion(rec.id);
                                  }}
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-gray-100 dark:bg-gray-800 hover:bg-blue-100 dark:hover:bg-blue-900/40 text-[11px] font-bold text-blue-600 dark:text-blue-400 transition-colors cursor-pointer"
                                  title="Toggle line items accordion"
                                >
                                  <span>{rec.items.length} Items</span>
                                  {isExpanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                                </button>
                              </div>
                            )}
                          </td>

                          {/* Total Quantity */}
                          <td className="py-3 px-4 text-right">
                            <span className="font-extrabold text-emerald-600 dark:text-emerald-400 text-sm">
                              {rec.total_pcs.toLocaleString()}
                            </span>
                            <span className="text-[10px] text-gray-400 ml-1 font-bold">pcs</span>
                          </td>

                          {/* Invoice Status */}
                          <td className="py-3 px-4 text-center">
                            {rec.invoice_no ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-[10px] font-extrabold">
                                <CheckCircle2 className="w-3 h-3" />
                                #{rec.invoice_no}
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-gray-100 dark:bg-gray-800 text-gray-500 dark:text-gray-400 text-[10px] font-semibold">
                                Challan Only
                              </span>
                            )}
                          </td>

                          {/* Action Button: 3-Dots Download & View Menu */}
                          <td className="py-3 px-4 text-center" onClick={(e) => e.stopPropagation()}>
                            <div className="flex items-center justify-center">
                              <DocumentDownloadMenu
                                docType="challan"
                                docId={rec.id}
                                pdfUrl={`/api/challans/${rec.id}/pdf`}
                                viewUrl={`/api/challans/${rec.id}/pdf`}
                                viewLabel="View Challan"
                                defaultFileName={`Challan_${rec.challan_number}`}
                                variant="dots"
                                align="right"
                              />
                            </div>
                          </td>
                        </tr>

                        {/* Accordion Row */}
                        {isExpanded && (
                          <tr className="bg-blue-50/20 dark:bg-gray-800/20">
                            <td colSpan={8} className="p-4 pl-12 pr-6">
                              <div className="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-800 p-3 shadow-xs">
                                <div className="text-[11px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-2 flex items-center justify-between">
                                  <span>Challan #{rec.challan_number} • Full Line-Items Breakdown ({rec.items.length} items)</span>
                                  <button
                                    onClick={() => setSelectedChallanForModal(rec)}
                                    className="text-blue-600 hover:underline flex items-center gap-1 text-[11px] font-bold cursor-pointer"
                                  >
                                    Open Modal View <ExternalLink className="w-3 h-3" />
                                  </button>
                                </div>
                                <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-2">
                                  {rec.items.map((item, idx) => (
                                    <div
                                      key={`${item.id}-${idx}`}
                                      className="p-2 rounded-lg bg-gray-50 dark:bg-gray-800 border border-gray-100 dark:border-gray-700 flex flex-col justify-between"
                                    >
                                      <div className="flex items-center justify-between">
                                        <span className="font-extrabold text-blue-700 dark:text-blue-400 text-xs">
                                          {item.shade_code}
                                        </span>
                                        <span className="font-bold text-emerald-600 text-xs">
                                          {item.quantity} pcs
                                        </span>
                                      </div>
                                      <div className="text-[10px] text-gray-500 dark:text-gray-400 truncate mt-1">
                                        {item.item_category} {item.accessory_name ? `• ${item.accessory_name}` : ''}
                                      </div>
                                      <div className="text-[9px] text-gray-400 uppercase tracking-wider truncate">
                                        {item.group_name}
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* MOBILE CARD VIEW */}
            <div className="block md:hidden divide-y divide-gray-100 dark:divide-gray-800">
              {filteredRecords.map((rec) => {
                const isExpanded = expandedChallanIds.has(rec.id);
                const hasMultipleItems = rec.items.length > 1;
                const primaryItem = rec.items[0];

                return (
                  <div key={rec.id} className="p-4 space-y-2.5">
                    {/* Top Row: #, Date, Invoice Status */}
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="text-base font-black text-blue-600 dark:text-blue-400">
                          #{rec.challan_number}
                        </span>
                        <span className="text-[11px] font-medium text-gray-500 dark:text-gray-400">
                          {format(new Date(rec.created_at), 'dd MMM yyyy')}
                        </span>
                      </div>

                      {rec.invoice_no ? (
                        <span className="px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-[10px] font-extrabold flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3" />
                          #{rec.invoice_no}
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full bg-gray-100 dark:bg-gray-800 text-gray-500 text-[10px] font-semibold">
                          Challan Only
                        </span>
                      )}
                    </div>

                    {/* Party & Vehicle */}
                    <div>
                      <div className="text-sm font-bold text-gray-900 dark:text-white">
                        {rec.party_name}
                      </div>
                      <div className="flex items-center justify-between text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                        {rec.party_phone ? (
                          <span className="flex items-center gap-1">
                            <Phone className="w-3 h-3 text-gray-400" /> {rec.party_phone}
                          </span>
                        ) : (
                          <span></span>
                        )}
                        {rec.vehicle_no && (
                          <span className="flex items-center gap-1 font-medium text-gray-600 dark:text-gray-300">
                            <Car className="w-3 h-3 text-gray-400" /> {rec.vehicle_no}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Items Box */}
                    <div className="bg-gray-50 dark:bg-gray-800/60 rounded-xl p-3 border border-gray-100 dark:border-gray-700/60 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">
                          Items ({rec.items.length})
                        </span>
                        <span className="text-xs font-black text-emerald-600 dark:text-emerald-400">
                          {rec.total_pcs.toLocaleString()} pcs
                        </span>
                      </div>

                      {rec.items.length === 0 ? (
                        <div className="text-xs text-gray-400 italic">No line items recorded</div>
                      ) : !hasMultipleItems ? (
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-1.5">
                            <span className="px-2 py-0.5 rounded-md bg-blue-100 dark:bg-blue-900/60 font-black text-blue-700 dark:text-blue-300 text-xs">
                              {primaryItem.shade_code}
                            </span>
                            <span className="text-xs font-semibold text-gray-700 dark:text-gray-300">
                              {primaryItem.item_category}
                            </span>
                          </div>
                          <span className="text-xs font-bold text-gray-800 dark:text-white">
                            {primaryItem.quantity} pcs
                          </span>
                        </div>
                      ) : (
                        <div>
                          <div className="flex items-center justify-between mb-1.5">
                            <div className="flex items-center gap-1.5">
                              <span className="px-2 py-0.5 rounded-md bg-blue-100 dark:bg-blue-900/60 font-black text-blue-700 dark:text-blue-300 text-xs">
                                {primaryItem.shade_code}
                              </span>
                              <span className="text-xs font-medium text-gray-600 dark:text-gray-400">
                                + {rec.items.length - 1} more
                              </span>
                            </div>
                            <span className="text-xs font-bold text-gray-500">
                              {primaryItem.quantity} pcs
                            </span>
                          </div>

                          <button
                            type="button"
                            onClick={() => toggleAccordion(rec.id)}
                            className="w-full mt-2 py-1.5 px-3 rounded-lg bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-xs font-bold text-blue-600 dark:text-blue-400 flex items-center justify-center gap-1 shadow-2xs cursor-pointer"
                          >
                            <span>{isExpanded ? 'Hide Items' : `View all ${rec.items.length} items`}</span>
                            {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                          </button>

                          {isExpanded && (
                            <div className="mt-2.5 pt-2.5 border-t border-gray-200 dark:border-gray-700 space-y-1.5">
                              {rec.items.map((item, idx) => (
                                <div
                                  key={`${item.id}-${idx}`}
                                  className="flex items-center justify-between text-xs py-1 border-b border-gray-100 dark:border-gray-700/50 last:border-none"
                                >
                                  <div>
                                    <span className="font-bold text-blue-600 dark:text-blue-400 mr-1.5">
                                      {item.shade_code}
                                    </span>
                                    <span className="text-gray-600 dark:text-gray-400 text-[11px]">
                                      {item.item_category} {item.accessory_name ? `(${item.accessory_name})` : ''}
                                    </span>
                                  </div>
                                  <span className="font-bold text-emerald-600 dark:text-emerald-400">
                                    {item.quantity} pcs
                                  </span>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Bottom Modal Button & Action Menu */}
                    <div
                      className="flex items-center justify-between pt-2 border-t border-gray-100 dark:border-gray-800/60 mt-2"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={() => setSelectedChallanForModal(rec)}
                        className="text-xs font-bold text-blue-600 dark:text-blue-400 flex items-center gap-1 hover:underline cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" /> View Details Modal
                      </button>
                      <DocumentDownloadMenu
                        docType="challan"
                        docId={rec.id}
                        pdfUrl={`/api/challans/${rec.id}/pdf`}
                        viewUrl={`/api/challans/${rec.id}/pdf`}
                        viewLabel="View Challan"
                        defaultFileName={`Challan_${rec.challan_number}`}
                        variant="dots"
                        align="right"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

      </div>

      {/* ─────────────────────────────────────────────────────────────
          FOCUSED ITEM BREAKDOWN POPUP MODAL
         ───────────────────────────────────────────────────────────── */}
      <AnimatePresence>
        {selectedChallanForModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              className="bg-white dark:bg-gray-900 rounded-3xl border border-gray-200 dark:border-gray-800 shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden"
            >
              {/* Modal Header */}
              <div className="px-6 py-5 border-b border-gray-100 dark:border-gray-800 flex items-center justify-between bg-gray-50/50 dark:bg-gray-800/40">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-lg font-black text-gray-900 dark:text-white">
                      Challan #{selectedChallanForModal.challan_number}
                    </h3>
                    {selectedChallanForModal.invoice_no ? (
                      <span className="px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-[10px] font-extrabold">
                        Inv: #{selectedChallanForModal.invoice_no}
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded-full bg-gray-100 dark:bg-gray-800 text-gray-500 text-[10px] font-semibold">
                        Challan Only
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                    {format(new Date(selectedChallanForModal.created_at), 'EEEE, dd MMMM yyyy')}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setSelectedChallanForModal(null)}
                  className="p-2 rounded-xl text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Modal Body */}
              <div className="p-6 space-y-5 overflow-y-auto flex-1">
                {/* Party & Dispatch summary */}
                <div className="grid grid-cols-2 gap-3 p-3.5 rounded-2xl bg-gray-50 dark:bg-gray-800/60 border border-gray-200 dark:border-gray-700">
                  <div>
                    <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">Customer / Party</span>
                    <span className="text-sm font-bold text-gray-900 dark:text-white block mt-0.5">{selectedChallanForModal.party_name}</span>
                    {selectedChallanForModal.party_phone && (
                      <span className="text-xs text-gray-500 flex items-center gap-1 mt-0.5">
                        <Phone className="w-3 h-3" /> {selectedChallanForModal.party_phone}
                      </span>
                    )}
                  </div>
                  <div className="text-right">
                    <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">Total Dispatched</span>
                    <span className="text-base font-black text-emerald-600 dark:text-emerald-400 block mt-0.5">
                      {selectedChallanForModal.total_pcs.toLocaleString()} pcs
                    </span>
                    <span className="text-xs text-gray-500">
                      across {selectedChallanForModal.items.length} line items
                    </span>
                  </div>
                </div>

                {/* Items List Table */}
                <div>
                  <h4 className="text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-2">
                    Line Items Detail ({selectedChallanForModal.items.length})
                  </h4>

                  {selectedChallanForModal.items.length === 0 ? (
                    <div className="text-xs text-gray-400 italic py-4 text-center">No line items recorded for this challan.</div>
                  ) : (
                    <div className="rounded-xl border border-gray-200 dark:border-gray-800 overflow-hidden">
                      <table className="w-full text-left text-xs border-collapse">
                        <thead>
                          <tr className="bg-gray-100 dark:bg-gray-800 text-[10px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider border-b border-gray-200 dark:border-gray-800">
                            <th className="py-2.5 px-3">#</th>
                            <th className="py-2.5 px-3">Shade Code</th>
                            <th className="py-2.5 px-3">Category</th>
                            <th className="py-2.5 px-3">Group</th>
                            <th className="py-2.5 px-3 text-right">Quantity</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                          {selectedChallanForModal.items.map((item, idx) => (
                            <tr key={`${item.id}-${idx}`} className="hover:bg-gray-50 dark:hover:bg-gray-800/50">
                              <td className="py-2.5 px-3 text-gray-400 font-medium">{idx + 1}</td>
                              <td className="py-2.5 px-3 font-extrabold text-blue-600 dark:text-blue-400">
                                <Link
                                  href={`/inventory/item-ledger?shade=${encodeURIComponent(item.shade_code)}&group=${encodeURIComponent(item.group_name)}`}
                                  className="hover:underline inline-flex items-center gap-1 group/item cursor-pointer"
                                  title={`Click to view Item Movement Ledger for ${item.shade_code}`}
                                >
                                  <span>{item.shade_code}</span>
                                  <ExternalLink className="w-3 h-3 opacity-0 group-hover/item:opacity-100 transition-opacity" />
                                </Link>
                              </td>
                              <td className="py-2.5 px-3 font-medium text-gray-800 dark:text-gray-200">
                                {item.item_category} {item.accessory_name ? `(${item.accessory_name})` : ''}
                              </td>
                              <td className="py-2.5 px-3 text-gray-500">{item.group_name}</td>
                              <td className="py-2.5 px-3 text-right font-extrabold text-emerald-600 dark:text-emerald-400">
                                {item.quantity} pcs
                              </td>
                            </tr>
                          ))}
                        </tbody>
                        <tfoot>
                          <tr className="bg-gray-50 dark:bg-gray-800/80 font-bold border-t border-gray-200 dark:border-gray-800">
                            <td colSpan={4} className="py-2.5 px-3 text-right uppercase text-[10px] tracking-wider text-gray-500">
                              Grand Total
                            </td>
                            <td className="py-2.5 px-3 text-right font-black text-emerald-600 text-sm">
                              {selectedChallanForModal.total_pcs.toLocaleString()} pcs
                            </td>
                          </tr>
                        </tfoot>
                      </table>
                    </div>
                  )}
                </div>

              </div>

              {/* Modal Footer */}
              <div className="px-6 py-4 border-t border-gray-100 dark:border-gray-800 bg-gray-50 dark:bg-gray-800/40 flex items-center justify-end">
                <button
                  type="button"
                  onClick={() => setSelectedChallanForModal(null)}
                  className="px-5 py-2 rounded-xl bg-gray-200 dark:bg-gray-700 hover:bg-gray-300 dark:hover:bg-gray-600 text-gray-800 dark:text-white text-xs font-bold transition-all cursor-pointer"
                >
                  Close
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ─────────────────────────────────────────────────────────────
          EXPORT RANGE SELECTION MODAL
         ───────────────────────────────────────────────────────────── */}
      <AnimatePresence>
        {isExportModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              className="bg-white dark:bg-gray-900 rounded-3xl border border-gray-200 dark:border-gray-800 shadow-2xl w-full max-w-lg overflow-hidden flex flex-col"
            >
              {/* Modal Header */}
              <div className="px-6 py-5 border-b border-gray-100 dark:border-gray-800 flex items-center justify-between bg-gray-50/50 dark:bg-gray-800/40">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 flex items-center justify-center text-blue-600 dark:text-blue-400">
                    <Download className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-base font-black text-gray-900 dark:text-white">
                      Export Challan Register
                    </h3>
                    <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                      Select date period and format
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setIsExportModalOpen(false)}
                  className="p-2 rounded-xl text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Modal Body */}
              <div className="p-6 space-y-5 overflow-y-auto max-h-[75vh]">
                
                {/* 1. Format Choice Tabs */}
                <div>
                  <label className="text-[11px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-1.5 block">
                    Export Format
                  </label>
                  <div className="grid grid-cols-2 gap-2 p-1 bg-gray-100 dark:bg-gray-800 rounded-2xl">
                    <button
                      type="button"
                      onClick={() => setExportFormat('csv')}
                      className={`flex items-center justify-center gap-2 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                        exportFormat === 'csv'
                          ? 'bg-white dark:bg-gray-900 text-emerald-600 dark:text-emerald-400 shadow-xs'
                          : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white'
                      }`}
                    >
                      <FileSpreadsheet className="w-4 h-4" />
                      <span>CSV (Excel Sheets)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setExportFormat('pdf')}
                      className={`flex items-center justify-center gap-2 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                        exportFormat === 'pdf'
                          ? 'bg-white dark:bg-gray-900 text-blue-600 dark:text-blue-400 shadow-xs'
                          : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white'
                      }`}
                    >
                      <Printer className="w-4 h-4" />
                      <span>PDF (A4 Register)</span>
                    </button>
                  </div>
                </div>

                {/* 2. Range Selection Presets (Saara, Last Month, 6th Month, etc.) */}
                <div>
                  <label className="text-[11px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-1.5 flex items-center justify-between">
                    <span>Date Period Selection</span>
                    <span className="text-[10px] font-semibold text-blue-600 dark:text-blue-400">
                      {exportPreset === 'all'
                        ? 'All Time'
                        : exportPreset === 'last_6_months'
                        ? 'Last 6 Months'
                        : exportPreset.replace('_', ' ')}
                    </span>
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      { id: 'all', label: 'All Time (Saara)' },
                      { id: 'this_month', label: 'This Month' },
                      { id: 'last_month', label: 'Last Month' },
                      { id: 'last_30_days', label: 'Last 30 Days' },
                      { id: 'last_6_months', label: 'Last 6 Months' },
                      { id: 'custom', label: 'Custom Range' },
                    ].map((p) => {
                      const isActive = exportPreset === p.id;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => applyExportPreset(p.id as any)}
                          className={`py-2 px-2 rounded-xl text-xs font-bold transition-all cursor-pointer text-center ${
                            isActive
                              ? 'bg-blue-600 text-white shadow-xs'
                              : 'bg-gray-50 dark:bg-gray-800 text-gray-700 dark:text-gray-300 border border-gray-200 dark:border-gray-700 hover:bg-gray-100 dark:hover:bg-gray-750'
                          }`}
                        >
                          {p.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 3. Date to Date Pickers (Editable, locked min=earliestDate, max=todayStr) */}
                <div>
                  <label className="text-[11px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-1.5 block">
                    Exact Date Range (From - To)
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <span className="text-[10px] text-gray-400 block mb-1">From Date</span>
                      <input
                        type="date"
                        value={exportStartDate || earliestDate}
                        min={earliestDate}
                        max={exportEndDate || todayStr}
                        onChange={(e) => {
                          setExportPreset('custom');
                          setExportStartDate(e.target.value);
                        }}
                        className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-xs text-gray-900 dark:text-white font-medium focus:outline-none focus:border-blue-600"
                      />
                    </div>
                    <div>
                      <span className="text-[10px] text-gray-400 block mb-1">To Date</span>
                      <input
                        type="date"
                        value={exportEndDate || todayStr}
                        min={exportStartDate || earliestDate}
                        max={todayStr}
                        onChange={(e) => {
                          setExportPreset('custom');
                          setExportEndDate(e.target.value);
                        }}
                        className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-xs text-gray-900 dark:text-white font-medium focus:outline-none focus:border-blue-600"
                      />
                    </div>
                  </div>
                </div>

                {/* 4. Real-time Record Preview Banner */}
                <div className="p-3.5 rounded-2xl bg-blue-50/70 dark:bg-blue-950/40 border border-blue-200/80 dark:border-blue-800/40 flex items-center justify-between">
                  <div>
                    <span className="text-[10px] font-bold text-blue-700 dark:text-blue-300 uppercase tracking-wider block">
                      Export Preview
                    </span>
                    <span className="text-xs font-semibold text-gray-700 dark:text-gray-300 mt-0.5 block">
                      {format(new Date(exportStartDate || earliestDate), 'dd MMM yyyy')} → {format(new Date(exportEndDate || todayStr), 'dd MMM yyyy')}
                    </span>
                  </div>
                  <div className="text-right">
                    <span className="text-sm font-black text-blue-700 dark:text-blue-300 block">
                      {exportMatchingRecords.length} Challans
                    </span>
                    <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                      {exportTotalPcs.toLocaleString()} pcs • {exportPartiesCount} Parties
                    </span>
                  </div>
                </div>

              </div>

              {/* Modal Footer */}
              <div className="px-6 py-4 border-t border-gray-100 dark:border-gray-800 bg-gray-50 dark:bg-gray-800/40 flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setIsExportModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-gray-600 dark:text-gray-400 hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors cursor-pointer"
                >
                  Cancel
                </button>

                <button
                  type="button"
                  onClick={handleExecuteExport}
                  disabled={isExporting || exportMatchingRecords.length === 0}
                  className={`flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold text-white transition-all shadow-md cursor-pointer ${
                    exportMatchingRecords.length === 0
                      ? 'bg-gray-400 cursor-not-allowed opacity-60'
                      : exportFormat === 'csv'
                      ? 'bg-emerald-600 hover:bg-emerald-700 shadow-emerald-500/20'
                      : 'bg-blue-600 hover:bg-blue-700 shadow-blue-500/20'
                  }`}
                >
                  {isExporting ? (
                    <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  ) : exportFormat === 'csv' ? (
                    <FileSpreadsheet className="w-4 h-4" />
                  ) : (
                    <Printer className="w-4 h-4" />
                  )}
                  <span>
                    {isExporting
                      ? 'Preparing Export...'
                      : exportMatchingRecords.length === 0
                      ? 'No Records in Range'
                      : exportFormat === 'csv'
                      ? `Download CSV (${exportMatchingRecords.length} Challans)`
                      : `Download PDF (${exportMatchingRecords.length} Challans)`}
                  </span>
                </button>
              </div>

            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
