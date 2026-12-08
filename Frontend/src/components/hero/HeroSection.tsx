import { useRef } from 'react';
import { Link } from 'react-router-dom';
import { motion, useReducedMotion, useScroll, useTransform } from 'motion/react';
import {
  PencilEditGovIcon,
  SearchGovIcon,
  ChevronRightGovIcon,
} from '../icons/GovIcons';
import StarBorder from '../shared/StarBorder';
import { useApp } from '../../context/AppContext';
import { LANDING_ROUTES } from '../../config/landingConfig';
import { CIVIC_EASE } from '../../lib/motion';
import heroBgFull from '../../assets/hero-bg-full.jpg';

export default function HeroSection() {
  const { t } = useApp();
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
      className="relative overflow-clip w-full flex-1 min-h-[340px] sm:min-h-[380px] lg:min-h-[420px] border-b-4 border-[#C2410C] flex items-center bg-white"
    >
      {/* Subtle architectural photo settle on mount + <6% scroll depth drift */}
      <motion.div
        aria-hidden="true"
        initial={prefersReduced ? false : { scale: 1.06, opacity: 0.92 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ duration: 1.05, ease: CIVIC_EASE }}
        style={prefersReduced ? { backgroundImage: `url(${heroBgFull})` } : { backgroundImage: `url(${heroBgFull})`, y: bgY }}
        className="absolute -top-4 -bottom-6 inset-x-0 bg-no-repeat bg-right-bottom lg:bg-[right_bottom] bg-cover pointer-events-none will-change-transform"
      />

      {/* Responsive soft white gradient scrim so text has crisp contrast while keeping monument silhouettes gently visible */}
      <div
        className="absolute inset-0 bg-gradient-to-b from-white/90 via-white/82 to-white/65 lg:bg-gradient-to-r lg:from-white/85 lg:via-white/68 lg:to-transparent pointer-events-none"
        aria-hidden="true"
      />

      {/* Content Container spanning fluid width */}
      <div className="w-full px-4 sm:px-6 lg:px-10 xl:px-12 py-6 sm:py-8 lg:py-10 relative z-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-6 items-center">
          {/* Left Column: Masked Civic Headline Reveal & Tactile Call-to-Actions */}
          <div className="lg:col-span-7 xl:col-span-6 pt-1 pb-2 sm:pb-3">
            <h1 className="text-3xl sm:text-4xl lg:text-[44px] xl:text-[48px] font-extrabold tracking-tight leading-[1.15] drop-shadow-[0_1px_1px_rgba(255,255,255,0.9)]">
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
              className="mt-5 sm:mt-6 flex flex-wrap items-center gap-3.5 sm:gap-4"
              initial={prefersReduced ? false : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, ease: CIVIC_EASE, delay: 0.2 }}
            >
              <Link
                to={LANDING_ROUTES.intake}
                className="min-h-[44px] inline-flex items-center justify-center gap-2 px-5 sm:px-6 py-2.5 sm:py-3 rounded-[12px] bg-[#0B2545] hover:bg-[#C2410C] text-white font-semibold text-sm shadow-md transition-[background-color,box-shadow,transform] duration-[260ms] ease-in-out"
              >
                <PencilEditGovIcon className="w-4 h-4 text-white shrink-0" />
                <span>{hero.primaryCta}</span>
                <ChevronRightGovIcon className="w-3.5 h-3.5 text-white shrink-0" />
              </Link>

              <StarBorder
                as={Link}
                to={LANDING_ROUTES.tracker}
                theme="light"
                backgroundColor="#ffffff"
                textColor="#0B2545"
                borderColor="rgba(194, 65, 12, 0.28)"
                color="#C2410C"
                trailColor="#EA580C"
                duration={4}
                direction="counterclockwise"
                stars={1}
                trailLength={0.32}
                thickness={1.4}
                radius={12}
                glow={0.75}
                sparkle={false}
                hover="lap"
                clickPulse
                className="group min-h-[44px] px-5 sm:px-6 py-2.5 sm:py-3 font-semibold text-sm shadow-xs hover:bg-orange-50/50 active:scale-[0.98] transition-[background-color,transform] duration-[260ms] ease-in-out"
              >
                <SearchGovIcon className="w-4 h-4 text-[#0B2545] group-hover:text-[#C2410C] shrink-0 transition-[color,transform] duration-[260ms] ease-in-out group-hover:scale-105" />
                <span>{hero.secondaryCta}</span>
              </StarBorder>
            </motion.div>
          </div>

          {/* Right Column: Transparent placeholder reserving space for Parliament, Flag & Ribbon */}
          <div className="hidden lg:block lg:col-span-5 xl:col-span-6 pointer-events-none" aria-hidden="true" />
        </div>
      </div>
    </section>
  );
}
