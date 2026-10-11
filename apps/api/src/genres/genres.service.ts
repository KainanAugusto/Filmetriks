import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { Inject, Injectable } from '@nestjs/common';
import type { Cache } from 'cache-manager';
import type { GenreListResponse, Locale } from 'shared';

import { problems } from '../common/problem-details';
import { TmdbClientService } from '../tmdb/tmdb-client.service';

const GENRES_TTL_MS = 24 * 60 * 60 * 1000;

/**
 * TMDB's genre list per locale — names are never translated locally, they
 * come from TMDB so they match what users see everywhere else
 * (docs/07-I18N.md). Every feature that shows a genre name reads it here.
 */
@Injectable()
export class GenresService {
  constructor(
    private readonly tmdb: TmdbClientService,
    @Inject(CACHE_MANAGER) private readonly cache: Cache,
  ) {}

  list(locale: Locale): Promise<GenreListResponse> {
    return this.cache.wrap(
      `genres:${locale}`,
      async () => {
        const res = await this.tmdb.getGenres(locale).catch((error: unknown) => {
          throw problems.tmdbUnavailable(error instanceof Error ? error.message : undefined);
        });
        return res.genres.map((g) => ({ id: g.id, name: g.name }));
      },
      GENRES_TTL_MS,
    );
  }

  async names(locale: Locale): Promise<Map<number, string>> {
    return new Map((await this.list(locale)).map((g) => [g.id, g.name]));
  }
}
