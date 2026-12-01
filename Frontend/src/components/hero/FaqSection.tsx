import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronDownIcon } from '@heroicons/react/24/outline';
import { useApp } from '../../context/AppContext';
import { LANDING_ROUTES } from '../../config/landingConfig';
import { HelpCircleGovIcon, PencilEditGovIcon, PhoneCallGovIcon } from '../icons/GovIcons';

export default function FaqSection() {
  const { t, openModal } = useApp();
  const [openIdx, setOpenIdx] = useState<number | null>(0);

  return (
    <section
      id="faqs"
      aria-labelledby="landing-faqs-heading"
      className="scroll-mt-24 w-full bg-slate-50/70 border-t border-slate-200/80 px-4 sm:px-6 lg:px-10 xl:px-12 py-8 sm:py-10 lg:py-12 shrink-0"
    >
      <div className="max-w-4xl mx-auto">
        {/* Section Header with Clean Divider Lines (matching KeyFeaturesSection) */}
        <div className="text-center mb-6 sm:mb-8">
          <div className="flex items-center justify-center">
            <div className="h-[1px] bg-slate-300 w-14 sm:w-28 md:w-36 rounded-full" />
            <div className="mx-3.5 sm:mx-4 flex items-center gap-2">
              <HelpCircleGovIcon className="w-5 h-5 text-[#C2410C] shrink-0" />
              <h2
                id="landing-faqs-heading"
                className="text-base sm:text-lg font-extrabold tracking-tight text-[#0B2545]"
              >
                {t.modals.faqs.title}
              </h2>
            </div>
            <div className="h-[1px] bg-slate-300 w-14 sm:w-28 md:w-36 rounded-full" />
          </div>
          <p className="mt-2 text-xs sm:text-sm text-slate-600 max-w-2xl mx-auto">
            {t.modals.faqs.subtitle}
          </p>
        </div>

        {/* Interactive Accordion Cards */}
        <div className="space-y-3">
          {t.modals.faqs.items.map((item, idx) => {
            const isOpen = openIdx === idx;
            const panelId = `landing-faq-panel-${idx}`;
            const buttonId = `landing-faq-button-${idx}`;

            return (
              <div
                key={idx}
                className={`rounded-xl sm:rounded-2xl bg-white border transition-all duration-200 overflow-hidden ${
                  isOpen
                    ? 'border-[#C2410C]/60 shadow-sm ring-1 ring-[#C2410C]/15'
                    : 'border-slate-200/90 shadow-[0_2px_8px_rgba(0,0,0,0.02)] hover:border-slate-300'
                }`}
              >
                <button
                  id={buttonId}
                  type="button"
                  onClick={() => setOpenIdx(isOpen ? null : idx)}
                  aria-expanded={isOpen}
                  aria-controls={panelId}
                  className="w-full min-h-[44px] px-4 sm:px-6 py-4 text-left flex items-center justify-between gap-4 hover:bg-slate-50/70 transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0B2545]/40"
                >
                  <span
                    className={`text-sm lg:text-[15px] font-bold leading-snug ${
                      isOpen ? 'text-[#C2410C]' : 'text-[#0B2545]'
                    }`}
                  >
                    {item.q}
                  </span>
                  <span
                    className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 transition-colors ${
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

                {isOpen && (
                  <div
                    id={panelId}
                    role="region"
                    aria-labelledby={buttonId}
                    className="px-4 sm:px-6 pb-4 pt-2.5 text-xs sm:text-sm text-slate-700 leading-relaxed border-t border-slate-100 bg-white"
                  >
                    {item.a}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Clean Bottom Action Bar */}
        <div className="mt-6 sm:mt-8 flex flex-wrap items-center justify-center gap-3 sm:gap-4">
          <Link
            to={LANDING_ROUTES.intake}
            className="min-h-[44px] inline-flex items-center space-x-2 px-5 sm:px-6 py-2.5 rounded-full bg-[#0B2545] text-white font-semibold text-sm shadow-sm hover:bg-[#16355C] transition-colors"
          >
            <PencilEditGovIcon className="w-4 h-4 text-white shrink-0" />
            <span>{t.hero.primaryCta}</span>
          </Link>

          <button
            type="button"
            onClick={() => openModal('contact')}
            className="min-h-[44px] inline-flex items-center space-x-2 px-5 sm:px-6 py-2.5 rounded-full bg-white border-[1.5px] border-[#0B2545] text-[#0B2545] font-semibold text-sm hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <PhoneCallGovIcon className="w-4 h-4 text-[#0B2545] shrink-0" />
            <span>{t.nav.contactUs}</span>
          </button>
        </div>
      </div>
    </section>
  );
}
