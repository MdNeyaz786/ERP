'use client';

import React, { useState, useEffect, useRef, useMemo, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  getPartiesForLedger,
  getPartyLedger,
  recordPayment,
  PartyLedgerResult,
  InvoiceLedgerItem,
  DispatchedGoodsItem,
  DetailedPaymentRecord,
} from '@/app/actions/ledger';
import {
  BookOpen,
  Search,
  PlusCircle,
  ArrowDownLeft,
  ArrowUpRight,
  Wallet,
  Receipt,
  FileText,
  Building2,
  CheckCircle2,
  AlertCircle,
  Loader2,
  X,
  Plus,
  RefreshCw,
  Download,
  Calendar,
  CreditCard,
  Check,
  ChevronRight,
  ExternalLink,
  Clock,
  Sparkles,
  Filter,
  ArrowUpDown,
  Truck,
  Eye,
  Package,
  Share2,
  Printer,
  FileSpreadsheet,
  Layers,
  Car,
  User,
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { format } from 'date-fns';
import Link from 'next/link';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import PartyCreatorModal from '@/components/shared/PartyCreatorModal';
import DocumentDownloadMenu from '@/components/shared/DocumentDownloadMenu';

function PartyLedgerContent() {
  const searchParams = useSearchParams();
  const urlPartyId = searchParams.get('partyId') || '';

  const [parties, setParties] = useState<any[]>([]);
  const [selectedPartyId, setSelectedPartyId] = useState<string>(urlPartyId);
  const [partySearchTerm, setPartySearchTerm] = useState('');
  const [isPartyDropdownOpen, setIsPartyDropdownOpen] = useState(false);

  const [ledgerData, setLedgerData] = useState<PartyLedgerResult | null>(null);
  const [isLoadingLedger, setIsLoadingLedger] = useState(false);
  const [ledgerError, setLedgerError] = useState<string | null>(null);

  // Main Navigation Tabs: 'statement' vs 'goods' vs 'documents' vs 'payments'
  const [mainTab, setMainTab] = useState<'statement' | 'goods' | 'documents' | 'payments'>('statement');
  const [goodsSearch, setGoodsSearch] = useState('');
  const [paymentsSearch, setPaymentsSearch] = useState('');
  const [paymentModeFilter, setPaymentModeFilter] = useState<'ALL' | 'CASH' | 'ONLINE'>('ALL');

  // Filter & Search inside ledger
  const [docTypeFilter, setDocTypeFilter] = useState<'ALL' | 'CHALLAN' | 'INVOICE'>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'UNPAID' | 'PARTIAL' | 'PAID'>('ALL');
  const [timeRange, setTimeRange] = useState<'ALL' | 'TODAY' | '7DAYS' | 'MONTH'>('ALL');
  const [sortOrder, setSortOrder] = useState<'NEWEST' | 'OLDEST' | 'AMOUNT_HIGH' | 'AMOUNT_LOW'>('NEWEST');
  const [invoiceSearch, setInvoiceSearch] = useState('');
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const filterRef = useRef<HTMLDivElement>(null);

  // Statement Filters (for Account Statement tab)
  const [statementFilterOpen, setStatementFilterOpen] = useState(false);
  const [statementTypeFilter, setStatementTypeFilter] = useState<'ALL' | 'DISPATCH' | 'PAYMENT'>('ALL');
  const [statementTimeRange, setStatementTimeRange] = useState<'ALL' | 'TODAY' | '7DAYS' | 'MONTH'>('ALL');
  const [statementModeFilter, setStatementModeFilter] = useState<'ALL' | 'CASH' | 'ONLINE'>('ALL');
  const [statementSortOrder, setStatementSortOrder] = useState<'NEWEST' | 'OLDEST' | 'AMOUNT_HIGH' | 'AMOUNT_LOW'>('NEWEST');
  const statementFilterRef = useRef<HTMLDivElement>(null);

  const statementActiveFiltersCount =
    (statementTypeFilter !== 'ALL' ? 1 : 0) +
    (statementTimeRange !== 'ALL' ? 1 : 0) +
    (statementModeFilter !== 'ALL' ? 1 : 0) +
    (statementSortOrder !== 'NEWEST' ? 1 : 0);

  // Click outside to close filter popovers
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (filterRef.current && !filterRef.current.contains(e.target as Node)) {
        setIsFilterOpen(false);
      }
      if (statementFilterRef.current && !statementFilterRef.current.contains(e.target as Node)) {
        setStatementFilterOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Export Account Statement to PDF
  const handleExportAccountPDF = () => {
    if (!ledgerData?.party || !ledgerData?.khata_statement) return;
    const doc = new jsPDF('p', 'mm', 'a4');

    doc.setFontSize(16);
    doc.text(`Account Statement: ${ledgerData.party.party_name}`, 14, 18);

    doc.setFontSize(9);
    doc.setTextColor(100);
    const partyInfo = [
      ledgerData.party.phone ? `Phone: ${ledgerData.party.phone}` : '',
      ledgerData.party.gstin ? `GSTIN: ${ledgerData.party.gstin}` : '',
      ledgerData.party.state ? `State: ${ledgerData.party.state}` : '',
    ].filter(Boolean).join(' • ');
    if (partyInfo) doc.text(partyInfo, 14, 24);

    doc.text(
      `Total Dispatched: INR ${ledgerData.total_billed.toFixed(2)} | Total Received: INR ${ledgerData.total_paid.toFixed(2)} (Cash: INR ${(ledgerData.total_cash_paid || 0).toFixed(2)}, Online: INR ${(ledgerData.total_online_paid || 0).toFixed(2)}) | Net Balance Due: INR ${ledgerData.total_pending.toFixed(2)}`,
      14,
      30
    );
    doc.text(`Generated on: ${format(new Date(), 'dd MMMM yyyy, hh:mm a')}`, 14, 36);

    const rows = (filteredStatementRows || []).map((row) => [
      format(new Date(row.date), 'dd/MM/yyyy'),
      row.doc_no,
      row.description,
      row.payment_mode || (row.type === 'DISPATCH' ? 'Dispatched' : 'Payment'),
      row.debit > 0 ? `INR ${row.debit.toFixed(2)}` : '-',
      row.credit > 0 ? `INR ${row.credit.toFixed(2)}` : '-',
      `INR ${row.balance.toFixed(2)}`,
    ]);

    autoTable(doc, {
      startY: 42,
      head: [['Date', 'Ref / Doc #', 'Particulars', 'Payment Mode', 'Debit', 'Credit', 'Balance Due']],
      body: rows,
      theme: 'grid',
      headStyles: { fillColor: [30, 41, 59] },
      styles: { fontSize: 8 },
    });

    doc.save(`Account_Statement_${ledgerData.party.party_name.replace(/\s+/g, '_')}.pdf`);
  };

  // WhatsApp Share statement summary
  const handleShareWhatsApp = () => {
    if (!ledgerData?.party) return;
    const p = ledgerData.party;
    const text = `*Floor Book — Customer Account Statement*
*Customer:* ${p.party_name}
${p.phone ? `*Phone:* ${p.phone}\n` : ''}${p.gstin ? `*GSTIN:* ${p.gstin}\n` : ''}
*Financial Summary:*
• Total Dispatched / Billed: ₹ ${ledgerData.total_billed.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
• Total Payments Received: ₹ ${ledgerData.total_paid.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
   - Cash Received: ₹ ${(ledgerData.total_cash_paid || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
   - Online / Bank Transfers: ₹ ${(ledgerData.total_online_paid || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
• *Outstanding Balance Due:* ₹ ${ledgerData.total_pending.toLocaleString('en-IN', { minimumFractionDigits: 2 })}

Date: ${format(new Date(), 'dd MMM yyyy')}`;

    const cleanPhone = (p.phone || '').replace(/[^0-9]/g, '');
    const waUrl = cleanPhone.length >= 10
      ? `https://wa.me/91${cleanPhone}?text=${encodeURIComponent(text)}`
      : `https://wa.me/?text=${encodeURIComponent(text)}`;
    window.open(waUrl, '_blank');
  };



  const activeFiltersCount =
    (statusFilter !== 'ALL' ? 1 : 0) +
    (timeRange !== 'ALL' ? 1 : 0) +
    (sortOrder !== 'NEWEST' ? 1 : 0);

  // Bill-to-Bill Settlement Modal
  const [selectedInvoice, setSelectedInvoice] = useState<InvoiceLedgerItem | null>(null);
  const [paymentAmount, setPaymentAmount] = useState('');
  const [paymentMode, setPaymentMode] = useState<'UPI' | 'CASH' | 'BANK' | 'CHEQUE'>('UPI');
  const [paymentDate, setPaymentDate] = useState(new Date().toISOString().slice(0, 10));
  const [referenceNo, setReferenceNo] = useState('');
  const [paymentNotes, setPaymentNotes] = useState('');
  const [isSavingPayment, setIsSavingPayment] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  // Create Party Modal
  const [isCreatePartyModalOpen, setIsCreatePartyModalOpen] = useState(false);

  // Keep selectedPartyId in sync if URL query changes
  useEffect(() => {
    if (urlPartyId) {
      setSelectedPartyId(urlPartyId);
    }
  }, [urlPartyId]);

  // 1. Fetch parties list on mount
  useEffect(() => {
    loadParties();
  }, []);

  const loadParties = async () => {
    const list = await getPartiesForLedger();
    setParties(list);
  };

  // 2. Fetch Ledger whenever selectedPartyId changes
  useEffect(() => {
    if (!selectedPartyId) {
      setLedgerData(null);
      return;
    }
    fetchLedger(selectedPartyId);
  }, [selectedPartyId]);

  const fetchLedger = async (partyId: string) => {
    setIsLoadingLedger(true);
    setLedgerError(null);
    try {
      const res = await getPartyLedger(partyId);
      setLedgerData(res);

      // If an invoice was open in the modal, refresh its data
      if (selectedInvoice) {
        const refreshedInv = res.invoices.find((inv) => inv.id === selectedInvoice.id);
        if (refreshedInv) {
          setSelectedInvoice(refreshedInv);
        }
      }
    } catch (err: any) {
      setLedgerError(err.message || 'Failed to load ledger data');
    } finally {
      setIsLoadingLedger(false);
    }
  };

  // 3. Open Bill Settlement Modal
  const handleOpenBillModal = (invoice: InvoiceLedgerItem) => {
    setSelectedInvoice(invoice);
    setPaymentAmount(invoice.pending_amount > 0 ? invoice.pending_amount.toString() : '');
    setReferenceNo('');
    setPaymentNotes('');
    setModalError(null);
  };

  // 4. Record Payment against Specific Bill
  const handleRecordBillPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPartyId || !selectedInvoice) return;

    const amt = Number(paymentAmount);
    if (isNaN(amt) || amt <= 0) {
      setModalError('Please enter a valid payment amount greater than zero');
      return;
    }

    if (amt > selectedInvoice.pending_amount + 0.05) {
      setModalError(`Amount cannot exceed pending bill balance of ₹${selectedInvoice.pending_amount.toFixed(2)}`);
      return;
    }

    setIsSavingPayment(true);
    setModalError(null);

    try {
      await recordPayment({
        party_id: selectedPartyId,
        invoice_id: selectedInvoice.id,
        amount: amt,
        payment_mode: paymentMode,
        payment_date: paymentDate ? new Date(paymentDate).toISOString() : undefined,
        reference_no: referenceNo.trim() || undefined,
        notes: paymentNotes.trim() || undefined,
      });

      // Clear input fields
      setPaymentAmount('');
      setReferenceNo('');
      setPaymentNotes('');

      // Refresh ledger & invoice state
      await fetchLedger(selectedPartyId);
    } catch (err: any) {
      setModalError(err.message || 'Failed to record bill payment');
    } finally {
      setIsSavingPayment(false);
    }
  };

  // Filter parties by search
  const filteredParties = parties.filter((p) =>
    p.party_name.toLowerCase().includes(partySearchTerm.toLowerCase().trim()) ||
    (p.phone && p.phone.includes(partySearchTerm.trim())) ||
    (p.gstin && p.gstin.toLowerCase().includes(partySearchTerm.toLowerCase().trim()))
  );

  const selectedParty = parties.find((p) => p.id === selectedPartyId) || ledgerData?.party;

  // Filter & Sort invoices and challans list
  const allLedgerItems = (ledgerData?.documents || ledgerData?.invoices || []);
  const displayedInvoices = allLedgerItems
    .filter((inv) => {
      // 0. Document Type Filter
      if (docTypeFilter !== 'ALL' && inv.doc_type !== docTypeFilter) return false;

      // 1. Status Filter
      if (statusFilter !== 'ALL') {
        if (statusFilter === 'UNPAID') {
          if (inv.status !== 'UNPAID' && inv.status !== 'DISPATCHED') return false;
        } else if (statusFilter === 'PAID') {
          if (inv.status !== 'PAID' && inv.status !== 'BILLED') return false;
        } else if (inv.status !== statusFilter) {
          return false;
        }
      }

      // 2. Date Range Filter
      const docDateStr = inv.date || inv.invoice_date;
      if (timeRange !== 'ALL' && docDateStr) {
        const invDate = new Date(docDateStr);
        const now = new Date();
        if (timeRange === 'TODAY') {
          const todayStr = format(now, 'yyyy-MM-dd');
          const invDateStr = format(invDate, 'yyyy-MM-dd');
          if (invDateStr !== todayStr) return false;
        } else if (timeRange === '7DAYS') {
          const diffDays = (now.getTime() - invDate.getTime()) / (1000 * 3600 * 24);
          if (diffDays > 7 || diffDays < 0) return false;
        } else if (timeRange === 'MONTH') {
          const diffDays = (now.getTime() - invDate.getTime()) / (1000 * 3600 * 24);
          if (diffDays > 30 || diffDays < 0) return false;
        }
      }

      // 3. Search query filter
      if (invoiceSearch.trim()) {
        const q = invoiceSearch.toLowerCase().trim();
        const matchNo = (inv.doc_no || inv.invoice_no || '').toLowerCase().includes(q);
        const matchChallan = (inv.challan_number || '').toString().includes(q);
        const matchSummary = (inv.items_summary || '').toLowerCase().includes(q);
        const matchShipTo = (inv.ship_to_name || '').toLowerCase().includes(q);
        return matchNo || matchChallan || matchSummary || matchShipTo;
      }
      return true;
    })
    .sort((a, b) => {
      const dateA = new Date(a.date || a.invoice_date || 0).getTime();
      const dateB = new Date(b.date || b.invoice_date || 0).getTime();
      if (sortOrder === 'NEWEST') {
        return dateB - dateA;
      } else if (sortOrder === 'OLDEST') {
        return dateA - dateB;
      } else if (sortOrder === 'AMOUNT_HIGH') {
        return b.grand_total - a.grand_total;
      } else if (sortOrder === 'AMOUNT_LOW') {
        return a.grand_total - b.grand_total;
      }
      return 0;
    });

  // Filtered Dispatched Goods for 'goods' tab
  const filteredDispatchedGoods = useMemo(() => {
    if (!ledgerData?.dispatched_goods) return [];
    if (!goodsSearch.trim()) return ledgerData.dispatched_goods;
    const q = goodsSearch.toLowerCase().trim();
    return ledgerData.dispatched_goods.filter(
      (g) =>
        g.shade_code.toLowerCase().includes(q) ||
        g.group_name.toLowerCase().includes(q) ||
        g.item_category.toLowerCase().includes(q) ||
        (g.accessory_name && g.accessory_name.toLowerCase().includes(q)) ||
        g.challan_number.toString().includes(q) ||
        (g.invoice_no && g.invoice_no.toLowerCase().includes(q))
    );
  }, [ledgerData?.dispatched_goods, goodsSearch]);

  // Filtered Payments for 'payments' tab
  const filteredPayments = useMemo(() => {
    if (!ledgerData?.all_payments) return [];
    let list = ledgerData.all_payments;
    if (paymentModeFilter !== 'ALL') {
      if (paymentModeFilter === 'CASH') {
        list = list.filter((p) => p.payment_mode === 'CASH');
      } else {
        list = list.filter((p) => p.payment_mode !== 'CASH');
      }
    }
    if (paymentsSearch.trim()) {
      const q = paymentsSearch.toLowerCase().trim();
      list = list.filter(
        (p) =>
          p.receipt_no.toLowerCase().includes(q) ||
          p.payment_mode.toLowerCase().includes(q) ||
          (p.reference_no && p.reference_no.toLowerCase().includes(q)) ||
          (p.notes && p.notes.toLowerCase().includes(q)) ||
          (p.invoice_no && p.invoice_no.toLowerCase().includes(q))
      );
    }
    return list;
  }, [ledgerData?.all_payments, paymentModeFilter, paymentsSearch]);

  // Filtered Statement Rows for 'statement' tab
  const filteredStatementRows = useMemo(() => {
    if (!ledgerData?.khata_statement) return [];
    let rows = [...ledgerData.khata_statement];

    // 1. Transaction Type
    if (statementTypeFilter !== 'ALL') {
      rows = rows.filter((r) => r.type === statementTypeFilter);
    }

    // 2. Payment Mode
    if (statementModeFilter !== 'ALL') {
      if (statementModeFilter === 'CASH') {
        rows = rows.filter((r) => r.payment_mode === 'CASH');
      } else if (statementModeFilter === 'ONLINE') {
        rows = rows.filter((r) => r.payment_mode && r.payment_mode !== 'CASH');
      }
    }

    // 3. Date Range
    if (statementTimeRange !== 'ALL') {
      const now = new Date();
      rows = rows.filter((r) => {
        const d = new Date(r.date);
        if (statementTimeRange === 'TODAY') {
          return format(d, 'yyyy-MM-dd') === format(now, 'yyyy-MM-dd');
        } else if (statementTimeRange === '7DAYS') {
          const diffDays = (now.getTime() - d.getTime()) / (1000 * 3600 * 24);
          return diffDays >= 0 && diffDays <= 7;
        } else if (statementTimeRange === 'MONTH') {
          const diffDays = (now.getTime() - d.getTime()) / (1000 * 3600 * 24);
          return diffDays >= 0 && diffDays <= 30;
        }
        return true;
      });
    }

    // 4. Sort Order
    if (statementSortOrder === 'OLDEST') {
      rows.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
    } else if (statementSortOrder === 'AMOUNT_HIGH') {
      rows.sort((a, b) => Math.max(b.debit, b.credit) - Math.max(a.debit, a.credit));
    } else if (statementSortOrder === 'AMOUNT_LOW') {
      rows.sort((a, b) => Math.max(a.debit, a.credit) - Math.max(b.debit, b.credit));
    } else {
      rows.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
    }

    return rows;
  }, [ledgerData?.khata_statement, statementTypeFilter, statementModeFilter, statementTimeRange, statementSortOrder]);

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-[#06090e] p-3 sm:p-5 lg:p-6 font-sans">
      <div className="max-w-[1600px] mx-auto space-y-4">

        {/* ── Page Header Bar ──────────────────────────────── */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-blue-600/10 dark:bg-blue-500/20 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0 border border-blue-500/20">
              <BookOpen className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-black tracking-tight text-gray-900 dark:text-white leading-tight">
                Party Ledger
              </h1>
            </div>
          </div>
        </div>

        {/* ── 2-Column Master-Detail Layout ────────────────── */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">

          {/* ── LEFT COLUMN: Customer Selection Sidebar (Tab) ── */}
          <div className="lg:col-span-4 xl:col-span-3 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-2xl shadow-2xs overflow-hidden lg:sticky lg:top-[74px] lg:h-[calc(100vh-168px)] flex flex-col self-start">

            {selectedParty ? (
              /* Dedicated Customer Profile Card (Replaces list upon selection) */
              <div className="h-full flex flex-col justify-between p-4 overflow-y-auto">
                <div>
                  {/* Top Bar with Cancel / Deselect Button */}
                  <div className="flex items-center justify-between pb-3 border-b border-gray-100 dark:border-gray-800">
                    <span className="text-[10.5px] font-bold uppercase tracking-wider text-gray-400">
                      Customer Profile
                    </span>
                    <button
                      type="button"
                      onClick={() => setSelectedPartyId('')}
                      className="p-1.5 rounded-xl text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors cursor-pointer"
                      title="Choose another customer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Centered Avatar Icon & Party Info */}
                  <div className="flex flex-col items-center text-center pt-5 pb-4">
                    <div className="w-16 h-16 rounded-2xl bg-gradient-to-tr from-blue-600 to-indigo-600 text-white flex items-center justify-center shadow-lg shadow-blue-500/20 mb-3 ring-4 ring-blue-50 dark:ring-blue-950/60">
                      <User className="w-8 h-8" />
                    </div>
                    <h3 className="text-base font-black text-gray-900 dark:text-white leading-tight px-1">
                      {selectedParty.party_name}
                    </h3>
                    {selectedParty.state && (
                      <span className="mt-2 inline-flex items-center text-[10.5px] font-bold px-2.5 py-0.5 rounded-full bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800/80">
                        {selectedParty.state}
                      </span>
                    )}
                  </div>

                  {/* Customer Contact & Tax Details */}
                  <div className="space-y-2.5 pt-2">
                    {selectedParty.phone && (
                      <div className="p-3 bg-gray-50/80 dark:bg-gray-800/40 rounded-xl border border-gray-100 dark:border-gray-800/80">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400 mb-0.5">Phone Number</p>
                        <p className="text-xs font-mono font-bold text-gray-800 dark:text-gray-200 flex items-center gap-1.5">
                          <span>📞</span>
                          <span>{selectedParty.phone}</span>
                        </p>
                      </div>
                    )}

                    {selectedParty.gstin && (
                      <div className="p-3 bg-gray-50/80 dark:bg-gray-800/40 rounded-xl border border-gray-100 dark:border-gray-800/80">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400 mb-0.5">GSTIN</p>
                        <p className="text-xs font-mono font-bold text-gray-800 dark:text-gray-200">
                          {selectedParty.gstin}
                        </p>
                      </div>
                    )}

                    {selectedParty.address && (
                      <div className="p-3 bg-gray-50/80 dark:bg-gray-800/40 rounded-xl border border-gray-100 dark:border-gray-800/80">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400 mb-0.5">Billing Address</p>
                        <p className="text-xs text-gray-600 dark:text-gray-300 leading-relaxed">
                          📍 {selectedParty.address}
                        </p>
                      </div>
                    )}
                  </div>
                </div>

                {/* Bottom Action: Switch Customer */}
                <div className="pt-4 border-t border-gray-100 dark:border-gray-800 mt-4">
                  <button
                    type="button"
                    onClick={() => setSelectedPartyId('')}
                    className="w-full py-2.5 px-3 bg-gray-100 hover:bg-gray-200 dark:bg-gray-800 dark:hover:bg-gray-750 text-gray-700 dark:text-gray-200 text-xs font-bold rounded-xl transition-all cursor-pointer text-center flex items-center justify-center gap-1.5"
                  >
                    <ArrowUpDown className="w-3.5 h-3.5" />
                    <span>Change Customer</span>
                  </button>
                </div>
              </div>
            ) : (
              /* Directory View: Header, Search Bar & Scrollable List */
              <>
                {/* Sidebar Header */}
                <div className="p-3.5 border-b border-gray-100 dark:border-gray-800 flex items-center justify-between bg-gray-50/50 dark:bg-gray-800/30">
                  <div className="flex items-center gap-2">
                    <Building2 className="w-4 h-4 text-blue-500" />
                    <span className="text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-gray-300">
                      Customers
                    </span>
                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-gray-200 dark:bg-gray-800 text-gray-700 dark:text-gray-300">
                      {filteredParties.length}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsCreatePartyModalOpen(true)}
                    className="p-1 rounded-lg text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 transition-colors cursor-pointer"
                    title="Add New Customer"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>

                {/* Search Input Bar */}
                <div className="p-2.5 border-b border-gray-100 dark:border-gray-800">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={partySearchTerm}
                      onChange={(e) => setPartySearchTerm(e.target.value)}
                      placeholder="Search customer, phone, GSTIN..."
                      className="w-full pl-10 pr-8 py-2 bg-gray-50 dark:bg-gray-800/80 border border-gray-200 dark:border-gray-700 rounded-xl text-xs font-medium text-gray-900 dark:text-white placeholder:text-gray-400 focus:outline-none focus:ring-1 focus:ring-blue-500 transition-all"
                    />
                    {partySearchTerm && (
                      <button
                        type="button"
                        onClick={() => setPartySearchTerm('')}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Customer List */}
                <div className="overflow-y-auto divide-y divide-gray-100 dark:divide-gray-800/60 p-1.5 space-y-0.5 flex-1">
                  {filteredParties.length === 0 ? (
                    <div className="p-8 text-center text-xs text-gray-400">
                      No customers found matching &quot;{partySearchTerm}&quot;
                    </div>
                  ) : (
                    filteredParties.map((p) => {
                      const isSelected = selectedPartyId === p.id;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => {
                            setSelectedPartyId(p.id);
                          }}
                          className={`w-full text-left p-3 rounded-xl transition-all cursor-pointer flex items-center justify-between gap-2.5 ${
                            isSelected
                              ? 'bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 text-blue-900 dark:text-white shadow-2xs'
                              : 'hover:bg-gray-50 dark:hover:bg-gray-800/60 border border-transparent text-gray-800 dark:text-gray-200'
                          }`}
                        >
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-bold truncate leading-snug text-gray-900 dark:text-white">
                              {p.party_name}
                            </p>
                            <div className="flex items-center gap-2 text-[10px] text-gray-400 mt-0.5 font-mono truncate">
                              {p.phone && <span>📞 {p.phone}</span>}
                              {p.state && <span>• {p.state}</span>}
                              {p.gstin && <span className="truncate">• {p.gstin}</span>}
                            </div>
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              </>
            )}

          </div>

          {/* ── RIGHT COLUMN: Main Ledger Container Box ───────── */}
          <div className="lg:col-span-8 xl:col-span-9">
            {!selectedPartyId ? (
              <div className="bg-white dark:bg-gray-900/60 border border-gray-200 dark:border-gray-800 rounded-2xl p-12 text-center space-y-3">
                <div className="w-14 h-14 rounded-2xl bg-blue-500/10 text-blue-500 flex items-center justify-center mx-auto">
                  <BookOpen className="w-7 h-7" />
                </div>
                <h3 className="text-base font-bold text-gray-900 dark:text-white">
                  No Customer Selected
                </h3>
                <p className="text-xs text-gray-500 dark:text-gray-400 max-w-sm mx-auto">
                  Select a customer from the left sidebar to view their account statement, dispatched items history, invoices, and payment receipts.
                </p>
              </div>
            ) : isLoadingLedger ? (
              <div className="bg-white dark:bg-gray-900/60 border border-gray-200 dark:border-gray-800 rounded-2xl p-16 text-center text-gray-400 space-y-3">
                <Loader2 className="w-8 h-8 animate-spin text-blue-500 mx-auto" />
                <p className="text-xs font-bold uppercase tracking-wider text-gray-500">
                  Loading Ledger Details...
                </p>
              </div>
            ) : ledgerData ? (
              <div className="bg-white dark:bg-gray-900/60 backdrop-blur-xl border border-gray-200 dark:border-gray-800 rounded-2xl p-4 sm:p-5 space-y-4 shadow-2xs">

                {/* 1. Customer Header Inside Right Box */}
                <div className="flex items-center justify-between gap-3 pb-3 border-b border-gray-100 dark:border-gray-800">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <h2 className="text-base sm:text-lg font-black text-gray-900 dark:text-white tracking-tight truncate">
                      {ledgerData.party?.party_name || selectedParty?.party_name}
                    </h2>
                    {selectedParty?.state && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 shrink-0">
                        {selectedParty.state}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <Link
                      href={`/inventory/outward?partyId=${selectedPartyId}`}
                      className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 active:scale-95 text-white text-xs font-bold rounded-xl shadow-xs transition-all flex items-center gap-1.5 cursor-pointer"
                    >
                      <PlusCircle className="w-3.5 h-3.5" />
                      <span>Create Bill</span>
                    </Link>
                    <button
                      type="button"
                      onClick={() => fetchLedger(selectedPartyId)}
                      title="Refresh Ledger"
                      className="p-2 bg-gray-50 dark:bg-gray-800 hover:bg-gray-100 dark:hover:bg-gray-750 border border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300 rounded-xl transition-all cursor-pointer"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${isLoadingLedger ? 'animate-spin' : ''}`} />
                    </button>
                  </div>
                </div>

                {/* 2. 3 Compact Minimalist Boxes (Hostinger-Style) */}
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 sm:gap-3">

                  {/* Box 1: Total Billed (Full width on phone, 1 of 3 on desktop) */}
                  <div className="col-span-2 sm:col-span-1 bg-gray-50/70 dark:bg-gray-800/40 border border-gray-200/80 dark:border-gray-800 p-3 sm:p-3.5 rounded-xl flex flex-col justify-between">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                        Total Billed
                      </span>
                      <div className="p-1 rounded-md bg-blue-500/10 text-blue-500">
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      </div>
                    </div>
                    <div className="mt-1.5 sm:mt-2">
                      <p className="text-base sm:text-xl font-mono font-black text-gray-900 dark:text-white tracking-tight">
                        ₹ {ledgerData.total_billed.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                      </p>
                      <p className="text-[10px] text-gray-400 mt-0.5 sm:mt-1">
                        {ledgerData.total_challans_count || (ledgerData.challans ? ledgerData.challans.length : 0)} Challans • {ledgerData.total_invoices_count || 0} Invoices
                      </p>
                    </div>
                  </div>

                  {/* Box 2: Total Received (Left half on phone, 1 of 3 on desktop) */}
                  <div className="col-span-1 bg-gray-50/70 dark:bg-gray-800/40 border border-gray-200/80 dark:border-gray-800 p-3 sm:p-3.5 rounded-xl flex flex-col justify-between">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                        Total Received
                      </span>
                      <div className="p-1 rounded-md bg-emerald-500/10 text-emerald-500">
                        <ArrowDownLeft className="w-3.5 h-3.5" />
                      </div>
                    </div>
                    <div className="mt-1.5 sm:mt-2">
                      <p className="text-base sm:text-xl font-mono font-black text-emerald-600 dark:text-emerald-400 tracking-tight">
                        ₹ {ledgerData.total_paid.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                      </p>
                      <div className="flex items-center gap-1 mt-1 sm:mt-1.5 flex-wrap">
                        <span className="text-[9.5px] sm:text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-100/70 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                          Cash: ₹{(ledgerData.total_cash_paid || 0).toLocaleString('en-IN', { minimumFractionDigits: 0 })}
                        </span>
                        <span className="text-[9.5px] sm:text-[10px] font-bold px-1.5 py-0.5 rounded bg-blue-100/70 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
                          Online: ₹{(ledgerData.total_online_paid || 0).toLocaleString('en-IN', { minimumFractionDigits: 0 })}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Box 3: Outstanding Due (Right half on phone, 1 of 3 on desktop) */}
                  <div className={`col-span-1 p-3 sm:p-3.5 rounded-xl border flex flex-col justify-between ${
                    ledgerData.total_pending > 0
                      ? 'bg-rose-50/50 dark:bg-rose-950/20 border-rose-200 dark:border-rose-900/40'
                      : 'bg-emerald-50/50 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-900/40'
                  }`}>
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                        Outstanding Due
                      </span>
                      <div className={`p-1 rounded-md ${
                        ledgerData.total_pending > 0
                          ? 'bg-rose-500/20 text-rose-600 dark:text-rose-400'
                          : 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-400'
                      }`}>
                        <Wallet className="w-3.5 h-3.5" />
                      </div>
                    </div>
                    <div className="mt-1.5 sm:mt-2">
                      <p className={`text-base sm:text-xl font-mono font-black tracking-tight ${
                        ledgerData.total_pending > 0
                          ? 'text-rose-600 dark:text-rose-400'
                          : 'text-emerald-600 dark:text-emerald-400'
                      }`}>
                        ₹ {ledgerData.total_pending.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                      </p>
                      <div className="mt-1 flex items-center gap-1.5">
                        <span className={`inline-block w-1.5 h-1.5 rounded-full shrink-0 ${
                          ledgerData.total_pending > 0 ? 'bg-rose-500' : 'bg-emerald-500'
                        }`} />
                        <span className="text-[9.5px] sm:text-[10px] font-bold truncate">
                          {ledgerData.total_pending > 0 ? 'Pending Collection' : 'Fully Settled ✓'}
                        </span>
                      </div>
                    </div>
                  </div>

                </div>

                {/* 3. Navigation Tabs Bar */}
                <div className="flex items-center bg-gray-100 dark:bg-gray-800/80 p-1 rounded-xl text-xs font-bold overflow-x-auto no-scrollbar gap-1">
                  <button
                    type="button"
                    onClick={() => setMainTab('statement')}
                    className={`px-3 py-1.5 rounded-lg transition-all flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                      mainTab === 'statement'
                        ? 'bg-white dark:bg-gray-700 text-gray-900 dark:text-white shadow-2xs'
                        : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white'
                    }`}
                  >
                    <BookOpen className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                    <span>Account Statement ({filteredStatementRows.length})</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setMainTab('goods')}
                    className={`px-3 py-1.5 rounded-lg transition-all flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                      mainTab === 'goods'
                        ? 'bg-white dark:bg-gray-700 text-gray-900 dark:text-white shadow-2xs'
                        : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white'
                    }`}
                  >
                    <Package className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                    <span>Dispatched Items ({ledgerData.dispatched_goods?.length || 0})</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setMainTab('documents')}
                    className={`px-3 py-1.5 rounded-lg transition-all flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                      mainTab === 'documents'
                        ? 'bg-white dark:bg-gray-700 text-gray-900 dark:text-white shadow-2xs'
                        : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white'
                    }`}
                  >
                    <FileText className="w-3.5 h-3.5 text-purple-500 shrink-0" />
                    <span>Invoices & Challans ({allLedgerItems.length})</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setMainTab('payments')}
                    className={`px-3 py-1.5 rounded-lg transition-all flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                      mainTab === 'payments'
                        ? 'bg-white dark:bg-gray-700 text-gray-900 dark:text-white shadow-2xs'
                        : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white'
                    }`}
                  >
                    <Receipt className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                    <span>Payment Receipts ({ledgerData.all_payments?.length || 0})</span>
                  </button>
                </div>

                {/* ── TAB 1: ACCOUNT STATEMENT ───────────────────────── */}
                {mainTab === 'statement' && (
                  <div className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 shadow-2xs">
                    <div className="px-4 py-3.5 border-b border-gray-100 dark:border-gray-800 bg-gray-50/70 dark:bg-gray-800/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3 relative z-30 rounded-t-2xl">
                      <div>
                        <h3 className="text-sm font-black text-gray-900 dark:text-white flex items-center gap-2">
                          <BookOpen className="w-4 h-4 text-amber-500" />
                          <span>Customer Account Statement</span>
                        </h3>
                      </div>

                      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={handleShareWhatsApp}
                          className="px-2.5 sm:px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shadow-2xs cursor-pointer"
                          title="Share account summary on WhatsApp"
                        >
                          <svg className="w-3.5 h-3.5 fill-current shrink-0" viewBox="0 0 24 24">
                            <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.888 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z" />
                          </svg>
                          <span>Share</span>
                        </button>

                        <button
                          type="button"
                          onClick={handleExportAccountPDF}
                          className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shadow-2xs cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>Export PDF</span>
                        </button>

                        {/* Statement Filter Popover Button */}
                        <div className="relative shrink-0" ref={statementFilterRef}>
                          <button
                            type="button"
                            onClick={() => setStatementFilterOpen(!statementFilterOpen)}
                            className={`px-3 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer shadow-2xs ${
                              statementFilterOpen || statementActiveFiltersCount > 0
                                ? 'bg-blue-600 text-white border-blue-600 shadow-blue-500/20'
                                : 'bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-700'
                            }`}
                          >
                            <Filter className="w-3.5 h-3.5" />
                            <span>Filters</span>
                            {statementActiveFiltersCount > 0 && (
                              <span className="w-4 h-4 rounded-full bg-white text-blue-600 text-[10px] font-black flex items-center justify-center">
                                {statementActiveFiltersCount}
                              </span>
                            )}
                          </button>

                          {/* Filter Popover Dropdown */}
                          <AnimatePresence>
                            {statementFilterOpen && (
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
                                      Filter Statement
                                    </h4>
                                    {statementActiveFiltersCount > 0 && (
                                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-blue-100 dark:bg-blue-900/60 text-blue-700 dark:text-blue-300">
                                        {statementActiveFiltersCount} Active
                                      </span>
                                    )}
                                  </div>
                                  {statementActiveFiltersCount > 0 && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setStatementTypeFilter('ALL');
                                        setStatementModeFilter('ALL');
                                        setStatementTimeRange('ALL');
                                        setStatementSortOrder('NEWEST');
                                      }}
                                      className="text-[11px] font-bold text-red-500 hover:text-red-700 flex items-center gap-1 cursor-pointer"
                                    >
                                      <X className="w-3 h-3" />
                                      <span>Reset All</span>
                                    </button>
                                  )}
                                </div>

                                {/* 1. Transaction Type */}
                                <div>
                                  <label className="text-[11px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
                                    <CheckCircle2 className="w-3 h-3 text-blue-500" />
                                    <span>Transaction Type</span>
                                  </label>
                                  <div className="grid grid-cols-3 gap-1.5">
                                    {[
                                      { id: 'ALL', label: 'All' },
                                      { id: 'DISPATCH', label: 'Dispatches' },
                                      { id: 'PAYMENT', label: 'Payments' },
                                    ].map((t) => (
                                      <button
                                        key={t.id}
                                        type="button"
                                        onClick={() => setStatementTypeFilter(t.id as any)}
                                        className={`py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer text-center ${
                                          statementTypeFilter === t.id
                                            ? 'bg-blue-600 text-white shadow-2xs'
                                            : 'bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-750'
                                        }`}
                                      >
                                        {t.label}
                                      </button>
                                    ))}
                                  </div>
                                </div>

                                {/* 2. Payment Mode */}
                                <div>
                                  <label className="text-[11px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
                                    <CreditCard className="w-3 h-3 text-blue-500" />
                                    <span>Payment Mode</span>
                                  </label>
                                  <div className="grid grid-cols-3 gap-1.5">
                                    {[
                                      { id: 'ALL', label: 'All Modes' },
                                      { id: 'CASH', label: 'Cash' },
                                      { id: 'ONLINE', label: 'Online' },
                                    ].map((m) => (
                                      <button
                                        key={m.id}
                                        type="button"
                                        onClick={() => setStatementModeFilter(m.id as any)}
                                        className={`py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer text-center ${
                                          statementModeFilter === m.id
                                            ? 'bg-blue-600 text-white shadow-2xs'
                                            : 'bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-750'
                                        }`}
                                      >
                                        {m.label}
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
                                        onClick={() => setStatementTimeRange(d.id as any)}
                                        className={`py-1.5 px-2 rounded-lg text-xs font-bold transition-all cursor-pointer text-center ${
                                          statementTimeRange === d.id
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
                                      { id: 'AMOUNT_HIGH', label: '💰 Amount: High' },
                                      { id: 'AMOUNT_LOW', label: '📉 Amount: Low' },
                                    ].map((s) => (
                                      <button
                                        key={s.id}
                                        type="button"
                                        onClick={() => setStatementSortOrder(s.id as any)}
                                        className={`py-1.5 px-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer text-left flex items-center justify-between border ${
                                          statementSortOrder === s.id
                                            ? 'bg-blue-50 dark:bg-blue-950/50 border-blue-500 text-blue-600 dark:text-blue-400 shadow-2xs'
                                            : 'bg-gray-50 dark:bg-gray-800/80 border-gray-200 dark:border-gray-700/80 text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-750'
                                        }`}
                                      >
                                        <span className="truncate">{s.label}</span>
                                        {statementSortOrder === s.id && (
                                          <Check className="w-3 h-3 text-blue-600 shrink-0 ml-1" />
                                        )}
                                      </button>
                                    ))}
                                  </div>
                                </div>

                                {/* Apply & Close */}
                                <button
                                  type="button"
                                  onClick={() => setStatementFilterOpen(false)}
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
                            <th className="py-3 px-4">Ref / Doc #</th>
                            <th className="py-3 px-4">Particulars</th>
                            <th className="py-3 px-4 text-center">Payment Mode</th>
                            <th className="py-3 px-4 text-right text-rose-600 dark:text-rose-400">Debit</th>
                            <th className="py-3 px-4 text-right text-emerald-600 dark:text-emerald-400">Credit</th>
                            <th className="py-3 px-4 pr-5 text-right">Balance Due</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100 dark:divide-gray-800/60">
                          {filteredStatementRows.length === 0 ? (
                            <tr>
                              <td colSpan={7} className="py-12 text-center text-gray-400">
                                No ledger transactions found matching the selected filter.
                              </td>
                            </tr>
                          ) : (
                            filteredStatementRows.map((row) => (
                              <tr
                                key={row.id}
                                onClick={() => {
                                  if (row.type === 'DISPATCH' && row.challan_id) {
                                    window.open(`/api/challans/${row.challan_id}/pdf`, '_blank');
                                  } else if (row.type === 'DISPATCH' && row.invoice_id) {
                                    const inv = ledgerData.invoices.find((i) => i.id === row.invoice_id);
                                    if (inv) handleOpenBillModal(inv);
                                  } else if (row.type === 'PAYMENT') {
                                    setMainTab('payments');
                                  }
                                }}
                                className={`hover:bg-blue-50/50 dark:hover:bg-gray-800/60 transition-colors cursor-pointer group ${
                                  row.type === 'PAYMENT' ? 'bg-emerald-50/20 dark:bg-emerald-950/10' : ''
                                }`}
                                title={
                                  row.type === 'DISPATCH'
                                    ? 'Click to view / download Delivery Challan PDF'
                                    : 'Click to view payment receipts'
                                }
                              >
                                <td className="py-3 px-4 pl-5 font-medium text-gray-600 dark:text-gray-300 whitespace-nowrap">
                                  {format(new Date(row.date), 'dd MMM yyyy')}
                                </td>

                                <td className="py-3 px-4 whitespace-nowrap font-mono font-bold">
                                  {row.type === 'DISPATCH' ? (
                                    <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-blue-50 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800 group-hover:border-blue-400 dark:group-hover:border-blue-600 transition-colors">
                                      <span>{row.doc_no}</span>
                                      <ExternalLink className="w-3 h-3 opacity-0 group-hover:opacity-100 transition-opacity text-blue-500" />
                                    </span>
                                  ) : (
                                    <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                                      <span>{row.doc_no}</span>
                                    </span>
                                  )}
                                </td>

                                <td className="py-3 px-4 font-medium text-gray-900 dark:text-white">
                                  <p className="leading-snug">{row.description}</p>
                                  {row.ref_no && (
                                    <p className="text-[10px] text-gray-400 mt-0.5 font-mono">{row.ref_no}</p>
                                  )}
                                </td>

                                <td className="py-3 px-4 text-center whitespace-nowrap">
                                  {row.payment_mode ? (
                                    <span
                                      className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider ${
                                        row.payment_mode === 'CASH'
                                          ? 'bg-emerald-100 dark:bg-emerald-950/80 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                                          : 'bg-blue-100 dark:bg-blue-950/80 text-blue-800 dark:text-blue-300 border border-blue-200 dark:border-blue-800'
                                      }`}
                                    >
                                      {row.payment_mode === 'CASH' ? 'Cash' : row.payment_mode}
                                    </span>
                                  ) : (
                                    <span className="inline-flex items-center gap-1 text-[10.5px] font-medium text-gray-500 dark:text-gray-400 bg-gray-100 dark:bg-gray-800/80 px-2 py-0.5 rounded border border-gray-200/60 dark:border-gray-700/60">
                                      <Truck className="w-3 h-3 text-gray-400" />
                                      <span>Challan</span>
                                    </span>
                                  )}
                                </td>

                                <td className="py-3 px-4 text-right whitespace-nowrap font-mono font-bold text-rose-600 dark:text-rose-400">
                                  {row.debit > 0 ? (
                                    `₹ ${row.debit.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`
                                  ) : (
                                    <span className="inline-flex items-center text-[10px] font-bold text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40 px-2 py-0.5 rounded border border-amber-200/80 dark:border-amber-800/50">
                                      Unbilled Challan
                                    </span>
                                  )}
                                </td>

                                <td className="py-3 px-4 text-right whitespace-nowrap font-mono font-bold text-emerald-600 dark:text-emerald-400">
                                  {row.credit > 0
                                    ? `₹ ${row.credit.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`
                                    : '—'}
                                </td>

                                <td className="py-3 px-4 pr-5 text-right whitespace-nowrap font-mono font-black text-gray-900 dark:text-white">
                                  ₹ {row.balance.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

            {/* ── TAB 2: DISPATCHED GOODS HISTORY ─────────────────── */}
            {mainTab === 'goods' && (
              <div className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 shadow-2xs overflow-hidden">
                <div className="px-4 py-3.5 border-b border-gray-100 dark:border-gray-800 bg-gray-50/70 dark:bg-gray-800/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-black text-gray-900 dark:text-white flex items-center gap-2">
                      <Package className="w-4 h-4 text-blue-500" />
                      <span>Dispatched Goods History</span>
                    </h3>
                  </div>

                  {/* Search inside goods */}
                  <div className="relative w-full sm:w-64">
                    <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={goodsSearch}
                      onChange={(e) => setGoodsSearch(e.target.value)}
                      placeholder="Search shade, group, challan..."
                      className="w-full pl-9 pr-8 py-1.5 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl text-xs font-semibold text-gray-900 dark:text-white placeholder:text-gray-400 focus:outline-none"
                    />
                    {goodsSearch && (
                      <button
                        type="button"
                        onClick={() => setGoodsSearch('')}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-gray-50/80 dark:bg-gray-800/60 border-b border-gray-200 dark:border-gray-800 text-[11px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                        <th className="py-3 px-4 pl-5">Date</th>
                        <th className="py-3 px-4">Shade / Product</th>
                        <th className="py-3 px-4">Group & Category</th>
                        <th className="py-3 px-4">Challan / Invoice</th>
                        <th className="py-3 px-4 text-right">Quantity</th>
                        <th className="py-3 px-4 text-right">Unit Rate (₹)</th>
                        <th className="py-3 px-4 text-right">Total Amount (₹)</th>
                        <th className="py-3 px-4 pr-5">Destination & Vehicle</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100 dark:divide-gray-800/60">
                      {filteredDispatchedGoods.length === 0 ? (
                        <tr>
                          <td colSpan={8} className="py-12 text-center text-gray-400">
                            No dispatched goods found for this customer.
                          </td>
                        </tr>
                      ) : (
                        filteredDispatchedGoods.map((item: DispatchedGoodsItem) => (
                          <tr
                            key={`${item.challan_id}-${item.id}`}
                            className="hover:bg-blue-50/40 dark:hover:bg-gray-800/40 transition-colors"
                          >
                            {/* Date */}
                            <td className="py-3.5 px-4 pl-6 font-medium text-gray-600 dark:text-gray-300 whitespace-nowrap">
                              {format(new Date(item.date), 'dd MMM yyyy')}
                            </td>

                            {/* Shade Code (Clickable to Item Ledger!) */}
                            <td className="py-3.5 px-4 whitespace-nowrap">
                              <Link
                                href={`/inventory/item-ledger?shade=${encodeURIComponent(item.shade_code)}&group=${encodeURIComponent(item.group_name)}`}
                                className="inline-flex items-center gap-1 font-mono font-black text-xs px-2.5 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 dark:bg-blue-950/60 dark:hover:bg-blue-900/80 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800 transition-colors group cursor-pointer"
                                title={`Click to view full Item Movement History for ${item.shade_code}`}
                              >
                                <span>{item.shade_code}</span>
                                <ExternalLink className="w-3 h-3 opacity-60 group-hover:opacity-100 transition-opacity" />
                              </Link>
                            </td>

                            {/* Group & Category */}
                            <td className="py-3.5 px-4 text-gray-900 dark:text-white font-medium">
                              <p className="font-bold text-xs">{item.group_name}</p>
                              <p className="text-[10px] text-gray-400">
                                {item.item_category} {item.accessory_name ? `• ${item.accessory_name}` : ''}
                              </p>
                            </td>

                            {/* Challan & Invoice */}
                            <td className="py-3.5 px-4 whitespace-nowrap font-mono text-[11px]">
                              <p className="font-bold text-blue-600 dark:text-blue-400">
                                CH-{item.challan_number.toString().padStart(4, '0')}
                              </p>
                              {item.invoice_no ? (
                                <p className="text-gray-400">{item.invoice_no}</p>
                              ) : (
                                <span className="text-[10px] text-amber-600 dark:text-amber-400 font-semibold">Challan Only</span>
                              )}
                            </td>

                            {/* Quantity */}
                            <td className="py-3.5 px-4 text-right whitespace-nowrap font-mono font-bold text-gray-900 dark:text-white">
                              {item.quantity.toLocaleString('en-IN')} <span className="text-gray-400 font-normal">{item.unit || 'pcs'}</span>
                            </td>

                            {/* Rate */}
                            <td className="py-3.5 px-4 text-right whitespace-nowrap font-mono text-gray-600 dark:text-gray-300">
                              ₹ {item.price_per_unit.toFixed(2)}
                            </td>

                            {/* Total Amount */}
                            <td className="py-3.5 px-4 text-right whitespace-nowrap font-mono font-black text-gray-900 dark:text-white">
                              ₹ {item.total_amount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                            </td>

                            {/* Destination & Vehicle */}
                            <td className="py-3.5 px-4 pr-6 max-w-xs text-gray-600 dark:text-gray-300">
                              {item.vehicle_no && (
                                <p className="font-mono text-[10px] text-gray-500 dark:text-gray-400 flex items-center gap-1">
                                  <Car className="w-3 h-3 text-blue-500" />
                                  <span>{item.vehicle_no}</span>
                                </p>
                              )}
                              <p className="truncate text-[11px]" title={item.ship_to_name || ''}>
                                {item.ship_to_name || '—'}
                              </p>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* ── TAB 3: DOCUMENTS (Bills & Challans) ──────────────────── */}
            {mainTab === 'documents' && (
            <div className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 shadow-sm transition-colors">
              {/* Table Card Header */}
              <div className="px-4 sm:px-5 py-3.5 border-b border-gray-100 dark:border-gray-800 bg-gray-50/70 dark:bg-gray-800/50 flex flex-col md:flex-row md:items-center justify-between gap-3 rounded-t-2xl">
                {/* Left: Title + Document Type Switcher Tabs */}
                <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                  <div className="flex items-center space-x-2">
                    <BookOpen className="w-4 h-4 text-blue-500 shrink-0" />
                    <h3 className="text-sm font-bold text-gray-900 dark:text-white">
                      Party Documents
                    </h3>
                  </div>

                  {/* Tabs: All / Challans / Invoices */}
                  <div className="flex items-center bg-gray-200/70 dark:bg-gray-800 p-0.5 rounded-xl text-xs font-bold">
                    <button
                      type="button"
                      onClick={() => setDocTypeFilter('ALL')}
                      className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                        docTypeFilter === 'ALL'
                          ? 'bg-white dark:bg-gray-700 text-gray-900 dark:text-white shadow-xs'
                          : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white'
                      }`}
                    >
                      All ({allLedgerItems.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setDocTypeFilter('CHALLAN')}
                      className={`px-2.5 py-1 rounded-lg transition-all flex items-center gap-1 cursor-pointer ${
                        docTypeFilter === 'CHALLAN'
                          ? 'bg-blue-600 text-white shadow-xs'
                          : 'text-gray-600 dark:text-gray-400 hover:text-blue-600'
                      }`}
                    >
                      <Truck className="w-3 h-3" />
                      <span>Challans ({ledgerData.total_challans_count || (ledgerData.challans ? ledgerData.challans.length : 0)})</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setDocTypeFilter('INVOICE')}
                      className={`px-2.5 py-1 rounded-lg transition-all flex items-center gap-1 cursor-pointer ${
                        docTypeFilter === 'INVOICE'
                          ? 'bg-purple-600 text-white shadow-xs'
                          : 'text-gray-600 dark:text-gray-400 hover:text-purple-600'
                      }`}
                    >
                      <FileText className="w-3 h-3" />
                      <span>Invoices ({ledgerData.total_invoices_count || 0})</span>
                    </button>
                  </div>
                </div>

                {/* Right: Search Input + Filter Popover Button */}
                <div className="flex items-center gap-2 w-full md:w-auto">
                  {/* Search Bar */}
                  <div className="relative flex-1 sm:w-60 md:w-64">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-400 pointer-events-none" />
                    <input
                      type="text"
                      value={invoiceSearch}
                      onChange={(e) => setInvoiceSearch(e.target.value)}
                      placeholder="Search by doc #, goods or challan..."
                      className="w-full pl-9 pr-8 py-1.5 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl text-xs font-bold text-gray-900 dark:text-white placeholder:text-gray-400 focus:bg-white dark:focus:bg-gray-800 focus:ring-2 focus:ring-blue-500/30 outline-none transition-all shadow-xs"
                    />
                    {invoiceSearch && (
                      <button
                        type="button"
                        onClick={() => setInvoiceSearch('')}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </div>

                  {/* Filter Button & Dropdown Popover */}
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
                                Filter Invoices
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
                                  setStatusFilter('ALL');
                                  setTimeRange('ALL');
                                  setSortOrder('NEWEST');
                                }}
                                className="text-[11px] font-bold text-red-500 hover:text-red-700 flex items-center gap-1 cursor-pointer"
                              >
                                <X className="w-3 h-3" />
                                <span>Reset All</span>
                              </button>
                            )}
                          </div>

                          {/* 1. Status Filter */}
                          <div>
                            <label className="text-[11px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
                              <CheckCircle2 className="w-3 h-3 text-blue-500" />
                              <span>Payment Status</span>
                            </label>
                            <div className="grid grid-cols-4 gap-1.5">
                              {[
                                { id: 'ALL', label: 'All' },
                                { id: 'UNPAID', label: 'Pending' },
                                { id: 'PARTIAL', label: 'Partial' },
                                { id: 'PAID', label: 'Paid' },
                              ].map((st) => (
                                <button
                                  key={st.id}
                                  type="button"
                                  onClick={() => setStatusFilter(st.id as any)}
                                  className={`py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer text-center ${
                                    statusFilter === st.id
                                      ? 'bg-blue-600 text-white shadow-xs'
                                      : 'bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-750'
                                  }`}
                                >
                                  {st.label}
                                </button>
                              ))}
                            </div>
                          </div>

                          {/* 2. Date Created Range */}
                          <div>
                            <label className="text-[11px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
                              <Calendar className="w-3 h-3 text-blue-500" />
                              <span>Invoice Date</span>
                            </label>
                            <div className="grid grid-cols-2 gap-1.5">
                              {[
                                { id: 'ALL', label: 'All Time' },
                                { id: 'TODAY', label: 'Today' },
                                { id: '7DAYS', label: 'Last 7 Days' },
                                { id: 'MONTH', label: 'Last 30 Days' },
                              ].map((t) => (
                                <button
                                  key={t.id}
                                  type="button"
                                  onClick={() => setTimeRange(t.id as any)}
                                  className={`py-1.5 px-2 rounded-lg text-xs font-bold transition-all cursor-pointer text-center ${
                                    timeRange === t.id
                                      ? 'bg-gray-900 dark:bg-gray-100 text-white dark:text-gray-900 shadow-xs'
                                      : 'bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700'
                                  }`}
                                >
                                  {t.label}
                                </button>
                              ))}
                            </div>
                          </div>

                          {/* 3. Sort By */}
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

                          {/* Apply & Close */}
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

              {/* Documents (Challans & Invoices) Table */}
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-gray-50 dark:bg-gray-800/50 border-b border-gray-200 dark:border-gray-700/50 text-[11px] uppercase tracking-wider text-gray-500 dark:text-gray-400 font-bold">
                      <th className="p-4 pl-6 whitespace-nowrap">Date</th>
                      <th className="p-4 whitespace-nowrap">Type</th>
                      <th className="p-4 whitespace-nowrap">Document No.</th>
                      <th className="p-4 whitespace-nowrap">Details / Reference</th>
                      <th className="p-4 text-right whitespace-nowrap">Total Value</th>
                      <th className="p-4 text-right whitespace-nowrap text-emerald-600 dark:text-emerald-400">Paid Amount</th>
                      <th className="p-4 text-right whitespace-nowrap text-rose-600 dark:text-rose-400">Pending Due</th>
                      <th className="p-4 text-center whitespace-nowrap">Status</th>
                      <th className="p-4 pr-6 text-right whitespace-nowrap">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 dark:divide-gray-800/50 text-sm">
                    {displayedInvoices.length === 0 ? (
                      <tr>
                        <td colSpan={9} className="p-12 text-center text-gray-400">
                          No delivery challans or invoices found matching the selected filter.
                        </td>
                      </tr>
                    ) : (
                      displayedInvoices.map((item) => {
                        const isChallan = item.doc_type === 'CHALLAN';
                        const docDate = item.date || item.invoice_date || new Date().toISOString();

                        return (
                          <tr
                            key={`${item.doc_type}-${item.id}`}
                            onClick={() => {
                              if (isChallan) {
                                window.open(`/api/challans/${item.challan_id}/pdf`, '_blank');
                              } else {
                                handleOpenBillModal(item);
                              }
                            }}
                            className="hover:bg-blue-50/40 dark:hover:bg-gray-800/40 transition-colors cursor-pointer group"
                          >
                            {/* Date */}
                            <td className="p-4 pl-6 text-gray-600 dark:text-gray-300 font-medium whitespace-nowrap text-xs">
                              {format(new Date(docDate), 'dd MMM yyyy')}
                            </td>

                            {/* Document Type Badge */}
                            <td className="p-4 whitespace-nowrap">
                              {isChallan ? (
                                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[10.5px] font-black uppercase tracking-wider bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
                                  <Truck className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                                  <span>Challan</span>
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[10.5px] font-black uppercase tracking-wider bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800">
                                  <FileText className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" />
                                  <span>Invoice</span>
                                </span>
                              )}
                            </td>

                            {/* Document No */}
                            <td className="p-4 whitespace-nowrap">
                              <span className={`font-mono text-xs font-bold px-2.5 py-1 rounded-lg transition-colors ${
                                isChallan
                                  ? 'bg-blue-50 dark:bg-blue-900/30 text-blue-900 dark:text-blue-200 group-hover:bg-blue-100'
                                  : 'bg-gray-100 dark:bg-gray-800 text-gray-900 dark:text-white group-hover:bg-purple-100 dark:group-hover:bg-purple-900/40'
                              }`}>
                                {item.doc_no || (isChallan ? `CH-${item.challan_number}` : item.invoice_no)}
                              </span>
                            </td>

                            {/* Details / Reference */}
                            <td className="p-4 text-xs whitespace-nowrap">
                              {isChallan ? (
                                <div>
                                  <p className="font-semibold text-gray-900 dark:text-white">
                                    {item.items_count > 0 ? `${item.items_count} items (${item.total_qty} units)` : 'Dispatched items'}
                                  </p>
                                  {item.invoice_no ? (
                                    <span className="text-[10px] text-blue-600 dark:text-blue-400 font-bold">
                                      Billed: {item.invoice_no}
                                    </span>
                                  ) : (
                                    <span className="text-[10px] text-amber-600 dark:text-amber-400 font-bold">
                                      Unbilled Dispatch
                                    </span>
                                  )}
                                </div>
                              ) : (
                                <div>
                                  <span className="font-medium text-gray-600 dark:text-gray-300">
                                    Challan Ref: #{item.challan_number}
                                  </span>
                                </div>
                              )}
                            </td>

                            {/* Total Value */}
                            <td className="p-4 text-right whitespace-nowrap font-bold text-gray-900 dark:text-white">
                              ₹ {item.grand_total.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                            </td>

                            {/* Paid Amount */}
                            <td className="p-4 text-right whitespace-nowrap font-bold text-emerald-600 dark:text-emerald-400">
                              {item.paid_amount > 0
                                ? `₹ ${item.paid_amount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`
                                : '—'}
                            </td>

                            {/* Pending Due */}
                            <td className="p-4 text-right whitespace-nowrap font-black">
                              {isChallan ? (
                                item.invoice_no ? (
                                  <span className="text-gray-400 text-xs font-normal">Invoiced</span>
                                ) : (
                                  <span className="text-amber-600 dark:text-amber-400">
                                    ₹ {item.grand_total.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                                  </span>
                                )
                              ) : item.pending_amount > 0 ? (
                                <span className="text-rose-600 dark:text-rose-400">
                                  ₹ {item.pending_amount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                                </span>
                              ) : (
                                <span className="text-emerald-600 dark:text-emerald-400 font-bold">₹ 0.00</span>
                              )}
                            </td>

                            {/* Status Badge */}
                            <td className="p-4 text-center whitespace-nowrap">
                              <span
                                className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold uppercase tracking-wider ${
                                  item.status === 'PAID'
                                    ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800/60'
                                    : item.status === 'PARTIAL'
                                    ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-800/60'
                                    : item.status === 'BILLED'
                                    ? 'bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-400 border border-blue-200 dark:border-blue-800/60'
                                    : item.status === 'DISPATCHED'
                                    ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800/40'
                                    : 'bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-400 border border-rose-200 dark:border-rose-800/60'
                                }`}
                              >
                                {item.status === 'PAID'
                                  ? 'Fully Paid'
                                  : item.status === 'PARTIAL'
                                  ? 'Partially Paid'
                                  : item.status === 'BILLED'
                                  ? 'Billed'
                                  : item.status === 'DISPATCHED'
                                  ? 'Dispatched'
                                  : 'Pending'}
                              </span>
                            </td>

                            {/* Action 3-Dots Menu */}
                            <td className="p-4 pr-6 text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                              <div className="flex items-center justify-end">
                                <DocumentDownloadMenu
                                  docType={isChallan ? 'challan' : 'invoice'}
                                  docId={isChallan ? item.challan_id : item.id}
                                  pdfUrl={isChallan ? `/api/challans/${item.challan_id}/pdf` : `/api/invoices/${item.id}/pdf`}
                                  viewUrl={isChallan ? `/api/challans/${item.challan_id}/pdf` : `/api/invoices/${item.id}/pdf`}
                                  viewLabel={isChallan ? 'View Challan' : 'View Invoice'}
                                  defaultFileName={isChallan ? `Challan_${item.challan_number}` : `Tax_Invoice_${item.invoice_no}`}
                                  variant="dots"
                                  openDirection="down"
                                  align="right"
                                  extraActions={
                                    !isChallan && item.pending_amount > 0 ? (
                                      <button
                                        type="button"
                                        onClick={() => handleOpenBillModal(item)}
                                        className="w-full px-3 py-2 rounded-xl text-left text-xs font-bold flex items-center justify-between text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 transition-colors group cursor-pointer"
                                      >
                                        <div className="flex items-center gap-2.5">
                                          <div className="w-6 h-6 rounded-lg bg-blue-100 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                                            <CreditCard className="w-3.5 h-3.5" />
                                          </div>
                                          <div>
                                            <p className="font-bold leading-tight">Settle Bill</p>
                                            <p className="text-[10px] text-gray-400 font-normal">Record payment</p>
                                          </div>
                                        </div>
                                        <ChevronRight className="w-3.5 h-3.5 text-blue-500 opacity-70" />
                                      </button>
                                    ) : undefined
                                  }
                                />
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
            )}

            {/* ── TAB 4: PAYMENT RECEIPTS ────────────────────────── */}
            {mainTab === 'payments' && (
              <div className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 shadow-2xs overflow-hidden">
                <div className="px-4 py-3.5 border-b border-gray-100 dark:border-gray-800 bg-gray-50/70 dark:bg-gray-800/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-black text-gray-900 dark:text-white flex items-center gap-2">
                      <Receipt className="w-4 h-4 text-emerald-500" />
                      <span>Payment Receipts Register</span>
                    </h3>
                  </div>

                  <div className="flex items-center gap-2 flex-wrap">
                    {/* Mode Filter */}
                    <div className="flex items-center bg-gray-100 dark:bg-gray-800 p-0.5 rounded-xl text-xs font-bold">
                      <button
                        type="button"
                        onClick={() => setPaymentModeFilter('ALL')}
                        className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                          paymentModeFilter === 'ALL'
                            ? 'bg-white dark:bg-gray-700 text-gray-900 dark:text-white shadow-2xs'
                            : 'text-gray-600 dark:text-gray-400'
                        }`}
                      >
                        All
                      </button>
                      <button
                        type="button"
                        onClick={() => setPaymentModeFilter('CASH')}
                        className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                          paymentModeFilter === 'CASH'
                            ? 'bg-emerald-600 text-white shadow-2xs'
                            : 'text-gray-600 dark:text-gray-400 hover:text-emerald-600'
                        }`}
                      >
                        Cash
                      </button>
                      <button
                        type="button"
                        onClick={() => setPaymentModeFilter('ONLINE')}
                        className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                          paymentModeFilter === 'ONLINE'
                            ? 'bg-blue-600 text-white shadow-2xs'
                            : 'text-gray-600 dark:text-gray-400 hover:text-blue-600'
                        }`}
                      >
                        Online
                      </button>
                    </div>

                    {/* Search inside payments */}
                    <div className="relative w-full sm:w-56">
                      <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        value={paymentsSearch}
                        onChange={(e) => setPaymentsSearch(e.target.value)}
                        placeholder="Search receipt, UTR, note..."
                        className="w-full pl-9 pr-7 py-1.5 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl text-xs font-semibold text-gray-900 dark:text-white placeholder:text-gray-400 focus:outline-none"
                      />
                    </div>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-gray-50/80 dark:bg-gray-800/60 border-b border-gray-200 dark:border-gray-800 text-[11px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                        <th className="py-3 px-4 pl-5">Payment Date</th>
                        <th className="py-3 px-4">Receipt No.</th>
                        <th className="py-3 px-4 text-center">Payment Mode</th>
                        <th className="py-3 px-4">Ref / UTR No.</th>
                        <th className="py-3 px-4">Linked Bill</th>
                        <th className="py-3 px-4">Notes / Remarks</th>
                        <th className="py-3 px-4 pr-5 text-right">Amount Received</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100 dark:divide-gray-800/60">
                      {filteredPayments.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="py-12 text-center text-gray-400">
                            No payment receipts found matching this filter.
                          </td>
                        </tr>
                      ) : (
                        filteredPayments.map((p: DetailedPaymentRecord) => {
                          const isCash = p.payment_mode === 'CASH';
                          return (
                            <tr
                              key={p.id}
                              className="hover:bg-emerald-50/30 dark:hover:bg-gray-800/40 transition-colors"
                            >
                              <td className="py-3 px-4 pl-5 font-medium text-gray-600 dark:text-gray-300 whitespace-nowrap">
                                {format(new Date(p.payment_date), 'dd MMM yyyy')}
                              </td>

                              <td className="py-3 px-4 whitespace-nowrap font-mono font-bold text-gray-900 dark:text-white">
                                {p.receipt_no}
                              </td>

                              <td className="py-3 px-4 text-center whitespace-nowrap">
                                <span
                                  className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-black uppercase tracking-wider ${
                                    isCash
                                      ? 'bg-emerald-100 dark:bg-emerald-950/80 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                                      : 'bg-blue-100 dark:bg-blue-950/80 text-blue-800 dark:text-blue-300 border border-blue-200 dark:border-blue-800'
                                  }`}
                                >
                                  {isCash ? 'Cash' : p.payment_mode}
                                </span>
                              </td>

                              <td className="py-3 px-4 font-mono text-gray-600 dark:text-gray-300">
                                {p.reference_no || '—'}
                              </td>

                              <td className="py-3 px-4 font-mono font-medium text-purple-600 dark:text-purple-400">
                                {p.invoice_no || (p.challan_number ? `Challan #${p.challan_number}` : 'Bill Settlement')}
                              </td>

                              <td className="py-3 px-4 text-gray-500 dark:text-gray-400 max-w-xs truncate">
                                {p.notes || '—'}
                              </td>

                              <td className="py-3 px-4 pr-5 text-right whitespace-nowrap font-mono font-black text-sm text-emerald-600 dark:text-emerald-400">
                                + ₹ {p.amount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                              </td>
                            </tr>
                          );
                        })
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

        {/* ── Bill-to-Bill Settlement & Detail Modal ─────────── */}
        <AnimatePresence>
          {selectedInvoice && selectedParty && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
              {/* Backdrop */}
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setSelectedInvoice(null)}
                className="fixed inset-0 bg-black/75 backdrop-blur-md"
              />

              {/* Corporate Modal Card */}
              <motion.div
                initial={{ opacity: 0, scale: 0.95, y: 15 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95, y: 15 }}
                transition={{ type: 'spring', duration: 0.35, bounce: 0 }}
                className="relative w-full max-w-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-3xl shadow-2xl overflow-hidden z-10 my-auto"
              >
                {/* Modal Header */}
                <div className="px-6 py-5 border-b border-gray-100 dark:border-gray-800 bg-gradient-to-r from-blue-50/60 to-indigo-50/60 dark:from-blue-950/30 dark:to-indigo-950/30 flex items-center justify-between">
                  <div className="flex items-center gap-3.5">
                    <div className="w-11 h-11 rounded-2xl bg-blue-600/10 dark:bg-blue-500/20 border border-blue-500/20 text-blue-600 dark:text-blue-400 flex items-center justify-center">
                      <FileText className="w-6 h-6" />
                    </div>
                    <div>
                      <div className="flex items-center gap-3">
                        <h3 className="font-bold text-gray-900 dark:text-white text-lg">
                          {selectedInvoice.invoice_no}
                        </h3>
                        <DocumentDownloadMenu
                          docType="invoice"
                          docId={selectedInvoice.id}
                          pdfUrl={`/api/invoices/${selectedInvoice.id}/pdf`}
                          defaultFileName={`Tax_Invoice_${selectedInvoice.invoice_no}`}
                          title="Download Document"
                          triggerLabel="Download"
                          variant="outline"
                          openDirection="down"
                          align="left"
                        />
                      </div>
                      <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                        Dated: {format(new Date(selectedInvoice.invoice_date || selectedInvoice.date || new Date()), 'dd MMMM yyyy')} • Party: {selectedParty.party_name}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedInvoice(null)}
                    className="p-2 rounded-xl text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {/* Modal Body */}
                <div className="p-6 space-y-6 max-h-[80vh] overflow-y-auto">
                  
                  {/* Financial Overview Tiles */}
                  <div className="grid grid-cols-3 gap-3 p-4 bg-gray-50 dark:bg-gray-800/60 border border-gray-200/80 dark:border-gray-700/60 rounded-2xl">
                    <div>
                      <span className="text-[10px] uppercase font-bold text-gray-400">Total Grand Bill</span>
                      <p className="text-lg sm:text-xl font-black text-gray-900 dark:text-white mt-0.5">
                        ₹ {selectedInvoice.grand_total.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                      </p>
                    </div>

                    <div>
                      <span className="text-[10px] uppercase font-bold text-emerald-600 dark:text-emerald-400">Total Paid</span>
                      <p className="text-lg sm:text-xl font-black text-emerald-600 dark:text-emerald-400 mt-0.5">
                        ₹ {selectedInvoice.paid_amount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                      </p>
                    </div>

                    <div>
                      <span className="text-[10px] uppercase font-bold text-rose-600 dark:text-rose-400">Pending Due</span>
                      <p className="text-lg sm:text-xl font-black text-rose-600 dark:text-rose-400 mt-0.5">
                        ₹ {selectedInvoice.pending_amount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                      </p>
                    </div>
                  </div>

                  {/* Payment History Mini-Feed */}
                  <div>
                    <div className="flex items-center justify-between mb-2.5">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-gray-300 flex items-center gap-1.5">
                        <Clock className="w-4 h-4 text-blue-500" />
                        Payment Receipts for this Bill ({selectedInvoice.payments.length})
                      </h4>
                    </div>

                    {selectedInvoice.payments.length === 0 ? (
                      <div className="p-4 bg-gray-50 dark:bg-gray-800/30 border border-dashed border-gray-200 dark:border-gray-800 rounded-xl text-center text-xs text-gray-400">
                        No payments recorded yet for this invoice.
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {selectedInvoice.payments.map((p) => (
                          <div
                            key={p.id}
                            className="p-3 bg-gray-50 dark:bg-gray-800/40 border border-gray-200 dark:border-gray-700/60 rounded-xl flex items-center justify-between"
                          >
                            <div className="flex items-center gap-2.5">
                              <span className="p-1 rounded-lg bg-emerald-500/10 text-emerald-600 text-xs font-bold">
                                {p.payment_mode}
                              </span>
                              <div>
                                <p className="text-xs font-bold text-gray-900 dark:text-white">
                                  {p.receipt_no} {p.reference_no && <span className="font-normal text-gray-400">({p.reference_no})</span>}
                                </p>
                                <p className="text-[10px] text-gray-400">
                                  {format(new Date(p.payment_date), 'dd MMM yyyy')}
                                  {p.notes && ` • ${p.notes}`}
                                </p>
                              </div>
                            </div>
                            <span className="font-bold text-sm text-emerald-600 dark:text-emerald-400">
                              + ₹ {p.amount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Payment Settlement Form (If Bill has Pending balance) */}
                  {selectedInvoice.pending_amount > 0 ? (
                    <form onSubmit={handleRecordBillPayment} className="pt-4 border-t border-gray-100 dark:border-gray-800 space-y-4">
                      <div className="flex items-center justify-between">
                        <h4 className="text-xs font-bold uppercase tracking-wider text-gray-900 dark:text-white flex items-center gap-1.5">
                          <Receipt className="w-4 h-4 text-emerald-500" />
                          Record Payment Against this Bill
                        </h4>
                        <button
                          type="button"
                          onClick={() => setPaymentAmount(selectedInvoice.pending_amount.toString())}
                          className="text-xs text-blue-600 dark:text-blue-400 hover:underline font-bold"
                        >
                          Settle Full Due (₹{selectedInvoice.pending_amount.toFixed(2)})
                        </button>
                      </div>

                      {/* Amount & Mode */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {/* Amount */}
                        <div>
                          <label className="block text-xs font-bold uppercase text-gray-600 dark:text-gray-400 mb-1">
                            Amount (₹) <span className="text-red-500">*</span>
                          </label>
                          <div className="relative">
                            <span className="absolute left-3.5 top-1/2 -translate-y-1/2 font-bold text-gray-400">₹</span>
                            <input
                              type="number"
                              step="0.01"
                              min="0.01"
                              max={selectedInvoice.pending_amount}
                              required
                              placeholder="0.00"
                              value={paymentAmount}
                              onChange={(e) => setPaymentAmount(e.target.value)}
                              className="w-full pl-8 pr-3 py-2.5 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl text-base font-bold text-emerald-600 dark:text-emerald-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                            />
                          </div>
                        </div>

                        {/* Mode */}
                        <div>
                          <label className="block text-xs font-bold uppercase text-gray-600 dark:text-gray-400 mb-1">
                            Payment Mode <span className="text-red-500">*</span>
                          </label>
                          <div className="grid grid-cols-4 gap-1.5">
                            {(['UPI', 'CASH', 'BANK', 'CHEQUE'] as const).map((mode) => (
                              <button
                                key={mode}
                                type="button"
                                onClick={() => setPaymentMode(mode)}
                                className={`py-2 text-[11px] font-bold rounded-xl border transition-all ${
                                  paymentMode === mode
                                    ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                                    : 'bg-gray-50 dark:bg-gray-800 text-gray-600 dark:text-gray-300 border-gray-200 dark:border-gray-700'
                                }`}
                              >
                                {mode}
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>

                      {/* Date & Ref */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-bold uppercase text-gray-600 dark:text-gray-400 mb-1">
                            Payment Date
                          </label>
                          <input
                            type="date"
                            value={paymentDate}
                            onChange={(e) => setPaymentDate(e.target.value)}
                            className="w-full px-3.5 py-2 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl text-xs text-gray-900 dark:text-white"
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-bold uppercase text-gray-600 dark:text-gray-400 mb-1">
                            Ref / UTR / Cheque No.
                          </label>
                          <input
                            type="text"
                            placeholder="Optional reference..."
                            value={referenceNo}
                            onChange={(e) => setReferenceNo(e.target.value)}
                            className="w-full px-3.5 py-2 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl text-xs text-gray-900 dark:text-white"
                          />
                        </div>
                      </div>

                      {/* Modal Error */}
                      {modalError && (
                        <div className="p-3 rounded-xl bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/20 text-xs text-red-600 dark:text-red-400 flex items-center gap-2">
                          <AlertCircle className="w-4 h-4 shrink-0" />
                          <span>{modalError}</span>
                        </div>
                      )}

                      {/* Submit */}
                      <div className="flex justify-end pt-2">
                        <button
                          type="submit"
                          disabled={isSavingPayment}
                          className="px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold text-sm rounded-xl shadow-lg shadow-emerald-600/20 flex items-center gap-2 transition-all"
                        >
                          {isSavingPayment ? (
                            <>
                              <Loader2 className="w-4 h-4 animate-spin" />
                              <span>Processing Payment...</span>
                            </>
                          ) : (
                            <>
                              <CheckCircle2 className="w-4 h-4" />
                              <span>Record & Settle ₹{Number(paymentAmount || 0).toFixed(2)}</span>
                            </>
                          )}
                        </button>
                      </div>

                    </form>
                  ) : (
                    <div className="p-4 bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 rounded-2xl flex items-center gap-3 text-emerald-800 dark:text-emerald-300">
                      <div className="p-2 rounded-xl bg-emerald-500/20 text-emerald-600 dark:text-emerald-400">
                        <Check className="w-5 h-5" />
                      </div>
                      <div>
                        <p className="font-bold text-sm">This Bill is Fully Paid & Settled</p>
                        <p className="text-xs text-emerald-600 dark:text-emerald-400">
                          All ₹{selectedInvoice.grand_total.toFixed(2)} has been cleared with receipt records.
                        </p>
                      </div>
                    </div>
                  )}

                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>

        {/* ── Party Creator Modal (Integrated) ─────────────── */}
        <PartyCreatorModal
          isOpen={isCreatePartyModalOpen}
          onClose={() => setIsCreatePartyModalOpen(false)}
          onSuccess={(newParty) => {
            loadParties();
            setSelectedPartyId(newParty.id);
          }}
        />

      </div>
    </div>
  );
}

export default function PartyLedgerPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-gray-50 dark:bg-[#06090e] p-8 flex flex-col items-center justify-center text-gray-400">
          <Loader2 className="w-9 h-9 animate-spin text-amber-500 mb-3" />
          <p className="text-sm font-semibold">Loading Bill-to-Bill Ledger...</p>
        </div>
      }
    >
      <PartyLedgerContent />
    </Suspense>
  );
}
