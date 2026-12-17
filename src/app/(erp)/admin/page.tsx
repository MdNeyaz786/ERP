'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ShieldCheck, Database, Archive, Activity, Loader2, Settings, ArrowRight, Package, FolderTree, Bot, UserPlus } from 'lucide-react';

export default function AdminDashboard() {
  const router = useRouter();
  const [loadingModule, setLoadingModule] = useState<string | null>(null);

  const handleNavigation = (module: string, path: string) => {
    setLoadingModule(module);
    router.push(path);
  };

  return (
    <div className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8 font-sans animate-in fade-in slide-in-from-bottom-2 duration-300">
      {/* Header */}
      <div className="flex items-center space-x-3.5 pb-6 border-b border-gray-200 dark:border-gray-800">
        <div className="w-12 h-12 rounded-2xl bg-indigo-600 flex items-center justify-center shadow-lg shadow-indigo-500/20 text-white shrink-0">
          <ShieldCheck className="w-6 h-6" />
        </div>
        <div>
          <div className="flex items-center space-x-2">
            <h1 className="text-2xl sm:text-3xl font-black text-gray-900 dark:text-white tracking-tight">
              Admin Control Panel
            </h1>
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-red-50 dark:bg-red-950/50 text-red-600 dark:text-red-400 border border-red-200 dark:border-red-800">
              Restricted Area
            </span>
          </div>
          <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400 mt-0.5">
            Architecture Control, Database Corrections, Cold Storage & System Audit Logs
          </p>
        </div>
      </div>

      {/* Grid of Admin Tools */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-2 gap-6">
        {/* Module 1: Company & ERP Settings */}
        <div 
          onClick={() => handleNavigation('settings', '/admin/settings')} 
          className="bg-white dark:bg-gray-900 rounded-2xl p-6 border border-gray-200 dark:border-gray-800 shadow-sm hover:shadow-md hover:border-blue-500/50 dark:hover:border-blue-500/50 transition-all cursor-pointer group flex flex-col justify-between"
        >
          <div>
            <div className="flex items-center justify-between mb-4">
              <div className="p-3 bg-blue-50 dark:bg-blue-950/60 rounded-xl group-hover:bg-blue-100 dark:group-hover:bg-blue-900/60 transition-colors">
                {loadingModule === 'settings' ? (
                  <Loader2 className="w-6 h-6 text-blue-600 dark:text-blue-400 animate-spin" />
                ) : (
                  <Settings className="w-6 h-6 text-blue-600 dark:text-blue-400" />
                )}
              </div>
              <ArrowRight className="w-4 h-4 text-gray-400 group-hover:text-blue-600 dark:group-hover:text-blue-400 group-hover:translate-x-1 transition-all" />
            </div>
            <h3 className="font-extrabold text-base text-gray-900 dark:text-white mb-1.5">Company & ERP Settings</h3>
            <p className="text-xs text-gray-500 dark:text-gray-400 leading-relaxed">
              Manage enterprise business profile, bank accounts, dynamic UPI ID, billing T&C, and E-Way bill credentials.
            </p>
          </div>
          <div className="mt-4 pt-3 border-t border-gray-100 dark:border-gray-800 flex items-center text-[11px] font-bold text-blue-600 dark:text-blue-400">
            <span>Configure Global Parameters →</span>
          </div>
        </div>

        {/* Module 2: Surgical Strike */}
        <div 
          onClick={() => handleNavigation('surgical', '/admin/surgical-strike')} 
          className="bg-white dark:bg-gray-900 rounded-2xl p-6 border border-gray-200 dark:border-gray-800 shadow-sm hover:shadow-md hover:border-amber-500/50 dark:hover:border-amber-500/50 transition-all cursor-pointer group flex flex-col justify-between"
        >
          <div>
            <div className="flex items-center justify-between mb-4">
              <div className="p-3 bg-amber-50 dark:bg-amber-950/60 rounded-xl group-hover:bg-amber-100 dark:group-hover:bg-amber-900/60 transition-colors">
                {loadingModule === 'surgical' ? (
                  <Loader2 className="w-6 h-6 text-amber-600 dark:text-amber-400 animate-spin" />
                ) : (
                  <Database className="w-6 h-6 text-amber-600 dark:text-amber-400" />
                )}
              </div>
              <ArrowRight className="w-4 h-4 text-gray-400 group-hover:text-amber-600 dark:group-hover:text-amber-400 group-hover:translate-x-1 transition-all" />
            </div>
            <h3 className="font-extrabold text-base text-gray-900 dark:text-white mb-1.5">Surgical Strike</h3>
            <p className="text-xs text-gray-500 dark:text-gray-400 leading-relaxed">
              Safe category rename, group merging, inter-group stock shifting, and shade code updates with full transaction safety.
            </p>
          </div>
          <div className="mt-4 pt-3 border-t border-gray-100 dark:border-gray-800 flex items-center text-[11px] font-bold text-amber-600 dark:text-amber-400">
            <span>Open Correction Tools →</span>
          </div>
        </div>

        {/* Module 3: Ledger Archival */}
        <div 
          onClick={() => handleNavigation('archival', '/admin/archival')} 
          className="bg-white dark:bg-gray-900 rounded-2xl p-6 border border-gray-200 dark:border-gray-800 shadow-sm hover:shadow-md hover:border-indigo-500/50 dark:hover:border-indigo-500/50 transition-all cursor-pointer group flex flex-col justify-between"
        >
          <div>
            <div className="flex items-center justify-between mb-4">
              <div className="p-3 bg-indigo-50 dark:bg-indigo-950/60 rounded-xl group-hover:bg-indigo-100 dark:group-hover:bg-indigo-900/60 transition-colors">
                {loadingModule === 'archival' ? (
                  <Loader2 className="w-6 h-6 text-indigo-600 dark:text-indigo-400 animate-spin" />
                ) : (
                  <Archive className="w-6 h-6 text-indigo-600 dark:text-indigo-400" />
                )}
              </div>
              <ArrowRight className="w-4 h-4 text-gray-400 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 group-hover:translate-x-1 transition-all" />
            </div>
            <h3 className="font-extrabold text-base text-gray-900 dark:text-white mb-1.5">Ledger Archival</h3>
            <p className="text-xs text-gray-500 dark:text-gray-400 leading-relaxed">
              Manage cold storage archival, export historical transaction records to Google Sheets, and purge aged logs.
            </p>
          </div>
          <div className="mt-4 pt-3 border-t border-gray-100 dark:border-gray-800 flex items-center text-[11px] font-bold text-indigo-600 dark:text-indigo-400">
            <span>Manage Cold Storage →</span>
          </div>
        </div>

        {/* Module 4: Spy Timeline */}
        <div 
          onClick={() => handleNavigation('spy', '/admin/spy-timeline')} 
          className="bg-white dark:bg-gray-900 rounded-2xl p-6 border border-gray-200 dark:border-gray-800 shadow-sm hover:shadow-md hover:border-emerald-500/50 dark:hover:border-emerald-500/50 transition-all cursor-pointer group flex flex-col justify-between"
        >
          <div>
            <div className="flex items-center justify-between mb-4">
              <div className="p-3 bg-emerald-50 dark:bg-emerald-950/60 rounded-xl group-hover:bg-emerald-100 dark:group-hover:bg-emerald-900/60 transition-colors">
                {loadingModule === 'spy' ? (
                  <Loader2 className="w-6 h-6 text-emerald-600 dark:text-emerald-400 animate-spin" />
                ) : (
                  <Activity className="w-6 h-6 text-emerald-600 dark:text-emerald-400" />
                )}
              </div>
              <ArrowRight className="w-4 h-4 text-gray-400 group-hover:text-emerald-600 dark:group-hover:text-emerald-400 group-hover:translate-x-1 transition-all" />
            </div>
            <h3 className="font-extrabold text-base text-gray-900 dark:text-white mb-1.5">Spy Timeline</h3>
            <p className="text-xs text-gray-500 dark:text-gray-400 leading-relaxed">
              Live audit feed of system activity. Monitor administrative actions, master data overwrites, and security events in real-time.
            </p>
          </div>
          <div className="mt-4 pt-3 border-t border-gray-100 dark:border-gray-800 flex items-center text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
            <span>View Audit Logs →</span>
          </div>
        </div>

        {/* Module 5: Master Stock Control */}
        <div 
          onClick={() => handleNavigation('inventory', '/admin/inventory')} 
          className="bg-white dark:bg-gray-900 rounded-2xl p-6 border border-gray-200 dark:border-gray-800 shadow-sm hover:shadow-md hover:border-teal-500/50 dark:hover:border-teal-500/50 transition-all cursor-pointer group flex flex-col justify-between"
        >
          <div>
            <div className="flex items-center justify-between mb-4">
              <div className="p-3 bg-teal-50 dark:bg-teal-950/60 rounded-xl group-hover:bg-teal-100 dark:group-hover:bg-teal-900/60 transition-colors">
                {loadingModule === 'inventory' ? (
                  <Loader2 className="w-6 h-6 text-teal-600 dark:text-teal-400 animate-spin" />
                ) : (
                  <Package className="w-6 h-6 text-teal-600 dark:text-teal-400" />
                )}
              </div>
              <ArrowRight className="w-4 h-4 text-gray-400 group-hover:text-teal-600 dark:group-hover:text-teal-400 group-hover:translate-x-1 transition-all" />
            </div>
            <h3 className="font-extrabold text-base text-gray-900 dark:text-white mb-1.5">Master Inventory & Group Archival</h3>
            <p className="text-xs text-gray-500 dark:text-gray-400 leading-relaxed">
              Comprehensive inventory management table. Perform item write-offs (damage deductions) and safely archive entire product groups from future billing.
            </p>
          </div>
          <div className="mt-4 pt-3 border-t border-gray-100 dark:border-gray-800 flex items-center text-[11px] font-bold text-teal-600 dark:text-teal-400">
            <span>Open Master Inventory Control →</span>
          </div>
        </div>

        {/* Module 6: Group Category Manager */}
        <div 
          onClick={() => handleNavigation('categories', '/admin/categories')} 
          className="bg-white dark:bg-gray-900 rounded-2xl p-6 border border-gray-200 dark:border-gray-800 shadow-sm hover:shadow-md hover:border-violet-500/50 dark:hover:border-violet-500/50 transition-all cursor-pointer group flex flex-col justify-between"
        >
          <div>
            <div className="flex items-center justify-between mb-4">
              <div className="p-3 bg-violet-50 dark:bg-violet-950/60 rounded-xl group-hover:bg-violet-100 dark:group-hover:bg-violet-900/60 transition-colors">
                {loadingModule === 'categories' ? (
                  <Loader2 className="w-6 h-6 text-violet-600 dark:text-violet-400 animate-spin" />
                ) : (
                  <FolderTree className="w-6 h-6 text-violet-600 dark:text-violet-400" />
                )}
              </div>
              <ArrowRight className="w-4 h-4 text-gray-400 group-hover:text-violet-600 dark:group-hover:text-violet-400 group-hover:translate-x-1 transition-all" />
            </div>
            <h3 className="font-extrabold text-base text-gray-900 dark:text-white mb-1.5">Group Category Manager</h3>
            <p className="text-xs text-gray-500 dark:text-gray-400 leading-relaxed">
              Rename existing group categories, or transfer and merge duplicate categories (e.g. merge &apos;Wall Panel&apos; into &apos;Wall Panels&apos;).
            </p>
          </div>
          <div className="mt-4 pt-3 border-t border-gray-100 dark:border-gray-800 flex items-center text-[11px] font-bold text-violet-600 dark:text-violet-400">
            <span>Manage Group Categories →</span>
          </div>
        </div>

        {/* Module 7: AI Actions History */}
        <div 
          onClick={() => handleNavigation('ai-history', '/admin/ai-history')} 
          className="bg-white dark:bg-gray-900 rounded-2xl p-6 border border-gray-200 dark:border-gray-800 shadow-sm hover:shadow-md hover:border-purple-500/50 dark:hover:border-purple-500/50 transition-all cursor-pointer group flex flex-col justify-between"
        >
          <div>
            <div className="flex items-center justify-between mb-4">
              <div className="p-3 bg-purple-50 dark:bg-purple-950/60 rounded-xl group-hover:bg-purple-100 dark:group-hover:bg-purple-900/60 transition-colors">
                {loadingModule === 'ai-history' ? (
                  <Loader2 className="w-6 h-6 text-purple-600 dark:text-purple-400 animate-spin" />
                ) : (
                  <Bot className="w-6 h-6 text-purple-600 dark:text-purple-400" />
                )}
              </div>
              <ArrowRight className="w-4 h-4 text-gray-400 group-hover:text-purple-600 dark:group-hover:text-purple-400 group-hover:translate-x-1 transition-all" />
            </div>
            <h3 className="font-extrabold text-base text-gray-900 dark:text-white mb-1.5">AI Actions History & Audit Log</h3>
            <p className="text-xs text-gray-500 dark:text-gray-400 leading-relaxed">
              Track all confirmed actions executed by Floor Book AI: Challans, Invoices, Estimates, Stock Inwards, Parties & Payments with operator Gmail and timestamps.
            </p>
          </div>
          <div className="mt-4 pt-3 border-t border-gray-100 dark:border-gray-800 flex items-center text-[11px] font-bold text-purple-600 dark:text-purple-400">
            <span>View AI Audit Feed →</span>
          </div>
        </div>

        {/* Module 8: User Management & Accounts */}
        <div 
          onClick={() => handleNavigation('users', '/admin/users')} 
          className="bg-white dark:bg-gray-900 rounded-2xl p-6 border border-gray-200 dark:border-gray-800 shadow-sm hover:shadow-md hover:border-cyan-500/50 dark:hover:border-cyan-500/50 transition-all cursor-pointer group flex flex-col justify-between"
        >
          <div>
            <div className="flex items-center justify-between mb-4">
              <div className="p-3 bg-cyan-50 dark:bg-cyan-950/60 rounded-xl group-hover:bg-cyan-100 dark:group-hover:bg-cyan-900/60 transition-colors">
                {loadingModule === 'users' ? (
                  <Loader2 className="w-6 h-6 text-cyan-600 dark:text-cyan-400 animate-spin" />
                ) : (
                  <UserPlus className="w-6 h-6 text-cyan-600 dark:text-cyan-400" />
                )}
              </div>
              <ArrowRight className="w-4 h-4 text-gray-400 group-hover:text-cyan-600 dark:group-hover:text-cyan-400 group-hover:translate-x-1 transition-all" />
            </div>
            <h3 className="font-extrabold text-base text-gray-900 dark:text-white mb-1.5">User Access & Accounts</h3>
            <p className="text-xs text-gray-500 dark:text-gray-400 leading-relaxed">
              Create new ERP user accounts with Admin, Accountant, or Staff roles, view user directory, and reset forgotten passwords.
            </p>
          </div>
          <div className="mt-4 pt-3 border-t border-gray-100 dark:border-gray-800 flex items-center text-[11px] font-bold text-cyan-600 dark:text-cyan-400">
            <span>Manage Users & Passwords →</span>
          </div>
        </div>
      </div>
    </div>
  );
}
