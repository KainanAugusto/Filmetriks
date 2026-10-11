import { z } from 'zod';

/**
 * Zod schemas for the TMDB responses this project actually consumes.
 *
 * Shapes verified directly against the live API (docs/05-SINCRONIZACAO-TMDB.md)
 * — not assumed from memory.
 * Every response from api.themoviedb.org is untrusted input until it passes
 * through one of these (docs/09-CONVENCOES.md).
 */

/** TMDB returns `""` for an unknown release date instead of omitting the field. */
const dateOrNull = z.preprocess(
  (v) => (v === '' || v === undefined ? null : v),
  z.coerce.date().nullable(),
);

/**
 * TMDB uses `""` (and occasionally `null`) for "no value" in free-text
 * fields. Normalized to `null` at the boundary so nothing downstream has to
 * tell an empty string apart from an absent one — an empty overview is an
 * absent overview (docs/07-I18N.md), never something to render.
 */
const textOrNull = z
  .string()
  .nullish()
  .transform((v) => (v === undefined || v === null || v.trim() === '' ? null : v));

export const tmdbGenreSchema = z.object({
  id: z.number().int(),
  name: z.string(),
});

export const tmdbGenreListResponseSchema = z.object({
  genres: z.array(tmdbGenreSchema),
});
export type TmdbGenreListResponse = z.infer<typeof tmdbGenreListResponseSchema>;

export const tmdbProductionCompanySchema = z.object({
  id: z.number().int(),
  name: z.string(),
  logo_path: z.string().nullable(),
  origin_country: z.string(),
});

export const tmdbCastMemberSchema = z.object({
  id: z.number().int(),
  name: z.string(),
  // Omitted entirely on some real credits (movie 975225's crew, seen
  // 2026-10-08) — absent and null mean the same thing here.
  known_for_department: z.string().nullish().transform((v) => v ?? null),
  profile_path: z.string().nullable(),
  // Defensive: a single malformed character name must not cost the whole
  // movie in a 20k-movie load — normalized to "" (the UI omits empty roles).
  character: z
    .string()
    .nullish()
    .transform((v) => v ?? ''),
  order: z.number().int(),
});

export const tmdbCrewMemberSchema = z.object({
  id: z.number().int(),
  name: z.string(),
  known_for_department: z.string().nullish().transform((v) => v ?? null),
  profile_path: z.string().nullable(),
  department: z.string(),
  job: z.string(),
});

export const tmdbCreditsSchema = z.object({
  cast: z.array(tmdbCastMemberSchema),
  crew: z.array(tmdbCrewMemberSchema),
});

export const tmdbKeywordSchema = z.object({
  id: z.number().int(),
  name: z.string(),
});

export const tmdbKeywordsSchema = z.object({
  keywords: z.array(tmdbKeywordSchema),
});

/**
 * `append_to_response=translations` — every locale's title/overview/tagline
 * in the same response as the canonical en-US detail. This is what lets one
 * cached MovieRecord serve both locales without a second request per movie
 * (docs/03-MODELO-DE-DADOS.md). Untranslated fields come back as `""`.
 */
export const tmdbTranslationSchema = z.object({
  iso_3166_1: z.string(),
  iso_639_1: z.string(),
  data: z.object({
    title: textOrNull.optional(),
    overview: textOrNull.optional(),
    tagline: textOrNull.optional(),
  }),
});
export type TmdbTranslation = z.infer<typeof tmdbTranslationSchema>;

export const tmdbTranslationsSchema = z.object({
  translations: z.array(tmdbTranslationSchema),
});

/** `append_to_response=videos` — trailers, teasers, clips. Only YouTube trailers are ever surfaced. */
export const tmdbVideoSchema = z.object({
  iso_639_1: z.string().nullable(),
  iso_3166_1: z.string().nullable(),
  name: z.string(),
  key: z.string(),
  site: z.string(),
  type: z.string(),
  official: z.boolean(),
  published_at: z.string().nullish(),
});
export type TmdbVideo = z.infer<typeof tmdbVideoSchema>;

export const tmdbVideosSchema = z.object({ results: z.array(tmdbVideoSchema) });

/**
 * `append_to_response=watch/providers` — JustWatch data relayed by TMDB,
 * keyed by ISO 3166-1 region. Attribution to JustWatch is a condition of
 * using it (developer.themoviedb.org/reference/movie-watch-providers).
 */
export const tmdbWatchProviderSchema = z.object({
  provider_id: z.number().int(),
  provider_name: z.string(),
  logo_path: z.string().nullable(),
  display_priority: z.number().int(),
});
export type TmdbWatchProvider = z.infer<typeof tmdbWatchProviderSchema>;

export const tmdbWatchProviderRegionSchema = z.object({
  link: z.string(),
  flatrate: z.array(tmdbWatchProviderSchema).optional(),
  free: z.array(tmdbWatchProviderSchema).optional(),
  ads: z.array(tmdbWatchProviderSchema).optional(),
  rent: z.array(tmdbWatchProviderSchema).optional(),
  buy: z.array(tmdbWatchProviderSchema).optional(),
});
export type TmdbWatchProviderRegion = z.infer<typeof tmdbWatchProviderRegionSchema>;

export const tmdbWatchProvidersSchema = z.object({
  results: z.record(z.string(), tmdbWatchProviderRegionSchema),
});

/** `append_to_response=reviews` and GET /movie/{id}/reviews — TMDB filters these by `language`. */
export const tmdbReviewSchema = z.object({
  id: z.string(),
  author: z.string(),
  author_details: z.object({
    name: z.string().nullish(),
    username: z.string().nullish(),
    avatar_path: z.string().nullish(),
    rating: z.number().nullable(),
  }),
  content: z.string(),
  created_at: z.coerce.date(),
  updated_at: z.coerce.date().nullish(),
  url: z.string().nullish(),
});
export type TmdbReview = z.infer<typeof tmdbReviewSchema>;

export const tmdbReviewsSchema = z.object({
  page: z.number().int(),
  results: z.array(tmdbReviewSchema),
  total_pages: z.number().int(),
  total_results: z.number().int(),
});
export type TmdbReviews = z.infer<typeof tmdbReviewsSchema>;

/**
 * GET /movie/{id}?append_to_response=…
 *
 * Every appended block is optional: the MovieRecord asks for
 * `credits,keywords,translations`, the display-only extras for
 * `videos,watch/providers,reviews` — one schema covers every call shape.
 */
export const tmdbMovieDetailSchema = z.object({
  id: z.number().int(),
  title: z.string(),
  original_title: z.string(),
  overview: textOrNull,
  tagline: textOrNull,
  release_date: dateOrNull,
  runtime: z.number().int().nullable(),
  original_language: z.string(),
  origin_country: z.array(z.string()).default([]),
  poster_path: z.string().nullable(),
  backdrop_path: z.string().nullable(),
  vote_average: z.number(),
  vote_count: z.number().int(),
  popularity: z.number(),
  adult: z.boolean(),
  video: z.boolean(),
  genres: z.array(tmdbGenreSchema),
  production_companies: z.array(tmdbProductionCompanySchema),
  credits: tmdbCreditsSchema.optional(),
  keywords: tmdbKeywordsSchema.optional(),
  translations: tmdbTranslationsSchema.optional(),
  videos: tmdbVideosSchema.optional(),
  'watch/providers': tmdbWatchProvidersSchema.optional(),
  reviews: tmdbReviewsSchema.optional(),
});
export type TmdbMovieDetail = z.infer<typeof tmdbMovieDetailSchema>;

/** One item of GET /discover/movie's `results` array — a lighter shape than movie detail. */
export const tmdbDiscoverMovieSchema = z.object({
  id: z.number().int(),
  title: z.string(),
  original_title: z.string(),
  overview: z.string().nullable(),
  release_date: dateOrNull,
  original_language: z.string(),
  poster_path: z.string().nullable(),
  backdrop_path: z.string().nullable(),
  vote_average: z.number(),
  vote_count: z.number().int(),
  popularity: z.number(),
  adult: z.boolean(),
  video: z.boolean(),
  genre_ids: z.array(z.number().int()),
});
export type TmdbDiscoverMovie = z.infer<typeof tmdbDiscoverMovieSchema>;

export const tmdbDiscoverResponseSchema = z.object({
  page: z.number().int(),
  results: z.array(tmdbDiscoverMovieSchema),
  total_pages: z.number().int(),
  total_results: z.number().int(),
});
export type TmdbDiscoverResponse = z.infer<typeof tmdbDiscoverResponseSchema>;

/**
 * GET /movie/now_playing — a discover call behind the scenes (release types
 * 2|3 inside a rolling date window, by popularity), per the official docs.
 * `dates` is that window; results share the discover item shape.
 */
export const tmdbNowPlayingResponseSchema = tmdbDiscoverResponseSchema.extend({
  dates: z.object({ minimum: z.string(), maximum: z.string() }),
});
export type TmdbNowPlayingResponse = z.infer<typeof tmdbNowPlayingResponseSchema>;

/** GET /search/person. `known_for` mixes movies and TV; only movie titles are ever used (TV is out of scope). */
export const tmdbPersonSearchResponseSchema = z.object({
  page: z.number().int(),
  total_pages: z.number().int(),
  total_results: z.number().int(),
  results: z.array(
    z.object({
      id: z.number().int(),
      name: z.string(),
      profile_path: z.string().nullable(),
      known_for_department: z.string().nullish().transform((v) => v ?? null),
      adult: z.boolean().optional(),
      known_for: z
        .array(
          z.object({
            media_type: z.string().optional(),
            title: z.string().optional(),
          }),
        )
        .default([]),
    }),
  ),
});
export type TmdbPersonSearchResponse = z.infer<typeof tmdbPersonSearchResponseSchema>;

/** GET /configuration/languages. */
export const tmdbLanguagesResponseSchema = z.array(
  z.object({ iso_639_1: z.string(), english_name: z.string() }),
);
export type TmdbLanguagesResponse = z.infer<typeof tmdbLanguagesResponseSchema>;

/** GET /configuration/countries — the full ISO 3166-1 list TMDB itself recognises (251 entries as of 2026-10). */
export const tmdbCountriesResponseSchema = z.array(
  z.object({
    iso_3166_1: z.string(),
    english_name: z.string(),
  }),
);
export type TmdbCountriesResponse = z.infer<typeof tmdbCountriesResponseSchema>;

/**
 * GET /person/{id}/movie_credits. Cast items are movie-shaped (identical
 * fields to a /discover/movie result) plus `character`/`order`; crew items
 * are the same movie shape plus `department`/`job` — confirmed against the
 * official cast schema and a third-party mirror of the crew schema (the
 * official docs page truncated before the crew example).
 */
export const tmdbPersonCastCreditSchema = tmdbDiscoverMovieSchema.extend({
  character: z
    .string()
    .nullish()
    .transform((v) => v ?? ''),
  credit_id: z.string(),
  order: z.number().int(),
});
export type TmdbPersonCastCredit = z.infer<typeof tmdbPersonCastCreditSchema>;

export const tmdbPersonCrewCreditSchema = tmdbDiscoverMovieSchema.extend({
  credit_id: z.string(),
  department: z.string(),
  job: z.string(),
});
export type TmdbPersonCrewCredit = z.infer<typeof tmdbPersonCrewCreditSchema>;

export const tmdbPersonMovieCreditsSchema = z.object({
  // Present on GET /person/{id}/movie_credits, absent when the same block
  // comes through `append_to_response=movie_credits` — found against the
  // live API on 2026-10-08 (every person page 503'd until this was optional).
  id: z.number().int().optional(),
  cast: z.array(tmdbPersonCastCreditSchema),
  crew: z.array(tmdbPersonCrewCreditSchema),
});
export type TmdbPersonMovieCredits = z.infer<typeof tmdbPersonMovieCreditsSchema>;

/**
 * GET /person/{id}?append_to_response=movie_credits. `movie_credits` is
 * optional in the schema for the same reason credits/keywords are optional
 * on movie detail — a plain GET /person/{id} without the append omits it.
 */
/** `append_to_response=translations` on a person — only the biography is translated. */
export const tmdbPersonTranslationsSchema = z.object({
  translations: z.array(
    z.object({
      iso_3166_1: z.string(),
      iso_639_1: z.string(),
      data: z.object({ biography: textOrNull.optional() }),
    }),
  ),
});

export const tmdbPersonDetailSchema = z.object({
  id: z.number().int(),
  name: z.string(),
  biography: textOrNull,
  profile_path: z.string().nullable(),
  known_for_department: z.string().nullish().transform((v) => v ?? null),
  birthday: dateOrNull.optional(),
  deathday: dateOrNull.optional(),
  place_of_birth: textOrNull.optional(),
  movie_credits: tmdbPersonMovieCreditsSchema.optional(),
  translations: tmdbPersonTranslationsSchema.optional(),
});
export type TmdbPersonDetail = z.infer<typeof tmdbPersonDetailSchema>;
