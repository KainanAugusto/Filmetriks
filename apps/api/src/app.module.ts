import { join } from 'node:path';

import { CacheModule } from '@nestjs/cache-manager';
import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { ScheduleModule } from '@nestjs/schedule';

import { AnalyticsModule } from './analytics/analytics.module';
import { inMemoryKeyv } from './common/bounded-lru-store';
import { GenresModule } from './genres/genres.module';
import { HealthModule } from './health/health.module';
import { MoviesModule } from './movies/movies.module';
import { PeopleModule } from './people/people.module';
import { RecommendationsModule } from './recommendations/recommendations.module';
import { ReferenceModule } from './reference/reference.module';

// One .env at the repo root, shared by the api and docker-compose.
// ConfigModule resolves relative paths against cwd, which is apps/api when
// the dev script runs — hence the explicit resolution. In Docker there is
// no .env file; compose injects the variables directly.
const ROOT_ENV = join(__dirname, '../../../.env');

/**
 * Hard ceiling on cached entries — compact movie records, TMDB list pages,
 * counts. The app has no database (docs/adr/0008-somente-api-sem-banco.md);
 * the cache exists only to respect TMDB's rate limit, and is bounded so it
 * can never grow into a copy of the catalogue.
 */
const CACHE_MAX_ENTRIES = 1_000;

/**
 * Module per resource, not per layer — see docs/09-CONVENCOES.md.
 * No Redis either (docs/adr/0002-sem-redis-no-mvp.md).
 */
@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, envFilePath: [ROOT_ENV] }),
    CacheModule.registerAsync({
      isGlobal: true,
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const requested = Number(config.get('CACHE_MAX_ENTRIES') ?? CACHE_MAX_ENTRIES);
        const maxEntries = Number.isSafeInteger(requested) && requested > 0
          ? Math.min(requested, 5_000)
          : CACHE_MAX_ENTRIES;
        return { stores: [inMemoryKeyv(maxEntries)] };
      },
    }),
    ScheduleModule.forRoot(),
    ReferenceModule,
    GenresModule,
    HealthModule,
    MoviesModule,
    AnalyticsModule,
    PeopleModule,
    RecommendationsModule,
  ],
})
export class AppModule {}
