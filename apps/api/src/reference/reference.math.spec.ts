import { describe, expect, it } from 'vitest';

import {
  binsFromAtLeast,
  countMorePopular,
  countWithAtLeast,
  engagementPercentile,
  logSpace,
  meanFromBins,
  momentumPercentile,
  normalizePopularityKnots,
} from './reference.math';

describe('rating bins and C', () => {
  it('builds a histogram from at-least counts', () => {
    // 10 movies ≥ 5.0, 6 ≥ 6.0, 1 ≥ 7.0, 0 ≥ 10.01
    expect(binsFromAtLeast([5, 6, 7, 10.01], [10, 6, 1, 0])).toEqual([
      { from: 5, to: 6, count: 4 },
      { from: 6, to: 7, count: 5 },
      { from: 7, to: 10, count: 1 },
    ]);
  });

  it('takes the mean at bin midpoints', () => {
    expect(meanFromBins([
      { from: 6, to: 7, count: 1 },
      { from: 7, to: 8, count: 1 },
    ])).toBeCloseTo(7, 10);
    expect(meanFromBins([])).toBe(0);
  });
});

const N = 20_000;
const voteKnots = [
  { threshold: 100, atLeast: N },
  { threshold: 1_000, atLeast: 5_000 },
  { threshold: 10_000, atLeast: 500 },
  { threshold: 50_000, atLeast: 0 },
];

describe('engagement percentile (E)', () => {
  it('is exact at a knot', () => {
    // 5,000 movies have ≥ 1,000 votes → 15,000 have fewer.
    expect(countWithAtLeast(1_000, voteKnots, N)).toBeCloseTo(5_000, 6);
    expect(engagementPercentile(999, { movieCount: N, voteCountKnots: voteKnots })).toBeCloseTo(0.75, 6);
  });

  it('interpolates monotonically between knots', () => {
    let previous = -1;
    for (const v of [100, 150, 400, 999, 3_000, 9_999, 20_000, 49_999]) {
      const e = engagementPercentile(v, { movieCount: N, voteCountKnots: voteKnots });
      expect(e).toBeGreaterThanOrEqual(previous);
      previous = e;
    }
  });

  it('reaches 1 above the most-voted knot and never leaves 0–1', () => {
    expect(engagementPercentile(60_000, { movieCount: N, voteCountKnots: voteKnots })).toBe(1);
    expect(engagementPercentile(0, { movieCount: N, voteCountKnots: voteKnots })).toBe(0);
  });
});

const popKnots = normalizePopularityKnots([
  { rank: 1, popularity: 900 },
  { rank: 100, popularity: 50 },
  { rank: 10_000, popularity: 4 },
  { rank: N, popularity: 0.01 },
]);

describe('momentum percentile (M)', () => {
  it('puts the most popular movie at the top', () => {
    expect(countMorePopular(1_000, popKnots, N)).toBe(0);
    expect(momentumPercentile(1_000, { movieCount: N, popularityKnots: popKnots })).toBe(1);
  });

  it('is exact at a knot', () => {
    // 99 movies are more popular than the one at rank 100.
    expect(countMorePopular(50, popKnots, N)).toBeCloseTo(99, 6);
  });

  it('falls monotonically with popularity', () => {
    let previous = 2;
    for (const p of [900, 400, 50, 10, 4, 1, 0.05, 0.001]) {
      const m = momentumPercentile(p, { movieCount: N, popularityKnots: popKnots });
      expect(m).toBeLessThanOrEqual(previous);
      previous = m;
    }
  });
});

describe('normalizePopularityKnots', () => {
  it('sorts by rank, merges duplicates and removes TMDB sort inversions', () => {
    // Real 2026-10-08 case: page 1 listed 927.2 before 957.9.
    const knots = normalizePopularityKnots([
      { rank: 2, popularity: 957.9 },
      { rank: 1, popularity: 927.2 },
      { rank: 3, popularity: 339.9 },
      { rank: 3, popularity: 300 },
    ]);
    expect(knots.map((k) => k.rank)).toEqual([1, 2, 3]);
    expect(knots[1]!.popularity).toBeLessThanOrEqual(knots[0]!.popularity);
    expect(knots[2]!.popularity).toBe(339.9);
  });
});

describe('logSpace', () => {
  it('spans the range inclusively', () => {
    const points = logSpace(100, 10_000, 3);
    expect(points[0]).toBeCloseTo(100, 6);
    expect(points[1]).toBeCloseTo(1_000, 6);
    expect(points[2]).toBeCloseTo(10_000, 6);
  });
});
