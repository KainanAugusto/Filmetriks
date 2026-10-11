import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
// p-limit is pinned to 3.1.0 for CommonJS compatibility (CLAUDE.md) and ships
// its types via `export =`, so the namespace-import form is the correct way
// to both call it and reference `pLimit.Limit` as a type — not a stray CJS habit.
// eslint-disable-next-line @typescript-eslint/no-require-imports
import pLimit = require('p-limit');

import { RateGate } from './rate-gate';
import {
  tmdbCountriesResponseSchema,
  tmdbDiscoverResponseSchema,
  tmdbGenreListResponseSchema,
  tmdbLanguagesResponseSchema,
  tmdbMovieDetailSchema,
  tmdbNowPlayingResponseSchema,
  tmdbPersonDetailSchema,
  tmdbPersonSearchResponseSchema,
  tmdbReviewsSchema,
  type TmdbCountriesResponse,
  type TmdbPersonSearchResponse,
  type TmdbDiscoverResponse,
  type TmdbGenreListResponse,
  type TmdbLanguagesResponse,
  type TmdbMovieDetail,
  type TmdbNowPlayingResponse,
  type TmdbPersonDetail,
  type TmdbReviews,
} from './tmdb.types';

const BASE_URL = 'https://api.themoviedb.org/3';
const TIMEOUT_MS = 10_000;
const MAX_ATTEMPTS = 5;
const RETRY_DELAYS_MS = [1000, 2000, 4000, 8000, 16000];

type TmdbResponse =
  | { ok: true; status: number; data: unknown }
  | { ok: false; status: number; detail: string };

/**
 * Thrown only when TMDB actually answered with a non-2xx status — as
 * opposed to a network failure, timeout, or missing-credentials error,
 * which stay plain `Error`. Callers use `status` to tell "TMDB said 404"
 * (our 404 movie-not-found) apart from everything else (our 503
 * tmdb-unavailable) — see docs/04-API-CONTRATO.md's error taxonomy.
 */
export class TmdbHttpError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = 'TmdbHttpError';
  }
}

export interface DiscoverMoviesParams {
  page: number;
  primaryReleaseYear?: number;
  /** `YYYY-MM-DD`, inclusive — `primary_release_date.gte`. */
  primaryReleaseDateGte?: string;
  /** `YYYY-MM-DD`, inclusive — `primary_release_date.lte`. */
  primaryReleaseDateLte?: string;
  voteCountGte?: number;
  voteAverageGte?: number;
  withOriginCountry?: string;
  withOriginalLanguage?: string;
  /** Genre ids, AND-ed (`,`). */
  withGenres?: readonly number[];
  /** Keyword ids, OR-ed (`|`) — "shares any of these". */
  withAnyKeywords?: readonly number[];
  sortBy?: 'popularity.desc' | 'popularity.asc' | 'vote_average.desc' | 'vote_count.desc';
  language?: string;
  includeAdult?: boolean;
  includeVideo?: boolean;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** The `/discover/movie` query string shared by enumeration and count-only callers. */
function discoverQuery(
  params: Omit<DiscoverMoviesParams, 'page'>,
  page: number,
): Record<string, string> {
  const query: Record<string, string> = { page: String(page) };
  if (params.primaryReleaseYear !== undefined) {
    query.primary_release_year = String(params.primaryReleaseYear);
  }
  if (params.primaryReleaseDateGte !== undefined) {
    query['primary_release_date.gte'] = params.primaryReleaseDateGte;
  }
  if (params.primaryReleaseDateLte !== undefined) {
    query['primary_release_date.lte'] = params.primaryReleaseDateLte;
  }
  if (params.voteCountGte !== undefined) {
    query['vote_count.gte'] = String(params.voteCountGte);
  }
  if (params.voteAverageGte !== undefined) {
    query['vote_average.gte'] = String(params.voteAverageGte);
  }
  if (params.withOriginCountry !== undefined) {
    query.with_origin_country = params.withOriginCountry;
  }
  if (params.withOriginalLanguage !== undefined) {
    query.with_original_language = params.withOriginalLanguage;
  }
  if (params.withGenres?.length) query.with_genres = params.withGenres.join(',');
  if (params.withAnyKeywords?.length) query.with_keywords = params.withAnyKeywords.join('|');
  if (params.sortBy !== undefined) query.sort_by = params.sortBy;
  if (params.language !== undefined) query.language = params.language;
  query.include_adult = String(params.includeAdult ?? false);
  query.include_video = String(params.includeVideo ?? false);
  return query;
}

/**
 * The only place in the project that talks to api.themoviedb.org
 * (docs/05-SINCRONIZACAO-TMDB.md). Owns rate limiting, retry, timeout and
 * response validation — callers get parsed, typed data or a thrown error,
 * never a raw fetch Response.
 */
@Injectable()
export class TmdbClientService {
  private readonly logger = new Logger(TmdbClientService.name);
  private readonly limit: pLimit.Limit;
  private readonly rateGate: RateGate;
  private upstreamStatus: 'up' | 'down' | 'unknown' = 'unknown';

  constructor(private readonly config: ConfigService) {
    const concurrency = Number(this.config.get('TMDB_CONCURRENCY') ?? 10);
    const maxRps = Number(this.config.get('TMDB_MAX_RPS') ?? 20);
    this.limit = pLimit(concurrency);
    this.rateGate = new RateGate(maxRps);
  }

  async getMovieDetails(
    id: number,
    opts: {
      language?: string;
      append?: string[];
      /** Comma-separated ISO 639-1 codes (`null` = no language) for appended videos. */
      includeVideoLanguage?: string;
    } = {},
  ): Promise<TmdbMovieDetail> {
    const params: Record<string, string> = {};
    if (opts.language) params.language = opts.language;
    if (opts.append?.length) params.append_to_response = opts.append.join(',');
    if (opts.includeVideoLanguage) {
      params.include_video_language = opts.includeVideoLanguage;
    }
    const data = await this.request(`/movie/${id}`, params);
    return tmdbMovieDetailSchema.parse(data);
  }

  /** GET /movie/{id}/reviews — filtered server-side by `language`. */
  async getMovieReviews(
    id: number,
    language: string,
    page = 1,
  ): Promise<TmdbReviews> {
    const data = await this.request(`/movie/${id}/reviews`, {
      language,
      page: String(page),
    });
    return tmdbReviewsSchema.parse(data);
  }

  /** GET /search/person — people search for the header search and /compare. */
  async searchPeople(
    query: string,
    page: number,
    language?: string,
  ): Promise<TmdbPersonSearchResponse> {
    const params: Record<string, string> = {
      query,
      page: String(page),
      include_adult: 'false',
    };
    if (language) params.language = language;
    const data = await this.request('/search/person', params);
    return tmdbPersonSearchResponseSchema.parse(data);
  }

  /** GET /movie/now_playing — what is actually in theaters in `region` right now. */
  async getNowPlaying(
    region: string,
    language: string,
    page = 1,
  ): Promise<TmdbNowPlayingResponse> {
    const data = await this.request('/movie/now_playing', {
      region,
      language,
      page: String(page),
    });
    return tmdbNowPlayingResponseSchema.parse(data);
  }

  /** GET /trending/movie/{window} — TMDB's own attention ranking, today or this week. */
  async getTrending(
    window: 'day' | 'week',
    language: string,
    page = 1,
  ): Promise<TmdbDiscoverResponse> {
    const data = await this.request(`/trending/movie/${window}`, {
      language,
      page: String(page),
    });
    return tmdbDiscoverResponseSchema.parse(data);
  }

  /**
   * GET /movie/{id}/recommendations — TMDB's co-preference list. Used as one
   * of the two candidate sources for Rule 2 (the other is shared keywords);
   * the ranking shown is always our own explainable similarity, never
   * TMDB's order. (`/movie/{id}/similar` was evaluated and rejected: for
   * Interstellar on 2026-10-08 it returned Frankenstein films.)
   */
  async getRecommendations(
    id: number,
    language: string,
    page = 1,
  ): Promise<TmdbDiscoverResponse> {
    const data = await this.request(`/movie/${id}/recommendations`, {
      language,
      page: String(page),
    });
    return tmdbDiscoverResponseSchema.parse(data);
  }

  /** GET /movie/top_rated — TMDB's own rating ranking; one of the home's candidate pools. */
  async getTopRated(language: string, page = 1): Promise<TmdbDiscoverResponse> {
    const data = await this.request('/movie/top_rated', { language, page: String(page) });
    return tmdbDiscoverResponseSchema.parse(data);
  }

  /** GET /configuration/languages — the ISO 639-1 codes TMDB knows. */
  async getLanguages(): Promise<TmdbLanguagesResponse> {
    const data = await this.request('/configuration/languages', {});
    return tmdbLanguagesResponseSchema.parse(data);
  }

  /** GET /configuration/countries — the region list `/analytics/countries` counts over. */
  async getCountries(): Promise<TmdbCountriesResponse> {
    const data = await this.request('/configuration/countries', {});
    return tmdbCountriesResponseSchema.parse(data);
  }

  /**
   * GET /person/{id}?append_to_response=movie_credits,translations — the
   * only source for /people/:id, read live like everything else
   * (docs/01-ARQUITETURA.md).
   */
  async getPersonDetails(
    id: number,
    opts: { language?: string; append?: string[] } = {},
  ): Promise<TmdbPersonDetail> {
    const params: Record<string, string> = {};
    if (opts.language) params.language = opts.language;
    if (opts.append?.length) params.append_to_response = opts.append.join(',');
    const data = await this.request(`/person/${id}`, params);
    return tmdbPersonDetailSchema.parse(data);
  }

  /**
   * GET /search/movie. Result items share the exact shape of
   * /discover/movie's results (verified against the live API), so the same
   * schema and type cover both.
   */
  async searchMovies(
    query: string,
    page: number,
    language?: string,
  ): Promise<TmdbDiscoverResponse> {
    const params: Record<string, string> = { query, page: String(page) };
    if (language) params.language = language;
    const data = await this.request('/search/movie', params);
    return tmdbDiscoverResponseSchema.parse(data);
  }

  /**
   * GET /discover/movie — one page. Only 500 pages of any query are
   * reachable and `total_results` saturates at 20,001; callers that need a
   * count go through DiscoverCounter (docs/05-SINCRONIZACAO-TMDB.md).
   */
  async discoverMovies(
    params: DiscoverMoviesParams,
  ): Promise<TmdbDiscoverResponse> {
    const data = await this.request(
      '/discover/movie',
      discoverQuery(params, params.page),
    );
    return tmdbDiscoverResponseSchema.parse(data);
  }

  /**
   * Just `total_results` from page 1 of `/discover/movie`. Saturates at
   * 20,001 — use DiscoverCounter, which slices around the cap, for any
   * count that can be large (docs/05-SINCRONIZACAO-TMDB.md).
   */
  async getMovieCount(
    params: Omit<DiscoverMoviesParams, 'page'>,
  ): Promise<number> {
    const data = await this.request('/discover/movie', discoverQuery(params, 1));
    return tmdbDiscoverResponseSchema.parse(data).total_results;
  }

  async getGenres(language = 'en-US'): Promise<TmdbGenreListResponse> {
    const data = await this.request('/genre/movie/list', { language });
    return tmdbGenreListResponseSchema.parse(data);
  }

  /** Passive diagnostic: never generates a TMDB request or enters its rate queue. */
  peekStatus(): 'up' | 'down' | 'unknown' {
    if (!this.config.get('TMDB_ACCESS_TOKEN') && !this.config.get('TMDB_API_KEY')) {
      return 'down';
    }
    return this.upstreamStatus;
  }

  private request(path: string, query: Record<string, string>): Promise<unknown> {
    return this.limit(() => this.requestWithRetry(path, query)).then(
      (data) => {
        this.upstreamStatus = 'up';
        return data;
      },
      (error: unknown) => {
        // A missing movie is a valid answer, rather than an upstream outage.
        this.upstreamStatus = error instanceof TmdbHttpError && error.status === 404
          ? 'up'
          : 'down';
        throw error;
      },
    );
  }

  private buildUrl(path: string, query: Record<string, string>): URL {
    const url = new URL(BASE_URL + path);
    for (const [key, value] of Object.entries(query)) {
      url.searchParams.set(key, value);
    }

    const accessToken = this.config.get<string>('TMDB_ACCESS_TOKEN');
    const apiKey = this.config.get<string>('TMDB_API_KEY');
    if (!accessToken && !apiKey) {
      throw new Error(
        'Neither TMDB_ACCESS_TOKEN nor TMDB_API_KEY is set — see .env.example. ' +
          'The API still boots without one, but every data route answers 503 tmdb-unavailable.',
      );
    }
    if (!accessToken && apiKey) {
      url.searchParams.set('api_key', apiKey);
    }

    return url;
  }

  private async fetchWithTimeout(url: URL, isLastAttempt: boolean): Promise<TmdbResponse> {
    const accessToken = this.config.get<string>('TMDB_ACCESS_TOKEN');
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      const response = await fetch(url, {
        headers: {
          Accept: 'application/json',
          ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
        },
        signal: controller.signal,
      });

      // Fetch resolves after headers: keep the timeout alive while reading
      // the body too, otherwise a stalled stream occupies a slot forever.
      if (response.ok) {
        return { ok: true, status: response.status, data: await response.json() };
      }
      if ((response.status === 429 || response.status >= 500) && !isLastAttempt) {
        await response.body?.cancel();
        return { ok: false, status: response.status, detail: '' };
      }
      return { ok: false, status: response.status, detail: await response.text() };
    } finally {
      clearTimeout(timeout);
    }
  }

  private async requestWithRetry(
    path: string,
    query: Record<string, string>,
  ): Promise<unknown> {
    const url = this.buildUrl(path, query);

    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
      const isLastAttempt = attempt === MAX_ATTEMPTS;
      await this.rateGate.acquire();
      const start = Date.now();

      let response: TmdbResponse;
      try {
        response = await this.fetchWithTimeout(url, isLastAttempt);
      } catch (error) {
        const durationMs = Date.now() - start;
        const message = error instanceof Error ? error.message : String(error);
        this.logger.warn(
          `${path} request error after ${durationMs}ms (attempt ${attempt}/${MAX_ATTEMPTS}): ${message}`,
        );
        if (isLastAttempt) throw error;
        await sleep(RETRY_DELAYS_MS[attempt - 1]!);
        continue;
      }

      const durationMs = Date.now() - start;

      if (response.ok) {
        this.logger.debug(`${path} -> ${response.status} (${durationMs}ms)`);
        return response.data;
      }

      const retriable = response.status === 429 || response.status >= 500;
      if (retriable && !isLastAttempt) {
        this.logger.warn(
          `${path} -> ${response.status} (${durationMs}ms), retrying (${attempt}/${MAX_ATTEMPTS})`,
        );
        await sleep(RETRY_DELAYS_MS[attempt - 1]!);
        continue;
      }

      if (retriable) {
        this.logger.error(`${path} -> ${response.status} (${durationMs}ms), giving up`);
      } else {
        // A 404 for an unknown id is an answer, not an outage — the caller maps it to movie-not-found.
        this.logger.debug(`${path} -> ${response.status} (${durationMs}ms)`);
      }
      throw new TmdbHttpError(
        `TMDB ${response.status} on ${path}: ${response.detail}`,
        response.status,
      );
    }

    // Unreachable in practice — every loop iteration returns or throws.
    throw new Error(`Exhausted retries for ${path}`);
  }
}
