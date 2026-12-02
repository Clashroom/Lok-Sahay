import type { Transition } from 'motion/react';

/** Primary expo-out curve tuned for civic reveals and masked headline entrances. */
export const CIVIC_EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];

/** Shared tactile spring curve for interactive tabs, accordions, and beam indicators. */
export const CIVIC_SPRING: Transition = {
  type: 'spring',
  damping: 26,
  stiffness: 240,
};

/** Playful bouncier spring transition for process step switching. */
export const CIVIC_BOUNCY_SPRING: Transition = {
  type: 'spring',
  stiffness: 360,
  damping: 18,
  mass: 0.85,
};

/** One-shot scroll reveal viewport settings (never replays awkwardly on upward scroll). */
export const CIVIC_VIEWPORT = {
  once: true,
  amount: 0.2,
} as const;
