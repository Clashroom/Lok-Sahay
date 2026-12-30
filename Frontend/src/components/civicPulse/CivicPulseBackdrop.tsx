import { motion, useReducedMotion } from 'motion/react';
import { CIVIC_EASE } from '../../lib/motion';

export interface CivicPulseBackdropProps {
  onClick: () => void;
}

/**
 * Full-viewport brightness-preserving blur backdrop.
 * Blurs TopGovBar, MainNavbar, HeroSection, and all underlying page content
 * without darkening or dimming the homepage.
 */
export default function CivicPulseBackdrop({ onClick }: CivicPulseBackdropProps) {
  const prefersReduced = useReducedMotion();

  return (
    <motion.div
      aria-hidden="true"
      onClick={onClick}
      initial={prefersReduced ? false : { opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={prefersReduced ? undefined : { opacity: 0 }}
      transition={{ duration: prefersReduced ? 0 : 0.3, ease: CIVIC_EASE }}
      className="fixed inset-0 z-[75]"
      style={{
        backdropFilter: 'blur(10px)',
        WebkitBackdropFilter: 'blur(10px)',
        backgroundColor: 'rgba(255, 255, 255, 0.06)',
      }}
    />
  );
}
