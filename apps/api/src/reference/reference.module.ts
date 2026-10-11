import { Global, Module } from '@nestjs/common';

import { TmdbModule } from '../tmdb/tmdb.module';
import { ReferenceService } from './reference.service';

/** Global: movies, people, analytics, recommendations and health all score against the same daily reference. */
@Global()
@Module({
  imports: [TmdbModule],
  providers: [ReferenceService],
  exports: [ReferenceService],
})
export class ReferenceModule {}
