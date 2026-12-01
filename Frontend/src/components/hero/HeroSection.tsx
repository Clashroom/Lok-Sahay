import { Link } from 'react-router-dom';
import {
  PencilEditGovIcon,
  SearchGovIcon,
  ChevronRightGovIcon,
  GlobeGovIcon,
} from '../icons/GovIcons';
import { useApp } from '../../context/AppContext';
import { LANDING_ROUTES } from '../../config/landingConfig';
import heroBgFull from '../../assets/hero-bg-full.jpg';

export default function HeroSection() {
  const { t } = useApp();
  const { hero } = t;

  return (
    <section
      className="relative overflow-hidden w-full flex-1 min-h-[340px] sm:min-h-[380px] lg:min-h-[410px] border-b border-slate-200/90 flex items-center bg-no-repeat bg-right-bottom lg:bg-[right_bottom] bg-cover"
      style={{
        backgroundImage: `url(${heroBgFull})`,
      }}
    >
      {/* Responsive soft white gradient scrim so text has crisp contrast on mobile (390px), tablet (717px), and desktop */}
      <div
        className="absolute inset-0 bg-gradient-to-b from-white/95 via-white/90 to-white/75 lg:bg-gradient-to-r lg:from-white/95 lg:via-white/85 lg:to-transparent pointer-events-none"
        aria-hidden="true"
      />

      {/* Content Container spanning fluid width */}
      <div className="w-full px-4 sm:px-6 lg:px-10 xl:px-12 py-6 sm:py-8 lg:py-10 relative z-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-6 items-center">
          {/* Left Column: Headlines & Call-to-Actions */}
          <div className="lg:col-span-7 xl:col-span-6 pt-1 pb-2 sm:pb-3">
            <h1 className="text-3xl sm:text-4xl lg:text-[44px] xl:text-[48px] font-extrabold tracking-tight leading-[1.12] drop-shadow-[0_1px_1px_rgba(255,255,255,0.9)]">
              <span className="text-[#0B2545]">{hero.headlinePrefix}</span>
              <span className="text-[#C2410C]">{hero.headlineHighlight}</span>
            </h1>

            <p className="mt-3 sm:mt-3.5 text-sm sm:text-base text-slate-800 max-w-lg leading-relaxed font-medium">
              {hero.subtitle}
            </p>

            {/* CTA Buttons */}
            <div className="mt-5 sm:mt-6 flex flex-wrap items-center gap-3 sm:gap-4">
              <Link
                to={LANDING_ROUTES.intake}
                className="min-h-[44px] inline-flex items-center space-x-2 px-5 sm:px-6 py-2.5 sm:py-3 rounded-full bg-[#0B2545] text-white font-semibold text-sm shadow-md hover:bg-[#16355C] hover:shadow-lg transition-all duration-200 transform hover:-translate-y-0.5"
              >
                <PencilEditGovIcon className="w-4 h-4 text-white shrink-0" />
                <span>{hero.primaryCta}</span>
                <ChevronRightGovIcon className="w-3.5 h-3.5 text-white shrink-0" />
              </Link>

              <Link
                to={LANDING_ROUTES.tracker}
                className="min-h-[44px] inline-flex items-center space-x-2 px-5 sm:px-6 py-2.5 sm:py-3 rounded-full bg-white/95 backdrop-blur-xs border-[1.5px] border-[#0B2545] text-[#0B2545] font-semibold text-sm hover:bg-slate-50 hover:border-[#16355C] transition-all duration-200 shadow-xs"
              >
                <SearchGovIcon className="w-4 h-4 text-[#0B2545] shrink-0" />
                <span>{hero.secondaryCta}</span>
              </Link>
            </div>

            <p className="mt-3.5 inline-flex items-center gap-2 text-xs sm:text-sm font-medium text-slate-700 bg-white/80 px-3 py-1 rounded-full border border-slate-200/80">
              <GlobeGovIcon className="w-4 h-4 text-[#0B2545] shrink-0" />
              <span>{hero.trustLine}</span>
            </p>
          </div>

          {/* Right Column: Transparent placeholder reserving space for Parliament, Flag & Ribbon */}
          <div className="hidden lg:block lg:col-span-5 xl:col-span-6 pointer-events-none" aria-hidden="true" />
        </div>
      </div>
    </section>
  );
}
