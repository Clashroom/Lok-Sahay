import { heroConfig } from '../../config/heroConfig';
import { PencilEditGovIcon, SearchGovIcon, ChevronRightGovIcon } from '../icons/GovIcons';
import heroBgFull from '../../assets/hero-bg-full.jpg';

export default function HeroSection() {
  const { hero } = heroConfig;

  return (
    <section 
      className="relative overflow-hidden w-full flex-1 min-h-0 border-b border-slate-200/90 flex items-center bg-no-repeat bg-right-bottom lg:bg-[right_bottom] bg-cover"
      style={{
        backgroundImage: `url(${heroBgFull})`,
      }}
    >
      {/* Content Container spanning fluid width to eliminate side voids */}
      <div className="w-full px-4 sm:px-6 lg:px-10 xl:px-12 py-3 sm:py-4 lg:py-6 relative z-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-6 items-center">
          
          {/* Left Column: Headlines & Call-to-Actions (Over left atmospheric area) */}
          <div className="lg:col-span-7 xl:col-span-6 pt-1 pb-2 sm:pb-3">
            <h1 className="text-3xl sm:text-4xl lg:text-[44px] xl:text-[48px] font-extrabold tracking-tight leading-[1.12]">
              <span className="text-[#16284F]">{hero.headlinePrefix}</span>
              <span className="text-[#EA580C]">{hero.headlineHighlight}</span>
            </h1>

            <p className="mt-2.5 sm:mt-3 text-xs sm:text-sm lg:text-[15px] xl:text-base text-slate-700 max-w-lg leading-relaxed font-normal">
              {hero.subtitle}
            </p>

            {/* CTA Buttons */}
            <div className="mt-4 sm:mt-5 flex flex-wrap items-center gap-3 sm:gap-4">
              <a
                href={hero.primaryCta.href}
                className="inline-flex items-center space-x-2 px-5 sm:px-6 py-2.5 sm:py-3 rounded-full bg-[#0B2545] text-white font-semibold text-xs sm:text-sm shadow-md hover:bg-[#16355C] hover:shadow-lg transition-all duration-200 transform hover:-translate-y-0.5"
              >
                <PencilEditGovIcon className="w-4 h-4 text-white" />
                <span>{hero.primaryCta.text}</span>
                <ChevronRightGovIcon className="w-3.5 h-3.5 text-white" />
              </a>

              <a
                href={hero.secondaryCta.href}
                className="inline-flex items-center space-x-2 px-5 sm:px-6 py-2.5 sm:py-3 rounded-full bg-white/95 backdrop-blur-xs border-[1.5px] border-[#0B2545] text-[#0B2545] font-semibold text-xs sm:text-sm hover:bg-slate-50 hover:border-[#16355C] transition-all duration-200 shadow-xs"
              >
                <SearchGovIcon className="w-4 h-4 text-[#0B2545]" />
                <span>{hero.secondaryCta.text}</span>
              </a>
            </div>
          </div>

          {/* Right Column: Transparent placeholder reserving space for Parliament, Flag & Ribbon */}
          <div className="hidden lg:block lg:col-span-5 xl:col-span-6 pointer-events-none" aria-hidden="true" />

        </div>
      </div>
    </section>
  );
}
