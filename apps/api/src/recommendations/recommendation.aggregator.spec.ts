import { describe, expect, it } from 'vitest';

import { aggregateRecommendations, type NeighborRow } from './recommendation.aggregator';

const NO_FEATURES = { genres: [], keywords: [], director: null, cast: [] };

function row(overrides: Partial<NeighborRow>): NeighborRow {
  return {
    pickId: 1,
    candidateId: 100,
    score: 0.5,
    sharedFeatures: NO_FEATURES,
    ...overrides,
  };
}

describe('aggregateRecommendations', () => {
  it('sums similarity across picks rather than averaging — Rule 3', () => {
    // Candidate 100 is a moderate neighbor of two picks (0.6 each, sums to 1.2).
    // Candidate 200 is a strong neighbor of only one pick (0.9).
    // Sum ranks the broadly-relevant candidate first; an average would flip this.
    const rows = [
      row({ pickId: 1, candidateId: 100, score: 0.6 }),
      row({ pickId: 2, candidateId: 100, score: 0.6 }),
      row({ pickId: 1, candidateId: 200, score: 0.9 }),
    ];
    const result = aggregateRecommendations([1, 2, 3], rows, { maxResults: 20, maxReasons: 4 });
    expect(result.map((r) => r.candidateId)).toEqual([100, 200]);
    expect(result[0].matchScore).toBeCloseTo(1.2);
  });

  it('removes the user\'s own picks from the result — Rule 3, step 3', () => {
    const rows = [row({ pickId: 1, candidateId: 2 }), row({ pickId: 1, candidateId: 999 })];
    const result = aggregateRecommendations([1, 2, 3], rows, { maxResults: 20, maxReasons: 4 });
    expect(result.map((r) => r.candidateId)).toEqual([999]);
  });

  it('computes matchPercent as summed score over number of picks, rounded', () => {
    const rows = [
      row({ pickId: 1, candidateId: 100, score: 0.5 }),
      row({ pickId: 2, candidateId: 100, score: 0.3 }),
    ];
    // (0.5 + 0.3) / 4 picks = 0.2 -> 20%
    const result = aggregateRecommendations([1, 2, 3, 4], rows, { maxResults: 20, maxReasons: 4 });
    expect(result[0].matchPercent).toBe(20);
  });

  it('cuts the ranked list to maxResults', () => {
    const rows = Array.from({ length: 30 }, (_, i) =>
      row({ pickId: 1, candidateId: 1000 + i, score: 1 - i * 0.01 }),
    );
    const result = aggregateRecommendations([1], rows, { maxResults: 20, maxReasons: 4 });
    expect(result).toHaveLength(20);
  });

  it('orders becauseOf by each pick\'s contribution, strongest first', () => {
    const rows = [
      row({ pickId: 1, candidateId: 100, score: 0.2 }),
      row({ pickId: 2, candidateId: 100, score: 0.7 }),
      row({ pickId: 3, candidateId: 100, score: 0.4 }),
    ];
    const result = aggregateRecommendations([1, 2, 3], rows, { maxResults: 20, maxReasons: 4 });
    expect(result[0].becauseOf).toEqual([2, 3, 1]);
  });

  it('ranks reasons by frequency across contributing picks, capped at maxReasons', () => {
    const rows = [
      row({
        pickId: 1,
        candidateId: 100,
        sharedFeatures: {
          genres: ['Science Fiction'],
          keywords: ['space'],
          director: 'Christopher Nolan',
          cast: ['Michael Caine'],
        },
      }),
      row({
        pickId: 2,
        candidateId: 100,
        sharedFeatures: {
          genres: ['Science Fiction'],
          keywords: ['dream'],
          director: 'Christopher Nolan',
          cast: [],
        },
      }),
    ];
    const result = aggregateRecommendations([1, 2, 3], rows, { maxResults: 20, maxReasons: 2 });
    // Shared with both picks (genre, director) outrank features shared with only one (keyword, cast).
    expect(result[0].reasons).toEqual([
      { type: 'genre', value: 'Science Fiction' },
      { type: 'director', value: 'Christopher Nolan' },
    ]);
  });

  it('returns an empty list when no neighbor rows are given', () => {
    expect(aggregateRecommendations([1, 2, 3], [], { maxResults: 20, maxReasons: 4 })).toEqual([]);
  });
});
