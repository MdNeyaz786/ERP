'use client';

import React, { useState, useEffect, useTransition, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Building2,
  Landmark,
  FileSpreadsheet,
  ShieldCheck,
  Save,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Eye,
  EyeOff,
  QrCode,
  Sparkles,
  Phone,
  Mail,
  MapPin,
  FileText,
  Lock,
  KeyRound,
  User,
  CreditCard,
  Hash,
  Plus,
  Trash2,
  Edit3,
  Upload,
  Image as ImageIcon,
  Check,
  X,
  Power,
  RefreshCw,
} from 'lucide-react';
import {
  getAllCompanies,
  createCompany,
  updateCompany,
  deleteCompany,
  toggleCompanyActive,
} from '@/app/actions/settings';
import type { CompanySettings } from '@/types/erp';

export default function AdminSettingsPage() {
  const [companies, setCompanies] = useState<CompanySettings[]>([]);
  const [loading, setLoading] = useState(true);
  const [isPending, startTransition] = useTransition();
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Modal State for Add / Edit Company
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingCompanyId, setEditingCompanyId] = useState<number | null>(null);
  const [deleteConfirmId, setDeleteConfirmId] = useState<number | null>(null);
  const [showPassword, setShowPassword] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  // Form State
  const [formData, setFormData] = useState<{
    company_name: string;
    address: string;
    phone: string;
    email: string;
    gstin: string;
    state: string;
    logo_url: string;
    bank_name: string;
    account_no: string;
    ifsc_code: string;
    account_holder: string;
    upi_id: string;
    terms_conditions: string;
    eway_username: string;
    eway_password: string;
    is_active: boolean;
  }>({
    company_name: '',
    address: '',
    phone: '',
    email: '',
    gstin: '',
    state: '06-Haryana',
    logo_url: '',
    bank_name: '',
    account_no: '',
    ifsc_code: '',
    account_holder: '',
    upi_id: '',
    terms_conditions: '1. Goods once sold will not be taken back.\n2. Cartage as per actuals extra.',
    eway_username: '',
    eway_password: '',
    is_active: true,
  });

  const loadCompanies = async () => {
    setLoading(true);
    try {
      const data = await getAllCompanies();
      setCompanies(data);
    } catch (err) {
      console.error('Failed to load companies:', err);
      setToast({ type: 'error', message: 'Failed to load company profiles.' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCompanies();
  }, []);

  const openAddModal = () => {
    setEditingCompanyId(null);
    setFormData({
      company_name: '',
      address: '',
      phone: '',
      email: '',
      gstin: '',
      state: '06-Haryana',
      logo_url: '',
      bank_name: '',
      account_no: '',
      ifsc_code: '',
      account_holder: '',
      upi_id: '',
      terms_conditions: '1. Goods once sold will not be taken back.\n2. Cartage as per actuals extra.',
      eway_username: '',
      eway_password: '',
      is_active: true,
    });
    setIsModalOpen(true);
  };

  const openEditModal = (comp: CompanySettings) => {
    setEditingCompanyId(comp.id);
    setFormData({
      company_name: comp.company_name || '',
      address: comp.address || '',
      phone: comp.phone || '',
      email: comp.email || '',
      gstin: comp.gstin || '',
      state: comp.state || '06-Haryana',
      logo_url: comp.logo_url || '',
      bank_name: comp.bank_name || '',
      account_no: comp.account_no || '',
      ifsc_code: comp.ifsc_code || '',
      account_holder: comp.account_holder || '',
      upi_id: comp.upi_id || '',
      terms_conditions: comp.terms_conditions || '1. Goods once sold will not be taken back.\n2. Cartage as per actuals extra.',
      eway_username: comp.eway_username || '',
      eway_password: comp.eway_password || '',
      is_active: comp.is_active !== false,
    });
    setIsModalOpen(true);
  };

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Max 500 KB validation
    const maxSizeBytes = 500 * 1024;
    if (file.size > maxSizeBytes) {
      setToast({
        type: 'error',
        message: `Logo file size (${(file.size / 1024).toFixed(1)} KB) exceeds the 500 KB limit. Please choose a smaller image.`,
      });
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    const reader = new FileReader();
    reader.onload = (uploadEvent) => {
      const base64 = uploadEvent.target?.result as string;
      if (base64) {
        setFormData((prev) => ({ ...prev, logo_url: base64 }));
        setToast({ type: 'success', message: 'Logo uploaded successfully!' });
        setTimeout(() => setToast(null), 2500);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleRemoveLogo = () => {
    setFormData((prev) => ({ ...prev, logo_url: '' }));
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleToggleActive = (comp: CompanySettings) => {
    const newStatus = comp.is_active === false ? true : false;
    startTransition(async () => {
      try {
        const res = await toggleCompanyActive(comp.id, newStatus);
        if (res.success) {
          setCompanies((prev) =>
            prev.map((c) => (c.id === comp.id ? { ...c, is_active: newStatus } : c))
          );
          setToast({
            type: 'success',
            message: `${comp.company_name} is now ${newStatus ? 'Active' : 'Inactive'}.`,
          });
          setTimeout(() => setToast(null), 3000);
        } else {
          setToast({ type: 'error', message: res.error || 'Failed to update status.' });
        }
      } catch (err: any) {
        setToast({ type: 'error', message: err?.message || 'Server error.' });
      }
    });
  };

  const handleDelete = (id: number) => {
    startTransition(async () => {
      try {
        const res = await deleteCompany(id);
        if (res.success) {
          setCompanies((prev) => prev.filter((c) => c.id !== id));
          setDeleteConfirmId(null);
          setToast({ type: 'success', message: 'Company profile deleted successfully.' });
          setTimeout(() => setToast(null), 3000);
        } else {
          setToast({ type: 'error', message: res.error || 'Failed to delete.' });
        }
      } catch (err: any) {
        setToast({ type: 'error', message: err?.message || 'Server error.' });
      }
    });
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setToast(null);

    startTransition(async () => {
      try {
        if (editingCompanyId) {
          const res = await updateCompany(editingCompanyId, formData);
          if (res.success && res.data) {
            setCompanies((prev) =>
              prev.map((c) => (c.id === editingCompanyId ? res.data! : c))
            );
            setIsModalOpen(false);
            setToast({ type: 'success', message: 'Company profile updated successfully!' });
            setTimeout(() => setToast(null), 3500);
          } else {
            setToast({ type: 'error', message: res.error || 'Failed to update company.' });
          }
        } else {
          const res = await createCompany(formData);
          if (res.success && res.data) {
            setCompanies((prev) => [...prev, res.data!]);
            setIsModalOpen(false);
            setToast({ type: 'success', message: 'New company profile added successfully!' });
            setTimeout(() => setToast(null), 3500);
          } else {
            setToast({ type: 'error', message: res.error || 'Failed to create company.' });
          }
        }
      } catch (err: any) {
        setToast({ type: 'error', message: err?.message || 'Unexpected server error.' });
      }
    });
  };

  const activeCount = companies.filter((c) => c.is_active !== false).length;

  if (loading) {
    return (
      <div className="min-h-[70vh] flex flex-col items-center justify-center text-gray-400">
        <Loader2 className="w-9 h-9 animate-spin text-blue-600 mb-3" />
        <p className="text-sm font-semibold tracking-wide">Loading Company Profiles...</p>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 animate-in fade-in slide-in-from-bottom-3 duration-300 font-sans">
      {/* Header */}
      <div className="mb-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-gray-200 dark:border-gray-800">
        <div className="flex items-center space-x-3">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-600 flex items-center justify-center text-white shadow-lg shadow-blue-500/25">
            <Building2 className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl sm:text-3xl font-extrabold text-gray-900 dark:text-white tracking-tight">
                Company Profiles & Billing Entities
              </h1>
              <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300">
                {activeCount} Active
              </span>
            </div>
            <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400 mt-0.5">
              Manage enterprise identities, logos (&lt;500KB), bank details, and active billing options.
            </p>
          </div>
        </div>

        {/* Add Company Button */}
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex items-center justify-center px-4 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white text-xs font-bold shadow-md shadow-blue-600/20 transition-all active:scale-95 cursor-pointer"
          >
            <Plus className="w-4 h-4 mr-1.5" />
            <span>Add New Company</span>
          </button>
        </div>
      </div>

      {/* Floating Status Toast */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className={`mb-6 p-4 rounded-2xl flex items-center justify-between border shadow-lg ${
              toast.type === 'success'
                ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                : 'bg-red-50 dark:bg-red-950/50 border-red-200 dark:border-red-800 text-red-800 dark:text-red-200'
            }`}
          >
            <div className="flex items-center space-x-3">
              {toast.type === 'success' ? (
                <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
              ) : (
                <AlertCircle className="w-5 h-5 text-red-600 dark:text-red-400 shrink-0" />
              )}
              <span className="text-xs sm:text-sm font-bold">{toast.message}</span>
            </div>
            <button
              onClick={() => setToast(null)}
              className="text-xs font-bold opacity-70 hover:opacity-100 uppercase tracking-wider ml-4 cursor-pointer"
            >
              Dismiss
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Companies Dashboard Grid */}
      {companies.length === 0 ? (
        <div className="bg-white dark:bg-gray-900 rounded-3xl border border-dashed border-gray-300 dark:border-gray-700 p-12 text-center max-w-xl mx-auto">
          <div className="w-14 h-14 rounded-2xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center mx-auto mb-4">
            <Building2 className="w-7 h-7" />
          </div>
          <h3 className="text-lg font-black text-gray-900 dark:text-white mb-1.5">
            No Company Profile Configured
          </h3>
          <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400 mb-6 leading-relaxed">
            Create your company profile with GSTIN, address, and banking details before generating Estimates or Delivery Challans.
          </p>
          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex items-center justify-center px-5 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white text-xs font-bold shadow-md shadow-blue-600/20 transition-all cursor-pointer"
          >
            <Plus className="w-4 h-4 mr-1.5" />
            <span>Create Company Profile</span>
          </button>
        </div>
      ) : (
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {companies.map((comp) => {
          const isActive = comp.is_active !== false;

          return (
            <div
              key={comp.id}
              className={`bg-white dark:bg-gray-900 rounded-2xl border transition-all flex flex-col justify-between overflow-hidden shadow-sm hover:shadow-md ${
                isActive
                  ? 'border-gray-200 dark:border-gray-800'
                  : 'border-gray-200 dark:border-gray-800 opacity-60 bg-gray-50/50 dark:bg-gray-900/40'
              }`}
            >
              {/* Card Header with Logo & Status */}
              <div className="p-5 border-b border-gray-100 dark:border-gray-800 bg-gray-50/60 dark:bg-gray-800/40 flex items-start justify-between gap-3">
                <div className="flex items-center space-x-3 min-w-0">
                  <div className="w-12 h-12 rounded-xl bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 p-1 flex items-center justify-center shrink-0 overflow-hidden shadow-xs">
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
                      <Building2 className="w-6 h-6 text-blue-600 dark:text-blue-400" />
                    )}
                  </div>

                  <div className="min-w-0">
                    <h3 className="text-sm font-black text-gray-900 dark:text-white uppercase truncate">
                      {comp.company_name}
                    </h3>
                    <p className="text-xs font-mono text-gray-500 dark:text-gray-400 truncate mt-0.5">
                      {comp.gstin ? `GST: ${comp.gstin}` : 'No GSTIN'}
                    </p>
                  </div>
                </div>

                {/* Active Toggle Badge */}
                <button
                  type="button"
                  onClick={() => handleToggleActive(comp)}
                  title={isActive ? 'Click to deactivate' : 'Click to activate'}
                  className={`px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider flex items-center gap-1 transition-all cursor-pointer ${
                    isActive
                      ? 'bg-emerald-100 dark:bg-emerald-950/80 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-200'
                      : 'bg-gray-200 dark:bg-gray-800 text-gray-600 dark:text-gray-400 hover:bg-gray-300'
                  }`}
                >
                  <span className={`w-1.5 h-1.5 rounded-full ${isActive ? 'bg-emerald-600' : 'bg-gray-400'}`} />
                  <span>{isActive ? 'Active' : 'Inactive'}</span>
                </button>
              </div>

              {/* Card Body with Details */}
              <div className="p-5 space-y-3 flex-1 text-xs text-gray-600 dark:text-gray-300">
                <div className="flex items-start space-x-2">
                  <MapPin className="w-3.5 h-3.5 text-gray-400 shrink-0 mt-0.5" />
                  <span className="line-clamp-2 leading-relaxed text-[11px]">{comp.address}</span>
                </div>

                <div className="grid grid-cols-2 gap-2 text-[11px]">
                  {comp.phone && (
                    <div className="flex items-center space-x-1.5 text-gray-500 dark:text-gray-400 truncate">
                      <Phone className="w-3 h-3 shrink-0" />
                      <span className="truncate">{comp.phone}</span>
                    </div>
                  )}
                  {comp.email && (
                    <div className="flex items-center space-x-1.5 text-gray-500 dark:text-gray-400 truncate">
                      <Mail className="w-3 h-3 shrink-0" />
                      <span className="truncate">{comp.email}</span>
                    </div>
                  )}
                </div>

                {comp.bank_name && (
                  <div className="p-2.5 rounded-xl bg-gray-50 dark:bg-gray-800/60 border border-gray-100 dark:border-gray-800 text-[10px] space-y-0.5">
                    <div className="font-bold text-gray-800 dark:text-gray-200 flex items-center gap-1">
                      <Landmark className="w-3 h-3 text-indigo-500" />
                      <span className="truncate">{comp.bank_name}</span>
                    </div>
                    <div className="text-gray-500 font-mono">
                      A/C: {comp.account_no} • IFSC: {comp.ifsc_code}
                    </div>
                  </div>
                )}
              </div>

              {/* Card Actions Footer */}
              <div className="p-3 bg-gray-50/80 dark:bg-gray-800/50 border-t border-gray-100 dark:border-gray-800 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => openEditModal(comp)}
                  className="flex-1 py-2 px-3 bg-white dark:bg-gray-800 hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-800 dark:text-gray-200 text-xs font-bold rounded-xl border border-gray-200 dark:border-gray-700 flex items-center justify-center gap-1.5 transition-all cursor-pointer shadow-xs"
                >
                  <Edit3 className="w-3.5 h-3.5 text-blue-500" />
                  <span>Edit Settings</span>
                </button>

                {deleteConfirmId === comp.id ? (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => handleDelete(comp.id)}
                      className="px-2.5 py-2 bg-red-600 hover:bg-red-700 text-white text-xs font-bold rounded-xl transition-all cursor-pointer"
                    >
                      Confirm
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteConfirmId(null)}
                      className="px-2 py-2 bg-gray-200 dark:bg-gray-700 text-gray-700 dark:text-gray-300 text-xs font-bold rounded-xl cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setDeleteConfirmId(comp.id)}
                    className="p-2 text-gray-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/50 rounded-xl transition-all cursor-pointer"
                    title="Delete Company Profile"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
      )}

      {/* ── ADD / EDIT COMPANY MODAL ────────────────────────────── */}
      <AnimatePresence>
        {isModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-black/60 backdrop-blur-sm overflow-y-auto">
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 15 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 15 }}
              className="relative w-full max-w-3xl bg-white dark:bg-gray-900 rounded-3xl shadow-2xl border border-gray-200 dark:border-gray-800 overflow-hidden font-sans my-8"
            >
              {/* Modal Header */}
              <div className="px-6 py-4 bg-gradient-to-r from-blue-600/10 via-indigo-600/10 to-transparent border-b border-gray-100 dark:border-gray-800 flex items-center justify-between">
                <div className="flex items-center space-x-3">
                  <div className="w-10 h-10 rounded-2xl bg-blue-600/15 text-blue-600 dark:text-blue-400 flex items-center justify-center shadow-xs">
                    <Building2 className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-black text-gray-900 dark:text-white">
                      {editingCompanyId ? 'Edit Company Profile' : 'Add New Company Profile'}
                    </h3>
                    <p className="text-xs text-gray-500 dark:text-gray-400">
                      Configure legal entity, logo (&lt;500KB), banking, and statutory info.
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="w-8 h-8 rounded-full bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white flex items-center justify-center transition-all cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Modal Form */}
              <form onSubmit={handleFormSubmit} className="p-6 space-y-6 max-h-[80vh] overflow-y-auto">
                {/* 1. Logo Upload Section */}
                <div className="p-4 rounded-2xl bg-gray-50 dark:bg-gray-800/50 border border-gray-200/80 dark:border-gray-700/80">
                  <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 uppercase tracking-wider mb-2">
                    Company Logo (Max 500 KB)
                  </label>

                  <div className="flex flex-col sm:flex-row items-center gap-4">
                    {/* Logo Preview Box */}
                    <div className="w-24 h-24 rounded-2xl bg-white dark:bg-gray-900 border-2 border-dashed border-gray-300 dark:border-gray-700 p-2 flex items-center justify-center overflow-hidden shrink-0 shadow-xs">
                      {formData.logo_url ? (
                        <img
                          src={formData.logo_url}
                          alt="Company Logo Preview"
                          className="w-full h-full object-contain"
                        />
                      ) : (
                        <ImageIcon className="w-8 h-8 text-gray-300 dark:text-gray-600" />
                      )}
                    </div>

                    {/* Upload Controls */}
                    <div className="flex-1 space-y-2 text-center sm:text-left">
                      <input
                        type="file"
                        ref={fileInputRef}
                        accept="image/png, image/jpeg, image/webp, image/svg+xml"
                        onChange={handleLogoUpload}
                        className="hidden"
                        id="logo-upload-input"
                      />
                      <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                        <label
                          htmlFor="logo-upload-input"
                          className="px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl shadow-xs inline-flex items-center gap-1.5 transition-all cursor-pointer active:scale-95"
                        >
                          <Upload className="w-3.5 h-3.5" />
                          <span>{formData.logo_url ? 'Change Logo' : 'Upload Logo'}</span>
                        </label>

                        {formData.logo_url && (
                          <button
                            type="button"
                            onClick={handleRemoveLogo}
                            className="px-3 py-2 bg-red-50 dark:bg-red-950/60 hover:bg-red-100 text-red-600 dark:text-red-400 text-xs font-bold rounded-xl border border-red-200 dark:border-red-800/60 transition-all cursor-pointer"
                          >
                            Remove Logo
                          </button>
                        )}
                      </div>
                      <p className="text-[11px] text-gray-500 dark:text-gray-400">
                        PNG, JPG, WebP, or SVG. Maximum file size: <b>500 KB</b>.
                      </p>
                    </div>
                  </div>
                </div>

                {/* 2. Business Profile Fields */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 uppercase tracking-wider mb-1">
                      Legal Company Name <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={formData.company_name}
                      onChange={(e) => setFormData({ ...formData, company_name: e.target.value })}
                      placeholder="e.g. YOUR COMPANY NAME"
                      className="w-full px-3.5 py-2.5 bg-gray-50 dark:bg-gray-800 border border-gray-300 dark:border-gray-700 rounded-xl text-sm font-bold text-gray-900 dark:text-white uppercase focus:ring-2 focus:ring-blue-500 outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 uppercase tracking-wider mb-1">
                      GSTIN Number <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={formData.gstin}
                      onChange={(e) => setFormData({ ...formData, gstin: e.target.value.toUpperCase() })}
                      placeholder="e.g. 22AAAAA0000A1Z5"
                      className="w-full px-3.5 py-2.5 bg-gray-50 dark:bg-gray-800 border border-gray-300 dark:border-gray-700 rounded-xl text-sm font-mono font-bold text-gray-900 dark:text-white uppercase focus:ring-2 focus:ring-blue-500 outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 uppercase tracking-wider mb-1">
                      State & POS <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={formData.state}
                      onChange={(e) => setFormData({ ...formData, state: e.target.value })}
                      placeholder="e.g. 06-Haryana"
                      className="w-full px-3.5 py-2.5 bg-gray-50 dark:bg-gray-800 border border-gray-300 dark:border-gray-700 rounded-xl text-sm font-bold text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 outline-none"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 uppercase tracking-wider mb-1">
                      Registered Office Address <span className="text-red-500">*</span>
                    </label>
                    <textarea
                      rows={2}
                      required
                      value={formData.address}
                      onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                      placeholder="Full official business address..."
                      className="w-full px-3.5 py-2.5 bg-gray-50 dark:bg-gray-800 border border-gray-300 dark:border-gray-700 rounded-xl text-sm text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 outline-none resize-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 uppercase tracking-wider mb-1">
                      Official Phone
                    </label>
                    <input
                      type="tel"
                      value={formData.phone}
                      onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                      placeholder="e.g. 9876543210"
                      className="w-full px-3.5 py-2.5 bg-gray-50 dark:bg-gray-800 border border-gray-300 dark:border-gray-700 rounded-xl text-sm text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 uppercase tracking-wider mb-1">
                      Official Email
                    </label>
                    <input
                      type="email"
                      value={formData.email}
                      onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                      placeholder="e.g. contact@company.com"
                      className="w-full px-3.5 py-2.5 bg-gray-50 dark:bg-gray-800 border border-gray-300 dark:border-gray-700 rounded-xl text-sm text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 outline-none"
                    />
                  </div>
                </div>

                {/* 3. Bank & Payment Info */}
                <div className="pt-4 border-t border-gray-200 dark:border-gray-800">
                  <h4 className="text-xs font-black text-gray-900 dark:text-white uppercase tracking-wider mb-3 flex items-center gap-1.5">
                    <Landmark className="w-4 h-4 text-indigo-500" />
                    <span>Banking & UPI Details</span>
                  </h4>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 uppercase tracking-wider mb-1">
                        Bank Name
                      </label>
                      <input
                        type="text"
                        value={formData.bank_name}
                        onChange={(e) => setFormData({ ...formData, bank_name: e.target.value })}
                        placeholder="e.g. HDFC BANK"
                        className="w-full px-3.5 py-2.5 bg-gray-50 dark:bg-gray-800 border border-gray-300 dark:border-gray-700 rounded-xl text-sm text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 uppercase tracking-wider mb-1">
                        Account Number
                      </label>
                      <input
                        type="text"
                        value={formData.account_no}
                        onChange={(e) => setFormData({ ...formData, account_no: e.target.value })}
                        placeholder="e.g. 1234567890"
                        className="w-full px-3.5 py-2.5 bg-gray-50 dark:bg-gray-800 border border-gray-300 dark:border-gray-700 rounded-xl text-sm font-mono text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 uppercase tracking-wider mb-1">
                        IFSC Code
                      </label>
                      <input
                        type="text"
                        value={formData.ifsc_code}
                        onChange={(e) => setFormData({ ...formData, ifsc_code: e.target.value.toUpperCase() })}
                        placeholder="e.g. HDFC0001234"
                        className="w-full px-3.5 py-2.5 bg-gray-50 dark:bg-gray-800 border border-gray-300 dark:border-gray-700 rounded-xl text-sm font-mono text-gray-900 dark:text-white uppercase focus:ring-2 focus:ring-blue-500 outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 uppercase tracking-wider mb-1">
                        Account Holder Name
                      </label>
                      <input
                        type="text"
                        value={formData.account_holder}
                        onChange={(e) => setFormData({ ...formData, account_holder: e.target.value })}
                        placeholder="e.g. Your Company Name"
                        className="w-full px-3.5 py-2.5 bg-gray-50 dark:bg-gray-800 border border-gray-300 dark:border-gray-700 rounded-xl text-sm text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 outline-none"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 uppercase tracking-wider mb-1">
                        UPI ID (for Dynamic Payment QR)
                      </label>
                      <input
                        type="text"
                        value={formData.upi_id}
                        onChange={(e) => setFormData({ ...formData, upi_id: e.target.value })}
                        placeholder="e.g. company@upi"
                        className="w-full px-3.5 py-2.5 bg-gray-50 dark:bg-gray-800 border border-gray-300 dark:border-gray-700 rounded-xl text-sm font-mono text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 outline-none"
                      />
                    </div>
                  </div>
                </div>

                {/* 4. Terms & Conditions (Auto-fetched in Estimate & Challan) */}
                <div className="pt-4 border-t border-gray-200 dark:border-gray-800">
                  <h4 className="text-xs font-black text-gray-900 dark:text-white uppercase tracking-wider mb-2 flex items-center gap-1.5">
                    <FileSpreadsheet className="w-4 h-4 text-amber-500" />
                    <span>Default Terms & Conditions (Quotation & Challan)</span>
                  </h4>
                  <p className="text-[11px] text-gray-500 dark:text-gray-400 mb-2">
                    These terms will automatically pre-fill when this company is selected in Estimate or Outward dispatch.
                  </p>
                  <textarea
                    rows={4}
                    value={formData.terms_conditions}
                    onChange={(e) => setFormData({ ...formData, terms_conditions: e.target.value })}
                    placeholder="Enter default terms & conditions..."
                    className="w-full px-3.5 py-2.5 bg-gray-50 dark:bg-gray-800 border border-gray-300 dark:border-gray-700 rounded-xl text-xs text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 outline-none resize-none leading-relaxed"
                  />
                </div>

                {/* 5. Active Status Switch */}
                <div className="pt-4 border-t border-gray-200 dark:border-gray-800 flex items-center justify-between">
                  <div>
                    <span className="text-xs font-bold text-gray-900 dark:text-white block">
                      Active on Billing & Estimates
                    </span>
                    <span className="text-[11px] text-gray-500 dark:text-gray-400">
                      When enabled, this company appears in Estimate & Dispatch selection menus.
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    checked={formData.is_active}
                    onChange={(e) => setFormData({ ...formData, is_active: e.target.checked })}
                    className="w-5 h-5 text-blue-600 rounded focus:ring-blue-500 accent-blue-600 cursor-pointer"
                  />
                </div>

                {/* Modal Footer */}
                <div className="pt-4 border-t border-gray-200 dark:border-gray-800 flex items-center justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    className="px-4 py-2.5 bg-gray-100 hover:bg-gray-200 dark:bg-gray-800 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-300 text-xs font-bold rounded-xl transition-all cursor-pointer"
                  >
                    Cancel
                  </button>

                  <button
                    type="submit"
                    disabled={isPending}
                    className="px-5 py-2.5 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white text-xs font-bold rounded-xl shadow-md shadow-blue-500/20 transition-all flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                  >
                    {isPending ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Saving...</span>
                      </>
                    ) : (
                      <>
                        <Save className="w-4 h-4" />
                        <span>{editingCompanyId ? 'Save Changes' : 'Create Company'}</span>
                      </>
                    )}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
