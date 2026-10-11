import { z } from 'zod';

import { DEFAULT_LOCALE, dataSourceSchema, localeSchema, referenceSummarySchema } from './common.js';
import { movieCardSchema } from './movies.js';

/** GET /analytics/overview — the home. Spec: docs/04-API-CONTRATO.md. */
export const analyticsOverviewSchema = z.object({
  reference: referenceSummarySchema,
  /** Top 10 by Filmetriks Score among `selection.poolSize` candidates (TMDB's top rated + most voted). */
  selection: z.object({
    poolSize: z.number().int(),
    movies: z.array(movieCardSchema),
  }),
  /** TMDB's trending list today — attention right now, which is not quality. */
  trending: z.array(movieCardSchema),
  /** Genres with the most eligible movies, with the share rated ≥ 7. */
  topGenres: z.array(
    z.object({
      id: z.number().int(),
      name: z.string(),
      movieCount: z.number().int(),
      wellRatedShare: z.number(),
    }),
  ),
  /** The rating histogram of the reference day (vote_average of eligible films), ready to draw — the home's signature curve. */
  ratingHistogram: z.array(z.object({ from: z.number(), to: z.number(), count: z.number().int() })),
});
export type AnalyticsOverview = z.infer<typeof analyticsOverviewSchema>;

/**
 * GET /analytics/genres. Eligible-set counts per genre (TMDB `/discover`
 * with `vote_count.gte=100`), exact around TMDB's 20,001 cap. "Well rated"
 * = vote_average ≥ 7.0 — a count, not an estimated mean.
 */
export const analyticsGenresQuerySchema = z.object({
  fromYear: z.coerce.number().int().min(1870).max(2100).optional(),
  toYear: z.coerce.number().int().min(1870).max(2100).optional(),
  language: z
    .string()
    .regex(/^[a-z]{2}$/, 'language must be an ISO 639-1 code.')
    .optional(),
  locale: localeSchema.default(DEFAULT_LOCALE),
});
export type AnalyticsGenresQuery = z.infer<typeof analyticsGenresQuerySchema>;

export const WELL_RATED_THRESHOLD = 7;

export const genreAnalyticsSchema = z.object({
  id: z.number().int(),
  name: z.string(),
  movieCount: z.number().int(),
  wellRatedCount: z.number().int(),
  /** wellRatedCount / movieCount; null below 10 movies — too small a sample to state a share. */
  wellRatedShare: z.number().nullable(),
});
export type GenreAnalytics = z.infer<typeof genreAnalyticsSchema>;

export const analyticsGenresResponseSchema = z.object({
  source: z.literal('tmdb-eligible'),
  scope: z.object({
    movieCount: z.number().int(),
    filters: z.object({
      fromYear: z.number().int().nullable(),
      toYear: z.number().int().nullable(),
      language: z.string().nullable(),
    }),
  }),
  /** Sorted by wellRatedShare, descending; genres with no share at the end. */
  genres: z.array(genreAnalyticsSchema),
});
export type AnalyticsGenresResponse = z.infer<typeof analyticsGenresResponseSchema>;

/**
 * GET /analytics/releases-per-year — real TMDB counts, exact around the
 * 20,001 cap (release-date slices). Decades are summed here, not in the
 * browser.
 */
export const releasesPerYearQuerySchema = z.object({
  fromYear: z.coerce.number().int().min(1870).max(2100).optional(),
  toYear: z.coerce.number().int().min(1870).max(2100).optional(),
});
export type ReleasesPerYearQuery = z.infer<typeof releasesPerYearQuerySchema>;

export const releasesPerYearResponseSchema = z.object({
  source: dataSourceSchema,
  years: z.array(
    z.object({
      year: z.number().int(),
      movieCount: z.number().int(),
      /** The current year — still accumulating releases, not comparable to closed years. */
      partial: z.boolean(),
    }),
  ),
  decades: z.array(
    z.object({
      decade: z.number().int(),
      movieCount: z.number().int(),
      /** Includes the current year, or is cut by `fromYear`/`toYear` — not a full decade. */
      partial: z.boolean(),
    }),
  ),
});
export type ReleasesPerYearResponse = z.infer<typeof releasesPerYearResponseSchema>;

/** Fixed power-of-ten scale for the map: counts per country span five orders of magnitude. */
export const countryScaleSchema = z.object({
  /** Lower bound of buckets 1..n; bucket 0 is everything below the first. */
  thresholds: z.array(z.number().int()),
});

export const countriesQuerySchema = z.object({
  locale: localeSchema.default(DEFAULT_LOCALE),
  /** Only the first N countries (most films first) — the analytics ranking; the map asks for all. */
  limit: z.coerce.number().int().min(1).max(300).optional(),
});
export type CountriesQuery = z.infer<typeof countriesQuerySchema>;

export const countriesResponseSchema = z.object({
  source: dataSourceSchema,
  scale: countryScaleSchema,
  countries: z.array(
    z.object({
      code: z.string(),
      /** Localized by the API (`Intl.DisplayNames`) — the browser shows it as-is. */
      name: z.string(),
      movieCount: z.number().int(),
      /** True when TMDB's 20,001 cap forced a count by release-date slices — movies without a date aren't in it. */
      datedOnly: z.boolean(),
      /** Index into `scale` — the color step, computed server-side. */
      bucket: z.number().int(),
    }),
  ),
});
export type CountriesResponse = z.infer<typeof countriesResponseSchema>;

/**
 * GET /analytics/countries/:code — the /map detail panel: the global count
 * and the eligible set's view of the same country, as two separately
 * labelled blocks (docs/06-PAGINAS-E-UX.md).
 */
export const countryDetailSchema = z.object({
  code: z.string(),
  name: z.string(),
  global: z.object({
    source: z.literal('tmdb-global'),
    movieCount: z.number().int(),
    datedOnly: z.boolean(),
  }),
  eligible: z.object({
    source: z.literal('tmdb-eligible'),
    movieCount: z.number().int(),
    wellRatedCount: z.number().int(),
    /** null below 10 movies. */
    wellRatedShare: z.number().nullable(),
    /** Top 10 by Filmetriks Score among the country's 40 best-rated eligible movies. */
    topRated: z.array(movieCardSchema),
  }),
});
export type CountryDetail = z.infer<typeof countryDetailSchema>;

export const countryCodeSchema = z
  .string()
  .regex(/^[A-Za-z]{2}$/, 'code must be an ISO 3166-1 alpha-2 code.')
  .transform((v) => v.toUpperCase());

export const countryDetailQuerySchema = z.object({
  locale: localeSchema.default(DEFAULT_LOCALE),
});
export type CountryDetailQuery = z.infer<typeof countryDetailQuerySchema>;

/**
 * GET /analytics/languages — TMDB's language list for the analytics filter,
 * named and sorted in the request locale by the API (`Intl.DisplayNames`,
 * docs/07-I18N.md) so the browser renders it as-is.
 */
export const languagesResponseSchema = z.object({
  languages: z.array(z.object({ code: z.string(), name: z.string() })),
});
export type LanguagesResponse = z.infer<typeof languagesResponseSchema>;

export const languagesQuerySchema = z.object({
  locale: localeSchema.default(DEFAULT_LOCALE),
});
export type LanguagesQuery = z.infer<typeof languagesQuerySchema>;

/** GET /genres. Spec: docs/04-API-CONTRATO.md. */
export const genreRefSchema = z.object({ id: z.number().int(), name: z.string() });
export const genreListResponseSchema = z.array(genreRefSchema);
export type GenreListResponse = z.infer<typeof genreListResponseSchema>;

export const genreListQuerySchema = z.object({
  locale: localeSchema.default(DEFAULT_LOCALE),
});
export type GenreListQuery = z.infer<typeof genreListQuerySchema>;
