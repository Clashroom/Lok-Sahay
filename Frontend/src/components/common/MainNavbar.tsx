import { useState } from 'react';
import { heroConfig } from '../../config/heroConfig';
import { UserGovIcon } from '../icons/GovIcons';
import lokSahayIcon from '../../assets/lok-sahay-icon.png';
import lokSahayWordmark from '../../assets/lok-sahay-wordmark.png';

export default function MainNavbar() {
  const { navigation } = heroConfig;
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <header className="bg-white border-y-4 border-[#EA580C] sticky top-0 z-40 shadow-[0_2px_4px_rgba(0,0,0,0.02)] shrink-0 w-full">
      <div className="w-full px-4 sm:px-6 lg:px-10 xl:px-12 h-16 sm:h-18 lg:h-20 flex items-center justify-between">
        
        {/* Brand: Lok Sahay Icon + Vertical Divider + Lok Sahay Wordmark */}
        <div className="flex items-center space-x-3 sm:space-x-4">
          <img
            src={lokSahayIcon}
            alt="Lok Sahay Icon"
            className="h-11 sm:h-13 lg:h-14 w-auto object-contain py-0.5"
          />
          <div className="h-8 sm:h-9 w-[1px] bg-slate-300"></div>
          <img
            src={lokSahayWordmark}
            alt="Lok Sahay - Aapli Samasya, Aamcha Prayas"
            className="h-8 sm:h-10 lg:h-11 w-auto object-contain"
          />
        </div>

        {/* Desktop Navigation Links */}
        <nav className="hidden lg:flex items-center space-x-8">
          {navigation.links.map((link) => (
            <a
              key={link.label}
              href={link.href}
              className={`relative py-2 text-[15px] font-medium transition-colors ${
                link.active
                  ? 'text-[#16284F] font-semibold'
                  : 'text-slate-700 hover:text-orange-600'
              }`}
            >
              {link.label}
              {link.active && (
                <span className="absolute bottom-0 left-0 w-full h-[2.5px] bg-[#2563EB] rounded-full" />
              )}
            </a>
          ))}

          {/* Login Button */}
          <a
            href="#login"
            className="flex items-center space-x-2 px-5 py-2.5 rounded-full border-[1.5px] border-[#16284F] text-[#16284F] font-semibold text-sm hover:bg-[#16284F] hover:text-white transition-all duration-200 shadow-sm"
          >
            <UserGovIcon className="w-4 h-4" />
            <span>{navigation.loginButtonText}</span>
          </a>
        </nav>

        {/* Mobile Menu Button */}
        <div className="lg:hidden flex items-center space-x-3">
          <a
            href="#login"
            className="flex items-center space-x-1.5 px-3.5 py-1.5 rounded-full border border-[#16284F] text-[#16284F] font-semibold text-xs"
          >
            <UserGovIcon className="w-3.5 h-3.5" />
            <span>{navigation.loginButtonText}</span>
          </a>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="p-1.5 text-slate-700 hover:text-slate-900 focus:outline-none"
            aria-label="Toggle navigation menu"
          >
            <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              {mobileMenuOpen ? (
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              ) : (
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
              )}
            </svg>
          </button>
        </div>
      </div>

      {/* Mobile Menu Dropdown */}
      {mobileMenuOpen && (
        <div className="lg:hidden bg-white border-t border-slate-200 px-4 pt-2 pb-4 space-y-1 shadow-lg">
          {navigation.links.map((link) => (
            <a
              key={link.label}
              href={link.href}
              className={`block px-3 py-2 rounded-md text-base font-medium ${
                link.active
                  ? 'bg-blue-50 text-[#16284F] font-bold'
                  : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
              }`}
              onClick={() => setMobileMenuOpen(false)}
            >
              {link.label}
            </a>
          ))}
        </div>
      )}
    </header>
  );
}
