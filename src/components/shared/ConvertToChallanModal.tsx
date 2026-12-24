'use client';

import React, { useState, useEffect, useMemo, useTransition } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Truck,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  Trash2,
  Search,
  X,
  ChevronDown,
  ChevronUp,
  FileText,
  ExternalLink,
  Loader2,
  Building2,
  MapPin,
  Car,
  Package,
  Plus,
  ArrowRight,
  Phone,
  Info,
  Edit2
} from 'lucide-react';
import {
  checkEstimateStockAvailability,
  convertEstimateToChallan,
  type EstimateItem,
  type EstimateItemStockStatus
} from '@/app/actions/estimates';
import { searchShades } from '@/app/actions/outward';
import { getActiveCompanies } from '@/app/actions/settings';
import { getUserRole } from '@/app/actions/auth';
import CompanyRequiredModal from '@/components/shared/CompanyRequiredModal';
import {
  loadCompanyVisibility,
  type CompanyVisibilityConfig,
  DEFAULT_COMPANY_VISIBILITY
} from '@/types/companyVisibility';
import type { CompanySettings } from '@/types/erp';

export interface ConvertToChallanModalProps {
  isOpen: boolean;
  onClose: () => void;
  estimate: {
    id: string;
    estimate_no: string;
    party_id: string;
    items: EstimateItem[];
    notes?: string | null;
    business_parties?: {
      id: string;
      party_name: string;
      phone?: string | null;
      gstin?: string | null;
      address?: string | null;
      state?: string | null;
    } | null;
    party_name?: string;
    party_phone?: string;
    party_address?: string;
    party_gstin?: string;
    party_state?: string;
  };
  onSuccess?: (challanId: string, challanNumber: number) => void;
}

export default function ConvertToChallanModal({
  isOpen,
  onClose,
  estimate,
  onSuccess
}: ConvertToChallanModalProps) {
  // ── Form State ───────────────────────────────────────────────
  const [vehicleNumber, setVehicleNumber] = useState('');
  const [shipToName, setShipToName] = useState('');
  const [shipToMobile, setShipToMobile] = useState('');
  const [shipToAddress, setShipToAddress] = useState('');
  const [transporterName, setTransporterName] = useState('');
  const [distanceKm, setDistanceKm] = useState<number | ''>('');
  const [ewayBillNo, setEwayBillNo] = useState('');
  const [showOptionalFields, setShowOptionalFields] = useState(false);

  // ── Company Settings ─────────────────────────────────────────
  const [companies, setCompanies] = useState<CompanySettings[]>([]);
  const [selectedCompany, setSelectedCompany] = useState<CompanySettings | null>(null);
  const [challanVisibility, setChallanVisibility] = useState<CompanyVisibilityConfig>(DEFAULT_COMPANY_VISIBILITY);

  // ── Stock Items State ────────────────────────────────────────
  const [itemsStatus, setItemsStatus] = useState<EstimateItemStockStatus[]>([]);
  const [isStockChecking, setIsStockChecking] = useState(true);
  const [editingItems, setEditingItems] = useState<{ [key: number]: boolean }>({});

  // ── Add New Item From Godown State ───────────────────────────
  const [isAddingItem, setIsAddingItem] = useState(false);
  const [addSearchQuery, setAddSearchQuery] = useState('');
  const [addSearchResults, setAddSearchResults] = useState<any[]>([]);
  const [isSearchingAdd, setIsSearchingAdd] = useState(false);

  // ── Submission State ─────────────────────────────────────────
  const [isPending, startTransition] = useTransition();
  const [globalError, setGlobalError] = useState<string | null>(null);
  const [createdChallan, setCreatedChallan] = useState<{
    id: string;
    number: number;
  } | null>(null);
  const [userRole, setUserRole] = useState<string | null>(null);
  const [companiesLoaded, setCompaniesLoaded] = useState(false);
  const [isCompanyMissingModalOpen, setIsCompanyMissingModalOpen] = useState(false);

  // Initialize data on modal open
  useEffect(() => {
    if (!isOpen || !estimate) return;

    setGlobalError(null);
    setCreatedChallan(null);
    setIsAddingItem(false);
    setAddSearchQuery('');
    setAddSearchResults([]);
    setEditingItems({});

    // Load Company & Defaults (Ensure logo is enabled by default)
    const storedVis = loadCompanyVisibility('challan');
    setChallanVisibility({
      ...DEFAULT_COMPANY_VISIBILITY,
      ...storedVis,
      showLogo: true,
    });
    getUserRole().then(setUserRole).catch(() => setUserRole(null));
    getActiveCompanies().then((comps) => {
      setCompanies(comps);
      setCompaniesLoaded(true);
      const active = comps.find((c) => c.is_active !== false);
      if (active) {
        setSelectedCompany(active);
      } else {
        setIsCompanyMissingModalOpen(true);
      }
    }).catch((err) => {
      console.error(err);
      setCompaniesLoaded(true);
    });

    // Pre-fill party / ship-to info
    const partyName = estimate.business_parties?.party_name || estimate.party_name || '';
    const partyPhone = estimate.business_parties?.phone || estimate.party_phone || '';
    const partyAddr = estimate.business_parties?.address || estimate.party_address || '';

    setShipToName(partyName);
    setShipToMobile(partyPhone);
    setShipToAddress(partyAddr);
    setVehicleNumber('');
    setTransporterName('');
    setDistanceKm('');
    setEwayBillNo('');

    // Check Live Stock
    setIsStockChecking(true);
    checkEstimateStockAvailability(estimate.items || [])
      .then((res) => {
        setItemsStatus(res);
      })
      .catch((err) => {
        console.error('Failed to verify live stock for estimate items:', err);
        setGlobalError('Unable to check inventory stock. Please try again.');
      })
      .finally(() => {
        setIsStockChecking(false);
      });
  }, [isOpen, estimate]);

  // Live shade search for adding new items
  useEffect(() => {
    const q = addSearchQuery.trim();
    if (!q || q.length < 2) {
      setAddSearchResults([]);
      setIsSearchingAdd(false);
      return;
    }

    setIsSearchingAdd(true);
    const timer = setTimeout(async () => {
      try {
        const results = await searchShades(q);
        setAddSearchResults(results);
      } catch (err) {
        console.error('Failed to search shades:', err);
      } finally {
        setIsSearchingAdd(false);
      }
    }, 250);

    return () => clearTimeout(timer);
  }, [addSearchQuery]);

  // ── Item Manipulation Handlers ──────────────────────────────
  const handleRemoveItem = (index: number) => {
    setItemsStatus((prev) => prev.filter((_, idx) => idx !== index));
    setEditingItems((prev) => {
      const copy = { ...prev };
      delete copy[index];
      return copy;
    });
  };

  const toggleEditItem = (index: number) => {
    setEditingItems((prev) => ({
      ...prev,
      [index]: !prev[index]
    }));
  };

  const handleQuantityChange = (index: number, newQty: number) => {
    const qty = Math.max(1, newQty || 1);
    setItemsStatus((prev) => {
      const copy = [...prev];
      const item = { ...copy[index] };
      item.requested_qty = qty;
      item.total_amount = qty * item.price_per_unit;
      item.is_sufficient = item.is_stock_item ? (item.available_pcs >= qty) : false;
      copy[index] = item;
      return copy;
    });
  };

  const handlePriceChange = (index: number, newPrice: number) => {
    const price = Math.max(0, newPrice || 0);
    setItemsStatus((prev) => {
      const copy = [...prev];
      const item = { ...copy[index] };
      item.price_per_unit = price;
      item.total_amount = item.requested_qty * price;
      copy[index] = item;
      return copy;
    });
  };

  const handleUnitChange = (index: number, newUnit: string) => {
    setItemsStatus((prev) => {
      const copy = [...prev];
      const item = { ...copy[index] };
      item.unit = newUnit.toUpperCase();
      copy[index] = item;
      return copy;
    });
  };

  const handleAddNewItem = (shade: any, typeItem: any) => {
    const itemName = `${shade.shade_code} - ${typeItem.item_category}${typeItem.accessory_name ? ` (${typeItem.accessory_name})` : ''}`;
    const avail = typeItem.total_pcs || 0;
    const rate = typeItem.default_price || 0;
    const gst = typeItem.default_gst ?? 18;

    const newItem: EstimateItemStockStatus = {
      index: itemsStatus.length,
      name: itemName,
      group_name: shade.group_name,
      shade_code: shade.shade_code,
      item_category: typeItem.item_category,
      accessory_name: typeItem.accessory_name || null,
      stock_id: typeItem.id,
      requested_qty: 1,
      available_pcs: avail,
      is_stock_item: true,
      is_sufficient: avail >= 1,
      unit: typeItem.unit || 'PCS',
      price_per_unit: rate,
      gst_rate: gst,
      total_amount: rate,
      hsn_sac: typeItem.hsn_code || typeItem.default_hsn || '',
    };

    setItemsStatus((prev) => [...prev, newItem]);
    setIsAddingItem(false);
    setAddSearchQuery('');
    setAddSearchResults([]);
  };

  // ── Validation Calculation ──────────────────────────────────
  const validationSummary = useMemo(() => {
    const hasItems = itemsStatus.length > 0;
    const customItems = itemsStatus.filter((i) => !i.is_stock_item);
    const customItemsCount = customItems.length;
    const shortageItems = itemsStatus.filter((i) => i.is_stock_item && !i.is_sufficient);
    const hasShortage = shortageItems.length > 0;
    const isShipToMissing = !shipToName.trim() || !shipToAddress.trim() || !shipToMobile.trim();

    const canSubmit = hasItems && customItemsCount === 0 && !hasShortage && !isShipToMissing;
    const totalQty = itemsStatus.reduce((sum, i) => sum + i.requested_qty, 0);

    return {
      hasItems,
      customItems,
      customItemsCount,
      shortageItems,
      hasShortage,
      isShipToMissing,
      canSubmit,
      totalQty,
    };
  }, [itemsStatus, shipToName, shipToAddress, shipToMobile]);

  // ── Handle Final Conversion ─────────────────────────────────
  const handleConfirmConvert = () => {
    const activeComps = companies.filter((c) => c.is_active !== false);
    if (companiesLoaded && activeComps.length === 0) {
      setIsCompanyMissingModalOpen(true);
      return;
    }
    if (!validationSummary.canSubmit) {
      if (validationSummary.customItemsCount > 0) {
        setGlobalError(`Please remove unlinked custom items before dispatching.`);
      } else if (validationSummary.hasShortage) {
        const itemNames = validationSummary.shortageItems.map((i) => i.shade_code || i.name).join(', ');
        setGlobalError(`Insufficient inventory stock for: ${itemNames}. Please adjust requested quantities.`);
      } else if (validationSummary.isShipToMissing) {
        setGlobalError('Please provide complete recipient details (Recipient Name, Mobile, and Delivery Address).');
      }
      return;
    }

    setGlobalError(null);
    startTransition(async () => {
      try {
        const payloadItems = itemsStatus.map((item) => ({
          group_name: item.group_name!,
          shade_code: item.shade_code!,
          item_category: item.item_category!,
          accessory_name: item.accessory_name || null,
          quantity: item.requested_qty,
          unit: item.unit || 'pcs',
          price_per_unit: item.price_per_unit,
          gst_rate: item.gst_rate,
          total_amount: item.total_amount,
          hsn_sac: item.hsn_sac || undefined,
        }));

        const res = await convertEstimateToChallan({
          estimate_id: estimate.id,
          estimate_no: estimate.estimate_no,
          party_id: estimate.party_id,
          party_name: estimate.business_parties?.party_name || estimate.party_name,
          vehicle_number: vehicleNumber.trim() ? vehicleNumber.trim().toUpperCase() : '',
          ship_to_name: shipToName.trim(),
          ship_to_mobile: shipToMobile.trim(),
          ship_to_address: shipToAddress.trim(),
          transporter_name: transporterName.trim() || undefined,
          distance_km: distanceKm ? Number(distanceKm) : null,
          eway_bill_no: ewayBillNo.trim() || undefined,
          company_id: selectedCompany?.id || companies.find((c) => c.is_active !== false)?.id,
          company_visibility: challanVisibility,
          items: payloadItems,
        });

        if (res.success && res.challan_id && res.challan_number) {
          setCreatedChallan({
            id: res.challan_id,
            number: res.challan_number,
          });
          if (onSuccess) {
            onSuccess(res.challan_id, res.challan_number);
          }
        } else {
          setGlobalError(res.error || 'Conversion failed due to an unexpected error.');
        }
      } catch (err: any) {
        console.error('Fatal convert error:', err);
        setGlobalError(err?.message || 'Server error occurred during conversion.');
      }
    });
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/70 backdrop-blur-md overflow-y-auto font-sans">
      <motion.div
        initial={{ opacity: 0, scale: 0.98, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.98, y: 10 }}
        transition={{ duration: 0.15 }}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl w-full max-w-5xl overflow-hidden flex flex-col my-auto max-h-[94vh]"
      >
        {/* ── Compact Modal Header (Client info removed for sleek compact look) ── */}
        <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800/80 flex items-center justify-between bg-slate-50/80 dark:bg-slate-900/60 shrink-0">
          <div className="flex items-center space-x-3 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-blue-600 to-indigo-600 flex items-center justify-center text-white shadow-md shadow-blue-500/20 shrink-0">
              <Truck className="w-4 h-4" />
            </div>
            <div className="flex items-center gap-2 min-w-0">
              <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate">
                Convert Estimate to Delivery Challan
              </h2>
              <span className="whitespace-nowrap font-mono text-xs font-bold px-2 py-0.5 rounded-full bg-blue-50 dark:bg-blue-950/70 text-blue-600 dark:text-blue-400 border border-blue-200 dark:border-blue-900">
                #{estimate.estimate_no}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0 ml-2"
            title="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* ── Success State Screen ────────────────────────────── */}
        {createdChallan ? (
          <div className="p-8 sm:p-12 flex flex-col items-center justify-center text-center space-y-5 my-auto">
            <div className="w-16 h-16 rounded-3xl bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shadow-lg shadow-emerald-500/10">
              <CheckCircle2 className="w-9 h-9" />
            </div>

            <div className="space-y-1.5">
              <h3 className="text-2xl font-bold text-slate-900 dark:text-white">
                Delivery Challan Created Successfully!
              </h3>
              <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                Challan <b>#{createdChallan.number}</b> has been generated and physical stock has been deducted from the godown.
              </p>
            </div>

            <div className="bg-slate-50 dark:bg-slate-850 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 w-full max-w-md text-left text-xs space-y-2.5 shadow-sm">
              <div className="flex justify-between items-center pb-2 border-b border-slate-200/60 dark:border-slate-800">
                <span className="text-slate-500 font-medium">Challan Number</span>
                <span className="font-mono font-bold text-sm text-slate-900 dark:text-white">CH-{createdChallan.number}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-slate-500 font-medium">Recipient</span>
                <span className="font-semibold text-slate-900 dark:text-white truncate max-w-[220px]">{shipToName}</span>
              </div>
              {vehicleNumber && (
                <div className="flex justify-between items-center">
                  <span className="text-slate-500 font-medium">Vehicle Number</span>
                  <span className="font-mono font-semibold text-slate-900 dark:text-white">{vehicleNumber.toUpperCase()}</span>
                </div>
              )}
              <div className="flex justify-between items-center pt-2 border-t border-slate-200/60 dark:border-slate-800">
                <span className="text-slate-500 font-medium">Stock Deduction</span>
                <span className="font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Outward Logged
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3 pt-3">
              <a
                href={`/api/challans/${createdChallan.id}/pdf`}
                target="_blank"
                rel="noopener noreferrer"
                className="px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-black dark:bg-blue-600 dark:hover:bg-blue-700 text-white text-xs font-semibold transition-all shadow-md flex items-center gap-2 cursor-pointer"
              >
                <FileText className="w-4 h-4" />
                <span>Open / Print Challan PDF</span>
                <ExternalLink className="w-3.5 h-3.5 opacity-70" />
              </a>

              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold transition-colors cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        ) : (
          /* ── Main Workspace: 2-Column Desktop Workbench ──────────────── */
          <div className="p-4 sm:p-6 overflow-y-auto space-y-5 flex-1">
            {/* Global Error Banner */}
            <AnimatePresence>
              {globalError && (
                <motion.div
                  initial={{ opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/50 flex items-start text-rose-800 dark:text-rose-300 text-xs font-medium shadow-xs"
                >
                  <AlertCircle className="w-4 h-4 mr-2.5 mt-0.5 shrink-0 text-rose-600" />
                  <p className="flex-1">{globalError}</p>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Desktop 2-Column Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              
              {/* ── Left Column: Items Verification Table (col-span-7) ── */}
              <div className="lg:col-span-7 space-y-3">
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-xs">
                  {/* Table Toolbar Header (Without total pcs) */}
                  <div className="px-4 py-3 bg-slate-50/80 dark:bg-slate-800/40 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2.5">
                    <div className="flex items-center space-x-2">
                      <Package className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                      <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                        Dispatch Items
                      </span>
                      <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-200/60 dark:bg-slate-700/60 text-slate-700 dark:text-slate-300">
                        {itemsStatus.length}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      {isStockChecking && (
                        <span className="text-xs font-medium text-blue-600 dark:text-blue-400 flex items-center gap-1.5 mr-1">
                          <Loader2 className="w-3.5 h-3.5 animate-spin" /> Verifying...
                        </span>
                      )}

                      <button
                        type="button"
                        onClick={() => setIsAddingItem(!isAddingItem)}
                        className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-blue-600 hover:bg-blue-700 text-white shadow-xs transition-all flex items-center gap-1.5 cursor-pointer whitespace-nowrap active:scale-95"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Item</span>
                      </button>
                    </div>
                  </div>

                  {/* Add New Item From Godown Search Panel */}
                  <AnimatePresence>
                    {isAddingItem && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        className="p-3.5 bg-blue-50/50 dark:bg-blue-950/20 border-b border-blue-100 dark:border-blue-900/40 space-y-2.5"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold text-blue-900 dark:text-blue-300 flex items-center gap-1.5">
                            <Search className="w-3.5 h-3.5 text-blue-500" /> Search Godown Shade to Add:
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setIsAddingItem(false);
                              setAddSearchQuery('');
                              setAddSearchResults([]);
                            }}
                            className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 text-xs font-medium cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>

                        <div className="relative">
                          <input
                            type="text"
                            placeholder="Type shade code or group name (e.g. PP201, Oak, Grey)..."
                            value={addSearchQuery}
                            onChange={(e) => setAddSearchQuery(e.target.value)}
                            autoFocus
                            className="w-full text-xs font-medium px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-blue-500/20 shadow-xs"
                          />
                          {isSearchingAdd && (
                            <Loader2 className="w-4 h-4 animate-spin text-blue-500 absolute right-3 top-2.5" />
                          )}
                        </div>

                        {addSearchResults.length > 0 && (
                          <div className="max-h-52 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-700 shadow-md">
                            {addSearchResults.map((shade, sIdx) => (
                              <div key={sIdx} className="p-2.5 space-y-1.5">
                                <span className="text-xs font-semibold text-slate-500 block">
                                  {shade.shade_code} ({shade.group_name})
                                </span>
                                <div className="flex flex-wrap gap-1.5">
                                  {shade.available_types.map((typeObj: any, tIdx: number) => (
                                    <button
                                      key={tIdx}
                                      type="button"
                                      disabled={typeObj.total_pcs <= 0}
                                      onClick={() => handleAddNewItem(shade, typeObj)}
                                      className={`text-xs font-medium px-2.5 py-1 rounded-lg border transition-all text-left flex items-center gap-2 ${
                                        typeObj.total_pcs > 0
                                          ? 'border-slate-200 dark:border-slate-700 hover:border-blue-500 hover:bg-blue-50 dark:hover:bg-blue-950/40 text-slate-800 dark:text-slate-200 cursor-pointer shadow-xs'
                                          : 'opacity-40 border-dashed border-slate-200 dark:border-slate-800 text-slate-400 cursor-not-allowed'
                                      }`}
                                    >
                                      <span>{typeObj.item_category} {typeObj.accessory_name ? `(${typeObj.accessory_name})` : ''}</span>
                                      <span className={`text-[11px] px-1.5 py-0.5 rounded font-mono ${typeObj.total_pcs > 0 ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 font-bold' : 'bg-slate-100 text-slate-400'}`}>
                                        {typeObj.total_pcs} pcs
                                      </span>
                                    </button>
                                  ))}
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </motion.div>
                    )}
                  </AnimatePresence>

                  {/* Dispatch Items List */}
                  <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {itemsStatus.map((item, idx) => (
                      <div
                        key={idx}
                        className={`p-3.5 transition-colors ${
                          !item.is_stock_item
                            ? 'bg-amber-50/30 dark:bg-amber-950/15'
                            : !item.is_sufficient
                            ? 'bg-rose-50/30 dark:bg-rose-950/15'
                            : 'hover:bg-slate-50/60 dark:hover:bg-slate-800/30'
                        }`}
                      >
                        {/* Top Row: Item Details on Left, Available Stock on Top Right */}
                        <div className="flex items-start justify-between gap-3">
                          {/* Item Details */}
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
                                {item.name}
                              </p>
                              {!item.is_stock_item && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 dark:bg-amber-950/80 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-900 whitespace-nowrap shrink-0">
                                  <AlertTriangle className="w-3 h-3 text-amber-600" /> Custom Item
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                              <span>₹{item.price_per_unit} / {item.unit || 'pcs'}</span>
                              <span>•</span>
                              <span>GST {item.gst_rate}%</span>
                            </div>

                            {!item.is_stock_item && (
                              <p className="text-[11px] text-amber-700 dark:text-amber-400 mt-1 font-medium">
                                Not tracked in godown stock. Remove this item or add stock to proceed.
                              </p>
                            )}
                          </div>

                          {/* Top-Right: Available Stock Badge */}
                          <div className="shrink-0 text-right">
                            {item.is_stock_item ? (
                              item.is_sufficient ? (
                                <span className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-800/60 whitespace-nowrap">
                                  <CheckCircle2 className="w-3 h-3 text-emerald-600 dark:text-emerald-400" /> {item.available_pcs} pcs available
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-0.5 rounded-md bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200/80 dark:border-rose-800/60 whitespace-nowrap">
                                  <AlertCircle className="w-3 h-3 text-rose-600 dark:text-rose-400" /> Only {item.available_pcs} pcs avail
                                </span>
                              )
                            ) : null}
                          </div>
                        </div>

                        {/* Bottom Row: Current Values Summary + Edit Action + Delete Action */}
                        <div className="flex items-center justify-between gap-2.5 mt-2.5 pt-2 border-t border-slate-100/80 dark:border-slate-800/60">
                          <div className="text-xs text-slate-600 dark:text-slate-300 flex items-center gap-1.5 flex-wrap">
                            <span>Qty: <b className="font-mono text-slate-900 dark:text-white">{item.requested_qty}</b> {item.unit || 'PCS'}</span>
                            <span className="text-slate-300 dark:text-slate-700">•</span>
                            <span>Rate: <b className="font-mono text-slate-900 dark:text-white">₹{item.price_per_unit}</b></span>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            {/* Edit Button */}
                            <button
                              type="button"
                              onClick={() => toggleEditItem(idx)}
                              className={`px-2.5 py-1 text-xs font-semibold rounded-lg border transition-all flex items-center gap-1.5 cursor-pointer ${
                                editingItems[idx]
                                  ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                                  : 'bg-slate-100 dark:bg-slate-800 hover:bg-blue-50 dark:hover:bg-blue-950/50 text-slate-700 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400 border-slate-200 dark:border-slate-700'
                              }`}
                            >
                              <Edit2 className="w-3 h-3" />
                              <span>{editingItems[idx] ? 'Close' : 'Edit'}</span>
                            </button>

                            {/* Delete Button */}
                            <button
                              type="button"
                              onClick={() => handleRemoveItem(idx)}
                              className="p-1.5 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                              title="Remove item"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>

                        {/* Expandable 3-Option Drawer: Unit, Qty, Price */}
                        <AnimatePresence>
                          {editingItems[idx] && (
                            <motion.div
                              initial={{ opacity: 0, height: 0 }}
                              animate={{ opacity: 1, height: 'auto' }}
                              exit={{ opacity: 0, height: 0 }}
                              className="mt-2.5 p-3 rounded-xl bg-slate-50/90 dark:bg-slate-800/60 border border-slate-200/90 dark:border-slate-700/80 space-y-2 overflow-hidden"
                            >
                              <div className="flex items-center justify-between pb-1.5 border-b border-slate-200/60 dark:border-slate-700/60">
                                <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                                  Adjust Dispatch Values
                                </span>
                                <button
                                  type="button"
                                  onClick={() => toggleEditItem(idx)}
                                  className="text-[11px] font-bold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                                >
                                  Done
                                </button>
                              </div>

                              <div className="grid grid-cols-3 gap-2">
                                {/* 1. Unit */}
                                <div>
                                  <label className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 block mb-1">
                                    Unit
                                  </label>
                                  <input
                                    type="text"
                                    value={item.unit}
                                    onChange={(e) => handleUnitChange(idx, e.target.value)}
                                    placeholder="PCS"
                                    className="w-full text-xs font-bold uppercase px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white outline-none focus:ring-1 focus:ring-blue-500"
                                  />
                                </div>

                                {/* 2. Qty */}
                                <div>
                                  <label className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 block mb-1">
                                    Qty
                                  </label>
                                  <input
                                    type="number"
                                    min="1"
                                    max={item.is_stock_item ? item.available_pcs : undefined}
                                    value={item.requested_qty}
                                    onChange={(e) => handleQuantityChange(idx, parseInt(e.target.value) || 1)}
                                    className="w-full text-xs font-bold font-mono px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white outline-none focus:ring-1 focus:ring-blue-500"
                                  />
                                </div>

                                {/* 3. Price */}
                                <div>
                                  <label className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 block mb-1">
                                    Price (₹)
                                  </label>
                                  <input
                                    type="number"
                                    min="0"
                                    step="any"
                                    value={item.price_per_unit}
                                    onChange={(e) => handlePriceChange(idx, parseFloat(e.target.value) || 0)}
                                    className="w-full text-xs font-bold font-mono px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white outline-none focus:ring-1 focus:ring-blue-500"
                                  />
                                </div>
                              </div>
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </div>
                    ))}

                    {itemsStatus.length === 0 && (
                      <div className="p-8 text-center text-slate-400 text-xs">
                        No items in dispatch. Click <b>&quot;Add Item&quot;</b> above to select stock from godown.
                      </div>
                    )}
                  </div>
                </div>

                {/* Helpful Alert for Custom Items */}
                {validationSummary.customItemsCount > 0 && (
                  <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/40 flex items-start gap-2.5 text-xs text-amber-800 dark:text-amber-300">
                    <Info className="w-4 h-4 text-amber-600 mt-0.5 shrink-0" />
                    <p className="flex-1 leading-relaxed">
                      <b>Action Required:</b> This estimate contains {validationSummary.customItemsCount} custom item(s). Delivery Challans only deduct physical godown inventory. Please <b>remove</b> them or <b>+ Add Item</b> from godown to continue.
                    </p>
                  </div>
                )}
              </div>

              {/* ── Right Column: Shipping & Action Panel (col-span-5) ── */}
              <div className="lg:col-span-5 space-y-4">
                {/* Shipping Details Card */}
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 shadow-xs space-y-3.5">
                  <div className="flex items-center space-x-2 pb-2.5 border-b border-slate-100 dark:border-slate-800">
                    <MapPin className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                    <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                      Shipping & Delivery Details
                    </span>
                  </div>

                  <div className="space-y-3">
                    {/* Vehicle Number (OPTIONAL) */}
                    <div>
                      <label className="text-xs font-medium text-slate-700 dark:text-slate-300 flex items-center justify-between mb-1">
                        <span>Vehicle Number (Optional)</span>
                        <Car className="w-3.5 h-3.5 text-slate-400" />
                      </label>
                      <input
                        type="text"
                        placeholder="e.g. HR-26-AB-1234"
                        value={vehicleNumber}
                        onChange={(e) => setVehicleNumber(e.target.value.toUpperCase())}
                        className="w-full text-xs font-mono font-medium px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/50 text-slate-900 dark:text-white uppercase focus:bg-white dark:focus:bg-slate-900 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all shadow-2xs"
                      />
                    </div>

                    {/* Recipient Name */}
                    <div>
                      <label className="text-xs font-medium text-slate-700 dark:text-slate-300 flex items-center justify-between mb-1">
                        <span>Recipient Name <span className="text-rose-500">*</span></span>
                        <Building2 className="w-3.5 h-3.5 text-slate-400" />
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="Customer / Consignee Name"
                        value={shipToName}
                        onChange={(e) => setShipToName(e.target.value)}
                        className="w-full text-xs font-medium px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/50 text-slate-900 dark:text-white focus:bg-white dark:focus:bg-slate-900 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all shadow-2xs"
                      />
                    </div>

                    {/* Contact Mobile */}
                    <div>
                      <label className="text-xs font-medium text-slate-700 dark:text-slate-300 flex items-center justify-between mb-1">
                        <span>Contact Mobile <span className="text-rose-500">*</span></span>
                        <Phone className="w-3.5 h-3.5 text-slate-400" />
                      </label>
                      <input
                        type="tel"
                        required
                        placeholder="10-digit mobile number"
                        value={shipToMobile}
                        onChange={(e) => setShipToMobile(e.target.value)}
                        className="w-full text-xs font-mono font-medium px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/50 text-slate-900 dark:text-white focus:bg-white dark:focus:bg-slate-900 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all shadow-2xs"
                      />
                    </div>

                    {/* Delivery Address */}
                    <div>
                      <label className="text-xs font-medium text-slate-700 dark:text-slate-300 block mb-1">
                        Delivery Address <span className="text-rose-500">*</span>
                      </label>
                      <textarea
                        rows={2}
                        required
                        placeholder="Complete site delivery address..."
                        value={shipToAddress}
                        onChange={(e) => setShipToAddress(e.target.value)}
                        className="w-full text-xs font-medium px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/50 text-slate-900 dark:text-white focus:bg-white dark:focus:bg-slate-900 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all resize-none shadow-2xs"
                      />
                    </div>

                    {/* More Optional Fields Accordion */}
                    <div className="pt-1">
                      <button
                        type="button"
                        onClick={() => setShowOptionalFields(!showOptionalFields)}
                        className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300 flex items-center gap-1 cursor-pointer"
                      >
                        {showOptionalFields ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                        <span>{showOptionalFields ? 'Hide optional transport fields' : '+ More Transport Details (Transporter, Distance, E-Way Bill)'}</span>
                      </button>

                      <AnimatePresence>
                        {showOptionalFields && (
                          <motion.div
                            initial={{ opacity: 0, height: 0 }}
                            animate={{ opacity: 1, height: 'auto' }}
                            exit={{ opacity: 0, height: 0 }}
                            className="space-y-3 pt-3"
                          >
                            <div>
                              <label className="text-xs font-medium text-slate-500 block mb-1">
                                Transporter Name
                              </label>
                              <input
                                type="text"
                                placeholder="Transport agency"
                                value={transporterName}
                                onChange={(e) => setTransporterName(e.target.value)}
                                className="w-full text-xs font-medium px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/50 text-slate-900 dark:text-white outline-none"
                              />
                            </div>

                            <div className="grid grid-cols-2 gap-2">
                              <div>
                                <label className="text-xs font-medium text-slate-500 block mb-1">
                                  Distance (KM)
                                </label>
                                <input
                                  type="number"
                                  placeholder="e.g. 25"
                                  value={distanceKm}
                                  onChange={(e) => setDistanceKm(e.target.value === '' ? '' : Number(e.target.value))}
                                  className="w-full text-xs font-mono font-medium px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/50 text-slate-900 dark:text-white outline-none"
                                />
                              </div>

                              <div>
                                <label className="text-xs font-medium text-slate-500 block mb-1">
                                  E-Way Bill No
                                </label>
                                <input
                                  type="text"
                                  placeholder="12-digit number"
                                  value={ewayBillNo}
                                  onChange={(e) => setEwayBillNo(e.target.value)}
                                  className="w-full text-xs font-mono font-medium px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/50 text-slate-900 dark:text-white outline-none"
                                />
                              </div>
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  </div>
                </div>

                {/* Dispatch Overview & Final Action Card (Without Cancel button, full-width CTA) */}
                <div className="bg-slate-50/90 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 shadow-xs space-y-4">
                  <div className="space-y-1.5 text-xs">
                    <div className="flex justify-between items-center text-slate-500">
                      <span>Dispatching From:</span>
                      <span className="font-semibold text-slate-800 dark:text-slate-200">
                        {selectedCompany?.company_name || 'Floor Book'}
                      </span>
                    </div>
                    <div className="flex justify-between items-center text-slate-500">
                      <span>Total Dispatch Qty:</span>
                      <span className="font-bold text-slate-900 dark:text-white font-mono">
                        {validationSummary.totalQty} pcs
                      </span>
                    </div>
                  </div>

                  {/* Submission Alert Message */}
                  {!validationSummary.canSubmit && (
                    <div className="p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200/80 dark:border-amber-900/50 text-[11px] text-amber-800 dark:text-amber-300">
                      {validationSummary.customItemsCount > 0 ? (
                        <span>⚠️ Remove unlinked custom item(s) to enable challan generation.</span>
                      ) : validationSummary.hasShortage ? (
                        <span>⚠️ Adjust quantities for items with stock shortages.</span>
                      ) : validationSummary.isShipToMissing ? (
                        <span>ℹ️ Please enter recipient name, mobile, and address.</span>
                      ) : itemsStatus.length === 0 ? (
                        <span>ℹ️ Add at least 1 item to dispatch.</span>
                      ) : null}
                    </div>
                  )}

                  {/* Action Button: Full Width */}
                  <div className="pt-1">
                    <button
                      type="button"
                      onClick={handleConfirmConvert}
                      disabled={!validationSummary.canSubmit || isPending}
                      className={`w-full py-2.5 px-4 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-all shadow-md cursor-pointer ${
                        validationSummary.canSubmit && !isPending
                          ? 'bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white shadow-blue-500/25 active:scale-95'
                          : 'bg-slate-200 dark:bg-slate-800 text-slate-400 dark:text-slate-500 cursor-not-allowed shadow-none'
                      }`}
                    >
                      {isPending ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin text-white" />
                          <span>Generating Challan...</span>
                        </>
                      ) : (
                        <>
                          <Truck className="w-4 h-4" />
                          <span>Confirm & Generate Challan</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>

            </div>
          </div>
        )}
      </motion.div>

      <CompanyRequiredModal
        isOpen={isCompanyMissingModalOpen}
        onClose={() => setIsCompanyMissingModalOpen(false)}
        userRole={userRole}
        contextLabel="a Delivery Challan"
      />
    </div>
  );
}
