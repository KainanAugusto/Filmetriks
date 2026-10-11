import type { MovieCard, MovieScoreSummary, ReferenceSummary, ScoreCurves } from 'shared';

import { SCORE_WEIGHTS } from '../intelligence/constants';
import {
  calculateScore,
  isEligible,
  type ScoreBreakdown as CalculatedBreakdown,
  type ScoreContext,
} from '../intelligence/score/score.calculator';
import {
  engagementPercentile,
  logSpace,
  momentumPercentile,
  type Reference,
} from './reference.math';

/**
 * Pure glue between the daily reference and Rule 1: any TMDB movie — a
 * search hit, a trending item, a person's credit, a full detail — carries
 * `vote_average`, `vote_count`, `popularity` and `release_date` in its own
 * payload, which is all a Filmetriks Score needs. So every list in the app
 * gets real scores without a single extra request.
 */

/** The TMDB fields a score is computed from, as every list/detail payload carries them. */
export interface ScorableFields {
  voteAverage: number;
  voteCount: number;
  popularity: number;
  releaseDate: Date | null;
  adult: boolean;
  video: boolean;
}

export function toScoreContext(ref: Reference): ScoreContext {
  return {
    corpusMean: ref.meanVoteAverage,
    m: ref.m,
    engagementPct: (voteCount) => engagementPercentile(voteCount, ref),
    momentumPct: (popularity) => momentumPercentile(popularity, ref),
  };
}

export function toReferenceSummary(ref: Reference): ReferenceSummary {
  return {
    computedAt: ref.computedAt,
    movieCount: ref.movieCount,
    meanVoteAverage: ref.meanVoteAverage,
    m: ref.m,
    weights: { ...SCORE_WEIGHTS },
  };
}

export interface ScoredMovie {
  eligible: boolean;
  /** null when not eligible — Rule 4. */
  breakdown: CalculatedBreakdown | null;
}

export function scoreMovie(fields: ScorableFields, ref: Reference, now: Date): ScoredMovie {
  if (!isEligible(fields)) return { eligible: false, breakdown: null };
  return { eligible: true, breakdown: calculateScore(fields, toScoreContext(ref), now) };
}

export function toScoreSummary(
  scored: ScoredMovie,
  ref: Reference,
): MovieScoreSummary | null {
  const b = scored.breakdown;
  if (!b) return null;
  return {
    filmetriksScore: b.filmetriksScore,
    qualityScore: b.qualityRaw,
    engagementPct: b.engagementPct,
    momentumPct: b.momentumPct,
    corpusMean: ref.meanVoteAverage,
    referenceComputedAt: ref.computedAt,
  };
}

/** The raw shape of every TMDB movie list item (discover, search, trending, credits, recommendations). */
export interface TmdbListItem {
  id: number;
  title: string;
  release_date: Date | null;
  poster_path: string | null;
  vote_average: number;
  vote_count: number;
  popularity: number;
  adult: boolean;
  video: boolean;
}

export function listItemFields(item: TmdbListItem): ScorableFields {
  return {
    voteAverage: item.vote_average,
    voteCount: item.vote_count,
    popularity: item.popularity,
    releaseDate: item.release_date,
    adult: item.adult,
    video: item.video,
  };
}

export function toMovieCard(item: TmdbListItem, ref: Reference, now: Date): MovieCard {
  const scored = scoreMovie(listItemFields(item), ref, now);
  return {
    id: item.id,
    title: item.title,
    releaseDate: item.release_date,
    posterPath: item.poster_path,
    voteAverage: item.vote_average,
    voteCount: item.vote_count,
    filmetriksScore: scored.breakdown?.filmetriksScore ?? null,
    eligible: scored.eligible,
  };
}

const CURVE_POINTS = 48;

/**
 * The three distributions of the score page, render-ready: the browser
 * draws these points and markers as given (docs/06-PAGINAS-E-UX.md — the
 * frontend computes nothing).
 */
export function buildScoreCurves(
  fields: ScorableFields,
  breakdown: CalculatedBreakdown,
  ref: Reference,
): ScoreCurves {
  const votesMax = Math.max(
    fields.voteCount,
    ...ref.voteCountKnots.filter((k) => k.atLeast > 0).map((k) => k.threshold),
  );
  const engagementX = logSpace(ref.m, votesMax, CURVE_POINTS);

  const popularities = ref.popularityKnots.map((k) => k.popularity).filter((p) => p > 0);
  const popMin = Math.min(...popularities, fields.popularity || Infinity);
  const popMax = Math.max(...popularities, fields.popularity);
  const momentumX = logSpace(popMin, popMax, CURVE_POINTS);

  return {
    quality: {
      bins: ref.ratingBins,
      markers: {
        raw: fields.voteAverage,
        corpusMean: ref.meanVoteAverage,
        corrected: breakdown.qualityRaw,
      },
    },
    engagement: {
      points: engagementX.map((x) => ({ x, y: engagementPercentile(x, ref) })),
      marker: { x: fields.voteCount, y: breakdown.engagementPct },
    },
    momentum: {
      points: momentumX.map((x) => ({ x, y: momentumPercentile(x, ref) })),
      marker: { x: fields.popularity, y: breakdown.momentumPct },
    },
  };
}
