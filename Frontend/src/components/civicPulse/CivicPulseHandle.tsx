import { forwardRef } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { ChevronLeftIcon } from '@heroicons/react/24/outline';
import { CIVIC_EASE } from '../../lib/motion';

export interface CivicPulseHandleProps {
  open: boolean;
  onClick: () => void;
  ariaLabel: string;
}

/**
 * Collapsed right-edge trigger matching Reference 1:
 * White left-pointing trapezoidal/pentagonal tab with a crisp 2px saffron outline
 * along top, left tapered edge, and bottom. The SVG extends past the right edge
 * (clipped flush by the hero container) so hovering leftward never exposes a gap.
 */
const CivicPulseHandle = forwardRef<HTMLButtonElement, CivicPulseHandleProps>(
  function CivicPulseHandle({ open, onClick, ariaLabel }, ref) {
    const prefersReduced = useReducedMotion();

    return (
      <motion.button
        ref={ref}
        type="button"
        onClick={onClick}
        aria-label={ariaLabel}
        aria-expanded={open}
        aria-controls="civic-pulse-drawer"
        initial={false}
        whileHover={prefersReduced ? undefined : { x: -6 }}
        whileTap={prefersReduced ? undefined : { x: -3 }}
        transition={{ duration: 0.2, ease: CIVIC_EASE }}
        className="group absolute right-0 bottom-3 sm:bottom-auto sm:top-1/2 sm:-translate-y-1/2 z-20 w-[44px] h-[52px] sm:w-[54px] sm:h-[188px] lg:w-[58px] lg:h-[204px] flex items-center justify-center focus:outline-none focus-visible:outline-none cursor-pointer overflow-visible"
        style={{ touchAction: 'manipulation' }}
      >
        {/* Extend right edge by 16px so hover shift leftward stays seamlessly flush */}
        <svg
          aria-hidden="true"
          viewBox="0 0 74 204"
          preserveAspectRatio="none"
          className="absolute inset-y-0 left-0 w-[calc(100%+16px)] h-full pointer-events-none"
        >
          <polygon
            points="12,1 74,1 74,203 12,203 1.5,102"
            className="fill-white group-hover:fill-[#FFF7ED] transition-colors duration-200"
          />
          <polyline
            points="74,1 12,1 1.5,102 12,203 74,203"
            fill="none"
            strokeWidth="2.2"
            strokeLinejoin="miter"
            vectorEffect="non-scaling-stroke"
            className="stroke-[#EA580C] group-focus-visible:stroke-[#0B2545] transition-colors duration-150"
          />
        </svg>

        <ChevronLeftIcon
          aria-hidden="true"
          className="relative z-10 w-6 h-6 sm:w-7 sm:h-7 text-[#EA580C] group-focus-visible:text-[#0B2545] translate-x-0.5 transition-transform duration-200 group-hover:-translate-x-0.5"
          strokeWidth={2.2}
        />
      </motion.button>
    );
  },
);

export default CivicPulseHandle;
