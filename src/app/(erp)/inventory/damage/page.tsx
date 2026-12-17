'use client';

import React, { useState, useEffect, useRef, useTransition } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Search, Flame, ShieldAlert, CheckCircle2, Loader2, PackageX, X } from 'lucide-react';
import { searchShades } from '@/app/actions/outward';
import { processDamage, type SubmitDamagePayload } from '@/app/actions/damage';

export default function DamagePage() {
  const [shadeSearch, setShadeSearch] = useState('');
  const [shadeResults, setShadeResults] = useState<any[]>([]);
  const [shadeLoading, setShadeLoading] = useState(false);
  
  const [selectedItem, setSelectedItem] = useState<any>(null);
  
  const [damageQty, setDamageQty] = useState<number | ''>('');
  const [damageOrigin, setDamageOrigin] = useState('');
  const [damageNote, setDamageNote] = useState('');
  
  const [isSubmitting, startTransition] = useTransition();
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const shadeSearchRef = useRef<HTMLInputElement>(null);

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
        setShadeResults(await searchShades(query));
      } catch (err) {
        console.error(err);
      } finally {
        setShadeLoading(false);
      }
    }, 800);
    return () => clearTimeout(t);
  }, [shadeSearch]);

  const handleSelectItem = (shadeGroup: any, typeItem: any) => {
    setSelectedItem({
      group_name: shadeGroup.group_name,
      shade_code: shadeGroup.shade_code,
      item_category: typeItem.item_category,
      accessory_name: typeItem.accessory_name,
      available_pcs: typeItem.total_pcs
    });
    setShadeSearch('');
    setShadeResults([]);
    setErrorMsg(null);
  };

  const handleSubmit = () => {
    if (!selectedItem) {
      setErrorMsg('Please select an item first.');
      return;
    }
    if (!damageQty || damageQty <= 0) {
      setErrorMsg('Damage quantity must be greater than zero.');
      return;
    }
    if (damageQty > selectedItem.available_pcs) {
      setErrorMsg(`Damage quantity cannot exceed available stock (${selectedItem.available_pcs}).`);
      return;
    }
    if (!damageOrigin) {
      setErrorMsg('Please select a damage origin.');
      return;
    }
    if (!damageNote.trim()) {
      setErrorMsg('Damage note/details is mandatory.');
      return;
    }

    setErrorMsg(null);
    startTransition(async () => {
      try {
        const payload: SubmitDamagePayload = {
          group_name: selectedItem.group_name,
          shade_code: selectedItem.shade_code,
          item_category: selectedItem.item_category,
          accessory_name: selectedItem.accessory_name,
          damage_qty: Number(damageQty),
          damage_origin: damageOrigin,
          damage_note: damageNote.trim()
        };

        const res = await processDamage(payload);
        if (res.success) {
          setSuccessMsg(`Successfully logged ${damageQty} damaged pieces for ${selectedItem.shade_code}`);
          setSelectedItem(null);
          setDamageQty('');
          setDamageOrigin('');
          setDamageNote('');
        } else {
          setErrorMsg(res.error || 'Failed to process damage entry');
        }
      } catch (err: any) {
        setErrorMsg(err.message || 'Fatal error submitting damage');
      }
    });
  };

  return (
    <div className="max-w-4xl mx-auto px-2 sm:px-6 pt-2 pb-6 sm:py-6 animate-in fade-in slide-in-from-bottom-2 duration-300">
      <div className="mb-6 flex items-center space-x-3">
        <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-red-500 to-rose-700 flex items-center justify-center shadow-lg shadow-red-500/20">
          <Flame className="w-5 h-5 text-white" />
        </div>
        <div>
          <h1 className="text-3xl font-extrabold text-gray-900 dark:text-white tracking-tight">Internal Damage Entry</h1>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">Deduct damaged or defective stock from the warehouse</p>
        </div>
      </div>

      <AnimatePresence>
        {errorMsg && (
          <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="mb-6 p-4 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 flex items-center text-red-800 dark:text-red-300 shadow-sm">
            <ShieldAlert className="w-5 h-5 mr-3 flex-shrink-0" />
            <p className="text-sm font-bold">{errorMsg}</p>
          </motion.div>
        )}
        {successMsg && (
          <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="mb-6 p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 flex items-center text-emerald-800 dark:text-emerald-300 shadow-sm">
            <CheckCircle2 className="w-5 h-5 mr-3 flex-shrink-0 text-emerald-600 dark:text-emerald-400" />
            <p className="text-sm font-bold text-emerald-900 dark:text-emerald-200">{successMsg}</p>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="bg-white dark:bg-gray-900 rounded-2xl shadow-sm border border-gray-200 dark:border-gray-800 overflow-visible relative z-10 mb-6">
        <div className="p-5 border-b border-gray-100 dark:border-gray-800 bg-gray-50/50 dark:bg-gray-800/40">
          <h2 className="text-sm font-bold text-gray-900 dark:text-white mb-3 flex items-center uppercase tracking-wider">
            <Search className="w-4 h-4 mr-2 text-red-600 dark:text-red-400" />
            Search Affected Item
          </h2>
          
          {!selectedItem ? (
            <div className="relative">
              <div className="absolute left-3 top-1/2 -translate-y-1/2 flex items-center justify-center pointer-events-none">
                {shadeLoading ? (
                  <Loader2 className="w-4 h-4 text-red-500 animate-spin" />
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
                className="w-full pl-10 pr-4 py-3 bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-700 rounded-xl text-sm font-bold text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-gray-500 focus:ring-2 focus:ring-red-500 outline-none transition-all shadow-sm"
              />
              
              {/* Dropdown */}
              {shadeResults.length > 0 && (
                <div className="absolute top-full left-0 right-0 mt-2 bg-white dark:bg-gray-900 rounded-xl shadow-2xl border border-gray-100 dark:border-gray-800 max-h-80 overflow-y-auto z-50 divide-y divide-gray-50 dark:divide-gray-800">
                  {shadeResults.map((shade, idx) => (
                    <div key={idx} className="p-3 hover:bg-red-50/50 dark:hover:bg-gray-800/60 transition-colors">
                      <div className="flex justify-between items-center mb-2">
                        <p className="text-sm font-black text-gray-900 dark:text-white">{shade.shade_code}</p>
                        <span className="text-[10px] font-bold px-2 py-0.5 bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-400 rounded-full border border-gray-200 dark:border-gray-700">{shade.group_name}</span>
                      </div>
                      <div className="space-y-1.5">
                        {shade.available_types.map((typeObj: any, tidx: number) => (
                          <button
                            key={tidx}
                            onClick={() => handleSelectItem(shade, typeObj)}
                            className="w-full flex items-center justify-between px-3 py-2 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg hover:border-red-400 dark:hover:border-red-500 hover:shadow-sm transition-all group cursor-pointer"
                          >
                            <span className="text-xs font-bold text-gray-700 dark:text-gray-300 group-hover:text-red-700 dark:group-hover:text-red-400">
                              + {typeObj.item_category === 'Accessory' && typeObj.accessory_name ? typeObj.accessory_name : typeObj.item_category}
                            </span>
                            <span className="text-xs font-black text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 px-2 py-1 rounded-md">
                              {typeObj.total_pcs} IN STOCK
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="flex items-center justify-between p-4 bg-red-50 dark:bg-red-950/40 border border-red-100 dark:border-red-900/60 rounded-xl">
              <div>
                <p className="text-sm font-black text-gray-900 dark:text-white">{selectedItem.shade_code} <span className="text-xs text-gray-500 dark:text-gray-400 font-medium ml-1">{selectedItem.group_name}</span></p>
                <p className="text-xs font-bold text-red-600 dark:text-red-400 uppercase mt-0.5">
                  {selectedItem.item_category === 'Accessory' && selectedItem.accessory_name ? selectedItem.accessory_name : selectedItem.item_category}
                </p>
              </div>
              <div className="flex items-center space-x-4">
                <span className="text-xs font-black text-emerald-700 dark:text-emerald-300 bg-emerald-100 dark:bg-emerald-950/50 px-3 py-1.5 rounded-lg border border-emerald-200 dark:border-emerald-800">
                  Available: {selectedItem.available_pcs}
                </span>
                <button onClick={() => setSelectedItem(null)} className="text-gray-400 hover:text-red-600 dark:hover:text-red-400 transition-colors bg-white dark:bg-gray-800 p-1.5 rounded-full shadow-sm border border-gray-200 dark:border-gray-700 cursor-pointer">
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </div>

        <div className={`p-6 space-y-6 ${!selectedItem ? 'opacity-50 pointer-events-none grayscale transition-all' : ''}`}>
          
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-2 uppercase tracking-wider">Damage Quantity <span className="text-red-500">*</span></label>
              <input
                type="number"
                min="1"
                max={selectedItem?.available_pcs || 1}
                value={damageQty}
                onChange={e => setDamageQty(parseInt(e.target.value) || '')}
                placeholder="Enter pieces to deduct..."
                className="w-full px-4 py-3 bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-700 rounded-xl text-lg font-black text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-gray-500 focus:ring-2 focus:ring-red-500 outline-none transition-all shadow-sm"
              />
              {selectedItem && typeof damageQty === 'number' && damageQty > selectedItem.available_pcs && (
                <p className="text-[10px] font-bold text-red-500 mt-1.5">Exceeds available stock!</p>
              )}
            </div>
            
            <div>
              <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-2 uppercase tracking-wider">Damage Origin <span className="text-red-500">*</span></label>
              <select
                value={damageOrigin}
                onChange={e => setDamageOrigin(e.target.value)}
                className="w-full px-4 py-3 bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-700 rounded-xl text-sm font-bold text-gray-900 dark:text-white focus:ring-2 focus:ring-red-500 outline-none transition-all shadow-sm"
              >
                <option value="">-- Select Origin --</option>
                <option value="Godown Mishap">Godown Mishap / Handling</option>
                <option value="Loading/Transit Damage">Loading / Transit Damage</option>
                <option value="Defective Material">Defective Material (Factory)</option>
                <option value="Water/Pest Damage">Water / Pest Damage</option>
                <option value="Other">Other / Unknown</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-2 uppercase tracking-wider">Damage Details / Note <span className="text-red-500">*</span></label>
            <textarea
              value={damageNote}
              onChange={e => setDamageNote(e.target.value)}
              placeholder="Explain how the damage occurred, who reported it, and any other relevant details..."
              rows={4}
              className="w-full px-4 py-3 bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-700 rounded-xl text-sm font-medium text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-gray-500 focus:ring-2 focus:ring-red-500 outline-none resize-none shadow-sm"
            />
          </div>

          <div className="pt-4 border-t border-gray-100 dark:border-gray-800 flex justify-end">
            <button
              onClick={handleSubmit}
              disabled={isSubmitting || !selectedItem}
              className="w-full sm:w-auto justify-center px-8 py-3.5 bg-red-600 hover:bg-red-700 disabled:bg-gray-300 dark:disabled:bg-gray-800 disabled:text-gray-500 text-white text-sm font-black rounded-xl shadow-lg shadow-red-500/20 flex items-center transition-all active:scale-95 cursor-pointer"
            >
              {isSubmitting ? (
                <Loader2 className="w-5 h-5 animate-spin" />
              ) : (
                <>Log Damage <PackageX className="w-5 h-5 ml-2" /></>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
