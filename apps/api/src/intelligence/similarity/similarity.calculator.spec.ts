import { describe, expect, it } from 'vitest';

import {
  binaryMatch,
  calculateSimilarity,
  decadeProximity,
  jaccard,
  qualityProximity,
  type SimilarityFeatures,
} from './similarity.calculator';

function map(entries: Array<[number, string]>): Map<number, string> {
  return new Map(entries);
}

const EMPTY = map([]);

describe('jaccard', () => {
  it('does not throw or divide by zero when a movie has no keywords', () => {
    // one side empty, other populated — union = other.size, never 0
    expect(() => jaccard(EMPTY, map([[1, 'a']]))).not.toThrow();
    expect(jaccard(EMPTY, map([[1, 'a']]))).toBe(0);
  });

  it('returns 0, not 1, when both sides are empty', () => {
    // An absent feature must not inflate similarity — docs/02-REGRAS-DE-NEGOCIO.md.
    expect(jaccard(EMPTY, EMPTY)).toBe(0);
  });

  it('returns 1 for identical sets', () => {
    const a = map([
      [1, 'space'],
      [2, 'time travel'],
    ]);
    const b = map([
      [1, 'space'],
      [2, 'time travel'],
    ]);
    expect(jaccard(a, b)).toBe(1);
  });

  it('returns 0 for disjoint sets', () => {
    const a = map([[1, 'space']]);
    const b = map([[2, 'mafia']]);
    expect(jaccard(a, b)).toBe(0);
  });

  it('returns the correct fraction for a partial overlap', () => {
    // {1,2,3} vs {2,3,4} -> intersection 2, union 4
    const a = map([
      [1, 'a'],
      [2, 'b'],
      [3, 'c'],
    ]);
    const b = map([
      [2, 'b'],
      [3, 'c'],
      [4, 'd'],
    ]);
    expect(jaccard(a, b)).toBe(0.5);
  });
});

describe('binaryMatch', () => {
  it('returns 1 when a director is shared', () => {
    const a = map([[525, 'Christopher Nolan']]);
    const b = map([[525, 'Christopher Nolan']]);
    expect(binaryMatch(a, b)).toBe(1);
  });

  it('returns 0 when directors differ', () => {
    const a = map([[525, 'Christopher Nolan']]);
    const b = map([[1776, 'Francis Ford Coppola']]);
    expect(binaryMatch(a, b)).toBe(0);
  });

  it('returns 0 when both are empty', () => {
    expect(binaryMatch(EMPTY, EMPTY)).toBe(0);
  });
});

describe('decadeProximity', () => {
  it('returns 1 for the same decade', () => {
    expect(decadeProximity(201, 201)).toBe(1);
  });

  it('is never negative for a difference greater than 5 decades', () => {
    // 50 decades apart (500 years) — a pathological case, must still clamp to 0.
    expect(decadeProximity(150, 200)).toBe(0);
    expect(decadeProximity(150, 200)).toBeGreaterThanOrEqual(0);
  });

  it('decays linearly within the 5-decade window', () => {
    expect(decadeProximity(200, 202)).toBeCloseTo(0.6, 10);
  });
});

describe('qualityProximity', () => {
  it('returns 1 for identical quality', () => {
    expect(qualityProximity(8.4, 8.4)).toBe(1);
  });

  it('is never negative for a difference greater than 10', () => {
    expect(qualityProximity(0, 10.5)).toBe(0);
  });
});

describe('calculateSimilarity', () => {
  function features(overrides: Partial<SimilarityFeatures>): SimilarityFeatures {
    return {
      genres: EMPTY,
      keywords: EMPTY,
      cast: EMPTY,
      directors: EMPTY,
      companies: EMPTY,
      decade: 201,
      qualityScore: 8,
      ...overrides,
    };
  }

  it('never reaches 1.0 for distinct movies with even a slight quality or decade difference', () => {
    // Every Jaccard/binary term maxed, but quality differs slightly —
    // docs/02: "Score 1.0 é impossível entre filmes distintos".
    const a = features({
      genres: map([[1, 'Sci-Fi']]),
      keywords: map([[1, 'space']]),
      cast: map([[1, 'Actor']]),
      directors: map([[1, 'Director']]),
      companies: map([[1, 'Studio']]),
      qualityScore: 8.4,
    });
    const b = { ...a, qualityScore: 8.5 };
    const { score } = calculateSimilarity(a, b);
    expect(score).toBeLessThan(1);
  });

  it('does not throw for a movie with no keywords, and still scores via genres/cast', () => {
    const withKeywords = features({
      genres: map([[878, 'Science Fiction']]),
      cast: map([[9200, 'Michael Caine']]),
      directors: map([[525, 'Christopher Nolan']]),
    });
    const withoutKeywords = features({
      genres: map([[878, 'Science Fiction']]),
      cast: map([[9200, 'Michael Caine']]),
      directors: map([[525, 'Christopher Nolan']]),
      keywords: EMPTY,
    });
    expect(() => calculateSimilarity(withKeywords, withoutKeywords)).not.toThrow();
    const { score } = calculateSimilarity(withKeywords, withoutKeywords);
    expect(score).toBeGreaterThan(0);
  });

  it('reports only the shared items in sharedFeatures, not the full sets', () => {
    const a = features({
      genres: map([
        [12, 'Adventure'],
        [878, 'Science Fiction'],
      ]),
      directors: map([[525, 'Christopher Nolan']]),
    });
    const b = features({
      genres: map([
        [878, 'Science Fiction'],
        [28, 'Action'],
      ]),
      directors: map([[525, 'Christopher Nolan']]),
    });
    const { sharedFeatures } = calculateSimilarity(a, b);
    // Names arrive already in the request's locale (TMDB resolves them per
    // call), so the explanation is exactly the shared set, ready to show.
    expect(sharedFeatures.genres).toEqual(['Science Fiction']);
    expect(sharedFeatures.director).toBe('Christopher Nolan');
  });

  it('reports no director when none is shared', () => {
    const a = features({ directors: map([[525, 'Christopher Nolan']]) });
    const b = features({ directors: map([[1776, 'Francis Ford Coppola']]) });
    const { sharedFeatures } = calculateSimilarity(a, b);
    expect(sharedFeatures.director).toBeNull();
  });
});
