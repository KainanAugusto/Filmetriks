'use client';

import { motion, useReducedMotion } from 'motion/react';
import type { Locale } from 'shared';

import { useElementWidth } from '@/hooks/use-element-width';
import { formatDecimal } from '@/lib/format';

interface Bin {
  from: number;
  to: number;
  count: number;
}

const PAD = { top: 28, right: 12, bottom: 34, left: 12 };
const X_MIN = 3;
const X_MAX = 9.5;

/**
 * The home's signature curve (docs/design.md, "a leitura"): how every
 * eligible film is rated, drawn from the reference's histogram as the API
 * sends it, with `C` marked — the value every score is pulled toward.
 * Bins are densities (count per point of rating), so the 0.1-wide bins in
 * the middle and the wider ones at the tails sit on the same scale.
 */
export function RatingDistribution({
  bins,
  mean,
  marks = [],
  locale,
  meanLabel,
  axisLabel,
}: {
  bins: Bin[];
  mean: number;
  marks?: Array<{ id: number; title: string; value: number }>;
  locale: Locale;
  meanLabel: string;
  axisLabel: string;
}) {
  const reduceMotion = useReducedMotion();
  const [frameRef, W] = useElementWidth<HTMLDivElement>(1000);
  const H = W < 640 ? 200 : 280;
  const visible = bins.filter((b) => b.to > X_MIN && b.from < X_MAX && b.count > 0);
  const density = visible.map((b) => b.count / Math.max(b.to - b.from, 1e-6));
  const maxDensity = Math.max(...density, 1);

  const x = (v: number) =>
    PAD.left + ((Math.min(Math.max(v, X_MIN), X_MAX) - X_MIN) / (X_MAX - X_MIN)) * (W - PAD.left - PAD.right);
  const y = (d: number) => H - PAD.bottom - (d / maxDensity) * (H - PAD.top - PAD.bottom);
  const baseline = H - PAD.bottom;

  // A step outline: flat across each bin, vertical between bins.
  let line = `M ${x(visible[0]?.from ?? X_MIN)} ${baseline}`;
  visible.forEach((b, i) => {
    line += ` L ${x(b.from)} ${y(density[i]!)} L ${x(b.to)} ${y(density[i]!)}`;
  });
  line += ` L ${x(visible.at(-1)?.to ?? X_MAX)} ${baseline}`;

  const ticks = [3, 4, 5, 6, 7, 8, 9];
  const draw = reduceMotion ? undefined : { pathLength: [0, 1] };

  return (
    <div ref={frameRef} className="w-full">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="block h-auto w-full overflow-visible"
        role="img"
        aria-label={axisLabel}
      >
        {ticks.map((t) => (
          <g key={t}>
            <line
              x1={x(t)}
              x2={x(t)}
              y1={PAD.top}
              y2={baseline}
              className="stroke-chart-grid"
              strokeWidth={1}
            />
            <text
              x={x(t)}
              y={H - 10}
              textAnchor="middle"
              className="fill-muted-foreground font-mono text-[12px]"
            >
              {formatDecimal(t, locale, 0)}
            </text>
          </g>
        ))}
        <line
          x1={PAD.left}
          x2={W - PAD.right}
          y1={baseline}
          y2={baseline}
          className="stroke-chart-axis"
          strokeWidth={1}
        />

        <motion.path
          d={`${line} Z`}
          className="fill-series-1/12"
          initial={reduceMotion ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 1.2, delay: 0.6 }}
        />
        <motion.path
          d={line}
          fill="none"
          className="stroke-series-1"
          strokeWidth={2}
          strokeLinejoin="round"
          initial={reduceMotion ? false : { pathLength: 0 }}
          animate={draw ? { pathLength: 1 } : undefined}
          transition={{ duration: 1.6, ease: [0.22, 1, 0.36, 1] }}
        />

        {marks.map((mark) => (
          <g key={mark.id}>
            <title>{`${mark.title} — ${formatDecimal(mark.value, locale)}`}</title>
            <line
              x1={x(mark.value)}
              x2={x(mark.value)}
              y1={PAD.top - 14}
              y2={PAD.top - 2}
              className="stroke-tungsten"
              strokeWidth={2}
              strokeLinecap="round"
            />
          </g>
        ))}

        <line
          x1={x(mean)}
          x2={x(mean)}
          y1={PAD.top - 6}
          y2={baseline}
          className="stroke-foreground"
          strokeWidth={1.5}
          strokeDasharray="0"
        />
        <text x={x(mean) + 8} y={PAD.top + 10} className="fill-foreground font-mono text-[13px] font-medium">
          {meanLabel}
        </text>
      </svg>
    </div>
  );
}
