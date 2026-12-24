'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ArrowLeft,
  Search,
  LayoutGrid,
  Layers,
  ChevronRight,
  TrendingUp,
  Boxes,
  Download,
  Printer,
  ChevronDown,
  TableProperties,
  Truck,
  ExternalLink,
} from 'lucide-react';
import Link from 'next/link';
import { getMatrixStockData, type MatrixGroup } from '@/app/actions/matrix';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import ChallanDispatchesRegister from '@/components/inventory/ChallanDispatchesRegister';

export default function LiveStockMatrixPage() {
  const [activeTab, setActiveTab] = useState<'matrix' | 'dispatches'>('matrix');
  const [data, setData] = useState<MatrixGroup[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeGroupName, setActiveGroupName] = useState<string | null>(null);
  const [highlightedShade, setHighlightedShade] = useState<string | null>(null);
  const [exportOpen, setExportOpen] = useState(false);

  useEffect(() => {
    const applyUrlParams = (currentData: MatrixGroup[]) => {
      if (typeof window === 'undefined' || !currentData || currentData.length === 0) return;
      const params = new URLSearchParams(window.location.search);
      const requestedGroup = params.get('group')?.trim();
      const requestedShade = params.get('shade')?.trim();
      const requestedSearch = params.get('search')?.trim();

      if (requestedShade) {
        setHighlightedShade(requestedShade.toUpperCase());
      }
      if (requestedSearch) {
        setSearchQuery(requestedSearch);
      }
      if (requestedGroup) {
        const matched = currentData.find(
          (g) => g.group_name.trim().toLowerCase() === requestedGroup.toLowerCase()
        );
        if (matched) {
          setActiveGroupName(matched.group_name);
          return;
        }
      }
      if (requestedShade) {
        const groupWithShade = currentData.find((g) =>
          g.shades.some((s) => s.shade_code.toUpperCase() === requestedShade.toUpperCase())
        );
        if (groupWithShade) {
          setActiveGroupName(groupWithShade.group_name);
          return;
        }
      }
    };

    getMatrixStockData()
      .then((res) => {
        setData(res);
        if (res.length > 0) {
          setActiveGroupName(res[0].group_name);
          applyUrlParams(res);
        }
      })
      .catch(console.error)
      .finally(() => setLoading(false));

    const onLocationChange = () => {
      setData((prev) => {
        applyUrlParams(prev);
        return prev;
      });
    };

    window.addEventListener('popstate', onLocationChange);
    return () => window.removeEventListener('popstate', onLocationChange);
  }, []);

  // Filter groups and shades based on search query
  const filteredData = useMemo(() => {
    if (!searchQuery.trim()) return data;

    const query = searchQuery.toLowerCase().trim();
    return data.map(group => {
      // If group name matches, return all shades in it
      if (group.group_name.toLowerCase().includes(query)) {
        return group;
      }
      
      // Otherwise, filter shades by code or accessory/column name
      const matchingShades = group.shades.filter((s) => {
        const isCommon = s.shade_code.toUpperCase() === 'COMMON';
        const codeMatch =
          s.shade_code.toLowerCase().includes(query) ||
          (isCommon && 'group accessory shared'.includes(query));
        const colMatch = Object.entries(s.stock).some(
          ([col, qty]) => qty > 0 && col.toLowerCase().includes(query)
        );
        return codeMatch || colMatch;
      });

      return {
        ...group,
        shades: matchingShades
      };
    }).filter(group => group.shades.length > 0);
  }, [data, searchQuery]);

  // Determine which group to display
  const displayGroup = useMemo(() => {
    if (!activeGroupName && filteredData.length > 0) return filteredData[0];
    const found = filteredData.find(g => g.group_name === activeGroupName);
    return found || (filteredData.length > 0 ? filteredData[0] : null);
  }, [filteredData, activeGroupName]);

  const exportToCSV = () => {
    if (!displayGroup) return;
    const headers = ['Shade Code', ...displayGroup.columns, 'Total'];
    const rows = displayGroup.shades.map(s => {
      const catCols = displayGroup.columns.map(col => s.stock[col] || 0);
      const label = s.shade_code.toUpperCase() === 'COMMON' ? 'Group Accessory (Shared)' : s.shade_code;
      
      return [
        label,
        ...catCols,
        s.row_total
      ];
    });

    const csvContent = [
      headers.join(','),
      ...rows.map(r => r.map(cell => `"${cell}"`).join(','))
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `${displayGroup.group_name}_Matrix_Export.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setExportOpen(false);
  };

  const exportToPDF = () => {
    if (!displayGroup) return;
    const doc = new jsPDF({
      orientation: 'landscape',
      unit: 'mm',
      format: 'a4'
    });

    // Add Title and Timestamp
    doc.setFontSize(14);
    doc.text(`Live Stock Matrix: ${displayGroup.group_name}`, 14, 15);
    doc.setFontSize(9);
    doc.text(`Generated on: ${new Date().toLocaleString()}`, 14, 22);

    const headers = ['Shade Code', ...displayGroup.columns, 'Total'];
    const bodyData = displayGroup.shades.map(s => {
      const catCols = displayGroup.columns.map(col => s.stock[col] ? s.stock[col].toString() : '-');
      const label = s.shade_code.toUpperCase() === 'COMMON' ? 'Group Accessory (Shared)' : s.shade_code;
      return [
        label,
        ...catCols,
        s.row_total.toString()
      ];
    });

    // Add totals row
    const footerRow = [
      'Total',
      ...displayGroup.columns.map(col => (displayGroup.group_type_totals[col] || 0).toString()),
      displayGroup.group_total.toString()
    ];
    bodyData.push(footerRow);

    autoTable(doc, {
      startY: 28,
      head: [headers],
      body: bodyData,
      theme: 'grid',
      headStyles: { fillColor: [30, 41, 59], textColor: [255, 255, 255], fontStyle: 'bold' },
      footStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42], fontStyle: 'bold' },
      styles: { fontSize: 9, cellPadding: 3, valign: 'middle' },
      columnStyles: {
        0: { fontStyle: 'bold' }
      }
    });

    doc.save(`${displayGroup.group_name}_Matrix_Report.pdf`);
    setExportOpen(false);
  };

  return (
    <div className="w-full font-sans pb-8 sm:pb-16 animate-in fade-in duration-300">
      <main className="w-full max-w-[1600px] mx-auto px-2 sm:px-8 pt-4 sm:pt-6 space-y-4 sm:space-y-6">
        
        {/* Top Tab Switcher */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-gray-200 dark:border-gray-800">
          <div className="flex items-center gap-1.5 p-1 bg-gray-100 dark:bg-gray-800/80 rounded-2xl w-fit">
            <button
              type="button"
              onClick={() => setActiveTab('matrix')}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                activeTab === 'matrix'
                  ? 'bg-white dark:bg-gray-900 text-blue-600 dark:text-blue-400 shadow-xs'
                  : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white'
              }`}
            >
              <LayoutGrid className="w-4 h-4" />
              <span>Live Stock Matrix</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('dispatches')}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                activeTab === 'dispatches'
                  ? 'bg-white dark:bg-gray-900 text-blue-600 dark:text-blue-400 shadow-xs'
                  : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white'
              }`}
            >
              <Truck className="w-4 h-4" />
              <span>Challan Dispatches</span>
            </button>
          </div>

          <div className="text-xs text-gray-500 dark:text-gray-400 font-medium">
            {activeTab === 'matrix'
              ? 'Real-time Godown Stock By Shade & Category'
              : 'Party-wise Outward Delivery Challan Movement & Exports'}
          </div>
        </div>

        {activeTab === 'dispatches' ? (
          <ChallanDispatchesRegister />
        ) : loading ? (
          <div className="flex flex-col items-center justify-center py-20 space-y-4">
            <div className="w-10 h-10 border-4 border-blue-200 border-t-blue-600 rounded-full animate-spin"></div>
            <p className="text-sm font-semibold text-gray-500 dark:text-gray-400 animate-pulse">Loading Smart Data Grid...</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            
            {/* Left Sidebar: Groups List & Search */}
            <div className="lg:col-span-3 space-y-4 lg:sticky lg:top-24 print:hidden">
              <div className="relative w-full">
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search by Group Name or Shade Code..."
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-700 text-sm text-gray-900 dark:text-white placeholder:text-gray-400 dark:placeholder:text-gray-500 focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100 dark:focus:ring-blue-900/40 transition-all font-medium shadow-xs"
                />
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              </div>
              <div className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 shadow-xs overflow-hidden">
                <div className="px-4 py-3 border-b border-gray-100 dark:border-gray-800 bg-gray-50 dark:bg-gray-800/40 flex items-center space-x-2">
                  <Layers className="w-4 h-4 text-gray-500 dark:text-gray-400" />
                  <h3 className="text-xs font-bold text-gray-700 dark:text-gray-300 uppercase tracking-wider">Product Groups</h3>
                </div>
                <div className="max-h-60 lg:max-h-[60vh] overflow-y-auto p-2 space-y-1">
                  {filteredData.length === 0 ? (
                    <div className="p-4 text-center text-xs text-gray-500 dark:text-gray-400 font-medium">No groups match your search.</div>
                  ) : (
                    filteredData.map(group => {
                      const isActive = displayGroup?.group_name === group.group_name;
                      const shadesOnlyCount = group.shades.filter(
                        (s) => s.shade_code.toUpperCase() !== 'COMMON'
                      ).length;
                      return (
                        <button
                          key={group.group_name}
                          onClick={() => setActiveGroupName(group.group_name)}
                          className={`w-full text-left px-3 py-2.5 rounded-xl text-sm font-semibold transition-all flex items-center justify-between cursor-pointer ${
                            isActive 
                              ? 'bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-400 border border-blue-200 dark:border-blue-800 shadow-xs font-bold' 
                              : 'text-gray-600 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-800/60 border border-transparent hover:border-gray-200 dark:hover:border-gray-700 hover:text-gray-900 dark:hover:text-white'
                          }`}
                        >
                          <span className="truncate">{group.group_name}</span>
                          <div className="flex items-center space-x-2 shrink-0">
                            <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md ${isActive ? 'bg-blue-100 dark:bg-blue-900/60 text-blue-700 dark:text-blue-300' : 'bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-400'}`}>
                              {shadesOnlyCount || group.shades.length}
                            </span>
                            {isActive && <ChevronRight className="w-4 h-4 text-blue-500" />}
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            </div>

            {/* Right Main Content: Matrix Grid */}
            <div className="lg:col-span-9 print:col-span-12">
              <AnimatePresence mode="wait">
                {displayGroup ? (
                  <motion.div
                    key={displayGroup.group_name}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    transition={{ duration: 0.2 }}
                    className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 shadow-xs overflow-hidden"
                  >
                    {/* Matrix Header */}
                    <div className="px-6 py-5 border-b border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div>
                        <div className="flex items-center space-x-2">
                          <h2 className="text-xl font-black text-gray-900 dark:text-white">{displayGroup.group_name}</h2>
                          <span className="px-2.5 py-0.5 rounded-md bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800 text-[10px] text-blue-700 dark:text-blue-300 font-bold uppercase tracking-wider">
                            Smart Grid Mode
                          </span>
                        </div>
                        <p className="text-sm text-gray-500 dark:text-gray-400 font-medium mt-1">
                          Live Stock Matrix •{' '}
                          {displayGroup.shades.filter((s) => s.shade_code.toUpperCase() !== 'COMMON').length} shades
                        </p>
                      </div>
                      
                      <div className="flex items-center space-x-3">
                        <div className="relative">
                          <button
                            type="button"
                            onClick={() => setExportOpen(!exportOpen)}
                            className="group flex items-center space-x-2 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition-all shadow-xs cursor-pointer"
                          >
                            <Download className="w-4 h-4 transition-transform duration-300 group-hover:scale-110 group-hover:-translate-y-0.5" />
                            <span>Export Matrix</span>
                            <ChevronDown className={`w-3.5 h-3.5 transition-transform ${exportOpen ? 'rotate-180' : ''}`} />
                          </button>
                          
                          <AnimatePresence>
                            {exportOpen && (
                              <motion.div
                                initial={{ opacity: 0, y: 5 }}
                                animate={{ opacity: 1, y: 0 }}
                                exit={{ opacity: 0, y: 5 }}
                                className="absolute right-0 mt-2 w-48 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl shadow-xl overflow-hidden z-50 divide-y divide-gray-100 dark:divide-gray-700"
                              >
                                <button
                                  onClick={exportToCSV}
                                  className="group w-full text-left px-4 py-2.5 text-xs font-bold text-gray-700 dark:text-gray-300 hover:bg-blue-50 dark:hover:bg-gray-700 hover:text-blue-700 dark:hover:text-white flex items-center space-x-2 transition-colors cursor-pointer"
                                >
                                  <TableProperties className="w-4 h-4 text-gray-400 group-hover:text-blue-600 transition-transform duration-300 group-hover:scale-110 group-hover:-translate-y-0.5" />
                                  <span>Download as CSV</span>
                                </button>
                                <button
                                  onClick={exportToPDF}
                                  className="group w-full text-left px-4 py-2.5 text-xs font-bold text-gray-700 dark:text-gray-300 hover:bg-blue-50 dark:hover:bg-gray-700 hover:text-blue-700 dark:hover:text-white flex items-center space-x-2 transition-colors cursor-pointer"
                                >
                                  <Printer className="w-4 h-4 text-gray-400 group-hover:text-blue-600 transition-transform duration-300 group-hover:scale-110 group-hover:-translate-y-0.5" />
                                  <span>Export as PDF</span>
                                </button>
                              </motion.div>
                            )}
                          </AnimatePresence>
                        </div>
                        
                        <div className="flex items-center space-x-2 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 px-4 py-2 rounded-xl">
                          <Boxes className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                          <div className="flex flex-col">
                            <span className="text-[10px] font-bold text-emerald-700 dark:text-emerald-400 uppercase tracking-wider leading-none mb-0.5">Group Total</span>
                            <span className="text-sm font-extrabold text-emerald-800 dark:text-emerald-200 leading-none">{displayGroup.group_total.toLocaleString()} pcs</span>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* CSS Grid Matrix */}
                    <div className="w-full overflow-x-auto">
                      <div className="min-w-[800px] w-full p-6">
                        
                        {/* Grid Header Row */}
                        <div 
                          className="grid gap-2 mb-3 px-3"
                          style={{ gridTemplateColumns: `minmax(120px, 1.5fr) repeat(${displayGroup.columns.length}, minmax(80px, 1fr)) minmax(100px, 1fr)` }}
                        >
                          <div className="text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">Shade Code</div>
                          {displayGroup.columns.map(col => (
                            <div key={col} className="text-right text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">{col}</div>
                          ))}
                          <div className="text-right text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">Total</div>
                        </div>

                        {/* Grid Data Rows */}
                        <div className="space-y-1.5 border-t border-gray-100 dark:border-gray-800 pt-3">
                          {displayGroup.shades.map((shade) => {
                            const isCommonRow = shade.shade_code.toUpperCase() === 'COMMON';
                            const isHighlighted =
                              highlightedShade &&
                              shade.shade_code.toUpperCase() === highlightedShade.toUpperCase();

                            return (
                              <div 
                                key={shade.shade_code}
                                className={`grid gap-2 items-center px-3 py-2.5 rounded-xl transition-all group border ${
                                  isHighlighted
                                    ? 'bg-blue-500/10 dark:bg-blue-500/15 border-blue-500/60 shadow-sm ring-1 ring-blue-500/30'
                                    : isCommonRow
                                    ? 'bg-blue-50/40 dark:bg-blue-950/20 hover:bg-blue-50/80 dark:hover:bg-blue-950/40 border-blue-100/80 dark:border-blue-900/40'
                                    : 'hover:bg-blue-50/60 dark:hover:bg-gray-800/50 border-transparent hover:border-blue-100 dark:hover:border-gray-700'
                                }`}
                                style={{ gridTemplateColumns: `minmax(120px, 1.5fr) repeat(${displayGroup.columns.length}, minmax(80px, 1fr)) minmax(100px, 1fr)` }}
                              >
                                {/* Row Header (Shade with Link to Item Movement Ledger) */}
                                <div className="flex items-center space-x-2">
                                  <Link
                                    href={`/inventory/item-ledger?shade=${encodeURIComponent(shade.shade_code)}&group=${encodeURIComponent(displayGroup.group_name)}`}
                                    className="inline-flex items-center gap-1.5 text-sm font-bold text-blue-700 dark:text-blue-400 hover:text-blue-900 dark:hover:text-blue-200 hover:underline group/item cursor-pointer"
                                    title={`Click to view Item Movement Ledger for ${isCommonRow ? 'Group Accessories' : shade.shade_code}`}
                                  >
                                    <span>{isCommonRow ? 'Group Accessory' : shade.shade_code}</span>
                                    <ExternalLink className="w-3 h-3 opacity-0 group-hover/item:opacity-100 transition-opacity" />
                                  </Link>
                                  {isCommonRow && (
                                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-blue-100 dark:bg-blue-950/70 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800/60">
                                      Shared
                                    </span>
                                  )}
                                  {shade.pcs_per_box && shade.pcs_per_box > 1 && (shade.main_item_pcs ?? 0) > 0 && (
                                    shade.has_mixed_box_sizes ? (
                                      <span
                                        className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60"
                                        title="Multiple box packing sizes exist in Item Ledger for this code"
                                      >
                                        Mixed Boxes ({shade.pcs_per_box}/box latest)
                                      </span>
                                    ) : (
                                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60">
                                        {Math.floor((shade.main_item_pcs || 0) / shade.pcs_per_box)} Box ({shade.pcs_per_box}/box)
                                      </span>
                                    )
                                  )}
                                  {isHighlighted && (
                                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-blue-500/20 text-blue-600 dark:text-blue-300 border border-blue-500/30 animate-pulse">
                                      Active
                                    </span>
                                  )}
                                </div>

                                {/* Dynamic Column Cells */}
                                {displayGroup.columns.map(col => (
                                  <div key={col} className="text-right text-sm font-semibold text-gray-700 dark:text-gray-300">
                                    {shade.stock[col] > 0 ? shade.stock[col].toLocaleString() : <span className="text-gray-300 dark:text-gray-600">-</span>}
                                  </div>
                                ))}
                                
                                {/* Row Total */}
                                <div className="text-right text-sm font-extrabold text-gray-900 dark:text-white group-hover:text-blue-800 dark:group-hover:text-blue-300 transition-colors">
                                  {shade.row_total.toLocaleString()}
                                </div>
                              </div>
                            );
                          })}
                        </div>

                        {/* Grid Footer (Totals Row) */}
                        <div 
                          className="grid gap-2 items-center px-3 py-4 mt-4 bg-gray-50 dark:bg-gray-800/60 rounded-xl border border-gray-200 dark:border-gray-700 shadow-xs"
                          style={{ gridTemplateColumns: `minmax(120px, 1.5fr) repeat(${displayGroup.columns.length}, minmax(80px, 1fr)) minmax(100px, 1fr)` }}
                        >
                          <div className="text-xs font-bold text-gray-600 dark:text-gray-400 uppercase tracking-wider">
                            Grand Totals
                          </div>
                          
                          {displayGroup.columns.map(col => (
                            <div key={col} className="text-right text-sm font-bold text-gray-900 dark:text-white">
                              {(displayGroup.group_type_totals[col] || 0).toLocaleString()}
                            </div>
                          ))}

                          <div className="text-right text-base font-extrabold text-emerald-700 dark:text-emerald-400">
                            {displayGroup.group_total.toLocaleString()}
                          </div>
                        </div>

                      </div>
                    </div>
                  </motion.div>
                ) : (
                  <div className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 shadow-xs p-12 text-center flex flex-col items-center justify-center">
                    <Search className="w-12 h-12 text-gray-300 dark:text-gray-600 mb-4" />
                    <h3 className="text-lg font-bold text-gray-900 dark:text-white">No matching data</h3>
                    <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">Try adjusting your search query.</p>
                  </div>
                )}
              </AnimatePresence>
            </div>

          </div>
        )}
      </main>
    </div>
  );
}
