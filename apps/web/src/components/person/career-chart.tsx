'use client';

import { useTranslations } from 'next-intl';
import { useMemo, useRef, useState } from 'react';
import type { Locale, PersonDetail } from 'shared';

import { useElementWidth } from '@/hooks/use-element-width';
import { useRouter } from '@/i18n/navigation';
import { formatScore } from '@/lib/format';
import { cn } from '@/lib/utils';

type Point = PersonDetail['careerPoints'][number];

const PAD = { top: 28, right: 20, bottom: 34, left: 36 };
const HIT_RADIUS = 22;

const ROLE_FILL = { DIRECTOR: 'fill-series-1', CAST: 'fill-series-2' } as const;
const ROLE_SWATCH = { DIRECTOR: 'bg-series-1', CAST: 'bg-series-2' } as const;

/**
 * A career drawn as a field of films: one dot per credit with 50+ votes,
 * release year across, TMDB average up, area following the vote count.
 * The points arrive filtered from the API (`careerPoints`); this only maps
 * them to pixels and adds the hover layer. Clicking a dot opens the film.
 */
export function CareerChart({
  points,
  highlightId,
  locale,
}: {
  points: Point[];
  /** The film to label directly — the API's `bestMovie` for the person's main role. */
  highlightId: number | null;
  locale: Locale;
}) {
  const t = useTranslations('person');
  const tCommon = useTranslations('common');
  const router = useRouter();
  const svgRef = useRef<SVGSVGElement>(null);
  const [frameRef, W] = useElementWidth<HTMLDivElement>(760);
  const H = W < 560 ? 260 : 300;
  const [active, setActive] = useState<number | null>(null);

  const geometry = useMemo(() => {
    const years = points.map((p) => p.year);
    const ratings = points.map((p) => p.voteAverage);
    const votes = points.map((p) => Math.log10(Math.max(p.voteCount, 1)));
    const x0 = Math.min(...years) - 1;
    const x1 = Math.max(...years) + 1;
    const y0 = Math.max(0, Math.floor(Math.min(...ratings) - 0.5));
    const y1 = Math.min(10, Math.ceil(Math.max(...ratings) + 0.3));
    const v0 = Math.min(...votes);
    const v1 = Math.max(...votes);

    const x = (year: number) => PAD.left + ((year - x0) / (x1 - x0 || 1)) * (W - PAD.left - PAD.right);
    const y = (rating: number) =>
      H - PAD.bottom - ((rating - y0) / (y1 - y0 || 1)) * (H - PAD.top - PAD.bottom);
    const r = (voteCount: number) => 4 + 7 * ((Math.log10(Math.max(voteCount, 1)) - v0) / (v1 - v0 || 1));

    const span = x1 - x0;
    const step = span > 60 ? 20 : span > 24 ? (W < 560 ? 20 : 10) : 5;
    const yearTicks: number[] = [];
    for (let year = Math.ceil(x0 / step) * step; year <= x1; year += step) yearTicks.push(year);
    const ratingTicks: number[] = [];
    for (let rating = y0; rating <= y1; rating++) ratingTicks.push(rating);

    // Larger dots first, so small ones stay on top and hoverable.
    const order = points
      .map((point, index) => ({
        point,
        index,
        cx: x(point.year),
        cy: y(point.voteAverage),
        r: r(point.voteCount),
      }))
      .sort((a, b) => b.r - a.r);

    return { order, yearTicks, ratingTicks, x, y };
  }, [points, W, H]);

  const roles = new Set(points.map((p) => p.role));
  const activePoint = active === null ? null : (geometry.order.find((o) => o.index === active) ?? null);
  const bestPoint = geometry.order.find((o) => o.point.id === highlightId) ?? null;

  function nearest(event: React.MouseEvent<SVGSVGElement>) {
    const svg = svgRef.current;
    if (!svg) return null;
    const box = svg.getBoundingClientRect();
    const sx = ((event.clientX - box.left) / box.width) * W;
    const sy = ((event.clientY - box.top) / box.height) * H;
    let found: (typeof geometry.order)[number] | null = null;
    let distance = Infinity;
    for (const candidate of geometry.order) {
      const d = Math.hypot(candidate.cx - sx, candidate.cy - sy) - candidate.r;
      if (d < distance) {
        distance = d;
        found = candidate;
      }
    }
    return found && distance <= HIT_RADIUS ? found : null;
  }

  return (
    <figure>
      <div ref={frameRef} className="relative">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${W} ${H}`}
          className={cn('h-auto w-full touch-pan-y overflow-visible', activePoint && 'cursor-pointer')}
          role="img"
          aria-label={t('career.chartLabel', { count: points.length })}
          onPointerMove={(event) => setActive(nearest(event)?.index ?? null)}
          onPointerLeave={() => setActive(null)}
          onClick={(event) => {
            const hit = nearest(event);
            if (hit) router.push(`/movies/${hit.point.id}`);
          }}
        >
          {geometry.ratingTicks.map((rating) => (
            <g key={rating}>
              <line
                x1={PAD.left}
                x2={W - PAD.right}
                y1={geometry.y(rating)}
                y2={geometry.y(rating)}
                className="stroke-chart-grid"
              />
              <text
                x={PAD.left - 10}
                y={geometry.y(rating) + 4}
                textAnchor="end"
                className="fill-muted-foreground font-mono text-[12px]"
              >
                {rating}
              </text>
            </g>
          ))}
          {geometry.yearTicks.map((year) => (
            <text
              key={year}
              x={geometry.x(year)}
              y={H - 10}
              textAnchor="middle"
              className="fill-muted-foreground font-mono text-[12px]"
            >
              {year}
            </text>
          ))}

          {geometry.order.map(({ point, index, cx, cy, r }) => (
            <circle
              key={`${point.id}-${point.role}`}
              cx={cx}
              cy={cy}
              r={r}
              className={cn(
                ROLE_FILL[point.role],
                'stroke-card transition-opacity',
                active !== null && active !== index ? 'opacity-35' : 'opacity-90',
              )}
              strokeWidth={1.5}
            />
          ))}

          {active === null && bestPoint && (
            <text
              x={bestPoint.cx}
              y={bestPoint.cy - bestPoint.r - 8}
              textAnchor={bestPoint.cx > W - W / 4 ? 'end' : bestPoint.cx < W / 4 ? 'start' : 'middle'}
              className="fill-foreground text-[13px] font-medium"
            >
              {`${bestPoint.point.title} · ${formatScore(bestPoint.point.voteAverage, locale)}`}
            </text>
          )}
          {activePoint && (
            <circle
              cx={activePoint.cx}
              cy={activePoint.cy}
              r={activePoint.r + 3}
              fill="none"
              className="stroke-foreground"
              strokeWidth={1.5}
            />
          )}
        </svg>

        {activePoint && (
          <div
            className="pointer-events-none absolute z-10 w-max max-w-60 rounded-md border border-border bg-popover px-3 py-2 text-xs shadow-lg"
            style={{
              left: `${(activePoint.cx / W) * 100}%`,
              top: `${(activePoint.cy / H) * 100}%`,
              transform: `translate(${activePoint.cx > W * 0.66 ? 'calc(-100% - 14px)' : '14px'}, -50%)`,
            }}
          >
            <p className="font-medium text-popover-foreground">{activePoint.point.title}</p>
            <p className="mt-0.5 text-muted-foreground">
              {activePoint.point.year} ·{' '}
              {activePoint.point.role === 'DIRECTOR' ? t('filmography.director') : t('filmography.actor')}
            </p>
            <p className="mt-1">
              <span className="font-mono tabular">{formatScore(activePoint.point.voteAverage, locale)}</span>
              <span className="text-muted-foreground">
                {' '}
                · {tCommon('votes', { count: activePoint.point.voteCount })}
              </span>
            </p>
          </div>
        )}
      </div>

      <figcaption className="mt-3 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-muted-foreground">
        {roles.size > 1 &&
          (['DIRECTOR', 'CAST'] as const).map((role) => (
            <span key={role} className="inline-flex items-center gap-2">
              <span aria-hidden className={cn('size-2.5 rounded-full', ROLE_SWATCH[role])} />
              {role === 'DIRECTOR' ? t('filmography.director') : t('filmography.actor')}
            </span>
          ))}
        <span>{t('career.sizeNote')}</span>
      </figcaption>
    </figure>
  );
}
