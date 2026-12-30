import PreviewNotice from './PreviewNotice';
import NotificationBell from './NotificationBell';
import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ChevronDownIcon, ArrowRightOnRectangleIcon, ShieldCheckIcon } from '@heroicons/react/24/outline';
import { UserGovIcon } from '../icons/GovIcons';
import { useApp } from '../../context/AppContext';
import { LANDING_ROUTES } from '../../config/landingConfig';
import { CIVIC_EASE, CIVIC_SPRING } from '../../lib/motion';
import { getSession, logout, subscribeSession } from '../../services/authSession';
import type { UserSession } from '../../types/domain';
import GlobalModals from './GlobalModals';
import lokSahayIcon from '../../assets/lok-sahay-icon.png';
import lokSahayWordmark from '../../assets/lok-sahay-wordmark.png';

export default function MainNavbar() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { openModal, t, language } = useApp();
  const prefersReduced = useReducedMotion();
  const officerDeskLabel =
    language === 'hi' ? 'अधिकारी डेस्क' : language === 'mr' ? 'अधिकारी डेस्क' : 'Officer Desk';
  const logoutLabel =
    language === 'hi' ? 'लॉग आउट' : language === 'mr' ? 'लॉग आउट' : 'Logout';
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [session, setSession] = useState<UserSession | null>(() => getSession());
  const userMenuRef = useRef<HTMLDivElement>(null);
  const mobileUserMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => subscribeSession((next) => setSession(next)), []);

  useEffect(() => {
    if (!userMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      const insideDesktop = userMenuRef.current?.contains(target);
      const insideMobile = mobileUserMenuRef.current?.contains(target);
      if (!insideDesktop && !insideMobile) {
        setUserMenuOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setUserMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [userMenuOpen]);

  const isStaffSession = Boolean(
    session &&
      session.authenticated &&
      (session.role === 'officer' || session.role === 'admin' || session.role === 'postal_desk'),
  );
  const isCitizenSession = Boolean(session && session.authenticated && session.role === 'citizen');

  const deskPath =
    session?.role === 'admin' ? '/admin' : session?.role === 'postal_desk' ? '/postal' : '/officer';

  const routeLinks = [
    { label: t.nav.home, to: '/', isActive: pathname === '/' },
    {
      label: t.nav.fileGrievance,
      to: LANDING_ROUTES.intake,
      isActive: pathname.startsWith(LANDING_ROUTES.intake),
    },
    {
      label: t.nav.trackStatus,
      to: LANDING_ROUTES.tracker,
      isActive: pathname.startsWith(LANDING_ROUTES.tracker),
    },
  ];

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileMenuOpen(false);
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [mobileMenuOpen]);

  const handleLogout = () => {
    setUserMenuOpen(false);
    setMobileMenuOpen(false);
    logout();
    if (
      pathname.startsWith('/officer') ||
      pathname.startsWith('/admin') ||
      pathname.startsWith('/postal') ||
      pathname.startsWith('/citizen')
    ) {
      navigate('/');
    }
  };

  const renderUserMenu = (kind: 'staff' | 'citizen', compact = false) => {
    const isStaff = kind === 'staff';
    const menuLinks = isStaff
      ? [{ to: deskPath, label: officerDeskLabel, primary: true }]
      : [
          { to: LANDING_ROUTES.citizenDashboard, label: t.nav.citizenDashboard, primary: true },
          { to: LANDING_ROUTES.intake, label: t.nav.fileGrievance, primary: false },
        ];

    return (
      <div className="relative" ref={compact ? mobileUserMenuRef : userMenuRef}>
        <button
          type="button"
          onClick={() => setUserMenuOpen((prev) => !prev)}
          aria-label={isStaff ? officerDeskLabel : session?.display_name || t.nav.citizenDashboard}
          aria-expanded={userMenuOpen}
          aria-haspopup="menu"
          className={`min-h-[40px] sm:min-h-[44px] flex items-center space-x-1.5 rounded-full font-semibold transition-colors whitespace-nowrap cursor-pointer ${
            isStaff
              ? 'bg-[#0B2545] text-white hover:bg-[#16355C] shadow-sm'
              : 'bg-white border-[1.5px] border-[#0B2545] text-[#0B2545] hover:border-[#C2410C] shadow-xs'
          } ${compact ? 'px-2.5 sm:px-3 py-1.5 text-xs' : 'px-4 py-2 text-sm'}`}
        >
          {isStaff ? (
            <ShieldCheckIcon className="w-4 h-4 text-orange-300 shrink-0" aria-hidden="true" />
          ) : (
            <UserGovIcon className="w-4 h-4 text-[#0B2545] shrink-0" />
          )}
          <span className={compact ? 'hidden min-[430px]:inline max-w-[82px] sm:max-w-[120px] truncate' : 'max-w-[120px] truncate'}>
            {isStaff ? officerDeskLabel : session?.display_name || t.nav.citizenDashboard}
          </span>
          <ChevronDownIcon
            className={`w-3.5 h-3.5 transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
              isStaff ? 'text-slate-300' : 'text-slate-500'
            } ${userMenuOpen ? 'rotate-180' : ''}`}
            aria-hidden="true"
          />
        </button>

        <AnimatePresence>
          {userMenuOpen && (
            <motion.div
              role="menu"
              initial={prefersReduced ? false : { opacity: 0, y: -8, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={prefersReduced ? undefined : { opacity: 0, y: -6, scale: 0.96 }}
              transition={
                prefersReduced
                  ? { duration: 0 }
                  : { ...CIVIC_SPRING, opacity: { duration: 0.12, ease: 'easeOut' } }
              }
              style={{ transformOrigin: 'top right' }}
              className="absolute right-0 mt-1.5 w-60 max-w-[calc(100vw-1.5rem)] rounded-xl bg-white border border-slate-200 shadow-xl py-1.5 z-50 text-sm overflow-hidden"
            >
              <motion.div
                initial={prefersReduced ? false : { scaleX: 0 }}
                animate={{ scaleX: 1 }}
                transition={{ duration: 0.28, ease: CIVIC_EASE }}
                style={{ originX: 0 }}
                className="h-0.5 w-full bg-[#C2410C] -mt-1.5 mb-1.5"
                aria-hidden="true"
              />
              <div className="px-3.5 py-2 border-b border-slate-100">
                <p className="text-xs font-bold text-[#0B2545] truncate">{session?.display_name}</p>
                <p className="text-xs text-slate-600 uppercase">{session?.role}</p>
              </div>
              {menuLinks.map((item, idx) => (
                <motion.div
                  key={item.to}
                  initial={prefersReduced ? false : { opacity: 0, x: -6 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ duration: 0.2, delay: prefersReduced ? 0 : 0.04 * (idx + 1), ease: CIVIC_EASE }}
                >
                  <Link
                    to={item.to}
                    role="menuitem"
                    onClick={() => setUserMenuOpen(false)}
                    className={`min-h-[44px] flex items-center px-3.5 py-2 text-slate-800 hover:bg-slate-50 hover:pl-4 transition-[background-color,padding] duration-150 ${
                      item.primary ? 'font-semibold' : 'font-medium'
                    }`}
                  >
                    {item.label}
                  </Link>
                </motion.div>
              ))}
              <motion.div
                initial={prefersReduced ? false : { opacity: 0, x: -6 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{
                  duration: 0.2,
                  delay: prefersReduced ? 0 : 0.04 * (menuLinks.length + 1),
                  ease: CIVIC_EASE,
                }}
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={handleLogout}
                  className="w-full min-h-[44px] flex items-center gap-2 px-3.5 py-2 text-left text-red-700 hover:bg-red-50 hover:pl-4 transition-[background-color,padding] duration-150 font-semibold cursor-pointer"
                >
                  <ArrowRightOnRectangleIcon className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{logoutLabel}</span>
                </button>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    );
  };

  return (
    <>
      <header className="bg-white border-y-4 border-[#C2410C] sticky top-0 z-40 shadow-[0_2px_4px_rgba(0,0,0,0.03)] shrink-0 w-full">
        <div className="w-full px-3 sm:px-6 lg:px-10 xl:px-12 h-15 sm:h-18 lg:h-20 flex items-center justify-between gap-2">
          {/* Brand: Lok Sahay Icon + Vertical Divider + Lok Sahay Wordmark */}
          <Link
            to="/"
            className="min-h-[44px] min-w-0 flex items-center space-x-2 sm:space-x-4 shrink focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0B2545]/40 rounded-lg py-0.5 overflow-hidden"
            aria-label={`${t.common.portalName} - ${t.nav.home}`}
          >
            <img
              src={lokSahayIcon}
              alt="Lok Sahay Icon"
              className="h-8 sm:h-12 lg:h-14 w-auto object-contain py-0.5 shrink-0"
            />
            <div className="h-6 sm:h-9 w-[1px] bg-slate-300 shrink-0" aria-hidden="true" />
            <img
              src={lokSahayWordmark}
              alt="Lok Sahay - Aapli Samasya, Aamcha Prayas"
              className="h-5 sm:h-9 lg:h-11 max-w-[112px] sm:max-w-none w-auto object-contain"
            />
          </Link>

          {/* Desktop Navigation Links */}
          <nav
            className="hidden lg:flex ml-auto items-center space-x-5 xl:space-x-8"
            aria-label="Main navigation"
          >
            {routeLinks.map((link) => (
              <Link
                key={link.to}
                to={link.to}
                aria-current={link.isActive ? 'page' : undefined}
                className={`relative min-h-[44px] min-w-[44px] inline-flex items-center justify-center px-1 py-2 text-sm xl:text-[15px] font-medium transition-colors duration-[260ms] ease-in-out whitespace-nowrap ${
                  link.isActive
                    ? 'text-[#0B2545] font-semibold'
                    : 'text-slate-700 hover:text-[#C2410C]'
                }`}
              >
                {link.label}
                {link.isActive && (
                  <span className="absolute bottom-0 left-0 w-full h-[2.5px] bg-[#2563EB] rounded-full" />
                )}
              </Link>
            ))}

            {/* Login Button or Active Role Menu */}
            {isStaffSession ? (
              renderUserMenu('staff', false)
            ) : isCitizenSession ? (
              renderUserMenu('citizen', false)
            ) : (
              <button
                type="button"
                onClick={() => openModal('login')}
                className="group min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2 rounded-[12px] bg-white border-[1.5px] border-[#0B2545] hover:border-[#C2410C] hover:bg-orange-50/40 text-[#0B2545] font-semibold text-sm shadow-xs active:scale-[0.98] transition-[border-color,background-color,transform] duration-[260ms] ease-in-out whitespace-nowrap cursor-pointer"
              >
                <UserGovIcon className="w-4 h-4 text-[#0B2545] group-hover:text-[#C2410C] shrink-0 transition-colors duration-[260ms] ease-in-out" />
                <span>{t.nav.login}</span>
              </button>
            )}
          </nav>

          <NotificationBell session={session} />

          {/* Mobile Controls */}
          <div className="lg:hidden flex items-center space-x-1.5 sm:space-x-2 shrink-0">
            {isStaffSession ? (
              renderUserMenu('staff', true)
            ) : isCitizenSession ? (
              renderUserMenu('citizen', true)
            ) : (
              <button
                type="button"
                onClick={() => openModal('login')}
                className="group min-h-[40px] sm:min-h-[44px] min-w-[40px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 sm:px-3.5 sm:py-2 rounded-[12px] bg-white border-[1.5px] border-[#0B2545] hover:border-[#C2410C] hover:bg-orange-50/40 text-[#0B2545] font-semibold text-xs shadow-xs active:scale-[0.98] transition-[border-color,background-color,transform] duration-[260ms] ease-in-out cursor-pointer"
              >
                <UserGovIcon className="w-4 h-4 text-[#0B2545] group-hover:text-[#C2410C] shrink-0 transition-colors duration-[260ms] ease-in-out" />
                <span>{t.nav.login}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center p-2 text-slate-700 hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0B2545]/40 rounded-md cursor-pointer"
              aria-label={mobileMenuOpen ? t.nav.closeMenu : t.nav.openMenu}
              aria-expanded={mobileMenuOpen}
              aria-controls="mobile-nav-menu"
            >
              <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                {mobileMenuOpen ? (
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M6 18L18 6M6 6l12 12"
                  />
                ) : (
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M4 6h16M4 12h16M4 18h16"
                  />
                )}
              </svg>
            </button>
          </div>
        </div>

        {/* Mobile Menu Dropdown */}
        <AnimatePresence>
          {mobileMenuOpen && (
            <motion.nav
              id="mobile-nav-menu"
              aria-label="Mobile navigation"
              initial={prefersReduced ? false : { opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={prefersReduced ? undefined : { opacity: 0, height: 0 }}
              transition={{ duration: 0.22, ease: CIVIC_EASE }}
              className="lg:hidden overflow-hidden bg-white border-t border-slate-200 px-4 pt-2 pb-4 space-y-1 shadow-lg"
            >
              {routeLinks.map((link) => (
                <Link
                  key={link.to}
                  to={link.to}
                  aria-current={link.isActive ? 'page' : undefined}
                  onClick={() => setMobileMenuOpen(false)}
                  className={`min-h-[44px] flex items-center px-3.5 py-2.5 rounded-lg text-base font-medium transition-colors ${
                    link.isActive
                      ? 'bg-blue-50 text-[#0B2545] font-semibold'
                      : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  {link.label}
                </Link>
              ))}
            </motion.nav>
          )}
        </AnimatePresence>
        <PreviewNotice />
      </header>

      <GlobalModals />
    </>
  );
}
