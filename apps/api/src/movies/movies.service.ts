import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { Inject, Injectable } from '@nestjs/common';
import type { Cache } from 'cache-manager';
import {
  DEFAULT_LOCALE,
  SEARCH_MAX_PAGE,
  type CompareResponse,
  type Locale,
  type MovieCard,
  type MovieDetail,
  type MovieExtras,
  type MovieListResponse,
  type NowPlayingResponse,
  type ScoreBreakdown,
  type SearchResponse,
  type SimilarMovie,
} from 'shared';

import { problems } from '../common/problem-details';
import { GenresService } from '../genres/genres.service';
import { ELIGIBILITY_MIN_VOTE_COUNT, SCORE_WEIGHTS } from '../intelligence/constants';
import type { Reference } from '../reference/reference.math';
import { ReferenceService } from '../reference/reference.service';
import {
  buildScoreCurves,
  scoreMovie,
  toMovieCard,
  toReferenceSummary,
  toScoreSummary,
  type ScorableFields,
  type TmdbListItem,
} from '../reference/scoring';
import { TmdbClientService, TmdbHttpError } from '../tmdb/tmdb-client.service';
import type { TmdbReview, TmdbMovieDetail } from '../tmdb/tmdb.types';
import {
  defaultRegionFor,
  languageOf,
  pickTrailer,
  regionOptions,
  selectWatchProviders,
  toReviews,
} from './extras.mapper';
import { leadersBy } from './compare-leaders';
import { localizedOverview, localizedTitle, type MovieRecord } from './movie-record';
import { MovieRecordsService } from './movie-records.service';
import { SimilarityService } from './similarity.service';

const SEARCH_TTL_MS = 5 * 60 * 1000;
const LIST_TTL_MS = 60 * 60 * 1000;
const NOW_PLAYING_TTL_MS = 6 * 60 * 60 * 1000;
const EXTRAS_TTL_MS = 6 * 60 * 60 * 1000;

interface CachedExtras {
  videos: NonNullable<TmdbMovieDetail['videos']>['results'];
  providers: NonNullable<TmdbMovieDetail['watch/providers']>['results'];
  reviews: { locale: Locale; total: number; results: TmdbReview[] };
}

function tmdbUnavailable(error: unknown): never {
  throw problems.tmdbUnavailable(error instanceof Error ? error.message : undefined);
}

function recordFields(record: MovieRecord): ScorableFields {
  return {
    voteAverage: record.voteAverage,
    voteCount: record.voteCount,
    popularity: record.popularity,
    releaseDate: record.releaseDate,
    adult: record.adult,
    video: record.video,
  };
}

/**
 * Spec: docs/04-API-CONTRATO.md. Every movie is read live from TMDB — no
 * database (docs/adr/0008-somente-api-sem-banco.md) — and scored against
 * the daily statistical reference. The response shape is the same for
 * every movie; the frontend branches only on `eligible`.
 */
@Injectable()
export class MoviesService {
  constructor(
    private readonly tmdb: TmdbClientService,
    private readonly records: MovieRecordsService,
    private readonly reference: ReferenceService,
    private readonly similarity: SimilarityService,
    private readonly genres: GenresService,
    @Inject(CACHE_MANAGER) private readonly cache: Cache,
  ) {}

  async search(q: string, page: number, locale: Locale): Promise<SearchResponse> {
    const [res, ref] = await Promise.all([
      this.cache.wrap(
        `search:${locale}:${page}:${q.toLowerCase()}`,
        () => this.tmdb.searchMovies(q, page, locale).catch(tmdbUnavailable),
        SEARCH_TTL_MS,
      ),
      this.reference.get(),
    ]);
    return {
      page: res.page,
      totalPages: Math.min(res.total_pages, SEARCH_MAX_PAGE),
      totalResults: res.total_results,
      results: this.cards(res.results, ref),
    };
  }

  /** What's in theaters in `region` now; most fresh releases are still out of competition. */
  async getNowPlaying(locale: Locale, region?: string): Promise<NowPlayingResponse> {
    const resolvedRegion = region ?? defaultRegionFor(locale);
    const [res, ref] = await Promise.all([
      this.cache.wrap(
        `now-playing:${locale}:${resolvedRegion}`,
        () => this.tmdb.getNowPlaying(resolvedRegion, locale).catch(tmdbUnavailable),
        NOW_PLAYING_TTL_MS,
      ),
      this.reference.get(),
    ]);
    return {
      region: resolvedRegion,
      dates: { minimum: new Date(res.dates.minimum), maximum: new Date(res.dates.maximum) },
      results: this.cards(res.results, ref),
    };
  }

  /** TMDB's trending list today — attention, scored but not ranked by score. */
  async getTrending(locale: Locale): Promise<MovieListResponse> {
    const [res, ref] = await Promise.all([
      this.cache.wrap(
        `trending:day:${locale}`,
        () => this.tmdb.getTrending('day', locale).catch(tmdbUnavailable),
        LIST_TTL_MS,
      ),
      this.reference.get(),
    ]);
    return { results: this.cards(res.results, ref) };
  }

  async getById(id: number, locale: Locale): Promise<MovieDetail> {
    const [record, ref, genreNames] = await Promise.all([
      this.records.get(id),
      this.reference.get(),
      this.genres.names(locale),
    ]);
    const scored = scoreMovie(recordFields(record), ref, new Date());
    const { overview, fallback } = localizedOverview(record, locale);

    return {
      id: record.id,
      title: localizedTitle(record, locale),
      originalTitle: record.originalTitle,
      overview,
      overviewFallback: fallback,
      tagline: record.text[locale].tagline,
      releaseDate: record.releaseDate,
      runtime: record.runtime,
      originalLanguage: record.originalLanguage,
      originCountry: record.originCountry,
      posterPath: record.posterPath,
      backdropPath: record.backdropPath,
      genres: record.genreIds.map((gid) => ({ id: gid, name: genreNames.get(gid) ?? '' })),
      voteAverage: record.voteAverage,
      voteCount: record.voteCount,
      popularity: record.popularity,
      eligible: scored.eligible,
      isProvisional: scored.breakdown?.isProvisional ?? false,
      score: toScoreSummary(scored, ref),
      cast: record.cast,
      directors: record.directors,
    };
  }

  /**
   * The auditable breakdown. Recomputed from the movie's live TMDB fields
   * and the day's reference with the same pure functions every list uses —
   * so the number here is the number everywhere, and the contributions sum
   * to it by construction (docs/04-API-CONTRATO.md).
   */
  async getScore(id: number): Promise<ScoreBreakdown> {
    const [record, ref] = await Promise.all([this.records.get(id), this.reference.get()]);
    const fields = recordFields(record);
    const scored = scoreMovie(fields, ref, new Date());
    const b = scored.breakdown;
    if (!b) throw problems.movieNotEligible(id, ELIGIBILITY_MIN_VOTE_COUNT);

    return {
      filmetriksScore: b.filmetriksScore,
      components: [
        {
          key: 'quality',
          raw: b.qualityRaw,
          normalized: b.qualityNormalized,
          weight: SCORE_WEIGHTS.quality,
          contribution: b.contributions.quality,
          inputs: {
            voteAverage: record.voteAverage,
            voteCount: record.voteCount,
            m: ref.m,
            corpusMean: ref.meanVoteAverage,
            /** v/(v+m): how much of Q is the film's own votes; the rest is the pull toward C. */
            ownWeight: record.voteCount / (record.voteCount + ref.m),
          },
        },
        {
          key: 'engagement',
          raw: Math.log(1 + record.voteCount),
          normalized: b.engagementPct,
          weight: SCORE_WEIGHTS.engagement,
          contribution: b.contributions.engagement,
          inputs: { voteCount: record.voteCount, logVoteCount: Math.log(1 + record.voteCount) },
        },
        {
          key: 'momentum',
          raw: record.popularity,
          normalized: b.momentumPct,
          weight: SCORE_WEIGHTS.momentum,
          contribution: b.contributions.momentum,
          inputs: { popularity: record.popularity },
        },
      ],
      reference: toReferenceSummary(ref),
      isProvisional: b.isProvisional,
      curves: buildScoreCurves(fields, b, ref),
    };
  }

  /** Rule 2, computed live (movies/similarity.service.ts); only eligible movies have neighbours. */
  async getSimilar(id: number, limit: number, locale: Locale): Promise<SimilarMovie[]> {
    const [target, ref] = await Promise.all([this.records.get(id), this.reference.get()]);
    if (!scoreMovie(recordFields(target), ref, new Date()).eligible) {
      throw problems.movieNotEligible(id, ELIGIBILITY_MIN_VOTE_COUNT);
    }

    const [rows, genreNames] = await Promise.all([
      this.similarity.rowsFor(id),
      this.genres.names(locale),
    ]);
    const top = rows.slice(0, limit);
    const records = new Map(
      (await this.records.getSome(top.map((r) => r.similarId))).map((r) => [r.id, r]),
    );
    const now = new Date();

    return top.flatMap((row) => {
      const record = records.get(row.similarId);
      if (!record) return [];
      return [
        {
          id: record.id,
          title: localizedTitle(record, locale),
          posterPath: record.posterPath,
          releaseDate: record.releaseDate,
          filmetriksScore: scoreMovie(recordFields(record), ref, now).breakdown?.filmetriksScore ?? null,
          similarity: row.score,
          sharedFeatures: {
            genres: row.shared.genreIds.map((gid) => genreNames.get(gid) ?? '').filter(Boolean),
            keywords: row.shared.keywords,
            director: row.shared.director,
            cast: row.shared.cast,
          },
        },
      ];
    });
  }

  /**
   * Trailer, where-to-watch and reviews: display-only, one TMDB request per
   * movie and locale, cached 6h; the region is applied to the cached data,
   * so switching region costs nothing.
   *
   * Reviews are filtered by language on TMDB's side. When the requested
   * locale has none, the English ones are returned *labelled* as English —
   * same rule as the synopsis (docs/07-I18N.md), never a silent swap.
   */
  async getExtras(id: number, locale: Locale, region?: string): Promise<MovieExtras> {
    const extras = await this.cache.wrap(
      `extras:${locale}:${id}`,
      async (): Promise<CachedExtras> => {
        const detail = await this.tmdb
          .getMovieDetails(id, {
            language: locale,
            append: ['videos', 'watch/providers', 'reviews'],
            includeVideoLanguage: `${languageOf(locale)},en,null`,
          })
          .catch((error: unknown) => {
            if (error instanceof TmdbHttpError && error.status === 404) {
              throw problems.movieNotFound(id);
            }
            return tmdbUnavailable(error);
          });

        let reviews: CachedExtras['reviews'] = {
          locale,
          total: detail.reviews?.total_results ?? 0,
          results: detail.reviews?.results ?? [],
        };
        if (reviews.total === 0 && locale !== DEFAULT_LOCALE) {
          const english = await this.tmdb.getMovieReviews(id, DEFAULT_LOCALE).catch(() => null);
          if (english && english.total_results > 0) {
            reviews = { locale: DEFAULT_LOCALE, total: english.total_results, results: english.results };
          }
        }

        return {
          videos: detail.videos?.results ?? [],
          providers: detail['watch/providers']?.results ?? {},
          reviews,
        };
      },
      EXTRAS_TTL_MS,
    );

    const resolvedRegion = region ?? defaultRegionFor(locale);
    return {
      trailer: pickTrailer(extras.videos, locale),
      watchProviders: selectWatchProviders(extras.providers, resolvedRegion),
      region: resolvedRegion,
      availableRegions: regionOptions(extras.providers, resolvedRegion, locale),
      reviews: {
        locale: extras.reviews.locale,
        totalResults: extras.reviews.total,
        items: toReviews(extras.reviews.results),
      },
    };
  }

  /** 2–4 movies, every metric aligned per movie — the browser only lays them out. */
  async compare(ids: number[], locale: Locale): Promise<CompareResponse> {
    const [records, ref, genreNames] = await Promise.all([
      Promise.all(ids.map((id) => this.records.get(id))),
      this.reference.get(),
      this.genres.names(locale),
    ]);
    const now = new Date();

    const movies = records.map((record) => {
      const scored = scoreMovie(recordFields(record), ref, now);
      return {
        id: record.id,
        title: localizedTitle(record, locale),
        releaseDate: record.releaseDate,
        posterPath: record.posterPath,
        voteAverage: record.voteAverage,
        voteCount: record.voteCount,
        filmetriksScore: scored.breakdown?.filmetriksScore ?? null,
        eligible: scored.eligible,
        runtime: record.runtime,
        popularity: record.popularity,
        isProvisional: scored.breakdown?.isProvisional ?? false,
        directors: record.directors.map((d) => d.name),
        genres: record.genreIds.map((gid) => genreNames.get(gid) ?? '').filter(Boolean),
        score: toScoreSummary(scored, ref),
        contributions: scored.breakdown?.contributions ?? null,
      };
    });

    return {
      reference: toReferenceSummary(ref),
      movies,
      leaders: {
        filmetriksScore: leadersBy(movies, (m) => m.score?.filmetriksScore),
        quality: leadersBy(movies, (m) => m.score?.qualityScore),
        engagement: leadersBy(movies, (m) => m.score?.engagementPct),
        momentum: leadersBy(movies, (m) => m.score?.momentumPct),
        voteAverage: leadersBy(movies, (m) => m.voteAverage),
        voteCount: leadersBy(movies, (m) => m.voteCount),
      },
    };
  }

  /** Any TMDB list → cards scored against the day's reference, from fields the list already carries. */
  private cards(items: readonly TmdbListItem[], ref: Reference): MovieCard[] {
    const now = new Date();
    return items.map((item) => toMovieCard(item, ref, now));
  }
}
