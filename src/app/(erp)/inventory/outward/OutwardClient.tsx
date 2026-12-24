'use client';

import React, { useState, useEffect, useRef, useTransition } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  Search, Plus, Trash2, Truck, CheckCircle2, Loader2,
  Building2, Package, X, User, AlertCircle, FileText,
  Receipt, ShieldAlert, ShieldCheck, ArrowRight, CheckSquare, Square,
  MapPin, Gauge, HelpCircle, ChevronDown, Share2, Download
} from 'lucide-react';
import {
  getDealers, searchShades, submitOutwardChallan, createParty
} from '@/app/actions/outward';
import { getCompanySettings, getActiveCompanies } from '@/app/actions/settings';
import { getUserRole } from '@/app/actions/auth';
import type { ChallanLineItem, BusinessParty, CompanySettings } from '@/types/erp';
import { motion, AnimatePresence } from 'framer-motion';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import ChallanPreview from '@/components/templates/ChallanPreview';
import InvoicePreview from '@/components/templates/InvoicePreview';
import PartyCreatorModal from '@/components/shared/PartyCreatorModal';
import EwayBillModal from '@/components/shared/EwayBillModal';
import CompanyDisplaySettingsModal, { CompanyVisibilityTrigger } from '@/components/shared/CompanyDisplaySettingsModal';
import CompanyRequiredModal from '@/components/shared/CompanyRequiredModal';
import DocumentDownloadMenu from '@/components/shared/DocumentDownloadMenu';
import DocumentShareMenu from '@/components/shared/DocumentShareMenu';
import {
  type CompanyVisibilityConfig,
  loadCompanyVisibility,
  buildVisibilityQueryString,
  DEFAULT_COMPANY_VISIBILITY,
} from '@/types/companyVisibility';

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
        className="w-full bg-gray-50 dark:bg-gray-800 hover:bg-white dark:hover:bg-gray-700 border border-gray-200 dark:border-gray-700 hover:border-indigo-400 rounded-xl px-2 py-1.5 text-xs font-black text-gray-900 dark:text-white flex items-center justify-between transition-all shadow-sm focus:ring-2 focus:ring-indigo-500 outline-none"
      >
        <span>{value}%</span>
        <ChevronDown className={`w-3.5 h-3.5 text-gray-400 transition-transform duration-200 ${isOpen ? 'rotate-180 text-indigo-600' : ''}`} />
      </button>

      {isOpen && (
        <div className="absolute right-0 mt-1 w-24 bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800 rounded-2xl shadow-xl py-1.5 z-50 animate-in fade-in zoom-in-95 duration-150">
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
                  ? 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 font-black'
                  : 'text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800 hover:text-gray-900 dark:hover:text-white'
              }`}
            >
              <span>{opt}%</span>
              {value === opt && <div className="w-1.5 h-1.5 rounded-full bg-indigo-600" />}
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
  const options = ['pcs', 'sqft', 'rft', 'kg', 'mtr', 'box'];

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
        className="w-full bg-gray-50 dark:bg-gray-800 hover:bg-white dark:hover:bg-gray-700 border border-gray-200 dark:border-gray-700 hover:border-indigo-400 rounded-xl px-2 py-1.5 text-xs font-black text-gray-900 dark:text-white flex items-center justify-between transition-all shadow-sm focus:ring-2 focus:ring-indigo-500 outline-none"
      >
        <span className="uppercase">{value || 'pcs'}</span>
        <ChevronDown className={`w-3.5 h-3.5 text-gray-400 transition-transform duration-200 ${isOpen ? 'rotate-180 text-indigo-600' : ''}`} />
      </button>

      {isOpen && (
        <div className="absolute left-0 mt-1 w-24 bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800 rounded-2xl shadow-xl py-1.5 z-50 animate-in fade-in zoom-in-95 duration-150">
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
                  ? 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 font-black'
                  : 'text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800 hover:text-gray-900 dark:hover:text-white'
              }`}
            >
              <span className="uppercase">{opt}</span>
              {value === opt && <div className="w-1.5 h-1.5 rounded-full bg-indigo-600" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function V2OutwardContent() {
  const searchParams = useSearchParams();
  const urlPartyId = searchParams.get('partyId');

  // ── Party State ──────────────────────────────────────────────
  const [dealers, setDealers] = useState<BusinessParty[]>([]);
  const [dealerSearch, setDealerSearch] = useState('');
  const [selectedDealer, setSelectedDealer] = useState<BusinessParty | null>(null);
  const [showDealerDrop, setShowDealerDrop] = useState(false);
  const [isPartyModalOpen, setIsPartyModalOpen] = useState(false);

  // ── Transport & Shipping State ───────────────────────────────
  const [vehicleNumber, setVehicleNumber] = useState('');
  const [shipToName, setShipToName] = useState('');
  const [shipToMobile, setShipToMobile] = useState('');
  const [shipToAddress, setShipToAddress] = useState('');
  const [notes, setNotes] = useState('');

  // ── Dispatch Mode State ──────────────────────────────────────
  // Temporarily challan-only: billing mode is disabled for now.
  let dispatchMode: 'BILL_AND_CHALLAN' | 'CHALLAN_ONLY' = 'CHALLAN_ONLY';
  const isBillingEnabled = false;

  // ── Indian GST Billing & E-Way Bill State ────────────────────
  const [isInterState, setIsInterState] = useState(false);
  const [ewayBillNumber, setEwayBillNumber] = useState('');
  const [transporterName, setTransporterName] = useState('');
  const [distanceKm, setDistanceKm] = useState<number | ''>('');
  const [isEwayModalOpen, setIsEwayModalOpen] = useState(false);

  // ── Cart State ───────────────────────────────────────────────
  const [shadeSearch, setShadeSearch] = useState('');
  const [isBottomSearchOpen, setIsBottomSearchOpen] = useState(false);
  const [bottomShadeSearch, setBottomShadeSearch] = useState('');
  const [bottomShadeResults, setBottomShadeResults] = useState<any[]>([]);
  const [bottomShadeLoading, setBottomShadeLoading] = useState(false);
  const bottomSearchRef = useRef<HTMLInputElement>(null);
  const [shadeResults, setShadeResults] = useState<any[]>([]);
  const [shadeLoading, setShadeLoading] = useState(false);
  const [lineItems, setLineItems] = useState<ChallanLineItem[]>([]);
  const [editingHsn, setEditingHsn] = useState<Record<number, boolean>>({});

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
  const [successData, setSuccessData] = useState<{
    id: string;
    number: number;
    invoiceId?: string | null;
    invoiceNumber?: string | null;
  } | null>(null);

  // ── Company Settings & Visibility ────────────────────────────
  const [companySettings, setCompanySettings] = useState<CompanySettings | null>(null);
  const [companies, setCompanies] = useState<CompanySettings[]>([]);
  const [selectedCompany, setSelectedCompany] = useState<CompanySettings | null>(null);
  const [challanVisibility, setChallanVisibility] = useState<CompanyVisibilityConfig>(DEFAULT_COMPANY_VISIBILITY);
  const [isChallanVisibilityModalOpen, setIsChallanVisibilityModalOpen] = useState(false);
  const [userRole, setUserRole] = useState<string | null>(null);
  const [companiesLoaded, setCompaniesLoaded] = useState(false);
  const [isCompanyMissingModalOpen, setIsCompanyMissingModalOpen] = useState(false);

  useEffect(() => {
    setChallanVisibility(loadCompanyVisibility('challan'));
    getUserRole().then(setUserRole).catch(() => setUserRole(null));
    
    getActiveCompanies().then((comps) => {
      setCompanies(comps);
      setCompaniesLoaded(true);
      const activeComps = comps.filter((c) => c.is_active !== false);
      if (activeComps.length === 0) {
        setIsCompanyMissingModalOpen(true);
      }
      const savedCompId = localStorage.getItem('last_selected_company_id_challan');
      if (savedCompId) {
        const found = activeComps.find((c) => c.id.toString() === savedCompId);
        if (found) {
          setSelectedCompany(found);
          setCompanySettings(found);
          if (found.terms_conditions) setNotes(found.terms_conditions);
          return;
        }
      }
      if (activeComps.length > 0) {
        setSelectedCompany(activeComps[0]);
        setCompanySettings(activeComps[0]);
        if (activeComps[0].terms_conditions) setNotes(activeComps[0].terms_conditions);
      }
    }).catch((err) => {
      console.error(err);
      setCompaniesLoaded(true);
    });
  }, []);

  const shadeSearchRef = useRef<HTMLInputElement>(null);
  const dealerDropRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    getDealers().then((fetchedDealers) => {
      setDealers(fetchedDealers);
      if (urlPartyId) {
        const match = fetchedDealers.find((d) => d.id === urlPartyId);
        if (match) {
          setSelectedDealer(match);
          if (match.address) {
            setShipToName(match.party_name);
            setShipToMobile(match.phone || '');
            setShipToAddress(match.address);
          }
        }
      }
    }).catch(console.error);
  }, [urlPartyId]);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dealerDropRef.current && !dealerDropRef.current.contains(event.target as Node)) {
        setShowDealerDrop(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const filteredDealers = dealers.filter(d => {
    const q = dealerSearch.toLowerCase();
    return (
      (d.party_name?.toLowerCase() || '').includes(q) ||
      (d.phone || '').includes(q) ||
      (d.gstin?.toLowerCase() || '').includes(q)
    );
  });

  useEffect(() => {
    const query = shadeSearch.trim();
    if (query.length < 2) {
      setShadeResults([]);
      setShadeLoading(false);
      return;
    }
    setShadeLoading(true);
    const t = setTimeout(async () => {
      try {
        const results = await searchShades(query);
        setShadeResults(results);
      } catch (err) {
        console.error('Failed to search shades:', err);
      } finally {
        setShadeLoading(false);
      }
    }, 300);
    return () => clearTimeout(t);
  }, [shadeSearch]);

  useEffect(() => {
    const query = bottomShadeSearch.trim();
    if (query.length < 2) {
      setBottomShadeResults([]);
      setBottomShadeLoading(false);
      return;
    }
    setBottomShadeLoading(true);
    const t = setTimeout(async () => {
      try {
        const results = await searchShades(query);
        setBottomShadeResults(results);
      } catch (err) {
        console.error('Failed to search shades (bottom):', err);
      } finally {
        setBottomShadeLoading(false);
      }
    }, 250);
    return () => clearTimeout(t);
  }, [bottomShadeSearch]);

  const addLineItem = async (shadeGroup: any, typeItem: any, source: 'top' | 'bottom' = 'top') => {
    const exists = lineItems.find(l => 
      l.shade_code === shadeGroup.shade_code && 
      l.group_name === shadeGroup.group_name &&
      l.item_category === typeItem.item_category && 
      l.accessory_name === typeItem.accessory_name
    );
    if (exists) return;

    const newItem: ChallanLineItem = {
      group_name: shadeGroup.group_name,
      shade_code: shadeGroup.shade_code,
      item_category: typeItem.item_category,
      accessory_name: typeItem.accessory_name,
      quantity: 0,
      unit: typeItem.unit || 'pcs',
      available_pcs: typeItem.total_pcs,
      pcs_per_box: typeItem.pcs_per_box || 1,
      price_per_unit: Number(typeItem.default_price) || 0,
      gst_rate: Number(typeItem.default_gst) || 18,
      hsn_sac: typeItem.hsn_code || '',
      original_hsn: typeItem.hsn_code || '',
      total_amount: 0,
      update_master_hsn: false
    };

    setLineItems([...lineItems, newItem]);
    if (source === 'bottom') {
      setBottomShadeSearch('');
      setBottomShadeResults([]);
      setIsBottomSearchOpen(false);
    } else {
      setShadeSearch('');
      setShadeResults([]);
      setTimeout(() => shadeSearchRef.current?.focus(), 50);
    }
  };

  const updateItem = (idx: number, field: keyof ChallanLineItem, value: any) => {
    const updated = [...lineItems];
    const item = { ...updated[idx] };
    
    if (field === 'quantity') {
      const num = typeof value === 'number' ? value : parseInt(value, 10);
      item.quantity = isNaN(num) ? 0 : Math.max(0, num);
    } else if (field === 'price_per_unit') {
      const num = typeof value === 'number' ? value : parseFloat(value);
      item.price_per_unit = isNaN(num) ? 0 : Math.max(0, num);
    } else if (field === 'gst_rate') {
      const num = typeof value === 'number' ? value : parseFloat(value);
      item.gst_rate = isNaN(num) ? 0 : Math.max(0, num);
    } else {
      // @ts-ignore
      item[field] = value;
    }
    
    // Auto calculate total
    item.total_amount = (item.quantity || 0) * (item.price_per_unit || 0);
    
    updated[idx] = item;
    setLineItems(updated);
  };

  const removeItem = (idx: number) => {
    setLineItems(lineItems.filter((_, i) => i !== idx));
  };

function numberToWords(num: number): string {
  const a = ['','One ','Two ','Three ','Four ', 'Five ','Six ','Seven ','Eight ','Nine ','Ten ','Eleven ','Twelve ','Thirteen ','Fourteen ','Fifteen ','Sixteen ','Seventeen ','Eighteen ','Nineteen '];
  const b = ['', '', 'Twenty','Thirty','Forty','Fifty', 'Sixty','Seventy','Eighty','Ninety'];
  if ((num = Math.floor(num)) === 0) return 'Zero';
  const strNum = num.toString();
  if (strNum.length > 9) return 'Overflow';
  const n = ('000000000' + strNum).slice(-9).match(/^(\d{2})(\d{2})(\d{2})(\d{1})(\d{2})$/);
  if (!n) return ''; 
  let str = '';
  const getTens = (grp: string) => {
    const numGrp = Number(grp);
    if (numGrp < 20) return a[numGrp];
    return b[Number(grp[0])] + (grp[1] === '0' ? '' : ' ' + a[Number(grp[1])]);
  };
  if (n[1] !== '00') str += getTens(n[1]) + 'Crore ';
  if (n[2] !== '00') str += getTens(n[2]) + 'Lakh ';
  if (n[3] !== '00') str += getTens(n[3]) + 'Thousand ';
  if (n[4] !== '0')  str += getTens('0' + n[4]) + 'Hundred ';
  if (n[5] !== '00') str += (str !== '' ? 'and ' : '') + getTens(n[5]);
  return str.trim() + ' Only';
}

  const generatePDF = async (challanNo: number, items: ChallanLineItem[]) => {
    if (!companySettings) {
      setGlobalError("Company Settings not loaded.");
      return;
    }

    try {
      const doc = new jsPDF('p', 'mm', 'a4');
      const pageWidth = doc.internal.pageSize.getWidth();
      const pageHeight = doc.internal.pageSize.getHeight();
      let currentY = 10;

      // Title
      doc.setFontSize(12);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(0, 0, 0);
      doc.text('Delivery Challan', pageWidth / 2, currentY, { align: 'center' });
      
      currentY += 4;
      const startX = 10;
      const boxW = 190;
      const halfW = boxW / 2;
      const rightX = startX + halfW;
      
      // ROW 1: Header (Dynamic Height based on Delivery location)
      const finalDealerName = selectedDealer?.party_name || '';
      const finalDealerPhone = selectedDealer?.phone || '';
      const finalDealerGstin = selectedDealer?.gstin || '';
      const finalDealerAddress = selectedDealer?.address || '';
      
      const finalShipToName = shipToName.trim() || finalDealerName;
      const finalShipToMobile = shipToMobile.trim() || finalDealerPhone;
      const finalShipToAddress = shipToAddress.trim() || finalDealerAddress;

      doc.setFontSize(7.5);
      const locLines = doc.splitTextToSize(finalShipToAddress || '', halfW - 4);
      const locHeight = Math.max(9, (locLines.length * 3.2) + 5.5);
      const headerBoxH = 26.25 + locHeight;

      doc.setDrawColor(0);
      doc.setLineWidth(0.3);
      doc.rect(startX, currentY, boxW, headerBoxH);
      doc.line(rightX, currentY, rightX, currentY + headerBoxH); // Vertical divider
      
      // Left Side: Company (and optional Logo if configured)
      let hasLogo = false;
      if (companySettings.logo_url) {
        try {
          const img = new Image();
          img.src = companySettings.logo_url;
          await new Promise((resolve, reject) => { img.onload = resolve; img.onerror = reject; });
          doc.addImage(img, 'PNG', startX + 2, currentY + 2.5, 30, 30, undefined, 'FAST');
          hasLogo = true;
        } catch (e) {
          console.warn("Could not load logo for PDF.", e);
        }
      }
      
      let textX = hasLogo ? startX + 35 : startX + 4;
      let textY = currentY + 8;
      doc.setFontSize(12);
      doc.setFont('helvetica', 'bold');
      doc.text(companySettings.company_name, textX, textY);
      
      doc.setFontSize(8);
      doc.setFont('helvetica', 'bold');
      const addrLines = doc.splitTextToSize(companySettings.address || '', halfW - (hasLogo ? 36 : 8));
      addrLines.slice(0, 2).forEach((line: string, idx: number) => {
        doc.text(line, textX, textY + 4 + idx * 4);
      });
      
      doc.setFont('helvetica', 'normal');
      doc.text(`Phone no.: ${companySettings.phone}`, textX, textY + 12);
      doc.text(`Email: ${companySettings.email}`, textX, textY + 16);
      doc.text(`GSTIN: ${companySettings.gstin}`, textX, textY + 20);
      doc.text(`State: ${companySettings.state}`, textX, textY + 24);

      // Right Side: Meta Grid
      const rY1 = currentY + 8.75;
      const rY2 = currentY + 17.5;
      const rY3 = currentY + 26.25;
      doc.line(rightX, rY1, startX + boxW, rY1);
      doc.line(rightX, rY2, startX + boxW, rY2);
      doc.line(rightX, rY3, startX + boxW, rY3);
      const midRightX = rightX + (halfW / 2) + 5;
      doc.line(midRightX, currentY, midRightX, rY3); // Mid vertical line only for first 3 rows

      // Text in Meta Grid
      doc.setFontSize(8);
      
      doc.setFont('helvetica', 'normal');
      doc.text('Challan No.', rightX + 2, currentY + 3.5);
      doc.setFont('helvetica', 'bold');
      doc.text(challanNo.toString(), rightX + 2, currentY + 7);
      
      doc.setFont('helvetica', 'normal');
      doc.text('Date', midRightX + 2, currentY + 3.5);
      doc.setFont('helvetica', 'bold');
      doc.text(new Date().toLocaleDateString('en-IN'), midRightX + 2, currentY + 7);

      doc.setFont('helvetica', 'normal');
      doc.text('Place of Supply', rightX + 2, rY1 + 3.5);
      doc.setFont('helvetica', 'bold');
      doc.text(companySettings.state, rightX + 2, rY1 + 7);

      doc.setFont('helvetica', 'normal');
      doc.text('Transport Name', midRightX + 2, rY1 + 4.5);
      
      doc.text('Vehicle Number', rightX + 2, rY2 + 3.5);
      doc.setFont('helvetica', 'bold');
      doc.text((vehicleNumber || '').toUpperCase(), rightX + 2, rY2 + 7);

      doc.setFont('helvetica', 'normal');
      doc.text('Delivery Date', midRightX + 2, rY2 + 4.5);
      
      // Row 4: Full width delivery location
      doc.text('Delivery location', rightX + 2, rY3 + 3.5);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      if (finalShipToAddress) {
        doc.text(locLines, rightX + 2, rY3 + 7);
      }

      currentY += headerBoxH;

      // ROW 2: Delivery for & Ship To (Dynamic Height)
      doc.setFontSize(8);
      const dealerAddrLines = finalDealerAddress ? doc.splitTextToSize(finalDealerAddress, halfW - 4) : [];
      const shipAddrLines = finalShipToAddress ? doc.splitTextToSize(`Add - ${finalShipToAddress}`, halfW - 4) : [];
      const partiesBoxH = Math.max(40, 25 + (Math.max(dealerAddrLines.length, shipAddrLines.length) * 3.5));

      doc.rect(startX, currentY, boxW, partiesBoxH);
      doc.line(rightX, currentY, rightX, currentY + partiesBoxH);
      
      doc.setFontSize(9);
      doc.setFont('helvetica', 'normal');
      doc.text('Delivery Challan for', startX + 2, currentY + 5);
      doc.setFont('helvetica', 'bold');
      doc.text(finalDealerName.toUpperCase(), startX + 2, currentY + 10);
      
      doc.setFontSize(8);
      doc.setFont('helvetica', 'normal');
      let dCurY = currentY + 15;
      if (finalDealerAddress) {
        doc.text(dealerAddrLines, startX + 2, dCurY);
        dCurY += (dealerAddrLines.length * 3.5);
      }
      doc.text(`Contact No.: ${finalDealerPhone || '-'}`, startX + 2, dCurY + 3);
      doc.text(`GSTIN Number: ${finalDealerGstin || '-'}`, startX + 2, dCurY + 7);
      doc.text(`State: ${companySettings.state}`, startX + 2, dCurY + 11);

      doc.setFontSize(9);
      doc.setFont('helvetica', 'bold');
      doc.text('Ship To', rightX + 2, currentY + 5);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.text(`Name - ${finalShipToName.toUpperCase()}`, rightX + 2, currentY + 10);
      doc.text(`Mob - ${finalShipToMobile || '-'}`, rightX + 2, currentY + 15);
      if (finalShipToAddress) {
        doc.text(shipAddrLines, rightX + 2, currentY + 19);
      }

      currentY += partiesBoxH;

      // Items calculations
      const totalQty = items.reduce((acc, i) => acc + i.quantity, 0);
      const totalAmt = items.reduce((acc, i) => acc + (i.quantity * i.price_per_unit), 0);
      
      const taxMap = items.reduce((acc, item) => {
        const hsn = item.hsn_sac || 'N/A';
        const rate = item.gst_rate;
        const key = `${hsn}_${rate}`;
        const taxable = item.quantity * item.price_per_unit;
        const cgst = taxable * (rate / 2) / 100;
        const sgst = taxable * (rate / 2) / 100;
        
        if (!acc[key]) acc[key] = { hsn, rate, taxable: 0, cgst: 0, sgst: 0, totalTax: 0 };
        acc[key].taxable += taxable;
        acc[key].cgst += cgst;
        acc[key].sgst += sgst;
        acc[key].totalTax += (cgst + sgst);
        return acc;
      }, {} as Record<string, { hsn: string; rate: number; taxable: number; cgst: number; sgst: number; totalTax: number; }>);
      
      const taxRows = Object.values(taxMap);
      const totalTaxAmt = taxRows.reduce((acc, row) => acc + row.totalTax, 0);
      const grandTotal = totalAmt + totalTaxAmt;

      // Fill empty rows to make it look like a printed challan with continuous vertical lines
      const tableData: any[][] = items.map((item, idx) => [
        idx + 1,
        `${item.shade_code} (${item.group_name})\n${item.item_category === 'Accessory' && item.accessory_name ? item.accessory_name : item.item_category}`,
        item.hsn_sac || '-',
        item.quantity.toString(),
        `Rs. ${item.price_per_unit.toFixed(2)}`,
        `Rs. ${(item.price_per_unit * item.quantity * item.gst_rate / 100).toFixed(2)} (${item.gst_rate}%)`,
        `Rs. ${(item.quantity * item.price_per_unit).toFixed(2)}`
      ]);
      
      const emptyHeight = Math.max(0, 30 - items.length * 5);
      tableData.push([
        { content: '', styles: { minCellHeight: emptyHeight } }, 
        '', '', '', '', '', ''
      ]);

      // ROW 3: Items Table
      autoTable(doc, {
        startY: currentY,
        margin: { left: startX, right: startX },
        theme: 'grid',
        tableWidth: boxW,
        headStyles: { fillColor: 255, textColor: 0, lineColor: 0, lineWidth: 0.3, fontStyle: 'bold', fontSize: 8 },
        bodyStyles: { textColor: 0, lineColor: 0, lineWidth: 0.3, fontSize: 8 },
        footStyles: { fillColor: 255, textColor: 0, lineColor: 0, lineWidth: 0.3, fontStyle: 'bold', fontSize: 8 },
        head: [['#', 'Description of Goods', 'HSN/ SAC', 'Quantity', 'Price/ unit', 'GST', 'Amount']],
        body: tableData,
        foot: [[
          { content: 'Total', colSpan: 3 },
          totalQty.toString(),
          '',
          `Rs. ${totalTaxAmt.toFixed(2)}`,
          `Rs. ${totalAmt.toFixed(2)}`
        ]],
        columnStyles: {
          0: { cellWidth: 8 },
          1: { cellWidth: 'auto' },
          2: { cellWidth: 22 },
          3: { cellWidth: 15, halign: 'right' },
          4: { cellWidth: 20, halign: 'right' },
          5: { cellWidth: 25, halign: 'right' },
          6: { cellWidth: 22, halign: 'right' }
        }
      });

      currentY = (doc as any).lastAutoTable.finalY;

      const wordsTotal = grandTotal; 
      const amountInWords = numberToWords(wordsTotal);

      // ROW 4: Amount in Words
      doc.rect(startX, currentY, boxW, 15);
      doc.line(startX + 95, currentY, startX + 95, currentY + 15);
      doc.line(startX + 95, currentY + 7.5, startX + boxW, currentY + 7.5);

      doc.setFontSize(8);
      doc.setFont('helvetica', 'normal');
      doc.text('Delivery Challan Amount In Words', startX + 2, currentY + 4);
      doc.setFont('helvetica', 'bold');
      doc.text(amountInWords, startX + 2, currentY + 11, { maxWidth: 90 });

      doc.text('Amounts', startX + 97, currentY + 5);
      doc.text('Total', startX + 97, currentY + 12.5);
      doc.text(`Rs. ${grandTotal.toFixed(2)}`, startX + boxW - 4, currentY + 12.5, { align: 'right' });

      currentY += 15;

      // ROW 5: Tax Breakdown
      autoTable(doc, {
        startY: currentY,
        margin: { left: startX, right: startX },
        theme: 'grid',
        tableWidth: boxW,
        headStyles: { fillColor: 255, textColor: 0, lineColor: 0, lineWidth: 0.3, fontStyle: 'bold', fontSize: 8, halign: 'center' },
        bodyStyles: { textColor: 0, lineColor: 0, lineWidth: 0.3, fontSize: 8, halign: 'right' },
        footStyles: { fillColor: 255, textColor: 0, lineColor: 0, lineWidth: 0.3, fontStyle: 'bold', fontSize: 8, halign: 'right' },
        head: [
          [
            { content: 'HSN/ SAC', rowSpan: 2, styles: { valign: 'middle' } },
            { content: 'Taxable amount', rowSpan: 2, styles: { valign: 'middle' } },
            { content: 'CGST', colSpan: 2 },
            { content: 'SGST', colSpan: 2 },
            { content: 'Total Tax Amount', rowSpan: 2, styles: { valign: 'middle' } }
          ],
          ['Rate', 'Amount', 'Rate', 'Amount']
        ],
        body: taxRows.map((row) => [
          { content: row.hsn, styles: { halign: 'left' } },
          `Rs. ${row.taxable.toFixed(2)}`,
          `${row.rate / 2}%`,
          `Rs. ${row.cgst.toFixed(2)}`,
          `${row.rate / 2}%`,
          `Rs. ${row.sgst.toFixed(2)}`,
          `Rs. ${row.totalTax.toFixed(2)}`
        ]),
        foot: [[
          { content: 'Total', styles: { halign: 'center' } },
          `Rs. ${totalAmt.toFixed(2)}`,
          '',
          `Rs. ${(totalTaxAmt / 2).toFixed(2)}`,
          '',
          `Rs. ${(totalTaxAmt / 2).toFixed(2)}`,
          `Rs. ${totalTaxAmt.toFixed(2)}`
        ]],
      });

      currentY = (doc as any).lastAutoTable.finalY;

      // Check Pagination for Footer (Bank + Signatures = 60 height)
      if (currentY + 62 > pageHeight - 5) {
        doc.addPage();
        currentY = 15;
      }

      // ROW 6: Bank & Terms
      doc.rect(startX, currentY, boxW, 30);
      doc.line(rightX, currentY, rightX, currentY + 30);
      
      doc.setFontSize(8);
      doc.setFont('helvetica', 'bold');
      doc.text('Bank Details', startX + 4, currentY + 5);
      doc.setFont('helvetica', 'normal');
      doc.text(`Name: ${companySettings.bank_name}`, startX + 4, currentY + 11);
      doc.text(`Account No.: ${companySettings.account_no}`, startX + 4, currentY + 16);
      doc.text(`IFSC code: ${companySettings.ifsc_code}`, startX + 4, currentY + 21);
      doc.text(`Account Holder's Name: ${companySettings.account_holder}`, startX + 4, currentY + 26);

      doc.setFont('helvetica', 'bold');
      doc.text('Terms and conditions', rightX + 4, currentY + 5);
      doc.setFont('helvetica', 'normal');
      doc.text('Thank you for doing business with us.', rightX + 4, currentY + 11);

      currentY += 30;

      // ROW 7: Signatures
      doc.rect(startX, currentY, boxW, 30);
      doc.line(rightX, currentY, rightX, currentY + 30);
      
      doc.setFont('helvetica', 'bold');
      doc.text('Delivered By:', startX + 4, currentY + 5);
      doc.setFont('helvetica', 'normal');
      doc.text('Name:', startX + 4, currentY + 11);
      doc.text('Comment:', startX + 4, currentY + 16);
      doc.text('Date:', startX + 4, currentY + 21);
      doc.text('Signature:', startX + 4, currentY + 26);

      doc.text(`For: ${companySettings.company_name}`, startX + boxW - 4, currentY + 5, { align: 'right' });
      doc.setFont('helvetica', 'bold');
      doc.text('Authorized Signatory', rightX + halfW / 2, currentY + 26, { align: 'center' });

      doc.save(`Challan_${challanNo}_${finalDealerName}.pdf`);
    } catch(err) {
      console.error("PDF generation failed", err);
      setGlobalError("Failed to generate PDF. Check console for details.");
    }
  };

  // ── Indian GST Tax & Billing Engine Calculations ───────────
  const totalTaxableValue = lineItems.reduce((acc, curr) => acc + ((curr.quantity || 0) * (curr.price_per_unit || 0)), 0);
  
  let cgstTotal = 0;
  let sgstTotal = 0;
  let igstTotal = 0;

  if (!isInterState) {
    cgstTotal = lineItems.reduce((acc, curr) => {
      const taxable = (curr.quantity || 0) * (curr.price_per_unit || 0);
      const rate = (curr.gst_rate || 18) / 2;
      return acc + (taxable * rate) / 100;
    }, 0);
    sgstTotal = lineItems.reduce((acc, curr) => {
      const taxable = (curr.quantity || 0) * (curr.price_per_unit || 0);
      const rate = (curr.gst_rate || 18) / 2;
      return acc + (taxable * rate) / 100;
    }, 0);
  } else {
    igstTotal = lineItems.reduce((acc, curr) => {
      const taxable = (curr.quantity || 0) * (curr.price_per_unit || 0);
      const rate = curr.gst_rate || 18;
      return acc + (taxable * rate) / 100;
    }, 0);
  }

  const totalGst = isInterState ? igstTotal : (cgstTotal + sgstTotal);
  const rawGrandTotal = totalTaxableValue + totalGst;
  const grandTotal = Math.round(rawGrandTotal);
  const roundOff = Number((grandTotal - rawGrandTotal).toFixed(2));

  // E-Way Bill Rule: Mandatory if grand total > ₹50,000 OR if inter-state consignment
  const isEwayBillMandatory = grandTotal > 50000 || isInterState;

  const executeDispatch = (ewayOverride?: {
    vehicle_number: string;
    transporter_name?: string;
    distance_km?: number;
    eway_bill_number?: string;
  }) => {
    const activeComps = companies.filter((c) => c.is_active !== false);
    if (companiesLoaded && activeComps.length === 0) {
      setIsCompanyMissingModalOpen(true);
      return;
    }
    if (!selectedDealer) { setGlobalError('Please select a Party.'); return; }
    if (!shipToName.trim() || !shipToMobile.trim() || !shipToAddress.trim()) { setGlobalError('Ship To details are mandatory.'); return; }
    if (lineItems.length === 0) { setGlobalError('Cart is empty.'); return; }
    
    const qtyError = lineItems.find(i => i.quantity <= 0 || i.quantity > i.available_pcs);
    if (qtyError) { setGlobalError('All items must have a valid quantity (1 to available stock).'); return; }

    const finalVehicle = ewayOverride?.vehicle_number || vehicleNumber;
    const finalTransporter = ewayOverride?.transporter_name || transporterName;
    const finalDistance = ewayOverride?.distance_km ?? (distanceKm ? Number(distanceKm) : null);
    const finalEwayBillNo = ewayOverride?.eway_bill_number || ewayBillNumber || undefined;

    if (isEwayBillMandatory && !finalVehicle.trim()) {
      setIsEwayModalOpen(true);
      return;
    }

    setGlobalError(null);
    
    // Smart HSN Interception
    const finalItems = [...lineItems];
    for (const item of finalItems) {
      if (item.hsn_sac && item.hsn_sac !== item.original_hsn) {
        if (!item.original_hsn) {
          // Condition A: Original was blank, silently update
          item.update_master_hsn = true;
        } else {
          // Condition B: Original changed, intercept
          const confirmUpdate = window.confirm(
            `You have changed the HSN for ${item.shade_code} from ${item.original_hsn} to ${item.hsn_sac}.\n\nDo you want to update this as the new default HSN for future use?`
          );
          item.update_master_hsn = confirmUpdate;
        }
      } else {
        item.update_master_hsn = false;
      }
    }

    startTransition(async () => {
      try {
        const res = await submitOutwardChallan({
          party_id: selectedDealer.id,
          party_name: selectedDealer.party_name,
          party_phone: selectedDealer.phone || undefined,
          party_address: selectedDealer.address || undefined,
          party_gstin: selectedDealer.gstin || undefined,
          party_state: selectedDealer.state || undefined,
          vehicle_number: finalVehicle.trim() || undefined,
          transporter_name: finalTransporter.trim() || undefined,
          distance_km: finalDistance ? Number(finalDistance) : undefined,
          eway_bill_number: finalEwayBillNo,
          eway_bill_no: finalEwayBillNo,
          ship_to_name: shipToName,
          ship_to_mobile: shipToMobile,
          ship_to_address: shipToAddress,
          notes: notes,
          items: finalItems,
          dispatch_mode: 'CHALLAN_ONLY',
          dispatchMode: 'CHALLAN_ONLY',
          is_invoice_required: false,
          is_inter_state: isInterState,
          company_id: selectedCompany?.id || companies.find(c => c.is_active !== false)?.id,
          company_visibility: challanVisibility,
          tax_details: {
            total_taxable_value: totalTaxableValue,
            cgst_total: isInterState ? 0 : cgstTotal,
            sgst_total: isInterState ? 0 : sgstTotal,
            igst_total: isInterState ? igstTotal : 0,
            round_off: roundOff,
            grand_total: grandTotal,
            is_eway_bill_required: isEwayBillMandatory,
            eway_bill_number: finalEwayBillNo,
            eway_bill_no: finalEwayBillNo,
            vehicle_no: finalVehicle.trim() || undefined,
            transporter_name: finalTransporter.trim() || undefined,
            distance_km: finalDistance ? Number(finalDistance) : null,
          }
        });

        if (res.success && res.challan_number) {
          setSuccessData({
            id: res.challan_id || res.challanId!,
            number: res.challan_number,
            invoiceId: res.invoiceId || res.invoice_id || null,
            invoiceNumber: res.invoice_number || null,
          });
        } else {
          let errStr = res.error || 'Checkout failed';
          if (res.stockErrors) {
            errStr += '\n' + Object.values(res.stockErrors).join('\n');
          }
          setGlobalError(errStr);
        }
      } catch (err: any) {
        setGlobalError(err.message || 'Fatal error submitting outward.');
      }
    });
  };

  const handleCheckout = () => {
    if (!selectedDealer) {
      showToast('⚠️ Bill To Party is mandatory. Please select a Party.');
      dealerDropRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    if (!shipToName.trim() || !shipToMobile.trim() || !shipToAddress.trim()) {
      showToast('⚠️ Ship To details are mandatory. Please fill consignee name, mobile & address.');
      return;
    }
    if (ewayBillNumber.trim() && !/^\d{12}$/.test(ewayBillNumber.trim())) {
      showToast('⚠️ E-Way Bill Number must be exactly 12 numeric digits.');
      return;
    }
    if (lineItems.length === 0) {
      showToast('⚠️ Dispatch cart is empty! Please add items to proceed.');
      shadeSearchRef.current?.focus();
      return;
    }
    const invalidQtyItem = lineItems.find(i => i.quantity <= 0 || i.quantity > i.available_pcs);
    if (invalidQtyItem) {
      showToast(`⚠️ Invalid quantity for ${invalidQtyItem.shade_code}: must be between 1 and ${invalidQtyItem.available_pcs} pcs.`);
      return;
    }
    if (lineItems.some(i => (i.price_per_unit ?? 0) < 0)) {
      showToast('⚠️ Item rate cannot be negative.');
      return;
    }

    setGlobalError(null);

    if (isEwayBillMandatory) {
      setIsEwayModalOpen(true);
      return;
    }

    executeDispatch();
  };

  if (successData) {
    const challanPdfQuery = buildVisibilityQueryString(challanVisibility, selectedCompany?.id);
    const challanUrl = `/api/challans/${successData.id}/pdf${challanPdfQuery}`;
    const invoiceUrl = successData.invoiceId
      ? `/api/invoices/${successData.invoiceId}/pdf?companyId=${selectedCompany?.id || 1}`
      : `/api/invoices/${successData.id}/pdf?companyId=${selectedCompany?.id || 1}`;

    const challanFileName = `Challan_${successData.number}.pdf`;
    const invoiceFileName = `Tax_Invoice_${successData.invoiceNumber || successData.number}.pdf`;

    const finalPartyName = selectedDealer?.party_name || '';
    const finalPartyPhone = selectedDealer?.phone || '';
    const finalPartyGstin = selectedDealer?.gstin || '';
    const finalPartyAddress = selectedDealer?.address || '';
    const finalPartyState = selectedDealer?.state || (isInterState ? 'Inter-State' : 'Haryana (06)');

    const challanData = {
      challan_number: successData.number,
      created_at: new Date().toISOString(),
      party_name: finalPartyName,
      party_phone: finalPartyPhone,
      party_address: finalPartyAddress,
      party_gstin: finalPartyGstin,
      vehicle_no: vehicleNumber.trim() || undefined,
      eway_bill_no: ewayBillNumber.trim() || undefined,
      ship_to_name: shipToName.trim() || finalPartyName,
      ship_to_mobile: shipToMobile.trim() || finalPartyPhone,
      ship_to_address: shipToAddress.trim() || finalPartyAddress,
      notes: notes.trim() || undefined,
      company: selectedCompany || companySettings || undefined,
      visibility: challanVisibility,
      items: lineItems.map(i => ({
        shade_code: i.shade_code,
        group_name: i.group_name,
        item_category: i.item_category,
        accessory_name: i.accessory_name,
        quantity: i.quantity,
        unit: i.unit || 'pcs',
        price_per_unit: i.price_per_unit,
        gst_rate: i.gst_rate,
        hsn_sac: i.hsn_sac,
      })),
    };

    const invoiceData = {
      invoice_no: successData.invoiceNumber || `INV-${successData.number}`,
      invoice_date: new Date().toISOString(),
      challan_number: successData.number,
      party_name: finalPartyName,
      party_phone: finalPartyPhone,
      party_address: finalPartyAddress,
      party_gstin: finalPartyGstin,
      party_state: finalPartyState,
      is_inter_state: isInterState,
      ship_to_name: shipToName.trim() || finalPartyName,
      ship_to_mobile: shipToMobile.trim() || finalPartyPhone,
      ship_to_address: shipToAddress.trim() || finalPartyAddress,
      transport_name: transporterName.trim() || undefined,
      vehicle_no: vehicleNumber.trim() || undefined,
      eway_bill_no: ewayBillNumber.trim() || undefined,
      delivery_location: shipToAddress.trim() || undefined,
      payment_mode: 'Credit',
      paid_amount: 0,
      is_eway_bill_required: isEwayBillMandatory,
      company: selectedCompany || companySettings || undefined,
      items: lineItems.map(i => ({
        shade_code: i.shade_code,
        group_name: i.group_name,
        item_category: i.item_category,
        accessory_name: i.accessory_name,
        quantity: i.quantity,
        unit: i.unit || 'pcs',
        price_per_unit: i.price_per_unit || 0,
        gst_rate: i.gst_rate ?? 18,
        hsn_sac: i.hsn_sac,
      })),
      totals: {
        total_taxable_value: totalTaxableValue,
        cgst_total: cgstTotal,
        sgst_total: sgstTotal,
        igst_total: igstTotal,
        round_off: roundOff,
        grand_total: grandTotal,
      },
    };

    const isChallanOnly = !successData.invoiceId;

    return (
      <div className="w-full px-4 sm:px-6 lg:px-8 py-6 animate-in fade-in zoom-in-95 duration-500">
        {/* Top Success Banner */}
        <div className="text-center mb-8">
          <div className="w-16 h-16 bg-blue-100 dark:bg-blue-950/50 rounded-full flex items-center justify-center mx-auto mb-3 shadow-xl shadow-blue-500/20 border border-blue-200 dark:border-blue-800/60">
            <CheckCircle2 className="w-8 h-8 text-blue-600 dark:text-blue-400" />
          </div>
          <h1 className="text-3xl sm:text-4xl font-black text-gray-900 dark:text-white tracking-tight mb-1.5">
            {isChallanOnly ? 'Delivery Challan Generated!' : 'Challan & Tax Invoice Generated!'}
          </h1>
          <p className="text-gray-500 dark:text-gray-400 text-sm max-w-md mx-auto">
            Delivery Challan <b>#{successData.number}</b> has been recorded and stock deducted{isChallanOnly ? ' (Challan-only mode)' : ''}.
          </p>
          {!isChallanOnly && successData.invoiceNumber && (
            <div className="mt-2.5">
              <span className="text-xs font-black text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800/60 px-3.5 py-1 rounded-full inline-flex items-center shadow-sm">
                <Receipt className="w-3.5 h-3.5 mr-1.5 text-blue-600 dark:text-blue-400" />
                Tax Invoice: {successData.invoiceNumber}
              </span>
            </div>
          )}
        </div>

        {/* Responsive Dual Grid with Native React Component Previews */}
        <div className={`grid grid-cols-1 ${isChallanOnly ? 'max-w-2xl mx-auto' : 'md:grid-cols-2'} gap-6 mb-8`}>
          {/* Left Column: Delivery Challan */}
          <div className="bg-white dark:bg-gray-900 rounded-2xl shadow-xl shadow-gray-200/60 dark:shadow-none border border-gray-200 dark:border-gray-800 overflow-hidden flex flex-col">
            <div className="p-4 bg-gray-50/80 dark:bg-gray-800/80 border-b border-gray-200 dark:border-gray-700 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center space-x-2">
                <FileText className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                <span className="text-sm font-black text-gray-800 dark:text-gray-200">
                  Delivery Challan #{successData.number}
                </span>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-indigo-100 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 uppercase tracking-wider">
                  Proof of Delivery
                </span>
              </div>

              {/* Company Details Customizer for Challan */}
              <CompanyVisibilityTrigger
                config={challanVisibility}
                company={selectedCompany}
                onClick={() => setIsChallanVisibilityModalOpen(true)}
              />
            </div>

            {/* Native React Preview */}
            <div className="p-3 flex-1 bg-slate-100/50 dark:bg-gray-950/40 overflow-y-auto max-h-[600px] flex justify-center">
              <div className="w-full shadow-sm bg-white rounded-lg overflow-hidden">
                <ChallanPreview data={challanData} visibility={challanVisibility} />
              </div>
            </div>

            {/* Action Button Group */}
            <div className="p-4 bg-white dark:bg-gray-900 border-t border-gray-100 dark:border-gray-800 flex items-center gap-3">
              <DocumentDownloadMenu
                docType="challan"
                docId={successData.id}
                pdfUrl={challanUrl}
                defaultFileName={challanFileName}
                variant="button"
                triggerLabel="Download"
                className="flex-1"
                openDirection="up"
                align="left"
              />
              <DocumentShareMenu
                docType="challan"
                docId={successData.id}
                pdfUrl={challanUrl}
                defaultFileName={challanFileName}
                variant="button"
                triggerLabel="Share"
                className="flex-1"
                openDirection="up"
                align="right"
                customPreviewData={challanData}
              />
            </div>
          </div>

          {/* Right Column: Tax Invoice (Only shown in BILL_AND_CHALLAN mode - Always 100% full company info) */}
          {!isChallanOnly && (
            <div className="bg-white dark:bg-gray-900 rounded-2xl shadow-xl shadow-gray-200/60 dark:shadow-none border border-gray-200 dark:border-gray-800 overflow-hidden flex flex-col">
              <div className="p-4 bg-gray-50/80 dark:bg-gray-800/80 border-b border-gray-200 dark:border-gray-700 flex items-center justify-between">
                <span className="text-sm font-black text-gray-800 dark:text-gray-200 flex items-center">
                  <Receipt className="w-4 h-4 mr-2 text-purple-600 dark:text-purple-400" />
                  Tax Invoice {successData.invoiceNumber ? `(${successData.invoiceNumber})` : ''}
                </span>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-purple-100 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 uppercase tracking-wider">
                  GST Invoice
                </span>
              </div>

              {/* Native React Preview */}
              <div className="p-3 flex-1 bg-slate-100/50 dark:bg-gray-950/40 overflow-y-auto max-h-[600px] flex justify-center">
                <div className="w-full shadow-sm bg-white rounded-lg overflow-hidden">
                  <InvoicePreview data={invoiceData} />
                </div>
              </div>

              {/* Action Button Group */}
              <div className="p-4 bg-white dark:bg-gray-900 border-t border-gray-100 dark:border-gray-800 flex items-center gap-3">
                <DocumentDownloadMenu
                  docType="invoice"
                  docId={successData.invoiceId || successData.id}
                  pdfUrl={invoiceUrl}
                  defaultFileName={invoiceFileName}
                  variant="button"
                  triggerLabel="Download"
                  className="flex-1"
                  openDirection="up"
                  align="left"
                />
                <DocumentShareMenu
                  docType="invoice"
                  docId={successData.invoiceId || successData.id}
                  pdfUrl={invoiceUrl}
                  defaultFileName={invoiceFileName}
                  variant="button"
                  triggerLabel="Share"
                  className="flex-1"
                  openDirection="up"
                  align="right"
                  customPreviewData={invoiceData}
                />
              </div>
            </div>
          )}
        </div>

        {/* Challan Visibility Settings Modal */}
        <CompanyDisplaySettingsModal
          isOpen={isChallanVisibilityModalOpen}
          onClose={() => setIsChallanVisibilityModalOpen(false)}
          docType="challan"
          config={challanVisibility}
          onChange={setChallanVisibility}
          companies={companies}
          selectedCompanyId={selectedCompany?.id}
          onSelectCompany={(c) => {
            setSelectedCompany(c);
            setCompanySettings(c);
            localStorage.setItem('last_selected_company_id_challan', c.id.toString());
            if (c.terms_conditions) setNotes(c.terms_conditions);
          }}
        />

        <div className="text-center">
          <button
            onClick={() => window.location.reload()}
            className="px-8 py-3.5 bg-white dark:bg-gray-800 hover:bg-gray-50 dark:hover:bg-gray-700 text-gray-900 dark:text-white font-black border-2 border-gray-300 dark:border-gray-700 rounded-xl shadow-sm transition-all active:scale-95 inline-flex items-center cursor-pointer"
          >
            <Plus className="w-4 h-4 mr-2 text-indigo-600 dark:text-indigo-400" />
            Create Another Dispatch
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full px-4 sm:px-6 lg:px-8 pb-4 pt-1 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <div className="mb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center space-x-3">
          <div className="w-10 h-10 rounded-xl bg-blue-600 flex items-center justify-center shadow-md shadow-blue-500/20 text-white">
            <Truck className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-gray-900 dark:text-white tracking-tight">Dispatch Stock (V2)</h1>
          </div>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <CompanyVisibilityTrigger
            config={challanVisibility}
            company={selectedCompany}
            onClick={() => setIsChallanVisibilityModalOpen(true)}
            label="Challan Details"
          />
        </div>
      </div>

      <AnimatePresence>
        {globalError && (
          <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="mb-6 p-4 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/50 flex items-start text-red-800 dark:text-red-300 shadow-sm whitespace-pre-wrap">
            <AlertCircle className="w-5 h-5 mr-3 mt-0.5 flex-shrink-0" />
            <p className="text-sm font-bold">{globalError}</p>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Left Column: Party & Shipping Details */}
        <div className="lg:col-span-5 space-y-6">
          {/* Party Selection Box */}
          <div className="relative z-30 bg-white dark:bg-gray-900/60 backdrop-blur-xl rounded-2xl shadow-xl shadow-gray-200/50 dark:shadow-none border border-gray-200 dark:border-gray-800">
            <div className="p-5 border-b border-gray-100 dark:border-gray-800 bg-gray-50/50 dark:bg-gray-800/40 rounded-t-2xl flex items-center justify-between">
              <h2 className="text-lg font-bold text-gray-900 dark:text-white flex items-center">
                <Building2 className="w-5 h-5 mr-2 text-blue-600 dark:text-blue-400" />
                Bill To (Party / Dealer) <span className="text-red-500 ml-1">*</span>
              </h2>
              {!selectedDealer && (
                <button
                  type="button"
                  onClick={() => setIsPartyModalOpen(true)}
                  className="text-xs font-bold text-blue-600 dark:text-blue-400 hover:text-blue-800 dark:hover:text-blue-300 flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> New Party
                </button>
              )}
            </div>
            
            <div className="p-6">
              {!selectedDealer ? (
                <div className="relative" ref={dealerDropRef}>
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                  <input
                    type="text"
                    placeholder="Search existing party by name..."
                    value={dealerSearch}
                    onChange={(e) => {
                      setDealerSearch(e.target.value);
                      setShowDealerDrop(true);
                    }}
                    onFocus={() => setShowDealerDrop(true)}
                    className="w-full pl-10 pr-4 py-3 bg-gray-50 dark:bg-gray-800/80 border border-gray-200 dark:border-gray-700 rounded-xl text-sm font-bold text-gray-900 dark:text-white focus:bg-white dark:focus:bg-gray-800 focus:ring-2 focus:ring-blue-500 outline-none transition-all placeholder:text-gray-400"
                  />
                  
                  {showDealerDrop && (
                    <>
                      <div
                        className="fixed inset-0 z-40"
                        onClick={() => setShowDealerDrop(false)}
                      />
                      <div className="absolute z-50 w-full mt-2 bg-white dark:bg-gray-900 rounded-xl shadow-2xl border border-gray-200 dark:border-gray-700 max-h-60 overflow-y-auto divide-y divide-gray-100 dark:divide-gray-800">
                        {filteredDealers.map(d => (
                          <div
                            key={d.id}
                            onMouseDown={(e) => { e.preventDefault(); setSelectedDealer(d); setShowDealerDrop(false); }}
                            className="px-4 py-3 hover:bg-blue-50 dark:hover:bg-gray-800 cursor-pointer transition-colors"
                          >
                            <p className="text-sm font-bold text-gray-900 dark:text-white">{d.party_name}</p>
                            {(d.phone || d.gstin) && (
                              <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">{d.phone} • {d.gstin}</p>
                            )}
                          </div>
                        ))}
                        <div
                          onMouseDown={(e) => {
                            e.preventDefault();
                            setIsPartyModalOpen(true);
                            setShowDealerDrop(false);
                          }}
                          className="px-4 py-3 hover:bg-blue-50 dark:hover:bg-gray-800 cursor-pointer flex items-center text-blue-600 dark:text-blue-400 font-bold text-sm"
                        >
                          <Plus className="w-4 h-4 mr-2" />
                          <span>Add New Party via GST...</span>
                        </div>
                      </div>
                    </>
                  )}
                </div>
              ) : (
                <div className="p-4 bg-blue-50/50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800/60 rounded-xl relative group">
                  <button onClick={() => setSelectedDealer(null)} className="absolute right-3 top-3 text-blue-400 hover:text-blue-600 dark:hover:text-blue-300 opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer">
                    <X className="w-4 h-4" />
                  </button>
                  <p className="text-base font-black text-blue-900 dark:text-blue-200">{selectedDealer.party_name}</p>
                  <p className="text-xs font-medium text-blue-700/70 dark:text-blue-400 mt-1 uppercase">{selectedDealer.phone} {selectedDealer.gstin ? `• GST: ${selectedDealer.gstin}` : ''}</p>
                  <p className="text-xs font-medium text-blue-700/70 dark:text-blue-400 mt-1 line-clamp-1">{selectedDealer.address}</p>
                </div>
              )}
            </div>
          </div>

          {/* Temporarily disabled: challan-only mode is enforced above. */}
          {/*
          <div className="bg-white dark:bg-gray-900/60 backdrop-blur-xl rounded-2xl shadow-xl shadow-gray-200/50 dark:shadow-none border border-gray-200 dark:border-gray-800 p-5">
            <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 uppercase tracking-wider mb-2.5">
              Dispatch Mode <span className="text-red-500">*</span>
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setDispatchMode('BILL_AND_CHALLAN')}
                className={`p-3.5 rounded-xl border text-left transition-all flex items-start gap-3 cursor-pointer ${
                  dispatchMode === 'BILL_AND_CHALLAN'
                    ? 'bg-purple-50 dark:bg-purple-950/40 border-purple-500 dark:border-purple-600 shadow-sm ring-1 ring-purple-500'
                    : 'bg-gray-50 dark:bg-gray-800/60 border-gray-200 dark:border-gray-700 hover:bg-gray-100 dark:hover:bg-gray-800'
                }`}
              >
                <div className={`p-2 rounded-lg ${dispatchMode === 'BILL_AND_CHALLAN' ? 'bg-purple-600 text-white' : 'bg-gray-200 dark:bg-gray-700 text-gray-600 dark:text-gray-300'}`}>
                  <Receipt className="w-4 h-4" />
                </div>
                <div>
                  <p className={`text-xs font-bold ${dispatchMode === 'BILL_AND_CHALLAN' ? 'text-purple-950 dark:text-purple-200' : 'text-gray-800 dark:text-gray-200'}`}>
                    Tax Invoice & Challan
                  </p>
                  <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-0.5 leading-tight">
                    Formal tax bill & financial ledger update
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setDispatchMode('CHALLAN_ONLY')}
                className={`p-3.5 rounded-xl border text-left transition-all flex items-start gap-3 cursor-pointer ${
                  dispatchMode === 'CHALLAN_ONLY'
                    ? 'bg-indigo-50 dark:bg-indigo-950/40 border-indigo-500 dark:border-indigo-600 shadow-sm ring-1 ring-indigo-500'
                    : 'bg-gray-50 dark:bg-gray-800/60 border-gray-200 dark:border-gray-700 hover:bg-gray-100 dark:hover:bg-gray-800'
                }`}
              >
                <div className={`p-2 rounded-lg ${dispatchMode === 'CHALLAN_ONLY' ? 'bg-indigo-600 text-white' : 'bg-gray-200 dark:bg-gray-700 text-gray-600 dark:text-gray-300'}`}>
                  <Truck className="w-4 h-4" />
                </div>
                <div>
                  <p className={`text-xs font-bold ${dispatchMode === 'CHALLAN_ONLY' ? 'text-indigo-950 dark:text-indigo-200' : 'text-gray-800 dark:text-gray-200'}`}>
                    Delivery Challan Only
                  </p>
                  <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-0.5 leading-tight">
                    Stock deducted, no tax bill or ledger impact
                  </p>
                </div>
              </button>
            </div>
          </div>
          */}

          {/* Transport & Ship To Box */}
          <div className="bg-white dark:bg-gray-900/60 backdrop-blur-xl rounded-2xl shadow-xl shadow-gray-200/50 dark:shadow-none border border-gray-200 dark:border-gray-800">
            <div className="p-5 border-b border-gray-100 dark:border-gray-800 bg-gray-50/50 dark:bg-gray-800/40 rounded-t-2xl">
              <h2 className="text-lg font-bold text-gray-900 dark:text-white flex items-center">
                <Truck className="w-5 h-5 mr-2 text-blue-600 dark:text-blue-400" />
                Transport & Shipping Details
              </h2>
            </div>
            <div className="p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">Vehicle Number (Optional)</label>
                  <input
                    type="text"
                    value={vehicleNumber}
                    onChange={e => setVehicleNumber(e.target.value.toUpperCase())}
                    placeholder="e.g. HR26DQ1234"
                    className="w-full px-4 py-2 bg-gray-50 dark:bg-gray-800/80 border border-gray-200 dark:border-gray-700 rounded-lg text-sm font-bold text-gray-900 dark:text-white uppercase focus:bg-white dark:focus:bg-gray-800 focus:ring-2 focus:ring-blue-500 outline-none transition-all placeholder:text-gray-400"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">E-Way Bill No. (Optional)</label>
                  <input
                    type="text"
                    value={ewayBillNumber}
                    maxLength={12}
                    onChange={e => {
                      const val = e.target.value.replace(/\D/g, '');
                      setEwayBillNumber(val);
                    }}
                    placeholder="12 Digit"
                    className={`w-full px-4 py-2 bg-gray-50 dark:bg-gray-800/80 border rounded-lg text-sm font-mono font-bold text-gray-900 dark:text-white focus:bg-white dark:focus:bg-gray-800 focus:ring-2 outline-none transition-all placeholder:text-gray-400 ${
                      ewayBillNumber.trim() && ewayBillNumber.trim().length !== 12
                        ? 'border-red-500 focus:ring-red-500 dark:border-red-500'
                        : 'border-gray-200 dark:border-gray-700 focus:ring-blue-500'
                    }`}
                  />
                  {ewayBillNumber.trim() && ewayBillNumber.trim().length !== 12 && (
                    <p className="text-[11px] font-bold text-red-500 mt-1">Must be exactly 12 numeric digits ({ewayBillNumber.trim().length}/12)</p>
                  )}
                </div>
              </div>

              <div className="pt-2 border-t border-gray-100 dark:border-gray-800">
                <div className="flex items-center justify-between mb-2">
                  <label className="block text-xs font-bold text-blue-600 dark:text-blue-400 uppercase tracking-wider">
                    Ship To <span className="text-red-500">*</span>
                  </label>
                  <button 
                    type="button" 
                    onClick={() => {
                      const sName = selectedDealer ? selectedDealer.party_name : '';
                      const sPhone = selectedDealer ? selectedDealer.phone : '';
                      const sAddress = selectedDealer ? selectedDealer.address : '';
                      setShipToName(sName || '');
                      setShipToMobile(sPhone || '');
                      setShipToAddress(sAddress || '');
                    }}
                    className="text-[10px] font-bold text-blue-500 hover:text-blue-700 dark:hover:text-blue-300 underline cursor-pointer"
                  >
                    Auto-fill from Bill To
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-3 mb-2">
                  <input
                    type="text"
                    value={shipToName}
                    onChange={e => setShipToName(e.target.value)}
                    placeholder="Ship To Name"
                    className="w-full px-3 py-2 bg-gray-50 dark:bg-gray-800/80 border border-gray-200 dark:border-gray-700 rounded-lg text-sm text-gray-900 dark:text-white focus:bg-white dark:focus:bg-gray-800 focus:ring-2 focus:ring-blue-500 outline-none placeholder:text-gray-400"
                  />
                  <input
                    type="text"
                    value={shipToMobile}
                    onChange={e => setShipToMobile(e.target.value)}
                    placeholder="Mobile No."
                    className="w-full px-3 py-2 bg-gray-50 dark:bg-gray-800/80 border border-gray-200 dark:border-gray-700 rounded-lg text-sm text-gray-900 dark:text-white focus:bg-white dark:focus:bg-gray-800 focus:ring-2 focus:ring-blue-500 outline-none placeholder:text-gray-400"
                  />
                </div>
                <textarea
                  value={shipToAddress}
                  onChange={e => setShipToAddress(e.target.value)}
                  placeholder="Full Delivery Address"
                  rows={2}
                  className="w-full px-3 py-2 mb-3 bg-gray-50 dark:bg-gray-800/80 border border-gray-200 dark:border-gray-700 rounded-lg text-sm text-gray-900 dark:text-white focus:bg-white dark:focus:bg-gray-800 focus:ring-2 focus:ring-blue-500 outline-none resize-none placeholder:text-gray-400"
                />
              </div>
              
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-bold text-gray-700 dark:text-gray-300">
                    Terms and Conditions
                  </label>
                  {companySettings?.terms_conditions && (
                    <button
                      type="button"
                      onClick={() => setNotes(companySettings.terms_conditions || '')}
                      className="text-[10px] font-bold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                    >
                      Reset to Default
                    </button>
                  )}
                </div>
                <textarea
                  value={notes}
                  onChange={e => setNotes(e.target.value)}
                  placeholder="Terms and conditions for this dispatch..."
                  rows={3}
                  className="w-full px-4 py-2 bg-gray-50 dark:bg-gray-800/80 border border-gray-200 dark:border-gray-700 rounded-lg text-sm text-gray-900 dark:text-white focus:bg-white dark:focus:bg-gray-800 focus:ring-2 focus:ring-blue-500 outline-none resize-none placeholder:text-gray-400"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Smart Cart & Checkout */}
        <div className="lg:col-span-7 flex flex-col space-y-6">
          <div className="relative z-20 bg-white dark:bg-gray-900/60 backdrop-blur-xl rounded-2xl shadow-xl shadow-gray-200/50 dark:shadow-none border border-gray-200 dark:border-gray-800 flex flex-col flex-1">
            <div className="p-5 border-b border-gray-100 dark:border-gray-800 bg-gray-50/50 dark:bg-gray-800/40 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <h2 className="text-lg font-bold text-gray-900 dark:text-white flex items-center shrink-0">
                <Package className="w-5 h-5 mr-2 text-blue-600 dark:text-blue-400" />
                Items to Dispatch
              </h2>
              
              <div className="relative flex-1 max-w-sm">
                <div className="absolute left-3 top-1/2 -translate-y-1/2 flex items-center justify-center pointer-events-none">
                  {shadeLoading ? (
                    <Loader2 className="w-4 h-4 text-blue-600 dark:text-blue-400 animate-spin" />
                  ) : (
                    <Search className="w-4 h-4 text-gray-400" />
                  )}
                </div>
                <input
                  ref={shadeSearchRef}
                  type="text"
                  placeholder="Scan or search shade code..."
                  value={shadeSearch}
                  onChange={(e) => setShadeSearch(e.target.value)}
                  className="w-full pl-10 pr-4 py-2 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl text-sm font-bold text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 outline-none placeholder:text-gray-400"
                />
                
                {/* Search Dropdown */}
                {shadeResults.length > 0 && (
                  <>
                    <div
                      className="fixed inset-0 z-40"
                      onClick={() => setShadeResults([])}
                    />
                    <div className="absolute right-0 top-full mt-2 w-[350px] bg-white dark:bg-gray-900 rounded-xl shadow-2xl border border-gray-200 dark:border-gray-700 max-h-80 overflow-y-auto z-50 divide-y divide-gray-100 dark:divide-gray-800">
                      {shadeResults.map((shade, idx) => (
                        <div key={idx} className="p-3 hover:bg-blue-50 dark:hover:bg-gray-800/80 transition-colors">
                          <div className="flex justify-between items-center mb-2">
                            <p className="text-sm font-black text-gray-900 dark:text-white">
                              {shade.shade_code === 'COMMON' ? 'Group Accessories' : shade.shade_code}
                            </p>
                            <span className="text-[10px] font-bold px-2 py-0.5 bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 rounded-full">{shade.group_name}</span>
                          </div>
                          <div className="space-y-1.5">
                            {shade.available_types.map((typeObj: any, tidx: number) => (
                              <button
                                key={tidx}
                                onClick={() => addLineItem(shade, typeObj)}
                                className="w-full flex items-center justify-between px-3 py-1.5 bg-white dark:bg-gray-800/90 border border-gray-200 dark:border-gray-700 rounded-lg hover:border-blue-400 dark:hover:border-blue-500 hover:shadow-sm transition-all group cursor-pointer"
                              >
                                <div className="flex flex-col text-left">
                                  <span className="text-xs font-bold text-gray-700 dark:text-gray-300 group-hover:text-blue-600 dark:group-hover:text-blue-400">
                                    + {typeObj.item_category === 'Accessory' && typeObj.accessory_name ? typeObj.accessory_name : typeObj.item_category}
                                  </span>
                                  <span className="text-[10px] text-gray-400">
                                    ₹{typeObj.default_price} • {typeObj.default_gst}% GST
                                    {typeObj.pcs_per_box > 1 ? ` • 1 Box = ${typeObj.pcs_per_box} pcs` : ''}
                                  </span>
                                </div>
                                <span className="text-xs font-black text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60 px-2 py-1 rounded-md">
                                  {typeObj.total_pcs} IN STOCK
                                </span>
                              </button>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </div>
            </div>

            <div className="flex-1 p-4 bg-gray-50/30 dark:bg-gray-900/30">
              <AnimatePresence>
                {lineItems.length === 0 ? (
                  <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="h-full flex flex-col items-center justify-center text-gray-400 dark:text-gray-500 py-12">
                    <Package className="w-12 h-12 mb-3 opacity-20" />
                    <p className="text-sm font-medium">Cart is empty. Search items above to begin.</p>
                  </motion.div>
                ) : (
                  <div className="space-y-4">
                    {lineItems.map((item, idx) => (
                      <motion.div
                        key={`${item.shade_code}_${item.item_category}_${item.accessory_name}`}
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.95 }}
                        className="bg-white dark:bg-gray-800/60 border border-gray-200 dark:border-gray-700 p-4 rounded-xl shadow-sm relative group"
                      >
                        <button
                          onClick={() => removeItem(idx)}
                          className="absolute -top-2 -right-2 bg-red-100 dark:bg-red-950/80 text-red-600 dark:text-red-400 p-1.5 rounded-full opacity-0 group-hover:opacity-100 transition-opacity hover:bg-red-500 hover:text-white border border-red-200 dark:border-red-800 cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                        
                        <div className="flex justify-between items-start mb-2.5">
                          <div>
                            <div className="flex items-center gap-2 flex-wrap">
                              <p className="text-sm font-black text-gray-900 dark:text-white">
                                {item.shade_code} <span className="text-gray-400 font-medium ml-1 text-xs">{item.group_name}</span>
                              </p>
                              {/* Mobile HSN badge when already present */}
                              {item.hsn_sac?.trim() ? (
                                <button
                                  type="button"
                                  onClick={() => setEditingHsn(prev => ({ ...prev, [idx]: !prev[idx] }))}
                                  className="sm:hidden text-[10px] font-mono font-bold text-gray-600 dark:text-gray-300 bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 px-1.5 py-0.5 rounded border border-gray-200 dark:border-gray-700 cursor-pointer"
                                  title="Tap to edit HSN"
                                >
                                  HSN: {item.hsn_sac}
                                </button>
                              ) : null}
                            </div>
                            <p className="text-xs font-bold text-blue-600 dark:text-blue-400">
                              {item.item_category === 'Accessory' && item.accessory_name ? item.accessory_name : item.item_category}
                            </p>
                          </div>
                          <div className="text-right">
                            <span className="text-[10px] font-bold px-2 py-0.5 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 rounded-md border border-emerald-200 dark:border-emerald-800/60">
                              Stock: {item.available_pcs}
                            </span>
                          </div>
                        </div>

                        <div className="grid grid-cols-12 gap-2">
                          {/* Desktop HSN Input: hidden on mobile */}
                          <div className="hidden sm:block sm:col-span-3">
                            <label className="block text-[10px] font-bold text-gray-500 dark:text-gray-400 mb-1 uppercase tracking-wider">HSN/SAC</label>
                            <input
                              type="text"
                              value={item.hsn_sac || ''}
                              onChange={e => updateItem(idx, 'hsn_sac', e.target.value)}
                              className="w-full px-2 py-1.5 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg text-xs font-bold text-gray-900 dark:text-white outline-none focus:ring-2 focus:ring-blue-500"
                            />
                          </div>

                          {/* Qty: col-span-3 on mobile, col-span-2 on desktop */}
                          <div className="col-span-3 sm:col-span-2">
                            <label className="block text-[10px] font-bold text-gray-500 dark:text-gray-400 mb-1 uppercase tracking-wider">Qty</label>
                            <input
                              type="number"
                              min={1}
                              max={item.available_pcs}
                              value={item.quantity === 0 ? '' : item.quantity}
                              onKeyDown={(e) => {
                                if (e.key === '-' || e.key === '+' || e.key === 'e' || e.key === 'E') {
                                  e.preventDefault();
                                }
                              }}
                              onChange={e => {
                                const raw = e.target.value;
                                if (raw === '') {
                                  updateItem(idx, 'quantity', 0);
                                  return;
                                }
                                const val = parseInt(raw, 10);
                                updateItem(idx, 'quantity', isNaN(val) ? 0 : Math.max(0, val));
                              }}
                              className={`w-full px-2 py-1.5 bg-gray-50 dark:bg-gray-800 border rounded-lg text-sm font-bold outline-none text-center ${item.quantity <= 0 || item.quantity > item.available_pcs ? 'border-red-400 text-red-600 focus:ring-red-500' : 'border-gray-200 dark:border-gray-700 text-gray-900 dark:text-white focus:ring-blue-500'}`}
                            />
                          </div>

                          {/* Unit: col-span-2 on mobile and desktop */}
                          <div className="col-span-2 sm:col-span-2">
                            <label className="block text-[10px] font-bold text-gray-500 dark:text-gray-400 mb-1 uppercase tracking-wider">Unit</label>
                            <UnitDropdown
                              value={item.unit || 'pcs'}
                              onChange={val => updateItem(idx, 'unit', val)}
                            />
                          </div>

                          {/* Rate: col-span-3 on mobile, col-span-2 on desktop */}
                          <div className="col-span-3 sm:col-span-2">
                            <label className="block text-[10px] font-bold text-gray-500 dark:text-gray-400 mb-1 uppercase tracking-wider">Rate (₹)</label>
                            <input
                              type="number"
                              min={0}
                              step="any"
                              value={item.price_per_unit === 0 ? '' : item.price_per_unit}
                              onKeyDown={(e) => {
                                if (e.key === '-' || e.key === '+' || e.key === 'e' || e.key === 'E') {
                                  e.preventDefault();
                                }
                              }}
                              onChange={e => {
                                const raw = e.target.value;
                                if (raw === '') {
                                  updateItem(idx, 'price_per_unit', 0);
                                  return;
                                }
                                const val = parseFloat(raw);
                                updateItem(idx, 'price_per_unit', isNaN(val) ? 0 : Math.max(0, val));
                              }}
                              className="w-full px-2 py-1.5 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg text-sm font-bold text-gray-900 dark:text-white text-center outline-none focus:ring-2 focus:ring-blue-500"
                            />
                          </div>

                          {/* Tax %: col-span-2 on mobile, col-span-1 on desktop */}
                          <div className="col-span-2 sm:col-span-1">
                            <label className="block text-[10px] font-bold text-gray-500 dark:text-gray-400 mb-1 uppercase tracking-wider">Tax %</label>
                            <TaxDropdown
                              value={item.gst_rate ?? 18}
                              onChange={(val) => updateItem(idx, 'gst_rate', val)}
                            />
                          </div>

                          {/* Total: col-span-2 on mobile and desktop */}
                          <div className="col-span-2 sm:col-span-2 flex flex-col justify-end">
                            <span className="text-[10px] text-gray-400 text-right">Total</span>
                            <p className="text-xs font-black text-gray-900 dark:text-white text-right truncate pb-1.5 font-mono">
                              ₹{(item.total_amount || 0).toFixed(2)}
                            </p>
                          </div>
                        </div>

                        {/* Mobile HSN Missing Alert / Inline Editor */}
                        <div className="sm:hidden mt-2">
                          {!item.hsn_sac?.trim() ? (
                            !editingHsn[idx] ? (
                              <button
                                type="button"
                                onClick={() => setEditingHsn(prev => ({ ...prev, [idx]: true }))}
                                className="text-[11px] font-bold text-amber-600 dark:text-amber-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
                              >
                                <span>⚠️ HSN code missing</span>
                                <span className="text-[10px] text-gray-400 font-normal">(tap to enter)</span>
                              </button>
                            ) : (
                              <div className="flex items-center gap-2 pt-1 p-2 bg-amber-50/70 dark:bg-amber-950/40 rounded-lg border border-amber-200 dark:border-amber-800/60">
                                <label className="text-[10px] font-bold uppercase tracking-wider text-amber-900 dark:text-amber-300 shrink-0">HSN/SAC:</label>
                                <input
                                  type="text"
                                  autoFocus
                                  value={item.hsn_sac || ''}
                                  onChange={e => updateItem(idx, 'hsn_sac', e.target.value)}
                                  placeholder="Enter HSN code..."
                                  className="flex-1 px-2.5 py-1 text-xs font-mono font-bold bg-white dark:bg-gray-800 border border-blue-500 rounded-md focus:ring-1 focus:ring-blue-500 outline-none text-gray-900 dark:text-white"
                                />
                                <button
                                  type="button"
                                  onClick={() => setEditingHsn(prev => ({ ...prev, [idx]: false }))}
                                  className="text-xs font-bold text-blue-600 dark:text-blue-400 px-2.5 py-1 bg-white dark:bg-gray-800 border border-blue-300 dark:border-blue-700 rounded-md cursor-pointer shrink-0"
                                >
                                  Save
                                </button>
                              </div>
                            )
                          ) : editingHsn[idx] ? (
                            <div className="flex items-center gap-2 pt-1 p-2 bg-blue-50/70 dark:bg-blue-950/40 rounded-lg border border-blue-200 dark:border-blue-800/60">
                              <label className="text-[10px] font-bold uppercase tracking-wider text-blue-900 dark:text-blue-300 shrink-0">Edit HSN:</label>
                              <input
                                type="text"
                                autoFocus
                                value={item.hsn_sac || ''}
                                onChange={e => updateItem(idx, 'hsn_sac', e.target.value)}
                                placeholder="Enter HSN code..."
                                className="flex-1 px-2.5 py-1 text-xs font-mono font-bold bg-white dark:bg-gray-800 border border-blue-500 rounded-md focus:ring-1 focus:ring-blue-500 outline-none text-gray-900 dark:text-white"
                              />
                              <button
                                type="button"
                                onClick={() => setEditingHsn(prev => ({ ...prev, [idx]: false }))}
                                className="text-xs font-bold text-blue-600 dark:text-blue-400 px-2.5 py-1 bg-white dark:bg-gray-800 border border-blue-300 dark:border-blue-700 rounded-md cursor-pointer shrink-0"
                              >
                                Save
                              </button>
                            </div>
                          ) : null}
                        </div>

                        {item.quantity > item.available_pcs && (
                          <p className="text-[10px] font-bold text-red-500 mt-2 text-right">⚠️ Exceeds available stock!</p>
                        )}
                      </motion.div>
                    ))}

                    {/* Mobile Bottom Add Item Card (avoids scrolling back up when list grows) */}
                    <div className="block lg:hidden pt-1">
                      {!isBottomSearchOpen ? (
                        <button
                          type="button"
                          onClick={() => {
                            setIsBottomSearchOpen(true);
                            setTimeout(() => bottomSearchRef.current?.focus(), 60);
                          }}
                          className="w-full flex items-center justify-center gap-2 py-3.5 px-4 rounded-xl border-2 border-dashed border-blue-300 dark:border-blue-700/70 bg-blue-50/50 dark:bg-blue-950/20 text-blue-600 dark:text-blue-400 text-xs font-bold hover:bg-blue-50 dark:hover:bg-blue-950/40 active:scale-[0.99] transition-all cursor-pointer"
                        >
                          <Plus className="w-4 h-4" />
                          <span>Add Item</span>
                        </button>
                      ) : (
                        <div className="bg-white dark:bg-gray-800/90 border-2 border-blue-500/60 dark:border-blue-500/50 rounded-xl p-3 shadow-md space-y-2.5">
                          <div className="flex items-center gap-2">
                            <div className="relative flex-1">
                              <div className="absolute left-3 top-1/2 -translate-y-1/2 flex items-center justify-center pointer-events-none">
                                {bottomShadeLoading ? (
                                  <Loader2 className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 animate-spin" />
                                ) : (
                                  <Search className="w-3.5 h-3.5 text-gray-400" />
                                )}
                              </div>
                              <input
                                ref={bottomSearchRef}
                                type="text"
                                placeholder="Scan or search shade code..."
                                value={bottomShadeSearch}
                                onChange={(e) => setBottomShadeSearch(e.target.value)}
                                className="w-full pl-8 pr-7 py-2 bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-lg text-xs font-bold text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 outline-none placeholder:text-gray-400"
                              />
                              {bottomShadeSearch && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setBottomShadeSearch('');
                                    setBottomShadeResults([]);
                                  }}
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
                                setBottomShadeResults([]);
                              }}
                              className="p-2 text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 bg-gray-100 dark:bg-gray-900 rounded-lg cursor-pointer shrink-0"
                              title="Close search"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>

                          {bottomShadeSearch.trim().length >= 2 && (
                            <div className="max-h-56 overflow-y-auto divide-y divide-gray-100 dark:divide-gray-700/60 border border-gray-100 dark:border-gray-700/60 rounded-lg bg-gray-50/50 dark:bg-gray-900/50">
                              {!bottomShadeLoading && bottomShadeResults.length === 0 ? (
                                <div className="p-3 text-center text-xs text-gray-400">
                                  No shade found matching &quot;{bottomShadeSearch}&quot;.
                                </div>
                              ) : (
                                bottomShadeResults.map((shade, sidx) => (
                                  <div key={sidx} className="p-2.5">
                                    <div className="flex justify-between items-center mb-1.5">
                                      <p className="text-xs font-black text-gray-900 dark:text-white">
                                        {shade.shade_code === 'COMMON' ? 'Group Accessories' : shade.shade_code}
                                      </p>
                                      <span className="text-[10px] font-bold px-2 py-0.5 bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 rounded-full">
                                        {shade.group_name}
                                      </span>
                                    </div>
                                    <div className="space-y-1">
                                      {shade.available_types.map((typeObj: any, tidx: number) => (
                                        <button
                                          key={tidx}
                                          type="button"
                                          onClick={() => addLineItem(shade, typeObj, 'bottom')}
                                          className="w-full flex items-center justify-between px-2.5 py-2 bg-white dark:bg-gray-800 border border-gray-200/80 dark:border-gray-700 rounded-lg hover:border-blue-400 text-left cursor-pointer"
                                        >
                                          <div className="min-w-0 pr-2">
                                            <span className="text-xs font-bold text-gray-800 dark:text-gray-200 block truncate">
                                              + {typeObj.item_category === 'Accessory' && typeObj.accessory_name ? typeObj.accessory_name : typeObj.item_category}
                                            </span>
                                            <span className="text-[10px] text-gray-400 block">
                                              ₹{typeObj.default_price} • {typeObj.default_gst}% GST
                                              {typeObj.pcs_per_box > 1 ? ` • 1 Box = ${typeObj.pcs_per_box} pcs` : ''}
                                            </span>
                                          </div>
                                          <span className="text-[10px] font-black text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60 px-2 py-1 rounded-md shrink-0">
                                            {typeObj.total_pcs} IN STOCK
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
                )}
              </AnimatePresence>
            </div>

            {/* Bottom Calculation & Action Bar */}
            <div className="p-4 bg-white dark:bg-gray-900 border-t border-gray-100 dark:border-gray-800">
              {/* Inter-state vs Intra-state Toggle (Only shown when billing invoice) */}
              {isBillingEnabled ? (
                <div className="mb-2.5 p-2 bg-gray-50 dark:bg-gray-800/60 rounded-xl border border-gray-200/80 dark:border-gray-700 flex items-center justify-between">
                  <span className="text-xs font-bold text-gray-700 dark:text-gray-300 flex items-center">
                    <MapPin className="w-3.5 h-3.5 mr-1 text-blue-600 dark:text-blue-400" />
                    Tax Supply Type:
                  </span>
                  <div className="flex bg-gray-200/80 dark:bg-gray-800 p-0.5 rounded-lg text-xs font-bold">
                    <button
                      type="button"
                      onClick={() => setIsInterState(false)}
                      className={`px-3 py-1 rounded-md transition-all cursor-pointer ${
                        !isInterState
                          ? 'bg-white dark:bg-gray-900 text-blue-600 dark:text-blue-400 shadow-sm'
                          : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white'
                      }`}
                    >
                      Intra-State
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsInterState(true)}
                      className={`px-3 py-1 rounded-md transition-all cursor-pointer ${
                        isInterState
                          ? 'bg-blue-600 text-white shadow-sm'
                          : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white'
                      }`}
                    >
                      Inter-State
                    </button>
                  </div>
                </div>
              ) : (
                <div className="mb-2 py-1 px-2.5 bg-gray-50 dark:bg-gray-800/50 rounded-lg border border-gray-200/70 dark:border-gray-700/60 flex items-center justify-between text-[11px]">
                  <span className="font-semibold text-gray-500 dark:text-gray-400 flex items-center">
                    <Truck className="w-3 h-3 mr-1.5 text-blue-600 dark:text-blue-400" />
                    Challan-Only Mode
                  </span>
                  <span className="text-[10px] text-gray-400 font-medium">
                    No Tax Invoice
                  </span>
                </div>
              )}

              {/* Compact Calculation Box */}
              <div className="mb-3 p-3 rounded-xl bg-gray-50/70 dark:bg-gray-800/40 border border-gray-200/80 dark:border-gray-700/80 space-y-2">
                <div className="flex justify-between items-center text-xs text-gray-600 dark:text-gray-300">
                  <span className="font-bold flex items-center">
                    <Receipt className="w-3.5 h-3.5 mr-1.5 text-blue-600 dark:text-blue-400" />
                    Taxable Subtotal
                  </span>
                  <span className="font-mono font-bold text-gray-900 dark:text-white">
                    ₹{totalTaxableValue.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </span>
                </div>

                {roundOff !== 0 && (
                  <div className="flex justify-between items-center text-[11px] text-gray-400">
                    <span>Round Off</span>
                    <span className="font-mono">
                      {roundOff > 0 ? `+ ₹${roundOff.toFixed(2)}` : `- ₹${Math.abs(roundOff).toFixed(2)}`}
                    </span>
                  </div>
                )}

                <div className="pt-2 border-t border-gray-200/80 dark:border-gray-700 flex justify-between items-center">
                  <span className="text-xs font-black uppercase tracking-wider text-gray-900 dark:text-white">
                    Grand Total
                  </span>
                  <span className="text-xl font-black text-blue-600 dark:text-blue-400 tracking-tight font-mono">
                    ₹{grandTotal.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </span>
                </div>
              </div>
              
              <button
                type="button"
                onClick={handleCheckout}
                disabled={isPending}
                className="w-full py-3.5 px-4 text-white text-base font-black rounded-xl shadow-md flex items-center justify-between transition-all active:scale-[0.98] cursor-pointer bg-blue-600 hover:bg-blue-700 shadow-blue-500/25 disabled:opacity-40"
              >
                {isPending ? (
                  <div className="w-full flex items-center justify-center text-white font-black">
                    <Loader2 className="w-5 h-5 animate-spin mr-2 text-white" />
                    <span>Processing Dispatch...</span>
                  </div>
                ) : (
                  <>
                    {/* Visual Company Logo Badge */}
                    <div className="flex items-center gap-2 bg-black/30 border border-white/20 px-2.5 py-1 rounded-lg text-white">
                      {selectedCompany?.logo_url ? (
                        <img
                          src={selectedCompany.logo_url}
                          alt=""
                          className="w-5 h-5 object-contain rounded bg-white p-0.5 shrink-0"
                          onError={(e) => {
                            (e.target as HTMLElement).style.display = 'none';
                          }}
                        />
                      ) : (
                        <Building2 className="w-4 h-4 text-blue-200 shrink-0" />
                      )}
                      <span className="text-xs font-bold uppercase text-white tracking-wide truncate max-w-[150px]">
                        {selectedCompany ? selectedCompany.company_name : 'Default Entity'}
                      </span>
                    </div>

                    <div className="flex items-center font-black text-white text-sm sm:text-base gap-2">
                      {isEwayBillMandatory ? (
                        <span>Proceed to E-Way Bill 🚀</span>
                      ) : dispatchMode === 'CHALLAN_ONLY' ? (
                        <>
                          <span>Generate Challan</span> <Truck className="w-5 h-5 text-white" />
                        </>
                      ) : (
                        <>
                          <span>Generate Bill & Challan</span> <Receipt className="w-5 h-5 text-white" />
                        </>
                      )}
                    </div>
                  </>
                )}
              </button>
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
            className="fixed bottom-6 inset-x-4 mx-auto max-w-md sm:max-w-lg z-50 px-4 py-3.5 rounded-2xl bg-gray-950/95 dark:bg-gray-900/95 text-white backdrop-blur-xl border border-indigo-500/60 shadow-2xl shadow-black/90 flex items-center justify-between gap-3 text-xs sm:text-sm font-bold"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <AlertCircle className="w-5 h-5 text-amber-400 shrink-0" />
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
          if (newParty.address) {
            setShipToName(newParty.party_name);
            setShipToMobile(newParty.phone || '');
            setShipToAddress(newParty.address);
          }
        }}
      />

      {/* E-Way Bill Mandatory Modal */}
      <EwayBillModal
        isOpen={isEwayModalOpen}
        onClose={() => setIsEwayModalOpen(false)}
        onSubmit={(ewayData) => {
          setVehicleNumber(ewayData.vehicle_number);
          if (ewayData.transporter_name) setTransporterName(ewayData.transporter_name);
          if (ewayData.distance_km) setDistanceKm(ewayData.distance_km);
          if (ewayData.eway_bill_number) setEwayBillNumber(ewayData.eway_bill_number);
          setIsEwayModalOpen(false);
          executeDispatch(ewayData);
        }}
        grandTotal={grandTotal}
        isInterState={isInterState}
        initialVehicleNumber={vehicleNumber}
        initialTransporterName={transporterName}
        initialEwayBillNumber={ewayBillNumber}
        isSubmitting={isPending}
      />

      {/* Challan Visibility Settings Modal */}
      <CompanyDisplaySettingsModal
        isOpen={isChallanVisibilityModalOpen}
        onClose={() => setIsChallanVisibilityModalOpen(false)}
        docType="challan"
        config={challanVisibility}
        onChange={setChallanVisibility}
        companies={companies}
        selectedCompanyId={selectedCompany?.id}
        onSelectCompany={(c) => {
          setSelectedCompany(c);
          setCompanySettings(c);
          localStorage.setItem('last_selected_company_id_challan', c.id.toString());
          if (c.terms_conditions) setNotes(c.terms_conditions);
        }}
      />

      <CompanyRequiredModal
        isOpen={isCompanyMissingModalOpen}
        onClose={() => setIsCompanyMissingModalOpen(false)}
        userRole={userRole}
        contextLabel="a Delivery Challan"
      />
    </div>
  );
}

export default function OutwardClient() {
  return <V2OutwardContent />;
}


