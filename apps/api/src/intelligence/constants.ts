/**
 * System constants for the intelligence engine.
 *
 * Mirrored in docs/02-REGRAS-DE-NEGOCIO.md. These two must not diverge:
 * that document is normative, this file is its executable form. A magic
 * number inside a calculation is a bug — every weight and threshold comes
 * from here.
 */

/**
 * Rule 4 — eligibility threshold, and `m` in Rule 1.
 *
 * The same value serves both on purpose: eligibility and the Bayesian prior
 * are the same decision about what counts as a reliable sample.
 */
export const ELIGIBILITY_MIN_VOTE_COUNT = 100;

/**
 * Rule 1 — Filmetriks Score component weights. Must sum to 1.0.
 */
export const SCORE_WEIGHTS = {
  quality: 0.55,
  engagement: 0.25,
  momentum: 0.2,
} as const;

/**
 * Rule 1 — the daily statistical reference, sampled from TMDB's own
 * aggregate counts (docs/02-REGRAS-DE-NEGOCIO.md, "Referência estatística").
 */

/** `count(vote_count >= t)` is read at each of these thresholds — the knots of the engagement curve. */
export const REFERENCE_VOTE_COUNT_THRESHOLDS = [
  100, 110, 125, 150, 175, 200, 250, 300, 400, 500, 650, 800, 1_000, 1_250,
  1_600, 2_000, 2_500, 3_200, 4_000, 5_000, 6_500, 8_000, 10_000, 13_000,
  16_000, 20_000, 25_000, 30_000, 36_000, 42_000, 50_000,
] as const;

/**
 * `count(vote_average >= edge)` is read at each edge; consecutive edges make
 * the rating histogram `C` is taken from. 0.1-wide where the mass is.
 */
export const REFERENCE_RATING_EDGES = [
  0, 3, 4, 4.5, 5, 5.25, 5.5, 5.75, 6, 6.1, 6.2, 6.3, 6.4, 6.5, 6.6, 6.7, 6.8,
  6.9, 7, 7.1, 7.2, 7.3, 7.4, 7.5, 7.6, 7.7, 7.8, 7.9, 8, 8.25, 8.5, 9, 10.01,
] as const;

/** Pages of `sort_by=popularity.desc` sampled (20 movies each) — the top of the momentum curve. */
export const REFERENCE_POPULARITY_DESC_PAGES = [
  1, 2, 3, 5, 8, 13, 21, 34, 55, 89, 144, 233, 377, 500,
] as const;

/** Pages of `sort_by=popularity.asc` sampled — the bottom of the curve, where the desc pages can't reach. */
export const REFERENCE_POPULARITY_ASC_PAGES = [1, 2, 5, 13, 34, 89, 233, 500] as const;

/**
 * Rule 2 — similarity feature weights. Must sum to 1.0.
 *
 * Keywords and genres carry 60% combined because they are the highest
 * thematic signal — it is what makes Interstellar land near Contact
 * rather than near any other Nolan film.
 */
export const SIMILARITY_WEIGHTS = {
  keywords: 0.3,
  genres: 0.3,
  cast: 0.15,
  director: 0.1,
  companies: 0.05,
  decade: 0.05,
  quality: 0.05,
} as const;

/** Rule 2 — candidates taken from each TMDB source (recommendations; movies sharing keywords). */
export const SIMILARITY_CANDIDATES_PER_SOURCE = 15;

/** Rule 2 — the movie's keywords used for the shared-keyword candidate query. */
export const SIMILARITY_KEYWORDS_QUERIED = 8;

/** Rule 2 — neighbours returned per movie. Defined with the request schema it defaults, so the two can't drift. */
export { SIMILARITY_RESULTS } from 'shared';

/** Rule 2 — cast positions considered (`order < N`). */
export const SIMILARITY_CAST_DEPTH = 5;

/** Rule 3 — neighbours read per user pick (every scored candidate). */
export const RECOMMEND_NEIGHBORS = 2 * SIMILARITY_CANDIDATES_PER_SOURCE;

/** Rule 3 — results returned. */
export const RECOMMEND_RESULTS = 20;

/** Rule 3 — accepted selection size. Defined with the request schema that enforces it. */
export { RECOMMEND_MAX_PICKS, RECOMMEND_MIN_PICKS } from 'shared';

/** Rule 3 — reasons shown per recommendation. */
export const RECOMMEND_MAX_REASONS = 4;

/** Rule 5 — provisional score window. */
export const PROVISIONAL_DAYS = 45;
export const PROVISIONAL_MAX_VOTES = 500;

/**
 * Minimum eligible films before a person's average rating is reported.
 * Below this, the API returns null and the UI says "insufficient sample" —
 * the same statistical principle Rule 1 enforces for movies.
 */
export const PERSON_MIN_MOVIES_FOR_AVERAGE = 3;

/** Minimum votes for a film to count toward a person's average. */
export const PERSON_MIN_VOTE_COUNT = 50;

/** Below this many movies a share or average per group (genre, country) is not reported. */
export const GROUP_MIN_MOVIES_FOR_SHARE = 10;

// Fail fast at import time rather than shipping a silently broken index.
const sum = (o: Record<string, number>) =>
  Object.values(o).reduce((a, b) => a + b, 0);

if (Math.abs(sum(SCORE_WEIGHTS) - 1) > 1e-9) {
  throw new Error(`SCORE_WEIGHTS must sum to 1.0, got ${sum(SCORE_WEIGHTS)}`);
}
if (Math.abs(sum(SIMILARITY_WEIGHTS) - 1) > 1e-9) {
  throw new Error(
    `SIMILARITY_WEIGHTS must sum to 1.0, got ${sum(SIMILARITY_WEIGHTS)}`,
  );
}
