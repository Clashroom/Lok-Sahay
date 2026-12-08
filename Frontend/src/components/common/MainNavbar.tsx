import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ChevronDownIcon, ArrowRightOnRectangleIcon, ShieldCheckIcon } from '@heroicons/react/24/outline';
import { UserGovIcon } from '../icons/GovIcons';
import { useApp } from '../../context/AppContext';
import { LANDING_ROUTES } from '../../config/landingConfig';
import { getSession, logout, subscribeSession } from '../../services/authSession';
import type { UserSession } from '../../types/domain';
import GlobalModals from './GlobalModals';
import lokSahayIcon from '../../assets/lok-sahay-icon.png';
import lokSahayWordmark from '../../assets/lok-sahay-wordmark.png';

export default function MainNavbar() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { openModal, t, language } = useApp();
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
    session && session.authenticated && (session.role === 'officer' || session.role === 'admin'),
  );

  const deskPath = session?.role === 'admin' ? '/admin/policy' : '/officer';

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

  const handleFaqClick = () => {
    if (pathname === '/') {
      document.getElementById('faqs')?.scrollIntoView({ behavior: 'smooth' });
    } else {
      navigate(`/${LANDING_ROUTES.faqsHash}`);
    }
  };

  const handleContactClick = () => {
    if (pathname === '/') {
      document.getElementById('contact')?.scrollIntoView({ behavior: 'smooth' });
    } else {
      navigate(`/${LANDING_ROUTES.contactHash}`);
    }
  };

  const modalLinks: { label: string; onClick: () => void; key: 'faqs' | 'contact' }[] = [
    { label: t.nav.faqs, onClick: handleFaqClick, key: 'faqs' },
    { label: t.nav.contactUs, onClick: handleContactClick, key: 'contact' },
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
    if (pathname.startsWith('/officer') || pathname.startsWith('/admin')) {
      navigate('/');
    }
  };

  const renderStaffUserMenu = (compact = false) => (
    <div className="relative" ref={compact ? mobileUserMenuRef : userMenuRef}>
      <button
        type="button"
        onClick={() => setUserMenuOpen((prev) => !prev)}
        aria-expanded={userMenuOpen}
        aria-haspopup="menu"
        className={`min-h-[44px] flex items-center space-x-1.5 rounded-full bg-[#0B2545] text-white font-semibold hover:bg-[#16355C] transition-colors shadow-sm whitespace-nowrap cursor-pointer ${
          compact ? 'px-3 py-1.5 text-xs' : 'px-4 py-2 text-sm'
        }`}
      >
        <ShieldCheckIcon className="w-4 h-4 text-orange-300 shrink-0" aria-hidden="true" />
        <span>{officerDeskLabel}</span>
        <ChevronDownIcon
          className={`w-3.5 h-3.5 text-slate-300 transition-transform ${
            userMenuOpen ? 'rotate-180' : ''
          }`}
          aria-hidden="true"
        />
      </button>

      {userMenuOpen && (
        <div
          role="menu"
          className="absolute right-0 mt-1.5 w-60 rounded-xl bg-white border border-slate-200 shadow-xl py-1.5 z-50 text-sm"
        >
          <div className="px-3.5 py-2 border-b border-slate-100">
            <p className="text-xs font-bold text-[#0B2545] truncate">{session?.display_name}</p>
            <p className="text-xs text-slate-600 uppercase">{session?.role}</p>
          </div>
          <Link
            to={deskPath}
            role="menuitem"
            onClick={() => setUserMenuOpen(false)}
            className="min-h-[44px] flex items-center px-3.5 py-2 text-slate-800 hover:bg-slate-50 font-semibold"
          >
            {officerDeskLabel}
          </Link>
          <button
            type="button"
            role="menuitem"
            onClick={handleLogout}
            className="w-full min-h-[44px] flex items-center gap-2 px-3.5 py-2 text-left text-red-700 hover:bg-red-50 font-semibold cursor-pointer"
          >
            <ArrowRightOnRectangleIcon className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{logoutLabel}</span>
          </button>
        </div>
      )}
    </div>
  );

  return (
    <>
      <header className="bg-white border-y-4 border-[#C2410C] sticky top-0 z-40 shadow-[0_2px_4px_rgba(0,0,0,0.03)] shrink-0 w-full">
        <div className="w-full px-4 sm:px-6 lg:px-10 xl:px-12 h-16 sm:h-18 lg:h-20 flex items-center justify-between gap-2">
          {/* Brand: Lok Sahay Icon + Vertical Divider + Lok Sahay Wordmark */}
          <Link
            to="/"
            className="min-h-[44px] flex items-center space-x-2.5 sm:space-x-4 shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0B2545]/40 rounded-lg py-0.5"
            aria-label={`${t.common.portalName} - ${t.nav.home}`}
          >
            <img
              src={lokSahayIcon}
              alt="Lok Sahay Icon"
              className="h-10 sm:h-12 lg:h-14 w-auto object-contain py-0.5"
            />
            <div className="h-7 sm:h-9 w-[1px] bg-slate-300" aria-hidden="true" />
            <img
              src={lokSahayWordmark}
              alt="Lok Sahay - Aapli Samasya, Aamcha Prayas"
              className="h-7 sm:h-9 lg:h-11 w-auto object-contain"
            />
          </Link>

          {/* Desktop Navigation Links */}
          <nav
            className="hidden lg:flex items-center space-x-6 xl:space-x-8"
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

            {modalLinks.map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={item.onClick}
                className="relative min-h-[44px] min-w-[44px] inline-flex items-center justify-center px-1.5 py-2 text-sm xl:text-[15px] font-medium text-slate-700 hover:text-[#C2410C] transition-colors duration-[260ms] ease-in-out whitespace-nowrap cursor-pointer"
              >
                {item.label}
              </button>
            ))}

            {/* Login Button or Officer User Menu */}
            {isStaffSession ? (
              renderStaffUserMenu(false)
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

          {/* Mobile Controls */}
          <div className="lg:hidden flex items-center space-x-2 shrink-0">
            {isStaffSession ? (
              renderStaffUserMenu(true)
            ) : (
              <button
                type="button"
                onClick={() => openModal('login')}
                className="group min-h-[44px] min-w-[44px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-[12px] bg-white border-[1.5px] border-[#0B2545] hover:border-[#C2410C] hover:bg-orange-50/40 text-[#0B2545] font-semibold text-xs shadow-xs active:scale-[0.98] transition-[border-color,background-color,transform] duration-[260ms] ease-in-out cursor-pointer"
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
        {mobileMenuOpen && (
          <nav
            id="mobile-nav-menu"
            aria-label="Mobile navigation"
            className="lg:hidden bg-white border-t border-slate-200 px-4 pt-2 pb-4 space-y-1 shadow-lg"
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

            {modalLinks.map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  item.onClick();
                }}
                className="w-full min-h-[44px] flex items-center text-left px-3.5 py-2.5 rounded-lg text-base font-medium text-slate-700 hover:bg-slate-100 hover:text-slate-900 transition-colors cursor-pointer"
              >
                {item.label}
              </button>
            ))}
          </nav>
        )}
      </header>

      <GlobalModals />
    </>
  );
}
