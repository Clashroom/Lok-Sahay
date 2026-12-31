import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  ChevronUp,
  KeyRound,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  UserCog,
  UserRound,
} from 'lucide-react';
import {
  ExclamationCircleIcon,
  // ChatBubbleLeftRightIcon,
  ShieldCheckIcon,
  ClipboardDocumentListIcon,
  LockClosedIcon,
  Bars3Icon,
  XMarkIcon,
} from '@heroicons/react/24/outline';
import { fetchAdminCCIDDashboard } from '../../services/ccidService';
import TopGovBar from '../common/TopGovBar';
import PreviewNotice from '../common/PreviewNotice';
import GlobalModals from '../common/GlobalModals';
import NotificationBell from '../common/NotificationBell';
import LiveDateTimeControls from '../common/LiveDateTimeControls';
import { ENABLE_BACKEND_API } from '../../config/siteConfig';
import { useApp } from '../../context/AppContext';
import { officerTranslations } from '../../config/officerI18n';
import { getSession, logout, subscribeSession } from '../../services/authSession';
import { CIVIC_EASE, CIVIC_SPRING } from '../../lib/motion';
import type { UserSession } from '../../types/domain';
import lokSahayIcon from '../../assets/lok-sahay-icon.png';

export interface AdminLayoutProps {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  children: ReactNode;
}

interface NavItem {
  label: string;
  to: string;
  matchPrefixes?: string[];
  icon: typeof ShieldCheckIcon;
  badge?: number;
}

const SIDEBAR_STORAGE_KEY = 'lok_sahay_admin_sidebar_collapsed';

function parseAdminName(raw?: string): string {
  if (!raw) return 'Administrator';
  return raw.replace(/\s*\([^)]*\)\s*$/, '').trim() || raw;
}

export default function AdminLayout({
  title,
  subtitle,
  actions,
  children,
}: AdminLayoutProps) {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { language } = useApp();
  const prefersReduced = useReducedMotion();
  const ol = officerTranslations[language].layout;

  const [session, setSession] = useState<UserSession | null>(() => getSession());
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    try {
      return window.sessionStorage.getItem(SIDEBAR_STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  });

  const profileMenuRef = useRef<HTMLDivElement>(null);

  const [ccidPending, setCcidPending] = useState(0);

  useEffect(() => {
    if (!ENABLE_BACKEND_API || session?.role !== 'admin') return;
    let active = true;
    const poll = () => {
      fetchAdminCCIDDashboard({ tab: 'pending', pageSize: 1 })
        .then((res) => { if (active) setCcidPending(res.summary.pending); })
        .catch(() => undefined);
    };
    poll();
    const timer = window.setInterval(poll, 30000);
    window.addEventListener('ccid-updated', poll);
    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener('ccid-updated', poll);
    };
  }, [session?.role]);

  const adminNav: NavItem[] = [
    {
      label: ol.nav.actionNeeded,
      to: '/admin/action-needed',
      matchPrefixes: ['/admin', '/admin/action-needed'],
      icon: ExclamationCircleIcon,
    },
    // ...(ENABLE_BACKEND_API ? [{ label: 'Action agent', to: '/admin/agent', icon: ChatBubbleLeftRightIcon }] : []),
    { label: 'CCID', to: '/admin/ccid', icon: LockClosedIcon, badge: ccidPending },
    { label: ol.nav.policyViewer, to: '/admin/policy', icon: ShieldCheckIcon },
    { label: ol.nav.auditLog, to: '/admin/audit', icon: ClipboardDocumentListIcon },
  ];

  const adminName = parseAdminName(session?.display_name);

  useEffect(() => subscribeSession((next) => setSession(next)), []);

  useEffect(() => {
    if (!mobileNavOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileNavOpen(false);
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [mobileNavOpen]);

  useEffect(() => {
    if (!profileMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (!profileMenuRef.current?.contains(e.target as Node)) {
        setProfileMenuOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setProfileMenuOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [profileMenuOpen]);

  const toggleDesktopSidebar = () => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        window.sessionStorage.setItem(SIDEBAR_STORAGE_KEY, next ? '1' : '0');
      } catch {
        // Ignore storage errors in restricted environments.
      }
      return next;
    });
  };

  const isActivePath = (item: NavItem) => {
    if (item.matchPrefixes) {
      return item.matchPrefixes.some((p) => pathname === p);
    }
    return pathname === item.to || pathname.startsWith(`${item.to}/`);
  };

  const handleLogout = () => {
    setProfileMenuOpen(false);
    setMobileNavOpen(false);
    logout();
    navigate('/');
  };

  const renderNavSection = (collapsed = false) => (
    <div className="space-y-1.5">
      {collapsed ? (
        <div className="h-px bg-slate-200 mx-2 my-1" aria-hidden="true" />
      ) : (
        <p className="px-3 text-[11px] font-bold uppercase tracking-wider text-slate-500">
          {ol.adminHeading}
        </p>
      )}
      <ul className="space-y-1">
        {adminNav.map((item) => {
          const Icon = item.icon;
          const active = isActivePath(item);
          return (
            <li key={item.to}>
              <Link
                to={item.to}
                onClick={() => setMobileNavOpen(false)}
                title={collapsed ? item.label : undefined}
                aria-label={item.label}
                aria-current={active ? 'page' : undefined}
                className={`relative min-h-[42px] flex items-center rounded-xl text-sm font-semibold transition-colors ${
                  collapsed ? 'justify-center px-2 py-2' : 'gap-2.5 px-3 py-2'
                } ${
                  active
                    ? 'text-white'
                    : 'text-slate-700 hover:bg-slate-100 hover:text-[#0B2545]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId={collapsed ? 'admin-nav-active-collapsed' : 'admin-nav-active'}
                    transition={CIVIC_SPRING}
                    aria-hidden="true"
                    className="absolute inset-0 rounded-xl bg-[#0B2545] shadow-xs"
                  />
                )}
                <Icon
                  className={`relative z-10 w-[18px] h-[18px] shrink-0 ${
                    active ? 'text-orange-300' : 'text-slate-600'
                  }`}
                  aria-hidden="true"
                />
                {!collapsed && (
                  <span className="relative z-10 flex items-center justify-between gap-2 flex-1 min-w-0">
                    <span className="truncate">{item.label}</span>
                    {typeof item.badge === 'number' && item.badge > 0 && (
                      <span className="inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full bg-[#EA580C] text-white text-[11px] font-bold font-mono tabular-nums leading-none shrink-0">
                        {item.badge > 99 ? '99+' : item.badge}
                      </span>
                    )}
                  </span>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );

  const renderProfileMenuContent = (onItemClick?: () => void) => (
    <div className="py-1.5">
      <div className="px-3.5 py-2.5 border-b border-slate-100 select-none">
        <p className="text-sm font-bold text-[#0B2545] truncate leading-snug">{adminName}</p>
        <p className="text-xs text-slate-600 truncate mt-0.5">District Nodal Administration</p>
      </div>

      <Link
        to="/admin/profile"
        role="menuitem"
        onClick={() => {
          setProfileMenuOpen(false);
          onItemClick?.();
        }}
        className="min-h-[42px] flex items-center gap-2.5 px-3.5 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50 hover:text-[#0B2545] transition-colors"
      >
        <UserRound className="w-4 h-4 text-[#0B2545] shrink-0" aria-hidden="true" />
        <span>Profile Details</span>
      </Link>

      <Link
        to="/admin/change-password"
        role="menuitem"
        onClick={() => {
          setProfileMenuOpen(false);
          onItemClick?.();
        }}
        className="min-h-[42px] flex items-center gap-2.5 px-3.5 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50 hover:text-[#0B2545] transition-colors"
      >
        <KeyRound className="w-4 h-4 text-[#0B2545] shrink-0" aria-hidden="true" />
        <span>Change Password</span>
      </Link>

      <div className="my-1 h-px bg-slate-100" aria-hidden="true" />

      <button
        type="button"
        role="menuitem"
        onClick={handleLogout}
        className="w-full min-h-[42px] flex items-center gap-2.5 px-3.5 py-2 text-left text-sm font-semibold text-red-700 hover:bg-red-50 transition-colors cursor-pointer"
      >
        <LogOut className="w-4 h-4 shrink-0" aria-hidden="true" />
        <span>{ol.logout}</span>
      </button>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F7F9FC] flex flex-col font-sans text-slate-900">
      <div className="shrink-0">
        <TopGovBar />
      </div>

      {/* Admin Top Console Header */}
      <header className="bg-white border-y-4 border-[#C2410C] sticky top-0 z-40 shadow-2xs shrink-0 w-full">
        <div className="w-full px-3 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-2 sm:gap-3">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen((prev) => !prev)}
              aria-label={mobileNavOpen ? 'Close side navigation' : 'Open side navigation'}
              aria-expanded={mobileNavOpen}
              className="lg:hidden min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl border border-slate-300 text-[#0B2545] hover:bg-slate-50 cursor-pointer"
            >
              {mobileNavOpen ? (
                <XMarkIcon className="w-5 h-5" />
              ) : (
                <Bars3Icon className="w-5 h-5" />
              )}
            </button>

            <button
              type="button"
              onClick={toggleDesktopSidebar}
              aria-label={sidebarCollapsed ? ol.expandSidebar : ol.collapseSidebar}
              aria-expanded={!sidebarCollapsed}
              title={sidebarCollapsed ? ol.expandSidebar : ol.collapseSidebar}
              className="hidden lg:inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl border border-slate-200 bg-slate-50/70 text-[#0B2545] hover:bg-slate-100 hover:border-slate-300 transition-colors cursor-pointer"
            >
              {sidebarCollapsed ? (
                <PanelLeftOpen className="w-[18px] h-[18px]" aria-hidden="true" />
              ) : (
                <PanelLeftClose className="w-[18px] h-[18px]" aria-hidden="true" />
              )}
            </button>

            <Link
              to="/admin"
              className="min-h-[44px] flex items-center gap-2.5 min-w-0 rounded-lg"
            >
              <img
                src={lokSahayIcon}
                alt="Lok Sahay"
                className="h-9 w-auto object-contain shrink-0"
              />
              <div className="min-w-0">
                <p className="text-sm sm:text-base font-extrabold text-[#0B2545] truncate leading-tight">
                  {ol.consoleTitle}
                </p>
                <p className="text-xs text-slate-600 truncate">
                  {ol.adminConsoleSubtitle}
                </p>
              </div>
            </Link>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <LiveDateTimeControls />

            <NotificationBell session={session} />

            <button
              type="button"
              onClick={handleLogout}
              aria-label={ol.logout}
              title={ol.logout}
              className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl bg-[#0B2545] hover:bg-[#16355C] text-white transition-colors cursor-pointer"
            >
              <LogOut className="w-[18px] h-[18px] shrink-0" aria-hidden="true" />
            </button>
          </div>
        </div>
        <PreviewNotice />
      </header>

      {/* Mobile Drawer Navigation */}
      <AnimatePresence>
        {mobileNavOpen && (
          <motion.div
            initial={prefersReduced ? false : { opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={prefersReduced ? undefined : { opacity: 0, height: 0 }}
            transition={{ duration: 0.22, ease: CIVIC_EASE }}
            className="lg:hidden overflow-hidden bg-white border-b border-slate-200 px-4 py-4 space-y-4 shadow-md shrink-0"
          >
            {renderNavSection(false)}
            <div className="pt-3 border-t border-slate-200 space-y-3">
              <LiveDateTimeControls compact />
              <div className="rounded-xl border border-slate-200 bg-slate-50/60 overflow-hidden">
                {renderProfileMenuContent(() => setMobileNavOpen(false))}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Split Workspace — Admin Sidebar */}
      <div className="flex-1 w-full flex items-stretch">
        <aside
          aria-label="Admin and Governance navigation"
          className={`hidden lg:flex lg:flex-col self-stretch shrink-0 bg-white border-r border-slate-200 transition-[width] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] z-30 ${
            sidebarCollapsed ? 'lg:w-[72px]' : 'lg:w-64'
          }`}
        >
          <div
            className={`sticky ${
              ENABLE_BACKEND_API ? 'top-[72px]' : 'top-[104px]'
            } overflow-y-auto space-y-6 ${
              sidebarCollapsed ? 'p-2.5 pt-4' : 'p-4'
            }`}
          >
            {renderNavSection(sidebarCollapsed)}
          </div>

          <div
            className={`sticky bottom-0 mt-auto bg-white border-t border-slate-100 ${
              sidebarCollapsed ? 'p-2.5 pb-4' : 'px-4 pt-3 pb-4'
            }`}
            ref={profileMenuRef}
          >
            <AnimatePresence>
              {profileMenuOpen && (
                <motion.div
                  role="menu"
                  aria-label="Profile settings menu"
                  initial={prefersReduced ? false : { opacity: 0, y: 8, scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={prefersReduced ? undefined : { opacity: 0, y: 6, scale: 0.97 }}
                  transition={{ duration: 0.18, ease: CIVIC_EASE }}
                  style={{ transformOrigin: 'bottom left' }}
                  className={`absolute bottom-full mb-2 z-50 rounded-2xl border border-slate-200 bg-white shadow-[0_-8px_28px_rgba(11,37,69,0.12)] overflow-hidden ${
                    sidebarCollapsed ? 'left-2.5 w-60' : 'left-4 right-4'
                  }`}
                >
                  {renderProfileMenuContent()}
                </motion.div>
              )}
            </AnimatePresence>

            <button
              type="button"
              onClick={() => setProfileMenuOpen((prev) => !prev)}
              aria-expanded={profileMenuOpen}
              aria-haspopup="menu"
              aria-label="Profile Settings"
              title={sidebarCollapsed ? 'Profile Settings' : undefined}
              className={`w-full min-h-[44px] flex items-center rounded-xl border transition-colors cursor-pointer ${
                sidebarCollapsed ? 'justify-center px-2 py-2' : 'justify-between gap-2 px-3 py-2.5'
              } ${
                profileMenuOpen
                  ? 'border-[#102E54] bg-[#102E54] text-white shadow-sm'
                  : 'border-[#0B2545] bg-[#0B2545] hover:bg-[#102E54] text-white shadow-xs'
              }`}
            >
              <span className="inline-flex items-center gap-2.5 min-w-0">
                <UserCog
                  className="w-[18px] h-[18px] shrink-0 text-orange-300"
                  aria-hidden="true"
                />
                {!sidebarCollapsed && (
                  <span className="text-sm font-semibold truncate">Profile Settings</span>
                )}
              </span>
              {!sidebarCollapsed && (
                <ChevronUp
                  className={`w-4 h-4 shrink-0 text-white transition-transform duration-200 ${
                    profileMenuOpen ? 'rotate-180' : ''
                  }`}
                  aria-hidden="true"
                />
              )}
            </button>
          </div>
        </aside>

        {/* Main Content & Footer */}
        <div className="flex-1 min-w-0 flex flex-col">
          <main id="main-content" className="flex-1 p-3.5 sm:p-6 lg:p-8 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-slate-200 pb-4">
              <div className="min-w-0 space-y-1">
                <h1 className="text-xl sm:text-2xl font-extrabold text-[#0B2545] tracking-tight">
                  {title}
                </h1>
                {subtitle && <p className="text-sm text-slate-600">{subtitle}</p>}
              </div>
              {actions && (
                <div className="flex flex-wrap items-center gap-2.5 shrink-0">{actions}</div>
              )}
            </div>

            {children}
          </main>

          <footer className="bg-[#102E54] text-slate-200 text-xs px-4 sm:px-6 lg:px-8 py-3 border-t border-[#1b3e6d] flex flex-wrap items-center justify-between gap-2 shrink-0">
            <span>Loaded from Nanded civic dataset • Governance & Audit active</span>
            <span>Lok Sahay • District Nodal Administration</span>
          </footer>
        </div>
      </div>

      <GlobalModals />
    </div>
  );
}
