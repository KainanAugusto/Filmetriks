import { Injectable, Logger } from '@nestjs/common';

import { TmdbClientService, type DiscoverMoviesParams } from './tmdb-client.service';

/**
 * `/discover/movie` reports `total_results` = 20,001 for any query matching
 * more than 20,000 movies — verified 2026-10-08: every release year since
 * 2012, each half of 2023, and countries like US, BR and JP all came back
 * as exactly 20,001. A count at the cap is a floor, not a number.
 */
export const TMDB_TOTAL_RESULTS_CAP = 20_000;

/** Earliest date a TMDB movie can carry (the 1870s actuality films). */
export const EARLIEST_RELEASE_DATE = '1870-01-01';

const DAY_MS = 24 * 60 * 60 * 1000;

function toDate(iso: string): number {
  return Date.parse(`${iso}T00:00:00Z`);
}

function toIso(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

/**
 * Pure: splits an inclusive `YYYY-MM-DD` range into two non-overlapping
 * halves that together cover it exactly. Returns null for a single day,
 * which can't be split further.
 */
export function splitDateRange(
  from: string,
  to: string,
): [{ from: string; to: string }, { from: string; to: string }] | null {
  const start = toDate(from);
  const end = toDate(to);
  if (end <= start) return null;
  const days = Math.round((end - start) / DAY_MS);
  const leftEnd = start + Math.floor(days / 2) * DAY_MS;
  return [
    { from, to: toIso(leftEnd) },
    { from: toIso(leftEnd + DAY_MS), to },
  ];
}

export interface MovieCount {
  count: number;
  /**
   * True when the plain query hit the cap and the count had to be rebuilt
   * from release-date slices: movies with no release date at all match no
   * slice, so they are not in this number. Always false for a query that
   * already filters by year.
   */
  datedOnly: boolean;
}

type CountParams = Omit<DiscoverMoviesParams, 'page'>;

/**
 * Exact movie counts from `/discover`, around the 20,001 cap: a capped
 * query is re-asked over release-date slices, bisected until every slice
 * is under the cap, and the slices are summed. A typical year costs 1
 * call; a recent year ~10; the largest countries a few dozen — all cached
 * for a day by the callers (docs/05-SINCRONIZACAO-TMDB.md).
 */
@Injectable()
export class DiscoverCounter {
  private readonly logger = new Logger(DiscoverCounter.name);

  constructor(private readonly tmdb: TmdbClientService) {}

  async count(params: CountParams): Promise<MovieCount> {
    const plain = await this.tmdb.getMovieCount(params);
    if (plain <= TMDB_TOTAL_RESULTS_CAP) return { count: plain, datedOnly: false };

    const { primaryReleaseYear, ...rest } = params;
    const hasDateFilter =
      primaryReleaseYear !== undefined ||
      params.primaryReleaseDateGte !== undefined ||
      params.primaryReleaseDateLte !== undefined;

    const from =
      params.primaryReleaseDateGte ??
      (primaryReleaseYear !== undefined ? `${primaryReleaseYear}-01-01` : EARLIEST_RELEASE_DATE);
    const to =
      params.primaryReleaseDateLte ??
      (primaryReleaseYear !== undefined
        ? `${primaryReleaseYear}-12-31`
        : `${new Date().getUTCFullYear() + 15}-12-31`);

    const count = await this.countSlice(rest, from, to);
    return { count, datedOnly: !hasDateFilter };
  }

  private async countSlice(base: CountParams, from: string, to: string): Promise<number> {
    const n = await this.tmdb.getMovieCount({
      ...base,
      primaryReleaseDateGte: from,
      primaryReleaseDateLte: to,
    });
    if (n <= TMDB_TOTAL_RESULTS_CAP) return n;

    const halves = splitDateRange(from, to);
    if (!halves) {
      // A single day with 20k+ releases has never been observed; if it ever
      // is, the floor is returned and logged rather than silently trusted.
      this.logger.warn(`Single-day slice ${from} still at the cap — count is a floor.`);
      return n;
    }
    const [left, right] = await Promise.all(
      halves.map((half) => this.countSlice(base, half.from, half.to)),
    );
    return left! + right!;
  }
}
