import { useRef } from 'react';
import { Link } from 'react-router-dom';
import { Globe2, ShieldCheck } from 'lucide-react';
import { motion, useReducedMotion, useScroll, useTransform } from 'motion/react';
import {
  PencilEditGovIcon,
  SearchGovIcon,
  ChevronRightGovIcon,
} from '../icons/GovIcons';
import { useApp } from '../../context/AppContext';
import { LANDING_ROUTES } from '../../config/landingConfig';
import { CIVIC_EASE } from '../../lib/motion';
import CivicPulse from '../civicPulse/CivicPulse';
import heroBgFull from '../../assets/hero.webp';

export default function HeroSection() {
  const { t, language } = useApp();
  const { hero } = t;
  const sectionRef = useRef<HTMLElement>(null);
  const prefersReduced = useReducedMotion();

  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ['start start', 'end start'],
  });
  const bgY = useTransform(scrollYProgress, [0, 1], ['0%', '6%']);

  return (
    <section
      ref={sectionRef}
      className="relative overflow-clip w-full flex-1 min-h-[300px] sm:min-h-[440px] lg:min-h-[505px] border-b-4 border-[#C2410C] flex items-center bg-white"
    >
      {/* Subtle architectural photo settle on mount + <6% scroll depth drift (desktop only) */}
      <motion.div
        aria-hidden="true"
        initial={prefersReduced ? false : { scale: 1.06, opacity: 0.92 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ duration: 1.05, ease: CIVIC_EASE }}
        style={prefersReduced ? { backgroundImage: `url(${heroBgFull})` } : { backgroundImage: `url(${heroBgFull})`, y: bgY }}
        className="hidden lg:block absolute -top-4 -bottom-6 inset-x-0 bg-no-repeat bg-center lg:bg-center bg-cover pointer-events-none will-change-transform"
      />

      {/* Mobile-only top-to-bottom white to very light orange gradient replacing the hero image */}
      <div
        className="lg:hidden absolute inset-0 bg-gradient-to-b from-white via-[#FFF8F3] to-[#FFE8D6] pointer-events-none"
        aria-hidden="true"
      />

      {/* Desktop white tint covering the left half (0%–50%) behind hero text, fading cleanly before the subjects */}
      <div
        className="hidden lg:block absolute inset-0 pointer-events-none"
        style={{
          background:
            'linear-gradient(to right, rgba(255,255,255,0.9) 0%, rgba(255,255,255,0.75) 38%, rgba(255,255,255,0.35) 50%, rgba(255,255,255,0) 56%)',
        }}
        aria-hidden="true"
      />

      {/* Content Container spanning fluid width */}
      <div className="w-full px-4 sm:px-6 lg:px-10 xl:px-12 py-7 sm:py-9 lg:py-10 relative z-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-6 items-center">
          {/* Left Column: Masked Civic Headline Reveal & Tactile Call-to-Actions */}
          <div className="lg:col-span-7 xl:col-span-6 pt-1 pb-2 sm:pb-3">
            <h1 className="text-[28px] sm:text-4xl lg:text-[44px] xl:text-[48px] font-extrabold tracking-tight leading-[1.18] drop-shadow-[0_1px_1px_rgba(255,255,255,0.9)]">
              <span className="inline-block overflow-hidden align-bottom pb-1 -mb-1">
                <motion.span
                  className="inline-block text-[#0B2545]"
                  initial={prefersReduced ? false : { y: '100%', opacity: 0 }}
                  animate={{ y: '0%', opacity: 1 }}
                  transition={{ duration: 0.55, ease: CIVIC_EASE, delay: 0.04 }}
                >
                  {hero.headlinePrefix}
                </motion.span>
              </span>{' '}
              <span className="inline-block overflow-hidden align-bottom pb-1 -mb-1">
                <motion.span
                  className="inline-block text-[#C2410C]"
                  initial={prefersReduced ? false : { y: '100%', opacity: 0 }}
                  animate={{ y: '0%', opacity: 1 }}
                  transition={{ duration: 0.6, ease: CIVIC_EASE, delay: 0.1 }}
                >
                  {hero.headlineHighlight}
                </motion.span>
              </span>
            </h1>

            <motion.p
              className="mt-3.5 sm:mt-4 text-sm sm:text-base text-slate-800 max-w-lg leading-relaxed font-medium"
              initial={prefersReduced ? false : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, ease: CIVIC_EASE, delay: 0.15 }}
            >
              {hero.subtitle}
            </motion.p>

            {/* CTA Buttons */}
            <motion.div
              className="mt-5 sm:mt-6 flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-3 sm:gap-4"
              initial={prefersReduced ? false : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, ease: CIVIC_EASE, delay: 0.2 }}
            >
              <Link
                to={LANDING_ROUTES.intake}
                className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 px-5 sm:px-6 py-2.5 sm:py-3 rounded-[12px] bg-[#0B2545] hover:bg-[#C2410C] text-white font-semibold text-sm shadow-md transition-[background-color,box-shadow,transform] duration-[260ms] ease-in-out"
              >
                <PencilEditGovIcon className="w-4 h-4 text-white shrink-0" />
                <span>{hero.primaryCta}</span>
                <ChevronRightGovIcon className="w-3.5 h-3.5 text-white shrink-0" />
              </Link>

              <Link
                to={LANDING_ROUTES.tracker}
                className="group w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 px-5 sm:px-6 py-2.5 sm:py-3 rounded-[12px] bg-white border-[1.5px] border-[#0B2545] hover:border-[#C2410C] hover:bg-orange-50/40 text-[#0B2545] font-semibold text-sm shadow-xs active:scale-[0.98] transition-[border-color,background-color,transform] duration-[260ms] ease-in-out"
              >
                <SearchGovIcon className="w-4 h-4 text-[#0B2545] group-hover:text-[#C2410C] shrink-0 transition-colors duration-[260ms] ease-in-out" />
                <span>{hero.secondaryCta}</span>
              </Link>
            </motion.div>

            {/* User-Friendly Civic Assurance Strip */}
            <motion.div
              className="mt-5 pt-3.5 border-t border-slate-200/80 max-w-md flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-medium text-slate-700"
              initial={prefersReduced ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, ease: CIVIC_EASE, delay: 0.28 }}
            >
              <span className="inline-flex items-center gap-1.5">
                <Globe2 className="w-3.5 h-3.5 text-[#C2410C] shrink-0" aria-hidden="true" />
                <span>English • हिन्दी • मराठी</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-[#047857] shrink-0" aria-hidden="true" />
                <span>
                  {language === 'hi'
                    ? 'नागरिक-सत्यापित समाधान'
                    : language === 'mr'
                      ? 'नागरिक-पडताळणी केलेले निराकरण'
                      : 'Citizen-Verified Closure'}
                </span>
              </span>
            </motion.div>
          </div>

          {/* Right Column: Transparent placeholder reserving space for Parliament, Flag & Ribbon */}
          <div className="hidden lg:block lg:col-span-5 xl:col-span-6 pointer-events-none" aria-hidden="true" />
        </div>
      </div>

      {/* Collapsible right-aligned Civic Alerts & Hotspots panel (homepage hero only) */}
      <CivicPulse />
    </section>
  );
}
