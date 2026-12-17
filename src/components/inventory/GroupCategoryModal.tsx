'use client';

import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { FolderTree, Plus, X, Check, ChevronDown, Sparkles } from 'lucide-react';

export interface GroupCategoryModalProps {
  isOpen: boolean;
  groupName: string;
  existingCategories: string[];
  onConfirm: (category: string) => void;
  onCancel: () => void;
}

export default function GroupCategoryModal({
  isOpen,
  groupName,
  existingCategories = [],
  onConfirm,
  onCancel,
}: GroupCategoryModalProps) {
  const [selectedCategory, setSelectedCategory] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Strictly use user-created categories (Zero hardcoded defaults)
  const validCategories = Array.from(
    new Set(existingCategories.filter(c => c && c.trim() && c !== 'Uncategorized'))
  ).sort();

  useEffect(() => {
    if (isOpen) {
      setSelectedCategory('');
      setSearchQuery('');
      setIsDropdownOpen(false);
      setTimeout(() => inputRef.current?.focus(), 150);
    }
  }, [isOpen]);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setIsDropdownOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  if (!isOpen) return null;

  const filteredCategories = validCategories.filter((c) =>
    c.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const exactMatch = validCategories.find(
    (c) => c.toLowerCase() === searchQuery.trim().toLowerCase()
  );

  const handleSelect = (cat: string) => {
    setSelectedCategory(cat);
    setSearchQuery(cat);
    setIsDropdownOpen(false);
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const finalCategory = (searchQuery.trim() || selectedCategory.trim());
    if (finalCategory) {
      onConfirm(finalCategory);
    }
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 overflow-y-auto">
        {/* Backdrop */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onCancel}
          className="fixed inset-0 bg-black/80 backdrop-blur-sm"
        />

        {/* Modal Window */}
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 10 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 10 }}
          transition={{ duration: 0.2, ease: 'easeOut' }}
          className="relative w-full max-w-lg bg-gray-900 border border-gray-700/90 rounded-2xl shadow-2xl z-10 my-8"
        >
          {/* Header */}
          <div className="p-5 sm:p-6 border-b border-gray-800 flex items-start justify-between gap-4 bg-gradient-to-b from-gray-800/40 to-transparent rounded-t-2xl">
            <div className="flex items-center space-x-3.5">
              <div className="w-10 h-10 rounded-xl bg-blue-500/15 border border-blue-500/30 flex items-center justify-center text-blue-400 shrink-0">
                <FolderTree className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm sm:text-base font-semibold text-gray-200 flex items-center gap-2 flex-wrap">
                  <span>Assign Parent Category for</span>
                  <span className="font-bold text-white px-2 py-0.5 rounded-lg bg-blue-950/90 border border-blue-800/80 font-mono text-blue-300">
                    {groupName}
                  </span>
                </h3>
                <p className="text-xs text-gray-400 mt-1">
                  This is a new group. Please assign a parent category or create a new one.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onCancel}
              className="p-1.5 text-gray-400 hover:text-white rounded-lg hover:bg-gray-800 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Form Body */}
          <form onSubmit={handleFormSubmit} className="p-5 sm:p-6 space-y-5">
            {/* Searchable Combobox */}
            <div className="relative" ref={dropdownRef}>
              <label className="block text-xs font-bold text-gray-300 mb-1.5 uppercase tracking-wider">
                Parent Category Name <span className="text-blue-400">*</span>
              </label>
              <div className="relative">
                <input
                  ref={inputRef}
                  type="text"
                  required
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setSelectedCategory(e.target.value);
                    setIsDropdownOpen(true);
                  }}
                  onFocus={() => setIsDropdownOpen(true)}
                  placeholder="Type or select category name..."
                  className="w-full pl-4 pr-10 py-2.5 bg-gray-800/90 border border-gray-700 rounded-xl text-sm font-semibold text-white placeholder:text-gray-500 focus:bg-gray-800 focus:ring-2 focus:ring-blue-500 outline-none transition-all shadow-inner"
                />
                <button
                  type="button"
                  onClick={() => setIsDropdownOpen(!isDropdownOpen)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-white"
                >
                  <ChevronDown className="w-4 h-4" />
                </button>
              </div>

              {/* Dropdown Suggestions / Create Option */}
              {isDropdownOpen && (
                <div className="absolute top-full left-0 right-0 mt-1.5 bg-gray-900 border border-gray-700 rounded-xl shadow-2xl max-h-48 overflow-y-auto z-50 divide-y divide-gray-800">
                  {/* List user-created existing categories */}
                  {filteredCategories.length > 0 &&
                    filteredCategories.map((cat) => (
                      <div
                        key={cat}
                        onMouseDown={(e) => {
                          e.preventDefault();
                          handleSelect(cat);
                        }}
                        className="px-4 py-2.5 text-xs font-semibold text-gray-200 hover:bg-gray-800 hover:text-white cursor-pointer flex items-center justify-between transition-colors"
                      >
                        <span>{cat}</span>
                        {selectedCategory.toLowerCase() === cat.toLowerCase() && (
                          <Check className="w-3.5 h-3.5 text-blue-400" />
                        )}
                      </div>
                    ))}

                  {/* If user typed a new category name */}
                  {searchQuery.trim().length > 0 && !exactMatch && (
                    <div
                      onMouseDown={(e) => {
                        e.preventDefault();
                        handleSelect(searchQuery.trim());
                      }}
                      className="px-4 py-3 text-xs font-bold text-blue-400 bg-blue-950/60 hover:bg-blue-900/80 cursor-pointer flex items-center transition-colors"
                    >
                      <Plus className="w-4 h-4 mr-2 text-blue-400 shrink-0" />
                      <span>
                        Create category &quot;<span className="text-white font-bold">{searchQuery.trim()}</span>&quot;
                      </span>
                    </div>
                  )}

                  {/* Empty state when no categories exist and user hasn't typed anything */}
                  {validCategories.length === 0 && searchQuery.trim().length === 0 && (
                    <div className="px-4 py-4 text-center text-xs text-gray-400">
                      <p className="font-semibold text-gray-300">No categories created yet</p>
                      <p className="text-[11px] text-gray-500 mt-0.5">Type above to create your first category</p>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Quick Pick Chips (Only shown if user has already created categories) */}
            {validCategories.length > 0 && (
              <div className="space-y-2">
                <span className="text-[11px] font-bold text-gray-400 uppercase tracking-wider">
                  Existing Categories:
                </span>
                <div className="flex flex-wrap gap-2 max-h-24 overflow-y-auto">
                  {validCategories.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => handleSelect(cat)}
                      className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                        selectedCategory.toLowerCase() === cat.toLowerCase()
                          ? 'bg-blue-600 text-white shadow-md shadow-blue-600/30 ring-1 ring-blue-400'
                          : 'bg-gray-800 text-gray-300 hover:bg-gray-700 hover:text-white border border-gray-700/80'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Footer Buttons - Always Cleanly Positioned */}
            <div className="pt-4 border-t border-gray-800 flex items-center justify-end space-x-3">
              <button
                type="button"
                onClick={onCancel}
                className="px-4 py-2 text-xs font-semibold text-gray-300 hover:text-white hover:bg-gray-800 rounded-xl transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!searchQuery.trim()}
                className="px-5 py-2 bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold rounded-xl shadow-lg shadow-blue-600/30 flex items-center transition-all disabled:opacity-40 disabled:pointer-events-none cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5 mr-1.5" />
                <span>Confirm & Add</span>
              </button>
            </div>
          </form>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
