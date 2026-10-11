'use client';

import type { CurvePoint, Locale } from 'shared';

import { useElementWidth } from '@/hooks/use-element-width';
import { formatCompact, formatDecimal, formatPercentile } from '@/lib/format';
import { cn } from '@/lib/utils';

const PAD = { top: 20, right: 20, bottom: 36, left: 48 };

/**
 * A percentile drawn as a position on a curve (docs/design.md): the share
 * of eligible films at or below each value, on a log axis, with this film
 * marked where it sits. Points and marker arrive from the API ready to draw.
 */
export function CdfChart({
  points,
  marker,
  series,
  locale,
  labels,
}: {
  points: CurvePoint[];
  marker: CurvePoint;
  series: 2 | 3;
  locale: Locale;
  labels: { title: string; x: string; y: string; marker: string };
}) {
  const [frameRef, W] = useElementWidth<HTMLDivElement>(760);
  const H = W < 560 ? 220 : 240;
  const xs = points.map((p) => Math.log10(Math.max(p.x, 1e-3)));
  const lo = Math.min(...xs);
  const hi = Math.max(...xs, Math.log10(Math.max(marker.x, 1e-3)));
  const x = (v: number) =>
    PAD.left + ((Math.log10(Math.max(v, 1e-3)) - lo) / (hi - lo || 1)) * (W - PAD.left - PAD.right);
  const y = (v: number) => H - PAD.bottom - v * (H - PAD.top - PAD.bottom);
  const path = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${x(p.x).toFixed(1)} ${y(p.y).toFixed(1)}`)
    .join(' ');

  const decades: number[] = [];
  for (let d = Math.ceil(lo); d <= Math.floor(hi); d++) decades.push(10 ** d);
  const stroke = series === 2 ? 'stroke-series-2' : 'stroke-series-3';
  const fill = series === 2 ? 'fill-series-2' : 'fill-series-3';

  return (
    <div ref={frameRef} className="w-full">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="block h-auto w-full overflow-visible"
        role="img"
        aria-label={labels.title}
      >
        {[0, 0.25, 0.5, 0.75, 1].map((v) => (
          <g key={v}>
            <line x1={PAD.left} x2={W - PAD.right} y1={y(v)} y2={y(v)} className="stroke-chart-grid" />
            <text
              x={PAD.left - 8}
              y={y(v) + 4}
              textAnchor="end"
              className="fill-muted-foreground font-mono text-[12px]"
            >
              {`${v * 100}%`}
            </text>
          </g>
        ))}
        {decades.map((d) => (
          <text
            key={d}
            x={x(d)}
            y={H - 14}
            textAnchor="middle"
            className="fill-muted-foreground font-mono text-[12px]"
          >
            {d < 1 ? formatDecimal(d, locale, Math.round(-Math.log10(d))) : formatCompact(d, locale)}
          </text>
        ))}
        <text x={W - PAD.right} y={H - 0} textAnchor="end" className="fill-muted-foreground text-[11px]">
          {labels.x}
        </text>

        <path
          d={path}
          fill="none"
          className={stroke}
          strokeWidth={2}
          strokeLinejoin="round"
          strokeLinecap="round"
        />

        <line
          x1={x(marker.x)}
          x2={x(marker.x)}
          y1={y(marker.y)}
          y2={H - PAD.bottom}
          className={cn(stroke, 'opacity-60')}
          strokeDasharray="0"
        />
        <line
          x1={PAD.left}
          x2={x(marker.x)}
          y1={y(marker.y)}
          y2={y(marker.y)}
          className={cn(stroke, 'opacity-60')}
        />
        <circle cx={x(marker.x)} cy={y(marker.y)} r={6} className={cn(fill, 'stroke-card')} strokeWidth={2} />
        <text
          x={x(marker.x)}
          y={y(marker.y) - 14}
          textAnchor={x(marker.x) > W - 110 ? 'end' : x(marker.x) < 110 ? 'start' : 'middle'}
          className="fill-foreground font-mono text-[13px] font-medium"
        >
          {`${labels.marker} · ${formatPercentile(marker.y, locale)}`}
        </text>
      </svg>
    </div>
  );
}
