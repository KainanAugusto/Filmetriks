'use client';

import type { ReactNode } from 'react';
import { useReducedMotion } from 'motion/react';

import { ScrollExpand } from '@/components/effects/scroll-expand';

/**
 * The movie page's one animated signature (docs/design.md, "Movimento"): the
 * backdrop opens from a framed still to full bleed as the visitor scrolls,
 * and the title card settles over it. Kept short — about one screen of
 * scroll — so the data arrives quickly.
 *
 * Under `prefers-reduced-motion` the expansion is skipped entirely (not
 * just its smoothing), and the scroll track collapses with it, so nobody
 * scrolls through empty space.
 */
export function MovieHero({
  backdropSrc,
  alt,
  title,
  scrollHint,
  children,
}: {
  backdropSrc: string;
  alt: string;
  title: string;
  scrollHint: string;
  children: ReactNode;
}) {
  const prefersReducedMotion = useReducedMotion();

  return (
    <ScrollExpand
      src={backdropSrc}
      alt={alt}
      title={title}
      scrollHint={scrollHint}
      titleClassName="font-cartela italic tracking-[-0.02em]"
      useWindowScroll
      startWidth={70}
      startHeight={64}
      startRadius={14}
      mediaZoom={1.18}
      overlayScrim={0.62}
      enabled={!prefersReducedMotion}
      scrollDistance={prefersReducedMotion ? 0 : 0.85}
      holdDistance={prefersReducedMotion ? 0 : 0.15}
    >
      {children}
    </ScrollExpand>
  );
}
