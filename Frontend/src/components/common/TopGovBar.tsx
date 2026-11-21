import { useState } from 'react';
import { heroConfig } from '../../config/heroConfig';
import { GlobeGovIcon } from '../icons/GovIcons';
import flagIndia from '../../assets/flag-india.svg';

export default function TopGovBar() {
  const { topBar } = heroConfig;
  const [selectedLang, setSelectedLang] = useState(topBar.currentLanguage);
  const [isLangOpen, setIsLangOpen] = useState(false);

  return (
    <div className="bg-[#102E54] text-white text-xs py-1.5 px-4 sm:px-6 lg:px-10 xl:px-12 border-b border-[#1b3d6b] select-none shrink-0 w-full">
      <div className="w-full flex flex-wrap items-center justify-between gap-2">
        {/* Left: Indian Flag and National Identity */}
        <div className="flex items-center space-x-2.5">
          <img 
            src={flagIndia} 
            alt="Flag of India" 
            className="w-4.5 h-3 object-cover rounded-[1px] shadow-sm border border-white/20"
          />
          <div className="flex items-center space-x-1.5 text-[11px] sm:text-xs tracking-wide">
            {topBar.countryNameHindi && (
              <span className="font-medium text-slate-100">{topBar.countryNameHindi}</span>
            )}
            {topBar.countryNameHindi && topBar.countryNameEnglish && (
              <span className="text-slate-400">|</span>
            )}
            <span className="text-slate-200">{topBar.countryNameEnglish}</span>
          </div>
        </div>

        {/* Right: Accessibility Controls & Language Selector */}
        <div className="flex items-center space-x-3 text-[11px] sm:text-xs">
          <a
            href="#main-content"
            className="hidden sm:inline-block text-slate-300 hover:text-white transition-colors"
          >
            {topBar.skipToContentText}
          </a>
          <span className="hidden sm:inline text-slate-500">|</span>

          {/* Font Resizing Controls */}
          <div className="flex items-center space-x-1.5 text-slate-300">
            {topBar.fontSizes.map((size) => (
              <button
                key={size}
                type="button"
                className="px-1 hover:text-white font-medium hover:underline transition-colors focus:outline-none"
                title={`Text size ${size}`}
              >
                {size}
              </button>
            ))}
          </div>
          <span className="text-slate-500">|</span>

          {/* Language Selector Dropdown */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setIsLangOpen(!isLangOpen)}
              className="flex items-center space-x-1.5 text-slate-200 hover:text-white transition-colors focus:outline-none"
              aria-expanded={isLangOpen}
            >
              <GlobeGovIcon className="w-3.5 h-3.5 text-slate-300" />
              <span>{selectedLang}</span>
              <span className="text-[9px] text-slate-400">▼</span>
            </button>

            {isLangOpen && (
              <div className="absolute right-0 mt-1 w-36 bg-white text-slate-800 rounded-md shadow-lg py-1 border border-slate-200 z-50 text-xs">
                {topBar.languages.map((lang) => (
                  <button
                    key={lang}
                    type="button"
                    onClick={() => {
                      setSelectedLang(lang.split(' ')[0]);
                      setIsLangOpen(false);
                    }}
                    className={`w-full text-left px-3 py-1.5 hover:bg-slate-100 transition-colors ${
                      selectedLang === lang.split(' ')[0] ? 'font-bold text-blue-900 bg-blue-50/60' : ''
                    }`}
                  >
                    {lang}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
