'use client';

import type { ReactNode } from 'react';
import { motion, useReducedMotion } from 'motion/react';

/**
 * Generic fade+rise reveal as content enters the viewport, staggered by
 * `index`. Under `prefers-reduced-motion`, renders a plain div — motion
 * never touches this render path, not just a detuned version of it.
 */
export function RevealOnScroll({
  children,
  className,
  index = 0,
}: {
  children: ReactNode;
  className?: string;
  index?: number;
}) {
  const prefersReducedMotion = useReducedMotion();

  if (prefersReducedMotion) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y: 16 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      transition={{ delay: Math.min(index * 0.08, 0.4), duration: 0.4 }}
    >
      {children}
    </motion.div>
  );
}
