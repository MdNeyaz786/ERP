'use client';

import React, { useState, useEffect, useTransition, useMemo, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Search, ArrowDownRight, ArrowUpRight, AlertTriangle, Package,
  Boxes, ShieldAlert, FileText, Settings, RefreshCw, History,
  TrendingUp, Building2, CheckCircle2, ChevronRight, LayoutGrid,
  Layers, Lock, Sparkles, Filter, X, Zap, Calculator, Plus, Loader2, Truck
} from 'lucide-react';
import {
  getDashboardStats,
  getRecentTransactions,
  getLowStockAlerts,
  getRecentEstimates,
  submitReturnOrDamage,
  type DashboardSummary,
  type RecentTxnFeedItem,
  type DashboardEstimateItem,
  type SubmitReturnDamagePayload
} from '@/app/actions/dashboard';
import { getEstimateById } from '@/app/actions/estimates';
import ConvertToChallanModal from '@/components/shared/ConvertToChallanModal';
import type { TransactionType } from '@/types/erp';
import { ENABLE_PANELS, ENABLE_FLOORING } from '@/config/erpFeatures';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

export interface GroupedFeedItem {
  id: string;
  transaction_type: TransactionType;
  created_at: string;
  group_name: string;
  shade_code: string;
  party_name?: string;
  remarks?: string;
  flooring_qty: number;
  has_flooring: boolean;
  panel_qty: number;
  has_panel: boolean;
  l_profile_qty: number;
  has_l_profile: boolean;
  u_profile_qty: number;
  has_u_profile: boolean;
  other_items: { name: string; qty: number }[];
  total_qty: number;
  raw_items: RecentTxnFeedItem[];
}

export default function V2CommandCenterDashboard() {
  const pathname = usePathname();
  const [navigatingTo, setNavigatingTo] = useState<string | null>(null);

  // Clear navigating state when route transitions
  useEffect(() => {
    setNavigatingTo(null);
  }, [pathname]);

  // Stats state
  const [stats, setStats] = useState<DashboardSummary | null>(null);
  const [alerts, setAlerts] = useState<any[]>([]);
  const [feed, setFeed] = useState<RecentTxnFeedItem[]>([]);
  const [estimates, setEstimates] = useState<DashboardEstimateItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedFeedItem, setSelectedFeedItem] = useState<GroupedFeedItem | null>(null);

  // Group individual ledger entries by shade + transaction event
  const groupedFeed = useMemo(() => {
    const groups: GroupedFeedItem[] = [];

    for (const item of feed) {
      const itemTime = new Date(item.created_at).getTime();
      
      const cat = (item.item_category || '').toLowerCase().trim();
      const acc = (item.accessory_name || '').toLowerCase().trim();
      
      const isL = acc.includes('l-') || acc.includes('l ') || acc === 'l' || acc.startsWith('l profile') || acc.startsWith('l-profile') || cat.includes('l-profile');
      const isU = acc.includes('u-') || acc.includes('u ') || acc === 'u' || acc.startsWith('u profile') || acc.startsWith('u-profile') || cat.includes('u-profile');
      const isFlooring = !isL && !isU && cat.includes('flooring');
      const isPanel = !isL && !isU && !isFlooring && (cat.includes('panel') || (!acc && cat !== 'accessory'));

      // Match an existing group within ~10 minutes with same shade, type, and party
      const match = groups.find(g => 
        g.shade_code.toLowerCase() === item.shade_code.toLowerCase() &&
        g.transaction_type === item.transaction_type &&
        Math.abs(new Date(g.created_at).getTime() - itemTime) < 600000 &&
        (g.party_name || '') === (item.party_name || '')
      );

      if (match) {
        if (isFlooring) {
          match.flooring_qty += item.quantity;
          match.has_flooring = true;
        } else if (isPanel) {
          match.panel_qty += item.quantity;
          match.has_panel = true;
        } else if (isL) {
          match.l_profile_qty += item.quantity;
          match.has_l_profile = true;
        } else if (isU) {
          match.u_profile_qty += item.quantity;
          match.has_u_profile = true;
        } else {
          match.other_items.push({
            name: item.accessory_name || item.item_category,
            qty: item.quantity
          });
        }
        match.total_qty += item.quantity;
        if (item.remarks && !match.remarks) match.remarks = item.remarks;
        match.raw_items.push(item);
      } else {
        const newGroup: GroupedFeedItem = {
          id: item.id,
          transaction_type: item.transaction_type,
          created_at: item.created_at,
          group_name: item.group_name,
          shade_code: item.shade_code,
          party_name: item.party_name,
          remarks: item.remarks,
          flooring_qty: isFlooring ? item.quantity : 0,
          has_flooring: isFlooring,
          panel_qty: isPanel ? item.quantity : 0,
          has_panel: isPanel,
          l_profile_qty: isL ? item.quantity : 0,
          has_l_profile: isL,
          u_profile_qty: isU ? item.quantity : 0,
          has_u_profile: isU,
          other_items: (!isFlooring && !isPanel && !isL && !isU) ? [{
            name: item.accessory_name || item.item_category,
            qty: item.quantity
          }] : [],
          total_qty: item.quantity,
          raw_items: [item]
        };
        groups.push(newGroup);
      }
    }

    return groups;
  }, [feed]);

  // Group filter state & options
  const [selectedGroup, setSelectedGroup] = useState<string>('ALL');
  const [isGroupFilterOpen, setIsGroupFilterOpen] = useState(false);
  const groupFilterRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (groupFilterRef.current && !groupFilterRef.current.contains(e.target as Node)) {
        setIsGroupFilterOpen(false);
      }
    };
    if (isGroupFilterOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isGroupFilterOpen]);

  const groupFilterOptions = useMemo(() => {
    const set = new Set<string>();
    for (const item of groupedFeed) {
      const grp = (item.group_name || 'Uncategorized').trim();
      if (grp) set.add(grp);
    }
    return Array.from(set).sort();
  }, [groupedFeed]);

  const filteredFeed = useMemo(() => {
    if (selectedGroup === 'ALL') return groupedFeed;
    return groupedFeed.filter(
      (item) => (item.group_name || 'Uncategorized').trim().toLowerCase() === selectedGroup.toLowerCase()
    );
  }, [groupedFeed, selectedGroup]);

  // Return / Damage Utility State
  const [showUtility, setShowUtility] = useState(false);
  const [utilityPending, startUtilityTransition] = useTransition();
  const [utilPayload, setUtilPayload] = useState<SubmitReturnDamagePayload>({
    group_name: '',
    shade_code: '',
    item_category: 'Panel',
    accessory_name: '',
    quantity: 0,
    transaction_type: 'RETURN',
    remarks: ''
  });
  const [utilMsg, setUtilMsg] = useState<{type: 'error' | 'success', text: string} | null>(null);

  // Convert to Challan State in Dashboard
  const [convertingEstimate, setConvertingEstimate] = useState<any | null>(null);
  const [loadingEstimateId, setLoadingEstimateId] = useState<string | null>(null);

  const handleDashboardConvert = async (estimateId: string) => {
    try {
      setLoadingEstimateId(estimateId);
      const fullEst = await getEstimateById(estimateId);
      if (fullEst) {
        setConvertingEstimate(fullEst);
      }
    } catch (err) {
      console.error('Failed to load estimate for conversion:', err);
    } finally {
      setLoadingEstimateId(null);
    }
  };

  // Load backend stats
  const loadData = async () => {
    setLoading(true);
    try {
      const [s, f, a, e] = await Promise.all([
        getDashboardStats(),
        getRecentTransactions(),
        getLowStockAlerts(),
        getRecentEstimates(),
      ]);
      setStats(s);
      setFeed(f);
      setAlerts(a);
      setEstimates(e);
    } catch (err) {
      console.error('Failed to load dashboard:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleUtilitySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setUtilMsg(null);
    startUtilityTransition(async () => {
      const res = await submitReturnOrDamage(utilPayload);
      if (res.success) {
        setUtilMsg({ type: 'success', text: `Successfully processed ${utilPayload.transaction_type}` });
        setUtilPayload({ ...utilPayload, quantity: 0, remarks: '' });
        loadData(); // refresh dashboard
        setTimeout(() => setUtilMsg(null), 3000);
      } else {
        setUtilMsg({ type: 'error', text: res.error || 'Failed to process' });
      }
    });
  };

  return (
    <div className="w-full font-sans pb-12 animate-in fade-in duration-300">
      <main className="w-full max-w-[1720px] mx-auto px-3 sm:px-5 pt-5 space-y-6">
        
        {/* KPI Grid */}
        <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 xl:gap-3.5">
          <div className="bg-gradient-to-br from-blue-600 to-indigo-700 rounded-2xl p-3.5 xl:p-4 text-white shadow-lg shadow-blue-500/20 flex flex-col justify-between">
            <div>
              <div className="flex items-center space-x-1.5 text-blue-200 mb-1">
                <Boxes className="w-4 h-4 shrink-0" />
                <h3 className="text-[11px] font-bold uppercase tracking-wider truncate">Godown Volume</h3>
              </div>
              {loading ? (
                <div className="h-8 w-20 bg-white/20 animate-pulse rounded mt-2"></div>
              ) : (
                <p className="text-2xl font-black">{(stats?.totalGodownPcs || 0).toLocaleString()} <span className="text-xs font-medium text-blue-200">pcs</span></p>
              )}
            </div>
            <div className="mt-3 flex items-center justify-between gap-1 border-t border-white/20 pt-2.5">
              <span className="text-[10.5px] xl:text-[11px] font-bold text-blue-100 whitespace-nowrap truncate min-w-0">{stats?.uniqueGroupsCount || 0} Groups</span>
              <Link href="/inventory/matrix" className="text-[10.5px] xl:text-[11px] bg-white/20 hover:bg-white/30 px-2 py-0.5 rounded-full font-bold transition-colors whitespace-nowrap shrink-0">
                Matrix &rarr;
              </Link>
            </div>
          </div>

          <div className="bg-white dark:bg-gray-900 rounded-2xl p-3.5 xl:p-4 border border-gray-200 dark:border-gray-800 shadow-sm flex flex-col justify-between transition-colors">
            <div>
              <div className="flex items-center space-x-1.5 text-emerald-600 dark:text-emerald-400 mb-2">
                <ArrowDownRight className="w-4 h-4 shrink-0" />
                <h3 className="text-[11px] font-bold uppercase tracking-wider truncate">Today&apos;s Inward</h3>
              </div>
              <p className="text-2xl font-black text-gray-900 dark:text-white">{stats?.todayInwardPcs.toLocaleString() || 0} <span className="text-xs font-medium text-gray-500 dark:text-gray-400">pcs</span></p>
            </div>
            <div className="mt-3 flex items-center justify-between gap-1 border-t border-gray-100 dark:border-gray-800/80 pt-2.5">
              <span className="text-[10.5px] xl:text-[11px] font-bold text-gray-400 dark:text-gray-500 whitespace-nowrap truncate min-w-0">{stats?.todayInwardCount || 0} entries</span>
              <Link
                href="/inventory/inward"
                onClick={() => setNavigatingTo('/inventory/inward')}
                className="hidden sm:inline-flex items-center gap-0.5 text-[10.5px] xl:text-[11px] font-bold text-emerald-600 dark:text-emerald-400 hover:underline whitespace-nowrap shrink-0"
              >
                <span>Add Items</span>
                {navigatingTo === '/inventory/inward' ? (
                  <Loader2 className="w-3 h-3 animate-spin text-emerald-600 dark:text-emerald-400" />
                ) : (
                  <span className="text-[11px] font-mono">&rarr;</span>
                )}
              </Link>
            </div>
          </div>

          <div className="bg-white dark:bg-gray-900 rounded-2xl p-3.5 xl:p-4 border border-gray-200 dark:border-gray-800 shadow-sm flex flex-col justify-between transition-colors">
            <div>
              <div className="flex items-center space-x-1.5 text-blue-600 dark:text-blue-400 mb-2">
                <ArrowUpRight className="w-4 h-4 shrink-0" />
                <h3 className="text-[11px] font-bold uppercase tracking-wider truncate">Today&apos;s Outward</h3>
              </div>
              <p className="text-2xl font-black text-gray-900 dark:text-white">{stats?.todayOutwardPcs.toLocaleString() || 0} <span className="text-xs font-medium text-gray-500 dark:text-gray-400">pcs</span></p>
            </div>
            <div className="mt-3 flex items-center justify-between gap-1 border-t border-gray-100 dark:border-gray-800/80 pt-2.5">
              <span className="text-[10.5px] xl:text-[11px] font-bold text-gray-400 dark:text-gray-500 whitespace-nowrap truncate min-w-0">{stats?.todayOutwardCount || 0} challans</span>
              <Link
                href="/inventory/outward"
                onClick={() => setNavigatingTo('/inventory/outward')}
                className="hidden sm:inline-flex items-center gap-0.5 text-[10.5px] xl:text-[11px] font-bold text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap shrink-0"
              >
                <span>Create Challan</span>
                {navigatingTo === '/inventory/outward' ? (
                  <Loader2 className="w-3 h-3 animate-spin text-blue-600 dark:text-blue-400" />
                ) : (
                  <span className="text-[11px] font-mono">&rarr;</span>
                )}
              </Link>
            </div>
          </div>

          <div className="bg-white dark:bg-gray-900 rounded-2xl p-3.5 xl:p-4 border border-gray-200 dark:border-gray-800 shadow-sm flex flex-col justify-between transition-colors">
            <div>
              <div className="flex items-center space-x-1.5 text-amber-600 dark:text-amber-400 mb-2">
                <RefreshCw className="w-4 h-4 shrink-0" />
                <h3 className="text-[11px] font-bold uppercase tracking-wider truncate">Today&apos;s Returns</h3>
              </div>
              <p className="text-2xl font-black text-gray-900 dark:text-white">{stats?.todayReturnPcs.toLocaleString() || 0} <span className="text-xs font-medium text-gray-500 dark:text-gray-400">pcs</span></p>
            </div>
            <div className="mt-3 flex items-center justify-between gap-1 border-t border-gray-100 dark:border-gray-800/80 pt-2.5">
              <span className="text-[10.5px] xl:text-[11px] font-bold text-gray-400 dark:text-gray-500 whitespace-nowrap truncate min-w-0">Restocked</span>
              <Link
                href="/inventory/return"
                onClick={() => setNavigatingTo('/inventory/return')}
                className="hidden sm:inline-flex items-center gap-0.5 text-[10.5px] xl:text-[11px] font-bold text-amber-600 dark:text-amber-400 hover:underline whitespace-nowrap shrink-0"
              >
                <span>Record Return</span>
                {navigatingTo === '/inventory/return' ? (
                  <Loader2 className="w-3 h-3 animate-spin text-amber-600 dark:text-amber-400" />
                ) : (
                  <span className="text-[11px] font-mono">&rarr;</span>
                )}
              </Link>
            </div>
          </div>

          <div className="bg-white dark:bg-gray-900 rounded-2xl p-3.5 xl:p-4 border border-gray-200 dark:border-gray-800 shadow-sm flex flex-col justify-between transition-colors">
            <div>
              <div className="flex items-center space-x-1.5 text-red-600 dark:text-red-400 mb-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <h3 className="text-[11px] font-bold uppercase tracking-wider truncate">Damages</h3>
              </div>
              <p className="text-2xl font-black text-gray-900 dark:text-white">{stats?.todayDamagePcs.toLocaleString() || 0} <span className="text-xs font-medium text-gray-500 dark:text-gray-400">pcs</span></p>
            </div>
            <div className="mt-3 flex items-center justify-between gap-1 border-t border-gray-100 dark:border-gray-800/80 pt-2.5">
              <span className="text-[10.5px] xl:text-[11px] font-bold text-gray-400 dark:text-gray-500 whitespace-nowrap truncate min-w-0">Deducted</span>
              <Link
                href="/inventory/damage"
                onClick={() => setNavigatingTo('/inventory/damage')}
                className="hidden sm:inline-flex items-center gap-0.5 text-[10.5px] xl:text-[11px] font-bold text-red-600 dark:text-red-400 hover:underline whitespace-nowrap shrink-0"
              >
                <span>Record Damage</span>
                {navigatingTo === '/inventory/damage' ? (
                  <Loader2 className="w-3 h-3 animate-spin text-red-600 dark:text-red-400" />
                ) : (
                  <span className="text-[11px] font-mono">&rarr;</span>
                )}
              </Link>
            </div>
          </div>

          <div className="bg-white dark:bg-gray-900 rounded-2xl p-3.5 xl:p-4 border border-gray-200 dark:border-gray-800 shadow-sm flex flex-col justify-between transition-all group hover:border-indigo-400 dark:hover:border-indigo-600 hover:shadow-md">
            <div>
              <div className="flex items-center space-x-1.5 text-indigo-600 dark:text-indigo-400 mb-2">
                <Calculator className="w-4 h-4 shrink-0" />
                <h3 className="text-[11px] font-bold uppercase tracking-wider truncate">Today&apos;s Estimates</h3>
              </div>
              <p className="text-2xl font-black text-gray-900 dark:text-white">
                {stats?.todayEstimatesCount || 0} <span className="text-xs font-medium text-gray-500 dark:text-gray-400">quotes</span>
              </p>
            </div>
            <div className="mt-3 flex items-center justify-between gap-1 border-t border-gray-100 dark:border-gray-800/80 pt-2.5">
              <span className="text-[10.5px] xl:text-[11px] font-bold text-gray-400 dark:text-gray-500 whitespace-nowrap truncate min-w-0">
                {stats?.todayEstimatesAmount ? `₹${stats.todayEstimatesAmount.toLocaleString('en-IN')}` : `${stats?.totalEstimatesCount || 0} total`}
              </span>
              <Link
                href="/sales/estimates"
                onClick={() => setNavigatingTo('/sales/estimates')}
                className="hidden sm:inline-flex items-center gap-0.5 text-[10.5px] xl:text-[11px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline whitespace-nowrap shrink-0"
              >
                <span>Create Estimate</span>
                {navigatingTo === '/sales/estimates' ? (
                  <Loader2 className="w-3 h-3 animate-spin text-indigo-600 dark:text-indigo-400 shrink-0" />
                ) : (
                  <span className="text-[11px] font-mono">&rarr;</span>
                )}
              </Link>
            </div>
          </div>
        </section>

        {/* Mobile Quick Action Buttons (Below 6 KPI Boxes, Only on Phone Screen) */}
        <div className="grid grid-cols-2 gap-3 sm:hidden">
          <Link
            href="/inventory/outward"
            onClick={() => setNavigatingTo('/inventory/outward')}
            className="p-3.5 rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-700 text-white shadow-md shadow-blue-500/20 active:scale-95 transition-all flex items-center justify-between"
          >
            <div className="flex items-center space-x-2.5 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-white/20 flex items-center justify-center shrink-0">
                <ArrowUpRight className="w-4 h-4 text-white" />
              </div>
              <div className="min-w-0 text-left">
                <p className="text-xs font-black tracking-tight leading-tight">Create Challan</p>
                <p className="text-[10px] text-blue-100 font-medium leading-tight">Dispatch Outward</p>
              </div>
            </div>
            {navigatingTo === '/inventory/outward' ? (
              <Loader2 className="w-4 h-4 animate-spin text-white shrink-0 ml-1" />
            ) : (
              <ChevronRight className="w-4 h-4 text-white/80 shrink-0 ml-1" />
            )}
          </Link>

          <Link
            href="/sales/estimates"
            onClick={() => setNavigatingTo('/sales/estimates')}
            className="p-3.5 rounded-2xl bg-gradient-to-br from-gray-900 to-gray-800 dark:from-gray-800 dark:to-gray-750 text-white shadow-md shadow-black/20 border border-gray-700/50 active:scale-95 transition-all flex items-center justify-between"
          >
            <div className="flex items-center space-x-2.5 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-white/10 dark:bg-blue-600/30 flex items-center justify-center shrink-0">
                <Plus className="w-4 h-4 text-white" />
              </div>
              <div className="min-w-0 text-left">
                <p className="text-xs font-black tracking-tight leading-tight">Create Estimate</p>
                <p className="text-[10px] text-gray-300 font-medium leading-tight">New Quotation</p>
              </div>
            </div>
            {navigatingTo === '/sales/estimates' ? (
              <Loader2 className="w-4 h-4 animate-spin text-white shrink-0 ml-1" />
            ) : (
              <ChevronRight className="w-4 h-4 text-white/80 shrink-0 ml-1" />
            )}
          </Link>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          
          {/* Low Stock Alerts (Slimmer & Focused) */}
          <div className="lg:col-span-5 xl:col-span-4 bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 shadow-sm overflow-hidden transition-colors">
            <div className="px-5 py-4 border-b border-gray-100 dark:border-gray-800 bg-gray-50/70 dark:bg-gray-800/50 flex items-center justify-between">
              <h3 className="text-sm font-bold text-gray-900 dark:text-white flex items-center">
                <ShieldAlert className="w-4 h-4 text-red-500 mr-2" />
                Critical Low Stock Alerts
              </h3>
              <span className="bg-red-100 dark:bg-red-950/60 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-900/60 text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider">
                {stats?.outOfStockCount || 0} Out of Stock
              </span>
            </div>
            <div className="p-0 max-h-[460px] overflow-y-auto">
              <table className="w-full text-left border-collapse">
                <thead className="bg-white dark:bg-gray-900 sticky top-0 border-b border-gray-100 dark:border-gray-800 text-[10px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider z-10">
                  <tr>
                    <th className="px-5 py-3">Item</th>
                    <th className="px-5 py-3 text-right">Stock</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50 dark:divide-gray-800/60">
                  {alerts.map((a, i) => (
                    <tr key={i} className="hover:bg-red-50/50 dark:hover:bg-gray-800/40 transition-colors group">
                      <td className="px-5 py-3">
                        <p className="text-sm font-bold text-gray-900 dark:text-white group-hover:text-red-600 dark:group-hover:text-red-400">{a.shade_code} <span className="text-gray-400 dark:text-gray-500 font-medium text-xs ml-1">{a.group_name}</span></p>
                        <p className="text-[10px] font-bold text-gray-500 dark:text-gray-400 mt-0.5">{a.item_category === 'Accessory' && a.accessory_name ? a.accessory_name : a.item_category}</p>
                      </td>
                      <td className="px-5 py-3 text-right">
                        <span className={`inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-black border ${
                          a.total_pcs === 0 
                            ? 'bg-red-100 dark:bg-red-950/60 text-red-700 dark:text-red-300 border-red-200 dark:border-red-900/60' 
                            : 'bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-900/60'
                        }`}>
                          {a.total_pcs} pcs
                        </span>
                      </td>
                    </tr>
                  ))}
                  {alerts.length === 0 && (
                     <tr><td colSpan={2} className="px-5 py-8 text-center text-sm text-gray-500 dark:text-gray-400 font-medium">All stock levels look healthy!</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Recent Transaction Feed (Expanded & Grouped by Shade) */}
          <div className="lg:col-span-7 xl:col-span-8 bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 shadow-sm overflow-hidden transition-colors">
            <div className="px-5 py-3.5 border-b border-gray-100 dark:border-gray-800 bg-gray-50/70 dark:bg-gray-800/50 flex items-center justify-between gap-3">
              <div className="flex items-center space-x-2.5">
                <h3 className="text-sm font-bold text-gray-900 dark:text-white flex items-center">
                  <History className="w-4 h-4 text-indigo-500 mr-2" />
                  Live Ledger Feed
                </h3>
                <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 border border-indigo-200/80 dark:border-indigo-800/40">
                  {filteredFeed.length}{selectedGroup !== 'ALL' ? ` / ${groupedFeed.length}` : ''}
                </span>
              </div>

              {/* Compact Filter Popup Button (Right Side) */}
              <div className="relative" ref={groupFilterRef}>
                <button
                  type="button"
                  onClick={() => setIsGroupFilterOpen((prev) => !prev)}
                  className={`px-2.5 py-1.5 rounded-xl border text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer shadow-xs ${
                    selectedGroup !== 'ALL'
                      ? 'bg-indigo-50 dark:bg-indigo-950/60 border-indigo-300 dark:border-indigo-700 text-indigo-600 dark:text-indigo-400'
                      : 'bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700'
                  }`}
                  title="Filter by Group"
                >
                  <Filter className={`w-3.5 h-3.5 ${selectedGroup !== 'ALL' ? 'text-indigo-600 dark:text-indigo-400' : 'text-gray-500 dark:text-gray-400'}`} />
                  <span className="text-xs font-bold">
                    {selectedGroup !== 'ALL' ? selectedGroup : 'Filter'}
                  </span>
                  {selectedGroup !== 'ALL' && (
                    <span className="w-1.5 h-1.5 rounded-full bg-indigo-600 dark:bg-indigo-400 shrink-0" />
                  )}
                </button>

                {/* Floating Popup Dropdown */}
                <AnimatePresence>
                  {isGroupFilterOpen && (
                    <motion.div
                      initial={{ opacity: 0, scale: 0.95, y: 6 }}
                      animate={{ opacity: 1, scale: 1, y: 0 }}
                      exit={{ opacity: 0, scale: 0.95, y: 6 }}
                      transition={{ duration: 0.15 }}
                      className="absolute right-0 mt-2 w-52 bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 shadow-2xl py-1.5 z-40 overflow-hidden"
                    >
                      <div className="px-3.5 py-2 border-b border-gray-100 dark:border-gray-800 flex items-center justify-between">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400 dark:text-gray-500">
                          Filter Group
                        </span>
                        {selectedGroup !== 'ALL' && (
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedGroup('ALL');
                              setIsGroupFilterOpen(false);
                            }}
                            className="text-[10px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                          >
                            Reset
                          </button>
                        )}
                      </div>

                      <div className="max-h-60 overflow-y-auto py-1">
                        {/* Option: All Groups */}
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedGroup('ALL');
                            setIsGroupFilterOpen(false);
                          }}
                          className={`w-full text-left px-3.5 py-2 text-xs font-bold flex items-center justify-between hover:bg-gray-50 dark:hover:bg-gray-800/60 transition-colors cursor-pointer ${
                            selectedGroup === 'ALL'
                              ? 'text-indigo-600 dark:text-indigo-400 bg-indigo-50/50 dark:bg-indigo-950/30'
                              : 'text-gray-700 dark:text-gray-300'
                          }`}
                        >
                          <span>All Groups</span>
                          {selectedGroup === 'ALL' && (
                            <CheckCircle2 className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
                          )}
                        </button>

                        {/* Individual Groups (Without counts) */}
                        {groupFilterOptions.map((grpName) => {
                          const isSelected = selectedGroup.toLowerCase() === grpName.toLowerCase();
                          return (
                            <button
                              key={grpName}
                              type="button"
                              onClick={() => {
                                setSelectedGroup(grpName);
                                setIsGroupFilterOpen(false);
                              }}
                              className={`w-full text-left px-3.5 py-2 text-xs font-bold flex items-center justify-between hover:bg-gray-50 dark:hover:bg-gray-800/60 transition-colors cursor-pointer ${
                                isSelected
                                  ? 'text-indigo-600 dark:text-indigo-400 bg-indigo-50/50 dark:bg-indigo-950/30'
                                  : 'text-gray-700 dark:text-gray-300'
                              }`}
                            >
                              <span className="truncate">{grpName}</span>
                              {isSelected && (
                                <CheckCircle2 className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>
            <div className="p-0 max-h-[460px] overflow-y-auto">
              <table className="w-full text-left border-collapse">
                <thead className="bg-white dark:bg-gray-900 sticky top-0 border-b border-gray-100 dark:border-gray-800 text-[10px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider z-10">
                  <tr>
                    <th className="px-4 py-3">Type & Time</th>
                    <th className="px-4 py-3">Shade / Group</th>
                    {ENABLE_PANELS && !ENABLE_FLOORING ? (
                      <>
                        <th className="px-3 py-3 text-center">Panel</th>
                        <th className="px-3 py-3 text-center">L Profile</th>
                        <th className="px-3 py-3 text-center">U Profile</th>
                      </>
                    ) : (
                      <th className="px-4 py-3">Breakdown</th>
                    )}
                    <th className="px-4 py-3 text-right">Total Qty</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50 dark:divide-gray-800/60">
                  {filteredFeed.map((f, i) => {
                    const isPositive = f.transaction_type === 'INWARD' || f.transaction_type === 'RETURN_RESTOCKED';
                    const sign = isPositive ? '+' : (f.transaction_type === 'RETURN_DAMAGED' ? '' : '-');
                    const qtyColor = isPositive ? 'text-emerald-600 dark:text-emerald-400' : (f.transaction_type === 'RETURN_DAMAGED' ? 'text-gray-500 dark:text-gray-400' : 'text-red-600 dark:text-red-400');
                    const badgeBg = isPositive ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200/80 dark:border-emerald-800/40' : 'bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 border-red-200/80 dark:border-red-800/40';

                    return (
                      <tr 
                        key={f.id || i} 
                        onClick={() => setSelectedFeedItem(f)}
                        className="hover:bg-gray-50 dark:hover:bg-gray-800/40 transition-colors cursor-pointer group"
                      >
                        <td className="px-4 py-3">
                          <span className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider border ${
                            f.transaction_type === 'INWARD' ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-900/60' :
                            f.transaction_type === 'OUTWARD' ? 'bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-900/60' :
                            f.transaction_type === 'RETURN_RESTOCKED' ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-900/60' :
                            'bg-red-100 dark:bg-red-950/60 text-red-700 dark:text-red-300 border-red-200 dark:border-red-900/60'
                          }`}>
                            {f.transaction_type}
                          </span>
                          <p className="text-[10px] font-medium text-gray-400 dark:text-gray-500 mt-1 whitespace-nowrap">
                            {new Date(f.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} • {new Date(f.created_at).toLocaleDateString([], { month: 'numeric', day: 'numeric' })}
                          </p>
                          {f.party_name && (
                            <p className="text-[10px] font-bold text-blue-600 dark:text-blue-400 truncate max-w-[130px]" title={f.party_name}>
                              {f.party_name}
                            </p>
                          )}
                        </td>

                        <td className="px-4 py-3">
                          <p className="text-sm font-black text-gray-900 dark:text-white group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
                            {f.shade_code === 'COMMON' ? 'Group Accessory' : f.shade_code}
                          </p>
                          <p className="text-[10px] font-bold text-gray-500 dark:text-gray-400">
                            {f.group_name}
                          </p>
                          {ENABLE_PANELS && !ENABLE_FLOORING && f.other_items.length > 0 && (
                            <div className="flex flex-wrap gap-1 mt-1">
                              {f.other_items.map((oi, oidx) => (
                                <span key={oi.name + oidx} className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200/80 dark:border-amber-800/50">
                                  {oi.name}: {sign}{oi.qty} pcs
                                </span>
                              ))}
                            </div>
                          )}
                        </td>

                        {ENABLE_PANELS && !ENABLE_FLOORING ? (
                          <>
                            {/* Panel Qty */}
                            <td className="px-3 py-3 text-center">
                              {f.has_panel ? (
                                <span className={`inline-block font-mono text-xs font-black px-2 py-0.5 rounded-md border ${badgeBg}`}>
                                  {sign}{f.panel_qty}
                                </span>
                              ) : (
                                <span className="text-gray-300 dark:text-gray-600 font-bold text-sm">—</span>
                              )}
                            </td>

                            {/* L-Profile Qty */}
                            <td className="px-3 py-3 text-center">
                              {f.has_l_profile ? (
                                <span className={`inline-block font-mono text-xs font-black px-2 py-0.5 rounded-md border ${badgeBg}`}>
                                  {sign}{f.l_profile_qty}
                                </span>
                              ) : (
                                <span className="text-gray-300 dark:text-gray-600 font-bold text-sm">—</span>
                              )}
                            </td>

                            {/* U-Profile Qty */}
                            <td className="px-3 py-3 text-center">
                              {f.has_u_profile ? (
                                <span className={`inline-block font-mono text-xs font-black px-2 py-0.5 rounded-md border ${badgeBg}`}>
                                  {sign}{f.u_profile_qty}
                                </span>
                              ) : (
                                <span className="text-gray-300 dark:text-gray-600 font-bold text-sm">—</span>
                              )}
                            </td>
                          </>
                        ) : (
                          <td className="px-4 py-3">
                            <div className="flex flex-wrap items-center gap-1.5">
                              {f.has_flooring && (
                                <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-md bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 border border-blue-200/80 dark:border-blue-800/60">
                                  Flooring: <span className="font-mono font-extrabold">{sign}{f.flooring_qty}</span>
                                </span>
                              )}
                              {f.has_panel && (
                                <span className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-md border ${badgeBg}`}>
                                  Panel: <span className="font-mono font-extrabold">{sign}{f.panel_qty}</span>
                                </span>
                              )}
                              {f.has_l_profile && (
                                <span className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-md border ${badgeBg}`}>
                                  L-Profile: <span className="font-mono font-extrabold">{sign}{f.l_profile_qty}</span>
                                </span>
                              )}
                              {f.has_u_profile && (
                                <span className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-md border ${badgeBg}`}>
                                  U-Profile: <span className="font-mono font-extrabold">{sign}{f.u_profile_qty}</span>
                                </span>
                              )}
                              {f.other_items.map((oi, oidx) => (
                                <span key={oi.name + oidx} className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-md bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200/80 dark:border-amber-800/50">
                                  {oi.name}: <span className="font-mono font-extrabold">{sign}{oi.qty}</span>
                                </span>
                              ))}
                              {!f.has_flooring && !f.has_panel && !f.has_l_profile && !f.has_u_profile && f.other_items.length === 0 && (
                                <span className="text-gray-300 dark:text-gray-600 font-bold text-sm">—</span>
                              )}
                            </div>
                          </td>
                        )}

                        {/* Total Qty */}
                        <td className="px-4 py-3 text-right">
                          <span className={`text-sm font-black font-mono ${qtyColor}`}>
                            {sign}{f.total_qty}
                            <span className="text-[10px] font-bold text-gray-400 dark:text-gray-500 ml-1">pcs</span>
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                  {filteredFeed.length === 0 && (
                    <tr>
                      <td colSpan={ENABLE_PANELS && !ENABLE_FLOORING ? 6 : 4} className="px-5 py-8 text-center text-sm text-gray-500 dark:text-gray-400 font-medium">
                        {selectedGroup === 'ALL'
                          ? 'No recent transactions.'
                          : `No recent transactions found for group "${selectedGroup}".`}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Estimates / Quotations Box */}
        <section className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 shadow-sm overflow-hidden transition-colors">
          <div className="px-5 py-3.5 border-b border-gray-100 dark:border-gray-800 bg-gray-50/70 dark:bg-gray-800/50 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center space-x-2.5">
              <h3 className="text-sm font-bold text-gray-900 dark:text-white flex items-center">
                <Calculator className="w-4 h-4 text-blue-500 mr-2" />
                Recent Estimates & Quotations
              </h3>
            </div>

            <div className="flex items-center gap-2">
              <Link
                href="/sales/estimates/ledger"
                onClick={() => setNavigatingTo('/sales/estimates/ledger')}
                className="px-3.5 py-1.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 hover:bg-gray-50 dark:hover:bg-gray-750 text-gray-700 dark:text-gray-200 text-xs font-bold transition-colors flex items-center gap-1 cursor-pointer"
              >
                <span>Full Ledger</span>
                {navigatingTo === '/sales/estimates/ledger' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-indigo-600 dark:text-indigo-400" />
                ) : (
                  <ChevronRight className="w-3.5 h-3.5 text-gray-400" />
                )}
              </Link>
            </div>
          </div>

          <div className="p-0 overflow-x-auto max-h-[380px] overflow-y-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-white dark:bg-gray-900 border-b border-gray-100 dark:border-gray-800 text-[10px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                <tr>
                  <th className="px-5 py-3">Estimate No</th>
                  <th className="px-5 py-3">Party / Customer</th>
                  <th className="px-5 py-3 text-center">Items</th>
                  <th className="px-5 py-3 text-right">Grand Total</th>
                  <th className="px-5 py-3 text-center">Status</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50 dark:divide-gray-800/60 text-xs">
                {estimates.map((est, idx) => (
                  <tr key={est.id} className="hover:bg-blue-50/40 dark:hover:bg-gray-800/40 transition-colors group">
                    <td className="px-5 py-3.5 whitespace-nowrap">
                      <Link
                        href={`/sales/estimates/ledger?search=${encodeURIComponent(est.estimate_no)}`}
                        onClick={() => setNavigatingTo('/sales/estimates/ledger')}
                        className="font-mono font-bold text-gray-900 dark:text-white hover:text-blue-600 dark:hover:text-blue-400 transition-colors inline-block"
                        title="View in Ledger"
                      >
                        {est.estimate_no}
                      </Link>
                      <p className="text-[10px] font-medium text-gray-400 dark:text-gray-500 mt-0.5">
                        {new Date(est.created_at).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })} • {new Date(est.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </p>
                    </td>

                    <td className="px-5 py-3.5">
                      <p className="font-bold text-gray-900 dark:text-white">
                        {est.party_name}
                      </p>
                      {est.party_phone && (
                        <p className="text-[10px] text-gray-400 dark:text-gray-500 mt-0.5">
                          {est.party_phone}
                        </p>
                      )}
                    </td>

                    <td className="px-5 py-3.5 text-center whitespace-nowrap">
                      <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-bold bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300">
                        {est.items_count} {est.items_count === 1 ? 'item' : 'items'}
                      </span>
                    </td>

                    <td className="px-5 py-3.5 text-right whitespace-nowrap">
                      <span className="font-mono font-black text-sm text-gray-900 dark:text-white">
                        ₹{est.grand_total.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </span>
                    </td>

                    <td className="px-5 py-3.5 text-center whitespace-nowrap">
                      <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider border ${
                        est.status === 'CONVERTED'
                          ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                          : est.status === 'EXPIRED'
                          ? 'bg-red-100 dark:bg-red-950/60 text-red-700 dark:text-red-300 border-red-200 dark:border-red-800'
                          : 'bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                      }`}>
                        {est.status}
                      </span>
                    </td>

                    <td className="px-5 py-3.5 text-right whitespace-nowrap">
                      <div className="flex items-center justify-end gap-2">
                        {est.status === 'CONVERTED' ? (
                          <span className="px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-xs font-semibold inline-flex items-center gap-1 cursor-default opacity-85">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                            Converted
                          </span>
                        ) : (
                          <button
                            type="button"
                            disabled={loadingEstimateId === est.id}
                            onClick={() => handleDashboardConvert(est.id)}
                            className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white text-xs font-semibold transition-all inline-flex items-center gap-1 shadow-xs cursor-pointer"
                            title="Convert Estimate to Delivery Challan"
                          >
                            {loadingEstimateId === est.id ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin text-white" />
                            ) : (
                              <Truck className="w-3.5 h-3.5" />
                            )}
                            <span>Convert</span>
                          </button>
                        )}

                        <Link
                          href={`/sales/estimates/ledger?search=${encodeURIComponent(est.estimate_no)}`}
                          onClick={() => setNavigatingTo('/sales/estimates/ledger')}
                          className="px-3 py-1.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 hover:bg-blue-50 dark:hover:bg-blue-950/40 text-gray-700 dark:text-gray-200 hover:text-blue-600 dark:hover:text-blue-400 text-xs font-bold transition-all inline-flex items-center gap-1 shadow-2xs hover:border-blue-300 dark:hover:border-blue-700 active:scale-95 cursor-pointer group/link"
                        >
                          <span>View in Ledger</span>
                          {navigatingTo === '/sales/estimates/ledger' ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-600 dark:text-blue-400" />
                          ) : (
                            <ChevronRight className="w-3.5 h-3.5 text-gray-400 group-hover/link:text-blue-500 group-hover/link:translate-x-0.5 transition-all" />
                          )}
                        </Link>
                      </div>
                    </td>
                  </tr>
                ))}

                {estimates.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-5 py-10 text-center">
                      <div className="flex flex-col items-center justify-center space-y-2">
                        <div className="p-3 bg-gray-50 dark:bg-gray-800 rounded-full text-gray-400">
                          <Calculator className="w-6 h-6" />
                        </div>
                        <p className="text-sm font-bold text-gray-700 dark:text-gray-300">
                          No estimates recorded yet
                        </p>
                        <p className="text-xs text-gray-400 dark:text-gray-500 max-w-sm">
                          Create quotation estimates for your clients with auto-pricing and PDF exports.
                        </p>
                        <Link
                          href="/sales/estimates"
                          className="mt-2 px-4 py-2 rounded-xl bg-gray-900 hover:bg-black dark:bg-blue-600 text-white text-xs font-bold transition-all shadow-sm flex items-center gap-1.5"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Create First Estimate</span>
                        </Link>
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

      </main>

      {/* Return / Damage Modal Utility */}
      <AnimatePresence>
        {showUtility && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-gray-900/60 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="bg-white dark:bg-gray-900 rounded-2xl shadow-2xl border border-gray-200 dark:border-gray-800 w-full max-w-md overflow-hidden"
            >
              <div className="px-6 py-4 border-b border-gray-100 dark:border-gray-800 flex items-center justify-between bg-gray-50/50 dark:bg-gray-800/40">
                <h2 className="text-lg font-bold text-gray-900 dark:text-white flex items-center">
                  <Zap className="w-5 h-5 mr-2 text-amber-500" />
                  Return & Damage Utility
                </h2>
                <button onClick={() => setShowUtility(false)} className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-6">
                {utilMsg && (
                  <div className={`mb-4 p-3 rounded-lg text-sm font-bold flex items-center ${utilMsg.type === 'error' ? 'bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-800' : 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'}`}>
                    {utilMsg.text}
                  </div>
                )}
                
                <form onSubmit={handleUtilitySubmit} className="space-y-4">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">Group Name</label>
                      <input type="text" required value={utilPayload.group_name} onChange={e=>setUtilPayload({...utilPayload, group_name: e.target.value})} className="w-full px-3 py-2 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg text-sm font-bold text-gray-900 dark:text-white focus:bg-white dark:focus:bg-gray-800 focus:ring-2 focus:ring-amber-500 outline-none" />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">Shade Code</label>
                      <input type="text" required value={utilPayload.shade_code} onChange={e=>setUtilPayload({...utilPayload, shade_code: e.target.value})} className="w-full px-3 py-2 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg text-sm font-bold text-gray-900 dark:text-white uppercase focus:bg-white dark:focus:bg-gray-800 focus:ring-2 focus:ring-amber-500 outline-none" />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">Category</label>
                      <select value={utilPayload.item_category} onChange={e=>setUtilPayload({...utilPayload, item_category: e.target.value})} className="w-full px-3 py-2 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg text-sm font-bold text-gray-900 dark:text-white focus:bg-white dark:focus:bg-gray-800 focus:ring-2 focus:ring-amber-500 outline-none">
                        <option value="Panel">Panel</option>
                        <option value="L-Patti">L-Patti</option>
                        <option value="U-Patti">U-Patti</option>
                        <option value="Accessory">Accessory</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">Quantity</label>
                      <input type="number" required min={1} value={utilPayload.quantity || ''} onChange={e=>setUtilPayload({...utilPayload, quantity: parseInt(e.target.value) || 0})} className="w-full px-3 py-2 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg text-sm font-bold text-gray-900 dark:text-white focus:bg-white dark:focus:bg-gray-800 focus:ring-2 focus:ring-amber-500 outline-none" />
                    </div>
                  </div>

                  {utilPayload.item_category === 'Accessory' && (
                    <div>
                      <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">Accessory Name</label>
                      <input type="text" required value={utilPayload.accessory_name || ''} onChange={e=>setUtilPayload({...utilPayload, accessory_name: e.target.value})} className="w-full px-3 py-2 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg text-sm font-bold text-gray-900 dark:text-white focus:bg-white dark:focus:bg-gray-800 focus:ring-2 focus:ring-amber-500 outline-none" />
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">Transaction Type</label>
                    <div className="flex bg-gray-100 dark:bg-gray-800 p-1 rounded-lg">
                      <button type="button" onClick={()=>setUtilPayload({...utilPayload, transaction_type: 'RETURN'})} className={`flex-1 py-1.5 text-xs font-bold rounded-md transition-all ${utilPayload.transaction_type === 'RETURN' ? 'bg-white dark:bg-gray-900 shadow-sm text-amber-600 dark:text-amber-400' : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200'}`}>
                        Return (Adds to Stock)
                      </button>
                      <button type="button" onClick={()=>setUtilPayload({...utilPayload, transaction_type: 'DAMAGE'})} className={`flex-1 py-1.5 text-xs font-bold rounded-md transition-all ${utilPayload.transaction_type === 'DAMAGE' ? 'bg-white dark:bg-gray-900 shadow-sm text-red-600 dark:text-red-400' : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200'}`}>
                        Damage (Deducts Stock)
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">Remarks / Reason</label>
                    <textarea required value={utilPayload.remarks} onChange={e=>setUtilPayload({...utilPayload, remarks: e.target.value})} rows={2} className="w-full px-3 py-2 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg text-sm font-medium text-gray-900 dark:text-white focus:bg-white dark:focus:bg-gray-800 focus:ring-2 focus:ring-amber-500 outline-none resize-none" placeholder="e.g. Broken in transit"></textarea>
                  </div>

                  <button disabled={utilityPending} type="submit" className="w-full py-3 bg-gray-900 dark:bg-blue-600 hover:bg-black dark:hover:bg-blue-700 text-white text-sm font-bold rounded-xl shadow-lg transition-transform active:scale-95 disabled:bg-gray-300 dark:disabled:bg-gray-800">
                    {utilityPending ? 'Processing...' : `Submit ${utilPayload.transaction_type}`}
                  </button>
                </form>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Transaction Details Modal */}
      <AnimatePresence>
        {selectedFeedItem && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-gray-900/60 backdrop-blur-sm" onClick={() => setSelectedFeedItem(null)}>
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-white dark:bg-gray-900 rounded-2xl shadow-2xl border border-gray-200 dark:border-gray-800 w-full max-w-md overflow-hidden"
            >
              <div className="px-6 py-4 border-b border-gray-100 dark:border-gray-800 flex items-center justify-between bg-gray-50/50 dark:bg-gray-800/40">
                <h2 className="text-lg font-bold text-gray-900 dark:text-white flex items-center">
                  <FileText className="w-5 h-5 mr-2 text-indigo-500" />
                  Transaction Details
                </h2>
                <button onClick={() => setSelectedFeedItem(null)} className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-6 space-y-5">
                {/* Header Tag */}
                <div className="flex items-center justify-between">
                  <span className={`inline-flex items-center px-2.5 py-1 rounded text-xs font-bold uppercase tracking-wider border ${
                    selectedFeedItem.transaction_type === 'INWARD' ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-900/60' :
                    selectedFeedItem.transaction_type === 'OUTWARD' ? 'bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-900/60' :
                    selectedFeedItem.transaction_type === 'RETURN_RESTOCKED' ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-900/60' :
                    'bg-red-100 dark:bg-red-950/60 text-red-700 dark:text-red-300 border-red-200 dark:border-red-900/60'
                  }`}>
                    {selectedFeedItem.transaction_type}
                  </span>
                  <p className="text-xs font-bold text-gray-400 dark:text-gray-500">
                    {new Date(selectedFeedItem.created_at).toLocaleString()}
                  </p>
                </div>

                {/* Product Info */}
                <div className="bg-gray-50 dark:bg-gray-800/50 p-4 rounded-xl border border-gray-100 dark:border-gray-800">
                  <p className="text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-1">Product Shade</p>
                  <p className="text-xl font-black text-gray-900 dark:text-white">
                    {selectedFeedItem.shade_code === 'COMMON' ? 'Group Accessory' : selectedFeedItem.shade_code}
                  </p>
                  <p className="text-xs font-semibold text-gray-500 dark:text-gray-400 mt-0.5">{selectedFeedItem.group_name}</p>
                </div>

                {/* Category Breakdown Card */}
                <div className="bg-gray-50/70 dark:bg-gray-800/40 p-4 rounded-xl border border-gray-200/80 dark:border-gray-700/80 space-y-2">
                  <p className="text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-2">Category Breakdown</p>
                  {selectedFeedItem.has_flooring && (
                    <div className="p-2.5 rounded-lg bg-white dark:bg-gray-900 border border-blue-100 dark:border-blue-900/50 flex items-center justify-between">
                      <p className="text-[11px] font-bold text-blue-600 dark:text-blue-400 uppercase">Flooring</p>
                      <p className="text-sm font-black text-gray-900 dark:text-white font-mono">
                        {selectedFeedItem.flooring_qty} pcs
                      </p>
                    </div>
                  )}
                  {ENABLE_PANELS && (selectedFeedItem.has_panel || selectedFeedItem.has_l_profile || selectedFeedItem.has_u_profile) && (
                    <div className="grid grid-cols-3 gap-2 text-center">
                      <div className="p-2.5 rounded-lg bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800">
                        <p className="text-[10px] font-bold text-gray-400 uppercase">Panel</p>
                        <p className="text-sm font-black text-gray-900 dark:text-white">
                          {selectedFeedItem.has_panel ? `${selectedFeedItem.panel_qty} pcs` : '—'}
                        </p>
                      </div>
                      <div className="p-2.5 rounded-lg bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800">
                        <p className="text-[10px] font-bold text-gray-400 uppercase">L Profile</p>
                        <p className="text-sm font-black text-gray-900 dark:text-white">
                          {selectedFeedItem.has_l_profile ? `${selectedFeedItem.l_profile_qty} pcs` : '—'}
                        </p>
                      </div>
                      <div className="p-2.5 rounded-lg bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800">
                        <p className="text-[10px] font-bold text-gray-400 uppercase">U Profile</p>
                        <p className="text-sm font-black text-gray-900 dark:text-white">
                          {selectedFeedItem.has_u_profile ? `${selectedFeedItem.u_profile_qty} pcs` : '—'}
                        </p>
                      </div>
                    </div>
                  )}
                  {selectedFeedItem.other_items.length > 0 && (
                    <div className={`${(selectedFeedItem.has_flooring || selectedFeedItem.has_panel || selectedFeedItem.has_l_profile || selectedFeedItem.has_u_profile) ? 'pt-2 border-t border-gray-200 dark:border-gray-700' : ''} space-y-1`}>
                      {selectedFeedItem.other_items.map((oi, idx) => (
                        <div key={idx} className="flex justify-between text-xs py-0.5">
                          <span className="font-semibold text-gray-600 dark:text-gray-400">{oi.name}:</span>
                          <span className="font-black text-gray-900 dark:text-white font-mono">{oi.qty} pcs</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Party Info */}
                {selectedFeedItem.party_name && (
                  <div className="bg-blue-50 dark:bg-blue-900/20 p-4 rounded-xl border border-blue-100 dark:border-blue-800/40">
                    <p className="text-xs font-bold text-blue-600 dark:text-blue-400 uppercase tracking-wider mb-1">Party / Dealer</p>
                    <p className="text-sm font-bold text-gray-900 dark:text-white">{selectedFeedItem.party_name}</p>
                  </div>
                )}

                {/* Quantity */}
                <div className="flex items-center justify-between border-b border-gray-100 dark:border-gray-800 pb-4">
                  <span className="text-sm font-bold text-gray-700 dark:text-gray-300">Total Quantity:</span>
                  <span className={`text-xl font-black font-mono ${
                    selectedFeedItem.transaction_type === 'INWARD' || selectedFeedItem.transaction_type === 'RETURN_RESTOCKED' ? 'text-emerald-600 dark:text-emerald-400' : 
                    selectedFeedItem.transaction_type === 'RETURN_DAMAGED' ? 'text-gray-500 dark:text-gray-400' : 'text-red-600 dark:text-red-400'
                  }`}>
                    {selectedFeedItem.transaction_type === 'INWARD' || selectedFeedItem.transaction_type === 'RETURN_RESTOCKED' ? '+' : 
                     selectedFeedItem.transaction_type === 'RETURN_DAMAGED' ? '' : '-'}{selectedFeedItem.total_qty} pcs
                  </span>
                </div>

                {/* Remarks */}
                <div>
                  <span className="text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-2 block">Remarks / Reason</span>
                  <p className="text-sm font-medium text-gray-700 dark:text-gray-300 leading-relaxed bg-amber-50 dark:bg-amber-950/20 text-amber-900 dark:text-amber-200 p-3 rounded-lg border border-amber-100 dark:border-amber-900/40">
                    {selectedFeedItem.remarks || 'No remarks provided.'}
                  </p>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Convert to Challan Modal in Dashboard */}
      {convertingEstimate && (
        <ConvertToChallanModal
          isOpen={Boolean(convertingEstimate)}
          onClose={() => setConvertingEstimate(null)}
          estimate={convertingEstimate}
          onSuccess={() => {
            loadData();
            setConvertingEstimate(null);
          }}
        />
      )}

    </div>
  );
}
