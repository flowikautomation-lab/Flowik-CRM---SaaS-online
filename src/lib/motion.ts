import type { Transition, Variants } from "framer-motion";

/**
 * FLOWIK CRM Onboarding — Centralized Motion Tokens
 *
 * Sober Fintech direction: discrete, purposeful, interruptible motion.
 * Zero neon glows, zero rotations, zero bouncy/confetti effects.
 * All colors, borders, and surfaces remain strictly in TOKENS.md (--crm-*).
 */

export const MOTION_DURATIONS = {
  instant: 0.12,
  fast: 0.2,
  normal: 0.35,
  slow: 0.6,
  reduced: 0.15,
  errorShake: 0.25,
  completionSequenceMax: 1.2,
  pulseLoop: 2.4,
  scanLoop: 2.0,
  shimmerLoop: 1.4,
} as const;

export const MOTION_EASINGS = {
  standard: [0.22, 1, 0.36, 1] as const,
  enter: [0, 0, 0.2, 1] as const,
  exit: [0.4, 0, 1, 1] as const,
} as const;

export const MOTION_SPRINGS = {
  light: { type: "spring", stiffness: 380, damping: 32 } as const satisfies Transition,
  smooth: { type: "spring", stiffness: 220, damping: 28 } as const satisfies Transition,
} as const;

export const MOTION_DISTANCES = {
  offsetSm: 12,
  offsetMd: 18,
  offsetLg: 24,
  scaleFrom: 0.98,
  scaleTo: 1,
  tapScale: 0.98,
  dragScale: 1.02,
  pulseScale: 1.06,
  hoverLiftY: -1,
  shakePx: 4,
  staggerDelay: 0.05,
  maxStaggerItems: 8,
} as const;

export function clampStaggerIndex(index: number): number {
  return Math.min(Math.max(0, Math.floor(index)), MOTION_DISTANCES.maxStaggerItems - 1);
}

export function getStaggerDelay(index: number, reduced = false): number {
  if (reduced) return 0;
  return clampStaggerIndex(index) * MOTION_DISTANCES.staggerDelay;
}

export interface StepSlideCustom {
  direction: 1 | -1;
  reduced?: boolean;
}

export interface ListItemCustom {
  index?: number;
  reduced?: boolean;
}

const fadeUp: Variants = {
  hidden: { opacity: 0, y: 16 },
  visible: {
    opacity: 1,
    y: 0,
    transition: {
      duration: MOTION_DURATIONS.normal,
      ease: MOTION_EASINGS.enter,
    },
  },
  exit: {
    opacity: 0,
    y: -MOTION_DISTANCES.offsetSm,
    transition: {
      duration: MOTION_DURATIONS.fast,
      ease: MOTION_EASINGS.exit,
    },
  },
};

const fadeIn: Variants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      duration: MOTION_DURATIONS.fast,
      ease: MOTION_EASINGS.enter,
    },
  },
  exit: {
    opacity: 0,
    transition: {
      duration: MOTION_DURATIONS.instant,
      ease: MOTION_EASINGS.exit,
    },
  },
};

const reducedFade: Variants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { duration: MOTION_DURATIONS.reduced },
  },
  exit: {
    opacity: 0,
    transition: { duration: MOTION_DURATIONS.reduced },
  },
};

const stagger: Variants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: MOTION_DISTANCES.staggerDelay,
      delayChildren: 0.02,
    },
  },
};

const listItem: Variants = {
  hidden: (custom?: ListItemCustom) =>
    custom?.reduced
      ? { opacity: 0 }
      : { opacity: 0, y: MOTION_DISTANCES.offsetSm },
  visible: (custom?: ListItemCustom) =>
    custom?.reduced
      ? {
          opacity: 1,
          transition: { duration: MOTION_DURATIONS.reduced },
        }
      : {
          opacity: 1,
          y: 0,
          transition: {
            duration: MOTION_DURATIONS.normal,
            ease: MOTION_EASINGS.standard,
            delay: getStaggerDelay(custom?.index ?? 0, false),
          },
        },
  exit: (custom?: ListItemCustom) =>
    custom?.reduced
      ? {
          opacity: 0,
          transition: { duration: MOTION_DURATIONS.reduced },
        }
      : {
          opacity: 0,
          height: 0,
          transition: {
            duration: MOTION_DURATIONS.fast,
            ease: MOTION_EASINGS.exit,
          },
        },
};

const popIn: Variants = {
  hidden: { opacity: 0, scale: MOTION_DISTANCES.scaleFrom },
  visible: {
    opacity: 1,
    scale: MOTION_DISTANCES.scaleTo,
    transition: MOTION_SPRINGS.light,
  },
  exit: {
    opacity: 0,
    scale: MOTION_DISTANCES.scaleFrom,
    transition: {
      duration: MOTION_DURATIONS.instant,
      ease: MOTION_EASINGS.exit,
    },
  },
};

const stepSlide: Variants = {
  initial: (custom?: StepSlideCustom) =>
    custom?.reduced
      ? { opacity: 0 }
      : { opacity: 0, x: (custom?.direction ?? 1) >= 0 ? 20 : -20 },
  animate: (custom?: StepSlideCustom) =>
    custom?.reduced
      ? {
          opacity: 1,
          transition: { duration: MOTION_DURATIONS.reduced },
        }
      : {
          opacity: 1,
          x: 0,
          transition: {
            duration: MOTION_DURATIONS.normal,
            ease: MOTION_EASINGS.standard,
          },
        },
  exit: (custom?: StepSlideCustom) =>
    custom?.reduced
      ? {
          opacity: 0,
          transition: { duration: MOTION_DURATIONS.reduced },
        }
      : {
          opacity: 0,
          x: (custom?.direction ?? 1) >= 0 ? -20 : 20,
          transition: {
            duration: MOTION_DURATIONS.fast,
            ease: MOTION_EASINGS.exit,
          },
        },
};

const errorShake: Variants = {
  idle: { x: 0 },
  shake: {
    x: [
      0,
      -MOTION_DISTANCES.shakePx,
      MOTION_DISTANCES.shakePx,
      -3,
      3,
      0,
    ],
    transition: {
      duration: MOTION_DURATIONS.errorShake,
      ease: MOTION_EASINGS.standard,
    },
  },
};

export const MOTION_VARIANTS = {
  fadeUp,
  fadeIn,
  reducedFade,
  stagger,
  listItem,
  popIn,
  stepSlide,
  errorShake,
} as const;

export const MOTION_TOKENS = {
  durations: MOTION_DURATIONS,
  easings: MOTION_EASINGS,
  springs: MOTION_SPRINGS,
  distances: MOTION_DISTANCES,
  variants: MOTION_VARIANTS,
} as const;

export type MotionDurationKey = keyof typeof MOTION_DURATIONS;
export type MotionEasingKey = keyof typeof MOTION_EASINGS;
export type MotionSpringKey = keyof typeof MOTION_SPRINGS;
export type MotionVariantKey = keyof typeof MOTION_VARIANTS;
