import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  Calendar,
  ChevronUp,
  Clock,
  KeyRound,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  UserCog,
  UserRound,
} from 'lucide-react';
import { CIVIC_EASE, CIVIC_SPRING } from '../../lib/motion';
import {
  Squares2X2Icon,
  InboxStackIcon,
  RectangleGroupIcon,
  BellAlertIcon,
  ShieldCheckIcon,
  ClipboardDocumentListIcon,
  ChartBarIcon,
  Bars3Icon,
  XMarkIcon,
} from '@heroicons/react/24/outline';
import TopGovBar from '../common/TopGovBar';
import PreviewNotice from '../common/PreviewNotice';
import { ENABLE_BACKEND_API } from '../../config/siteConfig';
import GlobalModals from '../common/GlobalModals';
import { useApp } from '../../context/AppContext';
import NotificationBell from '../common/NotificationBell';
import { officerTranslations } from '../../config/officerI18n';
import { getSession, logout, subscribeSession } from '../../services/authSession';
import { getDepartmentById } from '../../services/dataRepo';
import type { UserSession } from '../../types/domain';
import lokSahayIcon from '../../assets/lok-sahay-icon.png';

export interface OfficerLayoutProps {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  children: ReactNode;
}

interface NavItem {
  label: string;
  to: string;
  exact?: boolean;
  icon: typeof Squares2X2Icon;
}

const SIDEBAR_STORAGE_KEY = 'lok_sahay_officer_sidebar_collapsed';

function formatLiveDate(date: Date): string {
  return date.toLocaleDateString('en-IN', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function formatLiveTime(date: Date): string {
  return date.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  });
}

function parseOfficerName(raw?: string): string {
  if (!raw) return 'Duty Officer';
  return raw.replace(/\s*\([^)]*\)\s*$/, '').trim() || raw;
}

function LiveDateTimeControls({ compact = false }: { compact?: boolean }) {
  const [now, setNow] = useState<Date>(() => new Date());

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(new Date());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  if (compact) {
    return (
      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-700 tabular-nums">
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 font-semibold">
          <Calendar className="w-3.5 h-3.5 text-[#C2410C]" aria-hidden="true" />
          <time dateTime={now.toISOString()}>{formatLiveDate(now)}</time>
        </span>
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 font-mono font-bold text-[#0B2545] uppercase">
          <Clock className="w-3.5 h-3.5 text-[#C2410C]" aria-hidden="true" />
          <time dateTime={now.toISOString()}>{formatLiveTime(now)}</time>
        </span>
      </div>
    );
  }

  return (
    <div className="hidden sm:flex items-center gap-2 shrink-0">
      <button
        type="button"
        aria-label={`Current date: ${formatLiveDate(now)}`}
        title="System Date"
        className="min-h-[40px] inline-flex items-center gap-2 px-3 rounded-xl border border-slate-200 bg-slate-50/80 text-xs font-semibold text-slate-700 whitespace-nowrap tabular-nums cursor-default"
      >
        <Calendar className="w-4 h-4 text-[#C2410C] shrink-0" aria-hidden="true" />
        <time dateTime={now.toISOString()}>{formatLiveDate(now)}</time>
      </button>

      <button
        type="button"
        aria-label={`Current time: ${formatLiveTime(now)}`}
        title="System Time"
        className="min-h-[40px] inline-flex items-center gap-2 px-3 rounded-xl border border-slate-200 bg-slate-50/80 font-mono text-xs font-bold text-[#0B2545] uppercase whitespace-nowrap tabular-nums cursor-default"
      >
        <Clock className="w-4 h-4 text-[#C2410C] shrink-0" aria-hidden="true" />
        <time dateTime={now.toISOString()}>{formatLiveTime(now)}</time>
      </button>
    </div>
  );
}

export default function OfficerLayout({
  title,
  subtitle,
  actions,
  children,
}: OfficerLayoutProps) {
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

  const operationsNav: NavItem[] = [
    { label: ol.nav.dashboard, to: '/officer', exact: true, icon: Squares2X2Icon },
    { label: ol.nav.reviewQueue, to: '/officer/review', icon: InboxStackIcon },
    { label: ol.nav.incidents, to: '/officer/incidents', icon: RectangleGroupIcon },
    { label: ol.nav.alertsSla, to: '/officer/alerts', icon: BellAlertIcon },
  ];
  const adminNav: NavItem[] = [
    { label: ol.nav.policyViewer, to: '/admin/policy', icon: ShieldCheckIcon },
    ...(session?.role === 'admin'
      ? [{ label: ol.nav.auditLog, to: '/admin/audit', icon: ClipboardDocumentListIcon }]
      : []),
    { label: ol.nav.evalTraces, to: '/admin/traces', icon: ChartBarIcon },
  ];

  const officerName = parseOfficerName(session?.display_name);
  const departmentName =
    (session?.department_id ? getDepartmentById(session.department_id)?.department_name : undefined) ||
    (session?.role === 'admin' ? 'District Nodal Administration' : 'All Departments');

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
        // Ignore storage errors in restricted environments
      }
      return next;
    });
  };

  const isActivePath = (item: NavItem) => {
    if (item.exact) {
      return pathname === item.to;
    }
    return pathname === item.to || pathname.startsWith(`${item.to}/`);
  };

  const handleLogout = () => {
    setProfileMenuOpen(false);
    setMobileNavOpen(false);
    logout();
    navigate('/');
  };

  const renderNavSection = (heading: string, items: NavItem[], collapsed = false) => (
    <div className="space-y-1.5">
      {collapsed ? (
        <div className="h-px bg-slate-200 mx-2 my-1" aria-hidden="true" />
      ) : (
        <p className="px-3 text-[11px] font-bold uppercase tracking-wider text-slate-500">
          {heading}
        </p>
      )}
      <ul className="space-y-1">
        {items.map((item) => {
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
                    layoutId={collapsed ? 'officer-nav-active-collapsed' : 'officer-nav-active'}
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
                {!collapsed && <span className="relative z-10 truncate">{item.label}</span>}
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );

  const renderProfileMenuContent = (onItemClick?: () => void) => (
    <div className="py-1.5">
      {/* Option 1: Non-interactive Officer Name (bold) + Department */}
      <div className="px-3.5 py-2.5 border-b border-slate-100 select-none">
        <p className="text-sm font-bold text-[#0B2545] truncate leading-snug">{officerName}</p>
        <p className="text-xs text-slate-600 truncate mt-0.5">{departmentName}</p>
      </div>

      {/* Option 2: Profile Details */}
      <Link
        to="/officer/profile"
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

      {/* Option 3: Change Password */}
      <Link
        to="/officer/change-password"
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

      {/* Option 4: Logout */}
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

      {/* Officer/Admin Top Console Header */}
      <header className="bg-white border-y-4 border-[#C2410C] sticky top-0 z-40 shadow-2xs shrink-0 w-full">
        <div className="w-full px-3 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-2 sm:gap-3">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            {/* Mobile Drawer Toggle */}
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

            {/* Desktop Sidebar Collapse Toggle */}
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
              to="/officer"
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
                  {ol.consoleSubtitle}
                </p>
              </div>
            </Link>
          </div>

          {/* Right side (reading from right edge inward): Icon Logout | Notification Bell | Time | Date */}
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
            {renderNavSection(ol.operationsHeading, operationsNav)}
            {renderNavSection(ol.adminHeading, adminNav)}
            <div className="pt-3 border-t border-slate-200 space-y-3">
              <LiveDateTimeControls compact />
              <div className="rounded-xl border border-slate-200 bg-slate-50/60 overflow-hidden">
                {renderProfileMenuContent(() => setMobileNavOpen(false))}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Split Workspace — Sticky desktop sidebar with Profile Settings dropup */}
      <div className="flex-1 w-full flex items-stretch">
        <aside
          aria-label="Officer and Admin navigation"
          className={`hidden lg:flex lg:flex-col lg:sticky ${ENABLE_BACKEND_API ? 'lg:top-[72px] lg:h-[calc(100dvh-108px)]' : 'lg:top-[104px] lg:h-[calc(100dvh-140px)]'} shrink-0 bg-white border-r border-slate-200 transition-[width,padding] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] z-30 ${
            sidebarCollapsed ? 'lg:w-[72px] p-2.5 pb-4 space-y-4' : 'lg:w-64 p-4 pb-4 space-y-6'
          }`}
        >
          <div className="flex-1 min-h-0 overflow-y-auto space-y-6">
            {renderNavSection(ol.operationsHeading, operationsNav, sidebarCollapsed)}
            {renderNavSection(ol.adminHeading, adminNav, sidebarCollapsed)}
          </div>

          {/* Profile Settings Dropup anchored at sidebar bottom */}
          <div className="relative mt-auto pt-2 border-t border-slate-100" ref={profileMenuRef}>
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
                  className={`absolute bottom-full mb-2 left-0 z-50 rounded-2xl border border-slate-200 bg-white shadow-[0_-8px_28px_rgba(11,37,69,0.12)] overflow-hidden ${
                    sidebarCollapsed ? 'w-60' : 'w-full min-w-[224px]'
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
              {actions && <div className="flex flex-wrap items-center gap-2.5 shrink-0">{actions}</div>}
            </div>

            {children}
          </main>

          {/* Console Footer inside right scroll pane so sidebar remains full-height */}
          <footer className="bg-[#102E54] text-slate-200 text-xs px-4 sm:px-6 lg:px-8 py-3 border-t border-[#1b3e6d] flex flex-wrap items-center justify-between gap-2 shrink-0">
            <span>Loaded from Nanded civic dataset • SLA policy active</span>
            <span>Lok Sahay • Nanded District Civic Redressal</span>
          </footer>
        </div>
      </div>

      <GlobalModals />
    </div>
  );
}
