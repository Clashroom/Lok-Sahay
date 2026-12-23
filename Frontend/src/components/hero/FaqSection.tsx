import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronDownIcon } from '@heroicons/react/24/outline';
import { useApp } from '../../context/AppContext';
import { LANDING_ROUTES } from '../../config/landingConfig';
import { HelpCircleGovIcon, PencilEditGovIcon, SearchGovIcon } from '../icons/GovIcons';

export default function FaqSection() {
  const { t } = useApp();
  const [openIdx, setOpenIdx] = useState<number | null>(null);

  return (
    <section
      id="faqs"
      aria-labelledby="landing-faqs-heading"
      className="scroll-mt-24 w-full bg-slate-50/70 border-t border-slate-200/80 px-4 sm:px-6 lg:px-10 xl:px-12 py-10 sm:py-12 shrink-0"
    >
      <div className="max-w-4xl mx-auto">
        {/* Section Header */}
        <div className="text-center mb-7 sm:mb-9">
          <div className="flex items-center justify-center">
            <div className="hidden sm:block h-[1px] bg-slate-300 w-24 rounded-full shrink-0" />
            <div className="sm:mx-5 flex flex-col sm:flex-row items-center gap-1.5 sm:gap-2.5 text-center">
              <HelpCircleGovIcon className="w-6 h-6 text-[#C2410C] shrink-0" />
              <h2
                id="landing-faqs-heading"
                className="text-xl sm:text-3xl font-bold tracking-tight text-[#0B2545] text-balance"
              >
                {t.modals.faqs.title}
              </h2>
            </div>
            <div className="hidden sm:block h-[1px] bg-slate-300 w-24 rounded-full shrink-0" />
          </div>
          <p className="mt-2.5 text-xs sm:text-sm text-slate-600 max-w-2xl mx-auto">
            {t.modals.faqs.subtitle}
          </p>
        </div>

        {/* Single-Phase Smooth Accordion (Closed by Default, Zero Layout/Ring Shift) */}
        <div className="space-y-3">
          {t.modals.faqs.items.map((item, idx) => {
            const isOpen = openIdx === idx;
            const panelId = `landing-faq-panel-${idx}`;
            const buttonId = `landing-faq-button-${idx}`;

            return (
              <div
                key={idx}
                className={`rounded-2xl bg-white border transition-colors duration-200 overflow-hidden ${
                  isOpen
                    ? 'border-[#C2410C]/70 shadow-sm'
                    : 'border-slate-200/90 shadow-[0_2px_8px_rgba(0,0,0,0.02)] hover:border-slate-300'
                }`}
              >
                <button
                  id={buttonId}
                  type="button"
                  onClick={() => setOpenIdx(isOpen ? null : idx)}
                  aria-expanded={isOpen}
                  aria-controls={panelId}
                  className="w-full min-h-[44px] px-4 py-3.5 sm:px-6 sm:py-4 text-left flex items-center justify-between gap-3 sm:gap-4 hover:bg-slate-50/70 transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0B2545]/40"
                >
                  <span
                    className={`text-sm lg:text-[15px] font-bold leading-snug transition-colors duration-200 ${
                      isOpen ? 'text-[#C2410C]' : 'text-[#0B2545]'
                    }`}
                  >
                    {item.q}
                  </span>
                  <span
                    className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 transition-colors duration-200 ${
                      isOpen ? 'bg-orange-50 text-[#C2410C]' : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    <ChevronDownIcon
                      className={`w-4 h-4 transition-transform duration-200 ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </span>
                </button>

                <div
                  id={panelId}
                  role="region"
                  aria-labelledby={buttonId}
                  aria-hidden={!isOpen}
                  onClick={() => {
                    if (isOpen) setOpenIdx(null);
                  }}
                  className={`grid transition-[grid-template-rows,opacity] duration-250 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                    isOpen ? 'grid-rows-[1fr] opacity-100 cursor-pointer' : 'grid-rows-[0fr] opacity-0'
                  }`}
                >
                  <div className="overflow-hidden">
                    <div className="px-4 sm:px-6 pb-4 pt-2.5 text-xs sm:text-sm text-slate-700 leading-relaxed border-t border-slate-100 bg-white">
                      {item.a}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Clean Bottom Action Bar — Static buttons */}
        <div className="mt-7 sm:mt-8 flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center justify-center gap-3 sm:gap-4">
          <Link
            to={LANDING_ROUTES.intake}
            className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center space-x-2 px-5 sm:px-6 py-2.5 rounded-xl bg-[#0B2545] hover:bg-[#C2410C] text-white font-semibold text-sm shadow-sm transition-[background-color,box-shadow,transform] duration-[260ms] ease-in-out"
          >
            <PencilEditGovIcon className="w-4 h-4 text-white shrink-0" />
            <span>{t.hero.primaryCta}</span>
          </Link>

          <Link
            to={LANDING_ROUTES.tracker}
            className="group w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center space-x-2 px-5 sm:px-6 py-2.5 rounded-xl bg-white border-[1.5px] border-[#0B2545] hover:border-[#C2410C] hover:bg-orange-50/40 text-[#0B2545] font-semibold text-sm transition-[border-color,background-color,color,transform] duration-[260ms] ease-in-out"
          >
            <SearchGovIcon className="w-4 h-4 text-[#0B2545] group-hover:text-[#C2410C] shrink-0 transition-colors duration-[260ms] ease-in-out" />
            <span>{t.hero.secondaryCta}</span>
          </Link>
        </div>
      </div>
    </section>
  );
}
