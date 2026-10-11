import worldMap from '@/data/world-map.json';
import { cn } from '@/lib/utils';

/**
 * One class per API bucket (0 = fewest films … 5 = most). The steps are the
 * sequential tungsten ramp from globals.css, light → dark in light mode and
 * dark → bright in dark mode; `--seq-0` is skipped because it sits too close
 * to the page surface to read as data.
 */
export const BUCKET_FILL = [
  'fill-(--seq-1)',
  'fill-(--seq-2)',
  'fill-(--seq-3)',
  'fill-(--seq-4)',
  'fill-(--seq-5)',
  'fill-(--seq-6)',
] as const;
export const BUCKET_SWATCH = [
  'bg-(--seq-1)',
  'bg-(--seq-2)',
  'bg-(--seq-3)',
  'bg-(--seq-4)',
  'bg-(--seq-5)',
  'bg-(--seq-6)',
] as const;
export const NO_DATA_FILL = 'fill-muted';
export const NO_DATA_SWATCH = 'bg-muted';

export const MAP_WIDTH = worldMap.width;
export const MAP_HEIGHT = worldMap.height;

type MapCountry = { code: string; d: string; dot?: number[] };

/**
 * The world, pre-projected at build time (scripts/build-world-map.mjs) and
 * rendered on the server — no geometry ships in the JavaScript bundle and
 * nothing is projected in the browser. Each country carries its code in
 * `data-code`; the client wrapper reads it by event delegation.
 */
export function WorldMapSvg({ buckets, label }: { buckets: Record<string, number>; label: string }) {
  const countries = worldMap.countries as MapCountry[];
  const fill = (code: string) => {
    const bucket = buckets[code];
    return bucket === undefined ? NO_DATA_FILL : BUCKET_FILL[Math.min(bucket, BUCKET_FILL.length - 1)];
  };

  return (
    <svg viewBox={`0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`} className="block h-auto w-full" role="img" aria-label={label}>
      <g className="stroke-background" strokeWidth={0.6} strokeLinejoin="round">
        {countries.map((country) => (
          <path
            key={country.code}
            id={`country-${country.code}`}
            data-code={country.code}
            d={country.d}
            className={cn(fill(country.code), 'cursor-pointer transition-opacity hover:opacity-80')}
            vectorEffect="non-scaling-stroke"
          />
        ))}
      </g>
      <g className="stroke-background" strokeWidth={1}>
        {countries
          .filter((country) => country.dot)
          .map((country) => (
            <circle
              key={country.code}
              data-code={country.code}
              cx={country.dot![0]}
              cy={country.dot![1]}
              r={2.6}
              className={cn(fill(country.code), 'cursor-pointer')}
              vectorEffect="non-scaling-stroke"
            />
          ))}
      </g>
    </svg>
  );
}
