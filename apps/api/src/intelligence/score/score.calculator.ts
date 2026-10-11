import {
  ELIGIBILITY_MIN_VOTE_COUNT,
  PROVISIONAL_DAYS,
  PROVISIONAL_MAX_VOTES,
  SCORE_WEIGHTS,
} from '../constants';

/**
 * Pure functions implementing Rule 1 (Filmetriks Score) and Rule 5
 * (provisional flag). Spec: docs/02-REGRAS-DE-NEGOCIO.md.
 *
 * No I/O, no Date.now() side effects by default — fetching is the job's
 * responsibility, calculating is this module's. See docs/09-CONVENCOES.md.
 */

export interface ScoreInput {
  voteAverage: number;
  voteCount: number;
  popularity: number;
  releaseDate: Date | null;
}

/**
 * What a score is measured against: the daily statistical reference
 * (reference/reference.math.ts). The two percentiles are functions rather
 * than sorted arrays — there is no stored corpus to sort; the reference
 * answers "what share of eligible movies is at or below this?" directly.
 */
export interface ScoreContext {
  /** `C` — mean vote_average of the eligible set. */
  corpusMean: number;
  /** `m` — votes for full weight (Rule 4 threshold). */
  m: number;
  /** `E` for a vote count — share of eligible movies with at most that many votes. */
  engagementPct(voteCount: number): number;
  /** `M` for a popularity — share of eligible movies at most that popular. */
  momentumPct(popularity: number): number;
}

export interface ScoreContributions {
  quality: number;
  engagement: number;
  momentum: number;
}

export interface ScoreBreakdown {
  /** `Q`, raw, 0-10 scale. */
  qualityRaw: number;
  /** `Q / 10`, 0-1. */
  qualityNormalized: number;
  /** `E`, 0-1. */
  engagementPct: number;
  /** `M`, 0-1. */
  momentumPct: number;
  /** `FS`, 0-100. */
  filmetriksScore: number;
  contributions: ScoreContributions;
  isProvisional: boolean;
}

/**
 * `Q = (v / (v+m)) * R + (m / (v+m)) * C`.
 *
 * At v=0, Q is exactly C. At v=m, Q is exactly the midpoint of R and C.
 * As v grows, Q converges to R. See the required test cases in
 * docs/02-REGRAS-DE-NEGOCIO.md.
 */
export function calculateQuality(
  voteAverage: number,
  voteCount: number,
  corpusMean: number,
  m: number,
): number {
  const v = voteCount;
  return (v / (v + m)) * voteAverage + (m / (v + m)) * corpusMean;
}

/**
 * Rule 4 — eligibility for a Filmetriks Score, applied to a movie's own
 * TMDB fields. Every condition must hold.
 */
export function isEligible(movie: {
  voteCount: number;
  adult: boolean;
  video: boolean;
  releaseDate: Date | null;
}): boolean {
  return (
    movie.voteCount >= ELIGIBILITY_MIN_VOTE_COUNT &&
    !movie.adult &&
    !movie.video &&
    movie.releaseDate !== null
  );
}

/**
 * `FS = 100 * (0.55*Q_norm + 0.25*E + 0.20*M)`, plus the per-component
 * contribution in points (`100 * weight * normalized`) that
 * docs/04-API-CONTRATO.md's score breakdown displays — contributions sum to
 * `filmetriksScore` by construction, unrounded.
 */
export function composeFilmetriksScore(
  qualityNormalized: number,
  engagementPct: number,
  momentumPct: number,
): { filmetriksScore: number; contributions: ScoreContributions } {
  const contributions: ScoreContributions = {
    quality: 100 * SCORE_WEIGHTS.quality * qualityNormalized,
    engagement: 100 * SCORE_WEIGHTS.engagement * engagementPct,
    momentum: 100 * SCORE_WEIGHTS.momentum * momentumPct,
  };
  const filmetriksScore =
    contributions.quality + contributions.engagement + contributions.momentum;
  return { filmetriksScore, contributions };
}

/**
 * Rule 5. Recency is a confidence dampener, never a positive score term —
 * see the rejected `release_recency` entry in docs/02-REGRAS-DE-NEGOCIO.md.
 * `now` defaults to the real clock but is injectable for deterministic tests.
 */
export function isProvisional(
  releaseDate: Date | null,
  voteCount: number,
  now: Date = new Date(),
): boolean {
  if (releaseDate === null) return false;
  const ageMs = now.getTime() - releaseDate.getTime();
  const ageDays = ageMs / (1000 * 60 * 60 * 24);
  return ageDays <= PROVISIONAL_DAYS && voteCount < PROVISIONAL_MAX_VOTES;
}

/** Orchestrates the pieces above into the full breakdown for one movie. */
export function calculateScore(
  input: ScoreInput,
  ctx: ScoreContext,
  now: Date = new Date(),
): ScoreBreakdown {
  const qualityRaw = calculateQuality(
    input.voteAverage,
    input.voteCount,
    ctx.corpusMean,
    ctx.m,
  );
  const qualityNormalized = qualityRaw / 10;
  const engagementPct = ctx.engagementPct(input.voteCount);
  const momentumPct = ctx.momentumPct(input.popularity);

  const { filmetriksScore, contributions } = composeFilmetriksScore(
    qualityNormalized,
    engagementPct,
    momentumPct,
  );

  return {
    qualityRaw,
    qualityNormalized,
    engagementPct,
    momentumPct,
    filmetriksScore,
    contributions,
    isProvisional: isProvisional(input.releaseDate, input.voteCount, now),
  };
}
