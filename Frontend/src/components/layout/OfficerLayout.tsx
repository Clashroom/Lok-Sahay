import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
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
  UserCircleIcon,
  ChevronDownIcon,
} from '@heroicons/react/24/outline';
import TopGovBar from '../common/TopGovBar';
import GlobalModals from '../common/GlobalModals';
import { getSession, logout, subscribeSession } from '../../services/authSession';
import { getDemoOffsetDays, getTodayIso, resetDemoClock } from '../../services/demoClock';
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

const OPERATIONS_NAV: NavItem[] = [
  { label: 'Dashboard', to: '/officer', exact: true, icon: Squares2X2Icon },
  { label: 'Review Queue', to: '/officer/review', icon: InboxStackIcon },
  { label: 'Incidents', to: '/officer/incidents', icon: RectangleGroupIcon },
  { label: 'Alerts & SLA', to: '/officer/alerts', icon: BellAlertIcon },
];

const ADMIN_NAV: NavItem[] = [
  { label: 'Policy Viewer', to: '/admin/policy', icon: ShieldCheckIcon },
  { label: 'Audit Log', to: '/admin/audit', icon: ClipboardDocumentListIcon },
  { label: 'Eval & Traces', to: '/admin/traces', icon: ChartBarIcon },
];

export default function OfficerLayout({
  title,
  subtitle,
  actions,
  children,
}: OfficerLayoutProps) {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [session, setSession] = useState<UserSession | null>(() => getSession());
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [demoMenuOpen, setDemoMenuOpen] = useState(false);
  const [clockOffset, setClockOffset] = useState<number>(() => getDemoOffsetDays());
  const [clockNotice, setClockNotice] = useState<string | null>(null);
  const demoMenuRef = useRef<HTMLDivElement>(null);
  const prefersReduced = useReducedMotion();

  useEffect(() => subscribeSession((next) => setSession(next)), []);

  useEffect(() => {
    if (!demoMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (demoMenuRef.current && !demoMenuRef.current.contains(e.target as Node)) {
        setDemoMenuOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setDemoMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [demoMenuOpen]);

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

  const handleResetDemoClock = () => {
    const nextOffset = resetDemoClock();
    setClockOffset(nextOffset);
    setDemoMenuOpen(false);
    setClockNotice(`Demo clock synced to ${getTodayIso()}`);
    window.setTimeout(() => setClockNotice(null), 3500);
  };

  const renderNavSection = (heading: string, items: NavItem[]) => (
    <div className="space-y-1">
      <p className="px-3 text-xs font-bold uppercase tracking-wider text-slate-600">{heading}</p>
      <ul className="space-y-1">
        {items.map((item) => {
          const Icon = item.icon;
          const active = isActivePath(item);
          return (
            <li key={item.to}>
              <Link
                to={item.to}
                onClick={() => setMobileNavOpen(false)}
                aria-current={active ? 'page' : undefined}
                className={`relative min-h-[44px] flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-semibold transition-colors ${
                  active
                    ? 'text-white'
                    : 'text-slate-700 hover:bg-slate-100 hover:text-[#0B2545]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="officer-nav-active"
                    transition={CIVIC_SPRING}
                    aria-hidden="true"
                    className="absolute inset-0 rounded-xl bg-[#0B2545] shadow-xs"
                  />
                )}
                <Icon
                  className={`relative z-10 w-4 h-4 shrink-0 ${active ? 'text-orange-300' : 'text-slate-600'}`}
                  aria-hidden="true"
                />
                <span className="relative z-10">{item.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F7F9FC] flex flex-col font-sans text-slate-900">
      <TopGovBar />

      {/* Officer/Admin Top Console Header */}
      <header className="bg-white border-y-4 border-[#C2410C] sticky top-0 z-40 shadow-2xs shrink-0 w-full">
        <div className="w-full px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen((prev) => !prev)}
              aria-label={mobileNavOpen ? 'Close side navigation' : 'Open side navigation'}
              aria-expanded={mobileNavOpen}
              className="lg:hidden min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg border border-slate-300 text-[#0B2545] hover:bg-slate-50 cursor-pointer"
            >
              {mobileNavOpen ? (
                <XMarkIcon className="w-5 h-5" />
              ) : (
                <Bars3Icon className="w-5 h-5" />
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
                  Lok Sahay Console
                </p>
                <p className="text-xs text-slate-600 truncate">
                  Nanded District • Officer & Governance Desk
                </p>
              </div>
            </Link>
          </div>

          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            {/* Compact Demo Controls Popover */}
            <div className="relative hidden sm:block" ref={demoMenuRef}>
              <button
                type="button"
                onClick={() => setDemoMenuOpen((prev) => !prev)}
                aria-expanded={demoMenuOpen}
                aria-haspopup="true"
                className="min-h-[44px] inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-[#0B2545] transition-colors cursor-pointer"
              >
                <ClockIcon className="w-4 h-4 text-[#C2410C] shrink-0" aria-hidden="true" />
                <span>Demo Controls</span>
                <ChevronDownIcon
                  className={`w-3.5 h-3.5 text-slate-600 transition-transform ${
                    demoMenuOpen ? 'rotate-180' : ''
                  }`}
                  aria-hidden="true"
                />
              </button>

              <AnimatePresence>
                {demoMenuOpen && (
                  <motion.div
                    initial={prefersReduced ? false : { opacity: 0, y: -6, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={prefersReduced ? undefined : { opacity: 0, y: -4, scale: 0.98 }}
                    transition={{ duration: 0.18, ease: CIVIC_EASE }}
                    className="absolute right-0 mt-1.5 w-64 rounded-xl bg-white border border-slate-200 shadow-xl p-3 space-y-2.5 z-50 text-xs"
                  >
                    <div className="space-y-0.5">
                      <p className="font-bold text-[#0B2545]">Synthetic Demo Clock</p>
                      <p className="text-slate-600 tabular-nums">
                        Active date: {getTodayIso()} ({clockOffset >= 0 ? `+${clockOffset}` : clockOffset}d)
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleResetDemoClock}
                      className="w-full min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#0B2545] hover:bg-[#16355C] active:scale-[0.98] text-white font-semibold transition-[background-color,transform] duration-150 cursor-pointer"
                    >
                      <ClockIcon className="w-4 h-4 text-orange-300 shrink-0" aria-hidden="true" />
                      <span>Reset Demo Clock</span>
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {session && (
              <div
                title={session.display_name}
                className="hidden md:flex items-center gap-2 px-3 py-1.5 min-h-[44px] rounded-xl bg-slate-100 border border-slate-200 text-xs"
              >
                <UserCircleIcon className="w-4 h-4 text-[#0B2545] shrink-0" aria-hidden="true" />
                <span className="font-mono font-bold text-[#0B2545] whitespace-nowrap">
                  {session.user_id}
                </span>
                <span className="px-1.5 py-0.5 rounded bg-[#0B2545] text-white font-mono font-semibold uppercase text-xs whitespace-nowrap">
                  {session.role}
                </span>
              </div>
            )}

            <Link
              to="/"
              className="hidden sm:inline-flex min-h-[44px] items-center px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition-colors"
            >
              Citizen Portal
            </Link>

            <button
              type="button"
              onClick={handleLogout}
              className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0B2545] hover:bg-[#16355C] text-white text-xs font-semibold transition-colors cursor-pointer"
            >
              <ArrowRightOnRectangleIcon className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Logout</span>
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Drawer Navigation */}
      {mobileNavOpen && (
        <div className="lg:hidden bg-white border-b border-slate-200 px-4 py-4 space-y-4 shadow-md">
          {renderNavSection('Operations', OPERATIONS_NAV)}
          {renderNavSection('Governance & Admin', ADMIN_NAV)}
          <div className="pt-2 border-t border-slate-200 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleResetDemoClock}
              className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-[#0B2545] cursor-pointer"
            >
              <ClockIcon className="w-4 h-4 text-[#C2410C]" />
              <span>Reset Demo Clock</span>
            </button>
            <Link
              to="/"
              onClick={() => setMobileNavOpen(false)}
              className="min-h-[44px] inline-flex items-center px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-700"
            >
              Citizen Portal
            </Link>
          </div>
        </div>
      )}

      {/* Main Split Workspace */}
      <div className="flex-1 w-full flex">
        {/* Persistent Desktop Side Menu */}
        <aside
          aria-label="Officer and Admin navigation"
          className="hidden lg:flex lg:flex-col lg:w-64 shrink-0 bg-white border-r border-slate-200 p-4 space-y-6"
        >
          {renderNavSection('Operations', OPERATIONS_NAV)}
          {renderNavSection('Governance & Admin', ADMIN_NAV)}

          <div className="mt-auto p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1 text-xs text-slate-600">
            <p className="font-bold text-[#0B2545]">Local Preview Console</p>
            <p className="leading-relaxed">
              Loaded from synthetic demo data • Demo SLA values
            </p>
          </div>
        </aside>

        {/* Page Content */}
        <main id="main-content" className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 space-y-6">
          {clockNotice && (
            <div
              role="status"
              className="px-4 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-semibold"
            >
              {clockNotice}
            </div>
          )}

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
      </div>

      {/* Console Footer */}
      <footer className="bg-[#102E54] text-slate-200 text-xs px-4 sm:px-6 lg:px-8 py-3 border-t border-[#1b3e6d] flex flex-wrap items-center justify-between gap-2">
        <span>Loaded from synthetic demo data • Demo SLA values</span>
        <span>Lok Sahay • Nanded District Civic Redressal</span>
      </footer>

      <GlobalModals />
    </div>
  );
}
