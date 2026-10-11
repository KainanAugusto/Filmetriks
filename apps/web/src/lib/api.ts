import type { ZodType } from 'zod';
import {
  analyticsGenresResponseSchema,
  analyticsOverviewSchema,
  compareResponseSchema,
  countriesResponseSchema,
  countryDetailSchema,
  genreListResponseSchema,
  healthResponseSchema,
  languagesResponseSchema,
  movieDetailSchema,
  movieExtrasSchema,
  nowPlayingResponseSchema,
  personDetailSchema,
  personSearchResponseSchema,
  recommendationsResponseSchema,
  releasesPerYearResponseSchema,
  scoreBreakdownSchema,
  searchResponseSchema,
  similarMoviesResponseSchema,
  type AnalyticsGenresResponse,
  type AnalyticsOverview,
  type CompareResponse,
  type CountriesResponse,
  type CountryDetail,
  type GenreListResponse,
  type HealthResponse,
  type LanguagesResponse,
  type Locale,
  type MovieDetail,
  type MovieExtras,
  type NowPlayingResponse,
  type PersonDetail,
  type PersonSearchResponse,
  type RecommendationsResponse,
  type ReleasesPerYearResponse,
  type ScoreBreakdown,
  type SearchResponse,
  type SimilarMoviesResponse,
} from 'shared';

import { ApiError, query, toApiError } from './api-error';

export { ApiError } from './api-error';

/**
 * Server-side API client.
 *
 * The frontend never calls TMDB (docs/01-ARQUITETURA.md) — every read goes
 * through our own API. Responses are validated with the shared schemas, so a
 * contract drift surfaces here rather than as a render crash downstream.
 */

const API_URL = process.env.API_URL ?? 'http://localhost:3001';

/**
 * GET + validate. `revalidate` is Next's data cache in seconds (0 = always
 * fresh) and mirrors the API's own TTL for that route (docs/04-API-CONTRATO.md).
 */
async function get<T>(path: string, schema: ZodType<T>, revalidate: number): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_URL}${path}`, { next: { revalidate }, signal: AbortSignal.timeout(30_000) });
  } catch (cause) {
    // Keep the original network error attached — "could not reach the API" on
    // its own is not enough to diagnose DNS vs refused vs timeout.
    throw new ApiError(`Could not reach the API at ${API_URL}${path}.`, { cause });
  }

  if (!response.ok) throw await toApiError(response, path);

  const parsed = schema.safeParse(await response.json());
  if (!parsed.success) {
    throw new ApiError(`Response for ${path} did not match the shared contract.`, {
      cause: parsed.error,
    });
  }
  return parsed.data;
}

export const fetchHealth = (): Promise<HealthResponse> =>
  get('/health', healthResponseSchema, 300);

export const fetchMovie = (id: number, locale: Locale): Promise<MovieDetail> =>
  get(`/movies/${id}${query({ locale })}`, movieDetailSchema, 300);

export const fetchMovieScore = (id: number): Promise<ScoreBreakdown> =>
  get(`/movies/${id}/score`, scoreBreakdownSchema, 300);

export const fetchSimilarMovies = (id: number, locale: Locale): Promise<SimilarMoviesResponse> =>
  get(`/movies/${id}/similar${query({ locale })}`, similarMoviesResponseSchema, 3600);

export const fetchMovieExtras = (
  id: number,
  locale: Locale,
  region?: string,
): Promise<MovieExtras> =>
  get(`/movies/${id}/extras${query({ locale, region })}`, movieExtrasSchema, 3600);

export const fetchNowPlaying = (locale: Locale): Promise<NowPlayingResponse> =>
  get(`/movies/now-playing${query({ locale })}`, nowPlayingResponseSchema, 3600);

export const fetchCompare = (ids: number[], locale: Locale): Promise<CompareResponse> =>
  get(`/movies/compare${query({ ids: ids.join(','), locale })}`, compareResponseSchema, 1800);

export const searchMovies = (q: string, page: number, locale: Locale): Promise<SearchResponse> =>
  get(`/movies/search${query({ q, page, locale })}`, searchResponseSchema, 300);

export const searchPeople = (
  q: string,
  page: number,
  locale: Locale,
): Promise<PersonSearchResponse> =>
  get(`/people/search${query({ q, page, locale })}`, personSearchResponseSchema, 300);

export const fetchPerson = (id: number, locale: Locale): Promise<PersonDetail> =>
  get(`/people/${id}${query({ locale })}`, personDetailSchema, 3600);

export const fetchAnalyticsOverview = (locale: Locale): Promise<AnalyticsOverview> =>
  get(`/analytics/overview${query({ locale })}`, analyticsOverviewSchema, 600);

export const fetchAnalyticsGenres = (params: {
  fromYear?: number;
  toYear?: number;
  language?: string;
  locale: Locale;
}): Promise<AnalyticsGenresResponse> =>
  get(`/analytics/genres${query(params)}`, analyticsGenresResponseSchema, 3600);

export const fetchLanguages = (locale: Locale): Promise<LanguagesResponse> =>
  get(`/analytics/languages${query({ locale })}`, languagesResponseSchema, 86_400);

export const fetchReleasesPerYear = (
  fromYear?: number,
  toYear?: number,
): Promise<ReleasesPerYearResponse> =>
  get(
    `/analytics/releases-per-year${query({ fromYear, toYear })}`,
    releasesPerYearResponseSchema,
    86_400,
  );

export const fetchCountries = (locale: Locale, limit?: number): Promise<CountriesResponse> =>
  get(`/analytics/countries${query({ locale, limit })}`, countriesResponseSchema, 86_400);

export const fetchCountryDetail = (code: string, locale: Locale): Promise<CountryDetail> =>
  get(`/analytics/countries/${code}${query({ locale })}`, countryDetailSchema, 3600);

export const fetchGenres = (locale: Locale): Promise<GenreListResponse> =>
  get(`/genres${query({ locale })}`, genreListResponseSchema, 86_400);

/** POST /recommendations — never cached by Next; the API caches each pick's similarity rows instead. */
export async function fetchRecommendations(movieIds: number[], locale: Locale): Promise<RecommendationsResponse> {
  const path = `/recommendations${query({ locale })}`;
  let response: Response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ movieIds }),
      cache: 'no-store',
      signal: AbortSignal.timeout(60_000),
    });
  } catch (cause) {
    throw new ApiError(`Could not reach the API at ${API_URL}${path}.`, { cause });
  }
  if (!response.ok) throw await toApiError(response, path);
  const parsed = recommendationsResponseSchema.safeParse(await response.json());
  if (!parsed.success) {
    throw new ApiError(`Response for ${path} did not match the shared contract.`, { cause: parsed.error });
  }
  return parsed.data;
}
