import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ChevronDownIcon } from '@heroicons/react/24/outline';
import { GlobeGovIcon } from '../icons/GovIcons';
import { useApp, type FontSize } from '../../context/AppContext';
import { LANGUAGE_OPTIONS } from '../../config/siteConfig';
import { CIVIC_SPRING } from '../../lib/motion';
import flagIndia from '../../assets/flag-india.svg';

export default function TopGovBar() {
  const { language, setLanguage, fontSize, setFontSize, t } = useApp();
  const prefersReduced = useReducedMotion();
  const [isLangOpen, setIsLangOpen] = useState(false);
  const langMenuRef = useRef<HTMLDivElement>(null);

  const currentLanguageOption =
    LANGUAGE_OPTIONS.find((opt) => opt.code === language) ?? LANGUAGE_OPTIONS[0];

  const fontButtons: { size: FontSize; label: string; ariaLabel: string; textClass: string }[] = [
    { size: 'sm', label: 'A-', ariaLabel: t.topBar.fontDecreaseLabel, textClass: 'text-sm' },
    { size: 'md', label: 'A', ariaLabel: t.topBar.fontResetLabel, textClass: 'text-sm sm:text-[15px]' },
    { size: 'lg', label: 'A+', ariaLabel: t.topBar.fontIncreaseLabel, textClass: 'text-sm sm:text-base' },
  ];

  // Close language dropdown on outside click or Escape key
  useEffect(() => {
    if (!isLangOpen) return;

    const handleClickOutside = (e: MouseEvent) => {
      if (langMenuRef.current && !langMenuRef.current.contains(e.target as Node)) {
        setIsLangOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsLangOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isLangOpen]);

  return (
    <div className="relative z-[55] bg-[#102E54] text-white text-xs py-1 px-3 sm:px-6 lg:px-10 xl:px-12 border-b border-[#1b3d6b] select-none shrink-0 w-full">
      {/* Accessible Skip Link available at all breakpoints */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[70] focus:px-4 focus:py-2 focus:rounded-lg focus:bg-[#0B2545] focus:text-white focus:font-semibold focus:shadow-lg focus:outline-2 focus:outline-offset-2 focus:outline-orange-300 focus:ring-2 focus:ring-orange-300"
      >
        {t.topBar.skipToContent}
      </a>

      <div className="w-full min-h-[26px] flex flex-wrap items-center justify-between gap-x-2.5 gap-y-1">
        {/* Left: Indian Flag and Official Portal Identity (hidden on mobile) */}
        <div className="hidden sm:flex items-center space-x-2 min-w-0">
          <img
            src={flagIndia}
            alt="Flag of India"
            className="w-4 h-3 object-cover rounded-[1px] shadow-sm border border-white/20 shrink-0"
          />
          <span className="text-[11px] sm:text-xs font-medium tracking-wide text-slate-100 truncate">
            {t.topBar.brandTitle}
          </span>
        </div>

        {/* Right: Language Dropdown & Compact A-/A/A+ Accessibility Controls */}
        <div className="flex items-center justify-between sm:justify-end gap-2 sm:gap-2.5 text-xs w-full sm:w-auto">
          {/* Language Selector Dropdown */}
          <div className="relative z-50" ref={langMenuRef}>
            <button
              type="button"
              onClick={() => setIsLangOpen((prev) => !prev)}
              className="min-h-[28px] inline-flex items-center space-x-1.5 text-slate-100 hover:text-white transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-300 focus-visible:ring-2 focus-visible:ring-orange-300 rounded px-2 py-0.5 cursor-pointer"
              aria-expanded={isLangOpen}
              aria-haspopup="menu"
              aria-label={t.topBar.languageLabel}
            >
              <GlobeGovIcon className="w-4 h-4 text-slate-200 shrink-0" />
              <span className="font-medium">{currentLanguageOption.nativeLabel}</span>
              <ChevronDownIcon
                className={`w-3.5 h-3.5 text-slate-300 transition-transform duration-150 ${
                  isLangOpen ? 'rotate-180' : ''
                }`}
                aria-hidden="true"
              />
            </button>

            <AnimatePresence>
              {isLangOpen && (
                <motion.div
                  role="menu"
                  aria-label={t.topBar.languageLabel}
                  initial={prefersReduced ? false : { opacity: 0, y: -6, scale: 0.95 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={prefersReduced ? undefined : { opacity: 0, y: -4, scale: 0.96 }}
                  transition={
                    prefersReduced
                      ? { duration: 0 }
                      : { ...CIVIC_SPRING, opacity: { duration: 0.12, ease: 'easeOut' } }
                  }
                  style={{ transformOrigin: 'top right' }}
                  className="absolute left-0 sm:left-auto sm:right-0 mt-1 w-36 bg-white text-slate-900 rounded-lg shadow-xl py-1 border border-slate-200 z-[60] text-xs overflow-hidden"
                >
                  {LANGUAGE_OPTIONS.map((opt) => {
                    const isSelected = language === opt.code;
                    return (
                      <button
                        key={opt.code}
                        type="button"
                        role="menuitemradio"
                        aria-checked={isSelected}
                        onClick={() => {
                          setLanguage(opt.code);
                          setIsLangOpen(false);
                        }}
                        className={`w-full min-h-[44px] text-left px-3 py-2 hover:bg-slate-100 transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#0B2545] flex items-center justify-between cursor-pointer ${
                          isSelected ? 'font-bold text-[#0B2545] bg-blue-50/80' : 'font-medium'
                        }`}
                      >
                        <span>{opt.label}</span>
                        {isSelected && (
                          <span className="text-xs text-[#C2410C]" aria-hidden="true">
                            ●
                          </span>
                        )}
                      </button>
                    );
                  })}
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <span className="hidden sm:inline text-slate-400" aria-hidden="true">
            |
          </span>

          {/* Font Resizing Controls */}
          <div className="flex items-center space-x-1" role="group" aria-label="Text size controls">
            {fontButtons.map((btn) => {
              const isActive = fontSize === btn.size;
              return (
                <button
                  key={btn.size}
                  type="button"
                  onClick={() => setFontSize(btn.size)}
                  aria-pressed={isActive}
                  aria-label={btn.ariaLabel}
                  title={btn.ariaLabel}
                  className={`min-h-[28px] min-w-[32px] px-2 py-0.5 rounded font-semibold inline-flex items-center justify-center transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-300 focus-visible:ring-2 focus-visible:ring-orange-300 cursor-pointer ${btn.textClass} ${
                    isActive
                      ? 'bg-white text-[#0B2545] shadow-xs font-bold'
                      : 'text-slate-200 hover:text-white hover:bg-white/10'
                  }`}
                >
                  {btn.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
