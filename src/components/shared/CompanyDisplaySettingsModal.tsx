'use client';

import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Settings2,
  Building2,
  Phone,
  Mail,
  MapPin,
  FileText,
  Landmark,
  Image as ImageIcon,
  Check,
  RotateCcw,
  Sparkles,
  Truck,
  ShieldCheck,
  X,
  Save,
  CheckCircle2,
  CheckCircle,
} from 'lucide-react';
import {
  type CompanyVisibilityConfig,
  type DocumentTypeForVisibility,
  DEFAULT_COMPANY_VISIBILITY,
  DIRECT_DELIVERY_PRESET,
  MINIMAL_PRESET,
  saveCompanyVisibility,
} from '@/types/companyVisibility';
import type { CompanySettings } from '@/types/erp';

interface CompanyDisplaySettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  docType: DocumentTypeForVisibility;
  config: CompanyVisibilityConfig;
  onChange: (newConfig: CompanyVisibilityConfig) => void;
  companies?: CompanySettings[];
  selectedCompanyId?: number;
  onSelectCompany?: (company: CompanySettings) => void;
  hideCompanyTab?: boolean;
}

export default function CompanyDisplaySettingsModal({
  isOpen,
  onClose,
  docType,
  config,
  onChange,
  companies = [],
  selectedCompanyId,
  onSelectCompany,
  hideCompanyTab = false,
}: CompanyDisplaySettingsModalProps) {
  const [activeTab, setActiveTab] = useState<'visibility' | 'company'>('visibility');
  const [savedToast, setSavedToast] = useState(false);

  const showCompanyTab = !hideCompanyTab && docType !== 'estimate' && companies.length > 0;

  const docTitle = docType === 'estimate' ? 'Estimate / Quotation' : 'Delivery Challan';

  useEffect(() => {
    if (!showCompanyTab) setActiveTab('visibility');
  }, [showCompanyTab]);

  // Exact boolean match helpers for presets so only the real active preset highlights
  const isStandard =
    config.showLogo === DEFAULT_COMPANY_VISIBILITY.showLogo &&
    config.showCompanyName === DEFAULT_COMPANY_VISIBILITY.showCompanyName &&
    config.showAddress === DEFAULT_COMPANY_VISIBILITY.showAddress &&
    config.showPhone === DEFAULT_COMPANY_VISIBILITY.showPhone &&
    config.showEmail === DEFAULT_COMPANY_VISIBILITY.showEmail &&
    config.showGstin === DEFAULT_COMPANY_VISIBILITY.showGstin &&
    config.showBankDetails === DEFAULT_COMPANY_VISIBILITY.showBankDetails &&
    config.showSignatory === DEFAULT_COMPANY_VISIBILITY.showSignatory;

  const isDirectDelivery =
    config.showLogo === DIRECT_DELIVERY_PRESET.showLogo &&
    config.showCompanyName === DIRECT_DELIVERY_PRESET.showCompanyName &&
    config.showAddress === DIRECT_DELIVERY_PRESET.showAddress &&
    config.showPhone === DIRECT_DELIVERY_PRESET.showPhone &&
    config.showEmail === DIRECT_DELIVERY_PRESET.showEmail &&
    config.showGstin === DIRECT_DELIVERY_PRESET.showGstin &&
    config.showBankDetails === DIRECT_DELIVERY_PRESET.showBankDetails &&
    config.showSignatory === DIRECT_DELIVERY_PRESET.showSignatory;

  const isMinimal =
    config.showLogo === MINIMAL_PRESET.showLogo &&
    config.showCompanyName === MINIMAL_PRESET.showCompanyName &&
    config.showAddress === MINIMAL_PRESET.showAddress &&
    config.showPhone === MINIMAL_PRESET.showPhone &&
    config.showEmail === MINIMAL_PRESET.showEmail &&
    config.showGstin === MINIMAL_PRESET.showGstin &&
    config.showBankDetails === MINIMAL_PRESET.showBankDetails &&
    config.showSignatory === MINIMAL_PRESET.showSignatory;

  const handleToggle = (field: keyof CompanyVisibilityConfig) => {
    onChange({
      ...config,
      [field]: !config[field],
    });
  };

  const handleApplyPreset = (preset: CompanyVisibilityConfig) => {
    onChange({ ...preset });
  };

  const handleSaveAsDefault = () => {
    saveCompanyVisibility(docType, config);
    setSavedToast(true);
    setTimeout(() => {
      setSavedToast(false);
    }, 2500);
  };

  const handleResetDefaults = () => {
    onChange({ ...DEFAULT_COMPANY_VISIBILITY });
    saveCompanyVisibility(docType, DEFAULT_COMPANY_VISIBILITY);
    setSavedToast(true);
    setTimeout(() => {
      setSavedToast(false);
    }, 2500);
  };

  const currentCompany = companies.find((c) => c.id === selectedCompanyId) || companies[0];

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-black/60 backdrop-blur-sm overflow-y-auto">
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 15 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 15 }}
          transition={{ duration: 0.2 }}
          className="relative w-full max-w-lg bg-white dark:bg-gray-900 rounded-3xl shadow-2xl border border-gray-200 dark:border-gray-800 overflow-hidden font-sans my-auto"
        >
          {/* Header */}
          <div className="relative px-6 py-4 bg-gradient-to-r from-amber-500/10 via-orange-500/10 to-amber-500/5 dark:from-amber-950/40 dark:via-orange-950/20 dark:to-transparent border-b border-gray-100 dark:border-gray-800 flex items-center justify-between">
            <div className="flex items-center space-x-3">
              <div className="w-10 h-10 rounded-2xl bg-amber-500/15 dark:bg-amber-500/20 border border-amber-500/30 flex items-center justify-center text-amber-600 dark:text-amber-400 shadow-sm shrink-0">
                <Settings2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-black text-gray-900 dark:text-white tracking-tight">
                  Company Settings & Display
                </h3>
                <p className="text-xs text-gray-500 dark:text-gray-400 font-medium">
                  {docTitle} Configuration
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-full bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white flex items-center justify-center transition-all cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Navigation Tabs (only shown if company selection is active) */}
          {showCompanyTab && (
            <div className="px-6 pt-3 border-b border-gray-100 dark:border-gray-800 flex gap-2">
              <button
                type="button"
                onClick={() => setActiveTab('visibility')}
                className={`pb-2.5 px-3 text-xs font-bold border-b-2 transition-all cursor-pointer flex items-center gap-1.5 ${
                  activeTab === 'visibility'
                    ? 'border-amber-500 text-amber-600 dark:text-amber-400 font-black'
                    : 'border-transparent text-gray-500 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200'
                }`}
              >
                <Settings2 className="w-3.5 h-3.5" />
                <span>Details Display</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('company')}
                className={`pb-2.5 px-3 text-xs font-bold border-b-2 transition-all cursor-pointer flex items-center gap-1.5 ${
                  activeTab === 'company'
                    ? 'border-amber-500 text-amber-600 dark:text-amber-400 font-black'
                    : 'border-transparent text-gray-500 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200'
                }`}
              >
                <Building2 className="w-3.5 h-3.5" />
                <span>Select Company ({companies.length})</span>
                {currentCompany && (
                  <span className="text-[9px] font-bold px-1.5 py-0.2 bg-amber-100 dark:bg-amber-950 text-amber-700 dark:text-amber-300 rounded">
                    {currentCompany.company_name.split(' ')[0]}
                  </span>
                )}
              </button>
            </div>
          )}

          {/* TAB 1: VISIBILITY SETTINGS */}
          {activeTab === 'visibility' && (
            <div className="p-6 space-y-4">
              {/* Quick Presets */}
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-gray-400 dark:text-gray-500 block mb-2">
                  Quick Presets
                </span>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {/* Standard */}
                  <button
                    type="button"
                    onClick={() => handleApplyPreset(DEFAULT_COMPANY_VISIBILITY)}
                    className={`p-3 rounded-2xl border text-left transition-all flex flex-col justify-between cursor-pointer ${
                      isStandard
                        ? 'bg-amber-50 dark:bg-amber-950/50 border-amber-400 dark:border-amber-600 shadow-sm text-amber-900 dark:text-amber-200'
                        : 'bg-gray-50 dark:bg-gray-800/60 hover:bg-gray-100 dark:hover:bg-gray-800 border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-300'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1.5">
                      <Building2 className="w-4 h-4 text-amber-500" />
                      {isStandard && <Check className="w-3.5 h-3.5 text-amber-600 font-bold" />}
                    </div>
                    <span className="text-xs font-bold block">Standard</span>
                    <span className="text-[10px] text-gray-500 dark:text-gray-400 mt-0.5">Full company info</span>
                  </button>

                  {/* Direct Delivery */}
                  <button
                    type="button"
                    onClick={() => handleApplyPreset(DIRECT_DELIVERY_PRESET)}
                    className={`p-3 rounded-2xl border text-left transition-all flex flex-col justify-between cursor-pointer ${
                      isDirectDelivery
                        ? 'bg-blue-50 dark:bg-blue-950/50 border-blue-400 dark:border-blue-600 shadow-sm text-blue-900 dark:text-blue-200'
                        : 'bg-gray-50 dark:bg-gray-800/60 hover:bg-gray-100 dark:hover:bg-gray-800 border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-300'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1.5">
                      <Truck className="w-4 h-4 text-blue-500" />
                      {isDirectDelivery && <Check className="w-3.5 h-3.5 text-blue-600 font-bold" />}
                    </div>
                    <span className="text-xs font-bold block">Direct Delivery</span>
                    <span className="text-[10px] text-gray-500 dark:text-gray-400 mt-0.5">No contact info</span>
                  </button>

                  {/* Minimal */}
                  <button
                    type="button"
                    onClick={() => handleApplyPreset(MINIMAL_PRESET)}
                    className={`p-3 rounded-2xl border text-left transition-all flex flex-col justify-between col-span-2 sm:col-span-1 cursor-pointer ${
                      isMinimal
                        ? 'bg-purple-50 dark:bg-purple-950/50 border-purple-400 dark:border-purple-600 shadow-sm text-purple-900 dark:text-purple-200'
                        : 'bg-gray-50 dark:bg-gray-800/60 hover:bg-gray-100 dark:hover:bg-gray-800 border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-300'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1.5">
                      <Sparkles className="w-4 h-4 text-purple-500" />
                      {isMinimal && <Check className="w-3.5 h-3.5 text-purple-600 font-bold" />}
                    </div>
                    <span className="text-xs font-bold block">Minimal</span>
                    <span className="text-[10px] text-gray-500 dark:text-gray-400 mt-0.5">Name & sign only</span>
                  </button>
                </div>
              </div>

              {/* Individual Granular Toggles */}
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-gray-400 dark:text-gray-500 block mb-2">
                  Toggle Details
                </span>
                <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                  {/* Phone Number - High Priority */}
                  <label className="flex items-center justify-between p-2.5 rounded-xl bg-gray-50 dark:bg-gray-800/50 hover:bg-amber-50/40 dark:hover:bg-gray-800 border border-gray-200/80 dark:border-gray-700/80 cursor-pointer transition-colors">
                    <div className="flex items-center space-x-2.5">
                      <div className="w-7 h-7 rounded-lg bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                        <Phone className="w-3.5 h-3.5" />
                      </div>
                      <div>
                        <span className="text-xs font-bold text-gray-900 dark:text-white flex items-center gap-1.5">
                          Phone Number
                          {!config.showPhone && (
                            <span className="text-[9px] px-1.5 py-0.2 bg-red-100 text-red-700 dark:bg-red-950/80 dark:text-red-300 rounded-md font-bold">
                              Hidden
                            </span>
                          )}
                        </span>
                        <span className="text-[10px] text-gray-500 dark:text-gray-400 block">
                          Company contact phone
                        </span>
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={config.showPhone}
                      onChange={() => handleToggle('showPhone')}
                      className="w-4 h-4 text-amber-600 rounded focus:ring-amber-500 accent-amber-600 cursor-pointer"
                    />
                  </label>

                  {/* Email Address */}
                  <label className="flex items-center justify-between p-2.5 rounded-xl bg-gray-50 dark:bg-gray-800/50 hover:bg-amber-50/40 dark:hover:bg-gray-800 border border-gray-200/80 dark:border-gray-700/80 cursor-pointer transition-colors">
                    <div className="flex items-center space-x-2.5">
                      <div className="w-7 h-7 rounded-lg bg-blue-100 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center">
                        <Mail className="w-3.5 h-3.5" />
                      </div>
                      <div>
                        <span className="text-xs font-bold text-gray-900 dark:text-white">Email Address</span>
                        <span className="text-[10px] text-gray-500 dark:text-gray-400 block">
                          Official company email
                        </span>
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={config.showEmail}
                      onChange={() => handleToggle('showEmail')}
                      className="w-4 h-4 text-amber-600 rounded focus:ring-amber-500 accent-amber-600 cursor-pointer"
                    />
                  </label>

                  {/* Address */}
                  <label className="flex items-center justify-between p-2.5 rounded-xl bg-gray-50 dark:bg-gray-800/50 hover:bg-amber-50/40 dark:hover:bg-gray-800 border border-gray-200/80 dark:border-gray-700/80 cursor-pointer transition-colors">
                    <div className="flex items-center space-x-2.5">
                      <div className="w-7 h-7 rounded-lg bg-orange-100 dark:bg-orange-950/60 text-orange-600 dark:text-orange-400 flex items-center justify-center">
                        <MapPin className="w-3.5 h-3.5" />
                      </div>
                      <div>
                        <span className="text-xs font-bold text-gray-900 dark:text-white">Company Address</span>
                        <span className="text-[10px] text-gray-500 dark:text-gray-400 block">
                          Registered business address
                        </span>
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={config.showAddress}
                      onChange={() => handleToggle('showAddress')}
                      className="w-4 h-4 text-amber-600 rounded focus:ring-amber-500 accent-amber-600 cursor-pointer"
                    />
                  </label>

                  {/* Bank / Payment Details */}
                  <label className="flex items-center justify-between p-2.5 rounded-xl bg-gray-50 dark:bg-gray-800/50 hover:bg-amber-50/40 dark:hover:bg-gray-800 border border-gray-200/80 dark:border-gray-700/80 cursor-pointer transition-colors">
                    <div className="flex items-center space-x-2.5">
                      <div className="w-7 h-7 rounded-lg bg-indigo-100 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                        <Landmark className="w-3.5 h-3.5" />
                      </div>
                      <div>
                        <span className="text-xs font-bold text-gray-900 dark:text-white">Bank Details & UPI QR</span>
                        <span className="text-[10px] text-gray-500 dark:text-gray-400 block">
                          Bank A/C & payment QR code
                        </span>
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={config.showBankDetails}
                      onChange={() => handleToggle('showBankDetails')}
                      className="w-4 h-4 text-amber-600 rounded focus:ring-amber-500 accent-amber-600 cursor-pointer"
                    />
                  </label>

                  {/* GSTIN & State */}
                  <label className="flex items-center justify-between p-2.5 rounded-xl bg-gray-50 dark:bg-gray-800/50 hover:bg-amber-50/40 dark:hover:bg-gray-800 border border-gray-200/80 dark:border-gray-700/80 cursor-pointer transition-colors">
                    <div className="flex items-center space-x-2.5">
                      <div className="w-7 h-7 rounded-lg bg-purple-100 dark:bg-purple-950/60 text-purple-600 dark:text-purple-400 flex items-center justify-center">
                        <FileText className="w-3.5 h-3.5" />
                      </div>
                      <div>
                        <span className="text-xs font-bold text-gray-900 dark:text-white">GSTIN & State Info</span>
                        <span className="text-[10px] text-gray-500 dark:text-gray-400 block">
                          GST number & Place of Supply
                        </span>
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={config.showGstin}
                      onChange={() => handleToggle('showGstin')}
                      className="w-4 h-4 text-amber-600 rounded focus:ring-amber-500 accent-amber-600 cursor-pointer"
                    />
                  </label>

                  {/* Company Logo */}
                  <label className="flex items-center justify-between p-2.5 rounded-xl bg-gray-50 dark:bg-gray-800/50 hover:bg-amber-50/40 dark:hover:bg-gray-800 border border-gray-200/80 dark:border-gray-700/80 cursor-pointer transition-colors">
                    <div className="flex items-center space-x-2.5">
                      <div className="w-7 h-7 rounded-lg bg-pink-100 dark:bg-pink-950/60 text-pink-600 dark:text-pink-400 flex items-center justify-center">
                        <ImageIcon className="w-3.5 h-3.5" />
                      </div>
                      <div>
                        <span className="text-xs font-bold text-gray-900 dark:text-white">Company Logo</span>
                        <span className="text-[10px] text-gray-500 dark:text-gray-400 block">
                          Company logo icon / emblem
                        </span>
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={config.showLogo}
                      onChange={() => handleToggle('showLogo')}
                      className="w-4 h-4 text-amber-600 rounded focus:ring-amber-500 accent-amber-600 cursor-pointer"
                    />
                  </label>

                  {/* Company Name */}
                  <label className="flex items-center justify-between p-2.5 rounded-xl bg-gray-50 dark:bg-gray-800/50 hover:bg-amber-50/40 dark:hover:bg-gray-800 border border-gray-200/80 dark:border-gray-700/80 cursor-pointer transition-colors">
                    <div className="flex items-center space-x-2.5">
                      <div className="w-7 h-7 rounded-lg bg-amber-100 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center">
                        <Building2 className="w-3.5 h-3.5" />
                      </div>
                      <div>
                        <span className="text-xs font-bold text-gray-900 dark:text-white">Company Name Header</span>
                        <span className="text-[10px] text-gray-500 dark:text-gray-400 block">
                          Official title header
                        </span>
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={config.showCompanyName}
                      onChange={() => handleToggle('showCompanyName')}
                      className="w-4 h-4 text-amber-600 rounded focus:ring-amber-500 accent-amber-600 cursor-pointer"
                    />
                  </label>

                  {/* Signatory Name */}
                  <label className="flex items-center justify-between p-2.5 rounded-xl bg-gray-50 dark:bg-gray-800/50 hover:bg-amber-50/40 dark:hover:bg-gray-800 border border-gray-200/80 dark:border-gray-700/80 cursor-pointer transition-colors">
                    <div className="flex items-center space-x-2.5">
                      <div className="w-7 h-7 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center">
                        <ShieldCheck className="w-3.5 h-3.5" />
                      </div>
                      <div>
                        <span className="text-xs font-bold text-gray-900 dark:text-white">Signatory &apos;For Company&apos;</span>
                        <span className="text-[10px] text-gray-500 dark:text-gray-400 block">
                          &quot;For: [Company Name]&quot; line
                        </span>
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={config.showSignatory}
                      onChange={() => handleToggle('showSignatory')}
                      className="w-4 h-4 text-amber-600 rounded focus:ring-amber-500 accent-amber-600 cursor-pointer"
                    />
                  </label>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: SELECT BILLING COMPANY */}
          {showCompanyTab && activeTab === 'company' && (
            <div className="p-6 space-y-3">
              <span className="text-[11px] font-bold uppercase tracking-wider text-gray-400 dark:text-gray-500 block mb-1">
                Choose Billing / Quotation Entity
              </span>

              <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
                {companies.map((comp) => {
                  const isSelected = selectedCompanyId === comp.id || (!selectedCompanyId && comp.id === 1);
                  return (
                    <div
                      key={comp.id}
                      onClick={() => {
                        if (onSelectCompany) onSelectCompany(comp);
                      }}
                      className={`p-3.5 rounded-2xl border transition-all cursor-pointer flex items-center justify-between gap-3 ${
                        isSelected
                          ? 'bg-amber-50/90 dark:bg-amber-950/60 border-amber-400 dark:border-amber-600 shadow-sm ring-2 ring-amber-500/20'
                          : 'bg-gray-50 dark:bg-gray-800/60 hover:bg-gray-100 dark:hover:bg-gray-800 border-gray-200 dark:border-gray-700'
                      }`}
                    >
                      <div className="flex items-center space-x-3 min-w-0">
                        <div className="w-11 h-11 rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 p-1 flex items-center justify-center shrink-0 overflow-hidden shadow-xs">
                          {comp.logo_url ? (
                            <img
                              src={comp.logo_url}
                              alt={comp.company_name}
                              className="w-full h-full object-contain"
                              onError={(e) => {
                                (e.target as HTMLElement).style.display = 'none';
                              }}
                            />
                          ) : (
                            <Building2 className="w-5 h-5 text-amber-600" />
                          )}
                        </div>

                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <h4 className="text-xs font-black text-gray-900 dark:text-white uppercase truncate">
                              {comp.company_name}
                            </h4>
                            {comp.is_active !== false ? (
                              <span className="text-[8px] font-bold px-1.5 py-0.2 bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300 rounded">
                                Active
                              </span>
                            ) : (
                              <span className="text-[8px] font-bold px-1.5 py-0.2 bg-gray-100 text-gray-500 rounded">
                                Inactive
                              </span>
                            )}
                          </div>

                          <p className="text-[10px] text-gray-500 dark:text-gray-400 truncate mt-0.5">
                            {comp.gstin ? `GST: ${comp.gstin}` : 'No GST'} {comp.state ? `• ${comp.state}` : ''}
                          </p>
                          {comp.phone && (
                            <p className="text-[10px] text-gray-400 dark:text-gray-500 truncate">
                              📞 {comp.phone}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="shrink-0">
                        {isSelected ? (
                          <div className="w-6 h-6 rounded-full bg-amber-500 text-white flex items-center justify-center shadow-xs">
                            <Check className="w-4 h-4 stroke-[3]" />
                          </div>
                        ) : (
                          <div className="w-5 h-5 rounded-full border-2 border-gray-300 dark:border-gray-600" />
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Footer Controls */}
          <div className="p-4 bg-gray-50/90 dark:bg-gray-800/80 border-t border-gray-200 dark:border-gray-800 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleSaveAsDefault}
                className="px-3 py-2 bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold rounded-xl shadow-sm flex items-center gap-1.5 transition-all active:scale-95 cursor-pointer"
              >
                {savedToast ? (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5 text-white" />
                    <span>Saved Default!</span>
                  </>
                ) : (
                  <>
                    <Save className="w-3.5 h-3.5" />
                    <span>Save as Default</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleResetDefaults}
                title="Reset to Full Info"
                className="p-2 bg-white dark:bg-gray-800 hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-600 dark:text-gray-300 border border-gray-200 dark:border-gray-700 rounded-xl text-xs font-bold transition-all cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-gray-900 hover:bg-black dark:bg-gray-100 dark:hover:bg-white text-white dark:text-gray-900 text-xs font-bold rounded-xl shadow-sm transition-all active:scale-95 cursor-pointer"
            >
              Done / Apply
            </button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}

/**
 * Compact Trigger Button that displays Company Logo & Name + Visibility state
 */
export function CompanyVisibilityTrigger({
  config,
  onClick,
  label = 'Company Details',
  company,
}: {
  config: CompanyVisibilityConfig;
  onClick: () => void;
  label?: string;
  company?: CompanySettings | null;
}) {
  const isDirectDelivery =
    !config.showPhone &&
    !config.showEmail &&
    !config.showAddress &&
    !config.showBankDetails;

  const isPhoneHidden = !config.showPhone;

  return (
    <button
      type="button"
      onClick={onClick}
      className={`px-3 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-2 transition-all shadow-xs active:scale-95 cursor-pointer ${
        isDirectDelivery
          ? 'bg-blue-50 dark:bg-blue-950/60 border-blue-300 dark:border-blue-800 text-blue-700 dark:text-blue-300'
          : isPhoneHidden
          ? 'bg-amber-50 dark:bg-amber-950/60 border-amber-300 dark:border-amber-800 text-amber-700 dark:text-amber-300'
          : 'bg-white dark:bg-gray-800/80 hover:bg-gray-50 dark:hover:bg-gray-700 border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-300'
      }`}
    >
      {/* Company Thumbnail Logo */}
      {company?.logo_url ? (
        <img
          src={company.logo_url}
          alt={company.company_name}
          className="w-4 h-4 object-contain rounded shrink-0"
          onError={(e) => {
            (e.target as HTMLElement).style.display = 'none';
          }}
        />
      ) : (
        <Settings2 className={`w-3.5 h-3.5 shrink-0 ${isDirectDelivery ? 'text-blue-600' : isPhoneHidden ? 'text-amber-600' : 'text-gray-500'}`} />
      )}

      <span className="truncate max-w-[140px]">
        {company ? company.company_name : label}
      </span>

      {isDirectDelivery ? (
        <span className="text-[9px] font-black px-1.5 py-0.2 bg-blue-600 text-white rounded-md shrink-0">
          Direct
        </span>
      ) : isPhoneHidden ? (
        <span className="text-[9px] font-black px-1.5 py-0.2 bg-amber-600 text-white rounded-md shrink-0">
          No Phone
        </span>
      ) : null}
    </button>
  );
}
