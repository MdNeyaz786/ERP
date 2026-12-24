'use client';

import React, { useState, useEffect, useRef, useTransition, useMemo } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  FileSpreadsheet, Plus, Trash2, CheckCircle2, Loader2,
  Building2, Package, X, AlertCircle, FileText,
  Receipt, ArrowRight, MapPin, ChevronDown, Download,
  Sparkles, RefreshCw, Printer, ArrowLeft, Search, Share2,
  Check, Edit3, Truck
} from 'lucide-react';
import { getDealers, getFullCatalog } from '@/app/actions/outward';
import { getCompanySettings, getActiveCompanies } from '@/app/actions/settings';
import { getUserRole } from '@/app/actions/auth';
import { createEstimate, updateEstimate, getEstimateById, type EstimateItem } from '@/app/actions/estimates';
import type { BusinessParty, CompanySettings } from '@/types/erp';
import { motion, AnimatePresence } from 'framer-motion';
import PartyCreatorModal from '@/components/shared/PartyCreatorModal';
import EstimatePreview from '@/components/templates/EstimatePreview';
import CompanyDisplaySettingsModal, { CompanyVisibilityTrigger } from '@/components/shared/CompanyDisplaySettingsModal';
import CompanyRequiredModal from '@/components/shared/CompanyRequiredModal';
import DocumentDownloadMenu from '@/components/shared/DocumentDownloadMenu';
import DocumentShareMenu from '@/components/shared/DocumentShareMenu';
import ConvertToChallanModal from '@/components/shared/ConvertToChallanModal';
import {
  type CompanyVisibilityConfig,
  loadCompanyVisibility,
  buildVisibilityQueryString,
  DEFAULT_COMPANY_VISIBILITY,
} from '@/types/companyVisibility';
import { formatIndianCurrency } from '@/lib/utils/currency';

const DEFAULT_ESTIMATE_TERMS = `1) 100% Advance On Confirmation of order.
2) Goods Once Sold Will Not Be Taken Back.
3) Quotation valid for 15 days from issue date.
4) Cartage , As Per Actual Bill Charges Extra.`;

function TaxDropdown({ value, onChange }: { value: number; onChange: (val: number) => void }) {
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const options = [0, 5, 12, 18, 28];

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    }
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      return () => document.removeEventListener('mousedown', handleClickOutside);
    }
  }, [isOpen]);

    return (
    <div className="relative" ref={dropdownRef}>
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="w-full bg-gray-50 dark:bg-gray-800/90 hover:bg-white dark:hover:bg-gray-700 border border-gray-200 dark:border-gray-700 hover:border-blue-400 rounded-lg px-2 py-1.5 text-xs font-black text-gray-900 dark:text-white flex items-center justify-between transition-all shadow-xs focus:ring-2 focus:ring-blue-500/20 outline-none"
      >
        <span>{value}%</span>
        <ChevronDown className={`w-3 h-3 text-gray-400 transition-transform duration-200 ${isOpen ? 'rotate-180 text-blue-500' : ''}`} />
      </button>

      {isOpen && (
        <div className="absolute right-0 mt-1 w-24 bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800 rounded-xl shadow-xl py-1.5 z-50 animate-in fade-in zoom-in-95 duration-150">
          {options.map((opt) => (
            <button
              key={opt}
              type="button"
              onClick={() => {
                onChange(opt);
                setIsOpen(false);
              }}
              className={`w-full text-left px-3 py-1.5 text-xs font-bold transition-colors flex items-center justify-between ${
                value === opt
                  ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 font-black'
                  : 'text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800 hover:text-gray-900 dark:hover:text-white'
              }`}
            >
              <span>{opt}%</span>
              {value === opt && <div className="w-1.5 h-1.5 rounded-full bg-blue-500" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function UnitDropdown({ value, onChange }: { value: string; onChange: (val: string) => void }) {
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const options = ['PCS', 'SQFT', 'BOX', 'RFT', 'KG', 'MTR'];

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    }
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      return () => document.removeEventListener('mousedown', handleClickOutside);
    }
  }, [isOpen]);

  const currentUnit = (value || 'PCS').toUpperCase();

  return (
    <div className="relative" ref={dropdownRef}>
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="w-full bg-gray-50 dark:bg-gray-800/90 hover:bg-white dark:hover:bg-gray-700 border border-gray-200 dark:border-gray-700 hover:border-blue-400 rounded-lg px-2 py-1.5 text-xs font-black text-gray-900 dark:text-white flex items-center justify-between transition-all shadow-xs focus:ring-2 focus:ring-blue-500/20 outline-none"
      >
        <span className="uppercase truncate">{currentUnit}</span>
        <ChevronDown className={`w-3 h-3 text-gray-400 transition-transform duration-200 shrink-0 ${isOpen ? 'rotate-180 text-blue-500' : ''}`} />
      </button>

      {isOpen && (
        <div className="absolute left-0 mt-1 w-24 bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800 rounded-xl shadow-xl py-1.5 z-50 animate-in fade-in zoom-in-95 duration-150">
          {options.map((opt) => (
            <button
              key={opt}
              type="button"
              onClick={() => {
                onChange(opt);
                setIsOpen(false);
              }}
              className={`w-full text-left px-3 py-1.5 text-xs font-bold transition-colors flex items-center justify-between ${
                currentUnit === opt
                  ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 font-black'
                  : 'text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800 hover:text-gray-900 dark:hover:text-white'
              }`}
            >
              <span className="uppercase">{opt}</span>
              {currentUnit === opt && <div className="w-1.5 h-1.5 rounded-full bg-blue-500" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function EstimatesPageContent() {
  const searchParams = useSearchParams();
  const urlPartyId = searchParams.get('partyId');
  const editId = searchParams.get('edit');

  // ── Edit Mode State ──────────────────────────────────────────
  const [isEditMode, setIsEditMode] = useState(false);
  const [editingEstimateNo, setEditingEstimateNo] = useState<string | null>(null);
  const [isEstimateLoading, setIsEstimateLoading] = useState(false);

  // ── Party State ──────────────────────────────────────────────
  const [dealers, setDealers] = useState<BusinessParty[]>([]);
  const [dealerSearch, setDealerSearch] = useState('');
  const [selectedDealer, setSelectedDealer] = useState<BusinessParty | null>(null);
  const [showDealerDrop, setShowDealerDrop] = useState(false);
  const [isPartyModalOpen, setIsPartyModalOpen] = useState(false);

  // ── Preloaded Catalog State (Instant 0ms Search) ─────────────
  const [catalog, setCatalog] = useState<any[]>([]);
  const [isCatalogLoading, setIsCatalogLoading] = useState(true);
  const [shadeSearch, setShadeSearch] = useState('');
  const [isBottomSearchOpen, setIsBottomSearchOpen] = useState(false);
  const [bottomShadeSearch, setBottomShadeSearch] = useState('');
  const bottomSearchInputRef = useRef<HTMLInputElement>(null);
  const [isShadeDropOpen, setIsShadeDropOpen] = useState(false);

  // ── Item Cart & Calculation State ────────────────────────────
  const [lineItems, setLineItems] = useState<EstimateItem[]>([]);
  const [isInterState, setIsInterState] = useState(false);
  const [notes, setNotes] = useState(DEFAULT_ESTIMATE_TERMS);
  const [companyVisibility, setCompanyVisibility] = useState<CompanyVisibilityConfig>(DEFAULT_COMPANY_VISIBILITY);
  const [isVisibilityModalOpen, setIsVisibilityModalOpen] = useState(false);
  const [companies, setCompanies] = useState<CompanySettings[]>([]);
  const [selectedCompany, setSelectedCompany] = useState<CompanySettings | null>(null);

  // ── Toast / Validation Alert Popup State ─────────────────────
  const [toast, setToast] = useState<{ message: string; type?: 'error' | 'warning' | 'success' } | null>(null);
  const toastTimerRef = useRef<NodeJS.Timeout | null>(null);

  const showToast = (message: string, type: 'error' | 'warning' | 'success' = 'warning') => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast({ message, type });
    toastTimerRef.current = setTimeout(() => {
      setToast(null);
    }, 4000);
  };

  // ── Submission State ─────────────────────────────────────────
  const [isPending, startTransition] = useTransition();
  const [globalError, setGlobalError] = useState<string | null>(null);
  const [sharingDoc, setSharingDoc] = useState<string | null>(null);
  const [successData, setSuccessData] = useState<{
    estimateId: string;
    estimateNo: string;
    grandTotal: number;
    itemsCount: number;
    partyName: string;
    partyPhone?: string;
    partyAddress?: string;
    partyGstin?: string;
    partyState?: string;
    isInterState: boolean;
    notes?: string;
    items: EstimateItem[];
    totals: {
      total_taxable_value: number;
      total_tax_amount: number;
      grand_total: number;
      round_off: number;
    };
  } | null>(null);

  // ── Convert to Challan Modal State ──────────────────────────
  const [isConvertModalOpen, setIsConvertModalOpen] = useState(false);
  const [convertedChallanInfo, setConvertedChallanInfo] = useState<{ id: string; number: number } | null>(null);
  const [userRole, setUserRole] = useState<string | null>(null);
  const [companiesLoaded, setCompaniesLoaded] = useState(false);
  const [isCompanyMissingModalOpen, setIsCompanyMissingModalOpen] = useState(false);

  const shadeSearchInputRef = useRef<HTMLInputElement>(null);
  const dealerDropRef = useRef<HTMLDivElement>(null);
  const shadeDropRef = useRef<HTMLDivElement>(null);

  // 1. Fetch Company Settings & Default Terms on mount (automatic in background)
  useEffect(() => {
    setCompanyVisibility(loadCompanyVisibility('estimate'));
    getUserRole().then(setUserRole).catch(() => setUserRole(null));
    
    getActiveCompanies().then((comps) => {
      setCompanies(comps);
      setCompaniesLoaded(true);
      const activeComps = comps.filter((c) => c.is_active !== false);
      if (activeComps.length === 0) {
        setIsCompanyMissingModalOpen(true);
      }
      const savedCompId = localStorage.getItem('last_selected_company_id_estimate');
      if (!editId) {
        if (savedCompId) {
          const found = activeComps.find((c) => c.id.toString() === savedCompId);
          if (found) {
            setSelectedCompany(found);
            setNotes(found.terms_conditions?.trim() || DEFAULT_ESTIMATE_TERMS);
            return;
          }
        }
        if (activeComps.length > 0) {
          setSelectedCompany(activeComps[0]);
          setNotes(activeComps[0].terms_conditions?.trim() || DEFAULT_ESTIMATE_TERMS);
        } else {
          setNotes(DEFAULT_ESTIMATE_TERMS);
        }
      } else {
        if (savedCompId) {
          const found = activeComps.find((c) => c.id.toString() === savedCompId);
          if (found) setSelectedCompany(found);
        } else if (activeComps.length > 0) {
          setSelectedCompany(activeComps[0]);
        }
      }
    }).catch(() => {
      setCompaniesLoaded(true);
      if (!editId) {
        const saved = localStorage.getItem('default_estimate_terms');
        setNotes(saved || DEFAULT_ESTIMATE_TERMS);
      }
    });
  }, []);

  // 2. Fetch Dealers and Auto-Select if urlPartyId exists
  useEffect(() => {
    getDealers().then((fetchedDealers) => {
      setDealers(fetchedDealers);
      if (urlPartyId) {
        const match = fetchedDealers.find((d) => d.id === urlPartyId);
        if (match) {
          setSelectedDealer(match);
        }
      }
    }).catch(console.error);
  }, [urlPartyId]);

  // 2b. Fetch Existing Estimate for Edit Mode
  useEffect(() => {
    if (!editId) return;
    setIsEstimateLoading(true);
    getEstimateById(editId)
      .then((est) => {
        if (!est) {
          showToast('⚠️ Estimate not found for editing.', 'error');
          return;
        }
        setIsEditMode(true);
        setEditingEstimateNo(est.estimate_no);
        if (est.business_parties) {
          setSelectedDealer(est.business_parties as any);
        }
        if (Array.isArray(est.items) && est.items.length > 0) {
          setLineItems(est.items);
        }
        if (est.notes) {
          setNotes(est.notes);
        }
      })
      .catch((err) => {
        console.error('Failed to load estimate for edit:', err);
        showToast('⚠️ Failed to load estimate for editing.', 'error');
      })
      .finally(() => {
        setIsEstimateLoading(false);
      });
  }, [editId]);

  // 3. Preload Full Catalog on Mount (0ms Client-Side Instant Search)
  useEffect(() => {
    setIsCatalogLoading(true);
    getFullCatalog()
      .then((cat) => {
        setCatalog(cat);
        setIsCatalogLoading(false);
      })
      .catch((err) => {
        console.error('Failed to preload catalog:', err);
        setIsCatalogLoading(false);
      });
  }, []);

  // Shared Instant Client-side Shade Filter helper
  const filterShadeCatalog = (query: string) => {
    const q = query.trim().toLowerCase();
    if (!q || q.length < 1) return [];
    return catalog.filter((shade) =>
      shade.shade_code.toLowerCase().includes(q) ||
      shade.group_name.toLowerCase().includes(q) ||
      shade.available_types.some((t: any) =>
        t.item_category.toLowerCase().includes(q) ||
        (t.accessory_name && t.accessory_name.toLowerCase().includes(q))
      )
    ).slice(0, 25);
  };

  const filteredCatalog = useMemo(() => filterShadeCatalog(shadeSearch), [catalog, shadeSearch]);
  const bottomFilteredCatalog = useMemo(() => filterShadeCatalog(bottomShadeSearch), [catalog, bottomShadeSearch]);

  // Filter Dealers by input
  const filteredDealers = dealers.filter(d =>
    d.party_name.toLowerCase().includes(dealerSearch.toLowerCase().trim()) ||
    (d.phone && d.phone.includes(dealerSearch.trim())) ||
    (d.gstin && d.gstin.toLowerCase().includes(dealerSearch.toLowerCase().trim()))
  );

  // Cart item management
  const addLineItemFromCatalog = (shade: any, typeObj: any, source: 'top' | 'bottom' = 'top') => {
    const itemName = `${shade.shade_code} - ${typeObj.item_category === 'Accessory' && typeObj.accessory_name ? typeObj.accessory_name : typeObj.item_category}`;
    const rate = typeObj.default_price || 0;
    const taxPct = typeObj.default_gst ?? 18;
    const qty = 1;
    const taxableValue = qty * rate;
    const taxAmt = (taxableValue * taxPct) / 100;
    const total = taxableValue + taxAmt;

    const newItem: EstimateItem = {
      name: itemName,
      shade_code: shade.shade_code,
      group_name: shade.group_name,
      item_category: typeObj.item_category,
      accessory_name: typeObj.accessory_name,
      hsn_sac: typeObj.hsn_code || '',
      unit: typeObj.unit || 'PCS',
      qty,
      rate,
      taxable_value: taxableValue,
      tax_pct: taxPct,
      tax_amt: taxAmt,
      total,
    };

    setLineItems(prev => [...prev, newItem]);
    if (source === 'bottom') {
      setBottomShadeSearch('');
      setIsBottomSearchOpen(false);
    } else {
      setShadeSearch('');
      setIsShadeDropOpen(false);
    }
  };

  const addCustomLineItem = () => {
    const defaultTax = 18;
    const newItem: EstimateItem = {
      name: '',
      hsn_sac: '',
      unit: 'PCS',
      qty: 1,
      rate: 0,
      taxable_value: 0,
      tax_pct: defaultTax,
      tax_amt: 0,
      total: 0,
    };
    setLineItems(prev => [...prev, newItem]);
  };

  const updateItem = (index: number, field: keyof EstimateItem, val: any) => {
    setLineItems(prev => {
      const copy = [...prev];
      const item = { ...copy[index], [field]: val };

      const qty = item.qty || 0;
      const rate = item.rate || 0;
      const taxPct = item.tax_pct ?? 18;

      const taxableValue = qty * rate;
      const taxAmt = (taxableValue * taxPct) / 100;
      const total = taxableValue + taxAmt;

      item.taxable_value = taxableValue;
      item.tax_amt = taxAmt;
      item.total = total;

      copy[index] = item;
      return copy;
    });
  };

  const removeItem = (index: number) => {
    setLineItems(prev => prev.filter((_, i) => i !== index));
  };

  // Calculations
  const totalTaxableValue = lineItems.reduce((acc, i) => acc + (i.taxable_value || 0), 0);
  const totalTaxAmount = lineItems.reduce((acc, i) => acc + (i.tax_amt || 0), 0);
  const rawGrandTotal = totalTaxableValue + totalTaxAmount;
  const grandTotal = Math.round(rawGrandTotal);
  const roundOff = grandTotal - rawGrandTotal;

  // Handle Checkout / Generate Estimate with Popup Validation
  const handleCreateEstimate = () => {
    const activeComps = companies.filter((c) => c.is_active !== false);
    if (companiesLoaded && activeComps.length === 0) {
      setIsCompanyMissingModalOpen(true);
      return;
    }
    if (!selectedDealer) {
      showToast('⚠️ Please select a Party / Customer before generating quotation.');
      dealerDropRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    if (lineItems.length === 0) {
      showToast('⚠️ Quotation cart is empty! Search a shade or click "Custom Item".');
      shadeSearchInputRef.current?.focus();
      return;
    }
    if (lineItems.some(i => !i.name.trim())) {
      showToast('⚠️ Please enter a name or description for all custom items.');
      return;
    }
    if (lineItems.some(i => i.qty <= 0)) {
      showToast('⚠️ Item quantity must be 1 or more.');
      return;
    }
    if (lineItems.some(i => i.rate < 0)) {
      showToast('⚠️ Item rate cannot be negative.');
      return;
    }

    setGlobalError(null);
    startTransition(async () => {
      try {
        let res;
        if (isEditMode && editId) {
          res = await updateEstimate({
            id: editId,
            party_id: selectedDealer.id,
            items: lineItems,
            total_taxable_value: totalTaxableValue,
            total_tax_amount: totalTaxAmount,
            grand_total: grandTotal,
            notes: notes.trim() || undefined,
            company_id: selectedCompany?.id || companies.find(c => c.is_active !== false)?.id,
            company_visibility: companyVisibility,
          });
        } else {
          res = await createEstimate({
            party_id: selectedDealer.id,
            items: lineItems,
            total_taxable_value: totalTaxableValue,
            total_tax_amount: totalTaxAmount,
            grand_total: grandTotal,
            notes: notes.trim() || undefined,
            company_id: selectedCompany?.id || companies.find(c => c.is_active !== false)?.id,
            company_visibility: companyVisibility,
          });
        }

        if (res.success) {
          setSuccessData({
            estimateId: res.estimateId,
            estimateNo: res.estimateNo,
            grandTotal,
            itemsCount: lineItems.length,
            partyName: selectedDealer.party_name,
            partyPhone: selectedDealer.phone || '',
            partyAddress: selectedDealer.address || '',
            partyGstin: selectedDealer.gstin || '',
            partyState: selectedDealer.state || '',
            isInterState,
            notes: notes.trim() || undefined,
            items: [...lineItems],
            totals: {
              total_taxable_value: totalTaxableValue,
              total_tax_amount: totalTaxAmount,
              grand_total: grandTotal,
              round_off: roundOff,
            },
          });
        }
      } catch (err: any) {
        setGlobalError(err.message || 'Failed to generate estimate.');
      }
    });
  };

  const handleShare = async (url: string, filename: string) => {
    try {
      setSharingDoc(filename);
      const res = await fetch(url);
      if (!res.ok) throw new Error('Failed to fetch document for sharing');
      const blob = await res.blob();
      const file = new File([blob], filename, { type: 'application/pdf' });

      if (typeof navigator !== 'undefined' && navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({
          files: [file],
          title: filename,
          text: `Floor Book - ${filename}`,
        });
      } else {
        const blobUrl = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = blobUrl;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        window.URL.revokeObjectURL(blobUrl);
      }
    } catch (err: any) {
      console.error('Share error:', err);
      if (err.name !== 'AbortError') {
        window.open(url, '_blank');
      }
    } finally {
      setSharingDoc(null);
    }
  };

  const handleReset = () => {
    setSuccessData(null);
    setConvertedChallanInfo(null);
    setLineItems([]);
    setSelectedDealer(null);
    setDealerSearch('');
    setGlobalError(null);
  };

  // ── Success State Screen ────────────────────────────────────
  if (successData) {
    const pdfQuery = buildVisibilityQueryString(companyVisibility, selectedCompany?.id);
    const pdfUrl = `/api/estimates/${successData.estimateId}/pdf${pdfQuery}`;
    const pdfFileName = `FloorBook-EST-${successData.estimateNo}.pdf`;

    const previewData = {
      estimate_no: successData.estimateNo,
      estimate_date: new Date().toISOString(),
      party_name: successData.partyName,
      party_phone: successData.partyPhone,
      party_address: successData.partyAddress,
      party_gstin: successData.partyGstin,
      party_state: successData.partyState,
      is_inter_state: successData.isInterState,
      notes: successData.notes,
      items: successData.items,
      totals: successData.totals,
      visibility: companyVisibility,
      company: selectedCompany || undefined,
    };

    return (
      <div className="w-full max-w-[1720px] mx-auto px-4 sm:px-8 py-6 sm:py-8 animate-in fade-in zoom-in-95 duration-500 font-sans">
        {/* Top Success Banner */}
        <div className="text-center mb-6 sm:mb-8">
          <h1 className="text-2xl sm:text-4xl font-black text-gray-900 dark:text-white tracking-tight mb-1">
            {isEditMode ? 'Quotation Updated Successfully!' : 'Quotation Generated Successfully!'}
          </h1>
          <p className="text-gray-500 dark:text-gray-400 text-xs sm:text-sm max-w-md mx-auto">
            Estimate <b>#{successData.estimateNo}</b> has been {isEditMode ? 'updated' : 'recorded'} for <b>{successData.partyName}</b>.
          </p>
          <div className="mt-2.5">
            <span className="text-xs font-black text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800/60 px-3.5 py-1 rounded-full inline-flex items-center shadow-xs">
              <FileSpreadsheet className="w-3.5 h-3.5 mr-1.5 text-blue-600 dark:text-blue-400" />
              Estimate No: {successData.estimateNo} • {formatIndianCurrency(successData.grandTotal)}
            </span>
          </div>
        </div>

        {/* Document Preview Card */}
        <div className="bg-white dark:bg-gray-900 rounded-3xl shadow-xl border border-gray-200 dark:border-gray-800 overflow-hidden mb-6 sm:mb-8">
          <div className="p-4 bg-gray-50/80 dark:bg-gray-800/80 border-b border-gray-200 dark:border-gray-700 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center space-x-2">
              <FileText className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <span className="text-xs sm:text-sm font-black text-gray-800 dark:text-gray-200">
                Quotation Preview (#{successData.estimateNo})
              </span>
            </div>

            <div className="flex items-center gap-2">
              <DocumentDownloadMenu
                docType="estimate"
                docId={successData.estimateId}
                pdfUrl={pdfUrl}
                defaultFileName={pdfFileName}
                title="Download / Print Document"
                variant="outline"
                openDirection="down"
                align="right"
              />
              <DocumentShareMenu
                docType="estimate"
                docId={successData.estimateId}
                pdfUrl={pdfUrl}
                defaultFileName={pdfFileName}
                openDirection="down"
                align="right"
                customPreviewData={previewData}
                totalAmount={successData.grandTotal}
              />
            </div>
          </div>

          <div className="p-3 sm:p-6 overflow-x-auto bg-gray-100/50 dark:bg-gray-950/50 flex justify-center">
            <div className="w-full max-w-4xl bg-white dark:bg-gray-900 shadow-xl rounded-2xl overflow-hidden border border-gray-200 dark:border-gray-800">
              <EstimatePreview data={previewData} />
            </div>
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
          {convertedChallanInfo ? (
            <div className="flex flex-wrap items-center justify-center gap-3 w-full sm:w-auto">
              <span className="px-4 py-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-xs font-bold inline-flex items-center gap-1.5 shadow-xs">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                Converted to Challan #{convertedChallanInfo.number}
              </span>
              <a
                href={`/api/challans/${convertedChallanInfo.id}/pdf`}
                target="_blank"
                rel="noopener noreferrer"
                className="px-5 py-3 bg-gray-900 hover:bg-black dark:bg-blue-600 text-white text-xs font-bold rounded-xl shadow-md flex items-center gap-2 transition-all cursor-pointer"
              >
                <FileText className="w-4 h-4" /> Open Challan PDF
              </a>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setIsConvertModalOpen(true)}
              className="w-full sm:w-auto px-6 py-3 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 active:scale-95 text-white text-sm font-bold rounded-xl shadow-lg shadow-emerald-500/25 flex items-center justify-center gap-2 transition-all cursor-pointer"
            >
              <Truck className="w-4.5 h-4.5" />
              <span>Convert to Delivery Challan</span>
            </button>
          )}

          {isEditMode ? (
            <Link
              href="/sales/estimates/ledger"
              className="w-full sm:w-auto px-6 py-3 bg-blue-600 hover:bg-blue-700 active:scale-95 text-white text-sm font-bold rounded-xl shadow-lg shadow-blue-500/20 flex items-center justify-center gap-2 transition-all cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" /> Return to Estimate Ledger
            </Link>
          ) : (
            <button
              onClick={handleReset}
              className="w-full sm:w-auto px-6 py-3 bg-blue-600 hover:bg-blue-700 active:scale-95 text-white text-sm font-bold rounded-xl shadow-lg shadow-blue-500/20 flex items-center justify-center gap-2 transition-all cursor-pointer"
            >
              <Plus className="w-4 h-4" /> Create Another Quotation
            </button>
          )}
        </div>

        {/* Convert to Challan Modal */}
        {isConvertModalOpen && (
          <ConvertToChallanModal
            isOpen={isConvertModalOpen}
            onClose={() => setIsConvertModalOpen(false)}
            estimate={{
              id: successData.estimateId,
              estimate_no: successData.estimateNo,
              party_id: selectedDealer?.id || '',
              items: successData.items,
              notes: successData.notes,
              party_name: successData.partyName,
              party_phone: successData.partyPhone,
              party_address: successData.partyAddress,
              party_gstin: successData.partyGstin,
              party_state: successData.partyState,
            }}
            onSuccess={(challanId, challanNumber) => {
              setConvertedChallanInfo({ id: challanId, number: challanNumber });
            }}
          />
        )}
      </div>
    );
  }

  // ── Main Full-Width Streamlined Quotation Page ────────────────
  return (
    <div className="w-full px-3 sm:px-6 lg:px-8 pb-3 pt-1.5 font-sans space-y-2.5 relative">
      
      {/* ── Top Header ─────────────────────────────────────────── */}
      <div className="flex items-center justify-between gap-2 pb-2 border-b border-gray-200 dark:border-gray-800">
        <div className="flex items-center space-x-2.5 sm:space-x-3 min-w-0">
          <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-700 flex items-center justify-center shadow-md shadow-blue-500/20 shrink-0">
            <FileSpreadsheet className="w-4 h-4 sm:w-4.5 sm:h-4.5 text-white" />
          </div>
          <div className="min-w-0">
            <h1 className="text-base sm:text-xl font-black text-gray-900 dark:text-white tracking-tight truncate">
              {isEditMode ? 'Edit Estimate / Quotation' : 'Estimate / Quotation'}
            </h1>
            {isEditMode && (
              <p className="text-[10px] sm:text-[11px] text-blue-600 dark:text-blue-400 font-semibold truncate">
                Editing #{editingEstimateNo}
              </p>
            )}
          </div>
        </div>

        <div className="shrink-0">
          <CompanyVisibilityTrigger
            config={companyVisibility}
            company={selectedCompany}
            onClick={() => setIsVisibilityModalOpen(true)}
          />
        </div>
      </div>

      {/* Global Error Banner */}
      <AnimatePresence>
        {globalError && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="p-3.5 rounded-2xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/50 flex items-start text-red-800 dark:text-red-300 shadow-sm"
          >
            <AlertCircle className="w-5 h-5 mr-3 mt-0.5 shrink-0" />
            <p className="text-sm font-bold">{globalError}</p>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── 2-Column Responsive Workstation Layout ───────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-5 items-stretch lg:h-[calc(100vh-135px)] lg:min-h-[530px]">
        
        {/* ── Left Column: Party & Checkout Summary (Contents on mobile for custom order, flex on desktop) ── */}
        <div className="contents lg:flex lg:flex-col lg:col-span-5 xl:col-span-4 gap-3 z-20 h-full">
          
          {/* Party Selection Card (Order 1 on mobile) */}
          <div className="order-1 lg:order-none bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 shadow-sm overflow-visible shrink-0">
            <div className="px-4 py-2.5 border-b border-gray-100 dark:border-gray-800 bg-gray-50/60 dark:bg-gray-800/40 rounded-t-2xl flex items-center justify-between">
              <span className="text-xs font-black text-gray-800 dark:text-gray-200 flex items-center uppercase tracking-wider">
                <Building2 className="w-4 h-4 mr-1.5 text-blue-600 dark:text-blue-400" />
                Party / Client <span className="text-red-500 ml-0.5">*</span>
              </span>
              {!selectedDealer && (
                <button
                  type="button"
                  onClick={() => setIsPartyModalOpen(true)}
                  className="text-xs font-bold text-blue-600 dark:text-blue-400 hover:text-blue-800 flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> New Party
                </button>
              )}
            </div>

            <div className="p-3">
              {!selectedDealer ? (
                <div className="relative" ref={dealerDropRef}>
                  <div className="relative flex items-center">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
                    <input
                      type="text"
                      placeholder="Search party by name, phone or GSTIN..."
                      value={dealerSearch}
                      onChange={(e) => {
                        setDealerSearch(e.target.value);
                        setShowDealerDrop(true);
                      }}
                      onFocus={() => setShowDealerDrop(true)}
                      className="w-full pl-9 pr-3 py-2 bg-gray-50 dark:bg-gray-800/80 border border-gray-200 dark:border-gray-700 rounded-xl text-xs sm:text-sm font-bold text-gray-900 dark:text-white focus:bg-white dark:focus:bg-gray-800 focus:ring-2 focus:ring-blue-500 outline-none transition-all placeholder:text-gray-400"
                    />
                  </div>

                  {showDealerDrop && (
                    <>
                      <div
                        className="fixed inset-0 z-40"
                        onClick={() => setShowDealerDrop(false)}
                      />
                      <div className="absolute z-50 left-0 right-0 top-full mt-2 bg-white dark:bg-gray-900 rounded-2xl shadow-2xl border border-gray-200 dark:border-gray-700 max-h-64 overflow-y-auto divide-y divide-gray-100 dark:divide-gray-800">
                        {filteredDealers.length === 0 ? (
                          <div className="p-4 text-center text-xs text-gray-400">
                            No party found matching &quot;{dealerSearch}&quot;
                          </div>
                        ) : (
                          filteredDealers.map((d) => (
                            <div
                              key={d.id}
                              onMouseDown={(e) => {
                                e.preventDefault();
                                setSelectedDealer(d);
                                setShowDealerDrop(false);
                              }}
                              className="px-4 py-2.5 hover:bg-blue-50 dark:hover:bg-gray-800 cursor-pointer transition-colors flex items-center justify-between"
                            >
                              <div className="min-w-0 pr-2">
                                <p className="text-sm font-bold text-gray-900 dark:text-white truncate">{d.party_name}</p>
                                {(d.phone || d.gstin) && (
                                  <p className="text-xs text-gray-500 dark:text-gray-400 truncate">
                                    {d.phone} {d.gstin ? `• ${d.gstin}` : ''}
                                  </p>
                                )}
                              </div>
                              <span className="text-[10px] font-bold text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/60 px-2 py-0.5 rounded-md shrink-0">
                                Select
                              </span>
                            </div>
                          ))
                        )}

                        <div
                          onMouseDown={(e) => {
                            e.preventDefault();
                            setIsPartyModalOpen(true);
                            setShowDealerDrop(false);
                          }}
                          className="px-4 py-2.5 hover:bg-blue-50 dark:hover:bg-gray-800 cursor-pointer flex items-center text-blue-600 dark:text-blue-400 font-bold text-xs bg-blue-50/40 dark:bg-blue-950/20"
                        >
                          <Plus className="w-3.5 h-3.5 mr-1.5" />
                          <span>Add New Party via GST...</span>
                        </div>
                      </div>
                    </>
                  )}
                </div>
              ) : (
                <div className="p-2.5 bg-blue-50/60 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800/60 rounded-xl flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-black text-blue-950 dark:text-blue-200 truncate">{selectedDealer.party_name}</p>
                    <div className="flex flex-col gap-0.5 text-[11px] text-blue-700/80 dark:text-blue-400 mt-0.5">
                      {selectedDealer.phone && <span>📞 {selectedDealer.phone}</span>}
                      {selectedDealer.gstin && <span className="font-mono">GST: {selectedDealer.gstin}</span>}
                      {selectedDealer.address && <span className="line-clamp-1">📍 {selectedDealer.address}</span>}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedDealer(null)}
                    className="p-1.5 bg-blue-100 dark:bg-blue-900/50 hover:bg-blue-200 text-blue-800 dark:text-blue-300 text-xs font-bold rounded-lg transition-colors shrink-0 cursor-pointer"
                    title="Change Party"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Tax Mode & Summary Checkout Card (Order 3 on mobile, bottom of left column on desktop) */}
          <div className="order-3 lg:order-none bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 shadow-sm p-4 flex flex-col justify-between flex-1 min-h-0 space-y-3">
            
            {/* Tax Mode Inline Header (Label on Left, Compact Toggle on Right) */}
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-gray-100 dark:border-gray-800">
              <label className="text-[11px] font-black uppercase text-gray-500 dark:text-gray-400 tracking-wider shrink-0">
                Tax Type
              </label>
              <div className="flex items-center bg-gray-100 dark:bg-gray-800 p-0.5 rounded-lg text-[10px] font-bold">
                <button
                  type="button"
                  onClick={() => setIsInterState(false)}
                  className={`py-1 px-2.5 rounded-md transition-all ${
                    !isInterState
                      ? 'bg-white dark:bg-gray-900 text-blue-600 dark:text-blue-400 shadow-xs font-black'
                      : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white'
                  }`}
                >
                  Intra-State
                </button>
                <button
                  type="button"
                  onClick={() => setIsInterState(true)}
                  className={`py-1 px-2.5 rounded-md transition-all ${
                    isInterState
                      ? 'bg-blue-600 text-white shadow-xs font-black'
                      : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white'
                  }`}
                >
                  Inter-State (IGST)
                </button>
              </div>
            </div>

            {/* Calculations Breakdown */}
            <div className="space-y-1.5 text-xs">
              <div className="flex justify-between text-gray-600 dark:text-gray-400 font-medium">
                <span>Items in Quote</span>
                <span className="font-bold text-gray-900 dark:text-white">{lineItems.length} items</span>
              </div>
              <div className="flex justify-between text-gray-600 dark:text-gray-400 font-medium">
                <span>Sub Total (Taxable)</span>
                <span className="font-bold text-gray-900 dark:text-white">₹{totalTaxableValue.toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-gray-600 dark:text-gray-400 font-medium">
                <span>Tax Amount ({isInterState ? 'IGST' : 'CGST+SGST'})</span>
                <span className="font-bold text-gray-900 dark:text-white">₹{totalTaxAmount.toFixed(2)}</span>
              </div>
            </div>

            {/* Compact Grand Total Box */}
            <div className="px-3.5 py-2.5 bg-blue-50/70 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900/60 rounded-xl flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-black uppercase tracking-wider text-blue-950 dark:text-blue-200">
                  Grand Total
                </span>
                <span className="text-[10px] text-blue-600/80 dark:text-blue-400 font-medium">
                  (Tax Incl.)
                </span>
              </div>
              <span className="text-lg font-black text-blue-600 dark:text-blue-400 tracking-tight">
                {formatIndianCurrency(grandTotal)}
              </span>
            </div>

            {/* Terms / Remarks (Expanded window height from bottom) */}
            <div className="flex-1 flex flex-col min-h-0">
              <label className="text-[11px] font-bold text-gray-500 dark:text-gray-400 block mb-1">
                Terms / Remarks (Optional)
              </label>
              <textarea
                rows={5}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Custom terms or remarks to appear on quotation..."
                className="w-full flex-1 px-3 py-2 bg-gray-50 dark:bg-gray-800/80 border border-gray-200 dark:border-gray-700 rounded-xl text-xs text-gray-900 dark:text-white outline-none focus:ring-2 focus:ring-blue-500/20 resize-none min-h-[110px] placeholder:text-gray-400 font-medium leading-relaxed"
              />
            </div>

            {/* Submit Action Button (Disabled until items are added) */}
            <button
              type="button"
              onClick={handleCreateEstimate}
              disabled={isPending || lineItems.length === 0}
              className={`w-full py-3 px-4 text-sm font-black rounded-xl shadow-md flex items-center justify-center gap-2 transition-all active:scale-[0.98] ${
                lineItems.length === 0
                  ? 'bg-gray-200 dark:bg-gray-800 text-gray-400 dark:text-gray-500 cursor-not-allowed shadow-none'
                  : 'bg-blue-600 hover:bg-blue-700 text-white shadow-blue-500/25 cursor-pointer'
              }`}
            >
              {isPending ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin text-white" />
                  <span>Processing...</span>
                </>
              ) : (
                <span>{isEditMode ? 'Update Quotation' : 'Generate Quotation'}</span>
              )}
            </button>

          </div>

        </div>

        {/* ── Items Workspace (Order 2 on mobile, Right Column on desktop) ── */}
        <div className="order-2 lg:order-none lg:col-span-7 xl:col-span-8 flex flex-col h-full relative z-30">
          
          <div className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 shadow-sm flex flex-col h-full overflow-visible">
            
            {/* Top Bar: Search Shade Catalog + Custom Item */}
            <div
              ref={shadeDropRef}
              className="p-3.5 border-b border-gray-100 dark:border-gray-800 bg-gray-50/60 dark:bg-gray-800/40 rounded-t-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0 relative"
            >
              <span className="text-xs font-black text-gray-800 dark:text-gray-200 uppercase tracking-wider flex items-center shrink-0">
                <Package className="w-4 h-4 mr-1.5 text-blue-600 dark:text-blue-400" />
                Items to Quote ({lineItems.length})
              </span>

              <div className="flex items-center gap-2 flex-1 sm:max-w-md">
                <div className="relative flex-1">
                  <div className="relative flex items-center">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-400 pointer-events-none" />
                    <input
                      ref={shadeSearchInputRef}
                      type="text"
                      placeholder="Search shade catalog (e.g. PP201)..."
                      value={shadeSearch}
                      onChange={(e) => {
                        setShadeSearch(e.target.value);
                        setIsShadeDropOpen(true);
                      }}
                      onFocus={() => setIsShadeDropOpen(true)}
                      className="w-full pl-8 pr-7 py-2 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl text-xs sm:text-sm font-bold text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 outline-none placeholder:text-gray-400 transition-all shadow-xs"
                    />
                    {shadeSearch && (
                      <button
                        type="button"
                        onClick={() => {
                          setShadeSearch('');
                          setIsShadeDropOpen(false);
                        }}
                        className="absolute right-2 text-gray-400 hover:text-gray-600 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={addCustomLineItem}
                  className="px-3.5 py-2 bg-blue-600 hover:bg-blue-700 active:scale-95 text-white text-xs font-bold rounded-xl shadow-sm shadow-blue-500/20 flex items-center gap-1.5 shrink-0 transition-all cursor-pointer"
                  title="Add Custom Item"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Custom Item</span>
                </button>
              </div>

              {/* Preloaded Autocomplete Dropdown - FLOATING OVERLAY OUTSIDE COMPONENT */}
              {isShadeDropOpen && shadeSearch.trim().length > 0 && (
                <>
                  <div
                    className="fixed inset-0 z-40 bg-black/15 backdrop-blur-[0.5px]"
                    onClick={() => setIsShadeDropOpen(false)}
                  />
                  <div className="absolute left-2.5 right-2.5 sm:left-auto sm:right-3.5 top-full mt-2 sm:w-[460px] bg-white dark:bg-gray-900 rounded-2xl shadow-2xl border border-gray-200 dark:border-gray-700 max-h-[65vh] sm:max-h-[420px] overflow-y-auto overscroll-contain z-50 divide-y divide-gray-100 dark:divide-gray-800 ring-1 ring-black/5">
                    {filteredCatalog.length === 0 ? (
                      <div className="p-4 text-center text-xs text-gray-400">
                        No shade found matching &quot;{shadeSearch}&quot;. Click <b>&quot;Custom Item&quot;</b> for manual row.
                      </div>
                    ) : (
                      filteredCatalog.map((shade, idx) => (
                        <div key={idx} className="p-2.5 sm:p-3 hover:bg-blue-50/60 dark:hover:bg-gray-800/80 transition-colors">
                          <div className="flex justify-between items-center mb-1.5">
                            <p className="text-xs sm:text-sm font-black text-gray-900 dark:text-white">
                              {shade.shade_code}
                            </p>
                            <span className="text-[10px] font-bold px-2 py-0.5 bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 rounded-full">
                              {shade.group_name}
                            </span>
                          </div>
                          <div className="space-y-1.5">
                            {shade.available_types.map((typeObj: any, tidx: number) => (
                              <button
                                key={tidx}
                                type="button"
                                onClick={() => addLineItemFromCatalog(shade, typeObj)}
                                className="w-full flex items-center justify-between px-3 py-2 bg-gray-50 dark:bg-gray-800/60 border border-gray-200/80 dark:border-gray-700/60 rounded-xl hover:border-blue-400 hover:bg-blue-50/50 dark:hover:bg-blue-950/20 transition-all text-left group cursor-pointer"
                              >
                                <div className="min-w-0 pr-2">
                                  <span className="text-xs sm:text-sm font-bold text-gray-800 dark:text-gray-200 group-hover:text-blue-600 dark:group-hover:text-blue-400 block truncate">
                                    + {typeObj.item_category === 'Accessory' && typeObj.accessory_name ? typeObj.accessory_name : typeObj.item_category}
                                  </span>
                                  <span className="text-[11px] text-gray-500 dark:text-gray-400 block mt-0.5">
                                    Rate: ₹{typeObj.default_price || 0} • {typeObj.default_gst ?? 18}% GST
                                  </span>
                                </div>
                                <div className="flex flex-col items-end gap-1 shrink-0">
                                  <span className="text-[10px] font-black text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60 px-2 py-1 rounded-md">
                                    {typeObj.total_pcs ?? 0} PCS IN STOCK
                                  </span>
                                  <span className="text-[11px] font-bold text-blue-600 dark:text-blue-400 bg-blue-100 dark:bg-blue-900/40 px-2.5 py-1 rounded-lg group-hover:bg-blue-600 group-hover:text-white transition-colors">
                                    + Add
                                  </span>
                                </div>
                              </button>
                            ))}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </>
              )}
            </div>

            {/* Cart Items Area with Internal Scroll */}
            <div className="p-4 bg-gray-50/30 dark:bg-gray-900/30 flex-1 flex flex-col min-h-0 overflow-hidden rounded-b-2xl">
              <AnimatePresence>
                {lineItems.length === 0 ? (
                  <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    className="flex-1 flex flex-col items-center justify-center text-gray-400 dark:text-gray-500 py-16"
                  >
                    <Package className="w-12 h-12 mb-2 text-blue-500/20" />
                    <p className="text-sm font-bold text-gray-700 dark:text-gray-300">Quotation cart is empty</p>
                    <p className="text-xs text-gray-400 mt-0.5 max-w-xs text-center">
                      Search shade catalog above or click <b>&quot;Custom Item&quot;</b> to add items.
                    </p>
                  </motion.div>
                ) : (
                  <div className="flex-1 flex flex-col min-h-0">
                    {/* Desktop Table Column Labels - Exactly aligned with row widths */}
                    <div className="hidden lg:flex items-center gap-2 px-3 py-2 bg-gray-100/80 dark:bg-gray-800/70 rounded-xl text-[11px] font-black uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-2 border border-gray-200/60 dark:border-gray-700/60 shrink-0">
                      <span className="w-6 shrink-0 text-center">#</span>
                      <span className="flex-1 min-w-[140px] pl-1">Item Description</span>
                      <span className="w-20 shrink-0 text-center">HSN</span>
                      <span className="w-14 shrink-0 text-center">Qty</span>
                      <span className="w-[76px] shrink-0 text-center">Unit</span>
                      <span className="w-24 shrink-0 text-center">Rate (₹)</span>
                      <span className="w-[74px] shrink-0 text-center">GST %</span>
                      <span className="w-24 shrink-0 text-right pr-1">Amount (₹)</span>
                      <span className="w-8 shrink-0 text-center"></span>
                    </div>

                    {/* Scrollable Items Container (Internal scroll so card doesn't stretch forever) */}
                    <div className="flex-1 overflow-y-auto max-h-[460px] lg:max-h-[500px] pr-1 space-y-2">
                      {lineItems.map((item, idx) => (
                        <motion.div
                          key={idx}
                          initial={{ opacity: 0, y: 6 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, scale: 0.96 }}
                          className="bg-white dark:bg-gray-800/80 border border-gray-200 dark:border-gray-700/80 p-3 rounded-xl shadow-xs"
                        >
                          {/* Desktop Continuous Row */}
                          <div className="hidden lg:flex items-center gap-2">
                            <span className="w-6 h-6 rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400 font-mono text-xs font-bold flex items-center justify-center shrink-0">
                              {idx + 1}
                            </span>
                            <div className="flex-1 min-w-[140px]">
                              <input
                                type="text"
                                placeholder="Item Description (e.g. PP216 - U-Profile)..."
                                value={item.name}
                                onChange={(e) => updateItem(idx, 'name', e.target.value)}
                                className="w-full px-2.5 py-1.5 bg-gray-50 dark:bg-gray-900/90 border border-gray-200 dark:border-gray-700 rounded-lg text-xs font-bold text-gray-900 dark:text-white outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                              />
                            </div>
                            <div className="w-20 shrink-0">
                              <input
                                type="text"
                                value={item.hsn_sac || ''}
                                onChange={(e) => updateItem(idx, 'hsn_sac', e.target.value)}
                                placeholder="HSN"
                                className="w-full px-2 py-1.5 bg-gray-50 dark:bg-gray-900/90 border border-gray-200 dark:border-gray-700 rounded-lg text-xs font-mono font-bold text-gray-900 dark:text-white outline-none focus:ring-2 focus:ring-blue-500/20 text-center"
                              />
                            </div>
                            <div className="w-14 shrink-0">
                              <input
                                type="number"
                                min={1}
                                value={item.qty === 0 ? '' : item.qty}
                                onChange={(e) => {
                                  const val = parseInt(e.target.value, 10);
                                  updateItem(idx, 'qty', isNaN(val) ? 0 : Math.max(0, val));
                                }}
                                placeholder="1"
                                className="w-full px-1.5 py-1.5 bg-gray-50 dark:bg-gray-900/90 border border-gray-200 dark:border-gray-700 rounded-lg text-xs font-black text-gray-900 dark:text-white text-center outline-none focus:ring-2 focus:ring-blue-500/20"
                              />
                            </div>
                            <div className="w-[76px] shrink-0">
                              <UnitDropdown
                                value={item.unit || 'PCS'}
                                onChange={(val) => updateItem(idx, 'unit', val)}
                              />
                            </div>
                            <div className="w-24 shrink-0">
                              <input
                                type="number"
                                min={0}
                                step="any"
                                value={item.rate === 0 ? '' : item.rate}
                                onChange={(e) => {
                                  const val = parseFloat(e.target.value);
                                  updateItem(idx, 'rate', isNaN(val) ? 0 : Math.max(0, val));
                                }}
                                placeholder="0.00"
                                className="w-full px-2 py-1.5 bg-gray-50 dark:bg-gray-900/90 border border-gray-200 dark:border-gray-700 rounded-lg text-xs font-bold text-gray-900 dark:text-white text-center outline-none focus:ring-2 focus:ring-blue-500/20"
                              />
                            </div>
                            <div className="w-[74px] shrink-0">
                              <TaxDropdown
                                value={item.tax_pct ?? 18}
                                onChange={(val) => updateItem(idx, 'tax_pct', val)}
                              />
                            </div>
                            <div className="w-24 shrink-0 text-right pr-1">
                              <p className="text-xs sm:text-sm font-black text-blue-600 dark:text-blue-400 truncate">
                                ₹{(item.total || 0).toFixed(2)}
                              </p>
                            </div>
                            <div className="w-8 shrink-0 flex justify-center">
                              <button
                                type="button"
                                onClick={() => removeItem(idx)}
                                className="p-1.5 text-gray-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-lg transition-colors cursor-pointer"
                                title="Delete Item"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </div>

                          {/* Mobile Structured Card */}
                          <div className="block lg:hidden space-y-2">
                            <div className="flex items-center gap-2">
                              <span className="w-6 h-6 rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400 font-mono text-xs font-bold flex items-center justify-center shrink-0">
                                {idx + 1}
                              </span>
                              <input
                                type="text"
                                placeholder="Item Description..."
                                value={item.name}
                                onChange={(e) => updateItem(idx, 'name', e.target.value)}
                                className="flex-1 px-2.5 py-1.5 bg-gray-50 dark:bg-gray-900/90 border border-gray-200 dark:border-gray-700 rounded-lg text-xs font-bold text-gray-900 dark:text-white outline-none focus:ring-2 focus:ring-blue-500/20"
                              />
                              <button
                                type="button"
                                onClick={() => removeItem(idx)}
                                className="p-1.5 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-lg transition-colors shrink-0 cursor-pointer"
                                title="Delete Item"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                            <div className="grid grid-cols-3 gap-2">
                              <div>
                                <label className="block text-[9px] font-bold text-gray-400 uppercase mb-0.5">HSN</label>
                                <input
                                  type="text"
                                  value={item.hsn_sac || ''}
                                  onChange={(e) => updateItem(idx, 'hsn_sac', e.target.value)}
                                  placeholder="HSN"
                                  className="w-full px-2 py-1 bg-gray-50 dark:bg-gray-900/90 border border-gray-200 dark:border-gray-700 rounded-lg text-xs font-mono font-bold text-gray-900 dark:text-white text-center outline-none"
                                />
                              </div>
                              <div>
                                <label className="block text-[9px] font-bold text-gray-400 uppercase mb-0.5">Unit</label>
                                <UnitDropdown
                                  value={item.unit || 'PCS'}
                                  onChange={(val) => updateItem(idx, 'unit', val)}
                                />
                              </div>
                              <div>
                                <label className="block text-[9px] font-bold text-gray-400 uppercase mb-0.5">GST %</label>
                                <TaxDropdown
                                  value={item.tax_pct ?? 18}
                                  onChange={(val) => updateItem(idx, 'tax_pct', val)}
                                />
                              </div>
                            </div>
                            <div className="grid grid-cols-3 gap-2 pt-1 border-t border-gray-100 dark:border-gray-700/60 items-center">
                              <div>
                                <label className="block text-[9px] font-bold text-gray-400 uppercase mb-0.5">Qty</label>
                                <input
                                  type="number"
                                  min={1}
                                  value={item.qty === 0 ? '' : item.qty}
                                  onChange={(e) => {
                                    const val = parseInt(e.target.value, 10);
                                    updateItem(idx, 'qty', isNaN(val) ? 0 : Math.max(0, val));
                                  }}
                                  placeholder="Qty"
                                  className="w-full px-2 py-1 bg-gray-50 dark:bg-gray-900/90 border border-gray-200 dark:border-gray-700 rounded-lg text-xs font-black text-gray-900 dark:text-white text-center outline-none"
                                />
                              </div>
                              <div>
                                <label className="block text-[9px] font-bold text-gray-400 uppercase mb-0.5">Rate (₹)</label>
                                <input
                                  type="number"
                                  min={0}
                                  step="any"
                                  value={item.rate === 0 ? '' : item.rate}
                                  onChange={(e) => {
                                    const val = parseFloat(e.target.value);
                                    updateItem(idx, 'rate', isNaN(val) ? 0 : Math.max(0, val));
                                  }}
                                  placeholder="0.00"
                                  className="w-full px-2 py-1 bg-gray-50 dark:bg-gray-900/90 border border-gray-200 dark:border-gray-700 rounded-lg text-xs font-bold text-gray-900 dark:text-white text-center outline-none"
                                />
                              </div>
                              <div className="text-right">
                                <span className="block text-[9px] font-bold text-gray-400 uppercase mb-0.5">Total</span>
                                <p className="text-sm font-black text-blue-600 dark:text-blue-400 truncate">
                                  ₹{(item.total || 0).toFixed(2)}
                                </p>
                              </div>
                            </div>
                          </div>

                        </motion.div>
                      ))}

                      {/* Mobile Bottom Add Item Card (avoids scrolling back up when list grows) */}
                      <div className="block lg:hidden pt-1">
                        {!isBottomSearchOpen ? (
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setIsBottomSearchOpen(true);
                                setTimeout(() => bottomSearchInputRef.current?.focus(), 60);
                              }}
                              className="flex-1 flex items-center justify-center gap-2 py-3 px-4 rounded-xl border-2 border-dashed border-blue-300 dark:border-blue-700/70 bg-blue-50/50 dark:bg-blue-950/20 text-blue-600 dark:text-blue-400 text-xs font-bold hover:bg-blue-50 dark:hover:bg-blue-950/40 active:scale-[0.99] transition-all cursor-pointer"
                            >
                              <Plus className="w-4 h-4" />
                              <span>Add Item</span>
                            </button>
                            <button
                              type="button"
                              onClick={addCustomLineItem}
                              className="py-3 px-3.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800/80 text-gray-700 dark:text-gray-200 text-xs font-bold flex items-center gap-1.5 shrink-0 active:scale-[0.99] transition-all cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                              <span>Custom</span>
                            </button>
                          </div>
                        ) : (
                          <div className="bg-white dark:bg-gray-800/90 border-2 border-blue-500/60 dark:border-blue-500/50 rounded-xl p-3 shadow-md space-y-2.5">
                            <div className="flex items-center gap-2">
                              <div className="relative flex-1">
                                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-400 pointer-events-none" />
                                <input
                                  ref={bottomSearchInputRef}
                                  type="text"
                                  placeholder="Search shade (e.g. PP201)..."
                                  value={bottomShadeSearch}
                                  onChange={(e) => setBottomShadeSearch(e.target.value)}
                                  className="w-full pl-8 pr-7 py-2 bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-lg text-xs font-bold text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 outline-none placeholder:text-gray-400"
                                />
                                {bottomShadeSearch && (
                                  <button
                                    type="button"
                                    onClick={() => setBottomShadeSearch('')}
                                    className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 cursor-pointer"
                                  >
                                    <X className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  setIsBottomSearchOpen(false);
                                  setBottomShadeSearch('');
                                }}
                                className="p-2 text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 bg-gray-100 dark:bg-gray-900 rounded-lg cursor-pointer shrink-0"
                                title="Close search"
                              >
                                <X className="w-4 h-4" />
                              </button>
                            </div>

                            {bottomShadeSearch.trim().length > 0 && (
                              <div className="max-h-56 overflow-y-auto divide-y divide-gray-100 dark:divide-gray-700/60 border border-gray-100 dark:border-gray-700/60 rounded-lg bg-gray-50/50 dark:bg-gray-900/50">
                                {bottomFilteredCatalog.length === 0 ? (
                                  <div className="p-3 text-center text-xs text-gray-400">
                                    No shade found matching &quot;{bottomShadeSearch}&quot;.
                                  </div>
                                ) : (
                                  bottomFilteredCatalog.map((shade, sidx) => (
                                    <div key={sidx} className="p-2.5">
                                      <div className="flex justify-between items-center mb-1.5">
                                        <p className="text-xs font-black text-gray-900 dark:text-white">{shade.shade_code}</p>
                                        <span className="text-[10px] font-bold px-2 py-0.5 bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 rounded-full">
                                          {shade.group_name}
                                        </span>
                                      </div>
                                      <div className="space-y-1">
                                        {shade.available_types.map((typeObj: any, tidx: number) => (
                                          <button
                                            key={tidx}
                                            type="button"
                                            onClick={() => addLineItemFromCatalog(shade, typeObj, 'bottom')}
                                            className="w-full flex items-center justify-between px-2.5 py-2 bg-white dark:bg-gray-800 border border-gray-200/80 dark:border-gray-700 rounded-lg hover:border-blue-400 text-left cursor-pointer"
                                          >
                                            <div className="min-w-0 pr-2">
                                              <span className="text-xs font-bold text-gray-800 dark:text-gray-200 block truncate">
                                                + {typeObj.item_category === 'Accessory' && typeObj.accessory_name ? typeObj.accessory_name : typeObj.item_category}
                                              </span>
                                              <span className="text-[10px] text-gray-500 dark:text-gray-400 block">
                                                ₹{typeObj.default_price || 0} • {typeObj.default_gst ?? 18}% GST
                                              </span>
                                            </div>
                                            <span className="text-[10px] font-black text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60 px-2 py-1 rounded-md shrink-0">
                                              {typeObj.total_pcs ?? 0} PCS
                                            </span>
                                          </button>
                                        ))}
                                      </div>
                                    </div>
                                  ))
                                )}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </AnimatePresence>
            </div>

          </div>

        </div>

      </div>

      {/* ── Floating Validation Toast / Alert Popup on Click ── */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.95 }}
            transition={{ duration: 0.2 }}
            className="fixed bottom-6 inset-x-4 mx-auto max-w-md sm:max-w-lg z-50 px-4 py-3.5 rounded-2xl bg-gray-950/95 dark:bg-gray-900/95 text-white backdrop-blur-xl border border-blue-500/60 shadow-2xl shadow-black/90 flex items-center justify-between gap-3 text-xs sm:text-sm font-bold"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <AlertCircle className="w-5 h-5 text-blue-400 shrink-0" />
              <span className="text-gray-100 truncate">{toast.message}</span>
            </div>
            <button
              type="button"
              onClick={() => setToast(null)}
              className="p-1 text-gray-400 hover:text-white rounded-lg transition-colors cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Strict GST Party Creator Modal */}
      <PartyCreatorModal
        isOpen={isPartyModalOpen}
        onClose={() => setIsPartyModalOpen(false)}
        onSuccess={(newParty) => {
          setDealers((prev) => [...prev, newParty]);
          setSelectedDealer(newParty);
        }}
      />

      {/* Company Visibility Settings Modal */}
      <CompanyDisplaySettingsModal
        isOpen={isVisibilityModalOpen}
        onClose={() => setIsVisibilityModalOpen(false)}
        docType="estimate"
        config={companyVisibility}
        onChange={setCompanyVisibility}
        companies={companies}
        hideCompanyTab
        selectedCompanyId={selectedCompany?.id}
        onSelectCompany={(c) => {
          setSelectedCompany(c);
          localStorage.setItem('last_selected_company_id_estimate', c.id.toString());
          if (!isEditMode) {
            setNotes(c.terms_conditions?.trim() || DEFAULT_ESTIMATE_TERMS);
          }
        }}
      />

      <CompanyRequiredModal
        isOpen={isCompanyMissingModalOpen}
        onClose={() => setIsCompanyMissingModalOpen(false)}
        userRole={userRole}
        contextLabel="an Estimate"
      />
    </div>
  );
}

export default function EstimatesClient() {
  return <EstimatesPageContent />;
}
