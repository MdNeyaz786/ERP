'use client';

import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Users,
  Search,
  Plus,
  Edit3,
  Trash2,
  Phone,
  Building2,
  ShieldCheck,
  ShieldAlert,
  Loader2,
  RefreshCw,
  X,
  Check,
  ChevronDown,
  BookOpen,
  MapPin,
  ExternalLink,
  Copy,
  CheckCircle2,
  AlertCircle,
  MessageCircle,
  FileText,
  Filter
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import Link from 'next/link';
import {
  getAdminParties,
  updateBusinessParty,
  deleteBusinessParty,
  type BusinessPartyRecord,
  type UpdatePartyPayload
} from '@/app/actions/parties';
import PartyCreatorModal from '@/components/shared/PartyCreatorModal';

// Strict Alphabetical List of Indian States & GST Codes (01 to 38)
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
];

export default function AdminPartiesPage() {
  const [parties, setParties] = useState<BusinessPartyRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterType, setFilterType] = useState<'all' | 'gst' | 'non-gst' | 'active'>('all');
  const [selectedStateFilter, setSelectedStateFilter] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Modals state
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [editingParty, setEditingParty] = useState<BusinessPartyRecord | null>(null);
  const [deletingParty, setDeletingParty] = useState<BusinessPartyRecord | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Edit form state
  const [editForm, setEditForm] = useState<UpdatePartyPayload>({
    party_name: '',
    phone: '',
    gstin: '',
    address: '',
    state: '',
  });
  const [isSaving, setIsSaving] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const [isStateDropdownOpen, setIsStateDropdownOpen] = useState(false);
  const [stateSearch, setStateSearch] = useState('');

  const stateDropdownRef = useRef<HTMLDivElement>(null);

  // Fetch parties on mount
  useEffect(() => {
    fetchParties();
  }, []);

  const fetchParties = async () => {
    try {
      setIsLoading(true);
      const data = await getAdminParties();
      setParties(data);
    } catch (err) {
      console.error('Error fetching parties:', err);
    } finally {
      setIsLoading(false);
    }
  };

  // Close state dropdown on outside click
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (stateDropdownRef.current && !stateDropdownRef.current.contains(event.target as Node)) {
        setIsStateDropdownOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Filtered list
  const filteredParties = useMemo(() => {
    return parties.filter((p) => {
      const q = searchTerm.toLowerCase().trim();
      const matchSearch =
        !q ||
        p.party_name.toLowerCase().includes(q) ||
        (p.phone && p.phone.toLowerCase().includes(q)) ||
        (p.gstin && p.gstin.toLowerCase().includes(q)) ||
        (p.state && p.state.toLowerCase().includes(q)) ||
        (p.address && p.address.toLowerCase().includes(q));

      const matchFilter =
        filterType === 'all' ||
        (filterType === 'gst' && Boolean(p.gstin && p.gstin.trim().length === 15)) ||
        (filterType === 'non-gst' && !p.gstin) ||
        (filterType === 'active' && (p.challan_count || 0) > 0);

      const matchState = !selectedStateFilter || p.state === selectedStateFilter;

      return matchSearch && matchFilter && matchState;
    });
  }, [parties, searchTerm, filterType, selectedStateFilter]);

  // KPIs
  const totalParties = parties.length;
  const gstPartiesCount = parties.filter((p) => p.gstin && p.gstin.trim().length === 15).length;
  const retailPartiesCount = totalParties - gstPartiesCount;
  const activePartiesCount = parties.filter((p) => (p.challan_count || 0) > 0).length;

  const handleOpenEdit = (party: BusinessPartyRecord) => {
    setEditingParty(party);
    setEditForm({
      party_name: party.party_name,
      phone: party.phone || '',
      gstin: party.gstin || '',
      address: party.address || '',
      state: party.state || '',
    });
    setEditError(null);
    setStateSearch('');
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingParty) return;

    if (!editForm.party_name.trim()) {
      setEditError('Party Name cannot be empty.');
      return;
    }

    try {
      setIsSaving(true);
      setEditError(null);
      const res = await updateBusinessParty(editingParty.id, editForm);
      if (!res.success) {
        setEditError(res.error || 'Failed to update party');
        return;
      }

      // Update state locally
      setParties((prev) =>
        prev.map((p) => (p.id === editingParty.id ? { ...p, ...res.party } : p))
      );
      setEditingParty(null);
    } catch (err: any) {
      setEditError(err.message || 'An unexpected error occurred');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deletingParty) return;
    try {
      setIsDeleting(true);
      const res = await deleteBusinessParty(deletingParty.id);
      if (!res.success) {
        alert(res.error || 'Failed to delete party');
        return;
      }
      setParties((prev) => prev.filter((p) => p.id !== deletingParty.id));
      setDeletingParty(null);
    } catch (err: any) {
      alert(err.message || 'Error deleting party');
    } finally {
      setIsDeleting(false);
    }
  };

  const copyToClipboard = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const filteredStatesForEdit = useMemo(() => {
    const q = stateSearch.toLowerCase().trim();
    if (!q) return INDIAN_STATES;
    return INDIAN_STATES.filter(
      (s) => s.name.toLowerCase().includes(q) || s.code.includes(q)
    );
  }, [stateSearch]);

  return (
    <div className="min-h-screen bg-gray-50/50 dark:bg-gray-950 p-4 sm:p-6 lg:p-8 font-sans transition-colors duration-200">
      <div className="max-w-[1700px] mx-auto space-y-6">

        {/* ── Top Header ────────────────────────────────────── */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white dark:bg-gray-900 p-5 sm:p-6 rounded-3xl border border-gray-200 dark:border-gray-800 shadow-sm">
          <div className="flex items-center gap-4">
            <div className="w-13 h-13 rounded-2xl bg-gradient-to-br from-pink-500 to-rose-600 text-white flex items-center justify-center shadow-lg shadow-pink-500/25 shrink-0">
              <Users className="w-7 h-7" />
            </div>
            <div>
              <div className="flex items-center gap-2.5">
                <h1 className="text-xl sm:text-2xl font-black text-gray-900 dark:text-white tracking-tight">
                  Party Manager
                </h1>
                <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-pink-100 dark:bg-pink-950/60 text-pink-700 dark:text-pink-300 border border-pink-200 dark:border-pink-800/60">
                  {parties.length} Total
                </span>
              </div>
              <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400 mt-0.5">
                Search, inspect, and edit client & contractor accounts, GSTIN details, and states.
              </p>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              onClick={fetchParties}
              disabled={isLoading}
              title="Refresh Party List"
              className="p-3 bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-300 rounded-2xl border border-gray-200 dark:border-gray-700 transition-all cursor-pointer shadow-xs active:scale-95 disabled:opacity-50"
            >
              <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
            </button>

            <button
              onClick={() => setIsCreateModalOpen(true)}
              className="py-3 px-5 bg-gradient-to-r from-pink-600 to-rose-600 hover:from-pink-700 hover:to-rose-700 text-white text-xs sm:text-sm font-black rounded-2xl shadow-lg shadow-pink-600/25 flex items-center gap-2 transition-all active:scale-95 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add New Party</span>
            </button>
          </div>
        </div>

        {/* ── KPI Summary Cards ─────────────────────────────── */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <div className="p-4 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-2xl shadow-xs flex items-center gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-blue-100 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
              <Building2 className="w-5 h-5" />
            </div>
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400">Total Parties</span>
              <p className="text-xl font-black text-gray-900 dark:text-white mt-0.5">{totalParties}</p>
            </div>
          </div>

          <div className="p-4 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-2xl shadow-xs flex items-center gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">GST Registered</span>
              <p className="text-xl font-black text-gray-900 dark:text-white mt-0.5">{gstPartiesCount}</p>
            </div>
          </div>

          <div className="p-4 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-2xl shadow-xs flex items-center gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-amber-100 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">Retail / Non-GST</span>
              <p className="text-xl font-black text-gray-900 dark:text-white mt-0.5">{retailPartiesCount}</p>
            </div>
          </div>

          <div className="p-4 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-2xl shadow-xs flex items-center gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-purple-100 dark:bg-purple-950/60 text-purple-600 dark:text-purple-400 flex items-center justify-center shrink-0">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-purple-600 dark:text-purple-400">With Orders</span>
              <p className="text-xl font-black text-gray-900 dark:text-white mt-0.5">{activePartiesCount}</p>
            </div>
          </div>
        </div>

        {/* ── Search & Filter Controls ──────────────────────── */}
        <div className="bg-white dark:bg-gray-900 p-4 rounded-2xl border border-gray-200 dark:border-gray-800 shadow-xs flex flex-col md:flex-row items-center justify-between gap-3">
          {/* Live Search Input */}
          <div className="relative w-full md:w-96">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search by name, phone, GSTIN, city..."
              className="w-full pl-10 pr-4 py-2.5 bg-gray-50 dark:bg-gray-800/80 border border-gray-200 dark:border-gray-700 rounded-xl text-xs sm:text-sm font-semibold text-gray-900 dark:text-white focus:ring-2 focus:ring-pink-500 outline-none transition-all placeholder:text-gray-400"
            />
            {searchTerm && (
              <button
                onClick={() => setSearchTerm('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Filter Pills */}
          <div className="flex items-center gap-1.5 w-full md:w-auto overflow-x-auto no-scrollbar pb-1 md:pb-0 flex-nowrap">
            <button
              onClick={() => setFilterType('all')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                filterType === 'all'
                  ? 'bg-gray-900 text-white dark:bg-white dark:text-gray-900 shadow-sm'
                  : 'bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700'
              }`}
            >
              All ({parties.length})
            </button>
            <button
              onClick={() => setFilterType('gst')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                filterType === 'gst'
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-100'
              }`}
            >
              GST ({gstPartiesCount})
            </button>
            <button
              onClick={() => setFilterType('non-gst')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                filterType === 'non-gst'
                  ? 'bg-amber-600 text-white shadow-sm'
                  : 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400 hover:bg-amber-100'
              }`}
            >
              Non-GST ({retailPartiesCount})
            </button>
            <button
              onClick={() => setFilterType('active')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                filterType === 'active'
                  ? 'bg-purple-600 text-white shadow-sm'
                  : 'bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-400 hover:bg-purple-100'
              }`}
            >
              With Orders ({activePartiesCount})
            </button>
          </div>
        </div>

        {/* ── Parties Data Table ────────────────────────────── */}
        <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-3xl shadow-xs overflow-hidden">
          {isLoading ? (
            <div className="p-16 flex flex-col items-center justify-center gap-3">
              <Loader2 className="w-8 h-8 animate-spin text-pink-600" />
              <p className="text-xs font-bold text-gray-500">Loading party records...</p>
            </div>
          ) : filteredParties.length === 0 ? (
            <div className="p-16 text-center">
              <Users className="w-12 h-12 text-gray-300 dark:text-gray-700 mx-auto mb-3" />
              <h3 className="text-base font-bold text-gray-900 dark:text-white">No parties found</h3>
              <p className="text-xs text-gray-400 mt-1 max-w-sm mx-auto">
                No party matches your search keyword or filter. Try clearing the search or adding a new party.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-gray-100 dark:border-gray-800 bg-gray-50/60 dark:bg-gray-800/40 text-[11px] font-bold uppercase tracking-wider text-gray-400">
                    <th className="p-4 pl-6">Party Name</th>
                    <th className="p-4">Contact Phone</th>
                    <th className="p-4">GSTIN Details</th>
                    <th className="p-4">State & Location</th>
                    <th className="p-4">Billing Address</th>
                    <th className="p-4 text-center">Challans</th>
                    <th className="p-4 pr-6 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 dark:divide-gray-800/60">
                  {filteredParties.map((party) => {
                    const hasGst = Boolean(party.gstin && party.gstin.trim().length === 15);
                    return (
                      <tr
                        key={party.id}
                        className="hover:bg-pink-50/20 dark:hover:bg-gray-800/40 transition-colors group"
                      >
                        {/* Party Name */}
                        <td className="p-4 pl-6">
                          <div className="flex items-center gap-3">
                            <div className="w-9 h-9 rounded-xl bg-pink-100 dark:bg-pink-950/60 text-pink-700 dark:text-pink-300 font-black text-sm flex items-center justify-center shrink-0">
                              {party.party_name.charAt(0).toUpperCase()}
                            </div>
                            <div>
                              <div className="flex items-center gap-1.5">
                                <p className="font-bold text-gray-900 dark:text-white text-sm">
                                  {party.party_name}
                                </p>
                                {hasGst && (
                                  <span title="GST Registered">
                                    <ShieldCheck className="w-4 h-4 text-emerald-500" />
                                  </span>
                                )}
                              </div>
                              <p className="text-[10px] text-gray-400 mt-0.5">
                                Added {new Date(party.created_at).toLocaleDateString('en-GB')}
                              </p>
                            </div>
                          </div>
                        </td>

                        {/* Phone */}
                        <td className="p-4 font-mono font-medium">
                          {party.phone ? (
                            <div className="flex items-center gap-2">
                              <span className="text-gray-900 dark:text-gray-200">{party.phone}</span>
                              <a
                                href={`https://wa.me/91${party.phone}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                title="Chat on WhatsApp"
                                className="p-1 rounded-md text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/60 transition-colors"
                              >
                                <MessageCircle className="w-3.5 h-3.5" />
                              </a>
                            </div>
                          ) : (
                            <span className="text-gray-400 italic">No phone</span>
                          )}
                        </td>

                        {/* GSTIN */}
                        <td className="p-4 font-mono">
                          {hasGst ? (
                            <div className="flex items-center gap-1.5">
                              <span className="font-bold text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/50 px-2 py-0.5 rounded-md text-xs border border-emerald-200 dark:border-emerald-800/60">
                                {party.gstin}
                              </span>
                              <button
                                onClick={() => copyToClipboard(party.gstin!, party.id)}
                                className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
                                title="Copy GSTIN"
                              >
                                {copiedId === party.id ? (
                                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                                ) : (
                                  <Copy className="w-3.5 h-3.5" />
                                )}
                              </button>
                            </div>
                          ) : (
                            <span className="text-[10px] font-bold text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/50 px-2 py-0.5 rounded-md border border-amber-200 dark:border-amber-800/60">
                              Non-GST Retail
                            </span>
                          )}
                        </td>

                        {/* State & Location */}
                        <td className="p-4">
                          <span className="font-bold text-gray-800 dark:text-gray-200 bg-gray-100 dark:bg-gray-800 px-2 py-0.5 rounded-md text-xs">
                            {party.state || 'Haryana'}
                          </span>
                        </td>

                        {/* Billing Address */}
                        <td className="p-4 max-w-xs truncate text-gray-600 dark:text-gray-300" title={party.address || ''}>
                          {party.address ? party.address : <span className="text-gray-400 italic">No address specified</span>}
                        </td>

                        {/* Challan Activity Count */}
                        <td className="p-4 text-center">
                          {(party.challan_count || 0) > 0 ? (
                            <Link
                              href={`/sales/ledger?partyId=${party.id}`}
                              className="inline-flex items-center gap-1 font-bold text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/50 px-2 py-0.5 rounded-lg text-xs hover:underline"
                            >
                              <BookOpen className="w-3 h-3" />
                              {party.challan_count} Bills
                            </Link>
                          ) : (
                            <span className="text-gray-400 font-normal">—</span>
                          )}
                        </td>

                        {/* Actions */}
                        <td className="p-4 pr-6 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            {/* Edit Button */}
                            <button
                              type="button"
                              onClick={() => handleOpenEdit(party)}
                              className="p-2 rounded-xl bg-blue-50 hover:bg-blue-100 dark:bg-blue-950/50 dark:hover:bg-blue-900/60 text-blue-600 dark:text-blue-400 transition-all shadow-xs cursor-pointer"
                              title="Edit Party Details"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>

                            {/* View Ledger Link */}
                            <Link
                              href={`/sales/ledger?partyId=${party.id}`}
                              className="p-2 rounded-xl bg-gray-100 hover:bg-gray-200 dark:bg-gray-800 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-300 transition-all shadow-xs cursor-pointer"
                              title="Open Party Ledger"
                            >
                              <BookOpen className="w-4 h-4" />
                            </Link>

                            {/* Delete Button */}
                            <button
                              type="button"
                              onClick={() => setDeletingParty(party)}
                              className="p-2 rounded-xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/50 dark:hover:bg-rose-900/60 text-rose-600 dark:text-rose-400 transition-all shadow-xs cursor-pointer"
                              title="Delete Party"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

      </div>

      {/* ── Edit Party Modal ───────────────────────────────── */}
      <AnimatePresence>
        {editingParty && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 overflow-y-auto">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setEditingParty(null)}
              className="fixed inset-0 bg-black/70 backdrop-blur-sm"
            />

            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 15 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 15 }}
              className="relative w-full max-w-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-2xl sm:rounded-3xl shadow-2xl overflow-visible z-10 my-auto"
            >
              {/* Modal Header */}
              <div className="px-4 sm:px-8 py-3.5 sm:py-5 border-b border-gray-100 dark:border-gray-800 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-blue-100 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                    <Edit3 className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-bold text-gray-900 dark:text-white text-base sm:text-lg">
                      Edit Party Details
                    </h3>
                    <p className="text-xs text-gray-400">
                      Update contact, GSTIN, state, and address for this party.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setEditingParty(null)}
                  className="p-2 rounded-xl text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Edit Form */}
              <form onSubmit={handleSaveEdit} className="p-4 sm:p-8 space-y-3.5 sm:space-y-4">
                {editError && (
                  <div className="p-3 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 rounded-xl text-xs font-bold text-rose-600 flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{editError}</span>
                  </div>
                )}

                {/* Party Name */}
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-gray-300 mb-1.5">
                    Party / Business Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={editForm.party_name}
                    onChange={(e) => setEditForm({ ...editForm, party_name: e.target.value })}
                    className="w-full px-4 py-2.5 bg-gray-50 dark:bg-gray-800/80 border border-gray-200 dark:border-gray-700 rounded-xl text-sm font-bold text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 outline-none"
                  />
                </div>

                {/* Phone & GSTIN */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-gray-300 mb-1.5">
                      Phone / Mobile
                    </label>
                    <input
                      type="tel"
                      maxLength={10}
                      value={editForm.phone || ''}
                      onChange={(e) => setEditForm({ ...editForm, phone: e.target.value.replace(/\D/g, '') })}
                      placeholder="10-digit mobile"
                      className="w-full px-4 py-2.5 bg-gray-50 dark:bg-gray-800/80 border border-gray-200 dark:border-gray-700 rounded-xl text-sm font-bold text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-gray-300 mb-1.5">
                      GSTIN (Optional)
                    </label>
                    <input
                      type="text"
                      maxLength={15}
                      value={editForm.gstin || ''}
                      onChange={(e) => setEditForm({ ...editForm, gstin: e.target.value.toUpperCase() })}
                      placeholder="15-digit GST Number"
                      className="w-full px-4 py-2.5 bg-gray-50 dark:bg-gray-800/80 border border-gray-200 dark:border-gray-700 rounded-xl text-sm font-bold font-mono text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 outline-none uppercase"
                    />
                  </div>
                </div>

                {/* State Custom Alphabetical Dropdown */}
                <div className="relative" ref={stateDropdownRef}>
                  <label className="block text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-gray-300 mb-1.5">
                    State (A-Z with GST Code)
                  </label>
                  <button
                    type="button"
                    onClick={() => setIsStateDropdownOpen(!isStateDropdownOpen)}
                    className="w-full px-4 py-2.5 bg-gray-50 dark:bg-gray-800/80 border border-gray-200 dark:border-gray-700 rounded-xl text-sm font-bold text-gray-900 dark:text-white flex items-center justify-between focus:ring-2 focus:ring-blue-500 outline-none"
                  >
                    <span>{editForm.state || '06-Haryana'}</span>
                    <ChevronDown className={`w-4 h-4 transition-transform ${isStateDropdownOpen ? 'rotate-180' : ''}`} />
                  </button>

                  {/* Dropdown Popover */}
                  {isStateDropdownOpen && (
                    <div className="absolute z-50 bottom-full mb-1.5 w-full bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-2xl shadow-2xl p-2 max-h-60 overflow-y-auto">
                      <div className="p-1 mb-1 border-b border-gray-100 dark:border-gray-800">
                        <input
                          type="text"
                          value={stateSearch}
                          onChange={(e) => setStateSearch(e.target.value)}
                          placeholder="Search state..."
                          className="w-full px-3 py-1.5 bg-gray-100 dark:bg-gray-800 rounded-lg text-xs font-bold outline-none"
                          autoFocus
                        />
                      </div>
                      <div className="space-y-0.5">
                        {filteredStatesForEdit.map((st) => {
                          const formattedState = `${st.code}-${st.name}`;
                          const isSelected = editForm.state === formattedState;
                          return (
                            <button
                              key={st.code}
                              type="button"
                              onClick={() => {
                                setEditForm({ ...editForm, state: formattedState });
                                setIsStateDropdownOpen(false);
                              }}
                              className={`w-full px-3 py-2 text-left text-xs font-bold rounded-xl flex items-center justify-between transition-colors ${
                                isSelected
                                  ? 'bg-blue-600 text-white'
                                  : 'hover:bg-gray-100 dark:hover:bg-gray-800 text-gray-700 dark:text-gray-200'
                              }`}
                            >
                              <span>{st.name}</span>
                              <span className={`text-[10px] px-1.5 py-0.5 rounded font-mono ${isSelected ? 'bg-blue-700 text-white' : 'bg-gray-100 dark:bg-gray-800 text-gray-500'}`}>
                                Code: {st.code}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>

                {/* Address Textarea */}
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-gray-300 mb-1.5">
                    Billing / Delivery Address
                  </label>
                  <textarea
                    rows={3}
                    value={editForm.address || ''}
                    onChange={(e) => setEditForm({ ...editForm, address: e.target.value })}
                    placeholder="Full business address with PIN code..."
                    className="w-full px-4 py-2.5 bg-gray-50 dark:bg-gray-800/80 border border-gray-200 dark:border-gray-700 rounded-xl text-xs sm:text-sm font-medium text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 outline-none resize-none"
                  />
                </div>

                {/* Save & Cancel Buttons */}
                <div className="pt-3 flex items-center justify-end gap-3 border-t border-gray-100 dark:border-gray-800">
                  <button
                    type="button"
                    onClick={() => setEditingParty(null)}
                    className="px-5 py-2.5 rounded-xl border border-gray-200 dark:border-gray-700 text-xs font-bold text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSaving}
                    className="px-6 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-black shadow-lg shadow-blue-600/25 flex items-center gap-2 transition-all active:scale-95 disabled:opacity-50"
                  >
                    {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                    <span>Save Changes</span>
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ── Delete Confirmation Dialog ─────────────────────── */}
      <AnimatePresence>
        {deletingParty && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setDeletingParty(null)}
              className="fixed inset-0 bg-black/70 backdrop-blur-sm"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="relative w-full max-w-md bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-3xl p-6 shadow-2xl z-10 text-center"
            >
              <div className="w-12 h-12 rounded-2xl bg-rose-100 dark:bg-rose-950/60 text-rose-600 flex items-center justify-center mx-auto mb-4">
                <Trash2 className="w-6 h-6" />
              </div>
              <h3 className="text-lg font-black text-gray-900 dark:text-white">Delete Party?</h3>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 mb-6">
                Are you sure you want to delete <b>{deletingParty.party_name}</b>? If transactions are linked to this party, deletion will be blocked safely.
              </p>
              <div className="flex items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => setDeletingParty(null)}
                  className="px-5 py-2.5 rounded-xl border border-gray-200 dark:border-gray-700 text-xs font-bold text-gray-700 dark:text-gray-300"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isDeleting}
                  onClick={handleDelete}
                  className="px-6 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-black shadow-lg shadow-rose-600/25 flex items-center gap-2 disabled:opacity-50"
                >
                  {isDeleting && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>Confirm Delete</span>
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ── Party Creator Modal ────────────────────────────── */}
      <PartyCreatorModal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        onSuccess={() => {
          fetchParties();
          setIsCreateModalOpen(false);
        }}
      />
    </div>
  );
}
