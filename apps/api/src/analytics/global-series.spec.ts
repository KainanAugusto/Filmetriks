import { describe, expect, it } from 'vitest';

import { bucketFor, toDecades } from './global-series';

describe('bucketFor', () => {
  it('puts counts on a power-of-ten scale', () => {
    expect(bucketFor(0)).toBe(0);
    expect(bucketFor(9)).toBe(0);
    expect(bucketFor(10)).toBe(1);
    expect(bucketFor(999)).toBe(2);
    expect(bucketFor(1000)).toBe(3);
    expect(bucketFor(250_000)).toBe(5);
  });
});

describe('toDecades', () => {
  const years = Array.from({ length: 2026 - 1950 + 1 }, (_, i) => ({
    year: 1950 + i,
    movieCount: 10,
  }));

  it('sums each decade', () => {
    const decades = toDecades(years, 1950, 2026);
    expect(decades[0]).toEqual({ decade: 1950, movieCount: 100, partial: false });
    expect(decades.find((d) => d.decade === 1990)?.movieCount).toBe(100);
  });

  it('marks the decade still in progress as partial', () => {
    const last = toDecades(years, 1950, 2026).at(-1)!;
    expect(last).toEqual({ decade: 2020, movieCount: 70, partial: true });
  });

  it('marks a decade cut by fromYear as partial', () => {
    const decades = toDecades(years.filter((y) => y.year >= 1955), 1955, 2026);
    expect(decades[0]).toEqual({ decade: 1950, movieCount: 50, partial: true });
  });
});
