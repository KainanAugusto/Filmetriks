import { z } from 'zod';

/** Supported locales. `en-US` is the default. See docs/07-I18N.md. */
export const localeSchema = z.enum(['en-US', 'pt-BR']);
export type Locale = z.infer<typeof localeSchema>;

export const DEFAULT_LOCALE: Locale = 'en-US';
export const SUPPORTED_LOCALES = localeSchema.options;

/** TMDB rejects pages above 500, including both search endpoints. */
export const SEARCH_MAX_PAGE = 500;
export const searchPageSchema = z.coerce.number().int().min(1).max(SEARCH_MAX_PAGE).default(1);

/**
 * Where an aggregation's numbers come from. Every chart must label this —
 * `tmdb-global` counts TMDB's entire catalogue, `tmdb-eligible` counts only
 * the movies eligible for a Filmetriks Score (≥ 100 votes, Rule 4). The two
 * scales must never share a card.
 */
export const dataSourceSchema = z.enum(['tmdb-global', 'tmdb-eligible']);
export type DataSource = z.infer<typeof dataSourceSchema>;

/** RFC 7807 error payload. See docs/04-API-CONTRATO.md. */
export const problemDetailsSchema = z.object({
  type: z.string(),
  title: z.string(),
  status: z.number().int(),
  detail: z.string(),
  instance: z.string().optional(),
  errors: z
    .array(z.object({ path: z.string(), message: z.string() }))
    .optional(),
});
export type ProblemDetails = z.infer<typeof problemDetailsSchema>;

/**
 * The daily statistical reference every Filmetriks Score is measured
 * against (docs/02-REGRAS-DE-NEGOCIO.md) — computed from TMDB's own
 * aggregate counts, never from a stored copy of the catalogue.
 */
export const referenceSummarySchema = z.object({
  computedAt: z.coerce.date(),
  /** Movies eligible under Rule 4 on TMDB that day. */
  movieCount: z.number().int(),
  /** `C` — mean vote_average of the eligible set. */
  meanVoteAverage: z.number(),
  /** `m` — votes for full weight (Rule 1). */
  m: z.number().int(),
  /** The score's weights (Rule 1), so pages that state the formula read it instead of retyping it. */
  weights: z.object({ quality: z.number(), engagement: z.number(), momentum: z.number() }),
});
export type ReferenceSummary = z.infer<typeof referenceSummarySchema>;
