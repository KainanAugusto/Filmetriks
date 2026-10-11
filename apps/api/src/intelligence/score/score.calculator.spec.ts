import { describe, expect, it } from 'vitest';

import { ELIGIBILITY_MIN_VOTE_COUNT as CORPUS_MIN_VOTE_COUNT, PROVISIONAL_DAYS } from '../constants';
import {
  calculateQuality,
  calculateScore,
  composeFilmetriksScore,
  isEligible,
  isProvisional,
  type ScoreContext,
} from './score.calculator';

// The corpus average is arbitrary in these tests except where noted —
// only the Interstellar fixture below needs the exact documented value.
const CORPUS_MEAN = 6.41;

describe('calculateQuality', () => {
  it('equals the corpus mean exactly when voteCount is 0', () => {
    expect(calculateQuality(10, 0, CORPUS_MEAN, CORPUS_MIN_VOTE_COUNT)).toBe(
      CORPUS_MEAN,
    );
  });

  it('equals the midpoint of R and C exactly when voteCount equals m', () => {
    const q = calculateQuality(
      8.7,
      CORPUS_MIN_VOTE_COUNT,
      CORPUS_MEAN,
      CORPUS_MIN_VOTE_COUNT,
    );
    expect(q).toBeCloseTo((8.7 + CORPUS_MEAN) / 2, 12);
  });

  it('converges toward R as voteCount grows large', () => {
    const q = calculateQuality(8.7, 5_000_000, CORPUS_MEAN, CORPUS_MIN_VOTE_COUNT);
    expect(q).toBeCloseTo(8.7, 4);
  });

  it('matches the worked Interstellar example in docs/04-API-CONTRATO.md', () => {
    // R=8.7, v=34821, m=100, C=6.41 -> Q≈8.6935 (doc rounds to 8.693)
    const q = calculateQuality(8.7, 34_821, 6.41, 100);
    expect(q).toBeCloseTo(8.6935, 3);
  });
});

describe('isEligible (Rule 4)', () => {
  const base = { voteCount: 100, adult: false, video: false, releaseDate: new Date('2014-11-05') };

  it('accepts a movie at exactly the vote threshold', () => {
    expect(isEligible(base)).toBe(true);
  });

  it('rejects below the threshold, adult, video, or undated', () => {
    expect(isEligible({ ...base, voteCount: 99 })).toBe(false);
    expect(isEligible({ ...base, adult: true })).toBe(false);
    expect(isEligible({ ...base, video: true })).toBe(false);
    expect(isEligible({ ...base, releaseDate: null })).toBe(false);
  });
});

/** A linear stand-in for the daily reference: percentile grows with the input, capped at 1. */
function linearContext(): ScoreContext {
  return {
    corpusMean: 6.41,
    m: 100,
    engagementPct: (v) => Math.min(1, v / 50_000),
    momentumPct: (p) => Math.min(1, p / 200),
  };
}

describe('composeFilmetriksScore', () => {
  it('reproduces the worked Interstellar example in docs/04-API-CONTRATO.md', () => {
    // Doc fixture: Q_norm=0.8693..., E=0.96, M=0.80 -> contributions
    // 47.8 / 24.0 / 16.0, summing to 87.8.
    const { filmetriksScore, contributions } = composeFilmetriksScore(
      0.869346,
      0.96,
      0.8,
    );
    expect(contributions.quality).toBeCloseTo(47.8, 1);
    expect(contributions.engagement).toBeCloseTo(24.0, 1);
    expect(contributions.momentum).toBeCloseTo(16.0, 1);
    expect(filmetriksScore).toBeCloseTo(87.8, 1);
  });

  it('always sums contributions to exactly filmetriksScore', () => {
    const { filmetriksScore, contributions } = composeFilmetriksScore(
      0.4,
      0.7,
      0.1,
    );
    expect(
      contributions.quality + contributions.engagement + contributions.momentum,
    ).toBe(filmetriksScore);
  });

  it('returns 0 when every component is 0', () => {
    const { filmetriksScore } = composeFilmetriksScore(0, 0, 0);
    expect(filmetriksScore).toBe(0);
  });

  it('returns 100 when every component is maxed', () => {
    const { filmetriksScore } = composeFilmetriksScore(1, 1, 1);
    expect(filmetriksScore).toBeCloseTo(100, 10);
  });
});

describe('isProvisional', () => {
  const now = new Date('2026-08-18T00:00:00Z');

  it('flags a movie released within the window with few votes', () => {
    const releaseDate = new Date('2026-08-01T00:00:00Z'); // 17 days ago
    expect(isProvisional(releaseDate, 200, now)).toBe(true);
  });

  it('does not flag a movie released within the window with enough votes', () => {
    const releaseDate = new Date('2026-08-01T00:00:00Z');
    expect(isProvisional(releaseDate, 500, now)).toBe(false);
  });

  it('does not flag an old movie even with very few votes', () => {
    const releaseDate = new Date('1994-09-23T00:00:00Z'); // Shawshank
    expect(isProvisional(releaseDate, 5, now)).toBe(false);
  });

  it('does not flag a movie with no release date', () => {
    expect(isProvisional(null, 5, now)).toBe(false);
  });

  it('treats exactly PROVISIONAL_DAYS old as still provisional (inclusive boundary)', () => {
    const releaseDate = new Date(
      now.getTime() - PROVISIONAL_DAYS * 24 * 60 * 60 * 1000,
    );
    expect(isProvisional(releaseDate, 10, now)).toBe(true);
  });
});

describe('calculateScore', () => {
  it('produces a breakdown whose contributions sum to filmetriksScore', () => {
    const breakdown = calculateScore(
      { voteAverage: 8.7, voteCount: 34_821, popularity: 91.2, releaseDate: new Date('2014-11-07') },
      linearContext(),
      new Date('2026-08-18'),
    );

    const sum =
      breakdown.contributions.quality +
      breakdown.contributions.engagement +
      breakdown.contributions.momentum;
    expect(sum).toBeCloseTo(breakdown.filmetriksScore, 10);
    expect(breakdown.isProvisional).toBe(false);
    // The percentiles come straight from the reference, unchanged.
    expect(breakdown.engagementPct).toBeCloseTo(34_821 / 50_000, 12);
    expect(breakdown.momentumPct).toBeCloseTo(91.2 / 200, 12);
  });

  it('flags a freshly released, lightly voted movie as provisional', () => {
    const breakdown = calculateScore(
      { voteAverage: 7.5, voteCount: 80, popularity: 40, releaseDate: new Date('2026-08-10') },
      linearContext(),
      new Date('2026-08-18'),
    );
    expect(breakdown.isProvisional).toBe(true);
  });
});
