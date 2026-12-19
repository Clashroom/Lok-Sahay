import { Link, useLocation } from 'react-router-dom';
import { motion, useReducedMotion } from 'motion/react';
import {
  DocumentGovIcon,
  SearchGovIcon,
  HandshakeGovIcon,
  ChevronRightGovIcon,
} from '../icons/GovIcons';
import { useApp } from '../../context/AppContext';
import { LANDING_ROUTES } from '../../config/landingConfig';
import { CIVIC_EASE, CIVIC_VIEWPORT } from '../../lib/motion';

export interface KeyFeaturesSectionProps {
  embedded?: boolean;
}

export default function KeyFeaturesSection({ embedded = false }: KeyFeaturesSectionProps) {
  const { pathname } = useLocation();
  const { t, openModal } = useApp();
  const { hero } = t;
  const prefersReduced = useReducedMotion();

  const handleParticipateClick = () => {
    if (pathname === '/') {
      document.getElementById('faqs')?.scrollIntoView({ behavior: 'smooth' });
    } else {
      openModal('faqs');
    }
  };

  const cards = [
    {
      id: 'file-grievance',
      stepNo: '01',
      title: hero.features.file.title,
      description: hero.features.file.description,
      actionLabel: hero.features.file.actionLabel,
      icon: 'document' as const,
      accent: 'from-[#0B2545] to-[#1D4ED8]',
      iconBoxClass: 'bg-[#EAF2FB] group-hover:bg-[#0B2545]',
      iconClass: 'text-[#0B2545] group-hover:text-white',
      hoverTextClass: 'group-hover:text-[#0B2545]',
      to: LANDING_ROUTES.intake,
    },
    {
      id: 'track-complaint',
      stepNo: '02',
      title: hero.features.track.title,
      description: hero.features.track.description,
      actionLabel: hero.features.track.actionLabel,
      icon: 'search' as const,
      accent: 'from-[#C2410C] to-[#EA580C]',
      iconBoxClass: 'bg-orange-50 group-hover:bg-[#C2410C]',
      iconClass: 'text-[#C2410C] group-hover:text-white',
      hoverTextClass: 'group-hover:text-[#C2410C]',
      to: LANDING_ROUTES.tracker,
    },
    {
      id: 'responsive-india',
      stepNo: '03',
      title: hero.features.participate.title,
      description: hero.features.participate.description,
      actionLabel: hero.features.participate.actionLabel,
      icon: 'handshake' as const,
      accent: 'from-[#047857] to-[#10B981]',
      iconBoxClass: 'bg-emerald-50 group-hover:bg-[#047857]',
      iconClass: 'text-[#047857] group-hover:text-white',
      hoverTextClass: 'group-hover:text-[#047857]',
      onClick: handleParticipateClick,
    },
  ];

  const renderIcon = (icon: 'document' | 'search' | 'handshake', iconClass: string) => {
    const cls = `w-5 h-5 sm:w-6 sm:h-6 ${iconClass} transition-colors duration-[260ms] ease-in-out`;
    switch (icon) {
      case 'document':
        return <DocumentGovIcon className={cls} />;
      case 'search':
        return <SearchGovIcon className={cls} />;
      case 'handshake':
        return <HandshakeGovIcon className={cls} />;
    }
  };

  return (
    <section
      className={
        embedded
          ? 'w-full py-2 shrink-0'
          : 'w-full px-4 sm:px-6 lg:px-10 xl:px-12 py-6 sm:py-8 shrink-0 bg-white'
      }
    >
      <div className="max-w-6xl mx-auto w-full">
        {/* Section Header with Animated Divider Lines */}
        <div className="flex items-center justify-center mb-5 sm:mb-6">
          <motion.div
            initial={prefersReduced ? false : { scaleX: 0 }}
            whileInView={{ scaleX: 1 }}
            viewport={CIVIC_VIEWPORT}
            transition={{ duration: 0.6, ease: CIVIC_EASE }}
            className="h-[1px] bg-slate-300 w-6 sm:w-28 md:w-36 rounded-full origin-right shrink-0"
          />
          <motion.h2
            initial={prefersReduced ? false : { y: 6 }}
            whileInView={{ y: 0 }}
            viewport={CIVIC_VIEWPORT}
            transition={{ duration: 0.45, ease: CIVIC_EASE }}
            className="mx-2.5 sm:mx-5 text-xl sm:text-3xl font-bold tracking-tight text-[#0B2545] text-center"
          >
            {hero.keyFeaturesTitle}
          </motion.h2>
          <motion.div
            initial={prefersReduced ? false : { scaleX: 0 }}
            whileInView={{ scaleX: 1 }}
            viewport={CIVIC_VIEWPORT}
            transition={{ duration: 0.6, ease: CIVIC_EASE }}
            className="h-[1px] bg-slate-300 w-6 sm:w-28 md:w-36 rounded-full origin-left shrink-0"
          />
        </div>

        {/* 3 Elevated Civic Feature Cards (Animated post-preloader entrance, crisp tactile hover, zero floating) */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 lg:gap-6">
          {cards.map((card, idx) => {
            const innerContent = (
              <>
                {/* Top Tricolor / Semantic Hairline Bar */}
                <span
                  aria-hidden="true"
                  className={`pointer-events-none absolute top-0 inset-x-0 h-[3px] bg-gradient-to-r ${card.accent} scale-x-0 group-hover:scale-x-100 group-focus-visible:scale-x-100 origin-left transition-transform duration-[260ms] ease-in-out`}
                />

                <div className="flex items-start justify-between gap-3 w-full">
                  <div
                    className={`w-12 h-12 rounded-2xl ${card.iconBoxClass} flex items-center justify-center shrink-0 transition-[background-color,transform] duration-[260ms] ease-in-out group-hover:scale-105`}
                  >
                    {renderIcon(card.icon, card.iconClass)}
                  </div>
                  <span
                    className={`font-mono text-xs font-bold text-slate-400 ${card.hoverTextClass} transition-colors duration-[260ms] ease-in-out tabular-nums`}
                  >
                    {card.stepNo}
                  </span>
                </div>

                <div className="flex-1 min-w-0 space-y-1.5">
                  <h3 className="text-base font-extrabold text-[#0B2545] leading-snug">
                    {card.title}
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                    {card.description}
                  </p>
                </div>

                <div
                  className={`pt-2 border-t border-slate-100 w-full flex items-center justify-between text-xs font-bold text-[#0B2545] ${card.hoverTextClass} transition-colors duration-[260ms] ease-in-out`}
                >
                  <span>{card.actionLabel}</span>
                  <ChevronRightGovIcon className="w-4 h-4 shrink-0 transition-transform duration-[260ms] ease-in-out group-hover:translate-x-1" />
                </div>
              </>
            );

            const sharedClass =
              'group relative overflow-hidden min-h-[184px] h-full bg-white rounded-3xl p-5 sm:p-6 border border-slate-200/90 shadow-[0_2px_14px_rgba(11,37,69,0.04)] hover:shadow-[0_10px_28px_rgba(11,37,69,0.08)] hover:border-slate-300 hover:-translate-y-0.5 active:scale-[0.99] transition-[transform,border-color,box-shadow] duration-[260ms] ease-in-out flex flex-col justify-between gap-4 text-left w-full';

            return (
              <motion.div
                key={card.id}
                initial={prefersReduced ? false : { y: 14 }}
                animate={{ y: 0 }}
                transition={{
                  duration: 0.45,
                  ease: CIVIC_EASE,
                  delay: 0.14 + idx * 0.06,
                }}
              >
                {card.to ? (
                  <Link to={card.to} className={sharedClass}>
                    {innerContent}
                  </Link>
                ) : (
                  <button
                    type="button"
                    onClick={card.onClick}
                    className={`${sharedClass} cursor-pointer`}
                  >
                    {innerContent}
                  </button>
                )}
              </motion.div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
