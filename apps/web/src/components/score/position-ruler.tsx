import { cn } from '@/lib/utils';

/**
 * A value as a *position* on a graduated rule — never a filled progress
 * bar (docs/design.md). `value` and `reference` are 0–1 along the rule;
 * the reference (e.g. the corpus mean C) is an open tick, the value a
 * solid marker in the series color.
 */
export function PositionRuler({
  value,
  reference,
  series,
  className,
}: {
  value: number;
  reference?: number;
  series: 1 | 2 | 3;
  className?: string;
}) {
  const pct = (v: number) => `${Math.min(1, Math.max(0, v)) * 100}%`;
  const color = { 1: 'bg-series-1', 2: 'bg-series-2', 3: 'bg-series-3' }[series];

  return (
    <div className={cn('relative h-5', className)} aria-hidden>
      <div className="absolute inset-x-0 top-1/2 h-px bg-chart-axis" />
      {[0, 0.25, 0.5, 0.75, 1].map((tick) => (
        <div
          key={tick}
          className="absolute top-1/2 h-2 w-px -translate-y-1/2 bg-chart-axis"
          style={{ left: pct(tick) }}
        />
      ))}
      {reference !== undefined && (
        <div
          className="absolute top-0 h-full w-px bg-foreground/60"
          style={{ left: pct(reference) }}
        />
      )}
      <div
        className={cn('absolute top-1/2 h-4 w-0.5 -translate-x-1/2 -translate-y-1/2 rounded-full', color)}
        style={{ left: pct(value) }}
      />
      <div
        className={cn(
          'absolute top-1/2 size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-card',
          color,
        )}
        style={{ left: pct(value) }}
      />
    </div>
  );
}
