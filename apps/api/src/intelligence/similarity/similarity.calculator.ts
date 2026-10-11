import type { SharedFeatures } from 'shared';

import { SIMILARITY_WEIGHTS } from '../constants';

/**
 * Pure functions implementing Rule 2 (similarity between movies).
 * Spec: docs/02-REGRAS-DE-NEGOCIO.md.
 *
 * Every feature is a `Map<id, name>` rather than parallel id/name
 * structures — the map's key set IS the Jaccard input, and `.get(id)`
 * gives the name for building `sharedFeatures` without a second lookup.
 */

export interface SimilarityFeatures {
  /** Genre id → name, already in the request's locale (TMDB resolves it per request). */
  genres: Map<number, string>;
  keywords: Map<number, string>;
  /** Top 5 cast only (`order < SIMILARITY_CAST_DEPTH`) — see constants.ts. */
  cast: Map<number, string>;
  directors: Map<number, string>;
  companies: Map<number, string>;
  /** `Math.floor(year / 10)` — comparable directly, not the raw year. */
  decade: number;
  /** `Q`, 0-10 scale (Rule 1's quality score). */
  qualityScore: number;
}

export interface SimilarityResult {
  score: number;
  /** Why the pair matched — exactly the overlaps that went into `score`. */
  sharedFeatures: SharedFeatures;
}

/**
 * `|A ∩ B| / |A ∪ B|` over two maps' key sets. Two empty sets score 0, not
 * 1 — an absent feature (e.g. a movie with no keywords) must not inflate
 * similarity, only let the other features carry the signal (docs/02, "Filme
 * sem keywords ainda recebe similares... com score naturalmente mais baixo").
 */
export function jaccard(
  a: ReadonlyMap<number, unknown>,
  b: ReadonlyMap<number, unknown>,
): number {
  if (a.size === 0 && b.size === 0) return 0;

  let intersection = 0;
  for (const key of a.keys()) {
    if (b.has(key)) intersection++;
  }
  const union = a.size + b.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

/** 1 if the two maps' key sets share at least one entry, else 0. */
export function binaryMatch(
  a: ReadonlyMap<number, unknown>,
  b: ReadonlyMap<number, unknown>,
): number {
  for (const key of a.keys()) {
    if (b.has(key)) return 1;
  }
  return 0;
}

export function decadeProximity(decadeA: number, decadeB: number): number {
  return Math.max(0, 1 - Math.abs(decadeA - decadeB) / 5);
}

export function qualityProximity(qA: number, qB: number): number {
  return Math.max(0, 1 - Math.abs(qA - qB) / 10);
}

/** Names present in both maps — the intersection, not the union. */
function sharedNames(
  a: ReadonlyMap<number, string>,
  b: ReadonlyMap<number, string>,
): string[] {
  const names: string[] = [];
  for (const [id, name] of a) {
    if (b.has(id)) names.push(name);
  }
  return names;
}

export function calculateSimilarity(
  a: SimilarityFeatures,
  b: SimilarityFeatures,
): SimilarityResult {
  const score =
    SIMILARITY_WEIGHTS.keywords * jaccard(a.keywords, b.keywords) +
    SIMILARITY_WEIGHTS.genres * jaccard(a.genres, b.genres) +
    SIMILARITY_WEIGHTS.cast * jaccard(a.cast, b.cast) +
    SIMILARITY_WEIGHTS.director * binaryMatch(a.directors, b.directors) +
    SIMILARITY_WEIGHTS.companies * jaccard(a.companies, b.companies) +
    SIMILARITY_WEIGHTS.decade * decadeProximity(a.decade, b.decade) +
    SIMILARITY_WEIGHTS.quality * qualityProximity(a.qualityScore, b.qualityScore);

  const sharedDirectors = sharedNames(a.directors, b.directors);

  return {
    score,
    sharedFeatures: {
      genres: sharedNames(a.genres, b.genres),
      keywords: sharedNames(a.keywords, b.keywords),
      director: sharedDirectors[0] ?? null,
      cast: sharedNames(a.cast, b.cast),
    },
  };
}
