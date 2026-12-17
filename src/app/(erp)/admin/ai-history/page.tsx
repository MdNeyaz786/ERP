'use client';

import React, { useEffect, useState, useMemo } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Bot,
  Search,
  Filter,
  RefreshCw,
  FileText,
  Receipt,
  Boxes,
  Building2,
  CreditCard,
  Package,
  Calendar,
  User,
  ExternalLink,
  ShieldCheck,
  Clock,
  Sparkles,
} from 'lucide-react';
import { getAIAuditLogs, type AIAuditRecord } from '@/app/actions/audit';

export default function AIHistoryPage() {
  const [logs, setLogs] = useState<AIAuditRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedFilter, setSelectedFilter] = useState<string>('ALL');

  useEffect(() => {
    fetchLogs();
  }, []);

  const fetchLogs = async () => {
    setIsLoading(true);
    try {
      const res = await getAIAuditLogs(200);
      if (res.success && res.logs) {
        setLogs(res.logs);
      }
    } catch (err) {
      console.error('Error fetching AI audit logs:', err);
    } finally {
      setIsLoading(false);
    }
  };

  // Filter logs based on search query and category
  const filteredLogs = useMemo(() => {
    return logs.filter((log) => {
      const email = log.details?.user_email?.toLowerCase() || '';
      const party = log.details?.party_name?.toLowerCase() || '';
      const docNo = log.details?.document_number?.toLowerCase() || log.target?.toLowerCase() || '';
      const summary = log.details?.summary?.toLowerCase() || '';
      const q = searchQuery.toLowerCase().trim();

      const matchesSearch =
        !q ||
        email.includes(q) ||
        party.includes(q) ||
        docNo.includes(q) ||
        summary.includes(q);

      if (!matchesSearch) return false;

      if (selectedFilter === 'ALL') return true;
      if (selectedFilter === 'CHALLAN') return log.action_type.includes('CHALLAN');
      if (selectedFilter === 'INVOICE') return log.action_type.includes('INVOICE');
      if (selectedFilter === 'ESTIMATE') return log.action_type.includes('ESTIMATE');
      if (selectedFilter === 'INWARD') return log.action_type.includes('INWARD');
      if (selectedFilter === 'PARTY') return log.action_type.includes('PARTY');
      if (selectedFilter === 'PAYMENT') return log.action_type.includes('PAYMENT');

      return true;
    });
  }, [logs, searchQuery, selectedFilter]);

  // Statistics
  const stats = useMemo(() => {
    const total = logs.length;
    const challansAndInvoices = logs.filter(
      (l) => l.action_type.includes('CHALLAN') || l.action_type.includes('INVOICE')
    ).length;
    const payments = logs.filter((l) => l.action_type.includes('PAYMENT')).length;
    const uniqueEmails = new Set(
      logs.map((l) => l.details?.user_email).filter(Boolean)
    ).size;

    return { total, challansAndInvoices, payments, uniqueEmails };
  }, [logs]);

  const getActionBadge = (actionType: string) => {
    if (actionType.includes('INVOICE')) {
      return {
        label: 'Tax Invoice',
        icon: Receipt,
        badgeClass:
          'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800',
      };
    }
    if (actionType.includes('CHALLAN')) {
      return {
        label: 'Delivery Challan',
        icon: FileText,
        badgeClass:
          'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800',
      };
    }
    if (actionType.includes('ESTIMATE')) {
      return {
        label: 'Sales Estimate',
        icon: Package,
        badgeClass:
          'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800',
      };
    }
    if (actionType.includes('INWARD')) {
      return {
        label: 'Inward Stock',
        icon: Boxes,
        badgeClass:
          'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800',
      };
    }
    if (actionType.includes('PARTY')) {
      return {
        label: 'New Party',
        icon: Building2,
        badgeClass:
          'bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 border-purple-200 dark:border-purple-800',
      };
    }
    if (actionType.includes('PAYMENT')) {
      return {
        label: 'Payment Received',
        icon: CreditCard,
        badgeClass:
          'bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 border-teal-200 dark:border-teal-800',
      };
    }
    return {
      label: actionType.replace('AI_', ''),
      icon: Bot,
      badgeClass:
        'bg-gray-50 dark:bg-gray-800 text-gray-700 dark:text-gray-300 border-gray-200 dark:border-gray-700',
    };
  };

  const formatDate = (isoString: string) => {
    try {
      const d = new Date(isoString);
      return d.toLocaleString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
      });
    } catch {
      return isoString;
    }
  };

  return (
    <div className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6 font-sans">
      {/* Navigation & Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-6 border-b border-gray-200 dark:border-gray-800">
        <div className="flex items-center gap-3.5">
          <Link
            href="/admin"
            className="p-2.5 rounded-2xl bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-300 transition-colors"
            title="Back to Admin Panel"
          >
            <ArrowLeft className="w-5 h-5" />
          </Link>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-black text-gray-900 dark:text-white tracking-tight flex items-center gap-2">
                <span>AI Action History & Audit Log</span>
                <span className="p-1 rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400">
                  <Bot className="w-5 h-5" />
                </span>
              </h1>
            </div>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
              Admin audit of confirmed ERP actions executed via Floor Book AI (User Gmail, Timestamp & Document Records)
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={fetchLogs}
          disabled={isLoading}
          className="self-start sm:self-auto px-3.5 py-2 rounded-xl bg-gray-900 dark:bg-white text-white dark:text-gray-900 hover:opacity-90 transition-opacity font-bold text-xs flex items-center gap-2 cursor-pointer shadow-xs disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
          <span>Refresh Logs</span>
        </button>
      </div>

      {/* Top Stat Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="p-4 rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 shadow-xs">
          <p className="text-[11px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">
            Total AI Actions
          </p>
          <p className="text-2xl font-black text-gray-900 dark:text-white mt-1">
            {stats.total}
          </p>
        </div>

        <div className="p-4 rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 shadow-xs">
          <p className="text-[11px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">
            Challans & Bills
          </p>
          <p className="text-2xl font-black text-blue-600 dark:text-blue-400 mt-1">
            {stats.challansAndInvoices}
          </p>
        </div>

        <div className="p-4 rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 shadow-xs">
          <p className="text-[11px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">
            Payments Received
          </p>
          <p className="text-2xl font-black text-emerald-600 dark:text-emerald-400 mt-1">
            {stats.payments}
          </p>
        </div>

        <div className="p-4 rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 shadow-xs">
          <p className="text-[11px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">
            Operators (Gmail)
          </p>
          <p className="text-2xl font-black text-purple-600 dark:text-purple-400 mt-1">
            {stats.uniqueEmails}
          </p>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
        {/* Search */}
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by Gmail, party name, or document number..."
            className="w-full pl-9 pr-4 py-2 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl text-xs text-gray-900 dark:text-white placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
          />
        </div>

        {/* Action Type Filter Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1 text-xs">
          {[
            { id: 'ALL', label: 'All Actions' },
            { id: 'CHALLAN', label: 'Challans' },
            { id: 'INVOICE', label: 'Invoices' },
            { id: 'ESTIMATE', label: 'Estimates' },
            { id: 'INWARD', label: 'Inward' },
            { id: 'PAYMENT', label: 'Payments' },
            { id: 'PARTY', label: 'Parties' },
          ].map((pill) => (
            <button
              key={pill.id}
              type="button"
              onClick={() => setSelectedFilter(pill.id)}
              className={`px-3 py-1.5 rounded-xl font-bold whitespace-nowrap cursor-pointer transition-colors ${
                selectedFilter === pill.id
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800'
              }`}
            >
              {pill.label}
            </button>
          ))}
        </div>
      </div>

      {/* History Log List */}
      <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-2xl shadow-xs overflow-hidden">
        {isLoading ? (
          <div className="p-12 text-center text-gray-400 text-xs flex flex-col items-center justify-center gap-2">
            <RefreshCw className="w-5 h-5 animate-spin text-blue-500" />
            <span>AI action history load ho rahi hai...</span>
          </div>
        ) : filteredLogs.length === 0 ? (
          <div className="p-12 text-center text-gray-400 text-xs flex flex-col items-center justify-center gap-2">
            <Bot className="w-8 h-8 text-gray-300 dark:text-gray-700" />
            <p className="font-bold text-gray-600 dark:text-gray-300">
              Koi AI Action Record nahi mila
            </p>
            <p className="text-[11px] text-gray-400">
              Jab operators Floor Book AI se challan, invoice ya payments confirm karenge, yaha record save hoga.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-gray-100 dark:divide-gray-800">
            {filteredLogs.map((log) => {
              const badge = getActionBadge(log.action_type);
              const IconComp = badge.icon;
              const details = log.details || {};
              const userEmail = details.user_email || 'operator@floorbook.com';

              return (
                <div
                  key={log.id}
                  className="p-4 sm:p-5 hover:bg-gray-50/70 dark:hover:bg-gray-800/40 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                >
                  {/* Left Column: Icon, Action Badge, Summary & Document */}
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    <div className="p-2.5 rounded-xl bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-200 shrink-0 mt-0.5">
                      <IconComp className="w-4 h-4" />
                    </div>

                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className={`px-2 py-0.5 rounded-md font-bold text-[10.5px] border ${badge.badgeClass}`}
                        >
                          {badge.label}
                        </span>

                        {details.document_number && (
                          <span className="font-mono font-black text-gray-900 dark:text-white text-xs">
                            {details.document_number}
                          </span>
                        )}

                        {details.party_name && (
                          <span className="font-bold text-gray-600 dark:text-gray-300">
                            • {details.party_name}
                          </span>
                        )}
                      </div>

                      <p className="text-gray-600 dark:text-gray-300 font-medium leading-relaxed">
                        {details.summary || log.target || 'Confirmed action executed'}
                      </p>

                      <div className="flex items-center gap-3 text-[11px] text-gray-400 flex-wrap pt-0.5">
                        <span className="flex items-center gap-1 font-mono">
                          <User className="w-3 h-3 text-blue-500" />
                          <span className="font-bold text-blue-600 dark:text-blue-400">
                            {userEmail}
                          </span>
                        </span>

                        <span className="flex items-center gap-1">
                          <Clock className="w-3 h-3 text-gray-400" />
                          <span>{formatDate(log.created_at)}</span>
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Right Column: View / Download Link */}
                  {(details.view_url || details.download_url) && (
                    <div className="shrink-0 sm:self-center pl-10 sm:pl-0">
                      <a
                        href={details.view_url || details.download_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-3 py-1.5 rounded-lg bg-gray-100 dark:bg-gray-800 hover:bg-blue-50 dark:hover:bg-blue-950/50 hover:text-blue-600 dark:hover:text-blue-400 text-gray-700 dark:text-gray-200 font-bold text-[11px] inline-flex items-center gap-1.5 transition-colors border border-gray-200 dark:border-gray-700"
                      >
                        <span>View Document</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
