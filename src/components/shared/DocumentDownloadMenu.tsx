'use client';

import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  FileText,
  FileImage,
  Download,
  Loader2,
  ChevronDown,
  ExternalLink,
  Eye,
  MoreVertical
} from 'lucide-react';
import { downloadElementAsImage } from '@/lib/utils/exportImage';
import { getDocumentExportData } from '@/app/actions/documents';
import { formatDocumentFileName } from '@/lib/utils/documentNaming';
import InvoicePreview from '@/components/templates/InvoicePreview';
import ChallanPreview from '@/components/templates/ChallanPreview';
import EstimatePreview from '@/components/templates/EstimatePreview';

export interface DocumentDownloadMenuProps {
  docType: 'challan' | 'invoice' | 'estimate' | 'credit-note';
  docId: string;
  pdfUrl: string;
  defaultFileName?: string;
  previewElementId?: string;
  triggerIcon?: React.ReactNode;
  triggerLabel?: string;
  variant?: 'icon' | 'button' | 'outline' | 'pill' | 'dots';
  align?: 'left' | 'right';
  openDirection?: 'up' | 'down';
  className?: string;
  title?: string;
  viewUrl?: string;
  viewLabel?: string;
  extraActions?: React.ReactNode;
}

export default function DocumentDownloadMenu({
  docType,
  docId,
  pdfUrl,
  defaultFileName,
  previewElementId,
  triggerIcon,
  triggerLabel,
  variant = 'icon',
  align = 'right',
  openDirection = 'down',
  className = '',
  title = 'Download',
  viewUrl,
  viewLabel,
  extraActions
}: DocumentDownloadMenuProps) {
  const [mounted, setMounted] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [loadingFormat, setLoadingFormat] = useState<'png' | 'jpg' | null>(null);
  const [hiddenData, setHiddenData] = useState<{ type: string; data: any; filename: string } | null>(null);

  const containerRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const hiddenRenderRef = useRef<HTMLDivElement>(null);
  const [coords, setCoords] = useState<{ top: number; left: number } | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  const calculateCoords = () => {
    const el = buttonRef.current || containerRef.current;
    if (!el) return;

    const rect = el.getBoundingClientRect();
    const menuWidth = 224; // w-56 is 14rem = 224px
    const menuHeight = 220; // approximate height

    // Horizontal: align right edge of menu to right edge of button
    let left = align === 'left' ? rect.left : rect.right - menuWidth;
    if (left < 10) left = 10;
    if (left + menuWidth > window.innerWidth - 10) {
      left = window.innerWidth - menuWidth - 10;
    }

    // Vertical:
    const spaceBelow = window.innerHeight - rect.bottom;
    const openUp = openDirection === 'up' 
      ? rect.top > menuHeight || rect.top > spaceBelow
      : spaceBelow < menuHeight && rect.top > spaceBelow;

    let top = openUp ? rect.top - menuHeight - 6 : rect.bottom + 6;
    if (top < 10) top = 10;
    if (top + menuHeight > window.innerHeight - 10) {
      top = window.innerHeight - menuHeight - 10;
    }

    setCoords({ top, left });
  };

  // Keep coords updated on scroll or resize while open
  useEffect(() => {
    if (!isOpen) return;

    calculateCoords();
    const handleScrollOrResize = () => calculateCoords();
    window.addEventListener('scroll', handleScrollOrResize, true);
    window.addEventListener('resize', handleScrollOrResize);

    const handleOutsideClick = (e: MouseEvent) => {
      const clickedTrigger =
        (buttonRef.current && buttonRef.current.contains(e.target as Node)) ||
        (containerRef.current && containerRef.current.contains(e.target as Node));
      const clickedMenu = menuRef.current && menuRef.current.contains(e.target as Node);

      if (!clickedTrigger && !clickedMenu) {
        setIsOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      window.removeEventListener('scroll', handleScrollOrResize, true);
      window.removeEventListener('resize', handleScrollOrResize);
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const handleToggle = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isOpen) {
      calculateCoords();
      setIsOpen(true);
    } else {
      setIsOpen(false);
    }
  };

  const handleDownloadImage = async (format: 'png' | 'jpg') => {
    try {
      setIsProcessing(true);
      setLoadingFormat(format);

      // Render via offscreen standard A4 portal (794px) for 100% unclipped stationary output
      const exportData = await getDocumentExportData(docType, docId);
      setHiddenData(exportData);

      // Allow DOM to mount the hidden preview
      await new Promise((resolve) => setTimeout(resolve, 100));

      if (hiddenRenderRef.current) {
        const rawName = defaultFileName || exportData.filename;
        const cleanBase = formatDocumentFileName(docType, rawName);
        await downloadElementAsImage(hiddenRenderRef.current, cleanBase, format, {
          pixelRatio: 2,
          backgroundColor: '#ffffff',
        });
      }
      setHiddenData(null);
      setIsOpen(false);
    } catch (err: any) {
      console.error('Image export failed:', err);
      alert(`Failed to download image: ${err.message || 'Unknown error'}`);
    } finally {
      setIsProcessing(false);
      setLoadingFormat(null);
    }
  };

  return (
    <div
      ref={containerRef}
      className={`relative inline-block ${isOpen ? 'z-50' : 'z-10'} ${className}`}
    >
      {/* Trigger Button */}
      {variant === 'dots' ? (
        <button
          ref={buttonRef}
          type="button"
          onClick={handleToggle}
          className={`w-8 h-8 rounded-full transition-all flex items-center justify-center cursor-pointer shrink-0 ${
            isOpen
              ? 'bg-blue-600 text-white shadow-md shadow-blue-500/30 ring-2 ring-blue-400'
              : 'bg-blue-600 hover:bg-blue-500 text-white shadow-md shadow-blue-600/30'
          }`}
          title="Actions & Download"
        >
          {isProcessing ? (
            <Loader2 className="w-4 h-4 animate-spin text-white" />
          ) : (
            triggerIcon || <MoreVertical className="w-4 h-4 text-white" />
          )}
        </button>
      ) : variant === 'icon' ? (
        <button
          ref={buttonRef}
          type="button"
          onClick={handleToggle}
          className={`p-2 rounded-xl border transition-all flex items-center justify-center cursor-pointer ${
            isOpen
              ? 'bg-blue-600 text-white border-blue-600 shadow-md shadow-blue-500/20'
              : 'bg-gray-100 dark:bg-gray-800/80 hover:bg-gray-200 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-300 border-gray-200 dark:border-gray-700'
          }`}
        >
          {isProcessing ? (
            <Loader2 className="w-4 h-4 animate-spin text-blue-500" />
          ) : (
            triggerIcon || <Download className="w-4 h-4" />
          )}
        </button>
      ) : (
        <button
          ref={buttonRef}
          type="button"
          onClick={handleToggle}
          className={`w-full py-2.5 sm:py-3 px-4 rounded-xl text-xs sm:text-sm font-black flex items-center justify-center gap-2 transition-all cursor-pointer active:scale-95 ${
            variant === 'outline'
              ? 'bg-white dark:bg-gray-800 border-2 border-gray-200 dark:border-gray-700 text-gray-800 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700/60'
              : 'bg-blue-600 hover:bg-blue-700 text-white shadow-md shadow-blue-600/20'
          }`}
        >
          {isProcessing ? (
            <Loader2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 animate-spin" />
          ) : (
            triggerIcon || <Download className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
          )}
          <span>{triggerLabel || 'Download'}</span>
          <ChevronDown className={`w-3.5 h-3.5 transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`} />
        </button>
      )}

      {/* Popover Dropdown Menu (Portaled to body to guarantee zero clipping) */}
      {mounted && typeof document !== 'undefined' && createPortal(
        <AnimatePresence>
          {isOpen && coords && (
            <motion.div
              ref={menuRef}
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              transition={{ duration: 0.12 }}
              style={{
                position: 'fixed',
                top: `${coords.top}px`,
                left: `${coords.left}px`,
                width: '14rem',
                zIndex: 99999,
              }}
              className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700/80 rounded-2xl shadow-2xl overflow-hidden backdrop-blur-xl p-1.5"
            >
            {/* View Action (if provided) */}
            {viewUrl && (
              <div className="mb-1 border-b border-gray-100 dark:border-gray-800/80 pb-1">
                <a
                  href={viewUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => {
                    e.stopPropagation();
                    setIsOpen(false);
                  }}
                  className="w-full px-3 py-2 rounded-xl text-left text-xs font-semibold flex items-center justify-between text-gray-700 dark:text-gray-200 hover:bg-blue-50 dark:hover:bg-blue-950/40 hover:text-blue-600 dark:hover:text-blue-400 transition-colors group cursor-pointer"
                >
                  <div className="flex items-center gap-2.5">
                    <div className="w-6 h-6 rounded-lg bg-blue-100 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                      <Eye className="w-3.5 h-3.5" />
                    </div>
                    <div>
                      <p className="font-bold leading-tight">{viewLabel || 'View Document'}</p>
                      <p className="text-[10px] text-gray-400 group-hover:text-blue-500/70 font-normal">Open format in new tab</p>
                    </div>
                  </div>
                  <ExternalLink className="w-3 h-3 text-gray-400 group-hover:text-blue-500 opacity-60" />
                </a>
              </div>
            )}

            {/* Header label */}
            <div className="px-3 py-1 text-[9px] font-bold uppercase tracking-wider text-gray-400 dark:text-gray-500">
              Download Formats
            </div>

            {/* Option 1: PDF Document */}
            <a
              href={pdfUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => {
                e.stopPropagation();
                setIsOpen(false);
              }}
              className="w-full px-3 py-2 rounded-xl text-left text-xs font-semibold flex items-center justify-between text-gray-700 dark:text-gray-200 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:text-rose-600 dark:hover:text-rose-400 transition-colors group cursor-pointer"
            >
              <div className="flex items-center gap-2.5">
                <div className="w-6 h-6 rounded-lg bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                  <FileText className="w-3.5 h-3.5" />
                </div>
                <div>
                  <p className="font-bold leading-tight">PDF Document</p>
                  <p className="text-[10px] text-gray-400 group-hover:text-rose-500/70 font-normal">Official Printable</p>
                </div>
              </div>
              <span className="text-[9px] font-mono font-bold bg-rose-100 dark:bg-rose-900/60 text-rose-700 dark:text-rose-300 px-1.5 py-0.5 rounded">
                PDF
              </span>
            </a>

            {/* Option 2: PNG Image */}
            <button
              type="button"
              disabled={isProcessing}
              onClick={(e) => {
                e.stopPropagation();
                handleDownloadImage('png');
              }}
              className="w-full px-3 py-2 rounded-xl text-left text-xs font-semibold flex items-center justify-between text-gray-700 dark:text-gray-200 hover:bg-blue-50 dark:hover:bg-blue-950/40 hover:text-blue-600 dark:hover:text-blue-400 transition-colors group cursor-pointer disabled:opacity-50 mt-0.5"
            >
              <div className="flex items-center gap-2.5">
                <div className="w-6 h-6 rounded-lg bg-blue-100 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                  {loadingFormat === 'png' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <FileImage className="w-3.5 h-3.5" />
                  )}
                </div>
                <div>
                  <p className="font-bold leading-tight">PNG Image</p>
                  <p className="text-[10px] text-gray-400 group-hover:text-blue-500/70 font-normal">Crystal-Clear (Lossless)</p>
                </div>
              </div>
              <span className="text-[9px] font-mono font-bold bg-blue-100 dark:bg-blue-900/60 text-blue-700 dark:text-blue-300 px-1.5 py-0.5 rounded">
                PNG
              </span>
            </button>

            {/* Option 3: JPG Image */}
            <button
              type="button"
              disabled={isProcessing}
              onClick={(e) => {
                e.stopPropagation();
                handleDownloadImage('jpg');
              }}
              className="w-full px-3 py-2 rounded-xl text-left text-xs font-semibold flex items-center justify-between text-gray-700 dark:text-gray-200 hover:bg-amber-50 dark:hover:bg-amber-950/40 hover:text-amber-600 dark:hover:text-amber-400 transition-colors group cursor-pointer disabled:opacity-50 mt-0.5"
            >
              <div className="flex items-center gap-2.5">
                <div className="w-6 h-6 rounded-lg bg-amber-100 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                  {loadingFormat === 'jpg' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <FileImage className="w-3.5 h-3.5" />
                  )}
                </div>
                <div>
                  <p className="font-bold leading-tight">JPG Image</p>
                  <p className="text-[10px] text-gray-400 group-hover:text-amber-500/70 font-normal">Compact / WhatsApp</p>
                </div>
              </div>
              <span className="text-[9px] font-mono font-bold bg-amber-100 dark:bg-amber-900/60 text-amber-700 dark:text-amber-300 px-1.5 py-0.5 rounded">
                JPG
              </span>
            </button>

            {/* Extra Actions (e.g. Settle Bill) */}
            {extraActions && (
              <div
                className="mt-1 pt-1 border-t border-gray-100 dark:border-gray-800/80"
                onClick={(e) => {
                  e.stopPropagation();
                  setIsOpen(false);
                }}
              >
                {extraActions}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>,
      document.body
    )}

      {/* Hidden Portal for on-demand offscreen snapshot generation */}
      {typeof document !== 'undefined' && hiddenData && createPortal(
        <div
          style={{
            position: 'fixed',
            left: '-9999px',
            top: 0,
            width: '794px',
            zIndex: -999,
            backgroundColor: '#ffffff',
          }}
        >
          <div ref={hiddenRenderRef} className="bg-white text-black">
            {hiddenData.type === 'invoice' && <InvoicePreview data={hiddenData.data} />}
            {hiddenData.type === 'challan' && <ChallanPreview data={hiddenData.data} />}
            {hiddenData.type === 'estimate' && <EstimatePreview data={hiddenData.data} />}
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}
