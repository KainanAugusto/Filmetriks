import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';

import { errorMessage } from '../common/errors';
import { problems } from '../common/problem-details';
import {
  ELIGIBILITY_MIN_VOTE_COUNT,
  REFERENCE_POPULARITY_ASC_PAGES,
  REFERENCE_POPULARITY_DESC_PAGES,
  REFERENCE_RATING_EDGES,
  REFERENCE_VOTE_COUNT_THRESHOLDS,
} from '../intelligence/constants';
import { DiscoverCounter, EARLIEST_RELEASE_DATE } from '../tmdb/discover-counter';
import { TmdbClientService, type DiscoverMoviesParams } from '../tmdb/tmdb-client.service';
import {
  binsFromAtLeast,
  meanFromBins,
  normalizePopularityKnots,
  type PopularityKnot,
  type Reference,
} from './reference.math';

const REFERENCE_TTL_MS = 24 * 60 * 60 * 1000;
const PAGE_SIZE = 20;

/**
 * Rule 4 as `/discover` filters. The explicit release-date range is what
 * applies Rule 4's `release_date != null`: an undated movie matches no date
 * range, so every count below is over exactly the eligible set.
 */
function eligibleFilter(): Omit<DiscoverMoviesParams, 'page'> {
  return {
    voteCountGte: ELIGIBILITY_MIN_VOTE_COUNT,
    primaryReleaseDateGte: EARLIEST_RELEASE_DATE,
    primaryReleaseDateLte: `${new Date().getUTCFullYear() + 15}-12-31`,
    includeAdult: false,
    includeVideo: false,
  };
}

/**
 * The daily statistical reference every Filmetriks Score is measured
 * against (docs/02-REGRAS-DE-NEGOCIO.md, "Referência estatística"): how
 * many movies are eligible, their mean rating `C`, and the shape of their
 * vote-count and popularity distributions — all read from TMDB's own
 * aggregate counts and sorted pages, ~110 requests a day, no copy of the
 * catalogue anywhere (docs/adr/0008-somente-api-sem-banco.md).
 *
 * Held in this service, not in the LRU cache: it's one small object every
 * score depends on, and must never be evicted. If TMDB is down when it's
 * due for renewal, the previous day's reference keeps serving.
 */
@Injectable()
export class ReferenceService {
  private readonly logger = new Logger(ReferenceService.name);
  private current: { value: Reference; expiresAt: number } | null = null;
  private inflight: Promise<Reference> | null = null;

  constructor(
    private readonly tmdb: TmdbClientService,
    private readonly counter: DiscoverCounter,
  ) {}

  async get(): Promise<Reference> {
    if (this.current && Date.now() < this.current.expiresAt) return this.current.value;
    try {
      return await this.recompute();
    } catch (error) {
      if (this.current) {
        this.logger.warn(`Reference renewal failed, serving ${this.current.value.computedAt.toISOString()}: ${errorMessage(error)}`);
        return this.current.value;
      }
      // No reference yet (boot with TMDB down, or no key): every route that
      // scores depends on it, and the honest answer is 503, not a raw 500.
      throw problems.tmdbUnavailable(`Statistical reference unavailable: ${errorMessage(error)}`);
    }
  }

  /** What /health reports — never triggers a computation. */
  peek(): Reference | null {
    return this.current?.value ?? null;
  }

  /** Daily, after TMDB's own daily popularity update. */
  @Cron('30 8 * * *', { timeZone: 'UTC' })
  async refresh(): Promise<void> {
    if (
      process.env.TMDB_WARMUP_ENABLED !== 'true' &&
      process.env.TMDB_REFERENCE_WARMUP_ENABLED !== 'true'
    ) return;
    try {
      await this.recompute();
    } catch (error) {
      this.logger.warn(`Scheduled reference refresh failed: ${errorMessage(error)}`);
    }
  }

  private recompute(): Promise<Reference> {
    this.inflight ??= this.compute()
      .then((value) => {
        this.current = { value, expiresAt: Date.now() + REFERENCE_TTL_MS };
        return value;
      })
      .finally(() => {
        this.inflight = null;
      });
    return this.inflight;
  }

  private async compute(): Promise<Reference> {
    const started = Date.now();
    const base = eligibleFilter();

    const [voteCounts, ratingCounts] = await Promise.all([
      Promise.all(
        REFERENCE_VOTE_COUNT_THRESHOLDS.map((threshold) =>
          this.counter.count({ ...base, voteCountGte: threshold }),
        ),
      ),
      Promise.all(
        REFERENCE_RATING_EDGES.map((edge) =>
          edge === 0
            ? null
            : this.counter.count({ ...base, voteAverageGte: edge }),
        ),
      ),
    ]);

    const movieCount = voteCounts[0]!.count;
    const ratingAtLeast = ratingCounts.map((c) => (c === null ? movieCount : c.count));
    const ratingBins = binsFromAtLeast(REFERENCE_RATING_EDGES, ratingAtLeast);

    const popularityKnots = await this.samplePopularity(base, movieCount);

    const reference: Reference = {
      computedAt: new Date(),
      movieCount,
      meanVoteAverage: meanFromBins(ratingBins),
      m: ELIGIBILITY_MIN_VOTE_COUNT,
      voteCountKnots: REFERENCE_VOTE_COUNT_THRESHOLDS.map((threshold, i) => ({
        threshold,
        atLeast: voteCounts[i]!.count,
      })),
      popularityKnots,
      ratingBins,
    };

    this.logger.log(
      `Reference computed in ${((Date.now() - started) / 1000).toFixed(1)}s: N=${movieCount}, C=${reference.meanVoteAverage.toFixed(3)}, ${popularityKnots.length} popularity knots.`,
    );
    return reference;
  }

  /**
   * Pages of the eligible set sorted by popularity, from both ends — the
   * 500-page cap keeps the middle out of reach of either direction, and
   * the interpolation in reference.math.ts bridges it.
   */
  private async samplePopularity(
    base: Omit<DiscoverMoviesParams, 'page'>,
    movieCount: number,
  ): Promise<PopularityKnot[]> {
    const [desc, asc] = await Promise.all([
      Promise.all(
        REFERENCE_POPULARITY_DESC_PAGES.map((page) =>
          this.tmdb.discoverMovies({ ...base, page, sortBy: 'popularity.desc' }),
        ),
      ),
      Promise.all(
        REFERENCE_POPULARITY_ASC_PAGES.map((page) =>
          this.tmdb.discoverMovies({ ...base, page, sortBy: 'popularity.asc' }),
        ),
      ),
    ]);

    const samples: PopularityKnot[] = [];
    desc.forEach((res, i) => {
      const page = REFERENCE_POPULARITY_DESC_PAGES[i]!;
      res.results.forEach((movie, j) =>
        samples.push({ rank: (page - 1) * PAGE_SIZE + j + 1, popularity: movie.popularity }),
      );
    });
    asc.forEach((res, i) => {
      const page = REFERENCE_POPULARITY_ASC_PAGES[i]!;
      res.results.forEach((movie, j) =>
        samples.push({
          rank: movieCount - ((page - 1) * PAGE_SIZE + j),
          popularity: movie.popularity,
        }),
      );
    });

    return normalizePopularityKnots(samples);
  }
}
