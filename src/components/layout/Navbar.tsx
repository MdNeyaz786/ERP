'use client';

import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  LayoutDashboard, ArrowDownToLine, ArrowUpFromLine, TableProperties, Settings,
  Menu, X, ArrowLeftRight, ArrowRight, Flame, Loader2, ShieldAlert, ChevronDown, Package,
  FileText, Calculator, Sun, Moon, BookOpen, Database, Archive, Activity,
  Search, WifiOff, AlertTriangle, LogOut, FolderTree, Users,
  Phone, MapPin, Building2, Copy, Check, MessageSquare, UserPlus,
  PanelLeftClose, PanelLeftOpen
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { searchGlobalInventory, type GlobalSearchResultItem } from '@/app/actions/inventory';
import { searchGlobalParties, type GlobalSearchPartyItem } from '@/app/actions/parties';
import { getUserProfile, type UserProfile } from '@/app/actions/auth';
import { signOut } from '@/app/actions/login';
import { useTheme } from 'next-themes';

type NavSubItem = {
  name: string;
  href: string;
  icon: any;
};

type NavItem = {
  name: string;
  href?: string;
  icon: any;
  items?: NavSubItem[];
};

export default function Navbar({ children }: { children?: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({
    Inventory: true,
    'Sales & Billing': true,
    Admin: false,
  });
  const [navigatingTo, setNavigatingTo] = useState<string | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [userRole, setUserRole] = useState<string | null>(null);
  const [avatarFailed, setAvatarFailed] = useState(false);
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
  const mobileSearchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setMounted(true);
    try {
      const savedCollapse = localStorage.getItem('erp_sidebar_collapsed');
      if (savedCollapse === 'true') setIsSidebarCollapsed(true);
    } catch {}
  }, []);

  const toggleSidebarCollapse = () => {
    setIsSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('erp_sidebar_collapsed', String(next));
      } catch {}
      return next;
    });
  };

  useEffect(() => {
    getUserProfile()
      .then((profile) => {
        if (profile) {
          setUserProfile(profile);
          setAvatarFailed(false);
          if (profile.role) setUserRole(profile.role);
        }
      })
      .catch(console.error);
  }, []);

  // Auto-open active sidebar group & clear transient states on route change
  useEffect(() => {
    setNavigatingTo(null);
    setIsMobileMenuOpen(false);
    setIsSearchOpen(false);
    setIsMobileSearchExpanded(false);

    if (pathname.startsWith('/admin')) {
      setOpenGroups((prev) => ({ ...prev, Admin: true }));
    } else if (pathname.startsWith('/sales')) {
      setOpenGroups((prev) => ({ ...prev, 'Sales & Billing': true }));
    } else if (pathname.startsWith('/inventory')) {
      setOpenGroups((prev) => ({ ...prev, Inventory: true }));
    }
  }, [pathname]);

  // Click outside listener
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (searchContainerRef.current && !searchContainerRef.current.contains(event.target as Node)) {
        setIsSearchOpen(false);
        setIsMobileSearchExpanded(false);
      }
    }
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setIsSearchOpen(false);
        setIsMobileSearchExpanded(false);
        setIsMobileMenuOpen(false);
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
      const parts = name.trim().split(/\s+/).filter(Boolean);
      if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
      return name.slice(0, 2).toUpperCase();
    }
    if (email) return email.slice(0, 2).toUpperCase();
    return 'U';
  };

  const renderUserAvatar = (sizeClass = 'w-9 h-9', textSizeClass = 'text-xs') => (
    <div
      className={`${sizeClass} rounded-full overflow-hidden bg-blue-600 text-white font-black ${textSizeClass} flex items-center justify-center shrink-0 border border-gray-200 dark:border-gray-700 shadow-xs`}
    >
      {userProfile?.avatar_url && !avatarFailed ? (
        <img
          src={userProfile.avatar_url}
          alt={userProfile.name || 'User'}
          className="w-full h-full object-cover"
          onError={() => setAvatarFailed(true)}
        />
      ) : (
        <span>{getInitials(userProfile?.name, userProfile?.email)}</span>
      )}
    </div>
  );

  const isDarkTheme = mounted && theme === 'dark';

  const navStructure: NavItem[] = [
    {
      name: 'Dashboard',
      href: '/dashboard',
      icon: LayoutDashboard,
    },
    {
      name: 'Inventory',
      icon: Package,
      items: [
        { name: 'Inward Stock', href: '/inventory/inward', icon: ArrowDownToLine },
        { name: 'Dispatch', href: '/inventory/outward', icon: ArrowUpFromLine },
        { name: 'Return', href: '/inventory/return', icon: ArrowLeftRight },
        { name: 'Damage', href: '/inventory/damage', icon: Flame },
        { name: 'Estimates', href: '/sales/estimates', icon: Calculator },
        { name: 'Matrix View', href: '/inventory/matrix', icon: TableProperties },
      ],
    },
    {
      name: 'Sales & Billing',
      icon: FileText,
      items: [
        { name: 'Party Ledger', href: '/sales/ledger', icon: BookOpen },
        { name: 'Item Ledger', href: '/inventory/item-ledger', icon: Package },
        { name: 'Estimate Ledger', href: '/sales/estimates/ledger', icon: Calculator },
      ],
    },
  ];

  const normalizedRole = userRole?.toUpperCase() || '';
  if (normalizedRole === 'ADMIN' || normalizedRole === 'ADMINISTRATOR') {
    navStructure.push({
      name: 'Admin',
      icon: ShieldAlert,
      items: [
        { name: 'Admin Overview', href: '/admin', icon: ShieldAlert },
        { name: 'User Management', href: '/admin/users', icon: UserPlus },
        { name: 'Master Stock', href: '/admin/inventory', icon: Package },
        { name: 'Party Manager', href: '/admin/parties', icon: Users },
        { name: 'Category Manager', href: '/admin/categories', icon: FolderTree },
        { name: 'Company Settings', href: '/admin/settings', icon: Settings },
        { name: 'Surgical Strike', href: '/admin/surgical-strike', icon: Database },
        { name: 'Ledger Archival', href: '/admin/archival', icon: Archive },
        { name: 'Spy Timeline', href: '/admin/spy-timeline', icon: Activity },
      ],
    });
  }

  const isSubRouteActive = (href: string) =>
    pathname === href ||
    (href !== '/admin' && pathname.startsWith(href + '/')) ||
    (href === '/admin' && pathname === '/admin');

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
    <div className="min-h-screen flex bg-gray-50 dark:bg-[#06090e] font-sans">
      {/* ═══════════════════════════════════════════════════════════════════ */}
      {/* DESKTOP LEFT COLLAPSIBLE SIDEBAR (Visible lg+)                      */}
      {/* ═══════════════════════════════════════════════════════════════════ */}
      <aside
        className={`hidden lg:flex flex-col sticky top-0 h-screen shrink-0 bg-white dark:bg-[#0b1120] border-r border-slate-200/80 dark:border-slate-800/80 z-40 transition-all duration-200 print:hidden ${
          isSidebarCollapsed ? 'w-[76px]' : 'w-56'
        }`}
      >
        {/* Sidebar Top: Brand Logo (No collapse icon inside sidebar) */}
        <div
          className={`h-16 flex items-center border-b border-slate-100 dark:border-slate-800/80 shrink-0 ${
            isSidebarCollapsed ? 'justify-center px-2' : 'justify-start px-4'
          }`}
        >
          <Link href="/dashboard" className="flex items-center gap-2.5 min-w-0" title="Floor Book">
            <img
              src="/floor-book-icon.png"
              alt="Floor Book Logo"
              className={`${
                isSidebarCollapsed ? 'w-9 h-9 rounded-xl' : 'w-7 h-7 rounded-lg'
              } object-cover shrink-0 shadow-xs transition-all`}
            />
            {!isSidebarCollapsed && (
              <span className="text-[17px] font-extrabold text-slate-900 dark:text-white tracking-tight truncate">
                Floor <span className="text-blue-600 dark:text-blue-500">Book</span>
              </span>
            )}
          </Link>
        </div>

        {/* Sidebar Navigation Links */}
        <div className="flex-1 overflow-y-auto overflow-x-hidden no-scrollbar py-3 px-2 space-y-2">
          {navStructure.map((link) => {
            const Icon = link.icon;

            if (link.items) {
              const isGroupActive = link.items.some((sub) => isSubRouteActive(sub.href));
              const isOpen = !!openGroups[link.name];

              if (isSidebarCollapsed) {
                return (
                  <div key={link.name} className="flex flex-col items-center">
                    {/* Larger Parent Group Icon */}
                    <button
                      type="button"
                      onClick={() => {
                        const firstHref = link.items?.[0]?.href;
                        if (firstHref && pathname !== firstHref) {
                          setNavigatingTo(firstHref);
                          router.push(firstHref);
                        }
                      }}
                      title={link.name}
                      className={`w-10 h-10 flex items-center justify-center rounded-xl transition-all cursor-pointer shrink-0 ${
                        isGroupActive
                          ? 'bg-blue-600 text-white shadow-sm shadow-blue-600/25'
                          : 'bg-slate-100 dark:bg-slate-800/90 text-slate-800 dark:text-slate-100 hover:bg-blue-50 dark:hover:bg-blue-950/60 hover:text-blue-600 dark:hover:text-blue-400'
                      }`}
                    >
                      <Icon className="w-5 h-5" />
                    </button>

                    {/* Child Item Icons with Left Connector Line Ending at Last Icon */}
                    <div className="w-full flex flex-col gap-1 mt-1">
                      {link.items.map((subItem, idx) => {
                        const SubIcon = subItem.icon;
                        const isSubActive = isSubRouteActive(subItem.href);
                        const isLast = idx === link.items!.length - 1;
                        return (
                          <div
                            key={subItem.name}
                            className="relative w-full flex items-center justify-end pr-1 pl-6"
                          >
                            {/* Vertical tree line down the left side ending cleanly at last child */}
                            <span
                              aria-hidden="true"
                              className={`absolute left-[18px] w-[1.5px] bg-blue-300/90 dark:bg-blue-700/80 ${
                                isLast ? 'top-0 h-1/2' : 'top-0 -bottom-1'
                              }`}
                            />
                            {/* Horizontal connector tick */}
                            <span
                              aria-hidden="true"
                              className="absolute left-[18px] top-1/2 -translate-y-1/2 w-2 h-[1.5px] bg-blue-300/90 dark:bg-blue-700/80"
                            />
                            <Link
                              href={subItem.href}
                              title={`${link.name} › ${subItem.name}`}
                              onClick={() => {
                                if (pathname !== subItem.href) setNavigatingTo(subItem.href);
                              }}
                              className={`w-8 h-8 rounded-lg flex items-center justify-center transition-all ${
                                isSubActive
                                  ? 'bg-blue-50 dark:bg-blue-950/80 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800 shadow-2xs'
                                  : 'text-slate-700 dark:text-slate-300 hover:bg-blue-50/70 dark:hover:bg-slate-800 hover:text-blue-600 dark:hover:text-blue-400'
                              }`}
                            >
                              {navigatingTo === subItem.href ? (
                                <Loader2 className="w-4 h-4 animate-spin text-blue-600 dark:text-blue-400" />
                              ) : (
                                <SubIcon className="w-4 h-4" />
                              )}
                            </Link>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              }

              // Expanded Sidebar Group
              return (
                <div key={link.name} className="space-y-1">
                  <button
                    type="button"
                    onClick={() =>
                      setOpenGroups((prev) => ({ ...prev, [link.name]: !prev[link.name] }))
                    }
                    className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-[11px] font-bold uppercase tracking-wider transition-all cursor-pointer ${
                      isGroupActive
                        ? 'bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300'
                        : 'text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white hover:bg-slate-100/80 dark:hover:bg-slate-800/60'
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <Icon
                        className={`w-4 h-4 shrink-0 ${
                          isGroupActive ? 'text-blue-600 dark:text-blue-400' : 'text-slate-600 dark:text-slate-400'
                        }`}
                      />
                      <span className="truncate">{link.name}</span>
                    </span>
                    <ChevronDown
                      className={`w-3.5 h-3.5 transition-transform duration-200 shrink-0 ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>

                  {isOpen && (
                    <div className="pl-2 space-y-0.5 border-l border-slate-300/80 dark:border-slate-700 ml-3.5">
                      {link.items.map((subItem) => {
                        const SubIcon = subItem.icon;
                        const isSubActive = isSubRouteActive(subItem.href);
                        return (
                          <Link
                            key={subItem.name}
                            href={subItem.href}
                            onClick={() => {
                              if (pathname !== subItem.href) setNavigatingTo(subItem.href);
                            }}
                            className={`group flex items-center px-2.5 py-2 rounded-xl text-[13px] transition-all ${
                              isSubActive
                                ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 font-bold border border-blue-200/70 dark:border-blue-800/60 shadow-2xs'
                                : 'text-slate-800 dark:text-slate-200 hover:bg-slate-100/90 dark:hover:bg-slate-800/70 hover:text-slate-950 dark:hover:text-white font-semibold'
                            }`}
                          >
                            {navigatingTo === subItem.href ? (
                              <Loader2 className="w-4 h-4 mr-2 animate-spin shrink-0 text-blue-600 dark:text-blue-400" />
                            ) : (
                              <SubIcon
                                className={`w-4 h-4 mr-2 shrink-0 transition-colors ${
                                  isSubActive
                                    ? 'text-blue-600 dark:text-blue-400'
                                    : 'text-slate-600 dark:text-slate-400 group-hover:text-blue-600 dark:group-hover:text-blue-400'
                                }`}
                              />
                            )}
                            <span className="truncate">{subItem.name}</span>
                          </Link>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            }

            // Flat Link (e.g. Dashboard)
            const isActive =
              pathname === link.href || (link.href && pathname.startsWith(link.href + '/'));
            return (
              <Link
                key={link.name}
                href={link.href!}
                title={isSidebarCollapsed ? link.name : undefined}
                onClick={() => {
                  if (pathname !== link.href) setNavigatingTo(link.href!);
                }}
                className={`group flex items-center ${
                  isSidebarCollapsed ? 'justify-center p-2.5' : 'px-3 py-2.5 gap-2'
                } rounded-xl text-[13px] transition-all ${
                  isActive
                    ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 font-bold border border-blue-200/70 dark:border-blue-800/60 shadow-2xs'
                    : 'text-slate-800 dark:text-slate-200 hover:text-slate-950 dark:hover:text-white hover:bg-slate-100/90 dark:hover:bg-slate-800/70 font-semibold'
                }`}
              >
                {navigatingTo === link.href ? (
                  <Loader2 className="w-4 h-4 animate-spin shrink-0 text-blue-600 dark:text-blue-400" />
                ) : (
                  <Icon
                    className={`${isSidebarCollapsed ? 'w-5 h-5' : 'w-4 h-4'} shrink-0 transition-colors ${
                      isActive
                        ? 'text-blue-600 dark:text-blue-400'
                        : 'text-slate-600 dark:text-slate-400 group-hover:text-blue-600 dark:group-hover:text-blue-400'
                    }`}
                  />
                )}
                {!isSidebarCollapsed && <span className="truncate">{link.name}</span>}
              </Link>
            );
          })}
        </div>

        {/* Sidebar Bottom User Footer */}
        <div className="p-2 border-t border-gray-100 dark:border-gray-800 shrink-0">
          {isSidebarCollapsed ? (
            <div className="flex flex-col items-center gap-2">
              <div
                title={`${userProfile?.name || 'User'}${userProfile?.email ? ` • ${userProfile.email}` : ''} (${userProfile?.role || 'Staff'})`}
              >
                {renderUserAvatar('w-8 h-8', 'text-[11px]')}
              </div>

              <button
                type="button"
                onClick={() => setTheme(isDarkTheme ? 'light' : 'dark')}
                title={isDarkTheme ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
                className="w-full flex items-center justify-center p-2 rounded-xl bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors cursor-pointer"
              >
                {isDarkTheme ? (
                  <Sun className="w-4 h-4 text-amber-400" />
                ) : (
                  <Moon className="w-4 h-4 text-indigo-600" />
                )}
              </button>

              <button
                type="button"
                onClick={async () => {
                  await signOut();
                }}
                title="Sign Out"
                className="w-full flex items-center justify-center p-2 rounded-xl bg-red-50/70 dark:bg-red-950/30 text-red-600 dark:text-red-400 hover:bg-red-100 dark:hover:bg-red-950/60 transition-colors cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <div className="p-2.5 rounded-2xl bg-gray-50 dark:bg-gray-800/50 border border-gray-200/80 dark:border-gray-800">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  {renderUserAvatar('w-8 h-8', 'text-[11px]')}
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-black text-gray-900 dark:text-white truncate leading-tight">
                      {userProfile?.name || 'User'}
                    </p>
                    {userProfile?.email && (
                      <p className="text-[10px] text-gray-500 dark:text-gray-400 truncate mt-0.5 leading-tight">
                        {userProfile.email}
                      </p>
                    )}
                  </div>
                </div>
                <span className="shrink-0 text-[9px] font-extrabold uppercase px-1.5 py-0.5 rounded bg-blue-100 dark:bg-blue-950/70 text-blue-700 dark:text-blue-300 border border-blue-200/60 dark:border-blue-800/50">
                  {userProfile?.role || 'Staff'}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-1.5 pt-2 mt-2 border-t border-gray-200/70 dark:border-gray-700/60">
                <button
                  type="button"
                  onClick={() => setTheme(isDarkTheme ? 'light' : 'dark')}
                  title={isDarkTheme ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
                  className="flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-xl text-[11px] font-bold bg-white dark:bg-gray-900/70 border border-gray-200/70 dark:border-gray-700/60 text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-700/80 transition-colors cursor-pointer"
                >
                  {isDarkTheme ? (
                    <>
                      <Sun className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                      <span>Light</span>
                    </>
                  ) : (
                    <>
                      <Moon className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                      <span>Dark</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={async () => {
                    await signOut();
                  }}
                  title="Sign Out"
                  className="flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-xl text-[11px] font-bold bg-red-50/90 dark:bg-red-950/40 text-red-600 dark:text-red-400 border border-red-200/70 dark:border-red-900/50 hover:bg-red-100 dark:hover:bg-red-900/60 transition-colors cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5 shrink-0" />
                  <span>Log Out</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </aside>

      {/* ═══════════════════════════════════════════════════════════════════ */}
      {/* RIGHT CONTENT COLUMN (Top Search Bar + Page Main Content)          */}
      {/* ═══════════════════════════════════════════════════════════════════ */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Header Bar (Search + Mobile Brand + Theme + Profile / Hamburger) */}
        <header className="bg-white dark:bg-gray-900/95 dark:backdrop-blur-xl border-b border-gray-200 dark:border-gray-800 sticky top-0 z-30 shadow-2xs print:hidden transition-colors duration-300">
          <div className="px-3 sm:px-6 h-16 flex items-center justify-between gap-2 sm:gap-4">
            {/* Desktop Left Control: Sidebar Collapse Toggle */}
            <button
              type="button"
              onClick={toggleSidebarCollapse}
              title={isSidebarCollapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
              className="hidden lg:inline-flex items-center justify-center p-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-blue-50 dark:hover:bg-slate-700 border border-slate-200/80 dark:border-slate-700/80 transition-colors cursor-pointer shrink-0 shadow-xs"
              aria-label={isSidebarCollapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
            >
              {isSidebarCollapsed ? (
                <PanelLeftOpen className="w-4 h-4" />
              ) : (
                <PanelLeftClose className="w-4 h-4" />
              )}
            </button>

            {/* Mobile Brand (slides out smoothly when mobile search expands) */}
            <motion.div
              animate={
                isMobileSearchExpanded
                  ? { opacity: 0, x: -60, width: 0, pointerEvents: 'none' }
                  : { opacity: 1, x: 0, width: 'auto', pointerEvents: 'auto' }
              }
              transition={{ duration: 0.28, ease: [0.32, 0.72, 0, 1] }}
              className="flex lg:hidden items-center shrink-0 overflow-hidden"
            >
              <Link href="/dashboard" className="flex items-center gap-2 pr-1">
                <img
                  src="/floor-book-icon.png"
                  alt="Floor Book Logo"
                  className="w-7 h-7 rounded-lg object-cover shrink-0 shadow-xs"
                />
                <span className="text-lg font-black text-gray-900 dark:text-white tracking-tight whitespace-nowrap">
                  Floor <span className="text-blue-600">Book</span>
                </span>
              </Link>
            </motion.div>

            {/* Global Search Bar (Right-aligned on desktop, morphing on mobile) */}
            <motion.div
              layout
              transition={{ duration: 0.28, ease: [0.32, 0.72, 0, 1] }}
              className={`relative transition-all duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] ${
                isMobileSearchExpanded
                  ? 'flex-1 w-full mx-0 z-50'
                  : 'flex-1 max-w-[230px] xs:max-w-[260px] sm:max-w-[360px] lg:flex-none lg:w-[400px] xl:w-[440px] lg:ml-auto mx-1 lg:mx-0'
              }`}
              ref={searchContainerRef}
            >
              <div className="relative flex items-center bg-gray-100 dark:bg-gray-800/90 border border-gray-200 dark:border-gray-700/80 rounded-xl p-1 focus-within:ring-2 focus-within:ring-blue-500/50 focus-within:bg-white dark:focus-within:bg-gray-850 transition-all shadow-xs">
                {/* Type Switcher Segmented Control */}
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

                {/* Search Icon (Mobile collapsed) */}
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
                      if (!isMobileSearchExpanded) setIsMobileSearchExpanded(true);
                      setIsSearchOpen(true);
                    }}
                    onFocus={() => {
                      if (!isMobileSearchExpanded) setIsMobileSearchExpanded(true);
                      setIsSearchOpen(true);
                    }}
                    placeholder={
                      !isMobileSearchExpanded
                        ? 'Search shade or party...'
                        : searchType === 'item'
                        ? 'Search shade (e.g. PP201)...'
                        : 'Search party name, phone, GSTIN...'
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

            {/* Mobile Search Backdrop */}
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

            {/* Mobile Right Control: Hamburger Button */}
            <motion.div
              animate={
                isMobileSearchExpanded
                  ? { opacity: 0, x: 50, width: 0, pointerEvents: 'none' }
                  : { opacity: 1, x: 0, width: 'auto', pointerEvents: 'auto' }
              }
              transition={{ duration: 0.28, ease: [0.32, 0.72, 0, 1] }}
              className="flex items-center lg:hidden shrink-0 overflow-hidden"
            >
              <button
                type="button"
                onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
                className="p-2 rounded-xl text-gray-600 dark:text-gray-300 hover:text-gray-900 dark:hover:text-white bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors cursor-pointer shrink-0 shadow-xs"
                aria-label="Open Navigation Sidebar"
              >
                {isMobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
              </button>
            </motion.div>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 w-full max-w-[1600px] mx-auto">
          {children}
        </main>
      </div>

      {/* ═══════════════════════════════════════════════════════════════════ */}
      {/* MOBILE RIGHT-TO-LEFT SLIDE-IN SIDEBAR DRAWER (<lg)                 */}
      {/* ═══════════════════════════════════════════════════════════════════ */}
      <AnimatePresence>
        {isMobileMenuOpen && (
          <>
            {/* Backdrop: click outside to close */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              onClick={() => setIsMobileMenuOpen(false)}
              className="lg:hidden fixed inset-0 bg-black/55 backdrop-blur-xs z-[65] print:hidden"
            />

            {/* Right Sidebar Drawer (Partial width, slides right -> left) */}
            <motion.aside
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', damping: 28, stiffness: 280 }}
              className="lg:hidden fixed top-0 right-0 bottom-0 w-[82%] max-w-[320px] bg-white dark:bg-gray-950 border-l border-gray-200 dark:border-gray-800 shadow-2xl z-[70] flex flex-col print:hidden"
            >
              {/* Drawer Header */}
              <div className="h-16 px-4 border-b border-gray-100 dark:border-gray-800 flex items-center justify-between shrink-0">
                <Link
                  href="/dashboard"
                  onClick={() => setIsMobileMenuOpen(false)}
                  className="flex items-center gap-2.5 text-lg font-black text-gray-900 dark:text-white tracking-tight"
                >
                  <img
                    src="/floor-book-icon.png"
                    alt="Floor Book Logo"
                    className="w-7 h-7 rounded-lg object-cover shrink-0 shadow-xs"
                  />
                  <span>
                    Floor <span className="text-blue-600">Book</span>
                  </span>
                </Link>
                <button
                  type="button"
                  onClick={() => setIsMobileMenuOpen(false)}
                  className="p-2 rounded-xl text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white bg-gray-100 dark:bg-gray-900 cursor-pointer"
                  aria-label="Close Sidebar"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Drawer Scrollable Links */}
              <div className="flex-1 overflow-y-auto no-scrollbar px-3 py-4 space-y-3">
                {navStructure.map((link) => {
                  const Icon = link.icon;

                  if (link.items) {
                    const isGroupActive = link.items.some((sub) => isSubRouteActive(sub.href));
                    return (
                      <div key={link.name} className="space-y-1">
                        <div
                          className={`px-3 py-1.5 flex items-center text-[11px] font-bold uppercase tracking-wider ${
                            isGroupActive ? 'text-blue-700 dark:text-blue-400' : 'text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          <Icon
                            className={`w-3.5 h-3.5 mr-2 ${
                              isGroupActive ? 'text-blue-600 dark:text-blue-400' : 'text-slate-600 dark:text-slate-400'
                            }`}
                          />
                          {link.name}
                        </div>
                        <div className="space-y-0.5 pl-2 ml-2 border-l border-slate-300/80 dark:border-slate-700">
                          {link.items.map((subItem) => {
                            const isSubActive = isSubRouteActive(subItem.href);
                            const SubIcon = subItem.icon;
                            return (
                              <Link
                                key={subItem.name}
                                href={subItem.href}
                                onClick={() => {
                                  if (pathname !== subItem.href) setNavigatingTo(subItem.href);
                                  setIsMobileMenuOpen(false);
                                }}
                                className={`group flex items-center px-3 py-2.5 rounded-xl text-[13px] transition-all ${
                                  isSubActive
                                    ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 font-bold border border-blue-200/70 dark:border-blue-800/60 shadow-2xs'
                                    : 'text-slate-800 dark:text-slate-200 hover:text-slate-950 dark:hover:text-white hover:bg-slate-100/90 dark:hover:bg-slate-800/70 font-semibold'
                                }`}
                              >
                                {navigatingTo === subItem.href ? (
                                  <Loader2 className="w-4 h-4 mr-2.5 animate-spin shrink-0 text-blue-600 dark:text-blue-400" />
                                ) : (
                                  <SubIcon
                                    className={`w-4 h-4 mr-2.5 shrink-0 transition-colors ${
                                      isSubActive
                                        ? 'text-blue-600 dark:text-blue-400'
                                        : 'text-slate-600 dark:text-slate-400 group-hover:text-blue-600 dark:group-hover:text-blue-400'
                                    }`}
                                  />
                                )}
                                <span className="truncate">{subItem.name}</span>
                              </Link>
                            );
                          })}
                        </div>
                      </div>
                    );
                  }

                  const isActive =
                    pathname === link.href || (link.href && pathname.startsWith(link.href + '/'));
                  return (
                    <Link
                      key={link.name}
                      href={link.href!}
                      onClick={() => {
                        if (pathname !== link.href) setNavigatingTo(link.href!);
                        setIsMobileMenuOpen(false);
                      }}
                      className={`group flex items-center px-3 py-2.5 rounded-xl text-[13px] transition-all ${
                        isActive
                          ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 font-bold border border-blue-200/70 dark:border-blue-800/60'
                          : 'text-slate-800 dark:text-slate-200 hover:text-slate-950 dark:hover:text-white hover:bg-slate-100/90 dark:hover:bg-slate-800/70 font-semibold'
                      }`}
                    >
                      {navigatingTo === link.href ? (
                        <Loader2 className="w-4 h-4 mr-2.5 animate-spin text-blue-600 dark:text-blue-400" />
                      ) : (
                        <Icon
                          className={`w-4 h-4 mr-2.5 transition-colors ${
                            isActive
                              ? 'text-blue-600 dark:text-blue-400'
                              : 'text-slate-600 dark:text-slate-400 group-hover:text-blue-600 dark:group-hover:text-blue-400'
                          }`}
                        />
                      )}
                      {link.name}
                    </Link>
                  );
                })}
              </div>

              {/* Drawer Footer: Unified Compact User Card + Theme & Sign Out */}
              <div className="p-2.5 border-t border-gray-200 dark:border-gray-800 shrink-0">
                <div className="p-2.5 rounded-2xl bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-800 shadow-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      {renderUserAvatar('w-8 h-8', 'text-[11px]')}
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-black text-gray-900 dark:text-white truncate leading-tight">
                          {userProfile?.name || 'User'}
                        </p>
                        {userProfile?.email && (
                          <p className="text-[10px] text-gray-500 dark:text-gray-400 truncate mt-0.5 leading-tight">
                            {userProfile.email}
                          </p>
                        )}
                      </div>
                    </div>
                    <span className="shrink-0 text-[9px] font-extrabold uppercase px-1.5 py-0.5 rounded bg-blue-100 dark:bg-blue-950/70 text-blue-700 dark:text-blue-300 border border-blue-200/60 dark:border-blue-800/50">
                      {userProfile?.role || 'Staff'}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-1.5 pt-2 mt-2 border-t border-gray-200/70 dark:border-gray-800">
                    <button
                      type="button"
                      onClick={() => setTheme(isDarkTheme ? 'light' : 'dark')}
                      className="flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded-xl text-[11px] font-bold bg-white dark:bg-gray-800 border border-gray-200/70 dark:border-gray-700/60 text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors cursor-pointer"
                    >
                      {isDarkTheme ? (
                        <>
                          <Sun className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                          <span>Light</span>
                        </>
                      ) : (
                        <>
                          <Moon className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                          <span>Dark</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={async () => {
                        await signOut();
                      }}
                      className="flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded-xl bg-red-50 hover:bg-red-100 dark:bg-red-950/50 dark:hover:bg-red-900/60 text-red-600 dark:text-red-400 border border-red-200 dark:border-red-900/50 text-[11px] font-bold transition-all cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5 shrink-0" />
                      <span>Log Out</span>
                    </button>
                  </div>
                </div>
              </div>
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      {/* ── Search Redirect Confirmation Modal (English) ── */}
      {mounted &&
        typeof document !== 'undefined' &&
        createPortal(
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
                        </strong>
                        ?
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
                        router.push(
                          `/inventory/item-ledger?shade=${encodeURIComponent(item.shade_code)}&group=${encodeURIComponent(item.group_name)}`
                        );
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

                  <div className="space-y-2.5 mb-5">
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
    </div>
  );
}
