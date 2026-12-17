'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import {
  Archive,
  FileSpreadsheet,
  Loader2,
  AlertCircle,
  CheckCircle2,
  CloudUpload,
  ShieldCheck,
  RefreshCw,
  XCircle,
  ArrowLeft,
} from 'lucide-react';
import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import { getArchivalStats } from '@/app/actions/archival';

interface ArchivalStats {
  readyForArchival: number;
  oldestRecordDate: string;
  estimatedRowsFreed: string;
  targetSheet: string;
}

interface ToastMessage {
  type: 'success' | 'error' | 'info';
  title: string;
  description: string;
}

export default function ArchivalPage() {
  const router = useRouter();

  // State Management
  const [isArchiving, setIsArchiving] = useState(false);
  const [loadingStats, setLoadingStats] = useState(true);
  const [stats, setStats] = useState<ArchivalStats>({
    readyForArchival: 0,
    oldestRecordDate: 'Loading...',
    estimatedRowsFreed: '0 rows',
    targetSheet: 'Loading...',
  });

  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [lastArchivedCount, setLastArchivedCount] = useState<number | null>(null);

  // Load Archival Stats
  const fetchStats = async () => {
    setLoadingStats(true);
    try {
      const data = await getArchivalStats();
      setStats(data);
    } catch (err: any) {
      console.error('Failed to load archival stats:', err);
    } finally {
      setLoadingStats(false);
    }
  };

  useEffect(() => {
    fetchStats();
  }, []);

  // Handle Manual Trigger
  const handleArchiveTrigger = async () => {
    if (isArchiving || stats.readyForArchival === 0) return;

    setIsArchiving(true);
    setToast(null);

    try {
      const response = await fetch('/api/archive', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
      });

      const result = await response.json();

      if (response.ok && (result.success || result.message === 'No records to archive')) {
        const archivedCount = result.archived_count || 0;
        setLastArchivedCount(archivedCount);

        setToast({
          type: 'success',
          title: 'Archival Successful',
          description: result.message || `Successfully transmitted and purged ${archivedCount} records to Google Sheets.`,
        });

        // Refresh stats on screen and router cache
        await fetchStats();
        router.refresh();
      } else {
        setToast({
          type: 'error',
          title: 'Archival Process Interrupted',
          description: result.error || result.details || 'Failed to archive ledger records.',
        });
      }
    } catch (err: any) {
      setToast({
        type: 'error',
        title: 'Connection Error',
        description: err.message || 'Unable to establish connection with archival service.',
      });
    } finally {
      setIsArchiving(false);
    }
  };

  return (
    <div className="w-full max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8 font-sans animate-in fade-in slide-in-from-bottom-2 duration-300">
      {/* Header Section */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-gray-200 dark:border-gray-800">
        <div className="flex items-center space-x-3.5">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-700 flex items-center justify-center shadow-lg shadow-blue-500/20 text-white shrink-0">
            <Archive className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl sm:text-3xl font-black text-gray-900 dark:text-white tracking-tight">Ledger Archival</h1>
              <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20">
                Cold Storage
              </span>
            </div>
            <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400 mt-0.5">90-Day Cold Storage & Google Sheets Synchronization</p>
          </div>
        </div>

        <div className="flex items-center space-x-2">
          <button
            onClick={fetchStats}
            disabled={loadingStats || isArchiving}
            className="px-3.5 py-2 rounded-xl bg-gray-100 hover:bg-gray-200 dark:bg-gray-800 dark:hover:bg-gray-700 border border-gray-200 dark:border-gray-700 text-xs font-bold text-gray-700 dark:text-gray-300 flex items-center gap-2 transition-all disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingStats ? 'animate-spin text-blue-500' : ''}`} />
            Refresh Stats
          </button>

          <Link
            href="/admin"
            className="px-3.5 py-2 rounded-xl bg-gray-100 hover:bg-gray-200 dark:bg-gray-800 dark:hover:bg-gray-700 border border-gray-200 dark:border-gray-700 text-xs font-bold text-gray-700 dark:text-gray-300 flex items-center gap-1.5 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" /> Back
          </Link>
        </div>
      </div>

      {/* Dynamic Toast / Feedback Alert */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: -12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -10, scale: 0.98 }}
            className={`p-4 rounded-2xl border flex items-start justify-between gap-3 shadow-xl ${
              toast.type === 'success'
                ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-500/30 text-emerald-800 dark:text-emerald-300'
                : 'bg-red-50 dark:bg-rose-950/40 border-red-200 dark:border-rose-500/30 text-red-800 dark:text-rose-300'
            }`}
          >
            <div className="flex items-start gap-3">
              {toast.type === 'success' ? (
                <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
              ) : (
                <XCircle className="w-5 h-5 text-red-600 dark:text-rose-400 shrink-0 mt-0.5" />
              )}
              <div>
                <h4 className="text-sm font-bold tracking-tight text-gray-900 dark:text-white">{toast.title}</h4>
                <p className="text-xs text-gray-600 dark:text-slate-300 mt-0.5 leading-relaxed">{toast.description}</p>
              </div>
            </div>

            <button
              onClick={() => setToast(null)}
              className="text-gray-400 hover:text-gray-600 dark:hover:text-white p-1 rounded-lg transition-colors"
            >
              <XCircle className="w-4 h-4" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Info Explainer Card */}
      <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-2xl p-5 flex items-start gap-3.5 shadow-sm">
        <div className="p-2 rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/20 shrink-0">
          <AlertCircle className="w-5 h-5 text-amber-600 dark:text-amber-400" />
        </div>
        <div className="text-xs text-gray-600 dark:text-slate-300 leading-relaxed">
          <p className="font-bold text-gray-900 dark:text-amber-300 mb-1 text-sm">Automated Cold Storage Policy</p>
          <p>
            To maintain sub-millisecond database queries, ledger transactions older than <strong>90 days</strong> are
            safely transmitted to <strong>Google Sheets</strong> via an encrypted webhook before being atomically purged
            from the active PostgreSQL database.
          </p>
        </div>
      </div>

      {/* Main Stats Card */}
      <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-3xl shadow-sm p-6 sm:p-8 relative overflow-hidden">
        <div className="flex items-center justify-between mb-6 pb-4 border-b border-gray-100 dark:border-gray-800">
          <div className="flex items-center gap-2.5">
            <FileSpreadsheet className="w-5 h-5 text-blue-600 dark:text-blue-400" />
            <h2 className="text-base font-bold text-gray-900 dark:text-white tracking-tight">
              Records Ready for Archival (&gt; 90 Days Old)
            </h2>
          </div>

          <span className="text-xs font-mono text-gray-500 dark:text-slate-400 flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
            Atomic Deletion Guard Active
          </span>
        </div>

        {/* Counter Display */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
          <div className="p-5 rounded-2xl bg-gray-50 dark:bg-gray-800/50 border border-gray-200 dark:border-gray-700/60">
            <span className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-slate-400">
              Pending Sync Count
            </span>
            {loadingStats ? (
              <div className="h-9 w-24 bg-gray-200 dark:bg-gray-700 animate-pulse rounded-lg mt-2" />
            ) : (
              <div className="flex items-baseline gap-2 mt-1">
                <span className="text-3xl sm:text-4xl font-black font-mono text-gray-900 dark:text-white">
                  {stats.readyForArchival.toLocaleString()}
                </span>
                <span className="text-xs font-bold text-gray-500 dark:text-slate-400">Rows</span>
              </div>
            )}
          </div>

          <div className="p-5 rounded-2xl bg-gray-50 dark:bg-gray-800/50 border border-gray-200 dark:border-gray-700/60">
            <span className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-slate-400">
              Oldest Record Detected
            </span>
            {loadingStats ? (
              <div className="h-9 w-32 bg-gray-200 dark:bg-gray-700 animate-pulse rounded-lg mt-2" />
            ) : (
              <div className="mt-1">
                <span className="text-lg font-bold font-mono text-gray-900 dark:text-slate-200">
                  {stats.oldestRecordDate}
                </span>
              </div>
            )}
          </div>

          <div className="p-5 rounded-2xl bg-gray-50 dark:bg-gray-800/50 border border-gray-200 dark:border-gray-700/60">
            <span className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-slate-400">
              Target Sync Sheet
            </span>
            {loadingStats ? (
              <div className="h-9 w-32 bg-gray-200 dark:bg-gray-700 animate-pulse rounded-lg mt-2" />
            ) : (
              <div className="mt-1 truncate">
                <span className="text-sm font-bold text-blue-600 dark:text-blue-400 underline decoration-blue-500/30">
                  {stats.targetSheet}
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Action Trigger Button */}
        <div className="pt-4 border-t border-gray-100 dark:border-gray-800 flex flex-col sm:flex-row items-center justify-between gap-4">
          <p className="text-xs text-gray-500 dark:text-slate-400">
            {stats.readyForArchival > 0
              ? 'Clicking below will append rows to Google Sheets, verify row checksums, then purge them.'
              : 'Active ledger is optimized and clean. No records exceed the 90-day cold storage threshold.'}
          </p>

          <button
            onClick={handleArchiveTrigger}
            disabled={isArchiving || stats.readyForArchival === 0}
            className={`w-full sm:w-auto px-6 py-3.5 rounded-xl font-bold text-xs sm:text-sm text-white flex items-center justify-center gap-2.5 transition-all shadow-lg ${
              stats.readyForArchival > 0 && !isArchiving
                ? 'bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 shadow-blue-500/25 active:scale-95 cursor-pointer'
                : 'bg-gray-300 dark:bg-gray-800 text-gray-500 dark:text-gray-500 shadow-none cursor-not-allowed'
            }`}
          >
            {isArchiving ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin text-white" />
                <span>Transmitting to Cloud...</span>
              </>
            ) : (
              <>
                <CloudUpload className="w-4 h-4" />
                <span>Archive & Purge {stats.readyForArchival} Rows</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
