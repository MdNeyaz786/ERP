'use client';

import React, { useState, useEffect } from 'react';
import { getSalesRegister, SalesRegisterRecord } from '@/app/actions/sales';
import { Search, FileText, Receipt, Loader2, AlertCircle, Truck, Undo2, Building2 } from 'lucide-react';
import { format } from 'date-fns';
import Link from 'next/link';
import DocumentDownloadMenu from '@/components/shared/DocumentDownloadMenu';

export default function SalesRegisterPage() {
  const [filterDate, setFilterDate] = useState('');
  const [filterParty, setFilterParty] = useState('');
  const [filterDoc, setFilterDoc] = useState('');
  const [records, setRecords] = useState<SalesRegisterRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Load all records on first mount
  useEffect(() => { fetchRecords(''); }, []);

  const fetchRecords = async (query: string) => {
    try {
      setIsLoading(true);
      setError(null);
      const data = await getSalesRegister(query);
      setRecords(data);
    } catch (err: any) {
      setError(err.message || 'Failed to fetch sales register');
    } finally {
      setIsLoading(false);
    }
  };

  // Multi-field client-side filtering (AND logic)
  const filteredRecords = records.filter((r) => {
    const matchDate = filterDate
      ? new Date(r.date).toISOString().slice(0, 10) === filterDate
      : true;
    const matchParty = filterParty
      ? r.party_name.toLowerCase().includes(filterParty.toLowerCase().trim())
      : true;
    const matchDoc = filterDoc
      ? r.challan_number.toString().includes(filterDoc.trim()) ||
        (r.invoice_no?.toLowerCase().includes(filterDoc.toLowerCase().trim()) ?? false)
      : true;
    return matchDate && matchParty && matchDoc;
  });

  const handleSearch = () => fetchRecords('');
  const handleClear = () => { setFilterDate(''); setFilterParty(''); setFilterDoc(''); };


  const getStatusBadge = (status: SalesRegisterRecord['status']) => {
    switch (status) {
      case 'Billed':
        return <span className="px-2.5 py-1 text-xs font-bold rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-500/20">Billed</span>;
      case 'Challan Only':
        return <span className="px-2.5 py-1 text-xs font-bold rounded-full bg-blue-100 text-blue-700 dark:bg-blue-500/10 dark:text-blue-400 border border-blue-200 dark:border-blue-500/20">Challan Only</span>;
      case 'Draft':
        return <span className="px-2.5 py-1 text-xs font-bold rounded-full bg-amber-100 text-amber-700 dark:bg-amber-500/10 dark:text-amber-400 border border-amber-200 dark:border-amber-500/20">Draft</span>;
      case 'Cancelled':
        return <span className="px-2.5 py-1 text-xs font-bold rounded-full bg-red-100 text-red-700 dark:bg-red-500/10 dark:text-red-400 border border-red-200 dark:border-red-500/20">Cancelled</span>;
      default:
        return <span className="px-2.5 py-1 text-xs font-bold rounded-full bg-gray-100 text-gray-600 dark:bg-gray-500/10 dark:text-gray-400 border border-gray-200 dark:border-gray-500/20">{status}</span>;
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-[#0A0A0A] px-3 py-4 sm:px-6 sm:py-6 lg:px-8 lg:py-8 font-sans">
      <div className="max-w-7xl mx-auto space-y-4">

        {/* Header */}
        <div className="flex justify-between items-center gap-2">
          <div>
            <h1 className="text-xl sm:text-3xl font-black tracking-tight text-gray-900 dark:text-white flex items-center">
              <FileText className="w-6 h-6 sm:w-8 sm:h-8 mr-2 text-blue-600 dark:text-blue-500" />
              Master Sales Register
            </h1>
            <p className="text-gray-500 dark:text-gray-400 mt-0.5 text-xs sm:text-sm hidden sm:block">
              View and manage all outward transactions, challans, and invoices.
            </p>
          </div>
          <span className="text-xs sm:text-sm text-gray-400 dark:text-gray-500 bg-gray-100 dark:bg-gray-800 px-3 py-1 rounded-full font-medium shrink-0">
            {filteredRecords.length} records
          </span>
        </div>

        {/* 3-Field Search Bar */}
        <div className="bg-white dark:bg-gray-900/60 border border-gray-200 dark:border-gray-800 rounded-2xl p-3 sm:p-4 shadow-sm">
          {/* Top row: Date + Party side-by-side on mobile */}
          <div className="grid grid-cols-2 md:grid-cols-3 gap-2 sm:gap-3 mb-2 sm:mb-3">
            {/* Date */}
            <div>
              <label className="block text-[10px] sm:text-xs font-bold text-gray-500 dark:text-gray-400 mb-1 uppercase tracking-wide">Date</label>
              <input
                type="date"
                value={filterDate}
                onChange={(e) => setFilterDate(e.target.value)}
                className="block w-full px-2.5 py-2 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl text-gray-900 dark:text-gray-200 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all text-xs sm:text-sm"
              />
            </div>
            {/* Party */}
            <div>
              <label className="block text-[10px] sm:text-xs font-bold text-gray-500 dark:text-gray-400 mb-1 uppercase tracking-wide">Party</label>
              <div className="relative">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-gray-400" />
                <input
                  type="text"
                  placeholder="Name..."
                  value={filterParty}
                  onChange={(e) => setFilterParty(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
                  className="block w-full pl-8 pr-2.5 py-2 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl text-gray-900 dark:text-gray-200 placeholder-gray-400 dark:placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all text-xs sm:text-sm"
                />
              </div>
            </div>
            {/* Invoice / Challan — full width on mobile, normal on md+ */}
            <div className="col-span-2 md:col-span-1">
              <label className="block text-[10px] sm:text-xs font-bold text-gray-500 dark:text-gray-400 mb-1 uppercase tracking-wide">Invoice / Challan</label>
              <div className="relative">
                <FileText className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-gray-400" />
                <input
                  type="text"
                  placeholder="INV-001 or CH-0012..."
                  value={filterDoc}
                  onChange={(e) => setFilterDoc(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
                  className="block w-full pl-8 pr-2.5 py-2 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl text-gray-900 dark:text-gray-200 placeholder-gray-400 dark:placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all text-xs sm:text-sm"
                />
              </div>
            </div>
          </div>
          {/* Buttons row */}
          <div className="flex gap-2">
            {(filterDate || filterParty || filterDoc) && (
              <button
                onClick={handleClear}
                className="flex-1 sm:flex-none px-4 py-2 rounded-xl text-xs sm:text-sm font-bold text-gray-600 dark:text-gray-400 bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 border border-gray-200 dark:border-gray-700 transition-all"
              >
                Clear
              </button>
            )}
            <button
              onClick={handleSearch}
              disabled={isLoading}
              className="flex-1 sm:flex-none px-5 py-2 rounded-xl text-xs sm:text-sm font-bold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60 disabled:cursor-not-allowed flex items-center justify-center gap-2 transition-all shadow-sm"
            >
              {isLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
              Search
            </button>
          </div>
        </div>


        {/* Error */}
        {error && (
          <div className="p-4 rounded-xl bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/20 flex items-center text-red-600 dark:text-red-400">
            <AlertCircle className="w-5 h-5 mr-2 shrink-0" />
            {error}
          </div>
        )}

        {/* Table Card */}
        <div className="bg-white dark:bg-gray-900/40 dark:backdrop-blur-xl border border-gray-200 dark:border-gray-800 rounded-2xl overflow-hidden shadow-sm dark:shadow-2xl">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-gray-50 dark:bg-gray-800/50 border-b border-gray-200 dark:border-gray-700/50 text-xs uppercase tracking-wider text-gray-500 dark:text-gray-400 font-bold">
                  <th className="p-4 pl-6 whitespace-nowrap">Date</th>
                  <th className="p-4 whitespace-nowrap">Document No.</th>
                  <th className="p-4 min-w-[200px]">Party Name</th>
                  <th className="p-4 text-right whitespace-nowrap">Total Amount</th>
                  <th className="p-4 text-center whitespace-nowrap">Status</th>
                  <th className="p-4 pr-6 text-right whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-gray-800/50 text-sm">
                {isLoading ? (
                  <tr>
                    <td colSpan={6} className="p-12 text-center text-gray-400">
                      <Loader2 className="w-8 h-8 animate-spin mx-auto mb-3 text-blue-500" />
                      <p>Loading records...</p>
                    </td>
                  </tr>
                ) : filteredRecords.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-12 text-center text-gray-400 dark:text-gray-500">
                      No transactions found matching your search.
                    </td>
                  </tr>
                ) : (
                  filteredRecords.map((record) => (
                    <tr
                      key={record.challan_id}
                      className="hover:bg-gray-50 dark:hover:bg-gray-800/30 transition-colors group"
                    >
                      <td className="p-4 pl-6 text-gray-600 dark:text-gray-300 font-medium whitespace-nowrap">
                        {format(new Date(record.date), 'dd MMM yyyy')}
                      </td>
                      <td className="p-4">
                        <div className="flex flex-col gap-0.5">
                          {record.invoice_no ? (
                            <>
                              <span className="text-gray-900 dark:text-white font-bold tracking-tight">{record.invoice_no}</span>
                              <span className="text-xs text-gray-400 dark:text-gray-500 font-medium">
                                CH-{record.challan_number.toString().padStart(4, '0')}
                              </span>
                            </>
                          ) : (
                            <div className="flex items-center gap-1.5">
                              <Truck className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                              <span className="text-gray-900 dark:text-white font-bold tracking-tight">
                                CH-{record.challan_number.toString().padStart(4, '0')}
                              </span>
                            </div>
                          )}
                          {/* Company Name & Visibility Preset Badge */}
                          <div className="flex flex-wrap items-center gap-1 mt-1">
                            {record.company_name && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 border border-gray-200 dark:border-gray-700">
                                {record.company_logo ? (
                                  <img src={record.company_logo} alt="" className="w-3 h-3 object-contain rounded-xs" />
                                ) : (
                                  <Building2 className="w-2.5 h-2.5 text-blue-500" />
                                )}
                                <span className="truncate max-w-[120px]">{record.company_name}</span>
                              </span>
                            )}
                            {record.visibility_preset && record.visibility_preset !== 'Official' && (
                              <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400 border border-amber-200 dark:border-amber-800/40">
                                {record.visibility_preset}
                              </span>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="p-4 text-gray-900 dark:text-gray-200 font-semibold">
                        {record.party_name}
                      </td>
                      <td className="p-4 text-right text-gray-900 dark:text-gray-200 font-black tracking-tight">
                        {record.grand_total
                          ? `₹ ${record.grand_total.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`
                          : <span className="text-gray-400 font-normal">—</span>
                        }
                      </td>
                      <td className="p-4 text-center">
                        {getStatusBadge(record.status)}
                      </td>
                      <td className="p-4 pr-6">
                        <div className="flex items-center justify-end space-x-2">
                          <DocumentDownloadMenu
                            docType="challan"
                            docId={record.challan_id}
                            pdfUrl={`/api/challans/${record.challan_id}/pdf`}
                            defaultFileName={`Challan_${record.challan_number}`}
                            title="Delivery Challan (PDF / PNG / JPG)"
                            triggerIcon={<FileText className="w-4 h-4" />}
                            variant="icon"
                            openDirection="down"
                            align="right"
                          />

                          {record.invoice_id ? (
                            <DocumentDownloadMenu
                              docType="invoice"
                              docId={record.invoice_id}
                              pdfUrl={`/api/invoices/${record.invoice_id}/pdf`}
                              defaultFileName={`Tax_Invoice_${record.invoice_no || record.challan_number}`}
                              title="Tax Invoice (PDF / PNG / JPG)"
                              triggerIcon={<Receipt className="w-4 h-4 text-blue-600 dark:text-blue-400" />}
                              variant="icon"
                              openDirection="down"
                              align="right"
                            />
                          ) : (
                            <div className="p-2 opacity-20 cursor-not-allowed" title="No Invoice Generated">
                              <Receipt className="w-4 h-4 text-gray-400" />
                            </div>
                          )}

                          {record.credit_note_id && (
                            <DocumentDownloadMenu
                              docType="credit-note"
                              docId={record.credit_note_id}
                              pdfUrl={`/api/credit-notes/${record.credit_note_id}/pdf`}
                              defaultFileName={`Credit_Note_${record.credit_note_no || 'CN'}`}
                              title={`Credit Note (${record.credit_note_no || 'CN'}) (PDF / PNG / JPG)`}
                              triggerIcon={<Undo2 className="w-4 h-4 text-amber-600 dark:text-amber-400" />}
                              variant="icon"
                              openDirection="down"
                              align="right"
                            />
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

      </div>
    </div>
  );
}
