/**
 * Pure shaping of the tmdb-global series — done here so the browser only
 * draws (it never aggregates or buckets; see docs/06-PAGINAS-E-UX.md).
 */

/** Lower bounds of map buckets 1..5: 10, 100, 1k, 10k, 100k movies. Bucket 0 is 0–9. */
export const COUNTRY_SCALE_THRESHOLDS = [10, 100, 1_000, 10_000, 100_000] as const;

export function bucketFor(
  count: number,
  thresholds: readonly number[] = COUNTRY_SCALE_THRESHOLDS,
): number {
  let bucket = 0;
  for (const threshold of thresholds) if (count >= threshold) bucket++;
  return bucket;
}

export interface YearCount {
  year: number;
  movieCount: number;
}

/**
 * Sums years into decades. A decade is `partial` when the requested range
 * cuts it — it starts before `fromYear`, or reaches the current year (still
 * accumulating releases) — so the UI never compares it to a full decade
 * without saying so.
 */
export function toDecades(
  years: readonly YearCount[],
  fromYear: number,
  currentYear: number,
): Array<{ decade: number; movieCount: number; partial: boolean }> {
  const byDecade = new Map<number, number>();
  for (const { year, movieCount } of years) {
    const decade = Math.floor(year / 10) * 10;
    byDecade.set(decade, (byDecade.get(decade) ?? 0) + movieCount);
  }
  const lastYear = years.length > 0 ? Math.max(...years.map((y) => y.year)) : fromYear;
  return [...byDecade.entries()]
    .sort(([a], [b]) => a - b)
    .map(([decade, movieCount]) => ({
      decade,
      movieCount,
      partial: decade < fromYear || decade + 9 > lastYear || decade + 9 >= currentYear,
    }));
}
