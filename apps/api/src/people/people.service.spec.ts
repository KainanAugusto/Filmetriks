import { Test } from '@nestjs/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { Reference } from '../reference/reference.math';
import { ReferenceService } from '../reference/reference.service';
import { TmdbClientService } from '../tmdb/tmdb-client.service';
import type {
  TmdbGenreListResponse,
  TmdbPersonCastCredit,
  TmdbPersonCrewCredit,
  TmdbPersonDetail,
} from '../tmdb/tmdb.types';
import { PeopleService } from './people.service';

/**
 * `PeopleService` reads TMDB live (docs/01-ARQUITETURA.md). This mocks
 * `TmdbClientService` and `ReferenceService` at the provider boundary and
 * drives the *real* service + the *real* career-stats calculator through
 * NestJS's DI — the wiring and the shape transformation, without a key.
 */

function castCredit(overrides: Partial<TmdbPersonCastCredit>): TmdbPersonCastCredit {
  return {
    id: 1,
    title: 'A Movie',
    original_title: 'A Movie',
    overview: '',
    release_date: new Date('2010-01-01'),
    original_language: 'en',
    poster_path: null,
    backdrop_path: null,
    vote_average: 7,
    vote_count: 500,
    popularity: 10,
    adult: false,
    video: false,
    genre_ids: [18],
    character: 'Someone',
    credit_id: 'x',
    order: 0,
    ...overrides,
  };
}

function crewCredit(overrides: Partial<TmdbPersonCrewCredit>): TmdbPersonCrewCredit {
  return {
    id: 1,
    title: 'A Movie',
    original_title: 'A Movie',
    overview: '',
    release_date: new Date('2010-01-01'),
    original_language: 'en',
    poster_path: null,
    backdrop_path: null,
    vote_average: 7,
    vote_count: 500,
    popularity: 10,
    adult: false,
    video: false,
    genre_ids: [18],
    credit_id: 'x',
    department: 'Directing',
    job: 'Director',
    ...overrides,
  };
}

const REFERENCE: Reference = {
  computedAt: new Date('2026-10-08T08:30:00Z'),
  movieCount: 20_000,
  meanVoteAverage: 6.48,
  m: 100,
  voteCountKnots: [
    { threshold: 100, atLeast: 20_000 },
    { threshold: 1_000, atLeast: 5_000 },
    { threshold: 50_000, atLeast: 0 },
  ],
  popularityKnots: [
    { rank: 1, popularity: 900 },
    { rank: 20_000, popularity: 0.01 },
  ],
  ratingBins: [],
};

const GENRES: TmdbGenreListResponse = {
  genres: [
    { id: 18, name: 'Drama' },
    { id: 878, name: 'Science Fiction' },
  ],
};

async function buildService(tmdbOverrides: {
  getPersonDetails: () => Promise<TmdbPersonDetail>;
  getGenres?: () => Promise<TmdbGenreListResponse>;
}) {
  const tmdbMock = {
    getPersonDetails: vi.fn(tmdbOverrides.getPersonDetails),
    getGenres: vi.fn(tmdbOverrides.getGenres ?? (() => Promise.resolve(GENRES))),
  };

  const moduleRef = await Test.createTestingModule({
    providers: [
      PeopleService,
      { provide: TmdbClientService, useValue: tmdbMock },
      // Scores are computed against the daily reference; a small fixed one
      // is enough to exercise eligible vs. not-eligible credits.
      { provide: ReferenceService, useValue: { get: vi.fn(async () => REFERENCE) } },
      // Bypasses real caching so each test hits the mocked TMDB call directly.
      { provide: 'CACHE_MANAGER', useValue: { wrap: (_key: string, fn: () => unknown) => fn() } },
    ],
  }).compile();

  return moduleRef.get(PeopleService);
}

describe('PeopleService.getPerson', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('omits the director section for a cast-only career (e.g. DiCaprio)', async () => {
    const service = await buildService({
      getPersonDetails: async () => ({
        id: 6193,
        name: 'Leonardo DiCaprio',
        biography: 'An actor.',
        profile_path: '/dicaprio.jpg',
        known_for_department: 'Acting',
        movie_credits: {
          id: 6193,
          cast: [
            castCredit({ id: 1, title: 'Inception', vote_average: 8.4, vote_count: 36000, genre_ids: [878] }),
            castCredit({ id: 2, title: 'Titanic', vote_average: 7.9, vote_count: 25000, genre_ids: [18] }),
            castCredit({ id: 3, title: 'The Revenant', vote_average: 7.5, vote_count: 18000, genre_ids: [18] }),
          ],
          crew: [],
        },
      }),
    });

    const person = await service.getPerson(6193, 'en-US');

    expect(person.stats.asCast).not.toBeNull();
    expect(person.stats.asCast?.movieCount).toBe(3);
    expect(person.stats.asDirector).toBeNull();
    expect(person.timeline.every((entry) => entry.role === 'CAST')).toBe(true);
  });

  it('reports independent numbers for both sections for a dual career (e.g. Nolan)', async () => {
    const service = await buildService({
      getPersonDetails: async () => ({
        id: 525,
        name: 'Christopher Nolan',
        biography: 'A director.',
        profile_path: null,
        known_for_department: 'Directing',
        movie_credits: {
          id: 525,
          // A rare acting cameo — enough to exercise both sections at once.
          cast: [castCredit({ id: 100, title: 'Cameo Appearance', vote_average: 6, vote_count: 200 })],
          crew: [
            crewCredit({ id: 1, title: 'Interstellar', vote_average: 8.4, vote_count: 34821, genre_ids: [878] }),
            crewCredit({ id: 2, title: 'Inception', vote_average: 8.4, vote_count: 36000, genre_ids: [878] }),
            crewCredit({ id: 3, title: 'The Dark Knight', vote_average: 8.5, vote_count: 32000, genre_ids: [18] }),
            // A non-directing crew credit must not count as a directing credit.
            crewCredit({ id: 4, title: 'Some Other Film', job: 'Producer', department: 'Production' }),
          ],
        },
      }),
    });

    const person = await service.getPerson(525, 'en-US');

    expect(person.stats.asCast?.movieCount).toBe(1);
    expect(person.stats.asDirector?.movieCount).toBe(3); // the Producer credit is excluded
    expect(person.stats.asDirector?.averageRating).toBeCloseTo((8.4 + 8.4 + 8.5) / 3, 5);
  });

  it('shows "insufficient sample" (null average), not a real number, for 2 eligible movies', async () => {
    const service = await buildService({
      getPersonDetails: async () => ({
        id: 999,
        name: 'A Newer Director',
        biography: '',
        profile_path: null,
        known_for_department: 'Directing',
        movie_credits: {
          id: 999,
          cast: [],
          crew: [
            crewCredit({ id: 1, title: 'Debut Film', vote_average: 7, vote_count: 200 }),
            crewCredit({ id: 2, title: 'Second Film', vote_average: 8, vote_count: 300 }),
          ],
        },
      }),
    });

    const person = await service.getPerson(999, 'en-US');

    expect(person.stats.asDirector?.movieCount).toBe(2);
    expect(person.stats.asDirector?.averageRating).toBeNull();
  });

  it('scores eligible credits from their own TMDB fields and leaves the rest without a score', async () => {
    const service = await buildService({
      getPersonDetails: async () => ({
        id: 2,
        name: 'Someone',
        biography: null,
        profile_path: null,
        known_for_department: 'Acting',
        movie_credits: {
          id: 2,
          cast: [
            castCredit({ id: 1, title: 'Eligible', release_date: new Date('2001-01-01'), vote_count: 500 }),
            castCredit({ id: 7, title: 'Too few votes', release_date: new Date('2005-01-01'), vote_count: 40 }),
          ],
          crew: [],
        },
      }),
    });

    const person = await service.getPerson(2, 'en-US');

    const [eligible, tooFew] = person.timeline;
    expect(eligible!.filmetriksScore).toBeGreaterThan(0);
    expect(tooFew!.filmetriksScore).toBeNull();
    expect(eligible).toMatchObject({ voteCount: 500, character: 'Someone' });
    // The career chart only plots credits with enough votes for the average to mean something.
    expect(person.careerPoints.map((p) => p.id)).toEqual([1]);
  });

  it('falls back to the labelled en-US biography only when the locale has none', async () => {
    const detail = (biography: string | null) => async () => ({
      id: 3,
      name: 'Someone',
      biography,
      profile_path: null,
      known_for_department: 'Acting',
      movie_credits: { id: 3, cast: [], crew: [] },
      translations: {
        translations: [
          { iso_3166_1: 'US', iso_639_1: 'en', data: { biography: 'English biography.' } },
          { iso_3166_1: 'BR', iso_639_1: 'pt', data: { biography: null } },
        ],
      },
    });

    const untranslated = await (await buildService({ getPersonDetails: detail(null) })).getPerson(3, 'pt-BR');
    expect(untranslated.biography).toBeNull();
    expect(untranslated.biographyFallback).toEqual({ locale: 'en-US', text: 'English biography.' });

    const translated = await (await buildService({ getPersonDetails: detail('Biografia.') })).getPerson(3, 'pt-BR');
    expect(translated.biographyFallback).toBeNull();
  });

  it('resolves genre names for the request locale from a live TMDB genre fetch, not a stored value', async () => {
    const service = await buildService({
      getPersonDetails: async () => ({
        id: 1,
        name: 'Someone',
        biography: '',
        profile_path: null,
        known_for_department: 'Acting',
        movie_credits: {
          id: 1,
          cast: [
            castCredit({ id: 1, genre_ids: [878] }),
            castCredit({ id: 2, genre_ids: [878] }),
            castCredit({ id: 3, genre_ids: [18] }),
          ],
          crew: [],
        },
      }),
    });

    const person = await service.getPerson(1, 'en-US');

    expect(person.stats.topGenres[0]).toEqual({
      id: 878,
      name: 'Science Fiction',
      count: 2,
      averageRating: 7,
    });
  });

  it('maps a TMDB 404 to our person-not-found problem, distinct from tmdb-unavailable', async () => {
    const { TmdbHttpError } = await import('../tmdb/tmdb-client.service');
    const service = await buildService({
      getPersonDetails: async () => {
        throw new TmdbHttpError('not found', 404);
      },
    });

    await expect(service.getPerson(404_404, 'en-US')).rejects.toMatchObject({
      problemType: 'person-not-found',
    });
  });

  it('maps a getGenres failure to tmdb-unavailable, not an uncaught 500 (regression: this Promise.all leg had no .catch)', async () => {
    const service = await buildService({
      getPersonDetails: async () => ({
        id: 1,
        name: 'Someone',
        biography: '',
        profile_path: null,
        known_for_department: 'Acting',
        movie_credits: { id: 1, cast: [], crew: [] },
      }),
      getGenres: () => Promise.reject(new Error('no credentials configured')),
    });

    await expect(service.getPerson(1, 'en-US')).rejects.toMatchObject({
      problemType: 'tmdb-unavailable',
    });
  });
});
