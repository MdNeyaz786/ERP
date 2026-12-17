'use client';

import React, { useState, useTransition } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Search, Undo2, ShieldAlert, CheckCircle2, Loader2, ArrowLeftRight, Calendar, User, FileText, ChevronRight, Receipt, Truck, Download } from 'lucide-react';
import { searchChallanForReturn, searchChallans, processReturn, type ReturnLineItem, type SubmitReturnPayload } from '@/app/actions/return';
import DocumentDownloadMenu from '@/components/shared/DocumentDownloadMenu';

export default function ReturnPage() {
  const [searchChallanNo, setSearchChallanNo] = useState('');
  const [searchPartyName, setSearchPartyName] = useState('');
  const [searchDate, setSearchDate] = useState('');
  const [searchResults, setSearchResults] = useState<any[] | null>(null);

  const [isSearching, setIsSearching] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [creditNoteData, setCreditNoteData] = useState<{
    receiptId: string;
    receiptNo: string;
    amount: number;
    invoiceNo?: string;
  } | null>(null);

  const [challanDetails, setChallanDetails] = useState<any>(null);
  const [returnItems, setReturnItems] = useState<ReturnLineItem[]>([]);
  const [returnReason, setReturnReason] = useState('');
  
  const [isSubmitting, startTransition] = useTransition();

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchChallanNo && !searchPartyName && !searchDate) {
      setErrorMsg('Please enter at least one search criteria');
      return;
    }

    setIsSearching(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    setChallanDetails(null);
    setReturnItems([]);
    setReturnReason('');
    setSearchResults(null);

    try {
      const res = await searchChallans({
        challan_no: searchChallanNo,
        party_name: searchPartyName,
        date: searchDate
      });

      if (!res.success) {
        setErrorMsg(res.error || 'Failed to search challans');
      } else if (!res.data || res.data.length === 0) {
        setErrorMsg('No challans found matching the criteria.');
      } else {
        setSearchResults(res.data);
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Error searching challans');
    } finally {
      setIsSearching(false);
    }
  };

  const handleSelectChallan = async (challanNo: number) => {
    setIsSearching(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    try {
      const res = await searchChallanForReturn(challanNo);
      if (!res.success) {
        setErrorMsg(res.error || 'Challan not found');
      } else {
        setChallanDetails(res.challan);
        
        // Map ledger items to ReturnLineItem
        const mappedItems: ReturnLineItem[] = (res.items || []).map((li: any) => ({
          ledger_id: li.id,
          group_name: li.group_name,
          shade_code: li.shade_code,
          item_category: li.item_category,
          accessory_name: li.accessory_name,
          dispatched_qty: li.quantity,
          already_returned_qty: li.already_returned_qty,
          remaining_eligible_qty: li.quantity - li.already_returned_qty,
          allow_excess: false,
          actual_physically_dispatched: undefined,
          return_qty: 0,
          condition: 'RESTOCK', // Default
          price_per_unit: Number(li.price_per_unit) || 0,
          gst_rate: Number(li.gst_rate) || 18,
          hsn_sac: li.hsn_sac
        }));
        
        if (mappedItems.length === 0) {
          setErrorMsg('No outbound items found for this challan.');
          setChallanDetails(null);
        } else {
          setReturnItems(mappedItems);
          setSearchResults(null); // Hide search results once a challan is selected
        }
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Error fetching challan details');
    } finally {
      setIsSearching(false);
    }
  };

  const handleUpdateItem = (index: number, field: keyof ReturnLineItem, value: any) => {
    const newItems = [...returnItems];
    newItems[index] = { ...newItems[index], [field]: value };
    
    // Auto clamp return quantity if allow_excess is not active
    if (field === 'return_qty') {
      const maxAllowed = newItems[index].allow_excess 
        ? Math.max(0, (newItems[index].actual_physically_dispatched || 0) - newItems[index].already_returned_qty)
        : newItems[index].remaining_eligible_qty;
        
      if (newItems[index].return_qty > maxAllowed) {
        newItems[index].return_qty = maxAllowed;
      }
      if (newItems[index].return_qty < 0 || isNaN(newItems[index].return_qty)) {
        newItems[index].return_qty = 0;
      }
    }
    
    setReturnItems(newItems);
  };

  const handleSubmit = async () => {
    if (!returnReason.trim()) {
      setErrorMsg('Return reason/note is mandatory.');
      return;
    }

    const hasReturns = returnItems.some(i => i.return_qty > 0);
    if (!hasReturns) {
      setErrorMsg('Please specify a return quantity for at least one item.');
      return;
    }

    setErrorMsg(null);
    
    startTransition(async () => {
      try {
        const payload: SubmitReturnPayload = {
          challan_id: challanDetails.id,
          challan_number: challanDetails.challan_number,
          party_id: challanDetails.party_id,
          invoice_id: challanDetails.invoice_id || null,
          return_reason: returnReason.trim(),
          items: returnItems.filter(i => i.return_qty > 0)
        };

        const res = await processReturn(payload);
        
        if (res.success) {
          if (res.creditNoteIssued && res.receiptId) {
            setCreditNoteData({
              receiptId: res.receiptId,
              receiptNo: res.receiptNo || 'Credit Note',
              amount: res.creditAmount || 0,
              invoiceNo: challanDetails.invoice_no
            });
            setSuccessMsg(`Successfully processed return for Challan #${challanDetails.challan_number} & issued Credit Note (${res.receiptNo || 'CN'}) of ₹${res.creditAmount?.toFixed(2)} against ${challanDetails.invoice_no}.`);
          } else {
            setCreditNoteData(null);
            setSuccessMsg(`Successfully processed stock return for Challan #${challanDetails.challan_number} (Challan-only mode, godown stock updated).`);
          }
          setChallanDetails(null);
          setReturnItems([]);
          setSearchChallanNo('');
          setReturnReason('');
        } else {
          setErrorMsg(res.error || 'Failed to process return');
        }
      } catch (err: any) {
        setErrorMsg(err.message || 'Fatal error submitting return');
      }
    });
  };

  return (
    <div className="max-w-5xl mx-auto px-2 sm:px-6 pt-1 pb-4 sm:py-6 animate-in fade-in slide-in-from-bottom-2 duration-300">
      <div className="mb-6 flex items-center space-x-3">
        <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-amber-400 to-orange-500 flex items-center justify-center shadow-lg shadow-orange-500/20">
          <ArrowLeftRight className="w-5 h-5 text-white" />
        </div>
        <div>
          <h1 className="text-3xl font-extrabold text-gray-900 dark:text-white tracking-tight">Sales Return</h1>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">Smart Return Linkage (Credit Note vs Challan Only)</p>
        </div>
      </div>

      {/* Notifications */}
      <AnimatePresence>
        {errorMsg && (
          <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="mb-6 p-4 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 flex items-center text-red-800 dark:text-red-300">
            <ShieldAlert className="w-5 h-5 mr-3 flex-shrink-0" />
            <p className="text-sm font-bold">{errorMsg}</p>
          </motion.div>
        )}
        {successMsg && (
          <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="mb-6 p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-emerald-900 dark:text-emerald-200">
            <div className="flex items-center">
              <CheckCircle2 className="w-5 h-5 mr-3 flex-shrink-0 text-emerald-600 dark:text-emerald-400" />
              <p className="text-sm font-bold">{successMsg}</p>
            </div>
            {creditNoteData?.receiptId && (
              <DocumentDownloadMenu
                docType="credit-note"
                docId={creditNoteData.receiptId}
                pdfUrl={`/api/credit-notes/${creditNoteData.receiptId}/pdf`}
                defaultFileName={`Credit_Note_${creditNoteData.receiptNo || creditNoteData.receiptId}`}
                triggerLabel="Download Credit Note"
                variant="button"
                openDirection="down"
                align="right"
              />
            )}
          </motion.div>
        )}
      </AnimatePresence>

      <div className="bg-white dark:bg-gray-900 rounded-2xl shadow-sm border border-gray-200 dark:border-gray-800 overflow-hidden mb-6">
        <div className="p-4 sm:p-5 border-b border-gray-100 dark:border-gray-800 bg-gray-50/50 dark:bg-gray-800/40">
          <form onSubmit={handleSearch} className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className="relative">
              <FileText className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              <input
                type="number"
                value={searchChallanNo}
                onChange={e => setSearchChallanNo(e.target.value)}
                placeholder="Challan No..."
                className="w-full pl-10 pr-4 py-2.5 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl text-sm font-bold text-gray-900 dark:text-white focus:ring-2 focus:ring-amber-500 outline-none"
              />
            </div>
            <div className="relative md:col-span-1">
              <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              <input
                type="text"
                value={searchPartyName}
                onChange={e => setSearchPartyName(e.target.value)}
                placeholder="Party Name..."
                className="w-full pl-10 pr-4 py-2.5 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl text-sm font-bold text-gray-900 dark:text-white focus:ring-2 focus:ring-amber-500 outline-none"
              />
            </div>
            <div className="relative md:col-span-1">
              <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              <input
                type="date"
                value={searchDate}
                onChange={e => setSearchDate(e.target.value)}
                className="w-full pl-10 pr-4 py-2.5 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl text-sm font-bold text-gray-900 dark:text-white focus:ring-2 focus:ring-amber-500 outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={isSearching || (!searchChallanNo && !searchPartyName && !searchDate)}
              className="px-6 py-2.5 bg-gray-900 dark:bg-amber-600 hover:bg-black dark:hover:bg-amber-700 disabled:bg-gray-300 dark:disabled:bg-gray-800 text-white text-sm font-bold rounded-xl shadow-md transition-all active:scale-95 flex items-center justify-center w-full cursor-pointer"
            >
              {isSearching ? <Loader2 className="w-4 h-4 animate-spin" /> : <><Search className="w-4 h-4 mr-2" /> Search</>}
            </button>
          </form>
        </div>

        {/* Search Results Table */}
        {searchResults && searchResults.length > 0 && !challanDetails && (
          <div className="p-3 sm:p-6 bg-white dark:bg-gray-900 animate-in fade-in">
            <h3 className="text-sm font-bold text-gray-900 dark:text-white mb-4 uppercase tracking-wider">Matching Challans ({searchResults.length})</h3>
            <div className="border border-gray-200 dark:border-gray-800 rounded-xl overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead className="bg-gray-50 dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700">
                  <tr>
                    <th className="px-4 py-3 text-[10px] font-bold text-gray-500 dark:text-gray-400 uppercase">Challan #</th>
                    <th className="px-4 py-3 text-[10px] font-bold text-gray-500 dark:text-gray-400 uppercase">Dispatch Mode</th>
                    <th className="px-4 py-3 text-[10px] font-bold text-gray-500 dark:text-gray-400 uppercase">Party Name</th>
                    <th className="px-4 py-3 text-[10px] font-bold text-gray-500 dark:text-gray-400 uppercase">Date</th>
                    <th className="px-4 py-3 text-[10px] font-bold text-gray-500 dark:text-gray-400 uppercase">Vehicle No</th>
                    <th className="px-4 py-3 text-right text-[10px] font-bold text-gray-500 dark:text-gray-400 uppercase">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                  {searchResults.map((c, i) => (
                    <tr key={i} className="hover:bg-amber-50/50 dark:hover:bg-gray-800/40 transition-colors">
                      <td className="px-4 py-3 text-sm font-black text-gray-900 dark:text-white">#{c.challan_number}</td>
                      <td className="px-4 py-3">
                        {c.is_billed ? (
                          <span className="text-[10px] font-black px-2.5 py-1 rounded-full bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800/60 inline-flex items-center gap-1">
                            <Receipt className="w-3 h-3 text-rose-600 dark:text-rose-400" /> Billed ({c.invoice_no})
                          </span>
                        ) : (
                          <span className="text-[10px] font-black px-2.5 py-1 rounded-full bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800/60 inline-flex items-center gap-1">
                            <Truck className="w-3 h-3 text-indigo-600 dark:text-indigo-400" /> Challan Only
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-sm font-bold text-gray-700 dark:text-gray-300">{c.party_name}</td>
                      <td className="px-4 py-3 text-xs font-medium text-gray-500 dark:text-gray-400">{new Date(c.date).toLocaleDateString()}</td>
                      <td className="px-4 py-3 text-xs font-medium text-gray-500 dark:text-gray-400">{c.vehicle_no || '-'}</td>
                      <td className="px-4 py-3 text-right">
                        <button
                          onClick={() => handleSelectChallan(c.challan_number)}
                          className="px-3 py-1.5 bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 hover:bg-amber-200 dark:hover:bg-amber-900/60 rounded-lg text-xs font-bold transition-colors inline-flex items-center cursor-pointer border border-amber-200 dark:border-amber-800"
                        >
                          Select <ChevronRight className="w-3 h-3 ml-1" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {challanDetails && (
          <div className="p-3 sm:p-6">
            {/* Challan Info & Smart Linkage Banner */}
            <div className="mb-6 p-4 bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/60 rounded-xl space-y-3">
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
                <div>
                  <p className="text-xs font-bold text-amber-600 dark:text-amber-400 uppercase tracking-wider mb-0.5">Challan Details</p>
                  <h3 className="text-xl font-black text-gray-900 dark:text-white">#{challanDetails.challan_number}</h3>
                  <p className="text-[11px] text-gray-500 dark:text-gray-400">{new Date(challanDetails.date).toLocaleDateString()}</p>
                </div>
                
                {/* Prominent Smart Linkage Mode Badge */}
                <div className="flex-shrink-0">
                  {challanDetails.is_billed ? (
                    <div className="inline-flex items-center px-3.5 py-2 rounded-xl bg-rose-100 dark:bg-rose-950/70 border border-rose-300 dark:border-rose-800 text-rose-900 dark:text-rose-200 shadow-xs">
                      <Receipt className="w-4 h-4 mr-2 text-rose-600 dark:text-rose-400 flex-shrink-0" />
                      <div className="text-left">
                        <p className="text-xs font-black leading-none">🔴 Billed Dispatch</p>
                        <p className="text-[10px] font-bold text-rose-700 dark:text-rose-300 mt-0.5 leading-none">
                          Will issue Credit Note on {challanDetails.invoice_no}
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div className="inline-flex items-center px-3.5 py-2 rounded-xl bg-indigo-100 dark:bg-indigo-950/70 border border-indigo-300 dark:border-indigo-800 text-indigo-900 dark:text-indigo-200 shadow-xs">
                      <Truck className="w-4 h-4 mr-2 text-indigo-600 dark:text-indigo-400 flex-shrink-0" />
                      <div className="text-left">
                        <p className="text-xs font-black leading-none">🚛 Challan Only</p>
                        <p className="text-[10px] font-bold text-indigo-700 dark:text-indigo-300 mt-0.5 leading-none">
                          Inventory update only (No ledger impact)
                        </p>
                      </div>
                    </div>
                  )}
                </div>

                <div className="text-left sm:text-right">
                  <p className="text-xs font-bold text-amber-600 dark:text-amber-400 uppercase tracking-wider mb-0.5">Bill To Party</p>
                  <h3 className="text-sm font-black text-gray-900 dark:text-white">{challanDetails.party_name}</h3>
                  <p className="text-xs font-medium text-gray-600 dark:text-gray-400">{challanDetails.party_phone}</p>
                </div>
              </div>
            </div>

            <h3 className="text-sm font-bold text-gray-900 dark:text-white mb-4 uppercase tracking-wider">Dispatched Items</h3>
            
            <div className="space-y-4 mb-6">
              {returnItems.map((item, idx) => (
                <div key={idx} className={`p-4 rounded-xl border ${item.return_qty > 0 ? (item.condition === 'RESTOCK' ? 'bg-blue-50/50 dark:bg-blue-950/40 border-blue-200 dark:border-blue-800' : 'bg-red-50/50 dark:bg-red-950/40 border-red-200 dark:border-red-800') : 'bg-white dark:bg-gray-800/60 border-gray-200 dark:border-gray-700'} transition-colors`}>
                  <div className="flex flex-row justify-between items-start mb-4 gap-2">
                    <div>
                      <p className="text-sm font-black text-gray-900 dark:text-white">{item.shade_code} <span className="text-xs text-gray-400 dark:text-gray-500 font-medium ml-1">{item.group_name}</span></p>
                      <p className="text-xs font-bold text-amber-600 dark:text-amber-400 uppercase mt-0.5">{item.item_category === 'Accessory' && item.accessory_name ? item.accessory_name : item.item_category}</p>
                    </div>
                    <div className="text-right flex flex-col items-end gap-1 flex-shrink-0">
                      <span className="text-[10px] font-bold px-2 py-1 bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 rounded-md">
                        Sys: {item.dispatched_qty} | Ret: {item.already_returned_qty}
                      </span>
                      <span className="text-[10px] font-bold px-2 py-1 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 rounded-md border border-emerald-200 dark:border-emerald-800">
                        Max: {item.allow_excess ? Math.max(0, (item.actual_physically_dispatched || 0) - item.already_returned_qty) : item.remaining_eligible_qty}
                      </span>
                    </div>
                  </div>

                  <div className="mb-4">
                    <label className="flex items-start sm:items-center space-x-2 text-xs font-bold text-amber-700 dark:text-amber-400 cursor-pointer">
                      <input 
                        type="checkbox" 
                        checked={item.allow_excess}
                        onChange={e => {
                          handleUpdateItem(idx, 'allow_excess', e.target.checked);
                          if (!e.target.checked) handleUpdateItem(idx, 'actual_physically_dispatched', undefined);
                        }}
                        className="rounded text-amber-500 focus:ring-amber-500 w-4 h-4 mt-0.5 sm:mt-0 flex-shrink-0"
                      />
                      <span className="leading-tight">Dispatched less in system by mistake (Handle Excess Return)</span>
                    </label>
                  </div>

                  <div className={`grid gap-4 items-end ${item.allow_excess ? 'grid-cols-3' : 'grid-cols-2'}`}>
                    {item.allow_excess && (
                      <div>
                        <label className="block text-[10px] font-bold text-gray-500 dark:text-gray-400 mb-1 uppercase">Actual Qty <span className="text-red-500">*</span></label>
                        <input
                          type="number"
                          min={item.dispatched_qty + 1}
                          value={item.actual_physically_dispatched || ''}
                          onChange={e => handleUpdateItem(idx, 'actual_physically_dispatched', parseInt(e.target.value) || undefined)}
                          className="w-full px-3 py-2 bg-amber-50 dark:bg-gray-800 border border-amber-200 dark:border-gray-700 rounded-lg text-sm font-bold text-amber-900 dark:text-amber-300 outline-none focus:ring-2 focus:ring-amber-500"
                          placeholder="Actual Qty"
                        />
                      </div>
                    )}
                    <div>
                      <label className="block text-[10px] font-bold text-gray-500 dark:text-gray-400 mb-1 uppercase">Return Qty</label>
                      <input
                        type="number"
                        min="0"
                        value={item.return_qty || ''}
                        onChange={e => handleUpdateItem(idx, 'return_qty', parseInt(e.target.value) || 0)}
                        className="w-full px-3 py-2 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg text-sm font-bold text-gray-900 dark:text-white outline-none focus:ring-2 focus:ring-amber-500"
                        placeholder="0"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-gray-500 dark:text-gray-400 mb-1 uppercase">Condition</label>
                      <select
                        value={item.condition}
                        onChange={e => handleUpdateItem(idx, 'condition', e.target.value)}
                        disabled={item.return_qty === 0}
                        className={`w-full px-2 py-2 bg-white dark:bg-gray-800 border rounded-lg text-sm font-bold outline-none focus:ring-2 focus:ring-amber-500 overflow-hidden text-ellipsis ${item.condition === 'DAMAGED' ? 'border-red-300 dark:border-red-800 text-red-700 dark:text-red-400' : 'border-gray-200 dark:border-gray-700 text-blue-700 dark:text-blue-400'}`}
                      >
                        <option value="RESTOCK">Good (Restock)</option>
                        <option value="DAMAGED">Damaged (Waste)</option>
                      </select>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="mb-6">
              <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-2 uppercase tracking-wider">Reason / Notes <span className="text-red-500">*</span></label>
              <textarea
                value={returnReason}
                onChange={e => setReturnReason(e.target.value)}
                placeholder="Please explain why the items are being returned..."
                rows={3}
                className="w-full px-4 py-3 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl text-sm font-medium text-gray-900 dark:text-white focus:bg-white dark:focus:bg-gray-800 focus:ring-2 focus:ring-amber-500 outline-none resize-none"
              />
            </div>

            <div className="flex justify-end pt-4 border-t border-gray-100 dark:border-gray-800">
              <button
                onClick={handleSubmit}
                disabled={isSubmitting}
                className="w-full sm:w-auto justify-center px-8 py-3 bg-amber-500 hover:bg-amber-600 disabled:bg-gray-300 dark:disabled:bg-gray-800 text-white text-sm font-black rounded-xl shadow-lg shadow-amber-500/20 flex items-center transition-all active:scale-95 cursor-pointer"
              >
                {isSubmitting ? (
                  <Loader2 className="w-5 h-5 animate-spin" />
                ) : (
                  <>Process Return <CheckCircle2 className="w-5 h-5 ml-2" /></>
                )}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
