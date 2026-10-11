import type { ReactNode } from 'react';

import { cn } from '@/lib/utils';

export type BarListRow = {
  key: string | number;
  label: ReactNode;
  /** Bar length, 0–1 of the track. null = no bar (e.g. a sample too small to state a share). */
  fraction: number | null;
  /** The value, already formatted — printed at the end of the bar. */
  value: string;
  /** A second, quieter line under the label. */
  note?: string;
  /** Native tooltip with the full numbers behind the bar. */
  title?: string;
};

/**
 * A ranked list of horizontal bars — HTML, not SVG, so labels wrap and the
 * rows reflow on a phone. Marks follow the dataviz spec: thin bars on a
 * recessive track, 4px rounded data-end, square at the baseline, one hue.
 */
export function BarList({
  rows,
  ticks,
  tone = 'series-1',
  className,
}: {
  rows: BarListRow[];
  /** Axis labels spread evenly over the track (e.g. 0%…100%), shown from `sm` up. */
  ticks?: string[];
  tone?: 'series-1' | 'series-2' | 'tungsten';
  className?: string;
}) {
  const fill = { 'series-1': 'bg-series-1', 'series-2': 'bg-series-2', tungsten: 'bg-tungsten' }[tone];
  const grid = 'grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 sm:grid-cols-[11rem_minmax(0,1fr)_6rem]';

  return (
    <div className={className}>
      {ticks && (
        <div aria-hidden className={cn(grid, 'mb-2 hidden sm:grid')}>
          <span />
          <div className="relative h-4">
            {ticks.map((tick, i) => (
              <span
                key={tick}
                className="absolute top-0 -translate-x-1/2 font-mono text-[0.6875rem] text-muted-foreground tabular first:translate-x-0 last:-translate-x-full"
                style={{ left: `${(i / (ticks.length - 1)) * 100}%` }}
              >
                {tick}
              </span>
            ))}
          </div>
          <span />
        </div>
      )}
      <ol className="space-y-3">
        {rows.map((row) => (
          <li key={row.key} className={cn(grid, 'gap-y-1.5')} title={row.title}>
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">{row.label}</p>
              {row.note && <p className="truncate text-xs text-muted-foreground">{row.note}</p>}
            </div>
            <div className="relative col-span-2 row-start-2 h-2.5 bg-muted sm:col-span-1 sm:col-start-2 sm:row-start-1">
              {ticks && (
                <div aria-hidden className="pointer-events-none absolute inset-0 hidden sm:block">
                  {ticks.slice(1, -1).map((tick, i) => (
                    <span
                      key={tick}
                      className="absolute inset-y-0 w-px bg-background/70"
                      style={{ left: `${((i + 1) / (ticks.length - 1)) * 100}%` }}
                    />
                  ))}
                </div>
              )}
              {row.fraction !== null && (
                <div
                  className={cn('h-full rounded-r-[4px]', fill)}
                  style={{ width: `${Math.max(row.fraction * 100, row.fraction > 0 ? 0.6 : 0)}%` }}
                />
              )}
            </div>
            <span className="text-right font-mono text-sm tabular">{row.value}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}
