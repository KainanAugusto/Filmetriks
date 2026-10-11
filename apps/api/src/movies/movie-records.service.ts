import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { Inject, Injectable } from '@nestjs/common';
import type { Cache } from 'cache-manager';

import { ProblemException, problems } from '../common/problem-details';
import { TmdbClientService, TmdbHttpError } from '../tmdb/tmdb-client.service';
import { toMovieRecord, type MovieRecord } from './movie-record';

/** Votes and popularity move daily at most; 6h keeps a page fresh without re-asking TMDB per view. */
const RECORD_TTL_MS = 6 * 60 * 60 * 1000;

/**
 * One TMDB request per movie, shared by every feature that reads it — the
 * movie page, its score, similarity (as target or candidate),
 * recommendations, /compare. Cached as the compact `MovieRecord`, never as
 * the raw payload (docs/adr/0008-somente-api-sem-banco.md).
 */
@Injectable()
export class MovieRecordsService {
  constructor(
    private readonly tmdb: TmdbClientService,
    @Inject(CACHE_MANAGER) private readonly cache: Cache,
  ) {}

  get(id: number): Promise<MovieRecord> {
    return this.cache.wrap(
      `movie-record:${id}`,
      async () => {
        const detail = await this.tmdb
          .getMovieDetails(id, {
            language: 'en-US',
            append: ['credits', 'keywords', 'translations'],
          })
          .catch((error: unknown) => {
            // TMDB's own 404 is our movie-not-found; anything else (network,
            // 5xx after retries, no key) is tmdb-unavailable — two different
            // things for the UI (docs/04-API-CONTRATO.md).
            if (error instanceof TmdbHttpError && error.status === 404) {
              throw problems.movieNotFound(id);
            }
            throw problems.tmdbUnavailable(error instanceof Error ? error.message : undefined);
          });
        return toMovieRecord(detail);
      },
      RECORD_TTL_MS,
    );
  }

  /**
   * Several records. An id TMDB doesn't know is dropped (a stale candidate is
   * not fatal); any other failure is rethrown, so an outage answers
   * `503 tmdb-unavailable` instead of looking like missing movies.
   */
  async getSome(ids: readonly number[]): Promise<MovieRecord[]> {
    const settled = await Promise.allSettled(ids.map((id) => this.get(id)));
    const failure = settled.find(
      (r): r is PromiseRejectedResult =>
        r.status === 'rejected' &&
        !(r.reason instanceof ProblemException && r.reason.problemType === 'movie-not-found'),
    );
    if (failure) throw failure.reason;
    return settled.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : []));
  }
}
