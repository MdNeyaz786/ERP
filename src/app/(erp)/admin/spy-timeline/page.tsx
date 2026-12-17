'use client';

import React, { useEffect, useState } from 'react';
import { Activity, ShieldAlert, FileEdit, Database, GitMerge, ArrowRightLeft, Loader2, AlertCircle, ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { getAuditLogs } from '@/app/actions/audit';
import { format } from 'date-fns';

type AuditLog = {
  id: number;
  user_id: string;
  user_role: string;
  action_type: string;
  target: string;
  details: any;
  created_at: string;
};

export default function SpyTimelinePage() {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchLogs();
  }, []);

  const fetchLogs = async () => {
    setIsLoading(true);
    const res = await getAuditLogs(100);
    if (res.success) {
      setLogs(res.logs || []);
      setError(null);
    } else {
      setError(res.error || 'Failed to fetch audit logs');
    }
    setIsLoading(false);
  };

  const getActionConfig = (actionType: string) => {
    switch (actionType) {
      case 'NUCLEAR_DELETE':
      case 'DELETE':
        return {
          icon: ShieldAlert,
          color: 'text-red-600 dark:text-red-400',
          bg: 'bg-red-50 dark:bg-red-950/50',
          border: 'border-red-200 dark:border-red-800',
        };
      case 'GLOBAL_RENAME':
      case 'RENAME_CATEGORY':
      case 'RENAME_SHADE_CODE':
        return {
          icon: FileEdit,
          color: 'text-fuchsia-600 dark:text-fuchsia-400',
          bg: 'bg-fuchsia-50 dark:bg-fuchsia-950/50',
          border: 'border-fuchsia-200 dark:border-fuchsia-800',
        };
      case 'MERGE_GROUP':
        return {
          icon: GitMerge,
          color: 'text-blue-600 dark:text-blue-400',
          bg: 'bg-blue-50 dark:bg-blue-950/50',
          border: 'border-blue-200 dark:border-blue-800',
        };
      case 'SHIFT_STOCK':
      case 'SHIFT_STOCK_PARTIAL':
        return {
          icon: ArrowRightLeft,
          color: 'text-amber-600 dark:text-amber-400',
          bg: 'bg-amber-50 dark:bg-amber-950/50',
          border: 'border-amber-200 dark:border-amber-800',
        };
      default:
        return {
          icon: Activity,
          color: 'text-emerald-600 dark:text-emerald-400',
          bg: 'bg-emerald-50 dark:bg-emerald-950/50',
          border: 'border-emerald-200 dark:border-emerald-800',
        };
    }
  };

  const renderJsonPayload = (details: any) => {
    if (!details) return null;
    
    let parsed = details;
    if (typeof details === 'string') {
      try {
        parsed = JSON.parse(details);
      } catch (e) {
        return <span className="text-xs text-gray-600 dark:text-gray-400 font-mono">{details}</span>;
      }
    }

    if (typeof parsed !== 'object') {
      return <span className="text-xs text-gray-600 dark:text-gray-400 font-mono">{String(parsed)}</span>;
    }

    return (
      <div className="mt-2 p-3 bg-gray-50 dark:bg-gray-800/80 rounded-xl border border-gray-200 dark:border-gray-700/60 font-mono text-xs overflow-x-auto space-y-1">
        {Object.entries(parsed).map(([key, val]) => (
          <div key={key} className="flex items-start gap-2">
            <span className="font-bold text-gray-700 dark:text-gray-300">{key}:</span>
            <span className="text-gray-900 dark:text-white font-medium">{typeof val === 'object' ? JSON.stringify(val) : String(val)}</span>
          </div>
        ))}
      </div>
    );
  };

  return (
    <div className="w-full max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8 font-sans animate-in fade-in slide-in-from-bottom-2 duration-300">
      {/* Header Section */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-gray-200 dark:border-gray-800">
        <div className="flex items-center space-x-3.5">
          <div className="w-12 h-12 rounded-2xl bg-slate-900 dark:bg-gray-800 border border-gray-800 dark:border-gray-700 flex items-center justify-center shadow-lg shadow-black/20 text-emerald-400 shrink-0">
            <Activity className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center space-x-2">
              <h1 className="text-2xl sm:text-3xl font-black text-gray-900 dark:text-white tracking-tight">Spy Timeline</h1>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800">
                Audit Trail
              </span>
            </div>
            <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400 mt-0.5">Real-time monitor of system actions and data modifications</p>
          </div>
        </div>

        <div className="flex items-center space-x-2">
          <button 
            onClick={fetchLogs}
            disabled={isLoading}
            className="flex items-center justify-center gap-1.5 px-3.5 py-2 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl text-xs font-bold text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors shadow-sm disabled:opacity-50"
          >
            <Activity className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin text-emerald-500' : ''}`} />
            Refresh Feed
          </button>

          <Link
            href="/admin"
            className="px-3.5 py-2 rounded-xl bg-gray-100 hover:bg-gray-200 dark:bg-gray-800 dark:hover:bg-gray-700 border border-gray-200 dark:border-gray-700 text-xs font-bold text-gray-700 dark:text-gray-300 flex items-center gap-1.5 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" /> Back
          </Link>
        </div>
      </div>

      {/* Error State */}
      {error && (
        <div className="p-4 bg-red-50 dark:bg-red-950/50 text-red-800 dark:text-red-300 rounded-xl border border-red-200 dark:border-red-800 flex items-center gap-3">
          <AlertCircle className="w-5 h-5 shrink-0" />
          <span className="font-bold text-xs sm:text-sm">{error}</span>
        </div>
      )}

      {/* Timeline */}
      <div className="relative">
        {/* Vertical Line */}
        <div className="absolute left-[23px] sm:left-[43px] top-4 bottom-4 w-0.5 bg-gray-200 dark:bg-gray-800"></div>

        {isLoading && logs.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 text-gray-400">
            <Loader2 className="w-8 h-8 animate-spin mb-3 text-emerald-500" />
            <p className="text-xs font-semibold">Loading system audit logs...</p>
          </div>
        ) : logs.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 text-gray-400">
            <Activity className="w-12 h-12 mb-3 opacity-30 text-gray-400" />
            <p className="text-xs font-semibold">No audit logs recorded yet.</p>
          </div>
        ) : (
          <div className="space-y-6">
            {logs.map((log) => {
              const config = getActionConfig(log.action_type);
              const Icon = config.icon;
              
              return (
                <div key={log.id} className="relative flex items-start group">
                  {/* Icon Node */}
                  <div className="relative z-10 w-[48px] sm:w-[88px] flex-shrink-0 flex justify-center pt-1.5">
                    <div className={`w-8 h-8 sm:w-10 sm:h-10 rounded-full flex items-center justify-center border-2 border-gray-50 dark:border-gray-900 ${config.bg} ${config.color} shadow-sm group-hover:scale-110 transition-transform duration-200`}>
                      <Icon className="w-4 h-4 sm:w-5 sm:h-5" />
                    </div>
                  </div>

                  {/* Content Card */}
                  <div className="flex-1 min-w-0 bg-white dark:bg-gray-900 p-4 sm:p-5 rounded-2xl shadow-sm border border-gray-200 dark:border-gray-800 hover:border-gray-300 dark:hover:border-gray-700 transition-colors">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-2">
                      <div className="flex items-center gap-2">
                        <span className={`px-2.5 py-0.5 text-xs font-black rounded-lg ${config.bg} ${config.color} border ${config.border} uppercase tracking-wider`}>
                          {log.action_type.replace(/_/g, ' ')}
                        </span>
                        <span className="text-xs font-bold text-gray-500 dark:text-gray-400 flex items-center gap-1">
                          <Database className="w-3.5 h-3.5" />
                          {log.target}
                        </span>
                      </div>
                      <span className="text-xs font-semibold text-gray-400">
                        {format(new Date(log.created_at), 'dd MMM yyyy, hh:mm a')}
                      </span>
                    </div>
                    
                    <div className="mt-3">
                      <div className="mb-2 flex items-center gap-2 flex-wrap text-xs">
                        <span className="text-gray-500 dark:text-gray-400 font-medium">Executed by:</span>
                        <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-bold bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 border border-gray-200 dark:border-gray-700">
                          {log.user_role || 'User'}
                        </span>
                        <span className="inline-flex items-center text-[11px] font-bold text-indigo-700 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-800 px-2 py-0.5 rounded-md truncate max-w-full">
                          {log.details?.user_email || `(${log.user_id?.substring(0, 8)}...)`}
                        </span>
                      </div>
                      
                      {/* JSON Payload Renderer */}
                      {renderJsonPayload(Object.fromEntries(Object.entries(log.details || {}).filter(([k]) => k !== 'user_email')))}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
