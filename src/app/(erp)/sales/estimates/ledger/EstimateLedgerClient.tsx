'use client';

import React, { useState, useEffect, useMemo, useRef } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Calculator,
  Search,
  Plus,
  RefreshCw,
  FileText,
  Building2,
  Calendar,
  ChevronRight,
  Filter,
  X,
  Eye,
  ArrowUpDown,
  Download,
  AlertCircle,
  FileSpreadsheet,
  Clock,
  CheckCircle2,
  Phone,
  Layers,
  ArrowLeft,
  Check,
  ChevronDown,
  Sparkles,
  Edit3,
  FileImage,
  Loader2,
  MoreVertical,
  Truck
} from 'lucide-react';
import { getEstimates, type EstimateRecord, type EstimateItem } from '@/app/actions/estimates';
import DocumentDownloadMenu from '@/components/shared/DocumentDownloadMenu';
import DocumentShareMenu from '@/components/shared/DocumentShareMenu';
import { formatIndianCurrency } from '@/lib/utils/currency';
import { downloadElementAsImage } from '@/lib/utils/exportImage';
import { getDocumentExportData } from '@/app/actions/documents';
import EstimatePreview from '@/components/templates/EstimatePreview';
import ConvertToChallanModal from '@/components/shared/ConvertToChallanModal';

// ── Unified Animated Action Dropdown Component ────────────────
function EstimateActionMenu({
  estimate,
  onView,
  onConvert,
  openDirection = 'down',
}: {
  estimate: EstimateRecord;
  onView: () => void;
  onConvert?: () => void;
  openDirection?: 'up' | 'down';
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [exportFormat, setExportFormat] = useState<'png' | 'jpg' | null>(null);
  const [hiddenData, setHiddenData] = useState<{ type: string; data: any; filename: string } | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const hiddenRenderRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    }
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      return () => document.removeEventListener('mousedown', handleClickOutside);
    }
  }, [isOpen]);

  const handleDownloadImage = async (format: 'png' | 'jpg') => {
    try {
      setIsExporting(true);
      setExportFormat(format);
      const exportData = await getDocumentExportData('estimate', estimate.id);
      setHiddenData(exportData);

      await new Promise((resolve) => setTimeout(resolve, 120));

      if (hiddenRenderRef.current) {
        await downloadElementAsImage(hiddenRenderRef.current, exportData.filename, format, {
          pixelRatio: 2,
          backgroundColor: '#ffffff',
        });
      }
      setHiddenData(null);
      setIsOpen(false);
    } catch (err: any) {
      console.error('Image export failed:', err);
      alert(`Failed to download image: ${err?.message || 'Unknown error'}`);
    } finally {
      setIsExporting(false);
      setExportFormat(null);
    }
  };

  return (
    <div className="relative inline-block text-left" ref={menuRef} onClick={(e) => e.stopPropagation()}>
      {/* Offscreen DOM for High-res Image Generation */}
      {hiddenData && (
        <div
          style={{
            position: 'fixed',
            left: '-9999px',
            top: '-9999px',
            width: '794px',
            zIndex: -1,
            pointerEvents: 'none',
            opacity: 0,
          }}
        >
          <div ref={hiddenRenderRef} className="bg-white p-8">
            <EstimatePreview data={hiddenData.data} />
          </div>
        </div>
      )}

      {/* Action Trigger Button */}
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className={`w-8 h-8 rounded-xl flex items-center justify-center transition-all duration-200 cursor-pointer shadow-xs border ${
          isOpen
            ? 'bg-blue-600 text-white border-blue-600 shadow-md shadow-blue-500/25 scale-105'
            : 'bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-750 hover:text-gray-900 dark:hover:text-white hover:border-gray-300 dark:hover:border-gray-600 active:scale-95'
        }`}
        title="Estimate Actions"
      >
        <MoreVertical className="w-4 h-4" />
      </button>

      {/* Dropdown Menu */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, y: openDirection === 'up' ? -6 : 6, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: openDirection === 'up' ? -6 : 6, scale: 0.95 }}
            transition={{ duration: 0.12 }}
            className={`absolute right-0 ${
              openDirection === 'up' ? 'bottom-full mb-2' : 'top-full mt-2'
            } w-60 sm:w-64 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-2xl shadow-2xl p-2 z-50 backdrop-blur-xl space-y-1.5`}
          >
            {/* 1. View Details Option */}
            <button
              type="button"
              onClick={() => {
                setIsOpen(false);
                onView();
              }}
              className="w-full px-3 py-2 rounded-xl hover:bg-blue-50 dark:hover:bg-blue-950/40 text-left flex items-center gap-2.5 transition-colors group cursor-pointer"
            >
              <div className="w-7 h-7 rounded-lg bg-blue-100 dark:bg-blue-900/60 text-blue-600 dark:text-blue-300 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                <Eye className="w-3.5 h-3.5" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold text-gray-900 dark:text-white leading-tight">View Details</p>
                <p className="text-[10px] text-gray-400 leading-tight">Audit items & breakdown</p>
              </div>
            </button>

            {/* 2. Download Section (with 3 Formats: PDF, PNG, JPG) */}
            <div className="px-2.5 py-2 rounded-xl bg-gray-50/80 dark:bg-gray-800/60 border border-gray-100 dark:border-gray-800 space-y-1.5">
              <div className="flex items-center justify-between px-0.5">
                <div className="flex items-center gap-1.5">
                  <div className="w-5 h-5 rounded-md bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                    <Download className="w-3 h-3" />
                  </div>
                  <span className="text-xs font-bold text-gray-800 dark:text-gray-200">Download</span>
                </div>
                <span className="text-[10px] font-bold text-gray-400">3 Formats</span>
              </div>

              <div className="grid grid-cols-3 gap-1">
                {/* PDF */}
                <a
                  href={`/api/estimates/${estimate.id}/pdf`}
                  target="_blank"
                  rel="noreferrer"
                  onClick={() => setIsOpen(false)}
                  className="px-1.5 py-1.5 rounded-lg bg-white dark:bg-gray-700 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 hover:text-emerald-600 text-[11px] font-bold text-gray-700 dark:text-gray-200 border border-gray-200 dark:border-gray-600 text-center transition-all flex items-center justify-center gap-1 shadow-2xs"
                  title="Download PDF"
                >
                  <FileText className="w-3 h-3 text-red-500 shrink-0" />
                  <span>PDF</span>
                </a>

                {/* PNG */}
                <button
                  type="button"
                  onClick={() => handleDownloadImage('png')}
                  disabled={isExporting}
                  className="px-1.5 py-1.5 rounded-lg bg-white dark:bg-gray-700 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 hover:text-emerald-600 text-[11px] font-bold text-gray-700 dark:text-gray-200 border border-gray-200 dark:border-gray-600 text-center transition-all flex items-center justify-center gap-1 shadow-2xs cursor-pointer"
                  title="Download PNG image"
                >
                  {isExporting && exportFormat === 'png' ? (
                    <Loader2 className="w-3 h-3 animate-spin text-emerald-500" />
                  ) : (
                    <FileImage className="w-3 h-3 text-blue-500 shrink-0" />
                  )}
                  <span>PNG</span>
                </button>

                {/* JPG */}
                <button
                  type="button"
                  onClick={() => handleDownloadImage('jpg')}
                  disabled={isExporting}
                  className="px-1.5 py-1.5 rounded-lg bg-white dark:bg-gray-700 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 hover:text-emerald-600 text-[11px] font-bold text-gray-700 dark:text-gray-200 border border-gray-200 dark:border-gray-600 text-center transition-all flex items-center justify-center gap-1 shadow-2xs cursor-pointer"
                  title="Download JPG image"
                >
                  {isExporting && exportFormat === 'jpg' ? (
                    <Loader2 className="w-3 h-3 animate-spin text-emerald-500" />
                  ) : (
                    <FileImage className="w-3 h-3 text-amber-500 shrink-0" />
                  )}
                  <span>JPG</span>
                </button>
              </div>
            </div>

            {/* 3. Edit Estimate Option */}
            <Link
              href={`/sales/estimates?edit=${estimate.id}`}
              onClick={() => setIsOpen(false)}
              className="w-full px-3 py-2 rounded-xl hover:bg-amber-50 dark:hover:bg-amber-950/40 text-left flex items-center gap-2.5 transition-colors group cursor-pointer"
            >
              <div className="w-7 h-7 rounded-lg bg-amber-100 dark:bg-amber-900/60 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                <Edit3 className="w-3.5 h-3.5" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold text-gray-900 dark:text-white leading-tight">Edit Estimate</p>
                <p className="text-[10px] text-gray-400 leading-tight">Party, items, rate & notes</p>
              </div>
            </Link>

            {/* 4. Convert to Challan Option */}
            {estimate.status !== 'CONVERTED' ? (
              <button
                type="button"
                onClick={() => {
                  setIsOpen(false);
                  onConvert?.();
                }}
                className="w-full px-3 py-2 rounded-xl hover:bg-emerald-50 dark:hover:bg-emerald-950/40 text-left flex items-center gap-2.5 transition-colors group cursor-pointer border-t border-gray-100 dark:border-gray-800 pt-2"
              >
                <div className="w-7 h-7 rounded-lg bg-emerald-100 dark:bg-emerald-900/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                  <Truck className="w-3.5 h-3.5" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold text-emerald-700 dark:text-emerald-400 leading-tight">Convert to Challan</p>
                  <p className="text-[10px] text-gray-400 leading-tight">Direct stock dispatch</p>
                </div>
              </button>
            ) : (
              <div className="px-3 py-2 text-[10px] font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-2 bg-emerald-50/50 dark:bg-emerald-950/30 rounded-xl border border-emerald-200/50 dark:border-emerald-800/40">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                <span>Already Converted to Challan</span>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default function EstimateLedgerClient() {
  const [estimates, setEstimates] = useState<EstimateRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Search & Filter State
  const searchParams = useSearchParams();
  const initialSearch = searchParams?.get('search') || '';
  const [searchQuery, setSearchQuery] = useState(initialSearch);

  useEffect(() => {
    const q = searchParams?.get('search');
    if (q) {
      setSearchQuery(q);
    }
  }, [searchParams]);
  const [selectedParty, setSelectedParty] = useState('ALL');
  const [selectedStatus, setSelectedStatus] = useState<string>('ALL');
  const [selectedTimeRange, setSelectedTimeRange] = useState<'ALL' | 'TODAY' | '7DAYS' | 'MONTH'>('ALL');
  const [sortOrder, setSortOrder] = useState<'NEWEST' | 'OLDEST' | 'AMOUNT_HIGH' | 'AMOUNT_LOW'>('NEWEST');
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const filterRef = useRef<HTMLDivElement>(null);

  // Custom Party Dropdown State
  const [isPartyDropdownOpen, setIsPartyDropdownOpen] = useState(false);
  const [partySearch, setPartySearch] = useState('');
  const partyDropdownRef = useRef<HTMLDivElement>(null);

  // Close filter popup on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (filterRef.current && !filterRef.current.contains(e.target as Node)) {
        setIsFilterOpen(false);
        setIsPartyDropdownOpen(false);
      }
    };
    if (isFilterOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isFilterOpen]);

  // Close party dropdown on outside click
  useEffect(() => {
    const handlePartyClickOutside = (e: MouseEvent) => {
      if (partyDropdownRef.current && !partyDropdownRef.current.contains(e.target as Node)) {
        setIsPartyDropdownOpen(false);
      }
    };
    if (isPartyDropdownOpen) {
      document.addEventListener('mousedown', handlePartyClickOutside);
    }
    return () => document.removeEventListener('mousedown', handlePartyClickOutside);
  }, [isPartyDropdownOpen]);

  const activeFiltersCount = useMemo(() => {
    let count = 0;
    if (selectedParty !== 'ALL') count++;
    if (selectedStatus !== 'ALL') count++;
    if (selectedTimeRange !== 'ALL') count++;
    if (sortOrder !== 'NEWEST') count++;
    return count;
  }, [selectedParty, selectedStatus, selectedTimeRange, sortOrder]);

  // Selected Estimate for Detail Modal
  const [detailEstimate, setDetailEstimate] = useState<EstimateRecord | null>(null);

  // Converting Estimate State for Modal
  const [convertingEstimate, setConvertingEstimate] = useState<EstimateRecord | null>(null);

  // Load Estimates Data
  const loadEstimates = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await getEstimates();
      setEstimates(data);
    } catch (err: any) {
      console.error('Failed to load estimates ledger:', err);
      setError(err?.message || 'Failed to load estimates.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadEstimates();
  }, []);

  // Unique Parties for Dropdown Filter
  const uniqueParties = useMemo(() => {
    const map = new Map<string, string>();
    for (const est of estimates) {
      const name = est.business_parties?.party_name?.trim();
      if (name) {
        map.set(name, name);
      }
    }
    return Array.from(map.values()).sort();
  }, [estimates]);

  // Filtered Parties for custom party dropdown search
  const filteredUniqueParties = useMemo(() => {
    if (!partySearch.trim()) return uniqueParties;
    const q = partySearch.toLowerCase().trim();
    return uniqueParties.filter((p) => p.toLowerCase().includes(q));
  }, [uniqueParties, partySearch]);

  // Filtered & Sorted Estimates
  const filteredEstimates = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    const now = new Date();
    const todayStr = now.toISOString().split('T')[0];
    const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

    return estimates.filter((est) => {
      // 1. Search Query Match
      if (q) {
        const estNo = (est.estimate_no || '').toLowerCase();
        const partyName = (est.business_parties?.party_name || '').toLowerCase();
        const phone = (est.business_parties?.phone || '').toLowerCase();
        const gstin = (est.business_parties?.gstin || '').toLowerCase();
        const hasItemMatch = Array.isArray(est.items) && est.items.some((it) => 
          (it.name || '').toLowerCase().includes(q) || 
          (it.shade_code || '').toLowerCase().includes(q)
        );

        if (!estNo.includes(q) && !partyName.includes(q) && !phone.includes(q) && !gstin.includes(q) && !hasItemMatch) {
          return false;
        }
      }

      // 2. Party Filter
      if (selectedParty !== 'ALL') {
        const estParty = (est.business_parties?.party_name || '').trim().toLowerCase();
        if (estParty !== selectedParty.toLowerCase()) {
          return false;
        }
      }

      // 3. Status Filter
      if (selectedStatus !== 'ALL') {
        if ((est.status || 'DRAFT').toUpperCase() !== selectedStatus.toUpperCase()) {
          return false;
        }
      }

      // 4. Time Range Filter
      if (selectedTimeRange !== 'ALL') {
        const estDate = new Date(est.created_at);
        if (selectedTimeRange === 'TODAY') {
          const estDay = est.created_at.split('T')[0];
          if (estDay !== todayStr) return false;
        } else if (selectedTimeRange === '7DAYS') {
          if (estDate < sevenDaysAgo) return false;
        } else if (selectedTimeRange === 'MONTH') {
          if (estDate < thirtyDaysAgo) return false;
        }
      }

      return true;
    }).sort((a, b) => {
      if (sortOrder === 'NEWEST') {
        return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      }
      if (sortOrder === 'OLDEST') {
        return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
      }
      if (sortOrder === 'AMOUNT_HIGH') {
        return Number(b.grand_total) - Number(a.grand_total);
      }
      if (sortOrder === 'AMOUNT_LOW') {
        return Number(a.grand_total) - Number(b.grand_total);
      }
      return 0;
    });
  }, [estimates, searchQuery, selectedParty, selectedStatus, selectedTimeRange, sortOrder]);

  // Overall KPI Summary
  const stats = useMemo(() => {
    const todayStr = new Date().toISOString().split('T')[0];
    let totalValue = 0;
    let todayCount = 0;
    let todayValue = 0;
    let draftCount = 0;
    let convertedCount = 0;

    for (const est of estimates) {
      const amt = Number(est.grand_total) || 0;
      totalValue += amt;

      const isToday = (est.created_at || '').split('T')[0] === todayStr;
      if (isToday) {
        todayCount++;
        todayValue += amt;
      }

      if (est.status === 'CONVERTED') {
        convertedCount++;
      } else {
        draftCount++;
      }
    }

    return {
      totalCount: estimates.length,
      totalValue,
      todayCount,
      todayValue,
      draftCount,
      convertedCount,
    };
  }, [estimates]);

  return (
    <div className="w-full font-sans pb-16 animate-in fade-in duration-300">
      <main className="w-full max-w-[1720px] mx-auto px-4 sm:px-8 pt-6 space-y-6">

        {/* ── Page Header ────────────────────────────────────────────── */}
        <div className="flex items-center justify-between gap-2.5">
          <div className="flex items-center space-x-2.5 sm:space-x-3 min-w-0">
            <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-xl sm:rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-700 flex items-center justify-center shadow-md shadow-blue-500/25 text-white shrink-0">
              <Calculator className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>
            <div className="min-w-0">
              <h1 className="text-lg sm:text-2xl md:text-3xl font-black text-gray-900 dark:text-white tracking-tight truncate">
                Estimate Ledger
              </h1>
              <p className="text-[11px] sm:text-xs md:text-sm text-gray-500 dark:text-gray-400 font-medium truncate">
                Quotations audit & party billing records
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            <button
              onClick={loadEstimates}
              disabled={loading}
              className="p-2 sm:p-2.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 hover:bg-gray-50 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-200 transition-colors shadow-xs cursor-pointer"
              title="Refresh Ledger"
            >
              <RefreshCw className={`w-3.5 h-3.5 sm:w-4 sm:h-4 ${loading ? 'animate-spin text-blue-500' : ''}`} />
            </button>

            <Link
              href="/sales/estimates"
              className="px-3 sm:px-4 py-2 sm:py-2.5 rounded-xl bg-gray-900 hover:bg-black dark:bg-blue-600 dark:hover:bg-blue-700 text-white text-xs sm:text-sm font-bold shadow-md transition-all active:scale-95 flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              <span>Create<span className="hidden sm:inline"> Estimate</span></span>
            </Link>
          </div>
        </div>

        {/* ── KPI Summary Cards ────────────────────────────────────────── */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white dark:bg-gray-900 rounded-2xl p-5 border border-gray-200 dark:border-gray-800 shadow-sm flex flex-col justify-between transition-colors">
            <div className="flex items-center space-x-2 text-blue-600 dark:text-blue-400 mb-2">
              <Calculator className="w-4 h-4" />
              <h3 className="text-xs font-bold uppercase tracking-wider">Total Estimates</h3>
            </div>
            <p className="text-2xl sm:text-3xl font-black text-gray-900 dark:text-white">
              {stats.totalCount} <span className="text-xs font-medium text-gray-500 dark:text-gray-400">quotes</span>
            </p>
            <p className="text-xs font-bold text-gray-400 dark:text-gray-500 mt-1">
              All historical records
            </p>
          </div>

          <div className="bg-white dark:bg-gray-900 rounded-2xl p-5 border border-gray-200 dark:border-gray-800 shadow-sm flex flex-col justify-between transition-colors">
            <div className="flex items-center space-x-2 text-emerald-600 dark:text-emerald-400 mb-2">
              <Clock className="w-4 h-4" />
              <h3 className="text-xs font-bold uppercase tracking-wider">Today&apos;s Estimates</h3>
            </div>
            <p className="text-2xl sm:text-3xl font-black text-gray-900 dark:text-white">
              {stats.todayCount} <span className="text-xs font-medium text-gray-500 dark:text-gray-400">created</span>
            </p>
            <p className="text-xs font-bold text-emerald-600 dark:text-emerald-400 mt-1">
              {stats.todayValue > 0 ? `₹${stats.todayValue.toLocaleString('en-IN')} today` : 'No quotes yet today'}
            </p>
          </div>

          <div className="bg-white dark:bg-gray-900 rounded-2xl p-5 border border-gray-200 dark:border-gray-800 shadow-sm flex flex-col justify-between transition-colors">
            <div className="flex items-center space-x-2 text-indigo-600 dark:text-indigo-400 mb-2">
              <FileSpreadsheet className="w-4 h-4" />
              <h3 className="text-xs font-bold uppercase tracking-wider">Total Quoted Value</h3>
            </div>
            <p className="text-2xl sm:text-3xl font-black text-gray-900 dark:text-white font-mono">
              ₹{stats.totalValue.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
            </p>
            <p className="text-xs font-bold text-gray-400 dark:text-gray-500 mt-1">
              Cumulative quotation amount
            </p>
          </div>

          <div className="bg-white dark:bg-gray-900 rounded-2xl p-5 border border-gray-200 dark:border-gray-800 shadow-sm flex flex-col justify-between transition-colors">
            <div className="flex items-center space-x-2 text-amber-600 dark:text-amber-400 mb-2">
              <CheckCircle2 className="w-4 h-4" />
              <h3 className="text-xs font-bold uppercase tracking-wider">Status Ratio</h3>
            </div>
            <div className="flex items-baseline space-x-2">
              <p className="text-2xl sm:text-3xl font-black text-amber-600 dark:text-amber-400">
                {stats.draftCount}
              </p>
              <span className="text-xs font-bold text-gray-400 dark:text-gray-500">
                drafts / {stats.convertedCount} converted
              </span>
            </div>
            <p className="text-xs font-bold text-gray-400 dark:text-gray-500 mt-1">
              Active quotation pipeline
            </p>
          </div>
        </div>

        {/* ── Main Estimates Table Card ───────────────────────────────── */}
        <div className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 shadow-sm transition-colors">
          <div className="px-5 py-3.5 border-b border-gray-100 dark:border-gray-800 bg-gray-50/70 dark:bg-gray-800/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-t-2xl">
            {/* Left Title & Count */}
            <div className="flex items-center space-x-2.5">
              <h3 className="text-sm font-bold text-gray-900 dark:text-white flex items-center">
                <FileText className="w-4 h-4 text-blue-500 mr-2" />
                Ledger Entries
              </h3>
              <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border border-blue-200/80 dark:border-blue-800/40">
                {filteredEstimates.length} of {estimates.length} Shown
              </span>
            </div>

            {/* Right: Search Input + Filter Popover Button */}
            <div className="flex items-center gap-2">
              {/* Search Bar */}
              <div className="relative w-full sm:w-64 md:w-80">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-400 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search estimate, party, shade..."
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

              {/* Filter Button & Dropdown Popover */}
              <div className="relative" ref={filterRef}>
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
                      className="absolute right-0 mt-2 w-[calc(100vw-2.5rem)] sm:w-96 max-w-sm bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-2xl shadow-2xl p-4 z-50 backdrop-blur-xl space-y-4"
                    >
                      <div className="flex items-center justify-between border-b border-gray-100 dark:border-gray-800 pb-2.5">
                        <div className="flex items-center gap-2">
                          <Filter className="w-4 h-4 text-blue-500" />
                          <h4 className="text-xs font-black text-gray-900 dark:text-white uppercase tracking-wider">
                            Filter Estimates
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
                              setSelectedParty('ALL');
                              setSelectedStatus('ALL');
                              setSelectedTimeRange('ALL');
                              setSortOrder('NEWEST');
                            }}
                            className="text-[11px] font-bold text-red-500 hover:text-red-700 flex items-center gap-1 cursor-pointer"
                          >
                            <X className="w-3 h-3" />
                            <span>Reset All</span>
                          </button>
                        )}
                      </div>

                      {/* 1. Custom Party Filter Dropdown */}
                      <div className="relative" ref={partyDropdownRef}>
                        <label className="text-[11px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-1.5 flex items-center justify-between">
                          <span className="flex items-center gap-1.5">
                            <Building2 className="w-3 h-3 text-blue-500" />
                            <span>Party / Customer</span>
                          </span>
                          {selectedParty !== 'ALL' && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedParty('ALL');
                              }}
                              className="text-[10px] font-bold text-red-500 hover:text-red-700 cursor-pointer"
                            >
                              Clear
                            </button>
                          )}
                        </label>

                        {/* Custom Trigger Button */}
                        <button
                          type="button"
                          onClick={() => setIsPartyDropdownOpen(!isPartyDropdownOpen)}
                          className={`w-full px-3 py-2 bg-gray-50 dark:bg-gray-800/90 border rounded-xl text-xs font-bold flex items-center justify-between transition-all cursor-pointer ${
                            isPartyDropdownOpen
                              ? 'border-blue-500 ring-2 ring-blue-500/20 bg-white dark:bg-gray-800'
                              : 'border-gray-200 dark:border-gray-700 hover:border-gray-300 dark:hover:border-gray-600'
                          }`}
                        >
                          <div className="flex items-center gap-2 truncate pr-2">
                            <div className="w-5 h-5 rounded-md bg-blue-100 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                              <Building2 className="w-3 h-3" />
                            </div>
                            <span className="truncate text-gray-900 dark:text-white">
                              {selectedParty === 'ALL'
                                ? `All Parties (${uniqueParties.length})`
                                : selectedParty}
                            </span>
                          </div>
                          <ChevronDown
                            className={`w-3.5 h-3.5 text-gray-400 shrink-0 transition-transform duration-200 ${
                              isPartyDropdownOpen ? 'rotate-180 text-blue-500' : ''
                            }`}
                          />
                        </button>

                        {/* Custom Dropdown Menu */}
                        <AnimatePresence>
                          {isPartyDropdownOpen && (
                            <motion.div
                              initial={{ opacity: 0, y: 4, scale: 0.98 }}
                              animate={{ opacity: 1, y: 0, scale: 1 }}
                              exit={{ opacity: 0, y: 4, scale: 0.98 }}
                              transition={{ duration: 0.12 }}
                              className="absolute left-0 right-0 mt-1.5 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl shadow-xl p-1.5 z-[60] backdrop-blur-xl flex flex-col"
                            >
                              {/* Search party input if > 3 parties */}
                              {uniqueParties.length > 3 && (
                                <div className="relative mb-1 pb-1 border-b border-gray-100 dark:border-gray-700/80">
                                  <Search className="w-3 h-3 text-gray-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                                  <input
                                    type="text"
                                    value={partySearch}
                                    onChange={(e) => setPartySearch(e.target.value)}
                                    placeholder="Search party..."
                                    className="w-full pl-7 pr-6 py-1 bg-gray-50 dark:bg-gray-900/60 rounded-lg text-[11px] font-bold text-gray-900 dark:text-white placeholder:text-gray-400 outline-none"
                                    onClick={(e) => e.stopPropagation()}
                                  />
                                  {partySearch && (
                                    <button
                                      type="button"
                                      onClick={() => setPartySearch('')}
                                      className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 text-gray-400 hover:text-gray-600"
                                    >
                                      <X className="w-2.5 h-2.5" />
                                    </button>
                                  )}
                                </div>
                              )}

                              <div className="overflow-y-auto max-h-40 space-y-0.5 pr-0.5">
                                {/* All Parties Option */}
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedParty('ALL');
                                    setIsPartyDropdownOpen(false);
                                  }}
                                  className={`w-full px-2.5 py-1.5 rounded-lg text-left text-xs font-bold flex items-center justify-between transition-colors cursor-pointer ${
                                    selectedParty === 'ALL'
                                      ? 'bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400'
                                      : 'text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-700/60'
                                  }`}
                                >
                                  <span className="truncate">🏢 All Parties ({uniqueParties.length})</span>
                                  {selectedParty === 'ALL' && <Check className="w-3.5 h-3.5 text-blue-600 shrink-0" />}
                                </button>

                                {/* Party List */}
                                {filteredUniqueParties.map((p) => {
                                  const isSelected = selectedParty === p;
                                  return (
                                    <button
                                      key={p}
                                      type="button"
                                      onClick={() => {
                                        setSelectedParty(p);
                                        setIsPartyDropdownOpen(false);
                                      }}
                                      className={`w-full px-2.5 py-1.5 rounded-lg text-left text-xs font-bold flex items-center justify-between transition-colors cursor-pointer ${
                                        isSelected
                                          ? 'bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400'
                                          : 'text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-700/60'
                                      }`}
                                    >
                                      <span className="truncate">{p}</span>
                                      {isSelected && <Check className="w-3.5 h-3.5 text-blue-600 shrink-0" />}
                                    </button>
                                  );
                                })}

                                {filteredUniqueParties.length === 0 && (
                                  <p className="text-[11px] text-gray-400 text-center py-2 font-medium">
                                    No party found
                                  </p>
                                )}
                              </div>
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </div>

                      {/* 2. Status Filter */}
                      <div>
                        <label className="text-[11px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
                          <CheckCircle2 className="w-3 h-3 text-blue-500" />
                          <span>Status</span>
                        </label>
                        <div className="grid grid-cols-4 gap-1.5">
                          {(['ALL', 'DRAFT', 'CONVERTED', 'EXPIRED'] as const).map((st) => (
                            <button
                              key={st}
                              type="button"
                              onClick={() => setSelectedStatus(st)}
                              className={`py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer text-center ${
                                selectedStatus === st
                                  ? 'bg-blue-600 text-white shadow-xs'
                                  : 'bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700'
                              }`}
                            >
                              {st === 'ALL' ? 'All' : st}
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* 3. Date Created Range */}
                      <div>
                        <label className="text-[11px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
                          <Calendar className="w-3 h-3 text-blue-500" />
                          <span>Date Created</span>
                        </label>
                        <div className="grid grid-cols-2 gap-1.5">
                          {[
                            { id: 'ALL', label: 'All Time' },
                            { id: 'TODAY', label: "Today" },
                            { id: '7DAYS', label: 'Last 7 Days' },
                            { id: 'MONTH', label: 'Last 30 Days' },
                          ].map((t) => (
                            <button
                              key={t.id}
                              type="button"
                              onClick={() => setSelectedTimeRange(t.id as any)}
                              className={`py-1.5 px-2 rounded-lg text-xs font-bold transition-all cursor-pointer text-center ${
                                selectedTimeRange === t.id
                                  ? 'bg-gray-900 dark:bg-gray-100 text-white dark:text-gray-900 shadow-xs'
                                  : 'bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700'
                              }`}
                            >
                              {t.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* 4. Custom Sort Order Selector */}
                      <div>
                        <label className="text-[11px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
                          <ArrowUpDown className="w-3 h-3 text-blue-500" />
                          <span>Sort By</span>
                        </label>
                        <div className="grid grid-cols-2 gap-1.5">
                          {[
                            { id: 'NEWEST', label: '⚡ Newest First' },
                            { id: 'OLDEST', label: '⏳ Oldest First' },
                            { id: 'AMOUNT_HIGH', label: '💰 Amount: High' },
                            { id: 'AMOUNT_LOW', label: '📉 Amount: Low' },
                          ].map((s) => (
                            <button
                              key={s.id}
                              type="button"
                              onClick={() => setSortOrder(s.id as any)}
                              className={`py-1.5 px-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer text-left flex items-center justify-between border ${
                                sortOrder === s.id
                                  ? 'bg-blue-50 dark:bg-blue-950/50 border-blue-500 text-blue-600 dark:text-blue-400 shadow-xs'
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

                      {/* Close Button */}
                      <button
                        type="button"
                        onClick={() => setIsFilterOpen(false)}
                        className="w-full py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition-all cursor-pointer shadow-xs"
                      >
                        Apply & Close
                      </button>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>
          </div>

          <div className="overflow-x-auto min-h-[460px]">
            <table className="w-full text-left border-collapse">
              <thead className="bg-white dark:bg-gray-900 border-b border-gray-100 dark:border-gray-800 text-[10px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                <tr>
                  <th className="px-5 py-3.5">Estimate No & Date</th>
                  <th className="px-5 py-3.5">Party / Customer</th>
                  <th className="px-5 py-3.5 text-center">Items</th>
                  <th className="px-5 py-3.5 text-right">Taxable Value</th>
                  <th className="px-5 py-3.5 text-right">Grand Total</th>
                  <th className="px-5 py-3.5 text-center">Status</th>
                  <th className="px-5 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50 dark:divide-gray-800/60 text-xs">
                {filteredEstimates.map((est, idx) => {
                  const itemsCount = Array.isArray(est.items) ? est.items.length : 0;
                  const partyName = est.business_parties?.party_name || 'Direct Customer';

                  return (
                    <tr
                      key={est.id}
                      className="hover:bg-blue-50/40 dark:hover:bg-gray-800/40 transition-colors group cursor-pointer"
                      onClick={() => setDetailEstimate(est)}
                    >
                      {/* Estimate No & Date */}
                      <td className="px-5 py-3.5 whitespace-nowrap">
                        <p className="font-mono font-bold text-sm text-gray-900 dark:text-white group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
                          {est.estimate_no}
                        </p>
                        <p className="text-[10px] font-medium text-gray-400 dark:text-gray-500 mt-0.5">
                          {new Date(est.created_at).toLocaleDateString([], {
                            month: 'short',
                            day: 'numeric',
                            year: 'numeric',
                          })}{' '}
                          •{' '}
                          {new Date(est.created_at).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </p>
                      </td>

                      {/* Party Details */}
                      <td className="px-5 py-3.5 whitespace-nowrap">
                        <p className="font-bold text-gray-900 dark:text-white text-sm">
                          {partyName}
                        </p>
                      </td>

                      {/* Items Count & Preview */}
                      <td className="px-5 py-3.5 text-center whitespace-nowrap">
                        <span className="inline-flex items-center px-2.5 py-1 rounded-md text-xs font-bold bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300">
                          {itemsCount} {itemsCount === 1 ? 'item' : 'items'}
                        </span>
                      </td>

                      {/* Taxable Value */}
                      <td className="px-5 py-3.5 text-right whitespace-nowrap font-mono text-gray-600 dark:text-gray-400">
                        {formatIndianCurrency(est.total_taxable_value)}
                      </td>

                      {/* Grand Total */}
                      <td className="px-5 py-3.5 text-right whitespace-nowrap">
                        <span className="font-mono font-black text-sm text-gray-900 dark:text-white">
                          {formatIndianCurrency(est.grand_total)}
                        </span>
                      </td>

                      {/* Status Badge */}
                      <td className="px-5 py-3.5 text-center whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider border ${
                            est.status === 'CONVERTED'
                              ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                              : est.status === 'EXPIRED'
                              ? 'bg-red-100 dark:bg-red-950/60 text-red-700 dark:text-red-300 border-red-200 dark:border-red-800'
                              : 'bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                          }`}
                        >
                          {est.status || 'DRAFT'}
                        </span>
                      </td>

                      {/* Unified Animated Action Menu: View / Download (PDF, PNG, JPG) / Edit */}
                      <td
                        className="px-5 py-3.5 text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="flex items-center justify-end">
                          <EstimateActionMenu
                            estimate={est}
                            onView={() => setDetailEstimate(est)}
                            onConvert={() => setConvertingEstimate(est)}
                            openDirection={filteredEstimates.length > 4 && idx >= filteredEstimates.length - 2 ? 'up' : 'down'}
                          />
                        </div>
                      </td>
                    </tr>
                  );
                })}

                {filteredEstimates.length === 0 && !loading && (
                  <tr>
                    <td colSpan={7} className="px-5 py-16 text-center">
                      <div className="flex flex-col items-center justify-center space-y-3">
                        <div className="p-4 bg-gray-50 dark:bg-gray-800 rounded-full text-gray-400">
                          <Calculator className="w-8 h-8" />
                        </div>
                        <div>
                          <p className="text-base font-bold text-gray-800 dark:text-gray-200">
                            No estimates found matching your search or filters
                          </p>
                          <p className="text-xs text-gray-400 dark:text-gray-500 mt-1 max-w-md mx-auto">
                            Try adjusting your search terms, changing party selection, or resetting the date filters.
                          </p>
                        </div>
                        <Link
                          href="/sales/estimates"
                          className="mt-2 px-4 py-2.5 rounded-xl bg-gray-900 hover:bg-black dark:bg-blue-600 text-white text-xs font-bold transition-all shadow-md flex items-center gap-2"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Create New Estimate</span>
                        </Link>
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

      </main>

      {/* ── Estimate Detail Breakdown Modal ─────────────────────────── */}
      <AnimatePresence>
        {detailEstimate && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-gray-900/60 backdrop-blur-sm overflow-y-auto"
            onClick={() => setDetailEstimate(null)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-white dark:bg-gray-900 rounded-3xl shadow-2xl border border-gray-200 dark:border-gray-800 w-full max-w-3xl overflow-hidden my-auto"
            >
              {/* Modal Header */}
              <div className="px-6 py-4 border-b border-gray-100 dark:border-gray-800 flex items-center justify-between bg-gray-50/70 dark:bg-gray-800/40">
                <div className="flex items-center space-x-3">
                  <div className="p-2 bg-blue-50 dark:bg-blue-950/60 text-blue-600 rounded-xl border border-blue-200 dark:border-blue-900/60">
                    <FileSpreadsheet className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-lg font-black text-gray-900 dark:text-white flex items-center gap-2">
                      {detailEstimate.estimate_no}
                      <span
                        className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-full border ${
                          detailEstimate.status === 'CONVERTED'
                            ? 'bg-emerald-100 text-emerald-700 border-emerald-200'
                            : 'bg-amber-100 text-amber-700 border-amber-200'
                        }`}
                      >
                        {detailEstimate.status || 'DRAFT'}
                      </span>
                    </h2>
                    <p className="text-xs text-gray-400">
                      Created on{' '}
                      {new Date(detailEstimate.created_at).toLocaleString([], {
                        dateStyle: 'medium',
                        timeStyle: 'short',
                      })}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setDetailEstimate(null)}
                  className="p-1.5 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 rounded-xl hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Modal Body */}
              <div className="p-6 space-y-5 max-h-[75vh] overflow-y-auto">
                {/* Party Details Card */}
                <div className="bg-gray-50 dark:bg-gray-800/50 p-4 rounded-2xl border border-gray-100 dark:border-gray-800 flex flex-col sm:flex-row justify-between gap-3">
                  <div>
                    <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">
                      Client / Party
                    </span>
                    <p className="text-base font-black text-gray-900 dark:text-white mt-0.5">
                      {detailEstimate.business_parties?.party_name || 'Direct Customer'}
                    </p>
                    {detailEstimate.business_parties?.address && (
                      <p className="text-xs text-gray-500 mt-1 max-w-md">
                        📍 {detailEstimate.business_parties.address}
                      </p>
                    )}
                  </div>
                  <div className="sm:text-right space-y-1">
                    {detailEstimate.business_parties?.phone && (
                      <p className="text-xs font-bold text-gray-700 dark:text-gray-300">
                        📞 {detailEstimate.business_parties.phone}
                      </p>
                    )}
                    {detailEstimate.business_parties?.gstin && (
                      <p className="text-xs font-mono font-bold text-blue-600 dark:text-blue-400">
                        GST: {detailEstimate.business_parties.gstin}
                      </p>
                    )}
                    {detailEstimate.business_parties?.state && (
                      <p className="text-xs text-gray-400">
                        State: {detailEstimate.business_parties.state}
                      </p>
                    )}
                  </div>
                </div>

                {/* Items Breakdown Table */}
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-gray-400 mb-2">
                    Line Items Breakdown ({Array.isArray(detailEstimate.items) ? detailEstimate.items.length : 0})
                  </h4>
                  <div className="border border-gray-100 dark:border-gray-800 rounded-2xl overflow-hidden">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-gray-50 dark:bg-gray-800/60 border-b border-gray-100 dark:border-gray-800 text-[10px] font-bold text-gray-500 uppercase">
                        <tr>
                          <th className="px-3 py-2.5">Item / Shade</th>
                          <th className="px-3 py-2.5 text-center">Qty</th>
                          <th className="px-3 py-2.5 text-right">Rate</th>
                          <th className="px-3 py-2.5 text-right">Taxable</th>
                          <th className="px-3 py-2.5 text-right">Tax (%)</th>
                          <th className="px-3 py-2.5 text-right">Total</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-50 dark:divide-gray-800/40">
                        {(detailEstimate.items || []).map((it: any, idx: number) => (
                          <tr key={idx} className="hover:bg-gray-50/50 dark:hover:bg-gray-800/30">
                            <td className="px-3 py-2.5">
                              <p className="font-bold text-gray-900 dark:text-white">
                                {it.name || it.shade_code}
                              </p>
                              {it.item_category && (
                                <span className="text-[10px] text-gray-400">
                                  {it.item_category} {it.accessory_name ? `• ${it.accessory_name}` : ''}
                                </span>
                              )}
                            </td>
                            <td className="px-3 py-2.5 text-center font-bold font-mono">
                              {it.qty} {it.unit || 'pcs'}
                            </td>
                            <td className="px-3 py-2.5 text-right font-mono text-gray-600 dark:text-gray-400">
                              ₹{Number(it.rate || 0).toLocaleString()}
                            </td>
                            <td className="px-3 py-2.5 text-right font-mono text-gray-600 dark:text-gray-400">
                              ₹{Number(it.taxable_value || (it.qty * it.rate)).toLocaleString()}
                            </td>
                            <td className="px-3 py-2.5 text-right font-mono text-gray-500">
                              {it.tax_pct || 18}%
                            </td>
                            <td className="px-3 py-2.5 text-right font-mono font-black text-gray-900 dark:text-white">
                              ₹{Number(it.total || 0).toLocaleString()}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Totals Summary */}
                <div className="bg-blue-50/50 dark:bg-blue-950/20 p-4 rounded-2xl border border-blue-100 dark:border-blue-900/40 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2">
                  <div className="text-xs text-gray-500 dark:text-gray-400">
                    <p>Taxable Value: <span className="font-mono font-bold text-gray-800 dark:text-gray-200">{formatIndianCurrency(detailEstimate.total_taxable_value)}</span></p>
                    <p>Total GST Tax: <span className="font-mono font-bold text-gray-800 dark:text-gray-200">{formatIndianCurrency(detailEstimate.total_tax_amount)}</span></p>
                  </div>
                  <div className="sm:text-right">
                    <span className="text-xs font-bold text-gray-500 uppercase tracking-wider block">
                      Grand Total Amount
                    </span>
                    <span className="text-2xl font-black font-mono text-blue-600 dark:text-blue-400">
                      {formatIndianCurrency(detailEstimate.grand_total)}
                    </span>
                  </div>
                </div>

                {/* Notes if available */}
                {detailEstimate.notes && (
                  <div className="p-3 bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/40 rounded-xl text-xs text-amber-800 dark:text-amber-300">
                    <span className="font-bold block mb-0.5">Terms / Notes:</span>
                    <p className="whitespace-pre-line">{detailEstimate.notes}</p>
                  </div>
                )}
              </div>

              {/* Modal Footer Controls */}
              <div className="px-6 py-4 bg-gray-50/70 dark:bg-gray-800/40 border-t border-gray-100 dark:border-gray-800 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <a
                    href={`/api/estimates/${detailEstimate.id}/pdf`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-4 py-2 rounded-xl bg-gray-900 hover:bg-black dark:bg-blue-600 dark:hover:bg-blue-700 text-white text-xs font-bold transition-all shadow-sm flex items-center gap-1.5"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>Open Official PDF</span>
                  </a>

                  {/* Edit Estimate Link */}
                  <Link
                    href={`/sales/estimates?edit=${detailEstimate.id}`}
                    className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold transition-all shadow-sm flex items-center gap-1.5"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Edit Estimate</span>
                  </Link>

                  {/* Convert to Challan Button */}
                  {detailEstimate.status !== 'CONVERTED' ? (
                    <button
                      type="button"
                      onClick={() => {
                        setConvertingEstimate(detailEstimate);
                      }}
                      className="px-4 py-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white text-xs font-bold transition-all shadow-sm flex items-center gap-1.5 cursor-pointer"
                    >
                      <Truck className="w-3.5 h-3.5" />
                      <span>Convert to Challan</span>
                    </button>
                  ) : (
                    <span className="px-3 py-1.5 rounded-xl bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-xs font-bold flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Converted
                    </span>
                  )}

                  {/* Multi-format export trigger */}
                  <DocumentDownloadMenu
                    docType="estimate"
                    docId={detailEstimate.id}
                    pdfUrl={`/api/estimates/${detailEstimate.id}/pdf`}
                    defaultFileName={`FloorBook-EST-${detailEstimate.estimate_no}`}
                    variant="outline"
                    align="left"
                    openDirection="up"
                    triggerLabel="Export PNG / JPG"
                  />

                  {/* WhatsApp & Multi-format Share trigger */}
                  <DocumentShareMenu
                    docType="estimate"
                    docId={detailEstimate.id}
                    pdfUrl={`/api/estimates/${detailEstimate.id}/pdf`}
                    defaultFileName={`FloorBook-EST-${detailEstimate.estimate_no}`}
                    variant="outline"
                    align="left"
                    openDirection="up"
                    triggerLabel="Share"
                    totalAmount={detailEstimate.grand_total}
                  />
                </div>

                <button
                  type="button"
                  onClick={() => setDetailEstimate(null)}
                  className="px-4 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-200 text-xs font-bold transition-colors"
                >
                  Close
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ── Convert to Delivery Challan Modal ────────────────────── */}
      {convertingEstimate && (
        <ConvertToChallanModal
          isOpen={Boolean(convertingEstimate)}
          onClose={() => setConvertingEstimate(null)}
          estimate={convertingEstimate}
          onSuccess={() => {
            loadEstimates();
            if (detailEstimate && detailEstimate.id === convertingEstimate.id) {
              setDetailEstimate({ ...detailEstimate, status: 'CONVERTED' });
            }
          }}
        />
      )}

    </div>
  );
}
