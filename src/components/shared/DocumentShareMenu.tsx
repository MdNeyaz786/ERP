'use client';

import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  FileText,
  FileImage,
  Share2,
  Loader2,
  ChevronDown,
} from 'lucide-react';
import { shareElementAsImage } from '@/lib/utils/exportImage';
import { getDocumentExportData } from '@/app/actions/documents';
import { formatIndianCurrency } from '@/lib/utils/currency';
import { formatDocumentFileName } from '@/lib/utils/documentNaming';
import InvoicePreview from '@/components/templates/InvoicePreview';
import ChallanPreview from '@/components/templates/ChallanPreview';
import EstimatePreview from '@/components/templates/EstimatePreview';

export interface DocumentShareMenuProps {
  docType: 'challan' | 'invoice' | 'estimate' | 'credit-note';
  docId: string;
  pdfUrl: string;
  defaultFileName?: string;
  align?: 'left' | 'right';
  openDirection?: 'up' | 'down';
  className?: string;
  customPreviewData?: any;
  variant?: 'button' | 'outline' | 'default' | 'icon';
  triggerLabel?: string;
  title?: string;
  totalAmount?: number;
}

export default function DocumentShareMenu({
  docType,
  docId,
  pdfUrl,
  defaultFileName,
  align = 'right',
  openDirection = 'down',
  className = '',
  customPreviewData,
  variant = 'default',
  triggerLabel = 'Share',
  title = 'Share Document',
  totalAmount,
}: DocumentShareMenuProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [loadingFormat, setLoadingFormat] = useState<'pdf' | 'png' | 'jpg' | null>(null);
  const [hiddenData, setHiddenData] = useState<{ type: string; data: any; filename: string } | null>(null);

  const containerRef = useRef<HTMLDivElement>(null);
  const hiddenRenderRef = useRef<HTMLDivElement>(null);
  const getImageFileName = () => {
    const rawInputName = defaultFileName?.replace(/\.pdf$/i, '') || hiddenData?.filename?.replace(/\.pdf$/i, '') || 'Document';
    return formatDocumentFileName(docType, rawInputName);
  };
  const getEstimateAmount = () => (
    totalAmount ??
    customPreviewData?.totals?.grand_total ??
    customPreviewData?.grand_total ??
    customPreviewData?.total_amount ??
    hiddenData?.data?.totals?.grand_total ??
    hiddenData?.data?.grand_total ??
    hiddenData?.data?.total_amount
  );

  // Close on click outside
  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    if (isOpen) {
      document.addEventListener('mousedown', handleOutsideClick);
      return () => document.removeEventListener('mousedown', handleOutsideClick);
    }
  }, [isOpen]);

  const handleSharePdf = async () => {
    try {
      setIsProcessing(true);
      setLoadingFormat('pdf');
      const rawInputName = defaultFileName?.replace(/\.pdf$/i, '') || (hiddenData?.filename ? hiddenData.filename.replace(/\.pdf$/i, '') : 'Document');
      const cleanBase = formatDocumentFileName(docType, rawInputName);
      const filename = `${cleanBase}.pdf`;
      const res = await fetch(pdfUrl);
      if (!res.ok) throw new Error('Failed to fetch PDF for sharing');
      const blob = await res.blob();
      const file = new File([blob], filename, { type: 'application/pdf' });

      // Only include total amount for estimates; Challans are for drivers/transport and do not show amounts
      const isEstimate = docType === 'estimate';
      const amt = isEstimate ? getEstimateAmount() : undefined;

      const shareText = (amt !== undefined && amt !== null)
        ? `${filename}\nTotal Amount - ${formatIndianCurrency(amt)}`
        : filename;

      if (typeof navigator !== 'undefined' && navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({
          files: [file],
          text: shareText,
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
      setIsOpen(false);
    } catch (err: any) {
      if (err.name !== 'AbortError') {
        console.error('PDF share failed:', err);
        window.open(pdfUrl, '_blank');
      }
    } finally {
      setIsProcessing(false);
      setLoadingFormat(null);
    }
  };

  const handleShareImage = async (format: 'png' | 'jpg') => {
    try {
      setIsProcessing(true);
      setLoadingFormat(format);

      if (customPreviewData) {
        setHiddenData({
          type: docType,
          data: customPreviewData,
          filename: defaultFileName?.replace(/\.pdf$/i, '') || 'Document',
        });
      } else {
        const exportData = await getDocumentExportData(docType, docId);
        setHiddenData(exportData);
      }

      await new Promise((resolve) => setTimeout(resolve, 120));

      if (hiddenRenderRef.current) {
        const cleanBase = getImageFileName();
        const ext = format === 'jpg' ? 'jpg' : 'png';
        const filename = `${cleanBase}.${ext}`;
        const amount = docType === 'estimate' ? getEstimateAmount() : undefined;
        const shareText = amount !== undefined && amount !== null
          ? `${filename}\nTotal Amount - ${formatIndianCurrency(amount)}`
          : filename;

        await shareElementAsImage(hiddenRenderRef.current, cleanBase, format, {
          pixelRatio: 2,
          backgroundColor: '#ffffff',
          shareText,
        });
      }
      setHiddenData(null);
      setIsOpen(false);
    } catch (err: any) {
      if (err.name !== 'AbortError') {
        console.error('Image share failed:', err);
        alert(`Failed to share image: ${err?.message || 'Unknown error'}`);
      }
    } finally {
      setIsProcessing(false);
      setLoadingFormat(null);
    }
  };

  return (
    <div ref={containerRef} className={`relative inline-block ${isOpen ? 'z-50' : 'z-10'} ${className}`}>
      {/* Offscreen unclipped A4 container for stationary quality rendering */}
      {hiddenData && (
        <div
          style={{
            position: 'fixed',
            left: '-9999px',
            top: '-9999px',
            width: '794px',
            zIndex: -1,
            pointerEvents: 'none',
            opacity: 0,
          }}
        >
          <div ref={hiddenRenderRef} className="bg-white p-8">
            {hiddenData.type === 'invoice' && <InvoicePreview data={hiddenData.data} />}
            {hiddenData.type === 'challan' && <ChallanPreview data={hiddenData.data} />}
            {hiddenData.type === 'estimate' && <EstimatePreview data={hiddenData.data} />}
          </div>
        </div>
      )}

      {/* Main Trigger Button */}
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        disabled={isProcessing}
        className={
          variant === 'button'
            ? 'w-full py-2.5 sm:py-3 px-4 bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white text-xs sm:text-sm font-black rounded-xl shadow-md shadow-emerald-600/20 flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-50'
            : variant === 'outline'
            ? 'w-full py-2.5 px-4 bg-white dark:bg-gray-800 border-2 border-gray-200 dark:border-gray-700 text-gray-800 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700/60 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-all cursor-pointer'
            : 'px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white text-xs font-bold rounded-xl shadow-md shadow-emerald-600/20 flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-50'
        }
        title={title}
      >
        {isProcessing ? (
          <Loader2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 animate-spin" />
        ) : (
          <Share2 className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
        )}
        <span>{triggerLabel}</span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-emerald-200 transition-transform duration-200 ${
            isOpen ? 'rotate-180' : ''
          }`}
        />
      </button>

      {/* Dropdown Menu Popover */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, y: openDirection === 'up' ? -6 : 6, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: openDirection === 'up' ? -6 : 6, scale: 0.95 }}
            transition={{ duration: 0.12 }}
            className={`absolute ${align === 'right' ? 'right-0' : 'left-0'} ${
              openDirection === 'up' ? 'bottom-full mb-2' : 'top-full mt-2'
            } w-56 sm:w-60 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-2xl shadow-2xl p-2 z-50 backdrop-blur-xl space-y-1`}
          >
            <div className="px-2.5 py-1 text-[10px] font-black uppercase tracking-wider text-gray-400 border-b border-gray-100 dark:border-gray-800 mb-1 flex items-center justify-between">
              <span>Share Format</span>
              <span className="text-emerald-500 font-bold">WhatsApp Ready</span>
            </div>

            {/* 1. Share PDF */}
            <button
              type="button"
              onClick={handleSharePdf}
              disabled={isProcessing}
              className="w-full px-2.5 py-2 rounded-xl hover:bg-emerald-50/80 dark:hover:bg-emerald-950/40 text-left flex items-center gap-2.5 transition-colors group cursor-pointer"
            >
              <div className="w-7 h-7 rounded-lg bg-red-100 dark:bg-red-950/60 text-red-600 dark:text-red-400 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                {loadingFormat === 'pdf' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <FileText className="w-3.5 h-3.5" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold text-gray-900 dark:text-white leading-tight">Share PDF</p>
                <p className="text-[10px] text-gray-400 leading-tight">Official PDF document</p>
              </div>
            </button>

            {/* 2. Share PNG */}
            <button
              type="button"
              onClick={() => handleShareImage('png')}
              disabled={isProcessing}
              className="w-full px-2.5 py-2 rounded-xl hover:bg-emerald-50/80 dark:hover:bg-emerald-950/40 text-left flex items-center gap-2.5 transition-colors group cursor-pointer"
            >
              <div className="w-7 h-7 rounded-lg bg-blue-100 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                {loadingFormat === 'png' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <FileImage className="w-3.5 h-3.5" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold text-gray-900 dark:text-white leading-tight">Share PNG</p>
                <p className="text-[10px] text-gray-400 leading-tight">High-resolution photo</p>
              </div>
            </button>

            {/* 3. Share JPG */}
            <button
              type="button"
              onClick={() => handleShareImage('jpg')}
              disabled={isProcessing}
              className="w-full px-2.5 py-2 rounded-xl hover:bg-emerald-50/80 dark:hover:bg-emerald-950/40 text-left flex items-center gap-2.5 transition-colors group cursor-pointer"
            >
              <div className="w-7 h-7 rounded-lg bg-amber-100 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                {loadingFormat === 'jpg' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <FileImage className="w-3.5 h-3.5" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold text-gray-900 dark:text-white leading-tight">Share JPG</p>
                <p className="text-[10px] text-gray-400 leading-tight">Compact photo for fast share</p>
              </div>
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
