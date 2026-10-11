import { z } from 'zod';

/**
 * `POST /recommendations` contracts. Spec: docs/02-REGRAS-DE-NEGOCIO.md
 * (Rule 3), docs/04-API-CONTRATO.md. Stateless — the selection lives in the
 * client's `localStorage`, never persisted server-side (ADR 0003).
 *
 * `locale` travels as a query param like every other route, via the existing
 * `movieLocaleQuerySchema` — this schema is only the request body.
 */

/** Rule 3 — accepted selection size (docs/02-REGRAS-DE-NEGOCIO.md); the API's constants re-export these. */
export const RECOMMEND_MIN_PICKS = 3;
export const RECOMMEND_MAX_PICKS = 5;

export const recommendationRequestSchema = z.object({
  movieIds: z
    .array(z.number().int())
    .min(RECOMMEND_MIN_PICKS, `Choose at least ${RECOMMEND_MIN_PICKS} movies.`)
    .max(RECOMMEND_MAX_PICKS, `Choose at most ${RECOMMEND_MAX_PICKS} movies.`)
    .refine((ids) => new Set(ids).size === ids.length, {
      message: 'movieIds must not contain duplicates.',
    }),
});
export type RecommendationRequest = z.infer<typeof recommendationRequestSchema>;

export const recommendationItemSchema = z.object({
  id: z.number().int(),
  title: z.string(),
  posterPath: z.string().nullable(),
  releaseDate: z.coerce.date().nullable(),
  filmetriksScore: z.number().nullable(),
  matchPercent: z.number(),
  /** Max 4, already localized — never re-derived on the client. */
  reasons: z.array(z.string()),
  /** ids of the picks whose similarity to this movie contributed to matchPercent. */
  becauseOf: z.array(z.number().int()),
});
export type RecommendationItem = z.infer<typeof recommendationItemSchema>;

export const recommendationsResponseSchema = z.array(recommendationItemSchema);
export type RecommendationsResponse = z.infer<typeof recommendationsResponseSchema>;
