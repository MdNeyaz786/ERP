'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import { Building2, AlertTriangle, Settings, ArrowRight, LayoutDashboard, X } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

interface CompanyRequiredModalProps {
  isOpen: boolean;
  onClose?: () => void;
  userRole: string | null;
  contextLabel?: string; // e.g. "an Estimate", "a Delivery Challan", "Estimates or Challans"
}

export default function CompanyRequiredModal({
  isOpen,
  onClose,
  userRole,
  contextLabel = 'Estimates or Challans',
}: CompanyRequiredModalProps) {
  const router = useRouter();
  const normalizedRole = (userRole || '').toString().trim().toUpperCase();
  const isAdmin = normalizedRole === 'ADMIN' || normalizedRole === 'ADMINISTRATOR';

  return (
    <AnimatePresence>
      {isOpen && (
        <div
          className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
          onClick={() => onClose && onClose()}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 10 }}
            transition={{ duration: 0.18 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-3xl shadow-2xl overflow-hidden p-6"
          >
            <div className="flex items-start justify-between gap-3 mb-4">
              <div className="w-12 h-12 rounded-2xl bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/25 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-6 h-6" />
              </div>

              {onClose && (
                <button
                  type="button"
                  onClick={onClose}
                  className="p-1.5 rounded-lg text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800 cursor-pointer"
                  aria-label="Close modal"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            <h3 className="text-lg font-black text-gray-900 dark:text-white tracking-tight">
              Company Settings Required
            </h3>

            {isAdmin ? (
              <p className="text-xs sm:text-sm text-gray-600 dark:text-gray-300 mt-2 leading-relaxed">
                No active company profile is configured yet. Please create and activate your{' '}
                <strong className="text-gray-900 dark:text-white">Company Settings</strong> first before creating {contextLabel}.
              </p>
            ) : (
              <p className="text-xs sm:text-sm text-gray-600 dark:text-gray-300 mt-2 leading-relaxed">
                No active company profile is configured yet. Please ask your{' '}
                <strong className="text-gray-900 dark:text-white">Admin</strong> to set up the{' '}
                <strong className="text-gray-900 dark:text-white">Company Settings</strong> first before creating {contextLabel}.
              </p>
            )}

            <div className="mt-6 pt-4 border-t border-gray-100 dark:border-gray-800 flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-2.5">
              {onClose && (
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2.5 rounded-xl border border-gray-200 dark:border-gray-700 text-xs font-bold text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 cursor-pointer"
                >
                  Close
                </button>
              )}

              {isAdmin ? (
                <button
                  type="button"
                  onClick={() => router.push('/admin/settings')}
                  className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-black flex items-center justify-center gap-2 shadow-lg shadow-blue-600/20 cursor-pointer"
                >
                  <Settings className="w-4 h-4" />
                  <span>Go to Company Settings</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => router.push('/dashboard')}
                  className="px-5 py-2.5 rounded-xl bg-gray-900 dark:bg-white text-white dark:text-gray-900 hover:opacity-90 text-xs font-black flex items-center justify-center gap-2 shadow-sm cursor-pointer"
                >
                  <LayoutDashboard className="w-4 h-4" />
                  <span>Go to Dashboard</span>
                </button>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
