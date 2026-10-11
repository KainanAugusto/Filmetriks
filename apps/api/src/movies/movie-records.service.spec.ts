import type { Cache } from 'cache-manager';
import { describe, expect, it } from 'vitest';

import { ProblemException } from '../common/problem-details';
import { TmdbHttpError, type TmdbClientService } from '../tmdb/tmdb-client.service';
import { MovieRecordsService } from './movie-records.service';

/** A cache that never caches — `wrap` just runs the loader. */
const passthroughCache = { wrap: (_key: string, fn: () => unknown) => fn() } as unknown as Cache;

function serviceFailingWith(failures: Record<number, Error>) {
  const tmdb = {
    getMovieDetails: async (id: number) => {
      throw failures[id] ?? new Error(`unexpected id ${id}`);
    },
  } as unknown as TmdbClientService;
  return new MovieRecordsService(tmdb, passthroughCache);
}

describe('MovieRecordsService.getSome', () => {
  it('drops an id TMDB does not know', async () => {
    const service = serviceFailingWith({ 1: new TmdbHttpError('not found', 404) });
    await expect(service.getSome([1])).resolves.toEqual([]);
  });

  it('rethrows an outage as tmdb-unavailable instead of treating the movie as missing', async () => {
    const service = serviceFailingWith({
      1: new TmdbHttpError('not found', 404),
      2: new Error('ECONNRESET'),
    });
    const error = await service.getSome([1, 2]).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ProblemException);
    expect((error as ProblemException).problemType).toBe('tmdb-unavailable');
  });
});
