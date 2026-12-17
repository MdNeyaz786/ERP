'use client';

import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Truck,
  X,
  AlertCircle,
  FileText,
  CheckCircle2,
  Building2,
  MapPin,
  ArrowRight,
} from 'lucide-react';

interface EwayBillModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (data: {
    vehicle_number: string;
    transporter_name?: string;
    distance_km?: number;
    eway_bill_number?: string;
  }) => void;
  grandTotal: number;
  isInterState?: boolean;
  initialVehicleNumber?: string;
  initialTransporterName?: string;
  initialEwayBillNumber?: string;
  isSubmitting?: boolean;
}

// Indian vehicle registration number regex:
// e.g. HR26DQ1234, DL-01-AB-1234, MH 12 5678, UP32AZ0001, DL1C1234
const VEHICLE_REGEX = /^[A-Z]{2}[ -]?[0-9]{1,2}[ -]?[A-Z]{0,3}[ -]?[0-9]{4}$/i;

// 12-Digit numeric E-Way Bill regex
const EWAY_12_DIGIT_REGEX = /^\d{12}$/;

export default function EwayBillModal({
  isOpen,
  onClose,
  onSubmit,
  grandTotal,
  isInterState = false,
  initialVehicleNumber = '',
  initialTransporterName = '',
  initialEwayBillNumber = '',
  isSubmitting = false,
}: EwayBillModalProps) {
  const [vehicleNumber, setVehicleNumber] = useState(initialVehicleNumber);
  const [ewayBillNumber, setEwayBillNumber] = useState(initialEwayBillNumber);
  const [transporterName, setTransporterName] = useState(initialTransporterName);
  const [distanceKm, setDistanceKm] = useState<number | ''>(50);
  const [vehicleTouched, setVehicleTouched] = useState(false);
  const [ewayTouched, setEwayTouched] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setVehicleNumber(initialVehicleNumber || '');
      setEwayBillNumber(initialEwayBillNumber || '');
      setTransporterName(initialTransporterName || '');
      setVehicleTouched(false);
      setEwayTouched(false);
    }
  }, [isOpen, initialVehicleNumber, initialTransporterName, initialEwayBillNumber]);

  // Vehicle validation
  const cleanVehicle = vehicleNumber.trim().toUpperCase();
  const isVehicleValid = cleanVehicle.length > 0 && VEHICLE_REGEX.test(cleanVehicle);
  const showVehicleError = vehicleTouched && !isVehicleValid;

  // E-Way Bill Number validation (Strictly Mandatory: exactly 12 numeric digits)
  const cleanEway = ewayBillNumber.trim();
  const isEwayValid = cleanEway.length === 12 && EWAY_12_DIGIT_REGEX.test(cleanEway);
  const showEwayError = (ewayTouched || cleanEway.length > 0) && !isEwayValid;

  // Overall form validity
  const isFormValid = isVehicleValid && isEwayValid;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setVehicleTouched(true);
    setEwayTouched(true);
    if (!isFormValid) return;

    onSubmit({
      vehicle_number: cleanVehicle,
      eway_bill_number: cleanEway,
      transporter_name: transporterName.trim() || undefined,
      distance_km: typeof distanceKm === 'number' && distanceKm > 0 ? distanceKm : undefined,
    });
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 overflow-y-auto font-sans">
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/70 backdrop-blur-sm transition-opacity"
          />

          {/* Modal Card - Corporate ERP Aesthetic */}
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 10 }}
            transition={{ duration: 0.15, ease: 'easeOut' }}
            className="relative w-full max-w-lg bg-white dark:bg-gray-900 rounded-xl shadow-2xl border border-gray-300 dark:border-gray-700 overflow-hidden z-10"
          >
            {/* Header - Serious Corporate Slate */}
            <div className="px-5 py-4 bg-gray-900 text-white border-b border-gray-800 flex items-center justify-between">
              <div className="flex items-center space-x-3">
                <div className="w-8 h-8 rounded-lg bg-blue-600 flex items-center justify-center text-white shrink-0 shadow-sm">
                  <Truck className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold tracking-tight text-white uppercase">
                    E-Way Bill & Transport Dispatch
                  </h3>
                  <p className="text-[11px] text-gray-400">
                    Statutory GST Compliance Details
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                className="p-1.5 rounded-lg text-gray-400 hover:text-white hover:bg-gray-800 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Consignment Overview Bar */}
            <div className="px-5 py-2.5 bg-gray-100 dark:bg-gray-800/80 border-b border-gray-200 dark:border-gray-700 flex items-center justify-between text-xs">
              <div className="flex items-center space-x-2">
                <span className="text-gray-600 dark:text-gray-400 font-medium">Consignment Value:</span>
                <span className="font-bold font-mono text-gray-900 dark:text-white">
                  ₹{grandTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                </span>
              </div>
              <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-gray-200 dark:bg-gray-700 text-gray-800 dark:text-gray-200">
                {isInterState ? 'Inter-State (IGST)' : 'Intra-State (CGST + SGST)'}
              </span>
            </div>

            {/* Form Fields */}
            <form onSubmit={handleSubmit} className="p-5 space-y-4">
              {/* Vehicle Number (Mandatory) */}
              <div>
                <div className="flex justify-between items-center mb-1">
                  <label className="block text-xs font-bold text-gray-800 dark:text-gray-200 uppercase tracking-wide">
                    Vehicle Number <span className="text-red-500">*</span>
                  </label>
                  <span className="text-[11px] text-gray-400 font-mono">
                    e.g. HR26DQ1234
                  </span>
                </div>

                <div className="relative">
                  <input
                    type="text"
                    required
                    autoFocus
                    placeholder="HR26DQ1234"
                    value={vehicleNumber}
                    onChange={(e) => {
                      setVehicleNumber(e.target.value.toUpperCase());
                      if (!vehicleTouched) setVehicleTouched(true);
                    }}
                    onBlur={() => setVehicleTouched(true)}
                    className={`w-full px-3 py-2 rounded-lg bg-gray-50 dark:bg-gray-800 border text-xs font-bold font-mono tracking-wider uppercase outline-none transition-colors ${
                      showVehicleError
                        ? 'border-red-500 text-red-700 dark:text-red-300 focus:ring-1 focus:ring-red-500 bg-red-50/50 dark:bg-red-950/20'
                        : isVehicleValid
                        ? 'border-emerald-500 text-gray-900 dark:text-white focus:ring-1 focus:ring-emerald-500'
                        : 'border-gray-300 dark:border-gray-700 text-gray-900 dark:text-white focus:border-blue-600 focus:bg-white dark:focus:bg-gray-800'
                    }`}
                  />
                  {isVehicleValid && (
                    <div className="absolute right-3 top-1/2 -translate-y-1/2 text-emerald-500 pointer-events-none">
                      <CheckCircle2 className="w-4 h-4" />
                    </div>
                  )}
                </div>

                {showVehicleError && (
                  <div className="flex items-center gap-1 text-[11px] text-red-600 dark:text-red-400 font-medium mt-1">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>Enter a valid Indian vehicle number (e.g. HR26DQ1234 or DL01AB1234).</span>
                  </div>
                )}
              </div>

              {/* Govt E-Way Bill Number (Strictly Mandatory) */}
              <div>
                <div className="flex justify-between items-center mb-1">
                  <label className="block text-xs font-bold text-gray-800 dark:text-gray-200 uppercase tracking-wide">
                    Govt E-Way Bill Number <span className="text-red-500">*</span>
                  </label>
                  <span className="text-[11px] font-bold text-amber-600 dark:text-amber-400 font-mono">
                    12-Digit Numeric (Mandatory)
                  </span>
                </div>

                <div className="relative">
                  <input
                    type="text"
                    required
                    maxLength={12}
                    placeholder="12-digit numeric E-Way Bill No."
                    value={ewayBillNumber}
                    onChange={(e) => {
                      const val = e.target.value.replace(/\D/g, '');
                      setEwayBillNumber(val);
                      if (!ewayTouched) setEwayTouched(true);
                    }}
                    onBlur={() => setEwayTouched(true)}
                    className={`w-full px-3 py-2 rounded-lg bg-gray-50 dark:bg-gray-800 border text-xs font-bold font-mono tracking-widest outline-none transition-colors ${
                      showEwayError
                        ? 'border-red-500 text-red-700 dark:text-red-300 focus:ring-1 focus:ring-red-500 bg-red-50/50 dark:bg-red-950/20'
                        : isEwayValid
                        ? 'border-emerald-500 text-gray-900 dark:text-white focus:ring-1 focus:ring-emerald-500'
                        : 'border-gray-300 dark:border-gray-700 text-gray-900 dark:text-white focus:border-blue-600 focus:bg-white dark:focus:bg-gray-800'
                    }`}
                  />
                  {isEwayValid && (
                    <div className="absolute right-3 top-1/2 -translate-y-1/2 text-emerald-500 pointer-events-none">
                      <CheckCircle2 className="w-4 h-4" />
                    </div>
                  )}
                </div>

                {showEwayError ? (
                  <div className="flex items-center gap-1 text-[11px] text-red-600 dark:text-red-400 font-medium mt-1">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>E-Way Bill Number is mandatory and must be exactly 12 numeric digits ({cleanEway.length}/12 entered).</span>
                  </div>
                ) : (
                  <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-1">
                    Enter the official 12-digit government E-Way Bill acknowledgement number.
                  </p>
                )}
              </div>

              {/* Grid: Transporter Name & Distance (KM) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div>
                  <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">
                    Transporter Name
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. V-Trans / Own Fleet"
                    value={transporterName}
                    onChange={(e) => setTransporterName(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-gray-50 dark:bg-gray-800 border border-gray-300 dark:border-gray-700 text-xs font-medium text-gray-900 dark:text-white outline-none focus:border-blue-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">
                    Distance (KM)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={4000}
                    placeholder="50"
                    value={distanceKm === '' ? '' : distanceKm}
                    onChange={(e) => {
                      const val = e.target.value === '' ? '' : parseInt(e.target.value, 10);
                      setDistanceKm(val);
                    }}
                    className="w-full px-3 py-2 rounded-lg bg-gray-50 dark:bg-gray-800 border border-gray-300 dark:border-gray-700 text-xs font-medium text-gray-900 dark:text-white outline-none focus:border-blue-600 font-mono"
                  />
                </div>
              </div>

              {/* Action Buttons */}
              <div className="pt-3 border-t border-gray-200 dark:border-gray-800 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={onClose}
                  disabled={isSubmitting}
                  className="px-4 py-2 rounded-lg text-xs font-bold text-gray-700 dark:text-gray-300 bg-gray-100 hover:bg-gray-200 dark:bg-gray-800 dark:hover:bg-gray-700 transition-colors"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={!isFormValid || isSubmitting}
                  className={`px-5 py-2 rounded-lg text-xs font-bold text-white flex items-center shadow-sm transition-all ${
                    isFormValid && !isSubmitting
                      ? 'bg-blue-600 hover:bg-blue-700 active:bg-blue-800 cursor-pointer'
                      : 'bg-gray-300 dark:bg-gray-800 text-gray-500 dark:text-gray-600 cursor-not-allowed'
                  }`}
                >
                  <FileText className="w-3.5 h-3.5 mr-1.5" />
                  <span>{isSubmitting ? 'Processing Dispatch...' : 'Generate & Dispatch Stock'}</span>
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
