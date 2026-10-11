import { describe, expect, it } from 'vitest';

import {
  computeActiveYears,
  computeCareerStats,
  computeRoleStats,
  computeTopGenres,
  type CreditInput,
} from './career-stats.calculator';

function credit(overrides: Partial<CreditInput> & { movieId: number }): CreditInput {
  return {
    title: `Movie ${overrides.movieId}`,
    releaseDate: new Date('2010-01-01'),
    voteAverage: 7,
    voteCount: 500,
    genreIds: [],
    ...overrides,
  };
}

describe('computeRoleStats', () => {
  it('returns null when the person has no credits in this role (docs/adr/0006)', () => {
    expect(computeRoleStats([])).toBeNull();
  });

  it('shows no average over 1-2 eligible movies — "amostra insuficiente", not a real number', () => {
    const twoMovies = [
      credit({ movieId: 1, voteAverage: 9, voteCount: 100 }),
      credit({ movieId: 2, voteAverage: 3, voteCount: 100 }),
    ];
    const stats = computeRoleStats(twoMovies);
    expect(stats?.movieCount).toBe(2);
    expect(stats?.averageRating).toBeNull();
  });

  it('computes a real average at exactly the 3-eligible-movie threshold', () => {
    const threeMovies = [
      credit({ movieId: 1, voteAverage: 6, voteCount: 100 }),
      credit({ movieId: 2, voteAverage: 8, voteCount: 100 }),
      credit({ movieId: 3, voteAverage: 7, voteCount: 100 }),
    ];
    const stats = computeRoleStats(threeMovies);
    expect(stats?.averageRating).toBeCloseTo(7, 10);
  });

  it('excludes movies below the vote-count floor from the average, not just low counts', () => {
    const credits = [
      credit({ movieId: 1, voteAverage: 9, voteCount: 100 }),
      credit({ movieId: 2, voteAverage: 8, voteCount: 100 }),
      credit({ movieId: 3, voteAverage: 7, voteCount: 100 }),
      credit({ movieId: 4, voteAverage: 1, voteCount: 5 }), // ineligible — must not drag the average down
    ];
    const stats = computeRoleStats(credits);
    expect(stats?.movieCount).toBe(4); // still counts every credit
    expect(stats?.averageRating).toBeCloseTo(8, 10); // but averages only the 3 eligible
  });

  it('never picks an ineligible movie as bestMovie, even if it has the highest raw rating', () => {
    const credits = [
      credit({ movieId: 1, title: 'Fluke', voteAverage: 10, voteCount: 2 }),
      credit({ movieId: 2, title: 'Real Hit', voteAverage: 8, voteCount: 500 }),
    ];
    const stats = computeRoleStats(credits);
    expect(stats?.bestMovie?.title).toBe('Real Hit');
  });

  it('reports bestMovie null when no credit is eligible', () => {
    const credits = [credit({ movieId: 1, voteAverage: 10, voteCount: 2 })];
    const stats = computeRoleStats(credits);
    expect(stats?.bestMovie).toBeNull();
  });
});

describe('computeTopGenres', () => {
  it('counts a genre once per movie even with both a cast and director credit on it', () => {
    const sameMovieTwice = [
      credit({ movieId: 1, genreIds: [18], voteAverage: 8 }),
      credit({ movieId: 1, genreIds: [18], voteAverage: 8 }),
    ];
    const genres = computeTopGenres(sameMovieTwice);
    expect(genres).toEqual([{ id: 18, count: 1, averageRating: 8 }]);
  });

  it('ranks by frequency, most common first', () => {
    const credits = [
      credit({ movieId: 1, genreIds: [18, 80] }),
      credit({ movieId: 2, genreIds: [18] }),
      credit({ movieId: 3, genreIds: [28] }),
    ];
    const genres = computeTopGenres(credits);
    expect(genres[0]?.id).toBe(18);
    expect(genres[0]?.count).toBe(2);
  });

  it('caps at the given limit', () => {
    const credits = Array.from({ length: 10 }, (_, i) =>
      credit({ movieId: i, genreIds: [i] }),
    );
    expect(computeTopGenres(credits, 5)).toHaveLength(5);
  });
});

describe('computeActiveYears', () => {
  it('returns null for no credits', () => {
    expect(computeActiveYears([])).toBeNull();
  });

  it('spans the min and max release year', () => {
    const credits = [
      credit({ movieId: 1, releaseDate: new Date('1995-01-01') }),
      credit({ movieId: 2, releaseDate: new Date('2015-06-01') }),
      credit({ movieId: 3, releaseDate: new Date('2005-01-01') }),
    ];
    expect(computeActiveYears(credits)).toEqual({ from: 1995, to: 2015 });
  });

  it('ignores credits with no release date rather than throwing', () => {
    const credits = [
      credit({ movieId: 1, releaseDate: null }),
      credit({ movieId: 2, releaseDate: new Date('2010-01-01') }),
    ];
    expect(() => computeActiveYears(credits)).not.toThrow();
    expect(computeActiveYears(credits)).toEqual({ from: 2010, to: 2010 });
  });
});

describe('computeCareerStats', () => {
  it('shows only the cast section for a cast-only career (e.g. DiCaprio)', () => {
    const stats = computeCareerStats(
      [credit({ movieId: 1, voteCount: 100 }), credit({ movieId: 2, voteCount: 100 }), credit({ movieId: 3, voteCount: 100 })],
      [],
    );
    expect(stats.asCast).not.toBeNull();
    expect(stats.asDirector).toBeNull();
  });

  it('shows independent numbers for both sections for a dual career (e.g. Nolan)', () => {
    const castCredits = [
      credit({ movieId: 1, voteAverage: 5, voteCount: 100 }),
      credit({ movieId: 2, voteAverage: 5, voteCount: 100 }),
      credit({ movieId: 3, voteAverage: 5, voteCount: 100 }),
    ];
    const directorCredits = [
      credit({ movieId: 10, voteAverage: 9, voteCount: 100 }),
      credit({ movieId: 11, voteAverage: 9, voteCount: 100 }),
      credit({ movieId: 12, voteAverage: 9, voteCount: 100 }),
    ];
    const stats = computeCareerStats(castCredits, directorCredits);
    expect(stats.asCast?.averageRating).toBeCloseTo(5, 10);
    expect(stats.asDirector?.averageRating).toBeCloseTo(9, 10);
  });
});
