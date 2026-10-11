import type { Locale } from 'shared';

import { formatScore } from '@/lib/format';

/**
 * The score as a sum: three segments on a 0–100 track, one per component,
 * separated by a 2px surface gap (the dataviz spacer — never a border).
 * Each segment's label sits outside the bar, so nothing is ever clipped.
 */
export function ContributionBar({
  parts,
  locale,
  compact = false,
}: {
  parts: Array<{ key: string; label: string; value: number; series: 1 | 2 | 3 }>;
  locale: Locale;
  compact?: boolean;
}) {
  const color = { 1: 'bg-series-1', 2: 'bg-series-2', 3: 'bg-series-3' } as const;

  return (
    <div>
      <div className={compact ? 'flex h-2 gap-0.5 rounded-full bg-muted' : 'flex h-4 gap-0.5 rounded-md bg-muted'}>
        {parts.map((part) => (
          <div
            key={part.key}
            className={`${color[part.series]} first:rounded-l-[inherit]`}
            style={{ width: `${part.value}%` }}
            title={`${part.label}: ${formatScore(part.value, locale)}`}
          />
        ))}
      </div>
      {!compact && (
        <ul className="mt-3 flex flex-wrap gap-x-6 gap-y-2 text-sm">
          {parts.map((part) => (
            <li key={part.key} className="flex items-center gap-2">
              <span aria-hidden className={`size-2.5 rounded-sm ${color[part.series]}`} />
              <span className="text-muted-foreground">{part.label}</span>
              <span className="font-mono tabular">{formatScore(part.value, locale)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
