import { describe, expect, it } from 'vitest';

import { leadersBy } from './compare-leaders';

describe('leadersBy', () => {
  const movies = [
    { id: 1, score: 80 as number | null },
    { id: 2, score: 91.6 as number | null },
    { id: 3, score: null as number | null },
  ];

  it('returns the id with the highest value, ignoring movies without one', () => {
    expect(leadersBy(movies, (m) => m.score)).toEqual([2]);
  });

  it('lets ties share the lead', () => {
    expect(leadersBy([{ id: 1, v: 7 }, { id: 2, v: 7 }], (m) => m.v)).toEqual([1, 2]);
  });

  it('marks no leader when fewer than two movies have a value', () => {
    expect(leadersBy([{ id: 1, v: 7 }, { id: 2, v: null }], (m) => m.v)).toEqual([]);
  });
});
