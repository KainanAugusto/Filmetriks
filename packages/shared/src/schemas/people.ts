import { z } from 'zod';

import { DEFAULT_LOCALE, localeSchema, searchPageSchema } from './common.js';
import { overviewFallbackSchema } from './movies.js';

/**
 * GET /people/:id. Spec: docs/04-API-CONTRATO.md,
 * docs/adr/0006-pagina-unica-para-pessoas.md.
 *
 * `asCast`/`asDirector` are independently nullable — a person with no
 * credits in a role doesn't get a zeroed-out section, they get no section
 * at all (the UI omits it, docs/06-PAGINAS-E-UX.md).
 */

export const bestMovieRefSchema = z.object({
  id: z.number().int(),
  title: z.string(),
  voteAverage: z.number(),
});
export type BestMovieRef = z.infer<typeof bestMovieRefSchema>;

export const roleStatsSchema = z.object({
  movieCount: z.number().int(),
  /** null below 3 eligible (vote_count >= 50) credits — an average over 1-2 movies isn't one. */
  averageRating: z.number().nullable(),
  bestMovie: bestMovieRefSchema.nullable(),
});
export type RoleStats = z.infer<typeof roleStatsSchema>;

export const genreStatSchema = z.object({
  id: z.number().int(),
  name: z.string(),
  count: z.number().int(),
  averageRating: z.number(),
});
export type GenreStat = z.infer<typeof genreStatSchema>;

export const activeYearsSchema = z.object({
  from: z.number().int(),
  to: z.number().int(),
});

export const timelineRoleSchema = z.enum(['CAST', 'DIRECTOR']);

export const timelineEntrySchema = z.object({
  id: z.number().int(),
  title: z.string(),
  year: z.number().int(),
  voteAverage: z.number(),
  voteCount: z.number().int(),
  posterPath: z.string().nullable(),
  role: timelineRoleSchema,
  /** Character (cast) — empty when TMDB has none. Always empty for DIRECTOR entries. */
  character: z.string(),
  /** Computed from the credit's own TMDB fields; null when the movie isn't eligible (Rule 4). */
  filmetriksScore: z.number().nullable(),
});
export type TimelineEntry = z.infer<typeof timelineEntrySchema>;

export const personDetailSchema = z.object({
  id: z.number().int(),
  name: z.string(),
  profilePath: z.string().nullable(),
  knownForDepartment: z.string().nullable(),
  biography: z.string().nullable(),
  /** The en-US biography, only when the requested locale has none — shown with an "English only" label, never as if translated. */
  biographyFallback: overviewFallbackSchema.nullable(),
  birthday: z.coerce.date().nullable(),
  deathday: z.coerce.date().nullable(),
  placeOfBirth: z.string().nullable(),
  stats: z.object({
    asCast: roleStatsSchema.nullable(),
    asDirector: roleStatsSchema.nullable(),
    /** Max 5, most common first — computed across cast + director credits, a movie counted once even in both. */
    topGenres: z.array(genreStatSchema),
    activeYears: activeYearsSchema.nullable(),
  }),
  timeline: z.array(timelineEntrySchema),
  /**
   * The career chart, render-ready: one point per credit with enough votes
   * for its rating to mean something (`>= 50`, the same bar as the stats),
   * x = year, y = TMDB average. Filtered here so the browser only draws.
   */
  careerPoints: z.array(
    z.object({
      id: z.number().int(),
      title: z.string(),
      year: z.number().int(),
      voteAverage: z.number(),
      voteCount: z.number().int(),
      role: timelineRoleSchema,
    }),
  ),
});
export type PersonDetail = z.infer<typeof personDetailSchema>;

export const personLocaleQuerySchema = z.object({
  locale: localeSchema.default(DEFAULT_LOCALE),
});
export type PersonLocaleQuery = z.infer<typeof personLocaleQuerySchema>;

/** GET /people/search — passthrough of TMDB /search/person, for the header search and /compare. */
export const personCardSchema = z.object({
  id: z.number().int(),
  name: z.string(),
  profilePath: z.string().nullable(),
  knownForDepartment: z.string().nullable(),
  /** Up to 3 titles TMDB lists as what the person is known for (movies only — TV is out of scope). */
  knownFor: z.array(z.string()),
});
export type PersonCard = z.infer<typeof personCardSchema>;

export const personSearchResponseSchema = z.object({
  page: z.number().int(),
  totalPages: z.number().int(),
  totalResults: z.number().int(),
  results: z.array(personCardSchema),
});
export type PersonSearchResponse = z.infer<typeof personSearchResponseSchema>;

export const personSearchQuerySchema = z.object({
  q: z.string().trim().min(2, 'q must be at least 2 characters.'),
  page: searchPageSchema,
  locale: localeSchema.default(DEFAULT_LOCALE),
});
export type PersonSearchQuery = z.infer<typeof personSearchQuerySchema>;
