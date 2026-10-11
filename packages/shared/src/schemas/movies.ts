import { z } from 'zod';

import { DEFAULT_LOCALE, localeSchema, referenceSummarySchema, searchPageSchema } from './common.js';

/**
 * Movie resource contracts. Spec: docs/04-API-CONTRATO.md.
 *
 * Every movie is read live from TMDB through the API (no database —
 * docs/adr/0008-somente-api-sem-banco.md). `eligible` is Rule 4 applied to
 * the movie's own TMDB data: only eligible movies get a Filmetriks Score;
 * the rest are shown "out of competition", never with an invented number.
 */

export const movieCardSchema = z.object({
  id: z.number().int(),
  title: z.string(),
  releaseDate: z.coerce.date().nullable(),
  posterPath: z.string().nullable(),
  voteAverage: z.number(),
  voteCount: z.number().int(),
  /** null when the movie isn't eligible — never 0, which would be a real (bad) score. */
  filmetriksScore: z.number().nullable(),
  eligible: z.boolean(),
});
export type MovieCard = z.infer<typeof movieCardSchema>;

export const searchResponseSchema = z.object({
  page: z.number().int(),
  totalPages: z.number().int(),
  totalResults: z.number().int(),
  results: z.array(movieCardSchema),
});
export type SearchResponse = z.infer<typeof searchResponseSchema>;

export const movieGenreRefSchema = z.object({
  id: z.number().int(),
  name: z.string(),
});

export const castMemberSchema = z.object({
  id: z.number().int(),
  name: z.string(),
  character: z.string(),
  profilePath: z.string().nullable(),
  order: z.number().int(),
});
export type CastMember = z.infer<typeof castMemberSchema>;

export const crewMemberSchema = z.object({
  id: z.number().int(),
  name: z.string(),
  profilePath: z.string().nullable(),
});
export type CrewMember = z.infer<typeof crewMemberSchema>;

export const movieScoreSummarySchema = z.object({
  filmetriksScore: z.number(),
  /** `Q`, 0–10. */
  qualityScore: z.number(),
  /** `E`, 0–1. */
  engagementPct: z.number(),
  /** `M`, 0–1. */
  momentumPct: z.number(),
  /** `C` of that reference — where the audience-rating rule marks the mean. */
  corpusMean: z.number(),
  /** The daily reference this score was measured against. */
  referenceComputedAt: z.coerce.date(),
});
export type MovieScoreSummary = z.infer<typeof movieScoreSummarySchema>;

/**
 * The en-US synopsis, sent only when the requested locale has none — so the
 * UI can show it *with* an explicit "available in English only" label
 * (docs/07-I18N.md) instead of either hiding it or passing it off as
 * translated.
 */
export const overviewFallbackSchema = z.object({
  locale: localeSchema,
  text: z.string(),
});
export type OverviewFallback = z.infer<typeof overviewFallbackSchema>;

export const movieDetailSchema = z.object({
  id: z.number().int(),
  title: z.string(),
  originalTitle: z.string(),
  /** Null when TMDB has no synopsis in the requested locale — never backfilled with English. See docs/07-I18N.md. */
  overview: z.string().nullable(),
  /** Set only when `overview` is null and the en-US synopsis exists. */
  overviewFallback: overviewFallbackSchema.nullable(),
  /** Requested locale only — a tagline is never silently shown in another language. */
  tagline: z.string().nullable(),
  releaseDate: z.coerce.date().nullable(),
  runtime: z.number().int().nullable(),
  originalLanguage: z.string(),
  originCountry: z.array(z.string()),
  posterPath: z.string().nullable(),
  backdropPath: z.string().nullable(),
  genres: z.array(movieGenreRefSchema),
  voteAverage: z.number(),
  voteCount: z.number().int(),
  popularity: z.number(),
  eligible: z.boolean(),
  isProvisional: z.boolean(),
  /** null when not eligible (fewer than 100 votes, or no release date). */
  score: movieScoreSummarySchema.nullable(),
  cast: z.array(castMemberSchema),
  directors: z.array(crewMemberSchema),
});
export type MovieDetail = z.infer<typeof movieDetailSchema>;

// ── GET /movies/:id/extras ──────────────────────────────────
// Display-only TMDB data: trailer, where to watch, user reviews.

export const trailerSchema = z.object({
  /** YouTube video key. */
  key: z.string(),
  name: z.string(),
  /** ISO 639-1 of the video, when TMDB knows it. */
  language: z.string().nullable(),
  official: z.boolean(),
  publishedAt: z.coerce.date().nullable(),
});
export type Trailer = z.infer<typeof trailerSchema>;

export const watchProviderSchema = z.object({
  id: z.number().int(),
  name: z.string(),
  logoPath: z.string().nullable(),
});
export type WatchProvider = z.infer<typeof watchProviderSchema>;

/** JustWatch data relayed by TMDB — attribution to JustWatch is mandatory wherever this renders. */
export const watchProvidersSchema = z.object({
  region: z.string(),
  /** TMDB's watch page for this movie in this region. */
  link: z.string(),
  flatrate: z.array(watchProviderSchema),
  free: z.array(watchProviderSchema),
  ads: z.array(watchProviderSchema),
  rent: z.array(watchProviderSchema),
  buy: z.array(watchProviderSchema),
});
export type WatchProviders = z.infer<typeof watchProvidersSchema>;

export const reviewSchema = z.object({
  id: z.string(),
  author: z.string(),
  /** The reviewer's own 0–10 rating, when they gave one. */
  rating: z.number().nullable(),
  /** Plain text, at most ~1200 characters; `isTruncated` says whether the full review continues on TMDB. */
  excerpt: z.string(),
  isTruncated: z.boolean(),
  createdAt: z.coerce.date(),
  url: z.string().nullable(),
});
export type Review = z.infer<typeof reviewSchema>;

export const movieExtrasSchema = z.object({
  trailer: trailerSchema.nullable(),
  /** null when no provider lists the movie in `region`. */
  watchProviders: watchProvidersSchema.nullable(),
  /** The region `watchProviders` answers for — the requested one, or the locale's default. */
  region: z.string(),
  /**
   * Regions with at least one provider, plus `region` itself — named and
   * sorted in the request locale by the API, so the switch renders as-is.
   */
  availableRegions: z.array(z.object({ code: z.string(), name: z.string() })),
  reviews: z.object({
    /** Language the items are in — differs from the request locale when none exist in it. */
    locale: localeSchema,
    totalResults: z.number().int(),
    items: z.array(reviewSchema),
  }),
});
export type MovieExtras = z.infer<typeof movieExtrasSchema>;

export const regionQuerySchema = z.object({
  locale: localeSchema.default(DEFAULT_LOCALE),
  /** ISO 3166-1 alpha-2; defaults from the locale (pt-BR → BR, en-US → US). */
  region: z
    .string()
    .regex(/^[A-Za-z]{2}$/, 'region must be an ISO 3166-1 alpha-2 code.')
    .transform((v) => v.toUpperCase())
    .optional(),
});
export type RegionQuery = z.infer<typeof regionQuerySchema>;

// ── GET /movies/now-playing · GET /movies/trending ─────────

export const nowPlayingResponseSchema = z.object({
  region: z.string(),
  /** TMDB's release window for "now playing" in that region. */
  dates: z.object({ minimum: z.coerce.date(), maximum: z.coerce.date() }),
  results: z.array(movieCardSchema),
});
export type NowPlayingResponse = z.infer<typeof nowPlayingResponseSchema>;

export const movieListResponseSchema = z.object({
  results: z.array(movieCardSchema),
});
export type MovieListResponse = z.infer<typeof movieListResponseSchema>;

// ── GET /movies/:id/score ──────────────────────────────────

export const scoreComponentKeySchema = z.enum(['quality', 'engagement', 'momentum']);

export const scoreComponentSchema = z.object({
  key: scoreComponentKeySchema,
  raw: z.number(),
  normalized: z.number(),
  weight: z.number(),
  contribution: z.number(),
  inputs: z.record(z.string(), z.number()),
});
export type ScoreComponent = z.infer<typeof scoreComponentSchema>;

/** A point of a curve the UI draws as-is — the API does every computation (docs/06-PAGINAS-E-UX.md). */
export const curvePointSchema = z.object({ x: z.number(), y: z.number() });
export type CurvePoint = z.infer<typeof curvePointSchema>;

/**
 * Render-ready distributions the score was measured against — what makes
 * "96th percentile" drawable as a position on a curve.
 *
 * - `quality`: histogram of vote_average across the eligible set, with
 *   the movie's raw average, the corpus mean and its corrected Q marked;
 * - `engagement`: the cumulative share of eligible movies (y, 0–1) up to
 *   each vote count (x), with the movie marked;
 * - `momentum`: the same for popularity.
 */
export const scoreCurvesSchema = z.object({
  quality: z.object({
    bins: z.array(z.object({ from: z.number(), to: z.number(), count: z.number().int() })),
    markers: z.object({ raw: z.number(), corpusMean: z.number(), corrected: z.number() }),
  }),
  engagement: z.object({
    points: z.array(curvePointSchema),
    marker: curvePointSchema,
  }),
  momentum: z.object({
    points: z.array(curvePointSchema),
    marker: curvePointSchema,
  }),
});
export type ScoreCurves = z.infer<typeof scoreCurvesSchema>;

/** GET /movies/:id/score. Spec: docs/04-API-CONTRATO.md — components must sum to filmetriksScore. */
export const scoreBreakdownSchema = z.object({
  filmetriksScore: z.number(),
  components: z.array(scoreComponentSchema),
  reference: referenceSummarySchema,
  isProvisional: z.boolean(),
  curves: scoreCurvesSchema,
});
export type ScoreBreakdown = z.infer<typeof scoreBreakdownSchema>;

// ── GET /movies/:id/similar ────────────────────────────────

/**
 * Spec: docs/02-REGRAS-DE-NEGOCIO.md (Rule 2), docs/04-API-CONTRATO.md.
 * `sharedFeatures` is what went into the score, computed in the same
 * request — the reason shown is exactly what was measured.
 */
export const sharedFeaturesSchema = z.object({
  genres: z.array(z.string()),
  keywords: z.array(z.string()),
  director: z.string().nullable(),
  cast: z.array(z.string()),
});
export type SharedFeatures = z.infer<typeof sharedFeaturesSchema>;

export const similarMovieSchema = z.object({
  id: z.number().int(),
  title: z.string(),
  posterPath: z.string().nullable(),
  releaseDate: z.coerce.date().nullable(),
  filmetriksScore: z.number().nullable(),
  similarity: z.number(),
  sharedFeatures: sharedFeaturesSchema,
});
export type SimilarMovie = z.infer<typeof similarMovieSchema>;

export const similarMoviesResponseSchema = z.array(similarMovieSchema);
export type SimilarMoviesResponse = z.infer<typeof similarMoviesResponseSchema>;

// ── Query params ────────────────────────────────────────────

export const movieSearchQuerySchema = z.object({
  q: z.string().trim().min(2, 'q must be at least 2 characters.'),
  page: searchPageSchema,
  locale: localeSchema.default(DEFAULT_LOCALE),
});
export type MovieSearchQuery = z.infer<typeof movieSearchQuerySchema>;

export const movieLocaleQuerySchema = z.object({
  locale: localeSchema.default(DEFAULT_LOCALE),
});
export type MovieLocaleQuery = z.infer<typeof movieLocaleQuerySchema>;

/** Rule 2 — neighbours returned per movie by default (docs/02-REGRAS-DE-NEGOCIO.md); the API's constants re-export it. */
export const SIMILARITY_RESULTS = 12;

export const movieSimilarQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(20).default(SIMILARITY_RESULTS),
  locale: localeSchema.default(DEFAULT_LOCALE),
});
export type MovieSimilarQuery = z.infer<typeof movieSimilarQuerySchema>;

// ── GET /compare ───────────────────────────────────────────

export const compareQuerySchema = z.object({
  /** 2 to 4 comma-separated TMDB movie ids. */
  ids: z
    .string()
    .transform((v) => v.split(',').map((id) => Number(id.trim())))
    .pipe(
      z
        .array(z.number().int().positive())
        .min(2, 'Compare at least 2 movies.')
        .max(4, 'Compare at most 4 movies.')
        .refine((ids) => new Set(ids).size === ids.length, {
          message: 'ids must not contain duplicates.',
        }),
    ),
  locale: localeSchema.default(DEFAULT_LOCALE),
});
export type CompareQuery = z.infer<typeof compareQuerySchema>;

/** Movies side by side, metrics already aligned row by row — the browser only lays them out. */
export const compareResponseSchema = z.object({
  reference: referenceSummarySchema,
  movies: z.array(
    movieCardSchema.extend({
      runtime: z.number().int().nullable(),
      popularity: z.number(),
      isProvisional: z.boolean(),
      directors: z.array(z.string()),
      genres: z.array(z.string()),
      score: movieScoreSummarySchema.nullable(),
      /** Per-component points (100 · weight · normalized) — the stacked bar, ready to draw. */
      contributions: z
        .object({ quality: z.number(), engagement: z.number(), momentum: z.number() })
        .nullable(),
    }),
  ),
  /**
   * Per metric, the ids holding the highest value in this comparison (ties
   * share it; movies without a score don't compete on score rows) — so the
   * browser marks leaders without comparing numbers itself.
   */
  leaders: z.object({
    filmetriksScore: z.array(z.number().int()),
    quality: z.array(z.number().int()),
    engagement: z.array(z.number().int()),
    momentum: z.array(z.number().int()),
    voteAverage: z.array(z.number().int()),
    voteCount: z.array(z.number().int()),
  }),
});
export type CompareResponse = z.infer<typeof compareResponseSchema>;
