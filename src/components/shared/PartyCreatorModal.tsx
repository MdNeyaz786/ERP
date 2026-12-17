'use client';

import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Building2,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  X,
  Loader2,
  Phone,
  MapPin,
  Sparkles,
  FileCheck2,
  Edit3,
  Globe2,
  UserCheck,
  ChevronDown,
  Check,
  Search
} from 'lucide-react';
import { addParty, checkExistingPartyByGstin } from '@/app/actions/outward';
import type { BusinessParty } from '@/types/erp';

// Strictly Alphabetical Order List of Indian States & UTs with GST Codes
const INDIAN_STATES = [
  { code: '35', name: 'Andaman & Nicobar Islands' },
  { code: '37', name: 'Andhra Pradesh' },
  { code: '12', name: 'Arunachal Pradesh' },
  { code: '18', name: 'Assam' },
  { code: '10', name: 'Bihar' },
  { code: '04', name: 'Chandigarh' },
  { code: '22', name: 'Chhattisgarh' },
  { code: '26', name: 'Dadra & Nagar Haveli and Daman & Diu' },
  { code: '07', name: 'Delhi' },
  { code: '30', name: 'Goa' },
  { code: '24', name: 'Gujarat' },
  { code: '06', name: 'Haryana' },
  { code: '02', name: 'Himachal Pradesh' },
  { code: '01', name: 'Jammu & Kashmir' },
  { code: '20', name: 'Jharkhand' },
  { code: '29', name: 'Karnataka' },
  { code: '32', name: 'Kerala' },
  { code: '38', name: 'Ladakh' },
  { code: '31', name: 'Lakshadweep' },
  { code: '23', name: 'Madhya Pradesh' },
  { code: '27', name: 'Maharashtra' },
  { code: '14', name: 'Manipur' },
  { code: '17', name: 'Meghalaya' },
  { code: '15', name: 'Mizoram' },
  { code: '13', name: 'Nagaland' },
  { code: '21', name: 'Odisha' },
  { code: '34', name: 'Puducherry' },
  { code: '03', name: 'Punjab' },
  { code: '08', name: 'Rajasthan' },
  { code: '11', name: 'Sikkim' },
  { code: '33', name: 'Tamil Nadu' },
  { code: '36', name: 'Telangana' },
  { code: '16', name: 'Tripura' },
  { code: '09', name: 'Uttar Pradesh' },
  { code: '05', name: 'Uttarakhand' },
  { code: '19', name: 'West Bengal' },
  { code: '97', name: 'Other Territory' },
];

interface PartyCreatorModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: (newParty: BusinessParty) => void;
  initialGstin?: string;
}

export default function PartyCreatorModal({
  isOpen,
  onClose,
  onSuccess,
  initialGstin = '',
}: PartyCreatorModalProps) {
  const [gstin, setGstin] = useState(initialGstin);
  const [partyName, setPartyName] = useState('');
  const [address, setAddress] = useState('');
  const [state, setState] = useState('Haryana');
  const [phone, setPhone] = useState('');

  // State Dropdown controls
  const [isStateOpen, setIsStateOpen] = useState(false);
  const [stateSearch, setStateSearch] = useState('');
  const stateDropdownRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const [isVerifying, setIsVerifying] = useState(false);
  const [isVerified, setIsVerified] = useState(false);
  const [verifiedGstin, setVerifiedGstin] = useState('');
  const [verifyError, setVerifyError] = useState<string | null>(null);

  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  // Close dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (stateDropdownRef.current && !stateDropdownRef.current.contains(e.target as Node)) {
        setIsStateOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Focus search input when state dropdown opens
  useEffect(() => {
    if (isStateOpen) {
      setTimeout(() => searchInputRef.current?.focus(), 50);
    } else {
      setStateSearch('');
    }
  }, [isStateOpen]);

  // Sync / Reset when modal opens
  useEffect(() => {
    if (isOpen) {
      setGstin(initialGstin || '');
      setVerifyError(null);
      setSaveError(null);
      setIsVerified(false);
      setVerifiedGstin('');
      setIsStateOpen(false);
      setStateSearch('');
      if (!initialGstin) {
        setPartyName('');
        setAddress('');
        setState('Haryana');
        setPhone('');
      }
    }
  }, [isOpen, initialGstin]);

  // Handle GSTIN Input Changes
  const handleGstinChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value.toUpperCase().replace(/[^0-9A-Z]/g, '').slice(0, 15);
    setGstin(val);
    setVerifyError(null);

    // If user modifies GSTIN after verification, reset verified badge
    if (isVerified && val !== verifiedGstin) {
      setIsVerified(false);
      setVerifiedGstin('');
    }
  };

  // Trigger GST Verification API (Auto-fill fields)
  const handleVerifyGst = async () => {
    const cleanGst = gstin.trim().toUpperCase();
    if (!cleanGst) {
      setVerifyError('Please enter a 15-digit GSTIN number to verify');
      return;
    }

    if (cleanGst.length !== 15) {
      setVerifyError('GSTIN must be exactly 15 characters');
      return;
    }

    setIsVerifying(true);
    setVerifyError(null);

    try {
      // 1. Check if GSTIN is already registered in our database
      const existing = await checkExistingPartyByGstin(cleanGst);
      if (existing) {
        setIsVerified(false);
        setVerifyError(
          `Yeh GST number pehle se "${existing.party_name}" ke naam se registered hai. Naya party create karne ki zaroorat nahi hai. Agar iske info me koi galti hai toh kripya Admin se contact karein.`
        );
        setIsVerifying(false);
        return;
      }

      const res = await fetch('/api/verify-gst', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ gstin: cleanGst }),
      });

      const data = await res.json();

      if (!res.ok || !data.success) {
        throw new Error(data.error || 'GST verification failed');
      }

      // Populate verified fields — keeping them fully editable by the user
      const fetchedName = data.data.tradeName || data.data.legalName || '';
      if (fetchedName) {
        setPartyName(fetchedName);
      }
      if (data.data.address) {
        setAddress(data.data.address);
      }
      if (data.data.state) {
        // Match state name cleanly from list
        const rawState = data.data.state.trim().toLowerCase();
        const matched = INDIAN_STATES.find(
          (s) =>
            s.name.toLowerCase() === rawState ||
            s.name.toLowerCase().includes(rawState) ||
            rawState.includes(s.name.toLowerCase()) ||
            s.code === cleanGst.slice(0, 2)
        );
        setState(matched ? matched.name : data.data.state);
      }

      setIsVerified(true);
      setVerifiedGstin(cleanGst);
    } catch (err: any) {
      setIsVerified(false);
      setVerifyError(err.message || 'Invalid GSTIN or verification failed');
    } finally {
      setIsVerifying(false);
    }
  };

  // Submit and save to database (Works for both GST and Non-GST parties)
  const handleSaveParty = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!partyName.trim()) {
      setSaveError('Please enter Party / Business Name');
      return;
    }

    if (phone.length > 0 && phone.length !== 10) {
      setSaveError('Phone number must be exactly 10 digits');
      return;
    }

    const finalGstin = gstin.trim().toUpperCase();

    // Prevent duplicate GST save
    if (finalGstin) {
      const existing = await checkExistingPartyByGstin(finalGstin);
      if (existing) {
        setSaveError(
          `Yeh GST number pehle se "${existing.party_name}" ke naam se registered hai. Naya party create nahi kiya ja sakta. Agar iske info me koi galti hai toh kripya Admin se contact karein.`
        );
        return;
      }
    }

    setIsSaving(true);
    setSaveError(null);

    try {
      const created = await addParty({
        party_name: partyName.trim(),
        gstin: finalGstin || undefined,
        address: address.trim() || undefined,
        phone: phone.trim() || undefined,
        state: state.trim() || undefined,
      });

      // Reset internal states
      setGstin('');
      setPartyName('');
      setAddress('');
      setState('Haryana');
      setPhone('');
      setIsVerified(false);
      setVerifiedGstin('');

      if (onSuccess) {
        onSuccess(created);
      }
      onClose();
    } catch (err: any) {
      setSaveError(err.message || 'Failed to save party in database');
    } finally {
      setIsSaving(false);
    }
  };

  // Filter states by search input
  const filteredStates = INDIAN_STATES.filter(
    (s) =>
      s.name.toLowerCase().includes(stateSearch.toLowerCase()) ||
      s.code.includes(stateSearch)
  );

  // Validation: Only partyName is required, phone if entered must be 10 digits
  const isPhoneValid = phone.length === 0 || phone.length === 10;
  const canSave = partyName.trim().length > 0 && isPhoneValid && !isSaving && !isVerifying;

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 overflow-y-auto">
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/70 backdrop-blur-md transition-opacity"
          />

          {/* Modal Card */}
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 15 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 15 }}
            transition={{ type: 'spring', duration: 0.35, bounce: 0 }}
            className="relative w-full max-w-lg sm:max-w-2xl bg-white dark:bg-gray-900 backdrop-blur-2xl border border-gray-200 dark:border-gray-800 rounded-2xl sm:rounded-3xl shadow-2xl overflow-visible z-10 my-auto"
          >
            {/* Modal Header (Spacious & Clean) */}
            <div className="flex items-center justify-between px-4 sm:px-6 py-3.5 sm:py-5 border-b border-gray-100 dark:border-gray-800/80 bg-gradient-to-r from-blue-50/60 to-indigo-50/60 dark:from-blue-950/30 dark:to-indigo-950/30 rounded-t-2xl sm:rounded-t-3xl">
              <div className="flex items-center space-x-3 sm:space-x-4">
                <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-xl sm:rounded-2xl bg-blue-600/10 dark:bg-blue-500/20 border border-blue-500/20 flex items-center justify-center text-blue-600 dark:text-blue-400 shrink-0 shadow-sm">
                  <Building2 className="w-5 h-5 sm:w-6 sm:h-6" />
                </div>
                <div>
                  <h3 className="text-lg sm:text-xl font-bold text-gray-900 dark:text-white tracking-tight flex items-center gap-2">
                    Create Business Party
                  </h3>
                  <p className="text-[11px] sm:text-xs text-gray-500 dark:text-gray-400 mt-0.5 leading-normal font-normal">
                    Add registered business with GST auto-fill or non-GST retail client
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="p-2 rounded-xl sm:rounded-2xl text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body Form */}
            <form onSubmit={handleSaveParty} className="p-4 sm:p-6 space-y-3 sm:space-y-4">
              {/* Field 1: GSTIN + Verify Button */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-gray-300 flex items-center gap-1">
                    GSTIN Number
                    <span className="text-[11px] font-normal text-gray-400 dark:text-gray-500">
                      (Optional)
                    </span>
                  </label>
                  {isVerified ? (
                    <span className="inline-flex items-center text-xs font-semibold text-emerald-600 dark:text-emerald-400 gap-1 bg-emerald-50 dark:bg-emerald-950/50 px-2 py-0.5 rounded-full border border-emerald-200 dark:border-emerald-800/60">
                      <CheckCircle2 className="w-3.5 h-3.5" /> GST Verified
                    </span>
                  ) : (
                    <span className="text-[11px] text-gray-400 font-medium">15 Characters</span>
                  )}
                </div>

                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <input
                      type="text"
                      value={gstin}
                      onChange={handleGstinChange}
                      placeholder="e.g. 06CLEPK4084K1ZV (Optional)"
                      maxLength={15}
                      className={`w-full px-3.5 sm:px-4 py-2 sm:py-2.5 bg-gray-50 dark:bg-gray-800/80 border rounded-xl font-mono text-xs sm:text-sm font-semibold tracking-wider transition-all uppercase placeholder:normal-case placeholder:font-sans placeholder:font-normal placeholder:tracking-normal focus:outline-none focus:ring-2 ${
                        isVerified
                          ? 'border-emerald-500 dark:border-emerald-500/80 text-emerald-900 dark:text-emerald-300 focus:ring-emerald-500/20'
                          : verifyError
                          ? 'border-red-500 dark:border-red-500 text-red-900 dark:text-red-300 focus:ring-red-500/20'
                          : 'border-gray-200 dark:border-gray-700 text-gray-900 dark:text-white focus:ring-blue-500/20 focus:border-blue-500'
                      }`}
                    />
                    {isVerified && (
                      <div className="absolute right-3 top-1/2 -translate-y-1/2 text-emerald-500">
                        <FileCheck2 className="w-4 h-4" />
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={handleVerifyGst}
                    disabled={isVerifying || gstin.trim().length !== 15}
                    className={`px-3 sm:px-4 py-2 sm:py-2.5 rounded-xl font-bold text-xs sm:text-sm flex items-center gap-1.5 transition-all shadow-sm shrink-0 ${
                      isVerified
                        ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                        : 'bg-blue-600 hover:bg-blue-700 text-white disabled:opacity-40 disabled:cursor-not-allowed'
                    }`}
                  >
                    {isVerifying ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Verifying...</span>
                      </>
                    ) : isVerified ? (
                      <>
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Re-Verify</span>
                      </>
                    ) : (
                      <>
                        <ShieldCheck className="w-4 h-4" />
                        <span>Verify GST</span>
                      </>
                    )}
                  </button>
                </div>

                {verifyError && (
                  <p className="mt-1.5 text-xs text-red-600 dark:text-red-400 flex items-center gap-1">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    {verifyError}
                  </p>
                )}
              </div>

              {/* Field 2: Business / Party Name (Fully Editable) */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-gray-300">
                    Party / Business Name <span className="text-red-500">*</span>
                  </label>
                  {isVerified && (
                    <span className="text-[11px] text-emerald-600 dark:text-emerald-400 font-medium flex items-center gap-1">
                      <Edit3 className="w-3 h-3" /> Auto-filled
                    </span>
                  )}
                </div>
                <div className="relative">
                  <input
                    type="text"
                    value={partyName}
                    onChange={(e) => setPartyName(e.target.value)}
                    placeholder="Enter Party Name / Business Name (e.g. Sharma Interiors)"
                    className="w-full px-3.5 sm:px-4 py-2 sm:py-2.5 rounded-xl text-xs sm:text-sm font-semibold border bg-gray-50 dark:bg-gray-800/80 border-gray-200 dark:border-gray-700 text-gray-900 dark:text-white placeholder:text-gray-400 dark:placeholder:text-gray-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all"
                  />
                  {partyName.trim().length > 0 && (
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400">
                      <UserCheck className="w-4 h-4 text-emerald-500" />
                    </span>
                  )}
                </div>
              </div>

              {/* Field 3: Address (Fully Editable) */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-gray-300">
                    Address <span className="text-gray-400 font-normal text-[11px]">(Optional)</span>
                  </label>
                  {isVerified && address && (
                    <span className="text-[11px] text-emerald-600 dark:text-emerald-400 font-medium flex items-center gap-1">
                      <Edit3 className="w-3 h-3" /> Auto-filled
                    </span>
                  )}
                </div>
                <div className="relative">
                  <textarea
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    rows={2}
                    placeholder="Enter full address / shop location..."
                    className="w-full px-3.5 sm:px-4 py-2 rounded-xl text-xs sm:text-sm border bg-gray-50 dark:bg-gray-800/80 border-gray-200 dark:border-gray-700 text-gray-900 dark:text-white placeholder:text-gray-400 dark:placeholder:text-gray-500 resize-none focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all leading-relaxed"
                  />
                  <div className="absolute right-3 bottom-2.5 text-gray-400">
                    <MapPin className="w-4 h-4" />
                  </div>
                </div>
              </div>

              {/* Grid 2-cols: State & Phone */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                {/* Field 4: State / Place of Supply (Custom Elegant Dropdown) */}
                <div className="relative" ref={stateDropdownRef}>
                  <label className="block text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-gray-300 mb-1">
                    State / Place of Supply
                  </label>

                  {/* Trigger Button */}
                  <button
                    type="button"
                    onClick={() => setIsStateOpen(!isStateOpen)}
                    className="w-full px-3.5 sm:px-4 py-2 sm:py-2.5 bg-gray-50 dark:bg-gray-800/80 border border-gray-200 dark:border-gray-700 rounded-xl text-xs sm:text-sm font-semibold text-gray-900 dark:text-white flex items-center justify-between gap-2 hover:border-blue-500/50 focus:outline-none focus:ring-2 focus:ring-blue-500/20 transition-all text-left"
                  >
                    <div className="flex items-center gap-2 truncate">
                      <Globe2 className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                      <span className="truncate">{state || 'Select State'}</span>
                    </div>
                    <ChevronDown
                      className={`w-4 h-4 text-gray-400 transition-transform duration-200 shrink-0 ${
                        isStateOpen ? 'rotate-180 text-blue-600' : ''
                      }`}
                    />
                  </button>

                  {/* Dropdown Menu Popup (Opens Upward) */}
                  <AnimatePresence>
                    {isStateOpen && (
                      <motion.div
                        initial={{ opacity: 0, y: 6, scale: 0.98 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: 6, scale: 0.98 }}
                        transition={{ duration: 0.15 }}
                        className="absolute left-0 right-0 bottom-full mb-1.5 z-50 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700/80 rounded-2xl shadow-2xl overflow-hidden backdrop-blur-xl"
                      >
                        {/* Search Box */}
                        <div className="p-2 border-b border-gray-100 dark:border-gray-800 bg-gray-50/70 dark:bg-gray-800/50">
                          <div className="relative">
                            <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                            <input
                              ref={searchInputRef}
                              type="text"
                              value={stateSearch}
                              onChange={(e) => setStateSearch(e.target.value)}
                              placeholder="Search state name or code..."
                              className="w-full pl-8 pr-3 py-1.5 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-lg text-xs font-medium text-gray-900 dark:text-white placeholder:text-gray-400 focus:outline-none focus:border-blue-500"
                            />
                          </div>
                        </div>

                        {/* States List (Alphabetical) */}
                        <div className="max-h-52 overflow-y-auto p-1 divide-y divide-gray-50 dark:divide-gray-800/30">
                          {filteredStates.length === 0 ? (
                            <div className="py-4 text-center text-xs text-gray-400">
                              No state found
                            </div>
                          ) : (
                            filteredStates.map((st) => {
                              const isSelected = state.toLowerCase() === st.name.toLowerCase();
                              return (
                                <button
                                  key={st.code}
                                  type="button"
                                  onClick={() => {
                                    setState(st.name);
                                    setIsStateOpen(false);
                                  }}
                                  className={`w-full px-3 py-2 rounded-xl text-left text-xs flex items-center justify-between transition-colors ${
                                    isSelected
                                      ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 font-bold'
                                      : 'text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800/60'
                                  }`}
                                >
                                  <div className="flex items-center gap-2">
                                    <span>{st.name}</span>
                                    <span className="text-[10px] font-mono font-medium px-1.5 py-0.5 rounded bg-gray-100 dark:bg-gray-800 text-gray-500 dark:text-gray-400 border border-gray-200/60 dark:border-gray-700/60">
                                      {st.code}
                                    </span>
                                  </div>
                                  {isSelected && (
                                    <Check className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                                  )}
                                </button>
                              );
                            })
                          )}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>

                {/* Field 5: Phone Number */}
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-gray-300">
                      Phone Number <span className="text-gray-400 font-normal text-[11px]">(Optional)</span>
                    </label>
                    {phone.length > 0 && (
                      <span className={`text-[11px] font-mono font-bold ${phone.length === 10 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-500'}`}>
                        {phone.length}/10 digits
                      </span>
                    )}
                  </div>

                  <div className="relative">
                    <div className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 font-semibold text-xs">
                      +91
                    </div>
                    <input
                      type="tel"
                      value={phone}
                      maxLength={10}
                      onChange={(e) => {
                        const numericVal = e.target.value.replace(/\D/g, '').slice(0, 10);
                        setPhone(numericVal);
                      }}
                      placeholder="9876543210"
                      className={`w-full pl-11 pr-3.5 py-2 sm:py-2.5 bg-gray-50 dark:bg-gray-800/80 border rounded-xl text-xs sm:text-sm font-semibold tracking-wide text-gray-900 dark:text-white placeholder:text-gray-400 placeholder:font-normal focus:outline-none focus:ring-2 transition-all ${
                        phone.length > 0 && phone.length !== 10
                          ? 'border-red-500 focus:ring-red-500/20 text-red-600 dark:text-red-400'
                          : 'border-gray-200 dark:border-gray-700 focus:ring-blue-500/20 focus:border-blue-500'
                      }`}
                    />
                    <div className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400">
                      <Phone className="w-4 h-4" />
                    </div>
                  </div>
                </div>
              </div>

              {/* Strict 10-digit error message */}
              {phone.length > 0 && phone.length !== 10 && (
                <p className="text-xs text-red-600 dark:text-red-400 flex items-center gap-1">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  Phone number must be exactly 10 digits
                </p>
              )}

              {/* Save Error Display */}
              {saveError && (
                <div className="p-2.5 sm:p-3 rounded-xl bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/20 text-xs text-red-600 dark:text-red-400 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{saveError}</span>
                </div>
              )}

              {/* Modal Footer / Actions */}
              <div className="pt-2 sm:pt-3 border-t border-gray-100 dark:border-gray-800 flex items-center justify-end gap-2 sm:gap-3">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-3.5 sm:px-4 py-2 sm:py-2.5 rounded-xl text-xs sm:text-sm font-bold text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!canSave}
                  className="px-5 sm:px-6 py-2 sm:py-2.5 rounded-xl text-xs sm:text-sm font-bold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-40 disabled:cursor-not-allowed transition-all shadow-lg shadow-blue-600/20 flex items-center gap-2"
                >
                  {isSaving ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Saving...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-4 h-4" />
                      <span>Save Party</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}


