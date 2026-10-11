'use client';

import { motion, useReducedMotion, useScroll, useSpring } from 'motion/react';

/**
 * Reading-progress bar for the score breakdown — real information (how far
 * into the calculation the reader is), not decoration, so it always renders
 * even under `prefers-reduced-motion`. Only the spring easing is skipped in
 * that case: the bar still moves, just 1:1 with scroll instead of trailing
 * behind it.
 */
export function ScrollProgressBar() {
  const prefersReducedMotion = useReducedMotion();
  const { scrollYProgress } = useScroll();
  const smoothed = useSpring(scrollYProgress, { stiffness: 200, damping: 40 });

  return (
    <motion.div
      className="fixed inset-x-0 top-0 z-50 h-1 origin-left bg-foreground"
      style={{ scaleX: prefersReducedMotion ? scrollYProgress : smoothed }}
    />
  );
}
