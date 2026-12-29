import { useEffect, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  BellRing,
  FilePenLine,
  FolderOpen,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  UserRound,
} from 'lucide-react';
import { Bars3Icon, XMarkIcon } from '@heroicons/react/24/outline';
import TopGovBar from '../common/TopGovBar';
import PreviewNotice from '../common/PreviewNotice';
import GlobalModals from '../common/GlobalModals';
import NotificationBell from '../common/NotificationBell';
import LiveDateTimeControls from '../common/LiveDateTimeControls';
import { ENABLE_BACKEND_API } from '../../config/siteConfig';
import { useApp, type Language } from '../../context/AppContext';
import { logout } from '../../services/authSession';
import { CIVIC_EASE, CIVIC_SPRING } from '../../lib/motion';
import type { UserSession } from '../../types/domain';
import lokSahayIcon from '../../assets/lok-sahay-icon.png';

export type CitizenSection = 'profile' | 'needs_action' | 'grievances' | 'drafts';

interface CitizenLayoutProps {
  session: UserSession | null;
  activeSection: CitizenSection;
  onSelectSection: (section: CitizenSection) => void;
  needsActionCount: number;
  draftsCount: number;
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  children: ReactNode;
}

const SIDEBAR_STORAGE_KEY = 'lok_sahay_citizen_sidebar_collapsed';

const LAYOUT_COPY: Record<
  Language,
  {
    consoleTitle: string;
    consoleSubtitle: string;
    menuHeading: string;
    collapseSidebar: string;
    expandSidebar: string;
    openNav: string;
    closeNav: string;
    logout: string;
    footerLeft: string;
    footerRight: string;
    nav: {
      profile: string;
      needsAction: string;
      grievances: string;
      drafts: string;
    };
  }
> = {
  en: {
    consoleTitle: 'Lok Sahay Console',
    consoleSubtitle: 'Citizen Grievance Desk',
    menuHeading: 'Citizen Desk',
    collapseSidebar: 'Collapse sidebar',
    expandSidebar: 'Expand sidebar',
    openNav: 'Open side navigation',
    closeNav: 'Close side navigation',
    logout: 'Logout',
    footerLeft: '24×7 Civic Helpdesk: 1800-XXX-0244',
    footerRight: 'Lok Sahay • Citizen Redressal Portal',
    nav: {
      profile: 'Profile',
      needsAction: 'Needs Action',
      grievances: 'My Grievances',
      drafts: 'Drafts',
    },
  },
  hi: {
    consoleTitle: 'लोक सहाय कंसोल',
    consoleSubtitle: 'नागरिक शिकायत डेस्क',
    menuHeading: 'नागरिक डेस्क',
    collapseSidebar: 'साइडबार छोटा करें',
    expandSidebar: 'साइडबार बड़ा करें',
    openNav: 'नेविगेशन खोलें',
    closeNav: 'नेविगेशन बंद करें',
    logout: 'लॉगआउट',
    footerLeft: '24×7 नागरिक हेल्पडेस्क: 1800-XXX-0244',
    footerRight: 'लोक सहाय • नागरिक शिकायत पोर्टल',
    nav: {
      profile: 'प्रोफ़ाइल',
      needsAction: 'कार्रवाई अपेक्षित',
      grievances: 'मेरी शिकायतें',
      drafts: 'ड्राफ्ट',
    },
  },
  mr: {
    consoleTitle: 'लोक सहाय कन्सोल',
    consoleSubtitle: 'नागरिक तक्रार कक्ष',
    menuHeading: 'नागरिक कक्ष',
    collapseSidebar: 'साइडबार लहान करा',
    expandSidebar: 'साइडबार मोठा करा',
    openNav: 'नेव्हिगेशन उघडा',
    closeNav: 'नेव्हिगेशन बंद करा',
    logout: 'लॉगआउट',
    footerLeft: '२४×७ नागरी हेल्पडेस्क: 1800-XXX-0244',
    footerRight: 'लोक सहाय • नागरी तक्रार पोर्टल',
    nav: {
      profile: 'प्रोफाइल',
      needsAction: 'कारवाई अपेक्षित',
      grievances: 'माझ्या तक्रारी',
      drafts: 'मसुदे',
    },
  },
};

export default function CitizenLayout({
  session,
  activeSection,
  onSelectSection,
  needsActionCount,
  draftsCount,
  title,
  subtitle,
  actions,
  children,
}: CitizenLayoutProps) {
  const navigate = useNavigate();
  const { language } = useApp();
  const prefersReduced = useReducedMotion();
  const copy = LAYOUT_COPY[language];

  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    try {
      return window.sessionStorage.getItem(SIDEBAR_STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  });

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
        // Ignore storage errors in restricted environments.
      }
      return next;
    });
  };

  const handleLogout = () => {
    setMobileNavOpen(false);
    logout();
    navigate('/');
  };

  const navItems: Array<{
    id: CitizenSection;
    label: string;
    icon: typeof UserRound;
    badge?: number;
    badgeTone?: 'orange' | 'slate';
  }> = [
    { id: 'profile', label: copy.nav.profile, icon: UserRound },
    {
      id: 'needs_action',
      label: copy.nav.needsAction,
      icon: BellRing,
      badge: needsActionCount,
      badgeTone: 'orange',
    },
    { id: 'grievances', label: copy.nav.grievances, icon: FolderOpen },
    ...(session?.role === 'citizen'
      ? [{
          id: 'drafts' as const,
          label: copy.nav.drafts,
          icon: FilePenLine,
          badge: draftsCount,
          badgeTone: 'slate' as const,
        }]
      : []),
  ];

  const renderNav = (collapsed = false) => (
    <div className="space-y-1.5">
      {collapsed ? (
        <div className="h-px bg-slate-200 mx-2 my-1" aria-hidden="true" />
      ) : (
        <p className="px-3 text-[11px] font-bold uppercase tracking-wider text-slate-500">
          {copy.menuHeading}
        </p>
      )}
      <ul className="space-y-1">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeSection === item.id;
          const showBadge = typeof item.badge === 'number' && item.badge > 0;
          return (
            <li key={item.id}>
              <button
                type="button"
                onClick={() => {
                  onSelectSection(item.id);
                  setMobileNavOpen(false);
                }}
                title={collapsed ? item.label : undefined}
                aria-label={item.label}
                aria-current={active ? 'page' : undefined}
                className={`relative w-full min-h-[44px] flex items-center rounded-xl text-sm font-semibold transition-colors cursor-pointer ${
                  collapsed ? 'justify-center px-2 py-2' : 'justify-between gap-2.5 px-3 py-2'
                } ${
                  active
                    ? 'text-white'
                    : 'text-slate-700 hover:bg-slate-100 hover:text-[#0B2545]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId={collapsed ? 'citizen-nav-active-collapsed' : 'citizen-nav-active'}
                    transition={CIVIC_SPRING}
                    aria-hidden="true"
                    className="absolute inset-0 rounded-xl bg-[#0B2545] shadow-xs"
                  />
                )}
                <span className="relative z-10 flex items-center gap-2.5 min-w-0">
                  <Icon
                    className={`w-[18px] h-[18px] shrink-0 ${
                      active ? 'text-orange-300' : 'text-slate-600'
                    }`}
                    aria-hidden="true"
                  />
                  {!collapsed && <span className="truncate">{item.label}</span>}
                </span>

                {!collapsed && showBadge && (
                  <span
                    className={`relative z-10 inline-flex items-center justify-center min-w-[22px] h-5 px-1.5 rounded-full text-[11px] font-bold font-mono tabular-nums ${
                      active
                        ? 'bg-white/15 text-white'
                        : item.badgeTone === 'orange'
                          ? 'bg-[#C2410C] text-white'
                          : 'bg-slate-200 text-slate-800'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
                {collapsed && showBadge && (
                  <span
                    aria-hidden="true"
                    className={`absolute top-2 right-2 z-10 w-2 h-2 rounded-full ${
                      item.badgeTone === 'orange' ? 'bg-[#C2410C]' : 'bg-slate-500'
                    }`}
                  />
                )}
              </button>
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

      {/* Citizen Top Console Header — matches Authority Dashboard */}
      <header className="bg-white border-y-4 border-[#C2410C] sticky top-0 z-40 shadow-2xs shrink-0 w-full">
        <div className="w-full px-3 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-2 sm:gap-3">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            {/* Mobile Drawer Toggle */}
            <button
              type="button"
              onClick={() => setMobileNavOpen((prev) => !prev)}
              aria-label={mobileNavOpen ? copy.closeNav : copy.openNav}
              aria-expanded={mobileNavOpen}
              className="lg:hidden min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl border border-slate-300 text-[#0B2545] hover:bg-slate-50 cursor-pointer"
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
              aria-label={sidebarCollapsed ? copy.expandSidebar : copy.collapseSidebar}
              aria-expanded={!sidebarCollapsed}
              title={sidebarCollapsed ? copy.expandSidebar : copy.collapseSidebar}
              className="hidden lg:inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl border border-slate-200 bg-slate-50/70 text-[#0B2545] hover:bg-slate-100 hover:border-slate-300 transition-colors cursor-pointer"
            >
              {sidebarCollapsed ? (
                <PanelLeftOpen className="w-[18px] h-[18px]" aria-hidden="true" />
              ) : (
                <PanelLeftClose className="w-[18px] h-[18px]" aria-hidden="true" />
              )}
            </button>

            <Link
              to="/citizen"
              onClick={() => onSelectSection('grievances')}
              className="min-h-[44px] flex items-center gap-2.5 min-w-0 rounded-lg"
            >
              <img
                src={lokSahayIcon}
                alt="Lok Sahay"
                className="h-9 w-auto object-contain shrink-0"
              />
              <div className="min-w-0">
                <p className="text-sm sm:text-base font-extrabold text-[#0B2545] truncate leading-tight">
                  {copy.consoleTitle}
                </p>
                <p className="text-xs text-slate-600 truncate">{copy.consoleSubtitle}</p>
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
              aria-label={copy.logout}
              title={copy.logout}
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
            {renderNav(false)}
            <div className="pt-3 border-t border-slate-200 space-y-3">
              <LiveDateTimeControls compact />
              <button
                type="button"
                onClick={handleLogout}
                className="w-full min-h-[44px] flex items-center justify-center gap-2 rounded-xl border border-red-200 bg-red-50/70 text-red-700 text-sm font-semibold hover:bg-red-100/70 transition-colors cursor-pointer"
              >
                <LogOut className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{copy.logout}</span>
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Split Two-Column Workspace */}
      <div className="flex-1 w-full flex items-stretch">
        <aside
          aria-label="Citizen navigation"
          className={`hidden lg:flex lg:flex-col lg:sticky ${
            ENABLE_BACKEND_API
              ? 'lg:top-[72px] lg:h-[calc(100dvh-108px)]'
              : 'lg:top-[104px] lg:h-[calc(100dvh-140px)]'
          } shrink-0 bg-white border-r border-slate-200 transition-[width,padding] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] z-30 ${
            sidebarCollapsed ? 'lg:w-[72px] p-2.5 pb-4 space-y-4' : 'lg:w-64 p-4 pb-4 space-y-6'
          }`}
        >
          <div className="flex-1 min-h-0 overflow-y-auto space-y-6">
            {renderNav(sidebarCollapsed)}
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
            <span>{copy.footerLeft}</span>
            <span>{copy.footerRight}</span>
          </footer>
        </div>
      </div>

      <GlobalModals />
    </div>
  );
}
