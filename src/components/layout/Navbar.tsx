'use client';

import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { 
  LayoutDashboard, ArrowDownToLine, ArrowUpFromLine, TableProperties, Settings, 
  Menu, X, ArrowLeftRight, ArrowRight, Flame, Loader2, ShieldAlert, ChevronDown, Package, 
  FileText, Calculator, BarChart, Sun, Moon, BookOpen, Database, Archive, Activity,
  Search, WifiOff, AlertTriangle, Plus, Layers, LogOut, User, FolderTree, Users,
  ArrowLeft, Phone, MapPin, Building2, Copy, Check, MessageSquare, Bot, UserPlus
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { searchGlobalInventory, type GlobalSearchResultItem } from '@/app/actions/inventory';
import { searchGlobalParties, type GlobalSearchPartyItem } from '@/app/actions/parties';
import { getUserProfile, type UserProfile } from '@/app/actions/auth';
import { signOut } from '@/app/actions/login';
import { useTheme } from 'next-themes';

type NavItem = {
  name: string;
  href?: string;
  icon: any;
  color: string;
  bg: string;
  items?: { name: string; href: string; icon: any; color: string; bg: string }[];
};

export default function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [navigatingTo, setNavigatingTo] = useState<string | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [userRole, setUserRole] = useState<string | null>(null);
  const [activeDropdown, setActiveDropdown] = useState<string | null>(null);
  const [isProfileMenuOpen, setIsProfileMenuOpen] = useState(false);
  const { theme, setTheme } = useTheme();

  // ── Global Search State ──────────────────────────────────────────
  type SearchType = 'item' | 'party';
  const [searchType, setSearchType] = useState<SearchType>('item');
  const [mounted, setMounted] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<GlobalSearchResultItem[]>([]);
  const [partyResults, setPartyResults] = useState<GlobalSearchPartyItem[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [isSearchError, setIsSearchError] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [selectedSearchItem, setSelectedSearchItem] = useState<GlobalSearchResultItem | null>(null);
  const [selectedParty, setSelectedParty] = useState<GlobalSearchPartyItem | null>(null);
  const [isMobileSearchExpanded, setIsMobileSearchExpanded] = useState(false);
  const [copiedGstin, setCopiedGstin] = useState(false);
  const searchContainerRef = useRef<HTMLDivElement>(null);
  const profileContainerRef = useRef<HTMLDivElement>(null);
  const mobileSearchInputRef = useRef<HTMLInputElement>(null);
  const dropdownTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const handleDropdownEnter = (name: string) => {
    if (dropdownTimeoutRef.current) {
      clearTimeout(dropdownTimeoutRef.current);
      dropdownTimeoutRef.current = null;
    }
    setActiveDropdown(name);
  };

  const handleDropdownLeave = () => {
    if (dropdownTimeoutRef.current) {
      clearTimeout(dropdownTimeoutRef.current);
    }
    dropdownTimeoutRef.current = setTimeout(() => {
      setActiveDropdown(null);
    }, 150);
  };

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    getUserProfile().then((profile) => {
      if (profile) {
        setUserProfile(profile);
        if (profile.role) setUserRole(profile.role);
      }
    }).catch(console.error);
  }, []);

  // Clear navigating state & search dropdown when route changes
  useEffect(() => {
    setNavigatingTo(null);
    setIsMobileMenuOpen(false);
    setActiveDropdown(null);
    setIsSearchOpen(false);
    setIsProfileMenuOpen(false);
    setIsMobileSearchExpanded(false);
  }, [pathname]);

  // Click outside listener to close search dropdown & profile menu
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (searchContainerRef.current && !searchContainerRef.current.contains(event.target as Node)) {
        setIsSearchOpen(false);
        setIsMobileSearchExpanded(false);
      }
      if (profileContainerRef.current && !profileContainerRef.current.contains(event.target as Node)) {
        setIsProfileMenuOpen(false);
      }
    }
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setIsSearchOpen(false);
        setIsMobileSearchExpanded(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  // Auto-focus mobile search input when expanded
  useEffect(() => {
    if (isMobileSearchExpanded) {
      const timer = setTimeout(() => {
        mobileSearchInputRef.current?.focus();
      }, 60);
      return () => clearTimeout(timer);
    }
  }, [isMobileSearchExpanded]);

  // ── Debounced Global Search Effect ──────────────────────────
  useEffect(() => {
    const q = searchQuery.trim();
    if (!q) {
      setSearchResults([]);
      setPartyResults([]);
      setIsSearching(false);
      setIsSearchError(false);
      setHasSearched(false);
      return;
    }

    setIsSearching(true);
    setIsSearchError(false);

    const timer = setTimeout(async () => {
      // Offline check
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setIsSearchError(true);
        setIsSearching(false);
        setHasSearched(true);
        return;
      }

      try {
        if (searchType === 'item') {
          const results = await searchGlobalInventory(q);
          setSearchResults(results);
        } else {
          const results = await searchGlobalParties(q);
          setPartyResults(results);
        }
        setIsSearchError(false);
        setHasSearched(true);
      } catch (err) {
        console.error('Navbar global search error:', err);
        setIsSearchError(true);
      } finally {
        setIsSearching(false);
      }
    }, 300);

    return () => clearTimeout(timer);
  }, [searchQuery, searchType]);

  const handleSelectItem = (item: GlobalSearchResultItem) => {
    setIsSearchOpen(false);
    setIsMobileSearchExpanded(false);
    setSelectedSearchItem(item);
  };

  const handleSelectParty = (party: GlobalSearchPartyItem) => {
    setIsSearchOpen(false);
    setIsMobileSearchExpanded(false);
    setSelectedParty(party);
  };

  const getInitials = (name?: string | null, email?: string | null) => {
    if (name) {
      const parts = name.trim().split(' ');
      if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
      return name.slice(0, 2).toUpperCase();
    }
    if (email) return email.slice(0, 2).toUpperCase();
    return 'U';
  };

  const navStructure: NavItem[] = [
    { name: 'Dashboard', href: '/dashboard', icon: LayoutDashboard, color: 'text-blue-500', bg: 'bg-blue-50 dark:bg-blue-950/40' },
    {
      name: 'Inventory',
      icon: Package,
      color: 'text-emerald-500',
      bg: 'bg-emerald-50 dark:bg-emerald-950/40',
      items: [
        { name: 'Inward Stock', href: '/inventory/inward', icon: ArrowDownToLine, color: 'text-emerald-500', bg: 'bg-emerald-50' },
        { name: 'Dispatch', href: '/inventory/outward', icon: ArrowUpFromLine, color: 'text-indigo-500', bg: 'bg-indigo-50' },
        { name: 'Return', href: '/inventory/return', icon: ArrowLeftRight, color: 'text-amber-500', bg: 'bg-amber-50' },
        { name: 'Damage', href: '/inventory/damage', icon: Flame, color: 'text-red-500', bg: 'bg-red-50' },
        { name: 'Estimates', href: '/sales/estimates', icon: Calculator, color: 'text-blue-500', bg: 'bg-blue-50' },
        { name: 'Matrix View', href: '/inventory/matrix', icon: TableProperties, color: 'text-fuchsia-500', bg: 'bg-fuchsia-50' },
      ]
    },
    {
      name: 'Sales & Billing',
      icon: FileText,
      color: 'text-purple-500',
      bg: 'bg-purple-50 dark:bg-purple-950/40',
      items: [
        // Temporarily hidden: Sales Register is blocked in middleware.
        // { name: 'Sales Register', href: '/sales/register', icon: BarChart, color: 'text-purple-500', bg: 'bg-purple-50' },
        { name: 'Party Ledger', href: '/sales/ledger', icon: BookOpen, color: 'text-amber-500', bg: 'bg-amber-50' },
        { name: 'Item Ledger', href: '/inventory/item-ledger', icon: Package, color: 'text-teal-500', bg: 'bg-teal-50' },
        { name: 'Estimate Ledger', href: '/sales/estimates/ledger', icon: Calculator, color: 'text-blue-500', bg: 'bg-blue-50' },
      ]
    }
  ];

  const normalizedRole = userRole?.toUpperCase() || '';
  if (normalizedRole === 'ADMIN' || normalizedRole === 'ADMINISTRATOR') {
    navStructure.push({
      name: 'Admin',
      icon: ShieldAlert,
      color: 'text-red-500',
      bg: 'bg-red-50 dark:bg-red-950/40',
      items: [
        { name: 'Admin Overview', href: '/admin', icon: ShieldAlert, color: 'text-red-500', bg: 'bg-red-50' },
        { name: 'User Management', href: '/admin/users', icon: UserPlus, color: 'text-cyan-500', bg: 'bg-cyan-50' },
        { name: 'AI Action History', href: '/admin/ai-history', icon: Bot, color: 'text-purple-500', bg: 'bg-purple-50' },
        { name: 'Master Stock', href: '/admin/inventory', icon: Package, color: 'text-teal-500', bg: 'bg-teal-50' },
        { name: 'Party Manager', href: '/admin/parties', icon: Users, color: 'text-pink-500', bg: 'bg-pink-50' },
        { name: 'Category Manager', href: '/admin/categories', icon: FolderTree, color: 'text-violet-500', bg: 'bg-violet-50' },
        { name: 'Company Settings', href: '/admin/settings', icon: Settings, color: 'text-blue-500', bg: 'bg-blue-50' },
        { name: 'Surgical Strike', href: '/admin/surgical-strike', icon: Database, color: 'text-amber-500', bg: 'bg-amber-50' },
        { name: 'Ledger Archival', href: '/admin/archival', icon: Archive, color: 'text-indigo-500', bg: 'bg-indigo-50' },
        { name: 'Spy Timeline', href: '/admin/spy-timeline', icon: Activity, color: 'text-emerald-500', bg: 'bg-emerald-50' },
      ]
    });
  }

  const renderSearchResultsContent = () => {
    if (isSearching) {
      return (
        <div className="p-5 text-center text-gray-500 dark:text-gray-400 text-xs flex items-center justify-center space-x-2">
          <Loader2 className="w-4 h-4 animate-spin text-blue-500" />
          <span>{searchType === 'item' ? 'Searching catalog items...' : 'Searching business parties...'}</span>
        </div>
      );
    }

    if (isSearchError) {
      return (
        <div className="p-4 text-center text-red-500 dark:text-red-400 text-xs flex items-center justify-center space-x-2">
          <WifiOff className="w-4 h-4 shrink-0" />
          <span>Search offline or service unavailable</span>
        </div>
      );
    }

    if (searchType === 'item') {
      if (hasSearched && searchResults.length === 0) {
        return (
          <div className="p-5 text-center text-gray-500 dark:text-gray-400 text-xs">
            <AlertTriangle className="w-5 h-5 mx-auto mb-1.5 text-amber-500 opacity-80" />
            <p className="font-bold text-gray-700 dark:text-gray-300">No items found for &ldquo;{searchQuery}&rdquo;</p>
            <p className="text-[11px] text-gray-400 dark:text-gray-500 mt-0.5">Check shade code or group name</p>
          </div>
        );
      }

      return (
        <div>
          <div className="px-3.5 py-2 bg-gray-50 dark:bg-gray-800/80 text-[10px] font-black uppercase tracking-wider text-gray-500 dark:text-gray-400 flex justify-between items-center border-b border-gray-100 dark:border-gray-800">
            <span>Matched Catalog Items</span>
            <span className="text-blue-600 dark:text-blue-400 font-bold">{searchResults.length} found</span>
          </div>
          {searchResults.map((item) => (
            <div
              key={item.id}
              onClick={() => handleSelectItem(item)}
              className="px-3.5 py-2.5 hover:bg-blue-50/70 dark:hover:bg-gray-800/90 cursor-pointer transition-colors flex items-center justify-between gap-3 border-b border-gray-100 dark:border-gray-800/60 last:border-0"
            >
              <div className="flex items-center space-x-2.5 min-w-0 flex-1">
                <span className="font-mono font-extrabold text-xs text-gray-900 dark:text-white px-2 py-0.5 rounded bg-gray-100 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 shrink-0">
                  {item.shade_code}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold text-gray-900 dark:text-gray-200 truncate">
                    <span>{item.group_name}</span>
                    <span className="text-[11px] text-gray-500 dark:text-gray-400 font-normal ml-1.5">
                      ({item.item_category}{item.accessory_name ? ` • ${item.accessory_name}` : ''})
                    </span>
                  </p>
                </div>
              </div>

              <div className="text-right shrink-0">
                <span
                  className={`text-[11px] font-mono font-bold px-2.5 py-0.5 rounded-full whitespace-nowrap ${
                    item.total_pcs > 10
                      ? 'text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/80 border border-emerald-200 dark:border-emerald-800/60'
                      : item.total_pcs > 0
                      ? 'text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/80 border border-amber-200 dark:border-amber-800/60'
                      : 'text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/80 border border-red-200 dark:border-red-800/60'
                  }`}
                >
                  {item.total_pcs} pcs
                </span>
              </div>
            </div>
          ))}
        </div>
      );
    }

    // Party Search Results
    if (hasSearched && partyResults.length === 0) {
      return (
        <div className="p-5 text-center text-gray-500 dark:text-gray-400 text-xs">
          <AlertTriangle className="w-5 h-5 mx-auto mb-1.5 text-amber-500 opacity-80" />
          <p className="font-bold text-gray-700 dark:text-gray-300">No party found for &ldquo;{searchQuery}&rdquo;</p>
          <p className="text-[11px] text-gray-400 dark:text-gray-500 mt-0.5">Check party name, phone number, or GSTIN</p>
        </div>
      );
    }

    return (
      <div>
        <div className="px-3.5 py-2 bg-gray-50 dark:bg-gray-800/80 text-[10px] font-black uppercase tracking-wider text-gray-500 dark:text-gray-400 flex justify-between items-center border-b border-gray-100 dark:border-gray-800">
          <span>Matched Business Parties</span>
          <span className="text-purple-600 dark:text-purple-400 font-bold">{partyResults.length} found</span>
        </div>
        {partyResults.map((party) => (
          <div
            key={party.id}
            onClick={() => handleSelectParty(party)}
            className="px-3.5 py-3 hover:bg-purple-50/60 dark:hover:bg-gray-800/90 cursor-pointer transition-colors flex items-center justify-between gap-3 border-b border-gray-100 dark:border-gray-800/60 last:border-0"
          >
            <div className="flex items-start space-x-2.5 min-w-0 flex-1">
              <div className="w-8 h-8 rounded-xl bg-purple-100 dark:bg-purple-950/80 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800/60 flex items-center justify-center font-black text-xs shrink-0 mt-0.5">
                {party.party_name ? party.party_name.charAt(0).toUpperCase() : 'P'}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <p className="text-xs font-black text-gray-900 dark:text-white truncate">
                    {party.party_name}
                  </p>
                  {party.state && (
                    <span className="text-[9px] font-bold px-1.5 py-0.2 bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-400 rounded">
                      {party.state}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2 mt-1 text-[11px] text-gray-500 dark:text-gray-400 flex-wrap">
                  {party.phone ? (
                    <span className="inline-flex items-center gap-1 font-medium text-emerald-600 dark:text-emerald-400">
                      <Phone className="w-3 h-3" />
                      {party.phone}
                    </span>
                  ) : null}
                  {party.gstin ? (
                    <span className="inline-flex items-center gap-1 font-mono text-[10px] bg-gray-100 dark:bg-gray-800 px-1 rounded">
                      GST: {party.gstin}
                    </span>
                  ) : null}
                  {party.address ? (
                    <span className="inline-flex items-center gap-1 text-[10px] text-gray-400 truncate max-w-[200px]">
                      <MapPin className="w-2.5 h-2.5 shrink-0" />
                      {party.address}
                    </span>
                  ) : null}
                </div>
              </div>
            </div>

            <div className="text-right shrink-0">
              <span className="text-[10px] font-bold text-purple-600 dark:text-purple-400 bg-purple-50 dark:bg-purple-950/60 border border-purple-200 dark:border-purple-800/60 px-2 py-1 rounded-lg hover:bg-purple-100 transition-colors">
                Details →
              </span>
            </div>
          </div>
        ))}
      </div>
    );
  };

  return (
    <nav className="bg-white dark:bg-gray-900/95 dark:backdrop-blur-xl border-b border-gray-200 dark:border-gray-800 sticky top-0 z-50 shadow-xs print:hidden transition-colors duration-300 relative">
      <div className="max-w-[1800px] mx-auto px-3 sm:px-6 lg:px-8">
        <div className="flex justify-between h-16 items-center gap-2 sm:gap-4">
          
          {/* Left Section: Logo & Nav Links */}
          <motion.div
            animate={
              isMobileSearchExpanded
                ? { opacity: 0, x: -60, width: 0, pointerEvents: 'none' }
                : { opacity: 1, x: 0, width: 'auto', pointerEvents: 'auto' }
            }
            transition={{ duration: 0.28, ease: [0.32, 0.72, 0, 1] }}
            className="flex items-center shrink-0 overflow-hidden lg:overflow-visible lg:!opacity-100 lg:!translate-x-0 lg:!w-auto lg:!pointer-events-auto"
          >
            {/* Brand */}
            <div className="flex-shrink-0 flex items-center pr-2 sm:pr-6 border-r-0 lg:border-r border-gray-100 dark:border-gray-800">
              <Link href="/dashboard" className="flex items-center space-x-1.5 sm:space-x-2">
                <span className="text-lg sm:text-xl font-black text-gray-900 dark:text-white tracking-tight">
                  Floor <span className="text-blue-600">Book</span>
                </span>
              </Link>
            </div>

            {/* Desktop Navigation Links */}
            <div className="hidden lg:-my-px lg:ml-6 lg:flex lg:space-x-1 items-center">
              {navStructure.map((link) => {
                const Icon = link.icon;
                
                if (link.items) {
                  const isActive = link.items.some(sub => pathname === sub.href || (sub.href !== '/admin' && pathname.startsWith(sub.href + '/')) || (sub.href === '/admin' && pathname === '/admin'));
                  const isMultiColumn = link.items.length > 4;
                  return (
                    <div 
                      key={link.name}
                      className="relative group inline-block"
                      onMouseEnter={() => handleDropdownEnter(link.name)}
                      onMouseLeave={handleDropdownLeave}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          if (dropdownTimeoutRef.current) clearTimeout(dropdownTimeoutRef.current);
                          setActiveDropdown(activeDropdown === link.name ? null : link.name);
                        }}
                        className={`inline-flex items-center px-3 py-2 rounded-xl text-sm font-bold transition-all cursor-pointer ${
                          isActive
                            ? `${link.bg} ${link.color} shadow-xs border border-transparent`
                            : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white hover:bg-gray-100 dark:hover:bg-gray-800 border border-transparent'
                        }`}
                      >
                        <Icon className={`w-4 h-4 mr-2 transition-transform duration-300 group-hover:scale-110 ${isActive ? link.color : 'text-gray-400 group-hover:' + link.color}`} />
                        {link.name}
                        <ChevronDown className={`w-4 h-4 ml-1 opacity-50 group-hover:opacity-100 transition-transform duration-300 ${activeDropdown === link.name ? 'rotate-180 opacity-100' : 'group-hover:rotate-180'}`} />
                      </button>

                      {/* Dropdown Menu */}
                      <AnimatePresence>
                        {activeDropdown === link.name && (
                          <motion.div
                            initial={{ opacity: 0, y: 8 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: 8, transition: { duration: 0.15 } }}
                            className="absolute left-0 top-full pt-1.5 z-50"
                          >
                            <div className={`${
                              isMultiColumn
                                ? 'w-[440px] p-2.5 grid grid-cols-2 gap-1.5'
                                : 'w-56 py-2 divide-y divide-gray-50 dark:divide-gray-800/40'
                            } rounded-2xl bg-white dark:bg-gray-900/95 backdrop-blur-md border border-gray-200 dark:border-gray-800 shadow-2xl overflow-hidden`}>
                            {link.items.map((subItem) => {
                              const isSubActive = pathname === subItem.href || (subItem.href !== '/admin' && pathname.startsWith(subItem.href + '/')) || (subItem.href === '/admin' && pathname === '/admin');
                              const SubIcon = subItem.icon;
                              return (
                                <Link
                                  key={subItem.name}
                                  href={subItem.href}
                                  onClick={() => {
                                    if (pathname !== subItem.href) setNavigatingTo(subItem.href);
                                    setActiveDropdown(null);
                                  }}
                                  className={`group/sub flex items-center ${
                                    isMultiColumn ? 'px-3 py-2 rounded-xl' : 'px-4 py-2.5'
                                  } text-xs font-bold transition-all ${
                                    isSubActive 
                                      ? 'text-blue-600 dark:text-blue-400 bg-blue-50/90 dark:bg-blue-950/60 font-black shadow-xs' 
                                      : 'text-gray-700 dark:text-gray-300 hover:bg-gray-100/80 dark:hover:bg-gray-800 hover:text-gray-900 dark:hover:text-white'
                                  }`}
                                >
                                  {navigatingTo === subItem.href ? (
                                    <Loader2 className={`w-4 h-4 mr-2.5 animate-spin shrink-0 ${subItem.color}`} />
                                  ) : (
                                    <div className={`w-6 h-6 rounded-lg ${subItem.bg} dark:bg-gray-800 flex items-center justify-center mr-2.5 shrink-0 group-hover/sub:scale-110 transition-transform`}>
                                      <SubIcon className={`w-3.5 h-3.5 ${subItem.color}`} />
                                    </div>
                                  )}
                                  <span className="truncate">{subItem.name}</span>
                                </Link>
                              );
                            })}
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  );
                }

                // Flat Link
                const isActive = pathname === link.href || (link.href && pathname.startsWith(link.href + '/'));
                return (
                  <Link
                    key={link.name}
                    href={link.href!}
                    onClick={() => {
                      if (pathname !== link.href) setNavigatingTo(link.href!);
                    }}
                    className={`group inline-flex items-center px-3 py-2 rounded-xl text-sm font-bold transition-all ${
                      isActive
                        ? `${link.bg} ${link.color} shadow-xs border border-transparent`
                        : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white hover:bg-gray-100 dark:hover:bg-gray-800 border border-transparent'
                    }`}
                  >
                    {navigatingTo === link.href ? (
                      <Loader2 className={`w-4 h-4 mr-2 animate-spin ${isActive ? link.color : 'text-gray-400 group-hover:' + link.color}`} />
                    ) : (
                      <Icon className={`w-4 h-4 mr-2 transition-transform duration-300 group-hover:scale-110 ${isActive ? link.color : 'text-gray-400 group-hover:' + link.color}`} />
                    )}
                    {link.name}
                  </Link>
                );
              })}
            </div>
          </motion.div>

          {/* Global Search Bar: In-place smooth morphing for mobile and fixed max-w for desktop */}
          <motion.div
            layout
            transition={{ duration: 0.28, ease: [0.32, 0.72, 0, 1] }}
            className={`relative transition-all duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] ${
              isMobileSearchExpanded
                ? 'flex-1 w-full mx-0 z-50'
                : 'flex-1 max-w-[210px] xs:max-w-[250px] sm:max-w-[340px] lg:max-w-[460px] mx-1 lg:mx-2'
            }`}
            ref={searchContainerRef}
          >
            <div className="relative flex items-center bg-gray-100 dark:bg-gray-800/90 border border-gray-200 dark:border-gray-700/80 rounded-xl p-1 focus-within:ring-2 focus-within:ring-blue-500/50 focus-within:bg-white dark:focus-within:bg-gray-850 transition-all shadow-xs">
              {/* Type Switcher Segmented Control:
                  - Always visible on desktop (lg:flex)
                  - On mobile (<lg): smoothly appears only when expanded!
              */}
              <div
                className={`${
                  isMobileSearchExpanded ? 'flex' : 'hidden lg:flex'
                } items-center p-0.5 bg-gray-200/80 dark:bg-gray-700/70 rounded-lg shrink-0 mr-1.5 animate-in fade-in zoom-in-95 duration-200`}
              >
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setSearchType('item');
                    if (searchType !== 'item') setSearchResults([]);
                  }}
                  className={`flex items-center gap-1 px-2 py-1 rounded-md text-[10px] font-black transition-all cursor-pointer ${
                    searchType === 'item'
                      ? 'bg-white dark:bg-gray-900 text-blue-600 dark:text-blue-400 shadow-xs'
                      : 'text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white'
                  }`}
                  title="Search Items (Shades, Groups, Stock)"
                >
                  <Package className="w-3 h-3" />
                  <span>Item</span>
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setSearchType('party');
                    if (searchType !== 'party') setPartyResults([]);
                  }}
                  className={`flex items-center gap-1 px-2 py-1 rounded-md text-[10px] font-black transition-all cursor-pointer ${
                    searchType === 'party'
                      ? 'bg-white dark:bg-gray-900 text-purple-600 dark:text-purple-400 shadow-xs'
                      : 'text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white'
                  }`}
                  title="Search Business Parties (Name, Phone, GSTIN)"
                >
                  <Users className="w-3 h-3" />
                  <span>Party</span>
                </button>
              </div>

              {/* Search Icon (shown when mobile is not expanded) */}
              {!isMobileSearchExpanded && (
                <div className="lg:hidden pl-1.5 pr-1.5 flex items-center pointer-events-none text-gray-400 shrink-0">
                  <Search className="w-3.5 h-3.5" />
                </div>
              )}

              {/* Input */}
              <div className="relative flex-1 flex items-center min-w-0">
                <input
                  ref={mobileSearchInputRef}
                  type="text"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setIsSearchOpen(true);
                  }}
                  onClick={() => {
                    if (!isMobileSearchExpanded) {
                      setIsMobileSearchExpanded(true);
                    }
                    setIsSearchOpen(true);
                  }}
                  onFocus={() => {
                    if (!isMobileSearchExpanded) {
                      setIsMobileSearchExpanded(true);
                    }
                    setIsSearchOpen(true);
                  }}
                  placeholder={
                    !isMobileSearchExpanded
                      ? "Search shade or party..."
                      : searchType === 'item'
                      ? "Search shade (e.g. PP201)..."
                      : "Search party name, phone, GSTIN..."
                  }
                  className="w-full pl-1 sm:pl-2 pr-7 py-1 bg-transparent text-xs font-bold text-gray-900 dark:text-white placeholder:text-gray-400 outline-none"
                />
                {isSearching ? (
                  <Loader2 className="w-3.5 h-3.5 text-blue-500 animate-spin absolute right-1 pointer-events-none" />
                ) : searchQuery ? (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setSearchQuery('');
                      setSearchResults([]);
                      setPartyResults([]);
                      setIsSearchOpen(false);
                    }}
                    className="absolute right-1 p-0.5 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                ) : null}
              </div>
            </div>

            {/* Search Dropdown */}
            <AnimatePresence>
              {isSearchOpen && searchQuery.trim().length > 0 && (
                <motion.div
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 8, transition: { duration: 0.15 } }}
                  className="fixed inset-x-2 top-[68px] sm:inset-x-4 max-w-lg lg:max-w-none sm:mx-auto lg:mx-0 lg:absolute lg:inset-x-0 lg:top-full lg:mt-1.5 w-full bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700/90 rounded-2xl shadow-2xl overflow-hidden z-50 divide-y divide-gray-100 dark:divide-gray-800 max-h-[75vh] lg:max-h-80 overflow-y-auto"
                >
                  {renderSearchResultsContent()}
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>

          {/* Mobile Backdrop: Clicking anywhere outside smoothly collapses search */}
          <AnimatePresence>
            {isMobileSearchExpanded && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.2 }}
                onClick={() => {
                  setIsMobileSearchExpanded(false);
                  setIsSearchOpen(false);
                }}
                className="lg:hidden fixed inset-0 top-16 bg-black/40 backdrop-blur-xs z-40"
              />
            )}
          </AnimatePresence>

          {/* Right Section: Desktop Theme Toggle & User Profile */}
          <div className="hidden lg:flex items-center space-x-3 shrink-0">
            {/* Desktop Theme Toggle */}
            <button
              onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
              className="p-2 rounded-xl bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors cursor-pointer shrink-0 shadow-xs"
              title="Toggle Theme"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-indigo-600" />}
            </button>

            {/* Desktop User Profile Badge & Dropdown */}
            <div className="relative" ref={profileContainerRef}>
              <button
                type="button"
                onClick={() => setIsProfileMenuOpen(!isProfileMenuOpen)}
                className="flex items-center space-x-2 pl-2 border-l border-gray-200 dark:border-gray-800 cursor-pointer group"
              >
                <div className="w-8 h-8 rounded-full overflow-hidden bg-blue-600 text-white font-black text-xs flex items-center justify-center shadow-sm border border-gray-200 dark:border-gray-700">
                  {userProfile?.avatar_url ? (
                    <img
                      src={userProfile.avatar_url}
                      alt={userProfile.name || 'User'}
                      className="w-full h-full object-cover"
                      onError={(e) => {
                        (e.target as HTMLElement).style.display = 'none';
                      }}
                    />
                  ) : (
                    <span>{getInitials(userProfile?.name, userProfile?.email)}</span>
                  )}
                </div>
                <ChevronDown className="w-3.5 h-3.5 text-gray-400 group-hover:text-gray-600 dark:group-hover:text-gray-200 transition-transform duration-200" />
              </button>

              <AnimatePresence>
                {isProfileMenuOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 8 }}
                    className="absolute right-0 mt-2 w-64 rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 shadow-2xl overflow-hidden p-3 z-50"
                  >
                    <div className="flex items-center space-x-3 pb-3 border-b border-gray-100 dark:border-gray-800">
                      <div className="w-10 h-10 rounded-full overflow-hidden bg-blue-600 text-white font-black text-sm flex items-center justify-center shrink-0 border border-gray-200 dark:border-gray-700">
                        {userProfile?.avatar_url ? (
                          <img
                            src={userProfile.avatar_url}
                            alt={userProfile.name || 'User'}
                            className="w-full h-full object-cover"
                            onError={(e) => {
                              (e.target as HTMLElement).style.display = 'none';
                            }}
                          />
                        ) : (
                          <span>{getInitials(userProfile?.name, userProfile?.email)}</span>
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-black text-gray-900 dark:text-white truncate">
                          {userProfile?.name || 'User'}
                        </p>
                        <p className="text-[11px] text-gray-500 dark:text-gray-400 truncate">
                          {userProfile?.email || ''}
                        </p>
                        <span className="inline-block mt-0.5 text-[9px] font-extrabold uppercase px-1.5 py-0.5 rounded bg-blue-100 dark:bg-blue-950/70 text-blue-700 dark:text-blue-300">
                          {userProfile?.role || 'Staff'}
                        </span>
                      </div>
                    </div>

                    <div className="pt-2">
                      <button
                        type="button"
                        onClick={async () => {
                          await signOut();
                        }}
                        className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-xl text-xs font-black text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors cursor-pointer"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        <span>Sign Out</span>
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>

          {/* Mobile Right Controls: EXACTLY ONE Theme Toggle & Hamburger Button */}
          <motion.div
            animate={
              isMobileSearchExpanded
                ? { opacity: 0, x: 50, width: 0, pointerEvents: 'none' }
                : { opacity: 1, x: 0, width: 'auto', pointerEvents: 'auto' }
            }
            transition={{ duration: 0.28, ease: [0.32, 0.72, 0, 1] }}
            className="flex items-center lg:hidden space-x-1.5 shrink-0 overflow-hidden"
          >
            {/* Single Mobile Theme Toggle */}
            <button
              onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
              className="p-2 rounded-xl bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors cursor-pointer shrink-0 shadow-xs"
              title="Toggle Theme"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-indigo-600" />}
            </button>

            {/* Hamburger Menu Button */}
            <button
              onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
              className="p-2 rounded-xl text-gray-600 dark:text-gray-300 hover:text-gray-900 dark:hover:text-white bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors cursor-pointer shrink-0 shadow-xs"
              aria-label="Open Navigation Menu"
            >
              {isMobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </motion.div>
        </div>
      </div>

      {/* Mobile Drawer Menu */}
      <AnimatePresence>
        {isMobileMenuOpen && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.18 }}
            className="lg:hidden bg-white dark:bg-gray-950 border-b border-gray-200 dark:border-gray-800 shadow-2xl absolute w-full z-40 max-h-[85vh] overflow-y-auto"
          >
            <div className="px-3 pt-3 pb-5 space-y-1">
              {navStructure.map((link) => {
                const Icon = link.icon;

                if (link.items) {
                  const isMultiColumn = link.items.length > 4;
                  return (
                    <div key={link.name} className="mb-2">
                      <div className={`px-3 py-1.5 flex items-center text-xs font-bold uppercase tracking-widest ${link.color} opacity-80`}>
                        <Icon className="w-3.5 h-3.5 mr-2" /> {link.name}
                      </div>
                      <div className={`ml-2 pl-1 ${isMultiColumn ? 'grid grid-cols-2 gap-1.5' : 'space-y-0.5 border-l border-gray-200 dark:border-gray-800 pl-2'}`}>
                        {link.items.map((subItem) => {
                          const isSubActive = pathname === subItem.href || (subItem.href !== '/admin' && pathname.startsWith(subItem.href + '/')) || (subItem.href === '/admin' && pathname === '/admin');
                          const SubIcon = subItem.icon;
                          return (
                            <Link
                              key={subItem.name}
                              href={subItem.href}
                              onClick={() => {
                                if (pathname !== subItem.href) setNavigatingTo(subItem.href);
                                setIsMobileMenuOpen(false);
                              }}
                              className={`group flex items-center px-3 py-2.5 rounded-xl text-xs font-bold transition-all ${
                                isSubActive
                                  ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 font-black shadow-xs'
                                  : 'text-gray-600 dark:text-gray-300 hover:text-gray-900 dark:hover:text-white bg-gray-50/60 dark:bg-gray-900/60 hover:bg-gray-100 dark:hover:bg-gray-800'
                              }`}
                            >
                              {navigatingTo === subItem.href ? (
                                <Loader2 className={`w-4 h-4 mr-2 animate-spin shrink-0 ${subItem.color}`} />
                              ) : (
                                <SubIcon className={`w-4 h-4 mr-2 shrink-0 ${subItem.color}`} />
                              )}
                              <span className="truncate">{subItem.name}</span>
                            </Link>
                          );
                        })}
                      </div>
                    </div>
                  );
                }

                const isActive = pathname === link.href || (link.href && pathname.startsWith(link.href + '/'));
                return (
                  <Link
                    key={link.name}
                    href={link.href!}
                    onClick={() => {
                      if (pathname !== link.href) setNavigatingTo(link.href!);
                    }}
                    className={`group flex items-center px-3 py-2.5 rounded-xl text-xs font-bold transition-all ${
                      isActive
                        ? 'bg-blue-50 dark:bg-gray-800 text-blue-600 dark:text-white font-black'
                        : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white hover:bg-gray-50 dark:hover:bg-gray-800/60'
                    }`}
                  >
                    {navigatingTo === link.href ? (
                      <Loader2 className={`w-4 h-4 mr-2.5 animate-spin ${link.color}`} />
                    ) : (
                      <Icon className={`w-4 h-4 mr-2.5 ${isActive ? link.color : link.color + ' opacity-70'}`} />
                    )}
                    {link.name}
                  </Link>
                );
              })}

              {/* Mobile Drawer Bottom User Profile Card */}
              <div className="mt-4 pt-4 border-t border-gray-200 dark:border-gray-800">
                <div className="flex items-center justify-between p-3 rounded-2xl bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-800 shadow-xs">
                  <div className="flex items-center space-x-3 min-w-0">
                    <div className="w-10 h-10 rounded-full overflow-hidden bg-blue-600 flex items-center justify-center shrink-0 border border-gray-200 dark:border-gray-700 shadow-xs">
                      {userProfile?.avatar_url ? (
                        <img
                          src={userProfile.avatar_url}
                          alt={userProfile.name || 'User'}
                          className="w-full h-full object-cover"
                          onError={(e) => {
                            (e.target as HTMLElement).style.display = 'none';
                          }}
                        />
                      ) : (
                        <span className="text-white font-black text-xs">
                          {getInitials(userProfile?.name, userProfile?.email)}
                        </span>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-black text-gray-900 dark:text-white truncate">
                        {userProfile?.name || 'User'}
                      </p>
                      <p className="text-[11px] text-gray-500 dark:text-gray-400 truncate">
                        {userProfile?.email || ''}
                      </p>
                      <span className="inline-block mt-0.5 text-[9px] font-extrabold uppercase px-1.5 py-0.5 rounded bg-blue-100 dark:bg-blue-950/70 text-blue-700 dark:text-blue-300">
                        {userProfile?.role || 'Staff'}
                      </span>
                    </div>
                  </div>

                  {/* Sign Out Button */}
                  <button
                    type="button"
                    onClick={async () => {
                      await signOut();
                    }}
                    title="Sign Out"
                    className="p-2.5 rounded-xl bg-red-50 hover:bg-red-100 dark:bg-red-950/50 dark:hover:bg-red-900/60 text-red-600 dark:text-red-400 border border-red-200 dark:border-red-900/50 transition-all cursor-pointer shrink-0"
                  >
                    <LogOut className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── Search Redirect Confirmation Modal (English) ── */}
      {mounted && typeof document !== 'undefined' && createPortal(
        <AnimatePresence>
          {selectedSearchItem && (
            <div 
              className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-in fade-in duration-200"
              onClick={() => setSelectedSearchItem(null)}
            >
              <motion.div
                initial={{ opacity: 0, scale: 0.95, y: 10 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95, y: 10 }}
                transition={{ duration: 0.2 }}
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-md bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-3xl shadow-2xl overflow-hidden p-5 sm:p-6"
              >
                <div className="flex items-start gap-3.5 mb-4">
                  <div className="w-11 h-11 rounded-2xl bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20 flex items-center justify-center shrink-0">
                    <ArrowRight className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-base sm:text-lg font-black text-gray-900 dark:text-white">
                      Navigate to Inventory Matrix?
                    </h3>
                    <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400 mt-1 leading-relaxed">
                      Do you want to leave the current page and inspect stock details for shade{' '}
                      <strong className="text-gray-900 dark:text-white font-black">
                        {selectedSearchItem.shade_code} ({selectedSearchItem.group_name})
                      </strong>?
                    </p>
                  </div>
                </div>

                <div className="bg-amber-50 dark:bg-amber-950/30 p-3.5 rounded-2xl border border-amber-200/80 dark:border-amber-900/50 mb-5 text-xs text-amber-900 dark:text-amber-300 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                  <span>
                    <b>Please Note:</b> Any unsaved data or draft entries on your active screen may be lost when you navigate away.
                  </span>
                </div>

                <div className="flex items-center justify-end gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => setSelectedSearchItem(null)}
                    className="px-3 py-2 text-xs font-bold text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-xl transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const item = selectedSearchItem;
                      setSelectedSearchItem(null);
                      setSearchQuery('');
                      router.push(`/inventory/matrix?search=${encodeURIComponent(item.shade_code)}`);
                    }}
                    className="px-3.5 py-2 bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 text-gray-800 dark:text-gray-200 text-xs font-bold rounded-xl transition-all flex items-center gap-1.5 cursor-pointer"
                  >
                    <TableProperties className="w-3.5 h-3.5 text-blue-500" />
                    <span>Matrix View</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const item = selectedSearchItem;
                      setSelectedSearchItem(null);
                      setSearchQuery('');
                      router.push(`/inventory/item-ledger?shade=${encodeURIComponent(item.shade_code)}&group=${encodeURIComponent(item.group_name)}`);
                    }}
                    className="px-4 py-2 bg-blue-600 hover:bg-blue-700 active:scale-95 text-white text-xs font-bold rounded-xl shadow-md shadow-blue-600/25 transition-all flex items-center gap-1.5 cursor-pointer"
                  >
                    <Package className="w-3.5 h-3.5" />
                    <span>Open Item Ledger</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </motion.div>
            </div>
          )}

          {/* ── Party Details & Ledger Navigation Modal ── */}
          {selectedParty && (
            <div 
              className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-in fade-in duration-200"
              onClick={() => setSelectedParty(null)}
            >
              <motion.div
                initial={{ opacity: 0, scale: 0.95, y: 10 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95, y: 10 }}
                transition={{ duration: 0.2 }}
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-md bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-3xl shadow-2xl overflow-hidden p-5 sm:p-6"
              >
                {/* Header */}
                <div className="flex items-start justify-between gap-3 mb-4">
                  <div className="flex items-center gap-3">
                    <div className="w-11 h-11 rounded-2xl bg-purple-500/10 text-purple-600 dark:text-purple-400 border border-purple-500/20 flex items-center justify-center shrink-0">
                      <Users className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="text-base sm:text-lg font-black text-gray-900 dark:text-white leading-tight">
                        {selectedParty.party_name}
                      </h3>
                      {selectedParty.state && (
                        <span className="inline-block mt-0.5 text-[10px] font-bold text-gray-500 dark:text-gray-400 bg-gray-100 dark:bg-gray-800 px-2 py-0.5 rounded">
                          {selectedParty.state}
                        </span>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedParty(null)}
                    className="p-1.5 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 rounded-xl hover:bg-gray-100 dark:hover:bg-gray-800 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {/* Details Cards */}
                <div className="space-y-2.5 mb-5">
                  {/* Phone */}
                  <div className="p-3 bg-gray-50 dark:bg-gray-800/60 rounded-xl border border-gray-200/80 dark:border-gray-700/60 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-7 h-7 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                        <Phone className="w-3.5 h-3.5" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-[10px] font-bold uppercase text-gray-400 tracking-wider">Phone / Mobile</p>
                        <p className="text-xs font-bold text-gray-900 dark:text-white truncate">
                          {selectedParty.phone || 'Not available'}
                        </p>
                      </div>
                    </div>
                    {selectedParty.phone && (
                      <div className="flex items-center gap-1 shrink-0">
                        <a
                          href={`tel:${selectedParty.phone}`}
                          className="px-2.5 py-1 text-[11px] font-bold bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg transition-colors inline-flex items-center gap-1 shadow-xs"
                        >
                          <Phone className="w-3 h-3" />
                          <span>Call</span>
                        </a>
                        <a
                          href={`https://wa.me/91${selectedParty.phone.replace(/[^0-9]/g, '')}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-2.5 py-1 text-[11px] font-bold bg-green-600 hover:bg-green-700 text-white rounded-lg transition-colors inline-flex items-center gap-1 shadow-xs"
                          title="Chat on WhatsApp"
                        >
                          <MessageSquare className="w-3 h-3" />
                        </a>
                      </div>
                    )}
                  </div>

                  {/* GSTIN */}
                  <div className="p-3 bg-gray-50 dark:bg-gray-800/60 rounded-xl border border-gray-200/80 dark:border-gray-700/60 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-7 h-7 rounded-lg bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                        <Building2 className="w-3.5 h-3.5" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-[10px] font-bold uppercase text-gray-400 tracking-wider">GSTIN Number</p>
                        <p className="text-xs font-mono font-bold text-gray-900 dark:text-white truncate">
                          {selectedParty.gstin || 'Unregistered / Not Added'}
                        </p>
                      </div>
                    </div>
                    {selectedParty.gstin && (
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard.writeText(selectedParty.gstin!);
                          setCopiedGstin(true);
                          setTimeout(() => setCopiedGstin(false), 2000);
                        }}
                        className="px-2 py-1 text-[10px] font-bold bg-gray-200 dark:bg-gray-700 hover:bg-gray-300 dark:hover:bg-gray-600 text-gray-700 dark:text-gray-200 rounded-lg transition-colors inline-flex items-center gap-1 cursor-pointer shrink-0"
                      >
                        {copiedGstin ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                        <span>{copiedGstin ? 'Copied' : 'Copy'}</span>
                      </button>
                    )}
                  </div>

                  {/* Address */}
                  {selectedParty.address && (
                    <div className="p-3 bg-gray-50 dark:bg-gray-800/60 rounded-xl border border-gray-200/80 dark:border-gray-700/60 flex items-start gap-2.5">
                      <div className="w-7 h-7 rounded-lg bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0 mt-0.5">
                        <MapPin className="w-3.5 h-3.5" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-[10px] font-bold uppercase text-gray-400 tracking-wider">Address</p>
                        <p className="text-xs font-medium text-gray-700 dark:text-gray-300 leading-relaxed">
                          {selectedParty.address}
                        </p>
                      </div>
                    </div>
                  )}
                </div>

                {/* Footer Buttons */}
                <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-gray-100 dark:border-gray-800">
                  <button
                    type="button"
                    onClick={() => setSelectedParty(null)}
                    className="px-4 py-2 text-xs font-bold text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-xl transition-colors cursor-pointer"
                  >
                    Close
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const party = selectedParty;
                      setSelectedParty(null);
                      setSearchQuery('');
                      router.push(`/sales/ledger?partyId=${party.id}`);
                    }}
                    className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 active:scale-95 text-white text-xs font-bold rounded-xl shadow-md shadow-blue-600/25 transition-all flex items-center gap-1.5 cursor-pointer"
                  >
                    <BookOpen className="w-3.5 h-3.5" />
                    <span>Open Party Ledger</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>,
        document.body
      )}
    </nav>
  );
}
