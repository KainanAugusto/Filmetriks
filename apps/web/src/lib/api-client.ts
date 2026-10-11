import type { ZodType } from 'zod';
import {
  countryDetailSchema,
  movieExtrasSchema,
  personSearchResponseSchema,
  searchResponseSchema,
  type CountryDetail,
  type Locale,
  type MovieExtras,
  type PersonSearchResponse,
  type SearchResponse,
} from 'shared';

import { ApiError, query, toApiError } from './api-error';

/**
 * Browser-side API client — the counterpart to `lib/api.ts`, which only
 * runs on the server. Used by the interactive pieces (header search, the
 * /discover and /compare pickers, the map's detail panel, the watch-region
 * switch). Same rule as everywhere else (docs/01-ARQUITETURA.md): only ever
 * talks to our own API, never TMDB — hence `NEXT_PUBLIC_API_URL`.
 */

const API_URL = process.env.NEXT_PUBLIC_API_URL ??
  (process.env.NODE_ENV === 'production'
    ? `${process.env.NEXT_PUBLIC_BASE_PATH ?? ''}/api`
    : 'http://localhost:3001');

async function request<T>(path: string, schema: ZodType<T>, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    const timeout = AbortSignal.timeout(30_000);
    response = await fetch(`${API_URL}${path}`, {
      ...init,
      signal: init?.signal ? AbortSignal.any([init.signal, timeout]) : timeout,
      cache: 'no-store',
    });
  } catch (cause) {
    if (init?.signal?.aborted) throw cause;
    throw new ApiError(`Could not reach the API at ${API_URL}${path}.`, { cause });
  }
  if (!response.ok) throw await toApiError(response, path);

  const parsed = schema.safeParse(await response.json());
  if (!parsed.success) {
    throw new ApiError(`Response for ${path} did not match the shared contract.`);
  }
  return parsed.data;
}

export const searchMoviesClient = (q: string, locale: Locale, signal?: AbortSignal): Promise<SearchResponse> =>
  request(`/movies/search${query({ q, page: 1, locale })}`, searchResponseSchema, { signal });

export const searchPeopleClient = (q: string, locale: Locale, signal?: AbortSignal): Promise<PersonSearchResponse> =>
  request(`/people/search${query({ q, page: 1, locale })}`, personSearchResponseSchema, { signal });

export const fetchMovieExtrasClient = (
  id: number,
  locale: Locale,
  region: string,
  signal?: AbortSignal,
): Promise<MovieExtras> =>
  request(`/movies/${id}/extras${query({ locale, region })}`, movieExtrasSchema, { signal });

export const fetchCountryDetailClient = (code: string, locale: Locale, signal?: AbortSignal): Promise<CountryDetail> =>
  request(`/analytics/countries/${code}${query({ locale })}`, countryDetailSchema, { signal });
