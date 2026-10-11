import { describe, expect, it, vi } from 'vitest';

import {
  DiscoverCounter,
  TMDB_TOTAL_RESULTS_CAP,
  splitDateRange,
} from './discover-counter';
import type { TmdbClientService } from './tmdb-client.service';

describe('splitDateRange', () => {
  it('covers the range exactly, with no overlap and no gap', () => {
    const halves = splitDateRange('2023-01-01', '2023-12-31')!;
    expect(halves[0].from).toBe('2023-01-01');
    expect(halves[1].to).toBe('2023-12-31');
    const gap = Date.parse(`${halves[1].from}T00:00:00Z`) - Date.parse(`${halves[0].to}T00:00:00Z`);
    expect(gap).toBe(24 * 60 * 60 * 1000);
  });

  it('cannot split a single day', () => {
    expect(splitDateRange('2023-05-05', '2023-05-05')).toBeNull();
  });

  it('splits a two-day range into two single days', () => {
    expect(splitDateRange('2023-05-05', '2023-05-06')).toEqual([
      { from: '2023-05-05', to: '2023-05-05' },
      { from: '2023-05-06', to: '2023-05-06' },
    ]);
  });
});

/** A fake TMDB that knows how many movies fall on each day and answers like the real cap. */
function fakeTmdb(perDay: (iso: string) => number, totalWithoutDates = 0) {
  const getMovieCount = vi.fn(
    async (params: { primaryReleaseDateGte?: string; primaryReleaseDateLte?: string }) => {
      let n = 0;
      if (params.primaryReleaseDateGte && params.primaryReleaseDateLte) {
        for (
          let t = Date.parse(`${params.primaryReleaseDateGte}T00:00:00Z`);
          t <= Date.parse(`${params.primaryReleaseDateLte}T00:00:00Z`);
          t += 24 * 60 * 60 * 1000
        ) {
          n += perDay(new Date(t).toISOString().slice(0, 10));
        }
      } else {
        n = totalWithoutDates;
      }
      return Math.min(n, TMDB_TOTAL_RESULTS_CAP + 1);
    },
  );
  return { getMovieCount } as unknown as TmdbClientService & { getMovieCount: typeof getMovieCount };
}

describe('DiscoverCounter', () => {
  it('returns an uncapped count as-is, in one call', async () => {
    const tmdb = fakeTmdb(() => 0, 7264);
    const result = await new DiscoverCounter(tmdb).count({ primaryReleaseYear: 1995 });
    expect(result).toEqual({ count: 7264, datedOnly: false });
    expect(tmdb.getMovieCount).toHaveBeenCalledTimes(1);
  });

  it('rebuilds a capped year exactly from release-date slices', async () => {
    // 120 movies a day → 43,800 in 2023, far above the 20,001 cap.
    const tmdb = fakeTmdb(() => 120, Number.POSITIVE_INFINITY);
    const result = await new DiscoverCounter(tmdb).count({ primaryReleaseYear: 2023 });
    expect(result).toEqual({ count: 120 * 365, datedOnly: false });
  });

  it('flags a capped count with no date filter as dated-only', async () => {
    const tmdb = fakeTmdb((iso) => (iso >= '2000-01-01' && iso <= '2030-12-31' ? 5 : 0), Number.POSITIVE_INFINITY);
    const result = await new DiscoverCounter(tmdb).count({ withOriginCountry: 'US' });
    expect(result.datedOnly).toBe(true);
    expect(result.count).toBe(5 * 11323); // days in 2000-01-01..2030-12-31
  });
});
