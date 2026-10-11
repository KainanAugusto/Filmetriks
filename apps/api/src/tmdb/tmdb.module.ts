import { Module } from '@nestjs/common';

import { DiscoverCounter } from './discover-counter';
import { TmdbClientService } from './tmdb-client.service';

/**
 * Imported by every feature module, but Nest keeps one instance — so there
 * is exactly one client, one rate gate and one concurrency limit for the
 * whole process (docs/05-SINCRONIZACAO-TMDB.md).
 */
@Module({
  providers: [TmdbClientService, DiscoverCounter],
  exports: [TmdbClientService, DiscoverCounter],
})
export class TmdbModule {}
