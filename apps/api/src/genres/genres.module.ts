import { Global, Module } from '@nestjs/common';

import { TmdbModule } from '../tmdb/tmdb.module';
import { GenresController } from './genres.controller';
import { GenresService } from './genres.service';

/** Global: every feature that shows a genre name resolves it through GenresService. */
@Global()
@Module({
  imports: [TmdbModule],
  controllers: [GenresController],
  providers: [GenresService],
  exports: [GenresService],
})
export class GenresModule {}
