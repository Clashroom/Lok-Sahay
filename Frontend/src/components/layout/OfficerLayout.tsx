import { useEffect, useState, type ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import { CIVIC_EASE, CIVIC_SPRING } from '../../lib/motion';
import {
  Squares2X2Icon,
  InboxStackIcon,
  RectangleGroupIcon,
  BellAlertIcon,
  ShieldCheckIcon,
  ClipboardDocumentListIcon,
  ChartBarIcon,
  ArrowRightOnRectangleIcon,
  ClockIcon,
  Bars3Icon,
  XMarkIcon,
} from '@heroicons/react/24/outline';
import TopGovBar from '../common/TopGovBar';
import GlobalModals from '../common/GlobalModals';
import { useApp } from '../../context/AppContext';
import NotificationBell from '../common/NotificationBell';
import { officerTranslations } from '../../config/officerI18n';
import { getSession, logout, subscribeSession } from '../../services/authSession';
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

function LiveClock({ compact = false }: { compact?: boolean }) {
  const [now, setNow] = useState<Date>(() => new Date());

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(new Date());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  if (compact) {
    return (
      <div className="inline-flex items-center gap-1.5 text-xs text-slate-700 tabular-nums">
        <ClockIcon className="w-4 h-4 text-[#C2410C]" aria-hidden="true" />
        <time dateTime={now.toISOString()} className="inline-flex items-center gap-1.5">
          <span className="font-semibold">{formatLiveDate(now)}</span>
          <span className="text-slate-300" aria-hidden="true">•</span>
          <span className="font-mono font-bold text-[#0B2545] uppercase">{formatLiveTime(now)}</span>
        </time>
      </div>
    );
  }

  return (
    <div
      aria-label="Current local date and time"
      className="hidden sm:inline-flex items-center gap-2 px-3 py-1.5 min-h-[44px] rounded-xl border border-slate-200 bg-slate-50/80 text-xs text-[#0B2545]"
    >
      <ClockIcon className="w-4 h-4 text-[#C2410C] shrink-0" aria-hidden="true" />
      <time
        dateTime={now.toISOString()}
        className="flex items-center gap-1.5 whitespace-nowrap tabular-nums"
      >
        <span className="font-semibold text-slate-700">{formatLiveDate(now)}</span>
        <span className="text-slate-300" aria-hidden="true">•</span>
        <span className="font-mono font-bold text-[#0B2545] uppercase">{formatLiveTime(now)}</span>
      </time>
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
  const operationsNav: NavItem[] = [
    { label: ol.nav.dashboard, to: '/officer', exact: true, icon: Squares2X2Icon },
    { label: ol.nav.reviewQueue, to: '/officer/review', icon: InboxStackIcon },
    { label: ol.nav.incidents, to: '/officer/incidents', icon: RectangleGroupIcon },
    { label: ol.nav.alertsSla, to: '/officer/alerts', icon: BellAlertIcon },
  ];
  const adminNav: NavItem[] = [
    { label: ol.nav.policyViewer, to: '/admin/policy', icon: ShieldCheckIcon },
    ...(getSession()?.role === 'admin' ? [{ label: ol.nav.auditLog, to: '/admin/audit', icon: ClipboardDocumentListIcon }] : []),
    { label: ol.nav.evalTraces, to: '/admin/traces', icon: ChartBarIcon },
  ];
  const [session, setSession] = useState<UserSession | null>(() => getSession());
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    try {
      return window.sessionStorage.getItem(SIDEBAR_STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  });

  useEffect(() => subscribeSession((next) => setSession(next)), []);

  useEffect(() => {
    if (!mobileNavOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileNavOpen(false);
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [mobileNavOpen]);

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

  return (
    <div className="min-h-screen bg-[#F7F9FC] flex flex-col font-sans text-slate-900">
      <div className="shrink-0">
        <TopGovBar />
      </div>

      {/* Officer/Admin Top Console Header */}
      <header className="bg-white border-y-4 border-[#C2410C] sticky top-0 z-40 shadow-2xs shrink-0 w-full">
        <div className="w-full px-3 sm:px-6 h-16 flex items-center justify-between gap-2 sm:gap-3">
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

          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            {/* Live System Date & Time Clock */}
            <LiveClock />
            <NotificationBell session={session} />

            {session && (
              <div
                title={session.display_name}
                className="hidden md:inline-flex items-center gap-2 px-3 py-1.5 min-h-[40px] rounded-full bg-slate-100 border border-slate-200 text-xs"
              >
                <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" aria-hidden="true" />
                <span className="font-mono font-bold text-[#0B2545] whitespace-nowrap">
                  {session.user_id}
                </span>
                <span className="px-2 py-0.5 rounded-full bg-[#0B2545] text-white font-mono font-semibold uppercase text-[11px] whitespace-nowrap">
                  {session.role}
                </span>
              </div>
            )}

            <Link
              to="/"
              className="hidden sm:inline-flex min-h-[40px] items-center px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition-colors"
            >
              {ol.citizenPortal}
            </Link>

            <button
              type="button"
              onClick={handleLogout}
              className="min-h-[40px] sm:min-h-[44px] inline-flex items-center gap-1.5 px-2.5 sm:px-3.5 py-1.5 sm:py-2 rounded-xl bg-[#0B2545] hover:bg-[#16355C] text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
            >
              <ArrowRightOnRectangleIcon className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{ol.logout}</span>
            </button>
          </div>
        </div>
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
            <div className="pt-2 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <LiveClock compact />
              <Link
                to="/"
                onClick={() => setMobileNavOpen(false)}
                className="min-h-[44px] inline-flex items-center px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-700"
              >
                {ol.citizenPortal}
              </Link>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Split Workspace — Sticky desktop sidebar with single natural document scroll */}
      <div className="flex-1 w-full flex items-stretch">
        {/* Persistent Desktop Side Menu */}
        <aside
          aria-label="Officer and Admin navigation"
          className={`hidden lg:flex lg:flex-col lg:sticky lg:top-[72px] lg:h-[calc(100vh-72px)] overflow-y-auto shrink-0 bg-white border-r border-slate-200 transition-[width,padding] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] ${
            sidebarCollapsed ? 'lg:w-[72px] p-2.5 space-y-4' : 'lg:w-64 p-4 space-y-6'
          }`}
        >
          {renderNavSection(ol.operationsHeading, operationsNav, sidebarCollapsed)}
          {renderNavSection(ol.adminHeading, adminNav, sidebarCollapsed)}

          {!sidebarCollapsed && (
            <div className="mt-auto p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1 text-xs text-slate-600">
              <p className="font-bold text-[#0B2545]">Staff Console</p>
              <p className="leading-relaxed">
                Loaded from Nanded civic dataset • SLA policy active
              </p>
            </div>
          )}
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
