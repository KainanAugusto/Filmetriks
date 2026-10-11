import { describe, expect, it } from 'vitest';

import { tmdbCrewMemberSchema, tmdbPersonDetailSchema } from './tmdb.types';

/**
 * Shapes TMDB actually returned during the 2026-10-08 live runs that the
 * schemas first rejected — each one cost real data before it was fixed.
 */
describe('TMDB schemas against real-world shapes', () => {
  it('accepts movie_credits appended to a person without its own id', () => {
    // GET /person/525?append_to_response=movie_credits — the appended block
    // has no `id`, unlike GET /person/525/movie_credits. Every person page
    // answered 503 until this was accepted.
    const parsed = tmdbPersonDetailSchema.safeParse({
      id: 525,
      name: 'Christopher Nolan',
      biography: 'Christopher Nolan (born 30 July 1970)…',
      profile_path: '/xuAIuYSmsUzKlUMBFGVZaWsY3DZ.jpg',
      known_for_department: 'Directing',
      birthday: '1970-07-30',
      deathday: null,
      place_of_birth: 'Westminster, London, England, UK',
      movie_credits: { cast: [], crew: [] },
    });
    expect(parsed.success).toBe(true);
  });

  it('accepts a crew member TMDB lists without known_for_department', () => {
    // Movie 975225's crew had one; the whole movie failed to load before.
    const parsed = tmdbCrewMemberSchema.safeParse({
      id: 1,
      name: 'Someone',
      profile_path: null,
      department: 'Crew',
      job: 'Thanks',
    });
    expect(parsed.success).toBe(true);
    expect(parsed.data?.known_for_department).toBeNull();
  });

  it('normalizes an empty biography to null', () => {
    const parsed = tmdbPersonDetailSchema.parse({
      id: 1,
      name: 'Someone',
      biography: '',
      profile_path: null,
      known_for_department: null,
    });
    expect(parsed.biography).toBeNull();
  });
});
