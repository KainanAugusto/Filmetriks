import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import type { Cache } from 'cache-manager';
import {
  WELL_RATED_THRESHOLD,
  type AnalyticsGenresQuery,
  type AnalyticsGenresResponse,
  type AnalyticsOverview,
  type CountriesResponse,
  type CountryDetail,
  type LanguagesResponse,
  type Locale,
  type MovieCard,
  type ReleasesPerYearResponse,
} from 'shared';

import { errorMessage } from '../common/errors';
import { problems } from '../common/problem-details';
import { GenresService } from '../genres/genres.service';
import {
  ELIGIBILITY_MIN_VOTE_COUNT,
  GROUP_MIN_MOVIES_FOR_SHARE,
} from '../intelligence/constants';
import { ReferenceService } from '../reference/reference.service';
import { toMovieCard, toReferenceSummary } from '../reference/scoring';
import { DiscoverCounter, EARLIEST_RELEASE_DATE } from '../tmdb/discover-counter';
import { TmdbClientService, type DiscoverMoviesParams } from '../tmdb/tmdb-client.service';
import { COUNTRY_SCALE_THRESHOLDS, bucketFor, toDecades } from './global-series';

const DAY_MS = 24 * 60 * 60 * 1000;
const TRENDING_TTL_MS = 60 * 60 * 1000;
const COUNTRY_LIST_TTL_MS = 7 * DAY_MS;

/** Default window for releases-per-year — far enough back for the decade chart to show the long arc. */
export const RELEASES_DEFAULT_FROM_YEAR = 1950;

/** The home's "official selection" is ranked by our score among this candidate pool. */
const SELECTION_TOP_RATED_PAGES = [1, 2, 3, 4, 5];
const SELECTION_MOST_VOTED_PAGES = [1, 2, 3];
const SELECTION_SIZE = 10;
const COUNTRY_TOP_PAGES = [1, 2];

type CountryCounts = Omit<CountriesResponse, 'countries'> & {
  countries: Array<Omit<CountriesResponse['countries'][number], 'name'>>;
};

/** Wraps a TMDB-touching block so a raw Error (including "no credentials configured") becomes our 503, never an uncaught 500. */
async function withTmdbErrorMapping<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (error) {
    if (error instanceof Error && 'getStatus' in error) throw error;
    throw problems.tmdbUnavailable(error instanceof Error ? error.message : undefined);
  }
}

/**
 * "Japonês", not "japonês": `Intl` lowercases language names in pt-BR, and
 * these are shown as list items and select options, where a name starts
 * capitalized in both locales.
 */
function displayName(code: string, type: 'region' | 'language', locale: Locale): string {
  try {
    const name = new Intl.DisplayNames([locale], { type }).of(code) ?? code;
    return name === code ? name : name.charAt(0).toLocaleUpperCase(locale) + name.slice(1);
  } catch {
    return code;
  }
}

/** Rule 4's eligible set, optionally narrowed — every eligible-set count goes through this. */
function eligibleFilter(narrow: {
  fromYear?: number;
  toYear?: number;
  language?: string;
  genreId?: number;
  country?: string;
}): Omit<DiscoverMoviesParams, 'page'> {
  return {
    voteCountGte: ELIGIBILITY_MIN_VOTE_COUNT,
    // The date range is also what applies Rule 4's "release date present".
    primaryReleaseDateGte:
      narrow.fromYear !== undefined ? `${narrow.fromYear}-01-01` : EARLIEST_RELEASE_DATE,
    primaryReleaseDateLte:
      narrow.toYear !== undefined
        ? `${narrow.toYear}-12-31`
        : `${new Date().getUTCFullYear() + 15}-12-31`,
    ...(narrow.language ? { withOriginalLanguage: narrow.language } : {}),
    ...(narrow.genreId !== undefined ? { withGenres: [narrow.genreId] } : {}),
    ...(narrow.country ? { withOriginCountry: narrow.country } : {}),
    includeAdult: false,
    includeVideo: false,
  };
}

/**
 * Every aggregate in the app, from TMDB's own counts and lists — there is
 * no database to aggregate over (docs/adr/0008-somente-api-sem-banco.md).
 * Counts go through DiscoverCounter, exact around TMDB's 20,001 cap.
 */
@Injectable()
export class AnalyticsService {
  private readonly logger = new Logger(AnalyticsService.name);

  constructor(
    private readonly tmdb: TmdbClientService,
    private readonly counter: DiscoverCounter,
    private readonly reference: ReferenceService,
    private readonly genreNames: GenresService,
    @Inject(CACHE_MANAGER) private readonly cache: Cache,
  ) {}

  async overview(locale: Locale): Promise<AnalyticsOverview> {
    const [ref, selection, trending, genreStats, genreNames] = await Promise.all([
      this.reference.get(),
      this.selection(locale),
      this.cache.wrap(
        `trending:day:${locale}`,
        () => withTmdbErrorMapping(() => this.tmdb.getTrending('day', locale)),
        TRENDING_TTL_MS,
      ),
      this.genreCounts({}),
      this.genreNames.names(locale),
    ]);
    const now = new Date();

    return {
      reference: toReferenceSummary(ref),
      selection,
      trending: trending.results.map((item) => toMovieCard(item, ref, now)),
      topGenres: [...genreStats.genres]
        .sort((a, b) => b.movieCount - a.movieCount)
        .slice(0, 5)
        .map((g) => ({
          id: g.id,
          name: genreNames.get(g.id) ?? '',
          movieCount: g.movieCount,
          wellRatedShare: g.movieCount > 0 ? g.wellRatedCount / g.movieCount : 0,
        })),
      ratingHistogram: ref.ratingBins,
    };
  }

  /**
   * Eligible-set counts per genre and the share rated ≥ 7 — exact counts,
   * not an estimated mean (docs/06-PAGINAS-E-UX.md). Cached per filter
   * combination for a day; ~40 TMDB counts each.
   */
  async genres(query: AnalyticsGenresQuery): Promise<AnalyticsGenresResponse> {
    const { fromYear, toYear, language, locale } = query;
    if (fromYear !== undefined && toYear !== undefined && toYear < fromYear) {
      throw problems.validationFailed([
        { path: 'toYear', message: 'toYear must be greater than or equal to fromYear.' },
      ]);
    }
    const [counts, genreNames] = await Promise.all([
      this.genreCounts({ fromYear, toYear, language }),
      this.genreNames.names(locale),
    ]);

    const genres = counts.genres
      .map((g) => ({
        id: g.id,
        name: genreNames.get(g.id) ?? '',
        movieCount: g.movieCount,
        wellRatedCount: g.wellRatedCount,
        wellRatedShare:
          g.movieCount >= GROUP_MIN_MOVIES_FOR_SHARE ? g.wellRatedCount / g.movieCount : null,
      }))
      .filter((g) => g.movieCount > 0)
      .sort(
        (a, b) =>
          (b.wellRatedShare ?? -1) - (a.wellRatedShare ?? -1) || b.movieCount - a.movieCount,
      );

    return {
      source: 'tmdb-eligible',
      scope: {
        movieCount: counts.scopeCount,
        filters: { fromYear: fromYear ?? null, toYear: toYear ?? null, language: language ?? null },
      },
      genres,
    };
  }

  /** TMDB's language list, named and sorted in the request locale. */
  async languages(locale: Locale): Promise<LanguagesResponse> {
    const list = await this.cache.wrap(
      'tmdb:configuration:languages',
      () => withTmdbErrorMapping(() => this.tmdb.getLanguages()),
      COUNTRY_LIST_TTL_MS,
    );
    const collator = new Intl.Collator(locale);
    return {
      languages: list
        .filter((l) => /^[a-z]{2}$/.test(l.iso_639_1) && l.iso_639_1 !== 'xx')
        .map((l) => ({ code: l.iso_639_1, name: displayName(l.iso_639_1, 'language', locale) }))
        .filter((l) => l.name !== l.code)
        .sort((a, b) => collator.compare(a.name, b.name)),
    };
  }

  /** tmdb-global: real counts from `/discover`, one per year (sliced when a year passes TMDB's cap). */
  async releasesPerYear(
    fromYear = RELEASES_DEFAULT_FROM_YEAR,
    toYear = new Date().getUTCFullYear(),
  ): Promise<ReleasesPerYearResponse> {
    if (toYear < fromYear) {
      throw problems.validationFailed([
        { path: 'toYear', message: 'toYear must be greater than or equal to fromYear.' },
      ]);
    }
    return this.cache.wrap(
      `analytics:releases-per-year:${fromYear}:${toYear}`,
      () => withTmdbErrorMapping(() => this.computeReleasesPerYear(fromYear, toYear)),
      DAY_MS,
    );
  }

  /** tmdb-global counts for every region TMDB lists, named in the request locale. */
  async countries(locale: Locale, limit?: number): Promise<CountriesResponse> {
    const counts = await this.cache.wrap(
      'analytics:countries',
      () => withTmdbErrorMapping(() => this.computeCountries()),
      DAY_MS,
    );
    // Most films first: the analytics ranking and the map's table both read it in this order.
    return {
      ...counts,
      countries: counts.countries
        .map((c) => ({ ...c, name: displayName(c.code, 'region', locale) }))
        .sort((a, b) => b.movieCount - a.movieCount)
        .slice(0, limit),
    };
  }

  /**
   * The /map detail panel: the global count and the eligible set's view of
   * the same country, as two separately labelled blocks.
   */
  async countryDetail(code: string, locale: Locale): Promise<CountryDetail> {
    const [global, eligible, ref] = await Promise.all([
      this.cache.wrap(
        `analytics:country-count:${code}`,
        () =>
          withTmdbErrorMapping(() =>
            this.counter.count({ withOriginCountry: code, includeAdult: false, includeVideo: false }),
          ),
        DAY_MS,
      ),
      this.cache.wrap(
        `analytics:country-eligible:${code}`,
        () =>
          withTmdbErrorMapping(async () => {
            const [all, wellRated] = await Promise.all([
              this.counter.count(eligibleFilter({ country: code })),
              this.counter.count({
                ...eligibleFilter({ country: code }),
                voteAverageGte: WELL_RATED_THRESHOLD,
              }),
            ]);
            return { movieCount: all.count, wellRatedCount: wellRated.count };
          }),
        DAY_MS,
      ),
      this.reference.get(),
    ]);

    const pages = await this.cache.wrap(
      `analytics:country-top:${locale}:${code}`,
      () =>
        withTmdbErrorMapping(() =>
          Promise.all(
            COUNTRY_TOP_PAGES.map((page) =>
              this.tmdb.discoverMovies({
                ...eligibleFilter({ country: code }),
                page,
                sortBy: 'vote_average.desc',
                language: locale,
              }),
            ),
          ),
        ),
      DAY_MS,
    );
    const now = new Date();
    const topRated = pages
      .flatMap((p) => p.results)
      .map((item) => toMovieCard(item, ref, now))
      .filter((card) => card.filmetriksScore !== null)
      .sort((a, b) => b.filmetriksScore! - a.filmetriksScore!)
      .slice(0, 10);

    return {
      code,
      name: displayName(code, 'region', locale),
      global: { source: 'tmdb-global', movieCount: global.count, datedOnly: global.datedOnly },
      eligible: {
        source: 'tmdb-eligible',
        movieCount: eligible.movieCount,
        wellRatedCount: eligible.wellRatedCount,
        wellRatedShare:
          eligible.movieCount >= GROUP_MIN_MOVIES_FOR_SHARE
            ? eligible.wellRatedCount / eligible.movieCount
            : null,
        topRated,
      },
    };
  }

  /**
   * Keeps the costly series warm so no visitor waits on them: once at API
   * start (main.ts) and daily when TMDB_WARMUP_ENABLED=true, writing straight
   * into the keys their readers use. Otherwise readers load on demand.
   */
  @Cron('45 8 * * *', { timeZone: 'UTC' })
  async warmGlobalCounts(): Promise<void> {
    if (process.env.TMDB_WARMUP_ENABLED !== 'true') return;
    try {
      const toYear = new Date().getUTCFullYear();
      const [countries, releases] = await Promise.all([
        this.computeCountries(),
        this.computeReleasesPerYear(RELEASES_DEFAULT_FROM_YEAR, toYear),
      ]);
      await Promise.all([
        this.cache.set('analytics:countries', countries, DAY_MS),
        this.cache.set(
          `analytics:releases-per-year:${RELEASES_DEFAULT_FROM_YEAR}:${toYear}`,
          releases,
          DAY_MS,
        ),
      ]);
      this.logger.log(
        `Warmed global counts: ${countries.countries.length} countries, ${releases.years.length} years.`,
      );
    } catch (error) {
      this.logger.warn(`Global count warm-up failed: ${errorMessage(error)}`);
    }
  }

  /**
   * Our score, ranked over a candidate pool — TMDB's top rated (5 pages)
   * and the most voted eligible movies (3 pages) — since there is no stored
   * catalogue to rank in full. The pool size travels with the result so
   * the UI can say what the ranking is over.
   */
  private selection(locale: Locale): Promise<AnalyticsOverview['selection']> {
    return this.cache.wrap(
      `analytics:selection:${locale}`,
      () =>
        withTmdbErrorMapping(async () => {
          const [ref, topRated, mostVoted] = await Promise.all([
            this.reference.get(),
            Promise.all(SELECTION_TOP_RATED_PAGES.map((page) => this.tmdb.getTopRated(locale, page))),
            Promise.all(
              SELECTION_MOST_VOTED_PAGES.map((page) =>
                this.tmdb.discoverMovies({
                  ...eligibleFilter({}),
                  page,
                  sortBy: 'vote_count.desc',
                  language: locale,
                }),
              ),
            ),
          ]);
          const now = new Date();
          const pool = new Map<number, MovieCard>();
          for (const item of [...topRated, ...mostVoted].flatMap((r) => r.results)) {
            if (!pool.has(item.id)) pool.set(item.id, toMovieCard(item, ref, now));
          }
          const eligible = [...pool.values()].filter((card) => card.filmetriksScore !== null);
          return {
            poolSize: eligible.length,
            movies: eligible
              .sort((a, b) => b.filmetriksScore! - a.filmetriksScore!)
              .slice(0, SELECTION_SIZE),
          };
        }),
      DAY_MS,
    );
  }

  /** Per-genre eligible and well-rated counts for one filter combination — locale-free, cached a day. */
  private genreCounts(filters: {
    fromYear?: number;
    toYear?: number;
    language?: string;
  }): Promise<{
    scopeCount: number;
    genres: Array<{ id: number; movieCount: number; wellRatedCount: number }>;
  }> {
    const key = `analytics:genre-counts:${filters.fromYear ?? ''}:${filters.toYear ?? ''}:${filters.language ?? ''}`;
    return this.cache.wrap(
      key,
      () =>
        withTmdbErrorMapping(async () => {
          const genreList = await this.genreNames.list('en-US');
          const [scope, perGenre] = await Promise.all([
            this.counter.count(eligibleFilter(filters)),
            Promise.all(
              genreList.map(async (genre) => {
                const narrowed = eligibleFilter({ ...filters, genreId: genre.id });
                const [all, wellRated] = await Promise.all([
                  this.counter.count(narrowed),
                  this.counter.count({ ...narrowed, voteAverageGte: WELL_RATED_THRESHOLD }),
                ]);
                return { id: genre.id, movieCount: all.count, wellRatedCount: wellRated.count };
              }),
            ),
          ]);
          return { scopeCount: scope.count, genres: perGenre };
        }),
      DAY_MS,
    );
  }

  private async computeReleasesPerYear(
    fromYear: number,
    toYear: number,
  ): Promise<ReleasesPerYearResponse> {
    const currentYear = new Date().getUTCFullYear();
    const years = Array.from({ length: toYear - fromYear + 1 }, (_, i) => fromYear + i);
    const counts = await Promise.all(
      years.map((year) =>
        this.counter.count({ primaryReleaseYear: year, includeAdult: false, includeVideo: false }),
      ),
    );
    const series = years.map((year, i) => ({ year, movieCount: counts[i]!.count }));
    return {
      source: 'tmdb-global' as const,
      years: series.map((entry) => ({ ...entry, partial: entry.year >= currentYear })),
      decades: toDecades(series, fromYear, currentYear),
    };
  }

  private async computeCountries(): Promise<CountryCounts> {
    const list = await this.cache.wrap(
      'tmdb:configuration:countries',
      () => this.tmdb.getCountries(),
      COUNTRY_LIST_TTL_MS,
    );
    const codes = list.map((c) => c.iso_3166_1).sort();
    const counts = await Promise.all(
      codes.map((code) =>
        this.counter.count({ withOriginCountry: code, includeAdult: false, includeVideo: false }),
      ),
    );
    return {
      source: 'tmdb-global' as const,
      scale: { thresholds: [...COUNTRY_SCALE_THRESHOLDS] },
      countries: codes.map((code, i) => ({
        code,
        movieCount: counts[i]!.count,
        datedOnly: counts[i]!.datedOnly,
        bucket: bucketFor(counts[i]!.count),
      })),
    };
  }
}
